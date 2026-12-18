# 全轨道器配、织体、Groove Contract 与五大风格音乐性大审计报告（2026-12-18）

> **审计前提与硬件基线**：ESP32-S3 + SAM5504 (DREAM GM128) 纯 MIDI 架构（无私有音频 DSP），480 PPQN，Core 1 **5 ms 离散走带**，CH-MAP v3（`COMP=ch2, BASS=ch3, PAD=ch4, DRUM=ch9`），`ch0` 保留给用户 3×5 压感键盘主旋律，Comp 硬上限 `<= C5 (MIDI 72)`。严格遵守 [AGENTS.md](../AGENTS.md) 与 [MUSIC_RULES.md](../MUSIC_RULES.md) 的「底层流程归一、单一所有者、禁止补丁叠补丁、纯 C17 可移植」原则。
>
> **审计架构**：本次由 **8 路专职 Subagent 并行协作**完成——1 名**编曲法与乐理资料员**（结合在线文献与 Berklee / 爵士 / 流行 / 硬件伴奏仪教材提供实时同行核验）+ **7 路只读量化审计员**（Groove Contract / Drum / Bass / Comp / PAD&音色&L4混音 / Harmony L2 / 宏观曲式与 5 风格适配度），累计实测 **> 5,000 首成曲 / 真实 SMF1 字节流与 C17 渲染窗口**。

---

## 零、前置完成项：`JZ-03 (1035)` 兼容重构与全门禁验收

### 0.1 重构方案（从「封印的 16 分平直 Bossa 块」→「62% 八分摇摆 2-Feel 分解导音与内声对话」）
- **原问题**：旧 `JZ-03 (1035)` 在 `2250u / 14250u`（Beat `1a`）硬写 16 分平直抢拍，与 GK-03 实际时钟（62% 八分摇摆 2-Feel 钢刷三重奏）冲突，被迫用 `GA_SPEC_STRAIGHT_ONLY` 排除出自动抽池；且 10 个击点全部为相同门长 `1260u` 的 3 音 `FULL_BLOCK`，奇偶小节完全复制。
- **底层重构内容**：
  - [gemini_comp.c](../afe_comp/gemini_comp.c)：将 `k_ev_1035` 重写为 **Bill Evans / Wynton Kelly 风格 2-Feel 摇摆分解导音与内声对话**——全部 10 击严格落于 8 分摇摆网格（奇 `{0, 1500, 4500, 7500, 10500}`、偶 `{13500, 16500, 18000, 19500, 22500}`），0 撞 Beat 2/4 避让拍，偶小节第 12 步（`21000u`）明确留白（`19500+1350=20850u`）；融合 `2v 导音双音 → 1v 顶音绽放 → 3v 跨 Beat 3 全和弦 → 2v 低双音答句 → 1v 导音过渡`（奇）与 `休止让 Beat 1 给 2-Feel 低音 → 2v 1& → 3v 2& 锁 GK-03B 独踩 → 1v 轻拇指内声 → 2v 高双音 → 1v 过渡`（偶）。
  - 元数据与归档：清除 `GA_SPEC_STRAIGHT_ONLY`（释放进自动抽池），设定 `GA_TEXTURE_HYBRID`、`GA_LH_SHELL_GUIDE`、`GA_DUAL_STEP_REST`、`fill_companion_id = 2031`、`density = 2`（补齐 GK-03 副歌/推进档此前仅 `AFE-03D` 单谱的空白）、`weight_x10 = 260`；保留 [gemini_comp.h](../afe_comp/gemini_comp.h) 中 `exclude_straight_bossa` 字段维持 C ABI 兼容。
  - 同步更新：[styleRoller.ts](../src/engine/styleRoller.ts) 标签（`摇摆分解导音对话`）、[AURAFLOW_COMP_INTEGRATION_SPEC.md](../afe_comp/AURAFLOW_COMP_INTEGRATION_SPEC.md)、[test_gemini_comp.c](../afe_comp/test_gemini_comp.c)、[auditRegression.test.ts](../src/engine/auditRegression.test.ts)，并重编 WASM（[afeComp.wasm.b64](../src/engine/afeComp.wasm.b64)）。

### 0.2 验证与独立审计复核
- **全门禁通过**：`check-comp-portability.py` 19/19 原生 C17 检查（含 4,464 真实窗口、最大栈帧 640 B、0 `double`/堆分配/可变静态）；`build-comp-wasm.py --check` 一致；4 组 `verify-engine-audit.ts 156`（默认 / `--pad-on` / `--fills-off` / `--drums-off`，1,248 首 TS vs C17）；`audit-native-stream.ts 156 --matrix`（10,448 takes / 573.7 万音符）；**380/380** 单元测试、`tsc --noEmit` 与 `vite build` 全绿。
- **实奏抽查（1,000 种子 + Comp 审计员 500 种子复核）**：默认抽池由 80 升至 **81 谱（53/53 常规谱 100% 可达，0 死谱）**；`JZ-03` 在 `jazz_bossa` `lift`（B 段）命中率 **46.9%**，真实色彩音命中率 **86.0%**、变化音命中率 **86.0%**（显著优于 `PT-03C` 的 28.8% / 71.7%），单和弦力度跨度 `11.4`。
- **Comp 审计员指出的 4 个后续精修点**：① 奇小节 `0u` 双音顶音若恰好为 3/7 导音，与 `1500u TOP_VOICE_ONLY HIGH` 会同键复敲；② 奇小节后两拍短窗 `[6000..12000)` 偶丢 9 音；③ `simple` 档偶小节 `16500u` 被削成 2 音后全小节困在两音内；④ `k_ev_1035[4],[9]` 上 `GA_GEST_LIGHT_REPLY` 为死标志，且可评估将 `JZ-03` 设为 `GA_SOLO_SELF_SUFFICIENT` 保留独奏灵动感。

---

## 一、全局审计总览：扎实底盘 vs P0 级高危病灶总榜

### 1.1 已经很扎实的底层工程与听感底盘（继续保持！）
- **纯 MIDI 硬件安全底线 100% 达标**：200–500 种子实测 **0 同通道同键重叠**、**0 音符超出 `MIDI 72`（Comp）/`71`（PAD）**、**0 事件侵入 `ch0`**、同键关音到再起音最小间距 **`6.0 ms`（`>= 5ms` 走带步长）**、`CC64` 100% 严守 SAM5504 三档值 `{24, 64, 108}` 且换和弦前抬踏板最小提前 **`60.4 ms`**、四轨叠加含延音复音峰值仅 **`8..13`**（SAM5504 64 复音余量极大）。
- **声部基础卫生优异**：Bass 对 `drum_only_kick_mask` 避让 **100.0%**、斜线低音首拍合拍 **3,793/3,793 (100.0%)**；PAD 对已写 Bass **0 同度/0 小二度/0 `b9`/0 `<10st` 碰撞**；Comp RH 平均声部连接移动仅 **`1.18–1.74` 半音**，重心稳落在 **`59.9–61.2`（B3–C#4）**；电钢（PC 4/5）最高力度 `<= 91`，**0 次**触发 GM 刺耳金属敲钟层；PianoSong `piano_turnaround` 第 4 拍清鼓达成 **111/111 (100%)**。

### 1.2 跨审计员交叉印证的 TOP 16 P0 级音乐性病灶总榜

| 编号 | 归属层 / 轨道 | 核心病灶（量化实测证据） | 根因定位 | 交叉印证 |
|---|---|---|---|---|
| **P0-1** | **Groove / Bass** | **Jazz 4-Feel Walking Bass 在 45.7%–47.2% 拆小节中丢失 Beat 3**（如 `#197979`、`#110868` Bar 14：`0.0 → 1.0 → [第3拍空白!] → 2.67 → 3.0`），且 `bridgeBar` 掏空 Beat 4 | [arrangementPlan.ts:132](../src/engine/arrangementPlan.ts#L129-L132) `Math.max(gridStart, scoreStart)` 把 Comp 的 `delayHalfBar` 误传给 Walking Bass；[bassPadEngine.ts:535-545](../src/engine/bassPadEngine.ts#L535-L545) | Groove + Bass + 资料员 |
| **P0-2** | **Drum / L4 Mix** | **全库最柔的 3 套半速律动拿到全库最爆的军鼓（vel 105–110）**：新海诚 `GK-09A` 军鼓 **106.8–110 (-7.0 dB)** 配 `CC91=38` 大混响（且实际是 Standard Kit PC 0！）；Slow-Jam `GK-05A` **105.5**；Chillhop `GK-01A` **105.4** | [afeDrums.ts:127](../src/engine/afeDrums.ts#L127) `step === 4 ? 98 : 104` 令全部 `step=8` 半速军鼓命中最高 104 且漏判 `gk=9`；[corpus100.ts:119](../src/engine/corpus100.ts#L115-L120) | Drum + PAD/L4 + 资料员 |
| **P0-3** | **PAD / PianoSong** | **PianoSong 默认 100%（21/21）把独奏大提琴（PC 42）锁死在 `G2..G3 (43..55)`**，与钢琴左手同度重叠 **53.5%**（如 `#5` 全曲困在 `Ab2..D3` 6 半音内），精心编写的次中音对位求解器 100% 沦为死代码 | [padEngine.ts:569-570, 720-726](../src/engine/padEngine.ts#L569-L570) 仅凭 `!bassActive` 误判“全队无低音”，忽略了钢琴左手已承担低音 | PAD/L4 + 资料员 |
| **P0-4** | **PAD / L4** | **PAD `CC11` 每和弦仅写 3 个离散点**，导致 15.2%（1,207 次）音中单步跳变 `>=15`（最大 `Δ39..42`，对应 **`+4.9 dB` / `-8.2 dB`** 断崖阶梯，如 `#1`、`#5`） | [padExpression.ts:24-31, 55-70](../src/engine/padExpression.ts#L24-L31) 缺少 40–60ms 步距平滑斜坡插值 | PAD/L4 + 资料员 |
| **P0-5** | **PAD / L4 / ch0** | **PAD 四重衰减跌至 `-25..-32 dB` 听不清，但天花板（`69..71`）却高插进 `F4..C5` 堵死 ch0 主旋律区**（副歌 `65..72` 占空比：Pop **74.4%**、Boom Bap **72.4%**、Cinematic **69.6%**） | [instrumentWhitelist.ts:348-559](../src/engine/instrumentWhitelist.ts#L348-L559) 四层叠加衰减 + 13/15 PAD 天花板设为 `69..71` | PAD/L4 + 资料员 |
| **P0-6** | **Comp / L4** | **慢板 Comp 滞后飙至 `+58.6ms`（`rnb_halftime #736503`）/ `+46.0ms`（`cinematic #69094`）越过脱拍红线，且同小节 `BOTH` vs `RH_ONLY` 口袋瞬移 `+20~32ms`** | [afeComp.ts:95, 112-124](../src/engine/afeComp.ts#L95-L124) 组头晋升未归零 `rollOffsetMs` + `rhLayback + jitter` 未联合限幅 + `BOTH` 组清零 `rhLayback` | Groove + 资料员 |
| **P0-7** | **Drum** | **`GK-07A`（Pop 16th Ballad）高潮变“23 击/小节连续 16 分 Ride 金属噪墙”**（+101 次违和 `oh-choke`），主歌 `stripped` 仍高达 **18.2 击/小节** | [drumPerformer.ts:930-934, 902-914](../src/engine/drumPerformer.ts#L902-L934) 1:1 粗暴替换 `0xFFFF` 闭镲为 Ride 且未降密 | Drum + 资料员 |
| **P0-8** | **Drum / Timbre** | **GM128 鼓组 Program 严重错配 + Jazz 动力学/过门全面穿帮**：`GK-01A` Nujabes 错配 **TR-808 (PC 25)**（29% 过门打 808 Clave）；`GK-06B` Pop 边击错配 **Electro (PC 24) / Power (PC 16)**；Jazz 羽化底鼓与坂本龙一 Brush 底鼓过重（**68–90.4**，NRPN Level 全锁 127）；Brush Swirl 被 `CC72=46` 斩碎且误当重拍；`GK-02A` Bebop 六连音敲边击；`GK-02B` 闭镲套 Rock Moeller 倒推 1/3 拍 | [afeDrums.ts:14-37, 58-61, 121](../src/engine/afeDrums.ts#L14-L61)、[drumPerformer.ts:147-152, 759-764](../src/engine/drumPerformer.ts#L147-L152)、[midiExport.ts:295, 299](../src/engine/midiExport.ts#L295-L299) | Drum + PAD/L4 + 资料员 |
| **P0-9** | **Comp / Voicing** | **双音/宽十度谱在 4 拍完整窗大面积丢弃 9/13/变音色彩**：`PT-03C` 色彩命中仅 **28.8%**、`PT-00C` **29.4%**、`PT-08DO` **31.2%**（占 PianoSong 25.4%!）、`PT-08B` **35.9%**；且 `m(maj7)/7` 线型低音 **145/145 错杀右手根音**（`Fm(maj7)/E` 变 `Ab+/E`）；`G13` Drop-2 丢 13 音退化为 `G9` | [gemini_comp.c:2587-2632, 2955](../afe_comp/gemini_comp.c#L2587-L2632) `ga_reduce_grip(2)` 恒占 3/7；[gemini_comp.c:2293](../afe_comp/gemini_comp.c#L2293) `b9` 一刀切；[gemini_comp.c:1915](../afe_comp/gemini_comp.c#L1915) 9/11/13 同分 | Comp + 资料员 |
| **P0-10** | **Comp / L4 Pedal** | **整和弦踏板一票否决（缺分段半踏板）**，导致获准半踏板的丝绒 `rnb_halftime`（`PT-05A` 踏板率 **3%**、`PT-05B` **9%**）与 `pianosong_cinematic`（`PT-09C` 宽十度 **13%**、`PS-02` **15%**）沦为干琴；且 **Pop `2&` 招牌切分推音被误判弱拍**削成 2 音并 `-8` 力度（致 64.2% Pop 柱式塌成双音） | [pianoCompPrimitives.ts:79-85](../src/engine/pianoCompPrimitives.ts#L79-L85) 遇 `COMP_RELEASE` 或 `>=192t` 空隙整槽禁踏；[comp_phrase.h:190-192](../afe_comp/comp_phrase.h#L190-L192) `(on+45)%960>90` 误杀 `2&` | Comp + 资料员 |
| **P0-11** | **Bass** | **`regHi = 47 (B2)` 硬顶致全库 85%–92% 八度律动、`1-5-8` 与 `octave_drop` 失效**（`PP-1` 13.6%、`PP-3` 7.5%、`PB-1` 12.1%、`PS-1` 10.6%、`PC-1` 8.7%、`octave_drop` 15.1%）；**`jazz_bossa` `JB-1` 仍有 53.6% 退化纯 `1-5`**，且 Simple 档 `bass_spotlight` 反超 Complex **2.89×**（191 vs 66） | [bassPadEngine.ts:825](../src/engine/bassPadEngine.ts#L825) 仅 A1/Bb1/B1 允许 `+12`；[bassPadEngine.ts:625](../src/engine/bassPadEngine.ts#L625) + [bandDirector.ts:160-162](../src/engine/bandDirector.ts#L160-L162) `drumSparse` 误入 `!kind` 66.7% 兜底 | Bass + 资料员 |
| **P0-12** | **Groove / Bass** | **`4&` Comp 抢拍在 Pop / R&B / Lo-Fi 制造 75%–100% 的半拍低频真空洞并抹杀全部导音（0.0%）**；`boombap` 在 8 分摇摆网格错用 `0.25b` 抢拍被压成 106ms 踉跄；**2 拍大过门 Comp 撞窗率高达 77.8%（42/54）** | [bassPadEngine.ts:403-405](../src/engine/bassPadEngine.ts#L403-L405) + [corpus100.ts:314, 434, 494](../src/engine/corpus100.ts#L314)；`GA_DRUM_FILL` 不感知 `cutStep=8/10` | Groove + Bass + 资料员 |
| **P0-13** | **Harmony L2** | **M2.3 移调桥段出入口门控漏洞致 70.6%（12/17）Jazz 移调桥段失格**（`V13→V13` 连撞 3 小节、`bVII7(b9)→I`、`III7alt→i` 硬撞），R&B 终段 `C→B2` 9 次卡死在 `I9sus4 → I`；**那不勒斯 `bIImaj7(#11)` 58/58（100%）原位跳三全音低音**；**皮卡第 `Imaj9` 13/13 误插主歌第 5 小节** | [borrowPlanner.ts:253-296, 395, 559-594](../src/engine/borrowPlanner.ts#L253-L296) 入口漏检同根属、出口用 `common>=2` 放行 `7alt`、那不勒斯未用第一转位 `bII6` 且漏检 `gapOut===6` | Harmony + 资料员 |
| **P0-14** | **Harmony L2 / Lead 契约 1** | **面向未来 AFE Lead 主旋律的契约 1 音阶地雷**：**264 处**小调 `V7sus4` 被指派 `Phrygian Dominant`（剔出小调五声核心 `b7`）；**208 处**小调尾奏 `im9` 硬编码 `Dorian`；**11 处**小调 `in_dom_hold` 第 1 小节硬编码 `V9sus4 + Mixolydian`（带还原大三/大六）随后撞 `V7(b9)` | [afeKb.ts:437-453](../src/engine/kb/afeKb.ts#L437-L453)、[sectionArrangement.ts:138-140, 327](../src/engine/sectionArrangement.ts#L138-L140)、[harmonyEngine.ts:2908, 2984, 3002, 3033](../src/engine/harmonyEngine.ts#L2908) | Harmony |
| **P0-15** | **Macro L1b / L3a** | **段落起伏倒挂与合奏呼吸瘫痪**：R&B `simple+progressive` 仅 **44%** 满足 `A2 < B1`；关 PAD 后 `dramatic` 档 `B2 ≈ B1`（PianoSong `dC=+0.07, dD=-0.07`），Pop/R&B 甚至出现 `A2 >= B2`（因 `1071/1041` B 谱比 A 谱更疏）；**`stop_time_break` 仅 0.5%**、**69.7%** 句尾锁死 `steady_pocket`；**70.4%** 尾奏末小节仍跑满 7.1–9.4 音且 `button` 渐慢 28/28 打空 | [sectionArrangement.ts:162, 234-297, 404-421](../src/engine/sectionArrangement.ts#L162)、[bandDirector.ts:26-27, 154, 167-171](../src/engine/bandDirector.ts#L26-L27)、[midiExport.ts:75-117](../src/engine/midiExport.ts#L75-L117) | Macro + PAD/L4 + 资料员 |
| **P0-16** | **L1a / 5 风格体系** | **5 风格 × 10 子律动声学坍缩为 3 个聚团**：`lofi_halftime ↔ rnb_halftime` 声学距离 **`d = 0.86`**（比所有同风格子律动都近！）、`boombap ↔ rnb` **`d = 0.91`** 且模板池重叠 **64%**、`pop ↔ pianosong` 重叠 **62%**，且 Pop/PianoSong 九和弦通胀至 **58%**（纯三和弦 0%）；`songAssembler.ts:290` 跨风格 RNG 串味致同种子 `dynamicArc` 50/50 相同 | [seedFunnel.ts:40-53](../src/engine/seedFunnel.ts#L40-L53)、[templateTags.ts:21-143](../src/engine/templateTags.ts#L21-L143)、[songAssembler.ts:290](../src/engine/songAssembler.ts#L290)、[instrumentWhitelist.ts:47-69](../src/engine/instrumentWhitelist.ts#L47-L69) | Macro + Harmony + 资料员 |

---

## 二、战略核心回答：「我们的 5 大风格 × 10 子律动是否合适？」

### 2.1 明确结论
**5 大风格大框架（Lo-Fi / Jazz / R&B / Pop / PianoSong）方向正确，非常适合便携即兴硬件伴奏仪；但当前 10 套子律动在“速度象限 × 节奏网格 × 音色与和声厚度”三个维度上发生了明显聚团坍缩，不宜原样冻结。**

### 2.2 四大结构性实测证据
1. **跨风格撞车比同风格还近**：
   - `lofi_halftime ↔ rnb_halftime`：`d = 0.86`（全表最近！同为 67–73 BPM、第 3 拍半速军鼓、电钢+长低音+暖 Pad）；
   - `boombap ↔ rnb`：`d = 0.91`（同 PC 4 Rhodes + PC 33 Finger Bass + 84–87 BPM，且共用 **64% = 28/44** 和声模板，R&B 57.2% 抽到他风格主标模板）；
   - `pop_16th_ballad ↔ pianosong_cinematic`：`d = 1.32`（同 PC 0 Grand + PC 33 Finger Bass + 慢弦乐 + 71–78 BPM，Pop 与 PianoSong 共用 **62% = 33/53** 和声模板，且两者都被染成了 **58%** 九和弦、**0%** 纯三和弦）。
2. **速度象限严重左偏，缺少轻快高能与拉丁直拍**：
   - 10 套子律动中有 **6 套挤在 60–88 BPM 慢中速带**，面向用户拿着 3×5 键盘即兴的日常高频场景，缺少 **108–124 BPM 明快律动（Upbeat Pop / City-Pop / Funky R&B）** 与 **直拍拉丁 Clave（真 Bossa Nova）**。
3. **`jazz_bossa` 名实分裂**：
   - 枚举与 UI 标签长期带 `Bossa`，实际时钟与鼓谱是 62% 八分摇摆的 Bill Evans / Ahmad Jamal 2-Feel Brush Trio（同时 `blue_bossa` 在 Jazz 小调 A 池中竟因评分偏置被饿死至 **0/21**，而 Lo-Fi 与钢琴模板吞掉了 57% Jazz 小调 A 段）。
4. **连听 10 首同风格易生“程序化 MIDI 疲劳”的 TOP 5 根因**：
   - ① Comp/Bass 音色 100% 锁死白名单首项；② 单槽 Comp 谱池极小（`boombap:bed` 100% `AFE-00D`、`lofi_halftime:bed` 100% `AFE-01D`、`pianosong_cinematic` 34.1% `PT-09DO`、`rnb_halftime:lift` 72.2% `PT-05B`）；③ 69.7% 句尾死锁 `steady_pocket`、`stop_time_break` 仅 0.5%；④ 12 套 `AFE-*` 复用谱全 `127` 平力度；⑤ 局部模板垄断（`acg_piano_minor_harmonic_cadence_4` 垄断 43% Pop 小调副歌、2 首模板垄断 85% Jazz 大调桥段）。

### 2.3 「保留 5 大框架、重定位 4 子律动、拉大 3 对间距」升级蓝图

| 风格大类 | 子律动 | 定位调整 | 速度带 | 网格/律动 | 音色与和声辨识锚点（纯 GM128/SAM5504） |
|---|---|---|---|---|---|
| **1. LOFI HIPHOP** | `boombap` | **干暖复古化** | 80–90 BPM | 62% 8分 | 压低 `STYLE_PAD_PCT`（60%→**30–35%**）；降 Boom Bap 鼓音量、收短 Bass 门长至 260–450ms；开放 PC 4 Rhodes + 低通暖 PC 0 轮换；清退 `V7(b9)` 与原位那不勒斯 |
| | `lofi_halftime` | **极简暗哑脱撞** | 68–76 BPM | 54% 8分 | **与 `rnb_halftime` 彻底切割**：GK-01A 换掉 TR-808 → **PC 0/8 原声暖鼓**；Comp 侧重压暗毛毡感 PC 0 / 柔和 Rhodes；Sub PC 38 长托；去掉甜腻人声 Pad，仅留极轻 Bowed/Halo |
| **2. JAZZ BLUES** | `jazz` | **提速明快 Swing** | **114–136 BPM** | 66.7% 8分 4-Feel | PC 0 大钢 + PC 32 Walking（修好 Beat 3 稳拍 & 羽化底鼓 38–48）+ PC 32/40（修闭镲 2/4 重心 & 军鼓过门）；释放 `blue_bossa` 与原生爵士池 |
| | `jazz_bossa` | **二选一明确化** | **A: 116–128 BPM** / **B: 84–96 BPM** | **A: 50% 直拍 Clave** / **B: 62% 8分 Brush** | **路线 A（若允许更新 GK-03 鼓钟）**：回归**真 Bossa Nova**（直拍 8/16 分 + 2-3 Clave 边击 + 拉丁 2-Feel 贝斯），补齐全库拉丁空位；<br>**路线 B（若 GK-03 冻结）**：诚实更名展示为 **`Jazz 2-Feel Brush`**，降速至 84–96 BPM 亲密室内乐慢摇摆，修好 `JB-1` 2-Feel 呼吸与 `JZ-03` 对话 |
| **3. R&B / NEO-SOUL** | `rnb` | **提速弹性 Funky/Neo-Soul** | **94–108 BPM** | 58% 16分 | **脱离 84 BPM Lo-Fi 泥潭**：全队 `4&` 齐抢推进 + 16 分鬼音 + 紧凑 Bass 闷音/饱满反差；Comp 放开 `PT-04A/C` 进主歌，Rhodes/DX 适度轮换；剥离 Lo-Fi 循环模板、强化 Gospel 7-3-6 与 `+3 (bIII)` 桥段 |
| | `rnb_halftime` | **丝绒福音 Slow-Jam** | 62–70 BPM | 56% 16分 | DX EP PC 5 + Fretless PC 35（CC72=80 连奏）+ 分段半踏板救活 `PT-05A/B` + Voice Oohs/Drawbar Organ (`<= E4`) + 压低第 3 拍军鼓（105→86） |
| **4. POP / CITY-POP** | `pop` | **提速乐队化 Upbeat/City-Pop** | **108–124 BPM** | 50% 直8 | **补齐高能轻快象限**：全队 `4&` 齐抢 + 放行短八度贝斯至 E3 + 恢复 Pop `2&` 3 音重推 + 修好 `GK-06B` 换原声 Room/Standard 且副歌切满军鼓 + **和声降九和弦至 <=18%，恢复清澈三和弦/add9** |
| | `pop_16th_ballad` | **乐队抒情大歌** | 76–86 BPM | 50% 直16 | **与 `pianosong_cinematic` 划界**：`GK-07A` 主歌 8 分闭镲+边击 → B1 16 分闭镲 → B2 **8 分 Ride**（消灭 16 分 Ride 噪墙）；明确 `A1 < A2 < B1 < B2` 乐队层次 |
| **5. PIANO SONG** | `pianosong` | **室内乐独奏标杆** | 70–88 BPM | 50% 直8 | 保持 0% 自动 Bass + **修好 PC 42 独奏大提琴升回 `F3..E4` 次中音歌唱对位** + 开放克制尾拍经过音 + `PT-08B/DO` 双音保色 + 第 4 拍钢琴独奏过门 |
| | `pianosong_cinematic` | **极简宽银幕电影** | 60–70 BPM | 50% 宽留白 | 压低第 3 拍军鼓（107→80）与鼓混响（38→20）+ 分段半踏板救活 `PT-09C` 宽十度 + 慢弦乐/合唱（压天花板留 ch0 空间）+ 补齐电影低通鼓渐强过门 |

---

## 三、七大专项深度审计分报告摘要

### 3.1 Groove Contract 与主时钟（200 种子 × 10 GK × 5ms 模拟）
- **5ms 走带吞噬微时差清单**：在 60–132 BPM 下 5ms = `2.4–5.3 ticks`。当前全部 `< 5ms` 的常量偏移会退化为跨步长拍频抖动，包括：`boombap/lofi_halftime/rnb` 的 `bassPocketOffsetBeats`（2.6–4.6ms，被吃 19%–28%）、`jazz/jazz_bossa/pop/pianosong` 的 `snareBackbeatLaybackBeats`（2.7–5.0ms，被吃 7%–39%）、五套律动的 `DRUM_GHOST`（1.5–3.4ms，被吃 37%–69%）以及 `pop` 的 `rhLaybackBeats`（4.5ms）。**准则**：紧锁的声部设 `0ms`，需口袋拉扯的声部必须 **`>= 8–10ms` 且联合总上限 `<= 30–32ms`**。
- **相位与过门硬伤**：
  - `delayHalfBar` 把 47.2% Jazz Walking Bass 拖离 Beat 3（[arrangementPlan.ts:132](../src/engine/arrangementPlan.ts#L129-L132)）；
  - `finishCompGestures` 未清零晋升组头的 `rollOffsetMs` + 未限幅 `rhLayback + jitter` 致慢板 Comp 飙至 `+46..+58.6ms`，且 `BOTH` 组清零 `rhLayback` 制造同小节 `+20..+32ms` 口袋瞬移；
  - `pop` `anchors = 0x100`（[corpus100.ts:666](../src/engine/corpus100.ts#L665-L666)）漏掉第 1 拍 `0x001`，反让副歌第 1 拍 Bass 比主歌更松散；
  - `compFillAction` 全部声明 `'continue_phrase'`（`'clear_beat4'` 沦为死代码），且 2 拍大过门（`cutStep=8/10`）Comp 撞窗率 **77.8%**；Comp `4&` 抢拍亦未避让鼓 `micro_tail`；
  - `afe_groove_kb.json` 110KB 快照仅被单测读取、主引擎 0 运行时消费；另发现 3 处陈旧文档文案（`boombap +8mB` 实为 `+20mB`、`0/7/10` 实为 `0/6/10`、`jazz -3t` 实为 `0`）。

### 3.2 Drum 鼓轨与过门（200 种子 × 20 鼓行 × 7,932 小节）
- **套件与动力学核心缺陷**：
  - **Program 错配**：`GK-01A`（Chillhop）用 PC 25 TR-808、`GK-06B`（Pop 边击）50/50 混用 PC 24 Electro / PC 16 Power；
  - **底鼓/军鼓倒挂**：Jazz 羽化底鼓（69–74）与坂本龙一 Brush 底鼓（90.4–98）过重（且全风格 Kick NRPN Level 硬锁 127）；半速军鼓反成全库最爆（`GK-09A` 106.8、`05A` 105.5、`01A` 105.4）；
  - **Brush & Jazz 演奏法违背**：`GK-03A` `brush_swirl` 每拍硬重触叠加 `CC72=46` 与 `-1` 半音 NRPN 降调被斩碎；`02B/03B/08B` 把 `brush_swirl` 当重拍打到 76+（应用 `brush_slap`/`brush_tap`）；`GK-02A` Bebop 过门打 `side_stick`；`GK-02B` 闭镲与全 Jazz 脚镲错套 Rock Moeller 强调 1/3 拍；
  - **段落与过门缺陷**：`GK-07A` `drive` 16 分 Ride 噪墙 + `stripped` 18.2 击；`stripped` 滤掉 `open_hat` 未回退闭镲（645 节 4& 缺齿）；`GK-06B` 副歌仍打边击；`pianosong_cinematic` 41.4% `drum_climb` 与全部 `fill_in` 静音；Jazz 70 行 2 拍大过门在正文 **0%** 可达；`simple` 锁 `variation=0` 致 `0→1→0→1` 乒乓过门；50% Jazz 答句与 `GK-05B` 微过门（0%）为被底谱占坑的死代码；SAM5504 声像把 Hi-Hat 与 Ride **全部堆在右侧（>64）**。

### 3.3 Bass 贝斯轨走法与音域（4,000 首成曲：10 Groove × simple/complex × 200 种子）
- **五大结构性病灶**：
  - **Walking Bass 稳拍破坏**：拆小节 45.7% 丢 Beat 3、`bridgeBar` 掏空 Beat 4、Beat 3→4 存在 **8.7%（369 次）`>= 8st` 大跳**、`JZ-2` `2&` skip-beat 100% 硬弹 `rootMidi`（应为低力度超短前置鬼音）；（注：经资料员确认，Walking 上探 `48..54` 占 4.9% 与弱拍瞬时 `b9` 经过擦音为地道爵士语言，不应误杀）。
  - **`jazz_bossa` 2-Feel 与 Simple/Complex 倒挂**：`JB-1` 仍有 **53.6%** 满小节退化纯 `1-5`（`pickupLimit=3.5` 抹掉 41.8% 导音、`GK-03B` `solo` 删掉一半 `2&`）；`drumSparse` 误触发 `bandDirector.ts:160` 66.7% 兜底，导致 `jazz_bossa` Simple 过门反超 Complex **2.89×**（密度 `2.25 vs 2.26` 零差异）。
  - **八度功能大面积瘫痪**：`regHi = 47 (B2)` 硬顶使 `PP-1 / PP-3 / PB-1 / PS-1 / PC-1 / octave_drop` 在 9/12 个调性下无法 `+12`，真八度命中率仅 **7.5%–15.1%**（`cinematic octave_drop` 0/10）。
  - **Bass Fill & `kick_lock` 粗糙**：`soul_5_b7_1` 在大七/加九和弦静默回退 `safeFifth`，致 **51.2% 内部同音连击、70.0% 切入撞音**（如 `#87115` 三连 `F2-F2-F2`）；`kickBassPattern` 忽略配方变体、漏 `RH-1`、奇小节 2 锚点 0% 非根音、Boom Bap `BB-0` 门长高达 **980 ms** 过黏；`GK-09B` 独踩推迟 96–100 次 Beat 3 换和弦根音至 `3&`。
  - **缺少 Ch3 纯 MIDI 质感塑形**：Ch3 零 `CC72` 释音差异、零段落级 `CC11` 弧线（导致 Outro Bass 反压 Comp `+4.6 dB`）；非 Jazz 第一转位 7.3% 同小节重复低音；`PP-0` 漏跟 `2&` 底鼓（`pulseHit 65.7%`）。

### 3.4 Comp 钢琴/电钢织体、声部连接与配音（500 均衡 + 500 连续种子 + 全 93 谱矩阵）
- **配音与色彩保真**：
  - `ga_reduce_grip(2)` 恒占 3/7 导音，导致 `PT-03C (28.8%)`、`PT-00C (29.4%)`、`PT-08DO (31.2%)`、`PT-08B (35.9%)` 在 4 拍完整窗高频丢失 9/13/变音色彩；
  - `m(maj7)/7` 线型低音 **145/145** 错杀右手根音；`G13` Drop-2 丢 13 音退化为 `G9`；
  - `ga_lh_anchor_partner` 偶现跌破纯钢琴 LIL 底线的低音大三度 `F#2-A#2 / G2-B2`；局部变化和弦因 `+540` 权压过顶音跳罚分出现 12 半音跃迁；双变化 `E7alt` 被 `voice_count=3` 截断第 2 变化音。
- **节奏、踏板与动态**：
  - `comp_phrase.h:190` 误把 Pop `2&` 切分推音判为弱拍，致 **64.2%** Pop 柱式被削成双音并 `-8` 力度；
  - `pianoCompPrimitives.ts:79-85` 整和弦禁踏板把 `PT-05A (3%)`、`PT-05B (9%)`、`PT-09C (13%)`、`PS-02 (15%)` 变成干琴，必须升级为**分段半踏板**；
  - 12 条 `AFE-*` 复用谱全 `127` 压成绝对平力度（`AFE-06E` 75.7 全库最吵），`PT-03A/B` 力度差仅 2–3 拖低 `jazz_bossa` 动态（`velStd 5.5`）；
  - 经过音在非 Pop 全为死代码（0.0/首），Pop 内部因固定吸向 `D4 (62)` 致 12/25 首超半数经过音反复戳同一键（`#17` 13/15 次全是 `C4`）；
  - 抽池偏科：`lofi_halftime` `bed` 100% `AFE-01D`、`boombap` `bed` 100% `AFE-00D` & `LF-03` 被流放至 C 段（3.2%）、`pianosong_cinematic` `PT-09DO` 垄断 34.1%、`jazz` 0 分解/0 滚奏、`pop` 63.5% 块状/0 分解；多处注释/元数据与实现不符（`PT-09C / PT-00C / PT-04C / PS-01`）。

### 3.5 PAD 铺底、四轨音色白名单与 L4 演奏混音（200 首真实 SMF1 字节流）
- **PAD 与独奏大提琴**：
  - `pianosong` PC 42 独奏大提琴 100% 锁在 `G2..G3`，53.5% 与钢琴左手同度重合；
  - `CC11` 每和弦仅 3 点阶梯，15.2% 音中跳变 `>=15`（最大 `±5~8 dB`）；
  - 4 重串联衰减跌至 `-25..-32 dB`（离目标 Comp 下 `-9..-14 dB` 差太远），却把音高顶上 `69..71` 占据 `F4..C5` 副歌 **70%–74%** 时间；
  - `padEngine.ts:549` 盲目跳过 `<168t` Comp RH 音导致 **15 例 `7alt` 小二度硬碰**，且行 81 括号 bug 抹除了 LH `B3/C4` 以上的半音保护；
  - **GM128 白名单排雷**：建议移出 `PC 88 New Age`（钟琴杂音）、`PC 50 Synth Strings 1`、`PC 90 Polysynth`、`PC 95 Sweep Pad`（99% 时长不够 2 小节被截断），并压低 `PC 52 / 91` Choir 天花板至 `<= E4 (64)`；Jazz 默认 `STYLE_PAD_PCT=0%` 属正确减法，但 `--pad-on` 时需提亮音量并改为低区 3/7 错拍浮入。
- **L4 混音与演奏工程**：
  - `button` 尾奏渐慢 28/28 落空在静默余音上、Jazz `tag_3x` 缺渐慢；
  - Outro Bass 恒定满 CC11 反压 Comp `+4.6 dB`；`resolveCompChorusSend` 按 groove 而非 `pianoProgram` 发 `CC93`（切 PC 0 大钢会被灌重合唱）；Tick 0 重复发 CC11/CC74，`lofi_halftime` 暗滤到 `36–38` 过闷；Brush Kit `MIDI 40` 误吃电军鼓 `-1` 半音降调。

### 3.6 Harmony L2 和声染色、模板池与段间衔接（300 种子 × 13,317 槽）
- **风格和声纯度**：Pop（58.1%）与 PianoSong（57.7%）九和弦严重通胀、纯三和弦 **0.0%**，挤压 ch0 即兴自由度；`seamPlanner.ts` 绕过 `chooseStyleDominant` 硬编码 `V7(b9)/V7` 给 Lo-Fi/Pop 注入 35 处古典 `V7(b9)`，并强切 76%–80% `Intro→A`（`in_vamp_2x` 高达 93%）。
- **M2/M3 结构漏洞**：M2.3 移调桥段放行 `V13→V13`、`bVII7(b9)→I`、`III7alt→i`（70.6% Jazz 移调桥段失格）与 `I9sus4→I` 终段副歌失推；M2.1 那不勒斯 58/58 原位跳三全音低音（应为第一转位 `bII6` 且 Lo-Fi 禁用）；皮卡第 13/13 误插主歌第 5 小节；同调域遗留属和弦 `V→iv/IV` 82 次未重导；Jazz `M3_passing` 0/60 死分支、`A1→A2` 仅 28% 演化；`out_half_strip` 偶以第一转位 `I/3` 终曲。
- **模板池偏斜与契约 1**：57% Jazz 小调 A 段为非爵士模板、`blue_bossa` 等 4 首模板 **0/300** 被饿死、`acg_piano_minor_harmonic_cadence_4` 垄断 43% Pop 小调副歌；契约 1 存在 264 处小调 `V7sus4 → Phrygian Dominant`、208 处尾奏 `im9 → Dorian`、11 处 `in_dom_hold → Mixolydian` 等 Lead 地雷。

### 3.7 宏观曲式、段落起伏与合奏 Cue（250 + 250 种子）
- **段落弧线病灶**：R&B `simple+progressive` 仅 44% 满足 `A2 < B1`；Pop/R&B 偶现 `A2 >= B2`（因 `1071/1041` B 谱比 A 谱疏）；关 PAD 后 `dramatic` 档 B2 几乎无增幅；`simple` vs `complex` 全曲声能差仅 4%–9.5%（主要靠砍 B1 PAD 与句尾呼吸，牺牲了段落层次）。
- **合奏 Cue 与头尾体验**：`stop_time_break` 0.5% 濒死、69.7% 第 4 小节死锁 `steady_pocket`、`simple` 跳过 `drawPhrase()` 强退 `drum_push`；Pop 30% / R&B 25% 无前奏、Jazz `last_4` 前奏满编 19.4 音/节；70.4% 尾奏末小节未停满拍且 CC11 仅微降 -3 dB（仅 Comp 轨）；`songAssembler.ts:290` 跨风格 RNG 漏混 `styleIndex`。

---

## 四、全局「做加法 / 做减法 / 做校准」分期优化路线图

> 严守纯 MIDI、SAM5504 GM128、5ms 走带、纯 C17 零堆分配与「单一所有者、删旧立新」原则。

### Phase 1：止血与底层契约修复（投入最小、听感立刻脱胎换骨）

| 动作类型 | 改造项 | 涉及文件 | 预期效果 |
|---|---|---|---|
| **🎯 校准** | **解耦 Jazz Walking Bass 与 `delayHalfBar`/`directive.approach`** | `arrangementPlan.ts`, `bassPadEngine.ts`, `gnuC17Source.ts` | 100% 根治 46% 拆小节 Beat 3 断档与 `bridgeBar` 掏空 Beat 4 |
| **🎯 校准** | **校准半速军鼓力度 + 压低 Jazz/Brush 底鼓 + 修复 `GK-07A` 16 分 Ride** | `afeDrums.ts`, `drumPerformer.ts`, `corpus100.ts`, `midiExport.ts` | 消灭 107–110 爆响半速军鼓、90.4 禅意底鼓与 23 击 Ride 噪墙；`GK-07A` 升级为 8 分闭镲→16 分闭镲→8 分 Ride |
| **🎯 校准** | **纠正鼓组错配（`GK-01A` 换 PC 0/8、`GK-06B` 换 PC 8/0 且副歌开军鼓）、Brush `CC72=78`/Slap/Tap、Jazz 过门用军鼓 & 闭镲 2/4 重心、SAM5504 左右声像分离** | `afeDrums.ts`, `instrumentWhitelist.ts`, `drumPerformer.ts`, `midiExport.ts` | 彻底告别 808 Chillhop、Electro 边击、断碎扫刷、木鱼 Bebop 过门与右偏声像 |
| **🎯 校准** | **解放 PianoSong 独奏大提琴（PC 42）升回 `F3..E4` 次中音歌唱对位** | `padEngine.ts` | 100% 激活原有对位求解器，消除 53.5% 与钢琴左手同度重叠 |
| **➕ 加法** | **PAD `CC11` 改为 40–60ms 定步平滑插值（`\|Δ\|<=3..4`）** + 修 `padEngine.ts:81` 括号与 `<168t` 误跳 | `padExpression.ts`, `padEngine.ts`, `gnuC17PadExpression.ts` | 消灭 1,207 次 ±5–8 dB 音中阶梯跳与 15 例 `7alt` 小二度硬碰 |
| **🎯 校准** | **修复 `finishCompGestures` 组头归零 `rollOffsetMs` + 联合限幅 `<=30ms` + `BOTH` 独立 RH 延迟 + Pop `2&` 重音豁免** | `afeComp.ts`, `comp_phrase.h`, `gnuC17Source.ts` | 消灭 58.6ms 脱拍、+32ms 同小节跳变与 64.2% Pop 柱式误削 |
| **🎯 校准** | **修复 `m(maj7)/7` 根音豁免 + `G13` 13 音优先 + LH 独奏 LIL 底线 + 2 拍大过门清 Comp 窗 + Pop `anchors=0x101`** | `gemini_comp.c`, `arrangementPlan.ts`, `corpus100.ts`, `gnuC17Source.ts` | 145/145 恢复 `Fm(maj7)/E`、消灭低音浑浊三度、77.8% 大过门撞窗归零 |
| **🎯 校准** | **堵住 M2.3 移调桥段出入口漏洞 + 那不勒斯改第一转位 `bII6`（Lo-Fi 禁用）+ 皮卡第限段末 + 契约 1 小调 `V7sus4/im9/in_dom_hold` 音阶修复** | `borrowPlanner.ts`, `harmonyEngine.ts`, `sectionArrangement.ts`, `seamPlanner.ts`, `gnuC17*.ts` | 70.6% Jazz 移调故障清零、58/58 三全音低音清零、保卫未来 AFE Lead 零车祸音 |
| **➖ 减法** | **清零所有 `<5ms` 伪精度常量偏移 + 删除 `'clear_beat4'` 及占坑死微过门 + 移除 GM128 高危塑料 PAD（`PC 88/50/90/95`）** | `corpus100.ts`, `drumPerformer.ts`, `instrumentWhitelist.ts` | 消除 5ms 走带拍频抖动、提升纯 MIDI 音色高级感并简化代码 |

### Phase 2：段落起伏、四轨混音与 5 风格拉距（显著提升「像真乐队」与风格辨识度）

| 动作类型 | 改造项 | 涉及文件 | 预期效果 |
|---|---|---|---|
| **➕ 加法** | **L4 分段半踏板（替代整和弦 `dry` 一票否决）** + 谱面显式踏板位 | `pianoCompPrimitives.ts`, `gemini_comp.c`, `gnuC17Source.ts` | 救活 `PT-05A/B`、`PT-09C`、`PS-02`、`PT-01A/C`、`PT-03A/B` 宽十度/滚奏共鸣 |
| **🎯 校准** | **四轨 GM2 凹曲线混音重配平 + PAD 天花板压至 `64..67` 释放 ch0 空间 + Bass 加 `CC72` 与段落 `CC11`** | `instrumentWhitelist.ts`, `padEngine.ts`, `midiExport.ts`, `corpus100.ts` | PAD 从 -28 dB 回到 Comp 下 -10..-13 dB 甜区；副歌 `F4..C5` 占空比从 74% 降至 <=48%；消除 Outro Bass 反压 +4.6 dB |
| **🎯 校准** | **根治 `A2 >= B1` 与关 PAD `B2 ≈ B1` 倒挂 + 抢救 `stop_time_break` / Jazz 2 拍过门 + 修复 `simple` 档 `bass_spotlight` 2.89× 倒挂与 `variation=0` 锁死** | `sectionArrangement.ts`, `bandDirector.ts`, `arrangementPlan.ts`, `songAssembler.ts` | 兑现全 5 风格 `Intro < A1 < A2 < B1 < B2` 真阶梯，解封戏剧性齐停与跨风格 RNG 隔离 |
| **🎯 校准** | **放行 Bass 短八度至 `E3 (52)` + 重塑 `JB-1` 2-Feel + Pop/R&B `4&` 全队齐抢 + `boombap` 改 `0.5b` 抢拍 & 门控缩至 260–450ms + 修复 `soul_5_b7_1` 同音连击** | `bassPadEngine.ts`, `bassPattern.ts`, `corpus100.ts` | 八度律动命中率 12%→75%+、告别半拍低频真空与 `F2-F2-F2` 过门 |
| **🎯 校准** | **非 `button` 尾奏末小节收束落地 + 全活跃轨 CC11 淡出至 `<=32` + `button` 渐慢前移 1 小节 + `tag_3x` 加渐慢 + 压低 `none` 无前奏比例** | `sectionArrangement.ts`, `midiExport.ts` | 每首歌都有“乐手一起慢下来收尾”的完成感与清晰起拍预备 |
| **🎯 校准** | **5 风格拉距落地**：压低 Pop/PianoSong 九和弦至 <=18%/25%（恢复三和弦/add9）、清理模板跨标串味并释放 `blue_bossa` 等 4 饿死模板、错开 BPM 带、按种子加权激活 Comp/Bass 次选音色、明确 `jazz_bossa` 路线 A/B | `seedFunnel.ts`, `templateTags.ts`, `songAssembler.ts`, `instrumentWhitelist.ts`, `songForms.ts` | 彻底拆散 `Lo-Fi↔R&B`、`Pop↔PianoSong` 声学与和声撞车，消除连听 10 首疲劳 |

### Phase 3：织体丰富度与细腻表现力提鲜（锦上添花）

| 动作类型 | 改造项 | 涉及文件 | 预期效果 |
|---|---|---|---|
| **🎯 校准** | **双音织体 `Phase-2` 色彩交替**（`PT-03C / 00C / 08B / 08DO`）+ **12 条 `AFE-*` 平力度重写** + **`JZ-03` 4 处细节精修** | `gemini_comp.c` | 色彩音留存从 ~30% 提至 80%+，消除 127 机械平推 |
| **➕ 加法** | **补齐 4 处织体真空**：`lofi_halftime` 第 2 张 BED、`jazz` 4-Feel 分解/滚奏、`pop` 八分分解、`pianosong` 第 2 张独奏伴随；释放 `LF-03` 进 A/B、`PT-04A/C` 进主歌 | `gemini_comp.c`, `comp_plan.h` | 终结单谱 34%–100% 垄断，拉出主副歌分解→柱式质感反差 |
| **➕ 加法** | **经过音管线归一**：显式开放 PianoSong / R&B Slow-Jam 克制经过音 + 历史去重防单键粘滞；Jazz 补齐段内 `M3_passing` 经过减七 & A2 轻量二遍替代 | `comp_phrase.h`, `harmonyEngine.ts`, `seamPlanner.ts` | 消除 `C4` 连戳 13 次与 Jazz `M3` 0/60 空白 |

---

## 五、编曲法资料员交叉验证的「五风格纯 MIDI 配器黄金基准速查表」

| 维度 | LOFI HIPHOP | JAZZ BLUES | R&B / NEO-SOUL | POP / CITY-POP | PIANO SONG |
|---|---|---|---|---|---|
| **理想速度带** | 80–90 / 68–76 | 114–136 / 116–128(Bossa) 或 84–96(Brush) | 94–108 / 62–70 | 108–124 / 76–86 | 70–88 / 60–70 |
| **纯 MIDI 微时差（5ms 兼容）** | Kick/Bass `0ms`, Sn `+12..18ms`, RH `+16..26ms` | Ride/Bass `0ms`, RH `+8..12ms`, 禁 `<5ms` | Kick/Bass `0ms`, Sn `+12..18ms`, RH `+16..28ms` | 全员 `0ms`（或 RH `+8ms` 避军鼓瞬态） | LH/Drum `0ms`, RH 轻腕滚 `10..14ms` |
| **和弦厚度配比** | 7/9/11 `>=70%`, 弱属/sus, `V7b9<=2%` | 7/9/13 `60%+`, 变化属 `15–22%`, 密 ii-V | 9/11/13 `65%+`, `sus` 对照 `7alt`, 后门 15–25% | **三和弦+add9 `55–70%`, 9/13 `<=18%`, 0 `7alt`** | **三和弦+add9 `45–60%`, 斜线低音 `20–30%`, 9 `<=25%`** |
| **鼓动力学与重心** | 暗暖原声鼓（非 808），半速军鼓 `84–90` | Feather Kick **`38–48`**，闭镲/脚镲重 **2/4**，Brush `CC72=78` | 干脆军鼓（Slow-Jam `86–92`）+ 16 分鬼音 | 主歌 8 分闭镲+边击 → B1 16 分 → B2 **8 分 Ride** | 极致克制，Cinematic 军鼓 **`78–84`**，Bar-4 静默留钢琴 |
| **贝斯门控与 `CC72`** | Boom Bap **260–450ms** (`CC72 54`)；Sub 长托 (`CC72 74`) | 4-Feel 严守 Beat 1–4；2-Feel 纯 `1-5 <=25%` | 饱满主拍 + 70–130ms 鬼音；Fretless `CC72 80` | 放行短八度至 `E3 (52)`，全队 `4&` 齐抢 | Acoustic 默认关；Cinematic 预副歌入，严守 Beat 3 根音 |
| **踏板与 PAD 策略** | Boom Bap 干；Halftime 滚奏分段半踏；PAD `30–35%` | 4-Feel 全干；Brush 柔谱分段半踏；**PAD 默认 0%** | GK-04 干；Slow-Jam **分段半踏**；PAD `<= E4` | 半踏板换和弦前清；PAD B1/B2 渐进，`<= G4` | 深踏板+宽十度分段半踏；**大提琴唱 `F3..E4` 对位** |
| **ch0 旋律区保护** | Comp `<=72` + PAD 退守 `<=E4` | 天生宽敞（36–47%） | PAD 退守 `<=E4`，`F4..C5 <=48%` | PAD 退守 `<=G4`，削减 `65..72` 至 `<=50%` | 大提琴 `<=E4`，Cinematic 弦乐压至 `<=G4` |
