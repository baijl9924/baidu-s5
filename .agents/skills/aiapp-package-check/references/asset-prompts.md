# 配套素材生图 Prompt 规范与结构化模板

本文件用于指导 Agent 在生成 **1:1 应用图标**、**9:16 竖版封面（居中 3:4 安全区）**、**16:9 横版封面（居中 4:3 安全区）** 时拼装 Prompt，采用**「动态槽位（AI 从代码与首帧图提炼） + 固定约束（平台强写死）」**架构。

> **为什么不用固定单句模板？** 互动应用涵盖小游戏、实用工具、互动叙事、数据可视化等多种形态，固定画风词会让图标封面千篇一律。必须先从应用自身提炼视觉设定，再套入下方的构图与安全区硬约束。

---

## 0. 先填「视觉设定槽位」（从代码 + 首帧图提炼，三张图共用）

生图前先在心里（或给作者看）填好以下 6 个槽位，确保 1:1 / 9:16 / 16:9 三张图画风与配色高度统一：

| 槽位 | 含义 | 示例（某像素冒险小游戏） |
| --- | --- | --- |
| `{app_title}` | 已确认的应用标题 | 像素地牢大逃亡 |
| `{theme}` | 题材与核心玩法 | 地牢闯关动作冒险小游戏 |
| `{subject}` | 唯一核心视觉主体（人物/吉祥物/标志物） | 戴红色围巾、手举火把的勇敢像素小骑士 |
| `{scene}` | 代表性互动场景（贴合首帧图） | 神秘石砖地牢入口、发光宝箱与远处石阶 |
| `{style}` | 统一视觉画风 | 精致高饱和度 2.5D 像素插画风，柔和边缘高光 |
| `{palette}` | 主色 + 辅色 + 氛围光 | 深靛蓝背景、暖金火把高光、鲜红围巾点缀 |

**三张图的主体描述一致**：先写好一段完整的 `{subject}`，包含角色外观、服饰、配饰和关键轮廓；1:1、9:16、16:9 三条 Prompt 必须逐字复用这段描述，不要为单张图删改配饰。

---

## 1. 1:1 应用图标（`bjh_meta/icon.png`，推荐 1024×1024，最低 512×512）

**核心约束**：
- **严格禁止出现任何文字、数字、字母、标点、角标、UI 按钮或模拟圆角外框**（平台展示层会统一裁剪圆角，不要在图内再画一层圆角白边/边框）。
- 单一主体居中放大，占画面约 65%～75%，主体最外轮廓到画布四边至少保留 8% 纯背景；缩成 64×64 小图标仍一眼可辨。

### Prompt 模板（推荐中文 + 英文关键构图词）

```text
App icon design for an interactive H5 app about {theme}.
Center subject: {subject}, framed as a single bold iconic emblem/character portrait right in the center, occupying about 68% of the canvas with clean breathing margin around all four edges.
Keep at least 8% of pure background between the outermost visible part of the subject and every canvas edge; never let any part touch or leave the frame.
Art style: {style}.
Color palette & lighting: {palette}, crisp silhouette, high contrast, rich depth, polished mobile game / app store icon quality.
Full-bleed square background extending cleanly to all edges, NO rounded frame, NO outer border, NO drop-shadow card.
STRICTLY NO text, NO letters, NO numbers, NO watermark, NO logos, NO UI buttons, NO badges.
Aspect ratio 1:1.
```

---

## 2. 9:16 竖版封面（`bjh_meta/cover_9_16.png`，推荐 1080×1920，最低 720×1280）

**核心约束 — 居中 3:4 安全区（硬要求）**：
- 在 9:16 整图（如 `1080×1920`）中，平台多端卡片会按**居中 3:4**（`1080×1440`，即纵向 **12.5%～87.5%**，`y=240..1680`）裁切展示。
- **顶部 12.5% 与底部 12.5% 只能放自然延展的天空、地面、景深背景或柔和渐变**，严禁放主角头部/面部/关键身体部位、核心道具或主要标题文案。
- 默认使用**带应用标题版（模板 2B）**。图内标题必须与已确认的 `{app_title}` 逐字一致；生成后读图核对错字、乱码、多余符号和居中安全区。中文渲染失败时最多重抽 1 次，仍失败则改用下方无文字模板 2A，并提示作者封面未带标题。
- 作者明确要求无字封面时，直接使用模板 2A。

### 模板 2A：无文字纯视觉版（封面文字渲染失败或作者要求无字时使用）

```text
Vertical promotional key visual poster for an interactive H5 app about {theme}.
Composition & STRICT CENTERED 3:4 SAFE ZONE:
- Aspect ratio 9:16 (vertical).
- ALL primary subjects ({subject}) and key interactive focal points ({scene}) MUST stay strictly inside the centered 3:4 safe area (vertical band from 16% to 84% of image height, leaving at least 15% natural background headroom at the top and 15% natural foreground/ground extension at the bottom).
- The top 15% and bottom 15% bands contain ONLY seamless atmospheric background extension (sky, soft ambient glow, depth-of-field environment, ground texture) — NO faces, NO heads, NO hands, NO key objects near the top or bottom edges.
Art style: {style}.
Color palette & lighting: {palette}, cinematic lighting, crisp focal clarity, inviting sense of action and playfulness.
STRICTLY NO text, NO typography, NO watermark, NO UI controls, NO borders, NO split frames.
```

### 模板 2B：带应用标题版（默认）

```text
Vertical promotional poster for an interactive H5 app about {theme}.
Composition & STRICT CENTERED 3:4 SAFE ZONE:
- Aspect ratio 9:16 (vertical).
- Keep BOTH the main subject ({subject} in {scene}) AND the Chinese title strictly inside the centered 3:4 safe zone (vertical band from 18% to 82% of image height, horizontal margin at least 10% on left and right).
- Top 15% and bottom 15% bands are seamless natural background bleed only — nothing important placed there.
- Place the clean bold Chinese title text {app_title} in the upper-middle part of the centered 3:4 safe zone (around 20%–32% from top), high contrast with subtle drop shadow for instant readability. Render ONLY the exact characters of the title — do NOT draw any quotation marks, brackets, or decorative symbols around the text.
Art style: {style}.
Color palette & lighting: {palette}, polished mobile game key art quality.
NO extra subtitle, NO small illegible text, NO English gibberish, NO watermark, NO UI buttons, NO borders.
```

---

## 3. 16:9 横版封面（`bjh_meta/cover_16_9.png`，推荐 1920×1080，最低 1280×720）

**核心约束 — 居中 4:3 安全区（硬要求）**：
- 在 16:9 整图（如 `1920×1080`）中，平台横向推荐卡/信息流多端会按**居中 4:3**（`1440×1080`，即横向 **12.5%～87.5%**，`x=240..1680`）裁切展示。
- **左侧 12.5% 与右侧 12.5% 只能放自然延展的环境光、天空、景深背景或场景延续**，严禁放主角面部/身体主体、关键道具或主要标题文案。
- 默认使用**带应用标题版（模板 3B）**；标题与已确认的 `{app_title}` 逐字一致，标题和主体都留在居中 4:3 安全区及左右内缩边距内。中文渲染失败时最多重抽 1 次，仍失败改用无文字模板 3A，并提示作者封面未带标题。作者明确要求无字时直接使用 3A。

### 模板 3A：无文字纯视觉版（封面文字渲染失败或作者要求无字时使用）

```text
Horizontal widescreen promotional key visual banner for an interactive H5 app about {theme}.
Composition & STRICT CENTERED 4:3 SAFE ZONE:
- Aspect ratio 16:9 (horizontal widescreen).
- ALL primary subjects ({subject}) and key interactive scene focal points ({scene}) MUST stay strictly inside the centered 4:3 safe area (horizontal band from 16% to 84% of image width, leaving at least 15% seamless environmental background bleed on both the far left and far right edges, plus 8% clean top/bottom breathing margin).
- The far-left 15% and far-right 15% strips contain ONLY natural atmospheric scenery extension (sky, lighting rays, blurred terrain, environmental backdrop) — NO faces, NO characters, NO key props near the left or right edges.
Art style: {style}, matching the exact same visual world and character design as the icon and vertical poster.
Color palette & lighting: {palette}, rich depth, cinematic atmosphere, high visual clarity even at small feed card size.
STRICTLY NO text, NO typography, NO watermark, NO UI overlays, NO borders.
```

### 模板 3B：带应用标题版（默认）

```text
Horizontal widescreen promotional banner for an interactive H5 app about {theme}.
Composition & STRICT CENTERED 4:3 SAFE ZONE:
- Aspect ratio 16:9 (horizontal widescreen).
- Keep BOTH the main subject ({subject} in {scene}) AND the Chinese title strictly inside the centered 4:3 safe zone (horizontal band from 16% to 84% of image width, vertical margin at least 10% top and bottom).
- Far-left 15% and far-right 15% strips are seamless natural background extension only — nothing important placed there.
- Inside the centered 4:3 safe area, arrange a balanced composition: main character/scene focal subject on one side (around 52%–80% width) and clean breathing space on the other side (around 18%–48% width) for the crisp bold Chinese title text {app_title} with high contrast. Render ONLY the exact characters of the title — do NOT draw any quotation marks, brackets, or decorative symbols around the text.
Art style: {style}, consistent with the icon and vertical poster.
Color palette & lighting: {palette}.
NO tiny body text, NO gibberish characters, NO watermark, NO UI controls, NO borders.
```

---

## 4. 生成后的视觉复核清单（AI 必须读图核对）

每张生成完成后，必须真实看图核对以下各项；内容、构图或一致性问题最多重抽 1 次，仍不通过请按下方规则退回无字封面或请作者替换：

1. **1:1 图标**：是否**绝对无文字**、无多余圆角边框、主体居中且缩略后轮廓清晰。
2. **9:16 居中 3:4 安全区**：必须执行 `pack_meta.py --check-safe-zone <9:16图> --safe-zone-out /tmp/check_3_4.png` 裁出居中 3:4 图并打开查看——确认主角头部/核心元素与标题完全留在 3:4 内，无半截切头/切字；标题与 `{app_title}` 逐字一致，无错字、乱码、多余引号或符号。不合格时最多重抽 1 次；中文标题仍失败则退回 2A 无字版并说明。
3. **16:9 居中 4:3 安全区**：必须执行 `pack_meta.py --check-safe-zone <16:9图> --safe-zone-out /tmp/check_4_3.png` 裁出居中 4:3 图并打开查看——确认主角与标题完全留在 4:3 内，左右裁掉各 12.5% 后无半截切人/切字；标题与 `{app_title}` 逐字一致，无错字、乱码、多余引号或符号。不合格时最多重抽 1 次；中文标题仍失败则退回 3A 无字版并说明。
4. **画风一致性**：三张图是否属于同一个应用世界观（配色、角色形象、画风不要割裂）。
5. **合规底线**：无乱码字、无多余引号/括号、无水印/第三方平台角标、无违规敏感画面。
