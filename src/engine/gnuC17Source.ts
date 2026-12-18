import { directorSource } from './gnuC17Director';
import { seamPlannerSource } from './gnuC17Seam';
import { borrowPlannerSource } from './gnuC17Borrow';
import { tonicizePlannerSource } from './gnuC17Tonicize';
import { padExpressionSource } from './gnuC17PadExpression';
import { BASS_INTENTS, COMP_BUTTON } from './types';
import { BASS_COLOR_INTERVALS, BASS_OCTAVE_ACCENT } from './bassPadEngine';
import {
  OVERLAY_LIMIT,
  FIRST_PASS_CLEAN_LIMIT, FIRST_PASS_SEMI_LIMIT, FIRST_PASS_TON_PREF
} from './modalBorrowing';
import { afeScaleMaskByName, afeWrittenBorrowMode } from './kb/afeKb';
import { SECTION_PROFILES, sectionTables, sectionPlanSource, songFormEnum } from './gnuC17Sections';
import { COMP_CONNECT_PATTERNS, FORM_IDS, INTRO_IDS, OUTRO_IDS, LIGHT_PIECES, STYLE_FORM_OPTIONS, STYLES } from './sectionArrangement';
import { COMP_RH_POCKET_MS, MIDI_PPQN, TRANSPORT_MS } from './midiNotes';
import streamSource from './arrangement_stream.h?raw';
import compHeader from '../../afe_comp/gemini_comp.h?raw';
import compSource from '../../afe_comp/gemini_comp.c?raw';
import phraseSource from '../../afe_comp/comp_phrase.h?raw';
import {
  BASS_INSTRUMENT_CATALOG,
  BASS_PROGRAM_ORDER,
  defaultCompProgram,
  GROOVE_PAD_WHITELIST,
  PAD_PROGRAM_CATALOG,
  PAD_PROGRAM_ORDER,
  resolveBassInstrument,
  resolvePadChannelCc,
} from './instrumentWhitelist';
import compPlan from '../../afe_comp/comp_plan.h?raw';
import compHost from '../../afe_comp/workbench_comp.h?raw';
import { H44_IDS } from './h44Catalog';
import { isMinorTemplate, SONG_FORM_IDS } from './songForms';
import { type AuthoredSlotTag } from './tonalContext';
import {
  BorrowScope,
  DrumPiece,
  GrooveModeId,
  TemplateId,
} from './types';
import {
  drumProgram, AFE_DRUM_KITS, GROOVE_MODES, type DrumStepHit,
  GROOVE_MODE_META, ESP32_CLOCK_PPQN, ESP32_TICKS_PER_BAR,
} from './corpus100';
import { AUDITION_TEXTURE_C_ENUM, DEFAULT_AUDITION_BY_GROOVE } from './pianoCompPrimitives';

import {
  buildBaseBlueprints,
  getRoleHarmonyPool,
  getTemplateArrangementProfile,
  resolveSongFormForStyle,
  resolveChordKbContract,
  CHORD_QUALITY_REGISTRY,
  TEMPLATE_META,
  TEMPLATE_ORDER,
} from './harmonyEngine';
import {
  PAD_MAX_TIE_TICKS,
  LOW_CELLO,
  resolvePadMotion,
} from './padEngine';
import { GROOVE_BPM_MAX, GROOVE_BPM_MIN, SEED_TEXTURE_DOMAIN, STYLE_FORM_WEIGHTS, STYLE_MINOR_PCT, STYLE_PAD_PCT } from './seedFunnel';
import { STYLE_BPM_RANGE } from './styleRoller';
import { templateSongMetaByte, templateStyleMask } from './templateTags';
import {
  BASS_FILL_ORDER,
  bassFillStepMask,
  bassFillStrokes,
  bassPattern,
  bassPatternSimple,
  GROOVE_BASS_FILLS,
  GROOVE_BASS_PATTERNS,
  kickBassPattern,
  kickBassPatternSimple,
  type BassStroke,
} from './bassPattern';
import { DRUM_GM_NOTE } from './midiNotes';
import { classifyKitTimbre, drumFillRecipe, FILL_BANKS, FILL_VARIANTS, MICRO_FILL_WEIGHTS } from './drumPerformer';
import { DRUM_TOUCH } from './afeDrums';

const PIECE_TO_C_ENUM: Record<DrumPiece, string> = {
  side_stick: 'DRUM_SIDE_STICK',
  kick: 'DRUM_KICK',
  snare: 'DRUM_SNARE',
  ghost_snare: 'DRUM_GHOST_SNARE',
  clap: 'DRUM_CLAP',
  closed_hat: 'DRUM_CLOSED_HAT',
  open_hat: 'DRUM_OPEN_HAT',
  shaker: 'DRUM_SHAKER',
  maracas: 'DRUM_MARACAS',
  cabasa: 'DRUM_CABASA',
  tambourine: 'DRUM_TAMBOURINE',
  triangle: 'DRUM_TRIANGLE',
  surdo_mute: 'DRUM_SURDO_MUTE',
  surdo_open: 'DRUM_SURDO_OPEN',
  ride: 'DRUM_RIDE',
  ride_bell: 'DRUM_RIDE_BELL',
  pedal_hat: 'DRUM_PEDAL_HAT',
  brush_tap: 'DRUM_BRUSH_TAP',
  brush_slap: 'DRUM_BRUSH_SLAP',
  brush_swirl: 'DRUM_BRUSH_SWIRL',
  tom_low: 'DRUM_TOM_LOW',
  tom_hi: 'DRUM_TOM_HI',
  tom_mid: 'DRUM_TOM_MID',
  crash: 'DRUM_CRASH',
  crash2: 'DRUM_CRASH2',
  reverse_cymbal: 'DRUM_REVERSE_CYMBAL',
};

const drumKits = AFE_DRUM_KITS;
const C17_GROOVE_DRUM_KIT_ROWS = drumKits.map((d, index) => {
  return `    /* ${d.code}: ${d.name} */\n    [${index}] = { ${d.id}u, ${d.variant}u, 0x${d.kickMaskA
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
    .padStart(4, '0')}u, ${PIECE_TO_C_ENUM[d.topPiece]}, ${PIECE_TO_C_ENUM[d.openTopPiece]}, ${PIECE_TO_C_ENUM[d.snarePiece]}, ${PIECE_TO_C_ENUM[d.ghostPiece]}, ${d.fillPreset}u, ${d.program}u, ${d.smallFillCutStep}u }`;
}).join(',\n');

function cChordChangeRule(groove: GrooveModeId): string {
  const rule = GROOVE_MODE_META[groove].contract.chordChanges;
  const bars = rule.pickupBars.reduce((mask, bar) => mask | (1 << (bar - 1)), 0);
  const delay = { none: 'HALF_BAR_NONE', band: 'HALF_BAR_BAND', after_bass: 'HALF_BAR_AFTER_BASS' }[rule.halfBarDelay];
  return `{ ${bars}u, ${rule.pickupBeats}, ${rule.bassEntry === 'with_piano'}, ${delay} }`;
}

function cWrittenResolution(intent: ReturnType<typeof buildBaseBlueprints>[number]['writtenResolution']): string {
  if (!intent) return '{0}';
  return '{' + [intent.nextRoot, CHORD_QUALITY_REGISTRY[intent.nextQuality].cEnumName,
    (intent.targetRoot ?? -1) + 1, +intent.mustResolve].join(',') + '}';
}

const TMODE_ENUM = { ionian: 0, dorian: 1, phrygian: 2, lydian: 3, mixolydian: 4, aeolian: 5, locrian: 6 } as const;
const LCOLOR_ENUM = { none: 0, borrowed_chord: 1, backdoor_cadence: 2, aeolian_cadence: 3, special_dominant: 4, tritone_sub_home: 5, passing_chromatic: 6 } as const;
const TPHASE_ENUM = { none: 0, prep_ii: 1, dom_v: 2, sub_v: 3 } as const;

function cAuthoredTag(tag: AuthoredSlotTag | undefined): string {
  if (!tag) return '{0,0,0,0}';
  if (tag.kind === 'home_dominant') return '{1,0,0,0}';
  if (tag.kind === 'local_color') return `{2,${LCOLOR_ENUM[tag.color]},0,0}`;
  if (tag.kind === 'mode_shift') {
    return `{3,${tag.relTonic},${TMODE_ENUM[tag.mode]},${(tag.isMinor ? 0x80 : 0) | (tag.groupId & 0x7f)}}`;
  }
  const b = (TPHASE_ENUM[tag.phase] << 4) | (tag.chainLen << 2) | (tag.targetOffset & 3);
  return `{4,${tag.relTarget},${b},${tag.targetMinor ? 1 : 0}}`;
}

const TEMPLATE_TO_C_ENUM: Record<TemplateId, string> = {
  // Core 4/8-Bar Curated Progressions (11)
  '1645': 'TPL_LYRICAL_1645',
  '4536251': 'TPL_ROYAL_ROAD_4536251',
  canon: 'TPL_CANON_STEPWISE',
  take_a_train: 'TPL_TAKE_A_TRAIN',
  blue_bossa: 'TPL_BLUE_BOSSA',
  rhythm_changes_a: 'TPL_RHYTHM_CHANGES_A',
  minor_blues_sad: 'TPL_MINOR_BLUES_SAD',
  bossa_girl_ipanema: 'TPL_BOSSA_GIRL_IPANEMA',
  neo_soul_chromatic: 'TPL_NEO_SOUL_CHROMATIC',
  andalusian_epic: 'TPL_ANDALUSIAN_EPIC',
  gospel_plagal_walk: 'TPL_GOSPEL_PLAGAL_WALK',
  ...Object.fromEntries(H44_IDS.map(id => [id, 'TPL_' + id.toUpperCase()])) as Record<(typeof H44_IDS)[number], string>,
  ...Object.fromEntries(SONG_FORM_IDS.map(id => [id, 'TPL_' + id.toUpperCase()])) as Record<(typeof SONG_FORM_IDS)[number], string>,
};

// One byte per style/template. A template has a fixed mode, so both modes
// share the same mask. Explicit requests continue to use the raw slot rules.
function automaticHeadForms() {
  return STYLES.map(style => {
    const masks = new Map<TemplateId, number>();
    for (const [i, form] of FORM_IDS.entries()) for (const minor of [false, true]) {
      const heads = getRoleHarmonyPool(style, minor, 'A', TEMPLATE_ORDER, id => TEMPLATE_META[id].bars, form);
      for (const id of heads) masks.set(id, (masks.get(id) ?? 0) | (1 << (i + 2)));
    }
    return '    {' + [...masks].map(([id, mask]) => '[' + TEMPLATE_TO_C_ENUM[id] + ']=' + mask + 'u').join(',') + '}';
  }).join(',\n');
}

// Generate read-only relative pattern tables once from the Web arranger's recipes.
// The firmware resolves chord pitches, section dynamics and sub-seeded variation.
function cPatternTable(name: string, rowType: string, patterns: string[][]): string {
  const rows: string[] = [];
  const offsets = new Map<string, number>();
  const spans = patterns.map(pattern => {
    const key = pattern.join('\n');
    let start = offsets.get(key);
    if (start === undefined) {
      start = rows.length;
      rows.push(...pattern);
      offsets.set(key, start);
    }
    return `{ ${start}, ${pattern.length} }`;
  });
  return `static const ${rowType} ESP_RODATA ${name}_rows[] = {\n    ${rows.join(',\n    ')}\n};\n` +
    `static const PatternSpan ESP_RODATA ${name}_spans[] = { ${spans.join(', ')} };`;
}

function cDrumRows(hits: DrumStepHit[]): string[] {
  return hits.map(h => `{ ${h.step}, ${PIECE_TO_C_ENUM[h.piece]}, ${h.velocity}, ${Math.round((h.prob ?? 1) * 100)}, ${h.durBeats ?? 0.24} }`);
}

// Share identical banks and patterns across all reachable row/timbre pairs.
// Each stroke indexes two small dictionaries to keep the tables under 8 KiB.
function cDrumFillTable(): string {
  const hits = new Map<string, number>(), accents = new Map<string, number>();
  const banks = new Map<string, number>(), spans = new Map<string, number>();
  const strokes: string[] = [];
  function byteId(table: Map<string, number>, row: string) {
    if (!table.has(row)) {
      if (table.size >= 256) throw new Error('Drum fill dictionary exceeds byte index');
      table.set(row, table.size);
    }
    return table.get(row)!;
  }
  const routes = drumKits.map(kit => {
    const families = new Set(Array.from({ length: 128 }, (_, pc) => classifyKitTimbre(kit, pc)));
    return [...families].map(timbre => {
      const ids = FILL_BANKS.map(bank => {
        const variants = Array.from({ length: FILL_VARIANTS }, (_, i) => {
          const pattern = drumFillRecipe(kit, timbre, bank, i).map(s => {
            const pos = Math.round(s.beat * 12) | (s.unwarped ? 128 : 0);
            const hit = byteId(hits, `{ ${pos}, ${PIECE_TO_C_ENUM[s.piece]} }`);
            const accent = byteId(accents, `{ ${s.vel}, ${Math.round(s.dur * 100)} }`);
            return `{ ${hit}, ${accent} }`;
          });
          // Four bits for stroke count, twelve for the first stroke index.
          const key = pattern.join(',');
          if (!spans.has(key)) {
            if (pattern.length > 15 || strokes.length > 4095) throw new Error('Drum fill span overflow');
            spans.set(key, (strokes.length << 4) | pattern.length);
            strokes.push(...pattern);
          }
          return spans.get(key)!;
        });
        return byteId(banks, `{ ${variants.join(', ')} }`);
      });
      return `[KTF_${timbre.toUpperCase()}] = { ${ids.join(', ')} }`;
    }).join(', ');
  });
  return `static const uint8_t ESP_RODATA fill_hits[][2] = { ${[...hits.keys()].join(', ')} };
static const uint8_t ESP_RODATA fill_accents[][2] = { ${[...accents.keys()].join(', ')} };
static const uint8_t ESP_RODATA fill_rows[][2] = { ${strokes.join(', ')} };
static const uint16_t ESP_RODATA fill_spans[][FILL_VARIANTS] = { ${[...banks.keys()].join(', ')} };
static const uint8_t ESP_RODATA fill_routes[][KTF_FULL_ACOUSTIC + 1][FILL_ROW_COUNT] = {
    { ${routes.join(' },\n    { ')} }
};`;
}

// The native templates and passing ii–V mutations use these written chord lengths.
const recipeBeats = [1, 2, 4, 8, 1.5, 2.5, 6, 16];
const MAX_BASS_PATTERNS = 4;
function cBassRow(p: BassStroke): string {
  return `{ ${Math.round(p.beat * 4)}, B_${p.degree.toUpperCase()}, ${p.accent}, ${Math.round(p.chance * 100)}, ${p.gate} }`;
}
const bassTable = cPatternTable('bass', 'BassStroke', GROOVE_MODES.flatMap(g => {
  const pool = GROOVE_BASS_PATTERNS[g];
  return Array.from({ length: MAX_BASS_PATTERNS }, (_, pidx) =>
    recipeBeats.map(beats => bassPattern(g, beats, pidx % pool.length).map(cBassRow))
  ).flat();
}));
const bassSimpleTable = cPatternTable('bass_simple', 'BassStroke', GROOVE_MODES.flatMap(g =>
  recipeBeats.map(beats => bassPatternSimple(g, beats).map(cBassRow))));
const bassFillTable = cPatternTable('bass_fill', 'BassStroke', BASS_FILL_ORDER.flatMap(fid =>
  [false, true].map(jq => bassFillStrokes(fid, jq).map(cBassRow))));
const kickBassGrooves = GROOVE_MODES.filter(g => GROOVE_MODE_META[g].contract.bassFeel === 'kick_lock');
// A written chord can enter on any beat of an odd/even bar. Longer bass phrases repeat in 4-beat chunks.
const kickBassRows: string[][] = [];
const kickBassSimpleRows: string[][] = [];
for (const g of kickBassGrooves) {
  const pool = GROOVE_BASS_PATTERNS[g];
  for (let pidx = 0; pidx < MAX_BASS_PATTERNS; pidx++) {
    for (const variant of [0, 1] as const) {
      for (let phase = 0; phase < 8; phase += 0.5) {
        kickBassRows.push(kickBassPattern(g, variant, phase, false, pidx % pool.length).map(cBassRow));
      }
    }
  }
  for (const variant of [0, 1] as const) {
    for (let phase = 0; phase < 8; phase += 0.5) {
      kickBassSimpleRows.push(kickBassPatternSimple(g, variant, phase).map(cBassRow));
    }
  }
}

export const GNU_C17_HEADER_CODE = `/* harmony_engine.h — GNU C17 host workbench
 * This reference includes binary64 and local chord tables. Keep it out of AFE
 * firmware and WASM. The target reads CHTY/VOCB through the host AFAS APIs.
 * Define HARMONY_FIXED_STORAGE before inclusion for caller-owned arrays only.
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

/* Legacy reference clock only. Stream and MIDI positions use ARR_BEAT_TICKS. */
#define ESP32_CLOCK_PPQN       ${ESP32_CLOCK_PPQN}u
#define ESP32_TICKS_PER_BAR    ${ESP32_TICKS_PER_BAR}u
#define AUDITION_TEXTURE_COUNT 3u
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
    /* Core Curated 4/8-Bar Progressions (11) */
    TPL_LYRICAL_1645 = 0,
    TPL_ROYAL_ROAD_4536251,
    TPL_CANON_STEPWISE,
    TPL_TAKE_A_TRAIN,
    TPL_BLUE_BOSSA,
    TPL_RHYTHM_CHANGES_A,
    TPL_MINOR_BLUES_SAD,
    TPL_BOSSA_GIRL_IPANEMA,
    TPL_NEO_SOUL_CHROMATIC,
    TPL_ANDALUSIAN_EPIC,
    TPL_GOSPEL_PLAGAL_WALK,
    ${[...SONG_FORM_IDS, ...H44_IDS].map(id => `TPL_${id.toUpperCase()},`).join('\n    ')}
    TEMPLATE_COUNT
} TemplateKind;

typedef enum {
    AUDITION_PULSE = 0,
    AUDITION_COMP  = 1,
    AUDITION_FLOW  = 2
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
    COMP_FILL_SOLO_PIANO_TURNAROUND, COMP_FILL_CONTINUE_PHRASE
} CompFillAction;

enum { HALF_BAR_NONE, HALF_BAR_BAND, HALF_BAR_AFTER_BASS };
typedef struct { uint8_t lo, hi; } BassRegister;

typedef struct {
    GrooveGridMode grid;
    double swing_ratio;     /* AFE 2.0 8th/16th swing ratio */
    double rh_layback_beats;
    double snare_layback_beats;
    double hat_offset_beats;
    double bass_pocket_offset_beats;
    uint8_t piano_program;  /* 0=Grand Piano, 4=Rhodes EP, 5=DX EP */
    BassRegister bass_register;
    const char *label;
    BassFeelMode bass_feel;
    uint16_t bass_follow_mask;
    uint16_t bass_follow_mask_a;
    uint16_t bass_follow_mask_b;
    uint16_t drum_only_kick_mask;
    uint16_t drum_only_kick_mask_a;
    uint16_t drum_only_kick_mask_b;
    FillArchetypeId fill_archetype;
    double fill_start_beat;
    CompFillAction comp_fill_action;
    struct {
        uint8_t pickup_bars;
        double pickup_beats;
        bool bass_with_piano;
        uint8_t half_bar_delay;
    } chord_changes;
} GrooveContract;

/* Module 1: Unified ESP32-S3 Master Clock Bus (96 PPQN / 384 Ticks per 4/4 Bar) */
typedef struct {
    uint16_t ppqn;
    uint16_t ticks_per_bar;
    uint32_t us_per_tick;   /* Reference grid interval, independent of the 5 ms transport */
    double   tempo_bpm;
    GrooveContract contract;
} MasterClockBus;

/* Module 3: 20 AFE GrooveContract 2.0 Drummer Kits (10 Grooves x 2 Variants) in Flash (.rodata) */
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
    uint8_t  program;                 /* SAM5504 GMBK5X128 Ch10 Drum PC (0/8/16/24/25/32/40) */
    uint8_t  small_cut_step;          /* Step cut point for Small Fill (Phrase turnaround) */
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
    QUAL_SUS2,
    QUAL_FULL_DOM13,
    QUAL_DOM7_SH5_SH9,
    QUAL_MAJ7_SH11,
    QUAL_DOM13SUS4, QUAL_DOM7_SH9, QUAL_H44_ALT, QUAL_DOM7_B13,
    QUAL_MADD9, QUAL_MAJ13, QUAL_H44_SUS2, QUAL_DOM13_SH11,
    QUAL_COUNT
} ChordQualityId;
#define QUAL_MIN7 QUAL_M7
#define QUAL_MIN9 QUAL_M9
#define QUAL_MIN11 QUAL_M11
#define QUAL_MIN6 QUAL_M6
#define QUAL_MIN69 QUAL_M6_9
#define QUAL_MAJ69 QUAL_DOM6_9

typedef struct {
    const char *suffix;
    uint8_t     interval_count;
    int8_t      intervals[MAX_INTERVALS];
} ChordQualityContractSpec;

static const ChordQualityContractSpec ESP_RODATA CHORD_QUALITY_REGISTRY[QUAL_COUNT] = {
${Object.values(CHORD_QUALITY_REGISTRY).map(q =>
  `    [${q.cEnumName}] = { ${JSON.stringify(q.suffix)}, ${q.intervals.length}, { ${q.intervals.join(', ')} } }`).join(',\n')}
};

typedef enum {
    STYLE_MASK_BOOMBAP   = 1u << 0,
    STYLE_MASK_JAZZ      = 1u << 1,
    STYLE_MASK_RNB       = 1u << 2,
    STYLE_MASK_POP       = 1u << 3,
    STYLE_MASK_PIANOSONG = 1u << 4
} StyleMaskBits;

typedef enum {
    HARMONY_LAYER_AUTO = 0,
    HARMONY_LAYER_CORE = 1,
    HARMONY_LAYER_BORROWED_CONNECTOR = 2
} HarmonyLayerMode;

typedef enum {
    HARMONY_L2_TONICIZE  = 1u << 0,
    HARMONY_L2_BORROW    = 1u << 1,
    HARMONY_L2_CONNECTOR = 1u << 2,
    HARMONY_L2_ALL       = 7u,
    HARMONY_L2_EXPLICIT  = 0x80u
} HarmonyL2Bits;

typedef enum {
    SONG_FORM_SINGLE    = 0,
    SONG_FORM_AUTO      = 1,
    ${FORM_IDS.map((id, index) => songFormEnum(id) + ' = ' + (index + 2)).join(',\n    ')},
    SONG_FORM_COUNT,
    SONG_FORM_JAZZ_HEAD = SONG_FORM_RONDO,
    SONG_FORM_LOFI_ARC = SONG_FORM_CYCLE_ARC
} SongFormArchitecture;

typedef enum {
    SONG_MODE_INHERIT = 0,
    SONG_MODE_MAJOR   = 1,
    SONG_MODE_MINOR   = 2
} SongMinorMode;

#define SONG_META_ROLE_MASK      0x03u
#define SONG_META_ROLE_A         0x00u
#define SONG_META_ROLE_B         0x01u
#define SONG_META_ROLE_C         0x02u
#define SONG_META_CADENCE_CLOSED 0x04u
#define SONG_META_ELIGIBLE_POOL  0x08u
#define SONG_META_CAN_A          0x10u
#define SONG_META_CAN_B          0x20u
#define SONG_META_CAN_C          0x40u

/* 5-Style Multi-Tag Bitmask Table in ESP32-S3 Flash (.rodata) */
static const uint8_t ESP_RODATA TEMPLATE_STYLE_MASK[TEMPLATE_COUNT] = {
${TEMPLATE_ORDER.map(id => `    [${TEMPLATE_TO_C_ENUM[id]}] = ${templateStyleMask(id)}u`).join(',\n')}
};

/* Song assembly metadata, one byte per template in ESP32-S3 Flash (.rodata):
 * bits 0..1 = primaryRole (0=A, 1=B, 2=C), bit 2 = CLOSED cadence,
 * bit 3 = eligible for assembly, bits 4..6 = multi-role suitability mask (CAN_A/B/C).
 * Each form limits source lengths separately for A, B and C. */
static const uint8_t ESP_RODATA TEMPLATE_SONG_META[TEMPLATE_COUNT] = {
${TEMPLATE_ORDER.map(id => `    [${TEMPLATE_TO_C_ENUM[id]}] = ${templateSongMetaByte(id, TEMPLATE_META[id].bars)}u`).join(',\n')}
};

typedef struct {
    uint8_t  start_root;
    uint8_t  end_root;
    uint8_t  axis_tier;      /* 0=diatonic, 1=tonicize_only, 2=parallel_borrow */
    uint8_t  cadence_closed; /* 0=OPEN, 1=CLOSED */
    uint8_t  bars;
    uint16_t root_fp;        /* 4 x 4-bit bar-downbeat relative roots (bars 1..4) */
} TemplateArrangementProfileC;

static const TemplateArrangementProfileC ESP_RODATA TEMPLATE_ARRANGEMENT_PROFILE[TEMPLATE_COUNT] = {
${TEMPLATE_ORDER.map(id => {
  const pr = getTemplateArrangementProfile(id);
  return `    [${TEMPLATE_TO_C_ENUM[id]}] = { ${pr.startRoot}u, ${pr.endRoot}u, ${pr.axisTierCode}u, ${pr.cadenceClosed ? 1 : 0}u, ${pr.bars}u, ${pr.rootFingerprint}u }`;
}).join(',\n')}
};

ATTR_CONST static inline uint8_t template_style_mask(TemplateKind tpl) {
    return (unsigned)tpl < TEMPLATE_COUNT ? TEMPLATE_STYLE_MASK[tpl] : 0u;
}

ATTR_CONST static inline uint8_t template_song_meta(TemplateKind tpl) {
    return (unsigned)tpl < TEMPLATE_COUNT ? TEMPLATE_SONG_META[tpl] : 0u;
}

ATTR_CONST static inline bool template_has_style(TemplateKind tpl, uint8_t style_bank_index) {
    return style_bank_index < 5u && (template_style_mask(tpl) & (uint8_t)(1u << style_bank_index)) != 0u;
}

typedef struct { uint8_t min_bpm, max_bpm; } StyleBpmRange;
static const StyleBpmRange ESP_RODATA STYLE_BPM_RANGE[5] = {
    [0] = { ${STYLE_BPM_RANGE.boombap.min}u, ${STYLE_BPM_RANGE.boombap.max}u },
    [1] = { ${STYLE_BPM_RANGE.jazz.min}u, ${STYLE_BPM_RANGE.jazz.max}u },
    [2] = { ${STYLE_BPM_RANGE.rnb.min}u, ${STYLE_BPM_RANGE.rnb.max}u },
    [3] = { ${STYLE_BPM_RANGE.pop.min}u, ${STYLE_BPM_RANGE.pop.max}u },
    [4] = { ${STYLE_BPM_RANGE.pianosong.min}u, ${STYLE_BPM_RANGE.pianosong.max}u }
};

ATTR_CONST static inline double clamp_style_bpm(uint8_t style_bank_index, double bpm) {
    if (style_bank_index >= 5u) return CLAMP(bpm, 60.0, 132.0);
    return CLAMP(bpm, (double)STYLE_BPM_RANGE[style_bank_index].min_bpm,
                      (double)STYLE_BPM_RANGE[style_bank_index].max_bpm);
}

/* C17 _Static_assert checks compile-time invariants & ESP32-S3 Flash budget */
_Static_assert(TEMPLATE_COUNT         == ${TEMPLATE_ORDER.length}, "Template bank size mismatch");
_Static_assert(QUAL_COUNT             == ${Object.keys(CHORD_QUALITY_REGISTRY).length}, "Chord quality registry size mismatch");
_Static_assert(GROOVE_FORM_COUNT      == 10, "Expected 10 master groove forms (5 styles x 2 grooves)");
_Static_assert(GROOVE_DRUM_KIT_COUNT  == 20, "Expected 20 authentic drummer kits (10 grooves x 2 variants)");
_Static_assert(AUDITION_TEXTURE_COUNT == 3,  "Expected 3 Groove-audition piano textures");
_Static_assert(sizeof(GrooveDrumKitEntry) <= 40, "GrooveDrumKitEntry (unified 20 kits + per-kit fills) must stay compact for ESP32-S3 Flash");

typedef struct { uint8_t drum, tier, fill, entry, hold, approach, bridge_bar, parts; } BarDirective;

typedef enum { TSD_T = 1, TSD_S = 2, TSD_D = 3 } HarmonyTsdFunctionC;
typedef enum {
    BS_NONE = 0,
    BS_SECONDARY_DOMINANT = 1,
    BS_SECONDARY_II_V = 2,
    BS_MODAL_INTERCHANGE = 3,
    BS_BACKDOOR_DOMINANT = 4,
    BS_CHROMATIC_COLOR = 5
} HarmonyBorrowedSourceC;

typedef enum {
    BORROW_SCOPE_NONE = ${BorrowScope.None},
    BORROW_SCOPE_LOCAL = ${BorrowScope.Local},
    BORROW_SCOPE_PHRASE = ${BorrowScope.Phrase},
    BORROW_SCOPE_SECTION = ${BorrowScope.Section}
} BorrowScope;

/* Relative to the active key. Zero target_plus_one means no written target. */
typedef struct {
    uint8_t next_root, next_quality, target_plus_one, must_resolve;
} WrittenResolution;

/* Fixed-depth (<=3) 3-layer tonal context primitives (0 heap, 0 double, compact for ESP32-S3). */
enum { TTAG_NONE = 0, TTAG_HOME_DOM = 1, TTAG_LOCAL_COLOR = 2, TTAG_MODE_SHIFT = 3, TTAG_TONICIZATION = 4 };
enum { TMODE_IONIAN = 0, TMODE_DORIAN = 1, TMODE_PHRYGIAN = 2, TMODE_LYDIAN = 3, TMODE_MIXOLYDIAN = 4, TMODE_AEOLIAN = 5, TMODE_LOCRIAN = 6 };
enum { LCOLOR_NONE = 0, LCOLOR_BORROWED = 1, LCOLOR_BACKDOOR = 2, LCOLOR_AEOLIAN = 3, LCOLOR_SPECIAL_DOM = 4, LCOLOR_TRITONE_HOME = 5, LCOLOR_PASSING = 6 };
enum { TPHASE_NONE = 0, TPHASE_PREP_II = 1, TPHASE_DOM_V = 2, TPHASE_SUB_V = 3 };
enum { TQUAL_MAJOR = 0, TQUAL_MINOR = 1, TQUAL_NEUTRAL = 2 };

typedef struct {
    uint8_t kind, a, b, c;
} TonalTagC;

typedef struct {
    uint16_t env_scale_mask12;
    int16_t  ton_end_slot;       /* Absolute ChordArray index, -1 if inactive */
    uint8_t  env_tonic_pc;
    uint8_t  env_mode;
    uint8_t  env_is_minor;
    uint8_t  temp_depth;         /* 0 | 1 | 2 */
    uint8_t  local_color;        /* LCOLOR_* */
    uint8_t  ton_phase;          /* TPHASE_* */
    uint8_t  ton_target_pc;      /* 0..11 */
    uint8_t  ton_chain_len;      /* 0 | 2 | 3 */
    uint8_t  ton_target_quality; /* TQUAL_* */
    uint8_t  arrived;            /* 0/1 */
    uint8_t  arr_target_pc;      /* 0..11 */
    uint8_t  arr_chain_len;      /* 0 | 2 | 3 */
} SlotTonalCtxC;

static inline TonalTagC ttag_home_dom(void) { return (TonalTagC){ TTAG_HOME_DOM, 0, 0, 0 }; }
static inline TonalTagC ttag_color(uint8_t col) { return (TonalTagC){ TTAG_LOCAL_COLOR, col, 0, 0 }; }
static inline TonalTagC ttag_ton(int rel_tgt, bool tmin, uint8_t phase, uint8_t chain_len, uint8_t offset) {
    int r = ((rel_tgt % 12) + 12) % 12;
    return (TonalTagC){ TTAG_TONICIZATION, (uint8_t)r, (uint8_t)((phase << 4) | (chain_len << 2) | (offset & 3u)), (uint8_t)(tmin ? 1u : 0u) };
}
static inline TonalTagC ttag_written_dom(int target, bool target_minor, bool minor, uint8_t offset) {
    return target == 0 && target_minor == minor ? ttag_home_dom() :
        ttag_ton(target, target_minor, TPHASE_DOM_V, 2, offset);
}
static inline TonalTagC ttag_shift(TonalTagC t, int shift) {
    if (t.kind == TTAG_MODE_SHIFT || t.kind == TTAG_TONICIZATION) {
        t.a = (uint8_t)(((int)t.a + shift % 12 + 12) % 12);
    }
    return t;
}
static inline bool lcolor_is_borrow(uint8_t c) {
    return c == LCOLOR_BORROWED || c == LCOLOR_BACKDOOR || c == LCOLOR_AEOLIAN;
}

/* Frozen L3 execution plan. Zero absolute ticks denote an unrestricted window. */
typedef struct {
    uint32_t release_tick, comp_end_tick, bass_entry_tick;
    uint16_t kicks, solo, pulse, anchors, bass_rest_mask;
    uint8_t kind:2, cue:4;
    uint8_t variation, cut, fill_mode, bar_in_sec, drum_pickup_step;
    bool even:1, drum_sparse:1, band_stop:1, allow_micro_fill:1, allow_swell:1, allow_bass_approach:1;
    uint8_t comp_use:4, bass_fill:4; /* GA_* or COMP_BUTTON, 0 or 1-based bass recipe */
    uint16_t comp_resolved_pattern;  /* Frozen bar choice after policy and register */
} RegularKickGrid;
_Static_assert(sizeof(RegularKickGrid) <= 32, "L3 per-bar budget exceeded");

typedef struct {
    int cycle_index;
    RegularKickGrid rhythm;
    uint16_t planned_bar; /* 1-based, zero before planning */
    uint8_t attack_once, split_seam;
    uint32_t pad_cut_tick;     /* absolute straight cut, zero for normal release */
    uint8_t pad_tier, pad_swell, pad_motion, pad_flags;
    uint8_t written_function;
    uint8_t fixed_bass_plus_one; /* Zero means the bass transposes with the key. */
    uint16_t chord_scale_intervals;
    uint16_t written_mode;        /* original borrow, relative to the active domain tonic */
    uint8_t harmony_step;          /* 1=Pool, 2=Step2 (M1/M2/M3), 3=Step3 Connector */
    uint8_t comp_guide;
    uint8_t comp_role, bass_planned;
    uint8_t comp_stop_bar, backing_rest_bar;  /* 1-based, zero for no early release */
    uint8_t pedal_intent;       /* 0 dry, 1 sustain, 2 follow the last finger */
    uint16_t lift_by_100;       /* optional limit in hundredths of a beat */
    uint16_t comp_pattern;      /* L3 base pattern, before authored companions */
    int16_t grid_shift_ticks;   /* harmonic boundary relative to the written slot */
    int16_t bass_shift_ticks;   /* first permitted bass attack, relative to the written slot */
    int16_t comp_shift_ticks;   /* first permitted Comp attack, relative to the written slot */
    int8_t bass_direction;
    bool bass_pivot;
    uint8_t l2_module;             /* 1=approach, 2=borrowing, 3=passing */
    uint8_t borrow_scope;          /* BorrowScope survives M1/M3 overlays */
    uint8_t tsd_func;              /* HarmonyTsdFunctionC: 1=T, 2=S, 3=D */
    uint8_t must_resolve;          /* 0/1 */
    int8_t  local_tonal_center_pc; /* -1=no applied target, domain remains active */
    uint8_t applied_length;        /* 0, 2 (V-I), or 3 (ii-V-I) on V/X */
    uint8_t applied_target_minor;  /* 1=minor, 0=major or neutral. See tonal_ctx.ton_target_quality. */
    uint8_t borrowed_source;       /* HarmonyBorrowedSourceC */
    uint8_t modal_shift;           /* M2.2/M2.3 domain shift semitones (0=home key) */
    int8_t  tonal_domain_pc;       /* -1=unset, 0..11=(key_root_pc + modal_shift)%12 */
    TonalTagC authored_tag;
    TonalTagC tonal_op;
    SlotTonalCtxC tonal_ctx;
    WrittenResolution written_resolution;
    const char *section_label;
    double section_energy;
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
    BarDirective directive;
} ChordSpec;

typedef struct {
    /* Straight 480 PPQN. A single written slot can span 256 beats. */
    uint32_t grid_tick, grid_duration;
    double start_beat;
    double duration_beats;
    uint8_t midi_note;
    bool is_rh;
    uint8_t velocity;
    uint8_t pad_release; /* fixed ticks before the swung end of a PAD hold */
    uint16_t chord_index;
    uint8_t original_pitch;
    bool is_pickup;
    uint8_t comp_flags;
    int8_t jitter_ticks;
    int16_t roll_ms;
    union { uint16_t group_id, bass_target_slot; };
    uint8_t bass_intent, bass_target_midi; /* target is valid only for directed motions */
} PianoNoteEvent;
_Static_assert(sizeof(PianoNoteEvent) <= 40, "host note exceeds the stream budget");

typedef enum {
    DRUM_KICK = 0,     /* GM MIDI 36: Kick */
    DRUM_SNARE,        /* GM MIDI 38: Snare */
    DRUM_GHOST_SNARE,  /* GM MIDI 38: Low-velocity Snare */
    DRUM_CLAP,         /* GM MIDI 39: Hand Clap */
    DRUM_CLOSED_HAT,   /* GM MIDI 42: Closed Hi-Hat */
    DRUM_OPEN_HAT,     /* GM MIDI 46: Open Hi-Hat */
    DRUM_SHAKER,       /* SAM5504 MIDI 82: Shaker-X */
    DRUM_MARACAS,      /* SAM5504 MIDI 70: Maracas-X / 808 Maracas */
    DRUM_CABASA,       /* SAM5504 MIDI 69: Cabasa-X */
    DRUM_TAMBOURINE,   /* SAM5504 MIDI 54: Tambourine-X */
    DRUM_TRIANGLE,     /* SAM5504 MIDI 81: Triangle */
    DRUM_RIDE,         /* GM MIDI 51: Ride Cymbal 1 */
    DRUM_RIDE_BELL,    /* GM MIDI 53: Ride Bell */
    DRUM_PEDAL_HAT,    /* GM MIDI 44: Pedal Hi-Hat */
    DRUM_BRUSH_TAP,    /* GM MIDI 38 under Ch10 PC 40: Brush Tap */
    DRUM_BRUSH_SLAP,   /* GM MIDI 39 under Ch10 PC 40: Brush Slap */
    DRUM_BRUSH_SWIRL,  /* GM MIDI 40 under Ch10 PC 40: Brush Swirl */
    DRUM_SURDO_MUTE,   /* SAM5504 MIDI 86: Mute Surdo-X */
    DRUM_SURDO_OPEN,   /* SAM5504 MIDI 87: Open Surdo-X */
    DRUM_TOM_LOW,      /* GM MIDI 45: Low Tom / Timpani */
    DRUM_TOM_HI,       /* GM MIDI 48: Hi-Mid Tom / Timpani */
    DRUM_TOM_MID,      /* GM MIDI 47: Low-Mid Tom / Timpani */
    DRUM_CRASH,        /* GM MIDI 49: Crash Cymbal 1 */
    DRUM_CRASH2,       /* GM MIDI 57: Crash 2 / Orchestra Concert Cymbal 2 */
    DRUM_REVERSE_CYMBAL, /* Electro PC 24 MIDI 52: Reverse Cymbal */
    DRUM_SIDE_STICK    /* GM MIDI 37: Side Stick / 808 Rim */
} DrumPiece;

ATTR_CONST static inline uint8_t gm_drum_midi_note(DrumPiece piece) {
    switch (piece) {
${Object.entries(DRUM_GM_NOTE).map(([piece, pitch]) => `        case ${PIECE_TO_C_ENUM[piece as DrumPiece]}: return ${pitch}u;`).join('\n')}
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

typedef enum { SONG_INTRO_AUTO, ${INTRO_IDS.map(id => 'SONG_INTRO_' + id.toUpperCase()).join(', ')} } SongIntroMode;
typedef enum { SONG_OUTRO_AUTO, ${OUTRO_IDS.map(id => 'SONG_OUTRO_' + id.toUpperCase()).join(', ')} } SongOutroMode;
typedef enum { SONG_ARC_AUTO, SONG_ARC_PROGRESSIVE, SONG_ARC_DRAMATIC } SongDynamicArc;
typedef enum { SEAM_NONE, SEAM_GENTLE, SEAM_BUILDUP } SongSeamMode;

typedef struct {
    TemplateKind tpl;
    uint8_t song_assembly; /* SongFormArchitecture */
    uint8_t song_minor;    /* SongMinorMode: 0=INHERIT is_minor_template(tpl), 1=MAJOR, 2=MINOR */
    uint8_t harmony_layer; /* HarmonyLayerMode: 0=AUTO, 1=CORE (Layer 1), 2=BORROWED_CONNECTOR (Layer 2) */
    uint8_t harmony_l2_mask; /* 0=auto from probs, else (1=tonicize|2=borrow|4=connector) or 0x80|mask */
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
    bool afe_narrow;
    uint16_t afe_pattern;
    uint8_t pop_b_kit_program; /* 0 = default (24 Electro), 16 = Power, 24 = Electro */
    enum { BASS_AUTO, BASS_ON, BASS_OFF } bass_mode;
    uint8_t pad_mode; /* 0 = auto (section policy, off in Jazz), 1 = force ON, 2 = OFF */
    uint8_t pad_program; /* 0 = auto from L1 whitelist, else native GM128 PC (16,42,48..53,88..92,94,95) */
    /* Optional L1 instrument whitelist overrides (0 = auto from L1 groove whitelist). */
    uint8_t comp_program_plus_one; /* 0 = auto, else GM128 program + 1 */
    uint8_t bass_program; /* 0 = auto, else GM128 PC (32,33,34,35,38) */
    uint8_t drum_program_plus_one; /* 0 = auto, else GM128 kit program + 1 */
    /* Zero selects the seeded style default. Explicit modes/templates are one-based. */
    uint8_t intro_mode, outro_mode, dynamic_arc;
    uint8_t tpl_a, tpl_b, tpl_c;
    bool lock_comp_texture;
    bool simple_texture; /* false = complex, true = simple (sparse COMP/Bass/Drum texture) */
} GeneratorOptions;

/* L1 Instrument Whitelist tables (const ESP_RODATA, single source for Comp/Bass/Drum/PAD). */
typedef struct { uint8_t program, cc74, base_vel; } BassMidiProfile;
static const BassMidiProfile ESP_RODATA BASS_MIDI_PROFILES[] = {
    ${GROOVE_MODES.map(g => {
      const bass = resolveBassInstrument(g);
      return `{ ${bass.program}, ${bass.cc74Cutoff}, ${bass.baseVelocity} }`;
    }).join(', ')}
};
static const BassMidiProfile ESP_RODATA BASS_INSTRUMENT_CATALOG_C[${BASS_PROGRAM_ORDER.length}] = {
${BASS_PROGRAM_ORDER.map(p => {
  const s = BASS_INSTRUMENT_CATALOG[p];
  return `    { ${s.program}u, ${s.cc74Cutoff}u, ${s.defaultBaseVelocity}u }`;
}).join(',\n')}
};

typedef struct {
    uint8_t program, max_voices, ceiling_midi, cc7, cc72, cc74, cc91, cc93, base_vel, solo_line;
} PadProgramSpec;

static const PadProgramSpec ESP_RODATA PAD_PROGRAMS[${PAD_PROGRAM_ORDER.length}] = {
${PAD_PROGRAM_ORDER.map(p => {
  const s = PAD_PROGRAM_CATALOG[p];
  return `    { ${s.program}u, ${s.maxVoices}u, ${s.ceilingMidi}u, ${s.cc7Volume}u, ${s.cc72Release}u, ${s.cc74Cutoff}u, ${s.cc91Reverb}u, ${s.cc93Chorus}u, ${s.baseVelocity}u, ${s.soloLine ? 1 : 0}u }`;
}).join(',\n')}
};

typedef struct {
    uint8_t count;
    uint8_t programs[4];
} PadPoolSpan;

static const PadPoolSpan ESP_RODATA GROOVE_PAD_WHITELIST[10][2] = {
${GROOVE_MODES.map(g => {
  const pair = GROOVE_PAD_WHITELIST[g];
  const fmt = (arr: readonly number[]) => `{ ${arr.length}u, { ${[0, 1, 2, 3].map(i => `${arr[i] ?? arr[0]}u`).join(', ')} } }`;
  return `    { ${fmt(pair[0])}, ${fmt(pair[1])} }`;
}).join(',\n')}
};

/* ---- RAII-style Buffers using GNU __attribute__((cleanup)) ---- */
enum { HARMONY_PLAN_SLOT_CAP = 320 };
typedef struct {
    ChordSpec *items;
    size_t count;
    size_t capacity;
    bool fixed_capacity; /* caller-owned storage, e.g. a PSRAM workspace */
} ChordArray;

typedef struct {
    PianoNoteEvent *items;
    size_t count;
    size_t capacity;
    bool fixed_capacity; /* caller-owned storage, e.g. a PSRAM workspace */
} NoteArray;

typedef struct {
    DrumEvent *items;
    size_t count;
    size_t capacity;
    bool fixed_capacity; /* caller-owned storage, e.g. a PSRAM workspace */
} DrumArray;

static inline void chord_array_free(ChordArray *arr) {
    if (arr && arr->items) {
#ifndef HARMONY_FIXED_STORAGE
        if (!arr->fixed_capacity) free(arr->items);
#endif
        arr->items = NULL;
        arr->count = 0;
        arr->capacity = 0;
    }
}

static inline void note_array_free(NoteArray *arr) {
    if (arr && arr->items) {
#ifndef HARMONY_FIXED_STORAGE
        if (!arr->fixed_capacity) free(arr->items);
#endif
        arr->items = NULL;
        arr->count = 0;
        arr->capacity = 0;
    }
}

static inline void drum_array_free(DrumArray *arr) {
    if (arr && arr->items) {
#ifndef HARMONY_FIXED_STORAGE
        if (!arr->fixed_capacity) free(arr->items);
#endif
        arr->items = NULL;
        arr->count = 0;
        arr->capacity = 0;
    }
}

ATTR_WARN_UNUSED static inline bool chord_array_reserve(ChordArray *arr, size_t need) {
    if (need <= arr->capacity) return true;
#ifdef HARMONY_FIXED_STORAGE
    return false;
#else
    if (arr->fixed_capacity || arr->capacity > SIZE_MAX / 2) return false;
    size_t next_cap = arr->capacity == 0 ? 16 : arr->capacity * 2;
    if (next_cap < need) next_cap = need;
    if (next_cap > SIZE_MAX / sizeof(*arr->items)) return false;
    ChordSpec *next = (ChordSpec *)realloc(arr->items, next_cap * sizeof(*arr->items));
    if (unlikely(!next)) return false;
    arr->items = next;
    arr->capacity = next_cap;
    return true;
#endif
}

ATTR_WARN_UNUSED static inline bool chord_array_push(ChordArray *arr, ChordSpec item) {
    if (unlikely(arr->count >= arr->capacity) &&
        (arr->count == SIZE_MAX || !chord_array_reserve(arr, arr->count + 1u))) return false;
    arr->items[arr->count++] = item;
    return true;
}

ATTR_WARN_UNUSED static inline bool note_array_push(NoteArray *arr, PianoNoteEvent item) {
    if (unlikely(arr->count >= arr->capacity)) {
#ifdef HARMONY_FIXED_STORAGE
        return false;
#else
        if (arr->fixed_capacity || arr->capacity > SIZE_MAX / (2 * sizeof(*arr->items))) return false;
        size_t next_cap = arr->capacity == 0 ? 64 : arr->capacity * 2;
        PianoNoteEvent *next = (PianoNoteEvent *)realloc(arr->items, next_cap * sizeof(PianoNoteEvent));
        if (unlikely(!next)) return false;
        arr->items = next;
        arr->capacity = next_cap;
#endif
    }
    arr->items[arr->count++] = item;
    return true;
}

ATTR_WARN_UNUSED static inline bool drum_array_push(DrumArray *arr, DrumEvent item) {
    if (unlikely(arr->count >= arr->capacity)) {
#ifdef HARMONY_FIXED_STORAGE
        return false;
#else
        if (arr->fixed_capacity || arr->capacity > SIZE_MAX / (2 * sizeof(*arr->items))) return false;
        size_t next_cap = arr->capacity == 0 ? 64 : arr->capacity * 2;
        DrumEvent *next = (DrumEvent *)realloc(arr->items, next_cap * sizeof(DrumEvent));
        if (unlikely(!next)) return false;
        arr->items = next;
        arr->capacity = next_cap;
#endif
    }
    arr->items[arr->count++] = item;
    return true;
}

/* ---- Deterministic Mulberry32 PRNG (identical to Web Audio JS engine) ---- */
typedef struct {
    uint32_t state;
} Mulberry32;

static inline uint32_t rng_u32(Mulberry32 *rng) {
    rng->state += 0x6D2B79F5u;
    uint32_t t = rng->state;
    t = (t ^ (t >> 15)) * (t | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    return t ^ (t >> 14);
}
static inline unsigned rng_percent(Mulberry32 *rng) {
    return (unsigned)(((uint64_t)rng_u32(rng) * 100u) >> 32);
}
static inline double rng_next(Mulberry32 *rng) {
    return (double)rng_u32(rng) / 4294967296.0;
}

/* ---- C17 Designated Initializer Table for 10 AFE GrooveContract 2.0 Master Contracts ---- */
static const GrooveContract MASTER_GROOVE_CONTRACTS[GROOVE_FORM_COUNT] = {
${GROOVE_MODES.map(g => {
  const meta = GROOVE_MODE_META[g], c = meta.contract;
  return `    [${meta.cEnumName}] = {
        GROOVE_${c.grid.toUpperCase()}, ${c.swingRatio}, ${c.rhLaybackBeats}, ${c.snareBackbeatLaybackBeats ?? 0}, ${c.hatOffsetBeats ?? 0}, ${c.bassPocketOffsetBeats},
        ${defaultCompProgram(g, c.pianoProgram)}, {${c.bassRegisterMidi.join(', ')}}, ${JSON.stringify(c.label)}, BASS_FEEL_${c.bassFeel.toUpperCase()},
        ${c.bass_follow_mask}, ${c.bass_follow_mask_a}, ${c.bass_follow_mask_b}, ${c.drum_only_kick_mask}, ${c.drum_only_kick_mask_a}, ${c.drum_only_kick_mask_b},
        ${c.fillArchetype}, ${c.fillStartBeat}, COMP_FILL_${c.compFillAction.toUpperCase()}, ${cChordChangeRule(g)}
    }`;
}).join(',\n')}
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

ATTR_CONST static inline double resolve_bpm_swing_ratio(GrooveContract c, double tempo_bpm) {
    if (tempo_bpm <= 0.0) return c.swing_ratio;
    double safe_bpm = CLAMP(tempo_bpm, 40.0, 200.0);
    if (c.grid == GROOVE_SIXTEENTH && c.swing_ratio > 0.5 && safe_bpm > 116.0) {
        double excess = c.swing_ratio - 0.5;
        double compress = 1.0 - (safe_bpm - 116.0) * 0.012;
        if (compress < 0.45) compress = 0.45;
        return floor((0.5 + excess * compress) * 10000.0 + 0.5) / 10000.0;
    }
    if (c.grid == GROOVE_EIGHTH && c.swing_ratio > 0.6 && safe_bpm > 116.0) {
        double excess = c.swing_ratio - 0.5;
        double compress = 1.0 - (safe_bpm - 116.0) * 0.014;
        if (compress < 0.60) compress = 0.60;
        return floor((0.5 + excess * compress) * 10000.0 + 0.5) / 10000.0;
    }
    return c.swing_ratio;
}

ATTR_CONST static inline double clamp_pocket_beats_by_bpm(double raw_beats, double tempo_bpm, double max_ms) {
    if (raw_beats == 0.0 || tempo_bpm <= 0.0) return raw_beats;
    double safe_bpm = CLAMP(tempo_bpm, 40.0, 200.0);
    double ms_per_beat = 60000.0 / safe_bpm;
    double raw_ms = raw_beats * ms_per_beat;
    return floor(CLAMP(raw_ms, -max_ms, max_ms) / ms_per_beat * 10000.0 + 0.5) / 10000.0;
}

ATTR_CONST static inline double warp_by_groove_bpm(double straight_beat, bool is_rh, GrooveContract c, double tempo_bpm) {
    double whole = floor(straight_beat + 1e-9);
    double frac  = straight_beat - whole;
    double warped_frac = frac;
    double eff_swing = resolve_bpm_swing_ratio(c, tempo_bpm);

    if (c.grid == GROOVE_EIGHTH) {
        if (frac <= 0.5) warped_frac = 2 * frac * eff_swing;
        else warped_frac = eff_swing + 2 * (frac - 0.5) * (1 - eff_swing);
    } else if (c.grid == GROOVE_SIXTEENTH) {
        double cell = floor(frac / 0.5);
        double sub  = frac - cell * 0.5;
        double half_swing = 0.5 * eff_swing;
        double warped_sub = (sub <= 0.25)
            ? (sub / 0.25) * half_swing
            : half_swing + ((sub - 0.25) / 0.25) * (0.5 - half_swing);
        warped_frac = cell * 0.5 + warped_sub;
    }
    double rh_off = is_rh ? clamp_pocket_beats_by_bpm(c.rh_layback_beats, tempo_bpm, ${COMP_RH_POCKET_MS}) : 0;
    return whole + warped_frac + rh_off;
}

/* Pocket in half-snare units. A brush can carry the clock, the backbeat or an answer. */
static inline uint8_t afe_snare_halves(const GrooveDrumKitEntry *kit, DrumPiece piece,
                                      unsigned step, bool is_fill, int velocity) {
    if (piece == DRUM_GHOST_SNARE) return 1;
    if (piece == DRUM_SIDE_STICK || piece == DRUM_BRUSH_SWIRL) {
        if (kit && piece == kit->top_piece) return 0;
        if (!kit || is_fill) return velocity < 60 ? 1 : 2;
        return step < 16 && (kit->ghost_mask & ~kit->snare_mask & (1u << step)) ? 1 : 2;
    }
    return piece == DRUM_SNARE || piece == DRUM_CLAP || piece == DRUM_BRUSH_TAP || piece == DRUM_BRUSH_SLAP ? 2 : 0;
}

static inline ChordSpec make_chord_q(
    int cycle_idx, double dur, int rel_root, int rel_bass,
    ChordQualityId qid, const char *roman, ChordCategory cat, const char *note
) {
    const ChordQualityContractSpec *spec = &CHORD_QUALITY_REGISTRY[qid];
    ChordSpec c = {0};
    c.cycle_index = cycle_idx;
    c.harmony_step = 1u;
    c.local_tonal_center_pc = -1;
    c.tonal_domain_pc = -1;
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

typedef struct { uint8_t cycle, half_beats, root, bass, quality, category; int8_t fixed_bass_pc; uint16_t chord_scale_intervals, written_mode; const char *roman, *note, *section; double energy; uint8_t function; WrittenResolution resolution; TonalTagC authored_tag; } WrittenChord;
${Object.keys(TEMPLATE_TO_C_ENUM).map(key => {
  const rows = buildBaseBlueprints(key as TemplateId).map(ch =>
    `    { ${ch.cycleIndex}, ${ch.durationBeats * 2}, ${ch.relRoot}, ${ch.relBass}, ${CHORD_QUALITY_REGISTRY[ch.qualityId].cEnumName}, CAT_${ch.category.toUpperCase()}, ${ch.fixedBassPc ?? -1}, ${ch.chordScaleIntervals ?? 0}, ${afeScaleMaskByName(afeWrittenBorrowMode(ch.writtenBorrowedFrom))}, ${JSON.stringify(ch.roman)}, ${JSON.stringify(ch.mutationReason ?? '')}, ${JSON.stringify(ch.cycleLabel)}, ${ch.sectionEnergy ?? 0}, ${['Subdominant','Dominant','Secondary Dominant'].indexOf(ch.functionLabel) + 1}, ${cWrittenResolution(ch.writtenResolution)}, ${cAuthoredTag(ch.authoredTag)} }`);
  return `static const WrittenChord ESP_RODATA score_${key}[] = {\n${rows.join(',\n')}\n};`;
}).join('\n')}
static const struct { const WrittenChord *rows; size_t count; } TEMPLATE_BANK[TEMPLATE_COUNT] = {
${Object.entries(TEMPLATE_TO_C_ENUM).map(([key,id]) =>
  `    [${id}] = { score_${key}, sizeof(score_${key})/sizeof(WrittenChord) }`).join(',\n')}
};

static inline bool is_h44_template(TemplateKind tpl) {
    return tpl >= ${TEMPLATE_TO_C_ENUM[H44_IDS[0]]} && tpl <= ${TEMPLATE_TO_C_ENUM[H44_IDS[H44_IDS.length - 1]]};
}

ATTR_CONST static inline bool is_minor_template(TemplateKind tpl) {
    static const bool ESP_RODATA minor_form[TEMPLATE_COUNT] = {
        ${TEMPLATE_ORDER.filter(isMinorTemplate).map(id => `[${TEMPLATE_TO_C_ENUM[id]}] = true`).join(', ')}
    };
    return (unsigned)tpl < TEMPLATE_COUNT ? minor_form[tpl] : false;
}

static inline bool build_template(TemplateKind tpl, ChordArray *out) {
    const size_t first = out->count;
    if ((unsigned)tpl >= TEMPLATE_COUNT) goto fail;
    for (size_t i = 0; i < TEMPLATE_BANK[tpl].count; ++i) {
        WrittenChord c = TEMPLATE_BANK[tpl].rows[i];
        if (!chord_array_push(
                out, make_chord_q(c.cycle, c.half_beats / 2.0, c.root, c.bass, c.quality, c.roman, c.category, c.note)))
            goto fail;
        out->items[out->count - 1].fixed_bass_plus_one = (uint8_t)(c.fixed_bass_pc + 1);
        out->items[out->count - 1].chord_scale_intervals = c.chord_scale_intervals;
        out->items[out->count - 1].written_mode = c.written_mode;
        out->items[out->count - 1].written_function = c.function;
        out->items[out->count - 1].written_resolution = c.resolution;
        out->items[out->count - 1].authored_tag = c.authored_tag;
        out->items[out->count - 1].section_label = c.section;
        out->items[out->count - 1].section_energy = c.energy;
    }
    return true;
fail:
    out->count = first;
    return false;
}

/* ---- Unified 3-Pillar Layer 2 Harmony Engine (Tonicization + Borrowing + Connectors) ----
 * Bit-exact C17 mirror of TS applyUnifiedLayer2Harmony():
 *   - M2, M1 and M3 share fixed-size slot metadata and reuse the caller's score buffer.
 *   - Writes explicit 12-bit local chord_scale_intervals for downstream afe_comp / melody
 *   - Preserves authored non-diatonic slots & enforces zero dangling secondary-dominant obligations */
#define L2_MAX_SLOTS 64u
#define L2_SCALE_IONIAN        0xAB5u
#define L2_SCALE_DORIAN        0x6ADu
#define L2_SCALE_LYDIAN        0xAD5u
#define L2_SCALE_MIXOLYDIAN    0x6B5u
#define L2_SCALE_LOCRIAN_NAT2  0x56Du
#define L2_SCALE_PHRYGIAN_DOM  0x5B3u
#define L2_SCALE_MIXOLYDIAN_B6 0x5B5u
#define L2_SCALE_LYDIAN_DOM    0x6D5u
#define L2_SCALE_ALTERED       0x55Bu
#define L2_SCALE_WH_DIM        0xB6Du
#define L2_SCALE_HW_DIM        0x6DBu
#define L2_SCALE_MELODIC_MIN   0xAADu

typedef struct {
    uint8_t  count;        /* 0=keep orig, 1=c0 only, 2=c0+c1 */
    uint8_t  keep_orig0;   /* 1 if c0 preserves base[i] chord with new duration */
    int8_t   resolve_tgt;  /* -1=none, 0..11=required next slot root */
    uint8_t  split_half0;  /* c0 duration in half-beats (0.5 beat units) */
    uint8_t  q0, q1;       /* ChordQualityId */
    uint8_t  r0, b0, r1, b1;
    uint8_t  cat0, cat1;   /* ChordCategory */
    uint8_t  lift0, lift1; /* energy lift in 0.01 units */
    uint8_t  step0, step1; /* harmony_step: 2=Step2, 3=Step3 */
    uint16_t sc0, sc1;     /* 12-bit local chord_scale_intervals */
    uint8_t  roman_kind0, roman_kind1;
    TonalTagC ton0, ton1;
} L2SlotPlan;

typedef struct {
    uint8_t idx;
    uint8_t kind;
    int16_t score;
} L2Cand;

static inline bool l2_is_minor_quality(ChordQualityId qid) {
    const ChordQualityContractSpec *sp = &CHORD_QUALITY_REGISTRY[qid];
    bool has_m3 = false, has_M3 = false;
    for (uint8_t i = 0; i < sp->interval_count; ++i) {
        int iv = sp->intervals[i] % 12;
        if (iv == 3) has_m3 = true;
        if (iv == 4) has_M3 = true;
    }
    return has_m3 && !has_M3;
}

static inline bool l2_has_iv(ChordQualityId qid, int target_iv) {
    const ChordQualityContractSpec *sp = &CHORD_QUALITY_REGISTRY[qid];
    int norm = ((target_iv % 12) + 12) % 12;
    for (uint8_t i = 0; i < sp->interval_count; ++i) {
        if (((sp->intervals[i] % 12) + 12) % 12 == norm) return true;
    }
    return false;
}

static inline bool l2_allows_1st_inv_bass(bool want_1st, int dom_root, bool target_root_pos,
                                          int prev_bass, int cur_bass) {
    if (!want_1st || !target_root_pos) return false;
    int inv_bass = (dom_root + 4) % 12;
    if (cur_bass == inv_bass) return true;
    if (prev_bass < 0) return true;
    int d = (inv_bass - prev_bass + 12) % 12;
    int step = d < 12 - d ? d : 12 - d;
    return step <= 2;
}

static inline bool quality_is_dim(ChordQualityId quality) {
    const ChordQualityContractSpec *ch = &CHORD_QUALITY_REGISTRY[quality];
    bool m3 = false, b5 = false;
    for (size_t k = 0; k < ch->interval_count; ++k) {
        int iv = ch->intervals[k] % 12;
        if (iv == 3) m3 = true;
        if (iv == 6) b5 = true;
    }
    return m3 && b5;
}

static inline bool quality_is_dim7(ChordQualityId quality) {
    const ChordQualityContractSpec *ch = &CHORD_QUALITY_REGISTRY[quality];
    bool m3 = false, b5 = false, d7 = false;
    for (size_t k = 0; k < ch->interval_count; ++k) {
        int iv = ch->intervals[k] % 12;
        if (iv == 3) m3 = true;
        if (iv == 6) b5 = true;
        if (iv == 9) d7 = true;
    }
    return m3 && b5 && d7;
}

static inline void l2_style_dom(int style, bool target_minor, bool use_subv, bool is_minor_key,
                                ChordQualityId *out_q, uint16_t *out_sc, bool *out_3rd) {
    if (use_subv) {
        *out_q = style == 1 ? QUAL_DOM13_SH11 : QUAL_DOM9_SH11;
        *out_sc = L2_SCALE_LYDIAN_DOM;
        *out_3rd = false;
        return;
    }
    switch (style) {
    case 0:
        *out_q = target_minor ? QUAL_DOM7_B13 : QUAL_DOM9;
        *out_sc = target_minor ? L2_SCALE_MIXOLYDIAN_B6 : L2_SCALE_MIXOLYDIAN; *out_3rd = false; return;
    case 1:
        *out_q = target_minor ? QUAL_H44_ALT : QUAL_FULL_DOM13;
        *out_sc = target_minor ? L2_SCALE_ALTERED : L2_SCALE_MIXOLYDIAN; *out_3rd = false; return;
    case 2:
        *out_q = target_minor ? QUAL_DOM7_ALT : QUAL_FULL_DOM13;
        *out_sc = target_minor ? L2_SCALE_ALTERED : L2_SCALE_MIXOLYDIAN; *out_3rd = false; return;
    case 3:
        *out_q = target_minor ? QUAL_DOM7 : QUAL_DOM9;
        *out_sc = target_minor ? L2_SCALE_MIXOLYDIAN_B6 : L2_SCALE_MIXOLYDIAN; *out_3rd = false; return;
    default:
        if (target_minor) {
            *out_q = is_minor_key ? QUAL_DOM7B9 : QUAL_DOM7;
            *out_sc = is_minor_key ? L2_SCALE_PHRYGIAN_DOM : L2_SCALE_MIXOLYDIAN_B6;
        } else {
            *out_q = QUAL_DOM9;
            *out_sc = L2_SCALE_MIXOLYDIAN;
        }
        *out_3rd = true; return;
    }
}

static inline const char *l2_roman_str(uint8_t rk) {
    static const char *const ESP_RODATA tbl[] = {
        "V/X", "subV7", "V/X", "ii/X", "iv9", "iv6(9)", "bVII13", "bVII9#11",
        "bVImaj9", "bVIIadd9", "bVImaj7#11", "iim7b5", "IV13 (Dorian)", "IV9 (Dorian)",
        "V7sus4", "V7(#9)", "V7alt", "V7(b9)", "bIImaj7#11", "bVImaj9#11", "i6(9)", "#dim7->",
        "V7", "IVmaj9", "V/3", "bIIImaj9", "Imaj9", "V7(b13)", "V7(#9,b13)"
    };
    return rk < (sizeof(tbl) / sizeof(tbl[0])) ? tbl[rk] : "V/X";
}

static inline bool is_assembled_song(const GeneratorOptions *opts) {
    return opts->song_assembly != SONG_FORM_SINGLE;
}

static inline bool effective_song_minor(const GeneratorOptions *opts) {
    if (is_assembled_song(opts)) {
        if (opts->song_minor == SONG_MODE_MAJOR) return false;
        if (opts->song_minor == SONG_MODE_MINOR) return true;
    }
    return is_minor_template(opts->tpl);
}

static inline uint8_t resolve_effective_l2_mask(const GeneratorOptions *opts) {
    const bool h44 = !is_assembled_song(opts) && is_h44_template(opts->tpl);
    const bool use_core = opts->harmony_layer == HARMONY_LAYER_CORE ||
                          (opts->harmony_layer == HARMONY_LAYER_AUTO && h44);
    if (use_core) return 0u;
    if (opts->harmony_l2_mask != 0u) return (uint8_t)(opts->harmony_l2_mask & HARMONY_L2_ALL);
    const double sec = CLAMP(opts->secondary_dominant_prob, 0.0, 1.0);
    const double mod = CLAMP(opts->modal_interchange_prob, 0.0, 1.0);
    return (uint8_t)((sec > 0.0 ? HARMONY_L2_TONICIZE : 0u) |
                     (mod > 0.0 ? HARMONY_L2_BORROW : 0u) |
                     ((sec > 0.0 || mod > 0.0) ? HARMONY_L2_CONNECTOR : 0u));
}

/* Preserve the host's source precision until each player quantizes the shared
   energy. An early float cast rounds half-percent PAD velocities downward. */
static inline void l2_set_energy(ChordSpec *dst, const ChordSpec *src, uint8_t lift_pct) {
    static const double ESP_RODATA lift_tbl[] = {
        0.0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, [8] = 0.08, [12] = 0.12
    };
    if (src->section_energy > 0 && lift_pct < sizeof(lift_tbl)/sizeof(lift_tbl[0]))
        dst->section_energy = fmin(1.0, src->section_energy + lift_tbl[lift_pct]);
}

static inline ChordSpec l2_make_spec(const ChordSpec *src, double dur, uint8_t root, uint8_t bass,
                                     uint8_t qual, uint8_t cat, uint16_t scale, uint8_t lift_pct,
                                     uint8_t rk, uint8_t step, TonalTagC tonal_op) {
    ChordSpec ch = make_chord_q(src->cycle_index, dur, root, bass, (ChordQualityId)qual,
                                l2_roman_str(rk), (ChordCategory)cat, "L2");
    ch.harmony_step = step ? step : 2u;
    if (ch.harmony_step == 2)
        ch.l2_module = cat == CAT_MODAL_INTERCHANGE ? 2 : (rk == 21 || rk == 24) ? 3 : 1;
    if (ch.l2_module == 2) ch.borrow_scope = BORROW_SCOPE_LOCAL;
    ch.fixed_bass_plus_one = 0u;
    ch.chord_scale_intervals = scale;
    ch.tonal_op = tonal_op;
    ch.section_label = src->section_label;
    ch.directive = src->directive;
    if (ch.harmony_step != 3u && src->modal_shift) ch.modal_shift = src->modal_shift;
    l2_set_energy(&ch, src, lift_pct);
    return ch;
}

/* ---- 4-Zone Micro Clean-Zone Scanner & 3-Tier Macro Purity Classifier ---- */
#define CLEAN_ZONE_CLEAN   0u
#define CLEAN_ZONE_ANCHOR  1u
#define CLEAN_ZONE_BUFFER  2u
#define CLEAN_ZONE_FROZEN  3u

#define PURITY_PURE_CLEAN   0u
#define PURITY_SEMI_CLEAN   1u
#define PURITY_RICH_COLORED 2u

typedef struct {
    uint8_t tier;
    uint8_t zones[L2_MAX_SLOTS];
    uint8_t authored_color;
    uint8_t authored_tonicize;
    uint8_t authored_borrow;
    uint8_t authored_chromatic;
    uint8_t clean_slots;
    bool    has_native_turnaround;
} CleanZoneAnalysisC;

static inline int l2_degree(const ChordSpec *ch) {
    return (ch->rel_root + 12 - ch->modal_shift) % 12;
}

static inline bool quality_has_dom7(ChordQualityId quality) {
    const ChordQualityContractSpec *ch = &CHORD_QUALITY_REGISTRY[quality];
    bool m3 = false, b7 = false;
    for (size_t k = 0; k < ch->interval_count; ++k) {
        int iv = ch->intervals[k] % 12;
        if (iv == 4) m3 = true;
        if (iv == 10) b7 = true;
    }
    return m3 && b7;
}

static inline bool quality_has_dom7_sus(ChordQualityId quality) {
    const ChordQualityContractSpec *ch = &CHORD_QUALITY_REGISTRY[quality];
    bool p4 = false, b7 = false;
    for (size_t k = 0; k < ch->interval_count; ++k) {
        int iv = ch->intervals[k] % 12;
        if (iv == 3 || iv == 4) return false;
        if (iv == 5) p4 = true;
        if (iv == 10) b7 = true;
    }
    return p4 && b7;
}

static inline bool cz_is_diatonic(const ChordSpec *ch, bool is_minor) {
    const uint16_t mask = is_minor ? 0x5ADu : 0xAB5u;
    int degree = l2_degree(ch);
    bool ok = (mask & (1u << degree)) != 0u;
    if (ok) {
        for (size_t k = 0; k < ch->interval_count; ++k) {
            int pc = (degree + ch->intervals[k]) % 12;
            if ((mask & (1u << pc)) == 0u) { ok = false; break; }
        }
    }
    if (!ok && is_minor && degree == 7) {
        if (quality_has_dom7(ch->quality_id) || quality_has_dom7_sus(ch->quality_id))
            return true;
    }
    return ok;
}

static inline bool l2_is_cadence_landing(const ChordArray *base, size_t idx, bool is_minor) {
    if (idx == 0u) return false;
    const ChordSpec *pv = &base->items[idx - 1u];
    const ChordSpec *cur = &base->items[idx];
    if ((cur->rel_root - pv->rel_root + 12) % 12 != 5) return false;
    return quality_has_dom7(pv->quality_id) ||
           (l2_degree(pv) == 7 && l2_degree(cur) == 0) ||
           (is_minor && l2_degree(pv) == 10 && l2_degree(cur) == 3);
}

static inline int cz_eff_bass(const ChordSpec *ch, int key_root_pc) {
    return ch->fixed_bass_plus_one
        ? ((int)ch->fixed_bass_plus_one - 1 - key_root_pc + 12) % 12
        : ch->rel_bass;
}

static inline bool slot_is_authored_parallel_borrow_c(int rel_root, int rel_bass, ChordQualityId quality,
                                                      ChordCategory category, bool is_minor) {
    const uint16_t key_mask = is_minor ? 0x5ADu : 0xAB5u;
    const ChordQualityContractSpec *q = &CHORD_QUALITY_REGISTRY[quality];
    const int rr = (rel_root % 12 + 12) % 12;
    const int rb = (rel_bass % 12 + 12) % 12;
    bool all_tones_in = ((key_mask >> rr) & 1u) != 0u;
    if (all_tones_in) {
        for (size_t k = 0; k < q->interval_count; ++k) {
            if (((key_mask >> ((rr + q->intervals[k]) % 12)) & 1u) == 0u) { all_tones_in = false; break; }
        }
    }
    bool all_in = all_tones_in && (((key_mask >> rb) & 1u) != 0u);
    if (all_in && category == CAT_DIATONIC) return false;
    bool has_m3 = l2_has_iv(quality, 4);
    bool has_b7 = l2_has_iv(quality, 10);
    if (rr == 7 && has_m3 && has_b7 && category != CAT_SECONDARY_DOMINANT) {
        if (is_minor || category == CAT_DIATONIC) return false;
    }
    if (category == CAT_SECONDARY_DOMINANT || (rr == 1 && has_m3 && has_b7)) return false;
    if (is_minor && rr == 10 && all_in) return false;
    if (category == CAT_PASSING_CHROMATIC) {
        bool is_dim = quality_is_dim(quality);
        bool is_min_ii = l2_has_iv(quality, 3) && !has_m3;
        bool is_pass_dom = has_m3 && has_b7;
        if (is_dim || is_min_ii || is_pass_dom || all_tones_in) return false;
    }
    return true;
}

static inline bool has_authored_parallel_borrow_specs_c(const ChordArray *base, size_t n,
                                                        int key_root_pc, bool is_minor) {
    for (size_t i = 0; i < n; ++i) {
        const ChordSpec *ch = &base->items[i];
        int bass = cz_eff_bass(ch, key_root_pc);
        if (slot_is_authored_parallel_borrow_c(ch->rel_root, bass, ch->quality_id, ch->category, is_minor))
            return true;
    }
    return false;
}

static inline bool template_has_authored_parallel_borrow_c(TemplateKind tpl, bool is_minor) {
    const WrittenChord *rows = TEMPLATE_BANK[tpl].rows;
    const size_t count = TEMPLATE_BANK[tpl].count;
    for (size_t i = 0; i < count; ++i) {
        int bass = rows[i].fixed_bass_pc >= 0 ? (rows[i].fixed_bass_pc % 12) : rows[i].bass;
        if (slot_is_authored_parallel_borrow_c(rows[i].root, bass, (ChordQualityId)rows[i].quality,
                                               (ChordCategory)rows[i].category, is_minor))
            return true;
    }
    return false;
}

static inline void analyze_clean_zones_c(const ChordArray *base, size_t n, int key_root_pc,
                                         bool is_minor, int seam_target_root, CleanZoneAnalysisC *out) {
    memset(out, 0, sizeof(*out));
    uint8_t is_color[L2_MAX_SLOTS];
    uint8_t slot_bar[L2_MAX_SLOTS];
    memset(is_color, 0, n);
    double beat_cursor = 0.0;
    for (size_t i = 0; i < n; ++i) {
        slot_bar[i] = (uint8_t)((int)((beat_cursor + 1e-6) / 4.0));
        beat_cursor += base->items[i].duration_beats;
    }

    for (size_t i = 0; i < n; ++i) {
        const ChordSpec *bp = &base->items[i];
        if (!cz_is_diatonic(bp, is_minor)) {
            is_color[i] = 1u;
            out->zones[i] = CLEAN_ZONE_FROZEN;
            ++out->authored_color;
            if (bp->category == CAT_SECONDARY_DOMINANT || bp->l2_module == 1u) ++out->authored_tonicize;
            else if (bp->category == CAT_PASSING_CHROMATIC || bp->l2_module == 3u) ++out->authored_chromatic;
            else ++out->authored_borrow;
        } else if (bp->l2_module == 1u) {
            is_color[i] = 1u;
            out->zones[i] = CLEAN_ZONE_FROZEN;
            ++out->authored_color;
            ++out->authored_tonicize;
        } else if (bp->l2_module == 3u) {
            out->zones[i] = CLEAN_ZONE_FROZEN;
            ++out->authored_chromatic;
        }
    }

    for (size_t i = 0; i < n; ++i) {
        if (!is_color[i]) continue;
        const ChordSpec *cur = &base->items[i];
        if (i + 1u < n) {
            if (cur->category == CAT_SECONDARY_DOMINANT || cur->category == CAT_PASSING_CHROMATIC ||
                cur->l2_module == 1u ||
                l2_degree(cur) == 10 || l2_degree(cur) == 1 ||
                (!is_minor && (l2_degree(cur) == 5 || l2_degree(cur) == 2))) {
                out->zones[i + 1u] = CLEAN_ZONE_FROZEN;
            }
        }
        if (i > 0u) {
            const ChordSpec *prev = &base->items[i - 1u];
            bool cur_min = l2_is_minor_quality(cur->quality_id);
            bool prev_min = l2_is_minor_quality(prev->quality_id);
            if (slot_bar[i] == slot_bar[i - 1u])
                out->zones[i - 1u] = CLEAN_ZONE_FROZEN;
            if (!is_minor && l2_degree(cur) == 5 && cur_min && l2_degree(prev) == 5 && !prev_min)
                out->zones[i - 1u] = CLEAN_ZONE_FROZEN;
            if (cur->category == CAT_SECONDARY_DOMINANT && prev->rel_root == (cur->rel_root + 7) % 12 && prev_min)
                out->zones[i - 1u] = CLEAN_ZONE_FROZEN;
        }
    }

    for (size_t i = 0; i < n; ++i) {
        int bi = cz_eff_bass(&base->items[i], key_root_pc);
        if (bi == base->items[i].rel_root) continue;
        int d_prev = i > 0u ? (bi - cz_eff_bass(&base->items[i - 1u], key_root_pc) + 12) % 12 : 99;
        int d_next = i + 1u < n ? (cz_eff_bass(&base->items[i + 1u], key_root_pc) - bi + 12) % 12 : 99;
        bool step_prev = d_prev == 1 || d_prev == 2 || d_prev == 10 || d_prev == 11;
        bool step_next = d_next == 1 || d_next == 2 || d_next == 10 || d_next == 11;
        bool pedal = (i > 0u && d_prev == 0) || (i + 1u < n && d_next == 0);
        if (step_prev || step_next || pedal) out->zones[i] = CLEAN_ZONE_FROZEN;
    }

    for (size_t i = 1u; i < n; ++i) {
        if (out->zones[i] != CLEAN_ZONE_CLEAN) continue;
        if (is_color[i - 1u] || (i > 1u && is_color[i - 2u] && out->zones[i - 1u] == CLEAN_ZONE_FROZEN))
            out->zones[i] = CLEAN_ZONE_BUFFER;
    }

    if (n > 3u && out->zones[0] == CLEAN_ZONE_CLEAN) out->zones[0] = CLEAN_ZONE_ANCHOR;

    if (n > 0u) {
        const ChordSpec *last = &base->items[n - 1u];
        int start_root = seam_target_root >= 0 ? seam_target_root : base->items[0].rel_root;
        bool dom_to_start = (last->rel_root == (start_root + 7) % 12 || last->rel_root == (start_root + 1) % 12) &&
                            quality_has_dom7(last->quality_id);
        out->has_native_turnaround =
            (last->category == CAT_SECONDARY_DOMINANT &&
             ((last->rel_root + 5) % 12 == start_root || (last->rel_root + 11) % 12 == start_root)) ||
            (last->rel_root == (start_root + 1) % 12 && dom_to_start) ||
            (last->rel_root == (start_root + 7) % 12 && last->duration_beats <= 2.5);
    }

    uint8_t clean_n = 0u, frozen_n = 0u;
    for (size_t i = 0; i < n; ++i) {
        if (out->zones[i] == CLEAN_ZONE_CLEAN) ++clean_n;
        else if (out->zones[i] == CLEAN_ZONE_FROZEN) ++frozen_n;
    }
    out->clean_slots = clean_n;
    if (out->authored_color == 0u) out->tier = PURITY_PURE_CLEAN;
    else if (out->authored_color <= 2u && clean_n >= 2u && (size_t)frozen_n + 2u <= n) out->tier = PURITY_SEMI_CLEAN;
    else out->tier = PURITY_RICH_COLORED;
}

static inline int pc12(int n) { return (n % 12 + 12) % 12; }

/* Plan and render a complete M3 line from its lowest pitch class. */
static inline int m3_line_low_midi(BassRegister reg, int low_pc, int span) {
    int low = reg.lo + pc12(low_pc - reg.lo);
    return low + span <= reg.hi ? low : -1;
}

static inline bool m3_apply_loop(ChordArray *out, size_t first, const GeneratorOptions *o, uint8_t mask);
enum { REPRISE_SINGLE_VERSE = 4 }; /* Shared Step 2 budget, no first-pass draw or saved reprise. */

static inline uint16_t l2_duration_h(const uint16_t *ends, size_t i) {
    return (uint16_t)(ends[i] - (i ? ends[i - 1u] : 0u));
}

${borrowPlannerSource}
${tonicizePlannerSource}

/* The score is a view into the current section. Only uncommitted edits live in
   plans. Original clean zones and per-slot permissions follow each split. */
typedef struct {
    ChordArray score;
    L2SlotPlan plans[L2_MAX_SLOTS];
    uint16_t beat_ends_h[L2_MAX_SLOTS];
    uint8_t protect_target[L2_MAX_SLOTS], touched[L2_MAX_SLOTS];
    uint8_t split_borrow[L2_MAX_SLOTS], m2_kind[L2_MAX_SLOTS];
    uint8_t lift_pct[L2_MAX_SLOTS];
    size_t first, used;
    int seam_mode, seam_root, key_root_pc;
    uint16_t last_bar_h;
    bool entry_pickup;
} L2SectionC;

static inline bool l2_commit_stage(L2SectionC *s, CleanZoneAnalysisC *cz, ChordArray *out) {
    const size_t n = s->score.count;
    L2SlotPlan *plans = s->plans;
    if (s->seam_mode >= 0) {
        if (!s->entry_pickup || !plans[0].keep_orig0) plans[0].count = 0;
        for (size_t i = 1; i < n; ++i) {
            if ((s->seam_mode == SEAM_BUILDUP && s->beat_ends_h[i] > s->last_bar_h) ||
                (s->seam_mode == SEAM_NONE && i + 1u == n)) plans[i].count = 0;
        }
    }

    /* A two-bar cadence is one operation. Removing either slot can invalidate
       a preceding obligation, so resolve all such dependencies before writing. */
    bool changed;
    do {
        changed = false;
        for (size_t i = 0; i < n; ++i) {
            L2SlotPlan *p = &plans[i];
            if (p->count && p->resolve_tgt >= 0) {
                size_t j = (i + 1u) % n;
                int root = !j && s->seam_root >= 0 ? s->seam_root :
                    (plans[j].count && !plans[j].keep_orig0 ? plans[j].r0 : s->score.items[j].rel_root);
                if (root != p->resolve_tgt) {
                    p->count = 0;
                    changed = true;
                }
            }
            if (i && m2_is_pair(s->m2_kind[i]) && !!p->count != !!plans[i - 1u].count) {
                p->count = plans[i - 1u].count = 0;
                changed = true;
            }
        }
    } while (changed);

    size_t expanded = n, used = 0;
    for (size_t i = 0; i < n; ++i) {
        const L2SlotPlan *p = &plans[i];
        if (!p->count) continue;
        expanded += p->count == 2u;
        if (i + 1u < n && m2_is_pair(s->m2_kind[i + 1u])) continue;
        ++used;
        if (s->m2_kind[i] == BK_IV_TO_IV_FULL && i) s->protect_target[i - 1u] = 1u;
        if (p->resolve_tgt >= 0) s->protect_target[(i + 1u) % n] = 1u;
    }
    if (expanded > L2_MAX_SLOTS || s->first > SIZE_MAX - expanded) return false;
    if (used || out->count == s->first) {
        /* Rebind after reserve. The caller may already hold this section in
           its output buffer, so shift it by just the number of new slots. */
        const bool alias = out->items && s->score.items == out->items + s->first;
        if (!chord_array_reserve(out, s->first + expanded)) return false;
        ChordSpec *dst = out->items + s->first;
        const ChordSpec *src = alias ? dst + (expanded - n) : s->score.items;
        if (alias && expanded != n) memmove(dst + (expanded - n), dst, n * sizeof(*dst));
        size_t j = 0;
        for (size_t i = 0; i < n; ++i) {
            const L2SlotPlan *p = &plans[i];
            ChordSpec orig = src[i];
            orig.rel_bass = cz_eff_bass(&orig, s->key_root_pc);
            if (!p->count) {
                dst[j++] = orig;
                continue;
            }
            uint16_t duration = l2_duration_h(s->beat_ends_h, i);
            uint16_t head = p->count == 2u ? p->split_half0 : duration;
            /* Each lift is relative to the written chord. A second stage
               adds only the increment beyond the color already heard. */
            uint8_t prior = s->lift_pct[i];
            uint8_t add0 = p->lift0 > prior ? (uint8_t)(p->lift0 - prior) : 0u;
            uint8_t add1 = p->lift1 > prior ? (uint8_t)(p->lift1 - prior) : 0u;
            if (p->keep_orig0) {
                dst[j] = orig;
                dst[j++].duration_beats = head * 0.5f;
            } else {
                dst[j++] = l2_make_spec(&orig, head * 0.5f, p->r0, p->b0, p->q0, p->cat0,
                                         p->sc0, add0, p->roman_kind0, p->step0, p->ton0);
            }
            if (p->count == 2u) {
                ChordSpec tail = l2_make_spec(&orig, (duration - head) * 0.5f, p->r1, p->b1, p->q1, p->cat1,
                                              p->sc1, add1, p->roman_kind1, p->step1, p->ton1);
                if (tail.l2_module == 1u && i + 1u < n && src[i + 1u].modal_shift)
                    tail.modal_shift = src[i + 1u].modal_shift;
                dst[j++] = tail;
            }
        }
        out->count = s->first + expanded;
        s->score = (ChordArray){dst, expanded, expanded, true};
        s->used += used;

        /* Expand in reverse so no unread source metadata gets overwritten. */
        for (size_t i = n; i-- > 0;) {
            const L2SlotPlan *p = &plans[i];
            const bool split = p->count == 2u;
            const size_t last = --j;
            const uint16_t end_h = s->beat_ends_h[i];
            const uint8_t prior = s->lift_pct[i];
            const uint8_t lift0 = p->count && !p->keep_orig0 && p->lift0 > prior ? p->lift0 : prior;
            s->lift_pct[last] = split ? (p->lift1 > prior ? p->lift1 : prior) : lift0;
            cz->zones[last] = cz->zones[i];
            s->protect_target[last] = s->protect_target[i];
            s->touched[last] = s->touched[i] || p->count;
            s->split_borrow[last] = !split && s->split_borrow[i] && s->touched[last];
            s->beat_ends_h[last] = end_h;
            if (split) {
                --j;
                cz->zones[j] = cz->zones[last];
                s->protect_target[j] = s->protect_target[last];
                s->touched[j] = 1u;
                s->split_borrow[j] = 0u;
                s->lift_pct[j] = lift0;
                s->beat_ends_h[j] = (uint16_t)((i ? s->beat_ends_h[i - 1u] : 0u) + p->split_half0);
            }
        }
    }
    memset(s->plans, 0, expanded * sizeof(*plans));
    memset(s->m2_kind, 0, expanded);
    return true;
}

/* Prevent writes to a tagged chain while allowing a pivot into its unchanged ii. */
static inline void protect_tonicizations_c(const ChordArray *base, uint8_t *protect_target,
                                           bool loop, int seam_root) {
    const size_t n = base->count;
    for (size_t i = 0; i < n; ++i) {
        const ChordSpec *ch = &base->items[i];
        const TonalTagC tag = ch->tonal_op.kind ? ch->tonal_op : ch->authored_tag;
        if (tag.kind != TTAG_TONICIZATION || (tag.b & 3u) != 1u) continue;
        const size_t next = i + 1u == n && loop ? 0u : i + 1u;
        const ChordSpec *target = next < n ? &base->items[next] : NULL;
        if ((target ? target->rel_root : seam_root) != tag.a ||
            (target && quality_is_dim(target->quality_id))) continue;
        protect_target[i] = 1u;
        if (target) protect_target[next] = 1u;
        if (!i && !loop) continue;
        const size_t prev = i ? i - 1u : n - 1u;
        const ChordSpec *p = &base->items[prev];
        const TonalTagC head = p->tonal_op.kind ? p->tonal_op : p->authored_tag;
        if (head.kind == TTAG_TONICIZATION && (head.b & 3u) == 2u && head.a == tag.a)
            protect_target[prev] = 1u;
    }
}

static inline bool apply_section_layer2_harmony(const ChordArray *base, const GeneratorOptions *opts,
                                                   Mulberry32 *rng, uint8_t l2_mask,
                                                   bool is_minor_override, bool has_seam_target,
                                                   int seam_root, int seam_mode, bool seam_only,
                                                   uint8_t reprise_stage, size_t inherited_used,
                                                   size_t base_max_override, bool has_base_max_override,
                                                   size_t *out_step2_used, size_t *out_base_max,
                                                   ChordArray *out) {
    const size_t first = out->count;
    size_t n = base->count;
    if (out_step2_used) *out_step2_used = 0u;
    if (out_base_max) *out_base_max = 0u;
    if (n == 0 || l2_mask == 0u) {
        for (size_t i = 0; i < base->count; ++i) {
            ChordSpec ch = base->items[i];
            if (ch.fixed_bass_plus_one)
                ch.rel_bass = (ch.fixed_bass_plus_one - 1 - opts->key_root_pc + 12) % 12;
            if (!chord_array_push(out, ch)) goto fail;
        }
        return true;
    }

    if (n > L2_MAX_SLOTS) goto fail;
    L2SectionC stage = {
        .score = *base, .first = first, .seam_mode = seam_mode,
        .seam_root = has_seam_target ? seam_root : -1, .key_root_pc = opts->key_root_pc
    };
    base = &stage.score;
    const int style = (int)opts->groove_form / 2; /* 0=boombap, 1=jazz, 2=rnb, 3=pop, 4=pianosong */
    const bool is_minor = is_minor_override;
    CleanZoneAnalysisC cz;
    analyze_clean_zones_c(base, n, opts->key_root_pc, is_minor, has_seam_target ? seam_root : -1, &cz);
    protect_tonicizations_c(base, stage.protect_target, seam_mode < 0, stage.seam_root);

    const bool shifted = base->items[n-1].modal_shift != 0;
    const bool entry_pickup = shifted && n > 1 && !base->items[0].modal_shift && base->items[1].modal_shift &&
                              cz.zones[0] == CLEAN_ZONE_ANCHOR && base->items[0].duration_beats == 4;
    if (seam_mode >= 0 && !entry_pickup) cz.zones[0] = CLEAN_ZONE_FROZEN;
    stage.entry_pickup = entry_pickup;
    uint16_t *beat_ends_h = stage.beat_ends_h;
    uint8_t *protect_target = stage.protect_target;
    const uint8_t *touched = stage.touched;
    L2SlotPlan *plans = stage.plans;
    uint16_t total_h = 0;
    for (size_t i = 0; i < n; ++i) {
        total_h += (uint16_t)((float)base->items[i].duration_beats * 2.0f + 0.5f);
        beat_ends_h[i] = total_h;
        if (i && is_minor && l2_degree(&base->items[i-1]) == 7 && !l2_degree(&base->items[i]) &&
            quality_has_dom7(base->items[i-1].quality_id)) protect_target[i] = 1;
        if (i > 0 && base->items[i - 1].category == CAT_SECONDARY_DOMINANT) {
            int pr = base->items[i - 1].rel_root;
            if (base->items[i].rel_root == (pr + 5) % 12 || base->items[i].rel_root == (pr + 11) % 12)
                protect_target[i] = 1u;
        }
    }
    int total_bars = (total_h + 4u) / 8u;
    if (total_bars < 1) total_bars = 1;
    const uint16_t seam_last_bar_h = total_h > 8u ? (uint16_t)(total_h - 8u) : 0u;
    stage.last_bar_h = seam_last_bar_h;

    /* ---- V3: M2 borrow, M1 tonicize, M3 passing and seams ---- */
    const size_t raw_max_step2_total =
        cz.tier == PURITY_RICH_COLORED ? 0u
        : cz.tier == PURITY_SEMI_CLEAN ? 1u
        : style == 0 ? (total_bars >= 12 ? 2u : 1u)
        : style == 1 ? (total_bars >= 12 ? 4u : total_bars >= 8 ? 3u : 1u)
        : style == 3 ? (total_bars >= 8 ? 2u : 1u)
        : (total_bars >= 12 ? 3u : total_bars >= 8 ? 2u : 1u);

    static const uint16_t first_clean_limit[] = { ${FIRST_PASS_CLEAN_LIMIT.join(',')} };
    static const uint16_t first_ton_pref[] = { ${FIRST_PASS_TON_PREF.join(',')} };
    const uint32_t stage_hash = ((opts->seed ^ ((uint32_t)(base->items[0].cycle_index + 1) * 0x9e3779b9u) ^ 0x52455052u) * 0x85ebca6bu);
    const unsigned stage_byte = stage_hash >> 24;
    size_t max_step2_total = raw_max_step2_total;
    bool first_prefer_ton = false;
    if (reprise_stage == REPRISE_SINGLE_VERSE) {
        max_step2_total = raw_max_step2_total > 0u ? 1u : 0u;
    } else if (reprise_stage == 1u) {
        if (cz.tier == PURITY_PURE_CLEAN) {
            max_step2_total = stage_byte < first_clean_limit[style] ? (raw_max_step2_total > 0u ? 1u : 0u) : 0u;
        } else if (cz.tier == PURITY_SEMI_CLEAN) {
            max_step2_total = stage_byte < ${FIRST_PASS_SEMI_LIMIT}u ? (raw_max_step2_total > 0u ? 1u : 0u) : 0u;
        } else {
            max_step2_total = 0u;
        }
        first_prefer_ton = max_step2_total > 0u && ((stage_hash >> 16) & 0xffu) < first_ton_pref[style];
    } else if (reprise_stage == 2u) {
        const size_t base_cap = has_base_max_override ? base_max_override : raw_max_step2_total;
        const size_t rem = base_cap > inherited_used ? (base_cap - inherited_used) : 0u;
        max_step2_total = raw_max_step2_total < rem ? raw_max_step2_total : rem;
        if (inherited_used > 0u && max_step2_total > 1u) max_step2_total = 1u;
    } else if (reprise_stage == 3u) {
        max_step2_total = 0u;
    }

    /* ---- STEP 2A · AXIS 2 (LOCAL SCOPE) · MODULE M2: MODAL BORROWING ---- */
    uint8_t *split_borrow = stage.split_borrow;
    const bool has_parallel_borrow = shifted || has_authored_parallel_borrow_specs_c(base, n, opts->key_root_pc, is_minor);
    const size_t raw_borrow_budget =
        ((l2_mask & HARMONY_L2_BORROW) == 0u || has_parallel_borrow) ? 0u
        : cz.tier == PURITY_PURE_CLEAN      ? (style != 0 && total_bars >= 12 ? 2u : 1u)
        : (cz.tier == PURITY_SEMI_CLEAN && cz.authored_borrow == 0u) ? 1u
                                            : 0u;
    const size_t borrow_budget = first_prefer_ton ? 0u
        : (raw_borrow_budget < max_step2_total ? raw_borrow_budget : max_step2_total);
    if (borrow_budget > 0u) {
        const uint32_t sec_seed = opts->seed ^ ((uint32_t)(base->items[0].cycle_index + 1) * 0x9e3779b9u);
        M2LocalCandC picks[8];
        size_t pick_n = m2_plan_local_borrows_c(
            base, n, &cz, beat_ends_h, protect_target,
            style, is_minor, sec_seed, opts->key_root_pc,
            borrow_budget, seam_mode, seam_last_bar_h,
            has_seam_target, seam_root, picks, 8u);

        for (size_t k = 0; k < pick_n; ++k) {
            uint8_t ci = picks[k].idx;
            uint8_t kind = picks[k].kind;
            bool use_alt = picks[k].use_alt;
            uint16_t dur_h = l2_duration_h(beat_ends_h, ci);
            L2SlotPlan *p = &plans[ci];
            stage.m2_kind[ci] = kind;

            if (kind == BK_BACKDOOR_2BAR) {
                const M2BorrowSpanC pair = m2_borrow_pair(kind, style);
                L2SlotPlan *pp = &plans[ci - 1u];
                bool is_j = style == 1;
                *pp = (L2SlotPlan){ .count = 1, .resolve_tgt = pair.tail_root, .q0 = (ChordQualityId)pair.head_quality, .r0 = pair.head_root, .b0 = pair.head_root,
                    .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 2, .step0 = 2, .sc0 = L2_SCALE_DORIAN, .roman_kind0 = 4, .ton0 = ttag_color(LCOLOR_BACKDOOR) };
                *p = (L2SlotPlan){ .count = 1, .resolve_tgt = 0,
                    .q0 = (ChordQualityId)pair.tail_quality, .r0 = pair.tail_root, .b0 = pair.tail_root,
                    .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 4, .step0 = 2, .sc0 = L2_SCALE_LYDIAN_DOM, .roman_kind0 = is_j ? 7 : 6, .ton0 = ttag_color(LCOLOR_BACKDOOR) };
            } else if (kind == BK_MINOR_II_V_2BAR) {
                const M2BorrowSpanC pair = m2_borrow_pair(kind, style);
                L2SlotPlan *pp = &plans[ci - 1u];
                bool is_j = style == 1;
                *pp = (L2SlotPlan){ .count = 1, .resolve_tgt = pair.tail_root, .q0 = (ChordQualityId)pair.head_quality, .r0 = pair.head_root, .b0 = pair.head_root,
                    .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 2, .step0 = 2, .sc0 = L2_SCALE_LOCRIAN_NAT2, .roman_kind0 = 11, .ton0 = ttag_color(LCOLOR_BORROWED) };
                *p = (L2SlotPlan){ .count = 1, .resolve_tgt = 0,
                    .q0 = (ChordQualityId)pair.tail_quality, .r0 = pair.tail_root, .b0 = pair.tail_root,
                    .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 4, .step0 = 2,
                    .sc0 = is_j ? L2_SCALE_ALTERED : L2_SCALE_PHRYGIAN_DOM, .roman_kind0 = is_j ? 16 : 17, .ton0 = ttag_color(LCOLOR_BORROWED) };
            } else if (kind == BK_EPIC_2BAR) {
                const M2BorrowSpanC pair = m2_borrow_pair(kind, style);
                L2SlotPlan *pp = &plans[ci - 1u];
                *pp = (L2SlotPlan){ .count = 1, .resolve_tgt = pair.tail_root, .q0 = (ChordQualityId)pair.head_quality, .r0 = pair.head_root, .b0 = pair.head_root,
                    .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 3, .step0 = 2, .sc0 = L2_SCALE_LYDIAN, .roman_kind0 = 8, .ton0 = ttag_color(LCOLOR_AEOLIAN) };
                *p = (L2SlotPlan){ .count = 1, .resolve_tgt = 0, .q0 = (ChordQualityId)pair.tail_quality, .r0 = pair.tail_root, .b0 = pair.tail_root,
                    .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 4, .step0 = 2, .sc0 = L2_SCALE_MIXOLYDIAN, .roman_kind0 = 9, .ton0 = ttag_color(LCOLOR_AEOLIAN) };
            } else if (kind == BK_IV_TO_IV_FULL) {
                if (style == 2) {
                    *p = (L2SlotPlan){ .count = 2, .resolve_tgt = 0, .split_half0 = (uint8_t)(dur_h - 4),
                        .q0 = QUAL_M9, .r0 = 5, .b0 = 5, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 2, .step0 = 2, .sc0 = L2_SCALE_DORIAN, .roman_kind0 = 4, .ton0 = ttag_color(LCOLOR_BACKDOOR),
                        .q1 = QUAL_FULL_DOM13, .r1 = 10, .b1 = 10, .cat1 = CAT_MODAL_INTERCHANGE, .lift1 = 4, .step1 = 2, .sc1 = L2_SCALE_LYDIAN_DOM, .roman_kind1 = 6, .ton1 = ttag_color(LCOLOR_BACKDOOR) };
                } else {
                    bool u69 = style == 4 || (style == 0 && use_alt);
                    *p = (L2SlotPlan){ .count = 1, .resolve_tgt = 0,
                        .q0 = u69 ? QUAL_M6_9 : QUAL_M9, .r0 = 5, .b0 = 5, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 2, .step0 = 2,
                        .sc0 = u69 ? L2_SCALE_MELODIC_MIN : L2_SCALE_DORIAN, .roman_kind0 = u69 ? 5 : 4, .ton0 = ttag_color(LCOLOR_BORROWED) };
                }
            } else if (kind == BK_IV_IV_SPLIT) {
                bool u69 = style == 4 || style == 1;
                *p = (L2SlotPlan){ .count = 2, .keep_orig0 = 1, .resolve_tgt = 0, .split_half0 = (uint8_t)(dur_h - 4),
                    .q1 = u69 ? QUAL_M6_9 : QUAL_M9, .r1 = 5, .b1 = 5, .cat1 = CAT_MODAL_INTERCHANGE, .lift1 = 2, .step1 = 2,
                    .sc1 = u69 ? L2_SCALE_MELODIC_MIN : L2_SCALE_DORIAN, .roman_kind1 = u69 ? 5 : 4, .ton1 = ttag_color(LCOLOR_BORROWED) };
            } else if (kind == BK_MIXOLYDIAN_BVII) {
                *p = (L2SlotPlan){ .count = 1, .resolve_tgt = 0,
                    .q0 = QUAL_ADD9, .r0 = 10, .b0 = 10, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 3, .step0 = 2,
                    .sc0 = L2_SCALE_LYDIAN, .roman_kind0 = 9, .ton0 = ttag_color(LCOLOR_BORROWED) };
            } else if (kind == BK_SINGLE_II_HDIM) {
                *p = (L2SlotPlan){ .count = 1, .resolve_tgt = 7,
                    .q0 = QUAL_M7B5, .r0 = 2, .b0 = 2, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 2, .step0 = 2,
                    .sc0 = L2_SCALE_LOCRIAN_NAT2, .roman_kind0 = 11, .ton0 = ttag_color(LCOLOR_BORROWED) };
            } else if (kind == BK_CLEAN_BVI) {
                *p = (L2SlotPlan){ .count = 1, .resolve_tgt = -1,
                    .q0 = QUAL_MAJ9, .r0 = 8, .b0 = 8, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 3, .step0 = 2,
                    .sc0 = L2_SCALE_LYDIAN, .roman_kind0 = 8, .ton0 = ttag_color(LCOLOR_BORROWED) };
            } else if (kind == BK_CHROMATIC_BIII) {
                *p = (L2SlotPlan){ .count = 1, .resolve_tgt = 5,
                    .q0 = QUAL_MAJ9, .r0 = 3, .b0 = 3, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 3, .step0 = 2,
                    .sc0 = L2_SCALE_LYDIAN, .roman_kind0 = 25u, .ton0 = ttag_color(LCOLOR_BORROWED) };
            } else if (kind == BK_DORIAN_IV || kind == BK_PARALLEL_IV_MAJ) {
                if (kind == BK_PARALLEL_IV_MAJ) {
                    *p = (L2SlotPlan){ .count = 1, .resolve_tgt = -1,
                        .q0 = QUAL_MAJ9, .r0 = 5, .b0 = 5, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 3, .step0 = 2,
                        .sc0 = L2_SCALE_LYDIAN, .roman_kind0 = 23u, .ton0 = ttag_color(LCOLOR_BORROWED) };
                } else {
                    bool u13 = style == 1 || style == 2;
                    *p = (L2SlotPlan){ .count = 1, .resolve_tgt = -1,
                        .q0 = u13 ? QUAL_FULL_DOM13 : QUAL_DOM9, .r0 = 5, .b0 = 5, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 3, .step0 = 2,
                        .sc0 = L2_SCALE_MIXOLYDIAN, .roman_kind0 = u13 ? 12 : 13, .ton0 = ttag_color(LCOLOR_BORROWED) };
                }
            } else if (kind == BK_NEAPOLITAN_BII) {
                *p = (L2SlotPlan){ .count = 1, .resolve_tgt = 7,
                    .q0 = QUAL_MAJ7_SH11, .r0 = 1, .b0 = 1, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 3, .step0 = 2,
                    .sc0 = L2_SCALE_LYDIAN, .roman_kind0 = 18, .ton0 = ttag_color(LCOLOR_BORROWED) };
            } else if (kind == BK_DORIAN_TONIC_I69) {
                *p = (L2SlotPlan){ .count = 1, .resolve_tgt = -1,
                    .q0 = QUAL_M6_9, .r0 = 0, .b0 = 0, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 0, .step0 = 2,
                    .sc0 = L2_SCALE_DORIAN, .roman_kind0 = 20, .ton0 = ttag_color(LCOLOR_BORROWED) };
            } else if (kind == BK_PICARDY_I_MAJ) {
                *p = (L2SlotPlan){ .count = 1, .resolve_tgt = -1,
                    .q0 = QUAL_MAJ9, .r0 = 0, .b0 = 0, .cat0 = CAT_MODAL_INTERCHANGE, .lift0 = 3, .step0 = 2,
                    .sc0 = L2_SCALE_IONIAN, .roman_kind0 = 26u, .ton0 = ttag_color(LCOLOR_BORROWED) };
            }
            split_borrow[ci] = dur_h == 8u &&
                (kind == BK_CLEAN_BVI || kind == BK_CHROMATIC_BIII ||
                 kind == BK_DORIAN_IV || kind == BK_DORIAN_TONIC_I69 || kind == BK_PARALLEL_IV_MAJ);
        }
    }
    if (!l2_commit_stage(&stage, &cz, out)) goto fail;
    n = base->count;

    /* ---- STEP 2B · MODULE M1: TONICIZATION (Natural-5th Full-Bar + True-Bass Guard + Stepwise ii-V) ---- */
    const size_t full_ton_budget =
        style == 1 ? (total_bars >= 12 ? 3u : total_bars >= 8 ? 2u : 1u)
        : (style == 2 || style == 4) ? (total_bars >= 12 ? 2u : 1u)
        : 1u;
    const size_t raw_ton_budget =
        (l2_mask & HARMONY_L2_TONICIZE) == 0u ? 0u
        : cz.tier == PURITY_PURE_CLEAN        ? full_ton_budget
        : (cz.tier == PURITY_SEMI_CLEAN && cz.authored_tonicize == 0u) ? 1u
                                              : 0u;
    bool has_mid_cut = false;
    if (shifted) {
        for (size_t i = 0; i + 1u < n; ++i) {
            if (base->items[i].modal_shift != base->items[i + 1u].modal_shift) { has_mid_cut = true; break; }
        }
    }
    static const uint16_t overlay_limit[] = { ${OVERLAY_LIMIT.join(',')} };
    uint32_t salt = ((uint32_t)base->items[0].cycle_index + 1u) * 0x9e3779b9u;
    unsigned draw = ((opts->seed ^ salt) * 0x85ebca6bu) >> 24;
    bool rest = seam_mode >= 0 && (shifted || stage.used) && !has_mid_cut && draw >= overlay_limit[style];
    const size_t base_ton_budget = rest ? 0u : (shifted && raw_ton_budget > 1u ? 1u : raw_ton_budget);
    const size_t rem_ton = max_step2_total > stage.used ? (max_step2_total - stage.used) : 0u;
    const size_t ton_budget = reprise_stage > 0u
        ? (base_ton_budget < rem_ton ? base_ton_budget : rem_ton)
        : base_ton_budget;
    if (ton_budget > 0u) {
        const uint32_t sec_seed = opts->seed ^ ((uint32_t)(base->items[0].cycle_index + 1) * 0x9e3779b9u);
        M1PickC picks[8];
        size_t pick_n = m1_plan_tonicizations_c(
            base, n, &cz, touched, split_borrow, beat_ends_h, protect_target,
            style, is_minor, sec_seed, opts->key_root_pc,
            ton_budget, total_bars, seam_mode, seam_last_bar_h,
            opts->rhythmic_displacement, picks, 8u);

        for (size_t k = 0; k < pick_n; ++k) {
            M1PickC pick = picks[k];
            uint8_t ci = pick.idx;
            uint8_t t_idx = pick.target_idx;
            uint16_t dur_h = l2_duration_h(beat_ends_h, ci);
            int t_root = base->items[t_idx].rel_root;
            bool t_minor = l2_is_minor_quality(base->items[t_idx].quality_id);
            L2SlotPlan *p = &plans[ci];

            if (pick.action == TON_ACT_MINOR_CAD_WHOLE || pick.action == TON_ACT_MINOR_CAD_DELAYED) {
                const bool delayed = pick.action == TON_ACT_MINOR_CAD_DELAYED;
                static const uint8_t ESP_RODATA romans[5] = { 27u, 16u, 28u, 22u, 17u };
                p->count = delayed ? 2u : 1u;
                p->resolve_tgt = (int8_t)t_root;
                if (delayed) {
                    p->keep_orig0 = 1u; p->split_half0 = (uint8_t)(dur_h - 4u);
                    p->q1 = pick.dom_quality; p->r1 = pick.dom_root; p->b1 = pick.dom_bass;
                    p->cat1 = CAT_DIATONIC; p->lift1 = 4u; p->step1 = 2u; p->sc1 = pick.dom_scale;
                    p->roman_kind1 = romans[style]; p->ton1 = ttag_home_dom();
                } else {
                    p->q0 = pick.dom_quality; p->r0 = pick.dom_root; p->b0 = pick.dom_bass;
                    p->cat0 = CAT_DIATONIC; p->lift0 = 4u; p->step0 = 2u; p->sc0 = pick.dom_scale;
                    p->roman_kind0 = romans[style]; p->ton0 = ttag_home_dom();
                }
                continue;
            }

            bool use_sub = pick.action == TON_ACT_SUB_V_WHOLE || pick.action == TON_ACT_SUB_V_BACK_HALF;
            uint8_t dom_cat = pick.is_home_target
                ? (use_sub ? CAT_PASSING_CHROMATIC : CAT_DIATONIC)
                : CAT_SECONDARY_DOMINANT;
            uint8_t dom_rk = use_sub ? 1u : (pick.is_home_target ? 22u : 2u);
            TonalTagC dom_tag = pick.is_home_target
                ? (use_sub ? ttag_color(LCOLOR_TRITONE_HOME) : ttag_home_dom())
                : ttag_ton(t_root, t_minor, use_sub ? TPHASE_SUB_V : TPHASE_DOM_V,
                           pick.action == TON_ACT_II_V ? 3 : 2, 1);

            if (pick.action == TON_ACT_WHOLE_V || pick.action == TON_ACT_SUB_V_WHOLE) {
                *p = (L2SlotPlan){ .count = 1u, .resolve_tgt = (int8_t)t_root,
                    .q0 = pick.dom_quality, .r0 = pick.dom_root, .b0 = pick.dom_bass,
                    .cat0 = dom_cat, .lift0 = 5u, .step0 = 2u, .sc0 = pick.dom_scale,
                    .roman_kind0 = dom_rk, .ton0 = dom_tag };
            } else if (pick.action == TON_ACT_BACK_HALF_V || pick.action == TON_ACT_SUB_V_BACK_HALF) {
                p->count = 2u;
                p->keep_orig0 = 1u;
                p->resolve_tgt = (int8_t)t_root;
                p->split_half0 = pick.sync_anticipate ? 5u : (uint8_t)(dur_h - 4u);
                p->q1 = pick.dom_quality; p->r1 = pick.dom_root; p->b1 = pick.dom_bass;
                p->cat1 = dom_cat; p->lift1 = 6u; p->step1 = 2u; p->sc1 = pick.dom_scale;
                p->roman_kind1 = dom_rk; p->ton1 = dom_tag;
            } else if (pick.action == TON_ACT_II_V) {
                uint8_t ii_root = (uint8_t)((t_root + 2) % 12);
                *p = (L2SlotPlan){ .count = 2u, .resolve_tgt = (int8_t)t_root,
                    .split_half0 = (uint8_t)(dur_h / 2u),
                    .q0 = (uint8_t)(t_minor ? QUAL_M7B5 : QUAL_M7), .r0 = ii_root, .b0 = ii_root,
                    .cat0 = CAT_PASSING_CHROMATIC, .lift0 = 3u, .step0 = 2u,
                    .sc0 = t_minor ? L2_SCALE_LOCRIAN_NAT2 : L2_SCALE_DORIAN, .roman_kind0 = 3u,
                    .ton0 = ttag_ton(t_root, t_minor, TPHASE_PREP_II, 3, 2),
                    .q1 = pick.dom_quality, .r1 = pick.dom_root, .b1 = pick.dom_bass,
                    .cat1 = dom_cat, .lift1 = 6u, .step1 = 2u, .sc1 = pick.dom_scale,
                    .roman_kind1 = dom_rk, .ton1 = dom_tag };
            }
        }
    }
    if (!l2_commit_stage(&stage, &cz, out)) goto fail;
    n = base->count;

    /* ---- STEP 2C · MODULE M3: PASSING CHORDS (M3-A #dim7-> + M3-B Safe Walkdown) ---- */
    {
        const size_t raw_pass =
            ((l2_mask & HARMONY_L2_CONNECTOR) == 0u || seam_only || style == 0) ? 0u
            : cz.tier == PURITY_PURE_CLEAN ? 1u
            : (cz.tier == PURITY_SEMI_CLEAN && cz.authored_chromatic == 0u && (style == 1 || style == 2)) ? 1u
            : 0u;
        const size_t rem_pass = max_step2_total > stage.used ? (max_step2_total - stage.used) : 0u;
        const size_t pass_budget = raw_pass < rem_pass ? raw_pass : rem_pass;
        const size_t walk_budget = (max_step2_total == 0u || (reprise_stage > 0u && stage.used >= max_step2_total)) ? 0u
            : (raw_pass && total_bars >= 8 ? 1u : pass_budget);
        if (walk_budget > 0u) {
            size_t pass_used = 0u;
            const unsigned pass_pct = style == 2 ? 50u : style == 1 ? 45u : style == 4 ? 35u : 25u;
            if (pass_budget && rng_percent(rng) < pass_pct) {
                for (size_t i = 0; i + 1 < n && pass_used < pass_budget; ++i) {
                    if (seam_mode >= 0 && (beat_ends_h[i] > seam_last_bar_h || (seam_mode == SEAM_BUILDUP && beat_ends_h[i] >= seam_last_bar_h))) continue;
                    const ChordSpec *cur = &base->items[i];
                    uint16_t dur_h = l2_duration_h(beat_ends_h, i);
                    if (touched[i] || cz.zones[i] != CLEAN_ZONE_CLEAN || cz.zones[i + 1u] == CLEAN_ZONE_FROZEN ||
                        cur->category != CAT_DIATONIC || protect_target[i] || dur_h < 8u ||
                        cz_eff_bass(cur, opts->key_root_pc) != cur->rel_root) continue;
                    if (n > 3u && ((i > 0u && touched[i - 1u]) || touched[i + 1u])) continue;
                    if (style == 3 && l2_degree(cur) != 5 && l2_degree(cur) != 0 && !(is_minor && l2_degree(cur) == 8)) continue;
                    const ChordSpec *next = &base->items[i + 1u];
                    if ((next->rel_root - cur->rel_root + 12) % 12 != 2 ||
                        cz_eff_bass(next, opts->key_root_pc) != next->rel_root || quality_is_dim(next->quality_id)) continue;
                    uint8_t pr = (uint8_t)((cur->rel_root + 1) % 12);
                    plans[i] = (L2SlotPlan){ .count = 2, .keep_orig0 = 1, .resolve_tgt = -1, .split_half0 = (uint8_t)(dur_h - 4),
                        .q1 = QUAL_DIM7, .r1 = pr, .b1 = pr, .cat1 = CAT_PASSING_CHROMATIC, .lift1 = 3, .step1 = 2, .sc1 = L2_SCALE_WH_DIM, .roman_kind1 = 21u, .ton1 = ttag_color(LCOLOR_PASSING) };
                    ++pass_used;
                }
            }
            if (pass_used < walk_budget && style >= 2 && cz.tier == PURITY_PURE_CLEAN) {
                for (size_t i = 1u; i + 1u < n && pass_used < walk_budget; ++i) {
                    if (seam_mode >= 0 && (beat_ends_h[i] > seam_last_bar_h || (seam_mode == SEAM_BUILDUP && beat_ends_h[i] >= seam_last_bar_h))) continue;
                    const ChordSpec *cur = &base->items[i];
                    if (touched[i] || cz.zones[i] != CLEAN_ZONE_CLEAN ||
                        cur->category != CAT_DIATONIC || protect_target[i] || l2_duration_h(beat_ends_h, i) < 8u ||
                        cz_eff_bass(cur, opts->key_root_pc) != cur->rel_root) continue;
                    if (n > 3u && (touched[i - 1u] || touched[i + 1u])) continue;
                    bool cur_min = l2_is_minor_quality(cur->quality_id);
                    bool has_3rd = l2_has_iv(cur->quality_id, 3) || l2_has_iv(cur->quality_id, 4);
                    bool can_up_sus = !has_3rd && l2_has_iv(cur->quality_id, 2) &&
                        l2_has_iv(cur->quality_id, 7) && !l2_has_iv(cur->quality_id, 5);
                    if (!has_3rd && !can_up_sus) continue;
                    int inv_b = (cur->rel_root + (cur_min ? 3 : 4)) % 12;
                    int prev_b = cz_eff_bass(&base->items[i - 1u], opts->key_root_pc);
                    int next_b = cz_eff_bass(&base->items[i + 1u], opts->key_root_pc);
                    int dp = (prev_b - inv_b + 12) % 12;
                    int dn = (inv_b - next_b + 12) % 12;
                    if (!((dp == 1 || dp == 2) && (dn == 1 || dn == 2))) continue;
                    if (m3_line_low_midi(MASTER_GROOVE_CONTRACTS[opts->groove_form].bass_register,
                                         opts->key_root_pc + next_b, dp + dn) < 0) continue;
                    ChordQualityId nq = can_up_sus ? QUAL_ADD9_PAREN : cur->quality_id;
                    uint16_t nsc = can_up_sus ? 0u : cur->chord_scale_intervals;
                    plans[i] = (L2SlotPlan){ .count = 1, .resolve_tgt = -1,
                        .q0 = (uint8_t)nq, .r0 = (uint8_t)cur->rel_root, .b0 = (uint8_t)inv_b,
                        .cat0 = CAT_DIATONIC, .lift0 = 1, .step0 = 2, .sc0 = nsc, .roman_kind0 = 24u };
                    ++pass_used;
                }
            }
        }
    }

    if (!l2_commit_stage(&stage, &cz, out)) goto fail;
    if (out_step2_used) *out_step2_used = stage.used;
    if (out_base_max) *out_base_max = raw_max_step2_total;
    if (seam_mode < 0 && (l2_mask & HARMONY_L2_CONNECTOR) && !cz.has_native_turnaround) {
#ifndef HARMONY_FIXED_STORAGE
        /* A loop may split one slot. Reserve after consuming the input view,
           which can alias the desktop output buffer. */
        if (!out->fixed_capacity &&
            (out->count == SIZE_MAX || !chord_array_reserve(out, out->count + 1u))) goto fail;
#endif
        if (!m3_apply_loop(out, first, opts, l2_mask)) goto fail;
    }
    return true;
fail:
    out->count = first;
    return false;
}

static inline bool apply_unified_layer2_harmony(const ChordArray *base, const GeneratorOptions *opts,
                                                Mulberry32 *rng, uint8_t l2_mask, ChordArray *out) {
    return apply_section_layer2_harmony(base, opts, rng, l2_mask, is_minor_template(opts->tpl),
                                        false, 0, -1, false, 0u, 0u, 0u, false, NULL, NULL, out);
}

static inline bool mutate_progression(const ChordArray *base, const GeneratorOptions *opts, Mulberry32 *rng,
                                      ChordArray *out) {
    const uint8_t mask = resolve_effective_l2_mask(opts);
    return apply_unified_layer2_harmony(base, opts, rng, mask, out);
}

${sectionTables(id => CHORD_QUALITY_REGISTRY[id].cEnumName)}

typedef struct {
    uint8_t style, form, intro, outro, arc;
    bool is_minor;
    TemplateKind tpl_a, tpl_b, tpl_c, tpl_intro, tpl_outro;
} SongPaletteC;
typedef struct {
    uint8_t profile, seam, modal_shift;
    bool entry, modal_sustain;
    uint8_t borrow_scope;
    TemplateKind tpl;
    const SectionSpan *bars;
    const char *label;
} PlannedSection;

static inline uint8_t weighted_mode(const uint8_t *weights, uint8_t count, Mulberry32 *rng) {
    unsigned roll = rng_percent(rng);
    for (uint8_t i = 0; i < count; ++i) {
        if (roll < weights[i]) return i;
        roll -= weights[i];
    }
    return 0;
}

/* Explicit requests and style defaults share the TypeScript form resolver. */
static const uint8_t ESP_RODATA FORM_BY_STYLE[5][SONG_FORM_COUNT] = {
${STYLES.map(style => '    {' + (['single', 'auto', ...FORM_IDS] as const)
  .map(request => songFormEnum(resolveSongFormForStyle(style, request))).join(', ') + '}').join(',\n')}
};
static inline uint8_t resolve_song_form_c(uint8_t style, uint8_t requested) {
    return FORM_BY_STYLE[style][requested < SONG_FORM_COUNT ? requested : SONG_FORM_AUTO];
}

_Static_assert(SONG_FORM_COUNT <= 8, "Automatic head form mask exceeds uint8_t");
static const uint8_t ESP_RODATA AUTOMATIC_HEAD_FORMS[5][TEMPLATE_COUNT] = {
${automaticHeadForms()}
};

static inline unsigned source_roles_c(TemplateKind tpl, uint8_t style, bool minor, uint8_t form) {
    const unsigned meta = template_song_meta(tpl);
    if (!(meta & SONG_META_ELIGIBLE_POOL) || !template_has_style(tpl, style) ||
        is_minor_template(tpl) != minor) return 0u;
    const unsigned bars = TEMPLATE_ARRANGEMENT_PROFILE[tpl].bars;
    if (bars >= 16u) return 0u;
    const BodyFormC *body = &BODY_FORMS[form];
    unsigned roles = 0u;
    for (unsigned r = SONG_META_ROLE_A; r <= SONG_META_ROLE_C; ++r)
        if (body->source_masks[r] & (1u << bars)) roles |= meta & (SONG_META_CAN_A << r);
    return roles;
}

static inline unsigned automatic_roles_c(TemplateKind tpl, uint8_t style, bool minor, uint8_t form) {
    unsigned roles = source_roles_c(tpl, style, minor, form);
    if ((roles & SONG_META_CAN_A) && !(AUTOMATIC_HEAD_FORMS[style][tpl] & (1u << form))) roles &= ~SONG_META_CAN_A;
    return roles;
}

static inline int root_overlap_count_c(uint16_t fp_a, uint16_t fp_b) {
    int c = 0;
    for (int b = 0; b < 4; ++b) {
        if (((fp_a >> (b * 4)) & 0x0Fu) == ((fp_b >> (b * 4)) & 0x0Fu)) ++c;
    }
    return c;
}

static inline bool contrasting_pair_c(TemplateKind a, TemplateKind b) {
    return a != b && root_overlap_count_c(TEMPLATE_ARRANGEMENT_PROFILE[a].root_fp,
                                          TEMPLATE_ARRANGEMENT_PROFILE[b].root_fp) < 3;
}

static inline TemplateKind pick_scored_candidate_c(const TemplateKind *pool, const int *scores, int count,
                                                   double roll, int window, const uint8_t *minimum) {
    if (count <= 0) return TEMPLATE_COUNT;
    int max_sc = scores[0];
    for (int i = 1; i < count; ++i) {
        if (scores[i] > max_sc) max_sc = scores[i];
    }
    int base_off = max_sc - (window + 6);
    int total_w = 0;
    for (int i = 0; i < count; ++i) {
        int w = scores[i] - base_off;
        int low = minimum ? minimum[i] : 4;
        total_w += w > low ? w : low;
    }
    int target = (int)floor(roll * (double)total_w);
    for (int i = 0; i < count; ++i) {
        int w = scores[i] - base_off;
        int low = minimum ? minimum[i] : 4;
        if (w < low) w = low;
        if (target < w) return pool[i];
        target -= w;
    }
    return pool[0];
}

static inline SongPaletteC song_palette_options(const GeneratorOptions *o, uint8_t style, bool minor, uint8_t requested) {
    uint8_t form = resolve_song_form_c(style, requested);
    const BodyFormC *body = &BODY_FORMS[form];
    const bool has_b = body->source_masks[SONG_META_ROLE_B] != 0u;
    SongPaletteC p = {.style=style, .form=form, .is_minor=minor};
    Mulberry32 rng = {.state=o->seed ^ 0x41424350u};

    TemplateKind pool_a[TEMPLATE_COUNT], pool_b[TEMPLATE_COUNT], pool_c[TEMPLATE_COUNT];
    int cnt_a = 0, cnt_b = 0, cnt_c = 0;
    for (int i = 0; i < TEMPLATE_COUNT; ++i) {
        const unsigned roles = automatic_roles_c((TemplateKind)i, style, minor, form);
        if (roles & SONG_META_CAN_A) pool_a[cnt_a++] = (TemplateKind)i;
        if (roles & SONG_META_CAN_B) pool_b[cnt_b++] = (TemplateKind)i;
        if (roles & SONG_META_CAN_C) pool_c[cnt_c++] = (TemplateKind)i;
    }

    int scores[TEMPLATE_COUNT];
    TemplateKind candidates[TEMPLATE_COUNT]; /* Reused for each role. Preserve the source pools for explicit requests. */

    /* 1. Select A (Verse / Head — Clean Tonic Anchor) */
    double roll_a = rng_next(&rng);
    for (int i = 0; i < cnt_a; ++i) {
        const TemplateArrangementProfileC *pr = &TEMPLATE_ARRANGEMENT_PROFILE[pool_a[i]];
        int sc = 50;
        if (pr->axis_tier == 0u) sc += 16;
        else if (pr->axis_tier == 1u) sc += style == 1u ? 16 : 10;
        else sc += (style == 1u && minor) ? 8 : -4;
        if (pr->start_root == 0u) sc += 16;
        else if ((pr->start_root == 2u || pr->start_root == 5u) && (style == 0u || style == 2u)) sc += 10;
        if (!pr->cadence_closed) sc += 6;
        if (pr->bars == 8u && style != 0u) sc += 6;
        scores[i] = sc;
    }
    TemplateKind auto_a = pick_scored_candidate_c(pool_a, scores, cnt_a, roll_a, 28, NULL);
    if (auto_a == TEMPLATE_COUNT) return (SongPaletteC){.tpl_a = TEMPLATE_COUNT};
    const TemplateArrangementProfileC *prof_a = &TEMPLATE_ARRANGEMENT_PROFILE[auto_a];

    /* 2. Select B conditioned on autoA (Chorus / Peak — Contrasting Gravity & Zero Lookalike) */
    TemplateKind auto_b = auto_a;
    if (has_b) {
        double roll_b = rng_next(&rng);
        TemplateKind *eff_b = candidates;
        int eff_b_n = 0;
        for (int i = 0; i < cnt_b; ++i) {
            if (contrasting_pair_c(auto_a, pool_b[i])) eff_b[eff_b_n++] = pool_b[i];
        }
        if (eff_b_n == 0) {
            for (int i = 0; i < cnt_b; ++i)
                if (pool_b[i] != auto_a) eff_b[eff_b_n++] = pool_b[i];
        }
        if (eff_b_n == 0) {
            eff_b = pool_b;
            eff_b_n = cnt_b;
        }
        for (int i = 0; i < eff_b_n; ++i) {
            const TemplateArrangementProfileC *pr = &TEMPLATE_ARRANGEMENT_PROFILE[eff_b[i]];
            int sc = 50;
            if (prof_a->start_root == 0u) {
                if (pr->start_root == 5u) sc += 16;
                else if (pr->start_root == 8u || pr->start_root == 9u) sc += 14;
                else if (pr->start_root == 2u || pr->start_root == 3u) sc += 10;
            } else {
                if (pr->start_root == 0u) sc += 14;
                else if (pr->start_root != prof_a->start_root) sc += 12;
                else sc -= 4;
            }
            int ov = root_overlap_count_c(prof_a->root_fp, pr->root_fp);
            if (ov >= 3) sc -= 50;
            else if (ov == 2) sc -= 14;
            else if (ov == 0) sc += 10;
            if (prof_a->axis_tier == 2u && pr->axis_tier == 0u) sc -= 8;
            if (pr->cadence_closed) sc += 6;
            if (pr->bars == 8u) sc += 6;
            scores[i] = sc;
        }
        auto_b = pick_scored_candidate_c(eff_b, scores, eff_b_n, roll_b, 28, NULL);
        if (auto_b == TEMPLATE_COUNT) return (SongPaletteC){.tpl_a = TEMPLATE_COUNT};
    }
    const TemplateArrangementProfileC *prof_b = &TEMPLATE_ARRANGEMENT_PROFILE[auto_b];

    /* 3. Select C conditioned on autoA & autoB (Bridge / Drop — Away From Tonic + Open + domain borrowing) */
    double roll_c = rng_next(&rng);
    TemplateKind *eff_c = candidates;
    int eff_c_n = 0;
    for (int i = 0; i < cnt_c; ++i) {
        if (pool_c[i] != auto_a && pool_c[i] != auto_b) eff_c[eff_c_n++] = pool_c[i];
    }
    if (eff_c_n == 0) {
        for (int i = 0; i < cnt_c; ++i) {
            if (pool_c[i] != auto_a) eff_c[eff_c_n++] = pool_c[i];
        }
    }
    if (eff_c_n == 0) {
        for (int i = 0; i < cnt_c; ++i) eff_c[eff_c_n++] = pool_c[i];
    }
    for (int i = 0; i < eff_c_n; ++i) {
        const TemplateArrangementProfileC *pr = &TEMPLATE_ARRANGEMENT_PROFILE[eff_c[i]];
        int sc = 50;
        if (pr->start_root != 0u) sc += 22;
        if (pr->start_root != prof_b->start_root) sc += 14;
        if (pr->start_root != prof_a->start_root) sc += 6;
        if (!pr->cadence_closed && pr->end_root == 7u) sc += 16;
        else if (!pr->cadence_closed) sc += 10;
        else sc -= 8;
        if (style != 0u && pr->axis_tier <= 1u) sc += 14;
        else if (style == 0u && pr->axis_tier == 0u) sc += 10;
        int ov_a = root_overlap_count_c(prof_a->root_fp, pr->root_fp);
        int ov_b = root_overlap_count_c(prof_b->root_fp, pr->root_fp);
        int max_ov = ov_a > ov_b ? ov_a : ov_b;
        if (max_ov >= 3) sc -= 45;
        else if (max_ov == 2) sc -= 12;
        scores[i] = sc;
    }
    TemplateKind auto_c = pick_scored_candidate_c(eff_c, scores, eff_c_n, roll_c, 28, NULL);
    if (auto_c == TEMPLATE_COUNT) return (SongPaletteC){.tpl_a = TEMPLATE_COUNT};

    p.tpl_a = auto_a;
    if (o->tpl_a > 0 && o->tpl_a <= TEMPLATE_COUNT) {
        TemplateKind req = (TemplateKind)(o->tpl_a - 1);
        if (source_roles_c(req, style, minor, form) & SONG_META_CAN_A) p.tpl_a = req;
    }
    if (!has_b) {
        p.tpl_b = p.tpl_a;
    } else {
        p.tpl_b = auto_b;
        if (o->tpl_b > 0 && o->tpl_b <= TEMPLATE_COUNT) {
            TemplateKind req = (TemplateKind)(o->tpl_b - 1);
            for (int k = 0; k < cnt_b; ++k) if (pool_b[k] == req) { p.tpl_b = req; break; }
        }
    }
    p.tpl_c = auto_c;
    if (o->tpl_c > 0 && o->tpl_c <= TEMPLATE_COUNT) {
        TemplateKind req = (TemplateKind)(o->tpl_c - 1);
        for (int k = 0; k < cnt_c; ++k) if (pool_c[k] == req) { p.tpl_c = req; break; }
    }

    p.intro = weighted_mode(INTRO_WEIGHTS[style], sizeof INTRO_WEIGHTS[style], &rng);
    p.outro = weighted_mode(OUTRO_WEIGHTS[style], sizeof OUTRO_WEIGHTS[style], &rng);
    p.arc = rng_next(&rng) < 0.5 ? 0 : 1;
    if (o->intro_mode && o->intro_mode <= 6) p.intro = o->intro_mode-1;
    if (o->outro_mode && o->outro_mode <= 7) p.outro = o->outro_mode-1;
    if (o->dynamic_arc && o->dynamic_arc <= 2) p.arc = o->dynamic_arc-1;
    bool tease_b = rng_next(&rng) < 0.5;
    p.tpl_intro = p.intro == SP_IN_HALF_STRIP-SP_IN_NONE && style == 3 && tease_b ? p.tpl_b : p.tpl_a;
    bool last_is_b = SECTION_NAMES[body->ids[body->count-1]][0] == 'B';
    if (p.outro == SP_OUT_TAG_3X-SP_OUT_BUTTON) {
        p.tpl_outro = last_is_b ? p.tpl_b : p.tpl_a;
    } else if (p.outro == SP_OUT_HALF_STRIP-SP_OUT_BUTTON) {
        if (last_is_b && (template_song_meta(p.tpl_b) & SONG_META_CADENCE_CLOSED)) p.tpl_outro = p.tpl_b;
        else if (!(template_song_meta(p.tpl_a) & SONG_META_CADENCE_CLOSED) && has_b) p.tpl_outro = p.tpl_b;
        else p.tpl_outro = p.tpl_a;
    } else {
        p.tpl_outro = p.tpl_a;
    }
    return p;
}

static inline const SectionSpan *section_span(uint8_t profile, const SongPaletteC *p, bool minor) {
    return &SECTION_SPANS[SECTION_INDEX[profile][10*p->arc + 5*minor + p->style]];
}

static inline int plan_sections(const SongPaletteC *p, PlannedSection sections[MAX_SONG_SECTIONS]) {
    if (p->tpl_a == TEMPLATE_COUNT) return 0;
    uint8_t ids[MAX_SONG_SECTIONS];
    const BodyFormC *body = &BODY_FORMS[p->form];
    int count = 0;
    if (p->intro) ids[count++] = SP_IN_NONE+p->intro;
    for (int i=0; i<body->count; ++i) ids[count++] = body->ids[i];
    if (SP_OUT_BUTTON+p->outro != SP_OUT_NONE) ids[count++] = SP_OUT_BUTTON+p->outro;
    for (int i=0; i<count; ++i) {
        uint8_t profile = ids[i];
        bool intro = profile >= SP_IN_NONE && profile < SP_OUT_BUTTON, outro = profile >= SP_OUT_BUTTON;
        const char *label = SECTION_NAMES[profile];
        TemplateKind tpl = intro ? p->tpl_intro : outro ? p->tpl_outro : label[0] == 'B' ? p->tpl_b : label[0] == 'C' ? p->tpl_c : p->tpl_a;
        if (intro) label = tpl == p->tpl_a ? "A(引)" : "B(引)";
        if (outro) label = tpl == p->tpl_a ? "A(尾)" : "B(尾)";
        bool minor = profile == SP_IN_DOM_HOLD ? l2_is_minor_quality(TEMPLATE_BANK[p->tpl_a].rows[0].quality) : p->is_minor;
        sections[i] = (PlannedSection){profile,0,0,false,false,BORROW_SCOPE_NONE,tpl,section_span(profile,p,minor),label};
    }
    for (int i=0; i+1<count; ++i) {
        PlannedSection *s = sections+i, *next = s+1;
        const SectionBar *next_bar = &SECTION_BARS[next->bars->ids[0]];
        bool same_theme_cont = (s->profile == SP_A1 && next->profile == SP_A2);
        bool rising = next->profile < SP_IN_NONE && !next->bars->intimate && !same_theme_cont &&
            (s->profile >= SP_IN_NONE || next_bar->energy >= SECTION_BARS[s->bars->ids[0]].energy+0.08);
        s->seam = rising && s->profile != SP_IN_DOM_HOLD && s->profile != SP_IN_LAST_4 && s->profile != SP_IN_VAMP_PEDAL ? SEAM_BUILDUP : SEAM_GENTLE;
        next->entry = rising;
    }
    return count;
}

static inline const WrittenChord *source_at(TemplateKind tpl, int source, double offset, double *remaining) {
    const WrittenChord *rows = TEMPLATE_BANK[tpl].rows;
    size_t count = TEMPLATE_BANK[tpl].count;
    double total = 0;
    for (size_t i=0; i<count; ++i) total += rows[i].half_beats*0.5;
    double beat = fmod(source*4 + total,total) + offset;
    for (size_t i=0; i<count; ++i) {
        double duration = rows[i].half_beats*0.5;
        if (beat < duration) { *remaining = duration-beat; return rows+i; }
        beat -= duration;
    }
    return NULL;
}

static inline void section_target_ex(const PlannedSection *s, int key_root_pc, int *root, int *bass,
                                     ChordQualityId *quality, ChordCategory *cat) {
    const SectionBar *b = &SECTION_BARS[s->bars->ids[0]];
    if (b->first) {
        const LocalChord *c = &SECTION_CHORDS[b->first];
        *root = c->root;
        *bass = b->pedal ? 0 : c->bass;
        *quality = c->quality;
        if (cat) *cat = CAT_DIATONIC;
    } else {
        double remaining;
        const WrittenChord *c = source_at(s->tpl,b->source,0,&remaining);
        *root = c->root;
        *bass = b->pedal ? 0 : (c->fixed_bass_pc >= 0 ? (c->fixed_bass_pc - key_root_pc + 12) % 12 : c->bass);
        *quality = c->quality;
        if (cat) *cat = (ChordCategory)c->category;
    }
}

static inline unsigned rotate_mask12(unsigned mask, int shift) {
    int s = pc12(shift);
    return ((mask << s) | (mask >> (12 - s))) & 0xfffu;
}

static inline M2ChordSummaryC m2_section_bar_chord_c(const PlannedSection *s, int bar_idx,
                                                     bool want_last, int key_root_pc,
                                                     const SongPaletteC *p) {
    const SectionBar *b = &SECTION_BARS[s->bars->ids[bar_idx]];
    int trans = s->profile == SP_IN_DOM_HOLD ? TEMPLATE_BANK[p->tpl_a].rows[0].root : 0;
    if (b->first) {
        int id = (want_last && b->second) ? b->second : b->first;
        const LocalChord *c = &SECTION_CHORDS[id];
        return (M2ChordSummaryC){
            (uint8_t)pc12(c->root + trans),
            (uint8_t)(b->pedal ? 0 : pc12(c->bass + trans)),
            (uint8_t)c->quality,
            CAT_DIATONIC,
            (uint8_t)(b->second ? 4u : 8u)
        };
    }
    double rem = 0.0;
    const WrittenChord *c = source_at(s->tpl, b->source, 0.0, &rem);
    double dur = rem < 4.0 ? rem : 4.0;
    if (want_last) {
        double t = dur;
        while (t < 4.0 - 1e-6) {
            c = source_at(s->tpl, b->source, t, &rem);
            double step = rem < (4.0 - t) ? rem : (4.0 - t);
            dur = step;
            t += step;
        }
    }
    int bass = b->pedal ? 0 : (c->fixed_bass_pc >= 0 ? pc12(c->fixed_bass_pc - key_root_pc) : c->bass);
    return (M2ChordSummaryC){ c->root, (uint8_t)bass, c->quality, c->category, (uint8_t)lround(dur * 2.0) };
}

${seamPlannerSource}

static inline ChordSpec m3_project_shift(M2ChordSummaryC c, int shift) {
    ChordSpec ch = make_chord_q(0, c.dur_half * 0.5f, pc12(c.rel_root + shift), pc12(c.rel_bass + shift),
        (ChordQualityId)c.quality_id, "", (ChordCategory)c.category, "");
    ch.modal_shift = shift;
    if (shift) ch.l2_module = 2;
    return ch;
}

static inline void plan_song_modal_interchange_c(PlannedSection sections[MAX_SONG_SECTIONS], int count,
                                                 const SongPaletteC *p, uint32_t seed, uint8_t mask,
                                                 int key_root_pc, bool sec_keep_bar1[MAX_SONG_SECTIONS],
                                                 M3BridgePivot *pivot) {
    if ((mask & HARMONY_L2_BORROW) == 0u || p->style == 0u) return;
    int c_idx = -1;
    for (int i = 1; i < count - 1; ++i) {
        if (sections[i].profile == SP_C &&
            TEMPLATE_ARRANGEMENT_PROFILE[sections[i].tpl].axis_tier < 2u) {
            c_idx = i;
            break;
        }
    }
    if (c_idx < 0) return;

    PlannedSection *prev_s = &sections[c_idx - 1];
    PlannedSection *bridge = &sections[c_idx];
    PlannedSection *next_s = &sections[c_idx + 1];
    if (prev_s->bars->count <= 0 || bridge->bars->count <= 0 || next_s->bars->count <= 0) return;

    M2ChordSummaryC prev_tail = m2_section_bar_chord_c(prev_s, prev_s->bars->count - 1, true, key_root_pc, p);
    M2ChordSummaryC bridge_head = m2_section_bar_chord_c(bridge, 0, false, key_root_pc, p);
    M2ChordSummaryC bridge_tail = m2_section_bar_chord_c(bridge, bridge->bars->count - 1, true, key_root_pc, p);
    M2ChordSummaryC next_head = m2_section_bar_chord_c(next_s, 0, false, key_root_pc, p);

    /* Inspect first half (bars 0..min(3,bars-1)) for bridge_second & stepwise slash bass */
    int half_bars = bridge->bars->count < 4 ? bridge->bars->count : 4;
    int slash_count = 0;
    int slot_seen = 0;
    M2ChordSummaryC bridge_second = {0};
    bool has_second = false;
    for (int b = 0; b < half_bars; ++b) {
        const SectionBar *sb = &SECTION_BARS[bridge->bars->ids[b]];
        if (sb->first) {
            int ids[2] = { sb->first, sb->second };
            int cnt = sb->second ? 2 : 1;
            for (int k = 0; k < cnt; ++k) {
                const LocalChord *lc = &SECTION_CHORDS[ids[k]];
                uint8_t rb = sb->pedal ? 0u : lc->bass;
                if (rb != lc->root) ++slash_count;
                if (slot_seen == 1) {
                    bridge_second = (M2ChordSummaryC){ lc->root, rb, (uint8_t)lc->quality, CAT_DIATONIC, (uint8_t)(cnt == 2 ? 4u : 8u) };
                    has_second = true;
                }
                ++slot_seen;
            }
        } else {
            double t = 0.0;
            while (t < 4.0 - 1e-6) {
                double rem = 0.0;
                const WrittenChord *wc = source_at(bridge->tpl, sb->source, t, &rem);
                double step = rem < (4.0 - t) ? rem : (4.0 - t);
                int rb = sb->pedal ? 0 : (wc->fixed_bass_pc >= 0 ? pc12(wc->fixed_bass_pc - key_root_pc) : wc->bass);
                if (rb != wc->root) ++slash_count;
                if (slot_seen == 1) {
                    bridge_second = (M2ChordSummaryC){ wc->root, (uint8_t)rb, wc->quality, wc->category, (uint8_t)lround(step * 2.0) };
                    has_second = true;
                }
                ++slot_seen;
                t += step;
            }
        }
    }

    bool has_stepwise_bass =
        bridge_head.rel_bass != bridge_head.rel_root ||
        (has_second && bridge_second.rel_bass != bridge_second.rel_root) ||
        slash_count >= 2;

    M2ChordSummaryC bar4 = {0}, bar5 = {0};
    bool has_mid = bridge->bars->count == 8;
    if (has_mid) {
        bar4 = m2_section_bar_chord_c(bridge, 3, true, key_root_pc, p);
        bar5 = m2_section_bar_chord_c(bridge, 4, false, key_root_pc, p);
    }

    /* Only one shift can put the written tail a tritone from the arrival.
       Keep its M3 decision together with the shift if it wins. */
    M2PivotC exit = {0};
    int shift = pc12(next_head.rel_bass + 6 - bridge_tail.rel_bass);
    if (shift && bridge->bars->count > 1 && bridge->seam != SEAM_NONE && (mask & HARMONY_L2_CONNECTOR) &&
        bridge_tail.dur_half == 8 && (quality_has_dom7(bridge_tail.quality_id) || quality_has_dom7_sus(bridge_tail.quality_id))) {
        M2ChordSummaryC previous = m2_section_bar_chord_c(bridge, bridge->bars->count - 2, true, key_root_pc, p);
        ChordSpec prev = m3_project_shift(previous, shift), tail = m3_project_shift(bridge_tail, shift);
        ChordSpec head = m3_project_shift(next_head, 0);
        M3Context ctx = {
            .prev = &prev, .tail = &tail, .head = &head, .key = key_root_pc, .seed = seed,
            .style = p->style, .minor = p->is_minor, .mask = mask, .buildup = bridge->seam == SEAM_BUILDUP,
            .chorus = next_s->profile < SP_IN_NONE && next_s->label[0] == 'B',
            .bridge = next_s->profile == SP_C, .outro = next_s->profile >= SP_OUT_BUTTON
        };
        pivot->choice = m3_choose(&ctx);
        if (pivot->choice.kind) {
            const M3Slot *last = &pivot->choice.last;
            exit = (M2PivotC){ (uint8_t)shift, last->root, last->bass, last->quality };
        }
    }

    M2DomainDecisionC dec = m2_choose_domain_shift_c(
        (int)p->style, p->is_minor, seed, bridge->bars->count,
        TEMPLATE_ARRANGEMENT_PROFILE[bridge->tpl].axis_tier,
        has_stepwise_bass,
        &prev_tail, &bridge_head, has_second ? &bridge_second : NULL,
        has_mid ? &bar4 : NULL, has_mid ? &bar5 : NULL,
        &bridge_tail, &next_head, exit);

    if (dec.shift == 0u) return;
    if (exit.shift == dec.shift) pivot->section = c_idx;

    bridge->borrow_scope = dec.phrase_cut ? BORROW_SCOPE_PHRASE : BORROW_SCOPE_SECTION;
    bridge->modal_shift = dec.shift;
    bridge->modal_sustain = false;
    if (sec_keep_bar1) sec_keep_bar1[c_idx] = dec.keep_bar1;
}

static inline const WrittenChord *tag_phrase(TemplateKind tpl) {
    const WrittenChord *rows = TEMPLATE_BANK[tpl].rows;
    int count = (int)TEMPLATE_BANK[tpl].count;
    double from_end = rows[count-1].half_beats * 0.5;
    for (int i=count-2; i>=0 && from_end<16; --i) {
        if (rows[i].root == 2 && l2_is_minor_quality(rows[i].quality) && rows[i+1].root == 7 &&
            quality_has_dom7(rows[i+1].quality)) return rows+i;
        from_end += rows[i].half_beats*0.5;
    }
    return NULL;
}

static inline bool push_section_bar(ChordArray *out, const PlannedSection *s, int cycle, SectionBar bar,
                                    int transpose, const WrittenChord *tag) {
    for (double t=0; t<4;) {
        int half = t >= 2;
        int id = bar.second && half ? bar.second : bar.first;
        double duration = bar.second && !half ? 2-t : 4-t;
        ChordSpec c;
        if (id && !tag) {
            const LocalChord *h = &SECTION_CHORDS[id];
            c = make_chord_q(cycle,duration,(h->root+transpose)%12,(h->bass+transpose)%12,h->quality,h->roman,
                             CAT_DIATONIC,"");
            c.chord_scale_intervals = h->scale;
        } else {
            double remaining = duration;
            const WrittenChord *w = tag ? tag+half : source_at(s->tpl,bar.source,t,&remaining);
            if (!w) return false;
            duration = fmin(duration,remaining);
            c = make_chord_q(cycle,duration,w->root,w->bass,w->quality,w->roman,w->category,w->note);
            c.chord_scale_intervals = w->chord_scale_intervals;
            c.written_mode = w->written_mode;
            c.written_function = w->function;
            c.written_resolution = w->resolution;
            c.authored_tag = w->authored_tag;
            c.fixed_bass_plus_one = w->fixed_bass_pc+1;
        }
        if (bar.pedal && !id) { c.rel_bass = 0; c.fixed_bass_plus_one = 0; }
        c.section_label = s->label;
        c.directive = bar.dir;
        c.section_energy = bar.energy;
        if (!chord_array_push(out,c)) return false;
        t += duration;
    }
    return true;
}

/* Header-only export. The WebAssembly module builds from these same sources. */
${compHeader.replace(/^(?=(?:const ga_comp_\w+_t \*|(?:size_t|void|int|uint16_t|ga_comp_voicing_arch_t) )ga_comp_)/gm, 'static inline ')}
${compSource.replace('#include "gemini_comp.h"', '')}
${compPlan.replace('#include "gemini_comp.h"', '')}

enum { PAD_START_PHRASE = 1, PAD_END_SECTION = 2, PAD_CUT_FILL = 4 };
static inline void plan_pad_slot(ChordSpec *ch, const GeneratorOptions *o, int profile,
    int local_bar, int length, uint8_t pad_row);

static inline bool assemble_song_progression(const GeneratorOptions *o, ChordArray *out, SongPaletteC *out_palette) {
    const SongPaletteC p = song_palette_options(o,o->groove_form/2,effective_song_minor(o),o->song_assembly);
    PlannedSection sections[MAX_SONG_SECTIONS];
    const int count = plan_sections(&p,sections);
    if (count <= 0) return false;
    int final_body = -1;
    for (int i = 0; i < count; ++i) if (sections[i].profile < SP_IN_NONE) final_body = i;
    const size_t first = out->count;
    const uint8_t mask = resolve_effective_l2_mask(o);
#ifndef HARMONY_FIXED_STORAGE
    /* Desktop callers can start empty. Provision once before building the
       score. Fixed buffers are checked against actual use, not the maximum. */
    if (!out->fixed_capacity && (mask & HARMONY_L2_CONNECTOR) &&
        (first > SIZE_MAX - HARMONY_PLAN_SLOT_CAP ||
         !chord_array_reserve(out, first + HARMONY_PLAN_SLOT_CAP))) return false;
#endif
    bool sec_keep_bar1[MAX_SONG_SECTIONS] = {0};
    M3BridgePivot pivot = { .section = -1 };
    plan_song_modal_interchange_c(sections, count, &p, o->seed, mask, o->key_root_pc, sec_keep_bar1, &pivot);
    uint8_t sec_entry_shift[MAX_SONG_SECTIONS] = {0};
    for (int i = 0; i < count; ++i) {
        PlannedSection *s = sections + i;
        sec_entry_shift[i] = (sec_keep_bar1[i] || s->borrow_scope == BORROW_SCOPE_PHRASE) ? 0u : s->modal_shift;
    }
    uint8_t role_total[3] = {0, 0, 0}; /* 0=A, 1=B, 2=C */
    uint8_t role_seen[3] = {0, 0, 0};
    bool a2_will_shift = false;
    for (int i = 0; i < count; ++i) {
        const PlannedSection *s = sections + i;
        if (s->profile < SP_IN_NONE) {
            int ri = s->profile == SP_C ? 2 : (s->label[0] == 'B' ? 1 : 0);
            ++role_total[ri];
            if (ri == 0 && s->modal_shift > 0u) a2_will_shift = true;
        }
    }
    size_t saved_start[2] = {0u, 0u}, saved_end[2] = {0u, 0u};
    size_t saved_used[2] = {0u, 0u}, saved_base_max[2] = {0u, 0u};
    bool has_saved[2] = {false, false};

    for (int i=0; i<count; ++i) {
        PlannedSection *s = sections+i;
        int root = 0;
        if (i+1 < count) {
            int bass;
            ChordQualityId quality;
            section_target_ex(s+1,o->key_root_pc,&root,&bass,&quality,NULL);
            root = (root + sec_entry_shift[i+1]) % 12;
        }
        int body_ri = s->profile < SP_IN_NONE ? (s->profile == SP_C ? 2 : (s->label[0] == 'B' ? 1 : 0)) : -1;
        uint8_t reprise_stage = 0u;
        if (body_ri >= 0) {
            uint8_t seen = role_seen[body_ri]++;
            if (role_total[body_ri] > 1u) {
                reprise_stage = seen == 0u ? 1u : seen == 1u ? 2u : 3u;
            } else if (body_ri == 0) {
                reprise_stage = REPRISE_SINGLE_VERSE;
            }
        }
        Mulberry32 rng = {.state=o->seed ^ (uint32_t)(i+1)*0x9e3779b9u};
        const size_t start = out->count;
        const WrittenChord *tag = s->profile == SP_OUT_TAG_3X ? tag_phrase(s->tpl) : NULL;
        int tpl_half = 0;
        for (size_t k = 0; k < TEMPLATE_BANK[s->tpl].count; ++k) tpl_half += TEMPLATE_BANK[s->tpl].rows[k].half_beats;
        const int tpl_bars = tpl_half >= 8 ? tpl_half / 8 : 4;
        size_t prev_start = out->count;
        int prev_src = -1;
        bool prev_pedal = false;
        const bool use_inherited = (reprise_stage == 2u || reprise_stage == 3u) &&
                                   body_ri >= 0 && body_ri < 2 && has_saved[body_ri] && s->bars->count > 1;

        /* STEP 1: Pure Pool Materialization or Reprise Canvas Inheritance (bars 0..bars-2 from out->items) */
        if (use_inherited) {
            double beat_pos = 0.0;
            const size_t s0 = saved_start[body_ri], s1 = saved_end[body_ri];
            for (size_t k = s0; k < s1; ++k) {
                int b_idx = (int)((beat_pos + 1e-6) / 4.0);
                if (b_idx > s->bars->count - 2) b_idx = s->bars->count - 2;
                SectionBar bar = SECTION_BARS[s->bars->ids[b_idx]];
                bar.dir.bridge_bar = false;
                if (b_idx == 0 && s->entry) bar.dir.entry = true;
                ChordSpec copy = out->items[k];
                copy.cycle_index = i;
                copy.section_label = s->label;
                copy.directive = bar.dir;
                copy.section_energy = bar.energy;
                copy.comp_role = 0u;
                beat_pos += copy.duration_beats;
                if (!chord_array_push(out, copy)) goto fail;
            }
            /* Materialize fresh final bar for this section's own Step 3 seam/bridge */
            int b = s->bars->count - 1;
            SectionBar bar = SECTION_BARS[s->bars->ids[b]];
            bar.dir.bridge_bar = false;
            if (b == 0 && s->entry) bar.dir.entry = true;
            if (i + 1 == count && s->profile < SP_IN_NONE)
                bar.first = SECTION_BARS[section_span(SP_OUT_BUTTON,&p,p.is_minor)->ids[0]].first;
            if (!push_section_bar(out,s,i,bar,0,NULL)) goto fail;
        } else {
        for (int b=0; b<s->bars->count; ++b) {
            SectionBar bar = SECTION_BARS[s->bars->ids[b]];
            bool last = b+1 == s->bars->count;
            bar.dir.bridge_bar = false;
            if (b == 0 && s->entry) bar.dir.entry = true;
            if (last && i+1 == count && s->profile < SP_IN_NONE)
                bar.first = SECTION_BARS[section_span(SP_OUT_BUTTON,&p,p.is_minor)->ids[0]].first;
            if (last && s->profile == SP_OUT_HALF_STRIP && TEMPLATE_BANK[s->tpl].rows[TEMPLATE_BANK[s->tpl].count-1].root == 0)
                { bar.first = 0; bar.source = -1; }
            int trans = s->profile == SP_IN_DOM_HOLD ? TEMPLATE_BANK[p.tpl_a].rows[0].root : 0;
            int cur_src = (bar.first || (tag && b < 3)) ? -1 : (((bar.source % tpl_bars) + tpl_bars) % tpl_bars);
            if (b > 0 && prev_src >= 0 && (cur_src < 0 || cur_src != (prev_src + 1) % tpl_bars) && out->count > prev_start) {
                int head_id = bar.first;
                int head_root = 0, head_bass = 0;
                bool head_minor = false;
                if (head_id && !(tag && b < 3)) {
                    const LocalChord *h = &SECTION_CHORDS[head_id];
                    head_root = (h->root + trans) % 12;
                    head_bass = bar.pedal ? 0 : (h->bass + trans) % 12;
                    head_minor = l2_is_minor_quality(h->quality);
                } else {
                    double rem = 4.0;
                    const WrittenChord *w = (tag && b < 3) ? tag : source_at(s->tpl, bar.source, 0, &rem);
                    if (w) {
                        head_root = w->root;
                        head_bass = bar.pedal ? 0 : (w->fixed_bass_pc >= 0 ? (w->fixed_bass_pc - o->key_root_pc + 12) % 12 : w->bass);
                        head_minor = l2_is_minor_quality(w->quality);
                    }
                }
                ChordSpec *tail = &out->items[out->count - 1];
                if (tail->category == CAT_SECONDARY_DOMINANT && quality_has_dom7(tail->quality_id)) {
                    bool resolves = head_root == (tail->rel_root + 5) % 12 ||
                                    head_root == (tail->rel_root + 11) % 12 || head_root == tail->rel_root;
                    if (!resolves) {
                        if (out->count - prev_start >= 2u) {
                            out->items[out->count - 2].duration_beats += tail->duration_beats;
                            out->count--;
                        } else {
                            uint8_t dom_root = (uint8_t)((head_root + 7) % 12);
                            ChordQualityId dq; uint16_t dsc; bool u3;
                            l2_style_dom(p.style, head_minor, false, p.is_minor, &dq, &dsc, &u3);
                            int prev_bar_b = prev_start > start ? cz_eff_bass(&out->items[prev_start - 1u], o->key_root_pc) : -1;
                            int tail_b = cz_eff_bass(tail, o->key_root_pc);
                            bool use1st = !prev_pedal && l2_allows_1st_inv_bass(u3, dom_root, head_bass == head_root, prev_bar_b, tail_b);
                            uint8_t dom_bass = prev_pedal ? 0u : (use1st ? (uint8_t)((dom_root + 4) % 12) : dom_root);
                            TonalTagC op = ttag_written_dom(head_root, head_minor, p.is_minor, 1u);
                            bool home = op.kind == TTAG_HOME_DOM;
                            ChordSpec rep = make_chord_q(i, tail->duration_beats, dom_root, dom_bass, dq,
                                home ? "V" : "V/X", home ? CAT_DIATONIC : CAT_SECONDARY_DOMINANT, "Build-up");
                            rep.harmony_step = 1u;
                            rep.chord_scale_intervals = dsc;
                            rep.tonal_op = op;
                            rep.section_label = tail->section_label;
                            rep.directive = tail->directive;
                            rep.section_energy = tail->section_energy;
                            *tail = rep;
                        }
                    }
                }
            }
            prev_start = out->count;
            prev_src = cur_src;
            prev_pedal = bar.pedal;
            size_t before_bar = out->count;
            if (!push_section_bar(out,s,i,bar,trans,b<3 ? tag : NULL)) goto fail;
            if (s->profile == SP_IN_DOM_HOLD) {
                bool open_min = l2_is_minor_quality(TEMPLATE_BANK[p.tpl_a].rows[0].quality);
                uint8_t off = (uint8_t)(s->bars->count - b > 1 ? s->bars->count - b : 1);
                for (size_t m = before_bar; m < out->count; ++m)
                    out->items[m].tonal_op = ttag_written_dom(trans, open_min, p.is_minor, off);
            } else if (s->profile == SP_OUT_PLAGAL_CADENCE && b == 1) {
                for (size_t m = before_bar; m < out->count; ++m)
                    out->items[m].category = CAT_MODAL_INTERCHANGE;
            }
        }
        } /* end !use_inherited */

        /* STEP 2 · M2.2 / M2.3 (keep Bar-1 tonic when entering on I/i; shift remainder) */
        if (s->modal_shift > 0u) {
            size_t borrow_from = start + (sec_keep_bar1[i] ? 1u : 0u);
            if (s->borrow_scope == BORROW_SCOPE_PHRASE) {
                unsigned halves = 0;
                while (borrow_from < out->count && halves < 32)
                    halves += (unsigned)(out->items[borrow_from++].duration_beats * 2);
            }
            for (size_t k = borrow_from; k < out->count; ++k) {
                ChordSpec *ch = &out->items[k];
                /* Keep the written role and root-relative scale. H44 resolves
                   missing scales after the final destination is known. */
                int orig_b = ch->fixed_bass_plus_one
                    ? pc12((int)ch->fixed_bass_plus_one - 1 - o->key_root_pc)
                    : ch->rel_bass;
                ch->rel_root = (ch->rel_root + (int)s->modal_shift) % 12;
                ch->rel_bass = (orig_b + (int)s->modal_shift) % 12;
                ch->fixed_bass_plus_one = 0u;
                ch->modal_shift = s->modal_shift;
                ch->authored_tag = ttag_shift(ch->authored_tag, (int)s->modal_shift);
                ch->tonal_op = ttag_shift(ch->tonal_op, (int)s->modal_shift);
                if (!ch->l2_module) {
                    ch->l2_module = 2;
                    ch->harmony_step = 2u;
                }
            }
        }

        /* Keep the final bar available for the unified cross-section pass. */
        bool is_intro = s->profile >= SP_IN_NONE && s->profile < SP_OUT_BUTTON;
        bool is_outro = s->profile >= SP_OUT_BUTTON;
        bool is_gentle_intro = is_intro && s->seam == SEAM_GENTLE &&
                               s->profile != SP_IN_DOM_HOLD && s->profile != SP_IN_VAMP_PEDAL;
        uint8_t sec_mask = is_outro ? 0u
                         : is_intro ? (is_gentle_intro ? (mask & HARMONY_L2_CONNECTOR) : 0u)
                         : (reprise_stage == 1u && body_ri == 0 && a2_will_shift) ? (uint8_t)(mask & ~HARMONY_L2_BORROW)
                         : mask;
        ChordArray raw = {out->items+start,out->count-start,out->count-start,true};
        out->count = start;
        size_t sec_used = 0u, sec_base_max = 0u;
        size_t inh_used = use_inherited ? saved_used[body_ri] : 0u;
        size_t inh_base = use_inherited ? saved_base_max[body_ri] : 0u;
        if (!apply_section_layer2_harmony(&raw,o,&rng,sec_mask,p.is_minor,i+1<count,root,s->seam,
                is_gentle_intro,reprise_stage,inh_used,inh_base,use_inherited,&sec_used,&sec_base_max,out)) goto fail;

        if ((reprise_stage == 1u || (reprise_stage == 2u && s->modal_shift == 0u)) &&
            body_ri >= 0 && body_ri < 2 && s->bars->count > 1) {
            const double body_limit = (double)(s->bars->count - 1) * 4.0;
            double b_cur = 0.0;
            size_t b_end = start;
            for (size_t k = start; k < out->count; ++k) {
                b_cur += out->items[k].duration_beats;
                if (b_cur <= body_limit + 1e-4) b_end = k + 1u;
                else break;
            }
            saved_start[body_ri] = start;
            saved_end[body_ri] = b_end;
            saved_used[body_ri] = reprise_stage == 1u ? sec_used : (inh_used + sec_used);
            saved_base_max[body_ri] = reprise_stage == 1u ? sec_base_max : inh_base;
            has_saved[body_ri] = true;
        }

        if (s->modal_shift) {
            for (size_t k = start; k < out->count; ++k)
                if (out->items[k].modal_shift) out->items[k].borrow_scope = s->borrow_scope;
        }
    }

    if ((mask & HARMONY_L2_CONNECTOR) &&
        !m3_apply_song(out, first, o, mask, sections, count, p.is_minor, &pivot)) goto fail;

    /* Plan the players only after every seam is frozen. */
    size_t pos = first;
    unsigned section_start = 0;
    for (int i = 0; i < count; ++i) {
        const PlannedSection *s = sections+i;
        const int part = s->profile >= SP_OUT_BUTTON ? COMP_OUTRO :
            s->profile >= SP_IN_NONE ? COMP_BED :
            s->profile == SP_C ? COMP_ANSWER : s->label[0] == 'B' ? COMP_LIFT : COMP_PRIMARY;
        const int answer_bars = o->groove_form == GROOVE_FORM_LOFI_HALFTIME && part == COMP_ANSWER &&
            s->seam == SEAM_BUILDUP && o->drums_enabled ? 4 : 2;
        uint32_t tick = 0;
        while (pos < out->count && out->items[pos].cycle_index == i) {
            ChordSpec *ch = &out->items[pos++];
            if (!o->lock_comp_texture && !o->afe_pattern)
                ch->comp_role = comp_role(part, tick / 1920u, answer_bars);
            const SectionBar *row = &SECTION_BARS[s->bars->ids[tick / 1920u]];
            const unsigned local = tick / 1920u;
            const uint8_t drum = row->dir.drum;
            const bool full = drum == SD_GROOVE || drum == SD_DRIVE;
            const bool build = drum == SD_DRIVE || (drum == SD_STRIPPED &&
                (s->profile == SP_C || (s->profile >= SP_IN_NONE && s->profile < SP_OUT_BUTTON)));
            ch->directive.fill = drum == SD_FILL_IN || (build && local + 1u == s->bars->count) ? 2u :
                full && local % 4u == 3u ? 1u : 0u;
            ch->directive.parts = o->simple_texture ? row->sparse_parts : row->dir.parts;
            if (!o->drums_enabled && s->profile < SP_IN_NONE) ch->directive.parts |= ARR_COMP_SOLO;
            const uint8_t players = row->players[(o->groove_form & 1u) * 2u + (i == final_body)];
            const bool auto_rest = (players & 64u) || ((players & 128u) && section_start + tick / 1920u < 4u);
            if (o->bass_mode == BASS_OFF || (o->bass_mode != BASS_ON && auto_rest))
                ch->directive.parts = (ch->directive.parts & ~ARR_BASS_SPARSE) | ARR_BASS_OFF;
            const uint8_t pad_row = o->simple_texture ? (players & 28u) | ((players >> 5) & 1u) : players & 31u;
            if (s->profile < SP_IN_NONE) ch->directive.parts |= ARR_BODY;
            if (pad_row & 3u) ch->directive.parts |= ARR_PAD_SLOT;
            plan_pad_slot(ch, o, s->profile, tick / 1920u, s->bars->count, pad_row);
            tick += (uint32_t)lroundf((float)ch->duration_beats * 480);
        }
        section_start += s->bars->count;
        /* A written or inserted 2+2 buildup shares a bridge bar. Only
         * its last slot asks Bass for an approach into the next section. */
        if (s->seam == SEAM_BUILDUP && pos < out->count && pos >= first + 2u && tick % 1920u == 0) {
            ChordSpec *tail = &out->items[pos-1];
            if (tail[-1].cycle_index == i && tail[-1].duration_beats == 2 && tail->duration_beats == 2) {
                tail[-1].directive.bridge_bar = tail->directive.bridge_bar = true;
                tail->directive.approach = true;
                const uint8_t drum = tail->directive.drum;
                Mulberry32 seam = {.state=o->seed ^ (uint32_t)(i+1)*0x9e3779b9u ^ 0x5345414du};
                (void)rng_u32(&seam);
                if (o->drums_enabled && drum != SD_TACET && drum != SD_FILL_IN &&
                    rng_percent(&seam) < SPLIT_DROP_PERCENT[p.style]) {
                    tail[-1].directive.drum = tail->directive.drum = SD_DRUM_DROP;
                    tail[-1].directive.fill = tail->directive.fill = 0;
                }
            }
        }
    }
    if (out_palette) *out_palette = p;
    return true;
fail:
    out->count = first;
    return false;
}

/* Stamp AFE Contract 1 downstream stickers onto every finalized chord slot (zero heap, O(n)). */
static inline void stamp_harmony_contract_stickers_c(ChordArray *arr, int key_root_pc,
                                                     bool is_minor, bool is_assembled) {
    const size_t n = arr->count;
    for (size_t i = 0; i < n; ++i) {
        ChordSpec *ch = &arr->items[i];
        int shift = (int)(ch->modal_shift % 12u);
        int domain_pc = pc12(key_root_pc + shift);
        int root_pc = pc12(key_root_pc + ch->rel_root);
        int rel = pc12(root_pc - domain_pc);
        const ChordSpec *next = (i + 1u < n) ? &arr->items[i + 1u]
                              : (!is_assembled && n > 1u ? &arr->items[0] : NULL);
        int next_pc = next ? pc12(key_root_pc + next->rel_root) : -1;
        bool is_dom7 = quality_has_dom7(ch->quality_id);
        bool is_dim7 = quality_is_dim7(ch->quality_id);
        bool res5 = next && !quality_is_dim(next->quality_id) && ((root_pc + 5) % 12 == next_pc);
        bool res_sub = next && ((root_pc + 11) % 12 == next_pc);
        bool dominant = is_dom7 || (!l2_is_minor_quality(ch->quality_id) && quality_has_dom7_sus(ch->quality_id));
        const TonalTagC tag = ch->tonal_op.kind ? ch->tonal_op : ch->authored_tag;
        bool scripted_dom = ch->category == CAT_DIATONIC && dominant && res5 && next_pc != domain_pc &&
                            tag.kind != TTAG_LOCAL_COLOR && tag.kind != TTAG_MODE_SHIFT;

        uint8_t tsd = (!is_minor)
            ? ((rel == 0 || rel == 4 || rel == 9) ? TSD_T : (rel == 7 || rel == 11) ? TSD_D : TSD_S)
            : ((rel == 0 || rel == 3) ? TSD_T : (rel == 7 || rel == 10 || rel == 11) ? TSD_D : TSD_S);
        uint8_t must_res = 0u;
        int8_t local_center = -1;
        uint8_t app_len = 0u;
        uint8_t bsrc = BS_NONE;

        if ((ch->category == CAT_SECONDARY_DOMINANT && dominant) || scripted_dom) {
            tsd = TSD_D;
            if (res5) {
                bsrc = BS_SECONDARY_DOMINANT;
                local_center = (int8_t)next_pc;
                must_res = 1u;
                app_len = 2u;
            } else if (res_sub) {
                bsrc = BS_CHROMATIC_COLOR;
                local_center = (int8_t)next_pc;
                must_res = 1u;
                app_len = 0u;
            } else {
                bsrc = BS_CHROMATIC_COLOR;
            }
        } else if (ch->category == CAT_MODAL_INTERCHANGE) {
            if (!is_minor && rel == 10 && is_dom7) {
                tsd = TSD_D; bsrc = BS_BACKDOOR_DOMINANT;
                must_res = (next && next_pc == domain_pc) ? 1u : 0u;
            } else if (is_minor && rel == 1 && is_dom7) {
                tsd = TSD_D; bsrc = BS_CHROMATIC_COLOR;
                must_res = (next && next_pc == domain_pc) ? 1u : 0u;
                if (must_res) local_center = (int8_t)domain_pc;
            } else if (rel == 7 && is_dom7) {
                tsd = TSD_D; bsrc = BS_MODAL_INTERCHANGE;
                must_res = (next && next_pc == domain_pc) ? 1u : 0u;
            } else {
                bsrc = BS_MODAL_INTERCHANGE;
                tsd = rel == 0 ? TSD_T : (rel == 10 || rel == 7 ? TSD_D : TSD_S);
            }
        } else if (ch->category == CAT_PASSING_CHROMATIC) {
            if (is_dim7) {
                tsd = TSD_D; bsrc = BS_CHROMATIC_COLOR;
                must_res = (next && (next_pc - root_pc + 12) % 12 == 1) ? 1u : 0u;
            } else if (is_dom7) {
                tsd = TSD_D; bsrc = BS_CHROMATIC_COLOR;
                must_res = res_sub ? 1u : 0u;
                if (must_res) local_center = (int8_t)next_pc;
            } else if (ch->roman[0] == 'i' && ch->roman[1] == 'i' && ch->roman[2] == '/') {
                tsd = TSD_S; bsrc = BS_CHROMATIC_COLOR;
            } else {
                bsrc = BS_CHROMATIC_COLOR;
            }
        } else {
            bsrc = BS_NONE;
            must_res = (rel == 7 && is_dom7 && next && next_pc == domain_pc) ? 1u : 0u;
        }

        /* Preserve written transitions only if the landing survived final assembly. */
        const WrittenResolution intent = ch->written_resolution;
        if (next && (intent.must_resolve || intent.target_plus_one) &&
            next_pc == pc12(domain_pc + intent.next_root) && next->quality_id == intent.next_quality) {
            must_res |= intent.must_resolve;
            if (intent.target_plus_one == intent.next_root + 1) local_center = (int8_t)next_pc;
        }
        if (ch->l2_module == 1 && ch->category == CAT_DIATONIC && must_res)
            local_center = (int8_t)domain_pc;
        ch->comp_guide = 0;
        ch->bass_direction = 0;
        ch->tonal_domain_pc = (int8_t)domain_pc;
        ch->tsd_func = tsd;
        ch->must_resolve = must_res;
        ch->local_tonal_center_pc = local_center;
        ch->applied_length = app_len;
        ch->applied_target_minor = next && local_center == next_pc && l2_is_minor_quality(next->quality_id);
        ch->borrowed_source = bsrc;
    }

    for (size_t i = 1; i + 1 < n; ++i) {
        ChordSpec *a = &arr->items[i-1], *c = &arr->items[i], *b = &arr->items[i+1];
        if (is_assembled && c->harmony_step == 3u && c->cycle_index != b->cycle_index &&
            c->category == CAT_PASSING_CHROMATIC)
            c->bass_direction = quality_is_dim7(c->quality_id) ? 1 : -1;
        if (a->cycle_index != c->cycle_index || c->cycle_index != b->cycle_index) continue;
        if (c->l2_module == 3) c->bass_direction = quality_is_dim7(c->quality_id) ? 1 : -1;
        if (is_minor || c->borrow_scope != BORROW_SCOPE_LOCAL || b->rel_root || !l2_has_iv(b->quality_id,7)) continue;
        if (c->rel_root == 5 && a->rel_root == c->rel_root && l2_has_iv(a->quality_id,4) &&
            l2_is_minor_quality(c->quality_id)) {
            a->comp_guide = 4;
            c->comp_guide = 0x10 | 3;
        } else if (c->rel_root == 7 && a->quality_id == QUAL_M7B5 && l2_has_iv(c->quality_id,1)) {
            a->comp_guide = 6;
            c->comp_guide = 1;
        } else continue;
        b->comp_guide = 0x10 | 7;
    }

}

/* The fixed ABI publishes a length only on the V immediately before its landing.
 * Keep the earlier duty on sustained dominants and the zero length on subV. */
static inline void project_tonal_contract_c(ChordArray *arr, int key_root_pc, bool is_assembled) {
    const size_t n = arr->count;
    for (size_t i = 0; i < n; ++i) {
        ChordSpec *ch = &arr->items[i];
        const SlotTonalCtxC *ctx = &ch->tonal_ctx;
        const size_t j = i + 1u < n ? i + 1u : (!is_assembled && n > 1u ? 0u : n);
        if (ctx->ton_phase != TPHASE_NONE) {
            ch->tsd_func = ctx->ton_phase == TPHASE_PREP_II ? TSD_S : TSD_D;
            ch->must_resolve = 1u;
            if (ctx->ton_phase != TPHASE_PREP_II && ctx->ton_end_slot == (int)j) {
                ch->local_tonal_center_pc = ctx->ton_target_pc;
                ch->applied_target_minor = ctx->ton_target_quality == TQUAL_MINOR;
                ch->applied_length = ctx->ton_phase == TPHASE_DOM_V ? ctx->ton_chain_len : 0u;
                ch->borrowed_source = ctx->ton_phase == TPHASE_DOM_V ? BS_SECONDARY_DOMINANT : BS_CHROMATIC_COLOR;
            }
        } else if (j < n && ch->harmony_step == 3u) {
            const ChordSpec *next = &arr->items[j];
            int delta = pc12(next->rel_root - ch->rel_root);
            if (ctx->local_color == LCOLOR_BACKDOOR && quality_has_dom7(ch->quality_id) && delta == 2) {
                ch->tsd_func = TSD_D;
                ch->must_resolve = 1u;
                ch->borrowed_source = BS_BACKDOOR_DOMINANT;
            } else if (quality_has_dom7_sus(ch->quality_id) && !l2_is_minor_quality(ch->quality_id) &&
                       delta == 5 && !quality_is_dim(next->quality_id)) {
                ch->tsd_func = TSD_D;
                ch->must_resolve = 1u;
            }
        }
    }
    for (size_t i = 0; i < n; ++i) {
        ChordSpec *v = &arr->items[i];
        if (!v->applied_length || v->local_tonal_center_pc < 0) continue;
        if (!i && (is_assembled || v->applied_length != 3u)) continue;
        ChordSpec *prev = &arr->items[i ? i - 1u : n - 1u];
        if (prev->cycle_index != v->cycle_index) continue;
        int tgt = (int)v->local_tonal_center_pc;
        int prev_pc = ((key_root_pc + prev->rel_root) % 12 + 12) % 12;
        bool is_ii_root = prev_pc == (tgt + 2) % 12;
        bool is_ii_qual = l2_is_minor_quality(prev->quality_id) && !quality_is_dim7(prev->quality_id);
        bool promote = v->tonal_ctx.ton_phase != TPHASE_NONE ? v->applied_length == 3u :
            is_ii_root && is_ii_qual && (prev->borrowed_source == BS_NONE ||
            (prev->category == CAT_PASSING_CHROMATIC && (!strcmp(prev->roman, "ii") ||
             !strncmp(prev->roman, "ii/", 3) || !strncmp(prev->roman, "iiø", 4))));
        if (promote) {
            v->applied_length = 3u;
            prev->borrowed_source = BS_SECONDARY_II_V;
            prev->local_tonal_center_pc = (int8_t)tgt;
            prev->applied_target_minor = v->applied_target_minor;
            prev->tsd_func = TSD_S;
            prev->must_resolve = 1u;
        }
    }
}

/* Fixed-depth (<=3) projection of TS buildScoreTonalContexts for native consumers. */
#define TONAL_CTX_MAX_SLOTS 512u
static inline uint16_t tonal_mode_mask12_c(int tonic_pc, uint8_t mode) {
    static const uint16_t ESP_RODATA masks[7] = { 0xab5u, 0x6adu, 0x5abu, 0xad5u, 0x6b5u, 0x5adu, 0x56bu };
    return (uint16_t)rotate_mask12(masks[mode < 7u ? mode : 0u], tonic_pc);
}
static inline bool tonal_target_quality_c(const ChordSpec *ch, uint8_t *quality) {
    bool has_m3 = false, has_M3 = false, has_d5 = false, has_p5 = false;
    for (size_t k = 0; k < ch->interval_count; ++k) {
        int iv = pc12(ch->intervals[k]);
        if (iv == 3) has_m3 = true;
        else if (iv == 4) has_M3 = true;
        else if (iv == 6) has_d5 = true;
        else if (iv == 7) has_p5 = true;
    }
    /* A diminished or half-diminished goal is not a temporary tonic. */
    if (has_m3 && !has_M3 && has_d5 && !has_p5) return false;
    *quality = has_M3 ? TQUAL_MAJOR : has_m3 ? TQUAL_MINOR : TQUAL_NEUTRAL;
    return true;
}
static inline bool is_minor_or_half_dim_c(const ChordSpec *ch) {
    bool has_m3 = false, has_M3 = false, has_d5 = false, has_p5 = false, has_6 = false, has_m7 = false;
    for (size_t k = 0; k < ch->interval_count; ++k) {
        int iv = pc12(ch->intervals[k]);
        if (iv == 3) has_m3 = true;
        else if (iv == 4) has_M3 = true;
        else if (iv == 6) has_d5 = true;
        else if (iv == 7) has_p5 = true;
        else if (iv == 9) has_6 = true;
        else if (iv == 10) has_m7 = true;
    }
    bool is_dim7 = has_m3 && !has_M3 && has_d5 && !has_p5 && has_6 && !has_m7;
    return has_m3 && !has_M3 && !is_dim7;
}
static inline int tonal_resolve_slot_c(int from, int offset, int n, bool is_assembled) {
    int raw = from + offset;
    if (raw >= 0 && raw < n) return raw;
    if (!is_assembled && n > 1) return ((raw % n) + n) % n;
    return -1;
}
static inline void build_score_tonal_contexts_c(ChordArray *arr, int key_root_pc,
                                                bool is_minor, bool is_assembled) {
    const size_t n = arr->count < TONAL_CTX_MAX_SLOTS ? arr->count : TONAL_CTX_MAX_SLOTS;
    if (n == 0u) return;
    const uint8_t home_pc = (uint8_t)pc12(key_root_pc);
    const uint8_t home_mode = is_minor ? TMODE_AEOLIAN : TMODE_IONIAN;
    const uint16_t home_mask = tonal_mode_mask12_c(home_pc, home_mode);

    /* Read tags in place. Only the identity of each contiguous span needs scratch space. */
    uint16_t env_id[TONAL_CTX_MAX_SLOTS];

    for (size_t i = 0; i < n; ++i) {
        SlotTonalCtxC *ctx = &arr->items[i].tonal_ctx;
        memset(ctx, 0, sizeof(*ctx));
        ctx->env_tonic_pc = home_pc;
        ctx->env_mode = home_mode;
        ctx->env_is_minor = is_minor ? 1u : 0u;
        ctx->env_scale_mask12 = home_mask;
        ctx->ton_end_slot = -1;
        env_id[i] = 0u;
    }

    /* Pass 1: Environment (mode_shift) layers from M2.2/M2.3 shifts or authored modal spans. */
    uint16_t next_env_id = 1u;
    for (size_t i = 0; i < n; ) {
        ChordSpec *ch = &arr->items[i];
        uint8_t shift = (uint8_t)pc12((int)ch->modal_shift);
        if (shift > 0u) {
            size_t j = i;
            while (j + 1u < n && (uint8_t)pc12((int)arr->items[j + 1u].modal_shift) == shift) ++j;
            uint8_t epc = (uint8_t)pc12(key_root_pc + (int)shift);
            uint8_t emode = is_minor ? TMODE_AEOLIAN : TMODE_IONIAN;
            uint16_t emask = tonal_mode_mask12_c(epc, emode);
            uint16_t eid = next_env_id++;
            for (size_t k = i; k <= j; ++k) {
                SlotTonalCtxC *ctx = &arr->items[k].tonal_ctx;
                ctx->env_tonic_pc = epc;
                ctx->env_mode = emode;
                ctx->env_is_minor = is_minor ? 1u : 0u;
                ctx->env_scale_mask12 = emask;
                ctx->temp_depth = 1u;
                env_id[k] = eid;
            }
            i = j + 1u;
            continue;
        }
        TonalTagC auth = ch->tonal_op.kind ? (TonalTagC){0,0,0,0} : ch->authored_tag;
        if (auth.kind == TTAG_MODE_SHIFT) {
            size_t j = i;
            while (j + 1u < n) {
                ChordSpec *nx = &arr->items[j + 1u];
                TonalTagC nauth = nx->tonal_op.kind ? (TonalTagC){0,0,0,0} : nx->authored_tag;
                if (pc12((int)nx->modal_shift) > 0 ||
                    (is_assembled && nx->cycle_index != ch->cycle_index) ||
                    nauth.kind != TTAG_MODE_SHIFT ||
                    (nauth.c & 0x7fu) != (auth.c & 0x7fu) ||
                    nauth.a != auth.a || nauth.b != auth.b) break;
                ++j;
            }
            if (j > i) {
                uint8_t epc = (uint8_t)pc12(key_root_pc + (int)auth.a);
                uint8_t emode = auth.b;
                uint8_t emin = (uint8_t)((auth.c >> 7) & 1u);
                uint16_t emask = tonal_mode_mask12_c(epc, emode);
                uint16_t eid = next_env_id++;
                for (size_t k = i; k <= j; ++k) {
                    SlotTonalCtxC *ctx = &arr->items[k].tonal_ctx;
                    ctx->env_tonic_pc = epc;
                    ctx->env_mode = emode;
                    ctx->env_is_minor = emin;
                    ctx->env_scale_mask12 = emask;
                    ctx->temp_depth = 1u;
                    env_id[k] = eid;
                }
            }
            i = j + 1u;
            continue;
        }
        ++i;
    }

    /* Passes 2-3: Resolve the final V/subV before testing each two-slot lead-in.
       A written ii may have been replaced, so every V starts as a two-chord chain. */
    for (int offset = 1; offset <= 2; ++offset) {
        for (size_t i = 0; i < n; ++i) {
            ChordSpec *ch = &arr->items[i];
            SlotTonalCtxC *ctx = &ch->tonal_ctx;
            TonalTagC tag = ch->tonal_op.kind ? ch->tonal_op : ch->authored_tag;
            if (!ch->tonal_op.kind && tag.kind == TTAG_LOCAL_COLOR &&
                ch->borrowed_source == BS_SECONDARY_DOMINANT && ch->local_tonal_center_pc >= 0) {
                tag = ttag_ton(ch->local_tonal_center_pc - key_root_pc, ch->applied_target_minor, TPHASE_DOM_V, 2, 1);
            }
            if (tag.kind != TTAG_TONICIZATION) {
                if (offset != 1) continue;
                if (tag.kind == TTAG_LOCAL_COLOR) ctx->local_color = tag.a;
                else if (tag.kind == TTAG_NONE) {
                    if (ch->category == CAT_MODAL_INTERCHANGE)
                        ctx->local_color = ch->borrowed_source == BS_BACKDOOR_DOMINANT ? LCOLOR_BACKDOOR : LCOLOR_BORROWED;
                    else if (ch->category == CAT_PASSING_CHROMATIC)
                        ctx->local_color = LCOLOR_PASSING;
                }
                continue;
            }
            if ((int)(tag.b & 3u) != offset) continue;
            const uint8_t phase = tag.b >> 4;
            if (phase == TPHASE_PREP_II && offset != 2) continue;
            const int end_s = tonal_resolve_slot_c((int)i, offset, (int)n, is_assembled);
            const uint8_t target = (uint8_t)pc12(key_root_pc + tag.a);
            const int degree = phase == TPHASE_PREP_II ? 2 : phase == TPHASE_DOM_V ? 7 : 1;
            if (pc12(key_root_pc + ch->rel_root) != pc12(target + degree)) continue;
            if (phase == TPHASE_PREP_II ? !is_minor_or_half_dim_c(ch) :
                !(quality_has_dom7(ch->quality_id) ||
                  (quality_has_dom7_sus(ch->quality_id) && !l2_is_minor_quality(ch->quality_id)))) continue;
            if (end_s < 0 || pc12(key_root_pc + arr->items[end_s].rel_root) != target) continue;
            uint8_t quality;
            if (!tonal_target_quality_c(&arr->items[end_s], &quality)) continue;
            const bool minor = quality == TQUAL_NEUTRAL ? tag.c != 0u : quality == TQUAL_MINOR;
            if (target == ctx->env_tonic_pc && (quality == TQUAL_NEUTRAL || minor == ctx->env_is_minor)) {
                if (phase == TPHASE_SUB_V) ctx->local_color = LCOLOR_TRITONE_HOME;
                continue;
            }

            const uint8_t chain_len = phase == TPHASE_PREP_II ? 3u : 2u;
            if (offset == 2) {
                const int j = tonal_resolve_slot_c((int)i, 1, (int)n, is_assembled);
                if (j < 0 || env_id[i] != env_id[j] || ch->cycle_index != arr->items[j].cycle_index) continue;
                SlotTonalCtxC *v = &arr->items[j].tonal_ctx;
                if ((v->ton_phase != TPHASE_DOM_V && v->ton_phase != TPHASE_SUB_V) ||
                    (phase != TPHASE_PREP_II && phase != v->ton_phase) ||
                    v->ton_target_pc != target || v->ton_end_slot != end_s) continue;
                v->ton_chain_len = chain_len;
            }
            ctx->ton_phase = phase;
            ctx->ton_target_pc = target;
            ctx->ton_chain_len = chain_len;
            ctx->ton_target_quality = quality;
            ctx->ton_end_slot = (int16_t)end_s;
        }
    }

    /* Pass 4: A natural ii can cross a domain boundary within the same section
       only when X differs from both tonics. Repeated V slots retain length 2. */
    for (size_t i = 1; i < n; ++i) {
        SlotTonalCtxC *v = &arr->items[i].tonal_ctx;
        if (v->ton_phase != TPHASE_DOM_V || v->ton_chain_len != 2u ||
            v->ton_end_slot != tonal_resolve_slot_c((int)i, 1, (int)n, is_assembled)) continue;
        size_t p = i - 1u;
        if (arr->items[p].cycle_index != arr->items[i].cycle_index) continue;
        SlotTonalCtxC *pc = &arr->items[p].tonal_ctx;
        if (env_id[p] != env_id[i] &&
            (v->ton_target_pc == pc->env_tonic_pc || v->ton_target_pc == v->env_tonic_pc)) continue;
        if (pc->ton_phase != TPHASE_NONE || pc->local_color != LCOLOR_NONE) continue;
        if (pc12(key_root_pc + arr->items[p].rel_root) != pc12((int)v->ton_target_pc + 2)) continue;
        if (!is_minor_or_half_dim_c(&arr->items[p])) continue;
        v->ton_chain_len = 3u;
        pc->ton_phase = TPHASE_PREP_II;
        pc->ton_target_pc = v->ton_target_pc;
        pc->ton_chain_len = 3u;
        pc->ton_target_quality = v->ton_target_quality;
        pc->ton_end_slot = v->ton_end_slot;
    }

    /* Pass 5 & 6: Stamp arrivals independently and cap temp_depth at 2 (total depth <= 3). */
    for (size_t i = 0; i < n; ++i) {
        SlotTonalCtxC *ctx = &arr->items[i].tonal_ctx;
        if (ctx->ton_phase == TPHASE_NONE) continue;
        if (ctx->temp_depth < 2u) {
            ctx->temp_depth++;
        } else {
            ctx->ton_phase = TPHASE_NONE;
            ctx->ton_end_slot = -1;
            continue;
        }
        if ((ctx->ton_phase == TPHASE_DOM_V || ctx->ton_phase == TPHASE_SUB_V) &&
            ctx->ton_end_slot == tonal_resolve_slot_c((int)i, 1, (int)n, is_assembled)) {
            SlotTonalCtxC *land = &arr->items[ctx->ton_end_slot].tonal_ctx;
            land->arrived = 1u;
            land->arr_target_pc = ctx->ton_target_pc;
            land->arr_chain_len = ctx->ton_chain_len;
        }
    }
}

/* Local host equivalent of the H44 scale decision. Firmware gets this from assemble. */
static inline uint16_t host_h44_scale(const ChordSpec *ch, int key, bool minor) {
    typedef struct { uint16_t fallback, dom_major, dom_minor; } ScaleProfile;
    static const ScaleProfile profiles[QUAL_COUNT] = {
        ${Object.values(CHORD_QUALITY_REGISTRY).map(q => {
          const score = {symbol:'C'+q.suffix, qualityId:q.id, rootPc:0, intervals:[...q.intervals],
            category:'diatonic' as const, functionLabel:''};
          const fallback = resolveChordKbContract({...score,borrowedSource:'secondary_ii_v'},0,false);
          const dom = (minor:boolean) => fallback.narrowQuality === '7'
            ? resolveChordKbContract(score,0,minor).relativeScaleMask : 0;
          return '['+q.cEnumName+']={'+[fallback.relativeScaleMask,dom(false),dom(true)].join(',')+'}';
        }).join(',\n        ')}
    };
    unsigned declared = 0;
    for (size_t k = 0; k < ch->interval_count; ++k) declared |= 1u << pc12(ch->intervals[k]);
    if (ch->chord_scale_intervals && !(declared & ~ch->chord_scale_intervals)) return ch->chord_scale_intervals;
    const ScaleProfile p = profiles[ch->quality_id];
    if (ch->borrowed_source == BS_SECONDARY_II_V) return p.fallback;
    int rel = pc12(key + ch->rel_root - ch->tonal_domain_pc);
    enum { IONIAN = ${afeScaleMaskByName('Ionian')}, AEOLIAN = ${afeScaleMaskByName('Aeolian')},
           PHRYGIAN = ${afeScaleMaskByName('Phrygian')}, DORIAN = ${afeScaleMaskByName('Dorian')} };
    unsigned mode = minor ? AEOLIAN : IONIAN;
    /* Chromatic functions have no implied mode, even after losing their landing. */
    bool borrowed = ch->borrowed_source != BS_NONE && ch->borrowed_source != BS_CHROMATIC_COLOR &&
                    ch->local_tonal_center_pc < 0;
    if (borrowed) {
        mode = rel == 1 ? PHRYGIAN : AEOLIAN;
        if (ch->written_mode) mode = ch->written_mode;
        else if (minor && rel != 1 && ch->borrowed_source == BS_MODAL_INTERCHANGE) {
            if (rel == 5 && !l2_is_minor_quality(ch->quality_id)) mode = DORIAN;
            else if (rel == 0 && l2_is_minor_quality(ch->quality_id)) mode = DORIAN;
            else if (rel != 8 && rel != 7) mode = IONIAN;
        }
    } else if (p.dom_major) {
        return (ch->local_tonal_center_pc >= 0 ? ch->applied_target_minor : minor) ? p.dom_minor : p.dom_major;
    }
    unsigned mask = rotate_mask12(mode, (12 - rel) % 12);
    if (borrowed && minor && rel == 5 && (declared & ~mask)) mask = rotate_mask12(IONIAN,7);
    return (declared & ~mask) ? p.fallback : (uint16_t)mask;
}

static inline bool plan_arrangement_slots(ChordArray *score, const GeneratorOptions *o);

static inline bool build_and_mutate_progression(const GeneratorOptions *opts, ChordArray *out) {
    const size_t first = out->count;
    bool ok;
    if (is_assembled_song(opts)) {
        ok = assemble_song_progression(opts, out, NULL);
    } else {
        if (!build_template(opts->tpl,out)) return false;
        ChordArray base = {out->items+first,out->count-first,out->count-first,true};
        out->count = first;
        Mulberry32 rng = { .state = opts->seed };
        ok = mutate_progression(&base,opts,&rng,out);
    }
    if (ok) {
        ChordArray slice = { out->items + first, out->count - first, out->count - first, true };
        if (slice.count > TONAL_CTX_MAX_SLOTS || out->count > (size_t)INT16_MAX + 1u) {
            out->count = first;
            return false;
        }
        stamp_harmony_contract_stickers_c(&slice, opts->key_root_pc, effective_song_minor(opts), is_assembled_song(opts));
        build_score_tonal_contexts_c(&slice, opts->key_root_pc, effective_song_minor(opts), is_assembled_song(opts));
        project_tonal_contract_c(&slice, opts->key_root_pc, is_assembled_song(opts));
        for (size_t k = 0; k < slice.count; ++k)
            slice.items[k].chord_scale_intervals = host_h44_scale(&slice.items[k], opts->key_root_pc, effective_song_minor(opts));
        if (!plan_arrangement_slots(&slice, opts)) {
            out->count = first;
            return false;
        }
        /* The planner works in slice coordinates. Bass reads the parent array. */
        if (first) {
            for (size_t k = 0; k < slice.count; ++k) {
                SlotTonalCtxC *ctx = &slice.items[k].tonal_ctx;
                if (ctx->ton_end_slot >= 0)
                    ctx->ton_end_slot = (int16_t)(first + (size_t)ctx->ton_end_slot);
            }
        }
    }
    return ok;
}

/* Resolve the same score-to-groove boundary for arrangement and display. */
static inline double chord_change_grid(const ChordArray *chords, size_t i, double score_start,
                                       const GeneratorOptions *opts, GrooveContract c) {
    (void)opts;
    (void)c;
    return i < chords->count ? score_start + chords->items[i].grid_shift_ticks / 480.0f : score_start;
}

${sectionPlanSource}

/* ============================================================================
 * ESP32-S3 FLASH (.rodata) TABLE: 20 AFE GROOVECONTRACT 2.0 DRUMMER KITS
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

/* Written recipes are independent of key, seed and the selected song. */
typedef struct { uint16_t first, count; } PatternSpan;
typedef struct { uint8_t step, piece, velocity, chance; float gate; } DrumStroke;
typedef struct { uint8_t step, degree; int8_t accent; uint8_t chance; float gate; } BassStroke;
enum { ${BASS_INTENTS.map(id => "BASS_INTENT_" + id.toUpperCase()).join(", ")} };
enum { B_ROOT, B_THIRD, B_FIFTH, B_OCTAVE, B_SIXTH, B_B7, B_GHOST, B_STRONG_EIGHTH, B_CHROMATIC, B_APPROACH, B_PEDAL };
enum { ${BASS_FILL_ORDER.map(id => 'BF_' + id.toUpperCase()).join(', ')}, BF_COUNT };
_Static_assert(BF_COUNT < 16, "Bass recipe id exceeds the frozen plan field");
#define MAX_BASS_PATTERNS_C ${MAX_BASS_PATTERNS}
static const uint8_t ESP_RODATA GROOVE_BASS_PATTERN_COUNT[GROOVE_FORM_COUNT] = {
    ${GROOVE_MODES.map(g => GROOVE_BASS_PATTERNS[g].length).join(', ')}
};
static const uint8_t ESP_RODATA GROOVE_BASS_FILL_COUNT[GROOVE_FORM_COUNT] = {
    ${GROOVE_MODES.map(g => GROOVE_BASS_FILLS[g].length).join(', ')}
};
static const uint8_t ESP_RODATA GROOVE_BASS_FILL_POOL[GROOVE_FORM_COUNT][4] = {
    ${GROOVE_MODES.map(g => {
      const ids = GROOVE_BASS_FILLS[g].map(f => BASS_FILL_ORDER.indexOf(f));
      while (ids.length < 4) ids.push(0);
      return `{ ${ids.join(', ')} }`;
    }).join(', ')}
};
static inline uint32_t mix_bass_hash32(uint32_t x) {
    uint32_t h = x ^ 0x42504154u;
    h = (h ^ (h >> 16)) * 0x85ebca6bu;
    h = (h ^ (h >> 13)) * 0xc2b2ae35u;
    return h ^ (h >> 16);
}
static inline int resolve_bass_pattern_index_c(int g, uint32_t bass_seed) {
    uint8_t n = GROOVE_BASS_PATTERN_COUNT[g];
    return n <= 1u ? 0 : (int)(mix_bass_hash32(bass_seed) % n);
}
${bassTable}
${bassSimpleTable}
${bassFillTable}
${cPatternTable('kick_bass', 'BassStroke', kickBassRows)}
${cPatternTable('kick_bass_simple', 'BassStroke', kickBassSimpleRows)}
static const int8_t ESP_RODATA KICK_BASS_BANK[] = { ${GROOVE_MODES.map(g => kickBassGrooves.indexOf(g)).join(', ')} };
static const uint16_t ESP_RODATA BASS_FILL_STEPS[BF_COUNT][2] = {
    ${BASS_FILL_ORDER.map(id => '{' + [false, true].map(jazz => bassFillStepMask(id, jazz)).join(',') + '}').join(', ')}
};
static inline uint8_t select_bass_fill_c(int g, uint32_t seed, unsigned bar,
                                         uint16_t solo, uint16_t pulse, uint16_t rest_mask) {
    const unsigned count = GROOVE_BASS_FILL_COUNT[g];
    const unsigned first = (bar / 4u + ((seed ^ 0x42415353u) >> 8)) % count;
    if (KICK_BASS_BANK[g] < 0) pulse = 0u;
    for (unsigned k = 0; k < count; ++k) {
        const uint8_t id = GROOVE_BASS_FILL_POOL[g][(first + k) % count];
        const unsigned mask = BASS_FILL_STEPS[id][g == GROOVE_FORM_JAZZ];
        const unsigned tail = 0u - (mask & (0u - mask));
        if (!(mask & (solo | rest_mask)) && !(pulse & tail & ~mask)) return id + 1u;
    }
    return 0u;
}
${cPatternTable('drum', 'DrumStroke', drumKits.flatMap(k => [cDrumRows(k.stepHits), cDrumRows(k.evenStepHits)]))}

static inline int drum_kit_index(const GeneratorOptions *o) {
    return o->groove_form * 2 + (o->drum_kit_variant == 1);
}
static inline unsigned drum_program(const GeneratorOptions *o) {
    if (o->drum_program_plus_one != 0u) return (unsigned)(o->drum_program_plus_one - 1u) & 0x7fu;
    int idx = drum_kit_index(o);
    if (GROOVE_DRUM_KITS[idx].id == 13 && (o->pop_b_kit_program == 16u || o->pop_b_kit_program == 24u)) {
        return o->pop_b_kit_program;
    }
    return GROOVE_DRUM_KITS[idx].program;
}
static inline GrooveContract arrangement_contract(const GeneratorOptions *o) {
    GrooveContract c = MASTER_GROOVE_CONTRACTS[o->groove_form];
    const GrooveDrumKitEntry *kit = &GROOVE_DRUM_KITS[drum_kit_index(o)];
    c.bass_follow_mask = kit->bass_follow_mask;
    c.bass_follow_mask_a = kit->bass_follow_mask_a;
    c.bass_follow_mask_b = kit->bass_follow_mask_b;
    c.drum_only_kick_mask = kit->drum_only_kick_mask;
    c.drum_only_kick_mask_a = kit->drum_only_kick_mask_a;
    c.drum_only_kick_mask_b = kit->drum_only_kick_mask_b;
    c.fill_archetype = (FillArchetypeId)kit->fill_preset;
    c.fill_start_beat = kit->small_cut_step / 4.0;
    if (c.fill_archetype == FILL_PIANO_NEGATIVE_SPACE)
        c.comp_fill_action = COMP_FILL_SOLO_PIANO_TURNAROUND;
    return c;
}

/* A piano turnaround rests the backing band but leaves the keyboard and pedal active. */
static inline bool rest_backing_on_fill(const GrooveContract *c) {
    return c->comp_fill_action == COMP_FILL_CLEAR_BEAT4 ||
           c->comp_fill_action == COMP_FILL_SOLO_PIANO_TURNAROUND;
}
static inline int recipe_index(double beats) {
    static const double lengths[] = { ${recipeBeats.join(', ')} };
    for (size_t i = 0; i < sizeof(lengths) / sizeof(lengths[0]); ++i)
        if (lengths[i] == beats) return (int)i;
    return -1;
}

static inline double phrase_energy(double beat, int cycle, int cycles, int bars) {
    static const double section[] = {0.54, 0.72, 0.89, 0.66};
    static const double lift[] = {-0.04, 0.01, 0.06, 0.11};
    int bar = (int)(beat / 4);
    double base = cycles >= 3 ? section[CLAMP(cycle, 0, 3)]
                  : bars >= 8 ? (bar < bars * 0.5 ? 0.68 : 0.82)
                              : 0.76;
    return fmin(0.98, base + lift[bar % 4] + fmod(beat, 4) * 0.0125);
}

/* Single-template auditions have no L1b song directives. */
static inline bool template_bass_enabled(const GeneratorOptions *o, int cycle, int cycles, int bars, double beat,
                                double energy) {
    if (o->bass_mode == BASS_OFF) return false;
    if (o->bass_mode == BASS_ON) return true;
    if (o->groove_form == GROOVE_FORM_PIANOSONG) return false;
    if (o->groove_form != GROOVE_FORM_PIANOSONG_CINEMATIC) return true;
    if (TEMPLATE_BANK[o->tpl].rows[0].energy > 0) return bars < 12 || beat >= 16 || energy >= 0.6;
    return o->drums_enabled && (cycle >= 1 || cycles == 1) && !(bars >= 12 && beat < 16 && energy < 0.6);
}

static inline double round_beat(double beat) { return floor(beat * 10000 + 0.5) / 10000; }
static inline int line_bass_midi(const ChordArray *score, size_t idx, int key, BassRegister reg) {
    size_t from = idx && !score->items[idx].bass_pivot ? idx - 1 : idx;
    if (from + 1 < score->count && score->items[from].bass_pivot) {
        int a = score->items[from].rel_bass, b = score->items[from+1].rel_bass;
        int step = pc12(b-a+6)-6;
        int low = m3_line_low_midi(reg, key + (step > 0 ? a : b), abs(step));
        if (low >= 0) {
            int start = step < 0 ? low - step : low;
            return idx == from ? start : start + step;
        }
    }
    for (size_t m = idx > 1 ? idx - 1 : 1; m <= idx + 1 && m + 1 < score->count; ++m) {
        const ChordSpec *mid = &score->items[m];
        int dir = mid->bass_direction;
        if (!dir) continue;
        int a = mid[-1].rel_bass, b = mid->rel_bass, c = mid[1].rel_bass;
        int first = pc12((b-a)*dir), second = pc12((c-b)*dir);
        if (first < 1 || first > 2 || second < 1 || second > 2) continue;
        int span = first + second;
        int low = m3_line_low_midi(reg, key + (dir > 0 ? a : c), span);
        if (low < 0) continue;
        int start = dir > 0 ? low : low + span;
        return start + dir*(idx < m ? 0 : idx == m ? first : span);
    }
    return 0;
}
static inline int nearest_pitch(int pc, BassRegister reg, int center) {
    int best = reg.lo + pc12(pc - reg.lo);
    if (best > reg.hi) return best - 12;
    for (int m = best + 12; m <= reg.hi; m += 12)
        if (abs(m - center) + (m >= 48 ? 8 : 0) < abs(best - center) + (best >= 48 ? 8 : 0)) best = m;
    return best;
}
static inline bool has_iv(const ChordSpec *ch, int iv) {
    for (size_t i = 0; i < ch->interval_count; ++i)
        if (ch->intervals[i] == iv) return true;
    return false;
}
static inline int chord_tone_above(int pc, int above, int ceiling) {
    int pitch = above + pc12(pc - above);
    return pitch > ceiling ? pitch - 12 : pitch;
}
static inline int pick_chord_color_midi_c(int root_pc, int iv, int ref_midi, int lo, int hi, unsigned mask, int fallback) {
    int pc = pc12(root_pc + iv);
    if (!(mask & (1u << pc))) return fallback;
    int up = ref_midi + pc12(pc - ref_midi);
    if (up == ref_midi) up += 12;
    if (up >= lo && up <= hi) return up;
    int down = up - 12;
    if (down >= lo && down <= hi) return down;
    return fallback;
}
static inline int bass_color_midi(int degree, int from, bool melodic, int chord_root,
                                  int root, BassRegister reg, unsigned safe_scale, int fifth) {
    static const uint8_t sixth[] = { ${BASS_COLOR_INTERVALS.sixth.join(', ')} };
    static const uint8_t b7[] = { ${BASS_COLOR_INTERVALS.b7.join(', ')} };
    static const uint8_t seventh[] = { ${BASS_COLOR_INTERVALS.melodicSeventh.join(', ')} };
    const int low = root - 2;
    if (!melodic && degree == B_B7 && from <= root && low >= reg.lo && (safe_scale & (1u << pc12(low)))) return low;
    const uint8_t *colors = degree == B_SIXTH ? sixth : melodic ? seventh : b7;
    const size_t count = degree == B_SIXTH ? sizeof sixth : melodic ? sizeof seventh : sizeof b7;
    for (size_t k = 0; k < count; ++k) {
        const int m = pick_chord_color_midi_c(chord_root, colors[k], root, reg.lo, reg.hi, safe_scale, -1);
        if (m < 0) continue;
        if (!melodic) return m;
        const int near = m - 12 >= reg.lo && abs(m - 12 - from) < abs(m - from) ? m - 12 : m;
        if (near != from && abs(near - from) <= 7) return near;
    }
    return melodic ? -1 : fifth;
}
static inline uint16_t host_chord_avoid(ChordQualityId quality, int root) {
    /* Workbench harmony adapter. Firmware supplies the resolved mask from its HarmonicPlan. */
    static const uint16_t ESP_RODATA host_avoids[QUAL_COUNT] = {
        ${Object.values(CHORD_QUALITY_REGISTRY).map(q => '['+q.cEnumName+']='+resolveChordKbContract({
          symbol: 'C' + q.suffix, rootPc: 0, intervals: [...q.intervals], category: 'diatonic', functionLabel: ''
        },0,false).avoid).join(',')}
    };
    return (uint16_t)rotate_mask12(host_avoids[quality], root);
}
static inline unsigned chord_absolute_scale(const ChordSpec *ch, const GeneratorOptions *o) {
    int root = pc12(o->key_root_pc + ch->rel_root);
    return rotate_mask12(ch->chord_scale_intervals, root);
}
static inline unsigned bass_approach_avoid_mask(const ChordSpec *ch, const GeneratorOptions *o) {
    int root = pc12(o->key_root_pc + ch->rel_root);
    int bass = pc12(o->key_root_pc + ch->rel_bass);
    unsigned rel_mask = 1u;
    for (size_t k = 0; k < ch->interval_count; ++k) rel_mask |= 1u << pc12(ch->intervals[k]);
    bool has_min3 = (rel_mask & (1u << 3)) != 0u;
    bool has_maj3 = (rel_mask & (1u << 4)) != 0u;
    bool has_p4   = (rel_mask & (1u << 5)) != 0u;
    bool has_dim5 = (rel_mask & (1u << 6)) != 0u;
    bool has_p5   = (rel_mask & (1u << 7)) != 0u;
    bool has_aug5 = (rel_mask & (1u << 8)) != 0u;
    unsigned rel_avoid = 0u;
    if (has_p4 && !has_maj3 && !has_min3) rel_avoid |= (1u << 4) | (1u << 1);
    if (!has_maj3 && !has_min3 && !has_p4) rel_avoid |= 1u << 5;
    if (has_maj3 && !has_p4) rel_avoid |= 1u << 5;
    if (has_min3 && !has_maj3 && has_p5) rel_avoid |= 1u << 8;
    if (has_min3 && has_dim5 && !has_p5) rel_avoid |= 1u << 1;
    unsigned abs_avoid = rotate_mask12(rel_avoid & ~rel_mask, root);
    if (has_aug5) abs_avoid |= 1u << pc12(root + 7);
    unsigned abs_chord = rotate_mask12(rel_mask, root);
    abs_avoid |= rotate_mask12(abs_chord, 11);
    abs_avoid &= ~(1u << bass);
    return abs_avoid & 0xfffu;
}
static inline bool bass_ok_neighbor(int m, int target, int prev_pitch, unsigned safe_scale, unsigned avoid_mask, bool chrom) {
    return m >= 33 && m <= 47 && m != target && m != prev_pitch &&
           !(avoid_mask & (1u << pc12(m))) && (chrom || (safe_scale & (1u << pc12(m))) != 0u);
}
static inline int safe_bass_approach(int root, int target, unsigned scale, int answer, bool allow_chromatic, unsigned avoid_mask, int prev_pitch, bool melodic) {
    unsigned safe_scale = scale & ~avoid_mask;
    int step = target >= root ? 1 : -1, distance = abs(target-root);
    if (distance <= 1) {
        int neighbor = root - 2*step;
        if (distance && abs(target-answer) > 3 &&
            bass_ok_neighbor(neighbor, target, prev_pitch, safe_scale, avoid_mask, false)) return neighbor;
        if (answer != target && answer != prev_pitch) return answer;
        const int cands[4] = { target - 2*step, target + step, target + 2*step, target - step };
        for (int k = 0; k < 4; ++k)
            if (bass_ok_neighbor(cands[k], target, prev_pitch, safe_scale, avoid_mask, false)) return cands[k];
        if (allow_chromatic) {
            if (bass_ok_neighbor(target + step, target, prev_pitch, safe_scale, avoid_mask, true)) return target + step;
            if (bass_ok_neighbor(target - step, target, prev_pitch, safe_scale, avoid_mask, true)) return target - step;
        }
        return answer != target ? answer : root;
    }
    if (distance == 2) {
        int mid = root + step;
        if ((!melodic || mid != prev_pitch) && !(avoid_mask & (1u << pc12(mid))) &&
            (allow_chromatic || (safe_scale & (1u << pc12(mid))))) return mid;
        if (answer != target && answer != prev_pitch) return answer;
        const int cands[3] = { target + step, target + 2*step, target - 2*step };
        for (int k = 0; k < 3; ++k)
            if (bass_ok_neighbor(cands[k], target, prev_pitch, safe_scale, avoid_mask, false)) return cands[k];
        return answer != target ? answer : root;
    }
    int restrike = -1;
    for (int m = target-step; m != root; m -= step) {
        if (!(safe_scale & (1u << pc12(m)))) continue;
        if (m != prev_pitch) return m;
        if (!melodic) restrike = m;
    }
    if (allow_chromatic && bass_ok_neighbor(target - step, target, prev_pitch, safe_scale, avoid_mask, true)) return target - step;
    {
        const int cands[3] = { target + step, target + 2*step, target - 2*step };
        for (int k = 0; k < 3; ++k)
            if (bass_ok_neighbor(cands[k], target, prev_pitch, safe_scale, avoid_mask, false)) return cands[k];
    }
    if (answer != target && answer != prev_pitch) return answer;
    if (restrike >= 0) return restrike;
    if (root != target && root != prev_pitch) return root;
    return answer != target ? answer : root;
}
static inline int walking_tone(int pc, int previous, int target, int lo) {
    int pitch = lo + pc12(pc - lo), best_cost = 10000;
    for (int m = pitch; m <= 55; m += 12) {
        int in_leap = abs(m - previous), out_leap = abs(m - target);
        int cost = in_leap * 2 + out_leap + (in_leap > 7 ? (in_leap - 7) * 4 : 0) +
                   (m == previous ? 14 : 0) + (m > 52 ? 4 : 0);
        if (cost < best_cost) {
            pitch = m;
            best_cost = cost;
        }
    }
    return pitch;
}
static inline uint16_t beat_bit(float beat) {
    const unsigned step = (unsigned)(beat * 4);
    return step == beat * 4 ? (uint16_t)(1u << (step % 16)) : 0;
}
static inline Mulberry32 instrument_rng(uint32_t seed, uint32_t tag) {
    uint32_t s = seed ^ tag;
    return (Mulberry32){s ? s : tag};
}

static const double HUMANIZE_BEATS[] = { ${GROOVE_MODES.map(g => GROOVE_MODE_META[g].contract.humanizeMaxBeats).join(', ')} };

/* 480 PPQN, 5 ms per transport step. The straight L3 score uses one tick. */
static inline int transport_step_ticks(float tempo_bpm) {
    return tempo_bpm > 0 ? (int)ceilf(tempo_bpm / 25.0f) : 1;
}

/* Zero merges hits too close to fit both a sounding and a released step. */
static inline long retrigger_gap_ticks(long delta, int step, int merge_within) {
    if (delta <= merge_within || delta < 2 * step) return 0;
    const int release = step > 6 ? step : 6;
    return delta - step < release ? delta - step : release;
}

/* Both tracks are produced in onset order apart from small within-beat offsets.
 * Insertion sort preserves source order on ties. The key index is bounded to 128. */
static inline void close_pitched_gates(NoteArray *out, size_t first, double end, bool mono, int step) {
    for (size_t i = first + 1; i < out->count; ++i) {
        PianoNoteEvent n = out->items[i];
        size_t j = i;
        while (j > first && out->items[j - 1].start_beat > n.start_beat) {
            out->items[j] = out->items[j - 1];
            --j;
        }
        out->items[j] = n;
    }
    size_t last[128] = {0}, written = first;
    for (size_t i = first; i < out->count; ++i) {
        PianoNoteEvent n = out->items[i];
        long on = lround(n.start_beat * 480);
        if (on >= lround(end * 480)) continue;
        n.duration_beats = fmin(n.duration_beats, end - n.start_beat);
        if (lround((n.start_beat + n.duration_beats) * 480) - on < step) continue;
        if (last[mono ? 0 : n.midi_note]) {
            PianoNoteEvent *prev = &out->items[last[mono ? 0 : n.midi_note] - 1];
            long prev_on = lround(prev->start_beat * 480);
            const long gap = retrigger_gap_ticks(on - prev_on, step, 1);
            if (!gap) {
                prev->velocity = CLAMP(n.velocity, prev->velocity, 127);
                prev->duration_beats =
                    fmax(prev->duration_beats, n.start_beat + n.duration_beats - prev->start_beat);
                continue;
            }
            prev->duration_beats = fmin(prev->duration_beats, (on - gap) / 480.0 - prev->start_beat);
        }
        out->items[written++] = n;
        last[mono ? 0 : n.midi_note] = written;
    }
    out->count = written;
}

/* 0 = none, 1 = phrase fill (小过门), 2 = section fill (换段大过门) */
static inline uint8_t section_fill_kind_ex(const ChordArray *score, int total_bars, int bar_idx, bool assembled) {
    if (total_bars <= 0 || bar_idx < 0 || bar_idx >= total_bars) return 0u;
    if (total_bars <= 3) return bar_idx == total_bars - 1 ? 1u : 0u;
    if (assembled && score && score->count > 0) {
        double end = 0;
        for (size_t i=0; i<score->count; ++i) {
            end += score->items[i].duration_beats;
            if (end > bar_idx*4) return score->items[i].directive.fill;
        }
        return 0;
    }
    bool is_section_end = total_bars >= 8 && ((bar_idx + 1) % 8 == 0);
    if (!is_section_end && score && score->count > 0) {
        double cursor = 0.0;
        for (size_t i = 0; i < score->count; ++i) {
            cursor += score->items[i].duration_beats;
            if (i + 1 == score->count || score->items[i + 1].cycle_index != score->items[i].cycle_index) {
                int end_bar = (int)floor((cursor - 0.001) / 4.0);
                if (end_bar < 0) end_bar = 0;
                if (end_bar >= total_bars) end_bar = total_bars - 1;
                if (end_bar == bar_idx) {
                    is_section_end = true;
                    break;
                }
            }
        }
    }
    if (is_section_end) return total_bars >= 8 ? 2u : 1u;
    if ((bar_idx + 1) % 4 == 0) return 1u;
    return 0u;
}

static inline uint8_t effective_fill_kind_ex(const ChordArray *score, int total_bars, int bar_idx, bool assembled, bool drum_sparse) {
    uint8_t fk = section_fill_kind_ex(score, total_bars, bar_idx, assembled);
    if (drum_sparse) return fk == 2u ? 1u : 0u;
    return fk;
}

/* ============================================================================
 * DRUM PERFORMER V2 — 1:1 GNU C17 PORT (Zero heap, const RODATA, 5ms-aware)
 * ============================================================================ */
typedef enum {
    FPM_NONE = 0,
    FPM_MICRO_TAIL,
    FPM_LIGHT_PICKUP,
    FPM_PHRASE_1BEAT,
    FPM_SECTION_2BEAT,
    FPM_STOP_DROP,
    FPM_QUIET_TAPER
} FillPlanModeC;

typedef enum {
    KTF_BRUSH = 0,
    KTF_ELECTRO,
    KTF_JAZZ_KIT,
    KTF_RIM_ACOUSTIC,
    KTF_FULL_ACOUSTIC
} KitTimbreFamilyC;

typedef struct {
    uint8_t variation, cut_step, mode;
    bool band_stop;
    uint8_t cue;
} PlannedDrumFillC;

typedef struct {
    int drum, next_drum;
    bool next_entry, next_is_outro, section_end, drum_sparse;
    unsigned bar_in_sec;
    bool entry, phrase, pad_slot, same_root, resolving;
    uint8_t bass_candidate, pad_tier;
    const ChordSpec *tail, *next;
} BarContextC;

static inline uint32_t drum_det_hash_c(uint32_t seed, int bar, int salt) {
    uint32_t x = seed ^ ((uint32_t)(bar + 1) * 0x9e3779b1u) ^ ((uint32_t)(salt + 1) * 0x85ebca6bu);
    x = (x ^ (x >> 15)) * 0x2c1b3c6du;
    x = (x ^ (x >> 12)) * 0x297a2d39u;
    return x ^ (x >> 15);
}

static inline bool is_outro_label_c(const char *label) {
    return label && strstr(label, "(尾)") != NULL;
}

static inline BarContextC bar_context_at_c(const ChordArray *score, int bars, int b, bool assembled) {
    BarContextC ctx = { .drum = SD_GROOVE, .next_drum = -1,
        .section_end = (b + 1) % 8 == 0, .bar_in_sec = (unsigned)b % 8u };
    if (!score || !score->count || b < 0 || b >= bars) return ctx;
    const uint32_t start = (uint32_t)b * 1920u;
    uint32_t tick = 0, section_start = 0;
    const ChordSpec *cur = NULL, *next = NULL;
    for (size_t i = 0; i < score->count; ++i) {
        const ChordSpec *ch = score->items + i;
        if (!cur && i && ch->cycle_index != ch[-1].cycle_index) section_start = tick / 1920u;
        tick += (uint32_t)lroundf((float)ch->duration_beats * 480);
        if (!cur && tick > start) cur = ch;
        if (tick > start + 1920u) { next = ch; break; }
        ctx.tail = ch;
    }
    if (!cur) return ctx;
    ctx.bar_in_sec = (unsigned)b - section_start;
    if (assembled) {
        ctx.drum = cur->directive.drum;
        ctx.entry = cur->directive.entry;
        ctx.next = next;
        ctx.phrase = (cur->directive.parts & ARR_BODY) && ctx.bar_in_sec % 4u == 3u &&
            (ctx.drum == SD_GROOVE || ctx.drum == SD_DRIVE || ctx.drum == SD_STRIPPED);
        ctx.pad_slot = (cur->directive.parts & ARR_PAD_SLOT) != 0;
        ctx.pad_tier = cur->pad_tier;
        ctx.drum_sparse = (cur->directive.parts & ARR_DRUM_SPARSE) != 0;
        ctx.section_end = !next || next->cycle_index != cur->cycle_index;
        if (next) {
            ctx.next_drum = next->directive.drum;
            ctx.next_entry = next->directive.entry;
            ctx.next_is_outro = ctx.section_end && is_outro_label_c(next->section_label);
        }
    }
    return ctx;
}

${directorSource}

/* The same L3 rhythm grid feeds the drummer, Bass, Comp and release planner. */
static inline RegularKickGrid plan_bar_rhythm_c(const ChordArray *score, int bars, int b,
                                                 const GeneratorOptions *o, int mode) {
    const GrooveDrumKitEntry *kit = &GROOVE_DRUM_KITS[drum_kit_index(o)];
    const bool assembled = is_assembled_song(o), even = b % 2 == 1;
    BarContextC ctx = bar_context_at_c(score, bars, b, assembled);
    const bool drum_sparse = assembled ? ctx.drum_sparse : o->simple_texture;
    const int drum = assembled ? ctx.drum : (mode >= 0 ? mode : SD_GROOVE);
    const int g = o->groove_form;
    const bool audible = o->drums_enabled && drum != SD_TACET;
    const bool optional = audible && o->drum_fill_enabled;
    const bool entry = drum == SD_FILL_IN, drop = drum == SD_DRUM_DROP;
    ctx.drum = audible ? drum : SD_TACET;
    const uint8_t request = !audible || drop ? 0u : !o->drum_fill_enabled ? REQUEST_BASS_ONLY :
        entry ? (drum_sparse || ctx.next_drum == SD_STRIPPED || ctx.next_drum == SD_TACET ? 1u : 2u) :
        ctx.section_end && ctx.next_entry ? (drum_sparse ? 1u : 2u) :
        effective_fill_kind_ex(score, bars, b, assembled, drum_sparse);
    if (audible && ctx.phrase && ctx.tail) {
        const ChordSpec *last = ctx.tail, *next = ctx.next;
        ctx.same_root = next && last->rel_root == next->rel_root;
        ctx.resolving = (last->tsd_func == TSD_D && last->must_resolve) || last->applied_length >= 2u;
        if (next && last->duration_beats == 4 && drum != SD_STRIPPED &&
            !(last->directive.parts & (ARR_BASS_OFF | ARR_BASS_SPARSE)) && !(next->directive.parts & ARR_BASS_OFF) &&
            ctx.next_drum != SD_TACET && ctx.next_drum != SD_FILL_IN && last->rel_bass == last->rel_root &&
            next->rel_bass != last->rel_bass && !lcolor_is_borrow(last->tonal_ctx.local_color)) {
            const uint16_t solo = even ? kit->drum_only_kick_mask_b : kit->drum_only_kick_mask_a;
            const uint16_t pulse = even ? kit->bass_follow_mask_b : kit->bass_follow_mask_a;
            ctx.bass_candidate = select_bass_fill_c(g,o->seed,b+1,solo,pulse & ~solo,0);
        }
    }
    const PlannedDrumFillC fp = plan_ensemble_c(g,b,request,o->seed ^ 0x4452554du,drum_sparse,kit->program == 40u,&ctx);
    /* Keep the rhythm of the original draw when the assigned PAD is muted. */
    const uint8_t cue = fp.cue == CUE_HARMONIC_SWELL && !ctx.pad_tier ? CUE_STEADY_POCKET : fp.cue;
    const bool quiet = fp.mode == FPM_QUIET_TAPER;
    const bool active = !quiet && fp.mode != FPM_NONE;
    const uint8_t kind = active && fp.mode != FPM_MICRO_TAIL && request != REQUEST_BASS_ONLY ? request : 0u;
    const bool band_entry = entry && optional && g < GROOVE_FORM_PIANOSONG;
    unsigned end = !audible || drum == SD_STRIPPED || entry ? 0u : fp.cut_step;
    if (drop && end > 8u) end = 8u;
    const unsigned kept = (1u << end) - 1u;
    const unsigned solo = kept & (even ? kit->drum_only_kick_mask_b : kit->drum_only_kick_mask_a);
    const unsigned pulse = kept & ~solo & (even ? kit->bass_follow_mask_b : kit->bass_follow_mask_a);
    const unsigned kicks = kept & (even ? kit->kick_mask_b : kit->kick_mask_a);
    const bool lift = g >= GROOVE_FORM_RNB && g <= GROOVE_FORM_POP_16TH_BALLAD &&
        !drum_sparse && ctx.bar_in_sec >= 4 && !active;
    const unsigned structural = !audible ? 0u : drop ? 0x100u : band_entry ? 0x1000u :
        drum == SD_STRIPPED && g != GROOVE_FORM_PIANOSONG ? (lift ? 0x101u : 1u) : 0u;
    const unsigned quarter = g == GROOVE_FORM_JAZZ ? 0x1111u :
        g == GROOVE_FORM_JAZZ_BOSSA || g == GROOVE_FORM_PIANOSONG_CINEMATIC ? 0x101u :
        g == GROOVE_FORM_POP ? 0x100u : 0u;
    const unsigned follow = KICK_BASS_BANK[g] >= 0 ? pulse : 0u;
    const bool handover = fp.cue != CUE_DRUM_CONVERSATION && (fp.mode == FPM_PHRASE_1BEAT || fp.mode == FPM_SECTION_2BEAT);
    const bool clear = kind && arrangement_contract(o).comp_fill_action == COMP_FILL_CLEAR_BEAT4;
    const uint32_t release = drop ? b * 1920u + 1320u : 0u;
    return (RegularKickGrid){
        .kicks = kicks | structural, .solo = solo, .pulse = pulse,
        .anchors = (kicks & ~solo & (follow | quarter)) | structural,
        .even = even, .drum_sparse = drum_sparse, .kind = kind, .variation = fp.variation, .cut = fp.cut_step,
        .fill_mode = fp.mode, .band_stop = fp.band_stop, .cue = cue,
        .bass_fill = fp.cue == CUE_BASS_SPOTLIGHT ? ctx.bass_candidate : 0u,
        .allow_micro_fill = optional && (fp.cue == CUE_STEADY_POCKET || fp.cue == CUE_GEAR_SHIFT_ENTRY) && !drum_sparse && (drum == SD_GROOVE || drum == SD_DRIVE),
        .drum_pickup_step = optional && drop && ctx.next_drum != SD_TACET ? 14u : 0u,
        .bar_in_sec = (uint8_t)ctx.bar_in_sec, .allow_swell = ctx.next_drum != SD_TACET,
        .allow_bass_approach = !quiet && !drop && (!handover || g == GROOVE_FORM_JAZZ),
        .bass_rest_mask = handover ? (fp.cut_step < 12u ? 0xf000u : 0x1000u) : 0u,
        .bass_entry_tick = band_entry ? b * 1920u + 1440u : 0u,
        .release_tick = release, .comp_end_tick = clear ? b * 1920u + 1440u : release
    };
}

static inline bool comp_solo(const GeneratorOptions *o, const ChordSpec *ch) {
    return is_assembled_song(o) ? (ch->directive.parts & ARR_COMP_SOLO) != 0 : !o->drums_enabled;
}
static inline void plan_bar_comp_c(RegularKickGrid *grid, const ChordSpec *ch, const GeneratorOptions *o) {
    const CompBarPlan bar = comp_plan_bar(ch->comp_pattern, o->lock_comp_texture && o->afe_pattern,
        comp_solo(o,ch), grid->kind, o->afe_narrow);
    grid->comp_use = bar.use;
    grid->comp_resolved_pattern = bar.pattern;
}

/* Look up immutable decisions by bar, including split harmonies. A single
 * held template slot may span many bars without a new chord to store a row. */
static inline RegularKickGrid regular_kick_grid(const ChordArray *score, int bars, int b,
                                                const GeneratorOptions *o, int mode) {
    size_t lo = 0, hi = score ? score->count : 0;
    while (lo < hi) {
        const size_t mid = lo + (hi-lo)/2;
        const int written = (int)score->items[mid].planned_bar - 1;
        if (written == b) return score->items[mid].rhythm;
        if (written < b) lo = mid+1;
        else hi = mid;
    }
    RegularKickGrid grid = plan_bar_rhythm_c(score,bars,b,o,mode);
    if (lo && score->items[lo-1].comp_pattern) plan_bar_comp_c(&grid, &score->items[lo-1], o);
    return grid;
}

static inline uint8_t full_bar_fill_kind_c(const ChordArray *score, int bars, int b, bool assembled, const GeneratorOptions *o) {
    (void)assembled;
    return regular_kick_grid(score,bars,b,o,-1).kind;
}

static inline void plan_slot_release(ChordSpec *ch, const ChordArray *score, const GeneratorOptions *o,
        const GrooveContract *c, int bars, uint32_t start, uint32_t end) {
    const bool assembled = is_assembled_song(o);
    const int mode = assembled ? ch->directive.drum : -1;
    const bool dry = o->groove_form < GROOVE_FORM_RNB_HALFTIME ||
        (assembled && (ch->directive.hold || mode == SD_FILL_IN));
    ch->comp_stop_bar = ch->backing_rest_bar = 0;
    ch->pad_cut_tick = 0;
    ch->pedal_intent = dry ? 0 : 1;
    uint32_t lift = UINT16_MAX;
    for (uint32_t b = start / 1920u; b * 1920u < end; ++b) {
        const RegularKickGrid r = regular_kick_grid(score,bars,(int)b,o,mode);
        const bool drop = r.release_tick != 0u;
        if (!r.kind && !drop) continue;
        const bool clear = c->comp_fill_action == COMP_FILL_CLEAR_BEAT4;
        const bool stop = drop || r.band_stop;
        if (start < b * 1920u + 1392u) {
            if (!ch->backing_rest_bar && (stop || rest_backing_on_fill(c))) ch->backing_rest_bar = b + 1;
            if (!ch->pad_cut_tick) {
                if (drop) ch->pad_cut_tick = r.release_tick;
                else if (ch->backing_rest_bar) ch->pad_cut_tick = b * 1920u + 1380u;
                else if (r.kind == 2 && (ch->pad_flags & PAD_CUT_FILL)) ch->pad_cut_tick = b * 1920u + 1404u;
            }
            if (!ch->comp_stop_bar && (clear || stop)) {
                ch->comp_stop_bar = b + 1;
                const uint32_t limit = drop ? r.release_tick * 100u / 480u : b * 400u + 290u;
                if (limit < lift) lift = limit;
            }
        }
        if (drop) continue;
        if (clear) {
            uint32_t limit = b * 400u + (uint32_t)r.cut * 25u - 8u;
            if (limit < lift) lift = limit;
        } else if (!dry) ch->pedal_intent = 2;
    }
    ch->lift_by_100 = lift == UINT16_MAX ? 0 : (uint16_t)lift;
}

static inline bool comp_sparse(const GeneratorOptions *o, const ChordSpec *ch) {
    return is_assembled_song(o) ? (ch->directive.parts & ARR_COMP_SPARSE) != 0 : o->simple_texture;
}
static inline bool comp_connect_allowed(const GeneratorOptions *o, const ChordSpec *ch) {
    if (o->afe_pattern || o->afe_narrow || ch->rhythm.bass_fill || ch->rhythm.comp_use != GA_REGULAR) return false;
    if (is_assembled_song(o) ? !(ch->directive.parts & ARR_CONNECT) : o->simple_texture) return false;
    return ${COMP_CONNECT_PATTERNS.map(id => 'ch->rhythm.comp_resolved_pattern == ' + id + 'u').join(' || ')};
}

/* Pick a signed Comp displacement before assigning the three entry times. */
static inline int16_t plan_comp_shift_ticks(const ChordArray *score, size_t i, int bar, int phase,
                                             int bars, const GeneratorOptions *o, const GrooveContract *c) {
    const ChordSpec *ch = &score->items[i];
    const int phrase_bar = bar % 4;
    if (!i || i + 1 >= score->count || ch->directive.bridge_bar ||
        !(c->chord_changes.pickup_bars & (1u << phrase_bar))) return 0;
    const ChordSpec *prev = ch - 1;
    if (prev->cycle_index != ch->cycle_index || ch[1].cycle_index != ch->cycle_index ||
        prev->duration_beats < 2 || ch->duration_beats < 2) return 0;
    if (prev->rel_root == ch->rel_root && prev->rel_bass == ch->rel_bass &&
        strcmp(prev->quality, ch->quality) == 0) return 0;
    const int approach = (prev->rel_root - ch->rel_root + 12) % 12;
    if (phrase_bar >= 2 && ch->rel_root == (int)(ch->modal_shift % 12u) &&
        (approach == 7 || approach == 1)) return 0;
    if (phase) return phase == 960 && c->chord_changes.half_bar_delay != HALF_BAR_NONE ? 240 : 0;
    if (prev->directive.hold || ch->directive.hold ||
        (is_assembled_song(o) && prev->directive.drum == SD_DRUM_DROP)) return 0;
    const RegularKickGrid prev_bar = regular_kick_grid(score,bars,bar-1,o,-1);
    if (prev_bar.kind || prev_bar.bass_fill || prev_bar.fill_mode == FPM_QUIET_TAPER ||
        prev_bar.comp_use != GA_REGULAR || ch->rhythm.comp_use != GA_REGULAR) return 0;
    const int request = (int)lroundf((float)c->chord_changes.pickup_beats * 480);
    return -(c->chord_changes.bass_with_piano ? request :
        comp_pickup_ticks(prev_bar.comp_resolved_pattern, ch->rhythm.comp_resolved_pattern, bar, ch->bass_planned, request, 0));
}

enum { COMP_BUTTON = ${COMP_BUTTON} };
static inline bool plan_comp_slot_c(ChordSpec *ch, const GeneratorOptions *o, bool assembled,
                                    uint16_t *palette, uint16_t *slot_palette) {
    if (ch->directive.hold) {
        ch->comp_pattern = ch->rhythm.comp_resolved_pattern = 0;
        ch->rhythm.comp_use = COMP_BUTTON;
        return true;
    }
    const int role = ch->comp_role;
    int dens = assembled && !o->lock_comp_texture ? ch->directive.tier : (int)o->audition_texture;
    if (comp_sparse(o, ch) && !o->afe_pattern) dens |= GA_DENSITY_SIMPLE_FLAG;
    int slot_key = 0;
    if (!role && assembled && ch->section_label && ch->section_label[0]) {
        slot_key = is_outro_label_c(ch->section_label) ? COMP_OUTRO
            : ch->section_label[1] == '(' ? COMP_BED
            : ch->section_label[0] == 'C' ? COMP_ANSWER
            : ch->section_label[0] == 'B' ? COMP_LIFT
            : COMP_PRIMARY;
    }
    uint32_t seed = o->seed ^ 0x5049414eu;
    if (!role) seed ^= (uint32_t)(slot_key ? slot_key : ch->cycle_index) * 0x9e3779b9u;
    uint16_t pat = role ? palette[role] : (slot_key ? slot_palette[slot_key] : 0u);
    if (!pat) {
        pat = comp_plan_pattern(o->groove_form, o->drum_kit_variant, seed, role,
            dens, o->afe_pattern, 1);
        if (role) palette[role] = pat;
        else if (slot_key) slot_palette[slot_key] = pat;
    }
    ch->comp_pattern = pat;
    plan_bar_comp_c(&ch->rhythm, ch, o);
    return ch->rhythm.comp_resolved_pattern != 0;
}

/* L3 resolves L1b instructions against L2 once. Every player reads this grid. */
static inline bool plan_arrangement_slots(ChordArray *score, const GeneratorOptions *o) {
    if (!score->count) return true;
    const bool assembled = is_assembled_song(o);
    const GrooveContract c = arrangement_contract(o);
    const bool displace = o->rhythmic_displacement && (assembled || !is_h44_template(o->tpl));
    const int cycles = score->items[score->count-1].cycle_index + 1;
    uint16_t palette[COMP_OUTRO + 1] = {0};
    uint16_t slot_palette[COMP_OUTRO + 1] = {0};
    uint32_t tick = 0;
    for (size_t i = 0; i < score->count; ++i)
        tick += (uint32_t)lroundf((float)score->items[i].duration_beats * 480);
    const int bars = (tick + 1919) / 1920;
    tick = 0;
    for (size_t i = 0; i < score->count; ++i) {
        ChordSpec *ch = &score->items[i];
        ch->planned_bar = (uint16_t)(tick / 1920u + 1u);
        const bool split = i && ch[-1].planned_bar == ch->planned_bar;
        ch->split_seam = split && (assembled ? i+1 < score->count && ch[1].cycle_index != ch->cycle_index :
                                              i+1 == score->count);
        ch->rhythm = split ? ch[-1].rhythm :
            plan_bar_rhythm_c(score,bars,ch->planned_bar-1,o,-1);
        if (ch->rhythm.cue == CUE_HARMONIC_SWELL) ch->pad_swell = 2u;
        ch->attack_once = ch->rhythm.release_tick && tick % 1920u == 960u;
        tick += (uint32_t)lroundf((float)ch->duration_beats * 480);
    }
    tick = 0;
    for (size_t i = 0; i < score->count; ++i) {
        ChordSpec *ch = &score->items[i];
        const int bar = tick / 1920, phase = tick % 1920;
        const float written = tick / 480.0f;
        tick += (uint32_t)lroundf((float)ch->duration_beats * 480);
        if (!assembled) plan_pad_slot(ch, o, -1, bar, bars, 0);
        plan_slot_release(ch, score, o, &c, bars, bar * 1920u + phase, tick);
        const float energy = ch->section_energy > 0 ? (float)ch->section_energy :
            (float)phrase_energy(written, ch->cycle_index, cycles, bars);
        ch->bass_planned = !(ch->directive.parts & ARR_BASS_OFF) &&
            (!assembled || ch->directive.drum != SD_FILL_IN ||
             (ch->rhythm.bass_entry_tick && bar*1920u+phase <= ch->rhythm.bass_entry_tick && tick > ch->rhythm.bass_entry_tick)) &&
            (assembled || template_bass_enabled(o, ch->cycle_index, cycles, bars, written, energy));
        if (!plan_comp_slot_c(ch, o, assembled, palette, slot_palette)) return false;
        const int16_t shift = displace ? plan_comp_shift_ticks(score, i, bar, phase, bars, o, &c) : 0;
        const bool bass_leads = shift > 0 && c.chord_changes.half_bar_delay == HALF_BAR_AFTER_BASS && ch->bass_planned;
        const bool comp_pickup = shift < 0 && !c.chord_changes.bass_with_piano;
        ch->comp_shift_ticks = shift;
        ch->grid_shift_ticks = bass_leads ? 0 : shift;
        ch->bass_shift_ticks = ch->bass_planned && ch->rhythm.bass_entry_tick ?
            (int16_t)(ch->rhythm.bass_entry_tick - (bar * 1920u + phase)) :
            comp_pickup ? 0 : ch->grid_shift_ticks;
    }
    return true;
}

/* L3 exports the straight score before L4 projects it.
 * Caller provides one bounded block. No pointers into a previous pull survive.
 * start/end are straight 480 PPQ; sub-tick player intentions use 60000 units
 * per beat, with UINT32_MAX for an absent bound. */
typedef enum { WR_BASS, WR_COMP, WR_PAD, WR_DRUM } WrittenPart;
enum { WR_UNWARPED = 2u }; /* WR_DRUM only, bit 0 marks a fill */
typedef struct {
    uint32_t start, end;
    int16_t slot;
    uint8_t part, midi, velocity, flags;
    union {
        struct { uint16_t group; int16_t roll_ms; int8_t jitter; uint8_t hand;
                 uint32_t gate_limit; /* 480 PPQN ceiling for a movable RH release, 0 if fixed */ } comp;
        struct { uint32_t gate, earliest, change, cut, snare; int32_t jitter_q31;
                 uint16_t destination; uint8_t intent, pitch; } bass;
        struct { uint32_t onset, duration, earliest, release; uint8_t alignment, piece; } drum;
        uint8_t lift;
    };
} WrittenAttack;

typedef struct {
    WrittenAttack *notes;
    size_t count, capacity;
    bool overflow;
} WrittenBuffer;

static inline uint32_t written_units(double beat) {
    return isfinite(beat) ? (uint32_t)(beat * 60000 + 0.5) : UINT32_MAX;
}

static inline WrittenAttack *written_attack(WrittenBuffer *dst, WrittenPart part,
                                             const PianoNoteEvent *n) {
    if (dst->count >= dst->capacity) { dst->overflow = true; return NULL; }
    WrittenAttack *a = &dst->notes[dst->count++];
    *a = (WrittenAttack){.part = part, .slot = -1};
    if (n) {
        a->slot = (int16_t)n->chord_index;
        a->start = n->grid_tick;
        a->end = n->grid_tick + n->grid_duration;
        a->midi = n->midi_note;
        a->velocity = n->velocity;
    }
    return a;
}

static inline bool written_bass(WrittenBuffer *page, const PianoNoteEvent *note, uint8_t lock,
                                 double gate, double earliest, double change, double cut,
                                 double snare, double jitter) {
    WrittenAttack *a = written_attack(page, WR_BASS, note);
    if (!a) return false;
    a->flags = lock;
    a->bass.gate = written_units(gate);
    a->bass.earliest = written_units(earliest);
    a->bass.change = written_units(change);
    a->bass.cut = written_units(cut);
    a->bass.snare = written_units(snare);
    a->bass.jitter_q31 = (int32_t)floor(jitter * 2147483648.0 + 0.5);
    a->bass.intent = note->bass_intent;
    a->bass.pitch = note->bass_target_midi;
    a->bass.destination = note->bass_target_slot;
    return true;
}

enum { TOP_WRITTEN, TOP_RIDE, TOP_BUILD };
typedef struct { uint8_t kick, brush_kick, stripped[2], lift; } DrumTouch;
static const DrumTouch ESP_RODATA DRUM_TOUCH[GROOVE_FORM_COUNT] = {
    ${GROOVE_MODES.map(g => {
      const t = DRUM_TOUCH[g];
      return `{ ${t.kick}, ${t.brushKick}, { ${t.stripped.join(', ')} }, TOP_${t.lift.toUpperCase()} }`;
    }).join(',\n    ')}
};

static const int8_t ESP_RODATA MOELLER_HAT_DELTA_C[16] = {
    5, -6, -2, -4, -3, -6, 2, -3, 2, -6, -1, -4, -4, -6, 3, -2
};
static const int8_t ESP_RODATA JAZZ_RIDE_DELTA_C[16] = {
    1, -6, -2, -4, 6, -6, -2, -2, 0, -6, -2, -4, 7, -6, 0, -2
};
static const int8_t ESP_RODATA PHRASE_BAR_VEL_DELTA_C[4] = { 3, 0, 1, 2 };

static inline KitTimbreFamilyC classify_kit_timbre_c(const GrooveDrumKitEntry *kit, unsigned active_prog) {
    if (active_prog == 40u) return KTF_BRUSH;
    if (active_prog == 24u || active_prog == 25u) return KTF_ELECTRO;
    if (active_prog == 32u) return KTF_JAZZ_KIT;
    if (kit->snare_piece == DRUM_SIDE_STICK) return KTF_RIM_ACOUSTIC;
    return KTF_FULL_ACOUSTIC;
}

typedef struct {
    uint8_t comp_program;
    BassMidiProfile bass;
    uint8_t drum_program;
    KitTimbreFamilyC drum_timbre;
    uint8_t pad_program;
    const PadProgramSpec *pad_spec;
} ArrangementInstrumentsC;

static inline const PadProgramSpec *find_pad_program_spec(uint8_t prog) {
    for (size_t p = 0; p < ${PAD_PROGRAM_ORDER.length}u; ++p) {
        if (PAD_PROGRAMS[p].program == prog) return &PAD_PROGRAMS[p];
    }
    return &PAD_PROGRAMS[${PAD_PROGRAM_ORDER.indexOf(89)}]; /* PC 89 Warm Pad fallback */
}

/* Workbench host profile for an already chosen program. This lookup does not
 * send MIDI or alter the score. CC11 belongs to the expression stream. */
typedef struct { uint8_t cc7, cc72, cc74, cc91, cc93; } PadChannelCc;
static const PadChannelCc ESP_RODATA PAD_CHANNEL_CC[${STYLES.length}][${PAD_PROGRAM_ORDER.length}] = {
${STYLES.map(style => '    { /* ' + style + ' */\n' + PAD_PROGRAM_ORDER.map(program => {
  const cc = resolvePadChannelCc(program, style);
  return `        { ${cc.cc7}u, ${cc.cc72}u, ${cc.cc74}u, ${cc.cc91}u, ${cc.cc93}u }`;
}).join(',\n') + '\n    }').join(',\n')}
};
static inline const PadChannelCc *resolve_pad_channel_cc(uint8_t program, unsigned style) {
    if (style >= ${STYLES.length}u) return NULL;
    return &PAD_CHANNEL_CC[style][find_pad_program_spec(program) - PAD_PROGRAMS];
}

static inline BassMidiProfile resolve_bass_instrument_c(const GeneratorOptions *o) {
    const BassMidiProfile def = BASS_MIDI_PROFILES[o->groove_form];
    if (o->bass_program == 0u || o->bass_program == def.program) return def;
    for (size_t i = 0; i < ${BASS_PROGRAM_ORDER.length}u; ++i) {
        if (BASS_INSTRUMENT_CATALOG_C[i].program == o->bass_program) return BASS_INSTRUMENT_CATALOG_C[i];
    }
    return def;
}

static inline uint8_t resolve_pad_program(const GeneratorOptions *o) {
    if (o->pad_program != 0u) return o->pad_program;
    bool minor = effective_song_minor(o);
    const PadPoolSpan *pool = &GROOVE_PAD_WHITELIST[o->groove_form][minor ? 1 : 0];
    uint32_t mixed = o->seed ^ 0x50414434u;
    return pool->programs[mixed % pool->count];
}

/* L1 Arranger unified instrument dispatch (Comp / Bass / Drum / PAD).
 * L3 performers consume this resolved struct instead of deciding timbres locally. */
static inline ArrangementInstrumentsC resolve_l1_instruments(const GeneratorOptions *o) {
    const GrooveDrumKitEntry *kit = &GROOVE_DRUM_KITS[drum_kit_index(o)];
    const uint8_t comp_prog = o->comp_program_plus_one != 0u
        ? (uint8_t)((o->comp_program_plus_one - 1u) & 0x7fu)
        : MASTER_GROOVE_CONTRACTS[o->groove_form].piano_program;
    const unsigned d_prog = drum_program(o);
    const uint8_t p_prog = resolve_pad_program(o);
    return (ArrangementInstrumentsC){
        .comp_program = comp_prog,
        .bass = resolve_bass_instrument_c(o),
        .drum_program = (uint8_t)d_prog,
        .drum_timbre = classify_kit_timbre_c(kit, d_prog),
        .pad_program = p_prog,
        .pad_spec = find_pad_program_spec(p_prog),
    };
}

/* The Web writer and this const table use the same kit recipes. A position
 * is a twelfth of a beat, with bit 7 reserved for a native tuplet. */
typedef struct { uint8_t position, piece, velocity, gate_pct; } FillStrokeC;
enum { ${FILL_BANKS.map(name => 'FILL_ROW_' + name.toUpperCase()).join(', ')}, FILL_ROW_COUNT };
enum { FILL_VARIANTS = ${FILL_VARIANTS} };
${cDrumFillTable()}
_Static_assert(sizeof(fill_routes) + sizeof(fill_spans) + sizeof(fill_rows) +
               sizeof(fill_hits) + sizeof(fill_accents) <= 8192u, "drum fill table exceeds 8 KiB");

static inline PatternSpan fill_span(unsigned bank, unsigned variation) {
    const uint16_t packed = fill_spans[bank][variation % FILL_VARIANTS];
    return (PatternSpan){packed >> 4, packed & 15u};
}

static inline FillStrokeC fill_stroke(unsigned index) {
    const uint8_t *hit = fill_hits[fill_rows[index][0]];
    const uint8_t *accent = fill_accents[fill_rows[index][1]];
    return (FillStrokeC){hit[0], hit[1], accent[0], accent[1]};
}

/* Compare audible rhythm and orchestration, irrespective of accents or gates. */
static inline bool same_fill_rhythm(PatternSpan a, PatternSpan b) {
    if (!a.count || a.count != b.count) return false;
    for (size_t i = 0; i < a.count; ++i) {
        const FillStrokeC x = fill_stroke(a.first + i), y = fill_stroke(b.first + i);
        if ((x.position & 127u) != (y.position & 127u) || x.piece != y.piece) return false;
    }
    return true;
}

static inline unsigned fill_row_bank(PlannedDrumFillC fp) {
    switch (fp.mode) {
        case FPM_LIGHT_PICKUP: return FILL_ROW_LIGHT_PICKUP;
        case FPM_STOP_DROP: return FILL_ROW_STOP_DROP;
        case FPM_MICRO_TAIL: return FILL_ROW_MICRO_TAIL;
        case FPM_SECTION_2BEAT: return fp.cut_step == 10 ? FILL_ROW_SECTION_3AND : FILL_ROW_SECTION_2BEAT;
        default: return fp.band_stop ? FILL_ROW_BAND_STOP : FILL_ROW_PHRASE_1BEAT;
    }
}

typedef struct { uint8_t hands[2], feet; } DrumLimbs;

static inline bool is_drum_hat_piece_c(DrumPiece piece) {
    return (piece >= DRUM_CLOSED_HAT && piece <= DRUM_PEDAL_HAT) ||
           piece == DRUM_CRASH || piece == DRUM_CRASH2 || piece == DRUM_REVERSE_CYMBAL ||
           piece == DRUM_SHAKER || piece == DRUM_MARACAS || piece == DRUM_CABASA ||
           piece == DRUM_TAMBOURINE || piece == DRUM_TRIANGLE;
}

static inline bool push_score_drum_hit(WrittenBuffer *written, DrumArray *out, size_t first, int b, int bars, int g,
                                 const GrooveDrumKitEntry *kit, GrooveContract c, const GeneratorOptions *o,
                                 int mode, int in_phrase, bool is_quiet_taper, Mulberry32 *rng, int vel_scale,
                                 const RegularKickGrid *rhythm, DrumLimbs limbs[48], float drop_bound,
                                 DrumPiece piece, float beat_in_bar_raw, float dur, int base_vel,
                                 bool is_fill, bool anchor, bool unwarped) {
    const unsigned pos = (unsigned)lroundf(beat_in_bar_raw * 12.0f);
    if (pos >= 48u) return false;
    const int step = pos < 47u ? (int)(pos + 1u) / 3 : 15;
    if (piece == DRUM_KICK) anchor = pos % 3u == 0u && (rhythm->anchors & (1u << step));
    const uint32_t tick = (uint32_t)b * 1920u + pos * 40u;
    const bool drop = rhythm->release_tick != 0;
    const bool pickup = drop && tick >= rhythm->release_tick;
    if (pickup && (!rhythm->drum_pickup_step || pos < 3u * rhythm->drum_pickup_step)) return true;
    DrumLimbs *at = &limbs[pos];
    if (piece == DRUM_KICK || piece == DRUM_PEDAL_HAT) {
        const uint8_t foot = piece == DRUM_KICK ? 1u : 2u;
        if (at->feet & foot) return true;
        at->feet |= foot;
    } else {
        const uint8_t key = gm_drum_midi_note(piece);
        if (at->hands[0] == key || at->hands[1]) return true;
        at->hands[at->hands[0] != 0] = key;
    }
    const unsigned halves = afe_snare_halves(kit, piece, (unsigned)step, is_fill, base_vel);
    const bool is_hat_role = halves == 0u && (is_drum_hat_piece_c(piece) || ((piece == DRUM_SIDE_STICK || piece == DRUM_BRUSH_SWIRL) && piece == (DrumPiece)kit->top_piece));
    const bool is_ghost_role = halves == 1u;
    int dyn_delta = is_quiet_taper ? (pos >= 36u ? -16 : pos >= 24u ? -8 : 0) : 0;
    if (!is_fill) {
        dyn_delta += PHRASE_BAR_VEL_DELTA_C[in_phrase & 3];
        if (piece == DRUM_CLOSED_HAT || piece == DRUM_PEDAL_HAT) {
            dyn_delta += MOELLER_HAT_DELTA_C[step];
        } else if (piece == DRUM_RIDE) {
            dyn_delta += (g == GROOVE_FORM_JAZZ || g == GROOVE_FORM_JAZZ_BOSSA)
                ? JAZZ_RIDE_DELTA_C[step] : MOELLER_HAT_DELTA_C[step];
        } else if (piece == DRUM_SNARE || piece == DRUM_SIDE_STICK) {
            if (step == 4) dyn_delta -= 2;
            else if (step == 12) dyn_delta += 2;
        } else if (piece == DRUM_KICK) {
            if (step == 0) dyn_delta += 2;
            else if (step == 3 || step == 14 || step == 15) dyn_delta -= 6;
        }
    }

    (void)rng_u32(rng); /* preserve the historical velocity stream */
    const int vel_jitter = ((int)(rng_u32(rng) >> (anchor ? 29 : 28)) + 1) / 2 - (anchor ? 2 : 4);
    const int raw_vel = ((base_vel + dyn_delta) * vel_scale + 500000) / 1000000 + vel_jitter;
    const int max_vel = is_quiet_taper && pos >= 36u ? 82 : 116;
    const int final_vel = CLAMP(raw_vel, is_ghost_role ? 22 : 26, max_vel);
    const unsigned floor_step = pickup ? rhythm->drum_pickup_step : mode == SD_FILL_IN ? rhythm->cut : 0u;
    const uint32_t earliest = (uint32_t)b * 1920u + floor_step * 120u;
    const uint32_t release = drop && !pickup ? rhythm->release_tick : (uint32_t)(b + 1) * 1920u;

    if (written) {
        WrittenAttack *a = written_attack(written, WR_DRUM, NULL);
        if (!a) return false;
        a->start = tick;
        a->end = tick + (uint32_t)lroundf(dur * 480.0f);
        a->midi = gm_drum_midi_note(piece);
        a->velocity = (uint8_t)final_vel;
        a->flags = (uint8_t)((is_fill ? 1u : 0u) | (unwarped ? WR_UNWARPED : 0u));
        a->drum.piece = piece;
        a->drum.onset = tick * 125u;
        a->drum.duration = (uint32_t)lroundf(dur * 60000.0f);
        a->drum.earliest = earliest * 125u;
        a->drum.release = release * 125u;
        a->drum.alignment = halves == 1 ? 3 : halves == 2 ? 1 : is_hat_role ? 2 : 0;
        return true;
    }

    /* Only the host projects score coordinates. A native tuplet inherits
     * the role offset of its downbeat and retains its own exact fraction. */
    const float bpm = o->tempo_bpm > 0 ? CLAMP((float)o->tempo_bpm, 40.0f, 200.0f) : 96.0f;
    const float grid = unwarped ? (float)(pos / 12u) : beat_in_bar_raw;
    DrumEvent hit = { .bar = b + 1, .piece = piece, .velocity = final_vel, .is_fill = is_fill };
    hit.beat_in_bar = round_beat(warp_by_groove_bpm(grid, false, c, bpm) +
        (is_hat_role ? clamp_pocket_beats_by_bpm(c.hat_offset_beats, bpm, 22) :
         clamp_pocket_beats_by_bpm(c.snare_layback_beats, bpm, 18) * halves / 2));
    if (hit.beat_in_bar < 0) hit.beat_in_bar = 0;
    if (unwarped) hit.beat_in_bar = round_beat(hit.beat_in_bar + (float)(pos % 12u) / 12.0f);
    hit.start_beat = round_beat(b * 4 + hit.beat_in_bar);
    if (floor_step) hit.start_beat = fmax(hit.start_beat,
        round_beat(warp_by_groove_bpm(earliest / 480.0f, false, c, bpm)));
    if (hit.start_beat > bars * 4 - 0.04f) hit.start_beat = round_beat(bars * 4 - 0.04f);
    hit.beat_in_bar = round_beat(hit.start_beat - b * 4);
    hit.duration_beats = round_beat(dur);
    const float bound = drop && !pickup ? drop_bound : 4.0f;
    if (hit.beat_in_bar + hit.duration_beats > bound)
        hit.duration_beats = round_beat(bound - hit.beat_in_bar);
    if (!drum_array_push(out, hit)) {
        out->count = first;
        return false;
    }
    return true;
}

static inline bool drum_span_has(const DrumStroke *rows, size_t count, DrumPiece piece, uint8_t step) {
    for (size_t i = 0; i < count; ++i)
        if (rows[i].piece == piece && rows[i].step == step) return true;
    return false;
}

typedef enum { MF_NONE, MF_BARK, MF_KICK, MF_WHISPER, MF_BREATH } MicroFillC;
static inline MicroFillC choose_micro_fill_c(uint32_t hash, unsigned bark, unsigned kick,
                                            unsigned whisper, unsigned breath) {
    unsigned rate = bark > kick ? bark : kick;
    if (whisper > rate) rate = whisper;
    if (breath > rate) rate = breath;
    if (hash % 100u >= rate) return MF_NONE;
    const unsigned slot = (hash >> 8) % (bark + kick + whisper + breath);
    if (slot < bark) return MF_BARK;
    if (slot < bark + kick) return MF_KICK;
    if (slot < bark + kick + whisper) return MF_WHISPER;
    return MF_BREATH;
}

/* Zero-initialize once per song. Cursors are absolute, independent of the
 * prefix already sent to the host. Commit only after every push succeeds. */
typedef struct {
    size_t chord;
    Mulberry32 rng;
    float chord_end;
    int next_bar;
    bool prev_ended_oh;
    PatternSpan last_fill;
} DrumWriteState;

static inline void finish_drum_range(DrumArray *out, size_t first, size_t gate_first, int bars,
                                     const GeneratorOptions *o) {
    /* The retained tail is ordered but may overlap a humanized first hit. */
    for (size_t i = first; i < out->count; ++i) {
        DrumEvent hit = out->items[i];
        size_t j = i;
        while (j > gate_first && out->items[j - 1].start_beat > hit.start_beat) {
            out->items[j] = out->items[j - 1];
            --j;
        }
        out->items[j] = hit;
    }
    const int step = transport_step_ticks((float)o->tempo_bpm);
    size_t written = gate_first, last[128] = {0};
    for (size_t i = gate_first; i < out->count; ++i) {
        DrumEvent hit = out->items[i];
        int key = gm_drum_midi_note(hit.piece);
        hit.duration_beats = fmin(hit.duration_beats, bars * 4 - hit.start_beat);
        const long on = lround(hit.start_beat * 480);
        if (lround((hit.start_beat + hit.duration_beats) * 480) - on < step) continue;
        if (last[key]) {
            DrumEvent *prev = &out->items[last[key] - 1];
            const long gap = retrigger_gap_ticks(on - lround(prev->start_beat * 480), step, 12);
            if (!gap) {
                prev->velocity = CLAMP(hit.velocity, prev->velocity, 127);
                prev->duration_beats =
                    fmax(prev->duration_beats, hit.start_beat + hit.duration_beats - prev->start_beat);
                continue;
            }
            prev->duration_beats = fmin(prev->duration_beats, (on - gap) / 480.0 - prev->start_beat);
        }
        out->items[written++] = hit;
        last[key] = written;
    }
    out->count = written;
}

static inline bool render_drum_range(const ChordArray *chords, int bars, const GeneratorOptions *o,
                                     const MasterClockBus *clock, DrumArray *out, DrumWriteState *state,
                                     int end_bar, size_t gate_first, WrittenBuffer *written) {
    if (end_bar < state->next_bar || end_bar > bars) return false;
    if (end_bar == state->next_bar) return true;
    if (!o->drums_enabled) { state->next_bar = end_bar; return true; }
    const int g = o->groove_form;
    const bool assembled = is_assembled_song(o);
    const uint32_t drum_seed = (o->seed ^ 0x4452554du);
    const uint32_t rng_init = drum_seed ^ 0x56324452u;
    Mulberry32 rng = state->next_bar ? state->rng : (Mulberry32){ rng_init ? rng_init : 0x4452554du };
    size_t first = out->count, ch = state->chord;
    int cycles = chords && chords->count ? chords->items[chords->count - 1].cycle_index + 1 : 1;
    float next = state->next_bar ? state->chord_end :
                 chords && chords->count ? (float)chords->items[0].duration_beats : 0;
    GrooveContract c = clock->contract;
    const uint32_t light_mask = ${LIGHT_PIECES.map(p => '(1u << '+PIECE_TO_C_ENUM[p]+')').join(' | ')};
    bool prev_ended_oh = state->prev_ended_oh;
    PatternSpan last_fill = state->last_fill;
    int kidx = drum_kit_index(o);
    const GrooveDrumKitEntry *kit = &GROOVE_DRUM_KITS[kidx];
    const ArrangementInstrumentsC inst = resolve_l1_instruments(o);
    const unsigned active_prog = inst.drum_program;
    KitTimbreFamilyC timbre = inst.drum_timbre;
    const DrumTouch *touch = &DRUM_TOUCH[g];
    const int kick_velocity = timbre == KTF_BRUSH ? touch->brush_kick : touch->kick;
    const int lift = kit->top_piece == DRUM_CLOSED_HAT && kit->snare_piece == DRUM_SNARE ? touch->lift : TOP_WRITTEN;
    const int kick_cap = timbre == KTF_BRUSH ? 68 : timbre == KTF_JAZZ_KIT ? 74 : 96;
    const DrumPiece soft_snare = timbre == KTF_BRUSH ? DRUM_BRUSH_TAP :
        (timbre == KTF_RIM_ACOUSTIC || timbre == KTF_ELECTRO) ? DRUM_SIDE_STICK : DRUM_GHOST_SNARE;

    #define PUSH_HIT(pc, bt, du, vl, fl, an, uw) \
        if (!push_score_drum_hit(written, out, first, b, bars, g, kit, c, o, mode, in_phrase, is_quiet_taper, &rng, vel_scale, &rhythm, limbs, drop_bound, (pc), (bt), (du), (vl), (fl), (an), (uw))) return false

    for (int b = state->next_bar; b < end_bar; ++b) {
        while (chords && ch + 1 < chords->count && next <= b * 4)
            next += (float)chords->items[++ch].duration_beats;
        const ChordSpec *slot = chords && ch < chords->count ? &chords->items[ch] : NULL;
        const int mode = assembled && slot ? slot->directive.drum : SD_GROOVE;
        if (assembled && mode == SD_TACET) { prev_ended_oh = false; continue; }
        int cycle = chords && chords->count ? chords->items[ch].cycle_index : 0;
        const float energy = (float)(chords && chords->count && chords->items[ch].section_energy > 0 ?
                        chords->items[ch].section_energy : phrase_energy(b * 4, cycle, cycles, bars));
        const int vel_scale = 780000 + (int)lroundf(energy * 10000.0f) * 28;
        DrumLimbs limbs[48] = {0};
        const RegularKickGrid rhythm = slot && slot->planned_bar == b+1 ? slot->rhythm :
            regular_kick_grid(chords, bars, b, o, mode);
        const int in_sec = rhythm.bar_in_sec, in_phrase = in_sec % 4;
        const float drop_bound = !written && mode == SD_DRUM_DROP && rhythm.release_tick ?
            (float)round_beat(warp_by_groove_bpm((rhythm.release_tick % 1920u) / 480.0f, false, c, o->tempo_bpm)) : 4.0f;
        PlannedDrumFillC fp = { rhythm.variation, rhythm.cut, rhythm.fill_mode, rhythm.band_stop, rhythm.cue };
        bool is_drive = mode == SD_DRIVE && fp.mode != FPM_QUIET_TAPER;
        bool is_climax = is_drive && energy >= 0.90f;
        bool is_quiet_taper = fp.mode == FPM_QUIET_TAPER;
        bool has_active_fill = fp.mode != FPM_NONE && fp.mode != FPM_QUIET_TAPER;
        int fill_cut_step = has_active_fill ? (int)fp.cut_step : 16;

        const RegularKickGrid prev = b ? regular_kick_grid(chords, bars, b-1, o, -1) : (RegularKickGrid){0};
        const bool prev_was_big_fill = prev.kind == 2u || prev.release_tick;
        const bool needs_entry_accent = mode != SD_FILL_IN && mode != SD_STRIPPED &&
            ((assembled && slot && slot->directive.entry) || prev_was_big_fill);
        bool fired_crash0 = false, bar_has_hat0 = false, bar_ended_oh = false;

        if (needs_entry_accent) {
            if (g == GROOVE_FORM_POP || g == GROOVE_FORM_POP_16TH_BALLAD) {
                DrumPiece cp = is_climax ? DRUM_CRASH2 : DRUM_CRASH;
                PUSH_HIT(cp, 0.0f, is_drive ? 1.55f : 1.25f, is_drive ? 88 : 76, false, true, false);
                fired_crash0 = true;
            } else if (g == GROOVE_FORM_RNB || g == GROOVE_FORM_RNB_HALFTIME) {
                if (timbre == KTF_BRUSH) {
                    if (is_drive) { PUSH_HIT(DRUM_CRASH2, 0.0f, 1.25f, 62, false, true, false); fired_crash0 = true; }
                } else if (is_drive || prev_was_big_fill) {
                    PUSH_HIT(DRUM_CRASH, 0.0f, 1.25f, is_drive ? 76 : 68, false, true, false);
                    fired_crash0 = true;
                }
            } else if (g == GROOVE_FORM_PIANOSONG_CINEMATIC) {
                PUSH_HIT(DRUM_CRASH2, 0.0f, 1.75f, is_drive ? 74 : 64, false, true, false);
                fired_crash0 = true;
            } else if (g == GROOVE_FORM_PIANOSONG && is_drive) {
                PUSH_HIT(timbre == KTF_BRUSH ? DRUM_TRIANGLE : DRUM_CRASH2, 0.0f, 1.35f, 54, false, true, false);
                fired_crash0 = true;
            } else if (g == GROOVE_FORM_JAZZ) {
                if (timbre == KTF_JAZZ_KIT && (is_drive || prev_was_big_fill)) {
                    PUSH_HIT(DRUM_CRASH, 0.0f, 1.15f, is_drive ? 72 : 64, false, true, false);
                    fired_crash0 = true;
                } else if (timbre == KTF_BRUSH && is_drive) {
                    PUSH_HIT(DRUM_OPEN_HAT, 0.0f, 0.40f, 64, false, true, false);
                    fired_crash0 = true;
                }
            } else if ((g == GROOVE_FORM_BOOMBAP || g == GROOVE_FORM_LOFI_HALFTIME) && (is_drive || prev_was_big_fill)) {
                if (kit->top_piece == DRUM_CLOSED_HAT) {
                    PUSH_HIT(DRUM_OPEN_HAT, 0.0f, 0.36f, 58, false, true, false);
                    fired_crash0 = true;
                }
            }
        }

        PatternSpan regular = drum_spans[kidx * 2 + rhythm.even];
        const DrumStroke *reg_rows = drum_rows + regular.first;
        const bool ride = is_drive && (lift == TOP_RIDE || (lift == TOP_BUILD && is_climax));
        const bool eighths = lift == TOP_BUILD && (mode == SD_STRIPPED || ride);
        bool is_pop_rnb = (g >= GROOVE_FORM_RNB && g <= GROOVE_FORM_POP_16TH_BALLAD);
        uint32_t mid_hash = drum_det_hash_c(drum_seed, b, 71);
        const bool can_micro_fill = rhythm.allow_micro_fill;
        const bool use_tambourine = can_micro_fill && is_climax && (g == GROOVE_FORM_POP || g == GROOVE_FORM_POP_16TH_BALLAD);
        const bool use_shaker = can_micro_fill && is_climax && g == GROOVE_FORM_RNB;
        bool is_bar2or6 = in_phrase == 1;
        #define OCC_KS(st) ((((rhythm.kicks | kit->snare_mask) & (1u << (st))) != 0u) || \
            drum_span_has(reg_rows, regular.count, DRUM_GHOST_SNARE, (st)) || \
            drum_span_has(reg_rows, regular.count, DRUM_SIDE_STICK, (st)) || \
            drum_span_has(reg_rows, regular.count, DRUM_BRUSH_TAP, (st)))
        const bool is_lofi = g == GROOVE_FORM_BOOMBAP || g == GROOVE_FORM_LOFI_HALFTIME;
        const bool bark = kit->top_piece == DRUM_CLOSED_HAT &&
            !drum_span_has(reg_rows, regular.count, DRUM_OPEN_HAT, 14) &&
            ((is_pop_rnb && (is_bar2or6 || (is_climax && b % 2 == 0))) || (is_lofi && is_drive && in_sec == 5));
        const bool kick = is_bar2or6 && (is_lofi || is_pop_rnb) && !OCC_KS(15);
        const bool whisper = kick && in_sec == 5 && is_pop_rnb && g != GROOVE_FORM_RNB_HALFTIME && !OCC_KS(14);
        const bool breath = is_lofi && kit->top_piece == DRUM_CLOSED_HAT && (is_bar2or6 || in_phrase == 2);
        const MicroFillC gesture = can_micro_fill ? choose_micro_fill_c(mid_hash,
            bark ? (is_lofi ? ${MICRO_FILL_WEIGHTS.lofiBark}u : ${MICRO_FILL_WEIGHTS.bark}u) : 0u,
            kick ? ${MICRO_FILL_WEIGHTS.kick}u : 0u, whisper ? ${MICRO_FILL_WEIGHTS.whisper}u : 0u,
            breath ? ${MICRO_FILL_WEIGHTS.breath}u : 0u) : MF_NONE;
        const int lofi_skip_step = gesture == MF_BREATH ?
            (drum_span_has(reg_rows, regular.count, DRUM_CLOSED_HAT, 14) && (mid_hash & 0x1000000u) ? 14 : 10) : -1;

        for (size_t i = 0; i < regular.count; ++i) {
            DrumStroke h = reg_rows[i];
            if (mode == SD_FILL_IN) continue;
            if (has_active_fill && h.step >= fill_cut_step) continue;
            if (h.piece == DRUM_KICK && !(rhythm.kicks & (1u << h.step))) continue;
            DrumPiece piece = (DrumPiece)h.piece;
            int vel = h.velocity;
            if (eighths && (h.step & 1u) && piece == DRUM_CLOSED_HAT) continue;
            if (ride && piece == DRUM_CLOSED_HAT) {
                piece = DRUM_RIDE;
                vel = vel + 3 > 108 ? 108 : vel + 3;
            }
            if ((use_tambourine || use_shaker) && (h.step == 4 || h.step == 12) &&
                (piece == DRUM_CLOSED_HAT || piece == DRUM_RIDE)) continue;
            if (fired_crash0 && h.step == 0 && (piece == DRUM_CLOSED_HAT || piece == DRUM_RIDE || piece == DRUM_OPEN_HAT)) continue;
            if (mode == SD_STRIPPED) {
                if (eighths && piece == DRUM_OPEN_HAT) piece = DRUM_CLOSED_HAT;
                bool stripped_rim = is_pop_rnb && (piece == DRUM_SNARE || piece == DRUM_CLAP) &&
                    (h.step == 4 || h.step == 12 || (g == GROOVE_FORM_RNB_HALFTIME && h.step == 8)) &&
                    !drum_span_has(reg_rows, regular.count, DRUM_SIDE_STICK, h.step);
                if (stripped_rim) {
                    piece = DRUM_SIDE_STICK;
                    vel = vel - 16 < 46 ? 46 : vel - 16;
                } else if (!(light_mask & (1u << piece))) {
                    continue;
                }
            }
            if (is_quiet_taper && h.step >= 12 && piece == DRUM_OPEN_HAT) piece = DRUM_CLOSED_HAT;
            bool is_afe_ghost = ((kit->ghost_mask & ~kit->snare_mask & (1u << h.step)) != 0u) && piece == (DrumPiece)kit->ghost_piece;
            if (rhythm.drum_sparse && (is_afe_ghost || piece == DRUM_GHOST_SNARE || piece == DRUM_CLAP || piece == DRUM_TAMBOURINE)) continue;
            if (!is_quiet_taper && is_afe_ghost && timbre == KTF_FULL_ACOUSTIC) {
                if (can_micro_fill && (drum_det_hash_c(drum_seed, b, 103 + h.step) % 100u) >= 78u) continue;
                piece = DRUM_GHOST_SNARE;
                vel = 32 + (int)(drum_det_hash_c(drum_seed, b, 131 + h.step) % 10u);
            }
            if ((int)h.step == lofi_skip_step && piece == DRUM_CLOSED_HAT) continue;
            if (is_drive) {
                if (g == GROOVE_FORM_JAZZ && (b % 2 == 0) && h.step == 4 && piece == DRUM_RIDE) {
                    piece = DRUM_RIDE_BELL;
                    vel = vel + 4 > 104 ? 104 : vel + 4;
                }
                if ((g == GROOVE_FORM_BOOMBAP || g == GROOVE_FORM_LOFI_HALFTIME || g == GROOVE_FORM_RNB || g == GROOVE_FORM_RNB_HALFTIME) &&
                    piece == DRUM_KICK && h.step == 0) {
                    vel = vel + 4 > 114 ? 114 : vel + 4;
                }
            }
            if (piece == DRUM_KICK) vel = (vel * kick_velocity + 50) / 100;
            if (gesture == MF_BARK && h.step == 14 && (piece == DRUM_CLOSED_HAT || piece == DRUM_RIDE)) continue;
            if (h.step == 0 && (piece == DRUM_CLOSED_HAT || piece == DRUM_PEDAL_HAT)) bar_has_hat0 = true;
            if (piece == DRUM_OPEN_HAT && h.step >= 12) bar_ended_oh = true;
            PUSH_HIT(piece, h.step * 0.25f, h.gate, vel, false, false, false);
        }

        if (mode == SD_STRIPPED) {
            if (rhythm.kicks & 1u) { PUSH_HIT(DRUM_KICK, 0.0f, 0.32f, touch->stripped[0], false, false, false); }
            if (rhythm.kicks & (1u << 8)) { PUSH_HIT(DRUM_KICK, 2.0f, 0.28f, touch->stripped[1], false, false, false); }
        }

        if (prev_ended_oh && mode != SD_FILL_IN && !bar_has_hat0 && !fired_crash0) {
            PUSH_HIT(DRUM_PEDAL_HAT, 0.0f, 0.14f, 28, false, true, false);
        }

        if (can_micro_fill) {
            if (gesture == MF_BARK) {
                int oh_vel = (g == GROOVE_FORM_POP || g == GROOVE_FORM_POP_16TH_BALLAD) ? 62 : 56;
                PUSH_HIT(DRUM_OPEN_HAT, 3.5f, 0.30f, oh_vel, false, false, false);
                bar_ended_oh = true;
            }

            if (timbre == KTF_FULL_ACOUSTIC) {
                uint32_t gh = drum_det_hash_c(drum_seed, b, 157);
                if (g == GROOVE_FORM_BOOMBAP || g == GROOVE_FORM_RNB) {
                    if (in_phrase == 1 && !OCC_KS(7)) { PUSH_HIT(DRUM_GHOST_SNARE, 1.75f, 0.14f, 32 + (int)(gh % 8u), false, false, false); }
                    else if (in_phrase == 2 && !OCC_KS(9) && (gh % 100u) < 65u) { PUSH_HIT(DRUM_GHOST_SNARE, 2.25f, 0.14f, 30 + (int)(gh % 8u), false, false, false); }
                    else if (in_phrase == 0 && !OCC_KS(15) && (gh % 100u) < 40u) { PUSH_HIT(DRUM_GHOST_SNARE, 3.75f, 0.14f, 30 + (int)(gh % 8u), false, false, false); }
                    if (in_sec == 5 && !OCC_KS(11) && (gh % 100u) < 55u) { PUSH_HIT(DRUM_GHOST_SNARE, 2.75f, 0.14f, 32 + (int)((gh >> 3) % 7u), false, false, false); }
                } else if (g == GROOVE_FORM_LOFI_HALFTIME || g == GROOVE_FORM_RNB_HALFTIME) {
                    if (in_phrase == 1 && !OCC_KS(7) && (gh % 100u) < 70u) { PUSH_HIT(DRUM_GHOST_SNARE, 1.75f, 0.14f, 30 + (int)(gh % 8u), false, false, false); }
                    else if (in_phrase == 2 && !OCC_KS(11) && (gh % 100u) < 60u) { PUSH_HIT(DRUM_GHOST_SNARE, 2.75f, 0.14f, 29 + (int)(gh % 7u), false, false, false); }
                } else if (g == GROOVE_FORM_POP || g == GROOVE_FORM_POP_16TH_BALLAD) {
                    if (in_phrase == 1 && !OCC_KS(7) && (gh % 100u) < 55u) { PUSH_HIT(DRUM_GHOST_SNARE, 1.75f, 0.13f, 30 + (int)(gh % 7u), false, false, false); }
                    else if (in_phrase == 2 && !OCC_KS(9) && (gh % 100u) < 50u) { PUSH_HIT(DRUM_GHOST_SNARE, 2.25f, 0.13f, 29 + (int)(gh % 7u), false, false, false); }
                }
            } else if ((timbre == KTF_RIM_ACOUSTIC || timbre == KTF_ELECTRO) &&
                       (g == GROOVE_FORM_BOOMBAP || g == GROOVE_FORM_LOFI_HALFTIME || g == GROOVE_FORM_RNB || g == GROOVE_FORM_POP)) {
                uint32_t gh = drum_det_hash_c(drum_seed, b, 173);
                if (in_phrase == 1 && !OCC_KS(7) && (gh % 100u) < 55u) {
                    PUSH_HIT(DRUM_SIDE_STICK, 1.75f, 0.13f, 34 + (int)(gh % 7u), false, false, false);
                } else if (g == GROOVE_FORM_LOFI_HALFTIME && in_phrase == 2 && !OCC_KS(11) && (gh % 100u) < 50u) {
                    PUSH_HIT(DRUM_SIDE_STICK, 2.75f, 0.13f, 33 + (int)(gh % 6u), false, false, false);
                }
            }

            if (gesture == MF_KICK) {
                PUSH_HIT(DRUM_KICK, 3.75f, 0.20f, 74 < kick_cap ? 74 : kick_cap, true, false, false);
            } else if (gesture == MF_WHISPER) {
                PUSH_HIT(soft_snare, 3.5f, 0.14f, 38, true, false, false);
                PUSH_HIT(DRUM_KICK, 3.75f, 0.18f, 76 < kick_cap ? 76 : kick_cap, true, false, false);
            }
            if (g == GROOVE_FORM_JAZZ || g == GROOVE_FORM_JAZZ_BOSSA) {
                uint32_t jh = drum_det_hash_c(drum_seed, b, 211);
                unsigned cell = jh % 6u;
                DrumPiece cv = timbre == KTF_BRUSH ? DRUM_BRUSH_TAP : DRUM_SNARE;
                int cvel = timbre == KTF_BRUSH ? 48 : 54;
                #define HAS_JZ(st) (drum_span_has(reg_rows, regular.count, cv, (st)) || drum_span_has(reg_rows, regular.count, DRUM_SIDE_STICK, (st)))
                if (cell == 0u && !HAS_JZ(6)) { PUSH_HIT(cv, 1.5f, 0.16f, cvel, false, false, false); }
                else if (cell == 1u && !HAS_JZ(14)) { PUSH_HIT(cv, 3.5f, 0.18f, cvel + 4, false, false, false); }
                else if (cell == 2u) {
                    if (!HAS_JZ(6)) { PUSH_HIT(cv, 1.5f, 0.15f, cvel - 4, false, false, false); }
                    if (!HAS_JZ(14)) { PUSH_HIT(cv, 3.5f, 0.18f, cvel + 4, false, false, false); }
                } else if (cell == 3u && !HAS_JZ(10)) {
                    PUSH_HIT(cv, 2.5f, 0.16f, cvel, false, false, false);
                    if (is_bar2or6 && !(rhythm.kicks & (1u << 14))) { PUSH_HIT(DRUM_KICK, 3.5f, 0.22f, 58, true, false, false); }
                } else if (cell == 4u && is_bar2or6 && !(rhythm.kicks & (1u << 14))) {
                    PUSH_HIT(DRUM_KICK, 3.5f, 0.22f, 60, true, false, false);
                }
                if (g == GROOVE_FORM_JAZZ && kit->top_piece == DRUM_RIDE && !drum_span_has(reg_rows, regular.count, DRUM_RIDE, 10) && (jh % 5u == 0u)) {
                    PUSH_HIT(DRUM_RIDE, 2.5f, 0.16f, 56, false, false, false);
                }
                #undef HAS_JZ
            }
            if (is_drive) {
                if (use_tambourine) {
                    if (!drum_span_has(reg_rows, regular.count, DRUM_TAMBOURINE, 4)) { PUSH_HIT(DRUM_TAMBOURINE, 1.0f, 0.20f, 52, false, false, false); }
                    if (!drum_span_has(reg_rows, regular.count, DRUM_TAMBOURINE, 12)) { PUSH_HIT(DRUM_TAMBOURINE, 3.0f, 0.20f, 54, false, false, false); }
                }
                if (use_shaker) {
                    static const int sh_steps[4] = {0, 4, 8, 12};
                    for (int si = 0; si < 4; ++si) {
                        PUSH_HIT(DRUM_SHAKER, sh_steps[si] * 0.25f, 0.16f, (sh_steps[si] % 8 == 0) ? 44 : 38, false, false, false);
                    }
                }
                if (g == GROOVE_FORM_PIANOSONG && in_phrase == 0 && !fired_crash0) {
                    if (kit->id == 16u) { PUSH_HIT(DRUM_TOM_LOW, 0.0f, 0.45f, 54, false, true, false); }
                    else if (kit->id == 17u) { PUSH_HIT(DRUM_TRIANGLE, 0.0f, 0.60f, 46, false, true, false); }
                }
            }
            #undef OCC_KS
        }

        if (has_active_fill) {
            const bool entry_kick = (rhythm.kicks & (1u << fill_cut_step)) != 0;
            const unsigned bank = fill_routes[kidx][timbre][fill_row_bank(fp)];
            PatternSpan span = fill_span(bank, fp.variation);
            for (unsigned i = 1; i < FILL_VARIANTS && same_fill_rhythm(span, last_fill); ++i)
                span = fill_span(bank, fp.variation + i);
            last_fill = span;
            if (mode == SD_FILL_IN && entry_kick) {
                bool has_kick = false;
                for (size_t i = 0; i < span.count; ++i) {
                    const FillStrokeC s = fill_stroke(span.first + i);
                    if (s.piece == DRUM_KICK && (s.position & 127u) == fp.cut_step * 3u) has_kick = true;
                }
                if (!has_kick) { PUSH_HIT(DRUM_KICK, fp.cut_step * 0.25f, 0.24f, 82 < kick_cap ? 82 : kick_cap, true, false, false); }
            }
            for (size_t i = 0; i < span.count; ++i) {
                const FillStrokeC s = fill_stroke(span.first + i);
                const unsigned pos = s.position & 127u;
                if (pos < fp.cut_step * 3u) continue;
                const bool at_entry = pos == fp.cut_step * 3u;
                if (at_entry && s.piece == DRUM_KICK && (mode == SD_FILL_IN || mode == SD_DRUM_DROP) && !entry_kick) continue;
                if (mode == SD_DRUM_DROP && !rhythm.drum_pickup_step && (uint32_t)b*1920u + pos*40u >= rhythm.release_tick) continue;
                if (s.piece == DRUM_OPEN_HAT && pos >= 36u) bar_ended_oh = true;
                PUSH_HIT((DrumPiece)s.piece, (float)pos / 12.0f, s.gate_pct / 100.0f, s.velocity,
                         true, mode == SD_DRUM_DROP && at_entry, (s.position & 128u) != 0u);
            }
            if (fp.mode == FPM_SECTION_2BEAT && kit->id == 13u && active_prog == 24u && rhythm.allow_swell) {
                PUSH_HIT(DRUM_REVERSE_CYMBAL, 3.0f, 1.0f, 82, true, true, false);
            }
        }
        prev_ended_oh = bar_ended_oh;
    }
    #undef PUSH_HIT
    if (!written) finish_drum_range(out, first, gate_first, bars, o);
    *state = (DrumWriteState){ .chord = ch, .rng = rng, .chord_end = next,
                               .next_bar = end_bar, .prev_ended_oh = prev_ended_oh,
                               .last_fill = last_fill };
    return true;
}

static inline bool render_drum_until(const ChordArray *chords, int bars, const GeneratorOptions *o,
                                     const MasterClockBus *clock, DrumArray *out,
                                     DrumWriteState *state, int end_bar) {
    return out->fixed_capacity && render_drum_range(chords, bars, o, clock, out, state, end_bar, 0, NULL);
}

static inline bool render_drum_score(const ChordArray *chords, int bars, const GeneratorOptions *o,
                                     const MasterClockBus *clock, DrumArray *out) {
    DrumWriteState state = {0};
    return render_drum_range(chords, bars, o, clock, out, &state, bars, out->count, NULL);
}

/* Preserve the actual L3 bass interval for consumers on the straight grid.
 * Round both endpoints separately, including the jazz 0.67-beat ghost. */
static inline void bass_grid_gate(PianoNoteEvent *note, float start, float gate, float limit) {
    const int on = (int)lroundf(start * 480);
    const int off = (int)lroundf(fminf(start + gate, limit) * 480);
    note->grid_tick = (uint32_t)on;
    note->grid_duration = off > on ? (uint32_t)(off - on) : 0u;
}

typedef struct {
    size_t next_slot;
    Mulberry32 rng;
    float score_start;
    int prev_root;
    int prev_walk_pitch;
} BassWriteState;

/* Check both sides of the landing, respecting each instrument's register. */
static inline int nearest_approach(int fallback, int previous, int target, unsigned scale,
                                   unsigned avoid, bool jazz_walk, int max_distance) {
    const int near_side = target >= previous ? -1 : 1;
    for (int distance = 1; distance <= max_distance; ++distance) {
        const unsigned allowed = (jazz_walk && distance == 1 ? 0xfffu : scale) & ~avoid;
        for (int side = 0; side < 2; ++side) {
            const int m = target + (side ? -near_side : near_side) * distance;
            if (m < 33 || m > (jazz_walk ? 55 : 47) || m == previous || abs(m - previous) >= 12) continue;
            if (allowed & (1u << pc12(m))) return m;
        }
    }
    return fallback;
}

static inline bool apply_bass_range(const ChordArray *score, int bars, const GeneratorOptions *o,
                                    const MasterClockBus *clock, NoteArray *out, BassWriteState *state,
                                    size_t end_slot, size_t gate_first, WrittenBuffer *page) {
    if (end_slot < state->next_slot || end_slot > score->count) return false;
    if (end_slot == state->next_slot) return true;
    size_t first = out->count;
    int g = o->groove_form;
    const BassRegister reg = clock->contract.bass_register;
    const int first_root = nearest_pitch(o->key_root_pc + score->items[0].rel_bass, reg, reg.lo + 5 < 41 ? reg.lo + 5 : 41);
    int prev_root = state->next_slot ? state->prev_root : first_root;
    int prev_walk_pitch = state->next_slot ? state->prev_walk_pitch : prev_root;
    int cycles = score->items[score->count - 1].cycle_index + 1;
    float score_start = state->score_start;
    Mulberry32 rng = state->next_slot ? state->rng : instrument_rng(o->seed, 0x42415353u);
    const uint32_t bass_seed = (o->seed ^ 0x42415353u);
    const int bass_pidx = resolve_bass_pattern_index_c(g, bass_seed);
    GrooveContract c = clock->contract;
    int variant = o->drum_kit_variant == 1, bank = KICK_BASS_BANK[g];
    const bool assembled = is_assembled_song(o);
    const GrooveDrumKitEntry *kit = &GROOVE_DRUM_KITS[drum_kit_index(o)];
    for (size_t i = state->next_slot; i < end_slot; ++i) {
        const ChordSpec *ch = &score->items[i], *next = &score->items[(i + 1) % score->count];
        double dur = ch->duration_beats, start = score_start;
        score_start += (float)dur;
        double energy = ch->section_energy > 0 ? ch->section_energy : phrase_energy(start, ch->cycle_index, cycles, bars);
        if (!ch->bass_planned) continue;
        const int mode = assembled ? ch->directive.drum : -1;
        const bool bass_sparse = assembled ? (ch->directive.parts & ARR_BASS_SPARSE) != 0 : o->simple_texture;
        const bool drum_playing = o->drums_enabled && mode != SD_TACET;
        const bool follow_kit = drum_playing && bank >= 0;
        const bool is_fill_in = ch->rhythm.bass_entry_tick != 0u;
        const bool forced = is_fill_in || ch->attack_once;
        const bool approach = !forced && !bass_sparse && ch->directive.approach && dur >= 1;
        const bool stripped = !approach && mode == SD_STRIPPED;
        const bool restrike = stripped && fmod(start,4) != 0 && i && ch->rel_bass == score->items[i-1].rel_bass;
        if (restrike && !ch->split_seam) continue;
        const float bass_grid = (float)start + ch->bass_shift_ticks / 480.0f;
        const float next_grid = chord_change_grid(score, i + 1, score_start, o, c);
        const float end = score_start + (i + 1 < score->count ? next->bass_shift_ticks / 480.0f : 0.0f);
        const float floor_beat = page ? bass_grid : warp_by_groove_bpm(bass_grid, false, c, o->tempo_bpm);
        float entry = bass_grid;
        int rhythm_bar = (int)(entry / 4);
        RegularKickGrid rhythm = regular_kick_grid(score, bars, rhythm_bar, o, mode);
        if (rhythm.solo & beat_bit((float)entry)) entry += 0.5f;
        double pickup_limit = fmin(end,next_grid);
        float grid_limit = (float)pickup_limit;
        const double change = pickup_limit;
        double cut_at = INFINITY;
        double end_beat = page ? change : round_beat(warp_by_groove_bpm(change, false, c, o->tempo_bpm));
        if (mode >= 0) {
            double bar_start = floor(start / 4)*4;
            const float cut = ch->rhythm.release_tick ? ch->rhythm.release_tick / 480.0f : (float)bar_start + 4.0f;
            cut_at = cut;
            grid_limit = fminf(grid_limit, cut);
            end_beat = fmin(end_beat, page ? cut : round_beat(warp_by_groove_bpm(cut, false, c, o->tempo_bpm)));
        }
        if (ch->backing_rest_bar && !ch->rhythm.release_tick) {
            int base = (ch->backing_rest_bar - 1) * 4;
            pickup_limit = fmin(pickup_limit, base + 2.95);
            cut_at = fmin(cut_at, base + 2.96);
            grid_limit = fminf(grid_limit, base + 2.96f);
            end_beat = fmin(end_beat, page ? cut_at : round_beat(warp_by_groove_bpm(cut_at, false, c, o->tempo_bpm)));
        }
        int root = line_bass_midi(score,i,o->key_root_pc,reg);
        if (!root) root = nearest_pitch(o->key_root_pc + ch->rel_bass, reg, prev_root);
        int next_root = line_bass_midi(score,(i+1)%score->count,o->key_root_pc,reg);
        if (!next_root) next_root = i + 1 == score->count ? first_root :
            nearest_pitch(o->key_root_pc + next->rel_bass, reg, root);
        int chord_root = o->key_root_pc + ch->rel_root;
        int third_iv = has_iv(ch, 3) ? 3 : has_iv(ch, 4) ? 4 : has_iv(ch, 5) ? 5 : 2;
        bool has_dim5 = has_iv(ch, 6); /* 18 = #11 */
        bool has_p5   = has_iv(ch, 7) || has_iv(ch, 19);
        bool has_aug5 = has_iv(ch, 8) || has_iv(ch, 20);
        int fifth_iv = (!has_p5 && has_dim5) ? 6 : (!has_p5 && has_aug5) ? 8 : has_aug5 ? (has_iv(ch, 10) ? 10 : 8) : 7;
        int third_pc = pc12(chord_root + third_iv);
        bool jazz = g == GROOVE_FORM_JAZZ || g == GROOVE_FORM_JAZZ_BOSSA;
        bool altered = !jazz && (has_aug5 || (!has_p5 && has_dim5));
        int answer_iv = altered ? (has_iv(ch,10) ? 10 : 0) : jazz ? fifth_iv : 7;
        int fifth = altered && !answer_iv ? root : chord_tone_above(chord_root + answer_iv, root, g == GROOVE_FORM_JAZZ ? 50 : 47);
        unsigned scale = chord_absolute_scale(ch,o);
        unsigned avoid_mask = bass_approach_avoid_mask(ch, o);
        unsigned slot_avoid = host_chord_avoid(ch->quality_id, pc12(chord_root));
        unsigned strict_avoid = (avoid_mask | slot_avoid) & ~(1u << pc12(o->key_root_pc + ch->rel_bass));
        unsigned rel_chord_mask = 1u;
        for (size_t ivk = 0; ivk < ch->interval_count; ++ivk) rel_chord_mask |= 1u << pc12(ch->intervals[ivk]);
        unsigned effective_scale = scale | rotate_mask12(rel_chord_mask, chord_root);
        unsigned safe_scale = effective_scale & ~strict_avoid;
        int safe_fifth = ((strict_avoid & (1u << pc12(fifth))) || !(effective_scale & (1u << pc12(fifth)))) ? root : fifth;
        const SlotTonalCtxC *tctx = &ch->tonal_ctx;
        bool is_local_borrow = lcolor_is_borrow(tctx->local_color);
        size_t next_idx = (i + 1) % score->count;
        bool is_prep_ii = (tctx->ton_phase == TPHASE_PREP_II);
        bool is_ton_dom = (tctx->ton_phase == TPHASE_DOM_V || tctx->ton_phase == TPHASE_SUB_V) &&
                          tctx->ton_end_slot == (int16_t)next_idx;
        unsigned chord_tone_safe_scale = rotate_mask12(rel_chord_mask, chord_root) & ~strict_avoid;
        const bool has_b2 = (rel_chord_mask & (1u << 1)) != 0;
        const int octave_ceiling = pc12(root) == pc12(chord_root) && !has_b2 ? ${BASS_OCTAVE_ACCENT.ceiling} : reg.hi;
        unsigned walk_safe_scale = !has_b2 ? (scale & ~(strict_avoid & ~(1u << pc12(chord_root + 2)))) : safe_scale;
        const ArrangementInstrumentsC bass_inst = resolve_l1_instruments(o);
        int vel_base = CLAMP((int)floor((double)(bass_inst.bass.base_vel - 16) + energy * 22.0 + 0.5), 54, 98);
        bool allow_chromatic = !(g >= GROOVE_FORM_PIANOSONG || g == GROOVE_FORM_POP_16TH_BALLAD);
        int last_pitch = root;
        double prev_slot_beat = -1.0, prev_slot_gate = 0.0, prev_slot_limit = 0.0;
        float prev_slot_grid_limit = 0.0f;
        bool sustain = g >= GROOVE_FORM_PIANOSONG;
        bool sustain_pedal = sustain && !ch->rhythm.bass_fill && (bass_pidx == 0 || bass_sparse || stripped || energy < 0.68 || dur < 4.0);
        const float pedal_energy = (float)energy;
        const bool quiet_dom = is_ton_dom && pedal_energy >= 0.45f && pedal_energy < 0.62f;
        const float app = score_start - 1.0f;
        bool pedal_approach = ch->rhythm.allow_bass_approach && sustain_pedal && !bass_sparse && dur >= 4 && next_root != root &&
                              (quiet_dom || (!stripped && pedal_energy >= 0.62f)) &&
                              app > entry && app < pickup_limit && app < cut_at;
        if (pedal_approach) {
            const int app_bar = (int)(app / 4);
            const RegularKickGrid dest = app_bar == rhythm_bar ? rhythm :
                regular_kick_grid(score, bars, app_bar, o, mode);
            pedal_approach = !(dest.solo & beat_bit(app));
        }
        double window = is_fill_in || stripped || approach ? dur : follow_kit ? end - start : dur;
        for (double offset = 0; offset < window; offset += sustain_pedal || is_fill_in ? dur : 4) {
            double length = sustain_pedal || is_fill_in ? dur : fmin(4, window - offset);
            int len = recipe_index(follow_kit || is_fill_in ? 4 : length);
            if (len < 0) {
                out->count = first;
                return false;
            }
            const int eff_pidx = sustain_pedal ? 0 : bass_pidx;
            PatternSpan span = bass_sparse
                ? bass_simple_spans[g * ${recipeBeats.length} + len]
                : bass_spans[(g * MAX_BASS_PATTERNS_C + eff_pidx) * ${recipeBeats.length} + len];
            const BassStroke *rows = bass_sparse ? bass_simple_rows : bass_rows;
            if (follow_kit) {
                int phase = (int)((start + offset) * 2) % 16;
                span = bass_sparse
                    ? kick_bass_simple_spans[(bank * 2 + variant) * 16 + phase]
                    : kick_bass_spans[((bank * MAX_BASS_PATTERNS_C + bass_pidx) * 2 + variant) * 16 + phase];
                rows = bass_sparse ? kick_bass_simple_rows : kick_bass_rows;
            }
            const BassStroke entrance = {0, B_ROOT, ch->attack_once ? 6 : -6, 100, ch->attack_once ? 0.70f : 0.85f};
            const BassStroke sustained_root = {0,B_ROOT,-8,100,(float)(dur-0.12)};
            const BassStroke lead_in[] = {{0,B_ROOT,-4,100,(float)(dur-0.58)},{(uint8_t)(4*dur-2),B_APPROACH,-6,100,0.38f}};
            const BassStroke lead_in_held = {0,B_ROOT,-4,100,(float)(dur-0.14)};
            int next_mode = (i + 1 < score->count && assembled) ? score->items[i + 1].directive.drum : -1;
            bool next_enters_band = ch->rhythm.allow_bass_approach && (next_mode == SD_GROOVE || next_mode == SD_DRIVE);
            const BassStroke jz_two_feel[] = {
                {0, B_ROOT, -6, 100, 1.88f},
                {8, B_FIFTH, -10, 100, (next_enters_band && !bass_sparse) ? 0.90f : 1.85f},
                {12, B_APPROACH, -8, 100, 0.85f}
            };
            const BassStroke pop_half_verse[] = {
                {0, B_ROOT, -6, 100, 1.88f},
                {8, B_ROOT, -10, 100, 1.85f}
            };
            if (approach) {
                if (!ch->rhythm.allow_bass_approach) {
                    span = (PatternSpan){0, 1};
                    rows = &lead_in_held;
                } else {
                    span = (PatternSpan){0, 2};
                    rows = lead_in;
                }
            }
            if (forced) { span = (PatternSpan){0,1}; rows = &entrance; }
            if (stripped && !pedal_approach) {
                if (jazz && dur >= 4.0f) {
                    span = (PatternSpan){0, (uint16_t)(next_enters_band && !bass_sparse ? 3 : 2)};
                    rows = jz_two_feel;
                } else if (!bass_sparse && g == GROOVE_FORM_POP && dur >= 4.0f) {
                    span = (PatternSpan){0, 2};
                    rows = pop_half_verse;
                } else {
                    span = (PatternSpan){0,1};
                    rows = &sustained_root;
                }
            }
            const bool next_slot = offset + length >= window;
            int target = next_slot ? next_root : root;
            const uint16_t target_slot = (uint16_t)(next_slot ? (i+1) % score->count : i);

            /* Full arrangements execute the frozen cue. Only single templates
             * still own a local cadence and an early-change window. */
            BassStroke fill_buf[16];
            uint8_t fill_start_step = 16;
            const int phrase_bar = (int)((start + offset) / 4.0f) + 1;
            const RegularKickGrid phrase_rhythm = (phrase_bar - 1 == rhythm_bar)
                ? rhythm : regular_kick_grid(score, bars, phrase_bar - 1, o, mode);
            uint8_t selected = phrase_rhythm.bass_fill;
            if (!assembled && !forced && !stripped && !approach && !bass_sparse && !sustain_pedal &&
                length >= 4.0f && next_slot && start + offset == (phrase_bar - 1) * 4 &&
                phrase_bar % 4 == 0 && (float)energy >= 0.68f && target != root &&
                pc12(ch->rel_bass) == pc12(ch->rel_root) && !is_local_borrow && phrase_rhythm.allow_bass_approach &&
                ((follow_kit || g == GROOVE_FORM_JAZZ_BOSSA) ? !phrase_rhythm.kind : phrase_rhythm.kind <= 1) &&
                ((unsigned)(phrase_bar / 4) + (bass_seed >> 4)) % 3u != 2u) {
                const int open_steps = CLAMP((int)ceilf((grid_limit - (float)(start + offset) - 0.04f) * 4.0f), 0, 16);
                const uint16_t blocked = (uint16_t)(phrase_rhythm.bass_rest_mask | (0xffffu << open_steps));
                selected = select_bass_fill_c(g, o->seed, phrase_bar, phrase_rhythm.solo, phrase_rhythm.pulse, blocked);
            }
            const int active_fill = (int)selected - 1;
            if (active_fill >= 0) {
                const PatternSpan fspan = bass_fill_spans[active_fill * 2 + (g == GROOVE_FORM_JAZZ)];
                fill_start_step = bass_fill_rows[fspan.first].step;
                uint16_t kept_n = 0;
                while (kept_n < span.count && rows[span.first + kept_n].step < fill_start_step) ++kept_n;
                if (kept_n + fspan.count > sizeof fill_buf / sizeof fill_buf[0]) return false;
                for (uint16_t k = 0; k < kept_n; ++k) fill_buf[k] = rows[span.first + k];
                for (uint16_t k = 0; k < fspan.count; ++k) fill_buf[kept_n++] = bass_fill_rows[fspan.first + k];
                span = (PatternSpan){ 0, kept_n };
                rows = fill_buf;
            }

            int two_feel_answer = safe_fifth;
            if (g == GROOVE_FORM_JAZZ_BOSSA && !bass_sparse &&
                (bass_pidx == 0 || abs(safe_fifth - target) >= 8 || abs(safe_fifth - root) >= 8)) {
                int third = pick_chord_color_midi_c(chord_root, third_iv, root, reg.lo, reg.hi, safe_scale, safe_fifth);
                int cost3 = 2 * abs(third - root) + abs(2 * third - root - target) +
                            (third == root ? 20 : 0) + (phrase_bar % 2 == 0 ? 2 : 0);
                int cost5 = 2 * abs(safe_fifth - root) + abs(2 * safe_fifth - root - target) + (safe_fifth == root ? 20 : 0);
                if (cost3 < cost5) two_feel_answer = third;
            }
            const bool jazz_walk4_bar = (g == GROOVE_FORM_JAZZ && !bass_sparse && !is_fill_in && !stripped && !approach &&
                length >= 4.0 && pc12(ch->rel_bass) == pc12(ch->rel_root));
            for (size_t j = 0; j < span.count; ++j) {
                BassStroke s = rows[span.first + j];
                double written = start + offset + s.step / 4.0;
                int bar = (int)(written / 4) + 1;
                if (follow_kit && !is_fill_in && !stripped && !approach && written >= end) continue;
                double beat = written == start ? entry : written;
                if ((int)(beat / 4) != rhythm_bar) {
                    rhythm_bar = (int)(beat / 4);
                    rhythm = regular_kick_grid(score, bars, rhythm_bar, o, mode);
                }
                const uint16_t bit = beat_bit((float)beat);
                const int sb_bar_idx = bar - 1;
                const RegularKickGrid sb_rhythm = (sb_bar_idx == rhythm_bar)
                    ? rhythm : regular_kick_grid(score, bars, sb_bar_idx, o, mode);
                const uint16_t sb_bit = beat_bit((float)written);
                const bool is_fill_stroke = active_fill >= 0 && s.step >= fill_start_step;
                if (follow_kit && !is_fill_in && !stripped && !approach && written != start &&
                    s.degree != B_APPROACH && !(sb_rhythm.pulse & sb_bit)) {
                    if (!is_fill_stroke && (active_fill >= 0 || !sb_rhythm.allow_bass_approach ||
                        sb_rhythm.kind != 0 || ((sb_rhythm.kicks | sb_rhythm.solo) & sb_bit))) continue;
                    if (sb_rhythm.bass_rest_mask & sb_bit) continue;
                }
                const bool is_fill_bar = sb_rhythm.kind != 0;
                if (!is_fill_in && !stripped && !approach && s.degree == B_APPROACH && (
                    !sb_rhythm.allow_bass_approach ||
                    (g == GROOVE_FORM_JAZZ_BOSSA && (is_fill_bar || target == root)) ||
                    ((g == GROOVE_FORM_BOOMBAP || g == GROOVE_FORM_POP_16TH_BALLAD ||
                      g == GROOVE_FORM_LOFI_HALFTIME || g == GROOVE_FORM_RNB_HALFTIME ||
                      (g == GROOVE_FORM_RNB && bass_pidx > 0)) && target == root)))
                    continue;
                const unsigned step_in_bar = (unsigned)(written * 4) % 16;
                if (!bass_sparse && !is_fill_in && !stripped && !approach && g == GROOVE_FORM_POP &&
                    written != start && s.degree != B_APPROACH && (sb_rhythm.bass_rest_mask & (1u << step_in_bar)))
                    continue;
                if (!bass_sparse && !is_fill_in && !stripped && !approach && g == GROOVE_FORM_POP &&
                    bass_pidx == 1 && !is_fill_stroke && s.degree == B_OCTAVE && energy < 0.68)
                    continue;
                const bool preview = g == GROOVE_FORM_JAZZ && s.degree == B_GHOST;
                const bool syncopation = preview || (g == GROOVE_FORM_JAZZ_BOSSA && s.degree == B_THIRD && s.step == 6);
                if (syncopation && (is_local_borrow || is_fill_bar || !sb_rhythm.allow_bass_approach ||
                    active_fill >= 0 || (sb_rhythm.bass_rest_mask & sb_bit))) continue;
                bool anchor = g == GROOVE_FORM_BOOMBAP && bass_pidx == 0 && s.degree == B_FIFTH && bar % 2;
                bool is_last_pop = s.degree == B_STRONG_EIGHTH && (s.step / 4.0) >= length - 0.51;
                if (s.degree == B_STRONG_EIGHTH && (s.step % 4) != 0 && !is_last_pop &&
                    (energy < 0.68 || (mode >= 0 && step_in_bar == 2) ||
                    (mode == SD_GROOVE && step_in_bar == 6))) continue;
                if (!anchor && s.chance < 100 && rng_next(&rng) >= s.chance / 100.0) continue;
                if ((written != start && beat <= entry) || beat >= pickup_limit || (rhythm.solo & bit)) continue;
                int pitch = root, accent = s.accent;
                double gate = s.gate;
                bool add_pedal_approach = false;
                bool jazz_walk4 = jazz_walk4_bar;
                int arc_dir = 1;
                if (jazz_walk4) {
                    int delta = target - root;
                    if (is_prep_ii || (is_ton_dom && next_slot)) {
                        arc_dir = delta >= 0 ? 1 : -1;
                    } else if (root <= 37) {
                        arc_dir = 1;
                    } else if (prev_walk_pitch >= 49) {
                        arc_dir = -1;
                    } else {
                        arc_dir = ((((bar - 1) / 2 + (int)(bass_seed & 3u)) & 1) == 0) ? 1 : -1;
                    }
                }
                int walk_contour = jazz_walk4 ? (((bar + (int)(bass_seed & 7u)) % 4 + 4) % 4) : 0;
                if (jazz_walk4) {
                    int delta = target - root;
                    if (is_local_borrow) {
                        walk_contour = (walk_contour & 1) ? 3 : 0;
                    } else {
                        if (arc_dir > 0 && walk_contour == 2) walk_contour = (bar & 1) ? 1 : 0;
                        else if (arc_dir < 0 && walk_contour == 1) walk_contour = (bar & 1) ? 2 : 3;
                        if (root >= 45 && delta <= -5) walk_contour = 2;
                        else if (delta >= 3 && walk_contour == 2) walk_contour = (bar & 1) ? 1 : 0;
                        else if (delta <= -3 && walk_contour == 1) walk_contour = (bar & 1) ? 2 : 3;
                        if (is_ton_dom && next_slot && walk_contour == 3 && abs(delta) >= 3) {
                            walk_contour = delta >= 3 ? ((bar & 1) ? 1 : 0) : ((bar & 1) ? 2 : 0);
                        }
                    }
                }
                const bool use_jazz_enclosure = sb_rhythm.allow_bass_approach && jazz_walk4 && !is_local_borrow && target != root &&
                    ((is_fill_stroke && active_fill == BF_JAZZ_ENCLOSURE) || (bass_pidx == 1 && active_fill < 0 && (bar % 2 == 0)));
                const bool use_double_chrom = sb_rhythm.allow_bass_approach && !is_local_borrow && target != root &&
                    ((is_fill_stroke && active_fill == BF_DOUBLE_CHROM) || (jazz_walk4 && bass_pidx == 1 && active_fill < 0 && (bar % 4 == 3)));
                const int enclosure_side = (bar & 1) ? 1 : -1;
                uint8_t intent = BASS_INTENT_ANCHOR;
                int degree = ch->bass_pivot ? B_ROOT : preview ? B_FIFTH : s.degree;
                switch (degree) {
                case B_THIRD: {
                    if (g == GROOVE_FORM_JAZZ) {
                        intent = BASS_INTENT_WALK;
                        int def3 = walking_tone(third_pc == pc12(root) ? chord_root : third_pc, last_pitch, target, reg.lo);
                        if (walk_contour == 1) {
                            int c1 = root + 2, c2 = root + 1;
                            pitch = (c1 >= 33 && c1 <= 55 && (walk_safe_scale & (1u << pc12(c1)))) ? c1
                                  : (c2 >= 33 && c2 <= 55 && (walk_safe_scale & (1u << pc12(c2)))) ? c2 : def3;
                        } else if (walk_contour == 2) {
                            int db = root >= 37 ? root : root + 12;
                            int c1 = db - 2, c2 = db - 1;
                            pitch = (c1 >= 33 && c1 <= 55 && (walk_safe_scale & (1u << pc12(c1)))) ? c1
                                  : (c2 >= 33 && c2 <= 55 && (walk_safe_scale & (1u << pc12(c2)))) ? c2 : def3;
                            if (abs(pitch - last_pitch) >= 8) pitch = def3;
                        } else if (walk_contour == 3) {
                            pitch = walking_tone(chord_root + fifth_iv, last_pitch, target, reg.lo);
                        } else {
                            pitch = def3;
                        }
                    } else {
                        intent = BASS_INTENT_ANSWER;
                        pitch = pick_chord_color_midi_c(chord_root, third_iv, root, reg.lo, reg.hi, safe_scale, safe_fifth);
                        if (syncopation && (pitch == two_feel_answer || pitch == root ||
                            abs(root - pitch) > 7 || abs(two_feel_answer - pitch) > 7)) continue;
                    }
                    break;
                }
                case B_FIFTH:
                    intent = !stripped && g == GROOVE_FORM_JAZZ ? BASS_INTENT_WALK : BASS_INTENT_ANSWER;
                    if (stripped) {
                        pitch = safe_fifth;
                    } else if (g == GROOVE_FORM_JAZZ) {
                        int def5 = walking_tone(chord_root + fifth_iv, last_pitch, target, reg.lo);
                        int def3b = walking_tone(third_pc, last_pitch, target, reg.lo);
                        int picked_special = -1;
                        if (use_jazz_enclosure) {
                            int c2 = target + enclosure_side * 2, c1 = target + enclosure_side * 1;
                            int ec = (c2 >= 33 && c2 <= 55 && (walk_safe_scale & (1u << pc12(c2)))) ? c2
                                   : (c1 >= 33 && c1 <= 55 && (walk_safe_scale & (1u << pc12(c1)))) ? c1 : -1;
                            if (ec >= reg.lo && ec != last_pitch && abs(ec - last_pitch) <= 7) picked_special = ec;
                        } else if (use_double_chrom) {
                            int dir = target >= last_pitch ? 1 : -1;
                            int d2 = target - dir * 2;
                            int dc = (d2 >= 33 && d2 <= 55 && (walk_safe_scale & (1u << pc12(d2)))) ? d2 : -1;
                            if (dc >= reg.lo && dc != last_pitch && abs(dc - last_pitch) <= 7) picked_special = dc;
                        }
                        if (picked_special >= reg.lo) {
                            pitch = picked_special;
                        } else if (walk_contour == 1 || walk_contour == 3) {
                            pitch = def3b;
                        } else if (walk_contour == 2) {
                            int c1 = last_pitch - 2, c2 = last_pitch - 1;
                            pitch = (c1 >= 33 && c1 <= 55 && (walk_safe_scale & (1u << pc12(c1)))) ? c1
                                  : (c2 >= 33 && c2 <= 55 && (walk_safe_scale & (1u << pc12(c2)))) ? c2 : def5;
                        } else {
                            pitch = def5;
                        }
                        if (pitch == last_pitch || abs(pitch - last_pitch) >= 8 || abs(pitch - target) >= 8) {
                            int dir = target >= last_pitch ? 1 : -1;
                            unsigned bridge_mask = is_local_borrow ? chord_tone_safe_scale : walk_safe_scale;
                            int w1 = last_pitch + dir * 2, w2 = last_pitch + dir, w3 = last_pitch + dir * 3, w4 = last_pitch + dir * 4;
                            int w5 = target - dir * 2, w6 = target - dir * 3, w7 = target - dir * 4, w8 = target - dir * 5;
                            const int bc[10] = {
                                def5, def3b,
                                (w1 >= 33 && w1 <= 55 && (bridge_mask & (1u << pc12(w1)))) ? w1 : -1,
                                (w2 >= 33 && w2 <= 55 && (bridge_mask & (1u << pc12(w2)))) ? w2 : -1,
                                (w3 >= 33 && w3 <= 55 && (bridge_mask & (1u << pc12(w3)))) ? w3 : -1,
                                (w4 >= 33 && w4 <= 55 && (bridge_mask & (1u << pc12(w4)))) ? w4 : -1,
                                (w5 >= 33 && w5 <= 55 && (bridge_mask & (1u << pc12(w5)))) ? w5 : -1,
                                (w6 >= 33 && w6 <= 55 && (bridge_mask & (1u << pc12(w6)))) ? w6 : -1,
                                (w7 >= 33 && w7 <= 55 && (bridge_mask & (1u << pc12(w7)))) ? w7 : -1,
                                (w8 >= 33 && w8 <= 55 && (bridge_mask & (1u << pc12(w8)))) ? w8 : -1
                            };
                            int best_p = pitch, best_c = 10000;
                            for (int bi = 0; bi < 10; ++bi) {
                                int cand = bc[bi];
                                if (cand < 33 || cand > 55 || cand == last_pitch) continue;
                                int cin = abs(cand - last_pitch), cout = abs(cand - target);
                                int cost = cin * 2 + cout * 2 + (cin >= 8 ? 30 : 0) + (cout >= 8 ? 30 : 0);
                                if (cost < best_c) { best_c = cost; best_p = cand; }
                            }
                            pitch = best_p;
                        }
                    } else if (use_double_chrom && active_fill == BF_DOUBLE_CHROM && s.step >= 12) {
                        int dir = target >= last_pitch ? 1 : -1;
                        int d2 = target - dir * 2;
                        int dc = (d2 >= 33 && d2 <= 47 && (safe_scale & (1u << pc12(d2)))) ? d2 : -1;
                        pitch = (dc >= reg.lo && dc != last_pitch) ? dc : safe_fifth;
                    } else if (g == GROOVE_FORM_JAZZ_BOSSA && !bass_sparse && !is_fill_stroke) {
                        pitch = two_feel_answer;
                    } else if (!bass_sparse && active_fill < 0 &&
                               (g == GROOVE_FORM_RNB || g == GROOVE_FORM_BOOMBAP || g == GROOVE_FORM_RNB_HALFTIME) &&
                               (bar % 2 == 0) && has_iv(ch, 10)) {
                        int low_b7 = root - 2;
                        pitch = (low_b7 >= 33 && (safe_scale & (1u << pc12(low_b7)))) ? low_b7 : safe_fifth;
                    } else {
                        pitch = safe_fifth;
                    }
                    break;
                case B_OCTAVE: {
                    intent = BASS_INTENT_ANSWER;
                    const int high = root + 12;
                    const int next_degree = j + 1 < span.count ? rows[span.first + j + 1].degree : -1;
                    const int returning = next_degree == B_FIFTH ? safe_fifth :
                        next_degree == B_APPROACH && target >= root ?
                        safe_bass_approach(root, target, scale, safe_fifth, allow_chromatic, strict_avoid, high, false) : -1;
                    const bool lift = high <= reg.hi || (high <= octave_ceiling && last_pitch >= root && returning >= root);
                    if (lift) {
                        pitch = high;
                        if (high > reg.hi) gate = fminf((float)gate, ${BASS_OCTAVE_ACCENT.gate}f);
                    } else {
                        pitch = last_pitch != root ? root :
                            pick_chord_color_midi_c(chord_root, third_iv, root, reg.lo, reg.hi, safe_scale, safe_fifth);
                    }
                    if (pitch == last_pitch && !is_fill_stroke && !(follow_kit && (sb_rhythm.pulse & sb_bit))) continue;
                    break;
                }
                case B_SIXTH:
                case B_B7:
                    intent = BASS_INTENT_ANSWER;
                    pitch = bass_color_midi(degree, last_pitch, is_fill_stroke, chord_root, root, reg, safe_scale, safe_fifth);
                    break;
                case B_GHOST:
                    intent = BASS_INTENT_ANSWER;
                    break;
                case B_CHROMATIC:
                    if (!sb_rhythm.allow_bass_approach) {
                        pitch = safe_fifth != last_pitch ? safe_fifth : root != last_pitch ? root :
                            pick_chord_color_midi_c(chord_root, third_iv, root, reg.lo, reg.hi, chord_tone_safe_scale, root);
                        intent = BASS_INTENT_WALK;
                    } else if (target == root) {
                        intent = BASS_INTENT_WALK;
                        int down = target - 2, up = target + 2, down1 = target - 1, up1 = target + 1;
                        unsigned repeat_mask = is_local_borrow ? chord_tone_safe_scale : safe_scale;
                        if (down >= 33 && down != last_pitch && (repeat_mask & (1u << pc12(down)))) pitch = down;
                        else if (up <= 55 && up != last_pitch && (repeat_mask & (1u << pc12(up)))) pitch = up;
                        else if (down1 >= 33 && down1 != last_pitch && (repeat_mask & (1u << pc12(down1)))) pitch = down1;
                        else if (up1 <= 55 && up1 != last_pitch && (repeat_mask & (1u << pc12(up1)))) pitch = up1;
                        else if (safe_fifth != last_pitch && safe_fifth != root) pitch = safe_fifth;
                        else pitch = pick_chord_color_midi_c(chord_root, third_iv, root, reg.lo, 55, repeat_mask, safe_fifth);
                    } else {
                        int hi_walk = g == GROOVE_FORM_JAZZ ? 55 : 47;
                        int special_lead = -1;
                        if (use_jazz_enclosure) {
                            int enc_lead = target - enclosure_side * 1;
                            if (enc_lead >= reg.lo && enc_lead <= hi_walk && enc_lead != last_pitch &&
                                abs(enc_lead - last_pitch) <= 7 && !(strict_avoid & (1u << pc12(enc_lead)))) {
                                special_lead = enc_lead;
                            }
                        } else if (use_double_chrom) {
                            int dir = target >= last_pitch ? 1 : -1;
                            int lead1 = target - dir * 1;
                            if (lead1 >= reg.lo && lead1 <= hi_walk && lead1 != last_pitch &&
                                abs(lead1 - last_pitch) <= 7 && !(strict_avoid & (1u << pc12(lead1)))) {
                                special_lead = lead1;
                            }
                        }
                        pitch = special_lead >= reg.lo
                            ? special_lead
                            : nearest_approach(root, last_pitch, target, scale, strict_avoid, g == GROOVE_FORM_JAZZ, 7);
                        intent = abs(pitch - target) == 1 ? BASS_INTENT_CHROMATIC : BASS_INTENT_APPROACH;
                    }
                    break;
                case B_APPROACH:
                    if (!is_fill_in && !stripped && !approach && target == root &&
                        (g == GROOVE_FORM_POP || g >= GROOVE_FORM_PIANOSONG)) {
                        intent = BASS_INTENT_ANSWER;
                        pitch = safe_fifth;
                    } else {
                        intent = BASS_INTENT_APPROACH;
                        pitch = safe_bass_approach(root, target, scale, safe_fifth, allow_chromatic, strict_avoid,
                            is_fill_in || approach ? root : last_pitch, is_fill_stroke);
                    }
                    break;
                case B_STRONG_EIGHTH:
                    accent = fmod(written, 2) == 0 ? 8 : (fmod(written, 1) != 0 ? -11 : 0);
                    if ((s.step % 4) == 0) gate = 0.88;
                    if (is_last_pop && target != root && sb_rhythm.allow_bass_approach) {
                        intent = BASS_INTENT_APPROACH;
                        pitch = safe_bass_approach(root, target, scale, safe_fifth, allow_chromatic, strict_avoid, last_pitch, false);
                        accent = -4;
                    } else if (!bass_sparse && is_last_pop && target == root && length >= 4.0 && mode >= 0 && safe_fifth != root) {
                        intent = BASS_INTENT_ANSWER;
                        pitch = safe_fifth;
                        accent = -6;
                    } else if (!bass_sparse && energy >= 0.88 && length >= 4.0 && target != root && step_in_bar == 12 && last_pitch != safe_fifth) {
                        intent = BASS_INTENT_ANSWER;
                        pitch = safe_fifth;
                        accent = -2;
                    } else if (written > start && fmod(written, 4) == 2.5 && (energy > 0.85 || (!bass_sparse && mode >= 0 && energy >= 0.72 && (bar % 2 == 0)))) {
                        intent = BASS_INTENT_ANSWER;
                        if (!bass_sparse && energy >= 0.85 && (bar % 2 == 1) && root + 12 <= reg.hi) {
                            pitch = root + 12;
                        } else {
                            pitch = safe_fifth;
                        }
                    }
                    break;
                case B_PEDAL:
                    if (stripped) accent = -8;
                    add_pedal_approach = pedal_approach;
                    if (add_pedal_approach) gate = (float)length - 1.05f;
                    break;
                }
                if (s.degree == B_STRONG_EIGHTH && mode >= 0 && (s.step % 4) != 0 &&
                    !is_last_pop && pitch == last_pitch && !(sb_rhythm.anchors & sb_bit)) continue;
                if (s.degree != B_GHOST && intent == BASS_INTENT_ANSWER && (is_fill_stroke ?
                    (pitch < 0 || pitch == last_pitch) : (!jazz && !altered && abs(pitch - last_pitch) > 7 && pitch != root + 12))) {
                    const int next_degree = j + 1 < span.count ? rows[span.first + j + 1].degree : -1;
                    const int reserved = next_degree == B_FIFTH ? safe_fifth :
                        is_fill_stroke && (next_degree == B_B7 || next_degree == B_SIXTH) ?
                        bass_color_midi(next_degree, last_pitch, true, chord_root, root, reg, safe_scale, safe_fifth) : -1;
                    const int toward = reserved >= 0 ? reserved : target;
                    int best = is_fill_stroke ? root : pitch, best_cost = 10000;
                    for (int m = reg.lo; m <= reg.hi; ++m) {
                        const int step = abs(m - last_pitch);
                        if (!step || step > 7 || m == reserved || !(chord_tone_safe_scale & scale & (1u << pc12(m)))) continue;
                        const int cost = is_fill_stroke ? 2 * step + abs(m - toward) : abs(m - pitch);
                        if (cost < best_cost) { best = m; best_cost = cost; }
                    }
                    pitch = best;
                }
                if (preview) {
                    if (root == last_pitch || root == pitch || abs(root - last_pitch) > 7 || abs(root - pitch) > 7) continue;
                    pitch = root;
                    intent = BASS_INTENT_WALK;
                }
                const bool lock_kick = (rhythm.anchors & bit) != 0;
                const bool pulse_hit = follow_kit && (rhythm.pulse & bit);
                const bool lock = lock_kick || pulse_hit;
                double pocket = o->drums_enabled && !lock
                                    ? clamp_pocket_beats_by_bpm(c.bass_pocket_offset_beats, o->tempo_bpm, 12)
                                    : 0;
                double hum = lock || restrike ? 0 : (2 * rng_next(&rng) - 1) * HUMANIZE_BEATS[g];
                double at = page ? beat : fmax(
                    floor_beat,
                    round_beat(fmax(0, round_beat(warp_by_groove_bpm(beat, false, c, o->tempo_bpm) + pocket)) + hum));
                if (end_beat - at <= 0.04) continue;
                int base_v = s.degree == B_GHOST ? (vel_base + accent < 44 ? 44 : vel_base + accent) : (vel_base + accent);
                int vel = base_v +
                          (restrike ? 0 : (int)floor((2 * rng_next(&rng) - 1) * 3 + 0.5));
                double gate_limit = end_beat - at - 0.02, snare = floor(beat/4)*4 + 2;
                const bool breath = g == GROOVE_FORM_RNB_HALFTIME && drum_playing &&
                    mode != SD_STRIPPED && mode != SD_FILL_IN && (kit->snare_mask & (1u << 8)) && beat < snare;
                if (breath && at < snare - 0.08) gate_limit = fmin(gate_limit, snare - 0.08 - at);
                if (prev_slot_beat >= 0.0 && beat > prev_slot_beat && out->count > first) {
                    double max_prev_gate = beat - prev_slot_beat - 0.0625;
                    if (max_prev_gate > 0.10 && prev_slot_gate > max_prev_gate) {
                        prev_slot_gate = max_prev_gate;
                        PianoNoteEvent *prev_n = &out->items[out->count - 1];
                        prev_n->duration_beats = round_beat(fmin(prev_slot_gate, prev_slot_limit));
                        bass_grid_gate(prev_n, (float)prev_slot_beat, (float)prev_slot_gate, prev_slot_grid_limit);
                        if (page && page->count > 0 && page->notes[page->count - 1].part == WR_BASS) {
                            WrittenAttack *pa = &page->notes[page->count - 1];
                            pa->end = prev_n->grid_tick + prev_n->grid_duration;
                            pa->bass.gate = written_units(prev_slot_gate);
                        }
                    }
                }
                double eff_gate = fmax(0.10, gate);
                PianoNoteEvent note = {
                    .midi_note = CLAMP(pitch, reg.lo - 1, 55), .start_beat = at,
                    .duration_beats = round_beat(fmin(eff_gate, gate_limit)),
                    .velocity = CLAMP(vel, 34, 108), .chord_index = (uint16_t)i,
                    .original_pitch = CLAMP(pitch, reg.lo - 1, 55), .is_pickup = (intent == BASS_INTENT_APPROACH && s.degree == B_APPROACH),
                    .bass_intent = intent
                };
                if (intent == BASS_INTENT_APPROACH || intent == BASS_INTENT_CHROMATIC) {
                    note.bass_target_midi = (uint8_t)target;
                    note.bass_target_slot = target_slot;
                }
                float limit = grid_limit - 0.02f;
                if (breath) limit = fminf(limit, (float)snare - 0.08f);
                bass_grid_gate(&note, (float)beat, (float)eff_gate, limit);
                if (page && !written_bass(page, &note, !lock ? 0 : lock_kick ? 1 : 2,
                        eff_gate, floor_beat, change, cut_at, breath ? snare : INFINITY, hum)) return false;
                if (!note_array_push(out, note)) {
                    out->count = first;
                    return false;
                }
                prev_slot_beat = beat;
                prev_slot_gate = eff_gate;
                prev_slot_limit = gate_limit;
                prev_slot_grid_limit = limit;
                prev_root = root;
                if (!preview) last_pitch = note.midi_note;
                if (add_pedal_approach) {
                    double app_written = written + length - 1.0;
                    if (app_written > entry && app_written < pickup_limit) {
                        double app_pocket = o->drums_enabled ? clamp_pocket_beats_by_bpm(c.bass_pocket_offset_beats, o->tempo_bpm, 12) : 0;
                        double app_hum = (2 * rng_next(&rng) - 1) * HUMANIZE_BEATS[g];
                        double app_at = page ? app_written : fmax(
                            floor_beat,
                            round_beat(fmax(0, round_beat(warp_by_groove_bpm(app_written, false, c, o->tempo_bpm) + app_pocket)) + app_hum));
                        if (end_beat - app_at > 0.04) {
                            if (prev_slot_beat >= 0.0 && app_written > prev_slot_beat && out->count > first) {
                                double max_prev_gate = app_written - prev_slot_beat - 0.0625;
                                if (max_prev_gate > 0.10 && prev_slot_gate > max_prev_gate) {
                                    prev_slot_gate = max_prev_gate;
                                    PianoNoteEvent *prev_n = &out->items[out->count - 1];
                                    prev_n->duration_beats = round_beat(fmin(prev_slot_gate, prev_slot_limit));
                                    bass_grid_gate(prev_n, (float)prev_slot_beat, (float)prev_slot_gate, prev_slot_grid_limit);
                                    if (page && page->count > 0 && page->notes[page->count - 1].part == WR_BASS) {
                                        WrittenAttack *pa = &page->notes[page->count - 1];
                                        pa->end = prev_n->grid_tick + prev_n->grid_duration;
                                        pa->bass.gate = written_units(prev_slot_gate);
                                    }
                                }
                            }
                            int app_pitch = safe_bass_approach(root, target, scale, safe_fifth, allow_chromatic, strict_avoid, last_pitch, false);
                            if (quiet_dom)
                                app_pitch = nearest_approach(app_pitch, last_pitch, target, scale, strict_avoid, false, 2);
                            int app_vel = vel_base - 10 +
                                          (int)floor((2 * rng_next(&rng) - 1) * 3 + 0.5);
                            PianoNoteEvent app_note = {
                                .midi_note = CLAMP(app_pitch, reg.lo - 1, 55), .start_beat = app_at,
                                .duration_beats = round_beat(fmin(0.88, end_beat - app_at - 0.02)),
                                .velocity = CLAMP(app_vel, 34, 108), .chord_index = (uint16_t)i,
                                .original_pitch = CLAMP(app_pitch, reg.lo - 1, 55), .bass_intent = BASS_INTENT_APPROACH,
                                .bass_target_slot = target_slot, .bass_target_midi = (uint8_t)target
                            };
                            bass_grid_gate(&app_note, (float)app_written, 0.88f, grid_limit - 0.02f);
                            if (page && !written_bass(page, &app_note, 0, 0.88, floor_beat,
                                    change, cut_at, INFINITY, app_hum)) return false;
                            if (!note_array_push(out, app_note)) {
                                out->count = first;
                                return false;
                            }
                            prev_slot_beat = app_written;
                            prev_slot_gate = 0.88;
                            prev_slot_limit = end_beat - app_at - 0.02;
                            prev_slot_grid_limit = grid_limit - 0.02f;
                            last_pitch = app_note.midi_note;
                        }
                    }
                }
            }
            if (jazz_walk4_bar) prev_walk_pitch = last_pitch;
        }
    }
    if (!page) close_pitched_gates(out, gate_first, bars * 4, true, transport_step_ticks((float)o->tempo_bpm));
    /* The separate straight grid keeps its tempo-independent six-tick release. */
    for (size_t j = gate_first + 1; j < out->count; ++j) {
        PianoNoteEvent *prev = &out->items[j - 1];
        const uint32_t on = out->items[j].grid_tick;
        if (on <= prev->grid_tick) continue;
        const uint32_t span = on - prev->grid_tick;
        const uint32_t limit = span > 6 ? span - 6 : 1;
        if (prev->grid_duration > limit) prev->grid_duration = limit;
    }
    *state = (BassWriteState){ .next_slot = end_slot, .rng = rng,
                               .score_start = score_start, .prev_root = prev_root,
                               .prev_walk_pitch = prev_walk_pitch };
    return true;
}

static inline bool apply_bass_until(const ChordArray *score, int bars, const GeneratorOptions *o,
                                    const MasterClockBus *clock, NoteArray *out,
                                    BassWriteState *state, size_t end_slot) {
    return out->fixed_capacity && apply_bass_range(score, bars, o, clock, out, state, end_slot, 0, NULL);
}

static inline bool apply_bass_track(const ChordArray *score, int bars, const GeneratorOptions *o,
                                    const MasterClockBus *clock, NoteArray *out) {
    BassWriteState state = {0};
    return apply_bass_range(score, bars, o, clock, out, &state, score->count, out->count, NULL);
}

${compHost.replace('#include "gemini_comp.h"', '').replace('#include "comp_plan.h"', '')}

typedef struct {
    NoteArray *out;
    uint16_t chord;
    uint32_t written, end;
} CompHostContext;

/* Desktop L4 clock shared by Comp and PAD. Quantize the beat once, then
 * round an onset to the nearest tick or floor an exclusive Comp gate. */
static inline double host_grid_position(int32_t grid, bool rh, const GeneratorOptions *o, const MasterClockBus *clock) {
    return fmax(0, round_beat(warp_by_groove_bpm(grid/480.0, rh, clock->contract, o->tempo_bpm))) * 480;
}
static inline bool comp_host_note(void *context, int pitch, int lh, int vel, int on, int off,
                                  int flags, int jitter, int roll, int group) {
    CompHostContext *ctx = context;
    PianoNoteEvent n = {
        .midi_note = pitch, .is_rh = !lh, .start_beat = on / 480.0, .duration_beats = (off - on) / 480.0,
        /* In the uncommitted grip buffer retain the window end and original
         * gate until phrase edits finish. The writer replaces both below. */
        .grid_tick = (uint32_t)on < ctx->written ? ctx->written : ctx->end,
        .grid_duration = (uint32_t)(off - on),
        .velocity = vel, .chord_index = ctx->chord, .original_pitch = pitch, .comp_flags = flags,
        .jitter_ticks = jitter, .roll_ms = roll, .group_id = group
    };
    return note_array_push(ctx->out, n);
}
static inline ga_comp_chord_t afe_score_chord(const ChordSpec *ch, const GeneratorOptions *o, bool final) {
    int root = pc12(o->key_root_pc + ch->rel_root);
    uint32_t intervals = 0;
    for (size_t i = 0; i < ch->interval_count; ++i) intervals |= UINT32_C(1) << ch->intervals[i];
    ga_comp_chord_t grip = comp_chord(o->key_root_pc, effective_song_minor(o), root,
                      pc12(o->key_root_pc + ch->rel_bass), intervals, final, ch->chord_scale_intervals,
                      host_chord_avoid(ch->quality_id, root));
    grip.guide = ch->comp_guide;
    return grip;
}

/* Zero-initialise once per song. The voicer runs one slot ahead of phrasing.
 * A delayed R&B arrival belongs to the destination, never to the next grip. */
typedef struct {
    size_t next_slot, voiced_slot;
    float written_beat, voiced_beat;
    ga_comp_state_t grip;
    bool failed;
    PianoNoteEvent arrival;
} CompWriteState;

static inline bool voice_comp_until(const NoteArray *bass, AuditionTextureId tex, const ChordArray *score,
                                    int bars, const GeneratorOptions *o, const MasterClockBus *clock, NoteArray *out,
                                    CompWriteState *state, size_t limit, size_t first) {
    CompWindowPlayer player = {.state = state->grip};
    if (!state->voiced_slot) ga_comp_state_init(&player.state);
    CompHostContext ctx = {.out = out};
    int cycles = score->items[score->count - 1].cycle_index + 1;
    size_t low = 0;
    float written = state->voiced_beat;
    for (size_t i = state->voiced_slot; i < limit; ++i) {
        const ChordSpec *ch = &score->items[i];
        ctx.chord = (uint16_t)i;
        player.current = afe_score_chord(ch, o, i + 1 == score->count);
        if (ch->directive.hold) {
            if (ch->directive.hold == 1 && !comp_play_button(&player, o->groove_form, o->afe_narrow,
                    (int)lround(written*480), comp_host_note, &ctx)) { out->count = first; return false; }
            written += ch->duration_beats;
            continue;
        }
        if (i + 1 < score->count) player.next = afe_score_chord(ch + 1, o, i + 2 == score->count);
        double stop = written + ch->duration_beats;
        double energy = ch->section_energy > 0 ? ch->section_energy : phrase_energy(written, ch->cycle_index, cycles, bars);
        uint32_t seed = o->seed ^ 0x5049414eu ^ ((uint32_t)ch->cycle_index * 0x9e3779b9u);
        for (double at = written; at < stop;) {
            if (ch->attack_once && at != written) break;
            int bar = (int)(at / 4);
            double until = fmin(stop, (bar + 1) * 4);
            const float entry = at == written ? at + ch->comp_shift_ticks / 480.0f : at;
            double end = until == stop ? chord_change_grid(score, i + 1, until, o, clock->contract) : until;
            const RegularKickGrid grid = regular_kick_grid(score, bars, bar, o, -1);
            if (grid.comp_end_tick) end = fminf((float)end, grid.comp_end_tick / 480.0f);
            if (entry >= end) { at = until; continue; }
            const uint32_t on = (uint32_t)lroundf((float)entry * 480);
            const uint32_t off = (uint32_t)lroundf((float)end * 480);
            while (low < bass->count && bass->items[low].grid_tick + bass->items[low].grid_duration <= on) ++low;
            int actual = 0, bass_high = 0;
            unsigned bass_avoids = 0;
            for (size_t j = low; j < bass->count && bass->items[j].grid_tick < off; ++j) {
                if (bass->items[j].chord_index == i && bass->items[j].grid_tick + bass->items[j].grid_duration > on) {
                    int pitch = bass->items[j].midi_note;
                    if (!actual) actual = pitch;
                    if (pitch > bass_high) bass_high = pitch;
                    for (int key = pitch+13; key <= pitch+25; key += 12)
                        if (key >= 48 && key <= 72) bass_avoids |= 1u << (key-48);
                }
            }
            int dens = is_assembled_song(o) && !o->lock_comp_texture ? ch->directive.tier : (int)tex;
            if (comp_sparse(o, ch) && !o->afe_pattern) dens |= (int)GA_DENSITY_SIMPLE_FLAG;
            ctx.written = (uint32_t)lroundf((float)at * 480);
            ctx.end = (uint32_t)lroundf(fminf((float)until, (float)end) * 480);
            int id = comp_play_window(&player, o->groove_form, o->drum_kit_variant, seed,
                grid.comp_use, grid.comp_resolved_pattern,
                !o->afe_pattern, o->afe_narrow, actual, bass_high, bass_avoids, dens, energy, 1, at, until - at, entry, end,
                HUMANIZE_BEATS[o->groove_form], ch->attack_once, ch->split_seam,
                comp_host_note, &ctx);
            if (id != grid.comp_resolved_pattern) { out->count = first; return false; }
            at = until;
        }
        written = stop;
    }
    close_pitched_gates(out, first, bars * 4, false, 1);
    state->grip = player.state;
    state->voiced_slot = limit;
    state->voiced_beat = written;
    return true;
}

${phraseSource.replace('#include "gemini_comp.h"', '')}
typedef struct { NoteArray *out; size_t from; } NativePhraseKeys;
static inline PhraseKey phrase_native_key(void *data, int i) {
    NativePhraseKeys *ctx = data;
    const PianoNoteEvent *n = &ctx->out->items[ctx->from+i];
    return (PhraseKey){(int)lround(n->start_beat*480), (int)lround((n->start_beat+n->duration_beats)*480),
                       n->midi_note,n->velocity,n->comp_flags};
}
static inline void phrase_native_edit(void *data, int i, int off, int velocity) {
    NativePhraseKeys *ctx = data;
    PianoNoteEvent *n = &ctx->out->items[ctx->from+i];
    if ((n->comp_flags & (GA_NOTE_GRACE | GA_NOTE_RELEASE_BEFORE_SNARE)) &&
        off > lround((n->start_beat+n->duration_beats)*480)) off = (int)lround((n->start_beat+n->duration_beats)*480);
    if (lround((n->start_beat+n->duration_beats)*480) != off)
        n->duration_beats = off/480.0 - n->start_beat;
    n->velocity = velocity;
}

/* Keep scratch intact between calls. It ends with only the unphrased preview.
 * out may drop consumed notes, but retains the open tail for same-key gates.
 * A failed write discards that preview. Restart the take with a zeroed state
 * and empty buffers, just as for an ArrangementStream capacity failure.
 * The legacy whole-song writer can work in place after a caller-owned prefix. */
static inline bool write_comp_range(const NoteArray *bass, AuditionTextureId tex,
                                     const ChordArray *score, int bars, const GeneratorOptions *o,
                                     const MasterClockBus *clock, NoteArray *out, CompWriteState *state,
                                     size_t end_slot, NoteArray *scratch, WrittenBuffer *page) {
    if (state->failed || end_slot < state->next_slot || end_slot > score->count) return false;
    if (end_slot == state->next_slot) return true;
    if (scratch == out) {
        if (state->next_slot || end_slot != score->count) return false;
    } else if (!scratch->fixed_capacity || !out->fixed_capacity) return false;
    const size_t before = out->count, first = scratch == out ? before : 0;
    const size_t limit = end_slot + (end_slot < score->count);
    CompWriteState pending = *state;
    if (!voice_comp_until(bass,tex,score,bars,o,clock,scratch,&pending,limit,first)) goto failed;
    float cursor = state->written_beat;
    int g = o->groove_form;
    bool assembled = is_assembled_song(o);
    /* A manual pattern keeps its notes except attacks in the drummer's beat. */
    if (o->lock_comp_texture && o->afe_pattern && g < GROOVE_FORM_PIANOSONG &&
        o->drums_enabled && o->drum_fill_enabled) {
        size_t keep = first;
        for (size_t j = first; j < scratch->count; ++j) {
            PianoNoteEvent n = scratch->items[j];
            int tick = (int)lround(n.start_beat * 480);
            if (tick % 1920 >= 1440 && (!assembled || score->items[n.chord_index].directive.drum != SD_TACET) &&
                full_bar_fill_kind_c(score, bars, tick / 1920, assembled, o)) continue;
            scratch->items[keep++] = n;
        }
        scratch->count = keep;
    }
    size_t voiced = scratch->count, pos = first, bass_pos = 0;
    if (pending.arrival.velocity) {
        if (!note_array_push(scratch,pending.arrival)) goto failed;
        pending.arrival.velocity = 0;
    }
    static const uint16_t avoid[] = { ${GROOVE_MODES.map(g => GROOVE_MODE_META[g].contract.compAvoidBeats.reduce((mask,beat) => mask | (1 << (beat*4)),0)).join(', ')} };
    for (size_t i = state->next_slot; i < end_slot; ++i) {
        const ChordSpec *ch = &score->items[i];
        double written = cursor;
        cursor += ch->duration_beats;
        size_t from = pos;
        while (pos < voiced && scratch->items[pos].chord_index == i) ++pos;
        if (from == pos || ch->directive.hold || ch->directive.bridge_bar || ch->attack_once ||
            (assembled && ch->directive.drum == SD_FILL_IN)) continue;
        int bar = (int)ceil(cursor/4);
        uint8_t fill = 0u;
        if (o->drums_enabled && o->drum_fill_enabled && !(assembled && ch->directive.drum == SD_TACET))
            for (int b = (int)(written/4); b < bar; ++b)
                fill |= full_bar_fill_kind_c(score,bars,b,assembled,o);
        bool phrase_fill = fill == 1u && (int)(written / 4) + 1 == bar && g < GROOVE_FORM_PIANOSONG;
        if (fill && !phrase_fill) continue;
        unsigned gate_avoid = o->drums_enabled ? avoid[g] : 0u;
        if (phrase_fill) gate_avoid = (gate_avoid & ~(1u << 12)) | (1u << 14);
        double grid = chord_change_grid(score,i+1,cursor,o,clock->contract);
        double boundary = grid;
        int end = (int)lround(boundary*480);
        const ChordSpec *next = i+1 < score->count ? ch+1 : NULL;
        unsigned targets = 0;
        bool late_pocket = false;
        int delay = 0;
        if (pos < voiced && scratch->items[pos].chord_index == i+1) {
            long head = lround(scratch->items[pos].start_beat*480);
            delay = (int)head-end;
            bool next_fill = o->drums_enabled && o->drum_fill_enabled &&
                (!assembled || next->directive.drum != SD_TACET) &&
                full_bar_fill_kind_c(score,bars,(int)(cursor/4),assembled,o);
            int arrival_block_count = 0, first_ms = scratch->items[pos].roll_ms;
            for (size_t j = pos; j < voiced && scratch->items[j].chord_index == i+1; ++j) {
                if (lround(scratch->items[j].start_beat*480) > head+36) break;
                if (scratch->items[j].roll_ms < first_ms) first_ms = scratch->items[j].roll_ms;
                ++arrival_block_count;
            }
            late_pocket = g == GROOVE_FORM_RNB && delay > 72 && delay <= 180 && arrival_block_count >= 2 &&
                          !next_fill && !next->directive.bridge_bar && (!assembled || next->directive.drum != SD_FILL_IN);
            for (size_t j = pos; (delay <= 72 || late_pocket) && j < voiced && scratch->items[j].chord_index == i+1; ++j) {
                if (lround(scratch->items[j].start_beat*480) > head+36) break;
                if (lround(scratch->items[j].start_beat*480) - head +
                    (scratch->items[j].roll_ms - first_ms) * o->tempo_bpm * 480 / 60000.0f > 35) continue;
                int pitch = scratch->items[j].midi_note;
                for (size_t k = 0; k < next->interval_count; ++k)
                    if (pc12(o->key_root_pc+next->rel_root+next->intervals[k]) == pc12(pitch)) {
                        targets |= phrase_target(pitch);
                        break;
                    }
            }
        }
        bool legato = g >= GROOVE_FORM_RNB;
        bool changed = next && (ch->rel_root != next->rel_root || ch->rel_bass != next->rel_bass ||
                                ch->quality_id != next->quality_id);
        const float start = written + ch->comp_shift_ticks / 480.0f;
        bool connect = !phrase_fill && comp_connect_allowed(o,ch) && changed && boundary-start >= 3 && !next->directive.hold && !next->directive.entry &&
                       (!assembled || next->directive.drum != SD_DRUM_DROP) &&
                       (g >= GROOVE_FORM_RNB || !assembled || ch->directive.drum == SD_GROOVE || ch->directive.drum == SD_DRIVE);
        unsigned solo = g < 2 && o->drums_enabled ?
            regular_kick_grid(score, bars, bar-1, o, assembled ? (int)ch->directive.drum : -1).solo : 0;
        unsigned scale = chord_absolute_scale(ch,o);
        while (bass_pos < bass->count && bass->items[bass_pos].chord_index <= i) {
            const PianoNoteEvent *b = &bass->items[bass_pos++];
            if (b->chord_index == i) scale &= ~(1u << ((b->midi_note + 1) % 12));
        }
        PhraseWindow window = {g,assembled && !o->lock_comp_texture ? ch->directive.tier : (int)tex,bar,end,
            o->afe_narrow ? 60 : 69,scale,targets,
            gate_avoid,solo,legato,connect,0,0};
        ga_comp_chord_t contract = afe_score_chord(ch, o, !next);
        phrase_apply_chord(&window, &contract);
        NativePhraseKeys ctx = {scratch,from};
        PhraseLine line = phrase_render((PhraseKeys){&ctx,phrase_native_key,phrase_native_edit},(int)(pos-from),window);
        for (int j = 0; j < line.count; ++j) {
            PhraseKey n = line.keys[j];
            PianoNoteEvent ev = {
                .midi_note = n.pitch, .is_rh = true, .start_beat = n.on/480.0, .duration_beats = (n.off-n.on)/480.0,
                .velocity = n.vel, .chord_index = (uint16_t)i, .original_pitch = n.pitch, .is_pickup = true
            };
            if (!note_array_push(scratch,ev)) goto failed;
        }
        if (line.count && late_pocket) {
            int vel = phrase_max(1,scratch->items[pos].velocity-12);
            PianoNoteEvent ev = {
                .midi_note = line.target, .is_rh = true, .start_beat = boundary, .duration_beats = (delay-24)/480.0,
                .velocity = vel, .chord_index = (uint16_t)(i+1), .original_pitch = line.target
            };
            if (i + 1 == end_slot) pending.arrival = ev;
            else if (!note_array_push(scratch,ev)) goto failed;
        }
    }
    /* Only the host projects the finished straight phrase through the groove clock. */
    const int step = transport_step_ticks((float)o->tempo_bpm);
    const size_t total = scratch->count;
    if (scratch == out) out->count = first;
    size_t group_end = first;
    const int budget = ${COMP_RH_POCKET_MS + TRANSPORT_MS} * o->tempo_bpm * 480 / 60000;
    const int spread = (int)lroundf((float)HUMANIZE_BEATS[o->groove_form] * 480);
    int head = 0, shift = 0, limit_tick = 0, origin = 0;
    /* Input order is current grips, preview, then passing lines. The preview
     * stays on the straight grid until it becomes the following block's head. */
    for (size_t j = first; j < total; ++j) {
        if (j >= pos && j < voiced) continue;
        const PianoNoteEvent *start = &scratch->items[j];
        if (!start->velocity) continue;
        int grid = (int)lround(start->start_beat * 480);
        if (j >= group_end) {
            /* Keep the written offsets. Rebase the played roll on its surviving head. */
            PianoNoteEvent *anchor = NULL;
            group_end = j;
            do {
                PianoNoteEvent *key = &scratch->items[group_end++];
                if (!key->velocity || (key->comp_flags & GA_NOTE_GRACE)) continue;
                if (!anchor || (key->comp_flags & GA_NOTE_GROUP_HEAD) ||
                    (!(anchor->comp_flags & GA_NOTE_GROUP_HEAD) && key->roll_ms < anchor->roll_ms))
                    anchor = key;
            } while (start->group_id && group_end < total && scratch->items[group_end].group_id == start->group_id &&
                     scratch->items[group_end].start_beat == start->start_beat);
            if (!anchor) { j = group_end - 1u; continue; }
            if (anchor->group_id && !(anchor->comp_flags & GA_NOTE_GROUP_HEAD))
                anchor->comp_flags = (uint8_t)((anchor->comp_flags & ~GA_NOTE_ROLL_MEMBER) | GA_NOTE_GROUP_HEAD);
            bool use_rh_pocket = anchor->group_id && anchor->is_rh;
            if (!page) {
                const int pulse = (int)lround(host_grid_position(grid, false, o, clock));
                const int pocket = use_rh_pocket ? (int)lround(host_grid_position(grid, true, o, clock)) - pulse : 0;
                const int room = budget > abs(pocket) ? budget - abs(pocket) : 0;
                const int jitter = anchor->jitter_ticks;
                head = pulse + pocket + (spread > room ? (int)floorf((float)(jitter * room) / spread + 0.5f) : jitter);
                shift = use_rh_pocket ? head - pulse : 0;
                origin = anchor->roll_ms;
            }
            /* Preserve comp_phrase.h's 24-tick breath at the next grip or
             * window edge. Passing lines have their own edited releases. */
            limit_tick = use_rh_pocket ? (int)anchor->grid_tick : 0;
            size_t k = group_end;
            while (k < voiced && !scratch->items[k].velocity) ++k;
            if (k < voiced && scratch->items[k].group_id && scratch->items[k].chord_index == anchor->chord_index) {
                int next_tick = (int)lround(scratch->items[k].start_beat * 480);
                if (next_tick < limit_tick) limit_tick = next_tick;
            }
            limit_tick -= 24;
        }
        PianoNoteEvent ev = *start;
        int gate = (int)lround((ev.start_beat + ev.duration_beats) * 480);
        const bool free_gate = gate < limit_tick && (int)ev.grid_duration == gate - grid &&
            !(ev.comp_flags & (GA_NOTE_GRACE | GA_NOTE_RELEASE_BEFORE_SNARE));
        ev.grid_tick = (uint32_t)grid;
        ev.grid_duration = (uint32_t)(gate - grid);
        if (page) {
            WrittenAttack *a = written_attack(page, WR_COMP, &ev);
            if (!a || !note_array_push(out, ev)) goto failed;
            a->flags = ev.comp_flags;
            a->comp.group = ev.group_id;
            a->comp.roll_ms = ev.roll_ms;
            a->comp.jitter = ev.jitter_ticks;
            a->comp.hand = ev.is_rh ? 1 : 2;
            a->comp.gate_limit = free_gate ? (uint32_t)limit_tick : 0;
            continue;
        }
        const int roll = ev.roll_ms - ((ev.comp_flags & GA_NOTE_GRACE) ? 0 : origin);
        int on = head + (int)floor(roll * o->tempo_bpm * 480 / 60000.0 + 0.5);
        int off = (ev.comp_flags & GA_NOTE_GRACE) ? head : (int)floor(host_grid_position(gate, false, o, clock) + 1e-7);
        if (shift && free_gate) {
            off += shift;
            if (shift > 0) {
                const int ceiling = (int)floor(host_grid_position(limit_tick, false, o, clock) + 1e-7);
                if (off > ceiling) off = ceiling;
            }
        }
        if (off - on < step) continue;
        ev.start_beat = on / 480.0;
        ev.duration_beats = (off - on) / 480.0;
        int stop = score->items[ev.chord_index].comp_stop_bar;
        if (stop) {
            const RegularKickGrid r = regular_kick_grid(score,bars,stop-1,o,-1);
            const int32_t base = (stop - 1) * 1920;
            const float limit = r.release_tick ? (r.release_tick - base) / 480.0f : 2.94f;
            const int32_t cut = base + (int32_t)lround(480 * round_beat(
                warp_by_groove_bpm(limit, false, clock->contract, o->tempo_bpm)));
            if (on >= cut - (int)(0.04f * 480) && on < base + 1920) continue;
            if (on < cut && off > cut) ev.duration_beats = (cut - on) / 480.0f;
        }
        if (!note_array_push(out,ev)) goto failed;
    }
    if (!page) close_pitched_gates(out,first,bars*4,false,step);
    if (scratch != out) {
        scratch->count = voiced - pos;
        if (scratch->count) memmove(scratch->items, scratch->items + pos, scratch->count * sizeof(*scratch->items));
    }
    pending.next_slot = end_slot;
    pending.written_beat = cursor;
    *state = pending;
    return true;

failed:
    scratch->count = first;
    out->count = before;
    state->failed = true;
    return false;
}

static inline bool render_comp_until(const NoteArray *bass, AuditionTextureId tex,
                                     const ChordArray *score, int bars, const GeneratorOptions *o,
                                     const MasterClockBus *clock, NoteArray *out, CompWriteState *state,
                                     size_t end_slot, NoteArray *scratch) {
    return write_comp_range(bass, tex, score, bars, o, clock, out, state, end_slot, scratch, NULL);
}

static inline bool render_comp_with_bass(const NoteArray *bass, AuditionTextureId tex,
                                         const ChordArray *score, int bars, const GeneratorOptions *o,
                                         const MasterClockBus *clock, NoteArray *out) {
    CompWriteState state = {0};
    return render_comp_until(bass,tex,score,bars,o,clock,out,&state,score->count,out);
}

/* Feed these beat-stamped CC64 changes to the COMP channel scheduler. */
typedef void (*CompPedalSink)(double beat, uint8_t value, void *user);
typedef struct { int attack, first_off, last_off; } CompPedalRun;
static inline void finish_comp_pedal(CompPedalRun *run, int end, bool follow, uint8_t depth,
                                      CompPedalSink emit, void *user) {
    if (run->attack < 0) return;
    if ((follow || end - run->last_off >= 192) && end > run->last_off) end = run->last_off;
    if (end - run->attack > 120 && run->first_off < end) {
        emit((run->attack + 19) / 480.0f, depth, user);
        emit(end / 480.0f, 24, user);
    }
    run->attack = -1;
    run->first_off = INT32_MAX;
}
static inline void render_comp_pedal_range(const PianoNoteEvent *items, size_t count,
                                     size_t from, size_t to, uint32_t first_tick, const ChordArray *score, const GeneratorOptions *opts,
                                     const MasterClockBus *clock, CompPedalSink emit, void *user) {
    GrooveContract c = clock->contract;
    size_t pos = 0;
    uint8_t depth = opts->groove_form >= GROOVE_FORM_PIANOSONG ? 108 : 64;
    float cursor = first_tick / 480.0f;
    for (size_t i = from; i < to; ++i) {
        double written = cursor, duration = score->items[i].duration_beats;
        cursor += duration;
        const ChordSpec *ch = &score->items[i];
        if (!ch->pedal_intent) continue;
        const int start = (int)lround(480 * round_beat(warp_by_groove_bpm(
            chord_change_grid(score, i, written, opts, c), false, c, opts->tempo_bpm)));
        double end =
            round_beat(warp_by_groove_bpm(chord_change_grid(score, i + 1, cursor, opts, c), false, c, opts->tempo_bpm)) -
            0.12;
        const bool follow_release = ch->pedal_intent == 2;
        if (ch->lift_by_100) end = fmin(end,round_beat(warp_by_groove_bpm(
            ch->lift_by_100 / 100.0f, false, c, opts->tempo_bpm)));
        while (pos < count && items[pos].chord_index < i) ++pos;
        if (pos == count || items[pos].chord_index != i) continue;
        const int limit = (int)lround(end * 480);
        CompPedalRun run = {-1, INT32_MAX, 0};
        uint32_t held[4] = {0};
        int dry_until = 0;
        bool split = false;
        for (; pos < count && items[pos].chord_index == i; ++pos) {
            const PianoNoteEvent *n = &items[pos];
            const int on = (int)lround(n->start_beat * 480);
            const int off = (int)lround((n->start_beat + n->duration_beats) * 480);
            const bool dry = n->is_pickup || (n->comp_flags & (GA_NOTE_GRACE | GA_NOTE_RELEASE_BEFORE_SNARE));
            const unsigned m = n->midi_note;
            const bool step = (m && (held[(m-1)/32] & (1u << ((m-1)%32)))) ||
                              (m < 127 && (held[(m+1)/32] & (1u << ((m+1)%32))));
            if (dry || step || (run.attack >= 0 && on - run.last_off >= 192)) {
                split = true;
                int cut = run.last_off < on - 20 ? run.last_off : on - 20;
                if (cut > limit) cut = limit;
                finish_comp_pedal(&run, cut, follow_release, 64, emit, user);
                memset(held, 0, sizeof held);
            }
            if (n->is_pickup || on >= limit) break;
            if (dry && off > dry_until) dry_until = off;
            if (on < dry_until) continue;
            if (run.attack < 0) {
                run.attack = start > on ? start : on;
                if (run.last_off > run.attack) run.attack = run.last_off;
            }
            held[m/32] |= 1u << (m%32);
            if (off > run.attack + 19 && off < run.first_off) run.first_off = off;
            if (off > run.last_off) run.last_off = off;
        }
        finish_comp_pedal(&run, limit, follow_release, split ? 64 : depth, emit, user);
    }
}

static inline void render_comp_pedal_for_notes(const NoteArray *piano, const ChordArray *score, const GeneratorOptions *opts,
                                     const MasterClockBus *clock, CompPedalSink emit, void *user) {
    emit(0, 24, user);
    render_comp_pedal_range(piano->items, piano->count, 0, score->count, 0, score, opts, clock, emit, user);
}

/* L3 PAD performer reads L1's dispatched ArrangementInstrumentsC (zero timbre selection in L3). */
static inline bool pad_is_enabled(const GeneratorOptions *o) {
    if (!is_assembled_song(o) && o->simple_texture) return false;
    if (o->pad_mode == 2u) return false;
    if (o->pad_mode == 1u) return true;
    return ((int)o->groove_form / 2) != 1;
}

enum { PAD_PEDAL, PAD_LINE, PAD_BLOOM, PAD_BLOCK };
/* Column zero covers a standalone loop. The other columns follow the SP_* enum. */
static const uint8_t ESP_RODATA PAD_MOTION[GROOVE_FORM_COUNT][${SECTION_PROFILES.length + 1}] = {
${GROOVE_MODES.map(g => '    {' + [null, ...SECTION_PROFILES].map(p => 'PAD_' + resolvePadMotion(g, p).toUpperCase()).join(', ') + '}').join(',\n')}
};

static inline int32_t pad_bloom_delay(int style, int lane, int32_t available) {
    int32_t delay = style == 2 ? 240 : lane == 0 ? 0 : style == 0 ? 480 : 960;
    while (delay && available - delay < 600) delay = delay > 240 ? delay / 2 : 0;
    return delay;
}

static inline bool pad_bit_has(uint32_t lo, uint32_t hi, int midi) {
    if (midi < 36 || midi > 99) return false;
    if (midi < 68) return ((lo >> (unsigned)(midi - 36)) & 1u) != 0u;
    return ((hi >> (unsigned)(midi - 68)) & 1u) != 0u;
}

static inline void plan_pad_slot(ChordSpec *ch, const GeneratorOptions *o, int profile,
    int local_bar, int length, uint8_t pad_row) {
    const int g = o->groove_form;
    /* Assembled PAD rows are generated from the same L1b policy as the TS player. */
    if (profile < 0 && (length < 8 || local_bar >= 4)) {
        pad_row = 2u;
        if (local_bar == length-1) pad_row |= g/2 == 0 ? 16u : 8u;
    }
    ch->pad_tier = pad_is_enabled(o) ? (pad_row & 3u) : 0u;
    ch->pad_swell = ch->pad_tier ? (pad_row >> 2u) & 3u : 0u;
    ch->pad_motion = resolve_l1_instruments(o).pad_spec->solo_line ? PAD_LINE : PAD_MOTION[g][profile + 1];
    ch->pad_flags = (local_bar % 4 == 0 ? PAD_START_PHRASE : 0) |
        (profile >= 0 && local_bar == length-1 ? PAD_END_SECTION : 0) |
        ((pad_row & 16u) ? PAD_CUT_FILL : 0);
}

/* G2..B4. Left-hand whole-tone clearance applies to PAD pitches below C4. */
static inline uint32_t pad_key_bit(int m) {
    return m >= 43 && m <= 71 ? 1u << (m - 43) : 0u;
}

static inline uint32_t pad_comp_conflicts(int m, bool rh) {
    const uint32_t adjacent = pad_key_bit(m - 1) | pad_key_bit(m + 1);
    const uint32_t low_whole_tones = (pad_key_bit(m - 2) | pad_key_bit(m + 2)) & (pad_key_bit(60) - 1u);
    return rh ? adjacent : adjacent | low_whole_tones;
}

static inline bool pad_is_parallel58(int p1, int p2, int n1, int n2) {
    int d1 = n1 - p1;
    int d2 = n2 - p2;
    if (d1 == 0 || d2 == 0) return false;
    if ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) return false;
    int iv1 = pc12(p2 - p1);
    if (iv1 != 7 && iv1 != 0) return false;
    return pc12(n2 - n1) == iv1;
}

typedef struct {
    int midi, pc, role_score;
    bool is_guide, is_essential, is_third, is_seventh, is_root, is_char;
} PadCandidateC;

/* The host may store rolled notes in performance order. Measure the
 * largest inversion on the written grid once, without copying/sorting it. */
static inline int32_t pad_grid_inversion(const NoteArray *part) {
    int32_t latest = 0, margin = 0;
    if (part) for (size_t j = 0; j < part->count; ++j) {
        const int32_t tick = (int32_t)part->items[j].grid_tick;
        if (tick > latest) latest = tick;
        else if (latest - tick > margin) margin = latest - tick;
    }
    return margin;
}

${padExpressionSource}

/* L3. Carry only the last grip and the harmonic memory needed for the
 * next slot. Lane indices refer to the unconsumed straight output buffer. */
typedef struct {
    size_t next_slot, prev_lane_idx[3];
    int32_t cursor, total_end_tick, prev_on_tick[3], prev_pass_tick;
    uint16_t prev_pass_mask;
    int16_t prev_section_idx;
    uint8_t last_expression;
    uint8_t prev_count, prev_tie_chain[3], prev_voices[3], prev_bass_midi;
    int8_t prev_dom_root, prev_dom7_midi, prev_dom3_midi, last_cello;
    bool prev_was_dom, can_tie_from_prev;
} PadWriteState;

/* Bound extensions across slots. A single long written slot keeps its full gate. */
enum { PAD_MAX_TIE_TICKS = ${PAD_MAX_TIE_TICKS} };
static inline bool pad_can_extend_grip(const PadWriteState *s, int32_t end) {
    for (int p = 0; p < s->prev_count; ++p)
        if (end - s->prev_on_tick[p] > PAD_MAX_TIE_TICKS) return false;
    return true;
}

static inline void pad_reset_lanes(PadWriteState *s) {
    s->prev_count = 0;
    s->can_tie_from_prev = false;
    s->prev_pass_mask = 0u;
    s->prev_dom7_midi = s->prev_dom3_midi = -1;
}

/* A common tone can still lengthen, and a line can still gain a passing
 * voice. Freeze only the prefix before the earliest editable key. */
static inline size_t pad_closed_count(const PadWriteState *state, const NoteArray *out, bool final) {
    size_t closed = out->count;
    if (!final) for (int k = 0; k < state->prev_count; ++k) {
        if (state->prev_lane_idx[k] < closed) closed = state->prev_lane_idx[k];
    }
    return closed;
}

static inline void pad_consume(PadWriteState *state, NoteArray *out, size_t count) {
    if (!count || count > out->count) return;
    if (count == out->count) {
        out->count = 0;
        pad_reset_lanes(state);
        return;
    }
    if (count > pad_closed_count(state, out, false)) return;
    out->count -= count;
    memmove(out->items, out->items + count, out->count * sizeof(*out->items));
    for (int k = 0; k < state->prev_count; ++k) state->prev_lane_idx[k] -= count;
}

/* Scan positions live only as long as the upstream buffers. The collector
 * reuses them for its complete tracks. Streaming callers replace both views. */
typedef struct {
    size_t bass_pos, piano_pos;
    int32_t bass_margin, piano_margin;
} PadReadHeads;

static inline PadReadHeads pad_read_heads(const NoteArray *bass, const NoteArray *piano) {
    return (PadReadHeads){ .bass_margin = pad_grid_inversion(bass), .piano_margin = pad_grid_inversion(piano) };
}

static inline bool pad_write_slots(const ChordArray *score, int bars, const NoteArray *bass,
                                   const NoteArray *piano, const GeneratorOptions *o, NoteArray *out,
                                   PadWriteState *state, size_t end_slot, PadReadHeads *input, PadExpressionBuffer *expression) {
    if (end_slot < state->next_slot || end_slot > score->count) return false;
    if (end_slot == state->next_slot) return true;
    const size_t first_expression = expression ? expression->count : 0;
    PadWriteState w = *state;
    if (!w.next_slot) {
        w.last_cello = w.prev_dom_root = -1;
        w.prev_section_idx = -1;
        pad_reset_lanes(&w);
        for (size_t j = 0; j < score->count; ++j)
            w.total_end_tick += (int32_t)lroundf((float)score->items[j].duration_beats * 480);
    }
    const size_t first = out->count;
    /* A failed append may have extended an earlier tie. Save just those
     * fields, so the caller can retry the same block with a larger buffer. */
    uint32_t old_duration[3];
    uint8_t old_release[3];
    for (int k = 0; k < w.prev_count; ++k) {
        const size_t j = w.prev_lane_idx[k];
        if (j >= first) return false;
        old_duration[k] = out->items[j].grid_duration;
        old_release[k] = out->items[j].pad_release;
    }
    int style = (int)o->groove_form / 2;
    const ArrangementInstrumentsC inst = resolve_l1_instruments(o);
    const PadProgramSpec *spec = inst.pad_spec;
    bool effective_minor = effective_song_minor(o);
    int32_t min_attack_ticks = spec->solo_line ? 240 : 600;
    int cycles = score->items[score->count - 1].cycle_index + 1;
    size_t bass_pos = input->bass_pos, piano_pos = input->piano_pos;
    for (size_t i = w.next_slot; i < end_slot; ++i) {
        const ChordSpec *ch = &score->items[i];
        int prev_cello = w.last_cello;
        w.last_cello = -1;
        const int32_t score_start_tick = w.cursor;
        const int32_t score_dur_tick = (int32_t)lroundf((float)ch->duration_beats * 480);
        const int32_t entry_tick = w.cursor + ch->grid_shift_ticks;
        w.cursor += score_dur_tick;
        const int32_t stop_tick = w.cursor + (i+1 < score->count ? score->items[i+1].grid_shift_ticks : 0);

        if (stop_tick - entry_tick < 120) {
            pad_reset_lanes(&w);
            continue;
        }

        /* 2-bar button hold continuation: extend active voices smoothly across bar 2 without re-triggering. */
        if (ch->directive.hold == 2u) {
            const int32_t tail_end = (stop_tick < w.total_end_tick ? stop_tick : w.total_end_tick) - 48;
            if (w.can_tie_from_prev && w.prev_count && tail_end - entry_tick >= 240 && pad_can_extend_grip(&w, tail_end)) {
                for (int p = 0; p < w.prev_count; ++p) {
                    size_t idx = w.prev_lane_idx[p];
                    if (idx < out->count) {
                        out->items[idx].grid_duration = (uint32_t)(tail_end - w.prev_on_tick[p]);
                        out->items[idx].pad_release = 48u;
                    }
                }
                if (!pad_expression_tail(expression, &w.last_expression, entry_tick, tail_end)) goto rollback;
            }
            pad_reset_lanes(&w);
            continue;
        }

        if (!ch->pad_tier) {
            pad_reset_lanes(&w);
            continue;
        }
        const bool cello = spec->solo_line != 0u;
        const int motion = ch->pad_motion;
        const int32_t hard_cut_tick = (int32_t)ch->pad_cut_tick;
        const bool is_hard_cut = hard_cut_tick > 0 && hard_cut_tick < stop_tick;
        int32_t release_tick = is_hard_cut ? hard_cut_tick : (stop_tick - 36 > entry_tick + 120 ? stop_tick - 36 : entry_tick + 120);
        if (release_tick - entry_tick < 120) {
            pad_reset_lanes(&w);
            continue;
        }

        /* 1. Authoritative H44 harmony contract masks for this chord slot. */
        int root_pc = pc12(o->key_root_pc + ch->rel_root);
        int bass_pc = pc12(o->key_root_pc + ch->rel_bass);
        const SlotTonalCtxC *tctx = &ch->tonal_ctx;
        int domain_pc = tctx->env_scale_mask12 ? (int)tctx->env_tonic_pc
            : (ch->tonal_domain_pc >= 0 ? pc12(ch->tonal_domain_pc) : pc12(o->key_root_pc));
        uint16_t domain_scale_mask = tctx->env_scale_mask12
            ? tctx->env_scale_mask12
            : (uint16_t)(rotate_mask12(effective_minor ? 0x5adu : 0xab5u, domain_pc) & 0xfffu);

        uint16_t rel_mask = 1u;
        for (size_t k = 0; k < ch->interval_count; ++k) rel_mask |= (uint16_t)(1u << pc12(ch->intervals[k]));
        bool has_min3 = (rel_mask & (1u << 3)) != 0u;
        bool has_maj3 = (rel_mask & (1u << 4)) != 0u;
        bool has_p4 = (rel_mask & (1u << 5)) != 0u;
        bool has_dim5 = (rel_mask & (1u << 6)) != 0u;
        bool has_p5 = (rel_mask & (1u << 7)) != 0u;
        bool has_aug5 = (rel_mask & (1u << 8)) != 0u;
        bool has_6 = (rel_mask & (1u << 9)) != 0u;
        bool has_min7 = (rel_mask & (1u << 10)) != 0u;
        bool has_maj7 = (rel_mask & (1u << 11)) != 0u;
        bool is_sus4 = has_p4 && !has_maj3 && !has_min3;
        bool is_sus2 = !has_p4 && !has_maj3 && !has_min3 && ((rel_mask & (1u << 2)) != 0u);
        bool is_dom7 = has_maj3 && has_min7;
        bool is_dim7 = has_min3 && !has_maj3 && has_dim5 && !has_p5 && has_6 && !has_min7;
        bool is_half_dim = has_min3 && !has_maj3 && has_dim5 && !has_p5 && has_min7;
        bool has_sharp_alts = ((rel_mask & (1u << 1)) != 0u) || (has_maj3 && has_min3) || has_aug5 || (has_maj3 && has_dim5);
        bool is_ton_dom = (tctx->ton_phase == TPHASE_DOM_V || tctx->ton_phase == TPHASE_SUB_V);
        bool is_deceptive_dom = (tctx->local_color == LCOLOR_SPECIAL_DOM);
        bool is_local_borrow = lcolor_is_borrow(tctx->local_color);
        bool is_dom_func = is_dom7 || is_ton_dom || ch->tsd_func == TSD_D || ch->must_resolve != 0u;
        bool is_effective_dom = (is_dom7 && !is_deceptive_dom) || is_ton_dom;
        bool is_slash_maj3 = (bass_pc != root_pc) && (pc12(bass_pc - root_pc) == 4);
        bool is_borrowed_color = tctx->env_scale_mask12
            ? (is_local_borrow || is_deceptive_dom || tctx->local_color == LCOLOR_TRITONE_HOME || tctx->ton_phase != TPHASE_NONE)
            : ((ch->category == CAT_MODAL_INTERCHANGE) || (ch->category == CAT_SECONDARY_DOMINANT));

        uint16_t rel_avoid = 0u;
        if (has_p4 && !has_maj3 && !has_min3) rel_avoid |= (uint16_t)((1u << 4) | (1u << 1));
        if (has_maj3 && !has_p4) rel_avoid |= (uint16_t)(1u << 5);
        if (has_min3 && !has_maj3 && has_p5) rel_avoid |= (uint16_t)((1u << 8) | (1u << 1));
        if (is_half_dim) rel_avoid |= (uint16_t)((1u << 1) | (1u << 7));
        if (has_aug5) rel_avoid |= (uint16_t)(1u << 7);
        rel_avoid &= (uint16_t)(~rel_mask);

        uint16_t rel_sharp = 0u;
        if (is_dom7) {
            if (rel_mask & (1u << 1)) rel_sharp |= (uint16_t)(1u << 1);
            if (rel_mask & (1u << 3)) rel_sharp |= (uint16_t)(1u << 3);
            if (rel_mask & (1u << 6)) rel_sharp |= (uint16_t)(1u << 6);
            if (rel_mask & (1u << 8)) rel_sharp |= (uint16_t)(1u << 8);
        }

        uint16_t extra_avoid = host_chord_avoid(ch->quality_id, root_pc);
        uint16_t avoid_mask = (uint16_t)((rotate_mask12(rel_avoid, root_pc) | extra_avoid) & 0xfffu);
        uint16_t sharp_alter_mask = (uint16_t)(rotate_mask12(rel_sharp, root_pc) & 0xfffu);
        uint16_t chord_abs_mask = (uint16_t)(rotate_mask12(rel_mask, root_pc) & 0xfffu);
        uint16_t abs_scale_mask = ch->chord_scale_intervals
            ? (uint16_t)(rotate_mask12(ch->chord_scale_intervals & 0xfffu, root_pc) & 0xfffu)
            : (uint16_t)((chord_abs_mask | domain_scale_mask) & 0xfffu);
        const bool aeolian_vii = ch->harmony_step == 1u && tctx->env_mode == TMODE_AEOLIAN &&
            pc12(root_pc - domain_pc) == 10 && abs_scale_mask == domain_scale_mask;
        const uint16_t pass_scale = is_local_borrow && !aeolian_vii ? abs_scale_mask & chord_abs_mask : abs_scale_mask;
        if (is_local_borrow) abs_scale_mask &= chord_abs_mask;
        uint16_t char_mask = (uint16_t)((chord_abs_mask & ~domain_scale_mask & ~sharp_alter_mask & ~avoid_mask) & 0xfffu);

        /* 2. Keep the first open note across blocks and skip expired prefixes. */
        bool bass_active = false;
        int bass_first_midi = 0;
        int bass_max_midi = 0;
        uint16_t bass_b9_mask = 0u, bass_pc_mask = 0u;
        if (bass) {
            for (size_t j = bass_pos; j < bass->count; ++j) {
                int32_t b_on = (int32_t)bass->items[j].grid_tick;
                int32_t b_off = b_on + bass->items[j].grid_duration;
                if (b_on >= release_tick - 24 + input->bass_margin) break;
                if (b_off <= entry_tick + 24) { if (j == bass_pos) ++bass_pos; continue; }
                if (b_on >= release_tick - 24) continue;
                int bm = bass->items[j].midi_note;
                bass_active = true;
                if (!bass_first_midi) bass_first_midi = bm;
                if (bm > bass_max_midi) bass_max_midi = bm;
                bass_pc_mask |= (uint16_t)(1u << pc12(bm));
                bass_b9_mask |= (uint16_t)(1u << pc12(bm + 1));
            }
        }

        const bool low_cello = cello && !bass_active;
        enum { CELLO_LO = ${LOW_CELLO.lo}, CELLO_HI = ${LOW_CELLO.hi} };
        uint16_t piano_ticks[CELLO_HI - CELLO_LO + 1] = {0};
        uint32_t comp_rh_lo = 0u, comp_rh_hi = 0u;
        int32_t pass_tick = score_start_tick + score_dur_tick - (cello ? 480 : 960);
        uint32_t comp_blocked = 0u, pass_blocked = 0u;
        int comp_rh_top = 0;
        if (piano) {
            for (size_t j = piano_pos; j < piano->count; ++j) {
                int32_t p_on = (int32_t)piano->items[j].grid_tick;
                int32_t p_off = p_on + piano->items[j].grid_duration;
                if (p_on >= release_tick - 24 + input->piano_margin) break;
                if (p_off <= entry_tick + 24) { if (j == piano_pos) ++piano_pos; continue; }
                if (p_on >= release_tick - 24) continue;
                int32_t p_dur = p_off - p_on;
                if (piano->items[j].is_rh && (p_dur < 168 || (piano->items[j].comp_flags & GA_NOTE_GRACE) != 0u)) {
                    continue;
                }
                int pm = piano->items[j].midi_note;
                if (pm >= 36 && pm <= 99) {
                    if (low_cello && pm >= CELLO_LO && pm <= CELLO_HI) {
                        const int overlap = (p_off < release_tick ? p_off : release_tick) -
                                            (p_on > entry_tick ? p_on : entry_tick);
                        const int busy = piano_ticks[pm - CELLO_LO] + overlap;
                        piano_ticks[pm - CELLO_LO] = (uint16_t)(busy > 480 ? 480 : busy);
                    }
                    uint32_t conflict = pad_comp_conflicts(pm, piano->items[j].is_rh);
                    comp_blocked |= conflict;
                    if (p_off > pass_tick + 24) pass_blocked |= conflict;
                    if (piano->items[j].is_rh) {
                        if (pm < 68) comp_rh_lo |= 1u << (unsigned)(pm - 36);
                        else comp_rh_hi |= 1u << (unsigned)(pm - 68);
                        if (pm > comp_rh_top) comp_rh_top = pm;
                    }
                }
            }
        }

        uint16_t allowed_pcs = (uint16_t)((chord_abs_mask | abs_scale_mask) & ~(avoid_mask | sharp_alter_mask | bass_b9_mask));
        #define PAD_BLOCKED_BY(M, MASK) (!(allowed_pcs & (1u << pc12(M))) || ((MASK) & pad_key_bit(M)))
        #define PAD_PITCH_BLOCKED(M) PAD_BLOCKED_BY(M, comp_blocked)

        int lo = low_cello ? CELLO_LO : cello ? 53 : (bass_max_midi > 45 ? bass_max_midi + 10 : 55);
        int hi = low_cello ? CELLO_HI : (int)spec->ceiling_midi;
        /* 3. Harmonic Rhythm Filtering: ONLY truly short (< 2 beats) decorative chords hold-through or step aside. */
        if (score_dur_tick < 960 && w.can_tie_from_prev && w.prev_section_idx == ch->cycle_index && w.prev_count > 0) {
            w.prev_pass_mask = 0u;
            bool clean_to_hold = true;
            for (int p = 0; p < w.prev_count; ++p) {
                int m = w.prev_voices[p];
                int ppc = pc12(m);
                if (m < lo || m > hi || !(abs_scale_mask & (1u << ppc)) || PAD_PITCH_BLOCKED(m)) {
                    clean_to_hold = false; break;
                }
                if (!(chord_abs_mask & (1u << ppc))) {
                    uint16_t adj = (uint16_t)((1u << pc12(ppc + 11)) | (1u << pc12(ppc + 1)));
                    if (chord_abs_mask & adj) { clean_to_hold = false; break; }
                }
            }
            if (clean_to_hold && pad_can_extend_grip(&w, release_tick)) {
                if (cello && bass_first_midi) w.last_cello = w.prev_voices[0];
                for (int p = 0; p < w.prev_count; ++p) {
                    size_t idx = w.prev_lane_idx[p];
                    if (idx < out->count) {
                        out->items[idx].grid_duration = (uint32_t)(release_tick - w.prev_on_tick[p]);
                        out->items[idx].pad_release = is_hard_cut ? 0u : 36u;
                    }
                }
                if (is_hard_cut) { pad_reset_lanes(&w); }
            } else {
                pad_reset_lanes(&w);
            }
            w.prev_was_dom = is_effective_dom;
            w.prev_dom_root = root_pc;
            if (bass_first_midi) w.prev_bass_midi = bass_first_midi;
            continue;
        }

        if (release_tick - entry_tick < min_attack_ticks) {
            pad_reset_lanes(&w);
            w.prev_was_dom = is_effective_dom;
            w.prev_dom_root = root_pc;
            if (bass_first_midi) w.prev_bass_midi = bass_first_midi;
            continue;
        }

        /* 4. Archetype-aware chord-tone extraction strictly bounded by H44 abs_scale_mask. */
        int third_iv = has_maj3 ? 4 : has_min3 ? 3 : has_p4 ? 5 : 2;
        int seventh_iv = has_min7 ? 10 : has_maj7 ? 11 : has_6 ? 9 : -1;
        int fifth_iv = (has_p5 && !has_aug5) ? 7 : -1;

        int third_pc = pc12(root_pc + third_iv);
        int seventh_pc = seventh_iv >= 0 ? pc12(root_pc + seventh_iv) : -1;
        int fifth_pc = fifth_iv >= 0 ? pc12(root_pc + fifth_iv) : -1;
        int dim5_pc = has_dim5 ? pc12(root_pc + 6) : -1;
        int ninth_cand_pc = pc12(root_pc + 2);
        int eleventh_cand_pc = pc12(root_pc + 5);
        int thirteenth_cand_pc = pc12(root_pc + 9);

        bool ninth_in_scale = (abs_scale_mask & (1u << ninth_cand_pc)) != 0u;
        bool allow_ninth =
            ninth_in_scale && !has_sharp_alts && !is_dim7 && !is_half_dim &&
            !(avoid_mask & (1u << ninth_cand_pc)) &&
            (((rel_mask & (1u << 2)) != 0u) || (!is_local_borrow && (has_min7 || has_maj7 || has_6)));
        int ninth_pc = allow_ninth ? ninth_cand_pc : -1;

        bool allow_eleventh =
            has_min3 && !has_maj3 && !is_dim7 &&
            ((abs_scale_mask & (1u << eleventh_cand_pc)) != 0u) &&
            !(avoid_mask & (1u << eleventh_cand_pc)) &&
            (((rel_mask & (1u << 5)) != 0u) || (!is_local_borrow && !ninth_in_scale));
        int eleventh_pc = allow_eleventh ? eleventh_cand_pc : -1;

        bool allow_thirteenth =
            is_dom7 && !has_sharp_alts &&
            ((rel_mask & (1u << 9)) != 0u) &&
            ((abs_scale_mask & (1u << thirteenth_cand_pc)) != 0u) &&
            !(avoid_mask & (1u << thirteenth_cand_pc));
        int thirteenth_pc = allow_thirteenth ? thirteenth_cand_pc : -1;

        int domain_fifth_pc = pc12(domain_pc + 7);
        int guide_target_pc = ch->comp_guide ? pc12(root_pc + (int)(ch->comp_guide & 0x0fu)) : -1;
        bool is_dom_resolution_target =
            (tctx->arrived != 0u) ||
            (w.prev_was_dom && w.prev_dom_root >= 0 &&
             (pc12(w.prev_dom_root - root_pc) == 7 || pc12(w.prev_dom_root - root_pc) == 1));
        bool is_final_cadence_slot =
            (i == score->count - 1) ||
            ((ch->pad_flags & PAD_END_SECTION) && ch->tsd_func == TSD_T);

        int solved_voices[3] = {0, 0, 0};
        int solved_count = 0;

        if (motion == PAD_PEDAL) {
            int prev = w.can_tie_from_prev && w.prev_section_idx == ch->cycle_index ? w.prev_voices[0] : -1;
            int center = style == 0 ? 64 : 68;
            if (center > hi - 1) center = hi - 1;
            int best = -1, best_score = 999999;
            for (int m = lo; m <= hi; ++m) {
                int pc = pc12(m);
                uint16_t bit = (uint16_t)(1u << pc);
                if (PAD_PITCH_BLOCKED(m)) continue;
                bool anchor = pc == domain_fifth_pc || pc == domain_pc;
                if (!(chord_abs_mask & bit)) {
                    if (!anchor && m != prev) continue;
                    if (chord_abs_mask & ((1u << pc12(pc - 1)) | (1u << pc12(pc + 1)))) continue;
                }
                int sc = abs(m - center) * 5;
                if (prev >= 0) sc += m == prev ? -64 : abs(m - prev) * 5;
                if (anchor) sc -= pc == domain_fifth_pc ? 36 : 30;
                if (is_slash_maj3 && pc == bass_pc) sc += 50;
                if (is_borrowed_color && (char_mask & bit)) sc -= is_local_borrow ? 54 : 44;
                if ((is_sus4 || is_sus2) && pc == third_pc) sc -= 256;
                if (sc < best_score) { best = m; best_score = sc; }
            }
            if (best >= 0) solved_voices[solved_count++] = best;
        } else if (motion == PAD_LINE) {
            int ref_midi = (w.prev_count > 0 && w.prev_voices[0] >= lo - 5 && w.prev_voices[0] <= hi + 5)
                ? w.prev_voices[0] : low_cello ? 48 : cello ? 58 : 64;
            int bass_step = (bass_active && bass_first_midi && w.prev_bass_midi) ? (bass_first_midi - w.prev_bass_midi) : 0;

            int c_pcs[8]; int c_bonus[8]; int c_cnt = 0;
            #define ADD_CELLO_PC(PC, BON) do { \
                int _p = (PC); \
                if (_p >= 0 && c_cnt < 8 && (allowed_pcs & (1u << _p))) { \
                    bool _dup = false; \
                    for (int _u = 0; _u < c_cnt; ++_u) if (c_pcs[_u] == _p) _dup = true; \
                    if (!_dup) { \
                        int _bon = (BON); \
                        if (is_borrowed_color && (char_mask & (1u << _p))) _bon -= 22; \
                        c_pcs[c_cnt] = _p; c_bonus[c_cnt] = _bon; ++c_cnt; \
                    } \
                } \
            } while (0)
            if (low_cello) {
                ADD_CELLO_PC(bass_pc, -26);
                ADD_CELLO_PC(fifth_pc, -10);
                ADD_CELLO_PC(third_pc, -4);
                if (is_half_dim) ADD_CELLO_PC(dim5_pc, -8);
                ADD_CELLO_PC(root_pc, -6);
            } else {
                if (is_sus4) {
                    if (third_pc != bass_pc) ADD_CELLO_PC(third_pc, -28);
                    if (seventh_pc >= 0 && seventh_pc != bass_pc) ADD_CELLO_PC(seventh_pc, -18);
                    if (fifth_pc >= 0 && fifth_pc != bass_pc) ADD_CELLO_PC(fifth_pc, -12);
                } else if (is_dim7) {
                    for (int di = 0; di < 4; ++di) {
                        int dpc = pc12(root_pc + di * 3);
                        if (dpc != bass_pc) ADD_CELLO_PC(dpc, -16);
                    }
                } else if (is_half_dim) {
                    if (third_pc != bass_pc) ADD_CELLO_PC(third_pc, -24);
                    if (dim5_pc >= 0 && dim5_pc != bass_pc) ADD_CELLO_PC(dim5_pc, -22);
                    if (seventh_pc >= 0 && seventh_pc != bass_pc) ADD_CELLO_PC(seventh_pc, -18);
                } else if (is_slash_maj3) {
                    if (fifth_pc >= 0 && fifth_pc != bass_pc) ADD_CELLO_PC(fifth_pc, -22);
                    if (root_pc != bass_pc) ADD_CELLO_PC(root_pc, -20);
                    if (seventh_pc >= 0 && seventh_pc != bass_pc) ADD_CELLO_PC(seventh_pc, -18);
                    if (ninth_pc >= 0 && ninth_pc != bass_pc) ADD_CELLO_PC(ninth_pc, -12);
                } else {
                    if (third_pc != bass_pc) ADD_CELLO_PC(third_pc, -24);
                    if (seventh_pc >= 0 && seventh_pc != bass_pc) ADD_CELLO_PC(seventh_pc, -20);
                    if (fifth_pc >= 0 && fifth_pc != bass_pc) ADD_CELLO_PC(fifth_pc, -14);
                    if (ninth_pc >= 0 && ninth_pc != bass_pc) ADD_CELLO_PC(ninth_pc, -8);
                    if (eleventh_pc >= 0 && eleventh_pc != bass_pc) ADD_CELLO_PC(eleventh_pc, -8);
                }
                ADD_CELLO_PC(root_pc, (is_final_cadence_slot && root_pc == bass_pc) ? 8 : 42);
            }
            #undef ADD_CELLO_PC

            int best_midi = -1, best_score = 999999;
            for (int ci = 0; ci < c_cnt; ++ci) {
                for (int m = lo; m <= hi; ++m) {
                    if (pc12(m) != c_pcs[ci]) continue;
                    if (PAD_PITCH_BLOCKED(m)) continue;
                    int sc = c_bonus[ci];
                    int dist = abs(m - ref_midi);
                    sc += dist * 4;
                    if (dist >= 7) sc += (dist - 5) * 14;
                    if (w.prev_count > 0 && m == w.prev_voices[0]) sc -= 10;
                    if (bass_active && bass_first_midi) {
                        if (cello && prev_cello >= 0 && pad_is_parallel58(w.prev_bass_midi, prev_cello, bass_first_midi, m)) continue;
                        if (pc12(m) == pc12(bass_first_midi) && !is_final_cadence_slot) sc += 48;
                        if (w.prev_count > 0 && w.prev_bass_midi > 0) {
                            if (!cello && pad_is_parallel58(w.prev_bass_midi, w.prev_voices[0], bass_first_midi, m)) sc += 65;
                            int cs = m - w.prev_voices[0];
                            if (bass_step != 0 && cs != 0 && ((bass_step > 0 && cs < 0) || (bass_step < 0 && cs > 0))) sc -= 14;
                        }
                    }
                    if (is_dom_resolution_target) {
                        if (w.prev_dom7_midi >= 0 && w.prev_dom7_midi - m >= 1 && w.prev_dom7_midi - m <= 2) sc -= 28;
                        if (w.prev_dom3_midi >= 0 && m - w.prev_dom3_midi == 1) sc -= 24;
                    }
                    if (guide_target_pc >= 0 && c_pcs[ci] == guide_target_pc) sc -= 24;
                    if (low_cello) sc += (piano_ticks[m - CELLO_LO] * ${LOW_CELLO.unisonCost} + 240) / 480;
                    else if (pad_bit_has(comp_rh_lo, comp_rh_hi, m)) sc += 12;
                    if (sc < best_score || (sc == best_score && m < best_midi)) {
                        best_score = sc; best_midi = m;
                    }
                }
            }
            if (best_midi >= 0) {
                solved_voices[solved_count++] = best_midi;
            }
        } else {
            /* ENSEMBLE PAD / STRINGS / CHOIR / ORGAN */
            int target_voices = (int)(ch->pad_tier < spec->max_voices ? ch->pad_tier : spec->max_voices);
            if (is_dim7 && target_voices > 2) target_voices = 2;

            int low_center = hi == 67 ? 57 : 58;
            int high_center = hi == 67 ? 64 : hi == 69 ? 65 : 67;

            struct { int pc, role_score; bool is_guide, is_essential, is_third, is_seventh, is_root, is_char; } rpcs[8];
            int rpc_cnt = 0;
            #define ADD_ROLE_PC(PC, RS, IG, IE, IT, I7, IR) do { \
                int _p = (PC); \
                if (_p >= 0 && rpc_cnt < 8 && (allowed_pcs & (1u << _p))) { \
                    bool _dup = false; \
                    for (int _u = 0; _u < rpc_cnt; ++_u) if (rpcs[_u].pc == _p) _dup = true; \
                    if (!_dup) { \
                        bool _ich = is_borrowed_color && ((char_mask & (1u << _p)) != 0u); \
                        rpcs[rpc_cnt].pc = _p; \
                        rpcs[rpc_cnt].role_score = (RS) - (_ich ? 34 : 0); \
                        rpcs[rpc_cnt].is_guide = (IG); rpcs[rpc_cnt].is_essential = (IE); \
                        rpcs[rpc_cnt].is_third = (IT); rpcs[rpc_cnt].is_seventh = (I7); \
                        rpcs[rpc_cnt].is_root = (IR); rpcs[rpc_cnt].is_char = _ich; \
                        ++rpc_cnt; \
                    } \
                } \
            } while (0)

            int root_pen = (bass_active && (bass_pc_mask & (1u << root_pc))) ? 12 : -8;

            if (is_dim7) {
                for (int di = 0; di < 4; ++di) {
                    int iv = di * 3;
                    ADD_ROLE_PC(pc12(root_pc + iv), -20, true, true, iv == 3, iv == 9, iv == 0);
                }
            } else if (is_sus4) {
                ADD_ROLE_PC(third_pc, -38, true, true, true, false, false);
                if (seventh_pc >= 0) ADD_ROLE_PC(seventh_pc, -24, true, false, false, true, false);
                if (ninth_pc >= 0) ADD_ROLE_PC(ninth_pc, -16, false, false, false, false, false);
                if (fifth_pc >= 0) ADD_ROLE_PC(fifth_pc, -12, false, false, false, false, false);
                ADD_ROLE_PC(root_pc, root_pen, false, false, false, false, true);
            } else if (is_sus2) {
                ADD_ROLE_PC(third_pc, -34, true, true, true, false, false);
                if (fifth_pc >= 0) ADD_ROLE_PC(fifth_pc, -18, false, false, false, false, false);
                if (seventh_pc >= 0) ADD_ROLE_PC(seventh_pc, -16, true, false, false, true, false);
                ADD_ROLE_PC(root_pc, -8, false, false, false, false, true);
            } else if (is_half_dim) {
                ADD_ROLE_PC(third_pc, -28, true, true, true, false, false);
                if (seventh_pc >= 0) ADD_ROLE_PC(seventh_pc, -24, true, false, false, true, false);
                if (dim5_pc >= 0) ADD_ROLE_PC(dim5_pc, -22, true, false, false, false, false);
                if (eleventh_pc >= 0) ADD_ROLE_PC(eleventh_pc, -10, false, false, false, false, false);
                ADD_ROLE_PC(root_pc, root_pen, false, false, false, false, true);
            } else if (is_slash_maj3) {
                if (seventh_pc >= 0) ADD_ROLE_PC(seventh_pc, -30, true, false, false, true, false);
                if (fifth_pc >= 0) ADD_ROLE_PC(fifth_pc, -24, false, false, false, false, false);
                ADD_ROLE_PC(root_pc, -22, false, false, false, false, true);
                if (ninth_pc >= 0) ADD_ROLE_PC(ninth_pc, -16, false, false, false, false, false);
                ADD_ROLE_PC(third_pc, 24, false, false, true, false, false);
            } else if (is_dom_func) {
                ADD_ROLE_PC(third_pc, -32, true, true, true, false, false);
                if (seventh_pc >= 0) ADD_ROLE_PC(seventh_pc, -30, true, false, false, true, false);
                if (thirteenth_pc >= 0) ADD_ROLE_PC(thirteenth_pc, -16, false, false, false, false, false);
                if (ninth_pc >= 0) ADD_ROLE_PC(ninth_pc, -14, false, false, false, false, false);
                if (fifth_pc >= 0) ADD_ROLE_PC(fifth_pc, -10, false, false, false, false, false);
                ADD_ROLE_PC(root_pc, root_pen, false, false, false, false, true);
            } else {
                bool triad_needs_third = (seventh_pc < 0);
                ADD_ROLE_PC(third_pc, triad_needs_third ? -36 : -30, true, triad_needs_third, true, false, false);
                if (seventh_pc >= 0) ADD_ROLE_PC(seventh_pc, -26, true, has_maj7 && has_min3, false, true, false);
                if (fifth_pc >= 0) ADD_ROLE_PC(fifth_pc, -14, false, false, false, false, false);
                if (ninth_pc >= 0) ADD_ROLE_PC(ninth_pc, -12, false, false, false, false, false);
                if (eleventh_pc >= 0) ADD_ROLE_PC(eleventh_pc, -10, false, false, false, false, false);
                ADD_ROLE_PC(root_pc, root_pen, false, false, false, false, true);
            }
            #undef ADD_ROLE_PC

            PadCandidateC cands[20];
            int cand_cnt = 0;
            for (int r = 0; r < rpc_cnt; ++r) {
                for (int m = lo; m <= hi && cand_cnt < 20; ++m) {
                    if (pc12(m) != rpcs[r].pc) continue;
                    if (PAD_PITCH_BLOCKED(m)) continue;
                    int sc = rpcs[r].role_score;
                    if (comp_rh_top >= 68 && m == comp_rh_top) sc += 18;
                    else if (pad_bit_has(comp_rh_lo, comp_rh_hi, m)) sc += 6;
                    if (guide_target_pc >= 0 && rpcs[r].pc == guide_target_pc) sc -= 28;
                    for (int p = 0; p < w.prev_count; ++p) if (w.prev_voices[p] == m) { sc -= 18; break; }
                    if (is_dim7 && w.prev_count > 0) {
                        int min_step = 99;
                        for (int p = 0; p < w.prev_count; ++p) {
                            int d = abs(m - w.prev_voices[p]);
                            if (d < min_step) min_step = d;
                        }
                        if (min_step <= 1) sc -= 26;
                        else if (min_step == 2) sc -= 10;
                    }
                    if (is_dom_resolution_target) {
                        if (w.prev_dom7_midi >= 0 && rpcs[r].is_third && w.prev_dom7_midi - m >= 1 && w.prev_dom7_midi - m <= 2) sc -= 36;
                        else if (w.prev_dom7_midi >= 0 && w.prev_dom7_midi - m >= 1 && w.prev_dom7_midi - m <= 2) sc -= 20;
                        if (w.prev_dom3_midi >= 0 && rpcs[r].is_root && m - w.prev_dom3_midi == 1) sc -= 32;
                    }
                    cands[cand_cnt++] = (PadCandidateC){
                        m, rpcs[r].pc, sc,
                        rpcs[r].is_guide, rpcs[r].is_essential, rpcs[r].is_third,
                        rpcs[r].is_seventh, rpcs[r].is_root, rpcs[r].is_char
                    };
                }
            }
            /* Insertion sort by midi ascending (unique midi -> deterministic order). */
            for (int a = 1; a < cand_cnt; ++a) {
                PadCandidateC key = cands[a];
                int b = a - 1;
                while (b >= 0 && cands[b].midi > key.midi) { cands[b + 1] = cands[b]; --b; }
                cands[b + 1] = key;
            }

            bool has_essential_cand = false, has_guide_cand = false, has_char_cand = false;
            for (int a = 0; a < cand_cnt; ++a) {
                if (cands[a].is_essential) has_essential_cand = true;
                if (cands[a].is_guide) has_guide_cand = true;
                if (cands[a].is_char) has_char_cand = true;
            }
            int prev_lo = w.prev_count > 0 ? w.prev_voices[0] : low_center;
            int prev_mid = w.prev_count >= 3 ? w.prev_voices[1] : (w.prev_count == 2 ? (w.prev_voices[0] + w.prev_voices[1]) / 2 : 62);
            int prev_hi = w.prev_count > 0 ? w.prev_voices[w.prev_count - 1] : high_center;

            #define PAD_TOP_LEAP_PEN(TOP) ((w.prev_count > 0 && abs((TOP) - prev_hi) >= 7) ? (abs((TOP) - prev_hi) - 5) * 18 : 0)
            #define PAD_DOM7_HIT(M) (w.prev_dom7_midi - (M) >= 1 && w.prev_dom7_midi - (M) <= 2)

            for (int n = target_voices; n >= 1; --n) {
                if (cand_cnt < n) continue;
                int best_sc = 999999;
                int best_m[3] = {0, 0, 0};
                bool found = false;
                if (n == 1) {
                    for (int a = 0; a < cand_cnt; ++a) {
                        int vl = w.prev_count > 0 ? abs(cands[a].midi - prev_hi) * 3 : 0;
                        int sc = cands[a].role_score + vl + PAD_TOP_LEAP_PEN(cands[a].midi);
                        if (is_dom_resolution_target && w.prev_dom7_midi >= 0 && !PAD_DOM7_HIT(cands[a].midi)) sc += 52;
                        if (has_essential_cand && !cands[a].is_essential) sc += 30;
                        if (sc < best_sc) {
                            best_sc = sc;
                            best_m[0] = cands[a].midi; found = true;
                        }
                    }
                } else if (n == 2) {
                    for (int a = 0; a < cand_cnt; ++a) {
                        for (int b = a + 1; b < cand_cnt; ++b) {
                            if (cands[a].pc == cands[b].pc) continue;
                            int gap = cands[b].midi - cands[a].midi;
                            if (gap < 3) continue;
                            int sc = cands[a].role_score + cands[b].role_score;
                            if (gap < 5) sc += 26;
                            else if (gap >= 5 && gap <= 10) sc -= 8;
                            else if (gap > 14) sc += (gap - 14) * 4;
                            if (gap == 11 && !(has_maj7 && cands[b].is_seventh)) sc += 24;
                            if (has_guide_cand && !cands[a].is_guide && !cands[b].is_guide) sc += 75;
                            if (has_essential_cand && !cands[a].is_essential && !cands[b].is_essential) sc += (is_sus4 || is_sus2) ? 90 : 45;
                            if (has_char_cand && !cands[a].is_char && !cands[b].is_char) sc += 36;
                            if (is_dom7 && !is_slash_maj3 && ((cands[a].is_third && cands[b].is_seventh) || (cands[a].is_seventh && cands[b].is_third))) sc -= 20;
                            sc += (abs(cands[a].midi - low_center) + abs(cands[b].midi - high_center)) * 2;
                            if (w.prev_count > 0) {
                                sc += (abs(cands[a].midi - prev_lo) + abs(cands[b].midi - prev_hi)) * 3;
                                sc += PAD_TOP_LEAP_PEN(cands[b].midi);
                                if (w.prev_count >= 2 && pad_is_parallel58(prev_lo, prev_hi, cands[a].midi, cands[b].midi)) sc += 55;
                            }
                            if (is_dom_resolution_target && w.prev_dom7_midi >= 0 &&
                                !PAD_DOM7_HIT(cands[a].midi) && !PAD_DOM7_HIT(cands[b].midi)) sc += 52;
                            if (sc < best_sc) {
                                best_sc = sc;
                                best_m[0] = cands[a].midi; best_m[1] = cands[b].midi; found = true;
                            }
                        }
                    }
                } else {
                    for (int a = 0; a < cand_cnt; ++a) {
                        for (int b = a + 1; b < cand_cnt; ++b) {
                            if (cands[a].pc == cands[b].pc) continue;
                            int g1 = cands[b].midi - cands[a].midi;
                            if (g1 < 3) continue;
                            for (int k = b + 1; k < cand_cnt; ++k) {
                                if (cands[k].pc == cands[a].pc || cands[k].pc == cands[b].pc) continue;
                                int g2 = cands[k].midi - cands[b].midi;
                                if (g2 < 3) continue;
                                int span = cands[k].midi - cands[a].midi;
                                if (span < 7 || span > 17) continue;
                                int sc = cands[a].role_score + cands[b].role_score + cands[k].role_score;
                                if (g1 < 4) sc += 18;
                                if (span < 9) sc += 16;
                                if (span == 11 && !(has_maj7 && cands[k].is_seventh)) sc += 24;
                                if (has_guide_cand && !cands[a].is_guide && !cands[b].is_guide && !cands[k].is_guide) sc += 75;
                                if (has_essential_cand && !cands[a].is_essential && !cands[b].is_essential && !cands[k].is_essential) {
                                    sc += (is_sus4 || is_sus2) ? 90 : 45;
                                }
                                if (has_char_cand && !cands[a].is_char && !cands[b].is_char && !cands[k].is_char) sc += 36;
                                if (is_dom7 && !is_slash_maj3 &&
                                    (cands[a].is_third || cands[b].is_third || cands[k].is_third) &&
                                    (cands[a].is_seventh || cands[b].is_seventh || cands[k].is_seventh)) {
                                    sc -= 18;
                                }
                                sc += (abs(cands[a].midi - low_center) + abs(cands[b].midi - 62) + abs(cands[k].midi - high_center)) * 2;
                                if (w.prev_count > 0) {
                                    sc += (abs(cands[a].midi - prev_lo) + abs(cands[b].midi - prev_mid) + abs(cands[k].midi - prev_hi)) * 3;
                                    sc += PAD_TOP_LEAP_PEN(cands[k].midi);
                                    if (w.prev_count >= 2) {
                                        if (pad_is_parallel58(prev_lo, prev_hi, cands[a].midi, cands[k].midi)) sc += 55;
                                        if (w.prev_count >= 3) {
                                            if (pad_is_parallel58(prev_lo, prev_mid, cands[a].midi, cands[b].midi)) sc += 45;
                                            if (pad_is_parallel58(prev_mid, prev_hi, cands[b].midi, cands[k].midi)) sc += 45;
                                        }
                                    }
                                }
                                if (is_dom_resolution_target && w.prev_dom7_midi >= 0 &&
                                    !PAD_DOM7_HIT(cands[a].midi) && !PAD_DOM7_HIT(cands[b].midi) && !PAD_DOM7_HIT(cands[k].midi)) sc += 52;
                                if (sc < best_sc) {
                                    best_sc = sc;
                                    best_m[0] = cands[a].midi; best_m[1] = cands[b].midi; best_m[2] = cands[k].midi; found = true;
                                }
                            }
                        }
                    }
                }
                if (found) {
                    for (int u = 0; u < n; ++u) solved_voices[u] = best_m[u];
                    solved_count = n;
                    break;
                }
            }
            #undef PAD_TOP_LEAP_PEN
            #undef PAD_DOM7_HIT
        }
        if (solved_count == 0) {
            pad_reset_lanes(&w);
            w.prev_was_dom = is_effective_dom;
            w.prev_dom_root = root_pc;
            if (bass_first_midi) w.prev_bass_midi = bass_first_midi;
            continue;
        }

        /* Quantize the shared section energy before any float narrowing. */
        int energy_pct = (int)lround(100 * (ch->section_energy > 0 ? ch->section_energy :
            phrase_energy(score_start_tick / 480.0f, ch->cycle_index, cycles, bars)));
        if (energy_pct < 0) energy_pct = 0;
        if (energy_pct > 100) energy_pct = 100;
        int style_trim = style == 1 ? -6 : style == 0 ? -4 : style == 2 ? -2 : 0;
        int swell_boost = ch->pad_swell == 2u ? 5 : ch->pad_swell == 3u ? -6 : 0;
        int vel_lo = spec->solo_line ? 48 : 42;
        int vel_hi = spec->solo_line ? 78 : 72;
        int base_vel = ((int)spec->base_vel * (84 + (energy_pct * 24) / 100)) / 100 + style_trim + swell_boost;
        if (base_vel < vel_lo) base_vel = vel_lo;
        if (base_vel > vel_hi) base_vel = vel_hi;

        bool same_section = w.can_tie_from_prev && w.prev_section_idx == ch->cycle_index;
        bool phrase_boundary = (ch->pad_flags & PAD_START_PHRASE) && (score_start_tick % 1920 == 0);
        /* Backfill a safe passing step only once both ends of the line are known. */
        if (motion == PAD_LINE && same_section && !phrase_boundary && w.prev_pass_mask) {
            int source = w.prev_voices[0];
            int delta = solved_voices[0] - source;
            if (abs(delta) == 3 || abs(delta) == 4) {
                for (int step = 2; step >= abs(delta) - 2; --step) {
                    int m = source + (delta > 0 ? step : -step);
                    if (!(w.prev_pass_mask & (1u << pc12(m)))) continue;
                    if (w.prev_bass_midi && bass_first_midi &&
                        pad_is_parallel58(w.prev_bass_midi, m, bass_first_midi, solved_voices[0])) continue;
                    size_t idx = w.prev_lane_idx[0];
                    int vel = out->items[idx].velocity - 8;
                    if (vel < vel_lo) vel = vel_lo;
                    PianoNoteEvent ev = {
                        .midi_note = m, .is_rh = true, .grid_tick = (uint32_t)w.prev_pass_tick,
                        .grid_duration = out->items[idx].grid_tick + out->items[idx].grid_duration - (uint32_t)w.prev_pass_tick,
                        .pad_release = out->items[idx].pad_release,
                        .velocity = vel, .chord_index = (uint16_t)(i - 1), .original_pitch = m
                    };
                    if (!note_array_push(out, ev)) goto rollback;
                    out->items[idx].grid_duration = (uint32_t)(w.prev_pass_tick - 36 - w.prev_on_tick[0]);
                    out->items[idx].pad_release = 36u;
                    break;
                }
            }
        }
        w.prev_pass_mask = 0u;
        if (motion == PAD_LINE && score_dur_tick >= 1920 && !is_hard_cut && !ch->directive.hold) {
            w.prev_pass_tick = pass_tick;
            if (w.prev_pass_tick - entry_tick >= 960 && release_tick - w.prev_pass_tick >= min_attack_ticks) {
                for (int m = solved_voices[0] - 2; m <= solved_voices[0] + 2; ++m) {
                    if (m < lo || m > hi) continue;
                    uint16_t bit = (uint16_t)(1u << pc12(m));
                    if ((pass_scale & bit) && !((bass_pc_mask | avoid_mask | sharp_alter_mask | bass_b9_mask) & bit) &&
                        !(pass_blocked & pad_key_bit(m))) {
                        w.prev_pass_mask |= bit;
                    }
                }
            }
        }
        #undef PAD_PITCH_BLOCKED
        #undef PAD_BLOCKED_BY

        /* Keep real common tones. Pedal can span the whole four-bar phrase. */
        size_t next_lane_idx[3] = {0, 0, 0};
        int32_t next_on_tick[3] = {0, 0, 0};
        bool any_new_attack = false;
        uint8_t next_tie_chain[3] = {0, 0, 0};

        for (int k = 0; k < solved_count; ++k) {
            int m = solved_voices[k];
            bool tied = false;
            if (same_section && !phrase_boundary) {
                for (int p = 0; p < w.prev_count; ++p) {
                    if (w.prev_voices[p] == m && w.prev_tie_chain[p] < (motion == PAD_PEDAL ? 7u : 2u) &&
                        release_tick - w.prev_on_tick[p] <= (motion == PAD_PEDAL ? PAD_MAX_TIE_TICKS : 3840)) {
                        size_t idx = w.prev_lane_idx[p];
                        if (idx < out->count) {
                            out->items[idx].grid_duration = (uint32_t)(release_tick - w.prev_on_tick[p]);
                            out->items[idx].pad_release = is_hard_cut ? 0u : 36u;
                            next_lane_idx[k] = idx;
                            next_on_tick[k] = w.prev_on_tick[p];
                            next_tie_chain[k] = (uint8_t)(w.prev_tie_chain[p] + 1u);
                            tied = true;
                            break;
                        }
                    }
                }
            }
            if (!tied) {
                any_new_attack = true;
                int32_t on_tick = entry_tick;
                if (motion == PAD_BLOOM) on_tick += pad_bloom_delay(style, k, release_tick - entry_tick);
                size_t idx = out->count;
                PianoNoteEvent ev = {
                    .midi_note = m, .is_rh = true, .grid_tick = (uint32_t)on_tick,
                    .grid_duration = (uint32_t)(release_tick - on_tick),
                    .pad_release = is_hard_cut ? 0u : 36u,
                    .velocity = base_vel, .chord_index = (uint16_t)i, .original_pitch = m
                };
                if (!note_array_push(out, ev)) goto rollback;
                next_lane_idx[k] = idx;
                next_on_tick[k] = on_tick;
                next_tie_chain[k] = 0u;
            }
        }

        if (!pad_expression_write(expression, &w.last_expression, entry_tick, release_tick - entry_tick,
                energy_pct, ch->pad_swell, ch->directive.hold == 1u, !same_section, any_new_attack,
                is_hard_cut, style == 1)) goto rollback;
        if (cello && bass_first_midi) w.last_cello = solved_voices[0];
        if (is_hard_cut) {
            pad_reset_lanes(&w);
        } else {
            w.prev_count = solved_count;
            for (int k = 0; k < solved_count; ++k) {
                w.prev_voices[k] = solved_voices[k];
                w.prev_lane_idx[k] = next_lane_idx[k];
                w.prev_on_tick[k] = next_on_tick[k];
                w.prev_tie_chain[k] = next_tie_chain[k];
            }
            w.prev_section_idx = ch->cycle_index;
            w.can_tie_from_prev = true;
            w.prev_dom7_midi = -1;
            w.prev_dom3_midi = -1;
            if (is_effective_dom) {
                for (int k = 0; k < solved_count; ++k) {
                    if (seventh_pc >= 0 && w.prev_dom7_midi < 0 && pc12(solved_voices[k]) == seventh_pc) w.prev_dom7_midi = solved_voices[k];
                    if (!is_sus4 && w.prev_dom3_midi < 0 && pc12(solved_voices[k]) == third_pc) w.prev_dom3_midi = solved_voices[k];
                }
            }
        }
        w.prev_was_dom = is_effective_dom;
        w.prev_dom_root = root_pc;
        w.prev_bass_midi = bass_active ? bass_first_midi : 0;
    }
    w.next_slot = end_slot;
    *state = w;
    input->bass_pos = bass_pos;
    input->piano_pos = piano_pos;
    return true;

rollback:
    if (expression) expression->count = first_expression;
    out->count = first;
    for (int k = 0; k < state->prev_count; ++k) {
        PianoNoteEvent *n = &out->items[state->prev_lane_idx[k]];
        n->grid_duration = old_duration[k];
        n->pad_release = old_release[k];
    }
    return false;
}

/* Advance [state->next_slot, end_slot) on caller-owned storage. */
static inline bool write_pad_until(const ChordArray *score, int bars, const NoteArray *bass,
                                   const NoteArray *piano, const GeneratorOptions *o, NoteArray *out,
                                   PadWriteState *state, size_t end_slot, PadExpressionBuffer *expression) {
    if (end_slot < state->next_slot || end_slot > score->count) return false;
    if (!pad_is_enabled(o)) {
        for (; state->next_slot < end_slot; ++state->next_slot)
            state->cursor += (int32_t)lroundf((float)score->items[state->next_slot].duration_beats * 480);
        return true;
    }
    NoteArray fixed = *out;
    fixed.fixed_capacity = true;
    PadReadHeads input = pad_read_heads(bass, piano);
    if (!pad_write_slots(score, bars, bass, piano, o, &fixed, state, end_slot, &input, expression)) return false;
    out->count = fixed.count;
    return true;
}

/* Whole-score host compatibility, using the same advancing slot writer. */
static inline bool write_pad_score(const ChordArray *score, int bars, const NoteArray *bass,
                                   const NoteArray *piano, const GeneratorOptions *o,
                                   int block_bars, NoteArray *out, PadExpressionBuffer *expression) {
    if (block_bars != 2 && block_bars != 4) return false;
    if (!score->count || !pad_is_enabled(o)) return true;
    const size_t first_expression = expression ? expression->count : 0;
    const size_t first = out->count;
    PadWriteState state = {0};
    PadReadHeads input = pad_read_heads(bass, piano);
    size_t end = 0;
    int32_t cursor = 0;
    for (int32_t limit = 1920 * block_bars; end < score->count; limit += 1920 * block_bars) {
        while (end < score->count && cursor < limit) {
            cursor += (int32_t)lroundf((float)score->items[end].duration_beats * 480);
            ++end;
        }
        if (!pad_write_slots(score, bars, bass, piano, o, out, &state, end, &input, expression)) {
            if (expression) expression->count = first_expression;
            out->count = first;
            return false;
        }
    }
    return true;
}

/* L4. Recheck actual intervals after swing, rolls and note-offs. A hard
 * stop stays absolute. The host may cut a gate but never revoice a part. */
static inline int32_t pad_host_tick(int32_t grid, const GeneratorOptions *o, const MasterClockBus *clock) {
    return (int32_t)lround(host_grid_position(grid, false, o, clock));
}

static inline void perform_pad_expression(PadExpressionBuffer *expression, size_t first,
        const GeneratorOptions *o, const MasterClockBus *clock) {
    if (!expression) return;
    for (size_t i = first; i < expression->count; ++i) {
        PadExpressionPoint *p = &expression->items[i];
        p->tick = (uint32_t)pad_host_tick((int32_t)p->grid_tick, o, clock);
    }
}

static inline int32_t pad_safe_end(const NoteArray *track, size_t *lo, bool piano, bool cello,
                                   int midi, int32_t on, int32_t off) {
    if (!track) return off;
    for (size_t j = *lo; j < track->count; ++j) {
        const PianoNoteEvent *n = &track->items[j];
        int32_t from = (int32_t)lround(n->start_beat * 480);
        if (from >= off - 24) break;
        int32_t to = (int32_t)lround((n->start_beat + n->duration_beats) * 480);
        if (to <= on + 24) { if (j == *lo) ++*lo; continue; }
        if (piano) {
            if (n->is_rh && (to - from < 168 || (n->comp_flags & GA_NOTE_GRACE))) continue;
            if (!(pad_comp_conflicts(n->midi_note, n->is_rh) & pad_key_bit(midi))) continue;
        } else {
            const int gap = midi - n->midi_note;
            if ((!cello ? gap >= 10 : midi >= 53) && pc12(gap) != 1) continue;
        }
        return from - 6;
    }
    return off;
}

/* Notes below first are already projected. Include them in gate closure
 * so the next block can end any overlapping key without warping it twice. */
static inline bool perform_pad_range(const NoteArray *bass, const NoteArray *piano, const GeneratorOptions *o,
                                     const MasterClockBus *clock, NoteArray *out, size_t first, int bars) {
    if (first > out->count) return false;
    const bool cello = resolve_l1_instruments(o).pad_spec->solo_line != 0u;
    size_t keep = first, bass_pos = 0, comp_pos = 0;
    for (size_t i = first; i < out->count; ++i) {
        PianoNoteEvent n = out->items[i];
        const int32_t on = pad_host_tick((int32_t)n.grid_tick, o, clock);
        int32_t off = (int32_t)n.grid_tick + n.grid_duration;
        off = pad_host_tick(off + n.pad_release, o, clock) - n.pad_release;
        off = pad_safe_end(bass, &bass_pos, false, cello, n.midi_note, on, off);
        off = pad_safe_end(piano, &comp_pos, true, cello, n.midi_note, on, off);
        if (off - on < (cello ? 240 : 600)) continue;
        n.start_beat = on / 480.0f;
        n.duration_beats = (off-on) / 480.0f;
        out->items[keep++] = n;
    }
    out->count = keep;
    close_pitched_gates(out, 0, bars * 4, false, transport_step_ticks((float)o->tempo_bpm));
    return true;
}

static inline bool apply_pad_track(const ChordArray *score, int bars, const NoteArray *bass,
                                   const NoteArray *piano, const GeneratorOptions *o,
                                   const MasterClockBus *clock, NoteArray *out, PadExpressionBuffer *expression) {
    const size_t first = out->count;
    const size_t first_expression = expression ? expression->count : 0;
    if (!write_pad_score(score, bars, bass, piano, o, 4, out, expression)) return false;
    perform_pad_expression(expression, first_expression, o, clock);
    if (out->count == first) return true;
    NoteArray added = {out->items + first, out->count - first, out->count - first, true};
    if (!perform_pad_range(bass, piano, o, clock, &added, 0, bars)) return false;
    out->count = first + added.count;
    return true;
}

${streamSource}
_Static_assert(ARR_BEAT_TICKS == ${MIDI_PPQN} && ARR_BAR_TICKS == 4 * ARR_BEAT_TICKS,
               "Stream and MIDI must share straight tick units");

/* Optional repeat on the host, after projection. Keep one zero-initialized
 * row per MIDI channel across pulls. Supply the first and last FF 51 values
 * in us/quarter (40..200 BPM) and feed the final MIDI keys in attack order.
 * For COMP, pass the last CC64 interval if it reaches the seam. A zero return
 * omits an unplayably short tail, without changing the next downbeat. */
typedef struct {
    uint32_t end_tick, first_us, last_us;
    uint8_t lead[128];
} MidiLoopGates;

static inline uint32_t loop_note_off_tick(MidiLoopGates *g, uint8_t key, uint32_t on, uint32_t off,
                                          uint32_t pedal_down, uint32_t *pedal_up) {
    if (!g || key >= 128 || !g->first_us || !g->last_us) return off;
    const uint32_t step = 5000u * ARR_BEAT_TICKS;
    const uint64_t elapsed = (uint64_t)on * g->first_us;
    if (elapsed < step && !g->lead[key])
        g->lead[key] = (uint8_t)((step - (uint32_t)elapsed + g->last_us - 1u) / g->last_us);
    if (!g->lead[key]) return off;
    if (g->end_tick <= g->lead[key]) return 0;
    const uint32_t limit = g->end_tick - g->lead[key];
    if (off > limit) {
        if (limit <= on || (uint64_t)(limit - on) * g->last_us < step) return 0;
        off = limit;
    }
    if (pedal_up && pedal_down < off && *pedal_up > limit) *pedal_up = limit;
    return off;
}

static inline uint32_t fnv_word(uint32_t hash, uint32_t value) {
    for (int i = 0; i < 4; ++i, value >>= 8) hash = (hash ^ (value & 255u)) * 0x01000193u;
    return hash;
}
/* The host digest is incremental. Fold lanes only after all blocks arrive,
 * so a chord split between pulls has the same fingerprint as a full take. */
typedef struct { uint32_t lanes[4][128], expression, expression_count; } ArrangementDigest;

static inline void arrangement_digest_begin(ArrangementDigest *d) {
    d->expression = 0x811c9dc5u;
    d->expression_count = 0;
    for (int t = 0; t < 4; ++t)
        for (int k = 0; k < 128; ++k) d->lanes[t][k] = 0x811c9dc5u;
}

static inline void arrangement_digest_add(ArrangementDigest *d, const ArrangementBlock *block) {
    for (size_t i = 0; i < block->expression_count; ++i) {
        const PadExpressionPoint *p = block->expression + i;
        d->expression = fnv_word(fnv_word(d->expression, p->tick), p->value);
        ++d->expression_count;
    }
    const PianoNoteEvent *parts[3] = {block->comp, block->bass, block->pad};
    const size_t counts[3] = {block->comp_count, block->bass_count, block->pad_count};
    for (int t = 0; t < 3; ++t) for (size_t i = 0; i < counts[t]; ++i) {
        const PianoNoteEvent *n = parts[t] + i;
        uint32_t *h = &d->lanes[t][n->midi_note];
        *h = fnv_word(fnv_word(fnv_word(*h, n->velocity), lround(n->start_beat * 480)),
            lround((n->start_beat + n->duration_beats) * 480));
    }
    for (size_t i = 0; i < block->drum_count; ++i) {
        const DrumEvent *n = block->drums + i;
        uint32_t *h = &d->lanes[3][gm_drum_midi_note(n->piece)];
        *h = fnv_word(fnv_word(fnv_word(*h, n->velocity), lround(n->start_beat * 480)),
            lround((n->start_beat + n->duration_beats) * 480));
    }
}

static inline uint32_t arrangement_digest_end(const ArrangementDigest *d, const GeneratorOptions *o,
        const MasterClockBus *clock, const ChordArray *score) {
    const uint32_t offset = 0x811c9dc5u;
    uint32_t h = fnv_word(offset, (uint32_t)(o->tempo_bpm * 1000));
    double written = 0;
    for (size_t i = 0; i < score->count; ++i) {
        const ChordSpec *ch = &score->items[i];
        h = fnv_word(h, pc12(o->key_root_pc + ch->rel_root) | (pc12(o->key_root_pc + ch->rel_bass) << 8));
        double on = chord_change_grid(score, i, written, o, clock->contract);
        written += ch->duration_beats;
        double off = chord_change_grid(score, i + 1, written, o, clock->contract);
        h = fnv_word(h, lround(480 * round_beat(warp_by_groove_bpm(on, false, clock->contract, o->tempo_bpm))));
        h = fnv_word(h, lround(480 * round_beat(warp_by_groove_bpm(off, false, clock->contract, o->tempo_bpm))));
    }
    for (int t = 0; t < 4; ++t)
        for (int k = 0; k < 128; ++k) h = fnv_word(h, d->lanes[t][k]);
    if (d->expression_count) h = fnv_word(fnv_word(h, d->expression_count), d->expression);
    return h;
}

static inline uint32_t arrangement_checksum(const GeneratorOptions *o, const MasterClockBus *clock,
        const ChordArray *score, const NoteArray *piano, const NoteArray *bass, const NoteArray *pad, const DrumArray *drums,
        const PadExpressionBuffer *expression) {
    ArrangementDigest digest;
    arrangement_digest_begin(&digest);
    const ArrangementBlock full = {
        .comp = piano ? piano->items : NULL, .comp_count = piano ? piano->count : 0,
        .bass = bass ? bass->items : NULL, .bass_count = bass ? bass->count : 0,
        .pad = pad ? pad->items : NULL, .pad_count = pad ? pad->count : 0,
        .expression = expression ? expression->items : NULL, .expression_count = expression ? expression->count : 0,
        .drums = drums->items, .drum_count = drums->count
    };
    arrangement_digest_add(&digest, &full);
    return arrangement_digest_end(&digest, o, clock, score);
}

/* ---- Top-Down Unique Seed Sandbox Funnel (1:1 parity with TS seedFunnel.ts) ---- */
static const uint8_t ESP_RODATA SEED_STYLE_MINOR_PCT[5] = { ${STYLE_MINOR_PCT.join(', ')} };
static const uint8_t ESP_RODATA SEED_STYLE_PAD_PCT[5] = { ${STYLE_PAD_PCT.join(', ')} };
static const uint8_t ESP_RODATA SEED_GROOVE_BPM_MIN[10] = { ${GROOVE_BPM_MIN.join(', ')} };
static const uint8_t ESP_RODATA SEED_GROOVE_BPM_MAX[10] = { ${GROOVE_BPM_MAX.join(', ')} };
static const uint8_t ESP_RODATA SEED_STYLE_FORM_COUNT[5] = { ${STYLES.map(s => STYLE_FORM_OPTIONS[s].length).join(', ')} };
enum { SEED_MAX_STYLE_FORMS = ${Math.max(...STYLES.map(style => STYLE_FORM_OPTIONS[style].length))} };
static const uint8_t ESP_RODATA SEED_STYLE_FORM_IDS[5][SEED_MAX_STYLE_FORMS] = {
    ${STYLES.map(s => '{ ' + STYLE_FORM_OPTIONS[s].map(o => songFormEnum(o.id)).join(', ') + ' }').join(',\n    ')}
};
static const uint8_t ESP_RODATA SEED_STYLE_FORM_WEIGHTS[5][SEED_MAX_STYLE_FORMS] = {
    ${STYLES.map(s => '{ ' + STYLE_FORM_WEIGHTS[s].join(', ') + ' }').join(',\n    ')}
};
static const AuditionTextureId ESP_RODATA SEED_DEFAULT_AUDITION[10] = {
    ${GROOVE_MODES.map(g => AUDITION_TEXTURE_C_ENUM[DEFAULT_AUDITION_BY_GROOVE[g] ?? 'groove_comp']).join(', ')}
};

static inline uint32_t seed_mix32(uint32_t x) {
    x += 0x9e3779b9u;
    x = (x ^ (x >> 16)) * 0x85ebca6bu;
    x = (x ^ (x >> 13)) * 0xc2b2ae35u;
    return x ^ (x >> 16);
}

static inline bool seed_simple_texture(uint32_t style_root) {
    return (seed_mix32(style_root ^ 0x${SEED_TEXTURE_DOMAIN.toString(16)}u) & 1u) != 0u;
}

static inline uint8_t seed_pick_weighted_form(uint8_t style, uint32_t roll100) {
    uint32_t rem = roll100;
    for (uint8_t i = 0; i < SEED_STYLE_FORM_COUNT[style]; ++i) {
        if (rem < SEED_STYLE_FORM_WEIGHTS[style][i]) return SEED_STYLE_FORM_IDS[style][i];
        rem -= SEED_STYLE_FORM_WEIGHTS[style][i];
    }
    return SEED_STYLE_FORM_IDS[style][0];
}

/* Pure seed resolver: Seed -> Style -> Groove/Key/Mode/Complexity -> BPM -> Form -> Band.
   Pass style_override = -1 for full top-of-funnel Style roll, or 0..4 to pin Style. */
typedef struct {
    uint8_t style, groove, key_root_pc, tempo_bpm, song_form;
    uint8_t drum_kit_variant, pop_b_kit_program;
    bool song_minor, simple_texture, pad_assigned;
} SeedCoreFields;

/* The search and full resolver share these integer draws. No ABC palette is needed for L1. */
static inline SeedCoreFields resolve_seed_core(uint32_t seed, int style_override) {
    const uint8_t style = (style_override >= 0 && style_override < 5)
        ? (uint8_t)style_override
        : (uint8_t)(seed_mix32(seed ^ 0x5354594cu) % 5u);
    const uint32_t style_root = seed_mix32(seed ^ ((uint32_t)(style + 1u) * 0x27d4eb2du));
    const uint8_t groove = (uint8_t)(style * 2u + (seed_mix32(style_root ^ 0x47525631u) & 1u));
    const uint32_t bpm_steps = (SEED_GROOVE_BPM_MAX[groove] - SEED_GROOVE_BPM_MIN[groove]) / 2u + 1u;
    return (SeedCoreFields){
        .style = style,
        .groove = groove,
        .key_root_pc = (uint8_t)(seed_mix32(style_root ^ 0x4b455931u) % 12u),
        .song_minor = (seed_mix32(style_root ^ 0x4d4f4431u) % 100u) < SEED_STYLE_MINOR_PCT[style],
        .simple_texture = seed_simple_texture(style_root),
        .tempo_bpm = (uint8_t)(SEED_GROOVE_BPM_MIN[groove] + (seed_mix32(style_root ^ 0x42504d31u) % bpm_steps) * 2u),
        .song_form = seed_pick_weighted_form(style, seed_mix32(style_root ^ 0x46524d31u) % 100u),
        .drum_kit_variant = (uint8_t)(seed_mix32(style_root ^ 0x44524d31u) & 1u),
        .pop_b_kit_program = (seed_mix32(style_root ^ 0x504f5042u) & 1u) ? 24u : 16u,
        .pad_assigned = (seed_mix32(style_root ^ 0x50414430u) % 100u) < SEED_STYLE_PAD_PCT[style]
    };
}

static inline GeneratorOptions resolve_seed_options(uint32_t seed, int style_override) {
    const SeedCoreFields core = resolve_seed_core(seed, style_override);
    GeneratorOptions o = {
        .tpl = (TemplateKind)0,
        .song_assembly = core.song_form,
        .song_minor = core.song_minor ? SONG_MODE_MINOR : SONG_MODE_MAJOR,
        .harmony_layer = HARMONY_LAYER_BORROWED_CONNECTOR,
        .harmony_l2_mask = HARMONY_L2_EXPLICIT | 7u,
        .groove_form = (GrooveFormId)core.groove,
        .drum_kit_variant = core.drum_kit_variant,
        .audition_texture = SEED_DEFAULT_AUDITION[core.groove],
        .key_root_pc = core.key_root_pc,
        .tempo_bpm = core.tempo_bpm,
        .secondary_dominant_prob = 0.3,
        .modal_interchange_prob = 0.3,
        .rhythmic_displacement = true,
        .drums_enabled = true,
        .drum_fill_enabled = true,
        .seed = seed,
        .afe_narrow = false,
        .afe_pattern = 0u,
        .pop_b_kit_program = core.pop_b_kit_program,
        .bass_mode = core.style == ${STYLES.indexOf('pianosong')}u ? BASS_AUTO : BASS_ON,
        .pad_mode = core.pad_assigned ? 1u : 2u,
        .pad_program = 0u,
        .intro_mode = SONG_INTRO_AUTO,
        .outro_mode = SONG_OUTRO_AUTO,
        .dynamic_arc = SONG_ARC_AUTO,
        .tpl_a = 0u,
        .tpl_b = 0u,
        .tpl_c = 0u,
        .lock_comp_texture = false,
        .simple_texture = core.simple_texture
    };
    SongPaletteC pal = song_palette_options(&o, core.style, core.song_minor, core.song_form);
    o.tpl = pal.tpl_a;
    return o;
}

typedef struct {
    int8_t style;            /* -1 = any, 0..4 */
    int8_t groove;           /* -1 = any, 0..9 */
    int8_t key_root_pc;      /* -1 = any, 0..11 */
    int8_t song_minor;       /* -1 = any, 0=major, 1=minor */
    int8_t simple_texture;   /* -1 = any, 0=complex, 1=simple */
    int16_t tempo_bpm;       /* -1 = any, exact BPM */
    int8_t song_form;        /* -1 = any, otherwise resolved SongFormArchitecture */
    int8_t intro_mode;       /* -1 = any, 0..5 (IntroMode index) */
    int8_t outro_mode;       /* -1 = any, 0..6 (none is explicit-only) */
    int8_t dynamic_arc;      /* -1 = any, 0=progressive, 1=dramatic */
    int8_t drum_kit_variant; /* -1 = any, 0..1 */
    int8_t pop_b_kit_program;/* -1 = any, 16 or 24 */
    int16_t tpl_a;           /* -1 = any, TemplateKind */
    int16_t tpl_b;           /* -1 = any, TemplateKind */
    int16_t tpl_c;           /* -1 = any, TemplateKind */
} SeedConstraints;

static inline SeedConstraints default_seed_constraints(void) {
    return (SeedConstraints){
        .style = -1, .groove = -1, .key_root_pc = -1, .song_minor = -1, .simple_texture = -1,
        .tempo_bpm = -1, .song_form = -1, .intro_mode = -1, .outro_mode = -1, .dynamic_arc = -1,
        .drum_kit_variant = -1, .pop_b_kit_program = -1, .tpl_a = -1, .tpl_b = -1, .tpl_c = -1
    };
}

static inline bool seed_matches_constraints(uint32_t seed, const SeedConstraints *c) {
    const SeedCoreFields core = resolve_seed_core(seed, -1);
    if (c->style >= 0 && core.style != c->style) return false;
    if (c->groove >= 0 && core.groove != c->groove) return false;
    if (c->key_root_pc >= 0 && core.key_root_pc != c->key_root_pc) return false;
    if (c->song_minor >= 0 && core.song_minor != c->song_minor) return false;
    if (c->simple_texture >= 0 && core.simple_texture != c->simple_texture) return false;
    if (c->tempo_bpm >= 0 && core.tempo_bpm != c->tempo_bpm) return false;
    if (c->song_form >= 0 && core.song_form != c->song_form) return false;
    if (c->drum_kit_variant >= 0 && core.drum_kit_variant != c->drum_kit_variant) return false;
    if (c->pop_b_kit_program >= 0 && core.pop_b_kit_program != c->pop_b_kit_program) return false;
    if (c->intro_mode < 0 && c->outro_mode < 0 && c->dynamic_arc < 0 &&
        c->tpl_a < 0 && c->tpl_b < 0 && c->tpl_c < 0) {
        return true;
    }
    if (c->tpl_b >= 0 && !BODY_FORMS[core.song_form].source_masks[SONG_META_ROLE_B]) return false;
    GeneratorOptions tmp = { .seed = seed };
    SongPaletteC pal = song_palette_options(&tmp, core.style, core.song_minor, core.song_form);
    if (pal.tpl_a == TEMPLATE_COUNT) return false;
    if (c->tpl_a >= 0 && (int)pal.tpl_a != c->tpl_a) return false;
    if (c->tpl_b >= 0 && (int)pal.tpl_b != c->tpl_b) return false;
    if (c->tpl_c >= 0 && (int)pal.tpl_c != c->tpl_c) return false;
    if (c->intro_mode >= 0 && (int)pal.intro != c->intro_mode) return false;
    if (c->outro_mode >= 0 && (int)pal.outro != c->outro_mode) return false;
    if (c->dynamic_arc >= 0 && (int)pal.arc != c->dynamic_arc) return false;
    return true;
}

static inline bool seed_has_candidate_palette(const SeedConstraints *c) {
    const int locked = c->tpl_a >= 0 ? c->tpl_a : c->tpl_b >= 0 ? c->tpl_b : c->tpl_c;
    if (locked < 0 && c->intro_mode < 0 && c->outro_mode < 0) return true;
    if (c->intro_mode >= (int)sizeof INTRO_WEIGHTS[0] || c->outro_mode >= (int)sizeof OUTRO_WEIGHTS[0]) return false;
    const bool minor = locked >= 0 && is_minor_template((TemplateKind)locked);
    if (locked >= 0 && c->song_minor >= 0 && c->song_minor != minor) return false;
    for (uint8_t style = 0; style < ${STYLES.length}u; ++style) {
        if (c->style >= 0 && c->style != style) continue;
        if (c->groove >= 0 && c->groove / 2 != style) continue;
        if (c->intro_mode >= 0 && !INTRO_WEIGHTS[style][c->intro_mode]) continue;
        if (c->outro_mode >= 0 && !OUTRO_WEIGHTS[style][c->outro_mode]) continue;
        for (uint8_t i = 0; i < SEED_STYLE_FORM_COUNT[style]; ++i) {
            const uint8_t form = SEED_STYLE_FORM_IDS[style][i];
            if (c->song_form >= 0 && c->song_form != form) continue;
            if (c->tpl_a >= 0 && !(automatic_roles_c((TemplateKind)c->tpl_a, style, minor, form) & SONG_META_CAN_A)) continue;
            if (c->tpl_b >= 0 && !(automatic_roles_c((TemplateKind)c->tpl_b, style, minor, form) & SONG_META_CAN_B)) continue;
            if (c->tpl_c >= 0 && !(automatic_roles_c((TemplateKind)c->tpl_c, style, minor, form) & SONG_META_CAN_C)) continue;
            return true;
        }
    }
    return false;
}

static inline bool find_seed_matching(uint32_t start_seed, const SeedConstraints *c,
                                      uint32_t max_attempts, uint32_t *out_seed) {
    if (!seed_has_candidate_palette(c)) return false;
    uint32_t phase1 = max_attempts < 65536u ? max_attempts : 65536u;
    for (uint32_t k = 0; k < phase1; ++k) {
        uint32_t cand = 1u + (uint32_t)((start_seed + k * 7919u) % 999999u);
        if (seed_matches_constraints(cand, c)) {
            if (out_seed) *out_seed = cand;
            return true;
        }
    }
    for (uint32_t k = phase1; k < max_attempts; ++k) {
        uint32_t cand = start_seed + (k + 1u) * 2654435761u;
        if (cand == 0u) continue;
        if (seed_matches_constraints(cand, c)) {
            if (out_seed) *out_seed = cand;
            return true;
        }
    }
    return false;
}

#endif /* HARMONY_ENGINE_H */
`;

export function buildGnuC17MainCode(seed: number): string {
  if (!Number.isInteger(seed) || seed < 1 || seed > 0xffffffff) throw new RangeError('Invalid workbench seed');
  return `/* main.c — GNU C17 host workbench, caller-owned storage only */
#define HARMONY_FIXED_STORAGE 1
#include "harmony_engine.h"

static void count_cc64(double beat, uint8_t value, void *user) {
    (void)beat;
    (void)value;
    ++*(size_t *)user;
}

/* The desktop launcher supplies one fixed region. Embedded hosts supply
 * their own aligned scratch space and consume the views in their own driver. */
typedef struct {
    ChordSpec slots[320];
    ArrangementStream stream;
    ArrangementDigest digest;
} WorkbenchStorage;

int run_harmony_workbench(WorkbenchStorage *memory, int block_bars) {
    if (!memory) return 1;
    /* Resolve the exact workbench song from its sole input. */
    const GeneratorOptions opts = resolve_seed_options(${seed}u, -1);

    /* Module 1: Lock Master Groove Form FIRST & Initialize Unified 96-PPQN Clock Bus */
    const GrooveContract gc = arrangement_contract(&opts);
    const MasterClockBus master_clock = init_master_clock_bus(opts.tempo_bpm, gc);

    ChordArray progression = {memory->slots, 0, 320, true};
    ArrangementStream *stream = &memory->stream;
    if (!build_and_mutate_progression(&opts, &progression) ||
        !arrangement_stream_begin(stream, &progression, &opts, &master_clock, block_bars)) {
        fprintf(stderr, "Cannot prepare the score in the supplied workspace\\n");
        return 1;
    }

    size_t drum_count = 0, bass_count = 0, piano_count = 0, pad_count = 0;
    size_t cc64_count = 0, fill_hits = 0, blocks = 0;
    const char *register_band = "N/A";
    arrangement_digest_begin(&memory->digest);
    ArrangementBlock block;
    ArrangementStatus status;
    while ((status = arrangement_stream_next(stream, &block)) == ARR_BLOCK) {
        /* Consume or copy each view before requesting another block. */
        arrangement_digest_add(&memory->digest, &block);
        arrangement_block_pedal(stream, &block, count_cc64, &cc64_count);
        for (size_t i = 0; i < block.drum_count; ++i)
            if (block.drums[i].is_fill) ++fill_hits;
        if (!piano_count && block.comp_count) register_band = midi_register_band(block.comp[0].midi_note);
        drum_count += block.drum_count;
        piano_count += block.comp_count;
        bass_count += block.bass_count;
        pad_count += block.pad_count;
        ++blocks;
    }
    if (status != ARR_DONE) {
        fprintf(stderr, "Stream stopped before block %zu (status %d)\\n", blocks+1, (int)status);
        return 1;
    }

    const ArrangementInstrumentsC inst = resolve_l1_instruments(&opts);
    printf("Score FNV-1a: %08x | Drum PC: %u | Pad PC: %u (%zu notes)\\n",
           (unsigned)arrangement_digest_end(&memory->digest, &opts, &master_clock, &progression),
           (unsigned)inst.drum_program, (unsigned)inst.pad_program, pad_count);
    printf("COMP CC64: %zu events\\n", cc64_count);
    printf("PAD CC11: %u dynamic events\\n", (unsigned)memory->digest.expression_count);
    if (pad_count) {
        const PadChannelCc *cc = resolve_pad_channel_cc(inst.pad_program, (unsigned)opts.groove_form / 2u);
        if (!cc) return 1;
        printf("PAD profile: CC7 %u CC72 %u CC74 %u CC91 %u CC93 %u\\n",
               (unsigned)cc->cc7, (unsigned)cc->cc72, (unsigned)cc->cc74, (unsigned)cc->cc91, (unsigned)cc->cc93);
    }
    printf("Independent Bass: %zu notes | PC %u | CC74 %u\\n", bass_count,
           (unsigned)inst.bass.program, (unsigned)inst.bass.cc74);
    printf("%zu blocks (%d bars), %zu bytes for four tracks, %zu bytes with L1 and digest\\n",
           blocks, block_bars, sizeof(*stream), sizeof(*memory));

    printf("=== Harmonic Atelier (GNU C17) 4/4 Progression @ %.0f BPM ===\\n", opts.tempo_bpm);
    printf("MIDI/stream %u PPQN | reference clock %u PPQN (%u ticks/bar, %u us/tick) | Groove Contract: %s (swing=%.4f, rh_layback=+%.3f beats)\\n",
           (unsigned)ARR_BEAT_TICKS, master_clock.ppqn, master_clock.ticks_per_bar, (unsigned)master_clock.us_per_tick,
           gc.label, gc.swing_ratio, gc.rh_layback_beats);
    printf("Piano Texture: %s | Groove Drum Kit Footprint: %zu bytes (20 AFE Kits = 10 Grooves x 2 Variants)\\n\\n",
           "C17 COMP",
           sizeof(GROOVE_DRUM_KITS));

    double beat = 0.0;
    for (size_t i = 0; i < progression.count; ++i) {
        const ChordSpec *ch = &progression.items[i];
        bool flat = (opts.key_root_pc == 5 || opts.key_root_pc == 10 ||
                     opts.key_root_pc == 3 || opts.key_root_pc == 8 || opts.key_root_pc == 1 || opts.key_root_pc == 6 ||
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

        double grid = chord_change_grid(&progression, i, beat, &opts, gc);
        double change = warp_by_groove_bpm(grid, false, gc, opts.tempo_bpm);
        printf("Bar %2d Beat %6.3f | %-12s | %-10s",
               (int)(change / 4.0) + 1, change, sym, ch->roman);
        if (ch->mutation_note[0] != '\\0') {
            printf(" [%s]", ch->mutation_note);
        }
        putchar('\\n');
        beat += ch->duration_beats;
    }

    printf("\\nGenerated %zu Master Drum hits (%zu Fill hits) & %zu COMP notes (sample band: %s).\\n",
           drum_count, fill_hits, piano_count, register_band);
    return 0;
}

/* Standalone desktop example only. The engine header has no OS dependency. */
#if !defined(ESP_PLATFORM) && !defined(HARMONY_NO_MAIN)
#if defined(_WIN32)
#include <windows.h>
#else
#include <sys/mman.h>
#endif
int main(int argc, char **argv) {
    const int width = argc == 1 || !strcmp(argv[1], "4") ? 4 : !strcmp(argv[1], "2") ? 2 : 0;
    if (!width || argc > 2) {
        fprintf(stderr, "Usage: harmony_gen [2|4]\\n");
        return 2;
    }
#if defined(_WIN32)
    WorkbenchStorage *memory = VirtualAlloc(NULL, sizeof(*memory), MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    if (!memory) return 1;
#else
    WorkbenchStorage *memory = mmap(NULL, sizeof(*memory), PROT_READ | PROT_WRITE,
                                    MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (memory == MAP_FAILED) return 1;
#endif
    int result = run_harmony_workbench(memory, width);
#if defined(_WIN32)
    VirtualFree(memory, 0, MEM_RELEASE);
#else
    munmap(memory, sizeof(*memory));
#endif
    return result;
}
#endif
`;
}
