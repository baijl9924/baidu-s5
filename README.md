# 百度 AI 未来创作联赛 · S5 专属工作区

> **用途**：专门用于统筹「百度 AIGC / AI 未来创作联赛 · S5（AI 互动游戏 · 校园赛道）」的全部作品孵化、多轮盲评迭代、远端同步、官方合规自检与 10 席位投稿交付。  
> **建议用法**：在 Antigravity 中直接以本目录（`C:\Users\baiji\Desktop\野生比赛\baidu-s5`）作为独立项目/工作区打开，即可自动加载 `GEMINI.md` 赛制规则、官方 `aiapp-package-check` 校验 Skill 与全套游戏开发专项 Skill，不再与 `Desktop\动人心`（《别看我》）混用上下文。

---

## 关键赛事信息速览
- **赛事单元**：AI 互动游戏（校园赛道）
- **投稿入口**：`https://app-6wuufba1hy4h.appmiaoda.com/submission`
- **截止时间**：**2027-01-23 23:59:59**（以投稿页实测须知为准，早于早期文档标注的 01-25）
- **名额上限**：最多可提交 **10 个作品**（当前采取「全品类零撞车 10 强冲奖矩阵」）
- **奖项池**：最佳奖 ¥100,000 × 1 ／ 优秀奖 ¥10,000 × 2 ／ 创意奖 ¥5,000 × 7
- **官方自检工具**：`aiapp-package-check`（已更新至 **v15**，含 `visual_check.py` 多尺寸视觉预检），位于 `.agents/skills/aiapp-package-check/`

---

## 目录结构

| 目录 / 文件 | 说明 |
| --- | --- |
| `GEMINI.md` | 本工作区自动生效规则（S5 硬红线、服务器真相源、去塑料化与玩梗规范、官方封包流水线） |
| `.agents/skills/` | 本工作区全套核心 **6 个跨平台 Skill**（官方 `aiapp-package-check` + 5 个 S5 专属自研：`s5-playtest-qa`、`h5-webaudio-craft`、`h5-canvas-mobile-craft`、`s5-blind-ab-evolution`、`s5-bjh-asset-pack`），本地 Windows 另挂 11 个精选归档 Skill 联接（已在 `.gitignore` 中排除防跨端冲突） |
| `.agents/skills.json` | 面向本地归档库的精选清单（已剔除错配项与重复的 `webapp-testing`） |
| `templates/s5-game-starter/` | 已过 `s5_preflight.py` 全绿的 S5 纯离线原生起手骨架（零拉伸、老内核安全区、断权可玩、Web Audio） |
| `tools/` | 严格大小写校验 + `--lan` 手机真机直连试玩台 `s5_playtest_server.mjs` + 一键门禁/压图/建新坑工具 `s5_preflight.py` |
| `docs/S5_RULES_AND_SUBMISSION.md` | 赛制细则、投稿页逐项表单核对清单、官方 CLI 命令、热梗机制化设计原则 |
| `docs/GAME_ROSTER.md` | 24 款存量游戏全景总表（Top 8 实时状态 + #9/#10 替补候选 + 14 款归档淘汰） |
| `docs/SERVER_AND_SYNC_MAP.md` | `s36` 自动迭代机、`jp-any` 隧道、`HK2` 总库、Cloudflare 线上预览与本地历史目录映射 |
| `reports/` | 4 份完整历史盲评与 3 轮进化报告归档（12 款 → 一刃 3 轮 → 16 款双盲 → Top 8 实机盲评） |
| `prompts/` | 可复用的自主定纲 3 轮盲评进化提示词包（`prompts_polish_top2_to_9.md`） |
| `games/active-top8/` | 从 `s36` / 本地同步回来的 Top 8 现役精修源码落点 |
| `games/candidates/` | 第 9–10 席备选作品工作区（如《星炉弹珠》《零点接线员》《金缮旧物铺》等） |
| `games/new-concepts/` | **新坑孵化区**（专门用来孵化 2026 热梗机制化原创 S5 新游戏） |
| `assets/bjh-covers-icons/` | 各游戏 1:1 图标、9:16 竖版封面、16:9 横版封面及首帧图归档（已入库 `01-blade-echo` 全套） |
| `assets/submission-docs/` | 个人投稿辅助材料存放位（学籍验证/实名截图等，按需本地自放） |
| `submissions/` | 通过官方 `check.py` 终验的最终 UTF-8 `.zip` 成品区与 `SUBMISSION_TRACKER.md` 10 席位台账 |
| `.gitignore` / `.gitattributes` | 硬拦截 `assets/submission-docs/` 防证件泄露、强制 LF 换行防止 Windows/Linux 冲突 |

---

## 快速命令

```powershell
# 1. 启动本地试玩台（Linux 级严格路径大小写拦截；追加 --lan 可供同 Wi-Fi 手机真机直连）
node tools/s5_playtest_server.mjs --lan

# 2. 一键运行 S5 综合门禁（JS 语法 + 大小写/端能力 + Web Audio + 官方 check.py + 6 视口 Playwright）
python tools/s5_preflight.py check games/active-top8/<游戏目录>

# 3. 10 秒基于全绿骨架创建新坑（默认落入 games/new-concepts/）
python tools/s5_preflight.py new-game <slug>

# 4. 批量压缩离线素材并从 s36 / hk2 安全同步源码（自动留存 .v0.bak）
python tools/s5_preflight.py compress-assets games/active-top8/<游戏目录>/assets --max-dim 1280
python .agents/skills/s5-bjh-asset-pack/scripts/bjh_pack_helper.py sync-ssh --host s36 --remote-path /srv/game-iter/games/<游戏目录> --dest games/active-top8/<游戏目录>

# 5. 官方截首帧 + 确认标题简介后落盘 bjh_meta/ 并打最终 UTF-8 zip
python .agents/skills/aiapp-package-check/scripts/screenshot.py games/active-top8/<游戏目录>
python .agents/skills/aiapp-package-check/scripts/pack_meta.py games/active-top8/<游戏目录> --title "标题" --intro "简介" --confirmed --pack-zip submissions/<目录>/<包名>.zip
python .agents/skills/s5-bjh-asset-pack/scripts/bjh_pack_helper.py verify-release submissions/<目录>/<包名>.zip
```

---

## 关联的本地历史目录（保持原位未移动，防止旧脚本/链接失效）
- `../baidu-s5-top5/`（含本地最新 `02-blade-echo` v6、`02-blade-echo-v6.zip` 及 Top 5 试玩台 `8555`）
- `../baidu-s5-batch2/`（Batch 2 的 R3 阶段同步版及试玩台 `8557`）
- `../baidu-s5-all12/`（首批 12 款镜像及试玩台 `8556`）
