import { phraseBlocks, type BlockBars } from './phraseBlocks';
import { buildAfeDrumKits } from './afeDrums';
import { createDrumPerformerV2, planDrumFillV2, type PlannedDrumFillV2 } from './drumPerformer';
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
      snareBackbeatLaybackBeats: 0.02,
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
      snareBackbeatLaybackBeats: 0.018,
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
      snareBackbeatLaybackBeats: 0.008,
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
      snareBackbeatLaybackBeats: 0.008,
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
      snareBackbeatLaybackBeats: 0.018,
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
      snareBackbeatLaybackBeats: 0.019,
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
      snareBackbeatLaybackBeats: 0.006,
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
      snareBackbeatLaybackBeats: 0.008,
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

// L3 starts with the surviving regular row. Entry, feather and stop kicks are added below.
// A declared pulse without a kick (e.g. GK-01B) still owns its straight grid.
// The legacy third argument remains for callers sharing the Bass recipe API.
// Sparse bars play the same two-bar kit skeleton, including drummer-only kicks.
export function regularKickGrid(kit: GrooveDrumKitSpec, bar: number, _simple: boolean,
  mode: BarDirective['drum'] = 'groove', cutStep = 16) {
  const even = bar % 2 === 1;
  const end = mode === 'tacet' || mode === 'stripped' || mode === 'fill_in' ? 0 :
    mode === 'drum_drop' ? Math.min(8, cutStep) : cutStep;
  const active = (1 << end) - 1;
  const solo = active & (even ? kit.drum_only_kick_mask_b : kit.drum_only_kick_mask_a);
  const pulse = active & ~solo & (even ? kit.bass_follow_mask_b : kit.bass_follow_mask_a);
  const kicks = active & (even ? kit.kickMaskB : kit.kickMaskA);
  const g = kit.groove;
  const quarter = g === 'jazz' ? 0x1111 :
    g === 'jazz_bossa' || g === 'pianosong_cinematic' ? 0x101 : g === 'pop' ? 0x100 : 0;
  const follow = GROOVE_MODE_META[g].contract.bassFeel === 'kick_lock' ? pulse : 0;
  const anchors = kicks & ~solo & (follow | quarter);
  return Object.freeze({ even, kicks, solo, pulse, anchors });
}

export function beatBit(beat: number): number {
  const step = (beat % 4) * 4;
  return Number.isInteger(step) ? 1 << step : 0;
}

export function isBassFollowBeat(kit: GrooveDrumKitSpec, beat: number): boolean {
  return Boolean(regularKickGrid(kit, Math.floor(beat / 4), false).pulse & beatBit(beat));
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

export function planDrumFill(
  kit: GrooveDrumKitSpec,
  bar: number,
  kind: BarFillKind,
  seed: number,
  drumSparse: boolean,
  fillIn: boolean,
  ctx?: {
    drum?: BarDirective['drum'];
    nextDrum?: BarDirective['drum'];
    nextEntry?: boolean;
    nextIsOutro?: boolean;
    energy?: number;
    sectionEnd?: boolean;
  }
): PlannedDrumFillV2 {
  return planDrumFillV2(kit, bar, kind, seed, drumSparse, {
    ...ctx,
    drum: ctx?.drum ?? (fillIn ? 'fill_in' : 'groove'),
  });
}

// L3. Resolve the requested rhythm before intensity. The accompaniment follows only
// guaranteed kicks. Optional pickup notes inside a fill stay with the drummer.
export function planBarRhythm(kit: GrooveDrumKitSpec, b: number, drumSeed: number, drumSparse: boolean,
  enabled: boolean, fillsEnabled: boolean, requested: BarFillKind,
  ctx: NonNullable<Parameters<typeof planDrumFill>[6]> & { barInSection: number }) {
  const drum = ctx.drum ?? 'groove';
  const audible = enabled && drum !== 'tacet';
  const entry = drum === 'fill_in';
  const drop = drum === 'drum_drop';
  const optional = audible && fillsEnabled;
  const intensity: BarFillKind = !optional || drop ? 0 :
    entry ? (drumSparse || ctx.nextDrum === 'stripped' || ctx.nextDrum === 'tacet' ? 1 : 2) :
    ctx.sectionEnd && ctx.nextEntry ? (drumSparse ? 1 : 2) :
    drumSparse ? (requested === 2 ? 1 : 0) : requested;
  const drumFill = planDrumFill(kit, b, intensity, drumSeed, drumSparse, entry,
    audible ? ctx : { drum: 'tacet' });
  const quiet = drumFill.mode === 'quiet_taper';
  const active = !quiet && drumFill.mode !== 'none';
  const fill: BarFillKind = active && drumFill.mode !== 'micro_tail' ? intensity : 0;
  const g = kit.groove;
  const bandEntry = entry && optional && !g.startsWith('pianosong');
  const regular = regularKickGrid(kit, b, drumSparse, audible ? drum : 'tacet', drumFill.cutStep);
  const lift = (g === 'pop' || g === 'pop_16th_ballad' || g === 'rnb' || g === 'rnb_halftime') &&
    !drumSparse && ctx.barInSection >= 4 && !active;
  const structural = !audible ? 0 : drop ? 1 << 8 : bandEntry ? 1 << 12 :
    drum === 'stripped' && g !== 'pianosong' ? (lift ? 0x101 : 1) : 0;
  const kickGrid = Object.freeze({ ...regular, kicks: regular.kicks | structural,
    anchors: regular.anchors | structural });
  const handover = drumFill.mode === 'phrase_1beat' || drumFill.mode === 'section_2beat';
  const allowBassApproach = !quiet && !drop && (!handover || g === 'jazz');
  const bassRestMask = handover ? (drumFill.cutStep < 12 ? 0xf000 : 0x1000) : 0;
  const allowMicroFill = optional && !drumSparse && !active && !quiet && (drum === 'groove' || drum === 'drive');
  const drumPickupStep = optional && drop && ctx.nextDrum !== 'tacet' ? 14 : 0;
  return { audible, drum, drumSparse, fill, drumFill, kickGrid, allowMicroFill, drumPickupStep, allowBassApproach,
    barInSection: ctx.barInSection, allowSwell: ctx.nextDrum !== 'tacet',
    bassRestMask, bassEntryBeat: bandEntry ? b*4+3 : undefined, releaseBeat: drop ? b*4+2.75 : undefined };
}

type CompletePlan = ReturnType<typeof import('./harmonyEngine').createArrangementPlan>;
type DrumClock = typeof import('./harmonyEngine').warpBeatByGrooveContract;

/** A straight hit carries its own performance intent. No warped time or MIDI key yet. */
export interface DrumScoreHit {
  readonly id: string;
  readonly bar: number;
  readonly piece: DrumPiece;
  readonly straightBeatInBar: number;
  readonly unwarpedBeatInBar?: boolean;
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
  const { kit, contract, config, bars, drumSeed, instruments } = plan;
  const writeBar = createDrumPerformerV2(
    kit,
    contract,
    bars,
    drumSeed,
    config.tempoBpm,
    instruments.drum.program,
    instruments.drum.timbreFamily
  );
  for (const block of phraseBlocks(plan, blockBars)) {
    const hits: DrumScoreHit[] = [];
    for (let b = block.firstBar; b < block.endBar; ++b) {
      writeBar(b, hits);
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

/** L4 projects each attack once. Retrigger gates depend on the actual performed order. */
export function performDrums(score: DrumScore, warp: DrumClock): DrumEvent[] {
  const { hits, totalBars, contract, tempoBpm } = score;
  let lastBoundary: number | undefined, projected = 0;
  const boundary = (beat: number) => {
    if (Number.isInteger(beat)) return beat;
    if (lastBoundary !== beat) {
      lastBoundary = beat;
      projected = warp(beat, 'HARMONY', contract, false, tempoBpm);
    }
    return projected;
  };
  const drums = hits.map<DrumEvent>(hit => {
    const barStart = (hit.bar - 1) * 4;
    let warped: number;
    if (hit.unwarpedBeatInBar) {
      const whole = Math.floor(hit.straightBeatInBar + 1e-9);
      const frac = hit.straightBeatInBar - whole;
      warped = warp(whole, hit.role, contract, true, tempoBpm) + frac;
    } else {
      warped = warp(hit.straightBeatInBar, hit.role, contract, true, tempoBpm);
    }
    const raw = barStart + warped + hit.jitterBeats;
    const startBeat = Math.max(boundary(hit.earliestBeat), Math.min(totalBars * 4 - 0.04, Math.round(raw * 10000) / 10000));
    const beatInBar = Math.max(0, Math.min(3.96, Math.round((startBeat - barStart) * 10000) / 10000));
    return {
      id: hit.id, bar: hit.bar, beatInBar, piece: hit.piece, startBeat,
      durationBeats: hit.releaseBy === undefined ? hit.durationBeats : Math.min(hit.durationBeats, boundary(hit.releaseBy) - startBeat),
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
  const bars = Array.from({ length: totalBars }, (_, b) => {
    const energy = barEnergies?.[b] ?? 0.78;
    const requested = plannedFills?.[b] ?? ((b+1)%8 === 0 ? 2 : (b+1)%4 === 0 ? 1 : 0);
    const drumSparse = directives?.[b]?.parts?.drumSparse ?? simpleTexture;
    const rhythm = planBarRhythm(kit, b, drumSeed, drumSparse, true, drumFillEnabled, requested, {
      drum: directives?.[b]?.drum, nextDrum: directives?.[b+1]?.drum, nextEntry: directives?.[b+1]?.entry,
      energy, sectionEnd: requested === 2, barInSection: b % 8,
    });
    if (rhythm.fill) fillBars.push(b+1);
    return { ...rhythm, entry: directives?.[b]?.entry, energy };
  });
  const resolvedFillKinds = bars.map(b => b.fill);
  const activeProg = drumProgram(kit, popBKitProgram);
  const writeBar = createDrumPerformerV2(kit, contract, bars, drumSeed, tempoBpm, activeProg);
  const hits: DrumScoreHit[] = [];
  for (let b = 0; b < totalBars; ++b) writeBar(b, hits);
  const score = { hits, totalBars, contract, tempoBpm: drumTempo(tempoBpm) };
  return { drums: performDrums(score, warpFn), fillBars, barFillKinds: resolvedFillKinds };
}
