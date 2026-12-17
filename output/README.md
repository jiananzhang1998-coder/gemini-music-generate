# 🔴 移植前冻结版 · 2026-12-17

Git 标签 `afe-freeze-20261217` 固定本次四轨原型。固件侧从 [正式交接包](afe-ready-20261217.zip) 获取源码、版本清单、111 份 MIDI 和主机验收报告。

- [预检指南](../docs/AFE_PREFLIGHT.md) 说明如何从源码复验。仓库根目录可运行 `npm run preflight`。
- [接线契约](../docs/AURAFLOW_MIGRATION_BOUNDARY.md) 说明段落、和声、四轨直拍原谱及演奏意图的交接方式。
- [音乐规则指南](../MUSIC_RULES.md) 记录每层的修改入口。历史审计和试听仅供回顾，冻结基准见 [SEED v2 样本](../tests/fixtures/afe-seed-v2.json)。

在本目录校验交接包及包内文件。解压时使用空目录，保留原有的本地验收记录。

```sh
echo 'bae86a6c2e64d71a23630203320c28d5fed27bf3fdf283240a9bff347b27c3a6  afe-ready-20261217.zip' | shasum -a 256 -c -
verify_dir=$(mktemp -d)
unzip -q afe-ready-20261217.zip -d "$verify_dir"
(cd "$verify_dir/afe-ready-20261217" && shasum -a 256 -c SHA256SUMS)
```

本次主机对照使用引擎 `a944d3c8`，固件主仓 `bc452935` 记录的引擎为 `a6fb945d`。真实主旋律、五轨合奏以及 SAM5504 真机验收由固件仓继续完成。
