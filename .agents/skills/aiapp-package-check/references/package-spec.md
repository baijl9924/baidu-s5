# 代码包结构与交付规范

除 §5 视频 100–150MB、§7 素材格式（视频超过 1080P、短边低于 720、超过 60fps、码率超过 12Mbps、字幕非 UTF-8 除外）、§8 夹带文件（`.exe` 除外）是**建议改**外，本文件里的都是**硬性项**：不满足就上不了线。

## 1. 入口：`index.html` 必须在包根，且必须就叫这个名字

交付目录的**第一层**就要有 `index.html`。它是入口，线上地址直接由它决定。

常见错法（都实测遇到过）：

```
xxx_交付包/04_H5应用包/site/index.html     入口埋在三层目录里
xxx_交付包/H5应用包/互动剧.html             入口不叫 index.html
xxx/请回答双门洞1988.html                   入口用了应用名
xxx/互动剧H5.html
```

为什么不能用别的名字：平台按固定规则拼线上地址，入口名不是 `index.html` 就拼不出来。
而且中文文件名会让地址带中文，下游有校验会拒。

**包里只能有这一个 `index.html`**。子目录里不要再放 `index.html`（常见于把另一个页面、
旧版本、第三方 demo 一起打了进来）：一个代码包只能有一个入口页面，子目录里再出现
`index.html` 会被拦截。确实要多个页面的，子页面改成别的名字（如 `page.html`），
并同步改掉引用它的地方；用不到的直接删掉。

```
正确   index.html  js/app.js  pages/page.html
错误   index.html  js/app.js  demo/index.html   子目录里还有一个入口页
```

## 2. 打包方式：压的是文件，不是装文件的那个文件夹

这是最高频的错误形态。**压缩的是「与 `index.html` 同级的那批文件」本身，
不是它们所在的文件夹。**

```
正确   cd site && zip -r ../app.zip .        解压后顶层直接是 index.html
错误   zip -r app.zip site/                  解压后多一层 site/
```

解压后如果顶层是个文件夹而不是 `index.html`，就是压错了，重新压。

### 压缩方法只能用 Store 或 Deflate

平台的解压器只认这两种。`deflate64`、`bzip2`、`lzma`、`zstd` 压出来的条目解不开，
**一个这样的条目就能让整包失败**。

默认设置基本都是 Deflate，不用管；只有手动调过「压缩方法」或者开了
「超大文件优化」之类的选项才会踩到。

条目数也不要超过 **10000 个**，这是平台解压的上限。

### 压缩包不能加密码

平台要先解压才能读页面和文案，加了密码的包解不开，会被直接拦截。压缩时不要勾「加密」、
不要设密码；用解压软件打开时提示输密码的，就是加密了，去掉密码重新打包。

## 3. 文件名、目录名必须是纯 ASCII

两条要求，严重程度不一样：

- **编码必须是 UTF-8。** 平台侧解压压缩包用的是函数计算（CFC），它**不支持非 UTF-8 的
  文件名和文件夹名**。踩到这条不是"地址难看"，是**整包解压失败或中途断掉，直接上不了线**。
- **不要用中文，不要用空格。** 就算编码是合法 UTF-8，中文名也会让线上地址变成一长串
  转义字符，下游有系统对带中文的地址有校验。

```
videos/第14集A.mp4        → videos/ep14a.mp4
assets/背景图.png         → assets/bg.png
我的 游戏/index.html      → mygame/index.html
```

用小写字母、数字、连字符、下划线。

**先把名字改成 ASCII，再打包，两条一起就解决了**——ASCII 是 UTF-8 的子集，
任何打包工具都不会出错。反过来，只要包里还有中文名，就得操心用什么工具压。

### 为什么会出现非 UTF-8：Windows 自带的「压缩文件夹」

Windows 资源管理器右键「发送到 → 压缩的文件夹」打出来的 zip，**中文名存的是 GBK**。
你在本机解压一切正常，因为本机也按 GBK 解；传到平台就解压失败。

这不是小概率，提交上来的包里相当一部分是这么打的，有的包几百个条目里大半都是 GBK 名。

所以**别指望"本地解压没问题"能说明什么**。改成 ASCII 名是唯一可靠的做法。

## 4. 不要有 `../`、绝对路径、符号链接

打包时不要包含指向包外的路径。压缩包里出现 `../` 或以 `/` 开头的条目会被直接拒收。

## 5. 体积

```
解压后总体积 ≤ 1GB        超过走不了常规交付流程
视频单文件   ≤ 150MB      .mp4 / .m4v / .mov / .webm；推荐 ≤ 100MB，100–150MB 建议改
其余单文件   ≤ 10MB       js、wasm、图片、音频、字体、数据等游戏资源
```

注意是**解压后**的口径。视频为主的包压缩比接近 1，zip 大小和解压后差不多；
但如果你的包里有大量文本/数据，zip 可能很小而解压后很大，按解压后算。

主要占体积的是视频，优化方向：把超长视频切段按需加载、重复素材去重，码率控制在推荐的 6–10Mbps。
视频控制在 100MB 内有利于播放流畅。单文件超限时：视频切段（100MB 按 10Mbps 约 1 分 20 秒、
按 6Mbps 约 2 分 10 秒，见 §7），
不要靠降分辨率或把码率压到 2Mbps 以下；大的 js／wasm／数据拆成多个文件；图片、音频压缩或降码率。

### 素材不要内联，不要重复

```
base64 内联素材总量 > 1MB，或因内联导致单文件超 10MB     必须改
单个内联素材 > 100KB                                  建议改
内容完全相同的素材（≥ 50KB）存了多份                   建议改
```

- **内联**：图片、音频、模型、字体以 `data:...;base64,` 写进 html／js／css。体积多 1/3，
  而且整个应用只剩一个请求，首屏要等全部下完（见 [interaction-rules.md](interaction-rules.md) I8）。
  html／js 超过 10MB 时，先看是不是内联导致的——是的话病因是内联，拆 js 解决不了。
  4KB 以下的小图标内联没问题
- **重复**：同一素材存了多份（不同文件名的同一张图、同一段音频被内联两次）。实测一个包里
  同一个 5MB 的 mp3 内联了两次，重复部分合计近 10MB。只保留一份，所有地方引用同一路径

`check.py` 会统计内联素材的类型与体积，并按内容 hash 找重复素材。人工确认内联可以：

```bash
# 列出内联素材的类型和数量
grep -oE 'data:[a-z]+/[a-z0-9.+-]+;base64' -r --include='*.html' --include='*.js' --include='*.css' "$DIR" | sort | uniq -c
```

## 6. 相对引用必须都能解析

`index.html` 和 js/css 里引用的每个资源，都要真实存在于包内、**路径大小写一致**。

两个最常见的坑：

- **大小写不一致**：本地 macOS/Windows 不区分大小写，线上区分。
  `Assets/App.js` 引用写成 `assets/app.js`，本地好的，线上 404、页面白屏。
- **引用了包外的东西**：`../common/lib.js` 这种，打包后就没了。

动态拼出来的路径（`'bgm/bgm-' + bpm + '.mp3'`）脚本查不了，这类要自己确认
拼出来的文件都在包里。

## 7. 素材格式：要能被转存

《基础要求》：包内的图片、视频、音频素材**需允许转存至百家号服务器**。

- 素材必须是普通静态文件：不加密、不混淆，不要运行时解密或从 base64 / 分片拼出媒体文件
- 推荐格式：图片 `png` / `jpg` / `jpeg`，视频 `mp4`，音频 `mp3` / `wav`。
  其他格式（`webp`、`gif`、`webm`、`ogg`、`m4a`、`mov` 等）是**建议改**：不保证能转存，
  而且 `webm` / `ogg` 在 iOS 上本身就放不了。能转就转成推荐格式
- `svg` 图标、字体文件不在此列，照常使用

### 视频规格与编码（互动视频 / 互动剧重点）

按《视频导出规格说明》（统一视频规格要求，横屏 / 竖屏通用版）。**清晰度以短边定义**：1080P 即短边 1080，
横屏 1920×1080（16:9）、竖屏 1080×1920（9:16），下面每条规则横竖屏都适用。

```
分辨率     新产出统一短边 1080：横屏 1920×1080，竖屏 1080×1920
           超过 1080P（短边 > 1080 或长边 > 1920）       必须改
           短边低于 720（存量素材下限，不得再低）         必须改
           短边 720–1080：存量素材可保留，新产出统一 1080  建议改
           不是 16:9 / 9:16                              建议改（交互设计需要的比例可保留）
帧率       统一 30fps；高速运动／快速操作演示可申请 60fps
           超过 60fps                                   必须改
           30–60fps                                     建议改（确认是否申请过 60fps）
视频码率   ≤ 12Mbps，推荐 6–10Mbps，动态码率（VBR）      超过 12Mbps 必须改
           建议 ≥ 2Mbps                                 低于 2Mbps 建议改
视频编码   优先 HEVC（H.265），标签用 hvc1；兼容 H.264    建议改
音频       AAC，128kbps（192kbps 亦可），48kHz          建议改
封装       MP4                                          建议改（见上方素材格式）
单视频大小 ≤ 150MB，推荐 ≤ 100MB                         超过 150MB 必须改，100–150MB 建议改（见 §5）
Faststart  moov 索引前置（可选，线上分发建议启用）       建议改
字幕       独立 SRT 文件，UTF-8 编码                     非 UTF-8 必须改
           竖屏字幕在画面安全区内                        人工确认
```

- **超过 1080P 必须改**：手机屏幕用不上更高的分辨率，只会让包体变大、首屏变慢、解码发热
- **短边低于 720 必须改**：规格写明存量素材最低短边 720、不得再低。用原始素材重新导出，
  不要把低清视频直接放大（放大不会变清楚，只会变大）
- **不要靠降分辨率压体积**：文件小也按短边 1080 / 30fps / HEVC 优先出；体积超了先降码率（不低于 2Mbps）或切段
- **码率不低于 2Mbps**：低于这个值，PPT、板书、代码、字幕这类文字会糊。时长明显超出按码率估算的合理范围、
  文件却仍小于 100MB 的视频（比如 10 分钟只有 50MB，约 0.7Mbps），就是压过头了，要复核码率和文字清晰度
- **用动态码率（VBR）**：平均码率设在 6–10Mbps，峰值卡在 12Mbps，ffmpeg 里是 `-b:v 8M -maxrate 12M`。
  脚本只算平均码率，峰值测不到
- **优先 HEVC**：同等画质下体积约为 H.264 的一半，更容易把视频控制在 100MB 内、满足首屏加载要求
- **HEVC 要用 `hvc1` 标签**：`hev1` 标签的 HEVC 在 iOS 上放不出来，重新封装即可，不用重新编码
- **音轨用 AAC 128kbps（192kbps 亦可）/ 48kHz**：MP4 里装 MP3 音轨兼容性差
- **建议做 Faststart**：规格里是可选项，但没做时 moov 索引在文件末尾，要整段下完才能播、拖不了进度条。
  只是把索引挪到前面，**不重新编码、画质无损**，如启用放在导出／转码流程的最后一步
- **字幕放在播放方向的主体安全区内**：烧进画面的字幕、底部文字也是有效信息。竖屏按主安全区的左右 17pt、
  距顶部占位下沿 12pt、距 homebar 上沿 27pt 留白；横屏避开实际系统禁区和右上角胶囊缺口，不套用竖屏间距
  （见 [interaction-rules.md](interaction-rules.md) I4）。脚本查不了画面内容，要真机看
- **单视频大小**：≤ 150MB，推荐控制在 100MB 以内，有利于播放流畅度

**能放多长**（横屏、竖屏同一码率下时长一致）：

```
             100MB（推荐）    150MB（上限）
10Mbps       约 1 分 20 秒     约 2 分钟
6Mbps        约 2 分 10 秒     约 3 分 20 秒
```

超过这个时长就切段按需加载，不要为了塞进体积把码率压到 2Mbps 以下或降分辨率。

```bash
# 标准导出：1080P + HEVC(hvc1) + 平均 8Mbps 动态码率(峰值 12Mbps) + 30fps + AAC 128k 48kHz + faststart
# 横屏 scale=1920:-2，竖屏改成 scale=1080:-2；申请过 60fps 的去掉 -r 30
ffmpeg -i in.mp4 -vf scale=1920:-2 -r 30 -c:v libx265 -tag:v hvc1 -b:v 8M -maxrate 12M -bufsize 24M \
  -c:a aac -b:a 128k -ar 48000 -movflags +faststart out.mp4
# 只补 faststart（不重新编码，画质无损）
ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4
# 已经是 HEVC、只是标签是 hev1：只改标签，顺便 faststart
ffmpeg -i in.mp4 -c copy -tag:v hvc1 -movflags +faststart out.mp4
# GBK 字幕转 UTF-8
iconv -f GBK -t UTF-8 in.srt > out.srt
```

`check.py` 会读 MP4 / MOV 的盒子结构，检查分辨率、帧率、视频与音频码率、编码、采样率和 moov 位置，
并检查 `.srt` / `.vtt` 是否 UTF-8。帧率和码率按「样本数、样本总字节 ÷ 轨道时长」算平均值；
分片 MP4 拿不到这些就不报。要人工确认可用：

```bash
ffprobe -v error -show_entries stream=codec_name,codec_tag_string,width,height,r_frame_rate,bit_rate,sample_rate -of csv in.mp4
# 看 moov 是否在 mdat 前面：输出里 moov 出现在 mdat 之前即已 faststart
ffprobe -v trace in.mp4 2>&1 | grep -E "type:'(moov|mdat)'" | head -2
```

## 7.1 页面资源引用限制

页面里的资源不得写 `no-referrer`。`<img>` 的 `referrerpolicy` 是 Web 标准支持的属性，
因此 `<img referrerpolicy="no-referrer">` 必须拦截；`<video>` 当前没有标准的
`referrerpolicy` 属性，但视频及其 `<source>` 的请求仍受页面级策略或脚本请求配置影响，
也一并禁止通过这些方式设置 `no-referrer`。

检查 HTML、CSS、JS 中的资源标签、样式和动态资源配置，包括
`referrerpolicy="no-referrer"`、`referrerPolicy: "no-referrer"`、
`<meta name="referrer" content="no-referrer">` 及大小写等价写法；删除该配置即可，
不要用它规避资源引用检查。

## 8. 不要夹带非网页内容

这些都不该出现在交付目录里：

```
启动服务.bat / serve.py / 启动.cmd      本机调试用的
使用说明.txt / README.md / 交付说明      文档
作者模板.xlsx / 简介.docx                表格文档
剧情树-xxx.html / 自检.html / diag.html  自查页
封面/ 图标/                              封面图标单独提供，不要放进包
__MACOSX/ .DS_Store                     macOS 打包残留
*.exe                                   绝对不要
```

它们会被当成应用素材统计进去，干扰审核；`.exe` 放到公开地址下还会被安全扫描拦。

打包前清一遍，只留 `index.html` 和它真正需要的资源。

**例外：`check_result.data`** 是自检工具自己写在包根的结果文件，
要留着跟包一起交付，平台侧靠它知道这个包自检过没有、结论是什么、横屏还是竖屏。
它不算夹带，也不会被上面的规则报出来。

同样的例外：包根 `bjh_meta/` 是平台配套素材目录（图标、两种比例封面、竖/横首帧图，见第 11 节），
留着跟包交付，不算夹带，也**不计入应用本体文件数、体积和 `package.digest`**；部署到 C 端 CDN 时由平台剥离。
过渡兼容：旧版脚本写在包根的 `first_screen_portrait.png`、`first_screen_landscape.png` 同样豁免，
新流程统一落在 `bjh_meta/` 下。`封面/`、`图标/` 这种自建目录仍然不要放进包。

## 9. 自检结果文件 `check_result.data`

跑完生成在包根；对已经打好的 zip 跑时，覆盖写进压缩包的包根（不用重新打包）。内容是一段 JSON，
schema 3 向后兼容 schema 2 的全部顶层字段，新增 `meta` 与 `assets`：

```json
{"schema": 3, "checked_at": "2026-12-08T15:00:00+0800",
 "tool": {"name": "aiapp-package-check", "fingerprint": "189fa6537848"},
 "result": "pass|soft|hard", "hard": 0, "soft": 2,
 "issues": [{"level": "soft", "title": "3 个素材不是推荐格式"}],
 "package": {"files": 141, "bytes": 51518357, "digest": "9ac203915eb405a36a7b670e5965f763"},
 "orientation": {"value": "portrait|landscape|unknown", "source": "declared|detected", "evidence": []},
 "audio": 1,
 "external_network": {"hit": false, "files": []},
 "custom_input": {"hit": false, "files": []},
 "meta": {"title": "星星收集", "intro": "点击收集星星，看看能得多少分",
          "source_mode": "scratch", "confirmed_by_author": true},
 "assets": {
   "icon": {"path": "bjh_meta/icon.png", "ratio": "1:1", "mime": "image/png",
            "width": 1024, "height": 1024, "bytes": 184200, "md5": "…",
            "source": "generated", "status": "ok"},
   "cover_9_16": {"path": "bjh_meta/cover_9_16.png", "ratio": "9:16", "safe_zone": "3:4_center", "…": "…", "status": "ok"},
   "cover_16_9": {"path": "bjh_meta/cover_16_9.png", "ratio": "16:9", "safe_zone": "4:3_center", "…": "…", "status": "ok"},
   "first_frame_portrait": {"path": "bjh_meta/first_screen_portrait.png", "ratio": "portrait_xr", "…": "…", "status": "ok|missing|invalid"},
   "first_frame_landscape": {"path": "bjh_meta/first_screen_landscape.png", "ratio": "landscape_xr", "…": "…", "status": "ok|missing|invalid"}
 }}
```

- `result`：`hard` 有硬性问题、`soft` 只有建议项、`pass` 全通过。有硬性问题也会写文件——
  「扫过但没过」和「没扫过」要能分开
- `tool.fingerprint`：脚本自身内容的短 hash，用来标识是哪一版工具扫的
- `package.digest`：包内文件清单的指纹，**不含本文件自身和 `bjh_meta/`**，所以重复跑、生成素材前后值都不变；
  改了包没重跑自检时，这个值和实际内容对不上
- `orientation.value`：静态扫不准，脚本只把命中的信号记进 `evidence`、`value` 留 `unknown`，
  由助手读代码判定后用 `--set-orientation portrait|landscape` 回填，这时 `source` 变成 `declared`
- `audio`：是不是有声应用，`0` 无声、`1` 有声，脚本每次扫描自动判。命中任一条就是有声：
  包里有不是静音的音频文件（mp3／wav／m4a／aac／ogg 等）或视频音轨、代码里内联了 `data:audio/…`、
  代码自己合成声音（`createOscillator`、`speechSynthesis`、Tone.js、zzfx／sfxr 等电子音效库）。
  只建了 `AudioContext` 不算：很多引擎不放声音也会建
- 静音的音频／音轨不算有声，分两层判：
  - AAC 音轨（mp4／m4a）看每帧大小，所有帧都不超过 32 字节就是数字静音（剪辑软件导出的空音轨，
    实测静音帧 4–6 字节、有声帧几十到几百字节），不需要任何依赖
  - 本机装了 ffmpeg 时，其余媒体解码测峰值音量，低于 -50dB 算无声，带底噪的「伪静音」、mp3／wav 静音文件也能判对
  - 两样都判不了的（没装 ffmpeg 时的 mp3／wav、webm 音轨）按有声算。判成静音的文件会打印在统计行里
- `external_network`（schema 2 起）：运行时是否真的会往外网发请求，平台上传时会看 `hit` 拦包。
  命中口径：`fetch`／`XMLHttpRequest.open`／`sendBeacon`／`EventSource`／`WebSocket` 打开绝对地址、
  动态 `import()` 远程模块、`script/iframe/img/video/audio/source/embed/track/link` 的 `src`·`href`、
  CSS `url()` 指向外网。排除 `localhost`、`data:`／`blob:` 和 `www.w3.org` 这类 xmlns 命名空间
- `custom_input`（schema 2 起）：是否有自定义输入入口，沿用第 7 节 UGC 判定，平台上传时看 `hit` 拦包。
  只算非压缩文件里的确定命中（压缩过的引擎／打包产物不算），并排除剧情树、审阅台、交付说明等辅助文件；
  `files` 只给命中的文件相对路径，服务端只读 `hit`
- `meta`（schema 3 起）：基础文案。`title`／`intro` 未生成时为 `null`；`source_mode` 取
  `scratch`（从零新建）/ `adapt`（改造）/ `existing`（已有包校验）；`confirmed_by_author` 表示作者确认过文案
- `assets`（schema 3 起）：配套素材索引，五个键固定存在。`path` 固定以 `bjh_meta/` 开头（缺失为 `null`）；
  `status` 取 `ok`（可回传）/ `missing`（没生成或跳过）/ `invalid`（格式尺寸不合格、首帧未加载完成/启动失败/空屏、人工复核不合格，附 `reason`）；
  `md5` 在 `ok` 时必填；`source` 取 `user` / `generated` / `composed` / `screenshot`。合成图另带可选 `derived_from` 记录依赖的首帧/素材，
  来源失效或变化时会自动标为 invalid；人工复核驳回的素材带 `manual_issue`，后续重扫保持 invalid。**图片一律以文件形式放在
  `bjh_meta/`，严禁把 Base64 塞进本文件**
- 文件会随包平铺到公开地址，里面只放包内已有的信息（文件名、问题标题），不写本机路径和作者信息
- 这个文件**不是门禁**：在作者本机生成、可以手改，平台该查的仍然自己查。它的作用是标记
  「扫过、哪一版工具扫的、当时什么结论」

## 10. 应用首屏截图

平台上传要「应用首屏截图」：应用**加载完成后**的第一屏，不是 loading 页，也不是封面图。
用脚本在本机浏览器里真实加载包来截，不用作者手动截：

```bash
python3 scripts/screenshot.py <代码包目录|代码包.zip>
python3 scripts/screenshot.py <目录|zip> --wait 10                 # 看图发现还在 loading，加长等待重拍
python3 scripts/screenshot.py <目录|zip> --wait 30 --timeout 90    # 引擎包加载特别慢时
python3 scripts/screenshot.py <目录|zip> --chrome "/path/to/chrome" # 自动找不到浏览器时
```

| 文件（包内 `bjh_meta/`） | 设备 | 尺寸 |
| --- | --- | --- |
| `first_screen_portrait.png` | iPhone XR 竖屏，414×896 pt，2 倍 | 828×1792 |
| `first_screen_landscape.png` | iPhone XR 横屏，896×414 pt，2 倍 | 1792×828 |

- **环境**：需要本机装了 Chrome、Edge 或 Chromium，不用装别的。浏览器用一次性配置启动，不读作者自己的浏览器数据
- **怎么加载**：在本机 `127.0.0.1` 起临时服务来加载包，不用 `file://` 打开（那样 fetch、ES module 会被拦，和端内不一致）。
  外网请求一律拦掉，和端内无网络一致；被拦的域名会打印出来
- **两个方向各全新加载一次**：很多应用只在加载时按屏幕算一次布局，竖屏加载完再转横屏得到的不是横屏首屏
- **怎么算加载完**：load 事件触发 → 1.5 秒内没有任何网络请求 → 页面上没有可见的
  `<progress>`、名字带 loading／loader／preload／splash／progress 的元素、「加载中／loading／百分比」短文本 →
  画面连续 3 次不变（有循环动画的，前面都满足后再等 3 秒也算完）。之后再等 `--wait` 秒（默认 1 秒）截图。
  页面明确显示启动失败且主画面未出现时判失败；普通警告不影响主画面时不据此判失败
- **超时**：`--timeout`（默认 30 秒）内没满足也照样截，打印没满足的是哪一项，退出码 2
- **写到哪**：默认写进包内 `bjh_meta/`，并同步刷新 `check_result.data` 的 `assets.first_frame_*`；
  目录模式直接写进目录，zip 整包重写进包（保留其他条目和 `check_result.data`，原子替换，失败不动原包）。
  加 `--out-root` 可退回旧行为（写包根）
- **逐方向持久化判定**：每张首帧 PNG 内嵌 `aiapp_capture` tEXt 判定（是否加载完成、原因）。先截图后自检、删除
  `check_result.data` 后复检或重新打包都沿用该判定；缺少截图判定时不能仅凭图片存在/尺寸正确判 `ok`，需重新跑
  `screenshot.py`。横竖屏各自独立，重截后对应方向可恢复
- **没加载完/启动失败/空屏**：像素级检出纯白／纯黑／主色占比过高的单色空屏、明确启动失败或超时仍未就绪时，对应项标
  `status: "invalid"` 并写 `reason`，不会悄悄标成 `ok`；入库侧据此忽略该图。无效首帧不得用于兜底合成图标或封面
- **纯色误判兜底**：极简页面（纯色底 + 少量文案）像素上也接近单色。检出单色时先看页面有没有可见文案，
  有就按已加载处理并在输出里说明；确实只有纯色画布才判空屏。作者确认画面没问题仍被拦住时，加 `--accept-blank` 放行（会打印说明）
- **必须看图复核**：canvas 引擎把进度条画在画布里，脚本看不出来。截到进度条、启动失败页、引擎 logo、白屏的，
  加 `--wait` 重拍；重拍还是白屏，看脚本打印的页面报错和资源加载失败，那多半也是端内卡住的原因
- 手机竖屏应用的手机横屏图出现「请旋转手机」提示属于正常，反之亦然；「点击开始」页就是首屏，不用点进去。**这是手机方向下的首帧预期，不等于桌面可用性通过**：新建应用还要在桌面宽屏窗口单独打开并试用；桌面不能只出现手机旋转提示，桌面可玩画布和输入方式须实际可用。
- **安全区与背景复核**：竖屏按主／次区，横屏按单一安全区的右上缺口复核有效信息与交互，另查背景自适应铺满（见交互规范 I4／I7）。
  浏览器截图没有真实端胶囊和系统栏，也不保证 `env()` 与端内一致，不能据此判定胶囊避让／系统禁区合规；
  必须再用端内真机复核实际占位、pt 间距和触控热区，不能按截图物理像素直接估算 pt

## 11. 配套素材目录 `bjh_meta/`

图标、两种比例封面和竖/横首帧图统一放在包根 `bjh_meta/`，文件名固定：

| 素材 | 文件 | 规格 | 特殊约束 |
| --- | --- | --- | --- |
| 1:1 图标 | `icon.png`（或 `.jpg`） | 1:1，建议 512×512 或 1024×1024，≤5MB，PNG/JPEG | **严格禁字**：不放文字、角标、边框，居中单体主视觉 |
| 9:16 竖版封面 | `cover_9_16.png`（或 `.jpg`） | 9:16，建议 1080×1920（最低 720×1280），≤5MB | **居中 3:4 安全区**：`y: 12.5%～87.5%`（1080×1920 即 `y=240..1680`），主角与主要文案不出区；上下 12.5% 只用背景自然延展 |
| 16:9 横版封面 | `cover_16_9.png`（或 `.jpg`） | 16:9，建议 1920×1080（最低 1280×720），≤5MB | **居中 4:3 安全区**：`x: 12.5%～87.5%`（1920×1080 即 `x=240..1680`），主角与主要文案不出区；左右 12.5% 只用背景自然延展 |
| 竖屏首帧 | `first_screen_portrait.png` | 828×1792 PNG，iPhone XR 手机 UA，加载完成态 | 见第 10 节 |
| 横屏首帧 | `first_screen_landscape.png` | 1792×828 PNG，iPhone XR 手机 UA，加载完成态 | 见第 10 节 |

- 用 `scripts/pack_meta.py` 写入：会校验真实魔数（PNG/JPEG，不信后缀）、宽高比（±2% 容差）、
  最小尺寸与 5MB 上限，计算 `md5` 后更新 `check_result.data`
- 不合格只标 `status: "invalid"` 并给修复指引，**不计入 `hard`、不阻塞上传**；缺失标 `missing`
- 安全区自检：`pack_meta.py --check-safe-zone <图> --safe-zone-out /tmp/crop.png`
  会按竖图裁居中 3:4、横图裁居中 4:3 导出预览，交给助手看图确认不裁人、不裁字；预览图只放 `/tmp`，不要打进包
- 无生图工具，或生图重试一次仍失败时，可 `--compose-fallback` 用本机 Chrome 兜底：至少有一个有效首帧才会生成任何兜底图；独立透明主体按可见轮廓居中放大到约 70%，底色默认从有效首帧取主色（`--icon-bg` 可指定），无独立素材时读图后用 `--icon-crop` 指定有效首帧主体裁剪框，无法确认无字主体时跳过图标。无效首帧不用于配图；无有效首帧时跳过所有自动合成，但保留已有作者成品图。Chrome 封面排入已确认标题。合成结果记录 `derived_from`，依赖失效/变化自动标 invalid
- AI 生图接口报错、超时或无图时最多重试 1 次；仍失败则输出 3 条已填 Prompt、转 Chrome 兜底或标 `missing`，说明原因后继续交付。封面默认使用带标题模板；标题中文渲染失败最多重抽 1 次，仍失败则改用无字模板并说明。标题变更后重新核对已生成封面上的标题
- 读图发现图标带标题/按钮文字/分数时，用 `pack_meta.py <包> --reject-asset icon="原因"` 标记人工复核不通过；重扫保持 invalid，不影响首帧和封面
- 标题或简介任一变化会自动把 `confirmed_by_author` 重置为 false，单独展示最新文案并经作者确认后再用 `--confirmed` 标回；只复检、重打包或换图时确认状态不变
- `bjh_meta/` 不计入应用本体文件数与 `package.digest`，也不触发夹带规则；平台部署 C 端时会剥离该目录

## 自检清单

- [ ] `index.html` 在交付目录第一层，文件名就是 `index.html`
- [ ] 包里只有包根这一个 `index.html`，子目录里没有别的 `index.html`
- [ ] 解压后顶层直接是文件，**没有多套一层目录**
- [ ] 所有文件名、目录名只含小写字母、数字、连字符、下划线（纯 ASCII，无中文、无空格）
- [ ] 压缩包内的文件名、文件夹名是 UTF-8 编码（名字全是 ASCII 就自动满足）
- [ ] 压缩方法是 Store 或 Deflate，条目数不超过 10000
- [ ] 压缩包没有设密码（未加密）
- [ ] 没有 `../`、绝对路径、符号链接
- [ ] 解压后总体积 ≤ 1GB
- [ ] 视频单文件 ≤ 150MB（推荐 ≤ 100MB），其余单文件 ≤ 10MB
- [ ] 素材没有以 base64 内联进 html／js／css（4KB 以下小图标除外）；没有重复素材
- [ ] 页面引用的每个资源都在包内，路径大小写与实际文件完全一致
- [ ] 动态拼接的资源路径已自行确认文件都存在
- [ ] 图片用 png / jpg / jpeg，视频用 mp4，音频用 mp3 / wav，且都是未加密的静态文件
- [ ] 包根有自检工具生成的 `check_result.data`（`schema` 为 3），横竖屏已回填（`orientation.value` 不是 `unknown`）
- [ ] `bjh_meta/` 下的竖/横首帧图都看过，是加载完成后的首屏，不是进度条、启动失败页、白屏、黑屏；没截到就标 `missing`，不硬凑
- [ ] `bjh_meta/` 下图标 1:1 且无文字（无标题、按钮文字、分数）；9:16 / 16:9 封面默认含与已确认应用标题逐字一致的标题，并分别和主体位于居中 3:4 / 4:3 安全区内；若中文标题渲染失败退回无字版，已在交付摘要注明
- [ ] 无效首帧未被用于合成图标或封面；合成图依赖首帧/素材变化后已重新生成或标为 invalid
- [ ] `check_result.data` 里没有 Base64 图片，`assets.*.path` 都以 `bjh_meta/` 开头
- [ ] 视频短边 ≤ 1080、长边 ≤ 1920；新产出统一短边 1080（横屏 1920×1080、竖屏 1080×1920），存量短边不低于 720
- [ ] 帧率 30fps（申请过的高速运动演示最多 60fps）
- [ ] 视频码率 ≤ 12Mbps（推荐 6–10Mbps，动态码率），不低于 2Mbps，文字清晰可读；超过体积对应时长的已切段
- [ ] 优先 HEVC（`hvc1` 标签）；音轨 AAC 128kbps（或 192kbps）/ 48kHz；封装 MP4
- [ ] 视频建议做 faststart（`-movflags +faststart`）
- [ ] 字幕是独立的 `.srt` 文件，UTF-8 编码；字幕已按播放方向在真机确认位于主体安全区内，未侵入系统禁区／端胶囊避让范围
- [ ] 没有调试脚本、说明文档、模板表、自检页、封面图标目录、打包残留
- [ ] 没有 `.exe`
