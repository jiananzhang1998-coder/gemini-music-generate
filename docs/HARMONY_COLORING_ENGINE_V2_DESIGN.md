# 和声着色与段落连接引擎 V2.3 定稿方案（三轴正交架构）

> 本文保留当时的模块名称和统计口径。现行命名见 [V3 的模块和作用域](./HARMONY_V3_OVERLAY.md#模块和作用域)。

> **版本**：**V2.3**（三轴正交架构：**轴 1 · M1 离调/副属**、**轴 2 · 统一同主音调式互换 `M2 局部 ↔ M4 整段`**、**轴 3 · 段内经过 `M3` 与跨段连接 `Step 3` 物理硬隔离**；**明确不做流行歌半音升调、不改曲子主调号、不引入额外宏观预算模块**）
> **状态**：已全量实装（TS + GNU C17 1:1 逐事件同步 + `#harmony-lab` 试听室全覆盖）
> **硬件与移植约束**：纯 GNU C17、零 `malloc/free`、`.dram0` 新增 `0 B`、生成栈 `< 32 KiB`、100% 对齐 [AURAFLOW_MIGRATION_BOUNDARY.md](./AURAFLOW_MIGRATION_BOUNDARY.md) 契约 1——将来由本和声器整体替换旧 H44 和声生成器，**每槽准确贴齐「大纸条（调域中心 `tonalDomainPc`）+ 小便签（单和弦局部调/借用来源/T-S-D/必须解决/副属链）」两层贴纸**，供下游 H44 `assemble`、Direct 主旋律、15 键动态接管与 `audit` 无缝识别。

---

## 一、75 套曲库三轴分级与总体三步管线

### 1.1 全量 75 套和声进行的三轴分类真源（`classifyTemplateHarmonyTier` / `template_has_authored_parallel_borrow_c`）
保留全部 75 套进行（既有 62 套 + 5 风格补齐 13 套），依据乐理正交性将其精确划分为三层（TS 与 GNU C17 逐位同步）：
- **L1 · 纯顺阶骨架（37 套）**：22 套大调 + 15 套自然/和声小调（含标准小调 `V→i`），三轴全部敞开，M2/M4 均可进入。
- **L2 · 仅含局部离调/经过（11 套，0 自带平行借用）**：含 `pop_jpop_canon_251_bar_replace_8`、`pop_min_modal_cad_8`、`rnb_4_neosoul_pocket`、`lofi_emo_secondary_vi_8`、`take_a_train`、`rhythm_changes_a`、`bossa_girl_ipanema`、`jazz_4_turnaround`、`jazz_1625_8`、`jazz_rhythm_bridge_8`、`jazz_autumn_leaves_8`。因局部 2-5-1（重力推力）与同主音互换（色温位移）正交，**允许进入 M4 整段调式互换**（遵循伯克利乐理：禁止的是「借用叠借用」，允许调式互换域内存在局部 2-5-1）。
- **L3 · 已含作者原生平行借用（27 套）**：含 `andalusian_epic`、`gospel_plagal_walk`、`neo_soul_chromatic`、`pop_minor_iv_sigh_8`、`pop_epic_cadence_8`、`pop_jpop_chromatic_walkdown_8`、`acg_borrowed_cadence_8`、`acg_topvoice_common_tone_8`、`rnb_backdoor_*`、`lofi_dorian_soft_8`、`lofi_phrygian_hint_8`、`blue_bossa`、`minor_blues_sad`、`jazz_12_*`、`jazz_min_251_8`、`jazz_8_iv_bridge`、`jazz_8_modal_so_what` 等。**强制禁止施加 M2 局部借用与 M4 整段互换（零二阶借用套娃）**。

### 1.2 三步管线与三轴硬边界

| 管线步骤 / 轴线 | 定位 | 管辖范围 | 核心原则 |
|---|---|---|---|
| **Step 1 · 抽池原谱** | 确立各段骨架与固有色彩 | `A / B / C / Intro / Outro` 原始进行 | 100% 保留 75 套原谱自带离调/借用/斜杠低音；`rich_colored` 段内锁定 `0` 二次改造 |
| **Step 2 · 轴 1（M1 离调）** | 五度重力与局部 2-5-1 推力 | 段内（避开 `buildup` 末小节） | 保留 J-Pop 卡农式 `4b → 2+2 → 4b` 交替呼吸，防非爵士连续背靠背劈拍；**禁止 `subV7` 指向属七目标** |
| **Step 2 · 轴 2（M2 ↔ M4 统一互换）** | 同主音调式色温（局部借用 vs 整段互换合并为一轴） | 单段三选一互斥：`0 跳过` / `1 局部 M2` / `2 整段 M4` | **零二阶平行借用铁律**：`parallel_borrow` 骨架（27 套）无论首段还是 M4 延续段一律禁入；`diatonic` + `tonicize_only`（48 套）放行 |
| **Step 2 · 轴 3A（M3 段内经过）** | 线性低音/半音润滑（`#dim7→` / 安全斜杠下行） | **物理硬墙：严格 `bar < section.endBar`** | 永不触碰任何段落末小节；与 Step 3 彻底零重叠 |
| **Step 3 · 轴 3B（跨段连接器）** | 换段承上启下（**永远最后一步**） | **物理硬墙：严格 `bar === section.endBar`** | 仅在爬坡 `buildup`、M4 调域进出、同根/孤儿属/重复尾/三全音跳或 Jazz turnaround 时出手；**柔和顺流段界与进尾奏默认零入侵**；Pop/钢琴曲桥接零 `dom7_b13`，Lo-Fi/R&B 后门仅指主和弦 `root===0` |

---

## 二、下游「两层贴贴纸」元数据契约（对齐 AFE 契约 1）

旧 H44 和声生成器会被咱们整体替换，但下游的 **H44 字典 + 翻译机（`assemble`）+ Direct 主旋律 + 15 键接管 + `audit`** 需要清楚知道**每一格此刻是什么调域、什么局部调、什么来源、需不需要解决**。因此所有 Step 1 / Step 2 / Step 3 产出的和弦槽都必须准确贴齐以下两层互不冲突的字段（C17 同步定长字段，零动态内存）：

| 字段（TS / C17） | 语义 | M1 副属 / 2-5-1 | M2 同主音借用 | M3 经过和弦 | **M4 调式互换** | 普通主调和弦 |
|---|---|---|---|---|---|---|
| `modalShiftSemitones` / `tonalDomainPc` | **大纸条**：域级调式互换偏移与当前调域中心（映射 AFE `section_transpose` / `section_key_pc`） | `0` / 主调 | `0` / 主调 | `0` / 主调 | **`+3/+8/+10`（大调）或 `+9/+4/+2`（小调）**，`tonalDomainPc=(key+shift)%12` | `0` / 主调 |
| `tsdFunction` / `func` | 和声功能 `'T' \| 'S' \| 'D'`（相对 `tonalDomainPc` 计算） | `ii/X`=`S`, `V/X`=`D` | `iv/bVI`=`S`, `bVII`=`D` | `D` 或延续原功能 | **相对新调域的 `T/S/D`**（如 `Eb` 域中 `Cm`=`T`、`Ab`=`S`、`Bb`=`D`） | 顺阶 `T/S/D` |
| `mustResolve` | 必须解决标记 | `true`（严格校验下一槽是目标） | Backdoor `bVII13`=`true`，余 `false` | `#dim7→`=`true`，Walkdown=`false` | 新调域内 `V7`→`I_domain` 时 `true` | 仅主属 `V7`=`true` |
| `localTonalCenterPc` | **小便签**：单和弦局部副属中心（`0..11` 或 `-1`） | **`target.rootPc`**（如 `E7→Am` 贴 `A`） | `-1` | `-1` | `-1`（若段内自带副属则同时保留小便签，两层互不覆盖！） | `-1` |
| `appliedLength` / `appliedTargetMinor` | 副属链长度（`0/2/3`）与目标大小调 | `V-I`=`2`，`ii-V-I`=`3`（贴在 `V/X` 上） | `0` | `0` | `0`（自带副属仍标 `2/3`） | `0` |
| `borrowedSource` / `borrowedFrom` | 来源枚举与清晰标签 | `secondary_dominant` / `secondary_ii_v` | `modal_interchange` / `backdoor_dominant` | `chromatic_color` 或 `none` | `modal_interchange`（`modal interchange (C Aeolian → Eb 大调 (+3))`） | `none` |

> **与流行升调的本质区别**：绝不做末段副歌半音升调（`+1`）或更改曲子主调号；M4 仅借用同主音中古调式的关系大/小调，且**终段 / 尾奏必然回归主调主和弦收束**。

---

## 三、五条「绝不生硬」全局铁律（Step 2 全模块强制遵守）

1. **整拍呼吸铁律（告别乱劈 2+2 半小节）**
   - 在 4 拍一换的骨架里，**单副属与借用和弦默认以「整小节（4 拍）」或「2 整小节（8 拍）」呼吸**。
   - 仅允许 3 种天然需要半小节推进的场景拆 `2+2`：
     1. 顺着级进下行低音线走的过渡小节 `ii/X → V/X`（如 `C → [Bm7b5 - E7] → Am`）；
     2. 前后原位全音上行的经过减七（`F(2b) → F#dim7(2b) → G`）；
     3. 爵士快节奏 / Step 3 换段末小节连接。
2. **真实低音感知（保护斜杠和弦，消灭低音撞车与增二度跳）**
   - 任何离调、借用、经过决策必须同时读取前后和弦的 **真实低音 `relBass`**（不能只看 `relRoot`）。
   - 若下一槽是斜杠低音（`relBass !== relRoot`，如 `4536251` Bar 2 `G(add9)/F` 低音是 `F`），**禁止在其前强插副属**（杜绝 `D13(F#) → G/F(F)` 低音斜关系撞车）。
   - **一转导音低音门禁**：`V/X/3`（如 `E7/G#`）不仅要满足下一槽半音上行（`G# → A`），还必须满足**前一槽真实低音 `prevBass` 到一转低音的距离 `≤ 2` 半音**！例如 `G/F (低音 F) → Em7 → Am9` 中，`F → G#` 是 3 半音增二度硬跳，此时**自动稳走原位 `E7`（低音 `F → E` 丝滑半音下行）**，绝不硬拗 `E7/G#`。
3. **保护骨架主角与情绪落脚点**
   - 严禁整小节擦掉：**Bar 1 起点**、**Bar 5/9 乐句重头 (`beatStart % 16 === 0`)**（注：M2-B 两整小节功能等价替换 `ii|V → iv|bVII` 属同功能 `S|D → S'|D'` 换色，显式豁免 Bar-5 保护）、**`V→I` / `bVII→bIII` 解决落点**，以及 **4 小节乐句的情感落点**（如 `4536251` Bar 4 的 `Am9 (vi)` 和 Bar 7 的 `Cmaj9 (I)` —— 主角可保留或被自然五度轻轻属化，绝不允许被 `ii-V` 整小节擦除）。
4. **风格洁净张力表（大调清澈骨架严禁糊爵士重料）**

   | 风格 | 大调指向小目标（`V/vi`, `V/ii`） | 大调指向大目标（`V/IV`, `V/V`） | 小调和声属回主（`V → i`） | `subV7` 替代 |
   |---|---|---|---|---|
   | **Lo-Fi** | `dom7sus4`（柔和 `E7sus4`） | `dom9sus4`（`C9sus4`） | `dom7sus4` | ❌ 禁用 |
   | **Pop** | **`dom7` / `dom7/3`**（纯净 `E7`，**禁用 `b13/b9`**） | **`dom7` / `dom9`**（`C7` / `D9`） | `dom7sus4` / `dom7b9` | ❌ 禁用 |
   | **钢琴曲** | **`dom7` / `dom7/3`**（低音顺滑才用一转，**大调禁用 `b9`**） | **`dom7/3` / `dom9`**（`C7/E`, `D9/F#`） | `dom7b9` | ❌ 禁用 |
   | **R&B** | `dom7_sh9` / `dom9`（灵魂 `E7(#9)`） | `full_dom13` / `dom9sus4` | `dom7_sh9` / `dom7_b13` | 极少 (≤10%) |
   | **Jazz** | `dom7_b13` / `h44_alt` / `dom7b9` | `full_dom13` / `dom9` | `h44_alt` / `subV7` | ✅ 专属主力 |

5. **CleanZone 与整曲弧线克制**
   - `rich_colored` 原谱：Step 2 三大模块严格 = **0**；
   - `semi_clean` 原谱：全段 M1+M2+M3 合计 **≤ 1 处**且只补原谱缺失维度；
   - 首遍主歌 **`A1`** 保持素颜立调（仅允许 Step 3 换段连接），把 M1 / M2 / M3 的色彩演进留给 **`A2` / `B`（副歌）/ `C`（桥段）**。

---

## 四、Step 2 四大独立模块规则详述

### 模块 M1 · 离调 2-5-1 与单副属（Tonicization）
**本质**：主音中心仍在原调，强化原谱里**已存在的目标和弦 `X`**，并贴齐 `localTonalCenterPc = X.rootPc` 与 `appliedLength = 2 | 3`。

1. **M1-A · 顺手单副属整小节属化（首选，最自然）**
   - **触发条件**：当前槽 `i` 为 4 拍顺阶和弦，且根音天然在下一槽 `i+1` 上方五度（`cur.relRoot === (next.relRoot + 7) % 12`，如 `iii→vi`、`vi→ii`、`I→IV`、`ii→V`）；下一槽为原位低音（`next.relBass === next.relRoot`）且非减和弦；非 Bar 1、非换段末小节。
   - **动作**：整小节（4 拍）转为上表中的风格洁净属和弦（如 Pop `E7`、Lo-Fi `E7sus4`、R&B `E7(#9)`）；钢琴曲 / Pop 若 `prevBass` 到一转导音低音距离 `≤ 2` 半音才用一转（如 `E7/G#`），否则稳走原位 `E7`。
   - **贴纸**：`borrowedSource = 'secondary_dominant'`, `localTonalCenterPc = next.rootPc`, `appliedLength = 2`, `mustResolve = true`。
2. **M1-B · 顺低音线离调 2-5-1（`ii/X → V/X → X`）**
   - **触发条件**：仅限 **Jazz / R&B**（Pop / 钢琴曲极克制，Lo-Fi 禁用）；当前槽 `i` 为 4 拍**过渡槽**（严禁擦掉 Bar 1、Bar 5/9、解决落点、4 小节尾主角 `vi/I`）；`iiRoot = (tRoot + 2) % 12` 必须满足：
     - 不与前一小节重根（`iiRoot !== prevRoot`）；
     - **低音级进下行切入**：`(prevBass - iiRoot + 12) % 12` 为 `1` 或 `2`（如 `C → Bm7b5 - E7 → Am`、`Am → Gm7 - C7 → F`，绝不三全音硬跳）；
     - 目标 `tIdx` 原位且非减和弦。
   - **动作**：拆成 `ii/X (2拍) → V/X (2拍)`。
   - **贴纸**：`ii/X` 贴 `secondary_ii_v` + `localTonalCenterPc = target.rootPc`；`V/X` 贴 `secondary_dominant` + `localTonalCenterPc = target.rootPc` + `appliedLength = 3` + `mustResolve = true`。
3. **M1-C · 爵士三全音替代（`subV7`，严格 Jazz 专属）**
   - 仅 `style === Jazz`（偶发 R&B），目标原位且不重根，半音下行滑入目标；**Pop / 钢琴曲 / Lo-Fi 彻底移除**。

---

### 模块 M2 · 借用和弦（Modal Interchange，同主音明暗换色）
**本质**：整曲不转调，借用同主音平行调式色彩，**必须成对上下文触发 + 给足整小节呼吸**，并贴齐 `borrowedSource` / `borrowedFrom`。

1. **M2-A · 小四级叹息 `IV → iv → I`**（全 5 风格）
   - **硬前提**：**必须前面本来就有 `IV`、后面接 `I`**（如 `IV(4b) | iv(4b) | I` 或 `IV(2b)→iv(2b) | I`），彻底杜绝在 `ii → V → I` 中间把 `V` 硬抠换成 `iv`！
2. **M2-B · 两整小节从容后门 `Fm9 (4拍) | Bb13 (4拍) → Cmaj9`**（**R&B / Jazz 主力**）
   - **硬前提**：连续两整小节为 **`ii (4拍) | V (4拍) → I`**（如 `4536251` 的 Bar 5–6 `Dm9 | G9sus4 → Cmaj9`），且均在段内（非 `buildup` 末小节；因属 `S|D → S'|D'` 功能等价换色，显式豁免 Bar-5 保护）。
   - **动作**：成对整体借换为 **`iv9 (4拍) | bVII13 / bVII9#11 (4拍) → I`**，给足 8 拍舒展呼吸（与库内名谱 `rnb_backdoor_answer_8` 同级质感）。
   - **贴纸**：`iv9` 贴 `modal_interchange`（`parallel minor iv`）；`bVII13` 贴 `backdoor_dominant`（`parallel minor bVII`）+ `mustResolve = true`。
3. **M2-C · 洁净单槽借用**（仅 Jazz / R&B / 钢琴曲；**Pop 禁用**）
   - `ii → iiø7`（接 `V`）；`vi → bVImaj9`（干净 `maj9` 取代尖锐 `#11`，避开乐句起点与三全音跳）。
4. **M2-D · 小调借亮规则**（全 5 风格小调曲目）
   - Dorian `iv → IV9/IV13`（严禁后接 `bVI` 或 `iiø7`，贴 `dorian IV`）；
   - 温暖大四 `iv → IVmaj9`（钢琴曲 / 抒情 Pop 清澈提亮，贴 `parallel major IV`）；
   - 和声小调强导音 `v → V7`（仅升级自然 `v`，保护现代自然小调 `bVII`）；
   - 那不勒斯 `bIImaj7#11 → V`（仅 Jazz / R&B / 钢琴曲，贴 `phrygian bII`）；
   - 尾拍多利亚 `i6(9)` / 偶发皮卡第 `Imaj9`。

*(已审计裁撤：原草稿中段内 `IV/vi | V → bVI | bVII → I` 与 `I | I → i°7` 在 24 套 `pure_clean` 池内命中率为 0，已精简删除；史诗 `bVI-bVII-I` 归属 Step 3 `buildup` 桥接与既有原谱。)*

---

### 模块 M3 · 经过和弦（Passing Chords — 与离调/借用彻底分家）
**本质**：不改调性、不改大骨架功能和弦，纯粹润滑低音与内声部线条，拥有独立轻配额（每段 0~1 处，不抢 M1/M2 名额）。

1. **M3-A · 上行半音经过减七（`#dim7→`）**
   - 仅前后原位低音 + 全音上行 + 目标非减和弦；**Lo-Fi 严格禁用 (`0%`)**，Pop 仅限 `IV→V / I→ii / bVI→bVII`，R&B / Jazz / 钢琴曲按概率启用。
   - **贴纸**：`borrowedSource = 'chromatic_color'`, `mustResolve = true`。
2. **M3-B · 安全下行斜杠低音链（Walkdown Inversion）**
   - 仅改写中间过渡和弦的低音转位（如 `I | V | vi` → `I | V/3 | vi`，低音 `C → B → A`），不动和弦根音与功能，零生硬感（钢琴曲 / Pop / Gospel R&B 极佳）。
   - **防撞门禁**：**严禁给 `sus4 / sus2` 和弦硬塞大三度低音**（避免 4 音与 3 音低音形成小九度冲突）；仅当该和弦含大三度或同步转为干净 `add9 / maj` 时才施加下行转位。

---

### 模块 M4 · 同主音调式互换（轴 2 整段域级 — 保留一级 + 回归/延续下 Part + 零二阶借用）
**本质**：与 M2 局部借用同属 **轴 2（同主音调式互换）**，单段严格互斥；不改曲子主调号，也不做流行歌半音升调，而是从同主音中古调式滑入其关系大/小调（仅在整曲组装模式下由 `C` 桥段或 `B1` 对比段触发；**Lo-Fi 禁用**，`Intro / A1 / Outro / 终段` 永远留在主调；**仅允许 37 套 `diatonic` + `tonicize_only` 原谱进入与延续，25 套 `parallel_borrow` 原谱零二阶借用**）。

1. **大小调严格对称（`12 - shift` 镜像）**：
   - **大调**：主调（如 `C Ionian`）→ 同主音中古调式（`Aeolian / Phrygian / Dorian`）→ 关系大调 **`+3 (Eb)` / `+8 (Ab)` / `+10 (Bb)`**（权重 `55% / 30% / 15%`）。
   - **小调**：主调（如 `A Aeolian`）→ 同主音中古调式（`Ionian / Lydian / Mixolydian`）→ 关系小调 **`+9 (F#m)` / `+4 (C#m)` / `+2 (Bm)`**（权重 `55% / 25% / 20%`）。
2. **「保留一级开头，后面整循环全换」铁律**：
   - **进入 M4（且骨架以主调一级 `I/i` 原位起手，如 `1645` / `canon` / `pop_8_ballad_arc` / `Am|F|C|G`）**：**保留索引 0（第 1 小节一级主和弦）留在主调作坐标**，从索引 `1` 起把整段其余和声循环全部移至 `+shift` 调域（例如 `1645 × 2`：`Cadd9 | Cm9 | Abmaj9 | Bb6(9) | Ebmaj9 | Cm9 | Abmaj9 | Bb6(9)`）。
   - **非一级起手（如 `4536251` 从 `IV` 起手）或延续上段**：从第 1 小节起整段运行在 `+shift` 调域。
   - **互斥降噪**：被 M4 接管的段落不再叠加 M1/M2/M3 二次杂色，仅由 Step 3 处理段末衔接。
3. **回归主调 vs 不回归维持下一 Part（`50% / 50%`）**：
   - **回归模式**：仅当前段在 `+shift` 调域，下一段回到主调（`shift = 0`），段末由 Step 3 自动生成回到主调首和弦的平滑连接器（如 `G9sus4` / `Bb13→` / `C7/E`）。
   - **不回归维持模式**（前提：`entryIdx + 1` 非终段且非 `Outro`）：下一 Part 继承 `modalShiftSemitones = +shift` 且 `modalSustainFromPrev = true`，**从 Bar 1 起继续维持互换后的调域运行其整段和声进行**，直到进入终段/尾奏前由 Step 3 稳健回归主调收束。
4. **音阶与贴纸完备**：
   - 每个 M4 移调槽自动固化移调后的局部音阶 `chordScaleIntervals`（等价于在新调域下的真实自然/调式音阶），保证 Bass 过渡与 COMP 经过音零音阶冲突；同时贴齐 `modalShiftSemitones` / `tonalDomainPc`（大纸条）与相对新调域的 `tsdFunction`（小便签）。

---

## 五、Step 3 · 自然版段落连接器升级（100% 仅管段落 ↔ 段落边界）

1. **重复尾一级整小节属化（解决 `4536251` Bar 8 痛点）**
   - 当某段最后两小节都是同根主和弦（如 `4536251` Bar 7 `Cmaj9` + Bar 8 `Cmaj9/E`），且下段首和弦是 **`IV (Fmaj9)`**：
     - **Pop / 钢琴曲 / Lo-Fi**：直接把 **Bar 8 整小节（4 拍）** 转为干净的 **`C7/E`（`I7/3`）** 或 **`C9sus4/E`**，低音 `E → F` 从容拉进下段，不再 6 拍 `C` + 2 拍仓促挤 `C7`；
     - **Jazz / R&B**：整小节拆为流畅 **`Gm9 (2拍) → C13 (2拍)`** 推向 `Fmaj9`。
   - **贴纸**：准确贴齐 `V/IV`、`localTonalCenterPc = nextSectionFirst.rootPc`、`appliedLength = 2 | 3`、`mustResolve = true`。
   - 若下段首和弦是 `I` → 改 `V/I` 防撞；若下段是 `vi` → 改 `V/vi`；若全曲结束 → 保留纯净 `I`。
2. **物理与风格洁净红线（V2.3）**：
   - **零重叠边界**：Step 3 永不触碰段内小节（严格 `bar === section.endBar`），M3 经过永不进入末小节（严格 `bar < section.endBar`），Step 3 永远在 Step 1 & Step 2 之后执行。
   - **风格洁净桥接**：`sectionArrangement.ts` 按风格拆分 `dominant(minor, style)`——Pop/钢琴曲大调 `dom_pedal` 与 `classic` 改用纯净 **`V7`（彻底消灭 `dom7_b13`）**，Lo-Fi 用 `V9sus4/V7sus4`，R&B 用 `V9`，仅 Jazz 保留 `V7(b13)`；Lo-Fi/R&B 的 `backdoor`（`iv9 | bVII13`）限制在目标为主和弦 `root === 0` 时启用，彻底杜绝把后门硬塞进 `IV`；Jazz 禁止对属七目标使用 `subV7`（消除 `F13 → E13`）。
   - **柔和段界零入侵**：`seam === 'gentle'` 且无同根冲突、无孤儿属、无重复尾、无 M4 调域切换、非三全音跳时（尤其进入 `Outro` 时），非爵士风格保留原谱自然呼吸，不再盲目把和平的段尾劈成 `2+2` 属和弦。

---

## 六、改造效果预览：同一套 `4536251` 在 5 风格下的对比

原骨架：`Fmaj9 | G(add9)/F | Em7 | Am9 | Dm9 | G9sus4 | Cmaj9 | Cmaj9/E`（循环回 `Fmaj9`）

| 风格 | V1 旧版（实听生硬） | **V2.1 新设计（无转调、自然呼吸、干净张力 + 完整贴纸）** |
|---|---|---|
| **Pop** | Bar 3 硬劈 `E7(b13)` + Bar 6 挖掉 `G` 塞 `Fm9` | `Fmaj9 \| G/F \|` **`E7`** `(M1 整拍纯净，低音 F→E) \| Am9 \| Dm9 \| G9sus4 \| Cmaj9 \|` **`C7/E`** `(Step 3 整拍接 IV)` |
| **钢琴曲** | Bar 4 刺耳 `A7(b9)/C#` + Bar 6 挖掉 `G` 塞 `Fm6(9)` | `Fmaj9 \| G/F \|` **`E7`** `(M1 低音门禁避开 F→G# 增二度) \| Am9 \| Dm9 \| G9sus4 \| Cmaj9 \|` **`C7/E`** `(Step 3 E→F)` |
| **R&B** | Bar 6 挤 `Fm9(2b)+Bb13(2b)` 赶工 | `Fmaj9 \| G/F \|` **`E7(#9)`** `\| Am9 \|` **`Fm9 (4拍) \| Bb13 (4拍)`** `(M2 两整小节从容后门!) \| Cmaj9 \|` **`Gm9→C13`** |
| **Jazz** | Bar 1 `D13(F#)` 撞 Bar 2 `G/F(F)` 低音！ | 跳过 `G/F` 不撞车；`Fmaj9 \| G/F \| Em7→E7alt \| Am9 \|` **`Fm9 (4拍) \| Bb9(#11) (4拍)`** `(或 Dm9 \| Db13) \| Cmaj9 \|` **`Gm9→C13`** |
| **Lo-Fi** | 挖掉 `G` 塞 `Fm9` | `Fmaj9 \| G/F \|` **`E7sus4`** `(M1 柔和 4 拍，或保持原谱) \| Am9 \| Dm9 \| G9sus4 \| Cmaj9 \|` **`C9sus4/E`** |

---

## 七、分阶段实施与验证计划

1. **V2-1（契约贴纸字段 + M1/M2/M3/M4 重构 + Step 3 自然升级）**：在 `types.ts`、`harmonyEngine.ts` 补齐两层契约 1 贴纸字段（`modalShiftSemitones / tonalDomainPc / modalDomainLabel` + `tsdFunction / mustResolve / localTonalCenterPc / appliedLength / appliedTargetMinor / borrowedSource / borrowedFrom`），实装 M1–M4（含保留一级开头 + 回归/维持下 Part）与 Step 3，同步更新 `ChordTimeline.tsx`。
2. **V2-2（GNU C17 1:1 同步）**：将 M1–M4、Step 3 与两层契约贴纸逐位同步至 `gnuC17Source.ts`，验证 ESP32-S3 Xtensa GCC `-Werror`、`.dram0 = 0 B`、栈帧 `< 32 KiB`、全风格整曲（含 M4 回归与维持种子）TS == C17 逐事件对齐。
3. **V2-3（试听室同步 + 深度审计与真音频验证）**：更新 `#harmony-lab` 试听室实时展示 V2.2 版 5 风格与 M1–M4 全模块（含 M4 保留一级、两 Part 延续维持、小调对称镜像）A/B 对比，跑通全部单测、250 首和声深度审计与浏览器 SF2 实听验收。
