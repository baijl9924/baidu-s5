"""Build an ephemeral, local-only preview activity for the disposable emulator."""

import contextlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import urllib.request
import zipfile

import screenshot

PACKAGE = "local.bjh.preview"


def build(sdk, env, tmp):
    """Build and sign the temporary WebView preview APK."""
    tools = sdk / "build-tools/35.0.0"
    jar = sdk / "platforms/android-35/android.jar"
    src = Path(__file__).with_name("webview")
    unsigned = tmp / "unsigned.apk"
    apk = tmp / "preview.apk"
    key = tmp / "temp.p12"

    def execute(name, *args):
        if name in ("javac", "keytool"):
            folder = Path(env["JAVA_HOME"]) / "bin" if env.get("JAVA_HOME") else None
        else:
            folder = tools
        suffix = (
            (".bat" if name in ("d8", "apksigner") else ".exe")
            if os.name == "nt"
            else ""
        )
        program = str(folder / (name + suffix)) if folder else name
        r = subprocess.run(
            [program, *map(str, args)],
            env=env,
            cwd=tmp,
            capture_output=True,
            text=True,
            timeout=100,
            errors="replace",
        )
        if r.returncode:
            raise RuntimeError(name + " 构建失败 " + (r.stdout + r.stderr)[-400:])

    if not tools.is_dir() or not jar.is_file():
        raise RuntimeError("缺少 Android 35 平台或 Build Tools 35.0.0")
    execute(
        "javac",
        "-source",
        "8",
        "-target",
        "8",
        "-bootclasspath",
        jar,
        "-d",
        tmp,
        src / "Preview.java",
    )
    execute("d8", "--lib", jar, "--min-api", 28, "--output", tmp, *tmp.rglob("*.class"))
    execute(
        "aapt2",
        "link",
        "-I",
        jar,
        "--manifest",
        src / "AndroidManifest.xml",
        "-o",
        unsigned,
    )
    with zipfile.ZipFile(unsigned, "a", zipfile.ZIP_DEFLATED) as z:
        z.write(tmp / "classes.dex", "classes.dex")
    execute(
        "keytool",
        "-genkeypair",
        "-alias",
        "preview",
        "-keyalg",
        "RSA",
        "-dname",
        "CN=Local Preview",
        "-keystore",
        key,
        "-storepass",
        "temporary",
        "-validity",
        2,
    )
    execute(
        "apksigner",
        "sign",
        "--ks",
        key,
        "--ks-pass",
        "pass:temporary",
        "--out",
        apk,
        unsigned,
    )
    return apk


@contextlib.contextmanager
def debug(device):
    """Connect to the preview WebView's debugging endpoint."""
    pid = int(device("shell", "pidof", PACKAGE))
    local = int(
        device("forward", "tcp:0", "localabstract:webview_devtools_remote_" + str(pid))
    )
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        url = f"http://127.0.0.1:{local}/json/list"
        for _ in range(20):
            try:
                with opener.open(url, timeout=2) as response:
                    pages = json.load(response)
                if pages and pages[0].get("webSocketDebuggerUrl"):
                    break
            except (ValueError, OSError):
                pass
            time.sleep(0.3)
        else:
            raise RuntimeError("模拟器 WebView 调试接口未就绪")
        ws = screenshot.WS(pages[0]["webSocketDebuggerUrl"])
        try:
            yield screenshot.CDP(ws)
        finally:
            ws.s.close()
    finally:
        device("forward", "--remove", f"tcp:{local}")


def inspect(sdk, env, device, adb, serial, port, args, result):
    """Inspect the local preview in the Android WebView."""
    with tempfile.TemporaryDirectory() as tmp:
        apk = build(sdk, env, Path(tmp))
        device("install", str(apk), timeout=60)
    remote = int(device("reverse", "--no-rebind", "tcp:0", f"tcp:{port}"))

    def guard():
        focus = device("shell", "dumpsys", "window")
        if not any(
            "mCurrentFocus=" in line and PACKAGE + "/" in line
            for line in focus.splitlines()
        ):
            raise RuntimeError("模拟器预览窗口已经离开前台")

    def screen():
        guard()
        data = subprocess.check_output(
            [adb, "-s", serial, "exec-out", "screencap", "-p"], timeout=35
        )
        guard()
        if not data.startswith(b"\x89PNG"):
            raise RuntimeError("模拟器截图无效")
        return data

    def tap(x, y):
        guard()
        device("shell", "input", "tap", str(round(x * 2)), str(round(y * 2)))

    try:
        rows = result["webview"] = []
        device(
            "shell",
            "settings",
            "put",
            "secure",
            "immersive_mode_confirmations",
            "confirmed",
        )
        device("shell", "wm", "density", "320")
        for w, h in args.android_sizes:
            print("Android WebView", w, h, flush=True)
            device("shell", "am", "force-stop", PACKAGE)
            device("shell", "wm", "size", f"{min(w,h)*2}x{max(w,h)*2}")
            device("shell", "wm", "user-rotation", "lock", "1" if w > h else "0")
            time.sleep(1)
            device(
                "shell",
                "am",
                "start",
                "-W",
                "-n",
                PACKAGE + "/.Preview",
                "--ei",
                "port",
                str(remote),
                "--ez",
                "landscape",
                "true" if w > h else "false",
            )
            time.sleep(2)
            with debug(device) as cdp:
                cdp.send("Page.enable")
                ua = cdp.send(
                    "Runtime.evaluate", {"expression": "navigator.userAgent"}
                )["result"]["value"]
                cdp.send(
                    "Emulation.setUserAgentOverride",
                    {"userAgent": ua, "acceptLanguage": "zh-CN,zh"},
                )
                dims = cdp.send(
                    "Runtime.evaluate",
                    {
                        "expression": "[innerWidth,innerHeight,devicePixelRatio]",
                        "returnByValue": True,
                    },
                )["result"]["value"]
                if dims != [w, h, 2]:
                    raise RuntimeError(f"WebView 视口不符 {dims}")
                row = dict(width=w, height=h, geometry=args.geometry(w, h), states=[])
                rows.append(row)
                args.inspect(
                    cdp,
                    f"http://127.0.0.1:{remote}/index.html",
                    w,
                    h,
                    args,
                    row,
                    screen,
                    tap,
                )
    finally:
        device("reverse", "--remove", f"tcp:{remote}")
