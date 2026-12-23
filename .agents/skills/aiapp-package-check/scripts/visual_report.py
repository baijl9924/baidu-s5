"""Standalone, script-free evidence viewer for visual_check.py."""

from html import escape

TITLES = {
    "outside": "控件越出视口",
    "scroll-cut": "滚动区首屏截断",
    "clipped": "内容被裁切",
    "capsule": "端胶囊相交",
    "inset": "系统安全区相交",
    "control-overlap": "控件或标签重叠",
    "text-overlap": "文字行重叠",
    "blocked": "中心触点被挡",
    "blank": "疑似空白",
}
CSS = """
body{max-width:1180px;margin:auto;padding:24px;font:15px/1.6 system-ui;color:#182d42;background:#f2f6fa}
article{margin:16px 0;padding:18px;background:white;border-radius:12px}
h2{font-size:18px}h3{font-size:15px;margin:0 0 10px}p{color:#475e70}
svg,img{max-width:100%;max-height:490px;display:block;margin:auto}
section{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:20px}
li{margin-bottom:9px;overflow-wrap:anywhere}code{font-size:12px;color:#54677c}
strong{color:#ad3930}a{color:#086370}nav a{margin-right:16px}ol{padding-left:22px}
@media(max-width:740px){section{display:block}}
"""


def frame(row, state):
    """Render a captured state with visual finding overlays."""
    w, h = row["width"], row["height"]
    name = state["image"]

    def box(r, color):
        x, y, x2, y2 = r
        return f'<rect x="{x}" y="{y}" width="{max(0,x2-x)}" height="{max(0,y2-y)}" stroke="{color}" fill="none" stroke-width="1.5"/>'

    g = row["geometry"]
    t, r, b, l = g["insets"]
    overlays = {box(g["capsule"], "#22e6ff")}
    if any(g["insets"]):
        overlays.add(box([l, t, w - r, h - b], "#22e6ff"))
    notes = []
    for f in state["findings"]:
        details = []
        for item in f["items"]:
            overlays.add(box(item["rect"], "#ff493b"))
            details.append(
                escape(item["label"][:26])
                + " <code>"
                + escape(item["selector"])
                + "</code>"
            )
        notes.append(
            "<li><strong>"
            + TITLES[f["kind"]]
            + "</strong> "
            + " × ".join(details)
            + "</li>"
        )
    caption = {
        "early": "初始帧",
        "loading": "加载采样",
        "ready": "主界面",
        "timeout": "超时",
    }.get(state["stage"], "点击 " + state.get("via", ""))
    flags = []
    if state["stage"] == "loading":
        flags.append("加载过渡采样，交叉淡化可能短暂重叠")
    if state["limited"]:
        flags.append("超出采样上限")
    if state.get("canvas"):
        flags.append("Canvas 内部需看图")
    if state.get("verify_action"):
        flags.append("按钮列表未变化，需确认操作结果")
    return f"""<article><h3>{w} × {h}　{escape(caption)} · {len(notes)} 条线索</h3>
    <section><a href="{name}"><svg viewBox="0 0 {w} {h}" width="{w}" height="{h}">
    <image href="{name}" width="{w}" height="{h}"/>{''.join(sorted(overlays))}</svg></a>
    <div>{' · '.join(flags)}<ol>{''.join(notes)}</ol><a href="{name}">查看原图</a></div></section></article>"""


def write_report(out, rows, device=None):
    """Write the visual preflight report and evidence links."""
    parts = [
        f'<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>视觉预检</title><style>{CSS}</style><body><h1>视觉预检</h1>',
        "<p>青框标出模拟胶囊和安全区，红框标出疑似冲突。点击截图查看原图。动态过渡、滚动容器和有意分层需人工复核。未命中不代表通过真机验收。</p>",
    ]
    parts.append(
        "<nav>"
        + "".join(
            f'<a href="#s{i}">{r["width"]}×{r["height"]}</a>'
            for i, r in enumerate(rows)
        )
        + "</nav>"
    )
    if device:
        title = "ADB 指定设备" if device["kind"] == "adb" else "Android 模拟器"
        parts.append(
            "<h2>"
            + title
            + (
                "未完成 · Chrome iframe 降级"
                if device.get("error")
                else (
                    "初始化结束 · 本轮未采样"
                    if device.get("initialized")
                    else "采样 · 待看图"
                )
            )
            + "</h2>"
        )
        parts.append(escape(device.get("error", "")))
        if device.get("official_apk"):
            info = device["official_apk"]
            status = (
                "已安装更新"
                if info.get("updated")
                else "已是当前版本" if "updated" in info else "未安装"
            )
            parts.append(
                "<p>百度 App 官网版 "
                + escape(info["versionName"])
                + " · "
                + status
                + "</p>"
            )
        if device.get("talos_error"):
            parts.append(
                "<p>百度 App Talos 未完成 · " + escape(device["talos_error"]) + "</p>"
            )
        if device["images"]:
            parts.append("<h3>Talos 端内采样</h3>")
        for name in device["images"]:
            parts.append(f'<a href="{name}"><img src="{name}" alt="{name}"></a>')
        if device.get("webview"):
            parts.append("<h2>Android 系统 WebView · 模拟胶囊</h2>")
            for row in device["webview"]:
                if row.get("error"):
                    parts.append("<p>" + escape(row["error"]) + "</p>")
                parts.extend(frame(row, s) for s in row["states"])
    parts.append(
        "<h2>Chrome 父页面胶囊 + 应用 iframe</h2>" if rows else "<h2>Chrome 未运行</h2>"
    )
    for i, row in enumerate(rows):
        parts.append(
            f'<h2 id="s{i}">{row["width"]} × {row["height"]}　{escape(row.get("error",""))}</h2>'
        )
        parts.extend(frame(row, s) for s in row["states"])
    (out / "index.html").write_text("".join(parts) + "</body></html>", encoding="utf8")
