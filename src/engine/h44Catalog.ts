import {
  AFE_H44_PROTOTYPES,
  afeH44PrototypeById,
  afeScaleMaskByName,
  type AfeH44ProgressionPrototype,
  type AfeH44ProgressionSlot,
} from './kb/afeKb';
import type { ChordCategory, ChordQualityId, GrooveModeId } from './types';

// Exact 41 vetted H44 templates active in the local workbench (all 67 raw AFE
// prototypes remain accessible via AFE_H44_PROTOTYPES / afeH44PrototypeById).
const titles = {
  pop_minor_iv_sigh_8: '小四级叹息',
  pop_epic_cadence_8: '史诗终止',
  pop_jpop_canon_251_bar_replace_8: '日系卡农接二五一',
  pop_jpop_chromatic_walkdown_8: '日系半音下行',
  pop_min_aeolian_8: '自然小调循环',
  pop_min_modal_cad_8: '小调调式终止',
  pop_min_dorian_lift_8: '小调多利亚上扬',
  rnb_min_neo_soul_8: '小调 Neo-Soul',
  rnb_maj_common_tone_8: '大调共同音',
  rnb_backdoor_8: '后门进行',
  rnb_applied_dominant_loop_8: '副属循环',
  rnb_backdoor_answer_8: '后门应答',
  rnb_minor_dorian_lift_8: '小调多利亚上扬',
  jazz_1625_8: '一六二五',
  jazz_min_251_8: '小调二五一',
  jazz_rhythm_bridge_8: 'Rhythm Changes 桥段',
  jazz_autumn_leaves_8: '秋叶',
  acg_piano_minor_aeolian_theme_8: '自然小调主题',
  acg_piano_minor_aeolian_cell_4: '自然小调四小节短句',
  acg_piano_minor_relative_dorian_lift_4: '关系调与多利亚上扬',
  acg_piano_minor_harmonic_cadence_4: '和声小调终止',
  acg_topvoice_common_tone_8: '高声部共同音',
  acg_borrowed_cadence_8: '借用和弦终止',
  acg_suspended_arrival_8: '悬挂和弦落点',
  acg_jpop_456_deceptive_8: '日系四五六阻碍终止',
  acg_minor_circle_8: '小调五度循环',
  lofi_descending_soul_4: 'Soul 下行',
  lofi_minor_four_chord_soul_4: '小调四和弦 Soul',
  lofi_major_warm_8: '暖色大调',
  lofi_emo_secondary_vi_8: '副属引向 vi',
  lofi_descending_bass_8: '下行低音',
  lofi_iv_start_float_8: '四级起始的悬浮进行',
  lofi_minor_aeolian_8: '自然小调',
  lofi_minor_aeolian_ebb_8: '自然小调低涌悬浮',
  lofi_minor_emo_8: '小调抒情',
  lofi_dorian_soft_8: '柔和多利亚',
  lofi_neosoul_soft_8: '柔和 Neo-Soul',
  lofi_251_sus_loop_8: '悬挂二五一循环',
  lofi_phrygian_hint_8: '弗里几亚色彩',
  lofi_short_four_cell_4: '四和弦顺阶暖循环',
  lofi_minor_iv_sigh_8: 'Lo-Fi 小四级叹息',
} as const;

export type H44TemplateId = keyof typeof titles;
export const H44_IDS = Object.keys(titles) as H44TemplateId[];
const H44_ID_SET = new Set<string>(H44_IDS);

export function isH44Template(id: string): id is H44TemplateId {
  return H44_ID_SET.has(id);
}

const qualities = {
  '13': 'full_dom13', '13sus4': 'dom13sus4', '6/9': 'dom6_9', '7': 'dom7',
  '7#9': 'dom7_sh9', '7alt': 'h44_alt', '7b13': 'dom7_b13', '7b9': 'dom7b9',
  '7sus4': 'dom7sus4', '9': 'dom9', '9sus4': 'dom9sus4', add9: 'add9',
  m11: 'm11', 'm6/9': 'm6_9', m7: 'm7', m7b5: 'm7b5', m9: 'm9', madd9: 'madd9',
  maj: 'maj', maj13: 'maj13', maj7: 'maj7', maj9: 'maj9', min: 'min', sus2: 'h44_sus2',
} as const satisfies Record<string, ChordQualityId>;

export const H44_GROOVE = {
  POP: 'pop', RNB: 'rnb', JAZZ: 'jazz', BLUES: 'jazz', ACG: 'pianosong', LOFI: 'boombap',
} as const satisfies Record<string, GrooveModeId>;

const styleLabels = { POP: 'Pop', RNB: 'R&B', JAZZ: 'Jazz', BLUES: 'Blues', ACG: 'ACG 钢琴', LOFI: 'Lo-Fi' };
const roleLabels = { verse: '主歌', chorus: '副歌', bridge: '桥段', loop: '循环', intro: '引子', ending: '尾声' };

export type H44Slot = AfeH44ProgressionSlot;
export interface H44Score extends Omit<AfeH44ProgressionPrototype, 'id' | 'lengthBars'> {
  readonly lengthBars: 4 | 8 | 12;
}

const scores = Object.fromEntries(
  H44_IDS.map(id => {
    const proto = afeH44PrototypeById(id);
    if (!proto) throw new Error(`Missing AFE H44 prototype "${id}" in copied KB progressions.json`);
    const { id: _id, ...rest } = proto;
    void _id;
    return [id, rest];
  })
) as Record<H44TemplateId, H44Score>;

export { AFE_H44_PROTOTYPES, afeH44PrototypeById };

export function h44Score(id: H44TemplateId): H44Score {
  return scores[id];
}

export function h44Meta(id: H44TemplateId) {
  const score = h44Score(id);
  const roles = score.sectionRoles.map(role => roleLabels[role]).join('、');
  const formula = score.slots.map(s => s.roman).join(' → ');
  return {
    title: styleLabels[score.style] + ' · ' + titles[id],
    subtitle: formula, bars: score.lengthBars, brickCategory: 'AFE H44 原谱' as const,
    brickFormula: formula, description: (score.mode === 'Minor' ? '小调' : '大调') + ' · 适用段落为' + roles,
  };
}

export function h44Quality(slot: H44Slot): ChordQualityId {
  const mapped = qualities[slot.type as keyof typeof qualities];
  if (!mapped) throw new Error(`Unmapped H44 chord type "${slot.type}"`);
  return mapped;
}

export function h44ScaleIntervals(slot: H44Slot): number {
  return slot.forcedScale ? afeScaleMaskByName(slot.forcedScale) : 0;
}

// Preserve the authored mask separately from local chord-scale interpretation.
// A chromatic 7#9 with a natural fifth fits H–W diminished. A non-applied
// altered dominant on bVI in minor is chromatic even without a source tag.
export function h44Harmony(slot: H44Slot, mode: H44Score['mode']) {
  const minorFlatSix = mode === 'Minor' && slot.rootOffset === 8 && slot.type === '7alt' &&
    !slot.borrowedSource && !slot.appliedTarget && !slot.mustResolve;
  const category = minorFlatSix ? 'passing_chromatic' : h44Category(slot);
  const written = h44ScaleIntervals(slot);
  if (written || category !== 'passing_chromatic') return { category, chordScaleIntervals: written };
  const scale = slot.type === '7#9' ? 'Half-Whole Diminished' : slot.type === '7alt' ? 'Altered' : undefined;
  return { category, chordScaleIntervals: scale ? afeScaleMaskByName(scale) : 0 };
}

export function h44FixedBassPc(slot: H44Slot, template?: H44TemplateId) {
  if (slot.bassRole !== 'pedal' || template === 'acg_suspended_arrival_8') return undefined;
  return slot.bassPedalPc;
}

export function h44Bass(slot: H44Slot, intervals: readonly number[], keyRootPc: number, template?: H44TemplateId) {
  // The firmware validates inversion roles against the actual chord (a sus4 has no third).
  if (slot.bassRole === 'pedal' && slot.bassPedalPc !== undefined) {
    const fixed = h44FixedBassPc(slot, template);
    return fixed === undefined ? slot.bassPedalPc : (fixed - keyRootPc + 12) % 12;
  }
  const third = intervals[1], fifth = intervals[2];
  if (slot.bassRole === '3rd' && (third === 3 || third === 4)) return (slot.rootOffset + third) % 12;
  if (slot.bassRole === '5th' && fifth >= 6 && fifth <= 8) return (slot.rootOffset + fifth) % 12;
  return slot.rootOffset;
}

export function h44Category(slot: H44Slot): ChordCategory {
  switch (slot.borrowedSource) {
    case 'secondary_dominant': return 'secondary_dominant';
    case 'secondary_ii_v': return slot.roman.startsWith('ii/') ? 'passing_chromatic' : 'secondary_dominant';
    case 'backdoor_dominant': case 'modal_interchange': return 'modal_interchange';
    case 'chromatic_color': return 'passing_chromatic';
    default: return 'diatonic';
  }
}
