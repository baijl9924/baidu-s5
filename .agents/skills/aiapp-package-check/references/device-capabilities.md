# 端能力：不可用能力扫描清单

应用运行在**百家号 App / 百度 App 内的 WebView** 里，以离线 zip 部署后按普通 H5 打开。
它不是小程序，也不接入端能力：页面拿不到宿主 bridge，不能联网，很多浏览器能力在端内
被收紧或行为不一致。命中下面的「必须改」项，平台扫描或真机运行会失败。

规则冲突时按这个顺序服从：**端内运行环境硬性限制 > 百家号《基础要求》 > 通用 Web 习惯**。

- **必须改**：端内不可用，或违反离线自包含 / 安全红线，不改上不了线
- **建议改**：端内受限或行为不稳定，能用但要按本文的条件来写
- 标「待定」的条目以最终容器能力为准；容器开放对应能力后，这里会改成「改用容器能力」

## 1. 怎么扫

把 §6 的两段模式分别存成 `deny-error.txt`、`deny-warn.txt`，在代码包根目录执行：

```bash
# 必须改
grep -rnoE -f deny-error.txt --include='*.html' --include='*.htm' \
  --include='*.js' --include='*.mjs' --include='*.css' <代码包目录>
# 建议改
grep -rnoE -f deny-warn.txt --include='*.html' --include='*.htm' \
  --include='*.js' --include='*.mjs' --include='*.css' <代码包目录>
# 任意自定义 scheme（§6 只列了常见的，这条兜底）
grep -rnoE "['\"\`][a-zA-Z][a-zA-Z0-9+.-]*://" --include='*.html' --include='*.js' \
  --include='*.mjs' <代码包目录> | grep -vE "https?://"
```

`-o` 只打印命中片段，压缩过的 `.min.js` 不会刷屏；要看上下文就去掉 `-o`。

命中后**逐条人工确认**，原因有两个：

- 静态匹配看不出条件分支会不会执行，也识别不出字符串拼接出来的调用。
  命中一律要处理或说明，不能因为"这段跑不到"就留着——审核同样是静态扫的
- 打进包里的第三方库（游戏引擎、polyfill）常带 `fetch`、`Worker`、`localStorage` 的
  兜底分支。确认是**库内部带能力检测的分支**、业务没有调用时，可以保留，但要在交付说明里写明是哪个库

**按规则归并计数，不要按片段。** 一处用法常以多个变体命中同一条规则——最典型的是全屏的
兼容链 `requestFullscreen` / `webkitRequestFullScreen` / `mozRequestFullScreen` /
`msRequestFullscreen`，`-o` 会打出四个片段，但它是**一个**问题。统计和汇报时按规则合并，
否则一个全屏调用会被报成四五项，作者会误判严重程度。

## 2. 必须改

| # | 类别 | 典型写法 | 替代写法 |
| --- | --- | --- | --- |
| E1 | 网络请求 | `fetch`、`XMLHttpRequest`、`WebSocket`、`EventSource`、`sendBeacon`、`RTCPeerConnection`、`WebTransport` | 资源和数据全部打进包。**`fetch('./data/x.json')` 这种读包内相对路径的是正常的**，命中后看地址：指向包外才算违规。外部实时数据没有替代，删掉该功能，也不要做轮询 |
| E2 | 外部资源 | `src` / `href` / `poster` 指向 `http(s)://` 或 `//`；CSS `url(https://…)`、`@import` 外链；`import('https://…')` | 下载后放进包，改成相对路径（`./assets/x.png`）。字体服务、公共 CDN 同理 |
| E4 | 剪贴板 | `navigator.clipboard.*`、`execCommand('copy' / 'cut' / 'paste')` | 删除复制功能；页面文案禁止长按选中，不提供可选中文本 |
| E5 | 传感器 | `Accelerometer`、`Gyroscope`、`Magnetometer` 等 Sensor 构造器；`DeviceMotionEvent`、`DeviceOrientationEvent`、`devicemotion` / `deviceorientation` 事件 | 改用触摸 / Pointer 手势（见 §5.4）。摇一摇、重力感应类玩法改成按钮或拖拽 |
| E6 | 硬件与系统能力 | `navigator.bluetooth / usb / hid / serial / nfc / xr`、`NDEFReader`、MIDI、`PaymentRequest`、通知与推送、后台同步、PWA 安装、指针 / 键盘锁定 | 删掉。移动端 WebView 本身也不支持这些 |
| E7 | 设备信息与凭据 | `navigator.getBattery / connection / credentials / locks`、`enumerateDevices`、`storage.persist` | 删掉。不要用这些信息做设备判断或指纹 |
| E8 | 后台线程 | `new Worker`、`SharedWorker`、`serviceWorker.register`、`importScripts`、各类 `Worklet` | 逻辑放主线程；重计算切片执行（见 §5.5） |
| E9 | 新窗口与站外跳转 | `window.open`、`target="_blank"`、`<meta http-equiv="refresh">`、`location.href = 'https://…'`、`location.assign / replace` 外链 | 单页内切换视图（见 §5.1）。不要跳任何站外地址 |
| E10 | 嵌入 | `<iframe>`、`<object>`、`<embed>`、`<frame>` | 无论同源还是跨域，一律禁止；内容直接写进页面 |
| E11 | 表单外提交 | `<form action="…">` | 去掉 `action`，监听 `submit` 并 `preventDefault()`，在页面内处理 |
| E12 | 宿主 bridge 与 scheme | 百度 App 端能力（`baiduboxapp`、`BoxJSBridge`、`Bdbox.`）；`webkit.messageHandlers`、`WebViewJavascriptBridge`、`callNative`；`baiduboxapp://`、`weixin://`、`intent://` 等唤端 scheme | 删掉。页面是普通 H5，拿不到端能力；唤端、分享、登录都由平台处理，不要自己调 |
| E13 | 引擎依赖 Gamepad API | Emscripten / SDL2 导出的游戏（Dora SSR、原子创游等）：glue 代码里有 `emscripten_sample_gamepad_data`、`gamepadconnected` 回调、`navigator.getGamepads`，入口页没有 Gamepad 兜底 | 端内 WebView 没有 `navigator.getGamepads`，SDL 初始化手柄失败后引擎 `main()` 直接退出，页面停在加载态、进度条满、不报错。入口页 `<head>` 最前面加兜底脚本（见 §5.9）|
| E14 | 自定义输入入口 | `<input type="file">` 选文件、`prompt()` 输入弹窗，以及文本输入框、`<textarea>`、`contenteditable` | 一律删掉，改成从预置选项里点选。判定、例外和改法以 [security-redlines.md](security-redlines.md) §8 为准，`check.py` 会报 |
| E15 | 启用 WebGPU | 请求 GPU 适配器、获取 WebGPU 上下文、引擎启用 WebGPU 后端（含自动优先、离屏和计算） | 部分 Android 内核可能发生原生崩溃。移除 WebGPU 初始化，改用 WebGL2、WebGL 或 Canvas 2D；见 §5.11 |

他平台小程序 API（`wx.`、`swan.`、`tt.` 等）、`eval` / `new Function` 也属于必须改，
判定和改法见 [security-redlines.md](security-redlines.md)，这里不重复。

## 3. 建议改

| # | 类别 | 典型写法 | 为什么 | 替代写法 |
| --- | --- | --- | --- | --- |
| W1 | 本地存储 / 定位 | Web Storage、IndexedDB、Cache Storage、OPFS 需 4，定位需 3 | 禁用时用内存或手动选择 | 见 `permission-preflight.md`；Cookie 和 `navigator.storage.persist()` 始终禁用 |
| W2 | 系统弹窗（待定） | `alert`、`confirm` | 端内可能被拦截或样式不可控 | 页内 Modal（见 §5.2）。`prompt` 是输入弹窗，按 E14 处理 |
| W3 | 摄像头 / 麦克风 / 录屏 | `getUserMedia`、`getDisplayMedia` | 需要端内授权，用户可能拒绝；录屏在移动端基本不可用 | 非核心功能建议删掉。保留时：由按钮触发、先说明用途、处理拒绝、结束时停掉所有 track；`getDisplayMedia` 直接删 |
| W4 | 全屏 / 画中画 | `requestFullscreen`、`webkitEnterFullscreen`、`requestPictureInPicture` | 全屏由容器管理；视频必须内联播放（《基础要求》） | 用 CSS 铺满视口做视觉全屏（见 §5.7）；视频加 `playsinline` |
| W5 | 返回劫持 | `history.pushState / replaceState`、`popstate`、`beforeunload` | 会干扰端返回／退出流程，用户退不出应用 | 视图切换不写 history；不监听 `beforeunload` 挽留用户 |
| W6 | 关闭窗口 | `window.close()` | 端内无效或行为不确定 | 删掉，退出交给端提供的关闭／返回入口 |
| W7 | 文件下载 | `<a download>`、`a.download = …` | 端内 WebView 普遍不处理下载 | 删掉；要让用户保存图片，展示图片并提示长按保存 |
| W8 | 不稳定的 Web API | `navigator.vibrate / share / wakeLock / getGamepads` | iOS 与部分 Android 内核不支持 | 删掉，或做能力检测后只作为增强，不支持时功能照常可用。`getGamepads` 出现在游戏引擎里时按 E13 处理 |
| W9 | WebGL 引擎查询格式能力 | Emscripten / WebGL2 引擎 glue 代码里的 `getInternalformatParameter`（对应 `glGetInternalformativ`） | 百度 App 内核不支持部分 internalformat / target，每次调用都报 `INVALID_ENUM`；高频报错叠加 GPU 光栅内存不足，旧机型会卡死 App（弹「没有响应」） | 引擎侧做能力探测与降级，并压缩渲染内存；改不了引擎时先加入口页兜底（待定），见 §5.10。`check.py` 会报 |

## 4. 允许保留

```
标准 DOM / CSS / Canvas 2D / WebGL（纹理用包内资源）
<video playsinline> / Web Audio（AudioContext；声音必须走 Web Audio，见 interaction-rules.md I9；媒体文件在包内）
touch / pointer / click 事件（手势交互）
fetch / XMLHttpRequest 读包内相对路径的资源
WebAssembly（.wasm 打进包内或内嵌在 js 里；从 CDN 拉 .wasm 按 E2 处理）
WebGL2 / Web Crypto
requestAnimationFrame / setTimeout / setInterval（传函数，不传字符串）
```

WebGL / WebGL2 本身可以用，但引擎包要另按 W9 / §5.10 处理格式查询与渲染内存，否则百度 App 内旧机型可能卡死。

## 5. 替代写法

示例只用 ES2017 和老内核能跑的 CSS，可以直接放进经典 `<script src>`。

### 5.1 站外跳转 / 新窗口 → 单页切换视图

```html
<section class="view" id="view-home">…</section>
<section class="view" id="view-result" hidden>…</section>
```

```js
function showView(id) {
  document.querySelectorAll('.view').forEach(function (el) {
    el.hidden = el.id !== id;
  });
}
document.getElementById('btn-next').addEventListener('click', function () {
  showView('view-result');
});
```

### 5.2 alert / confirm → 页内 Modal

```js
function showModal(text, onOk) {
  var mask = document.createElement('div');
  mask.className = 'modal-mask';
  mask.innerHTML = '<div class="modal"><p></p><button type="button">确定</button></div>';
  mask.querySelector('p').textContent = text; // 用 textContent，不拼 HTML
  mask.querySelector('button').addEventListener('click', function () {
    document.body.removeChild(mask);
    if (onOk) onOk();
  });
  document.body.appendChild(mask);
}
```

`prompt` 不能照此改成「Modal 里放输入框」——那仍是自定义输入（E14），要改成预置选项点选。

### 5.3 剪贴板

页面文案禁止长按选中，因此不要提供依赖长按复制的交互，也不要单独放开文本选中。复制按钮和剪贴板 API 同样不要使用：

```css
body { -webkit-user-select: none; user-select: none; }
```

```html
<p>邀请码：ABC123</p>
<p>页面文案不可长按选中</p>
```

注意属性名是 `-webkit-user-select`（一个短横线）。写成 `--webkit-user-select` 是自定义变量，不会生效。

### 5.4 传感器 → 触摸 / Pointer 手势

```js
var startX = 0;
stage.addEventListener('touchstart', function (e) {
  startX = e.touches[0].clientX;
}, { passive: true });
stage.addEventListener('touchend', function (e) {
  var dx = e.changedTouches[0].clientX - startX;
  if (Math.abs(dx) > 40) onSwipe(dx > 0 ? 'right' : 'left');
});
```

上下滑动留给页面滚动，手势优先用水平方向或点击。

### 5.5 Worker → 主线程切片

```js
function runInChunks(items, handle, done) {
  var i = 0;
  (function step() {
    var end = Math.min(i + 200, items.length);
    for (; i < end; i++) handle(items[i]);
    if (i < items.length) setTimeout(step, 0); else done();
  })();
}
```

### 5.6 本地存储 → 内存优先，存储可失败

`localStorage`、`sessionStorage`、`indexedDB`、`caches` 和 `navigator.storage.getDirectory()` 均需权限 4。未开启时只用内存。开启后仍要处理同步异常、IndexedDB 请求失败和异步调用拒绝，存档失败不能阻塞游戏。

示例中的 `enabledRights` 是调用方传入的已开启权限数组，未取得可信配置时初始化为 `[]`。

```js
var state = { level: 1 }; // 运行时以内存为准
function saveProgress() {
  if (!enabledRights.includes(4)) return;
  try { const store = window.localStorage; if (typeof store?.setItem === 'function') store.setItem('progress', JSON.stringify({ level: state.level })); } catch (e) {}
}
function loadProgress() {
  if (!enabledRights.includes(4)) return;
  try {
    const store = window.localStorage;
    var raw = typeof store?.getItem === 'function' && store.getItem('progress');
    if (raw) state.level = JSON.parse(raw).level || 1;
  } catch (e) { /* 读不到按首次进入处理 */ }
}
```

### 5.7 全屏 → CSS 视觉全屏

```css
html, body { height: 100%; margin: 0; overflow: hidden; }
.stage { position: fixed; top: 0; right: 0; bottom: 0; left: 0; }
```

不要用 `inset`，老内核不支持。上面的 `.stage` 可以用作全屏背景层，背景图自适应铺满整屏；
有效信息与交互另放安全区层，避开实际系统禁区和右上端胶囊。
竖屏主／次安全区与标注间距、横屏单一安全区与右上缺口见 [interaction-rules.md](interaction-rules.md) I4，
不能把主体内容和触控热区也直接按上面的 `top: 0; bottom: 0` 贴边。

### 5.8 外部数据 → 随包数据

小型配置 / 题库放进包内，两种写法都可以：

```js
// a. 包内 JSON，相对路径读取（线上正常；本地双击打开 file:// 时会失败）
fetch('./data/questions.json').then(function (r) { return r.json(); }).then(start);
// b. 写成 js，经典 script 引入，本地和线上都能跑，文案也更容易被抽取
//    data/questions.js:  window.QUESTIONS = [ … ];
```

### 5.9 Emscripten / SDL2 游戏引擎 → 补 Gamepad 兜底

SDL2 初始化时会带上手柄子系统。端内 WebView 没有 `navigator.getGamepads`，
`emscripten_sample_gamepad_data()` 等调用返回 -1，`SDL_Init` 失败，引擎 `main()` 返回 1，
WebGL 上下文和主循环都不会创建。表现是启动页停在「即将开始…」之类的加载态，进度条已满，
控制台没有报错；同一个包在 Chrome 里正常。

把下面的脚本放在**加载引擎的那个页面**（通常就是包根的 `index.html`）的 `<head>` 最前面，
必须早于引擎的 loader / runtime 脚本（Dora SSR 导出包里是 `offline-loader.js`、
`dora-player-runtime.js`、`html-loader.js` 一类）：

```html
<script>
// 部分 WebView 未实现 Gamepad API，SDL2 初始化手柄失败会导致引擎退出。
// 提供返回空数组的 getGamepads，语义为「当前没有手柄连接」。
if (typeof navigator.getGamepads !== "function") {
  try {
    Object.defineProperty(Navigator.prototype, "getGamepads", {
      configurable: true, writable: true, value: function () { return []; }
    });
  } catch (e) {
    navigator.getGamepads = function () { return []; };
  }
}
</script>
```

- 只在原生 API 不存在时生效，支持 Gamepad 的浏览器行为不变
- **必须返回 `[]`，不能返回 `null`**：Emscripten 按返回值真假判断成功，返回 `null` 仍会失败
- 脚本放晚了等于没放：引擎脚本一执行就会初始化 SDL。检查时看 `<head>` 里它是不是第一个 `<script>`

怎么判断包要不要加：

```bash
# 1. 是不是 Emscripten / SDL 引擎，并且用到了手柄
grep -rlE "emscripten_sample_gamepad_data|gamepadconnected|getGamepads" \
  --include='*.html' --include='*.js' <代码包目录>
# 2. 入口页有没有兜底（有命中再人工确认它在引擎脚本之前）
grep -nE "typeof[[:space:]]+navigator\.getGamepads" <代码包目录>/index.html
```

第 1 步有命中、第 2 步没有，就报 E13。wasm 二进制是以 base64 内嵌在 js 里的，引擎符号
不一定能 grep 到；`index.html` 里能看到 Emscripten `Module` 引导或 `Module.wasmBinary`
的，按"用到了手柄"处理，直接要求加兜底，脚本本身没有副作用。

两条建议一起告诉作者（不阻断交付）：

- 引擎初始化失败时把错误显示在启动页上，不要一直停在加载态。Dora SSR 可调用
  `doraSetState('faulted', 原因)`
- 能改引擎时，Web 构建的 `SDL_Init` 去掉 `SDL_INIT_JOYSTICK` / `SDL_INIT_GAMECONTROLLER`，
  或把手柄初始化失败降级为警告，从源头解决

另外，这类包在手机上直接打开本地 HTML（`file://`、文件管理器的 `content://`）可能因为
存储权限、非安全上下文（`crypto.subtle` 不可用）而加载失败。这是本地验证方式的问题，
不代表端内会失败，要在真机端内或 http(s) 环境里验证。

### 5.10 WebGL 引擎在百度 App 内卡死 → 能力探测降级 + 压缩渲染内存

表现：页面能渲染、甚至能玩几秒，10–15 秒后弹「百度没有响应」或直接白屏；同一个包在
Chrome、UC、夸克里正常。原因有两层，叠加后把主线程顶到卡死阈值边缘：

- 引擎调 `getInternalformatParameter` 查询的 internalformat / target，百度 App 内核
  （UA 含 `T7/`）不支持，返回 `INVALID_ENUM`，十几秒内报错几百次
- 端内 WebView 的 GPU 光栅内存比桌面紧，渲染缓冲大时持续 OOM

**时好时坏不等于修好了**：冷启动、内存充足时能过，热启动或内存紧张时就卡死，旧系统
（如 Android 13）更容易复现。判断有没有问题看下面的验收信号，不看单次能不能打开。

**引擎侧改法（优先，从源头解决）**

- GL 能力探测与降级：调 `getInternalformatParameter` 前先判断 target 是 `RENDERBUFFER`、
  internalformat 是可渲染的 sized format；结果按 (format, pname) 缓存，只查一次，不要每帧重查；
  查不到就按默认值走（例如 samples 当作不支持，不开 MSAA）
- 压缩渲染内存：减少 render surface / 离屏 FBO 和纹理数量；渲染分辨率不要按满
  `devicePixelRatio` 走（参考值：DPR 上限 2，或画布短边不超过 1080）；降低 FBO 规格
  （关 MSAA、深度 / 模板按需创建、颜色缓冲用 RGBA8 不用浮点格式）

**入口页兜底（待定，需在百度 App 真机验证后再定为推荐做法）**

改不了引擎时，把下面的脚本放在 `index.html` 的 `<head>` 最前面（和 §5.9 的 Gamepad
兜底放在一起，都必须早于引擎脚本）：

```html
<script>
// 百度 App 内核不支持部分 getInternalformatParameter 查询，每次调用都报 INVALID_ENUM。
// 不支持的查询直接返回 null（与原生出错时的返回值一致），不再调原生实现；
// 合法查询只调一次并缓存。
(function () {
  var C = window.WebGL2RenderingContext;
  if (!C || typeof C.prototype.getInternalformatParameter !== "function") return;
  var raw = C.prototype.getInternalformatParameter;
  // ES 3.0 可渲染的 sized format；浮点格式要 EXT_color_buffer_float，端内不保证，不放行
  var OK = [0x8229, 0x822B, 0x8051, 0x8D62, 0x8056, 0x8057, 0x8058, 0x8059, 0x906F, 0x8C43,
    0x8231, 0x8232, 0x8233, 0x8234, 0x8235, 0x8236, 0x8237, 0x8238, 0x8239, 0x823A,
    0x823B, 0x823C, 0x8D8E, 0x8D7C, 0x8D88, 0x8D76, 0x8D82, 0x8D70,
    0x81A5, 0x81A6, 0x8CAC, 0x88F0, 0x8CAD, 0x8D48];
  C.prototype.getInternalformatParameter = function (target, format, pname) {
    if (target !== 0x8D41 || OK.indexOf(format) < 0) return null; // 0x8D41 = RENDERBUFFER
    var cache = this.__ifpCache || (this.__ifpCache = {});
    var key = format + ":" + pname;
    if (!(key in cache)) cache[key] = raw.call(this, target, format, pname);
    return cache[key];
  };
})();
</script>
```

- 只拦截会报错的那类查询，合法查询照常走原生实现
- 返回 `null` 时 Emscripten 的 `glGetInternalformativ` 直接返回、不写结果，引擎按"查不到"处理
- **只能压掉报错风暴，解决不了光栅内存 OOM**，渲染内存仍要按上面的引擎侧改法压

怎么判断包要不要处理：

```bash
# 1. 引擎会不会查格式能力
grep -rlE "getInternalformatParameter" --include='*.html' --include='*.js' <代码包目录>
# 2. 入口页有没有兜底
grep -nE "prototype\.getInternalformatParameter[[:space:]]*=" <代码包目录>/index.html
```

第 1 步有命中、第 2 步没有，就报 W9。引擎侧已经做了能力探测降级的，说明后可以保留。
wasm 以 base64 内嵌时符号可能 grep 不到，但调用 WebGL 的 JS glue 是明文的，一般能命中。

怎么验收：在百度 App 里真机打开（Android，旧系统优先），连上 adb 抓日志：

```bash
adb logcat | grep -E "getInternalformatParameter|num_of_raster_oom_|ANR"
```

三条都满足才算改好：

- `getInternalformatParameter` 报错消失
- `num_of_raster_oom_` 不再增长
- 冷启动、热启动各打开多次，都不弹「没有响应」

### 5.11 WebGPU → 直接使用 WebGL2、WebGL 或 Canvas 2D

不要先试 WebGPU 再回退。原生崩溃可能发生在初始化成功后的绘制阶段，JS 的 `try/catch` 无法兜底。
用 Three.js 时可选 `WebGLRenderer`。其他引擎选择仅含 WebGL 的构建，移除可以从 URL、配置或自动探测开启的 WebGPU 路径。

`check.py` 检查 HTML 内联脚本、事件属性及包内 JS / MJS 中的 `navigator.gpu.requestAdapter()`（含简单别名） 和
`getContext('webgpu')` 调用，命中 E15 报必须改。只读取 `navigator.gpu`、出现 WebGPU 类名、
常量或调用 `getContext('webgl2')` 不触发 E15。WebGL2 格式查询仍单独按 W9 判定。

人工复核时可用以下命令定位引擎配置和间接调用，不能仅凭关键词判违规：

```bash
grep -rnoE --include='*.html' --include='*.htm' --include='*.js' --include='*.mjs' \
  'webgpu|WebGPU|requestAdapter|requestDevice|getCurrentTexture' <代码包目录>
```

检查引擎实际选用的后端。静态扫描不能判断分支可达性，也可能漏掉动态拼接或方法别名。
若依赖包包含未使用的 WebGPU 初始化调用，换用纯 WebGL 构建或在打包时裁掉该分支。

## 6. grep 模式

POSIX ERE，`grep -E` 在 macOS（BSD）和 Linux（GNU）上都能用。每行一个模式，
按 §2 / §3 表格的顺序排列，方便对照改法。

`deny-error.txt`（必须改，E1–E12、E14；E13 是条件判定，按 §5.9 的两步单独查；E15 按 §5.11 单独查）：

```
(^|[^A-Za-z0-9_$.])(window\.|globalThis\.|self\.)?fetch[[:space:]]*\(
XMLHttpRequest
new[[:space:]]+(WebSocket|EventSource|RTCPeerConnection|webkitRTCPeerConnection|WebTransport)[[:space:]]*\(
sendBeacon
(src|href|poster)[[:space:]]*=[[:space:]]*['"]?(https?:)?//
url\([[:space:]]*['"]?(https?:)?//
@import[[:space:]]+(url\()?[[:space:]]*['"]?(https?:)?//
import[[:space:]]*\([[:space:]]*['"`](https?:)?//
navigator\.clipboard
execCommand[[:space:]]*\([[:space:]]*['"](copy|cut|paste)
(Accelerometer|Gyroscope|Magnetometer|LinearAccelerationSensor|GravitySensor|AbsoluteOrientationSensor|RelativeOrientationSensor|AmbientLightSensor)[[:space:]]*\(
DeviceMotionEvent|DeviceOrientationEvent|ondevicemotion|ondeviceorientation
['"](devicemotion|deviceorientation|deviceorientationabsolute)['"]
navigator\.(bluetooth|usb|hid|serial|nfc|xr)
NDEFReader|requestMIDIAccess|PaymentRequest|PushManager|pushManager|SyncManager|backgroundFetch
Notification\.requestPermission|new[[:space:]]+Notification[[:space:]]*\(
requestPointerLock|keyboard\.lock|beforeinstallprompt
navigator\.(getBattery|connection|credentials|locks)
enumerateDevices|storage\.persist
new[[:space:]]+(Worker|SharedWorker)[[:space:]]*\(
serviceWorker\.register|importScripts[[:space:]]*\(
(audioWorklet|paintWorklet|animationWorklet|layoutWorklet)
window\.open[[:space:]]*\(
target[[:space:]]*=[[:space:]]*['"]?_blank
http-equiv[[:space:]]*=[[:space:]]*['"]?refresh
location(\.href)?[[:space:]]*=[[:space:]]*['"`](https?:)?//
location\.(assign|replace)[[:space:]]*\([[:space:]]*['"`](https?:)?//
<(iframe|object|embed|frame|frameset)([[:space:]>/]|$)
<form[^>]*[[:space:]]action[[:space:]]*=
baiduboxapp|BoxJSBridge|BoxJsBridge|Bdbox\.|bdbox\.
webkit\.messageHandlers|WebViewJavascriptBridge|WVJBCallbacks|callNative
['"`](baiduboxapp|baiduboxlite|bdapp|baiduhaokan|bdhaokan|tbopen|taobao|weixin|alipays?|snssdk[0-9]*|mqqapi|sinaweibo|xhsdiscover|intent)://
type[[:space:]]*=[[:space:]]*['"]?file
(^|[^A-Za-z0-9_$.])(window\.)?prompt[[:space:]]*\([[:space:]]*['"`]
```

`deny-warn.txt`（建议改，W1–W9）：

```
localStorage|sessionStorage|indexedDB|document\.cookie|\bcaches\b|\bgetDirectory\b|openDatabase
navigator\.geolocation
(^|[^A-Za-z0-9_$.])(window\.)?(alert|confirm)[[:space:]]*\(
getUserMedia|getDisplayMedia
[Rr]equestFull[Ss]creen|webkitEnterFull[Ss]creen|requestPictureInPicture
history\.(pushState|replaceState)|onpopstate|['"]popstate['"]|onbeforeunload|['"]beforeunload['"]
window\.close[[:space:]]*\(
<a[^>]*[[:space:]]download([[:space:]=>]|$)|\.download[[:space:]]*=
navigator\.(vibrate|share|canShare|wakeLock|getGamepads)
getInternalformatParameter
```

## 自检清单

- [ ] `deny-error.txt` 扫描零命中，或每条命中都确认是包内相对路径 / 库内部带能力检测的分支
- [ ] 无论同源还是跨域，都没有使用 `<iframe>` / `<object>` / `<embed>` / `<frame>`；内容直接写进当前页面
- [ ] 没有调用百度 App 或其他宿主的 bridge / 唤端 scheme
- [ ] 没有 Worker / 传感器 / 剪贴板 API；定位已按权限 3 复核
- [ ] 没有 `<input type="file">`、`prompt()` 等自定义输入入口（E14）
- [ ] Emscripten / SDL2 引擎包：入口页 `<head>` 第一个脚本是 Gamepad 兜底，返回 `[]`
- [ ] 未启用 WebGPU，已检查自动选择后端和回退分支（E15）
- [ ] WebGL2 引擎包（W9）：`getInternalformatParameter` 已在引擎侧做能力探测降级，或入口页有兜底；渲染分辨率与离屏缓冲已压缩；百度 App 真机多次打开不卡死
- [ ] `deny-warn.txt` 的每条命中都按 §3 的条件处理过（用户触发、失败兜底、不存隐私数据）
- [ ] 没有提供依赖长按选中或剪贴板 API 的复制功能
- [ ] 视频带 `playsinline`，没有依赖 `requestFullscreen`
- [ ] 视图切换不写 history，没有劫持端返回
