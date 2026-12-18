# 🔴 音乐规则修改前必读 · 音乐性升级指南

> **定版 v1 · 2026-12-17 · 本仓音乐规则的维护入口**
>
> **音色白名单和副歌起伏找 L1b，和声找 L2，乐手和织体找 L3，演奏听感找 L4。**
> 先用同一种子找到最早出现偏差的那一层。每条音乐规则只让一处做决定，后续各层读取它的结果。
> **禁止补丁叠补丁与规则嵌套**：发现缺陷先理顺该层数据结构与主流程、清理被取代的旧分支，再补行为级测试验真实演奏形态（不得只靠静态表或弱指标放行）。

> 🔴 **移植前必查**　[预检、样本与交接包](docs/AFE_PREFLIGHT.md) · [两道接线契约](docs/AURAFLOW_MIGRATION_BOUNDARY.md) · 本地运行 `npm run preflight`。

本页适用于工作台、WASM 和本仓导出的 GNU C17。硬件限制见 [AGENTS.md](AGENTS.md)，固件接入范围见 [移植边界](docs/AURAFLOW_MIGRATION_BOUNDARY.md)。本阶段只在本仓迭代。

**本轮实测**　[六组音频和 100 首 MIDI 对照](output/arrangement-v1/README.md) · [听 #77 副歌](output/arrangement-v1/ab/77.mp3) · [听 #65 钢琴织体](output/arrangement-v1/ab/65.mp3)。每段先旧后新，其他分支没有本地输出时可用下文命令复查当前计划。

## 先听出问题，再定位文件

| 听到的问题或想做的升级 | 先看什么 | 改动入口 |
|---|---|---|
| 速度、风格、复杂度、某类种子出现比例不合适 | 用户选项与种子解析结果 | **L1a** [seedFunnel.ts](src/engine/seedFunnel.ts) |
| 改某个 Groove 可用的乐器，替换默认电钢、Bass、鼓组或 PAD 音色 | [四轨音色白名单](src/engine/instrumentWhitelist.ts) 和架构图 L1b 的候选与下发结果 | **L1b** 维护候选与能力，L3 按已选乐器写谱，L4 执行 MIDI |
| B2 没推起来，A2 没收回来，前奏太满，结尾谁留下 | 原始段落、每小节四轨指令、过门和收尾意图 | **L1b** [songAssembler.ts](src/engine/songAssembler.ts) 确定结构和连接，[sectionArrangement.ts](src/engine/sectionArrangement.ts) 的 `bodyBarDirector`、`arrangeParts`、`resolveSectionPadPlan` 决定层次 |
| 和弦选择、转位低音、离调目标、借用、段尾解决不对 | 最终和声槽的根音、低音、音程、局部调域与解决义务 | **L2** [harmonyEngine.ts](src/engine/harmonyEngine.ts)、[和声规则](docs/HARMONY_V3_OVERLAY.md)、[seamPlanner.ts](src/engine/seamPlanner.ts) |
| 指令写了，乐手没收到，或各轨在过门处互相撞 | 同一小节的执行计划、和声槽、进入与收音窗口 | **L3a** [合奏选择](src/engine/bandDirector.ts) 与 **L3b** [执行计划](src/engine/arrangementPlan.ts) |
| 想新增钢琴切分、分解或滚奏，某个和弦弹漏了音 | 先对照织体的击点和手势，再查手型和声部连接 | **L3 Comp** [选谱](afe_comp/comp_plan.h)、[织体与配音](afe_comp/gemini_comp.c)、[衔接](src/engine/compContinuity.ts) |
| 鼓的律动松散，低音抢拍或漏跟 | 对照鼓行、底鼓网格、独踩、避让和低音入点 | **L3 Drum / Bass** [drumPerformer.ts](src/engine/drumPerformer.ts)、[bassPattern.ts](src/engine/bassPattern.ts)、[bassPadEngine.ts](src/engine/bassPadEngine.ts) |
| PAD 挡住钢琴，低音区浑浊 | 查已写的 Comp、Bass 和 PAD 的实际重叠 | **L3 PAD** [padEngine.ts](src/engine/padEngine.ts)。若要改变哪一段加入，回 L1b |
| 直拍乐谱正确，播放太硬、拖、闷或踏板糊 | 比较实奏起止 tick、力度、控制器和同键关音 | **L4** [performanceTimeline.ts](src/engine/performanceTimeline.ts)、[pianoCompPrimitives.ts](src/engine/pianoCompPrimitives.ts)、[midiExport.ts](src/engine/midiExport.ts) |
| 导出的 MIDI 正常，只有网页试听不对 | 对照同一组音符和控制器的播放实现 | [pianoAudio.ts](src/engine/pianoAudio.ts) 只修播放还原。真机器配归宿主，禁止用浏览器私有 DSP 掩盖编配问题 |

## 🔴 四轨音色白名单归 L1b

[音色目录和选择规则](src/engine/instrumentWhitelist.ts)由 L1b 统一维护。主流程在写和声前通过 `resolveL1Band` 选定鼓行、Groove 合同和四轨乐器。每轨的 `whitelist` 是自动候选列表，`program` 是本曲实际选择，PC 从 0 开始。架构图的 **L1b → 曲式编排器** 可以直接核对四行结果。

| 声部 | L1b 选择依据 | 下游使用 |
|---|---|---|
| Comp · Ch2 | `GROOVE_COMP_WHITELIST`，优先使用池内的 Groove 默认音色 | 按钢琴织体与 L2 和声配音 |
| Bass · Ch3 | `GROOVE_BASS_WHITELIST` 的首项和 `BASS_INSTRUMENT_CATALOG` | 使用音域、基础力度、音色类别和 CC74 参数 |
| Drum · Ch9 | `getDrumInstrumentWhitelist` 按鼓谱给出可选套件，Pop B 沿用既有选择 | 使用套件音色族和已有鼓谱 |
| PAD · Ch4 | `GROOVE_PAD_WHITELIST` 按 Groove 与大小调取池，用 Seed 选定音色 | 按单声部限制、发音时长、音域和声部数给 Comp 与 Bass 让位 |

- **优先级**　L1a 接收宿主显式指定的 Program 或逐轨 `instrumentWhitelist`。显式指定优先，可以超出自动候选池。非空的自定义列表覆盖对应默认池，空列表回退到原池。自定义 Comp、Bass、Drum 取首项，PAD 仍按 Seed 选择。
- **发声与选音色分开**　有 PC 不代表本段发声。PianoSong 可关闭独立 Bass，PAD 也可全曲退出。更换音色不会启动新的乐手性格或走法抽取。想改声部进退去 `arrangeParts`，想改织体去 L3。
- **跨端核对**　工作台的 `plan.instruments` 保存冻结结果。C17 使用同源默认表和逐轨 PC 覆盖，宿主自定义列表可传入已选 PC。板载 SAM5504 校准仍归宿主。修改后运行 `bun test src/engine/instrumentWhitelist.test.ts src/architecture/trace.test.ts`。

## 一张计划，四位乐手

```text
L1a  输入条件、显式开关、手动锁谱
 ↓
L1b  四轨白名单与音色、曲式、段落复现、每小节的乐队层次和条件指令
 ↓
L2   最终和声时间轴、指定低音、调域、解决与避音
 ↓
L3a  按 Groove、段落衔接和真实和声决定乐句合奏方式
 ↓
L3b  ArrangementPlan 冻结网格、执行谱、进出与收音窗口
     Drum 依据鼓谱和共享网格写击点
     Bass 依据同一底鼓网格、低音与进入窗口写音符
     Comp 依据钢琴织体、最终和声与已写 Bass 配音
     PAD  可选，读取 Comp 和 Bass 后铺底
 ↓
L4   投影一次摇摆、力度、门控、踏板及控制器 → MIDI / Web
```

乐手共享时间、和弦和让位规则。需要实际音高时，后写的轨读取先写的轨。鼓和 Bass 共读直拍底鼓网格，无需反推已加摇摆的鼓击。PAD 关闭或无安全音位时，鼓、Bass、Comp 和钢琴踏板都应保持原样。若选中渐强但此时 PAD 关闭或段落禁止铺底，执行谱记为自然延续，保留鼓的留白，不重抽过门。分块执行见 [arrangementBlocks.ts](src/engine/arrangementBlocks.ts)。

| 检查位置 | 能回答的问题 |
|---|---|
| `plan.instruments` | 每轨候选、最终音色和乐器能力。先查这里，再对照 SMF Program Change |
| `plan.songPalette.sections[].directives[]` | L1b 原来要求什么。整曲指令只读，`parts` 记录轻鼓、Bass 档、钢琴独奏和轻量手型、连接许可、PAD 层次 |
| `plan.bars[bar - 1]` | 实际执行什么。看 `cue / bassFill / drum / drumSparse / fill / kickGrid / bassRestMask / comp / pad`。原始过门请求可能因关鼓或关过门而不执行 |
| `plan.slots[i]` | 对应哪个和弦。看 `harmony / avoidMask / timing / bass / bassSparse / attackOnce / release / padCutTick`。小节可能有多个槽，提前入音仍归目标槽 |
| `score` | 检查直拍的 `drumScore.hits`、`bassScore.bassNotes`、`phrased.notes`、`padScore.notes` |
| `song` | 对照实奏与导出。预定出声看 `plan.structure`，实际出声看 `song.sectionPlan`。二者允许因避让不同 |

`createArrangementPlan` 包含 L1、L2 和 L3 入口。函数边界与音乐责任可以不同。单模板没有整曲的段落指令，保留独立试听与手动锁谱兼容路径。

### 在终端查一首歌

在仓库根目录运行下面的命令。把 `2` 换成待查的种子。输出小节号从 1 开始。先比较 B1 和 B2，再沿着可疑小节查和声槽和音符。

```sh
bun -e '
import { resolveSeedToConfig } from "./src/engine/seedFunnel"
import { createArrangementPlan } from "./src/engine/harmonyEngine"
const plan = createArrangementPlan(resolveSeedToConfig(2))
console.table(Object.entries(plan.instruments).map(([track, spec]) => ({ track, pool: spec.whitelist.join(", "), pc: spec.program })))
const sections = plan.songPalette.sections
const requests = sections.flatMap(s => s.directives)
console.table(plan.bars.map(b => ({
  bar: b.bar, section: sections[b.section].profile,
  cue: b.cue, bassFill: b.bassFill,
  requested: requests[b.bar - 1].drum, drum: b.drum, light: b.drumSparse,
  bass: requests[b.bar - 1].parts.bass, role: b.comp.role,
  pattern: b.comp.pattern, solo: b.comp.use === 2,
  passing: b.comp.allowPassing, pad: b.pad.tier
})))
'
```

`requested` 是原始鼓模式，`drum` 是执行计划中的鼓模式。Bass 列显示编配档位，具体某槽能否进入还要看 `slot.bass`。L1b 的 `directive.energy` 是编曲起伏，L2 的 `harmony.sectionEnergy` 可含连接和弦的局部增量。只想改配器时不要用局部增量重新决定全段进退。

### 调整钢琴织体时先看哪一处

**[L3 织体与双手分工](afe_comp/AURAFLOW_COMP_INTEGRATION_SPEC.md#l3-织体与双手分工)** 说明每个字段及其行为测试。查问题时先对照同一小节的 `bar.comp.pattern`、`use` 和 `resolvedPattern`，分别代表基础谱、用途和执行谱。

| 要调整的听感 | 修改位置 | 回放时检查 |
|---|---|---|
| 何时让钢琴独奏 | L1b 的 `parts.compSolo` 和 L3a 的 `soloComp` | 普通静鼓、独奏桥段和过门是否各自遵守指令 |
| 独奏时保留哪份谱 | L3 目录中的 `solo_policy` 与 `drums_off_id` | 自洽谱逐击保留，稀疏谱切到已登记的伴随谱 |
| 钟摆、分解、双音、左手拱形 | L3 的 `GA_EV`、`lh_mode` 与双手步位实现 | 比较有无 Bass 的首低音、组内声数、相邻音高和换和弦短窗 |
| 同一份谱在演奏时发干、重叠 | L4 的门控、踏板与微时间 | 同时核对直拍、实际 Note On/Off 和 CC64 |

修改后运行 `python3 scripts/check-comp-portability.py` 及下方门禁。先听 #5 第 13 小节的左手、#828 的无鼓前奏、#977 第 9–11 小节的钟摆和 #16 第 5–7 小节的电钢答句。

## 合奏与乐句选择

- **主题复现**。同一角色复用基础谱。先从配器、手型厚度和已有过门做变化。需要新节奏时先增加明确的织体词汇，再由 L1b 指定何时使用。
- **乐句**。按段内位置数四小节，十二小节蓝调在第 4、8 小节接句，第 12 小节收段。看 `cue` 区分自然延续、鼓与低音对话、钢琴独奏和其他动作。先核实真实音符，再看过门编号。独踩与跟鼓掩码在选择贝斯句型前生效。
- **简洁档**。L1b 按小节分配层次。B2、A3、紧凑曲式的 B，以及 A2、B1、十二小节 B 的后段允许展开。保留鼓的基本细分和织体击点。Jazz 在 A1 后允许完整低音。改简洁程度只改分配策略，乐手不再各自按全局开关减一次。
- **钢琴**。织体决定何时弹、怎么弹。和弦决定可以用哪些音，配音器在音域和 Bass 约束下选择具体琴键。保留谱内手势与换和弦续接。额外的短连接仅限获准的常规 Pop 和 Ballad 基础谱，范围见 `COMP_CONNECT_PATTERNS`。手动指定谱、窄音域、独奏和过门不加这类连接。持续时间长本身不构成补音许可。
- **静鼓与尾奏**。`tacet` 仅描述鼓。段落指令另行决定 Bass 退出和钢琴独奏。普通乐队前尾奏静鼓时保留原角色，C 段和 PianoSong 静鼓可用独奏谱。保留 `button` 两小节一次落键及延留。手动关鼓时正文和单模板启用独奏策略，前尾奏和手动锁谱保留原有分工。推进段尾经 L2 确认两拍加两拍后，L3a 才能安排第三拍齐停。
- **PAD**。音色获配、段落允许、实际能安全发声是三个条件。简洁档在原计划允许的 C、B2、A3 或紧凑 B 中最多单声部铺底。优先错开、提前收音或休止。保留已有单声部在相邻目标音之间的级进衔接。不得倒逼钢琴删音，也不自动写独立副旋律。

## 三个常见改法

**副歌没有抬起来**。用 Pop 种子 2 比较 B1、A2、B2。先看各段起始和后四小节的四轨指令。指令相同就调 L1b。指令不同却执行相同就查 L3 映射和锁谱。已有织体无法表达时再补 L3 能力。修改 `energy` 或鼓的进入方式会影响 `buildup`，只改配器时要对照原来的段间连接和和声槽。

**钢琴听起来少了和弦色彩**。以种子 153 第 8 小节的 A7(♭13) 为例。先确认 L2 已交付变音，再查 L3 是否在两拍换和弦时沿用了普通双音手型。保留原击点，在既有续接上恢复需要的和弦音。若只在手动锁谱下出现差异，同时对照 TS 和 C17 读取的密度来源。

**钢琴听起来发干**。先听同一小节的钢琴独轨和全队。谱面缺少长短对照就处理 L3 手势。直拍有长音但实奏过早关音就处理 L4 的释放和门控。确认没有越过换和弦、齐停或过门独占边界。不要仅凭音符数判定听感改善。

## 每次修改如何验证

1. 固定种子、调性、速度、Groove、鼓行和试听音色，留存改前 MIDI。写明预期变化的段落、轨道和应保持一致的内容。
2. 依次比较指令、最终和声槽、执行计划、直拍声部和实奏。改配器要保护和声与时钟，改 PAD 要对照关闭 PAD 的另外三轨，改演奏要保护直拍谱。用同音源、同增益做同段 A/B，再听段落衔接和整曲。
3. 段落规则由 [gnuC17Sections.ts](src/engine/gnuC17Sections.ts) 编成只读表。涉及执行规则时同步检查 [gnuC17Source.ts](src/engine/gnuC17Source.ts)。改动 Comp C 源后先运行 `python3 scripts/build-comp-wasm.py`。不要手改生成的 WASM 或 KB 快照。
4. 在仓库根目录运行以下检查。156 表示连续种子 1–156，覆盖原审计种子。它与 100 首听感复核分开统计。

```sh
bun test src/engine/bandDirector.test.ts src/engine/ensembleContract.test.ts src/engine/sectionArrangement.test.ts
bun scripts/verify-engine-audit.ts 156
bun scripts/verify-engine-audit.ts 156 --pad-on
bun scripts/verify-engine-audit.ts 156 --fills-off
bun scripts/verify-engine-audit.ts 156 --drums-off
bun scripts/audit-native-stream.ts 156 --matrix
bun test --max-concurrency 1
npm run lint
npm run build
```

**发布边界**。保持纯 MIDI、480 PPQN、5 ms 走带，同通道同键先关后开，换和弦前抬踏板。Comp 守住 MIDI 72 上限，保留 ch0 给键盘。固件复用 AFE 的时钟、鼓谱、旋律和器配，Bass 与 PAD 的最终归属待对接。本地一致性检查不能代替真机资源测量或试听。

更多细节见 [编曲计划](docs/ARRANGEMENT_PLAN.md)、[架构图来源](src/architecture/baseline.ts) 与 [合奏回归用例](src/engine/ensembleContract.test.ts)。
