# 阶段 ①：轻量应用制作流程

面向外部创作者的 3 步极简制作流程。适用于从零新建或把外部 H5 改造成百家号 AI 互动应用；**若作者已带着现成代码包或引擎导出包来交付，直接跳过本阶段进入 `workflows/check.md`**。

---

## Step 1：极简对齐（最多 1 轮）

按 `references/permission-preflight.md` 先设计不用敏感 API 也能完成的玩法路径，再添加可选增强。自查时跑权限关闭和调用失败场景。

开工前只需明确 3 件事：

1. **核心玩法 / 互动形式**（一句话说明用户进来能点什么、怎么玩、有什么反馈）
2. **横屏还是竖屏**（优先竖屏单手操作；明确偏横向场景时选横屏）
3. **视觉风格**（如手绘水彩、像素复古、低多边形 3D、极简平面等）

**收敛原则**：
- 作者的原始指令已经说清这 3 件事 → **直接跳到 Step 2 开写**，不要走过场反问。
- 作者只给了一个模糊方向（例如「想做一个解压小游戏」）→ 给出 2–3 个一句话方案让作者回编号单选，选完立即开工。
- 若当前环境有生图工具且属于强视觉/沉浸题材，可先生成 1 张主视觉参考图对齐风格后再写代码（非强制）。

---

## Step 2：带约束编码

**不限制技术栈**：原生 HTML/CSS/JS、Canvas 2D、Three.js、Phaser、Cocos、Laya 等均可，最终产物只需是可离线运行的静态目录（根目录有唯一 `index.html`）。

写代码前先读 `references/dev-guidelines.md`，把以下硬性红线一次写对，避免事后返工：

1. **纯离线运行**：禁止任何外部 CDN、字体、统计脚本、外网 `fetch`/`XHR`/图片链接；所有库与素材全部本地相对路径引用。`<img>`、`<video>`、`<source>` 等页面资源及其动态请求不得写 `no-referrer`，包括 `referrerpolicy="no-referrer"` 或 `<meta name="referrer" content="no-referrer">`。
2. **无自定义输入**：严禁 `<input type="text">`/`<textarea>`/`contenteditable`/`prompt()`。需要选择用按钮/预设卡片代替。
3. **Viewport 六项固定写法**：
   ```html
   <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover">
   ```
4. **安全区与无黑边（按交互规范 I4）**：
   - 画面背景全屏铺满（`100vw × 100dvh`，无黑边）；
   - 竖屏分主／次区：主区左右各至少 17pt，主区上沿在次区与端胶囊更低的下沿之下再留至少 12pt，主区下沿距系统底部禁区上沿至少 27pt；顶部次区左侧与主区对齐、右沿距端胶囊左沿至少 12pt；
   - 横屏使用单一安全区，按实际系统禁区留出四周边距，并从右上角扣掉端胶囊避让缺口，不套用竖屏 17／12／27pt 间距；
   - 详细规则与 CSS 模板见 `references/interaction-rules.md` 的 I4。
5. **声音规范**：
   - 一律用 **Web Audio API**（`AudioContext`）播放音效与背景音，不用 `<audio>` / `new Audio()`；
   - 必须监听 `document.addEventListener('visibilitychange', ...)`，切后台 `ctx.suspend()`、回前台按用户静音状态恢复；
   - 禁止 `<video>`/`<audio>` 写 `autoplay` 属性（允许 JS 主动播放，无需强制等待手势）；
   - 有 `<video>` 时必须带 `playsinline webkit-playsinline t7-video-player-type="h5"`。
6. **交互细节**：全局加 `-webkit-user-select: none; user-select: none; -webkit-touch-callout: none; touch-action: manipulation;`，防长按弹出复制菜单与误缩放。
7. **进页即玩 & 轻首屏**：尽量打开即呈现主场景或 1 步可玩入口，不要堆无意义的漫长加载页或纯文字说明墙；首屏同步资源建议 ≤2MB。
8. **手机体验不能牺牲桌面可玩性**：
   - 手机保持所选方向和触摸交互；优先竖屏不代表宽屏桌面只能显示「请旋转手机」或必须旋转电脑。按设备能力区分手机方向提示与桌面布局。
   - 竖屏设计的应用在桌面宽屏中应保留竖屏比例，将完整可玩画布居中显示，画布外用应用背景填充；不要把手机界面强行拉伸铺满，也不要只按 `orientation: landscape` 隐藏游戏主体。
   - 核心操作须支持触摸，并提供至少一种自然的桌面输入（鼠标或键盘）；滑动类玩法可用鼠标拖动和／或方向键提供等效操作。

---

## Step 3：断外网跑通自查

写完后不要直接宣称完成，必须用本机 Chrome 断外网真跑一遍：

```bash
python3 <skill_dir>/scripts/screenshot.py <应用目录> --wait-ms 2500
```

核查以下 5 项：
1. 脚本输出的控制台报错 / 404 / 被拦截的外网请求全部清零；
2. 用读图工具检查生成的竖/横屏首帧图：不是白屏、黑屏、启动失败页、卡在 loading，没有排版溢屏、文字截断或被安全区遮挡；
3. 主交互控件在竖屏（或声明的横屏）下位置合理、对比度清晰；
4. 另外在普通桌面浏览器窗口（建议约 1365×768 或 1280×800）打开应用，确认游戏主体可见、没有只剩手机旋转提示；用应用提供的鼠标或键盘方式完成实际操作，确认输入有效且不会触发浏览器页面滚动。若当前环境不能完成桌面实测，明确记录未验证，不能把手机截图当作桌面验收；
5. 确认无阻塞问题后，进入 `workflows/check.md` 执行完整合规校验。
