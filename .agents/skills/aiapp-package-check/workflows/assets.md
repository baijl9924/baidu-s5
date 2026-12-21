# 阶段 ③④：配套素材生成与 `check_result.data` 落盘工作流

> 所有配套素材均为**非阻塞补充项**：任一项缺失、作者跳过、工具不可用，只将对应项标为 `missing`（不合规格或首帧未就绪标 `invalid`），**绝不阻止应用代码包上传**。

---

## 1. 先截首帧图（强制 iPhone XR 手机 UA + 加载完成态 + 白屏/黑屏检测）

先跑首帧图有两个作用：一是作为随包回传的竖/横屏首帧素材，二是在后面判断横竖屏、生图取色或兜底合成时都能直接复用真实游戏画面。

```bash
python3 <skill_dir>/scripts/screenshot.py <包目录或zip路径>
```

执行后核对 5 件事：
1. **iPhone XR 手机 UA 校验**：脚本已内置固定模拟 iPhone XR（`iPhone OS 17_0` Mobile Safari、`platform: "iPhone"`、`mobile: true`、`maxTouchPoints: 5`、竖屏 `414×896@2x`→`828×1792`、横屏 `896×414@2x`→`1792×828`），确保响应式 H5 走真机移动端布局。
2. **加载完成判定与白屏/黑屏/启动失败检测**：脚本自动经历 4 重就绪判定（`load` 事件、网络空闲 ≥1.5s、无 loading/progress 提示层、首屏画面连续稳定或动画渲染满 3s）+ 像素级纯白/纯黑/单色空屏检测；页面明确显示启动失败且主画面未出现时也判失败（普通警告不影响主画面时不判失败）。若超时未加载完成、检出白屏/黑屏或启动失败，脚本自动返回退出码 `2`，对应首帧标 `status: "invalid"` 并写入 `reason`。
   极简页面（纯色底 + 少量文案）像素上接近单色，脚本会先看页面有没有可见文案，有就按已加载处理；作者确认画面没问题仍被拦住时，加 `--accept-blank` 放行（输出里会打印说明）。
   每张首帧 PNG 内嵌该方向截图时的加载判定；先截图后自检、删除原报告后复检、重新打包都不会把未加载完成/启动失败的首帧洗成 `ok`。缺少截图判定时也不能仅凭图片存在判可用，只能重跑 `screenshot.py`。横竖屏分别判断，修复后重截对应方向即可恢复 `ok`。
3. **AI 读图复核（兜住 Canvas 自绘 loading）**：脚本无法靠 DOM 识别纯 Canvas 内部自绘的进度条，因此截完后 **必须用读图能力查看 `bjh_meta/first_screen_portrait.png` 和 `bjh_meta/first_screen_landscape.png`**，确认：
   - 不是白屏、黑屏、花屏、启动失败页或仍在 Loading/启动页/骨架屏（若仍在加载，适当加大 `--wait 8` / `--timeout 45` 重截；仍卡死或启动失败则退回排查代码）；
   - 没有控制台报错、404 断图或被截断的按钮；
   - 顺手核定应用横竖屏方向，若尚未回填 `orientation` 或判断有变化，调用：
     ```bash
     python3 <skill_dir>/scripts/check.py <包目录或zip路径> --set-orientation <portrait|landscape|both>
     ```
4. **首帧图默认落盘位置**：`bjh_meta/first_screen_portrait.png` 与 `bjh_meta/first_screen_landscape.png`，同时 `screenshot.py` 会自动把元数据同步进 `check_result.data`（schema 3）。首帧无效时不得用于兜底合成图标或封面。
5. 若本机没装 Chrome/Chromium 或作者跳过截屏：直接提示跳过原因，保持 `first_frame_*` 为 `missing`，继续后续步骤，**不阻塞交付**。

---

## 2. 生成基础文案（`title` + `intro`）

从应用代码（`index.html` `<title>`、主标题 DOM、玩法入口文案）和首帧图自动归纳，起草一份给作者确认：

- **标题 `title`**：建议 **≤15 字**，突出玩法与趣味，不带“测试版/demo/v1”等内部词；
- **简介 `intro`**：建议 **≤20 字**，一句话说清“玩什么 + 怎么玩”。

把草案和下方素材方案**合并成 1 次简短确认**问作者（不要分三轮反复打扰）：
- 确认或修改标题与简介；
- 确认 1:1 / 9:16 / 16:9 三张图怎么来（已有图 / AI 生成 / Chrome 兜底合成 / 跳过）。

**确认状态规则**：标题或简介任一内容变化，整组文案自动恢复“待确认”；此时单独重新展示最新标题和简介，作者明确确认后才带 `--confirmed` 写回。仅复检、重打包或换图时原确认状态不变。

---

## 3. 1:1 图标 / 9:16 竖版封面 / 16:9 横版封面（分级降级）

三张图规格硬指标：

| 素材 | `assets` key | 包内文件 | 比例与推荐分辨率 | 体积上限 | 安全区 / 特殊约束 |
| --- | --- | --- | --- | --- | --- |
| 1:1 图标 | `icon` | `bjh_meta/icon.png`（或 `.jpg`） | 1:1，建议 `1024×1024`（最低 `512×512`） | ≤5MB | **严格禁字**（不放任何文字/角标/边框，居中单体主视觉，四周留足呼吸空间） |
| 9:16 竖版封面 | `cover_9_16` | `bjh_meta/cover_9_16.png`（或 `.jpg`） | 9:16，建议 `1080×1920`（最低 `720×1280`） | ≤5MB | **居中 3:4 安全区**（`y: 12.5%～87.5%`，1080×1920 中即 `y=240..1680`）；主角、核心画面与主要文案绝不能越出安全区，上下各 12.5% 只留自然背景延展 |
| 16:9 横版封面 | `cover_16_9` | `bjh_meta/cover_16_9.png`（或 `.jpg`） | 16:9，建议 `1920×1080`（最低 `1280×720`） | ≤5MB | **居中 4:3 安全区**（`x: 12.5%～87.5%`，1920×1080 中即 `x=240..1680`）；主角、核心画面与主要文案绝不能越出安全区，左右各 12.5% 只留自然背景延展 |

### 分级处理路径

- **路径 A：作者已有现成图片**
  直接传给 `pack_meta.py --icon ... --cover-9-16 ... --cover-16-9 ... --source user`，由脚本核验格式、比例、分辨率与体积；随后仍须读图确认 1:1 图标不带标题/按钮文字/分数且 64px 可辨，不合格时不要当作可用图，可用 `--reject-asset icon="原因"` 标记或提示补图。
- **路径 B：当前 Agent 环境具备生图能力（推荐）**
  1. 先读取 `references/asset-prompts.md`，从已确认标题、代码与首帧图提炼应用视觉设定槽位（主题、主角/视觉主体、画风、配色、氛围、一句话场景）；**三张 Prompt 逐字复用同一段完整主体描述（包括服饰和配饰）**。
  2. 分别生成 1:1 图标、9:16 竖版封面（套用居中 3:4 安全区约束）、16:9 横版封面（套用居中 4:3 安全区约束）。图标使用无字模板；两张封面默认使用带已确认应用标题的模板 2B / 3B。
  3. **必须读图复核（不可跳过）**：
     - 1:1 图标：确认**零文字**（无标题、按钮文字、分数、角标）、居中饱满、缩到 64×64 依然一眼可辨；若不合格，用 `pack_meta.py <包> --reject-asset icon="图标含界面文字"` 标记无效并提示补图，不影响首帧和封面。
     - 9:16 竖版封面：标题必须与已确认应用标题逐字一致，无错字、乱码或多余符号；运行安全区裁切自检，并**打开原图 + 居中 3:4 裁切图一起看**，确认主体与标题完全在居中 3:4 框内、没有被上下切掉头/脚/文字：
       ```bash
       python3 <skill_dir>/scripts/pack_meta.py --check-safe-zone /tmp/cover_9_16.png --safe-zone-out /tmp/cover_9_16_3_4_check.png
       ```
     - 16:9 横版封面：标题必须与已确认应用标题逐字一致，无错字、乱码或多余符号；运行安全区裁切自检，并**打开原图 + 居中 4:3 裁切图一起看**，确认主体与标题完全在居中 4:3 框内、没有被左右切掉角色或标题文字：
       ```bash
       python3 <skill_dir>/scripts/pack_meta.py --check-safe-zone /tmp/cover_16_9.png --safe-zone-out /tmp/cover_16_9_4_3_check.png
       ```
       （注：安全区裁切自检图只放在 `/tmp/` 用来看，**不要打进代码包**；`--check-safe-zone` 默认竖图裁居中 `3:4`、横图裁居中 `4:3`，也可用 `--safe-zone-ratio 3:4|4:3` 显式指定。）
     - 如发现安全区越界、封面标题错误或缺失、文字畸形或画风跑偏，最多重抽 1 次；中文标题重试后仍错误时，竖版退回模板 2A、横版退回模板 3A，并在交付摘要说明封面未带标题；其他问题仍不合格时请作者替换。
  4. **生图调用失败的降级**：接口报错（包括 5xx）、超时或没有返回图片时，最多重试 1 次。重试仍失败后，不再持续重试、不阻塞后续流程；可输出按槽位填好的三条 Prompt 供作者外部生成、转路径 C 用有效首帧兜底，或把未生成项标 `missing`。在交付摘要说明哪些素材未生成及失败原因。
- **路径 C：当前环境没有生图工具，或路径 B 重试后仍失败**
  给作者 3 选 1：
  1. **Chrome 兜底合成**（推荐零门槛）：至少有一个有效首帧时才做自动合成。图标优先使用包内可独立使用的透明主体素材（默认自动选一个，建议读图后用 `--icon-asset <包内相对路径>` 指定最能代表应用的）；素材可见主体会居中放大到约 70%。底色默认从有效首帧提取主色生成同色系渐变；首帧无可用主色时改用中性渐变，也可用 `--icon-bg '#RRGGBB'` 指定。读图复核 64px 效果与禁字。没有独立素材时，读首帧确定主体 1:1 裁剪框后用 `--icon-crop x0,y0,x1,y1 [--icon-frame portrait|landscape]` 从有效首帧裁剪；必须避开标题、按钮文字、分数。无法确认干净主体时**不要硬裁**，跳过图标并提示作者补图。封面使用有效首帧生成，严格遵守 9:16 居中 3:4、16:9 居中 4:3 安全区，并排入已确认应用标题。无效首帧不得用于任何兜底图；两张首帧都无效时跳过所有兜底合成，已有作者成品图仍可保留。合成图均为 `source: "composed"`，会记录依赖首帧/素材并在来源变化后自动作废；
  2. **输出可直接复制的 3 条 Prompt**：按 `references/asset-prompts.md` 填完槽位后打印给作者；提示词含默认带标题的两个封面模板，作者用外部生图工具生成后交给 `pack_meta.py` 写入；
  3. **全部跳过**：对应项在 `check_result.data` 保持 `status: "missing"`，直接放行交付。摘要中说明跳过原因。

---

## 4. 写入 `bjh_meta/` 与 `check_result.data`（schema 3）

### 4.1 写入已有图 / AI 生图

```bash
python3 <skill_dir>/scripts/pack_meta.py <包目录或zip路径> \
  --title "<标题草案>" \
  --intro "<简介草案>" \
  --source-mode <scratch|adapt|existing> \
  --icon /tmp/icon.png \
  --cover-9-16 /tmp/cover_9_16.png \
  --cover-16-9 /tmp/cover_16_9.png \
  --source generated

# 作者确认最新标题和简介后再标记；文案变化会重置为待确认
python3 <skill_dir>/scripts/pack_meta.py <包目录或zip路径> \
  --title "<已确认标题>" --intro "<已确认简介>" --confirmed
```

### 4.2 无生图工具时一键兜底合成

```bash
python3 <skill_dir>/scripts/pack_meta.py <包目录或zip路径> \
  --title "<标题草案>" \
  --intro "<简介草案>" \
  --source-mode <scratch|adapt|existing> \
  --compose-fallback
```

如需指定兜底图标来源，可追加 `--icon-asset <包内素材>` 或 `--icon-crop x0,y0,x1,y1 --icon-frame <portrait|landscape>`，并用 `--icon-bg '#RRGGBB'` 指定同色系底色；读图复核不合格时用 `--reject-asset icon="原因"` 标记为 invalid。

### 4.3 目录模式最终打包成可上传 `.zip`

如果前面一直是在目录里开发和调试，最后加上 `--pack-zip` 一步打成干净的 UTF-8 zip（自动排除 `.DS_Store` / `.git` / `node_modules` 等，自动包含 `bjh_meta/` 与 `check_result.data`）：

```bash
python3 <skill_dir>/scripts/pack_meta.py <包目录> --pack-zip
```

默认输出到包目录旁，例如 `myapp/` → `myapp.zip`，同名已存在则依次用 `myapp-1.zip`、`myapp-2.zip`。作者指定位置时用 `--pack-zip /path/to/out.zip`。即使输出在包内，也只排除本次目标和临时 ZIP，其他 ZIP 资源会保留；历史交付包请放在应用目录外。

---

## 5. 交付前最终核对清单

交付前确认以下 4 项全部满足：
1. **重跑终验**（如果生成素材后又动过代码，或打出了新 `.zip`）：
   ```bash
   python3 <skill_dir>/scripts/check.py <最终包目录或zip>
   ```
   确认 `hard == 0`、`orientation` 已确定、`bjh_meta/` 素材状态符合预期且 `package.digest` 与当前代码完全匹配。
2. **`check_result.data` 结构检查**：
   - `schema: 3`
   - `result.hard: 0`
   - `meta` 含 `title` / `intro` / `source_mode` / `confirmed_by_author`；文案刚变化时必须为待确认
   - `assets` 含 `icon` / `cover_9_16`（带 `safe_zone: "3:4_center"`） / `cover_16_9`（带 `safe_zone: "4:3_center"`） / `first_frame_portrait` / `first_frame_landscape` 五项；无效首帧不得被合成图引用，图标需无文字
   - 无任何 `data:image/...;base64,...` 字段
3. **向作者汇报简洁交付摘要**：
   - 最终交付路径（目录或 `.zip`）与包体大小；
   - 合规状态（硬报错 0、软提示条目、已确认的横竖屏方向）；
   - 配套素材回传状态表（5 张图各自是 `ok` / `invalid` / `missing` 及来源，标题与简介文案）。
