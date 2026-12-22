# Active Top 8（现役主力同步落点）

用于存放从 `s36`（`http://36.139.194.68:8081/dist/` 或 `/srv/game-iter/`）及本地最新同步回来的 Top 8 源码与待封包目录：
- `g01-blade-echo`（《一刃回响》）
- `g02-spirit-tally`（《灵筹天算》）
- `g04-chamber-pact`（《虚实弹仓》）
- `g05-snow-manor-five`（《雪夜五帧》）
- `g06-screw-deadline`（《拧爆死线：疯狂打螺丝》）
- `g07-trap-penguin`（《围住高雅企鹅》）
- `g08-human-vibe`（《活人感大作战》）

> 注：原 `g03-beat-seven-er`（《第七拍急诊》）已于 2026-12-22 按作者决定从 `main` 移除（如需回溯可在 Git 历史中找回）。

> 当前已于 2026-12-21 通过 `bjh_pack_helper.py sync-ssh` 从 `s36:/srv/game-iter/games/` 同步全部 8 款现役主力最新版本到本地（并纳入 `github.com/baijl9924/baidu-s5` 统一版本管理）。`s36` 跑出新阶段成果后，随时用 `sync-ssh` 增量更新并跑 `python tools/s5_preflight.py check <目录>` 验真。
