"""Download and verify the APK from the configured Baidu channel."""

import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import urllib.parse
import urllib.request

APK_URL = (
    "https://imtt.dd.qq.com/sjy.00022/sjy.00004/16891/apk/"
    "269BDB0FF1CE0F5647AC1D48C78C9B02.apk?fsname=com.baidu.searchbox_15.88.0.10.apk"
)
STORE_URL = "https://a.app.qq.com/o/simple.jsp?pkgname=com.baidu.searchbox"
MAX_PAGE_SIZE = 2 * 1024 * 1024
ARM64 = "arm64-v8a"
PACKAGE = "com.baidu.searchbox"
CERT = "a6ef817bfd6c083442a149856e51036f6912c2db6b6009db8127cdd641e295a9"
MAX_SIZE = 512 * 1024 * 1024
ERRORS = (
    ValueError,
    RuntimeError,
    OSError,
    subprocess.SubprocessError,
    http.client.HTTPException,
)


def trusted(url):
    """Allow only HTTPS APK URLs from the trusted CDN."""
    u = urllib.parse.urlsplit(url)
    if u.scheme != "https" or u.netloc != "imtt.dd.qq.com":
        raise ValueError("百度 App 下载域名或协议不符合预期")
    return url


class Redirects(urllib.request.HTTPRedirectHandler):
    """Validate APK download redirects."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        """Reject redirects outside the trusted CDN."""
        return super().redirect_request(req, fp, code, msg, headers, trusted(newurl))


def verify(path, sdk, env):
    """Verify the APK signature, architecture, and package metadata."""
    folder = sdk / "build-tools/35.0.0"

    def tool(name, *args):
        ext = (".bat" if name == "apksigner" else ".exe") if os.name == "nt" else ""
        proc = subprocess.run(
            [str(folder / (name + ext)), *args, str(path)],
            env=env,
            capture_output=True,
            text=True,
            errors="replace",
            timeout=90,
        )
        if proc.returncode:
            raise RuntimeError(name + " 校验应用宝 APK 失败")
        return proc.stdout

    certs = re.findall(
        r"^Signer #\d+ certificate SHA-256 digest: ([a-f0-9]{64})$",
        tool("apksigner", "verify", "--print-certs"),
        re.M,
    )
    if certs != [CERT]:
        raise RuntimeError("百度 App 签名与已核验的百度证书不一致")
    manifest = tool("aapt", "dump", "badging")
    abi_line = re.search(r"^native-code: (.*)$", manifest, re.M)
    abis = re.findall(r"'([^']+)'", abi_line[1]) if abi_line else []
    if ARM64 not in abis:
        raise RuntimeError("百度 App APK 不含 arm64-v8a")
    match = re.search(
        r"^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'",
        manifest,
        re.M,
    )
    if not match or match[1] != PACKAGE:
        raise RuntimeError("百度 App APK 包名或版本信息异常")
    return dict(
        source=APK_URL,
        package=PACKAGE,
        versionCode=int(match[2]),
        versionName=match[3],
        certificate=certs[0],
        abis=abis,
    )


def latest(sdk, env):
    """Download the latest store APK or fall back to the fixed URL."""
    try:
        request = urllib.request.Request(
            STORE_URL, headers={"User-Agent": "Mozilla/5.0", "Accept": "text/html"}
        )
        with urllib.request.urlopen(request, timeout=10) as page:
            body = page.read(MAX_PAGE_SIZE + 1)
        if len(body) > MAX_PAGE_SIZE:
            raise ValueError("应用宝详情页超出大小上限")
        match = re.search(
            r'"apkUrl64"\s*:\s*("(?:[^"\\]|\\.)*")', body.decode("utf-8")
        )
        if not match:
            raise ValueError("应用宝详情页未提供 64 位 APK")
        url = urllib.parse.urlsplit(json.loads(match[1]))
        if url.scheme == "http":
            url = url._replace(scheme="https")
        return download(trusted(url.geturl()), sdk, env)
    except ERRORS as exc:
        print("应用宝动态下载失败，尝试固定 64 位直链：", exc, flush=True)
        return download(APK_URL, sdk, env)


def download(url, sdk, env):
    """Download, verify, and cache an APK from a trusted URL."""
    opener = urllib.request.build_opener(Redirects())
    cache = sdk / ".bjh-preview"
    cache.mkdir(mode=0o700, exist_ok=True)
    with opener.open(trusted(url), timeout=45) as remote:
        # CDN URLs contain expiring credentials. Cache by final path and strong ETag only.
        etag = remote.headers.get("ETag", "")
        size = int(remote.headers.get("Content-Length", "0"))
        route = urllib.parse.urlsplit(trusted(remote.url)).path
        key = hashlib.sha256((route + "\n" + etag).encode()).hexdigest()
        apk = cache / (key + ".apk")
        if size > MAX_SIZE:
            raise ValueError("百度 App APK 超出下载上限")
        if (
            etag
            and not etag.startswith("W/")
            and apk.exists()
            and apk.stat().st_size == size
        ):
            try:
                return apk, dict(verify(apk, sdk, env), source=url, cached=True)
            except RuntimeError:
                pass
        with tempfile.TemporaryDirectory(dir=cache) as tmp:
            file = Path(tmp) / "official.apk"
            with file.open("wb") as target:
                while True:
                    chunk = remote.read(1024 * 1024)
                    if not chunk:
                        break
                    target.write(chunk)
                    if target.tell() > MAX_SIZE:
                        raise ValueError("百度 App APK 超出下载上限")
            if size and file.stat().st_size != size:
                raise RuntimeError("百度 App APK 下载不完整")
            info = verify(file, sdk, env)
            file.replace(apk)
            return apk, dict(info, source=url, cached=False)


def install(device, sdk, env, result):
    """Install the verified APK when the device needs an update."""
    path, info = latest(sdk, env)
    result["official_apk"] = info
    supported = device("shell", "getprop", "ro.product.cpu.abilist").split(",")
    info["device_abis"] = supported
    if ARM64 not in supported:
        raise RuntimeError(
            "百度 App APK 需要 "
            + ", ".join(info["abis"])
            + "，模拟器仅支持 "
            + ", ".join(supported)
            + "，未安装"
        )

    def current():
        package = device("shell", "dumpsys", "package", PACKAGE)
        code = re.search(r"\bversionCode=(\d+)", package)
        abi = re.search(r"\bprimaryCpuAbi=(\S+)", package)
        return int(code[1]) if code else 0, abi[1] if abi else None

    before = current()
    expected = (info["versionCode"], ARM64)
    if before[0] > expected[0]:
        raise RuntimeError("当前版本高于应用宝下载的百度 App 版本，已跳过降级")
    if before != expected:
        device("install", "-r", str(path), timeout=180)
        if current() != expected:
            raise RuntimeError("百度 App APK 安装后版本或架构校验失败")
    info["updated"] = before != expected
    print(
        "百度 App 应用宝 64 位版",
        info["versionName"],
        "已更新" if info["updated"] else "已是当前版本",
        flush=True,
    )
