#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""代码包交付自检。零依赖，只用标准库。

    python3 check.py <代码包目录>     # 结构、相对引用、文案、安全项
    python3 check.py <代码包.zip>     # 上面那些 + 文件名编码、压缩方法、入口位置

**文件名的原始编码只有在 zip 里看得到**，解压到本地之后名字已经被操作系统解码过，
是 GBK 还是 UTF-8 就查不出来了。所以交付前至少对 zip 跑一次：zip 模式先读中央目录查编码
和压缩方法，结构没硬性问题再解压到临时目录跑全量检查。

跑完会写一个 check_result.data（JSON）：这个包扫过没有、哪一版工具扫的、结论是什么、
横屏还是竖屏、是不是有声应用（audio：0 无声、1 有声，脚本自动判；本机有 ffmpeg 时会用它测静音，没有也能跑）、
是否运行时会外呼（external_network）、是否有自定义输入（custom_input）。目录模式写在包根；**zip 模式覆盖写进压缩包的包根**（整包重写一遍，
平台靠这个文件知道包扫过没有）。横竖屏静态扫不准，由助手看代码判完回填：

    python3 check.py <代码包目录|.zip> --orientation portrait|landscape   # 扫描并写入
    python3 check.py <代码包目录|.zip> --set-orientation portrait          # 只回填，不重跑扫描

退出码：0 全部通过；1 有硬性问题；2 只有建议项。

开头会联网拉一次远端 latest.json，打印最新版本号和固定下载地址（总耗时 4 秒内）；
包里不带版本号、不读包内任何文件、不做内容比对。断网或检查失败时静默跳过，不影响退出码。
"""
import hashlib, json, os, re, ssl, struct, sys, time, urllib.error, urllib.request
from html.parser import HTMLParser

# 发布包地址固定，每次发版覆盖同一个对象（2026-12-21 起放在 checker/ 下，老的 v6 地址发版时同步覆盖）。
# 版本只看远端 latest.json 的一个整数：包内不带版本号，也不读包内任何文件。
# 下载地址在本地写死，避免让远端内容决定链接。见 latest_release()
RELEASE_URL = "https://bjh-ai-app.cdn.bcebos.com/ai-check-skill/checker/aiapp-package-check.zip"

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from meta_common import (
    META_DIR,
    RESULT_FILE as _META_RESULT_FILE,
    RESULT_SCHEMA as _META_RESULT_SCHEMA,
    LEGACY_SHOT_FILES,
    normalize_meta,
    read_result_json,
    scan_all_assets,
)

FIRST_RELEASE = 3
# 版本只认远端 latest.json：内容 {"version": 9}（也接受纯文本）。固定 URL 必须带 ?t= 破 CDN 缓存。
# 不读包里任何文件、不做内容比对——包内没有版本号，避免"看起来比远端旧"的误判。
LATEST_URL = "https://bjh-ai-app.cdn.bcebos.com/ai-check-skill/latest.json"

HARD, SOFT = [], []
STATS = {}

# 自检结果文件：跑完写在包根（zip 模式覆盖写进包里），跟着包交付，平台侧据此知道这个包扫过没有、结论是什么。
# 名字必须是 ASCII：AUX_PAT 里有"自检"，起成中文名会被本工具自己的"夹带文件"规则报出来。
# 扩展名用 .data 而不是 .json，是为了不被各处按 json 扫内容的链路当成业务配置。
RESULT_FILE = _META_RESULT_FILE
# 历史散落在包根的首屏截图（过渡期继续豁免；新流程统一落在 bjh_meta/ 下）
SHOT_FILES = LEGACY_SHOT_FILES
RESULT_SCHEMA = _META_RESULT_SCHEMA
ORIENTATIONS = ("portrait", "landscape", "both", "unknown")

# 横竖屏的静态信号。实测 9 个真实包里 6 个一个信号都没有，命中的也多是弱证据
# （@media (orientation: landscape) 只是响应式分支、rotate(90deg) 可能只转了个图标），
# 所以这里只采证据、不下结论，value 由助手读代码判完用 --orientation 回填。
ORIENT_SIG = [
    ("lock-landscape", re.compile(r"""(?i)orientation\s*\.\s*lock\s*\(\s*['"]landscape""")),
    ("lock-portrait", re.compile(r"""(?i)orientation\s*\.\s*lock\s*\(\s*['"]portrait""")),
    ("meta-screen-orientation", re.compile(r"""(?is)<meta[^>]*screen-orientation[^>]*>""")),
    ("manifest-orientation", re.compile(r"""(?i)"orientation"\s*:\s*"(?:landscape|portrait)[\w-]*\"""")),
    ("media-landscape", re.compile(r"""(?i)@media[^{]*orientation\s*:\s*landscape""")),
    ("media-portrait", re.compile(r"""(?i)@media[^{]*orientation\s*:\s*portrait""")),
    ("rotate-90", re.compile(r"""(?i)rotate\s*\(\s*-?(?:90|270)deg""")),
    ("engine-horizontal", re.compile(r"""(?i)screenMode\s*[:=]\s*['"]horizontal""")),
    ("engine-vertical", re.compile(r"""(?i)screenMode\s*[:=]\s*['"]vertical""")),
    ("design-size", re.compile(
        r"""(?i)design(?:ed)?Width\s*[:=]\s*(\d{3,4})[\s\S]{0,80}?design(?:ed)?Height\s*[:=]\s*(\d{3,4})""")),
    ("canvas-size", re.compile(
        r"""(?is)<canvas[^>]*\bwidth\s*=\s*['"]?(\d{3,4})['"]?[^>]*\bheight\s*=\s*['"]?(\d{3,4})""")),
]
ORIENT_SCAN = {".html", ".htm", ".js", ".mjs", ".css", ".json", ".webmanifest"}

AUX_PAT = re.compile(
    r"(?i)(^__MACOSX|\.DS_Store$|^使用说明|^交付说明|^先读我|^readme|剧情树|分支逻辑|"
    r"资产总览|资产对照|自检|自测|_selftest|容器自测|^启动|^本地预览|serve\.(py|mjs)$)")
AUX_EXT = {".bat", ".cmd", ".sh", ".exe", ".py", ".xlsx", ".xls", ".docx", ".md", ".log"}
AUX_DIR = {"__MACOSX", "__pycache__", ".git", "封面", "图标"}

VIDEO_EXT = {".mp4", ".m4v", ".mov", ".webm"}
VIDEO_MAX = 150 * 1024 ** 2   # 视频单文件上限
VIDEO_SOFT = 100 * 1024 ** 2  # 视频单文件推荐上限，超过建议改
# 标准导出：1080P + HEVC(hvc1) + 平均 8Mbps 动态码率（峰值不超过 12Mbps）+ 30fps + AAC 128k 48kHz + faststart
VIDEO_CMD = ("ffmpeg -i in.mp4 -r 30 -c:v libx265 -tag:v hvc1 -b:v 8M -maxrate 12M -bufsize 24M "
             "-c:a aac -b:a 128k -ar 48000 -movflags +faststart out.mp4")
FILE_MAX = 10 * 1024 ** 2     # 其余资源单文件上限
MEDIA_OTHER = {".webp", ".gif", ".bmp", ".avif", ".heic", ".webm", ".ogg", ".ogv", ".mov",
               ".m4v", ".m4a", ".aac", ".flac", ".opus"}  # 非推荐的媒体格式

# 内联素材：只认 base64 的 data URI。阈值：总量超过 1MB 必须改；单个超过 100KB 建议改
INLINE_SCAN = {".html", ".htm", ".js", ".mjs", ".css"}
DATA_URI = re.compile(r"data:([\w.+-]+/[\w.+-]+)(?:;[\w=.-]+)*;base64,([A-Za-z0-9+/]+=*)")
INLINE_HARD = 1024 ** 2
INLINE_SOFT = 100 * 1024
DUP_MIN = 50 * 1024           # 重复素材只看 50KB 以上的，小图标重复没有意义
FIRST_SCREEN_SOFT = 2 * 1024 ** 2

# I3：viewport 必须按六项原样写。值按含义比而不是字面比：1.0 和 1、user-scalable=0 和 no 都算对
VIEWPORT_TAG = re.compile(r"""(?is)<meta\b[^>]*\bname\s*=\s*['"]?viewport\b[^>]*>""")
VIEWPORT_CONTENT = re.compile(r"""(?is)\bcontent\s*=\s*(['"])(.*?)\1""")
VIEWPORT_NEED = [("width", "device-width"), ("initial-scale", "1"), ("maximum-scale", "1"),
                 ("minimum-scale", "1"), ("user-scalable", "no"), ("viewport-fit", "cover")]
VIEWPORT_LINE = ('<meta name="viewport" content="width=device-width, initial-scale=1, '
                 'maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover">')

# I4 只采集系统 inset 的 CSS 线索，不按统一固定高度判视觉合规。
# 只认完整的 top/bottom 名，避免 safe-area-inset-top-extra 等自定义名称误匹配。
# constant() 是旧 iOS 写法。JS／引擎布局可能没有这些字符串，所以缺线索只提示复核，不报硬性违规；
# 有线索也可能是未生效样式／注释，不能证明按钮位置、安全区间距或胶囊避让正确。
SYSTEM_INSET_PAT = {
    edge: re.compile(r"(?i)(?:env|constant)\(\s*safe-area-inset-" + edge + r"\s*[,)]")
    for edge in ("top", "bottom")
}
EDGE_ZERO_PAT = re.compile(r"(?i)(?:top|bottom)\s*:\s*0(?:px)?\s*[;}!]")

# I9：用到音频就要有 visibilitychange。只认能真正出声的写法，避免把只提到 audio 的字符串算进来
AUDIO_PAT = re.compile(r"""(?i)<audio\b|new\s+(?:window\.)?Audio\s*\(|createElement\s*\(\s*['"]audio['"]|"""
                       r"""\b(?:webkit)?AudioContext\b|new\s+Howl\s*\(""")
# 循环播放 = 背景声音。不认 loop: true——轮播、动画库的配置里到处是
LOOP_PAT = re.compile(r"""(?is)<audio\b[^>]*\bloop\b|\.loop\s*=\s*(?:true|!0)""")
VIS_PAT = re.compile(r"visibilitychange")
# I9：声音必须走 Web Audio。只认真正会创建音频元素的写法；canPlayType('audio/…') 这类字符串不带引号，
# 不会命中。按口径不区分作者代码和引擎 bundle，命中就报必须改
HTML_AUDIO_PAT = re.compile(r"""(?i)<audio\b|new\s+(?:window\.)?Audio\s*\(|createElement\s*\(\s*['"]audio['"]""")
# 引擎的 HTML Audio 开关：只认显式打开的写法（= true / !0），引擎自身的默认值不会写成这样
AUDIO_SWITCH_PAT = [
    (re.compile(r"""\bhtml5\s*:\s*(?:true|!0)\b"""), "Howler html5: true"),
    (re.compile(r"""\bdisableWebAudio\s*:\s*(?:true|!0)\b"""), "Phaser disableWebAudio: true"),
    (re.compile(r"""\buseLegacy\s*=\s*(?:true|!0)\b"""), "PixiJS Sound useLegacy = true"),
]
# LayaAir：playMusic 播背景音乐时 useAudioMusic 默认 true（走 HTML Audio），显式设 false 才算关了
LAYA_MUSIC_PAT = re.compile(r"""\bSoundManager\.playMusic\s*\(""")
LAYA_OFF_PAT = re.compile(r"""\buseAudioMusic\s*=\s*(?:false|!1)\b""")

# 有声应用（结果文件的 audio 字段）：包里有带声音的媒体，或代码自己合成声音。
# 不能只看 AudioContext：Phaser、Cocos 这类引擎不管放不放声音都会建 AudioContext，
# 播包内音频的又一定有音频文件可查，所以代码侧只认「合成」的写法
AUDIO_FILE_EXT = {".mp3", ".wav", ".m4a", ".aac", ".flac", ".opus", ".ogg", ".oga", ".weba", ".mid", ".midi"}
DATA_AUDIO_PAT = re.compile(r"data:audio/[\w.+-]+(?:;[\w=.-]+)*;base64,")
SYNTH_PAT = re.compile(r"""\bcreateOscillator\s*\(|\bnew\s+(?:window\.)?OscillatorNode\s*\(|"""
                       r"""\bSpeechSynthesisUtterance\b|\bspeechSynthesis\s*\.\s*speak\s*\(|"""
                       r"""\bTone\s*\.\s*(?:Synth|PolySynth|MonoSynth|FMSynth|AMSynth|NoiseSynth|"""
                       r"""MembraneSynth|MetalSynth|PluckSynth|Oscillator|Noise)\b|\bzzfx\w*\s*\(|\bsfxr\b""")
# 静音音轨：AAC 编码数字静音时每帧只有 4–6 字节（开头一帧约 21–23 字节），有声的帧几十到几百字节。
# 实测 ffmpeg 与 Apple 编码器、单／双声道、44.1／48kHz、32–256kbps 都一样；8kbps 的低码率有声轨中位数也有 56 字节。
# 所有帧都不超过这个值才算静音：只有零点几秒提示音的轨道也会有若干个大帧，不会被误判
SILENT_FRAME_MAX = 32
# 本机装了 ffmpeg 时解码测峰值音量，低于这个值算无声。能补上带底噪的「伪静音」，也能测 mp3／wav 这类帧大小看不出来的
SILENT_DB = -50
FFMPEG_TIMEOUT = 60
# webm/ogv 是否带音轨：Matroska 的 CodecID 与 Ogg 的音频流头都在文件开头
AV_AUDIO_SIG = (b"A_OPUS", b"A_VORBIS", b"A_AAC", b"A_MPEG", b"A_PCM", b"\x01vorbis", b"OpusHead")

CODE_EXT = {".html", ".htm", ".js", ".mjs", ".css", ".json"}
TEXT_SCAN = {".html", ".htm", ".js", ".mjs", ".json", ".srt", ".vtt", ".csv"}

RISK_PAT = [
    (re.compile(r"\beval\s*\(") , "动态执行代码 eval()"),
    (re.compile(r"new\s+Function\s*\("), "动态执行代码 new Function()"),
    (re.compile(r"credentials\s*:\s*['\"]include"), "带凭据的跨域请求"),
    (re.compile(r"webkit\.messageHandlers|callNative"), "调用宿主原生能力"),
    (re.compile(r"\b(wx|swan|tt|my|dd)\.\w+\s*\("), "他平台小程序 API 残留"),
    (re.compile(r"(?i)(api[_-]?key|secret|access[_-]?token|password)\s*[:=]\s*['\"][^'\"]{8,}"),
     "疑似硬编码凭证"),
    # 必须前后都不是字母数字，否则 sha256／资源名里的十六进制串会大量误报
    # （实测 bc33ebfa18855988851a774... 会被当成手机号）
    (re.compile(r"(?<![0-9A-Za-z])1[3-9]\d{9}(?![0-9A-Za-z])"), "疑似未脱敏手机号"),
]
CDN_PAT = re.compile(r"""['"](https?:)?//[^'"]*\b(jsdelivr|unpkg|bootcdn|cdnjs|staticfile)\b[^'"]*['"]""")
# 页面资源不得使用 no-referrer：覆盖 HTML 属性、meta 以及 JS/CSS 中的等价配置。
NO_REFERRER_PAT = re.compile(r"(?i)\bno-referrer\b")
# I2：页面文案禁止长按选中，必须同时写标准属性和 iOS WebKit 前缀属性。
# 只认声明值为 none；前面排除短横线可避免把无效的自定义属性 --webkit-user-select 算作有效。
USER_SELECT_NONE_PAT = {
    "user-select": re.compile(r"(?i)(?<![-\w])user-select\s*:\s*none\b"),
    "-webkit-user-select": re.compile(r"(?i)(?<![-\w])-webkit-user-select\s*:\s*none\b"),
}
# external_network（结果文件字段）：运行时真正会发起或加载的外网地址，给上传环节做拦截依据。
# 比 NET_PAT 宽：多认 WebSocket／EventSource／sendBeacon、动态 import()、标签 src/href、CSS url()。
# 只认「会真的打出去」的写法；data:/blob: 是包内资源，www.w3.org 这类是 xmlns 命名空间，都不算。
EXT_CALL = re.compile(
    r"""(?:fetch|\.open|\.sendBeacon|EventSource|WebSocket)\s*\(\s*(?:['"](?:GET|POST)['"]\s*,\s*)?"""
    r"""['"]((?:https?:|wss?:)?//[^'"]+)['"]""")
EXT_IMPORT = re.compile(r"""\bimport\s*\(\s*['"]((?:https?:)?//[^'"]+)['"]""")
EXT_TAG = re.compile(
    r"""(?is)<(?:script|iframe|img|video|audio|source|embed|track|link)\b[^>]*?"""
    r"""\b(?:src|href)\s*=\s*['"]((?:https?:)?//[^'"]+)['"]""")
EXT_CSS = re.compile(r"""(?i)\burl\(\s*['"]?((?:https?:)?//[^'")]+)""")
EXT_HOST_SKIP = ("www.w3.org", "w3.org", "localhost", "127.0.0.1", "[::1]")


def external_addr(txt):
    """这段内容里有没有运行时会真正打出去的外网地址。"""
    for pat in (EXT_CALL, EXT_IMPORT, EXT_TAG, EXT_CSS):
        for m in pat.finditer(txt):
            host = re.sub(r"^[a-z]+:", "", m.group(1), flags=re.I).lstrip("/").split("/")[0]
            host = host.split(":")[0].split("?")[0].lower()
            if host and host not in EXT_HOST_SKIP:
                return True
    return False

# E15：只认 WebGPU 专用入口调用。WebGL2 引擎也会带 WebGPU 类名、常量、
# navigator.gpu 能力检测，以及 createTexture 等同名方法，不能据此拦截。
# 跳过注释和字符串里的示例，只保留方括号属性和上下文类型需要的字面量。
GPU_LITERAL = re.compile(
    r"""//[^\r\n]*|/\*[\s\S]*?\*/|'(?:[^'\\\r\n]|\\[\s\S])*'|"""
    r'"(?:[^"\\\r\n]|\\[\s\S])*"|`(?:[^`\\]|\\[\s\S])*`')
GPU_CONTEXT = re.compile(
    r"(?:\.\s*getContext\b|\[\s*'getContext'\s*\])"
    r"\s*(?:\?\.\s*)?\(\s*'webgpu'\s*(?=[,)])")
# 业务对象也可能有同名 requestAdapter，只匹配 GPU 接收者和 navigator.gpu 的简单别名。
GPU_ALIAS = re.compile(
    r"(?<![\w$])([\w$]+)\s*=\s*(?:window\s*\.\s*|self\s*\.\s*|globalThis\s*\.\s*)?"
    r"navigator\s*\??(?:\.\s*gpu\b|\.?\s*\[\s*'gpu'\s*\])")
GPU_ADAPTER = re.compile(
    r"(?:(?<![\w$])([\w$]+)|\[\s*'gpu'\s*\])\s*\??"
    r"(?:\.\s*requestAdapter\b|\.?\s*\[\s*'requestAdapter'\s*\])\s*(?:\?\.\s*)?\(")


def webgpu_call(src, path, line=1):
    """返回首个匹配的 WebGPU 调用位置和 API 名称，未匹配时返回 None。

    Args:
        src: 待检查的 JavaScript 源码片段。
        path: 源码所在的文件路径，用于报告定位。
        line: 源码片段在文件中的起始行号，从 1 开始。
    """
    if 'webgpu' not in src and 'requestAdapter' not in src:
        return None

    def mask(m):
        token = m.group()
        if token[1:-1] in ('getContext', 'webgpu', 'requestAdapter', 'gpu') and token[0] != '/':
            return "'" + token[1:-1] + "'"
        # 保留换行用于定位，用占位符防止把拼接表达式认成字面量。
        return (' ' if token[0] == '/' else '0') + '\n' * token.count('\n')

    code = GPU_LITERAL.sub(mask, src)
    hit = GPU_CONTEXT.search(code)
    api = "getContext('webgpu')"
    if not hit and 'requestAdapter' in code:
        aliases = set(GPU_ALIAS.findall(code))
        aliases.update(('gpu', None))  # None 表示方括号属性 ['gpu']
        hit = next((m for m in GPU_ADAPTER.finditer(code) if m.group(1) in aliases), None)
        api = 'requestAdapter()'
    if hit:
        return "{}:{} {}".format(path, line + code.count('\n', 0, hit.start()), api)


# W9：WebGL2 引擎查询格式能力。百度 App 内核对部分 internalformat / target 返回 INVALID_ENUM，
# 高频报错叠加 GPU 光栅内存不足会让旧机型卡死（ANR）。只认方法名：压缩后的 bundle 里
# 调用写法不固定（GLctx.xxx(、ctx["xxx"](），而这个名字在业务代码里几乎不会出现，误报低
IFP_PAT = re.compile(r"getInternalformatParameter")
# 入口页兜底是覆写原型方法，只认赋值；单纯调用不算兜底
IFP_SHIM = re.compile(r"prototype\s*\.\s*getInternalformatParameter\s*=")

# 自定义输入入口。判断标准是"用户能不能往里写字"——滑块、开关、单选这类
# 不产生文字内容的控件不算，所以 input 要逐个看 type 而不是一见 <input 就报
INPUT_TEXT_TYPES = {"", "text", "search", "email", "tel", "url", "password", "number", "file"}
INPUT_TAG = re.compile(r"(?is)<input\b[^>]*>")
INPUT_TYPE = re.compile(r"""(?is)\btype\s*=\s*['"]?([a-z-]*)""")
UGC_PAT = [
    (re.compile(r"(?i)<textarea\b"), "<textarea>"),
    # 前面不能是 [ ——「禁止长按选中」的标准写法里有
    # closest('input,textarea,[contenteditable="true"]')，那是选择器不是属性
    (re.compile(r"""(?i)(?<![\[\w-])contenteditable\s*=\s*['"]?(?!false)"""), "contenteditable"),
    (re.compile(r"\bdesignMode\b"), "document.designMode"),
    # 要求第一个实参是字符串字面量。AI 生成的代码里 prompt 常被用作变量名，
    # 只匹配 prompt( 会大量误报；但 window.prompt( 要认，这是最常见的真实写法
    (re.compile(r"""(?:(?:window|globalThis|self)\.prompt|(?<![.\w$])prompt)\s*\(\s*['"]"""),
     "prompt() 输入弹窗"),
    (re.compile(r"""createElement\s*\(\s*['"](?:input|textarea)['"]"""), "脚本动态创建输入框"),
]



def rel(p, root):
    return os.path.relpath(p, root).replace(os.sep, "/")


def walk(root):
    out = []
    root_abs = os.path.abspath(root)
    for dp, dns, fns in os.walk(root):
        at_root = os.path.abspath(dp) == root_abs
        # 跳过 .git；包根的 bjh_meta/ 是平台配套素材目录，部署 CDN 时剥离，
        # 不计入应用本体文件数、体积和 package.digest，也不触发夹带文件报错。
        dns[:] = [d for d in dns if d != ".git" and not (at_root and d == META_DIR)]
        for f in fns:
            # 跳过上一次自己写的结果文件与历史包根首屏截图：
            # 确保先校验后生成素材、先生成素材后重跑校验，package.digest 完全一致。
            if (f == RESULT_FILE or f in SHOT_FILES) and at_root:
                continue
            out.append(os.path.join(dp, f))
    return out


def sniff(path):
    """返回文件真实格式，用于和后缀比对"""
    try:
        with open(path, "rb") as f:
            h = f.read(32)
    except Exception:
        return None
    if h[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if h[:3] == b"\xff\xd8\xff":
        return "jpeg"
    if h[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if h[:4] == b"RIFF" and h[8:12] == b"WEBP":
        return "webp"
    if h[:4] == b"RIFF" and h[8:12] == b"WAVE":
        return "wav"
    if h[:4] == b"OggS":
        return "ogg"
    if h[4:8] == b"ftyp":
        return "m4a" if h[8:11] in (b"M4A", b"M4B") else "mp4"
    if h[:3] == b"ID3" or (len(h) > 1 and h[0] == 0xFF and h[1] & 0xE0 == 0xE0):
        return "mp3"
    if h[:4] == b"\x1aE\xdf\xa3":
        return "webm"
    return "other"


EXPECT = {".png": {"png"}, ".jpg": {"jpeg"}, ".jpeg": {"jpeg"}, ".gif": {"gif"},
          ".webp": {"webp"}, ".wav": {"wav"}, ".ogg": {"ogg"}, ".mp4": {"mp4"},
          ".m4v": {"mp4"}, ".mov": {"mp4"}, ".m4a": {"m4a", "mp4"},
          ".mp3": {"mp3"}, ".webm": {"webm"}}


def check_trailing(path, ext):
    """媒体文件结构之外是否有多余字节——polyglot（夹带代码）的共同特征"""
    try:
        d = open(path, "rb").read()
    except Exception:
        return None
    if ext == ".png":
        i = d.rfind(b"IEND")
        if i > 0 and i + 8 < len(d):
            return len(d) - (i + 8)
    elif ext in (".jpg", ".jpeg"):
        i = d.rfind(b"\xff\xd9")
        if i > 0 and i + 2 < len(d):
            return len(d) - (i + 2)
    elif ext in (".mp4", ".m4v", ".mov", ".m4a"):
        i = 0
        while i + 8 <= len(d):
            sz = struct.unpack(">I", d[i:i + 4])[0]
            if sz == 1:
                if i + 16 > len(d):
                    break
                sz = struct.unpack(">Q", d[i + 8:i + 16])[0]
            elif sz == 0:
                sz = len(d) - i
            if sz < 8 or i + sz > len(d):
                return len(d) - i
            i += sz
    return None


MP4_CONTAINER = {b"moov", b"trak", b"mdia", b"minf", b"stbl"}
HEVC_TAGS = {"hvc1", "hev1"}
AAC_OTI = {0x40, 0x66, 0x67, 0x68}   # MPEG-4 AAC 与 MPEG-2 AAC 各 profile


def mp4a_codec(entry):
    """mp4a 里装的不一定是 AAC，MP3 也用这个 fourcc。按 esds 的
    ES_Descriptor(0x03) → DecoderConfigDescriptor(0x04) 读 objectTypeIndication"""
    i = entry.find(b"esds")
    if i < 0:
        return "mp4a"
    k = i + 8                                   # 跳过 'esds' + version/flags

    def skip_len(k):
        while k < len(entry) and entry[k] & 0x80:
            k += 1                              # 变长 length 的续字节
        return k + 1

    try:
        if entry[k] != 0x03:
            return "mp4a"
        k = skip_len(k + 1) + 2                 # ES_ID
        flags = entry[k]
        k += 1
        if flags & 0x80:
            k += 2                              # dependsOn_ES_ID
        if flags & 0x40:
            k += 1 + entry[k]                   # URL
        if flags & 0x20:
            k += 2                              # OCR_ES_ID
        if entry[k] != 0x04:
            return "mp4a"
        oti = entry[skip_len(k + 1)]
    except IndexError:
        return "mp4a"
    return "aac" if oti in AAC_OTI else f"mp4a/0x{oti:02x}"


def mp4_tracks(path):
    """读 MP4 的轨道信息，返回 [{kind, codec, w, h, dur, frames, bytes, rate}]：
    dur 时长（秒，取 mdhd）、frames 样本数与 bytes 样本总字节（取 stsz，用来算帧率和码率）、
    rate 音频采样率。只 seek 读盒子头，不把整个视频读进内存——视频单文件可以到 150MB"""
    out = []

    def walk_boxes(f, start, end, trak=None):
        pos = start
        while pos + 8 <= end:
            f.seek(pos)
            hdr = f.read(16)
            if len(hdr) < 8:
                return
            sz, typ = struct.unpack(">I", hdr[:4])[0], hdr[4:8]
            head = 8
            if sz == 1 and len(hdr) >= 16:
                sz, head = struct.unpack(">Q", hdr[8:16])[0], 16
            elif sz == 0:
                sz = end - pos
            if sz < head or pos + sz > end:
                return
            body, body_end = pos + head, pos + sz
            if typ == b"trak":
                t = {"kind": None, "codec": None, "w": 0, "h": 0,
                     "dur": 0, "frames": 0, "bytes": 0, "rate": 0, "big": 0}
                walk_boxes(f, body, body_end, t)
                if t["codec"]:
                    out.append(t)
            elif typ in MP4_CONTAINER:
                walk_boxes(f, body, body_end, trak)
            elif trak is None:
                pass
            elif typ == b"mdhd":
                f.seek(body)
                b = f.read(32)
                if len(b) >= 20:
                    if b[0] == 1 and len(b) >= 32:        # version 1：时间字段是 64 位
                        ts, d = struct.unpack(">I", b[20:24])[0], struct.unpack(">Q", b[24:32])[0]
                    else:
                        ts, d = struct.unpack(">II", b[12:20])
                    if ts:
                        trak["dur"] = d / ts
            elif typ == b"hdlr" and trak["kind"] is None:
                # 只认 mdia 下第一个 hdlr。.mov 的 minf 里还有一个数据引用 hdlr（alis / url ），
                # 会把 vide 覆盖掉
                f.seek(body + 8)
                trak["kind"] = f.read(4).decode("latin-1")
            elif typ == b"stsd" and trak["codec"] is None:
                f.seek(body + 8)          # version/flags + entry_count
                entry = f.read(min(512, body_end - body - 8))
                if len(entry) >= 8:
                    codec = entry[4:8].decode("latin-1")
                    if trak["kind"] == "vide" and len(entry) >= 36:
                        # VisualSampleEntry: 6 reserved + 2 dref + 16 predefined 之后是宽高
                        trak["w"], trak["h"] = struct.unpack(">HH", entry[32:36])
                    elif trak["kind"] == "soun" and len(entry) >= 36:
                        # AudioSampleEntry 的采样率是 16.16 定点数，取整数部分。
                        # .mov 的 version 2 声音描述把采样率挪成了 double，不读，免得读出乱值
                        if struct.unpack(">H", entry[16:18])[0] in (0, 1):
                            trak["rate"] = struct.unpack(">H", entry[32:34])[0]
                    if codec == "mp4a":
                        codec = mp4a_codec(entry)
                    trak["codec"] = codec
            elif typ == b"stsz":
                f.seek(body + 4)          # version/flags
                b = f.read(8)
                if len(b) == 8:
                    size, n = struct.unpack(">II", b)
                    trak["frames"] = n
                    if size:
                        trak["bytes"] = size * n
                        trak["big"] = n if size > SILENT_FRAME_MAX else 0
                    else:
                        # 每个样本 4 字节，1 小时 30fps 也才 400KB 左右，直接读
                        data = f.read(min(n * 4, body_end - body - 12))
                        sizes = struct.unpack(f">{len(data) // 4}I", data[:len(data) // 4 * 4])
                        trak["bytes"] = sum(sizes)
                        trak["big"] = sum(1 for s in sizes if s > SILENT_FRAME_MAX)
            pos = body_end

    try:
        with open(path, "rb") as f:
            f.seek(0, 2)
            walk_boxes(f, 0, f.tell())
    except Exception:
        return []
    return out


def moov_first(path):
    """顶层的 moov（索引）是否在 mdat（数据）前面，即有没有做 faststart。
    moov 在后面时，播放器要把整个文件下完才拿得到索引，边下边播、拖进度条都不行。
    返回 True / False；两个盒子都没找到（文件损坏或不是 MP4）返回 None，不报"""
    try:
        with open(path, "rb") as f:
            f.seek(0, 2)
            end, pos = f.tell(), 0
            while pos + 8 <= end:
                f.seek(pos)
                hdr = f.read(16)
                sz, typ = struct.unpack(">I", hdr[:4])[0], hdr[4:8]
                if typ == b"moov":
                    return True
                if typ == b"mdat":
                    return False
                if sz == 1 and len(hdr) >= 16:
                    sz = struct.unpack(">Q", hdr[8:16])[0]
                elif sz == 0:
                    break
                if sz < 8:
                    break
                pos += sz
    except Exception:
        pass
    return None


METHOD_NAME = {0: "Store", 8: "Deflate", 9: "deflate64", 12: "bzip2", 14: "lzma", 93: "zstd"}


def check_extra_index(paths):
    """包里只能有包根这一个 index.html。子目录里再出现 index.html，就是一个包里塞了多个入口页面
    （另一个页面、旧版本、第三方 demo 一起打进来），平台按单入口交付，要拦。
    大小写不同的 Index.html 一样算；__MACOSX 下是 macOS 打包残留，另由夹带检查报，这里不算。"""
    extra = sorted(p for p in paths
                   if p.lower().endswith("/index.html") and not p.startswith("__MACOSX/"))
    if extra:
        HARD.append((f"子目录里还有 {len(extra)} 个 index.html", "、".join(extra[:4]),
                     "包里只能有包根这一个 index.html：子目录里的页面改成别的名字（如 page.html）"
                     "并同步改引用它的地方，用不到的直接删掉"))


def check_zip(path):
    """直接读 zip 的中央目录。文件名的原始编码只有在这里看得到——
    一旦解压到本地，名字已经被操作系统解码过，是 GBK 还是 UTF-8 就再也分不出来了。"""
    import zipfile
    try:
        with zipfile.ZipFile(path) as z:
            infos = z.infolist()
    except Exception as e:
        HARD.append(("压缩包读不开", f"{type(e).__name__}: {e}",
                     "包可能没传完或者已损坏，重新打包"))
        return

    names, bad_utf8, badname, methods = [], set(), set(), {}
    n_entry, n_enc = 0, 0
    for zi in infos:
        if zi.is_dir():
            continue
        n_entry += 1
        methods[zi.compress_type] = methods.get(zi.compress_type, 0) + 1
        # 通用标记位第 0 位是"已加密"：传统 ZipCrypto、WinZip AES（压缩方法记成 99）、PKWARE 强加密都会置这一位
        if zi.flag_bits & 0x1:
            n_enc += 1
        name = zi.filename
        if not (zi.flag_bits & 0x800):
            # 没置 UTF-8 标记位时 zipfile 是按 cp437 解的，回推原始字节再试 UTF-8
            raw = name.encode("cp437", errors="replace")
            try:
                name = raw.decode("utf-8")
            except UnicodeDecodeError:
                for seg in raw.decode("gbk", errors="replace").split("/"):
                    if any(ord(c) > 127 for c in seg):
                        bad_utf8.add(seg)
                continue
        names.append(name)
        # 按名字去重，不按文件数。一个中文的外层目录会让包里每个文件都命中，
        # 报"364 个文件名含中文"没法行动，报"1 个目录名要改"才能行动
        for seg in name.split("/"):
            if any(ord(c) > 127 for c in seg) or " " in seg:
                badname.add(seg)

    STATS["压缩包条目数"] = n_entry
    if n_enc:
        HARD.append(("压缩包加了密码", f"{n_enc} 个条目已加密",
                     "平台要先解压才能读页面和文案，加了密码的包解不开，会被直接拦截。"
                     "压缩时不要勾「加密」、不要设密码，重新打包"))
    if bad_utf8:
        HARD.append((f"{len(bad_utf8)} 个名字不是 UTF-8 编码", "、".join(sorted(bad_utf8)[:4]),
                     "平台解压不支持非 UTF-8 的文件名和文件夹名，整包会解压失败。"
                     "多半是用 Windows 自带的「压缩的文件夹」打的包（中文名存成了 GBK）；"
                     "把名字改成纯 ASCII 后重新压"))
    if badname:
        HARD.append((f"{len(badname)} 个名字含中文或空格", "、".join(sorted(badname)[:4]),
                     "改成小写字母、数字、连字符、下划线"))
    # WinZip AES 加密把压缩方法记成 99，上面已按加密报过，这里不再当成"不支持的压缩方法"重复报
    odd = {METHOD_NAME.get(k, k): v for k, v in methods.items()
           if k not in (0, 8) and not (k == 99 and n_enc)}
    if odd:
        HARD.append(("用了平台不支持的压缩方法", str(odd),
                     "只能用 Store 或 Deflate，别的方法平台解不开。用默认设置重新压"))
    if len(names) > 10000:
        HARD.append(("条目数超过平台上限", f"{len(names)} 个，上限 10000",
                     "合并碎文件，或把素材整合成更少的文件"))
    if bad_utf8:
        return  # 有名字读不出来，入口和路径就判不准了，先把编码改对
    if "index.html" not in names:
        # 套了壳目录时包里可能不止一个 index.html，指给作者的是最浅的那个（真正的入口），不是按字母排第一的
        nested = sorted((n for n in names if n.endswith("/index.html")), key=lambda n: (n.count("/"), n))
        if nested:
            HARD.append(("入口文件不在包根", f"当前在 {nested[0]}",
                         "进到 index.html 所在目录，压「当前目录下的内容」，不要压这个文件夹本身"))
        else:
            HARD.append(("包根没有 index.html", f"共 {n_entry} 个条目",
                         "入口必须是包根的 index.html"))
    else:
        check_extra_index(names)
    outside = [n for n in names if n.startswith("/") or "../" in n]
    if outside:
        HARD.append((f"{len(outside)} 个越界路径", "、".join(outside[:4]),
                     "打包时不要包含指向包外的路径"))


# 版本检查总共最多花这么多秒，超了就放弃，不拖慢自检
CHECK_BUDGET = 4


def _fetch_latest_version(deadline):
    """拉远端 latest.json，返回版本号整数；失败、超时、格式不对都返回 None。
    固定 URL 带时间戳参数破 CDN 缓存（200 默认缓存 3 天）。"""
    url = LATEST_URL + "?t=%d" % time.time()
    timeout = max(0.5, min(2.0, deadline - time.monotonic()))

    def get(u):
        req = urllib.request.Request(u, headers={"User-Agent": "aiapp-package-check"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read(64)

    try:
        raw = get(url)
    except urllib.error.URLError as e:
        if not isinstance(e.reason, ssl.SSLError):
            return None
        try:  # 作者机器缺根证书时退到 http 取，只用于比对，不下发这个地址
            raw = get("http" + url[len("https"):])
        except Exception:
            return None
    except Exception:
        return None
    try:
        txt = raw.decode("utf-8", "ignore").strip()
        try:
            obj = json.loads(txt)
            if isinstance(obj, dict):
                v = int(obj.get("version"))
            else:
                v = int(obj)
        except (ValueError, TypeError, json.JSONDecodeError):
            v = int(txt)  # 纯文本版本号
        return v if FIRST_RELEASE <= v <= 9999 else None
    except (ValueError, TypeError):
        return None


def latest_release():
    """拉一次 latest.json，返回 (最新版本号, 固定下载地址)；拉不到就返回 None。

    包里不带版本号，也不比对本机文件：作者每次跑都拿远端最新版本号提醒一下即可。
    任何网络或解析异常、总耗时超过 CHECK_BUDGET 秒都放弃，不能拖慢或打断自检。
    https 证书校验失败时退到 http 再取，给作者的下载地址始终是本地写死的 https。
    """
    deadline = time.monotonic() + CHECK_BUDGET
    try:
        v = _fetch_latest_version(deadline)
        return (v, RELEASE_URL) if v is not None else None
    except Exception:
        return None


def orient_evidence(files, rels):
    """采横竖屏的静态证据：命中的信号名、文件、原文片段。只采不判，谁都别拿它当结论。"""
    out = []
    seen = set()
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in ORIENT_SCAN:
            continue
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        for name, pat in ORIENT_SIG:
            if name in seen:
                continue
            m = pat.search(txt)
            if m:
                seen.add(name)
                out.append({"signal": name, "file": r, "snippet": m.group(0)[:60].replace("\n", " ")})
    return out


def tool_fingerprint():
    """本工具的指纹：用脚本自身内容的短 hash 标识，不依赖包里任何版本文件。"""
    try:
        with open(os.path.abspath(__file__), "rb") as f:
            return hashlib.md5(f.read()).hexdigest()[:12]
    except Exception:
        return ""


def peak_db(path, ffmpeg):
    """用 ffmpeg 解码第一条音轨测峰值音量（dB）。没装 ffmpeg、超时、解不出来都返回 None，交给静态判断"""
    import subprocess
    try:
        r = subprocess.run([ffmpeg, "-hide_banner", "-nostdin", "-i", path, "-vn", "-sn", "-dn",
                            "-af", "volumedetect", "-f", "null", "-"],
                           capture_output=True, timeout=FFMPEG_TIMEOUT)
    except Exception:
        return None
    m = re.search(rb"max_volume:\s*(-?(?:inf|[\d.]+))\s*dB", r.stderr)
    return float(m.group(1)) if m else None


def detect_audio(files, rels):
    """判是不是有声应用，返回 (1 有声 / 0 无声, 有声证据, 判成静音的媒体)。命中任一条就算有声：
    包里有不是静音的音频文件或视频音轨、代码里内联了 data:audio、代码自己合成声音（振荡器、TTS、Tone.js 等）。

    静音分两层判：AAC 音轨（mp4／m4a）先看每帧大小，所有帧都极小就是数字静音，不用解码；
    其余情况本机有 ffmpeg 就解码测峰值，低于 SILENT_DB 算无声（能抓带底噪的伪静音、iOS 解锁音频用的 silent.mp3）。
    两样都判不了的（没装 ffmpeg 时的 mp3／wav、webm 音轨）按有声算：宁可多标有声，不能把有声的标成无声。"""
    import shutil
    ffmpeg = shutil.which("ffmpeg")
    hits, silent = [], []

    def media(p, r, label, aac_tracks):
        if aac_tracks and all(t["big"] == 0 for t in aac_tracks):
            silent.append(f"{r}（AAC 帧全是静音帧）")
            return
        # 已经判定有声就不再逐个解码：音效多的包有几百个文件，结论不会再变
        db = peak_db(p, ffmpeg) if ffmpeg and not hits else None
        if db is not None and db < SILENT_DB:
            silent.append(f"{r}（峰值 {db:g}dB）")
        else:
            hits.append(f"{label} {r}" + (f"（峰值 {db:g}dB）" if db is not None else ""))

    for p, r in zip(files, rels):
        ext = os.path.splitext(r)[1].lower()
        if ext in {".mp4", ".m4v", ".mov", ".m4a"}:
            soun = [t for t in mp4_tracks(p) if t["kind"] == "soun" and t["frames"]]
            if soun:
                aac = soun if all(t["codec"] == "aac" for t in soun) else []
                media(p, r, "音频文件" if ext == ".m4a" else "视频带音轨", aac)
            elif ext == ".m4a":
                media(p, r, "音频文件", [])   # 读不出轨道的 m4a 交给 ffmpeg，测不了按有声算
        elif ext in AUDIO_FILE_EXT:
            media(p, r, "音频文件", [])
        elif ext in {".webm", ".ogv"}:
            try:
                with open(p, "rb") as f:
                    head = f.read(65536)
            except Exception:
                continue
            if any(s in head for s in AV_AUDIO_SIG):
                media(p, r, "视频带音轨", [])
        elif ext in {".html", ".htm", ".js", ".mjs", ".css", ".json"}:
            try:
                txt = open(p, encoding="utf-8", errors="ignore").read()
            except Exception:
                continue
            if DATA_AUDIO_PAT.search(txt):
                hits.append(f"内联音频 {r}")
            m = SYNTH_PAT.search(txt)
            if m:
                hits.append(f"代码合成声音 {r}（{m.group(0)[:30]}）")
    return (1 if hits else 0), hits, silent


def write_result(root, rels, total, orientation, evidence, audio=0,
                 external_network=None, custom_input=None, meta=None, assets=None, permission_hits=()):
    """把这次自检的结论（schema 3，向后兼容 schema 2）写到包根 RESULT_FILE，跟着包交付。

    写失败静默跳过、不影响退出码——自检工具不该因为写不进文件就判包有问题。
    包指纹排除本文件自身与 bjh_meta/ 平台配套素材目录，确保生成素材前后重跑 digest 一致。
    """
    prev = read_result_json(root) or {}
    # 包里不放版本号（2026-12-11 用户明确）：不写 tool.version、不读包内 VERSION。
    # 新旧只由远端 latest.json 决定；工具自身身份用 fingerprint 区分。
    tool_info = {"name": "aiapp-package-check", "fingerprint": tool_fingerprint()}

    resolved_meta = normalize_meta(meta if meta is not None else prev.get("meta"))
    if assets is None:
        resolved_assets, _ = scan_all_assets(root, prev.get("assets"))
    else:
        resolved_assets = assets

    data = {
        "schema": RESULT_SCHEMA,
        "checked_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "tool": tool_info,
        "result": "hard" if HARD else ("soft" if SOFT else "pass"),
        "hard": len(HARD),
        "soft": len(SOFT),
        "issues": [{"level": lv, "title": what} for lv, items in (("hard", HARD), ("soft", SOFT))
                   for what, _, _ in items],
        "package": {"files": len(rels), "bytes": total,
                    "digest": hashlib.md5("\n".join(sorted(rels)).encode("utf-8")).hexdigest()},
        "orientation": {"value": orientation,
                        "source": "declared" if orientation != "unknown" else "detected",
                        "evidence": evidence},
        "audio": audio,
        "permission_preflight": {
            "candidate_rights": sorted({right for hit in permission_hits for right in hit['rights']}),
            "findings": permission_hits,
        },
        # 平台上传门禁字段（schema 2 起）：每次扫描自动判，不靠助手回填；服务端只读 hit。
        # files 给命中文件相对路径，日志和作者排查用。
        "external_network": external_network if external_network is not None
                            else {"hit": False, "files": []},
        "custom_input": custom_input if custom_input is not None
                        else {"hit": False, "files": []},
        # 配套基础文案与素材索引（schema 3 起）：均为非阻塞补充项，供入库自动回传。
        "meta": resolved_meta,
        "assets": resolved_assets,
    }
    path = os.path.join(root, RESULT_FILE)
    # 重跑一次全量扫描不该把助手已经判好的横竖屏冲掉：没带 --orientation 时沿用上一次的结论
    if orientation == "unknown" and prev:
        try:
            old = prev.get("orientation") or {}
            if old.get("value") in ORIENTATIONS and old["value"] != "unknown":
                data["orientation"]["value"] = old["value"]
                data["orientation"]["source"] = old.get("source") or "declared"
                orientation = old["value"]
        except Exception:
            pass
    try:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write("\n")
    except Exception as e:
        print(f"（{RESULT_FILE} 写入失败，不影响检查结论：{type(e).__name__}）")
        return data
    ok_assets = [k for k, v in resolved_assets.items() if isinstance(v, dict) and v.get("status") == "ok"]
    print(f"\n已写 {RESULT_FILE}（schema {RESULT_SCHEMA}）：result={data['result']}，orientation={orientation}"
          + ("（助手判完用 --set-orientation 回填）" if orientation == "unknown" else "")
          + f"，audio={audio}（{'有声' if audio else '无声'}）"
          + f"，external_network={'命中' if data['external_network']['hit'] else '无'}"
          + f"，custom_input={'命中' if data['custom_input']['hit'] else '无'}"
          + f"，配套素材={len(ok_assets)}/{len(resolved_assets)} 项就绪")
    return data


def set_orientation(root, value):
    """只回填横竖屏，不重跑扫描。助手读完代码判出结论后用这个，省一遍全量扫描。"""
    path = os.path.join(root, RESULT_FILE)
    if not os.path.isfile(path):
        sys.exit(f"{RESULT_FILE} 还没生成，先跑一次：python3 check.py {root}")
    try:
        data = json.load(open(path, encoding="utf-8"))
    except Exception as e:
        sys.exit(f"{RESULT_FILE} 读不出来（{type(e).__name__}），删掉后重跑目录模式")
    data.setdefault("orientation", {})
    data["orientation"]["value"] = value
    data["orientation"]["source"] = "declared"
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"{RESULT_FILE} 的 orientation 已回填为 {value}")
    sys.exit(0)


def extract_zip(path):
    """把 zip 解到临时目录，让 zip 也能跑目录模式那套全量检查。

    结果文件要塞回包里当「这个包扫过了」的标识，只查结构撑不起这个标识——
    相对引用、文案抽取、安全项、视频规格都得解压才查得到。
    越界路径和加密在 check_zip 里已经按硬性问题拦下了，到这里的包解压是安全的。
    """
    import atexit, shutil, tempfile, zipfile
    d = tempfile.mkdtemp(prefix="aiapp-check-")
    atexit.register(shutil.rmtree, d, True)
    try:
        with zipfile.ZipFile(path) as z:
            z.extractall(d)
    except Exception as e:
        sys.exit(f"解压失败（{type(e).__name__}: {e}），先确认包没传完整或没损坏")
    return d


def write_into_zip(zip_path, data):
    """把结果文件覆盖写进 zip 的包根。

    zip 没法原地替换条目：追加同名条目会留两份，解压器取哪一个不一定。所以整包重写一遍，
    逐条流式复制、保留各自的压缩方法（视频这类条目本来是 stored，重压一遍纯浪费）。
    先写临时文件再 os.replace 原子替换，中途失败原包不动——作者手上往往只有这一份包，
    宁可没写进去也不能弄坏它。注意包重写后 zip 自身的 md5 会变（内容确实变了）。
    """
    import shutil, tempfile, zipfile
    payload = (json.dumps(data, ensure_ascii=False, indent=1) + "\n").encode("utf-8")
    tmp = ""
    try:
        with zipfile.ZipFile(zip_path) as src:
            keep = [zi for zi in src.infolist() if zi.filename != RESULT_FILE]
            fd, tmp = tempfile.mkstemp(dir=os.path.dirname(zip_path) or ".", suffix=".zip")
            os.close(fd)
            with zipfile.ZipFile(tmp, "w") as dst:
                for zi in keep:
                    if zi.is_dir():
                        dst.writestr(zi, b"")
                        continue
                    with src.open(zi) as fin, dst.open(zi, "w") as fout:
                        shutil.copyfileobj(fin, fout, 1 << 20)
                dst.writestr(RESULT_FILE, payload)
        shutil.copystat(zip_path, tmp)
        os.replace(tmp, zip_path)
    except Exception as e:
        if tmp and os.path.isfile(tmp):
            os.remove(tmp)
        print(f"（{RESULT_FILE} 没能写进压缩包，不影响检查结论：{type(e).__name__}: {e}）")
        return
    print(f"已把 {RESULT_FILE} 覆盖写进压缩包: {zip_path}")


def set_orientation_zip(zip_path, value):
    """只回填横竖屏到 zip 里的结果文件，不重跑扫描、不解压整包。"""
    import zipfile
    try:
        with zipfile.ZipFile(zip_path) as z:
            data = json.loads(z.read(RESULT_FILE).decode("utf-8"))
    except KeyError:
        sys.exit(f"压缩包里还没有 {RESULT_FILE}，先跑一次：python3 check.py {zip_path}")
    except Exception as e:
        sys.exit(f"{RESULT_FILE} 读不出来（{type(e).__name__}），重跑一次 python3 check.py {zip_path}")
    data.setdefault("orientation", {})
    data["orientation"]["value"] = value
    data["orientation"]["source"] = "declared"
    write_into_zip(zip_path, data)
    sys.exit(0)


def report(zip_mode=False):
    """打印统计与问题清单并按严重程度退出。zip_mode 下结构检查就卡住了，全量检查没跑。"""
    print("统计: " + "，".join(f"{k} {v}" for k, v in STATS.items()))
    for title, items in (("必须改", HARD), ("建议改", SOFT)):
        if items:
            print(f"\n{title}（{len(items)} 项）")
            for i, (what, detail, how) in enumerate(items, 1):
                print(f"  {i}. {what}：{detail}")
                print(f"     → {how}")
    if zip_mode:
        print(f"\n压缩包的结构就不合规，全量检查没跑、{RESULT_FILE} 也没写进包里。"
              "按上面改完重新打包，再跑一次。")
    elif not HARD:
        if SOFT:
            print("\n静态检查未发现硬性问题；请处理建议项，安全区等视觉／交互项仍须真机确认后交付。")
        else:
            print("\n静态检查通过；安全区、端胶囊避让、背景铺满及其他视觉／交互项仍须真机确认后交付。")
    sys.exit(1 if HARD else (2 if SOFT else 0))


PERMISSION_API = re.compile(r'\b(localStorage|sessionStorage|getCurrentPosition|watchPosition|clearWatch|'
                            r'getUserMedia|webkitGetUserMedia|enumerateDevices|getDisplayMedia|selectAudioOutput|'
                            r'cookieStore|cookie|persist|requestStorageAccessFor|requestStorageAccess|'
                            r'indexedDB|caches|getDirectory)\b')
# getDirectory 也可能是业务方法。仅明确来自 navigator.storage 的调用自动归入权限 4。
OPFS_PREFIX = re.compile(
    r'''\bnavigator\s*(?:(?:\?\.|\.)\s*storage|(?:\?\.\s*)?\[\s*['"]storage['"]\s*\])'''
    r'''\s*(?:(?:\?\.|\.)\s*|(?:\?\.\s*)?\[\s*['"])$''')
# typeof 检查对象或方法本身不申请权限；typeof fn() 仍会执行调用。
JS_MEMBER = r'''(?:\s*(?:\?\.|\.)\s*[\w$]+|\s*(?:\?\.\s*)?\[\s*['"][\w$]+['"]\s*\])'''
TYPEOF_PREFIX = re.compile(
    r'''\btypeof\s+(?:[\w$]+''' + JS_MEMBER + r'''*\s*(?:(?:\?\.|\.)\s*|(?:\?\.\s*)?\[\s*['"]))?$''')
CALL_AFTER_MEMBER = re.compile(r'''(?:['"]\s*\])?''' + JS_MEMBER + r'''*\s*(?:\?\.\s*)?\(''')
MEDIA_TRACK = r'(?:video|audio)\s*:\s*(?:true|false|\{[^{}]*\})'
MEDIA_LITERAL = re.compile(r'''['"\]]*\s*(?:\?\.\s*)?\(\s*\{\s*(''' + MEDIA_TRACK +
                           r'(?:\s*,\s*' + MEDIA_TRACK + r')*)\s*,?\s*\}\s*\)')


def scan_permissions(src, path, line, findings):
    """从指定文件和起始行的脚本中识别权限相关 API，并将结果追加到 findings。"""
    previous = 0
    for match in PERMISSION_API.finditer(src):
        line += src.count('\n', previous, match.start())
        previous = match.start()
        api = match.group()
        prefix = src[max(0, previous - 120):previous]
        rights = []
        probe = TYPEOF_PREFIX.search(prefix)
        operation = CALL_AFTER_MEMBER.match(src, match.end()) if probe else None
        if probe and not operation:
            kind = 'probe'
        elif api in ('localStorage', 'sessionStorage', 'indexedDB', 'caches') or (
                api == 'getDirectory' and OPFS_PREFIX.search(prefix)):
            kind, rights = 'storage', [4]
        elif api in ('getCurrentPosition', 'watchPosition', 'clearWatch'):
            kind, rights = 'location', [3]
        elif api == 'getUserMedia' and not re.search(r'''\bnavigator\s*(?:\??\.|\[\s*['"])$''', prefix):
            constraints = MEDIA_LITERAL.match(src, match.end())
            kind = 'media' if constraints else 'review_media_constraints'
            if constraints:
                for track, value in re.findall(r'(video|audio)\s*:\s*(true|false|\{[^{}]*\})', constraints[1]):
                    if value != 'false':
                        rights.append(1 if track == 'video' else 2)
        elif api == 'getDirectory':
            kind = 'review_storage'
        else:
            kind = 'unsupported_candidate'
        findings.append(dict(api=api, file=path, line=line, kind=kind, rights=sorted(set(rights))))


class PageCheck(HTMLParser):
    """检查媒体标签和内联脚本，避免把 HTML 正文里的 API 示例当成调用。"""

    def __init__(self, path, autoplay, wrong_player, webgpu, permission_hits):
        super().__init__()
        self.webgpu = webgpu
        self.permission_hits = permission_hits
        self.in_js = False
        self.path = path
        self.autoplay = autoplay
        self.wrong_player = wrong_player

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name.startswith('on') and value:
                self.check_js(value)
        if tag not in ('audio', 'video', 'script'):
            return
        # HTML 中重复属性以第一次出现的值为准。
        attributes = dict(reversed(attrs))
        if tag == 'script':
            mime = (attributes.get('type') or '').split(';')[0].strip().lower()
            self.in_js = 'src' not in attributes and (
                mime in ('', 'module') or mime.endswith(('javascript', 'ecmascript')))
            return
        location = f'{self.path}:{self.getpos()[0]} <{tag}>'
        if 'autoplay' in attributes:
            self.autoplay.append(location)
        if tag == 'video' and (attributes.get('t7-video-player-type') or '').lower() != 'h5':
            self.wrong_player.append(location)

    def handle_endtag(self, tag):
        if tag == 'script':
            self.in_js = False

    def handle_data(self, data):
        if self.in_js:
            self.check_js(data)

    def check_js(self, src):
        """检查当前 HTML 位置的 JavaScript 片段，并记录 WebGPU 调用命中项。"""
        hit = webgpu_call(src, self.path, self.getpos()[0])
        scan_permissions(src, self.path, self.getpos()[0], self.permission_hits)
        if hit:
            self.webgpu.append(hit)


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    target = os.path.abspath(sys.argv[1])
    args = sys.argv[2:]
    orientation = "unknown"
    for flag in ("--orientation", "--set-orientation"):
        if flag in args:
            try:
                orientation = args[args.index(flag) + 1].lower()
            except IndexError:
                sys.exit(f"{flag} 后面要带值：{'|'.join(ORIENTATIONS)}")
            if orientation not in ORIENTATIONS:
                sys.exit(f"{flag} 只能是 {'|'.join(ORIENTATIONS)}，给的是 {orientation}")
    is_zip = os.path.isfile(target) and target.lower().endswith(".zip")
    if "--set-orientation" in args:
        if is_zip:
            set_orientation_zip(target, orientation)
        if not os.path.isdir(target):
            sys.exit(f"--set-orientation 只能用在代码包目录或 zip 上: {target}")
        set_orientation(target, orientation)
    release = latest_release()
    if release:
        print(f"自检工具最新版本 v{release[0]}，如非最新请下载后重新检查：\n  {release[1]}\n")
    zip_target = ""
    if is_zip:
        print(f"检查压缩包: {target}")
        check_zip(target)
        if HARD:
            # 结构就不合规（读不开、加密、名字编码、入口不在包根）：解压跑全量没意义，
            # 也不该往一个还要重新打包的坏包里写结果
            report(zip_mode=True)
        zip_target, target = target, extract_zip(target)
    if not os.path.isdir(target):
        sys.exit(f"既不是目录也不是 zip: {target}")
    root = target

    files = walk(root)
    if not files:
        sys.exit("目录是空的")
    rels = [rel(p, root) for p in files]
    total = sum(os.path.getsize(p) for p in files)
    STATS["文件数"] = len(files)
    STATS["总体积"] = f"{total/1048576:.1f}MB"

    # 1 入口
    if "index.html" not in rels:
        others = [r for r in rels if r.lower().endswith((".html", ".htm"))]
        # 套了壳目录时包里可能不止一个 index.html，指给作者的是最浅的那个（真正的入口）
        nested = sorted((r for r in others if r.endswith("index.html")), key=lambda r: (r.count("/"), r))
        if nested:
            HARD.append(("入口文件不在包根", f"当前在 {nested[0]}",
                         f"把 {os.path.dirname(nested[0])}/ 这一层作为交付目录，外层壳目录不要带"))
        elif others:
            HARD.append(("入口文件不叫 index.html", f"包里的 html: {others[:3]}",
                         "把入口文件重命名为 index.html，并放在交付目录第一层"))
        else:
            HARD.append(("包里没有 html 入口", "一个 .html 都没找到",
                         "确认交付的是构建产物（含 index.html），不是源码工程"))
    else:
        check_extra_index(rels)

    # 2 中文名／空格。按名字去重，不按文件数——一个中文目录会让它下面每个文件都命中
    badname = {seg for r in rels for seg in r.split("/")
               if any(ord(c) > 127 for c in seg) or " " in seg}
    if badname:
        STATS["含中文或空格的名字"] = len(badname)
        HARD.append((f"{len(badname)} 个名字含中文或空格", "、".join(sorted(badname)[:4]),
                     "改成小写字母、数字、连字符、下划线"))

    # 3 越界路径
    bad = [r for r in rels if r.startswith("/") or "../" in r]
    bad += [rel(p, root) for p in files if os.path.islink(p)]
    if bad:
        HARD.append((f"{len(bad)} 个越界路径或符号链接", "、".join(bad[:4]),
                     "打包时不要包含指向包外的路径和软链"))

    # 4a 素材以 base64 内联进 html／js／css。实测一个包的 index.html 有 44MB，其中 43MB 是
    # 内联的图片、音频、3D 模型：整个应用只剩 1 个请求，必须全部下完、解析完才出首帧，
    # 真机首屏 20 秒。多见于 Vite 单文件打包插件或调大了 assetsInlineLimit。
    # 只统计 base64 的 data URI；svg 常用 utf8 编码内联小图标，不算
    inline, inline_mime, inline_hash, inline_max = {}, {}, {}, 0
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in INLINE_SCAN:
            continue
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        for m in DATA_URI.finditer(txt):
            mime, n = m.group(1).lower(), m.end(2) - m.start(2)
            inline[r] = inline.get(r, 0) + n
            inline_max = max(inline_max, n)
            c, s = inline_mime.get(mime, (0, 0))
            inline_mime[mime] = (c + 1, s + n)
            if n >= DUP_MIN:
                h = hashlib.md5(txt[m.start(2):m.end(2)].encode()).hexdigest()
                inline_hash.setdefault(h, []).append((f"{r} 内联的 {mime}", n * 3 // 4))
    inline_total = sum(inline.values())
    if inline_total:
        STATS["内联素材"] = f"{inline_total/1048576:.1f}MB"

    # 4 体积
    if total > 1024 ** 3:
        HARD.append(("包体超过 1GB", f"当前 {total/1024**3:.2f}GB",
                     "降视频码率、长视频切段按需加载、去掉重复素材"))
    # 单文件上限：视频 150MB（推荐 100MB 内），其余资源（js、wasm、图片、音频、数据等）10MB。
    # 按文件逐个报，作者要拿着文件名去改。超限的 html／js 如果一半以上是内联素材，
    # 病因是内联而不是代码太大，归到 4a 那条报，免得作者去拆 js
    big_video, mid_video, big_other, big_inline = [], [], [], []
    for p, r in zip(files, rels):
        sz = os.path.getsize(p)
        if os.path.splitext(r)[1].lower() in VIDEO_EXT:
            if sz > VIDEO_MAX:
                big_video.append(f"{r}（{sz/1048576:.1f}MB）")
            elif sz > VIDEO_SOFT:
                mid_video.append(f"{r}（{sz/1048576:.1f}MB）")
        elif sz > FILE_MAX:
            if inline.get(r, 0) > sz / 2:
                big_inline.append(r)
            else:
                big_other.append(f"{r}（{sz/1048576:.1f}MB）")
    if big_video:
        HARD.append((f"{len(big_video)} 个视频超过 150MB", "、".join(big_video[:4]),
                     "把长视频切成多段按需加载：150MB 按 10Mbps 约 2 分钟、按 6Mbps 约 3 分 20 秒；"
                     "不要靠降分辨率压体积"))
    if mid_video:
        SOFT.append((f"{len(mid_video)} 个视频超过 100MB", "、".join(mid_video[:4]),
                     "上限 150MB，推荐控制在 100MB 内，有利于播放流畅：100MB 按 10Mbps 约 1 分 20 秒、"
                     "按 6Mbps 约 2 分 10 秒；更长的切段，或适当降码率（不低于 2Mbps），不要降分辨率"))
    if big_other:
        HARD.append((f"{len(big_other)} 个资源文件超过 10MB", "、".join(big_other[:4]),
                     "压缩图片音频；大的 js／wasm／数据拆成多个文件；音频改用更低码率"))

    inline_detail = "；".join(f"{k} {c} 个 {s/1048576:.1f}MB"
                              for k, (c, s) in sorted(inline_mime.items(), key=lambda x: -x[1][1])[:4])
    inline_fix = ("把素材拆成独立文件：Vite 恢复 build.assetsInlineLimit 默认值（4096），"
                  "去掉 vite-plugin-singlefile 之类的单文件打包插件，base 设为 './'；"
                  "3D 模型、BGM、后续关卡图片改成用到时再加载")
    if inline_total > INLINE_HARD or big_inline:
        where = "、".join(f"{r}（{n/1048576:.1f}MB）" for r, n in
                         sorted(inline.items(), key=lambda x: -x[1])[:3])
        extra = f"，其中 {'、'.join(big_inline[:3])} 因此超过 10MB 单文件上限" if big_inline else ""
        HARD.append((f"素材以 base64 内联进代码，共 {inline_total/1048576:.1f}MB{extra}",
                     f"{where}；{inline_detail}",
                     "内联后整个应用只有一个请求，必须全部下完才能出首屏，体积还会多 1/3。" + inline_fix))
    elif inline_max > INLINE_SOFT:
        SOFT.append((f"素材以 base64 内联进代码，共 {inline_total/1048576:.1f}MB", inline_detail,
                     "超过 100KB 的素材不要内联，小图标内联没问题。" + inline_fix))

    # 4b 重复素材：内容完全相同的文件／内联素材。先按大小分组，大小相同的才算 hash，
    # 不用把每个视频都读一遍
    by_size = {}
    for p, r in zip(files, rels):
        sz = os.path.getsize(p)
        if sz >= DUP_MIN and os.path.splitext(r)[1].lower() not in CODE_EXT:
            by_size.setdefault(sz, []).append((p, r))
    groups = dict(inline_hash)
    for sz, items in by_size.items():
        if len(items) < 2:
            continue
        for p, r in items:
            h = hashlib.md5()
            with open(p, "rb") as f:
                for chunk in iter(lambda: f.read(1 << 20), b""):
                    h.update(chunk)
            groups.setdefault("f" + h.hexdigest(), []).append((r, sz))
    dups = sorted((g for g in groups.values() if len(g) > 1), key=lambda g: -g[0][1] * (len(g) - 1))
    saved = sum(g[0][1] * (len(g) - 1) for g in dups)
    if dups:
        SOFT.append((f"{len(dups)} 组重复素材，去重可省 {saved/1048576:.1f}MB",
                     "；".join(f"{g[0][0]} 等 {len(g)} 份（每份 {g[0][1]/1048576:.1f}MB）" for g in dups[:3]),
                     "同一素材只保留一份文件，所有地方引用同一路径；内联的拆成独立文件后用 import 引用会自动去重"))

    # 4c 首屏同步资源：index.html 加上它直接引用的脚本、样式、预加载。
    # 只是下限估算——js 运行时再加载的图片音频不在内，最终以真机实测为准。
    # 下载耗时按 10Mbps（典型 4G）估算
    fs_size, html = 0, ""
    if "index.html" in rels:
        ip = files[rels.index("index.html")]
        fs_size = os.path.getsize(ip)
        try:
            html = open(ip, encoding="utf-8", errors="ignore").read()
        except Exception:
            html = ""
        refs = set(re.findall(r"""(?is)<script\b[^>]*\bsrc\s*=\s*['"]([^'"#?]+)""", html))
        for tag in re.findall(r"(?is)<link\b[^>]*>", html):
            if re.search(r"""(?i)\brel\s*=\s*['"]?(stylesheet|modulepreload|preload)""", tag):
                m = re.search(r"""(?i)\bhref\s*=\s*['"]([^'"#?]+)""", tag)
                if m:
                    refs.add(m.group(1))
        for ref in refs:
            tgt = os.path.normpath(ref).replace(os.sep, "/")
            if tgt in rels:
                fs_size += os.path.getsize(files[rels.index(tgt)])
        STATS["首屏同步资源"] = f"{fs_size/1048576:.1f}MB"
    if fs_size > FIRST_SCREEN_SOFT:
        SOFT.append((f"首屏同步资源 {fs_size/1048576:.1f}MB",
                     f"index.html 及其直接引用的脚本／样式，4G 下仅下载约 {fs_size * 8 / 10e6:.0f} 秒",
                     "首屏要求 2 秒内、最长 5 秒，同步资源建议不超过 2MB：拆分代码（动态 import）、"
                     "素材不内联、非首屏资源用到时再加载。估算不含运行时加载的素材，交付前要真机实测"))

    # 4d viewport（interaction-rules.md I3）。只认 index.html 里静态写的：
    # 靠 JS 运行时插入的端上第一次布局时还没生效，照常报
    if "index.html" in rels:
        tags = VIEWPORT_TAG.findall(html)
        if not tags:
            HARD.append(("index.html 没有 viewport", "head 里找不到 <meta name=\"viewport\">",
                         "按原样加一行：" + VIEWPORT_LINE))
        else:
            bad = []
            for tag in tags:
                m = VIEWPORT_CONTENT.search(tag)
                got = {}
                for part in re.split(r"[,;]", m.group(2) if m else ""):
                    if "=" in part:
                        k, v = (s.strip().lower() for s in part.split("=", 1))
                        got[k] = v
                for k, v in VIEWPORT_NEED:
                    have = got.get(k)
                    ok = have == v
                    if not ok and have and v == "1":
                        try:
                            ok = float(have) == 1
                        except ValueError:
                            ok = False
                    if not ok and have and k == "user-scalable":
                        ok = have in {"no", "0"}
                    if not ok:
                        bad.append(f"{k}={v}" if have is None else f"{k} 当前是 {have}，应为 {v}")
            if bad or len(tags) > 1:
                extra = f"，写了 {len(tags)} 个 viewport（只能留一个）" if len(tags) > 1 else ""
                HARD.append((f"viewport 缺 {len(bad)} 项或取值不对{extra}", "、".join(bad[:6]),
                             "使用理想视口且不支持缩放，按原样写：" + VIEWPORT_LINE))

    # 4e 系统禁区与安全区（interaction-rules.md I4）。
    # 系统状态栏／homebar 高度及端胶囊占位随机型与端配置变化；静态正则不能验证布局坐标。
    # 缺少 CSS inset 只报待复核线索：引擎／JS 可以实现等效布局，避免直接误判违规。
    inset_where, edge_zero = {"top": [], "bottom": []}, []
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in {".html", ".htm", ".css", ".js", ".mjs"}:
            continue
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        for edge, pat in SYSTEM_INSET_PAT.items():
            for m in pat.finditer(txt):
                inset_where[edge].append(f"{r}:{txt.count(chr(10), 0, m.start()) + 1}")
        for m in EDGE_ZERO_PAT.finditer(txt):
            edge_zero.append(f"{r}:{txt.count(chr(10), 0, m.start()) + 1}")
    missing_inset = [label for edge, label in (("top", "顶部"), ("bottom", "底部")) if not inset_where[edge]]
    found_inset = [label for edge, label in (("top", "顶部"), ("bottom", "底部")) if inset_where[edge]]
    STATS["系统 inset CSS 线索"] = "、".join(found_inset) if found_inset else "未发现"
    STATS["安全区视觉"] = "待真机复核（竖屏主／次区及标注间距；横屏单一安全区及右上胶囊缺口；背景铺满）"
    if missing_inset:
        detail = ("全包未发现" + "／".join(missing_inset) + "系统 inset 的 env()/constant() 写法"
                  + (f"；贴边线索：{'、'.join(list(dict.fromkeys(edge_zero))[:3])}" if edge_zero else ""))
        SOFT.append(("系统禁区避让待确认（缺 CSS inset 线索）", detail,
                     "核对 JS／引擎或实际生效的 CSS：有效信息与交互须避开当前方向的实际系统禁区。"
                     "竖屏按主／次区及 17pt／12pt／27pt 标注核对；横屏按单一安全区核对侧边系统禁区和右上胶囊缺口，"
                     "不套用竖屏间距。env(safe-area-inset-*) 返回 0 时需核实实际占位。"
                     "背景自适应铺满；缺 CSS 线索不直接等于违规，须真机确认，见交互规范 I4"))

    # 5 相对引用是否都能解析（含大小写）
    lower = {r.lower(): r for r in rels}
    # 捕获到字符串字面量后面紧跟 + 的，说明是拼接出来的动态路径（如
    # audio.src = 'bgm/bgm-' + bpm + '.mp3'），静态查不了，必须跳过，
    # 否则会把正常写法报成"引用的文件不存在"
    REF = re.compile(r"""(?:src|href|poster|data-src)\s*=\s*['"]([^'"#?]+)['"](\s*\+)?""")
    HAS_EXT = re.compile(r"\.[A-Za-z0-9]{1,5}$")
    missing, casebad = [], []
    user_select_none = {name: [] for name in USER_SELECT_NONE_PAT}
    autoplay, wrong_player, webgpu, no_referrer = [], [], [], []
    permission_hits = []
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in {".html", ".htm", ".css", ".js", ".mjs", ".json"}:
            continue
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        for m in NO_REFERRER_PAT.finditer(txt):
            no_referrer.append(f"{r}:{txt.count(chr(10), 0, m.start()) + 1}")
        for name, pattern in USER_SELECT_NONE_PAT.items():
            if pattern.search(txt):
                user_select_none[name].append(r)
        if r.lower().endswith(('.html', '.htm')):
            parser = PageCheck(r, autoplay, wrong_player, webgpu, permission_hits)
            parser.feed(txt)
            parser.close()
        for m, concat in REF.findall(txt):
            if concat:
                continue
            if m.startswith(("http://", "https://", "//", "data:", "#", "mailto:")):
                continue
            if not HAS_EXT.search(m):
                continue
            tgt = os.path.normpath(os.path.join(os.path.dirname(r), m)).replace(os.sep, "/")
            if tgt in rels:
                continue
            if tgt.lower() in lower:
                casebad.append(f"{r} 引用 {m}（实际是 {lower[tgt.lower()]}）")
            else:
                missing.append(f"{r} 引用 {m}")
    if autoplay:
        HARD.append((f"{len(autoplay)} 个媒体标签带 autoplay", "；".join(autoplay[:4]),
                     '删除 autoplay 属性，写成 autoplay="false" 仍会开启'))
    if wrong_player:
        HARD.append((f"{len(wrong_player)} 个视频未启用同层播放器", "；".join(wrong_player[:4]),
                     '在对应的 <video> 上设置 t7-video-player-type="h5"'))
    if casebad:
        HARD.append((f"{len(casebad)} 处引用大小写不一致", "；".join(casebad[:3]),
                     "线上区分大小写，本地不区分。把引用改成和实际文件名完全一致"))
    if missing:
        HARD.append((f"{len(missing)} 处引用的文件不存在", "；".join(missing[:3]),
                     "补上这些文件，或删掉无效引用"))
    if no_referrer:
        HARD.append((f"{len(no_referrer)} 处资源使用 no-referrer", "；".join(no_referrer[:4]),
                     "删除 referrerpolicy=\"no-referrer\"、referrerPolicy: \"no-referrer\" 或同等配置"))
    missing_user_select = [name for name, paths in user_select_none.items() if not paths]
    if missing_user_select:
        HARD.append(("页面文案未禁止长按选中", "缺少 " + "、".join(missing_user_select),
                     "在全局页面样式中同时加入 -webkit-user-select: none; user-select: none;，"
                     "不要对页面文案写 user-select: text"))

    # 6 文案可抽取性
    texts, cjk = 0, 0
    STR = re.compile(r"""['"]([^'"\\\n]{2,})['"]""")
    TAG = re.compile(r"<[^>]+>")
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in TEXT_SCAN:
            continue
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        cand = TAG.sub(" ", txt) + " " + " ".join(STR.findall(txt))
        for seg in re.split(r"[\s\u3000]+", cand):
            n = sum(1 for ch in seg if "\u4e00" <= ch <= "\u9fff")
            if n:
                texts += 1
                cjk += n
    STATS["抽到的文案片段"] = texts
    STATS["抽到的中文字符"] = cjk
    if cjk < 10:
        SOFT.append(("抽不到页面文案", f"中文字符仅 {cjk} 个",
                     "把界面文案、剧情文本以字符串形式放在 js/json 里；字幕单独提供 srt/vtt；"
                     "不要把文案做成图片或运行时从接口拉取"))

    # 7 夹带的非网页内容
    aux, aux_set = [], set()
    for r in rels:
        segs = r.split("/")
        base = segs[-1]
        if any(s in AUX_DIR for s in segs[:-1]) or AUX_PAT.search(base) \
                or os.path.splitext(base)[1].lower() in AUX_EXT:
            aux.append(r)
            aux_set.add(r)
    if aux:
        exe = [a for a in aux if a.lower().endswith(".exe")]
        if exe:
            HARD.append((f"包里有可执行文件", "、".join(exe[:3]),
                         "删掉。可执行文件不会被运行，放到公开地址下还会被安全扫描拦"))
        rest = [a for a in aux if a not in exe]
        if rest:
            SOFT.append((f"{len(rest)} 个非网页文件", "、".join(rest[:5]),
                         "删掉调试脚本、说明文档、模板表、自检页、封面图标目录和打包残留，"
                         "只留 index.html 和它真正需要的资源"))

    # 8 外呼 / 动态执行 / 原生调用 / 敏感信息
    risks = {}
    ext_files = []   # 结果文件 external_network.files 的依据
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in CODE_EXT:
            continue
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        for pat, label in RISK_PAT:
            if pat.search(txt):
                risks.setdefault(label, []).append(r)
        if CDN_PAT.search(txt):
            risks.setdefault("运行时加载公共 CDN 资源", []).append(r)
        if external_addr(txt):
            # 结果文件的 external_network.hit 用这一口径（比 NET_PAT 宽：标签引用、WebSocket、CSS url() 等）
            risks.setdefault("请求了外部绝对地址", []).append(r)
            ext_files.append(r)
    for label, where in risks.items():
        SOFT.append((label, "、".join(where[:3]),
                     "应用要做成完全离线自包含；这几类是安全扫描的重点项，命中高危会被拒"))

    # E15 检查包内独立脚本，HTML 已由 PageCheck 扫描。W9 保留原有格式查询判定。
    ifp, shimmed = [], False
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in {".html", ".htm", ".js", ".mjs"}:
            continue
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        if r.lower().endswith((".js", ".mjs")):
            scan_permissions(txt, r, 1, permission_hits)
            hit = webgpu_call(txt, r)
            if hit:
                webgpu.append(hit)
        if r == "index.html" and IFP_SHIM.search(txt):
            # 兜底只有放在入口页才能早于引擎脚本生效；放在别处的不认，照常报
            shimmed = True
            continue
        if IFP_PAT.search(txt):
            ifp.append(r)
    if webgpu:
        HARD.append(("禁止启用 WebGPU（E15）", "、".join(webgpu[:3]),
                     "移除 WebGPU 初始化和自动优先分支，使用 WebGL2、WebGL 或 Canvas 2D。"
                     "引擎请选用仅含 WebGL 的构建；先尝试 WebGPU 再回退仍有崩溃风险。"))
    if ifp and not shimmed:
        SOFT.append(("WebGL 引擎会查询格式能力（getInternalformatParameter）", "、".join(ifp[:3]),
                     "百度 App 内核不支持部分查询，会高频报错并叠加 GPU 内存不足，旧机型可能卡死 App。"
                     "引擎侧对这类调用做能力探测与降级，并压低渲染分辨率、减少离屏缓冲和纹理；"
                     "改不了引擎时在 index.html <head> 最前面加兜底脚本（见端能力说明 §5.10）。"
                     "改完在百度 App 真机多次打开确认不卡死；引擎已做探测降级的可以忽略"))

    # 8b 声音必须使用 Web Audio（interaction-rules.md I9）。端内的声音控制只对 AudioContext 生效
    html_audio, switches, laya_on = [], [], []
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in {".html", ".htm", ".js", ".mjs"}:
            continue
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        if HTML_AUDIO_PAT.search(txt):
            html_audio.append(r)
        for pat, name in AUDIO_SWITCH_PAT:
            if pat.search(txt):
                switches.append(f"{r}（{name}）")
        if LAYA_MUSIC_PAT.search(txt) and not LAYA_OFF_PAT.search(txt):
            laya_on.append(r)
    audio_fix = ("改用 AudioContext 播放：fetch 包内音频 → decodeAudioData → BufferSource 接 GainNode；"
                 "用引擎的关掉 HTML Audio 开关（Laya SoundManager.useAudioMusic=false、Howler 去掉 html5、"
                 "Phaser 去掉 disableWebAudio、PixiJS 去掉 useLegacy、Cocos 用 Web Audio 加载模式），见交互规范 I9")
    if html_audio:
        HARD.append((f"{len(html_audio)} 个文件用 HTML Audio 播放声音", "、".join(html_audio[:3]), audio_fix))
    if switches:
        HARD.append((f"{len(switches)} 处打开了引擎的 HTML Audio 开关", "、".join(switches[:3]), audio_fix))
    if laya_on:
        HARD.append(("LayaAir 背景音乐默认走 HTML Audio", "、".join(laya_on[:3]),
                     "播放前设 Laya.SoundManager.useAudioMusic = false。" + audio_fix))

    # 8c 声音随页面显隐（interaction-rules.md I9）。端内切后台时 WebView 不一定会停声音，
    # 有背景音乐的必须自己监听 visibilitychange。全包任一处写了就认（引擎自带的也在 bundle 里）
    audio_files, loop_files, has_vis = [], [], False
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in {".html", ".htm", ".js", ".mjs"}:
            continue
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        if VIS_PAT.search(txt):
            has_vis = True
            break
        if AUDIO_PAT.search(txt):
            audio_files.append(r)
            # 压缩 bundle 平均行长极大，分不清是作者的循环播放还是引擎死代码，只算疑似
            if LOOP_PAT.search(txt) and len(txt) / (txt.count("\n") + 1) <= 500:
                loop_files.append(r)
    vis_fix = ("监听 visibilitychange，隐藏时暂停、展现时恢复："
               "document.addEventListener('visibilitychange', () => document.hidden ? "
               "bgm.pause() : bgm.play().catch(() => {}))；Web Audio 用 audioCtx.suspend()／resume()")
    if not has_vis and loop_files:
        HARD.append((f"{len(loop_files)} 个文件有背景声音，但页面隐藏时不会暂停",
                     "、".join(loop_files[:3]), vis_fix))
    elif not has_vis and audio_files:
        SOFT.append(("用到了音频，没有处理页面隐藏", "、".join(audio_files[:3]),
                     "有背景音乐／持续音效的必须按上面补；只有点击音效的可以忽略。" + vis_fix))

    # 9 后缀与真实格式不符
    mism = []
    for p, r in zip(files, rels):
        ext = os.path.splitext(r)[1].lower()
        if ext not in EXPECT:
            continue
        got = sniff(p)
        if got and got not in EXPECT[ext]:
            mism.append(f"{r}（后缀 {ext}，实际是 {got}）")
    if mism:
        SOFT.append((f"{len(mism)} 个文件后缀与真实格式不符", "、".join(mism[:3]),
                     "用对后缀，或把文件转成后缀对应的真实格式"))

    # 9b 素材格式。《基础要求》只承诺 png/jpg/jpeg、mp4、mp3/wav 能转存，
    # 其他媒体格式按后缀归并报一条；svg、字体不是转存对象，不报
    odd_media = {}
    for r in rels:
        ext = os.path.splitext(r)[1].lower()
        if ext in MEDIA_OTHER:
            odd_media.setdefault(ext, []).append(r)
    if odd_media:
        SOFT.append((f"{sum(len(v) for v in odd_media.values())} 个素材不是推荐格式",
                     "；".join(f"{k} {len(v)} 个，如 {v[0]}" for k, v in sorted(odd_media.items())),
                     "图片转成 png/jpg，视频转成 mp4，音频转成 mp3/wav；其他格式不保证能转存，"
                     "webm/ogg 在 iOS 上也放不了"))

    # 9c 视频规格（《视频导出规格说明》）。清晰度按短边定义，横竖屏同一套规则：
    # 1080P 即短边 1080，横屏 1920x1080、竖屏 1080x1920。
    # 必须改：超过 1080P、短边低于 720（规格写明"不得再低"）、超过 60fps、码率超过 12Mbps。
    # 建议改：短边 720–1080、不是 16:9／9:16、超过 30fps、码率低于 2Mbps（文字会糊）、非 HEVC、
    # 音频不是 AAC 128kbps（192kbps 亦可）48kHz、没做 faststart（规格里是可选项）
    over_1080, under_720, under_1080, not_hevc, not_aac, hev1 = [], [], [], [], [], []
    fps_over60, fps_over30, br_high, br_low, audio_off, not_fast = [], [], [], [], [], []
    ratio_off = []
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in {".mp4", ".m4v", ".mov"}:
            continue
        if moov_first(p) is False:
            not_fast.append(r)
        for t in mp4_tracks(p):
            dur = t["dur"]
            if t["kind"] == "vide":
                w, h, codec = t["w"], t["h"], t["codec"]
                short = min(w, h)
                if short > 1080 or max(w, h) > 1920:
                    over_1080.append(f"{r}（{w}x{h}）")
                elif 0 < short < 720:
                    under_720.append(f"{r}（{w}x{h}）")
                elif 720 <= short < 1080:
                    under_1080.append(f"{r}（{w}x{h}）")
                # 16:9 是 1.778。留 ±0.03 的余量：编码器按 16 对齐会出 1920x1088（1.765）这类尺寸
                if short and not 1.74 <= max(w, h) / short <= 1.81:
                    ratio_off.append(f"{r}（{w}x{h}）")
                if codec not in HEVC_TAGS:
                    not_hevc.append(f"{r}（{codec}）")
                elif codec == "hev1":
                    hev1.append(r)
                if dur <= 0 or not t["frames"]:
                    continue  # 分片 MP4 等拿不到时长／样本数，帧率码率算不出来，不报
                # 留 0.5 的余量：29.97、59.94 这类 NTSC 帧率是正常的
                fps = t["frames"] / dur
                if fps > 60.5:
                    fps_over60.append(f"{r}（{fps:.0f}fps）")
                elif fps > 30.5:
                    fps_over30.append(f"{r}（{fps:.0f}fps）")
                mbps = t["bytes"] * 8 / dur / 1e6
                if mbps > 12:
                    br_high.append(f"{r}（{mbps:.1f}Mbps）")
                elif 0 < mbps < 2:
                    br_low.append(f"{r}（{mbps:.1f}Mbps，{dur:.0f}s）")
            elif t["kind"] == "soun":
                if t["codec"] != "aac":
                    not_aac.append(f"{r}（{t['codec']}）")
                    continue
                kbps = t["bytes"] * 8 / dur / 1000 if dur > 0 else 0
                # 128k 和 192k 都合规，各允许 ±20% 浮动：编码器按设定值编，实际平均值会有出入
                if (t["rate"] and t["rate"] != 48000) or (kbps and not 100 <= kbps <= 230):
                    audio_off.append(f"{r}（{t['rate'] / 1000:g}kHz，{kbps:.0f}kbps）")
    if over_1080:
        HARD.append((f"{len(over_1080)} 个视频超过 1080P", "、".join(over_1080[:4]),
                     "压到短边 1080：横屏 " + VIDEO_CMD.replace("-i in.mp4 ", "-i in.mp4 -vf scale=1920:-2 ")
                     + "；竖屏把 scale 改成 1080:-2"))
    if under_720:
        HARD.append((f"{len(under_720)} 个视频短边低于 720", "、".join(under_720[:4]),
                     "存量素材最低短边 720，不得再低；用原始素材按短边 1080 重新导出（横屏 1920x1080、竖屏 1080x1920），"
                     "不要把低清视频直接放大"))
    if fps_over60:
        HARD.append((f"{len(fps_over60)} 个视频帧率超过 60fps", "、".join(fps_over60[:4]),
                     "统一 30fps，高速运动／快速操作演示最多 60fps：重新编码时加 -r 30"))
    if br_high:
        HARD.append((f"{len(br_high)} 个视频码率超过 12Mbps", "、".join(br_high[:4]),
                     "按推荐 6–10Mbps 动态码率重新导出：" + VIDEO_CMD))
    if not_fast:
        SOFT.append((f"{len(not_fast)} 个视频没做 faststart", "、".join(not_fast[:4]),
                     "建议启用：索引在文件末尾时要整段下完才能播、拖不了进度条。不用重新编码，画质无损："
                     "ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4（放在导出流程最后一步）"))
    if under_1080:
        SOFT.append((f"{len(under_1080)} 个视频短边不到 1080", "、".join(under_1080[:4]),
                     "存量素材短边 720 以上可以保留；新产出的统一短边 1080，不要因为要压体积而降分辨率，降码率即可"))
    if ratio_off:
        SOFT.append((f"{len(ratio_off)} 个视频不是 16:9／9:16", "、".join(ratio_off[:4]),
                     "横屏统一 1920x1080，竖屏统一 1080x1920；画面比例是交互设计需要的可以保留"))
    if fps_over30:
        SOFT.append((f"{len(fps_over30)} 个视频帧率超过 30fps", "、".join(fps_over30[:4]),
                     "统一 30fps；只有高速运动／快速操作演示才单独申请 60fps，否则重新编码时加 -r 30"))
    if br_low:
        SOFT.append((f"{len(br_low)} 个视频码率低于 2Mbps", "、".join(br_low[:4]),
                     "可能压得过狠，PPT、板书、代码、字幕等文字会糊。逐个看一下文字清晰度，"
                     "不清楚就按 6–10Mbps 重新导出；100MB 按 10Mbps 约 1 分 20 秒、按 6Mbps 约 2 分 10 秒，"
                     "更长的切段，不要靠压码率"))
    if not_hevc:
        SOFT.append((f"{len(not_hevc)} 个视频不是 HEVC(H.265) 编码", "、".join(not_hevc[:4]),
                     "优先转成 HEVC，同等画质体积更小：" + VIDEO_CMD))
    if hev1:
        SOFT.append((f"{len(hev1)} 个 HEVC 视频用了 hev1 标签", "、".join(hev1[:4]),
                     "iOS 只认 hvc1 标签，hev1 会放不出来。重新封装："
                     "ffmpeg -i in.mp4 -c copy -tag:v hvc1 -movflags +faststart out.mp4"))
    if not_aac:
        SOFT.append((f"{len(not_aac)} 个视频的音轨不是 AAC 编码", "、".join(not_aac[:4]),
                     "音轨转成 AAC：ffmpeg -i in.mp4 -c:v copy -c:a aac -b:a 128k -ar 48000 -movflags +faststart out.mp4"))
    if audio_off:
        SOFT.append((f"{len(audio_off)} 个视频的音轨不是 128kbps（或 192kbps）／48kHz", "、".join(audio_off[:4]),
                     "音频统一 AAC 128kbps、48kHz：ffmpeg -i in.mp4 -c:v copy -c:a aac -b:a 128k -ar 48000 "
                     "-movflags +faststart out.mp4"))

    # 9d 字幕必须是 UTF-8。GBK 的字幕端上显示乱码，文案也抽不出来
    bad_sub = []
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in {".srt", ".vtt"}:
            continue
        try:
            open(p, "rb").read().decode("utf-8")
        except UnicodeDecodeError:
            bad_sub.append(r)
        except Exception:
            pass
    if bad_sub:
        HARD.append((f"{len(bad_sub)} 个字幕文件不是 UTF-8 编码", "、".join(bad_sub[:4]),
                     "另存为 UTF-8：iconv -f GBK -t UTF-8 in.srt > out.srt，或在编辑器里选 UTF-8 编码保存"))

    # 10 媒体文件结构外有多余字节
    poly = []
    for p, r in zip(files, rels):
        ext = os.path.splitext(r)[1].lower()
        if ext not in EXPECT:
            continue
        extra = check_trailing(p, ext)
        if extra and extra > 0:
            poly.append(f"{r}（多出 {extra} 字节）")
    if poly:
        HARD.append((f"{len(poly)} 个媒体文件结构之外有多余数据", "、".join(poly[:3]),
                     "会被判定为疑似夹带代码而拒收。检查打包流程，用正常导出工具重新生成"))

    # 11 自定义输入入口
    ugc, ugc_soft = {}, {}
    for p, r in zip(files, rels):
        if os.path.splitext(r)[1].lower() not in CODE_EXT:
            continue
        # 辅助文件（剧情树、审阅台、交付说明等）不在入口链路里，用户碰不到；
        # 它们带输入框不算应用的自定义输入（实测这条会把 20 个包误杀）
        if r in aux_set:
            continue
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except Exception:
            continue
        hit = {label for pat, label in UGC_PAT if pat.search(txt)}
        for tag in INPUT_TAG.findall(txt):
            m = INPUT_TYPE.search(tag)
            t = m.group(1).lower() if m else ""
            if t in INPUT_TEXT_TYPES:
                hit.add(f"<input type={t or 'text'}>")
        if not hit:
            continue
        # 压缩过的 bundle 里分不清是作者写的输入框还是引擎自带的死代码：实测 9 个包
        # 都命中同一个 Emscripten 运行时 dora-player-runtime.js（平均行长 16 万）。
        # 用平均行长判，不用最长行——正常页面也会有一行很长的内联数据
        bucket = ugc_soft if len(txt) / (txt.count("\n") + 1) > 500 else ugc
        for label in hit:
            bucket.setdefault(label, []).append(r)
    # 脚本动态创建的无论在哪都只能算疑似
    if "脚本动态创建输入框" in ugc:
        ugc_soft.setdefault("脚本动态创建输入框", []).extend(ugc.pop("脚本动态创建输入框"))
    if ugc:
        HARD.append((f"{len(ugc)} 类自定义输入入口",
                     "；".join(f"{k} 在 {v[0]}" for k, v in sorted(ugc.items())[:3]),
                     "应用里不能让用户填内容——用户运行时输入的文字不在送审抽取范围内。"
                     "要个性化就改成从预置选项里点选，选项文案写死在包里"))
    if ugc_soft:
        SOFT.append((f"{len(ugc_soft)} 类疑似自定义输入入口",
                     "；".join(f"{k} 在 {v[0]}" for k, v in sorted(ugc_soft.items())[:3]),
                     "确认页面上有没有真让用户填内容的地方。命中位置是压缩过的引擎／打包产物，"
                     "这类文件常自带输入相关的死代码，用户碰不到就没问题"))

    # 12 配套素材（bjh_meta/）软校验：不计入应用本体体积/指纹，不合格仅软提醒、不阻塞上传
    prev_res = read_result_json(root) or {}
    meta_assets, asset_warnings = scan_all_assets(root, prev_res.get("assets"))
    for w_item in asset_warnings:
        SOFT.append(w_item)
    ok_cnt = sum(1 for v in meta_assets.values() if v.get("status") == "ok")
    if ok_cnt or asset_warnings:
        STATS["配套素材"] = f"{ok_cnt}/{len(meta_assets)} 项就绪"

    # 输出
    print(f"检查{'压缩包解出来的内容' if zip_target else '目录'}: {root}")
    audio, audio_hits, audio_silent = detect_audio(files, rels)
    STATS["有声"] = f"是（{'；'.join(audio_hits[:3])}）" if audio else "否"
    if audio_silent:
        STATS["判为静音的媒体"] = "；".join(audio_silent[:3]) + (f" 等 {len(audio_silent)} 个" if len(audio_silent) > 3 else "")
    external_network = {"hit": bool(ext_files), "files": sorted(set(ext_files))}
    custom_input = {"hit": bool(ugc), "files": sorted({x for v in ugc.values() for x in v})}
    data = write_result(root, rels, total, orientation, orient_evidence(files, rels), audio,
                        external_network, custom_input, assets=meta_assets, permission_hits=permission_hits)
    if permission_hits:
        print(f"权限 API 预检：{len(permission_hits)} 处候选；见 {RESULT_FILE} 的 permission_preflight，"
              "交付前须复核实际调用、权限声明及无权限降级。")
    if zip_target:
        write_into_zip(zip_target, data)
    report()


if __name__ == "__main__":
    main()
