# 服务器拓扑、自动迭代管线与本地目录映射

> 更新日期：2026-12-21（综合 `s36`、`jp-any`、`HK2` 与本地排查记录）

---

## 一、远端节点与分工

| 节点 | 地址 / 别名 | 核心角色 | 关键路径与服务 |
| --- | --- | --- | --- |
| **`jp-any`（现役云端游戏工坊 & 门禁审核主机）** | `jp-any` (`64.83.34.29`) | **已承接 `s36` 全量游戏制作目录、Skill 与 v3 客观门禁/人工审核工坊（直连 Antigravity）** | 统一工坊仓：**`/srv/baidu-s5`**（`182MB`，含全量 11 款源码、`.agents/skills/` 6 套 S5 Skill、`.venv` 内置 `playwright` + `pillow`、`tools/s5_preflight.py`）<br>迭代与门禁目录：**`/srv/game-iter`**（`348MB`，已排除 `codex-homes`；工作台 **v3.5** 已切换至 **Antigravity CLI `agy`** 驱动、完全不用 GPT/无模型评分，`GP` 玩法改造优先、单轮预算 `<= 12` 文件 / `<= 2500` 行，独立 `review/<run_id>` git 分支隔离，`review.py list|accept|reject|confirm|release`，Chrome 159 + ffmpeg 软链至 `/usr/bin/google-chrome`、`/usr/local/bin/google-chrome-nosandbox`、`/usr/local/bin/ffmpeg`）<br>后台服务：`s5-game-iter.service`（已开机启动，登录 `agy` 后自动开工）+ `s5-preview.service`（仅监听 `127.0.0.1:8081`，本地通过 `ssh -N -L 8081:127.0.0.1:8081 jp-any` 打开 `http://127.0.0.1:8081/`）<br>GPT 账号已停用；原出口隧道 `s36-egress-tls.service`（8443）已停用并 disable |
| **`s36`（已归档冷备机）** | `36.139.194.68` | 原 24h 自动迭代机（2026-12-21 已迁至 `jp-any`，仅作只读冷备） | `s5-game-iter.service` 与 `jp-tls-bridge.service` 均已停用并 disable；`codex-homes` 未迁出；不再作为开发/打包节点 |
| **`HK2`（全量总仓 & 合规机）** | `45.207.221.151` | **全部 5 批次 24 款 S5 游戏原始仓 + 历史多轮产物 + 合规脚本** | `/home/ai-hacks/baidu-s5-games/`（8 款 + `tools/audit_compliance.py`）<br>`/home/ai-hacks/s5-four-games/`（4 款）<br>`/home/ai-hacks/s5-batch2-games/`（4 款，Cycle 3 终版 + 19:28 `dist/*.zip`）<br>`/home/ai-hacks/s5-meme-quad/`（4 款，含 02/03 19:32 大改）<br>`/home/ai-hacks/s5-viral-games/`（4 款，含 04 19:32 大改） |
| **Cloudflare Workers** | `blade-echo.svsjavj.workers.dev` | 手机真机公网 HTTPS 试玩预览 | 当前部署：《一刃回响》本地精修版（纯静态资产，已配置 Observability；如需国内加速可绑自定义域名） |

---

## 二、本地目录映射与端口分配

> 为避免破坏旧对话路径与启动脚本，原有 `../baidu-s5-*` 目录保持原位未移动；本工作区作为统一中枢索引并承接后续同步、新坑开发与终版封包。

| 本地路径 | 内容与版本说明 | 端口约定 |
| --- | --- | :---: |
| **`C:\Users\baiji\Desktop\野生比赛\baidu-s5\`（本工作区）** | S5 专属指挥中心（规则、官方 Skill、24 款台账、4 份盲评报告、Prompt 包、新概念孵化、最终 `submissions/`） | **`8590`**（`tools/s5_playtest_server.mjs`） |
| `C:\Users\baiji\Desktop\野生比赛\baidu-s5-top5\` | 首批 Top 5 本地试玩台 + **本地最新 `02-blade-echo` v6 与已确认 `02-blade-echo-v6.zip`**（注意 `s36` 上已继续修掉了 v6 的 P0 与部分 P1） | `8555` |
| `C:\Users\baiji\Desktop\野生比赛\baidu-s5-all12\` | 首批 12 款本地镜像试玩台 | `8556` |
| `C:\Users\baiji\Desktop\野生比赛\baidu-s5-batch2\` | Batch 2（G1–G4）早期 R3 本地同步版（**落后于 HK2 Cycle 3 与 `s36` 最新版**） | `8557` |
| `brain\d202b376-...\scratch\s5-top8-blind\` | Top 8 盲评基线快照（12-20 19:36 拉取） | `8588`（已停） |

---

## 三、拉取 `jp-any` 最新包到本地工作区的推荐方式

当在 `jp-any` 改完游戏并过完 v3 门禁，想把成果同步到本工作区 `games/active-top8/` 或 `submissions/` 时：
1. 先走 SSH 隧道打开看板：`ssh -N -L 8081:127.0.0.1:8081 jp-any`，浏览器访问 `http://127.0.0.1:8081/` 试玩并下载 `*-latest.zip`（或直接 `scp jp-any:/srv/game-iter/dist/<slug>-latest.zip ...` / 同步 `jp-any:/srv/baidu-s5` 推回 GitHub）；
2. 解压至 `games/active-top8/<游戏目录>/`；
3. 跑 `node tools/s5_playtest_server.mjs` 在 `http://127.0.0.1:8590/` 本地双端试玩；
4. 按 `docs/S5_RULES_AND_SUBMISSION.md` 执行 `check.py` → `screenshot.py` → `pack_meta.py --confirmed --pack-zip` 生成最终投稿包并登记进 `submissions/SUBMISSION_TRACKER.md`。
