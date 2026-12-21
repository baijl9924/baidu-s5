#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""配套素材校验、兜底合成、安全区自检与 check_result.data（schema 3）统一落盘工具。零依赖，只用标准库。

用法：
  # 1. 写入文案与已有/已生成的 1:1 / 9:16（3:4安全区）/ 16:9（4:3安全区）图到目录或 zip
  python3 pack_meta.py <包目录|包.zip> \
    --title "应用标题" --intro "一句话玩法简介" --source-mode scratch --confirmed \
    --icon /path/icon.png --cover-9-16 /path/cover_9_16.png --cover-16-9 /path/cover_16_9.png

  # 2. 无生图工具时：基于已有首帧图 + 标题，用本机 Chrome 兜底合成缺失的 1:1 / 9:16 / 16:9 图
  python3 pack_meta.py <包目录|包.zip> --title "应用标题" --intro "一句话简介" --compose-fallback

  # 3. 检查安全区（自动按竖图裁居中 3:4、横图裁居中 4:3；也可 --safe-zone-ratio 3:4|4:3 指定）
  python3 pack_meta.py --check-safe-zone /path/cover_9_16.png --safe-zone-out /tmp/crop_3_4.png
  python3 pack_meta.py --check-safe-zone /path/cover_16_9.png --safe-zone-out /tmp/crop_4_3.png

  # 4. 将目录打成干净的可上传 zip（包含 bjh_meta/ 与 check_result.data，排除系统杂文件）
  python3 pack_meta.py <包目录> --pack-zip            # 默认在包目录旁生成同名 zip
  python3 pack_meta.py <包目录> --pack-zip /path/out.zip

所有配套素材均为非阻塞补充项：缺失标 missing，不合格标 invalid 并给出软提示，不会拦截代码包上传。
严禁将图片 Base64 写入 check_result.data，图片统一落在包内 bjh_meta/ 下。
"""
import argparse
import atexit
import base64
import html as html_lib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from meta_common import (
    ASSET_ORDER,
    ASSET_SOURCES,
    ASSET_SPECS,
    INTRO_SOFT_MAX,
    LEGACY_SHOT_FILES,
    META_DIR,
    RESULT_FILE,
    RESULT_SCHEMA,
    SOURCE_MODES,
    TITLE_SOFT_MAX,
    md5_file,
    normalize_meta,
    png_theme_color,
    read_result_json,
    safe_zone_box_for_image,
    scan_all_assets,
    sniff_image_info,
)
import screenshot as shot_mod


COMPOSE_TARGETS = {
    "icon": (1024, 1024),
    "cover_9_16": (1080, 1920),
    "cover_16_9": (1920, 1080),
}

EXCLUDE_NAMES = {".DS_Store", "Thumbs.db", ".git", "__MACOSX", "node_modules", "__pycache__"}


def _ext_for_mime(mime):
    if mime == "image/jpeg":
        return ".jpg"
    return ".png"


def _render_html_to_png(chrome, html_text, width, height, timeout=20.0):
    """用本机 Chrome Headless + CDP 渲染一段离线 HTML 并导出精确尺寸的 PNG 字节。"""
    tmp_dir = tempfile.mkdtemp(prefix="aiapp-compose-")
    try:
        index_path = os.path.join(tmp_dir, "compose.html")
        with open(index_path, "w", encoding="utf-8") as f:
            f.write(html_text)
        srv, port = shot_mod.serve(tmp_dir)
        proc = None
        try:
            proc, cdp = shot_mod.launch(chrome)
            cdp.send("Emulation.setDeviceMetricsOverride", {
                "width": width,
                "height": height,
                "deviceScaleFactor": 1,
                "mobile": False,
            })
            cdp.send("Page.navigate", {"url": f"http://127.0.0.1:{port}/compose.html"})
            deadline = time.monotonic() + timeout
            while time.monotonic() < deadline:
                evs = cdp.drain(0.25)
                if any(ev.get("method") == "Page.loadEventFired" for ev in evs):
                    break
            time.sleep(0.3)
            cdp.send("Runtime.evaluate", {
                "expression": "Promise.all(Array.from(document.images).map(i => i.complete ? 0 : new Promise(r => {i.onload = i.onerror = r;})))",
                "awaitPromise": True,
            })
            # 仅独立素材模板需要计算可见边界；解码失败或全透明时不能把纯底色当成图标。
            prepared = cdp.send("Runtime.evaluate", {
                "expression": "typeof fitSubject === 'function' ? fitSubject() : true",
                "returnByValue": True,
            })
            if prepared.get("result", {}).get("value") is False:
                return None
            res = cdp.send("Page.captureScreenshot", {
                "format": "png",
                "clip": {"x": 0, "y": 0, "width": width, "height": height, "scale": 1},
            })
            return base64.b64decode(res["data"])
        finally:
            if proc:
                proc.kill()
                proc.wait()
            srv.shutdown()
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def _img_data_url(path):
    if not path or not os.path.isfile(path):
        return ""
    mime, _, _ = sniff_image_info(path)
    if not mime:
        return ""
    with open(path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _mix_hex(color, target):
    r, g, b = int(color[1:3], 16), int(color[3:5], 16), int(color[5:7], 16)
    tr, tg, tb = target
    return "#%02x%02x%02x" % tuple(round(c + (t - c) * 0.55) for c, t in ((r, tr), (g, tg), (b, tb)))


def _icon_bg_css(raw):
    if not raw:
        # 黑白应用或无法解码首帧时保留中性底色。
        return "radial-gradient(circle at 30% 25%, #fafafa 0%, #e8e8e8 55%, #d0d0d0 100%)"
    color = raw.strip()
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        sys.exit(f"--icon-bg 需要 #RRGGBB 格式，收到的是 {raw}")
    return f"radial-gradient(circle at 30% 25%, {_mix_hex(color, (255, 255, 255))} 0%, {color} 55%, {_mix_hex(color, (25, 30, 42))} 100%)"


def _asset_icon_bg(root, frames, orientation, override, derived):
    """只把实际用于取色的首帧记为依赖；指定底色的图标仍仅依赖主体素材。"""
    if override is not None:
        return _icon_bg_css(override)
    preferred = "landscape" if orientation == "landscape" else "portrait"
    sampled = {}
    for orient in sorted(frames, key=lambda o: o != preferred):
        rel, digest = frames[orient]
        sampled["first_frame_" + orient] = digest
        with open(os.path.join(root, rel), "rb") as f:
            color = png_theme_color(f.read())
        if color:
            derived["first_frames"] = sampled
            print(f"图标底色：从 {rel} 提取主色 {color}")
            return _icon_bg_css(color)
    if sampled:
        # 后续首帧变化可能改变当前“无彩色主色”的中性渐变决策。
        derived["first_frames"] = sampled
    print("提示：有效首帧未提取到彩色主色，图标使用中性渐变，可用 --icon-bg 指定底色。")
    return _icon_bg_css(None)


def _parse_crop(raw):
    nums = re.fullmatch(r"\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*", raw or "")
    if not nums:
        sys.exit(f"--icon-crop 需要 x0,y0,x1,y1 四个像素整数，收到的是 {raw}")
    return tuple(int(x) for x in nums.groups())


def _square_crop(w, h, x0, y0, x1, y1):
    if not (0 <= x0 < x1 <= w and 0 <= y0 < y1 <= h):
        sys.exit(f"--icon-crop 超出首帧范围：图片 {w}x{h}，裁剪框 {x0},{y0},{x1},{y1}")
    side = max(x1 - x0, y1 - y0)
    if side > min(w, h):
        sys.exit(f"--icon-crop 的主体框无法扩成图片内的 1:1：图片 {w}x{h}，框 {x0},{y0},{x1},{y1}")
    cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    nx0 = max(0, min(w - side, int(round(cx - side / 2.0))))
    ny0 = max(0, min(h - side, int(round(cy - side / 2.0))))
    return nx0, ny0, nx0 + side, ny0 + side


def _png_has_alpha(path):
    try:
        with open(path, "rb") as f:
            data = f.read(65536)
        if data[:8] != b"\x89PNG\r\n\x1a\n":
            return False
        color_type = None
        pos = 8
        while pos + 12 <= len(data):
            length = int.from_bytes(data[pos:pos + 4], "big")
            ctype = data[pos + 4:pos + 8]
            if ctype == b"IHDR" and length >= 13:
                color_type = data[pos + 8 + 9]
            if ctype == b"tRNS":
                return True
            if ctype in (b"IDAT", b"IEND"):
                break
            pos += 12 + length
        return color_type in (4, 6)
    except Exception:
        return False


def _icon_asset_candidates(root):
    out, skip = [], {META_DIR, ".git", "node_modules", "__MACOSX"}
    for dp, dns, fns in os.walk(root):
        dns[:] = [d for d in dns if d not in skip]
        for fn in fns:
            if not fn.lower().endswith(".png"):
                continue
            p = os.path.join(dp, fn)
            mime, w, h = sniff_image_info(p)
            if mime != "image/png" or min(w, h) < 128 or max(w, h) > 4096:
                continue
            if os.path.getsize(p) > 15 * 1024 * 1024 or not _png_has_alpha(p):
                continue
            rel = os.path.relpath(p, root).replace(os.sep, "/")
            out.append((min(w, h), os.path.getsize(p), rel))
    out.sort(reverse=True)
    return [rel for _, _, rel in out]


def _resolve_package_asset(root, rel):
    rel = (rel or "").replace("\\", "/").lstrip("./")
    if not rel or rel.startswith("/") or ".." in rel.split("/"):
        sys.exit(f"--icon-asset 需要传包内相对路径，收到的是 {rel}")
    abs_p = os.path.realpath(os.path.join(root, rel))
    root_abs = os.path.realpath(root)
    if not abs_p.startswith(root_abs + os.sep) or not os.path.isfile(abs_p):
        sys.exit(f"找不到包内图标主体素材：{rel}")
    mime, w, h = sniff_image_info(abs_p)
    if mime not in ("image/png", "image/jpeg") or w <= 0 or h <= 0:
        sys.exit(f"图标主体素材不是有效 PNG/JPEG：{rel}")
    return rel, abs_p, w, h


def _build_icon_asset_html(asset_url, bg_css):
    return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:1024px;height:1024px;overflow:hidden;position:relative;background:{bg_css};}}
img{{position:absolute;width:100%;height:100%;object-fit:contain;}}
</style></head><body><img src="{asset_url}" alt=""/>
<script>
function fitSubject() {{
  const img = document.images[0];
  const w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) return false;
  // 只用缩略像素计算可见边界，最终仍由浏览器按原图等比渲染。
  const canvas = document.createElement('canvas');
  const ratio = Math.min(1, 1024 / Math.max(w, h));
  const cw = canvas.width = Math.max(1, Math.round(w * ratio));
  const ch = canvas.height = Math.max(1, Math.round(h * ratio));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, cw, ch);
  const pixels = ctx.getImageData(0, 0, cw, ch).data;
  let left = cw, top = ch, right = 0, bottom = 0;
  for (let y = 0; y < ch; y++) {{
    for (let x = 0; x < cw; x++) {{
      if (pixels[4 * (y * cw + x) + 3] < 16) continue;
      left = Math.min(left, x); right = Math.max(right, x + 1);
      top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
    }}
  }}
  if (right <= left || bottom <= top) return false;
  const scale = 1024 * 0.70 / Math.max((right - left) * w / cw, (bottom - top) * h / ch);
  img.style.width = w * scale + 'px';
  img.style.height = h * scale + 'px';
  img.style.left = 512 - (left + right) * w * scale / (2 * cw) + 'px';
  img.style.top = 512 - (top + bottom) * h * scale / (2 * ch) + 'px';
  return true;
}}
</script></body></html>"""


def _build_icon_crop_html(frame_url, w, h, x0, y0, x1, y1, bg_css):
    side = x1 - x0
    scale = 1024.0 / side
    return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:1024px;height:1024px;overflow:hidden;position:relative;background:{bg_css};}}
.frame{{position:absolute;inset:0;overflow:hidden;}}
.frame img{{position:absolute;left:{-x0 * scale:.3f}px;top:{-y0 * scale:.3f}px;
  width:{w * scale:.3f}px;height:{h * scale:.3f}px;max-width:none;max-height:none;}}
</style></head><body><div class="frame"><img src="{frame_url}" alt=""/></div></body></html>"""


def _build_compose_html(key, title, intro, shot_portrait_url, shot_landscape_url):
    """生成无生图工具时的离线兜底排版 HTML（仅用于 Chrome 截图导出，绝不把 Base64 写进 data）。"""
    safe_title = html_lib.escape((title or "AI 互动应用").strip())
    safe_intro = html_lib.escape((intro or "点击即玩 · 互动体验").strip())
    p_bg = shot_portrait_url or shot_landscape_url
    l_bg = shot_landscape_url or shot_portrait_url
    font_stack = "'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"

    if key == "icon":
        # 1:1 图标：满幅铺满正方形（不画内层圆角外框，避免平台再裁圆角时出现套框），严格禁字
        bg_layer = (
            f'<img class="full" src="{p_bg}" alt=""/>'
            if p_bg else
            '<div class="orb orb1"></div><div class="orb orb2"></div><div class="glyph"></div>'
        )
        return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:1024px;height:1024px;overflow:hidden;position:relative;
  background:radial-gradient(circle at 28% 22%, #3b82f6 0%, #1d2b64 58%, #0f172a 100%);}}
.full{{position:absolute;inset:0;width:1024px;height:1024px;object-fit:cover;object-position:center 42%;}}
.orb{{position:absolute;border-radius:50%;filter:blur(60px);opacity:0.65;}}
.orb1{{width:520px;height:520px;left:-80px;top:-60px;background:#38bdf8;}}
.orb2{{width:560px;height:560px;right:-100px;bottom:-100px;background:#f472b6;}}
.glyph{{position:absolute;left:262px;top:262px;width:500px;height:500px;border-radius:140px;
  background:linear-gradient(135deg,#ffffff 0%,#e0f2fe 100%);
  box-shadow:0 32px 80px rgba(0,0,0,0.35);}}
</style></head><body>{bg_layer}</body></html>"""

    if key == "cover_9_16":
        # 9:16 竖版封面：严格遵守居中 3:4 安全区（1080x1920 中 y=240..1680，共 1440px 高）
        # 上下各 240px（12.5%）只放自然延展背景，主体图与标题全部稳稳落在安全区内（y=290..1630）
        bg_img = f'<img class="bg" src="{p_bg}" alt=""/>' if p_bg else ""
        stage_img = (
            f'<div class="shot"><img src="{p_bg}" alt=""/></div>'
            if p_bg else
            '<div class="shot placeholder"><div class="dot"></div></div>'
        )
        return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:1080px;height:1920px;overflow:hidden;position:relative;font-family:{font_stack};
  background:linear-gradient(165deg,#0f172a 0%,#1e293b 50%,#0b132b 100%);color:#fff;}}
.bg{{position:absolute;inset:-48px;width:1176px;height:2016px;object-fit:cover;
  filter:blur(34px) saturate(1.2) brightness(0.52);}}
.scrim{{position:absolute;inset:0;
  background:linear-gradient(180deg, rgba(10,15,30,0.38) 0%, rgba(10,15,30,0.12) 22%,
  rgba(10,15,30,0.18) 76%, rgba(10,15,30,0.52) 100%);}}
/* 居中 3:4 安全区：top=240px, height=1440px；内容进一步内缩到 290px..1630px 确保绝不压线 */
.safe-zone{{position:absolute;left:72px;right:72px;top:290px;height:1340px;
  display:flex;flex-direction:column;align-items:center;justify-content:space-between;}}
.head{{width:100%;text-align:center;padding:8px 12px 0;}}
.title{{font-size:84px;font-weight:800;line-height:1.18;letter-spacing:2px;color:#ffffff;
  text-shadow:0 8px 28px rgba(0,0,0,0.55);word-break:break-word;}}
.intro{{margin-top:24px;display:inline-block;padding:14px 32px;border-radius:999px;
  background:rgba(255,255,255,0.16);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.28);
  font-size:34px;font-weight:500;line-height:1.35;color:rgba(255,255,255,0.95);max-width:100%;}}
.shot{{width:720px;height:1020px;border-radius:40px;overflow:hidden;
  box-shadow:0 36px 96px rgba(0,0,0,0.58), 0 0 0 3px rgba(255,255,255,0.22);background:#111827;}}
.shot img{{width:100%;height:100%;object-fit:cover;object-position:center top;}}
.shot.placeholder{{display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 50% 45%,#38bdf8 0%,#1e3a8a 65%,#0f172a 100%);}}
.dot{{width:280px;height:280px;border-radius:72px;background:rgba(255,255,255,0.85);}}
</style></head><body>{bg_img}<div class="scrim"></div>
<div class="safe-zone">
  <div class="head">
    <div class="title">{safe_title}</div>
    <div class="intro">{safe_intro}</div>
  </div>
  {stage_img}
</div></body></html>"""

    # 16:9 横版封面（1920x1080）：严格遵守居中 4:3 安全区（x=240..1680，宽 1440px，左右各留 240px/12.5% 延展背景）
    # 所有标题、简介与主体画面卡片严格内缩在 x=300..1620（宽 1320px）内，裁 4:3 绝不切字切人
    card_src = p_bg or l_bg
    bg_img = f'<img class="bg" src="{card_src}" alt=""/>' if card_src else ""
    card_img = (
        f'<div class="card"><img src="{card_src}" alt=""/></div>'
        if card_src else
        '<div class="card placeholder"><div class="dot"></div></div>'
    )
    t_len = len((title or "").strip())
    title_px = 68 if t_len <= 9 else (58 if t_len <= 13 else 50)
    return f"""<!doctype html>
<html><head><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:1920px;height:1080px;overflow:hidden;position:relative;font-family:{font_stack};
  background:linear-gradient(135deg,#0f172a 0%,#1e293b 55%,#0b132b 100%);color:#fff;}}
.bg{{position:absolute;inset:-48px;width:2016px;height:1176px;object-fit:cover;
  filter:blur(36px) saturate(1.2) brightness(0.46);}}
.scrim{{position:absolute;inset:0;
  background:linear-gradient(90deg, rgba(10,15,30,0.68) 0%, rgba(10,15,30,0.44) 52%, rgba(10,15,30,0.34) 100%);}}
/* 居中 4:3 安全区：x=240..1680（宽 1440px）；进一步内缩到 left=300, width=1320, top=84..996 */
.safe-zone{{position:absolute;left:300px;width:1320px;top:84px;height:912px;
  display:flex;align-items:center;justify-content:space-between;gap:64px;}}
.left{{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;}}
.title{{font-size:{title_px}px;font-weight:800;line-height:1.22;letter-spacing:1.5px;color:#fff;
  text-shadow:0 8px 28px rgba(0,0,0,0.52);word-break:keep-all;overflow-wrap:break-word;}}
.intro{{margin-top:30px;font-size:34px;font-weight:500;line-height:1.5;color:rgba(255,255,255,0.92);}}
.card{{width:490px;height:860px;flex-shrink:0;border-radius:36px;overflow:hidden;
  box-shadow:0 32px 92px rgba(0,0,0,0.58), 0 0 0 3px rgba(255,255,255,0.22);background:#111827;}}
.card img{{width:100%;height:100%;object-fit:cover;object-position:center top;}}
.card.placeholder{{display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 50% 45%,#38bdf8 0%,#1e3a8a 70%,#0f172a 100%);}}
.dot{{width:220px;height:220px;border-radius:64px;background:rgba(255,255,255,0.85);}}
</style></head><body>{bg_img}<div class="scrim"></div>
<div class="safe-zone">
  <div class="left">
    <div class="title">{safe_title}</div>
    <div class="intro">{safe_intro}</div>
  </div>
  {card_img}
</div></body></html>"""


def export_safe_zone_crop(img_path, out_path, mode="auto", chrome_opt=None):
    """裁出封面的居中安全区自检图（9:16 竖图裁居中 3:4；16:9 横图裁居中 4:3；纯本地自检不打进包）。"""
    img_path = os.path.abspath(img_path)
    mime, w, h = sniff_image_info(img_path)
    if not mime or w <= 0 or h <= 0:
        sys.exit(f"无法解析图片尺寸或格式：{img_path}")
    zone_name, (x0, y0, x1, y1) = safe_zone_box_for_image(w, h, mode=mode)
    cw, ch = x1 - x0, y1 - y0
    print(f"原图：{w}x{h}（{mime}）")
    if zone_name == "3:4":
        print(f"居中 3:4 安全区：x={x0}..{x1}, y={y0}..{y1}（{cw}x{ch}，"
              f"顶部裁掉 {y0}px / {y0 / h * 100:.1f}%，底部裁掉 {h - y1}px / {(h - y1) / h * 100:.1f}%）")
    else:
        print(f"居中 4:3 安全区：x={x0}..{x1}, y={y0}..{y1}（{cw}x{ch}，"
              f"左侧裁掉 {x0}px / {x0 / w * 100:.1f}%，右侧裁掉 {w - x1}px / {(w - x1) / w * 100:.1f}%）")
    if not out_path:
        return (x0, y0, x1, y1), None

    out_path = os.path.abspath(out_path)
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg:
        r = subprocess.run(
            [ffmpeg, "-y", "-hide_banner", "-loglevel", "error", "-i", img_path,
             "-vf", f"crop={cw}:{ch}:{x0}:{y0}", out_path],
            capture_output=True, text=True,
        )
        if r.returncode == 0 and os.path.isfile(out_path):
            print(f"已导出居中 {zone_name} 安全区裁切自检图（ffmpeg）：{out_path}")
            return (x0, y0, x1, y1), out_path

    chrome = shot_mod.find_chrome(chrome_opt)
    if not chrome:
        sys.exit(f"导出 {zone_name} 自检图需要本机 ffmpeg 或 Chrome，当前两者都未找到（安全区坐标已在上方打印）")

    data_url = _img_data_url(img_path)
    max_edge = max(cw, ch)
    scale = min(1.0, 1200.0 / max_edge)
    vw, vh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    crop_html = (
        f"<!doctype html><html><head><meta charset='utf-8'><style>"
        f"html,body{{margin:0;padding:0;width:{vw}px;height:{vh}px;overflow:hidden;position:relative;}}"
        f"img{{position:absolute;left:{-x0 * scale:.2f}px;top:{-y0 * scale:.2f}px;"
        f"width:{w * scale:.2f}px;height:{h * scale:.2f}px;display:block;}}"
        f"</style></head><body><img src='{data_url}'/></body></html>"
    )
    png = _render_html_to_png(chrome, crop_html, vw, vh)
    with open(out_path, "wb") as f:
        f.write(png)
    print(f"已导出居中 {zone_name} 安全区裁切自检图（Chrome）：{out_path}")
    return (x0, y0, x1, y1), out_path


def _install_asset_file(root, key, src_path):
    """将外部图片文件拷贝进 root/bjh_meta/<stem>.<ext>，清理同 stem 旧扩展名，返回包内相对路径。"""
    src_path = os.path.abspath(src_path)
    if not os.path.isfile(src_path):
        sys.exit(f"找不到素材文件（{key}）：{src_path}")
    mime, _, _ = sniff_image_info(src_path)
    spec = ASSET_SPECS[key]
    ext = _ext_for_mime(mime) if mime in spec["allowed_mimes"] else (os.path.splitext(src_path)[1].lower() or ".png")
    meta_abs = os.path.join(root, META_DIR)
    os.makedirs(meta_abs, exist_ok=True)
    stem = spec["stem"]
    for old_ext in (".png", ".jpg", ".jpeg", ".webp"):
        old_p = os.path.join(meta_abs, stem + old_ext)
        if os.path.isfile(old_p) and os.path.abspath(old_p) != src_path:
            os.remove(old_p)
    relp = f"{META_DIR}/{stem}{ext}"
    dst_p = os.path.join(root, relp)
    if os.path.abspath(dst_p) != src_path:
        shutil.copy2(src_path, dst_p)
    return relp


def _write_entries_into_zip(zip_path, entries, remove_prefixes=(), remove_names=()):
    """原子更新 zip：覆盖写入 entries（relpath -> bytes），可选剔除旧路径。"""
    tmp = ""
    skip_names = set(entries.keys()) | set(remove_names)
    with zipfile.ZipFile(zip_path) as src:
        keep = []
        for zi in src.infolist():
            if zi.filename in skip_names:
                continue
            if any(zi.filename.startswith(pref) for pref in remove_prefixes):
                continue
            keep.append(zi)
        fd, tmp = tempfile.mkstemp(dir=os.path.dirname(zip_path) or ".", suffix=".zip")
        os.close(fd)
        try:
            with zipfile.ZipFile(tmp, "w") as dst:
                for zi in keep:
                    if zi.is_dir():
                        dst.writestr(zi, b"")
                        continue
                    with src.open(zi) as fin, dst.open(zi, "w") as fout:
                        shutil.copyfileobj(fin, fout, 1 << 20)
                for name, data in entries.items():
                    zi = zipfile.ZipInfo(name, time.localtime()[:6])
                    is_img = name.lower().endswith((".png", ".jpg", ".jpeg"))
                    zi.compress_type = zipfile.ZIP_STORED if is_img else zipfile.ZIP_DEFLATED
                    zi.external_attr = 0o644 << 16
                    dst.writestr(zi, data)
            shutil.copystat(zip_path, tmp)
            os.replace(tmp, zip_path)
        except Exception:
            if tmp and os.path.isfile(tmp):
                os.remove(tmp)
            raise


def pack_dir_to_zip(root, out_zip):
    """把目录打成干净可上传的 zip（UTF-8，Store/Deflate，过滤 .DS_Store/.git/node_modules）。"""
    out_zip = os.path.abspath(out_zip)
    out_dir = os.path.dirname(out_zip)
    os.makedirs(out_dir, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=out_dir, suffix=".zip")
    os.close(fd)
    output_names = {os.path.basename(out_zip), os.path.basename(tmp)}
    count = 0
    try:
        with zipfile.ZipFile(tmp, "w") as zf:
            for dp, dns, fns in os.walk(root):
                dns[:] = sorted(d for d in dns if d not in EXCLUDE_NAMES)
                for fn in sorted(fns):
                    if fn in EXCLUDE_NAMES or fn.startswith("._"):
                        continue
                    # 输出目录可能在应用内；只跳过本次产物，保留其他目录的同名资源。
                    if fn in output_names and os.path.samefile(dp, out_dir):
                        continue
                    full = os.path.join(dp, fn)
                    relp = os.path.relpath(full, root).replace(os.sep, "/")
                    ext = os.path.splitext(fn)[1].lower()
                    comp = zipfile.ZIP_STORED if ext in {".png", ".jpg", ".jpeg", ".webp", ".mp4", ".mp3", ".m4a", ".zip"} else zipfile.ZIP_DEFLATED
                    zi = zipfile.ZipInfo(relp, time.localtime(os.path.getmtime(full))[:6])
                    zi.compress_type = comp
                    zi.external_attr = 0o644 << 16
                    zi.flag_bits |= 0x800
                    with open(full, "rb") as f:
                        zf.writestr(zi, f.read())
                    count += 1
        os.replace(tmp, out_zip)
    except Exception:
        if os.path.isfile(tmp):
            os.remove(tmp)
        raise
    return out_zip, count


def main():
    parser = argparse.ArgumentParser(description="配套素材校验、兜底合成、安全区自检与 check_result.data 写入")
    parser.add_argument("target", nargs="?", help="代码包目录或 .zip 路径")
    parser.add_argument("--title", help=f"应用标题（建议 ≤{TITLE_SOFT_MAX} 字）")
    parser.add_argument("--intro", help=f"应用简介（建议 ≤{INTRO_SOFT_MAX} 字）")
    parser.add_argument("--source-mode", choices=SOURCE_MODES, help="来源模式：scratch | adapt | existing")
    parser.add_argument("--confirmed", action="store_true", help="标记标题/简介已由作者确认")
    parser.add_argument("--icon", help="1:1 应用图标源文件路径（PNG/JPEG）")
    parser.add_argument("--icon-asset", dest="icon_asset",
                        help="兜底合成图标时使用的包内独立主体素材（相对包根路径，推荐透明 PNG）")
    parser.add_argument("--icon-crop", dest="icon_crop",
                        help="兜底合成图标时从有效首帧按主体裁剪的框：x0,y0,x1,y1（像素）")
    parser.add_argument("--icon-frame", dest="icon_frame", choices=("portrait", "landscape"),
                        help="配合 --icon-crop 指定用竖屏还是横屏首帧")
    parser.add_argument("--icon-bg", dest="icon_bg",
                        help="独立素材图标的底色，格式 #RRGGBB（默认从有效首帧取色生成渐变）")
    parser.add_argument("--reject-asset", action="append", default=[], metavar="KEY=REASON",
                        help="把某项已有素材标为人工复核不通过，如 --reject-asset icon=图标含界面文字")
    parser.add_argument("--cover-9-16", dest="cover_9_16", help="9:16 竖版封面源文件路径（含居中 3:4 安全区）")
    parser.add_argument("--cover-16-9", dest="cover_16_9", help="16:9 横版封面源文件路径（含居中 4:3 安全区）")
    parser.add_argument("--source", choices=ASSET_SOURCES, default="generated",
                        help="本次通过命令行传入图片的默认来源标记（默认 generated）")
    parser.add_argument("--icon-source", choices=ASSET_SOURCES, help="单独指定 icon 来源")
    parser.add_argument("--cover-9-16-source", dest="cover_9_16_source", choices=ASSET_SOURCES,
                        help="单独指定 cover_9_16 来源")
    parser.add_argument("--cover-16-9-source", dest="cover_16_9_source", choices=ASSET_SOURCES,
                        help="单独指定 cover_16_9 来源")
    parser.add_argument("--compose-fallback", action="store_true",
                        help="有有效首帧时，用本机 Chrome 兜底合成未提供且缺失或无效的图标和封面")
    parser.add_argument("--force-compose", action="store_true",
                        help="强制用 Chrome 模板重新兜底合成全部未显式传入的 1:1 / 9:16 / 16:9 图")
    parser.add_argument("--chrome", help="手动指定 Chrome/Edge/Chromium 路径")
    parser.add_argument("--check-safe-zone", dest="check_safe_zone",
                        help="独立模式：核对封面安全区（竖图 9:16 自动裁居中 3:4；横图 16:9 自动裁居中 4:3）")
    parser.add_argument("--safe-zone-ratio", dest="safe_zone_ratio", choices=("auto", "3:4", "4:3"), default="auto",
                        help="指定安全区比例：auto（默认，竖图 3:4 / 横图 4:3）| 3:4 | 4:3")
    parser.add_argument("--safe-zone-out", dest="safe_zone_out",
                        help="配合 --check-safe-zone 导出居中安全区裁切自检图（不打进包）")
    parser.add_argument("--pack-zip", nargs="?", const="", metavar="输出.zip",
                        help="将目录打成 zip；省略输出路径时放在包目录旁，同名已存在则追加序号")
    args = parser.parse_args()

    if args.check_safe_zone:
        export_safe_zone_crop(args.check_safe_zone, args.safe_zone_out, args.safe_zone_ratio, args.chrome)
        if not args.target:
            return

    if not args.target:
        parser.error("请提供代码包目录或 .zip 路径")

    target = os.path.abspath(args.target)
    is_zip = os.path.isfile(target) and target.lower().endswith(".zip")
    if not (is_zip or os.path.isdir(target)):
        sys.exit(f"既不是目录也不是 .zip：{target}")

    if is_zip:
        work_root = tempfile.mkdtemp(prefix="aiapp-meta-")
        atexit.register(shutil.rmtree, work_root, True)
        with zipfile.ZipFile(target) as zf:
            zf.extractall(work_root)
    else:
        work_root = target

    if not os.path.isfile(os.path.join(work_root, "index.html")):
        sys.exit("包根缺少 index.html，请先确保代码包结构正确")

    data = read_result_json(work_root)
    if not isinstance(data, dict):
        sys.exit(f"包根还没有 {RESULT_FILE}，请先运行一次 check.py 生成校验结果")

    # 1. 更新基础文案 meta
    meta = normalize_meta(data.get("meta"))
    old_title, old_intro = meta["title"], meta["intro"]
    if args.title is not None:
        meta["title"] = args.title.strip() or None
    if args.intro is not None:
        meta["intro"] = args.intro.strip() or None
    text_changed = (meta["title"] != old_title) or (meta["intro"] != old_intro)
    if args.source_mode:
        meta["source_mode"] = args.source_mode
    if text_changed:
        meta["confirmed_by_author"] = False
    if args.confirmed:
        meta["confirmed_by_author"] = True
    if text_changed and not args.confirmed:
        print("标题或简介已变化，整组文案已恢复为待确认；请向作者展示最新标题和简介，确认后再带 --confirmed。")
    if meta["title"] != old_title and old_title:
        print("提示：标题已变化，请逐字核对两张带标题封面，替换仍含旧标题的图片。")

    if meta["title"] and len(meta["title"]) > TITLE_SOFT_MAX:
        print(f"提示：标题共 {len(meta['title'])} 字，超过建议上限 {TITLE_SOFT_MAX} 字（不阻塞上传）")
    if meta["intro"] and len(meta["intro"]) > INTRO_SOFT_MAX:
        print(f"提示：简介共 {len(meta['intro'])} 字，超过建议上限 {INTRO_SOFT_MAX} 字（不阻塞上传）")

    # 2. 如果有旧包根首帧图而 bjh_meta/ 下没有，自动收编到 bjh_meta/
    for legacy_name in LEGACY_SHOT_FILES:
        legacy_p = os.path.join(work_root, legacy_name)
        target_p = os.path.join(work_root, META_DIR, legacy_name)
        if os.path.isfile(legacy_p) and not os.path.isfile(target_p):
            os.makedirs(os.path.join(work_root, META_DIR), exist_ok=True)
            shutil.move(legacy_p, target_p)

    prev_assets = data.get("assets") if isinstance(data.get("assets"), dict) else {}
    source_overrides = {}

    # 3. 写入显式传入的图片
    provided = {
        "icon": (args.icon, args.icon_source or args.source),
        "cover_9_16": (args.cover_9_16, args.cover_9_16_source or args.source),
        "cover_16_9": (args.cover_16_9, args.cover_16_9_source or args.source),
    }
    for key, (src_p, src_tag) in provided.items():
        if src_p:
            _install_asset_file(work_root, key, src_p)
            source_overrides[key] = src_tag

    # 4. 可选 Chrome 兜底合成：图标先找独立主体素材/主体裁剪；首帧无效时跳过配图
    compose_all = args.compose_fallback or args.force_compose
    if compose_all or args.icon_asset or args.icon_crop:
        cur_assets, _ = scan_all_assets(work_root, prev_assets)
        need_keys = []
        for key in ("icon", "cover_9_16", "cover_16_9"):
            if provided[key][0]:
                continue
            if compose_all:
                if args.force_compose or cur_assets[key]["status"] != "ok" or (key == "icon" and (args.icon_asset or args.icon_crop)):
                    need_keys.append(key)
            elif key == "icon" and (args.icon_asset or args.icon_crop):
                need_keys.append(key)

        if need_keys:
            chrome = shot_mod.find_chrome(args.chrome)
            valid_frames = {}
            for orient in ("portrait", "landscape"):
                fkey = "first_frame_" + orient
                if cur_assets[fkey].get("status") == "ok" and cur_assets[fkey].get("path"):
                    valid_frames[orient] = (cur_assets[fkey]["path"], cur_assets[fkey].get("md5") or "")
            if not valid_frames:
                print("提示：没有有效首帧，跳过图标和封面兜底合成，不影响已有成品图和交付。")
            elif not chrome:
                print("提示：未找到 Chrome/Edge/Chromium，跳过兜底合成（缺失项标 missing，不阻塞上传）")
            else:
                jobs = []
                if "icon" in need_keys:
                    plan = None
                    icon_asset = args.icon_asset
                    if icon_asset:
                        plan = ("asset",) + _resolve_package_asset(work_root, icon_asset)
                    elif args.icon_crop:
                        preferred = args.icon_frame or ("landscape" if (data.get("orientation") or {}).get("value") == "landscape" else "portrait")
                        order = [preferred] + [o for o in ("portrait", "landscape") if o != preferred]
                        chosen = (preferred if args.icon_frame else next((o for o in order if o in valid_frames), None))
                        chosen = chosen if chosen in valid_frames else None
                        if chosen:
                            fkey = "first_frame_" + chosen
                            w, h = cur_assets[fkey]["width"], cur_assets[fkey]["height"]
                            crop = _square_crop(w, h, *_parse_crop(args.icon_crop))
                            plan = ("crop", chosen, crop)
                        else:
                            print("提示：没有有效首帧可用于主体裁剪，跳过兜底图标（不阻塞上传）")
                    else:
                        candidates = _icon_asset_candidates(work_root)
                        if candidates:
                            rel = candidates[0]
                            plan = ("asset",) + _resolve_package_asset(work_root, rel)
                            print(f"兜底图标自动选用包内独立素材：{rel}")
                        else:
                            print("提示：未找到可独立使用的包内主体素材，且未指定 --icon-crop；跳过兜底图标，请手动补图或读图后指定主体裁剪。")
                    if plan:
                        jobs.append(("icon", plan))
                if compose_all:
                    for key in ("cover_9_16", "cover_16_9"):
                        if key not in need_keys:
                            continue
                        preferred = "portrait" if "portrait" in valid_frames else "landscape"
                        jobs.append((key, ("cover", preferred)))

                if jobs:
                    os.makedirs(os.path.join(work_root, META_DIR), exist_ok=True)
                    p_url = _img_data_url(os.path.join(work_root, valid_frames["portrait"][0])) if "portrait" in valid_frames else ""
                    l_url = _img_data_url(os.path.join(work_root, valid_frames["landscape"][0])) if "landscape" in valid_frames else ""
                    for key, plan in jobs:
                        w, h = COMPOSE_TARGETS[key]
                        print(f"正在兜底合成 {ASSET_SPECS[key]['label']}（{w}x{h}）…", flush=True)
                        if plan[0] == "cover":
                            chosen = plan[1]
                            derived = {"mode": "cover", "first_frames": {"first_frame_" + chosen: valid_frames[chosen][1]}}
                            html_doc = _build_compose_html(key, meta["title"], meta["intro"], p_url, l_url)
                        elif plan[0] == "asset":
                            _, rel, abs_p, _, _ = plan
                            derived = {"mode": "asset", "asset": {"path": rel, "md5": md5_file(abs_p)}}
                            bg_css = _asset_icon_bg(work_root, valid_frames, (data.get("orientation") or {}).get("value"),
                                                    args.icon_bg, derived)
                            html_doc = _build_icon_asset_html(_img_data_url(abs_p), bg_css)
                        else:
                            _, chosen, crop = plan
                            fkey = "first_frame_" + chosen
                            fw, fh = cur_assets[fkey]["width"], cur_assets[fkey]["height"]
                            frame_rel, frame_md5 = valid_frames[chosen]
                            derived = {"mode": "crop", "first_frames": {fkey: frame_md5}, "crop": list(crop)}
                            html_doc = _build_icon_crop_html(_img_data_url(os.path.join(work_root, frame_rel)),
                                                             fw, fh, *crop, _icon_bg_css(args.icon_bg))
                        png_bytes = _render_html_to_png(chrome, html_doc, w, h)
                        if not png_bytes:
                            print("提示：素材无法解码或没有可见主体，跳过兜底图标，请更换素材。")
                            continue
                        stem = ASSET_SPECS[key]["stem"]
                        for old_ext in (".jpg", ".jpeg", ".webp"):
                            old_p = os.path.join(work_root, META_DIR, stem + old_ext)
                            if os.path.isfile(old_p):
                                os.remove(old_p)
                        dst_p = os.path.join(work_root, META_DIR, f"{stem}.png")
                        with open(dst_p, "wb") as f:
                            f.write(png_bytes)
                        source_overrides[key] = {
                            "source": "composed",
                            "md5": md5_file(dst_p),
                            "derived_from": derived,
                        }

    # 5. 全量重扫并校验 bjh_meta/ 全部 5 项素材
    merged_prev = dict(prev_assets)
    for k, override in source_overrides.items():
        if isinstance(override, dict):
            merged_prev[k] = {**(merged_prev.get(k) or {}), **override}
        else:
            merged_prev[k] = {**(merged_prev.get(k) or {}), "source": override}
    assets, warnings = scan_all_assets(work_root, merged_prev)

    # 人工/助手读图后明确驳回的素材：保留驳回原因，后续 check.py 重扫也不会洗成 ok
    for item in args.reject_asset:
        if "=" not in item:
            sys.exit("--reject-asset 需要 KEY=REASON 格式，例如 icon=图标含界面文字")
        key, reason = item.split("=", 1)
        key, reason = key.strip(), reason.strip()
        if key not in ASSET_SPECS or key.startswith("first_frame_"):
            sys.exit(f"--reject-asset 只能用于 icon / cover_9_16 / cover_16_9，收到的是 {key}")
        if not reason:
            sys.exit("--reject-asset 的原因不能为空")
        entry = assets.get(key) or {}
        if entry.get("status") == "missing":
            continue
        entry["status"] = "invalid"
        entry["manual_issue"] = reason
        msg = "人工复核不通过：" + reason
        entry["reason"] = "；".join(dict.fromkeys(
            x for x in [entry.get("reason", ""), msg] if x))

    # 6. 更新 schema 3 的 check_result.data
    data["schema"] = max(int(data.get("schema") or 0), RESULT_SCHEMA)
    data["meta"] = meta
    data["assets"] = assets
    payload = (json.dumps(data, ensure_ascii=False, indent=1) + "\n").encode("utf-8")
    with open(os.path.join(work_root, RESULT_FILE), "wb") as f:
        f.write(payload)

    # 7. 若是 zip 模式，原子写回 bjh_meta/ + check_result.data 并清理旧包根首帧图
    if is_zip:
        entries = {RESULT_FILE: payload}
        meta_abs = os.path.join(work_root, META_DIR)
        if os.path.isdir(meta_abs):
            for fn in sorted(os.listdir(meta_abs)):
                fp = os.path.join(meta_abs, fn)
                if os.path.isfile(fp) and not fn.startswith("."):
                    with open(fp, "rb") as f:
                        entries[f"{META_DIR}/{fn}"] = f.read()
        _write_entries_into_zip(
            target,
            entries,
            remove_prefixes=(META_DIR + "/",),
            remove_names=LEGACY_SHOT_FILES,
        )

    # 8. 打印摘要
    print(f"\n已更新 {RESULT_FILE}（schema {data['schema']}）：")
    print(f"  meta: title={meta['title']!r}，intro={meta['intro']!r}，"
          f"source_mode={meta['source_mode']}，confirmed={meta['confirmed_by_author']}")
    for key in ASSET_ORDER:
        it = assets[key]
        label = ASSET_SPECS[key]["label"]
        st = it["status"]
        if st == "ok":
            extra = f" [安全区:{it['safe_zone']}]" if it.get("safe_zone") else ""
            print(f"  ✓ {label} ({key}): {it['path']} {it['width']}x{it['height']} "
                  f"{it['bytes'] / 1024:.1f}KB source={it['source']}{extra}")
        elif st == "invalid":
            print(f"  ! {label} ({key}): {it['path']} 不合规（不阻塞上传）— {it.get('reason', '')}")
        else:
            print(f"  - {label} ({key}): missing（不阻塞上传）")

    if warnings:
        print("\n配套素材软提示（不影响上传）：")
        for title_w, detail_w, how_w in warnings:
            print(f"  - {title_w}：{detail_w}\n    → {how_w}")

    if args.pack_zip == "" and not is_zip:
        # 解压前的原包常与应用目录同名，自动选路径时不要覆盖它。
        args.pack_zip = target + ".zip"
        n = 1
        while os.path.lexists(args.pack_zip):
            args.pack_zip = f"{target}-{n}.zip"
            n += 1
    if args.pack_zip:
        if is_zip:
            shutil.copy2(target, os.path.abspath(args.pack_zip))
            print(f"\n已复制最终 zip：{os.path.abspath(args.pack_zip)}")
        else:
            out_z, cnt = pack_dir_to_zip(work_root, args.pack_zip)
            print(f"\n已打包最终 zip：{out_z}（共 {cnt} 个文件，含 {META_DIR}/ 与 {RESULT_FILE}）")


if __name__ == "__main__":
    main()
