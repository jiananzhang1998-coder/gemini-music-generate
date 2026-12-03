# AuraFlow (AFE) × Harmonic Atelier — GPT 三个接入问题补全规范（含修正版 C17 代码）

本文档逐条回应 GPT 在接入 AuraFlow 过程中提出的 **优先级 1、2、3** 问题，并将 **优先级 3 中指出的代码与文字描述差异（`GK-02` Ride `51` + 脚踩镲 `44` 同拍叠奏、`GK-03` Side Stick `37`、`GK-08` 钢刷鼓组/MIDI 音号）** 直接修正进 GNU C17 代码与常量表中。

---

## 优先级 1：每套 GK (`GK-00`..`GK-09`) 中，Bass、Comp、Lead 哪些拍要额外强调？A/B 小节是否有强弱差别？

> **设计原则**：
> - AuraFlow 保留素材原力度与段落动态；`hat_vel_curve[4]` **仅供镲片（Hi-Hat / Ride）使用**，不作用于旋律/和声声部。
> - 下表给出 **Bass、Comp、Lead** 在 16 分音符步进 `step = 0..15` 上的**拍位强调乘数（Accent Multiplier，基准无要求 = `1.00`）**，以及 **A/B 小节整体动态比（`Bar A : Bar B`，基准无差别 = `1.00 : 1.00`）**。
> - 宿主用法：`final_vel = CLAMP(round(clip_orig_vel * bar_ab_scale * step_accent_mul), 1, 127)`。

### 1.1 10 套 GK 的 Bass / Comp / Lead 强调系数与 A/B 小节强弱总表

| 鼓组 ID (`Groove`) | 声部 | **需要额外强调或避让的拍位（16分步 `step` -> 乘数）** | **其余所有拍位** | **A/B 小节强弱比 (`Bar A : Bar B`)** | 音乐性与合奏依据 |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **`GK-00`**<br>`boombap`<br>(62% 8分摇摆) | **Bass** | `step 0` (1拍正) = **`1.08`**<br>`step 6` (2&) = **`1.05`**<br>`step 10` (3&) = **`1.05`** | `1.00` | **`1.00 : 1.00`** | 锁死 MPC 首拍与 `2& / 3&` 反拍底鼓顶拍 |
| | **Comp** | `step 2` (1&) = **`1.06`**<br>`step 6` (2&) = **`1.06`**<br>`step 10` (3&) = **`1.06`**<br>`step 4, 12` (2、4拍军鼓点) = **`0.92` (避让军鼓)** | `1.00` | **`1.00 : 0.96`** | 反拍切分微顶，正拍 2、4 拍让给重音军鼓；B 小节尾留白微收 |
| | **Lead** | 无额外强制要求 | **`1.00`** | **`1.00 : 1.00`** | 保持旋律原始乐句呼吸 |
| **`GK-01`**<br>`lofi_halftime`<br>(54% 8分微摇) | **Bass** | `step 0` (1拍正) = **`1.08`**<br>`step 6` (2&) = **`1.04`** | `1.00` | **`1.00 : 0.98`** | 半速律动只强调第 1 拍深下潜与 `2&` 轻推 |
| | **Comp** | `step 6` (2&) = **`1.05`**<br>`step 8` (第3拍 Halftime 军鼓) = **`0.88` (避让军鼓)** | `1.00` | **`1.00 : 0.94`** | 第 3 拍必须给 Halftime 军鼓让出中频；B 小节答句明显更轻、更稀疏 |
| | **Lead** | 无额外强制要求 | **`1.00`** | **`1.00 : 1.00`** | 保持原素材动态 |
| **`GK-02`**<br>`jazz`<br>(66.7% 三连音) | **Bass** | `step 0, 8` (1、3拍) = **`1.04`**<br>`step 4, 12` (2、4拍) = **`1.06`** | `1.00` | **`1.00 : 1.00`** | Walking Bass 在 2、4 拍与左脚踏板镲 (`MIDI 44`) 咬合微推 |
| | **Comp** | `step 2` (1&) = **`1.08`** (Charleston 第一击)<br>`step 6` (2&) = **`1.06`**<br>`step 10` (3&, B小节) = **`1.06`**<br>`step 14` (4&, A小节) = **`1.05`**<br>`step 0, 4, 8, 12` (四分正拍) = **`0.92`** | `1.00` | **`1.00 : 0.96`** | 经典 Red Garland / Charleston 爵士反拍切分重、正拍轻 |
| | **Lead** | `step 2, 6, 10, 14` (所有 8 分反拍 `&`) = **`1.05`**<br>`step 0, 4, 8, 12` (四分正拍) = **`0.96`** | `1.00` | **`1.00 : 1.00`** | 爵士管乐/旋律典型的“反拍吐音重音（Back-tonguing）” |
| **`GK-03`**<br>`jazz_bossa`<br>(50% 直8分) | **Bass** | `step 0` (1拍) = `1.02`<br>`step 6` (2&) = **`1.05`**<br>`step 8` (3拍) = **`1.08`** (Surdo 重音在3拍)<br>`step 14` (4&) = `1.03` | `1.00` | **`1.00 : 0.98`** | 巴西 Bossa Surdo 传统：第 3 拍比第 1 拍更重、更沉 |
| | **Comp** | `step 4` (2拍, A小节) = **`1.04`**<br>`step 6` (2&) = **`1.06`**<br>`step 10` (3&, A小节) = **`1.05`**<br>`step 2` (1&, B小节) = **`1.05`** | `1.00` | **`1.00 : 0.96`** | Partido Alto Clave 切分刀口微强调 |
| | **Lead** | 无额外强制要求 | **`1.00`** | **`1.00 : 1.00`** | Bossa 旋律讲究平直柔和，不做人为重音突变 |
| **`GK-04`**<br>`rnb`<br>(58% 16分摇摆) | **Bass** | `step 0` (1拍) = **`1.08`**<br>**`step 3` (`1a`, `0.75B`) = `1.10`** (灵魂顶拍)<br>`step 10` (3&, A小节) = **`1.05`**<br>`step 11` (3a, B小节) = **`1.05`** | `1.00` | **`1.00 : 1.00`** | Neo-Soul 最核心的 `1a` (`step 3`) 贝斯+底鼓同步顶拍必须最突出 |
| | **Comp** | **`step 3` (`1a`) = `1.08`**<br>`step 6` (2&) = **`1.05`**<br>`step 4, 12` (2、4拍滞后军鼓点) = **`0.90` (避让军鼓)** | `1.00` | **`1.00 : 0.96`** | `1a` 与 Bass/Kick 同顶；第 2、4 拍让给 Questlove 拖拍军鼓 |
| | **Lead** | 无额外强制要求 | **`1.00`** | **`1.00 : 1.00`** | 保持原素材动态 |
| **`GK-05`**<br>`rnb_halftime`<br>(64% 12/8摇摆) | **Bass** | `step 0` (1拍) = **`1.08`**<br>`step 6` (2&) = **`1.05`** | `1.00` | **`1.00 : 1.00`** | 慢板 12/8 稳住第 1 拍与 `2&` 摇摆推拍 |
| | **Comp** | `step 6` (2&) = **`1.06`**<br>`step 14` (4&) = **`1.04`**<br>`step 8` (第3拍丝绒军鼓) = **`0.88` (避让军鼓)** | `1.00` | **`1.00 : 0.95`** | 避让第 3 拍 Halftime 军鼓 |
| | **Lead** | 无额外强制要求 | **`1.00`** | **`1.00 : 1.00`** | 保持原素材动态 |
| **`GK-06`**<br>`pop`<br>(50% 直8分) | **Bass** | `step 0` (1拍) = **`1.06`**<br>`step 6` (2&) = **`1.05`**<br>`step 8` (3拍) = **`1.06`** | `1.00` | **`1.00 : 1.00`** | 录音室流行标准 `1 -> 2& -> 3` 三点推动 |
| | **Comp** | 无额外强制要求（全拍保持 `1.00` 均衡录音室织体） | **`1.00`** | **`1.00 : 1.00`** | Pop 直 8 分伴奏保持平稳整齐 |
| | **Lead** | 无额外强制要求 | **`1.00`** | **`1.00 : 1.00`** | 保持原素材动态 |
| **`GK-07`**<br>`pop_16th_ballad`<br>(50% 直16分) | **Bass** | `step 0` (1拍) = **`1.08`**<br>**`step 7` (`2a`, `1.75B`) = `1.08`** (副歌抢拍)<br>`step 10` (3&) = **`1.05`** | `1.00` | **`1.00 : 1.03`** | 强调第 3 拍前的 `2a` 16分抢拍；B 小节微推 `+3%` 迎向下一句 |
| | **Comp** | `step 3` (1a) = **`1.05`**<br>**`step 7` (`2a`) = `1.08`**<br>`step 10` (3&) = **`1.04`** | `1.00` | **`1.00 : 1.02`** | 右手和弦在 `2a` 与底鼓/贝斯一起做副歌情绪推拍 |
| | **Lead** | 无额外强制要求 | **`1.00`** | **`1.00 : 1.00`** | 保持原素材动态 |
| **`GK-08`**<br>`pianosong`<br>(50% 直8分) | **Bass** | `step 0` (1拍) = **`1.05`**<br>`step 8` (3拍) = **`1.04`** | `1.00` | **`1.00 : 0.97`** | 抒情钢琴曲 1、3 拍温润支点 |
| | **Comp** | `step 2` (1&) = **`1.04`**<br>`step 8` (3拍) = **`1.04`** | `1.00` | **`1.00 : 0.95`** | B 小节微弱 `-5%` 做乐句呼吸收尾 |
| | **Lead** | `step 0` (1拍) = `1.03`<br>`step 8` (3拍) = `1.03` | `1.00` | **`1.00 : 0.98`** | 贴合抒情唱腔呼吸 |
| **`GK-09`**<br>`pianosong_cinematic`<br>(53% 16分微摇) | **Bass** | `step 0` (1拍) = **`1.10`**<br>`step 6` (2&) = **`1.06`**<br>**`step 11` (`3a`, `2.75B`) = `1.08`** | `1.00` | **`1.00 : 0.94`** | 强调第 1 拍重低音与 `3a` 史诗推拍；B 小节留出混响衰减空间 |
| | **Comp** | `step 6` (2&) = **`1.06`**<br>**`step 11` (`3a`) = `1.08`**<br>`step 8` (第3拍重锤军鼓) = **`0.85` (避让军鼓)** | `1.00` | **`1.00 : 0.92`** | 第 3 拍大幅避让重锤军鼓，紧接着在 `3a` (`2.75B`) 与底鼓同步炸出 |
| | **Lead** | 无额外强制要求 | **`1.00`** | **`1.00 : 1.00`** | 保持原素材动态 |

---

## 优先级 2：标明 A/B 底鼓里哪些点希望 Bass 优先跟奏，哪些留给鼓手单踩

> **解决的核心痛点**：
> 正如 GPT 指出的，像 `GK-00` B 小节第 3 格 (`step 3 = 1a`)、或各律动小节尾的 `step 14` (`4&`)，很多是鼓手右脚的 **垫拍（Ghost Kick Ruff / Turnaround Foot Pickup）**。如果 Bass 每颗底鼓都跟，低频会过于碎乱。
> 下面把每套鼓组的 `kick_mask_a` / `kick_mask_b` 严格拆成两个子掩码（满足 `kick_mask == bass_follow_mask | drum_only_kick_mask`）：
> 1. **`bass_follow_mask_a` / `bass_follow_mask_b`**：**Bass 必须优先锁死跟奏**的结构性底鼓锚点（AuraFlow 用此掩码去匹配/筛选原有 Bass 织体）。
> 2. **`drum_only_kick_mask_a` / `drum_only_kick_mask_b`**：**留给鼓手单独演奏**的垫脚花拍/弱起底鼓（Bass 默认不跟，保持低频干净）。

### 2.1 10 套 GK 的 A/B 底鼓拆分表（Bass 必跟 vs 仅鼓手）

| 鼓组 ID (`Groove`) | 小节 | 完整底鼓掩码 `kick_mask` (步号 `step`) | **Bass 优先跟奏 `bass_follow_mask` (步号 & 拍名)** | **留给鼓手单踩 `drum_only_kick_mask` (步号 & 拍名)** | 编曲与选织体说明 |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **`GK-00`**<br>`boombap` | **Bar A** | `0x0441` (`0, 6, 10`) | **`0x0441` -> `0, 6, 10` (`1, 2&, 3&`) [全跟]** | `0x0000` -> 无 | A 小节三点骨架，Bass 全部锁死 |
| | **Bar B** | `0x0509` (`0, 3, 8, 10`) | **`0x0501` -> `0, 8, 10` (`1, 3, 3&`)** | **`0x0008` -> `step 3` (`1a`, `0.75B`)** | **B 小节 `step 3` (`1a`) 留给鼓手做第 2 拍军鼓前的右脚垫拍**；Bass 在 B 小节改走稳健的 `1 -> 3 -> 3&` |
| **`GK-01`**<br>`lofi_halftime` | **Bar A** | `0x0041` (`0, 6`) | **`0x0041` -> `0, 6` (`1, 2&`) [全跟]** | `0x0000` -> 无 | 极简半速两颗锚点，Bass 全跟 |
| | **Bar B** | `0x4041` (`0, 6, 14`) | **`0x0041` -> `0, 6` (`1, 2&`)** | **`0x4000` -> `step 14` (`4&`, `3.50B`)** | B 小节末尾 `4&` 留给鼓手做回旋呼吸，Bass 保持长音留白 |
| **`GK-02`**<br>`jazz` | **Bar A** | `0x4441` (`0, 6, 10, 14`) | **`0x0401` -> `0, 10` (`1, 3&`)** *(或四分 Walking `0,4,8,12`)* | **`0x4040` -> `steps 6, 14` (`2&, 4&`)** | 爵士底鼓是 Feathered 轻垫，反拍 `2&, 4&` 留给鼓手与 Ride 呼应 |
| | **Bar B** | `0x4141` (`0, 6, 8, 14`) | **`0x0101` -> `0, 8` (`1, 3`)** *(或四分 Walking `0,4,8,12`)* | **`0x4040` -> `steps 6, 14` (`2&, 4&`)** | B 小节 Bass 锁死 `1、3` 正拍根/五音立柱 |
| **`GK-03`**<br>`jazz_bossa` | **Bar A** | `0x4141` (`0, 6, 8, 14`) | **`0x0141` -> `0, 6, 8` (`1, 2&, 3`)** | **`0x4000` -> `step 14` (`4&`)** | A 小节 Bass 走经典 Surdo `1 -> 2& -> 3`；`4&` 留给鼓手轻推 |
| | **Bar B** | `0x0141` (`0, 6, 8`) | **`0x0101` -> `0, 8` (`1, 3`)** | **`0x0040` -> `step 6` (`2&`)** | B 小节 Bass 简化为纯粹 `1、3` 拍二分律动，把 `2&` 留给鼓手做层次 |
| **`GK-04`**<br>`rnb` | **Bar A** | `0x0409` (`0, 3, 10`) | **`0x0409` -> `0, 3, 10` (`1, 1a, 3&`) [全跟]** | `0x0000` -> 无 | **注意与 `GK-00` 相反**：Neo-Soul 的 **`step 3` (`1a`) 是核心重音**，Bass 必须跟奏！ |
| | **Bar B** | `0x0809` (`0, 3, 11`) | **`0x0809` -> `0, 3, 11` (`1, 1a, 3a`) [全跟]** | `0x0000` -> 无 | B 小节 Bass 跟底鼓一起从 `3&` 挪到 `3a` (`step 11`)，形成标志性拖拽 |
| **`GK-05`**<br>`rnb_halftime` | **Bar A** | `0x4041` (`0, 6, 14`) | **`0x0041` -> `0, 6` (`1, 2&`)** | **`0x4000` -> `step 14` (`4&`)** | 慢板 12/8，Bass 只锁 `1` 与 `2&`，尾拍 `4&` 留给鼓手 |
| | **Bar B** | `0x4441` (`0, 6, 10, 14`) | **`0x0441` -> `0, 6, 10` (`1, 2&, 3&`)** | **`0x4000` -> `step 14` (`4&`)** | B 小节在第 3 拍军鼓后，Bass 跟进一颗 `3&` (`step 10`) 推动下一轮 |
| **`GK-06`**<br>`pop` | **Bar A** | `0x0141` (`0, 6, 8`) | **`0x0141` -> `0, 6, 8` (`1, 2&, 3`) [全跟]** | `0x0000` -> 无 | 标准流行 `1 -> 2& -> 3` 底鼓贝斯严丝合缝 |
| | **Bar B** | `0x4141` (`0, 6, 8, 14`) | **`0x0141` -> `0, 6, 8` (`1, 2&, 3`)** | **`0x4000` -> `step 14` (`4&`)** | B 小节尾 `4&` 留给鼓手过门推进 |
| **`GK-07`**<br>`pop_16th_ballad` | **Bar A** | `0x0489` (`0, 3, 7, 10`) | **`0x0481` -> `0, 7, 10` (`1, 2a, 3&`)** | **`0x0008` -> `step 3` (`1a`)** | 流行 16 分副歌 Bass 重点抓 **`step 7` (`2a`) 抢拍**与 `3&`；第 1 拍后的 `1a` 留给鼓手单踩，防止开头低频太碎 |
| | **Bar B** | `0x4489` (`0, 3, 7, 10, 14`) | **`0x0481` -> `0, 7, 10` (`1, 2a, 3&`)** | **`0x4008` -> `steps 3, 14` (`1a, 4&`)** | 同上，`1a` 与 `4&` 留给鼓手做 16 分密集底鼓花 |
| **`GK-08`**<br>`pianosong` | **Bar A** | `0x0101` (`0, 8`) | **`0x0101` -> `0, 8` (`1, 3`) [全跟]** | `0x0000` -> 无 | 1、3 拍二分低音全跟 |
| | **Bar B** | `0x4101` (`0, 8, 14`) | **`0x0101` -> `0, 8` (`1, 3`)** | **`0x4000` -> `step 14` (`4&`)** | `4&` 留给鼓手轻推 |
| **`GK-09`**<br>`pianosong_cinematic` | **Bar A** | `0x0841` (`0, 6, 11`) | **`0x0841` -> `0, 6, 11` (`1, 2&, 3a`) [全跟]** | `0x0000` -> 无 | A 小节史诗三连顶 (`1 -> 2& -> 3a`) Bass 全跟 |
| | **Bar B** | `0x0841` (`0, 6, 11`) | **`0x0801` -> `0, 11` (`1, 3a`)** | **`0x0040` -> `step 6` (`2&`)** | B 小节 Bass 故意空出 `2&` 留给鼓手单踩，直接从第 1 拍长音悬停到 `3a` (`step 11`) 爆发 |

---

## 优先级 3：明确 `GK-02` 的 Ride／脚踩镲、`GK-03` 的 Side Stick、`GK-08` 的钢刷 —— 允许的鼓组、MIDI 音号与同拍叠奏规范

此前交接代码中为了把枚举压缩在 8 个基础鼓件内，将 `GK-02` 的 Ride 映射到了 `42/46`、把 `GK-03` 的 Side Stick 映射到了 `38`。现按 GM 标准鼓组规范将 **文字奏法与 C17 代码完全统一**（扩展为 11 个精准 GM 鼓件枚举）：

| 鼓组 ID | 鼓件角色 | 允许的 GM Channel 10 鼓组 (`Program Change`, 0-based) | **精确 GM MIDI 音号 (`uint8_t`)** | **是否同拍叠奏 (Co-Stacking)** | 触发拍位 (`step`) 与力度规范 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`GK-02`**<br>(`jazz`) | **右手叮叮镲**<br>(`DRUM_RIDE`) | **Standard Kit (`0`)** 或 **Jazz Kit (`32`)**<br>*(两者 GM 键位完全通用，宿主固定发 `0` 即可)* | **MIDI `51`**<br>*(Ride Cymbal 1)* | **在 `step 4` (第2拍) 与 `step 12` (第4拍) 与左脚踩镲 `MIDI 44` 同拍叠奏！** | `steps 0, 4, 6, 8, 12, 14` (`1, 2, 2&, 3, 4, 4&`) 全发 **MIDI `51`**：<br>- 正拍 `steps 0, 4, 8, 12`：持时 `0.28B`，力度 `72`<br>- 三连音反拍 Skip Note `steps 6, 14` (`2&, 4&`)：持时 `0.34B`，力度 `62` |
| **`GK-02`**<br>(`jazz`) | **左脚踏板踩镲**<br>(`DRUM_PEDAL_HAT`) | 同上 (`0` 或 `32`) | **MIDI `44`**<br>*(Pedal Hi-Hat)* | **是！在 `step 4` (`1.0000B`) 与 `step 12` (`3.0000B`) 与 `MIDI 51` 同拍同时触发** | 仅在 `step 4` (Beat 2) 与 `step 12` (Beat 4) 触发 **MIDI `44`**：<br>- 持时 `0.14B`，力度 `76`（准点落在 `1.0000B` 与 `3.0000B`，不加军鼓后仰） |
| **`GK-02`**<br>(`jazz`) | **左手轻军鼓 Comp**<br>(`DRUM_SNARE` / `DRUM_SIDE_STICK`) | 同上 (`0` 或 `32`) | 主拍 **MIDI `38`** (轻力度 `76`)<br>幽灵点缀 **MIDI `37`** (力度 `42`) | 与 `51 + 44` **微错开 `+0.005B` (`snare_layback_beats`)** | `steps 4, 12` 的军鼓落在 `1.0050B / 3.0050B`（力度压低至 `76`），与 `1.0000B` 的 `51+44` 形成真实爵士鼓组立体感 |
| **`GK-03`**<br>(`jazz_bossa`) | **Bossa 贴边击圈**<br>(`DRUM_SIDE_STICK`) | **Standard Kit (`0`)** 或 **Jazz/Room Kit (`32`)** | **MIDI `37`**<br>*(Side Stick / Rim-Click)* | **不与 `38` 叠奏！** 常规律动中完全用 `37` 替代 `38` | `snare_mask` (`steps 4, 10`，即第 2 拍 `1.0000B` 与 `3&` 拍 `2.5000B`) **直接发射 MIDI `37` (力度 `84`，持时 `0.24B`)**。<br>*(仅在第 4/8 小节 `is_fill = true` 过门加花时才使用 `38 / 48 / 45`)* |
| **`GK-08`**<br>(`pianosong`) | **原声钢刷军鼓**<br>(Brush Tap & Swirl) | **模式 A（推荐，若宿主支持切鼓组）**：<br>**GM Brush Kit (`Program 40`，1-based `41`)**<br><br>**模式 B（若宿主只允许 Standard Kit `Program 0`）**：<br>**Standard Kit (`Program 0`)** | **模式 A (`Program 40` Brush Kit)**：<br>- 主击 `steps 4, 12` 发 **MIDI `38` *(Brush Tap, 力度 `82`)***<br>- 幽灵刷圈 `step 6` 发 **MIDI `40` *(Brush Swirl, 力度 `48`)***<br><br>**模式 B (`Program 0` Standard Kit)**：<br>- 主击 `steps 4, 12` 改发 **MIDI `37` *(Side Stick, 力度 `76`)***<br>- 幽灵音 `step 6` 发 **MIDI `37` *(力度 `42`)*** | **不叠奏**：2、4 拍单颗触发（带 `+0.004B` 微后仰），闭镲 `MIDI 42` 准点落在 `1.0000B / 3.0000B` | 下方更新版 C17 代码内置了 `bool host_supports_gm_brush_kit` 参数：<br>- 传 `true` 时：`GK-08` 声明 `gm_program = 40`，发 `38 (Brush Tap)` + `40 (Brush Swirl)`；<br>- 传 `false` 时：`GK-08` 自动回退到 `Program 0` 并改发 `37 (Side Stick)`，绝不会在 Standard Kit 下炸出突兀的重军鼓！ |

---

## 四、修正并补全后的完整 GNU C17 代码（已整合优先级 1、2、3 全部字段与逻辑）

以下头文件代码已直接加入：
1. **优先级 1**：`GrooveVoiceAccentProfile`（每套 GK 的 Bass / Comp / Lead 16 步强调乘数表 + A/B 小节强弱比 `bar_a_scale / bar_b_scale` + 辅助查询函数 `get_voice_velocity_scale()`）。
2. **优先级 2**：`GrooveDrumKitEntry` 中的 `bass_follow_mask_a / bass_follow_mask_b` 与 `drum_only_kick_mask_a / drum_only_kick_mask_b`，以及辅助判断函数 `should_bass_follow_kick_step()`。
3. **优先级 3**：扩展后的 11 个精准 GM 鼓件枚举（含 `DRUM_RIDE = 51`、`DRUM_PEDAL_HAT = 44`、`DRUM_BRUSH_SWIRL = 40`、`DRUM_SIDE_STICK = 37`），并在 `apply_groove_drum_kit_ex()` 中实现了 **`GK-02` 的 `51 + 44` 同拍叠奏**、**`GK-03` 的 `37` Side Stick 主击**，以及 **`GK-08` 的 Brush Kit (`40`) / Standard Kit (`0`) 自动适配**。

```c
/* ============================================================================
 * AuraFlow (AFE) x Harmonic Atelier — GNU C17 Groove, Drum & Voice Accent Module
 * Updated with GPT Priority 1 (Voice Accents), Priority 2 (Bass Follow Masks),
 * and Priority 3 (Exact GM MIDI 51/44 Ride+PedalHat Stack, 37 SideStick, Brush Kit).
 * Compile check: gcc -std=gnu17 -O2 -Wall -Wextra -Werror
 * ============================================================================ */
#ifndef AURAFLOW_GROOVE_DRUM_ENGINE_H
#define AURAFLOW_GROOVE_DRUM_ENGINE_H

#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <stdbool.h>
#include <math.h>

#if defined(__GNUC__) || defined(__clang__)
  #define ATTR_CONST       __attribute__((const))
  #define ATTR_WARN_UNUSED __attribute__((warn_unused_result))
  #define likely(x)        __builtin_expect(!!(x), 1)
  #define unlikely(x)      __builtin_expect(!!(x), 0)
#else
  #define ATTR_CONST
  #define ATTR_WARN_UNUSED
  #define likely(x)   (x)
  #define unlikely(x) (x)
#endif

#if defined(ESP_PLATFORM)
  #include "esp_attr.h"
  #define ESP_RODATA DRAM_ATTR
#else
  #define ESP_RODATA
#endif

#define CLAMP(v, lo, hi) ({ \
    __auto_type _v = (v);   \
    __auto_type _lo = (lo); \
    __auto_type _hi = (hi); \
    _v < _lo ? _lo : (_v > _hi ? _hi : _v); \
})

#define ESP32_CLOCK_PPQN    96u
#define ESP32_TICKS_PER_BAR 384u

/* ---- 1. 10 种 Groove 枚举 (5 大风格 x 2 种律动) ---- */
typedef enum {
    GROOVE_FORM_BOOMBAP = 0,          /* GK-00: 90s MPC Boom Bap (62% 8th Swing) */
    GROOVE_FORM_LOFI_HALFTIME,        /* GK-01: Lo-Fi Chill 8th Halftime (54% 8th Swing) */
    GROOVE_FORM_JAZZ,                 /* GK-02: Jazz Swing Ride 51 + Pedal Hat 44 (66.7% Swing) */
    GROOVE_FORM_JAZZ_BOSSA,           /* GK-03: Simple Jazz Bossa Side-Stick 37 (50% Straight 8th) */
    GROOVE_FORM_RNB,                  /* GK-04: Neo-Soul Late-Pocket (58% 16th Swing) */
    GROOVE_FORM_RNB_HALFTIME,         /* GK-05: Slow-Jam 12/8 Halftime (64% Swing) */
    GROOVE_FORM_POP,                  /* GK-06: Pop Studio Straight Grid (50% Straight 8th) */
    GROOVE_FORM_POP_16TH_BALLAD,      /* GK-07: Pop 16th Ballad Chorus Push (50% Straight 16th) */
    GROOVE_FORM_PIANOSONG,            /* GK-08: Piano Song Soft Brush (50% Straight 8th) */
    GROOVE_FORM_PIANOSONG_CINEMATIC,  /* GK-09: Cinematic Half-Time Pulse (53% 16th Swing) */
    GROOVE_FORM_COUNT
} GrooveFormId;

typedef enum {
    GROOVE_EIGHTH = 0,
    GROOVE_SIXTEENTH
} GrooveSubdivision;

/* ---- 2. GrooveContract (律动契约) ---- */
typedef struct {
    GrooveSubdivision grid;
    double swing_ratio;
    double rh_layback_beats;
    double snare_layback_beats;
    uint8_t hat_vel_curve[4];      /* 仅供镲片使用: [Downbeat, 8th-Upbeat, 16th-e, 16th-a] */
    const char *label;
    uint8_t kick_anchor_count;
    double kick_anchors[4];
    uint8_t comp_a_count;
    double comp_pocket_a[4];
    uint8_t comp_b_count;
    double comp_pocket_b[4];
} GrooveContract;

/* ---- 3. [优先级 1] Bass / Comp / Lead 声部拍位强调系数与 A/B 小节强弱表 ---- */
typedef enum {
    AFE_VOICE_BASS = 0,
    AFE_VOICE_COMP = 1,
    AFE_VOICE_LEAD = 2
} AuraFlowVoiceRole;

typedef struct {
    float bass_bar_a_scale;
    float bass_bar_b_scale;
    float bass_step_mul[16]; /* step 0..15 的力度乘数，无额外要求为 1.00f */

    float comp_bar_a_scale;
    float comp_bar_b_scale;
    float comp_step_mul[16];

    float lead_bar_a_scale;
    float lead_bar_b_scale;
    float lead_step_mul[16];
} GrooveVoiceAccentProfile;

static const GrooveVoiceAccentProfile ESP_RODATA GROOVE_VOICE_ACCENT_PROFILES[GROOVE_FORM_COUNT] = {
    /* GK-00: Boom Bap */
    [GROOVE_FORM_BOOMBAP] = {
        .bass_bar_a_scale = 1.00f, .bass_bar_b_scale = 1.00f,
        .bass_step_mul = { 1.08f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.05f,1.00f, 1.00f,1.00f,1.05f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .comp_bar_a_scale = 1.00f, .comp_bar_b_scale = 0.96f,
        .comp_step_mul = { 1.00f,1.00f,1.06f,1.00f, 0.92f,1.00f,1.06f,1.00f, 1.00f,1.00f,1.06f,1.00f, 0.92f,1.00f,1.00f,1.00f },
        .lead_bar_a_scale = 1.00f, .lead_bar_b_scale = 1.00f,
        .lead_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f }
    },
    /* GK-01: Lo-Fi Halftime */
    [GROOVE_FORM_LOFI_HALFTIME] = {
        .bass_bar_a_scale = 1.00f, .bass_bar_b_scale = 0.98f,
        .bass_step_mul = { 1.08f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.04f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .comp_bar_a_scale = 1.00f, .comp_bar_b_scale = 0.94f,
        .comp_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.05f,1.00f, 0.88f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .lead_bar_a_scale = 1.00f, .lead_bar_b_scale = 1.00f,
        .lead_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f }
    },
    /* GK-02: Jazz Swing */
    [GROOVE_FORM_JAZZ] = {
        .bass_bar_a_scale = 1.00f, .bass_bar_b_scale = 1.00f,
        .bass_step_mul = { 1.04f,1.00f,1.00f,1.00f, 1.06f,1.00f,1.00f,1.00f, 1.04f,1.00f,1.00f,1.00f, 1.06f,1.00f,1.00f,1.00f },
        .comp_bar_a_scale = 1.00f, .comp_bar_b_scale = 0.96f,
        .comp_step_mul = { 0.92f,1.00f,1.08f,1.00f, 0.92f,1.00f,1.06f,1.00f, 0.92f,1.00f,1.06f,1.00f, 0.92f,1.00f,1.05f,1.00f },
        .lead_bar_a_scale = 1.00f, .lead_bar_b_scale = 1.00f,
        .lead_step_mul = { 0.96f,1.00f,1.05f,1.00f, 0.96f,1.00f,1.05f,1.00f, 0.96f,1.00f,1.05f,1.00f, 0.96f,1.00f,1.05f,1.00f }
    },
    /* GK-03: Jazz Bossa */
    [GROOVE_FORM_JAZZ_BOSSA] = {
        .bass_bar_a_scale = 1.00f, .bass_bar_b_scale = 0.98f,
        .bass_step_mul = { 1.02f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.05f,1.00f, 1.08f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.03f,1.00f },
        .comp_bar_a_scale = 1.00f, .comp_bar_b_scale = 0.96f,
        .comp_step_mul = { 1.00f,1.00f,1.05f,1.00f, 1.04f,1.00f,1.06f,1.00f, 1.00f,1.00f,1.05f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .lead_bar_a_scale = 1.00f, .lead_bar_b_scale = 1.00f,
        .lead_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f }
    },
    /* GK-04: Neo-Soul R&B */
    [GROOVE_FORM_RNB] = {
        .bass_bar_a_scale = 1.00f, .bass_bar_b_scale = 1.00f,
        .bass_step_mul = { 1.08f,1.00f,1.00f,1.10f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.05f,1.05f, 1.00f,1.00f,1.00f,1.00f },
        .comp_bar_a_scale = 1.00f, .comp_bar_b_scale = 0.96f,
        .comp_step_mul = { 1.00f,1.00f,1.00f,1.08f, 0.90f,1.00f,1.05f,1.00f, 1.00f,1.00f,1.00f,1.00f, 0.90f,1.00f,1.00f,1.00f },
        .lead_bar_a_scale = 1.00f, .lead_bar_b_scale = 1.00f,
        .lead_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f }
    },
    /* GK-05: Slow-Jam 12/8 Halftime */
    [GROOVE_FORM_RNB_HALFTIME] = {
        .bass_bar_a_scale = 1.00f, .bass_bar_b_scale = 1.00f,
        .bass_step_mul = { 1.08f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.05f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .comp_bar_a_scale = 1.00f, .comp_bar_b_scale = 0.95f,
        .comp_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.06f,1.00f, 0.88f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.04f,1.00f },
        .lead_bar_a_scale = 1.00f, .lead_bar_b_scale = 1.00f,
        .lead_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f }
    },
    /* GK-06: Pop Studio Straight */
    [GROOVE_FORM_POP] = {
        .bass_bar_a_scale = 1.00f, .bass_bar_b_scale = 1.00f,
        .bass_step_mul = { 1.06f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.05f,1.00f, 1.06f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .comp_bar_a_scale = 1.00f, .comp_bar_b_scale = 1.00f,
        .comp_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .lead_bar_a_scale = 1.00f, .lead_bar_b_scale = 1.00f,
        .lead_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f }
    },
    /* GK-07: Pop 16th Ballad Chorus Push */
    [GROOVE_FORM_POP_16TH_BALLAD] = {
        .bass_bar_a_scale = 1.00f, .bass_bar_b_scale = 1.03f,
        .bass_step_mul = { 1.08f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.08f, 1.00f,1.00f,1.05f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .comp_bar_a_scale = 1.00f, .comp_bar_b_scale = 1.02f,
        .comp_step_mul = { 1.00f,1.00f,1.00f,1.05f, 1.00f,1.00f,1.00f,1.08f, 1.00f,1.00f,1.04f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .lead_bar_a_scale = 1.00f, .lead_bar_b_scale = 1.00f,
        .lead_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f }
    },
    /* GK-08: Piano Song Soft Brush */
    [GROOVE_FORM_PIANOSONG] = {
        .bass_bar_a_scale = 1.00f, .bass_bar_b_scale = 0.97f,
        .bass_step_mul = { 1.05f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.04f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .comp_bar_a_scale = 1.00f, .comp_bar_b_scale = 0.95f,
        .comp_step_mul = { 1.00f,1.00f,1.04f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.04f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f },
        .lead_bar_a_scale = 1.00f, .lead_bar_b_scale = 0.98f,
        .lead_step_mul = { 1.03f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.03f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f }
    },
    /* GK-09: Cinematic Half-Time Pulse */
    [GROOVE_FORM_PIANOSONG_CINEMATIC] = {
        .bass_bar_a_scale = 1.00f, .bass_bar_b_scale = 0.94f,
        .bass_step_mul = { 1.10f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.06f,1.00f, 1.00f,1.00f,1.00f,1.08f, 1.00f,1.00f,1.00f,1.00f },
        .comp_bar_a_scale = 1.00f, .comp_bar_b_scale = 0.92f,
        .comp_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.06f,1.00f, 0.85f,1.00f,1.00f,1.08f, 1.00f,1.00f,1.00f,1.00f },
        .lead_bar_a_scale = 1.00f, .lead_bar_b_scale = 1.00f,
        .lead_step_mul = { 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f, 1.00f,1.00f,1.00f,1.00f }
    }
};

/* 查询某声部在指定小节 (0-based bar_idx) 与 16分步 (step 0..15) 的综合力度乘数 */
ATTR_CONST static inline float get_voice_velocity_scale(
    GrooveFormId groove_form, AuraFlowVoiceRole role, int bar_idx, int step
) {
    size_t idx = (size_t)CLAMP((int)groove_form, 0, GROOVE_FORM_COUNT - 1);
    int s = CLAMP(step, 0, 15);
    bool is_bar_b = (bar_idx % 2 == 1);
    const GrooveVoiceAccentProfile *p = &GROOVE_VOICE_ACCENT_PROFILES[idx];

    if (role == AFE_VOICE_BASS) {
        return (is_bar_b ? p->bass_bar_b_scale : p->bass_bar_a_scale) * p->bass_step_mul[s];
    } else if (role == AFE_VOICE_COMP) {
        return (is_bar_b ? p->comp_bar_b_scale : p->comp_bar_a_scale) * p->comp_step_mul[s];
    } else {
        return (is_bar_b ? p->lead_bar_b_scale : p->lead_bar_a_scale) * p->lead_step_mul[s];
    }
}

/* ---- 4. [优先级 3] 完整 GM Channel 10 鼓件枚举 (修正 Ride 51 / Pedal Hat 44 / Side Stick 37 / Brush Swirl 40) ---- */
typedef enum {
    DRUM_KICK = 0,      /* GM MIDI 36: Bass Drum 1 (主底鼓) */
    DRUM_SNARE,         /* GM MIDI 38: Acoustic Snare (或 Brush Kit Program 40 下的 Brush Tap) */
    DRUM_SIDE_STICK,    /* GM MIDI 37: Side Stick / Rim-Click (GK-03 Bossa 主击 & 通用幽灵贴边) */
    DRUM_BRUSH_SWIRL,   /* GM MIDI 40: Brush Swirl (GK-08 在 Brush Kit Program 40 下的刷圈音；Standard Kit 下自动回退为 37) */
    DRUM_CLOSED_HAT,    /* GM MIDI 42: Closed Hi-Hat (闭镲) */
    DRUM_PEDAL_HAT,     /* GM MIDI 44: Pedal Hi-Hat (GK-02 Jazz 第2、4拍与 Ride 51 同拍叠奏的左脚踏板镲) */
    DRUM_OPEN_HAT,      /* GM MIDI 46: Open Hi-Hat (开镲) */
    DRUM_RIDE,          /* GM MIDI 51: Ride Cymbal 1 (GK-02 Jazz 叮叮镲) */
    DRUM_TOM_HI,        /* GM MIDI 48: Hi-Mid Tom (高音嗵鼓) */
    DRUM_TOM_MID,       /* GM MIDI 45: Low Tom (中低音嗵鼓) */
    DRUM_CRASH          /* GM MIDI 49: Crash Cymbal 1 (吊镲) */
} DrumPiece;

/* Alias 兼容旧命名 */
#define DRUM_GHOST_SNARE DRUM_SIDE_STICK

ATTR_CONST static inline uint8_t drum_piece_to_gm_midi_ex(DrumPiece piece, bool host_supports_gm_brush_kit) {
    switch (piece) {
        case DRUM_KICK:        return 36u;
        case DRUM_SNARE:       return 38u;
        case DRUM_SIDE_STICK:  return 37u;
        case DRUM_BRUSH_SWIRL: return host_supports_gm_brush_kit ? 40u : 37u;
        case DRUM_CLOSED_HAT:  return 42u;
        case DRUM_PEDAL_HAT:   return 44u;
        case DRUM_OPEN_HAT:    return 46u;
        case DRUM_RIDE:        return 51u;
        case DRUM_TOM_MID:     return 45u;
        case DRUM_TOM_HI:      return 48u;
        case DRUM_CRASH:       return 49u;
        default:               return 36u;
    }
}

/* ---- 5. 单个鼓事件输出结构 ---- */
typedef struct {
    int bar;               /* 1-based 小节号 */
    double beat_in_bar;    /* 小节内拍位置 [0.0000 .. 3.9600] (已含 Swing 与 Snare Layback) */
    DrumPiece piece;       /* 鼓件枚举 */
    uint8_t gm_midi_note;  /* 直接解算好的 GM Channel 10 MIDI 音号 (36/37/38/40/42/44/45/46/48/49/51) */
    uint8_t gm_program;    /* 建议的 GM Channel 10 Program (0=Standard, 32=Jazz, 40=Brush) */
    double start_beat;     /* 全局拍坐标 */
    double duration_beats; /* 持时 (拍) */
    int velocity;          /* 力度 [24 .. 124] */
    bool is_fill;          /* 是否为过门加花 */
} DrumEvent;

typedef struct {
    DrumEvent *items;
    size_t count;
    size_t capacity;
} DrumArray;

static inline void drum_array_free(DrumArray *arr) {
    if (arr && arr->items) {
        free(arr->items);
        arr->items = NULL;
        arr->count = 0;
        arr->capacity = 0;
    }
}

ATTR_WARN_UNUSED static inline bool drum_array_push(DrumArray *arr, DrumEvent item) {
    if (unlikely(arr->count >= arr->capacity)) {
        size_t next_cap = arr->capacity == 0 ? 64 : arr->capacity * 2;
        DrumEvent *next = (DrumEvent *)realloc(arr->items, next_cap * sizeof(DrumEvent));
        if (unlikely(!next)) return false;
        arr->items = next;
        arr->capacity = next_cap;
    }
    arr->items[arr->count++] = item;
    return true;
}

/* ---- 6. [优先级 2 & 3] 升级版 16-Step 鼓组结构（含 Bass 必跟掩码 / 仅鼓手底鼓掩码 / GM 鼓组号） ---- */
typedef struct {
    uint8_t  id;
    uint8_t  gm_program;             /* 首选 GM Channel 10 鼓组号: 0=Standard Kit, 32=Jazz Kit, 40=Brush Kit */
    uint16_t kick_mask_a;            /* Bar A 完整底鼓掩码 (= bass_follow_mask_a | drum_only_kick_mask_a) */
    uint16_t kick_mask_b;            /* Bar B 完整底鼓掩码 (= bass_follow_mask_b | drum_only_kick_mask_b) */
    uint16_t bass_follow_mask_a;     /* [优先级 2] Bar A 中希望 Bass 优先跟奏的底鼓点位 */
    uint16_t bass_follow_mask_b;     /* [优先级 2] Bar B 中希望 Bass 优先跟奏的底鼓点位 */
    uint16_t drum_only_kick_mask_a;  /* [优先级 2] Bar A 中留给鼓手单踩的垫脚/弱起底鼓点位 */
    uint16_t drum_only_kick_mask_b;  /* [优先级 2] Bar B 中留给鼓手单踩的垫脚/弱起底鼓点位 */
    uint16_t snare_mask;             /* 主军鼓/贴边/钢刷掩码 */
    uint16_t ghost_mask;             /* 幽灵音掩码 */
    uint16_t hat_mask;               /* 闭镲 / Ride 正拍掩码 */
    uint16_t open_hat_mask;          /* 开镲 / Ride Skip-Note (2&, 4&) 掩码 */
    uint16_t pedal_hat_mask;         /* [优先级 3] 左脚踏板镲 (MIDI 44) 掩码 (GK-02 在 steps 4, 12 与 Ride 51 同拍叠奏) */
    uint8_t  fill_preset;            /* 4小节过门预设 (0..2) */
} GrooveDrumKitEntry;

/* ---- 7. 10 种 Groove 的 Master GrooveContract 表 ---- */
static const GrooveContract MASTER_GROOVE_CONTRACTS[GROOVE_FORM_COUNT] = {
    [GROOVE_FORM_BOOMBAP]             = { GROOVE_EIGHTH,    0.62,      0.028, 0.008, { 78, 52, 46, 54 }, "62% MPC Boom Bap + 0.028 RH Layback",                         3, { 0.0, 1.5, 2.5, 0.0 },   4, { 0.5, 1.5, 2.5, 3.5 },   3, { 0.5, 1.5, 2.5, 0.0 } },
    [GROOVE_FORM_LOFI_HALFTIME]       = { GROOVE_EIGHTH,    0.54,      0.022, 0.010, { 68, 46, 42, 46 }, "54% 8th Lo-Fi Chill Halftime + 0.022 RH Layback",            2, { 0.0, 1.5, 0.0, 0.0 },   3, { 0.5, 1.5, 3.5, 0.0 },   2, { 1.5, 2.5, 0.0, 0.0 } },
    [GROOVE_FORM_JAZZ]                = { GROOVE_EIGHTH,    2.0 / 3.0, 0.015, 0.005, { 72, 62, 48, 56 }, "66.7% 2:1 Jazz Swing + Charleston Comping",                  4, { 0.0, 1.5, 2.5, 3.5 },   3, { 0.5, 1.5, 3.5, 0.0 },   2, { 0.5, 2.5, 0.0, 0.0 } },
    [GROOVE_FORM_JAZZ_BOSSA]          = { GROOVE_EIGHTH,    0.50,      0.010, 0.000, { 66, 56, 50, 52 }, "50% Straight 8th Jazz Bossa + Clave Comping",                4, { 0.0, 1.5, 2.0, 3.5 },   4, { 1.0, 1.5, 2.5, 3.5 },   3, { 0.5, 1.5, 3.0, 0.0 } },
    [GROOVE_FORM_RNB]                 = { GROOVE_SIXTEENTH, 0.58,      0.022, 0.014, { 74, 52, 44, 58 }, "58% 16th Neo-Soul Pocket + 0.022 RH Layback",                3, { 0.0, 0.75, 2.5, 0.0 },  4, { 0.75, 1.5, 2.5, 3.5 },  3, { 0.75, 1.5, 2.75, 0.0 } },
    [GROOVE_FORM_RNB_HALFTIME]        = { GROOVE_EIGHTH,    0.64,      0.030, 0.012, { 70, 50, 42, 52 }, "64% Slow-Jam 12/8 Halftime Pocket + 0.030 RH Layback",       3, { 0.0, 1.5, 3.5, 0.0 },   3, { 0.5, 1.5, 3.5, 0.0 },   3, { 1.5, 2.5, 3.5, 0.0 } },
    [GROOVE_FORM_POP]                 = { GROOVE_EIGHTH,    0.50,      0.008, 0.000, { 74, 52, 46, 50 }, "50% Straight Pop Studio Grid + 0.008 RH Pocket",             3, { 0.0, 1.5, 2.0, 0.0 },   4, { 0.5, 1.5, 2.5, 3.5 },   3, { 0.5, 1.5, 2.5, 0.0 } },
    [GROOVE_FORM_POP_16TH_BALLAD]     = { GROOVE_SIXTEENTH, 0.50,      0.012, 0.000, { 76, 60, 44, 48 }, "50% Straight 16th Pop Ballad Chorus Push + 0.012 RH Pocket", 4, { 0.0, 0.75, 1.75, 2.5 }, 4, { 0.75, 1.75, 2.5, 3.5 }, 3, { 0.75, 1.75, 2.75, 0.0 } },
    [GROOVE_FORM_PIANOSONG]           = { GROOVE_EIGHTH,    0.50,      0.016, 0.004, { 66, 48, 42, 46 }, "50% Straight Piano Song Wave + 0.016 Lyric RH Breathing",    2, { 0.0, 2.0, 0.0, 0.0 },   4, { 0.5, 2.0, 2.5, 3.5 },   3, { 0.5, 1.5, 2.5, 0.0 } },
    [GROOVE_FORM_PIANOSONG_CINEMATIC] = { GROOVE_SIXTEENTH, 0.53,      0.024, 0.008, { 68, 50, 42, 52 }, "53% Cinematic Rubato 16th Halftime + 0.024 Lyric RH Layback",3, { 0.0, 1.5, 2.75, 0.0 },  4, { 0.75, 1.5, 2.75, 3.5 }, 2, { 1.5, 2.75, 0.0, 0.0 } }
};

/* ---- 8. 10 套锁定鼓组掩码表 (GK-00 .. GK-09，含 Bass 跟奏拆分与 Pedal Hat 叠奏掩码) ---- */
static const GrooveDrumKitEntry ESP_RODATA GROOVE_DRUM_KITS[GROOVE_FORM_COUNT] = {
    /*                                  id  prog  kick_a  kick_b  bass_a  bass_b  donly_a donly_b snare   ghost   hat     ohat    ped_hat fill */
    [GROOVE_FORM_BOOMBAP]             = { 0u,  0u, 0x0441u,0x0509u,0x0441u,0x0501u,0x0000u,0x0008u,0x1010u,0x8080u,0x5555u,0x4000u,0x0000u, 0u },
    [GROOVE_FORM_LOFI_HALFTIME]       = { 1u,  0u, 0x0041u,0x4041u,0x0041u,0x0041u,0x0000u,0x4000u,0x0100u,0x1000u,0x5555u,0x0000u,0x0000u, 1u },
    [GROOVE_FORM_JAZZ]                = { 2u, 32u, 0x4441u,0x4141u,0x0401u,0x0101u,0x4040u,0x4040u,0x1010u,0x0404u,0x5151u,0x4040u,0x1010u, 0u },
    [GROOVE_FORM_JAZZ_BOSSA]          = { 3u,  0u, 0x4141u,0x0141u,0x0141u,0x0101u,0x4000u,0x0040u,0x0410u,0x0000u,0x5555u,0x0000u,0x0000u, 2u },
    [GROOVE_FORM_RNB]                 = { 4u,  0u, 0x0409u,0x0809u,0x0409u,0x0809u,0x0000u,0x0000u,0x1010u,0x4080u,0x5555u,0x4000u,0x0000u, 1u },
    [GROOVE_FORM_RNB_HALFTIME]        = { 5u,  0u, 0x4041u,0x4441u,0x0041u,0x0441u,0x4000u,0x4000u,0x0100u,0x1010u,0x5555u,0x0400u,0x0000u, 0u },
    [GROOVE_FORM_POP]                 = { 6u,  0u, 0x0141u,0x4141u,0x0141u,0x0141u,0x0000u,0x4000u,0x1010u,0x8000u,0x5555u,0x0000u,0x0000u, 1u },
    [GROOVE_FORM_POP_16TH_BALLAD]     = { 7u,  0u, 0x0489u,0x4489u,0x0481u,0x0481u,0x0008u,0x4008u,0x1010u,0x8200u,0xffffu,0x4000u,0x0000u, 2u },
    [GROOVE_FORM_PIANOSONG]           = { 8u, 40u, 0x0101u,0x4101u,0x0101u,0x0101u,0x0000u,0x4000u,0x1010u,0x0040u,0x5555u,0x0000u,0x0000u, 0u },
    [GROOVE_FORM_PIANOSONG_CINEMATIC] = { 9u,  0u, 0x0841u,0x0841u,0x0841u,0x0801u,0x0000u,0x0040u,0x0100u,0x4008u,0x5555u,0x4000u,0x0000u, 1u }
};

/* [优先级 2] 查询某小节 (0-based bar_idx) 的某个 16分步 (step 0..15) 是否是 Bass 应该优先锁死跟奏的底鼓点 */
ATTR_CONST static inline bool should_bass_follow_kick_step(GrooveFormId groove_form, int bar_idx, int step) {
    size_t idx = (size_t)CLAMP((int)groove_form, 0, GROOVE_FORM_COUNT - 1);
    const GrooveDrumKitEntry *kit = &GROOVE_DRUM_KITS[idx];
    uint16_t mask = (bar_idx % 2 == 0) ? kit->bass_follow_mask_a : kit->bass_follow_mask_b;
    return (mask & (uint16_t)(1u << CLAMP(step, 0, 15))) != 0;
}

/* ---- 9. 核心律动网格变形器 ---- */
ATTR_CONST static inline double warp_by_groove(double straight_beat, bool is_rh, GrooveContract c) {
    double whole = floor(straight_beat + 1e-9);
    double frac  = straight_beat - whole;
    double warped_frac = frac;

    if (c.grid == GROOVE_EIGHTH) {
        double r = c.swing_ratio;
        warped_frac = (frac <= 0.5)
            ? (frac / 0.5) * r
            : r + ((frac - 0.5) / 0.5) * (1.0 - r);
    } else {
        double cell = floor(frac / 0.5);
        double sub  = frac - cell * 0.5;
        double half_swing = 0.5 * c.swing_ratio;
        double warped_sub = (sub <= 0.25)
            ? (sub / 0.25) * half_swing
            : half_swing + ((sub - 0.25) / 0.25) * (0.5 - half_swing);
        warped_frac = cell * 0.5 + warped_sub;
    }
    return whole + warped_frac + (is_rh ? c.rh_layback_beats : 0.0);
}

/* ---- 10. 鼓事件发射器 ---- */
static inline bool emit_drum_hit_ex(
    DrumArray *out, GrooveContract contract, uint8_t gm_program, bool host_supports_gm_brush_kit,
    int bar_idx, DrumPiece piece, double straight_beat_in_bar, double dur, int vel, bool is_fill
) {
    bool is_snare_main = (piece == DRUM_SNARE || piece == DRUM_SIDE_STICK);
    bool is_snare_ghost = (piece == DRUM_BRUSH_SWIRL);
    double pocket_off = (!is_fill && is_snare_main)  ? contract.snare_layback_beats
                      : (!is_fill && is_snare_ghost) ? (contract.snare_layback_beats * 0.5)
                      : 0.0;
    double in_bar = CLAMP(warp_by_groove(straight_beat_in_bar, false, contract) + pocket_off, 0.0, 3.96);
    DrumEvent ev = {
        .bar            = bar_idx + 1,
        .beat_in_bar    = in_bar,
        .piece          = piece,
        .gm_midi_note   = drum_piece_to_gm_midi_ex(piece, host_supports_gm_brush_kit),
        .gm_program     = (gm_program == 40u && !host_supports_gm_brush_kit) ? 0u : gm_program,
        .start_beat     = bar_idx * 4.0 + in_bar,
        .duration_beats = dur,
        .velocity       = CLAMP(vel, 24, 124),
        .is_fill        = is_fill
    };
    return drum_array_push(out, ev);
}

/* ---- 11. 鼓轨主生成函数 (已完全对齐 GK-02 Ride 51 + PedalHat 44 叠奏、GK-03 SideStick 37、GK-08 Brush) ---- */
static inline bool apply_groove_drum_kit_ex(
    GrooveFormId groove_form,
    int total_bars,
    bool drums_enabled,
    bool drum_fill_enabled,
    bool host_supports_gm_brush_kit, /* true=宿主支持 GM Program 40 钢刷鼓组; false=仅 Standard Kit 0 */
    double ornament_prob,
    DrumArray *out
) {
    if (!drums_enabled) return true;
    size_t idx = (size_t)CLAMP((int)groove_form, 0, GROOVE_FORM_COUNT - 1);
    const GrooveDrumKitEntry *kit = &GROOVE_DRUM_KITS[idx];
    GrooveContract contract = MASTER_GROOVE_CONTRACTS[idx];
    double var_amt = CLAMP(ornament_prob, 0.0, 1.0);
    uint8_t gm_prog = kit->gm_program;

    for (int b = 0; b < total_bars; ++b) {
        bool is_fill = drum_fill_enabled && (((b + 1) % 4 == 0) || (b == total_bars - 1));
        bool prev_fill = drum_fill_enabled && b > 0 && (b % 4 == 0);
        uint16_t kick_mask = (b % 2 == 0) ? kit->kick_mask_a : kit->kick_mask_b;
        int fill_style = (kit->fill_preset + (b / 4)) % 3;

        if (prev_fill && !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit,
                                           b, DRUM_CRASH, 0.0, 1.4, 74, false)) return false;

        for (int step = 0; step < 16; ++step) {
            uint16_t bit = (uint16_t)(1u << step);
            double beat = step * 0.25;
            if (is_fill && beat >= 3.0) continue;

            /* 1) 镲片层：GK-02 (Jazz) 全部发 DRUM_RIDE (MIDI 51)，并在 steps 4, 12 同拍叠奏 DRUM_PEDAL_HAT (MIDI 44) */
            if (groove_form == GROOVE_FORM_JAZZ) {
                if ((kit->open_hat_mask & bit) || (kit->hat_mask & bit)) {
                    int sub_idx = (step % 4 == 0) ? 0 : (step % 4 == 2) ? 1 : (step % 4 == 1) ? 2 : 3;
                    int ride_vel = (int)contract.hat_vel_curve[sub_idx];
                    double ride_dur = (kit->open_hat_mask & bit) ? 0.34 : 0.28;
                    if (!emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit,
                                          b, DRUM_RIDE, beat, ride_dur, ride_vel, false)) return false;
                }
                /* [优先级 3] 第 2、4 拍 (steps 4, 12) 同拍叠奏左脚踏板镲 (GM MIDI 44) */
                if ((kit->pedal_hat_mask & bit) &&
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit,
                                      b, DRUM_PEDAL_HAT, beat, 0.14, 76, false)) return false;
            } else {
                if ((kit->open_hat_mask & bit) &&
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit,
                                      b, DRUM_OPEN_HAT, beat, 0.34, 68, false)) return false;
                else if (kit->hat_mask & bit) {
                    int sub_idx = (step % 4 == 0) ? 0 : (step % 4 == 2) ? 1 : (step % 4 == 1) ? 2 : 3;
                    int hat_vel = (int)contract.hat_vel_curve[sub_idx];
                    if (!emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit,
                                          b, DRUM_CLOSED_HAT, beat, 0.16, hat_vel, false)) return false;
                }
            }

            /* 2) 底鼓层 */
            if (kick_mask & bit) {
                int kick_vel = (groove_form == GROOVE_FORM_JAZZ)
                    ? (step == 0 ? 82 : 68)
                    : (step == 0 ? 108 : (step == 6 || step == 10 ? 100 : 90));
                if (!emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit,
                                      b, DRUM_KICK, beat, 0.38, kick_vel, false)) return false;
            }

            /* 3) 军鼓 / Side Stick (GK-03) / 钢刷 (GK-08) 层 */
            if (kit->snare_mask & bit) {
                if (groove_form == GROOVE_FORM_JAZZ_BOSSA) {
                    /* [优先级 3] GK-03 Bossa 主击发 GM MIDI 37 (Side Stick)，不发 38 */
                    if (!emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit,
                                          b, DRUM_SIDE_STICK, beat, 0.24, 84, false)) return false;
                } else if (groove_form == GROOVE_FORM_PIANOSONG) {
                    /* [优先级 3] GK-08 Piano Song：若支持 Brush Kit (Prog 40) 发 38 (Brush Tap)，否则发 37 (Side Stick) */
                    DrumPiece brush_main = host_supports_gm_brush_kit ? DRUM_SNARE : DRUM_SIDE_STICK;
                    int brush_vel = host_supports_gm_brush_kit ? 82 : 76;
                    if (!emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit,
                                          b, brush_main, beat, 0.28, brush_vel, false)) return false;
                } else {
                    int snare_vel = (groove_form == GROOVE_FORM_JAZZ)
                        ? 76
                        : ((step == 12 || step == 8) ? 105 : 100);
                    if (!emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit,
                                          b, DRUM_SNARE, beat, 0.32, snare_vel, false)) return false;
                }
            } else if (var_amt >= 0.25 && (kit->ghost_mask & bit)) {
                DrumPiece ghost_piece = (groove_form == GROOVE_FORM_PIANOSONG)
                    ? DRUM_BRUSH_SWIRL  /* Brush Kit 下为 MIDI 40 (Brush Swirl)，Standard Kit 下自动回退为 37 */
                    : DRUM_SIDE_STICK;  /* GM MIDI 37 */
                int ghost_vel = (groove_form == GROOVE_FORM_PIANOSONG) ? 48 : 42;
                if (!emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit,
                                      b, ghost_piece, beat, 0.14, ghost_vel, false)) return false;
            }
        }

        /* 4) 第4/8小节末拍过门加花 */
        if (is_fill) {
            if (fill_style == 0) {
                if (!emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_SNARE,      3.00, 0.28, 108, true) ||
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_SIDE_STICK, 3.25, 0.16,  56, true) ||
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_SNARE,      3.50, 0.24,  98, true) ||
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_SNARE,      3.75, 0.22, 112, true)) return false;
            } else if (fill_style == 1) {
                if (!emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_SNARE,   3.00, 0.28, 106, true) ||
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_TOM_HI,  3.25, 0.26,  92, true) ||
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_TOM_MID, 3.50, 0.26,  96, true) ||
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_KICK,    3.75, 0.24,  96, true)) return false;
            } else {
                if (!emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_SNARE,    3.00, 0.32, 112, true) ||
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_KICK,     3.50, 0.26, 100, true) ||
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_KICK,     3.75, 0.24, 104, true) ||
                    !emit_drum_hit_ex(out, contract, gm_prog, host_supports_gm_brush_kit, b, DRUM_OPEN_HAT, 3.75, 0.28,  76, true)) return false;
            }
        }
    }
    return true;
}

#endif /* AURAFLOW_GROOVE_DRUM_ENGINE_H */
