# AFE H44 知识库快照与原始和声模板

本仓保留全部 75 套工作台进行：**11 套精选核心进行 + 25 套 `SONG_FORMS`（原 13 套 + 5 风格补齐 12 套）+ 39 套已审 AFE H44 原谱**。网页、MIDI 导出和 GNU C17 共用这批谱。

## 来源与本地真源快照

目标固件仓 `02_aurafow_tap_esp32s3/components/auraflow_engine/core` 的完整知识库已复制到本仓自包含目录 `src/engine/kb/afe_source/`（带 `kb_provenance.json` SHA-256 锚点，当前阶段本地独立调试，暂不做固件接线）：

- `src/engine/kb/afe_source/chord_types.json`：46 种规范和弦（CHTY）、159 别名
- `src/engine/kb/afe_source/progressions.json`：全量 67 套 H44 原型（工作台激活其中 39 套，其余 28 套亦可通过 `AFE_H44_PROTOTYPES` 查询调试）
- `src/engine/kb/afe_source/h44_scales.json`：37 条 H44 规范音阶（源自 `afe_h44_kb_scales.c`）
- `src/engine/kb/afe_source/h44_theory_rules.json`：张力/避音（含 `sus4` 避大三度）、教会调式、离调策略、动态 TSD 词典与旋律容忍度表
- `src/engine/kb/afe_source/scales.json`：8 条 P3-1 输入归一化音阶
- `src/engine/kb/afe_source/chord_vocab.json`：114 条 Impro-Visor 词条
- `src/engine/kb/afe_source/afe_groove_kb.json`：Groove Contracts 律动知识库

TS 运行层通过 `src/engine/kb/afeKb.ts` 读取上述快照（`src/engine/h44Catalog.ts` 与 `src/engine/harmonyEngine.ts` 直接消费）。校验与同步命令：

```sh
# 离线自检本地 KB 快照完整性、CHTY digest 与 67 套原型合法性
python3 scripts/sync-afe-kb.py --check

# 与目标固件仓逐字节核对（或 --sync 更新快照）
python3 scripts/sync-afe-kb.py --check ../02_aurafow_tap_esp32s3/components/auraflow_engine/core

# 校验工作台激活的 39 套 H44 原谱（295 槽）及音程/音阶/拍长
bun scripts/verify-h44.ts ../02_aurafow_tap_esp32s3/components/auraflow_engine/core
bun test
```

## 工作台激活的 39 套 H44 原谱分布

| 源风格 | Pop | R&B | Jazz | ACG 钢琴 | Lo-Fi | 合计 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 工作台激活数 | 7 | 6 | 4 | 9 | 13 | 39 |
| 快照全量原型 | 11 | 6 | 7 (+1 Blues) | 12 | 30 | 67 |

## 演奏约定

- 所有 295 个工作台 H44 槽在原件中均锁定和弦类型。选择第一层（基础走向）时，换种子只改变伴奏演奏，保留原谱和弦、低音和换和弦位置；开启第二层（离调借用与连接器）时，按当前 5 风格在不破坏既有色彩槽的前提下叠加句内/句尾连接器与调式借用。
- 移调遵循原件的相对根音和转位。工作台把 `acg_suspended_arrival_8` 的持续低音按原谱主音移调。其余显式 `bassPedalPc` 仍按固定音级读取。挂四和弦指定三音低音时，沿用 AFE 的校验规则回落至根音。标注 `forcedScale` 的和弦按自己的根音从 37 条 H44 音阶库计算掩码。
- 本仓既有 11 套精选进行、25 套 `SONG_FORMS` 以及 `CHORD_QUALITY_REGISTRY` 中的 38 项和弦定义（含 5 个本地扩展和弦）全部原样保留。
