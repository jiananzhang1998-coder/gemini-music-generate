import { afeScaleMaskByName } from './kb/afeKb';
import { hasDom7SusIntervals, hasDominant7Intervals } from './harmonyIntervals';
import type {
  BorrowScope,
  ChordEvent,
  LocalColorKind,
  SlotTonalContext,
  TemplateId,
  TonalArrival,
  TonalDeparture,
  TonalHomeKey,
  TonalLayer,
  TonalLayerSource,
  TonalModeId,
  TonalTargetQuality,
  TonicizationPhase,
} from './types';

/* ============================================================================
 * 1. Canonical 12-Bit Modal Masks & Read Helpers (1:1 C17-mirrorable)
 * ========================================================================== */

/** Root-relative 12-bit pitch-class masks for the 7 diatonic modes (bit 0 = root). */
export const TONAL_MODE_RELATIVE_MASK: Readonly<Record<TonalModeId, number>> = {
  ionian: 0xab5,     // 1 2 3 4 5 6 7
  dorian: 0x6ad,     // 1 2 b3 4 5 6 b7
  phrygian: 0x5ab,   // 1 b2 b3 4 5 b6 b7
  lydian: 0xad5,     // 1 2 3 #4 5 6 7
  mixolydian: 0x6b5, // 1 2 3 4 5 6 b7
  aeolian: 0x5ad,    // 1 2 b3 4 5 b6 b7
  locrian: 0x56b,    // 1 b2 b3 4 b5 b6 b7
};

function normPc(pc: number): number {
  return ((pc % 12) + 12) % 12;
}

function rotateMask12(mask: number, shift: number): number {
  const s = normPc(shift);
  return ((mask << s) | (mask >>> (12 - s))) & 0xfff;
}

// A one-chord color can use a scale outside the seven environment modes.
// Keep those extra scales out of the environment enum and native layer ABI.
const COLOR_MODE_MASK = {
  ...TONAL_MODE_RELATIVE_MASK,
  'melodic minor': afeScaleMaskByName('Melodic Minor'),
};
type ColorModeId = keyof typeof COLOR_MODE_MASK;

export function tonalModeMask12(tonicPc: number, mode: ColorModeId): number {
  return rotateMask12(COLOR_MODE_MASK[mode], tonicPc);
}

export function createHomeKey(keyRootPc: number, isMinor: boolean): TonalHomeKey {
  const tonicPc = normPc(keyRootPc);
  const mode: TonalModeId = isMinor ? 'aeolian' : 'ionian';
  return Object.freeze({
    tonicPc,
    mode,
    isMinor,
    scaleMask12: tonalModeMask12(tonicPc, mode),
  });
}

/**
 * Active tonal environment layer (PAD pedal anchor & borrowed charMask reference):
 * returns the topmost `mode_shift` temporary layer, or `ctx.home` if none.
 */
export function activeEnvLayer(ctx: SlotTonalContext): TonalHomeKey | TonalLayer {
  for (let i = ctx.tempLayers.length - 1; i >= 0; i--) {
    if (ctx.tempLayers[i].kind === 'mode_shift') return ctx.tempLayers[i];
  }
  return ctx.home;
}

/**
 * Active local tonicization layer (guide-tone resolution & approach direction):
 * returns the topmost `tonicization` temporary layer, or `undefined` if none.
 */
export function activeTonicization(ctx: SlotTonalContext): TonalLayer | undefined {
  for (let i = ctx.tempLayers.length - 1; i >= 0; i--) {
    if (ctx.tempLayers[i].kind === 'tonicization') return ctx.tempLayers[i];
  }
  return undefined;
}

export function isLocalBorrowColor(color: LocalColorKind): boolean {
  return color === 'borrowed_chord' || color === 'backdoor_cadence' || color === 'aeolian_cadence';
}

/* ============================================================================
 * 2. Authored Baseline Tags for All Base Templates
 *    Compile-time exhaustive over `TemplateId` + runtime/test validation gate:
 *    adding ANY new template requires explicit baseline tags here!
 * ========================================================================== */

export type AuthoredSlotTag =
  | { readonly kind: 'home_dominant' } // 小调本调和声小调属 V7/V7b9/V7alt -> i，或大调本调变化属 V7b9/V7b13/V7alt -> I（0 层）
  | {
      readonly kind: 'local_color';
      readonly color: Exclude<LocalColorKind, 'none'>;
      readonly mode?: ColorModeId; // Source mode on the domain tonic, for this slot alone.
    }
  | {
      readonly kind: 'mode_shift';
      readonly relTonic: number; // semitones above template tonic (0..11)
      readonly mode: TonalModeId;
      readonly isMinor: boolean;
      readonly groupId: number;
    }
  | {
      readonly kind: 'tonicization';
      readonly relTarget: number; // target root relative to template tonic (0..11)
      readonly targetMinor: boolean;
      readonly phase: Exclude<TonicizationPhase, 'none'>;
      readonly chainLen: 2 | 3;
      readonly targetOffset: number; // slot delta to landing chord (e.g. 1 for V->I, 2 for ii->V->I or 2-bar V)
    };

export interface AuthoredTemplateTagSpec {
  readonly slots: Readonly<Record<number, AuthoredSlotTag>>;
}

const CLEAN: AuthoredTemplateTagSpec = { slots: {} };
const HOME_DOM: AuthoredSlotTag = { kind: 'home_dominant' };

const color = (c: Exclude<LocalColorKind, 'none'>, mode?: ColorModeId): AuthoredSlotTag => ({
  kind: 'local_color',
  color: c,
  ...(mode ? { mode } : {}),
});

const envShift = (
  relTonic: number,
  mode: TonalModeId,
  isMinor: boolean,
  groupId = 1
): AuthoredSlotTag => ({
  kind: 'mode_shift',
  relTonic: normPc(relTonic),
  mode,
  isMinor,
  groupId,
});

const tonV = (
  relTarget: number,
  targetMinor: boolean,
  chainLen: 2 | 3 = 2,
  targetOffset = 1,
  phase: 'dom_v' | 'sub_v' = 'dom_v'
): AuthoredSlotTag => ({
  kind: 'tonicization',
  relTarget: normPc(relTarget),
  targetMinor,
  phase,
  chainLen,
  targetOffset,
});

const tonIi = (relTarget: number, targetMinor: boolean, targetOffset = 2): AuthoredSlotTag => ({
  kind: 'tonicization',
  relTarget: normPc(relTarget),
  targetMinor,
  phase: 'prep_ii',
  chainLen: 3,
  targetOffset,
});

/**
 * Exhaustive baseline tonal tags for all templates.
 *
 * Rules enforced by TypeScript (`Record<TemplateId, ...>`) + `validateAuthoredTemplateTonalTags`:
 * - Clean diatonic & home dominant (including minor harmonic V7 -> i, major altered V7b9/b13/alt -> I) => 0 layer.
 * - Single borrowed chord / backdoor iv-bVII7-I / epic bVI-bVII-I / deceptive (V7/X) / special II7->ii7 /
 *   Blues I7-IV7 / home tritone sub (subV7/I) / dim7 & linear passing => +0 layer (`local_color`).
 * - True tonicization resolving to a non-tonic target (V/X->X, ii-V-I incl. minor relative-major bIII,
 *   extended dominant chain) => +1 layer (`tonicization`).
 * - Sustained multi-bar modal / transposed domain (So What, Dorian 4-5 bar vamp) => +1 layer (`mode_shift`).
 */
export const AUTHORED_TEMPLATE_TONAL_TAGS: Readonly<Record<TemplateId, AuthoredTemplateTagSpec>> = {
  /* ---- 11 Curated Core Progressions ---- */
  '1645': CLEAN,
  '4536251': CLEAN,
  canon: CLEAN,
  take_a_train: {
    slots: {
      1: color('special_dominant'), // D9(#11) -> softens to Dm9 (Berklee Special Function II7)
      5: tonV(2, true),             // A7(b9) -> Dm9
    },
  },
  blue_bossa: {
    slots: {
      3: HOME_DOM,                // G7(b9) -> Cm(maj7) (home harmonic minor V)
      4: color('borrowed_chord', 'melodic minor'), // Cm(maj7)
    },
  },
  rhythm_changes_a: {
    slots: {
      1: tonV(2, true),              // A7(b9) -> Dm9
      5: tonV(2, true),              // A7alt -> Dm9
      9: tonV(5, false),             // C9/E (V9/IV) -> Fmaj9
      11: color('passing_chromatic'), // Gbdim7 (#iv°7) -> Cmaj9/G
      13: tonV(2, true),             // A7(b9) -> Dm9
    },
  },
  minor_blues_sad: {
    slots: {
      2: HOME_DOM,                // G7(b9) -> Cm6(9)
      3: color('borrowed_chord'), // Cm6(9) Dorian tonic color
      4: tonIi(3, false),         // Fm9 (ii/bIII) -> Bb13 -> Ebmaj9
      5: tonV(3, false, 3, 1),    // Bb13 (V/bIII) -> Ebmaj9
      8: HOME_DOM,                // G7alt -> Cm9
    },
  },
  bossa_girl_ipanema: {
    slots: {
      2: color('special_dominant'), // D9 (Special Function II7)
      3: color('special_dominant'), // D9(#11) -> softens to Dm9
      5: color('tritone_sub_home'), // Db9(#11) (subV7/I) -> Cmaj9
      7: color('tritone_sub_home'), // Db9(#11) (subV7/I) -> Cmaj9
    },
  },
  neo_soul_chromatic: {
    slots: {
      1: color('passing_chromatic'), // Em11 parallel m11 planing (raised 9th F#)
      2: color('backdoor_cadence'),  // Fm11 -> Bb9(#11) -> Cmaj9
      3: color('backdoor_cadence'),  // Bb9(#11) -> Cmaj9
      5: color('special_dominant'),  // A7alt deceptive color -> Abmaj9(#11)
      6: color('borrowed_chord'),    // Abmaj9(#11) parallel minor bVI
    },
  },
  andalusian_epic: {
    slots: {
      3: color('special_dominant'), // E7(b9) deceptive Phrygian color -> Dm9
      5: color('borrowed_chord'),   // Fm6(9) parallel minor iv
    },
  },
  gospel_plagal_walk: {
    slots: {
      2: tonV(5, false),          // C9/Bb (V9/IV) -> Fmaj9/A
      4: color('borrowed_chord'), // Fm6(9)/Ab parallel minor iv
    },
  },

  /* ---- 31 Song Forms (src/engine/songForms.ts) ---- */
  lofi_4_dusty_loop: CLEAN,
  pop_4_modern_anthem: CLEAN,
  piano_4_cantabile_sketch: CLEAN,
  pop_8_ballad_arc: CLEAN,
  piano_8_cinematic_horizon: CLEAN,
  jazz_8_diatonic_swing: CLEAN,
  pop_8_vi_6415: CLEAN,
  pop_8_anthem_4156: CLEAN,
  pop_8_diatonic_bridge: CLEAN,
  rnb_8_neosoul_diatonic: CLEAN,
  rnb_8_minor_slowjam: CLEAN,
  jazz_8_fly_me_circle: CLEAN,
  piano_8_ascending_bass: CLEAN,
  lofi_8_plagal_float: CLEAN,
  rnb_8_quiet_storm_diatonic: CLEAN,
  pop_8_minor_prechorus_bridge: CLEAN,
  jazz_8_minor_diatonic: {
    slots: {
      7: HOME_DOM, // G7 -> Cm9
    },
  },
  pop_8_minor_andalusian: {
    slots: {
      7: HOME_DOM, // G7 -> Cm9
    },
  },
  piano_8_minor_line_bass: {
    slots: {
      7: HOME_DOM, // G7 -> Cm9
    },
  },
  rnb_4_neosoul_pocket: {
    slots: {
      1: tonV(9, true), // E7alt -> Am11
    },
  },
  jazz_4_turnaround: {
    slots: {
      1: tonV(2, true),             // A7(b9) -> Dm9
      5: tonV(2, true),             // A7alt -> Dm9
      7: color('tritone_sub_home'), // Db9 (subV7/I) -> Cmaj7
    },
  },
  lofi_8_midnight_tape: {
    slots: {
      5: color('borrowed_chord'), // Fm9 parallel minor iv
      7: tonV(2, true),           // A7alt -> Dm9
      9: HOME_DOM,                // G7(b9) altered home V -> Cmaj9
    },
  },
  rnb_8_gospel_walkup: {
    slots: {
      1: color('passing_chromatic'), // Dbdim7 (#Idim7)
      3: color('passing_chromatic'), // Ebdim7 (#IIdim7)
      5: tonV(2, true),              // A7alt -> Dm9
      7: color('backdoor_cadence'),  // Fm9 -> Bb13 -> C6(9)
      8: color('backdoor_cadence'),  // Bb13 -> C6(9)
    },
  },
  jazz_12_bebop_blues: {
    slots: {
      0: color('special_dominant'),  // Blues I13
      1: color('special_dominant'),  // Blues IV9
      2: color('special_dominant'),  // Blues I13
      3: tonIi(5, false),            // Gm9 (ii/IV) -> C7alt -> F9
      4: tonV(5, false, 3, 1),       // C7alt (V/IV) -> F9
      5: color('special_dominant'),  // Blues IV9
      6: color('passing_chromatic'), // Gbdim7 (#IVdim7)
      7: color('special_dominant'),  // Blues I13
      9: tonV(2, true),              // A7(b9) -> Dm9
      13: tonV(2, true),             // A7alt -> Dm9
      15: HOME_DOM,                  // G7alt -> C13
    },
  },
  jazz_12_minor_blues: {
    slots: {
      7: color('borrowed_chord'), // Cm6(9) Dorian tonic color
      9: HOME_DOM,                // G7alt -> Cm9
      12: HOME_DOM,               // G7alt -> Cm9
    },
  },
  jazz_8_iv_bridge: {
    slots: {
      1: color('borrowed_chord'), // Fm9 parallel minor iv
      3: tonV(2, true),           // A7alt -> Dm9
    },
  },
  jazz_8_modal_so_what: {
    slots: {
      4: envShift(1, 'dorian', true, 1), // C#m11 bar 5 (So What +1 semitone Dorian domain)
      5: envShift(1, 'dorian', true, 1), // C#m11 bar 6
      7: HOME_DOM,                       // G7alt -> Cm11
    },
  },
  rnb_8_just_two_of_us: {
    slots: {
      1: HOME_DOM,           // G7alt -> Cm9
      3: tonIi(5, true),     // Gm9 (ii/iv) -> C7(b9) -> Fm9
      4: tonV(5, true, 3, 1), // C7(b9) (V/iv) -> Fm9
      6: HOME_DOM,           // G7(b9) -> Cm9
      9: HOME_DOM,           // G7alt -> Abmaj9/Cm9 turnaround V
    },
  },
  jazz_8_minor_line_cliche: {
    slots: {
      1: color('passing_chromatic'), // Cm(maj7)/B line cliché
      3: color('passing_chromatic'), // Cm6/A line cliché
      7: HOME_DOM,                   // G7(b9) -> Cm9
    },
  },
  jazz_8_dorian_vamp_cadence: {
    slots: {
      0: envShift(0, 'dorian', true, 1), // Cm11 (C Dorian 5-bar vamp)
      1: envShift(0, 'dorian', true, 1), // F13
      2: envShift(0, 'dorian', true, 1), // Cm11
      3: envShift(0, 'dorian', true, 1), // F13
      4: envShift(0, 'dorian', true, 1), // Bbmaj9 (all tones diatonic to C Dorian)
    },
  },
  pop_8_mixolydian_plagal: {
    slots: {
      1: color('borrowed_chord', 'mixolydian'), // Bbadd9 (bVII)
    },
  },
  pop_8_komuro_6451: CLEAN,
  pop_8_minor_velvet_verse: CLEAN,
  lofi_8_nujabes_2536: CLEAN,
  rnb_8_minor_velvet_bridge: CLEAN,
  jazz_8_diatonic_bridge: CLEAN,
  pop_8_creep_sigh: {
    slots: {
      1: color('special_dominant'), // E7 deceptive III7 -> Fmaj9
      3: color('borrowed_chord'),   // Fm6(9) parallel minor iv
    },
  },
  pop_8_marunouchi_citypop: {
    slots: {
      1: tonV(9, true),          // E7alt -> Am9
      3: tonIi(5, false),        // Gm7 (ii/IV) -> C13 -> Fmaj9
      4: tonV(5, false, 3, 1),   // C13 (V/IV) -> Fmaj9
      6: tonV(9, true),          // E7alt -> Am9
    },
  },
  pop_8_dorian_rock_minor: {
    slots: {
      0: envShift(0, 'dorian', true, 1),
      1: envShift(0, 'dorian', true, 1),
      2: envShift(0, 'dorian', true, 1),
      3: envShift(0, 'dorian', true, 1),
      4: envShift(0, 'dorian', true, 1),
      5: envShift(0, 'dorian', true, 1),
      6: envShift(0, 'dorian', true, 1),
      7: envShift(0, 'dorian', true, 1),
    },
  },
  lofi_8_jazzhop_minor_circle: {
    slots: {
      1: tonIi(3, false),      // Fm9 (ii/bIII) -> Bb13 -> Ebmaj9
      2: tonV(3, false, 3, 1), // Bb13 (V/bIII) -> Ebmaj9
    },
  },
  lofi_4_dilla_slide: {
    slots: {
      1: color('passing_chromatic'), // Bbm9 parallel minor-9th slide
    },
  },
  rnb_8_gospel_736: {
    slots: {
      1: tonIi(9, true),       // Bm7b5 (ii/vi) -> E7alt -> Am9
      2: tonV(9, true, 3, 1),  // E7alt (V/vi) -> Am9
      4: tonIi(5, false),      // Gm7 (ii/IV) -> C13 -> Fmaj9
      5: tonV(5, false, 3, 1), // C13 (V/IV) -> Fmaj9
      7: tonIi(2, true),       // Em7 (ii/ii) -> A7alt -> Dm9
      8: tonV(2, true, 3, 1),  // A7alt (V/ii) -> Dm9
    },
  },
  jazz_8_misty_standard: {
    slots: {
      1: tonIi(5, false),            // Gm7 (ii/IV) -> C13 -> Fmaj9
      2: tonV(5, false, 3, 1),       // C13 (V/IV) -> Fmaj9
      4: color('backdoor_cadence'),  // Fm9 -> Bb9(#11) -> Cmaj9
      5: color('backdoor_cadence'),  // Bb9(#11) -> Cmaj9
      7: tonV(2, true),              // A7alt -> Dm9
    },
  },
  jazz_8_lady_bird_bridge: {
    slots: {
      1: color('backdoor_cadence'), // Fm9 -> Bb9(#11) -> Cmaj9
      2: color('backdoor_cadence'), // Bb9(#11) -> Cmaj9
      4: tonIi(8, false),           // Bbm9 (ii/bVI) -> Eb13 -> Abmaj9
      5: tonV(8, false, 3, 1),      // Eb13 (V/bVI) -> Abmaj9
      6: color('borrowed_chord'),   // Abmaj9 parallel minor bVI
      7: tonIi(2, true),            // Em7 (ii/ii) -> A7alt -> Dm9
      8: tonV(2, true, 3, 1),       // A7alt (V/ii) -> Dm9
    },
  },
  piano_8_ghibli_lydian: {
    slots: {
      1: color('borrowed_chord', 'lydian'), // Dadd9/C (II over tonic pedal)
      5: color('passing_chromatic'), // F#dim7 (#ivdim7) -> Cmaj9/G
    },
  },
  piano_8_chromatic_mediant: {
    slots: {
      1: color('borrowed_chord'), // Abmaj9
      2: color('borrowed_chord'), // Ebmaj9
      3: color('borrowed_chord'), // Bbadd9
      5: color('borrowed_chord'), // Fm6(9)
    },
  },
  piano_8_neapolitan_minor: {
    slots: {
      3: color('borrowed_chord'), // Dbmaj7(#11) Neapolitan bII
      6: HOME_DOM,                // G7(b9) -> Cm9
    },
  },
  piano_8_minor_chromatic_sigh: {
    slots: {
      1: color('passing_chromatic', 'melodic minor'), // Gm(maj7)/F# chromatic line cliché
      3: color('passing_chromatic', 'melodic minor'), // Em7(b5) viø7 (E Locrian nat2)
      5: color('borrowed_chord'),                     // Ebm6 relative-major iv6 sigh (Eb Dorian = Bb Aeolian)
      7: HOME_DOM,                                    // D7 -> Gm(add9)
    },
  },
  pop_8_minor_hotel_descent: {
    slots: {
      1: HOME_DOM,                           // F#7/A# (V6/5) chromatic bass descent
      3: color('borrowed_chord', 'dorian'),  // E9/G# Dorian IV9/3
      7: HOME_DOM,                           // F#7(b9) -> Bm9
    },
  },
  jazz_8_minor_valentine_cliche: {
    slots: {
      1: color('passing_chromatic', 'melodic minor'), // Cm(maj7) inner-voice line cliché
      3: color('passing_chromatic', 'dorian'),        // Cm6 inner-voice line cliché
      7: HOME_DOM,                                    // G7alt -> Cm(add9)
    },
  },
  jazz_8_minor_iv_line_cliche: {
    slots: {
      1: color('passing_chromatic'), // Cm(maj7)/B iv-line cliché (C Melodic Minor)
      4: HOME_DOM,                   // D7(b9) -> Gm9
      7: HOME_DOM,                   // D7alt -> iv/i turnaround
    },
  },
  rnb_8_minor_lament_walk: {
    slots: {
      2: color('passing_chromatic', 'melodic minor'), // Dm7(b5) viø7 (D Locrian nat2)
      7: HOME_DOM,                                    // C7(b13) -> Fm9
    },
  },
  pop_8_minor_stairway_epic: {
    slots: {
      1: color('passing_chromatic', 'melodic minor'), // Am(maj7)/G# chromatic line cliché
      3: color('borrowed_chord', 'dorian'),           // D9/F# Dorian IV9/3
    },
  },

  /* ---- 39 Vetted AFE H44 Prototypes (src/engine/h44Catalog.ts) ---- */
  acg_piano_minor_aeolian_theme_8: CLEAN,
  acg_piano_minor_aeolian_cell_4: CLEAN,
  acg_suspended_arrival_8: CLEAN,
  acg_jpop_456_deceptive_8: CLEAN,
  lofi_descending_soul_4: CLEAN,
  lofi_minor_four_chord_soul_4: CLEAN,
  lofi_major_warm_8: CLEAN,
  lofi_descending_bass_8: CLEAN,
  lofi_iv_start_float_8: CLEAN,
  lofi_minor_aeolian_8: CLEAN,
  lofi_minor_aeolian_ebb_8: CLEAN,
  lofi_minor_emo_8: CLEAN,
  lofi_251_sus_loop_8: CLEAN,
  lofi_short_four_cell_4: CLEAN,
  lofi_minor_iv_sigh_8: {
    slots: {
      2: color('borrowed_chord'), // Fm9 parallel minor iv
    },
  },
  pop_min_aeolian_8: {
    slots: {
      4: tonIi(3, false),      // Fm9 (ii/bIII) -> Bb7sus4 -> Ebmaj9
      5: tonV(3, false, 3, 1), // Bb7sus4 (soft V/bIII) -> Ebmaj9
      7: HOME_DOM,             // G7(b13) -> Cm9
    },
  },
  rnb_min_neo_soul_8: {
    slots: {
      1: tonIi(3, false),      // Fm9 (ii/bIII) -> Bb13sus4 -> Ebmaj9
      2: tonV(3, false, 3, 1), // Bb13sus4 (soft V/bIII) -> Ebmaj9
    },
  },
  acg_piano_minor_harmonic_cadence_4: {
    slots: {
      2: HOME_DOM, // G7 -> Cmadd9
    },
  },
  acg_minor_circle_8: {
    slots: {
      6: HOME_DOM, // G7(b9) -> Cm9
    },
  },
  pop_minor_iv_sigh_8: {
    slots: {
      2: color('borrowed_chord'), // Fm9 parallel minor iv
    },
  },
  pop_epic_cadence_8: {
    slots: {
      3: HOME_DOM,                 // G7(b13) altered home V
      4: color('aeolian_cadence'), // Abmaj9 -> Bbadd9 -> Cmaj9
      5: color('aeolian_cadence'), // Bbadd9 -> Cmaj9
    },
  },
  pop_jpop_canon_251_bar_replace_8: {
    slots: {
      1: tonIi(9, true),        // Bm7(b5) (ii/vi) -> E7 -> Am7
      2: tonV(9, true, 3, 1),   // E7 (V/vi) -> Am7
      4: tonIi(5, false),       // Gm7 (ii/IV) -> C7 -> Fadd9
      5: tonV(5, false, 3, 1),  // C7 (V/IV) -> Fadd9
      7: tonV(9, false, 2, 1),  // E7 -> A7 (extended dominant chain)
      8: tonV(2, true, 2, 1),   // A7 (V/ii) -> Dm7
    },
  },
  pop_jpop_chromatic_walkdown_8: {
    slots: {
      2: color('passing_chromatic'), // Gmadd9/Bb chromatic bass walkdown (no V)
      4: color('borrowed_chord'),    // Fmadd9/Ab parallel minor iv
    },
  },
  pop_min_modal_cad_8: {
    slots: {
      2: tonV(7, false), // D9 (V/V) -> G7(b13)
      3: HOME_DOM,       // G7(b13)
      7: HOME_DOM,       // G7(b13) -> Cm7
    },
  },
  pop_min_dorian_lift_8: {
    slots: {
      1: color('borrowed_chord'), // F9 single-bar Dorian IV
      6: HOME_DOM,                // G7(b13) -> Cm9
    },
  },
  rnb_maj_common_tone_8: {
    slots: {
      5: color('borrowed_chord'), // Fm9 parallel minor iv
    },
  },
  rnb_backdoor_8: {
    slots: {
      3: color('special_dominant'), // A7(#9) deceptive chromatic color -> Fm9
      4: color('backdoor_cadence'), // Fm9 -> Bb13 -> Cmaj9
      5: color('backdoor_cadence'), // Bb13 -> Cmaj9
    },
  },
  rnb_applied_dominant_loop_8: {
    slots: {
      1: tonV(9, true),           // E7(#9) (V/vi) -> Am9
      3: tonV(2, true),           // A7alt (V/ii) -> Dm9
      7: color('borrowed_chord'), // Fm9 parallel minor iv
    },
  },
  rnb_backdoor_answer_8: {
    slots: {
      1: tonV(9, true),             // E7(#9) (V/vi) -> Am9
      5: color('backdoor_cadence'), // Fm9 -> Bb13 -> Cmaj9
      6: color('backdoor_cadence'), // Bb13 -> Cmaj9
    },
  },
  rnb_minor_dorian_lift_8: {
    slots: {
      1: color('borrowed_chord'), // F13 single-bar Dorian IV
      2: tonIi(3, false),         // Fm9 (ii/bIII) -> Bb13 -> Ebmaj9
      3: tonV(3, false, 3, 1),    // Bb13 (V/bIII) -> Ebmaj9
      7: HOME_DOM,                // G7(b9) -> Cm9
    },
  },
  jazz_1625_8: {
    slots: {
      1: tonV(2, true), // A7alt (V/ii) -> Dm9
      5: tonV(2, true), // A7alt (V/ii) -> Dm9
      7: HOME_DOM,      // G7(b9) -> Cmaj7
    },
  },
  jazz_min_251_8: {
    slots: {
      1: HOME_DOM,                  // G7alt -> Cm9
      4: tonIi(3, false),           // Fm9 (ii/bIII) -> Bb13 -> Ebmaj9
      5: tonV(3, false, 3, 1),      // Bb13 (V/bIII) -> Ebmaj9
      7: color('special_dominant'), // Ab7alt color dominant -> Dm7(b5)
    },
  },
  jazz_rhythm_bridge_8: {
    slots: {
      0: tonV(9, false, 2, 2), // E13 bar 1 -> A13 (extended dominant chain)
      1: tonV(9, false, 2, 1), // E13 bar 2 -> A13
      2: tonV(2, false, 2, 2), // A13 bar 1 -> D9
      3: tonV(2, false, 2, 1), // A13 bar 2 -> D9
      4: tonV(7, false, 2, 2), // D9 bar 1 -> G13
      5: tonV(7, false, 2, 1), // D9 bar 2 -> G13
      7: HOME_DOM,             // G7(b9) -> C
    },
  },
  jazz_autumn_leaves_8: {
    slots: {
      0: tonIi(3, false),      // Fm7 (ii/bIII) -> Bb7 -> Ebmaj7
      1: tonV(3, false, 3, 1), // Bb7 (V/bIII) -> Ebmaj7
      5: HOME_DOM,             // G7alt -> Cm9
    },
  },
  acg_piano_minor_relative_dorian_lift_4: {
    slots: {
      0: color('borrowed_chord'), // Cm6(9) Dorian tonic color
    },
  },
  acg_topvoice_common_tone_8: {
    slots: {
      1: color('passing_chromatic'), // Gmaj9/B top-voice common-tone planing
      4: color('passing_chromatic'), // Bbmaj9/D top-voice common-tone planing
      5: color('passing_chromatic'), // Abmaj13/C top-voice common-tone planing
    },
  },
  acg_borrowed_cadence_8: {
    slots: {
      3: color('borrowed_chord'), // Fm9 parallel minor iv
      6: color('borrowed_chord'), // Abmaj9 parallel minor bVI
    },
  },
  lofi_emo_secondary_vi_8: {
    slots: {
      1: tonV(9, true), // E7sus4 (soft V/vi) -> Am9
      5: tonV(9, true), // E7 (V/vi) -> Am9
    },
  },
  lofi_dorian_soft_8: {
    slots: {
      1: color('borrowed_chord'), // F9 single-bar Dorian IV
      5: color('borrowed_chord'), // F9 single-bar Dorian IV
    },
  },
  lofi_neosoul_soft_8: {
    slots: {
      3: color('borrowed_chord'), // Fm9 parallel minor iv
      5: tonV(9, true),           // E7sus4 (soft V/vi) -> Am9
    },
  },
  lofi_phrygian_hint_8: {
    slots: {
      1: color('borrowed_chord'), // C#maj7 (Phrygian bII)
    },
  },
};

export function getAuthoredSlotTag(template: TemplateId, slotIndex: number): AuthoredSlotTag | undefined {
  return AUTHORED_TEMPLATE_TONAL_TAGS[template]?.slots[slotIndex];
}

export function shiftAuthoredTag(tag: AuthoredSlotTag, shiftSemitones: number): AuthoredSlotTag {
  const s = normPc(shiftSemitones);
  if (s === 0) return tag;
  if (tag.kind === 'mode_shift') {
    return { ...tag, relTonic: normPc(tag.relTonic + s) };
  }
  if (tag.kind === 'tonicization') {
    return { ...tag, relTarget: normPc(tag.relTarget + s) };
  }
  return tag;
}

/* ============================================================================
 * 3. Mandatory Gate for Current & Future Progressions
 *    Validates that EVERY non-diatonic slot in EVERY template carries a valid,
 *    musically consistent baseline tag (zero untagged new progressions!).
 * ========================================================================== */

export interface AuthoredBlueprintSnapshot {
  readonly relRoot: number;
  readonly relBass: number;
  readonly intervals: readonly number[];
  readonly chordScaleIntervals?: number;
  readonly category: string;
  readonly roman: string;
}

function hasDegree(intervals: readonly number[], degree: number): boolean {
  return intervals.some(iv => normPc(iv) === degree);
}

function fitsMode(bp: AuthoredBlueprintSnapshot, mask: number): boolean {
  const inMode = (pc: number) => (mask & (1 << normPc(pc))) !== 0;
  return inMode(bp.relRoot) && inMode(bp.relBass) && bp.intervals.every(iv => inMode(bp.relRoot + iv));
}

// A minor seventh chord by itself cannot distinguish Dorian from Aeolian.
// Validate the complete written scale as well as the chord tones and bass.
function fitsAuthoredMode(bp: AuthoredBlueprintSnapshot, mask: number): boolean {
  return fitsMode(bp, mask) &&
    (bp.chordScaleIntervals === undefined || rotateMask12(bp.chordScaleIntervals, bp.relRoot) === mask);
}

function isDominant(intervals: readonly number[]): boolean {
  return hasDominant7Intervals(intervals) || hasDom7SusIntervals(intervals);
}

function isDiminishedTarget(intervals: readonly number[]): boolean {
  return hasDegree(intervals, 3) && !hasDegree(intervals, 4) &&
    hasDegree(intervals, 6) && !hasDegree(intervals, 7);
}

export function validateAuthoredTemplateTonalTags(
  templates: readonly TemplateId[],
  getBlueprints: (id: TemplateId) => readonly AuthoredBlueprintSnapshot[],
  isMinorFor: (id: TemplateId) => boolean
): string[] {
  const errors: string[] = [];

  for (const id of templates) {
    const spec = AUTHORED_TEMPLATE_TONAL_TAGS[id];
    if (!spec) {
      errors.push(`[${id}] missing entry in AUTHORED_TEMPLATE_TONAL_TAGS`);
      continue;
    }
    const bps = getBlueprints(id);
    const n = bps.length;
    const isMinor = isMinorFor(id);
    const homeMask = tonalModeMask12(0, isMinor ? 'aeolian' : 'ionian');

    // Verify no out-of-range slot indices
    for (const rawIdx of Object.keys(spec.slots)) {
      const idx = Number(rawIdx);
      if (!Number.isInteger(idx) || idx < 0 || idx >= n) {
        errors.push(`[${id}] slot tag index ${rawIdx} is out of range (0..${n - 1})`);
      }
    }

    // A group must be one contiguous span of a single mode, as encoded by C17.
    const modeShiftCounts = new Map<number, number>();

    for (let i = 0; i < n; i++) {
      const bp = bps[i];
      const tag = spec.slots[i];
      const allNotesIn = fitsMode(bp, homeMask);
      const isNonDiatonic = !allNotesIn || bp.category !== 'diatonic';

      // Exception: pure diatonic minor bVII tagged modal_interchange in raw H44 (e.g. pop_min_modal_cad_8 #4)
      const isPureMinorNaturalB7 = isMinor && normPc(bp.relRoot) === 10 && allNotesIn;

      if (isNonDiatonic && !isPureMinorNaturalB7 && !tag) {
        errors.push(
          `[${id}] slot #${i} (${bp.roman}, relRoot=${bp.relRoot}, cat=${bp.category}) is non-diatonic but has NO authored tonal tag`
        );
      }

      // Also require explicit tagging on diatonic minor bVII dominant resolving down a 5th to bIII (relative major II-V-I)
      if (isMinor && normPc(bp.relRoot) === 10 && !tag) {
        const nextBp = bps[(i + 1) % n];
        if (isDominant(bp.intervals) && nextBp && normPc(nextBp.relRoot) === 3) {
          errors.push(
            `[${id}] slot #${i} (${bp.roman}) resolves down a 5th to relative major bIII but has NO authored tonal tag`
          );
        }
      }

      if (!tag) continue;

      const nextTag = spec.slots[(i + 1) % n];
      const prevTag = spec.slots[(i + n - 1) % n];
      if (tag.kind === 'mode_shift') {
        if (!Number.isInteger(tag.groupId) || tag.groupId < 0 || tag.groupId > 0x7f) {
          errors.push(`[${id}] slot #${i} mode_shift groupId does not fit C17's 7 bits`);
        }
        if (modeShiftCounts.has(tag.groupId) &&
            (prevTag?.kind !== 'mode_shift' || prevTag.groupId !== tag.groupId ||
             prevTag.relTonic !== tag.relTonic || prevTag.mode !== tag.mode || prevTag.isMinor !== tag.isMinor)) {
          errors.push(`[${id}] slot #${i} mode_shift group ${tag.groupId} must be contiguous with one tonic and mode`);
        }
        const minorMode = (TONAL_MODE_RELATIVE_MASK[tag.mode] & (1 << 3)) !== 0;
        if (minorMode !== tag.isMinor || !fitsAuthoredMode(bp, tonalModeMask12(tag.relTonic, tag.mode))) {
          errors.push(`[${id}] slot #${i} does not match the authored ${tag.mode} mode_shift`);
        }
        modeShiftCounts.set(tag.groupId, (modeShiftCounts.get(tag.groupId) ?? 0) + 1);
      } else if (tag.kind === 'local_color' && tag.mode && !fitsAuthoredMode(bp, tonalModeMask12(0, tag.mode))) {
        errors.push(`[${id}] slot #${i} does not match the authored ${tag.mode} local_color`);
      } else if (tag.kind === 'tonicization') {
        if (tag.targetOffset !== 1 && tag.targetOffset !== 2) {
          errors.push(`[${id}] slot #${i} tonicization has invalid targetOffset=${tag.targetOffset}`);
          continue;
        }
        if (tag.relTarget === 0 && tag.targetMinor === isMinor) {
          errors.push(`[${id}] slot #${i} tonicization targets the home tonic (use home_dominant or tritone_sub_home)`);
        }
        const degree = tag.phase === 'prep_ii' ? 2 : tag.phase === 'dom_v' ? 7 : 1;
        const qualityMatches = tag.phase === 'prep_ii'
          ? isMinorOrHalfDim(bp.intervals) && (hasDegree(bp.intervals, 7) ||
              (hasDegree(bp.intervals, 6) && hasDegree(bp.intervals, 10)))
          : isDominant(bp.intervals);
        if (normPc(bp.relRoot - tag.relTarget) !== degree || !qualityMatches) {
          errors.push(`[${id}] slot #${i} invalid ${tag.phase} source root or quality for target ${tag.relTarget}`);
        }
        const targetIdx = (i + tag.targetOffset) % n;
        const targetBp = bps[targetIdx];
        if (!targetBp || normPc(targetBp.relRoot) !== normPc(tag.relTarget)) {
          errors.push(
            `[${id}] slot #${i} tonicization expects relTarget=${tag.relTarget} at #${targetIdx}, got relRoot=${targetBp?.relRoot}`
          );
        } else {
          if (isDiminishedTarget(targetBp.intervals)) {
            errors.push(`[${id}] slot #${i} tonicization cannot land on a diminished or half-diminished target`);
          }
          const tq = chordThirdQuality(targetBp.intervals);
          if ((tq === 'minor' && !tag.targetMinor) || (tq === 'major' && tag.targetMinor)) {
            errors.push(
              `[${id}] slot #${i} tonicization targetMinor=${tag.targetMinor} disagrees with landing chord third (${tq}) at #${targetIdx}`
            );
          }
        }
        if (tag.phase === 'prep_ii') {
          if (
            tag.chainLen !== 3 || tag.targetOffset !== 2 ||
            !nextTag ||
            nextTag.kind !== 'tonicization' ||
            (nextTag.phase !== 'dom_v' && nextTag.phase !== 'sub_v') ||
            nextTag.targetOffset !== 1 || nextTag.chainLen !== 3 || nextTag.targetMinor !== tag.targetMinor ||
            normPc(nextTag.relTarget) !== normPc(tag.relTarget)
          ) {
            errors.push(`[${id}] slot #${i} prep_ii must be immediately followed by dom_v/sub_v with same relTarget`);
          }
        } else if (tag.targetOffset === 2) {
          if (tag.chainLen !== 2 || nextTag?.kind !== 'tonicization' || nextTag.phase !== tag.phase ||
              nextTag.targetOffset !== 1 || nextTag.relTarget !== tag.relTarget ||
              nextTag.targetMinor !== tag.targetMinor || nextTag.chainLen !== tag.chainLen) {
            errors.push(`[${id}] slot #${i} repeated dominant must be followed by the same dominant and landing`);
          }
        } else if (tag.chainLen === 3 &&
          (prevTag?.kind !== 'tonicization' || prevTag.phase !== 'prep_ii' || prevTag.relTarget !== tag.relTarget)) {
          errors.push(`[${id}] slot #${i} chainLen=3 requires a matching prep_ii`);
        }
      } else if (tag.kind === 'home_dominant') {
        if (normPc(bp.relRoot) !== 7 || !isDominant(bp.intervals)) {
          errors.push(`[${id}] slot #${i} home_dominant must be a dominant on degree 5 (relRoot=7)`);
        }
      } else if (tag.color === 'tritone_sub_home' && (normPc(bp.relRoot) !== 1 || !isDominant(bp.intervals))) {
        errors.push(`[${id}] slot #${i} tritone_sub_home requires a dominant on bII`);
      }
    }

    for (const [groupId, count] of modeShiftCounts.entries()) {
      if (count < 2) {
        errors.push(
          `[${id}] mode_shift group ${groupId} spans only ${count} slot (single chord cannot form a temporary key; use local_color)`
        );
      }
    }
  }

  return errors;
}

/* ============================================================================
 * 4. Runtime Layer Op Tags (Written at Creation Time by Step 2 M1/M2/M3 & Step 3)
 * ========================================================================== */

export type RuntimeTonalOpTag =
  | { readonly kind: 'home_dominant'; readonly source: Exclude<TonalLayerSource, 'M2_domain'> }
  | {
      readonly kind: 'local_color';
      readonly color: Exclude<LocalColorKind, 'none'>;
      readonly mode?: ColorModeId;
      readonly source: Exclude<TonalLayerSource, 'M2_domain'> | 'M2_borrow' | 'M3_passing';
    }
  | {
      readonly kind: 'tonicization';
      readonly source: Exclude<TonalLayerSource, 'M2_domain'>;
      readonly relTarget: number; // semitones above keyRootPc (0..11)
      readonly targetMinor: boolean;
      readonly phase: Exclude<TonicizationPhase, 'none'>;
      readonly chainLen: 2 | 3;
      readonly targetOffset: number; // 1 for V/subV, 2 for ii
    };

export interface SlotTonalWriteRecord {
  readonly authoredTag?: AuthoredSlotTag;
  readonly opTag?: RuntimeTonalOpTag;
  readonly modalShiftSemitones?: number;
  readonly borrowScope?: BorrowScope;
}

/* ============================================================================
 * 5. Unified 3-Layer SlotTonalContext Assembler (Max Depth = 3: Home + <=2 Temp)
 * ========================================================================== */

function chordThirdQuality(intervals: readonly number[]): TonalTargetQuality {
  let hasMin3 = false;
  let hasMaj3 = false;
  for (let i = 0; i < intervals.length; i++) {
    const iv = normPc(intervals[i]);
    if (iv === 3) hasMin3 = true;
    else if (iv === 4) hasMaj3 = true;
  }
  if (hasMaj3) return 'major';
  if (hasMin3) return 'minor';
  return 'neutral';
}

function isMinorOrHalfDim(intervals: readonly number[]): boolean {
  let hasMin3 = false;
  let hasMaj3 = false;
  let hasDim5 = false;
  let hasP5 = false;
  let has6 = false;
  let hasMin7 = false;
  for (let i = 0; i < intervals.length; i++) {
    const iv = normPc(intervals[i]);
    if (iv === 3) hasMin3 = true;
    else if (iv === 4) hasMaj3 = true;
    else if (iv === 6) hasDim5 = true;
    else if (iv === 7) hasP5 = true;
    else if (iv === 9) has6 = true;
    else if (iv === 10) hasMin7 = true;
  }
  const isDim7 = hasMin3 && !hasMaj3 && hasDim5 && !hasP5 && has6 && !hasMin7;
  return hasMin3 && !hasMaj3 && !isDim7;
}

interface VerifiedTonicization {
  source: Exclude<TonalLayerSource, 'M2_domain'>;
  targetPc: number;
  targetMinor: boolean;
  targetQuality: TonalTargetQuality;
  mode: TonalModeId;
  scaleMask12: number;
  phase: Exclude<TonicizationPhase, 'none'>;
  chainLen: 2 | 3;
  startSlot: number;
  endSlot: number;
  targetOffset: number;
}

/**
 * Assemble the immutable fixed-depth (<=3) `SlotTonalContext` for every chord slot
 * from Step 1 authored baseline tags + Step 2 M1/M2/M3 ops + Step 3 connectors.
 *
 * Guarantees:
 * - `tempLayers.length <= 2` (`tempDepth` strictly 0 | 1 | 2).
 * - Single-chord borrows / backdoor / epic / special dominants / passing chords NEVER push a layer (+0).
 * - `arrival` and `departure` are stored independently (shared pivot chords never overwrite each other).
 * - Every verified `tonicization` layer actually lands on a matching target chord and differs from the active env.
 */
export function buildScoreTonalContexts(
  chords: readonly ChordEvent[],
  keyRootPc: number,
  isMinor: boolean,
  isAssembledSong: boolean,
  records?: readonly SlotTonalWriteRecord[]
): readonly SlotTonalContext[] {
  const n = chords.length;
  const home = createHomeKey(keyRootPc, isMinor);
  if (n === 0) return Object.freeze([]);

  // Pass 1: Build environment (`mode_shift`) layers from M2.2/M2.3 shifts or authored modal spans.
  // Every span shares one frozen object. Reference equality identifies the span.
  const envLayers: (TonalLayer | undefined)[] = new Array(n).fill(undefined);
  let i = 0;
  while (i < n) {
    const ch = chords[i];
    const rec = records?.[i];
    const shift = normPc(rec?.modalShiftSemitones ?? ch.modalShiftSemitones ?? 0);
    if (shift > 0) {
      let j = i;
      while (j + 1 < n) {
        const nextShift = normPc(records?.[j + 1]?.modalShiftSemitones ?? chords[j + 1].modalShiftSemitones ?? 0);
        if (nextShift !== shift) break;
        j++;
      }
      const tonicPc = normPc(keyRootPc + shift);
      const mode: TonalModeId = isMinor ? 'aeolian' : 'ionian';
      const layer = Object.freeze<TonalLayer>({
        kind: 'mode_shift',
        source: 'M2_domain',
        tonicPc,
        mode,
        isMinor,
        targetQuality: isMinor ? 'minor' : 'major',
        scaleMask12: tonalModeMask12(tonicPc, mode),
        startSlot: i,
        endSlot: j,
        phase: 'none',
        chainLen: 0,
      });
      envLayers.fill(layer, i, j + 1);
      i = j + 1;
      continue;
    }

    const authored = rec?.opTag ? undefined : rec?.authoredTag;
    if (authored?.kind === 'mode_shift') {
      let j = i;
      while (j + 1 < n) {
        const nextRec = records?.[j + 1];
        const nextAuth = nextRec?.opTag ? undefined : nextRec?.authoredTag;
        const nextShift = normPc(nextRec?.modalShiftSemitones ?? chords[j + 1].modalShiftSemitones ?? 0);
        if (
          nextShift > 0 ||
          (isAssembledSong && chords[j + 1].cycleIndex !== ch.cycleIndex) ||
          nextAuth?.kind !== 'mode_shift' ||
          nextAuth.groupId !== authored.groupId ||
          nextAuth.relTonic !== authored.relTonic ||
          nextAuth.mode !== authored.mode
        ) {
          break;
        }
        j++;
      }
      if (j > i) {
        const tonicPc = normPc(keyRootPc + authored.relTonic);
        const layer = Object.freeze<TonalLayer>({
          kind: 'mode_shift',
          source: 'authored',
          tonicPc,
          mode: authored.mode,
          isMinor: authored.isMinor,
          targetQuality: authored.isMinor ? 'minor' : 'major',
          scaleMask12: tonalModeMask12(tonicPc, authored.mode),
          startSlot: i,
          endSlot: j,
          phase: 'none',
          chainLen: 0,
        });
        envLayers.fill(layer, i, j + 1);
      }
      i = j + 1;
      continue;
    }

    i++;
  }

  // Pass 2: A rewrite overrides the authored tag. Verify the landing against the final score.
  const localColors: LocalColorKind[] = new Array(n).fill('none');
  const verified: (VerifiedTonicization | undefined)[] = new Array(n).fill(undefined);

  const resolveSlotIndex = (from: number, offset: number): number => {
    const raw = from + offset;
    if (raw >= 0 && raw < n) return raw;
    if (!isAssembledSong && n > 1) return ((raw % n) + n) % n;
    return -1;
  };

  for (let idx = 0; idx < n; idx++) {
    const rec = records?.[idx];
    const ch = chords[idx];
    // A written color can acquire a real V/X landing after slicing. Verify that
    // transition like any other candidate, while preserving explicit operations.
    const written = rec?.authoredTag;
    const cand = rec?.opTag ?? (written?.kind === 'local_color' &&
      ch.borrowedSource === 'secondary_dominant' && ch.localTonalCenterPc !== undefined
      ? tonV(ch.localTonalCenterPc - keyRootPc, !!ch.appliedTargetMinor)
      : written);
    if (!cand) {
      if (ch.category === 'modal_interchange') {
        localColors[idx] = ch.borrowedSource === 'backdoor_dominant' ? 'backdoor_cadence' : 'borrowed_chord';
      } else if (ch.category === 'passing_chromatic') {
        localColors[idx] = 'passing_chromatic';
      }
      continue;
    }
    if (cand.kind === 'local_color') localColors[idx] = cand.color;
    if (cand.kind !== 'tonicization' || (cand.targetOffset !== 1 && cand.targetOffset !== 2)) continue;
    const targetPc = normPc(keyRootPc + cand.relTarget);
    // A replacement can preserve the old destination while changing the
    // source. Only the surviving ii, V or tritone substitute may open a layer.
    const degree = cand.phase === 'prep_ii' ? 2 : cand.phase === 'dom_v' ? 7 : 1;
    if (ch.rootPc !== normPc(targetPc + degree) ||
        !(cand.phase === 'prep_ii' ? isMinorOrHalfDim(ch.intervals) : isDominant(ch.intervals))) continue;
    const endSlot = resolveSlotIndex(idx, cand.targetOffset);
    if (endSlot < 0 || chords[endSlot].rootPc !== targetPc) continue;
    // A semitone connector into iiø keeps its chromatic motion without tonicizing iiø.
    if (isDiminishedTarget(chords[endSlot].intervals)) continue;

    const env = envLayers[idx] ?? home;
    const actualQuality = chordThirdQuality(chords[endSlot].intervals);
    const targetMinor = actualQuality === 'minor' ? true : actualQuality === 'major' ? false : cand.targetMinor;
    const sameAsEnv =
      targetPc === env.tonicPc &&
      (actualQuality === 'neutral' || targetMinor === env.isMinor);

    if (sameAsEnv) {
      // Resolving to the active environment's own tonic is a home/domain cadence, not a new tonal layer.
      if (cand.phase === 'sub_v') {
        localColors[idx] = 'tritone_sub_home';
      }
      continue;
    }

    const mode: TonalModeId =
      actualQuality === 'neutral' ? 'mixolydian' : targetMinor ? 'aeolian' : 'ionian';
    verified[idx] = {
      source: rec?.opTag?.kind === 'tonicization' ? rec.opTag.source : 'authored',
      targetPc,
      targetMinor,
      targetQuality: actualQuality,
      mode,
      scaleMask12: tonalModeMask12(targetPc, mode),
      phase: cand.phase,
      // A written ii may have been replaced by a local borrow or cut at a seam.
      chainLen: cand.phase === 'prep_ii' ? 3 : 2,
      startSlot: idx,
      endSlot,
      targetOffset: cand.targetOffset,
    };
  }

  // Pass 3: Confirm both halves against the finalized score before publishing a three-chord chain.
  // A repeated dominant also needs a surviving second half at the same landing.
  for (let idx = 0; idx < n; idx++) {
    const cur = verified[idx];
    if (!cur || (cur.phase !== 'prep_ii' && cur.targetOffset === 1)) continue;
    const next = resolveSlotIndex(idx, 1);
    const v = verified[next];
    if (cur.targetOffset !== 2 || !v || v.phase === 'prep_ii' || v.targetOffset !== 1 ||
        (cur.phase !== 'prep_ii' && cur.phase !== v.phase) ||
        cur.targetPc !== v.targetPc || cur.endSlot !== v.endSlot ||
        chords[idx].cycleIndex !== chords[next].cycleIndex || envLayers[idx] !== envLayers[next]) {
      verified[idx] = undefined;
    } else {
      // Both V slots share the same start. Only an adjacent ii–V–I has length three.
      v.chainLen = cur.chainLen;
      v.startSlot = idx;
    }
  }

  // Pass 4: A natural ii can precede a domain change when the landing remains
  // external to both environments (#1740). A return to either tonic stays local (#1091).
  for (let idx = 1; idx < n; idx++) {
    const v = verified[idx];
    if (!v || v.phase !== 'dom_v' || v.targetOffset !== 1 || v.chainLen !== 2 || v.startSlot !== idx) continue;
    const p = idx - 1;
    if (chords[p].cycleIndex !== chords[idx].cycleIndex) continue;
    if (envLayers[p] !== envLayers[idx] &&
        (v.targetPc === (envLayers[p] ?? home).tonicPc || v.targetPc === (envLayers[idx] ?? home).tonicPc)) continue;
    if (verified[p]) continue;
    if (localColors[p] !== 'none') continue;
    const prevCh = chords[p];
    if (prevCh.rootPc !== normPc(v.targetPc + 2)) continue;
    if (!isMinorOrHalfDim(prevCh.intervals)) continue;

    v.chainLen = 3;
    v.startSlot = p;
    verified[p] = {
      ...v,
      phase: 'prep_ii',
      targetOffset: v.targetOffset + 1,
    };
  }

  // Pass 5: Collect independent arrival & departure records (shared pivot chords retain both!).
  const arrivals: (TonalArrival | undefined)[] = new Array(n).fill(undefined);
  const departures: (TonalDeparture | undefined)[] = new Array(n).fill(undefined);

  for (let idx = 0; idx < n; idx++) {
    const t = verified[idx];
    if (!t) continue;
    departures[idx] = Object.freeze({
      nextTargetPc: t.targetPc,
      nextTargetMinor: t.targetMinor,
      nextTargetQuality: t.targetQuality,
      role: t.phase,
      source: t.source,
    });
    if ((t.phase === 'dom_v' || t.phase === 'sub_v') && t.targetOffset === 1) {
      arrivals[t.endSlot] = Object.freeze({
        resolvedTargetPc: t.targetPc,
        resolvedMinor: t.targetMinor,
        resolvedQuality: t.targetQuality,
        fromSource: t.source,
        fromChainLen: t.chainLen,
      });
    }
  }

  // Pass 6: Assemble final fixed-depth (<= 3) SlotTonalContext for every slot.
  const contexts: SlotTonalContext[] = new Array(n);
  for (let idx = 0; idx < n; idx++) {
    const tempLayers: TonalLayer[] = [];
    const env = envLayers[idx];
    if (env) {
      tempLayers.push(env);
    }
    const ton = verified[idx];
    if (ton && tempLayers.length < 2) {
      tempLayers.push(Object.freeze<TonalLayer>({
        kind: 'tonicization',
        source: ton.source,
        tonicPc: ton.targetPc,
        mode: ton.mode,
        isMinor: ton.targetMinor,
        targetQuality: ton.targetQuality,
        scaleMask12: ton.scaleMask12,
        startSlot: ton.startSlot,
        endSlot: ton.endSlot,
        phase: ton.phase,
        chainLen: ton.chainLen,
      }));
    }

    const lc = localColors[idx];
    contexts[idx] = Object.freeze({
      home,
      tempLayers: Object.freeze(tempLayers),
      tempDepth: tempLayers.length as 0 | 1 | 2,
      localColor: lc,
      localBorrow: isLocalBorrowColor(lc),
      isPassing: lc === 'passing_chromatic',
      arrival: arrivals[idx],
      departure: departures[idx],
    });
  }

  return Object.freeze(contexts);
}
