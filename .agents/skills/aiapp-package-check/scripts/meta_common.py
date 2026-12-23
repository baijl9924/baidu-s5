#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""配套素材与 check_result.data（schema 3）公共约定。零依赖，只用标准库。"""
import hashlib
import json
import os
import struct
import zlib

META_DIR = "bjh_meta"
RESULT_FILE = "check_result.data"
RESULT_SCHEMA = 3

# 过渡期仍豁免历史散落在包根的首屏图；新流程统一落在 bjh_meta/ 下
LEGACY_SHOT_FILES = {"first_screen_portrait.png", "first_screen_landscape.png"}

TITLE_SOFT_MAX = 15
INTRO_SOFT_MAX = 20

# 允许的图片格式与每项素材的规格约定（均为软校验，不合格标 invalid，不阻塞上传）
ASSET_SPECS = {
    "icon": {
        "label": "1:1 应用图标",
        "stem": "icon",
        "ratio": "1:1",
        "ratio_val": 1.0,
        "ratio_tol": 0.02,
        "min_w": 512,
        "min_h": 512,
        "max_bytes": 5 * 1024 * 1024,
        "allowed_mimes": ("image/png", "image/jpeg"),
        "safe_zone": None,
    },
    "cover_9_16": {
        "label": "9:16 竖版封面",
        "stem": "cover_9_16",
        "ratio": "9:16",
        "ratio_val": 9.0 / 16.0,
        "ratio_tol": 0.02,
        "min_w": 720,
        "min_h": 1280,
        "max_bytes": 5 * 1024 * 1024,
        "allowed_mimes": ("image/png", "image/jpeg"),
        "safe_zone": "3:4_center",
    },
    "cover_16_9": {
        "label": "16:9 横版封面",
        "stem": "cover_16_9",
        "ratio": "16:9",
        "ratio_val": 16.0 / 9.0,
        "ratio_tol": 0.02,
        "min_w": 1280,
        "min_h": 720,
        "max_bytes": 5 * 1024 * 1024,
        "allowed_mimes": ("image/png", "image/jpeg"),
        "safe_zone": "4:3_center",
    },
    "first_frame_portrait": {
        "label": "竖屏首帧图",
        "stem": "first_screen_portrait",
        "ratio": "portrait_xr",
        "ratio_val": 828.0 / 1792.0,
        "ratio_tol": 0.05,
        "min_w": 360,
        "min_h": 640,
        "max_bytes": 10 * 1024 * 1024,
        "allowed_mimes": ("image/png",),
        "safe_zone": None,
    },
    "first_frame_landscape": {
        "label": "横屏首帧图",
        "stem": "first_screen_landscape",
        "ratio": "landscape_xr",
        "ratio_val": 1792.0 / 828.0,
        "ratio_tol": 0.05,
        "min_w": 640,
        "min_h": 360,
        "max_bytes": 10 * 1024 * 1024,
        "allowed_mimes": ("image/png",),
        "safe_zone": None,
    },
}

ASSET_ORDER = (
    "icon",
    "cover_9_16",
    "cover_16_9",
    "first_frame_portrait",
    "first_frame_landscape",
)

SOURCE_MODES = ("scratch", "adapt", "existing")
ASSET_SOURCES = ("user", "generated", "composed", "screenshot")
PNG_CAPTURE_KEYWORD = b"aiapp_capture"


def add_png_capture_verdict(png_bytes, verdict):
    """把截图时的加载判定写进 PNG tEXt 块，报告丢失或重建后仍能沿用原判断。"""
    try:
        if png_bytes[:8] != b"\x89PNG\r\n\x1a\n":
            return png_bytes
        payload = PNG_CAPTURE_KEYWORD + b"\0" + json.dumps(
            verdict, ensure_ascii=True, separators=(",", ":")).encode("ascii")
        text_chunk = (struct.pack(">I", len(payload)) + b"tEXt" + payload
                      + struct.pack(">I", zlib.crc32(b"tEXt" + payload) & 0xFFFFFFFF))
        out = bytearray(png_bytes[:8])
        pos, n = 8, len(png_bytes)
        while pos + 12 <= n:
            length = struct.unpack(">I", png_bytes[pos:pos + 4])[0]
            end = pos + 12 + length
            if end > n:
                return png_bytes
            ctype = png_bytes[pos + 4:pos + 8]
            chunk = png_bytes[pos:pos + 12 + length]
            if ctype == b"tEXt":
                data = png_bytes[pos + 8:pos + 8 + length]
                if data.split(b"\0", 1)[0] == PNG_CAPTURE_KEYWORD:
                    pos = end
                    continue
            if ctype == b"IEND":
                out.extend(text_chunk)
                out.extend(chunk)
                return bytes(out)
            out.extend(chunk)
            pos = end
    except Exception:
        pass
    return png_bytes


def read_png_capture_verdict(source):
    """读取 PNG 里的截图判定；source 可为路径或 PNG 字节，找不到返回 None。"""
    try:
        if isinstance(source, (bytes, bytearray)):
            data = bytes(source)
        else:
            with open(source, "rb") as f:
                data = f.read()
        if data[:8] != b"\x89PNG\r\n\x1a\n":
            return None
        pos, n, verdict = 8, len(data), None
        while pos + 12 <= n:
            length = struct.unpack(">I", data[pos:pos + 4])[0]
            end = pos + 12 + length
            if end > n:
                break
            ctype = data[pos + 4:pos + 8]
            chunk = data[pos + 8:pos + 8 + length]
            pos = end
            if ctype == b"tEXt":
                parts = chunk.split(b"\0", 1)
                if len(parts) == 2 and parts[0] == PNG_CAPTURE_KEYWORD:
                    try:
                        value = json.loads(parts[1].decode("ascii"))
                        if isinstance(value, dict):
                            verdict = value
                    except Exception:
                        pass
            elif ctype == b"IEND":
                break
        return verdict
    except Exception:
        return None


def md5_file(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def sniff_image_info(path):
    """零依赖读取真实图片格式与宽高，返回 (mime, width, height) 或 (None, 0, 0)。"""
    try:
        with open(path, "rb") as f:
            data = f.read()
    except Exception:
        return None, 0, 0

    if len(data) >= 24 and data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR":
        w, h = struct.unpack(">II", data[16:24])
        return "image/png", int(w), int(h)

    if len(data) >= 4 and data[:2] == b"\xff\xd8":
        i = 2
        n = len(data)
        while i + 4 <= n:
            while i < n and data[i] != 0xFF:
                i += 1
            while i < n and data[i] == 0xFF:
                i += 1
            if i >= n:
                break
            marker = data[i]
            i += 1
            if marker in (0xD8, 0xD9, 0x01) or (0xD0 <= marker <= 0xD7):
                continue
            if i + 2 > n:
                break
            seg_len = struct.unpack(">H", data[i:i + 2])[0]
            if seg_len < 2 or i + seg_len > n:
                break
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                if i + 7 <= n:
                    h, w = struct.unpack(">HH", data[i + 3:i + 7])
                    return "image/jpeg", int(w), int(h)
                break
            i += seg_len
        return "image/jpeg", 0, 0

    if len(data) >= 10 and data[:6] in (b"GIF87a", b"GIF89a"):
        w, h = struct.unpack("<HH", data[6:10])
        return "image/gif", int(w), int(h)

    if len(data) >= 30 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", 0, 0

    return None, 0, 0


def _sample_png_rgb(png_bytes, exclude=None):
    """对首帧做一次网格采样，供空屏检测和兜底图标取色共用。

    支持非隔行 8-bit RGB/RGBA/Grayscale/Grayscale+Alpha PNG（Chrome CDP 截出的均为此类）。
    返回 RGB 样本列表；解不出格式时返回空列表。
    """
    try:
        if len(png_bytes) < 33 or png_bytes[:8] != b"\x89PNG\r\n\x1a\n":
            return []
        pos = 8
        w = h = bit_depth = color_type = interlace = 0
        idat = bytearray()
        n = len(png_bytes)
        while pos + 12 <= n:
            length = struct.unpack(">I", png_bytes[pos:pos + 4])[0]
            ctype = png_bytes[pos + 4:pos + 8]
            chunk = png_bytes[pos + 8:pos + 8 + length]
            pos += 12 + length
            if ctype == b"IHDR" and len(chunk) >= 13:
                w, h, bit_depth, color_type, _, _, interlace = struct.unpack(">IIBBBBB", chunk[:13])
            elif ctype == b"IDAT":
                idat.extend(chunk)
            elif ctype == b"IEND":
                break
        if w <= 0 or h <= 0 or bit_depth != 8 or interlace != 0:
            return []
        bpp_map = {0: 1, 2: 3, 4: 2, 6: 4}
        if color_type not in bpp_map:
            return []
        bpp = bpp_map[color_type]
        raw = zlib.decompress(bytes(idat))
        stride = w * bpp
        if len(raw) < h * (stride + 1):
            return []

        # 完整反滤波后抽样约 40x40 网格点，评估主色占比与亮度方差
        prev = bytearray(stride)
        row_step = max(1, h // 40)
        col_step = max(1, w // 40)
        samples = []
        idx = 0
        for y in range(h):
            flt = raw[idx]
            idx += 1
            cur = bytearray(raw[idx:idx + stride])
            idx += stride
            if flt == 1:
                for i in range(bpp, stride):
                    cur[i] = (cur[i] + cur[i - bpp]) & 0xFF
            elif flt == 2:
                for i in range(stride):
                    cur[i] = (cur[i] + prev[i]) & 0xFF
            elif flt == 3:
                for i in range(stride):
                    a = cur[i - bpp] if i >= bpp else 0
                    cur[i] = (cur[i] + ((a + prev[i]) >> 1)) & 0xFF
            elif flt == 4:
                for i in range(stride):
                    a = cur[i - bpp] if i >= bpp else 0
                    b = prev[i]
                    c = prev[i - bpp] if i >= bpp else 0
                    p = a + b - c
                    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                    pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                    cur[i] = (cur[i] + pr) & 0xFF
            if y % row_step == 0:
                for x in range(0, w, col_step):
                    if exclude and exclude[0] <= x < exclude[2] and exclude[1] <= y < exclude[3]:
                        continue
                    o = x * bpp
                    if bpp >= 3:
                        r, g, b = cur[o], cur[o + 1], cur[o + 2]
                    else:
                        r = g = b = cur[o]
                    samples.append((r, g, b))
            prev = cur
        return samples
    except Exception:
        return []


def png_theme_color(png_bytes):
    """取大面积、带色相的首帧主色，避免白底、黑边和小块高饱和按钮抢色。"""
    buckets = {}
    for rgb in _sample_png_rgb(png_bytes):
        hi, lo = max(rgb), min(rgb)
        if hi < 36 or lo > 242 or hi - lo < 12:
            continue
        key = tuple(c >> 5 for c in rgb)
        buckets.setdefault(key, []).append(rgb)
    if not buckets:
        return None

    def score(group):
        return sum(1 + (max(rgb) - min(rgb)) / 255 for rgb in group)

    dominant = max(buckets.values(), key=score)
    return "#%02x%02x%02x" % tuple(round(sum(ch) / len(ch)) for ch in zip(*dominant))


def check_png_blank(png_bytes, exclude=None):
    """检测纯白屏/纯黑屏/纯单色屏。无法解码时不判空屏。"""
    try:
        samples = _sample_png_rgb(png_bytes, exclude)
        if not samples:
            return False, None
        total = len(samples)
        # 量化到 16 阶统计主色占比
        buckets = {}
        lumas = []
        for r, g, b in samples:
            key = (r >> 4, g >> 4, b >> 4)
            buckets[key] = buckets.get(key, 0) + 1
            lumas.append(0.299 * r + 0.587 * g + 0.114 * b)
        top_key, top_cnt = max(buckets.items(), key=lambda kv: kv[1])
        dominant_ratio = top_cnt / float(total)
        mean_l = sum(lumas) / float(total)
        std_l = (sum((v - mean_l) ** 2 for v in lumas) / float(total)) ** 0.5

        if dominant_ratio >= 0.985 and std_l < 4.0:
            if mean_l >= 242:
                return True, f"画面疑似纯白屏（主色占比 {dominant_ratio * 100:.1f}%，亮度均值 {mean_l:.0f}）"
            if mean_l <= 14:
                return True, f"画面疑似纯黑屏（主色占比 {dominant_ratio * 100:.1f}%，亮度均值 {mean_l:.0f}）"
            return True, f"画面疑似纯单色空屏（主色占比 {dominant_ratio * 100:.1f}%，亮度标准差 {std_l:.1f}）"
        return False, None
    except Exception:
        return False, None


def find_asset_relpath(root, key):
    """按约定查找某项配套素材在包内的相对路径，优先 bjh_meta/，首帧图兼容旧包根。"""
    spec = ASSET_SPECS[key]
    stem = spec["stem"]
    exts = (".png",) if spec["allowed_mimes"] == ("image/png",) else (".png", ".jpg", ".jpeg")
    for ext in exts:
        relp = f"{META_DIR}/{stem}{ext}"
        if os.path.isfile(os.path.join(root, relp)):
            return relp
    # 过渡兼容：旧版 screenshot.py 把首帧图写在包根
    if key in ("first_frame_portrait", "first_frame_landscape"):
        legacy = f"{stem}.png"
        if os.path.isfile(os.path.join(root, legacy)):
            return legacy
    return None


def inspect_asset(root, key, relp=None, source_hint=None, extra_problems=None, skip_blank_check=False):
    """核验单个配套素材，返回 (schema 3 entry dict, list_of_soft_issues)。"""
    spec = ASSET_SPECS[key]
    relp = relp or find_asset_relpath(root, key)
    if not relp:
        entry = {"path": None, "ratio": spec["ratio"], "status": "missing"}
        if spec["safe_zone"]:
            entry["safe_zone"] = spec["safe_zone"]
        return entry, []

    # 路径安全检查
    norm = relp.replace("\\", "/").lstrip("./")
    abs_p = os.path.join(root, norm)
    if not os.path.isfile(abs_p):
        entry = {"path": None, "ratio": spec["ratio"], "status": "missing"}
        if spec["safe_zone"]:
            entry["safe_zone"] = spec["safe_zone"]
        return entry, []

    size = os.path.getsize(abs_p)
    mime, w, h = sniff_image_info(abs_p)
    digest = md5_file(abs_p)
    problems = list(extra_problems or [])

    if mime not in spec["allowed_mimes"]:
        problems.append(f"真实格式为 {mime or '未知'}，需 {'/'.join(spec['allowed_mimes'])}")
    if size > spec["max_bytes"]:
        problems.append(f"文件体积 {size / 1048576:.2f}MB 超过上限 {spec['max_bytes'] // 1048576}MB")
    if w <= 0 or h <= 0:
        problems.append("无法解析有效图片宽高")
    else:
        actual_ratio = w / float(h)
        target_ratio = spec["ratio_val"]
        if abs(actual_ratio - target_ratio) / target_ratio > spec["ratio_tol"]:
            problems.append(f"宽高比 {w}x{h}（{actual_ratio:.3f}）偏离要求 {spec['ratio']}（{target_ratio:.3f}）")
        if w < spec["min_w"] or h < spec["min_h"]:
            problems.append(f"分辨率 {w}x{h} 低于最低建议 {spec['min_w']}x{spec['min_h']}")

    # 首帧图必须带有截图时的逐方向加载判定。缺少判定时不能只凭图片存在/尺寸正确就判可用。
    if key.startswith("first_frame_") and mime == "image/png":
        capture = read_png_capture_verdict(abs_p)
        if capture is None:
            if not extra_problems:
                problems.append("缺少截图时的加载完成判断，请重新运行 screenshot.py 截取首帧")
        elif not capture.get("ready"):
            reasons = capture.get("reasons") or ["首屏未加载完成"]
            problems.append("首屏未加载完成：" + "；".join(str(x) for x in reasons))
        else:
            # 截图时已结合 DOM 文案/DOM 就绪状态判断过；极简浅色页不要再被像素复验误杀。
            skip_blank_check = True

    # 对首帧图顺手做纯白/纯黑/单色屏复验（即使由 check.py 独立重跑也能拦住坏首帧图）。
    # skip_blank_check：刚由 screenshot.py 判定过（它看得到 DOM 文案，能区分纯色+文案的极简页面），不要再判一次。
    if (key.startswith("first_frame_") and mime == "image/png" and not skip_blank_check
            and not any("纯白屏" in p or "纯黑屏" in p or "单色空屏" in p for p in problems)):
        try:
            with open(abs_p, "rb") as f:
                is_blank, blank_msg = check_png_blank(f.read())
            if is_blank and blank_msg:
                problems.append(blank_msg)
        except Exception:
            pass

    status = "ok" if not problems else "invalid"
    entry = {
        "path": norm,
        "ratio": spec["ratio"],
    }
    if spec["safe_zone"]:
        entry["safe_zone"] = spec["safe_zone"]
    entry.update({
        "mime": mime or "application/octet-stream",
        "width": w,
        "height": h,
        "bytes": size,
        "md5": digest,
        "source": source_hint or ("screenshot" if key.startswith("first_frame_") else "user"),
        "status": status,
    })
    if problems:
        entry["reason"] = "；".join(dict.fromkeys(problems))
    return entry, list(dict.fromkeys(problems))


def scan_all_assets(root, prev_assets=None, skip_blank_keys=()):
    """扫描包内全部 5 项配套图片素材，校验首帧判定、作者复核结论与合成图来源。"""
    prev_assets = prev_assets if isinstance(prev_assets, dict) else {}
    skip_blank_keys = set(skip_blank_keys or ())
    assets = {}
    problems_by_key = {}
    warnings = []
    for key in ASSET_ORDER:
        old = prev_assets.get(key) if isinstance(prev_assets.get(key), dict) else {}
        source_hint = old.get("source") if old.get("source") in ASSET_SOURCES else None
        rel_hint = None
        old_path = old.get("path")
        if isinstance(old_path, str) and not old_path.startswith("/") and ".." not in old_path.split("/"):
            if old_path.startswith(META_DIR + "/") or old_path in LEGACY_SHOT_FILES:
                if os.path.isfile(os.path.join(root, old_path)):
                    rel_hint = old_path

        extra_probs = []
        skip_blank = key in skip_blank_keys
        if key.startswith("first_frame_") and key not in skip_blank_keys:
            cand = rel_hint or find_asset_relpath(root, key)
            cand_abs = os.path.join(root, cand) if cand else ""
            if cand_abs and os.path.isfile(cand_abs):
                capture = read_png_capture_verdict(cand_abs)
                if capture is not None:
                    skip_blank = bool(capture.get("ready"))
                elif old.get("md5") and old["md5"] == md5_file(cand_abs):
                    # 兼容旧包：旧报告里的 invalid 结论继续保留；旧的 ok 没有截图判定，不能直接沿用。
                    if old.get("status") == "invalid" and old.get("reason"):
                        extra_probs.append(old["reason"])
                        skip_blank = False

        entry, probs = inspect_asset(root, key, relp=rel_hint, source_hint=source_hint,
                                     extra_problems=extra_probs, skip_blank_check=skip_blank)
        if entry.get("md5") and old.get("md5") == entry["md5"] and old.get("manual_issue"):
            reason = str(old.get("manual_issue"))
            msg = "人工复核不通过：" + reason
            if msg not in probs:
                probs.append(msg)
            entry["manual_issue"] = reason
            entry["reason"] = "；".join(dict.fromkeys(probs))
            entry["status"] = "invalid"
        assets[key] = entry
        problems_by_key[key] = list(probs)

    # 合成图记录依赖的首帧/独立素材；来源变化或首帧失效时不能继续计为可用。
    for key in ("icon", "cover_9_16", "cover_16_9"):
        entry = assets.get(key) or {}
        if entry.get("source") != "composed":
            continue
        old = prev_assets.get(key) if isinstance(prev_assets.get(key), dict) else {}
        derived = old.get("derived_from") if old.get("md5") == entry.get("md5") else None
        reason = ""
        if not isinstance(derived, dict):
            reason = "合成图缺少来源校验，请重新生成"
        else:
            frames = derived.get("first_frames") or {}
            if not isinstance(frames, dict):
                reason = "合成图来源信息无效，请重新生成"
            else:
                for fk, digest in frames.items():
                    frame = assets.get(fk) or {}
                    if fk not in ("first_frame_portrait", "first_frame_landscape") or not isinstance(digest, str):
                        reason = "合成图来源信息无效，请重新生成"
                        break
                    if frame.get("status") != "ok" or frame.get("md5") != digest:
                        reason = "合成所用的首帧已无效或发生变化，请重新生成"
                        break
            if not reason:
                asset = derived.get("asset")
                if isinstance(asset, dict):
                    rel = asset.get("path")
                    digest = asset.get("md5")
                    abs_src = os.path.join(root, rel) if isinstance(rel, str) else ""
                    if (not abs_src or rel.startswith("/") or ".." in rel.split("/")
                            or not os.path.isfile(abs_src) or md5_file(abs_src) != digest):
                        reason = "合成所用的素材已变化，请重新生成"
        if derived:
            entry["derived_from"] = derived
        if reason:
            entry["status"] = "invalid"
            probs = problems_by_key.setdefault(key, [])
            if reason not in probs:
                probs.append(reason)
            entry["reason"] = "；".join(dict.fromkeys(
                x for x in [entry.get("reason", ""), reason] if x))

    for key in ASSET_ORDER:
        probs = problems_by_key.get(key) or []
        entry = assets[key]
        if probs and entry.get("status") == "invalid":
            label = ASSET_SPECS[key]["label"]
            how = (
                "请排查加载问题或重新运行 screenshot.py 截取加载完成后的首帧图"
                if key.startswith("first_frame_")
                else "请按规格重新生成或裁剪后，用 pack_meta.py 重新写入（或删掉不合格图留空）"
            )
            warnings.append((
                f"配套素材 {label} 不合规（不阻塞上传）",
                f"{entry['path']}：{'；'.join(probs)}",
                how,
            ))
    return assets, warnings


def normalize_meta(prev_meta=None):
    """返回规范化的 meta 对象，缺项填 None / False。"""
    m = prev_meta if isinstance(prev_meta, dict) else {}
    mode = m.get("source_mode")
    if mode not in SOURCE_MODES:
        mode = "existing"
    title = m.get("title")
    intro = m.get("intro")
    return {
        "title": title if isinstance(title, str) and title.strip() else None,
        "intro": intro if isinstance(intro, str) and intro.strip() else None,
        "source_mode": mode,
        "confirmed_by_author": bool(m.get("confirmed_by_author", False)),
    }


def read_result_json(root):
    path = os.path.join(root, RESULT_FILE)
    if not os.path.isfile(path):
        return None
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


def safe_zone_3_4_box(width, height):
    """计算 9:16 竖图内居中 3:4 安全区的像素框 (x0, y0, x1, y1)。"""
    target_h = int(round(width * 4.0 / 3.0))
    if target_h <= height:
        top = (height - target_h) // 2
        return 0, top, width, top + target_h
    target_w = int(round(height * 3.0 / 4.0))
    left = (width - target_w) // 2
    return left, 0, left + target_w, height


def safe_zone_4_3_box(width, height):
    """计算 16:9 横图内居中 4:3 安全区的像素框 (x0, y0, x1, y1)。"""
    target_w = int(round(height * 4.0 / 3.0))
    if target_w <= width:
        left = (width - target_w) // 2
        return left, 0, left + target_w, height
    target_h = int(round(width * 3.0 / 4.0))
    top = (height - target_h) // 2
    return 0, top, width, top + target_h


def safe_zone_box_for_image(width, height, mode="auto"):
    """按图片方向或显式 mode（auto | 3:4 | 4:3）返回 (zone_name, (x0, y0, x1, y1))。"""
    if mode == "3:4" or (mode == "auto" and height >= width):
        return "3:4", safe_zone_3_4_box(width, height)
    return "4:3", safe_zone_4_3_box(width, height)
