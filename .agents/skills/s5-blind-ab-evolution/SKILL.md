---
name: s5-blind-ab-evolution
description: >-
  百度 S5 作品防自嗨多轮进化与真·随机匿名 A/B 双盲验收 Skill。提供 Rubric SHA-256 冻结、自动剥离历史分/日志/元数据并真随机掷币生成 Blind-A 与 Blind-B 隔离沙盒、解盲加权计分与严格单调递增门禁脚本（blind_ab.py），以及各品类无头数学/求解器/蒙特卡洛验算清单。对游戏做版本对比盲评、执行 3 轮进化闭环或做数值平衡压测时调用。
---

# 匿名 A/B 双盲进化与数学压测闭环（`s5-blind-ab-evolution`）

用**可复现的客观证据**消灭 AI 改完代码就自嗨打高分的幻觉：评分细则先冻结、A/B 沙盒真随机匿名且剥离一切历史日志、数学逻辑先无头压测、解盲严格单调递增才晋级。

## 标准四步闭环

### 1. R0 自主定纲并 SHA-256 冻结
按游戏品类设计 100 分权重与防通胀锚点（`60=合格 / 75=扎实 / 85=强力冲奖 / 90+=最佳奖标杆`），保存为 `<scratch>/rubric_v0.md` 后立即冻结：

```powershell
python .agents/skills/s5-blind-ab-evolution/scripts/blind_ab.py freeze <scratch>/rubric_v0.md --out <scratch>/rubric_v0.sha256.json
```
此后 3 轮迭代严禁篡改 Rubric；每次解盲时自动复核哈希一致性。

### 2. 无头数学 / 求解器压测（进盲评前先排隐形假机制）
按品类写短小 Node/Python 无头验算脚本（放入 `<scratch>/`），重点查肉眼试玩极易漏掉的暗雷：
- **肉鸽卡牌 / 构筑**（如《灵筹天算》《星炉弹珠》）：10,000 次蒙特卡洛模拟检查是否存在无限刷分/刷球 Exploit、词条协同是否真有正收益而非安慰剂。
- **物理 / 解谜关卡**（如《拧爆死线》）：对全部主线 + 无尽前 15 关跑有向图判环 + 贪心/随机通关率测试，严防 **Lv4→Lv5 难度倒挂** 或软锁死局。
- **棋盘 / 策略 AI**（如《围住高雅企鹅》《虚实弹仓》）：对随机种子/极速模式全量跑求解器验算可解率（要求 100% 非纯 RNG 死局）；验证概率对赌 AI 是否严格只读公开信息（零作弊读底牌）。
- **音游 / 动作判定**（如《第七拍急诊》《一刃回响》）：验证判定窗数学边界、节拍前奏偏移、无尽波次 Boss 字段与边界无敌逃课漏洞。

### 3. 真随机掷币生成匿名 `Blind-A` / `Blind-B` 沙盒
先用 `s5-playtest-qa` 分别为上一接受版 `V_{k-1}` 与候选版 `R_k` 采出同构截图和 `qa_report.json`（确认候选版 0 P0 / 0 P1），再用脚本掷币建盲评沙盒：

```powershell
python .agents/skills/s5-blind-ab-evolution/scripts/blind_ab.py stage `
  --prev <V_{k-1}目录> --cand <R_k目录> `
  --prev-qa <V_{k-1}的QA目录> --cand-qa <R_k的QA目录> `
  --sandbox <scratch>/r1_sandbox `
  --key <scratch>/r1_key_secret.json
```

脚本自动完成防泄漏隔离：
- 使用 `secrets.choice` 真随机决定 `Blind-A` / `Blind-B` 归属，映射仅写入沙盒**外部**的 `r1_key_secret.json`；
- 自动剥离 `bjh_meta/`、`check_result.data`、`reviews/`、`.v0.bak`、`.git/`、`node_modules/` 及名称含 `score/report/blind/review` 的历史文件；
- 重写 `qa_report.json` 中的绝对路径字段，防止目录名暴露版本顺序。

### 4. 并行独立盲审 → 解盲与严格递增门禁
- 并行派出 3–4 位只读 `research` 子 Agent（统一 `Model: "inherit"`），**只给** `rubric_v0.md`、`Blind-A/` 和 `Blind-B/` 路径，绝不传 `r1_key_secret.json` 或任何“哪边是新版”的提示。
- 汇总每位盲审官的 `Blind-A` / `Blind-B` 得分、权重及是否发现硬红线为 JSON 后执行解盲门禁：

```powershell
python .agents/skills/s5-blind-ab-evolution/scripts/blind_ab.py unblind `
  --key <scratch>/r1_key_secret.json `
  --scores <scratch>/r1_scores.json `
  --rubric <scratch>/rubric_v0.md `
  --rubric-lock <scratch>/rubric_v0.sha256.json `
  --min-delta 0.5
```

`scores.json` 格式示例：
```json
{
  "judges": [
    { "role": "Visual & UI", "weight": 0.30, "blind_a": 82.0, "blind_b": 86.5, "redlines_a": 0, "redlines_b": 0 },
    { "role": "Gameplay & Math", "weight": 0.40, "blind_a": 80.0, "blind_b": 85.0, "redlines_a": 0, "redlines_b": 0 },
    { "role": "Audio & Feel", "weight": 0.30, "blind_a": 83.0, "blind_b": 84.5, "redlines_a": 0, "redlines_b": 0 }
  ]
}
```
退出码 `0` = `ACCEPT`（严格递增且 0 红线，晋级为新基线）；退出码 `1` = `REJECT`（标记 `R{k}_rejected`，退回针对失分项重做）。
