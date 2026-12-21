---
name: h5-canvas-mobile-craft
description: >-
  百度 S5 纯离线原生 HTML5 Canvas2D / WebGL 移动端与桌面双端游戏开发工艺 Skill：严格等比缩放（形变 <= 1.005）与背景外延、零每帧回流与高 DPR 离屏烘焙、零 GC 对象池、老内核 WebView CSS 兼容、安全区/胶囊避让、pointerId 多点触控与桌面键鼠等效操作、以及离线程序化实体材质（宣纸/版画/手账/黄铜/波普）。从零新建 S5 游戏、修复 Canvas 拉伸/掉帧/桌面矮窗误杀、或升级视觉去塑料化时调用。
---

# 纯离线 Canvas2D 移动端性能与材质工艺（`h5-canvas-mobile-craft`）

本 Skill 把百度 S5 高分作品（《一刃回响》《灵筹天算》《拧爆死线》《活人感大作战》）沉淀出的工程底盘固化为开发规范，从第一行代码杜绝拉伸、掉帧、老内核崩溃与“AI 塑料卡片感”。标准模板见 [references/s5-css-canvas-boilerplate.md](references/s5-css-canvas-boilerplate.md)。

## 1. Canvas 严格等比与无黑边铺满（形变比 `<= 1.005`）

- **单一定标原则**：永远用容器 CSS 尺寸乘以受控 DPR（2D 取 `Math.min(dpr, 2)`，WebGL 取 `Math.min(dpr, 1.5)`）设置 `canvas.width / canvas.height`，且 **必须对齐整数像素** 后再按同比例 `ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY)` 把逻辑设计坐标系（如 `390×844`）等比映射进画布。
- **严禁**：`canvas.width = 390; canvas.height = 844;` 然后用 CSS `width: 100%; height: 100%;` 硬拉——这会在 `375×667` 上直接产生 21.7% 拉伸（P0 违规）。
- **宽屏/矮屏处理**：背景层（天空/桌面/宣纸/纹理）在逻辑框之外自然外延铺满整个物理画布；玩法核心区与交互热区按安全区居中锁定，**禁止出现死黑边**。

## 2. 60fps 移动端性能铁律（根治掉帧与发烫）

1. **禁止每帧同步回流**：严禁在 `requestAnimationFrame` 主循环内调用 `getBoundingClientRect()`、`offsetWidth`、`getComputedStyle()`；只在初始化、`resize`、`orientationchange` 和 `ResizeObserver` 时缓存舞台矩形。
2. **静态元素离屏烘焙**：宣纸肌理、CRT 扫描线、固定棋盘格、静物层、复杂圆角描边与发光贴图，必须在初始化或尺寸变化时一次性画到离屏 `<canvas>`，主循环只做单次 `drawImage`。
3. **慎用高频 `ctx.shadowBlur`**：中低端安卓 WebView 中每帧超过 8–10 次 `shadowBlur` 会断崖掉帧；优先改用预烘焙径向渐变光晕贴图或双层半透明描边。
4. **零 GC 对象池**：粒子、飘字、剑痕、碎屑、弹壳统一用固定长度预分配数组/对象池（`active` 标记回收）或 `Float32Array`，杜绝每帧 `new` / `filter` / `splice` 引发 GC 卡顿。
5. **固定步长 + 上限截断**：`const dt = Math.min((now - last) / 1000, 0.05);`，切后台恢复时重置 `last = 0`，避免物理穿模或倒计时瞬爆。
6. **真停转后台生命周期**：保存 `rafId`，在 `visibilitychange(hidden)`、`pagehide`、`window.blur` 时 `cancelAnimationFrame(rafId); rafId = 0;`；恢复时防重入重启。

## 3. 老内核 WebView CSS 与双端触控避坑

- **老内核 CSS 禁区**：
  - 不用 `inset: 0` → 写 `top: 0; right: 0; bottom: 0; left: 0;`；
  - `100dvh` 前必须先写 `100vh` 兜底；不用未降级的 `color-mix()` / 原生嵌套 CSS / `@container`；
  - **不要在 `html, body` 上写 `touch-action: none`**（写 `touch-action: manipulation`，把 `touch-action: none` 精准绑在 `#stage` / `canvas` 上）。
- **安全区无条件生效**：
  - 底部 `>= 86px`（推荐 `88px`）与右上 `116×56` 胶囊避让**无条件应用**到主屏、游玩态与全部弹窗（暂停/设置/结算），严禁用 `@media (min-height: 760px)` 把 667p/720p 绕过去。
- **防误杀桌面端横屏遮罩**：
  - 竖屏游戏的“请旋转手机”提示层**必须加 `(pointer: coarse)` 约束**：`@media (orientation: landscape) and (pointer: coarse) and (max-height: 520px)`，避免桌面半屏/720p 被锁死。
- **触控与键鼠同等手感**：
  - 用 `PointerEvent` + `pointerId` 隔离多指触控，绑定 `pointercancel` 清理卡死按键；
  - 手机端拖放/瞄准提供向上偏移的防手指遮挡指示气泡（滑出取消）；
  - 桌面端同步提供直观鼠标/键盘等效操作，方向键/空格拦截 `e.preventDefault()` 防页面滚动。

## 4. 去“AI 塑料感”：离线程序化实体材质指南

拒绝“深灰圆角卡片 + 紫蓝渐变大按钮 + 霓虹发光边框”。优先按题材在离屏 Canvas 程序化生成材质：
- **宣纸/古籍/手账**：低频 Perlin/值噪声底色 + 随机 2–4px 细纤维微线段 + 四角柔和晕染 vignette + 印泥朱红（`#B8342A`）高对比锚点。
- **铜版画/复古探案**：高对比羊皮纸底 + 斜向微细排线纹理（hatching）+ 金属边框双细线（1px 亮边 + 1px 暗槽）+ 火漆压印微阴影。
- **黄铜蒸汽机械**：线性拉丝金属渐变 + 铆钉高光点（左上冷白 + 右下深棕）+ 刻度环与机械阻尼弹簧指针。
- **波普手账/热梗微操**：高饱和撞色块 + 2–3px 粗黑墨线描边 + 硬偏移实心阴影（`4px 4px 0 #181818`）+ 半调网点（halftone dots）过场。

> 若需要具体工程代码骨架，直接读取并复用 [references/s5-css-canvas-boilerplate.md](references/s5-css-canvas-boilerplate.md)。
