# AuraFlow Engine (AFE) 鼓织体与 GrooveContract 2.0 工程交付文档

> **2026-12-15 工作台差异**　本文保留 2.0 交接时的基线。当前本地工作台的 GK-07A/B 复杂档 Bass 已改为 `kick_lock`，简洁档保留长音。20 套原鼓谱不变。工作台的过门变体和 Bass 策略不改变 AFE 的时钟或固件归属。有效拍位见[全曲编曲计划](docs/ARRANGEMENT_PLAN.md#跨声部规则的优先级)。

> **文档状态**：基于当前实时运行的 AuraFlow 2.0 源码（`src/engine/harmonyEngine.ts` 与 `src/engine/corpus100.ts`）自动导出与编译验证。
> **单一真源验证**：本文内嵌的 GNU C17 表与渲染器已使用 `gcc -std=gnu17 -O2 -Wall -Wextra -Werror` 零警告编译通过，并与 2.0 TypeScript 引擎在全部 **20 套鼓谱 × 8 小节（共 1910 条鼓事件）** 上完成逐事件比特级对齐（**0 差异**）。
> **实测内存峰值**：20 套鼓谱 × 8 小节单小节最大事件数为 **22 条**（出现在 `GK-07A` Bar 5），固定 32 槽调用方缓冲区零 `malloc` 即可覆盖全曲。

---

## 一、2.0 与 AFE 五种风格的对应关系

### 1.1 旧 GK → 2.0 合同 → 2.0 实际鼓谱 ID 完整对照

AFE 的 **5 种风格 × 10 套 GK × 每套 2 份可选鼓谱 = 20 套鼓谱** 在 2.0 中全部保留且一一映射，无删减、无遗漏。所有鼓谱均采用 **2 小节基础循环（奇/偶小节）+ 第 4 小节过门（Bar 4 Beat 4 → Bar 5 Beat 1）**。

| 旧 GK（风格） | AFE 旧音乐含义 | 2.0 合同枚举（TS 键名 / 索引） | 2.0 实际鼓谱 ID（A / B） | 默认 BPM | 2.0 摇摆与网格 | 循环长度 | 相对旧版的音乐与工程变更 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GK-00 (Lo-fi) | Lo-fi Boom Bap | `AF_GROOVE_BOOMBAP` (`boombap`, idx 0) | `GK-00A` (id 0) / `GK-00B` (id 1) | 84 | 62% 8分 | 2小节循环 + 第4小节过门 | 原 16 分虚标改为真实 62% 8 分摇摆；00A 增偶小节 4a 弱击、00B 补左脚 2&/4& 踏镲与偶小节 4a 独踩 |
| GK-01 (Lo-fi) | Lo-fi 慢速 Half-time | `AF_GROOVE_LOFI_HALFTIME` (`lofi_halftime`, idx 1) | `GK-01A` (id 2) / `GK-01B` (id 3) | 74 | 54% 8分 | 2小节循环 + 第4小节过门 | 54% 8 分微摇；第 4 小节改用 FILL_LOFI_HALFTIME_DROP（第 4 拍留白不撞第 3 拍半速军鼓） |
| GK-02 (Jazz) | Jazz 四拍 Walking Swing | `AF_GROOVE_JAZZ` (`jazz`, idx 2) | `GK-02A` (id 4) / `GK-02B` (id 5) | 94 | 66.7% (2/3) 8分 | 2小节循环 + 第4小节过门 | 保持 66.7% (2/3) 真三连 8 分；02B 显式切 PC 40 钢刷左答并分离偶小节 4& 独踩底鼓 |
| GK-03 (Jazz) | Jazz 二拍 Piano Trio Swing（旧代码名含 Bossa） | `AF_GROOVE_JAZZ_2FEEL` (`jazz_bossa`, idx 3) | `GK-03A` (id 6) / `GK-03B` (id 7) | 78 | 62% 8分 | 2小节循环 + 第4小节过门 | TS 键名暂保留 jazz_bossa，C17 枚举语义化为 AF_GROOVE_JAZZ_2FEEL；03A 改 PC 40 四分长扫刷床+摇摆 Brush Tap（停用 42 闭镲） |
| GK-04 (R&B) | R&B Neo-soul | `AF_GROOVE_RNB` (`rnb`, idx 4) | `GK-04A` (id 8) / `GK-04B` (id 9) | 78 | 58% 16分 | 2小节循环 + 第4小节过门 | 58% 16 分摇摆；04A 保留偶小节 1a 独踩、删拥挤 4e 仅留 2a 鬼音；与 Lo-fi 00A 第 1 小节重心彻底拉开 |
| GK-05 (R&B) | R&B Slow Jam | `AF_GROOVE_RNB_HALFTIME` (`rnb_halftime`, idx 5) | `GK-05A` (id 10) / `GK-05B` (id 11) | 68 | 56% 16分 | 2小节循环 + 第4小节过门 | 诚实改为 56% 16 分慢摇（删去虚假三连文案）；05A 增必选 2a 鬼音+偶小节 4a 独踩底鼓；05B 增 3a 钢刷应答 |
| GK-06 (Pop) | Pop Studio Pop | `AF_GROOVE_POP` (`pop`, idx 6) | `GK-06A` (id 12) / `GK-06B` (id 13) | 84 | 50% 8分 | 2小节循环 + 第4小节过门 | 50% 平直 8 分；第 4 小节单点中嗵过门 + Bar 5 轻 Crash（仅 Pop 06/07 触发 Crash） |
| GK-07 (Pop) | Pop 抒情 Ballad | `AF_GROOVE_POP_16TH_BALLAD` (`pop_16th_ballad`, idx 7) | `GK-07A` (id 14) / `GK-07B` (id 15) | 76 | 50% 16分 | 2小节循环 + 第4小节过门 | 诚实回归 50% 平直 16 分（无虚假摇摆）；07A 16 分闭镲、07B 偶小节 3& 鼓手独踩；采用 Drumeo 线性拆解过门 |
| GK-08 (Pianosong) | Pianosong 抒情钢琴（允许无鼓） | `AF_GROOVE_PIANOSONG` (`pianosong`, idx 8) | `GK-08A` (id 16) / `GK-08B` (id 17) | 76 | 50% 8分 | 2小节循环 + 第4小节过门 | 50% 平直 8 分；第 4 小节第 4 拍鼓组完全静止留白（FILL_PIANO_NEGATIVE_SPACE），无鼓模式沿用同合同 |
| GK-09 (Pianosong) | Pianosong 电影感钢琴（允许无鼓） | `AF_GROOVE_PIANOSONG_CINEMATIC` (`pianosong_cinematic`, idx 9) | `GK-09A` (id 18) / `GK-09B` (id 19) | 70 | 50% 16分 | 2小节循环 + 第4小节过门 | 诚实回归 50% 平直 16 分；09A 踩镲仅敲 1/1&/3/3&、2/4 拍全空与 R&B 05A 彻底分离；第 4 小节第 4 拍全留白 |

> **命名说明（GK-03）**：为兼容旧配置持久化，TypeScript 键名暂保留 `jazz_bossa`，但在 2.0 音乐语义与独立 GNU C17 头文件（`auraflow_groove_v2.h`）中已明确为 **`AF_GROOVE_JAZZ_2FEEL`（Jazz 二拍 Piano Trio Swing）**。

### 1.2 核心概念区分：同 GK 两套可选鼓谱（Variant A vs B）vs 单份鼓谱内奇/偶小节（Bar 1 vs Bar 2）

AFE 工程师接入时必须严格区分以下两个正交维度，避免把“奇偶小节切换”误接成“切鼓谱变体”：

1. **同一 GK 下的两套可选鼓谱（`variant = 0 (A)` vs `variant = 1 (B)`）**：
   - 在选歌/切换风格织体时由风格层选定一次（例如在 `GK-04` 下选 `GK-04A` 或 `GK-04B`），整曲保持同一鼓手配置（鼓件组合、是否切 `PC 40` 钢刷套件、踩镲/叮叮镲分工不同）。
   - 索引公式：`kit_id = (uint8_t)groove_id * 2u + (variant == 1u ? 1u : 0u)`，范围 `0..19`。
2. **单份鼓谱内部的奇、偶小节（`kick_mask_a` vs `kick_mask_b`）**：
   - 每一份独立鼓谱自身都是 **2 小节乐句循环**。以 **`GK-04A`** 为例：
     - **奇数小节（Bar 1, 3, 5, 7；`bar_index_0based % 2 == 0`）**：使用 `kick_mask_a = 0x0441`（底鼓落 `1, 2&, 3&`）。
     - **偶数小节（Bar 2, 4, 6, 8；`bar_index_0based % 2 == 1`）**：使用 `kick_mask_b = 0x0409`（底鼓落 `1, 1a, 3&`，出现标志性 `1a` 单踩）。
   - 奇偶相位按全曲绝对小节号 `bar_index_0based` 连续递增，**换和弦、换段落后相位延续、绝不重置**。

### 1.3 相对旧 AFE 接口新增/扩充的合同字段

2.0 保留旧版 16 格位掩码架构，并新增以下工程字段以打通鼓组、Bass 与 COMP 咬合：

| 字段类别 | 新增字段（C17 命名） | 类型 | 作用说明 |
| :--- | :--- | :--- | :--- |
| 鼓与 Bass 分工 | `bass_follow_mask` / `_a` / `_b` | `uint16_t` | 明确 Bass 与钢琴左手应跟随/独立承担的 16 格锚点 |
| 鼓手独踩声明 | `drum_only_kick_mask` / `_a` / `_b` | `uint16_t` | 明确只留给鼓手单踩的切分底鼓（与 `bass_follow_mask` 严格互斥：按位与必为 0） |
| 钢刷硬件开关 | `requires_brush_kit_pc40` | `bool` | `true` 时通道 10 须发送 MIDI `Program Change 40`（0-based，GM Brush Kit） |
| 细粒度微延 | `snare_layback_beats`, `bass_pocket_offset_beats` | `double` | 军鼓后仰（上限 18ms）、Bass 微延（上限 12ms）、鬼音自动取半量军鼓后仰 |
| 踩镲动态曲线 | `hat_vel_curve[4]` | `uint8_t[4]` | 四类拍位力度 `[正拍, 8分反拍, 16分e, 16分a]`，消除机械机关枪听感 |
| 独立脚镲与鼓件路由 | `pedal_hat_mask`, `top_piece`, `open_top_piece`, `snare_piece`, `ghost_piece` | `uint16_t` / `AfDrumPiece` | 支持 Ride 与 Pedal Hat 同格叠奏、钢刷床与闭镲解耦、主歌边击切换 |
| 乐队协同与过门 | `bass_feel`, `comp_pocket_a/b`, `comp_avoid_beats`, `comp_lh_adapt`, `fill_archetype`, `fill_start_beat`, `comp_fill_action`, `bass_fill_action` | enum / array | 规范 9 类 Bar-4 过门与钢琴/Bass 避让动作，杜绝半速第 4 拍撞鼓 |

### 1.4 提案（Proposals — 尚未进入当前 2.0 运行代码，仅供下一阶段评估）

以下三项**不在**当前 2.0 实跑代码与下方 C17 表中，单列为后续可选迭代提案：

1. **提案 A（`ghost_mask_a / ghost_mask_b` 奇偶鬼音掩码分离）**：当前 2.0 对 `GK-00A` 偶小节专属 `4a` 弱击使用了一条渲染器条件分支（`groove == BOOMBAP && variant == 0 && step == 15 -> is_even_bar`）。建议在 2.1 中把 `ghost_mask` 拆为 `ghost_mask_a` / `ghost_mask_b` 消除该特判（详见第五节 5.3 节最小增量结构体）。
2. **提案 B（格间微事件表 `AfSubgridMicroEvent`）**：若后续需在 16 格之外加入真 32 分音符 Drag/Flam 或三连音过门（如 `3.3333B` / `3.6667B`），建议用独立只读微事件数组叠加，而不把主掩码扩张到 32/48 bit。
3. **提案 C（`GK-08A` 鬼音音色修正）**：当前 2.0 代码中 `GK-08A` 配置了 `requires_brush_kit_pc40 = false`（`PC 0` Standard Kit），但其 `ghost_piece = AF_DRUM_BRUSH_SWIRL`（GM `40`）。在 Standard Kit 下 GM 40 实际发声为 **Electric Snare**（力度 48，仅当 `ornament_prob >= 0.25` 在 `2&` 触发）。上板试听 DREAM SAM5504 后，建议二选一：要么将 `GK-08A` 的 `ghost_piece` 改为 `AF_DRUM_GHOST_SNARE`（GM 37 轻边击），要么为 `GK-08A` 开启 `PC 40`。

---

## 二、唯一时钟、偏移计算顺序与 96 / 480 PPQ 校验

### 2.1 唯一时钟原则（防二次摇摆）

- AFE 的 **Direct** 与 **USER** 两个入口都在风格层为每首歌选定一次 `AfGrooveContractV2`，**鼓组、Bass、COMP 与旋律共享同一条演奏时钟函数 `af_warp_beat_for_role()`**。
- 节拍基准：**4/4 拍**，四分音符 = `1.0` 拍，小节头 = `0.0`；16 格索引 `step ∈ [0..15]` 对应原始直拍 `raw_beat = step * 0.25 ∈ [0.00..3.75]`。
- **奇偶小节相位**：`is_even_bar = (bar_index_0based % 2 == 1)`，按全曲连续递增，换和弦与换段均不归零。
- **重要警告**：本文输出的演奏拍位（`perf_beat_in_bar`）和 C17 渲染器 `af_render_drum_bar_v2()` **已经完成摇摆与 Pocket 微延计算**。宿主音序器若再对输出事件施加全局 Swing，将导致严重的**二次摇摆**（见 2.4 节对比列）。

### 2.2 精确变换公式与计算/取整顺序

严格按以下 **6 步** 顺序执行（与 2.0 TypeScript 及 C17 代码完全一致）：

1. **BPM 钳制与有效摇摆比 `eff_swing`（高速 16 分护栏）**：
   - `safe_bpm = clamp(tempo_bpm, 40.0, 200.0)`
   - 若 `grid == AF_GRID_SIXTEENTH` 且 `swing_ratio > 0.5` 且 `safe_bpm > 116.0`：
     - `compress = max(0.45, 1.0 - (safe_bpm - 116.0) * 0.012)`
     - `eff_swing = round4(0.5 + (swing_ratio - 0.5) * compress)`
   - 否则：`eff_swing = swing_ratio`（8 分摇摆如 Jazz `2/3`、Lo-fi `0.62` 不压缩）。
2. **分段线性摇摆映射（保留真三连与格间任意分数拍精度）**：
   - 拆出整拍 `whole = floor(raw_beat + 1e-9)`，小数 `frac = raw_beat - whole`。
   - **8 分网格（`AF_GRID_EIGHTH`）**：以 `0.5` 拍（8 分反拍）为拐点映射到 `r = eff_swing`：
     - `frac <= 0.5`：`warped_frac = (frac / 0.5) * r`
     - `frac > 0.5`：`warped_frac = r + ((frac - 0.5) / 0.5) * (1.0 - r)`
     - *物理特性*：8 分网格下 `step 15 (4a = 3.75)` 落在后半拍中点，自动映射到 `3 + 0.5 * (1 + r)`（如 `r=0.62` 时为 `3.8100`）。
   - **16 分网格（`AF_GRID_SIXTEENTH`）**：在每个 `0.5` 拍的 8 分单元格内，以 `0.25`（`e / a`）为拐点映射到 `h = 0.5 * eff_swing`：
     - `cell = floor(frac / 0.5)`，`sub = frac - cell * 0.5`
     - `sub <= 0.25`：`warped_sub = (sub / 0.25) * h`
     - `sub > 0.25`：`warped_sub = h + ((sub - 0.25) / 0.25) * (0.5 - h)`
     - `warped_frac = cell * 0.5 + warped_sub`
     - *物理特性*：16 分网格下所有正拍与 8 分反拍（`0, 0.5, 1.0, 1.5...`）保持绝对不动，只有 `e / a` 格发生摇摆。
3. **角色专属 Pocket 微延与超慢速毫秒护栏**：
   - `ms_per_beat = 60000.0 / safe_bpm`
   - **COMP 右手（`RH`）**：`min(rh_layback_beats * ms_per_beat, 28.0) / ms_per_beat`（最晚不超过 28ms）
   - **主军鼓 / Brush Tap（`DRUM_SNARE`）**：`min(snare_layback_beats * ms_per_beat, 18.0) / ms_per_beat`（最晚不超过 18ms，防慢歌产生 Flam 双击）
   - **鬼音 / Brush Swirl 应答（`DRUM_GHOST`）**：`0.5 * eff_snare_layback`（军鼓后仰的 50%）
   - **Bass（`BASS`）**：`min(bass_pocket_offset_beats * ms_per_beat, 12.0) / ms_per_beat`（紧贴底鼓，最晚不超过 12ms）
   - **底鼓 / 镲片 / 钢琴左手（`DRUM_KICK / LH`）**：`0.0`（唯一零延迟基准轴）。
4. **合成与四位小数取整**：
   - 通用时钟：`perf_beat = round4(whole + warped_frac + pocket_offset)`，其中 `round4(x) = floor(x * 10000.0 + 0.5) / 10000.0`。
   - 鼓渲染器等价写法：先对纯摇摆结果 `round4`，再加未取整的 `snare_layback`（或半量），再次 `round4`，最后钳制至小节内合法区间 **`[0.0, 3.96]`**（避免跨小节边界回卷）。
5. **绝对时间轴**：`start_beat = round4(bar_index_0based * 4.0 + perf_beat_in_bar)`。
6. **宿主 PPQ Tick 换算（仅在最终调度输出时做一次整数四舍五入）**：
   - `tick = llround(perf_beat * host_ppq)`（如 96 PPQN 或 480 PPQ）。

### 2.3 旋律边界接入规则

旋律模块自带完整 grammar（音序、时值、休止），宿主直接对每个旋律音符的原始 `raw_start_beat` 与 `raw_end_beat` 调用同一 `af_warp_beat_for_role(..., AF_ROLE_LH, c, false, tempo_bpm)`（或按需施加轻量 `RH` layback），再乘宿主 `host_ppq` 取整即可，保证旋律与鼓、Bass、COMP 100% 贴合同一摇摆曲线且无叠音。

### 2.4 96 PPQN 与 480 PPQ 校验样本表（含二次摇摆排查参照）

| 校验样本 | BPM | 原始拍位 | 有效摇摆比 | 演奏拍位 (`perf_beat`) | 96 PPQN Tick | 480 PPQ 预期 Tick | 若发生二次摇摆 (480 PPQ) | 说明 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GK-00A 底鼓 2& | 84 | step 6 (2&) (`1.50`) | 0.6200 | `1.6200` | `156` | `778` | **821**（错晚 +43 ticks） | 62% 8分摇摆核心反拍（+85.7ms） |
| GK-00A 偶小节 4a 鬼音 | 84 | step 15 (4a) (`3.75`) | 0.6200 | `3.8140` | `366` | `1831` | **1852**（错晚 +21 ticks） | 8分分段线性插值+半量军鼓后仰（仅摇摆已晚+42.9ms） |
| GK-00A 第2拍主军鼓 | 84 | step 4 (2) (`1.00`) | 0.6200 | `1.0080` | `97` | `484` | **485**（错晚 +1 ticks） | 正拍不受摇摆影响，叠加 +0.008B 军鼓后仰 |
| GK-00A COMP 右手 2& | 84 | step 6 (2&) (`1.50`) | 0.6200 | `1.6480` | `158` | `791` | **832**（错晚 +41 ticks） | 与底鼓共摇摆，再叠加 +0.028B RH Layback（20.0ms） |
| GK-02A 叮叮镲 2& | 94 | step 6 (2&) (`1.50`) | 0.6667 | `1.6667` | `160` | `800` | **853**（错晚 +53 ticks） | 真 2/3 三连摇摆，480 PPQ 精准落于 800 tick |
| GK-03A Brush Tap 2& | 78 | step 6 (2&) (`1.50`) | 0.6200 | `1.6200` | `156` | `778` | **821**（错晚 +43 ticks） | 62% 2-Feel 摇摆，snareLayback=0 |
| GK-04A 偶小节 1a 底鼓 | 78 | step 3 (1a) (`0.75`) | 0.5800 | `0.7900` | `76` | `379` | **395**（错晚 +16 ticks） | 58% 16分摇摆，晚 0.04B (+30.8ms) |
| GK-04A 偶小节 1a Bass | 78 | step 3 (1a) (`0.75`) | 0.5800 | `0.7960` | `76` | `382` | **398**（错晚 +16 ticks） | 与 1a 底鼓同摇摆 + 0.006B (+4.6ms) 胶水微延 |
| GK-04A 第2拍主军鼓 | 78 | step 4 (2) (`1.00`) | 0.5800 | `1.0140` | `97` | `487` | **488**（错晚 +1 ticks） | +0.014B (+10.8ms) Neo-Soul 后仰 |
| GK-04A 2a 鬼音 | 78 | step 7 (2a) (`1.75`) | 0.5800 | `1.7970` | `173` | `863` | **878**（错晚 +15 ticks） | 58% 16分摇摆 + 0.007B (半量后仰) |
| GK-04A 高速护栏 1a 底鼓 | 140 | step 3 (1a) (`0.75`) | 0.5570 | `0.7785` | `75` | `374` | **386**（错晚 +12 ticks） | 140 BPM > 116 阈值，有效摇摆压缩为 0.5570 |
| GK-05A 2a 前导鬼音 | 68 | step 7 (2a) (`1.75`) | 0.5600 | `1.7860` | `171` | `857` | **870**（错晚 +13 ticks） | 56% 16分摇摆 + 0.006B 半量后仰 |
| GK-05A 偶小节 4a 独踩底鼓 | 68 | step 15 (4a) (`3.75`) | 0.5600 | `3.7800` | `363` | `1814` | **1827**（错晚 +13 ticks） | drum_only_kick_mask_b 独踩，晚 0.03B (+26.5ms) |
| GK-05A 超慢速护栏 COMP RH | 50 | step 8 (3) (`2.00`) | 0.5600 | `2.0233` | `194` | `971` | **973**（错晚 +2 ticks） | 50 BPM 下原 0.030B=36ms，被 28ms 上限钳制为 0.0233B |
| GK-07A 16分平直闭镲 1a | 76 | step 3 (1a) (`0.75`) | 0.5000 | `0.7500` | `72` | `360` | 360（正拍/直拍不变） | 50% 纯平直，零偏移 |

---

## 三、完整 20 套真实鼓谱与乐队分工

### 3.1 20 套鼓谱完整位掩码与解码拍位总表（`GK-00A .. GK-09B`）

- **GM Program 编号约定**：全文统一采用 **0-based MIDI Program Change**（即 `PC 0` = GM Standard Kit，对应 1-based #1；`PC 40` = GM Brush Kit，对应 1-based #41）。
- **位掩码编码**：`bit s = (1u << s)`，`s = 0..15` 对应 `1, 1e, 1&, 1a, 2, 2e, 2&, 2a, 3, 3e, 3&, 3a, 4, 4e, 4&, 4a`。

| 鼓谱 ID | Ch10 PC (0-based) | 奇小节底鼓 (`kick_mask_a`, GM 36) | 偶小节底鼓 (`kick_mask_b`, GM 36) | 主军鼓/回答 (`snare_mask`) | 鬼音 (`ghost_mask`) | 顶部计时 (`hat_mask`) | 开镲/重音 (`open_hat_mask`) | 脚镲 (`pedal_hat_mask`, GM 44) | 过门预设 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **GK-00A** (id 0) | PC 0 (Std) | `0x0041` (1, 2&) | `0x0441` (1, 2&, 3&) | `0x1010` (2, 4) · 主军鼓 Snare (GM 38) | `0x8000` (4a) · 边击/鬼音 Side-Stick (GM 37) | `0x1555` (1, 1&, 2, 2&, 3, 3&, 4) · 闭镲 Closed Hat (GM 42) | `0x0000` (无) · — | `0x0000` (无) | preset `0` |
| **GK-00B** (id 1) | PC 0 (Std) | `0x0041` (1, 2&) | `0x8441` (1, 2&, 3&, 4a) | `0x1010` (2, 4) · 边击/鬼音 Side-Stick (GM 37) | `0x0000` (无) · — | `0x1111` (1, 2, 3, 4) · 叮叮镲 Ride (GM 51) | `0x0000` (无) · — | `0x4040` (2&, 4&) | preset `0` |
| **GK-01A** (id 2) | PC 0 (Std) | `0x0041` (1, 2&) | `0x0441` (1, 2&, 3&) | `0x0100` (3) · 主军鼓 Snare (GM 38) | `0x0000` (无) · — | `0x5555` (1, 1&, 2, 2&, 3, 3&, 4, 4&) · 闭镲 Closed Hat (GM 42) | `0x0000` (无) · — | `0x0000` (无) | preset `1` |
| **GK-01B** (id 3) | PC 0 (Std) | `0x0001` (1) | `0x0041` (1, 2&) | `0x0100` (3) · 边击/鬼音 Side-Stick (GM 37) | `0x0000` (无) · — | `0x1111` (1, 2, 3, 4) · 叮叮镲 Ride (GM 51) | `0x0000` (无) · — | `0x1010` (2, 4) | preset `1` |
| **GK-02A** (id 4) | PC 0 (Std) | `0x0101` (1, 3) | `0x1111` (1, 2, 3, 4) | `0x4000` (4&) · 边击/鬼音 Side-Stick (GM 37) | `0x0040` (2&) · 边击/鬼音 Side-Stick (GM 37) | `0x5151` (1, 2, 2&, 3, 4, 4&) · 叮叮镲 Ride (GM 51) | `0x0000` (无) · — | `0x1010` (2, 4) | preset `2` |
| **GK-02B** (id 5) | PC 40 (Brush) | `0x0101` (1, 3) | `0x4101` (1, 3, 4&) | `0x1040` (2&, 4) · 钢刷扫圈 Brush Swirl (GM 40) | `0x4000` (4&) · 边击/鬼音 Side-Stick (GM 37) | `0x5151` (1, 2, 2&, 3, 4, 4&) · 闭镲 Closed Hat (GM 42) | `0x4000` (4&) · 开镲 Open Hat (GM 46) | `0x1010` (2, 4) | preset `2` |
| **GK-03A** (id 6) | PC 40 (Brush) | `0x0101` (1, 3) | `0x0101` (1, 3) | `0x5050` (2, 2&, 4, 4&) · 钢刷轻点 Brush Tap (GM 38) | `0x0000` (无) · — | `0x1111` (1, 2, 3, 4) · 钢刷扫圈 Brush Swirl (GM 40) | `0x0000` (无) · — | `0x1010` (2, 4) | preset `3` |
| **GK-03B** (id 7) | PC 40 (Brush) | `0x0101` (1, 3) | `0x0141` (1, 2&, 3) | `0x0410` (2, 3&) · 钢刷扫圈 Brush Swirl (GM 40) | `0x4000` (4&) · 边击/鬼音 Side-Stick (GM 37) | `0x1151` (1, 2, 2&, 3, 4) · 叮叮镲 Ride (GM 51) | `0x0000` (无) · — | `0x1010` (2, 4) | preset `3` |
| **GK-04A** (id 8) | PC 0 (Std) | `0x0441` (1, 2&, 3&) | `0x0409` (1, 1a, 3&) | `0x1010` (2, 4) · 主军鼓 Snare (GM 38) | `0x0080` (2a) · 边击/鬼音 Side-Stick (GM 37) | `0x5555` (1, 1&, 2, 2&, 3, 3&, 4, 4&) · 闭镲 Closed Hat (GM 42) | `0x4000` (4&) · 开镲 Open Hat (GM 46) | `0x0000` (无) | preset `4` |
| **GK-04B** (id 9) | PC 0 (Std) | `0x0401` (1, 3&) | `0x0449` (1, 1a, 2&, 3&) | `0x1010` (2, 4) · 边击/鬼音 Side-Stick (GM 37) | `0x0080` (2a) · 边击/鬼音 Side-Stick (GM 37) | `0x1511` (1, 2, 3, 3&, 4) · 叮叮镲 Ride (GM 51) | `0x0000` (无) · — | `0x1010` (2, 4) | preset `4` |
| **GK-05A** (id 10) | PC 0 (Std) | `0x0441` (1, 2&, 3&) | `0x8441` (1, 2&, 3&, 4a) | `0x0100` (3) · 主军鼓 Snare (GM 38) | `0x0080` (2a) · 边击/鬼音 Side-Stick (GM 37) | `0x5555` (1, 1&, 2, 2&, 3, 3&, 4, 4&) · 闭镲 Closed Hat (GM 42) | `0x4000` (4&) · 开镲 Open Hat (GM 46) | `0x0000` (无) | preset `5` |
| **GK-05B** (id 11) | PC 40 (Brush) | `0x0041` (1, 2&) | `0x8441` (1, 2&, 3&, 4a) | `0x0100` (3) · 边击/鬼音 Side-Stick (GM 37) | `0x0800` (3a) · 钢刷扫圈 Brush Swirl (GM 40) | `0x5151` (1, 2, 2&, 3, 4, 4&) · 叮叮镲 Ride (GM 51) | `0x0000` (无) · — | `0x1010` (2, 4) | preset `5` |
| **GK-06A** (id 12) | PC 0 (Std) | `0x0141` (1, 2&, 3) | `0x0141` (1, 2&, 3) | `0x1010` (2, 4) · 主军鼓 Snare (GM 38) | `0x0000` (无) · — | `0x5555` (1, 1&, 2, 2&, 3, 3&, 4, 4&) · 闭镲 Closed Hat (GM 42) | `0x0000` (无) · — | `0x0000` (无) | preset `6` |
| **GK-06B** (id 13) | PC 0 (Std) | `0x0041` (1, 2&) | `0x0141` (1, 2&, 3) | `0x1010` (2, 4) · 边击/鬼音 Side-Stick (GM 37) | `0x0000` (无) · — | `0x5111` (1, 2, 3, 4, 4&) · 闭镲 Closed Hat (GM 42) | `0x4000` (4&) · 开镲 Open Hat (GM 46) | `0x0000` (无) | preset `6` |
| **GK-07A** (id 14) | PC 0 (Std) | `0x0501` (1, 3, 3&) | `0x0141` (1, 2&, 3) | `0x1010` (2, 4) · 主军鼓 Snare (GM 38) | `0x0000` (无) · — | `0xFFFF` (1, 1e, 1&, 1a, 2, 2e, 2&, 2a, 3, 3e, 3&, 3a, 4, 4e, 4&, 4a) · 闭镲 Closed Hat (GM 42) | `0x4000` (4&) · 开镲 Open Hat (GM 46) | `0x0000` (无) | preset `7` |
| **GK-07B** (id 15) | PC 0 (Std) | `0x0141` (1, 2&, 3) | `0x0541` (1, 2&, 3, 3&) | `0x1010` (2, 4) · 主军鼓 Snare (GM 38) | `0x0000` (无) · — | `0x5555` (1, 1&, 2, 2&, 3, 3&, 4, 4&) · 叮叮镲 Ride (GM 51) | `0x0000` (无) · — | `0x1010` (2, 4) | preset `7` |
| **GK-08A** (id 16) | PC 0 (Std) | `0x0101` (1, 3) | `0x0101` (1, 3) | `0x1010` (2, 4) · 主军鼓 Snare (GM 38) | `0x0040` (2&) · 钢刷扫圈 Brush Swirl (GM 40) | `0x5555` (1, 1&, 2, 2&, 3, 3&, 4, 4&) · 闭镲 Closed Hat (GM 42) | `0x0000` (无) · — | `0x0000` (无) | preset `8` |
| **GK-08B** (id 17) | PC 40 (Brush) | `0x0001` (1) | `0x0101` (1, 3) | `0x1010` (2, 4) · 钢刷扫圈 Brush Swirl (GM 40) | `0x0000` (无) · — | `0x1111` (1, 2, 3, 4) · 叮叮镲 Ride (GM 51) | `0x0000` (无) · — | `0x1010` (2, 4) | preset `8` |
| **GK-09A** (id 18) | PC 0 (Std) | `0x0041` (1, 2&) | `0x1041` (1, 2&, 4) | `0x0100` (3) · 主军鼓 Snare (GM 38) | `0x0000` (无) · — | `0x0505` (1, 1&, 3, 3&) · 闭镲 Closed Hat (GM 42) | `0x0000` (无) · — | `0x0000` (无) | preset `8` |
| **GK-09B** (id 19) | PC 0 (Std) | `0x0041` (1, 2&) | `0x0141` (1, 2&, 3) | `0x0100` (3) · 边击/鬼音 Side-Stick (GM 37) | `0x0000` (无) · — | `0x0101` (1, 3) · 叮叮镲 Ride (GM 51) | `0x0000` (无) · — | `0x1000` (4) | preset `8` |

### 3.2 优先级、叠奏、触发条件与钢刷发声规范

#### A. 同格优先级与叠奏规则
1. **开镲覆盖闭镲**：同一格同时命中 `open_hat_mask` 与 `hat_mask` 时，**仅发射 `open_top_piece`**（力度 `68`，持时 `0.34B`），不发射 `top_piece`。
2. **Ride / 闭镲 / 钢刷床与左脚踏镲自由叠奏**：`pedal_hat_mask`（GM 44，力度 `62`，持时 `0.14B`）与 `hat_mask / open_hat_mask` 相互独立，允许同格同时发声（如 Jazz 2/4 拍 Ride + 脚镲、`GK-03A` 钢刷床 + 脚镲）。
3. **主军鼓覆盖鬼音**：同一格若同时命中 `snare_mask` 与 `ghost_mask`，仅发射 `snare_piece`。
4. **力度与持时基准**：
   - **底鼓（GM 36）**：持时 `0.38B`；Jazz（`AF_GROOVE_JAZZ`）为羽毛底鼓（拍头 `82`、其余 `68`）；其余风格拍头 `106`、`2& / 3&` 为 `98`、其余 `90`。
   - **主军鼓类**：`brush_tap`（2/4 拍力度 `68` 持时 `0.18B`，反拍力度 `54` 持时 `0.14B`）；`brush_swirl`（力度 `76`，持时 `0.42B`）；`pianosong / jazz_2feel / ghost_snare(边击)` 力度 `84` 持时 `0.32B`；其余常规军鼓第 3/4 拍（step 8/12）力度 `104`、第 2 拍（step 4）力度 `98`，持时 `0.32B`。
   - **顶部计时**：闭镲持时 `0.16B`，力度取 `hat_vel_curve[sub_idx]`；Ride 持时 `0.22B`，在 2/4 拍额外 `+6` 力度；`GK-03A` 钢刷床持时 `0.95B`，1/3 拍力度 `62`、2/4 拍力度 `54`。

#### B. Ghost、Fill 与 Crash 启用条件
- **Ghost（鬼音）**：
  - **奇数 16 分格（`step % 2 == 1`，即 `e / a`）**：属于风格核心摇摆骨架（如 `GK-04A/04B/05A` 的 `2a`、`GK-05B` 的 `3a`），**常规播放中强制常开**（不受 `ornament_prob` 开关影响）；力度 `52`（`brush_swirl` 为 `54`），持时 `0.14B`。
  - **`GK-00A` 第 15 格（`4a`）**：仅在**偶数小节**（`bar_index_0based % 2 == 1`）强制触发，奇数小节不触发。
  - **偶数 8 分格（`step % 2 == 0`）装饰性鬼音**（如 `GK-02A` 的 `2&`、`GK-02B/03B` 的 `4&`、`GK-08A` 的 `2&`）：当 `ornament_prob >= 0.25` 时触发，力度 `42`（`brush_swirl` 为 `48`），持时 `0.14B`。
- **Fill（过门）**：当 `drum_fill_enabled == true` 且 `(bar_1based % 4 == 0 || bar_1based == total_bars)` 时激活；该小节从 `fill_start_beat = 3.0`（第 4 拍）起截断常规 16 格循环，改由 `fill_preset (0..8)` 渲染。
- **Crash（吊镲 GM 49）**：仅当 `drum_fill_enabled == true`、当前小节是过门后第一小节（`bar_index_0based > 0 && bar_index_0based % 4 == 0`，即 Bar 5 / Bar 9 拍头），且 **仅限 Pop（`fill_preset == 6 || fill_preset == 7`）** 发射柔和 Crash（`0.0B`，持时 `1.40B`，力度 `68`）。其余 4 种风格全部干净落回拍头，无 Crash。

#### C. 钢刷奏法手部分工与 Standard Kit (`PC 0`) 实际发声对照

| 鼓谱 ID | Ch10 PC (0-based) | 计时手（右手/主床） | 扫/点手（左手/应答） | 扫刷持时与发力节拍 | 若误用 Standard Kit (`PC 0`) 实际发声 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **GK-03A** | **PC 40** (Brush) | **左手连续声床**：`brush_swirl` (GM 40) 仅在 `1, 2, 3, 4` 四分正拍重新发力，每拍持时 **0.95B** 形成平滑圆周扫圈（彻底停用 GM 42 闭镲） | **右手点拍**：`brush_tap` (GM 38) 敲 `2, 2&, 4, 4&` 摇摆；左脚 `2, 4` 踏镲 (GM 44) | 0.95B 长扫（1/3 拍 v62、2/4 拍 v54）；Tap 0.18B/0.14B | GM 40 变 **Electric Snare**，GM 38 变 **Acoustic Snare**（会彻底毁掉钢刷质感，必须切 PC 40） |
| **GK-02B** | **PC 40** (Brush) | **右手闭镲计时**：GM 42 走 `1, 2, 2&, 3, 4` + `4&` 开镲 (GM 46) + 左脚 `2, 4` 踏镲 | **左手刷答**：`brush_swirl` (GM 40) 在 `2&, 4` 做必选切分刷答 | 0.42B 短扫（v76） | GM 40 变 Electric Snare，破坏爵士刷答 |
| **GK-03B** | **PC 40** (Brush) | **右手 Ride 计时**：GM 51 走 `1, 2, 2&, 3, 4`（4& 留白）+ 左脚 `2, 4` 踏镲 | **左手刷答**：`brush_swirl` (GM 40) 仅在 `2, 3&` 轻扫对话 | 0.42B 短扫（v76） | GM 40 变 Electric Snare |
| **GK-05B** | **PC 40** (Brush) | **右手 Ride 计时**：GM 51 走 `1, 2, 2&, 3, 4, 4&` + 左脚 `2, 4` 踏镲 | 第 3 拍边击 (GM 37) 后，**`3a`** 用 `brush_swirl` (GM 40) 吐气应答 | 0.14B 呼吸尾音（v54） | GM 40 变 Electric Snare |
| **GK-08B** | **PC 40** (Brush) | **右手四分 Ride**：GM 51 走 `1, 2, 3, 4` + 左脚 `2, 4` 踏镲 | **左手 2/4 拍柔刷**：`brush_swirl` (GM 40) 轻抚第 2、4 拍 | 0.42B 柔扫（v76） | GM 40 变 Electric Snare |
| **GK-08A** *(审计备注)* | **PC 0** (Standard) | 右手 8 分闭镲 (GM 42) + 2/4 拍柔军鼓 (GM 38) | 仅当 `ornament_prob >= 0.25` 时 `2&` 触发 `ghost_piece=brush_swirl` (GM 40) | 0.14B（v48） | **当前 2.0 实际运行即在 PC 0 下发 GM 40 (Electric Snare v48)**，见 1.4 提案 C 与 5.5 硬件验收清单 |

### 3.3 全 20 套鼓谱乐队分工明细（Bass 跟奏 / 鼓手独踩 / Bass 独立脉冲 / Comp 避让与过门）

| 鼓谱 ID | Bass Feel | Bass 跟奏/锚点掩码 (`bass_follow_mask_a/b`) | 鼓手独踩底鼓 (`drum_only_kick_mask`，Bass 禁跟) | Bass 独立承担脉冲（无底鼓处） | Comp 右手建议落点 (`comp_pocket_a/b`) | Comp 避让拍位 / 左手适配 / 过门分工 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **GK-00A** | `kick_lock` | 奇 `0x0041` (1, 2&)<br>偶 `0x0441` (1, 2&, 3&) | 无 | 无（严格跟底鼓） | 奇: 1&(0.5), 2&(1.5), 3&(2.5), 4&(3.5)<br>偶: 1&(0.5), 2&(1.5), 3&(2.5), 4a(3.75) | 避让: 2(1), 4(3) · `drop_root_when_bass_on` · Bass拾音: 4a (3.75) · Fill: `clear_beat4` / `approach_4a` |
| **GK-00B** | `kick_lock` | 奇 `0x0041` (1, 2&)<br>偶 `0x0441` (1, 2&, 3&) | 奇: 无 / 偶: 4a (`0x8000`) | 无（严格跟底鼓） | 奇: 1&(0.5), 2&(1.5), 3&(2.5), 4&(3.5)<br>偶: 1&(0.5), 2&(1.5), 3&(2.5), 4a(3.75) | 避让: 2(1), 4(3) · `drop_root_when_bass_on` · Bass拾音: 4a (3.75) · Fill: `clear_beat4` / `approach_4a` |
| **GK-01A** | `kick_lock` | 奇 `0x0041` (1, 2&)<br>偶 `0x0441` (1, 2&, 3&) | 无 | 无（严格跟底鼓） | 奇: 1&(0.5), 2&(1.5), 4&(3.5)<br>偶: 2&(1.5), 3&(2.5) | 避让: 3(2) · `drop_root_when_bass_on` · Bass拾音: 4a (3.75) · Fill: `clear_beat4` / `approach_4a` |
| **GK-01B** | `kick_lock` | 奇 `0x0041` (1, 2&)<br>偶 `0x0441` (1, 2&, 3&) | 无 | 奇: 2& / 偶: 3& | 奇: 1&(0.5), 2&(1.5), 4&(3.5)<br>偶: 2&(1.5), 3&(2.5) | 避让: 3(2) · `drop_root_when_bass_on` · Bass拾音: 4a (3.75) · Fill: `clear_beat4` / `approach_4a` |
| **GK-02A** | `walking_4` | 奇 `0x1111` (1, 2, 3, 4)<br>偶 `0x1111` (1, 2, 3, 4) | 无 | 奇: 2, 4 / 偶: 无 | 奇: 1&(0.5), 2&(1.5), 4&(3.5)<br>偶: 1&(0.5), 3&(2.5) | 避让: 1(0), 3(2) · `shell_3_7_only` · Bass拾音: 4& (3.5) · Fill: `clear_beat4` / `walk_through_4` |
| **GK-02B** | `walking_4` | 奇 `0x1111` (1, 2, 3, 4)<br>偶 `0x1111` (1, 2, 3, 4) | 奇: 无 / 偶: 4& (`0x4000`) | 奇: 2, 4 / 偶: 2, 4 | 奇: 1&(0.5), 2&(1.5), 4&(3.5)<br>偶: 1&(0.5), 3&(2.5) | 避让: 1(0), 3(2) · `shell_3_7_only` · Bass拾音: 4& (3.5) · Fill: `clear_beat4` / `walk_through_4` |
| **GK-03A** | `two_feel` | 奇 `0x0101` (1, 3)<br>偶 `0x0101` (1, 3) | 无 | 无（严格跟底鼓） | 奇: 1&(0.5), 2&(1.5), 3&(2.5), 4&(3.5)<br>偶: 1&(0.5), 2&(1.5), 4(3) | 避让: 2(1), 4(3) · `shell_3_7_only` · Bass拾音: 4& (3.5) · Fill: `clear_beat4` / `hold_beat3` |
| **GK-03B** | `two_feel` | 奇 `0x0101` (1, 3)<br>偶 `0x0101` (1, 3) | 奇: 无 / 偶: 2& (`0x0040`) | 无（严格跟底鼓） | 奇: 1&(0.5), 2&(1.5), 3&(2.5), 4&(3.5)<br>偶: 1&(0.5), 2&(1.5), 4(3) | 避让: 2(1), 4(3) · `shell_3_7_only` · Bass拾音: 4& (3.5) · Fill: `clear_beat4` / `hold_beat3` |
| **GK-04A** | `kick_lock` | 奇 `0x0441` (1, 2&, 3&)<br>偶 `0x0409` (1, 1a, 3&) | 无 | 无（严格跟底鼓） | 奇: 1a(0.75), 2&(1.5), 3&(2.5), 4&(3.5)<br>偶: 1a(0.75), 2&(1.5), 3a(2.75) | 避让: 2(1), 4(3) · `drop_root_when_bass_on` · Bass拾音: 4a (3.75) · Fill: `clear_beat4` / `approach_4a` |
| **GK-04B** | `kick_lock` | 奇 `0x0401` (1, 3&)<br>偶 `0x0409` (1, 1a, 3&) | 奇: 无 / 偶: 2& (`0x0040`) | 无（严格跟底鼓） | 奇: 1a(0.75), 2&(1.5), 3&(2.5), 4&(3.5)<br>偶: 1a(0.75), 2&(1.5), 3a(2.75) | 避让: 2(1), 4(3) · `drop_root_when_bass_on` · Bass拾音: 4a (3.75) · Fill: `clear_beat4` / `approach_4a` |
| **GK-05A** | `kick_lock` | 奇 `0x0441` (1, 2&, 3&)<br>偶 `0x0441` (1, 2&, 3&) | 奇: 无 / 偶: 4a (`0x8000`) | 无（严格跟底鼓） | 奇: 1a(0.75), 2&(1.5), 4e(3.25)<br>偶: 2&(1.5), 3a(2.75), 4&(3.5) | 避让: 3(2) · `drop_root_when_bass_on` · Bass拾音: 4a (3.75) · Fill: `clear_beat4` / `approach_4a` |
| **GK-05B** | `kick_lock` | 奇 `0x0041` (1, 2&)<br>偶 `0x0441` (1, 2&, 3&) | 奇: 无 / 偶: 4a (`0x8000`) | 无（严格跟底鼓） | 奇: 1a(0.75), 2&(1.5), 4e(3.25)<br>偶: 2&(1.5), 3a(2.75), 4&(3.5) | 避让: 3(2) · `drop_root_when_bass_on` · Bass拾音: 4a (3.75) · Fill: `clear_beat4` / `approach_4a` |
| **GK-06A** | `root_5_pulse` | 奇 `0x0141` (1, 2&, 3)<br>偶 `0x0141` (1, 2&, 3) | 无 | 无（严格跟底鼓） | 奇: 1&(0.5), 2&(1.5), 3&(2.5), 4&(3.5)<br>偶: 1&(0.5), 2&(1.5), 3&(2.5) | 避让: 4&(3.5) · `wide_tenth_light_root` · Bass拾音: 4& (3.5) · Fill: `clear_beat4` / `approach_4a` |
| **GK-06B** | `root_5_pulse` | 奇 `0x0041` (1, 2&)<br>偶 `0x0141` (1, 2&, 3) | 无 | 无（严格跟底鼓） | 奇: 1&(0.5), 2&(1.5), 3&(2.5), 4&(3.5)<br>偶: 1&(0.5), 2&(1.5), 3&(2.5) | 避让: 4&(3.5) · `wide_tenth_light_root` · Bass拾音: 4& (3.5) · Fill: `clear_beat4` / `approach_4a` |
| **GK-07A** | `root_5_pulse` | 奇 `0x0501` (1, 3, 3&)<br>偶 `0x0141` (1, 2&, 3) | 无 | 无（严格跟底鼓） | 奇: 1a(0.75), 2a(1.75), 3&(2.5), 4&(3.5)<br>偶: 1a(0.75), 2a(1.75), 3a(2.75) | 避让: 2(1), 4(3) · `wide_tenth_light_root` · Bass拾音: 4a (3.75) · Fill: `clear_beat4` / `approach_4a` |
| **GK-07B** | `root_5_pulse` | 奇 `0x0141` (1, 2&, 3)<br>偶 `0x0141` (1, 2&, 3) | 奇: 无 / 偶: 3& (`0x0400`) | 无（严格跟底鼓） | 奇: 1a(0.75), 2a(1.75), 3&(2.5), 4&(3.5)<br>偶: 1a(0.75), 2a(1.75), 3a(2.75) | 避让: 2(1), 4(3) · `wide_tenth_light_root` · Bass拾音: 4a (3.75) · Fill: `clear_beat4` / `approach_4a` |
| **GK-08A** | `pedal_ballad` | 奇 `0x0101` (1, 3)<br>偶 `0x0101` (1, 3) | 无 | 无（严格跟底鼓） | 奇: 1&(0.5), 3(2), 3&(2.5), 4&(3.5)<br>偶: 1&(0.5), 2&(1.5), 3&(2.5) | 避让: 4&(3.5) · `wide_tenth_light_root` · Bass拾音: 无 · Fill: `solo_piano_turnaround` / `hold_beat3` |
| **GK-08B** | `pedal_ballad` | 奇 `0x0101` (1, 3)<br>偶 `0x0101` (1, 3) | 无 | 奇: 3 / 偶: 无 | 奇: 1&(0.5), 3(2), 3&(2.5), 4&(3.5)<br>偶: 1&(0.5), 2&(1.5), 3&(2.5) | 避让: 4&(3.5) · `wide_tenth_light_root` · Bass拾音: 无 · Fill: `solo_piano_turnaround` / `hold_beat3` |
| **GK-09A** | `pedal_ballad` | 奇 `0x0041` (1, 2&)<br>偶 `0x0041` (1, 2&) | 奇: 无 / 偶: 4 (`0x1000`) | 无（严格跟底鼓） | 奇: 1a(0.75), 2&(1.5), 3a(2.75), 4&(3.5)<br>偶: 2&(1.5), 3a(2.75) | 避让: 3(2) · `wide_tenth_light_root` · Bass拾音: 无 · Fill: `solo_piano_turnaround` / `rest_beat4` |
| **GK-09B** | `pedal_ballad` | 奇 `0x0041` (1, 2&)<br>偶 `0x0041` (1, 2&) | 奇: 无 / 偶: 3 (`0x0100`) | 无（严格跟底鼓） | 奇: 1a(0.75), 2&(1.5), 3a(2.75), 4&(3.5)<br>偶: 2&(1.5), 3a(2.75) | 避让: 3(2) · `wide_tenth_light_root` · Bass拾音: 无 · Fill: `solo_piano_turnaround` / `rest_beat4` |

### 3.4 踩镲力度曲线、微延与默认混音参考（含 Pianosong 无鼓模式）

- **声部默认力度倍率**：2.0 引擎内各声部默认倍率均为 **`1.0`**（无隐藏缩放）；宿主动平衡可直接参考下表 GM128 CC7 / CC11 混音配置。
- **Pianosong（`GK-08 / GK-09`）整曲无鼓（`drums_enabled = false`）规则**：当关闭鼓组时，宿主**不得丢弃或切换 `AfGrooveContractV2`**；Bass 与 Comp 仍完全沿用同一合同的 50% 直拍时钟、`bass_follow_mask_a/b`（`GK-08` 守 `1, 3`；`GK-09` 守 `1, 2&`）、`rh_layback_beats`（`0.016B / 0.024B`）及 `comp_fill_action = AF_COMP_FILL_SOLO_PIANO_TURNAROUND`，确保“有鼓”与“无鼓”间热切换零拍位跳变。

| 合同 | `hat_vel_curve[4]` (`正/反/e/a`) | RH Layback | Snare Layback | Bass Pocket | Drum GM128 CC 参考 | Piano GM128 CC 参考 | Bass 安全音域 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GK-00 (`AF_GROOVE_BOOMBAP`) | [78, 52, 46, 54] | 0.028B | 0.008B | 0.004B | Drum CC7=112 / CC72=38 / CC74=58 / CC91=10 | Piano CC7=100 / Duck CC11≥88 | MIDI 33..50 |
| GK-01 (`AF_GROOVE_LOFI_HALFTIME`) | [68, 46, 42, 46] | 0.022B | 0.010B | 0.004B | Drum CC7=104 / CC72=36 / CC74=48 / CC91=12 | Piano CC7=98 / Duck CC11≥90 | MIDI 33..50 |
| GK-02 (`AF_GROOVE_JAZZ`) | [72, 62, 48, 56] | 0.015B | 0.005B | 0.000B | Drum CC7=102 / CC72=56 / CC74=76 / CC91=18 | Piano CC7=104 / Duck CC11≥106 | MIDI 36..55 |
| GK-03 (`AF_GROOVE_JAZZ_2FEEL`) | [66, 52, 44, 48] | 0.018B | 0.000B | 0.000B | Drum CC7=100 / CC72=46 / CC74=72 / CC91=16 | Piano CC7=104 / Duck CC11≥98 | MIDI 36..54 |
| GK-04 (`AF_GROOVE_RNB`) | [74, 52, 44, 58] | 0.022B | 0.014B | 0.006B | Drum CC7=110 / CC72=40 / CC74=64 / CC91=8 | Piano CC7=102 / Duck CC11≥86 | MIDI 33..50 |
| GK-05 (`AF_GROOVE_RNB_HALFTIME`) | [70, 50, 42, 52] | 0.030B | 0.012B | 0.006B | Drum CC7=106 / CC72=46 / CC74=62 / CC91=16 | Piano CC7=102 / Duck CC11≥92 | MIDI 33..50 |
| GK-06 (`AF_GROOVE_POP`) | [74, 52, 46, 50] | 0.008B | 0.000B | 0.000B | Drum CC7=108 / CC72=48 / CC74=88 / CC91=14 | Piano CC7=104 / Duck CC11≥94 | MIDI 36..52 |
| GK-07 (`AF_GROOVE_POP_16TH_BALLAD`) | [76, 60, 44, 48] | 0.012B | 0.000B | 0.000B | Drum CC7=108 / CC72=46 / CC74=90 / CC91=18 | Piano CC7=106 / Duck CC11≥94 | MIDI 36..52 |
| GK-08 (`AF_GROOVE_PIANOSONG`) | [66, 48, 42, 46] | 0.016B | 0.004B | 0.000B | Drum CC7=94 / CC72=54 / CC74=70 / CC91=20 | Piano CC7=110 / Duck CC11≥104 | MIDI 36..52 |
| GK-09 (`AF_GROOVE_PIANOSONG_CINEMATIC`) | [68, 50, 42, 52] | 0.024B | 0.008B | 0.000B | Drum CC7=98 / CC72=58 / CC74=74 / CC91=26 | Piano CC7=110 / Duck CC11≥100 | MIDI 33..50 |

---

## 四、用谱面证明五种风格能听出区别

### 4.1 全部 20 套鼓谱的“决定性辨识瞬间”

| 鼓谱 ID | 辨识瞬间（小节 + 拍位） | 鼓件/休止机制 | 听感特征（验收锚点） |
| :--- | :--- | :--- | :--- |
| **GK-00A** | Bar 1 第 3 拍全空 + Bar 2 4a (3.814B) | 8分闭镲在 4& 干切停音 (`0x1555`)，偶小节 4a 给出 62% 摇摆弱击 (+43ms @ 84 BPM) | MPC 切片抽吸感，每两小节一次拖曳回弹，绝不像平直 8 分 |
| **GK-00B** | Bar 1/2 2& & 4& 左脚踏镲 + Bar 2 4a 独踩 | 右手四分 Ride 稳敲正拍当尺子，左脚 2&/4& 摇摆踏镲 (1.62/3.62B) + 偶小节 4a 鼓手独踩底鼓 | J Dilla 疏朗正拍与摇摆下盘的错位拉扯感 |
| **GK-01A** | Bar 1/2 第 3 拍主军鼓 + Bar 4 第 4 拍留白 | 54% 轻微 8 分微摇，第 3 拍浑厚半速军鼓，第 4 小节停鼓仅 4a 轻挑 | Nujabes 磁带慢放呼吸感，过门不抢第 3 拍重心 |
| **GK-01B** | Bar 1 仅第 1 拍单底鼓 + 第 3 拍边击 | 四分 Ride + 2/4 脚镲 + 奇小节仅落第 1 拍单底鼓（Bass 仍独立托住 2&） | 雨夜极简松弛，低频留白极宽 |
| **GK-02A** | Bar 1/2 2& & 4& (1.6667B / 3.6667B) | 真 2/3 三连 Spang-a-Lang Ride + 2/4 脚镲 + 羽毛底鼓（奇 1/3、偶 1/2/3/4）+ 4& 左手边击 | 标准四拍 Walking 爵士推进，脚镲咬死 2/4 |
| **GK-02B** | Bar 1/2 2& & 4 左手钢刷 + Bar 2 4& 独踩 | 显式切 PC 40：右手闭镲计时（4& 轻开镲），左手 Brush Swirl 在 2& 与第 4 拍必选切分应答 | 清晰听出“镲计时、刷回答”的经典 Philly Joe 质感 |
| **GK-03A** | Bar 1/2 全小节 1/2/3/4 连续扫圈 + 2/2&/4/4& 轻点 | PC 40 彻底停用 42 闭镲；左手 Brush Swirl 0.95B 四分长扫铺床，右手 Brush Tap 62% 摇摆点拍 | 丝绸般沙沙刷声床，无闭镲“嚓嚓”机关枪感，典型二拍室内乐 |
| **GK-03B** | Bar 1/2 3& 钢刷 + Bar 2 2& 独踩底鼓 | PC 40：右手舒展 Ride 缺省 4& 留白，左手钢刷只在 2 与 3& 轻答，偶小节 2& 冷爵士底鼓切分 | Ahmad Jamal 式大量留白与对话呼吸 |
| **GK-04A** | Bar 1 2a 鬼音 (1.797B) + Bar 2 1a 独踩 (0.790B) | 58% 16 分摇摆：第 1 小节 1/2&/3& 满重心+4&开镲叹息，第 2 小节 1a 十六分后仰独踩 | Neo-Soul 黏滞灵魂袋，第 1 小节重心与 Lo-fi 00A 截然不同 |
| **GK-04B** | Bar 1/2 3& 补镲 Ride + 2a 边击鬼音 | Ride 疏朗 1/2/3/3&/4 + 2/4 边击 + 2/4 脚镲 + 偶小节 2& 鼓手独踩底鼓 | 深夜温暖电钢配器感，比 04A 更私密克制 |
| **GK-05A** | Bar 1/2 2a 鬼音 (1.786B) -> Beat 3 延迟军鼓 + Bar 2 4a 独踩 | 56% 16 分慢摇：干净 8 分闭镲 + 4& 开镲，2a 弱击引爆第 3 拍半速军鼓，偶小节 4a 独踩收尾 | 地道 Slow Jam 拖曳感，每小节都有清晰 16 分摇摆参照点 |
| **GK-05B** | Bar 1/2 Beat 3 边击 -> 3a 钢刷呼吸 (2.786B) | PC 40：疏朗 6 点 Ride + 第 3 拍边击后在 3a 吐出一口钢刷叹息，偶小节 4a 独踩 | 福音慢板空灵感，和声呼吸与刷声尾巴自然交融 |
| **GK-06A** | Bar 1/2 1/2&/3 平直底鼓 + Bar 4 4& 中嗵 -> Bar 5 Crash | 50% 平直 8 分闭镲 + 2/4 清脆满军鼓 + 唯一带 Crash 的标准流行副歌结构 | 录音室流行金曲标准骨架，稳健不晃 |
| **GK-06B** | Bar 1/2 四分闭镲 + 4& 轻吸开镲 + 2/4 边击 | 闭镲减半至 1/2/3/4 正拍（仅 4& 开镲衔接），军鼓退为 Side-Stick 边击 | 标准华语/欧美流行主歌收束感，为人声/主旋律让路 |
| **GK-07A** | Bar 1/2 全 16 分动态闭镲 + Bar 4 线性拆解过门 | 50% 纯平直 16 分闭镲 (`[76,60,44,48]` 动态起伏) + 4& 开镲 + Bar 4 `4军->4e空->4&高嗵->4a中嗵` | 大抒情副歌绵密推进感，过门不拥堵且精准引爆 Bar 5 Crash |
| **GK-07B** | Bar 1/2 开阔 8 分 Ride + Bar 2 3& 鼓手独踩 | Ride 全 8 分铺满高频 + 2/4 脚镲 + 偶小节 3& 鼓手独踩底鼓推进副歌高潮 | Adele 式宽阔副歌冲刺感，高音区比 07A 更明亮开敞 |
| **GK-08A** | Bar 1/2 极简 1/3 底鼓 + Bar 4 第 4 拍全静默 | 50% 平直 8 分轻闭镲 + 1/3 稳健底鼓 + 第 4 小节第 4 拍彻底留白交给独奏钢琴 | 克制原声室内乐托底，绝不喧宾夺主 |
| **GK-08B** | Bar 1 仅第 1 拍单底鼓 + 2/4 钢刷轻抚 | PC 40：四分 Ride + 2/4 钢刷 (0.42B) 与脚镲，奇小节底鼓如大提琴拨弦仅落拍头 | 坂本龙一式禅意空间感，钢琴余韵完全通透 |
| **GK-09A** | Bar 1/2 第 2/4 拍踩镲全空 (`0x0505`) + Bar 2 第 4 拍独踩 | 50% 平直：闭镲仅轻托 1/1& 与 3/3&，第 2、4 拍敢于完全空拍，第 4 小节尾拍静止 | 新海诚电影感呼吸心跳，与 R&B 05A 即使同 70 BPM 也一眼听出是抒情钢琴曲 |
| **GK-09B** | Bar 1/2 二分 Ride (仅 1、3 拍) + 第 4 拍孤立脚镲 | 50% 平直：Ride 只敲 1、3 拍二分音符，第 3 拍空灵边击，左脚仅在第 4 拍收一声踏镲 | Max Richter 宽银幕电影配乐纵深感，极度稀疏留白 |

### 4.2 逐条正面回应此前的 3 项审校核心问题

1. **Lo-fi 的摇摆由谁承担？**
   - **`GK-00A`**：已从“无 16 分击打的虚标 62% 16 分摇摆”彻底重构为 **真实 62% 8 分摇摆（`AF_GRID_EIGHTH, 0.62`）**。不仅所有 8 分闭镲反拍（`1&, 2&, 3&`）与底鼓 `2&, 3&` 全部晚到 `.62B`（84 BPM 下晚 **+85.7ms**），且偶小节新增的 **`4a` 鬼音（step 15）** 经分段线性插值落于 **`3.8140B`**（仅摇摆已晚 **+42.9ms**，再加 2.9ms 半量军鼓后仰），同时闭镲在 `4&` 干切停音（`0x1555`），一耳即辨 MPC 3000 摇摆。
   - **`GK-00B`**：右手保留疏朗四分 Ride（`1, 2, 3, 4` 正拍作参照尺），摇摆明确交由 **左脚 `2& / 4&` 踏镲（`1.62B / 3.62B`）+ 底鼓 `2& / 3&` + 偶小节 `4a` 鼓手独踩（`3.81B`）** 共同承担。
2. **R&B Slow Jam（`GK-05`）的松弛来自哪里？**
   - 2.0 已删去此前“64% + Triplet Pocket 却无三连击打”的矛盾文案，明确定型为 **56% 慢速 16 分摇摆 Slow Jam**。松弛感有 3 处实谱支撑：
     1. **`GK-05A` 每小节必选 `2a` 前导鬼音**（`1.7860B`，68 BPM 下晚 **+31.8ms**）紧贴推入 **第 3 拍 +0.012B (+10.6ms) 延迟主军鼓**；
     2. **偶小节 `4a` 鼓手独踩底鼓**（`3.7800B`，晚 **+26.5ms**），Bass 明确不跟（`drum_only_kick_mask_b = 0x8000`）；
     3. **`GK-05B` 在第 3 拍边击后给出 `3a` 钢刷呼吸应答**（`2.7860B`），且 Bar 4 改用 `FILL_RNB_HALFTIME_SWELL`（第 4 拍不砸主军鼓，仅鬼音+4&开镲+4a底鼓）。
3. **Jazz 的持续声床与 4-Feel / 2-Feel 如何彻底分工？**
   - **持续钢刷声床（`GK-03A`）**：显式切换 Ch10 **PC 40 (Brush Kit)** 并彻底清零 GM 42 闭镲；左手用 `brush_swirl`（GM 40）仅在 1/2/3/4 正拍以 **0.95B 持时**维持连绵圆周刷床（绝无 8 分重触发抽气），右手 `brush_tap`（GM 38）敲出 `2, 2&, 4, 4&` 62% 摇摆点拍。
   - **镲计时 + 刷回答（`GK-02B`）**：右手 GM 42 闭镲走 Spang-a-Lang + `4&` 开镲，左手钢刷仅在 `2&, 4` 切分应答（关闭幽灵音依然存在）。
   - **4-Feel vs 2-Feel 分工**：`GK-02` 为 **66.7% (2/3) 真三连 + Bass 四拍 Walking（`0x1111`）+ 羽毛底鼓**；`GK-03` 为 **62% 轻摇 + Bass 二拍 Half-Note（`0x0101`）+ 1/3 底鼓**，节奏密度、摆幅与低音脉动全部拉开。

### 4.3 同速盲测对照（验证去掉速度差异后依然一耳区分）

#### 对照 1：`Lo-fi 00A` vs `R&B 04A`（拉齐至 **80 BPM**，仅鼓 + Bass）

- **`GK-00A @ 80 BPM`（62% 8 分摇摆）**：
  - Bar 1: Kick=[0.000B(0t), 1.620B(778t)] | Sn/Gh=[Sn@1.008B(484t), Sn@3.008B(1444t)] | Hat=[CH@0.000B, CH@0.620B, CH@1.000B, CH@1.620B, CH@2.000B, CH@2.620B, CH@3.000B]
  - Bar 2: Kick=[0.000B(0t), 1.620B(778t), 2.620B(1258t)] | Sn/Gh=[Sn@1.008B(484t), Sn@3.008B(1444t), Gh@3.814B(1831t)] | Hat=[CH@0.000B, CH@0.620B, CH@1.000B, CH@1.620B, CH@2.000B, CH@2.620B, CH@3.000B]
- **`GK-04A @ 80 BPM`（58% 16 分摇摆）**：
  - Bar 1: Kick=[0.000B(0t), 1.500B(720t), 2.500B(1200t)] | Sn/Gh=[Sn@1.014B(487t), Gh@1.797B(863t), Sn@3.014B(1447t)] | Hat=[CH@0.000B, CH@0.500B, CH@1.000B, CH@1.500B, CH@2.000B, CH@2.500B, CH@3.000B, OH@3.500B]
  - Bar 2: Kick=[0.000B(0t), 0.790B(379t), 2.500B(1200t)] | Sn/Gh=[Sn@1.014B(487t), Gh@1.797B(863t), Sn@3.014B(1447t)] | Hat=[CH@0.000B, CH@0.500B, CH@1.000B, CH@1.500B, CH@2.000B, CH@2.500B, CH@3.000B, OH@3.500B]
- **第 1 小节即立分胜负的 4 处差异**：
  1. **重心与底鼓**：`00A` Bar 1 只有 `1, 2&`（第 3 拍后半完全留空），`04A` Bar 1 稳踩 `1, 2&, 3&`；
  2. **摇摆维度**：`00A` 全部 8 分闭镲反拍晚至 `.62B`（480 PPQ = 298 / 778 / 1258），`04A` 8 分闭镲全直（240 / 720 / 1200），摇摆落在 **`2a` 鬼音（863t）与 Bar 2 `1a` 底鼓（379t）**；
  3. **尾拍呼吸**：`00A` 在 `4&` 闭镲干切休止，`04A` 在 `4&` 亮出开镲叹息；
  4. **军鼓后仰差**：同 80 BPM 下 `00A` 军鼓后仰 `6.0ms`（`0.008B`），`04A` 为 `10.5ms`（`0.014B`），相差近 1 倍。

#### 对照 2：`R&B 05A` vs `Pianosong 09A`（拉齐至 **70 BPM**，仅鼓 + Bass）

- **`GK-05A @ 70 BPM`（56% 16 分慢摇）**：
  - Bar 1: Kick=[0.000B(0t), 1.500B(720t), 2.500B(1200t)] | Sn/Gh=[Gh@1.786B(857t), Sn@2.012B(966t)] | Hat=[CH@0.000B, CH@0.500B, CH@1.000B, CH@1.500B, CH@2.000B, CH@2.500B, CH@3.000B, OH@3.500B]
  - Bar 2: Kick=[0.000B(0t), 1.500B(720t), 2.500B(1200t), 3.780B(1814t)] | Sn/Gh=[Gh@1.786B(857t), Sn@2.012B(966t)] | Hat=[CH@0.000B, CH@0.500B, CH@1.000B, CH@1.500B, CH@2.000B, CH@2.500B, CH@3.000B, OH@3.500B]
- **`GK-09A @ 70 BPM`（50% 纯平直呼吸心跳）**：
  - Bar 1: Kick=[0.000B(0t), 1.500B(720t)] | Sn/Gh=[Sn@2.008B(964t)] | Hat=[CH@0.000B, CH@0.500B, CH@2.000B, CH@2.500B]
  - Bar 2: Kick=[0.000B(0t), 1.500B(720t), 3.000B(1440t)] | Sn/Gh=[Sn@2.008B(964t)] | Hat=[CH@0.000B, CH@0.500B, CH@2.000B, CH@2.500B]
- **同速下绝不会听成“同一慢鼓换音色”的 4 处差异**：
  1. **踩镲密度**：`05A` 连续 8 分闭镲 + `4&` 开镲，`09A` 只在 `1, 1&, 3, 3&` 轻托心跳，**第 2 拍与第 4 拍踩镲彻底留空**；
  2. **16 分摇摆互答**：`05A` 有 `2a` 摇摆鬼音（857t）与偶小节 `4a` 独踩底鼓（1814t），`09A` 零鬼音、全平直（偶小节仅第 4 拍正拍 1440t 轻轻落一颗心跳底鼓）；
  3. **Bass 空间**：`05A` Bass 锁 `1, 2&, 3&` 与鼓组互答，`09A` Bass 退守 `1, 2&` 长踏板把整条后半小节让给钢琴抒情旋律；
  4. **第 4 小节尾拍**：`05A` 走半速开镲渐强过门，`09A` 第 4 拍鼓组完全静止。

### 4.4 五种风格（全部 9 类过门）`Bar 4 Beat 4 → Bar 5 Beat 1` 接缝实测表

| 风格 · 代表鼓谱 | 过门原型 (`fill_archetype`) | Bar 4 第 4 拍 (3.00..3.96B) 实发事件 | Bar 5 第 1 拍 (0.00B) 落点 | Comp & Bass 协同动作 |
| :--- | :--- | :--- | :--- | :--- |
| Lo-fi · **GK-00A** (preset `0`) | `FILL_LOFI_CHOP_2_4` | 主军鼓(GM38)@3.008B[v92] + 底鼓(GM36)@3.810B[v86] + 边击/鬼音(GM37)@3.810B[v56] | 闭镲(GM42)@0.000B[v78] + 底鼓(GM36)@0.000B[v106] | Comp: `clear_beat4` · Bass: `approach_4a` |
| Lo-fi · **GK-01A** (preset `1`) | `FILL_LOFI_HALFTIME_DROP` | 底鼓(GM36)@3.770B[v82] + 边击/鬼音(GM37)@3.775B[v46] | 闭镲(GM42)@0.000B[v68] + 底鼓(GM36)@0.000B[v106] | Comp: `clear_beat4` · Bass: `approach_4a` |
| Jazz · **GK-02A** (preset `2`) | `FILL_JAZZ_4FEEL_COMP` | 叮叮镲(GM51)@3.000B[v76] + 脚镲(GM44)@3.000B[v62] + 叮叮镲(GM51)@3.667B[v62] + 边击/鬼音(GM37)@3.667B[v74] | 叮叮镲(GM51)@0.000B[v72] + 底鼓(GM36)@0.000B[v82] | Comp: `clear_beat4` · Bass: `walk_through_4` |
| Jazz · **GK-03A** (preset `3`) | `FILL_JAZZ_2FEEL_BRUSH` | 钢刷扫圈(GM40)@3.000B[v58] + 脚镲(GM44)@3.000B[v58] + 钢刷轻点(GM38)@3.620B[v62] | 钢刷扫圈(GM40)@0.000B[v62] + 底鼓(GM36)@0.000B[v106] | Comp: `clear_beat4` · Bass: `hold_beat3` |
| R&B · **GK-04A** (preset `4`) | `FILL_RNB_LINEAR_POCKET` | 主军鼓(GM38)@3.014B[v96] + 边击/鬼音(GM37)@3.297B[v48] + 底鼓(GM36)@3.790B[v88] | 闭镲(GM42)@0.000B[v74] + 底鼓(GM36)@0.000B[v106] | Comp: `clear_beat4` · Bass: `approach_4a` |
| R&B · **GK-05A** (preset `5`) | `FILL_RNB_HALFTIME_SWELL` | 边击/鬼音(GM37)@3.006B[v48] + 开镲(GM46)@3.500B[v64] + 底鼓(GM36)@3.780B[v84] | 闭镲(GM42)@0.000B[v70] + 底鼓(GM36)@0.000B[v106] | Comp: `clear_beat4` · Bass: `approach_4a` |
| Pop · **GK-06A** (preset `6`) | `FILL_POP_8TH_TOM` | 主军鼓(GM38)@3.000B[v94] + 中嗵(GM45)@3.500B[v86] | 吊镲(GM49)@0.000B[v68] + 闭镲(GM42)@0.000B[v74] + 底鼓(GM36)@0.000B[v106] | Comp: `clear_beat4` · Bass: `approach_4a` |
| Pop · **GK-07A** (preset `7`) | `FILL_POP_16TH_LINEAR` | 主军鼓(GM38)@3.000B[v94] + 高嗵(GM48)@3.500B[v82] + 中嗵(GM45)@3.750B[v90] | 吊镲(GM49)@0.000B[v68] + 闭镲(GM42)@0.000B[v76] + 底鼓(GM36)@0.000B[v106] | Comp: `clear_beat4` · Bass: `approach_4a` |
| Pianosong · **GK-09A** (preset `8`) | `FILL_PIANO_NEGATIVE_SPACE` | **全静默留白（Negative Space）** | 闭镲(GM42)@0.000B[v68] + 底鼓(GM36)@0.000B[v106] | Comp: `solo_piano_turnaround` · Bass: `rest_beat4` |

---

## 五、可直接核对的 GNU C17 代码块与 2.0 实跑参考事件表

### 5.1 独立 GNU C17 头文件、实现与自检单测（ESP32-S3 `.rodata` / 零 `malloc`）

#### 1) `auraflow_groove_v2.h`

```c
/* auraflow_groove_v2.h — AuraFlow Engine (AFE) GrooveContract 2.0 & 20-Kit Drum Spec
 * Target: ESP32-S3 (ESP-IDF / Xtensa LX7, Flash .rodata, zero heap allocation) & Host GCC
 * Standard: GNU C17 (-std=gnu17 -O2 -Wall -Wextra -Werror)
 * Generated directly from live AuraFlow 2.0 single-source definitions.
 */
#ifndef AURAFLOW_GROOVE_V2_H
#define AURAFLOW_GROOVE_V2_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#if defined(ESP_PLATFORM)
#define AF_RODATA __attribute__((section(".rodata.af_groove")))
#else
#define AF_RODATA
#endif

#define AF_GROOVE_COUNT            10u
#define AF_DRUM_KIT_COUNT          20u
#define AF_STEPS_PER_BAR           16u
#define AF_REF_PPQN_96             96u
#define AF_REF_PPQN_480            480u
/* Peak measured across all 20 kits x 8 bars = 22 events/bar (GK-07A Bar 5).
 * 32-slot caller-provided buffer fits every bar with headroom and zero malloc. */
#define AF_DRUM_MAX_EVENTS_PER_BAR 32u

typedef enum {
    AF_GROOVE_BOOMBAP = 0,          /* GK-00: Lo-fi Boom Bap (62% 8th) */
    AF_GROOVE_LOFI_HALFTIME,        /* GK-01: Lo-fi Half-time (54% 8th) */
    AF_GROOVE_JAZZ,                 /* GK-02: Jazz 4-Feel Walking Swing (66.7% 8th) */
    AF_GROOVE_JAZZ_2FEEL,           /* GK-03: Jazz 2-Feel Piano Trio (62% 8th; legacy TS key: jazz_bossa) */
    AF_GROOVE_RNB,                  /* GK-04: R&B Neo-Soul (58% 16th) */
    AF_GROOVE_RNB_HALFTIME,         /* GK-05: R&B Slow Jam (56% 16th) */
    AF_GROOVE_POP,                  /* GK-06: Pop Studio Straight (50% 8th) */
    AF_GROOVE_POP_16TH_BALLAD,      /* GK-07: Pop 16th Ballad Chorus (50% 16th) */
    AF_GROOVE_PIANOSONG,            /* GK-08: Pianosong Lyrical (50% 8th, drumless allowed) */
    AF_GROOVE_PIANOSONG_CINEMATIC   /* GK-09: Pianosong Cinematic Half-time (50% 16th, drumless allowed) */
} AfGrooveId;

typedef enum {
    AF_GRID_EIGHTH = 0,
    AF_GRID_SIXTEENTH = 1
} AfGridMode;

typedef enum {
    AF_ROLE_LH = 0,
    AF_ROLE_RH,
    AF_ROLE_BASS,
    AF_ROLE_DRUM_KICK,
    AF_ROLE_DRUM_SNARE,
    AF_ROLE_DRUM_GHOST
} AfTimingRole;

typedef enum {
    AF_BASS_FEEL_KICK_LOCK = 0,
    AF_BASS_FEEL_WALKING_4,
    AF_BASS_FEEL_TWO_FEEL,
    AF_BASS_FEEL_ROOT_5_PULSE,
    AF_BASS_FEEL_PEDAL_BALLAD
} AfBassFeelMode;

typedef enum {
    AF_COMP_LH_KEEP_BASS_LOCK = 0,
    AF_COMP_LH_DROP_ROOT_WHEN_BASS_ON,
    AF_COMP_LH_SHELL_3_7_ONLY,
    AF_COMP_LH_WIDE_TENTH_LIGHT_ROOT
} AfCompLhAdaptMode;

typedef enum {
    AF_FILL_LOFI_CHOP_2_4 = 0,
    AF_FILL_LOFI_HALFTIME_DROP = 1,
    AF_FILL_JAZZ_4FEEL_COMP = 2,
    AF_FILL_JAZZ_2FEEL_BRUSH = 3,
    AF_FILL_RNB_LINEAR_POCKET = 4,
    AF_FILL_RNB_HALFTIME_SWELL = 5,
    AF_FILL_POP_8TH_TOM = 6,
    AF_FILL_POP_16TH_LINEAR = 7,
    AF_FILL_PIANO_NEGATIVE_SPACE = 8
} AfFillArchetypeId;

typedef enum {
    AF_COMP_FILL_CLEAR_BEAT4 = 0,
    AF_COMP_FILL_HOLD_PAD_THROUGH = 1,
    AF_COMP_FILL_SOLO_PIANO_TURNAROUND = 2
} AfCompFillAction;

typedef enum {
    AF_BASS_FILL_APPROACH_4A = 0,
    AF_BASS_FILL_WALK_THROUGH_4 = 1,
    AF_BASS_FILL_HOLD_BEAT3 = 2,
    AF_BASS_FILL_REST_BEAT4 = 3
} AfBassFillAction;

typedef enum {
    AF_DRUM_KICK = 0,        /* GM 36: Acoustic Bass Drum */
    AF_DRUM_SNARE,           /* GM 38: Acoustic Snare */
    AF_DRUM_GHOST_SNARE,     /* GM 37: Side Stick / Rim Click / Ghost */
    AF_DRUM_CLOSED_HAT,      /* GM 42: Closed Hi-Hat */
    AF_DRUM_OPEN_HAT,        /* GM 46: Open Hi-Hat */
    AF_DRUM_RIDE,            /* GM 51: Ride Cymbal 1 */
    AF_DRUM_PEDAL_HAT,       /* GM 44: Pedal Hi-Hat */
    AF_DRUM_BRUSH_TAP,       /* GM 38 under Ch10 PC 40 (0-based): Brush Tap */
    AF_DRUM_BRUSH_SWIRL,     /* GM 40 under Ch10 PC 40 (0-based): Brush Swirl */
    AF_DRUM_TOM_HI,          /* GM 48: Hi-Mid Tom */
    AF_DRUM_TOM_MID,         /* GM 45: Low Tom */
    AF_DRUM_CRASH            /* GM 49: Crash Cymbal 1 */
} AfDrumPiece;

typedef struct {
    AfGrooveId        groove_id;
    uint16_t          default_bpm;
    AfGridMode        grid;
    double            swing_ratio;
    double            rh_layback_beats;
    double            snare_layback_beats;
    double            bass_pocket_offset_beats;
    bool              requires_brush_kit_pc40;
    uint8_t           hat_vel_curve[4];          /* [Downbeat, 8th-Upbeat, 16th-e, 16th-a] */
    AfBassFeelMode    bass_feel;
    uint16_t          bass_follow_mask;
    uint16_t          bass_follow_mask_a;        /* Odd bar (bar_index_0based % 2 == 0) */
    uint16_t          bass_follow_mask_b;        /* Even bar (bar_index_0based % 2 == 1) */
    uint16_t          drum_only_kick_mask;
    uint16_t          drum_only_kick_mask_a;
    uint16_t          drum_only_kick_mask_b;
    bool              has_bass_pickup;
    double            bass_pickup_beat;
    uint8_t           bass_register_min_midi;
    uint8_t           bass_register_max_midi;
    uint8_t           comp_pocket_a_count;
    double            comp_pocket_a[4];
    uint8_t           comp_pocket_b_count;
    double            comp_pocket_b[4];
    uint8_t           comp_avoid_count;
    double            comp_avoid_beats[4];
    AfCompLhAdaptMode comp_lh_adapt;
    AfFillArchetypeId fill_archetype;
    double            fill_start_beat;
    AfCompFillAction  comp_fill_action;
    AfBassFillAction  bass_fill_action;
    uint8_t           drum_cc7_volume;           /* Reference GM128 Ch10 CC7 */
    uint8_t           piano_cc7_volume;          /* Reference GM128 Ch1 CC7 */
    uint8_t           kick_duck_cc11_min;        /* Reference Ch1 CC11 duck floor */
} AfGrooveContractV2;

typedef struct {
    uint8_t     id;                  /* 0..19 (groove_id * 2 + variant) */
    AfGrooveId  groove_id;
    uint8_t     variant;             /* 0 = Variant A, 1 = Variant B */
    const char *code;                /* "GK-00A" .. "GK-09B" */
    uint16_t    kick_mask_a;         /* Odd bar Kick 16-step bitmask */
    uint16_t    kick_mask_b;         /* Even bar Kick 16-step bitmask */
    uint16_t    bass_follow_mask;
    uint16_t    bass_follow_mask_a;
    uint16_t    bass_follow_mask_b;
    uint16_t    drum_only_kick_mask;
    uint16_t    drum_only_kick_mask_a;
    uint16_t    drum_only_kick_mask_b;
    uint16_t    snare_mask;
    uint16_t    ghost_mask;
    uint16_t    hat_mask;
    uint16_t    open_hat_mask;
    uint16_t    pedal_hat_mask;
    AfDrumPiece top_piece;
    AfDrumPiece open_top_piece;
    AfDrumPiece snare_piece;
    AfDrumPiece ghost_piece;
    uint8_t     fill_preset;         /* 0..8 matching AfFillArchetypeId */
    bool        requires_brush_kit_pc40; /* true => Ch10 PC 40 (0-based; GM Brush Kit) */
} AfDrumKitV2;

typedef struct {
    uint16_t    bar_1based;
    double      raw_beat_in_bar;     /* Pre-swing straight beat in [0.0, 4.0) */
    double      perf_beat_in_bar;    /* Post-swing + pocket clamped beat in [0.0, 3.96] */
    double      start_beat;          /* Song-timeline beat = bar_0based * 4.0 + perf_beat_in_bar */
    double      duration_beats;
    AfDrumPiece piece;
    uint8_t     gm_note;             /* GM Ch10 MIDI note number (0..127) */
    uint8_t     gm_program_0based;   /* 0 = Standard Kit, 40 = Brush Kit (0-based MIDI PC) */
    uint8_t     velocity;            /* 24..124 */
    bool        is_fill;
} AfDrumEventV2;

/* Read-only tables stored in ESP32-S3 Flash (.rodata) */
extern const AfGrooveContractV2 AF_RODATA AF_GROOVE_CONTRACTS_V2[AF_GROOVE_COUNT];
extern const AfDrumKitV2        AF_RODATA AF_DRUM_KITS_V2[AF_DRUM_KIT_COUNT];

/* Pure helpers */
uint8_t af_drum_piece_to_gm_note(AfDrumPiece piece);
const AfGrooveContractV2 *af_get_groove_contract(AfGrooveId groove_id);
const AfDrumKitV2 *af_get_drum_kit(AfGrooveId groove_id, uint8_t variant);
const AfDrumKitV2 *af_get_drum_kit_by_id(uint8_t kit_id);

/* Single master performance clock */
double af_resolve_effective_swing_ratio(const AfGrooveContractV2 *c, double tempo_bpm);
double af_warp_beat_for_role(
    double straight_beat,
    AfTimingRole role,
    const AfGrooveContractV2 *c,
    bool apply_layback,
    double tempo_bpm
);
int32_t af_beat_to_ticks(double perf_beat, uint16_t host_ppq);

/* Zero-malloc per-bar drum renderer (caller supplies out_buf[max_events], recommended 32) */
size_t af_render_drum_bar_v2(
    uint8_t kit_id,
    uint32_t bar_index_0based,
    uint32_t total_bars,
    double tempo_bpm,
    bool drum_fill_enabled,
    double ornament_prob,
    AfDrumEventV2 *out_buf,
    size_t max_events
);

#endif /* AURAFLOW_GROOVE_V2_H */
```

#### 2) `auraflow_groove_v2.c`

```c
/* auraflow_groove_v2.c — AuraFlow Engine (AFE) GrooveContract 2.0 & 20-Kit Drum Renderer
 * Compile standalone test:
 *   gcc -std=gnu17 -O2 -Wall -Wextra -Werror auraflow_groove_v2.c test_auraflow_groove_v2.c -lm -o test_auraflow_groove_v2
 */
#include "auraflow_groove_v2.h"

#include <math.h>

static inline double af_clamp_d(double v, double lo, double hi) {
    return (v < lo) ? lo : ((v > hi) ? hi : v);
}

static inline uint8_t af_clamp_vel(int v) {
    if (v < 24) return 24u;
    if (v > 124) return 124u;
    return (uint8_t)v;
}

static inline double af_round4(double x) {
    return floor(x * 10000.0 + 0.5) / 10000.0;
}

const AfGrooveContractV2 AF_RODATA AF_GROOVE_CONTRACTS_V2[AF_GROOVE_COUNT] = {
    [AF_GROOVE_BOOMBAP] = {
        .groove_id                = AF_GROOVE_BOOMBAP,
        .default_bpm              = 84u,
        .grid                     = AF_GRID_EIGHTH,
        .swing_ratio              = 0.6200,
        .rh_layback_beats         = 0.0280,
        .snare_layback_beats      = 0.0080,
        .bass_pocket_offset_beats = 0.0040,
        .requires_brush_kit_pc40  = false,
        .hat_vel_curve            = { 78u, 52u, 46u, 54u },
        .bass_feel                = AF_BASS_FEEL_KICK_LOCK,
        .bass_follow_mask         = 0x0441u,
        .bass_follow_mask_a       = 0x0041u,
        .bass_follow_mask_b       = 0x0441u,
        .drum_only_kick_mask      = 0x0000u,
        .drum_only_kick_mask_a    = 0x0000u,
        .drum_only_kick_mask_b    = 0x0000u,
        .has_bass_pickup          = true,
        .bass_pickup_beat         = 3.75,
        .bass_register_min_midi   = 33u,
        .bass_register_max_midi   = 50u,
        .comp_pocket_a_count      = 4u,
        .comp_pocket_a            = { 0.50, 1.50, 2.50, 3.50 },
        .comp_pocket_b_count      = 4u,
        .comp_pocket_b            = { 0.50, 1.50, 2.50, 3.75 },
        .comp_avoid_count         = 2u,
        .comp_avoid_beats         = { 1.00, 3.00, 0.00, 0.00 },
        .comp_lh_adapt            = AF_COMP_LH_DROP_ROOT_WHEN_BASS_ON,
        .fill_archetype           = AF_FILL_LOFI_CHOP_2_4,
        .fill_start_beat          = 3.00,
        .comp_fill_action         = AF_COMP_FILL_CLEAR_BEAT4,
        .bass_fill_action         = AF_BASS_FILL_APPROACH_4A,
        .drum_cc7_volume          = 112u,
        .piano_cc7_volume         = 100u,
        .kick_duck_cc11_min       = 88u
    },
    [AF_GROOVE_LOFI_HALFTIME] = {
        .groove_id                = AF_GROOVE_LOFI_HALFTIME,
        .default_bpm              = 74u,
        .grid                     = AF_GRID_EIGHTH,
        .swing_ratio              = 0.5400,
        .rh_layback_beats         = 0.0220,
        .snare_layback_beats      = 0.0100,
        .bass_pocket_offset_beats = 0.0040,
        .requires_brush_kit_pc40  = false,
        .hat_vel_curve            = { 68u, 46u, 42u, 46u },
        .bass_feel                = AF_BASS_FEEL_KICK_LOCK,
        .bass_follow_mask         = 0x0441u,
        .bass_follow_mask_a       = 0x0041u,
        .bass_follow_mask_b       = 0x0441u,
        .drum_only_kick_mask      = 0x0000u,
        .drum_only_kick_mask_a    = 0x0000u,
        .drum_only_kick_mask_b    = 0x0000u,
        .has_bass_pickup          = true,
        .bass_pickup_beat         = 3.75,
        .bass_register_min_midi   = 33u,
        .bass_register_max_midi   = 50u,
        .comp_pocket_a_count      = 3u,
        .comp_pocket_a            = { 0.50, 1.50, 3.50, 0.00 },
        .comp_pocket_b_count      = 2u,
        .comp_pocket_b            = { 1.50, 2.50, 0.00, 0.00 },
        .comp_avoid_count         = 1u,
        .comp_avoid_beats         = { 2.00, 0.00, 0.00, 0.00 },
        .comp_lh_adapt            = AF_COMP_LH_DROP_ROOT_WHEN_BASS_ON,
        .fill_archetype           = AF_FILL_LOFI_HALFTIME_DROP,
        .fill_start_beat          = 3.00,
        .comp_fill_action         = AF_COMP_FILL_CLEAR_BEAT4,
        .bass_fill_action         = AF_BASS_FILL_APPROACH_4A,
        .drum_cc7_volume          = 104u,
        .piano_cc7_volume         = 98u,
        .kick_duck_cc11_min       = 90u
    },
    [AF_GROOVE_JAZZ] = {
        .groove_id                = AF_GROOVE_JAZZ,
        .default_bpm              = 94u,
        .grid                     = AF_GRID_EIGHTH,
        .swing_ratio              = (2.0 / 3.0),
        .rh_layback_beats         = 0.0150,
        .snare_layback_beats      = 0.0050,
        .bass_pocket_offset_beats = 0.0000,
        .requires_brush_kit_pc40  = false,
        .hat_vel_curve            = { 72u, 62u, 48u, 56u },
        .bass_feel                = AF_BASS_FEEL_WALKING_4,
        .bass_follow_mask         = 0x1111u,
        .bass_follow_mask_a       = 0x1111u,
        .bass_follow_mask_b       = 0x1111u,
        .drum_only_kick_mask      = 0x0000u,
        .drum_only_kick_mask_a    = 0x0000u,
        .drum_only_kick_mask_b    = 0x0000u,
        .has_bass_pickup          = true,
        .bass_pickup_beat         = 3.50,
        .bass_register_min_midi   = 36u,
        .bass_register_max_midi   = 55u,
        .comp_pocket_a_count      = 3u,
        .comp_pocket_a            = { 0.50, 1.50, 3.50, 0.00 },
        .comp_pocket_b_count      = 2u,
        .comp_pocket_b            = { 0.50, 2.50, 0.00, 0.00 },
        .comp_avoid_count         = 2u,
        .comp_avoid_beats         = { 0.00, 2.00, 0.00, 0.00 },
        .comp_lh_adapt            = AF_COMP_LH_SHELL_3_7_ONLY,
        .fill_archetype           = AF_FILL_JAZZ_4FEEL_COMP,
        .fill_start_beat          = 3.00,
        .comp_fill_action         = AF_COMP_FILL_CLEAR_BEAT4,
        .bass_fill_action         = AF_BASS_FILL_WALK_THROUGH_4,
        .drum_cc7_volume          = 102u,
        .piano_cc7_volume         = 104u,
        .kick_duck_cc11_min       = 106u
    },
    [AF_GROOVE_JAZZ_2FEEL] = {
        .groove_id                = AF_GROOVE_JAZZ_2FEEL,
        .default_bpm              = 78u,
        .grid                     = AF_GRID_EIGHTH,
        .swing_ratio              = 0.6200,
        .rh_layback_beats         = 0.0180,
        .snare_layback_beats      = 0.0000,
        .bass_pocket_offset_beats = 0.0000,
        .requires_brush_kit_pc40  = true,
        .hat_vel_curve            = { 66u, 52u, 44u, 48u },
        .bass_feel                = AF_BASS_FEEL_TWO_FEEL,
        .bass_follow_mask         = 0x0101u,
        .bass_follow_mask_a       = 0x0101u,
        .bass_follow_mask_b       = 0x0101u,
        .drum_only_kick_mask      = 0x0000u,
        .drum_only_kick_mask_a    = 0x0000u,
        .drum_only_kick_mask_b    = 0x0000u,
        .has_bass_pickup          = true,
        .bass_pickup_beat         = 3.50,
        .bass_register_min_midi   = 36u,
        .bass_register_max_midi   = 54u,
        .comp_pocket_a_count      = 4u,
        .comp_pocket_a            = { 0.50, 1.50, 2.50, 3.50 },
        .comp_pocket_b_count      = 3u,
        .comp_pocket_b            = { 0.50, 1.50, 3.00, 0.00 },
        .comp_avoid_count         = 2u,
        .comp_avoid_beats         = { 1.00, 3.00, 0.00, 0.00 },
        .comp_lh_adapt            = AF_COMP_LH_SHELL_3_7_ONLY,
        .fill_archetype           = AF_FILL_JAZZ_2FEEL_BRUSH,
        .fill_start_beat          = 3.00,
        .comp_fill_action         = AF_COMP_FILL_CLEAR_BEAT4,
        .bass_fill_action         = AF_BASS_FILL_HOLD_BEAT3,
        .drum_cc7_volume          = 100u,
        .piano_cc7_volume         = 104u,
        .kick_duck_cc11_min       = 98u
    },
    [AF_GROOVE_RNB] = {
        .groove_id                = AF_GROOVE_RNB,
        .default_bpm              = 78u,
        .grid                     = AF_GRID_SIXTEENTH,
        .swing_ratio              = 0.5800,
        .rh_layback_beats         = 0.0220,
        .snare_layback_beats      = 0.0140,
        .bass_pocket_offset_beats = 0.0060,
        .requires_brush_kit_pc40  = false,
        .hat_vel_curve            = { 74u, 52u, 44u, 58u },
        .bass_feel                = AF_BASS_FEEL_KICK_LOCK,
        .bass_follow_mask         = 0x0449u,
        .bass_follow_mask_a       = 0x0441u,
        .bass_follow_mask_b       = 0x0409u,
        .drum_only_kick_mask      = 0x0000u,
        .drum_only_kick_mask_a    = 0x0000u,
        .drum_only_kick_mask_b    = 0x0000u,
        .has_bass_pickup          = true,
        .bass_pickup_beat         = 3.75,
        .bass_register_min_midi   = 33u,
        .bass_register_max_midi   = 50u,
        .comp_pocket_a_count      = 4u,
        .comp_pocket_a            = { 0.75, 1.50, 2.50, 3.50 },
        .comp_pocket_b_count      = 3u,
        .comp_pocket_b            = { 0.75, 1.50, 2.75, 0.00 },
        .comp_avoid_count         = 2u,
        .comp_avoid_beats         = { 1.00, 3.00, 0.00, 0.00 },
        .comp_lh_adapt            = AF_COMP_LH_DROP_ROOT_WHEN_BASS_ON,
        .fill_archetype           = AF_FILL_RNB_LINEAR_POCKET,
        .fill_start_beat          = 3.00,
        .comp_fill_action         = AF_COMP_FILL_CLEAR_BEAT4,
        .bass_fill_action         = AF_BASS_FILL_APPROACH_4A,
        .drum_cc7_volume          = 110u,
        .piano_cc7_volume         = 102u,
        .kick_duck_cc11_min       = 86u
    },
    [AF_GROOVE_RNB_HALFTIME] = {
        .groove_id                = AF_GROOVE_RNB_HALFTIME,
        .default_bpm              = 68u,
        .grid                     = AF_GRID_SIXTEENTH,
        .swing_ratio              = 0.5600,
        .rh_layback_beats         = 0.0300,
        .snare_layback_beats      = 0.0120,
        .bass_pocket_offset_beats = 0.0060,
        .requires_brush_kit_pc40  = false,
        .hat_vel_curve            = { 70u, 50u, 42u, 52u },
        .bass_feel                = AF_BASS_FEEL_KICK_LOCK,
        .bass_follow_mask         = 0x0441u,
        .bass_follow_mask_a       = 0x0441u,
        .bass_follow_mask_b       = 0x0441u,
        .drum_only_kick_mask      = 0x8000u,
        .drum_only_kick_mask_a    = 0x0000u,
        .drum_only_kick_mask_b    = 0x8000u,
        .has_bass_pickup          = true,
        .bass_pickup_beat         = 3.75,
        .bass_register_min_midi   = 33u,
        .bass_register_max_midi   = 50u,
        .comp_pocket_a_count      = 3u,
        .comp_pocket_a            = { 0.75, 1.50, 3.25, 0.00 },
        .comp_pocket_b_count      = 3u,
        .comp_pocket_b            = { 1.50, 2.75, 3.50, 0.00 },
        .comp_avoid_count         = 1u,
        .comp_avoid_beats         = { 2.00, 0.00, 0.00, 0.00 },
        .comp_lh_adapt            = AF_COMP_LH_DROP_ROOT_WHEN_BASS_ON,
        .fill_archetype           = AF_FILL_RNB_HALFTIME_SWELL,
        .fill_start_beat          = 3.00,
        .comp_fill_action         = AF_COMP_FILL_CLEAR_BEAT4,
        .bass_fill_action         = AF_BASS_FILL_APPROACH_4A,
        .drum_cc7_volume          = 106u,
        .piano_cc7_volume         = 102u,
        .kick_duck_cc11_min       = 92u
    },
    [AF_GROOVE_POP] = {
        .groove_id                = AF_GROOVE_POP,
        .default_bpm              = 84u,
        .grid                     = AF_GRID_EIGHTH,
        .swing_ratio              = 0.5000,
        .rh_layback_beats         = 0.0080,
        .snare_layback_beats      = 0.0000,
        .bass_pocket_offset_beats = 0.0000,
        .requires_brush_kit_pc40  = false,
        .hat_vel_curve            = { 74u, 52u, 46u, 50u },
        .bass_feel                = AF_BASS_FEEL_ROOT_5_PULSE,
        .bass_follow_mask         = 0x0141u,
        .bass_follow_mask_a       = 0x0141u,
        .bass_follow_mask_b       = 0x0141u,
        .drum_only_kick_mask      = 0x0000u,
        .drum_only_kick_mask_a    = 0x0000u,
        .drum_only_kick_mask_b    = 0x0000u,
        .has_bass_pickup          = true,
        .bass_pickup_beat         = 3.50,
        .bass_register_min_midi   = 36u,
        .bass_register_max_midi   = 52u,
        .comp_pocket_a_count      = 4u,
        .comp_pocket_a            = { 0.50, 1.50, 2.50, 3.50 },
        .comp_pocket_b_count      = 3u,
        .comp_pocket_b            = { 0.50, 1.50, 2.50, 0.00 },
        .comp_avoid_count         = 1u,
        .comp_avoid_beats         = { 3.50, 0.00, 0.00, 0.00 },
        .comp_lh_adapt            = AF_COMP_LH_WIDE_TENTH_LIGHT_ROOT,
        .fill_archetype           = AF_FILL_POP_8TH_TOM,
        .fill_start_beat          = 3.00,
        .comp_fill_action         = AF_COMP_FILL_CLEAR_BEAT4,
        .bass_fill_action         = AF_BASS_FILL_APPROACH_4A,
        .drum_cc7_volume          = 108u,
        .piano_cc7_volume         = 104u,
        .kick_duck_cc11_min       = 94u
    },
    [AF_GROOVE_POP_16TH_BALLAD] = {
        .groove_id                = AF_GROOVE_POP_16TH_BALLAD,
        .default_bpm              = 76u,
        .grid                     = AF_GRID_SIXTEENTH,
        .swing_ratio              = 0.5000,
        .rh_layback_beats         = 0.0120,
        .snare_layback_beats      = 0.0000,
        .bass_pocket_offset_beats = 0.0000,
        .requires_brush_kit_pc40  = false,
        .hat_vel_curve            = { 76u, 60u, 44u, 48u },
        .bass_feel                = AF_BASS_FEEL_ROOT_5_PULSE,
        .bass_follow_mask         = 0x0541u,
        .bass_follow_mask_a       = 0x0501u,
        .bass_follow_mask_b       = 0x0141u,
        .drum_only_kick_mask      = 0x0000u,
        .drum_only_kick_mask_a    = 0x0000u,
        .drum_only_kick_mask_b    = 0x0000u,
        .has_bass_pickup          = true,
        .bass_pickup_beat         = 3.75,
        .bass_register_min_midi   = 36u,
        .bass_register_max_midi   = 52u,
        .comp_pocket_a_count      = 4u,
        .comp_pocket_a            = { 0.75, 1.75, 2.50, 3.50 },
        .comp_pocket_b_count      = 3u,
        .comp_pocket_b            = { 0.75, 1.75, 2.75, 0.00 },
        .comp_avoid_count         = 2u,
        .comp_avoid_beats         = { 1.00, 3.00, 0.00, 0.00 },
        .comp_lh_adapt            = AF_COMP_LH_WIDE_TENTH_LIGHT_ROOT,
        .fill_archetype           = AF_FILL_POP_16TH_LINEAR,
        .fill_start_beat          = 3.00,
        .comp_fill_action         = AF_COMP_FILL_CLEAR_BEAT4,
        .bass_fill_action         = AF_BASS_FILL_APPROACH_4A,
        .drum_cc7_volume          = 108u,
        .piano_cc7_volume         = 106u,
        .kick_duck_cc11_min       = 94u
    },
    [AF_GROOVE_PIANOSONG] = {
        .groove_id                = AF_GROOVE_PIANOSONG,
        .default_bpm              = 76u,
        .grid                     = AF_GRID_EIGHTH,
        .swing_ratio              = 0.5000,
        .rh_layback_beats         = 0.0160,
        .snare_layback_beats      = 0.0040,
        .bass_pocket_offset_beats = 0.0000,
        .requires_brush_kit_pc40  = false,
        .hat_vel_curve            = { 66u, 48u, 42u, 46u },
        .bass_feel                = AF_BASS_FEEL_PEDAL_BALLAD,
        .bass_follow_mask         = 0x0101u,
        .bass_follow_mask_a       = 0x0101u,
        .bass_follow_mask_b       = 0x0101u,
        .drum_only_kick_mask      = 0x0000u,
        .drum_only_kick_mask_a    = 0x0000u,
        .drum_only_kick_mask_b    = 0x0000u,
        .has_bass_pickup          = false,
        .bass_pickup_beat         = 0.00,
        .bass_register_min_midi   = 36u,
        .bass_register_max_midi   = 52u,
        .comp_pocket_a_count      = 4u,
        .comp_pocket_a            = { 0.50, 2.00, 2.50, 3.50 },
        .comp_pocket_b_count      = 3u,
        .comp_pocket_b            = { 0.50, 1.50, 2.50, 0.00 },
        .comp_avoid_count         = 1u,
        .comp_avoid_beats         = { 3.50, 0.00, 0.00, 0.00 },
        .comp_lh_adapt            = AF_COMP_LH_WIDE_TENTH_LIGHT_ROOT,
        .fill_archetype           = AF_FILL_PIANO_NEGATIVE_SPACE,
        .fill_start_beat          = 3.00,
        .comp_fill_action         = AF_COMP_FILL_SOLO_PIANO_TURNAROUND,
        .bass_fill_action         = AF_BASS_FILL_HOLD_BEAT3,
        .drum_cc7_volume          = 94u,
        .piano_cc7_volume         = 110u,
        .kick_duck_cc11_min       = 104u
    },
    [AF_GROOVE_PIANOSONG_CINEMATIC] = {
        .groove_id                = AF_GROOVE_PIANOSONG_CINEMATIC,
        .default_bpm              = 70u,
        .grid                     = AF_GRID_SIXTEENTH,
        .swing_ratio              = 0.5000,
        .rh_layback_beats         = 0.0240,
        .snare_layback_beats      = 0.0080,
        .bass_pocket_offset_beats = 0.0000,
        .requires_brush_kit_pc40  = false,
        .hat_vel_curve            = { 68u, 50u, 42u, 52u },
        .bass_feel                = AF_BASS_FEEL_PEDAL_BALLAD,
        .bass_follow_mask         = 0x0041u,
        .bass_follow_mask_a       = 0x0041u,
        .bass_follow_mask_b       = 0x0041u,
        .drum_only_kick_mask      = 0x1000u,
        .drum_only_kick_mask_a    = 0x0000u,
        .drum_only_kick_mask_b    = 0x1000u,
        .has_bass_pickup          = false,
        .bass_pickup_beat         = 0.00,
        .bass_register_min_midi   = 33u,
        .bass_register_max_midi   = 50u,
        .comp_pocket_a_count      = 4u,
        .comp_pocket_a            = { 0.75, 1.50, 2.75, 3.50 },
        .comp_pocket_b_count      = 2u,
        .comp_pocket_b            = { 1.50, 2.75, 0.00, 0.00 },
        .comp_avoid_count         = 1u,
        .comp_avoid_beats         = { 2.00, 0.00, 0.00, 0.00 },
        .comp_lh_adapt            = AF_COMP_LH_WIDE_TENTH_LIGHT_ROOT,
        .fill_archetype           = AF_FILL_PIANO_NEGATIVE_SPACE,
        .fill_start_beat          = 3.00,
        .comp_fill_action         = AF_COMP_FILL_SOLO_PIANO_TURNAROUND,
        .bass_fill_action         = AF_BASS_FILL_REST_BEAT4,
        .drum_cc7_volume          = 98u,
        .piano_cc7_volume         = 110u,
        .kick_duck_cc11_min       = 100u
    }
};

const AfDrumKitV2 AF_RODATA AF_DRUM_KITS_V2[AF_DRUM_KIT_COUNT] = {
    /* GK-00A: 90s MPC 切音闭镲+偶小节4a摇摆弱击 (DJ Premier Chop) */
    [0] = {
        .id                      = 0u,
        .groove_id               = AF_GROOVE_BOOMBAP,
        .variant                 = 0u,
        .code                    = "GK-00A",
        .kick_mask_a             = 0x0041u,
        .kick_mask_b             = 0x0441u,
        .bass_follow_mask        = 0x0441u,
        .bass_follow_mask_a      = 0x0041u,
        .bass_follow_mask_b      = 0x0441u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x1010u,
        .ghost_mask              = 0x8000u,
        .hat_mask                = 0x1555u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x0000u,
        .top_piece               = AF_DRUM_CLOSED_HAT,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 0u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-00B: J Dilla 疏朗四分叮叮镲+2/4边击 (Dilla Quarter Ride) */
    [1] = {
        .id                      = 1u,
        .groove_id               = AF_GROOVE_BOOMBAP,
        .variant                 = 1u,
        .code                    = "GK-00B",
        .kick_mask_a             = 0x0041u,
        .kick_mask_b             = 0x8441u,
        .bass_follow_mask        = 0x0441u,
        .bass_follow_mask_a      = 0x0041u,
        .bass_follow_mask_b      = 0x0441u,
        .drum_only_kick_mask     = 0x8000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x8000u,
        .snare_mask              = 0x1010u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0x1111u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x4040u,
        .top_piece               = AF_DRUM_RIDE,
        .open_top_piece          = AF_DRUM_RIDE,
        .snare_piece             = AF_DRUM_GHOST_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 0u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-01A: Nujabes 8分闭镲+第3拍半速军鼓 (Chillhop) */
    [2] = {
        .id                      = 2u,
        .groove_id               = AF_GROOVE_LOFI_HALFTIME,
        .variant                 = 0u,
        .code                    = "GK-01A",
        .kick_mask_a             = 0x0041u,
        .kick_mask_b             = 0x0441u,
        .bass_follow_mask        = 0x0441u,
        .bass_follow_mask_a      = 0x0041u,
        .bass_follow_mask_b      = 0x0441u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x0100u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0x5555u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x0000u,
        .top_piece               = AF_DRUM_CLOSED_HAT,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 1u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-01B: Idealism 四分叮叮镲+第3拍边击 (Rainy Quarter Ride) */
    [3] = {
        .id                      = 3u,
        .groove_id               = AF_GROOVE_LOFI_HALFTIME,
        .variant                 = 1u,
        .code                    = "GK-01B",
        .kick_mask_a             = 0x0001u,
        .kick_mask_b             = 0x0041u,
        .bass_follow_mask        = 0x0441u,
        .bass_follow_mask_a      = 0x0041u,
        .bass_follow_mask_b      = 0x0441u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x0100u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0x1111u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x1010u,
        .top_piece               = AF_DRUM_RIDE,
        .open_top_piece          = AF_DRUM_RIDE,
        .snare_piece             = AF_DRUM_GHOST_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 1u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-02A: 4-Feel Spang-a-Lang 叮叮镲行走摇摆 (Jimmy Cobb / Ed Thigpen) */
    [4] = {
        .id                      = 4u,
        .groove_id               = AF_GROOVE_JAZZ,
        .variant                 = 0u,
        .code                    = "GK-02A",
        .kick_mask_a             = 0x0101u,
        .kick_mask_b             = 0x1111u,
        .bass_follow_mask        = 0x1111u,
        .bass_follow_mask_a      = 0x1111u,
        .bass_follow_mask_b      = 0x1111u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x4000u,
        .ghost_mask              = 0x0040u,
        .hat_mask                = 0x5151u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x1010u,
        .top_piece               = AF_DRUM_RIDE,
        .open_top_piece          = AF_DRUM_RIDE,
        .snare_piece             = AF_DRUM_GHOST_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 2u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-02B: 4-Feel 右手闭镲计时+左手钢刷切分应答 (Philly Joe Brush Answer) */
    [5] = {
        .id                      = 5u,
        .groove_id               = AF_GROOVE_JAZZ,
        .variant                 = 1u,
        .code                    = "GK-02B",
        .kick_mask_a             = 0x0101u,
        .kick_mask_b             = 0x4101u,
        .bass_follow_mask        = 0x1111u,
        .bass_follow_mask_a      = 0x1111u,
        .bass_follow_mask_b      = 0x1111u,
        .drum_only_kick_mask     = 0x4000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x4000u,
        .snare_mask              = 0x1040u,
        .ghost_mask              = 0x4000u,
        .hat_mask                = 0x5151u,
        .open_hat_mask           = 0x4000u,
        .pedal_hat_mask          = 0x1010u,
        .top_piece               = AF_DRUM_CLOSED_HAT,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_BRUSH_SWIRL,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 2u,
        .requires_brush_kit_pc40 = true
    },
    /* GK-03A: Bill Evans Trio 持续钢刷声床 2-Feel (PC40 Quarter Swirl + Swung Tap) */
    [6] = {
        .id                      = 6u,
        .groove_id               = AF_GROOVE_JAZZ_2FEEL,
        .variant                 = 0u,
        .code                    = "GK-03A",
        .kick_mask_a             = 0x0101u,
        .kick_mask_b             = 0x0101u,
        .bass_follow_mask        = 0x0101u,
        .bass_follow_mask_a      = 0x0101u,
        .bass_follow_mask_b      = 0x0101u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x5050u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0x1111u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x1010u,
        .top_piece               = AF_DRUM_BRUSH_SWIRL,
        .open_top_piece          = AF_DRUM_BRUSH_SWIRL,
        .snare_piece             = AF_DRUM_BRUSH_TAP,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 3u,
        .requires_brush_kit_pc40 = true
    },
    /* GK-03B: Ahmad Jamal Trio 留白切分 2-Feel (Vernel Fournier Pershing Trio) */
    [7] = {
        .id                      = 7u,
        .groove_id               = AF_GROOVE_JAZZ_2FEEL,
        .variant                 = 1u,
        .code                    = "GK-03B",
        .kick_mask_a             = 0x0101u,
        .kick_mask_b             = 0x0141u,
        .bass_follow_mask        = 0x0101u,
        .bass_follow_mask_a      = 0x0101u,
        .bass_follow_mask_b      = 0x0101u,
        .drum_only_kick_mask     = 0x0040u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0040u,
        .snare_mask              = 0x0410u,
        .ghost_mask              = 0x4000u,
        .hat_mask                = 0x1151u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x1010u,
        .top_piece               = AF_DRUM_RIDE,
        .open_top_piece          = AF_DRUM_RIDE,
        .snare_piece             = AF_DRUM_BRUSH_SWIRL,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 3u,
        .requires_brush_kit_pc40 = true
    },
    /* GK-04A: Questlove 2a鬼音+偶小节1a独踩灵魂袋 (Voodoo Pocket) */
    [8] = {
        .id                      = 8u,
        .groove_id               = AF_GROOVE_RNB,
        .variant                 = 0u,
        .code                    = "GK-04A",
        .kick_mask_a             = 0x0441u,
        .kick_mask_b             = 0x0409u,
        .bass_follow_mask        = 0x0449u,
        .bass_follow_mask_a      = 0x0441u,
        .bass_follow_mask_b      = 0x0409u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x1010u,
        .ghost_mask              = 0x0080u,
        .hat_mask                = 0x5555u,
        .open_hat_mask           = 0x4000u,
        .pedal_hat_mask          = 0x0000u,
        .top_piece               = AF_DRUM_CLOSED_HAT,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 4u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-04B: Erykah Badu 四分叮叮镲+2a灵魂边击 (Warm Rim Soul) */
    [9] = {
        .id                      = 9u,
        .groove_id               = AF_GROOVE_RNB,
        .variant                 = 1u,
        .code                    = "GK-04B",
        .kick_mask_a             = 0x0401u,
        .kick_mask_b             = 0x0449u,
        .bass_follow_mask        = 0x0409u,
        .bass_follow_mask_a      = 0x0401u,
        .bass_follow_mask_b      = 0x0409u,
        .drum_only_kick_mask     = 0x0040u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0040u,
        .snare_mask              = 0x1010u,
        .ghost_mask              = 0x0080u,
        .hat_mask                = 0x1511u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x1010u,
        .top_piece               = AF_DRUM_RIDE,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_GHOST_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 4u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-05A: H.E.R. 极简慢速16分 2a前导鬼音+偶小节4a挑拍 (Slow-Jam Pocket) */
    [10] = {
        .id                      = 10u,
        .groove_id               = AF_GROOVE_RNB_HALFTIME,
        .variant                 = 0u,
        .code                    = "GK-05A",
        .kick_mask_a             = 0x0441u,
        .kick_mask_b             = 0x8441u,
        .bass_follow_mask        = 0x0441u,
        .bass_follow_mask_a      = 0x0441u,
        .bass_follow_mask_b      = 0x0441u,
        .drum_only_kick_mask     = 0x8000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x8000u,
        .snare_mask              = 0x0100u,
        .ghost_mask              = 0x0080u,
        .hat_mask                = 0x5555u,
        .open_hat_mask           = 0x4000u,
        .pedal_hat_mask          = 0x0000u,
        .top_piece               = AF_DRUM_CLOSED_HAT,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 5u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-05B: Daniel Caesar 疏朗叮叮镲+3a钢刷呼吸 (Gospel Slow Bell Rim) */
    [11] = {
        .id                      = 11u,
        .groove_id               = AF_GROOVE_RNB_HALFTIME,
        .variant                 = 1u,
        .code                    = "GK-05B",
        .kick_mask_a             = 0x0041u,
        .kick_mask_b             = 0x8441u,
        .bass_follow_mask        = 0x0441u,
        .bass_follow_mask_a      = 0x0041u,
        .bass_follow_mask_b      = 0x0441u,
        .drum_only_kick_mask     = 0x8000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x8000u,
        .snare_mask              = 0x0100u,
        .ghost_mask              = 0x0800u,
        .hat_mask                = 0x5151u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x1010u,
        .top_piece               = AF_DRUM_RIDE,
        .open_top_piece          = AF_DRUM_RIDE,
        .snare_piece             = AF_DRUM_GHOST_SNARE,
        .ghost_piece             = AF_DRUM_BRUSH_SWIRL,
        .fill_preset             = 5u,
        .requires_brush_kit_pc40 = true
    },
    /* GK-06A: 录音室 8分闭镲+2/4满军鼓 (Pop Studio Straight) */
    [12] = {
        .id                      = 12u,
        .groove_id               = AF_GROOVE_POP,
        .variant                 = 0u,
        .code                    = "GK-06A",
        .kick_mask_a             = 0x0141u,
        .kick_mask_b             = 0x0141u,
        .bass_follow_mask        = 0x0141u,
        .bass_follow_mask_a      = 0x0141u,
        .bass_follow_mask_b      = 0x0141u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x1010u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0x5555u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x0000u,
        .top_piece               = AF_DRUM_CLOSED_HAT,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 6u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-06B: 流行主歌四分闭镲+2/4边击留白 (Pop Verse Cross-Stick) */
    [13] = {
        .id                      = 13u,
        .groove_id               = AF_GROOVE_POP,
        .variant                 = 1u,
        .code                    = "GK-06B",
        .kick_mask_a             = 0x0041u,
        .kick_mask_b             = 0x0141u,
        .bass_follow_mask        = 0x0141u,
        .bass_follow_mask_a      = 0x0041u,
        .bass_follow_mask_b      = 0x0141u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x1010u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0x5111u,
        .open_hat_mask           = 0x4000u,
        .pedal_hat_mask          = 0x0000u,
        .top_piece               = AF_DRUM_CLOSED_HAT,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_GHOST_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 6u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-07A: 抒情副歌 16分平直闭镲+稳健八分底鼓 (Ballad 16th Hats) */
    [14] = {
        .id                      = 14u,
        .groove_id               = AF_GROOVE_POP_16TH_BALLAD,
        .variant                 = 0u,
        .code                    = "GK-07A",
        .kick_mask_a             = 0x0501u,
        .kick_mask_b             = 0x0141u,
        .bass_follow_mask        = 0x0541u,
        .bass_follow_mask_a      = 0x0501u,
        .bass_follow_mask_b      = 0x0141u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x1010u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0xFFFFu,
        .open_hat_mask           = 0x4000u,
        .pedal_hat_mask          = 0x0000u,
        .top_piece               = AF_DRUM_CLOSED_HAT,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 7u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-07B: 大抒情高潮 8分叮叮镲+2/4脚镲 (Soaring 8th Ride Chorus) */
    [15] = {
        .id                      = 15u,
        .groove_id               = AF_GROOVE_POP_16TH_BALLAD,
        .variant                 = 1u,
        .code                    = "GK-07B",
        .kick_mask_a             = 0x0141u,
        .kick_mask_b             = 0x0541u,
        .bass_follow_mask        = 0x0141u,
        .bass_follow_mask_a      = 0x0141u,
        .bass_follow_mask_b      = 0x0141u,
        .drum_only_kick_mask     = 0x0400u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0400u,
        .snare_mask              = 0x1010u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0x5555u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x1010u,
        .top_piece               = AF_DRUM_RIDE,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 7u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-08A: 久石让 8分轻闭镲与1/3极简底鼓 (Acoustic Soft Pulse) */
    [16] = {
        .id                      = 16u,
        .groove_id               = AF_GROOVE_PIANOSONG,
        .variant                 = 0u,
        .code                    = "GK-08A",
        .kick_mask_a             = 0x0101u,
        .kick_mask_b             = 0x0101u,
        .bass_follow_mask        = 0x0101u,
        .bass_follow_mask_a      = 0x0101u,
        .bass_follow_mask_b      = 0x0101u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x1010u,
        .ghost_mask              = 0x0040u,
        .hat_mask                = 0x5555u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x0000u,
        .top_piece               = AF_DRUM_CLOSED_HAT,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_SNARE,
        .ghost_piece             = AF_DRUM_BRUSH_SWIRL,
        .fill_preset             = 8u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-08B: 坂本龙一 四分叮叮镲+2/4钢刷轻抚 (Zen Quarter Brush) */
    [17] = {
        .id                      = 17u,
        .groove_id               = AF_GROOVE_PIANOSONG,
        .variant                 = 1u,
        .code                    = "GK-08B",
        .kick_mask_a             = 0x0001u,
        .kick_mask_b             = 0x0101u,
        .bass_follow_mask        = 0x0101u,
        .bass_follow_mask_a      = 0x0101u,
        .bass_follow_mask_b      = 0x0101u,
        .drum_only_kick_mask     = 0x0000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0000u,
        .snare_mask              = 0x1010u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0x1111u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x1010u,
        .top_piece               = AF_DRUM_RIDE,
        .open_top_piece          = AF_DRUM_RIDE,
        .snare_piece             = AF_DRUM_BRUSH_SWIRL,
        .ghost_piece             = AF_DRUM_BRUSH_SWIRL,
        .fill_preset             = 8u,
        .requires_brush_kit_pc40 = true
    },
    /* GK-09A: 新海诚 呼吸留白闭镲+1/2&心跳底鼓 (Breathing Heartbeat Half-Time) */
    [18] = {
        .id                      = 18u,
        .groove_id               = AF_GROOVE_PIANOSONG_CINEMATIC,
        .variant                 = 0u,
        .code                    = "GK-09A",
        .kick_mask_a             = 0x0041u,
        .kick_mask_b             = 0x1041u,
        .bass_follow_mask        = 0x0041u,
        .bass_follow_mask_a      = 0x0041u,
        .bass_follow_mask_b      = 0x0041u,
        .drum_only_kick_mask     = 0x1000u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x1000u,
        .snare_mask              = 0x0100u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0x0505u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x0000u,
        .top_piece               = AF_DRUM_CLOSED_HAT,
        .open_top_piece          = AF_DRUM_OPEN_HAT,
        .snare_piece             = AF_DRUM_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 8u,
        .requires_brush_kit_pc40 = false
    },
    /* GK-09B: 宽银幕二分叮叮镲+第3拍边击深海脉冲 (Widescreen Half-Note Ride) */
    [19] = {
        .id                      = 19u,
        .groove_id               = AF_GROOVE_PIANOSONG_CINEMATIC,
        .variant                 = 1u,
        .code                    = "GK-09B",
        .kick_mask_a             = 0x0041u,
        .kick_mask_b             = 0x0141u,
        .bass_follow_mask        = 0x0041u,
        .bass_follow_mask_a      = 0x0041u,
        .bass_follow_mask_b      = 0x0041u,
        .drum_only_kick_mask     = 0x0100u,
        .drum_only_kick_mask_a   = 0x0000u,
        .drum_only_kick_mask_b   = 0x0100u,
        .snare_mask              = 0x0100u,
        .ghost_mask              = 0x0000u,
        .hat_mask                = 0x0101u,
        .open_hat_mask           = 0x0000u,
        .pedal_hat_mask          = 0x1000u,
        .top_piece               = AF_DRUM_RIDE,
        .open_top_piece          = AF_DRUM_RIDE,
        .snare_piece             = AF_DRUM_GHOST_SNARE,
        .ghost_piece             = AF_DRUM_GHOST_SNARE,
        .fill_preset             = 8u,
        .requires_brush_kit_pc40 = false
    }
};

uint8_t af_drum_piece_to_gm_note(AfDrumPiece piece) {
    switch (piece) {
        case AF_DRUM_KICK:        return 36u;
        case AF_DRUM_SNARE:       return 38u;
        case AF_DRUM_GHOST_SNARE: return 37u;
        case AF_DRUM_CLOSED_HAT:  return 42u;
        case AF_DRUM_OPEN_HAT:    return 46u;
        case AF_DRUM_RIDE:        return 51u;
        case AF_DRUM_PEDAL_HAT:   return 44u;
        case AF_DRUM_BRUSH_TAP:   return 38u; /* Under Ch10 PC 40 (0-based) */
        case AF_DRUM_BRUSH_SWIRL: return 40u; /* Under Ch10 PC 40 (0-based) */
        case AF_DRUM_TOM_MID:     return 45u;
        case AF_DRUM_TOM_HI:      return 48u;
        case AF_DRUM_CRASH:       return 49u;
        default:                  return 38u;
    }
}

const AfGrooveContractV2 *af_get_groove_contract(AfGrooveId groove_id) {
    uint32_t idx = (uint32_t)groove_id;
    if (idx >= AF_GROOVE_COUNT) idx = 0u;
    return &AF_GROOVE_CONTRACTS_V2[idx];
}

const AfDrumKitV2 *af_get_drum_kit(AfGrooveId groove_id, uint8_t variant) {
    uint32_t g = (uint32_t)groove_id;
    if (g >= AF_GROOVE_COUNT) g = 0u;
    uint32_t v = (variant == 1u) ? 1u : 0u;
    return &AF_DRUM_KITS_V2[g * 2u + v];
}

const AfDrumKitV2 *af_get_drum_kit_by_id(uint8_t kit_id) {
    if (kit_id >= AF_DRUM_KIT_COUNT) return &AF_DRUM_KITS_V2[0];
    return &AF_DRUM_KITS_V2[kit_id];
}

double af_resolve_effective_swing_ratio(const AfGrooveContractV2 *c, double tempo_bpm) {
    if (!c) return 0.5;
    if (!(tempo_bpm > 0.0) || !isfinite(tempo_bpm)) return c->swing_ratio;
    double safe_bpm = af_clamp_d(tempo_bpm, 40.0, 200.0);
    if (c->grid == AF_GRID_SIXTEENTH && c->swing_ratio > 0.5 && safe_bpm > 116.0) {
        double excess = c->swing_ratio - 0.5;
        double compress = 1.0 - (safe_bpm - 116.0) * 0.012;
        if (compress < 0.45) compress = 0.45;
        return af_round4(0.5 + excess * compress);
    }
    return c->swing_ratio;
}

static inline double af_cap_pocket_beats(double raw_beats, double tempo_bpm, double max_ms, bool round_step) {
    if (raw_beats <= 0.0) return 0.0;
    if (!(tempo_bpm > 0.0) || !isfinite(tempo_bpm)) return raw_beats;
    double safe_bpm = af_clamp_d(tempo_bpm, 40.0, 200.0);
    double ms_per_beat = 60000.0 / safe_bpm;
    double capped_ms = raw_beats * ms_per_beat;
    if (capped_ms > max_ms) capped_ms = max_ms;
    double beats = capped_ms / ms_per_beat;
    return round_step ? af_round4(beats) : beats;
}

double af_warp_beat_for_role(
    double straight_beat,
    AfTimingRole role,
    const AfGrooveContractV2 *c,
    bool apply_layback,
    double tempo_bpm
) {
    if (!c) return straight_beat;
    double whole = floor(straight_beat + 1e-9);
    double frac  = straight_beat - whole;
    double eff_swing = af_resolve_effective_swing_ratio(c, tempo_bpm);
    double warped_frac = frac;

    if (c->grid == AF_GRID_EIGHTH) {
        if (frac <= 0.5) {
            warped_frac = (frac / 0.5) * eff_swing;
        } else {
            warped_frac = eff_swing + ((frac - 0.5) / 0.5) * (1.0 - eff_swing);
        }
    } else {
        double cell = floor(frac / 0.5);
        double sub  = frac - cell * 0.5;
        double half_swing = 0.5 * eff_swing;
        double warped_sub = (sub <= 0.25)
            ? (sub / 0.25) * half_swing
            : half_swing + ((sub - 0.25) / 0.25) * (0.5 - half_swing);
        warped_frac = cell * 0.5 + warped_sub;
    }

    double pocket = 0.0;
    if (apply_layback) {
        if (role == AF_ROLE_RH) {
            pocket = af_cap_pocket_beats(c->rh_layback_beats, tempo_bpm, 28.0, true);
        } else if (role == AF_ROLE_BASS) {
            pocket = af_cap_pocket_beats(c->bass_pocket_offset_beats, tempo_bpm, 12.0, true);
        } else if (role == AF_ROLE_DRUM_SNARE) {
            pocket = af_cap_pocket_beats(c->snare_layback_beats, tempo_bpm, 18.0, true);
        } else if (role == AF_ROLE_DRUM_GHOST) {
            pocket = af_cap_pocket_beats(c->snare_layback_beats, tempo_bpm, 18.0, true) * 0.5;
        }
    }

    return af_round4(whole + warped_frac + pocket);
}

int32_t af_beat_to_ticks(double perf_beat, uint16_t host_ppq) {
    return (int32_t)llround(perf_beat * (double)host_ppq);
}

static void af_push_drum_ev(
    AfDrumEventV2 *out_buf,
    size_t max_events,
    size_t *count,
    const AfGrooveContractV2 *c,
    const AfDrumKitV2 *kit,
    uint32_t bar_0based,
    double safe_bpm,
    AfDrumPiece piece,
    double straight_beat_in_bar,
    double duration_beats,
    int velocity,
    bool is_fill,
    double pocket_offset_beats
) {
    if (*count >= max_events) return;
    double warped = af_warp_beat_for_role(straight_beat_in_bar, AF_ROLE_LH, c, false, safe_bpm) + pocket_offset_beats;
    double in_bar = af_clamp_d(af_round4(warped), 0.0, 3.96);
    AfDrumEventV2 ev = {
        .bar_1based        = (uint16_t)(bar_0based + 1u),
        .raw_beat_in_bar   = straight_beat_in_bar,
        .perf_beat_in_bar  = in_bar,
        .start_beat        = af_round4((double)bar_0based * 4.0 + in_bar),
        .duration_beats    = duration_beats,
        .piece             = piece,
        .gm_note           = af_drum_piece_to_gm_note(piece),
        .gm_program_0based = kit->requires_brush_kit_pc40 ? 40u : 0u,
        .velocity          = af_clamp_vel(velocity),
        .is_fill           = is_fill
    };
    out_buf[(*count)++] = ev;
}

size_t af_render_drum_bar_v2(
    uint8_t kit_id,
    uint32_t bar_index_0based,
    uint32_t total_bars,
    double tempo_bpm,
    bool drum_fill_enabled,
    double ornament_prob,
    AfDrumEventV2 *out_buf,
    size_t max_events
) {
    if (!out_buf || max_events == 0u) return 0u;
    const AfDrumKitV2 *kit = af_get_drum_kit_by_id(kit_id);
    const AfGrooveContractV2 *c = af_get_groove_contract(kit->groove_id);
    const double safe_bpm = (tempo_bpm > 0.0 && isfinite(tempo_bpm)) ? af_clamp_d(tempo_bpm, 40.0, 200.0) : 0.0;
    const double var_amt  = af_clamp_d(ornament_prob, 0.0, 1.0);

    size_t count = 0u;
    const bool is_even_bar   = ((bar_index_0based % 2u) == 1u);
    const bool is_fill_bar   = drum_fill_enabled && (((bar_index_0based + 1u) % 4u == 0u) || (total_bars > 0u && bar_index_0based + 1u == total_bars));
    const bool prev_was_fill = drum_fill_enabled && (bar_index_0based > 0u) && ((bar_index_0based % 4u) == 0u);
    const uint16_t kick_mask = is_even_bar ? kit->kick_mask_b : kit->kick_mask_a;
    const uint8_t fill_style = kit->fill_preset;
    const double fill_cut_beat = c->fill_start_beat;
    const double snare_layback = af_cap_pocket_beats(c->snare_layback_beats, safe_bpm, 18.0, false);

    /* Bar 5 / Bar 9 Beat 1 Crash: ONLY Pop (fill_preset 6 or 7) */
    if (prev_was_fill && (fill_style == 6u || fill_style == 7u)) {
        af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                        AF_DRUM_CRASH, 0.0, 1.4, 68, false, 0.0);
    }

    for (uint8_t step = 0u; step < AF_STEPS_PER_BAR; ++step) {
        const uint16_t bit = (uint16_t)(1u << step);
        const double straight_beat = (double)step * 0.25;
        if (is_fill_bar && straight_beat >= fill_cut_beat) continue;

        /* 1. Top Hand: open_hat_mask overrides hat_mask on same step */
        if (kit->open_hat_mask & bit) {
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->open_top_piece, straight_beat, 0.34, 68, false, 0.0);
        } else if (kit->hat_mask & bit) {
            const uint8_t sub_idx = (step % 4u == 0u) ? 0u : (step % 4u == 2u) ? 1u : (step % 4u == 1u) ? 2u : 3u;
            const int base_hat_vel = (int)c->hat_vel_curve[sub_idx];
            const bool is_2or4 = (step == 4u || step == 12u);
            if (kit->top_piece == AF_DRUM_BRUSH_SWIRL) {
                const bool is_1or3 = (step == 0u || step == 8u);
                af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                                AF_DRUM_BRUSH_SWIRL, straight_beat, 0.95, is_1or3 ? 62 : 54, false, 0.0);
            } else if (kit->top_piece == AF_DRUM_RIDE) {
                af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                                AF_DRUM_RIDE, straight_beat, 0.22, base_hat_vel + (is_2or4 ? 6 : 0), false, 0.0);
            } else {
                af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                                AF_DRUM_CLOSED_HAT, straight_beat, 0.16, base_hat_vel, false, 0.0);
            }
        }

        /* 2. Left-Foot Pedal Hi-Hat (GM 44): stacks freely with Top Hand */
        if (kit->pedal_hat_mask & bit) {
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_PEDAL_HAT, straight_beat, 0.14, 62, false, 0.0);
        }

        /* 3. Right-Foot Bass Drum (GM 36) */
        if (kick_mask & bit) {
            int kick_vel;
            if (kit->groove_id == AF_GROOVE_JAZZ) {
                kick_vel = (step == 0u) ? 82 : 68;
            } else {
                kick_vel = (step == 0u) ? 106 : ((step == 6u || step == 10u) ? 98 : 90);
            }
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_KICK, straight_beat, 0.38, kick_vel, false, 0.0);
        }

        /* 4. Main Backbeat / Brush Hand: snare_mask overrides ghost_mask */
        if (kit->snare_mask & bit) {
            const bool is_2or4 = (step == 4u || step == 12u);
            double snare_dur;
            if (kit->snare_piece == AF_DRUM_BRUSH_TAP) {
                snare_dur = is_2or4 ? 0.18 : 0.14;
            } else if (kit->snare_piece == AF_DRUM_BRUSH_SWIRL) {
                snare_dur = 0.42;
            } else {
                snare_dur = 0.32;
            }

            int snare_vel;
            if (kit->snare_piece == AF_DRUM_BRUSH_TAP) {
                snare_vel = is_2or4 ? 68 : 54;
            } else if (kit->snare_piece == AF_DRUM_BRUSH_SWIRL) {
                snare_vel = 76;
            } else if (kit->groove_id == AF_GROOVE_PIANOSONG ||
                       kit->groove_id == AF_GROOVE_JAZZ_2FEEL ||
                       kit->snare_piece == AF_DRUM_GHOST_SNARE) {
                snare_vel = 84;
            } else {
                snare_vel = (step == 12u || step == 8u) ? 104 : 98;
            }

            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->snare_piece, straight_beat, snare_dur, snare_vel, false, snare_layback);
        } else if (kit->ghost_mask & bit) {
            const bool is_odd_16th = ((step % 2u) == 1u);
            const bool is_boombap_even_4a = (kit->groove_id == AF_GROOVE_BOOMBAP && kit->variant == 0u && step == 15u);
            const bool should_emit = is_boombap_even_4a ? is_even_bar : (is_odd_16th || var_amt >= 0.25);
            if (should_emit) {
                const int ghost_vel = is_odd_16th
                    ? ((kit->ghost_piece == AF_DRUM_BRUSH_SWIRL) ? 54 : 52)
                    : ((kit->ghost_piece == AF_DRUM_BRUSH_SWIRL) ? 48 : 42);
                af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                                kit->ghost_piece, straight_beat, 0.14, ghost_vel, false, snare_layback * 0.5);
            }
        }
    }

    /* 5. Bar-4 Beat-4 -> Bar-5 Beat-1 Fill Archetypes (fill_preset 0..8) */
    if (is_fill_bar) {
        if (fill_style == 0u) {
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->snare_piece, 3.0, 0.24, 92, true, snare_layback);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_KICK, 3.75, 0.22, 86, true, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->ghost_piece, 3.75, 0.14, 56, true, 0.0);
        } else if (fill_style == 1u) {
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_KICK, 3.75, 0.24, 82, true, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->ghost_piece, 3.75, 0.14, 46, true, snare_layback * 0.5);
        } else if (fill_style == 2u) {
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->top_piece, 3.0, 0.22, (int)c->hat_vel_curve[0] + 4, false, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_PEDAL_HAT, 3.0, 0.14, 62, false, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->top_piece, 3.5, 0.18, (int)c->hat_vel_curve[1], false, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->snare_piece, 3.5, 0.24, 74, true, 0.0);
        } else if (fill_style == 3u) {
            const bool is_brush_bed = (kit->top_piece == AF_DRUM_BRUSH_SWIRL);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->top_piece, 3.0, is_brush_bed ? 0.95 : 0.22,
                            is_brush_bed ? 58 : ((int)c->hat_vel_curve[0] + 2), false, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_PEDAL_HAT, 3.0, 0.14, 58, false, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->snare_piece, 3.5, 0.22, 62, true, 0.0);
        } else if (fill_style == 4u) {
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->snare_piece, 3.0, 0.28, 96, true, snare_layback);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->ghost_piece, 3.25, 0.14, 48, true, snare_layback * 0.5);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_KICK, 3.75, 0.24, 88, true, 0.0);
        } else if (fill_style == 5u) {
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->ghost_piece, 3.0, 0.16, 48, true, snare_layback * 0.5);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->open_top_piece, 3.5, 0.36, 64, true, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_KICK, 3.75, 0.24, 84, true, 0.0);
        } else if (fill_style == 6u) {
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->snare_piece, 3.0, 0.30, 94, true, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_TOM_MID, 3.5, 0.30, 86, true, 0.0);
        } else if (fill_style == 7u) {
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            kit->snare_piece, 3.0, 0.24, 94, true, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_TOM_HI, 3.5, 0.22, 82, true, 0.0);
            af_push_drum_ev(out_buf, max_events, &count, c, kit, bar_index_0based, safe_bpm,
                            AF_DRUM_TOM_MID, 3.75, 0.26, 90, true, 0.0);
        }
        /* fill_style == 8u (AF_FILL_PIANO_NEGATIVE_SPACE): complete silence on Beat 4 (3.0..4.0) */
    }

    /* Stable insertion sort by start_beat (N <= 32, zero heap) */
    for (size_t i = 1u; i < count; ++i) {
        AfDrumEventV2 key = out_buf[i];
        size_t j = i;
        while (j > 0u && out_buf[j - 1u].start_beat > key.start_beat) {
            out_buf[j] = out_buf[j - 1u];
            --j;
        }
        out_buf[j] = key;
    }

    return count;
}
```

#### 3) `test_auraflow_groove_v2.c`

```c
/* test_auraflow_groove_v2.c — Self-checking unit & PPQ calibration test for AFE GrooveContract 2.0 */
#include "auraflow_groove_v2.h"

#include <assert.h>
#include <math.h>
#include <stdio.h>

static void assert_near(double actual, double expected, double eps, const char *label) {
    if (fabs(actual - expected) > eps) {
        fprintf(stderr, "FAIL [%s]: got %.6f, expected %.6f\n", label, actual, expected);
        assert(0);
    }
}

int main(void) {
    /* 1. Contract & Bitmask Disjointness Invariants across all 20 Kits */
    for (uint8_t id = 0u; id < AF_DRUM_KIT_COUNT; ++id) {
        const AfDrumKitV2 *k = af_get_drum_kit_by_id(id);
        assert(k->id == id);
        assert((k->bass_follow_mask_a & k->drum_only_kick_mask_a) == 0u);
        assert((k->bass_follow_mask_b & k->drum_only_kick_mask_b) == 0u);
        assert(((k->bass_follow_mask_a | k->drum_only_kick_mask_a) & k->kick_mask_a) == k->kick_mask_a);
        assert(((k->bass_follow_mask_b | k->drum_only_kick_mask_b) & k->kick_mask_b) == k->kick_mask_b);
    }

    /* 2. Single-Clock 96 PPQN & 480 PPQ Calibration Checks (Zero Double-Swing) */
    const AfGrooveContractV2 *c_lofi = af_get_groove_contract(AF_GROOVE_BOOMBAP);
    double lofi_2and = af_warp_beat_for_role(1.5, AF_ROLE_DRUM_KICK, c_lofi, true, 84.0);
    assert_near(lofi_2and, 1.6200, 1e-6, "GK-00A 2& Kick @ 84 BPM");
    assert(af_beat_to_ticks(lofi_2and, AF_REF_PPQN_96) == 156);
    assert(af_beat_to_ticks(lofi_2and, AF_REF_PPQN_480) == 778);

    double lofi_4a_gh = af_warp_beat_for_role(3.75, AF_ROLE_DRUM_GHOST, c_lofi, true, 84.0);
    assert_near(lofi_4a_gh, 3.8140, 1e-6, "GK-00A Bar2 4a Ghost @ 84 BPM");
    assert(af_beat_to_ticks(lofi_4a_gh, AF_REF_PPQN_480) == 1831);

    const AfGrooveContractV2 *c_jazz = af_get_groove_contract(AF_GROOVE_JAZZ);
    double jazz_2and = af_warp_beat_for_role(1.5, AF_ROLE_LH, c_jazz, false, 94.0);
    assert_near(jazz_2and, 1.6667, 1e-4, "GK-02A 2& Triplet Ride @ 94 BPM");
    assert(af_beat_to_ticks(jazz_2and, AF_REF_PPQN_96) == 160);
    assert(af_beat_to_ticks(jazz_2and, AF_REF_PPQN_480) == 800);

    const AfGrooveContractV2 *c_rnb = af_get_groove_contract(AF_GROOVE_RNB);
    double rnb_1a_k = af_warp_beat_for_role(0.75, AF_ROLE_DRUM_KICK, c_rnb, true, 78.0);
    double rnb_1a_b = af_warp_beat_for_role(0.75, AF_ROLE_BASS, c_rnb, true, 78.0);
    double rnb_1a_fast = af_warp_beat_for_role(0.75, AF_ROLE_DRUM_KICK, c_rnb, true, 140.0);
    assert_near(rnb_1a_k, 0.7900, 1e-6, "GK-04A 1a Kick @ 78 BPM");
    assert_near(rnb_1a_b, 0.7960, 1e-6, "GK-04A 1a Bass @ 78 BPM");
    assert(af_beat_to_ticks(rnb_1a_k, AF_REF_PPQN_480) == 379);
    assert(af_beat_to_ticks(rnb_1a_b, AF_REF_PPQN_480) == 382);
    assert_near(rnb_1a_fast, 0.7785, 1e-6, "GK-04A 1a Kick @ 140 BPM Guard");
    assert(af_beat_to_ticks(rnb_1a_fast, AF_REF_PPQN_480) == 374);

    /* 3. Render all 20 kits x 8 bars & verify peak buffer <= AF_DRUM_MAX_EVENTS_PER_BAR */
    AfDrumEventV2 buf[AF_DRUM_MAX_EVENTS_PER_BAR];
    size_t peak = 0u;
    for (uint8_t id = 0u; id < AF_DRUM_KIT_COUNT; ++id) {
        const AfDrumKitV2 *k = af_get_drum_kit_by_id(id);
        const AfGrooveContractV2 *c = af_get_groove_contract(k->groove_id);
        for (uint32_t bar = 0u; bar < 8u; ++bar) {
            size_t n = af_render_drum_bar_v2(id, bar, 8u, (double)c->default_bpm, true, 0.65, buf, AF_DRUM_MAX_EVENTS_PER_BAR);
            assert(n > 0u && n <= AF_DRUM_MAX_EVENTS_PER_BAR);
            if (n > peak) peak = n;
        }
    }

    /* 4. Audit-specific musical checks */
    size_t n00a_b1 = af_render_drum_bar_v2(0u, 0u, 8u, 84.0, true, 0.65, buf, AF_DRUM_MAX_EVENTS_PER_BAR);
    bool b1_has_4a_ghost = false;
    for (size_t i = 0u; i < n00a_b1; ++i) {
        if (buf[i].piece == AF_DRUM_GHOST_SNARE && fabs(buf[i].raw_beat_in_bar - 3.75) < 1e-6) b1_has_4a_ghost = true;
    }
    assert(!b1_has_4a_ghost);

    size_t n00a_b2 = af_render_drum_bar_v2(0u, 1u, 8u, 84.0, true, 0.65, buf, AF_DRUM_MAX_EVENTS_PER_BAR);
    bool b2_has_4a_ghost = false;
    for (size_t i = 0u; i < n00a_b2; ++i) {
        if (buf[i].piece == AF_DRUM_GHOST_SNARE && fabs(buf[i].raw_beat_in_bar - 3.75) < 1e-6) b2_has_4a_ghost = true;
    }
    assert(b2_has_4a_ghost);

    size_t n03a = af_render_drum_bar_v2(6u, 0u, 8u, 78.0, true, 0.0, buf, AF_DRUM_MAX_EVENTS_PER_BAR);
    int swirl_cnt = 0, tap_cnt = 0, closed_hat_cnt = 0;
    for (size_t i = 0u; i < n03a; ++i) {
        assert(buf[i].gm_program_0based == 40u);
        if (buf[i].piece == AF_DRUM_BRUSH_SWIRL) { assert_near(buf[i].duration_beats, 0.95, 1e-6, "03A swirl dur"); swirl_cnt++; }
        if (buf[i].piece == AF_DRUM_BRUSH_TAP) tap_cnt++;
        if (buf[i].gm_note == 42u) closed_hat_cnt++;
    }
    assert(closed_hat_cnt == 0 && swirl_cnt == 4 && tap_cnt == 4);

    size_t n09a_b4 = af_render_drum_bar_v2(18u, 3u, 8u, 70.0, true, 0.65, buf, AF_DRUM_MAX_EVENTS_PER_BAR);
    for (size_t i = 0u; i < n09a_b4; ++i) {
        assert(buf[i].raw_beat_in_bar < 3.0);
    }

    printf("ALL AFE GROOVE V2 TESTS PASSED (20 kits x 8 bars, peak=%zu events/bar)\n", peak);
    return 0;
}
```

### 5.2 主机端一键编译与自检命令

```bash
gcc -std=gnu17 -O2 -Wall -Wextra -Werror \
    auraflow_groove_v2.c test_auraflow_groove_v2.c -lm -o test_auraflow_groove_v2 \
&& ./test_auraflow_groove_v2
```

本次交付前实测输出：

```text
ALL AFE GROOVE V2 TESTS PASSED (20 kits x 8 bars, peak=22 events/bar)
```

### 5.3 超出单 16 格位掩码表达力的真实示例与最小 C 接口扩充（提案）

当前 2.0 中已有 **1 处真实超出“单小节 16 格静态位掩码”的场景**：`GK-00A` 的 `4a` 弱击（step 15）只允许在**偶数小节**触发、奇数小节不触发；若后续引入真 32 分音符 Drag/Flam 或 12/8 三连音过门（如 `3.3333B`），单 16 格掩码同样无法表达。

建议 AFE 在 v2.1 中仅做以下**最小非破坏性扩充**（保持 `.rodata` 零动态分配）：

```c
/* 1. 将 AfDrumKitV2 中的 ghost_mask 拆分为奇偶双掩码，彻底消除 GK-00A 硬编码特判 */
uint16_t ghost_mask_a; /* Odd bar ghost mask  (GK-00A = 0x0000u) */
uint16_t ghost_mask_b; /* Even bar ghost mask (GK-00A = 0x8000u, step 15 / 4a) */

/* 2. 可选格间微事件只读表（支持三连音过门、32分拖拽音、独立刷尾） */
typedef struct {
    uint8_t     bar_parity;     /* 0 = odd only, 1 = even only, 2 = both */
    uint8_t     beat_num;       /* 分子：精确有理拍位 = beat_num / beat_den (如 10/3 = 3.3333B) */
    uint8_t     beat_den;       /* 分母：3=三连, 4=16分, 8=32分 */
    AfDrumPiece piece;
    uint8_t     velocity;
    uint8_t     dur_16ths;      /* 持时（以 1/16 拍为单位） */
} AfSubgridMicroEvent;
```

### 5.4 2.0 实跑 2 小节参考事件表（直接由 Live 2.0 引擎与 C17 交叉核对导出）

覆盖全部 5 种风格及 3 项重点审校鼓谱（`GK-00A, GK-02A, GK-03A, GK-04A, GK-05A, GK-07A, GK-09A`，常规非过门 2 小节循环，`ornament_prob = 0.65`）：

#### GK-00A（Lo-fi · 84 BPM · Ch10 PC 0 Standard Kit · 共 24 条 2 小节事件）

| 鼓谱 ID | 小节 | 原始拍位 | 演奏拍位 | 480 PPQ Tick | GM 音号(PC) · 鼓件 | 力度 | 持时 | Bass 跟奏/留白 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GK-00A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 42 (PC 0) · 闭镲 Closed Hat | 78 | 0.16B | — |
| GK-00A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-00A | Bar 1 | 1& (`0.50`) | `0.6200` | `298` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-00A | Bar 1 | 2 (`1.00`) | `1.0000` | `480` | GM 42 (PC 0) · 闭镲 Closed Hat | 78 | 0.16B | — |
| GK-00A | Bar 1 | 2 (`1.00`) | `1.0080` | `484` | GM 38 (PC 0) · 主军鼓 Snare | 98 | 0.32B | — |
| GK-00A | Bar 1 | 2& (`1.50`) | `1.6200` | `778` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-00A | Bar 1 | 2& (`1.50`) | `1.6200` | `778` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-00A | Bar 1 | 3 (`2.00`) | `2.0000` | `960` | GM 42 (PC 0) · 闭镲 Closed Hat | 78 | 0.16B | — |
| GK-00A | Bar 1 | 3& (`2.50`) | `2.6200` | `1258` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-00A | Bar 1 | 4 (`3.00`) | `3.0000` | `1440` | GM 42 (PC 0) · 闭镲 Closed Hat | 78 | 0.16B | — |
| GK-00A | Bar 1 | 4 (`3.00`) | `3.0080` | `1444` | GM 38 (PC 0) · 主军鼓 Snare | 104 | 0.32B | — |
| GK-00A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 42 (PC 0) · 闭镲 Closed Hat | 78 | 0.16B | — |
| GK-00A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-00A | Bar 2 | 1& (`0.50`) | `0.6200` | `298` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-00A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 42 (PC 0) · 闭镲 Closed Hat | 78 | 0.16B | — |
| GK-00A | Bar 2 | 2 (`1.00`) | `1.0080` | `484` | GM 38 (PC 0) · 主军鼓 Snare | 98 | 0.32B | — |
| GK-00A | Bar 2 | 2& (`1.50`) | `1.6200` | `778` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-00A | Bar 2 | 2& (`1.50`) | `1.6200` | `778` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-00A | Bar 2 | 3 (`2.00`) | `2.0000` | `960` | GM 42 (PC 0) · 闭镲 Closed Hat | 78 | 0.16B | — |
| GK-00A | Bar 2 | 3& (`2.50`) | `2.6200` | `1258` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-00A | Bar 2 | 3& (`2.50`) | `2.6200` | `1258` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-00A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 42 (PC 0) · 闭镲 Closed Hat | 78 | 0.16B | — |
| GK-00A | Bar 2 | 4 (`3.00`) | `3.0080` | `1444` | GM 38 (PC 0) · 主军鼓 Snare | 104 | 0.32B | — |
| GK-00A | Bar 2 | 4a (`3.75`) | `3.8140` | `1831` | GM 37 (PC 0) · 边击/鬼音 Side-Stick | 52 | 0.14B | — |

#### GK-02A（Jazz · 94 BPM · Ch10 PC 0 Standard Kit · 共 26 条 2 小节事件）

| 鼓谱 ID | 小节 | 原始拍位 | 演奏拍位 | 480 PPQ Tick | GM 音号(PC) · 鼓件 | 力度 | 持时 | Bass 跟奏/留白 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GK-02A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 51 (PC 0) · 叮叮镲 Ride | 72 | 0.22B | — |
| GK-02A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 82 | 0.38B | Bass 跟奏锁点 |
| GK-02A | Bar 1 | 2 (`1.00`) | `1.0000` | `480` | GM 51 (PC 0) · 叮叮镲 Ride | 78 | 0.22B | Bass 独立脉冲拍 |
| GK-02A | Bar 1 | 2 (`1.00`) | `1.0000` | `480` | GM 44 (PC 0) · 脚镲 Pedal Hat | 62 | 0.14B | Bass 独立脉冲拍 |
| GK-02A | Bar 1 | 2& (`1.50`) | `1.6667` | `800` | GM 51 (PC 0) · 叮叮镲 Ride | 62 | 0.22B | — |
| GK-02A | Bar 1 | 2& (`1.50`) | `1.6692` | `801` | GM 37 (PC 0) · 边击/鬼音 Side-Stick | 42 | 0.14B | — |
| GK-02A | Bar 1 | 3 (`2.00`) | `2.0000` | `960` | GM 51 (PC 0) · 叮叮镲 Ride | 72 | 0.22B | — |
| GK-02A | Bar 1 | 3 (`2.00`) | `2.0000` | `960` | GM 36 (PC 0) · 底鼓 Kick | 68 | 0.38B | Bass 跟奏锁点 |
| GK-02A | Bar 1 | 4 (`3.00`) | `3.0000` | `1440` | GM 51 (PC 0) · 叮叮镲 Ride | 78 | 0.22B | Bass 独立脉冲拍 |
| GK-02A | Bar 1 | 4 (`3.00`) | `3.0000` | `1440` | GM 44 (PC 0) · 脚镲 Pedal Hat | 62 | 0.14B | Bass 独立脉冲拍 |
| GK-02A | Bar 1 | 4& (`3.50`) | `3.6667` | `1760` | GM 51 (PC 0) · 叮叮镲 Ride | 62 | 0.22B | — |
| GK-02A | Bar 1 | 4& (`3.50`) | `3.6717` | `1762` | GM 37 (PC 0) · 边击/鬼音 Side-Stick | 84 | 0.32B | — |
| GK-02A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 51 (PC 0) · 叮叮镲 Ride | 72 | 0.22B | — |
| GK-02A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 82 | 0.38B | Bass 跟奏锁点 |
| GK-02A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 51 (PC 0) · 叮叮镲 Ride | 78 | 0.22B | — |
| GK-02A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 44 (PC 0) · 脚镲 Pedal Hat | 62 | 0.14B | — |
| GK-02A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 36 (PC 0) · 底鼓 Kick | 68 | 0.38B | Bass 跟奏锁点 |
| GK-02A | Bar 2 | 2& (`1.50`) | `1.6667` | `800` | GM 51 (PC 0) · 叮叮镲 Ride | 62 | 0.22B | — |
| GK-02A | Bar 2 | 2& (`1.50`) | `1.6692` | `801` | GM 37 (PC 0) · 边击/鬼音 Side-Stick | 42 | 0.14B | — |
| GK-02A | Bar 2 | 3 (`2.00`) | `2.0000` | `960` | GM 51 (PC 0) · 叮叮镲 Ride | 72 | 0.22B | — |
| GK-02A | Bar 2 | 3 (`2.00`) | `2.0000` | `960` | GM 36 (PC 0) · 底鼓 Kick | 68 | 0.38B | Bass 跟奏锁点 |
| GK-02A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 51 (PC 0) · 叮叮镲 Ride | 78 | 0.22B | — |
| GK-02A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 44 (PC 0) · 脚镲 Pedal Hat | 62 | 0.14B | — |
| GK-02A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 36 (PC 0) · 底鼓 Kick | 68 | 0.38B | Bass 跟奏锁点 |
| GK-02A | Bar 2 | 4& (`3.50`) | `3.6667` | `1760` | GM 51 (PC 0) · 叮叮镲 Ride | 62 | 0.22B | — |
| GK-02A | Bar 2 | 4& (`3.50`) | `3.6717` | `1762` | GM 37 (PC 0) · 边击/鬼音 Side-Stick | 84 | 0.32B | — |

#### GK-03A（Jazz · 78 BPM · Ch10 PC 40 Brush Kit · 共 24 条 2 小节事件）

| 鼓谱 ID | 小节 | 原始拍位 | 演奏拍位 | 480 PPQ Tick | GM 音号(PC) · 鼓件 | 力度 | 持时 | Bass 跟奏/留白 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GK-03A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 40 (PC 40) · 钢刷扫圈 Brush Swirl | 62 | 0.95B | — |
| GK-03A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 40) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-03A | Bar 1 | 2 (`1.00`) | `1.0000` | `480` | GM 40 (PC 40) · 钢刷扫圈 Brush Swirl | 54 | 0.95B | — |
| GK-03A | Bar 1 | 2 (`1.00`) | `1.0000` | `480` | GM 44 (PC 40) · 脚镲 Pedal Hat | 62 | 0.14B | — |
| GK-03A | Bar 1 | 2 (`1.00`) | `1.0000` | `480` | GM 38 (PC 40) · 钢刷轻点 Brush Tap | 68 | 0.18B | — |
| GK-03A | Bar 1 | 2& (`1.50`) | `1.6200` | `778` | GM 38 (PC 40) · 钢刷轻点 Brush Tap | 54 | 0.14B | — |
| GK-03A | Bar 1 | 3 (`2.00`) | `2.0000` | `960` | GM 40 (PC 40) · 钢刷扫圈 Brush Swirl | 62 | 0.95B | — |
| GK-03A | Bar 1 | 3 (`2.00`) | `2.0000` | `960` | GM 36 (PC 40) · 底鼓 Kick | 90 | 0.38B | Bass 跟奏锁点 |
| GK-03A | Bar 1 | 4 (`3.00`) | `3.0000` | `1440` | GM 40 (PC 40) · 钢刷扫圈 Brush Swirl | 54 | 0.95B | — |
| GK-03A | Bar 1 | 4 (`3.00`) | `3.0000` | `1440` | GM 44 (PC 40) · 脚镲 Pedal Hat | 62 | 0.14B | — |
| GK-03A | Bar 1 | 4 (`3.00`) | `3.0000` | `1440` | GM 38 (PC 40) · 钢刷轻点 Brush Tap | 68 | 0.18B | — |
| GK-03A | Bar 1 | 4& (`3.50`) | `3.6200` | `1738` | GM 38 (PC 40) · 钢刷轻点 Brush Tap | 54 | 0.14B | — |
| GK-03A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 40 (PC 40) · 钢刷扫圈 Brush Swirl | 62 | 0.95B | — |
| GK-03A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 40) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-03A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 40 (PC 40) · 钢刷扫圈 Brush Swirl | 54 | 0.95B | — |
| GK-03A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 44 (PC 40) · 脚镲 Pedal Hat | 62 | 0.14B | — |
| GK-03A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 38 (PC 40) · 钢刷轻点 Brush Tap | 68 | 0.18B | — |
| GK-03A | Bar 2 | 2& (`1.50`) | `1.6200` | `778` | GM 38 (PC 40) · 钢刷轻点 Brush Tap | 54 | 0.14B | — |
| GK-03A | Bar 2 | 3 (`2.00`) | `2.0000` | `960` | GM 40 (PC 40) · 钢刷扫圈 Brush Swirl | 62 | 0.95B | — |
| GK-03A | Bar 2 | 3 (`2.00`) | `2.0000` | `960` | GM 36 (PC 40) · 底鼓 Kick | 90 | 0.38B | Bass 跟奏锁点 |
| GK-03A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 40 (PC 40) · 钢刷扫圈 Brush Swirl | 54 | 0.95B | — |
| GK-03A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 44 (PC 40) · 脚镲 Pedal Hat | 62 | 0.14B | — |
| GK-03A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 38 (PC 40) · 钢刷轻点 Brush Tap | 68 | 0.18B | — |
| GK-03A | Bar 2 | 4& (`3.50`) | `3.6200` | `1738` | GM 38 (PC 40) · 钢刷轻点 Brush Tap | 54 | 0.14B | — |

#### GK-04A（R&B · 78 BPM · Ch10 PC 0 Standard Kit · 共 28 条 2 小节事件）

| 鼓谱 ID | 小节 | 原始拍位 | 演奏拍位 | 480 PPQ Tick | GM 音号(PC) · 鼓件 | 力度 | 持时 | Bass 跟奏/留白 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GK-04A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 42 (PC 0) · 闭镲 Closed Hat | 74 | 0.16B | — |
| GK-04A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-04A | Bar 1 | 1& (`0.50`) | `0.5000` | `240` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-04A | Bar 1 | 2 (`1.00`) | `1.0000` | `480` | GM 42 (PC 0) · 闭镲 Closed Hat | 74 | 0.16B | — |
| GK-04A | Bar 1 | 2 (`1.00`) | `1.0140` | `487` | GM 38 (PC 0) · 主军鼓 Snare | 98 | 0.32B | — |
| GK-04A | Bar 1 | 2& (`1.50`) | `1.5000` | `720` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-04A | Bar 1 | 2& (`1.50`) | `1.5000` | `720` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-04A | Bar 1 | 2a (`1.75`) | `1.7970` | `863` | GM 37 (PC 0) · 边击/鬼音 Side-Stick | 52 | 0.14B | — |
| GK-04A | Bar 1 | 3 (`2.00`) | `2.0000` | `960` | GM 42 (PC 0) · 闭镲 Closed Hat | 74 | 0.16B | — |
| GK-04A | Bar 1 | 3& (`2.50`) | `2.5000` | `1200` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-04A | Bar 1 | 3& (`2.50`) | `2.5000` | `1200` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-04A | Bar 1 | 4 (`3.00`) | `3.0000` | `1440` | GM 42 (PC 0) · 闭镲 Closed Hat | 74 | 0.16B | — |
| GK-04A | Bar 1 | 4 (`3.00`) | `3.0140` | `1447` | GM 38 (PC 0) · 主军鼓 Snare | 104 | 0.32B | — |
| GK-04A | Bar 1 | 4& (`3.50`) | `3.5000` | `1680` | GM 46 (PC 0) · 开镲 Open Hat | 68 | 0.34B | — |
| GK-04A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 42 (PC 0) · 闭镲 Closed Hat | 74 | 0.16B | — |
| GK-04A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-04A | Bar 2 | 1& (`0.50`) | `0.5000` | `240` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-04A | Bar 2 | 1a (`0.75`) | `0.7900` | `379` | GM 36 (PC 0) · 底鼓 Kick | 90 | 0.38B | Bass 跟奏锁点 |
| GK-04A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 42 (PC 0) · 闭镲 Closed Hat | 74 | 0.16B | — |
| GK-04A | Bar 2 | 2 (`1.00`) | `1.0140` | `487` | GM 38 (PC 0) · 主军鼓 Snare | 98 | 0.32B | — |
| GK-04A | Bar 2 | 2& (`1.50`) | `1.5000` | `720` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-04A | Bar 2 | 2a (`1.75`) | `1.7970` | `863` | GM 37 (PC 0) · 边击/鬼音 Side-Stick | 52 | 0.14B | — |
| GK-04A | Bar 2 | 3 (`2.00`) | `2.0000` | `960` | GM 42 (PC 0) · 闭镲 Closed Hat | 74 | 0.16B | — |
| GK-04A | Bar 2 | 3& (`2.50`) | `2.5000` | `1200` | GM 42 (PC 0) · 闭镲 Closed Hat | 52 | 0.16B | — |
| GK-04A | Bar 2 | 3& (`2.50`) | `2.5000` | `1200` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-04A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 42 (PC 0) · 闭镲 Closed Hat | 74 | 0.16B | — |
| GK-04A | Bar 2 | 4 (`3.00`) | `3.0140` | `1447` | GM 38 (PC 0) · 主军鼓 Snare | 104 | 0.32B | — |
| GK-04A | Bar 2 | 4& (`3.50`) | `3.5000` | `1680` | GM 46 (PC 0) · 开镲 Open Hat | 68 | 0.34B | — |

#### GK-05A（R&B · 68 BPM · Ch10 PC 0 Standard Kit · 共 27 条 2 小节事件）

| 鼓谱 ID | 小节 | 原始拍位 | 演奏拍位 | 480 PPQ Tick | GM 音号(PC) · 鼓件 | 力度 | 持时 | Bass 跟奏/留白 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GK-05A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 42 (PC 0) · 闭镲 Closed Hat | 70 | 0.16B | — |
| GK-05A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-05A | Bar 1 | 1& (`0.50`) | `0.5000` | `240` | GM 42 (PC 0) · 闭镲 Closed Hat | 50 | 0.16B | — |
| GK-05A | Bar 1 | 2 (`1.00`) | `1.0000` | `480` | GM 42 (PC 0) · 闭镲 Closed Hat | 70 | 0.16B | — |
| GK-05A | Bar 1 | 2& (`1.50`) | `1.5000` | `720` | GM 42 (PC 0) · 闭镲 Closed Hat | 50 | 0.16B | — |
| GK-05A | Bar 1 | 2& (`1.50`) | `1.5000` | `720` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-05A | Bar 1 | 2a (`1.75`) | `1.7860` | `857` | GM 37 (PC 0) · 边击/鬼音 Side-Stick | 52 | 0.14B | — |
| GK-05A | Bar 1 | 3 (`2.00`) | `2.0000` | `960` | GM 42 (PC 0) · 闭镲 Closed Hat | 70 | 0.16B | — |
| GK-05A | Bar 1 | 3 (`2.00`) | `2.0120` | `966` | GM 38 (PC 0) · 主军鼓 Snare | 104 | 0.32B | — |
| GK-05A | Bar 1 | 3& (`2.50`) | `2.5000` | `1200` | GM 42 (PC 0) · 闭镲 Closed Hat | 50 | 0.16B | — |
| GK-05A | Bar 1 | 3& (`2.50`) | `2.5000` | `1200` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-05A | Bar 1 | 4 (`3.00`) | `3.0000` | `1440` | GM 42 (PC 0) · 闭镲 Closed Hat | 70 | 0.16B | — |
| GK-05A | Bar 1 | 4& (`3.50`) | `3.5000` | `1680` | GM 46 (PC 0) · 开镲 Open Hat | 68 | 0.34B | — |
| GK-05A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 42 (PC 0) · 闭镲 Closed Hat | 70 | 0.16B | — |
| GK-05A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-05A | Bar 2 | 1& (`0.50`) | `0.5000` | `240` | GM 42 (PC 0) · 闭镲 Closed Hat | 50 | 0.16B | — |
| GK-05A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 42 (PC 0) · 闭镲 Closed Hat | 70 | 0.16B | — |
| GK-05A | Bar 2 | 2& (`1.50`) | `1.5000` | `720` | GM 42 (PC 0) · 闭镲 Closed Hat | 50 | 0.16B | — |
| GK-05A | Bar 2 | 2& (`1.50`) | `1.5000` | `720` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-05A | Bar 2 | 2a (`1.75`) | `1.7860` | `857` | GM 37 (PC 0) · 边击/鬼音 Side-Stick | 52 | 0.14B | — |
| GK-05A | Bar 2 | 3 (`2.00`) | `2.0000` | `960` | GM 42 (PC 0) · 闭镲 Closed Hat | 70 | 0.16B | — |
| GK-05A | Bar 2 | 3 (`2.00`) | `2.0120` | `966` | GM 38 (PC 0) · 主军鼓 Snare | 104 | 0.32B | — |
| GK-05A | Bar 2 | 3& (`2.50`) | `2.5000` | `1200` | GM 42 (PC 0) · 闭镲 Closed Hat | 50 | 0.16B | — |
| GK-05A | Bar 2 | 3& (`2.50`) | `2.5000` | `1200` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-05A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 42 (PC 0) · 闭镲 Closed Hat | 70 | 0.16B | — |
| GK-05A | Bar 2 | 4& (`3.50`) | `3.5000` | `1680` | GM 46 (PC 0) · 开镲 Open Hat | 68 | 0.34B | — |
| GK-05A | Bar 2 | 4a (`3.75`) | `3.7800` | `1814` | GM 36 (PC 0) · 底鼓 Kick | 90 | 0.38B | **鼓手独踩（Bass 禁跟）** |

#### GK-07A（Pop · 76 BPM · Ch10 PC 0 Standard Kit · 共 42 条 2 小节事件）

| 鼓谱 ID | 小节 | 原始拍位 | 演奏拍位 | 480 PPQ Tick | GM 音号(PC) · 鼓件 | 力度 | 持时 | Bass 跟奏/留白 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GK-07A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 42 (PC 0) · 闭镲 Closed Hat | 76 | 0.16B | — |
| GK-07A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-07A | Bar 1 | 1e (`0.25`) | `0.2500` | `120` | GM 42 (PC 0) · 闭镲 Closed Hat | 44 | 0.16B | — |
| GK-07A | Bar 1 | 1& (`0.50`) | `0.5000` | `240` | GM 42 (PC 0) · 闭镲 Closed Hat | 60 | 0.16B | — |
| GK-07A | Bar 1 | 1a (`0.75`) | `0.7500` | `360` | GM 42 (PC 0) · 闭镲 Closed Hat | 48 | 0.16B | — |
| GK-07A | Bar 1 | 2 (`1.00`) | `1.0000` | `480` | GM 42 (PC 0) · 闭镲 Closed Hat | 76 | 0.16B | — |
| GK-07A | Bar 1 | 2 (`1.00`) | `1.0000` | `480` | GM 38 (PC 0) · 主军鼓 Snare | 98 | 0.32B | — |
| GK-07A | Bar 1 | 2e (`1.25`) | `1.2500` | `600` | GM 42 (PC 0) · 闭镲 Closed Hat | 44 | 0.16B | — |
| GK-07A | Bar 1 | 2& (`1.50`) | `1.5000` | `720` | GM 42 (PC 0) · 闭镲 Closed Hat | 60 | 0.16B | — |
| GK-07A | Bar 1 | 2a (`1.75`) | `1.7500` | `840` | GM 42 (PC 0) · 闭镲 Closed Hat | 48 | 0.16B | — |
| GK-07A | Bar 1 | 3 (`2.00`) | `2.0000` | `960` | GM 42 (PC 0) · 闭镲 Closed Hat | 76 | 0.16B | — |
| GK-07A | Bar 1 | 3 (`2.00`) | `2.0000` | `960` | GM 36 (PC 0) · 底鼓 Kick | 90 | 0.38B | Bass 跟奏锁点 |
| GK-07A | Bar 1 | 3e (`2.25`) | `2.2500` | `1080` | GM 42 (PC 0) · 闭镲 Closed Hat | 44 | 0.16B | — |
| GK-07A | Bar 1 | 3& (`2.50`) | `2.5000` | `1200` | GM 42 (PC 0) · 闭镲 Closed Hat | 60 | 0.16B | — |
| GK-07A | Bar 1 | 3& (`2.50`) | `2.5000` | `1200` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-07A | Bar 1 | 3a (`2.75`) | `2.7500` | `1320` | GM 42 (PC 0) · 闭镲 Closed Hat | 48 | 0.16B | — |
| GK-07A | Bar 1 | 4 (`3.00`) | `3.0000` | `1440` | GM 42 (PC 0) · 闭镲 Closed Hat | 76 | 0.16B | — |
| GK-07A | Bar 1 | 4 (`3.00`) | `3.0000` | `1440` | GM 38 (PC 0) · 主军鼓 Snare | 104 | 0.32B | — |
| GK-07A | Bar 1 | 4e (`3.25`) | `3.2500` | `1560` | GM 42 (PC 0) · 闭镲 Closed Hat | 44 | 0.16B | — |
| GK-07A | Bar 1 | 4& (`3.50`) | `3.5000` | `1680` | GM 46 (PC 0) · 开镲 Open Hat | 68 | 0.34B | — |
| GK-07A | Bar 1 | 4a (`3.75`) | `3.7500` | `1800` | GM 42 (PC 0) · 闭镲 Closed Hat | 48 | 0.16B | — |
| GK-07A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 42 (PC 0) · 闭镲 Closed Hat | 76 | 0.16B | — |
| GK-07A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-07A | Bar 2 | 1e (`0.25`) | `0.2500` | `120` | GM 42 (PC 0) · 闭镲 Closed Hat | 44 | 0.16B | — |
| GK-07A | Bar 2 | 1& (`0.50`) | `0.5000` | `240` | GM 42 (PC 0) · 闭镲 Closed Hat | 60 | 0.16B | — |
| GK-07A | Bar 2 | 1a (`0.75`) | `0.7500` | `360` | GM 42 (PC 0) · 闭镲 Closed Hat | 48 | 0.16B | — |
| GK-07A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 42 (PC 0) · 闭镲 Closed Hat | 76 | 0.16B | — |
| GK-07A | Bar 2 | 2 (`1.00`) | `1.0000` | `480` | GM 38 (PC 0) · 主军鼓 Snare | 98 | 0.32B | — |
| GK-07A | Bar 2 | 2e (`1.25`) | `1.2500` | `600` | GM 42 (PC 0) · 闭镲 Closed Hat | 44 | 0.16B | — |
| GK-07A | Bar 2 | 2& (`1.50`) | `1.5000` | `720` | GM 42 (PC 0) · 闭镲 Closed Hat | 60 | 0.16B | — |
| GK-07A | Bar 2 | 2& (`1.50`) | `1.5000` | `720` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-07A | Bar 2 | 2a (`1.75`) | `1.7500` | `840` | GM 42 (PC 0) · 闭镲 Closed Hat | 48 | 0.16B | — |
| GK-07A | Bar 2 | 3 (`2.00`) | `2.0000` | `960` | GM 42 (PC 0) · 闭镲 Closed Hat | 76 | 0.16B | — |
| GK-07A | Bar 2 | 3 (`2.00`) | `2.0000` | `960` | GM 36 (PC 0) · 底鼓 Kick | 90 | 0.38B | Bass 跟奏锁点 |
| GK-07A | Bar 2 | 3e (`2.25`) | `2.2500` | `1080` | GM 42 (PC 0) · 闭镲 Closed Hat | 44 | 0.16B | — |
| GK-07A | Bar 2 | 3& (`2.50`) | `2.5000` | `1200` | GM 42 (PC 0) · 闭镲 Closed Hat | 60 | 0.16B | — |
| GK-07A | Bar 2 | 3a (`2.75`) | `2.7500` | `1320` | GM 42 (PC 0) · 闭镲 Closed Hat | 48 | 0.16B | — |
| GK-07A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 42 (PC 0) · 闭镲 Closed Hat | 76 | 0.16B | — |
| GK-07A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 38 (PC 0) · 主军鼓 Snare | 104 | 0.32B | — |
| GK-07A | Bar 2 | 4e (`3.25`) | `3.2500` | `1560` | GM 42 (PC 0) · 闭镲 Closed Hat | 44 | 0.16B | — |
| GK-07A | Bar 2 | 4& (`3.50`) | `3.5000` | `1680` | GM 46 (PC 0) · 开镲 Open Hat | 68 | 0.34B | — |
| GK-07A | Bar 2 | 4a (`3.75`) | `3.7500` | `1800` | GM 42 (PC 0) · 闭镲 Closed Hat | 48 | 0.16B | — |

#### GK-09A（Pianosong · 70 BPM · Ch10 PC 0 Standard Kit · 共 15 条 2 小节事件）

| 鼓谱 ID | 小节 | 原始拍位 | 演奏拍位 | 480 PPQ Tick | GM 音号(PC) · 鼓件 | 力度 | 持时 | Bass 跟奏/留白 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GK-09A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 42 (PC 0) · 闭镲 Closed Hat | 68 | 0.16B | — |
| GK-09A | Bar 1 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-09A | Bar 1 | 1& (`0.50`) | `0.5000` | `240` | GM 42 (PC 0) · 闭镲 Closed Hat | 50 | 0.16B | — |
| GK-09A | Bar 1 | 2& (`1.50`) | `1.5000` | `720` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-09A | Bar 1 | 3 (`2.00`) | `2.0000` | `960` | GM 42 (PC 0) · 闭镲 Closed Hat | 68 | 0.16B | — |
| GK-09A | Bar 1 | 3 (`2.00`) | `2.0080` | `964` | GM 38 (PC 0) · 主军鼓 Snare | 104 | 0.32B | — |
| GK-09A | Bar 1 | 3& (`2.50`) | `2.5000` | `1200` | GM 42 (PC 0) · 闭镲 Closed Hat | 50 | 0.16B | — |
| GK-09A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 42 (PC 0) · 闭镲 Closed Hat | 68 | 0.16B | — |
| GK-09A | Bar 2 | 1 (`0.00`) | `0.0000` | `0` | GM 36 (PC 0) · 底鼓 Kick | 106 | 0.38B | Bass 跟奏锁点 |
| GK-09A | Bar 2 | 1& (`0.50`) | `0.5000` | `240` | GM 42 (PC 0) · 闭镲 Closed Hat | 50 | 0.16B | — |
| GK-09A | Bar 2 | 2& (`1.50`) | `1.5000` | `720` | GM 36 (PC 0) · 底鼓 Kick | 98 | 0.38B | Bass 跟奏锁点 |
| GK-09A | Bar 2 | 3 (`2.00`) | `2.0000` | `960` | GM 42 (PC 0) · 闭镲 Closed Hat | 68 | 0.16B | — |
| GK-09A | Bar 2 | 3 (`2.00`) | `2.0080` | `964` | GM 38 (PC 0) · 主军鼓 Snare | 104 | 0.32B | — |
| GK-09A | Bar 2 | 3& (`2.50`) | `2.5000` | `1200` | GM 42 (PC 0) · 闭镲 Closed Hat | 50 | 0.16B | — |
| GK-09A | Bar 2 | 4 (`3.00`) | `3.0000` | `1440` | GM 36 (PC 0) · 底鼓 Kick | 90 | 0.38B | **鼓手独踩（Bass 禁跟）** |

### 5.5 工程验收状态边界（已验证项 vs 仍需 DREAM SAM5504 上板实听项）

| 验收类别 | 状态 | 具体内容 |
| :--- | :--- | :--- |
| **C17 编译与静态安全** | **已验证** | `auraflow_groove_v2.h/.c/test` 通过 `gcc -std=gnu17 -O2 -Wall -Wextra -Werror`，无警告、零 `malloc`、单小节事件峰值 `22 <= 32` |
| **C17 ↔ TS 2.0 比特级一致** | **已验证** | 20 套鼓谱 × 8 小节共 **1910 条事件**（拍位、480 PPQ Tick、GM 音号、Program、力度、持时、Fill 标记）**0 差异** |
| **逻辑与位掩码互斥** | **已验证** | 全部 20 套鼓谱均满足 `(bass_follow_mask_a & drum_only_kick_mask_a) == 0` 与 `(bass_follow_mask_b & drum_only_kick_mask_b) == 0`，并覆盖全 Kick 锚点 |
| **96 / 480 PPQ 与高速/慢速护栏** | **已验证** | 已通过单元测试校验 96/480 PPQ 落点、Jazz 真 `2/3`（800t）、140 BPM 16 分压缩与 50 BPM 28ms/18ms/12ms 钳制 |
| **DREAM SAM5504 `PC 40` 钢刷质感** | **待上板实听** | `GK-03A`（GM 40 0.95B 四分长扫 + GM 38 Tap）以及 `GK-02B / 03B / 05B / 08B` 在 SAM5504 实体芯片上 `PC 40` Brush Swirl 的包络尾音长度与响度平衡（v62/v54/v76 是否需要 ±8 微调） |
| **`GK-08A` 在 `PC 0` 下 GM 40 听感** | **待上板实听** | 当前 2.0 实跑中 `GK-08A` 处于 `PC 0` 且 `2&` 鬼音发 GM 40 (v48)；请上板确认 SAM5504 听感，若偏电鼓感建议按 1.4 提案 C 改为 GM 37 或切 PC 40 |
| **同速双盲对比实机复核** | **待上板实听** | 在 ESP32-S3 + SAM5504 实体板上复核 `00A vs 04A @ 80 BPM`、`05A vs 09A @ 70 BPM`，确认含 Bass 与 Piano 时的混音平衡 |
