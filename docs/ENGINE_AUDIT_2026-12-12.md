# 编曲引擎工程审计 · 2026-12-12

审计对象为本地工作树，基线提交 `7ece3ec`，包含审计开始前已有的未提交文件。只核查规则、接线、最终事件和移植边界，保留现有架构。未逐条评价织体谱面，未接入目标固件，未做真机听测。

## 结论与处理顺序

现有分层可以保留。优先把用户选择、乐谱语义和实际事件对齐，再调生成分布。两套实现即便给出同一串音符，也可能同时违反上一层的规则。

| 优先级 | 核查问题 | 结果 | 最小验收条件 |
|---|---|---|---|
| 高 | 锁定的条件是否进入成曲 | 189 组固定起点的单模板锁定中，97 组返回了别的模板 | 所有保留条件在最终调色盘中成立，无解时明确报出 |
| 高 | 单线贝斯换音时前音是否已收 | 复杂档 159/2,000 首有异音叠响，共 518 对，已写入 SMF | 以最终起音时间验收单线，双音须有明确意图 |
| 高 | 和声功能能否准确交给下游 | 原谱局部二五、前奏属和弦、换段前的离调链均有反例 | 按最终整条进行断言功能、目标、长度和调式 |
| 音乐性优先 | 小调 B 段能否保留风格内差异 | 五个风格中有四个只剩一套可选骨架 | 展示按风格、大小调、角色划分的实际可达集合，确认集中程度是否符合创作意图 |
| 中 | 过门、局部音阶和试听规则是否传到出口 | 影视钢琴第四拍留白未落实，经过音选音与 H44 有差异，Web 未播放尾奏减速 | 分轨检查目标时间窗，比较同一和弦上下文及同一段播放时间 |

## 一、种子与编排

### 1. 锁定搜索和生成使用不同的选谱规则

[搜索判断](../src/engine/seedFunnel.ts#L352)用随机数乘以池长取下标。[种子解析](../src/engine/seedFunnel.ts#L216)、[实际拼曲](../src/engine/songAssembler.ts#L264)和 [C17 搜索](../src/engine/gnuC17Source.ts#L4854)使用评分后的调色盘。B 的候选取决于 A，C 又取决于 A 和 B。即使三次抽数相同，选中的谱也会不同。

从种子 `#1` 按[面板的锁定逻辑](../src/components/ControlDeck.tsx#L310)固定 Pop、大调、A 段 `pop_4_modern_anthem`，搜索起点为 `338400`。返回 `#399548`，释放条件为空，实际 A 段为 `canon`。[面板选择值](../src/components/ControlDeck.tsx#L997)读锁定记录，[实际生成](../src/App.tsx#L294)按新种子重新解析，二者可长期不符。

| 固定风格、大小调、单个角色模板，搜索统一从 1 开始 | A | B | C | 合计 |
|---|---:|---:|---:|---:|
| 候选组合 | 59 | 78 | 52 | 189 |
| 返回模板与指定值不同 | 18 | 47 | 32 | 97 |
| 自动评分下无可行路径 | 5 | 24 | 3 | 32 |

三行分别统计候选数、单次搜索结果和算法可达性，后两行有重叠。B 搜索失败中有 3 次返回了无独立 B 的 `cycle_arc`。这组定向用例不代表用户操作出错概率。另查种子 1–10,000，将每首已选中的角色逐个交回搜索判断，跳过无独立 B 的曲式，8,748 首至少有一个自身模板被拒绝。直接解析与实际拼曲的 A/B/C 在 2,000 首中全部吻合，问题集中在反向查种子。

还有一条独立的失败路径。[搜索耗尽后](../src/engine/seedFunnel.ts#L447)会返回起始种子，同时保留未兑现的锁。直接调用接口固定 Pop 和 `outroMode=none`，起点 `338400`，会得到 Jazz 和 `half_strip`。[权重表](../src/engine/sectionArrangement.ts#L94)没有覆盖第七项 `none`。[主面板已过滤这个选项](../src/components/ControlDeck.tsx#L451)，此例仅用于验证接口的无解处理。

**建议** 保留现有廉价条件预筛，涉及模板时调用现有评分函数。返回前复核保留条件和段落是否存在。锁定无解时保留上一个有效结果，并指出无法满足的条件。若产品要允许任意指定原谱，应清楚区分手动指定和只靠种子可复现的选择。

### 2. 小调 B 段的评分把多套候选压缩到一套

[角色池](../src/engine/songAssembler.ts#L243)只收 4 或 8 小节模板。[候选评分](../src/engine/songAssembler.ts#L52)先排除低于最高分 28 分以上的候选，再做加权抽样。[B 段评分](../src/engine/songAssembler.ts#L127)叠加首根音对比、前四小节根音重合、收束及长度奖励。多项偏好叠加后，一些风格的 B 段失去了随机选择空间。

| 小调风格 | B 池数量 | 实际可达数 | 种子 1–10,000 中有独立 B 的选用次数 |
|---|---:|---:|---|
| Pop | 6 | 1 | `acg_piano_minor_harmonic_cadence_4` × 658 |
| PianoSong | 7 | 1 | 同一套 × 790 |
| Jazz | 3 | 1 | `jazz_autumn_leaves_8` × 460 |
| Lo-Fi | 7 | 1 | `lofi_minor_aeolian_ebb_8` × 317 |
| R&B | 7 | 2 | `acg_piano_minor_harmonic_cadence_4` × 518，`lofi_minor_aeolian_ebb_8` × 520 |

Pop 与钢琴曲的 1,448 首小调样本共用 `iv–♭VI–V–i` 四小节骨架。后续着色、段落连接、配器仍会改变听感。若反复生成时觉得副歌总往同一个方向走，优先检查这里。增加相似模板未必能让它们进入抽样。

全部 75 套中，自动整曲 A/B/C 合计可达 66 套。两套 12 小节蓝调按曲式规则排除。另有七套 8 小节谱在当前评分中没有自动入口，分别为 `minor_blues_sad`、`lofi_8_midnight_tape`、`piano_8_cinematic_horizon`、`rnb_maj_common_tone_8`、`acg_piano_minor_aeolian_theme_8`、`lofi_minor_emo_8`、`lofi_dorian_soft_8`。单谱调用仍可使用。

可达性按风格、大小调、有无独立 B 分组，对每个已选前缀枚举下一次评分抽样。每池最多 13 项，单项整数权重最多 34，总权重最多 442。用 1,024 个等距区间中点覆盖所有正权重区间，按已选模板去重后继续下一角色。独立抽样给出可达上界，再以 10,000 个真实种子交叉检查，实际也覆盖 66 套。

**建议** 先确认四种风格的小调 B 段是否有意固定。若希望更多变化，优先审查评分窗口和重复惩罚。保留现有角色过滤，回归时同时看段内对比和跨歌曲多样性。

## 二、最终和声能否描述自己

[契约 1](AURAFLOW_MIGRATION_BOUNDARY.md#L55)要求下游拿到最终和声功能、解决义务、局部中心与链长。以下计数按 2,000 首计算，两个复杂度的和声相同，没有重复累加。

### 3. 原谱二五和前奏局部属功能丢失

| 复现 | 最终事实 | 输出问题 |
|---|---|---|
| `#485` 第 22–23 小节，降 A 大调 | `Gm7(♭5) → C7 → Fm7`，原谱明确是 `ii/vi → V/vi → vi` | 前两格均标 D、长度均为 2，目标先 C 后 F。按[现有规则](HARMONY_COLORING_ENGINE_V2_DESIGN.md#L36)，首格应为 S，二者指向 F，C7 应标长度 3、目标小调 |
| `#41` 第 2–3 小节，降 A 大调 | `A♭9 → D♭maj9`，前奏用属九引入 IV | 首格标 T，无局部目标，`mustResolve=false`，与脚本的 V/IV 意图冲突 |

[H44 导入](../src/engine/h44Catalog.ts#L135)合并了 `secondary_ii_v` 和 `secondary_dominant`，[原谱目标](../src/engine/harmonyEngine.ts#L762)只进说明文字。[最终分类](../src/engine/harmonyEngine.ts#L3501)据类别与五度根音关系承认副属，[链长升级](../src/engine/harmonyEngine.ts#L3604)又排除了已被误分为副属的 ii。种子 `#485` 和 `#1274` 共有 7 个 ii 被赋予副属链长，包含 4 个半减七和 3 个小七。

[前奏脚本](../src/engine/sectionArrangement.ts#L300)按[首和弦移调](../src/engine/harmonyEngine.ts#L2734)，[构造时](../src/engine/harmonyEngine.ts#L2596)没有桥接标志就归顺阶。37 首前奏末格向非主音五度解决却标 T，其中 V9 有 20 首，V7(♭9) 有 17 首。

**建议** 保留原谱已有的局部目标和角色。最终按 `ii–V–目标` 整组验证，检查和弦性质及目标调式，不能只验证根音距离。前奏的局部属同样纳入。

### 4. 换段修复改写了前一小节，却保留旧来源和未完成的离调说明

[设计文档](HARMONY_COLORING_ENGINE_V2_DESIGN.md#L159)限定 Step 3 只改末小节。[3A](../src/engine/harmonyEngine.ts#L2475)和 [3E](../src/engine/harmonyEngine.ts#L2938)会向前柔化、合并或重定向。72 个明确写有连接器柔化原因的槽位位于段末小节之前，仍标 Step 1。另有 14 首的 M1 二五中，V 被柔化，前面的 ii 仍保留原离调说明。

`#109` 第 35–37 小节为 `B♭m7 → E♭9sus4 → E13 → E♭m7(♭5)`。前两格仍写 `ii/V → V/V`，已无相应局部目标。下一格是新加的 `subV7`。只按 `harmonyStep===3` 统计会漏掉这次对前一小节的改写。

还有 162 个 Jazz/Bossa 的 `subV7` 指向半减七，例如 `#26` 第 16–17 小节的 `A♭13 → Gm7(♭5)`。[选连接器](../src/engine/harmonyEngine.ts#L2315)排除属七目标，[最终判定](../src/engine/harmonyEngine.ts#L3484)又排除减类目标，于是标为副属、D，却没有局部目标和解决义务。半音滑入半减七可以成立，需明确这是色彩连接还是要求解决的替代属。

**建议** 若坚持只写末小节，连接器遇到已有二五时优先保全原链。若允许回改，显式记录修复来源并整组撤销失效目标。生成与标注共用目标资格判断。

### 5. 经过音的可用音阶与 H44 的判定有分歧

[Comp 连线](../src/engine/compContinuity.ts#L92)使用 [Bass 的推导音阶](../src/engine/bassPadEngine.ts#L117)。[H44 包装层](../src/engine/harmonyEngine.ts#L468)只接收部分上下文，未将局部目标调式、应用二级身份等传入[已有参数](../src/engine/kb/afeKb.ts#L577)。

复杂档 7,949 个标为 `passing` 的音中，有 124 个跨出本仓 H44 返回的 `chordScaleMask`，涉及 97 首，命中显式 `avoid` 的为 0。`#2` 第 19 小节 `D♭7 → G♭m(add9)` 的 MIDI 63 在连线掩码 `0xd6a` 内，在 H44 掩码 `0xb66` 外。此处说明两个判断口径不同，不能据此将 124 个音全部判错。

**建议** 用最终调域和局部目标调用同一套 KB 判定，另行标明允许的半音经过例外。

## 三、声部与节拍

### 6. 同键防重叠通过了，单线贝斯仍可同时发两个音

将生成结果导出为 SMF Type 0 后重新解析。按通道 3 维护正在发声的键，检查每次 Note On 时仍未发出 Note Off 的其他音高。

| 复杂档 | 涉及歌曲 | 异音重叠对数 |
|---|---:|---:|
| Pop 直八 | 58 | 161 |
| Jazz Swing | 101 | 357 |
| 合计 | 159 | 518 |
| 其中相距 1–2 个半音 | 86 | 196 |

简洁档同组种子未检出。全部 518 对的重叠均超过 60 ticks。这里按单线根音与经过音的功能评估，未将有意的双音演奏列为通用禁令。

* **Pop** 在[低能量段抽掉弱八分音](../src/engine/bassPadEngine.ts#L511)后保留最后的趋近音，同时把[正拍门长延至 0.88 拍](../src/engine/bassPadEngine.ts#L600)。`#2` 第 23 小节、94 BPM，MIDI 38 的门为 `[43681, 44103)`，MIDI 40 的门为 `[43920, 44130)`。低音区大二度同时持续 183 ticks，约 243 ms。
* **Jazz** 在[半小节换和弦延后半拍](../src/engine/harmonyEngine.ts#L3444)时，[仅首个贝斯音随之延后](../src/engine/bassPadEngine.ts#L431)。下一音仍在原网格，首音沿用[0.9 拍门长](../src/engine/bassPattern.ts#L21)。`#79` 第 35 小节、112 BPM，MIDI 43 与 37 重叠 257 ticks，约 287 ms。

[最终门控](../src/engine/harmonyEngine.ts#L3788)使用 [按音高分组的收音函数](../src/engine/midiNotes.ts#L39)，无法处理相邻异音。**建议** 在 Bass 输出、Comp 读取实际低音之前，依据微时间调整后的下一起音限制前音结束时间。保留 5 ms 走带余量，同步验证 C17 和最终 SMF。通用钢琴门控仍需允许和弦复音。

### 7. 影视钢琴的第四拍留白只部分落实

[`pianosong_cinematic` 合同](../src/engine/corpus100.ts#L830)声明 `clear_beat4` 和 `rest_beat4`。[钢琴踏板](../src/engine/pianoCompPrimitives.ts#L435)会提前松开，[Comp 渲染](../src/engine/afeComp.ts#L104)按过门选谱，[Bass](../src/engine/bassPadEngine.ts#L618)仍可持续或进入趋近音。抬起踏板无法阻止下一次按键。

复杂档覆盖 232 首影视钢琴。以返回的 `fillBars` 为准，在第 b 小节的绝对拍区间 `[4b−1, 4b)` 检查音符，排除归属于下一小节的抢拍。1,021 个过门小节全部有钢琴新起音，1,018 个有贝斯门延入或新起，567 个有贝斯新起音。`#4` 第 16 小节可复现钢琴连续起音和贝斯延留。此统计包含常规与大过门，区别于另行抽取的全乐队停顿。

**建议** 先统一“留白”的含义。若要求第四拍安静，应同时验收新起音、跨拍门长及踏板。若只要求踏板清理或让鼓花突出，应准确标明作用范围。

## 四、试听与出口

### 8. 试听、导出和定位存在可复现的差异

| 场景 | 证据 | 建议 |
|---|---|---|
| 尾奏减速 | [SMF](../src/engine/midiExport.ts#L122)在最后 6 拍写入四个减速点，2,000 首中 857 首触发。[Web 事件编译](../src/engine/pianoAudio.ts#L263)只消费 CC 和弯音，[调度](../src/engine/pianoAudio.ts#L644)仍按恒定 BPM。`#1` 导出从 76 降至 60 BPM，Web 保持 76 | 若循环需定速，明确区分循环与整曲试听。整曲播放和定位应使用同一时间映射 |
| 跳转到持续音中间 | [暂停续播和跳转](../src/App.tsx#L195)均会[清音后重新调度](../src/engine/pianoAudio.ts#L580)。恢复了 CC64，但没有补发已开始的长音，CC11、CC74 等也按初值重置。`#1` 第 33 小节起的四个音持续到第 135.879 拍，直接从第 34 小节起点即绝对拍 132 播放，直到循环前都无新音 | 按目标拍恢复仍在门内的音和最近控制器值。用从头播放到目标拍的状态作对照 |
| 钢琴曲 Bass 开关 | [风格切换](../src/App.tsx#L61)设为 `auto`，原声钢琴曲的[自动策略](../src/engine/bassPadEngine.ts#L273)实际关闭，面板却将[所有非 off 值](../src/components/ControlDeck.tsx#L1213)高亮为开启。`#5` 标准种子配置 `on` 有 60 音，`auto` 为 0 | 明示自动状态与当前实际开关。复现试听时同时记录选项与种子 |
| 器配事件范围 | [导出](../src/engine/midiExport.ts#L283)及 [Web](../src/engine/pianoAudio.ts#L451)发 CC10、CC73 和弯音，197 首有表现性弯音。[导出](../src/engine/midiExport.ts#L319)还无条件写四组标为全局 EQ 的 NRPN，Web 没有相同设置 | 这些事件超出 [AGENTS.md §4.1](../AGENTS.md#L59)列出的集合。应明确实验试听与宿主器配边界。未据此推断芯片是否响应 |

对跳转问题用模拟时钟和合成器记录了 Web 调度器的调用。从 128 拍启动，前三秒收到四个 Note On。从 132 拍启动，同一时间窗收到零个。这里验证的是调度事件，未测扬声器输出。

### 9. 交付与固件准入要单独核查

| 边界 | 现况与风险 |
|---|---|
| 本地 GNU C17 整曲导出 | [数据结构](../src/engine/gnuC17Source.ts#L310)含 `double`，[非固定容量路径](../src/engine/gnuC17Source.ts#L788)有 `realloc/free`，[示例 main](../src/engine/gnuC17Source.ts#L4947)使用动态数组。[导出和弦表](../src/engine/gnuC17Source.ts#L462)包含来自 CHTY 的音程。固件移植须按[本仓边界](../AGENTS.md#L94)使用宿主工作区及运行期 KB 读取，不能直接将整份头文件编入目标。这里单独评估整曲导出，未把这些问题归给独立 Comp 内核 |
| 时钟与伴奏契约 | [主时钟说明](../src/engine/corpus100.ts#L842)及 [GNU C17](../src/engine/gnuC17Source.ts#L193)为 96 PPQN，[事件门控](../src/engine/midiNotes.ts#L32)和输出 SMF 为 480 PPQN。共存本身可行，本次未发现五倍错速。移植时应明确每个 tick 字段的单位。当前 [Web 桥](../src/engine/afeComp.ts#L92)按和弦窗口汇总 Bass，[工作台出口](../afe_comp/workbench_comp.h#L85)输出音高、手别、力度和时刻。这里未完整验证 [分时 bass_at](../afe_comp/gemini_comp.h#L307) 与[军鼓前释放意图](../afe_comp/gemini_comp.h#L238)在固件宿主中的消费 |
| 源码包可独立试听性 | [打包脚本](../scripts/package-source.py#L15)排除 `public/gm128`。检查当前 `auraflow_project_src.zip`，包含 WASM 和 TS，缺少 [Web 固定请求](../src/engine/pianoAudio.ts#L24)的 SF2 和 Worklet 文件。若需要下载后独立试听，交付说明需列出资源获取和校验办法 |

## 五、验证范围与复查入口

* `bun test --timeout 30000` 通过 64/64，`npm run lint`、`python3 scripts/sync-afe-kb.py --check` 和 `git diff --check` 通过。独立 Comp 经 `cc -std=c17 -O2 -Wall -Wextra -Werror` 编译并通过自测。Vite 临时目录构建成功，有大分块提示。
* 以 `resolveSeedToConfig(1…2000)` 为基准，各跑 `complex` 和 `simple`。两档分别为 90,685 个和弦槽。原生 GNU C17 与 TS 的[编曲校验和](../src/engine/arrangementChecksum.ts#L12)、CC64 序列及逐槽 13 项字段一致。字段含段索引、主调域、T/S/D、解决义务、局部中心、链长、目标调式、来源、移调量、阶段、音阶掩码、鼓指令和和弦音程掩码。
* 解析 4,000 份 SMF Type 0，共 2,657,669 次起音。未发现通道 0 被占用、同通道同键重叠、悬挂音或孤立 Note Off。按起始 BPM 折算，未发现短于 5 ms 的门长或同键重触间隔。未做 UART 实时调度、音源释放包络、整机资源与固件准入测试。
* [既有对照测试](../src/engine/harmonyEngine.test.ts#L1725)适合捕获两端实现漂移。新增验收宜直接断言用户约束、完整和声链、独奏声部及留白时间窗。两端校验和相同无法证明这些规则成立，也不代表完整 MIDI 字节、Web 回放或硬件听感一致。

在仓库根目录可用以下只读命令复查模板锁定、和声标注及小调 B 段分布。

```sh
bun -e '
import { inspectSeedFunnel, nextFunnelSeedStart, findSeedWithRelaxation, resolveSeedToConfig } from "./src/engine/seedFunnel";
import { generateProgression } from "./src/engine/harmonyEngine";
const inv = { style: "pop", songMinor: false, templateA: "pop_4_modern_anthem" };
const result = findSeedWithRelaxation(inv, nextFunnelSeedStart(1), Object.keys(inv));
const song = n => generateProgression(resolveSeedToConfig(n));
console.log(result, song(result.seed).songPalette.templateA);
for (const [seed, start, end] of [[485,22,23],[41,2,3],[109,35,37],[26,16,17]]) {
  console.log(seed, song(seed).chords.filter(c => start <= c.bar && c.bar <= end)
    .map(c => [c.bar, c.symbol, c.roman, c.tsdFunction, c.mustResolve,
      c.localTonalCenterPc, c.appliedLength, c.appliedTargetMinor, c.mutationReason]));
}
const counts = {};
for (let seed = 1; seed <= 10000; seed++) {
  const p = inspectSeedFunnel(seed);
  if (!p.songMinor || p.songForm === "cycle_arc") continue;
  const byStyle = counts[p.style] ??= {};
  byStyle[p.templateB] = (byStyle[p.templateB] ?? 0) + 1;
}
console.log(counts);
'
```
