# T1–T5 与 PAD 工程审计 · 2026-12-15

## 修复后复核

本轮在同一工作树上先复现，再修改本仓工作台、独立 Comp 和审计脚本。下方的**原始审计**保留当时的现象、数字和行号。附录脚本可继续用于核对当前版本。

**根因**　和弦槽决定何时换和弦，小节决定谁能起音，手势决定一组音共用哪个时刻。原实现让音型和装饰分支同时决定能否起音，且用局部相对拍位判断全小节约束。和声重算丢弃显式目标，乐句裁音会删除唯一携带基准的手指。两端按同样的规则计算，校验值仍能相等。

**修改**　[小节计划](ARRANGEMENT_PLAN.md#跨声部规则的优先级)先给出实际鼓行、过门接管点、独占点和可跟脉冲。每个 Bass 候选共用入口判断，冲突时保留换和弦时间，首音尝试延后八分音符，装饰音让位。钢琴类 `fill_in` 保留整小节，其他风格只允许第 4 拍起进入。和声显式约束跟随存活的解决目标。Comp 每次裁音后重新确定唯一组头，保留原直拍起点与偏移。

| 原审计口径 | 修复前 | 修复后 |
|---|---:|---:|
| 常规正文鼓手独占点被 Bass 同击 | 413 / 4,606 | 0 / 4,606 |
| Ballad 应跟底鼓已命中 | 9,378 / 9,378 | 9,378 / 9,378 |
| 乐队提前进 `fill_in`，钢琴整小节有 Bass | 1,909 / 2,216，322 / 432 | 0 / 2,216，0 / 432 |
| Pop 非停顿大过门第 4 拍起音 | 47 / 282 | 0 / 282 |
| 标注锁鼓却找不到底鼓 | 257 / 8,639 | 0 / 8,287 |
| 非 Jazz 四拍型 Bass 高于 MIDI 47 | 232 音 | 0 音 |
| H44 原谱必解决丢失，局部目标缺失 | 9 / 31，1 / 8 | 0 / 31，0 / 8 |
| M1 指向明确小调落点却标为大调 | 226 槽 | 0 槽 |
| 325,022 组 Comp 手势无头，双头 | 34,361，16,913 | 0，0 |

独立脉冲与已被过门接管的拍位不再计入底鼓锁定，故锁鼓分母变化。另跑 [Bass 审计](../scripts/audit-bass.ts)两档共 4,000 组配置，含过门的 6,603 个实际独占底鼓均无同击。D4 保留原始避音命中数，其中 564 次属于 Jazz Walking 允许的顺阶大二度。

D5 仍报告 1,138 对 Jazz Bass 与 Comp 相差 13 或 25 个半音、重叠超过 24 ticks 的音符。按和弦槽统计，首个 Bass 音涉及 0 对，槽末的 Walking 音涉及 609 对，其余 529 对的 Bass 为根音上方的大二度音级。仅查槽首无法发现这类重叠。本轮保留经过音及这些提示，避免把音符对数量直接解释为错音数量。

**架构边界**

- [契约 1](../src/engine/gnuC17Sections.ts)的预定声部在 C17 渲染前可读，实奏掩码单独复核。共享鼓谱、和声槽、节奏合同及分段记录冻结，输出的和弦音程可独立编辑。[契约 2](../afe_comp/AURAFLOW_COMP_INTEGRATION_SPEC.md#契约-2-的-bass-输入)区分窗口起点查询与整窗 Bass 统计。回调返回休止也会覆盖标量，已补独立 C 回归。
- Web 试键使用 ch0，SMF 继续保留该通道。中途定位用 CC64 状态和原始力度重建已松键延音，不能恢复已经经过的音色包络。[PAD 估算](../scripts/pad-midi-gain.ts)按两轨在 drive 小节共同发声的时间积分，使用实际 CC7、CC11、力度、踏板和速度。1,251 首含 PAD 的歌曲中 1,195 首有共同区间，8 个有样本子风格的均值为 −14.8 至 −12.6 dB。此为 MIDI 增益模型，不能当作 SAM5504 录音响度。
- 导出示例的固定缓冲路径在编译期排除扩容。主机 `-O2 -DHARMONY_NO_MAIN` 对象没有 malloc、calloc、realloc、free 引用。完整工作台头文件仍保留主机测试用动态容器、双精度和本地和弦表，不能直接链接进目标固件。MIDI 和流式直拍统一为 480 PPQN，96 PPQN 仅作旧时钟参考。未修改外仓与 KB 快照，目标构建、AFAS 运行时接入和真机测量仍留在移植阶段。

**本轮复跑**　150 项自动测试通过。6,000 组 TS 与 C17 配置对照覆盖分段的计划与实奏、逐槽和声、音符校验值和 CC64。4,000 组 TS 配置比较 2/4 小节直拍、SMF 0/1 及手势组头。原生整曲与分块每种块宽对照 15,740 组、10,198,808 个音符和鼓击、575,562 条 CC64。完整矩阵为普通优化编译，另跑消毒器与压力样本。

## 第二轮交接修复

- [PAD 表情](../src/engine/padExpression.ts)由同一声部组在落谱时确定。C17 的表情选择表与动态级别取自相同定义。整曲、两小节、四小节都保留直拍位置与数值。Comp 与 PAD 共用工作台时间投影，避免中间转为单精度造成的 1 tick 偏差。动态 CC11 按事件顺序纳入校验，控制器初始化留给宿主。旧版带 PAD 的校验值需要更新。
- [Bass 落点](../scripts/bass-landing.ts)按写谱意图和目标槽判断。默认 2,000 首里的 26,352 次导入中，25,640 次由 Bass 在目标槽同音高落地，704 次由钢琴左手接替（648 次同 MIDI，56 次同音级换八度）。剩余 8 次目标在 `drum_drop` 的停奏起点，两轨均休止，如 #165 的第 36 小节。先记录为无承接，保留停顿。此前 23 次疑似同音导入实际是应答。
- [试听](../src/engine/pianoAudio.ts)分别管理键盘 ch0 与伴奏已交给音频线程的事件。新试听替换旧试听，撤掉未提交部分。已提交部分静音到线程消费完成，避免旧定时器全局截停。50 ms 展望与音频块边界可能带来短暂的同通道切换等待。离线验证使用本仓音色库与 SpessaSynth，未做设备听测。
- 159 项测试通过。6,000 组配置比对 428,068 个 Bass 意图和 234,476 个动态表情点，另核对 SMF ch4 初始化与完整 CC11。按 Seed 1–2,000 分默认、简洁、强开 PAD，每组顺次对修复前后的 SMF 0 与 1 计算 SHA-256，全部相同。原生每种块宽 15,740 组对照另含 851,500 个表情点，容量失败回滚和重试通过。详情见[流式交付](ARRANGEMENT_PLAN.md#gnu-c17-如何交付定稿)。
- [3000 试听抽池审计](SEED_POOL_AUDIT.md)单独记录默认 Seed、真实页面状态和锁定条件的差异。此次未修改曲式、和声和抽样策略。

## 原始审计

**建议先收紧跨轨规则和两份交接契约，再冻结版本。** 现有三层流程可以保留。最明显的冲突出现在 Bass 写谱时。多个分支能单独决定起音，整小节的禁入、鼓手独占和让位约束没有覆盖所有分支。和声与 Comp 则存在两端结果一致、交给下游的字段仍有歧义的情况。

审计基于本地工作树，HEAD 为 `7ece3ec`。三批工作和其他改动共存于未提交文件中，以下结论针对当前结果。批次名只标明相关范围，无法把每一处缺陷归因到某次编辑。审计未改业务代码、测试、KB 快照、交付包或固件仓。

依据为 [AGENTS.md](../AGENTS.md)、[移植边界](AURAFLOW_MIGRATION_BOUNDARY.md)、[分层约定](ARRANGEMENT_PLAN.md#L48) 和 [鼓手独占规则](../AURAFLOW_LATEST_GROOVE_DRUM_UPDATE.md#L68)。默认统计来自 `resolveSeedToConfig(1..2000)`，复杂档，PAD 随种子。小节和原谱槽从 1 数，tick 使用 480 PPQN。表中“+”表示相对于小节起点。附录给出可直接复跑的检查。

## 审计结论与验收顺序

| 优先级 | 问题 | 复核结果 | 最小验收条件 |
|---|---|---|---|
| P1 | Bass 在鼓手独占点起音 | 413 / 4,606 个独占底鼓，影响 167 首 | 直拍与 SMF 同时无叠击，应跟底鼓仍命中 |
| P1 | 导入音覆盖进场或独奏留白 | 2,231 / 2,648 个 `fill_in` 小节在第 4 拍之前有 Bass，其中钢琴类 322 个 | 钢琴整小节静默，乐队按明确的允许窗口进场 |
| P1 | 契约 1 丢失和声事实 | 原谱 9 个必解决和 1 个目标缺失，另有 226 个 M1 小调落点的目标调式错误 | 原谱和最终上下文各自有独立断言 |
| P1 | 契约 2 的组头数量不唯一 | 乐句处理后 34,361 组无头，16,913 组双头 | 每组只有一个时间基准，裁音和倚音不能改变投影 |
| P2 | 大过门、简洁档与 Bass 使用不同拍位 | Pop 第 4 拍 47 / 282 个小节仍有 Bass，另有 257 次标注锁底鼓却缺实际底鼓 | 所有分轨读取同一小节生效的拍位 |
| P2 | 试听共享通道、音域和 PAD 验证口径 | 播放中试键改写伴奏控制器，音域例外未显式声明，响度数据缺少对应实测 | 试听隔离，音域按角色判定，分开报告 MIDI 指标和音频测量 |

P1 对应当前可复现的规则破坏或可能让下游错误解释的接口。P2 包含局部行为、边界歧义和验证缺口。固件限定项另列。未发现需要回退整个编曲架构的证据。

## 一、已进入 MIDI 的规则冲突

### 1. 鼓手独占只在部分节奏型中生效

[类型契约](../src/engine/types.ts#L157)禁止 Bass 在鼓手独占点同击。[鼓谱](../src/engine/afeDrums.ts#L66)已区分奇偶小节、可跟与独占。检查所有非过门的 `groove/drive` 小节，先取实际保留的底鼓，再比对同一直拍格点的 Bass 与 SMF 中距底鼓小于 24 ticks 的 Bass Note-On。两种判定逐个吻合。这里统计新起音，不把延续的长音计作叠击。

| 鼓谱 | 独占点 | 叠击 / 独占底鼓 | 最小复现 |
|---|---|---:|---|
| GK-07B，Ballad | 偶数小节 3& | 13 / 518 | `#53` 第 10 小节 D9 占 2.5 拍，B7 接 1.5 拍。tick 18480 同时出现 ch3 音高 35 和 ch9 音高 36 |
| GK-09A，Cinematic | 偶数小节第 4 拍 | 342 / 405 | `#29` 第 14 小节，Bass 导入音 38 于 26396 起音，底鼓在 26400 |
| GK-09B，Cinematic | 偶数小节第 3 拍 | 58 / 386 | `#23` 第 18 小节，Dbadd9 换 G9/B，Bass 35 和底鼓都在 33600 |
| 其余鼓谱 | 实际有独占底鼓的小节 | 0 / 3,297 | 同一批数据未发现 Comp 左手与独占底鼓在同一直拍点起音 |

独立 C17 检查也得到 GK-07B 的 13 次及 GK-09A/B 的 342 和 58 次。Ballad 的 13 次中，10 次同 tick，3 次相差 3 ticks。上一轮的 **9,378 / 9,378** 个应跟底鼓全部命中仍成立。[原审计 D2](../scripts/audit-bass.ts#L354)另列了 Ballad 的 13 次冲突，但只对 `kick_lock` 统计禁跟，漏掉了 Cinematic 的 400 次。

- T5 的 [Ballad 配置](../src/engine/corpus100.ts#L528)启用 `kick_lock`。[节奏型](../src/engine/bassPattern.ts#L99)先排除了独占点，随后用 `beat === startBeat || anchor >= 0` 恢复和弦首音。[写音入口](../src/engine/bassPadEngine.ts#L490)的 `lockKick` 只影响时间处理，不能拒绝该起音。
- Cinematic 走 `pedal_ballad`，[末拍经过音](../src/engine/bassPadEngine.ts#L739)和半小节换和弦都绕过了可跟掩码。[C17 节奏表](../src/engine/gnuC17Source.ts#L163)和[额外经过音](../src/engine/gnuC17Source.ts#L4154)保留了相同路径。

**验收建议**　所有 Bass 候选，包括和弦首音、转位、导入和弱拍装饰，都经过同一条直拍禁入判断。保留和声切换时刻和斜杠低音语义，冲突时省略装饰或让新 Bass 等到下一个合法位置。禁止用微小抖动避开统计窗口。应跟、禁跟、独立脉冲分别验收。

### 2. T1 的进场约束被桥段导入覆盖

[桥段末槽](../src/engine/harmonyEngine.ts#L3304)可以同时具有 `approach` 和 `fill_in`。[TS 写谱](../src/engine/bassPadEngine.ts#L523)先写一颗长音和一个导入音并返回，[C17](../src/engine/gnuC17Source.ts#L3878)直接令 `is_fill_in = !approach && ...`。两边都跳过了第 4 拍进场和 PianoSong 整小节静默分支。

| 检查 | 结果 |
|---|---:|
| [既有脚本](../scripts/audit-bass.ts#L303)检查小节开头 0.25 拍，SMF 复核 | 0 / 2,648 |
| 乐队类，第 4 拍之前有 Bass 直拍起音 | 1,909 / 2,216 |
| PianoSong 与 Cinematic，整小节有 Bass Note-On | 322 / 432 |
| 只看前一小节为 `tacet` 的进场，第 4 拍之前有 Bass | 992 / 1,155 |
| SMF 在小节内 +1392 ticks 之前起音，预留 48 ticks 排除第 4 拍微偏移 | 2,231 / 2,648 |

逐一追溯这 2,231 个小节的提前起音，所属和弦全部带有 `approach`。`#1` 第 24 小节 Bass 42 在 +960，第一颗军鼓在 +1440。`#7` 第 12 小节标记为 `solo`，整小节无鼓，Bass 38 在 +960 起音，仍于第 4 拍前结束。它通过了[第 4 拍留白检查](../tests/assertFill.ts#L18)，同时违反[整小节独奏意图](BASS_MUSICAL_AUDIT.md#L281)。

[回归测试](../src/engine/rhythmBlocks.test.ts#L73)对乐队 `approach` 放宽到小节内 1.9 拍，选取的钢琴种子未覆盖 `#7`。乐队的 1,909 次按“等待第 4 拍”这一严格口径计。若需要保留更早的导入，应由计划显式给出允许窗口，并区分持续根音和尾部拾音。钢琴整小节静默与乐队进场应优先于装饰。

### 3. T4 与 T5 混用了小节拍位、和弦拍位和基础鼓谱

**Pop 第 4 拍**　[TS](../src/engine/bassPadEngine.ts#L593) 和 [C17](../src/engine/gnuC17Source.ts#L3995) 用音型相对起点的 `stroke.beat === 3` 或 `s.step == 12` 判断让位。半小节换和弦后，实际第 4 拍变成新音型的第 2 拍。排除停顿和节奏组休止，282 个大过门中 47 个仍在第 4 拍起音，涉及 44 首，直拍和 SMF 一致。`#2` 第 20 小节 Gbmadd9 和 Db7 各两拍，嗵鼓在 +1440，Bass 37 在 +1443。+1678 的 4& 回接单独保留。应按小节内绝对步号判断，并覆盖 1&、2& 和真实换和弦首音。

**实际底鼓**　[大过门变体 2/4](../src/engine/corpus100.ts#L1033)可在 step 10 接管基础鼓谱，[鼓轨](../src/engine/corpus100.ts#L1202)在简洁档固定取第一行，并在[接管点截断](../src/engine/corpus100.ts#L1242)。[Bass](../src/engine/bassPattern.ts#L165)沿用原始奇偶行。复杂档过门内，剔除槽首和[有独立脉冲的 GK-01B](../AURAFLOW_GROOVE_DRUM_V2_HANDOVER.md#L205)，8,639 个标有 `lockKick` 的实际起音中有 257 个在 ±5 ticks 内没有底鼓，涉及 229 首。

- `#89` 第 28 小节 GK-00B 大过门变体 4，Bass 仍锁在 +1258，底鼓已移至 +1349。
- `#6` 改为简洁档，第 6 小节 Bass 在 +0、+1258，底鼓在 +0、+778。此例独立于上述复杂档统计。

这里能确认锁定标记与实际击点不符。风格允许的独立脉冲可以保留。建议全曲计划提供当前鼓行、接管点、禁入和允许独立脉冲的直拍位置，由鼓和 Bass 共用，避免 Bass 重新推断鼓谱或重复执行随机抽样。

## 二、下游接口与分层

### 4. 契约 1 的和声事实在重算时丢失

**原谱直出**　固定 C 为根、单模板、关闭 L2，对 39 套 H44 的 295 槽逐个比较。31 个显式 `mustResolve=true` 中 9 个变成 false，分布在 `jazz_rhythm_bridge_8` 的第 1、3、5 槽，`acg_piano_minor_relative_dorian_lift_4` 的第 4 槽，`acg_borrowed_cadence_8` 的第 5、8 槽，`acg_suspended_arrival_8` 的第 6 槽及 `acg_jpop_456_deceptive_8` 的第 2、6 槽。8 个显式 `appliedTarget` 中有 1 个完全缺少局部中心。此检查只统计缺失，未将其余 7 个目标推定为全部正确。

- [原谱 G9sus4 → Cmaj9/E](../src/engine/kb/afe_source/progressions.json#L2721)要求解决，最终槽未保留该标记。`pop_jpop_chromatic_walkdown_8` 第 3 槽 `ii/IV` 的目标是 IV，C 调对应 PC 5，最终局部中心为空。
- [蓝图入口](../src/engine/harmonyEngine.ts#L734)把目标信息编入标签，没有完整传递原谱的结构化标记。[最终重算](../src/engine/harmonyEngine.ts#L3073)依赖类别、音程和相邻根音，难以覆盖挂留属和弦、连续属链和阻碍终止。[C17 模板](../src/engine/gnuC17Source.ts#L930)存在同一缺口。[既有 H44 验证](../scripts/verify-h44.ts#L40)校对谱面，未比较最终契约。

**M1 的小调落点**　默认 2,000 首中，183 首共 226 个 M1 调内属和弦指向明确的小三和弦或小九和弦，且中心等于下一槽根音，但 `appliedTargetMinor=false`。`#14` 第 24 小节末 G7(b9) → 第 25 小节 Cm9，中心为 0，目标调式仍为大调。

[TS](../src/engine/harmonyEngine.ts#L3183) 与 [C17](../src/engine/gnuC17Source.ts#L3017)给这类落点补中心时沿用了默认调式。[下游](../src/engine/harmonyEngine.ts#L451)在有中心时读取目标调式，[音阶选择](../src/engine/kb/afeKb.ts#L512)可能据此分支。明确指定音阶时可能听不出差异。[现有测试](../src/engine/harmonyOverlay.test.ts#L61)对这类本调解决要求 `appliedLength=0`，应保留。

**验收建议**　原谱上下文不变时保留显式标记。拼接、替换或转调改变目标时，对受影响的链重新判定 T/S/D、必解决、局部中心、长度和目标调式。覆盖单模板、整曲接缝、大小调、移调与曲尾，直接对照冻结槽，避免仅互比 TS 与 C17。T3 的 6 套新增谱可达，以上问题不能据此归因于新增谱。

### 5. 契约 2 的组头在两个阶段失效

[公开 C 头文件](../afe_comp/gemini_comp.h#L233)规定只投影 `GA_NOTE_GROUP_HEAD`，[C 测试](../afe_comp/test_gemini_comp.c#L637)要求每组恰有一个组头。按同一和弦、同一直拍起点、同一非零 `groupId` 分组，检查 `score.phrased.notes` 的 325,022 组。273,748 组符合约定，16,913 组有两个头，34,361 组无头。此统计覆盖乐句处理后的工作台输出，不能把缺头数量全部归到原始 C 渲染器。

- **双头出现在原始 C 渲染。** 无外部 Bass 时，[补左手](../afe_comp/gemini_comp.c#L3181)已写入 HEAD，[右手分支](../afe_comp/gemini_comp.c#L3432)又从 `has_head=false` 开始。独立调用 `ga_comp_render_window`，GK 6、鼓行 1、静鼓、整小节 12000 units、谱号 1060、Cmaj7、48–72 窗、允许左手、`planned_pattern=1`，实际谱号 3060。组 1 的 MIDI/flags 为 `36/1, 48/1, 52/2, 59/2`。本地 `#2` 首击 47 和 54、Lo-Fi `#6` 首击 42 和 57 也各带两个头。[原测试矩阵](../afe_comp/test_gemini_comp.c#L668)提供了外部 Bass。
- **缺头可在乐句裁音后产生。** `#1` 首槽直拍 tick 360 的第 2 组，56 被[弱拍重复减音](../afe_comp/comp_phrase.h#L227)裁掉，[过滤后](../src/engine/compContinuity.ts#L132)只剩 61、70，分别偏移 +11、+22 ms，均为成员。
- **影响有边界。** 当前 [TS 宿主](../src/engine/afeComp.ts#L65)和 [C17 工作台](../src/engine/gnuC17Source.ts#L4506)按同组起点统一投影，未据此发现重复 swing。[交接示例](../afe_comp/AURAFLOW_COMP_INTEGRATION_SPEC.md#L325)仅在读到 HEAD 时更新缓存，缺头或负偏移倚音先出现时可能沿用上一组时间。

**验收建议**　保留原始直拍基准和手势偏移，裁音后仍能确定唯一基准。不可把首个保留音的 +11 ms 当成新零点。补测无 Bass、双手同击、负偏移倚音、弱拍减音和 2/4 小节分块边界，验证每组只做一次宿主时钟投影。

### 6. 计划、实奏与 Bass 查询的含义要在交接时分开

| 边界 | 当前证据 | 交接要求 |
|---|---|---|
| L1 的预定声部与 L3 的实际声部 | [TS](../src/engine/sectionPlan.ts#L29)分别提供 `plan.structure` 和 `song.sectionPlan`。`#7` 第 5–12 小节分别为 19、3，差值为鼓轨位。静默是允许的。[C17](../src/engine/gnuC17Sections.ts#L85)重建段落，并从渲染结果回读声部掩码 | 契约 1 的声部计划在宿主写 Bass、PAD 和鼓之前即可读取。实奏掩码单独用来审计，不能反过来驱动计划 |
| `bass_at` 与窗口信息 | [独立 C](../afe_comp/gemini_comp.c#L2991)在窗口起点查询一次后清空回调。[工作台](../src/engine/afeComp.ts#L138)扫描窗口内同槽 Bass 的首音、最高音和冲突键，交给[适配层](../afe_comp/workbench_comp.h#L77) | 窗口首拍休止、中途进 Bass 或 Walking 换音时，两种输入可能不同。需明确按起点、实际手势或整窗处理，并用同一组信息做 C 适配复核 |
| 冻结计划 | [计划](../src/engine/arrangementPlan.ts#L22)只浅冻结。`#75` 的两次计划共享可变 `kit.stepHits`，[成曲和弦](../src/engine/arrangementBlocks.ts#L20)与冻结槽共享 `intervals` | 对共享只读表在创建时一次冻结，输出到可编辑边界时复制必要数组。未发现 UI 已实际篡改计划 |

## 三、试听、控制器与审计口径

**播放中点琴键会改写 ch2。** [画布](../src/components/PianoStageCanvas.tsx#L117)经 [App](../src/App.tsx#L212)调用[手动试听](../src/engine/pianoAudio.ts#L178)，直接向伴奏通道发送 Program、CC7、CC11、CC64 等和试键的 Note-On/Off。模拟合成器调用复核了播放中仍执行这一分支。`#5` 在 tick 1440 时伴奏 59 仍按下，CC11 为 111，CC64 为 108。试键会把它们改成 127 和 24，可能提前抬踏板，同键松键也可能干扰伴奏。建议 Web 手动键使用隔离的用户通道，保持伴奏导出不写 ch0，或在播放时禁用试键。

[定位恢复](../src/engine/performanceTimeline.ts#L43)只重建仍按下的音。`#5` 的 63 在 tick 1190 已松键，踏板到 1862 才抬，定位到 1440 时不会重建该尾音。连续播放与中途定位的差异需要单独测试。常规试听和导出共用 MIDI 时间线，本次未发现为掩盖编排而新增私有 EQ 或侧链。

**音域例外未写进统一约定。** [声明](../src/engine/types.ts#L163)将 33–47 标为安全范围，[经过音分支](../src/engine/bassPadEngine.ts#L210)可放宽到 50，[C17](../src/engine/gnuC17Source.ts#L3298)也有对应分支。排除[明确允许走到 55 的 Jazz 四拍型](../src/engine/harmonyEngine.test.ts#L687)，其余风格仍有 137 首、232 颗 Bass 超过 47。`#1` 第 9 小节 Bass 49 和 Comp 51 相距约 1 tick。建议区分根音、经过音和 Walking 音域，再对照宿主下发的硬范围选音。直接夹到 47 会改变音级。

**避音统计与响度指标要限定含义。**

- `audit-bass.ts` 的 D4 在排除拾音和部分 Jazz 末拍后，H44 避音计数为 0。另一个 `bassAvoid` 指标仍有 564 次 Jazz 命中。[Walking 规则](../src/engine/bassPadEngine.ts#L562)允许特定大二度经过音，[统计](../scripts/audit-bass.ts#L566)需要按角色区分。不能把 564 次都判为 H44 错音。
- [混音脚本](../scripts/audit-full-musicality.ts#L444)以整首平均力度和固定 CC11 值估算相对增益，Comp 取 120，PAD 取 104。[汇总](../scripts/audit-full-musicality.ts#L471)时两轨还使用不同样本分母。`#5` 的 ch4 实际有 104 条 CC11，范围为 50–108。上一轮给出的 −9.2 至 −14.1 dB 缺少可复核的高潮段实测证据。建议先按同一高潮时间窗和两轨共同发声区间计算 MIDI 指标，SAM5504 的声学响度另以相同器配、增益和录音条件测量。

## 四、迁入固件前的阻塞项

当前在本仓独立调试，未发生向固件镜像写入语料或改动固件的行为。按[移植范围](AURAFLOW_MIGRATION_BOUNDARY.md#L9)，可迁移部分是 Arranger、Harmony 和 Comp。Bass 与 PAD 归属仍待裁定。以下要求针对将来的固件入口。

| 项目 | 工程判断 |
|---|---|
| 算法与宿主 | T4 变体和 T5 的 Bass 策略可在本地试听。AFE 保留 20 套鼓谱、唯一时钟、共享 CC64、SAM5504 器配及最终冻结。交接时只传递直拍、过门意图和释放意图。特别注意 [GK-07 交接表](../AURAFLOW_GROOVE_DRUM_V2_HANDOVER.md#L214)仍记录 `root_5_pulse`，工作台已经改为 `kick_lock`。这项差异需要明确归属 |
| 时钟 | [主时钟结构](../src/engine/gnuC17Source.ts#L319)为 96 PPQN，[分块事件](../src/engine/arrangement_stream.h#L8)和 SMF 为 480 PPQN。两种单位可以并存，但若将分块 tick 按主时钟解释，会差 5 倍。现有样本没有显示 SMF 被整体放慢。迁移入口需标明单位，仅由宿主投影一次并执行 5 ms 门控 |
| 知识库 | [导出器](../src/engine/gnuC17Source.ts#L406)把 38 项和弦音程静态展开，含 [28 项来自 CHTY](../src/engine/harmonyEngine.ts#L214) 的音程值。不能直接带入目标 `libafe.a`、`app0` 或 `afe.wasm`。CHTY、VOCB 必须由 AFAS 运行时接口读取，理论装配复用 H44 `assemble`。此处未发现完整 VOCB 被静态打包的证据 |
| T3 品质映射 | [同一首 R&B 模板](../src/engine/songForms.ts#L478)两处显示为 7alt，实际品质分别是 `dom7_sh5_sh9` 和 `h44_alt`，音程不同。Line Cliché 也依赖 `m_maj7` 和 `m6`。保留 38 项注册表和既有进行，后续映射须依据品质 ID 与音程核对，避免按显示名合并 |
| C17 资源 | [整套工作台头文件](../src/engine/gnuC17Source.ts#L176)含裸 `double` 和[可扩容容器](../src/engine/gnuC17Source.ts#L765)。主机以 `-O2 -DHARMONY_NO_MAIN` 编译，目标文件仍引用 `realloc`。固定缓冲流式实跑未见动态扩容。独立 Comp 对象没有引入堆分配。迁移时须拆开宿主示例与纯算法入口，排除动态路径、可变全局和 binary64，借用 960 KiB scratch，检验零新增 DRAM、32 KiB 栈及 OTA 余量 |
| 验证范围 | 本次未运行 ESP-IDF 构建、目标浮点扫描、链接映射或 SAM5504 板级测量。主机结果不能代替这些门禁 |

## 五、复跑结果与覆盖范围

| 命令或样本 | 结果及覆盖 |
|---|---|
| `npm run lint`、`git diff --check`、`bun test --timeout 45000` | 通过，15 个测试文件，126 项通过 |
| `python3 scripts/sync-afe-kb.py --check`、`bun scripts/verify-h44.ts` | 7 份快照校验通过，活跃 H44 为 39 / 67 套、295 槽。现有进行共 81 套，含 11 套精选、31 套 SONG_FORMS、39 套 H44。38 项和弦表、20 套鼓谱保留 |
| `bun scripts/verify-engine-audit.ts 2000`，再加 `--pad-on` | [TS 与原生 C](../scripts/verify-engine-audit.ts#L40)共 6,000 组配置，重复使用同一批 2,000 个种子。默认复杂档有 1,251 组配置开启 PAD，另有简洁档及强制开 PAD 的复杂档。比较[音符校验值](../src/engine/arrangementChecksum.ts#L13)、逐槽字段与 CC64，未覆盖全部 CC11。另检 TS 导出的 SMF 门控、同键重触、Bass 单音和 ch0 保留，均通过 |
| `bun scripts/audit-phrase-blocks.ts 2000` | 4,000 组 TS 简洁与复杂配置，2/4 小节直拍及 SMF 0/1 一致 |
| `bun scripts/audit-native-stream.ts 2000 --matrix` | [C17 整曲与 C17 分块](../tests/c17_stream.c#L273)逐事件比较，每种块宽 15,740 组、10,210,500 个音符与鼓击、575,562 个 CC64。此处没有直接比较 TS。主机流式工作区 39,440 B，分阶段栈峰值为 L1 9,008 B、流式 5,880 B |
| 同一流式脚本 `200 --sanitize` 和 `--stress` | ASan/UBSan 每种块宽 602 组，另跑普通压力样本每种块宽 4,578 组，均通过。未对整个矩阵开启消毒器 |
| 独立 `afe_comp/gemini_comp.c` 与 `test_gemini_comp.c` | 严格 C17 警告及 ASan/UBSan 通过。93 个谱型、235 条规则、估算表体积 16,190 B。这个数字只计表，不代表整个固件占用 |
| 已有工程包、Comp 包各两种格式 | 审计前工作树与包内对应文件内容一致，分别 132、10 个文件。未重新打包本报告 |

**建议修复顺序**　先用 `#23、#29、#53、#7、#1、#2` 固定跨轨反例，再补原谱对照与 `#14` 目标调式断言，随后用 `#1、#2、#6` 覆盖分组生命周期。各修复分别跑 TS、独立 C 和最终 SMF。最后复核工作台与未来 AFE 适配器的职责差异。现有一致性测试继续保留。

## 附录 · 复现主要计数

在仓库根目录运行下列命令。它从本文件读取紧随其后的 JavaScript 代码块，在内存生成直拍、实奏和 SMF 0，按指标输出命中次数及涉及的种子数。动态指标没有命中时省略该行。该检查不写出 MIDI 文件，不修改引擎。

```sh
bun -e "$(awk '/^```js$/{on=1;next} /^```$/{on=0} on' docs/ENGINE_RULE_AUDIT_2026-12-15.md)"
```

<details>
<summary>展开 2,000 个种子与 39 套原谱的检查代码</summary>

```js
import {resolveSeedToConfig} from './src/engine/seedFunnel'
import {createArrangementPlan,generateArrangementScore,performArrangement} from './src/engine/harmonyEngine'
import {H44_IDS,h44Score} from './src/engine/h44Catalog'
import {exportProgressionToMidiBytes} from './src/engine/midiExport'
import {midiTracks} from './tests/readMidi'
const stats = {firstQuarterBeat:0}, seeds = {firstQuarterBeat:new Set()}
let seed
function count(k) {
  stats[k] = (stats[k] ?? 0) + 1
  if (!seeds[k]) seeds[k]=new Set()
  seeds[k].add(seed)
}
for (seed=1; seed<=2000; ++seed) {
  const cfg=resolveSeedToConfig(seed), g=cfg.groove
  const plan=createArrangementPlan(cfg), score=generateArrangementScore(plan)
  const song=performArrangement(score)
  const [track]=midiTracks(exportProgressionToMidiBytes(song,0))
  const bass=track.messages.filter(m=>m.status===0x93 && m.value)
  const kicks=track.messages.filter(m=>m.status===0x99 && m.key===36 && m.value)
  const entries=new Map(plan.slots.map(s=>[s.harmony.id,s.timing.bassGridStart]))
  const onsets=new Map(song.bassNotes.map(n=>[n.id, Math.round(n.startBeat*480)]))
  if (g!=='jazz') for (const m of bass) if (m.key>47) count('nonWalkOver47')
  for (const h of score.drumScore.hits) {
    const b=plan.bars[h.bar-1]
    if (b.fill || h.isFill || h.piece!=='kick' || !['groove','drive'].includes(b.drum)) continue
    const solo=h.bar%2 ? plan.kit.drum_only_kick_mask_a : plan.kit.drum_only_kick_mask_b
    const t=(h.bar-1)*4+h.straightBeatInBar
    const d=song.drums.find(d=>d.id===h.id)
    const kt=Math.round(d.startBeat*480)
    if (!kicks.some(m=>m.tick===kt)) throw new Error(h.id)
    if (!(solo & (1<<(4*h.straightBeatInBar)))) {
      if (g==='pop_16th_ballad') {
        count('balladFollow')
        if (!bass.some(m=>Math.abs(m.tick-kt)<=5)) count('balladMissing')
      }
      continue
    }
    count('solo')
    count(plan.kit.code+'Total')
    const gridHit=score.bassScore.bassNotes.some(n=>n.startBeat===t)
    const midiHit=bass.some(m=>Math.abs(m.tick-kt)<24)
    if (gridHit!==midiHit) throw new Error('grid vs SMF #'+seed+' '+h.id)
    if (midiHit) {
      count('soloConflict')
      count(plan.kit.code+'Conflict')
    }
    if (song.notes.some(n=>n.hand==='LH' && n.gridTick===t*480)) count('soloLH')
  }
  for (const [i,b] of plan.bars.entries()) {
    const t=i*1920, band=!g.startsWith('pianosong')
    const grid=score.bassScore.bassNotes.filter(n=>Math.floor(n.startBeat/4)===i)
    if (b.drum==='fill_in') {
      count(band?'bandFill':'pianoFill')
      if (plan.bars[i-1]?.drum==='tacet') count('afterTacet')
      if (!band && bass.some(m=>m.tick>=t && m.tick<t+1920)) count('pianoNoteOn')
      if (grid.some(n=>n.startBeat%4<3)) {
        count(band?'bandEarly':'pianoEarly')
        if (plan.bars[i-1]?.drum==='tacet') count('earlyAfterTacet')
      }
      if (bass.some(m=>m.tick>=t && m.tick<t+120)) count('firstQuarterBeat')
      if (bass.some(m=>m.tick>=t && m.tick<t+1392)) count('before2.90')
    }
    if (!['groove','drive'].includes(b.drum)) continue
    if (g==='pop' && b.fill===2 && !b.stop && !b.rhythmRest) {
      count('bigPop')
      if (grid.some(n=>n.startBeat%4===3)) count('bigPopBeat4')
      if (bass.some(m=>Math.abs(m.tick-t-1440)<24)) count('bigPopBeat4Smf')
    }
    if (b.fill && plan.contract.bassFeel==='kick_lock' && plan.kit.id!==3) {
      for (const n of grid) {
        if (!n.lockKick || n.startBeat===entries.get(n.chordId)) continue
        const at=onsets.get(n.id)
        if (at===undefined || !bass.some(m=>m.tick===at && m.key===n.midi)) continue
        count('fillLock')
        if (!kicks.some(m=>Math.abs(m.tick-at)<=5)) count('fillLockWithoutKick')
      }
    }
  }
  const groups=new Map()
  for (const n of score.phrased.notes) if (n.groupId) {
    const key=[n.chordId,n.startBeat,n.groupId].join('/')
    groups.set(key,(groups.get(key)??0)+(n.compFlags&1))
  }
  for (const heads of groups.values()) count('heads'+heads)
  for (const [i,{harmony:c}] of plan.slots.entries()) {
    const next=plan.slots[i+1]?.harmony
    if (c.step2Module==='M1_tonicize' && c.category==='diatonic' && c.mustResolve &&
        next && c.localTonalCenterPc===next.rootPc && !c.appliedTargetMinor &&
        next.intervals.includes(3) && !next.intervals.includes(4)) count('minorMismatch')
  }
}
console.table(Object.keys(stats).map(k=>({metric:k,hits:stats[k],songs:seeds[k].size})))
let must=0,lost=0,targets=0,missing=0
for (const template of H44_IDS) {
  const plan=createArrangementPlan({...resolveSeedToConfig(1),template,keyRootPc:0,
    songAssembly:'single',harmonyLayer:'core',harmonyL2Mask:0})
  for (const [i,s] of h44Score(template).slots.entries()) {
    const c=plan.slots[i].harmony
    if (s.mustResolve) { ++must; if (!c.mustResolve) ++lost }
    if (s.appliedTarget) { ++targets; if (c.localTonalCenterPc===undefined) ++missing }
  }
}
console.log({must,lost,targets,missing})
```

</details>
