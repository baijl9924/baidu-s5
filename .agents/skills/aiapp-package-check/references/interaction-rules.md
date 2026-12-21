# 交互规范

对应百家号《基础要求》的「体验要求」和「交互要求」，是百家号和其他平台差别最大的一块。
应用在百家号 App / 百度 App 内打开：**右上角的更多／关闭胶囊由端提供，系统栏和安全区随设备及方向变化**。
交互与有效信息必须落在安全区内，背景自适应铺满全屏。视频不能自己全屏、长按不能弹系统菜单、
画面不能被双指缩放、切到后台不能还在出声、声音必须用 Web Audio。

- **必须改**：页面文案禁止长按选中（I2）、禁用媒体 autoplay、视频内联与同层播放（I1）、viewport 与缩放（I3）、横竖屏安全区与端胶囊避让（I4）、竖屏与全屏适配（I7）、声音必须使用 Web Audio 与随页面显隐（I9）
- **建议改**：触摸与滚动（I5）、返回行为（I6）、首屏加载（I8）
- 静态扫描看不出实际效果的项（遮挡、手势冲突、加载耗时），一律提示**真机确认**，不能直接判通过

## I1. 禁止媒体 autoplay；视频使用内联和同层播放器（必须改）

`<video>` 和 `<audio>` 都不能带 `autoplay`，即使静音也不例外。这是布尔属性，写成 `autoplay="false"` 仍会开启，必须删除整个属性。**禁止的是媒体 `autoplay` 属性，不是 JS 主动播放**：这条不禁止调用 `play()`，也不要求先点击或触摸，但不放宽 I9 对 HTML Audio 的限制。

每个 `<video>` 都要保留 `playsinline` 和 `webkit-playsinline`，避免 iOS 播放时自动进入系统全屏；另加 `t7-video-player-type="h5"` 启用同层播放器。两类属性不能互相替代。

```html
<video src="./videos/ep1.mp4" playsinline webkit-playsinline t7-video-player-type="h5" preload="metadata"></video>
```

JS 动态创建的视频要在设置 `src` **之前**加上：

```js
var v = document.createElement('video');
v.setAttribute('playsinline', '');
v.setAttribute('webkit-playsinline', '');
v.setAttribute('t7-video-player-type', 'h5');
v.playsInline = true;
v.src = './videos/ep1.mp4';
```

同时不要调用 `requestFullscreen` / `webkitEnterFullscreen`，见
[device-capabilities.md](device-capabilities.md) W4。

## I2. 屏蔽长按选中（必须改）

页面文案禁止长按选中，避免弹出系统选中菜单打断交互。全局禁止文本选中，不提供单独放开选中的页面文案：

```css
body {
  -webkit-user-select: none !important;
  user-select: none !important;
  -webkit-touch-callout: none; /* iOS 长按图片 / 链接的系统菜单 */
}
```

属性名是 `-webkit-user-select`（**一个**短横线）。《基础要求》示例里写的
`--webkit-user-select` 是 CSS 自定义变量，不会生效，照抄等于没写。

## I3. viewport 与缩放（必须改）

`index.html` 的 `<head>` 里**按下面原样写**：使用理想视口（布局宽度等于设备宽度），且不支持缩放。

```html
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover">
```

- 六项都要有：`width=device-width` 让布局按设备宽度算；`initial-scale`／`maximum-scale`／`minimum-scale` 都是 1、
  `user-scalable=no`，双指和双击都放大不了；`viewport-fit=cover` 让页面铺满到刘海屏边缘
- `1.0` 和 `1` 等价，`user-scalable=0` 和 `no` 等价，顺序不限
- 只能有一个 viewport，写在 `index.html` 里，不要靠 JS 运行时插入
- 需要防双击放大的可点击区域，再加 `touch-action: manipulation`；`viewport-fit=cover` 让页面铺到了屏幕边缘，
  顶部和底部的避让按 I4 处理

## I4. 横竖屏安全区与端胶囊避让（必须改）

### 通用规则：系统禁区与端胶囊

按当前方向避开**实际系统禁区**，包括状态栏、刘海／灵动岛、底部 homebar，以及横屏时可能出现在侧边的系统禁区。
按钮、触控热区、标题、分数、字幕、提示等不能进入系统禁区或右上端胶囊的避让范围。
右上端胶囊是客户端提供的更多／关闭入口，**不要在应用里仿制一套**。
背景图、纯装饰可以铺满整个画面（包括禁区和胶囊下方）；不能把有效信息画进背景当装饰。
有效信息和交互约束也适用于弹层、结算页、视频字幕和 Canvas／引擎内的 HUD、摇杆与按钮。

`viewport-fit=cover` 让页面可以铺到屏幕边缘，但不代表展示与交互也能贴边。系统栏高度随机型、
方向和端内 WebView 配置变化，不再用统一的固定高度判定合规，也没有左下角的专用返回按钮禁区。

### 竖屏：主／次安全区

顶部次安全区紧接实际状态栏禁区下方；端胶囊在它右侧、同一顶部区域。图上的标注以 **pt（逻辑尺寸）** 为准：

- **主安全区**：应用主体的展示与交互都放在这里，左右距屏幕边缘各至少 **17pt**；
  下沿距 homebar 禁区的**上沿**至少 **27pt**。离屏幕底部的总距离是「homebar 高度 + 27pt」，
  不能只留 27pt。
- **顶部次安全区**：供标题、状态和辅助功能使用。左侧与主区对齐，至少留 **17pt**；
  右沿距端胶囊的**左沿**至少 **12pt**。空间不够时，把辅助功能移到主区，不挤进胶囊占位。
- **主区上沿**：位于次安全区与端胶囊两者中**更低的下沿**之下，再留至少 **12pt**；
  不能仅避开状态栏就把应用按钮放进端胶囊区域。

### 横屏：单一安全区，右上角局部留空

以旋转后的画面为准。应用主体的展示和交互共用一个安全区：在四周留出边距并避开实际系统禁区，
再从右上角扣掉端胶囊及其周围需要留出的避让范围。**不另设顶部次安全区，也不需要把整条顶部都下移到胶囊下方**。

- **缺口左侧**：主体内容可以使用上方空间，但整块有效信息与触控热区都要留在缺口左沿以左。
- **缺口下方**：低于缺口下沿后，主体内容可以延伸到安全区的右边界（仍须避开侧边系统禁区）。
- 横屏图只示意安全区形状，没有标边距、缺口或胶囊的具体尺寸。不套用竖屏的 **17／12／27pt**，
  也不把图上的像素换成统一阈值；具体边界按客户端设计标注或端内真机验证的占位确定。

### 布局写法与参数来源

系统避让优先参考对应方向的 `env(safe-area-inset-*)`，旧 iOS 的 `constant()` 写法
也可以作为兼容分支。**`env()` 不支持或返回 0，不证明系统栏高度为 0**：只有实际没有该系统禁区，
或 WebView 已由端避开它时，才可不再重复留白；否则按真机验证的实际高度补齐。
不要把一个固定值当成所有机型的准确高度，也不要为取高度调用不可用的宿主 bridge（见端能力 E12）。

在 I3 的理想视口下，下面的竖屏示例把 17pt／12pt／27pt 写成对应的 **17px／12px／27px CSS 逻辑尺寸**。
不要写 CSS 的 `17pt`（CSS `pt` 与这里的设计逻辑尺寸不同），也不要乘 `devicePixelRatio`。
引擎使用设计坐标时，按舞台实际缩放比例换算到设计坐标后再设置内容和触控热区。

下面是**竖屏**的布局模板，背景层与安全区层分离。**使用前必须配置**
`--header-bottom`（次安全区／端胶囊更低的下沿，到视口顶部的距离）和
`--capsule-left`（端胶囊左沿，到视口左侧的距离），均用 CSS 逻辑 px；
胶囊尺寸与位置以实际端内占位为准，本规范不猜一个统一宽高。未配置的模板不能直接交付。
系统 inset 若不准确，也须用已验证的实际避让值覆盖 `--system-top`／`--system-bottom`。

```css
:root {
  --system-top: env(safe-area-inset-top, 0px);
  --system-bottom: env(safe-area-inset-bottom, 0px);
}
html, body { margin: 0; width: 100%; height: 100%; }
.bg {
  position: fixed;
  top: 0; right: 0; bottom: 0; left: 0;
  background: url(./bg.jpg) center / cover no-repeat;
  pointer-events: none;
}
.secondary-safe {
  position: fixed;
  top: var(--system-top);
  left: max(env(safe-area-inset-left, 0px), 17px);
  /* 右沿 = 胶囊左沿 - 12pt */
  width: calc(var(--capsule-left) - 12px - max(env(safe-area-inset-left, 0px), 17px));
}
.main-safe {
  position: fixed;
  top: calc(var(--header-bottom) + 12px);
  right: max(env(safe-area-inset-right, 0px), 17px);
  bottom: calc(var(--system-bottom) + 27px);
  left: max(env(safe-area-inset-left, 0px), 17px);
}
```

`--header-bottom` 需随次安全区内容高度／端胶囊占位更新，不能让次安全区内容溢出到主区。
横屏可把同一安全区拆成两个布局矩形：上段右沿截止到胶囊避让缺口的左沿，下段从缺口下沿起可用到安全区右沿。
按横屏的实际视口及占位重新计算；不要用裁剪隐藏 HUD 或交互元素，须同时调整可见布局和触控热区。
老内核不支持 `env()`／`max()`／CSS 变量时，用真机验证的等效 CSS／JS 布局，不要只保留失效声明。
Canvas／引擎可以用 DOM 覆盖层放 HUD，也可以读安全区的**实际计算后坐标**，同步调整展示和触控热区；
不能只下移画面，点击区域仍留在禁区。

### 自检边界：代码线索不等于视觉通过

`check.py` 只查顶部／底部系统 inset 的 CSS 写法线索。没有线索时提示人工确认，
不直接判为违规，因为 JS 计算／引擎布局也能实现避让；有线索也不能证明样式生效或内容没有越界。
竖屏的 17pt／12pt／27pt、横屏的侧边系统避让与右上缺口，以及两个方向的背景铺满与触控热区，都须按应用支持的方向真机确认。
确认有效信息或交互进入禁区、与胶囊重叠、超出安全区时，才按具体元素报**必须改**。
不得仅凭截图比例估算 pt，或仅凭代码里出现 inset／留白，就宣称符合视觉规范。

### 判定示例

- 真机已确认分数进入状态栏禁区，或底部按钮／字幕进入 homebar 禁区 → **必须改**，
  指出具体元素并移回对应安全区；背景铺到同一位置不算违规。
- 竖屏设置按钮虽然在状态栏下方，但与右上端胶囊重叠，或距胶囊左沿不足 12pt → **必须改**，
  放回顶部次安全区；空间不够就移到主安全区。
- 横屏分数在缺口左侧、安全区内，上方不必另留一条次安全区；但按钮看似在胶囊下方、触控热区仍伸进缺口 → **必须改**，
  移动按钮或调整热区，让两者都落回安全区。
- 在应用支持的方向上，真机已核对系统禁区、安全区、胶囊避让和触控热区，背景也自适应铺满 → 这一项通过；
  只有 CSS inset 线索或本机浏览器截图时，结论仍是**待真机确认**。

## I5. 触摸与滚动（建议改）

上下滑动留给页面滚动，不要拿来当交互手势；需要拖拽、滑动的玩法优先用水平方向或点击。

- 不要在 `html` / `body` 上写 `touch-action: none`，也不要在全局 `touchmove` 里 `preventDefault()`
- 只在确实需要拖拽的元素上禁默认行为，范围越小越好
- 页面本身不需要滚动的全屏游戏可以 `overflow: hidden`，但内部的长文本区要能滚

## I6. 返回行为（建议改）

不要劫持端返回／退出流程：视图切换不写 `history`，不监听 `popstate` / `beforeunload`，
不调 `window.close()`。扫描模式和改法见 [device-capabilities.md](device-capabilities.md) W5、W6。

## I7. 竖屏与全屏适配（必须改）

《基础要求》：适配移动端访问，比例**优先适配竖屏 9:16**；页面要在不同尺寸的屏幕上铺满，**不能被裁、不能出现黑边**。

- viewport 按 I3 写，不要写死桌面宽度（如 `width=1280`、`body { width: 1200px }`）
- 布局按竖屏设计，用百分比／`vw`／`vh`／flex 自适应；横版游戏画面在竖屏里等比缩放居中，不要要求用户旋转手机
- 以 9:16 为基准，在更长（如 19.5:9）和更宽（如折叠屏、平板）的屏幕上核心内容完整显示、不被裁掉
- **桌面宽屏仍须可玩**：不要把设备方向和视口形状混为一谈。手机横屏时可以提示旋转；桌面浏览器是横向窗口时不可因此隐藏游戏主体。竖屏应用应居中呈现完整竖屏比例的画布、用自身背景填满两侧，并提供鼠标或键盘等可用操作；同时保留手机触摸操作。
- **分别验收，不互相替代**：iPhone XR 竖／横屏首帧只检查移动端对应方向的加载状态和首屏画面；新建应用还须在普通桌面浏览器宽屏窗口中确认主体可见并实际完成一次核心操作。桌面未验证时应如实注明，不能以首帧截图或 `check.py` 通过代替桌面交互检查。
- 等比缩放后多出来的区域用**背景色或背景图铺满**，不能露出黑色或白色的空边：

```css
html, body {
  margin: 0;
  width: 100%;
  height: 100%;
  background-color: #000;          /* 或和画面边缘一致的颜色，不能留空 */
}
.bg {
  position: fixed;                 /* 全屏背景层，盖住所有空边 */
  top: 0; right: 0; bottom: 0; left: 0;
  background: url(./bg.jpg) center / cover no-repeat;
}
.stage {                           /* 游戏画面按 contain 等比缩放居中，四周由背景层填满 */
  position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
}
```

- 背景图自适应铺满整屏，包括系统禁区（见 I4）；展示与交互层落在当前方向对应的安全区，
  不要把背景也缩进安全区而露出空边。背景可以用 `cover` 裁掉纯装饰，核心信息与交互不能被裁
- 全屏容器写法见 [device-capabilities.md](device-capabilities.md) §5.7（不要用 `inset`，老内核不支持）

## I8. 首屏加载（建议改）

《基础要求》：首屏加载时间**不要超过 2 秒，最长不能超过 5 秒**。`check.py` 只能估算首屏同步资源的体积
（`index.html` 加它直接引用的脚本、样式），测不出真实耗时，交付前要真机实测。

- 首屏只加载首屏要用的资源；后续关卡、视频、BGM 用到时再加载。首屏需要的 BGM 可以由 JS 直接加载并播放，无需等待用户点击
- `<video>` 用 `preload="metadata"` 或 `none`，不要首屏就下整段视频
- 首屏的脚本、样式、图片控制体积：同步资源建议不超过 2MB；图片按显示尺寸压缩，大的 js／数据拆分，单文件上限见 package-spec.md
- **素材不要以 base64 内联进 html／js**：内联后整个应用只剩一个请求，必须全部下完、解析完才出首帧，体积还多 1/3。
  实测过一个包把 43MB 图片、音频、3D 模型全内联进 `index.html`，真机首屏 20 秒、4G 下近 1 分钟
- 引擎类包加载时间长的，启动页要有进度提示，不要白屏

### 最常见的病因：构建配置把素材全内联了

Vite 项目用了单文件打包插件（如 `vite-plugin-singlefile`），或把 `build.assetsInlineLimit` 调得很大。改回默认：

```js
// vite.config.js
export default {
  base: './',                 // 包部署在子目录下，必须用相对路径
  build: { assetsInlineLimit: 4096 },  // 只内联 4KB 以下的小图标
  // 删掉 vite-plugin-singlefile 等单文件打包插件
};
```

非首屏资源用到时再加载：

```js
// 3D 模型：进入场景时再加载
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const gltf = await new GLTFLoader().loadAsync(new URL('./assets/model.glb', import.meta.url).href);

// BGM：需要时由页面／场景初始化逻辑直接调用，无需用户交互；声音必须用 Web Audio，见 I9
async function startBgm() {
  const ctx = new AudioContext();
  const data = await (await fetch('./assets/bgm.mp3')).arrayBuffer();
  const bgm = ctx.createBufferSource();
  bgm.buffer = await new Promise((ok, no) => ctx.decodeAudioData(data, ok, no));
  bgm.loop = true;
  bgm.connect(new GainNode(ctx)).connect(ctx.destination);
  bgm.start();
}
// 进入需要 BGM 的场景时直接启动，不绑定 click／pointerdown
startBgm().catch(err => console.warn('BGM 播放失败', err));

// 关卡代码按需拆分
const Level = () => import('./levels/level3.js');
```

### 怎么测、怎么定位

用桌面 Chrome 开发者工具测，结果和真机接近：

1. 切到手机模拟（Toggle device toolbar），Network 面板勾选 **Disable cache**，网络选 **Fast 4G**
2. Performance 面板设置 CPU **4x slowdown**（模拟中端机），点刷新录制一次加载
3. 看 FCP（首次绘制）、HTML 下载完成时间、请求数、长任务（主线程上超过 50ms 的块）

按现象判断病因：

```
只有 1 个请求，HTML 下载时间占了首屏的大头   素材被内联了 → 按上面改构建配置
首字节（TTFB）就很慢                       服务端或网络问题，不是包的问题
下载很快，但之后有几秒的长任务              脚本执行太重 → 拆代码、减少首屏初始化逻辑
请求很多、排队严重                         碎文件太多 → 合并小文件、小图标可以内联
```

最后在 iOS、Android 真机上各打开一次，确认首屏 2 秒内出现。

## I9. 声音播放与显隐（必须改）

### 端内允许 JS 直接播放声音，无需用户交互

**端内允许页面通过 JS 直接播放声音，不需要用户交互。** 端内框架不要求用户先点击或触摸才能出声，
页面可以在初始化、资源加载完成或场景切换时直接启动 Web Audio 播放。

自检时，**不得将“未经过用户交互就播放声音”判为违规，也不得要求作者增加“点击开启声音”的步骤**。
这是允许直接播放的能力，不是要求每个应用进入页面就必须出声；具体播放时机由应用决定。

I1 禁止的是媒体 `autoplay` 属性，**不等于禁止 JS 主动播放**。无交互播放仍须遵守下面的 Web Audio、
页面显隐和用户静音要求。

### 声音必须使用 Web Audio

端内对页面声音的统一控制（静音、切后台停声）只对 Web Audio 生效，用 `<audio>` 播放的声音控制不到。
所以背景音乐、音效**一律用 `AudioContext` 播放**，不要用 `<audio>`、`new Audio()`、`document.createElement('audio')`。

```js
const ctx = new AudioContext();
const data = await (await fetch('./assets/bgm.mp3')).arrayBuffer();
const bgm = ctx.createBufferSource();
bgm.buffer = await new Promise((ok, no) => ctx.decodeAudioData(data, ok, no));
bgm.loop = true;
bgm.connect(new GainNode(ctx)).connect(ctx.destination); // 接 GainNode 再出声
bgm.start();
// 短音效：每个新 AudioBufferSourceNode 才能重新播
```

用引擎的，默认大多已经走 Web Audio，只要确认没打开下面这些 HTML Audio 开关：

| 引擎 | 走 HTML Audio 的情况 | 怎么改 |
| --- | --- | --- |
| LayaAir | `playMusic` 播背景音乐时默认 `useAudioMusic = true` | 播放前设 `Laya.SoundManager.useAudioMusic = false` |
| Howler.js | `new Howl({ html5: true })` | 去掉 `html5: true` |
| Phaser 3 | 游戏配置 `audio: { disableWebAudio: true }` | 去掉 `disableWebAudio` |
| PixiJS Sound | `sound.useLegacy = true` | 去掉，保持默认 |
| Cocos Creator | 资源用 DOM Audio 加载模式 | 改回默认的 Web Audio 加载模式 |

- Cocos Creator、Egret、Three.js、Babylon.js、PlayCanvas、Construct 3、Unity WebGL、Godot 4.x 默认走 Web Audio，不用改
- 引擎在浏览器不支持 Web Audio 时会自动降级到 HTML Audio，端内 WebView 都支持 Web Audio，不影响
- 引擎 bundle 里自带的 HTML Audio 降级代码不算违反，看的是作者自己有没有用，以及上面的开关有没有打开
- `<video>` 自带的声音不在此列，但隐藏时同样要暂停（见下）

### 随页面显隐

应用在端内切到后台、锁屏、被别的页面盖住时，WebView 不一定会替页面停掉声音。有背景音乐或持续音效的，
必须监听 `visibilitychange`：**页面隐藏时暂停所有声音，页面重新展现时恢复播放**。声音还必须用 Web Audio 播放（见 I9）。

```js
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audioCtx.suspend();
    video.pause();
  } else {
    audioCtx.resume().catch(() => {});
    video.play().catch(() => {}); // 用户手动关了声音的不要自己打开
  }
});
```

- 用 Howler、引擎自带音频管理器的，确认它在页面隐藏时会暂停；不会的同样按上面补
- 页面重新展现时可由 JS 直接恢复播放，无需再次点击；恢复失败要 catch，不要报错，用户手动暂停或静音的不要擅自恢复
- 带声音的 `<video>` 页面隐藏时也一起暂停
- 真机确认：播放中按 Home 回桌面、锁屏、跳到别的页面再返回，声音都要停、回来后恢复

## 怎么扫

这几项多数是检查「**有没有写**」，和 device-capabilities 的「有没有用」方向相反，
所以每条命令都写明了怎么判。在代码包根目录执行，`DIR` 换成包路径：

```bash
DIR=<代码包目录>

# I1 有输出 = 有 <video> 没加 playsinline → 必须改
grep -rhoE '<video[^>]*>' --include='*.html' --include='*.htm' "$DIR" | grep -v 'playsinline'
# I1 静态媒体的 autoplay 和同层属性由 check.py 检查。人工核对动态创建处和模板：
# 媒体不能开启 autoplay 属性，但允许 JS 无需用户交互主动播放；视频要在设置 src 前设置内联和同层属性。
grep -rnoiE "createElement\([[:space:]]*['\"](video|audio)['\"]|<(video|audio)\b|autoplay" --include='*.js' --include='*.mjs' --include='*.html' --include='*.htm' "$DIR"

# I2 必须同时有输出 = 已屏蔽长按选中；任一缺失都必须改
grep -rnoiE '(^|[^-])-webkit-user-select[[:space:]]*:[[:space:]]*none|(^|[^-])user-select[[:space:]]*:[[:space:]]*none' \
  --include='*.css' --include='*.html' --include='*.js' --include='*.mjs' "$DIR"
# I2 有输出 = 写成了无效的 --webkit-user-select → 必须改成一个短横线
grep -rnoE --include='*.css' --include='*.html' --include='*.js' --include='*.mjs' -e '--webkit-user-select' "$DIR"

# I3 打印 viewport，人工确认六项齐全：width=device-width、initial-scale=1、maximum-scale=1、
# minimum-scale=1、user-scalable=no、viewport-fit=cover（缺项 check.py 也会报必须改）
grep -oiE '<meta[^>]*name=["'"'"']?viewport[^>]*>' "$DIR/index.html"

# I4 列系统 inset 与布局线索；有／无输出都须看生效元素、JS／引擎布局和真机效果，不能直接判通过／违规
grep -rnoE '(env|constant)\([[:space:]]*safe-area-inset-(top|bottom|left|right)|padding-(top|bottom)[[:space:]]*:[^;}"]*' \
  --include='*.css' --include='*.html' --include='*.js' --include='*.mjs' "$DIR"
# I4 列贴边元素，区分纯背景和有效信息／交互；背景贴边允许，不要把全屏背景报成违规
grep -rnoE '(top|right|bottom|left)[[:space:]]*:[[:space:]]*0(px)?[[:space:]]*[;}!]' \
  --include='*.css' --include='*.html' --include='*.js' --include='*.mjs' "$DIR"
# I4 竖屏人工确认：左右 ≥17pt，次区到胶囊左沿／主区到顶部占位下沿 ≥12pt，主区到 homebar 上沿 ≥27pt
# I4 横屏人工确认：单一安全区避开四周实际系统禁区及右上胶囊缺口，不套用竖屏间距
# 查看具体元素的计算后坐标及触控热区；Canvas 内内容、胶囊实际占位与系统高度须在真机确认

# I5 有输出 = 可能抢了上下滑动 → 人工确认作用范围
grep -rnoE 'touch-action[[:space:]]*:[[:space:]]*none|passive[[:space:]]*:[[:space:]]*false' \
  --include='*.css' --include='*.html' --include='*.js' --include='*.mjs' "$DIR"

# I7 有输出 = viewport 或页面写死了宽度 → 人工确认是否适配竖屏
grep -rnoiE 'content=["'"'"'][^"'"'"']*width=[0-9]+|(^|[;{[:space:]])(min-)?width[[:space:]]*:[[:space:]]*[0-9]{4,}px' \
  --include='*.css' --include='*.html' "$DIR"
# I7 列出 html／body 及全屏层的背景声明。无输出 = 没设背景 → 人工确认四周会不会露黑边
# （check.py 判不了视觉效果，这一项以真机确认为准）
grep -rnoiE '(html|body|\.bg)[^{]*\{[^}]*background[^;}]*' --include='*.css' --include='*.html' "$DIR"

# I8 有输出 = <video> 没写 preload 或写了 auto → 建议改成 metadata / none
grep -rhoE '<video[^>]*>' --include='*.html' --include='*.htm' "$DIR" | grep -vE 'preload=["'"'"']?(metadata|none)'

# I9 有输出 = 用 HTML Audio 播放了声音（new Audio / createElement('audio') / 引擎的 HTML Audio 开关）→ 必须改用 Web Audio
grep -rnoiE '<audio\b|new[[:space:]]+Audio[[:space:]]*\(|createElement[[:space:]]*\([[:space:]]*["'"'"']audio|html5[[:space:]]*:[[:space:]]*(true|!0)|disableWebAudio[[:space:]]*:[[:space:]]*(true|!0)|useLegacy[[:space:]]*=[[:space:]]*(true|!0)|useAudioMusic[[:space:]]*=[[:space:]]*(false|!1)|DOM_AUDIO' \
  --include='*.html' --include='*.js' --include='*.mjs' "$DIR"
# I9 无输出 = 没监听 visibilitychange → 有背景声音的必须改
grep -rnoiE '<audio\b|new[[:space:]]+Audio[[:space:]]*\(|createElement[[:space:]]*\([[:space:]]*["'"'"']audio|AudioContext\b|new[[:space:]]+Howl[[:space:]]*\(' \
  --include='*.html' --include='*.js' --include='*.mjs' "$DIR"
grep -rno 'visibilitychange' --include='*.html' --include='*.js' --include='*.mjs' "$DIR"
```

`<video>` 标签跨多行写时第一条会漏判，此时去掉 `-o` 人工看。CSS 写在 JS 字符串里
（CSS-in-JS、引擎动态注入）的，I2 / I4 的底部和顶部写法都要连 `.js` 一起扫。

## 自检清单

- [ ] 所有 `<video>` 和 `<audio>`（含动态生成）均已移除 `autoplay` 属性
- [ ] 所有 `<video>`（含 JS 创建的）都带 `playsinline`、`webkit-playsinline` 和 `t7-video-player-type="h5"`，并已在真机确认同层效果
- [ ] body 上写了 `-webkit-user-select: none` 和 `user-select: none`，没有 `--webkit-` 写法
- [ ] 页面文案禁止长按选中，不存在单独放开 `user-select: text` 的文案节点
- [ ] viewport 按原样写了六项：`width=device-width`、`initial-scale=1`、`maximum-scale=1`、`minimum-scale=1`、`user-scalable=no`、`viewport-fit=cover`，且只有一个
- [ ] 当前方向的实际系统禁区内无有效信息和交互热区；inset 为 0 的机型已核实实际避让
- [ ] 竖屏主区左右至少 17pt，距 homebar 禁区上沿至少 27pt，距次区与胶囊中更低的下沿至少 12pt
- [ ] 竖屏顶部次区在状态栏禁区下方，左侧至少 17pt，右沿距胶囊左沿至少 12pt，不与胶囊重叠
- [ ] 横屏使用单一安全区，已避开侧边系统禁区与右上角胶囊缺口，未套用竖屏间距
- [ ] 各支持方向的弹层／结算页／字幕及引擎触控热区均已核对；有标注的 pt 按逻辑尺寸落实，未写成 CSS pt 或错误乘 DPR
- [ ] 没有在 html / body 上禁触摸默认行为，上下滑动没被占用
- [ ] 没有劫持端返回
- [ ] 按竖屏 9:16 适配，没有写死桌面宽度；长屏、宽屏上有效信息／交互不被裁，背景自适应撑满整屏（包括系统栏区域），没有空边
- [ ] 素材没有以 base64 内联进 html／js（4KB 以下的小图标除外），首屏同步资源不超过 2MB
- [ ] 3D 模型、BGM、后续关卡素材用到时才加载
- [ ] 声音都用 AudioContext 播放，没有 `<audio>`／`new Audio()`，引擎的 HTML Audio 开关（Laya `useAudioMusic`、Howler `html5`、Phaser `disableWebAudio`、PixiJS `useLegacy`、Cocos DOM Audio）都已关闭
- [ ] 有背景声音的，监听了 `visibilitychange`：页面隐藏时 `suspend()`、展现时 `resume()`
- [ ] 真机实测首屏加载 ≤ 2 秒（最长不超过 5 秒）
- [ ] 以上视觉 / 手势 / 加载项已在百家号 App 真机上确认（iOS、Android 各一台），切后台、锁屏后声音停止
