# AuraFlow (AFE) × Harmonic Atelier — GNU C17 Groove & 鼓组接入规范

本文档包含 **GNU C17 (`-std=gnu17`) 引擎中所有与 `GrooveContract`（律动契约）及 `GrooveDrumKit`（10 套鼓组）相关的完整原版代码**、时间单位与宿主时钟规范、四层配合机制、GM MIDI 编号映射，以及连续 2 小节 A/B 循环逐拍事件表。

---

## 一、时间单位与宿主时钟规范（AuraFlow 对接基准）

1. **拍号与循环头**：
   - 固定 **4/4 拍**，每小节长度 = **`4.0` 拍（Quarter-Note Beats）**。
   - 小节内拍坐标 `beat_in_bar` 范围为 **`[0.0000, 3.9600]`**，其中 **`0.0000` 为小节/循环头（Downbeat Beat 1）**。
   - 全局拍坐标 `start_beat = bar_idx * 4.0 + beat_in_bar`（`bar_idx` 从 `0` 起算，`ev.bar = bar_idx + 1`）。
2. **一拍如何细分（16-Step 步进网格 + 96 PPQN 硬件时钟）**：
   - 鼓组底层掩码把 1 小节（4 拍）等分为 **16 个 16 分音符步进（`step = 0..15`）**，每 1 步直拍位置为 **`beat = step * 0.25` 拍**（即 1 拍 = 4 个 16 分音符步：`0.00` = 正拍，`0.25` = `e`，`0.50` = `&`，`0.75` = `a`）。
   - 对应硬件时钟总线 `ESP32_CLOCK_PPQN = 96`（1 拍 = 96 Ticks，1 小节 = 384 Ticks，1 个 16 分音符 `step` 直拍 = 24 Ticks）。
   - 若宿主需要将 `beat` 转为毫秒：`ms = beat * (60000.0 / tempo_bpm)`。
3. **Swing 与微推拉是否已写进事件位置？（重要）**
   - **Swing 和军鼓口袋后仰（Layback）已经在 `emit_drum_hit()` 内部通过 `warp_by_groove()` 全部写进了最终输出的 `beat_in_bar` 与 `start_beat` 中**。
   - **AuraFlow 宿主拿到 `DrumEvent` 后，直接按 `start_beat` 播放即可，切勿二次施加宿主 Swing**，否则会造成双重摇摆。
   - 所有偏移均以**“拍（Beats）”**为单位存储（如 Boom Bap 军鼓后仰 `+0.008` 拍、Neo-Soul `+0.014` 拍），因此会随宿主 `tempo_bpm` 自然等比缩放。

---

## 二、10 种 Groove 真人鼓手打法规格总表

我们在 `GrooveContract` 中定义了两个决定真人鼓手“呼吸感”的核心物理量：
1. **`snare_layback_beats`（军鼓 Backbeat 口袋后仰）**：真人鼓手在打第 2、4 拍（或 Halftime 第 3 拍）重音军鼓时，手腕会比底鼓微晚 `0.004 ~ 0.014` 拍落下，制造脖子微点的 Pocket 空间；幽灵音（Ghost Notes）继承 `50%` 的微后仰。
2. **`hat_vel_curve: [Downbeat, 8th-Upbeat, 16th-e, 16th-a]`（踩镲/叮叮镲四态手腕力度曲线）**：区分正拍手腕重落（Accent）、反拍上挑（Upbeat）、以及双手 16 分交替中的弱指尖音（`e` 与 `a`）。

| 风格大类 | Groove 枚举 (`Drum Kit`) | 网格 × 摇摆率 | 底鼓锚点 `kick_anchors` (4/4 拍内位置) | 军鼓落点 + **袋感后仰 `snare_layback`** | 踩镲/Ride 手腕曲线 `hat_vel_curve` & 真人细节 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Lo-Fi Hip-Hop** | `GROOVE_FORM_BOOMBAP` (`GK-00`) | 8 分摇摆 `62%` | `[0.0, 1.5, 2.5]` (`1`, `2&`, `3&`) | 2、4 拍 (`1.0, 3.0`) + **`+0.008B`** | `[78, 52, 46, 54]` · 90s MPC 甩头重正拍轻反拍 + `4&` 开镲呼吸 |
| **1. Lo-Fi Hip-Hop** | `GROOVE_FORM_LOFI_HALFTIME` (`GK-01`) | 8 分微摇 `54%` | `[0.0, 1.5]` (`1`, `2&`，B小节加 `4&`) | 第 3 拍 Halftime (`2.0`) + **`+0.010B`** | `[68, 46, 42, 46]` · 慵懒闷音 8 分踩镲 + 第 4 拍轻 Ghost 军鼓 |
| **2. Jazz Blues** | `GROOVE_FORM_JAZZ` (`GK-02`) | 三连音摇摆 `66.7%` | `[0.0, 1.5, 2.5, 3.5]` (**Feathered 轻底鼓** `82/68`) | 2、4 拍 (`1.0, 3.0`) + **`+0.005B`** | `[72, 62, 48, 56]` · Spang-a-Lang 叮叮镲 + **2、4 拍左脚 Hi-Hat Chick (`+8` 力度叠加)** |
| **2. Jazz Blues** | `GROOVE_FORM_JAZZ_BOSSA` (`GK-03`) | 直 8 分 `50%` | `[0.0, 1.5, 2.0, 3.5]` (Surdo `1, 2&, 3, 4&`) | 2、3& 拍 (`1.0, 2.5` Cross-stick) + **`0.000B`** | `[66, 56, 50, 52]` · 巴西 Surdo 低音推进 + 干脆木质贴边 Rim-click |
| **3. R&B / Neo-Soul** | `GROOVE_FORM_RNB` (`GK-04`) | 16 分摇摆 `58%` | `[0.0, 0.75, 2.5]` (`1`, **`1a` 切分推拍**, `3&`) | 2、4 拍 (`1.0, 3.0`) + **`+0.014B` (Questlove 深度后仰)** | `[74, 52, 44, 58]` · D'Angelo / Questlove 标志性 `1a` 底鼓顶拍与拖拍军鼓撕裂感 |
| **3. R&B / Neo-Soul** | `GROOVE_FORM_RNB_HALFTIME` (`GK-05`) | 12/8 摇摆 `64%` | `[0.0, 1.5, 3.5]` (`1`, `2&`, `4&`) | 第 3 拍丝绒军鼓 (`2.0`) + **`+0.012B`** | `[70, 50, 42, 52]` · 慢板 12/8 律动 + `3&` 微开镲叹息 + 2/4 拍幽灵军鼓 |
| **4. Pop Ballad** | `GROOVE_FORM_POP` (`GK-06`) | 直 8 分 `50%` | `[0.0, 1.5, 2.0]` (`1`, `2&`, `3`) | 2、4 拍 (`1.0, 3.0`) + **`0.000B` (录音室严丝合缝)** | `[74, 52, 46, 50]` · 现代录音室稳固 `2& -> 3` 底鼓连踩 |
| **4. Pop Ballad** | `GROOVE_FORM_POP_16TH_BALLAD` (`GK-07`) | 直 16 分 `50%` | `[0.0, 0.75, 1.75, 2.5]` (`1`, **`1a`**, **`2a`**, `3&`) | 2、4 拍 (`1.0, 3.0`) + **`0.000B`** | `[76, 60, 44, 48]` · **双手 16 分踩镲**（重音在 `1` 与 `&`，指尖轻点 `e` 与 `a`） |
| **5. Piano Song** | `GROOVE_FORM_PIANOSONG` (`GK-08`) | 直 8 分 `50%` | `[0.0, 2.0]` (`1`, `3`，B小节加 `4&`) | 2、4 拍软刷 (`1.0, 3.0`) + **`+0.004B`** | `[66, 48, 42, 46]` · 原声钢刷轻扫（军鼓力度压低至 `84`），给钢琴留出中频 |
| **5. Piano Song** | `GROOVE_FORM_PIANOSONG_CINEMATIC` (`GK-09`) | 16 分微摇 `53%` | `[0.0, 1.5, 2.75]` (`1`, `2&`, **`3a` 史诗推拍**) | 第 3 拍宽阔重锤 (`2.0`) + **`+0.008B`** | `[68, 50, 42, 52]` · 电影感半速脉冲 + `1a` 幽灵预兆 + `3a` 底鼓推进 |

---

## 三、完整 GNU C17 原版 Groove + 鼓组代码（`auraflow_groove_drum_engine.h`）

可直接保存为 `auraflow_groove_drum_engine.h` 并用 `gcc -std=gnu17 -O2 -Wall -Wextra -Werror` 编译接入 AuraFlow：

```c
/* ============================================================================
 * AuraFlow (AFE) x Harmonic Atelier — GNU C17 Groove & Drum Engine Module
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
    GROOVE_FORM_BOOMBAP = 0,          /* Lo-Fi Hip-Hop A: 90s MPC Boom Bap (62% 8th Swing) */
    GROOVE_FORM_LOFI_HALFTIME,        /* Lo-Fi Hip-Hop B: Chill 8th Halftime (54% 8th Swing, Beat 3 Snare) */
    GROOVE_FORM_JAZZ,                 /* Jazz Blues A:    Jazz Swing Ride & Feather (66.7% Triplet Swing) */
    GROOVE_FORM_JAZZ_BOSSA,           /* Jazz Blues B:    Simple Jazz Bossa 8th (50% Straight 8th) */
    GROOVE_FORM_RNB,                  /* R&B / Neo-Soul A: Neo-Soul Late-Pocket (58% 16th Swing) */
    GROOVE_FORM_RNB_HALFTIME,         /* R&B / Neo-Soul B: Slow-Jam 12/8 Halftime (64% Swing, Beat 3 Snare) */
    GROOVE_FORM_POP,                  /* Pop Ballad A:    Pop Studio Straight Grid (50% Straight 8th) */
    GROOVE_FORM_POP_16TH_BALLAD,      /* Pop Ballad B:    Pop 16th Ballad Chorus Push (50% Straight 16th) */
    GROOVE_FORM_PIANOSONG,            /* Piano Song A:    Piano Song Soft Brush (50% Straight 8th) */
    GROOVE_FORM_PIANOSONG_CINEMATIC,  /* Piano Song B:    Cinematic Half-Time Pulse (53% 16th Swing, Beat 3 Snare) */
    GROOVE_FORM_COUNT
} GrooveFormId;

/* ---- 2. 摇摆细分网格类型 ---- */
typedef enum {
    GROOVE_EIGHTH = 0,   /* 以 1 拍 (0.0..1.0) 为一个摇摆周期，0.5 处按 swing_ratio 偏移 */
    GROOVE_SIXTEENTH     /* 以 半拍 (0.0..0.5) 为一个摇摆周期，0.25/0.75 处按 swing_ratio 偏移 */
} GrooveSubdivision;

/* ---- 3. GrooveContract (律动契约：同时约束鼓组与伴奏声部) ---- */
typedef struct {
    GrooveSubdivision grid;        /* 8分摇摆基准 或 16分摇摆基准 */
    double swing_ratio;            /* 0.50 = 直拍, 0.58 = 16分袋感, 0.62 = MPC摇摆, 0.6667 = 2:1三连音 */
    double rh_layback_beats;       /* 伴奏右手和弦微拖拍 (拍) */
    double snare_layback_beats;    /* 鼓手军鼓 Backbeat 口袋后仰偏移 (拍，叠在摇摆网格之后) */
    uint8_t hat_vel_curve[4];      /* 踩镲四态手腕力度: [正拍Downbeat, 8分反拍&, 16分e, 16分a] */
    const char *label;
    uint8_t kick_anchor_count;
    double kick_anchors[4];        /* 底鼓重音锚点 (供 Bass 声部严丝合缝咬合) */
    uint8_t comp_a_count;
    double comp_pocket_a[4];       /* 奇数小节 (Bar A) 伴奏右手切分口袋 (避让军鼓) */
    uint8_t comp_b_count;
    double comp_pocket_b[4];       /* 偶数小节 (Bar B) 伴奏右手切分口袋 (2小节问答呼吸) */
} GrooveContract;

/* ---- 4. 鼓件枚举与 GM Channel 10 标准 MIDI 音高映射 ---- */
typedef enum {
    DRUM_KICK = 0,      /* GM MIDI 36: Bass Drum 1 (底鼓) */
    DRUM_SNARE,         /* GM MIDI 38: Acoustic Snare (正拍重音军鼓) */
    DRUM_GHOST_SNARE,   /* GM MIDI 37: Side Stick / Ghost Snare (幽灵军鼓/贴边) */
    DRUM_CLOSED_HAT,    /* GM MIDI 42: Closed Hi-Hat (闭镲 / Jazz Ride 点位) */
    DRUM_OPEN_HAT,      /* GM MIDI 46: Open Hi-Hat (开镲呼吸点) */
    DRUM_TOM_HI,        /* GM MIDI 48: Hi-Mid Tom (高音嗵鼓，用于过门加花) */
    DRUM_TOM_MID,       /* GM MIDI 45: Low Tom (中低音嗵鼓，用于过门加花) */
    DRUM_CRASH          /* GM MIDI 49: Crash Cymbal 1 (4小节过门后的次小节首拍吊镲) */
} DrumPiece;

ATTR_CONST static inline uint8_t drum_piece_to_gm_midi(DrumPiece piece) {
    switch (piece) {
        case DRUM_KICK:        return 36u;
        case DRUM_SNARE:       return 38u;
        case DRUM_GHOST_SNARE: return 37u;
        case DRUM_CLOSED_HAT:  return 42u;
        case DRUM_OPEN_HAT:    return 46u;
        case DRUM_TOM_MID:     return 45u;
        case DRUM_TOM_HI:      return 48u;
        case DRUM_CRASH:       return 49u;
        default:               return 36u;
    }
}

/* ---- 5. 单个鼓事件输出结构 ---- */
typedef struct {
    int bar;               /* 1-based 小节号 (1..total_bars) */
    double beat_in_bar;    /* 小节内实际触发拍位置 [0.0000 .. 3.9600] (已含 Swing 与 Snare Layback) */
    DrumPiece piece;       /* 鼓件类型 (可用 drum_piece_to_gm_midi 转 MIDI Note) */
    double start_beat;     /* 相对整首/整个 Loop 起点 0.0 的绝对拍位置 = (bar - 1) * 4.0 + beat_in_bar */
    double duration_beats; /* 持时 (拍) */
    int velocity;          /* MIDI 力度 [24 .. 124] */
    bool is_fill;          /* true = 第4/8小节末拍过门加花事件; false = 常规律动事件 */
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

/* ---- 6. 16-Step 鼓组位掩码结构 (每套仅占 14 字节 Flash) ----
 * uint16_t 的 bit 0..15 对应小节内 16 个 16分音符步 (step = 0..15, straight_beat = step * 0.25):
 *   step 0 = 1拍正 (0.00) | step 1 = 1e (0.25) | step 2 = 1& (0.50) | step 3 = 1a (0.75)
 *   step 4 = 2拍正 (1.00) | step 5 = 2e (1.25) | step 6 = 2& (1.50) | step 7 = 2a (1.75)
 *   step 8 = 3拍正 (2.00) | step 9 = 3e (2.25) | step 10= 3& (2.50) | step 11= 3a (2.75)
 *   step 12= 4拍正 (3.00) | step 13= 4e (3.25) | step 14= 4& (3.50) | step 15= 4a (3.75)
 */
typedef struct {
    uint8_t  id;
    uint16_t kick_mask_a;   /* 奇数小节 (Bar 1, 3, 5...) 底鼓 16步位掩码 */
    uint16_t kick_mask_b;   /* 偶数小节 (Bar 2, 4, 6...) 底鼓 16步位掩码 (形成 2小节底鼓呼吸) */
    uint16_t snare_mask;    /* 主军鼓 (Backbeat / Halftime / Rim) 16步位掩码 */
    uint16_t ghost_mask;    /* 幽灵军鼓 (Ghost Notes) 16步位掩码 (当 ornament_prob >= 0.25 时激活) */
    uint16_t hat_mask;      /* 闭镲 / Ride 16步位掩码 */
    uint16_t open_hat_mask; /* 开镲 16步位掩码 (优先级高于 hat_mask) */
    uint8_t  fill_preset;   /* 过门加花起始预设 (0, 1, 2 随每4小节轮换) */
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

/* ---- 8. 10 套锁定鼓组掩码表 (GK-00 .. GK-09) ---- */
static const GrooveDrumKitEntry ESP_RODATA GROOVE_DRUM_KITS[GROOVE_FORM_COUNT] = {
    /*                        id  kick_a  kick_b  snare   ghost   hat     ohat    fill */
    [GROOVE_FORM_BOOMBAP]             = { 0u, 0x0441u, 0x0509u, 0x1010u, 0x8080u, 0x5555u, 0x4000u, 0u },
    [GROOVE_FORM_LOFI_HALFTIME]       = { 1u, 0x0041u, 0x4041u, 0x0100u, 0x1000u, 0x5555u, 0x0000u, 1u },
    [GROOVE_FORM_JAZZ]                = { 2u, 0x4441u, 0x4141u, 0x1010u, 0x0404u, 0x5151u, 0x4040u, 0u },
    [GROOVE_FORM_JAZZ_BOSSA]          = { 3u, 0x4141u, 0x0141u, 0x0410u, 0x0000u, 0x5555u, 0x0000u, 2u },
    [GROOVE_FORM_RNB]                 = { 4u, 0x0409u, 0x0809u, 0x1010u, 0x4080u, 0x5555u, 0x4000u, 1u },
    [GROOVE_FORM_RNB_HALFTIME]        = { 5u, 0x4041u, 0x4441u, 0x0100u, 0x1010u, 0x5555u, 0x0400u, 0u },
    [GROOVE_FORM_POP]                 = { 6u, 0x0141u, 0x4141u, 0x1010u, 0x8000u, 0x5555u, 0x0000u, 1u },
    [GROOVE_FORM_POP_16TH_BALLAD]     = { 7u, 0x0489u, 0x4489u, 0x1010u, 0x8200u, 0xffffu, 0x4000u, 2u },
    [GROOVE_FORM_PIANOSONG]           = { 8u, 0x0101u, 0x4101u, 0x1010u, 0x0040u, 0x5555u, 0x0000u, 0u },
    [GROOVE_FORM_PIANOSONG_CINEMATIC] = { 9u, 0x0841u, 0x0841u, 0x0100u, 0x4008u, 0x5555u, 0x4000u, 1u }
};

/* ---- 9. 核心律动网格变形器：将直拍位置映射为带 Swing 的物理拍位置 ---- */
ATTR_CONST static inline double warp_by_groove(double straight_beat, bool is_rh, GrooveContract c) {
    double whole = floor(straight_beat + 1e-9);
    double frac  = straight_beat - whole;
    double warped_frac = frac;

    if (c.grid == GROOVE_EIGHTH) {
        /* 8分摇摆：将每 1.0 拍内的前半拍 [0..0.5] 拉伸至 [0..swing_ratio]，后半拍压缩至 [swing_ratio..1.0] */
        double r = c.swing_ratio;
        warped_frac = (frac <= 0.5)
            ? (frac / 0.5) * r
            : r + ((frac - 0.5) / 0.5) * (1.0 - r);
    } else {
        /* 16分摇摆：将每 0.5 拍内的前16分音符 [0..0.25] 拉伸至 [0..0.5*swing_ratio] */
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

/* ---- 10. 鼓事件发射器：自动完成 Swing 网格变形 + 军鼓口袋后仰 (Snare Pocket Layback) ---- */
static inline bool emit_drum_hit(
    DrumArray *out, GrooveContract contract, int bar_idx, DrumPiece piece,
    double straight_beat_in_bar, double dur, int vel, bool is_fill
) {
    /* 非加花状态下，正拍军鼓叠加 snare_layback_beats，幽灵军鼓叠加 50% snare_layback_beats */
    double pocket_off = (!is_fill && piece == DRUM_SNARE) ? contract.snare_layback_beats
                      : (!is_fill && piece == DRUM_GHOST_SNARE) ? (contract.snare_layback_beats * 0.5)
                      : 0.0;
    double in_bar = CLAMP(warp_by_groove(straight_beat_in_bar, false, contract) + pocket_off, 0.0, 3.96);
    DrumEvent ev = {
        .bar            = bar_idx + 1,
        .beat_in_bar    = in_bar,
        .piece          = piece,
        .start_beat     = bar_idx * 4.0 + in_bar,
        .duration_beats = dur,
        .velocity       = CLAMP(vel, 24, 124),
        .is_fill        = is_fill
    };
    return drum_array_push(out, ev);
}

/* ---- 11. 鼓轨主生成函数 (支持任意小节数、开关鼓、开关4小节加花、控制幽灵音密度) ---- */
static inline bool apply_groove_drum_kit(
    GrooveFormId groove_form,
    int total_bars,
    bool drums_enabled,       /* Pianosong 等需纯钢琴时传 false，直接返回空鼓轨 */
    bool drum_fill_enabled,   /* true = 每4小节及末小节第4拍自动触发过门加花 + 次小节首拍 Crash */
    double ornament_prob,     /* [0.0 .. 1.0]，>= 0.25 时激活幽灵军鼓 Ghost Notes */
    DrumArray *out
) {
    if (!drums_enabled) return true;
    size_t idx = (size_t)CLAMP((int)groove_form, 0, GROOVE_FORM_COUNT - 1);
    const GrooveDrumKitEntry *kit = &GROOVE_DRUM_KITS[idx];
    GrooveContract contract = MASTER_GROOVE_CONTRACTS[idx];
    double var_amt = CLAMP(ornament_prob, 0.0, 1.0);

    for (int b = 0; b < total_bars; ++b) {
        bool is_fill = drum_fill_enabled && (((b + 1) % 4 == 0) || (b == total_bars - 1));
        bool prev_fill = drum_fill_enabled && b > 0 && (b % 4 == 0);
        uint16_t kick_mask = (b % 2 == 0) ? kit->kick_mask_a : kit->kick_mask_b;
        int fill_style = (kit->fill_preset + (b / 4)) % 3;

        /* 4小节加花后的新一轮首拍 (Bar 5, 9, 13...) 自动补一颗吊镲 Crash */
        if (prev_fill && !emit_drum_hit(out, contract, b, DRUM_CRASH, 0.0, 1.4, 74, false)) return false;

        for (int step = 0; step < 16; ++step) {
            uint16_t bit = (uint16_t)(1u << step);
            double beat = step * 0.25;
            /* 若当前是第4/8小节加花小节，第4拍 (beat >= 3.0, step 12..15) 让位给过门加花 */
            if (is_fill && beat >= 3.0) continue;

            /* 1) 踩镲 / 叮叮镲层：Open Hat 优先，其次按 hat_vel_curve[4] 赋予真人手腕轻重 */
            if ((kit->open_hat_mask & bit) &&
                !emit_drum_hit(out, contract, b, DRUM_OPEN_HAT, beat, 0.34, 68, false)) return false;
            else if (kit->hat_mask & bit) {
                int sub_idx = (step % 4 == 0) ? 0 : (step % 4 == 2) ? 1 : (step % 4 == 1) ? 2 : 3;
                int hat_vel = (int)contract.hat_vel_curve[sub_idx];
                /* Jazz Swing 在第 2、4 拍 (step 4, 12) 叠加左脚踏板镲 Chick (+8) */
                if (groove_form == GROOVE_FORM_JAZZ && (step == 4 || step == 12)) hat_vel += 8;
                if (!emit_drum_hit(out, contract, b, DRUM_CLOSED_HAT, beat, 0.16, hat_vel, false)) return false;
            }

            /* 2) 底鼓层：首拍重锚点 (108)，2&/3& 核心推进 (100)，其余16分切分 (90)；Jazz 用 Feathered 轻底鼓 (82/68) */
            if (kick_mask & bit) {
                int kick_vel = (groove_form == GROOVE_FORM_JAZZ)
                    ? (step == 0 ? 82 : 68)
                    : (step == 0 ? 108 : (step == 6 || step == 10 ? 100 : 90));
                if (!emit_drum_hit(out, contract, b, DRUM_KICK, beat, 0.38, kick_vel, false)) return false;
            }

            /* 3) 军鼓与幽灵音层：自动在 emit_drum_hit 内叠加 snare_layback_beats */
            if (kit->snare_mask & bit) {
                int snare_vel = (groove_form == GROOVE_FORM_PIANOSONG || groove_form == GROOVE_FORM_JAZZ_BOSSA)
                    ? 84
                    : ((step == 12 || step == 8) ? 105 : 100);
                if (!emit_drum_hit(out, contract, b, DRUM_SNARE, beat, 0.32, snare_vel, false)) return false;
            } else if (var_amt >= 0.25 && (kit->ghost_mask & bit) &&
                !emit_drum_hit(out, contract, b, DRUM_GHOST_SNARE, beat, 0.14, 42, false)) return false;
        }

        /* 4) 第4/8小节末拍 (3.00 .. 3.75 拍) 过门加花 (3套鼓手加花轮换) */
        if (is_fill) {
            if (fill_style == 0) {
                /* 预设0：军鼓切分滚奏过门 (Snare -> Ghost -> Snare -> Snare Accent) */
                if (!emit_drum_hit(out, contract, b, DRUM_SNARE,       3.00, 0.28, 108, true) ||
                    !emit_drum_hit(out, contract, b, DRUM_GHOST_SNARE, 3.25, 0.16,  56, true) ||
                    !emit_drum_hit(out, contract, b, DRUM_SNARE,       3.50, 0.24,  98, true) ||
                    !emit_drum_hit(out, contract, b, DRUM_SNARE,       3.75, 0.22, 112, true)) return false;
            } else if (fill_style == 1) {
                /* 预设1：军鼓 + 高低嗵鼓下行 + 4a 底鼓顶拍 (Snare -> Hi-Tom -> Mid-Tom -> Kick Pickup) */
                if (!emit_drum_hit(out, contract, b, DRUM_SNARE,   3.00, 0.28, 106, true) ||
                    !emit_drum_hit(out, contract, b, DRUM_TOM_HI,  3.25, 0.26,  92, true) ||
                    !emit_drum_hit(out, contract, b, DRUM_TOM_MID, 3.50, 0.26,  96, true) ||
                    !emit_drum_hit(out, contract, b, DRUM_KICK,    3.75, 0.24,  96, true)) return false;
            } else {
                /* 预设2：军鼓 + 3&/4a 双底鼓推进 + 4a 开镲呼吸 */
                if (!emit_drum_hit(out, contract, b, DRUM_SNARE,    3.00, 0.32, 112, true) ||
                    !emit_drum_hit(out, contract, b, DRUM_KICK,     3.50, 0.26, 100, true) ||
                    !emit_drum_hit(out, contract, b, DRUM_KICK,     3.75, 0.24, 104, true) ||
                    !emit_drum_hit(out, contract, b, DRUM_OPEN_HAT, 3.75, 0.28,  76, true)) return false;
            }
        }
    }
    return true;
}

#endif /* AURAFLOW_GROOVE_DRUM_ENGINE_H */
```

---

## 四、`GrooveContract` 与 `GrooveDrumKit` 的四层配合机制

整套鼓引擎由 **“静态 16 步位掩码（决定打哪一步）”** 与 **“律动契约 `GrooveContract`（决定怎么变形、怎么发力）”** 两张表协同驱动，分 4 步完成：

### 1. 第一步：A/B 双小节底鼓掩码（构建 2 小节呼吸单元）
- 16-bit 整数的 `bit 0..15` 对应 1 小节内的 16 个 16 分音符格点（`step = 0..15`，直拍位置 `beat = step * 0.25`）。
- 奇数小节（Bar 1, 3, 5...）读取 `kit->kick_mask_a`，偶数小节（Bar 2, 4, 6...）读取 `kit->kick_mask_b`：
  - 例如 **`GROOVE_FORM_BOOMBAP` (`GK-00`)**：
    - Bar A (`0x0441` = bits `0, 6, 10`)：底鼓打在 **`1` (`0.00`)、`2&` (`1.50`)、`3&` (`2.50`)**；
    - Bar B (`0x0509` = bits `0, 3, 8, 10`)：底鼓打在 **`1` (`0.00`)、`1a` (`0.75`)、`3` (`2.00`)、`3&` (`2.50`)**，在偶数小节多出一颗 `1a -> 3` 的切分回应。
  - 例如 **`GROOVE_FORM_RNB` (`GK-04`)**：
    - Bar A (`0x0409` = bits `0, 3, 10`)：底鼓打在 **`1` (`0.00`)、`1a` (`0.75`)、`3&` (`2.50`)**；
    - Bar B (`0x0809` = bits `0, 3, 11`)：第二小节把 `3&` 推迟半个 16 分音符到 **`3a` (`2.75`)**，制造 Neo-Soul 经典的跨拍拖拽感。

### 2. 第二步：`warp_by_groove()` 施加摇摆网格变形
- 当某一步 `step` 的掩码位为 `1` 时，先把直拍 `beat = step * 0.25` 送入 `warp_by_groove(beat, false, contract)`：
  - 若 `contract.grid == GROOVE_EIGHTH`（如 Boom Bap `0.62`、Jazz `0.6667`、Lo-Fi Halftime `0.54`）：
    - 正拍（`0.0, 1.0, 2.0, 3.0`）保持原位；
    - 8 分反拍 `&`（`0.5, 1.5, 2.5, 3.5`）被推迟到 **`whole + swing_ratio`**（如 Boom Bap 的 `1.5` 变为 **`1.6200` 拍**，Jazz 的 `1.5` 变为 **`1.6667` 拍**）；
    - 16 分 `e`（`0.25`）与 `a`（`0.75`）按分段线性插值落在前后半拍中间（如 Boom Bap 的 `0.75` (`1a`) 变为 `0.62 + 0.5 * (1 - 0.62) = 0.8100` 拍）。
  - 若 `contract.grid == GROOVE_SIXTEENTH`（如 R&B `0.58`、Cinematic `0.53`）：
    - 所有 8 分音符（`0.0, 0.5, 1.0, 1.5...`）全部保持在正网格点；
    - 只有 16 分反拍 `e` (`0.25`) 和 `a` (`0.75`) 被推迟到 **`cell * 0.5 + 0.5 * swing_ratio`**（如 R&B 的 `0.75` (`1a`) 变为 `0.5 + 0.5 * 0.58 = 0.7900` 拍）。

### 3. 第三步：叠加真人鼓手手腕动态（`hat_vel_curve` + `snare_layback_beats`）
- **踩镲四态力度**：根据 `step % 4` 从 `contract.hat_vel_curve[4]` 取力度：
  - `step % 4 == 0`（每拍正拍 `1, 2, 3, 4`）取 `hat_vel_curve[0]`（手腕重落，如 `74~78`）；
  - `step % 4 == 2`（8 分反拍 `&`）取 `hat_vel_curve[1]`（手腕上挑，如 `52~62`）；
  - `step % 4 == 1`（16 分 `e`）取 `hat_vel_curve[2]`（最弱过渡音，如 `42~48`）；
  - `step % 4 == 3`（16 分 `a`）取 `hat_vel_curve[3]`（引向下一拍的微推音，如 `48~58`）。
- **军鼓 Backbeat 口袋后仰**：在 `warp_by_groove()` 算出摇摆位置**之后**，`emit_drum_hit()` 对主军鼓额外加上 `contract.snare_layback_beats`（例如 Boom Bap 第 2 拍军鼓落在 **`1.0080` 拍**，R&B 第 2 拍军鼓落在 **`1.0140` 拍**），而底鼓和踩镲保持在 `1.0000` 拍，从而形成真人鼓手“底鼓在前、军鼓微靠后”的立体口袋（Pocket）。

### 4. 第四步：4 小节循环接缝（Turnaround Fill + 次循环首拍 Crash）
- 当 `drum_fill_enabled == true` 时：
  - 每逢第 4、8 小节（`(b + 1) % 4 == 0` 或末小节），小节内前 3 拍（`0.00 ~ 2.75`）照常打律动，**第 4 拍（`beat >= 3.00`，即 `step 12..15`）自动清空常规鼓点**，改由 `fill_style` (`0/1/2`) 在 `3.00, 3.25, 3.50, 3.75` 注入 4 颗过门加花音（标记 `is_fill = true`）。
  - 紧接着进入下一轮循环的第 1 小节（如 Bar 5 首拍 `0.0000`）时，`prev_fill` 触发一颗 **`DRUM_CRASH`（GM MIDI 49，持时 `1.40` 拍，力度 `74`）**，与首拍底鼓 (`DRUM_KICK`, 力度 `108`) 同时落下，形成完整的段落接缝。

---

## 五、示范逐拍事件表：以 `GROOVE_FORM_BOOMBAP` (`GK-00`, 参考速度 86 BPM) 连续 2 小节为例

- **拍号**：`4/4` | **单小节长度**：`4.0` 拍 | **2 小节 A/B 完整鼓循环长度**：`8.0` 拍
- **网格参数**：`grid = GROOVE_EIGHTH`, `swing_ratio = 0.62`, `snare_layback_beats = +0.008` 拍

| 小节 (Bar) | 16分步 `step` (直拍名) | 直拍坐标 `straight` | **实际输出拍 `beat_in_bar` (全局 `start_beat`)** | 鼓件枚举 `DrumPiece` | GM MIDI 音高 | 持时 `dur` (拍) | 力度 `vel` | 合奏与律动说明 |
| :---: | :---: | :---: | :---: | :--- | :---: | :---: | :---: | :--- |
| **Bar 1 (A)** | `step 0` (`1`) | `0.00` | **`0.0000`** (`0.0000`) | `DRUM_CLOSED_HAT` | **42** | `0.16` | `78` | 循环头首拍：重音闭镲 + 重音底鼓**同时齐奏** |
| **Bar 1 (A)** | `step 0` (`1`) | `0.00` | **`0.0000`** (`0.0000`) | `DRUM_KICK` | **36** | `0.38` | `108` | 首拍主底鼓锚点（Bass 声部锁死此点） |
| **Bar 1 (A)** | `step 2` (`1&`) | `0.50` | **`0.6200`** (`0.6200`) | `DRUM_CLOSED_HAT` | **42** | `0.16` | `52` | 62% 摇摆反拍轻闭镲 |
| **Bar 1 (A)** | `step 4` (`2`) | `1.00` | **`1.0000`** (`1.0000`) | `DRUM_CLOSED_HAT` | **42** | `0.16` | `78` | 第 2 拍正拍重音闭镲（准点落在 `1.0000`） |
| **Bar 1 (A)** | `step 4` (`2`) | `1.00` | **`1.0080`** (`1.0080`) | `DRUM_SNARE` | **38** | `0.32` | `100` | **Backbeat 军鼓刻意比闭镲滞后 `+0.008` 拍（~5.6ms @86BPM）** |
| **Bar 1 (A)** | `step 6` (`2&`) | `1.50` | **`1.6200`** (`1.6200`) | `DRUM_CLOSED_HAT` | **42** | `0.16` | `52` | `2&` 摇摆反拍闭镲 + 切分底鼓**同时齐奏** |
| **Bar 1 (A)** | `step 6` (`2&`) | `1.50` | **`1.6200`** (`1.6200`) | `DRUM_KICK` | **36** | `0.38` | `100` | **`2&` 核心切分底鼓锚点**（Bass 与 Comp 切分锁死此点） |
| **Bar 1 (A)** | `step 7` (`2a`) | `1.75` | **`1.8140`** (`1.8140`) | `DRUM_GHOST_SNARE` | **37** | `0.14` | `42` | 16分幽灵军鼓（62% 摇摆 `1.8100` + `0.0040` 半后仰 = `1.8140`） |
| **Bar 1 (A)** | `step 8` (`3`) | `2.00` | **`2.0000`** (`2.0000`) | `DRUM_CLOSED_HAT` | **42** | `0.16` | `78` | 第 3 拍正拍**底鼓刻意留空**，只打闭镲，腾出呼吸感 |
| **Bar 1 (A)** | `step 10` (`3&`) | `2.50` | **`2.6200`** (`2.6200`) | `DRUM_CLOSED_HAT` | **42** | `0.16` | `52` | `3&` 摇摆反拍闭镲 + 切分底鼓**同时齐奏** |
| **Bar 1 (A)** | `step 10` (`3&`) | `2.50` | **`2.6200`** (`2.6200`) | `DRUM_KICK` | **36** | `0.38` | `100` | **`3&` 第二切分底鼓锚点** |
| **Bar 1 (A)** | `step 12` (`4`) | `3.00` | **`3.0000`** (`3.0000`) | `DRUM_CLOSED_HAT` | **42** | `0.16` | `78` | 第 4 拍正拍闭镲 |
| **Bar 1 (A)** | `step 12` (`4`) | `3.00` | **`3.0080`** (`3.0080`) | `DRUM_SNARE` | **38** | `0.32` | `105` | **第 4 拍 Backbeat 军鼓（力度微增至 105，滞后 `+0.008` 拍）** |
| **Bar 1 (A)** | `step 14` (`4&`) | `3.50` | **`3.6200`** (`3.6200`) | `DRUM_OPEN_HAT` | **46** | `0.34` | `68` | **`4&` 开镲叹息（Open Hi-Hat）**，引向 Bar 2 |
| **Bar 1 (A)** | `step 15` (`4a`) | `3.75` | **`3.8140`** (`3.8140`) | `DRUM_GHOST_SNARE` | **37** | `0.14` | `42` | 小节尾弱起幽灵军鼓，把律动推入 Bar 2 首拍 |
| **Bar 2 (B)** | `step 0` (`1`) | `0.00` | **`0.0000`** (`4.0000`) | `DRUM_CLOSED_HAT` + `DRUM_KICK` | **42 / 36** | `0.16 / 0.38` | `78 / 108` | **接缝点**：Bar 1 末尾 `3.8140` 幽灵军鼓直接落入 Bar 2 首拍重音底鼓 |
| **Bar 2 (B)** | `step 2` (`1&`) | `0.50` | **`0.6200`** (`4.6200`) | `DRUM_CLOSED_HAT` | **42** | `0.16` | `52` | `1&` 摇摆反拍闭镲 |
| **Bar 2 (B)** | `step 3` (`1a`) | `0.75` | **`0.8100`** (`4.8100`) | `DRUM_KICK` | **36** | `0.38` | `90` | **偶数小节专属变奏**：第 2 拍前的 `1a` 16分底鼓顶拍 |
| **Bar 2 (B)** | `step 4` (`2`) | `1.00` | **`1.0000 / 1.0080`** (`5.0000 / 5.0080`) | `DRUM_CLOSED_HAT` + `DRUM_SNARE` | **42 / 38** | `0.16 / 0.32` | `78 / 100` | 闭镲准点 + 军鼓 `+0.008` 拍后仰 |
| **Bar 2 (B)** | `step 6` (`2&`) | `1.50` | **`1.6200`** (`5.6200`) | `DRUM_CLOSED_HAT` | **42** | `0.16` | `52` | Bar 2 的 `2&` 底鼓留空，改在正第 3 拍落底鼓 |
| **Bar 2 (B)** | `step 7` (`2a`) | `1.75` | **`1.8140`** (`5.8140`) | `DRUM_GHOST_SNARE` | **37** | `0.14` | `42` | `2a` 幽灵军鼓引向第 3 拍底鼓 |
| **Bar 2 (B)** | `step 8` (`3`) | `2.00` | **`2.0000`** (`6.0000`) | `DRUM_CLOSED_HAT` + `DRUM_KICK` | **42 / 36** | `0.16 / 0.38` | `78 / 90` | **偶数小节第 3 拍正拍底鼓** + 闭镲 |
| **Bar 2 (B)** | `step 10` (`3&`) | `2.50` | **`2.6200`** (`6.6200`) | `DRUM_CLOSED_HAT` + `DRUM_KICK` | **42 / 36** | `0.16 / 0.38` | `52 / 100` | `3&` 连踩推进底鼓 (`2.00 -> 2.62`) |
| **Bar 2 (B)** | `step 12` (`4`) | `3.00` | **`3.0000 / 3.0080`** (`7.0000 / 7.0080`) | `DRUM_CLOSED_HAT` + `DRUM_SNARE` | **42 / 38** | `0.16 / 0.32` | `78 / 105` | 第 4 拍重音军鼓 |
| **Bar 2 (B)** | `step 14` (`4&`) | `3.50` | **`3.6200`** (`7.6200`) | `DRUM_OPEN_HAT` | **46** | `0.34` | `68` | `4&` 开镲呼吸 |
| **Bar 2 (B)** | `step 15` (`4a`) | `3.75` | **`3.8140`** (`7.8140`) | `DRUM_GHOST_SNARE` | **37** | `0.14` | `42` | 尾拍弱起幽灵音，无缝接回下一轮 Bar 1 (`0.0000`) |
