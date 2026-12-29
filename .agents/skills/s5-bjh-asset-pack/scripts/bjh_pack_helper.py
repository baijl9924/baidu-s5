#!/usr/bin/env python3
"""Baidu S5 multi-machine sync, 5-asset visual safe-zone QA sheet, and final zip verifier."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_SINGLE_NON_VIDEO_BYTES = 10 * 1024 * 1024
MAX_INLINE_BASE64_BYTES = 1 * 1024 * 1024
VIDEO_EXTS = {".mp4", ".m4v", ".mov", ".webm"}
TEXT_SCAN_EXTS = {".html", ".htm", ".js", ".mjs", ".css"}


def compute_package_digest_from_zip(zf: zipfile.ZipFile) -> tuple[int, int, str]:
    """Match official aiapp-package-check/scripts/check.py L801 exactly:
    md5('\\n'.join(sorted(rels))) excluding bjh_meta/ and check_result.data."""
    rels: list[str] = []
    total_bytes = 0
    for info in zf.infolist():
        name = info.filename.replace("\\", "/")
        if name.endswith("/") or name == "check_result.data" or name.startswith("bjh_meta/"):
            continue
        rels.append(name)
        total_bytes += info.file_size
    digest = hashlib.md5("\n".join(sorted(rels)).encode("utf-8")).hexdigest()
    return len(rels), total_bytes, digest


def cmd_sync_ssh(args: argparse.Namespace) -> int:
    """Pull a game directory from s36 or hk2 over SSH tar stream (zero proxy/rsync issues)."""
    dest = Path(args.dest).resolve()
    bak = dest.parent / f"{dest.name}.v0.bak"
    remote_dir = args.remote_path.rstrip("/")
    remote_cmd = (
        f"tar --exclude='.git' --exclude='node_modules' --exclude='*.v0.bak' "
        f"-C '{remote_dir}' -cf - ."
    )
    with tempfile.TemporaryDirectory() as tmp:
        tar_path = Path(tmp) / "sync.tar"
        print(f"Streaming {args.host}:{remote_dir} -> {dest} ...")
        with tar_path.open("wb") as out_f:
            proc = subprocess.run(
                ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", args.host, remote_cmd],
                stdout=out_f,
                stderr=subprocess.PIPE,
                check=False,
            )
        if proc.returncode != 0 or tar_path.stat().st_size == 0:
            err = proc.stderr.decode("utf-8", errors="replace")
            sys.stderr.write(f"ERROR: SSH tar failed (rc={proc.returncode}): {err}\n")
            return 1

        import tarfile
        unpack_dir = Path(tmp) / "unpacked"
        unpack_dir.mkdir(parents=True, exist_ok=True)
        with tarfile.open(tar_path, "r:") as tf:
            try:
                tf.extractall(unpack_dir, filter="data")
            except TypeError:
                tf.extractall(unpack_dir)

        if not (unpack_dir / "index.html").is_file():
            sys.stderr.write(f"ERROR: index.html not found at root of {args.host}:{remote_dir}\n")
            return 1

        preserved_meta = None
        if dest.exists():
            if not bak.exists():
                shutil.copytree(dest, bak)
                print(f"Backup created: {bak}")
            else:
                print(f"Existing backup preserved untouched: {bak}")
            existing_meta = dest / "bjh_meta"
            if existing_meta.is_dir() and not (unpack_dir / "bjh_meta").is_dir():
                preserved_meta = Path(tmp) / "preserved_bjh_meta"
                shutil.copytree(existing_meta, preserved_meta)
            shutil.rmtree(dest)

        shutil.copytree(unpack_dir, dest)
        if preserved_meta and preserved_meta.is_dir():
            shutil.copytree(preserved_meta, dest / "bjh_meta")
            print("Preserved local bjh_meta/ into synced directory.")

    print(f"Synced cleanly to: {dest}")
    return 0


def is_ascii_clean(name: str) -> bool:
    return all(32 < ord(ch) < 127 for ch in name) and " " not in name


def cmd_sync_s36(args: argparse.Namespace) -> int:
    dest = Path(args.dest).resolve()
    bak = dest.parent / f"{dest.name}.v0.bak"

    with tempfile.TemporaryDirectory() as tmp:
        zip_file = Path(tmp) / "downloaded.zip"
        print(f"Downloading {args.url} ...")
        req = urllib.request.Request(args.url, headers={"User-Agent": "baidu-s5-sync/1.0"})
        with urllib.request.urlopen(req, timeout=60) as resp, zip_file.open("wb") as out:
            shutil.copyfileobj(resp, out)

        if not zipfile.is_zipfile(zip_file):
            sys.stderr.write("ERROR: Downloaded payload is not a valid zip archive.\n")
            return 1

        unpack_dir = Path(tmp) / "unpacked"
        with zipfile.ZipFile(zip_file, "r") as zf:
            zf.extractall(unpack_dir)

        # Handle single nested root folder if present
        if not (unpack_dir / "index.html").is_file():
            subs = [p for p in unpack_dir.iterdir() if p.is_dir()]
            if len(subs) == 1 and (subs[0] / "index.html").is_file():
                unpack_dir = subs[0]
            else:
                sys.stderr.write("ERROR: index.html not found at archive root.\n")
                return 1

        preserved_meta = None
        if dest.exists():
            if not bak.exists():
                shutil.copytree(dest, bak)
                print(f"Backup created: {bak}")
            else:
                print(f"Existing backup preserved untouched: {bak}")
            existing_meta = dest / "bjh_meta"
            if existing_meta.is_dir() and not (unpack_dir / "bjh_meta").is_dir():
                preserved_meta = Path(tmp) / "preserved_bjh_meta"
                shutil.copytree(existing_meta, preserved_meta)
            shutil.rmtree(dest)

        shutil.copytree(unpack_dir, dest)
        if preserved_meta and preserved_meta.is_dir():
            shutil.copytree(preserved_meta, dest / "bjh_meta")
            print("Preserved local bjh_meta/ into synced directory.")

    print(f"Synced cleanly to: {dest}")
    return 0


def find_asset(assets_dir: Path, stems: tuple[str, ...]) -> Path | None:
    for stem in stems:
        for ext in (".png", ".jpg", ".jpeg", ".webp"):
            p = assets_dir / f"{stem}{ext}"
            if p.is_file():
                return p
    return None


def cmd_inspect_assets(args: argparse.Namespace) -> int:
    from PIL import Image, ImageDraw

    assets_dir = Path(args.assets_dir).resolve()
    if not assets_dir.is_dir():
        sys.stderr.write(f"ERROR: Assets dir not found: {assets_dir}\n")
        return 1

    specs = [
        ("icon", ("icon",), 1.0, (512, 512), "none"),
        ("cover_9_16", ("cover_9_16",), 9 / 16, (720, 1280), "3:4_v"),
        ("cover_16_9", ("cover_16_9",), 16 / 9, (1280, 720), "4:3_h"),
        ("first_screen_portrait", ("first_screen_portrait",), 414 / 896, (400, 800), "none"),
        ("first_screen_landscape", ("first_screen_landscape",), 896 / 414, (800, 400), "none"),
    ]

    issues: list[str] = []
    warnings: list[str] = []
    found_imgs: dict[str, tuple[Path, Image.Image]] = {}
    summary: dict[str, Any] = {}

    for key, stems, target_ratio, (min_w, min_h), overlay_mode in specs:
        p = find_asset(assets_dir, stems)
        if not p:
            warnings.append(f"[{key}] Missing file in {assets_dir}")
            summary[key] = {"status": "missing"}
            continue
        size_b = p.stat().st_size
        if not is_ascii_clean(p.name):
            issues.append(f"[{key}] Non-ASCII or spaced filename: {p.name}")
        if size_b > MAX_IMAGE_BYTES:
            issues.append(f"[{key}] Exceeds 5MB limit: {size_b / (1024*1024):.2f}MB")

        img = Image.open(p)
        img.load()
        w, h = img.size
        actual_ratio = w / float(h)
        ratio_diff = abs(actual_ratio - target_ratio) / target_ratio
        if ratio_diff > 0.03:
            issues.append(
                f"[{key}] Aspect ratio mismatch: {w}x{h} ({actual_ratio:.3f}) vs expected {target_ratio:.3f}"
            )
        if w < min_w or h < min_h:
            warnings.append(f"[{key}] Low resolution {w}x{h} (recommended >= {min_w}x{min_h})")

        summary[key] = {
            "status": "ok",
            "file": p.name,
            "format": img.format,
            "size": [w, h],
            "bytes": size_b,
        }
        found_imgs[key] = (p, img.convert("RGBA"))

    # Build visual QA contact sheet (1600x920)
    sheet_w, sheet_h = 1600, 920
    sheet = Image.new("RGBA", (sheet_w, sheet_h), (18, 21, 28, 255))
    draw = ImageDraw.Draw(sheet)

    def place_box(key: str, box: tuple[int, int, int, int], label: str, safe_mode: str = "none") -> None:
        x0, y0, x1, y1 = box
        draw.rectangle([x0, y0, x1, y1], fill=(28, 33, 44, 255), outline=(66, 76, 98, 255), width=2)
        draw.text((x0 + 8, y0 + 6), label, fill=(230, 236, 245, 255))
        if key not in found_imgs:
            draw.text((x0 + 14, (y0 + y1) // 2), "MISSING", fill=(235, 110, 110, 255))
            return
        _, im = found_imgs[key]
        pad_top = 28
        avail_w = (x1 - x0) - 16
        avail_h = (y1 - y0) - pad_top - 10
        scale = min(avail_w / im.width, avail_h / im.height)
        nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
        resized = im.resize((nw, nh), Image.Resampling.LANCZOS)

        if safe_mode == "3:4_v":
            overlay = Image.new("RGBA", (nw, nh), (0, 0, 0, 0))
            od = ImageDraw.Draw(overlay)
            band = int(round(nh * 0.125))
            od.rectangle([0, 0, nw, band], fill=(230, 45, 45, 115))
            od.rectangle([0, nh - band, nw, nh], fill=(230, 45, 45, 115))
            od.rectangle([1, band, nw - 2, nh - band], outline=(60, 245, 120, 255), width=3)
            resized = Image.alpha_composite(resized, overlay)
        elif safe_mode == "4:3_h":
            overlay = Image.new("RGBA", (nw, nh), (0, 0, 0, 0))
            od = ImageDraw.Draw(overlay)
            band = int(round(nw * 0.125))
            od.rectangle([0, 0, band, nh], fill=(230, 45, 45, 115))
            od.rectangle([nw - band, 0, nw, nh], fill=(230, 45, 45, 115))
            od.rectangle([band, 1, nw - band, nh - 2], outline=(60, 245, 120, 255), width=3)
            resized = Image.alpha_composite(resized, overlay)

        px = x0 + 8 + (avail_w - nw) // 2
        py = y0 + pad_top + (avail_h - nh) // 2
        sheet.alpha_composite(resized, (px, py))

    draw.text((20, 12), f"Baidu S5 5-Asset Safe-Zone QA Sheet :: {assets_dir.name}", fill=(255, 224, 130, 255))
    place_box("icon", (20, 44, 380, 430), "1:1 ICON (MUST HAVE ZERO TEXT)")
    # 64x64 real thumbnail check for icon
    draw.rectangle([20, 445, 380, 560], fill=(28, 33, 44, 255), outline=(66, 76, 98, 255), width=2)
    draw.text((30, 453), "ICON 64x64 & 48x48 LEGIBILITY CHECK", fill=(230, 236, 245, 255))
    if "icon" in found_imgs:
        _, ic = found_imgs["icon"]
        sheet.alpha_composite(ic.resize((64, 64), Image.Resampling.LANCZOS), (40, 480))
        sheet.alpha_composite(ic.resize((48, 48), Image.Resampling.LANCZOS), (130, 496))

    place_box("cover_9_16", (400, 44, 790, 895), "9:16 COVER (GREEN = 3:4 SAFE ZONE)", safe_mode="3:4_v")
    place_box("cover_16_9", (810, 44, 1580, 470), "16:9 COVER (GREEN = 4:3 SAFE ZONE)", safe_mode="4:3_h")
    place_box("first_screen_portrait", (810, 485, 1100, 895), "FIRST FRAME PORTRAIT (iPhone XR)")
    place_box("first_screen_landscape", (1120, 485, 1580, 895), "FIRST FRAME LANDSCAPE (iPhone XR)")

    if args.out:
        out_path = Path(args.out).resolve()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        sheet.convert("RGB").save(out_path, "PNG")
        print(f"QA sheet saved: {out_path}")

    print(json.dumps({"summary": summary, "issues": issues, "warnings": warnings}, ensure_ascii=False, indent=2))
    if issues:
        return 1
    if warnings:
        return 2
    return 0


def cmd_verify_release(args: argparse.Namespace) -> int:
    zip_path = Path(args.zip_path).resolve()
    if not zip_path.is_file() or not zipfile.is_zipfile(zip_path):
        sys.stderr.write(f"ERROR: Invalid zip file: {zip_path}\n")
        return 1

    hard: list[str] = []
    warn: list[str] = []
    check_data: dict[str, Any] | None = None

    with zipfile.ZipFile(zip_path, "r") as zf:
        infos = zf.infolist()
        names = [i.filename for i in infos]
        if "index.html" not in names:
            hard.append("Root index.html missing from zip.")
        nested_indices = [n for n in names if n != "index.html" and n.lower().endswith("/index.html")]
        if nested_indices:
            hard.append(f"Duplicate nested index.html found: {nested_indices[:3]}")

        if "check_result.data" not in names:
            hard.append("Root check_result.data missing from zip (run official check.py + pack_meta.py).")
        else:
            check_data = json.loads(zf.read("check_result.data").decode("utf-8-sig"))

        bad_names = [
            n for n in names if not n.endswith("/") and not all(32 < ord(c) < 127 for c in n)
        ]
        if bad_names:
            hard.append(f"Non-ASCII paths in zip ({len(bad_names)}): {bad_names[:5]}")

        inline_b64_total = 0
        for info in infos:
            if info.flag_bits & 0x1:
                hard.append(f"Encrypted entry in zip: {info.filename}")
            if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                hard.append(f"Unsupported compression method ({info.compress_type}): {info.filename}")
            if info.filename.startswith("/") or ".." in Path(info.filename).parts:
                hard.append(f"Unsafe path traversal entry: {info.filename}")
            ext = Path(info.filename).suffix.lower()
            if not info.filename.endswith("/") and not info.filename.startswith("bjh_meta/"):
                if ext not in VIDEO_EXTS and info.file_size > MAX_SINGLE_NON_VIDEO_BYTES:
                    hard.append(f"Single file exceeds 10MB limit ({info.file_size/1024/1024:.2f}MB): {info.filename}")
                if ext in TEXT_SCAN_EXTS and info.file_size <= MAX_SINGLE_NON_VIDEO_BYTES:
                    txt = zf.read(info.filename).decode("utf-8", errors="ignore")
                    for m in re.finditer(r"data:[^;'\"]+?;base64,([A-Za-z0-9+/=]+)", txt):
                        inline_b64_total += int(len(m.group(1)) * 0.75)

        if inline_b64_total > MAX_INLINE_BASE64_BYTES:
            hard.append(f"Total inline base64 exceeds 1MB ({inline_b64_total/1024/1024:.2f}MB).")

        actual_files, actual_bytes, actual_digest = compute_package_digest_from_zip(zf)
        if check_data and isinstance(check_data.get("package"), dict):
            rec_files = check_data["package"].get("files")
            rec_bytes = check_data["package"].get("bytes")
            rec_digest = check_data["package"].get("digest")
            if rec_files is not None and rec_files != actual_files:
                hard.append(
                    f"Stale check_result.data: recorded files={rec_files} != actual={actual_files} (re-run check.py!)."
                )
            if rec_bytes is not None and rec_bytes != actual_bytes:
                hard.append(
                    f"Stale check_result.data: recorded bytes={rec_bytes} != actual={actual_bytes} (re-run check.py!)."
                )
            if rec_digest and rec_digest != actual_digest:
                hard.append(
                    f"Stale check_result.data: recorded digest={rec_digest} != actual={actual_digest} (re-run check.py!)."
                )

    meta_out: dict[str, Any] = {}
    if check_data:
        schema = check_data.get("schema")
        res = check_data.get("result")
        hard_cnt = check_data.get("summary", {}).get("hard", check_data.get("hard"))
        orient = check_data.get("orientation", {}).get("value")
        meta = check_data.get("meta", {})
        assets = check_data.get("assets", {})

        if not schema or int(schema) < 3:
            warn.append(f"check_result.data schema={schema} (expected 3).")
        issues_list = check_data.get("issues") or []
        gpu_pf = check_data.get("gpu_preflight") or {}
        only_gpu_coverage_gap = (
            hard_cnt == 1
            and len(issues_list) == 1
            and issues_list[0].get("title") == "GPU 动态检测待补测"
            and gpu_pf.get("status") == "incomplete"
            and not gpu_pf.get("blockers")
        )
        if res not in ("pass", "soft"):
            if only_gpu_coverage_gap:
                warn.append("check_result.data has v16 headless GPU coverage gap (0 blockers, static hard=0).")
            else:
                hard.append(f"check_result.data result='{res}' (must be 'pass' or 'soft').")
        if hard_cnt not in (0, None) and not only_gpu_coverage_gap:
            hard.append(f"check_result.data hard={hard_cnt} (must be 0).")
        if not meta.get("confirmed_by_author"):
            hard.append("meta.confirmed_by_author is not True (confirm title/intro with author first).")
        if not orient or orient == "unknown":
            warn.append(f"orientation='{orient}' (run check.py --set-orientation portrait|landscape).")

        title = meta.get("title", "")
        intro = meta.get("intro", "")
        if len(title) > 15:
            warn.append(f"Title length {len(title)} > 15 chars: '{title}'")
        if len(intro) > 20:
            warn.append(f"Intro length {len(intro)} > 20 chars: '{intro}'")

        asset_statuses = {k: (v.get("status") if isinstance(v, dict) else v) for k, v in assets.items()}
        for req_k in ("icon", "cover_9_16", "cover_16_9", "first_frame_portrait", "first_frame_landscape"):
            st = asset_statuses.get(req_k, "missing")
            if st != "ok":
                warn.append(f"Asset '{req_k}' status is '{st}' (not 'ok').")

        meta_out = {
            "zip": str(zip_path),
            "sizeMB": round(zip_path.stat().st_size / (1024 * 1024), 2),
            "schema": schema,
            "result": res,
            "hard": hard_cnt,
            "orientation": orient,
            "title": title,
            "intro": intro,
            "confirmedByAuthor": meta.get("confirmed_by_author"),
            "assets": asset_statuses,
        }

    print("=== Baidu S5 Final Release Verification ===")
    print(json.dumps({"meta": meta_out, "hard": hard, "warn": warn}, ensure_ascii=False, indent=2))
    if hard:
        return 1
    if warn:
        return 2
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Baidu S5 asset & release packaging helper")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_sync = sub.add_parser("sync-s36", help="Download latest zip from s36 HTTP and unpack safely with .v0.bak")
    p_sync.add_argument("--url", required=True, help="HTTP URL to *-latest.zip on s36")
    p_sync.add_argument("--dest", required=True, help="Destination directory under games/")
    p_sync.set_defaults(func=cmd_sync_s36)

    p_ssh = sub.add_parser("sync-ssh", help="Stream a game dir from s36 or hk2 via SSH tar (no HTTP proxy/rsync)")
    p_ssh.add_argument("--host", required=True, help="SSH host alias (e.g. s36 or hk2)")
    p_ssh.add_argument("--remote-path", required=True, help="Remote game directory containing index.html")
    p_ssh.add_argument("--dest", required=True, help="Destination directory under games/")
    p_ssh.set_defaults(func=cmd_sync_ssh)

    p_ins = sub.add_parser("inspect-assets", help="Validate 5 assets and render safe-zone QA contact sheet")
    p_ins.add_argument("assets_dir", help="Directory containing icon/cover_9_16/cover_16_9/first_screen_*")
    p_ins.add_argument("--out", default=None, help="Output PNG path for visual QA contact sheet")
    p_ins.set_defaults(func=cmd_inspect_assets)

    p_ver = sub.add_parser("verify-release", help="Verify final .zip structure, check_result.data & metadata")
    p_ver.add_argument("zip_path", help="Path to final submission .zip")
    p_ver.set_defaults(func=cmd_verify_release)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
