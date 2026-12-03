import {
  ChordEvent,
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
 * Solves raw FluidR3_GM.sf2 "scattered/loose" feel by binding:
 * - CC72 (Release/Gate Time): cuts ringing 600ms drum tails & muddy comping bleed
 * - CC74 (Brightness Cutoff): places drums & piano into a unified frequency pocket
 * - CC91 (Reverb Send): keeps groove drums dry & punchy in the nearfield
 * - CC11 (Expression Sidechain Duck): dips Piano LH Bass on Kick transient impact
 * ============================================================================
 */
export const GM128_GROOVE_CC_PROFILES: Record<GrooveModeId, Gm128CcProfile> = {
  boombap: {
    drumCc7Volume: 112,
    drumCc72Release: 38,     // Ultra-tight MPC 3000 12-bit gate (short punchy kick & dry snare snap)
    drumCc74Brightness: 58,  // Warm SP-1200 / MPC low-pass roll-off (~5.2kHz)
    drumCc91Reverb: 6,       // Bone-dry studio booth drums (<= 8)
    pianoCc7Volume: 100,
    pianoCc72Release: 54,    // Crisp Rhodes EP damper release
    pianoCc73Attack: 52,
    pianoCc74Brightness: 60, // Warm vinyl-sampled EP tone
    pianoCc91Reverb: 18,
    kickDuckCc11Min: 88,     // Strong -3.2dB MPC kick-to-bass pocket ducking
  },
  lofi_halftime: {
    drumCc7Volume: 104,
    drumCc72Release: 36,     // Muted, short damped drum tails
    drumCc74Brightness: 48,  // Dark tape-filtered Lo-Fi drums (~4.2kHz)
    drumCc91Reverb: 8,
    pianoCc7Volume: 98,
    pianoCc72Release: 58,
    pianoCc73Attack: 66,     // Soft felt-hammer / Rhodes attack
    pianoCc74Brightness: 52, // Warm tape-rolled Rhodes EP
    pianoCc91Reverb: 24,
    kickDuckCc11Min: 90,
  },
  jazz: {
    drumCc7Volume: 102,
    drumCc72Release: 56,     // Natural acoustic Ride shimmer + tight 2/4 Pedal Hat chick
    drumCc74Brightness: 76,  // Warm bronze Ride & feathered kick
    drumCc91Reverb: 8,       // Crisp intimate jazz club drums
    pianoCc7Volume: 104,
    pianoCc72Release: 56,    // Crisp Charleston / Bill Evans comping
    pianoCc73Attack: 50,
    pianoCc74Brightness: 78,
    pianoCc91Reverb: 22,
    kickDuckCc11Min: 106,    // Gentle acoustic feather-kick blend
  },
  jazz_bossa: {
    drumCc7Volume: 100,
    drumCc72Release: 46,     // Tight dry Surdo kick & crisp Cross-Stick (MIDI 37)
    drumCc74Brightness: 72,
    drumCc91Reverb: 8,
    pianoCc7Volume: 104,
    pianoCc72Release: 56,    // Tight Bossa Clave comping
    pianoCc73Attack: 52,
    pianoCc74Brightness: 76,
    pianoCc91Reverb: 20,
    kickDuckCc11Min: 98,
  },
  rnb: {
    drumCc7Volume: 110,
    drumCc72Release: 40,     // Tight D'Angelo / Questlove wallet-on-snare deadened decay
    drumCc74Brightness: 64,  // Warm punchy Neo-Soul pocket
    drumCc91Reverb: 6,       // Dead-dry Voodoo studio drum booth
    pianoCc7Volume: 102,
    pianoCc72Release: 56,    // Tight 16th pocket Rhodes comping
    pianoCc73Attack: 56,
    pianoCc74Brightness: 66,
    pianoCc91Reverb: 16,
    kickDuckCc11Min: 86,     // Deep Neo-Soul kick-bass pocket lock
  },
  rnb_halftime: {
    drumCc7Volume: 106,
    drumCc72Release: 46,
    drumCc74Brightness: 62,
    drumCc91Reverb: 8,
    pianoCc7Volume: 102,
    pianoCc72Release: 60,
    pianoCc73Attack: 60,
    pianoCc74Brightness: 64,
    pianoCc91Reverb: 26,
    kickDuckCc11Min: 92,
  },
  pop: {
    drumCc7Volume: 108,
    drumCc72Release: 48,     // Modern tight studio gate
    drumCc74Brightness: 88,  // Crisp modern studio presence
    drumCc91Reverb: 8,
    pianoCc7Volume: 104,
    pianoCc72Release: 58,
    pianoCc73Attack: 48,
    pianoCc74Brightness: 86,
    pianoCc91Reverb: 22,
    kickDuckCc11Min: 94,
  },
  pop_16th_ballad: {
    drumCc7Volume: 108,
    drumCc72Release: 46,     // Crisp ballad studio drums
    drumCc74Brightness: 90,
    drumCc91Reverb: 8,
    pianoCc7Volume: 106,
    pianoCc72Release: 62,
    pianoCc73Attack: 50,
    pianoCc74Brightness: 88,
    pianoCc91Reverb: 26,
    kickDuckCc11Min: 94,
  },
  pianosong: {
    drumCc7Volume: 94,
    drumCc72Release: 54,
    drumCc74Brightness: 70,  // Whisper shaker & soft rim
    drumCc91Reverb: 8,
    pianoCc7Volume: 110,
    pianoCc72Release: 64,    // Lyrical breathing sustain
    pianoCc73Attack: 58,
    pianoCc74Brightness: 80,
    pianoCc91Reverb: 34,
    kickDuckCc11Min: 104,
  },
  pianosong_cinematic: {
    drumCc7Volume: 98,
    drumCc72Release: 58,
    drumCc74Brightness: 74,
    drumCc91Reverb: 8,
    pianoCc7Volume: 110,
    pianoCc72Release: 68,
    pianoCc73Attack: 60,
    pianoCc74Brightness: 82,
    pianoCc91Reverb: 40,
    kickDuckCc11Min: 100,
  },
};

/**
 * ============================================================================
 * MODULE 0: 5 STYLES x 2 GROOVES (10 MASTER GROOVE FORMS) + 3 CORE COMP SLOTS
 * Unified Clock + Master Groove Contract locks micro-timing hierarchy FIRST:
 *   - Lo-Fi / R&B: 16th-note pocket swing (0.55..0.59) + deep Snare (+14..+18 ticks) & EP (+8..+10 ticks) layback
 *   - Jazz Swing: 8th-note triplet swing (0.64) + Ride (-4 ticks) & Bass (-3 ticks) forward push vs Piano (+4) / Snare (+6)
 *   - Jazz Bossa: Straight 16th (0.51) Latin 2-3 Clave SideStick + Surdo Kick
 *   - Pop / Piano Song: Straight (0.50) tight studio punch vs cinematic toms & lyrical humanize
 * ============================================================================
 */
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

export const GROOVE_MODE_META: Record<GrooveModeId, GrooveModeSpec> = {
  boombap: {
    id: 'boombap',
    bankGroove: 'boombap',
    cEnumName: 'GROOVE_FORM_BOOMBAP',
    cIndex: 0,
    title: 'Boom Bap 采样律动',
    compactLabel: 'Boom Bap 采样',
    compactTiming: '59% 16分 · +14t军鼓',
    shortLabel: 'BOOM BAP',
    subtitle: '59% 16分口袋摇摆 · 军鼓滞后+14t · Rhodes 电钢 + 0/7/10 经典底鼓',
    description:
      '90s MPC / J Dilla 16分口袋摇摆（59% 16th Swing，稳住8分反拍、推迟奇数16分）：军鼓滞后 +14 ticks (~21ms @ 84 BPM)、踩镲 +6t、Rhodes 电钢 +8t、Bass +4t，底鼓锚定 0 / 7 / 10（B 组 Dilla 错拍 0 / 3 / 9 / 11），彻底拉出慵懒颗粒口袋。',
    defaultBpm: 84,
    contract: {
      grid: 'sixteenth',
      swingRatio: 0.59,
      backbeatMode: '2_4',
      rhLaybackBeats: 0.0167,             // +8 / 480
      snareBackbeatLaybackBeats: 0.0292,  // +14 / 480 (~21ms @ 84 BPM)
      hatOffsetBeats: 0.0125,             // +6 / 480
      bassPocketOffsetBeats: 0.0083,      // +4 / 480
      humanizeMaxBeats: 0.0146,           // ±7 / 480
      pianoProgram: 4,                    // Rhodes EP
      requiresBrushKitPc40: false,
      hatVelCurve: [64, 48, 38, 46],
      label: '59% 16th Lo-Fi Boom Bap · Snare +14t · Rhodes EP',
      drumPatternName: '90s Boom Bap (Kick 0, 7, 10 | Snare 4, 12 +14t | Ghost 15) / Dilla Syncopation B',
      kickAnchors: [0, 1.75, 2.5],
      snareAnchors: [1, 3],
      bassFeel: 'kick_lock',
      bass_follow_mask: bits(0, 7, 10),
      bass_follow_mask_a: bits(0, 7, 10),
      bass_follow_mask_b: bits(0, 7, 10),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      bassAnchorsA: [0, 1.75, 2.5],
      bassAnchorsB: [0, 1.75, 2.5],
      bassPickupBeat: 3.75,
      bassRegisterMidi: [33, 47],
      compPocketA: [0.5, 1.5, 2.5, 3.5],
      compPocketB: [0.5, 1.5, 2.5, 3.75],
      compAvoidBeats: [1, 3],
      compLhAdapt: 'drop_root_when_bass_on',
      compArticulation: 'rolled_rhodes_chop',
      compRollSpreadBeats: 0.0292,
      pianoFillArchetype: 'PIANO_FILL_LOFI_BELL_4A',
      compMidFillBar2Beat: 3.75,
      compNegativeSpaceBeats: [1.0, 3.0],
      fillArchetype: 'FILL_LOFI_CHOP_2_4',
      fillStartBeat: 2.5,
      compFillAction: 'clear_beat4',
      bassFillAction: 'approach_4a',
      gm128Cc: GM128_GROOVE_CC_PROFILES.boombap,
    },
  },
  lofi_halftime: {
    id: 'lofi_halftime',
    bankGroove: 'boombap',
    cEnumName: 'GROOVE_FORM_LOFI_HALFTIME',
    cIndex: 1,
    title: 'Lo-Fi 极简半速律动',
    compactLabel: 'Lo-Fi 极简半速',
    compactTiming: '57% 16分 · +18t沉降',
    shortLabel: 'LOFI HALFTIME',
    subtitle: '57% 16分慢拍口袋 · 第3拍军鼓深拖+18t · Rhodes 电钢 + 亚低音',
    description:
      '72 BPM 深夜半速 Lo-Fi 口袋：57% 16分摇摆，反拍军鼓仅落第 3 拍并深拖 +18 ticks (~31ms)，踩镲与电钢顺延 +10t，A 组疏朗四分踩镲 + 0/6/11 沉降底鼓，B 组 Shaker 与闭镲交错配幽灵军鼓飘浮。',
    defaultBpm: 72,
    contract: {
      grid: 'sixteenth',
      swingRatio: 0.57,
      backbeatMode: '3_halftime',
      rhLaybackBeats: 0.0208,             // +10 / 480
      snareBackbeatLaybackBeats: 0.0375,  // +18 / 480 (~31ms @ 72 BPM)
      hatOffsetBeats: 0.0208,             // +10 / 480
      bassPocketOffsetBeats: 0.0125,      // +6 / 480
      humanizeMaxBeats: 0.0167,           // ±8 / 480
      pianoProgram: 4,                    // Rhodes EP
      requiresBrushKitPc40: false,
      hatVelCurve: [54, 48, 40, 44],
      label: '57% 16th Lo-Fi Halftime · Snare +18t · Rhodes EP',
      drumPatternName: 'Lo-Fi Halftime (Kick 0, 6, 11 | Snare Beat 3 +18t) / Floating Ghost & Shaker B',
      kickAnchors: [0, 1.5, 2.75],
      snareAnchors: [2],
      bassFeel: 'kick_lock',
      bass_follow_mask: bits(0, 6, 11),
      bass_follow_mask_a: bits(0, 6, 11),
      bass_follow_mask_b: bits(0, 6, 11),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      bassAnchorsA: [0, 2.5],
      bassAnchorsB: [0, 2.5],
      bassPickupBeat: 3.5,
      bassRegisterMidi: [33, 47],
      compPocketA: [0.5, 1.5, 3.5],
      compPocketB: [1.5, 2.5],
      compAvoidBeats: [2],
      compLhAdapt: 'drop_root_when_bass_on',
      compArticulation: 'raindrop_bell_spread',
      compRollSpreadBeats: 0.03,
      pianoFillArchetype: 'PIANO_FILL_LOFI_RAIN_DROP',
      compMidFillBar2Beat: 3.0,
      compNegativeSpaceBeats: [2.0],
      fillArchetype: 'FILL_LOFI_HALFTIME_DROP',
      fillStartBeat: 2.5,
      compFillAction: 'clear_beat4',
      bassFillAction: 'approach_4a',
      gm128Cc: GM128_GROOVE_CC_PROFILES.lofi_halftime,
    },
  },
  jazz: {
    id: 'jazz',
    bankGroove: 'jazz',
    cEnumName: 'GROOVE_FORM_JAZZ',
    cIndex: 2,
    title: 'Jazz 4-Feel 行走摇摆 (Swing Trio)',
    compactLabel: 'Jazz 摇摆三重奏',
    compactTiming: '64% 8分 · Ride-4t抢拍',
    shortLabel: 'JAZZ SWING',
    subtitle: '64% 8分三连音摇摆 · 叮叮镲(-4t)与Walking Bass(-3t)前拉 · 钢琴(+4t)后拽',
    description:
      '112 BPM 经典爵士三重奏推进力架构：64% 8分三连音摇摆，Ride (-4 ticks) 与四分 Walking Bass (-3 ticks) 略微抢在拍前，钢琴 (+4t) 与军鼓 (+6t) 靠后形成「前拉后拽」的真实弹性，A 组 Spang-a-Lang 叮叮、B 组 Ride Bell 互动切分对答。',
    defaultBpm: 112,
    contract: {
      grid: 'eighth',
      swingRatio: 0.64,
      backbeatMode: '2_4_pedal_chick',
      rhLaybackBeats: 0.0083,             // +4 / 480
      snareBackbeatLaybackBeats: 0.0125,  // +6 / 480
      hatOffsetBeats: -0.0083,            // -4 / 480 (forward push!)
      bassPocketOffsetBeats: -0.0063,     // -3 / 480 (walking bass push!)
      humanizeMaxBeats: 0.0125,           // ±6 / 480
      pianoProgram: 0,                    // Acoustic Grand Piano
      requiresBrushKitPc40: false,
      hatVelCurve: [72, 56, 50, 58],
      label: '64% 8th Jazz Trio Swing · Ride -4t · Bass -3t · Piano +4t',
      drumPatternName: 'Jazz Swing Spang-a-Lang (Ride 0,4,6,8,12,14 -4t | PedalHat 4,12) / RideBell Comp B',
      kickAnchors: [0, 2],
      snareAnchors: [1, 3],
      bassFeel: 'walking_4',
      bass_follow_mask: bits(0, 4, 8, 12),
      bass_follow_mask_a: bits(0, 4, 8, 12),
      bass_follow_mask_b: bits(0, 4, 8, 12),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      bassAnchorsA: [0, 1, 2, 3],
      bassAnchorsB: [0, 1, 2, 3],
      bassPickupBeat: 3.5,
      bassRegisterMidi: [33, 47],
      compPocketA: [0.5, 1.5, 3.5],
      compPocketB: [0.5, 2.5],
      compAvoidBeats: [0, 2],
      compLhAdapt: 'shell_3_7_only',
      compArticulation: 'charleston_staccato',
      compRollSpreadBeats: 0.0167,
      pianoFillArchetype: 'PIANO_FILL_JAZZ_RED_GARLAND_PUSH',
      compMidFillBar2Beat: 3.5,
      compNegativeSpaceBeats: [0.0, 2.0],
      fillArchetype: 'FILL_JAZZ_4FEEL_COMP',
      fillStartBeat: 2.5,
      compFillAction: 'clear_beat4',
      bassFillAction: 'walk_through_4',
      gm128Cc: GM128_GROOVE_CC_PROFILES.jazz,
    },
  },
  jazz_bossa: {
    id: 'jazz_bossa',
    bankGroove: 'jazz',
    cEnumName: 'GROOVE_FORM_JAZZ_BOSSA',
    cIndex: 3,
    title: 'Jazz Bossa / Brush 拉丁刷鼓',
    compactLabel: 'Bossa Clave / Brush',
    compactTiming: '51% 直拍 · 0-3-6-10-12',
    shortLabel: 'JAZZ BOSSA',
    subtitle: '51% 轻柔直拍拉丁律动 · 2-3 Clave 边击 (0,3,6,10,12) + 0/6/8/14 Surdo 根五心跳',
    description:
      '98 BPM 地道 Bossa Nova 与爵士刷鼓双形态：A 组采用 0/3/6/10/12 拉丁 SideStick Clave 与 0/6/8/14 Surdo 底鼓（与 Bossa 根五 Bass 完全同频咬合）；B 组切换为轻盈刷鼓三重奏（Shaker + Brush Tap + Pedal Hat）。',
    defaultBpm: 98,
    contract: {
      grid: 'sixteenth',
      swingRatio: 0.51,
      backbeatMode: '2_4_pedal_chick',
      rhLaybackBeats: 0.0063,             // +3 / 480
      snareBackbeatLaybackBeats: 0.0083,  // +4 / 480
      hatOffsetBeats: 0.0042,             // +2 / 480
      bassPocketOffsetBeats: 0.0,
      humanizeMaxBeats: 0.0104,           // ±5 / 480
      pianoProgram: 0,                    // Acoustic Grand Piano
      requiresBrushKitPc40: false,
      hatVelCurve: [48, 38, 36, 38],
      label: '51% Straight Jazz Bossa Clave (0,3,6,10,12) & Brush Trio',
      drumPatternName: 'Bossa Nova 16th Clave (SideStick 0,3,6,10,12 | Kick 0,6,8,14) / Jazz Brush Trio B',
      kickAnchors: [0, 1.5, 2, 3.5],
      snareAnchors: [1, 3],
      bassFeel: 'two_feel',
      bass_follow_mask: bits(0, 6, 8, 14),
      bass_follow_mask_a: bits(0, 6, 8, 14),
      bass_follow_mask_b: bits(0, 6, 8, 14),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      bassAnchorsA: [0, 1.5, 2, 3.5],
      bassAnchorsB: [0, 1.5, 2, 3.5],
      bassPickupBeat: 3.5,
      bassRegisterMidi: [33, 47],
      compPocketA: [0, 0.75, 1.5, 2.5, 3.0],
      compPocketB: [0.5, 1.5, 3.0],
      compAvoidBeats: [1, 3],
      compLhAdapt: 'shell_3_7_only',
      compArticulation: 'rootless_conversational',
      compRollSpreadBeats: 0.0083,
      pianoFillArchetype: 'PIANO_FILL_JAZZ_2FEEL_WHISPER',
      compMidFillBar2Beat: 3.5,
      compNegativeSpaceBeats: [1.0, 2.0, 3.0],
      fillArchetype: 'FILL_JAZZ_2FEEL_BRUSH',
      fillStartBeat: 2.5,
      compFillAction: 'clear_beat4',
      bassFillAction: 'hold_beat3',
      gm128Cc: GM128_GROOVE_CC_PROFILES.jazz_bossa,
    },
  },
  rnb: {
    id: 'rnb',
    bankGroove: 'rnb',
    cEnumName: 'GROOVE_FORM_RNB',
    cIndex: 4,
    title: 'R&B / Neo-Soul 16分口袋',
    compactLabel: 'Neo-Soul 16分',
    compactTiming: '56% 16分 · +15t军鼓',
    shortLabel: 'R&B POCKET',
    subtitle: '56% 16分丝滑口袋 · 军鼓滞后+15t · Rhodes 电钢 + 全16分踩镲/边击Clap',
    description:
      '88 BPM Neo-Soul 16分口袋：56% 16分摇摆，军鼓深拖 +15 ticks (~21ms)、踩镲与 Rhodes 电钢 +8t、Bass +6t；A 组全 16 分律动踩镲 + 0/7/10 底鼓 + 15 幽灵军鼓，B 组边击/幽灵/Snare+Clap 切分对答。',
    defaultBpm: 88,
    contract: {
      grid: 'sixteenth',
      swingRatio: 0.56,
      backbeatMode: '2_4',
      rhLaybackBeats: 0.0167,             // +8 / 480
      snareBackbeatLaybackBeats: 0.0313,  // +15 / 480 (~21.3ms @ 88 BPM)
      hatOffsetBeats: 0.0167,             // +8 / 480
      bassPocketOffsetBeats: 0.0125,      // +6 / 480
      humanizeMaxBeats: 0.0125,           // ±6 / 480
      pianoProgram: 4,                    // Rhodes EP
      requiresBrushKitPc40: false,
      hatVelCurve: [60, 48, 34, 34],
      label: '56% 16th Neo-Soul Pocket · Snare +15t · Rhodes EP',
      drumPatternName: 'Neo-Soul 16th Pocket (Full 16th Hats | Kick 0,7,10 | Snare 4,12 +15t) / SideStick+Clap B',
      kickAnchors: [0, 1.75, 2.5],
      snareAnchors: [1, 3],
      bassFeel: 'kick_lock',
      bass_follow_mask: bits(0, 7, 10),
      bass_follow_mask_a: bits(0, 7, 10),
      bass_follow_mask_b: bits(0, 7, 10),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      bassAnchorsA: [0, 1.75, 2.5],
      bassAnchorsB: [0, 1.75, 2.5],
      bassPickupBeat: 3.5,
      bassRegisterMidi: [33, 47],
      compPocketA: [0.75, 1.5, 2.5, 3.5],
      compPocketB: [0.75, 1.5, 2.75],
      compAvoidBeats: [1, 3],
      compLhAdapt: 'drop_root_when_bass_on',
      compArticulation: 'grace_cluster_pocket',
      compRollSpreadBeats: 0.025,
      pianoFillArchetype: 'PIANO_FILL_NEOSOUL_GRACE_RUN',
      compMidFillBar2Beat: 3.25,
      compNegativeSpaceBeats: [1.0, 3.0],
      fillArchetype: 'FILL_RNB_LINEAR_POCKET',
      fillStartBeat: 2.5,
      compFillAction: 'clear_beat4',
      bassFillAction: 'approach_4a',
      gm128Cc: GM128_GROOVE_CC_PROFILES.rnb,
    },
  },
  rnb_halftime: {
    id: 'rnb_halftime',
    bankGroove: 'rnb',
    cEnumName: 'GROOVE_FORM_RNB_HALFTIME',
    cIndex: 5,
    title: 'R&B Slow-Jam 丝绒慢板',
    compactLabel: 'R&B Slow-Jam',
    compactTiming: '55% 16分 · +16t慢板',
    shortLabel: 'SLOW JAM',
    subtitle: '55% 慢板16分 · DX EP + Fretless Bass · 2拍轻边击/4拍实军鼓 (B组3拍叠Clap)',
    description:
      '66 BPM 丝绒慢板 R&B：55% 16分口袋，军鼓滞后 +16 ticks (~30ms)、DX EP +10t、Fretless Bass +8t；A 组第 2 拍轻边击 + 第 4 拍实军鼓拉出丝滑反拍层次，B 组切换第 3 拍 Halftime Snare+Clap 双叠与 8 分 Shaker。',
    defaultBpm: 66,
    contract: {
      grid: 'sixteenth',
      swingRatio: 0.55,
      backbeatMode: '3_halftime',
      rhLaybackBeats: 0.0208,             // +10 / 480
      snareBackbeatLaybackBeats: 0.0333,  // +16 / 480 (~30.3ms @ 66 BPM)
      hatOffsetBeats: 0.0188,             // +9 / 480
      bassPocketOffsetBeats: 0.0167,      // +8 / 480
      humanizeMaxBeats: 0.0146,           // ±7 / 480
      pianoProgram: 5,                    // DX Electric Piano
      requiresBrushKitPc40: false,
      hatVelCurve: [52, 40, 36, 40],
      label: '55% 16th R&B Slow-Jam · Snare +16t · DX EP + Fretless',
      drumPatternName: 'R&B Slow-Jam (Beat-2 SideStick / Beat-4 Snare +16t) / Halftime Snare+Clap B',
      kickAnchors: [0, 1.5, 2.5],
      snareAnchors: [1, 3],
      bassFeel: 'kick_lock',
      bass_follow_mask: bits(0, 6, 10),
      bass_follow_mask_a: bits(0, 6, 10),
      bass_follow_mask_b: bits(0, 6, 10),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      bassAnchorsA: [0, 1.5, 2.5],
      bassAnchorsB: [0, 1.5, 2.5],
      bassPickupBeat: 3.5,
      bassRegisterMidi: [33, 47],
      compPocketA: [0.75, 1.5, 3.25],
      compPocketB: [1.5, 2.75, 3.5],
      compAvoidBeats: [2],
      compLhAdapt: 'drop_root_when_bass_on',
      compArticulation: 'gospel_dyad_breath',
      compRollSpreadBeats: 0.0333,
      pianoFillArchetype: 'PIANO_FILL_GOSPEL_DYAD_WALK',
      compMidFillBar2Beat: 3.25,
      compNegativeSpaceBeats: [2.0],
      fillArchetype: 'FILL_RNB_HALFTIME_SWELL',
      fillStartBeat: 2.5,
      compFillAction: 'clear_beat4',
      bassFillAction: 'approach_4a',
      gm128Cc: GM128_GROOVE_CC_PROFILES.rnb_halftime,
    },
  },
  pop: {
    id: 'pop',
    bankGroove: 'pop',
    cEnumName: 'GROOVE_FORM_POP',
    cIndex: 6,
    title: 'Pop 现代流行驱动',
    compactLabel: 'Pop 流行直拍',
    compactTiming: '50% 直拍 · 精准瞬态',
    shortLabel: 'POP STRAIGHT',
    subtitle: '50% 精准直拍 · 紧致 8 分驱动 (A) / Four-on-the-Floor 副歌四拍底鼓+Clap+反拍开镲 (B)',
    description:
      '106 BPM 现代录音室流行驱动：50% 绝对平直网格，Hat/Bass/Piano 零偏移、Humanize 压缩到 ±4t，瞬态干脆有力；A 组 0/6/8 紧凑驱动，B 组切换经典 Four-on-the-Floor 每拍底鼓 + Snare/Clap 双叠 + 反拍开镲推力。',
    defaultBpm: 106,
    contract: {
      grid: 'eighth',
      swingRatio: 0.5,
      backbeatMode: '2_4',
      rhLaybackBeats: 0.0,
      snareBackbeatLaybackBeats: 0.0042,  // +2 / 480
      hatOffsetBeats: 0.0,
      bassPocketOffsetBeats: 0.0,
      humanizeMaxBeats: 0.0083,           // ±4 / 480
      pianoProgram: 0,                    // Acoustic Grand Piano
      requiresBrushKitPc40: false,
      hatVelCurve: [70, 54, 48, 54],
      label: '50% Straight Pop Studio Drive · Tight ±4t Transients',
      drumPatternName: 'Pop Straight 8 (Kick 0,6,8 | Snare 4,12) / Four-on-the-Floor + Clap + OpenHat B',
      kickAnchors: [0, 1.5, 2],
      snareAnchors: [1, 3],
      bassFeel: 'root_5_pulse',
      bass_follow_mask: bits(0, 6, 8),
      bass_follow_mask_a: bits(0, 6, 8),
      bass_follow_mask_b: bits(0, 6, 8),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      bassAnchorsA: [0, 1.5, 2],
      bassAnchorsB: [0, 1.5, 2],
      bassPickupBeat: 3.5,
      bassRegisterMidi: [33, 47],
      compPocketA: [0.5, 1.5, 2.5, 3.5],
      compPocketB: [0.5, 1.5, 2.5],
      compAvoidBeats: [3.5],
      compLhAdapt: 'wide_tenth_light_root',
      compArticulation: 'syncopated_studio_push',
      compRollSpreadBeats: 0.0125,
      pianoFillArchetype: 'PIANO_FILL_POP_OCTAVE_PICKUP',
      compMidFillBar2Beat: 3.0,
      compNegativeSpaceBeats: [3.5],
      fillArchetype: 'FILL_POP_8TH_TOM',
      fillStartBeat: 2.5,
      compFillAction: 'clear_beat4',
      bassFillAction: 'approach_4a',
      gm128Cc: GM128_GROOVE_CC_PROFILES.pop,
    },
  },
  pop_16th_ballad: {
    id: 'pop_16th_ballad',
    bankGroove: 'pop',
    cEnumName: 'GROOVE_FORM_POP_16TH_BALLAD',
    cIndex: 7,
    title: 'Pop 抒情大歌律动',
    compactLabel: 'Pop 抒情大歌',
    compactTiming: '50% 直拍 · 边击/Ride',
    shortLabel: 'POP BALLAD',
    subtitle: '50% 抒情大歌网格 · 主歌轻边击递进 (A) / 宽银幕 8 分叮叮镲全鼓 (B)',
    description:
      '74 BPM 抒情流行大歌打法：50% 纯正直拍 + 轻柔微靠后军鼓 (+5t) 与钢琴 (+4t)；A 组 0/10 底鼓配 4/12 SideStick 递进主歌，B 组切换宽广 8 分 Ride 叮叮镲 + 0/7/10 饱满副歌全鼓。',
    defaultBpm: 74,
    contract: {
      grid: 'sixteenth',
      swingRatio: 0.5,
      backbeatMode: '2_4',
      rhLaybackBeats: 0.0083,             // +4 / 480
      snareBackbeatLaybackBeats: 0.0104,  // +5 / 480
      hatOffsetBeats: 0.0042,             // +2 / 480
      bassPocketOffsetBeats: 0.0042,      // +2 / 480
      humanizeMaxBeats: 0.0104,           // ±5 / 480
      pianoProgram: 0,                    // Acoustic Grand Piano
      requiresBrushKitPc40: false,
      hatVelCurve: [54, 40, 38, 42],
      label: '50% Straight Pop Ballad · SideStick Verse / Ride Anthem',
      drumPatternName: 'Pop Ballad (Kick 0,10 | SideStick 4,12) / Widescreen 8th Ride Chorus B',
      kickAnchors: [0, 2.5],
      snareAnchors: [1, 3],
      bassFeel: 'root_5_pulse',
      bass_follow_mask: bits(0, 10),
      bass_follow_mask_a: bits(0, 10),
      bass_follow_mask_b: bits(0, 10),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      bassAnchorsA: [0, 2.5],
      bassAnchorsB: [0, 2.5],
      bassPickupBeat: 3.75,
      bassRegisterMidi: [33, 47],
      compPocketA: [0.75, 1.75, 2.5, 3.5],
      compPocketB: [0.75, 1.75, 2.75],
      compAvoidBeats: [1, 3],
      compLhAdapt: 'wide_tenth_light_root',
      compArticulation: 'broken_ballad_wave',
      compRollSpreadBeats: 0.016,
      pianoFillArchetype: 'PIANO_FILL_POP_16TH_ASCEND',
      compMidFillBar2Beat: 3.25,
      compNegativeSpaceBeats: [1.0, 3.0],
      fillArchetype: 'FILL_POP_16TH_LINEAR',
      fillStartBeat: 2.5,
      compFillAction: 'clear_beat4',
      bassFillAction: 'approach_4a',
      gm128Cc: GM128_GROOVE_CC_PROFILES.pop_16th_ballad,
    },
  },
  pianosong: {
    id: 'pianosong',
    bankGroove: 'pianosong',
    cEnumName: 'GROOVE_FORM_PIANOSONG',
    cIndex: 8,
    title: 'Piano Song 歌唱性独奏',
    compactLabel: 'Piano 歌唱独奏',
    compactTiming: '50% 呼吸 · 轻沙锤留白',
    shortLabel: 'PIANO CANTABILE',
    subtitle: '50% 歌唱性自然呼吸 (±9t) · 极轻沙锤/边击耳语 + 第4小节尾拍留白',
    description:
      '72 BPM 室内乐独奏钢琴呼吸感（±9t 人性化弹性）：自动模式默认关闭 Bass 保持纯粹原声钢琴质感；开鼓时 A 组仅以极轻四分 Shaker + 概率边击托底，B 组加入低音通鼓与柔边击，第 4 小节尾拍留白给钢琴。',
    defaultBpm: 72,
    contract: {
      grid: 'eighth',
      swingRatio: 0.5,
      backbeatMode: '2_4',
      rhLaybackBeats: 0.0125,             // +6 / 480
      snareBackbeatLaybackBeats: 0.0125,  // +6 / 480
      hatOffsetBeats: 0.0083,             // +4 / 480
      bassPocketOffsetBeats: 0.0083,      // +4 / 480
      humanizeMaxBeats: 0.0188,           // ±9 / 480
      pianoProgram: 0,                    // Acoustic Grand Piano
      requiresBrushKitPc40: false,
      hatVelCurve: [40, 34, 32, 34],
      label: '50% Cantabile Piano Song · Whisper Shaker & Breathing ±9t',
      drumPatternName: 'Piano Cantabile (Whisper Shaker + Soft SideStick) / LowTom + Rim B',
      kickAnchors: [0, 2],
      snareAnchors: [1, 3],
      bassFeel: 'pedal_ballad',
      bass_follow_mask: bits(0, 8),
      bass_follow_mask_a: bits(0, 8),
      bass_follow_mask_b: bits(0, 8),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      bassAnchorsA: [0, 2],
      bassAnchorsB: [0, 2],
      bassPickupBeat: null,
      bassRegisterMidi: [33, 47],
      compPocketA: [0.5, 2.0, 2.5, 3.5],
      compPocketB: [0.5, 1.5, 2.5],
      compAvoidBeats: [3.5],
      compLhAdapt: 'wide_tenth_light_root',
      compArticulation: 'cantabile_arpeggio_breath',
      compRollSpreadBeats: 0.0375,
      pianoFillArchetype: 'PIANO_FILL_HISAISHI_CASCADE',
      compMidFillBar2Beat: 3.5,
      compNegativeSpaceBeats: [2.0, 3.0],
      fillArchetype: 'FILL_PIANO_NEGATIVE_SPACE',
      fillStartBeat: 3.0,
      compFillAction: 'solo_piano_turnaround',
      bassFillAction: 'hold_beat3',
      gm128Cc: GM128_GROOVE_CC_PROFILES.pianosong,
    },
  },
  pianosong_cinematic: {
    id: 'pianosong_cinematic',
    bankGroove: 'pianosong',
    cEnumName: 'GROOVE_FORM_PIANOSONG_CINEMATIC',
    cIndex: 9,
    title: 'Piano Song 电影史诗通鼓',
    compactLabel: '电影通鼓脉冲',
    compactTiming: '50% 剧场 · 低通鼓脉冲',
    shortLabel: 'CINEMATIC',
    subtitle: '50% 影视剧场通鼓脉冲 · A组低中通鼓+沙锤 / B组史诗大鼓+通鼓涌动',
    description:
      '80 BPM 电影配乐钢琴与剧场打击乐：A 组用 LowTom (0, 6, 12) + MidTom (8) + 四分 Shaker 铺出宽银幕脉冲，B 组叠加大鼓 Kick + 通鼓群涌动推进高潮；第 4 小节第 4 拍保留呼吸感剧场过渡。',
    defaultBpm: 80,
    contract: {
      grid: 'sixteenth',
      swingRatio: 0.5,
      backbeatMode: '3_halftime',
      rhLaybackBeats: 0.0083,             // +4 / 480
      snareBackbeatLaybackBeats: 0.0083,  // +4 / 480
      hatOffsetBeats: 0.0042,             // +2 / 480
      bassPocketOffsetBeats: 0.0042,      // +2 / 480
      humanizeMaxBeats: 0.0125,           // ±6 / 480
      pianoProgram: 0,                    // Acoustic Grand Piano
      requiresBrushKitPc40: false,
      hatVelCurve: [46, 38, 36, 38],
      label: '50% Straight Cinematic Toms & Contrabass Arc',
      drumPatternName: 'Cinematic Tom Pulse (LowTom 0,6,12 | MidTom 8 | Shaker) / Epic Kick+Toms B',
      kickAnchors: [0, 1.5],
      snareAnchors: [2],
      bassFeel: 'pedal_ballad',
      bass_follow_mask: bits(0, 6),
      bass_follow_mask_a: bits(0, 6),
      bass_follow_mask_b: bits(0, 6),
      drum_only_kick_mask: bits(12),
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: bits(12),
      bassAnchorsA: [0, 1.5],
      bassAnchorsB: [0, 1.5],
      bassPickupBeat: null,
      bassRegisterMidi: [33, 47],
      compPocketA: [0.75, 1.5, 2.75, 3.5],
      compPocketB: [1.5, 2.75],
      compAvoidBeats: [2],
      compLhAdapt: 'wide_tenth_light_root',
      compArticulation: 'minimalist_ostinato',
      compRollSpreadBeats: 0.0208,
      pianoFillArchetype: 'PIANO_FILL_SHINKAI_SPARKLE',
      compMidFillBar2Beat: 3.25,
      compNegativeSpaceBeats: [2.0],
      fillArchetype: 'FILL_POP_8TH_TOM',
      fillStartBeat: 3.0,
      compFillAction: 'clear_beat4',
      bassFillAction: 'rest_beat4',
      gm128Cc: GM128_GROOVE_CC_PROFILES.pianosong_cinematic,
    },
  },
};

/**
 * ============================================================================
 * MODULE 1: UNIFIED MASTER CLOCK BUS (96 PPQN / 384 Ticks per 4/4 Bar)
 * ============================================================================
 */
export const ESP32_CLOCK_PPQN = 96;
export const ESP32_TICKS_PER_BAR = ESP32_CLOCK_PPQN * 4; // 384 ticks per 4/4 bar

export interface MasterClockSpec {
  ppqn: number;
  ticksPerBar: number;
  tempoBpm: number;
  usPerTick: number;
  groove: GrooveModeId;
  contract: GrooveContract;
}

export function createMasterClockSpec(
  tempoBpm: number,
  contract: GrooveContract,
  groove: GrooveModeId = 'boombap'
): MasterClockSpec {
  const safeBpm = Math.max(40, Math.min(200, tempoBpm));
  const usPerBeat = 60_000_000 / safeBpm;
  return {
    ppqn: ESP32_CLOCK_PPQN,
    ticksPerBar: ESP32_TICKS_PER_BAR,
    tempoBpm: safeBpm,
    usPerTick: Math.round(usPerBeat / ESP32_CLOCK_PPQN),
    groove,
    contract,
  };
}

export function beatToMasterTick(beat: number): number {
  return Math.round(beat * ESP32_CLOCK_PPQN);
}

/**
 * ============================================================================
 * MODULE 2: INDEPENDENT HARMONY PROGRESSION READ INTERFACE (HarmonyContextFrame)
 * ============================================================================
 */
export type HarmonySlotId =
  | 'LH_BASS'
  | 'LH_SHELL'
  | 'LH_APPROACH'
  | 'LH_ALT_FIFTH'
  | 'RH_GUIDE_1'
  | 'RH_GUIDE_2'
  | 'RH_WIDE_10TH'
  | 'RH_INNER_GUIDE'
  | 'RH_PASSING';

export interface HarmonyContextFrame {
  chordId: string;
  bar: number;
  beatStart: number;
  durationBeats: number;
  rootPc: number;
  bassPc: number;
  chordTonePcs: number[];
  rhContractMidis: number[];
  bassMidi: number;
  fifthMidi: number;
  upper1Midi: number;
  upper2Midi: number;
  wideTenthMidi: number;
  innerGuideMidi: number;
  approachBassMidi: number;
  diatonicApproachBassMidi: number;
  passingUpperMidi: number;
  deltaBassSemitones: number;
  prevChordTonePcs: number[];
  prevBassPc: number;
  nextChordTonePcs: number[];
  nextRootPc: number;
  nextBassPc: number;
  nextBassMidi: number;
  nextRhContractMidis: number[];
  keyRootPc: number;
  keyScalePcs: number[];
  isTurnaround: boolean;
  isCadenceToTonic: boolean;
  isSecondaryDominant: boolean;
  isModalInterchange: boolean;
  isFinalChord: boolean;
  endsOnDrumFillBar: boolean;
  tensionBoost: number;
  phraseBoost: number;
}

function clampPlayableMidiRange(midi: number, min = 36, max = 68): number {
  let m = midi;
  while (m < min) m += 12;
  while (m > max) m -= 12;
  return m;
}

export function getChordContractPitchClasses(
  rootPc: number,
  bassPc: number,
  intervals: number[]
): number[] {
  const set = new Set<number>();
  for (const iv of intervals) {
    set.add(((rootPc + iv) % 12 + 12) % 12);
  }
  set.add(((bassPc % 12) + 12) % 12);
  return Array.from(set);
}

export function findChordContractNeighborMidi(
  targetMidi: number,
  chordTonePcs: number[],
  direction: -1 | 1 = -1,
  min = 50,
  max = 68
): number {
  for (let step = 1; step <= 7; step++) {
    const cand = targetMidi + direction * step;
    if (cand >= min && cand <= max) {
      const pc = ((cand % 12) + 12) % 12;
      if (chordTonePcs.includes(pc)) return cand;
    }
  }
  for (let step = 1; step <= 7; step++) {
    const cand = targetMidi - direction * step;
    if (cand >= min && cand <= max) {
      const pc = ((cand % 12) + 12) % 12;
      if (chordTonePcs.includes(pc)) return cand;
    }
  }
  return clampPlayableMidiRange(targetMidi, min, max);
}

export function solveChordContractWideTenthMidi(
  bassMidi: number,
  intervals: number[],
  chordTonePcs: number[],
  fallbackMidi: number
): number {
  const candidateSpans = intervals.includes(3)
    ? [15, 16, 14, 17, 19, 12]
    : [16, 15, 17, 14, 19, 12];
  for (const span of candidateSpans) {
    const raw = bassMidi + span;
    const pc = ((raw % 12) + 12) % 12;
    if (chordTonePcs.includes(pc)) {
      return clampPlayableMidiRange(raw, 55, 68);
    }
  }
  return clampPlayableMidiRange(fallbackMidi, 55, 68);
}

export function solveChordContractInnerGuideMidi(
  upper1Midi: number,
  upper2Midi: number,
  wideTenthMidi: number,
  chordTonePcs: number[]
): number {
  if (Math.abs(upper1Midi - wideTenthMidi) >= 2) {
    return upper1Midi;
  }
  const lowerNeighbor = findChordContractNeighborMidi(
    wideTenthMidi,
    chordTonePcs,
    -1,
    53,
    66
  );
  if (Math.abs(lowerNeighbor - wideTenthMidi) >= 2) {
    return lowerNeighbor;
  }
  if (Math.abs(upper2Midi - wideTenthMidi) >= 2) {
    return upper2Midi;
  }
  return upper1Midi;
}

export function solveChordContractPassingUpperMidi(
  upper1Midi: number,
  upper2Midi: number,
  nextUpper1Midi: number,
  chordTonePcs: number[]
): number {
  let bestMidi = upper1Midi;
  let bestDist = 999;
  for (let m = 53; m <= 68; m++) {
    const pc = ((m % 12) + 12) % 12;
    if (!chordTonePcs.includes(pc)) continue;
    if (m === upper2Midi) continue;
    const dist = Math.abs(m - nextUpper1Midi);
    if (dist < bestDist) {
      bestDist = dist;
      bestMidi = m;
    }
  }
  return bestMidi;
}

export function buildHarmonyContextFrame(
  chord: ChordEvent,
  nextChord: ChordEvent,
  chordIndex: number,
  totalChords: number,
  fillBarsSet: Set<number>,
  drumsEnabled: boolean,
  prevChord?: ChordEvent,
  keyRootPc = 0
): HarmonyContextFrame {
  const normKeyRoot = ((keyRootPc % 12) + 12) % 12;
  const keyScalePcs = [0, 2, 4, 5, 7, 9, 11].map((iv) => (normKeyRoot + iv) % 12);
  const chordTonePcs = getChordContractPitchClasses(
    chord.rootPc,
    chord.bassPc,
    chord.intervals
  );
  const nextChordTonePcs = getChordContractPitchClasses(
    nextChord.rootPc,
    nextChord.bassPc,
    nextChord.intervals
  );
  const prevChordTonePcs = prevChord
    ? getChordContractPitchClasses(prevChord.rootPc, prevChord.bassPc, prevChord.intervals)
    : chordTonePcs;
  const prevBassPc = prevChord ? ((prevChord.bassPc % 12) + 12) % 12 : ((chord.bassPc % 12) + 12) % 12;

  const bassMidi = chord.lhNotes[0] ?? 48;
  const fifthMidi = chord.lhNotes[1] ?? bassMidi + 7;
  const upper1Midi =
    chord.rhNotes[0] ??
    findChordContractNeighborMidi(fifthMidi + 4, chordTonePcs, 1, 53, 68);
  const upper2Midi =
    chord.rhNotes[1] ??
    findChordContractNeighborMidi(upper1Midi, chordTonePcs, 1, 55, 68);

  const nextBass = nextChord.lhNotes[0] ?? bassMidi;
  const nextUpper1 = nextChord.rhNotes[0] ?? upper1Midi;

  const wideTenthMidi = solveChordContractWideTenthMidi(
    bassMidi,
    chord.intervals,
    chordTonePcs,
    chord.rhNotes[chord.rhNotes.length - 1] ?? upper2Midi
  );
  const innerGuideMidi =
    chord.rhNotes[2] ??
    solveChordContractInnerGuideMidi(
      upper1Midi,
      upper2Midi,
      wideTenthMidi,
      chordTonePcs
    );

  const dir = nextBass >= bassMidi ? -1 : 1;
  const cand = clampPlayableMidiRange(nextBass + dir, 40, 56);
  const approachBassMidi =
    cand === nextBass ? clampPlayableMidiRange(nextBass + 7, 40, 56) : cand;

  // Context-aware diatonic/in-chord bass approach (ZERO out-of-key black keys like C#3/F#2 in C major!)
  const safeBassPcSet = new Set<number>([...keyScalePcs, ...chordTonePcs]);
  const bridgeOffsets =
    nextBass >= bassMidi ? [-2, -1, 2, 1, 7, -5] : [2, 1, -2, -1, 7, -5];
  let diatonicApproachBassMidi = bassMidi;
  let bestApproachScore = -1e9;
  for (const off of bridgeOffsets) {
    const m = clampPlayableMidiRange(nextBass + off, 38, 54);
    if (m === nextBass) continue;
    const pc = ((m % 12) + 12) % 12;
    if (!safeBassPcSet.has(pc)) continue;
    let sc = 0;
    const distToNext = Math.abs(nextBass - m);
    if (distToNext === 2) sc += 45; // Warm diatonic whole-step approach (e.g. C3 -> D3 on Am9->Dm9)
    else if (distToNext === 1) sc += 38; // Diatonic half-step leading tone (e.g. E2 -> F2 on Em7/G->Fmaj9)
    else if (distToNext === 7 || distToNext === 5) sc += 24; // Dominant 5th approach
    if (chordTonePcs.includes(pc)) sc += 30; // Also belongs to current chord -> zero harmonic clash!
    if (keyScalePcs.includes(pc)) sc += 20;
    if (m !== bassMidi) sc += 12; // Creates gentle bass motion
    const inBetween =
      (nextBass > bassMidi && m > bassMidi && m < nextBass) ||
      (nextBass < bassMidi && m < bassMidi && m > nextBass);
    if (inBetween) sc += 18;
    if (sc > bestApproachScore) {
      bestApproachScore = sc;
      diatonicApproachBassMidi = m;
    }
  }

  const passingUpperMidi =
    chord.rhNotes[3] ??
    solveChordContractPassingUpperMidi(
      upper1Midi,
      upper2Midi,
      nextUpper1,
      chordTonePcs
    );

  const phase = (chordIndex % 8) / 8;
  const isSecondaryDominant = chord.category === 'secondary_dominant';
  const isModalInterchange = chord.category === 'modal_interchange';
  const tensionBoost = isSecondaryDominant || isModalInterchange ? 4 : 0;
  const phraseBoost = Math.round(Math.sin(phase * Math.PI) * 6) + tensionBoost;

  const endBar = Math.floor((chord.beatStart + chord.durationBeats - 0.01) / 4) + 1;
  const endsOnDrumFillBar = drumsEnabled && fillBarsSet.has(endBar);

  return {
    chordId: chord.id,
    bar: chord.bar,
    beatStart: chord.beatStart,
    durationBeats: chord.durationBeats,
    rootPc: chord.rootPc,
    bassPc: chord.bassPc,
    chordTonePcs,
    rhContractMidis:
      chord.rhNotes.length > 0 ? [...chord.rhNotes] : [upper1Midi, upper2Midi],
    bassMidi,
    fifthMidi,
    upper1Midi,
    upper2Midi,
    wideTenthMidi,
    innerGuideMidi,
    approachBassMidi,
    diatonicApproachBassMidi,
    passingUpperMidi,
    deltaBassSemitones: nextBass - bassMidi,
    prevChordTonePcs,
    prevBassPc,
    nextChordTonePcs,
    nextRootPc: ((nextChord.rootPc % 12) + 12) % 12,
    nextBassPc: ((nextChord.bassPc % 12) + 12) % 12,
    nextBassMidi: nextBass,
    nextRhContractMidis:
      nextChord.rhNotes.length > 0 ? [...nextChord.rhNotes] : [nextUpper1],
    keyRootPc: normKeyRoot,
    keyScalePcs,
    isTurnaround: chordIndex % 2 === 1,
    isCadenceToTonic: nextChord.roman.startsWith('I') && !nextChord.roman.startsWith('IV'),
    isSecondaryDominant,
    isModalInterchange,
    isFinalChord: chordIndex === totalChords - 1,
    endsOnDrumFillBar,
    tensionBoost,
    phraseBoost,
  };
}

export function resolveHarmonySlotMidi(
  frame: HarmonyContextFrame,
  slot: HarmonySlotId
): number {
  switch (slot) {
    case 'LH_BASS':
      return frame.bassMidi;
    case 'LH_SHELL':
      return frame.fifthMidi;
    case 'LH_APPROACH':
      return frame.approachBassMidi;
    case 'LH_ALT_FIFTH':
      return clampPlayableMidiRange(frame.bassMidi + 9, 45, 58);
    case 'RH_GUIDE_1':
      return frame.upper1Midi;
    case 'RH_GUIDE_2':
      return frame.upper2Midi;
    case 'RH_WIDE_10TH':
      return frame.wideTenthMidi;
    case 'RH_INNER_GUIDE':
      return frame.innerGuideMidi;
    case 'RH_PASSING':
      return frame.passingUpperMidi;
  }
}

/**
 * ============================================================================
 * MODULE 3A: 20 AUTHENTIC DRUMMER KITS (10 Grooves x 2 Contrasting Drummer Archetypes)
 * Each Master Groove exposes 2 drastically different, historically authentic
 * real-drummer approaches (Variant A = Primary Pocket, Variant B = Contrasting Drummer Technique):
 *   - Different top-cymbal hands (8th Hats vs 16th Purdie Shuffle vs Quarter Ride Bell vs Upbeat Offbeat Hats)
 *   - Different main snare articulations (Full Snare 38 vs Side-Stick 37 vs Brush Swirl 40)
 *   - Different foot ostinatos (Beat 2/4 Pedal Chick 44, Baiao Tumbao, Linear 32nd/16th Pocket)
 * ============================================================================
 */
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
  drummerReference: string; // Real drummer / classic recording technique explanation
  requiresBrushKitPc40: boolean; // True -> switch Ch10 to GM Brush Kit (PC 40) on DREAM SAM5504
  topPiece: 'closed_hat' | 'ride' | 'brush_swirl' | 'shaker'; // Primary timekeeper piece
  openTopPiece: 'open_hat' | 'ride' | 'brush_swirl' | 'ride_bell';
  snarePiece: 'snare' | 'ghost_snare' | 'brush_tap' | 'brush_swirl';
  ghostPiece: 'ghost_snare' | 'brush_tap' | 'brush_swirl';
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
  pedalHatMask: number; // Explicit Left-Foot Hi-Hat Chick (GM 44) steps
  stepHits: DrumStepHit[]; // Exact Reference MD multi-piece step table (supports clap, shaker, toms, ride_bell, probs)
  fillArchetype: FillArchetypeId;
  fillPreset: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8; // C17 enum index matching FillArchetypeId
}

const QUARTER_PULSE = bits(0, 4, 8, 12);
const EIGHTH_HATS = bits(0, 2, 4, 6, 8, 10, 12, 14);
const SIXTEENTH_HATS = bits(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15);
const JAZZ_SPANG_A_LANG_RIDE = bits(0, 4, 6, 8, 12, 14);
const PEDAL_CHICK_2_AND_4 = bits(4, 12);

function eighthHits(piece: DrumPiece, strongVel: number, weakVel: number, omitStep14 = false): DrumStepHit[] {
  const out: DrumStepHit[] = [];
  for (let s = 0; s < 16; s += 2) {
    if (omitStep14 && s === 14) continue;
    out.push({
      step: s,
      piece,
      velocity: s % 4 === 0 ? strongVel : weakVel,
      durBeats: piece === 'ride' ? 0.28 : 0.16,
    });
  }
  return out;
}

export const GROOVE_DRUM_KIT_BANK: Record<
  GrooveModeId,
  [GrooveDrumKitSpec, GrooveDrumKitSpec]
> = {
  // ==========================================================================
  // 1. LO-FI / BOOM BAP — boombap (GK-00A 90s Classic vs GK-00B Dilla Syncopation)
  // ==========================================================================
  boombap: [
    {
      id: 0,
      groove: 'boombap',
      variant: 0,
      code: 'GK-00A',
      name: '90s 经典颗粒感 Boom Bap (Kick 0/7/10 + 15 Ghost)',
      drummerReference:
        '90s 经典 Boom Bap 16分口袋（59% 摇摆 + 军鼓 +14t）：Kick 0(96), 7(72@0.75), 10(90)，Snare 4(84), 12(88) + 15 Ghost(36@0.55)，8分闭镲 + 14 概率开镲。',
      requiresBrushKitPc40: false,
      topPiece: 'closed_hat',
      openTopPiece: 'open_hat',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 7, 10),
      kickMaskB: bits(0, 7, 10),
      bass_follow_mask: bits(0, 7, 10),
      bass_follow_mask_a: bits(0, 7, 10),
      bass_follow_mask_b: bits(0, 7, 10),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(4, 12),
      ghostMask: bits(15),
      hatMask: bits(0, 2, 4, 6, 8, 10, 12),
      openHatMask: bits(14),
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 96, durBeats: 0.36 },
        { step: 7, piece: 'kick', velocity: 72, prob: 0.75, durBeats: 0.3 },
        { step: 10, piece: 'kick', velocity: 90, durBeats: 0.34 },
        { step: 4, piece: 'snare', velocity: 84, durBeats: 0.3 },
        { step: 12, piece: 'snare', velocity: 88, durBeats: 0.3 },
        { step: 15, piece: 'ghost_snare', velocity: 36, prob: 0.55, durBeats: 0.14 },
        { step: 0, piece: 'closed_hat', velocity: 64, durBeats: 0.16 },
        { step: 2, piece: 'closed_hat', velocity: 48, durBeats: 0.16 },
        { step: 4, piece: 'closed_hat', velocity: 60, durBeats: 0.16 },
        { step: 6, piece: 'closed_hat', velocity: 46, durBeats: 0.16 },
        { step: 8, piece: 'closed_hat', velocity: 62, durBeats: 0.16 },
        { step: 10, piece: 'closed_hat', velocity: 48, durBeats: 0.16 },
        { step: 12, piece: 'closed_hat', velocity: 60, durBeats: 0.16 },
        { step: 14, piece: 'open_hat', velocity: 52, prob: 0.45, durBeats: 0.34 },
      ],
      fillArchetype: 'FILL_LOFI_CHOP_2_4',
      fillPreset: 0,
    },
    {
      id: 1,
      groove: 'boombap',
      variant: 1,
      code: 'GK-00B',
      name: 'J Dilla 错拍切分 (Kick 0/3/9/11 + 14 SideStick)',
      drummerReference:
        'J Dilla 招牌错拍切分：Kick 0(95), 3(76, 第1拍第4个16分抢拍!), 9(86), 11(68@0.70)，Snare 4/12 + 14 SideStick(44@0.60)，踩镲穿插 5(38@0.70) 与 6 OpenHat(48@0.50)。',
      requiresBrushKitPc40: false,
      topPiece: 'closed_hat',
      openTopPiece: 'open_hat',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 3, 9),
      kickMaskB: bits(0, 3, 9, 11),
      bass_follow_mask: bits(0, 3, 9),
      bass_follow_mask_a: bits(0, 3, 9),
      bass_follow_mask_b: bits(0, 3, 9),
      drum_only_kick_mask: bits(11),
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: bits(11),
      snareMask: bits(4, 12),
      ghostMask: bits(14),
      hatMask: bits(0, 2, 5, 8, 10, 12, 14),
      openHatMask: bits(6),
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 95, durBeats: 0.36 },
        { step: 3, piece: 'kick', velocity: 76, durBeats: 0.28 },
        { step: 9, piece: 'kick', velocity: 86, durBeats: 0.32 },
        { step: 11, piece: 'kick', velocity: 68, prob: 0.7, durBeats: 0.28 },
        { step: 4, piece: 'snare', velocity: 84, durBeats: 0.3 },
        { step: 12, piece: 'snare', velocity: 88, durBeats: 0.3 },
        { step: 14, piece: 'ghost_snare', velocity: 44, prob: 0.6, durBeats: 0.16 },
        { step: 0, piece: 'closed_hat', velocity: 58, durBeats: 0.16 },
        { step: 2, piece: 'closed_hat', velocity: 42, durBeats: 0.16 },
        { step: 5, piece: 'closed_hat', velocity: 38, prob: 0.7, durBeats: 0.14 },
        { step: 6, piece: 'open_hat', velocity: 48, prob: 0.5, durBeats: 0.32 },
        { step: 8, piece: 'closed_hat', velocity: 60, durBeats: 0.16 },
        { step: 10, piece: 'closed_hat', velocity: 45, durBeats: 0.16 },
        { step: 12, piece: 'closed_hat', velocity: 58, durBeats: 0.16 },
        { step: 14, piece: 'closed_hat', velocity: 44, durBeats: 0.16 },
      ],
      fillArchetype: 'FILL_LOFI_CHOP_2_4',
      fillPreset: 0,
    },
  ],

  // ==========================================================================
  // 2. LO-FI HALFTIME — lofi_halftime (GK-01A Beat-3 Drop vs GK-01B Floating Ghost+Shaker)
  // ==========================================================================
  lofi_halftime: [
    {
      id: 2,
      groove: 'lofi_halftime',
      variant: 0,
      code: 'GK-01A',
      name: '第3拍沉降慢拍 (Halftime Beat-3 Snare +18t)',
      drummerReference:
        '72 BPM Lo-Fi 半速沉降：Kick 0(94), 6(74@0.70), 11(78@0.65)，军鼓仅落第 3 拍 8(84) 且深拖 +18t，疏朗四分踩镲 + 14 概率开镲拉宽呼吸空间。',
      requiresBrushKitPc40: false,
      topPiece: 'closed_hat',
      openTopPiece: 'open_hat',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 6, 11),
      kickMaskB: bits(0, 6, 11),
      bass_follow_mask: bits(0, 6, 11),
      bass_follow_mask_a: bits(0, 6, 11),
      bass_follow_mask_b: bits(0, 6, 11),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(8),
      ghostMask: 0,
      hatMask: QUARTER_PULSE,
      openHatMask: bits(14),
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 94, durBeats: 0.4 },
        { step: 6, piece: 'kick', velocity: 74, prob: 0.7, durBeats: 0.34 },
        { step: 11, piece: 'kick', velocity: 78, prob: 0.65, durBeats: 0.32 },
        { step: 8, piece: 'snare', velocity: 84, durBeats: 0.34 },
        { step: 0, piece: 'closed_hat', velocity: 54, durBeats: 0.16 },
        { step: 4, piece: 'closed_hat', velocity: 48, durBeats: 0.16 },
        { step: 8, piece: 'closed_hat', velocity: 56, durBeats: 0.16 },
        { step: 12, piece: 'closed_hat', velocity: 48, durBeats: 0.16 },
        { step: 14, piece: 'open_hat', velocity: 44, prob: 0.5, durBeats: 0.36 },
      ],
      fillArchetype: 'FILL_LOFI_HALFTIME_DROP',
      fillPreset: 1,
    },
    {
      id: 3,
      groove: 'lofi_halftime',
      variant: 1,
      code: 'GK-01B',
      name: '幽灵军鼓飘浮 + 沙锤踩镲交错 (Floating Shaker)',
      drummerReference:
        '雨夜漂浮半速：Kick 0(92), 10(82)，第 3 拍改温润 SideStick(78) 配 5/14 幽灵军鼓，正拍 0/4/8/12 Shaker 与反拍 2/6/10/14 ClosedHat 丝滑交错。',
      requiresBrushKitPc40: false,
      topPiece: 'shaker',
      openTopPiece: 'open_hat',
      snarePiece: 'ghost_snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 10),
      kickMaskB: bits(0, 10),
      bass_follow_mask: bits(0, 10),
      bass_follow_mask_a: bits(0, 10),
      bass_follow_mask_b: bits(0, 10),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(8),
      ghostMask: bits(5, 14),
      hatMask: bits(2, 6, 10, 14),
      openHatMask: 0,
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 92, durBeats: 0.4 },
        { step: 10, piece: 'kick', velocity: 82, durBeats: 0.36 },
        { step: 5, piece: 'ghost_snare', velocity: 34, durBeats: 0.14 },
        { step: 8, piece: 'ghost_snare', velocity: 78, durBeats: 0.28 },
        { step: 14, piece: 'ghost_snare', velocity: 36, prob: 0.7, durBeats: 0.14 },
        { step: 0, piece: 'shaker', velocity: 46, durBeats: 0.18 },
        { step: 4, piece: 'shaker', velocity: 44, durBeats: 0.18 },
        { step: 8, piece: 'shaker', velocity: 48, durBeats: 0.18 },
        { step: 12, piece: 'shaker', velocity: 44, durBeats: 0.18 },
        { step: 2, piece: 'closed_hat', velocity: 40, durBeats: 0.16 },
        { step: 6, piece: 'closed_hat', velocity: 42, durBeats: 0.16 },
        { step: 10, piece: 'closed_hat', velocity: 40, durBeats: 0.16 },
        { step: 14, piece: 'closed_hat', velocity: 44, durBeats: 0.16 },
      ],
      fillArchetype: 'FILL_LOFI_HALFTIME_DROP',
      fillPreset: 1,
    },
  ],

  // ==========================================================================
  // 3. JAZZ SWING — jazz (GK-02A Spang-a-Lang vs GK-02B Interactive RideBell Comp)
  // ==========================================================================
  jazz: [
    {
      id: 4,
      groove: 'jazz',
      variant: 0,
      code: 'GK-02A',
      name: 'Spang-a-lang 经典叮叮摇摆 (Ride -4t Push)',
      drummerReference:
        '112 BPM 经典 Spang-a-lang 64% 8分三连音摇摆：Ride 0,4,6,8,12,14 (-4t 微抢拍拉出推进力)，2/4 拍脚踩 PedalHat(56/58)，轻羽底鼓 0(44)/8(40@0.65) + 10 概率军鼓应答。',
      requiresBrushKitPc40: false,
      topPiece: 'ride',
      openTopPiece: 'ride',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 8),
      kickMaskB: bits(0, 8),
      bass_follow_mask: QUARTER_PULSE,
      bass_follow_mask_a: QUARTER_PULSE,
      bass_follow_mask_b: QUARTER_PULSE,
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(10),
      ghostMask: 0,
      hatMask: JAZZ_SPANG_A_LANG_RIDE,
      openHatMask: 0,
      pedalHatMask: PEDAL_CHICK_2_AND_4,
      stepHits: [
        { step: 0, piece: 'ride', velocity: 72, durBeats: 0.28 },
        { step: 4, piece: 'ride', velocity: 68, durBeats: 0.24 },
        { step: 6, piece: 'ride', velocity: 56, durBeats: 0.2 },
        { step: 8, piece: 'ride', velocity: 74, durBeats: 0.28 },
        { step: 12, piece: 'ride', velocity: 68, durBeats: 0.24 },
        { step: 14, piece: 'ride', velocity: 58, durBeats: 0.2 },
        { step: 4, piece: 'pedal_hat', velocity: 56, durBeats: 0.14 },
        { step: 12, piece: 'pedal_hat', velocity: 58, durBeats: 0.14 },
        { step: 0, piece: 'kick', velocity: 44, durBeats: 0.3 },
        { step: 8, piece: 'kick', velocity: 40, prob: 0.65, durBeats: 0.28 },
        { step: 10, piece: 'snare', velocity: 42, prob: 0.4, durBeats: 0.2 },
      ],
      fillArchetype: 'FILL_JAZZ_4FEEL_COMP',
      fillPreset: 2,
    },
    {
      id: 5,
      groove: 'jazz',
      variant: 1,
      code: 'GK-02B',
      name: 'Ride Bell 互动切分对答 (Interactive Comping)',
      drummerReference:
        '互动切分爵士三重奏：第 2 拍切入清亮 RideBell(68) + 2 步轻跳点，2/4 踏镲加紧(60/62)，底鼓 0/10 与军鼓 6/14 形成弹性切分对答。',
      requiresBrushKitPc40: false,
      topPiece: 'ride',
      openTopPiece: 'ride_bell',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 10),
      kickMaskB: bits(0, 10),
      bass_follow_mask: QUARTER_PULSE,
      bass_follow_mask_a: QUARTER_PULSE,
      bass_follow_mask_b: QUARTER_PULSE,
      drum_only_kick_mask: bits(10),
      drum_only_kick_mask_a: bits(10),
      drum_only_kick_mask_b: bits(10),
      snareMask: bits(6, 14),
      ghostMask: 0,
      hatMask: bits(0, 2, 6, 8, 12, 14),
      openHatMask: bits(4),
      pedalHatMask: PEDAL_CHICK_2_AND_4,
      stepHits: [
        { step: 0, piece: 'ride', velocity: 74, durBeats: 0.28 },
        { step: 2, piece: 'ride', velocity: 50, prob: 0.55, durBeats: 0.2 },
        { step: 4, piece: 'ride_bell', velocity: 68, durBeats: 0.26 },
        { step: 6, piece: 'ride', velocity: 56, durBeats: 0.2 },
        { step: 8, piece: 'ride', velocity: 74, durBeats: 0.28 },
        { step: 12, piece: 'ride', velocity: 70, durBeats: 0.24 },
        { step: 14, piece: 'ride', velocity: 58, durBeats: 0.2 },
        { step: 4, piece: 'pedal_hat', velocity: 60, durBeats: 0.14 },
        { step: 12, piece: 'pedal_hat', velocity: 62, durBeats: 0.14 },
        { step: 0, piece: 'kick', velocity: 54, durBeats: 0.3 },
        { step: 6, piece: 'snare', velocity: 52, prob: 0.7, durBeats: 0.22 },
        { step: 10, piece: 'kick', velocity: 58, prob: 0.65, durBeats: 0.28 },
        { step: 14, piece: 'snare', velocity: 54, prob: 0.6, durBeats: 0.22 },
      ],
      fillArchetype: 'FILL_JAZZ_4FEEL_COMP',
      fillPreset: 2,
    },
  ],

  // ==========================================================================
  // 4. JAZZ BOSSA / BRUSH — jazz_bossa (GK-03A Bossa 16th Clave vs GK-03B Brush Trio)
  // ==========================================================================
  jazz_bossa: [
    {
      id: 6,
      groove: 'jazz_bossa',
      variant: 0,
      code: 'GK-03A',
      name: 'Bossa Nova 16分边击克拉维 (0/3/6/10/12 Clave)',
      drummerReference:
        '98 BPM 地道 Bossa Nova 16分拉丁克拉维：SideStick 0(66), 3(62), 6(64), 10(60), 12(64)，Surdo 心跳底鼓 0(72), 6(58), 8(70), 14(58) 与 Bass 严丝合缝，配轻盈直拍 8 分闭镲。',
      requiresBrushKitPc40: false,
      topPiece: 'closed_hat',
      openTopPiece: 'open_hat',
      snarePiece: 'ghost_snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 6, 8, 14),
      kickMaskB: bits(0, 6, 8, 14),
      bass_follow_mask: bits(0, 6, 8, 14),
      bass_follow_mask_a: bits(0, 6, 8, 14),
      bass_follow_mask_b: bits(0, 6, 8, 14),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(0, 3, 6, 10, 12),
      ghostMask: 0,
      hatMask: EIGHTH_HATS,
      openHatMask: 0,
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 72, durBeats: 0.36 },
        { step: 6, piece: 'kick', velocity: 58, durBeats: 0.28 },
        { step: 8, piece: 'kick', velocity: 70, durBeats: 0.36 },
        { step: 14, piece: 'kick', velocity: 58, durBeats: 0.28 },
        { step: 0, piece: 'ghost_snare', velocity: 66, durBeats: 0.2 },
        { step: 3, piece: 'ghost_snare', velocity: 62, durBeats: 0.2 },
        { step: 6, piece: 'ghost_snare', velocity: 64, durBeats: 0.2 },
        { step: 10, piece: 'ghost_snare', velocity: 60, durBeats: 0.2 },
        { step: 12, piece: 'ghost_snare', velocity: 64, durBeats: 0.2 },
        ...eighthHits('closed_hat', 47, 38),
      ],
      fillArchetype: 'FILL_JAZZ_2FEEL_BRUSH',
      fillPreset: 3,
    },
    {
      id: 7,
      groove: 'jazz_bossa',
      variant: 1,
      code: 'GK-03B',
      name: '爵士刷鼓轻扫三重奏 (PC40 Brush Trio)',
      drummerReference:
        '室内乐爵士刷鼓轻扫（Ch10 PC 40）：Kick 0(48)/8(44@0.70)，0/8 正拍柔和 Shaker + 2/4 拍 Brush Tap & PedalHat + Ride 0,6,8,14 轻点。',
      requiresBrushKitPc40: true,
      topPiece: 'ride',
      openTopPiece: 'ride',
      snarePiece: 'brush_tap',
      ghostPiece: 'brush_swirl',
      kickMaskA: bits(0, 8),
      kickMaskB: bits(0, 8),
      bass_follow_mask: bits(0, 8),
      bass_follow_mask_a: bits(0, 8),
      bass_follow_mask_b: bits(0, 8),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(4, 12),
      ghostMask: QUARTER_PULSE,
      hatMask: bits(0, 6, 8, 14),
      openHatMask: 0,
      pedalHatMask: PEDAL_CHICK_2_AND_4,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 48, durBeats: 0.32 },
        { step: 8, piece: 'kick', velocity: 44, prob: 0.7, durBeats: 0.3 },
        { step: 0, piece: 'brush_swirl', velocity: 42, durBeats: 0.65 },
        { step: 4, piece: 'brush_swirl', velocity: 38, durBeats: 0.65 },
        { step: 8, piece: 'brush_swirl', velocity: 44, durBeats: 0.65 },
        { step: 12, piece: 'brush_swirl', velocity: 38, durBeats: 0.65 },
        { step: 0, piece: 'shaker', velocity: 42, durBeats: 0.24 },
        { step: 8, piece: 'shaker', velocity: 44, durBeats: 0.24 },
        { step: 4, piece: 'brush_tap', velocity: 46, durBeats: 0.22 },
        { step: 12, piece: 'brush_tap', velocity: 48, durBeats: 0.22 },
        { step: 4, piece: 'pedal_hat', velocity: 44, durBeats: 0.14 },
        { step: 12, piece: 'pedal_hat', velocity: 46, durBeats: 0.14 },
        { step: 0, piece: 'ride', velocity: 54, durBeats: 0.26 },
        { step: 6, piece: 'ride', velocity: 42, durBeats: 0.2 },
        { step: 8, piece: 'ride', velocity: 52, durBeats: 0.26 },
        { step: 14, piece: 'ride', velocity: 42, durBeats: 0.2 },
      ],
      fillArchetype: 'FILL_JAZZ_2FEEL_BRUSH',
      fillPreset: 3,
    },
  ],

  // ==========================================================================
  // 5. R&B / NEO-SOUL — rnb (GK-04A Full 16th Pocket vs GK-04B SideStick+Ghost+Clap)
  // ==========================================================================
  rnb: [
    {
      id: 8,
      groove: 'rnb',
      variant: 0,
      code: 'GK-04A',
      name: 'Neo-Soul 全16分丝滑口袋 (Full 16th Hats +15t Snare)',
      drummerReference:
        '88 BPM Neo-Soul 16分口袋（56% 摇摆 + 军鼓 +15t）：Kick 0(96), 7(78), 10(88)，Snare 4(86)/12(90) + 15 Ghost(36@0.65)，全 16 分律动闭镲（奇数步 34@0.72 + 第 14 步 OpenHat）。',
      requiresBrushKitPc40: false,
      topPiece: 'closed_hat',
      openTopPiece: 'open_hat',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 7, 10),
      kickMaskB: bits(0, 7, 10),
      bass_follow_mask: bits(0, 7, 10),
      bass_follow_mask_a: bits(0, 7, 10),
      bass_follow_mask_b: bits(0, 7, 10),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(4, 12),
      ghostMask: bits(15),
      hatMask: SIXTEENTH_HATS & ~bits(14),
      openHatMask: bits(14),
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 96, durBeats: 0.36 },
        { step: 7, piece: 'kick', velocity: 78, durBeats: 0.3 },
        { step: 10, piece: 'kick', velocity: 88, durBeats: 0.34 },
        { step: 4, piece: 'snare', velocity: 86, durBeats: 0.3 },
        { step: 12, piece: 'snare', velocity: 90, durBeats: 0.3 },
        { step: 15, piece: 'ghost_snare', velocity: 36, prob: 0.65, durBeats: 0.14 },
        ...Array.from({ length: 16 }, (_, s): DrumStepHit => {
          if (s === 14) return { step: 14, piece: 'open_hat', velocity: 52, durBeats: 0.32 };
          if (s % 4 === 0) return { step: s, piece: 'closed_hat', velocity: 60, durBeats: 0.14 };
          if (s % 2 === 0) return { step: s, piece: 'closed_hat', velocity: 48, durBeats: 0.14 };
          return { step: s, piece: 'closed_hat', velocity: 34, prob: 0.72, durBeats: 0.12 };
        }),
      ],
      fillArchetype: 'FILL_RNB_LINEAR_POCKET',
      fillPreset: 4,
    },
    {
      id: 9,
      groove: 'rnb',
      variant: 1,
      code: 'GK-04B',
      name: '边击幽灵切分 + 第4拍叠 Clap (SideStick & Clap)',
      drummerReference:
        'Neo-Soul 层次切分：Kick 0(94), 3(72@0.75), 9(86), 14(68@0.50)，第 2 拍 SideStick(84) + 7 幽灵军鼓(34) + 第 4 拍 Snare(84) 叠加 Clap(58@0.60)，干净 8 分闭镲。',
      requiresBrushKitPc40: false,
      topPiece: 'closed_hat',
      openTopPiece: 'open_hat',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 3, 9),
      kickMaskB: bits(0, 3, 9, 14),
      bass_follow_mask: bits(0, 3, 9),
      bass_follow_mask_a: bits(0, 3, 9),
      bass_follow_mask_b: bits(0, 3, 9),
      drum_only_kick_mask: bits(14),
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: bits(14),
      snareMask: bits(4, 12),
      ghostMask: bits(7),
      hatMask: EIGHTH_HATS,
      openHatMask: 0,
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 94, durBeats: 0.36 },
        { step: 3, piece: 'kick', velocity: 72, prob: 0.75, durBeats: 0.28 },
        { step: 9, piece: 'kick', velocity: 86, durBeats: 0.32 },
        { step: 14, piece: 'kick', velocity: 68, prob: 0.5, durBeats: 0.26 },
        { step: 4, piece: 'ghost_snare', velocity: 84, durBeats: 0.26 },
        { step: 7, piece: 'ghost_snare', velocity: 34, durBeats: 0.14 },
        { step: 12, piece: 'snare', velocity: 84, durBeats: 0.3 },
        { step: 12, piece: 'clap', velocity: 58, prob: 0.6, durBeats: 0.28 },
        ...eighthHits('closed_hat', 56, 44),
      ],
      fillArchetype: 'FILL_RNB_LINEAR_POCKET',
      fillPreset: 4,
    },
  ],

  // ==========================================================================
  // 6. R&B SLOW-JAM — rnb_halftime (GK-05A Velvet 2-Rim/4-Snare vs GK-05B Halftime Clap+Shaker)
  // ==========================================================================
  rnb_halftime: [
    {
      id: 10,
      groove: 'rnb_halftime',
      variant: 0,
      code: 'GK-05A',
      name: '丝绒慢板 2拍边击/4拍实军鼓 (Velvet Slow-Jam)',
      drummerReference:
        '66 BPM 经典 R&B 丝绒慢板（55% 摇摆 + 军鼓 +16t）：Kick 0(92), 6(68@0.65), 10(84)，第 2 拍轻边击 SideStick(76) 对比第 4 拍实军鼓 Snare(80)，柔和 8 分闭镲 + 14 概率开镲。',
      requiresBrushKitPc40: false,
      topPiece: 'closed_hat',
      openTopPiece: 'open_hat',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 6, 10),
      kickMaskB: bits(0, 6, 10),
      bass_follow_mask: bits(0, 6, 10),
      bass_follow_mask_a: bits(0, 6, 10),
      bass_follow_mask_b: bits(0, 6, 10),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(4, 12),
      ghostMask: 0,
      hatMask: bits(0, 2, 4, 6, 8, 10, 12),
      openHatMask: bits(14),
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 92, durBeats: 0.4 },
        { step: 6, piece: 'kick', velocity: 68, prob: 0.65, durBeats: 0.32 },
        { step: 10, piece: 'kick', velocity: 84, durBeats: 0.36 },
        { step: 4, piece: 'ghost_snare', velocity: 76, durBeats: 0.26 },
        { step: 12, piece: 'snare', velocity: 80, durBeats: 0.34 },
        ...eighthHits('closed_hat', 52, 40, true),
        { step: 14, piece: 'open_hat', velocity: 44, prob: 0.55, durBeats: 0.36 },
      ],
      fillArchetype: 'FILL_RNB_HALFTIME_SWELL',
      fillPreset: 5,
    },
    {
      id: 11,
      groove: 'rnb_halftime',
      variant: 1,
      code: 'GK-05B',
      name: '深夜双底鼓脉冲 + 3拍 Snare+Clap (Halftime Clap)',
      drummerReference:
        '深夜 R&B 半速脉冲：Kick 0(94), 2(64@0.65), 11(82), 14(70@0.55)，第 3 拍 Snare(84) + Clap(54) 双叠，全程 8 分丝绒 Shaker (48/34) 交替推进。',
      requiresBrushKitPc40: false,
      topPiece: 'shaker',
      openTopPiece: 'open_hat',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 2, 11),
      kickMaskB: bits(0, 2, 11, 14),
      bass_follow_mask: bits(0, 11),
      bass_follow_mask_a: bits(0, 11),
      bass_follow_mask_b: bits(0, 11),
      drum_only_kick_mask: bits(2, 14),
      drum_only_kick_mask_a: bits(2),
      drum_only_kick_mask_b: bits(2, 14),
      snareMask: bits(8),
      ghostMask: 0,
      hatMask: EIGHTH_HATS,
      openHatMask: 0,
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 94, durBeats: 0.4 },
        { step: 2, piece: 'kick', velocity: 64, prob: 0.65, durBeats: 0.3 },
        { step: 11, piece: 'kick', velocity: 82, durBeats: 0.34 },
        { step: 14, piece: 'kick', velocity: 70, prob: 0.55, durBeats: 0.3 },
        { step: 8, piece: 'snare', velocity: 84, durBeats: 0.34 },
        { step: 8, piece: 'clap', velocity: 54, durBeats: 0.3 },
        ...eighthHits('shaker', 48, 34),
      ],
      fillArchetype: 'FILL_RNB_HALFTIME_SWELL',
      fillPreset: 5,
    },
  ],

  // ==========================================================================
  // 7. POP STRAIGHT 8 — pop (GK-06A Tight 8th Drive vs GK-06B Four-on-the-Floor)
  // ==========================================================================
  pop: [
    {
      id: 12,
      groove: 'pop',
      variant: 0,
      code: 'GK-06A',
      name: '紧凑 8 分流行驱动 (Pop Straight 8 Drive)',
      drummerReference:
        '106 BPM 现代录音室流行直拍：Kick 0(100), 6(84), 8(94)，Snare 4(92), 12(94)，清脆 8 分闭镲 (70/54) + 14 概率开镲，零冗余拖拍、瞬态紧致。',
      requiresBrushKitPc40: false,
      topPiece: 'closed_hat',
      openTopPiece: 'open_hat',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 6, 8),
      kickMaskB: bits(0, 6, 8),
      bass_follow_mask: bits(0, 6, 8),
      bass_follow_mask_a: bits(0, 6, 8),
      bass_follow_mask_b: bits(0, 6, 8),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(4, 12),
      ghostMask: 0,
      hatMask: bits(0, 2, 4, 6, 8, 10, 12),
      openHatMask: bits(14),
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 100, durBeats: 0.36 },
        { step: 6, piece: 'kick', velocity: 84, durBeats: 0.3 },
        { step: 8, piece: 'kick', velocity: 94, durBeats: 0.34 },
        { step: 4, piece: 'snare', velocity: 92, durBeats: 0.3 },
        { step: 12, piece: 'snare', velocity: 94, durBeats: 0.3 },
        ...eighthHits('closed_hat', 70, 54, true),
        { step: 14, piece: 'open_hat', velocity: 54, prob: 0.55, durBeats: 0.32 },
      ],
      fillArchetype: 'FILL_POP_8TH_TOM',
      fillPreset: 6,
    },
    {
      id: 13,
      groove: 'pop',
      variant: 1,
      code: 'GK-06B',
      name: '四拍底鼓副歌拉升 (Four-on-the-Floor + Clap)',
      drummerReference:
        '经典流行/迪斯科副歌拉升：每拍实锤底鼓 0/4/8/12，2/4 拍 Snare + Clap 双叠，正拍闭镲 (56) + 反拍 2/6/10/14 律动开镲 (62)，瞬间点燃副歌推力。',
      requiresBrushKitPc40: false,
      topPiece: 'closed_hat',
      openTopPiece: 'open_hat',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: QUARTER_PULSE,
      kickMaskB: QUARTER_PULSE,
      bass_follow_mask: QUARTER_PULSE,
      bass_follow_mask_a: QUARTER_PULSE,
      bass_follow_mask_b: QUARTER_PULSE,
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(4, 12),
      ghostMask: 0,
      hatMask: QUARTER_PULSE,
      openHatMask: bits(2, 6, 10, 14),
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 102, durBeats: 0.34 },
        { step: 4, piece: 'kick', velocity: 94, durBeats: 0.32 },
        { step: 8, piece: 'kick', velocity: 98, durBeats: 0.34 },
        { step: 12, piece: 'kick', velocity: 94, durBeats: 0.32 },
        { step: 4, piece: 'snare', velocity: 92, durBeats: 0.3 },
        { step: 4, piece: 'clap', velocity: 68, durBeats: 0.28 },
        { step: 12, piece: 'snare', velocity: 94, durBeats: 0.3 },
        { step: 12, piece: 'clap', velocity: 70, durBeats: 0.28 },
        { step: 0, piece: 'closed_hat', velocity: 56, durBeats: 0.16 },
        { step: 4, piece: 'closed_hat', velocity: 56, durBeats: 0.16 },
        { step: 8, piece: 'closed_hat', velocity: 56, durBeats: 0.16 },
        { step: 12, piece: 'closed_hat', velocity: 56, durBeats: 0.16 },
        { step: 2, piece: 'open_hat', velocity: 62, durBeats: 0.28 },
        { step: 6, piece: 'open_hat', velocity: 62, durBeats: 0.28 },
        { step: 10, piece: 'open_hat', velocity: 62, durBeats: 0.28 },
        { step: 14, piece: 'open_hat', velocity: 62, durBeats: 0.28 },
      ],
      fillArchetype: 'FILL_POP_8TH_TOM',
      fillPreset: 6,
    },
  ],

  // ==========================================================================
  // 8. POP BALLAD — pop_16th_ballad (GK-07A SideStick Verse vs GK-07B Widescreen Ride Chorus)
  // ==========================================================================
  pop_16th_ballad: [
    {
      id: 14,
      groove: 'pop_16th_ballad',
      variant: 0,
      code: 'GK-07A',
      name: '抒情边击递进主歌 (Ballad SideStick)',
      drummerReference:
        '74 BPM 抒情大歌主歌递进：Kick 0(86), 10(78)，2/4 拍贴耳 SideStick (74/78)，克制干净的 8 分闭镲 (54/40)，为副歌爆发保留动态余量。',
      requiresBrushKitPc40: false,
      topPiece: 'closed_hat',
      openTopPiece: 'open_hat',
      snarePiece: 'ghost_snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 10),
      kickMaskB: bits(0, 10),
      bass_follow_mask: bits(0, 10),
      bass_follow_mask_a: bits(0, 10),
      bass_follow_mask_b: bits(0, 10),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(4, 12),
      ghostMask: 0,
      hatMask: EIGHTH_HATS,
      openHatMask: 0,
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 86, durBeats: 0.4 },
        { step: 10, piece: 'kick', velocity: 78, durBeats: 0.36 },
        { step: 4, piece: 'ghost_snare', velocity: 74, durBeats: 0.24 },
        { step: 12, piece: 'ghost_snare', velocity: 78, durBeats: 0.24 },
        ...eighthHits('closed_hat', 54, 40),
      ],
      fillArchetype: 'FILL_POP_16TH_LINEAR',
      fillPreset: 7,
    },
    {
      id: 15,
      groove: 'pop_16th_ballad',
      variant: 1,
      code: 'GK-07B',
      name: '宽银幕大歌全鼓 8 分叮叮镲 (Widescreen Ride)',
      drummerReference:
        '宽银幕大抒情副歌：8 分宽广 Ride 叮叮镲 (64/48) 替代踩镲，Kick 0(96), 7(76), 10(90) + 饱满 2/4 实军鼓 Snare (88/92)。',
      requiresBrushKitPc40: false,
      topPiece: 'ride',
      openTopPiece: 'ride',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 7, 10),
      kickMaskB: bits(0, 7, 10),
      bass_follow_mask: bits(0, 7, 10),
      bass_follow_mask_a: bits(0, 7, 10),
      bass_follow_mask_b: bits(0, 7, 10),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(4, 12),
      ghostMask: 0,
      hatMask: EIGHTH_HATS,
      openHatMask: 0,
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 96, durBeats: 0.4 },
        { step: 7, piece: 'kick', velocity: 76, durBeats: 0.32 },
        { step: 10, piece: 'kick', velocity: 90, durBeats: 0.36 },
        { step: 4, piece: 'snare', velocity: 88, durBeats: 0.32 },
        { step: 12, piece: 'snare', velocity: 92, durBeats: 0.32 },
        ...eighthHits('ride', 64, 48),
      ],
      fillArchetype: 'FILL_POP_16TH_LINEAR',
      fillPreset: 7,
    },
  ],

  // ==========================================================================
  // 9. PIANO SONG CANTABILE — pianosong (GK-08A Whisper Shaker vs GK-08B Soft Rim + LowTom)
  // ==========================================================================
  pianosong: [
    {
      id: 16,
      groove: 'pianosong',
      variant: 0,
      code: 'GK-08A',
      name: '极轻沙锤与边击耳语 (Whisper Shaker)',
      drummerReference:
        '72 BPM 歌唱性独奏钢琴伴随：稀疏四分 Shaker 0(38), 4(32), 8(40), 12(34) + 第 4 拍概率轻边击 SideStick(36@0.55)，绝不打扰钢琴呼吸；第 4 小节尾拍留白。',
      requiresBrushKitPc40: false,
      topPiece: 'shaker',
      openTopPiece: 'ride',
      snarePiece: 'ghost_snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: 0,
      kickMaskB: 0,
      bass_follow_mask: bits(0, 8),
      bass_follow_mask_a: bits(0, 8),
      bass_follow_mask_b: bits(0, 8),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(12),
      ghostMask: 0,
      hatMask: QUARTER_PULSE,
      openHatMask: 0,
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'shaker', velocity: 38, durBeats: 0.22 },
        { step: 4, piece: 'shaker', velocity: 32, durBeats: 0.22 },
        { step: 8, piece: 'shaker', velocity: 40, durBeats: 0.22 },
        { step: 12, piece: 'shaker', velocity: 34, durBeats: 0.22 },
        { step: 12, piece: 'ghost_snare', velocity: 36, prob: 0.55, durBeats: 0.2 },
      ],
      fillArchetype: 'FILL_PIANO_NEGATIVE_SPACE',
      fillPreset: 8,
    },
    {
      id: 17,
      groove: 'pianosong',
      variant: 1,
      code: 'GK-08B',
      name: '轻柔边击与低音通鼓 (Soft Rim & LowTom)',
      drummerReference:
        '温暖室内乐钢琴伴奏：LowTom 0(54)/8(46@0.70) 如低音定音鼓般轻托，2/4 拍柔边击 SideStick(48/50) + 1/3 拍极轻 Shaker，第 4 小节尾拍留白。',
      requiresBrushKitPc40: false,
      topPiece: 'shaker',
      openTopPiece: 'ride',
      snarePiece: 'ghost_snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 8),
      kickMaskB: bits(0, 8),
      bass_follow_mask: bits(0, 8),
      bass_follow_mask_a: bits(0, 8),
      bass_follow_mask_b: bits(0, 8),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(4, 12),
      ghostMask: 0,
      hatMask: bits(0, 8),
      openHatMask: 0,
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'tom_low', velocity: 54, durBeats: 0.42 },
        { step: 8, piece: 'tom_low', velocity: 46, prob: 0.7, durBeats: 0.38 },
        { step: 4, piece: 'ghost_snare', velocity: 48, durBeats: 0.22 },
        { step: 12, piece: 'ghost_snare', velocity: 50, durBeats: 0.22 },
        { step: 0, piece: 'shaker', velocity: 36, durBeats: 0.22 },
        { step: 8, piece: 'shaker', velocity: 38, durBeats: 0.22 },
      ],
      fillArchetype: 'FILL_PIANO_NEGATIVE_SPACE',
      fillPreset: 8,
    },
  ],

  // ==========================================================================
  // 10. PIANO SONG CINEMATIC — pianosong_cinematic (GK-09A Tom Pulse vs GK-09B Epic Kick+Toms)
  // ==========================================================================
  pianosong_cinematic: [
    {
      id: 18,
      groove: 'pianosong_cinematic',
      variant: 0,
      code: 'GK-09A',
      name: '剧场低音通鼓脉冲 (Cinematic Toms & Shaker)',
      drummerReference:
        '80 BPM 影视剧场通鼓脉冲：LowTom 0(82), 6(60), 12(72) + MidTom 8(68) 配四分 Shaker (46/38/44/38)，宽广叙事推进，彻底告别普通流行鼓听感。',
      requiresBrushKitPc40: false,
      topPiece: 'shaker',
      openTopPiece: 'ride',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 6),
      kickMaskB: bits(0, 6, 12),
      bass_follow_mask: bits(0, 6),
      bass_follow_mask_a: bits(0, 6),
      bass_follow_mask_b: bits(0, 6),
      drum_only_kick_mask: bits(12),
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: bits(12),
      snareMask: bits(8),
      ghostMask: 0,
      hatMask: QUARTER_PULSE,
      openHatMask: 0,
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'tom_low', velocity: 82, durBeats: 0.45 },
        { step: 6, piece: 'tom_low', velocity: 60, durBeats: 0.36 },
        { step: 8, piece: 'tom_mid', velocity: 68, durBeats: 0.38 },
        { step: 12, piece: 'tom_low', velocity: 72, durBeats: 0.42 },
        { step: 0, piece: 'shaker', velocity: 46, durBeats: 0.2 },
        { step: 4, piece: 'shaker', velocity: 38, durBeats: 0.2 },
        { step: 8, piece: 'shaker', velocity: 44, durBeats: 0.2 },
        { step: 12, piece: 'shaker', velocity: 38, durBeats: 0.2 },
      ],
      fillArchetype: 'FILL_PIANO_NEGATIVE_SPACE',
      fillPreset: 8,
    },
    {
      id: 19,
      groove: 'pianosong_cinematic',
      variant: 1,
      code: 'GK-09B',
      name: '史诗大鼓与通鼓涌动 (Epic Kick + Toms)',
      drummerReference:
        '史诗影视高潮涌动：Kick 0(96)+LowTom(86) 强叠开拍，4 MidTom(68), 6 LowTom(70), 8 Kick(92)+Snare(74), 10 LowTom(72), 12 MidTom(76), 14 LowTom(78) 绵密推升。',
      requiresBrushKitPc40: false,
      topPiece: 'shaker',
      openTopPiece: 'ride',
      snarePiece: 'snare',
      ghostPiece: 'ghost_snare',
      kickMaskA: bits(0, 8),
      kickMaskB: bits(0, 8),
      bass_follow_mask: bits(0, 8),
      bass_follow_mask_a: bits(0, 8),
      bass_follow_mask_b: bits(0, 8),
      drum_only_kick_mask: 0,
      drum_only_kick_mask_a: 0,
      drum_only_kick_mask_b: 0,
      snareMask: bits(8),
      ghostMask: 0,
      hatMask: bits(0, 8),
      openHatMask: 0,
      pedalHatMask: 0,
      stepHits: [
        { step: 0, piece: 'kick', velocity: 96, durBeats: 0.44 },
        { step: 0, piece: 'tom_low', velocity: 86, durBeats: 0.44 },
        { step: 4, piece: 'tom_mid', velocity: 68, durBeats: 0.34 },
        { step: 6, piece: 'tom_low', velocity: 70, durBeats: 0.34 },
        { step: 8, piece: 'kick', velocity: 92, durBeats: 0.42 },
        { step: 8, piece: 'snare', velocity: 74, durBeats: 0.34 },
        { step: 10, piece: 'tom_low', velocity: 72, durBeats: 0.34 },
        { step: 12, piece: 'tom_mid', velocity: 76, durBeats: 0.34 },
        { step: 14, piece: 'tom_low', velocity: 78, durBeats: 0.34 },
      ],
      fillArchetype: 'FILL_PIANO_NEGATIVE_SPACE',
      fillPreset: 8,
    },
  ],
};

// Flatten all 20 kits in deterministic 0..19 order for C17 .rodata export & unit tests
export const ALL_20_GROOVE_DRUM_KITS: GrooveDrumKitSpec[] = GROOVE_MODES.flatMap(
  (g) => GROOVE_DRUM_KIT_BANK[g]
);

// Backward-compatible primary kit map (Variant A for each Groove)
export const GROOVE_DRUM_KITS: Record<GrooveModeId, GrooveDrumKitSpec> = {
  boombap: GROOVE_DRUM_KIT_BANK.boombap[0],
  lofi_halftime: GROOVE_DRUM_KIT_BANK.lofi_halftime[0],
  jazz: GROOVE_DRUM_KIT_BANK.jazz[0],
  jazz_bossa: GROOVE_DRUM_KIT_BANK.jazz_bossa[0],
  rnb: GROOVE_DRUM_KIT_BANK.rnb[0],
  rnb_halftime: GROOVE_DRUM_KIT_BANK.rnb_halftime[0],
  pop: GROOVE_DRUM_KIT_BANK.pop[0],
  pop_16th_ballad: GROOVE_DRUM_KIT_BANK.pop_16th_ballad[0],
  pianosong: GROOVE_DRUM_KIT_BANK.pianosong[0],
  pianosong_cinematic: GROOVE_DRUM_KIT_BANK.pianosong_cinematic[0],
};

export function getGrooveDrumKit(
  groove: GrooveModeId,
  variant: DrumKitVariantIndex = 0
): GrooveDrumKitSpec {
  const pair = GROOVE_DRUM_KIT_BANK[groove] ?? GROOVE_DRUM_KIT_BANK.boombap;
  return pair[variant === 1 ? 1 : 0];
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

function resolveDrumPieceRole(piece: DrumPiece, baseVelocity: number): RhythmAlignmentRole {
  if (piece === 'snare' || piece === 'clap' || piece === 'brush_tap') return 'DRUM_SNARE';
  if (piece === 'ghost_snare' || piece === 'brush_swirl') {
    return baseVelocity >= 55 ? 'DRUM_SNARE' : 'DRUM_GHOST';
  }
  if (
    piece === 'closed_hat' ||
    piece === 'open_hat' ||
    piece === 'pedal_hat' ||
    piece === 'ride' ||
    piece === 'ride_bell' ||
    piece === 'shaker'
  ) {
    return 'DRUM_HAT';
  }
  return 'DRUM_KICK';
}

export function renderDrumTrackForGroove(
  groove: GrooveModeId,
  totalBars: number,
  contract: GrooveContract,
  drumFillEnabled: boolean,
  warpFn: (
    straightBeat: number,
    role: RhythmAlignmentRole,
    c: GrooveContract,
    layback?: boolean,
    tempoBpm?: number
  ) => number,
  drumKitVariant: DrumKitVariantIndex = 0,
  tempoBpm?: number,
  drumSeed = 0x4452554d,
  barEnergies?: number[]
): { drums: DrumEvent[]; fillBars: number[] } {
  const kit = getGrooveDrumKit(groove, drumKitVariant);
  const drums: DrumEvent[] = [];
  const fillBars: number[] = [];
  const safeTempo = tempoBpm ? Math.max(40, Math.min(200, tempoBpm)) : undefined;
  const rng = createDrumSubRng(drumSeed);
  const humanizeMax = contract.humanizeMaxBeats ?? 0;

  const isPianoSongStyle = groove === 'pianosong' || groove === 'pianosong_cinematic';
  const isJazzStyle = groove === 'jazz' || groove === 'jazz_bossa';
  const isPopStyle = groove === 'pop' || groove === 'pop_16th_ballad';

  const pushHit = (
    barIdx: number,
    tag: string,
    piece: DrumPiece,
    straightBeatInBar: number,
    durBeats: number,
    baseVel: number,
    energy: number,
    isFill = false,
    noHumanize = false
  ) => {
    const role = resolveDrumPieceRole(piece, baseVel);
    const warpedInBar = warpFn(straightBeatInBar, role, contract, true, safeTempo);
    const hum = !noHumanize && humanizeMax > 0 ? (rng() * 2 - 1) * humanizeMax : 0;
    const absRaw = barIdx * 4 + warpedInBar + hum;
    const clampedAbs = Math.max(0, Math.min(totalBars * 4 - 0.04, Math.round(absRaw * 10000) / 10000));
    const beatInBar = Math.max(0, Math.min(3.96, Math.round((clampedAbs - barIdx * 4) * 10000) / 10000));
    const velScale = 0.78 + energy * 0.28;
    const velJitter = Math.round((rng() * 2 - 1) * 5);
    const finalVel = Math.max(20, Math.min(118, Math.round(baseVel * velScale) + velJitter));

    drums.push({
      id: `dr-b${barIdx}-${tag}`,
      bar: barIdx + 1,
      beatInBar,
      piece,
      startBeat: clampedAbs,
      durationBeats: durBeats,
      velocity: finalVel,
      isFill,
    });
  };

  for (let b = 0; b < totalBars; b++) {
    const energy = barEnergies?.[b] ?? 0.78;
    const isFillBar = drumFillEnabled && (b + 1) % 4 === 0;
    if (isFillBar) fillBars.push(b + 1);
    const is8BarSectionEntry = b > 0 && b % 8 === 0;

    // 8-bar section entry: soft Crash (or Ride for Jazz) on step 0 for non-PianoSong styles
    if (is8BarSectionEntry && !isPianoSongStyle) {
      pushHit(b, 'sec-crash', isJazzStyle ? 'ride' : 'crash', 0.0, 1.4, isJazzStyle ? 76 : 72, energy, false, true);
    }

    // Fill suppression:
    // - Standard grooves clear step >= 10 (beat >= 2.5) on Bar 4 so style fills (step 10..15) never collide
    // - Piano Cantabile (`pianosong`) clears step >= 12 (Beat 4 negative space) so solo piano shines
    const fillCutStep = groove === 'pianosong' ? 12 : 10;

    kit.stepHits.forEach((hit, idx) => {
      if (isFillBar && hit.step >= fillCutStep) return;
      if (hit.prob !== undefined && rng() > hit.prob) return;
      const straightBeat = hit.step * 0.25;
      pushHit(
        b,
        `s${hit.step}-${hit.piece}-${idx}`,
        hit.piece,
        straightBeat,
        hit.durBeats ?? 0.24,
        hit.velocity,
        energy,
        false,
        hit.step === 0 && hit.piece === 'kick'
      );
    });

    // 4-bar Phrase Transition Fills (Reference MD Section 3.3, step 10..15)
    if (isFillBar) {
      if (isJazzStyle) {
        // Jazz: 10 Snare(56) -> 12 HighTom(62) -> 14 Snare(66) -> 15 Kick(60)
        pushHit(b, 'fill-j-sn10', 'snare', 2.5, 0.22, 56, energy, true);
        pushHit(b, 'fill-j-ht12', 'tom_hi', 3.0, 0.24, 62, energy, true);
        pushHit(b, 'fill-j-sn14', 'snare', 3.5, 0.22, 66, energy, true);
        pushHit(b, 'fill-j-k15', 'kick', 3.75, 0.22, 60, energy, true);
      } else if (groove === 'pianosong_cinematic') {
        // Cinematic Piano Song: 10 LowTom(58) -> 12 MidTom(64) -> 14 LowTom(72)
        pushHit(b, 'fill-pc-lt10', 'tom_low', 2.5, 0.34, 58, energy, true);
        pushHit(b, 'fill-pc-mt12', 'tom_mid', 3.0, 0.34, 64, energy, true);
        pushHit(b, 'fill-pc-lt14', 'tom_low', 3.5, 0.38, 72, energy, true);
      } else if (groove === 'pianosong') {
        // FILL_PIANO_NEGATIVE_SPACE: Keep Bar 4 Beat 4 (3.0..4.0) completely silent so solo piano turnaround sings!
      } else if (isPopStyle) {
        // Pop: 10 Snare(82) -> 12 HighTom(86) -> 13 MidTom(88) -> 14 LowTom(92) -> 15 Snare(94)
        pushHit(b, 'fill-p-sn10', 'snare', 2.5, 0.24, 82, energy, true);
        pushHit(b, 'fill-p-ht12', 'tom_hi', 3.0, 0.22, 86, energy, true);
        pushHit(b, 'fill-p-mt13', 'tom_mid', 3.25, 0.22, 88, energy, true);
        pushHit(b, 'fill-p-lt14', 'tom_low', 3.5, 0.24, 92, energy, true);
        pushHit(b, 'fill-p-sn15', 'snare', 3.75, 0.22, 94, energy, true);
      } else {
        // R&B / Lo-Fi: 10 Snare(62) -> 11 Ghost(48) -> 12 HighTom(72) -> 13 MidTom(76) -> 14 LowTom(82) -> 15 Kick(74)
        pushHit(b, 'fill-lr-sn10', 'snare', 2.5, 0.22, 62, energy, true);
        pushHit(b, 'fill-lr-gh11', 'ghost_snare', 2.75, 0.16, 48, energy, true);
        pushHit(b, 'fill-lr-ht12', 'tom_hi', 3.0, 0.22, 72, energy, true);
        pushHit(b, 'fill-lr-mt13', 'tom_mid', 3.25, 0.22, 76, energy, true);
        pushHit(b, 'fill-lr-lt14', 'tom_low', 3.5, 0.24, 82, energy, true);
        pushHit(b, 'fill-lr-k15', 'kick', 3.75, 0.22, 74, energy, true);
      }
    }
  }

  drums.sort((a, b) => a.startBeat - b.startBeat);
  return { drums, fillBars };
}

/**
 * Magnetic kick-anchor snapper used by bass/LH alignment:
 * snaps an incoming straight beat onto the nearest non-zero anchor in the active bar's
 * frozen GrooveContract bassAnchorsA (odd bar) / bassAnchorsB (even bar) within 0.55 beats.
 */
export function snapBeatToGrooveKickAnchor(
  straightBeat: number,
  contract: GrooveContract,
  isEvenBar = false
): number {
  if (straightBeat <= 0.05) return straightBeat;
  const anchors = isEvenBar ? contract.bassAnchorsB : contract.bassAnchorsA;
  const pool = anchors.length > 0 ? anchors : contract.kickAnchors;
  let best = straightBeat;
  let bestDist = Infinity;
  for (const a of pool) {
    if (a <= 0.05) continue;
    const dist = Math.abs(straightBeat - a);
    if (dist <= 0.55 && dist < bestDist) {
      bestDist = dist;
      best = a;
    }
  }
  return best;
}


