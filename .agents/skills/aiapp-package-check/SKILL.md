---
name: aiapp-package-check
description: >-
  百家号 AI 互动应用一站式交付 Skill：① 轻量制作（分流 + 3 步对齐、带容器红线写代码、本机 Chrome 断外网自查）；
  ② 自动化视觉预检（多尺寸、加载页、遮挡、热区和裁切）、代码包规范校验（入口 index.html、子目录重复入口、zip 加密、包体与单文件上限、路径与文件名 ASCII/UTF-8、
  压缩方法与条目数、相对引用、文案可抽取、夹带文件、自定义输入入口、媒体真实格式、端内不可用 API（含 WebGPU）、交互规范
  （媒体禁 autoplay、视频 playsinline 同层播放、viewport 不许缩放、横竖屏安全区与胶囊避让、长按选中、
  竖屏全屏铺满、声音用 Web Audio、首屏加载）、素材内联与重复、视频规格与字幕编码）；
  ③ 配套素材生成（标题/简介、1:1 图标、9:16 竖版封面含居中 3:4 安全区、16:9 横版封面含居中 4:3 安全区、
  iPhone XR 手机 UA 的竖/横屏加载完成态首帧图，支持已有图校验、生图模板、Chrome 兜底合成或跳过，均不阻塞上传）；
  ④ 统一落盘到包内 bjh_meta/ 并写 check_result.data（schema 3，向后兼容 schema 2）。
  当用户说"从零做一个互动应用"、"把这个 H5 改成百家号互动应用"、"检查我的代码包"、"帮我截首屏图"、
  "生成 1:1／9:16／16:9 配套图"、"补标题简介"、"打包上传"、"交付前自检"、"包能不能提交"、
  "平台说我的包打不开"、"包解压失败"、"文案抽不到"、"能不能让用户输入名字"、"这个 API 端内能不能用"、
  "游戏卡在加载页进不去"、"游戏在百度 App 里卡死／没有响应"、"视频自动全屏了"、"被返回按钮挡住"、
  "顶部被状态栏／灵动岛挡住"、"被右上胶囊挡住"、"视频要什么规格"、"视频拖不了进度条"、
  "首屏加载慢／白屏很久"、"切到后台还在响"、"用 audio 标签播声音行不行"、"画面有黑边／被裁"、
  "页面能被放大"、"自检工具是不是最新版"，或给出一个 H5／小游戏／互动剧代码包目录或 zip 时使用。
---

# 百家号 AI 互动应用：制作 → 校验 → 配套素材 → 封包

把「做应用 → 规范校验 → 配套素材 → 统一落盘封包」串成一个入口。最终产出可直接上传平台的单个代码包（目录或 `.zip`），包根带 `check_result.data`（schema 3），配套图片统一放在 `bjh_meta/` 下供入库自动回传。

> **非阻塞原则**：标题、简介、1:1 图标、9:16／16:9 封面、首帧图都属于补充项。缺失或本机缺少 Chrome／生图工具时，只在 `check_result.data` 里标 `missing`（不合格或首帧未就绪标 `invalid`），**不阻塞代码包校验通过与上传**。

---

## 0. 先分流

| 场景 | 触发信号 | 走哪条路 |
| --- | --- | --- |
| 从零新建 / 改造 | 「帮我做一个…」「把这个 H5 改成百家号互动应用」 | ① → ② → ③ → ④ |
| 已有代码包 / zip | 给出目录或 zip，要求检查、补素材、截首帧、准备上传 | 跳过 ①，走 ② → ③ → ④ |
| 单项任务 | 只查合规 / 只截首帧 / 只生成封面 / 只写标题简介 | 只做对应阶段，完成后刷新 `check_result.data` |

按阶段读文档，不要一次把所有 reference 全读进来：

制作、改造与验包均须执行 `references/permission-preflight.md`：核对最小权限，并验证权限全关时仍能进入、操作和完成核心玩法；静态通过不能代替这一步。

- ① 制作 → `workflows/build.md` + `references/dev-guidelines.md`
- ② 校验 → `workflows/check.md` + 按需查 `references/package-spec.md` / `interaction-rules.md` / `device-capabilities.md` / `security-redlines.md` / `text-extractability.md`
- ③④ 素材与落盘 → `workflows/assets.md` + `references/asset-prompts.md`

## 1. 四步总览

1. **① 制作**（仅新建 / 改造）：最多 1 轮确认核心玩法、横竖屏、视觉风格 → 带容器红线和性能预算写代码（手机触控与桌面试玩都可用）→ 本机 Chrome 断外网检查手机首帧，并实际验证桌面窗口可玩。
2. **② 校验**：跑 `scripts/check.py`，把所有 `hard`、`external_network.hit`、`custom_input.hit` 清零；人工核对端能力、回填横竖屏，再按 §2.4 执行视觉预检。
3. **③ 配套素材**：`scripts/screenshot.py` 截竖/横首帧；起草标题/简介；1:1、9:16、16:9 三张图按「已有图 → 生图模板 → Chrome 兜底 → 跳过」分级产出。
4. **④ 落盘封包**：`scripts/pack_meta.py` 把文案和三张图写入 `bjh_meta/`、刷新 `check_result.data`（schema 3），需要时 `--pack-zip` 出最终 zip。

## 2. ② 校验（所有入口都走）

### 2.1 跑脚本拿基础结论

```bash
python3 <SKILL_DIR>/scripts/check.py <代码包.zip>      # 全量 + 文件名编码、压缩方法、是否加密、入口位置
python3 <SKILL_DIR>/scripts/check.py <代码包目录>      # 结构、相对引用、文案、安全项
```

**拿到 zip 就直接跑 zip**：文件名的原始编码只有在 zip 里看得到，解压后已被操作系统解码过，是 GBK 还是 UTF-8 就查不出来了——而非 UTF-8 的名字会让平台侧整包解压失败。zip 模式先读中央目录查这些，结构没硬性问题再解压到临时目录跑全量检查，最后把结果文件覆盖写回包里。结构就不合规时会停在那一步，不会动原包。

零依赖，只用标准库。退出码：0 全通过、1 有硬性问题、2 只有建议项。没有 Python 时按各 reference 末尾的自检清单逐条人工核对——**不能因为脚本跑不起来就跳过检查**。

脚本输出开头会打印「自检工具最新版本」，在给作者的结论**最前面**原样转告这个版本号和固定下载链接，建议拿最新版重新检查；本次结果照常给出，版本提示不影响退出码。跑不了脚本时手动查 `https://bjh-ai-app.cdn.bcebos.com/ai-check-skill/latest.json`，下载地址固定为 `https://bjh-ai-app.cdn.bcebos.com/ai-check-skill/checker/aiapp-package-check.zip`，不带参数。

### 2.2 按 reference 核对

1. **包结构与交付规范** — [package-spec.md](references/package-spec.md)：入口位置与命名、打包方式、文件名编码、压缩方法、体积与单文件上限、相对引用、素材格式与视频规格。这些是硬性项，不过就上不了线。
2. **文案可抽取性** — [text-extractability.md](references/text-extractability.md)：平台要从包里静态抽取可见文案送审，抽不到会影响过审。
3. **安全红线** — [security-redlines.md](references/security-redlines.md)：外呼、动态执行代码、调原生能力、夹带代码、后缀与真实格式不符、自定义输入入口。
4. **端能力** — [device-capabilities.md](references/device-capabilities.md)：按文中的 grep 模式扫不可用 API。脚本只覆盖部分规则，仍须单独扫。Emscripten／SDL2 导出的游戏另按 §5.9 查 Gamepad 兜底，WebGL2 引擎包按 §5.10 查格式查询与渲染内存。
   按 §5.11 核对引擎后端：禁止启用 WebGPU（E15），包括先尝试 WebGPU 再回退的配置。保留正常 WebGL / WebGL2 渲染。
5. **交互规范** — [interaction-rules.md](references/interaction-rules.md)：媒体禁 `autoplay`、视频 `playsinline` + `t7-video-player-type="h5"`、viewport 固定写法、横竖屏安全区与右上端胶囊避让、背景铺满、声音用 Web Audio 且随页面显隐、长按选中、返回行为、首屏加载。
   **端内允许 JS 直接播放声音，不需要用户交互**；不得把未经点击的播放判为违规，也不要要求作者加「点击开启声音」。禁 `autoplay` 属性不等于禁 JS 主动播放。
   安全区线索的有无都不能直接判定视觉通过／违规；按 I4 分方向核对：竖屏按主／次区与 17／12／27pt，横屏按单一安全区与右上缺口，不套用竖屏间距。静态判不出的遮挡、铺满、手势冲突、切后台是否停声，须真机确认。

### 2.3 判横竖屏并回填

`check_result.data` 会跟着包交付，平台靠它知道包自检过没有。`external_network`／`custom_input`／`audio` 由脚本自动判，不用回填。

横竖屏静态扫不准，脚本只把证据记在 `orientation.evidence`、`value` 留 `unknown`，**由你读代码判**：看设计尺寸哪边长、舞台怎么铺、有没有「请旋转手机」提示层、`rotate(90deg)` 转的是整个舞台还是某个元素、引擎配置里的 `screenMode`。判完回填（不重跑扫描，目录和 zip 都行）：

```bash
python3 <SKILL_DIR>/scripts/check.py <代码包目录|代码包.zip> --set-orientation portrait   # 或 landscape
```

看不出来就问作者一句，别硬猜；作者也说不清就留 `unknown`。回填后再裸跑不会把结论冲掉。

### 2.4 自动化视觉预检

整体验包、UI 适配检查及布局修改后，入口可运行且安全检查通过时，按 [视觉预检](references/visual-check.md) 运行 `python3 scripts/visual_check.py <包> --out <包外新目录>`。只要求静态扫描或单独制作素材时可跳过。首次下载 SDK 组件前确认 SDK 许可和安装授权。默认从腾讯应用宝下载百度 App 64 位版，在专用模拟器校验并安装后尝试 Talos 采样，再用系统 WebView 检查横竖屏。下载、验签或架构检查失败时报告具体原因并继续 WebView，不自动改用开发版。模拟器不可用时自动降级到 Chrome 父页面胶囊 + 应用 iframe，说明原因，无需等待真机。用户授权真机检测且有 ADB 设备时加 `--adb`。报告中分别列出静态结果、各尺寸与交互路径、确认的问题、待复核和未覆盖项。必须看图核实加载过渡、滚动区域、Canvas 内部和设备截图。不可用静态 pass 或没有几何告警代替视觉通过。

## 3. ① 制作（仅新建 / 改造）

详见 `workflows/build.md`，定位是给外部作者的 3 步极简骨架，不绑死引擎。手机横竖屏首帧用于检查移动端显示；新建的应用还要单独在桌面浏览器验证画布可见并实际可玩：

1. **极简对齐（最多 1 轮）**：核心玩法一句话、横屏还是竖屏、视觉风格。作者已说清就直接跳过；模糊就给 2–3 个一句话方向单选。
2. **带约束编码**：写代码前守住 `references/dev-guidelines.md` 里的容器红线（离线、viewport 六项、安全区按 I4 分横竖屏、Web Audio + `visibilitychange`、禁 `autoplay`、视频三属性、禁自定义输入、端内不可用 API/WebGPU）与兼容/WebGL 预算。
3. **断外网跑通自查**：用 `scripts/screenshot.py` 断外网检查手机横竖屏首帧，确认无控制台报错、无 404、无白屏/卡 loading；再在普通桌面浏览器窗口确认游戏主体可见、未被方向提示隐藏，并用鼠标或键盘完成核心操作，再进 ②。

## 4. ③ 配套素材

详见 `workflows/assets.md` 与 `references/asset-prompts.md`。素材清单（全部非阻塞）：

| 分类 | `check_result.data` 字段 | 包内路径 | 规格 |
| --- | --- | --- | --- |
| 基础文案 | `meta.title` / `meta.intro` | 仅落 `data` | 标题建议 ≤15 字、简介建议 ≤20 字，AI 起草后请作者确认 |
| 1:1 图标 | `assets.icon` | `bjh_meta/icon.png`（或 `.jpg`） | 1:1，建议 512×512 或 1024×1024，≤5MB，**严格禁字** |
| 9:16 竖版封面 | `assets.cover_9_16` | `bjh_meta/cover_9_16.png`（或 `.jpg`） | 9:16，建议 1080×1920（最低 720×1280），≤5MB，**强制居中 3:4 安全区（y: 12.5%～87.5%）** |
| 16:9 横版封面 | `assets.cover_16_9` | `bjh_meta/cover_16_9.png`（或 `.jpg`） | 16:9，建议 1920×1080（最低 1280×720），≤5MB，**强制居中 4:3 安全区（x: 12.5%～87.5%）** |
| 竖屏首帧图 | `assets.first_frame_portrait` | `bjh_meta/first_screen_portrait.png` | iPhone XR 手机 UA，828×1792，**必须加载完成态** |
| 横屏首帧图 | `assets.first_frame_landscape` | `bjh_meta/first_screen_landscape.png` | iPhone XR 手机 UA，1792×828，**必须加载完成态** |

**截首帧图**（细则见 package-spec §10）：

```bash
python3 <SKILL_DIR>/scripts/screenshot.py <代码包目录|代码包.zip>
```

会按 iPhone XR 竖屏 414×896、横屏 896×414（DPR 2）各全新加载一次，等 load、网络空闲、加载提示消失、画面稳定后截图，写进 `bjh_meta/` 并同步 `check_result.data`；超时、检出白屏/黑屏，或页面明确显示启动失败且主画面未出现时，对应方向标 `invalid` 并返回退出码 2。每张首帧 PNG 内嵌逐方向加载判定，后续 `check.py` 即使找不到原报告也不会把未确认图片判成 `ok`。极简页面（纯色底 + 少量文案）像素上接近单色，脚本会先看页面有没有可见文案，有就按已加载处理；作者确认画面没问题仍被拦时加 `--accept-blank` 放行。**截完必须用 Read 看两张图**（canvas 里的进度条脚本看不出来），是进度条/加载页/启动失败/白屏就加 `--wait 10` 重拍，最多 2 次；仍不行就把脚本打印的报错和 404 告诉作者。横屏图是「请旋转手机」属正常，不用重拍。

**三张生图素材**分级处理：
1. 作者已有图 → 交给 `pack_meta.py` 校验尺寸比例后写入；
2. 环境有生图工具 → 按 `references/asset-prompts.md` 填槽生成（封面默认带已确认标题）→ **读图复核**（图标零文字；封面标题逐字一致；9:16 裁居中 3:4、16:9 裁居中 4:3 检查主体与标题不出区）。生图报错、超时或无图最多重试 1 次；仍失败时输出 3 条已填 Prompt、转 Chrome 兜底或标 `missing`，说明原因后继续交付；
3. 无生图工具，或重试后仍失败 → 有有效首帧时可用 `--compose-fallback` 由本机 Chrome 兜底：图标优先用包内独立主体素材（可见主体居中放大到约 70%，底色默认从有效首帧取主色），无素材时按主体裁剪；封面使用已确认标题。无有效首帧时跳过所有自动合成，不影响已有作者成品图，无法确认干净主体就跳过图标；也可以输出三条现成 Prompt 给作者外部生图，或跳过标 `missing` 并说明原因。

## 5. ④ 落盘 + 封包

```bash
# 先写入标题/简介草案和图片（先不要带 --confirmed）
python3 <SKILL_DIR>/scripts/pack_meta.py <包目录或zip路径> \
  --title "应用标题" --intro "一句话玩法简介" --source-mode scratch \
  --icon /path/icon.png --cover-9-16 /path/cover_9_16.png --cover-16-9 /path/cover_16_9.png

# 向作者确认最新标题和简介后，再标记已确认（文案变化会自动重置为待确认）
python3 <SKILL_DIR>/scripts/pack_meta.py <包目录或zip路径> \
  --title "应用标题" --intro "一句话玩法简介" --confirmed

# 需要最终 zip 时，默认放在包目录旁，也可在 --pack-zip 后指定输出路径
python3 <SKILL_DIR>/scripts/pack_meta.py <包目录> --pack-zip
```

**交付前铁律**
- `bjh_meta/` 不计入应用本体文件数、体积和 `package.digest`，所以先生成素材还是先校验，digest 都一致；但**只要又改过应用代码，必须重跑 `check.py`** 刷新 digest。
- `check.py` 重跑会保留 `check_result.data` 里已写好的 `meta`／`assets`，不会把素材冲掉。
- **严禁把图片 Base64 塞进 `check_result.data`**：图片以独立文件放在 `bjh_meta/`，`data` 里只存相对路径、宽高、大小和 `md5`。
- 交付摘要里给出最终路径、包体大小、`hard` 数、横竖屏方向、5 张素材各自 `ok`／`invalid`／`missing` 及来源、标题与简介。

## Reference

| 文档 | 何时读 |
| --- | --- |
| [workflows/build.md](workflows/build.md) | 从零新建或改造应用 |
| [workflows/check.md](workflows/check.md) | 规范校验阶段 |
| [workflows/assets.md](workflows/assets.md) | 配套素材与落盘封包 |
| [dev-guidelines.md](references/dev-guidelines.md) | 写代码前，容器红线与性能预算 |
| [asset-prompts.md](references/asset-prompts.md) | 生成 1:1／9:16／16:9 三张图时 |
| [package-spec.md](references/package-spec.md) | 判定包结构、入口、路径、编码、压缩、体积、引用；素材内联／重复、视频规格、faststart、字幕；截首屏图 |
| [text-extractability.md](references/text-extractability.md) | 脚本报"抽不到文案"，或评估送审文本覆盖时 |
| [security-redlines.md](references/security-redlines.md) | 脚本报外呼／eval／原生调用／夹带代码／后缀不符／自定义输入时 |
| [device-capabilities.md](references/device-capabilities.md) | 扫不可用端能力、给替代写法；引擎包端内卡加载页；脚本报 WebGPU 或 WebGL 引擎查询格式能力时 |
| [interaction-rules.md](references/interaction-rules.md) | 查 autoplay、同层播放、viewport、安全区与胶囊避让、手势冲突、返回劫持、竖屏适配、背景铺满、声音与首屏加载时 |

## 输出怎么给作者

分两段，**硬性在前**；脚本提示了新版本时，更新提示放在最前面（没有就不提）：

```
自检工具最新版本 vN，如非最新请下载后重新检查：
  https://bjh-ai-app.cdn.bcebos.com/ai-check-skill/checker/aiapp-package-check.zip

必须改（N 项）
  1. 入口文件不在包根：当前在 04_H5应用包/site/index.html
     → 进入 site/ 目录，压缩「当前目录下的内容」，不要压缩 site 这个文件夹本身

  2. 3 个名字不是 UTF-8 编码：第14集A.mp4、背景图.png、主线
     → 平台解压不支持非 UTF-8 的文件名，整包会解压失败；改成纯 ASCII 后重新压

  3. 2 个名字含中文或空格：第14集A.mp4、背景图.png
     → 改成纯 ASCII，例如 ep14a.mp4、bg.png

建议改（M 项）
  1. 抽不到页面文案（中文字符 0）
     → 把界面文案以字符串形式放在 js/json 里，或单独提供 srt 字幕
```

每条都要有**具体路径**和**该改成什么**，不要只说"不符合规范"。报「含中文的名字」时按名字去重，不要按文件数——一个中文外层目录会让包里每个文件都命中。

静态检查通过时附统计（文件数、体积、抽到的文案条数），并区分尚待真机确认的视觉／交互项；这些项也确认通过后才能说"可以交付"，不能仅因退出码为 0 就宣称安全区合规。

## 一条要提醒作者的

**本地浏览器直接打开 `index.html` 跑通，不代表上线后正常。** 端内 WebView 和桌面浏览器不一致（最典型的是路径大小写：本地不区分、线上区分）。交付前请在真机上确认一遍。
