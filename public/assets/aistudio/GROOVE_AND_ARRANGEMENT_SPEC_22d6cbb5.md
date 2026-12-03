# Harmonic Atelier 2.0 — GrooveContract 与五风格多轨编曲律动参考手册

> 本文档完整提取自 Harmonic Atelier 2.0 算法编曲引擎（`clock.ts` + `arranger.ts`），涵盖 **Master Clock / GrooveContract 微时值系统**、**5 大风格 × 2 子律动鼓组（含 A/B 变体与 4 小节 Fill）**、**风格化 Bass 线条生成**、**15 套钢琴伴奏织体与声部避让算法**，以及 **工程级混音/防重叠卫生机制**，可直接作为其他音乐/编曲 App 的设计蓝本与移植规范。

---

## 一、整体编曲哲学与协同数据流

很多自动编曲听起来“机械、打架、风格趋同”，根源往往是各轨独立量化到死网格、音区重叠、缺乏动态呼吸。本系统的核心解法是 **单向协同管道 + 四大律动契约**：

```text
[Layer 1] GrooveContract (唯一时钟基准: PPQN=480, Swing, 角色微偏移, Humanize)
      │
      ├──► [Track 1] Drums       ──► 建立底鼓/反拍骨架、4小节过渡Fill与段落能量起伏
      ├──► [Track 2] Bass        ──► 咬合底鼓/风格律动，输出 activeBars 集合
      ├──► [Track 3] Piano Comp  ──► 读取 activeBars 自动切换无根声部(Rootless)与左手音区
      └──► [Track 4] Pad Halo    ──► 退居背景层，提供导音光晕与平滑 CC11 表情呼吸
      │
      ▼
[Post-Process] sanitizeTrackNotes (强制零同音重叠 + 4 tick 释放气口)
```

### 四大核心区分法则
1. **分轨角色微偏移（Micro-Timing Hierarchy）**：不同风格不是靠换音色，而是靠 **Swing 模式差异**（Jazz 8 分三连音摇摆 vs Lo-Fi/R&B 16 分口袋摇摆 vs Pop/Bossa 直拍）和 **前后错位关系**（Lo-Fi/R&B 军鼓滞后拖出口袋；Jazz 叮叮镲与 Bass 微抢拍拉出推进力）。
2. **明确音区隔离（Register Contract）**：
   - **Bass**：`A1–B2`（MIDI `33–47`），严格纯干声 `CC91 = 0`。
   - **Piano LH**：有 Bass 时收束为 `C3–B3`（`48–59`）Shell 声部；无 Bass 时下探展开到 `D2–E3`（`38–52`）甚至宽十度。
   - **Piano RH**：`F3–Eb5`（`53–75`），围绕中心点 `Eb4 (63)` 做最小移动声部连接（Voice Leading）。
   - **Pad Halo**：`G3–B4`（`55–71`），只取 3 个导音/色彩音，音量和滤波退居背景。
   - **Lead 主旋律预留区**：`C5–G6`（`72+`）全部留白。
3. **确定性子种子隔离（Deterministic Sub-Seeds）**：每条轨道从主 `seed` 派生独立伪随机数生成器（Drums `0x4452554d` / Bass `0x42415353` / Piano `0x5049414e`），保证修改某轨开关不影响其他轨的随机微抖动与概率幽灵音。
4. **段落能量联动（Section Energy `0.35..1.0`）**：每个和弦携带 `sectionEnergy`，同时驱动鼓组力度缩放、Bass 强弱/八度抬升、钢琴织体张力与 Pad 自动入场时机。

---

## 二、Layer 1：GrooveContract 主时钟与微时值算法

### 1. 基础时钟网格
- `PPQN = 480`（每四分音符 480 ticks）
- `TICKS_PER_BEAT = 480`
- `TICKS_PER_BAR = 1920`（4/4 拍）
- `TICKS_PER_SIXTEENTH = 120`（一小节 16 步：`step16 ∈ [0..15]`）
- BPM 安全区间：`56–124 BPM`
- 4 小节过渡点：`bar = 3, 7, 11, ...`（0-indexed，即 `(bar + 1) % 4 === 0`）

### 2. 10 种律动参数矩阵（5 风格 × 2 子律动）

| Groove ID | 风格 | 默认 BPM (范围) | Swing 比例 | 军鼓偏移 (ticks) | 踩镲/叮叮偏移 | Bass 偏移 | Piano 偏移 | Humanize 上限 | GM 音色 (Piano/Bass/Pad/Drum) | Auto 策略 (Bass/Pad) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `lofi_boom_bap` | Lo-Fi | 84 (68–98) | **0.59** (16分) | **+14** | +6 | +4 | +8 | ±7 | 4(Rhodes)/33/89/0 | 开 / 开 |
| `lofi_halftime` | Lo-Fi | 72 (58–88) | **0.57** (16分) | **+18** | +10 | +6 | +10 | ±8 | 4(Rhodes)/38(Sub)/89/0 | 开 / 开 |
| `jazz_swing` | Jazz | 112 (82–124) | **0.64** (8分) | +6 | **-4** | **-3** | +4 | ±6 | 0(Grand)/32(Upright)/48/32 | 开 / 关* |
| `jazz_bossa_brush` | Jazz | 98 (72–120) | **0.51** (直拍) | +4 | +2 | 0 | +3 | ±5 | 0(Grand)/32(Upright)/89/40 | 开 / 关* |
| `rnb_pocket_16` | R&B | 88 (70–108) | **0.56** (16分) | **+15** | +8 | +6 | +8 | ±6 | 4(Rhodes)/33/91/0 | 开 / 开 |
| `rnb_slow_jam` | R&B | 66 (56–80) | **0.55** (16分) | **+16** | +9 | +8 | +10 | ±7 | 5(DX EP)/35(Fretless)/89/0 | 开 / 开 |
| `pop_straight_8` | Pop | 106 (86–124) | **0.50** (直拍) | +2 | 0 | 0 | 0 | ±4 | 0(Grand)/33/89/8(Room) | 开 / 开 |
| `pop_ballad_16` | Pop | 74 (58–92) | **0.50** (直拍) | +5 | +2 | +2 | +4 | ±5 | 0(Grand)/33/48(Strings)/8 | 开 / 开 |
| `piano_cantabile` | Piano Song | 72 (56–96) | **0.50** (直拍) | +6 | +4 | +4 | +6 | ±9 | 0(Grand)/42(Cello)/49/40 | **关 / 关*** |
| `piano_cinematic` | Piano Song | 80 (58–110) | **0.50** (直拍) | +4 | +2 | +2 | +4 | ±6 | 0(Grand)/43(Contra)/48/48 | 智能* / 智能* |

> **关键设计点评**：
> - **为什么 Jazz Swing 有“往前推”的弹性？** `hatOffset = -4`、`bassOffset = -3`，叮叮镲和 Walking Bass 略微抢在节拍器之前，而钢琴 (`+4`) 和军鼓 (`+6`) 稍微靠后，形成经典爵士三重奏的“前拉后拽”。
> - **为什么 Lo-Fi / R&B 极其丝滑慵懒？** 军鼓滞后 `+14 ~ +18 ticks`（在 80 BPM 下约 `22–28 ms`），电钢滞后 `+8 ~ +10 ticks`，底鼓留在 `0` 基准线上，瞬间出 Dilla / Neo-Soul 的 Pocket 空间感。
> - **为什么 Pop 听起来干脆有力？** `swing = 0.50`，`hat/bass/piano = 0`，`humanize` 压缩到 `±4 ticks`，所有瞬态精准对齐。

### 3. 核心微时值映射函数 `applyGrooveTick`（可直接移植）

将逻辑网格 `(bar, step16)` 映射为精确 MIDI tick：

```ts
function applyGrooveTick(
  bar: number,
  step16: number, // 0..15
  track: 'drums' | 'bass' | 'piano' | 'pad',
  contract: GrooveContract,
  rng?: DeterministicRng,
  options?: { isSnare?: boolean; isHat?: boolean; noHumanize?: boolean }
): number {
  const barOrigin = bar * contract.ticksPerBar; // 1920
  const beatIndex = Math.floor(step16 / 4);     // 0..3
  const subStep = step16 - beatIndex * 4;       // 0..3 (拍内16分位置)

  let offsetWithinBeat = subStep * contract.ticksPerSixteenth; // 默认直拍: 0, 120, 240, 360
  const swing = contract.groove.swingRatio;

  // 【双模式 Swing 引擎】
  if (swing >= 0.60) {
    // 模式 A：8分音符爵士三连音摇摆 (Jazz Swing, swing=0.64)
    // 拍内反拍(subStep=2)延后至 480 * 0.64 = 307 ticks (近似三连音第3份)
    if (Math.abs(subStep - 2) < 0.01) {
      offsetWithinBeat = Math.round(contract.ticksPerBeat * swing);
    } else if (Math.abs(subStep - 1) < 0.01) {
      offsetWithinBeat = Math.round(contract.ticksPerBeat * 0.30);
    } else if (Math.abs(subStep - 3) < 0.01) {
      offsetWithinBeat = Math.round(contract.ticksPerBeat * 0.82);
    }
  } else if (swing > 0.505) {
    // 模式 B：16分音符口袋摇摆 (Lo-Fi / Neo-Soul, swing=0.55..0.59)
    // 保持8分反拍(subStep=2)稳在240，只摇摆每对8分内部的第2个16分音符(subStep=1, 3)
    const pairTicks = contract.ticksPerBeat / 2; // 240
    if (Math.abs(subStep - 1) < 0.01) {
      offsetWithinBeat = Math.round(pairTicks * swing);
    } else if (Math.abs(subStep - 3) < 0.01) {
      offsetWithinBeat = Math.round(pairTicks + pairTicks * swing);
    }
  }

  // 【角色固定微偏移】
  let roleOffset = 0;
  if (track === 'drums') {
    if (options?.isSnare) roleOffset = contract.groove.snareLaybackTicks;
    else if (options?.isHat) roleOffset = contract.groove.hatOffsetTicks;
  } else if (track === 'bass') {
    roleOffset = contract.groove.bassOffsetTicks;
  } else if (track === 'piano') {
    roleOffset = contract.groove.pianoOffsetTicks;
  }

  // 【有界确定性人性化微抖动】
  const humanize =
    rng && !options?.noHumanize && contract.groove.humanizeMaxTicks > 0
      ? rng.nextInt(-contract.groove.humanizeMaxTicks, contract.groove.humanizeMaxTicks)
      : 0;

  const rawTick = Math.round(
    barOrigin + beatIndex * contract.ticksPerBeat + offsetWithinBeat + roleOffset + humanize
  );
  return Math.max(0, Math.min(contract.totalTicks - 15, rawTick));
}
```

---

## 三、Layer 3-1：5 大风格鼓组（Drums）A/B 编织与 4 小节 Fill

### 1. 通用动态与防机械规则
- **GM 标准鼓键位**：`Kick=36`, `SideStick=37`, `Snare=38`, `Clap=39`, `ClosedHat=42`, `PedalHat=44`, `LowTom=45`, `OpenHat=46`, `MidTom=47`, `Crash=49`, `HighTom=50`, `Ride=51`, `RideBell=53`, `Shaker=70`。
- **能量缩放**：`velScale = 0.78 + sectionEnergy * 0.28`，叠加 `rng.nextInt(-5, 5)` 力度抖动，钳位 `[20, 118]`。
- **概率幽灵音（Probabilistic Ghost Notes）**：每个击打可附带 `prob`（如 `0.45~0.75`），让 4/8/32 小节循环每小节呼吸感自然微变，不呆板。
- **8 小节大段落入口**：`bar > 0 && bar % 8 === 0` 时（非 Piano Song）自动在 `step 0` 叠加柔和 `Crash`（Jazz 用 `Ride`）。
- **低频混音卫生**：鼓组 `CC91 <= 8`，保持干脆紧致。

### 2. 五大风格 × 2 子律动 × A/B 完整步进表（`step 0..15`）

> 符号说明：`step(vel)` 表示必打，`step(vel@prob)` 表示概率触发。

#### ① Lo-Fi / Boom Bap
- **`lofi_boom_bap` · A（90s 经典颗粒感）**
  - Kick：`0(96)`, `7(72@0.75)`, `10(90)`
  - Snare：`4(84)`, `12(88)`, `15(36@0.55 幽灵音)`
  - Hat：8 分踩镲 `0(64), 2(48), 4(60), 6(46), 8(62), 10(48), 12(60)` + `14 OpenHat(52@0.45)`
- **`lofi_boom_bap` · B（Dilla 错拍切分）**
  - Kick：`0(95)`, `3(76)`（1拍第4个16分抢拍！）, `9(86)`, `11(68@0.70)`
  - Snare / Rim：`4(84)`, `12(88)`, `14 SideStick(44@0.60)`
  - Hat：`0(58), 2(42), 5(38@0.70), 6 OpenHat(48@0.50), 8(60), 10(45), 12(58), 14(44)`
- **`lofi_halftime` · A（第 3 拍沉降慢拍）**
  - Kick：`0(94)`, `6(74@0.70)`, `11(78@0.65)`
  - Snare：**仅落第 3 拍** `8(84)`（反拍减半，拉宽空间）
  - Hat：稀疏四分 `0(54), 4(48), 8(56), 12(48)` + `14 OpenHat(44@0.50)`
- **`lofi_halftime` · B（幽灵军鼓飘浮）**
  - Kick：`0(92)`, `10(82)`
  - Snare / Rim：`5 Ghost(34)`, `8 SideStick(78)`, `14 Ghost(36@0.70)`
  - Shaker & Hat 交错：正拍 `0, 4, 8, 12` 打 `Shaker(44..48)`，反拍 `2, 6, 10, 14` 打 `ClosedHat(40..44)`

#### ② Jazz
- **`jazz_swing` · A（Spang-a-lang 经典叮叮）**
  - Ride：`0(72)`, `4(68)`, `6(56)`（受 64% swing 延迟成三连音跳点）, `8(74)`, `12(68)`, `14(58)`
  - Pedal Hat：**严格 2、4 拍脚踩** `4(56)`, `12(58)`
  - Kick（羽击轻点 Feathering）：`0(44)`, `8(40@0.65)`
  - Snare Comp：`10(42@0.40)`
- **`jazz_swing` · B（互动切分对答）**
  - Ride：`0(74)`, `2(50@0.55)`, `4 RideBell(68)`, `6(56)`, `8(74)`, `12(70)`, `14(58)`
  - Pedal Hat：`4(60)`, `12(62)`
  - Kick & Snare 切分对话：`0 Kick(54)`, `6 Snare(52@0.70)`, `10 Kick(58@0.65)`, `14 Snare(54@0.60)`
- **`jazz_bossa_brush` · A（Bossa Nova 16分边击克拉维）**
  - Kick（心跳律动）：`0(72)`, `6(58)`, `8(70)`, `14(58)`
  - SideStick（地道拉丁骨架）：`0(66)`, `3(62)`, `6(64)`, `10(60)`, `12(64)`
  - ClosedHat：轻盈直拍 8 分 `0, 2, 4, 6, 8, 10, 12, 14`（强拍 46–48，弱拍 38）
- **`jazz_bossa_brush` · B（爵士刷鼓轻扫）**
  - Kick：`0(48)`, `8(44@0.70)`
  - Brush Texture：正拍 `0, 8 Shaker(42..44)`，2/4 拍 `4, 12 Snare(46..48) + PedalHat(44..46)`
  - Ride：`0(54)`, `6(42)`, `8(52)`, `14(42)`

#### ③ R&B / Neo-Soul
- **`rnb_pocket_16` · A（Neo-Soul 16分口袋）**
  - Kick：`0(96)`, `7(78)`, `10(88)`
  - Snare：`4(86)`, `12(90)`, `15 Ghost(36@0.65)`
  - Hat：**全 16 分律动** `0..15`（四分正拍 `60`、八分反拍 `48`、奇数 16 分 `34@0.72`，第 `14` 步改 `OpenHat`）
- **`rnb_pocket_16` · B（边击幽灵切分）**
  - Kick：`0(94)`, `3(72@0.75)`, `9(86)`, `14(68@0.50)`
  - Snare / Rim / Clap：`4 SideStick(84)`, `7 Ghost(34)`, `12 Snare(84) + Clap(58@0.60)`
  - Hat：8 分 `0, 2, 4, 6, 8, 10, 12, 14`（正拍 56，反拍 44）
- **`rnb_slow_jam` · A（丝绒慢板反拍）**
  - Kick：`0(92)`, `6(68@0.65)`, `10(84)`
  - Rim / Snare：`4 SideStick(76)`, `12 Snare(80)`（第 2 拍轻边击、第 4 拍实军鼓的经典慢板层次！）
  - Hat：柔和 8 分 `0..12` + `14 OpenHat(44@0.55)`
- **`rnb_slow_jam` · B（深夜双底鼓脉冲）**
  - Kick：`0(94)`, `2(64@0.65)`, `11(82)`, `14(70@0.55)`
  - Snare + Clap：**Halftime 第 3 拍叠打** `8 Snare(84) + Clap(54)`
  - Shaker：8 分 `0..14`（48 / 34 交替）

#### ④ Pop
- **`pop_straight_8` · A（紧凑 8 分流行驱动）**
  - Kick：`0(100)`, `6(84)`, `8(94)`
  - Snare：`4(92)`, `12(94)`
  - Hat：清脆 8 分 `0..12`（70 / 54）+ `14 OpenHat(54@0.55)`
- **`pop_straight_8` · B（四拍底鼓副歌拉升 Four-on-the-Floor）**
  - Kick：**每拍实锤** `0(102), 4(94), 8(98), 12(94)`
  - Snare + Clap：`4` 与 `12` 双叠（Snare 92–94 + Clap 68–70）
  - Hat：正拍 `0, 4, 8, 12 ClosedHat(56)` + 反拍 `2, 6, 10, 14 OpenHat(62)`（经典迪斯科/流行副歌推力）
- **`pop_ballad_16` · A（抒情边击递进）**
  - Kick：`0(86)`, `10(78)`
  - SideStick：`4(74)`, `12(78)`
  - ClosedHat：克制 8 分 `0..14`（54 / 40）
- **`pop_ballad_16` · B（宽银幕大歌全鼓）**
  - Kick：`0(96)`, `7(76)`, `10(90)`
  - Snare：`4(88)`, `12(92)`
  - Ride：**8 分宽广叮叮镲替代踩镲** `0..14`（64 / 48）

#### ⑤ Piano Song
- **`piano_cantabile` · A（极轻沙锤与鼓刷耳语）**
  - Shaker：稀疏四分 `0(38), 4(32), 8(40), 12(34)` + `12 SideStick(36@0.55)`（绝不破坏独奏钢琴呼吸）
- **`piano_cantabile` · B（轻柔边击与低音通鼓）**
  - LowTom：`0(54)`, `8(46@0.70)`；SideStick：`4(48), 12(50)`；Shaker：`0(36), 8(38)`
- **`piano_cinematic` · A（剧场低音通鼓脉冲）**
  - Toms：`0 LowTom(82)`, `6 LowTom(60)`, `8 MidTom(68)`, `12 LowTom(72)` + 四分 `Shaker(38..46)`
- **`piano_cinematic` · B（史诗大鼓与通鼓涌动）**
  - Kick + Toms：`0 Kick(96)+LowTom(86)`, `4 MidTom(68)`, `6 LowTom(70)`, `8 Kick(92)+Snare(74)`, `10 LowTom(72)`, `12 MidTom(76)`, `14 LowTom(78)`

### 3. 4 小节段落过渡加花（Fill）规则
当 `drumFillEnabled && (bar + 1) % 4 === 0` 时：
1. **自动避让**：主循环鼓型跳过所有 `hit.step >= 10` 的击打，防止与 Fill 叠打杂乱。
2. **分风格注入 `step 10..15`**：
   - **Jazz**：`10 Snare(56)` → `12 HighTom(62)` → `14 Snare(66)` → `15 Kick(60)`（轻巧摇摆过门）
   - **Piano Song**：`10 LowTom(58)` → `12 MidTom(64)` → `14 LowTom(72)`（低沉剧场过渡）
   - **R&B / Lo-Fi**：`10 Snare(62)` → `11 Ghost(48)` → `12 HighTom(72)` → `13 MidTom(76)` → `14 LowTom(82)` → `15 Kick(74)`（16分渐强滚动）
   - **Pop**：`10 Snare(82)` → `12 HighTom(86)` → `13 MidTom(88)` → `14 LowTom(92)` → `15 Snare(94)`（干脆利落通鼓级联）

---

## 四、Layer 3-2：5 大风格 Bass 线条编织与智能入场

### 1. 基础约束与智能入场 (`auto` 模式)
- **音域归一化**：`toBassPitch(pc, 33, 47)` 将根音稳定折算在 `A1–B2`（MIDI `33–47`），既具厚度又不会低到发糊。
- **混音铁律**：`volume = 94`, `pan = 64`, **`reverbSend = 0`**（100% 干声低频）。
- **智能入场逻辑**：
  - `piano_cantabile`：`defaultBassAuto = false`，自动模式保持纯钢琴独奏。
  - `piano_cinematic`：在 12/32 小节长曲式中，前 4 小节（`bar < 4` 且能量 `< 0.6`）默静，让钢琴开场留白，随后低音提琴顺滑切入。
  - 每次生成后向后续的 Piano Comp 传出 `activeBars: Set<number>`。

### 2. 五大风格（6 种核心算法）线条写法

设当前和弦根音 `rootMidi`、三音 `thirdMidi`、五音 `fifthMidi`，下一和弦根音 `nextRootMidi`，基础力度 `velBase = clamp(74 + energy * 24, 58, 102)`：

1. **Jazz Swing — 真正的四分音符 Walking Bass**
   - 按和弦拍数 `b = 0 .. numBeats-1`，每拍一音，时值 `0.90 × TICKS_PER_BEAT`（连贯微断）：
     - `b === 0`：`rootMidi`（重心加权 `+8 vel`）
     - `b === 1`：`55%` 概率选 `thirdMidi`，`45%` 选 `fifthMidi`
     - `b === 2`：`fifthMidi`
     - **`b === numBeats - 1`（末拍核心技巧）**：自动计算下一和弦根音的 **上下半音经过音（`nextRootMidi ± 1`）**，选择离当前 `rootMidi` 更近的那个半音作为导音滑入下个和弦！
2. **Jazz Bossa — 拉丁根五心跳律动**
   - 满小节 4 步：`step 0` 根音（时值 `5.5` 步，即附点四分）→ `step 6` 五音（`2` 步）→ `step 8` 五音（`5.5` 步）→ `step 14` 根音（`2` 步）。五音若 `> 50` 自动下移八度保持温厚。
   - **关键配合**：`step 0 / 6 / 8 / 14` 与 Bossa 底鼓完全同频咬合！
3. **Lo-Fi — 锁底鼓亚低音（Boom Bap vs Halftime）**
   - **Boom Bap**：`0` 根音(`6.5步`) → `7` 五音(`2.5步, @0.65`) → `10` 根音(`4.5步`) → `15` 高八度或五音轻点(`1步, @0.40`) —— 与 Boom Bap 底鼓 `0 / 7 / 10` 严丝合缝。
   - **Halftime**：`0` 长根音(`9.5步`) → `10` 根音(`4.5步`) → `14` 面向下一根音的下行半音导音 `nextRootMidi - 1` (`1.8步, @0.45`)。
4. **R&B / Neo-Soul — 16 分切分口袋与高八度点缀**
   - 满小节：`0` 根音(`5.5步`) → **`7` 高八度跳音** `rootMidi + 12`（若 `<= 54` 否则用五音，`2.2步`）→ `10` 稳回根音(`4.0步`) → **`14` 全音阶预推导音**（`nextRoot > root ? nextRoot - 2 : nextRoot + 2`，`1.8步, @0.60`）。
   - 半小节拆分：`0` 根音 + 末尾 2 步五音切入下一和弦。
5. **Pop — 8 分脉冲驱动 vs 抒情托底**
   - **Straight 8**：均匀 8 分音符（每 2 步一音，时值 `1.75` 步），正拍 `+8 vel`、反拍 `-8 vel`。**高潮自动变形**：当 `sectionEnergy > 0.85` 时，偶数反拍自动跳高八度 `rootMidi + 12`，副歌瞬间拉升！
   - **Ballad 16**：`0` 绵长根音（`10` 步 × `0.94`）+ `10` 步温柔五音过渡到小节尾。
6. **Piano Song（Cinematic / Cantabile）**
   - 整和弦 `96%` 持续长音 Pedal（低音提琴/大提琴质感），稳稳托住钢琴与弦乐。

---

## 五、Layer 3-3：钢琴伴奏（Piano Comp）避让引擎与 15 套织体库

### 1. 声部连接与 Bass 自动避让算法（`buildVoiceLedCompVoicing`）

这是让钢琴“像真乐手在和乐队配合”而不是“死板贴和弦块”的最关键算法：

1. **右手最小移动声部连接（Voice Leading）**：
   - 记录上一个和弦 RH 音高均值 `targetCenter`（首个和弦默认 `63 = Eb4`）。
   - **核心切换**：若当前小节 `bassActiveInBar === true` 且和弦音数 `>= 4`，RH 自动剥离根音，使用 **Rootless 无根排列（3-5-7-9）**；否则保留根音取前 4 音。
   - 每个和弦音在 `[53, 75]`（`F3–Eb5`）内遍历八度 `{48, 60, 72}`，挑选距离 `targetCenter` 最近的音高，彻底消除生硬大跳并空出顶部主旋律区。
2. **左手随 Bass 智能变形**：
   - **`bassActiveInBar === true`（乐队模式）**：左手抬升到 `C3–B3 (48–59)`，仅弹 **Root + 7th 双音 Shell**，彻底避开 Bass 的 `A1–B2` 频段！
   - **`bassActiveInBar === false`（独奏/无 Bass 模式）**：左手自动下探到 `D2–E3 (38–52)`，铺开 **Root + 5th**；若是 `piano_song` 独奏风格，再向上补出宽广的 **10 度音（Root + 12 + 3rd）**，瞬间填满声场。
3. **拟真触键函数 `pushVoicing`**：
   - 支持 `strumTicks`（微滚奏步进，`0..24 ticks`）：从低音到高音逐音延迟起音，同时缩短对应时值，避免方块机械感。
   - 顶音自动 `+3 vel`（模拟真实钢琴手突出最高和声导音的习惯），各音叠加 `±4` 确定性力度微抖动。

### 2. 五大风格 × 3 套 = 15 套钢琴伴奏织体精确规则

基础力度：`velBase = clamp(62 + sectionEnergy * 24, 48, 96)`。

| 风格 | 织体 ID | 织体名称 | 节奏与声部编织规则（基于和弦内 `offset 0..totalSteps`） | 微滚奏 `strum` |
| :--- | :--- | :--- | :--- | :---: |
| **Lo-Fi** | `lofi_rhodes_broken` | Rhodes 温暖分解 | `0`: LH 延音(11步) + RH 滚奏(9步)；`10`: RH 顶部 2 色彩音轻触(4.5步, -12 vel) | `14 / 8` |
| **Lo-Fi** | `lofi_dusty_stabs` | Dusty 切分点奏 | `0`: 全声部短促切分(2.5步, +2 vel)；`6`: RH 反拍回声(1.8步, -10 vel)；`10`: RH 切分(3步) | `6 / 0 / 6` |
| **Lo-Fi** | `lofi_drift_arp` | 雨夜飘浮琶音 | `0`: LH 整和弦长音；RH 每 2 步循环上行琶音(时值 3.2 步)，**28% 概率休止留白** | `0` |
| **Jazz** | `jazz_charleston` | Charleston 经典切分 | `0`: 全声部附点四分(3.5步)；`6`: RH 2拍半切分(2.5步)；`14`: 75%概率 RH 提前抢拍推进(1.8步) | `8 / 6 / 4` |
| **Jazz** | `jazz_bill_evans` | Bill Evans 无根声部 | 纯 RH 无根排列：`0` 长延音呼吸(10步)；`10` 柔和应答(5.2步, -8 vel) | `10 / 8` |
| **Jazz** | `jazz_bossa_comp` | Bossa 拉丁切分 | 紧扣拉丁 2-3 Clave 步点 **`[0, 3, 6, 10, 12]`**，每击短促 `1.8` 步（首击全声部，其余 RH） | `4` |
| **R&B** | `rnb_gospel_swells` | Gospel 柱式呼吸 | `0`: 全声部宽厚块(6步, +4 vel)；`6`: RH 推进(4步)；`12`: 全声部第 4 拍强转折(3.2步) | `12 / 10 / 8` |
| **R&B** | `rnb_neosoul_cluster` | Neo-Soul 16分碎粒 | `0`: LH 长音 + RH 簇和弦(5.5步)；**`9→10`**: RH 次高音(`1.4步, -14 vel`) 16分倚音滑向最高音(`4.5步`) | `10` |
| **R&B** | `rnb_ep_pocket` | 电钢慢板长音 | `0`: 全声部丝滑慢滚奏撑满全和弦；`12`: RH 顶部 2 音极轻内声部呼吸(3.4步, -14 vel) | `16 / 8` |
| **Pop** | `pop_driving_8th` | 八分柱式推动 | 每 2 步一击(时值 `1.75` 步)：**四分正拍(`s%4===0`)全声部 `+4 vel`，反拍仅 RH `-10 vel`** | `0` |
| **Pop** | `pop_ballad_arp` | 抒情流水分解 | `0`: LH 延音托底；序列 `[lh[0], ...rh]` 每 2 步循环流动(时值 `3.6` 步，正拍 +6/反拍 -6) | `0` |
| **Pop** | `pop_anthem_lift` | 大歌切分托举 | 经典流行大歌骨架 **`[0, 6, 12]`**（半小节 `[0, 4]`），连贯撑满至下一击前 `0.4` 步 | `6` |
| **Piano Song** | `piano_alberti_cantabile` | 歌唱性流动分解 | LH 以 `1-5-10-5` 模式每 2 步流水分解(时值 `3.8` 步, 首拍+10 vel)；RH `0` 处宽广慢滚奏光晕 | `18` |
| **Piano Song** | `piano_cinematic_fifths` | 影视空灵五度脉冲 | `0`: LH 长共鸣；RH 取底部 2 音(五度/三度核)每 2 步持续 8 分脉冲，**力度随小节推进线性渐强 `(-12 → 0)`** | `10 / 0` |
| **Piano Song** | `piano_intimate_chords` | 室内乐柔板和声 | `0`: 全声部超慢温润滚奏(`strum=24`)撑满和弦；`8`: RH 顶 2 音极轻耳语回应(`-14 vel`) | `24 / 14` |

---

## 六、附：背景 Pad 工程混音规范与防踩坑卫生机制

如果你的另一个 App 也要加入 Pad 铺底或导出标准 MIDI，建议直接复用以下两条底线：

### 1. Pad 退居背景的标准 MIDI CC 组合
按 General MIDI 对数音量公式 $\text{dB} = 40 \cdot \log_{10}(\text{CC7}/127)$，持续发声的 Pad 必须系统性压低干声、暗化高频、柔化起音：
- **声部选音**：只取 3 个导音/色彩音落在 `G3–B4 (55–71)`，跟随上一和弦做最小声部移动。
- **通道 CC 标定**：`CC7 = 62`（约 `-12.5 dB`，比钢琴 `104` 低约 9 dB）、`CC10 = 74`（与钢琴 `58` 微错位）、`CC91 = 60`（提高混响湿声推远声场）、`CC93 = 28`（微弱合唱展宽）、`CC74 = 48`（暗化滤波截止，避让中高频）、`CC73 = 78`（慢起音避让鼓/钢瞬态）。
- **动态呼吸**：音符力度控制在 `34–56`，配合 8 分精度的半正弦 **CC11 Expression 曲线（`48–98`）** 在每个和弦内自然涨落。
- **音频母线 EQ**：独立 `padBus` 串联 **`310 Hz HPF + 1150 Hz LPF`（务必保持 `Q = 0` 平坦响应防啸叫）**，干声衰减至 `0.40`、混响发送 `0.68`，让 WebAudio 与采样音源听感一致。

### 2. 强制零同音重叠清洗（`sanitizeTrackNotes`）
由于微时值偏移、Humanize 与滚奏可能让同一音高（如连续 8 分钢琴柱式或踩镲）前后首尾相撞，所有轨道输出前必须经过统一清洗：
1. 按 `(startTick, pitch)` 排序，相同 `(startTick, pitch)` 只保留力度更高者。
2. 维护 `lastByPitch` 映射：若前一个同音高音符的 `endTick > next.startTick - 4`，强制将前音缩短至 `next.startTick - 4`（留出干净的 4-tick Note-Off 释放间隙）。
3. 将所有音符尾部钳位在 `totalTicks - 2` 以内，保证无缝循环播放与 DAW 导入零卡音。
