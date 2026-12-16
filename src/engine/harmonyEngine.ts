import { BORROW_MODES, LOCAL_BORROW_MODE, OVERLAY_LIMIT, selectDomainShift, BORROW_LABEL, countBorrowedSlots } from './modalBorrowing';
import { buildSectionPlan, playedSectionPlan } from './sectionPlan';
import { arrangementRng } from './songAssembler';
import { BRIDGE_LABELS, bridgeCategory, targetFamily, bridgeChoices, bridgePair, sectionBars, sectionTexture, type LocalChord } from './sectionArrangement';
import { planArrangement } from './arrangementPlan';
import { arrangementContract, drumProgram } from './corpus100';
import { H44_IDS, h44Score, h44Meta, h44Quality, h44Bass, h44FixedBassPc, h44Category, h44ScaleIntervals, isH44Template, type H44TemplateId } from './h44Catalog';
import {
  activeTonicization,
  buildScoreTonalContexts,
  getAuthoredSlotTag,
  shiftAuthoredTag,
  type AuthoredSlotTag,
  type RuntimeTonalOpTag,
} from './tonalContext';
import {
  afeChordTypeIntervals,
  afeRotateMask12,
  afeScaleMaskByName,
  afeStandaloneContract,
  type AfeResolvedChordContract,
} from './kb/afeKb';
import { generateArrangementScore } from './arrangementBlocks';
export { generateArrangementScore, writeArrangementBlocks } from './arrangementBlocks';
import { performComp } from './afeComp';
import { SONG_FORMS, SONG_FORM_IDS, isMinorTemplate, isSongForm } from './songForms';
import {
  defaultPadEnabledForStyle,
  generatePadTrack, performPadScore,
  GROOVE_PAD_POOLS,
  isPadActiveForArrangement,
  PAD_PROGRAM_CATALOG,
  PAD_PROGRAM_ORDER,
  resolvePadChannelCc,
  resolveStylePadProgram,
} from './padEngine';
import {
  TEMPLATE_SONG_ROLES,
  TEMPLATE_STYLE_TAGS,
  templateCadenceEnd,
  templateHasRole,
  templateHasStyle,
  templatePartRole,
  templateRoleMask,
  templateSongMetaByte,
  templateStyleMask,
} from './templateTags';
import {
  buildSongPalette,
  computeRootFingerprint,
  getRoleHarmonyPool,
  isAssembledSongMode,
  resolveSlotTemplate,
  resolveSongFormForStyle,
  setArrangementProfileProvider,
  SONG_FORM_OPTIONS,
  SONG_FORM_SKELETONS,
  type TemplateArrangementProfile,
} from './songAssembler';
import { closeNoteGates } from './midiNotes';
import {
  BassFeelMode,
  BpmAlignedPocketMetrics,
  ChordCategory,
  ChordEvent,
  ChordQualityId,
  CLEAN_ZONE_ANCHOR,
  CLEAN_ZONE_BUFFER,
  CLEAN_ZONE_CLEAN,
  CLEAN_ZONE_FROZEN,
  CleanZoneAnalysis,
  CleanZoneCode,
  CompFillAction,
  DrumKitVariantIndex,
  FillArchetypeId,
  GeneratorConfig,
  GrooveContract,
  GrooveGridMode,
  GrooveModeId,
  GrooveStyleBankId,
  HARMONY_L2_ALL,
  HARMONY_L2_BORROW,
  HARMONY_L2_CONNECTOR,
  HARMONY_L2_TONICIZE,
  BorrowScope,
  HarmonyBorrowedSource,
  HarmonyLayerMode,
  HarmonyPurityTier,
  HarmonyStep2Module,
  HarmonyTsdFunction,
  PianoNoteEvent,
  ProgressionResult,
  RhythmAlignmentRole,
  SongPalette,
  SongSection,
  SustainPedalEvent,
  TemplateId,
} from './types';
export {
  buildSongPalette,
  getRoleHarmonyPool,
  isAssembledSongMode,
  resolveSlotTemplate,
  resolveSongFormForStyle,
  SONG_FORM_OPTIONS,
  SONG_FORM_SKELETONS,
  TEMPLATE_SONG_ROLES,
  templateCadenceEnd,
  templateHasRole,
  templatePartRole,
  templateRoleMask,
  templateSongMetaByte,
};
export {
  CLEAN_ZONE_ANCHOR,
  CLEAN_ZONE_BUFFER,
  CLEAN_ZONE_CLEAN,
  CLEAN_ZONE_FROZEN,
  HARMONY_L2_ALL,
  HARMONY_L2_BORROW,
  HARMONY_L2_CONNECTOR,
  HARMONY_L2_TONICIZE,
  TEMPLATE_STYLE_TAGS,
  templateHasStyle,
  templateStyleMask,
};
export {
  defaultPadEnabledForStyle,
  generatePadTrack,
  GROOVE_PAD_POOLS,
  isPadActiveForArrangement,
  PAD_PROGRAM_CATALOG,
  PAD_PROGRAM_ORDER,
  resolvePadChannelCc,
  resolveStylePadProgram,
};
import {
  AFE_DRUM_KITS,
  beatsToStepMask,
  bits,
  ESP32_CLOCK_PPQN,
  ESP32_TICKS_PER_BAR,
  getGrooveDrumKit,
  GROOVE_MODE_META,
  GROOVE_MODES,
  GROOVE_STYLE_META,
  GROOVE_STYLE_ORDER,
  maskToStepBeats,
  performDrums,
} from './corpus100';
import {
  DEFAULT_AUDITION_BY_GROOVE,
  generatePedalsForTexture,
} from './pianoCompPrimitives';

import {
  BASS_STYLE_PROFILES,
  generateBassTrack, performBass,
  shouldEnableBassForChord,
} from './bassPadEngine';

export {
  AFE_DRUM_KITS,
  BASS_STYLE_PROFILES,
  beatsToStepMask,
  bits,
  DEFAULT_AUDITION_BY_GROOVE,
  ESP32_CLOCK_PPQN,
  ESP32_TICKS_PER_BAR,
  generateBassTrack,
  generatePedalsForTexture,
  getGrooveDrumKit,
  GROOVE_MODE_META,
  GROOVE_MODES,
  GROOVE_STYLE_META,
  GROOVE_STYLE_ORDER,
  maskToStepBeats,
  shouldEnableBassForChord,
};

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const LOCKED_SECONDARY_DOMINANT_PROB = 0.3;
export const LOCKED_MODAL_INTERCHANGE_PROB = 0.3;
export const LOCKED_RHYTHMIC_DISPLACEMENT = true;

export const KEY_OPTIONS: Array<{ pc: number; label: string; name: string }> = [
  { pc: 0, label: 'C 大调', name: 'C' },
  { pc: 1, label: 'Db 大调', name: 'Db' },
  { pc: 2, label: 'D 大调', name: 'D' },
  { pc: 3, label: 'Eb 大调', name: 'Eb' },
  { pc: 4, label: 'E 大调', name: 'E' },
  { pc: 5, label: 'F 大调', name: 'F' },
  { pc: 6, label: 'Gb 大调', name: 'Gb' },
  { pc: 7, label: 'G 大调', name: 'G' },
  { pc: 8, label: 'Ab 大调', name: 'Ab' },
  { pc: 9, label: 'A 大调', name: 'A' },
  { pc: 10, label: 'Bb 大调', name: 'Bb' },
  { pc: 11, label: 'B 大调', name: 'B' },
];

/**
 * ============================================================================
 * SINGLE-SOURCE CHORD QUALITY CONTRACT REGISTRY (Tonal.js / MMA / Impro-Visor)
 * Every chord blueprint and algorithmic mutator MUST reference a ChordQualityId
 * from this registry. Neither `qualitySuffix` nor `intervals` may be hand-typed
 * independently, eliminating any symbol-vs-interval contract divergence.
 * ============================================================================
 */
export interface ChordQualityContractSpec {
  id: ChordQualityId;
  cEnumName: string;
  suffix: string;
  intervals: readonly number[];
  description: string;
  /** Canonical CHTY name from copied AFE KB (`chord_types.json`), when exact-matched. */
  chtyName?: string;
}

export const CHORD_QUALITY_REGISTRY: Record<ChordQualityId, ChordQualityContractSpec> = {
  dom13_sh11: { id: 'dom13_sh11', cEnumName: 'QUAL_DOM13_SH11', suffix: '13(#11)', intervals: [0,4,10,14,18,21], description: '省五音的升十一属十三' },
  dom13sus4: { id: 'dom13sus4', cEnumName: 'QUAL_DOM13SUS4', suffix: '13sus4', intervals: afeChordTypeIntervals('13sus4'), chtyName: '13sus4', description: '挂四属十三' },
  dom7_sh9: { id: 'dom7_sh9', cEnumName: 'QUAL_DOM7_SH9', suffix: '7(#9)', intervals: afeChordTypeIntervals('7#9'), chtyName: '7#9', description: '升九属七' },
  h44_alt: { id: 'h44_alt', cEnumName: 'QUAL_H44_ALT', suffix: '7alt', intervals: afeChordTypeIntervals('7alt'), chtyName: '7alt', description: '降九升九降十三属七' },
  dom7_b13: { id: 'dom7_b13', cEnumName: 'QUAL_DOM7_B13', suffix: '7(b13)', intervals: afeChordTypeIntervals('7b13'), chtyName: '7b13', description: '降十三属七' },
  madd9: { id: 'madd9', cEnumName: 'QUAL_MADD9', suffix: 'madd9', intervals: afeChordTypeIntervals('madd9'), chtyName: 'madd9', description: '小三加九' },
  maj13: { id: 'maj13', cEnumName: 'QUAL_MAJ13', suffix: 'maj13', intervals: afeChordTypeIntervals('maj13'), chtyName: 'maj13', description: '大十三' },
  h44_sus2: { id: 'h44_sus2', cEnumName: 'QUAL_H44_SUS2', suffix: 'sus2', intervals: afeChordTypeIntervals('sus2'), chtyName: 'sus2', description: '三音挂二' },
  sus2: { id: 'sus2', cEnumName: 'QUAL_SUS2', suffix: 'sus2', intervals: [0, 2, 7, 14], description: '挂二和弦' },
  full_dom13: { id: 'full_dom13', cEnumName: 'QUAL_FULL_DOM13', suffix: '13', intervals: afeChordTypeIntervals('13'), chtyName: '13', description: '含五音的属十三和弦' },
  dom7_sh5_sh9: { id: 'dom7_sh5_sh9', cEnumName: 'QUAL_DOM7_SH5_SH9', suffix: '7alt', intervals: [0, 4, 8, 10, 15], description: '升五升九属七和弦' },
  maj7_sh11: { id: 'maj7_sh11', cEnumName: 'QUAL_MAJ7_SH11', suffix: 'maj7(#11)', intervals: afeChordTypeIntervals('maj7#11'), chtyName: 'maj7#11', description: '升十一大七和弦' },
  maj: {
    id: 'maj',
    cEnumName: 'QUAL_MAJ',
    suffix: '',
    intervals: afeChordTypeIntervals('maj'),
    chtyName: 'maj',
    description: '大三和弦 (1-3-5)',
  },
  min: {
    id: 'min',
    cEnumName: 'QUAL_MIN',
    suffix: 'm',
    intervals: afeChordTypeIntervals('min'),
    chtyName: 'min',
    description: '小三和弦 (1-b3-5)',
  },
  add9: {
    id: 'add9',
    cEnumName: 'QUAL_ADD9',
    suffix: 'add9',
    intervals: afeChordTypeIntervals('add9'),
    chtyName: 'add9',
    description: '加九大三和弦 (1-3-5-9)',
  },
  add9_paren: {
    id: 'add9_paren',
    cEnumName: 'QUAL_ADD9_PAREN',
    suffix: '(add9)',
    intervals: afeChordTypeIntervals('add9'),
    chtyName: 'add9',
    description: '斜线/括号加九和弦 (1-3-5-9)',
  },
  maj7: {
    id: 'maj7',
    cEnumName: 'QUAL_MAJ7',
    suffix: 'maj7',
    intervals: afeChordTypeIntervals('maj7'),
    chtyName: 'maj7',
    description: '大七和弦 (1-3-5-7，严格四音合同)',
  },
  maj9: {
    id: 'maj9',
    cEnumName: 'QUAL_MAJ9',
    suffix: 'maj9',
    intervals: afeChordTypeIntervals('maj9'),
    chtyName: 'maj9',
    description: '大九和弦 (1-3-5-7-9)',
  },
  maj9_sh11: {
    id: 'maj9_sh11',
    cEnumName: 'QUAL_MAJ9_SH11',
    suffix: 'maj9(#11)',
    intervals: afeChordTypeIntervals('maj9#11'),
    chtyName: 'maj9#11',
    description: 'Lydian 升十一大九和弦 (1-3-5-7-9-#11)',
  },
  m7: {
    id: 'm7',
    cEnumName: 'QUAL_MIN7',
    suffix: 'm7',
    intervals: afeChordTypeIntervals('m7'),
    chtyName: 'm7',
    description: '小七和弦 (1-b3-5-b7，严格四音合同)',
  },
  m9: {
    id: 'm9',
    cEnumName: 'QUAL_MIN9',
    suffix: 'm9',
    intervals: afeChordTypeIntervals('m9'),
    chtyName: 'm9',
    description: '小九和弦 (1-b3-5-b7-9)',
  },
  m11: {
    id: 'm11',
    cEnumName: 'QUAL_MIN11',
    suffix: 'm11',
    intervals: afeChordTypeIntervals('m11'),
    chtyName: 'm11',
    description: '小十一和弦 (1-b3-5-b7-9-11)',
  },
  m6: {
    id: 'm6',
    cEnumName: 'QUAL_MIN6',
    suffix: 'm6',
    intervals: [0, 3, 7, 9],
    description: '小六和弦 (1-b3-5-6，严格四音合同)',
  },
  m6_9: {
    id: 'm6_9',
    cEnumName: 'QUAL_MIN69',
    suffix: 'm6(9)',
    intervals: afeChordTypeIntervals('m6/9'),
    chtyName: 'm6/9',
    description: '小六九和弦 (1-b3-5-6-9)',
  },
  m_maj7: {
    id: 'm_maj7',
    cEnumName: 'QUAL_M_MAJ7',
    suffix: 'm(maj7)',
    intervals: [0, 3, 7, 11],
    description: '小大七和弦 (1-b3-5-7，CESH 线性能量半音下行)',
  },
  m7b5: {
    id: 'm7b5',
    cEnumName: 'QUAL_M7B5',
    suffix: 'm7(b5)',
    intervals: afeChordTypeIntervals('m7b5'),
    chtyName: 'm7b5',
    description: '半减七和弦 (1-b3-b5-b7，严格四音合同)',
  },
  dim7: {
    id: 'dim7',
    cEnumName: 'QUAL_DIM7',
    suffix: 'dim7',
    intervals: afeChordTypeIntervals('dim7'),
    chtyName: 'dim7',
    description: '减七和弦 (1-b3-b5-bb7)',
  },
  dom7: {
    id: 'dom7',
    cEnumName: 'QUAL_DOM7',
    suffix: '7',
    intervals: afeChordTypeIntervals('7'),
    chtyName: '7',
    description: '大小七属和弦 (1-3-5-b7，严格四音合同)',
  },
  dom9: {
    id: 'dom9',
    cEnumName: 'QUAL_DOM9',
    suffix: '9',
    intervals: afeChordTypeIntervals('9'),
    chtyName: '9',
    description: '属九和弦 (1-3-5-b7-9)',
  },
  dom13: {
    id: 'dom13',
    cEnumName: 'QUAL_DOM13',
    suffix: '13',
    intervals: [0, 4, 10, 14, 21],
    description: '爵士属十三和弦 (1-3-b7-9-13)',
  },
  dom7_13: {
    id: 'dom7_13',
    cEnumName: 'QUAL_DOM7_13',
    suffix: '7(13)',
    intervals: [0, 4, 7, 10, 21],
    description: '无九音属十三和弦 (1-3-5-b7-13)',
  },
  dom7sus4: {
    id: 'dom7sus4',
    cEnumName: 'QUAL_DOM7SUS4',
    suffix: '7sus4',
    intervals: afeChordTypeIntervals('7sus4'),
    chtyName: '7sus4',
    description: '属七挂四和弦 (1-4-5-b7)',
  },
  dom9sus4: {
    id: 'dom9sus4',
    cEnumName: 'QUAL_DOM9SUS4',
    suffix: '9sus4',
    intervals: afeChordTypeIntervals('9sus4'),
    chtyName: '9sus4',
    description: '属九挂四和弦 (1-4-5-b7-9)',
  },
  dom6_9: {
    id: 'dom6_9',
    cEnumName: 'QUAL_MAJ69',
    suffix: '6(9)',
    intervals: afeChordTypeIntervals('6/9'),
    chtyName: '6/9',
    description: '大六九和弦 (1-3-5-6-9)',
  },
  dom7b9: {
    id: 'dom7b9',
    cEnumName: 'QUAL_DOM7B9',
    suffix: '7(b9)',
    intervals: afeChordTypeIntervals('7b9'),
    chtyName: '7b9',
    description: '属七降九和弦 (1-3-5-b7-b9)',
  },
  dom9_sh11: {
    id: 'dom9_sh11',
    cEnumName: 'QUAL_DOM9_SH11',
    suffix: '9(#11)',
    intervals: [0, 4, 10, 14, 18],
    description: 'Lydian Dominant 属九升十一和弦 (1-3-b7-9-#11)',
  },
  dom9_b13: {
    id: 'dom9_b13',
    cEnumName: 'QUAL_DOM9_B13',
    suffix: '9(b13)',
    intervals: [0, 4, 10, 14, 20],
    description: '属九降十三和弦 (1-3-b7-9-b13)',
  },
  dom7_alt: {
    id: 'dom7_alt',
    cEnumName: 'QUAL_DOM7_ALT',
    suffix: '7(#9,b13)',
    intervals: [0, 4, 10, 15, 20],
    description: '变化属七和弦 (1-3-b7-#9-b13)',
  },
};

/** Resolve the copied AFE H44 4-way harmony contract ({declared,color,passing,avoid,chordScaleMask}) for any ChordEvent. */
export function resolveChordKbContract(
  chord: Pick<ChordEvent, 'symbol' | 'rootPc' | 'intervals' | 'chordScaleIntervals' | 'category' | 'functionLabel' | 'borrowedFrom' | 'qualityId' |
    'tonalDomainPc' | 'borrowedSource' | 'localTonalCenterPc' | 'appliedTargetMinor'>,
  keyRootPc: number,
  keyMinor: boolean
): AfeResolvedChordContract {
  const explicitAbs = chord.chordScaleIntervals
    ? afeRotateMask12(chord.chordScaleIntervals, chord.rootPc)
    : 0;
  // Remove only a slash bass. The slash in a canonical 6/9 belongs to the quality.
  const rawSuffix = chord.symbol.replace(/^[A-G][#b]?/, '').replace(/\/[A-G][#b]?$/, '').trim();
  const quality = chord.qualityId ? CHORD_QUALITY_REGISTRY[chord.qualityId]
    : Object.values(CHORD_QUALITY_REGISTRY).find(q => q.suffix === rawSuffix);
  return afeStandaloneContract({
    chordType: quality?.chtyName ?? (rawSuffix || 'maj'),
    intervals: chord.intervals,
    rootPc: chord.rootPc,
    keyPc: chord.tonalDomainPc ?? keyRootPc,
    keyMinor,
    isSecondaryIi: chord.borrowedSource === 'secondary_ii_v',
    hasTargetMode: chord.localTonalCenterPc !== undefined,
    targetIsMinor: chord.appliedTargetMinor,
    explicitScaleMask: explicitAbs,
    borrowedFrom:
      chord.borrowedFrom ??
      (chord.category === 'modal_interchange' ? chord.functionLabel || 'parallel minor' : null),
  });
}

export const TEMPLATE_ORDER: TemplateId[] = [
  // Core Curated 4/8-Bar Progressions (11)
  '1645',
  '4536251',
  'canon',
  'take_a_train',
  'blue_bossa',
  'rhythm_changes_a',
  'minor_blues_sad',
  'bossa_girl_ipanema',
  'neo_soul_chromatic',
  'andalusian_epic',
  'gospel_plagal_walk',
  ...SONG_FORM_IDS,
  ...H44_IDS,
];

interface RawTemplateMeta {
  title: string;
  subtitle: string;
  description: string;
  bars: 4 | 8 | 12;
  brickFormula: string;
  brickCategory: 'AFE H44 原谱' | '风格曲式' | '核心流行与嵌套' | '爵士标准乐句' | 'Neo-Soul / 电影 / 蓝调';
}

export interface TemplateMetaEntry extends RawTemplateMeta {
  styleTags: readonly [GrooveStyleBankId, ...GrooveStyleBankId[]];
}

const RAW_TEMPLATE_META: Record<TemplateId, RawTemplateMeta> = {
  ...Object.fromEntries(H44_IDS.map(id => [id, h44Meta(id)])) as Record<H44TemplateId, ReturnType<typeof h44Meta>>,
  ...Object.fromEntries(SONG_FORM_IDS.map(id => {
    const f = SONG_FORMS[id];
    const sections = f.slots.map(slot => slot[2]).join(' → ');
    return [id, { title: f.title, subtitle: sections, description: f.description, bars: f.bars,
      brickFormula: sections, brickCategory: '风格曲式' }];
  })) as Record<(typeof SONG_FORM_IDS)[number], { title: string; subtitle: string; description: string;
    bars: 4 | 8 | 12; brickFormula: string; brickCategory: '风格曲式' }>,
  '1645': {
    title: '1-6-4-5 抒情循环 (4小节)',
    subtitle: 'Iadd9 | vim9 | IVmaj9 | V6(9)',
    description:
      '4/4 拍最经典的 4 小节纯调内叙事循环（每小节 1 个和弦，共 16 拍），开阔留白，适合所有流行与抒情织体。',
    bars: 4,
    brickFormula: '4小节纯调内循环 · I-vi-IV-V',
    brickCategory: '核心流行与嵌套',
  },
  '4536251': {
    title: '4-5-3-6-2-5-1 王道进行 (8小节)',
    subtitle: 'IVmaj9 - V/IV - iiim7 - vim9 | iim9 - V9sus4 - Imaj9 - Imaj9/3',
    description:
      '完整 8 小节（32 拍）日系流行与久石让王道进行：前 4 小节 4-5-3-6 铺垫，后 4 小节 2-5-1 归位并用一转位衔回四级。',
    bars: 8,
    brickFormula: '前4小节(4-5-3-6) + 后4小节(2-5-1-1/3)',
    brickCategory: '核心流行与嵌套',
  },
  canon: {
    title: '卡农五度圈低音进行 (8小节)',
    subtitle: 'Iadd9 - V/7 - vim9 - iiim7/5 | IVmaj9 - I/3 - iim9 - V9sus4',
    description:
      '完整 8 小节（32 拍）帕赫贝尔级进顺阶低音进行（Canon-Drop），每一小节低音精准下行一步。',
    bars: 8,
    brickFormula: '前4小节(1-5/7-6-3/5) + 后4小节(4-1/3-2-5)',
    brickCategory: '核心流行与嵌套',
  },
  take_a_train: {
    title: 'Take the "A" Train 8小节',
    subtitle: 'Imaj9(2小节) - II9(#11)(2小节) | iim9 - V13 - Imaj9/VI7 - iim9/V13',
    description:
      '经典爵士标准曲 ATrain A 段完整 8 小节：前 4 小节主大九接 II7#11 悬浮，后 4 小节标准 ii-V 与 POT 回转。',
    bars: 8,
    brickFormula: '8小节标准曲 · ATrain (I - II7#11 - ii - V - POT)',
    brickCategory: '爵士标准乐句',
  },
  blue_bossa: {
    title: 'Blue Bossa 小调波萨 8小节',
    subtitle: 'im9(2小节) - ivm9(2小节) | iim7b5 - V7b9 - im(maj7)(2小节)',
    description:
      '经典小调波萨 Blue Bossa A 段完整 8 小节：前 4 小节 Cm9 与 Fm9 稳态律动，后 4 小节标准小调二五一闭合落主。',
    bars: 8,
    brickFormula: '8小节标准曲 · BlueBossa (i - iv - iiø - V7b9 - i)',
    brickCategory: '爵士标准乐句',
  },
  rhythm_changes_a: {
    title: 'Rhythm Changes A段 (8小节)',
    subtitle: 'I-VI7-ii-V | iii-VI7alt-ii-V | I-V/IV-IV-#iv°7 | I/5-VI7-ii-V',
    description:
      '完整 8 小节 Rhythm Changes A 段：每 2 拍紧凑爵士行进，含 IV -> #iv°7 -> I/5 标志性半音上行低音。',
    bars: 8,
    brickFormula: '8小节标准曲 · Rhythm Changes A',
    brickCategory: '爵士标准乐句',
  },
  minor_blues_sad: {
    title: '小调爵士标准 8 小节 (i-iiø-V-i / bIII)',
    subtitle: 'im9 - iim7b5 - V7b9 - im6(9) | ivm9 - bVII13 - bIIImaj9 - (iiø-V7alt)',
    description:
      '完整 8 小节小调爵士乐句：前 4 小节建立小调二五一，后 4 小节转入关系大调 bIII 并由 iiø-V7alt 归回小主。',
    bars: 8,
    brickFormula: '8小节标准曲 · 小调二五一 + 关系大调 bIII',
    brickCategory: '爵士标准乐句',
  },
  bossa_girl_ipanema: {
    title: 'Ipanema Bossa Nova (8小节)',
    subtitle: 'Imaj9 - I6(9) - II9 - II9(#11) | iim9 - bII9(#11) - Imaj9 - bII9(#11)',
    description:
      '经典 Girl From Ipanema A 段完整 8 小节：前 4 小节 I 接 II7#11，后 4 小节 ii - bII7 - I - bII7 三全音滑行。',
    bars: 8,
    brickFormula: '8小节标准曲 · Ipanema (I - II7 - ii - bII7)',
    brickCategory: '爵士标准乐句',
  },
  neo_soul_chromatic: {
    title: 'Neo-Soul 平行小十一 (8小节)',
    subtitle: 'iim11 - iiim11 - ivm11 - bVII9#11 | Imaj9 - VI7alt - bVImaj9#11 - V9sus4',
    description:
      '现代 Neo-Soul / R&B 8 小节精编句式：前 4 小节平行 m11 推升后门归主，后 4 小节借用 bVImaj9 与挂四蓄力。',
    bars: 8,
    brickFormula: '前4小节(平行 m11 + bVII9) + 后4小节(I - VI7alt - bVI - V9sus4)',
    brickCategory: 'Neo-Soul / 电影 / 蓝调',
  },
  andalusian_epic: {
    title: '安达卢西亚电影史诗 (8小节)',
    subtitle: 'vim9 - Vadd9 - IVmaj9#11 - III7b9 | iim9 - iv6(9) - Imaj9/3 - Imaj9',
    description:
      '完整 8 小节配乐级下行：前 4 小节经典 6-5-4-3(7) 弗拉门戈下行，后 4 小节小四级六九变格终止。',
    bars: 8,
    brickFormula: '前4小节(Andalusian 6-5-4-III7) + 后4小节(ii-iv6-I/3-I)',
    brickCategory: 'Neo-Soul / 电影 / 蓝调',
  },
  gospel_plagal_walk: {
    title: 'Gospel 圣咏半音低音 (8小节)',
    subtitle: 'I - V/7 - V9/b7 - IV/6 | iv6/b6 - I/5 - V9sus4 - Imaj9',
    description:
      '完整 8 小节 Gospel 低音步进：1 → 7 → b7 → 6 → b6 → 5 六个半音阶梯连续滑落至挂四阿门解决。',
    bars: 8,
    brickFormula: '前4小节(低音 C-B-Bb-A 下行) + 后4小节(Ab-G-V9sus4-I)',
    brickCategory: 'Neo-Soul / 电影 / 蓝调',
  },
};

export const TEMPLATE_META: Record<TemplateId, TemplateMetaEntry> = Object.fromEntries(
  TEMPLATE_ORDER.map((id) => [id, { ...RAW_TEMPLATE_META[id], styleTags: TEMPLATE_STYLE_TAGS[id] }])
) as Record<TemplateId, TemplateMetaEntry>;

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pcToName(pc: number, preferFlat = false): string {
  const norm = ((pc % 12) + 12) % 12;
  return preferFlat ? NOTE_NAMES_FLAT[norm] : NOTE_NAMES_SHARP[norm];
}

export function midiToNoteName(midi: number): string {
  const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const oct = Math.floor(midi / 12) - 1;
  return `${names[((midi % 12) + 12) % 12]}${oct}`;
}

function preferFlatsForKey(keyRootPc: number): boolean {
  // F(5), Bb(10), Eb(3), Ab(8)
  return keyRootPc === 1 || keyRootPc === 6 || keyRootPc === 5 || keyRootPc === 10 || keyRootPc === 3 || keyRootPc === 8;
}

interface ChordBlueprint {
  // This is the score's own borrowing, independent of any enclosing domain shift.
  writtenBorrowedFrom?: string;
  // A written obligation belongs to this transition. Replacement chords start without it.
  writtenResolution?: {
    nextRoot: number;
    nextQuality: ChordQualityId;
    mustResolve: boolean;
    targetRoot?: number;
  };
  fixedBassPc?: number;
  chordScaleIntervals?: number;
  sectionEnergy?: number;
  cycleIndex: number;
  cycleLabel: string;
  durationBeats: number;
  relRoot: number; // semitones above keyRootPc
  relBass: number; // semitones above keyRootPc
  qualityId: ChordQualityId; // Single-source dispatch key into CHORD_QUALITY_REGISTRY
  qualitySuffix: string; // Strictly derived from CHORD_QUALITY_REGISTRY[qualityId].suffix
  roman: string;
  functionLabel: string;
  category: ChordCategory;
  intervals: number[]; // Strictly derived from CHORD_QUALITY_REGISTRY[qualityId].intervals
  harmonyStep?: 1 | 2 | 3; // 1=抽池原谱, 2=段内着色(M1离调/M2借用/M3经过), 3=段落连接器
  step2Module?: HarmonyStep2Module;
  mutationReason?: string;
  borrowScope?: BorrowScope;
  modalShiftSemitones?: number; // 乐句或段落的调域偏移
  modalDomainLabel?: string; // e.g. 'C Aeolian → Eb 大调 (+3)'
  authoredTag?: AuthoredSlotTag; // Step 1 原谱底标（随 M2.2/M2.3 移调同步平移）
  tonalOp?: RuntimeTonalOpTag; // Step 2 (M1/M2.1/M3) 或 Step 3 连接器落笔时写入的操作标
}

/**
 * Single-Source Chord Blueprint Factory:
 * Resolves `qualitySuffix` and `intervals` exclusively from `CHORD_QUALITY_REGISTRY[qualityId]`.
 */
function createChordBlueprint(
  cycleIndex: number,
  cycleLabel: string,
  durationBeats: number,
  relRoot: number,
  relBass: number,
  qualityId: ChordQualityId,
  roman: string,
  functionLabel: string,
  category: ChordCategory = 'diatonic',
  mutationReason?: string,
  harmonyStep: 1 | 2 | 3 = 1
): ChordBlueprint {
  const spec = CHORD_QUALITY_REGISTRY[qualityId];
  return {
    cycleIndex,
    cycleLabel,
    durationBeats,
    relRoot,
    relBass,
    qualityId,
    qualitySuffix: spec.suffix,
    roman,
    functionLabel,
    category,
    intervals: [...spec.intervals],
    harmonyStep,
    mutationReason,
  };
}

function setBlueprintQuality(bp: ChordBlueprint, qualityId: ChordQualityId): void {
  const spec = CHORD_QUALITY_REGISTRY[qualityId];
  bp.qualityId = qualityId;
  bp.qualitySuffix = spec.suffix;
  bp.intervals = [...spec.intervals];
}

function formatChordSymbol(
  keyRootPc: number,
  relRoot: number,
  relBass: number,
  qualitySuffix: string
): string {
  const useFlat =
    preferFlatsForKey(keyRootPc) ||
    relRoot === 1 ||
    relRoot === 3 ||
    relRoot === 8 ||
    relRoot === 10;
  const rootName = pcToName(keyRootPc + relRoot, useFlat);
  const rootPc = ((keyRootPc + relRoot) % 12 + 12) % 12;
  const bassPc = ((keyRootPc + relBass) % 12 + 12) % 12;
  const base = `${rootName}${qualitySuffix}`;
  if (rootPc !== bassPc) {
    const bassName = pcToName(bassPc, useFlat);
    return `${base}/${bassName}`;
  }
  return base;
}

// --- Base Template Builders (Dispatched exclusively via CHORD_QUALITY_REGISTRY) ---

export function buildBaseBlueprints(template: TemplateId, keyRootPc = 0): ChordBlueprint[] {
  const rows = writtenBlueprints(template, keyRootPc);
  const title = templatePartRole(template) + ' · ' + TEMPLATE_META[template].title;
  let beat = 0;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const phrase = Math.floor(beat / 16) + 1;
    row.cycleLabel = TEMPLATE_META[template].bars > 4 ? title + ' · 第' + phrase + '句' : title;
    const tag = getAuthoredSlotTag(template, i);
    if (tag) row.authoredTag = tag;
    beat += row.durationBeats;
  }
  return rows;
}

function writtenBlueprints(template: TemplateId, keyRootPc = 0): ChordBlueprint[] {
  if (isH44Template(template)) {
    const slots = h44Score(template).slots;
    return slots.map((slot, i) => {
      const quality = h44Quality(slot);
      const bass = h44Bass(slot, CHORD_QUALITY_REGISTRY[quality].intervals, keyRootPc, template);
      const label = [slot.borrowedFrom, slot.forcedScale, slot.appliedTarget && '→ ' + slot.appliedTarget.roman]
        .filter(Boolean).join(' · ') || slot.roman;
      const next = slots[(i + 1) % slots.length];
      return {
        ...createChordBlueprint(0, template, slot.beats ?? 4, slot.rootOffset, bass, quality, slot.roman, label, h44Category(slot)),
        fixedBassPc: h44FixedBassPc(slot, template), chordScaleIntervals: h44ScaleIntervals(slot),
        writtenBorrowedFrom: slot.borrowedSource === 'modal_interchange' ? slot.borrowedFrom ?? undefined : undefined,
        writtenResolution: slot.mustResolve || slot.appliedTarget ? {
          nextRoot: next.rootOffset, nextQuality: h44Quality(next),
          mustResolve: !!slot.mustResolve, targetRoot: slot.appliedTarget?.rootOffset,
        } : undefined,
      };
    });
  }
  if (isSongForm(template)) {
    return SONG_FORMS[template].slots.map(([root, quality, roman, fn, beats, cycle, sectionEnergy, bass]) => {
      const category = fn === 'Modal Interchange' ? 'modal_interchange' : fn === 'Secondary Dominant'
        ? 'secondary_dominant' : fn === 'Passing' ? 'passing_chromatic' : 'diatonic';
      return { ...createChordBlueprint(cycle, '', beats, root, bass ?? root, quality, roman, fn, category), sectionEnergy };
    });
  }
  // ---- Core 4/8-Bar Curated Progressions (11) ----
  if (template === '1645') {
    const cycle = '1-6-4-5 抒情四小节循环 (16 拍)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'add9', 'Iadd9', '第1小节：主调宽广开端'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'm9', 'vim9', '第2小节：温柔关系小调'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9', 'IVmaj9', '第3小节：开阔下属色彩'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom6_9', 'V6(9)', '第4小节：柔和属六九回旋'),
    ];
  }

  if (template === '4536251') {
    const cycle = '王道进行 · 4536251 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9', 'IVmaj9', '前4小节：顺阶下属起点'),
      createChordBlueprint(0, cycle, 4, 7, 5, 'add9_paren', 'V(add9)/IV', '持续低音属推进'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'm7', 'iiim7', '中音平稳过渡'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'm9', 'vim9', '关系小调情绪点'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '后4小节：二五一下属准备'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom9sus4', 'V9sus4', '属悬留张力'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '主和弦明澈解决'),
      createChordBlueprint(0, cycle, 4, 0, 4, 'maj9', 'Imaj9/3', '一转位低音回流下属'),
    ];
  }

  if (template === 'canon') {
    const cycle = '卡农五度圈 · 15634125 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'add9', 'Iadd9', '前4小节：顺阶低音起点 C'),
      createChordBlueprint(0, cycle, 4, 7, 11, 'add9_paren', 'V(add9)/7', '低音半音下行 B'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'm9', 'vim9', '顺阶下行至 A'),
      createChordBlueprint(0, cycle, 4, 4, 7, 'm7', 'iiim7/5', '三音转位低音 G'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9', 'IVmaj9', '后4小节：顺阶下行至 F'),
      createChordBlueprint(0, cycle, 4, 0, 4, 'add9', 'Iadd9/3', '主和弦转位低音 E'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '顺阶下行至 D'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom9sus4', 'V9sus4', '属悬留返回主调'),
    ];
  }

  if (template === 'take_a_train') {
    const cycle = '爵士标准曲 · ATrain A段 (8小节)';
    return [
      createChordBlueprint(0, cycle, 8, 0, 0, 'maj9', 'Imaj9', '第1-2小节：两小节主大九'),
      createChordBlueprint(0, cycle, 8, 2, 2, 'dom9_sh11', 'II9(#11)', '第3-4小节：Lydian 重属 II9(#11)', 'secondary_dominant', 'ATrain 原谱第 3-4 小节 D7#11 两小节悬停'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '第5小节：重属软化为小二九'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', '第6小节：属十三推进'),
      createChordBlueprint(0, cycle, 2, 0, 0, 'maj9', 'Imaj9', '第7小节：主大九落点'),
      createChordBlueprint(0, cycle, 2, 9, 9, 'dom7b9', 'VI7(b9)', '第7小节：回转副属 A7(b9)', 'secondary_dominant', 'ATrain 第 7-8 小节 CM7 A7 | Dm7 G7'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm9', 'iim9', '第8小节：回转小二九 Dm9'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom13', 'V13', '第8小节：回转属十三 G13'),
    ];
  }

  if (template === 'blue_bossa') {
    const cycle = '爵士标准曲 · BlueBossa A段 (8小节)';
    return [
      createChordBlueprint(0, cycle, 8, 0, 0, 'm9', 'im9', '第1-2小节：小主九两小节', 'diatonic'),
      createChordBlueprint(0, cycle, 8, 5, 5, 'm9', 'ivm9', '第3-4小节：小四级下属 Fm9 两小节', 'diatonic'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm7b5', 'iim7(b5)', '第5小节：半减七 Dm7(b5)', 'diatonic'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom7b9', 'V7(b9)', '第6小节：和声小调属七降九 G7(b9)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 8, 0, 0, 'm_maj7', 'im(maj7)', '第7-8小节：BlueBossa 原谱 Cm(maj7) 解决', 'modal_interchange', '对齐 BlueBossa 第 7-8 小节 CmM7 | /'),
    ];
  }

  if (template === 'rhythm_changes_a') {
    const cycle = '爵士标准曲 · Rhythm Changes A段 (8小节)';
    return [
      createChordBlueprint(0, cycle, 2, 0, 0, 'maj9', 'Imaj9', 'Bar 1: 主调起点'),
      createChordBlueprint(0, cycle, 2, 9, 9, 'dom7b9', 'VI7(b9)', 'Bar 1: 副属 VI7b9', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm9', 'iim9', 'Bar 2: 二级小九'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom13', 'V13', 'Bar 2: 属十三'),
      createChordBlueprint(0, cycle, 2, 4, 4, 'm7', 'iiim7', 'Bar 3: 三级替代主音'),
      createChordBlueprint(0, cycle, 2, 9, 9, 'dom7_alt', 'VI7alt', 'Bar 3: 变化副属', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm9', 'iim9', 'Bar 4: 二级小九'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom9', 'V9', 'Bar 4: 属九回主'),
      createChordBlueprint(0, cycle, 2, 0, 0, 'maj9', 'Imaj9', 'Bar 5: 去往四级起点 I'),
      createChordBlueprint(0, cycle, 2, 0, 4, 'dom9', 'V9/IV', 'Bar 5: C9/E 低音级进上行推向 Fmaj9', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 5, 5, 'maj9', 'IVmaj9', 'Bar 6: 下属展开'),
      createChordBlueprint(0, cycle, 2, 6, 6, 'dim7', '#ivdim7', 'Bar 6: 升四级减七 #iv°7', 'passing_chromatic', '经典 IV -> #iv°7 -> I/5 半音低音上行'),
      createChordBlueprint(0, cycle, 2, 0, 7, 'maj9', 'Imaj9/5', 'Bar 7: 主二转位 Cmaj9/G'),
      createChordBlueprint(0, cycle, 2, 9, 9, 'dom7b9', 'VI7(b9)', 'Bar 7: 副属 A7(b9)', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm9', 'iim9', 'Bar 8: 二级回转'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom13', 'V13', 'Bar 8: 属十三回转'),
    ];
  }

  if (template === 'minor_blues_sad') {
    const cycle = '小调爵士标准 · 小调二五一 + 关系大调 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'm9', 'im9', '前4小节：小主九起点', 'diatonic'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm7b5', 'iim7(b5)', '小调顺阶半减七 Dm7(b5)', 'diatonic'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom7b9', 'V7(b9)', '小调和声属七降九 G7(b9)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'm6_9', 'im6(9)', 'Dorian 小主六九落点 Cm6(9)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'm9', 'ivm9', '后4小节：关系大调 ii/bIII (Fm9)', 'diatonic'),
      createChordBlueprint(0, cycle, 4, 10, 10, 'dom13', 'bVII13', '关系大调属十三 Bb13 -> Ebmaj9', 'diatonic'),
      createChordBlueprint(0, cycle, 4, 3, 3, 'maj9', 'bIIImaj9', '关系大调主大九 Ebmaj9', 'diatonic'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm7b5', 'iim7(b5)', '第8小节：小调回转半减七', 'diatonic'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom7_alt', 'V7alt', '第8小节：变化属七 G7alt 归主', 'modal_interchange'),
    ];
  }

  if (template === 'bossa_girl_ipanema') {
    const cycle = '爵士标准曲 · Ipanema Bossa Nova (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '第1小节：主大九'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'dom6_9', 'I6(9)', '第2小节：主六九延展'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'dom9', 'II9', '第3小节：重属属九悬停 D9', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'dom9_sh11', 'II9(#11)', '第4小节：Lydian 重属 D9(#11)', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '第5小节：重属软化为小二九 Dm9'),
      createChordBlueprint(0, cycle, 4, 1, 1, 'dom9_sh11', 'bII9(#11)', '第6小节：三全音替代 Db9(#11)', 'passing_chromatic', '对齐 GirlFromIpanema 第 5-8 小节 Gm7 | Gb7 | FM7 | Gb7'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '第7小节：Bossa 主调归位'),
      createChordBlueprint(0, cycle, 4, 1, 1, 'dom9_sh11', 'bII9(#11)', '第8小节：半音三全音替代回转', 'passing_chromatic'),
    ];
  }

  if (template === 'neo_soul_chromatic') {
    const cycle = 'Neo-Soul / Glasper 平行小十一 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 2, 2, 'm11', 'iim11', '前4小节：Dorian 小十一浑厚起点'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'm11', 'iiim11', 'Phrygian 小十一平行上移'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'm11', 'ivm11', '同主音小四级十一和弦', 'modal_interchange', 'Robert Glasper 风格平行 m11 半音推升'),
      createChordBlueprint(0, cycle, 4, 10, 10, 'dom9_sh11', 'bVII9#11', 'Backdoor Lydian 属九', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '后4小节：Neo-Soul 主大九落点'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'dom7_alt', 'VI7alt', '变化副属 A7(#9,b13) 撕裂感', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 8, 8, 'maj9_sh11', 'bVImaj9#11', '借用降六级 Lydian 大九', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom9sus4', 'V9sus4', 'Gospel 属九挂四悬浮收尾'),
    ];
  }

  if (template === 'andalusian_epic') {
    const cycle = '安达卢西亚 × 久石让电影下行 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 9, 9, 'm9', 'vim9', '前4小节安达卢西亚：Am9'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'add9', 'Vadd9', '顺阶低音下行至 G'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9_sh11', 'IVmaj9#11', '顺阶下行至利底亚 Fmaj9(#11)'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'dom7b9', 'III7(b9)', '弗里几亚属七 E7(b9)', 'secondary_dominant', 'vi - V - IV - III7(b9) 经典弗拉门戈/配乐下行'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '后4小节变格升华：转向二五准备'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'm6_9', 'iv6(9)', '久石让标志性小四级六九借用', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 0, 4, 'maj9', 'Imaj9/3', '一转位大九辽阔展开'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '主调大九终局沉淀'),
    ];
  }

  // 'gospel_plagal_walk' — 8-bar Gospel chromatic descending bassline
  const cycle = 'Gospel 圣咏半音低音步进 (8小节)';
  return [
    createChordBlueprint(0, cycle, 4, 0, 0, 'add9', 'Iadd9', '前4小节低音阶梯 1: C'),
    createChordBlueprint(0, cycle, 4, 7, 11, 'add9_paren', 'V(add9)/7', '低音阶梯 2: B'),
    createChordBlueprint(0, cycle, 4, 0, 10, 'dom9', 'V9/IV (7转)', '低音阶梯 3: Bb (C9/Bb)', 'secondary_dominant', 'Gospel 经典第三转位属九低音 Bb 推向 A'),
    createChordBlueprint(0, cycle, 4, 5, 9, 'maj9', 'IVmaj9/3', '低音阶梯 4: A (Fmaj9/A)'),
    createChordBlueprint(0, cycle, 4, 5, 8, 'm6_9', 'iv6(9)/b3', '后4小节低音阶梯 5: Ab (Fm6(9)/Ab)', 'modal_interchange', 'A -> Ab -> G 黄金半音低音滑落'),
    createChordBlueprint(0, cycle, 4, 0, 7, 'maj9', 'Imaj9/5', '低音阶梯 6: G (主二转位终止四六)'),
    createChordBlueprint(0, cycle, 4, 7, 7, 'dom9sus4', 'V9sus4', '圣咏属九挂四蓄力'),
    createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '圣咏阿门主大九解决'),
  ];
}

// --- Unified 3-Pillar Layer 2 Engine (Tonicization + Modal Borrowing + Connectors) ---
// Single deterministic post-template transformer for all vetted progressions & all 5 styles.
// Mirrors C17 apply_unified_layer2_harmony() bit-for-bit:
//   - Protects authored non-diatonic chords & authored secondary-dominant targets
//   - Carries explicit recipes. H44 resolves missing scales after the final landing is known.
//   - Guarantees budget-backed audible changes when enabled & verifies zero dangling obligations

const SCALE_DORIAN        = afeScaleMaskByName('Dorian');
const SCALE_LYDIAN        = afeScaleMaskByName('Lydian');
const SCALE_MIXOLYDIAN    = afeScaleMaskByName('Mixolydian');
const SCALE_LOCRIAN_NAT2  = afeScaleMaskByName('Locrian Natural 2');
const SCALE_PHRYGIAN_DOM  = afeScaleMaskByName('Phrygian Dominant');
const SCALE_MIXOLYDIAN_B6 = afeScaleMaskByName('Mixolydian b6');
const SCALE_LYDIAN_DOM    = afeScaleMaskByName('Lydian Dominant');
const SCALE_ALTERED       = afeScaleMaskByName('Altered');
const SCALE_WH_DIM        = afeScaleMaskByName('Whole-Half Diminished');
const SCALE_HW_DIM        = afeScaleMaskByName('Half-Whole Diminished');
const SCALE_MELODIC_MIN   = afeScaleMaskByName('Melodic Minor');

const STYLE_TO_INDEX: Record<GrooveStyleBankId, number> = {
  boombap: 0,
  jazz: 1,
  rnb: 2,
  pop: 3,
  pianosong: 4,
};

export function resolveEffectiveL2Mask(config: GeneratorConfig): number {
  const assembled = isAssembledSongMode(config.songAssembly);
  const originalH44 = !assembled && isH44Template(config.template);
  const effectiveLayer: HarmonyLayerMode =
    config.harmonyLayer ?? (originalH44 ? 'core' : 'borrowed_connector');
  if (effectiveLayer === 'core') return 0;
  if (config.harmonyL2Mask !== undefined) return config.harmonyL2Mask & HARMONY_L2_ALL;
  const sec = Math.max(0, Math.min(1, config.secondaryDominantProb));
  const mod = Math.max(0, Math.min(1, config.modalInterchangeProb));
  return (
    (sec > 0 ? HARMONY_L2_TONICIZE : 0) |
    (mod > 0 ? HARMONY_L2_BORROW : 0) |
    (sec > 0 || mod > 0 ? HARMONY_L2_CONNECTOR : 0)
  );
}

interface L2ChordDraft {
  dur: number;
  relRoot: number;
  relBass: number;
  qualityId: ChordQualityId;
  roman: string;
  fnLabel: string;
  category: ChordCategory;
  scaleMask: number;
  energyLift: number;
  reason: string;
  harmonyStep?: 1 | 2 | 3;
  step2Module?: HarmonyStep2Module;
  keepOriginal?: boolean;
  tonalOp?: RuntimeTonalOpTag;
}

interface L2SlotPlan {
  count: 0 | 1 | 2;
  c0?: L2ChordDraft;
  c1?: L2ChordDraft;
  resolveTarget: number; // -1 = none, 0..11 = required next relRoot
}

interface L2Candidate {
  idx: number;
  score: number;
  kind: number;
}

function isMinorQualityIntervals(intervals: readonly number[]): boolean {
  let hasMin3 = false;
  let hasMaj3 = false;
  for (let i = 0; i < intervals.length; i++) {
    const iv = intervals[i] % 12;
    if (iv === 3) hasMin3 = true;
    if (iv === 4) hasMaj3 = true;
  }
  return hasMin3 && !hasMaj3;
}

function hasIntervalMod12(intervals: readonly number[], targetIv: number): boolean {
  const norm = ((targetIv % 12) + 12) % 12;
  for (let i = 0; i < intervals.length; i++) {
    if (((intervals[i] % 12) + 12) % 12 === norm) return true;
  }
  return false;
}

/**
 * 1st-inversion leading-tone bass gate (V/X 1转):
 * Ensures the 3rd in the bass moves smoothly by <= 2 semitones from prevBass (or preserves
 * an authored 3rd bass like Cmaj9/E -> C7/E), blocking harsh aug-2nd leaps such as F -> G#.
 */
function allows1stInvBass(
  want1stInv: boolean,
  domRoot: number,
  targetIsRootPos: boolean,
  prevBass: number | null,
  curBass = -1
): boolean {
  if (!want1stInv || !targetIsRootPos) return false;
  const invBass = (domRoot + 4) % 12;
  if (curBass === invBass) return true;
  if (prevBass === null) return true;
  const d = (invBass - prevBass + 12) % 12;
  return Math.min(d, 12 - d) <= 2;
}

function styleDomChoice(
  style: number,
  targetMinor: boolean,
  useSubV: boolean,
  isMinorKey = false
): { qualityId: ChordQualityId; scaleMask: number; use1stInv: boolean } {
  if (useSubV) {
    return style === 1
      ? { qualityId: 'h44_alt', scaleMask: SCALE_ALTERED, use1stInv: false }
      : { qualityId: 'dom9_sh11', scaleMask: SCALE_LYDIAN_DOM, use1stInv: false };
  }
  switch (style) {
    case 0: // Lo-Fi: airy suspended dominants, never harsh
      return {
        qualityId: targetMinor ? 'dom7sus4' : 'dom9sus4',
        scaleMask: SCALE_MIXOLYDIAN,
        use1stInv: false,
      };
    case 1: // Jazz: altered minor targets, full 13th major targets
      return targetMinor
        ? { qualityId: 'h44_alt', scaleMask: SCALE_ALTERED, use1stInv: false }
        : { qualityId: 'full_dom13', scaleMask: SCALE_MIXOLYDIAN, use1stInv: false };
    case 2: // R&B: soulful #9 minor targets, warm 13th major targets
      return targetMinor
        ? { qualityId: 'dom7_sh9', scaleMask: SCALE_HW_DIM, use1stInv: false }
        : { qualityId: 'full_dom13', scaleMask: SCALE_MIXOLYDIAN, use1stInv: false };
    case 3: // Pop: pure clean dom7 / dom9 (NO harsh b13 / b9 on clean major Pop!)
      return targetMinor
        ? { qualityId: 'dom7', scaleMask: SCALE_MIXOLYDIAN_B6, use1stInv: false }
        : { qualityId: 'dom9', scaleMask: SCALE_MIXOLYDIAN, use1stInv: false };
    default: // Piano Song: clean dom7 in major keys, expressive b9 only in minor keys; 1st-inv gated by bass step <= 2
      return targetMinor
        ? isMinorKey
          ? { qualityId: 'dom7b9', scaleMask: SCALE_PHRYGIAN_DOM, use1stInv: true }
          : { qualityId: 'dom7', scaleMask: SCALE_MIXOLYDIAN_B6, use1stInv: true }
        : { qualityId: 'dom9', scaleMask: SCALE_MIXOLYDIAN, use1stInv: true };
  }
}

function sortCandidatesDesc(cands: L2Candidate[]): void {
  for (let i = 1; i < cands.length; i++) {
    const cur = cands[i];
    let j = i - 1;
    while (
      j >= 0 &&
      (cands[j].score < cur.score || (cands[j].score === cur.score && cands[j].idx > cur.idx))
    ) {
      cands[j + 1] = cands[j];
      j--;
    }
    cands[j + 1] = cur;
  }
}

function targetRomanLabel(relRoot: number, minor: boolean): string {
  const maj = ['I', 'bII', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'];
  const min = ['i', 'bii', 'ii', 'biii', 'iii', 'iv', '#iv', 'v', 'bvi', 'vi', 'bvii', 'vii'];
  const r = ((relRoot % 12) + 12) % 12;
  return minor ? min[r] : maj[r];
}

interface L2SeamOverride {
  seamOnly?: boolean;
  seam?: SongPalette['sections'][number]['seam'];
  isMinorOverride?: boolean;
  nextSectionTarget?: { relRoot: number; relBass: number; isMinor: boolean; isDom7?: boolean } | null;
  introGentleOnly?: boolean;
  isDomainTransition?: boolean;
  nextIsOutro?: boolean;
}

const DIATONIC_MAJ_MASK = 0xab5; // {0,2,4,5,7,9,11}
const DIATONIC_MIN_MASK = 0x5ad; // {0,2,3,5,7,8,10}

/**
 * 3-Axis Orthogonal Progression Classifier (62-template corpus):
 * - 'diatonic' (26): 100% diatonic major/natural-minor (plus standard minor harmonic V->i)
 * - 'tonicize_only' (11): adds Axis-1 local tonicization / Axis-3 passing ONLY (0 parallel borrow) -> eligible for phrase/section borrowing
 * - 'parallel_borrow' (25): contains authored parallel modal interchange -> blocks M2 (zero 2nd-order borrow!)
 */
export type TemplateHarmonyAxisTier = 'diatonic' | 'tonicize_only' | 'parallel_borrow';

export function classifyBlueprintsHarmonyTier(
  bps: readonly ChordBlueprint[],
  isMinor: boolean,
  keyRootPc = 0
): TemplateHarmonyAxisTier {
  const keyMask = isMinor ? DIATONIC_MIN_MASK : DIATONIC_MAJ_MASK;
  let hasTonOrPass = false;
  for (let i = 0; i < bps.length; i++) {
    const ch = bps[i];
    const ivs = ch.intervals;
    const bass =
      ch.fixedBassPc !== undefined
        ? (((ch.fixedBassPc - keyRootPc) % 12) + 12) % 12
        : ch.relBass;
    let allIn = ((keyMask >> (ch.relRoot % 12)) & 1) !== 0 && ((keyMask >> (bass % 12)) & 1) !== 0;
    if (allIn) {
      for (let k = 0; k < ivs.length; k++) {
        if (((keyMask >> ((ch.relRoot + ivs[k]) % 12)) & 1) === 0) {
          allIn = false;
          break;
        }
      }
    }
    if (allIn && ch.category === 'diatonic') continue;
    const hasM3 = hasIntervalMod12(ivs, 4);
    const hasB7 = hasIntervalMod12(ivs, 10);
    // Standard harmonic minor V->i OR diatonic Jazz altered V7 (V7b9 / V7alt on degree 5)
    if (ch.relRoot === 7 && hasM3 && hasB7 && ch.category !== 'secondary_dominant') {
      if (isMinor || ch.category === 'diatonic') continue;
    }
    // Axis 1: Secondary dominant / tritone-sub dominant (subV7 on bII)
    if (ch.category === 'secondary_dominant' || (ch.relRoot === 1 && hasM3 && hasB7)) {
      hasTonOrPass = true;
      continue;
    }
    // Pure diatonic bVII in minor (even if tagged modal_interchange in H44 metadata)
    if (isMinor && ch.relRoot === 10 && allIn) continue;
    // Axis 3: Linear passing (#dim7, minor ii/X, or diatonic slash passing) — excludes chromatic bVII/bVI maj9
    if (ch.category === 'passing_chromatic') {
      const isDim = isDimIntervals(ivs);
      const isMinorIi = hasIntervalMod12(ivs, 3) && !hasM3;
      const isSlashDiatonic =
        ((keyMask >> (ch.relRoot % 12)) & 1) !== 0 &&
        ivs.every(iv => ((keyMask >> ((ch.relRoot + iv) % 12)) & 1) !== 0);
      if (isDim || isMinorIi || isSlashDiatonic) {
        hasTonOrPass = true;
        continue;
      }
    }
    return 'parallel_borrow';
  }
  return hasTonOrPass ? 'tonicize_only' : 'diatonic';
}

export function hasAuthoredParallelBorrow(
  bps: readonly ChordBlueprint[],
  isMinor: boolean,
  keyRootPc = 0
): boolean {
  return classifyBlueprintsHarmonyTier(bps, isMinor, keyRootPc) === 'parallel_borrow';
}

const TEMPLATE_AXIS_TIER_CACHE = new Map<TemplateId, TemplateHarmonyAxisTier>();

export function classifyTemplateHarmonyTier(id: TemplateId): TemplateHarmonyAxisTier {
  let cached = TEMPLATE_AXIS_TIER_CACHE.get(id);
  if (!cached) {
    cached = classifyBlueprintsHarmonyTier(buildBaseBlueprints(id, 0), isMinorTemplate(id), 0);
    TEMPLATE_AXIS_TIER_CACHE.set(id, cached);
  }
  return cached;
}

const TEMPLATE_ARRANGEMENT_PROFILE_CACHE = new Map<TemplateId, TemplateArrangementProfile>();

export function getTemplateArrangementProfile(id: TemplateId): TemplateArrangementProfile {
  let cached = TEMPLATE_ARRANGEMENT_PROFILE_CACHE.get(id);
  if (!cached) {
    const bps = buildBaseBlueprints(id, 0);
    const tier = classifyTemplateHarmonyTier(id);
    const axisTierCode: 0 | 1 | 2 = tier === 'diatonic' ? 0 : tier === 'tonicize_only' ? 1 : 2;
    cached = {
      startRoot: bps[0]?.relRoot ?? 0,
      endRoot: bps[bps.length - 1]?.relRoot ?? 0,
      rootFingerprint: computeRootFingerprint(bps),
      axisTierCode,
      cadenceClosed: templateCadenceEnd(id) === 'CLOSED',
      bars: TEMPLATE_META[id].bars,
    };
    TEMPLATE_ARRANGEMENT_PROFILE_CACHE.set(id, cached);
  }
  return cached;
}

setArrangementProfileProvider(getTemplateArrangementProfile);

function domainDegree(ch: ChordBlueprint) {
  return (ch.relRoot + 12 - (ch.modalShiftSemitones ?? 0)) % 12;
}

function isBlueprintDiatonicToMode(bp: ChordBlueprint, isMinor: boolean): boolean {
  const scaleMask = isMinor ? DIATONIC_MIN_MASK : DIATONIC_MAJ_MASK;
  const degree = domainDegree(bp);
  let allInScale = (scaleMask & (1 << degree)) !== 0;
  if (allInScale) {
    for (let k = 0; k < bp.intervals.length; k++) {
      const pc = (degree + bp.intervals[k]) % 12;
      if ((scaleMask & (1 << pc)) === 0) {
        allInScale = false;
        break;
      }
    }
  }
  if (!allInScale && isMinor && degree === 7) {
    // Pure functional minor dominant (V7 / Vsus4) is part of the clean minor canvas
    if (
      bp.qualityId === 'dom7' ||
      bp.qualityId === 'dom7sus4' ||
      bp.qualityId === 'dom9sus4' ||
      bp.qualityId === 'dom13sus4'
    ) {
      return true;
    }
  }
  return allInScale;
}

function hasDominant7Intervals(intervals: readonly number[]): boolean {
  let hasM3 = false;
  let hasB7 = false;
  for (let i = 0; i < intervals.length; i++) {
    const iv = intervals[i] % 12;
    if (iv === 4) hasM3 = true;
    if (iv === 10) hasB7 = true;
  }
  return hasM3 && hasB7;
}

function hasDom7SusIntervals(intervals: readonly number[]): boolean {
  let hasP4 = false;
  let hasB7 = false;
  let hasM3 = false;
  for (let i = 0; i < intervals.length; i++) {
    const iv = intervals[i] % 12;
    if (iv === 4) hasM3 = true;
    if (iv === 5) hasP4 = true;
    if (iv === 10) hasB7 = true;
  }
  return !hasM3 && hasP4 && hasB7;
}

function isDimIntervals(intervals: readonly number[]): boolean {
  let hasMin3 = false;
  let hasDim5 = false;
  for (let i = 0; i < intervals.length; i++) {
    const iv = intervals[i] % 12;
    if (iv === 3) hasMin3 = true;
    if (iv === 6) hasDim5 = true;
  }
  return hasMin3 && hasDim5;
}

function isDim7Intervals(intervals: readonly number[]): boolean {
  let hasMin3 = false;
  let hasDim5 = false;
  let hasDim7 = false;
  for (let i = 0; i < intervals.length; i++) {
    const iv = intervals[i] % 12;
    if (iv === 3) hasMin3 = true;
    if (iv === 6) hasDim5 = true;
    if (iv === 9) hasDim7 = true;
  }
  return hasMin3 && hasDim5 && hasDim7;
}

/**
 * 4-Zone Micro Clean-Zone Scanner & 3-Tier Macro Purity Classifier.
 * Mirrors C17 analyze_clean_zones() bit-for-bit (O(n) linear scan, zero recursion):
 *   - ZONE_FROZEN (3): authored color chord, its resolution anchor, IV->iv / ii->V setup partner,
 *                      and continuous stepwise/pedal slash-bass lines
 *   - ZONE_BUFFER (2): 1-slot breathing buffer right after a color island
 *   - ZONE_ANCHOR (1): Bar-1 Beat-1 identity anchor (no borrow / no whole-bar replacement)
 *   - ZONE_CLEAN  (0): true Clean Zone open to full Layer 2 expression
 */
export function analyzeCleanZones(
  base: readonly ChordBlueprint[],
  isMinor: boolean,
  seamTargetRoot = -1
): CleanZoneAnalysis {
  const n = base.length;
  const zones: CleanZoneCode[] = new Array<CleanZoneCode>(n).fill(CLEAN_ZONE_CLEAN);
  const isColor: boolean[] = new Array<boolean>(n).fill(false);

  let authoredColorSlots = 0;
  let authoredTonicize = 0;
  let authoredBorrow = 0;
  let authoredChromatic = 0;

  // Pass 1: Identify authored non-diatonic color chords
  for (let i = 0; i < n; i++) {
    const bp = base[i];
    if (!isBlueprintDiatonicToMode(bp, isMinor)) {
      isColor[i] = true;
      zones[i] = CLEAN_ZONE_FROZEN;
      authoredColorSlots++;
      if (bp.category === 'secondary_dominant') authoredTonicize++;
      else if (bp.category === 'passing_chromatic') authoredChromatic++;
      else authoredBorrow++;
    }
  }

  // Pass 2: Freeze resolution anchors (i+1) & setup partners (i-1, e.g. IV->iv, ii/X->V/X)
  for (let i = 0; i < n; i++) {
    if (!isColor[i]) continue;
    const cur = base[i];
    if (i + 1 < n) {
      if (
        cur.category === 'secondary_dominant' ||
        cur.category === 'passing_chromatic' ||
        domainDegree(cur) === 10 ||
        domainDegree(cur) === 1 ||
        (!isMinor && (domainDegree(cur) === 5 || domainDegree(cur) === 2))
      ) {
        zones[i + 1] = CLEAN_ZONE_FROZEN;
      }
    }
    if (i > 0) {
      const prev = base[i - 1];
      const curMin = isMinorQualityIntervals(cur.intervals);
      const prevMin = isMinorQualityIntervals(prev.intervals);
      // IV -> iv sigh pair
      if (!isMinor && domainDegree(cur) === 5 && curMin && domainDegree(prev) === 5 && !prevMin) {
        zones[i - 1] = CLEAN_ZONE_FROZEN;
      }
      // ii/X -> V/X pair
      if (cur.category === 'secondary_dominant' && prev.relRoot === (cur.relRoot + 7) % 12 && prevMin) {
        zones[i - 1] = CLEAN_ZONE_FROZEN;
      }
    }
  }

  // Pass 3: Freeze continuous stepwise or pedal slash-bass lines (relBass !== relRoot)
  for (let i = 0; i < n; i++) {
    if (base[i].relBass === base[i].relRoot) continue;
    const dPrev = i > 0 ? (base[i].relBass - base[i - 1].relBass + 12) % 12 : 99;
    const dNext = i + 1 < n ? (base[i + 1].relBass - base[i].relBass + 12) % 12 : 99;
    const stepPrev = dPrev === 1 || dPrev === 2 || dPrev === 10 || dPrev === 11;
    const stepNext = dNext === 1 || dNext === 2 || dNext === 10 || dNext === 11;
    const pedal = (i > 0 && dPrev === 0) || (i + 1 < n && dNext === 0);
    if (stepPrev || stepNext || pedal) {
      zones[i] = CLEAN_ZONE_FROZEN;
    }
  }

  // Pass 4: 1-slot breathing buffer right after a color island
  for (let i = 1; i < n; i++) {
    if (zones[i] !== CLEAN_ZONE_CLEAN) continue;
    if (isColor[i - 1] || (i > 1 && isColor[i - 2] && zones[i - 1] === CLEAN_ZONE_FROZEN)) {
      zones[i] = CLEAN_ZONE_BUFFER;
    }
  }

  // Pass 5: Bar-1 Beat-1 structural identity anchor
  if (n > 3 && zones[0] === CLEAN_ZONE_CLEAN) {
    zones[0] = CLEAN_ZONE_ANCHOR;
  }

  // Pass 6: Detect native turnaround at final slot so Connector defers instead of double-splitting
  let hasNativeTurnaround = false;
  if (n > 0) {
    const last = base[n - 1];
    const startRoot = seamTargetRoot >= 0 ? seamTargetRoot : base[0].relRoot;
    const domToStart =
      (last.relRoot === (startRoot + 7) % 12 || last.relRoot === (startRoot + 1) % 12) &&
      hasDominant7Intervals(last.intervals);
    hasNativeTurnaround =
      (last.category === 'secondary_dominant' &&
        ((last.relRoot + 5) % 12 === startRoot || (last.relRoot + 11) % 12 === startRoot)) ||
      (last.relRoot === (startRoot + 1) % 12 && domToStart) ||
      (last.relRoot === (startRoot + 7) % 12 && last.durationBeats <= 2.5);
  }

  let cleanSlots = 0;
  let frozenSlots = 0;
  for (let i = 0; i < n; i++) {
    if (zones[i] === CLEAN_ZONE_CLEAN) cleanSlots++;
    else if (zones[i] === CLEAN_ZONE_FROZEN) frozenSlots++;
  }

  const tier: HarmonyPurityTier =
    authoredColorSlots === 0
      ? 'pure_clean'
      : authoredColorSlots <= 2 && cleanSlots >= 2 && frozenSlots <= n - 2
        ? 'semi_clean'
        : 'rich_colored';

  return {
    tier,
    zones,
    authoredColorSlots,
    authoredTonicize,
    authoredBorrow,
    authoredChromatic,
    cleanSlots,
    hasNativeTurnaround,
  };
}

const TEMPLATE_PURITY_CACHE = new Map<TemplateId, CleanZoneAnalysis>();

export function analyzeTemplateCleanZones(id: TemplateId): CleanZoneAnalysis {
  let cached = TEMPLATE_PURITY_CACHE.get(id);
  if (!cached) {
    cached = analyzeCleanZones(buildBaseBlueprints(id, 0), isMinorTemplate(id));
    TEMPLATE_PURITY_CACHE.set(id, cached);
  }
  return cached;
}

export function getTemplatePurityTier(id: TemplateId): HarmonyPurityTier {
  return analyzeTemplateCleanZones(id).tier;
}

function applyUnifiedLayer2Harmony(
  base: ChordBlueprint[],
  config: GeneratorConfig,
  rng: () => number,
  l2Mask: number,
  seamOverride?: L2SeamOverride
): ChordBlueprint[] {
  const n = base.length;
  if (n === 0 || l2Mask === 0) return base;

  const style = STYLE_TO_INDEX[GROOVE_MODE_META[config.groove].bankGroove];
  const isMinor = seamOverride?.isMinorOverride ?? isMinorTemplate(config.template);
  const seamTarget = seamOverride?.nextSectionTarget ?? null;
  const cz = analyzeCleanZones(base, isMinor, seamTarget ? seamTarget.relRoot : -1);
  const shifted = base.some(ch => ch.modalShiftSemitones);
  // A retained home tonic can lend its last two beats to the new domain.
  const entryPickup = shifted && !base[0].modalShiftSemitones && !!base[1]?.modalShiftSemitones &&
    cz.zones[0] === CLEAN_ZONE_ANCHOR && base[0].durationBeats === 4;
  if (seamOverride && !entryPickup) cz.zones[0] = CLEAN_ZONE_FROZEN;
  const beatEnds: number[] = new Array(n);
  let totalBeats = 0;
  for (let i = 0; i < n; i++) {
    totalBeats += base[i].durationBeats;
    beatEnds[i] = totalBeats;
  }
  const totalBars = Math.max(1, Math.round(totalBeats / 4));

  // Protect targets of already-authored secondary dominants (AFE obligation invariant)
  const protectTarget: boolean[] = new Array(n).fill(false);
  for (let i = 1; i < n; i++) {
    const prev = base[i - 1];
    if (isMinor && domainDegree(prev) === 7 && domainDegree(base[i]) === 0 &&
        hasDominant7Intervals(prev.intervals)) protectTarget[i] = true;
    if (prev.category === 'secondary_dominant') {
      const r5 = (prev.relRoot + 5) % 12;
      const rSub = (prev.relRoot + 11) % 12;
      if (base[i].relRoot === r5 || base[i].relRoot === rSub) {
        protectTarget[i] = true;
      }
    }
  }

  const plans: L2SlotPlan[] = Array.from({ length: n }, () => ({ count: 0, resolveTarget: -1 }));

  const effectiveRoot = (idx: number): number => {
    const p = plans[idx];
    if (p.count > 0 && p.c0 && !p.c0.keepOriginal) return p.c0.relRoot;
    return base[idx].relRoot;
  };
  const effectiveMinor = (idx: number): boolean => {
    const p = plans[idx];
    if (p.count > 0 && p.c0 && !p.c0.keepOriginal) {
      return isMinorQualityIntervals(CHORD_QUALITY_REGISTRY[p.c0.qualityId].intervals);
    }
    return isMinorQualityIntervals(base[idx].intervals);
  };
  const effectiveIntervals = (idx: number): readonly number[] => {
    const p = plans[idx];
    if (p.count > 0 && p.c0 && !p.c0.keepOriginal) {
      return CHORD_QUALITY_REGISTRY[p.c0.qualityId].intervals;
    }
    return base[idx].intervals;
  };
  const effectiveBass = (idx: number): number => {
    const p = plans[idx];
    if (p.count > 0 && p.c0 && !p.c0.keepOriginal) return p.c0.relBass;
    return base[idx].relBass;
  };
  const effectiveIsDim = (idx: number): boolean => isDimIntervals(effectiveIntervals(idx));
  const effectiveIsRootPos = (idx: number): boolean => effectiveBass(idx) === effectiveRoot(idx);
  const isPhraseStart = (idx: number): boolean => idx > 0 && beatEnds[idx - 1] % 16 === 0;
  const isCadenceLanding = (idx: number): boolean => {
    if (idx <= 0) return false;
    const prev = base[idx - 1];
    const cur = base[idx];
    if ((cur.relRoot - prev.relRoot + 12) % 12 !== 5) return false;
    return (
      hasDominant7Intervals(prev.intervals) ||
      (domainDegree(prev) === 7 && domainDegree(cur) === 0) ||
      (isMinor && domainDegree(prev) === 10 && domainDegree(cur) === 3)
    );
  };

  // =========================================================================
  // V3: M2 borrowing → M1 tonicization → M3 passing and seams
  // (段内三大独立模块 — 整拍呼吸 · 真实低音感知 · 洁净张力 · CleanZone 克制)
  // =========================================================================
  const maxStep2Total =
    cz.tier === 'rich_colored'
      ? 0
      : cz.tier === 'semi_clean'
        ? 1
        : style === 0
          ? (totalBars >= 12 ? 2 : 1) // Lo-Fi: restrained chill loop
          : style === 1
            ? (totalBars >= 12 ? 4 : totalBars >= 8 ? 3 : 1) // Jazz: richest harmonic motion
            : style === 3
              ? (totalBars >= 8 ? 2 : 1) // Pop: clean mainstream restraint
              : (totalBars >= 12 ? 3 : totalBars >= 8 ? 2 : 1); // R&B & PianoSong

  // STEP 2A · AXIS 2 (LOCAL SCOPE) · MODULE M2: MODAL BORROWING
  // Mutually exclusive with both authored parallel borrows and phrase/section borrowing (zero 2nd-order borrow!).
  let step2Used = 0;
  const hasParallelBorrow = shifted || hasAuthoredParallelBorrow(base, isMinor, config.keyRootPc);
  // Only independent, sustained colors can donate their second half.
  const canSplitBorrow = new Array<boolean>(n).fill(false);
  const rawBorrowBudget =
    (l2Mask & HARMONY_L2_BORROW) === 0 || hasParallelBorrow
      ? 0
      : cz.tier === 'pure_clean'
        ? (style !== 0 && totalBars >= 12 ? 2 : 1)
        : cz.tier === 'semi_clean' && cz.authoredBorrow === 0
          ? 1
          : 0;
  const borrowBudget = Math.min(rawBorrowBudget, maxStep2Total);
  if (borrowBudget > 0) {
    const cands: L2Candidate[] = [];
    for (let i = 0; i < n; i++) {
      const cur = base[i];
      if (cz.zones[i] !== CLEAN_ZONE_CLEAN || cur.category !== 'diatonic' || protectTarget[i]) continue;
      // Reserve section final bar & buildup bridge bar for Step 3 Section Connectors (never waste Borrow budget!)
      if (seamOverride && i === n - 1 && n > 3) continue;
      if (seamOverride?.seam === 'buildup' && beatEnds[i] >= totalBeats - 4) continue;
      const nextSlot = i + 1 < n ? base[i + 1] : base[0];
      const nextRelRoot = i + 1 === n && seamTarget ? seamTarget.relRoot : nextSlot.relRoot;
      const dur = cur.durationBeats;
      const keepDownbeat = isPhraseStart(i) || isCadenceLanding(i);
      let weight = 0;
      let kind = 0;

      if (!isMinor) {
        const prevSlot = i > 0 ? base[i - 1] : null;
        const canPairPrevIi =
          prevSlot !== null &&
          prevSlot.relRoot === 2 &&
          prevSlot.durationBeats >= 4 &&
          prevSlot.category === 'diatonic' &&
          cz.zones[i - 1] === CLEAN_ZONE_CLEAN &&
          !protectTarget[i - 1] &&
          !isCadenceLanding(i - 1);
        if (
          !keepDownbeat &&
          cur.relRoot === 7 &&
          nextRelRoot === 0 &&
          dur >= 4 &&
          canPairPrevIi &&
          (style === 1 || style === 2 || style === 4)
        ) {
          // M2-B (R&B/Jazz 2-bar Backdoor iv9|bVII13) & PianoSong 2-bar minor ii-V (iiø7|V7b9)
          weight = 105; kind = 1;
        } else if (
          !keepDownbeat &&
          prevSlot !== null &&
          prevSlot.relRoot === 5 &&
          cur.relRoot === 7 &&
          nextRelRoot === 0 &&
          dur >= 4
        ) {
          // M2-A (Paired full-bar IV | iv -> I when preceded by IV, e.g. 1645 / warm ballad)
          weight = 96; kind = 10;
        } else if (i > 0 && cur.relRoot === 5 && nextRelRoot === 0 && dur >= 4) {
          // M2-A (Direct IV(2b) -> iv(2b) -> I sigh split, e.g. Canon / pop_8_ballad_arc)
          weight = 92; kind = 2;
        } else if (
          !keepDownbeat &&
          i > 0 &&
          cur.relRoot === 2 &&
          nextRelRoot === 7 &&
          style !== 3 &&
          !hasIntervalMod12(nextSlot.intervals, 2)
        ) {
          // M2-C (Single ii -> iiø7 ONLY when following V has no nat-9 clash!)
          weight = 72; kind = 3;
        } else if (
          !keepDownbeat &&
          i > 0 &&
          cur.relRoot === 9 &&
          base[i - 1].relRoot !== 2 &&
          (nextRelRoot === 7 || nextRelRoot === 10 || nextRelRoot === 0) &&
          dur >= 4 &&
          (style === 1 || style === 2 || style === 4)
        ) {
          // M2-C (Clean vi -> bVImaj9 in Jazz/R&B/PianoSong; Pop & Lo-Fi disabled; no ii->bVI tritone)
          weight = 50; kind = 5;
        } else if (!keepDownbeat && n <= 3 && cur.relRoot === 5 && nextRelRoot !== 7 && dur >= 3) {
          weight = 42; kind = 6; // Short 2/3-bar loop fallback
        }
      } else {
        if (i > 0 && cur.relRoot === 5 && nextRelRoot !== 8 && nextRelRoot !== 2 && dur >= 3) {
          weight = 96; kind = style >= 3 ? 16 : 11; // M2-D: Minor Dorian IV9/IV13 (Jazz/R&B/Lo-Fi) or warm IVmaj9 (Pop/PianoSong)
        } else if (
          !keepDownbeat &&
          i > 0 &&
          (cur.relRoot === 2 || cur.relRoot === 5) &&
          nextRelRoot === 7 &&
          dur >= 4 &&
          (style === 1 || style === 2 || style === 4)
        ) {
          weight = 78; kind = 13; // M2-D: Neapolitan bIImaj7(#11) -> V (Jazz/R&B/PianoSong only)
        } else if (
          i > 0 &&
          cur.relRoot === 8 &&
          (nextRelRoot === 10 || nextRelRoot === 7 || nextRelRoot === 0) &&
          dur >= 3 &&
          (style === 1 || style === 2)
        ) {
          weight = 62; kind = 14; // M2-D: Lydian bVImaj9(#11) (Jazz/R&B only)
        } else if (i === n - 1 && !seamOverride && cur.relRoot === 0 && dur >= 3) {
          weight = 54; kind = 15; // M2-D: Dorian tonic i6(9) on standalone loop end
        }
      }

      if (weight > 0) {
        cands.push({ idx: i, score: weight * 100 + Math.floor(rng() * 20), kind });
      }
    }
    sortCandidatesDesc(cands);

    const chosen: number[] = [];
    let borrowUsed = 0, sourceMode = 0;
    const minDist = n <= 3 ? 1 : 2;
    for (let k = 0; k < cands.length && borrowUsed < borrowBudget; k++) {
      const ci = cands[k].idx;
      const kind = cands[k].kind;
      const mode = LOCAL_BORROW_MODE[+isMinor][kind];
      if (!mode || (sourceMode && sourceMode !== mode) || protectTarget[ci]) continue;
      const isPair = kind === 1;
      if ((isPair || kind === 10) && (ci === 0 || plans[ci - 1].count || protectTarget[ci - 1])) continue;
      if (plans[ci].count !== 0) continue;
      let tooClose = false;
      for (let j = 0; j < chosen.length; j++) {
        if (Math.abs(chosen[j] - ci) < minDist || (isPair && Math.abs(chosen[j] - (ci - 1)) < minDist)) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      sourceMode = mode;
      if (kind === 10) protectTarget[ci - 1] = true; // IV → iv must remain contiguous
      if (isPair) chosen.push(ci - 1);
      chosen.push(ci);

      const cur = base[ci];
      const dur = cur.durationBeats;
      const roll = rng();

      if (kind === 1) {
        // M2-B / M2-C: Two full-bar paired borrow on ii(4b) | V(4b) -> I
        const prevDur = base[ci - 1].durationBeats;
        if (style === 2) {
          plans[ci - 1] = {
            count: 1,
            c0: { dur: prevDur, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'iv9', fnLabel: 'R&B 整拍后门前置', category: 'modal_interchange', scaleMask: SCALE_DORIAN, energyLift: 0.02, reason: '借调（R&B 两整小节后门）：以 iv9 - bVII13 从容滑回主和弦', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'backdoor_cadence', source: 'M2_borrow' } },
            resolveTarget: 10,
          };
          plans[ci] = {
            count: 1,
            c0: { dur, relRoot: 10, relBass: 10, qualityId: 'full_dom13', roman: 'bVII13', fnLabel: 'R&B 整拍后门借用', category: 'modal_interchange', scaleMask: SCALE_LYDIAN_DOM, energyLift: 0.04, reason: '借调（R&B 两整小节后门）：后门属十三和弦温暖解决至主和弦', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'backdoor_cadence', source: 'M2_borrow' } },
            resolveTarget: 0,
          };
        } else if (style === 1) {
          if (roll < 0.70) {
            plans[ci - 1] = {
              count: 1,
              c0: { dur: prevDur, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'iv9', fnLabel: '爵士整拍后门前置', category: 'modal_interchange', scaleMask: SCALE_DORIAN, energyLift: 0.02, reason: '借调（Jazz 两整小节后门）：iv9 - bVII9(#11) Yardbird 后门终止', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'backdoor_cadence', source: 'M2_borrow' } },
              resolveTarget: 10,
            };
            plans[ci] = {
              count: 1,
              c0: { dur, relRoot: 10, relBass: 10, qualityId: 'dom9_sh11', roman: 'bVII9#11', fnLabel: '爵士整拍后门借用', category: 'modal_interchange', scaleMask: SCALE_LYDIAN_DOM, energyLift: 0.04, reason: '借调（Jazz 两整小节后门）：Lydian Dominant 后门优雅滑回主和弦', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'backdoor_cadence', source: 'M2_borrow' } },
              resolveTarget: 0,
            };
          } else {
            plans[ci - 1] = {
              count: 1,
              c0: { dur: prevDur, relRoot: 2, relBass: 2, qualityId: 'm7b5', roman: 'iim7b5', fnLabel: '爵士小调二五借用', category: 'modal_interchange', scaleMask: SCALE_LOCRIAN_NAT2, energyLift: 0.02, reason: '借调（Jazz 小调二五）：iiø7 - V7alt 成对暗色解决至主和弦', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
              resolveTarget: 7,
            };
            plans[ci] = {
              count: 1,
              c0: { dur, relRoot: 7, relBass: 7, qualityId: 'h44_alt', roman: 'V7alt', fnLabel: '爵士小调属解决', category: 'modal_interchange', scaleMask: SCALE_ALTERED, energyLift: 0.04, reason: '借调（Jazz 小调二五）：衔接 iiø7 保持降六音顺滑归主', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
              resolveTarget: 0,
            };
          }
        } else {
          // PianoSong (style === 4): lyrical paired iiø7 (4b) | V7(b9) (4b) -> I (consistent b6 Ab -> G!)
          plans[ci - 1] = {
            count: 1,
            c0: { dur: prevDur, relRoot: 2, relBass: 2, qualityId: 'm7b5', roman: 'iim7b5', fnLabel: '抒情小调二级借用', category: 'modal_interchange', scaleMask: SCALE_LOCRIAN_NAT2, energyLift: 0.02, reason: '借调（钢琴曲成对小二五）：iiø7 - V7(b9) 携带降六叹息线归主', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
            resolveTarget: 7,
          };
          plans[ci] = {
            count: 1,
            c0: { dur, relRoot: 7, relBass: 7, qualityId: 'dom7b9', roman: 'V7(b9)', fnLabel: '抒情降九属解决', category: 'modal_interchange', scaleMask: SCALE_PHRYGIAN_DOM, energyLift: 0.04, reason: '借调（钢琴曲成对小二五）：承接 iiø7 降六音半音落回主和弦五音', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
            resolveTarget: 0,
          };
        }
        protectTarget[(ci + 1) % n] = true;
      } else if (kind === 10) {
        // M2-A: Preceded by IV -> replace V with full-bar iv (Pop/PianoSong/Lo-Fi) or iv9-bVII13 (R&B/Jazz)
        if (style === 2 || style === 1) {
          const isJazz = style === 1;
          plans[ci] = {
            count: 2,
            c0: { dur: dur - 2, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'iv9', fnLabel: '后门小四级延续', category: 'modal_interchange', scaleMask: SCALE_DORIAN, energyLift: 0.02, reason: '借调：承接大四级转小四级 iv9 进入后门进行', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'backdoor_cadence', source: 'M2_borrow' } },
            c1: { dur: 2, relRoot: 10, relBass: 10, qualityId: isJazz ? 'dom9_sh11' : 'full_dom13', roman: isJazz ? 'bVII9#11' : 'bVII13', fnLabel: '后门降七回主', category: 'modal_interchange', scaleMask: SCALE_LYDIAN_DOM, energyLift: 0.04, reason: '借调：后门降七属和弦柔和回主', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'backdoor_cadence', source: 'M2_borrow' } },
            resolveTarget: 0,
          };
        } else {
          const use69 = style === 4 || (style === 0 && roll < 0.5);
          plans[ci] = {
            count: 1,
            c0: { dur, relRoot: 5, relBass: 5, qualityId: use69 ? 'm6_9' : 'm9', roman: use69 ? 'iv6(9)' : 'iv9', fnLabel: '成对小四级叹息', category: 'modal_interchange', scaleMask: use69 ? SCALE_MELODIC_MIN : SCALE_DORIAN, energyLift: 0.02, reason: '借调（成对 IV→iv→I）：整小节小四级承接大四级温柔回主', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
            resolveTarget: 0,
          };
        }
      } else if (kind === 2) {
        // M2-A: Direct IV(4b) -> I sigh split into IV(2b) -> iv(2b) -> I
        const use69 = style === 4 || style === 1;
        plans[ci] = {
          count: 2,
          c0: { dur: dur - 2, relRoot: cur.relRoot, relBass: cur.relBass, qualityId: cur.qualityId, roman: cur.roman, fnLabel: cur.functionLabel, category: cur.category, scaleMask: cur.chordScaleIntervals ?? 0, energyLift: 0, reason: '', keepOriginal: true },
          c1: { dur: 2, relRoot: 5, relBass: 5, qualityId: use69 ? 'm6_9' : 'm9', roman: use69 ? 'iv6(9)' : 'iv9', fnLabel: '小四级叹息借用', category: 'modal_interchange', scaleMask: use69 ? SCALE_MELODIC_MIN : SCALE_DORIAN, energyLift: 0.02, reason: '借调（IV→iv→I）：后两拍转小四级制造半音下行叹息内声部', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: -1,
        };
      } else if (kind === 3) {
        plans[ci] = {
          count: 1,
          c0: { dur, relRoot: 2, relBass: 2, qualityId: 'm7b5', roman: 'iim7b5', fnLabel: '小调半减二级借用', category: 'modal_interchange', scaleMask: SCALE_LOCRIAN_NAT2, energyLift: 0.02, reason: '借调：借用同主小调 iiø7 降五音，制造微酸涩过渡', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: -1,
        };
      } else if (kind === 5) {
        plans[ci] = {
          count: 1,
          c0: { dur, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'bVImaj9', fnLabel: '降六级宽广借用', category: 'modal_interchange', scaleMask: SCALE_LYDIAN, energyLift: 0.03, reason: '借调：将 vi 借换为清澈的同主小调降六级 bVImaj9', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: -1,
        };
      } else if (kind === 6) {
        plans[ci] = {
          count: 1,
          c0: { dur, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'iv9', fnLabel: '小四级借用', category: 'modal_interchange', scaleMask: SCALE_DORIAN, energyLift: 0.02, reason: '借调：以同主小调 iv9 替代大四级', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: -1,
        };
      } else if (kind === 11 || kind === 16) {
        if (kind === 16) {
          plans[ci] = {
            count: 1,
            c0: { dur, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'IVmaj9', fnLabel: '同主大调温暖大四', category: 'modal_interchange', scaleMask: SCALE_LYDIAN, energyLift: 0.03, reason: '借调（小调）：借用清澈的同主大调 IVmaj9 温柔提亮', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
            resolveTarget: -1,
          };
        } else {
          const use13 = style === 1 || style === 2;
          plans[ci] = {
            count: 1,
            c0: { dur, relRoot: 5, relBass: 5, qualityId: use13 ? 'full_dom13' : 'dom9', roman: use13 ? 'IV13 (Dorian)' : 'IV9 (Dorian)', fnLabel: '小调多利亚借用', category: 'modal_interchange', scaleMask: SCALE_MIXOLYDIAN, energyLift: 0.03, reason: '借调（小调）：借用 Dorian 大四级制造明亮上扬感', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
            resolveTarget: -1,
          };
        }
      } else if (kind === 13) {
        plans[ci] = {
          count: 1,
          c0: { dur, relRoot: 1, relBass: 1, qualityId: 'maj7_sh11', roman: 'bIImaj7#11', fnLabel: '弗里几亚降二级借用', category: 'modal_interchange', scaleMask: SCALE_LYDIAN, energyLift: 0.03, reason: '借调（小调）：弗里几亚/那不勒斯 bIImaj7(#11) 半音滑向属和弦', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: -1,
        };
      } else if (kind === 14) {
        plans[ci] = {
          count: 1,
          c0: { dur, relRoot: 8, relBass: 8, qualityId: 'maj9_sh11', roman: 'bVImaj9#11', fnLabel: '降六级亮色借用', category: 'modal_interchange', scaleMask: SCALE_LYDIAN, energyLift: 0.02, reason: '借调（小调）：Lydian 升十一延伸点亮 bVI 色彩', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: -1,
        };
      } else if (kind === 15) {
        plans[ci] = {
          count: 1,
          c0: { dur, relRoot: 0, relBass: 0, qualityId: 'm6_9', roman: 'i6(9)', fnLabel: '多利亚主和弦亮色', category: 'modal_interchange', scaleMask: SCALE_DORIAN, energyLift: 0, reason: '借调（小调）：收尾借用多利亚大六度 i6(9) 更通透', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: -1,
        };
      }
      if (kind === 2) plans[ci].resolveTarget = 0;
      if (kind === 3 || kind === 13) plans[ci].resolveTarget = 7;
      canSplitBorrow[ci] = dur === 4 && (kind === 5 || kind === 11 || kind === 14 || kind === 16);
      if (plans[ci].resolveTarget >= 0) protectTarget[(ci + 1) % n] = true;
      borrowUsed++;
      step2Used++;
    }
  }

  // =========================================================================
  // STEP 2B · MODULE M1: TONICIZATION (离调 2-5-1 与单副属)
  //   - True-bass guard: NEVER place V/X before a slash-bass target (e.g. G/F)!
  //   - Natural-5th full-bar preference (e.g. Em7 -> E7 4 beats, no choppy 2+2!)
  //   - Stepwise descending-bass gate on non-Jazz ii-V & 1st-inv bass step <= 2!
  // =========================================================================
  const fullTonBudget =
    style === 1
      ? (totalBars >= 12 ? 3 : totalBars >= 8 ? 2 : 1)
      : style === 2 || style === 4
        ? (totalBars >= 12 ? 2 : 1)
        : 1; // Lo-Fi (0) & Pop (3): max 1 intra-section tonicize
  const rawTonBudget =
    (l2Mask & HARMONY_L2_TONICIZE) === 0
      ? 0
      : cz.tier === 'pure_clean'
        ? fullTonBudget
        : cz.tier === 'semi_clean' && cz.authoredTonicize === 0
          ? 1
          : 0;
  // Independent quota, with a single focus in an already shifted section.
  // Independent of candidate count and of random draws for M2 and the seam.
  const densityDraw = Math.imul(config.seed ^ Math.imul(base[0].cycleIndex + 1, 0x9e3779b9), 0x85ebca6b) >>> 24;
  const rest = seamOverride && (shifted || step2Used) && densityDraw >= OVERLAY_LIMIT[style];
  const tonBudget = rest ? 0 : shifted ? Math.min(1, rawTonBudget) : rawTonBudget;
  const isMinorCadence = (i: number, t: number) =>
    isMinor && domainDegree(base[i]) === 7 && effectiveRoot(t) === (base[i].modalShiftSemitones ?? 0) &&
    effectiveMinor(t) && !plans[i].count;
  if (tonBudget > 0) {
    const cands: L2Candidate[] = [];
    for (let i = 0; i < n; i++) {
      const cur = base[i];
      if ((plans[i].count && !canSplitBorrow[i]) || cur.category !== 'diatonic' || protectTarget[i]) continue;
      if (i > 0 && plans[i - 1].count &&
          !(canSplitBorrow[i - 1] && isMinorCadence(i, (i + 1) % n))) continue;
      if (cur.relBass !== cur.relRoot) continue;
      const z = cz.zones[i];
      const zoneOk =
        z === CLEAN_ZONE_CLEAN ||
        (cz.tier === 'pure_clean' && z === CLEAN_ZONE_ANCHOR && cur.durationBeats >= 4.0);
      if (!zoneOk) continue;
      if (i === 0 && cur.durationBeats < 3.0) continue;
      if (i === n - 1 && (seamOverride || n > 3)) continue; // reserve final slot for Step 3 Section Connector
      if (seamOverride?.seam === 'buildup' && beatEnds[i] >= totalBeats - 4) continue;
      const tIdx = (i + 1) % n;
      const tRoot = effectiveRoot(tIdx);
      const crossing = cur.modalShiftSemitones !== base[tIdx].modalShiftSemitones;
      if (tRoot === effectiveRoot(i) && !crossing) continue;
      if (cz.zones[tIdx] === CLEAN_ZONE_FROZEN && !plans[tIdx].count) continue;
      if (effectiveIsDim(tIdx)) continue; // never tonicize diminished / half-diminished targets
      if (!effectiveIsRootPos(tIdx)) continue; // V2.1 true-bass guard: NEVER place V/X before slash-bass targets (e.g. G/F)!

      const degree = (tRoot + 12 - (base[tIdx].modalShiftSemitones ?? 0)) % 12;
      const cadence = isMinorCadence(i, tIdx);
      if (cadence) {
        // Keep written V7, leave Lo-Fi soft and only delay a sus if it has room to resolve.
        if (style === 0 || (!isMinorQualityIntervals(cur.intervals) && !hasDom7SusIntervals(cur.intervals)) ||
            cur.durationBeats < 4 || i === 0) continue;
      } else if (!plans[i].count && hasDominant7Intervals(cur.intervals) &&
                 (cur.relRoot + 5) % 12 === tRoot) continue;
      let w = 50;
      if (!isMinor) {
        if (degree === 9) w = 100;
        else if (degree === 2) w = 95;
        else if (degree === 5) w = 92;
        else if (degree === 7) w = 88;
        else if (degree === 0 && domainDegree(cur) !== 7) w = 78;
        else if (degree === 4) w = 65;
      } else {
        if (degree === 7) w = 100;
        else if (degree === 5) w = 95;
        else if (degree === 3) w = 90;
        else if (degree === 8) w = 85;
        else if (degree === 0 && domainDegree(cur) !== 7) w = 82;
        else if (degree === 10) w = 76;
      }
      if (effectiveRoot(i) === (tRoot + 7) % 12) w += 28; // M1-A priority: natural 5th-above root (iii->vi, vi->ii, I->IV)
      if (crossing) w += 64;
      else if (plans[tIdx].count || (tIdx + 1 < n && protectTarget[tIdx] && plans[tIdx + 1].count)) w += 40;
      else if (canSplitBorrow[i]) w += 26;
      if (cadence) w = isMinorQualityIntervals(cur.intervals) ? 168 : 122;
      if (base[tIdx].modalShiftSemitones && degree === 0) w += 36;
      if (beatEnds[i] % 16 === 0 && i < n - 1) {
        if (style === 1) w += 24;        // Jazz: classic 4-bar turnaround into bar 5
        else if (style === 2) w += 12;   // R&B: Neo-Soul mid-section ii-V / approach
        else if (style === 0) w -= 18;   // Lo-Fi: keep loop hypnotic, avoid chopping bar 4
      }
      cands.push({ idx: i, score: w * 100 + Math.floor(rng() * 20), kind: tIdx });
    }
    sortCandidatesDesc(cands);

    const chosen: number[] = [];
    const minDist = n <= 3 ? 1 : 2;
    for (let k = 0; k < cands.length && chosen.length < tonBudget; k++) {
      const ci = cands[k].idx;
      let tooClose = false;
      for (let j = 0; j < chosen.length; j++) {
        if (Math.abs(chosen[j] - ci) < minDist) { tooClose = true; break; }
      }
      if (tooClose) continue;

      const cur = base[ci];
      const dur = cur.durationBeats;
      const tIdx = cands[k].kind;
      const tRoot = effectiveRoot(tIdx);
      const tMinor = effectiveMinor(tIdx);
      const degree = (tRoot + 12 - (base[tIdx].modalShiftSemitones ?? 0)) % 12;
      const tLabel = targetRomanLabel(degree, tMinor);
      const donor = canSplitBorrow[ci] ? plans[ci].c0 : undefined;
      const sourceRoot = effectiveRoot(ci);
      const sourceBass = effectiveBass(ci);
      const naturalFifth = sourceRoot === (tRoot + 7) % 12;
      if (isMinorCadence(ci, tIdx)) {
        const delayed = hasDom7SusIntervals(cur.intervals);
        if (delayed && (plans[tIdx].count === 2 || base[tIdx].durationBeats < 4 ||
            (ci > 0 && (plans[ci - 1].count === 2 || base[ci - 1].durationBeats < 4)))) continue;
        const dom = styleDomChoice(style, true, false, true);
        const strong: L2ChordDraft = {
          dur: delayed ? 2 : dur, relRoot: sourceRoot, relBass: sourceBass,
          qualityId: dom.qualityId, roman: ['V7', 'V7alt', 'V7(#9)', 'V7', 'V7(b9)'][style],
          fnLabel: delayed ? '小调挂留解决' : '小调导音终止', category: 'diatonic',
          scaleMask: dom.scaleMask, energyLift: 0.04, harmonyStep: 2, step2Module: 'M1_tonicize',
          reason: delayed ? '小调终止 · 保留挂四后引入导音回主' : '小调终止 · 自然小调五级升导音回主',
          tonalOp: { kind: 'home_dominant', source: 'M1_tonicize' },
        };
        plans[ci] = delayed
          ? { count: 2, c0: { ...strong, keepOriginal: true, dur: dur - 2 }, c1: strong, resolveTarget: tRoot }
          : { count: 1, c0: strong, resolveTarget: tRoot };
        protectTarget[tIdx] = true;
        chosen.push(ci);
        step2Used++;
        continue;
      }
      const isBar4Anchor = totalBars >= 8 && beatEnds[ci] === 16 && (domainDegree(cur) === 9 || domainDegree(cur) === 0);
      const protectFullSlot = !!donor || cur.modalShiftSemitones !== base[tIdx].modalShiftSemitones ||
        ci === 0 || cz.tier === 'semi_clean' || isPhraseStart(ci) || isCadenceLanding(ci) || isBar4Anchor ||
        (!!cur.modalShiftSemitones && domainDegree(cur) === 0);
      // 0=whole V, 1=back half V, 2=ii–V, 3=tritone substitution.
      // Prefer the original bass on natural fifths. A protected source retains its downbeat.
      const roll = Math.floor(rng() * 100);
      let placement = 1;
      if (protectFullSlot) {
        if (dur < 3) continue;
      } else if (naturalFifth && dur >= 3) {
        if (style === 1) placement = roll < 55 ? 0 : roll < 80 ? 3 : 2;
        else placement = style === 2 && roll >= 90 ? 2 : 0;
      } else {
        if (style === 1) placement = roll < 40 ? 2 : roll < 75 ? 3 : roll < 90 ? 1 : 0;
        else if (style === 2) placement = roll < 90 ? 2 : 3;
        else if (style >= 3 && roll >= 85) placement = 2;
        if (dur < 3 && placement !== 3) placement = 0;
      }

      if (placement === 2) {
        if (ci === 0 || dur < 4.0 || protectFullSlot) {
          placement = dur >= 3.0 ? 1 : 0;
        } else {
          const iiRootCheck = (tRoot + 2) % 12;
          const prevR = effectiveRoot(ci - 1);
          const prevB = effectiveBass(ci - 1);
          const dDown = (prevB - iiRootCheck + 12) % 12;
          const bassOk = style === 1 ? dDown !== 6 : dDown === 1 || dDown === 2 ||
            (style === 2 && (dDown === 10 || dDown === 11 || (iiRootCheck === sourceRoot && dDown !== 6)));
          if (iiRootCheck === prevR || !bassOk) {
            placement = dur >= 3.0 ? 1 : 0;
          }
        }
      }
      // Never emit subV7 into a dominant-7th target (avoids semitone dom7 -> dom7 clash like F13 -> E13)
      if (placement === 3 && hasDominant7Intervals(effectiveIntervals(tIdx))) {
        placement = naturalFifth && !protectFullSlot ? 0 : 1;
      }
      // Guard whole-bar dominant replacement against duplicate root or non-Jazz tritone bass jump from previous bar
      if ((placement === 0 || (placement === 3 && (naturalFifth || dur < 3.0))) && ci > 0 && dur >= 3.0) {
        const candDomRoot = placement === 3 ? (tRoot + 1) % 12 : (tRoot + 7) % 12;
        const prevR = effectiveRoot(ci - 1);
        const prevB = effectiveBass(ci - 1);
        if (candDomRoot === prevR || ((candDomRoot - prevB + 12) % 12 === 6 && style !== 1)) {
          placement = 1;
        }
      }
      // Anti-consecutive-split guard (non-Jazz): preserve J-Pop Canon 4b -> 2+2 -> 4b breathing; avoid back-to-back splits
      const willSplit =
        placement === 1 || placement === 2 || (placement === 3 && !(naturalFifth || dur < 3.0));
      const adjacentSplit =
        (ci > 0 && (base[ci - 1].durationBeats < 4.0 || plans[ci - 1].count === 2)) ||
        (ci + 1 < n && (base[ci + 1].durationBeats < 4.0 || plans[ci + 1].count === 2));
      if (willSplit && adjacentSplit && style !== 1) {
        const candDomRoot = (tRoot + 7) % 12;
        const wholeBarOk =
          naturalFifth &&
          !protectFullSlot &&
          (ci === 0 ||
            (candDomRoot !== effectiveRoot(ci - 1) &&
              (candDomRoot - effectiveBass(ci - 1) + 12) % 12 !== 6));
        if (wholeBarOk) {
          placement = 0;
        } else {
          continue;
        }
      }

      const useSub = placement === 3;
      const domRoot = useSub ? (tRoot + 1) % 12 : (tRoot + 7) % 12;
      if (
        sourceRoot === domRoot &&
        (hasDominant7Intervals(cur.intervals) || (style === 0 && hasDom7SusIntervals(cur.intervals)))
      ) continue;
      const dom = styleDomChoice(style, tMinor, useSub, isMinor);
      const leadPrevBass =
        placement === 1
          ? sourceBass
          : placement === 2
            ? (tRoot + 2) % 12
            : ci > 0
              ? effectiveBass(ci - 1)
              : null;
      const use1stInv = allows1stInvBass(
        dom.use1stInv,
        domRoot,
        effectiveIsRootPos(tIdx),
        leadPrevBass,
        placement === 0 ? cur.relBass : -1
      );
      const domBass = use1stInv ? (domRoot + 4) % 12 : domRoot;
      const backHalf = placement === 1 || (useSub && !naturalFifth && dur >= 3);
      if (backHalf && (sourceBass === domBass || (sourceBass + 6) % 12 === domBass)) continue;
      if (donor && placement !== 1) continue;
      chosen.push(ci);
      const domRoman = useSub
        ? 'subV7'
        : use1stInv
          ? `V/${tLabel} (1转)`
          : `V/${tLabel}`;

      if (placement === 0) {
        plans[ci] = {
          count: 1,
          c0: { dur, relRoot: domRoot, relBass: domBass, qualityId: dom.qualityId, roman: domRoman, fnLabel: '离调整拍副属', category: 'secondary_dominant', scaleMask: dom.scaleMask, energyLift: 0.05, reason: `离调（整拍副属）：以 ${domRoman} 从容强化导向 ${tLabel}`, harmonyStep: 2, step2Module: 'M1_tonicize', tonalOp: { kind: 'tonicization', source: 'M1_tonicize', relTarget: tRoot, targetMinor: tMinor, phase: 'dom_v', chainLen: 2, targetOffset: 1 } },
          resolveTarget: tRoot,
        };
      } else if (placement === 3) {
        const subOp: RuntimeTonalOpTag = { kind: 'tonicization', source: 'M1_tonicize', relTarget: tRoot, targetMinor: tMinor, phase: 'sub_v', chainLen: 2, targetOffset: 1 };
        if (naturalFifth || dur < 3.0) {
          plans[ci] = {
            count: 1,
            c0: { dur, relRoot: domRoot, relBass: domBass, qualityId: dom.qualityId, roman: 'subV7', fnLabel: '三全音替代离调', category: 'secondary_dominant', scaleMask: dom.scaleMask, energyLift: 0.05, reason: `离调（三全音替代）：以半音下行的 subV7 滑向 ${tLabel}`, harmonyStep: 2, step2Module: 'M1_tonicize', tonalOp: subOp },
            resolveTarget: tRoot,
          };
        } else {
          const sync = config.rhythmicDisplacement && style !== 4 && dur === 4.0 && rng() < 0.5;
          const firstDur = sync ? 2.5 : dur - 2.0;
          plans[ci] = {
            count: 2,
            c0: { dur: firstDur, relRoot: cur.relRoot, relBass: cur.relBass, qualityId: cur.qualityId, roman: cur.roman, fnLabel: cur.functionLabel, category: cur.category, scaleMask: cur.chordScaleIntervals ?? 0, energyLift: 0, reason: '', keepOriginal: true },
            c1: { dur: dur - firstDur, relRoot: domRoot, relBass: domBass, qualityId: dom.qualityId, roman: 'subV7', fnLabel: '三全音替代推进', category: 'secondary_dominant', scaleMask: dom.scaleMask, energyLift: 0.06, reason: `离调（三全音推进）：后半拍插入 subV7 半音滑向 ${tLabel}`, harmonyStep: 2, step2Module: 'M1_tonicize', tonalOp: subOp },
            resolveTarget: tRoot,
          };
        }
      } else if (placement === 1) {
        const sync = !donor && config.rhythmicDisplacement && style !== 4 && dur === 4.0 && rng() < 0.25;
        const firstDur = sync ? 2.5 : dur - 2.0;
        plans[ci] = {
          count: 2,
          c0: donor ? { ...donor, dur: firstDur } : { dur: firstDur, relRoot: cur.relRoot, relBass: cur.relBass, qualityId: cur.qualityId, roman: cur.roman, fnLabel: cur.functionLabel, category: cur.category, scaleMask: cur.chordScaleIntervals ?? 0, energyLift: 0, reason: '', keepOriginal: true },
          c1: { dur: dur - firstDur, relRoot: domRoot, relBass: domBass, qualityId: dom.qualityId, roman: domRoman, fnLabel: '后半副属推进', category: 'secondary_dominant', scaleMask: dom.scaleMask, energyLift: 0.06, reason: `离调（后半推进）：保留原和弦并在后半切入 ${domRoman} 推向 ${tLabel}`, harmonyStep: 2, step2Module: 'M1_tonicize', tonalOp: { kind: 'tonicization', source: 'M1_tonicize', relTarget: tRoot, targetMinor: tMinor, phase: 'dom_v', chainLen: 2, targetOffset: 1 } },
          resolveTarget: tRoot,
        };
      } else {
        // placement === 2: M1-B stepwise-descending ii/X -> V/X
        const iiRoot = (tRoot + 2) % 12;
        const iiQual: ChordQualityId = tMinor ? 'm7b5' : 'm7';
        const iiScale = tMinor ? SCALE_LOCRIAN_NAT2 : SCALE_DORIAN;
        const half = dur / 2;
        plans[ci] = {
          count: 2,
          c0: { dur: half, relRoot: iiRoot, relBass: iiRoot, qualityId: iiQual, roman: `ii/${tLabel}`, fnLabel: '离调小二五前置', category: 'passing_chromatic', scaleMask: iiScale, energyLift: 0.03, reason: `离调（顺低音二五）：以 ii/${tLabel} - ${domRoman} 顺滑推向 ${tLabel}`, harmonyStep: 2, step2Module: 'M1_tonicize', tonalOp: { kind: 'tonicization', source: 'M1_tonicize', relTarget: tRoot, targetMinor: tMinor, phase: 'prep_ii', chainLen: 3, targetOffset: 2 } },
          c1: { dur: dur - half, relRoot: domRoot, relBass: domBass, qualityId: dom.qualityId, roman: domRoman, fnLabel: '离调小二五属解决', category: 'secondary_dominant', scaleMask: dom.scaleMask, energyLift: 0.06, reason: `离调（顺低音二五）：${domRoman} 解决至 ${tLabel}`, harmonyStep: 2, step2Module: 'M1_tonicize', tonalOp: { kind: 'tonicization', source: 'M1_tonicize', relTarget: tRoot, targetMinor: tMinor, phase: 'dom_v', chainLen: 3, targetOffset: 1 } },
          resolveTarget: tRoot,
        };
      }
      protectTarget[tIdx] = true;
      step2Used++;
    }
  }

  // =========================================================================
  // STEP 2C · MODULE M3: PASSING CHORDS (经过和弦 — 与离调/借用分家，独立轻配额)
  //   M3-A: Ascending Chromatic Passing Dim7 (#dim7→, Lo-Fi disabled)
  //   M3-B: Safe Downward Slash-Bass Walkdown (I | V/3 | vi; never puts M3 bass under sus4!)
  // =========================================================================
  const rawPassingBudget =
    (l2Mask & HARMONY_L2_CONNECTOR) === 0 || seamOverride?.seamOnly
      ? 0
      : style === 0
        ? 0 // Lo-Fi: never inject sharp classical/gospel passing dim7 or classical walkdown
        : cz.tier === 'pure_clean'
          ? 1
          : cz.tier === 'semi_clean' && cz.authoredChromatic === 0 && (style === 1 || style === 2)
            ? 1
            : 0;
  const passingBudget = Math.min(rawPassingBudget, Math.max(0, maxStep2Total - step2Used));
  // A slash-only walk changes neither the root nor the attack density.
  const walkBudget = rawPassingBudget && totalBars >= 8 ? 1 : passingBudget;
  if (walkBudget > 0) {
    let passingUsed = 0;
    const passProb = style === 2 ? 0.50 : style === 1 ? 0.45 : style === 4 ? 0.35 : 0.25;
    if (passingBudget && rng() < passProb) {
      // M3-A: Ascending whole-step passing dim7 (#dim7→) — Axis 3 hard wall: strictly bar < section.endBar!
      for (let i = 0; i < n - 1 && passingUsed < passingBudget; i++) {
        if (
          seamOverride &&
          (beatEnds[i] > totalBeats - 4 || (seamOverride.seam === 'buildup' && beatEnds[i] >= totalBeats - 4))
        ) continue;
        const cur = base[i];
        if (
          plans[i].count !== 0 ||
          cz.zones[i] !== CLEAN_ZONE_CLEAN ||
          cz.zones[i + 1] === CLEAN_ZONE_FROZEN ||
          cur.category !== 'diatonic' ||
          protectTarget[i] ||
          cur.durationBeats < 4.0 ||
          cur.relBass !== cur.relRoot
        ) continue;
        if (n > 3 && ((i > 0 && plans[i - 1].count > 0) || (i + 1 < n && plans[i + 1].count > 0))) continue;
        if (style === 3 && domainDegree(cur) !== 5 && domainDegree(cur) !== 0 && !(isMinor && domainDegree(cur) === 8)) continue;
        const nextRoot = effectiveRoot(i + 1);
        if ((nextRoot - cur.relRoot + 12) % 12 !== 2 || !effectiveIsRootPos(i + 1) || effectiveIsDim(i + 1)) continue;
        const passRoot = (cur.relRoot + 1) % 12;
        const dur = cur.durationBeats;
        plans[i] = {
          count: 2,
          c0: { dur: dur - 2.0, relRoot: cur.relRoot, relBass: cur.relBass, qualityId: cur.qualityId, roman: cur.roman, fnLabel: cur.functionLabel, category: cur.category, scaleMask: cur.chordScaleIntervals ?? 0, energyLift: 0, reason: '', keepOriginal: true },
          c1: { dur: 2.0, relRoot: passRoot, relBass: passRoot, qualityId: 'dim7', roman: '#dim7→', fnLabel: '经过减七桥接', category: 'passing_chromatic', scaleMask: SCALE_WH_DIM, energyLift: 0.03, reason: '经过（半音减七）：全音上行槽位插入半音经过减七顺滑低音线', harmonyStep: 2, step2Module: 'M3_passing', tonalOp: { kind: 'local_color', color: 'passing_chromatic', source: 'M3_passing' } },
          resolveTarget: -1,
        };
        protectTarget[i + 1] = true;
        passingUsed++;
        step2Used++;
      }
    }
    // M3-B: Safe Downward Slash-Bass Walkdown (Pop / PianoSong / R&B, zero sus4 clash!) — strictly bar < section.endBar!
    if (passingUsed < walkBudget && style >= 2 && cz.tier === 'pure_clean') {
      for (let i = 1; i < n - 1 && passingUsed < walkBudget; i++) {
        if (
          seamOverride &&
          (beatEnds[i] > totalBeats - 4 || (seamOverride.seam === 'buildup' && beatEnds[i] >= totalBeats - 4))
        ) continue;
        const cur = base[i];
        if (
          plans[i].count !== 0 ||
          cz.zones[i] !== CLEAN_ZONE_CLEAN ||
          cur.category !== 'diatonic' ||
          protectTarget[i] ||
          cur.durationBeats < 4.0 ||
          cur.relBass !== cur.relRoot
        ) continue;
        if (n > 3 && ((i > 0 && plans[i - 1].count > 0) || (i + 1 < n && plans[i + 1].count > 0))) continue;
        const curMinor = isMinorQualityIntervals(cur.intervals);
        const hasThird = hasIntervalMod12(cur.intervals, 3) || hasIntervalMod12(cur.intervals, 4);
        const canUpgradeSus =
          !hasThird &&
          !curMinor &&
          cur.qualityId === 'sus2' &&
          !hasDominant7Intervals(cur.intervals);
        if (!hasThird && !canUpgradeSus) continue;
        const invBass = (cur.relRoot + (curMinor ? 3 : 4)) % 12;
        const prevB = effectiveBass(i - 1);
        const nextB = effectiveBass(i + 1);
        const dPrev = (prevB - invBass + 12) % 12;
        const dNext = (invBass - nextB + 12) % 12;
        if (!((dPrev === 1 || dPrev === 2) && (dNext === 1 || dNext === 2))) continue;
        // Decline a walk if no octave fits the 33..47 bass contract.
        const [lo, hi] = GROOVE_MODE_META[config.groove].contract.bassRegisterMidi;
        if (lo + ((config.keyRootPc + nextB - lo) % 12 + 12) % 12 + dPrev + dNext > hi) continue;
        const nextQ: ChordQualityId = canUpgradeSus ? 'add9_paren' : cur.qualityId;
        // An inversion preserves the written scale. A new quality is resolved at the final H44 pass.
        const nextScale = canUpgradeSus ? 0 : cur.chordScaleIntervals ?? 0;
        plans[i] = {
          count: 1,
          c0: {
            dur: cur.durationBeats,
            relRoot: cur.relRoot,
            relBass: invBass,
            qualityId: nextQ,
            roman: `${cur.roman}/3`,
            fnLabel: '经过斜杠低音下行',
            category: 'diatonic',
            scaleMask: nextScale,
            energyLift: 0.01,
            reason: '经过（斜杠下行）：以第一转位形成级进下行低音线，不改原骨架功能',
            harmonyStep: 2,
            step2Module: 'M3_passing',
          },
          resolveTarget: -1,
        };
        passingUsed++;
        step2Used++;
      }
    }
  }

  // Fixed-point Step-2 obligation convergence BEFORE Step 3 Section Connectors run (guarantees 0 dangling V/X!)
  const enforceSectionBoundariesAndObligations = () => {
    if (seamOverride) {
      if (!entryPickup || !plans[0].c0?.keepOriginal) {
        plans[0].count = 0;
        plans[0].resolveTarget = -1;
      }
      for (let i = 1; i < n; i++) {
        if (seamOverride.seam === 'buildup' && beatEnds[i] > totalBeats - 4) {
          plans[i].count = 0;
          plans[i].resolveTarget = -1;
        }
        if (seamOverride.seam === 'none' && i === n - 1) {
          plans[i].count = 0;
          plans[i].resolveTarget = -1;
        }
      }
    }
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < n; i++) {
        if (plans[i].count > 0 && plans[i].resolveTarget >= 0) {
          const nextRoot =
            i + 1 === n && seamTarget ? seamTarget.relRoot : effectiveRoot((i + 1) % n);
          if (nextRoot !== plans[i].resolveTarget) {
            plans[i] = { count: 0, resolveTarget: -1 };
            changed = true;
          }
        }
      }
    }
  };
  enforceSectionBoundariesAndObligations();

  // =========================================================================
  // STEP 3: SECTION-TO-SECTION CONNECTORS ONLY (段落连接器 — 永远最后一步，仅作用在换段边界!)
  // =========================================================================
  if ((l2Mask & HARMONY_L2_CONNECTOR) !== 0) {
    const lastIdx = n - 1;
    // 3A. Section-to-Section Gentle Seam Connector (and single-template loop turnaround when !seamOverride)
    if (!seamOverride || seamOverride.seam === 'gentle') {
      const beforeConnector = plans[lastIdx];
      const startRoot = seamTarget ? seamTarget.relRoot : effectiveRoot(0);
      const startMinor = seamTarget ? seamTarget.isMinor : effectiveMinor(0);
      const startIsDom7 = seamTarget
        ? !!seamTarget.isDom7
        : hasDominant7Intervals(effectiveIntervals(0));
      const startIsRootPos = seamTarget
        ? seamTarget.relBass === seamTarget.relRoot
        : effectiveIsRootPos(0);
      const cur = base[lastIdx];
      const tailDraft =
        plans[lastIdx].count === 2
          ? plans[lastIdx].c1
          : plans[lastIdx].count === 1
            ? plans[lastIdx].c0
            : undefined;
      const tailRoot = tailDraft && !tailDraft.keepOriginal ? tailDraft.relRoot : cur.relRoot;
      const tailIvs =
        tailDraft && !tailDraft.keepOriginal
          ? CHORD_QUALITY_REGISTRY[tailDraft.qualityId].intervals
          : cur.intervals;
      const tailCat = tailDraft && !tailDraft.keepOriginal ? tailDraft.category : cur.category;

      const tailIsDomConn =
        hasDominant7Intervals(tailIvs) || (style === 0 && hasDom7SusIntervals(tailIvs));
      const alreadyConnects =
        ((tailRoot === (startRoot + 7) % 12 || tailRoot === (startRoot + 1) % 12) &&
          tailIsDomConn) ||
        (isDim7Intervals(tailIvs) && (startRoot - tailRoot + 12) % 12 === 1) ||
        (tailRoot === (startRoot + 10) % 12 &&
          hasDominant7Intervals(tailIvs) &&
          !hasIntervalMod12(tailIvs, 1) &&
          !startMinor);
      const isOrphanDom =
        !alreadyConnects &&
        (hasDominant7Intervals(tailIvs) || tailCat === 'secondary_dominant') &&
        (tailCat === 'secondary_dominant' || !!seamTarget);
      const isSameAsNext = !!seamTarget && tailRoot === startRoot;
      const authoredColorEnding =
        cz.tier === 'rich_colored' &&
        cur.category !== 'diatonic' &&
        !isOrphanDom &&
        !isSameAsNext;
      const isRepeatedTail =
        n >= 2 &&
        plans[lastIdx].count === 0 &&
        cur.durationBeats >= 4.0 &&
        cur.relRoot === effectiveRoot(lastIdx - 1);
      const isRepeatedTailNatural5th = isRepeatedTail && cur.relRoot === (startRoot + 7) % 12;

      const buildSeamConnectorDraft = (
        dur: number,
        prevBassForSeam: number | null,
        curBassHint = -1
      ): { draft: L2ChordDraft; target: number } => {
        let connRoot = (startRoot + 7) % 12;
        let connBass = connRoot;
        let connQual: ChordQualityId = 'dom9';
        let connScale = SCALE_MIXOLYDIAN;
        const seamTag = seamTarget ? targetRomanLabel(startRoot, startMinor) : targetRomanLabel(startRoot, startMinor);
        let connRoman = `V/${seamTag}`;
        let connCat: ChordCategory = 'secondary_dominant';
        let connTarget = startRoot;
        let connOp: RuntimeTonalOpTag;

        if (style === 1 && !startIsDom7) {
          connRoot = (startRoot + 1) % 12;
          connBass = connRoot;
          connQual = 'full_dom13';
          connScale = SCALE_LYDIAN_DOM;
          connRoman = 'subV7';
          connOp = { kind: 'tonicization', source: 'connector', relTarget: startRoot, targetMinor: startMinor, phase: 'sub_v', chainLen: 2, targetOffset: 1 };
        } else if (style === 2 && startRoot === 0 && !isMinor) {
          connRoot = 10;
          connBass = 10;
          connQual = 'full_dom13';
          connScale = SCALE_LYDIAN_DOM;
          connRoman = 'bVII13→';
          connCat = 'modal_interchange';
          connTarget = -1;
          connOp = { kind: 'local_color', color: 'backdoor_cadence', source: 'connector' };
        } else {
          const dom = styleDomChoice(style, startMinor, false, isMinor);
          connQual = dom.qualityId;
          connScale = dom.scaleMask;
          const use1stInv = allows1stInvBass(dom.use1stInv, connRoot, startIsRootPos, prevBassForSeam, curBassHint);
          connBass = use1stInv ? (connRoot + 4) % 12 : connRoot;
          connRoman = use1stInv ? `V/${seamTag} (1转)` : `V/${seamTag}`;
          connOp = { kind: 'tonicization', source: 'connector', relTarget: startRoot, targetMinor: startMinor, phase: 'dom_v', chainLen: 2, targetOffset: 1 };
        }
        return {
          target: connTarget,
          draft: {
            dur,
            relRoot: connRoot,
            relBass: connBass,
            qualityId: connQual,
            roman: connRoman,
            fnLabel: seamTarget ? '段落衔接连接器' : '首尾循环回接器',
            category: connCat,
            scaleMask: connScale,
            energyLift: 0.05,
            harmonyStep: 3,
            tonalOp: connOp,
            reason: seamTarget
              ? `段落连接器：段末动态重定向至下段首和弦 ${seamTag}`
              : `连接器（首尾回接）：末尾自然衔接回下一遍起点 ${seamTag}`,
          },
        };
      };

      const applyRepeatedTailNatural5th = (dur: number): void => {
        const seamTag = targetRomanLabel(startRoot, startMinor);
        const domRoot = cur.relRoot;
        const invBass = (domRoot + 4) % 12;
        if (style === 1 || style === 2) {
          const iiRoot = (startRoot + 2) % 12;
          const dom = styleDomChoice(style, startMinor, false, isMinor);
          const half = dur / 2;
          plans[lastIdx] = {
            count: 2,
            c0: { dur: half, relRoot: iiRoot, relBass: iiRoot, qualityId: startMinor ? 'm7b5' : 'm9', roman: `ii/${seamTag}`, fnLabel: '段落连接二五前置', category: 'passing_chromatic', scaleMask: startMinor ? SCALE_LOCRIAN_NAT2 : SCALE_DORIAN, energyLift: 0.03, harmonyStep: 3, tonalOp: { kind: 'tonicization', source: 'connector', relTarget: startRoot, targetMinor: startMinor, phase: 'prep_ii', chainLen: 3, targetOffset: 2 }, reason: `段落连接器（重复尾整拍二五）：以 ii/${seamTag} - V/${seamTag} 丝滑接下段 ${seamTag}` },
            c1: { dur: dur - half, relRoot: domRoot, relBass: domRoot, qualityId: dom.qualityId, roman: `V/${seamTag}`, fnLabel: '段落连接二五属解决', category: 'secondary_dominant', scaleMask: dom.scaleMask, energyLift: 0.05, harmonyStep: 3, tonalOp: { kind: 'tonicization', source: 'connector', relTarget: startRoot, targetMinor: startMinor, phase: 'dom_v', chainLen: 3, targetOffset: 1 }, reason: `段落连接器（重复尾整拍二五）：V/${seamTag} 推向下段起点 ${seamTag}` },
            resolveTarget: startRoot,
          };
        } else if (style === 0) {
          // Lo-Fi: spacious full-bar C9sus4 (root bass avoids E/F minor-9th rub!)
          plans[lastIdx] = {
            count: 1,
            c0: { dur, relRoot: domRoot, relBass: domRoot, qualityId: startMinor ? 'dom7sus4' : 'dom9sus4', roman: `V/${seamTag}`, fnLabel: '段落衔接柔和属悬留', category: 'secondary_dominant', scaleMask: SCALE_MIXOLYDIAN, energyLift: 0.04, harmonyStep: 3, tonalOp: { kind: 'tonicization', source: 'connector', relTarget: startRoot, targetMinor: startMinor, phase: 'dom_v', chainLen: 2, targetOffset: 1 }, reason: `段落连接器（重复尾整拍属化）：整小节柔和属悬留滑向下段起点 ${seamTag}` },
            resolveTarget: startRoot,
          };
        } else {
          // Pop / PianoSong: clean full-bar C7/E (preserves authored 3rd bass E -> F!)
          const keep3rd = cur.relBass === invBass || allows1stInvBass(true, domRoot, startIsRootPos, lastIdx > 0 ? effectiveBass(lastIdx - 1) : null, cur.relBass);
          const domBass = keep3rd && startIsRootPos ? invBass : domRoot;
          plans[lastIdx] = {
            count: 1,
            c0: { dur, relRoot: domRoot, relBass: domBass, qualityId: 'dom7', roman: domBass === invBass ? `V/${seamTag} (1转)` : `V/${seamTag}`, fnLabel: '段落整拍属化连接', category: 'secondary_dominant', scaleMask: startMinor ? SCALE_MIXOLYDIAN_B6 : SCALE_MIXOLYDIAN, energyLift: 0.04, harmonyStep: 3, tonalOp: { kind: 'tonicization', source: 'connector', relTarget: startRoot, targetMinor: startMinor, phase: 'dom_v', chainLen: 2, targetOffset: 1 }, reason: `段落连接器（重复尾整拍属化）：整小节转为纯净 ${domBass === invBass ? `V/${seamTag}(1转)` : `V/${seamTag}`} 从容拉入 ${seamTag}` },
            resolveTarget: startRoot,
          };
        }
      };

      if (seamTarget) {
        const isDomainTransition = !!seamOverride?.isDomainTransition;
        const nextIsOutro = !!seamOverride?.nextIsOutro;
        const naturalDiff = (startRoot - tailRoot + 12) % 12;
        const isNaturalGentleFlow =
          !isOrphanDom &&
          !isSameAsNext &&
          !isRepeatedTail &&
          !isDomainTransition &&
          (tailCat === 'diatonic' || tailCat === 'modal_interchange') &&
          (nextIsOutro || (style !== 1 && naturalDiff !== 6));
        const allowGentleAction =
          (!seamOverride?.introGentleOnly && !authoredColorEnding && !isNaturalGentleFlow) ||
          isOrphanDom ||
          isSameAsNext ||
          isDomainTransition;
        if (!alreadyConnects && allowGentleAction) {
          const dur = cur.durationBeats;
          const prevBarBass = lastIdx > 0 ? effectiveBass(lastIdx - 1) : null;
          if (isOrphanDom) {
            if (plans[lastIdx].count === 2 && plans[lastIdx].c0 && plans[lastIdx].c1) {
              const built = buildSeamConnectorDraft(plans[lastIdx].c1.dur, plans[lastIdx].c0.relBass);
              plans[lastIdx] = {
                ...plans[lastIdx],
                c1: built.draft,
                resolveTarget: built.target,
              };
            } else {
              const built = buildSeamConnectorDraft(dur, prevBarBass, cur.relBass);
              plans[lastIdx] = { count: 1, c0: built.draft, resolveTarget: built.target };
            }
          } else if (isRepeatedTailNatural5th) {
            applyRepeatedTailNatural5th(dur);
          } else if (isRepeatedTail && isSameAsNext) {
            const built = buildSeamConnectorDraft(dur, prevBarBass, cur.relBass);
            plans[lastIdx] = { count: 1, c0: built.draft, resolveTarget: built.target };
          } else if (plans[lastIdx].count === 0 && dur >= 3.0) {
            const sync = config.rhythmicDisplacement && style !== 4 && dur === 4.0 && rng() < 0.35;
            const firstDur = sync ? 2.5 : dur - 2.0;
            const built = buildSeamConnectorDraft(dur - firstDur, cur.relBass);
            plans[lastIdx] = {
              count: 2,
              c0: { dur: firstDur, relRoot: cur.relRoot, relBass: cur.relBass, qualityId: cur.qualityId, roman: cur.roman, fnLabel: cur.functionLabel, category: cur.category, scaleMask: cur.chordScaleIntervals ?? 0, energyLift: 0, reason: '', keepOriginal: true },
              c1: built.draft,
              resolveTarget: built.target,
            };
          } else if (isSameAsNext && plans[lastIdx].count === 1 && plans[lastIdx].c0 && dur >= 3.0) {
            const sync = config.rhythmicDisplacement && style !== 4 && dur === 4.0 && rng() < 0.35;
            const firstDur = sync ? 2.5 : dur - 2.0;
            const built = buildSeamConnectorDraft(dur - firstDur, plans[lastIdx].c0.relBass);
            plans[lastIdx] = {
              count: 2,
              c0: { ...plans[lastIdx].c0, dur: firstDur },
              c1: built.draft,
              resolveTarget: built.target,
            };
          } else if (isSameAsNext && plans[lastIdx].count === 0 && dur >= 2.0) {
            const built = buildSeamConnectorDraft(dur, prevBarBass, cur.relBass);
            plans[lastIdx] = { count: 1, c0: built.draft, resolveTarget: built.target };
          }
        }
      } else if (
        !alreadyConnects &&
        !cz.hasNativeTurnaround &&
        plans[lastIdx].count === 0 &&
        cur.durationBeats >= 3.0 &&
        cur.relRoot !== startRoot &&
        !protectTarget[lastIdx]
      ) {
        const dur = cur.durationBeats;
        if (isRepeatedTailNatural5th) {
          applyRepeatedTailNatural5th(dur);
        } else {
          const sync = config.rhythmicDisplacement && style !== 4 && dur === 4.0 && rng() < 0.35;
          const firstDur = sync ? 2.5 : dur - 2.0;
          const built = buildSeamConnectorDraft(dur - firstDur, cur.relBass);
          plans[lastIdx] = {
            count: 2,
            c0: { dur: firstDur, relRoot: cur.relRoot, relBass: cur.relBass, qualityId: cur.qualityId, roman: cur.roman, fnLabel: cur.functionLabel, category: cur.category, scaleMask: cur.chordScaleIntervals ?? 0, energyLift: 0, reason: '', keepOriginal: true },
            c1: built.draft,
            resolveTarget: built.target,
          };
        }
      }

      // Protect the previous resolution. Keep its destination on the downbeat
      // and fit the connector into the last half-bar, never rewrite lastIdx-1.
      const plan = plans[lastIdx];
      if (lastIdx > 0 && plan.count && plan.c0 && !plan.c0.keepOriginal && plan.c0.harmonyStep === 3) {
        const prev = plans[lastIdx - 1];
        const prevDraft = prev.count === 2 ? prev.c1 : prev.count ? prev.c0 : undefined;
        const ivs = prevDraft ? CHORD_QUALITY_REGISTRY[prevDraft.qualityId].intervals : base[lastIdx - 1].intervals;
        if (hasDominant7Intervals(ivs) || hasDom7SusIntervals(ivs) || prev.resolveTarget >= 0 ||
            prevDraft?.step2Module === 'M3_passing') {
          if (cur.durationBeats >= 4 && !beforeConnector.count && plan.count === 1) {
            plans[lastIdx] = { count: 2, resolveTarget: plan.resolveTarget,
              c0: { ...plan.c0, keepOriginal: true, dur: cur.durationBeats - 2 },
              c1: { ...plan.c0, dur: 2 } };
          } else {
            plans[lastIdx] = beforeConnector;
          }
        }
      }
    }
  }

  // =========================================================================
  // PASS 4: FINAL FIXED-POINT OBLIGATION VERIFICATION & MATERIALIZATION
  // =========================================================================
  enforceSectionBoundariesAndObligations();

  const out: ChordBlueprint[] = [];
  const materialize = (src: ChordBlueprint, d: L2ChordDraft): ChordBlueprint => {
    if (d.keepOriginal) {
      return { ...src, intervals: [...src.intervals], durationBeats: d.dur };
    }
    const bp = createChordBlueprint(
      src.cycleIndex,
      src.cycleLabel,
      d.dur,
      d.relRoot,
      d.relBass,
      d.qualityId,
      d.roman,
      d.fnLabel,
      d.category,
      d.reason,
      d.harmonyStep ?? 2
    );
    bp.step2Module = d.step2Module;
    bp.chordScaleIntervals = d.scaleMask;
    bp.tonalOp = d.tonalOp;
    if (bp.harmonyStep !== 3 && src.modalShiftSemitones) {
      bp.modalShiftSemitones = src.modalShiftSemitones;
      bp.modalDomainLabel = src.modalDomainLabel;
    }
    if (src.sectionEnergy !== undefined && src.sectionEnergy > 0) {
      bp.sectionEnergy = Math.min(1, src.sectionEnergy + d.energyLift);
    }
    return bp;
  };

  for (let i = 0; i < n; i++) {
    const p = plans[i];
    if (p.count === 0) {
      out.push({ ...base[i], intervals: [...base[i].intervals] });
    } else if (p.count === 1 && p.c0) {
      out.push(materialize(base[i], p.c0));
    } else if (p.count === 2 && p.c0 && p.c1) {
      out.push(materialize(base[i], p.c0));
      const tail = materialize(base[i], p.c1);
      if (tail.step2Module === 'M1_tonicize' && base[i + 1]?.modalShiftSemitones) {
        tail.modalShiftSemitones = base[i + 1].modalShiftSemitones;
        tail.modalDomainLabel = base[i + 1].modalDomainLabel;
      }
      out.push(tail);
    }
  }

  return out;
}

function sliceBeats(base: ChordBlueprint[], start: number, length: number) {
  let cursor = 0;
  const sliced: ChordBlueprint[] = [];
  for (const ch of base) {
    const end = cursor + ch.durationBeats;
    const durationBeats = Math.min(end, start + length) - Math.max(cursor, start);
    if (durationBeats > 0) sliced.push({ ...ch, durationBeats });
    cursor = end;
    if (cursor >= start + length) break;
  }
  return sliced;
}

function relativeChord(local: LocalChord, target: number, beats: number, bridge?: string) {
  const category = bridge ? bridgeCategory(local) : 'diatonic';
  const ch = createChordBlueprint(0, '', beats, (target + local.root) % 12, (target + local.bass) % 12,
    local.quality, local.roman, bridge ?? '段落和声', category, bridge && '连接器 · ' + bridge, bridge ? 3 : 1);
  ch.chordScaleIntervals = local.scale;
  return ch;
}

const MODAL_MAJOR_KEY_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const MODAL_MINOR_KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'] as const;

export function formatDomainTonic(pc: number, minor: boolean): string {
  const names = minor ? MODAL_MINOR_KEY_NAMES : MODAL_MAJOR_KEY_NAMES;
  return names[((pc % 12) + 12) % 12] + (minor ? ' 小调' : ' 大调');
}

export function formatModalDomainLabel(keyRootPc: number, shift: number, isMinor: boolean): string {
  const home = ((keyRootPc % 12) + 12) % 12;
  const s = ((shift % 12) + 12) % 12;
  if (s === 0) return '';
  const homeName = (isMinor ? MODAL_MINOR_KEY_NAMES : MODAL_MAJOR_KEY_NAMES)[home];
  const modeName = BORROW_MODES[+isMinor].find(m => m.shift === s)?.mode ?? 'Parallel';
  return `${homeName} ${modeName} → ${formatDomainTonic(home + s, isMinor)} (+${s})`;
}

/**
 * M2.2 乐句借用与 M2.3 段落借用共享调域表。
 * - 大调：同主音 Aeolian/Phrygian/Dorian → 关系大调 +3 / +8 / +10（权重 55% / 30% / 15%）
 * - 小调（12 - shift 镜像对称）：同主音 Ionian/Lydian/Mixolydian → 关系小调 +9 / +4 / +2（权重 55% / 25% / 20%）
 * - 可在 C 段第 5 小节进入，也可从 A2 延续至 C 段。
 */
function planSongModalInterchange(
  sections: SongSection[],
  style: GrooveStyleBankId,
  isMinor: boolean,
  seed: number,
  mask: number,
  keyRootPc: number
): void {
  const styleIdx = STYLE_TO_INDEX[style];
  if ((mask & HARMONY_L2_BORROW) === 0 || styleIdx === 0) return;

  const canBorrowDomain = (tpl: TemplateId): boolean =>
    classifyBlueprintsHarmonyTier(buildBaseBlueprints(tpl, 0), isMinor, 0) !== 'parallel_borrow';

  // Domain placement:
  // - A1 & B1 ALWAYS stay in Home Key so both Verse and First Chorus anchor the tonic cleanly.
  // - C (Bridge) is the primary home of M2.2/M2.3 borrowing across all forms.
  // - In 5-part standard form (A1-B1-A2-C-B2) where both A2 (after B1) and C have 0 parallel borrows,
  //   40% of eligible domain shifts enter in A2 (preserving Bar-1 Home Tonic) and sustain across C into final B2!
  let cIdx = -1;
  for (let i = 0; i < sections.length - 1; i++) {
    if (sections[i].profile === 'C' && canBorrowDomain(sections[i].template)) {
      cIdx = i;
      break;
    }
  }
  if (cIdx < 0) return;

  const a2Idx =
    cIdx >= 2 &&
    sections[cIdx - 1].profile === 'A2' &&
    sections[cIdx - 2].profile === 'B1' &&
    canBorrowDomain(sections[cIdx - 1].template)
      ? cIdx - 1
      : -1;

  const rng = createRng((seed ^ 0x4d344943) >>> 0);
  const probs = [0, 0.40, 0.45, 0.45, 0.55];
  if (rng() >= probs[styleIdx]) return;

  const useTwoPartArc = a2Idx >= 0 && rng() < 0.40;
  const shift = selectDomainShift(isMinor, rng());
  // Enter on the second four-bar phrase only on clean scores. Do not
  // transpose half of a written secondary cadence across the phrase cut.
  const bridge = sections[cIdx];
  const phrase = !useTwoPartArc && bridge.bars === 8 &&
    classifyTemplateHarmonyTier(bridge.template) === 'diatonic' && rng() < 0.25;
  const domainLabel = formatModalDomainLabel(keyRootPc, shift, isMinor);
  for (let i = useTwoPartArc ? a2Idx : cIdx; i <= cIdx; i++) {
    const section = sections[i];
    section.borrowScope = phrase ? BorrowScope.Phrase : BorrowScope.Section;
    if (phrase) section.modalPhraseStart = 5;
    section.modalShiftSemitones = shift;
    section.modalSustainFromPrev = useTwoPartArc && i === cIdx;
    section.modalDomainLabel = domainLabel;
  }
}

function assembleSongProgressionBlueprints(config: GeneratorConfig, mask: number) {
  const style = GROOVE_MODE_META[config.groove].bankGroove;
  const minor = config.songMinor ?? isMinorTemplate(config.template);
  const palette = buildSongPalette(style, minor, config.seed, config.songAssembly ?? 'auto',
    TEMPLATE_ORDER, id => TEMPLATE_META[id].bars, config);
  const opening = buildBaseBlueprints(palette.templateA, config.keyRootPc)[0];
  const sections = palette.sections;
  const rawBarSource: number[][] = [];
  const rawBarPedal: boolean[][] = [];

  // =========================================================================
  // STEP 1: POOL DRAW (纯原谱抽取 — 保留原谱固有色彩，不提前注入任何连接器!)
  // =========================================================================
  const raw = sections.map((sec, index) => {
    const full = buildBaseBlueprints(sec.template, config.keyRootPc);
    const bars = TEMPLATE_META[sec.template].bars;
    const hold = sec.profile === 'in_dom_hold';
    const recipe = sectionBars(sec.profile, palette.arc, hold ? isMinorQualityIntervals(opening.intervals) : minor, style);
    let tag: ChordBlueprint[] | undefined;
    if (sec.profile === 'out_tag_3x') {
      const tail = sliceBeats(full, (bars - 4) * 4, 16);
      for (let j = tail.length - 2; j >= 0; --j) {
        if (tail[j].relRoot === 2 && isMinorQualityIntervals(tail[j].intervals) &&
          tail[j + 1].relRoot === 7 && hasDominant7Intervals(tail[j + 1].intervals)) {
          tag = tail.slice(j, j + 2);
          break;
        }
      }
    }
    const sources: number[] = [];
    const pedals: boolean[] = [];
    const rows = recipe.map((row, b) => {
      pedals.push(!!row.pedal);
      if (tag && b < 3) {
        sources.push(-1);
        return tag.map(ch => ({ ...ch, durationBeats: 2, harmonyStep: 1 as const }));
      }
      let local = row.chords;
      if (sec.profile === 'out_half_strip' && b === 3 && full.at(-1)!.relRoot === 0) local = undefined;
      if (index === sections.length - 1 && palette.outro === 'none' && b === sec.bars - 1)
        local = sectionBars('out_button', palette.arc, minor, style)[0].chords;
      const srcBar = local ? -1 : ((row.source + bars) % bars);
      sources.push(srcBar);
      const cells = local ? local.map(ch => {
        const bp = relativeChord(ch, hold ? opening.relRoot : 0, 4 / local.length);
        if (hold) {
          bp.tonalOp = {
            kind: 'tonicization',
            source: 'authored',
            relTarget: opening.relRoot,
            targetMinor: isMinorQualityIntervals(opening.intervals),
            phase: 'dom_v',
            chainLen: 2,
            targetOffset: Math.max(1, sec.bars - b),
          };
        } else if (sec.profile === 'out_plagal_cadence' && b === 1) {
          bp.tonalOp = { kind: 'local_color', color: 'borrowed_chord', source: 'authored' };
        }
        return bp;
      })
        : sliceBeats(full, srcBar * 4, 4);
      if (row.pedal) for (const ch of cells) { ch.relBass = 0; ch.fixedBassPc = undefined; }
      return cells;
    });
    rawBarSource.push(sources);
    rawBarPedal.push(pedals);
    return rows;
  });

  // Plan M2.2/M2.3 borrowing (domain-level shift + Return vs Sustain across Parts) BEFORE Step 3 targets are resolved
  planSongModalInterchange(sections, style, minor, config.seed, mask, config.keyRootPc);
  const secShifts = sections.map(sec => sec.modalShiftSemitones ?? 0);
  const secKeepBar1 = sections.map((sec, idx) => {
    const sh = secShifts[idx];
    if (sh === 0 || sec.modalSustainFromPrev || sec.borrowScope === BorrowScope.Phrase) return false;
    const firstCh = raw[idx]?.[0]?.[0];
    if (!firstCh) return false;
    const effBass =
      firstCh.fixedBassPc !== undefined
        ? ((firstCh.fixedBassPc - config.keyRootPc) % 12 + 12) % 12
        : firstCh.relBass;
    return (
      firstCh.relRoot === 0 &&
      effBass === 0 &&
      firstCh.category === 'diatonic' &&
      !hasDominant7Intervals(firstCh.intervals)
    );
  });
  const secEntryShifts = sections.map((_, idx) => (secKeepBar1[idx] || sections[idx].borrowScope === BorrowScope.Phrase ? 0 : secShifts[idx]));

  const blueprints: ChordBlueprint[] = [];
  for (const [i, sec] of sections.entries()) {
    // Section i+1's opening chord (shifted if section i+1 enters shifted without keeping Bar-1 tonic!)
    const next = raw[i + 1]?.[0][0];
    const nextEntryShift = i + 1 < sections.length ? secEntryShifts[i + 1] : 0;
    const nextRawBass = next
      ? (next.fixedBassPc !== undefined
          ? ((next.fixedBassPc - config.keyRootPc) % 12 + 12) % 12
          : next.relBass)
      : 0;
    const target = next && {
      relRoot: (next.relRoot + nextEntryShift) % 12,
      relBass: (nextRawBass + nextEntryShift) % 12,
      isMinor: isMinorQualityIntervals(next.intervals),
      isDom7: hasDominant7Intervals(next.intervals),
    };
    const seed = (config.seed ^ Math.imul(i + 1, 0x9e3779b9)) >>> 0;

    // Repair secondary dominants orphaned purely by Step-1 intro/outro bar slicing (before Step 2 runs)
    const tplBars = TEMPLATE_META[sec.template].bars;
    const sources = rawBarSource[i];
    const pedals = rawBarPedal[i];
    for (let b = 0; b < sec.bars; b++) {
      const prevBar = raw[i][b];
      if (!prevBar.length || sources[b] < 0) continue;
      const head = b + 1 < sec.bars ? raw[i][b + 1][0] : (sec.profile === 'in_vamp_2x' ? next : undefined);
      const broken = b + 1 < sec.bars
        ? (sources[b + 1] < 0 || sources[b + 1] !== (sources[b] + 1) % tplBars)
        : (sec.profile === 'in_vamp_2x' && !!next);
      if (!broken || !head) continue;
      const tail = prevBar[prevBar.length - 1];
      if (tail.category !== 'secondary_dominant' || !hasDominant7Intervals(tail.intervals)) continue;
      const resolves = head.relRoot === (tail.relRoot + 5) % 12 ||
        head.relRoot === (tail.relRoot + 11) % 12 || head.relRoot === tail.relRoot;
      if (resolves) continue;
      if (prevBar.length >= 2) {
        prevBar[prevBar.length - 2].durationBeats += tail.durationBeats;
        prevBar.pop();
      } else {
        const headMinor = isMinorQualityIntervals(head.intervals);
        const domRoot = (head.relRoot + 7) % 12;
        const dom = styleDomChoice(STYLE_TO_INDEX[style], headMinor, false, minor);
        const prevBarBass = b > 0 && raw[i][b - 1].length > 0 ? raw[i][b - 1][raw[i][b - 1].length - 1].relBass : null;
        const use1stInv = !pedals[b] && allows1stInvBass(dom.use1stInv, domRoot, head.relBass === head.relRoot, prevBarBass, tail.relBass);
        const domBass = pedals[b] ? 0 : (use1stInv ? (domRoot + 4) % 12 : domRoot);
        const tgtLabel = targetRomanLabel(head.relRoot, headMinor);
        const isSecSeam = b + 1 === sec.bars;
        const rep = createChordBlueprint(
          0, tail.cycleLabel, tail.durationBeats, domRoot, domBass, dom.qualityId,
          use1stInv ? `V/${tgtLabel} (1转)` : `V/${tgtLabel}`,
          isSecSeam ? '段落衔接属和弦' : '前奏循环重定向',
          'secondary_dominant',
          isSecSeam ? `段落连接器 · 重定向至下段首和弦 ${tgtLabel}` : `原谱截取重定向至下小节 ${tgtLabel}`,
          isSecSeam ? 3 : 1
        );
        rep.chordScaleIntervals = dom.scaleMask;
        rep.tonalOp = {
          kind: 'tonicization',
          source: isSecSeam ? 'connector' : 'authored',
          relTarget: head.relRoot,
          targetMinor: headMinor,
          phase: 'dom_v',
          chainLen: 2,
          targetOffset: 1,
        };
        prevBar[0] = rep;
      }
    }

    // Flatten PURE Step-1 section chords (never poisoned by buildup bridge!)
    const step1Flat = raw[i].flatMap((row, b) =>
      row.map(ch => ({
        ...ch,
        cycleIndex: i,
        cycleLabel: sec.label,
        harmonyStep: ch.harmonyStep ?? (1 as const),
        sectionEnergy: sec.directives[b].energy,
      }))
    );

    // =========================================================================
    // STEP 2 · M2.2 / M2.3 (保留一级开头或整段/延续切换至同主音关系调域)
    // Keep original `category` until after Step 3A so analyzeCleanZone doesn't suppress return connectors!
    // =========================================================================
    const modalShift = secShifts[i];
    if (modalShift > 0) {
      const startIdx = sec.modalPhraseStart ? raw[i].slice(0, 4).flat().length : secKeepBar1[i] ? 1 : 0;
      const domainLabel = sec.modalDomainLabel ?? formatModalDomainLabel(config.keyRootPc, modalShift, minor);
      for (let k = startIdx; k < step1Flat.length; k++) {
        const ch = step1Flat[k];
        // Shift the domain, not the chord's role inside it. Explicit scales are
        // root-relative. Leave missing scales open until the landing is known.
        const origBass =
          ch.fixedBassPc !== undefined
            ? ((ch.fixedBassPc - config.keyRootPc) % 12 + 12) % 12
            : ch.relBass;
        ch.relRoot = (ch.relRoot + modalShift) % 12;
        ch.relBass = (origBass + modalShift) % 12;
        ch.fixedBassPc = undefined;
        ch.modalShiftSemitones = modalShift;
        ch.modalDomainLabel = domainLabel;
        if (ch.authoredTag) ch.authoredTag = shiftAuthoredTag(ch.authoredTag, modalShift);
        if (ch.tonalOp && ch.tonalOp.kind === 'tonicization') {
          ch.tonalOp = { ...ch.tonalOp, relTarget: (ch.tonalOp.relTarget + modalShift) % 12 };
        }
        ch.harmonyStep = 2;
        ch.step2Module = 'M2_borrow';
        const label = BORROW_LABEL[sec.borrowScope!];
        if (ch.category === 'diatonic') ch.functionLabel = label;
        const entry = sec.modalSustainFromPrev ? '延续上段' : secKeepBar1[i] ? '保留一级后切换'
          : sec.borrowScope === BorrowScope.Phrase ? '后四小节' : '整段切换';
        ch.mutationReason = `${label} · ${entry} · ${domainLabel}`;
      }
    }

    // =========================================================================
    // STEP 2 -> STEP 3A/B/C: Step 2 Borrow/Tonicize FIRST, then gentle/intra Connectors!
    // A domain shift blocks a second borrow, while allowing in-domain M1 and M3.
    // =========================================================================
    const isGentleIntro =
      sec.slotRef === 'intro' &&
      sec.seam === 'gentle' &&
      sec.profile !== 'in_dom_hold' &&
      sec.profile !== 'in_vamp_pedal';
    const secMask =
      sec.slotRef === 'outro'
        ? 0
        : sec.slotRef === 'intro'
          ? (isGentleIntro ? (mask & HARMONY_L2_CONNECTOR) : 0)
          : sec.profile === 'A1'
            ? (mask & HARMONY_L2_CONNECTOR)
            : mask;
    let secChords = applyUnifiedLayer2Harmony(step1Flat, config, createRng(seed), secMask, {
      isMinorOverride: minor,
      nextSectionTarget: target ?? null,
      seam: sec.seam,
      introGentleOnly: isGentleIntro,
      seamOnly: isGentleIntro || sec.profile === 'A1',
      isDomainTransition: modalShift !== nextEntryShift,
      nextIsOutro: i + 1 < sections.length && sections[i + 1].slotRef === 'outro',
    });

    // =========================================================================
    // STEP 3D: FINAL CROSS-SECTION BUILDUP BRIDGE (严格最后一步，在 Step 2 之后落笔!)
    // =========================================================================
    if (sec.seam === 'buildup' && target && (mask & HARMONY_L2_CONNECTOR)) {
      const rng = arrangementRng(seed ^ 0x5345414d);
      const choices = bridgeChoices(style, target.relRoot, targetFamily(next.intervals));
      const chosen = choices[Math.floor(rng() * choices.length)];
      // A vamp may already end in a redirected V. A dim bridge would leave V without its target.
      const tail = secChords.at(-1);
      const id = chosen === 'dim' && tail?.harmonyStep === 3 && tail.category === 'secondary_dominant'
        ? 'classic' : chosen;
      const pair = bridgePair(id, style, target.isMinor);
      sec.bridge = BRIDGE_LABELS[id];
      const lastBar = sec.bars - 1;
      sec.directives[lastBar].bridgeBar = true;
      const secTotalBeats = sec.bars * 4;
      const cutBeat = secTotalBeats - 4;

      const headChords = sliceBeats(secChords, 0, cutBeat);
      const lastBarStep1 = sliceBeats(secChords, cutBeat, 4);
      const prevTail = headChords.at(-1);
      const keepLanding = prevTail && (hasDominant7Intervals(prevTail.intervals) || hasDom7SusIntervals(prevTail.intervals));
      let bridgeOffset = 0;
      const bridgeOp = (half: number): RuntimeTonalOpTag | undefined => {
        if (id === 'epic') return { kind: 'local_color', color: 'aeolian_cadence', source: 'connector' };
        if (id === 'backdoor') return { kind: 'local_color', color: 'backdoor_cadence', source: 'connector' };
        if (id === 'plagal') return half === 1 ? { kind: 'local_color', color: 'borrowed_chord', source: 'connector' } : undefined;
        if (id === 'dim') return half === 1 ? { kind: 'local_color', color: 'passing_chromatic', source: 'connector' } : undefined;
        if (id === 'dom_pedal') {
          return half === 1
            ? { kind: 'tonicization', source: 'connector', relTarget: target.relRoot, targetMinor: target.isMinor, phase: 'dom_v', chainLen: 2, targetOffset: 1 }
            : undefined;
        }
        if (id === 'sub') {
          if (target.isMinor) {
            return half === 1 ? { kind: 'local_color', color: 'borrowed_chord', source: 'connector' } : undefined;
          }
          if (half === 0) {
            return { kind: 'tonicization', source: 'connector', relTarget: target.relRoot, targetMinor: target.isMinor, phase: 'prep_ii', chainLen: 3, targetOffset: 2 };
          }
          return { kind: 'tonicization', source: 'connector', relTarget: target.relRoot, targetMinor: target.isMinor, phase: 'sub_v', chainLen: keepLanding ? 2 : 3, targetOffset: 1 };
        }
        // id === 'classic'
        const hasIi = style === 'boombap' || style === 'jazz';
        if (half === 0) {
          return hasIi
            ? { kind: 'tonicization', source: 'connector', relTarget: target.relRoot, targetMinor: target.isMinor, phase: 'prep_ii', chainLen: 3, targetOffset: 2 }
            : { kind: 'tonicization', source: 'connector', relTarget: target.relRoot, targetMinor: target.isMinor, phase: 'dom_v', chainLen: 2, targetOffset: 2 };
        }
        return { kind: 'tonicization', source: 'connector', relTarget: target.relRoot, targetMinor: target.isMinor, phase: 'dom_v', chainLen: hasIi && !keepLanding ? 3 : 2, targetOffset: 1 };
      };
      const bridgeChords = pair.flatMap((ch, half) => {
        const piece = ch && !(half === 0 && keepLanding)
          ? [Object.assign(relativeChord(ch, target.relRoot, 2, sec.bridge), { tonalOp: bridgeOp(half) })]
          : sliceBeats(lastBarStep1, half * 2, 2);
        return piece.map(item => {
          const lift = bridgeOffset >= 2 ? 0.12 : 0.08;
          bridgeOffset += item.durationBeats;
          return {
            ...item,
            cycleIndex: i,
            cycleLabel: sec.label,
            sectionEnergy: Math.min(1, sec.directives[lastBar].energy + lift),
          };
        });
      });

      if (['boombap', 'pop', 'rnb'].includes(style) && !['fill_in', 'tacet'].includes(sec.directives[lastBar].drum) && rng() < 0.35) {
        sec.directives[lastBar].drum = 'drum_drop';
        sec.directives[lastBar].fill = 0;
      }

      secChords = [...headChords, ...bridgeChords];
    }

    // A connector may anticipate the next domain. Keep it out of the current section's scope.
    sec.borrowScope ??= secChords.some(ch => ch.step2Module === 'M2_borrow') ? BorrowScope.Local : BorrowScope.None;
    if (modalShift > 0 || nextEntryShift > 0) {
      const nextDomLabel = i + 1 < sections.length ? sections[i + 1].modalDomainLabel : undefined;
      for (const ch of secChords) {
        if (ch.modalShiftSemitones) {
          ch.borrowScope = sec.borrowScope;
        }
        if (ch.harmonyStep === 3 && nextEntryShift > 0) {
          ch.borrowScope = sections[i + 1].borrowScope;
          ch.modalShiftSemitones = nextEntryShift;
          ch.modalDomainLabel = nextDomLabel;
        }
      }
    }

    blueprints.push(...secChords);
  }
  return { blueprints, palette };
}

// --- Unified Drum-Anchored Groove Contract (10 Grooves x 20 Textures) & BPM/16th-Swing Alignment ---

/**
 * Perceptual 16th-note swing guard across wide BPM ranges:
 * Within nominal groove speeds (<= 116 BPM) the exact audited swingRatio is preserved.
 * Above 116 BPM on 16th-note swung grids, excess swing above 0.50 is smoothly compressed
 * so trailing 16th subdivisions ('a' / step 3,7,11,15) never collapse or sound rushed.
 */
export function resolveBpmAlignedSwingRatio(
  contract: GrooveContract,
  tempoBpm?: number
): number {
  if (tempoBpm === undefined || !Number.isFinite(tempoBpm)) {
    return contract.swingRatio;
  }
  const safeBpm = Math.max(40, Math.min(200, tempoBpm));
  if (contract.grid === 'sixteenth' && contract.swingRatio > 0.5 && safeBpm > 116) {
    const excess = contract.swingRatio - 0.5;
    const compressFactor = Math.max(0.45, 1 - (safeBpm - 116) * 0.012);
    return Math.round((0.5 + excess * compressFactor) * 10000) / 10000;
  }
  if (contract.grid === 'eighth' && contract.swingRatio > 0.6 && safeBpm > 116) {
    // Fast jazz/swing tempos naturally tighten triplet ratio (0.667 -> ~0.60 by 140 BPM)
    const excess = contract.swingRatio - 0.5;
    const compressFactor = Math.max(0.60, 1 - (safeBpm - 116) * 0.014);
    return Math.round((0.5 + excess * compressFactor) * 10000) / 10000;
  }
  return contract.swingRatio;
}

/**
 * Resolves BPM-compensated micro-timing pocket offsets so Piano COMP RH, Bass, and Drum Snare
 * stay perceptually locked across slow (45-64 BPM) and fast (116-160 BPM) tempos without flams.
 * At nominal groove BPMs (68-116 BPM), beat offsets stay exact to the audited contract values.
 */
export function resolveBpmAlignedPocketOffsets(
  contract: GrooveContract,
  tempoBpm: number
): BpmAlignedPocketMetrics {
  const safeBpm = Math.max(40, Math.min(200, tempoBpm));
  const msPerBeat = 60000 / safeBpm;
  const effectiveSwingRatio = resolveBpmAlignedSwingRatio(contract, safeBpm);

  const clampSignedMs = (beats: number, maxAbsMs: number) => {
    const rawMs = beats * msPerBeat;
    return Math.max(-maxAbsMs, Math.min(maxAbsMs, rawMs));
  };

  const rawSnare = contract.snareBackbeatLaybackBeats ?? 0;
  const rawHat = contract.hatOffsetBeats ?? 0;
  const rhLaybackMs = clampSignedMs(contract.rhLaybackBeats, 28);
  const snareLaybackMs = clampSignedMs(rawSnare, 18);
  const hatOffsetMs = clampSignedMs(rawHat, 22);
  const bassPocketMs = clampSignedMs(contract.bassPocketOffsetBeats, 12);

  return {
    tempoBpm: safeBpm,
    effectiveSwingRatio,
    rhLaybackBeats: Math.round((rhLaybackMs / msPerBeat) * 10000) / 10000,
    snareLaybackBeats: Math.round((snareLaybackMs / msPerBeat) * 10000) / 10000,
    hatOffsetBeats: Math.round((hatOffsetMs / msPerBeat) * 10000) / 10000,
    bassPocketOffsetBeats: Math.round((bassPocketMs / msPerBeat) * 10000) / 10000,
    rhLaybackMs: Math.round(rhLaybackMs * 100) / 100,
    snareLaybackMs: Math.round(snareLaybackMs * 100) / 100,
    hatOffsetMs: Math.round(hatOffsetMs * 100) / 100,
    bassPocketMs: Math.round(bassPocketMs * 100) / 100,
  };
}

/**
 * AFE GrooveContract 2.0 maps each half of an eighth or sixteenth pair linearly,
 * then adds role-specific pocket.
 */
export function warpBeatByGrooveContract(
  straightRelBeat: number,
  handOrRole: RhythmAlignmentRole,
  contract: GrooveContract,
  applyLayback = true,
  tempoBpm?: number
): number {
  const wholeBeat = Math.floor(straightRelBeat + 1e-9);
  const frac = straightRelBeat - wholeBeat;
  let warpedFrac = frac;
  const effectiveSwing = resolveBpmAlignedSwingRatio(contract, tempoBpm);

  if (contract.grid === 'eighth') {
    const r = effectiveSwing;
    if (frac <= 0.5) {
      warpedFrac = (frac / 0.5) * r;
    } else {
      warpedFrac = r + ((frac - 0.5) / 0.5) * (1 - r);
    }
  } else if (contract.grid === 'sixteenth') {
    const cell = Math.floor(frac / 0.5); // 0 or 1
    const sub = frac - cell * 0.5; // 0..0.5
    const halfSwing = 0.5 * effectiveSwing;
    const warpedSub =
      sub <= 0.25
        ? (sub / 0.25) * halfSwing
        : halfSwing + ((sub - 0.25) / 0.25) * (0.5 - halfSwing);
    warpedFrac = cell * 0.5 + warpedSub;
  }

  let pocketOffset = 0;
  if (applyLayback) {
    const pocket = tempoBpm !== undefined && Number.isFinite(tempoBpm)
      ? resolveBpmAlignedPocketOffsets(contract, tempoBpm) : undefined;
    const snare = pocket?.snareLaybackBeats ?? contract.snareBackbeatLaybackBeats ?? 0;
    if (handOrRole === 'RH') pocketOffset = pocket?.rhLaybackBeats ?? contract.rhLaybackBeats;
    else if (handOrRole === 'BASS') pocketOffset = pocket?.bassPocketOffsetBeats ?? contract.bassPocketOffsetBeats;
    else if (handOrRole === 'DRUM_SNARE') pocketOffset = snare;
    else if (handOrRole === 'DRUM_HAT') pocketOffset = pocket?.hatOffsetBeats ?? contract.hatOffsetBeats ?? 0;
    else if (handOrRole === 'DRUM_GHOST') pocketOffset = snare * 0.5;
  }

  return Math.max(0, Math.round((wholeBeat + warpedFrac + pocketOffset) * 10000) / 10000);
}

type HarmonyWrite = Pick<ChordBlueprint, 'authoredTag' | 'tonalOp' | 'modalShiftSemitones' |
  'borrowScope' | 'writtenResolution' | 'writtenBorrowedFrom'>;

/**
 * Stamp AFE Contract 1 downstream stickers onto every finalized chord slot:
 *   - tsdFunction ('T'|'S'|'D'), mustResolve, localTonalCenterPc, appliedLength (0|2|3),
 *     appliedTargetMinor, borrowedSource, borrowedFrom.
 * Mirrors AFE `publish_applied_cadences()` and C17 `stamp_harmony_contract_stickers_c()`.
 */
export function stampHarmonyContractStickers(
  chords: ChordEvent[],
  keyRootPc: number,
  isMinor: boolean,
  isAssembledSong: boolean,
  written?: readonly HarmonyWrite[]
): void {
  const n = chords.length;
  for (let i = 0; i < n; i++) {
    const ch = chords[i];
    ch.compGuide = undefined;
    ch.bassDirection = undefined;
    const shift = ((ch.modalShiftSemitones ?? 0) % 12 + 12) % 12;
    const domainPc = ((keyRootPc + shift) % 12 + 12) % 12;
    const rel = ((ch.rootPc - domainPc) % 12 + 12) % 12;
    const next = i + 1 < n ? chords[i + 1] : !isAssembledSong && n > 1 ? chords[0] : undefined;
    const isDom7 = hasDominant7Intervals(ch.intervals);
    const isDim7 = isDim7Intervals(ch.intervals);
    const isMin = isMinorQualityIntervals(ch.intervals);
    const resolves5 = !!next && (ch.rootPc + 5) % 12 === next.rootPc && !isDimIntervals(next.intervals);
    // Semitone approaches to half-diminished targets are chromatic connectors, never V/X chains.
    const resolvesSub = !!next && (ch.rootPc + 11) % 12 === next.rootPc;
    const dominant = isDom7 || (!isMin && hasDom7SusIntervals(ch.intervals));
    // Authored Blues I7 → IV7 and Dorian IV7 → bVII are local functions,
    // even though the root movement also fits a secondary dominant.
    const tag = written?.[i]?.tonalOp ?? written?.[i]?.authoredTag;
    const scriptedDominant = ch.category === 'diatonic' && dominant && resolves5 && next?.rootPc !== domainPc &&
      tag?.kind !== 'local_color' && tag?.kind !== 'mode_shift';

    let tsd: HarmonyTsdFunction;
    if (!isMinor) {
      tsd = rel === 0 || rel === 4 || rel === 9 ? 'T' : rel === 7 || rel === 11 ? 'D' : 'S';
    } else {
      tsd = rel === 0 || rel === 3 ? 'T' : rel === 7 || rel === 10 || rel === 11 ? 'D' : 'S';
    }

    let mustResolve = false;
    let localCenter: number | undefined = undefined;
    let appliedLength: 0 | 2 | 3 = 0;
    let borrowedSource: HarmonyBorrowedSource = 'none';
    let borrowedFrom: string | undefined = undefined;

    if ((ch.category === 'secondary_dominant' && dominant) || scriptedDominant) {
      tsd = 'D';
      if (resolves5 && next) {
        borrowedSource = 'secondary_dominant';
        localCenter = next.rootPc;
        mustResolve = true;
        appliedLength = 2;
        borrowedFrom = ch.roman;
      } else if (resolvesSub && next) {
        borrowedSource = 'chromatic_color';
        localCenter = next.rootPc;
        mustResolve = true;
        appliedLength = 0;
        borrowedFrom = 'tritone substitution';
      } else {
        borrowedSource = 'chromatic_color';
        borrowedFrom = ch.roman;
      }
    } else if (ch.category === 'modal_interchange') {
      if (!isMinor && rel === 10 && isDom7) {
        tsd = 'D';
        borrowedSource = 'backdoor_dominant';
        borrowedFrom = 'parallel minor bVII';
        mustResolve = !!next && next.rootPc === domainPc;
      } else if (isMinor && rel === 1 && isDom7) {
        tsd = 'D';
        borrowedSource = 'chromatic_color';
        borrowedFrom = 'tritone substitution of V';
        mustResolve = !!next && next.rootPc === domainPc;
        if (mustResolve) localCenter = domainPc;
      } else if (isMinor && rel === 7 && isDom7) {
        tsd = 'D';
        borrowedSource = 'modal_interchange';
        borrowedFrom = 'harmonic minor V';
        mustResolve = !!next && next.rootPc === domainPc;
      } else if (!isMinor && rel === 7 && isDom7) {
        tsd = 'D';
        borrowedSource = 'modal_interchange';
        borrowedFrom = 'parallel minor V';
        mustResolve = !!next && next.rootPc === domainPc;
      } else {
        borrowedSource = 'modal_interchange';
        tsd = rel === 0 ? 'T' : rel === 10 || rel === 7 ? 'D' : 'S';
        if (!isMinor) {
          borrowedFrom =
            rel === 5 ? 'parallel minor iv'
              : rel === 2 ? 'parallel minor ii'
                : rel === 8 ? 'parallel minor bVI'
                  : rel === 10 ? 'parallel minor bVII'
                    : rel === 3 ? 'parallel minor bIII'
                      : rel === 1 ? 'phrygian bII'
                        : 'parallel minor';
        } else {
          borrowedFrom =
            rel === 5 && !isMin ? (hasIntervalMod12(ch.intervals, 10) ? 'dorian IV' : 'parallel major IV')
              : rel === 1 ? 'phrygian bII'
                : rel === 0 ? (isMin ? 'dorian i' : 'parallel major I')
                  : rel === 8 ? 'lydian bVI'
                    : 'parallel major';
        }
      }
    } else if (ch.category === 'passing_chromatic') {
      if (isDim7) {
        tsd = 'D';
        borrowedSource = 'chromatic_color';
        mustResolve = !!next && (next.rootPc - ch.rootPc + 12) % 12 === 1;
        borrowedFrom = 'passing dim7';
      } else if (ch.roman.startsWith('ii/')) {
        tsd = 'S';
        borrowedSource = 'chromatic_color';
        borrowedFrom = ch.roman;
      } else {
        borrowedSource = 'chromatic_color';
        borrowedFrom = 'chromatic passing';
      }
    } else {
      borrowedSource = 'none';
      mustResolve = rel === 7 && isDom7 && !!next && next.rootPc === domainPc;
    }

    // A repeat, suspended V or deceptive cadence can carry an explicit obligation.
    // Compare in the active domain after all slicing, transposition and seam edits.
    const intent = written?.[i]?.writtenResolution;
    if (intent && next && next.rootPc === (domainPc + intent.nextRoot) % 12 &&
        next.qualityId === intent.nextQuality) {
      mustResolve ||= intent.mustResolve;
      // A direct ii/X → X has a target but no V. Only pass 2 may publish a full ii–V.
      if (intent.targetRoot === intent.nextRoot) localCenter = next.rootPc;
    }
    if (ch.step2Module === 'M1_tonicize' && ch.category === 'diatonic' && mustResolve) localCenter = domainPc;
    ch.tonalDomainPc = domainPc;
    ch.tsdFunction = tsd;
    ch.mustResolve = mustResolve;
    ch.localTonalCenterPc = localCenter;
    ch.appliedLength = appliedLength;
    ch.appliedTargetMinor = !!next && localCenter === next.rootPc && isMinorQualityIntervals(next.intervals);
    ch.borrowedSource = borrowedSource;
    ch.borrowedFrom = written?.[i]?.writtenBorrowedFrom ?? borrowedFrom;
  }

  // Hints are derived only from surviving, adjacent events after the seam is final.
  for (let i = 1; i + 1 < n; ++i) {
    const a = chords[i - 1], c = chords[i], b = chords[i + 1];
    if (a.cycleIndex !== c.cycleIndex || c.cycleIndex !== b.cycleIndex) continue;
    if (c.step2Module === 'M3_passing') c.bassDirection = isDim7Intervals(c.intervals) ? 1 : -1;
    if (isMinor || c.borrowScope !== BorrowScope.Local || b.rootPc !== keyRootPc ||
        !hasIntervalMod12(b.intervals, 7)) continue;
    const root = (c.rootPc + 12 - keyRootPc) % 12;
    if (root === 5 && a.rootPc === c.rootPc && hasIntervalMod12(a.intervals, 4) &&
        isMinorQualityIntervals(c.intervals)) {
      a.compGuide = 4;
      c.compGuide = 0x10 | 3;
    } else if (root === 7 && a.qualityId === 'm7b5' && hasIntervalMod12(c.intervals, 1)) {
      a.compGuide = 6;
      c.compGuide = 1;
    } else continue;
    b.compGuide = 0x10 | 7;
  }

  // Project verified departures before H44 or any renderer reads Contract 1.
  // An extended V may carry a duty on both slots. Only the final V publishes
  // an adjacent destination. A tritone substitute never gets an applied length.
  const contexts = buildScoreTonalContexts(chords, keyRootPc, isMinor, isAssembledSong,
    written?.map(bp => ({ authoredTag: bp.authoredTag, opTag: bp.tonalOp,
      modalShiftSemitones: bp.modalShiftSemitones, borrowScope: bp.borrowScope })));
  for (let i = 0; i < n; i++) {
    const ch = chords[i], ctx = contexts[i];
    ch.tonalContext = ctx;
    const t = activeTonicization(ctx);
    const nextIndex = i + 1 < n ? i + 1 : !isAssembledSong && n > 1 ? 0 : -1;
    const next = chords[nextIndex];
    if (t) {
      ch.tsdFunction = t.phase === 'prep_ii' ? 'S' : 'D';
      ch.mustResolve = true;
      if (t.phase !== 'prep_ii' && t.endSlot === nextIndex) {
        ch.localTonalCenterPc = t.tonicPc;
        ch.appliedTargetMinor = t.targetQuality === 'minor';
        ch.appliedLength = t.phase === 'dom_v' ? t.chainLen : 0;
        ch.borrowedSource = t.phase === 'dom_v' ? 'secondary_dominant' : 'chromatic_color';
        ch.borrowedFrom = written?.[i]?.writtenBorrowedFrom ??
          (t.phase === 'dom_v' ? ch.roman : 'tritone substitution');
      }
    } else if (next && ch.harmonyStep === 3) {
      if (ctx.localColor === 'backdoor_cadence' && hasDominant7Intervals(ch.intervals) &&
          next.rootPc === (ch.rootPc + 2) % 12) {
        ch.tsdFunction = 'D';
        ch.mustResolve = true;
        ch.borrowedSource = 'backdoor_dominant';
        ch.borrowedFrom = 'parallel minor bVII';
      } else if (hasDom7SusIntervals(ch.intervals) && !isMinorQualityIntervals(ch.intervals) &&
          next.rootPc === (ch.rootPc + 5) % 12 && !isDimIntervals(next.intervals)) {
        ch.tsdFunction = 'D';
        ch.mustResolve = true;
      }
    }
  }

  // Home/domain cadences have no tonicization layer. Only those need the
  // adjacent ii inference. A verified V already knows whether its ii survived.
  for (let i = 0; i < n; i++) {
    const v = chords[i];
    if (!v.appliedLength || v.localTonalCenterPc === undefined) continue;
    // Wrap only for an explicitly verified ii at the end of a looping template.
    if (i === 0 && (isAssembledSong || v.appliedLength !== 3)) continue;
    const prev = chords[i === 0 ? n - 1 : i - 1];
    if (prev.cycleIndex !== v.cycleIndex) continue;
    const tgt = v.localTonalCenterPc;
    const isIiRoot = prev.rootPc === (tgt + 2) % 12;
    const isIiQual = isMinorQualityIntervals(prev.intervals) && !isDim7Intervals(prev.intervals);
    const promote = contexts[i].departure ? v.appliedLength === 3 :
      isIiRoot && isIiQual && (prev.borrowedSource === 'none' ||
        (prev.category === 'passing_chromatic' && /^ii(?:ø|\/|$)/.test(prev.roman)));
    if (promote) {
      v.appliedLength = 3;
      prev.borrowedSource = 'secondary_ii_v';
      prev.localTonalCenterPc = tgt;
      prev.appliedTargetMinor = v.appliedTargetMinor;
      prev.tsdFunction = 'S';
      prev.mustResolve = true;
      prev.borrowedFrom = prev.roman;
    }
  }
}

/** Finalize newly assembled chords once, before any voice sees them. Both the
 * song generator and the hand-written harmony lab use this same boundary. */
export function finalizeHarmonyScore(
  score: ChordEvent[], keyRootPc: number, minor: boolean, assembledSong: boolean,
  written?: readonly HarmonyWrite[]
): number[] {
  stampHarmonyContractStickers(score, keyRootPc, minor, assembledSong, written);
  return score.map(chord => {
    const kb = resolveChordKbContract(chord, keyRootPc, minor);
    chord.chordScaleIntervals = kb.relativeScaleMask;
    return kb.avoid;
  });
}

/** All decisions refer to written or straight beats. */
export function createArrangementPlan(config: GeneratorConfig) {
  config = Object.freeze({ ...config });
  const assembledSong = isAssembledSongMode(config.songAssembly);
  const effectiveL2Mask = resolveEffectiveL2Mask(config);
  const originalH44 = !assembledSong && isH44Template(config.template);
  const authoredForm = !assembledSong && isSongForm(config.template);

  let mutated: ChordBlueprint[];
  let songPalette: SongPalette | undefined;
  if (assembledSong) {
    const assembled = assembleSongProgressionBlueprints(config, effectiveL2Mask);
    mutated = assembled.blueprints;
    songPalette = assembled.palette;
  } else {
    const rng = createRng(config.seed);
    const base = buildBaseBlueprints(config.template, config.keyRootPc);
    mutated =
      effectiveL2Mask === 0
        ? base
        : applyUnifiedLayer2Harmony(base, config, rng, effectiveL2Mask);
  }

  const score: ChordEvent[] = [];

  const directives = songPalette?.sections.flatMap(sec => sec.directives);
  let currentBeat = 0;
  mutated.forEach((bp, idx) => {
    const rootPc = ((config.keyRootPc + bp.relRoot) % 12 + 12) % 12;
    const bassPc = ((config.keyRootPc + bp.relBass) % 12 + 12) % 12;
    const symbol = formatChordSymbol(
      config.keyRootPc,
      bp.relRoot,
      bp.relBass,
      bp.qualitySuffix
    );

    const simpleTexture = config.textureComplexity === 'simple';
    const chord: ChordEvent = {
      id: `ch-${idx}`,
      directive: directives?.[Math.floor(currentBeat / 4)],
      compTexture: songPalette && directives && config.autoSectionArrangement !== false
        ? sectionTexture(songPalette.style, config.groove, directives[Math.floor(currentBeat/4)].tier, simpleTexture) : undefined,
      sectionEnergy: bp.sectionEnergy,
      chordScaleIntervals: bp.chordScaleIntervals,
      cycleIndex: bp.cycleIndex,
      cycleLabel: bp.cycleLabel,
      bar: Math.floor(currentBeat / 4) + 1,
      beatStart: currentBeat,
      durationBeats: bp.durationBeats,
      symbol,
      qualityId: bp.qualityId,
      roman: bp.roman,
      functionLabel: bp.functionLabel,
      category: bp.category,
      rootPc,
      bassPc,
      intervals: bp.intervals,
      lhNotes: [],
      rhNotes: [],
      harmonyStep: bp.harmonyStep ?? 1,
      step2Module: bp.step2Module,
      borrowScope: bp.borrowScope ?? (bp.step2Module === 'M2_borrow' ? BorrowScope.Local : BorrowScope.None),
      mutationReason: bp.mutationReason,
      modalShiftSemitones: bp.modalShiftSemitones,
      modalDomainLabel: bp.modalDomainLabel,
    };

    if (songPalette?.sections[bp.cycleIndex].bridge && chord.directive && mutated[idx+1]?.cycleIndex !== bp.cycleIndex)
      chord.directive = {...chord.directive, approach:true};
    score.push(chord);
    currentBeat += bp.durationBeats;
  });

  const minor = songPalette?.isMinor ?? isMinorTemplate(config.template);
  const avoidMasks = finalizeHarmonyScore(score, config.keyRootPc, minor, assembledSong, mutated);
  const totalBars = Math.ceil(currentBeat / 4);
  // Dynamics follow the written phrase, including the second change in a split bar.
  const totalCycles = Math.max(1, ...score.map(c => c.cycleIndex + 1));
  const energyAt = (beat: number, cycle: number) => {
    const barIndex = Math.floor(beat / 4);
    const section = totalCycles >= 3 ? ([0.54, 0.72, 0.89][cycle] ?? 0.66)
      : totalBars >= 8 ? (barIndex < totalBars / 2 ? 0.68 : 0.82) : 0.76;
    const phraseLift = [-0.04, 0.01, 0.06, 0.11][barIndex % 4];
    return Math.min(0.98, section + phraseLift + (beat % 4) * 0.0125);
  };
  const barEnergies: number[] = [];
  const useExplicitEnergy = authoredForm || assembledSong;
  for (const chord of score) {
    chord.sectionEnergy ??= energyAt(chord.beatStart, chord.cycleIndex);
    const endBar = Math.ceil((chord.beatStart + chord.durationBeats) / 4);
    for (let bar = chord.bar - 1; bar < endBar; bar++) {
      barEnergies[bar] ??= useExplicitEnergy ? chord.sectionEnergy : energyAt(bar * 4, chord.cycleIndex);
    }
  }
  const plan = planArrangement(config, score, songPalette, barEnergies, minor, authoredForm, originalH44, avoidMasks);
  const structure = songPalette && buildSectionPlan(songPalette, config.keyRootPc, plan);
  if (songPalette) {
    for (const section of songPalette.sections) {
      section.directives.forEach(Object.freeze);
      Object.freeze(section.directives);
      Object.freeze(section);
    }
    Object.freeze(songPalette.sections);
    Object.freeze(songPalette);
  }
  return Object.freeze({ ...plan, config, structure, songPalette, authoredForm, originalH44, totalBeats: currentBeat });
}

/** L3 projects each group once. PAD still inspects the sounding intervals for its collision check. */
export function performArrangement(score: ReturnType<typeof generateArrangementScore>): ProgressionResult {
  const { plan, drumScore, bassScore, comp, phrased, fillBars, padScore } = score;
  const { config, contract, kit, songPalette, totalBars, totalBeats: currentBeat } = plan;
  const activeGroove = config.groove;
  const fillBarsSet = new Set(fillBars);
  const project = (grid: number) => warpBeatByGrooveContract(grid, 'HARMONY', contract, false, config.tempoBpm);
  const chords = score.chords.map((ch, i) => {
    if (!ch.timing) return { ...ch };
    const beatStart = project(ch.timing.gridStart);
    const end = i+1 < plan.slots.length ? project(plan.slots[i+1].timing.gridStart) : currentBeat;
    return { ...ch, beatStart, durationBeats: end - beatStart };
  });
  const drums = performDrums(drumScore, warpBeatByGrooveContract);
  const { activeBassEnabled, bassTimbre, bassProgram } = bassScore;
  const bassNotes = performBass(bassScore, warpBeatByGrooveContract, config.tempoBpm);
  const cleanBassNotes = closeNoteGates(bassNotes, () => 0, currentBeat, 1, config.tempoBpm);
  const pianoClock = (grid: number, piano: number) =>
    warpBeatByGrooveContract(grid, piano ? 'RH' : 'HARMONY', contract, !!piano, config.tempoBpm);
  let phrasedNotes = performComp(phrased.notes, pianoClock, config.tempoBpm);
  const passingStarts = new Map<string, number>();
  for (const n of phrasedNotes) {
    if (n.articulation === 'passing' && !passingStarts.has(n.chordId)) passingStarts.set(n.chordId, n.startBeat);
  }
  const stops = new Map<string, number>();
  for (const { harmony, release } of plan.slots) {
    if (release.stopBar) stops.set(harmony.id, plan.bars[release.stopBar-1].comp.releaseBy!);
  }
  if (stops.size) {
    phrasedNotes = phrasedNotes.filter(n => {
      const cut = stops.get(n.chordId);
      if (cut === undefined || n.startBeat >= cut + 1.06) return true;
      if (n.startBeat >= cut - 0.04) return false;
      if (n.startBeat + n.durationBeats > cut)
        n.durationBeats = Math.round((cut - n.startBeat) * 10000) / 10000;
      return true;
    });
  }
  const cleanNotes = closeNoteGates(phrasedNotes, n => n.midi, currentBeat, 1, config.tempoBpm);
  const pedals = generatePedalsForTexture(chords, activeGroove, contract,
    fillBarsSet, { notes: cleanNotes, passingStarts, slots: plan.slots });

  const padRes = performPadScore(padScore, project, cleanBassNotes, cleanNotes, config.tempoBpm);
  const { padNotes, padCcEvents, padProgram, padModeLabel, activePadEnabled } = padRes;

  const secondaryDominantCount = chords.filter(
    (c) => c.category === 'secondary_dominant' || c.category === 'passing_chromatic'
  ).length;
  const modalInterchangeCount = chords.filter(
    (c) => c.category === 'modal_interchange'
  ).length;
  const step1BaseCount = chords.filter((c) => (c.harmonyStep ?? 1) === 1).length;
  const step1AuthoredColorCount = chords.filter(
    (c) => (c.harmonyStep ?? 1) === 1 && c.category !== 'diatonic'
  ).length;
  const step2PassingCount = chords.filter(c => c.step2Module === 'M3_passing').length;
  const step2TonicizeCount = chords.filter(c => c.step2Module === 'M1_tonicize').length;
  const step3ConnectorCount = chords.filter((c) => c.harmonyStep === 3).length;

  return {
    config,
    songPalette,
    arrangementPlan: plan,
    sectionPlan: plan.structure && playedSectionPlan(plan.structure, chords, cleanBassNotes, drums, padNotes),
    chords,
    notes: cleanNotes,
    compPatterns: comp.patterns,
    drumProgram: drumProgram(kit, config.popBKitProgram),
    bassNotes: cleanBassNotes,
    bassTimbre,
    pianoProgram: contract.pianoProgram ?? 0,
    bassProgram,
    activeBassEnabled,
    padNotes,
    padCcEvents,
    padProgram,
    padModeLabel,
    activePadEnabled,
    drums,
    fillBars,
    pedals,
    totalBeats: currentBeat,
    totalBars,
    stats: {
      totalChords: chords.length,
      secondaryDominantCount,
      modalInterchangeCount,
      averageVoiceLeadMovement: comp.averageVoiceLeadMovement,
      step1BaseCount,
      step1AuthoredColorCount,
      ...countBorrowedSlots(chords),
      step2TonicizeCount,
      step2PassingCount,
      step3ConnectorCount,
    },
  };
}

export function generateProgression(input: GeneratorConfig): ProgressionResult {
  return performArrangement(generateArrangementScore(createArrangementPlan(input)));
}

export function getChordPreviewNotes(chord: ChordEvent): PianoNoteEvent[] {
  const events: PianoNoteEvent[] = [];
  chord.lhNotes.forEach((midi, idx) => {
    events.push({
      id: `preview-lh-${idx}`,
      chordId: chord.id,
      midi,
      hand: 'LH',
      startBeat: idx * 0.14,
      durationBeats: 2.6 - idx * 0.14,
      velocity: 74 - idx * 6,
    });
  });
  chord.rhNotes.forEach((midi, idx) => {
    events.push({
      id: `preview-rh-${idx}`,
      chordId: chord.id,
      midi,
      hand: 'RH',
      startBeat: 0.28 + idx * 0.14,
      durationBeats: 2.3 - idx * 0.14,
      velocity: 66 + idx * 2,
    });
  });
  return events;
}
