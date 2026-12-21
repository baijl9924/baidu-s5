# 百度 S5 十席位提报台账（Submission Tracker）

> **截稿红线**：`2027-01-23 23:59:59` ｜ **投稿入口**：`https://app-6wuufba1hy4h.appmiaoda.com/submission`  
> **封包硬标准**：`check.py` `result: "pass"`, `hard: 0`, `meta.confirmed_by_author: true`, 5 张 `bjh_meta/` 素材齐备（或明确记录状态）。

| 席位 | 编号 & 游戏名 | 赛道定位 | 当前标题 / 简介（须与表单一致） | `check.py` / `confirmed` | 配套 5 图 | 终版包位置 | 平台提报状态 |
| :-: | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **01** | **G01《一刃回响》** | 国风水墨动作 | 标题：`一刃回响`<br>简介：`水墨竹林一刀贯穿，凝神慢镜弹反破敌` | `pass` (`hard:0`, **0 P0 / 0 P1**) / **`true`** *(v7)* | `5/5 ok` | `submissions/01-blade-echo/01-blade-echo-v7.zip` *(已替换掉含 DEBUG 泄露的旧 v6)* | 🟢 **v7 已终验就绪，可直接提报** |
| **02** | **G02《灵筹天算》** | 国风玉牌肉鸽 | 待确认 | `pass` (`hard:0`, **0 P0 / 0 P1**) | `5/5` 源图齐备待终检 | `games/active-top8/g02-spirit-tally`（待作者确认标题简介后出终版 zip） | 🟡 代码已全绿，待确认文案封包 |
| **03** | **G08《活人感大作战》** | 波普高速微操 | 待确认 | `pass` (**0 P0 / 0 P1**，已补完后台 rAF/pagehide) | `5/5` 源图齐备待终检 | `games/active-top8/g08-human-vibe`（待确认文案封包） | 🟡 代码已全绿，待确认文案封包 |
| **04** | **G04《虚实弹仓》** | 蒸汽朋克对赌 | 待确认 | `pass` (`hard:0`, **0 P0 / 0 P1**) | `5/5` 源图齐备待终检 | `games/active-top8/g04-chamber-pact`（待确认文案封包） | 🟡 代码已全绿，待确认文案封包 |
| **05** | **G03《第七拍急诊》** | 七拍叙事音游 | 待确认 | `pass` (`hard:0`, **0 P0 / 0 P1**，已避让 116px 胶囊) | `5/5` 源图齐备待终检 | `games/active-top8/g03-beat-seven-er`（待确认文案封包） | 🟡 代码已全绿，待确认文案封包 |
| **06** | **G06《拧爆死线》** | 物理打螺丝解谜 | 待确认 | `pass` (`hard:0`, **0 P0 / 0 P1**, 2 处 P2 小触控区) | `5/5` 源图齐备待终检 | `games/active-top8/g06-screw-deadline`（待确认文案封包） | 🟡 代码已全绿，待确认文案封包 |
| **07** | **G07《围住高雅企鹅》** | 六边形策略围堵 | 待确认 | `pass` (`hard:0`, **0 P0 / 0 P1**，已去 E4 剪贴板 & 修 768px 溢出) | `5/5` 源图齐备待终检 | `games/active-top8/g07-trap-penguin`（待确认文案封包） | 🟡 代码已全绿，待确认文案封包 |
| **08** | **G05《雪夜五帧》** | 定格画探案推理 | 待确认 | `pass` (`hard:0`, **0 P0 / 0 P1**) | `5/5` 源图齐备待终检 | `games/active-top8/g05-snow-manor-five`（待确认文案封包） | 🟡 代码已全绿，待确认文案封包 |
| **09** | *首选：《星炉弹珠》* | 黄铜物理肉鸽 | 待确认 | `pass` (`hard:0`, **0 P0 / 0 P1**，已根治 21.7% 拉伸/去 DEBUG/修 86px 底部) | `5/5` 源图齐备待终检 | `games/candidates/01-starlight-pinball`（可继续修 `twin_prism` 刷球玩法后封包） | 🟡 红线全绿，待玩法打磨后封包 |
| **10** | *待定（零点接线员 / 金缮旧物铺 / 2026 热梗新坑）* | 创意破圈 / 差异化 | 待定 | 两款候选均已清零 DEBUG & 后台停帧红线（`0 P0 / 0 P1`） | `5/5` 源图齐备 | `games/candidates/02-midnight-switchboard` & `03-kintsugi-mender` / `games/new-concepts/` | ⬜ 待敲定第 10 席方向 |

---

## 单款提报前 6 步核对（Checklist）
- [ ] 已从 `s36` 或本地确认拿到了**最终最新源码**（无未提交改动）
- [ ] 已清理全部 `window.__*_DEBUG__` 与测试代码
- [ ] 已通过三视口实测（`390×844` / `375×667` / `1280×720`）且 `localStorage` 断权仍可完整游玩
- [ ] 已跑 `check.py`（`hard: 0`）、`--set-orientation`、`screenshot.py`（已读图验首帧）
- [ ] 已准备 1:1 无字图标、9:16（3:4 安全区）、16:9（4:3 安全区）并经作者确认标题与简介后 `--confirmed --pack-zip`
- [ ] 已对最终 `.zip` 再次执行 `check.py` 确认 `RESULT: pass`，并在投稿页核对一致
