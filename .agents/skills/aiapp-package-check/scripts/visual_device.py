"""Optional Android evidence capture. No UI automation or changes to device settings."""

import json
import re
import shutil
import subprocess
import time
from urllib.parse import quote


def devices():
    """List online authorized Android devices."""
    if not shutil.which("adb"):
        return []
    return [
        line.split()[0]
        for line in subprocess.check_output(
            ["adb", "devices"], text=True, timeout=10
        ).splitlines()
        if line.split()[1:] == ["device"]
    ]


def handoff(port, orientation, rights, poster):
    """Build the Baidu App Talos handoff URL."""
    root = f"http://127.0.0.1:{port}/"
    data = {
        "appInfo": {
            "uri": root + "index.html",
            "orientation": orientation,
            "rights": rights,
        }
    }
    if poster:
        data["poster"] = root + poster
    params = {
        "nid": "null",
        "bundleId": "box.rnplugin.feedvideo",
        "bundleVersion": "1",
        "moduleName": "@baidu/talospro-video-playable-card",
        "isTalosPro": 1,
        "isSeamless": 1,
        "talosData": json.dumps(data, separators=(",", ":")),
    }
    return "baiduboxapp://video/openTalosHandoff?params=" + quote(
        json.dumps(params, separators=(",", ":")), safe=""
    )


def capture(root, port, args, result, *, adb="adb", serial=None):
    """Capture screenshots of the local application in Talos."""
    if serial is None:
        online = devices()
        if args.adb == "auto" and len(online) != 1:
            raise RuntimeError("需要唯一在线授权设备，或通过 --adb 指定序列号")
        serial = online[0] if args.adb == "auto" else args.adb
        if serial not in online:
            raise RuntimeError("未找到指定的授权设备")

    def run(*cmd):
        return subprocess.check_output(
            [adb, "-s", serial, *cmd], timeout=20, stderr=subprocess.PIPE
        )

    def focus():
        return re.search(
            rb"mCurrentFocus=.*com\.baidu\.searchbox/[^\n]*TalosProLandingActivity",
            run("shell", "dumpsys", "window"),
        )

    result.update(
        model=run("shell", "getprop", "ro.product.model").decode().strip(),
        orientation=args.orientation,
        rights=args.rights,
    )
    posters = [
        "bjh_meta/cover_" + ("16_9" if args.orientation else "9_16") + "." + ext
        for ext in ["png", "jpg"]
    ]
    poster = next((p for p in posters if (root / p).is_file()), None)
    # Ask adb for an unused device port; never replace an existing reverse mapping.
    remote = int(run("reverse", "--no-rebind", "tcp:0", f"tcp:{port}").strip())
    try:
        link = handoff(remote, args.orientation, args.rights, poster)
        run(
            "shell",
            "am",
            "start",
            "-W",
            "-a",
            "android.intent.action.VIEW",
            "-d",
            link,
            "-p",
            "com.baidu.searchbox",
        )
        start = time.monotonic()
        for offset in args.capture_at:
            time.sleep(max(0, start + offset - time.monotonic()))
            if not focus():
                raise RuntimeError("前台非百度 App Talos 页面，停止截屏")
            png = run("exec-out", "screencap", "-p")
            if not focus() or not png.startswith(b"\x89PNG\r\n\x1a\n"):
                raise RuntimeError("前台已切换或截图无效")
            name = f"device-{offset}s.png"
            (args.out / name).write_bytes(png)
            result["images"].append(name)
    finally:
        run("reverse", "--remove", f"tcp:{remote}")
