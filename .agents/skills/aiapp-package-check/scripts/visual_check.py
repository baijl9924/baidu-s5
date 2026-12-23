"""Read-only mobile visual preflight. See references/visual-check.md."""

import argparse
from functools import partial
import threading
import hashlib
import base64
import json
import re
import time
import subprocess
import visual_device
import visual_android
import os
import zipfile
from visual_report import write_report
from pathlib import Path

import screenshot as browser

PROBE = Path(__file__).with_name("visual_probe.js").read_text(encoding="utf8")
SIZES = "360x780,780x360,320x568,568x320,375x812,812x375,414x896,896x414"
# Only navigate local views in the disposable browser. Never replay these on a device.
NAV = [
    r"菜单|打开菜单|menu|pause|暂停|更多|more",
    r"挑战|challenge|关卡|levels?|选择关卡|选关|模式|modes?",
    r"设置|settings?|选项|options?|帮助|help|规则|玩法说明|说明",
    r"进入|开始|开始游戏|start|play|体验|继续|下一步|next",
]


def geometry(w, h, override=None):
    """Compute the simulated host capsule and safe-area geometry."""
    # Approximate host geometry. Override per orientation for another device.
    profile = (override or {}).get("portrait" if h >= w else "landscape", {})
    x_gap, y, width, height = profile.get("capsule", [16, 52 if h >= w else 12, 80, 30])
    return {
        "capsule": [w - x_gap - width, y, w - x_gap, y + height],
        "insets": profile.get("insets", [24 if h >= w else 0, 0, 0, 0]),
    }


def choose(buttons, seen, step=None):
    """Choose an unvisited navigation control."""
    patterns = NAV if step is None else [re.escape(step)]
    for pattern in patterns:
        for b in buttons:
            if b["selector"] not in seen and re.fullmatch(pattern, b["label"], re.I):
                return b


class PreviewHandler(browser.Handler):
    """Serve the host only in the preview server, never in the uploaded ZIP."""

    def do_GET(self):
        if self.path.split("?")[0] in ("/", "/index.html"):
            self.server.entry_requested.set()
        if self.path != "/__visual_host__.html":
            return super().do_GET()
        data = Path(__file__).with_name("visual_host.html").read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def serve_preview(root):
    """Start a local server for the preview and application."""
    server = browser.Server(
        ("127.0.0.1", 0), partial(PreviewHandler, directory=str(root))
    )
    server.entry_requested = threading.Event()
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, server.server_address[1]


def inspect_size(cdp, url, w, h, args, row, screen=None, tap=None):
    """Inspect and capture application states at one viewport size."""
    send = cdp.send

    context = None

    def evaluate(js):
        r = send(
            "Runtime.evaluate",
            {
                "expression": js,
                "returnByValue": True,
                **({"contextId": context} if context else {}),
            },
        )
        if "exceptionDetails" in r:
            raise RuntimeError(r["result"].get("description", "JS probe failed")[:200])
        return r["result"].get("value")

    def probe():
        opts = row["geometry"]
        return evaluate("(" + PROBE.rstrip().rstrip(";") + ")(" + json.dumps(opts) + ")")

    def record(stage, result):
        name = ("android-" if screen else "") + f"{w}x{h}-{stage}.png"
        data = (
            screen()
            if screen
            else base64.b64decode(
                send("Page.captureScreenshot", {"format": "png"})["data"]
            )
        )
        if result["limited"]:
            print("元素采样达到上限，需人工复核", flush=True)
        (args.out / name).write_bytes(data)
        if (
            stage not in ("early", "loading")
            and browser.check_png_blank(
                data, [x * (2 if screen else 1) for x in row["geometry"]["capsule"]]
            )[0]
        ):
            result["findings"].append({"kind": "blank", "items": []})
        row["states"].append(dict(result, stage=stage, image=name))
        print(w, h, stage, len(result["findings"]), flush=True)

    if not screen:
        send("Page.navigate", {"url": "about:blank"})
        cdp.drain(0.1)
        dev = browser.DEVICES["portrait" if h >= w else "landscape"]
        send(
            "Emulation.setDeviceMetricsOverride",
            dict(
                width=w,
                height=h,
                screenWidth=w,
                screenHeight=h,
                deviceScaleFactor=1,
                mobile=True,
                screenOrientation=dict(type=dev["type"], angle=dev["angle"]),
            ),
        )
        send("Emulation.setTouchEmulationEnabled", {"enabled": True})
        send(
            "Emulation.setUserAgentOverride",
            {"userAgent": browser.UA, "platform": "iPhone"},
        )
    host = (
        url.rsplit("/", 1)[0]
        + "/__visual_host__.html#"
        + ",".join(map(str, row["geometry"]["capsule"]))
    )
    send("Page.navigate", {"url": host})
    deadline = time.monotonic() + args.timeout
    while time.monotonic() < deadline:
        children = send("Page.getFrameTree")["frameTree"].get("childFrames", [])
        if children and children[0]["frame"]["url"].startswith(url):
            actual = evaluate(
                "Array.from(['left','top','right','bottom'],k=>document.querySelector('#capsule')?.getBoundingClientRect()[k])"
            )
            if actual == row["geometry"]["capsule"]:
                frame_id = children[0]["frame"]["id"]
                context = send(
                    "Page.createIsolatedWorld",
                    {"frameId": frame_id, "worldName": "visual-check"},
                )["executionContextId"]
                row["host"] = "android-webview" if screen else "chrome-iframe"
                break
        time.sleep(0.08)
    if not context:
        raise RuntimeError("父页面胶囊或应用 iframe 未就绪")
    start = time.monotonic()
    quiet = None
    sampled = False
    while time.monotonic() - start < args.timeout:
        time.sleep(0.18)
        if not evaluate("!!document.body && location.href!=='about:blank'"):
            continue
        busy = evaluate(browser.LOADING_JS)
        if not row["states"]:
            record("early", probe())
            row["states"][-1]["loading"] = busy
        elif busy and not sampled and time.monotonic() - start > 1.0:
            record("loading", probe())
            row["states"][-1]["loading"] = busy
            sampled = True
        if busy or not evaluate("document.readyState==='complete'"):
            quiet = None
            continue
        quiet = quiet or time.monotonic()
        if time.monotonic() - quiet >= args.settle:
            break
    else:
        row["error"] = "加载超时"
    state = probe()
    if not state["count"] and state["canvas"]:
        row["canvas_review"] = True
    record("ready" if not row.get("error") else "timeout", state)
    if row.get("error"):
        return
    seen = set()
    steps = args.steps if args.steps is not None else [None] * args.depth
    for idx, step in enumerate(steps, 1):
        b = choose(state["buttons"], seen, step)
        if not b:
            if step is not None:
                row["error"] = "未找到可点击入口：" + step
            break
        seen.add(b["selector"])
        if tap:
            tap(b["x"], b["y"])
        else:
            for kind in ("touchStart", "touchEnd"):
                send(
                    "Input.dispatchTouchEvent",
                    {
                        "type": kind,
                        "touchPoints": (
                            [{"x": b["x"], "y": b["y"]}] if kind == "touchStart" else []
                        ),
                    },
                )
                time.sleep(0.07)
        time.sleep(args.settle)
        state = probe()
        if tap:
            # Rendering on emulated hardware can lag behind the input event.
            # Wait for a stable set of hit rectangles, ignoring animated text.
            deadline = time.monotonic() + min(8, args.timeout)

            def layout(snapshot):
                return [
                    (item["selector"], item["rect"]) for item in snapshot["buttons"]
                ]

            initial = layout(row["states"][-1])
            while time.monotonic() < deadline:
                previous = layout(state)
                time.sleep(0.5)
                state = probe()
                if previous and previous != initial and previous == layout(state):
                    break
            else:
                state["verify_action"] = True
        state["via"] = b["label"]
        state["changed"] = state["buttons"] != row["states"][-1]["buttons"]
        if step is not None and not state["changed"]:
            state["verify_action"] = True
        record(f"step{idx}", state)


def main():
    """Parse options and run the visual preflight."""
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("target", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--sizes", default=SIZES)
    ap.add_argument("--profile", type=Path)
    ap.add_argument("--steps", nargs="*")
    ap.add_argument("--depth", type=int, default=3)
    ap.add_argument("--timeout", type=float, default=35)
    ap.add_argument("--settle", type=float, default=1.2)
    ap.add_argument("--chrome")
    ap.add_argument("--software", action="store_true")
    ap.add_argument(
        "--adb", nargs="?", const="auto", help="补充 Talos 真机截图，默认选择唯一设备"
    )
    ap.add_argument("--orientation", type=int, choices=(0, 1), default=0)
    ap.add_argument("--rights", nargs="*", type=int, choices=(1, 2, 3, 4), default=[])
    ap.add_argument("--capture-at", nargs="+", type=int, default=[5, 15, 35])
    ap.add_argument(
        "--engine",
        choices=["auto", "chrome"],
        default="auto",
        help="自动尝试模拟器或只执行 Chrome iframe",
    )
    ap.add_argument("--sdk", type=Path, help="Android SDK 根目录")
    ap.add_argument(
        "--setup-android",
        action="store_true",
        help="初始化缺失的 SDK 和 API 35 镜像，须同时确认 SDK 许可",
    )
    ap.add_argument(
        "--accept-sdk-license",
        action="store_true",
        help="已同意 https://developer.android.com/studio/terms",
    )
    ap.add_argument(
        "--apk",
        type=Path,
        help="显式指定本地 APK，默认从应用宝下载百度 App 64 位版",
    )
    ap.add_argument(
        "--webview-only",
        action="store_true",
        help="模拟器跳过百度 App 下载、安装与 Talos 采样",
    )
    ap.add_argument("--avd", default=os.getenv("BJH_AVD"), help="指定已有的测试 AVD")
    ap.add_argument(
        "--android-gpu",
        choices=("auto", "host", "software"),
        default=visual_android.DEFAULT_GPU,
    )
    ap.add_argument("--boot-timeout", type=int, default=150)
    ap.add_argument("--show-emulator", action="store_true")
    ap.add_argument(
        "--init-host",
        action="store_true",
        help="交互配置并保留专用 AVD 中的百度 App，随后仅用 Chrome 检查包",
    )
    args = ap.parse_args()
    if args.webview_only and (args.adb or args.init_host or args.apk):
        ap.error("--webview-only 不可与 --adb、--apk 或 --init-host 同用")
    if args.init_host and (args.adb or args.avd or args.engine == "chrome"):
        ap.error("--init-host 仅可用于默认专用模拟器")
    if args.setup_android and (args.adb or args.engine == "chrome"):
        ap.error("初始化仅适用于自动模拟器模式")
    if args.setup_android and not args.accept_sdk_license:
        ap.error(
            "首次安装前请确认 Android SDK 许可；不安装时去掉 --setup-android 即可自动降级"
        )
    if args.boot_timeout <= 0:
        ap.error("启动超时必须为正数")
    if (
        args.depth < 0
        or args.settle < 0
        or args.timeout <= 0
        or min(args.capture_at) < 0
    ):
        ap.error("超时应为正数，采样时间与深度不能为负")
    if not re.fullmatch(
        r"[1-9]\d{1,3}x[1-9]\d{1,3}(,[1-9]\d{1,3}x[1-9]\d{1,3})*", args.sizes
    ):
        ap.error("尺寸示例：360x780,780x360")
    try:
        profile = (
            json.loads(args.profile.read_text(encoding="utf8")) if args.profile else {}
        )
        for direction in ("portrait", "landscape"):
            data = profile.get(direction, {})
            for field in ("capsule", "insets"):
                values = data.get(field, [0] * 4)
                if len(values) != 4 or any(type(v) is not int or v < 0 for v in values):
                    ap.error("设备几何参数必须为 4 个非负整数")
    except (ValueError, TypeError, OSError, AttributeError) as error:
        ap.error(f"无法读取设备参数：{error}")
    sizes = [tuple(map(int, v.split("x"))) for v in args.sizes.split(",")]
    root = Path(browser.prepare(str(args.target.resolve())))
    if not (root / "index.html").is_file() or root.resolve() in [
        args.out.resolve(),
        *args.out.resolve().parents,
    ]:
        ap.error("检查包根 index.html，报告目录须在包外")
    chrome = browser.find_chrome(args.chrome)

    if any(p.is_symlink() for p in root.rglob("*")):
        ap.error("本地服务目录不允许符号链接")
    args.out.mkdir(parents=True, exist_ok=True)
    if any(args.out.iterdir()):
        ap.error("请使用空报告目录，避免和之前的结果混在一起")
    (args.out / "source.json").write_text(
        json.dumps(
            {
                "entry_sha256": hashlib.sha256(
                    (root / "index.html").read_bytes()
                ).hexdigest(),
                "steps": args.steps,
                "depth": args.depth,
                "sizes": args.sizes,
                "settle": args.settle,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf8",
    )
    by_orientation = {}
    for size in sizes:
        by_orientation.setdefault(size[0] > size[1], size)
    args.android_sizes = list(by_orientation.values())
    args.geometry = partial(geometry, override=profile)
    args.inspect = inspect_size
    rows = []
    device = None
    server, port = serve_preview(root)
    args.requested = server.entry_requested.is_set
    try:
        if args.adb or args.engine == "auto":
            device = {"images": [], "kind": "adb" if args.adb else "emulator"}
            try:
                if args.adb:
                    visual_device.capture(root, port, args, device)
                else:
                    print("检查本地 Android 模拟器…", flush=True)
                    visual_android.capture(root, port, args, device)
                if not device.get("initialized"):
                    device["entry_requested"] = server.entry_requested.is_set()
                    if not device["entry_requested"]:
                        raise RuntimeError("未观察到端内请求本地应用入口，截图仅供排查")
            except (
                RuntimeError,
                ValueError,
                OSError,
                subprocess.SubprocessError,
                zipfile.BadZipFile,
                visual_android.ET.ParseError,
            ) as exc:
                device["error"] = str(exc)
                print("Android 未完成，降级到 Chrome iframe：", exc, flush=True)
            (args.out / "device.json").write_text(
                json.dumps(device, ensure_ascii=False, indent=2), encoding="utf8"
            )
        if not chrome:
            write_report(args.out, rows, device)
            print("缺少 Chrome/Chromium，未执行桌面多尺寸检测")
            return 1
        print("Chrome iframe 多尺寸检查", flush=True)
        for w, h in sizes:
            row = dict(width=w, height=h, geometry=geometry(w, h, profile), states=[])
            rows.append(row)
            proc = None
            try:
                proc, cdp = browser.launch(chrome, software=args.software)
                inspect_size(
                    cdp, f"http://127.0.0.1:{port}/index.html", w, h, args, row
                )
            except (RuntimeError, TimeoutError, OSError, ConnectionError) as exc:
                row["error"] = str(exc)
                print("未完成", w, h, exc, flush=True)
            finally:
                if proc:
                    cdp.ws.s.close()
                    proc.kill()
                    proc.wait()
            write_report(args.out, rows, device)
            (args.out / "report.json").write_text(
                json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf8"
            )
    finally:
        server.shutdown()
        server.server_close()
    print(args.out / "index.html")
    rows.extend((device or {}).get("webview", []))
    if (args.adb and device and device.get("error")) or any(
        r.get("error") for r in rows
    ):
        return 1
    return (
        2
        if any(r.get("canvas_review") for r in rows)
        or any(
            s["findings"] or s["limited"] or s.get("verify_action")
            for r in rows
            for s in r["states"]
        )
        else 0
    )


if __name__ == "__main__":
    raise SystemExit(main())
