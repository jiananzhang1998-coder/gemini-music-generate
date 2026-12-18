#ifndef GEMINI_COMP_H
#define GEMINI_COMP_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* ============================================================================
 * AuraFlow (AFE) x Gemini Comp 3.0 Read-Only C17 Asset Interface
 * ============================================================================
 * Design Contract:
 *  - Fixed 4/4 straight-beat grid: 3000 units/beat, 12000 units/bar,
 *    24000 units per 2-bar odd/even song-bar cycle.
 *  - Odd/Even phase follows song-absolute 0-based bar parity (bar & 1):
 *      even index (0,2,4... -> "奇小节" Bar 1,3,5...) reads [0, 11999]
 *      odd  index (1,3,5... -> "偶小节" Bar 2,4,6...) reads [12000, 23999]
 *  - NO upper-register melody sparkles (> C5 / MIDI 72) in Comp:
 *    high-register melody & ornamentation belong strictly to AFE Lead.
 *  - Left-Hand piano accompaniment (bass anchor, wide-10th flow, Bar-4 LH
 *    pickup) is RETAINED via explicit hand/gesture metadata so full two-hand
 *    pianist feel survives while AFE host coordinates with standalone Bass.
 *  - Pure read-only tables & bounded lookup API. No dynamic allocation,
 *    no swing/humanize clock, no CC64 pedal stream, no GM program selection.
 * ============================================================================ */

/* ----------------------------------------------------------------------------
 * 1. Written event and pattern schema
 * ---------------------------------------------------------------------------- */

typedef enum {
    GA_HAND_RH_ONLY   = 0, /* Right-hand harmonic accompaniment */
    GA_HAND_BOTH      = 1, /* Synchronized LH anchor + RH voicing */
    GA_HAND_LH_ONLY   = 2  /* Retained LH wide-10th / shell / bass-lock step */
} ga_comp_hand_t;

typedef enum {
    GA_GEST_FULL_BLOCK      = 0, /* Full current voicing (1-3 + opt 4th) */
    GA_GEST_UPPER_DYAD      = 1, /* Guide-preserving two-voice response (<= C5) */
    GA_GEST_INNER_THUMB     = 2, /* Single quiet inner-thumb ghost voice */
    GA_GEST_TOP_VOICE_ONLY  = 3, /* Single upper chord voice inside C3-C5 (not >C5 Lead!) */
    GA_GEST_ROLL_UP         = 4, /* Bottom-to-top harp/velvet roll; finger_gap_ms > 0 */
    GA_GEST_ROLL_DOWN       = 5, /* Top-down raindrop / descending arp inside C3-C5 */
    GA_GEST_CRUSHED_GRACE   = 6, /* Diatonic crushed grace hammer-on into cluster */
    GA_GEST_ARP_UP          = 7, /* Single ascending arp step from current voicing */
    GA_GEST_LH_10TH_STEP    = 8, /* Retained LH 1-5-8-9-10 wide-10th arpeggio step */
    GA_GEST_QUARTAL_CLUSTER = 9, /* Modern R&B quartal/close cluster voicing */
    GA_GEST_SOLO_TURNAROUND = 10, /* GK-08/09 Beat-4 piano solo turnaround note (<= C5) */
    GA_GEST_ALBERTI         = 11 /* Low, high, middle, high from the solved grip */
} ga_comp_gesture_kind_t;


/* A BOTH event has an explicit LH step and an independent RH gesture.
 * Zero is invalid, including for plain blocks. */
typedef enum {
    GA_STEP_GRIP = 1, GA_STEP_LOW, GA_STEP_MIDDLE, GA_STEP_HIGH, GA_STEP_RESOLVE,
    GA_STEP_LOW_PAIR, GA_STEP_HIGH_PAIR,
    GA_STEP_BASS_ANCHOR, GA_STEP_FIFTH, GA_STEP_OCTAVE, GA_STEP_NINTH,
    GA_STEP_UPPER_9_10, GA_STEP_RETURN
} ga_comp_step_role_t;

enum {
    GA_GEST_TIE = 1u, GA_GEST_CUT = 2u, GA_GEST_LIGHT_REPLY = 4u,
    GA_GEST_LENGTHEN_REPLY = 8u, GA_GEST_RELEASE_COLOR = 16u,
    GA_GEST_ACCENT = 32u /* The written push keeps its width and touch on a repeat. */
};

typedef struct {
    uint8_t hand, gesture, step_role;
    uint8_t voice_count; /* RH attack width, or one for a sole left hand */
    uint8_t finger_gap_ms;
    uint8_t flags;
} ga_comp_gesture_t;

typedef struct {
    uint16_t at_units, dur_units, selector;
    uint8_t velocity, op_flags;
    ga_comp_gesture_t action;
} ga_comp_event_t;

enum { GA_ROW_A = 1u, GA_ROW_B = 2u, GA_BOTH_ROWS = 3u };
enum { GA_REGULAR = 0, GA_DRUM_FILL = 1, GA_DRUMS_OFF = 2 };

typedef struct {
    uint16_t pattern_id, weight_x10, total_units, event_count;
    uint8_t gk_index, row_mask, density, bar_use;
    const ga_comp_event_t *events;
} ga_comp_pattern_t;

/* Core bounded query API (Section 5) */
size_t ga_comp_pattern_count(uint8_t gk_index);
const ga_comp_pattern_t *ga_comp_pattern_at(uint8_t gk_index, size_t ordinal);

/* Direct lookup by stable pattern_id (returns NULL if not found) */
const ga_comp_pattern_t *ga_comp_pattern_by_id(uint16_t pattern_id);
size_t ga_comp_total_pattern_count(void);

/* ----------------------------------------------------------------------------
 * 2. Companion Voicing, Register, LH-Retention & AFE Path Binding Side Table
 *    Keyed by pattern_id.
 * ---------------------------------------------------------------------------- */

typedef enum {
    GA_STYLE_LOFI      = 0, /* GK-00, GK-01 */
    GA_STYLE_JAZZ      = 1, /* GK-02, GK-03 */
    GA_STYLE_RNB       = 2, /* GK-04, GK-05 */
    GA_STYLE_POP       = 3, /* GK-06, GK-07 */
    GA_STYLE_PIANOSONG = 4  /* GK-08, GK-09 */
} ga_comp_style_t;

typedef enum {
    GA_ORIGIN_GEMINI_CORE_NEW     = 0, /* 30 core Gemini PT-xxA/B/C (new body) */
    GA_ORIGIN_GEMINI_CORE_VARIANT = 1, /* Gemini core retaining performance variant */
    GA_ORIGIN_AFE_REUSE_BODY      = 2, /* Adopted distinct AFE E... body */
    GA_ORIGIN_SIGNATURE           = 4, /* Adopted rhythm and gesture only */
    GA_ORIGIN_COMPANION_DERIVED   = 3  /* Fill / Drums-Off / Narrow companion */
} ga_comp_origin_t;

typedef enum {
    GA_PATH_DIRECT_EXTERNAL = 0, /* Ready now: Generic (50) + 17 BLOCK/CHOP textures */
    GA_PATH_GROUP_HEAD_HOOK = 1, /* Needs host group-head hook on self-rhythmic ARP/ROLL/WASH/ANSWER */
    GA_PATH_LOFI_DEDICATED  = 2, /* Lo-fi dedicated (ID 52): BED / SUPPORT / ANSWER */
    GA_PATH_PIANOSONG_FLOW  = 3  /* Pianosong dedicated (ID 51): Two-Hand / Piano Flow */
} ga_comp_entry_path_t;

typedef enum {
    GA_LH_NONE              = 0, /* Pure RH-only (e.g. AFE universal / Piano Flow RH cell) */
    GA_LH_LOCKED_ANCHOR     = 1, /* Retained LH bass anchor locked to GK bass_follow_mask */
    GA_LH_SHELL_GUIDE       = 2, /* Retained LH shell (1-7 / 1-3) cooperating with Bass */
    GA_LH_WIDE_10TH_FLOW    = 3, /* Retained LH 1-5-10 / 1-5-8-9-10 / 1-5-9-10-9-5 */
    GA_LH_OCTAVE_EPIC       = 4  /* Retained LH octave anchor for Pop/Cinematic */
} ga_comp_lh_mode_t;

typedef enum {
    GA_LOFI_ROLE_ANY     = 0,
    GA_LOFI_ROLE_BED     = 1,
    GA_LOFI_ROLE_SUPPORT = 2,
    GA_LOFI_ROLE_ANSWER  = 3
} ga_comp_lofi_role_t;

typedef enum {
    GA_DUAL_STEP_NA            = 0, /* GK has no dual-marked step */
    GA_DUAL_STEP_REST          = 1, /* Explicitly rests on the dual-marked step */
    GA_DUAL_STEP_SUSTAIN_ACROSS = 2, /* Prior voicing sustains cleanly across (no new head) */
    GA_DUAL_STEP_STRIKE        = 3  /* Intentional musical strike */
} ga_comp_dual_step_policy_t;

/* Bitflags for ga_comp_voice_spec_t.spec_flags */
enum {
    GA_SPEC_NARROW_FALLBACK   = 1u << 0, /* Narrow-register variant (48-60 or Lo-fi 50-72) */
    GA_SPEC_FLOW_WHITELIST_OK = 1u << 1, /* 4/4 straight, <=8 ev/bar, whole-chord (Flow eligible) */
    GA_SPEC_HAS_LH_PICKUP     = 1u << 2, /* Retains optional Bar-4 LH chromatic pickup metadata */
    GA_SPEC_CONTAINS_ROLL     = 1u << 3, /* Uses group-head + internal finger stagger */
    GA_SPEC_ALLOWS_BEAT4_SOLO = 1u << 4, /* GK-08/09 Bar-4 solo piano turnaround */
    GA_SPEC_PRIMARY_ROLL = 1u << 5,
    GA_SPEC_STRAIGHT_ONLY = 1u << 6
};

typedef enum {
    GA_TEXTURE_BLOCK = 1, GA_TEXTURE_BROKEN_ARP, GA_TEXTURE_WAVE_10TH,
    GA_TEXTURE_DYAD_GROOVE, GA_TEXTURE_ROLL_WASH, GA_TEXTURE_HYBRID
} ga_comp_texture_family_t;

typedef enum {
    GA_SOLO_SELF_SUFFICIENT = 1, GA_SOLO_SWITCH_COMPANION
} ga_comp_solo_policy_t;

typedef struct {
    uint16_t pattern_id;
    uint16_t group_root_id;      /* Stable group identity linking Regular / Fill / DrumsOff / Narrow */
    uint16_t fill_companion_id;  /* 0 if none */
    uint16_t drums_off_id;       /* 0 if none */
    uint16_t narrow_variant_id;  /* 0 if self is already narrow */
    uint16_t afe_source_id;      /* Original AFE ID (e.g. 65, 66, 67, 1379, 1417) or 0 for Gemini core */
    uint8_t  style;              /* ga_comp_style_t */
    uint8_t  origin;             /* ga_comp_origin_t */
    uint8_t  entry_path;         /* ga_comp_entry_path_t */
    uint8_t  primary_tex_id;     /* Canonical AFE texture case ID (0..52) */
    uint8_t  secondary_tex_id;   /* Secondary AFE texture case ID (0..52, or 255 if none) */
    uint8_t  rh_min_midi;        /* Hard RH lower bound (48=C3 or 50=D3) */
    uint8_t  rh_max_midi;        /* Hard RH upper bound (60=C4 narrow or 72=C5 standard; NEVER >72) */
    uint8_t  min_attack_voices;  /* Minimum RH width in a playable full window */
    uint8_t  norm_attack_voices; /* Typical written RH width */
    uint8_t  max_attack_voices;  /* Written RH cap, independent of solved pool size */
    uint8_t  peak_held_keys;     /* Nominal pattern peak including LH; a four-note altered shell may also carry its LH anchor */
    uint8_t  lh_mode;            /* ga_comp_lh_mode_t (LH retained!) */
    uint8_t  lofi_role;          /* ga_comp_lofi_role_t */
    uint8_t  dual_step_policy;   /* ga_comp_dual_step_policy_t */
    uint8_t  spec_flags;         /* GA_SPEC_* bitmask */
    uint16_t lh_pickup_units;    /* Bar-4 LH pickup position in bar (e.g. 11250 = 4a) or 0 */
    uint8_t texture_family;       /* ga_comp_texture_family_t */
    uint8_t solo_policy;          /* ga_comp_solo_policy_t */
    uint8_t voicing_arch;         /* ga_comp_voicing_arch_t */
    const char *code;            /* Stable ID string: "PT-00A".."PT-09C" or "AFE-00D".."AFE-09D" */
    const char *afe_body_ref;    /* "NEW" or "E001"/"E005"/"E285"/etc. */
    const char *pedal_tail_hint; /* Host pedal expectation (no CC64 emitted here) */
} ga_comp_voice_spec_t;

const ga_comp_voice_spec_t *ga_comp_voice_spec_by_id(uint16_t pattern_id);
size_t ga_comp_voice_spec_count(void);
const ga_comp_voice_spec_t *ga_comp_voice_spec_at(size_t index);

/* Direct views into the event arrays. No separate override registry. */
const ga_comp_gesture_t *ga_comp_gesture_for_event(uint16_t pattern_id, uint16_t event_index);
size_t ga_comp_gesture_count(void);
const ga_comp_gesture_t *ga_comp_gesture_at(size_t index);

/* ----------------------------------------------------------------------------
 * 4. Footprint & Diagnostics Helpers
 * ---------------------------------------------------------------------------- */
size_t ga_comp_rodata_bytes_estimate(void);

/* ----------------------------------------------------------------------------
 * 5. Full-Replacement C17 Comp Realization Engine ABI
 *    Owns: voicing architecture (Drop 2 / Drop 3 / Drop 2&4 / Hisaishi Inner-2nd),
 *    Berklee harmonic priority, Slash-Chord priority, actual-Bass b9/clearance
 *    avoidance, Two-Phase voicing, Option A harmony-aware transitions & diatonic
 *    crushed graces, rolled-chord group_id/roll_offset_ms expansion, cross-window
 *    voice-leading continuity, and 4-level graceful fallback.
 *
 *    AFE Host retains: locked chords, register_by_role, actual Bass, single
 *    GrooveContract 2.0 clock/swing/humanize (afe_gk_performed_tick on group_head),
 *    CC64 sustain pedal, MIDI output, Drums/Bass/Pad, and post-backing Lead.
 *
 *    Zero dynamic allocation, zero mutable global state (ESP32-S3 safe).
 * ---------------------------------------------------------------------------- */

#define GA_COMP_UNITS_PER_BEAT  3000u
#define GA_COMP_UNITS_PER_BAR   12000u
#define GA_COMP_UNITS_PER_2BAR  24000u
#define GA_COMP_NO_PC           255u
#define GA_COMP_NO_MIDI         (-1)
#define GA_DENSITY_SIMPLE_FLAG  0x80u /* Lighter repeats and ornaments. Only unbound auto-draws prefer the sparsest family. */

typedef enum {
    GA_ARCH_DROP_2             = 0, /* Jazz / Lo-fi compact rootless Drop 2 */
    GA_ARCH_DROP_3             = 1, /* R&B Neo-Soul / Slow-Jam / Brush open Drop 3 */
    GA_ARCH_DROP_2_4           = 2, /* Pop / Cinematic open spread Drop 2&4 */
    GA_ARCH_HISAISHI_INNER_2ND = 3  /* Pianosong acoustic inner-2nd sparkling add9/maj9 */
} ga_comp_voicing_arch_t;

typedef enum {
    GA_FALLBACK_NONE            = 0, /* Exact pattern & full voicing realized */
    GA_FALLBACK_NARROW          = 1, /* Auto-switched to narrow companion (48-60 / 50-72) */
    GA_FALLBACK_REDUCED_VOICES  = 2, /* Narrow register: dropped P5/dupRoot/7th cleanly */
    GA_FALLBACK_MINIMAL_PATTERN = 3, /* Short/empty window: emitted single clean block */
    GA_FALLBACK_REST            = 4  /* Unplayable register/window: clean musical rest (0 notes) */
} ga_comp_fallback_t;

/* Bitflags for ga_comp_note_out_t.flags */
enum {
    GA_NOTE_GROUP_HEAD           = 1u << 0, /* One non-grace anchor per complete group. May sort after a grace. */
    GA_NOTE_ROLL_MEMBER          = 1u << 1, /* Staggered roll finger; keep roll_offset_ms verbatim */
    GA_NOTE_GRACE                = 1u << 2, /* Diatonic crushed grace (negative roll_offset_ms) */
    GA_NOTE_TRANSITION           = 1u << 3, /* Option A harmony-aware transition into next_chord */
    GA_NOTE_CROSS_TIE_OK         = 1u << 4, /* Common tone allowed to ring smoothly into next chord */
    GA_NOTE_RELEASE_BEFORE_SNARE = 1u << 5, /* Crisp release cue before snare/fill boundary */
    GA_NOTE_ACCENT               = 1u << 6  /* Written accent transmitted to the phrase player */
};

/* Locked chord contract provided by AFE HarmonicPlan */
typedef struct {
    uint8_t  root_pc;        /* 0..11 (C=0 .. B=11) */
    uint8_t  bass_pc;        /* 0..11 (if != root_pc -> Slash Chord Priority!) */
    uint16_t chord_pc_mask;  /* 12-bit mask of all chord tones */
    uint16_t stable_pc_mask; /* 12-bit mask of R/3/5/7 core tones */
    uint16_t color_pc_mask;  /* 12-bit mask of extensions (9/11/13/6/add9/#11) */
    uint8_t  third_pc;       /* 0..11 or GA_COMP_NO_PC (255) for sus/power chords */
    uint8_t  seventh_pc;     /* 0..11 or GA_COMP_NO_PC (255) for triads/6th */
    uint16_t key_scale_mask; /* 12-bit active key scale mask for diatonic graces (0 = chromatic fallback) */
    uint8_t  is_final_chord; /* 1 if final cadence chord of section/song */
    uint8_t  guide;          /* Optional. 0=none, bits 0..3=interval, bit 4=descend a semitone. */
    uint16_t avoid_pc_mask;  /* Absolute pitch classes vetoed by the host harmony contract */
} ga_comp_chord_t;

/* Identity of a reduced grip. A written sixth takes the seventh's place on 6/9 chords. */
static inline uint8_t ga_comp_third_or_sus(const ga_comp_chord_t *ch) {
    if (ch->third_pc < 12u) return ch->third_pc;
    const uint8_t fourth = (ch->root_pc + 5u) % 12u;
    const uint8_t second = (ch->root_pc + 2u) % 12u;
    if (ch->stable_pc_mask & (1u << fourth)) return fourth;
    if (ch->stable_pc_mask & (1u << second)) return second;
    return GA_COMP_NO_PC;
}

static inline uint16_t ga_comp_guide_mask(const ga_comp_chord_t *ch) {
    uint16_t mask = 0;
    uint8_t third = ga_comp_third_or_sus(ch);
    if (third < 12u) mask |= (uint16_t)(1u << third);
    if (ch->seventh_pc < 12u) mask |= (uint16_t)(1u << ch->seventh_pc);
    else mask |= ch->chord_pc_mask & (1u << ((ch->root_pc + 9u) % 12u));
    return mask;
}

/* Single-window Comp realization request from AFE Host (one Comp per window) */
typedef struct {
    uint8_t  gk_index;              /* 0..9 (AFE GK 1..10 mapped to 0..9) */
    uint8_t  drum_row;              /* GA_ROW_A (1) or GA_ROW_B (2) */
    uint16_t song_bar;              /* 0-based absolute song bar (bar & 1 selects 2-bar phase!) */
    uint16_t bar_offset_units;      /* Window start inside bar: 0..11999 (e.g. 0 or 6000 for split bar) */
    uint16_t window_dur_units;      /* Window duration in straight units (e.g. 6000, 12000) */
    uint8_t  bar_use;               /* GA_REGULAR (0), GA_DRUM_FILL (1), GA_DRUMS_OFF (2) */
    uint8_t  lofi_role;             /* GA_LOFI_ROLE_ANY/BED/SUPPORT/ANSWER */
    uint8_t  density_hint;          /* 0=sparse, 1=medium, 2=busy (used when pattern_id==0) */
    uint8_t  phrase_bar_pos;        /* 0..3 within 4-bar phrase for dynamic arc [-4, 0, +6, +2] */

    /* Instrument register & coordination contracts from AFE */
    uint8_t  reg_lo;                /* Host RH register_by_role floor (e.g. 48 or 50) */
    uint8_t  reg_hi;                /* Host register_by_role ceiling (capped <= 72 C5) */
    uint8_t  max_voices;            /* Host max attack voices (1..4; 0 -> pattern default) */
    uint8_t  actual_bass_midi;      /* Scalar Bass reference when bass_at is NULL. 0 means silence. */
    uint8_t  lead_floor_midi;       /* Optional Lead floor ceiling to yield below (0 if none) */
    uint8_t  pianosong_unknown_lead;/* 1 -> strict 48..60 3-distinct-PC route (PLANNED_UNKNOWN) */
    uint8_t  require_flow_whitelist;/* 1 -> restrict selection to GA_SPEC_FLOW_WHITELIST_OK */
    uint8_t  allow_lh_inner;        /* 0 = yield low anchors to Bass; 1 = allow LH bass/inner guide */

    /* An explicit pattern_id overrides auto-selection. Canonical requests
     * (0..52) map directly. At 255 a requested Lo-Fi role draws by authored
     * weight, otherwise density selects the pool. The host salts the seed
     * for each section role, including distinct intro and outro BED draws. */
    uint16_t pattern_id;
    uint16_t preferred_afe_tex_id;  /* 0..52 canonical AFE profile/texture ID, or 255 for auto */
    uint32_t seed;                  /* Deterministic tie-break seed */

    /* Locked harmonic window + optional lookahead next chord (Option A transitions) */
    ga_comp_chord_t chord;
    uint8_t         has_next_chord;
    uint8_t pattern_resolved; /* pattern_id has already passed bar and register routing */
    ga_comp_chord_t next_chord;
    /* Optional point query scoped by bass_ctx to the current harmony slot.
     * A valid render samples once at song_bar * 12000 + bar_offset_units
     * (3000 straight units per beat). Its result, including 0 for silence,
     * replaces actual_bass_midi. No per-attack or next-slot queries.
     * The workbench instead passes the first overlapping pitch with bass_at
     * NULL. A host matching that path must supply the same pitch, reg_lo,
     * allow_lh_inner, lh_wave_floor and bass_avoid_keys for the whole window.
     * The callback changes only the scalar pitch, never those other fields. */
    uint8_t (*bass_at)(void *ctx, uint32_t straight_units);
    void *bass_ctx;
    uint8_t exclude_straight_bossa; /* Reserved compatibility flag; all GK-03 patterns now ride the swung 8th clock. */
    uint8_t lh_wave_floor; /* Optional minimum MIDI for LH-only waves above Bass. 0 uses actual_bass + 5. */
    uint8_t planned_pattern; /* 1 = automatic backing dynamics and grip reduction, 0 = locked/legacy score. */
    uint8_t attack_once; /* Play the solved grip at window entry, with no later answers. Independent of pattern routing. */
    uint32_t bass_avoid_keys; /* Union of Bass +13/+25 keys in the window, MIDI 48..72 at bits 0..24 */
} ga_comp_window_req_t;

/* Exact realized Comp note output (straight-beat units + roll group metadata) */
typedef struct {
    uint8_t  midi;           /* Exact MIDI pitch strictly inside effective [lo, hi] (NEVER clamped) */
    uint8_t  velocity;       /* Musical performance velocity (1..127) */
    uint8_t  voice_slot;     /* Stable inner-voice lane 0..3 (bottom..top) for host voice tracking */
    uint8_t  hand;           /* GA_HAND_RH_ONLY (0) or GA_HAND_LH_ONLY (2) */
    uint16_t start_units;    /* Window-relative straight-beat start [0, window_dur_units) */
    uint16_t dur_units;      /* Straight-beat gate length (clipped cleanly to window/release) */
    uint16_t group_id;       /* Shared ID for simultaneous block / rolled chord / grace gesture */
    int16_t  roll_offset_ms; /* Signed offset from the group's straight onset after host projection.
                               * A finger promoted by later phrase thinning keeps its original offset. */
    uint8_t  flags;          /* GA_NOTE_* bitmask */
} ga_comp_note_out_t;

uint16_t ga_comp_bar_pattern(uint16_t base_id, uint8_t bar_use, uint8_t narrow_mode);

typedef enum { GA_BASS_SOLO, GA_BASS_EXTERNAL, GA_BASS_OMITTED } ga_comp_bass_owner_t;
typedef struct {
    uint8_t owner;   /* ga_comp_bass_owner_t */
    uint8_t anchor;  /* Solo C2..B2 or zero when the piano yields */
    uint8_t count;
    uint8_t midis[16]; /* Sorted chord tones within two octaves of the LH anchor */
} ga_comp_lh_pool_t;

/* Solved voicing & Option A transition pool for a chord window */
typedef struct {
    uint8_t eff_lo;
    uint8_t eff_hi;
    uint8_t arch;                   /* ga_comp_voicing_arch_t */
    uint8_t fallback_level;         /* ga_comp_fallback_t */
    uint8_t phase1_midis[4];        /* Full Phase-1 voicing (ascending) */
    uint8_t phase1_count;
    uint8_t phase2_midis[4];        /* Color-reinforced Phase-2 voicing (ascending) */
    uint8_t phase2_count;
    uint8_t transition_midis[3];    /* Option A voice-led transition cluster into next_chord */
    uint8_t transition_count;
    int16_t transition_lead_midi;   /* Single <=2st voice-led approach note, or GA_COMP_NO_MIDI (-1) for breath */
    ga_comp_lh_pool_t lh_pool;
} ga_comp_voicing_result_t;

/* Re-entrant cross-window voice-leading & section continuity state (caller-owned) */
typedef struct {
    uint8_t  prev_midis[4];         /* Previous window's Phase-1 ascending MIDI pitches */
    uint8_t  prev_count;            /* 0 on first bar of song/section */
    uint8_t  prev_arch;
    uint16_t active_pattern_id;     /* Last regular window's resolved score */
    uint16_t active_group_root_id;  /* Base before register routing, used for future fill and solo choices */
    uint16_t next_group_id;         /* Monotonic gesture group_id counter */
} ga_comp_state_t;

/* Render diagnostics returned alongside note array */
typedef struct {
    uint16_t                 used_pattern_id;
    uint8_t                  used_arch;      /* ga_comp_voicing_arch_t */
    uint8_t                  fallback_level; /* ga_comp_fallback_t */
    size_t                   note_count;     /* Actual notes written to out_notes */
    size_t                   total_generated;/* Total notes generated (if > out_cap, truncated safely) */
    ga_comp_voicing_result_t voicing;
} ga_comp_render_result_t;

/* Initialize caller-owned state before a song or section reset */
void ga_comp_state_init(ga_comp_state_t *st);

/* Map any AFE canonical texture/profile ID (0..52) + context into a pattern_id
 * from the C17 pattern table (returns 0 only if gk_index >= 10). */
uint16_t ga_comp_map_afe_texture(
    uint8_t gk_index,
    uint16_t afe_tex_id,
    uint8_t lofi_role,
    uint8_t bar_use,
    uint8_t narrow_mode,
    uint8_t require_flow_whitelist
);

/* Select the single active pattern_id for a window (handles Regular, Fill,
 * Drums-Off, Narrow, Lo-fi BED/SUPPORT/ANSWER, Pianosong Flow whitelist,
 * and section group_root_id continuity). */
uint16_t ga_comp_base_pattern(const ga_comp_window_req_t *req, const ga_comp_state_t *st);
uint16_t ga_comp_select_pattern(
    const ga_comp_window_req_t *req,
    const ga_comp_state_t *st
);

/* Resolve the deterministic voicing architecture for (gk_index, pattern_id). */
ga_comp_voicing_arch_t ga_comp_resolve_arch(uint8_t gk_index, uint16_t pattern_id);

/* Solve Phase-1, Phase-2, and Option A transition voicings for a window without
 * allocating memory or clamping pitches. Returns 0 on success, -1 on invalid args. */
int ga_comp_solve_voicing(
    const ga_comp_window_req_t *req,
    ga_comp_voicing_arch_t arch,
    const ga_comp_state_t *prev_st,
    ga_comp_voicing_result_t *out
);

/* Full single-window Comp renderer: receives locked chord + register + actual Bass
 * + GrooveContract coordinates, solves voicing & inner-voice movement, realizes
 * block/roll/arp/grace/transition/rests, sanitizes same-MIDI overlaps, updates st,
 * and writes exact note-by-note output into out_notes[0..out_cap).
 * Returns number of notes written (>=0), or -1 on invalid pointer/GK.
 * Check out_meta->total_generated before projecting a window. A truncated
 * prefix can end inside a group, including between a grace and its head. */
int ga_comp_render_window(
    const ga_comp_window_req_t *req,
    ga_comp_state_t *st,
    ga_comp_note_out_t *out_notes,
    size_t out_cap,
    ga_comp_render_result_t *out_meta
);

/* Optional for a section connector. Supply the complete straight window after
 * ga_comp_render_window. Rebalance only a lone short grip before the drum fill. */
void ga_comp_support_fill(const ga_comp_window_req_t *req, ga_comp_note_out_t *notes, size_t count);

#ifdef __cplusplus
}
#endif

#endif /* GEMINI_COMP_H */
