---
name: s5-bjh-asset-pack
description: >-
  百度 S5 十席位冲奖交付与多机同步流水线 Skill：从 s36 拉取最新迭代包（无 rsync 依赖、保留 .v0.bak）、用 Pillow 对 5 张百家号配套素材（1:1 禁字图标 + 64px 缩略预检、9:16 居中 3:4 安全区红绿叠加图、16:9 居中 4:3 安全区红绿叠加图、双首帧）生成一张全景核验单、串联官方 aiapp-package-check 封包，并对终版 .zip 与 check_result.data 做最终提报字段一致核验。同步 s36/HK2 最新版本、制作或检查封面/图标安全区、或为任意席位打包投稿时调用。
---

# 百度 S5 十席位素材核验与同步封包流水线（`s5-bjh-asset-pack`）

本 Skill 与官方 [aiapp-package-check](../aiapp-package-check/SKILL.md) 互补：官方 Skill 负责底层校验、截首帧与 `pack_meta.py` 写盘；本 Skill 负责把**剩余 9 个席位重复要做的多机同步、5 图安全区全景预检、以及终版 `.zip` 与投稿表单逐字对账**标准化。

## 1. 真相源同步（从 `s36` / `hk2` 安全拉包，自动保护 `.v0.bak`）

动手本地精修或终审封包前，先确认最新真相源（`s36:/srv/game-iter/games/` 还是 `hk2:/home/ai-hacks/`）：

```powershell
# 推荐：直接走 SSH tar 流拉取（绕开代理/502 且无需 Windows rsync）
python .agents/skills/s5-bjh-asset-pack/scripts/bjh_pack_helper.py sync-ssh `
  --host s36 --remote-path /srv/game-iter/games/<游戏目录> `
  --dest games/active-top8/<游戏目录>

# 或从 s36 HTTP 分发站拉取最新 *-latest.zip
python .agents/skills/s5-bjh-asset-pack/scripts/bjh_pack_helper.py sync-s36 `
  --url http://36.139.194.68:8081/dist/<包名>-latest.zip `
  --dest games/active-top8/<游戏目录>
```
特性：纯 Python（不依赖 Windows 缺失的 `rsync`）；若目标目录已有代码且无 `.v0.bak`，自动先留存 `<dest>.v0.bak`；若已存在 `.v0.bak` 则绝不覆盖；同时完整保留已有 `bjh_meta/`。`verify-release` 已补充单文件 `<=10MB`、子目录重复 `index.html`、base64 内联总量 `<=1MB` 与 `check_result.data` 文件数/字节数防过期校验。

## 2. 5 图规格校验 + 安全区红绿叠加全景单

用 `image-generator` 生成或收集完 `icon` / `cover_9_16` / `cover_16_9` 与 `first_screen_*` 后，先跑一键体检 + 合成可视化核验拼图：

```powershell
python .agents/skills/s5-bjh-asset-pack/scripts/bjh_pack_helper.py inspect-assets `
  assets/bjh-covers-icons/<目录> `
  --out <scratch>/<目录>_asset_qa_sheet.png
```

脚本会检查全部 5 张图的真实文件头格式、纯 ASCII 命名、比例、分辨率、体积 `<= 5MB`，并在 `asset_qa_sheet.png` 里一次性画出：
- **1:1 图标原图 + `64×64` 真实小图预览**（用 `read_file` 人工确认**严格零文字**且小图一眼可辨）；
- **9:16 竖封面**叠加半透明红色上下 12.5% 裁切危区 + 亮绿居中 `3:4` 安全区框线；
- **16:9 横封面**叠加半透明红色左右 12.5% 裁切危区 + 亮绿居中 `4:3` 安全区框线；
- **竖/横首帧图**并排展示。

> 核验无误后，仍按官方流程用 `aiapp-package-check/scripts/pack_meta.py` 写入 `bjh_meta/` 与 `--confirmed --pack-zip`。

## 3. 终版 `.zip` 提报前总账核验

打包出最终 `submissions/<席位>/<包名>.zip` 并跑完官方 `check.py <zip>` 后，执行终验脚本提取投稿表单逐字核对卡：

```powershell
python .agents/skills/s5-bjh-asset-pack/scripts/bjh_pack_helper.py verify-release `
  submissions/<席位>/<包名>.zip
```

自动校验：
1. `.zip` 根目录存在 `index.html`，全部条目名纯 ASCII + UTF-8；
2. 包内 `check_result.data` 满足 `schema >= 3`、`result == "pass"`、`hard == 0`、`confirmed_by_author == true`、`orientation != "unknown"`；
3. `bjh_meta/` 5 张配套图全部存在且状态 `ok`；
4. 输出可直接逐字核对的 **标题 / 简介 / 体积 / 文件数** 摘要，同步更新 [SUBMISSION_TRACKER.md](../../../submissions/SUBMISSION_TRACKER.md)。
