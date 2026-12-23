#!/usr/bin/env python3
"""
在本机浏览器里真实加载代码包，按 iPhone XR 竖屏、横屏各截一张加载完成后的首帧图，
默认写进包内 bjh_meta/ 目录（并同步刷新 check_result.data 的 assets 首帧字段）。

用法：
  python3 screenshot.py <代码包目录|代码包.zip>
  python3 screenshot.py <目录|zip> --wait 15       判定加载完成后再多等 N 秒（看图发现仍在 loading 时用）
  python3 screenshot.py <目录|zip> --wait-ms 2500  同 --wait，按毫秒指定
  python3 screenshot.py <目录|zip> --timeout 60    等加载完成的上限秒数，默认 30
  python3 screenshot.py <目录|zip> --chrome PATH   自动找不到浏览器时手动指定 Chrome/Edge/Chromium
  python3 screenshot.py <目录|zip> --out-root      兼容旧模式：写到包根而非 bjh_meta/
  python3 screenshot.py <目录|zip> --accept-blank  极简页面被误判纯色空屏时，作者确认画面无误后放行

产出（默认在包内 bjh_meta/，覆盖旧图；zip 会整包重写，其余条目原样保留）：
  bjh_meta/first_screen_portrait.png   414x896 CSS px，DPR 2 -> 828x1792
  bjh_meta/first_screen_landscape.png  896x414 CSS px，DPR 2 -> 1792x828

每张首帧 PNG 内嵌截图时的逐方向加载判定；后续 check.py 失去报告或重新自检也沿用该判定，
不再仅凭图片存在/尺寸正确判为可用。也识别明确启动失败页并标 invalid。

退出码：0 两张都截到且判定为加载完成；2 至少一张是超时兜底截的，可能仍在加载态，要看图复核；
        1 没截成（找不到浏览器、入口不在包根、页面打不开等）。

零依赖：只用标准库，借用本机已装的 Chrome 类浏览器（DevTools 协议）。
只连本机回环地址，包里的外网请求一律解析失败，和端内无网络一致。
"""
import atexit, base64, hashlib, json, os, shutil, socket, struct, subprocess, sys, tempfile, threading, time, zipfile
import http.server, urllib.parse, urllib.request
from functools import partial

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from meta_common import (
    META_DIR,
    RESULT_FILE,
    RESULT_SCHEMA,
    add_png_capture_verdict,
    check_png_blank,
    inspect_asset,
    normalize_meta,
    scan_all_assets,
)

SHOT_FILES = {"portrait": "first_screen_portrait.png", "landscape": "first_screen_landscape.png"}
SHOT_KEYS = {"portrait": "first_frame_portrait", "landscape": "first_frame_landscape"}
LABEL = {"portrait": "竖屏", "landscape": "横屏"}
# iPhone XR：414x896 CSS px、DPR 2。UA 用 iOS Safari，按 UA 判移动端的页面才会走手机布局
UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
      "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
DPR = 2
DEVICES = {
    "portrait": {"width": 414, "height": 896, "angle": 0, "type": "portraitPrimary"},
    "landscape": {"width": 896, "height": 414, "angle": 90, "type": "landscapePrimary"},
}
NET_IDLE = 1.5      # 在途请求归零持续这么久才算网络空闲：引擎包 load 之后还会按需拉分包、纹理
SETTLE = 3.0        # 其他条件都满足后画面仍在变（循环动画），最多再等这么久就视为完成
TICK = 0.5          # 轮询间隔；画面稳定 = 连续 3 次缩略图一致


def prepare(target):
    """返回包根目录。zip 解到临时目录（越界路径 zipfile 自己会净化，加密等结构问题归 check.py 管）。"""
    if os.path.isdir(target):
        return target
    d = tempfile.mkdtemp(prefix="aiapp-shot-")
    atexit.register(shutil.rmtree, d, True)
    try:
        with zipfile.ZipFile(target) as z:
            z.extractall(d)
    except Exception as e:
        sys.exit(f"解压失败（{type(e).__name__}: {e}），先跑 check.py 确认压缩包结构没问题")
    return d


class Handler(http.server.SimpleHTTPRequestHandler):
    """静态文件服务：只读包根，补齐 mimetypes 可能缺的类型。"""

    # 补齐 mimetypes 可能缺的类型：module 脚本按 MIME 严格校验，.mjs 给成 text/plain 会直接加载失败。
    # 文本类显式带 utf-8：包规范要求 UTF-8，不带 charset 时没写 <meta charset> 的页面中文会被猜成别的编码
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
                      ".css": "text/css; charset=utf-8",
                      ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
                      ".json": "application/json; charset=utf-8", ".wasm": "application/wasm",
                      ".svg": "image/svg+xml", ".mp4": "video/mp4"}

    def log_message(self, *a):
        pass


class Server(http.server.ThreadingHTTPServer):
    """线程化的本地静态服务，调大监听队列避免多脚本并发加载触发 ERR_CONNECTION_RESET。"""

    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 128

    def handle_error(self, *a):
        pass  # 浏览器切页会断开连接，BrokenPipe 不用打出来


def serve(root):
    """只绑 127.0.0.1、只服务包根。不用 file://：fetch、XHR、ES module 在 file:// 下会被拦，和端内差太远。"""
    srv = Server(("127.0.0.1", 0), partial(Handler, directory=root))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def find_chrome(opt):
    """返回浏览器可执行文件路径，找不到返回 None；opt 是 --chrome 手动指定的路径。"""
    if opt:  # 手动指定的路径不对就直接报，别悄悄换成另一个浏览器
        return opt if os.path.isfile(opt) else None
    cands = [os.environ.get("CHROME_PATH")]
    if sys.platform == "darwin":
        for base in ("/Applications", os.path.expanduser("~/Applications")):
            cands += [f"{base}/Google Chrome.app/Contents/MacOS/Google Chrome",
                      f"{base}/Chromium.app/Contents/MacOS/Chromium",
                      f"{base}/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
    elif os.name == "nt":
        for env in ("ProgramFiles", "ProgramFiles(x86)", "LocalAppData"):
            base = os.environ.get(env)
            if base:
                cands += [os.path.join(base, "Google", "Chrome", "Application", "chrome.exe"),
                          os.path.join(base, "Microsoft", "Edge", "Application", "msedge.exe")]
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"):
        cands.append(shutil.which(name))
    return next((c for c in cands if c and os.path.isfile(c)), None)


class WS:
    """RFC 6455 客户端的最小子集，够跟 DevTools 说话：文本帧收发、分片、ping/pong。"""

    def __init__(self, url):
        u = urllib.parse.urlparse(url)
        self.s = socket.create_connection((u.hostname, u.port), 10)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f"GET {u.path} HTTP/1.1\r\nHost: {u.hostname}:{u.port}\r\nUpgrade: websocket\r\n"
                        f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\n"
                        f"Sec-WebSocket-Version: 13\r\n\r\n").encode())
        self.buf = b""
        while b"\r\n\r\n" not in self.buf:
            chunk = self.s.recv(4096)
            if not chunk:
                raise ConnectionError("DevTools 握手被断开")
            self.buf += chunk
        head, self.buf = self.buf.split(b"\r\n\r\n", 1)
        accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest())
        if b" 101 " not in head.split(b"\r\n", 1)[0] or accept not in head:
            raise ConnectionError("DevTools 握手失败: " + head.split(b"\r\n", 1)[0].decode("latin-1"))
        self.parts = b""

    def _send(self, op, data):
        n = len(data)
        hdr = bytes([0x80 | op])
        if n < 126:
            hdr += bytes([0x80 | n])
        elif n < 65536:
            hdr += bytes([0x80 | 126]) + struct.pack(">H", n)
        else:
            hdr += bytes([0x80 | 127]) + struct.pack(">Q", n)
        mask = os.urandom(4)
        # 整块按 int 异或，比逐字节快；发出去的都是短命令，这里不追求极致
        m = int.from_bytes((mask * (n // 4 + 1))[:n], "big")
        body = (int.from_bytes(data, "big") ^ m).to_bytes(n, "big") if n else b""
        self.s.sendall(hdr + mask + body)

    def send(self, text):
        """发一条文本消息。"""
        self._send(0x1, text.encode("utf-8"))

    def _frame(self):
        """缓冲区里有完整一帧就取出来，否则返回 None（不消费），超时打断不会把帧读坏。"""
        b = self.buf
        if len(b) < 2:
            return None
        n, i = b[1] & 0x7F, 2
        if n == 126:
            if len(b) < 4:
                return None
            n, i = struct.unpack(">H", b[2:4])[0], 4
        elif n == 127:
            if len(b) < 10:
                return None
            n, i = struct.unpack(">Q", b[2:10])[0], 10
        if b[1] & 0x80:
            i += 4  # 服务端不该加掩码，真加了也只跳过不解（DevTools 不会这样）
        if len(b) < i + n:
            return None
        self.buf = b[i + n:]
        return b[0] & 0x80, b[0] & 0x0F, b[i:i + n]

    def recv(self, timeout):
        """返回一条完整文本消息；timeout 内没收齐返回 None。"""
        end = time.time() + timeout
        while True:
            f = self._frame()
            if f:
                fin, op, payload = f
                if op == 0x9:
                    self._send(0xA, payload)
                    continue
                if op == 0x8:
                    raise ConnectionError("浏览器关闭了调试连接")
                if op in (0x0, 0x1, 0x2):
                    self.parts += payload
                    if fin:
                        msg, self.parts = self.parts, b""
                        return msg.decode("utf-8", "replace")
                continue
            left = end - time.time()
            if left <= 0:
                return None
            self.s.settimeout(left)
            try:
                chunk = self.s.recv(1 << 20)
            except socket.timeout:
                return None
            if not chunk:
                raise ConnectionError("浏览器断开了调试连接")
            self.buf += chunk


class CDP:
    """DevTools 协议的最小封装：按 id 收发命令，顺手把事件攒下来给 drain 用。"""

    def __init__(self, ws):
        self.ws, self.mid, self.events = ws, 0, []

    def send(self, method, params=None, timeout=30):
        """发一条命令并等它的回包，期间收到的事件先攒起来；超时抛 TimeoutError，协议报错抛 RuntimeError。"""
        self.mid += 1
        mid = self.mid
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
        end = time.time() + timeout
        while True:
            left = end - time.time()
            if left <= 0:
                raise TimeoutError(f"{method} 超过 {timeout} 秒没响应")
            m = self.ws.recv(left)
            if m is None:
                continue
            d = json.loads(m)
            if d.get("id") == mid:
                if "error" in d:
                    raise RuntimeError(f"{method}: {d['error'].get('message')}")
                return d.get("result", {})
            if "method" in d:
                self.events.append(d)

    def drain(self, dur):
        """收 dur 秒内到达的事件（连同 send 期间攒下的）。"""
        out, self.events = self.events, []
        end = time.time() + dur
        while True:
            left = end - time.time()
            if left <= 0:
                return out
            m = self.ws.recv(left)
            if m:
                d = json.loads(m)
                if "method" in d:
                    out.append(d)


def launch(chrome, software=True):
    """一次性 profile 起 headless 浏览器，返回 (进程, CDP)。失败抛 RuntimeError，带 stderr 尾部。"""
    prof = tempfile.mkdtemp(prefix="aiapp-shot-profile-")
    atexit.register(shutil.rmtree, prof, True)
    log = open(os.path.join(prof, "stderr.log"), "w+b")
    args = [chrome, "--headless=new", "--remote-debugging-port=0", f"--user-data-dir={prof}",
            "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--mute-audio",
            "--hide-scrollbars", "--disable-background-networking", "--disable-component-update",
            # 没有 GPU 也要能跑 WebGL 引擎：新 headless 下 swiftshader 要显式放开
            *(["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if software else []),
            # 外网一律走不通：域名解析失败 + 非回环流量都发给一个不存在的代理（挡住写死 IP 的请求）。
            # 和端内无网络一致，也保证截图过程不会替包外呼
            "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
            "--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=127.0.0.1",
            "about:blank"]
    proc = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=log)

    def fail(msg):
        proc.kill()
        log.seek(0)
        tail = log.read().decode("utf-8", "replace").strip().splitlines()[-5:]
        raise RuntimeError(msg + ("\n  " + "\n  ".join(tail) if tail else ""))

    port_file, end = os.path.join(prof, "DevToolsActivePort"), time.time() + 15
    port = None
    while time.time() < end and proc.poll() is None:
        try:
            with open(port_file) as f:
                port = int(f.readline().strip())
            break
        except (OSError, ValueError):
            time.sleep(0.1)
    if not port:
        fail("浏览器 15 秒内没起来" if proc.poll() is None else f"浏览器启动即退出（退出码 {proc.returncode}）")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # 别让系统代理接管本机地址
    target = None
    for method in ("PUT", "GET"):  # 新版 Chrome 要求 PUT，老版本只认 GET
        try:
            req = urllib.request.Request(f"http://127.0.0.1:{port}/json/new?about:blank", method=method)
            target = json.loads(opener.open(req, timeout=5).read())
            break
        except Exception:
            continue
    if not target:
        fail("没能打开调试页面")
    log.close()
    cdp = CDP(WS(target["webSocketDebuggerUrl"]))
    for d in ("Page", "Network", "Runtime", "Log"):
        cdp.send(f"{d}.enable")
    return proc, cdp


# 找视口内**可见**的加载提示，返回前 3 个描述。只认可见元素：引擎和模板里常留着已 display:none
# 的 loading 节点，算进去会一直等到超时。名字只匹配 loading/loader/preload/splash/progress 这类词，
# 文本只匹配短文本（≤20 字）的「加载中／loading／百分比」，避免长段落里提到 loading 误判。
# Canvas 引擎把进度条画在 canvas 里，这里查不到，靠网络空闲 + 画面稳定 + 看图复核兜住。
LOADING_JS = r"""(() => {
  const W = innerWidth, H = innerHeight, out = [];
  const shown = el => {
    if (el.checkVisibility && !el.checkVisibility({opacityProperty: true, visibilityProperty: true})) return false;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < W && r.top < H;
  };
  const cls = el => typeof el.className === 'string' ? el.className.trim() : '';
  const name = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls(el) ? '.' + cls(el).split(/\s+/)[0] : '');
  for (const el of document.querySelectorAll('progress')) if (shown(el) && out.length < 3) out.push(name(el));
  const KEY = /loading|loader|preload|splash|progress/i;
  for (const el of document.querySelectorAll('[id],[class]')) {
    if (out.length >= 3) break;
    if (KEY.test(el.id + ' ' + cls(el)) && shown(el)) out.push(name(el));
  }
  const TXT = /^(加载中|正在加载|载入中|loading)|^\d{1,3}\s*%$/i;
  const root = document.body || document.documentElement;
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; out.length < 3 && (n = tw.nextNode());) {
    const t = n.nodeValue.trim();
    if (t && t.length <= 20 && TXT.test(t) && n.parentElement && shown(n.parentElement)) out.push('文本「' + t + '」');
  }
  return out;
})()"""


# 页面上可见文案的字数（去掉空白）。纯色背景 + 少量文字的极简页面，像素上接近纯单色，
# 但页面确实加载完了，不能当空屏。
TEXT_JS = r"""(() => {
  const t = ((document.body && document.body.innerText) || '').replace(/\s+/g, '');
  return t.length;
})()"""


# 明确显示启动失败且主画面没有出现时才判失败；仅仅有 console 警告或普通资源提示不算。
STARTUP_FAILURE_JS = r"""(() => {
  const W = innerWidth, H = innerHeight;
  const shown = el => {
    if (el.checkVisibility && !el.checkVisibility({opacityProperty: true, visibilityProperty: true})) return false;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < W && r.top < H;
  };
  const textOf = el => ((el.innerText || el.textContent || '') + '').replace(/\s+/g, ' ').trim();
  const bodyText = (((document.body && document.body.innerText) || '')).replace(/\s+/g, ' ').trim();
  const STRONG = /(?:页面|应用|程序)?\s*(?:启动失败|启动异常|初始化失败|初始化异常|加载失败)|无法初始化(?:主画面|应用|游戏|界面)?|(?:主画面|应用|页面|程序)未能(?:启动|初始化)|failed to (?:initialize|start)|unable to (?:initialize|start)/i;
  const m = bodyText.match(STRONG);
  if (!m) return {failed: false};
  let hasMain = false;
  for (const el of document.querySelectorAll('canvas,img,svg,video')) {
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width * r.height >= W * H * 0.15) { hasMain = true; break; }
  }
  if (!hasMain) {
    const RETRY = /^(重试|重新加载|刷新|刷新页面|retry|reload)$/i;
    for (const el of document.querySelectorAll('button,a,input,select,textarea,[role="button"]')) {
      if (!shown(el)) continue;
      const t = textOf(el);
      if (RETRY.test(t)) continue;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'A') { hasMain = true; break; }
      if (t) { hasMain = true; break; }
    }
  }
  if (!hasMain) {
    const cleaned = bodyText.replace(STRONG, '')
      .replace(/(请稍后重试|请稍后|稍后再试|页面启动失败|启动失败|初始化失败|无法初始化主画面|加载失败)/g, '')
      .replace(/[\s，。,.!！?？:：\-—]/g, '');
    if (cleaned.length >= 20) hasMain = true;
  }
  // 只调整提示内容，不改变失败判定；重复的“页面启动失败”前缀留给外层统一输出。
  const reason = bodyText.match(/(?:启动失败|启动异常|初始化失败|初始化异常|加载失败)\s*[:：]\s*([^。！？\n]{1,40})/);
  const detail = bodyText.match(/无法初始化(?:主画面|应用|游戏|界面)/);
  return {failed: !hasMain, detail: reason ? reason[1].trim() : ((detail || m)[0].trim())};
})()"""


def local(url, port):
    """url 是否指向本机起的这个服务。"""
    return urllib.parse.urlparse(url).netloc == f"127.0.0.1:{port}"


def short(url, port):
    """把 url 缩成报告里好读的形式：包内给路径，外网给域名。"""
    p = urllib.parse.urlparse(url)
    return p.path.lstrip("/") if local(url, port) else p.netloc


def shoot(cdp, port, orient, timeout, wait, accept_blank=False):
    """按一个方向全新加载一次并截图。返回 dict(png, ready, reasons, notes, errors, missing, blocked)。"""
    dev = DEVICES[orient]
    w, h = dev["width"], dev["height"]
    # 先回到空白页，保证第二个方向也是全新加载：很多应用只在加载时按视口算一次布局
    cdp.send("Page.navigate", {"url": "about:blank"})
    cdp.drain(0.5)
    cdp.send("Emulation.setDeviceMetricsOverride", {
        "width": w, "height": h, "deviceScaleFactor": DPR, "mobile": True,
        "screenWidth": w, "screenHeight": h,
        "screenOrientation": {"type": dev["type"], "angle": dev["angle"]}})
    cdp.send("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
    cdp.send("Emulation.setUserAgentOverride", {"userAgent": UA, "platform": "iPhone"})
    cdp.drain(0)
    nav = cdp.send("Page.navigate", {"url": f"http://127.0.0.1:{port}/index.html"})
    if nav.get("errorText"):
        raise RuntimeError(f"页面打不开：{nav['errorText']}")

    loaded, inflight = False, {}
    errors, missing, blocked = [], [], set()
    ready_since = None
    thumbs, indicators = [], []
    start = time.time()
    # 按「最后一次网络活动」算空闲，而不是只看轮询那一刻在途数：
    # 短请求在两次轮询之间发完又结束，只看在途数会把一直在拉资源的页面当成空闲
    last_net, last_url = start, ""
    ready = False
    while time.time() - start < timeout:
        for ev in cdp.drain(TICK):
            m, p = ev["method"], ev.get("params", {})
            if m == "Page.loadEventFired":
                loaded = True
            elif m == "Network.requestWillBeSent":
                # favicon 是浏览器自己发的，包里没有不算问题，也不该拖住网络空闲判定
                if not p["request"]["url"].endswith("/favicon.ico"):
                    inflight[p["requestId"]] = last_url = p["request"]["url"]
                    last_net = time.time()
            elif m in ("Network.loadingFinished", "Network.loadingFailed"):
                url = inflight.pop(p["requestId"], "")
                if url:
                    last_net = time.time()
                if m == "Network.loadingFailed" and url and not url.startswith("data:") and not p.get("canceled"):
                    if local(url, port):
                        missing.append(f"{short(url, port)}（{p.get('errorText', '')}）")
                    else:
                        blocked.add(short(url, port))
            elif m == "Network.responseReceived":
                r = p.get("response", {})
                if (r.get("status", 0) >= 400 and local(r.get("url", ""), port)
                        and not r["url"].endswith("/favicon.ico")):
                    missing.append(f"{short(r['url'], port)}（HTTP {r['status']}）")
            elif m == "Runtime.exceptionThrown":
                d = p.get("exceptionDetails", {})
                errors.append((d.get("exception", {}).get("description") or d.get("text", "")).split("\n")[0])
            elif m == "Runtime.consoleAPICalled" and p.get("type") == "error":
                errors.append(" ".join(str(a.get("value", a.get("description", ""))) for a in p.get("args", []))[:200])
            # 「Failed to load resource」由上面的资源失败列表按文件名报，这里不重复
            elif (m == "Log.entryAdded" and p.get("entry", {}).get("level") == "error"
                  and p["entry"].get("source") != "network"):
                errors.append(p["entry"].get("text", "")[:200])
        now = time.time()
        idle = not inflight and now - last_net >= NET_IDLE
        indicators = []
        if loaded and idle:
            r = cdp.send("Runtime.evaluate", {"expression": LOADING_JS, "returnByValue": True})
            indicators = r.get("result", {}).get("value") or []
        if not (loaded and idle and not indicators):
            ready_since, thumbs = None, []
            continue
        ready_since = ready_since or now
        shot = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 30,
                                                   "clip": {"x": 0, "y": 0, "width": w, "height": h, "scale": 0.25}})
        thumbs = (thumbs + [hashlib.md5(shot["data"].encode()).hexdigest()])[-3:]
        # 画面连续 3 帧不变即稳定；首页带循环动画的永远不会完全一致，再等 SETTLE 秒也算完成
        if (len(thumbs) == 3 and len(set(thumbs)) == 1) or now - ready_since >= SETTLE:
            ready = True
            break

    reasons = []
    if not ready:
        if not loaded:
            reasons.append("load 事件一直没触发（有资源一直没加载完）")
        if inflight:
            urls = sorted({short(u, port) for u in inflight.values()})
            reasons.append(f"仍有 {len(inflight)} 个请求没结束：" + "、".join(urls[:3]))
        elif time.time() - last_net < NET_IDLE:
            reasons.append(f"一直有新请求在发（最近一个：{short(last_url, port)}）")
        if indicators:
            reasons.append("页面上还有可见的加载提示：" + "、".join(indicators))
        if not reasons:
            reasons.append("网络刚空闲不久，画面还在变化")
    cdp.drain(wait)
    png = base64.b64decode(cdp.send("Page.captureScreenshot", {"format": "png"}, timeout=60)["data"])
    # 像素级纯白/纯黑/单色空屏检测：避免白屏或渲染崩塌的空页误判为「加载完成」。
    # 误判兜底：极简页面（纯色底 + 少量文案）像素上也是单色，先看页面上有没有可见文案，
    # 有就按已加载处理；确实只有纯色画布时才判空屏。作者确认画面没问题时可用 --accept-blank 放行。
    is_blank, blank_msg = check_png_blank(png)
    notes = []
    if is_blank and blank_msg:
        try:
            text_len = int((cdp.send("Runtime.evaluate", {"expression": TEXT_JS, "returnByValue": True})
                            .get("result", {}).get("value")) or 0)
        except Exception:
            text_len = 0
        if accept_blank:
            notes.append("画面接近纯色，已按 --accept-blank 接受：" + blank_msg)
        elif text_len >= 2:
            notes.append("画面接近纯色但页面上有可见文案（%d 字），按已加载处理：%s" % (text_len, blank_msg))
        else:
            ready = False
            reasons.append(blank_msg)
    try:
        failure = (cdp.send("Runtime.evaluate", {"expression": STARTUP_FAILURE_JS, "returnByValue": True})
                   .get("result", {}).get("value")) or {}
    except Exception:
        failure = {}
    if failure.get("failed"):
        ready = False
        detail = str(failure.get("detail") or "").strip()
        normalized_detail = "".join(detail.split())
        if normalized_detail in ("启动失败", "页面启动失败", "应用启动失败", "程序启动失败"):
            detail = ""
        reasons.append("页面启动失败" + ("：" + detail if detail else ""))
    return {"png": png, "ready": ready, "reasons": reasons, "notes": notes,
            "errors": list(dict.fromkeys(e for e in errors if e)),
            "missing": list(dict.fromkeys(missing)), "blocked": sorted(blocked)}


def png_size(data):
    """从 PNG 头里取宽高，不是 PNG 返回 None。"""
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    return struct.unpack(">II", data[16:24])


def write_into_zip(zip_path, entries, remove_names=()):
    """把截图（及可选更新后的 check_result.data）覆盖写进 zip。整包原子重写，失败原包不动。"""
    tmp = ""
    skip = set(entries.keys()) | set(remove_names)
    try:
        with zipfile.ZipFile(zip_path) as src:
            keep = [zi for zi in src.infolist() if zi.filename not in skip]
            fd, tmp = tempfile.mkstemp(dir=os.path.dirname(zip_path) or ".", suffix=".zip")
            os.close(fd)
            with zipfile.ZipFile(tmp, "w") as dst:
                for zi in keep:
                    if zi.is_dir():
                        dst.writestr(zi, b"")
                        continue
                    with src.open(zi) as fin, dst.open(zi, "w") as fout:
                        shutil.copyfileobj(fin, fout, 1 << 20)
                for name, data in entries.items():
                    zi = zipfile.ZipInfo(name, time.localtime()[:6])
                    zi.compress_type = zipfile.ZIP_DEFLATED if name.endswith(".data") else zipfile.ZIP_STORED
                    zi.external_attr = 0o644 << 16
                    dst.writestr(zi, data)
        shutil.copystat(zip_path, tmp)
        os.replace(tmp, zip_path)
    except Exception as e:
        if tmp and os.path.isfile(tmp):
            os.remove(tmp)
        return f"{type(e).__name__}: {e}"
    return None


def _sync_result_after_shots(root, shot_relpaths, results):
    """如果包根已有 check_result.data，原地同步首帧图资产元数据（不改动校验结论与 digest）。

    若该方向未加载完成或疑似白屏/黑屏（ready=False），在 data 中明确标为 status="invalid"
    并记录具体原因，防止入库侧误将未加载完或坏首帧图当成合格图使用。
    """
    res_path = os.path.join(root, RESULT_FILE)
    if not os.path.isfile(res_path):
        return None
    try:
        with open(res_path, encoding="utf-8") as f:
            data = json.load(f)
    except Exception:
        return None
    if not isinstance(data, dict):
        return None
    data["schema"] = max(int(data.get("schema") or 0), RESULT_SCHEMA)
    data["meta"] = normalize_meta(data.get("meta"))
    prev_assets = data.get("assets") if isinstance(data.get("assets"), dict) else {}
    # 这次截图判定为已加载的方向：不让旧的 invalid 结论或像素空屏复验粘住（纯色+文案的极简页面正是如此）
    ready_keys = {SHOT_KEYS[o] for o, r in results.items() if r.get("ready", True)}
    assets, _ = scan_all_assets(root, prev_assets, skip_blank_keys=ready_keys)
    for orient, relp in shot_relpaths.items():
        key = SHOT_KEYS[orient]
        r = results.get(orient) or {}
        extra_probs = []
        if not r.get("ready", True):
            rs = r.get("reasons") or ["首屏未满足加载完成条件"]
            extra_probs.append("首屏未加载完成：" + "；".join(rs))
        entry, _ = inspect_asset(root, key, relp=relp, source_hint="screenshot",
                                 extra_problems=extra_probs, skip_blank_check=key in ready_keys)
        assets[key] = entry
    data["assets"] = assets
    payload = (json.dumps(data, ensure_ascii=False, indent=1) + "\n").encode("utf-8")
    with open(res_path, "wb") as f:
        f.write(payload)
    return payload


def parse_args(argv):
    """解析命令行，返回 (代码包绝对路径, 选项)；参数不对直接退出并打印用法。"""
    opts = {"wait": 1.0, "timeout": 30.0, "chrome": None, "out_root": False, "accept_blank": False}
    pos, i = [], 0
    while i < len(argv):
        a = argv[i]
        if a == "--out-root":
            opts["out_root"] = True
            i += 1
            continue
        if a == "--accept-blank":
            opts["accept_blank"] = True
            i += 1
            continue
        if a in ("--wait", "--wait-ms", "--timeout", "--chrome"):
            if i + 1 >= len(argv):
                sys.exit(f"{a} 后面要跟一个值")
            v = argv[i + 1]
            try:
                if a == "--chrome":
                    opts["chrome"] = v
                elif a == "--wait-ms":
                    opts["wait"] = float(v) / 1000.0
                else:
                    opts[a[2:]] = float(v)
            except ValueError:
                sys.exit(f"{a} 要跟数字，收到的是 {v}")
            i += 2
            continue
        pos.append(a)
        i += 1
    if len(pos) != 1:
        sys.exit(__doc__.strip())
    return os.path.abspath(pos[0]), opts


def main():
    """按竖屏、横屏各加载一次并截图，默认写进包内 bjh_meta/，最后打印结果。"""
    target, opts = parse_args(sys.argv[1:])
    is_zip = os.path.isfile(target) and target.lower().endswith(".zip")
    if not (is_zip or os.path.isdir(target)):
        sys.exit(f"找不到代码包目录或 .zip：{target}")
    root = prepare(target)
    if not os.path.isfile(os.path.join(root, "index.html")):
        sys.exit("包根没有 index.html，截不了首屏。先跑 check.py 修好入口位置再截")
    chrome = find_chrome(opts["chrome"])
    if not chrome:
        sys.exit("没找到 Chrome / Edge / Chromium。装一个 Chrome，或用 --chrome 指定浏览器可执行文件路径")

    srv, port = serve(root)
    results, failed = {}, {}
    proc = None
    try:
        proc, cdp = launch(chrome)
        for orient in DEVICES:
            print(f"正在加载{LABEL[orient]}首帧"
                  f"（iPhone XR {DEVICES[orient]['width']}x{DEVICES[orient]['height']}）…", flush=True)
            try:
                results[orient] = shoot(cdp, port, orient, opts["timeout"], opts["wait"], opts["accept_blank"])
            except (RuntimeError, TimeoutError) as e:
                failed[orient] = str(e)
    except (RuntimeError, OSError, ConnectionError) as e:
        sys.exit(f"浏览器没能启动或连上：{e}")
    finally:
        if proc:
            proc.kill()
            proc.wait()
        srv.shutdown()

    use_meta_dir = not opts["out_root"]
    shot_relpaths = {
        o: (f"{META_DIR}/{SHOT_FILES[o]}" if use_meta_dir else SHOT_FILES[o])
        for o in results
    }
    for r in results.values():
        r["png"] = add_png_capture_verdict(r["png"], {
            "ready": bool(r.get("ready")),
            "reasons": r.get("reasons") or [],
            "notes": r.get("notes") or [],
            "accept_blank": bool(opts["accept_blank"]),
        })
    shots = {shot_relpaths[o]: r["png"] for o, r in results.items()}
    preview = None
    updated_data_bytes = None
    if shots:
        for relp, data in shots.items():
            dst_path = os.path.join(root, relp)
            os.makedirs(os.path.dirname(dst_path), exist_ok=True)
            with open(dst_path, "wb") as f:
                f.write(data)
        updated_data_bytes = _sync_result_after_shots(root, shot_relpaths, results)

    if shots and is_zip:
        # 图在包里不方便直接看，另导一份到临时目录供看图复核
        preview = tempfile.mkdtemp(prefix="aiapp-shot-out-")
        for o, relp in shot_relpaths.items():
            with open(os.path.join(preview, SHOT_FILES[o]), "wb") as f:
                f.write(shots[relp])
        entries = dict(shots)
        if updated_data_bytes is not None:
            entries[RESULT_FILE] = updated_data_bytes
        # 收编到 bjh_meta/ 时，清理包根遗留的同名旧首帧图，避免包里存两份
        remove_legacy = tuple(SHOT_FILES.values()) if use_meta_dir else ()
        err = write_into_zip(target, entries, remove_names=remove_legacy)
        if err:
            failed["zip"] = f"截图没能写进压缩包，原包未改动（{err}），截图在 {preview}"

    print()
    for orient in DEVICES:
        if orient in failed:
            print(f"✗ {LABEL[orient]}：{failed[orient]}")
            continue
        r = results[orient]
        size = png_size(r["png"])
        where = (os.path.join(preview, SHOT_FILES[orient]) if preview
                 else os.path.join(root, shot_relpaths[orient]))
        state = "加载完成" if r["ready"] else "未加载完成或画面异常（check_result.data 已标 invalid，不作合格首帧回传）"
        print(f"{'✓' if r['ready'] else '!'} {LABEL[orient]}：{where}（{size[0]}x{size[1]}，{state}）")
        for why in r["reasons"]:
            print(f"    没满足：{why}")
        for note in r.get("notes") or []:
            print(f"    说明：{note}")
        if r["errors"]:
            print("    页面报错：" + "；".join(r["errors"][:3]))
        if r["missing"]:
            print("    包内资源加载失败：" + "、".join(r["missing"][:3]))
        if r["blocked"]:
            print(f"    拦截了 {len(r['blocked'])} 个外网请求（端内同样会失败）：" + "、".join(r["blocked"][:3]))
    if "zip" in failed:
        print(f"✗ {failed['zip']}")
    elif shots:
        dest_desc = f"{META_DIR}/" if use_meta_dir else "包根"
        sync_note = f"（已同步更新 {RESULT_FILE}）" if updated_data_bytes is not None else ""
        print(f"\n已写进{'压缩包' if is_zip else '目录'} {dest_desc}：{target}{sync_note}")
    print("请看一眼两张图：仍是进度条／加载中／白屏的话，用 --wait 10 重拍")

    if failed:
        sys.exit(1)
    sys.exit(0 if all(r["ready"] for r in results.values()) else 2)


if __name__ == "__main__":
    main()
