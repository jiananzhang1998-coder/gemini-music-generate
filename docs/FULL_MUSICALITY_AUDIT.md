# 全链路音乐性深度审计报告（配器 · 律动 Groove · 对拍 · 鼓与过门 · Comp · Bass · PAD · Lo-Fi 专题尸检）

2026-12-15 · 本地工作台 · **100% 只读审计**（未修改任何乐谱生成、混音、播放或固件代码）

复现命令：
- 全轨 2,000 首多维审计：`bun scripts/audit-full-musicality.ts 2000`（[scripts/audit-full-musicality.ts](../scripts/audit-full-musicality.ts)）
- Bass 专项 2,000 首审计：`bun scripts/audit-bass.ts 2000`（[scripts/audit-bass.ts](../scripts/audit-bass.ts) / 专项报告 [BASS_MUSICAL_AUDIT.md](./BASS_MUSICAL_AUDIT.md)）

硬件约束基线：**ESP32-S3 + SAM5504 DREAM + PCM5102**，严格纯标准 MIDI（`Note On/Off`、`Velocity`、`Program`、`CC7/CC11/CC64/CC72/CC74/CC91/CC93`、`Ch10 NRPN`），**不依赖 WebAudio 侧链/EQ/滤波外挂**，所有诊断与改进方案均须在真机 SAM5504 硬件合成链下原生成立。

参考音乐教学与编曲基准：Berklee Contemporary Arranging & Rhythm Section Pedagogy、J Dilla / Nujabes / Idealism / Kiefer Lo-Fi 制作拆解、Questlove & Pino Palladino (*Voodoo*) / Robert Glasper Neo-Soul 口袋教学、Bill Evans / Ahmad Jamal / Jimmy Cobb / Ray Brown / Red Garland 爵士三重奏编配、Jeff Porcaro / David Foster / 久石让 / 坂本龙一流行与室内乐编曲方法论。

---

## 〇、全局核心结论（一句话定位病灶）

当前引擎的**工程硬底线非常稳**（零单音重叠、零 5ms 门控违规、零 BASS-PAD 碰撞、TS==C17 100% bit-exact），但在**听感音乐性**上存在五个跨全曲、系统性的结构失真：

1. **混音电平全线倒挂（尤其致命毁掉 Lo-Fi）**：按 GM2 / SAM5504 凹面增益曲线（`40·log10(CC7·CC11·vel / 127³)`）实测，**底鼓比键盘高 +8.0 ~ +10.7 dB、军鼓高 +4.3 ~ +8.6 dB、Bass 高 +5.1 ~ +8.6 dB**（声压感近 2 倍！）。在 Lo-Fi / R&B 里本应由 Rhodes 电钢做情绪主体，现在完全被猛砸的底鼓、军鼓和亮指弹贝斯按在地上摩擦。
2. **Lo-Fi 完全不 Chill 是「10 项叠加事故」**：除电平倒挂外，还叠加了 **28.5%–56.8% 鼓过门掺入流行摇滚 Tom 连奏与 Flam**、**0% CC64 延音踏板 + 62% 摇摆时钟把电钢反拍切碎成 160–200ms 干切短音**、**最 Chill 的 Nujabes 滚奏谱 `PT-00B` 被分配器打压到仅 2.2%**、**鼓完全无微抖动且军鼓后仰仅 5.7ms（人耳几乎不可辨）**、**100% 用标准摇滚鼓 PC 0 或电子 808 PC 25**、**前 20 小节零 PAD**——最终听感更像「偏硬的 90s 干切节拍器」，毫无深夜慵懒感。
3. **Drum Fill 严重串味 + 全库零 Crash 进段 + 全部 `stripped` 段落零底鼓**：`fillVar === 2` 的通用 Tom 过门污染了 Lo-Fi（28.5%/56.8%）和爵士钢刷三重奏（30.6%/52.4%，且硬塞 16 分音符进 66.7% 8 分摇摆被扭曲成畸形节奏）；2,000 首全风格 `crashes = 0`（流行副歌大过门砸完没有 Crash 落地）；全部 18,862 个 `stripped` 柔和主歌小节 **0 次底鼓**。
4. **Groove 微时差存在「尺度不足 + 零镲片推进 + 左右手时差撕裂」**：Lo-Fi 军鼓后仰仅 `5.7–8.3 ms`（教学标准 `16–28 ms`）；全部 10 个子风格 `hatOffset = 0 ms` 且鼓 `jitter = 0`；Comp 第 1 拍在纯右手时后仰 `+13–15 ticks`，一旦混入左手就骤缩至 `+1.5 ticks`，拍点在相邻小节间来回跳变 ~18ms；Jazz 132 BPM 快板仍死锁 66.7% 重三连音摇摆不收窄。
5. **Comp / Bass / PAD 各自的典型短板**：PianoSong 前奏/A1/尾奏 36% 靠唯一一套 `PT-08DO/09DO` 死循环且大提琴 PAD 反比独奏钢琴响 `+0.7 dB`；PAD 在 Lo-Fi/R&B 有 **69%–77%** 音符落在 Comp 顶音之下形成中频挤占；Pop Comp 有 **30.3%** 直接撞死在军鼓正拍；Jazz Walking 存在 **12.5%** 重复音 + **35.3%** 大跳 + **66.4%** Ray Brown 鬼音毁半音解决；所有 `fill_in` 小节 Bass 100% 提前 3 拍抢跑。

---

## 一、专题深度尸检：为什么目前的 Lo-Fi 听感完全不 Chill？

结合 YouTube / Berklee Lo-Fi Hip-Hop 与 Chillhop 教学（J Dilla / Nujabes / Idealism / Kupla / Kiefer / Lofi Girl 制作范式），真正的 Chill Lo-Fi 依赖五大要素：**温暖厚实的 Rhodes/Felt 声床为主角 → 软瞬态低频浑圆的弱力度鼓组在后方轻轻点头 → 不可预测的“醉酒”微时差（Dilla Snare 晚 16–28ms + 镲片呼吸摆动）→ 暗圆贴地的亚低音/闷音贝斯 → 克制留白、绝不突兀的过门与长氛围铺底**。

逐项核对我们 2,000 首中 **386 首 Lo-Fi（185 首 `boombap` + 201 首 `lofi_halftime`）** 的真实输出，发现 **10 个同时起作用的“反 Chill 杀手”**：

### 杀手 1：混音电平彻底倒挂——鼓与贝斯比 Rhodes 电钢响 **+7.5 ~ +10.6 dB**
代码位置：[corpus100.ts:24-43](../src/engine/corpus100.ts#L24-L43)、[midiExport.ts:207-215,254-301](../src/engine/midiExport.ts#L207-L215)、[afeDrums.ts:121,127](../src/engine/afeDrums.ts#L121)

按 GM2 / SAM5504 凹面增益模型实测：
- **`boombap`**：`drumCc7 = 112`（全 10 个子风格**最高**，甚至高于 Pop 的 108 和 R&B 的 110！），Kick 均力度 `100.8`（峰值 `116`）+ NRPN `127` → **`-6.3 dB`**；Snare 均力度 `88.1` + NRPN `122` → **`-9.4 dB`**；Bass `CC7 = 108, CC11 = 120`, 均力度 `92.7` → **`-9.3 dB`**；而 **Rhodes Comp** `CC7 = 100, CC11 ≈ 120`, 均力度仅 `65.1` → **`-16.9 dB`**！
  - 结果：**Kick 比 Rhodes 响 `+10.6 dB`（超过 2 倍听感响度），Snare 和 Bass 均比 Rhodes 响 `+7.5 dB`**！
- **`lofi_halftime`**：同样 **Kick 比 Rhodes 响 `+10.5 dB`，Snare 与 Bass 均比 Rhodes 响 `+8.6 dB`**！
- **听感后果**：本应如深夜暖灯般包裹耳朵的 Rhodes 被压到背景里，耳朵里全是猛锤的 90s Battle-Rap 底鼓、硬脆军鼓和猛弹电贝斯——怎么可能 Chill！

### 杀手 2：62% 摇摆 + 零踏板 + 短 Release 把 Rhodes 反拍切碎成 **160–200ms 干切短音**
代码位置：[pianoCompPrimitives.ts:38-39](../src/engine/pianoCompPrimitives.ts#L38-L39)、[corpus100.ts:30-32](../src/engine/corpus100.ts#L30-L32)、[afe_comp/gemini_comp.c:18-27](../afe_comp/gemini_comp.c#L18-L27)、[afeComp.ts](../src/engine/afeComp.ts)

- **0.0% 延音踏板**：`boombap` 与 `lofi_halftime` 的 CC64 恒为 `24`（全干，0% 使用踏板），且 `boombap` 的 `pianoCc72Release = 54`（比中性默认 64 **更短**！）、`pianoCc91Reverb = 18`（极干小房间）。
- **摇摆压缩时值 bug（关键新发现！）**：在 `PT-00A`（占 `boombap` 和弦的 **26.9%**，高居第一）中，原谱 `2&`（`4500u = 1.50b`）写时值 `1260u (0.42b)`、收音在 `1.92b`。经过 62% 八分摇摆 + `+28mB` RH 后仰后，起音被推迟到 **`1.65b`**，而收音仍在 **`1.94b`**——**时值被硬生生挤扁为 `0.28b`（82 BPM 下仅 205ms）**！同理 `3&` 被挤扁到 **`0.23b`（168ms）**！
- **实测证据（`#21 boombap` 第 5–6 小节）**：
  - Bar 5 (`Bbm9`): `@0.03 (d=0.88b)` → 休止 0.74 拍 → `@1.65 (d=0.29b)` → **死寂 1.71 拍** → `@3.65` 提前进入；
  - Bar 6 (`Ebm9`): 仅 `@1.64 (d=0.30b)` 和 `@2.65 (d=0.24b)` 两个极短干切！
  - 结果：`boombap` Comp 占空比仅 **64.5%**，**19.6%** 的相邻和弦存在 `>= 1.0 拍` 真空断层。真机 SAM5504 的 Rhodes 音色失去尾韵，听起来像**干涩 Funk Clavinet 切音**，毫无胶片暖糊感。

### 杀手 3：最 Chill 的 Nujabes 滚奏 Rhodes（`PT-00B`）被打压到 **2.2%**，而「砍掉第 4 拍的过门谱」占了 **23.7%**
代码位置：[afe_comp/comp_plan.h:22-25](../afe_comp/comp_plan.h#L22-L25)

- `comp_plan.h` 显式规定 `COMP_PRIMARY` 必须满足 `!(spec_flags & GA_SPEC_CONTAINS_ROLL)`，直接把本库最温柔、最具 Nujabes/Chillhop 标志性的 52ms 电钢滚奏 `PT-00B` 踢出 A1/A2/A3 主段，仅允许它偶尔出现在 C 段的第 5–6 小节（全库占比仅 **2.2%**！）。
- 同时，因为每 4 小节就触发小过门并切到过门伴随谱，**`PT-00F1` 占了 23.7%、`PT-01F1` 占了 23.5%**——几乎每 4 个和弦就有 1 个被强行切空第 4 拍；而 `lofi_halftime` 全部 201 首的 Comp 经过音 `passingN = 0`（零旋律流动感！）。

### 杀手 4：流行/摇滚 6 连击 Tom 滚奏 + 军鼓 Flam 频繁炸毁 Chill 氛围
代码位置：[corpus100.ts:736-750, 1033-1104](../src/engine/corpus100.ts#L736-L750)

- **实测震碎三观**：
  - `boombap` **28.5%（386/1,355）** 的过门含 `tom_hi/tom_mid/tom_low`、**32.0%（433）** 含重音 Flam、**90 次**带全乐队硬停顿 `open_hat+kick`；
  - `lofi_halftime` 高达 **56.8%（837/1,473）** 的过门含 Tom（因为 `var=0` 自带 `tom_low`、`var=2` 带 `tom_hi flam -> ghost -> tom_low(v81) -> kick(v93)`）！
- **现场取证（`#6 boombap` bar 36 & `#21 boombap` bar 20）**：
  ```text
  #21 boombap bar 20 [drive f=2 var=2]:
    ghost_snare@2.62(v56) -> kick@2.81(v77) -> tom_hi@2.97(v49) + tom_hi@3.00(v73)
    -> tom_mid@3.31(v82) -> tom_low@3.62(v88) -> kick@3.81(v100)
  ```
  在 82 BPM 的 Lo-Fi 里突然冒出一段**力度 100 的体育馆摇滚 7 连击通鼓下滚 + 倚音**，一秒出戏！真正 Chill Lo-Fi 的换段过门（J Dilla / Nujabes / Idealism）是**抽空 1–2 拍（Beat Drop / Tape Stop 留白）+ 极轻边击/底鼓轻挑**，几乎从不用亮堂堂的三连通鼓加 Flam。

### 杀手 5：零 Dilla“醉酒微时差”——军鼓仅晚 **5.7ms**、镲片 **0.0ms**、鼓零微抖动
代码位置：[corpus100.ts:311-316, 341-346, 912](../src/engine/corpus100.ts#L311-L316)

- 84.7 BPM 下 `boombap` `snareBackbeatLaybackBeats = 0.008` = **`5.68 ms`**（刚好 1 个 5ms 走带步长，人耳完全听不出“懒惰拖拽”！J Dilla / 慵懒 Boom Bap 的教学标准是 **`16–28 ms`**）。
- `lofi_halftime` 摇摆率仅 **`54%`**（几乎平直），军鼓后仰仅 **`8.3 ms`**。
- **所有鼓击 `jitterBeats = 0`，所有镲片 `hatOffsetBeats = 0.0 ms`**。踩镲以数学精确的 62% 机械摆动，且因为 `hat_mask = 0x1555` 只有 8 分音符（`step % 4` 只有 0 和 2），力度基本在两个基准值（78 / 46 ±5）间机械交替，缺乏人手晃动与 2 小节呼吸。

### 杀手 6：鼓组与 Bass 音色太「现代摇滚/电子」而非「复古尘埃」
代码位置：[afeDrums.ts:6-21](../src/engine/afeDrums.ts#L6-L21)、[bassPadEngine.ts:33-46, 106](../src/engine/bassPadEngine.ts#L33-L46)

- **`boombap` 100%（185/185）使用 GM `PC 0 Standard Kit`**，在 SAM5504 上 `PC 0` 的 Ride（v1 B 组每拍都在敲 `v78..87`）和 Snare 偏硬朗现代摇滚，远不如 `PC 8 Room`（暗室闷鼓）或 `PC 40 Brush`（柔刷/闷边击）有复古胶片质感；
- **`lofi_halftime` 53%（106/201）使用 GM `PC 25 TR-808`**——尖锐电子 808 踩镲与电子军鼓配上 `v101` 底鼓、`v93` 军鼓，更偏现代 Trap/Chill-Trap 而非 Nujabes/Idealism 的复古 Lo-Fi；
- **`boombap` Bass 使用 `PC 33 Electric Finger Bass` + `CC74 = 74`**（与 Pop Rock 完全同一亮度，均力度 `92.7`！），指弹拨弦瞬态清晰刺耳；**`lofi_halftime` 使用 `PC 38 Synth Bass 1`**（GM128 里 PC 38 是带锯齿滤波咬合的 Funk 合成贝斯，比 `PC 39 Synth Bass 2` 更锋利）。

### 杀手 7：速度偏快 + 段落编排过于紧绷（无 `stripped` 主歌呼吸 + `drive` 开镲提速）
代码位置：[seedFunnel.ts:53-54](../src/engine/seedFunnel.ts#L53-L54)、[sectionArrangement.ts:151-171](../src/engine/sectionArrangement.ts#L151-L171)、[corpus100.ts:932, 981, 1006](../src/engine/corpus100.ts#L932)

- `boombap` 速度高达 **76–92 BPM（均值 84.7 BPM）**——88–92 BPM 属于 90s 东海岸硬核说唱速度，真正 Chill Lo-Fi 黄金区间在 **68–80 BPM**；
- `boombap` 的 `A1` 从第 5 小节直接满编 `groove (E=0.76)`、没有任何柔和过渡；`A3/B` 直接切 `drive (E=0.86)`，不仅给底鼓加力度（`+4` 冲到 `115`），还在 **25% 的 `drive` 小节（`451/1804`、`479/1916`）强插 `4&` 开镲（`open_hat`）**——开镲每两小节“呲”一声把气氛往 Disco/House 推！

### 杀手 8：暖氛围 PAD 在前半首歌完全缺席，且选入偏冷的玻璃/光环音色
代码位置：[padEngine.ts:261-268, 521-535](../src/engine/padEngine.ts#L261-L268)

- 40% 的 Lo-Fi 歌曲默认没有 PAD；即使抽中 PAD（60%），**Intro / A1 / A2 全部 0.0% 启用**（整整前 20 小节零氛围托底！），只到 C 段与 A3 才开；
- `lofi_halftime` 最常抽中的 PAD 居然是 **`PC 94 Halo Pad`（39/112，第一名！）**，`boombap` 也有 22 首 **`PC 92 Bowed Pad`** 与 12 首 **`PC 94 Halo Pad`**——这些偏亮、带玻璃高频泛音的新世纪合成垫，远不如低通的 `PC 89 Warm Pad`（`CC74 <= 46`）或闷柔 `PC 53 Voice Oohs` / `PC 16 Drawbar Organ` 温暖。

### 杀手 9：Lo-Fi Bass 奇偶失衡 + 偶小节 `b7` 向上暴跳 `+10st` + `fill_in` 抢跑
- 见 [BASS_MUSICAL_AUDIT.md](./BASS_MUSICAL_AUDIT.md)：`boombap` **79.1%** 奇小节纯根音；偶小节 `m7` 和弦的 `b7` 向上暴跳 **+10 半音**（如 `#6 bar 6 C#m9`: `C#2 -> B2 -> C#2`）；`fill_in` 100% 在鼓进场前 3 拍抢跑；原本设计的 `emitDeadGhost` 死音鬼拍全库 **0 次触发**。

### 杀手 10：和声色彩其实很对（88–89% 温暖 Maj7/m9），但被 17% 半小节切分 + 9% 换段连接器拉得偏忙
- Part 6 证实我们的 Lo-Fi 和声底子非常优秀：**87.7%–89.1%** 是温暖的 Maj7/m9/69/sus，仅 ~5% 属七和弦、`0.7%` 变音属和弦。但 `16.5%–17.0%` 的半小节快换和弦加上每 8 小节的 Step-3 离调推进（`9.0%–9.4%`）再叠加上面 9 个“干、硬、响、抢”的编曲问题，彻底掩盖了原本很高级的 Lo-Fi 和声！

---

## 二、全 5 大风格 × 10 子风格 · 七大维度全面审计

### 维度 1：分乐器配器与 SAM5504 GM2 混音平衡（Part 1）

| 子风格 | BPM 范围 (均) | Comp/Bass/Dr CC7 | Comp CC74/72/91/93 | **Kick−Comp** | **Snare−Comp** | **Bass−Comp** | Hat−Snare | **PAD−Comp** |
|---|---|---|---:|---:|---:|---:|---:|---:|
| `boombap` | 76–92 (84.7) | 100 / 108 / 112 | 60 / 54 / 18 / 32 | **+10.6 dB** | **+7.5 dB** | **+7.5 dB** | −6.6 dB | −3.3 dB |
| `lofi_halftime` | 66–80 (72.6) | 98 / 108 / 104 | 52 / 58 / 24 / 32 | **+10.5 dB** | **+8.6 dB** | **+8.6 dB** | −10.0 dB | −2.0 dB |
| `jazz` | 96–132 (114.3) | 104 / 108 / 102 | 78 / 56 / 22 / 0 | +2.3 dB | −5.0 dB | **+5.6 dB** | +2.7 dB | OFF |
| `jazz_bossa` | 88–120 (103.7) | 104 / 108 / 100 | 76 / 56 / 20 / 0 | **+7.0 dB** | −5.0 dB | **+6.4 dB** | +1.1 dB | OFF |
| `rnb` | 78–96 (87.3) | 102 / 108 / 110 | 66 / 56 / 16 / 28 | **+10.2 dB** | +4.3 dB | **+7.2 dB** | −4.8 dB | −3.4 dB |
| `rnb_halftime` | 60–74 (67.2) | 102 / 108 / 106 | 64 / 60 / 26 / 28 | **+10.7 dB** | +5.5 dB | **+8.0 dB** | −6.7 dB | −1.6 dB |
| `pop` | 88–120 (103.6) | 104 / 108 / 108 | 86 / 58 / 22 / 0 | **+9.7 dB** | +6.6 dB | +6.9 dB | −6.8 dB | −2.1 dB |
| `pop_16th_ballad` | 70–86 (78.0) | 106 / 108 / 108 | 88 / 62 / 26 / 0 | **+8.1 dB** | +6.4 dB | +5.1 dB | −9.7 dB | −3.1 dB |
| `pianosong` | 66–90 (77.8) | 110 / 108 / 94 | 80 / 64 / 34 / 0 | +6.9 dB | −22.3 dB *(极轻)* | +5.8 dB | +17.6 dB | **+0.7 dB** |
| `pianosong_cinematic` | 60–82 (71.8) | 110 / 108 / 102 | 82 / 68 / 40 / 0 | **+8.0 dB** | +5.9 dB | +5.4 dB | −9.6 dB | −2.3 dB |

**配器与混音不合理之处：**
1. **全局 Comp 音量偏小 / Bass 与 Kick 过猛**：
   - Comp 全风格均力度仅 `60.4–67.6`，但 Kick 均力度 `97–103`（唯独 Jazz 4-Feel `74.3` 做了轻踩！）、Bass 均力度 `88–93` 且 `CC7 = 108` 全风格一刀切不区分风格（[midiExport.ts:208](../src/engine/midiExport.ts#L208)）。
   - **Jazz 2-Feel Brush (`jazz_bossa`) 的底鼓过重**：Bill Evans 钢刷三重奏底鼓均力度竟达 **`97.3`（Kick−Comp = `+7.0 dB`）**，比 4-Feel Jazz (`74.3`, `+2.3 dB`) 猛了近 5 dB！原声钢刷三重奏应当是 Feathering（轻羽毛踩底鼓 `vel 55–68`），而不是摇滚踢鼓。
   - **PianoSong Cantabile 大提琴反客为主**：`PC 42 Cello` `CC7 = 100`, 均力度 `82.2`，比独奏钢琴高 **`+0.7 dB`**；同时 `pianosong_cinematic` 的鼓组全部用 `PC 0 Standard Kit`（`232/232`）且 Kick 均力度 **`102.6`**（`+8.0 dB`），更像流行摇滚大鼓而非电影室内乐/交响打击乐。
2. **部分 GM 音色选配违背现代审美**：
   - **`rnb_halftime` 使用 `PC 5 Electric Piano 2 (DX7 FM 铃铛电钢)`**（[corpus100.ts](../src/engine/corpus100.ts)）：80s Whitney Houston 情歌味重、高频金属瞬态脆，而本子风格对标的是 **H.E.R. / Daniel Caesar 现代 Neo-Soul Slow-Jam**（经典音色是温暖厚润的 `PC 4 Rhodes` + 柔和合唱，最多保留 `PC 5` 做 B 变体或更暗 `CC74 <= 54`）。
   - **`pop` v1（`kit.id = 13`）约一半概率用 `PC 24 Electro` + `reverse_cymbal`**，但当配到原声流行民谣模板（如 `canon` / `pop_minor_iv_sigh_8`）时，电子合成鼓会与原声大钢琴 `PC 0` 割裂。
   - **`pianosong` Cantabile 的 Bass 通道策略冲突**：前次审计已证实 [seedFunnel.ts:290](../src/engine/seedFunnel.ts#L290) 硬开 `bassMode: 'on'` 绕过了 `off_auto`。

---

### 维度 2：律动与 Groove（微时差 · 摇摆曲线 · Pocket 层级）（Part 2）

| 子风格 | 网格与摇摆 | 均 BPM | RH 后仰 | 军鼓设计/实测后仰 | 镲片偏移 | Bass 偏移 | Comp 第1拍 (纯RH / 混LH) | Berklee / 教学参考 |
|---|---|---:|---:|---:|---:|---:|---:|---|
| `boombap` | 8分 62.0% | 84.7 | 19.8ms | **5.7ms** / 5.7ms | **0.0ms** | +2.8ms | +14.8t / — | 军鼓应 **16–28ms**，镲片微晃/稍拖，Kick 略稳 |
| `lofi_halftime` | 8分 54.0% | 72.6 | 18.2ms | **8.3ms** / 8.3ms | **0.0ms** | +3.3ms | **+13.0t / +2.0t** | 摇摆偏直；军鼓应 **18–30ms**；RH/混合拍差 11t |
| `jazz` | 8分 66.7% | 114.3 | 7.9ms | 2.6ms / — | **0.0ms** | **0.0ms** | — | 快板（>118 BPM）应从 66% 渐收至 ~58–60%；Ride/Bass 微前推 |
| `jazz_bossa` | 8分 62.0% | 103.7 | 10.4ms | 0.0ms / 0.0ms | 0.0ms | 0.0ms | +10.3t / — | 实际是 **Jazz 2-Feel Brush**，非直拍 Bossa（命名与文案误导） |
| `rnb` | 16分 58.0% | 87.3 | 15.1ms | 9.6ms / 9.7ms | **0.0ms** | +4.1ms | +12.0t / — | Questlove 口袋军鼓宜 **12–22ms**，16分摇摆 58% 合理 |
| `rnb_halftime` | 16分 56.0% | 67.2 | 26.8ms | 10.7ms / 10.8ms | **0.0ms** | +5.4ms | +15.6t / — | RH 后仰 26.8ms 很带感，但军鼓 10.8ms 相对略紧 |
| `pop` | 8分 50.0% | 103.6 | 4.6ms | 0.0ms / 0.0ms | 0.0ms | 0.0ms | +5.0t / — | 直拍干净合理 |
| `pop_16th_ballad` | 16分 50.0% | 78.0 | 9.2ms | 0.0ms / 0.0ms | 0.0ms | 0.0ms | **+7.2t / +1.2t** | RH/混合拍差 6t |
| `pianosong` | 8分 50.0% | 77.8 | 12.3ms | 3.1ms / 3.1ms | 0.0ms | 0.0ms | **+10.3t / +2.3t** | RH/混合拍差 8t |
| `pianosong_cinematic` | 16分 50.0% | 71.8 | 20.1ms | 6.7ms / 6.7ms | 0.0ms | 0.0ms | **+13.5t / +1.6t** | RH/混合拍差 12t (~21ms!) |

**Groove 层面 5 个根本性问题：**
1. **Pocket 层级倒置且军鼓后仰严重不足**：
   - 在 Berklee / Questlove / Dilla 口袋理论中，**Boom Bap / R&B 的“懒感”第一驱动力是 Snare Backbeat Layback（15–28ms）**，其次才是电钢右手的懒散拖拍（15–25ms）。当前 AFE 契约把 `snareLayback` 压到 **`5.7–10.7ms`**（5ms 走带下仅 1–2 个步长），而 `rhLayback` 却高达 **`19.8–26.8ms`**——形成「**鼓手很赶、电钢手很慢**」的奇怪错位，听起来不像一个乐队在同一个口袋里呼吸！
2. **鼓组全员 `jitter = 0` + `hatOffset = 0.0ms`（机械鼓机感）**：
   - [corpus100.ts:912](../src/engine/corpus100.ts#L912) 将全部 AFE 鼓击微抖动强制写死为 `0`（仅消耗随机数不施加偏移），且 `hatOffsetBeats` 全部为 `0`。在 Lo-Fi / Jazz / R&B 里，踩镲与叮叮镲哪怕只做确定性的微呼吸（例如 8 分反拍镲比底鼓晚 4–8ms、Jazz Ride 反拍随强弱微推拉，且尊重 5ms 走带分辨率），就能立刻消除“MIDI 量化鼓机味”。
3. **Comp 第 1 拍「纯 RH vs 混合 LH+RH」时差撕裂（最大跳变 12 ticks / 21ms）**：
   - [afeComp.ts](../src/engine/afeComp.ts) 按 `useRhPocket = Boolean(n.groupId && !lh)` 决定是否施加 `rhLayback`。于是凡是带左手的和弦（如 `tacet` 段、`PT-01C` / `PT-08B` / `PT-09C` 宽十度起拍），第 1 拍落在 **`+1..2 ticks`**；一旦切到纯右手和弦（独立 Bass 开启时），第 1 拍立刻跳后到 **`+13..15 ticks`**！同一首歌里钢琴的拍点在“贴拍”和“晚 20ms”之间来回瞬移。
4. **Jazz 高 BPM 不收窄摇摆比（[harmonyEngine.ts](../src/engine/harmonyEngine.ts)）**：
   - `resolveBpmAlignedSwingRatio` 仅在 `grid === 'sixteenth'` 时压缩高速摇摆，对 `grid === 'eighth'` 的 Jazz 完全不生效！导致 Jazz 在 124–132 BPM 时仍维持硬生生的 `66.7%` 2:1 三连音，听感发笨、缺乏现代爵士的流动感。
5. **`jazz_bossa` 名实彻底分裂**：
   - 底层 AFE GK-03 鼓组是 **62% 摇摆的 Bill Evans / Ahmad Jamal 2-Feel Brush Trio**，并非直拍 Bossa Nova；但 ID、Bass 标签（`"Bossa 0/6/8/14 根五心跳"`）和部分文案仍沿用 `jazz_bossa`，容易误导调参和用户预期。

---

### 维度 3：对拍与跨声部对齐（Multi-Track Alignment）

1. **Comp 提前进入 vs Bass 守正拍的「半拍低频真空」**：
   - R&B（1,664 次）和 Pop（1,596 次）中 **100%** 的 Comp 提前进入产生均值 **`0.55 拍` 的 Bass 真空**（旧 Bass 在 `3.5` 切断，新 Bass 等到 `4.0` 才进），让 Pop/R&B 的 `4&` 切分抢拍显得脚下悬空。
2. **Pop Comp **30.3%** 直接撞击军鼓正拍（Part 4）**：
   - `PT-06A/B/C`、`AFE-06D` 均在第 2、4 拍（`3000u / 9000u`）放置钢琴柱式和弦，与 `vel 88–95` 的 Pop 军鼓正面相撞。虽在钢琴降了部分力度（`57–60`），但仍明显高于零碰撞的 `rnb (0%)` / `pop_16th_ballad (0%)`；反观 `boombap/lofi/rnb` 严格避开军鼓正拍（`0.0%`），却因为切得太短而失掉连贯性。
3. **`fill_in` 小节鼓与 Bass 对拍断裂**：
   - 全 10 风格 **2,648 / 2,648（100%）** 的 `fill_in` 小节中，鼓前 3 拍静默、第 4 拍才滚奏进入，而 Bass 从第 `0.00` 拍就先入为主，把“静默 → 滚奏 → 全乐队一齐落下”的戏剧爆发力提前泄气。
4. **`pop_16th_ballad`（46.1%）与 `pianosong_cinematic`（50.0%）的底鼓与 Bass 脱节**：
   - AFE 鼓组已写明清晰的底鼓切分（如 `pop_16th_ballad` 的 `0, 1.5, 2.0` / `0, 2.0, 2.5`），但这两者的 Bass 仍用写死的固定模板，超过一半底鼓没有 Bass 共同咬合。
5. **摇摆时钟的起音/收音不对称挤压**：
   - 如 Lo-Fi 尸检所示，上拍起音（如 `1.50`）按 62% 摇摆延后 `+0.12b`，但紧随其后的收音（如 `1.92`）几乎不延后，造成所有摇摆风格的反拍和弦时值被隐性砍掉 30–45%（不仅影响 Lo-Fi，同样影响 Jazz `dutyCycle = 37.6%` 与 `jazz_bossa = 52.4%`！）。

---

### 维度 4：Drum & Drum Fill（鼓组织体与过门）（Part 3）

| 子风格 | 鼓组 PC 分布 | 均力度 Kick/Snr/Hat | **Crash 总数** | 过门数 | var 0/1/2 | **含 Tom 过门** | **含 Flam** | 爵士16分过门 | `stripped` 含 Kick | `drive` 插开镲 |
|---|---|---|---:|---:|---|---:|---:|---:|---:|---:|
| `boombap` | PC0:185 | 100.8 / 88.1 / 68.9 | **0** | 1,355 | 700/269/386 | **28.5%** | **32.0%** | 0 | **0/1,177** | **451/1,804** |
| `lofi_halftime` | PC0:95, PC25:106 | 101.0 / 93.4 / 60.6 | **0** | 1,473 | 829/275/369 | **56.8%** | **25.1%** | 0 | **0/1,347** | **479/1,916** |
| `jazz` | PC32:104, PC40:103 | 74.3 / 54.4 / 68.6 | **0** | 1,614 | 679/441/494 | **52.4%** | **52.0%** | **494** | **0/1,753** | 0 |
| `jazz_bossa` | PC40:176 | **97.3** / 57.5 / 63.3 | **0** | 1,382 | 584/375/423 | **30.6%** | **40.2%** | **423** | **0/1,414** | 0 |
| `rnb` | PC0:93, PC8:116 | 100.7 / 75.0 / 65.6 | **0** | 1,344 | 684/343/317 | 57.4% | 23.6% | 0 | **0/2,686** | 332/2,376 |
| `rnb_halftime` | PC0:104, PC40:93 | 101.2 / 77.1 / 61.5 | **0** | 1,259 | 637/307/315 | 25.0% | 25.0% | 0 | **0/2,535** | 258/2,232 |
| `pop` | PC8:88, PC16:67, PC24:51 | 100.5 / 88.4 / 67.6 | **0** | 1,283 | 594/335/354 | 73.9% | 36.9% | 0 | **0/2,386** | 358/2,400 |
| `pop_16th_ballad` | PC8:103, PC16:100 | 99.7 / 94.8 / 61.3 | **0** | 1,238 | 579/320/339 | 74.2% | 36.5% | 0 | **0/2,387** | 406/2,232 |
| `pianosong` | PC0:94, PC40:90 | 101.7 / 65.4 / 62.6 | **0** | 841 | 841/0/0 | 0% | 0% | 0 | **0/1,843** | 0 |
| `pianosong_cinematic` | PC0:232 | **102.6** / **92.2** / 61.9 | **0** | 1,021 | 1021/0/0 | 0% | 0% | 0 | **0/2,349** | 0 |

**鼓组与过门 5 大核心问题：**
1. **`fillVar === 2` 通用过门严重串味（[corpus100.ts:1047-1078](../src/engine/corpus100.ts#L1047-L1078)）**：
   - 把 Pop/Rock 风格的 6 击 Tom 下滚（`ghost -> kick -> tom_hi flam -> tom_mid -> tom_low -> kick`）硬套给了 **Lo-Fi Boom Bap** 和 **R&B**；
   - 把直拍 16 分音符四连击（`snare(12) flam -> tom_hi(13) -> tom_low(14) -> kick(15)`）硬套给了 **Jazz 4-Feel**（494 次）和 **Bill Evans Brush Trio**（423 次）！更糟的是，直拍 16 分 `step 12,13,14,15` 经过 62%–66.7% 8 分摇摆后变成极其怪异的 `3.000 -> 3.310 (+0.31) -> 3.620 (+0.31) -> 3.810 (+0.19)` 瘸腿节奏（标准爵士过门应使用**三连音 3-tuplet** 或 **摇摆 8 分对话**，且钢刷三重奏绝不应突然挥鼓槌敲重音 Tom + Flam！）。
2. **全引擎 2,000 首零 Crash（`crashes = 0`）**：
   - 清理 Studio 鼓库后，AFE 20 套鼓谱中没有任何进段镲片定义。结果 Pop/Pop Ballad/Cinematic 在 6 连击 Tom 大过门冲向副歌 B1/B2 顶点时，第 1 拍只有普通的 `closed_hat` 或 `ride`，缺少收束与起势的声场爆发感（注：Lo-Fi 恰恰不需要大 Crash，但 Pop / Ballad / Cinematic 高潮进段极需要柔和的 Crash / Crash2 落点！）。
3. **全风格 `stripped` 段落 100% 零底鼓（`0 / 18,862`）**：
   - [corpus100.ts:948](../src/engine/corpus100.ts#L948) 仅保留 `LIGHT_PIECES`，把 `kick` 完全滤除。对 Pop 主歌 A1、R&B 主歌 A1、Jazz 2-Feel 主歌而言，长达 8 小节只有镲片+边击、完全没有哪怕每小节第 1 拍一声轻底鼓（feathered kick），听感像鼓组缺了一轨。
4. **`bandStops` 与 `open_hat` 过门不看风格**：
   - `boombap` / `lofi_halftime` 居然有 189 次全乐队硬切停顿 + `open_hat(14)+kick(15)`（`fillVar === 1`），偏向 Pop/Funk 停拍而非 Lo-Fi 呼吸；`drive` 模式下 Lo-Fi 也在 25% 小节插入 `4&` 开镲，破坏沉静感。
5. **PianoSong Cinematic 鼓组定位偏离**：
   - 232/232 全用 `PC 0 Standard Kit`（与摇滚/流行相同），底鼓 `102.6`、军鼓 `92.2`、且 `fill = 1/2` 全部空白（因 `FILL_PIANO_NEGATIVE_SPACE`），导致影视高潮段听起来像「慢速流行标准鼓 + 零过门」，缺乏柔和的室内乐/定音鼓/柔和镲片滚奏层次。

---

### 维度 5：Comp 钢琴 / 电钢织体（Part 4 & 4b）

| 子风格 | 力度 min/avg/max | PT / AFE 力度 | 踏板覆盖% | 占空比 | 跨和弦 ≥1拍空隙 | 均声部 / 跨度 | RH 顶音均 | 滚奏占比 | 撞军鼓正拍% | 经过音总数 |
|---|---|---|---:|---:|---:|---|---:|---:|---:|---:|
| `boombap` | 36 / 65.1 / 88 | 66.7 / 59.6 | **0.0%** | **64.5%** | **19.6%** | 2.89 / 9.7st | 64.0 | 44.6% | 0.0% | 220 |
| `lofi_halftime` | 41 / 61.9 / 80 | 61.9 / 60.1 | **0.0%** | 71.8% | 7.9% | 2.55 / 8.7st | 65.6 *(块)* / 58.7 *(单)* | 39.7% | 0.0% | **0** |
| `jazz` | 46 / 67.5 / 92 | 67.7 / 66.0 | **0.0%** | **37.6%** | **43.2%** | 2.91 / 9.4st | 65.5 | **6.7%** | 3.6% | **3** |
| `jazz_bossa` | 42 / 66.2 / 86 | 66.4 / 66.0 | **0.0%** | **52.4%** | **24.5%** | 3.02 / 10.4st | 65.4 | 27.3% | 0.4% | 189 |
| `rnb` | 28 / 64.2 / 88 | 64.1 / 65.3 | **0.0%** | 78.4% | 5.3% | 2.22 / 7.0st | 63.6 | **14.2%** | 0.0% | 1,946 |
| `rnb_halftime` | 35 / 60.4 / 92 | 60.4 / 62.3 | 37.1% | 75.9% | 1.9% | 2.62 / 9.1st | 64.3 | 37.1% | 0.0% | 1,027 |
| `pop` | 34 / 63.6 / 91 | 63.4 / 65.6 | 91.0% | 94.1% | 0.1% | 2.43 / 8.8st | 64.6 | 13.7% | **30.3%** | 2,508 |
| `pop_16th_ballad` | 22 / 67.6 / 93 | 67.1 / 70.2 | 88.6% | 94.2% | 0.1% | 2.11 / 6.7st | 60.0 | 27.8% | 0.0% | 1,131 |
| `pianosong` | 32 / 62.1 / 89 | 62.2 / 65.1 | 94.0% | 95.0% | 1.0% | 2.17 / 6.6st | 55.1 | 64.2% | 4.6% | 1,881 |
| `pianosong_cinematic` | 34 / 63.3 / 93 | 63.3 / 63.4 | 80.2% | 92.3% | 0.1% | 2.28 / 7.9st | 62.2 | 79.7% | 0.0% | 553 |

**Comp 织体核心发现（含优点与缺陷）：**
- **优点**：和声排列质量很高——均声部 `2.1–3.0` 干净不臃肿，跨度 `6.6–10.4 st` 符合真实人手跨度，`PT` 与 `AFE` 谱的力度归一化基本一致（`60–70` 之间，无异常尖峰）。
- **核心缺陷**：
  1. **CC64 踏板过度“一刀切”**：[pianoCompPrimitives.ts:38-39](../src/engine/pianoCompPrimitives.ts#L38-L39) 将 `boombap`、`lofi_halftime`、`rnb`、`jazz`、`jazz_bossa` 全部强制 **0% 踏板**！根据 Berklee 与 Neo-Soul Rhodes 教学，**Lo-Fi / R&B Rhodes 和 Bill Evans 2-Feel 抒情爵士高度依赖柔和的半踏板（CC64 = 64）与更长的释放（CC72 = 64–70）来创造胶片/丝绒包裹感**（换和弦干净抬起即可，绝不是完全不用踏板！）。
  2. **选谱分布严重偏科**：
     - `boombap`：`PT-00B`（最暖滚奏）仅 **2.2%**，`PT-00C` 仅 **1.7%**，`LF-03` 仅 **1.6%**，而 `PT-00A` + `PT-00F1` 吃掉 **50.6%**；
     - `lofi_halftime`：`PT-01C` 一家独大 **43.1%**（其中大量单音 LH 铺垫被 Bass 剥离后留下空白），而最有氛围感的 `PT-01A`（FKJ Felt Block）仅 **6.1%**、`AFE-01D`（整小节长垫）仅 **5.9%**；
     - `pianosong` & `pianosong_cinematic`：超过 **1/3 的全曲和弦（35.8% / 36.0%）** 全部落在单一的 `PT-08DO` / `PT-09DO` 独奏伴随谱上，导致几乎每首 PianoSong 的 Intro、A1 与 Outro 听起来织体雷同！
  3. **`lofi_halftime`（0 次）与 `jazz`（3 次）几乎零经过音**：源于 [comp_phrase.h:161](../afe_comp/comp_phrase.h#L161) 对 `sparse_style`（`groove < 4`）施加严苛的 `on - g.off <= 120` 门限，而这些风格的最后一个和弦往往提前收音留白，导致经过音几乎全被拦死。
  4. **Jazz 4-Feel Comp 过干、过硬**：`dutyCycle = 37.6%`、`gapsGe1b = 43.2%`、`rolledPct = 6.7%`，听起来偏机械短戳，缺乏 Bill Evans / Wynton Kelly 式的长短结合与偶尔的宽和弦拖延。
  5. **R&B 常规档滚奏偏少（14.2%）且 0% 踏板**：Neo-Soul Rhodes 标志性的丝绒滚奏（`RB-01` / 柔滚块）在 `rnb` 出现率偏低，干爽有余、丝滑不足。

---

### 维度 6：BASS（结合全景视角的再聚焦）

完整 8 维数据见专项报告 [BASS_MUSICAL_AUDIT.md](./BASS_MUSICAL_AUDIT.md)，放入全乐队视角后额外凸显 3 个跨轨联动问题：
1. **混音电平全风格超标 `+5.1 ~ +8.6 dB`**（`CC7=108, CC11=120, vel≈91` 统一写死，未按 Lo-Fi / Jazz / PianoSong 降压与暗化 `CC74`）；
2. **与鼓组/过门/段落的 4 处断裂**：`fill_in` 第 1 拍抢跑 3 拍（100%）、`pop_16th_ballad` 忽视 AFE 底鼓（仅 46.1% 咬合）、Pop 非停顿大过门第 4 拍仍打 1.85 音撞鼓花、`jazz_bossa` Complex 档退化成与 Simple 一模一样的机械 `1-5-1-5`（密度比 0.98）；
3. **旋律与和声细节缺陷**：Jazz 4-Feel Walking `12.5%` 同音卡顿 + `35.3%` ≥8st 大跳 + `66.4%` Ray Brown 鬼音切断半音解决；`pop_16th_ballad` 40.6% 导音复击五音；全库 98 次导音在斜杠和弦上直接提前撞死下根音；Boom Bap/R&B 偶小节 `b7` 向上暴跳 `+10st`；非 Jazz `fifth` 上探 `48..50 (C3..D3)` 导致 100 次低音 M2 擦音。

---

### 维度 7：PAD 声床编排与音区空间（Part 5 & 5b）

| 子风格 | 启用率 | 活跃小节占比 | 均力度 | 均 CC7/74 | **低于 Comp 顶音比例** | 音色分布 | 运动模式 |
|---|---:|---:|---:|---:|---:|---|---|
| `boombap` | 60.5% | **46.7%** *(Intro/A1/A2=0%)* | 72.5 | 85.6 / 58 | **69.0%** | PC89:54, PC53:24, **PC92:22**, **PC94:12** | bloom 76% / pedal 24% |
| `lofi_halftime` | 55.7% | **45.8%** *(Intro/A1/A2=0%)* | 72.6 | 85.9 / 58 | **76.9%** | **PC94:39**, PC53:36, PC89:29, PC92:8 | bloom 75% / pedal 25% |
| `rnb` | 78.5% | 60.9% *(A1/A2=0%)* | 72.9 | 85.5 / 63 | **73.9%** | PC53:48, PC89:38, PC16:35, PC91:24, PC51:19 | bloom 64% / block 36% |
| `rnb_halftime` | 73.1% | 60.9% *(A1/A2=0%)* | 74.2 | 87.5 / 64 | **74.1%** | PC53:43, PC89:34, PC91:34, **PC94:33** | bloom 62% / block 37% |
| `pop` | 85.9% | 67.4% | 75.9 | 89.1 / 65 | 64.8% | PC48:55, PC89:45, PC50:26, PC90:23 | bloom 52% / block 44% |
| `pop_16th_ballad` | 87.7% | 68.0% | 76.4 | 90.6 / 66 | 59.8% | PC49:50, PC48:43, PC52:39, PC88:31 | bloom 54% / block 42% |
| `pianosong` | 89.1% | 68.8% | **82.2** | **100 / 74** | 94.9% *(正常:低音大提琴)* | PC42:164 (Cello) | line 100% |
| `pianosong_cinematic` | 86.2% | 65.8% | 76.9 | 92.0 / 67 | 60.8% | PC49:63, PC95:47, PC52:45, PC94:25 | bloom 61% / block 30% |

**PAD 4 个不合理之处：**
1. **中频音区重叠而非高空光环（Berklee 纵向频谱原则）**：Ensemble PAD 的 `ceilingMidi` 被锁在 `69..71 (A4..B4)`，导致 **60%–77%** 的 PAD 音符落在 Comp 顶音之下（挤在 `G3–G4` 与 Rhodes/钢琴主声部打架），而不是浮在 Comp 上方半度避让后提供清透的高位空气层（或严格贴底做极柔和的长音垫）。
2. **Lo-Fi 与 R&B 前半曲“真空”**：Lo-Fi 的 Intro/A1/A2（前 20 小节）和 R&B 的 A1/A2 全程 0% PAD。在 Lo-Fi 中，极低音量（`-6 ~ -8 dB`）的暗磁带暖垫其实很适合在 A2 甚至 A1 后半段就轻轻浮入，把干涩的电钢黏合起来。
3. **Lo-Fi / R&B 选入偏冷的玻璃/新世纪音色**：`PC 94 Halo Pad`（成为 `lofi_halftime` 出现率最高 PAD！）和 `PC 92 Bowed Pad` 在 SAM5504 上高频冰冷，建议 Lo-Fi 收敛为 `PC 89 Warm Pad`（主）、`PC 53 Voice Oohs`（暗化 `CC74 <= 48`）、`PC 16 Drawbar Organ`（极轻复古风琴长垫）。
4. **PianoSong Cantabile 大提琴电平过高**：`PAD − Comp = +0.7 dB`（大提琴盖过独奏钢琴！），在室内乐二重奏里大提琴作为对位伴奏应位于 Comp 下方 `-2.5 ~ -4 dB`（降低 `cc7` 从 `100` 至 ~`86–90` 或降 `baseVelocity`）。

---

## 三、全链路优先级改造蓝图（纯 SAM5504 MIDI 落地，供评审决策）

> 以下全部为**只读建议方案**，不依赖任何 WebAudio 私有 DSP，全部可 1:1 写入 TS + GNU C17 并在 ESP32-S3 + SAM5504 真机发声。建议按 **4 个清晰阶段** 分批落地、每批跑满 2,000 首回归 + 盲听对比：

### 第一阶段（最高收益 · 听感立刻脱胎换骨）：「Lo-Fi 真正变 Chill」+「全局混音校准」
1. **重构 SAM5504 GM2 混音电平与 CC 配置文件（[corpus100.ts](../src/engine/corpus100.ts)、[midiExport.ts](../src/engine/midiExport.ts)）**：
   - 打破“鼓和 Bass 比 Comp 高 8–11 dB”的倒挂：
     - **Lo-Fi (`boombap` / `lofi_halftime`)**：抬升 Rhodes（`CC7 = 108..110`, 延长 `CC72 = 66..70` 暖尾韵, `CC91 = 28..34`, 保持暖暗 `CC74 = 54..60`）；大幅收敛鼓组（`CC7 = 94..98`, Kick 基准力度从 `106` 降至 `78–84`, Snare/Rim 从 `98–104` 降至 `72–80`, `CC74 = 42..48` 暗化高频, 换用 `PC 8 Room` / `PC 40 Brush` 替代硬摇滚 `PC 0` 与电子 `PC 25`）；Bass 改用柔和暗化设定（`CC7 = 96..100`, `CC74 = 44..52`, 均力度 `74–82`, `lofi_halftime` 考虑 `PC 39 Synth Bass 2` 或低通 `PC 33/35`）；
     - **Jazz 2-Feel (`jazz_bossa`)**：底鼓 Feathering 降至 `vel 62–72`（与 4-Feel 对齐）；
     - **PianoSong Cantabile**：大提琴 `PC 42` 降为 `-3 dB`（`CC7 ≈ 88`, `baseVel ≈ 72`），不再压过独奏钢琴；`rnb_halftime` 评估改回 `PC 4 Rhodes`。
2. **根治 Lo-Fi 反拍时值挤压 + 解锁半踏板与 Nujabes 滚奏**：
   - 修复摇摆/后仰对短音符门控的挤压（保底最小自然发声时长，或按延后量顺延 release 至不越过下一个节拍界限）；
   - 给 `boombap` / `lofi_halftime`（及 `rnb`、`jazz_bossa` 2-Feel）引入**干净的换和弦半踏板（`CC64 = 64`）**，只在 `COMP_GRACE` / 刻意切分休止槽关闭；
   - 解禁 `PT-00B`（Nujabes 滚奏）进入 `boombap` 主段权重池，并将 `boombap` 速度下移至 **`70–82 BPM`**（告别 92 BPM 硬核说唱速度）；
   - Lo-Fi PAD 池移除冷玻璃音色 `PC 92/94`，并允许极轻暖垫（`-6 dB`）在 A2 提前柔入。

### 第二阶段（核心节奏骨架）：「Drum Fill 去串味」+「Groove 口袋重构」
1. **按风格重写 `fillVar 1/2` 过门表（彻底终结 Tom 串味与畸形 16 分）**：
   - **Lo-Fi**：过门只做 **Beat Drop 留白 / 轻边击鬼音 / 低力度底鼓反拍轻挑 / 磁带停顿感**，**0% Pop Tom 连奏、0% 重音 Flam、0% 吵闹开镲**；
   - **Jazz / Jazz 2-Feel Brush**：废弃直拍 16 分 `var=2`（`step 12,13,14,15`），改用**摇摆 8 分 / 三连音军鼓+叮叮镲对话过门**；`PC 40 Brush` 绝不敲硬 Tom + 重 Flam；
   - **Pop / Ballad / Cinematic**：在 B1/B2/高潮 `entry` 处恢复**风格匹配的柔和 Crash / Crash2 进段落点**；
   - **`stripped` 柔和主歌**：为 Pop / R&B / Jazz `stripped` 恢复极轻的拍 1（或 1/3）羽毛底鼓（`vel 54–66`），不再整 8 小节缺底鼓。
2. **校准 Groove 微时差与 Pocket 层级**：
   - 将 Lo-Fi 军鼓后仰提升至真实可辨的 **`16–22 ms`**（在 5ms 走带上稳定体现 3–4 步延迟！），R&B 军鼓后仰 **`14–18 ms`**；
   - 为 Lo-Fi / R&B / Jazz 增加风格化、5ms 步长可感知的**确定性踩镲/叮叮镲呼吸偏移与强弱动态曲线**；
   - 统一 Comp 第 1 拍的纯 RH 与混合 LH+RH 口袋基准，消除 18–21ms 的拍点瞬移；
   - 为 Jazz 增加**高 BPM（>116 BPM）八分摇摆自然收窄**（66.7% → ~59%）。

### 第三阶段（低音专项重构）：实施 [BASS_MUSICAL_AUDIT.md](./BASS_MUSICAL_AUDIT.md) P0 + P1
- **P0.1** 修复 Jazz 4-Feel Walking 重复音（12.5% → 0%）、≥8st 大跳（35.3% → <5%）与 Ray Brown 鬼音时序/音高（不毁半音解决）；
- **P0.2** 修复 `fill_in` 第 1 拍 Bass 抢跑（100% → 0%）；
- **P0.3** 修复 `resolveSafeBassApproach` 回退（消除 98 次撞死下根音 + 40.6% `pop_16th_ballad` 复击五音）；
- **P1.1** 编写 `jazz_bossa` 真正的 Complex 2-Feel 织体（拉开 Simple/Complex 对比）；
- **P1.2** 解放 Pop 缝纫机连击 + 大过门让位 + `pop_16th_ballad` 对齐 AFE 底鼓；
- **P1.3** 修复 Boom Bap / R&B `b7` 向上 `+10st` 暴跳 + 奇小节适当低音微答 + 收紧非 Jazz 音区至 `<= 47 (B2)`。

### 第四阶段（精致度打磨）：Comp 与 PAD 细节精修
- PianoSong `PT-08DO` / `PT-09DO` 扩展至 2–3 套独奏伴随织体，并同步解决 Cantabile Seed Funnel `bassMode:'auto'` 策略一致性；
- 放松 `comp_phrase.h` 对 `lofi_halftime` / `jazz` 的经过音门限，恢复柔美内声部连接；
- 优化 Pop Comp 避让军鼓重拍的织体呼吸；
- 调校 Ensemble PAD 音区（在安全上限内尽量高置/轻柔，减少中频与 Comp 重叠）。

---

*以上所有诊断均基于当前代码与 2,000 首真实生成结果的定量取证，未改动一行引擎代码。请确认你最想优先启动哪几个阶段（例如先拿下「第一阶段 Lo-Fi 变 Chill + 全局混音」与「第二阶段 Drum Fill + Groove」，还是按模块逐项打磨），我们将严格按 TS + GNU C17 1:1 同步推进并在每步提供可量化前后对照。*
