# 服务器拓扑、自动迭代管线与本地目录映射

> 更新日期：2026-12-21（综合 `s36`、`jp-any`、`HK2` 与本地排查记录）

---

## 一、远端节点与分工

| 节点 | 地址 / 别名 | 核心角色 | 关键路径与服务 |
| --- | --- | --- | --- |
| **`s36`（现役主力迭代机 & Linux 统一工坊镜像）** | `36.139.194.68` | **Top 8 游戏 24h 自动迭代 + 干净 Linux 统一工坊仓** | 自动迭代目录：`/srv/game-iter/`（`s5-game-iter.service` 已升级进程组超时防泄漏、四视口 + 断权 `playtest_harness.mjs` v2、root Chrome `--no-sandbox` 首帧封装与 schema 3 解析；目录权限已收紧至 `755`/`700`，**严禁直接覆盖正在跑的 worktrees**）<br>统一 GitHub 镜像工坊：**`/srv/baidu-s5`**（从 `github.com/baijl9924/baidu-s5` 同步，自带 6 个跨平台 S5 Skill、`s5_preflight.py` 与全量 11 款源码，可直接在 Linux 无缝开发/打包/跑门禁）<br>Nginx 预览与最新 zip：已收紧至 `127.0.0.1:8081`（本地通过 `ssh -N -L 8081:127.0.0.1:8081 s36` 访问 `http://127.0.0.1:8081/`，拉包优先走 SSH）<br>Codex 账号状态：`worker` / `judge` 当前额度耗尽（待补额），`release` 可用 |
| **`jp-any`（日本出口桥）** | `jp-any` | 为 `s36` 提供日本 TLS 出口隧道 + 存方案咨询记录 | 隧道服务：`s36-tls-egress.mjs`（对应 `s36` 上 `jp-tls-bridge.service`）<br>历史咨询记录：`/tmp/s5_consult_*.{txt,md}` |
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

## 三、拉取 `s36` 最新包到本地工作区的推荐方式

当 `s36` 跑完一阶段想把 Top 8 最新成果同步到本工作区 `games/active-top8/` 或 `submissions/` 时：
1. 直接从 `http://36.139.194.68:8081/dist/` 拉取最新 `*-latest.zip`（或通过 SSH/rsync 从 `s36:/srv/game-iter/` 拉对应游戏 `main` 分支源码）；
2. 解压至 `games/active-top8/<游戏目录>/`；
3. 跑 `node tools/s5_playtest_server.mjs` 在 `http://127.0.0.1:8590/` 本地双端试玩；
4. 按 `docs/S5_RULES_AND_SUBMISSION.md` 执行 `check.py` → `screenshot.py` → `pack_meta.py --confirmed --pack-zip` 生成最终投稿包并登记进 `submissions/SUBMISSION_TRACKER.md`。
