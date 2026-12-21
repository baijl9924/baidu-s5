#!/usr/bin/env python3
"""True-random anonymous A/B blind-review scaffold for Baidu S5 game evolution.

Subcommands:
  freeze   Compute & lock SHA-256 hash of a rubric markdown file.
  stage    Coin-flip prev vs cand into sanitized Blind-A / Blind-B sandboxes.
  unblind  Verify rubric hash, unblind judge scores, enforce strict monotonic gate.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import secrets
import shutil
import sys
import time
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

STRIP_DIR_NAMES = {
    "bjh_meta",
    "reviews",
    "review",
    "reports",
    "logs",
    ".git",
    "node_modules",
    "__pycache__",
}
STRIP_FILE_NAMES = {
    "check_result.data",
    ".ds_store",
    "thumbs.db",
}
LEAK_KEYWORDS = ("blind", "score", "rubric", "evolution_report", "changelog")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def cmd_freeze(args: argparse.Namespace) -> int:
    rubric = Path(args.rubric).resolve()
    if not rubric.is_file():
        sys.stderr.write(f"ERROR: Rubric not found: {rubric}\n")
        return 1
    digest = sha256_file(rubric)
    payload = {
        "rubricPath": str(rubric),
        "sha256": digest,
        "frozenAt": time.strftime("%Y-%m-%d %H:%M:%S"),
    }
    if args.out:
        out_path = Path(args.out).resolve()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


def should_skip_src(rel_parts: tuple[str, ...], is_dir: bool) -> bool:
    for part in rel_parts:
        low = part.lower()
        if low in STRIP_DIR_NAMES or ".v0.bak" in low:
            return True
    name_low = rel_parts[-1].lower()
    if not is_dir:
        if name_low in STRIP_FILE_NAMES:
            return True
        if name_low.endswith((".md", ".txt", ".log")) and any(k in name_low for k in LEAK_KEYWORDS):
            return True
    return False


FIXED_MTIME = 1735689600  # 2025-01-01 00:00:00 UTC — normalize all mtimes so `ls -l` never leaks newer version


def normalize_tree_mtimes(root: Path) -> None:
    for r, dirs, files in os.walk(root):
        rp = Path(r)
        for f in files:
            os.utime(rp / f, (FIXED_MTIME, FIXED_MTIME))
        for d in dirs:
            os.utime(rp / d, (FIXED_MTIME, FIXED_MTIME))
    os.utime(root, (FIXED_MTIME, FIXED_MTIME))


def copy_sanitized_game(src: Path, dst: Path) -> int:
    dst.mkdir(parents=True, exist_ok=True)
    copied = 0
    for root, dirs, files in os.walk(src):
        root_p = Path(root)
        rel_root = root_p.relative_to(src)
        dirs[:] = [
            d
            for d in dirs
            if not should_skip_src(rel_root.parts + (d,), is_dir=True)
        ]
        for fname in files:
            rel_parts = rel_root.parts + (fname,)
            if should_skip_src(rel_parts, is_dir=False):
                continue
            target = dst / Path(*rel_parts)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(root_p / fname, target)
            copied += 1
    normalize_tree_mtimes(dst)
    return copied


def copy_sanitized_qa(qa_dir: Path, dst_qa: Path, label: str) -> None:
    dst_qa.mkdir(parents=True, exist_ok=True)
    for item in sorted(qa_dir.iterdir()):
        if not item.is_file():
            continue
        if item.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp"):
            shutil.copyfile(item, dst_qa / item.name)
        elif item.name == "qa_report.json":
            try:
                data = json.loads(item.read_text(encoding="utf-8-sig"))
                data["gameDir"] = label
                data["timestamp"] = "BLIND"
                for vp in data.get("viewports", []):
                    if vp.get("screenshot"):
                        vp["screenshot"] = Path(vp["screenshot"]).name
                    if vp.get("playingScreenshot"):
                        vp["playingScreenshot"] = Path(vp["playingScreenshot"]).name
                (dst_qa / "qa_report.json").write_text(
                    json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8"
                )
            except Exception:
                shutil.copyfile(item, dst_qa / item.name)
    normalize_tree_mtimes(dst_qa)


def cmd_stage(args: argparse.Namespace) -> int:
    prev_dir = Path(args.prev).resolve()
    cand_dir = Path(args.cand).resolve()
    sandbox = Path(args.sandbox).resolve()
    key_path = Path(args.key).resolve()

    for label, d in (("prev", prev_dir), ("cand", cand_dir)):
        if not (d / "index.html").is_file():
            sys.stderr.write(f"ERROR: {label} directory missing index.html: {d}\n")
            return 1

    if sandbox in key_path.parents or key_path.parent == sandbox:
        sys.stderr.write("ERROR: --key MUST be stored outside --sandbox to prevent leakage!\n")
        return 1

    if sandbox.exists():
        shutil.rmtree(sandbox)
    sandbox.mkdir(parents=True, exist_ok=True)

    cand_is_a = secrets.choice([True, False])
    mapping = {
        "Blind-A": "cand" if cand_is_a else "prev",
        "Blind-B": "prev" if cand_is_a else "cand",
    }
    src_map = {
        "Blind-A": (cand_dir if cand_is_a else prev_dir, args.cand_qa if cand_is_a else args.prev_qa),
        "Blind-B": (prev_dir if cand_is_a else cand_dir, args.prev_qa if cand_is_a else args.cand_qa),
    }

    counts = {}
    for blind_label, (g_dir, qa_opt) in src_map.items():
        slot_root = sandbox / blind_label
        counts[blind_label] = copy_sanitized_game(g_dir, slot_root / "src")
        if qa_opt:
            qa_p = Path(qa_opt).resolve()
            if qa_p.is_dir():
                copy_sanitized_qa(qa_p, slot_root / "qa", blind_label)

    key_payload = {
        "createdAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "sandbox": str(sandbox),
        "prevSource": str(prev_dir),
        "candSource": str(cand_dir),
        "mapping": mapping,
        "fileCounts": counts,
    }
    key_path.parent.mkdir(parents=True, exist_ok=True)
    key_path.write_text(json.dumps(key_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    # Do NOT print which side is cand/prev to stdout, so transcripts stay blind until unblind!
    print("=== Blind A/B Sandbox Staged ===")
    print(f"Sandbox : {sandbox}")
    print(f"Blind-A : {counts['Blind-A']} files")
    print(f"Blind-B : {counts['Blind-B']} files")
    print(f"Key file: {key_path} (DO NOT pass to judge subagents)")
    return 0


def cmd_unblind(args: argparse.Namespace) -> int:
    key_data = json.loads(Path(args.key).resolve().read_text(encoding="utf-8-sig"))
    score_data = json.loads(Path(args.scores).resolve().read_text(encoding="utf-8-sig"))

    if args.rubric and args.rubric_lock:
        lock = json.loads(Path(args.rubric_lock).resolve().read_text(encoding="utf-8-sig"))
        actual_hash = sha256_file(Path(args.rubric).resolve())
        if actual_hash != lock.get("sha256"):
            sys.stderr.write(
                f"ERROR: Rubric SHA-256 mismatch! Expected {lock.get('sha256')}, got {actual_hash}\n"
            )
            return 1

    mapping = key_data["mapping"]
    judges = score_data.get("judges", [])
    if not judges:
        sys.stderr.write("ERROR: scores.json has empty 'judges' array.\n")
        return 1

    total_w = sum(float(j["weight"]) for j in judges)
    if total_w <= 0:
        sys.stderr.write("ERROR: Sum of judge weights must be > 0.\n")
        return 1

    prev_weighted = 0.0
    cand_weighted = 0.0
    cand_redlines = 0
    rows = []

    for j in judges:
        w = float(j["weight"]) / total_w
        a_score = float(j["blind_a"])
        b_score = float(j["blind_b"])
        a_rl = int(j.get("redlines_a", 0))
        b_rl = int(j.get("redlines_b", 0))

        if mapping["Blind-A"] == "cand":
            cand_s, prev_s = a_score, b_score
            c_rl, p_rl = a_rl, b_rl
        else:
            cand_s, prev_s = b_score, a_score
            c_rl, p_rl = b_rl, a_rl

        cand_weighted += cand_s * w
        prev_weighted += prev_s * w
        cand_redlines += c_rl
        rows.append(
            {
                "role": j["role"],
                "weight": round(w, 4),
                "prev": prev_s,
                "cand": cand_s,
                "delta": round(cand_s - prev_s, 2),
                "candRedlines": c_rl,
                "prevRedlines": p_rl,
            }
        )

    delta = round(cand_weighted - prev_weighted, 3)
    accepted = (cand_redlines == 0) and (delta >= args.min_delta)

    result = {
        "decision": "ACCEPT" if accepted else "REJECT",
        "mapping": mapping,
        "prevWeighted": round(prev_weighted, 2),
        "candWeighted": round(cand_weighted, 2),
        "netDelta": round(delta, 2),
        "minDeltaRequired": args.min_delta,
        "candTotalRedlines": cand_redlines,
        "breakdown": rows,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if accepted else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="Baidu S5 blind A/B evolution helper")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_f = sub.add_parser("freeze", help="Compute & freeze rubric SHA-256")
    p_f.add_argument("rubric", help="Path to rubric_v0.md")
    p_f.add_argument("--out", default=None, help="Output lock json path")
    p_f.set_defaults(func=cmd_freeze)

    p_s = sub.add_parser("stage", help="Create sanitized random Blind-A / Blind-B sandbox")
    p_s.add_argument("--prev", required=True, help="Previous accepted game dir")
    p_s.add_argument("--cand", required=True, help="Candidate new game dir")
    p_s.add_argument("--prev-qa", default=None, help="Optional QA output dir for prev")
    p_s.add_argument("--cand-qa", default=None, help="Optional QA output dir for cand")
    p_s.add_argument("--sandbox", required=True, help="Output sandbox dir containing Blind-A & Blind-B")
    p_s.add_argument("--key", required=True, help="Secret key JSON path (MUST be outside sandbox)")
    p_s.set_defaults(func=cmd_stage)

    p_u = sub.add_parser("unblind", help="Unblind scores and evaluate strict monotonic gate")
    p_u.add_argument("--key", required=True, help="Secret key JSON from stage")
    p_u.add_argument("--scores", required=True, help="Judge scores JSON")
    p_u.add_argument("--rubric", default=None, help="Optional rubric path for SHA-256 verification")
    p_u.add_argument("--rubric-lock", default=None, help="Optional frozen lock JSON from freeze")
    p_u.add_argument("--min-delta", type=float, default=0.01, help="Minimum strict net gain required")
    p_u.set_defaults(func=cmd_unblind)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
