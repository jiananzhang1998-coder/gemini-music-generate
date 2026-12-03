import {
  BackbeatMode,
  BassFeelMode,
  BassFillAction,
  BpmAlignedPocketMetrics,
  ChordCategory,
  ChordEvent,
  ChordQualityId,
  CompArticulationMode,
  CompFillAction,
  CompLhAdaptMode,
  DrumKitVariantIndex,
  FillArchetypeId,
  GeneratorConfig,
  GrooveContract,
  GrooveGridMode,
  GrooveModeId,
  PianoFillArchetypeId,
  PianoNoteEvent,
  ProgressionResult,
  RhythmAlignmentRole,
  SustainPedalEvent,
  TemplateId,
} from './types';
import {
  ALL_20_GROOVE_DRUM_KITS,
  beatsToStepMask,
  beatToMasterTick,
  bits,
  buildHarmonyContextFrame,
  createMasterClockSpec,
  ESP32_CLOCK_PPQN,
  ESP32_TICKS_PER_BAR,
  findChordContractNeighborMidi,
  getChordContractPitchClasses,
  getGrooveDrumKit,
  GROOVE_DRUM_KIT_BANK,
  GROOVE_DRUM_KITS,
  GROOVE_MODE_META,
  GROOVE_MODES,
  GROOVE_STYLE_META,
  GROOVE_STYLE_ORDER,
  HarmonyContextFrame,
  maskToStepBeats,
  renderDrumTrackForGroove,
  snapBeatToGrooveKickAnchor,
  solveChordContractInnerGuideMidi,
  solveChordContractPassingUpperMidi,
  solveChordContractWideTenthMidi,
} from './corpus100';
import {
  AUDITION_TEXTURE_META,
  AUDITION_TEXTURE_ORDER,
  buildVoiceLedCompVoicing,
  DEFAULT_AUDITION_BY_GROOVE,
  generatePedalsForTexture,
  getGroovePianoTexture,
  GROOVE_PIANO_TEXTURE_BANK,
  GroovePianoTextureSpec,
  renderAuditionPianoNotes,
  renderSignaturePianoComp,
  SIGNATURE_15_PIANO_TEXTURES,
  SignatureTextureId,
  VoiceLedCompVoicing,
} from './pianoCompPrimitives';

import {
  applyCompLhBassCoexistence,
  BASS_STYLE_PROFILES,
  generateBassTrack,
  shouldEnableBassForChord,
} from './bassPadEngine';

export {
  ALL_20_GROOVE_DRUM_KITS,
  applyCompLhBassCoexistence,
  AUDITION_TEXTURE_META,
  AUDITION_TEXTURE_ORDER,
  BASS_STYLE_PROFILES,
  beatsToStepMask,
  beatToMasterTick,
  bits,
  buildHarmonyContextFrame,
  buildVoiceLedCompVoicing,
  createMasterClockSpec,
  DEFAULT_AUDITION_BY_GROOVE,
  ESP32_CLOCK_PPQN,
  ESP32_TICKS_PER_BAR,
  findChordContractNeighborMidi,
  generateBassTrack,
  generatePedalsForTexture,
  getChordContractPitchClasses,
  getGrooveDrumKit,
  getGroovePianoTexture,
  GROOVE_DRUM_KIT_BANK,
  GROOVE_DRUM_KITS,
  GROOVE_MODE_META,
  GROOVE_MODES,
  GROOVE_PIANO_TEXTURE_BANK,
  GROOVE_STYLE_META,
  GROOVE_STYLE_ORDER,
  maskToStepBeats,
  renderAuditionPianoNotes,
  renderSignaturePianoComp,
  shouldEnableBassForChord,
  SIGNATURE_15_PIANO_TEXTURES,
  snapBeatToGrooveKickAnchor,
  solveChordContractInnerGuideMidi,
  solveChordContractPassingUpperMidi,
  solveChordContractWideTenthMidi,
};
export type {
  GroovePianoTextureSpec,
  HarmonyContextFrame,
  SignatureTextureId,
  VoiceLedCompVoicing,
};

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const LOCKED_SECONDARY_DOMINANT_PROB = 0.3;
export const LOCKED_MODAL_INTERCHANGE_PROB = 0.3;
export const LOCKED_RHYTHMIC_DISPLACEMENT = true;

export const KEY_OPTIONS: Array<{ pc: number; label: string; name: string }> = [
  { pc: 0, label: 'C 大调', name: 'C' },
  { pc: 2, label: 'D 大调', name: 'D' },
  { pc: 3, label: 'Eb 大调', name: 'Eb' },
  { pc: 5, label: 'F 大调', name: 'F' },
  { pc: 7, label: 'G 大调', name: 'G' },
  { pc: 8, label: 'Ab 大调', name: 'Ab' },
  { pc: 9, label: 'A 大调', name: 'A' },
  { pc: 10, label: 'Bb 大调', name: 'Bb' },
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
}

export const CHORD_QUALITY_REGISTRY: Record<ChordQualityId, ChordQualityContractSpec> = {
  maj: {
    id: 'maj',
    cEnumName: 'QUAL_MAJ',
    suffix: '',
    intervals: [0, 4, 7],
    description: '大三和弦 (1-3-5)',
  },
  min: {
    id: 'min',
    cEnumName: 'QUAL_MIN',
    suffix: 'm',
    intervals: [0, 3, 7],
    description: '小三和弦 (1-b3-5)',
  },
  add9: {
    id: 'add9',
    cEnumName: 'QUAL_ADD9',
    suffix: 'add9',
    intervals: [0, 4, 7, 14],
    description: '加九大三和弦 (1-3-5-9)',
  },
  add9_paren: {
    id: 'add9_paren',
    cEnumName: 'QUAL_ADD9_PAREN',
    suffix: '(add9)',
    intervals: [0, 4, 7, 14],
    description: '斜线/括号加九和弦 (1-3-5-9)',
  },
  maj7: {
    id: 'maj7',
    cEnumName: 'QUAL_MAJ7',
    suffix: 'maj7',
    intervals: [0, 4, 7, 11],
    description: '大七和弦 (1-3-5-7，严格四音合同)',
  },
  maj9: {
    id: 'maj9',
    cEnumName: 'QUAL_MAJ9',
    suffix: 'maj9',
    intervals: [0, 4, 7, 11, 14],
    description: '大九和弦 (1-3-5-7-9)',
  },
  maj9_sh11: {
    id: 'maj9_sh11',
    cEnumName: 'QUAL_MAJ9_SH11',
    suffix: 'maj9(#11)',
    intervals: [0, 4, 7, 11, 14, 18],
    description: 'Lydian 升十一大九和弦 (1-3-5-7-9-#11)',
  },
  m7: {
    id: 'm7',
    cEnumName: 'QUAL_MIN7',
    suffix: 'm7',
    intervals: [0, 3, 7, 10],
    description: '小七和弦 (1-b3-5-b7，严格四音合同)',
  },
  m9: {
    id: 'm9',
    cEnumName: 'QUAL_MIN9',
    suffix: 'm9',
    intervals: [0, 3, 7, 10, 14],
    description: '小九和弦 (1-b3-5-b7-9)',
  },
  m11: {
    id: 'm11',
    cEnumName: 'QUAL_MIN11',
    suffix: 'm11',
    intervals: [0, 3, 7, 10, 14, 17],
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
    intervals: [0, 3, 7, 9, 14],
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
    intervals: [0, 3, 6, 10],
    description: '半减七和弦 (1-b3-b5-b7，严格四音合同)',
  },
  dim7: {
    id: 'dim7',
    cEnumName: 'QUAL_DIM7',
    suffix: 'dim7',
    intervals: [0, 3, 6, 9],
    description: '减七和弦 (1-b3-b5-bb7)',
  },
  dom7: {
    id: 'dom7',
    cEnumName: 'QUAL_DOM7',
    suffix: '7',
    intervals: [0, 4, 7, 10],
    description: '大小七属和弦 (1-3-5-b7，严格四音合同)',
  },
  dom9: {
    id: 'dom9',
    cEnumName: 'QUAL_DOM9',
    suffix: '9',
    intervals: [0, 4, 7, 10, 14],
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
    intervals: [0, 5, 7, 10],
    description: '属七挂四和弦 (1-4-5-b7)',
  },
  dom9sus4: {
    id: 'dom9sus4',
    cEnumName: 'QUAL_DOM9SUS4',
    suffix: '9sus4',
    intervals: [0, 5, 7, 10, 14],
    description: '属九挂四和弦 (1-4-5-b7-9)',
  },
  dom6_9: {
    id: 'dom6_9',
    cEnumName: 'QUAL_MAJ69',
    suffix: '6(9)',
    intervals: [0, 4, 7, 9, 14],
    description: '大六九和弦 (1-3-5-6-9)',
  },
  dom7b9: {
    id: 'dom7b9',
    cEnumName: 'QUAL_DOM7B9',
    suffix: '7(b9)',
    intervals: [0, 4, 7, 10, 13],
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

export const TEMPLATE_ORDER: TemplateId[] = [
  // 7 Pure 4-Bar Square 4/4 Loops (16 Beats)
  '1645',
  'pot_4bar',
  'spot_4bar',
  'straight_251_4bar',
  'lady_bird_turnaround',
  'backdoor_cadence',
  'minor_cesh_4bar',
  // 8-Bar Complete 4/4 Progressions (32 Beats = Brick A + Brick B)
  '4536251',
  'canon',
  'jazz',
  'autumn_leaves',
  'take_a_train',
  'blue_bossa',
  'all_the_things',
  'coltrane_changes',
  'rhythm_changes_a',
  'rhythm_changes_b',
  'minor_blues_sad',
  'bossa_girl_ipanema',
  'starlight_brick',
  'pennies_turnaround',
  'neo_soul_chromatic',
  'andalusian_epic',
  'modal_dorian_so_what',
  'gospel_plagal_walk',
  // Extended Square Forms (12-Bar Blues & 32-Bar Suite)
  'jazz_blues_12bar',
  'nested',
];

export const TEMPLATE_META: Record<
  TemplateId,
  {
    title: string;
    subtitle: string;
    description: string;
    bars: 4 | 8 | 12 | 32;
    brickFormula: string;
    brickCategory: '核心流行与嵌套' | 'Impro-Visor 爵士砖块' | 'Neo-Soul / 电影 / 蓝调';
  }
> = {
  // ---- 7 Pure 4-Bar Loops (16 Beats, 4/4) ----
  '1645': {
    title: '1-6-4-5 抒情循环 (4小节)',
    subtitle: 'Iadd9 | vim9 | IVmaj9 | V6(9)',
    description:
      '4/4 拍最经典的 4 小节流行叙事循环（每小节 1 个和弦，共 16 拍），开阔留白，适合所有流行与抒情织体。',
    bars: 4,
    brickFormula: '4小节单循环 · 流行 I-vi-IV-V',
    brickCategory: '核心流行与嵌套',
  },
  pot_4bar: {
    title: 'POT(var 1) 经典回转 1-6-2-5 (4小节)',
    subtitle: 'Imaj9 | VI7(b9) | iim9 | V13',
    description:
      'Impro-Visor My.dictionary 官方 POT(var 1) 标准 4 小节展开（Plain Ol’ Turnaround：I - VI7 - ii - V），爵士世界最核心的四小节回转砖块。',
    bars: 4,
    brickFormula: '4小节 Brick · POT(var 1) (I - VI7 - ii - V)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  spot_4bar: {
    title: 'SPOT(main) 悬浮回转 3-6-2-5 (4小节)',
    subtitle: 'iiim7 | VI9(b13) | iim9 | V13',
    description:
      'Impro-Visor My.dictionary 官方 SPOT(main) 标准展开（Suspended Turnaround：Straight-Approach D + Straight-Approach C，以 iii 级取代 I 级起步）。',
    bars: 4,
    brickFormula: '4小节 Brick · SPOT(main) (iii - VI7 - ii - V)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  straight_251_4bar: {
    title: 'Straight-Cadence + Dropback (4小节)',
    subtitle: 'iim9 | V13 | Imaj9 | vim9',
    description:
      '严格对应 Impro-Visor My.dictionary 官方 Straight-Cadence-with-Dropback 砖块（Dm7 - G7 - C - Am7），每小节 1 个和弦共 16 拍。',
    bars: 4,
    brickFormula: '4小节 Brick · Straight-Cadence-with-Dropback (ii-V-I-vi)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  lady_bird_turnaround: {
    title: 'Ladybird-Turnaround 四大九 (4小节)',
    subtitle: 'Imaj9 | bIIImaj9 | bVImaj9 | bIImaj9',
    description:
      '严格对应 My.dictionary 的 Ladybird-Turnaround(main) 与 LadyBird.ls 第 15-16 小节（CM7 - EbM7 - AbM7 - DbM7），扩展为 4 小节方整循环。',
    bars: 4,
    brickFormula: '4小节 Brick · Ladybird-Turnaround(main) (I-bIII-bVI-bII)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  backdoor_cadence: {
    title: 'Yardbird 后门解决 IV-iv-bVII7-I (4小节)',
    subtitle: 'IVmaj9 | ivm9 | bVII9(#11) | Imaj9',
    description:
      '对应 Impro-Visor My.dictionary 的 Yardbird-Cadence(main)（Fm7 - Bb7 - C）前接 IV 级构成标准 4 小节后门解决（如 There Will Never Be Another You 第 9-11 小节）。',
    bars: 4,
    brickFormula: '4小节 Brick · IV + Yardbird-Cadence(main) (IV-ivm-bVII7-I)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  minor_cesh_4bar: {
    title: 'Descending-Minor-CESH (4小节)',
    subtitle: 'im | im(maj7) | im7 | im6',
    description:
      '严格对应 My.dictionary 的 Descending-Minor-CESH(4 step) 与 MyFunnyValentine.ls 第 1-4 小节：小调根音保持，内声部 1 -> 7 -> b7 -> 6 半音下行。',
    bars: 4,
    brickFormula: '4小节 Brick · Descending-Minor-CESH(4 step)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },

  // ---- 18 Complete 8-Bar Progressions (32 Beats = Brick A + Brick B) ----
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
  jazz: {
    title: 'Straight + Yardbird 爵士 8小节',
    subtitle: 'iim9 - V13 - Imaj9 - V9/IV | IVmaj9 - ivm9/bVII9#11 - Imaj9 - V7alt/ii',
    description:
      'Impro-Visor 标准 8 小节双砖块拼接：前 4 小节 Straight-Cadence 接 V9/IV 跳板，后 4 小节 IV 接入 Yardbird-Cadence(iv-bVII7-I) 与 Dropback。',
    bars: 8,
    brickFormula: '前4小节(Straight+V/IV) + 后4小节(IV+Yardbird+Dropback)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  autumn_leaves: {
    title: 'Autumn Leaves 枯叶 8小节',
    subtitle: 'iim9 - V13 - Imaj9 - IVmaj9#11 | viim7b5 - III7b9 - vim9 - vim6(9)',
    description:
      '严格对应 My.dictionary 的 Autumn-Leaves-Opening(with overrun) 与 insights/AutumnLeaves.ls 前 8 小节：大调 Overrun（ii-V-I-IV）接关系小调 Sad-Cadence。',
    bars: 8,
    brickFormula: '8小节 Brick · Autumn-Leaves-Opening(with overrun)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  take_a_train: {
    title: 'Take the "A" Train 8小节',
    subtitle: 'Imaj9(2小节) - II9(#11)(2小节) | iim9 - V13 - Imaj9/VI7 - iim9/V13',
    description:
      '严格对齐 Impro-Visor insights/ATrain.ls 第 1-8 小节：前 4 小节 On-Off-Major-Somewhere(II7#11)，第 5-6 小节 Straight-Approach，第 7-8 小节 POT 回转。',
    bars: 8,
    brickFormula: '8小节 Insights · ATrain.ls (On-Off II7#11 + Straight + POT)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  blue_bossa: {
    title: 'Blue Bossa 小调波萨 8小节',
    subtitle: 'im9(2小节) - ivm9(2小节) | iim7b5 - V7b9 - im(maj7)(2小节)',
    description:
      '严格对齐 Impro-Visor insights/BlueBossa.ls A 段第 1-8 小节：前 4 小节 On-Off-Minor-IV（Cm7 两小节 + Fm7 两小节），后 4 小节 Sad-Cadence 落于 Cm(maj7)。',
    bars: 8,
    brickFormula: '8小节 Insights · BlueBossa.ls A段 (On-Off-iv + Sad-Cadence)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  all_the_things: {
    title: 'All The Things You Are A段 (8小节)',
    subtitle: 'vim9 - iim9 - V13 - Imaj9 | IVmaj9#11 - (#ivm9-VII13) - IIImaj9(2小节)',
    description:
      '严格对齐 Impro-Visor insights/AllTheThingsYouAre.ls 第 1-8 小节：前 4 小节 6-2-5-1，第 5 小节 IVmaj9#11，第 6 小节 ii-V/III 切入第 7-8 小节 IIImaj9。',
    bars: 8,
    brickFormula: '8小节 Insights · AllTheThingsYouAre.ls A段 (6-2-5-1 + IV + ii-V-I/III)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  coltrane_changes: {
    title: 'Giant Steps 科特兰矩阵 (8小节)',
    subtitle: 'I-V/bVI | bVI-V/III | III | ii-V/bVI | bVI-V/III | III-V | I | ii-V',
    description:
      '对齐 Impro-Visor GiantSteps.ls 第 1-7 小节与 My.dictionary Coltrane-Cadence 对称矩阵：第 1-3 小节 C-Ab-E，第 4-7 小节经 ii-V/bVI 走 Ab-E-C 归位，第 8 小节 ii-V 回环。',
    bars: 8,
    brickFormula: '8小节 Roadmap · GiantSteps.ls 1-7 + Coltrane-Cadence',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  rhythm_changes_a: {
    title: 'Rhythm Changes A段 (8小节)',
    subtitle: 'POT + SPOT | I-V/IV - IV-#iv°7 - I/5-VI7 - ii-V',
    description:
      '严格对应 My.dictionary 砖块串接的 8 小节 A 段：第 1-2 小节 POT，第 3-4 小节 SPOT，第 5-6 小节 To-IV-n-Back（含 IV -> #iv°7），第 7-8 小节 I/5-VI7-ii-V 收束。',
    bars: 8,
    brickFormula: '8小节 Roadmap · POT + SPOT + To-IV-n-Back + POT',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  rhythm_changes_b: {
    title: 'Rhythm-Bridge 五度圈属链 (8小节)',
    subtitle: 'III9(2) - VI13(2) | II9(2) - V13(2) 四连属五度圈',
    description:
      '严格对应 Impro-Visor My.dictionary 的 Rhythm-Bridge（GenDom A + GenDom D + GenDom G + GenDom C）：每 2 小节沿五度圈推进属和弦（E7 → A7 → D7 → G7）。',
    bars: 8,
    brickFormula: '8小节 Brick · Rhythm-Bridge (GenDom A-D-G-C)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  minor_blues_sad: {
    title: 'Sad-Cadence + 关系大调 8小节',
    subtitle: 'im9 - iim7b5 - V7b9 - im6(9) | ivm9 - bVII13 - bIIImaj9 - (iiø-V7alt)',
    description:
      'Impro-Visor 小调标准 8 小节串接（Sad-Cadence + Straight-Cadence bIII + Sad-Approach）：前 4 小节建立小调二五一，后 4 小节转入关系大调 bIII 并由 iiø-V7alt 归回小主。',
    bars: 8,
    brickFormula: '8小节 Roadmap · Sad-Cadence + Straight-Cadence(bIII) + Sad-Approach',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  bossa_girl_ipanema: {
    title: 'Ipanema Bossa Nova (8小节)',
    subtitle: 'Imaj9 - I6(9) - II9 - II9(#11) | iim9 - bII9(#11) - Imaj9 - bII9(#11)',
    description:
      '严格对齐 Impro-Visor insights/GirlFromIpanema.ls 第 1-8 小节：前 4 小节 On-Off-Major-Somewhere（I 两小节 + II7 两小节），后 4 小节 ii - bII7 - I - bII7 三全音替代。',
    bars: 8,
    brickFormula: '8小节 Insights · GirlFromIpanema.ls A段 (I - II7 - ii - bII7)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  starlight_brick: {
    title: 'Starlight-Cadence 三级骨牌 (8小节)',
    subtitle: '#ivm7b5 - VII7b9 - iiim9 - VI9b13 | iim9 - V13 - Imaj9 - I6(9)',
    description:
      '严格对应 My.dictionary 的 Starlight-Cadence(main)（Starlight-Approach + C）：由三组逐级下行的 ii-V（#ivø-VII7 → iiim-VI7 → iim-V7）多米诺骨牌落至 Imaj9。',
    bars: 8,
    brickFormula: '8小节 Brick · Starlight-Cadence(main) (#ivø-VII-iii-VI-ii-V-I)',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  pennies_turnaround: {
    title: 'Pennies-Turnaround 上行滑落 (8小节)',
    subtitle: 'Imaj9 - iim9 - iiim7 - bIII°7 | iim9 - V13 - I6(9) - VI7(b9)',
    description:
      '严格对应 My.dictionary 的 Pennies-Turnaround(main)（C - Dm - Raindrop(Em-Eb°) - Dm7 - G7）接 Tonic Dropback（I6(9) - VI7(b9)）构成完整 8 小节展开。',
    bars: 8,
    brickFormula: '8小节 Brick · Pennies-Turnaround(main) + Dropback',
    brickCategory: 'Impro-Visor 爵士砖块',
  },
  neo_soul_chromatic: {
    title: 'Neo-Soul 平行小十一 (8小节)',
    subtitle: 'iim11 - iiim11 - ivm11 - bVII9#11 | Imaj9 - VI7alt - bVImaj9#11 - V9sus4',
    description:
      '现代 Neo-Soul / R&B 8 小节标准句式：前 4 小节平行 m11 推升后门归主，后 4 小节借用 bVImaj9 与挂四蓄力。',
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
  modal_dorian_so_what: {
    title: 'So What Dorian 四度调式 (8小节)',
    subtitle: 'iim11(2小节) - bIIIm11(2小节) | iim11 - IVmaj9#11 - iiim11 - VI7alt',
    description:
      '8 小节调式爵士结构：前 4 小节 Dorian 四度叠置半音平面移位，后 4 小节回落主场并接入色彩对比。',
    bars: 8,
    brickFormula: '前4小节(D Dorian ⇄ Eb Dorian) + 后4小节(ii-IV#11-iii-VI)',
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

  // ---- Extended Square Forms (12-Bar & 32-Bar AABA) ----
  jazz_blues_12bar: {
    title: 'Parker 爵士蓝调 (12小节)',
    subtitle: 'I13 - IV9 - I9 - (ii-V/IV) | IV9 - #iv°7 - I13 - VI7alt | iim9 - V13 - 1625',
    description:
      '严格对齐 Impro-Visor NowsTheTime.ls / BluesNumber1.ls 的 12 小节 Bebop 爵士蓝调曲式：含 Quick-IV、#iv°7 与 9-12 小节 ii-V + POT。',
    bars: 12,
    brickFormula: '12小节 Insights · NowsTheTime / BluesNumber1',
    brickCategory: 'Neo-Soul / 电影 / 蓝调',
  },
  nested: {
    title: '卡农 × 4536251 嵌套四重奏 (32小节)',
    subtitle: '4 × 8小节完整曲式 · 欺骗切入 + 副属骨牌 + iv6(9)',
    description:
      '严格对齐 4×8=32 小节的完整曲式：第1段8小节卡农 → 第2段8小节4536251 → 第3段8小节离调高潮 → 第4段8小节 Fm6(9) 温柔尾声。',
    bars: 32,
    brickFormula: '4 × 8小节完整曲式 (128 拍)',
    brickCategory: '核心流行与嵌套',
  },
};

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
  return keyRootPc === 5 || keyRootPc === 10 || keyRootPc === 3 || keyRootPc === 8;
}

interface ChordBlueprint {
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
  mutationReason?: string;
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
  mutationReason?: string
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

function buildBaseBlueprints(template: TemplateId): ChordBlueprint[] {
  // ---- 7 Pure 4-Bar Square 4/4 Loops (16 Beats) ----
  if (template === '1645') {
    const cycle = '1-6-4-5 抒情四小节循环 (16 拍)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'add9', 'Iadd9', '第1小节：主调宽广开端'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'm9', 'vim9', '第2小节：温柔关系小调'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9', 'IVmaj9', '第3小节：开阔下属色彩'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom6_9', 'V6(9)', '第4小节：柔和属六九回旋'),
    ];
  }

  if (template === 'pot_4bar') {
    const cycle = 'Impro-Visor Brick · POT(var 1) 1-6-2-5 (4小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '第1小节：POT 主大九锚点'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'dom7b9', 'VI7(b9)', '第2小节：POT 副属 A7(b9) 指向 ii', 'secondary_dominant', 'My.dictionary POT(var 1): C - A7 - Dm7 - G7'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '第3小节：Straight-Approach 二级'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', '第4小节：Straight-Approach 属十三回主'),
    ];
  }

  if (template === 'spot_4bar') {
    const cycle = 'Impro-Visor Brick · SPOT(main) 3-6-2-5 (4小节)';
    return [
      createChordBlueprint(0, cycle, 4, 4, 4, 'm7', 'iiim7', '第1小节：SPOT 三级起手 Em7', 'diatonic', 'My.dictionary SPOT(main): Straight-Approach D + Straight-Approach C'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'dom9_b13', 'VI9(b13)', '第2小节：副属 A9(b13) 解决至 ii', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '第3小节：下属二级 Dm9'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', '第4小节：属十三 G13 解决回主'),
    ];
  }

  if (template === 'straight_251_4bar') {
    const cycle = 'Impro-Visor Brick · Straight-Cadence-with-Dropback (4小节)';
    return [
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '第1小节：Straight-Approach 二级 Dm9'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', '第2小节：Straight-Approach 属十三 G13'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '第3小节：主大九解决 Cmaj9'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'm9', 'vim9', '第4小节：Dropback 关系小六级 Am9（引回 ii）', 'diatonic', 'My.dictionary Straight-Cadence-with-Dropback: Dm7 - G7 - C - Am7'),
    ];
  }

  if (template === 'lady_bird_turnaround') {
    const cycle = 'Impro-Visor Brick · Ladybird-Turnaround(main) (4小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '第1小节：Major-On 主大九起点'),
      createChordBlueprint(0, cycle, 4, 3, 3, 'maj9', 'bIIImaj9', '第2小节：TonicOrDom Ebmaj9', 'modal_interchange', 'My.dictionary Ladybird-Turnaround(main) & LadyBird.ls 15-16'),
      createChordBlueprint(0, cycle, 4, 8, 8, 'maj9', 'bVImaj9', '第3小节：TonicOrDom Abmaj9', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 1, 1, 'maj9', 'bIImaj9', '第4小节：TonicOrDom Dbmaj9 半音滑回 I', 'modal_interchange'),
    ];
  }

  if (template === 'backdoor_cadence') {
    const cycle = 'Impro-Visor Brick · IV + Yardbird-Cadence(main) (4小节)';
    return [
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9', 'IVmaj9', '第1小节：下属四级大九起点'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'm9', 'ivm9', '第2小节：Yardbird-Approach 小四级 Fm9', 'modal_interchange', 'My.dictionary Yardbird-Cadence(main): Fm7 - Bb7 - C'),
      createChordBlueprint(0, cycle, 4, 10, 10, 'dom9_sh11', 'bVII9#11', '第3小节：Yardbird-Approach 降七属九 Bb9(#11)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '第4小节：主大九温柔归位'),
    ];
  }

  if (template === 'minor_cesh_4bar') {
    const cycle = 'Impro-Visor Brick · Descending-Minor-CESH(4 step) (4小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'min', 'im', '第1小节：小主三和弦 (顶音 C)', 'modal_interchange', 'My.dictionary Descending-Minor-CESH(4 step): Cm - CmM7 - Cm7 - Cm6'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'm_maj7', 'im(maj7)', '第2小节：小大七和弦 (内声部半音 B)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'm7', 'im7', '第3小节：小七和弦 (内声部半音 Bb)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'm6', 'im6', '第4小节：小六和弦 (内声部半音 A)', 'modal_interchange'),
    ];
  }

  // ---- 18 Complete 8-Bar 4/4 Progressions (32 Beats = Brick A + Brick B) ----
  if (template === '4536251') {
    const cycle = '王道进行 · 4536251 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9', 'IVmaj9', '前4小节 Brick A：顺阶下属起点'),
      createChordBlueprint(0, cycle, 4, 7, 5, 'add9_paren', 'V(add9)/IV', '持续低音属推进'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'm7', 'iiim7', '中音平稳过渡'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'm9', 'vim9', '关系小调情绪点'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '后4小节 Brick B：二五一下属准备'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom9sus4', 'V9sus4', '属悬留张力'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '主和弦明澈解决'),
      createChordBlueprint(0, cycle, 4, 0, 4, 'maj9', 'Imaj9/3', '一转位低音回流下属'),
    ];
  }

  if (template === 'canon') {
    const cycle = '卡农五度圈 · 15634125 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'add9', 'Iadd9', '前4小节 Brick A：顺阶低音起点 C'),
      createChordBlueprint(0, cycle, 4, 7, 11, 'add9_paren', 'V(add9)/7', '低音半音下行 B'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'm9', 'vim9', '顺阶下行至 A'),
      createChordBlueprint(0, cycle, 4, 4, 7, 'm7', 'iiim7/5', '三音转位低音 G'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9', 'IVmaj9', '后4小节 Brick B：顺阶下行至 F'),
      createChordBlueprint(0, cycle, 4, 0, 4, 'add9', 'Iadd9/3', '主和弦转位低音 E'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '顺阶下行至 D'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom9sus4', 'V9sus4', '属悬留返回主调'),
    ];
  }

  if (template === 'jazz') {
    const cycle = 'Impro-Visor · Straight + Yardbird 8小节';
    return [
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '前4小节 Straight-Cadence：爵士二五一'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', '十三音属和弦'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '暖色大九和弦'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'dom9', 'V9/IV', 'To-IV 跳板属九 C9 指向 IV', 'secondary_dominant', 'To-IV 砖块：C9 导向 Fmaj9'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9', 'IVmaj9', '后4小节 Yardbird-Cadence：下属 Fmaj9'),
      createChordBlueprint(0, cycle, 2, 5, 5, 'm9', 'ivm9', 'Yardbird-Approach 小四级 Fm9', 'modal_interchange', 'My.dictionary Yardbird-Approach: Fm7 -> Bb7 -> C'),
      createChordBlueprint(0, cycle, 2, 10, 10, 'dom9_sh11', 'bVII9#11', 'Yardbird-Approach 后门属九 Bb9(#11)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '主调大九温柔解决'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'dom7_alt', 'V7alt/ii', 'Dropback 变化属七 A7alt 返回 ii', 'secondary_dominant', 'Dropback A7alt 回引第 1 小节 Dm9'),
    ];
  }

  if (template === 'autumn_leaves') {
    const cycle = 'Impro-Visor · Autumn-Leaves-Opening(with overrun) (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '前4小节 Overrun：大调二五一'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', '大调属十三推进'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '大调主大九落点'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9_sh11', 'IVmaj9#11', 'Overrun 四级桥梁'),
      createChordBlueprint(0, cycle, 4, 11, 11, 'm7b5', 'viim7(b5)', '后4小节 Sad Cadence：半减七 ii°/vi', 'modal_interchange', '进入关系小调 Sad-Cadence 二五一'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'dom7b9', 'V7(b9)/vi', '小调属七降九牵引', 'secondary_dominant', 'E7(b9) 解决至关系小调 Am9'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'm9', 'vim9', '关系小调主和弦落点'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'm6_9', 'vim6(9)', 'Dorian 小六九余韵', 'modal_interchange', '小调主和弦加入大六度与九度呼吸感'),
    ];
  }

  if (template === 'take_a_train') {
    const cycle = 'Impro-Visor · insights/ATrain.ls (8小节)';
    return [
      createChordBlueprint(0, cycle, 8, 0, 0, 'maj9', 'Imaj9', '第1-2小节 On-Off：两小节主大九'),
      createChordBlueprint(0, cycle, 8, 2, 2, 'dom9_sh11', 'II9(#11)', '第3-4小节 On-Off-Major-Somewhere II9(#11)', 'secondary_dominant', 'ATrain.ls 第 3-4 小节 D7#11 两小节悬停'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '第5小节 Straight-Approach 小二九'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', '第6小节 Straight-Approach 属十三'),
      createChordBlueprint(0, cycle, 2, 0, 0, 'maj9', 'Imaj9', '第7小节 POT 落主'),
      createChordBlueprint(0, cycle, 2, 9, 9, 'dom7b9', 'VI7(b9)', '第7小节 POT 副属 A7(b9)', 'secondary_dominant', '对齐 ATrain.ls 第 7-8 小节 CM7 A7 | Dm7 G7'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm9', 'iim9', '第8小节 POT 回环 Dm9'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom13', 'V13', '第8小节 POT 回环 G13'),
    ];
  }

  if (template === 'blue_bossa') {
    const cycle = 'Impro-Visor · insights/BlueBossa.ls A段 (8小节)';
    return [
      createChordBlueprint(0, cycle, 8, 0, 0, 'm9', 'im9', '第1-2小节 On-Off-Minor-IV：小主九两小节', 'modal_interchange'),
      createChordBlueprint(0, cycle, 8, 5, 5, 'm9', 'ivm9', '第3-4小节：小四级下属 Fm9 两小节', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm7b5', 'iim7(b5)', '第5小节 Sad-Cadence：半减七 Dm7(b5)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom7b9', 'V7(b9)', '第6小节 Sad-Cadence：属七降九 G7(b9)', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 8, 0, 0, 'm_maj7', 'im(maj7)', '第7-8小节：BlueBossa.ls 原谱 Cm(maj7) 两小节解决', 'modal_interchange', '严格对齐 BlueBossa.ls 第 7-8 小节 CmM7 | /'),
    ];
  }

  if (template === 'all_the_things') {
    const cycle = 'Impro-Visor · insights/AllTheThingsYouAre.ls A段 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 9, 9, 'm9', 'vim9', '第1小节五度圈链：6 级起步'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '第2小节五度下行至 2 级'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', '第3小节五度下行至属 5 级'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '第4小节解决至 1 级大九'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9_sh11', 'IVmaj9#11', '第5小节：4 级利底亚大九'),
      createChordBlueprint(0, cycle, 2, 6, 6, 'm9', '#ivm9', '第6小节 ii/III：F#m9（对应原谱 Dm7）', 'passing_chromatic', '严格对齐 AllTheThingsYouAre.ls 第 6 小节 ii-V -> III'),
      createChordBlueprint(0, cycle, 2, 11, 11, 'dom13', 'VII13', '第6小节 V/III：B13（对应原谱 G7）', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'maj9', 'IIImaj9', '第7小节落入 Emaj9 远关系大九', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'maj9', 'IIImaj9', '第8小节延续 Emaj9 完成 8 小节 A 段', 'modal_interchange'),
    ];
  }

  if (template === 'coltrane_changes') {
    const cycle = 'Impro-Visor · GiantSteps.ls 1-7 + Coltrane-Cadence (8小节)';
    return [
      createChordBlueprint(0, cycle, 2, 0, 0, 'maj9', 'Imaj9', 'Bar 1: 第1调中心 C 大调'),
      createChordBlueprint(0, cycle, 2, 3, 3, 'dom9', 'V9/bVI', 'Bar 1: 轴心属 Eb9 -> Abmaj9', 'secondary_dominant', 'GiantSteps.ls 1-7 + Coltrane-Cadence 大三度轴心'),
      createChordBlueprint(0, cycle, 2, 8, 8, 'maj9', 'bVImaj9', 'Bar 2: 第2调中心 Ab 大调', 'modal_interchange'),
      createChordBlueprint(0, cycle, 2, 11, 11, 'dom9', 'V9/III', 'Bar 2: 轴心属 B9 -> Emaj9', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'maj9', 'IIImaj9', 'Bar 3: 第3调中心 E 大调', 'modal_interchange'),
      createChordBlueprint(0, cycle, 2, 10, 10, 'm9', 'iim9/bVI', 'Bar 4: 去往 Ab 的小二九 Bbm9', 'passing_chromatic'),
      createChordBlueprint(0, cycle, 2, 3, 3, 'dom13', 'V13/bVI', 'Bar 4: 去往 Ab 的属十三 Eb13', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 8, 8, 'maj9', 'bVImaj9', 'Bar 5: Coltrane-Cadence 重返 Abmaj9', 'modal_interchange'),
      createChordBlueprint(0, cycle, 2, 11, 11, 'dom9', 'V9/III', 'Bar 5: 属九 B9 -> Emaj9', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 4, 4, 'maj9', 'IIImaj9', 'Bar 6: 落入 Emaj9', 'modal_interchange'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom9', 'V9', 'Bar 6: 主属九 G9 -> Cmaj9', 'diatonic'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', 'Bar 7: 三调轴心归位 Cmaj9'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm9', 'iim9', 'Bar 8: Straight-Approach 回环 Dm9'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom13', 'V13', 'Bar 8: Straight-Approach 属十三 G13'),
    ];
  }

  if (template === 'rhythm_changes_a') {
    const cycle = 'Impro-Visor · Rhythm Changes A段 (8小节)';
    return [
      createChordBlueprint(0, cycle, 2, 0, 0, 'maj9', 'Imaj9', 'Bar 1: POT 主调起点'),
      createChordBlueprint(0, cycle, 2, 9, 9, 'dom7b9', 'VI7(b9)', 'Bar 1: POT 副属 VI7b9', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm9', 'iim9', 'Bar 2: Straight-Approach ii'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom13', 'V13', 'Bar 2: Straight-Approach V13'),
      createChordBlueprint(0, cycle, 2, 4, 4, 'm7', 'iiim7', 'Bar 3: SPOT 三级替代主音'),
      createChordBlueprint(0, cycle, 2, 9, 9, 'dom7_alt', 'VI7alt', 'Bar 3: SPOT 变化副属', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm9', 'iim9', 'Bar 4: Straight-Approach ii'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom9', 'V9', 'Bar 4: Straight-Approach V9'),
      createChordBlueprint(0, cycle, 2, 0, 0, 'maj9', 'Imaj9', 'Bar 5: To-IV-n-Back 起点 I'),
      createChordBlueprint(0, cycle, 2, 0, 4, 'dom9', 'V9/IV', 'Bar 5: C9/E 低音级进上行推向 Fmaj9', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 5, 5, 'maj9', 'IVmaj9', 'Bar 6: IV-n-Back 下属展开'),
      createChordBlueprint(0, cycle, 2, 6, 6, 'dim7', '#ivdim7', 'Bar 6: 升四级减七 #iv°7', 'passing_chromatic', 'My.dictionary IV-n-Back: F -> F#o -> C'),
      createChordBlueprint(0, cycle, 2, 0, 7, 'maj9', 'Imaj9/5', 'Bar 7: POT 属低音 Cmaj9/G'),
      createChordBlueprint(0, cycle, 2, 9, 9, 'dom7b9', 'VI7(b9)', 'Bar 7: POT 副属 A7(b9)', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm9', 'iim9', 'Bar 8: Straight-Approach ii'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom13', 'V13', 'Bar 8: Straight-Approach V13'),
    ];
  }

  if (template === 'rhythm_changes_b') {
    const cycle = 'Impro-Visor · Rhythm-Bridge 五度圈属链 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 4, 4, 'dom9', 'III9', 'GenDom A 第1小节 E9', 'secondary_dominant', 'My.dictionary Rhythm-Bridge: GenDom A + D + G + C'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'dom7b9', 'III7(b9)', 'GenDom A 第2小节 E7(b9)', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'dom13', 'VI13', 'GenDom D 第3小节 A13', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'dom9_b13', 'VI9(b13)', 'GenDom D 第4小节 A9(b13)', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'dom9', 'II9', 'GenDom G 第5小节 D9', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'dom9_sh11', 'II9(#11)', 'GenDom G 第6小节 D9(#11)', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', 'GenDom C 第7小节 G13'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom7_alt', 'V7alt', 'GenDom C 第8小节 G7alt 回 A段', 'secondary_dominant'),
    ];
  }

  if (template === 'minor_blues_sad') {
    const cycle = 'Impro-Visor · Sad-Cadence + 关系大调 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'm9', 'im9', '前4小节 Sad-Cadence：小主九起点', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm7b5', 'iim7(b5)', '小调顺阶半减七 Dm7(b5)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom7b9', 'V7(b9)', '小调和声属七降九 G7(b9)', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'm6_9', 'im6(9)', 'Dorian 小主六九落点 Cm6(9)', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'm9', 'ivm9', '后4小节 Straight-Cadence(bIII)：小四九 Fm9', 'modal_interchange', 'My.dictionary Straight-Cadence Eb + Sad-Approach C'),
      createChordBlueprint(0, cycle, 4, 10, 10, 'dom13', 'bVII13', '关系大调属十三 Bb13 -> Ebmaj9', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 3, 3, 'maj9', 'bIIImaj9', '关系大调主大九 Ebmaj9', 'modal_interchange'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm7b5', 'iim7(b5)', '第8小节 Sad-Approach 半减七', 'modal_interchange'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom7_alt', 'V7alt', '第8小节 Sad-Approach G7alt 归主', 'secondary_dominant'),
    ];
  }

  if (template === 'bossa_girl_ipanema') {
    const cycle = 'Impro-Visor · insights/GirlFromIpanema.ls (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '第1小节：On-Off-Major-Somewhere 主大九'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'dom6_9', 'I6(9)', '第2小节：主六九延展（对齐原谱 FM7 | /）'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'dom9', 'II9', '第3小节：重属属九悬停 D9', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'dom9_sh11', 'II9(#11)', '第4小节：Lydian 重属 D9(#11)', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '第5小节：重属软化为小二九 Dm9'),
      createChordBlueprint(0, cycle, 4, 1, 1, 'dom9_sh11', 'bII9(#11)', '第6小节：Dizzy-Approach 三全音替代 Db9(#11)', 'passing_chromatic', '对齐 GirlFromIpanema.ls 第 5-8 小节 Gm7 | Gb7 | FM7 | Gb7'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '第7小节：Bossa 主调归位'),
      createChordBlueprint(0, cycle, 4, 1, 1, 'dom9_sh11', 'bII9(#11)', '第8小节：半音三全音替代回转', 'passing_chromatic'),
    ];
  }

  if (template === 'starlight_brick') {
    const cycle = 'Impro-Visor · Starlight-Cadence(main) (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 6, 6, 'm7b5', '#ivm7(b5)', 'Bar 1: Starlight-Approach 升四级半减七 F#m7(b5)', 'passing_chromatic', 'My.dictionary Starlight-Cadence(main): Starlight-Approach + C'),
      createChordBlueprint(0, cycle, 4, 11, 11, 'dom7b9', 'VII7(b9)', 'Bar 2: 属七降九 B7(b9) 指向 iii', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'm9', 'iiim9', 'Bar 3: 解决至三级小九 Em9'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'dom9_b13', 'VI9(b13)', 'Bar 4: 属九降十三 A9(b13) 指向 ii', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', 'Bar 5: 落入二级小九 Dm9'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', 'Bar 6: 属十三 G13 导向主调'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', 'Bar 7: 主调大九 Cmaj9 解决'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'dom6_9', 'I6(9)', 'Bar 8: 主六九 C6(9) 延展收束'),
    ];
  }

  if (template === 'pennies_turnaround') {
    const cycle = 'Impro-Visor · Pennies-Turnaround (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'maj9', 'Imaj9', '前4小节上行滑落：I'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '顺阶上行第2级 ii'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'm7', 'iiim7', '顺阶上行第3级 iii'),
      createChordBlueprint(0, cycle, 4, 3, 3, 'dim7', 'bIIIdim7', '降三级减七经过和弦 Ebdim7', 'passing_chromatic', 'Impro-Visor Dropback Brick: iiim7 -> bIII°7 -> iim9'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', '后4小节 2-5-1-6：减七半音滑落至 ii'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', '五级属十三解决'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'dom6_9', 'I6(9)', '主六九和弦温暖收束'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'dom7b9', 'VI7(b9)', 'Turnaround 副属引回二级', 'secondary_dominant'),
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

  if (template === 'modal_dorian_so_what') {
    const cycle = 'So What / Impressions Dorian 调式 (8小节)';
    return [
      createChordBlueprint(0, cycle, 4, 2, 2, 'm11', 'iim11', '前4小节：D Dorian 四度叠置主场'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', 'D Dorian 呼吸延展'),
      createChordBlueprint(0, cycle, 4, 3, 3, 'm11', 'bIIIm11', '半音调式上移 Eb Dorian', 'modal_interchange', 'So What 标志性半音平面调式移位'),
      createChordBlueprint(0, cycle, 4, 3, 3, 'm9', 'bIIIm9', 'Eb Dorian 悬浮延续', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm11', 'iim11', '后4小节：半音回落至 D Dorian'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'maj9_sh11', 'IVmaj9#11', 'Lydian 明亮色彩对比'),
      createChordBlueprint(0, cycle, 4, 4, 4, 'm11', 'iiim11', 'Phrygian 四度色彩过渡'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'dom7_alt', 'VI7alt', '副属变化和弦牵引回 D Dorian', 'secondary_dominant'),
    ];
  }

  if (template === 'gospel_plagal_walk') {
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

  // ---- Extended Square Forms (12-Bar & 32-Bar) ----
  if (template === 'jazz_blues_12bar') {
    const cycle = 'Impro-Visor · Parker 12小节爵士蓝调';
    return [
      createChordBlueprint(0, cycle, 4, 0, 0, 'dom13', 'I13', 'Bar 1: Blues 主属十三起点'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'dom9', 'IV9', 'Bar 2: Quick-to-IV 蓝调四级', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'dom9', 'I9', 'Bar 3: 重返主属九'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'm9', 'vm9', 'Bar 4: 去往四级的 ii/IV (Gm9)', 'passing_chromatic'),
      createChordBlueprint(0, cycle, 2, 0, 0, 'dom9_b13', 'I9(b13)', 'Bar 4: 去往四级的 V/IV', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 5, 5, 'dom9', 'IV9', 'Bar 5: 核心下属蓝调 F9', 'modal_interchange'),
      createChordBlueprint(0, cycle, 4, 6, 6, 'dim7', '#ivdim7', 'Bar 6: 升四级减七 #Fdim7', 'passing_chromatic', 'Kansas City Blues 招牌半音上行减七'),
      createChordBlueprint(0, cycle, 4, 0, 0, 'dom13', 'I13', 'Bar 7: 主和弦回归'),
      createChordBlueprint(0, cycle, 4, 9, 9, 'dom7_alt', 'VI7alt', 'Bar 8: 副属 A7(#9,b13) 指向 ii', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 4, 2, 2, 'm9', 'iim9', 'Bar 9: 爵士二五代替 V9'),
      createChordBlueprint(0, cycle, 4, 7, 7, 'dom13', 'V13', 'Bar 10: 属十三解决'),
      createChordBlueprint(0, cycle, 2, 0, 0, 'dom13', 'I13', 'Bar 11: Turnaround I13'),
      createChordBlueprint(0, cycle, 2, 9, 9, 'dom7b9', 'VI7(b9)', 'Bar 11: Turnaround VI7(b9)', 'secondary_dominant'),
      createChordBlueprint(0, cycle, 2, 2, 2, 'm9', 'iim9', 'Bar 12: Turnaround iim9'),
      createChordBlueprint(0, cycle, 2, 7, 7, 'dom7_alt', 'V7alt', 'Bar 12: Turnaround V7alt 回环', 'secondary_dominant'),
    ];
  }

  // 'nested' — 卡农 × 4536251 无限嵌套四重奏 (4 × 8-bar sections = 32 bars / 128 beats)
  const c1 = '第一段(8小节) · 卡农低音铺垫';
  const c2 = '第二段(8小节) · 4536251 + C9 跳板';
  const c3 = '第三段(8小节) · 副属与半音嵌套高潮';
  const c4 = '第四段(8小节) · 小四级借用温柔收尾';
  return [
    // Cycle 1: 8-bar Canon stepwise bass (32 beats)
    createChordBlueprint(0, c1, 4, 0, 0, 'add9', 'Iadd9', '平稳叙事开端'),
    createChordBlueprint(0, c1, 4, 7, 11, 'add9_paren', 'V(add9)/7', '顺阶下行低音 7'),
    createChordBlueprint(0, c1, 4, 9, 9, 'm9', 'vim9', '低音落入 6 级'),
    createChordBlueprint(0, c1, 4, 4, 7, 'm7', 'iiim7/5', '转位下行低音 5'),
    createChordBlueprint(0, c1, 4, 5, 5, 'maj9', 'IVmaj9', '清澈下属色彩'),
    createChordBlueprint(0, c1, 4, 0, 4, 'add9', 'Iadd9/3', '上行低音阶梯过渡'),
    createChordBlueprint(0, c1, 4, 2, 2, 'm9', 'iim9', '二五衔接准备'),
    createChordBlueprint(0, c1, 4, 7, 7, 'dom9', 'V9', '欺骗进行滑入 IV', 'diatonic', 'G9 不回 C，直接欺骗进行切入 4536251 的 Fmaj9'),

    // Cycle 2: 8-bar 4536251 + C9 springboard (32 beats)
    createChordBlueprint(1, c2, 4, 5, 5, 'maj9', 'IVmaj9', '4536251 情绪抬升'),
    createChordBlueprint(1, c2, 4, 7, 5, 'add9_paren', 'V(add9)/IV', 'F 低音持续张力'),
    createChordBlueprint(1, c2, 4, 4, 4, 'm7', 'iiim7', '中音平稳延续'),
    createChordBlueprint(1, c2, 4, 9, 9, 'm9', 'vim9', '向心小调推进'),
    createChordBlueprint(1, c2, 4, 2, 2, 'm9', 'iim9', '二五一启动'),
    createChordBlueprint(1, c2, 4, 7, 7, 'dom9', 'V9', '属九解决准备'),
    createChordBlueprint(1, c2, 4, 0, 0, 'maj9', 'Imaj9', '主调落地'),
    createChordBlueprint(1, c2, 4, 0, 0, 'dom9', 'V9/IV', '属九化跳板', 'secondary_dominant', '1 级降七音变成 V9/IV，强制磁吸至下一轮 IVmaj9'),

    // Cycle 3: 8-bar Climax — Secondary dominants & nested ii-V/IV (32 beats)
    createChordBlueprint(2, c3, 4, 5, 5, 'maj9', 'IVmaj9', '高潮阶段起点'),
    createChordBlueprint(2, c3, 2, 7, 7, 'dom9', 'V9', '节奏压缩半小节'),
    createChordBlueprint(2, c3, 2, 4, 8, 'dom9', 'V9/vi', '副属低音半音上行', 'secondary_dominant', 'G# 低音半音强力牵引至 Am9（E9/G# -> Am9）'),
    createChordBlueprint(2, c3, 4, 9, 9, 'm9', 'vim9', '戏剧性解决至 vi'),
    createChordBlueprint(2, c3, 2, 7, 7, 'm9', 'ii9/IV', '嵌套离调小二五', 'passing_chromatic', '嵌入去往 IV 级的微型 ii-V（Gm9 - C9）'),
    createChordBlueprint(2, c3, 2, 0, 0, 'dom9', 'V9/IV', '离调属九牵引', 'secondary_dominant', '与前一小节组成 Gm9 -> C9 -> Fmaj9'),
    createChordBlueprint(2, c3, 4, 5, 5, 'maj9', 'IVmaj9', '嵌套解决落点'),
    createChordBlueprint(2, c3, 4, 2, 2, 'm9', 'iim9', '下属二级收束'),
    createChordBlueprint(2, c3, 4, 7, 7, 'dom7b9', 'V7b9', '高潮属音张力', 'modal_interchange', '借用降九音增强解决向心力'),
    createChordBlueprint(2, c3, 2, 0, 0, 'maj9', 'Imaj9', '短暂主调呼吸'),
    createChordBlueprint(2, c3, 2, 0, 0, 'dom9', 'V9/IV', '再度推向第四段', 'secondary_dominant'),

    // Cycle 4: 8-bar Modal interchange Fm6(9) ending (32 beats)
    createChordBlueprint(3, c4, 4, 5, 5, 'maj9', 'IVmaj9', '余韵再起'),
    createChordBlueprint(3, c4, 4, 7, 5, 'add9_paren', 'V(add9)/IV', '温柔低音铺垫'),
    createChordBlueprint(3, c4, 4, 4, 4, 'm7', 'iiim7', '舒缓中音沉降'),
    createChordBlueprint(3, c4, 4, 9, 9, 'm9', 'vim9', '九音细腻延展'),
    createChordBlueprint(3, c4, 4, 2, 2, 'm9', 'iim9', '下行阶梯准备'),
    createChordBlueprint(3, c4, 4, 5, 5, 'm6_9', 'iv6(9)', '同主音小四级借用', 'modal_interchange', '以温柔的 Fm6(9) 替代 G7（小调 Plagal 变格终止），意犹未尽'),
    createChordBlueprint(3, c4, 8, 0, 0, 'maj9', 'Imaj9', '两小节宽阔余韵收尾'),
  ];
}

// --- Algorithmic Secondary Dominant & Modal Interchange Mutator (Registry-Dispatched) ---

function applyAlgorithmicMutations(
  base: ChordBlueprint[],
  config: GeneratorConfig,
  rng: () => number
): ChordBlueprint[] {
  const result: ChordBlueprint[] = [];
  const secProb = Math.max(0, Math.min(1, config.secondaryDominantProb));
  const modProb = Math.max(0, Math.min(1, config.modalInterchangeProb));

  for (let i = 0; i < base.length; i++) {
    const cur = { ...base[i], intervals: [...base[i].intervals] };
    const next = i + 1 < base.length ? base[i + 1] : base[0];

    // 1. Secondary Dominant substitutions & tonicizations
    if (cur.category === 'diatonic' && secProb > 0) {
      // Case A: iiim7 -> V9/vi (E9 or E9/G#) when heading to vim9
      if (cur.relRoot === 4 && next.relRoot === 9 && rng() < secProb) {
        const useSlash = rng() < 0.65;
        setBlueprintQuality(cur, 'dom9');
        cur.relBass = useSlash ? 8 : 4;
        cur.roman = useSlash ? 'V9/vi (3转)' : 'V9/vi';
        cur.functionLabel = '副属离调牵引';
        cur.category = 'secondary_dominant';
        cur.mutationReason = useSlash
          ? '将 iiim7 改造为 E9/G#，以半音低音 G# -> A 强化副属牵引'
          : '将 iiim7 改造为副属九和弦 V9/vi，制造多米诺骨牌效应';
      }
      // Case B: vim9 -> V7/ii (A7(b9) or A7(13)) when heading to iim9
      else if (cur.relRoot === 9 && next.relRoot === 2 && rng() < secProb) {
        const useB9 = rng() < 0.5;
        setBlueprintQuality(cur, useB9 ? 'dom7b9' : 'dom7_13');
        cur.roman = 'V7/ii';
        cur.functionLabel = '副属链条驱动';
        cur.category = 'secondary_dominant';
        cur.mutationReason = '把 vi 级小和弦改为属七 V7/ii，指向下行五度的 iim9';
      }
      // Case C: Split 4-beat Imaj9/add9 before IVmaj9 into [Imaj9 (2b) + V9/IV (2b)]
      else if (
        cur.relRoot === 0 &&
        next.relRoot === 5 &&
        cur.durationBeats === 4 &&
        rng() < secProb
      ) {
        cur.durationBeats = 2;
        result.push(cur);
        result.push(
          createChordBlueprint(
            cur.cycleIndex,
            cur.cycleLabel,
            2,
            0,
            0,
            'dom9',
            'V9/IV',
            '属九化跳板',
            'secondary_dominant',
            '在主和弦后两拍加入降七音变为 V9/IV，磁吸至 IVmaj9'
          )
        );
        continue;
      }
      // Case D: Insert passing ii-V/IV (Gm7 - C7) inside 4-beat vim9 before IVmaj9
      else if (
        cur.relRoot === 9 &&
        next.relRoot === 5 &&
        cur.durationBeats === 4 &&
        config.rhythmicDisplacement &&
        rng() < secProb * 0.8
      ) {
        cur.durationBeats = 2;
        result.push(cur);
        result.push(
          createChordBlueprint(
            cur.cycleIndex,
            cur.cycleLabel,
            1,
            7,
            7,
            'm7',
            'ii/IV',
            '离调经过小二五',
            'passing_chromatic',
            '节奏压缩插入去往 IV 级的微型 ii-V 过门'
          )
        );
        result.push(
          createChordBlueprint(
            cur.cycleIndex,
            cur.cycleLabel,
            1,
            0,
            0,
            'dom7',
            'V7/IV',
            '离调属七解决',
            'secondary_dominant',
            '与前一小拍构成 Gm7 - C7 -> Fmaj9'
          )
        );
        continue;
      }
    }

    // 2. Modal Interchange (Parallel Minor Borrowing)
    if (cur.category === 'diatonic' && modProb > 0) {
      // Case E: Dominant V9 heading to I -> replaced by iv6(9) (Fm6(9)) or bVII9(#11) (Bb9(#11))
      if (cur.relRoot === 7 && cur.relBass === 7 && next.relRoot === 0 && rng() < modProb) {
        const pick = rng();
        if (pick < 0.52) {
          cur.relRoot = 5;
          cur.relBass = 5;
          setBlueprintQuality(cur, 'm6_9');
          cur.roman = 'iv6(9)';
          cur.functionLabel = '同主音小四级借用';
          cur.category = 'modal_interchange';
          cur.mutationReason = '以同主音小调 iv6(9) 替代属和弦，带来久石让式的含蓄温柔感';
        } else if (pick < 0.85) {
          cur.relRoot = 10;
          cur.relBass = 10;
          setBlueprintQuality(cur, 'dom9_sh11');
          cur.roman = 'bVII9#11';
          cur.functionLabel = 'Backdoor 借用属';
          cur.category = 'modal_interchange';
          cur.mutationReason = '借用同主音小调 bVII9(#11)（后门进行）滑入主和弦';
        } else {
          if (cur.durationBeats === 4) {
            result.push(
              createChordBlueprint(
                cur.cycleIndex,
                cur.cycleLabel,
                2,
                8,
                8,
                'maj9',
                'bVImaj9',
                '借用降六级色彩',
                'modal_interchange',
                '插入 bVImaj9 - bVII 电影感戏剧借用进行'
              )
            );
            result.push(
              createChordBlueprint(
                cur.cycleIndex,
                cur.cycleLabel,
                2,
                10,
                10,
                'add9_paren',
                'bVIIadd9',
                '借用降七级推进',
                'modal_interchange',
                '与 bVImaj9 组成影视配乐标志性的 bVI - bVII - I 升华收尾'
              )
            );
            continue;
          }
        }
      }
      // Case F: iim9 -> iim7(b5) (half-diminished borrowing: strict 4-note contract)
      else if (cur.relRoot === 2 && rng() < modProb * 0.45) {
        setBlueprintQuality(cur, 'm7b5');
        cur.roman = 'iim7b5';
        cur.functionLabel = '小调半减七借用';
        cur.category = 'modal_interchange';
        cur.mutationReason = '借用同主音小调 ii°7 的降五音，制造微酸涩的抒情过渡';
      }
      // Case G: IVmaj9 -> iv6(9) split on 4-beat IVmaj9 before I or V
      else if (
        cur.relRoot === 5 &&
        cur.durationBeats === 4 &&
        (next.relRoot === 0 || next.relRoot === 7) &&
        rng() < modProb * 0.45
      ) {
        cur.durationBeats = 2;
        result.push(cur);
        result.push(
          createChordBlueprint(
            cur.cycleIndex,
            cur.cycleLabel,
            2,
            5,
            5,
            'm6_9',
            'iv6(9)',
            '大转小色彩借用',
            'modal_interchange',
            'IVmaj9 后两拍直接转为小四级 iv6(9)，形成经典的 4 -> 4m 半音下行内声部'
          )
        );
        continue;
      }
    }

    // 3. Harmonic Rhythm Displacement (和声节奏错位)
    if (
      config.rhythmicDisplacement &&
      cur.durationBeats === 4 &&
      i > 0 &&
      i < base.length - 2 &&
      cur.relRoot === 5 &&
      next.relRoot === 7 &&
      rng() < 0.35
    ) {
      if (next.durationBeats === 4) {
        cur.durationBeats = 2;
        result.push(cur);
        const compressedNext = {
          ...base[i + 1],
          intervals: [...base[i + 1].intervals],
          durationBeats: 2,
        };
        result.push(compressedNext);
        result.push(
          createChordBlueprint(
            cur.cycleIndex,
            cur.cycleLabel,
            4,
            4,
            4,
            'm11',
            'iiim11',
            '四度叠加留白呼吸',
            'diatonic',
            '前两和弦压缩为各2拍（和声节奏错位），腾出一整小节留白呼吸'
          )
        );
        i += 1;
        continue;
      }
    }

    result.push(cur);
  }

  return result;
}

// --- Wide Open Piano Voicing & Voice Leading Solver ---

function clampMidi(midi: number, min: number, max: number): number {
  let m = midi;
  while (m < min) m += 12;
  while (m > max) m -= 12;
  return m;
}

function solveWideVoicing(
  keyRootPc: number,
  bp: ChordBlueprint,
  prevRhCenter: number
): { lhNotes: number[]; rhNotes: number[]; newRhCenter: number } {
  const rootPc = ((keyRootPc + bp.relRoot) % 12 + 12) % 12;
  const bassPc = ((keyRootPc + bp.relBass) % 12 + 12) % 12;

  // 1. Left Hand Playable Anchor centered near C3 (F2..E3, MIDI 41..52)
  // Keep LH span comfortable for a real human hand (5..9 semitones: Root + 5th/6th/7th)
  let bassMidi = 41 + (((bassPc - 5) % 12 + 12) % 12); // F2 (41) .. E3 (52)
  if (bassMidi < 41) bassMidi += 12;
  if (bassMidi > 52) bassMidi -= 12;

  // All unique pitch classes required by the chord contract (intervals + bass)
  const chordTonePcs: number[] = [];
  for (const iv of bp.intervals) {
    const pc = ((rootPc + iv) % 12 + 12) % 12;
    if (!chordTonePcs.includes(pc)) {
      chordTonePcs.push(pc);
    }
  }
  if (!chordTonePcs.includes(bassPc)) {
    chordTonePcs.push(bassPc);
  }

  let lhTop: number | null = null;
  for (const span of [7, 8, 9, 5, 6]) {
    const candPc = (bassPc + span) % 12;
    if (chordTonePcs.includes(candPc)) {
      lhTop = bassMidi + span;
      break;
    }
  }
  if (lhTop === null) {
    lhTop = bassMidi + (bp.intervals.includes(6) ? 6 : 7);
  }

  const lhNotes = Array.from(new Set([bassMidi, lhTop])).sort((a, b) => a - b);
  const lhPcs = new Set<number>(lhNotes.map((m) => ((m % 12) + 12) % 12));

  // 2. Right Hand voices ALL remaining unpaid contract pitch classes (3rd, 7th, 9th, 11th/#11th, 13th/b13th, or slash root/5th)
  // Order priority: non-(0,7) guide & extension intervals first, then any remaining unpaid root/5th (e.g. on slash chords)
  const rhPitchClasses: number[] = [];
  for (const iv of bp.intervals) {
    if (iv === 0 || iv === 7) continue;
    const pc = ((rootPc + iv) % 12 + 12) % 12;
    if (!lhPcs.has(pc) && !rhPitchClasses.includes(pc)) {
      rhPitchClasses.push(pc);
    }
  }
  for (const iv of bp.intervals) {
    const pc = ((rootPc + iv) % 12 + 12) % 12;
    if (!lhPcs.has(pc) && !rhPitchClasses.includes(pc)) {
      rhPitchClasses.push(pc);
    }
  }
  // If fewer than 2 RH notes remain (e.g. 3-note triads), double a guide tone or 5th so RH always has at least a dyad
  if (rhPitchClasses.length < 2) {
    for (const iv of bp.intervals) {
      if (iv === 0) continue;
      const pc = ((rootPc + iv) % 12 + 12) % 12;
      if (!rhPitchClasses.includes(pc)) {
        rhPitchClasses.push(pc);
        if (rhPitchClasses.length >= 2) break;
      }
    }
  }
  if (rhPitchClasses.length < 2 && !rhPitchClasses.includes(rootPc)) {
    rhPitchClasses.push(rootPc);
  }

  const rhMinMidi = Math.max(lhTop + 1, 52);
  const rhNotes: number[] = [];
  for (const pc of rhPitchClasses) {
    const candidates = [48 + pc, 60 + pc].filter(
      (n) => n >= rhMinMidi && n <= 68 && !lhNotes.includes(n) && !rhNotes.includes(n)
    );
    let chosen: number;
    if (candidates.length > 0) {
      candidates.sort((a, b) => Math.abs(a - prevRhCenter) - Math.abs(b - prevRhCenter));
      chosen = candidates[0];
    } else {
      chosen = clampMidi(60 + pc, rhMinMidi, 68);
    }
    if (!rhNotes.includes(chosen) && !lhNotes.includes(chosen)) {
      rhNotes.push(chosen);
    }
  }
  rhNotes.sort((a, b) => a - b);

  // Fallback if no RH notes found inside range
  if (rhNotes.length === 0) {
    rhNotes.push(clampMidi(lhTop + 5, 55, 67));
  }

  const avg = rhNotes.reduce((acc, n) => acc + n, 0) / rhNotes.length;
  return { lhNotes, rhNotes, newRhCenter: avg };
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
  const rhLaybackMs = clampSignedMs(contract.rhLaybackBeats, 30);
  const snareLaybackMs = clampSignedMs(rawSnare, 34);
  const hatOffsetMs = clampSignedMs(rawHat, 22);
  const bassPocketMs = clampSignedMs(contract.bassPocketOffsetBeats, 18);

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
 * Deterministic Dual-Mode Groove Contract timing warp:
 * - Mode A (swing >= 0.60, e.g. Jazz 0.64): 8th-note triplet swing (0.25 -> 0.30, 0.50 -> swing, 0.75 -> 0.82)
 * - Mode B (grid === 'sixteenth' && swing > 0.505, e.g. Lo-Fi 0.59 / R&B 0.56): 16th-note pocket swing
 *   keeping the 8th-note upbeat (0.50) steady while swinging each pair's 2nd 16th (0.25 & 0.75)
 * - Signed per-role micro-timing offsets: Jazz Ride (-4 ticks) & Bass (-3 ticks) push ahead while
 *   Lo-Fi/R&B Snare (+14..+18 ticks) and EP (+8..+10 ticks) sit deep in the pocket.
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

  if (effectiveSwing >= 0.6 || (contract.grid === 'eighth' && effectiveSwing > 0.505)) {
    // Mode A: 8th-note swing (Jazz triplet 0.64 maps 0.25->0.30, 0.50->0.64, 0.75->0.82)
    const r = effectiveSwing;
    if (Math.abs(frac - 0.5) < 0.01) {
      warpedFrac = r;
    } else if (Math.abs(frac - 0.25) < 0.01 && r >= 0.6) {
      warpedFrac = 0.3;
    } else if (Math.abs(frac - 0.75) < 0.01 && r >= 0.6) {
      warpedFrac = 0.82;
    } else if (frac <= 0.5) {
      warpedFrac = (frac / 0.5) * r;
    } else {
      warpedFrac = r + ((frac - 0.5) / 0.5) * (1 - r);
    }
  } else if (contract.grid === 'sixteenth' && effectiveSwing > 0.505) {
    // Mode B: 16th-note pocket swing (Lo-Fi 0.57..0.59, R&B 0.55..0.56)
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
    if (tempoBpm !== undefined && Number.isFinite(tempoBpm)) {
      const pocket = resolveBpmAlignedPocketOffsets(contract, tempoBpm);
      // Unified Piano pocket offset applies to BOTH LH and RH so left hand never jumps ahead of Bass/RH!
      if (handOrRole === 'RH' || handOrRole === 'LH') pocketOffset = pocket.rhLaybackBeats;
      else if (handOrRole === 'BASS') pocketOffset = pocket.bassPocketOffsetBeats;
      else if (handOrRole === 'DRUM_SNARE') pocketOffset = pocket.snareLaybackBeats;
      else if (handOrRole === 'DRUM_HAT') pocketOffset = pocket.hatOffsetBeats;
      else if (handOrRole === 'DRUM_GHOST') pocketOffset = pocket.snareLaybackBeats * 0.6;
    } else {
      const rawSnare = contract.snareBackbeatLaybackBeats ?? 0;
      const rawHat = contract.hatOffsetBeats ?? 0;
      if (handOrRole === 'RH' || handOrRole === 'LH') pocketOffset = contract.rhLaybackBeats;
      else if (handOrRole === 'BASS') pocketOffset = contract.bassPocketOffsetBeats;
      else if (handOrRole === 'DRUM_SNARE') pocketOffset = rawSnare;
      else if (handOrRole === 'DRUM_HAT') pocketOffset = rawHat;
      else if (handOrRole === 'DRUM_GHOST') pocketOffset = rawSnare * 0.6;
    }
  }

  return Math.max(0, Math.round((wholeBeat + warpedFrac + pocketOffset) * 10000) / 10000);
}

/**
 * Audited per-texture Groove Contract (10 Grooves x 2 Variants = 20 Textures).
 * Explicitly partitions every 16-step kick pattern into `bass_follow_mask` (where Bass & Piano LH lock)
 * and `drum_only_kick_mask` (drummer-only syncopations/pickups that Bass & Piano LH MUST NOT double).
 */
export interface TextureGrooveContract {
  id: number; // 0..19
  code: string; // e.g. 'GK-00A / PT-00A'
  drumKitCode: string; // e.g. 'GK-00A'
  pianoTextureCode: string; // e.g. 'PT-00A'
  groove: GrooveModeId;
  variant: DrumKitVariantIndex;
  defaultBpm: number;
  grid: GrooveGridMode;
  swingRatio: number;
  backbeatMode: BackbeatMode;
  requiresBrushKitPc40: boolean;
  kick_mask_a: number;
  kick_mask_b: number;
  bass_follow_mask: number;
  bass_follow_mask_a: number;
  bass_follow_mask_b: number;
  drum_only_kick_mask: number;
  drum_only_kick_mask_a: number;
  drum_only_kick_mask_b: number;
  snare_mask: number;
  ghost_mask: number;
  hat_mask: number;
  open_hat_mask: number;
  pedal_hat_mask: number;
  bassFeel: BassFeelMode;
  bassAnchorsA: number[];
  bassAnchorsB: number[];
  drumOnlyKickBeatsA: number[];
  drumOnlyKickBeatsB: number[];
  bassPickupBeat: number | null;
  bassRegisterMidi: [number, number];
  compPocketA: number[];
  compPocketB: number[];
  compAvoidBeats: number[];
  compLhAdapt: CompLhAdaptMode;
  compArticulation: CompArticulationMode;
  compRollSpreadBeats: number;
  pianoFillArchetype: PianoFillArchetypeId;
  compMidFillBar2Beat: number;
  compNegativeSpaceBeats: number[];
  pianoFigurationType: SignatureTextureId;
  pianoFillLabel: string;
  fillArchetype: FillArchetypeId;
  fillStartBeat: number;
  compFillAction: CompFillAction;
  bassFillAction: BassFillAction;
  rhLaybackBeats: number;
  snareBackbeatLaybackBeats: number;
  bassPocketOffsetBeats: number;
  baseContract: GrooveContract;
}

export interface AuditedGrooveContract {
  groove: GrooveModeId;
  cIndex: number;
  defaultBpm: number;
  bass_follow_mask: number;
  drum_only_kick_mask: number;
  contract: GrooveContract;
  variants: readonly [TextureGrooveContract, TextureGrooveContract];
}

function buildTextureGrooveContract(
  groove: GrooveModeId,
  variant: DrumKitVariantIndex
): TextureGrooveContract {
  const modeSpec = GROOVE_MODE_META[groove];
  const baseContract = modeSpec.contract;
  const kit = GROOVE_DRUM_KIT_BANK[groove][variant];
  const pianoTex = GROOVE_PIANO_TEXTURE_BANK[groove][variant];

  return {
    id: kit.id,
    code: `${kit.code} / ${pianoTex.code}`,
    drumKitCode: kit.code,
    pianoTextureCode: pianoTex.code,
    groove,
    variant,
    defaultBpm: modeSpec.defaultBpm,
    grid: baseContract.grid,
    swingRatio: baseContract.swingRatio,
    backbeatMode: baseContract.backbeatMode,
    requiresBrushKitPc40: kit.requiresBrushKitPc40,
    kick_mask_a: kit.kickMaskA,
    kick_mask_b: kit.kickMaskB,
    bass_follow_mask: kit.bass_follow_mask,
    bass_follow_mask_a: kit.bass_follow_mask_a,
    bass_follow_mask_b: kit.bass_follow_mask_b,
    drum_only_kick_mask: kit.drum_only_kick_mask,
    drum_only_kick_mask_a: kit.drum_only_kick_mask_a,
    drum_only_kick_mask_b: kit.drum_only_kick_mask_b,
    snare_mask: kit.snareMask,
    ghost_mask: kit.ghostMask,
    hat_mask: kit.hatMask,
    open_hat_mask: kit.openHatMask,
    pedal_hat_mask: kit.pedalHatMask,
    bassFeel: baseContract.bassFeel,
    bassAnchorsA: maskToStepBeats(kit.bass_follow_mask_a),
    bassAnchorsB: maskToStepBeats(kit.bass_follow_mask_b),
    drumOnlyKickBeatsA: maskToStepBeats(kit.drum_only_kick_mask_a),
    drumOnlyKickBeatsB: maskToStepBeats(kit.drum_only_kick_mask_b),
    bassPickupBeat: baseContract.bassPickupBeat,
    bassRegisterMidi: baseContract.bassRegisterMidi,
    compPocketA: baseContract.compPocketA ?? [],
    compPocketB: baseContract.compPocketB ?? [],
    compAvoidBeats: baseContract.compAvoidBeats,
    compLhAdapt: baseContract.compLhAdapt,
    compArticulation: baseContract.compArticulation,
    compRollSpreadBeats: baseContract.compRollSpreadBeats,
    pianoFillArchetype: baseContract.pianoFillArchetype,
    compMidFillBar2Beat: baseContract.compMidFillBar2Beat,
    compNegativeSpaceBeats: baseContract.compNegativeSpaceBeats,
    pianoFigurationType: pianoTex.signatureId,
    pianoFillLabel: pianoTex.strumTicksLabel,
    fillArchetype: kit.fillArchetype,
    fillStartBeat: baseContract.fillStartBeat,
    compFillAction: baseContract.compFillAction,
    bassFillAction: baseContract.bassFillAction,
    rhLaybackBeats: baseContract.rhLaybackBeats,
    snareBackbeatLaybackBeats: baseContract.snareBackbeatLaybackBeats ?? 0,
    bassPocketOffsetBeats: baseContract.bassPocketOffsetBeats,
    baseContract,
  };
}

export const AUDITED_GROOVE_CONTRACTS: Record<GrooveModeId, AuditedGrooveContract> =
  GROOVE_MODES.reduce((acc, groove) => {
    const modeSpec = GROOVE_MODE_META[groove];
    const variantA = buildTextureGrooveContract(groove, 0);
    const variantB = buildTextureGrooveContract(groove, 1);
    acc[groove] = {
      groove,
      cIndex: modeSpec.cIndex,
      defaultBpm: modeSpec.defaultBpm,
      bass_follow_mask: modeSpec.contract.bass_follow_mask,
      drum_only_kick_mask: modeSpec.contract.drum_only_kick_mask,
      contract: modeSpec.contract,
      variants: [variantA, variantB] as const,
    };
    return acc;
  }, {} as Record<GrooveModeId, AuditedGrooveContract>);

export const TEXTURE_GROOVE_CONTRACTS_20: readonly TextureGrooveContract[] =
  GROOVE_MODES.flatMap((g) => AUDITED_GROOVE_CONTRACTS[g].variants);

export function getTextureGrooveContract(
  groove: GrooveModeId,
  variant: DrumKitVariantIndex = 0
): TextureGrooveContract {
  const entry = AUDITED_GROOVE_CONTRACTS[groove] ?? AUDITED_GROOVE_CONTRACTS.boombap;
  return entry.variants[variant === 1 ? 1 : 0];
}

export interface AlignedStepTiming {
  step: number;
  straightBeat: number;
  warpedBeat: number;
  timeMs: number;
  role: RhythmAlignmentRole;
}

export interface RhythmSectionBarAlignment {
  groove: GrooveModeId;
  variant: DrumKitVariantIndex;
  barNumber: number;
  isEvenBar: boolean;
  tempoBpm: number;
  bass_follow_mask: number;
  drum_only_kick_mask: number;
  pocketMetrics: BpmAlignedPocketMetrics;
  bassFollowSteps: AlignedStepTiming[];
  drumOnlyKickSteps: AlignedStepTiming[];
  pianoLhSteps: AlignedStepTiming[];
  pianoRhPocketSteps: AlignedStepTiming[];
  snareBackbeatSteps: AlignedStepTiming[];
}

/**
 * Computes single-source BPM- & 16th-swing-aligned timings for Drums, Piano COMP (LH/RH),
 * and the upcoming Bassline across any bar (odd/even) and any BPM.
 */
export function alignRhythmSectionSteps(
  groove: GrooveModeId,
  variant: DrumKitVariantIndex,
  barNumber: number,
  tempoBpm: number
): RhythmSectionBarAlignment {
  const texContract = getTextureGrooveContract(groove, variant);
  const isEvenBar = barNumber % 2 === 0;
  const bassFollowMask = isEvenBar
    ? texContract.bass_follow_mask_b
    : texContract.bass_follow_mask_a;
  const drumOnlyMask = isEvenBar
    ? texContract.drum_only_kick_mask_b
    : texContract.drum_only_kick_mask_a;
  const safeBassFollowMask = bassFollowMask & ~drumOnlyMask;
  const pocketMetrics = resolveBpmAlignedPocketOffsets(texContract.baseContract, tempoBpm);
  const msPerBeat = 60000 / pocketMetrics.tempoBpm;

  const mapBeats = (
    straightBeats: number[],
    role: RhythmAlignmentRole
  ): AlignedStepTiming[] =>
    straightBeats.map((straightBeat) => {
      const warpedBeat = warpBeatByGrooveContract(
        straightBeat,
        role,
        texContract.baseContract,
        true,
        pocketMetrics.tempoBpm
      );
      return {
        step: Math.round(straightBeat * 4),
        straightBeat,
        warpedBeat,
        timeMs: Math.round(warpedBeat * msPerBeat * 100) / 100,
        role,
      };
    });

  const bassBeats = maskToStepBeats(safeBassFollowMask);
  const drumOnlyBeats = maskToStepBeats(drumOnlyMask);
  const rhPocketBeats = isEvenBar ? texContract.compPocketB : texContract.compPocketA;
  const snareBeats = maskToStepBeats(texContract.snare_mask);

  return {
    groove,
    variant,
    barNumber,
    isEvenBar,
    tempoBpm: pocketMetrics.tempoBpm,
    bass_follow_mask: safeBassFollowMask,
    drum_only_kick_mask: drumOnlyMask,
    pocketMetrics,
    bassFollowSteps: mapBeats(bassBeats, 'BASS'),
    drumOnlyKickSteps: mapBeats(drumOnlyBeats, 'DRUM_KICK'),
    pianoLhSteps: mapBeats(bassBeats, 'LH'),
    pianoRhPocketSteps: mapBeats(rhPocketBeats, 'RH'),
    snareBackbeatSteps: mapBeats(snareBeats, 'DRUM_SNARE'),
  };
}

export function generateProgression(config: GeneratorConfig): ProgressionResult {
  const rng = createRng(config.seed);
  const base = buildBaseBlueprints(config.template);
  const mutated = applyAlgorithmicMutations(base, config, rng);

  const chords: ChordEvent[] = [];
  const notes: PianoNoteEvent[] = [];
  const pedals: SustainPedalEvent[] = [];

  let currentBeat = 0;
  let prevRhCenter = 61; // C#4 center (C3-C4 neighborhood)
  let totalVoiceMovement = 0;
  let prevRhNotes: number[] = [];

  mutated.forEach((bp, idx) => {
    const rootPc = ((config.keyRootPc + bp.relRoot) % 12 + 12) % 12;
    const bassPc = ((config.keyRootPc + bp.relBass) % 12 + 12) % 12;
    const symbol = formatChordSymbol(
      config.keyRootPc,
      bp.relRoot,
      bp.relBass,
      bp.qualitySuffix
    );

    const { lhNotes, rhNotes, newRhCenter } = solveWideVoicing(
      config.keyRootPc,
      bp,
      prevRhCenter
    );

    if (prevRhNotes.length > 0 && rhNotes.length > 0) {
      const len = Math.min(prevRhNotes.length, rhNotes.length);
      let move = 0;
      for (let k = 0; k < len; k++) {
        move += Math.abs(rhNotes[k] - prevRhNotes[k]);
      }
      totalVoiceMovement += move / len;
    }

    prevRhCenter = newRhCenter;
    prevRhNotes = rhNotes;

    const chord: ChordEvent = {
      id: `ch-${idx}`,
      cycleIndex: bp.cycleIndex,
      cycleLabel: bp.cycleLabel,
      bar: Math.floor(currentBeat / 4) + 1,
      beatStart: currentBeat,
      durationBeats: bp.durationBeats,
      symbol,
      roman: bp.roman,
      functionLabel: bp.functionLabel,
      category: bp.category,
      rootPc,
      bassPc,
      intervals: bp.intervals,
      lhNotes,
      rhNotes,
      mutationReason: bp.mutationReason,
    };

    chords.push(chord);
    currentBeat += bp.durationBeats;
  });

  const totalBars = Math.ceil(currentBeat / 4);
  const drumsEnabled = config.drumsEnabled ?? true;
  const drumFillEnabled = config.drumFillEnabled ?? true;

  // Step 0: Resolve Master Groove Form FIRST (Groove locks the Unified Clock & GrooveContract)
  const activeGroove = config.groove ?? 'boombap';
  const activeDrumVariant = config.drumKitVariant ?? 0;
  const activeAudition = config.auditionTexture ?? 'groove_comp';
  const contract = GROOVE_MODE_META[activeGroove].contract;

  // Derive per-bar section energy (0.45..1.0) from progression cycle structure
  const totalCycles = Math.max(1, ...chords.map((c) => c.cycleIndex + 1));
  const barEnergies: number[] = Array.from({ length: totalBars }, (_, bIdx) => {
    const barBeat = bIdx * 4 + 0.1;
    const ch = chords.find((c) => barBeat >= c.beatStart && barBeat < c.beatStart + c.durationBeats);
    if (!ch) return 0.72;
    if (totalCycles >= 3) {
      if (ch.cycleIndex === 0) return 0.58; // Verse / Intro
      if (ch.cycleIndex === 1) return 0.76; // Pre-Chorus / Lift
      if (ch.cycleIndex === 2) return 0.96; // Chorus Climax
      return 0.7; // Outro
    }
    if (totalBars >= 8) {
      return bIdx < totalBars / 2 ? 0.72 : 0.9;
    }
    return 0.8;
  });

  // Step 1: Master Drum Track defines the Groove Skeleton & Fill Bars FIRST on the Unified Clock
  // Deterministic sub-seed isolation: Drums (seed ^ 0x4452554d) never perturbs Bass or Piano!
  const { drums, fillBars } = !drumsEnabled
    ? { drums: [], fillBars: [] }
    : renderDrumTrackForGroove(
        activeGroove,
        totalBars,
        contract,
        drumFillEnabled,
        warpBeatByGrooveContract,
        activeDrumVariant,
        config.tempoBpm,
        (config.seed >>> 0) ^ 0x4452554d,
        barEnergies
      );
  const fillBarsSet = new Set<number>(fillBars);

  // Step 2: GrooveContract-Locked Independent Bass Track FIRST (isolated sub-seed: seed ^ 0x42415353)
  // Outputs `bassActiveBars` so Piano Comp natively switches between Rootless+Shell and Solo Wide-10th!
  const bassMode = config.bassMode ?? 'auto';
  const { bassNotes, bassActiveBars, activeBassEnabled, bassTimbre, bassProgram } =
    generateBassTrack({
      chords,
      groove: activeGroove,
      drumVariant: activeDrumVariant,
      drumsEnabled,
      bassMode,
      tempoBpm: config.tempoBpm,
      keyRootPc: config.keyRootPc ?? 0,
      fillBarsSet,
      warpBeat: warpBeatByGrooveContract,
      seed: (config.seed >>> 0) ^ 0x42415353,
      barEnergies,
    });

  // Step 3: Render Native Bass-Aware 15 Signature Piano Textures (isolated sub-seed: seed ^ 0x5049414e)
  const texturePedals = generatePedalsForTexture(
    chords,
    activeGroove,
    activeAudition,
    contract,
    fillBarsSet
  );
  pedals.push(...texturePedals);

  const pianoRender = renderSignaturePianoComp({
    chords,
    groove: activeGroove,
    auditionTexture: activeAudition,
    contract,
    warpBeat: warpBeatByGrooveContract,
    bassActiveBars,
    fillBarsSet,
    drumsEnabled,
    tempoBpm: config.tempoBpm,
    barEnergies,
    seed: config.seed,
  });
  notes.push(...pianoRender.notes);

  // Step 4: Lightweight coexistence safety guard (preserves smooth 48..96 dynamics)
  const coordinatedNotes = applyCompLhBassCoexistence(notes, bassNotes, contract);
  coordinatedNotes.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);

  // Universal Zero-Overlap Track Sanitizer (4-tick / ~0.015 beat clean release gap + totalBeats clamp)
  const sanitizePitchedTrack = <
    T extends { midi: number; startBeat: number; durationBeats: number; velocity: number }
  >(
    track: T[],
    minGapBeats = 0.015
  ): T[] => {
    const sorted = [...track].sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);
    const lastByMidi = new Map<number, T>();
    const clean: T[] = [];
    for (const ev of sorted) {
      if (ev.startBeat >= currentBeat - 0.02) continue;
      ev.durationBeats = Math.max(
        0.04,
        Math.min(ev.durationBeats, Math.round((currentBeat - ev.startBeat - 0.01) * 10000) / 10000)
      );
      const prev = lastByMidi.get(ev.midi);
      if (prev) {
        const gap = ev.startBeat - prev.startBeat;
        if (gap < 0.04) {
          if (ev.velocity > prev.velocity) prev.velocity = ev.velocity;
          if (ev.durationBeats > prev.durationBeats) prev.durationBeats = ev.durationBeats;
          continue;
        }
        const maxDur = Math.max(0.02, Math.round((gap - minGapBeats) * 10000) / 10000);
        if (prev.durationBeats > maxDur) {
          prev.durationBeats = maxDur;
        }
      }
      lastByMidi.set(ev.midi, ev);
      clean.push(ev);
    }
    return clean;
  };

  const cleanNotes = sanitizePitchedTrack(coordinatedNotes, 0.015);
  notes.length = 0;
  notes.push(...cleanNotes);

  const cleanBassNotes = sanitizePitchedTrack(bassNotes, 0.015);
  bassNotes.length = 0;
  bassNotes.push(...cleanBassNotes);

  const secondaryDominantCount = chords.filter(
    (c) => c.category === 'secondary_dominant' || c.category === 'passing_chromatic'
  ).length;
  const modalInterchangeCount = chords.filter(
    (c) => c.category === 'modal_interchange'
  ).length;

  return {
    config,
    chords,
    notes,
    bassNotes,
    bassTimbre,
    pianoProgram: contract.pianoProgram ?? 0,
    bassProgram,
    activeBassEnabled,
    drums,
    fillBars,
    pedals,
    totalBeats: currentBeat,
    totalBars,
    stats: {
      totalChords: chords.length,
      secondaryDominantCount,
      modalInterchangeCount,
      averageVoiceLeadMovement:
        pianoRender.averageVoiceLeadMovement > 0
          ? pianoRender.averageVoiceLeadMovement
          : chords.length > 1
            ? Math.round((totalVoiceMovement / (chords.length - 1)) * 10) / 10
            : 0,
    },
  };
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
