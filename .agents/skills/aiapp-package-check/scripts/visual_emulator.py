"""Install a stable emulator archive with verified, slow-download mirror fallback."""

import hashlib
import http.client
import os
from pathlib import Path
import platform
import re
import tempfile
import time
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

GOOGLE = "https://dl.google.com/android/repository/"
MIRRORS = (
    "https://mirrors.cloud.tencent.com/AndroidSDK/",
)
ERRORS = (
    OSError,
    ValueError,
    RuntimeError,
    http.client.HTTPException,
    ET.ParseError,
    zipfile.BadZipFile,
)


def archive(repo):
    """Select the stable emulator archive for the current host."""
    host = {"Darwin": "macosx", "Linux": "linux", "Windows": "windows"}.get(
        platform.system()
    )
    arch = "aarch64" if platform.machine().lower() in ("arm64", "aarch64") else "x64"
    for pkg in repo.findall("remotePackage[@path='emulator']"):
        if (
            pkg.find("channelRef[@ref='channel-0']") is None
            or pkg.find("uses-license[@ref='android-sdk-license']") is None
        ):
            continue
        for item in pkg.findall("archives/archive"):
            if (
                item.findtext("host-os") != host
                or item.findtext("host-arch", "x64") != arch
            ):
                continue
            name = item.findtext("complete/url", "")
            size = int(item.findtext("complete/size", "0"))
            checksum = item.find("complete/checksum")
            if (
                not re.fullmatch(r"emulator-[\w.-]+\.zip", name)
                or not 0 < size < 2**31
                or checksum is None
            ):
                continue
            algo = checksum.get("type", "sha1")
            if algo in ("sha1", "sha256") and checksum.text:
                return name, size, algo, checksum.text.strip().lower()
    raise ValueError("Google 清单中未找到本机稳定版模拟器")


def download(spec, tmp, log, threshold=1024 * 1024, window=10):
    """Download and verify the emulator, using mirrors if needed."""
    name, size, algo, expected = spec
    tried = False

    def mirrors():
        nonlocal tried
        tried = True
        for base in MIRRORS:
            try:
                return fetch(base, tmp / "mirror.zip")
            except ERRORS as exc:
                log(f"镜像不可用 {base} {exc}")
        return None

    def fetch(base, path):
        log("下载 " + base + name)
        digest = hashlib.new(algo)
        with urllib.request.urlopen(base + name, timeout=15) as response, path.open(
            "wb"
        ) as dest:
            if (
                not response.url.startswith("https://")
                or int(response.headers.get("Content-Length", size)) != size
            ):
                raise ValueError("协议或长度不匹配")
            start = time.monotonic()
            previous = 0
            while True:
                chunk = response.read1(256 * 1024)
                if not chunk:
                    break
                dest.write(chunk)
                digest.update(chunk)
                count = dest.tell()
                if count > size:
                    raise ValueError("长度超出官方清单")
                elapsed = time.monotonic() - start
                if elapsed >= window and count < size:
                    if count - previous < elapsed * threshold:
                        if base != GOOGLE:
                            raise RuntimeError("镜像速度过低")
                        if not tried:
                            log("官方下载慢，尝试国内镜像")
                            candidate = mirrors()
                            if candidate:
                                return candidate
                            log("镜像均不可用，继续官方下载")
                    start = time.monotonic()
                    previous = count
            if dest.tell() != size or digest.hexdigest() != expected:
                raise ValueError("与 Google 清单校验不符")
        log("校验通过 " + base + name)
        return path

    try:
        return fetch(GOOGLE, tmp / "google.zip")
    except ERRORS:
        if not tried:
            candidate = mirrors()
            if candidate:
                return candidate
        raise


def install(sdk, logfile):
    """Install the verified emulator into the SDK."""
    def log(message):
        print(message, flush=True)
        with logfile.open("a", encoding="utf8") as f:
            f.write(message + "\n")

    try:
        with urllib.request.urlopen(
            GOOGLE + "repository2-3.xml", timeout=20
        ) as response:
            spec = archive(ET.fromstring(response.read()))
        with tempfile.TemporaryDirectory(dir=sdk) as tmp:
            tmp = Path(tmp)
            file = download(spec, tmp, log)
            with zipfile.ZipFile(file) as z:
                for entry in z.infolist():
                    if (
                        not entry.filename.startswith("emulator/")
                        or ".." in Path(entry.filename).parts
                    ):
                        raise ValueError("模拟器压缩包目录异常")
                    path = Path(z.extract(entry, tmp))
                    if os.name != "nt" and entry.external_attr >> 16 & 0o111:
                        path.chmod(0o755)
            folder = tmp / "emulator"
            if (
                not (
                    folder / ("emulator.exe" if os.name == "nt" else "emulator")
                ).is_file()
                or not (folder / "source.properties").is_file()
            ):
                raise ValueError("模拟器文件不完整")
            if (sdk / "emulator").exists():
                raise RuntimeError("保留现有模拟器目录")
            folder.rename(sdk / "emulator")
        return True
    except ERRORS as exc:
        log(f"模拟器直装未完成，改用 sdkmanager 处理 {exc}")
        return False
