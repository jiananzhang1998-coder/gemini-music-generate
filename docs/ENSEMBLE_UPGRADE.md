# 合奏计划升级任务

基线为本仓 179cbad。入口沿用 createArrangementPlan → generateArrangementScore → performArrangement。TS 和 GNU C17 同步验收，固件仓不接线，不新增引擎模块、鼓模式、和弦或织体。

| 任务 | 实施范围 | 完成条件 |
|---|---|---|
| 01 统一合奏语义 | 曲式、和声、L1 | 和声保留桥和弦，L1 按相邻段落和用户开关裁定齐停、进场、收束。先定小节，再定和声槽。 |
| 02 冻结节奏关系 | L1、Drum、Bass | 结构底鼓、可跟脉冲和鼓手独占位置各有明确含义。真锁拍在直拍谱有底鼓，实奏同 tick。独立脉冲保留。 |
| 03 实现必奏窗口 | 共享 Comp、WASM、Bass、PAD | 第三拍只奏一组主手势，保留声部连接，限制释放与再进入。严守钢琴独奏、关闭乐器及手动锁谱。 |
| 04 统一时间 | L3、MIDI、循环宿主 | 谱面起止只投影一次。触键门长、真连音、提前松手和安全间隔各按其含义处理。循环时检查同通道同音高。 |
| 05 跨端与回归 | 现有单测、审计、分块写谱 | 对照 2/4 小节、手动/自动、简洁/复杂、PAD、跨端事件、固定工作区和独立直拍接口，记录主机结果。 |

## 决策约定

- 进场由演奏窗口决定。非钢琴风格的有效轻进场保留第四拍底鼓，启用的 Bass 只在覆盖该拍的槽进入。关闭过门或鼓时该进场静默。钢琴风格保留独奏空间。
- 齐停只约束桥和弦所在窗口。鼓和 Bass 在第三拍同 tick，Comp 使用同一直拍入口，可保留角色后置。直拍 2.75 是最迟释放上限。Bass、Comp 和 PAD 不得再次起音。鼓手仅在允许装饰时可从 4& 起接回。
- 从有鼓的小节进入静鼓或轻尾奏时收束。PianoSong 的静默进场不计入需要鼓手渐弱的边界。收束时抑制微加花、高潮附加打击与可选 Bass 导入。
- 跨声部判断随计划冻结。Comp 仍读取直拍 Bass，PAD 仍读取直拍 Bass 和 Comp。独立鼓花的每个击点不成为全队合奏指令。
- 保留普通段落的有意抢拍、切分和摇摆。过门概率、整体力度风格和重复密度另行试听，不用减少触发率掩盖冲突。

## 工程交付

2026-12-16 已完成 01–05 的本仓实现与主机复核。依赖顺序是 01 → 02 → 03 → 04 → 05。每个阶段都要核对下发数据和实际演奏，防止只改一条轨掩盖跨轨冲突。

| 任务 | 负责位置 | 交付检查 |
|---|---|---|
| 01 | [曲式](../src/engine/songAssembler.ts) · [编曲计划](../src/engine/arrangementPlan.ts) | 曲式给出段落走向，桥和弦的随机选择保持原顺序。L1 在选择鼓手过门前确定齐停。保留原谱乐句标记，实际过门读取 `bar.fill`。 |
| 02 | [小节节奏](../src/engine/corpus100.ts) · [鼓](../src/engine/drumPerformer.ts) · [Bass](../src/engine/bassPadEngine.ts) | 先扣除接管区，再加入必奏重音。Bass 只读可锁掩码、独立脉冲与独占位置。微加花让位给原谱，钢刷按两手两脚检查。 |
| 03 | [共享 Comp](../afe_comp/gemini_comp.c) · [工作台](../src/engine/afeComp.ts) · [PAD](../src/engine/padEngine.ts) | 复用原手型求解器，只有指定槽执行单次齐击。已重建 WASM。PAD 读取同一个释放上限。 |
| 04 | [统一时钟](../src/engine/harmonyEngine.ts) · [踏板](../src/engine/pianoCompPrimitives.ts) · [MIDI](../src/engine/midiExport.ts) | 普通反拍统一投影，真连音保留原细分。自由门长按组头移动。循环宿主独立处理同键与 CC64，单遍导出保留尾音。 |
| 05 | [原生实现](../src/engine/gnuC17Source.ts) · [全轨审计](../scripts/verify-engine-audit.ts) · [Bass 审计](../scripts/audit-bass.ts) | 按槽核对跨端计划。用真实击点核对写谱和 MIDI。原生直拍接口中鼓的 `WR_UNWARPED` 保留真连音，Comp 的 `gate_limit` 表示可移动门长的上限。 |

### 同一批默认种子的对照

使用 1–1,000 号默认配置，合计 39,542 小节。比较根音、低音、音程、拍位、时值、和声功能、解决义务和局部调性，1,000 首都保持一致。原谱位置与实奏时间分别检查。小节号从 1 开始，以下 tick 均从小节起点算起。

| 观察项 | 179cbad | 升级后 |
|---|---:|---:|
| 233 个简洁档非钢琴进场小节完全空鼓 | 142 | 0 |
| 333 个齐停中，桥和弦直拍谱晚于第三拍 | 143 | 0 |
| 333 个齐停中，钢琴实奏迟到至少半拍 | 113 | 0 |
| Bass 声称跟鼓但直拍谱缺同位底鼓 | 2,799 | 0 |
| 安静段前第四拍仍有力度至少 100 的鼓击 | 342 | 0 |
| 相邻过门的鼓件及落点完全一样 | 32 | 8 |

- 449 个非钢琴进场均在第四拍落下底鼓与 Bass。333 个齐停的底鼓和 Bass 同 tick，钢琴首音最迟比正拍晚 14 ticks。43,995 个锁拍标记均有实际底鼓且实奏同 tick。
- 1,481 个安静段边界中，1,456 处由有声鼓组渐弱，25 处原本就是 PianoSong 静默窗口。另有段内收束 472 处。407 处高潮进场的 Crash 均保留。
- 剩余 8 处同形过门均为 PianoSong Cinematic 同一配方。保留其第四拍钢琴空间。本轮未调整两拍大过门及 Jazz 微加花的选取概率，密度取舍留给分段对听。

### 按种子复核

| Seed / 小节 | 可核对结果 |
|---|---|
| 2 / 4 | 底鼓和 Bass 同在 1440。关闭鼓或过门后，进场小节两者同时休止。 |
| 99 / 8 | Eb7alt 直拍 1320 改为 960。实奏钢琴首音 1355 → 973，整组在 1307 收音，保留轻微后置。 |
| 40 / 10 | 第三拍保留 Ride 和边击，钢刷过门从 3& 接管。该拍的 Bass 独立演奏。 |
| 30 / 44 | 第四拍军鼓力度 114 → 82，退出沙锤与开镲。 |
| 403 / 28 | 3& 的军鼓从 1269 移到 1228，跟随 54% 摇摆及军鼓后置。 |
| 51 / 7、15 | 消除钢刷三手冲突。钢琴反拍按 Swing 后的时长发声，89 → 102 ticks，换和弦前留 56 ticks。 |
| 20 / 4 | Bossa 反拍跟随 62% 摇摆，上一拍的真三连音保持原细分。 |

### 回归入口

从仓根执行以下命令。脚本按各自的范围计数，默认抽样与强开 Bass 或 PAD 的专项统计分开记录。

```sh
npm run lint
npm run build
bun test --timeout 90000
python3 scripts/sync-afe-kb.py --check
bun scripts/audit-bass.ts 1000
bun scripts/audit-comp-continuity.ts 2000
bun scripts/audit-pad.ts 1500 --pad-on
bun scripts/audit-phrase-blocks.ts 1000 --pad-on
bun scripts/verify-engine-audit.ts 2000
bun scripts/verify-engine-audit.ts 2000 --pad-on
bun scripts/verify-engine-audit.ts 1000 --bpm=135
bun scripts/verify-engine-audit.ts 500 --bpm=52
bun scripts/verify-engine-audit.ts 500 --bpm=172
bun scripts/verify-engine-audit.ts 500 --fills-off
bun scripts/audit-native-stream.ts 2000 --matrix
bun scripts/audit-native-stream.ts 500 --sanitize
bun scripts/audit-native-stream.ts --stress --sanitize
```

- 单测 273 项通过。一次多批并发跑测中，测试进程读到 #5 的段落计划为空。独立调用原生程序两档各 100 次，每次都是相同的 72 行，专项与串行全套复跑通过。双档强开 Bass 逐项检查 101,470 个结构锚点、88,460 次锁拍和 1,168 个独立脉冲，节奏违约为零。
- TS 和 GNU C17 以两档各 2,000 首核对计划、实奏音符、踏板与表情，共 2,858,824 次 MIDI 起音。另跑强开 PAD 2,000 首、三个指定速度合计 4,000 首、关过门 1,000 首。所有批次均一致。原审计的 135 BPM 特例 #900 和 #4281 另按原鼓组复核通过。
- Web 时间线按真实 FF 51 积分，重建 CC64 持续状态。1,000 首整曲与 1,000 个单模板共核对 66,385 个通道与音高组合，跨轮同键最短间隔 5 ms。
- 本机 320 槽 L1 区从 94,720 增至 107,520 字节，增加 12,800 字节。流式工作区从 40,640 增至 40,648 字节，距 40 KiB 上限尚有 312 字节。详见[原生容量与栈](ARRANGEMENT_PLAN.md#容量与栈的测量)。调用方需用新头文件重新编译。新增缓存放在调用方工作区。

### 后续验收

- 本地对听时先比较进场、齐停与安静尾奏，再单独评估两拍鼓花和 Jazz 回答的密度。音符、时值和力度的统计不能代替听感判断。
- 当前交付范围是本仓原型。固件集成时仍要按[迁移边界](AURAFLOW_MIGRATION_BOUNDARY.md)核对 ABI、存储、定点运算、真实 5 ms 调度与 SAM5504 听感。主机历史双精度路径仍在。本轮没有改动目标仓或做真机测试。
