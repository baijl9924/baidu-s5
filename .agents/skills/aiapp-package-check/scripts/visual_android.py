"""Local Android SDK provisioning and isolated AVD lifecycle for visual_check."""

import contextlib
import hashlib
import os
import platform
import re
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import visual_baidu
import visual_device
import visual_emulator
import visual_webview

REPOSITORY = "https://dl.google.com/android/repository/"
AVD = "BJH_Visual_API35"
DEFAULT_GPU = (
    "host"
    if platform.system() == "Darwin" and platform.machine() == "arm64"
    else "auto"
)


def sdk_path(explicit=None):
    """Resolve the configured or default Android SDK directory."""
    location = explicit or os.getenv("ANDROID_HOME") or os.getenv("ANDROID_SDK_ROOT")
    if location:
        return Path(location).expanduser().resolve()
    home = Path.home()
    if platform.system() == "Darwin":
        return home / "Library/Android/sdk"
    if os.name == "nt":
        return Path(os.getenv("LOCALAPPDATA", home / "AppData/Local")) / "Android/Sdk"
    return home / "Android/Sdk"


def tool(sdk, name):
    """Find an Android SDK executable."""
    suffix = ".bat" if name.endswith("manager") else ".exe"
    binary = name + (suffix if os.name == "nt" else "")
    if name.endswith("manager"):
        paths = [
            sdk / "cmdline-tools/latest/bin",
            *sorted(sdk.glob("cmdline-tools/*/bin"), reverse=True),
        ]
    else:
        paths = [sdk / ("platform-tools" if name == "adb" else "emulator")]
    return next(
        (str(p / binary) for p in paths if (p / binary).is_file()), shutil.which(binary)
    )


def bootstrap(sdk):
    """Install verified Android command-line tools from Google."""
    # Use Google's official host metadata. Only the selected tool archive is executable.
    with urllib.request.urlopen(
        REPOSITORY + "repository2-3.xml", timeout=25
    ) as response:
        repo = ET.fromstring(response.read())
    host = {"Darwin": "macosx", "Windows": "windows", "Linux": "linux"}.get(
        platform.system()
    )
    arch = "aarch64" if platform.machine().lower() in ("arm64", "aarch64") else "x64"
    pkg = repo.find("remotePackage[@path='cmdline-tools;latest']")
    if pkg is None or pkg.find("uses-license[@ref='android-sdk-license']") is None:
        raise RuntimeError("官方工具清单或许可已变更")
    for candidate in pkg.findall("archives/archive"):
        if (
            candidate.findtext("host-os") == host
            and candidate.findtext("host-arch", arch) == arch
        ):
            break
    else:
        raise RuntimeError("当前平台无适用的 Android 命令行工具")
    name = candidate.findtext("complete/url", "")
    digest = candidate.find("complete/checksum")
    if not re.fullmatch(r"commandlinetools-[\w.-]+\.zip", name) or digest is None:
        raise RuntimeError("工具下载信息无效")
    dest = sdk / "cmdline-tools/latest"
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        file = Path(tmp) / "tools.zip"
        check = hashlib.new(digest.get("type", "sha1"))
        with urllib.request.urlopen(REPOSITORY + name, timeout=90) as remote, file.open(
            "wb"
        ) as out:
            while True:
                block = remote.read(1024 * 1024)
                if not block:
                    break
                check.update(block)
                out.write(block)
        if check.hexdigest() != digest.text.strip():
            raise RuntimeError("命令行工具校验失败")
        with zipfile.ZipFile(file) as z:
            z.extractall(tmp)
        folder = Path(tmp) / "cmdline-tools"
        for f in (folder / "bin").iterdir():
            if f.is_file():
                f.chmod(0o755)
        if dest.exists():
            raise RuntimeError("已有不完整的命令行工具目录，未覆盖")
        folder.rename(dest)


def run(cmd, env, timeout=30, stdin="", log=None):
    """Run a command and optionally append its output to a log."""
    proc = subprocess.run(
        cmd,
        env=env,
        input=stdin,
        text=True,
        errors="replace",
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        timeout=timeout,
    )
    if log:
        with log.open("a", encoding="utf8") as out:
            out.write(proc.stdout + "\n")
    if proc.returncode:
        raise RuntimeError(
            Path(cmd[0]).name + " 执行失败：" + proc.stdout.strip()[-280:]
        )
    return proc.stdout.strip()


def prepare(args, env):
    """Prepare the SDK and emulator environment."""
    sdk = sdk_path(args.sdk)
    env["ANDROID_HOME"] = env["ANDROID_SDK_ROOT"] = str(sdk)
    if not env.get("JAVA_HOME"):
        for jbr in [
            Path("/Applications/Android Studio.app/Contents/jbr/Contents/Home"),
            Path(os.getenv("ProgramFiles", "C:/Program Files"))
            / "Android/Android Studio/jbr",
            Path("/opt/android-studio/jbr"),
        ]:
            if jbr.is_absolute() and (jbr / "bin").is_dir():
                env["JAVA_HOME"] = str(jbr)
                break
    abi = (
        "arm64-v8a" if platform.machine().lower() in ("arm64", "aarch64") else "x86_64"
    )
    image = "system-images;android-35;google_apis;" + abi
    avd = args.avd or AVD + "_" + abi
    if args.setup_android:
        if not tool(sdk, "sdkmanager"):
            bootstrap(sdk)
        packages = [
            p
            for p in (
                "platform-tools",
                "emulator",
                image,
                "platforms;android-35",
                "build-tools;35.0.0",
            )
            if not sdk.joinpath(*p.split(";")).is_dir()
        ]
        if "emulator" in packages and visual_emulator.install(
            sdk, args.out / "setup.log"
        ):
            packages.remove("emulator")
        if packages:
            print("准备 Android 组件", packages, flush=True)
            run(
                [
                    tool(sdk, "sdkmanager"),
                    "--sdk_root=" + str(sdk),
                    "--install",
                    *packages,
                ],
                env,
                1800,
                "y\n",
                args.out / "setup.log",
            )
    adb = tool(sdk, "adb")
    emulator = tool(sdk, "emulator")
    if not adb or not emulator:
        raise RuntimeError("缺少 Android SDK 的 adb 或 emulator")
    if avd not in run([emulator, "-list-avds"], env).splitlines():
        manager = tool(sdk, "avdmanager")
        if args.avd or not manager or not sdk.joinpath(*image.split(";")).is_dir():
            raise RuntimeError("未找到指定 AVD 或可自动创建的 API 35 镜像")
        run(
            [manager, "create", "avd", "-n", avd, "-k", image, "-d", "pixel_5"],
            env,
            120,
            "no\n",
            args.out / "setup.log",
        )
    return adb, emulator, avd


def free_port():
    """Find an available emulator port."""
    for port in range(5554, 5682, 2):
        try:
            with socket.socket() as first, socket.socket() as second:
                first.bind(("127.0.0.1", port))
                second.bind(("127.0.0.1", port + 1))
                return port
        except OSError:
            continue
    raise RuntimeError("无可用模拟器端口")


def capture(root, port, args, result):
    """Capture visual evidence using an isolated Android emulator."""
    env = os.environ.copy()
    if args.apk and not args.apk.is_file():
        raise RuntimeError("未找到指定的百度 App APK")
    adb, emulator, avd = prepare(args, env)
    result["avd"] = avd
    number = free_port()
    serial = f"emulator-{number}"

    def device(*cmd, timeout=15):
        return run([adb, "-s", serial, *cmd], env, timeout)

    cmd = [
        emulator,
        "-avd",
        avd,
        "-port",
        str(number),
        "-no-snapshot",
        "-no-boot-anim",
        "-no-audio",
        "-gpu",
        args.android_gpu,
    ]
    if not args.init_host:
        cmd.append("-read-only")
    if not args.show_emulator and not args.init_host:
        cmd.append("-no-window")
    with (args.out / "emulator.log").open("w") as log:
        proc = subprocess.Popen(cmd, stdout=log, stderr=subprocess.STDOUT, env=env)
    owned = False
    try:
        deadline = time.monotonic() + args.boot_timeout
        while time.monotonic() < deadline:
            if proc.poll() is not None:
                raise RuntimeError("模拟器提前退出，见 emulator.log")
            try:
                ready = (
                    device("shell", "getprop", "sys.boot_completed", timeout=5) == "1"
                )
            except (RuntimeError, subprocess.TimeoutExpired):
                ready = False
            if ready:
                break
            time.sleep(2)
        else:
            raise RuntimeError("模拟器启动超时")
        if device("emu", "avd", "name").splitlines()[:1] != [avd]:
            raise RuntimeError("AVD 身份校验失败")
        owned = True
        device("shell", "input", "keyevent", "KEYCODE_WAKEUP")
        device("shell", "wm", "dismiss-keyguard")
        if not args.avd:
            device("shell", "wm", "size", "1080x2340")
            device("shell", "wm", "density", "480")
        installed = False
        if not args.webview_only:
            try:
                if args.apk:
                    device("install", "-r", str(args.apk.resolve()), timeout=180)
                else:
                    visual_baidu.install(device, Path(env["ANDROID_HOME"]), env, result)
                installed = (
                    "package:com.baidu.searchbox"
                    in device(
                        "shell", "pm", "list", "packages", "com.baidu.searchbox"
                    ).splitlines()
                )
                if not installed:
                    raise RuntimeError("百度 App 安装未完成")
            except visual_baidu.ERRORS as exc:
                result["talos_error"] = str(exc)
                if args.init_host:
                    raise RuntimeError(str(exc)) from exc
                print("跳过百度 App 采样", exc, flush=True)
        if args.init_host:
            device("shell", "am", "start", "-n", "com.baidu.searchbox/.SplashActivity")
            print(
                "请在专用模拟器自行处理首次启动提示，无需登录。完成后回车继续，输入其他字符跳过。",
                flush=True,
            )
            try:
                if input().strip():
                    raise RuntimeError("已跳过百度 App 初始化")
            except EOFError:
                raise RuntimeError("初始化需要交互终端")
            # Keep creator packages out of the persistent initialization session.
            result["initialized"] = True
            return
        if installed:
            try:
                visual_device.capture(root, port, args, result, adb=adb, serial=serial)
                if not args.requested():
                    raise RuntimeError("未请求本地入口")
                result["talos"] = True
            except (
                RuntimeError,
                subprocess.SubprocessError,
                ValueError,
                OSError,
            ) as exc:
                result["talos_error"] = str(exc)
                print("Talos 未完成", exc, flush=True)
        visual_webview.inspect(
            Path(env["ANDROID_HOME"]), env, device, adb, serial, port, args, result
        )
    finally:
        if owned and proc.poll() is None:
            with contextlib.suppress(RuntimeError, subprocess.SubprocessError):
                device("emu", "kill", timeout=5)
        if proc.poll() is None:
            try:
                proc.wait(timeout=6 if owned else 0)
            except subprocess.TimeoutExpired:
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
