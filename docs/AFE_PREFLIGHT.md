# 🔴 Gemini → AuraFlow 移植前预检与交接

**交付到四轨原谱和主机预览。设备继续走 Direct。** 本阶段在 Gemini 仓固定原型输入、逐层比较并打包。固件侧收到后先核对版本和四轨，再接真实主旋律。不要直接把完整主机参考头编进固件。

## 接收方先做三件事

> **识别隔离导入。** 如果 `versions.json` 含 `isolated_import: true`，本包报告来自一次性工作树。请先查 `checks/isolated-import.json` 中的现场改动、原导入器锁定值、候选头与副本生成物摘要。真实固件仓和导入器均保留原状。正式导入需在固件仓单独评审候选摘要和本地改动。下文 2026-12-17 的版本仅用于回看当日基线，本次比对的版本请以本包记录为准。

1. 解压交接包，在包根目录运行 `shasum -a 256 -c SHA256SUMS`。`versions.json` 分开记录编号规则 `seedVersion: 2` 和本次参考谱 `fixtureVersion: comp-v3`。`crossRepoReports` 为真时，包内还附有本次主机跨仓比对报告。
2. 核对固件主仓 `firmware_head`、该提交记录的引擎 `gitlink` 和现场引擎 `engine_checkout`。2026-12-17 这轮对照使用主仓 **bc452935**、现场引擎 **a944d3c8**。主仓记录的是 **a6fb945d**。只按主仓记录还原会落到另一版引擎。
3. 读包内 `CONTRACT.md` 和 `reference/index.json`。完整源码在 `source/auraflow_project_src.zip`，解压进入 `auraflow_gemini_comp/`，契约原文在 `docs/AURAFLOW_MIGRATION_BOUNDARY.md`。用该快照复验，避免遗漏本地未提交的文件。

`source/afe_comp_c17_delivery.zip` 只包含单轨 Comp 及说明，供查阅接口和运行单测。旧适配器的 Bass 回调和窗口字段需要对照契约。主机参考头由 `src/engine/gnuC17Source.ts` 生成，含双精度代码与本地表。历史文件 `public/assets/aistudio/harmony_engine_e4d9a064.h` 不参与比对。固件 CHTY / VOCB 只能从 AFAS 运行期读取。

## 对照顺序

| 层 | 看哪份数据 | 首先核查 |
|---|---|---|
| L1a / L1b | `index.json` 的 `group / seed / overrides / programs`，探针的 `config / instruments / structure` | SEED v2 完整编号只解析一次。四轨定案保留到器配，不由各轨重新抽取 |
| L2 | 探针的 `slots` | 按品质和有序音程绑定。逐槽比指定低音、T/S/D、解决义务、根音相对音阶及来去调域 |
| L3 | 探针的 `bars / stops / written`，各曲的 `writtenSha256` | 鼓与 Bass 共用底鼓网格，Comp 避开实写 Bass，PAD 最后读取两轨。2 和 4 小节分块结果一致 |
| L4 | 各曲的 `tracks / tempo / endTick / sha256` 以及对应 MIDI | 直拍谱先冻结。Swing、门控、踏板各投影一次。主机回执与真实五轨验收分开记录 |

所有样本路径相对交接包的 `reference/`。共 111 份 SMF1，480 PPQN，完整曲终，`loop:false`。其中 `default/` 为 100 首默认曲，覆盖 5 风格、10 Groove、20 行鼓谱。 `pairings/` 为 10 套**手动覆盖**，回放时叠加同条记录的 `overrides`。 `probes/320.mid` 为额外用例。不要用网页循环播放的导出来比字节。

- `programs` 和原谱声部 0–3 的顺序均为 Bass、Comp、PAD、Drum。AFE 的 3 留给 Lead，鼓转成 4。MIDI 通道另计，分别为 3、2、4、9。Ch0 留给用户。
- `program` 为 L1b 选定值，`smfPC` 是实际发送的 Program Change，未发送时为 null。用 `attacks` 判断是否发声。例如配器 #91 发送了 Ch9 PC 0，鼓击数为 0。`tick0Cc` 按发送顺序保留初始控制器。实际 Bank 和设备校准由宿主验证。
- `tempo` 按 [tick, 每四分音符微秒数] 保存全部变速点。`eventsSha256` 对该通道的 [tick,status,key,value] 数组按 JS 紧凑 JSON 取摘要，定位差异时先看原谱，再看单轨，最后看整份 MIDI。

### 四个可逐槽排查的样本

| 文件 | 检查点 |
|---|---|
| `probes/4.json` | 槽 25 的 Em9 同时承接前链和开启后链。保留 arrival 与 departure |
| `probes/7.json` | 槽 20–21 的 C9 → F9sus4。无三音目标保留 neutral |
| `probes/9.json` | 第 12 小节 [22440, 23040) 为全队齐停，Lead 不能穿过 |
| `probes/320.json` | 槽 16 在第 16 小节后半，和弦 F9 |

槽号从 0 开始，小节从 1 开始。`timing` 和 `releaseBeat` 按拍，`stops` 按 tick。原谱列见 `probes/schema.json`，每行先取 `common` 再追加该声部列。鼓的槽号为 −1。Bass 和鼓的 Units 每拍 60,000，缺省边界为 4,294,967,295。Bass flags 位 0/1 表示锁鼓/独立脉冲，鼓的位 0/1 表示过门/免二次摇摆。Comp flags 见 `afe_comp/gemini_comp.h` 的 `GA_NOTE_*`，`gateLimitTick=0` 表示固定门长。

计算 `writtenSha256` 时，每行数值以一个 ASCII 空格连接，PAD 表情点写作 `cc tick value`。保留重复行，按字符串字典序排序，用 LF 连接，末尾不加换行，再对 UTF-8 取 SHA-256。探针的 `written` 遵循该排序。实际演奏按时间和事件优先级执行。

## 原型仓复验

在源码根目录执行。快速预检需要 Python 3、Bun、支持 GNU C17 的 cc、Clang、Emscripten 的 emcc 和 em-config。本机工具链需预先配置。可用 `python3 scripts/prepare-afe-handoff.py` 直接运行，无需 npm 安装前端依赖。

```sh
# 仅比对基准、四轨音色、直拍原谱和 MIDI，使用随源码提供的 WASM
bun scripts/verify-afe-handoff.ts

# 从临时源码压缩包解出干净副本，再检查 KB、Comp、WASM 重编和上面的全部样本
npm run preflight

# 附加音色测试、156 编号的默认/PAD 打开/取消鼓花/关鼓四组审计及原生分块矩阵
# 目录名需未使用，成功后生成同名目录及相邻 ZIP
python3 scripts/prepare-afe-handoff.py --out output/afe-ready-new
```

### SEED v2 与演奏基准

按 `tests/fixtures/afe-seed-v2.json` 的原始顺序读取 111 个样本的编号、配器覆盖与四轨 Program。预检从打包源码重放，只读校验。下表列出 `versions.json` 中四份文件各自的 SHA-256 字段。

| 文件 | 摘要字段 |
|---|---|
| `afe-seed-v2.json` | `source_fixtures_sha256` |
| `afe-seed-v2-comp-v2.json` | `comp_v2_fixtures_sha256` |
| `afe-seed-v2-performance-v1.json` | `previous_fixtures_sha256` |
| `afe-seed-v2-comp-v3.json` | `fixtures_sha256` |

Comp v3 单独记录扩充铺底、独奏及尾奏选谱后的参考输出。它用 `previousSha256` 关联 performance-v1，后者再关联 Comp v2。两者的 `sourceSha256` 都锁定 SEED v2。相对 performance-v1 的差异按下列四个摘要分别计数，见 `checks/replay.json` 的 `changesSincePrevious`。逐项编号见 `reference/changes.json`，同一编号可能出现在多列。

本版 111 份编曲计划综合摘要均有变化，其中包含尾奏角色等元数据。94 份执行谱路由变化，79 份同时改变直拍事件与 SMF1，另 15 份均为重击结尾，路由变化但实奏 MIDI 保持一致。剩余 17 份的路由、直拍事件与 SMF1 均保持一致。

- `invariantsSha256` 沿用原摘要格式，覆盖编曲计划、Bass 和鼓的直拍原谱与 MIDI 轨、四轨音色和起始控制器、速度及曲终位置。计划单独排除 `bars[].comp.resolvedPattern`，此项由路由摘要锁定。
- `routingSha256` 锁定每小节执行谱号与每个和弦实际渲染的谱名。逐槽比较 TS 与 GNU C17 的小节号、基础谱、用途与执行谱。普通、过门和独奏的 `use` 依次为 0、1、2，基础谱和执行谱均须为正数。自洽谱在独奏时可保留。重击结尾的最后两小节依次为 `hold = 1` 和 `hold = 2`，分别落键和延留。这两小节的 `use = 3`，基础谱号和执行谱号均为 0。
- `writtenSha256` 与 `sha256` 分别校验全量直拍事件和完整 SMF1 文件。两个分块宽度下，原生直拍事件逐项与 TS 对照。TS 按两种宽度导出的 SMF1 逐字节对照，再与参考摘要核验。PAD 继续根据实奏的 Comp 避让。

预检失败时不更新预期值。给 `verify-afe-handoff.ts` 加 `--out 新目录` 可保留已验证的探针、MIDI 和差异清单。复核本版基准的生成过程时，可执行 `bun scripts/verify-afe-handoff.ts --candidate 新目录`。该模式将候选 JSON、探针和 MIDI 写入新目录，保留历史输入、跨端原谱和分块对照，输出 `candidate: true` 与 `matched: 0`。交接包只接受普通校验的 111 份匹配结果。音乐规则有意变化时，先逐项审查差异，再另立版本，保留历史文件。

### 可选的跨仓报告

本地预检不依赖固件路径。已有只读主机对照结果时，打包命令可追加 `--reports 报告目录`。目录内提供下列文件，来源为固件仓的 `tools/engine_usage_audit/gemini/`。以下命令由接收方在固件仓根目录复验，`WB` 指向解压后的源码绝对路径。

```sh
python3 "$WB/scripts/sync-afe-kb.py" --check "$PWD/components/auraflow_engine/core"
sh tools/engine_usage_audit/gemini/check_h44.sh > h44.json
sh tools/engine_usage_audit/gemini/run.sh --native "$WB" 128 > filters.json
sh tools/engine_usage_audit/gemini/run.sh --native --natural "$WB" 128 > natural.json
```

报告目录还需 `versions.json`，记录三项完整 Git 版本、`afas_sha256`、`workbench_bridge_sha256`、`host_c17_sha256` 和 `seedVersion`。版本与 AFAS 由报告提供方记录。打包时复算工作台引擎及主机参考头摘要，核查两组报告的版本、覆盖、分块、H44 绑定及差异。两组请求可重合，不按独立歌曲相加。原始报告保留在 `checks/`。

**后续在固件仓验收**　确认 Bass、PAD 的实现归属和四轨音色意图如何保活。真实 MG 加入后验证五轨、接管、存档、同键门控和 5 ms 走带。Host 的栈与工作区数据只用于回归。编译门禁、Flash、PSRAM、生成栈和 SAM5504 实听均以固件侧结果为准。
