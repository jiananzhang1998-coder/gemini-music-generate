import { phraseBlocks, type BlockBars } from './phraseBlocks';
import { buildAfeDrumKits } from './afeDrums';
import { LIGHT_PIECES } from './sectionArrangement';
import type { BarDirective } from './types';
import { closeNoteGates, DRUM_GM_NOTE } from './midiNotes';
import {
  DrumEvent,
  DrumKitVariantIndex,
  DrumPiece,
  FillArchetypeId,
  Gm128CcProfile,
  GrooveContract,
  GrooveModeId,
  GrooveStyleBankId,
  RhythmAlignmentRole,
} from './types';

/**
 * ============================================================================
 * GM128 SOUNDFONT CC TIGHTENING & MIX GLUE PROFILES (10 Grooves: GK-00..GK-09)
 * ============================================================================
 */
export const GM128_GROOVE_CC_PROFILES: Record<GrooveModeId, Gm128CcProfile> = {
  boombap: {
    drumCc7Volume: 112,
    drumCc72Release: 38,
    drumCc74Brightness: 58,
    drumCc91Reverb: 6,
    pianoCc7Volume: 100,
    pianoCc72Release: 54,
    pianoCc74Brightness: 60,
    pianoCc91Reverb: 18,
  },
  lofi_halftime: {
    drumCc7Volume: 104,
    drumCc72Release: 36,
    drumCc74Brightness: 48,
    drumCc91Reverb: 8,
    pianoCc7Volume: 98,
    pianoCc72Release: 58,
    pianoCc74Brightness: 52,
    pianoCc91Reverb: 24,
  },
  jazz: {
    drumCc7Volume: 102,
    drumCc72Release: 56,
    drumCc74Brightness: 76,
    drumCc91Reverb: 8,
    pianoCc7Volume: 104,
    pianoCc72Release: 56,
    pianoCc74Brightness: 78,
    pianoCc91Reverb: 22,
  },
  jazz_bossa: {
    drumCc7Volume: 100,
    drumCc72Release: 46,
    drumCc74Brightness: 72,
    drumCc91Reverb: 8,
    pianoCc7Volume: 104,
    pianoCc72Release: 56,
    pianoCc74Brightness: 76,
    pianoCc91Reverb: 20,
  },
  rnb: {
    drumCc7Volume: 110,
    drumCc72Release: 40,
    drumCc74Brightness: 64,
    drumCc91Reverb: 6,
    pianoCc7Volume: 102,
    pianoCc72Release: 56,
    pianoCc74Brightness: 66,
    pianoCc91Reverb: 16,
  },
  rnb_halftime: {
    drumCc7Volume: 106,
    drumCc72Release: 46,
    drumCc74Brightness: 62,
    drumCc91Reverb: 8,
    pianoCc7Volume: 102,
    pianoCc72Release: 60,
    pianoCc74Brightness: 64,
    pianoCc91Reverb: 26,
  },
  pop: {
    drumCc7Volume: 108,
    drumCc72Release: 48,
    drumCc74Brightness: 88,
    drumCc91Reverb: 8,
    pianoCc7Volume: 104,
    pianoCc72Release: 58,
    pianoCc74Brightness: 86,
    pianoCc91Reverb: 22,
  },
  pop_16th_ballad: {
    drumCc7Volume: 108,
    drumCc72Release: 46,
    drumCc74Brightness: 90,
    drumCc91Reverb: 8,
    pianoCc7Volume: 106,
    pianoCc72Release: 62,
    pianoCc74Brightness: 88,
    pianoCc91Reverb: 26,
  },
  pianosong: {
    drumCc7Volume: 94,
    drumCc72Release: 54,
    drumCc74Brightness: 70,
    drumCc91Reverb: 8,
    pianoCc7Volume: 110,
    pianoCc72Release: 64,
    pianoCc74Brightness: 80,
    pianoCc91Reverb: 34,
  },
  pianosong_cinematic: {
    drumCc7Volume: 102,
    drumCc72Release: 74,
    drumCc74Brightness: 76,
    drumCc91Reverb: 38,
    pianoCc7Volume: 110,
    pianoCc72Release: 68,
    pianoCc74Brightness: 82,
    pianoCc91Reverb: 40,
  },
};

export interface DrumStepHit {
  step: number; // 0..15 (16th grid)
  piece: DrumPiece;
  velocity: number; // 20..118 base velocity before sectionEnergy scaling
  prob?: number; // 0..1 deterministic trigger probability (undefined = 1.0)
  durBeats?: number;
}

export interface GrooveDrumKitSpec {
  id: number; // 0..19 (grooveIndex * 2 + variantIndex)
  groove: GrooveModeId;
  variant: DrumKitVariantIndex; // 0 = A (主律动), 1 = B (对比真实乐手打法)
  code: string; // e.g. 'GK-00A', 'GK-00B'
  name: string;
  drummerReference: string;
  /** DREAM SAM5504 GMBK5X128 Ch10 Drum Program (0=Standard, 8=Room, 16=Power, 24=Electro, 25=TR808, 32=Jazz, 40=Brush) */
  program: 0 | 8 | 16 | 24 | 25 | 32 | 40;
  topPiece: DrumPiece;
  openTopPiece: DrumPiece;
  snarePiece: DrumPiece;
  ghostPiece: DrumPiece;
  kickMaskA: number;
  kickMaskB: number;
  bass_follow_mask: number;
  bass_follow_mask_a: number;
  bass_follow_mask_b: number;
  drum_only_kick_mask: number;
  drum_only_kick_mask_a: number;
  drum_only_kick_mask_b: number;
  snareMask: number;
  ghostMask: number;
  hatMask: number;
  openHatMask: number;
  pedalHatMask: number;
  /** Odd-bar (bars 1, 3, 5...) groove hits */
  stepHits: DrumStepHit[];
  /** Even-bar (bars 2, 4, 6...) 2-bar breathing variation */
  evenStepHits: DrumStepHit[];
  /** Kit-owned Small Fill (1 beat, Phrase Turnaround) */
  fillHits: DrumStepHit[];
  smallFillCutStep: number;
  /** Kit-owned Big Fill (Section Turnaround) */
  sectionFillHits: DrumStepHit[];
  bigFillCutStep: number;
  fillArchetype: FillArchetypeId;
  fillPreset: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
}

/** Authoritative AFE GrooveContract 2.0 20-kit drum bank (10 grooves x 2 rows A/B). */
export const AFE_DRUM_KITS: GrooveDrumKitSpec[] = buildAfeDrumKits();
// The same rows back every plan and the C17 tables. Freeze the shared data once.
for (const kit of AFE_DRUM_KITS) {
  for (const hits of [kit.stepHits, kit.evenStepHits, kit.fillHits, kit.sectionFillHits]) {
    hits.forEach(Object.freeze);
    Object.freeze(hits);
  }
  Object.freeze(kit);
}
Object.freeze(AFE_DRUM_KITS);

export interface GrooveModeSpec {
  id: GrooveModeId;
  bankGroove: GrooveStyleBankId;
  cEnumName: string;
  cIndex: number;
  title: string;
  compactLabel: string;
  compactTiming: string;
  shortLabel: string;
  subtitle: string;
  description: string;
  defaultBpm: number;
  contract: GrooveContract;
}

export const GROOVE_STYLE_ORDER: GrooveStyleBankId[] = [
  'boombap',
  'jazz',
  'rnb',
  'pop',
  'pianosong',
];

export const GROOVE_STYLE_META: Record<
  GrooveStyleBankId,
  {
    id: GrooveStyleBankId;
    label: string;
    grooves: [GrooveModeId, GrooveModeId];
  }
> = {
  boombap: {
    id: 'boombap',
    label: 'LOFI HIPHOP',
    grooves: ['boombap', 'lofi_halftime'],
  },
  jazz: {
    id: 'jazz',
    label: 'JAZZ BLUES',
    grooves: ['jazz', 'jazz_bossa'],
  },
  rnb: {
    id: 'rnb',
    label: 'R&B / NEO-SOUL',
    grooves: ['rnb', 'rnb_halftime'],
  },
  pop: {
    id: 'pop',
    label: 'POP BALLAD',
    grooves: ['pop', 'pop_16th_ballad'],
  },
  pianosong: {
    id: 'pianosong',
    label: 'PIANO SONG',
    grooves: ['pianosong', 'pianosong_cinematic'],
  },
};

export const GROOVE_MODES: GrooveModeId[] = [
  'boombap',
  'lofi_halftime',
  'jazz',
  'jazz_bossa',
  'rnb',
  'rnb_halftime',
  'pop',
  'pop_16th_ballad',
  'pianosong',
  'pianosong_cinematic',
];

export function bits(...steps: number[]): number {
  let mask = 0;
  for (const s of steps) {
    if (s >= 0 && s < 16) {
      mask |= 1 << s;
    }
  }
  return mask;
}

export function beatsToStepMask(beats: readonly number[]): number {
  let mask = 0;
  for (const beat of beats) {
    const step = Math.round(beat * 4);
    if (step >= 0 && step < 16) {
      mask |= 1 << step;
    }
  }
  return mask;
}

export function maskToStepBeats(mask: number): number[] {
  const beats: number[] = [];
  for (let step = 0; step < 16; step++) {
    if (mask & (1 << step)) {
      beats.push(step * 0.25);
    }
  }
  return beats;
}

function kitMasks(id: number) {
  const k = AFE_DRUM_KITS[id];
  return {
    label: 'AFE ' + k.code + ' · ' + k.name,
    bass_follow_mask: k.bass_follow_mask,
    bass_follow_mask_a: k.bass_follow_mask_a,
    bass_follow_mask_b: k.bass_follow_mask_b,
    drum_only_kick_mask: k.drum_only_kick_mask,
    drum_only_kick_mask_a: k.drum_only_kick_mask_a,
    drum_only_kick_mask_b: k.drum_only_kick_mask_b,
    fillArchetype: k.fillArchetype,
    fillStartBeat: k.smallFillCutStep / 4,
  };
}

export const GROOVE_MODE_META: Record<GrooveModeId, GrooveModeSpec> = {
  boombap: {
    id: 'boombap',
    bankGroove: 'boombap',
    cEnumName: 'GROOVE_FORM_BOOMBAP',
    cIndex: 0,
    title: 'Boom Bap 采样律动',
    compactLabel: 'Boom Bap 采样',
    compactTiming: '62% 8分 · AFE GK-00',
    shortLabel: 'BOOM BAP',
    subtitle: '62% 8分摇摆 · Rhodes 电钢 (+28mB) · 军鼓 (+8mB) · Bass (+4mB)',
    description:
      '90s MPC / J Dilla Lo-Fi Boom Bap 口袋（AFE GrooveContract 2.0 · GK-00）：62% 八分摇摆，电钢右手后仰、军鼓微沉，奇偶双小节切分呼吸。',
    defaultBpm: 84,
    contract: {
      chordChanges: { pickupBars: [2, 3], pickupBeats: 0.25, bassEntry: 'written_beat', delayHalfBar: false },
      grid: 'eighth',
      swingRatio: 0.62,
      rhLaybackBeats: 0.028,
      snareBackbeatLaybackBeats: 0.008,
      hatOffsetBeats: 0,
      bassPocketOffsetBeats: 0.004,
      humanizeMaxBeats: 0.0146,
      pianoProgram: 4,
      bassFeel: 'kick_lock',
      bassRegisterMidi: [33, 47],
      compAvoidBeats: [1, 3],
      compFillAction: 'continue_phrase',
      ...kitMasks(0),
    },
  },
  lofi_halftime: {
    id: 'lofi_halftime',
    bankGroove: 'boombap',
    cEnumName: 'GROOVE_FORM_LOFI_HALFTIME',
    cIndex: 1,
    title: 'Lo-Fi 极简半速律动',
    compactLabel: 'Lo-Fi 极简半速',
    compactTiming: '54% 8分 · AFE GK-01',
    shortLabel: 'LOFI HALFTIME',
    subtitle: '54% 8分慢拍口袋 · 第3拍半速军鼓 · Rhodes 电钢 + 亚低音',
    description:
      '72 BPM 深夜半速 Lo-Fi 口袋（AFE GrooveContract 2.0 · GK-01）：54% 八分摇摆，反拍落第 3 拍，Rhodes 电钢与亚低音沉稳拖住空间。',
    defaultBpm: 72,
    contract: {
      chordChanges: { pickupBars: [3], pickupBeats: 0.5, bassEntry: 'written_beat', delayHalfBar: false },
      grid: 'eighth',
      swingRatio: 0.54,
      rhLaybackBeats: 0.022,
      snareBackbeatLaybackBeats: 0.01,
      hatOffsetBeats: 0,
      bassPocketOffsetBeats: 0.004,
      humanizeMaxBeats: 0.0167,
      pianoProgram: 4,
      bassFeel: 'kick_lock',
      bassRegisterMidi: [33, 47],
      compAvoidBeats: [2],
      compFillAction: 'continue_phrase',
      ...kitMasks(2),
    },
  },
  jazz: {
    id: 'jazz',
    bankGroove: 'jazz',
    cEnumName: 'GROOVE_FORM_JAZZ',
    cIndex: 2,
    title: 'Jazz 4-Feel 行走摇摆 (Swing Trio)',
    compactLabel: 'Jazz 摇摆三重奏',
    compactTiming: '67% 8分 · AFE GK-02',
    shortLabel: 'JAZZ SWING',
    subtitle: '66.7% 8分三连音摇摆 · 叮叮镲与 Walking Bass 稳定行进 · 钢琴后拽',
    description:
      '112 BPM 经典爵士三重奏（AFE GrooveContract 2.0 · GK-02）：66.7% 严格三连音八分摇摆，Walking Bass 与叮叮镲稳推，A 组叮叮、B 组闭镲+钢刷切分对答。',
    defaultBpm: 112,
    contract: {
      chordChanges: { pickupBars: [2, 3], pickupBeats: 0.5, bassEntry: 'written_beat', delayHalfBar: true },
      grid: 'eighth',
      swingRatio: 2.0 / 3.0,
      rhLaybackBeats: 0.015,
      snareBackbeatLaybackBeats: 0.005,
      hatOffsetBeats: 0,
      bassPocketOffsetBeats: 0,
      humanizeMaxBeats: 0.0125,
      pianoProgram: 0,
      bassFeel: 'walking_4',
      bassRegisterMidi: [33, 47],
      compAvoidBeats: [0, 2],
      compFillAction: 'continue_phrase',
      ...kitMasks(4),
    },
  },
  jazz_bossa: {
    id: 'jazz_bossa',
    bankGroove: 'jazz',
    cEnumName: 'GROOVE_FORM_JAZZ_BOSSA',
    cIndex: 3,
    title: 'Jazz 2-Feel 钢刷三重奏',
    compactLabel: 'Jazz 2-Feel / Brush',
    compactTiming: '62% 8分 · AFE GK-03',
    shortLabel: 'JAZZ BOSSA',
    subtitle: '62% 轻柔摇摆 2-Feel · Bill Evans 持续钢刷声床 / Ahmad Jamal 留白切分',
    description:
      '98 BPM 爵士 2-Feel 钢刷三重奏（AFE GrooveContract 2.0 · GK-03）：62% 八分摇摆，PC 40 钢刷轻抚声床配二分低音。',
    defaultBpm: 98,
    contract: {
      chordChanges: { pickupBars: [2, 3], pickupBeats: 0.5, bassEntry: 'written_beat', delayHalfBar: false },
      grid: 'eighth',
      swingRatio: 0.62,
      rhLaybackBeats: 0.018,
      snareBackbeatLaybackBeats: 0,
      hatOffsetBeats: 0,
      bassPocketOffsetBeats: 0,
      humanizeMaxBeats: 0.0104,
      pianoProgram: 0,
      bassFeel: 'two_feel',
      bassRegisterMidi: [33, 47],
      compAvoidBeats: [1, 3],
      compFillAction: 'continue_phrase',
      ...kitMasks(6),
    },
  },
  rnb: {
    id: 'rnb',
    bankGroove: 'rnb',
    cEnumName: 'GROOVE_FORM_RNB',
    cIndex: 4,
    title: 'R&B / Neo-Soul 16分口袋',
    compactLabel: 'Neo-Soul 16分',
    compactTiming: '58% 16分 · AFE GK-04',
    shortLabel: 'R&B POCKET',
    subtitle: '58% 16分丝滑口袋 · 军鼓滞后 · Rhodes 电钢 + Questlove/Badu 双鼓行',
    description:
      '88 BPM Neo-Soul 16分口袋（AFE GrooveContract 2.0 · GK-04）：58% 十六分摇摆，军鼓后仰与电钢错拍交织，指弹贝斯锁底鼓。',
    defaultBpm: 88,
    contract: {
      chordChanges: { pickupBars: [2, 3], pickupBeats: 0.5, bassEntry: 'written_beat', delayHalfBar: true },
      grid: 'sixteenth',
      swingRatio: 0.58,
      rhLaybackBeats: 0.022,
      snareBackbeatLaybackBeats: 0.014,
      hatOffsetBeats: 0,
      bassPocketOffsetBeats: 0.006,
      humanizeMaxBeats: 0.0125,
      pianoProgram: 4,
      bassFeel: 'kick_lock',
      bassRegisterMidi: [33, 47],
      compAvoidBeats: [1, 3],
      compFillAction: 'continue_phrase',
      ...kitMasks(8),
    },
  },
  rnb_halftime: {
    id: 'rnb_halftime',
    bankGroove: 'rnb',
    cEnumName: 'GROOVE_FORM_RNB_HALFTIME',
    cIndex: 5,
    title: 'R&B Slow-Jam 丝绒慢板',
    compactLabel: 'R&B Slow-Jam',
    compactTiming: '56% 16分 · AFE GK-05',
    shortLabel: 'SLOW JAM',
    subtitle: '56% 慢板16分 · DX EP + Fretless Bass · 第3拍半速反拍',
    description:
      '66 BPM 丝绒慢板 R&B（AFE GrooveContract 2.0 · GK-05）：56% 十六分摇摆，DX 电钢深沉后仰，无品贝斯在军鼓前干净留气口。',
    defaultBpm: 66,
    contract: {
      chordChanges: { pickupBars: [3], pickupBeats: 0.25, bassEntry: 'written_beat', delayHalfBar: true },
      grid: 'sixteenth',
      swingRatio: 0.56,
      rhLaybackBeats: 0.03,
      snareBackbeatLaybackBeats: 0.012,
      hatOffsetBeats: 0,
      bassPocketOffsetBeats: 0.006,
      humanizeMaxBeats: 0.0146,
      pianoProgram: 5,
      bassFeel: 'kick_lock',
      bassRegisterMidi: [33, 47],
      compAvoidBeats: [2],
      compFillAction: 'continue_phrase',
      ...kitMasks(10),
    },
  },
  pop: {
    id: 'pop',
    bankGroove: 'pop',
    cEnumName: 'GROOVE_FORM_POP',
    cIndex: 6,
    title: 'Pop 现代流行驱动',
    compactLabel: 'Pop 流行直拍',
    compactTiming: '50% 直拍 · AFE GK-06',
    shortLabel: 'POP STRAIGHT',
    subtitle: '50% 精准直拍 · 录音室 8 分闭镲 (A) / 主歌边击留白 (B)',
    description:
      '106 BPM 现代录音室流行驱动（AFE GrooveContract 2.0 · GK-06）：50% 绝对平直网格，干脆瞬态配指弹电贝斯驱动。',
    defaultBpm: 106,
    contract: {
      chordChanges: { pickupBars: [3], pickupBeats: 0.5, bassEntry: 'written_beat', delayHalfBar: false },
      grid: 'eighth',
      swingRatio: 0.5,
      rhLaybackBeats: 0.008,
      snareBackbeatLaybackBeats: 0,
      hatOffsetBeats: 0,
      bassPocketOffsetBeats: 0,
      humanizeMaxBeats: 0.0083,
      pianoProgram: 0,
      bassFeel: 'root_5_pulse',
      bassRegisterMidi: [33, 47],
      compAvoidBeats: [3.5],
      compFillAction: 'continue_phrase',
      ...kitMasks(12),
    },
  },
  pop_16th_ballad: {
    id: 'pop_16th_ballad',
    bankGroove: 'pop',
    cEnumName: 'GROOVE_FORM_POP_16TH_BALLAD',
    cIndex: 7,
    title: 'Pop 抒情大歌律动',
    compactLabel: 'Pop 抒情大歌',
    compactTiming: '50% 直拍 · AFE GK-07',
    shortLabel: 'POP BALLAD',
    subtitle: '50% 抒情大歌网格 · 16分平直闭镲 (A) / 8分叮叮镲高潮 (B)',
    description:
      '74 BPM 抒情流行大歌（AFE GrooveContract 2.0 · GK-07）：50% 十六分直拍，抒情长音低音配宽银幕弦乐 PAD。',
    defaultBpm: 74,
    contract: {
      chordChanges: { pickupBars: [], pickupBeats: 0, bassEntry: 'written_beat', delayHalfBar: false },
      grid: 'sixteenth',
      swingRatio: 0.5,
      rhLaybackBeats: 0.012,
      snareBackbeatLaybackBeats: 0,
      hatOffsetBeats: 0,
      bassPocketOffsetBeats: 0,
      humanizeMaxBeats: 0.0104,
      pianoProgram: 0,
      bassFeel: 'kick_lock',
      bassRegisterMidi: [33, 47],
      compAvoidBeats: [1, 3],
      compFillAction: 'continue_phrase',
      ...kitMasks(14),
    },
  },
  pianosong: {
    id: 'pianosong',
    bankGroove: 'pianosong',
    cEnumName: 'GROOVE_FORM_PIANOSONG',
    cIndex: 8,
    title: 'Piano Song 歌唱性独奏',
    compactLabel: 'Piano 歌唱独奏',
    compactTiming: '50% 呼吸 · AFE GK-08',
    shortLabel: 'PIANO CANTABILE',
    subtitle: '50% 歌唱性自然呼吸 · 轻闭镲/钢刷耳语 + 第4拍留给钢琴独奏过门',
    description:
      '72 BPM 室内乐独奏钢琴呼吸感（AFE GrooveContract 2.0 · GK-08）：自动模式默认关闭 Bass、由大提琴 PAD 唱对位，过门第 4 拍完整让给钢琴。',
    defaultBpm: 72,
    contract: {
      chordChanges: { pickupBars: [], pickupBeats: 0, bassEntry: 'written_beat', delayHalfBar: false },
      grid: 'eighth',
      swingRatio: 0.5,
      rhLaybackBeats: 0.016,
      snareBackbeatLaybackBeats: 0.004,
      hatOffsetBeats: 0,
      bassPocketOffsetBeats: 0,
      humanizeMaxBeats: 0.0188,
      pianoProgram: 0,
      bassFeel: 'pedal_ballad',
      bassRegisterMidi: [33, 47],
      compAvoidBeats: [3.5],
      compFillAction: 'solo_piano_turnaround',
      ...kitMasks(16),
    },
  },
  pianosong_cinematic: {
    id: 'pianosong_cinematic',
    bankGroove: 'pianosong',
    cEnumName: 'GROOVE_FORM_PIANOSONG_CINEMATIC',
    cIndex: 9,
    title: 'Piano Song 电影交响打击乐',
    compactLabel: '影视钢琴 · 半速律动',
    compactTiming: '50% 音乐厅 · AFE GK-09',
    shortLabel: 'CINEMATIC',
    subtitle: '50% 宽银幕半速脉冲 · 呼吸留白闭镲/二分叮叮镲 + 第4拍钢琴独奏过门',
    description:
      '80 BPM 影视钢琴半速脉冲（AFE GrooveContract 2.0 · GK-09）：宽广留白配合慢弦乐/合唱 PAD 层递推进，过门第 4 拍留给钢琴。',
    defaultBpm: 80,
    contract: {
      chordChanges: { pickupBars: [], pickupBeats: 0, bassEntry: 'written_beat', delayHalfBar: false },
      grid: 'sixteenth',
      swingRatio: 0.5,
      rhLaybackBeats: 0.024,
      snareBackbeatLaybackBeats: 0.008,
      hatOffsetBeats: 0,
      bassPocketOffsetBeats: 0,
      humanizeMaxBeats: 0.0125,
      pianoProgram: 0,
      bassFeel: 'pedal_ballad',
      bassRegisterMidi: [33, 47],
      compAvoidBeats: [2],
      compFillAction: 'solo_piano_turnaround',
      ...kitMasks(18),
    },
  },
};

// These tables are shared by every arrangementContract() and every take.
for (const { contract } of Object.values(GROOVE_MODE_META)) {
  Object.freeze(contract.chordChanges.pickupBars);
  Object.freeze(contract.chordChanges);
  Object.freeze(contract.compAvoidBeats);
  Object.freeze(contract.bassRegisterMidi);
  Object.freeze(contract);
}

// Legacy reference clock. MIDI and the straight score use MIDI_PPQN.
export const ESP32_CLOCK_PPQN = 96;
export const ESP32_TICKS_PER_BAR = ESP32_CLOCK_PPQN * 4;

export function getGrooveDrumKit(
  groove: GrooveModeId,
  variant: DrumKitVariantIndex = 0
): GrooveDrumKitSpec {
  const cIndex = GROOVE_MODE_META[groove]?.cIndex ?? 0;
  return AFE_DRUM_KITS[cIndex * 2 + (variant === 1 ? 1 : 0)];
}

export function arrangementContract(
  groove: GrooveModeId,
  variant: DrumKitVariantIndex = 0
): GrooveContract {
  const c = GROOVE_MODE_META[groove].contract;
  const k = getGrooveDrumKit(groove, variant);
  return {
    ...c,
    label: 'AFE ' + k.code + ' · ' + k.name,
    bass_follow_mask: k.bass_follow_mask,
    bass_follow_mask_a: k.bass_follow_mask_a,
    bass_follow_mask_b: k.bass_follow_mask_b,
    drum_only_kick_mask: k.drum_only_kick_mask,
    drum_only_kick_mask_a: k.drum_only_kick_mask_a,
    drum_only_kick_mask_b: k.drum_only_kick_mask_b,
    fillArchetype: k.fillArchetype,
    fillStartBeat: k.smallFillCutStep / 4,
    compFillAction: k.fillPreset === 8 ? 'solo_piano_turnaround' : c.compFillAction,
  };
}

export function drumProgram(kit: GrooveDrumKitSpec, popBKitProgram?: 16 | 24): number {
  if (kit.id === 13 && (popBKitProgram === 16 || popBKitProgram === 24)) {
    return popBKitProgram;
  }
  return kit.program;
}

// Zero-based bar. Only regular hits before the fill takeover can anchor Bass.
// A declared pulse without a kick (e.g. GK-01B) still owns its straight grid.
export function regularKickGrid(kit: GrooveDrumKitSpec, bar: number, simple: boolean,
  mode: BarDirective['drum'] = 'groove', cutStep = 16) {
  const even = !simple && bar % 2 === 1;
  const end = mode === 'tacet' || mode === 'stripped' || mode === 'fill_in' ? 0 :
    mode === 'drum_drop' || (simple && kit.groove === 'pianosong_cinematic') ? Math.min(8, cutStep) : cutStep;
  const active = (1 << end) - 1;
  const solo = simple ? 0 : active & (even ? kit.drum_only_kick_mask_b : kit.drum_only_kick_mask_a);
  const pulse = active & ~solo & (even ? kit.bass_follow_mask_b : kit.bass_follow_mask_a);
  const kicks = active & (even ? kit.kickMaskB : kit.kickMaskA) & (simple ? ~kit.drum_only_kick_mask_a : 0xffff);
  return Object.freeze({ even, kicks, solo, pulse });
}

export function beatBit(beat: number): number {
  const step = (beat % 4) * 4;
  return Number.isInteger(step) ? 1 << step : 0;
}

export function isBassFollowBeat(kit: GrooveDrumKitSpec, beat: number): boolean {
  return Boolean(regularKickGrid(kit, Math.floor(beat / 4), false).pulse & beatBit(beat));
}

function createDrumSubRng(seed: number): () => number {
  let s = (seed >>> 0) || 0x4452554d;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function resolveDrumPieceRole(piece: DrumPiece, baseVelocity: number, step: number, isFill: boolean,
  kit: GrooveDrumKitSpec): RhythmAlignmentRole {
  if (piece === 'snare' || piece === 'clap' || piece === 'brush_tap' || piece === 'brush_slap') {
    return 'DRUM_SNARE';
  }
  if (piece === 'ghost_snare' || piece === 'side_stick' || piece === 'brush_swirl') {
    if (piece === 'ghost_snare') return 'DRUM_GHOST';
    if (piece === kit.topPiece) return 'DRUM_HAT';
    // A side-stick or brush can be either the backbeat or its quiet answer.
    // Fills have no mask. Their quietest backbeat is louder than the strongest ghost (62).
    const ghost = isFill ? baseVelocity < 64 : (kit.ghostMask & ~kit.snareMask & (1 << step)) !== 0;
    return ghost ? 'DRUM_GHOST' : 'DRUM_SNARE';
  }
  if (
    piece === 'closed_hat' ||
    piece === 'open_hat' ||
    piece === 'pedal_hat' ||
    piece === 'ride' ||
    piece === 'ride_bell' ||
    piece === 'shaker' ||
    piece === 'maracas' ||
    piece === 'cabasa' ||
    piece === 'tambourine' ||
    piece === 'triangle'
  ) {
    return 'DRUM_HAT';
  }
  return 'DRUM_KICK';
}

export type BarFillKind = 0 | 1 | 2; // 0 = none, 1 = phrase (小过门), 2 = section (换段大过门)

/**
 * Derive per-bar fill tiers from the harmonic score's actual section boundaries.
 */
export function computeSectionFillPlan(
  score: ReadonlyArray<{
    cycleIndex: number;
    beatStart: number;
    durationBeats: number;
    sectionEnergy?: number;
    directive?: BarDirective;
    bar?: number;
  }>,
  totalBars: number,
  assembledSong = false
): BarFillKind[] {
  const kinds: BarFillKind[] = new Array<BarFillKind>(Math.max(0, totalBars)).fill(0);
  if (totalBars <= 0) return kinds;
  if (totalBars <= 3) {
    kinds[totalBars - 1] = 1;
    return kinds;
  }

  if (assembledSong && score[0]?.directive) {
    for (const ch of score) if (ch.bar && ch.directive) kinds[ch.bar - 1] = ch.directive.fill;
    return kinds;
  }

  const isSectionEnd = new Array<boolean>(totalBars).fill(false);
  let cursor = 0;
  for (let i = 0; i < score.length; i++) {
    cursor += score[i].durationBeats;
    const next = score[i + 1];
    if (!next || next.cycleIndex !== score[i].cycleIndex) {
      const endBar = Math.max(0, Math.min(totalBars - 1, Math.floor((cursor - 0.001) / 4)));
      isSectionEnd[endBar] = true;
    }
  }
  if (totalBars >= 8) {
    for (let b = 7; b < totalBars; b += 8) isSectionEnd[b] = true;
  }

  for (let b = 0; b < totalBars; b++) {
    if (isSectionEnd[b]) {
      kinds[b] = totalBars >= 8 ? 2 : 1;
    } else if ((b + 1) % 4 === 0) {
      kinds[b] = 1;
    }
  }
  return kinds;
}

export function drumFillVariation(
  barIdx: number,
  groove: GrooveModeId,
  fillKind: BarFillKind,
  drumSeed: number,
  simpleTexture = false,
  isFillIn = false
): 0 | 1 | 2 | 3 | 4 {
  if (simpleTexture || fillKind === 0 || isFillIn || groove === 'pianosong' || groove === 'pianosong_cinematic') {
    return 0;
  }
  if (barIdx < 4) return 0;
  if (barIdx === 7) return ((drumSeed & 1) === 1 ? 2 : 0);
  return (((barIdx * 7 + (drumSeed & 0xff)) % 5 + 5) % 5) as 0 | 1 | 2 | 3 | 4;
}

/** Style-idiomatic Drum Fill variations 1..4 (shared 1:1 with GNU C17 ESP_RODATA fill_var table).
 * Variation 0 remains the AFE kit's native fillHits/sectionFillHits; pianosong stays negative space. */
export function resolveDrumFillVariationHits(
  groove: GrooveModeId,
  fillVar: 1 | 2 | 3 | 4,
  fillKind: 1 | 2
): DrumStepHit[] {
  if (groove === 'pianosong' || groove === 'pianosong_cinematic') return [];
  const big = fillKind === 2;
  if (fillVar === 1) {
    if (groove === 'jazz' || groove === 'jazz_bossa') {
      return [
        { step: 14, piece: 'ride_bell', velocity: 74, durBeats: 0.22 },
        { step: 15, piece: 'snare', velocity: 60, durBeats: 0.18 },
      ];
    }
    return [
      { step: 14, piece: 'open_hat', velocity: 64, durBeats: 0.24 },
      { step: 15, piece: 'kick', velocity: 84, durBeats: 0.20 },
    ];
  }
  if (fillVar === 2) {
    switch (groove) {
      case 'boombap':
        return big
          ? [
              { step: 10, piece: 'kick', velocity: 82, durBeats: 0.20 },
              { step: 11, piece: 'ghost_snare', velocity: 52, durBeats: 0.16 },
              { step: 12, piece: 'snare', velocity: 84, durBeats: 0.22 },
              { step: 13, piece: 'ghost_snare', velocity: 54, durBeats: 0.16 },
              { step: 14, piece: 'snare', velocity: 90, durBeats: 0.22 },
              { step: 15, piece: 'kick', velocity: 88, durBeats: 0.20 },
            ]
          : [
              { step: 12, piece: 'side_stick', velocity: 74, durBeats: 0.20 },
              { step: 13, piece: 'ghost_snare', velocity: 48, durBeats: 0.16 },
              { step: 14, piece: 'snare', velocity: 88, durBeats: 0.22 },
              { step: 15, piece: 'kick', velocity: 86, durBeats: 0.20 },
            ];
      case 'lofi_halftime':
      case 'rnb_halftime':
        return [
          { step: 12, piece: 'tom_hi', velocity: 68, durBeats: 0.22 },
          { step: 13, piece: 'ghost_snare', velocity: 44, durBeats: 0.18 },
          { step: 14, piece: 'tom_low', velocity: 78, durBeats: 0.24 },
          { step: 15, piece: 'kick', velocity: 84, durBeats: 0.20 },
        ];
      case 'jazz':
        return [
          { step: 12, piece: 'snare', velocity: 64, durBeats: 0.18 },
          { step: 13, piece: 'tom_hi', velocity: 68, durBeats: 0.20 },
          { step: 14, piece: 'tom_low', velocity: 74, durBeats: 0.22 },
          { step: 15, piece: 'kick', velocity: 70, durBeats: 0.20 },
        ];
      case 'jazz_bossa':
        return [
          { step: 12, piece: 'brush_tap', velocity: 60, durBeats: 0.18 },
          { step: 13, piece: 'brush_swirl', velocity: 54, durBeats: 0.24 },
          { step: 14, piece: 'brush_tap', velocity: 68, durBeats: 0.20 },
          { step: 15, piece: 'kick', velocity: 60, durBeats: 0.20 },
        ];
      case 'rnb':
        return big
          ? [
              { step: 10, piece: 'ghost_snare', velocity: 54, durBeats: 0.16 },
              { step: 11, piece: 'kick', velocity: 80, durBeats: 0.20 },
              { step: 12, piece: 'snare', velocity: 86, durBeats: 0.22 },
              { step: 13, piece: 'ghost_snare', velocity: 48, durBeats: 0.16 },
              { step: 14, piece: 'tom_low', velocity: 84, durBeats: 0.24 },
              { step: 15, piece: 'kick', velocity: 90, durBeats: 0.20 },
            ]
          : [
              { step: 12, piece: 'snare', velocity: 82, durBeats: 0.20 },
              { step: 13, piece: 'ghost_snare', velocity: 46, durBeats: 0.16 },
              { step: 14, piece: 'kick', velocity: 84, durBeats: 0.20 },
              { step: 15, piece: 'snare', velocity: 86, durBeats: 0.20 },
            ];
      default:
        return big
          ? [
              { step: 10, piece: 'ghost_snare', velocity: 58, durBeats: 0.18 },
              { step: 11, piece: 'kick', velocity: 78, durBeats: 0.20 },
              { step: 12, piece: 'tom_hi', velocity: 76, durBeats: 0.22 },
              { step: 13, piece: 'tom_mid', velocity: 82, durBeats: 0.22 },
              { step: 14, piece: 'tom_low', velocity: 88, durBeats: 0.24 },
              { step: 15, piece: 'kick', velocity: 92, durBeats: 0.20 },
            ]
          : [
              { step: 12, piece: 'snare', velocity: 72, durBeats: 0.20 },
              { step: 13, piece: 'ghost_snare', velocity: 46, durBeats: 0.18 },
              { step: 14, piece: 'tom_mid', velocity: 82, durBeats: 0.22 },
              { step: 15, piece: 'tom_low', velocity: 88, durBeats: 0.22 },
            ];
    }
  }
  if (fillVar === 3) {
    switch (groove) {
      case 'boombap':
        return [
          { step: 12, piece: 'snare', velocity: 88, durBeats: 0.22 },
          { step: 14, piece: 'kick', velocity: 84, durBeats: 0.20 },
          { step: 15, piece: 'kick', velocity: 90, durBeats: 0.20 },
        ];
      case 'lofi_halftime':
        return [
          { step: 12, piece: 'side_stick', velocity: 68, durBeats: 0.18 },
          { step: 13, piece: 'closed_hat', velocity: 50, durBeats: 0.14 },
          { step: 14, piece: 'open_hat', velocity: 62, durBeats: 0.28 },
          { step: 15, piece: 'kick', velocity: 82, durBeats: 0.20 },
        ];
      case 'jazz':
        return [
          { step: 12, piece: 'ride', velocity: 74, durBeats: 0.22 },
          { step: 12, piece: 'pedal_hat', velocity: 58, durBeats: 0.14 },
          { step: 13, piece: 'snare', velocity: 58, durBeats: 0.16 },
          { step: 14, piece: 'ride_bell', velocity: 74, durBeats: 0.22 },
          { step: 15, piece: 'snare', velocity: 72, durBeats: 0.20 },
        ];
      case 'jazz_bossa':
        return [
          { step: 12, piece: 'brush_swirl', velocity: 58, durBeats: 0.32 },
          { step: 12, piece: 'pedal_hat', velocity: 54, durBeats: 0.14 },
          { step: 14, piece: 'brush_tap', velocity: 62, durBeats: 0.18 },
          { step: 15, piece: 'brush_tap', velocity: 68, durBeats: 0.18 },
        ];
      case 'rnb':
        return [
          { step: 12, piece: 'side_stick', velocity: 78, durBeats: 0.20 },
          { step: 13, piece: 'ghost_snare', velocity: 50, durBeats: 0.16 },
          { step: 14, piece: 'open_hat', velocity: 64, durBeats: 0.28 },
          { step: 15, piece: 'snare', velocity: 88, durBeats: 0.22 },
        ];
      case 'rnb_halftime':
        return [
          { step: 12, piece: 'ghost_snare', velocity: 50, durBeats: 0.16 },
          { step: 13, piece: 'snare', velocity: 76, durBeats: 0.20 },
          { step: 14, piece: 'kick', velocity: 82, durBeats: 0.20 },
          { step: 15, piece: 'open_hat', velocity: 62, durBeats: 0.28 },
        ];
      case 'pop':
        return [
          { step: 12, piece: 'snare', velocity: 86, durBeats: 0.20 },
          { step: 13, piece: 'kick', velocity: 82, durBeats: 0.20 },
          { step: 14, piece: 'snare', velocity: 88, durBeats: 0.20 },
          { step: 15, piece: 'snare', velocity: 94, durBeats: 0.22 },
        ];
      default:
        return [
          { step: 12, piece: 'snare', velocity: 82, durBeats: 0.22 },
          { step: 13, piece: 'tom_hi', velocity: 74, durBeats: 0.20 },
          { step: 14, piece: 'tom_mid', velocity: 80, durBeats: 0.22 },
          { step: 15, piece: 'kick', velocity: 86, durBeats: 0.20 },
        ];
    }
  }
  // fillVar === 4: 2-beat big section turnarounds & compact expressive small turnarounds
  switch (groove) {
    case 'boombap':
      return big
        ? [
            { step: 10, piece: 'snare', velocity: 82, durBeats: 0.22 },
            { step: 11, piece: 'kick', velocity: 80, durBeats: 0.20 },
            { step: 12, piece: 'ghost_snare', velocity: 54, durBeats: 0.16 },
            { step: 14, piece: 'snare', velocity: 90, durBeats: 0.22 },
            { step: 15, piece: 'kick', velocity: 90, durBeats: 0.20 },
          ]
        : [
            { step: 12, piece: 'side_stick', velocity: 76, durBeats: 0.20 },
            { step: 14, piece: 'open_hat', velocity: 62, durBeats: 0.26 },
            { step: 15, piece: 'snare', velocity: 86, durBeats: 0.20 },
          ];
    case 'lofi_halftime':
      return big
        ? [
            { step: 10, piece: 'side_stick', velocity: 68, durBeats: 0.20 },
            { step: 12, piece: 'tom_low', velocity: 74, durBeats: 0.24 },
            { step: 14, piece: 'open_hat', velocity: 62, durBeats: 0.28 },
            { step: 15, piece: 'kick', velocity: 84, durBeats: 0.20 },
          ]
        : [
            { step: 12, piece: 'tom_low', velocity: 72, durBeats: 0.24 },
            { step: 14, piece: 'ghost_snare', velocity: 48, durBeats: 0.18 },
            { step: 15, piece: 'kick', velocity: 82, durBeats: 0.20 },
          ];
    case 'jazz':
      return big
        ? [
            { step: 10, piece: 'snare', velocity: 68, durBeats: 0.20 },
            { step: 12, piece: 'ride', velocity: 74, durBeats: 0.22 },
            { step: 12, piece: 'pedal_hat', velocity: 58, durBeats: 0.14 },
            { step: 14, piece: 'tom_hi', velocity: 72, durBeats: 0.22 },
            { step: 15, piece: 'snare', velocity: 76, durBeats: 0.20 },
          ]
        : [
            { step: 12, piece: 'ride', velocity: 72, durBeats: 0.22 },
            { step: 12, piece: 'pedal_hat', velocity: 58, durBeats: 0.14 },
            { step: 14, piece: 'tom_hi', velocity: 70, durBeats: 0.22 },
            { step: 15, piece: 'kick', velocity: 68, durBeats: 0.20 },
          ];
    case 'jazz_bossa':
      return big
        ? [
            { step: 10, piece: 'side_stick', velocity: 62, durBeats: 0.18 },
            { step: 12, piece: 'brush_tap', velocity: 62, durBeats: 0.18 },
            { step: 12, piece: 'pedal_hat', velocity: 54, durBeats: 0.14 },
            { step: 14, piece: 'brush_tap', velocity: 68, durBeats: 0.20 },
            { step: 15, piece: 'kick', velocity: 60, durBeats: 0.20 },
          ]
        : [
            { step: 12, piece: 'side_stick', velocity: 62, durBeats: 0.18 },
            { step: 14, piece: 'brush_tap', velocity: 66, durBeats: 0.18 },
            { step: 15, piece: 'kick', velocity: 58, durBeats: 0.20 },
          ];
    case 'rnb':
      return big
        ? [
            { step: 10, piece: 'kick', velocity: 82, durBeats: 0.20 },
            { step: 11, piece: 'snare', velocity: 76, durBeats: 0.18 },
            { step: 12, piece: 'ghost_snare', velocity: 52, durBeats: 0.16 },
            { step: 13, piece: 'tom_hi', velocity: 76, durBeats: 0.20 },
            { step: 14, piece: 'tom_low', velocity: 84, durBeats: 0.24 },
            { step: 15, piece: 'kick', velocity: 90, durBeats: 0.20 },
          ]
        : [
            { step: 12, piece: 'kick', velocity: 82, durBeats: 0.20 },
            { step: 13, piece: 'ghost_snare', velocity: 48, durBeats: 0.16 },
            { step: 14, piece: 'snare', velocity: 86, durBeats: 0.22 },
            { step: 15, piece: 'open_hat', velocity: 64, durBeats: 0.26 },
          ];
    case 'rnb_halftime':
      return big
        ? [
            { step: 10, piece: 'ghost_snare', velocity: 52, durBeats: 0.18 },
            { step: 11, piece: 'kick', velocity: 80, durBeats: 0.20 },
            { step: 12, piece: 'tom_hi', velocity: 72, durBeats: 0.22 },
            { step: 14, piece: 'open_hat', velocity: 64, durBeats: 0.28 },
            { step: 15, piece: 'kick', velocity: 86, durBeats: 0.20 },
          ]
        : [
            { step: 12, piece: 'ghost_snare', velocity: 48, durBeats: 0.16 },
            { step: 14, piece: 'tom_low', velocity: 78, durBeats: 0.24 },
            { step: 15, piece: 'kick', velocity: 84, durBeats: 0.20 },
          ];
    case 'pop':
      return big
        ? [
            { step: 10, piece: 'snare', velocity: 80, durBeats: 0.22 },
            { step: 12, piece: 'snare', velocity: 86, durBeats: 0.20 },
            { step: 13, piece: 'tom_mid', velocity: 82, durBeats: 0.20 },
            { step: 14, piece: 'tom_low', velocity: 88, durBeats: 0.24 },
            { step: 15, piece: 'snare', velocity: 94, durBeats: 0.22 },
          ]
        : [
            { step: 12, piece: 'snare', velocity: 84, durBeats: 0.22 },
            { step: 14, piece: 'tom_hi', velocity: 82, durBeats: 0.22 },
            { step: 15, piece: 'kick', velocity: 88, durBeats: 0.20 },
          ];
    default:
      return big
        ? [
            { step: 10, piece: 'snare', velocity: 78, durBeats: 0.22 },
            { step: 11, piece: 'kick', velocity: 80, durBeats: 0.20 },
            { step: 12, piece: 'snare', velocity: 84, durBeats: 0.20 },
            { step: 13, piece: 'tom_hi', velocity: 80, durBeats: 0.20 },
            { step: 14, piece: 'tom_mid', velocity: 84, durBeats: 0.22 },
            { step: 15, piece: 'tom_low', velocity: 90, durBeats: 0.24 },
          ]
        : [
            { step: 12, piece: 'ghost_snare', velocity: 50, durBeats: 0.18 },
            { step: 13, piece: 'snare', velocity: 78, durBeats: 0.20 },
            { step: 14, piece: 'tom_low', velocity: 84, durBeats: 0.24 },
            { step: 15, piece: 'kick', velocity: 88, durBeats: 0.20 },
          ];
  }
}

function bandStops(groove: GrooveModeId, kind: BarFillKind, variation: number) {
  return kind === 2 && variation === 1 && groove !== 'jazz' && groove !== 'jazz_bossa' &&
    groove !== 'pianosong' && groove !== 'pianosong_cinematic';
}

export function planDrumFill(kit: GrooveDrumKitSpec, bar: number, kind: BarFillKind, seed: number,
  simple: boolean, fillIn: boolean) {
  const variation = drumFillVariation(bar, kit.groove, kind, seed, simple, fillIn);
  const base = kind === 2 ? kit.bigFillCutStep : kit.smallFillCutStep;
  const cutStep = variation ? Math.min(base, (variation === 2 || variation === 4) && kind === 2 ? 10 : 12) : base;
  return Object.freeze({ variation, cutStep, bandStop: bandStops(kit.groove, kind, variation) });
}

type CompletePlan = ReturnType<typeof import('./harmonyEngine').createArrangementPlan>;
type DrumClock = typeof import('./harmonyEngine').warpBeatByGrooveContract;

/** A straight hit carries its own performance intent. No warped time or MIDI key yet. */
export interface DrumScoreHit {
  readonly id: string;
  readonly bar: number;
  readonly piece: DrumPiece;
  readonly straightBeatInBar: number;
  readonly role: RhythmAlignmentRole;
  readonly jitterBeats: number;
  readonly earliestBeat: number;
  readonly releaseBy?: number;
  readonly durationBeats: number;
  readonly velocity: number;
  readonly isFill: boolean;
}

export interface DrumScore {
  readonly hits: readonly DrumScoreHit[];
  readonly totalBars: number;
  readonly contract: GrooveContract;
  readonly tempoBpm?: number;
}

function drumTempo(bpm?: number) {
  return bpm ? Math.max(40, Math.min(200, bpm)) : undefined;
}

/** The generator owns one RNG and one open-hat latch for the whole take.
 * Calling next() writes just this phrase, including any choke from the last. */
export function* drumScoreBlocks(plan: CompletePlan, blockBars: BlockBars = 4) {
  const { kit, contract, config, bars, drumSeed } = plan;
  const writeBar = createDrumWriter(kit, contract, bars, drumSeed, config.tempoBpm, config.popBKitProgram,
    config.textureComplexity === 'simple');
  for (const block of phraseBlocks(plan, blockBars)) {
    const hits: DrumScoreHit[] = [];
    for (let b = block.firstBar; b < block.endBar; ++b) {
      const bar = bars[b];
      writeBar(b, hits, bar.entry === undefined ? undefined : bar);
    }
    yield { ...block, hits };
  }
}

/** Collect the final straight score for the full-song preview and export. */
export function generateDrumScore(plan: CompletePlan, blockBars: BlockBars = 4): DrumScore {
  const hits: DrumScoreHit[] = [];
  for (const block of drumScoreBlocks(plan, blockBars)) hits.push(...block.hits);
  return drumScoreFromHits(plan, hits);
}

export function drumScoreFromHits(plan: CompletePlan, hits: DrumScoreHit[]): DrumScore {
  return { hits, totalBars: plan.totalBars, contract: plan.contract, tempoBpm: drumTempo(plan.config.tempoBpm) };
}

/** L3 projects each attack once. Retrigger gates depend on the actual performed order. */
export function performDrums(score: DrumScore, warp: DrumClock): DrumEvent[] {
  const { hits, totalBars, contract, tempoBpm } = score;
  const drums = hits.map<DrumEvent>(hit => {
    const barStart = (hit.bar - 1) * 4;
    const warped = warp(hit.straightBeatInBar, hit.role, contract, true, tempoBpm);
    const raw = barStart + warped + hit.jitterBeats;
    const startBeat = Math.max(hit.earliestBeat, Math.min(totalBars * 4 - 0.04, Math.round(raw * 10000) / 10000));
    const beatInBar = Math.max(0, Math.min(3.96, Math.round((startBeat - barStart) * 10000) / 10000));
    return {
      id: hit.id, bar: hit.bar, beatInBar, piece: hit.piece, startBeat,
      durationBeats: hit.releaseBy === undefined ? hit.durationBeats : Math.min(hit.durationBeats, hit.releaseBy - startBeat),
      velocity: hit.velocity, isFill: hit.isFill,
    };
  });
  return closeNoteGates(drums, d => DRUM_GM_NOTE[d.piece], totalBars * 4, 12, tempoBpm);
}

/** Compatibility entry point for callers without an arrangement plan. */
export function renderDrumTrackForGroove(
  groove: GrooveModeId,
  totalBars: number,
  contract: GrooveContract,
  drumFillEnabled: boolean,
  warpFn: DrumClock,
  drumKitVariant: DrumKitVariantIndex = 0,
  tempoBpm?: number,
  drumSeed = 0x4452554d,
  barEnergies?: number[],
  plannedFills?: BarFillKind[],
  popBKitProgram?: 16 | 24,
  directives?: readonly BarDirective[],
  simpleTexture = false
): { drums: DrumEvent[]; fillBars: number[]; barFillKinds: BarFillKind[] } {
  const kit = getGrooveDrumKit(groove, drumKitVariant);
  const fillBars: number[] = [];
  const resolvedFillKinds: BarFillKind[] = plannedFills ?? Array.from({ length: totalBars }, (_, b) =>
    (b + 1) % 8 === 0 ? (simpleTexture ? 1 : 2) : !simpleTexture && (b + 1) % 4 === 0 ? 1 : 0);
  const bars = Array.from({ length: totalBars }, (_, b) => {
    const audible = directives?.[b]?.drum !== 'tacet';
    const fill = drumFillEnabled ? resolvedFillKinds[b] ?? 0 : 0;
    if (audible && fill) fillBars.push(b + 1);
    const mode = directives?.[b]?.drum;
    const drumFill = planDrumFill(kit, b, fill, drumSeed, simpleTexture, mode === 'fill_in');
    const kickGrid = regularKickGrid(kit, b, simpleTexture, mode, fill ? drumFill.cutStep : 16);
    return { audible, fill, energy: barEnergies?.[b] ?? 0.78, drumFill, kickGrid };
  });
  const writeBar = createDrumWriter(kit, contract, bars, drumSeed, tempoBpm, popBKitProgram, simpleTexture);
  const hits: DrumScoreHit[] = [];
  for (let b = 0; b < totalBars; ++b) writeBar(b, hits, directives?.[b]);
  const score = { hits, totalBars, contract, tempoBpm: drumTempo(tempoBpm) };
  return { drums: performDrums(score, warpFn), fillBars, barFillKinds: resolvedFillKinds };
}

function createDrumWriter(
  kit: GrooveDrumKitSpec, contract: GrooveContract,
  bars: readonly { audible: boolean; energy: number; fill: BarFillKind; drumFill: ReturnType<typeof planDrumFill>;
    kickGrid: ReturnType<typeof regularKickGrid> }[],
  drumSeed: number, tempoBpm: number | undefined, popBKitProgram: 16 | 24 | undefined,
  simpleTexture: boolean
) {
  const groove = kit.groove;
  const activeProg = drumProgram(kit, popBKitProgram);
  const safeTempo = drumTempo(tempoBpm);
  const rng = createDrumSubRng(drumSeed);
  const humanizeMax = contract.humanizeMaxBeats ?? 0;

  let prevEndedOpenHat = false;
  return (b: number, score: DrumScoreHit[], directive?: { drum: BarDirective['drum']; entry?: boolean }) => {
    if (!bars[b].audible) {
      prevEndedOpenHat = false;
      return;
    }
    const { energy, fill: fillKind } = bars[b];
    const velScale = 0.78 + energy * 0.28;
    const pushHit = (
      tag: string,
      piece: DrumPiece,
      straightBeatInBar: number,
      durBeats: number,
      baseVel: number,
      isFill = false,
      noHumanize = false
    ) => {
      const role = resolveDrumPieceRole(piece, baseVel, Math.round(straightBeatInBar * 4), isFill, kit);
      // Keep consuming the same RNG draw for dynamics; AFE timing itself is contractual (jitter = 0).
      if (!noHumanize && humanizeMax > 0) rng();
      const velJitter = Math.round((rng() * 2 - 1) * 5);
      const finalVel = Math.max(20, Math.min(118, Math.round(baseVel * velScale) + velJitter));

      score.push({
        id: `dr-b${b}-${tag}`,
        bar: b + 1,
        straightBeatInBar, piece, role,
        jitterBeats: 0,
        earliestBeat: directive ? b * 4 + (directive.drum === 'fill_in' ? 2 : 0) : 0,
        releaseBy: directive ? (b + 1) * 4 - (directive.drum === 'drum_drop' ? 2 : 0) : undefined,
        durationBeats: durBeats,
        velocity: finalVel,
        isFill,
      });
    };

    const isFillBar = fillKind > 0;
    const isDrive = !simpleTexture && directive?.drum === 'drive';
    const isClimax = isDrive && energy >= 0.91;
    const { variation: fillVar, cutStep: fillCutStep } = bars[b].drumFill;

    const { kickGrid } = bars[b];
    const hits = kickGrid.even ? kit.evenStepHits : kit.stepHits;
    const isPopOrRnb = groove === 'pop' || groove === 'pop_16th_ballad' || groove === 'rnb' || groove === 'rnb_halftime';
    const hasSideStickAt = (step: number) => hits.some(h => h.step === step && h.piece === 'side_stick');
    const hasPieceAt = (piece: DrumPiece, step: number) => hits.some(h => h.step === step && h.piece === piece);
    const openHatLiftBar = isDrive && !isFillBar && (
      ((groove === 'pop' || groove === 'pop_16th_ballad') && isClimax && b % 2 === 0) ||
      ((groove === 'boombap' || groove === 'lofi_halftime' || groove === 'rnb' || groove === 'rnb_halftime') && b % 2 === 1)
    );
    let barHasHatAt0 = false;
    let barEndedOpenHat = false;

    hits.forEach((hit, idx) => {
      if (hit.piece === 'kick' && !(kickGrid.kicks & (1 << hit.step))) return;
      if (directive?.drum === 'fill_in' || (directive?.drum === 'drum_drop' && hit.step >= 8)) return;
      let piece: DrumPiece = hit.piece;
      let vel = hit.velocity;
      if (directive?.drum === 'stripped') {
        const isStrippedRim = isPopOrRnb && (hit.piece === 'snare' || hit.piece === 'clap') &&
          (hit.step === 4 || hit.step === 12 || (groove === 'rnb_halftime' && hit.step === 8)) &&
          !hasSideStickAt(hit.step);
        if (isStrippedRim) {
          piece = 'side_stick';
          vel = Math.max(44, vel - 14);
        } else if (!(LIGHT_PIECES as readonly DrumPiece[]).includes(hit.piece)
            && !(groove === 'pianosong_cinematic' && hit.piece === 'tom_low' && hit.step === 0)) {
          return;
        }
      }
      if (simpleTexture) {
        if (piece === 'ghost_snare' || piece === 'clap' || piece === 'tambourine') return;
        if (hit.prob !== undefined && hit.prob < 1) return;
        if (hit.step % 4 !== 0 && (
          piece === 'closed_hat' || piece === 'open_hat' || piece === 'shaker' ||
          piece === 'cabasa' || piece === 'maracas' ||
          piece === 'brush_tap' || piece === 'brush_swirl' ||
          ((groove === 'pop_16th_ballad' || groove === 'jazz_bossa') && piece === 'ride') ||
          (groove === 'jazz' && piece === 'snare')
        )) return;
        if (groove === 'pianosong_cinematic' && hit.step >= 8 && piece === 'tom_low') return;
      }
      if (isFillBar && hit.step >= fillCutStep) return;
      if (hit.prob !== undefined && rng() > hit.prob) return;

      if (isDrive) {
        if ((kit.id === 12 || kit.id === 14) && piece === 'closed_hat') {
          piece = 'ride';
          vel = Math.min(110, vel + 4);
        }
        if (groove === 'jazz' && b % 2 === 0 && hit.step === 4 && piece === 'ride') {
          piece = 'ride_bell';
          vel = Math.min(110, vel + 4);
        }
        if (openHatLiftBar && hit.step === 14 && (piece === 'closed_hat' || piece === 'ride')) {
          return;
        }
        if ((groove === 'boombap' || groove === 'lofi_halftime' || groove === 'rnb' || groove === 'rnb_halftime') &&
            piece === 'kick' && hit.step === 0) {
          vel = Math.min(116, vel + 4);
        }
      }

      if (hit.step === 0 && (piece === 'closed_hat' || piece === 'pedal_hat')) barHasHatAt0 = true;
      if (piece === 'open_hat' && hit.step >= 12) barEndedOpenHat = true;
      const straightBeat = hit.step * 0.25;
      pushHit(
        `s${hit.step}-${piece}-${idx}`,
        piece,
        straightBeat,
        hit.durBeats ?? 0.24,
        vel,
        false,
        hit.step === 0 && piece === 'kick'
      );
    });

    if (prevEndedOpenHat && directive?.drum !== 'fill_in' && !barHasHatAt0) {
      pushHit('oh-choke', 'pedal_hat', 0.0, 0.14, 26, false, true);
    }

    if (isDrive && !isFillBar) {
      if (openHatLiftBar && !hasPieceAt('open_hat', 14)) {
        const ohVel = (groove === 'pop' || groove === 'pop_16th_ballad') ? 62 : 56;
        pushHit('drv-oh-14', 'open_hat', 3.5, 0.34, ohVel);
        barEndedOpenHat = true;
      }
      if ((groove === 'pop' || groove === 'pop_16th_ballad') && isClimax) {
        if (!hasPieceAt('tambourine', 4)) pushHit('drv-tamb-4', 'tambourine', 1.0, 0.20, 56);
        if (!hasPieceAt('tambourine', 12)) pushHit('drv-tamb-12', 'tambourine', 3.0, 0.20, 56);
      }
      if (groove === 'rnb' && isClimax && !hasPieceAt('shaker', 0)) {
        for (const s of [0, 4, 8, 12]) {
          pushHit(`drv-shk-${s}`, 'shaker', s * 0.25, 0.18, s % 8 === 0 ? 44 : 38);
        }
      }
      if (groove === 'jazz') {
        const compSlot = ((b + (drumSeed & 7)) % 3 + 3) % 3;
        const compStep = compSlot === 0 ? 6 : compSlot === 1 ? 14 : -1;
        if (compStep >= 0 && !hasPieceAt('snare', compStep)) {
          pushHit(`drv-jz-sn-${compStep}`, 'snare', compStep * 0.25, 0.16, 52);
        }
      }
      if (groove === 'pianosong' && b % 2 === 0) {
        if (kit.id === 16) pushHit('drv-ps-tom0', 'tom_low', 0.0, 0.45, 56, false, true);
        else if (kit.id === 17) pushHit('drv-ps-tri0', 'triangle', 0.0, 0.65, 46, false, true);
      }
    }

    if (fillKind !== 0) {
      const fillHits: DrumStepHit[] = fillVar !== 0
        ? resolveDrumFillVariationHits(groove, fillVar, fillKind)
        : (fillKind === 2 ? kit.sectionFillHits : kit.fillHits);

      const flamBeatOffset = Math.max(0.035, Math.min(0.06, 0.024 * (safeTempo ?? 96) / 60));
      let flamDone = false;
      const totalFill = fillHits.length;
      for (let fi = 0; fi < totalFill; fi++) {
        const hit = fillHits[fi];
        if (directive?.drum === 'fill_in' && hit.step < Math.max(8, fillCutStep)) continue;
        const ramp = !simpleTexture && totalFill >= 2
          ? Math.round(-8 + (14 * fi) / (totalFill - 1))
          : 0;
        const hitVel = Math.max(32, Math.min(114, hit.velocity + ramp));
        if (!simpleTexture && !flamDone && directive?.drum !== 'fill_in' &&
            groove !== 'pianosong' && groove !== 'pianosong_cinematic' &&
            (fillKind === 2 || fillVar === 2 || fillVar === 4) &&
            (hit.piece === 'snare' || hit.piece === 'tom_hi' || hit.piece === 'tom_mid') &&
            hit.step >= 8) {
          const graceBeat = Math.max(2.0, hit.step / 4 - flamBeatOffset);
          pushHit(`fill-flam-${hit.step}`, hit.piece, graceBeat, 0.12, Math.max(30, hitVel - 26), true, true);
          flamDone = true;
        }
        if (hit.piece === 'open_hat' && hit.step >= 12) barEndedOpenHat = true;
        pushHit(`fill-${hit.step}-${hit.piece}-${fi}`, hit.piece, hit.step / 4, hit.durBeats ?? 0.24, hitVel, true);
      }
      if (fillKind === 2 && kit.id === 13 && activeProg === 24) {
        pushHit('fill-12-reverse_cymbal', 'reverse_cymbal', 3.0, 1.0, 86, true, true);
      }
    }
    prevEndedOpenHat = barEndedOpenHat;
  };
}
