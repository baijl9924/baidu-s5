#!/usr/bin/env python3
"""Baidu S5 unified preflight CI gate, offline asset compressor, and starter scaffolder.

Subcommands:
  check <game_dir>          Run JS syntax + strict case paths + device-cap scan +
                            Web Audio audit + runtime Playwright QA + official check.py
  compress-assets <dir>     Batch-downscale / recompress heavy PNG/JPG/WebP assets with Pillow
  new-game <slug>           Scaffold a clean S5 game from templates/s5-game-starter
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

WORKSPACE_ROOT = Path(__file__).resolve().parent.parent
SKILLS_DIR = WORKSPACE_ROOT / ".agents" / "skills"

# Device capability & legacy CSS static checks (E4-E15 / W2 / W5 / W7)
STATIC_HARD_PATTERNS: list[tuple[str, str]] = [
    ("E15-WebGPU", r"\bnavigator\.gpu\b|WebGPURenderer|GPUAdapter|getContext\s*\(\s*['\"]webgpu['\"]"),
    ("E4-Clipboard", r"\bnavigator\.clipboard\b|execCommand\s*\(\s*['\"](copy|cut|paste)['\"]"),
    ("E5-Sensors", r"\b(DeviceMotionEvent|DeviceOrientationEvent|Accelerometer|Gyroscope|Magnetometer)\b"),
    ("E8-Workers", r"\bnew\s+(Shared)?Worker\s*\(|serviceWorker\.register\s*\(|audioWorklet\.addModule\s*\("),
    ("E9-WindowOpen", r"\bwindow\.open\s*\(|target\s*=\s*['\"]_blank['\"]"),
    ("E10-Embed", r"<(iframe|object|embed|frame)\b"),
    ("E12-NativeBridge", r"\b(baiduboxapp|BoxJSBridge|Bdbox\.|WebViewJavascriptBridge|webkit\.messageHandlers)\b"),
    ("E14-Prompt", r"\bwindow\.prompt\s*\(|(?<![.\w])prompt\s*\("),
    ("SEC-Eval", r"(?<![.\w])eval\s*\(|\bnew\s+Function\s*\("),
]
STATIC_WARN_PATTERNS: list[tuple[str, str]] = [
    ("W2-Dialog", r"\b(window\.)?(alert|confirm)\s*\("),
    ("W5-History", r"\bhistory\.(pushState|replaceState)\s*\(|addEventListener\s*\(\s*['\"]beforeunload['\"]"),
    ("W7-Download", r"\.download\s*=|\sdownload\s*=\s*['\"]"),
    ("CSS-InsetLegacy", r"(?:^|[;{\s])inset\s*:"),
]


def exact_case_exists(root: Path, rel_posix: str) -> tuple[bool, str | None]:
    parts = [p for p in rel_posix.split("/") if p and p != "."]
    cur = root
    for part in parts:
        if part == "..":
            return False, "parent-traversal"
        try:
            entries = os.listdir(cur)
        except OSError:
            return False, "missing-dir"
        if part not in entries:
            ci = [e for e in entries if e.lower() == part.lower()]
            if ci:
                return False, f"case-mismatch (requested '{part}', disk '{ci[0]}')"
            return False, "missing"
        cur = cur / part
    return cur.exists(), None


def check_js_syntax(game_dir: Path) -> list[str]:
    errs: list[str] = []
    node_bin = shutil.which("node")
    if not node_bin:
        return ["node executable not found on PATH"]
    for p in sorted(game_dir.rglob("*.js")) + sorted(game_dir.rglob("*.mjs")):
        rel = p.relative_to(game_dir).as_posix()
        if rel.startswith("bjh_meta/") or ".v0.bak" in rel:
            continue
        proc = subprocess.run([node_bin, "--check", str(p)], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if proc.returncode != 0:
            errs.append(f"[{rel}] JS syntax error: {(proc.stderr or proc.stdout).strip().splitlines()[0]}")
    return errs


def check_static_caps_and_case(game_dir: Path) -> tuple[list[str], list[str]]:
    hard: list[str] = []
    warn: list[str] = []

    ref_regex = re.compile(
        r"""(?:src|href|poster)\s*=\s*['"]([^'"]+)['"]|url\(\s*['"]?([^)'"]+)['"]?\s*\)|['"](\./(?:assets|js|css|img|images|audio|media|data|fonts)/[^'"]+)['"]""",
        re.I,
    )

    for ext in ("*.html", "*.htm", "*.css", "*.js", "*.mjs"):
        for p in sorted(game_dir.rglob(ext)):
            rel = p.relative_to(game_dir).as_posix()
            if rel.startswith("bjh_meta/") or ".v0.bak" in rel:
                continue
            txt = p.read_text(encoding="utf-8-sig", errors="replace")

            # Strip comments for capability checks on JS
            scan_txt = txt
            if p.suffix in (".js", ".mjs"):
                scan_txt = re.sub(r"/\*[\s\S]*?\*/", "", scan_txt)
                scan_txt = re.sub(r"//[^\n]*", "", scan_txt)

            if p.suffix != ".css":
                for rule, pat in STATIC_HARD_PATTERNS:
                    if re.search(pat, scan_txt, re.I):
                        hard.append(f"[{rel}] {rule} matched forbidden pattern.")
                for rule, pat in STATIC_WARN_PATTERNS:
                    if rule.startswith("CSS-"):
                        continue
                    if re.search(pat, scan_txt, re.I):
                        warn.append(f"[{rel}] {rule} matched caution pattern.")
            else:
                css_no_comments = re.sub(r"/\*[\s\S]*?\*/", "", txt)
                if re.search(STATIC_WARN_PATTERNS[-1][1], css_no_comments, re.I):
                    warn.append(f"[{rel}] Legacy WebView warning: uses `inset:` shorthand (prefer top/right/bottom/left).")

            # Relative path exact case verification
            base_dir = p.parent
            for m in ref_regex.finditer(txt):
                raw_ref = next((g for g in m.groups() if g), "")
                raw_ref = raw_ref.split("?")[0].split("#")[0].strip()
                if not raw_ref or raw_ref.startswith(("http://", "https://", "//", "data:", "blob:", "mailto:", "#")):
                    continue
                if raw_ref.startswith("/"):
                    hard.append(f"[{rel}] Absolute path reference not allowed in offline zip: {raw_ref}")
                    continue
                # Resolve relative to file parent for HTML/CSS (CSS url('./img/a.png') is relative to the CSS file!),
                # and game_dir for JS './...' runtime fetches.
                anchor = game_dir if p.suffix in (".js", ".mjs") else base_dir
                norm = os.path.normpath(os.path.join(anchor, raw_ref))
                try:
                    rel_from_root = Path(norm).relative_to(game_dir).as_posix()
                except ValueError:
                    hard.append(f"[{rel}] Path escapes game root: {raw_ref}")
                    continue
                ok, reason = exact_case_exists(game_dir, rel_from_root)
                if not ok and reason and "case-mismatch" in reason:
                    hard.append(f"[{rel}] Linux 404 {reason} for ref '{raw_ref}'")
                elif not ok and p.suffix in (".html", ".css"):
                    hard.append(f"[{rel}] Missing local asset '{raw_ref}' ({reason})")

    return hard, warn


def run_step(cmd: list[str]) -> tuple[int, str]:
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    out = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
    return proc.returncode, out.strip()


def cmd_check(args: argparse.Namespace) -> int:
    game_dir = Path(args.game_dir).resolve()
    if not (game_dir / "index.html").is_file():
        sys.stderr.write(f"ERROR: index.html not found in {game_dir}\n")
        return 1

    print(f"================ Baidu S5 Preflight: {game_dir.name} ================")
    any_hard = False

    # 1. JS syntax
    syntax_errs = check_js_syntax(game_dir)
    print(f"[1/5] JS Syntax (node --check)     : {'PASS' if not syntax_errs else f'FAIL ({len(syntax_errs)})'}")
    for e in syntax_errs:
        print(f"      - {e}")
    if syntax_errs:
        any_hard = True

    # 2. Static caps + strict case paths
    cap_hard, cap_warn = check_static_caps_and_case(game_dir)
    print(f"[2/5] Caps & Strict Case Paths     : {'PASS' if not cap_hard else f'FAIL ({len(cap_hard)} hard)'} | {len(cap_warn)} warn")
    for h in cap_hard[:8]:
        print(f"      - [HARD] {h}")
    for w in cap_warn[:6]:
        print(f"      - [WARN] {w}")
    if cap_hard:
        any_hard = True

    # 3. Web Audio audit
    wa_script = SKILLS_DIR / "h5-webaudio-craft" / "scripts" / "audit_webaudio.py"
    rc_wa, out_wa = run_step([sys.executable, str(wa_script), str(game_dir)])
    wa_status = "PASS" if rc_wa == 0 else ("WARN" if rc_wa == 2 else "FAIL")
    print(f"[3/5] Web Audio Lifecycle Audit    : {wa_status} (rc={rc_wa})")
    if rc_wa != 0:
        for line in out_wa.splitlines():
            if line.strip().startswith(("-", "[HARD]", "[WARN]")):
                print(f"      {line}")
        if rc_wa == 1:
            any_hard = True

    # 4. Official aiapp-package-check static scan (preserve check_result.data unless --write-report so git stays clean)
    off_script = SKILLS_DIR / "aiapp-package-check" / "scripts" / "check.py"
    cr_path = game_dir / "check_result.data"
    cr_backup = cr_path.read_bytes() if (cr_path.is_file() and not args.write_report) else None
    cr_existed = cr_path.is_file()
    try:
        rc_off, out_off = run_step([sys.executable, str(off_script), str(game_dir)])
    finally:
        if not args.write_report:
            if cr_existed and cr_backup is not None:
                cr_path.write_bytes(cr_backup)
            elif not cr_existed and cr_path.is_file():
                cr_path.unlink()
    off_status = "PASS" if rc_off == 0 else ("WARN" if rc_off == 2 else "FAIL")
    print(f"[4/5] Official aiapp check.py      : {off_status} (rc={rc_off})")
    if rc_off == 1:
        any_hard = True
        for line in out_off.splitlines()[-15:]:
            print(f"      {line}")

    # 5. Runtime Playwright QA probe
    if args.skip_runtime:
        print("[5/5] Runtime Playwright QA Probe  : SKIPPED (--skip-runtime)")
    else:
        qa_script = SKILLS_DIR / "s5-playtest-qa" / "scripts" / "s5_qa_probe.py"
        with tempfile.TemporaryDirectory(prefix="s5_preflight_") as tmp_dir:
            qa_out = Path(args.qa_out).resolve() if args.qa_out else Path(tmp_dir)
            cmd = [
                sys.executable,
                str(qa_script),
                str(game_dir),
                "--out-dir",
                str(qa_out),
                "--frames",
                str(args.frames),
            ]
            if args.viewports:
                cmd += ["--viewports", args.viewports]
            if args.start_selector:
                cmd += ["--start-selector", args.start_selector]
            rc_qa, out_qa = run_step(cmd)
            qa_status = "PASS" if rc_qa == 0 else ("WARN" if rc_qa == 2 else "FAIL")
            print(f"[5/5] Runtime Playwright QA Probe  : {qa_status} (rc={rc_qa})")
            for line in out_qa.splitlines():
                if line.strip().startswith(("Counts:", "[P0]", "[P1]", "[P2]", "- ")):
                    print(f"      {line}")
            if rc_qa == 1:
                any_hard = True

    print("======================================================================")
    print(f"OVERALL VERDICT: {'FAIL (fix hard issues before blind-eval/submit)' if any_hard else 'PASS'}")
    return 1 if any_hard else 0


def cmd_compress_assets(args: argparse.Namespace) -> int:
    from PIL import Image

    target = Path(args.assets_dir).resolve()
    if not target.is_dir():
        sys.stderr.write(f"ERROR: Directory not found: {target}\n")
        return 1

    before_total = 0
    after_total = 0
    touched = 0
    for p in sorted(target.rglob("*")):
        if not p.is_file() or p.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
            continue
        orig_bytes = p.stat().st_size
        before_total += orig_bytes
        img = Image.open(p)
        w, h = img.size
        changed = False
        if max(w, h) > args.max_dim:
            scale = args.max_dim / float(max(w, h))
            img = img.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
            changed = True

        out_path = p.with_suffix(".webp") if (args.to_webp and p.suffix.lower() != ".webp") else p
        buf_path = p.with_name(p.name + ".tmp_opt")
        ext = out_path.suffix.lower()
        if ext in (".jpg", ".jpeg"):
            img.convert("RGB").save(buf_path, "JPEG", quality=args.quality, optimize=True)
        elif ext == ".webp":
            img.save(buf_path, "WEBP", quality=args.quality, method=6)
        else:
            img.save(buf_path, "PNG", optimize=True)

        new_bytes = buf_path.stat().st_size
        if changed or new_bytes < orig_bytes or out_path != p:
            if args.dry_run:
                buf_path.unlink()
                after_total += new_bytes
                touched += 1
                print(f"[DRY-RUN] {p.name} -> {out_path.name}: {orig_bytes/1024:.1f}KB -> {new_bytes/1024:.1f}KB")
                continue
            shutil.move(str(buf_path), str(out_path))
            if out_path != p and p.exists():
                if not args.delete_originals:
                    print(f"NOTE: kept original {p.name} (pass --delete-originals after updating code refs to {out_path.name})")
                else:
                    p.unlink()
            after_total += new_bytes
            touched += 1
            print(f"OPT {p.name} -> {out_path.name}: {orig_bytes/1024:.1f}KB -> {new_bytes/1024:.1f}KB")
        else:
            buf_path.unlink()
            after_total += orig_bytes

    print(
        f"Summary: {touched} files optimized | Total {before_total/1024:.1f}KB -> {after_total/1024:.1f}KB "
        f"(saved {(before_total-after_total)/1024:.1f}KB)"
    )
    return 0


def cmd_new_game(args: argparse.Namespace) -> int:
    slug = args.slug.strip()
    if not re.match(r"^[a-z0-9][a-z0-9_-]{1,40}$", slug):
        sys.stderr.write("ERROR: Slug must be lowercase ASCII letters, digits, '-' or '_' (2-41 chars).\n")
        return 1
    starter = WORKSPACE_ROOT / "templates" / "s5-game-starter"
    dest = WORKSPACE_ROOT / "games" / args.group / slug
    if dest.exists():
        sys.stderr.write(f"ERROR: Target already exists: {dest}\n")
        return 1
    shutil.copytree(
        starter,
        dest,
        ignore=shutil.ignore_patterns("check_result.data", "bjh_meta", "*.v0.bak"),
    )
    print(f"Scaffolded clean S5 starter game at: {dest}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Baidu S5 unified preflight & game utility")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_chk = sub.add_parser("check", help="Run full S5 static + Web Audio + Playwright + official check.py gate")
    p_chk.add_argument("game_dir", help="Unpacked game directory containing index.html")
    p_chk.add_argument("--skip-runtime", action="store_true", help="Skip headless Playwright runtime probe")
    p_chk.add_argument("--qa-out", default=None, help="Optional dir to keep Playwright screenshots & qa_report.json")
    p_chk.add_argument("--frames", type=int, default=60, help="rAF frames to sample in runtime probe")
    p_chk.add_argument("--viewports", default=None, help="Override viewport presets")
    p_chk.add_argument("--start-selector", default=None, help="Optional CSS selector to click into gameplay")
    p_chk.add_argument("--write-report", action="store_true", help="Keep updated check_result.data written by check.py")
    p_chk.set_defaults(func=cmd_check)

    p_opt = sub.add_parser("compress-assets", help="Batch downscale & compress offline image assets")
    p_opt.add_argument("assets_dir", help="Directory containing PNG/JPG/WebP assets")
    p_opt.add_argument("--max-dim", type=int, default=1280, help="Max width or height in px")
    p_opt.add_argument("--quality", type=int, default=82, help="JPEG/WebP quality (1-95)")
    p_opt.add_argument("--to-webp", action="store_true", help="Convert PNG/JPG to WebP (keeps originals unless --delete-originals)")
    p_opt.add_argument("--delete-originals", action="store_true", help="Delete source PNG/JPG after --to-webp")
    p_opt.add_argument("--dry-run", action="store_true", help="Preview savings without modifying files")
    p_opt.set_defaults(func=cmd_compress_assets)

    p_new = sub.add_parser("new-game", help="Create a new S5-compliant game from templates/s5-game-starter")
    p_new.add_argument("slug", help="Pure ASCII lowercase folder name, e.g. 01-cyber-fish")
    p_new.add_argument("--group", default="new-concepts", choices=["active-top8", "candidates", "new-concepts"])
    p_new.set_defaults(func=cmd_new_game)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
