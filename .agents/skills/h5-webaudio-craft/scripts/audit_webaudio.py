#!/usr/bin/env python3
"""Static S5 Web Audio compliance auditor + WAV acoustic meter (LUFS / peak / clipping)."""

from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")


def scan_game_dir(game_dir: Path) -> dict[str, Any]:
    hard: list[str] = []
    warn: list[str] = []
    info: dict[str, Any] = {
        "filesScanned": 0,
        "hasAudioContext": False,
        "hasCompressor": False,
        "hasVisibilitySuspend": False,
        "hasPagehide": False,
        "hasBlur": False,
        "hasSetInterval": False,
        "hasClearInterval": False,
    }

    combined_js = []
    for ext in ("*.html", "*.js", "*.mjs"):
        for p in sorted(game_dir.rglob(ext)):
            rel = p.relative_to(game_dir).as_posix()
            if rel.startswith("bjh_meta/") or ".v0.bak" in rel:
                continue
            text = p.read_text(encoding="utf-8-sig", errors="replace")
            info["filesScanned"] += 1

            if p.suffix == ".html":
                if re.search(r"<audio\b", text, re.I):
                    hard.append(f"[{rel}] Forbidden <audio> tag found (S5 requires Web Audio API).")
                if re.search(r"<(audio|video)\b[^>]*\bautoplay\b", text, re.I):
                    hard.append(f"[{rel}] Forbidden autoplay attribute on media element.")
            else:
                combined_js.append((rel, text))
                if re.search(r"\bnew\s+Audio\s*\(", text):
                    hard.append(f"[{rel}] Forbidden `new Audio()` found (use Web Audio API).")
                if re.search(r"createElement\s*\(\s*['\"]audio['\"]\s*\)", text, re.I):
                    hard.append(f"[{rel}] Forbidden dynamic <audio> creation found.")
                if re.search(r"\bcreateAnalyser\s*\(|new\s+AnalyserNode\b", text):
                    warn.append(f"[{rel}] AnalyserNode found — strip idle AnalyserNode from production build.")
                # Only flag raw AudioContext.suspend() calls lacking .catch() inside files that touch AudioContext
                if re.search(r"\b(webkit)?AudioContext\b", text):
                    for m in re.finditer(r"(?:\b(?:ctx|ac|audioCtx|context|this\.ctx|this\._ctx)\s*\.\s*suspend\s*\(\s*\))(?!\s*\.catch)", text):
                        line_no = text[: m.start()].count("\n") + 1
                        snippet = text[m.start() : m.start() + 60].splitlines()[0]
                        if "try" not in text[max(0, m.start() - 120) : m.start()]:
                            warn.append(f"[{rel}:{line_no}] `.suspend()` without `.catch()` guard: `{snippet}`")

    all_js_text = "\n".join(t for _, t in combined_js)
    info["hasAudioContext"] = bool(re.search(r"\b(webkit)?AudioContext\b", all_js_text))
    info["hasCompressor"] = bool(re.search(r"createDynamicsCompressor|DynamicsCompressorNode", all_js_text))
    info["hasVisibilitySuspend"] = bool(
        re.search(r"visibilitychange", all_js_text) and re.search(r"\.suspend\s*\(", all_js_text)
    )
    info["hasPagehide"] = bool(re.search(r"pagehide", all_js_text))
    info["hasBlur"] = bool(re.search(r"addEventListener\s*\(\s*['\"]blur['\"]|onblur", all_js_text))
    info["hasSetInterval"] = bool(re.search(r"\bsetInterval\s*\(", all_js_text))
    info["hasClearInterval"] = bool(re.search(r"\bclearInterval\s*\(", all_js_text))

    if info["hasAudioContext"]:
        if not info["hasVisibilitySuspend"]:
            hard.append("AudioContext used without `visibilitychange` + `.suspend()` lifecycle handling.")
        if not info["hasPagehide"]:
            warn.append("Missing `pagehide` handler to suspend AudioContext & timers on mobile WebView exit.")
        if not info["hasBlur"]:
            warn.append("Missing `window.blur` handler to mute/pause when focus is lost.")
        if not info["hasCompressor"]:
            warn.append("No DynamicsCompressorNode detected on master bus (risk of clipping on stacked SFX).")

    # Check ANY JS file that uses setInterval without clearInterval cleanup
    for rel, text in combined_js:
        if re.search(r"\bsetInterval\s*\(", text) and not re.search(r"\bclearInterval\s*\(", text):
            if "audio" in rel.lower() or re.search(r"bgm|beat|music|scheduler|tickBgm|AudioContext", text, re.I):
                hard.append(f"[{rel}] Uses setInterval (audio/BGM context) without clearInterval cleanup.")
            else:
                warn.append(f"[{rel}] Uses setInterval without clearInterval cleanup (risk of background leak).")

    return {"mode": "static", "gameDir": str(game_dir), "info": info, "hard": hard, "warn": warn}


def measure_wav(wav_path: Path) -> dict[str, Any]:
    import numpy as np
    from scipy.io import wavfile

    sr, data = wavfile.read(str(wav_path))
    arr = data.astype(np.float64)
    if np.issubdtype(data.dtype, np.integer):
        max_val = float(np.iinfo(data.dtype).max)
        arr = arr / max_val
    if arr.ndim == 1:
        arr = arr[:, None]

    peak = float(np.max(np.abs(arr))) if arr.size else 0.0
    peak_dbfs = 20.0 * math.log10(peak) if peak > 1e-12 else -120.0
    rms = float(np.sqrt(np.mean(arr ** 2))) if arr.size else 0.0
    rms_dbfs = 20.0 * math.log10(rms) if rms > 1e-12 else -120.0
    dc_offset = float(np.max(np.abs(np.mean(arr, axis=0)))) if arr.size else 0.0
    clipped_samples = int(np.sum(np.abs(arr) >= 0.999))
    duration_sec = round(arr.shape[0] / float(sr), 3) if sr else 0.0

    ffmpeg_lufs = None
    ffmpeg_peak = None
    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        proc = subprocess.run(
            [
                ffmpeg_bin,
                "-hide_banner",
                "-nostats",
                "-i",
                str(wav_path),
                "-vn",
                "-af",
                "ebur128=peak=true:framelog=quiet",
                "-f",
                "null",
                "-",
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )
        m_i = re.search(r"I:\s*(-?\d+(?:\.\d+)?)\s*LUFS", proc.stderr)
        m_p = re.search(r"Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS", proc.stderr)
        if m_i:
            ffmpeg_lufs = float(m_i.group(1))
        if m_p:
            ffmpeg_peak = float(m_p.group(1))

    hard: list[str] = []
    warn: list[str] = []
    if peak < 1e-4:
        hard.append("Audio file is effectively silent (peak < -80 dBFS).")
    if clipped_samples > 0 or peak_dbfs > -0.3:
        warn.append(f"Clipping detected: peak={peak_dbfs:.2f} dBFS, clipped_samples={clipped_samples} (target <= -1.0 dBTP).")
    if dc_offset > 0.01:
        warn.append(f"High DC offset ({dc_offset:.4f}) — add high-pass filter (~25-30Hz) on master/noise bus.")
    if ffmpeg_lufs is not None and not (-22.0 <= ffmpeg_lufs <= -14.0):
        warn.append(f"Integrated loudness {ffmpeg_lufs} LUFS outside mobile game target (-18 +/- 2 LUFS).")

    return {
        "mode": "wav",
        "file": str(wav_path),
        "sampleRate": sr,
        "channels": int(arr.shape[1]),
        "durationSec": duration_sec,
        "peakDbfs": round(peak_dbfs, 2),
        "rmsDbfs": round(rms_dbfs, 2),
        "dcOffset": round(dc_offset, 5),
        "clippedSamples": clipped_samples,
        "ebur128Lufs": ffmpeg_lufs,
        "ebur128TruePeakDbfs": ffmpeg_peak,
        "hard": hard,
        "warn": warn,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Baidu S5 Web Audio static auditor & WAV meter")
    parser.add_argument("game_dir", nargs="?", help="Game directory for static Web Audio audit")
    parser.add_argument("--wav", default=None, help="WAV file to analyze for LUFS, true peak, clipping, DC offset")
    parser.add_argument("--json", action="store_true", help="Print JSON output")
    args = parser.parse_args()

    if not args.game_dir and not args.wav:
        parser.error("Provide either <game_dir> or --wav <file.wav>.")

    if args.wav:
        result = measure_wav(Path(args.wav).resolve())
    else:
        game_dir = Path(args.game_dir).resolve()
        if not game_dir.is_dir():
            sys.stderr.write(f"ERROR: Directory not found: {game_dir}\n")
            return 1
        result = scan_game_dir(game_dir)

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(f"=== S5 Web Audio Audit ({result['mode']}) ===")
        if result["mode"] == "static":
            inf = result["info"]
            print(
                f"Files={inf['filesScanned']} | AudioContext={inf['hasAudioContext']} | "
                f"Compressor={inf['hasCompressor']} | VisSuspend={inf['hasVisibilitySuspend']} | "
                f"Pagehide={inf['hasPagehide']} | Blur={inf['hasBlur']}"
            )
        else:
            print(
                f"Duration={result['durationSec']}s | Peak={result['peakDbfs']} dBFS | "
                f"RMS={result['rmsDbfs']} dBFS | LUFS={result['ebur128Lufs']} | "
                f"Clipped={result['clippedSamples']} | DC={result['dcOffset']}"
            )
        if result["hard"]:
            print("\n[HARD]")
            for h in result["hard"]:
                print(f"  - {h}")
        if result["warn"]:
            print("\n[WARN]")
            for w in result["warn"]:
                print(f"  - {w}")
        if not result["hard"] and not result["warn"]:
            print("PASS: 0 hard, 0 warn.")

    if result["hard"]:
        return 1
    if result["warn"]:
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
