---
name: s5-playtest-qa
description: >-
  百度 S5 互动游戏运行时实机验收与红线门禁 Skill。使用内置 Python Playwright 探针在断外网隔离环境下实测三视口（390×844、375×667、1280×720）及 768×1024 断点、桌面矮窗横屏遮罩误杀、Canvas 等比形变（<=1.005）、底部 86px 安全区与右上 116×56 百度胶囊避让、120 帧 p95Ms、切后台（visibilitychange/pagehide/blur）停 rAF/定时器/音频、localStorage 全拒绝降级以及 window.__*_DEBUG__ 残留。每轮代码改动后、匿名 A/B 盲评前、或官方 check.py 静态通过后的真机前门禁必须调用。
---

# 百度 S5 运行时实机验收（`s5-playtest-qa`）

官方 `aiapp-package-check/scripts/check.py` 负责**静态合规与封包**；本 Skill 负责补齐官方脚本静态查不到的**运行时硬红线**，把历史盲评中反复出现的 P0/P1 一次拦死在开发与自测环节。

## 一键运行探针

```powershell
python .agents/skills/s5-playtest-qa/scripts/s5_qa_probe.py <游戏目录> --out-dir <输出目录>
```

常用参数：
- `--out-dir <path>`：截图与 `qa_report.json` 输出位置（默认写入 `<scratch>` 或当前目录的 `_s5_qa_out`，**切勿写进游戏源码目录**以免污染打包）。
- `--viewports mobile_390x844,mobile_375x667,desktop_1280x720,tablet_768x1024,desktop_short_1280x500,mobile_land_844x390`：按需筛选视口（已覆盖手机横屏与桌面矮窗）。
- `--frames 120`：帧耗时采样帧数（默认 120 帧）。
- `--wait-ms 1500`：首屏稳定等待毫秒数（默认 1500ms）。
- `--start-selector "<CSS选择器>"`：可选。传入后在截完首屏会再点一次该入口按钮，额外采集“游玩态”截图与安全区遥测（`*_playing.png`）。
- `--actions-file <steps.json>`：可选多步交互剧本（`[{"name":"pause","type":"click","selector":"#btn-pause","afterMs":500}]`），用于穿透首屏直接验收暂停/设置/结算弹窗在 `375×667` 与 `1280×720` 下是否被裁切。
- 探针已内置 `CanvasRenderingContext2D.prototype.setTransform` Hook（实测画布内部非等比 `sx !== sy` 拉伸）与受限 API（`window.open`/`prompt`/`alert`/`history.pushState`/`clipboard`）运行时调用捕获。

退出码约定：
- `0`：全部硬红线通过（`p0 == 0` 且 `p1 == 0`）
- `1`：存在 P0 或 P1 违规（**禁止推进到盲评或提交**）
- `2`：仅存在 P2 提醒项（需人工结合截图判读）

## 探针覆盖的 9 项运行时检查

| 级别 | 检查项 | 判定红线 |
| :---: | --- | --- |
| **P0** | 断外网与零报错 | 任意外链请求、未捕获 `pageerror`、`console.error`、HTTP `>= 400`（含 favicon 404） |
| **P0** | 生产调试后门 | `window` 上存在 `__*_DEBUG__` / `__CHEAT__` 等全局调试对象 |
| **P0** | Canvas 等比缩放 | 可见 `<canvas>` 缓冲宽高比与渲染框宽高比偏差 `> 1.005` |
| **P0** | 权限全关可进入 | 拦截 `localStorage` 全部方法抛 `SecurityError` 后仍能零报错加载出可见主界面 |
| **P1** | 三视口与安全区 | 手机竖屏 `390×844` / `375×667` 可交互 DOM 踩底部 `86px` 安全区、撞右上 `116×56` 胶囊、或任一视口发生裁切/横向溢出 |
| **P1** | 桌面矮窗误杀 | `1280×720` 或 `1280×500` 桌面端误弹“请旋转手机/竖屏”全屏遮罩（常见根因：媒体查询漏写 `(pointer: coarse)`） |
| **P1** | 切后台真停转 | 触发 `visibilitychange(hidden)` + `window.blur` + `pagehide` 后 600ms 内仍持续触发 `rAF` / 活跃 `setInterval` 或 `AudioContext` 未挂起 |
| **P1** | Viewport 固定 6 项 | 缺 `width=device-width` / `initial/maximum/minimum-scale=1` / `user-scalable=no` / `viewport-fit=cover` |
| **P2** | 帧率与触控基线 | 120 帧 `p95Ms > 24ms`、`html/body` 直接写死 `touch-action: none`、移动端可点击热区 `< 32px` |

## 人工复核清单（脚本通过后必做）

1. **必须用 `read_file` 亲眼查看**输出的 `mobile_390x844.png`、`mobile_375x667.png`、`desktop_1280x720.png` 和 `tablet_768x1024.png`——DOM 遥测测不到纯 Canvas 自绘文字/按钮是否压进底部 86px 或右上胶囊。
2. 对每个游戏至少手测或加脚本跑通 **1 次完整核心循环**（开局 → 操作触发反馈 → 暂停/设置弹层 → 结算 → 再来一局），确认弹窗在 `375×667` 与 `1280×720` 下底部按钮不被折叠线裁掉。
3. 若本探针抓出掉帧或重排，配合已安装的 **Chrome DevTools** 插件与 `animation-performance` 技能抓火焰图定位根因。
4. 运行时验收全部清零后，再交由 `aiapp-package-check` 执行静态 `check.py` → `screenshot.py` → `pack_meta.py` 终版封包。
