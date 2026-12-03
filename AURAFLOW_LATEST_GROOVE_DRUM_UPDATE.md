# AuraFlow Tap ESP32-S3 (DREAM SAM5504) — GrooveContract v2、20 鼓/COMP 织体与 9 大过门原型最终交付规范

> **适用工程**：`02_aurafow_tap_esp32s3`（ESP32-S3 + DREAM SAM5504 DSP，`96 PPQN / 384 Ticks per 4/4 Bar`，`-std=gnu17`）  
> **状态**：TypeScript 引擎 (`corpus100.ts` / `types.ts` / `midiExport.ts` / `pianoAudio.ts`) 与 GNU C17 固件头文件 (`gnuC17Source.ts`) **100% 同构对齐并全部通过单测与 `-Wall -Wextra -Werror` 编译校验**。  
> **边界约定**：当前保持 **无独立 Bass 音频/MIDI 轨**（Bassline 后续专项设计），但 `GrooveContract v2` 已将 Bass 咬合字段（`bassFeel` / `bassAnchorsA` / `bassAnchorsB` / `bassPickupBeat` / `bassRegisterMidi` / `bassPocketOffsetBeats` / `bassFillAction` / `compLhAdapt`）完整契约化并接入 COMP 钢琴奇偶小节自适应逻辑。

---

## 一、 核心审计修复总览（v1 → v2）

| 序号 | 审计项 | v1 缺陷 | v2 最终落地修复 |
| --- | --- | --- | --- |
| **1** | **Halftime 第 4 拍主军鼓撞拍 Bug** (`Lo-Fi 01`, `R&B 05`) | 半速鼓第 3 拍刚打完主军鼓，第 4 小节过门又在第 4 拍重砸一颗 `vel 92~96` 主军鼓，破坏半速重力 | 拆分为 **9 大 YouTube 验证过门原型 (`FillArchetypeId 0..8`)**；`FILL_LOFI_HALFTIME_DROP (1)` 与 `FILL_RNB_HALFTIME_SWELL (5)` 在第 4 拍 **0 颗主军鼓** |
| **2** | **DREAM SAM5504 GM Brush Kit (`PC 40`) 硬件映射** (`02B / 03A / 03B / 05B / 08B`) | Standard Kit (`PC 0`) 下 `MIDI 40` 是 Electric Snare，且 `03A` 每小节 8 击 `brush_swirl` 容易抽气 | 新增 `requiresBrushKitPc40` 标记，MIDI 导出与固件在 Ch10 发送 `Program Change 40 (0xC9 0x28)`；`GK-03A` 改为 **每小节仅 4 击四分长扫圈 (`MIDI 40`, `0.95B` 延音, `vel 62/54`) + 4 击摇摆 `Brush Tap` (`MIDI 38`, `2, 2&, 4, 4&`, `vel 68/54`)**，零 `MIDI 42` |
| **3** | **Boom Bap (`00`) 恢复纯正 62% 八分 MPC 网格** | 曾切到 `16th` 网格导致 `1& / 2& / 3&` 八分反拍失去 MPC 摇摆 | 恢复 `grid: 'eighth', swingRatio: 0.62, defaultBpm: 84`：`1&/2&/3&` 全部真实摇摆至 `0.62/1.62/2.62B`（`+85.7ms`），同时分段线性映射依然将偶小节 `4a (3.75B)` 推迟至 `3.81B (+43ms)` |
| **4** | **R&B `04A` 与 Slow-Jam `05A / 05B` 去杂音降密** | `04A` 多余 `4e` 鬼音拥挤；`05A` `1a/3a` 碎跳镲过于喧闹 | `04A` 仅保留干净的 `2a (1.797B)` 单点鬼音 + 偶小节 `1a (0.79B)` 独踩；`05A` 恢复干净 8 分闭镲 + `4&` 开镲，把 56% 16 分摇摆集中到 `2a (1.786B)` 前导鬼音与偶小节 `4a (3.78B)` 底鼓挑拍 |
| **5** | **Pop `07` & Cinematic `09` 诚实回归 50% 平直网格** | 虚标 `54%` / `53%` 摇摆却缺乏摇摆特征或听感僵硬 | 双双诚实回归 `swingRatio: 0.50`：`07` 用 **Drumeo 经典慢歌线性拆解过门 (`4 军鼓 → 4e 休止 → 4& 高嗵 → 4a 中嗵 → Bar 5 轻 Crash`)**；`08/09` 第 4 小节第 4 拍鼓组 0 击，COMP 执行 `solo_piano_turnaround` 独唱 |
| **6** | **COMP 钢琴与未来 Bass 的奇偶小节契约咬合** | COMP 左手过去仅读单一 `kickAnchors` 导致 Bar 1 / Bar 2 不一致 | 全面切换至 `bassAnchorsA`（奇小节）/ `bassAnchorsB`（偶小节）+ `compFillAction` + `bassPickupBeat`（`08/09` 为 `null`），`PT-00B` Bar 1 第 3 拍与 `GK-00A` 同步留白 |

---

## 二、 `GrooveContract v2`（10 Master Grooves 全参数表）

| ID | Groove | Grid / Swing | BPM | Backbeat | RH / Snare / Bass Pocket (Beats) | PC40 | `bassFeel` | `bassAnchorsA` (奇) | `bassAnchorsB` (偶) | `bassPickup` | `bassRegister` | `compLhAdapt` | `fillArchetype` (`fillPreset`) | `compFillAction` | `bassFillAction` |
| :-: | :--- | :--- | :-: | :--- | :--- | :-: | :--- | :--- | :--- | :-: | :-: | :--- | :--- | :--- | :--- |
| `00` | `boombap` | `eighth` / `0.62` | 84 | `2_4` | `+0.028` / `+0.008` / `+0.004` | No | `kick_lock` | `[0, 1.5]` | `[0, 1.5, 2.5]` | `3.75` | `33..50` | `drop_root_when_bass_on` | `FILL_LOFI_CHOP_2_4` (`0`) | `clear_beat4` | `approach_4a` |
| `01` | `lofi_halftime` | `eighth` / `0.54` | 74 | `3_halftime` | `+0.022` / `+0.010` / `+0.004` | No | `kick_lock` | `[0, 1.5]` | `[0, 1.5, 2.5]` | `3.75` | `33..50` | `drop_root_when_bass_on` | `FILL_LOFI_HALFTIME_DROP` (`1`) | `clear_beat4` | `approach_4a` |
| `02` | `jazz` | `eighth` / `0.6667` | 94 | `2_4_pedal_chick` | `+0.015` / `+0.005` / `0.000` | No* | `walking_4` | `[0, 1, 2, 3]` | `[0, 1, 2, 3]` | `3.50` | `36..55` | `shell_3_7_only` | `FILL_JAZZ_4FEEL_COMP` (`2`) | `clear_beat4` | `walk_through_4` |
| `03` | `jazz_bossa` | `eighth` / `0.62` | 78 | `2_4_pedal_chick` | `+0.018` / `0.000` / `0.000` | **Yes** | `two_feel` | `[0, 2]` | `[0, 2]` | `3.50` | `36..54` | `shell_3_7_only` | `FILL_JAZZ_2FEEL_BRUSH` (`3`) | `clear_beat4` | `hold_beat3` |
| `04` | `rnb` | `sixteenth` / `0.58` | 78 | `2_4` | `+0.022` / `+0.014` / `+0.006` | No | `kick_lock` | `[0, 1.5, 2.5]` | `[0, 0.75, 2.5]` | `3.75` | `33..50` | `drop_root_when_bass_on` | `FILL_RNB_LINEAR_POCKET` (`4`) | `clear_beat4` | `approach_4a` |
| `05` | `rnb_halftime` | `sixteenth` / `0.56` | 68 | `3_halftime` | `+0.030` / `+0.012` / `+0.006` | No* | `kick_lock` | `[0, 1.5, 2.5]` | `[0, 1.5, 2.5]` | `3.75` | `33..50` | `drop_root_when_bass_on` | `FILL_RNB_HALFTIME_SWELL` (`5`) | `clear_beat4` | `approach_4a` |
| `06` | `pop` | `eighth` / `0.50` | 84 | `2_4` | `+0.008` / `0.000` / `0.000` | No | `root_5_pulse` | `[0, 1.5, 2]` | `[0, 1.5, 2]` | `3.50` | `36..52` | `wide_tenth_light_root` | `FILL_POP_8TH_TOM` (`6`) | `clear_beat4` | `approach_4a` |
| `07` | `pop_16th_ballad` | `sixteenth` / `0.50` | 76 | `2_4` | `+0.012` / `0.000` / `0.000` | No | `root_5_pulse` | `[0, 2, 2.5]` | `[0, 1.5, 2]` | `3.75` | `36..52` | `wide_tenth_light_root` | `FILL_POP_16TH_LINEAR` (`7`) | `clear_beat4` | `approach_4a` |
| `08` | `pianosong` | `eighth` / `0.50` | 76 | `2_4` | `+0.016` / `+0.004` / `0.000` | No* | `pedal_ballad` | `[0, 2]` | `[0, 2]` | `null` | `36..52` | `wide_tenth_light_root` | `FILL_PIANO_NEGATIVE_SPACE` (`8`) | `solo_piano_turnaround` | `hold_beat3` |
| `09` | `pianosong_cinematic` | `sixteenth` / `0.50` | 70 | `3_halftime` | `+0.024` / `+0.008` / `0.000` | No | `pedal_ballad` | `[0, 1.5]` | `[0, 1.5, 3]` | `null` | `33..50` | `wide_tenth_light_root` | `FILL_PIANO_NEGATIVE_SPACE` (`8`) | `solo_piano_turnaround` | `rest_beat4` |

> `*` 注：具体到 20 套鼓组级别，`GK-02B`、`GK-03A`、`GK-03B`、`GK-05B`、`GK-08B` 共 5 套鼓组的 `requiresBrushKitPc40 = true`，运行时由 `kit.requiresBrushKitPc40 || contract.requiresBrushKitPc40` 决定 Ch10 发送 `PC 40` 还是 `PC 0`。

---

## 三、 9 大 YouTube 校验鼓过门原型（`Bar 4 Beat 4 → Bar 5 Beat 1`）

| `fillPreset` | C17 / TS 枚举 | 适用 Groove | Bar 4 Beat 4 (`3.0..3.96`) 具体打击事件 | Bar 5 Beat 1 |
| :-: | :--- | :--- | :--- | :--- |
| `0` | `FILL_LOFI_CHOP_2_4` | `00` Boom Bap | `3.0` 主军鼓/边击干切 (`vel 92`) → `3.25/3.5` 磁带停顿休止 → `3.75 (3.81B)` 底鼓 (`vel 86`) + 鬼音 (`vel 56`) | 无 Crash |
| `1` | `FILL_LOFI_HALFTIME_DROP` | `01` Lo-Fi Halftime | **`3.0..3.5` 完全静默留白（0 颗主军鼓）** → `3.75` 轻底鼓 (`vel 82`) + 极轻鬼音 (`vel 46`) | 无 Crash |
| `2` | `FILL_JAZZ_4FEEL_COMP` | `02` Jazz 4-Feel | `3.0` 保持 `topPiece` + 踏镲 (`44`, `vel 62`) → `3.5 (3.67B)` `topPiece` + 左手轻答 (`vel 74`) | 无 Crash |
| `3` | `FILL_JAZZ_2FEEL_BRUSH` | `03` Jazz 2-Feel | `3.0` 保持 `0.95B` 平滑钢刷扫圈（或 Ride）+ 轻踏镲 (`vel 58`) → `3.5 (3.62B)` 极轻钢刷呼吸 (`vel 62`) | 无 Crash |
| `4` | `FILL_RNB_LINEAR_POCKET` | `04` R&B Pocket | `3.0` 后仰军鼓 (`vel 96`) → `3.25` 线性鬼音 (`vel 48`) → `3.5` 休止 → `3.75 (3.79B)` 单踩底鼓 (`vel 88`) | 无 Crash |
| `5` | `FILL_RNB_HALFTIME_SWELL` | `05` Slow-Jam | **`3.0` 仅极轻鬼音 (`vel 48`，0 颗主军鼓)** → `3.5` 开镲呼吸叹息 (`vel 64`) → `3.75 (3.78B)` 底鼓 (`vel 84`) | 无 Crash |
| `6` | `FILL_POP_8TH_TOM` | `06` Pop Studio | `3.0` 温暖军鼓 (`vel 94`) → `3.5` 单击中音嗵鼓 (`MIDI 45`, `vel 86`) | **轻 Crash (`49`, `vel 68`)** |
| `7` | `FILL_POP_16TH_LINEAR` | `07` 16th Ballad | `3.0` 军鼓 (`vel 94`) → **`3.25` 线性休止** → `3.5` 高嗵 (`MIDI 48`, `vel 82`) → `3.75` 中嗵 (`MIDI 45`, `vel 90`) | **轻 Crash (`49`, `vel 68`)** |
| `8` | `FILL_PIANO_NEGATIVE_SPACE` | `08` / `09` Piano Song | **全拍静默（0 打击事件）**，让钢琴执行 `solo_piano_turnaround` 独奏衔接 | 无 Crash |

---

## 四、 ESP32-S3 + DREAM SAM5504 固件对齐要点 (`harmony_engine.h`)

1. **`sizeof(GrooveDrumKitEntry) <= 36 bytes`（20 套鼓组 `.rodata` 共占 `720 bytes`）**：完整内嵌 `bass_follow_mask(_a/_b)`、`drum_only_kick_mask(_a/_b)` 与 `requires_brush_kit_pc40` 字段。
2. **DREAM SAM5504 GM 音号映射 (`gm_drum_midi_note`)**：
   - `PC 0 (Standard Kit)`：`36` Kick、`37` Side-Stick/Ghost、`38` Acoustic Snare、`42` Closed Hat、`44` Pedal Hat、`45` Low Tom、`46` Open Hat、`48` Hi-Mid Tom、`49` Crash、`51` Ride。
   - `PC 40 (GM Brush Kit, 0xC9 0x28)`：`38` = `DRUM_BRUSH_TAP`、`40` = `DRUM_BRUSH_SWIRL`，其余底鼓/镲片/踏镲键位保持 GM 兼容不变。
3. **验证命令**：
   - `npx --yes tsx --test src/engine/harmonyEngine.test.ts`（含 `gcc -std=gnu17 -O2 -Wall -Wextra -Werror` 全 10 律动与模板编译运行测试）。

---

## 五、 20 织体 `bass_follow_mask` / `drum_only_kick_mask` 契约与多 BPM 16 分摇摆对齐规范

> **设计硬约束**：
> - `bass_follow_mask = bass_follow_mask_a | bass_follow_mask_b`，`drum_only_kick_mask = drum_only_kick_mask_a | drum_only_kick_mask_b`。
> - 全部 20 套织体满足奇/偶/并集严格互斥：`(bass_follow_mask & drum_only_kick_mask) === 0`，且每一小节的底鼓掩码被严格划分：`kick_mask === ((kick_mask & bass_follow_mask) | drum_only_kick_mask)`。
> - 钢琴 COMP 左手与后续独立 Bass 轨只锁定 `bass_follow_mask & ~drum_only_kick_mask`，**绝不在非过门小节叠加鼓手专属切分/挑拍底鼓**。
> - **多 BPM 与 16 分摇摆听感对齐 (`resolveBpmAlignedSwingRatio` / `resolveBpmAlignedPocketOffsets` / `alignRhythmSectionSteps`)**：
>   - `<= 116 BPM` 保持审计摇摆比；`> 116 BPM` 时对 16 分摇摆做平滑压缩（最低保留 `45%` 摇摆余量），防止高速下 16 分切分抢拍。
>   - 超慢速（如 `50 BPM`）对微偏移做毫秒封顶：`RH <= 28 ms`、`Snare <= 18 ms`、`Bass <= 12 ms`，确保钢琴、Bass、鼓组在 `50..140 BPM` 均保持紧致咬合无错拍（Flam）。

| # | 织体编号 | `kick_mask_a` | `kick_mask_b` | `bass_follow_mask` (A / B) | `drum_only_kick_mask` (仅鼓手独踩步) |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 0 | `GK-00A / PT-00A` | `0x0041` (`1, 2&`) | `0x0441` (`1, 2&, 3&`) | `0x0441` (`0x0041` / `0x0441`) | `0x0000` (无) |
| 1 | `GK-00B / PT-00B` | `0x0041` (`1, 2&`) | `0x8441` (`1, 2&, 3&, 4a`) | `0x0441` (`0x0041` / `0x0441`) | `0x8000` (Bar 2 `4a` 挑拍) |
| 2 | `GK-01A / PT-01A` | `0x0041` (`1, 2&`) | `0x0441` (`1, 2&, 3&`) | `0x0441` (`0x0041` / `0x0441`) | `0x0000` (无) |
| 3 | `GK-01B / PT-01B` | `0x0001` (`1`) | `0x0041` (`1, 2&`) | `0x0441` (`0x0041` / `0x0441`) | `0x0000` (无) |
| 4 | `GK-02A / PT-02A` | `0x0101` (`1, 3`) | `0x1111` (`1, 2, 3, 4`) | `0x1111` (`0x1111` / `0x1111`) | `0x0000` (无) |
| 5 | `GK-02B / PT-02B` | `0x0101` (`1, 3`) | `0x4101` (`1, 3, 4&`) | `0x1111` (`0x1111` / `0x1111`) | `0x4000` (Bar 2 `4&` 轻踩) |
| 6 | `GK-03A / PT-03A` | `0x0101` (`1, 3`) | `0x0101` (`1, 3`) | `0x0101` (`0x0101` / `0x0101`) | `0x0000` (无) |
| 7 | `GK-03B / PT-03B` | `0x0101` (`1, 3`) | `0x0141` (`1, 2&, 3`) | `0x0101` (`0x0101` / `0x0101`) | `0x0040` (Bar 2 `2&` 轻点) |
| 8 | `GK-04A / PT-04A` | `0x0441` (`1, 2&, 3&`) | `0x0409` (`1, 1a, 3&`) | `0x0449` (`0x0441` / `0x0409`) | `0x0000` (无) |
| 9 | `GK-04B / PT-04B` | `0x0401` (`1, 3&`) | `0x0449` (`1, 1a, 2&, 3&`) | `0x0409` (`0x0401` / `0x0409`) | `0x0040` (Bar 2 `2&` 鼓切分) |
| 10 | `GK-05A / PT-05A` | `0x0441` (`1, 2&, 3&`) | `0x8441` (`1, 2&, 3&, 4a`) | `0x0441` (`0x0441` / `0x0441`) | `0x8000` (Bar 2 `4a` 挑拍) |
| 11 | `GK-05B / PT-05B` | `0x0041` (`1, 2&`) | `0x8441` (`1, 2&, 3&, 4a`) | `0x0441` (`0x0041` / `0x0441`) | `0x8000` (Bar 2 `4a` 挑拍) |
| 12 | `GK-06A / PT-06A` | `0x0141` (`1, 2&, 3`) | `0x0141` (`1, 2&, 3`) | `0x0141` (`0x0141` / `0x0141`) | `0x0000` (无) |
| 13 | `GK-06B / PT-06B` | `0x0041` (`1, 2&`) | `0x0141` (`1, 2&, 3`) | `0x0141` (`0x0041` / `0x0141`) | `0x0000` (无) |
| 14 | `GK-07A / PT-07A` | `0x0501` (`1, 3, 3&`) | `0x0141` (`1, 2&, 3`) | `0x0541` (`0x0501` / `0x0141`) | `0x0000` (无) |
| 15 | `GK-07B / PT-07B` | `0x0141` (`1, 2&, 3`) | `0x0541` (`1, 2&, 3, 3&`) | `0x0141` (`0x0141` / `0x0141`) | `0x0400` (Bar 2 `3&` 鼓推进) |
| 16 | `GK-08A / PT-08A` | `0x0101` (`1, 3`) | `0x0101` (`1, 3`) | `0x0101` (`0x0101` / `0x0101`) | `0x0000` (无) |
| 17 | `GK-08B / PT-08B` | `0x0001` (`1`) | `0x0101` (`1, 3`) | `0x0101` (`0x0001` / `0x0101`) | `0x0000` (无) |
| 18 | `GK-09A / PT-09A` | `0x0041` (`1, 2&`) | `0x1041` (`1, 2&, 4`) | `0x0041` (`0x0041` / `0x0041`) | `0x1000` (Bar 2 第 4 拍轻敲) |
| 19 | `GK-09B / PT-09B` | `0x0041` (`1, 2&`) | `0x0141` (`1, 2&, 3`) | `0x0041` (`0x0041` / `0x0041`) | `0x0100` (Bar 2 第 3 拍心跳) |

