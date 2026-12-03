import {
  DrumPiece,
  GeneratorConfig,
  GrooveAuditionTextureId,
  GrooveModeId,
  TemplateId,
} from './types';
import {
  ALL_20_GROOVE_DRUM_KITS,
  GROOVE_MODE_META,
} from './corpus100';
import { AUDITION_TEXTURE_META } from './pianoCompPrimitives';

const PIECE_TO_C_ENUM: Record<DrumPiece, string> = {
  kick: 'DRUM_KICK',
  snare: 'DRUM_SNARE',
  ghost_snare: 'DRUM_GHOST_SNARE',
  clap: 'DRUM_CLAP',
  closed_hat: 'DRUM_CLOSED_HAT',
  open_hat: 'DRUM_OPEN_HAT',
  shaker: 'DRUM_SHAKER',
  ride: 'DRUM_RIDE',
  ride_bell: 'DRUM_RIDE_BELL',
  pedal_hat: 'DRUM_PEDAL_HAT',
  brush_tap: 'DRUM_BRUSH_TAP',
  brush_swirl: 'DRUM_BRUSH_SWIRL',
  tom_low: 'DRUM_TOM_LOW',
  tom_hi: 'DRUM_TOM_HI',
  tom_mid: 'DRUM_TOM_MID',
  crash: 'DRUM_CRASH',
};

const C17_GROOVE_DRUM_KIT_ROWS = ALL_20_GROOVE_DRUM_KITS.map((d) => {
  return `    /* ${d.code}: ${d.name} */\n    [${d.id}] = { ${d.id}u, ${d.variant}u, 0x${d.kickMaskA
    .toString(16)
    .padStart(4, '0')}u, 0x${d.kickMaskB
    .toString(16)
    .padStart(4, '0')}u, 0x${d.bass_follow_mask
    .toString(16)
    .padStart(4, '0')}u, 0x${d.bass_follow_mask_a
    .toString(16)
    .padStart(4, '0')}u, 0x${d.bass_follow_mask_b
    .toString(16)
    .padStart(4, '0')}u, 0x${d.drum_only_kick_mask
    .toString(16)
    .padStart(4, '0')}u, 0x${d.drum_only_kick_mask_a
    .toString(16)
    .padStart(4, '0')}u, 0x${d.drum_only_kick_mask_b
    .toString(16)
    .padStart(4, '0')}u, 0x${d.snareMask
    .toString(16)
    .padStart(4, '0')}u, 0x${d.ghostMask
    .toString(16)
    .padStart(4, '0')}u, 0x${d.hatMask
    .toString(16)
    .padStart(4, '0')}u, 0x${d.openHatMask
    .toString(16)
    .padStart(4, '0')}u, 0x${d.pedalHatMask
    .toString(16)
    .padStart(4, '0')}u, ${PIECE_TO_C_ENUM[d.topPiece]}, ${PIECE_TO_C_ENUM[d.openTopPiece]}, ${PIECE_TO_C_ENUM[d.snarePiece]}, ${PIECE_TO_C_ENUM[d.ghostPiece]}, ${d.fillPreset}u, ${d.requiresBrushKitPc40 ? 1 : 0}u }`;
}).join(',\n');

export const GNU_C17_HEADER_CODE = `/* harmony_engine.h — GNU C17 (ISO C17 + GNU Extensions) Algorithmic Harmony & ESP32-S3 Corpus Engine
 * Target: ESP32-S3 (ESP-IDF / Xtensa LX7) & Host GCC (-std=gnu17)
 * Compile with: gcc -std=gnu17 -O2 -Wall -Wextra main.c -lm -o harmony_gen
 */
#ifndef HARMONY_ENGINE_H
#define HARMONY_ENGINE_H

#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* ---- GNU C17 & ESP32-S3 Flash (.rodata) Attributes ---- */
#define likely(x)        __builtin_expect(!!(x), 1)
#define unlikely(x)      __builtin_expect(!!(x), 0)
#define ATTR_CONST       __attribute__((const))
#define ATTR_PURE        __attribute__((pure))
#define ATTR_WARN_UNUSED __attribute__((warn_unused_result))
#define ATTR_CLEANUP(fn) __attribute__((cleanup(fn)))
#if defined(ESP_PLATFORM)
#define ESP_RODATA       __attribute__((section(".rodata.corpus")))
#else
#define ESP_RODATA
#endif

#define ESP32_CLOCK_PPQN       96u
#define ESP32_TICKS_PER_BAR    384u
#define AUDITION_TEXTURE_COUNT 2u
#define GROOVE_DRUM_KIT_COUNT  20u

/* GNU C statement expressions + __auto_type prevent double-evaluation bugs */
#define CLAMP(val, lo, hi) ({               \\
    __auto_type _v  = (val);                \\
    __auto_type _lo = (lo);                 \\
    __auto_type _hi = (hi);                 \\
    _v < _lo ? _lo : (_v > _hi ? _hi : _v); \\
})

#define ABS_VAL(x) ({ __auto_type _x = (x); _x < 0 ? -_x : _x; })

typedef enum {
    /* 7 Pure 4-Bar Loops (16 Beats) */
    TPL_LYRICAL_1645 = 0,
    TPL_POT_4BAR,
    TPL_SPOT_4BAR,
    TPL_STRAIGHT_251_4BAR,
    TPL_LADY_BIRD_TURNAROUND,
    TPL_BACKDOOR_CADENCE,
    TPL_MINOR_CESH_4BAR,
    /* 18 Complete 8-Bar Progressions (32 Beats = Brick A + Brick B) */
    TPL_ROYAL_ROAD_4536251,
    TPL_CANON_STEPWISE,
    TPL_JAZZ_II_V_I,
    TPL_AUTUMN_LEAVES,
    TPL_TAKE_A_TRAIN,
    TPL_BLUE_BOSSA,
    TPL_ALL_THE_THINGS,
    TPL_COLTRANE_CHANGES,
    TPL_RHYTHM_CHANGES_A,
    TPL_RHYTHM_CHANGES_B,
    TPL_MINOR_BLUES_SAD,
    TPL_BOSSA_GIRL_IPANEMA,
    TPL_STARLIGHT_BRICK,
    TPL_PENNIES_TURNAROUND,
    TPL_NEO_SOUL_CHROMATIC,
    TPL_ANDALUSIAN_EPIC,
    TPL_MODAL_DORIAN_SO_WHAT,
    TPL_GOSPEL_PLAGAL_WALK,
    /* 2 Extended Square Forms (12-Bar & 32-Bar) */
    TPL_JAZZ_BLUES_12BAR,
    TPL_NESTED_CANON_ROYAL,
    TEMPLATE_COUNT
} TemplateKind;

typedef enum {
    AUDITION_PULSE = 0,
    AUDITION_COMP  = 1
} AuditionTextureId;

typedef enum {
    CAT_DIATONIC = 0,
    CAT_SECONDARY_DOMINANT,
    CAT_MODAL_INTERCHANGE,
    CAT_PASSING_CHROMATIC
} ChordCategory;

typedef enum {
    GROOVE_FORM_BOOMBAP = 0,
    GROOVE_FORM_LOFI_HALFTIME,
    GROOVE_FORM_JAZZ,
    GROOVE_FORM_JAZZ_BOSSA,
    GROOVE_FORM_RNB,
    GROOVE_FORM_RNB_HALFTIME,
    GROOVE_FORM_POP,
    GROOVE_FORM_POP_16TH_BALLAD,
    GROOVE_FORM_PIANOSONG,
    GROOVE_FORM_PIANOSONG_CINEMATIC,
    GROOVE_FORM_COUNT
} GrooveFormId;

typedef enum {
    GROOVE_EIGHTH = 0,
    GROOVE_SIXTEENTH
} GrooveGridMode;

typedef enum {
    BASS_FEEL_KICK_LOCK = 0,
    BASS_FEEL_WALKING_4,
    BASS_FEEL_TWO_FEEL,
    BASS_FEEL_ROOT_5_PULSE,
    BASS_FEEL_PEDAL_BALLAD
} BassFeelMode;

typedef enum {
    FILL_LOFI_CHOP_2_4 = 0,
    FILL_LOFI_HALFTIME_DROP,
    FILL_JAZZ_4FEEL_COMP,
    FILL_JAZZ_2FEEL_BRUSH,
    FILL_RNB_LINEAR_POCKET,
    FILL_RNB_HALFTIME_SWELL,
    FILL_POP_8TH_TOM,
    FILL_POP_16TH_LINEAR,
    FILL_PIANO_NEGATIVE_SPACE
} FillArchetypeId;

typedef enum {
    COMP_FILL_CLEAR_BEAT4 = 0,
    COMP_FILL_SOLO_PIANO_TURNAROUND
} CompFillAction;

typedef enum {
    COMP_ARTIC_ROLLED_RHODES_CHOP = 0,
    COMP_ARTIC_RAINDROP_BELL_SPREAD,
    COMP_ARTIC_CHARLESTON_STACCATO,
    COMP_ARTIC_ROOTLESS_CONVERSATIONAL,
    COMP_ARTIC_GRACE_CLUSTER_POCKET,
    COMP_ARTIC_GOSPEL_DYAD_BREATH,
    COMP_ARTIC_SYNCOPATED_STUDIO_PUSH,
    COMP_ARTIC_BROKEN_BALLAD_WAVE,
    COMP_ARTIC_CANTABILE_ARPEGGIO_BREATH,
    COMP_ARTIC_MINIMALIST_OSTINATO
} CompArticulationMode;

typedef enum {
    PIANO_FILL_LOFI_BELL_4A = 0,
    PIANO_FILL_LOFI_RAIN_DROP,
    PIANO_FILL_JAZZ_RED_GARLAND_PUSH,
    PIANO_FILL_JAZZ_2FEEL_WHISPER,
    PIANO_FILL_NEOSOUL_GRACE_RUN,
    PIANO_FILL_GOSPEL_DYAD_WALK,
    PIANO_FILL_POP_OCTAVE_PICKUP,
    PIANO_FILL_POP_16TH_ASCEND,
    PIANO_FILL_HISAISHI_CASCADE,
    PIANO_FILL_SHINKAI_SPARKLE
} PianoFillArchetypeId;

typedef struct {
    GrooveGridMode grid;
    double swing_ratio;     /* 0.50=straight, 0.56=Slow Jam/R&B 16th, 0.59=Boom Bap 16th, 0.64=Jazz 8th triplet */
    double rh_layback_beats;
    double snare_layback_beats;
    double hat_offset_beats;
    double bass_pocket_offset_beats;
    uint8_t piano_program;  /* 0=Grand Piano, 4=Rhodes EP, 5=DX EP */
    bool requires_brush_kit_pc40;
    uint8_t hat_vel_curve[4];
    const char *label;
    BassFeelMode bass_feel;
    uint16_t bass_follow_mask;
    uint16_t bass_follow_mask_a;
    uint16_t bass_follow_mask_b;
    uint16_t drum_only_kick_mask;
    uint16_t drum_only_kick_mask_a;
    uint16_t drum_only_kick_mask_b;
    uint8_t bass_a_count;
    double bass_anchors_a[4];
    uint8_t bass_b_count;
    double bass_anchors_b[4];
    bool has_bass_pickup;
    double bass_pickup_beat;
    uint8_t comp_a_count;
    double comp_pocket_a[4];
    uint8_t comp_b_count;
    double comp_pocket_b[4];
    CompArticulationMode comp_articulation;
    double comp_roll_spread_beats;
    PianoFillArchetypeId piano_fill_archetype;
    double comp_mid_fill_bar2_beat;
    FillArchetypeId fill_archetype;
    double fill_start_beat;
    CompFillAction comp_fill_action;
} GrooveContract;

/* Module 1: Unified ESP32-S3 Master Clock Bus (96 PPQN / 384 Ticks per 4/4 Bar) */
typedef struct {
    uint16_t ppqn;
    uint16_t ticks_per_bar;
    uint32_t us_per_tick;   /* esp_timer_start_periodic() interval in microseconds */
    double   tempo_bpm;
    GrooveContract contract;
} MasterClockBus;

/* Module 2: Decoupled Harmony Read-Only Bus Interface (HarmonyContextFrame) */
typedef struct {
    int bar;
    double beat_start;
    double duration_beats;
    int root_pc;
    int bass_pc;
    int bass_midi;
    int fifth_midi;
    int upper1_midi;
    int upper2_midi;
    int wide_tenth_midi;
    int inner_guide_midi;
    int approach_bass_midi;
    int passing_upper_midi;
    int delta_bass_semitones;
    bool is_turnaround;
    bool is_final;
    bool ends_on_drum_fill;
} HarmonyContextFrame;

/* Module 3: 20 Authentic Drummer Kits (10 Grooves x 2 Contrasting Drummer Archetypes) in ESP32-S3 Flash (.rodata) */
typedef struct {
    uint8_t  id;
    uint8_t  variant;
    uint16_t kick_mask_a;
    uint16_t kick_mask_b;
    uint16_t bass_follow_mask;
    uint16_t bass_follow_mask_a;
    uint16_t bass_follow_mask_b;
    uint16_t drum_only_kick_mask;
    uint16_t drum_only_kick_mask_a;
    uint16_t drum_only_kick_mask_b;
    uint16_t snare_mask;
    uint16_t ghost_mask;
    uint16_t hat_mask;
    uint16_t open_hat_mask;
    uint16_t pedal_hat_mask;
    uint8_t  top_piece;
    uint8_t  open_top_piece;
    uint8_t  snare_piece;
    uint8_t  ghost_piece;
    uint8_t  fill_preset;
    uint8_t  requires_brush_kit_pc40; /* 1 => Send Ch10 Program Change 40 (GM Brush Kit) on DREAM SAM5504 */
} GrooveDrumKitEntry;

#define MAX_INTERVALS 6

/* Single-Source Chord Quality Contract Registry (Tonal.js / MMA / Impro-Visor style) */
typedef enum {
    QUAL_MAJ = 0,
    QUAL_MIN,
    QUAL_ADD9,
    QUAL_ADD9_PAREN,
    QUAL_MAJ7,
    QUAL_MAJ9,
    QUAL_MAJ9_SH11,
    QUAL_M7,
    QUAL_M9,
    QUAL_M11,
    QUAL_M6,
    QUAL_M6_9,
    QUAL_M_MAJ7,
    QUAL_M7B5,
    QUAL_DIM7,
    QUAL_DOM7,
    QUAL_DOM9,
    QUAL_DOM13,
    QUAL_DOM7_13,
    QUAL_DOM7SUS4,
    QUAL_DOM9SUS4,
    QUAL_DOM6_9,
    QUAL_DOM7B9,
    QUAL_DOM9_SH11,
    QUAL_DOM9_B13,
    QUAL_DOM7_ALT,
    QUAL_COUNT
} ChordQualityId;

typedef struct {
    const char *suffix;
    uint8_t     interval_count;
    int8_t      intervals[MAX_INTERVALS];
} ChordQualityContractSpec;

static const ChordQualityContractSpec ESP_RODATA CHORD_QUALITY_REGISTRY[QUAL_COUNT] = {
    [QUAL_MAJ]        = { "",          3, { 0, 4, 7, 0, 0, 0 } },
    [QUAL_MIN]        = { "m",         3, { 0, 3, 7, 0, 0, 0 } },
    [QUAL_ADD9]       = { "add9",      4, { 0, 4, 7, 14, 0, 0 } },
    [QUAL_ADD9_PAREN] = { "(add9)",    4, { 0, 4, 7, 14, 0, 0 } },
    [QUAL_MAJ7]       = { "maj7",      4, { 0, 4, 7, 11, 0, 0 } },
    [QUAL_MAJ9]       = { "maj9",      5, { 0, 4, 7, 11, 14, 0 } },
    [QUAL_MAJ9_SH11]  = { "maj9(#11)", 6, { 0, 4, 7, 11, 14, 18 } },
    [QUAL_M7]         = { "m7",        4, { 0, 3, 7, 10, 0, 0 } },
    [QUAL_M9]         = { "m9",        5, { 0, 3, 7, 10, 14, 0 } },
    [QUAL_M11]        = { "m11",       6, { 0, 3, 7, 10, 14, 17 } },
    [QUAL_M6]         = { "m6",        4, { 0, 3, 7, 9, 0, 0 } },
    [QUAL_M6_9]       = { "m6(9)",     5, { 0, 3, 7, 9, 14, 0 } },
    [QUAL_M_MAJ7]     = { "m(maj7)",   4, { 0, 3, 7, 11, 0, 0 } },
    [QUAL_M7B5]       = { "m7(b5)",    4, { 0, 3, 6, 10, 0, 0 } },
    [QUAL_DIM7]       = { "dim7",      4, { 0, 3, 6, 9, 0, 0 } },
    [QUAL_DOM7]       = { "7",         4, { 0, 4, 7, 10, 0, 0 } },
    [QUAL_DOM9]       = { "9",         5, { 0, 4, 7, 10, 14, 0 } },
    [QUAL_DOM13]      = { "13",        5, { 0, 4, 10, 14, 21, 0 } },
    [QUAL_DOM7_13]    = { "7(13)",     5, { 0, 4, 7, 10, 21, 0 } },
    [QUAL_DOM7SUS4]   = { "7sus4",     4, { 0, 5, 7, 10, 0, 0 } },
    [QUAL_DOM9SUS4]   = { "9sus4",     5, { 0, 5, 7, 10, 14, 0 } },
    [QUAL_DOM6_9]     = { "6(9)",      5, { 0, 4, 7, 9, 14, 0 } },
    [QUAL_DOM7B9]     = { "7(b9)",     5, { 0, 4, 7, 10, 13, 0 } },
    [QUAL_DOM9_SH11]  = { "9(#11)",    5, { 0, 4, 10, 14, 18, 0 } },
    [QUAL_DOM9_B13]   = { "9(b13)",    5, { 0, 4, 10, 14, 20, 0 } },
    [QUAL_DOM7_ALT]   = { "7(#9,b13)", 5, { 0, 4, 10, 15, 20, 0 } }
};

/* C17 _Static_assert checks compile-time invariants & ESP32-S3 Flash budget */
_Static_assert(TEMPLATE_COUNT         == 27, "Expected 27 square 4/4 progression templates (4-bar, 8-bar, 12-bar, 32-bar)");
_Static_assert(QUAL_COUNT             == 26, "Expected 26 canonical chord quality contracts in CHORD_QUALITY_REGISTRY");
_Static_assert(GROOVE_FORM_COUNT      == 10, "Expected 10 master groove forms (5 styles x 2 grooves)");
_Static_assert(GROOVE_DRUM_KIT_COUNT  == 20, "Expected 20 authentic drummer kits (10 grooves x 2 variants)");
_Static_assert(AUDITION_TEXTURE_COUNT == 2,  "Expected 2 minimal Groove-audition piano textures");
_Static_assert(sizeof(GrooveDrumKitEntry) <= 36, "GrooveDrumKitEntry (with bass_follow_mask & drum_only_kick_mask) must stay compact for ESP32-S3 Flash");

typedef struct {
    int cycle_index;
    double duration_beats;
    int rel_root;
    int rel_bass;
    ChordQualityId quality_id;
    char quality[20];
    char roman[24];
    ChordCategory category;
    int intervals[MAX_INTERVALS];
    size_t interval_count;
    char mutation_note[96];
} ChordSpec;

typedef struct {
    int lh_notes[2]; /* Playable LH grip centered near C3 (5..9 semitones) */
    int rh_notes[4]; /* RH voices all remaining contract tones (3rd/7th/9th/11th/13th, <= Ab4 / MIDI 68) */
    size_t lh_count;
    size_t rh_count;
} WidePianoVoicing;

typedef struct {
    int midi_note;
    bool is_rh;
    double start_beat;
    double duration_beats;
    int velocity;
} PianoNoteEvent;

typedef enum {
    DRUM_KICK = 0,     /* GM MIDI 36: Acoustic Bass Drum */
    DRUM_SNARE,        /* GM MIDI 38: Acoustic Snare */
    DRUM_GHOST_SNARE,  /* GM MIDI 37: Side Stick / Rim Click / Ghost */
    DRUM_CLAP,         /* GM MIDI 39: Hand Clap */
    DRUM_CLOSED_HAT,   /* GM MIDI 42: Closed Hi-Hat */
    DRUM_OPEN_HAT,     /* GM MIDI 46: Open Hi-Hat */
    DRUM_SHAKER,       /* GM MIDI 70: Maracas / Shaker */
    DRUM_RIDE,         /* GM MIDI 51: Ride Cymbal 1 */
    DRUM_RIDE_BELL,    /* GM MIDI 53: Ride Bell */
    DRUM_PEDAL_HAT,    /* GM MIDI 44: Pedal Hi-Hat */
    DRUM_BRUSH_TAP,    /* GM MIDI 38 under Ch10 PC 40: Brush Tap */
    DRUM_BRUSH_SWIRL,  /* GM MIDI 40 under Ch10 PC 40: Brush Swirl */
    DRUM_TOM_LOW,      /* GM MIDI 45: Low Tom */
    DRUM_TOM_HI,       /* GM MIDI 48: Hi-Mid Tom */
    DRUM_TOM_MID,      /* GM MIDI 47: Low-Mid Tom */
    DRUM_CRASH         /* GM MIDI 49: Crash Cymbal 1 */
} DrumPiece;

ATTR_CONST static inline uint8_t gm_drum_midi_note(DrumPiece piece) {
    switch (piece) {
        case DRUM_KICK:        return 36u;
        case DRUM_SNARE:       return 38u;
        case DRUM_GHOST_SNARE: return 37u;
        case DRUM_CLAP:        return 39u;
        case DRUM_CLOSED_HAT:  return 42u;
        case DRUM_OPEN_HAT:    return 46u;
        case DRUM_SHAKER:      return 70u;
        case DRUM_RIDE:        return 51u;
        case DRUM_RIDE_BELL:   return 53u;
        case DRUM_PEDAL_HAT:   return 44u;
        case DRUM_BRUSH_TAP:   return 38u;
        case DRUM_BRUSH_SWIRL: return 40u;
        case DRUM_TOM_LOW:     return 45u;
        case DRUM_TOM_MID:     return 47u;
        case DRUM_TOM_HI:      return 48u;
        case DRUM_CRASH:       return 49u;
        default:               return 38u;
    }
}

typedef struct {
    int bar;
    double beat_in_bar;
    DrumPiece piece;
    double start_beat;
    double duration_beats;
    int velocity;
    bool is_fill;
} DrumEvent;

typedef struct {
    TemplateKind tpl;
    GrooveFormId groove_form;
    uint8_t drum_kit_variant; /* 0 = Variant A (Primary Pocket), 1 = Variant B (Contrasting Drummer Technique) */
    AuditionTextureId audition_texture;
    int key_root_pc; /* 0 = C Major */
    double tempo_bpm;
    double secondary_dominant_prob;
    double modal_interchange_prob;
    bool rhythmic_displacement;
    bool drums_enabled;
    bool drum_fill_enabled;
    uint32_t seed;
} GeneratorOptions;

/* ---- RAII-style Buffers using GNU __attribute__((cleanup)) ---- */
typedef struct {
    ChordSpec *items;
    size_t count;
    size_t capacity;
} ChordArray;

typedef struct {
    PianoNoteEvent *items;
    size_t count;
    size_t capacity;
} NoteArray;

typedef struct {
    DrumEvent *items;
    size_t count;
    size_t capacity;
} DrumArray;

static inline void chord_array_free(ChordArray *arr) {
    if (arr && arr->items) {
        free(arr->items);
        arr->items = NULL;
        arr->count = 0;
        arr->capacity = 0;
    }
}

static inline void note_array_free(NoteArray *arr) {
    if (arr && arr->items) {
        free(arr->items);
        arr->items = NULL;
        arr->count = 0;
        arr->capacity = 0;
    }
}

static inline void drum_array_free(DrumArray *arr) {
    if (arr && arr->items) {
        free(arr->items);
        arr->items = NULL;
        arr->count = 0;
        arr->capacity = 0;
    }
}

ATTR_WARN_UNUSED static inline bool chord_array_push(ChordArray *arr, ChordSpec item) {
    if (unlikely(arr->count >= arr->capacity)) {
        size_t next_cap = arr->capacity == 0 ? 16 : arr->capacity * 2;
        ChordSpec *next = (ChordSpec *)realloc(arr->items, next_cap * sizeof(ChordSpec));
        if (unlikely(!next)) return false;
        arr->items = next;
        arr->capacity = next_cap;
    }
    arr->items[arr->count++] = item;
    return true;
}

ATTR_WARN_UNUSED static inline bool note_array_push(NoteArray *arr, PianoNoteEvent item) {
    if (unlikely(arr->count >= arr->capacity)) {
        size_t next_cap = arr->capacity == 0 ? 64 : arr->capacity * 2;
        PianoNoteEvent *next = (PianoNoteEvent *)realloc(arr->items, next_cap * sizeof(PianoNoteEvent));
        if (unlikely(!next)) return false;
        arr->items = next;
        arr->capacity = next_cap;
    }
    arr->items[arr->count++] = item;
    return true;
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

/* ---- Deterministic Mulberry32 PRNG (identical to Web Audio JS engine) ---- */
typedef struct {
    uint32_t state;
} Mulberry32;

static inline double rng_next(Mulberry32 *rng) {
    rng->state += 0x6D2B79F5u;
    uint32_t t = rng->state;
    t = (t ^ (t >> 15)) * (t | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    return (double)(t ^ (t >> 14)) / 4294967296.0;
}

/* ---- C17 Designated Initializer Table for 10 Master Groove Contracts v3 (Reference MD Pocket Hierarchy) ---- */
static const GrooveContract MASTER_GROOVE_CONTRACTS[GROOVE_FORM_COUNT] = {
    [GROOVE_FORM_BOOMBAP]             = { GROOVE_SIXTEENTH, 0.59,  0.0250, 0.0292,  0.0208,  0.0125, 4u, false, { 78, 52, 46, 54 }, "59% 16th Dilla Boom Bap (+14t Snare / +10t Hat / +12t EP)", BASS_FEEL_KICK_LOCK,    0x0481u, 0x0481u, 0x0481u, 0x8000u, 0x0000u, 0x8000u, 3, { 0.0, 1.75, 2.5, 0.0 }, 3, { 0.0, 1.75, 2.5, 0.0 }, true,  3.75, 4, { 0.5, 1.5, 2.5, 3.5 },  4, { 0.5, 1.5, 2.5, 3.75 }, COMP_ARTIC_ROLLED_RHODES_CHOP,        0.032, PIANO_FILL_LOFI_BELL_4A,          3.75, FILL_LOFI_CHOP_2_4,        3.0, COMP_FILL_CLEAR_BEAT4 },
    [GROOVE_FORM_LOFI_HALFTIME]       = { GROOVE_SIXTEENTH, 0.57,  0.0312, 0.0375,  0.0250,  0.0167, 4u, false, { 68, 46, 42, 46 }, "57% 16th Chill Halftime (+18t Snare / +12t Hat / +15t EP)", BASS_FEEL_KICK_LOCK,    0x0401u, 0x0401u, 0x0401u, 0x4000u, 0x0000u, 0x4000u, 2, { 0.0, 2.5, 0.0, 0.0 },  2, { 0.0, 2.5, 0.0, 0.0 },  true,  3.50, 3, { 0.5, 1.5, 3.5, 0.0 },  2, { 1.5, 2.5, 0.0, 0.0 },  COMP_ARTIC_RAINDROP_BELL_SPREAD,      0.030, PIANO_FILL_LOFI_RAIN_DROP,        3.00, FILL_LOFI_HALFTIME_DROP,   3.0, COMP_FILL_CLEAR_BEAT4 },
    [GROOVE_FORM_JAZZ]                = { GROOVE_EIGHTH,    0.64,  0.0083, 0.0125, -0.0083, -0.0063, 0u, false, { 72, 62, 48, 56 }, "64% 8th Jazz Swing (-4t Ride / -3t Walking Bass / +4t Pno)", BASS_FEEL_WALKING_4,    0x1111u, 0x1111u, 0x1111u, 0x0000u, 0x0000u, 0x0000u, 4, { 0.0, 1.0, 2.0, 3.0 },  4, { 0.0, 1.0, 2.0, 3.0 },  true,  3.50, 3, { 0.5, 1.5, 3.5, 0.0 },  2, { 0.5, 2.5, 0.0, 0.0 },  COMP_ARTIC_CHARLESTON_STACCATO,       0.008, PIANO_FILL_JAZZ_RED_GARLAND_PUSH, 3.50, FILL_JAZZ_4FEEL_COMP,      3.0, COMP_FILL_CLEAR_BEAT4 },
    [GROOVE_FORM_JAZZ_BOSSA]          = { GROOVE_SIXTEENTH, 0.50,  0.0042, 0.0000,  0.0042,  0.0000, 0u, false, { 66, 52, 44, 48 }, "50% Straight 16th Bossa Nova (0/6/8/14 Surdo + Rim Clave)",  BASS_FEEL_TWO_FEEL,     0x4141u, 0x4141u, 0x4141u, 0x0000u, 0x0000u, 0x0000u, 4, { 0.0, 1.5, 2.0, 3.5 },  4, { 0.0, 1.5, 2.0, 3.5 },  true,  3.50, 4, { 0.0, 0.75, 1.5, 2.5 }, 3, { 0.0, 0.75, 2.5, 0.0 }, COMP_ARTIC_ROOTLESS_CONVERSATIONAL,   0.022, PIANO_FILL_JAZZ_2FEEL_WHISPER,    3.50, FILL_JAZZ_2FEEL_BRUSH,     3.0, COMP_FILL_CLEAR_BEAT4 },
    [GROOVE_FORM_RNB]                 = { GROOVE_SIXTEENTH, 0.56,  0.0208, 0.0292,  0.0167,  0.0125, 4u, false, { 74, 52, 44, 58 }, "56% 16th Neo-Soul (+14t Snare / +8t Hat / +10t Rhodes)",    BASS_FEEL_KICK_LOCK,    0x0481u, 0x0481u, 0x0481u, 0x4000u, 0x0000u, 0x4000u, 3, { 0.0, 1.75, 2.5, 0.0 }, 3, { 0.0, 1.75, 2.5, 0.0 }, true,  3.50, 4, { 0.75, 1.5, 2.5, 3.5 }, 3, { 0.75, 1.5, 2.75, 0.0 },COMP_ARTIC_GRACE_CLUSTER_POCKET,      0.026, PIANO_FILL_NEOSOUL_GRACE_RUN,     3.25, FILL_RNB_LINEAR_POCKET,    3.0, COMP_FILL_CLEAR_BEAT4 },
    [GROOVE_FORM_RNB_HALFTIME]        = { GROOVE_SIXTEENTH, 0.55,  0.0292, 0.0375,  0.0208,  0.0167, 5u, false, { 70, 50, 42, 52 }, "55% 16th Slow-Jam (+18t Snare / +14t DX EP / Fretless)",    BASS_FEEL_KICK_LOCK,    0x0401u, 0x0401u, 0x0401u, 0x4000u, 0x0000u, 0x4000u, 2, { 0.0, 2.5, 0.0, 0.0 },  2, { 0.0, 2.5, 0.0, 0.0 },  true,  3.50, 3, { 0.75, 1.5, 3.25, 0.0 },3, { 1.5, 2.75, 3.5, 0.0 }, COMP_ARTIC_GOSPEL_DYAD_BREATH,        0.028, PIANO_FILL_GOSPEL_DYAD_WALK,      3.25, FILL_RNB_HALFTIME_SWELL,   3.0, COMP_FILL_CLEAR_BEAT4 },
    [GROOVE_FORM_POP]                 = { GROOVE_EIGHTH,    0.50,  0.0042, 0.0042,  0.0000,  0.0000, 0u, false, { 74, 52, 46, 50 }, "50% Straight Modern Pop (+2t Snare & Piano / Crisp Grid)",  BASS_FEEL_ROOT_5_PULSE, 0x0441u, 0x0441u, 0x0441u, 0x0000u, 0x0000u, 0x0000u, 3, { 0.0, 1.5, 2.5, 0.0 },  3, { 0.0, 1.5, 2.5, 0.0 },  true,  3.50, 4, { 0.5, 1.5, 2.5, 3.5 },  3, { 0.5, 1.5, 2.5, 0.0 },  COMP_ARTIC_SYNCOPATED_STUDIO_PUSH,    0.014, PIANO_FILL_POP_OCTAVE_PICKUP,     3.00, FILL_POP_8TH_TOM,          3.0, COMP_FILL_CLEAR_BEAT4 },
    [GROOVE_FORM_POP_16TH_BALLAD]     = { GROOVE_SIXTEENTH, 0.50,  0.0104, 0.0125,  0.0042,  0.0042, 0u, false, { 76, 60, 44, 48 }, "50% Straight 16th Pop Ballad (+6t Snare / +5t Piano)",      BASS_FEEL_ROOT_5_PULSE, 0x0401u, 0x0401u, 0x0401u, 0x0000u, 0x0000u, 0x0000u, 2, { 0.0, 2.5, 0.0, 0.0 },  2, { 0.0, 2.5, 0.0, 0.0 },  true,  3.75, 4, { 0.75, 1.75, 2.5, 3.5 },3, { 0.75, 1.75, 2.75, 0.0 },COMP_ARTIC_BROKEN_BALLAD_WAVE,        0.016, PIANO_FILL_POP_16TH_ASCEND,       3.25, FILL_POP_16TH_LINEAR,      3.0, COMP_FILL_CLEAR_BEAT4 },
    [GROOVE_FORM_PIANOSONG]           = { GROOVE_EIGHTH,    0.50,  0.0167, 0.0125,  0.0083,  0.0042, 0u, false, { 66, 48, 42, 46 }, "50% Straight Piano Cantabile (Solo Breath / +8t Piano)",    BASS_FEEL_PEDAL_BALLAD, 0x0101u, 0x0101u, 0x0101u, 0x0000u, 0x0000u, 0x0000u, 2, { 0.0, 2.0, 0.0, 0.0 },  2, { 0.0, 2.0, 0.0, 0.0 },  false, 0.00, 4, { 0.5, 2.0, 2.5, 3.5 },  3, { 0.5, 1.5, 2.5, 0.0 },  COMP_ARTIC_CANTABILE_ARPEGGIO_BREATH, 0.020, PIANO_FILL_HISAISHI_CASCADE,      3.50, FILL_PIANO_NEGATIVE_SPACE, 3.0, COMP_FILL_SOLO_PIANO_TURNAROUND },
    [GROOVE_FORM_PIANOSONG_CINEMATIC] = { GROOVE_SIXTEENTH, 0.50,  0.0208, 0.0208,  0.0125,  0.0083, 0u, false, { 68, 50, 42, 52 }, "50% Straight Cinematic Toms (+10t Snare & Piano / Shaker)", BASS_FEEL_PEDAL_BALLAD, 0x0041u, 0x0041u, 0x0041u, 0x1000u, 0x0000u, 0x1000u, 2, { 0.0, 1.5, 0.0, 0.0 },  2, { 0.0, 1.5, 0.0, 0.0 },  false, 0.00, 4, { 0.75, 1.5, 2.75, 3.5 },2, { 1.5, 2.75, 0.0, 0.0 }, COMP_ARTIC_MINIMALIST_OSTINATO,       0.018, PIANO_FILL_SHINKAI_SPARKLE,       3.25, FILL_POP_8TH_TOM,          3.0, COMP_FILL_CLEAR_BEAT4 }
};

ATTR_CONST static inline const char *pc_to_name(int pc, bool prefer_flat) {
    static const char *const sharps[12] = {
        "C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"
    };
    static const char *const flats[12] = {
        "C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"
    };
    int idx = ((pc % 12) + 12) % 12;
    return prefer_flat ? flats[idx] : sharps[idx];
}

/* GNU C case-range extension for pitch-class & register classification */
ATTR_CONST static inline const char *midi_register_band(int midi) {
    switch (midi) {
        case 36 ... 47: return "C2-B2 (Bass)";
        case 48 ... 59: return "C3-B3 (LH Core)";
        case 60 ... 68: return "C4-Ab4 (RH Core)";
        default:        return "Extended";
    }
}

/* C17 _Generic helper to wrap MIDI pitch classes or clamp notes safely */
static inline int clamp_playable_midi_int(int midi) {
    while (midi < 36) midi += 12;
    while (midi > 68) midi -= 12;
    return midi;
}

static inline double clamp_beat_double(double beat) {
    return beat < 0.0 ? 0.0 : beat;
}

#define NORMALIZE_UNIT(x) _Generic((x), \
    int:    clamp_playable_midi_int,    \
    double: clamp_beat_double           \
)(x)

ATTR_CONST static inline double snap_beat_to_mask_anchor(double straight_beat, uint16_t safe_bass_follow_mask) {
    if (safe_bass_follow_mask == 0u) return straight_beat;
    double best_anchor = straight_beat;
    double best_dist = 0.55;
    for (int step = 1; step < 16; ++step) {
        if (!(safe_bass_follow_mask & (uint16_t)(1u << step))) continue;
        double anchor = step * 0.25;
        double dist = fabs(straight_beat - anchor);
        if (dist < best_dist) {
            best_dist = dist;
            best_anchor = anchor;
        }
    }
    return best_anchor;
}

ATTR_CONST static inline double resolve_bpm_swing_ratio(GrooveContract c, double tempo_bpm) {
    if (tempo_bpm <= 0.0) return c.swing_ratio;
    double safe_bpm = CLAMP(tempo_bpm, 40.0, 200.0);
    if (c.grid == GROOVE_SIXTEENTH && c.swing_ratio > 0.5 && safe_bpm > 116.0) {
        double excess = c.swing_ratio - 0.5;
        double compress = 1.0 - (safe_bpm - 116.0) * 0.012;
        if (compress < 0.45) compress = 0.45;
        return 0.5 + excess * compress;
    }
    return c.swing_ratio;
}

ATTR_CONST static inline double clamp_pocket_beats_by_bpm(double raw_beats, double tempo_bpm, double max_ms) {
    if (raw_beats == 0.0 || tempo_bpm <= 0.0) return raw_beats;
    double safe_bpm = CLAMP(tempo_bpm, 40.0, 200.0);
    double ms_per_beat = 60000.0 / safe_bpm;
    double raw_ms = raw_beats * ms_per_beat;
    if (raw_ms > max_ms) return max_ms / ms_per_beat;
    if (raw_ms < -max_ms) return -max_ms / ms_per_beat;
    return raw_beats;
}

ATTR_CONST static inline double warp_by_groove_bpm(double straight_beat, bool is_rh, GrooveContract c, double tempo_bpm) {
    double whole = floor(straight_beat + 1e-9);
    double frac  = straight_beat - whole;
    double warped_frac = frac;
    double eff_swing = resolve_bpm_swing_ratio(c, tempo_bpm);

    if (eff_swing >= 0.60) {
        /* Mode A: 8th-Note Triplet Swing (Jazz) */
        double r = eff_swing;
        if (frac <= 0.25) {
            warped_frac = (frac / 0.25) * 0.30;
        } else if (frac <= 0.50) {
            warped_frac = 0.30 + ((frac - 0.25) / 0.25) * (r - 0.30);
        } else if (frac <= 0.75) {
            warped_frac = r + ((frac - 0.50) / 0.25) * (0.82 - r);
        } else {
            warped_frac = 0.82 + ((frac - 0.75) / 0.25) * 0.18;
        }
    } else if (c.grid == GROOVE_SIXTEENTH && eff_swing > 0.505) {
        /* Mode B: 16th-Note Pocket Swing (Dilla Boom Bap / Neo-Soul) */
        double cell = floor(frac / 0.5);
        double sub  = frac - cell * 0.5;
        double half_swing = 0.5 * eff_swing;
        double warped_sub = (sub <= 0.25)
            ? (sub / 0.25) * half_swing
            : half_swing + ((sub - 0.25) / 0.25) * (0.5 - half_swing);
        warped_frac = cell * 0.5 + warped_sub;
    }
    double rh_off = is_rh ? clamp_pocket_beats_by_bpm(c.rh_layback_beats, tempo_bpm, 30.0) : 0.0;
    return whole + warped_frac + rh_off;
}

static inline bool emit_drum_hit(
    DrumArray *out, GrooveContract contract, double tempo_bpm, int bar_idx, DrumPiece piece,
    double straight_beat_in_bar, double dur, int vel, bool is_fill
) {
    double eff_snare_layback = clamp_pocket_beats_by_bpm(contract.snare_layback_beats, tempo_bpm, 34.0);
    double eff_hat_off = clamp_pocket_beats_by_bpm(contract.hat_offset_beats, tempo_bpm, 22.0);
    bool is_hat_family = (piece == DRUM_CLOSED_HAT || piece == DRUM_OPEN_HAT || piece == DRUM_PEDAL_HAT ||
                          piece == DRUM_RIDE || piece == DRUM_RIDE_BELL || piece == DRUM_SHAKER);
    double pocket_off = (!is_fill && (piece == DRUM_SNARE || piece == DRUM_CLAP || piece == DRUM_BRUSH_TAP)) ? eff_snare_layback
                      : (!is_fill && (piece == DRUM_GHOST_SNARE || piece == DRUM_BRUSH_SWIRL)) ? (eff_snare_layback * 0.6)
                      : (!is_fill && is_hat_family) ? eff_hat_off
                      : 0.0;
    double in_bar = CLAMP(warp_by_groove_bpm(straight_beat_in_bar, false, contract, tempo_bpm) + pocket_off, 0.0, 3.96);
    DrumEvent ev = {
        .bar            = bar_idx + 1,
        .beat_in_bar    = in_bar,
        .piece          = piece,
        .start_beat     = bar_idx * 4.0 + in_bar,
        .duration_beats = dur,
        .velocity       = CLAMP(vel, 20, 124),
        .is_fill        = is_fill
    };
    return drum_array_push(out, ev);
}

static inline ChordSpec make_chord_q(
    int cycle_idx, double dur, int rel_root, int rel_bass,
    ChordQualityId qid, const char *roman, ChordCategory cat, const char *note
) {
    const ChordQualityContractSpec *spec = &CHORD_QUALITY_REGISTRY[qid];
    ChordSpec c = {0};
    c.cycle_index = cycle_idx;
    c.duration_beats = dur;
    c.rel_root = rel_root;
    c.rel_bass = rel_bass;
    c.quality_id = qid;
    snprintf(c.quality, sizeof(c.quality), "%s", spec->suffix);
    snprintf(c.roman, sizeof(c.roman), "%s", roman);
    c.category = cat;
    c.interval_count = spec->interval_count > MAX_INTERVALS ? MAX_INTERVALS : spec->interval_count;
    for (size_t i = 0; i < c.interval_count; ++i) c.intervals[i] = spec->intervals[i];
    if (note && note[0] != '\\0') snprintf(c.mutation_note, sizeof(c.mutation_note), "%s", note);
    return c;
}

static inline bool push_chord_seq(ChordArray *out, const ChordSpec *seq, size_t count, size_t repeats) {
    for (size_t r = 0; r < repeats; ++r) {
        for (size_t i = 0; i < count; ++i) {
            ChordSpec item = seq[i];
            if (repeats > 1) item.cycle_index = (int)r;
            if (!chord_array_push(out, item)) return false;
        }
    }
    return true;
}

static inline bool build_template(TemplateKind tpl, ChordArray *out) {
    /* ---- 7 Pure 4-Bar Square 4/4 Loops (16 Beats) ---- */
    if (tpl == TPL_LYRICAL_1645) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 0, 0, QUAL_ADD9,   "Iadd9",  CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 9, 9, QUAL_M9,     "vim9",   CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 5, 5, QUAL_MAJ9,   "IVmaj9", CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM6_9, "V6(9)",  CAT_DIATONIC, "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_POT_4BAR) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 0, 0, QUAL_MAJ9,   "Imaj9",   CAT_DIATONIC,           "Impro-Visor POT(var 1) 4-bar"),
            make_chord_q(0, 4.0, 9, 9, QUAL_DOM7B9, "VI7(b9)", CAT_SECONDARY_DOMINANT, "VI7(b9) -> iim9"),
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,     "iim9",    CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM13,  "V13",     CAT_DIATONIC,           "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_SPOT_4BAR) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 4, 4, QUAL_M7,       "iiim7",    CAT_DIATONIC,           "Impro-Visor SPOT(main) 4-bar"),
            make_chord_q(0, 4.0, 9, 9, QUAL_DOM9_B13, "VI9(b13)", CAT_SECONDARY_DOMINANT, "Straight-Approach D -> C"),
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,       "iim9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM13,    "V13",      CAT_DIATONIC,           "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_STRAIGHT_251_4BAR) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,    "iim9",  CAT_DIATONIC, "Impro-Visor Straight-Cadence-with-Dropback"),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM13, "V13",   CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 0, 0, QUAL_MAJ9,  "Imaj9", CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 9, 9, QUAL_M9,    "vim9",  CAT_DIATONIC, "Dropback Am7 -> Dm7")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_LADY_BIRD_TURNAROUND) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 0, 0, QUAL_MAJ9, "Imaj9",    CAT_DIATONIC,          "Impro-Visor Ladybird-Turnaround(main)"),
            make_chord_q(0, 4.0, 3, 3, QUAL_MAJ9, "bIIImaj9", CAT_MODAL_INTERCHANGE, "TonicOrDom EbM7"),
            make_chord_q(0, 4.0, 8, 8, QUAL_MAJ9, "bVImaj9",  CAT_MODAL_INTERCHANGE, ""),
            make_chord_q(0, 4.0, 1, 1, QUAL_MAJ9, "bIImaj9",  CAT_MODAL_INTERCHANGE, "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_BACKDOOR_CADENCE) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 5,  5,  QUAL_MAJ9,      "IVmaj9",   CAT_DIATONIC,          "Impro-Visor IV + Yardbird-Cadence(main)"),
            make_chord_q(0, 4.0, 5,  5,  QUAL_M9,        "ivm9",     CAT_MODAL_INTERCHANGE, "Yardbird-Approach Fm7 -> Bb7 -> C"),
            make_chord_q(0, 4.0, 10, 10, QUAL_DOM9_SH11, "bVII9#11", CAT_MODAL_INTERCHANGE, ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_MAJ9,      "Imaj9",    CAT_DIATONIC,          "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_MINOR_CESH_4BAR) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 0, 0, QUAL_MIN,    "im",       CAT_MODAL_INTERCHANGE, "Descending-Minor-CESH(4 step)"),
            make_chord_q(0, 4.0, 0, 0, QUAL_M_MAJ7, "im(maj7)", CAT_MODAL_INTERCHANGE, ""),
            make_chord_q(0, 4.0, 0, 0, QUAL_M7,     "im7",      CAT_MODAL_INTERCHANGE, ""),
            make_chord_q(0, 4.0, 0, 0, QUAL_M6,     "im6",      CAT_MODAL_INTERCHANGE, "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }

    /* ---- 18 Complete 8-Bar 4/4 Progressions (32 Beats = Brick A + Brick B) ---- */
    if (tpl == TPL_ROYAL_ROAD_4536251) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 5, 5, QUAL_MAJ9,       "IVmaj9",     CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 7, 5, QUAL_ADD9_PAREN, "V(add9)/IV", CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 4, 4, QUAL_M7,         "iiim7",      CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 9, 9, QUAL_M9,         "vim9",       CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,         "iim9",       CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM9SUS4,   "V9sus4",     CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 0, 0, QUAL_MAJ9,       "Imaj9",      CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 0, 4, QUAL_MAJ9,       "Imaj9/3",    CAT_DIATONIC, "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_CANON_STEPWISE) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 0, 0,  QUAL_ADD9,       "Iadd9",     CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 7, 11, QUAL_ADD9_PAREN, "V(add9)/7", CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 9, 9,  QUAL_M9,         "vim9",      CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 4, 7,  QUAL_M7,         "iiim7/5",   CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 5, 5,  QUAL_MAJ9,       "IVmaj9",    CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 0, 4,  QUAL_ADD9,       "Iadd9/3",   CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 2, 2,  QUAL_M9,         "iim9",      CAT_DIATONIC, ""),
            make_chord_q(0, 4.0, 7, 7,  QUAL_DOM9SUS4,   "V9sus4",    CAT_DIATONIC, "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_JAZZ_II_V_I) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 2,  2,  QUAL_M9,        "iim9",     CAT_DIATONIC,           "Straight-Cadence + To-IV"),
            make_chord_q(0, 4.0, 7,  7,  QUAL_DOM13,     "V13",      CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_MAJ9,      "Imaj9",    CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_DOM9,      "V9/IV",    CAT_SECONDARY_DOMINANT, "To-IV C9 -> Fmaj9"),
            make_chord_q(0, 4.0, 5,  5,  QUAL_MAJ9,      "IVmaj9",   CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 5,  5,  QUAL_M9,        "ivm9",     CAT_MODAL_INTERCHANGE,  "Yardbird-Approach Fm7 -> Bb7"),
            make_chord_q(0, 2.0, 10, 10, QUAL_DOM9_SH11, "bVII9#11", CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_MAJ9,      "Imaj9",    CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 9,  9,  QUAL_DOM7_ALT,  "V7alt/ii", CAT_SECONDARY_DOMINANT, "Dropback -> ii")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_AUTUMN_LEAVES) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 2,  2,  QUAL_M9,        "iim9",       CAT_DIATONIC,           "Autumn-Leaves-Opening(with overrun)"),
            make_chord_q(0, 4.0, 7,  7,  QUAL_DOM13,     "V13",        CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_MAJ9,      "Imaj9",      CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 5,  5,  QUAL_MAJ9_SH11, "IVmaj9#11",  CAT_DIATONIC,           "Overrun IV bridge"),
            make_chord_q(0, 4.0, 11, 11, QUAL_M7B5,      "viim7(b5)",  CAT_MODAL_INTERCHANGE,  "Sad Cadence iiø/vi"),
            make_chord_q(0, 4.0, 4,  4,  QUAL_DOM7B9,    "V7(b9)/vi",  CAT_SECONDARY_DOMINANT, "Phrygian Dominant V7b9/vi"),
            make_chord_q(0, 4.0, 9,  9,  QUAL_M9,        "vim9",       CAT_DIATONIC,           "Relative minor tonic"),
            make_chord_q(0, 4.0, 9,  9,  QUAL_M6_9,      "vim6(9)",    CAT_MODAL_INTERCHANGE,  "Dorian minor tonic color")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_TAKE_A_TRAIN) {
        const ChordSpec seq[] = {
            make_chord_q(0, 8.0, 0, 0, QUAL_MAJ9,      "Imaj9",    CAT_DIATONIC,           "ATrain.ls 1-2"),
            make_chord_q(0, 8.0, 2, 2, QUAL_DOM9_SH11, "II9(#11)", CAT_SECONDARY_DOMINANT, "On-Off-Major-Somewhere II7#11"),
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,        "iim9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM13,     "V13",      CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 0, 0, QUAL_MAJ9,      "Imaj9",    CAT_DIATONIC,           "ATrain.ls 7-8 POT"),
            make_chord_q(0, 2.0, 9, 9, QUAL_DOM7B9,    "VI7(b9)",  CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 2.0, 2, 2, QUAL_M9,        "iim9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 7, 7, QUAL_DOM13,     "V13",      CAT_DIATONIC,           "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_BLUE_BOSSA) {
        const ChordSpec seq[] = {
            make_chord_q(0, 8.0, 0, 0, QUAL_M9,     "im9",      CAT_MODAL_INTERCHANGE,  "BlueBossa.ls 1-8 verbatim"),
            make_chord_q(0, 8.0, 5, 5, QUAL_M9,     "ivm9",     CAT_MODAL_INTERCHANGE,  "On-Off-Minor-IV"),
            make_chord_q(0, 4.0, 2, 2, QUAL_M7B5,   "iim7(b5)", CAT_MODAL_INTERCHANGE,  "Sad-Cadence"),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM7B9, "V7(b9)",   CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 8.0, 0, 0, QUAL_M_MAJ7, "im(maj7)", CAT_MODAL_INTERCHANGE,  "Bar 7-8 CmM7 | /")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_ALL_THE_THINGS) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 9,  9,  QUAL_M9,        "vim9",      CAT_DIATONIC,           "AllTheThingsYouAre.ls 1-8"),
            make_chord_q(0, 4.0, 2,  2,  QUAL_M9,        "iim9",      CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 7,  7,  QUAL_DOM13,     "V13",       CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_MAJ9,      "Imaj9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 5,  5,  QUAL_MAJ9_SH11, "IVmaj9#11", CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 6,  6,  QUAL_M9,        "#ivm9",     CAT_PASSING_CHROMATIC,  "ii/III (Dm7 -> CM7)"),
            make_chord_q(0, 2.0, 11, 11, QUAL_DOM13,     "VII13",     CAT_SECONDARY_DOMINANT, "V/III (G7 -> CM7)"),
            make_chord_q(0, 4.0, 4,  4,  QUAL_MAJ9,      "IIImaj9",   CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 4,  4,  QUAL_MAJ9,      "IIImaj9",   CAT_MODAL_INTERCHANGE,  "Bar 8 hold IIImaj9")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_COLTRANE_CHANGES) {
        const ChordSpec seq[] = {
            make_chord_q(0, 2.0, 0,  0,  QUAL_MAJ9,  "Imaj9",    CAT_DIATONIC,           "GiantSteps.ls 1-7 + Coltrane-Cadence"),
            make_chord_q(0, 2.0, 3,  3,  QUAL_DOM9,  "V9/bVI",   CAT_SECONDARY_DOMINANT, "Major-3rd mod -> bVI"),
            make_chord_q(0, 2.0, 8,  8,  QUAL_MAJ9,  "bVImaj9",  CAT_MODAL_INTERCHANGE,  "Center 2 (bVI)"),
            make_chord_q(0, 2.0, 11, 11, QUAL_DOM9,  "V9/III",   CAT_SECONDARY_DOMINANT, "Major-3rd mod -> III"),
            make_chord_q(0, 4.0, 4,  4,  QUAL_MAJ9,  "IIImaj9",  CAT_MODAL_INTERCHANGE,  "Center 3 (III)"),
            make_chord_q(0, 2.0, 10, 10, QUAL_M9,    "iim9/bVI", CAT_PASSING_CHROMATIC,  "ii-V into bVImaj9"),
            make_chord_q(0, 2.0, 3,  3,  QUAL_DOM13, "V13/bVI",  CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 2.0, 8,  8,  QUAL_MAJ9,  "bVImaj9",  CAT_MODAL_INTERCHANGE,  "Coltrane-Cadence bVI -> III -> I"),
            make_chord_q(0, 2.0, 11, 11, QUAL_DOM9,  "V9/III",   CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 2.0, 4,  4,  QUAL_MAJ9,  "IIImaj9",  CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 2.0, 7,  7,  QUAL_DOM9,  "V9",       CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_MAJ9,  "Imaj9",    CAT_DIATONIC,           "Home Cmaj9"),
            make_chord_q(0, 2.0, 2,  2,  QUAL_M9,    "iim9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 7,  7,  QUAL_DOM13, "V13",      CAT_DIATONIC,           "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_RHYTHM_CHANGES_A) {
        const ChordSpec seq[] = {
            make_chord_q(0, 2.0, 0, 0, QUAL_MAJ9,     "Imaj9",   CAT_DIATONIC,           "POT + SPOT + To-IV-n-Back + POT"),
            make_chord_q(0, 2.0, 9, 9, QUAL_DOM7B9,   "VI7(b9)", CAT_SECONDARY_DOMINANT, "VI7(b9) -> iim9"),
            make_chord_q(0, 2.0, 2, 2, QUAL_M9,       "iim9",    CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 7, 7, QUAL_DOM13,    "V13",     CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 4, 4, QUAL_M7,       "iiim7",   CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 9, 9, QUAL_DOM7_ALT, "VI7alt",  CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 2.0, 2, 2, QUAL_M9,       "iim9",    CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 7, 7, QUAL_DOM9,     "V9",      CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 0, 0, QUAL_MAJ9,     "Imaj9",   CAT_DIATONIC,           "To-IV-n-Back setup"),
            make_chord_q(0, 2.0, 0, 4, QUAL_DOM9,     "V9/IV",   CAT_SECONDARY_DOMINANT, "C9/E bass climb -> Fmaj9"),
            make_chord_q(0, 2.0, 5, 5, QUAL_MAJ9,     "IVmaj9",  CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 6, 6, QUAL_DIM7,     "#ivdim7", CAT_PASSING_CHROMATIC,  "Passing #iv°7"),
            make_chord_q(0, 2.0, 0, 7, QUAL_MAJ9,     "Imaj9/5", CAT_DIATONIC,           "Cadential I/5 + POT"),
            make_chord_q(0, 2.0, 9, 9, QUAL_DOM7B9,   "VI7(b9)", CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 2.0, 2, 2, QUAL_M9,       "iim9",    CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 7, 7, QUAL_DOM13,    "V13",     CAT_DIATONIC,           "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_RHYTHM_CHANGES_B) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 4, 4, QUAL_DOM9,      "III9",     CAT_SECONDARY_DOMINANT, "Rhythm-Bridge GenDom A"),
            make_chord_q(0, 4.0, 4, 4, QUAL_DOM7B9,    "III7(b9)", CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 9, 9, QUAL_DOM13,     "VI13",     CAT_SECONDARY_DOMINANT, "Rhythm-Bridge GenDom D"),
            make_chord_q(0, 4.0, 9, 9, QUAL_DOM9_B13,  "VI9(b13)", CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 2, 2, QUAL_DOM9,      "II9",      CAT_SECONDARY_DOMINANT, "Rhythm-Bridge GenDom G"),
            make_chord_q(0, 4.0, 2, 2, QUAL_DOM9_SH11, "II9(#11)", CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM13,     "V13",      CAT_DIATONIC,           "Rhythm-Bridge GenDom C"),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM7_ALT,  "V7alt",    CAT_SECONDARY_DOMINANT, "Altered tension -> A")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_MINOR_BLUES_SAD) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 0,  0,  QUAL_M9,       "im9",      CAT_MODAL_INTERCHANGE,  "Sad-Cadence + Straight(bIII)"),
            make_chord_q(0, 4.0, 2,  2,  QUAL_M7B5,     "iim7(b5)", CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 7,  7,  QUAL_DOM7B9,   "V7(b9)",   CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_M6_9,     "im6(9)",   CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 5,  5,  QUAL_M9,       "ivm9",     CAT_MODAL_INTERCHANGE,  "Straight-Cadence bIII"),
            make_chord_q(0, 4.0, 10, 10, QUAL_DOM13,    "bVII13",   CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 3,  3,  QUAL_MAJ9,     "bIIImaj9", CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 2.0, 2,  2,  QUAL_M7B5,     "iim7(b5)", CAT_MODAL_INTERCHANGE,  "Sad-Approach return"),
            make_chord_q(0, 2.0, 7,  7,  QUAL_DOM7_ALT, "V7alt",    CAT_SECONDARY_DOMINANT, "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_BOSSA_GIRL_IPANEMA) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 0, 0, QUAL_MAJ9,      "Imaj9",     CAT_DIATONIC,           "GirlFromIpanema.ls 1-8"),
            make_chord_q(0, 4.0, 0, 0, QUAL_DOM6_9,    "I6(9)",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 2, 2, QUAL_DOM9,      "II9",       CAT_SECONDARY_DOMINANT, "On-Off-Major-Somewhere II7"),
            make_chord_q(0, 4.0, 2, 2, QUAL_DOM9_SH11, "II9(#11)",  CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,        "iim9",      CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 1, 1, QUAL_DOM9_SH11, "bII9(#11)", CAT_PASSING_CHROMATIC,  "Tritone sub bII9(#11)"),
            make_chord_q(0, 4.0, 0, 0, QUAL_MAJ9,      "Imaj9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 1, 1, QUAL_DOM9_SH11, "bII9(#11)", CAT_PASSING_CHROMATIC,  "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_STARLIGHT_BRICK) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 6,  6,  QUAL_M7B5,     "#ivm7(b5)", CAT_PASSING_CHROMATIC,  "Starlight-Cadence(main)"),
            make_chord_q(0, 4.0, 11, 11, QUAL_DOM7B9,   "VII7(b9)",  CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 4,  4,  QUAL_M9,       "iiim9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 9,  9,  QUAL_DOM9_B13, "VI9(b13)",  CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 2,  2,  QUAL_M9,       "iim9",      CAT_DIATONIC,           "Straight-Cadence completion"),
            make_chord_q(0, 4.0, 7,  7,  QUAL_DOM13,    "V13",       CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_MAJ9,     "Imaj9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_DOM6_9,   "I6(9)",     CAT_DIATONIC,           "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_PENNIES_TURNAROUND) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 0, 0, QUAL_MAJ9,   "Imaj9",    CAT_DIATONIC,           "Impro-Visor Pennies-Turnaround"),
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,     "iim9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 4, 4, QUAL_M7,     "iiim7",    CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 3, 3, QUAL_DIM7,   "bIIIdim7", CAT_PASSING_CHROMATIC,  "Dropback bIII°7 -> iim9"),
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,     "iim9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM13,  "V13",      CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0, 0, QUAL_DOM6_9, "I6(9)",    CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 9, 9, QUAL_DOM7B9, "VI7(b9)",  CAT_SECONDARY_DOMINANT, "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_NEO_SOUL_CHROMATIC) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 2,  2,  QUAL_M11,       "iim11",      CAT_DIATONIC,           "Neo-Soul parallel m11"),
            make_chord_q(0, 4.0, 4,  4,  QUAL_M11,       "iiim11",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 5,  5,  QUAL_M11,       "ivm11",      CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 10, 10, QUAL_DOM9_SH11, "bVII9#11",   CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 0,  0,  QUAL_MAJ9,      "Imaj9",      CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 9,  9,  QUAL_DOM7_ALT,  "VI7alt",     CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 8,  8,  QUAL_MAJ9_SH11, "bVImaj9#11", CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 7,  7,  QUAL_DOM9SUS4,  "V9sus4",     CAT_DIATONIC,           "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_ANDALUSIAN_EPIC) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 9, 9, QUAL_M9,        "vim9",      CAT_DIATONIC,           "Andalusian vi-V-IV-III7"),
            make_chord_q(0, 4.0, 7, 7, QUAL_ADD9,      "Vadd9",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 5, 5, QUAL_MAJ9_SH11, "IVmaj9#11", CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 4, 4, QUAL_DOM7B9,    "III7(b9)",  CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,        "iim9",      CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 5, 5, QUAL_M6_9,      "iv6(9)",    CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 0, 4, QUAL_MAJ9,      "Imaj9/3",   CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0, 0, QUAL_MAJ9,      "Imaj9",     CAT_DIATONIC,           "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_MODAL_DORIAN_SO_WHAT) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 2, 2, QUAL_M11,       "iim11",     CAT_DIATONIC,           "So What A (D Dorian)"),
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,        "iim9",      CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 3, 3, QUAL_M11,       "bIIIm11",   CAT_MODAL_INTERCHANGE,  "Half-step modal shift"),
            make_chord_q(0, 4.0, 3, 3, QUAL_M9,        "bIIIm9",    CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 2, 2, QUAL_M11,       "iim11",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 5, 5, QUAL_MAJ9_SH11, "IVmaj9#11", CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 4, 4, QUAL_M11,       "iiim11",    CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 9, 9, QUAL_DOM7_ALT,  "VI7alt",    CAT_SECONDARY_DOMINANT, "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }
    if (tpl == TPL_GOSPEL_PLAGAL_WALK) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 0, 0,  QUAL_ADD9,       "Iadd9",      CAT_DIATONIC,           "Gospel bass walk 1 -> 7 -> b7 -> 6 -> b6 -> 5"),
            make_chord_q(0, 4.0, 7, 11, QUAL_ADD9_PAREN, "V(add9)/7",  CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0, 10, QUAL_DOM9,       "V9/IV (7)",  CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 5, 9,  QUAL_MAJ9,       "IVmaj9/3",   CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 5, 8,  QUAL_M6_9,       "iv6(9)/b3",  CAT_MODAL_INTERCHANGE,  ""),
            make_chord_q(0, 4.0, 0, 7,  QUAL_MAJ9,       "Imaj9/5",    CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 7, 7,  QUAL_DOM9SUS4,   "V9sus4",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 0, 0,  QUAL_MAJ9,       "Imaj9",      CAT_DIATONIC,           "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }

    /* ---- 2 Extended Square Forms (12-Bar Blues = 48 Beats, 32-Bar Suite = 128 Beats) ---- */
    if (tpl == TPL_JAZZ_BLUES_12BAR) {
        const ChordSpec seq[] = {
            make_chord_q(0, 4.0, 0, 0, QUAL_DOM13,    "I13",     CAT_DIATONIC,           "12-Bar Parker Jazz Blues"),
            make_chord_q(0, 4.0, 5, 5, QUAL_DOM9,     "IV9",     CAT_MODAL_INTERCHANGE,  "Bar 2 Quick-Change IV9"),
            make_chord_q(0, 4.0, 0, 0, QUAL_DOM9,     "I9",      CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 7, 7, QUAL_M9,       "vm9",     CAT_PASSING_CHROMATIC,  "Bar 4 Bird ii-V into IV9"),
            make_chord_q(0, 2.0, 0, 0, QUAL_DOM9_B13, "I9(b13)", CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 5, 5, QUAL_DOM9,     "IV9",     CAT_MODAL_INTERCHANGE,  "Bar 5 Subdominant IV9"),
            make_chord_q(0, 4.0, 6, 6, QUAL_DIM7,     "#ivdim7", CAT_PASSING_CHROMATIC,  "Bar 6 Diminished #iv°7"),
            make_chord_q(0, 4.0, 0, 0, QUAL_DOM13,    "I13",     CAT_DIATONIC,           ""),
            make_chord_q(0, 4.0, 9, 9, QUAL_DOM7_ALT, "VI7alt",  CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 4.0, 2, 2, QUAL_M9,       "iim9",    CAT_DIATONIC,           "Bar 9 Turnaround iim9"),
            make_chord_q(0, 4.0, 7, 7, QUAL_DOM13,    "V13",     CAT_DIATONIC,           "Bar 10 Dominant V13"),
            make_chord_q(0, 2.0, 0, 0, QUAL_DOM13,    "I13",     CAT_DIATONIC,           "Bar 11-12 1625 Turnaround"),
            make_chord_q(0, 2.0, 9, 9, QUAL_DOM7B9,   "VI7(b9)", CAT_SECONDARY_DOMINANT, ""),
            make_chord_q(0, 2.0, 2, 2, QUAL_M9,       "iim9",    CAT_DIATONIC,           ""),
            make_chord_q(0, 2.0, 7, 7, QUAL_DOM7_ALT, "V7alt",   CAT_SECONDARY_DOMINANT, "")
        };
        return push_chord_seq(out, seq, sizeof(seq)/sizeof(seq[0]), 1);
    }

    /* Default / TPL_NESTED_CANON_ROYAL: 4 x 8-Bar Sections (32 Bars / 128 Beats) */
    const ChordSpec nested[] = {
        /* Cycle 1: 8-bar Canon stepwise bass (32 beats) */
        make_chord_q(0, 4.0, 0, 0,  QUAL_ADD9,       "Iadd9",     CAT_DIATONIC,           ""),
        make_chord_q(0, 4.0, 7, 11, QUAL_ADD9_PAREN, "V(add9)/7", CAT_DIATONIC,           ""),
        make_chord_q(0, 4.0, 9, 9,  QUAL_M9,         "vim9",      CAT_DIATONIC,           ""),
        make_chord_q(0, 4.0, 4, 7,  QUAL_M7,         "iiim7/5",   CAT_DIATONIC,           ""),
        make_chord_q(0, 4.0, 5, 5,  QUAL_MAJ9,       "IVmaj9",    CAT_DIATONIC,           ""),
        make_chord_q(0, 4.0, 0, 4,  QUAL_ADD9,       "Iadd9/3",   CAT_DIATONIC,           ""),
        make_chord_q(0, 4.0, 2, 2,  QUAL_M9,         "iim9",      CAT_DIATONIC,           ""),
        make_chord_q(0, 4.0, 7, 7,  QUAL_DOM9,       "V9",        CAT_DIATONIC,           "Deceptive link to IVmaj9"),
        /* Cycle 2: 8-bar 4536251 + V9/IV springboard (32 beats) */
        make_chord_q(1, 4.0, 5, 5,  QUAL_MAJ9,       "IVmaj9",    CAT_DIATONIC,           ""),
        make_chord_q(1, 4.0, 7, 5,  QUAL_ADD9_PAREN, "V(add9)/IV",CAT_DIATONIC,           ""),
        make_chord_q(1, 4.0, 4, 4,  QUAL_M7,         "iiim7",     CAT_DIATONIC,           ""),
        make_chord_q(1, 4.0, 9, 9,  QUAL_M9,         "vim9",      CAT_DIATONIC,           ""),
        make_chord_q(1, 4.0, 2, 2,  QUAL_M9,         "iim9",      CAT_DIATONIC,           ""),
        make_chord_q(1, 4.0, 7, 7,  QUAL_DOM9,       "V9",        CAT_DIATONIC,           ""),
        make_chord_q(1, 4.0, 0, 0,  QUAL_MAJ9,       "Imaj9",     CAT_DIATONIC,           ""),
        make_chord_q(1, 4.0, 0, 0,  QUAL_DOM9,       "V9/IV",     CAT_SECONDARY_DOMINANT, "V9/IV springboard"),
        /* Cycle 3: 8-bar Climax (32 beats) */
        make_chord_q(2, 4.0, 5, 5,  QUAL_MAJ9,       "IVmaj9",    CAT_DIATONIC,           ""),
        make_chord_q(2, 2.0, 7, 7,  QUAL_DOM9,       "V9",        CAT_DIATONIC,           ""),
        make_chord_q(2, 2.0, 4, 8,  QUAL_DOM9,       "V9/vi",     CAT_SECONDARY_DOMINANT, "Chromatic E9/G# -> Am9"),
        make_chord_q(2, 4.0, 9, 9,  QUAL_M9,         "vim9",      CAT_DIATONIC,           ""),
        make_chord_q(2, 2.0, 7, 7,  QUAL_M9,         "ii9/IV",    CAT_PASSING_CHROMATIC,  "Nested ii-V/IV (Gm9)"),
        make_chord_q(2, 2.0, 0, 0,  QUAL_DOM9,       "V9/IV",     CAT_SECONDARY_DOMINANT, "Nested Gm9 -> C9 -> Fmaj9"),
        make_chord_q(2, 4.0, 5, 5,  QUAL_MAJ9,       "IVmaj9",    CAT_DIATONIC,           ""),
        make_chord_q(2, 4.0, 2, 2,  QUAL_M9,         "iim9",      CAT_DIATONIC,           ""),
        make_chord_q(2, 4.0, 7, 7,  QUAL_DOM7B9,     "V7b9",      CAT_MODAL_INTERCHANGE,  "Borrowed b9 tension"),
        make_chord_q(2, 2.0, 0, 0,  QUAL_MAJ9,       "Imaj9",     CAT_DIATONIC,           ""),
        make_chord_q(2, 2.0, 0, 0,  QUAL_DOM9,       "V9/IV",     CAT_SECONDARY_DOMINANT, ""),
        /* Cycle 4: 8-bar Modal interchange Fm6(9) ending (32 beats) */
        make_chord_q(3, 4.0, 5, 5,  QUAL_MAJ9,       "IVmaj9",    CAT_DIATONIC,           ""),
        make_chord_q(3, 4.0, 7, 5,  QUAL_ADD9_PAREN, "V(add9)/IV",CAT_DIATONIC,           ""),
        make_chord_q(3, 4.0, 4, 4,  QUAL_M7,         "iiim7",     CAT_DIATONIC,           ""),
        make_chord_q(3, 4.0, 9, 9,  QUAL_M9,         "vim9",      CAT_DIATONIC,           ""),
        make_chord_q(3, 4.0, 2, 2,  QUAL_M9,         "iim9",      CAT_DIATONIC,           ""),
        make_chord_q(3, 4.0, 5, 5,  QUAL_M6_9,       "iv6(9)",    CAT_MODAL_INTERCHANGE,  "Parallel minor iv6(9) cadence"),
        make_chord_q(3, 8.0, 0, 0,  QUAL_MAJ9,       "Imaj9",     CAT_DIATONIC,           "")
    };
    return push_chord_seq(out, nested, sizeof(nested)/sizeof(nested[0]), 1);
}

static inline bool mutate_progression(
    const ChordArray *base, const GeneratorOptions *opts, Mulberry32 *rng, ChordArray *out
) {
    double sec_p = CLAMP(opts->secondary_dominant_prob, 0.0, 1.0);
    double mod_p = CLAMP(opts->modal_interchange_prob, 0.0, 1.0);

    for (size_t i = 0; i < base->count; ++i) {
        ChordSpec cur = base->items[i];
        ChordSpec next = base->items[(i + 1) % base->count];

        if (cur.category == CAT_DIATONIC) {
            if (cur.rel_root == 4 && next.rel_root == 9 && rng_next(rng) < sec_p) {
                bool slash = rng_next(rng) < 0.65;
                cur = make_chord_q(cur.cycle_index, cur.duration_beats, 4, slash ? 8 : 4,
                                   QUAL_DOM9, slash ? "V9/vi (3rd)" : "V9/vi", CAT_SECONDARY_DOMINANT,
                                   slash ? "Secondary dominant E9/G# -> Am9" : "Secondary dominant V9/vi");
            } else if (cur.rel_root == 9 && next.rel_root == 2 && rng_next(rng) < sec_p) {
                cur = make_chord_q(cur.cycle_index, cur.duration_beats, 9, 9,
                                   QUAL_DOM7B9, "V7/ii", CAT_SECONDARY_DOMINANT,
                                   "Secondary dominant V7/ii");
            } else if (cur.rel_root == 7 && cur.rel_bass == 7 && next.rel_root == 0 && rng_next(rng) < mod_p) {
                if (rng_next(rng) < 0.55) {
                    cur = make_chord_q(cur.cycle_index, cur.duration_beats, 5, 5,
                                       QUAL_M6_9, "iv6(9)", CAT_MODAL_INTERCHANGE,
                                       "Modal interchange iv6(9) -> Imaj9");
                } else {
                    cur = make_chord_q(cur.cycle_index, cur.duration_beats, 10, 10,
                                       QUAL_DOM9_SH11, "bVII9#11", CAT_MODAL_INTERCHANGE,
                                       "Backdoor dominant bVII9(#11) -> I");
                }
            }
        }
        if (!chord_array_push(out, cur)) return false;
    }
    return true;
}

static inline WidePianoVoicing solve_wide_voicing(
    int key_root_pc, const ChordSpec *chord, int *prev_rh_center
) {
    WidePianoVoicing v = {0};
    int root_pc = ((key_root_pc + chord->rel_root) % 12 + 12) % 12;
    int bass_pc = ((key_root_pc + chord->rel_bass) % 12 + 12) % 12;

    /* Playable Left Hand anchor near C3 (F2..E3, MIDI 41..52), span <= 9 semitones */
    int bass_midi = 41 + (((bass_pc - 5) % 12 + 12) % 12);
    if (bass_midi < 41) bass_midi += 12;
    if (bass_midi > 52) bass_midi -= 12;

    static const int spans[] = {7, 8, 9, 5, 6};
    int lh_top = -1;
    for (size_t s = 0; s < 5 && lh_top == -1; ++s) {
        int cand_pc = (bass_pc + spans[s]) % 12;
        for (size_t k = 0; k < chord->interval_count; ++k) {
            if ((root_pc + chord->intervals[k]) % 12 == cand_pc) {
                lh_top = bass_midi + spans[s];
                break;
            }
        }
    }
    if (lh_top == -1) lh_top = bass_midi + 7;
    v.lh_notes[0] = bass_midi;
    v.lh_notes[1] = lh_top;
    v.lh_count = 2;

    int lh_pc0 = ((bass_midi % 12) + 12) % 12;
    int lh_pc1 = ((lh_top % 12) + 12) % 12;

    /* Collect all remaining unpaid contract pitch classes (3rd, 7th, 9th, 11th/#11th, 13th/b13th, or slash root/5th) */
    int target_pcs[6];
    size_t target_count = 0;
    for (int pass = 0; pass < 2; ++pass) {
        for (size_t k = 0; k < chord->interval_count && target_count < 4; ++k) {
            int iv = chord->intervals[k];
            if (pass == 0 && (iv == 0 || iv == 7)) continue;
            if (pass == 1 && (iv != 0 && iv != 7)) continue;
            int pc = ((root_pc + iv) % 12 + 12) % 12;
            if (pc == lh_pc0 || pc == lh_pc1) continue;
            bool dup = false;
            for (size_t t = 0; t < target_count; ++t) {
                if (target_pcs[t] == pc) { dup = true; break; }
            }
            if (!dup) target_pcs[target_count++] = pc;
        }
    }
    if (target_count < 2) {
        for (size_t k = 0; k < chord->interval_count && target_count < 2; ++k) {
            int iv = chord->intervals[k];
            if (iv == 0) continue;
            int pc = ((root_pc + iv) % 12 + 12) % 12;
            bool dup = false;
            for (size_t t = 0; t < target_count; ++t) {
                if (target_pcs[t] == pc) { dup = true; break; }
            }
            if (!dup) target_pcs[target_count++] = pc;
        }
    }

    int rh_min = (lh_top + 1 > 52) ? (lh_top + 1) : 52;
    for (size_t t = 0; t < target_count && v.rh_count < 4; ++t) {
        int pc = target_pcs[t];
        int cands[2] = {48 + pc, 60 + pc};
        int best = -1, best_dist = 999;
        for (int c = 0; c < 2; ++c) {
            int m = cands[c];
            if (m < rh_min || m > 68) continue;
            if (m == v.lh_notes[0] || m == v.lh_notes[1]) continue;
            bool used = false;
            for (size_t r = 0; r < v.rh_count; ++r) {
                if (v.rh_notes[r] == m) { used = true; break; }
            }
            if (!used && ABS_VAL(m - *prev_rh_center) < best_dist) {
                best_dist = ABS_VAL(m - *prev_rh_center);
                best = m;
            }
        }
        if (best == -1) best = NORMALIZE_UNIT(60 + pc);
        if (best != v.lh_notes[0] && best != v.lh_notes[1]) {
            v.rh_notes[v.rh_count++] = best;
        }
    }
    /* Sort rh_notes ascending */
    for (size_t a = 0; a < v.rh_count; ++a) {
        for (size_t b = a + 1; b < v.rh_count; ++b) {
            if (v.rh_notes[a] > v.rh_notes[b]) {
                int tmp = v.rh_notes[a];
                v.rh_notes[a] = v.rh_notes[b];
                v.rh_notes[b] = tmp;
            }
        }
    }
    if (v.rh_count == 0) v.rh_notes[v.rh_count++] = NORMALIZE_UNIT(lh_top + 5);

    int sum = 0;
    for (size_t k = 0; k < v.rh_count; ++k) sum += v.rh_notes[k];
    *prev_rh_center = sum / (int)v.rh_count;
    return v;
}

static inline bool emit_grid_note(
    NoteArray *out, GrooveContract contract, double tempo_bpm, double beat_cursor, double chord_dur,
    int midi, bool is_rh, double straight_beat, double note_dur, int vel, double roll_off
) {
    double max_rel = chord_dur - 0.04;
    if (max_rel < 0.0) max_rel = 0.0;
    double rel = CLAMP(warp_by_groove_bpm(straight_beat, is_rh, contract, tempo_bpm) + roll_off, 0.0, max_rel);
    PianoNoteEvent ev = {
        .midi_note      = NORMALIZE_UNIT(midi),
        .is_rh          = is_rh,
        .start_beat     = beat_cursor + rel,
        .duration_beats = note_dur < 0.12 ? 0.12 : note_dur,
        .velocity       = CLAMP(vel, 36, 104)
    };
    return note_array_push(out, ev);
}

static inline int get_target_approach_bass_c(int bass, int next_bass) {
    int dir = next_bass >= bass ? -1 : 1;
    int cand = next_bass + dir;
    while (cand < 40) cand += 12;
    while (cand > 56) cand -= 12;
    if (cand == next_bass) {
        cand = next_bass + 7;
        while (cand < 40) cand += 12;
        while (cand > 56) cand -= 12;
    }
    return cand;
}

static inline bool is_chord_contract_pc_c(int key_root_pc, const ChordSpec *chord, int midi) {
    int pc = ((midi % 12) + 12) % 12;
    int root_pc = ((key_root_pc + chord->rel_root) % 12 + 12) % 12;
    int bass_pc = ((key_root_pc + chord->rel_bass) % 12 + 12) % 12;
    if (pc == bass_pc) return true;
    for (size_t k = 0; k < chord->interval_count; ++k) {
        int iv_pc = ((root_pc + chord->intervals[k]) % 12 + 12) % 12;
        if (pc == iv_pc) return true;
    }
    return false;
}

static inline int find_chord_contract_neighbor_c(
    int key_root_pc, const ChordSpec *chord, int target_midi, int dir, int min_m, int max_m
) {
    for (int step = 1; step <= 7; ++step) {
        int cand = target_midi + dir * step;
        if (cand >= min_m && cand <= max_m && is_chord_contract_pc_c(key_root_pc, chord, cand)) {
            return cand;
        }
    }
    for (int step = 1; step <= 7; ++step) {
        int cand = target_midi - dir * step;
        if (cand >= min_m && cand <= max_m && is_chord_contract_pc_c(key_root_pc, chord, cand)) {
            return cand;
        }
    }
    return NORMALIZE_UNIT(target_midi);
}

static inline int solve_chord_contract_wide_tenth_c(
    int key_root_pc, const ChordSpec *chord, int bass_midi, int fallback_midi
) {
    bool has_m3 = false;
    for (size_t k = 0; k < chord->interval_count; ++k) {
        if (chord->intervals[k] == 3) { has_m3 = true; break; }
    }
    const int spans_min[6] = {15, 16, 14, 17, 19, 12};
    const int spans_maj[6] = {16, 15, 17, 14, 19, 12};
    const int *spans = has_m3 ? spans_min : spans_maj;
    for (int i = 0; i < 6; ++i) {
        int raw = bass_midi + spans[i];
        if (is_chord_contract_pc_c(key_root_pc, chord, raw)) {
            int m = NORMALIZE_UNIT(raw);
            if (m < 55) m += 12;
            return m;
        }
    }
    return NORMALIZE_UNIT(fallback_midi);
}

static inline int solve_chord_contract_inner_guide_c(
    int key_root_pc, const ChordSpec *chord, int upper1, int upper2, int wide_tenth
) {
    if (ABS_VAL(upper1 - wide_tenth) >= 2) return upper1;
    int lower_nb = find_chord_contract_neighbor_c(key_root_pc, chord, wide_tenth, -1, 53, 66);
    if (ABS_VAL(lower_nb - wide_tenth) >= 2) return lower_nb;
    if (ABS_VAL(upper2 - wide_tenth) >= 2) return upper2;
    return upper1;
}

static inline int solve_chord_contract_passing_upper_c(
    int key_root_pc, const ChordSpec *chord, int upper1, int upper2, int next_upper1
) {
    int best_m = upper1;
    int best_dist = 999;
    for (int m = 53; m <= 68; ++m) {
        if (!is_chord_contract_pc_c(key_root_pc, chord, m)) continue;
        if (m == upper2) continue;
        int d = ABS_VAL(m - next_upper1);
        if (d < best_dist) {
            best_dist = d;
            best_m = m;
        }
    }
    return best_m;
}

/* ============================================================================
 * ESP32-S3 FLASH (.rodata) TABLE: 20 AUTHENTIC DRUMMER KITS (10 Grooves x 2 Variants)
 * ============================================================================ */
static const GrooveDrumKitEntry ESP_RODATA GROOVE_DRUM_KITS[GROOVE_DRUM_KIT_COUNT] = {
${C17_GROOVE_DRUM_KIT_ROWS}
};

/* Module 1: Unified Master Clock Bus Initializer (96 PPQN / 384 Ticks per Bar) */
ATTR_CONST static inline MasterClockBus init_master_clock_bus(double tempo_bpm, GrooveContract contract) {
    double safe_bpm = CLAMP(tempo_bpm, 40.0, 200.0);
    double us_per_beat = 60000000.0 / safe_bpm;
    MasterClockBus bus = {
        .ppqn          = ESP32_CLOCK_PPQN,
        .ticks_per_bar = ESP32_TICKS_PER_BAR,
        .us_per_tick   = (uint32_t)llround(us_per_beat / (double)ESP32_CLOCK_PPQN),
        .tempo_bpm     = safe_bpm,
        .contract      = contract
    };
    return bus;
}

/* Module 2: Independent Harmony Read-Only Bus Interface (HarmonyContextFrame) */
static inline HarmonyContextFrame build_harmony_context_frame(
    int key_root_pc,
    const ChordSpec *chord,
    const WidePianoVoicing *v,
    const WidePianoVoicing *nv,
    double beat_cursor,
    bool is_turnaround,
    bool is_final,
    bool ends_on_drum_fill
) {
    int bass = v->lh_notes[0];
    int fifth = v->lh_notes[1];
    int upper1 = v->rh_notes[0];
    int upper2 = v->rh_count > 1
        ? v->rh_notes[1]
        : find_chord_contract_neighbor_c(key_root_pc, chord, upper1, 1, 55, 68);
    int next_bass = nv->lh_notes[0];
    int next_upper1 = nv->rh_notes[0];

    int wide_tenth = solve_chord_contract_wide_tenth_c(key_root_pc, chord, bass, v->rh_notes[v->rh_count - 1]);
    int inner_guide = v->rh_count > 2
        ? v->rh_notes[2]
        : solve_chord_contract_inner_guide_c(key_root_pc, chord, upper1, upper2, wide_tenth);
    int passing_upper = v->rh_count > 3
        ? v->rh_notes[3]
        : solve_chord_contract_passing_upper_c(key_root_pc, chord, upper1, upper2, next_upper1);

    int root_pc = ((key_root_pc + chord->rel_root) % 12 + 12) % 12;

    HarmonyContextFrame frame = {
        .bar                  = (int)(beat_cursor / 4.0) + 1,
        .beat_start           = beat_cursor,
        .duration_beats       = chord->duration_beats,
        .root_pc              = root_pc,
        .bass_pc              = ((key_root_pc + chord->rel_bass) % 12 + 12) % 12,
        .bass_midi            = bass,
        .fifth_midi           = fifth,
        .upper1_midi          = upper1,
        .upper2_midi          = upper2,
        .wide_tenth_midi      = wide_tenth,
        .inner_guide_midi     = inner_guide,
        .approach_bass_midi   = get_target_approach_bass_c(bass, next_bass),
        .passing_upper_midi   = passing_upper,
        .delta_bass_semitones = next_bass - bass,
        .is_turnaround        = is_turnaround,
        .is_final             = is_final,
        .ends_on_drum_fill    = ends_on_drum_fill
    };
    return frame;
}

/* Module 3A: Apply the active Authentic Drummer Kit (Variant A or Variant B) for the active Groove Form */
static inline bool apply_groove_drum_kit(
    GrooveFormId groove_form, int total_bars, const GeneratorOptions *opts, const MasterClockBus *clock, DrumArray *out
) {
    if (!opts->drums_enabled) return true;
    size_t groove_idx = (size_t)CLAMP((int)groove_form, 0, GROOVE_FORM_COUNT - 1);
    size_t variant_idx = (opts->drum_kit_variant == 1u) ? 1u : 0u;
    const GrooveDrumKitEntry *kit = &GROOVE_DRUM_KITS[groove_idx * 2u + variant_idx];
    GrooveContract contract = clock->contract;

    double tempo_bpm = clock->tempo_bpm;

    for (int b = 0; b < total_bars; ++b) {
        bool is_fill = opts->drum_fill_enabled && (((b + 1) % 4 == 0) || (b == total_bars - 1));
        bool prev_fill = opts->drum_fill_enabled && b > 0 && (b % 4 == 0);
        uint16_t kick_mask = (b % 2 == 0) ? kit->kick_mask_a : kit->kick_mask_b;
        int fill_style = (int)kit->fill_preset;
        double fill_cut_beat = contract.fill_start_beat;

        /* Only Pop Ballad (FILL_POP_8TH_TOM=6 & FILL_POP_16TH_LINEAR=7) emits a soft Crash Cymbal (GM 49) on Bar 5 Beat 1 */
        if (prev_fill && (fill_style == (int)FILL_POP_8TH_TOM || fill_style == (int)FILL_POP_16TH_LINEAR) &&
            !emit_drum_hit(out, contract, tempo_bpm, b, DRUM_CRASH, 0.0, 1.4, 68, false)) return false;

        for (int step = 0; step < 16; ++step) {
            uint16_t bit = (uint16_t)(1u << step);
            double beat = step * 0.25;
            if (is_fill && beat >= fill_cut_beat) continue;

            if (kit->open_hat_mask & bit) {
                if (!emit_drum_hit(out, contract, tempo_bpm, b, (DrumPiece)kit->open_top_piece, beat, 0.34, 68, false)) return false;
            } else if (kit->hat_mask & bit) {
                int sub_idx = (step % 4 == 0) ? 0 : (step % 4 == 2) ? 1 : (step % 4 == 1) ? 2 : 3;
                int hat_vel = (int)contract.hat_vel_curve[sub_idx];
                bool is_2_or_4 = (step == 4 || step == 12);
                if ((DrumPiece)kit->top_piece == DRUM_BRUSH_SWIRL) {
                    /* Hardware-audited PC 40 Quarter-Note Brush Swirl Bed (GK-03A): 4 smooth 0.95B sweeps/bar */
                    bool is_1_or_3 = (step == 0 || step == 8);
                    int b_vel = is_1_or_3 ? 62 : 54;
                    if (!emit_drum_hit(out, contract, tempo_bpm, b, DRUM_BRUSH_SWIRL, beat, 0.95, b_vel, false)) return false;
                } else if ((DrumPiece)kit->top_piece == DRUM_RIDE) {
                    if (!emit_drum_hit(out, contract, tempo_bpm, b, DRUM_RIDE, beat, 0.22, hat_vel + (is_2_or_4 ? 6 : 0), false)) return false;
                } else {
                    if (!emit_drum_hit(out, contract, tempo_bpm, b, DRUM_CLOSED_HAT, beat, 0.16, hat_vel, false)) return false;
                }
            }

            if (kit->pedal_hat_mask & bit) {
                if (!emit_drum_hit(out, contract, tempo_bpm, b, DRUM_PEDAL_HAT, beat, 0.14, 62, false)) return false;
            }

            if (kick_mask & bit) {
                int kick_vel = (groove_form == GROOVE_FORM_JAZZ)
                    ? (step == 0 ? 82 : 68)
                    : (step == 0 ? 106 : (step == 6 || step == 10 ? 98 : 90));
                if (!emit_drum_hit(out, contract, tempo_bpm, b, DRUM_KICK, beat, 0.38, kick_vel, false)) return false;
            }

            if (kit->snare_mask & bit) {
                DrumPiece sn_piece = (DrumPiece)kit->snare_piece;
                bool is_2_or_4 = (step == 4 || step == 12);
                double sn_dur = (sn_piece == DRUM_BRUSH_TAP) ? (is_2_or_4 ? 0.18 : 0.14)
                              : (sn_piece == DRUM_BRUSH_SWIRL) ? 0.42
                              : 0.32;
                int snare_vel = (sn_piece == DRUM_BRUSH_TAP)
                    ? (is_2_or_4 ? 68 : 54)
                    : (sn_piece == DRUM_BRUSH_SWIRL)
                        ? 76
                        : ((groove_form == GROOVE_FORM_PIANOSONG || groove_form == GROOVE_FORM_JAZZ_BOSSA || sn_piece == DRUM_GHOST_SNARE)
                            ? 84
                            : ((step == 12 || step == 8) ? 104 : 98));
                if (!emit_drum_hit(out, contract, tempo_bpm, b, sn_piece, beat, sn_dur, snare_vel, false)) return false;
            } else if (kit->ghost_mask & bit) {
                bool is_odd_16th = (step % 2 == 1);
                bool is_boombap_even_4a = (groove_form == GROOVE_FORM_BOOMBAP && kit->variant == 0u && step == 15);
                bool should_emit_ghost = is_boombap_even_4a ? ((b % 2) == 1) : true;
                if (should_emit_ghost) {
                    DrumPiece gh_piece = (DrumPiece)kit->ghost_piece;
                    int gh_vel = is_odd_16th ? (gh_piece == DRUM_BRUSH_SWIRL ? 54 : 52) : (gh_piece == DRUM_BRUSH_SWIRL ? 48 : 42);
                    if (!emit_drum_hit(out, contract, tempo_bpm, b, gh_piece, beat, 0.14, gh_vel, false)) return false;
                }
            }
        }

        /* 9 YouTube-Verified Bar-4 Beat-4 -> Bar-5 Beat-1 Fill Archetypes (Zero Halftime Beat-4 Snare Collisions!) */
        if (is_fill) {
            DrumPiece sn_piece = (DrumPiece)kit->snare_piece;
            DrumPiece gh_piece = (DrumPiece)kit->ghost_piece;
            DrumPiece top_piece = (DrumPiece)kit->top_piece;
            DrumPiece open_piece = (DrumPiece)kit->open_top_piece;
            if (fill_style == (int)FILL_LOFI_CHOP_2_4) {
                if (!emit_drum_hit(out, contract, tempo_bpm, b, sn_piece, 3.0, 0.24, 92, true) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, DRUM_KICK, 3.75, 0.22, 86, true) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, gh_piece, 3.75, 0.14, 56, true)) return false;
            } else if (fill_style == (int)FILL_LOFI_HALFTIME_DROP) {
                /* Halftime: Beat 3 already fired snare -> Beat 4..4& tape drop silence, 4a soft kick + ghost pickup */
                if (!emit_drum_hit(out, contract, tempo_bpm, b, DRUM_KICK, 3.75, 0.24, 82, true) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, gh_piece, 3.75, 0.14, 46, true)) return false;
            } else if (fill_style == (int)FILL_JAZZ_4FEEL_COMP) {
                int top_vel = (int)contract.hat_vel_curve[0] + 4;
                if (!emit_drum_hit(out, contract, tempo_bpm, b, top_piece, 3.0, 0.22, top_vel, false) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, DRUM_PEDAL_HAT, 3.0, 0.14, 62, false) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, top_piece, 3.5, 0.18, (int)contract.hat_vel_curve[1], false) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, sn_piece, 3.5, 0.24, 74, true)) return false;
            } else if (fill_style == (int)FILL_JAZZ_2FEEL_BRUSH) {
                bool is_brush_bed = (top_piece == DRUM_BRUSH_SWIRL);
                if (!emit_drum_hit(out, contract, tempo_bpm, b, top_piece, 3.0, is_brush_bed ? 0.95 : 0.22, is_brush_bed ? 58 : ((int)contract.hat_vel_curve[0] + 2), false) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, DRUM_PEDAL_HAT, 3.0, 0.14, 58, false) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, sn_piece, 3.5, 0.22, 62, true)) return false;
            } else if (fill_style == (int)FILL_RNB_LINEAR_POCKET) {
                if (!emit_drum_hit(out, contract, tempo_bpm, b, sn_piece, 3.0, 0.28, 96, true) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, gh_piece, 3.25, 0.14, 48, true) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, DRUM_KICK, 3.75, 0.24, 88, true)) return false;
            } else if (fill_style == (int)FILL_RNB_HALFTIME_SWELL) {
                /* Halftime Slow-Jam: Zero Beat-4 main snare -> 4.0 ghost + 4& open-hat breath swell + 4a kick pickup */
                if (!emit_drum_hit(out, contract, tempo_bpm, b, gh_piece, 3.0, 0.16, 48, true) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, open_piece, 3.5, 0.36, 64, true) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, DRUM_KICK, 3.75, 0.24, 84, true)) return false;
            } else if (fill_style == (int)FILL_POP_8TH_TOM) {
                if (!emit_drum_hit(out, contract, tempo_bpm, b, sn_piece, 3.0, 0.30, 94, true) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, DRUM_TOM_MID, 3.5, 0.30, 86, true)) return false;
            } else if (fill_style == (int)FILL_POP_16TH_LINEAR) {
                /* Drumeo Broken Linear 16th Fill: 4 snare -> 4e REST -> 4& Hi-Tom -> 4a Mid-Tom -> Bar 5 soft Crash */
                if (!emit_drum_hit(out, contract, tempo_bpm, b, sn_piece, 3.0, 0.24, 94, true) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, DRUM_TOM_HI, 3.5, 0.22, 82, true) ||
                    !emit_drum_hit(out, contract, tempo_bpm, b, DRUM_TOM_MID, 3.75, 0.26, 90, true)) return false;
            }
            /* FILL_PIANO_NEGATIVE_SPACE: Complete drum silence across Bar 4 Beat 4 (3.0..4.0) */
        }
    }
    return true;
}

/* Module 3B: Apply 1 of 2 Minimal Groove-Audition Piano Textures (Pulse or Comp) */
static inline bool apply_audition_piano(
    AuditionTextureId audition_tex, const ChordArray *chords, int total_bars,
    const GeneratorOptions *opts, const MasterClockBus *clock, NoteArray *out
) {
    GrooveContract contract = clock->contract;
    double tempo_bpm = clock->tempo_bpm;
    size_t groove_idx = (size_t)CLAMP((int)opts->groove_form, 0, GROOVE_FORM_COUNT - 1);
    size_t variant_idx = (opts->drum_kit_variant == 1u) ? 1u : 0u;
    const GrooveDrumKitEntry *kit = &GROOVE_DRUM_KITS[groove_idx * 2u + variant_idx];
    int rh_center = 61;

    WidePianoVoicing *voicings = (WidePianoVoicing *)calloc(chords->count, sizeof(WidePianoVoicing));
    if (unlikely(!voicings)) return false;
    for (size_t i = 0; i < chords->count; ++i) {
        voicings[i] = solve_wide_voicing(opts->key_root_pc, &chords->items[i], &rh_center);
    }

    double beat_cursor = 0.0;
    bool ok = true;
    for (size_t i = 0; i < chords->count && ok; ++i) {
        const ChordSpec *ch = &chords->items[i];
        const WidePianoVoicing *v = &voicings[i];
        const WidePianoVoicing *nv = &voicings[(i + 1) % chords->count];
        double dur = ch->duration_beats;
        int end_bar = (int)floor((beat_cursor + dur - 0.01) / 4.0) + 1;
        bool ends_on_drum_fill = opts->drums_enabled && opts->drum_fill_enabled &&
                                 ((end_bar % 4 == 0) || (end_bar == total_bars));

        HarmonyContextFrame frame = build_harmony_context_frame(
            opts->key_root_pc, ch, v, nv, beat_cursor,
            (i % 2 == 1), (i + 1 == chords->count), ends_on_drum_fill
        );
        bool is_even_bar = (frame.bar % 2 == 0);
        uint16_t active_bf_mask = is_even_bar ? kit->bass_follow_mask_b : kit->bass_follow_mask_a;
        uint16_t active_do_mask = is_even_bar ? kit->drum_only_kick_mask_b : kit->drum_only_kick_mask_a;
        uint16_t safe_bass_follow_mask = (uint16_t)(active_bf_mask & (uint16_t)~active_do_mask);
        double active_bass_anchors[8] = {0};
        uint8_t active_bass_count = 0;
        for (int s = 0; s < 16 && active_bass_count < 8; ++s) {
            if (safe_bass_follow_mask & (uint16_t)(1u << s)) {
                active_bass_anchors[active_bass_count++] = s * 0.25;
            }
        }
        bool clear_comp_on_fill = frame.ends_on_drum_fill && (contract.comp_fill_action == COMP_FILL_CLEAR_BEAT4);
        double fill_cut_beat = contract.fill_start_beat;

        uint16_t emitted_pc_mask = 0;
        #define MARK_PC(midi_val) do { \
            int _pc = (((midi_val) % 12) + 12) % 12; \
            emitted_pc_mask |= (uint16_t)(1u << _pc); \
        } while (0)

        /* Enforce 1-5-10 Wide Open Tenth Pop Voicing for Lo-Fi Hip-Hop, Pop Ballad, and Piano Song */
        bool is_wide_pop_spread =
            (opts->groove_form == GROOVE_FORM_BOOMBAP) ||
            (opts->groove_form == GROOVE_FORM_LOFI_HALFTIME) ||
            (opts->groove_form == GROOVE_FORM_POP) ||
            (opts->groove_form == GROOVE_FORM_POP_16TH_BALLAD) ||
            (opts->groove_form == GROOVE_FORM_PIANOSONG) ||
            (opts->groove_form == GROOVE_FORM_PIANOSONG_CINEMATIC);

        int top_wide_midi = is_wide_pop_spread
            ? frame.wide_tenth_midi
            : v->rh_notes[v->rh_count - 1];
        int r1_midi = v->rh_notes[0];
        int r2_midi = (v->rh_count > 1) ? v->rh_notes[1] : frame.upper2_midi;
        int r3_midi = (v->rh_count > 2) ? v->rh_notes[2] : frame.inner_guide_midi;

        if (audition_tex == AUDITION_PULSE) {
            /* Variant A (PT-00A..PT-09A): True Horizontal Broken Arpeggio Wave (1 -> 5 -> Inner -> Wide 10th) */
            bool is_16th_wave =
                (opts->groove_form == GROOVE_FORM_POP_16TH_BALLAD) ||
                (opts->groove_form == GROOVE_FORM_PIANOSONG_CINEMATIC) ||
                (opts->groove_form == GROOVE_FORM_RNB);
            double step1 = is_16th_wave ? 0.25 : 0.5;
            double step2 = is_16th_wave ? 0.50 : 1.0;
            double step3 = is_16th_wave ? 0.75 : 1.5;

            ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, frame.bass_midi, false, 0.0,
                                (dur - 0.08 < 1.85) ? (dur - 0.08) : 1.85, 75, 0.0)
              && emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, frame.fifth_midi, false, step1,
                                (dur - step1 - 0.08 < 1.55) ? (dur - step1 - 0.08) : 1.55, 60, 0.0)
              && emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, r1_midi, true, step2, 1.3, 62, 0.0);
            MARK_PC(frame.bass_midi);
            MARK_PC(frame.fifth_midi);
            MARK_PC(r1_midi);

            if (ok && dur >= 2.0) {
                ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, top_wide_midi, true, step3, 1.4, 69, 0.0);
                MARK_PC(top_wide_midi);
            }
            if (ok && dur >= 4.0) {
                double mid_anchor = snap_beat_to_mask_anchor(2.0, safe_bass_follow_mask);
                ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, r2_midi, true, 2.0, 0.95, 60, 0.0)
                  && emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, frame.bass_midi, false, mid_anchor, 1.1, 70, 0.0);
                MARK_PC(r2_midi);
                if (ok && !clear_comp_on_fill) {
                    ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, top_wide_midi, true, 3.0, 0.85, 66, 0.0)
                      && emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, r3_midi, true, 3.5, 0.45, 57, 0.0);
                    MARK_PC(top_wide_midi);
                    MARK_PC(r3_midi);
                }
            }
        } else {
            /* Variant B (PT-00B..PT-09B): Bar-Aware GrooveContractV2 LH Anchor Lock + Broken Rocking */
            double d0 = (dur - 0.08 < 1.45) ? (dur - 0.08) : 1.45;
            ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, frame.bass_midi, false, 0.0, d0, 75, 0.0);
            MARK_PC(frame.bass_midi);

            /* Rule 1: Exact Bar-Aware LH Bass Lock onto safe_bass_follow_mask (never doubles drum_only_kick_mask) */
            uint8_t sec_kick_emitted = 0;
            uint8_t max_sec_anchors = (contract.bass_feel == BASS_FEEL_WALKING_4) ? 3u : 2u;
            for (uint8_t k = 0; k < active_bass_count && k < 8 && sec_kick_emitted < max_sec_anchors && ok; ++k) {
                double kb = active_bass_anchors[k];
                if (kb <= 0.05 || kb >= dur - 0.2) continue;
                if (clear_comp_on_fill && kb >= fill_cut_beat) continue;
                double next_k = (k + 1 < active_bass_count && active_bass_anchors[k + 1] > kb)
                    ? active_bass_anchors[k + 1] : dur;
                double k_dur = CLAMP(next_k - kb - 0.06, 0.32, 0.75);
                int lh_m = (sec_kick_emitted == 1 && is_wide_pop_spread) ? frame.fifth_midi : frame.bass_midi;
                ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, lh_m, false, kb, k_dur,
                                    sec_kick_emitted == 0 ? 69 : 64, 0.0);
                MARK_PC(lh_m);
                ++sec_kick_emitted;
            }

            /* Broken LH 5th step on 0.25 or 0.5 (never clumped at 0.0 and never colliding with drum_only_kick_mask) */
            double lh_fifth_slot = (contract.grid == GROOVE_SIXTEENTH) ? 0.25 : 0.5;
            if (active_do_mask & (uint16_t)(1u << (int)llround(lh_fifth_slot * 4.0))) {
                lh_fifth_slot = 0.25;
            }
            if (ok && lh_fifth_slot < dur - 0.2) {
                ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, frame.fifth_midi, false, lh_fifth_slot, 0.72, 58, 0.0);
                MARK_PC(frame.fifth_midi);
            }

            /* Alternating Top-10th and Thumb Inner-Voice Broken Rocking */
            const double rock_beats[7] = {0.25, 0.75, 1.25, 1.5, 2.0, 2.5, 3.0};
            const int rock_midis[7] = {
                r1_midi, top_wide_midi, r2_midi, r1_midi, r3_midi, top_wide_midi, r2_midi
            };
            const int rock_vels[7] = {57, 67, 60, 57, 59, 69, 58};
            for (int j = 0; j < 7 && ok; ++j) {
                double ob = rock_beats[j];
                if (ob >= dur - 0.12) continue;
                if (clear_comp_on_fill && ob >= fill_cut_beat) continue;
                ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, rock_midis[j], true, ob, 0.52, rock_vels[j], 0.0);
                MARK_PC(rock_midis[j]);
            }

            /* Rule 4: Turnaround Fill Pickup Bass locked to contract.bass_pickup_beat (skipped when has_bass_pickup == false) */
            if (ok && dur >= 4.0 && !frame.is_final && frame.ends_on_drum_fill && contract.has_bass_pickup) {
                ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, frame.approach_bass_midi, false, contract.bass_pickup_beat, 0.24, 58, 0.0);
            }
        }

        /* Harmony Contract Completeness Guarantee in C17 (spread across broken off-beats, never clumped at 0.0) */
        int shell_pc = ((frame.fifth_midi % 12) + 12) % 12;
        if (ok && !(emitted_pc_mask & (uint16_t)(1u << shell_pc))) {
            emitted_pc_mask |= (uint16_t)(1u << shell_pc);
            double sh_slot = (dur >= 2.0) ? 0.5 : 0.25;
            ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, frame.fifth_midi, false,
                                sh_slot < dur - 0.12 ? sh_slot : 0.0, dur > 1.3 ? 1.1 : dur - 0.1, 57, 0.0);
        }
        const double fallback_slots[5] = {0.5, 1.0, 1.75, 2.25, 3.0};
        for (size_t k = 0; k < v->rh_count && ok; ++k) {
            int rh_m = v->rh_notes[k];
            int pc = ((rh_m % 12) + 12) % 12;
            if (!(emitted_pc_mask & (uint16_t)(1u << pc))) {
                emitted_pc_mask |= (uint16_t)(1u << pc);
                double slot = fallback_slots[k % 5];
                if (slot >= dur - 0.15) slot = 0.25;
                ok = emit_grid_note(out, contract, tempo_bpm, beat_cursor, dur, rh_m, true,
                                    slot, dur - slot > 0.88 ? 0.8 : dur - slot - 0.08, 59, 0.0);
            }
        }
        #undef MARK_PC
        beat_cursor += dur;
    }

    free(voicings);
    return ok;
}

#endif /* HARMONY_ENGINE_H */
`;

const TEMPLATE_TO_C_ENUM: Record<TemplateId, string> = {
  // 7 Pure 4-Bar Loops (16 Beats)
  '1645': 'TPL_LYRICAL_1645',
  pot_4bar: 'TPL_POT_4BAR',
  spot_4bar: 'TPL_SPOT_4BAR',
  straight_251_4bar: 'TPL_STRAIGHT_251_4BAR',
  lady_bird_turnaround: 'TPL_LADY_BIRD_TURNAROUND',
  backdoor_cadence: 'TPL_BACKDOOR_CADENCE',
  minor_cesh_4bar: 'TPL_MINOR_CESH_4BAR',
  // 18 Complete 8-Bar Progressions (32 Beats)
  '4536251': 'TPL_ROYAL_ROAD_4536251',
  canon: 'TPL_CANON_STEPWISE',
  jazz: 'TPL_JAZZ_II_V_I',
  autumn_leaves: 'TPL_AUTUMN_LEAVES',
  take_a_train: 'TPL_TAKE_A_TRAIN',
  blue_bossa: 'TPL_BLUE_BOSSA',
  all_the_things: 'TPL_ALL_THE_THINGS',
  coltrane_changes: 'TPL_COLTRANE_CHANGES',
  rhythm_changes_a: 'TPL_RHYTHM_CHANGES_A',
  rhythm_changes_b: 'TPL_RHYTHM_CHANGES_B',
  minor_blues_sad: 'TPL_MINOR_BLUES_SAD',
  bossa_girl_ipanema: 'TPL_BOSSA_GIRL_IPANEMA',
  starlight_brick: 'TPL_STARLIGHT_BRICK',
  pennies_turnaround: 'TPL_PENNIES_TURNAROUND',
  neo_soul_chromatic: 'TPL_NEO_SOUL_CHROMATIC',
  andalusian_epic: 'TPL_ANDALUSIAN_EPIC',
  modal_dorian_so_what: 'TPL_MODAL_DORIAN_SO_WHAT',
  gospel_plagal_walk: 'TPL_GOSPEL_PLAGAL_WALK',
  // Extended Square Forms (12-Bar & 32-Bar)
  jazz_blues_12bar: 'TPL_JAZZ_BLUES_12BAR',
  nested: 'TPL_NESTED_CANON_ROYAL',
};

export function buildGnuC17MainCode(config: GeneratorConfig): string {
  const activeGroove: GrooveModeId = config.groove ?? 'boombap';
  const grooveSpec = GROOVE_MODE_META[activeGroove];
  const activeDrumVariant = config.drumKitVariant === 1 ? 1 : 0;
  const activeAudition: GrooveAuditionTextureId = config.auditionTexture ?? 'groove_comp';
  const auditionSpec = AUDITION_TEXTURE_META[activeAudition];
  // Frozen AFE C17 header defines 2 audition enums (AUDITION_PULSE, AUDITION_COMP); Slot C maps cleanly to AUDITION_COMP.
  const c17AuditionEnum =
    auditionSpec.cEnumName === 'AUDITION_PULSE' ? 'AUDITION_PULSE' : 'AUDITION_COMP';

  return `/* main.c — GNU C17 (-std=gnu17) ESP32-S3 & CLI Driver synced with Harmonic Atelier Workbench */
#include "harmony_engine.h"

int main(void) {
    /* C17 compound literal / designated initializer synced with current UI parameters */
    const GeneratorOptions opts = {
        .tpl                     = ${TEMPLATE_TO_C_ENUM[config.template]},
        .groove_form             = ${grooveSpec.cEnumName},
        .drum_kit_variant        = ${activeDrumVariant}u,
        .audition_texture        = ${c17AuditionEnum},
        .key_root_pc             = ${config.keyRootPc},
        .tempo_bpm               = ${config.tempoBpm.toFixed(1)},
        .secondary_dominant_prob = 0.30,
        .modal_interchange_prob  = 0.30,
        .rhythmic_displacement   = true,
        .drums_enabled           = ${config.drumsEnabled ? 'true' : 'false'},
        .drum_fill_enabled       = ${config.drumFillEnabled ? 'true' : 'false'},
        .seed                    = ${config.seed >>> 0}u
    };

    /* Module 1: Lock Master Groove Form FIRST & Initialize Unified 96-PPQN Clock Bus */
    const GrooveContract gc = MASTER_GROOVE_CONTRACTS[opts.groove_form];
    const MasterClockBus master_clock = init_master_clock_bus(opts.tempo_bpm, gc);

    /* GNU __attribute__((cleanup)) automatically frees dynamic arrays on scope exit */
    ATTR_CLEANUP(chord_array_free) ChordArray base = {0};
    ATTR_CLEANUP(chord_array_free) ChordArray progression = {0};
    ATTR_CLEANUP(drum_array_free)  DrumArray  drum_events = {0};
    ATTR_CLEANUP(note_array_free)  NoteArray  piano_events = {0};

    Mulberry32 rng = { .state = opts.seed };

    /* Module 2: Independent Harmony Progression Generator */
    if (!build_template(opts.tpl, &base) ||
        !mutate_progression(&base, &opts, &rng, &progression)) {
        fprintf(stderr, "Allocation failed in GNU C17 harmony engine\\n");
        return 1;
    }

    double total_beats = 0.0;
    for (size_t i = 0; i < progression.count; ++i) total_beats += progression.items[i].duration_beats;
    int total_bars = (int)ceil(total_beats / 4.0);

    /* Module 3: Render Locked Groove Drum Kit + Minimal Groove-Audition Texture */
    bool drum_ok = apply_groove_drum_kit(opts.groove_form, total_bars, &opts, &master_clock, &drum_events);
    bool piano_ok = apply_audition_piano(opts.audition_texture, &progression, total_bars, &opts, &master_clock, &piano_events);

    if (!drum_ok || !piano_ok) {
        fprintf(stderr, "Allocation failed in GNU C17 drum/piano renderer\\n");
        return 1;
    }

    size_t fill_hits = 0;
    for (size_t i = 0; i < drum_events.count; ++i) {
        if (drum_events.items[i].is_fill) ++fill_hits;
    }

    printf("=== Harmonic Atelier (GNU C17) 4/4 Progression @ %.0f BPM ===\\n", opts.tempo_bpm);
    printf("Unified Clock: %u PPQN (%u ticks/bar, %u us/tick) | Groove Contract: %s (swing=%.4f, rh_layback=+%.3f beats)\\n",
           master_clock.ppqn, master_clock.ticks_per_bar, master_clock.us_per_tick,
           gc.label, gc.swing_ratio, gc.rh_layback_beats);
    printf("Minimal Audition Mode: %s | Groove Drum Kit Footprint: %zu bytes (20 Kits = 10 Grooves x 2 Drummer Variants)\\n\\n",
           opts.audition_texture == AUDITION_PULSE ? "Pulse (Downbeat + Kick Anchor)" : "Comp (Grid-Aware Swing)",
           sizeof(GROOVE_DRUM_KITS));

    double beat = 0.0;
    for (size_t i = 0; i < progression.count; ++i) {
        const ChordSpec *ch = &progression.items[i];
        bool flat = (opts.key_root_pc == 5 || opts.key_root_pc == 10 ||
                     opts.key_root_pc == 3 || opts.key_root_pc == 8 ||
                     ch->rel_root == 1 || ch->rel_root == 3 ||
                     ch->rel_root == 8 || ch->rel_root == 10);
        const char *root = pc_to_name(opts.key_root_pc + ch->rel_root, flat);
        const char *bass = pc_to_name(opts.key_root_pc + ch->rel_bass, flat);
        char sym[40];
        if (strcmp(root, bass) != 0) {
            snprintf(sym, sizeof(sym), "%s%s/%s", root, ch->quality, bass);
        } else {
            snprintf(sym, sizeof(sym), "%s%s", root, ch->quality);
        }

        printf("Bar %2d Beat %5.1f | %-12s | %-10s",
               (int)(beat / 4.0) + 1, beat, sym, ch->roman);
        if (ch->mutation_note[0] != '\\0') {
            printf(" [%s]", ch->mutation_note);
        }
        putchar('\\n');
        beat += ch->duration_beats;
    }

    printf("\\nGenerated %zu Master Drum hits (%zu Fill hits) & %zu Drum-Aligned C3-C4 MIDI events (sample band: %s).\\n",
           drum_events.count, fill_hits, piano_events.count,
           piano_events.count > 0 ? midi_register_band(piano_events.items[0].midi_note) : "N/A");
    return 0;
}
`;
}
