# 百度 AI 未来创作联赛 · S5 赛制、合规与投稿手册

## 一、赛事基本盘与奖项
- **赛事名称**：百度 AIGC / AI 未来创作联赛 · S5（联合中国好创意全国高校数字艺术设计大赛语境）
- **参与单元**：`AI互动游戏`
- **细分赛道**：`校园赛道`
- **投稿入口**：`https://app-6wuufba1hy4h.appmiaoda.com/submission`
- **截稿日期**：**2027-01-23 23:59:59**（2026-12-20 实测投稿页底部须知；注意比早期内部笔记里的 01-25 提前两天！）
- **作品名额**：最多可提交 **10 个作品**
- **奖金梯度**：
  - 最佳奖：**¥100,000 × 1**（拼顶尖视听手感 + 原创招牌机制 + 零工程瑕疵）
  - 优秀奖：**¥10,000 × 2**（拼强成瘾循环 + 稀缺高质感审美）
  - 创意奖：**¥5,000 × 7**（拼一眼记住的创意机制、强传播反差幽默或独特题材）

---

## 二、投稿表单必填项核对清单
每次提交新作品前，对照以下字段逐项核验（避免标题/简介与包内 `check_result.data` 不一致）：

| 表单字段 | 必填 | 要求与注意点 |
| --- | :---: | --- |
| 参与单元 | 是 | 固定选 `AI互动游戏` |
| 作品标题 | 是 | 建议 `<= 15` 字；须与游戏内、封面图、`check_result.data` 的 `meta.title` **逐字一致** |
| 作品简介 | 是 | 建议 `<= 20` 字；一句话说清玩法与爽点，与 `meta.intro` **逐字一致** |
| 联系电话 | 是 | 与登录账号一致 |
| 细分赛道 | 是 | `校园赛道` |
| 学信网验证报告 | 是 | PDF（确认在有效期内） |
| 百家号主页链接 & 百家号 ID | 是 | 确保链接与 ID 指向同一实名账号 |
| 实名认证截图 | 是 | JPG/PNG |
| 1:1 图标 | 是 | `bjh_meta/icon.jpg` 或 `.png`（512/1024，<=5MB，**严格零文字**） |
| 9:16 竖版封面 | 是 | `bjh_meta/cover_9_16.jpg`（推荐 1080×1920，<=5MB，**主体与标题严格居中 3:4 安全区 `y: 12.5%~87.5%`**） |
| 16:9 横版封面（包内配套） | 包内 | `bjh_meta/cover_16_9.jpg`（推荐 1920×1080，<=5MB，**主体与标题严格居中 4:3 安全区 `x: 12.5%~87.5%`**） |
| 封面视频压缩包 | 否 | 选填，可留空 |
| H5 应用包（`.zip`） | 是 | UTF-8 文件名、纯 ASCII、`index.html` 在根、`check_result.data` 为 `schema: 3, result: "pass", hard: 0, confirmed_by_author: true` |
| 了解渠道 & 两项承诺 | 是 | 选 `a. 百度官方赛事信息`，勾选 `参赛承诺` 与 `提交作品的内容要求` |

---

## 三、官方 `aiapp-package-check`（v15 最新版）红线速查

> 官方最新自检包固定下载链接：`https://bjh-ai-app.cdn.bcebos.com/ai-check-skill/checker/aiapp-package-check.zip`（旧地址 `v6/aiapp-package-check-6.zip` 同步覆盖）  
> 本工作区已更新至 **v15**（含多尺寸 iframe + 胶囊自动视觉预检 `scripts/visual_check.py` 与权限 4 扩展至 `indexedDB`/`caches`/`OPFS`），解压位于 `.agents/skills/aiapp-package-check/`。

### 必过硬红线
1. **包结构与编码**：`index.html` 必须在 zip 根目录（禁止多套一层文件夹）；所有路径纯 ASCII、UTF-8 编码，无中文与空格；严格离线 0 外链、0 404（含 favicon，可用 base64 PNG data-URI 图标，注意不要写含 `http://www.w3.org/2000/svg` 的 SVG `xmlns` 外链字样以免误触审计）。
2. **三视口与安全区**：
   - 手机竖屏 `390×844` (DPR 2)、矮屏 `375×667` (DPR 2)、桌面 `1280×720` (DPR 1) 均须零裁切、零撞车、零报错；
   - **底部安全区**：无条件保留 `>= 86px`（建议 `88px`），**切勿用 `min-height: 760px` 条件限定**（曾导致一批作品在 667p/720p 集体踩线）；
   - **右上平台胶囊**：统一按 `116×56` 逻辑像素严格避让（不再混用早期 `104px` 宽松口径）；
   - **竖屏全屏铺满 + Canvas 等比**：形变比 `<= 1.005`。
3. **端能力与生命周期**：
   - 禁用 WebGPU（包括先试 WebGPU 再 fallback）；
   - 禁用自定义文本输入（`<input>`/`<textarea>`/`prompt()` 等）；
   - 音频用 Web Audio，媒体禁 `autoplay` 属性（但端内允许 JS 主动发声）；
   - 监听 `visibilitychange`、`pagehide`、`window.blur`，后台必须 `cancelAnimationFrame`、清定时器、挂起 `AudioContext`（带 `.catch`）；
   - `localStorage` 必须封装 `getSafeStorage()` 安全降级，无权限时核心玩法照常可玩（发布权限最小配置 `{"appInfo":{"rights":[4]}}`）；
   - 兼容老内核 CSS：不用 `inset: 0`，不用 `html, body { touch-action: none }`（改放到 `#stage` / `canvas`）。
4. **代码洁癖与文案可抽取**：
   - 生产包严禁保留 `window.__*_DEBUG__` 调试/外挂钩子或常驻 `AnalyserNode`；
   - 界面文案须以明文字符串保留在 HTML/JS/JSON 中以便平台静态抽取送审。

### 完整交付命令模板
```powershell
$SKILL = ".agents\skills\aiapp-package-check\scripts"
$GAME  = "games\active-top8\<游戏目录>"

# 1. 静态合规扫描
python "$SKILL\check.py" $GAME

# 2. 回填横竖屏方向（portrait 或 landscape）
python "$SKILL\check.py" $GAME --set-orientation portrait

# 3. 强制 iPhone XR UA 截竖/横首帧（截完必须人工读图检查！）
python "$SKILL\screenshot.py" $GAME

# 4. 写入草案标题、简介与 3 张配套图
python "$SKILL\pack_meta.py" $GAME `
  --title "作品标题" --intro "一句话玩法简介" --source-mode scratch `
  --icon "assets\bjh-covers-icons\<目录>\icon.jpg" `
  --cover-9-16 "assets\bjh-covers-icons\<目录>\cover_9_16.jpg" `
  --cover-16-9 "assets\bjh-covers-icons\<目录>\cover_16_9.jpg"

# 5. 作者确认文案后标记 confirmed 并打包最终 UTF-8 zip
python "$SKILL\pack_meta.py" $GAME `
  --title "作品标题" --intro "一句话玩法简介" --confirmed `
  --pack-zip "submissions\<编号-名称>\<包名>.zip"

# 6. 对最终 .zip 本身再跑一次 check.py 终验（校验中央目录 UTF-8 与包根入口）
python "$SKILL\check.py" "submissions\<编号-名称>\<包名>.zip"
```

---

## 四、评委向审美与「热梗融入」方法论（历史复盘沉淀）
1. **去“塑料感”**：评委连续刷几十款 AI H5 时，最厌烦“深色圆角 DOM 卡片 + 渐变大按钮 + AI 端着写正剧（雨夜/电台/治愈鸡汤）”。优先走强物理/强 Canvas 手感、统一实体材质（宣纸/雕版/波普手账/黄铜机械/欧陆版画）与物理建模级 Web Audio。
2. **热梗要“焊进机制”，拒绝“纯台词贴片”**：
   - 反面教材：直接堆叠过气热词或做纯文字点选套壳（如《预制大学生》热梗疲劳、红海套壳）。
   - 正面标杆：《活人感大作战》（8 幕物理微操 + 破第四面墙，盲评实机 8.8 全场最高）、《拧爆死线》（2.5D 物理打螺丝 + 校园死线）、《围住高雅企鹅》（真 Minimax 围堵 + 魔性摇摆热梗）。
   - 适合孵化的 2026 近期新梗方向（见 `games/new-concepts/`）：「赛博鱼灾/打窝」（群集诱饵或找出唯一“活人感”真人）、「我要验牌！」（Meta 掀桌反作弊博弈）、「从从容容 vs 连滚带爬」（表里双态反差操作）、「不知道，我的身材很曼妙」（荒诞防御护盾）等。
   - 版权与平台红线：绝不碰具体明星/版权 IP/第三方 AI 品牌名。
