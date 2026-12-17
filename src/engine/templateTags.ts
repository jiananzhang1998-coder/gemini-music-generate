import { BODY_SOURCE_BARS } from './sectionArrangement';
import type {
  GrooveStyleBankId,
  TemplateCadenceEnd,
  TemplateId,
  TemplatePartRole,
} from './types';

export const STYLE_TAG_BIT: Record<GrooveStyleBankId, number> = {
  boombap: 1 << 0,
  jazz: 1 << 1,
  rnb: 1 << 2,
  pop: 1 << 3,
  pianosong: 1 << 4,
};

/**
 * Curated 5-style multi-tag mapping for all 62 vetted 4/8/12-bar progressions.
 * Index 0 is the primary style (default groove); subsequent entries are compatible styles.
 */
export const TEMPLATE_STYLE_TAGS: Record<
  TemplateId,
  readonly [GrooveStyleBankId, ...GrooveStyleBankId[]]
> = {
  // Core curated 4/8-bar progressions (11)
  '1645': ['pop', 'pianosong'],
  '4536251': ['pop', 'pianosong'],
  canon: ['pop', 'pianosong'],
  take_a_train: ['jazz'],
  blue_bossa: ['jazz'],
  rhythm_changes_a: ['jazz'],
  minor_blues_sad: ['jazz'],
  bossa_girl_ipanema: ['jazz'],
  neo_soul_chromatic: ['rnb', 'boombap'],
  andalusian_epic: ['pianosong', 'pop'],
  gospel_plagal_walk: ['rnb'],

  // Authored 4/8/12-bar progressions (13; 12-bar exclusively for Jazz/Blues)
  lofi_4_dusty_loop: ['boombap', 'rnb'],
  rnb_4_neosoul_pocket: ['rnb', 'boombap'],
  jazz_4_turnaround: ['jazz'],
  pop_4_modern_anthem: ['pop'],
  piano_4_cantabile_sketch: ['pianosong', 'pop'],
  lofi_8_midnight_tape: ['boombap'],
  rnb_8_gospel_walkup: ['rnb'],
  pop_8_ballad_arc: ['pop', 'pianosong'],
  piano_8_cinematic_horizon: ['pianosong'],
  jazz_8_diatonic_swing: ['jazz'],
  jazz_8_minor_diatonic: ['jazz'],
  jazz_12_bebop_blues: ['jazz'],
  jazz_12_minor_blues: ['jazz'],
  pop_8_vi_6415: ['pop', 'pianosong'],
  pop_8_anthem_4156: ['pop', 'pianosong'],
  pop_8_diatonic_bridge: ['pop', 'pianosong'],
  pop_8_minor_andalusian: ['pop', 'pianosong'],
  rnb_8_neosoul_diatonic: ['rnb', 'boombap'],
  rnb_8_minor_slowjam: ['rnb', 'boombap'],
  jazz_8_fly_me_circle: ['jazz'],
  jazz_8_iv_bridge: ['jazz'],
  jazz_8_modal_so_what: ['jazz'],
  piano_8_ascending_bass: ['pianosong', 'pop'],
  piano_8_minor_line_bass: ['pianosong', 'pop'],
  lofi_8_plagal_float: ['boombap', 'rnb'],
  rnb_8_just_two_of_us: ['rnb', 'boombap', 'jazz'],
  jazz_8_minor_line_cliche: ['jazz', 'pianosong'],
  jazz_8_dorian_vamp_cadence: ['jazz', 'rnb', 'boombap'],
  pop_8_mixolydian_plagal: ['pop'],
  rnb_8_quiet_storm_diatonic: ['rnb', 'boombap', 'pop'],
  pop_8_minor_prechorus_bridge: ['pop', 'pianosong'],
  pop_8_creep_sigh: ['pop', 'pianosong'],
  pop_8_marunouchi_citypop: ['pop', 'rnb', 'boombap'],
  pop_8_komuro_6451: ['pop', 'pianosong'],
  pop_8_minor_velvet_verse: ['pop', 'rnb'],
  pop_8_dorian_rock_minor: ['pop', 'boombap', 'rnb'],
  lofi_8_nujabes_2536: ['boombap', 'rnb'],
  lofi_8_jazzhop_minor_circle: ['boombap', 'jazz', 'rnb'],
  lofi_4_dilla_slide: ['boombap', 'rnb'],
  rnb_8_gospel_736: ['rnb', 'boombap'],
  rnb_8_minor_velvet_bridge: ['rnb', 'boombap'],
  jazz_8_misty_standard: ['jazz'],
  jazz_8_lady_bird_bridge: ['jazz'],
  jazz_8_diatonic_bridge: ['jazz'],
  piano_8_ghibli_lydian: ['pianosong'],
  piano_8_chromatic_mediant: ['pianosong'],
  piano_8_neapolitan_minor: ['pianosong'],
  piano_8_minor_chromatic_sigh: ['pianosong', 'pop', 'jazz'],
  pop_8_minor_hotel_descent: ['pop', 'pianosong'],
  jazz_8_minor_valentine_cliche: ['jazz', 'pianosong', 'rnb'],
  jazz_8_minor_iv_line_cliche: ['jazz', 'pianosong', 'rnb'],
  rnb_8_minor_lament_walk: ['rnb', 'boombap', 'pop'],
  pop_8_minor_stairway_epic: ['pianosong', 'pop'],

  // Vetted AFE H44 Pop (7)
  pop_minor_iv_sigh_8: ['pop', 'pianosong'],
  pop_epic_cadence_8: ['pop', 'pianosong'],
  pop_jpop_canon_251_bar_replace_8: ['pop', 'pianosong'],
  pop_jpop_chromatic_walkdown_8: ['pop', 'pianosong'],
  pop_min_aeolian_8: ['pop', 'pianosong'],
  pop_min_modal_cad_8: ['pop', 'pianosong'],
  pop_min_dorian_lift_8: ['pop'],

  // Vetted AFE H44 R&B (6)
  rnb_min_neo_soul_8: ['rnb', 'boombap'],
  rnb_maj_common_tone_8: ['rnb', 'pop'],
  rnb_backdoor_8: ['rnb'],
  rnb_applied_dominant_loop_8: ['rnb'],
  rnb_backdoor_answer_8: ['rnb'],
  rnb_minor_dorian_lift_8: ['rnb', 'boombap'],

  // Vetted AFE H44 Jazz (4)
  jazz_1625_8: ['jazz'],
  jazz_min_251_8: ['jazz'],
  jazz_rhythm_bridge_8: ['jazz'],
  jazz_autumn_leaves_8: ['jazz'],

  // Vetted AFE H44 ACG / Piano (9)
  acg_piano_minor_aeolian_theme_8: ['pianosong', 'pop'],
  acg_piano_minor_aeolian_cell_4: ['pianosong', 'pop'],
  acg_piano_minor_relative_dorian_lift_4: ['pianosong'],
  acg_piano_minor_harmonic_cadence_4: ['pianosong', 'pop'],
  acg_topvoice_common_tone_8: ['pianosong', 'pop'],
  acg_borrowed_cadence_8: ['pianosong', 'pop'],
  acg_suspended_arrival_8: ['pianosong', 'pop'],
  acg_jpop_456_deceptive_8: ['pianosong', 'pop'],
  acg_minor_circle_8: ['pianosong', 'pop'],

  // Vetted AFE H44 Lo-Fi (15)
  lofi_descending_soul_4: ['boombap', 'rnb'],
  lofi_minor_four_chord_soul_4: ['boombap', 'rnb'],
  lofi_major_warm_8: ['boombap', 'pop'],
  lofi_emo_secondary_vi_8: ['boombap', 'rnb'],
  lofi_descending_bass_8: ['boombap', 'pianosong'],
  lofi_iv_start_float_8: ['boombap', 'pop', 'pianosong'],
  lofi_minor_aeolian_8: ['boombap'],
  lofi_minor_aeolian_ebb_8: ['boombap', 'rnb'],
  lofi_minor_emo_8: ['boombap', 'pop'],
  lofi_dorian_soft_8: ['boombap', 'rnb'],
  lofi_neosoul_soft_8: ['boombap', 'rnb'],
  lofi_251_sus_loop_8: ['boombap', 'rnb'],
  lofi_phrygian_hint_8: ['boombap'],
  lofi_short_four_cell_4: ['boombap', 'rnb'],
  lofi_minor_iv_sigh_8: ['boombap', 'rnb'],
};

export function templateStyleMask(id: TemplateId): number {
  return TEMPLATE_STYLE_TAGS[id].reduce((mask, s) => mask | STYLE_TAG_BIT[s], 0);
}

export function templateHasStyle(id: TemplateId, style: GrooveStyleBankId): boolean {
  return TEMPLATE_STYLE_TAGS[id].includes(style);
}

export const SONG_META_ROLE_A = 0;
export const SONG_META_ROLE_B = 1;
export const SONG_META_ROLE_C = 2;
export const SONG_META_CADENCE_CLOSED = 1 << 2; // bit 2: CLOSED tonic cadence
export const SONG_META_ELIGIBLE_POOL = 1 << 3;  // bit 3: supported source length, subject to the selected form
export const SONG_META_CAN_A = 1 << 4;          // bit 4: qualified for Verse / Head / Main Groove (A)
export const SONG_META_CAN_B = 1 << 5;          // bit 5: qualified for Chorus / Peak / Answer (B)
export const SONG_META_CAN_C = 1 << 6;          // bit 6: qualified for Bridge / Contrast / Beat Drop (C)

export const ROLE_BIT_A = 1;
export const ROLE_BIT_B = 2;
export const ROLE_BIT_C = 4;

/**
 * Song-assembly metadata for all 62 vetted progressions:
 * - [0] partRole: primary role ('A' 平稳立调主歌, 'B' 情绪推开副歌, 'C' 离家悬停桥段)
 * - [1] cadenceEnd: 'OPEN' (开放尾推向下一段) | 'CLOSED' (闭合尾稳收主和弦)
 * Climax borrow choruses (gospel_plagal_walk, pop_minor_iv_sigh_8, acg_topvoice_common_tone_8)
 * live in B (never polluting clean A1 verses); IV-starting open piano_4_cantabile_sketch lives in C.
 */
export const TEMPLATE_SONG_ROLES: Record<
  TemplateId,
  readonly [TemplatePartRole, TemplateCadenceEnd]
> = {
  // Core 4/8-bar progressions (11)
  '1645': ['A', 'OPEN'],
  '4536251': ['B', 'CLOSED'],
  canon: ['A', 'OPEN'],
  take_a_train: ['A', 'OPEN'],
  blue_bossa: ['A', 'CLOSED'],
  rhythm_changes_a: ['A', 'OPEN'],
  minor_blues_sad: ['B', 'OPEN'],
  bossa_girl_ipanema: ['A', 'OPEN'],
  neo_soul_chromatic: ['C', 'OPEN'],
  andalusian_epic: ['C', 'CLOSED'],
  gospel_plagal_walk: ['B', 'CLOSED'],

  // Authored 4/8/12-bar progressions (13)
  lofi_4_dusty_loop: ['A', 'OPEN'],
  rnb_4_neosoul_pocket: ['B', 'OPEN'],
  jazz_4_turnaround: ['A', 'OPEN'],
  pop_4_modern_anthem: ['B', 'OPEN'],
  piano_4_cantabile_sketch: ['C', 'OPEN'],
  lofi_8_midnight_tape: ['A', 'OPEN'],
  rnb_8_gospel_walkup: ['B', 'OPEN'],
  pop_8_ballad_arc: ['A', 'OPEN'],
  piano_8_cinematic_horizon: ['B', 'OPEN'],
  jazz_8_diatonic_swing: ['A', 'OPEN'],
  jazz_8_minor_diatonic: ['A', 'OPEN'],
  jazz_12_bebop_blues: ['B', 'OPEN'],
  jazz_12_minor_blues: ['B', 'OPEN'],
  pop_8_vi_6415: ['B', 'OPEN'],
  pop_8_anthem_4156: ['B', 'OPEN'],
  pop_8_diatonic_bridge: ['C', 'OPEN'],
  pop_8_minor_andalusian: ['A', 'OPEN'],
  rnb_8_neosoul_diatonic: ['A', 'OPEN'],
  rnb_8_minor_slowjam: ['A', 'OPEN'],
  jazz_8_fly_me_circle: ['B', 'CLOSED'],
  jazz_8_iv_bridge: ['C', 'OPEN'],
  jazz_8_modal_so_what: ['C', 'OPEN'],
  piano_8_ascending_bass: ['A', 'OPEN'],
  piano_8_minor_line_bass: ['A', 'OPEN'],
  lofi_8_plagal_float: ['C', 'OPEN'],
  rnb_8_just_two_of_us: ['B', 'OPEN'],
  jazz_8_minor_line_cliche: ['A', 'OPEN'],
  jazz_8_dorian_vamp_cadence: ['C', 'OPEN'],
  pop_8_mixolydian_plagal: ['C', 'OPEN'],
  rnb_8_quiet_storm_diatonic: ['A', 'OPEN'],
  pop_8_minor_prechorus_bridge: ['C', 'OPEN'],
  pop_8_creep_sigh: ['B', 'OPEN'],
  pop_8_marunouchi_citypop: ['B', 'OPEN'],
  pop_8_komuro_6451: ['B', 'OPEN'],
  pop_8_minor_velvet_verse: ['A', 'OPEN'],
  pop_8_dorian_rock_minor: ['B', 'OPEN'],
  lofi_8_nujabes_2536: ['A', 'OPEN'],
  lofi_8_jazzhop_minor_circle: ['A', 'OPEN'],
  lofi_4_dilla_slide: ['C', 'OPEN'],
  rnb_8_gospel_736: ['B', 'OPEN'],
  rnb_8_minor_velvet_bridge: ['C', 'OPEN'],
  jazz_8_misty_standard: ['A', 'OPEN'],
  jazz_8_lady_bird_bridge: ['C', 'OPEN'],
  jazz_8_diatonic_bridge: ['C', 'OPEN'],
  piano_8_ghibli_lydian: ['A', 'OPEN'],
  piano_8_chromatic_mediant: ['B', 'OPEN'],
  piano_8_neapolitan_minor: ['B', 'CLOSED'],
  piano_8_minor_chromatic_sigh: ['A', 'OPEN'],
  pop_8_minor_hotel_descent: ['A', 'OPEN'],
  jazz_8_minor_valentine_cliche: ['A', 'OPEN'],
  jazz_8_minor_iv_line_cliche: ['B', 'OPEN'],
  rnb_8_minor_lament_walk: ['A', 'OPEN'],
  pop_8_minor_stairway_epic: ['C', 'OPEN'],

  // Vetted AFE H44 Pop (7)
  pop_minor_iv_sigh_8: ['B', 'CLOSED'],
  pop_epic_cadence_8: ['B', 'CLOSED'],
  pop_jpop_canon_251_bar_replace_8: ['B', 'OPEN'],
  pop_jpop_chromatic_walkdown_8: ['C', 'OPEN'],
  pop_min_aeolian_8: ['A', 'OPEN'],
  pop_min_modal_cad_8: ['C', 'OPEN'],
  pop_min_dorian_lift_8: ['C', 'CLOSED'],

  // Vetted AFE H44 R&B (6)
  rnb_min_neo_soul_8: ['A', 'CLOSED'],
  rnb_maj_common_tone_8: ['A', 'OPEN'],
  rnb_backdoor_8: ['B', 'CLOSED'],
  rnb_applied_dominant_loop_8: ['C', 'OPEN'],
  rnb_backdoor_answer_8: ['B', 'CLOSED'],
  rnb_minor_dorian_lift_8: ['C', 'OPEN'],

  // Vetted AFE H44 Jazz (4)
  jazz_1625_8: ['A', 'OPEN'],
  jazz_min_251_8: ['C', 'OPEN'],
  jazz_rhythm_bridge_8: ['C', 'OPEN'],
  jazz_autumn_leaves_8: ['B', 'CLOSED'],

  // Vetted AFE H44 ACG / Piano (9)
  acg_piano_minor_aeolian_theme_8: ['B', 'OPEN'],
  acg_piano_minor_aeolian_cell_4: ['A', 'OPEN'],
  acg_piano_minor_relative_dorian_lift_4: ['C', 'OPEN'],
  acg_piano_minor_harmonic_cadence_4: ['B', 'CLOSED'],
  acg_topvoice_common_tone_8: ['B', 'CLOSED'],
  acg_borrowed_cadence_8: ['C', 'OPEN'],
  acg_suspended_arrival_8: ['A', 'CLOSED'],
  acg_jpop_456_deceptive_8: ['B', 'CLOSED'],
  acg_minor_circle_8: ['C', 'CLOSED'],

  // Vetted AFE H44 Lo-Fi (12)
  lofi_descending_soul_4: ['A', 'CLOSED'],
  lofi_minor_four_chord_soul_4: ['B', 'OPEN'],
  lofi_major_warm_8: ['A', 'OPEN'],
  lofi_emo_secondary_vi_8: ['C', 'OPEN'],
  lofi_descending_bass_8: ['A', 'OPEN'],
  lofi_iv_start_float_8: ['B', 'OPEN'],
  lofi_minor_aeolian_8: ['A', 'OPEN'],
  lofi_minor_aeolian_ebb_8: ['C', 'OPEN'],
  lofi_minor_emo_8: ['B', 'CLOSED'],
  lofi_dorian_soft_8: ['A', 'CLOSED'],
  lofi_neosoul_soft_8: ['B', 'OPEN'],
  lofi_251_sus_loop_8: ['A', 'OPEN'],
  lofi_phrygian_hint_8: ['C', 'OPEN'],
  lofi_short_four_cell_4: ['A', 'OPEN'],
  lofi_minor_iv_sigh_8: ['B', 'CLOSED'],
};

/**
 * Multi-role suitability overrides for templates that genuinely serve more than one
 * compositional function (e.g., IV-starting open diatonic loops that excel as both
 * Chorus lift and away-from-tonic Bridge, or clean ii-V-I loops for Jazz/R&B contrast).
 * Templates omitted here default strictly to their primaryRole bit.
 */
const TEMPLATE_EXTRA_ROLE_MASKS: Partial<Record<TemplateId, number>> = {
  take_a_train: ROLE_BIT_A | ROLE_BIT_B,
  andalusian_epic: ROLE_BIT_B | ROLE_BIT_C,
  lofi_4_dusty_loop: ROLE_BIT_A | ROLE_BIT_C,
  rnb_4_neosoul_pocket: ROLE_BIT_B | ROLE_BIT_C,
  pop_4_modern_anthem: ROLE_BIT_A | ROLE_BIT_B,
  piano_4_cantabile_sketch: ROLE_BIT_B | ROLE_BIT_C,
  jazz_8_diatonic_swing: ROLE_BIT_A | ROLE_BIT_B,
  pop_min_modal_cad_8: ROLE_BIT_B | ROLE_BIT_C,
  rnb_min_neo_soul_8: ROLE_BIT_A | ROLE_BIT_B,
  jazz_autumn_leaves_8: ROLE_BIT_B | ROLE_BIT_C,
  acg_piano_minor_harmonic_cadence_4: ROLE_BIT_B | ROLE_BIT_C,
  acg_minor_circle_8: ROLE_BIT_B | ROLE_BIT_C,
  lofi_descending_soul_4: ROLE_BIT_A | ROLE_BIT_B,
  lofi_minor_four_chord_soul_4: ROLE_BIT_A | ROLE_BIT_B,
  lofi_iv_start_float_8: ROLE_BIT_B | ROLE_BIT_C,
  lofi_minor_aeolian_8: ROLE_BIT_A | ROLE_BIT_B | ROLE_BIT_C,
  lofi_dorian_soft_8: ROLE_BIT_A | ROLE_BIT_B,
  lofi_251_sus_loop_8: ROLE_BIT_A | ROLE_BIT_B | ROLE_BIT_C,
  pop_8_vi_6415: ROLE_BIT_A | ROLE_BIT_B,
  pop_8_minor_andalusian: ROLE_BIT_A | ROLE_BIT_B,
  rnb_8_neosoul_diatonic: ROLE_BIT_A | ROLE_BIT_C,
  rnb_8_minor_slowjam: ROLE_BIT_A | ROLE_BIT_B,
  jazz_8_fly_me_circle: ROLE_BIT_A | ROLE_BIT_B,
  jazz_8_modal_so_what: ROLE_BIT_A | ROLE_BIT_C,
  piano_8_ascending_bass: ROLE_BIT_A | ROLE_BIT_B,
  piano_8_minor_line_bass: ROLE_BIT_A | ROLE_BIT_B,
  lofi_8_plagal_float: ROLE_BIT_B | ROLE_BIT_C,
  lofi_minor_aeolian_ebb_8: ROLE_BIT_B | ROLE_BIT_C,
  rnb_8_just_two_of_us: ROLE_BIT_B | ROLE_BIT_C,
  jazz_8_minor_line_cliche: ROLE_BIT_A | ROLE_BIT_C,
  jazz_8_dorian_vamp_cadence: ROLE_BIT_A | ROLE_BIT_C,
  pop_8_mixolydian_plagal: ROLE_BIT_B | ROLE_BIT_C,
  pop_8_minor_prechorus_bridge: ROLE_BIT_B | ROLE_BIT_C,
  pop_8_creep_sigh: ROLE_BIT_B | ROLE_BIT_C,
  pop_8_marunouchi_citypop: ROLE_BIT_B | ROLE_BIT_C,
  pop_8_komuro_6451: ROLE_BIT_A | ROLE_BIT_B,
  pop_8_minor_velvet_verse: ROLE_BIT_A | ROLE_BIT_B,
  pop_8_dorian_rock_minor: ROLE_BIT_A | ROLE_BIT_B,
  lofi_8_nujabes_2536: ROLE_BIT_A | ROLE_BIT_B,
  lofi_8_jazzhop_minor_circle: ROLE_BIT_A | ROLE_BIT_B | ROLE_BIT_C,
  lofi_4_dilla_slide: ROLE_BIT_A | ROLE_BIT_C,
  rnb_8_gospel_736: ROLE_BIT_B | ROLE_BIT_C,
  rnb_8_minor_velvet_bridge: ROLE_BIT_B | ROLE_BIT_C,
  jazz_8_misty_standard: ROLE_BIT_A | ROLE_BIT_B,
  jazz_8_lady_bird_bridge: ROLE_BIT_B | ROLE_BIT_C,
  piano_8_ghibli_lydian: ROLE_BIT_A | ROLE_BIT_C,
  piano_8_chromatic_mediant: ROLE_BIT_B | ROLE_BIT_C,
  piano_8_neapolitan_minor: ROLE_BIT_B | ROLE_BIT_C,
  piano_8_minor_chromatic_sigh: ROLE_BIT_A | ROLE_BIT_C,
  pop_8_minor_hotel_descent: ROLE_BIT_A | ROLE_BIT_C,
  jazz_8_minor_valentine_cliche: ROLE_BIT_A | ROLE_BIT_C,
  jazz_8_minor_iv_line_cliche: ROLE_BIT_B | ROLE_BIT_C,
  rnb_8_minor_lament_walk: ROLE_BIT_A | ROLE_BIT_C,
  pop_8_minor_stairway_epic: ROLE_BIT_A | ROLE_BIT_C,
  lofi_short_four_cell_4: ROLE_BIT_A | ROLE_BIT_B,
  lofi_minor_iv_sigh_8: ROLE_BIT_B | ROLE_BIT_C,
};

export function templatePartRole(id: TemplateId): TemplatePartRole {
  return TEMPLATE_SONG_ROLES[id][0];
}

export function templateRoleMask(id: TemplateId): number {
  const primary = TEMPLATE_SONG_ROLES[id][0];
  const primaryBit = primary === 'A' ? ROLE_BIT_A : primary === 'B' ? ROLE_BIT_B : ROLE_BIT_C;
  return (TEMPLATE_EXTRA_ROLE_MASKS[id] ?? 0) | primaryBit;
}

export function templateHasRole(id: TemplateId, role: TemplatePartRole): boolean {
  const bit = role === 'A' ? ROLE_BIT_A : role === 'B' ? ROLE_BIT_B : ROLE_BIT_C;
  return (templateRoleMask(id) & bit) !== 0;
}

export function templateCadenceEnd(id: TemplateId): TemplateCadenceEnd {
  return TEMPLATE_SONG_ROLES[id][1];
}

const supportedLengths = new Set<number>(Object.values(BODY_SOURCE_BARS).flat());
export function templateSongMetaByte(id: TemplateId, bars: number): number {
  const [role, cad] = TEMPLATE_SONG_ROLES[id];
  const roleBits = role === 'A' ? SONG_META_ROLE_A : role === 'B' ? SONG_META_ROLE_B : SONG_META_ROLE_C;
  const cadBit = cad === 'CLOSED' ? SONG_META_CADENCE_CLOSED : 0;
  const eligBit = supportedLengths.has(bars) ? SONG_META_ELIGIBLE_POOL : 0;
  const multiRoleBits = (templateRoleMask(id) & 0x07) << 4;
  return roleBits | cadBit | eligBit | multiRoleBits;
}
