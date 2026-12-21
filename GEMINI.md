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

## 3. 工程协作与 GitHub 版本管理纪律（`baijl9924/baidu-s5`）
- **唯一主线真相源（Single Source of Truth）**：GitHub 私有仓 **`https://github.com/baijl9924/baidu-s5`**（`main` 分支）是唯一版本真相源；主开发与实测工坊已迁至 **`jp-any:/srv/baidu-s5`**（Antigravity App `SSH: jp-any` 直接打开），本地 `C:\Users\baiji\Desktop\野生比赛\baidu-s5` 通过 `git pull/push` 保持同步。`s36` 已归档为只读冷备，不再写入。
- **玩法改造必须走「独立分支 + GitHub PR + 人工试玩拍板」**：
  1. 严禁把未验证的大改直接提交到 `main`；每次针对某一款游戏的玩法重构或机制升级，先确保 `main` 与 `origin/main` 同步，再切独立分支 **`feat/<slug>-<short-topic>`**（例如 `feat/g01-spirit-rank`、`feat/g08-vibe-streak`）；
  2. 每轮只改**单一款游戏**（严禁串改其它游戏目录），并保留 `bjh_meta/` 与 `check_result.data`；
  3. 改造完成后必须通过 `check.py`（`hard: 0` 且不增 `soft`）和四视口 + 断权实机探针（`.venv/bin/python .agents/skills/s5-playtest-qa/scripts/s5_qa_probe.py` 或 `/srv/game-iter/scripts/playtest_harness.mjs`），再推送分支 `git push -u origin feat/<...>` 并用 `gh pr create` 提 PR 到 `main`（自动触发 GitHub Actions `s5-preflight.yml` CI）；
  4. **禁止模型给自己打分或擅自合并 PR**：PR 正文只写客观事实（改动机制、60 秒触发步骤、实机截图、红线门禁结果、对比试玩路径 `/cand/<分支名>/`），由作者亲自上手玩后决定合并（`gh pr merge`）还是打回继续迭代。
- **禁止模型打分 / 实机为准**：不再使用 GPT 或任何模型输出分数决定晋级；所有玩法迭代由作者实玩拍板，所有红线与缺陷修复以客观探针和 GitHub Actions CI 为准。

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
