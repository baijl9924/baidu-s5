# 应用开发期红线、兼容基线与性能预算

本指南把交付后常踩的硬性报错和真机卡顿问题前移到开发期。完整规则细节见 `package-spec.md`、`interaction-rules.md`、`device-capabilities.md` 与 `security-redlines.md`。

---

## 1. 开发期 7 条硬红线（写代码时一次做对）

1. **零外网依赖**：HTML/CSS/JS 中不得请求任何 `http://`、`https://`、`//` 外部脚本、样式、字体、图片、API 或统计埋点；全部第三方库（如 Three.js、Phaser）直接本地相对路径打包。`<img>`、`<video>`、`<source>` 等资源及其动态请求不得设置 `no-referrer`（包括 `referrerpolicy="no-referrer"` 和同等写法）。
2. **严禁自定义文本输入**：禁止 `<input type="text|search|email|tel|password|url">`、`<textarea>`、`contenteditable`、`window.prompt()`。需用户选填内容一律改成预设选项/按钮/标签选择。
3. **Viewport 固定 6 项**：
   ```html
   <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover">
   ```
4. **安全区（按交互规范 I4）+ 无黑边**：
   - 容器铺满全屏（`100vw × 100dvh`，背景延展至安全区外，无黑边）；
   - 竖屏分主／次区：主区左右各至少 17pt，主区上沿在次区与端胶囊更低的下沿之下再留至少 12pt，主区下沿距系统底部禁区上沿至少 27pt；顶部次区左侧与主区对齐、右沿距端胶囊左沿至少 12pt；
   - 横屏使用单一安全区，按实际系统禁区留出四周边距，并从右上角扣掉端胶囊避让缺口，不套用竖屏 17／12／27pt 间距；
   - 详细规则和 CSS 模板见 `interaction-rules.md` 的 I4。
5. **音频走 Web Audio + 前后台控制**：
   - 禁止 `<audio>` 标签和 `new Audio()`，一律用 `AudioContext` 解码或程序化合成音效；
   - 监听 `document.addEventListener('visibilitychange', ...)`，隐藏时 `suspend()`、切回时按用户静音状态恢复。
6. **媒体与视频三属性**：
   - 禁止 `<video>`/`<audio>` 带 `autoplay` 属性（允许 JS 主动触发播放）；
   - `<video>` 必须带 `playsinline webkit-playsinline t7-video-player-type="h5"`；
   - 视频单文件 ≤150MB（其余单文件 ≤10MB），建议 MP4（H.264/HEVC + AAC + `faststart`）。
7. **长按与触控防误触**：
   ```css
   html, body {
     margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden;
     -webkit-user-select: none; user-select: none;
     -webkit-touch-callout: none;
     -webkit-tap-highlight-color: transparent;
     touch-action: manipulation;
   }
   ```
8. **手机与桌面都可玩**：
   - 手机按选定方向提供完整布局和触摸操作；手机竖屏页面可以在实际横屏手机上提示旋转。
   - 区分手机横屏与桌面宽屏。桌面宽屏不可因为 `orientation: landscape` 而隐藏游戏主体或只显示手机旋转提示；竖屏设计的游戏应居中显示完整竖屏比例的可玩画布，画布外延展应用背景。
   - 保留触摸操作，并提供适合桌面的鼠标或键盘操作。滑动类玩法至少提供一种直观的桌面等效输入（如鼠标拖动或方向键）。
   - 在桌面浏览器常见窗口尺寸实际操作一次，验证游戏可见、输入生效、页面不因方向键误滚动。iPhone XR 横屏首帧出现旋转提示是手机方向展示，不代替桌面可玩性验收。

---

## 2. 兼容基线与避坑

- **低版本 WebView 兼容**：避免未做降级的前沿 CSS（如 `color-mix()`、嵌套原生 CSS、`@container`、无兜底的 `dvh`——建议同时写 `height: 100vh; height: 100dvh;`）；避免依赖 ES2023+ 新语法或未验证的 Web API（`structuredClone`、`Object.hasOwn`、`Array.at` 等必要时写轻量 fallback）。
- **不用不可用宿主/设备 API**：不依赖剪贴板、定位、陀螺仪强依赖、Web Worker 跨域、站外跳转或未公开宿主 bridge；`localStorage` 读写包在 `try/catch` 里防隐私模式抛错。
- **文本可抽取性**：应用核心界面文案尽量以可读 UTF-8 字符串留在 HTML/JS/JSON 中，不做无意义的混淆加密。

---

## 3. 首屏与渲染性能预算

- **进页即玩**：首屏直接展示可交互主体或 1 步直达入口，避免冗长加载屏与纯说明弹窗；首屏同步加载资源建议 ≤ 2MB。
- **素材体积**：禁止把大图/音频以超长 Base64 内联塞进 HTML/JS；图片优先压到合理分辨率（WebP/PNG/JPEG），避免重复素材。
- **WebGL / 3D 保守初始预算**（使用 Three.js / WebGL 时遵守）：
  - `renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))`；
  - 单张纹理尺寸 ≤ `2048×2048`，常规场景材质控制在 `1024` 内，避免多张 4K 贴图爆显存；
  - 实时绘制控制在低 draw call（建议 ≤100）与适度面数，尽量复用 Geometry / Material；
  - 监听 `visibilitychange` 隐藏时暂停 `requestAnimationFrame` 主循环；
  - 监听 `webglcontextlost` 给出恢复或优雅降级提示，并支持软件渲染环境不崩溃。
