# 百度 AI 未来创作联赛 · S5 互动游戏工作区规则

本目录（`C:\Users\baiji\Desktop\野生比赛\baidu-s5`）是**百度 AI 未来创作联赛·S5（AI 互动游戏 · 校园赛道）**的专属指挥与开发工作区，与 `Desktop\动人心`（《别看我》）完全隔离。

---

## 1. 先查资料再动手
- 全局总览：`README.md`
- 赛制、投稿表单与合规清单：`docs/S5_RULES_AND_SUBMISSION.md`
- 24 款总花名册与 Top 8 / 10 席位进度：`docs/GAME_ROSTER.md`
- 远端服务器（`s36` / `HK2` / `jp-any` / Cloudflare）与本地目录映射：`docs/SERVER_AND_SYNC_MAP.md`
- 10 席位提报台账：`submissions/SUBMISSION_TRACKER.md`
- 官方验收交付 Skill 已内置于本工作区：`.agents/skills/aiapp-package-check/SKILL.md`

---

## 2. 百度 S5 硬红线（一票否决，严禁妥协）
1. **100% 纯离线自包含**：零外链 CDN、零外链字体/图片/接口、零 404（含 favicon）；压缩包内文件名必须纯 ASCII / UTF-8，`index.html` 必须在包根目录。
2. **三视口零报错零裁切**：必须同时兼容手机竖屏 `390×844` (DPR 2)、矮屏 `375×667` (DPR 2) 与桌面 `1280×720` (DPR 1)；严守**底部 `>= 86px` 安全区**与**右上 `116×56` 百度胶囊避让**。
3. **Canvas 严格等比**：禁止非等比拉伸（形变比 `<= 1.005`），窄屏/宽屏通过背景自然外延处理。
4. **生产包洁净**：严禁残留 `window.__*_DEBUG__` 全局调试/作弊对象、未释放后台 `rAF` / `setInterval`、或无效安慰剂数值；切后台（`visibilitychange` / `pagehide` / `blur`）必须暂停循环并挂起 `AudioContext`（带 `.catch`）。
5. **端能力与存储降级**：禁用 WebGPU（即使带 fallback 也不行），禁用自定义文本输入入口，媒体禁 `autoplay`，声音用 Web Audio；`localStorage` 必须封装安全降级，权限全关时仍可正常进入并游玩核心循环（提报配置 `{"appInfo":{"rights":[4]}}`）。
6. **老内核 CSS 兼容**：避免使用不兼容老内核的 `inset: 0`（改用 `top/right/bottom/left: 0`）；勿在 `html, body` 上直接锁死 `touch-action: none`（应绑定在舞台/画布容器上）。
7. **内容合规**：不得出现第三方 AI 品牌名、侵权 IP、明星或敏感词。

---

## 3. 工程协作与防冲突纪律
- **真相源确认**：目前 Top 8 游戏正在 **`s36`（`36.139.194.68:/srv/game-iter/`）** 由 `s5-game-iter.service` 自动迭代，**HK2（`45.207.221.151:/home/ai-hacks/`）** 保存 5 批共 24 款原始/阶段仓库，旧本地试玩台仍在 `../baidu-s5-top5`、`../baidu-s5-batch2`、`../baidu-s5-all12`。动手改某款游戏前，务必先确认当前最新版本在 `s36`、HK2 还是本地，严禁覆盖未同步的新改动。
- **先备后改、隔离单款**：大改任何一款游戏前，确认保留 `.v0.bak`（若已存在则不覆盖）；单次任务严禁串改其他游戏目录；完整保留 `bjh_meta/` 与 `check_result.data`。
- **真盲评原则**：做版本对比评审时，剥离历史评分/日志目录，采用匿名随机 A/B 对照 + 实机截图 + 源码核验，拒绝自嗨打分。

---

## 4. 审美与「玩梗」设计基线
- **去“塑料感”**：拒绝深色圆角卡片 + 渐变大按钮 + 静态文字表单的 AI 模板味；界面材质、字阶、实体微交互与程序化物理声效必须与题材统一。
- **热梗融入原则**：绝不硬塞容易过时的纯台词烂梗；若做热梗向 S5 作品，必须把梗**焊死在核心交互机制里**（如用操作触发反差幽默/黑色幽默），高格调纯美术作品（如《一刃回响》）保持纯正调性不乱加网络梗。

---

## 5. 官方交付封包标准流水线
每次修改完游戏代码准备提报时，按 `.agents/skills/aiapp-package-check` 顺序执行：
1. `python .agents/skills/aiapp-package-check/scripts/check.py <游戏目录>`（必须 `hard: 0`）
2. `python .agents/skills/aiapp-package-check/scripts/check.py <游戏目录> --set-orientation portrait`（或 `landscape`）
3. `python .agents/skills/aiapp-package-check/scripts/screenshot.py <游戏目录>`（人工读图确认竖/横首帧非白屏/非加载页）
4. `python .agents/skills/aiapp-package-check/scripts/pack_meta.py <游戏目录> --title "..." --intro "..." --icon ... --cover-9-16 ... --cover-16-9 ...`
5. 与作者确认标题与简介无误后，追加 `--confirmed --pack-zip submissions/<游戏编号>/<包名>.zip` 产出终版 UTF-8 压缩包，并对 `.zip` 再跑一遍 `check.py` 终验。
