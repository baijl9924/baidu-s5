# 阶段 ②：代码包规范校验流程

承接所有线上官方校验规则，并升级支持 `bjh_meta/` 豁免与 `check_result.data` schema 3。

---

## 1. 跑静态与合规脚本（第一步必做）

```bash
python3 <skill_dir>/scripts/check.py <包目录或zip路径>
```

对 `.zip` 运行时，脚本会自动解压到临时目录完成全部静态检测，并将 `check_result.data`（schema 3）原子写回包根。**注意**：若不想修改原始 zip，请先复制一份再运行。

### 相比旧版的新增行为
- **自动豁免 `bjh_meta/`**：包根 `bjh_meta/` 下的平台配套素材不计入应用文件数、不计入应用体积、不计入 `package.digest`，也不触发「夹带文件」报错；无论先校验还是先生成素材，只要应用代码未变，`package.digest` 完全一致。
- **保留已写入的 `meta` / `assets`**：重跑 `check.py` 时，会自动保留旧 `check_result.data` 中已填好的 `meta`（标题/简介等）与 `assets` 来源标记，并重新核验 `bjh_meta/` 下图片文件的真实格式、宽高比、尺寸与 `md5`。
- **配套素材软提示**：若 `bjh_meta/` 内某张图比例错误、文件损坏或超 5MB，脚本只标 `status: "invalid"` 并给出软提示，**不会增加 `hard` 错误，不阻塞上传**。

---

## 2. 按需核对参考规范与逐项修复

遇到不确定的规则，按需查阅：
- 包结构 / 体积 / 编码 / 相对引用 / 媒体与视频规格：`references/package-spec.md`
- 端内可用与禁用 API、宿主 bridge：`references/device-capabilities.md`
- 交互规范 I1–I9（媒体、viewport、安全区、Web Audio、首屏）：`references/interaction-rules.md`
- 安全红线（自定义输入、外链跳转、资源不得使用 `no-referrer` 等）：`references/security-redlines.md`
- 页面静态文案可抽取性：`references/text-extractability.md`

**硬性门禁清零**：必须把所有 `hard`（硬性不通过项）、`external_network.hit`、`custom_input.hit` 全部修清并重跑 `check.py` 验证通过（`result == "pass"`）。

---

## 3. 人工/AI 复核项（脚本之后的必做动作）

先按 `references/permission-preflight.md` 复核 `permission_preflight.findings`，输出实际所需 `appInfo.rights` 和降级验收结果。未确认的动态调用、依赖禁用 API 或无权限时卡住的包不得判定可交付。

1. **端能力与安全人工复核**：脚本扫不到动态拼接或复杂封装，需抽查核心 JS 入口确认无动态构造外网 URL、无弹窗/隐藏自定义输入框、无未兼容宿主 bridge。
2. **确认并回填横竖屏（`orientation`）**：
   - 查看脚本输出的横竖屏证据与项目 CSS/Canvas/布局逻辑，判断真实适配方向：`portrait` / `landscape` / `both`；
   - 若脚本未自动锁定为 `declared`（例如停在 `inferred` 或 `unknown`），按判断显式写入：
     ```bash
     python3 <skill_dir>/scripts/check.py <包目录或zip路径> --set-orientation portrait
     ```
     （按实际支持填 `portrait` / `landscape` / `both`，回填后会自动更新 `check_result.data`。）

## 4. 多尺寸视觉预检

按 [visual-check.md](../references/visual-check.md) 运行独立脚本，优先使用专用 Android 模拟器采样，失败时记录原因。用 Chrome 父页面胶囊和应用 iframe 做多尺寸检测，检查加载、主界面和可达的二级页面。若自动路径漏掉关键入口，按实际可见文案用 `--steps` 补跑不同分支。报告与截图放在包外，不覆盖原素材及静态结论。修复后用相同参数对照，核实是否引入小屏回归。把未运行、超时、未到达及仅截图的状态明示给作者。

校验全部通过后，进入 `workflows/assets.md` 生成并落盘配套素材。
