# 权限 API：验包与无权限玩法验收

`appInfo.rights` 是容器配置，不是页面给自己授权的开关。未下发时按 `[]` 处理。不要假设页面能读取宿主配置；若没有可信的已开启信号，默认走无权限路径，不自行编造 bridge。

| 所需 ID | 实际使用 | 无权限路径 |
| --- | --- | --- |
| 1、2 | `navigator.mediaDevices.getUserMedia(options)`：`video` 为 true 或配置对象才需 1；`audio` 同理需 2。false / 缺省不计，两者同时请求须两项均开启 | 预置图像、按钮或触摸输入 |
| 3 | `navigator.geolocation` 的 `getCurrentPosition`、`watchPosition`、`clearWatch` | 默认地点或预置选项 |
| 4 | `localStorage` / `sessionStorage` 的对象获取、所有方法、`length`、点/下标读写；IndexedDB（`indexedDB`）、Cache Storage（`caches`）、OPFS（`navigator.storage.getDirectory()`），含全局对象前缀 | 内存状态；不开存档也能继续本局 |

**不支持，不分配权限**：旧版 `navigator.getUserMedia` / `webkitGetUserMedia`、`mediaDevices.enumerateDevices` / `getDisplayMedia` / `selectAudioOutput`、`cookieStore`、`navigator.storage.persist`、`document.requestStorageAccess` / `requestStorageAccessFor`。`document.cookie` 读为空、写无效，同样不得依赖。

未开启权限 4 时，容器移除 `localStorage`、`sessionStorage`、`indexedDB` 和 `caches`，`navigator.storage.getDirectory()` 返回以 `NotAllowedError` 拒绝的 Promise。不要仅凭方法存在判断 OPFS 可用。遇到 `review_storage` 时追踪 `getDirectory` 的接收者，确认是 `navigator.storage` 的别名或解构调用才计入 4。

## 逐点复核

1. 从 `check_result.data.permission_preflight.findings` 的文件、行号、API 开始查。它是词法候选，不是调用图；注释、同名函数和库代码可能误报。追踪入口、内联事件、延迟加载脚本和第三方封装，展开别名、解构、可选链、方括号及动态键，不能因扫描零命中就免检。
2. 区分存在性探测与实际操作：纯 `typeof` / 方法存在判断不申请权限；`typeof fn()` 仍会执行。追踪媒体约束变量到所有可达调用；无法确定的标出位置与待确认参数，不猜 `[1,2]`。逐条输出实际 API、文件:行号、所需 ID、降级路径。汇总排序去重，例如 `{"appInfo":{"rights":[1,4]}}`；与发布配置比对，不把候选数组当作授权或自动开权。
3. 运行时先判对应权限，再在受保护的代码块内获取对象（getter 本身可抛错），检查目标方法可调用且保留接收者，然后才做实际操作。可选链、`typeof`、已声明权限都不能证明调用成功。存储不要用 `clear()` 等破坏性操作试探；每次读写独立捕错，保存失败不回滚本局进度。
4. 媒体与定位由用户主动触发，不为探测而弹授权框；处理同步异常、Promise 拒绝、定位错误回调和无响应。等待时仍可跳过，超时恢复可操作状态；忽略迟到回调，停止迟到或不再使用的媒体轨道，取消已建立的定位监听。首屏渲染、开始按钮、关卡推进和结算均不等待这些能力。

## 交付判定

在容器或等效模拟环境中分别验证：rights 缺失 / `[]`、部分开启、已开启但 API 缺失或 getter 抛错、系统拒绝 / 不响应，以及授权成功。沿「加载 → 开始 → 核心操作 → 结算 / 重玩」走一遍；关闭的 API 零调用，无未捕获异常、白屏、永久 loading 或失效按钮。记录已测场景与结果；未实际运行的写明待验，不用静态 pass 代替。确认使用禁用 API、未保护调用或降级失败时，先修复再验包。
