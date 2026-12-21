---
name: h5-webaudio-craft
description: >-
  百度 S5 纯离线 H5 游戏 Web Audio 程序化拟音、Lookahead 节拍调度、物理建模合成、母线混音防削波与前后台生命周期控制 Skill。包含静态音频红线审计与 WAV 响度/峰值实测脚本（audit_webaudio.py）。编写或重构游戏 js/audio.js、排查切后台仍在发声/定时器未清/音频爆音或抽吸、或打造高质感零外链声景时调用。
---

# 纯离线 Web Audio 声音工艺（`h5-webaudio-craft`）

百度 S5 严禁 `<audio>` / `new Audio()` 与媒体 `autoplay`，要求 100% 离线小包且切后台必静音停转。高分冲奖作品的核心差异化之一，就是用极小体积的原生 Web Audio 做出实体感拟音与自适应配乐。

## 1. 强制母线拓扑（防止爆音与互相抽吸）

所有声音严禁直连 `ctx.destination`，统一经过命名母线：

```text
SFX 节点   ──▶ sfxBus   ──┐
Ambience   ──▶ ambBus   ──┼──▶ masterComp (DynamicsCompressorNode) ──▶ masterGain ──▶ ctx.destination
Music 节点 ──▶ musicDuck──┴──▶ musicBus ──┘
Cue（音游拍点/语音提示，绝不被鼓点抽吸）──▶ cueBus ──▶ masterGain
```

关键参数基线：
- **防爆音保护**：`masterComp` 设 `threshold: -12, knee: 12, ratio: 8, attack: 0.003, release: 0.12`。
- **音量滑杆按平方映射**：`gain = slider <= 0 ? 0 : slider * slider`（人耳对线性振幅不敏感；`0` 必须彻底静音）。
- **无咔嗒声渐变**：每次改 `gain` 用 `setTargetAtTime(val, now, 0.015)` 或 `linearRampToValueAtTime`，并在节点结束前做 5–15ms 尾部淡出，杜绝直流阶跃爆音。
- **高频拟音节流**：同一短音效（碰撞/连击/螺丝哒哒声）加 **25–40ms 最小触发间隔** + **±4%~7% 随机音高抖动**，既防抽吸又消除机械复读感。
- **移动端响度目标**：综合响度约 `-18 LUFS (±2)`，真峰值 `<= -1.0 dBTP`。

## 2. 精确时钟与自适应配乐

- **Lookahead 零漂移调度器**（音游/节拍驱动必备）：不要用 `setInterval` 直接在回调里发声。用 25ms `setInterval` 向前扫描 **100–120ms** 的时间窗，把音符精确排程到 `ctx.currentTime + offset`；同时缓存 `intervalId` 以便后台彻底销毁。
- **垂直分层 & 水平切段**：用多个平行 Gain 分层随连击/危机度平滑推入打击乐或扫频（如 `BiquadFilterNode` 低通 `540Hz → 18kHz` 随蓄力展开）；段落切换严格对齐小节线。

## 3. 零外部素材的程序化拟音配方

| 声音质感 | 纯 Web Audio 合成骨架 | 适用题材 |
| --- | --- | --- |
| **拨弦（古筝/琴弦）** | Karplus-Strong 延迟线（带分数延迟插值）+ 桐木箱体 2 段带通/峰值 EQ | 国风动作、古风卡牌 |
| **金铁交鸣 / 弹反** | 5–6 阶非谐模态正弦波（如 `1.0, 2.32, 3.87, 5.41, 7.12` 倍频）+ 12ms 高通白噪瞬态 | 剑戟格斗、蒸汽机械 |
| **纸张 / 翻页 / 木质落子** | 预烘焙粉噪 `AudioBuffer` 过带通滤波（`900–2400Hz`）+ 18–45ms 指数包络 + 微弱 140Hz 木腔体锤击 | 手账策略、探案推理、牌桌 |
| **机械棘轮 / 打螺丝 / 退壳** | 12ms 高 Q 值带通噪点 + 两次间隔 40–70ms 递减弹跳脉冲（模拟实体二次落地） | 物理打螺丝、弹仓转轮 |
| **雨声 / 风雪 / 室内底噪** | 初始化时一次性烘焙 3–4 秒可无缝循环粉噪/棕噪 `AudioBuffer`（零每帧分配），经慢速 LFO 调频低通 | 全品类氛围层 |

## 4. 百度 S5 生命周期与合规铁律

1. **端内允许 JS 直接发声**，不要强制加“点击开启声音”的额外弹窗；但为兼容桌面浏览器策略，首次 `pointerdown` / `keydown` 时静默执行 `if (ctx.state === 'suspended') ctx.resume().catch(() => {});`。
2. **三重后台静默**：同时监听 `visibilitychange`、`pagehide`、`window.blur`：
   - 立即 `clearInterval(schedulerId)` 并置空；
   - `ctx.suspend().catch(() => {})`（**必须带 `.catch`**，防止未解锁状态抛未捕获 Promise 拒绝）；
   - 切回 `visibilitychange(visible)` / `pageshow` / `window.focus` 时，仅在未静音且处于游玩态时恢复。
3. **生产包严禁残留常驻 `AnalyserNode`**（静态/盲评会被判为调试遗留与白耗 CPU）。
4. **节点用完必断开**：短时振荡器/噪点源必须调用 `stop(endTime)` 并在 `onended` 释放引用，防止长局内存上涨。

## 5. 自检脚本（静态审计 + WAV 声学实测）

```powershell
# 1. 静态扫描游戏目录的 Web Audio 合规与生命周期漏洞
python .agents/skills/h5-webaudio-craft/scripts/audit_webaudio.py <游戏目录>

# 2. 对离线导出的 WAV 试听样本测响度（LUFS）、真峰值（dBTP）与削波比例
python .agents/skills/h5-webaudio-craft/scripts/audit_webaudio.py --wav <sample.wav>
```
