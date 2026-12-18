import {
  hasDominant7Intervals, hasDom7SusIntervals, hasIntervalMod12, isMinorQualityIntervals,
} from './harmonyIntervals';
import {
  BORROW_MODES, OVERLAY_LIMIT, FIRST_PASS_CLEAN_LIMIT,
  FIRST_PASS_SEMI_LIMIT, FIRST_PASS_TON_PREF, BORROW_LABEL, countBorrowedSlots
} from './modalBorrowing';
import {
  BORROW_KIND,
  borrowPair,
  chooseDomainShift,
  planLocalBorrows,
  type BorrowChordSummary,
} from './borrowPlanner';
import {
  chooseStyleDominant,
  planTonicizations,
  TON_ACTION,
  type TonicizeSlotInfo,
} from './tonicizePlanner';
import { buildSectionPlan, playedSectionPlan } from './sectionPlan';
import { chooseSeam, type SeamDecision, type SeamNote } from './seamPlanner';
import { BRIDGE_LABELS, sectionBars, sectionTexture, type Bridge, type LocalChord } from './sectionArrangement';
import { planArrangement } from './arrangementPlan';
import { resolveL1Band, snapshotInstrumentWhitelist } from './instrumentWhitelist';
export {
  BASS_INSTRUMENT_CATALOG,
  BASS_PROGRAM_ORDER,
  GROOVE_BASS_WHITELIST,
  GROOVE_COMP_WHITELIST,
  GROOVE_PAD_WHITELIST,
  getGrooveInstrumentWhitelist,
  resolveArrangementInstruments,
  type ArrangementInstruments,
  type BassInstrumentSpec,
  type ResolvedBassInstrument,
  type ResolvedCompInstrument,
  type ResolvedDrumInstrument,
  type ResolvedPadInstrument,
} from './instrumentWhitelist';
import { H44_IDS, h44Score, h44Meta, h44Quality, h44Bass, h44FixedBassPc, h44Harmony, isH44Template, type H44TemplateId } from './h44Catalog';
import {
  activeTonicization,
  buildScoreTonalContexts,
  getAuthoredSlotTag,
  shiftAuthoredTag,
  tonalModeMask12,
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
import { closeNoteGates, COMP_RH_POCKET_MS, MIDI_PPQN } from './midiNotes';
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
    // A chromatic annotation describes a function, not a borrowed scale.
    // In particular, a cut-away landing must leave the dominant's own color intact.
    borrowedFrom: chord.borrowedSource === 'chromatic_color' ? null :
      chord.borrowedFrom ?? (chord.category === 'modal_interchange' ? chord.functionLabel || 'parallel minor' : null),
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
  bassPivot?: true;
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
    // WrittenChord in C17 uses the same root-relative masks. They survive
    // slicing and transposition without consulting the home major/minor flag.
    if ((tag?.kind === 'mode_shift' || tag?.kind === 'local_color') && tag.mode) {
      const tonic = tag.kind === 'mode_shift' ? tag.relTonic : 0;
      row.chordScaleIntervals ??= tonalModeMask12(tonic - row.relRoot, tag.mode);
    }
    beat += row.durationBeats;
  }
  return rows;
}

// Canonical 12-bit chord-scale masks (hoisted so writtenBlueprints and L2 share one source).
const SCALE_IONIAN        = afeScaleMaskByName('Ionian');
const SCALE_DORIAN        = afeScaleMaskByName('Dorian');
const SCALE_LYDIAN        = afeScaleMaskByName('Lydian');
const SCALE_MIXOLYDIAN    = afeScaleMaskByName('Mixolydian');
const SCALE_AEOLIAN       = afeScaleMaskByName('Aeolian');
const SCALE_LOCRIAN_NAT2  = afeScaleMaskByName('Locrian Natural 2');
const SCALE_PHRYGIAN_DOM  = afeScaleMaskByName('Phrygian Dominant');
const SCALE_MIXOLYDIAN_B6 = afeScaleMaskByName('Mixolydian b6');
const SCALE_LYDIAN_DOM    = afeScaleMaskByName('Lydian Dominant');
const SCALE_ALTERED       = afeScaleMaskByName('Altered');
const SCALE_WH_DIM        = afeScaleMaskByName('Whole-Half Diminished');
const SCALE_MELODIC_MIN   = afeScaleMaskByName('Melodic Minor');

function writtenBlueprints(template: TemplateId, keyRootPc = 0): ChordBlueprint[] {
  if (isH44Template(template)) {
    const { slots, mode } = h44Score(template);
    return slots.map((slot, i) => {
      const quality = h44Quality(slot);
      const bass = h44Bass(slot, CHORD_QUALITY_REGISTRY[quality].intervals, keyRootPc, template);
      const label = [slot.borrowedFrom, slot.forcedScale, slot.appliedTarget && '→ ' + slot.appliedTarget.roman]
        .filter(Boolean).join(' · ') || slot.roman;
      const next = slots[(i + 1) % slots.length];
      const { category, chordScaleIntervals } = h44Harmony(slot, mode);
      return {
        ...createChordBlueprint(0, template, slot.beats ?? 4, slot.rootOffset, bass, quality, slot.roman, label, category),
        fixedBassPc: h44FixedBassPc(slot, template), chordScaleIntervals,
        writtenBorrowedFrom: slot.borrowedSource === 'modal_interchange' ? slot.borrowedFrom ?? undefined : undefined,
        writtenResolution: slot.mustResolve || slot.appliedTarget ? {
          nextRoot: next.rootOffset, nextQuality: h44Quality(next),
          mustResolve: !!slot.mustResolve, targetRoot: slot.appliedTarget?.rootOffset,
        } : undefined,
      };
    });
  }
  if (isSongForm(template)) {
    return SONG_FORMS[template].slots.map(([root, quality, roman, fn, beats, cycle, sectionEnergy, bass], i) => {
      const category = fn === 'Modal Interchange' ? 'modal_interchange' : fn === 'Secondary Dominant'
        ? 'secondary_dominant' : fn === 'Passing' ? 'passing_chromatic' : 'diatonic';
      let chordScaleIntervals: number | undefined;
      // Explicit scales where H44 default scale would introduce a key clash:
      // - jazz_4_turnaround #7 (bII9 subV7/I): Lydian Dominant (avoid Mixolydian b5/Gb clash on C)
      if (template === 'jazz_4_turnaround' && i === 7) chordScaleIntervals = SCALE_LYDIAN_DOM;
      else if (template === 'pop_8_creep_sigh' && i === 1) chordScaleIntervals = SCALE_MIXOLYDIAN_B6;
      else if (template === 'lofi_4_dilla_slide' && i === 1) chordScaleIntervals = SCALE_DORIAN;
      else if (template === 'piano_8_ghibli_lydian' && i === 5) chordScaleIntervals = SCALE_WH_DIM;
      else if (template === 'jazz_8_minor_iv_line_cliche' && i === 1) chordScaleIntervals = SCALE_MELODIC_MIN;
      else if ((quality as ChordQualityId) === 'dom9_sh11' || (quality as ChordQualityId) === 'dom13_sh11') chordScaleIntervals = SCALE_LYDIAN_DOM;
      return {
        ...createChordBlueprint(cycle, '', beats, root, bass ?? root, quality, roman, fn, category),
        sectionEnergy,
        ...(chordScaleIntervals ? { chordScaleIntervals } : {}),
      };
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
      { ...createChordBlueprint(0, cycle, 8, 2, 2, 'dom9_sh11', 'II9(#11)', '第3-4小节：Lydian 重属 II9(#11)', 'secondary_dominant', 'ATrain 原谱第 3-4 小节 D7#11 两小节悬停'), chordScaleIntervals: SCALE_LYDIAN_DOM },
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
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom7b9', 'V7(b9)', '第6小节：和声小调属七降九 G7(b9)', 'diatonic'),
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
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom7b9', 'V7(b9)', '小调和声属七降九 G7(b9)', 'diatonic'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'm6_9', 'im6(9)', 'Dorian 小主六九落点 Cm6(9)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'm9', 'ivm9', '后4小节：关系大调 ii/bIII (Fm9)', 'diatonic'),
      createChordBlueprint(0, cycle, 4, 10, 10, 'dom13', 'bVII13', '关系大调属十三 Bb13 -> Ebmaj9', 'diatonic'),
      createChordBlueprint(0, cycle, 4, 3, 3, 'maj9', 'bIIImaj9', '关系大调主大九 Ebmaj9', 'diatonic'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm7b5', 'iim7(b5)', '第8小节：小调回转半减七', 'diatonic'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom7_alt', 'V7alt', '第8小节：变化属七 G7alt 归主', 'diatonic'),
    ];
  }

  if (template === 'bossa_girl_ipanema') {
    const cycle = '爵士标准曲 · Ipanema Bossa Nova (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '第1小节：主大九'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'dom6_9', 'I6(9)', '第2小节：主六九延展'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'dom9', 'II9', '第3小节：重属属九悬停 D9', 'secondary_dominant'),
      { ...createChordBlueprint(0, cycle, 4, 2, 2, 'dom9_sh11', 'II9(#11)', '第4小节：Lydian 重属 D9(#11)', 'secondary_dominant'), chordScaleIntervals: SCALE_LYDIAN_DOM },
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
      {
        ...createChordBlueprint(0, cycle, 4, 4, 4, 'm11', 'iiim11', 'Aeolian 小十一平行上移', 'passing_chromatic'),
        chordScaleIntervals: SCALE_AEOLIAN,
      },
      createChordBlueprint(0, cycle, 4, 5, 5, 'm11', 'ivm11', '同主音小四级十一和弦', 'modal_interchange', 'Robert Glasper 风格平行 m11 半音推升'),
      { ...createChordBlueprint(0, cycle, 4, 10, 10, 'dom9_sh11', 'bVII9#11', 'Backdoor Lydian 属九', 'modal_interchange'), chordScaleIntervals: SCALE_LYDIAN_DOM },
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
      { ...createChordBlueprint(0, cycle, 4, 4, 4, 'dom7b9', 'III7(b9)', '弗里几亚属七 E7(b9)', 'secondary_dominant', 'vi - V - IV - III7(b9) 经典弗拉门戈/配乐下行'), chordScaleIntervals: SCALE_PHRYGIAN_DOM },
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

// M2 supplies the same pair for a full phrase or a compact cadence at a seam.
function backdoorDominant(style: number): ChordQualityId {
  return style === 1 ? 'dom9_sh11' : 'full_dom13';
}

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
  pairTail?: boolean;
  protectPrevious?: boolean;
  canSplitBorrow?: boolean;
  c0: L2ChordDraft;
  c1?: L2ChordDraft;
  resolveTarget: number; // -1 = none, 0..11 = required next relRoot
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
  return chooseStyleDominant(style, targetMinor, useSubV, isMinorKey);
}

function targetRomanLabel(relRoot: number, minor: boolean): string {
  const maj = ['I', 'bII', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'];
  const min = ['i', 'bii', 'ii', 'biii', 'iii', 'iv', '#iv', 'v', 'bvi', 'vi', 'bvii', 'vii'];
  const r = ((relRoot % 12) + 12) % 12;
  return minor ? min[r] : maj[r];
}

// A single verse shares the Step 2 budget without the first-pass draw or a saved reprise.
const SINGLE_VERSE = 4;
type RepriseStage = 0 | 1 | 2 | 3 | typeof SINGLE_VERSE; // 0=independent, 1=first, 2=reprise, 3=final_reprise

interface L2SeamOverride {
  seamOnly?: boolean;
  seam?: SongPalette['sections'][number]['seam'];
  isMinorOverride?: boolean;
  nextSectionTarget?: { relRoot: number } | null;
  repriseStage?: RepriseStage;
  inheritedStep2Used?: number;
  baseMaxStep2?: number;
  step2StatsOut?: { used: number; baseMax: number };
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
    // Axis 3: Linear passing (#dim7, minor ii/X, passing/subV dominant, or diatonic slash passing) — excludes chromatic bVII/bVI maj9
    if (ch.category === 'passing_chromatic') {
      const isDim = isDimIntervals(ivs);
      const isMinorIi = hasIntervalMod12(ivs, 3) && !hasM3;
      const isPassingDom = hasM3 && hasB7;
      const isSlashDiatonic =
        ((keyMask >> (ch.relRoot % 12)) & 1) !== 0 &&
        ivs.every(iv => ((keyMask >> ((ch.relRoot + iv) % 12)) & 1) !== 0);
      if (isDim || isMinorIi || isPassingDom || isSlashDiatonic) {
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
    // Functional harmonic-minor V (V7 / V7b9 / V7b13 / V7alt / Vsus4) is part of the clean minor canvas
    if (hasDominant7Intervals(bp.intervals) || hasDom7SusIntervals(bp.intervals)) {
      return true;
    }
  }
  return allInScale;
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

  const slotBar: number[] = new Array(n);
  let beatCursor = 0;
  for (let i = 0; i < n; i++) {
    slotBar[i] = Math.floor((beatCursor + 1e-6) / 4);
    beatCursor += base[i].durationBeats;
  }

  // Pass 1: Identify authored or inherited non-diatonic / Step-2 color chords
  for (let i = 0; i < n; i++) {
    const bp = base[i];
    if (!isBlueprintDiatonicToMode(bp, isMinor)) {
      isColor[i] = true;
      zones[i] = CLEAN_ZONE_FROZEN;
      authoredColorSlots++;
      if (bp.category === 'secondary_dominant' || bp.step2Module === 'M1_tonicize') authoredTonicize++;
      else if (bp.category === 'passing_chromatic' || bp.step2Module === 'M3_passing') authoredChromatic++;
      else authoredBorrow++;
    } else if (bp.step2Module === 'M1_tonicize') {
      isColor[i] = true;
      zones[i] = CLEAN_ZONE_FROZEN;
      authoredColorSlots++;
      authoredTonicize++;
    } else if (bp.step2Module === 'M3_passing') {
      zones[i] = CLEAN_ZONE_FROZEN;
      authoredChromatic++;
    }
  }

  // Pass 2: Freeze resolution anchors (i+1), setup partners (i-1), & split-bar partners
  for (let i = 0; i < n; i++) {
    if (!isColor[i]) continue;
    const cur = base[i];
    if (i + 1 < n) {
      if (
        cur.category === 'secondary_dominant' ||
        cur.category === 'passing_chromatic' ||
        cur.step2Module === 'M1_tonicize' ||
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
      // Same split bar as a color chord stays atomic on reprise inheritance
      if (slotBar[i] === slotBar[i - 1]) {
        zones[i - 1] = CLEAN_ZONE_FROZEN;
      }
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

interface HarmonySlot {
  readonly chord: ChordBlueprint;
  readonly beatEnd: number;
  readonly cleanZone: CleanZoneCode;
  readonly protectedTarget: boolean;
  readonly touched: boolean;
  readonly energyLift: number;
  readonly canSplitBorrow: boolean;
}

interface HarmonyStage {
  readonly slots: readonly HarmonySlot[];
  readonly used: number;
}

function relativeBass(ch: ChordBlueprint, key: number) {
  return ch.fixedBassPc === undefined ? ch.relBass : (ch.fixedBassPc - key + 12) % 12;
}

// Each planner gets one actual chord per time interval. A split creates two slots.
function plannerSlots(stage: HarmonyStage, key: number, minor: boolean): TonicizeSlotInfo[] {
  return stage.slots.map(({ chord: ch, beatEnd, cleanZone, protectedTarget, touched, canSplitBorrow }, i, slots) => {
    const prev = slots[i - 1]?.chord;
    const isCadenceLanding = !!prev && (ch.relRoot - prev.relRoot + 12) % 12 === 5 && (
      hasDominant7Intervals(prev.intervals) ||
      (domainDegree(prev) === 7 && domainDegree(ch) === 0) ||
      (minor && domainDegree(prev) === 10 && domainDegree(ch) === 3)
    );
    return {
      relRoot: ch.relRoot, relBass: relativeBass(ch, key), qualityId: ch.qualityId,
      intervals: ch.intervals, category: ch.category, modalShift: ch.modalShiftSemitones ?? 0,
      durationHalfBeats: Math.round(ch.durationBeats * 2), beatEndHalf: Math.round(beatEnd * 2),
      cleanZone, protectedTarget, borrowed: touched, canSplitBorrow,
      isPhraseStart: i > 0 && slots[i - 1].beatEnd % 16 === 0, isCadenceLanding,
    };
  });
}

function materializeHarmonyChord(slot: HarmonySlot, d: L2ChordDraft): ChordBlueprint {
  const src = slot.chord;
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
    // Two passes sharing a bar share its energy allowance too.
    const delta = Math.max(0, Math.round((d.energyLift - slot.energyLift) * 100)) / 100;
    bp.sectionEnergy = Math.min(1, src.sectionEnergy + delta);
  }
  return bp;
}

// Drafts belong to a single pass. Only accepted edits consume budget or protect a landing.
// Unchanged slots can be shared because every pass treats the incoming score as read-only.
function commitHarmonyStage(
  input: HarmonyStage, edits: L2SlotPlan[], seam: L2SeamOverride | undefined, entryPickup: boolean
): HarmonyStage {
  const { slots } = input;
  const n = slots.length;
  if (!edits.some(Boolean)) return input;
  const lastBar = slots[n - 1].beatEnd - 4;
  const pairTails = edits.map(edit => edit.pairTail);
  if (seam) {
    edits.forEach((edit, i) => {
      if (i === 0 ? !entryPickup || !edit.c0.keepOriginal
        : (seam.seam === 'buildup' && slots[i].beatEnd > lastBar) || (seam.seam === 'none' && i === n - 1)) {
        delete edits[i];
      }
    });
  }

  // Removing one draft may invalidate its predecessor. A two-bar cadence is one decision.
  let changed: boolean;
  do {
    changed = false;
    edits.forEach((edit, i) => {
      if (edit.resolveTarget < 0) return;
      const next = (i + 1) % n;
      const head = edits[next]?.c0;
      const landing = next === 0 && seam?.nextSectionTarget
        ? seam.nextSectionTarget.relRoot
        : head && !head.keepOriginal ? head.relRoot : slots[next].chord.relRoot;
      if (landing !== edit.resolveTarget) {
        delete edits[i];
        changed = true;
      }
    });
    pairTails.forEach((pair, i) => {
      if (pair && !!edits[i - 1] !== !!edits[i]) {
        delete edits[i - 1];
        delete edits[i];
        changed = true;
      }
    });
  } while (changed);

  const output: HarmonySlot[] = [];
  let used = input.used;
  for (let i = 0; i < n; ++i) {
    const slot = slots[i];
    const edit = edits[i];
    const previous = edits[(i + n - 1) % n];
    const protectedTarget = slot.protectedTarget || !!edits[i + 1]?.protectPrevious ||
      (!!previous && previous.resolveTarget >= 0 && !edit?.pairTail);
    if (!edit) {
      output.push(protectedTarget === slot.protectedTarget ? slot : { ...slot, protectedTarget });
      continue;
    }
    if (!edit.pairTail) ++used;
    const head = materializeHarmonyChord(slot, edit.c0);
    const beatEnd = slot.beatEnd - (edit.c1?.dur ?? 0);
    output.push({ chord: head, beatEnd, protectedTarget, cleanZone: slot.cleanZone,
      energyLift: Math.max(slot.energyLift, edit.c0.energyLift), touched: true, canSplitBorrow: !!edit.canSplitBorrow });
    if (edit.c1) {
      const tail = materializeHarmonyChord(slot, edit.c1);
      const target = slots[i + 1]?.chord;
      if (tail.step2Module === 'M1_tonicize' && target?.modalShiftSemitones) {
        tail.modalShiftSemitones = target.modalShiftSemitones;
        tail.modalDomainLabel = target.modalDomainLabel;
      }
      output.push({ chord: tail, beatEnd: slot.beatEnd, protectedTarget,
        cleanZone: slot.cleanZone, energyLift: Math.max(slot.energyLift, edit.c1.energyLift), touched: true, canSplitBorrow: false });
    }
  }
  return { slots: output, used };
}

function keepDownbeat(chord: ChordBlueprint, dur: number): L2ChordDraft {
  return {
    keepOriginal: true, dur, relRoot: chord.relRoot, relBass: chord.relBass, qualityId: chord.qualityId,
    roman: chord.roman, fnLabel: chord.functionLabel, category: chord.category,
    scaleMask: chord.chordScaleIntervals ?? 0, energyLift: 0, reason: '',
  };
}

// A diatonic ii–V can still belong to another tonic. Reserve the surviving
// chords against edits. An unchanged ii can still receive an incoming V/ii.
function protectTonicizations(base: readonly ChordBlueprint[], seam?: L2SeamOverride) {
  const n = base.length;
  const protectedSlots = new Array<boolean>(n).fill(false);
  for (let i = 0; i < n; ++i) {
    const tag = base[i].tonalOp ?? base[i].authoredTag;
    if (tag?.kind !== 'tonicization' || tag.targetOffset !== 1) continue;
    const next = i + 1 === n && !seam ? 0 : i + 1;
    const target = base[next];
    if ((target?.relRoot ?? seam?.nextSectionTarget?.relRoot) !== tag.relTarget ||
        (target && isDimIntervals(target.intervals))) continue;
    protectedSlots[i] = true;
    if (target) protectedSlots[next] = true;
    // Include a tagged ii or the first half of a held V only if it shares this landing.
    const prev = i === 0 && !seam ? n - 1 : i - 1;
    const head = base[prev]?.tonalOp ?? base[prev]?.authoredTag;
    if (head?.kind === 'tonicization' && head.targetOffset === 2 && head.relTarget === tag.relTarget) {
      protectedSlots[prev] = true;
    }
  }
  return protectedSlots;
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
  const protectedSlots = protectTonicizations(base, seamOverride);
  const shifted = base.some(ch => ch.modalShiftSemitones);
  // A retained home tonic can lend its last two beats to the new domain.
  const entryPickup = shifted && !base[0].modalShiftSemitones && !!base[1]?.modalShiftSemitones &&
    cz.zones[0] === CLEAN_ZONE_ANCHOR && base[0].durationBeats === 4;
  if (seamOverride && !entryPickup) cz.zones[0] = CLEAN_ZONE_FROZEN;
  let totalBeats = 0;
  const initial: HarmonyStage = {
    used: 0,
    slots: base.map((chord, i) => {
      totalBeats += chord.durationBeats;
      const prev = base[i - 1];
      const protectedTarget = protectedSlots[i] || !!prev && (
        (isMinor && domainDegree(prev) === 7 && domainDegree(chord) === 0 && hasDominant7Intervals(prev.intervals)) ||
        (prev.category === 'secondary_dominant' &&
          (chord.relRoot === (prev.relRoot + 5) % 12 || chord.relRoot === (prev.relRoot + 11) % 12))
      );
      return { chord, beatEnd: totalBeats, cleanZone: cz.zones[i], protectedTarget,
        touched: false, canSplitBorrow: false, energyLift: 0 };
    }),
  };
  const totalBars = Math.max(1, Math.round(totalBeats / 4));
  const secSeed = (config.seed ^ Math.imul(base[0].cycleIndex + 1, 0x9e3779b9)) >>> 0;
  const seamLastBarHalf = Math.max(0, Math.round(2 * (totalBeats - 4)));

  // Purity and the reprise allowance describe the input section. Count each accepted edit once.
  const rawMaxStep2Total =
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

  const repriseStage: RepriseStage = seamOverride?.repriseStage ?? 0;
  const stageHash = Math.imul(secSeed ^ 0x52455052, 0x85ebca6b) >>> 0;
  const stageByte = stageHash >>> 24;
  let maxStep2Total = rawMaxStep2Total;
  let firstPreferTon = false;
  if (repriseStage === SINGLE_VERSE) {
    maxStep2Total = Math.min(1, rawMaxStep2Total);
  } else if (repriseStage === 1) {
    if (cz.tier === 'pure_clean') {
      maxStep2Total = stageByte < FIRST_PASS_CLEAN_LIMIT[style] ? Math.min(1, rawMaxStep2Total) : 0;
    } else if (cz.tier === 'semi_clean') {
      maxStep2Total = stageByte < FIRST_PASS_SEMI_LIMIT ? Math.min(1, rawMaxStep2Total) : 0;
    } else {
      maxStep2Total = 0;
    }
    firstPreferTon = maxStep2Total > 0 && ((stageHash >>> 16) & 0xff) < FIRST_PASS_TON_PREF[style];
  } else if (repriseStage === 2) {
    const baseCap = seamOverride?.baseMaxStep2 ?? rawMaxStep2Total;
    const inherited = seamOverride?.inheritedStep2Used ?? 0;
    const remaining = Math.max(0, baseCap - inherited);
    maxStep2Total = Math.min(rawMaxStep2Total, remaining);
    if (inherited > 0) maxStep2Total = Math.min(maxStep2Total, 1);
  } else if (repriseStage === 3) {
    maxStep2Total = 0;
  }

  // STEP 2A · AXIS 2 (LOCAL SCOPE) · MODULE M2: MODAL BORROWING
  // Mutually exclusive with both authored parallel borrows and phrase/section borrowing (zero 2nd-order borrow!).
  const hasParallelBorrow = shifted || hasAuthoredParallelBorrow(base, isMinor, config.keyRootPc);
  const rawBorrowBudget =
    (l2Mask & HARMONY_L2_BORROW) === 0 || hasParallelBorrow
      ? 0
      : cz.tier === 'pure_clean'
        ? (style !== 0 && totalBars >= 12 ? 2 : 1)
        : cz.tier === 'semi_clean' && cz.authoredBorrow === 0
          ? 1
          : 0;
  const borrowBudget = firstPreferTon
    ? 0
    : Math.min(rawBorrowBudget, maxStep2Total);
  function runBorrowing(input: HarmonyStage): HarmonyStage {
    if (!borrowBudget) return input;
    const plans: L2SlotPlan[] = [];
    const picks = planLocalBorrows({
      slots: plannerSlots(input, config.keyRootPc, isMinor),
      style,
      isMinor,
      seed: secSeed,
      borrowBudget,
      hasSeamOverride: !!seamOverride,
      isBuildupSeam: seamOverride?.seam === 'buildup',
      seamLastBarHalf,
      seamNextRoot: seamTarget ? seamTarget.relRoot : -1,
      intervalsOf: id => CHORD_QUALITY_REGISTRY[id].intervals,
    });

    for (let k = 0; k < picks.length; k++) {
      const { idx: ci, kind, useAltVariant } = picks[k];
      const cur = input.slots[ci].chord;
      const dur = cur.durationBeats;

      if (kind === BORROW_KIND.BACKDOOR_2BAR) {
        const pair = borrowPair(kind, style);
        // M2-B: 2-bar Backdoor (iv9 | bVII13 for R&B/Lo-Fi, iv9 | bVII9#11 for Jazz) -> I
        const prevDur = input.slots[ci - 1].chord.durationBeats;
        const isJazz = style === 1;
        plans[ci - 1] = {
          c0: { dur: prevDur, relRoot: pair.headRoot, relBass: pair.headRoot, qualityId: pair.headQuality, roman: 'iv9', fnLabel: '两小节后门前置', category: 'modal_interchange', scaleMask: SCALE_DORIAN, energyLift: 0.02, reason: '借调（两整小节后门）：以 iv9 温暖承接后门进行', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'backdoor_cadence', source: 'M2_borrow' } },
          resolveTarget: pair.tailRoot,
        };
        plans[ci] = {
          c0: { dur, relRoot: pair.tailRoot, relBass: pair.tailRoot, qualityId: pair.tailQuality, roman: isJazz ? 'bVII9#11' : 'bVII13', fnLabel: '两小节后门借用', category: 'modal_interchange', scaleMask: SCALE_LYDIAN_DOM, energyLift: 0.04, reason: '借调（两整小节后门）：后门降七属和弦温暖滑回主和弦', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'backdoor_cadence', source: 'M2_borrow' } },
          resolveTarget: 0,
        };
        plans[ci].pairTail = true;
      } else if (kind === BORROW_KIND.MINOR_II_V_2BAR) {
        const pair = borrowPair(kind, style);
        // M2-C: 2-bar Minor ii-V (iiø7 | V7alt in Jazz, iiø7 | V7(b9) in PianoSong) -> I
        const prevDur = input.slots[ci - 1].chord.durationBeats;
        const isJazz = style === 1;
        plans[ci - 1] = {
          c0: { dur: prevDur, relRoot: pair.headRoot, relBass: pair.headRoot, qualityId: pair.headQuality, roman: 'iim7b5', fnLabel: '成对小二五借用', category: 'modal_interchange', scaleMask: SCALE_LOCRIAN_NAT2, energyLift: 0.02, reason: '借调（成对小二五）：iiø7 携带降六叹息线归主', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: pair.tailRoot,
        };
        plans[ci] = {
          c0: { dur, relRoot: pair.tailRoot, relBass: pair.tailRoot, qualityId: pair.tailQuality, roman: isJazz ? 'V7alt' : 'V7(b9)', fnLabel: '成对小二五属解决', category: 'modal_interchange', scaleMask: isJazz ? SCALE_ALTERED : SCALE_PHRYGIAN_DOM, energyLift: 0.04, reason: '借调（成对小二五）：承接 iiø7 顺滑归回主和弦', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: 0,
        };
        plans[ci].pairTail = true;
      } else if (kind === BORROW_KIND.EPIC_2BAR) {
        const pair = borrowPair(kind, style);
        // M2-E: 2-bar Epic Aeolian (bVImaj9 | bVIIadd9 -> I) in Pop / PianoSong
        const prevDur = input.slots[ci - 1].chord.durationBeats;
        plans[ci - 1] = {
          c0: { dur: prevDur, relRoot: pair.headRoot, relBass: pair.headRoot, qualityId: pair.headQuality, roman: 'bVImaj9', fnLabel: '史诗终止前置', category: 'modal_interchange', scaleMask: SCALE_LYDIAN, energyLift: 0.03, reason: '借调（史诗大终止）：bVImaj9 推开宽银幕色彩', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'aeolian_cadence', source: 'M2_borrow' } },
          resolveTarget: pair.tailRoot,
        };
        plans[ci] = {
          c0: { dur, relRoot: pair.tailRoot, relBass: pair.tailRoot, qualityId: pair.tailQuality, roman: 'bVIIadd9', fnLabel: '史诗终止回主', category: 'modal_interchange', scaleMask: SCALE_MIXOLYDIAN, energyLift: 0.04, reason: '借调（史诗大终止）：bVIIadd9 全音级进推回主和弦', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'aeolian_cadence', source: 'M2_borrow' } },
          resolveTarget: 0,
        };
        plans[ci].pairTail = true;
      } else if (kind === BORROW_KIND.IV_TO_IV_FULL) {
        if (style === 2) {
          plans[ci] = {
            c0: { dur: dur - 2, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'iv9', fnLabel: '后门小四级延续', category: 'modal_interchange', scaleMask: SCALE_DORIAN, energyLift: 0.02, reason: '借调：承接大四级转小四级 iv9 进入后门进行', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'backdoor_cadence', source: 'M2_borrow' } },
            c1: { dur: 2, relRoot: 10, relBass: 10, qualityId: backdoorDominant(style), roman: 'bVII13', fnLabel: '后门降七回主', category: 'modal_interchange', scaleMask: SCALE_LYDIAN_DOM, energyLift: 0.04, reason: '借调：后门降七属和弦柔和回主', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'backdoor_cadence', source: 'M2_borrow' } },
            resolveTarget: 0,
          };
        } else {
          const use69 = style === 4 || (style === 0 && useAltVariant);
          plans[ci] = {
            c0: { dur, relRoot: 5, relBass: 5, qualityId: use69 ? 'm6_9' : 'm9', roman: use69 ? 'iv6(9)' : 'iv9', fnLabel: '成对小四级叹息', category: 'modal_interchange', scaleMask: use69 ? SCALE_MELODIC_MIN : SCALE_DORIAN, energyLift: 0.02, reason: '借调（成对 IV→iv→I）：整小节小四级承接大四级温柔回主', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
            resolveTarget: 0,
          };
        }
      } else if (kind === BORROW_KIND.IV_IV_SPLIT) {
        const use69 = style === 4 || style === 1;
        plans[ci] = {
          c0: keepDownbeat(cur, dur - 2),
          c1: { dur: 2, relRoot: 5, relBass: 5, qualityId: use69 ? 'm6_9' : 'm9', roman: use69 ? 'iv6(9)' : 'iv9', fnLabel: '小四级叹息借用', category: 'modal_interchange', scaleMask: use69 ? SCALE_MELODIC_MIN : SCALE_DORIAN, energyLift: 0.02, reason: '借调（IV→iv→I）：后两拍转小四级制造半音下行叹息内声部', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: 0,
        };
      } else if (kind === BORROW_KIND.MIXOLYDIAN_BVII) {
        plans[ci] = {
          c0: { dur, relRoot: 10, relBass: 10, qualityId: 'add9', roman: 'bVIIadd9', fnLabel: '混合利底亚降七借用', category: 'modal_interchange', scaleMask: SCALE_LYDIAN, energyLift: 0.03, reason: '借调（Mixolydian）：以开阔的 bVIIadd9 替代属和弦柔和回主', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', mode: 'mixolydian', source: 'M2_borrow' } },
          resolveTarget: 0,
        };
      } else if (kind === BORROW_KIND.SINGLE_II_HDIM) {
        plans[ci] = {
          c0: { dur, relRoot: 2, relBass: 2, qualityId: 'm7b5', roman: 'iim7b5', fnLabel: '小调半减二级借用', category: 'modal_interchange', scaleMask: SCALE_LOCRIAN_NAT2, energyLift: 0.02, reason: '借调：借用同主小调 iiø7 降五音，制造微酸涩过渡', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: 7,
        };
      } else if (kind === BORROW_KIND.CLEAN_BVI) {
        plans[ci] = {
          c0: { dur, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'bVImaj9', fnLabel: '降六级宽广借用', category: 'modal_interchange', scaleMask: SCALE_LYDIAN, energyLift: 0.03, reason: '借调：将 vi 借换为清澈的同主小调降六级 bVImaj9', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: -1,
        };
      } else if (kind === BORROW_KIND.CHROMATIC_BIII) {
        plans[ci] = {
          c0: { dur, relRoot: 3, relBass: 3, qualityId: 'maj9', roman: 'bIIImaj9', fnLabel: '降三级半音三度借用', category: 'modal_interchange', scaleMask: SCALE_LYDIAN, energyLift: 0.03, reason: '借调（半音三度）：以明亮的 bIIImaj9 衔接下属四级', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: 5,
        };
      } else if (kind === BORROW_KIND.DORIAN_IV || kind === BORROW_KIND.PARALLEL_IV_MAJ) {
        if (kind === BORROW_KIND.PARALLEL_IV_MAJ) {
          plans[ci] = {
            c0: { dur, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'IVmaj9', fnLabel: '同主大调温暖大四', category: 'modal_interchange', scaleMask: SCALE_LYDIAN, energyLift: 0.03, reason: '借调（小调）：借用清澈的同主大调 IVmaj9 温柔提亮', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
            resolveTarget: -1,
          };
        } else {
          const use13 = style === 1 || style === 2;
          plans[ci] = {
            c0: { dur, relRoot: 5, relBass: 5, qualityId: use13 ? 'full_dom13' : 'dom9', roman: use13 ? 'IV13 (Dorian)' : 'IV9 (Dorian)', fnLabel: '小调多利亚借用', category: 'modal_interchange', scaleMask: SCALE_MIXOLYDIAN, energyLift: 0.03, reason: '借调（小调）：借用 Dorian 大四级制造明亮上扬感', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
            resolveTarget: -1,
          };
        }
      } else if (kind === BORROW_KIND.NEAPOLITAN_BII) {
        plans[ci] = {
          c0: { dur, relRoot: 1, relBass: 1, qualityId: 'maj7_sh11', roman: 'bIImaj7#11', fnLabel: '弗里几亚降二级借用', category: 'modal_interchange', scaleMask: SCALE_LYDIAN, energyLift: 0.03, reason: '借调（小调）：弗里几亚/那不勒斯 bIImaj7(#11) 半音滑向属和弦', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: 7,
        };
      } else if (kind === BORROW_KIND.DORIAN_TONIC_I69) {
        plans[ci] = {
          c0: { dur, relRoot: 0, relBass: 0, qualityId: 'm6_9', roman: 'i6(9)', fnLabel: '多利亚主和弦亮色', category: 'modal_interchange', scaleMask: SCALE_DORIAN, energyLift: 0, reason: '借调（小调）：借用多利亚大六度 i6(9) 提亮小主色彩', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: -1,
        };
      } else if (kind === BORROW_KIND.PICARDY_I_MAJ) {
        plans[ci] = {
          c0: { dur, relRoot: 0, relBass: 0, qualityId: 'maj9', roman: 'Imaj9', fnLabel: '皮卡第同主大调借用', category: 'modal_interchange', scaleMask: SCALE_IONIAN, energyLift: 0.03, reason: '借调（皮卡第大三）：以明澈同主大调 Imaj9 制造破晓微光', harmonyStep: 2, step2Module: 'M2_borrow', tonalOp: { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' } },
          resolveTarget: -1,
        };
      }

      plans[ci].protectPrevious = kind === BORROW_KIND.IV_TO_IV_FULL;
      plans[ci].canSplitBorrow =
        dur === 4 &&
        (kind === BORROW_KIND.CLEAN_BVI ||
          kind === BORROW_KIND.CHROMATIC_BIII ||
          kind === BORROW_KIND.DORIAN_IV ||
          kind === BORROW_KIND.DORIAN_TONIC_I69 ||
          kind === BORROW_KIND.PARALLEL_IV_MAJ);
    }
    return commitHarmonyStage(input, plans, seamOverride, entryPickup);
  }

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
  function runTonicization(input: HarmonyStage): HarmonyStage {
    if (!rawTonBudget) return input;
    const { slots, used } = input;
    const hasMidCut = shifted && slots.some(({chord}, i) => i + 1 < slots.length &&
      (chord.modalShiftSemitones ?? 0) !== (slots[i + 1].chord.modalShiftSemitones ?? 0));
    const densityDraw = Math.imul(secSeed, 0x85ebca6b) >>> 24;
    if (seamOverride && (shifted || used) && !hasMidCut && densityDraw >= OVERLAY_LIMIT[style]) return input;
    const quota = shifted ? Math.min(1, rawTonBudget) : rawTonBudget;
    const tonBudget = repriseStage > 0 ? Math.min(quota, Math.max(0, maxStep2Total - used)) : quota;
    if (!tonBudget) return input;
    const plans: L2SlotPlan[] = [];
    const czTierCode: 0 | 1 | 2 = cz.tier === 'pure_clean' ? 0 : cz.tier === 'semi_clean' ? 1 : 2;
    const picks = planTonicizations({
      slots: plannerSlots(input, config.keyRootPc, isMinor),
      style,
      isMinor,
      seed: secSeed,
      tonBudget,
      czTier: czTierCode,
      totalBars,
      hasSeamOverride: !!seamOverride,
      isBuildupSeam: seamOverride?.seam === 'buildup',
      seamLastBarHalf,
      rhythmicDisplacement: !!config.rhythmicDisplacement,
      intervalsOf: id => CHORD_QUALITY_REGISTRY[id].intervals,
    });

    for (let k = 0; k < picks.length; k++) {
      const pick = picks[k];
      const ci = pick.idx;
      const tIdx = pick.targetIdx;
      const cur = slots[ci].chord;
      const dur = cur.durationBeats;
      const target = slots[tIdx].chord;
      const tRoot = target.relRoot;
      const tMinor = isMinorQualityIntervals(target.intervals);
      const degree = (tRoot + 12 - (target.modalShiftSemitones ?? 0)) % 12;
      const tLabel = targetRomanLabel(degree, tMinor);

      if (pick.action === TON_ACTION.MINOR_CADENCE_WHOLE || pick.action === TON_ACTION.MINOR_CADENCE_DELAYED) {
        const delayed = pick.action === TON_ACTION.MINOR_CADENCE_DELAYED;
        const strong: L2ChordDraft = {
          dur: delayed ? 2 : dur,
          relRoot: pick.domRoot,
          relBass: pick.domBass,
          qualityId: pick.domQuality,
          roman: 'V' + CHORD_QUALITY_REGISTRY[pick.domQuality].suffix,
          fnLabel: delayed ? '小调挂留解决' : '小调导音终止',
          category: 'diatonic',
          scaleMask: pick.domScale,
          energyLift: 0.04,
          harmonyStep: 2,
          step2Module: 'M1_tonicize',
          reason: delayed ? '小调终止 · 保留挂四后引入导音回主' : '小调终止 · 自然小调五级升导音回主',
          tonalOp: { kind: 'home_dominant', source: 'M1_tonicize' },
        };
        plans[ci] = delayed
          ? { c0: keepDownbeat(cur, dur - 2), c1: strong, resolveTarget: tRoot }
          : { c0: strong, resolveTarget: tRoot };
        continue;
      }

      const useSub = pick.action === TON_ACTION.SUB_V_WHOLE || pick.action === TON_ACTION.SUB_V_BACK_HALF;
      const domCat: ChordCategory = pick.isHomeTarget
        ? (useSub ? 'passing_chromatic' : 'diatonic')
        : 'secondary_dominant';
      const domRoman = useSub
        ? 'subV7'
        : pick.isHomeTarget
          ? 'V' + CHORD_QUALITY_REGISTRY[pick.domQuality].suffix + (pick.use1stInv ? ' (1转)' : '')
          : pick.use1stInv
            ? `V/${tLabel} (1转)`
            : `V/${tLabel}`;
      const domOp: RuntimeTonalOpTag = pick.isHomeTarget
        ? (useSub
            ? { kind: 'local_color', color: 'tritone_sub_home', source: 'M1_tonicize' }
            : { kind: 'home_dominant', source: 'M1_tonicize' })
        : {
            kind: 'tonicization',
            source: 'M1_tonicize',
            relTarget: tRoot,
            targetMinor: tMinor,
            phase: useSub ? 'sub_v' : 'dom_v',
            chainLen: pick.action === TON_ACTION.II_V ? 3 : 2,
            targetOffset: 1,
          };

      if (pick.action === TON_ACTION.WHOLE_V || pick.action === TON_ACTION.SUB_V_WHOLE) {
        plans[ci] = {
          c0: {
            dur,
            relRoot: pick.domRoot,
            relBass: pick.domBass,
            qualityId: pick.domQuality,
            roman: domRoman,
            fnLabel: useSub ? '三全音替代离调' : '离调整拍副属',
            category: domCat,
            scaleMask: pick.domScale,
            energyLift: 0.05,
            reason: useSub
              ? `离调（三全音替代）：以半音下行的 subV7 滑向 ${tLabel}`
              : `离调（整拍副属）：以 ${domRoman} 从容强化导向 ${tLabel}`,
            harmonyStep: 2,
            step2Module: 'M1_tonicize',
            tonalOp: domOp,
          },
          resolveTarget: tRoot,
        };
      } else if (pick.action === TON_ACTION.BACK_HALF_V || pick.action === TON_ACTION.SUB_V_BACK_HALF) {
        const firstDur = pick.syncAnticipate ? 2.5 : dur - 2.0;
        plans[ci] = {
          c0: keepDownbeat(cur, firstDur),
          c1: {
            dur: dur - firstDur,
            relRoot: pick.domRoot,
            relBass: pick.domBass,
            qualityId: pick.domQuality,
            roman: domRoman,
            fnLabel: useSub ? '三全音替代推进' : '后半副属推进',
            category: domCat,
            scaleMask: pick.domScale,
            energyLift: 0.06,
            reason: useSub
              ? `离调（三全音推进）：后半拍插入 subV7 半音滑向 ${tLabel}`
              : `离调（后半推进）：保留原和弦并在后半切入 ${domRoman} 推向 ${tLabel}`,
            harmonyStep: 2,
            step2Module: 'M1_tonicize',
            tonalOp: domOp,
          },
          resolveTarget: tRoot,
        };
      } else if (pick.action === TON_ACTION.II_V) {
        const iiRoot = (tRoot + 2) % 12;
        const iiQual: ChordQualityId = tMinor ? 'm7b5' : 'm7';
        const iiScale = tMinor ? SCALE_LOCRIAN_NAT2 : SCALE_DORIAN;
        const half = dur / 2;
        plans[ci] = {
          c0: {
            dur: half,
            relRoot: iiRoot,
            relBass: iiRoot,
            qualityId: iiQual,
            roman: `ii/${tLabel}`,
            fnLabel: '离调小二五前置',
            category: 'passing_chromatic',
            scaleMask: iiScale,
            energyLift: 0.03,
            reason: `离调（顺低音二五）：以 ii/${tLabel} - ${domRoman} 顺滑推向 ${tLabel}`,
            harmonyStep: 2,
            step2Module: 'M1_tonicize',
            tonalOp: {
              kind: 'tonicization',
              source: 'M1_tonicize',
              relTarget: tRoot,
              targetMinor: tMinor,
              phase: 'prep_ii',
              chainLen: 3,
              targetOffset: 2,
            },
          },
          c1: {
            dur: dur - half,
            relRoot: pick.domRoot,
            relBass: pick.domBass,
            qualityId: pick.domQuality,
            roman: domRoman,
            fnLabel: '离调小二五属解决',
            category: domCat,
            scaleMask: pick.domScale,
            energyLift: 0.06,
            reason: `离调（顺低音二五）：${domRoman} 解决至 ${tLabel}`,
            harmonyStep: 2,
            step2Module: 'M1_tonicize',
            tonalOp: domOp,
          },
          resolveTarget: tRoot,
        };
      }
    }
    return commitHarmonyStage(input, plans, seamOverride, entryPickup);
  }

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
  function runPassing(input: HarmonyStage): HarmonyStage {
    if (!rawPassingBudget) return input;
    const { slots, used } = input;
    const n = slots.length;
    const plans: L2SlotPlan[] = [];
    const passingBudget = Math.min(rawPassingBudget, Math.max(0, maxStep2Total - used));
    // A slash-only walk still counts against the shared body budget.
    const walkBudget = maxStep2Total === 0 || (repriseStage > 0 && used >= maxStep2Total)
      ? 0
      : rawPassingBudget && totalBars >= 8 ? 1 : passingBudget;
    if (!walkBudget) return input;
    const available = (i: number) => {
      const { chord, beatEnd, touched, cleanZone, protectedTarget } = slots[i];
      if (seamOverride && (beatEnd > totalBeats - 4 ||
          (seamOverride.seam === 'buildup' && beatEnd >= totalBeats - 4))) return false;
      if (touched || cleanZone !== CLEAN_ZONE_CLEAN || protectedTarget ||
          chord.category !== 'diatonic' || chord.durationBeats < 4 ||
          relativeBass(chord, config.keyRootPc) !== chord.relRoot) return false;
      return n <= 3 || (!slots[i - 1]?.touched && !slots[i + 1]?.touched);
    };
    let passingUsed = 0;
    const passProb = style === 2 ? 0.50 : style === 1 ? 0.45 : style === 4 ? 0.35 : 0.25;
    if (passingBudget && rng() < passProb) {
      // M3-A: Ascending whole-step passing dim7 (#dim7→) — Axis 3 hard wall: strictly bar < section.endBar!
      for (let i = 0; i < n - 1 && passingUsed < passingBudget; i++) {
        if (!available(i) || slots[i + 1].cleanZone === CLEAN_ZONE_FROZEN) continue;
        const cur = slots[i].chord;
        if (style === 3 && domainDegree(cur) !== 5 && domainDegree(cur) !== 0 && !(isMinor && domainDegree(cur) === 8)) continue;
        const next = slots[i + 1].chord;
        if ((next.relRoot - cur.relRoot + 12) % 12 !== 2 ||
            relativeBass(next, config.keyRootPc) !== next.relRoot || isDimIntervals(next.intervals)) continue;
        const passRoot = (cur.relRoot + 1) % 12;
        const dur = cur.durationBeats;
        plans[i] = {
          c0: keepDownbeat(cur, dur - 2),
          c1: { dur: 2.0, relRoot: passRoot, relBass: passRoot, qualityId: 'dim7', roman: '#dim7→', fnLabel: '经过减七桥接', category: 'passing_chromatic', scaleMask: SCALE_WH_DIM, energyLift: 0.03, reason: '经过（半音减七）：全音上行槽位插入半音经过减七顺滑低音线', harmonyStep: 2, step2Module: 'M3_passing', tonalOp: { kind: 'local_color', color: 'passing_chromatic', source: 'M3_passing' } },
          resolveTarget: -1,
        };
        passingUsed++;
      }
    }
    // M3-B: Safe Downward Slash-Bass Walkdown (Pop / PianoSong / R&B, zero sus4 clash!) — strictly bar < section.endBar!
    if (passingUsed < walkBudget && style >= 2 && cz.tier === 'pure_clean') {
      for (let i = 1; i < n - 1 && passingUsed < walkBudget; i++) {
        if (!available(i)) continue;
        const cur = slots[i].chord;
        const curMinor = isMinorQualityIntervals(cur.intervals);
        const hasThird = hasIntervalMod12(cur.intervals, 3) || hasIntervalMod12(cur.intervals, 4);
        const canUpgradeSus = !hasThird && hasIntervalMod12(cur.intervals, 2) &&
          hasIntervalMod12(cur.intervals, 7) && !hasIntervalMod12(cur.intervals, 5);
        if (!hasThird && !canUpgradeSus) continue;
        const invBass = (cur.relRoot + (curMinor ? 3 : 4)) % 12;
        const prevB = relativeBass(slots[i - 1].chord, config.keyRootPc);
        const nextB = relativeBass(slots[i + 1].chord, config.keyRootPc);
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
      }
    }
    return commitHarmonyStage(input, plans, seamOverride, entryPickup);
  }

  const borrowed = runBorrowing(initial);
  const tonicized = runTonicization(borrowed);
  const connected = runPassing(tonicized);
  if (seamOverride?.step2StatsOut) {
    seamOverride.step2StatsOut.used = connected.used;
    seamOverride.step2StatsOut.baseMax = rawMaxStep2Total;
  }

  // The seam editor owns its result. Keep the input template and the earlier passes intact.
  const out = connected.slots.map(({ chord }) => ({ ...chord, intervals: [...chord.intervals] }));
  if (!seamOverride && (l2Mask & HARMONY_L2_CONNECTOR) && !cz.hasNativeTurnaround) {
    connectPhrases(out, config, l2Mask, style, isMinor);
  }
  return out;
}

// M1 owns dominant quality, scale and bass. A repeated major chord can keep
// its written third in the bass while its seventh changes under a held root.
function seamDominant(style: number, minor: boolean, prev: ChordBlueprint, tail: ChordBlueprint,
  head: ChordBlueprint, repeatedFifth: boolean) {
  const root = (head.relRoot + 7) % 12;
  const targetMinor = isMinorQualityIntervals(head.intervals);
  const repeat = repeatedFifth && style >= 3 && !targetMinor;
  const dom = repeat
    ? {qualityId: 'dom7' as const, scaleMask: SCALE_MIXOLYDIAN, use1stInv: true}
    : styleDomChoice(style, targetMinor, false, minor);
  const inverted = allows1stInvBass(dom.use1stInv, root, head.relBass === head.relRoot,
    repeat ? prev.relBass : tail.relBass, tail.relBass);
  return {root, bass: inverted ? (root + 4) % 12 : root, quality: dom.qualityId, scale: dom.scaleMask};
}

interface BridgePlan {
  keepBar1Flags: boolean[];
  pivot?: { section: number; decision: SeamDecision };
}

// Step 3 runs once on the completed bodies. Only a changed ending can add a
// slot. The cursor always skips the insertion and the following entrance.
function connectPhrases(score: ChordBlueprint[], config: GeneratorConfig, mask: number,
  style: number, minor: boolean, palette?: SongPalette, pivot?: BridgePlan['pivot']) {
  let lastChorus: Bridge | undefined;
  const sections = palette?.sections;
  let end = 0;
  for (let index = 0; index < (sections ? sections.length - 1 : 1); ++index) {
    const start = end;
    const section = sections?.[index];
    const nextRole = sections?.[index + 1].slotRef ?? 'none';
    let hasBackdoor = false, hasAeolian = false;
    if (section) {
      while (end < score.length && score[end].cycleIndex === index) {
        const ch = score[end++];
        const tag = ch.tonalOp ?? ch.authoredTag;
        if (tag?.kind !== 'local_color') continue;
        hasBackdoor ||= tag.color === 'backdoor_cadence';
        hasAeolian ||= tag.color === 'aeolian_cadence';
      }
      if (section.seam === 'none' || section.profile === 'in_dom_hold' || section.profile === 'in_vamp_pedal') continue;
    } else end = score.length;
    if (end - start < 2) continue;
    const prev = score[end - 2], tail = score[end - 1];
    const tailTag = tail.tonalOp ?? tail.authoredTag;
    const next = section ? end : 0;
    const head = score[next];
    const ahead = (n: number) => !section || score[next + n]?.cycleIndex === index + 1 ? score[next + n] : undefined;
    const buildup = section?.seam === 'buildup';
    // A pivot is part of the selected shift. A repeated chorus may decline
    // an optional variation, but cannot discard the way back to the home key.
    const decision = pivot?.section === index ? pivot.decision : chooseSeam({
      prev, tail, head, second: ahead(1), third: ahead(2), style, minor, mask, buildup, nextRole,
      hasBackdoor, hasAeolian, tailColor: tailTag?.kind === 'local_color' ? tailTag.color : 'none',
      loop: !section, seed: (config.seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0,
      key: config.keyRootPc, register: GROOVE_MODE_META[config.groove].contract.bassRegisterMidi,
      lastChorus, targetDominant: repeated => seamDominant(style, minor, prev, tail, head, repeated),
      backdoor: backdoorDominant(style),
      intervals: id => CHORD_QUALITY_REGISTRY[id].intervals,
    });
    if (!decision) continue;
    const {kind, first, last, whole} = decision;
    const label = BRIDGE_LABELS[kind];
    if (buildup) {
      section.bridge = label;
      if (nextRole === 'B') lastChorus = kind;
    }
    const domain = head.modalShiftSemitones ?? 0;
    const degree = (head.relRoot - domain + 12) % 12;
    const targetMinor = isMinorQualityIntervals(head.intervals);
    const home = degree === 0 && targetMinor === minor;
    const energy = (lift: number) => tail.sectionEnergy === undefined ? undefined : Math.min(1, tail.sectionEnergy + lift);
    const make = (v: SeamNote, opening: boolean) => {
      let category: ChordCategory = 'diatonic';
      let op: RuntimeTonalOpTag | undefined;
      let scale: number | undefined;
      let roman: string;
      if (kind === 'dim' || kind === 'walk') {
        category = 'passing_chromatic';
        op = {kind: 'local_color', source: 'connector', color: 'passing_chromatic'};
        scale = kind === 'dim' ? SCALE_WH_DIM : tail.chordScaleIntervals;
        roman = kind === 'dim' ? '#dim7→' : tail.roman + '/♭7';
      } else if (kind === 'backdoor' || kind === 'epic') {
        category = 'modal_interchange';
        op = {kind: 'local_color', source: 'connector', color: kind === 'backdoor' ? 'backdoor_cadence' : 'aeolian_cadence'};
        scale = kind === 'backdoor' ? (opening ? SCALE_DORIAN : SCALE_LYDIAN_DOM) : (opening ? SCALE_LYDIAN : SCALE_MIXOLYDIAN);
        roman = kind === 'backdoor' ? (opening ? 'iv9' : style === 1 ? '♭VII9#11' : '♭VII13') : opening ? '♭VI' : '♭VII';
      } else if (opening) {
        const pedal = kind === 'dom_pedal';
        scale = pedal ? (minor ? SCALE_DORIAN : SCALE_LYDIAN) : SCALE_MIXOLYDIAN;
        roman = pedal ? (minor ? 'iv7/V' : 'IVmaj9/V') : minor ? 'V7sus4' : 'V9sus4';
      } else {
        scale = v.scale ?? (minor ? SCALE_PHRYGIAN_DOM : SCALE_MIXOLYDIAN);
        if (home) {
          op = {kind: 'home_dominant', source: 'connector'};
          roman = 'V' + CHORD_QUALITY_REGISTRY[v.quality].suffix;
        } else {
          category = 'secondary_dominant';
          op = {kind: 'tonicization', source: 'connector', relTarget: head.relRoot,
            targetMinor, phase: 'dom_v', chainLen: 2, targetOffset: 1};
          roman = 'V/' + targetRomanLabel(degree, targetMinor);
        }
        if (v.root !== v.bass) roman += ' (1转)';
      }
      const ch = createChordBlueprint(tail.cycleIndex, tail.cycleLabel, whole ? 4 : 2, v.root, v.bass,
        v.quality, roman, label, category, '连接器 · ' + label, 3);
      ch.chordScaleIntervals = scale;
      ch.tonalOp = op;
      ch.sectionEnergy = energy(buildup ? (opening || whole ? 0.08 : 0.12) : 0.05);
      if (domain) {
        ch.borrowScope = head.borrowScope;
        ch.modalShiftSemitones = domain;
        ch.modalDomainLabel = head.modalDomainLabel;
      }
      return ch;
    };
    const finish = make(last, false);
    if (whole) score[end - 1] = finish;
    else {
      const downbeat = first ? make(first, true) : {...tail, durationBeats: 2, sectionEnergy: energy(buildup ? 0.08 : 0)};
      if (pivot?.section === index) downbeat.bassPivot = true;
      score.splice(end - 1, 1, downbeat, finish);
      ++end;
    }
  }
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

function relativeChord(local: LocalChord, target: number, beats: number) {
  const ch = createChordBlueprint(0, '', beats, (target + local.root) % 12, (target + local.bass) % 12,
    local.quality, local.roman, '段落和声');
  ch.chordScaleIntervals = local.scale;
  return ch;
}

// A sliced or sustained dominant inherits its function from the actual landing.
function authoredDominantTag(head: ChordBlueprint, minor: boolean, offset = 1): RuntimeTonalOpTag {
  const targetMinor = isMinorQualityIntervals(head.intervals);
  if (head.relRoot === 0 && targetMinor === minor) return { kind: 'home_dominant', source: 'authored' };
  return {
    kind: 'tonicization', source: 'authored', relTarget: head.relRoot, targetMinor,
    phase: 'dom_v', chainLen: 2, targetOffset: offset,
  };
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
 * M2.2 乐句借用与 M2.3 段落借用（Bridge-only，边界共同音与属解决评分门控）：
 * - 大调：Aeolian (+3 bIII) / Mixolydian (+5 IV 桥段) / Phrygian (+8 bVI，需共同音门控)
 * - 小调：Subdominant (+5 iv 桥段) / Ionian (+9 平行大调关系小调，需共同音门控) / Mixolydian (+2 仅爵士)
 * - 严格限定在桥段 C（不移调主歌 A2），并保护阶梯斜杠低音不被 keepBar1 截断。
 */
function planSongModalInterchange(
  sections: SongSection[],
  raw: readonly (readonly (readonly ChordBlueprint[])[])[],
  style: GrooveStyleBankId,
  isMinor: boolean,
  seed: number,
  mask: number,
  keyRootPc: number
): BridgePlan {
  const keepBar1Flags = new Array<boolean>(sections.length).fill(false);
  const styleIdx = STYLE_TO_INDEX[style];
  if ((mask & HARMONY_L2_BORROW) === 0 || styleIdx === 0) return {keepBar1Flags};

  let cIdx = -1;
  for (let i = 1; i < sections.length - 1; i++) {
    if (sections[i].profile === 'C') {
      const tier = classifyTemplateHarmonyTier(sections[i].template);
      if (tier !== 'parallel_borrow') {
        cIdx = i;
        break;
      }
    }
  }
  if (cIdx < 0) return {keepBar1Flags};

  const toSummary = (ch: ChordBlueprint): BorrowChordSummary => {
    const effBass =
      ch.fixedBassPc !== undefined
        ? ((ch.fixedBassPc - keyRootPc) % 12 + 12) % 12
        : ch.relBass;
    return {
      relRoot: ch.relRoot,
      relBass: effBass,
      qualityId: ch.qualityId,
      intervals: ch.intervals,
      category: ch.category,
      durationHalfBeats: Math.round(ch.durationBeats * 2),
    };
  };

  const bridge = sections[cIdx];
  const prevSecBars = raw[cIdx - 1];
  const bridgeBars = raw[cIdx];
  const nextSecBars = raw[cIdx + 1];
  if (!prevSecBars?.length || !bridgeBars?.length || !nextSecBars?.length) return {keepBar1Flags};

  const prevTailCh = prevSecBars[prevSecBars.length - 1].at(-1)!;
  const bridgeHeadCh = bridgeBars[0][0];
  const bridgeTailCh = bridgeBars[bridgeBars.length - 1].at(-1)!;
  const nextHeadCh = nextSecBars[0][0];

  const firstHalfFlat = bridgeBars.slice(0, Math.min(4, bridgeBars.length)).flat();
  const bridgeSecondCh = firstHalfFlat.length > 1 ? firstHalfFlat[1] : null;
  let slashCount = 0;
  for (let k = 0; k < firstHalfFlat.length; k++) {
    const s = toSummary(firstHalfFlat[k]);
    if (s.relBass !== s.relRoot) slashCount++;
  }
  const headSum = toSummary(bridgeHeadCh);
  const secSum = bridgeSecondCh ? toSummary(bridgeSecondCh) : null;
  const hasStepwiseBass =
    headSum.relBass !== headSum.relRoot ||
    (secSum !== null && secSum.relBass !== secSum.relRoot) ||
    slashCount >= 2;

  const bridgeBar4Ch = bridge.bars === 8 && bridgeBars[3]?.length ? bridgeBars[3].at(-1)! : null;
  const bridgeBar5Ch = bridge.bars === 8 && bridgeBars[4]?.length ? bridgeBars[4][0] : null;
  const tier = classifyTemplateHarmonyTier(bridge.template);
  const axisTierCode: 0 | 1 | 2 = tier === 'diatonic' ? 0 : tier === 'tonicize_only' ? 1 : 2;

  // There is exactly one transposition whose direct bass exit spans a
  // tritone. Ask M3 to plan both legs before allowing M2 to score that shift.
  const tail = toSummary(bridgeTailCh), head = toSummary(nextHeadCh);
  const shift = (head.relBass - tail.relBass + 6 + 12) % 12;
  const previous = bridgeBars.at(-2)?.at(-1);
  let pivot: SeamDecision | undefined;
  if (shift && previous && bridge.seam !== 'none' && (mask & HARMONY_L2_CONNECTOR) &&
      tail.durationHalfBeats === 8 && (hasDominant7Intervals(tail.intervals) || hasDom7SusIntervals(tail.intervals))) {
    const shifted = (ch: ChordBlueprint): ChordBlueprint => ({
      ...ch, relRoot: (ch.relRoot + shift) % 12, relBass: (toSummary(ch).relBass + shift) % 12,
      modalShiftSemitones: shift, step2Module: 'M2_borrow',
    });
    const prev = shifted(previous), last = shifted(bridgeTailCh);
    const arrival = { ...nextHeadCh, relBass: head.relBass };
    const [,second,third] = nextSecBars.slice(0, 3).flat();
    pivot = chooseSeam({
      prev, tail: last, head: arrival, second, third, style: styleIdx, minor: isMinor, mask,
      buildup: bridge.seam === 'buildup', nextRole: sections[cIdx + 1].slotRef, loop: false,
      hasBackdoor: false, hasAeolian: false, tailColor: 'none', seed, key: keyRootPc,
      register: GROOVE_MODE_META[style].contract.bassRegisterMidi,
      targetDominant: repeated => seamDominant(styleIdx, isMinor, prev, last, arrival, repeated),
      backdoor: backdoorDominant(styleIdx), intervals: id => CHORD_QUALITY_REGISTRY[id].intervals,
    });
  }
  const decision = chooseDomainShift({
    style: styleIdx,
    isMinor,
    seed,
    bridgeBars: bridge.bars,
    bridgeAxisTier: axisTierCode,
    hasStepwiseBass,
    prevTail: toSummary(prevTailCh),
    bridgeHead: headSum,
    bridgeSecond: secSum,
    bridgeBar4: bridgeBar4Ch ? toSummary(bridgeBar4Ch) : null,
    bridgeBar5: bridgeBar5Ch ? toSummary(bridgeBar5Ch) : null,
    bridgeTail: tail, nextHead: head,
    pivot: pivot && { shift, root: pivot.last.root, bass: pivot.last.bass,
      intervals: CHORD_QUALITY_REGISTRY[pivot.last.quality].intervals },
  });

  if (decision.shift === 0) return {keepBar1Flags};

  const domainLabel = formatModalDomainLabel(keyRootPc, decision.shift, isMinor);
  bridge.borrowScope = decision.phraseCut ? BorrowScope.Phrase : BorrowScope.Section;
  if (decision.phraseCut) bridge.modalPhraseStart = 5;
  bridge.modalShiftSemitones = decision.shift;
  bridge.modalSustainFromPrev = false;
  bridge.modalDomainLabel = domainLabel;
  keepBar1Flags[cIdx] = decision.keepBar1;
  return { keepBar1Flags, pivot: pivot && decision.shift === shift ? { section: cIdx, decision: pivot } : undefined };
}

function assembleSongProgressionBlueprints(config: GeneratorConfig, mask: number, minor: boolean) {
  const style = GROOVE_MODE_META[config.groove].bankGroove;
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
          bp.tonalOp = authoredDominantTag(opening, minor, Math.max(1, sec.bars - b));
        } else if (sec.profile === 'out_plagal_cadence' && b === 1) {
          bp.category = 'modal_interchange';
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

  // Plan M2.2/M2.3 borrowing (Bridge-only, boundary-scored with stepwise-bass keepBar1 guard) BEFORE Step 3 targets are resolved
  const { keepBar1Flags: secKeepBar1, pivot } = planSongModalInterchange(sections, raw, style, minor, config.seed, mask, config.keyRootPc);
  const secShifts = sections.map(sec => sec.modalShiftSemitones ?? 0);
  const secEntryShifts = sections.map((_, idx) => (secKeepBar1[idx] || sections[idx].borrowScope === BorrowScope.Phrase ? 0 : secShifts[idx]));

  const roleTotal: Record<'A' | 'B' | 'C', number> = { A: 0, B: 0, C: 0 };
  for (const sec of sections) {
    if (sec.slotRef === 'A' || sec.slotRef === 'B' || sec.slotRef === 'C') roleTotal[sec.slotRef]++;
  }
  const roleSeen: Record<'A' | 'B' | 'C', number> = { A: 0, B: 0, C: 0 };
  const savedBody: Partial<Record<'A' | 'B', { chords: ChordBlueprint[]; used: number; baseMax: number }>> = {};
  const a2WillShift = sections.some(s => s.slotRef === 'A' && (s.modalShiftSemitones ?? 0) > 0);

  const blueprints: ChordBlueprint[] = [];
  for (const [i, sec] of sections.entries()) {
    // Section i+1's opening chord (shifted if section i+1 enters shifted without keeping Bar-1 tonic!)
    const next = raw[i + 1]?.[0][0];
    const target = next && { relRoot: (next.relRoot + secEntryShifts[i + 1]) % 12 };
    const seed = (config.seed ^ Math.imul(i + 1, 0x9e3779b9)) >>> 0;
    let repriseStage: RepriseStage = 0;
    if (sec.slotRef === 'A' || sec.slotRef === 'B' || sec.slotRef === 'C') {
      const seen = roleSeen[sec.slotRef]++;
      if (roleTotal[sec.slotRef] > 1) {
        repriseStage = seen === 0 ? 1 : seen === 1 ? 2 : 3;
      } else if (sec.slotRef === 'A') {
        repriseStage = SINGLE_VERSE;
      }
    }

    // Repair secondary dominants orphaned purely by Step-1 intro/outro bar slicing (before Step 2 runs)
    const tplBars = TEMPLATE_META[sec.template].bars;
    const sources = rawBarSource[i];
    const pedals = rawBarPedal[i];
    for (let b = 0; b < sec.bars; b++) {
      const prevBar = raw[i][b];
      if (!prevBar.length || sources[b] < 0) continue;
      // The inter-section boundary is reserved for the final M3 pass.
      const head = raw[i][b + 1]?.[0];
      const broken = sources[b + 1] < 0 || sources[b + 1] !== (sources[b] + 1) % tplBars;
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
        const op = authoredDominantTag(head, minor);
        const home = op.kind === 'home_dominant';
        const roman = home ? 'V' + CHORD_QUALITY_REGISTRY[dom.qualityId].suffix : 'V/' + tgtLabel;
        const rep = createChordBlueprint(
          0, tail.cycleLabel, tail.durationBeats, domRoot, domBass, dom.qualityId,
          roman + (use1stInv ? ' (1转)' : ''),
          '前奏循环重定向',
          home ? 'diatonic' : 'secondary_dominant',
          `原谱截取重定向至下小节 ${tgtLabel}`, 1
        );
        rep.chordScaleIntervals = dom.scaleMask;
        rep.tonalOp = op;
        prevBar[0] = rep;
      }
    }

    // Flatten section canvas: reprises (A2/B2/A3) inherit prior finalized body
    // bars (0 .. bars-2) cleanly, appending a fresh final bar for their own seam.
    const inherited = (repriseStage === 2 || repriseStage === 3) && (sec.slotRef === 'A' || sec.slotRef === 'B')
      ? savedBody[sec.slotRef]
      : undefined;
    let step1Flat: ChordBlueprint[];
    if (inherited && sec.bars > 1) {
      let beatPos = 0;
      const bodyChords = inherited.chords.map(ch => {
        const bIdx = Math.min(sec.bars - 2, Math.floor((beatPos + 1e-6) / 4));
        beatPos += ch.durationBeats;
        return {
          ...ch,
          intervals: [...ch.intervals],
          cycleIndex: i,
          cycleLabel: sec.label,
          sectionEnergy: sec.directives[bIdx].energy,
        };
      });
      const tailBar = raw[i][sec.bars - 1].map(ch => ({
        ...ch,
        intervals: [...ch.intervals],
        cycleIndex: i,
        cycleLabel: sec.label,
        harmonyStep: ch.harmonyStep ?? (1 as const),
        sectionEnergy: sec.directives[sec.bars - 1].energy,
      }));
      step1Flat = [...bodyChords, ...tailBar];
    } else {
      step1Flat = raw[i].flatMap((row, b) =>
        row.map(ch => ({
          ...ch,
          cycleIndex: i,
          cycleLabel: sec.label,
          harmonyStep: ch.harmonyStep ?? (1 as const),
          sectionEnergy: sec.directives[b].energy,
        }))
      );
    }

    // =========================================================================
    // STEP 2 · M2.2 / M2.3 (保留一级开头或整段/延续切换至同主音关系调域)
    // Preserve the source category for the in-domain Step 2 analysis.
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
        if (!ch.step2Module) {
          ch.harmonyStep = 2;
          ch.step2Module = 'M2_borrow';
        }
        const label = BORROW_LABEL[sec.borrowScope!];
        if (ch.category === 'diatonic') ch.functionLabel = label;
        const entry = sec.modalSustainFromPrev ? '延续上段' : secKeepBar1[i] ? '保留一级后切换'
          : sec.borrowScope === BorrowScope.Phrase ? '后四小节' : '整段切换';
        ch.mutationReason = `${label} · ${entry} · ${domainLabel}`;
      }
    }

    // =========================================================================
    // STEP 2: complete each body and save its reprise before crossing any section boundary.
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
          : (repriseStage === 1 && sec.slotRef === 'A' && a2WillShift)
            ? (mask & ~HARMONY_L2_BORROW)
            : mask;
    const step2Stats = { used: 0, baseMax: 0 };
    const secChords = applyUnifiedLayer2Harmony(step1Flat, config, createRng(seed), secMask, {
      isMinorOverride: minor,
      nextSectionTarget: target ?? null,
      seam: sec.seam,
      seamOnly: isGentleIntro,
      repriseStage,
      inheritedStep2Used: inherited?.used ?? 0,
      baseMaxStep2: inherited?.baseMax,
      step2StatsOut: step2Stats,
    });
    if ((repriseStage === 1 || (repriseStage === 2 && modalShift === 0)) &&
        (sec.slotRef === 'A' || sec.slotRef === 'B') && sec.bars > 1) {
      const bodySlice = sliceBeats(secChords, 0, (sec.bars - 1) * 4).map(ch => ({
        ...ch,
        intervals: [...ch.intervals],
      }));
      savedBody[sec.slotRef] = {
        chords: bodySlice,
        used: repriseStage === 1 ? step2Stats.used : (inherited?.used ?? 0) + step2Stats.used,
        baseMax: repriseStage === 1 ? step2Stats.baseMax : (inherited?.baseMax ?? step2Stats.baseMax),
      };
    }

    sec.borrowScope ??= secChords.some(ch => ch.step2Module === 'M2_borrow') ? BorrowScope.Local : BorrowScope.None;
    for (const ch of secChords) if (ch.modalShiftSemitones) ch.borrowScope = sec.borrowScope;
    blueprints.push(...secChords);
  }
  if (mask & HARMONY_L2_CONNECTOR) {
    connectPhrases(blueprints, config, mask, STYLE_TO_INDEX[style], minor, palette, pivot);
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
  const rhLaybackMs = clampSignedMs(contract.rhLaybackBeats, COMP_RH_POCKET_MS);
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
        if ((tag?.kind === 'mode_shift' || tag?.kind === 'local_color') && tag.mode) {
          borrowedFrom = tag.mode + ' ' + ch.roman;
        } else if (!isMinor) {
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
                  : rel === 8 ? (isMin ? 'relative minor iv' : 'lydian bVI')
                    : 'parallel major';
        }
      }
    } else if (ch.category === 'passing_chromatic') {
      if (isDim7) {
        tsd = 'D';
        borrowedSource = 'chromatic_color';
        mustResolve = !!next && (next.rootPc - ch.rootPc + 12) % 12 === 1;
        borrowedFrom = 'passing dim7';
      } else if (isDom7) {
        tsd = 'D';
        borrowedSource = 'chromatic_color';
        mustResolve = resolvesSub && !!next;
        if (mustResolve && next) localCenter = next.rootPc;
        borrowedFrom = resolvesSub ? 'tritone substitution' : 'special dominant';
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
    if (c.harmonyStep === 3 && c.cycleIndex !== b.cycleIndex && c.category === 'passing_chromatic') {
      c.bassDirection = isDim7Intervals(c.intervals) ? 1 : -1;
    }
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
  config = Object.freeze({ ...config, ...(config.instrumentWhitelist && {
    instrumentWhitelist: snapshotInstrumentWhitelist(config.instrumentWhitelist),
  }) });
  const assembledSong = isAssembledSongMode(config.songAssembly);
  const minor = (assembledSong ? config.songMinor : undefined) ?? isMinorTemplate(config.template);
  const band = resolveL1Band(config, minor);
  const effectiveL2Mask = resolveEffectiveL2Mask(config);
  const originalH44 = !assembledSong && isH44Template(config.template);
  const authoredForm = !assembledSong && isSongForm(config.template);

  let mutated: ChordBlueprint[];
  let songPalette: SongPalette | undefined;
  if (assembledSong) {
    const assembled = assembleSongProgressionBlueprints(config, effectiveL2Mask, minor);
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

    const chord: ChordEvent = {
      id: `ch-${idx}`,
      compTexture: songPalette && directives && config.autoSectionArrangement !== false
        ? sectionTexture(songPalette.style, config.groove, directives[Math.floor(currentBeat/4)].tier) : undefined,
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
      ...(bp.bassPivot && { bassPivot: bp.bassPivot }),
    };

    score.push(chord);
    currentBeat += bp.durationBeats;
  });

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
  const plan = planArrangement(config, score, songPalette, barEnergies, band, authoredForm, originalH44, avoidMasks);
  const structure = songPalette && buildSectionPlan(songPalette, config.keyRootPc, plan);
  if (songPalette) {
    for (const section of songPalette.sections) {
      Object.freeze(section);
    }
    Object.freeze(songPalette.sections);
    Object.freeze(songPalette);
  }
  return Object.freeze({ ...plan, config, structure, songPalette, authoredForm, originalH44, totalBeats: currentBeat });
}

/** L4 projects each group once. PAD still inspects the sounding intervals for its collision check. */
export function performArrangement(score: ReturnType<typeof generateArrangementScore>): ProgressionResult {
  const { plan, drumScore, bassScore, comp, phrased, fillBars, padScore } = score;
  const { config, contract, instruments, songPalette, totalBars, totalBeats: currentBeat } = plan;
  const project = (grid: number) => warpBeatByGrooveContract(grid, 'HARMONY', contract, false, config.tempoBpm);
  const chords = score.chords.map((ch, i) => {
    const beatStart = project(ch.timing.gridStart);
    const end = i+1 < plan.slots.length ? project(plan.slots[i+1].timing.gridStart) : currentBeat;
    return { ...ch, beatStart, durationBeats: end - beatStart };
  });
  const drums = performDrums(drumScore, warpBeatByGrooveContract);
  const { activeBassEnabled } = bassScore;
  const bassTimbre = instruments.bass.timbre;
  const bassProgram = instruments.bass.program;
  const bassNotes = performBass(bassScore, warpBeatByGrooveContract, config.tempoBpm);
  const cleanBassNotes = closeNoteGates(bassNotes, () => 0, currentBeat, 1, config.tempoBpm);
  const pianoClock = (grid: number, piano: number) =>
    warpBeatByGrooveContract(grid, piano ? 'RH' : 'HARMONY', contract, !!piano, config.tempoBpm);
  let phrasedNotes = performComp(phrased.notes, pianoClock, config.tempoBpm, contract.humanizeMaxBeats);
  const stops = new Map<string, { cut: number; end: number }>();
  for (const { harmony, release } of plan.slots) {
    if (!release.stopBar) continue;
    const limit = plan.bars[release.stopBar-1].comp.releaseBy!;
    stops.set(harmony.id, { cut: Math.round(project(limit) * MIDI_PPQN) / MIDI_PPQN, end: release.stopBar * 4 });
  }
  if (stops.size) {
    phrasedNotes = phrasedNotes.filter(n => {
      const stop = stops.get(n.chordId);
      if (!stop || n.startBeat >= stop.end) return true;
      const { cut } = stop;
      if (n.startBeat >= cut - 0.04) return false;
      if (n.startBeat + n.durationBeats > cut)
        n.durationBeats = cut - n.startBeat;
      return true;
    });
  }
  const cleanNotes = closeNoteGates(phrasedNotes, n => n.midi, currentBeat, 1, config.tempoBpm);
  const pedals = generatePedalsForTexture(chords, config.groove, { notes: cleanNotes, slots: plan.slots, project });

  const padRes = performPadScore(padScore, project, cleanBassNotes, cleanNotes, config.tempoBpm);
  const { padNotes, padCcEvents, padModeLabel, activePadEnabled } = padRes;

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
    drumProgram: instruments.drum.program,
    bassNotes: cleanBassNotes,
    bassTimbre,
    pianoProgram: instruments.comp.program,
    bassProgram,
    activeBassEnabled,
    padNotes,
    padCcEvents,
    padProgram: instruments.pad.program,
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
