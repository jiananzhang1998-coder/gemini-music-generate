import { createPadExpressionWriter, padCurve, type PadExpressionPoint } from './padExpression';
import type { ArrangementPlan } from './arrangementPlan';
import { phraseBlocks, type BlockBars } from './phraseBlocks';
import { closeNoteGates, COMP_GRACE, MIDI_PPQN } from './midiNotes';
import { activeEnvLayer, activeTonicization } from './tonalContext';
import type {
  BassNoteEvent,
  ChordEvent,
  DynamicArc,
  GrooveModeId,
  GrooveStyleBankId,
  PadCcEvent,
  PadMotion,
  PadNoteEvent,
  PadProgramId,
  PadVoicingMode,
  PianoNoteEvent,
  SongSection,
} from './types';

export type PadInstrumentFamily = 'organ' | 'cello' | 'strings' | 'choir' | 'synth';

export interface PadProgramSpec {
  program: PadProgramId;
  family: PadInstrumentFamily;
  name: string;
  enName: string;
  maxVoices: 1 | 2 | 3;
  ceilingMidi: number;
  cc7Volume: number;
  cc72Release: number;
  cc74Cutoff: number;
  cc91Reverb: number;
  cc93Chorus: number;
  baseVelocity: number;
}

/** 15 curated native GM128 (Bank 0) Pad / Strings / Choir / Organ / Cello programs.
 * Level-matched on GM2 / SF2 / SAM5504 concave volume curves so sustained PAD sits smoothly
 * behind Comp & future Lead (~-9..-14 dB below Comp for band pads, ~-7.5..-9.5 dB for solo Cello). */
export const PAD_PROGRAM_ORDER: readonly PadProgramId[] = [
  16, 42, 48, 49, 50, 51, 52, 53, 88, 89, 90, 91, 92, 94, 95,
];

export const PAD_PROGRAM_CATALOG: Record<PadProgramId, PadProgramSpec> = {
  16: {
    program: 16,
    family: 'organ',
    name: '复古风琴床 (Drawbar Organ)',
    enName: 'Drawbar Organ',
    maxVoices: 2,
    ceilingMidi: 67,
    cc7Volume: 74,
    cc72Release: 72,
    cc74Cutoff: 54,
    cc91Reverb: 46,
    cc93Chorus: 34,
    baseVelocity: 56,
  },
  42: {
    program: 42,
    family: 'cello',
    name: '大提琴对位 (Cello)',
    enName: 'Cello',
    maxVoices: 1,
    ceilingMidi: 64,
    cc7Volume: 84,
    cc72Release: 74,
    cc74Cutoff: 70,
    cc91Reverb: 42,
    cc93Chorus: 0,
    baseVelocity: 68,
  },
  48: {
    program: 48,
    family: 'strings',
    name: '弦乐合奏 (Strings)',
    enName: 'String Ensemble 1',
    maxVoices: 3,
    ceilingMidi: 71,
    cc7Volume: 80,
    cc72Release: 78,
    cc74Cutoff: 62,
    cc91Reverb: 48,
    cc93Chorus: 16,
    baseVelocity: 62,
  },
  49: {
    program: 49,
    family: 'strings',
    name: '慢速弦乐 (Slow Strings)',
    enName: 'Slow Strings',
    maxVoices: 3,
    ceilingMidi: 71,
    cc7Volume: 80,
    cc72Release: 84,
    cc74Cutoff: 62,
    cc91Reverb: 50,
    cc93Chorus: 18,
    baseVelocity: 62,
  },
  50: {
    program: 50,
    family: 'strings',
    name: '合成弦乐 (Synth Strings 1)',
    enName: 'Synth Strings 1',
    maxVoices: 3,
    ceilingMidi: 71,
    cc7Volume: 78,
    cc72Release: 80,
    cc74Cutoff: 58,
    cc91Reverb: 48,
    cc93Chorus: 26,
    baseVelocity: 60,
  },
  51: {
    program: 51,
    family: 'strings',
    name: '柔合成弦乐 (Synth Strings 2)',
    enName: 'Synth Strings 2',
    maxVoices: 3,
    ceilingMidi: 71,
    cc7Volume: 84,
    cc72Release: 82,
    cc74Cutoff: 62,
    cc91Reverb: 50,
    cc93Chorus: 28,
    baseVelocity: 64,
  },
  52: {
    program: 52,
    family: 'choir',
    name: '史诗合唱 (Choir Aahs)',
    enName: 'Choir Aahs',
    maxVoices: 2,
    ceilingMidi: 71,
    cc7Volume: 76,
    cc72Release: 82,
    cc74Cutoff: 58,
    cc91Reverb: 54,
    cc93Chorus: 24,
    baseVelocity: 58,
  },
  53: {
    program: 53,
    family: 'choir',
    name: '私密吟唱 (Voice Oohs)',
    enName: 'Voice Oohs',
    maxVoices: 2,
    ceilingMidi: 69,
    cc7Volume: 76,
    cc72Release: 80,
    cc74Cutoff: 58,
    cc91Reverb: 52,
    cc93Chorus: 26,
    baseVelocity: 58,
  },
  88: {
    program: 88,
    family: 'synth',
    name: '新世纪氛围 (New Age)',
    enName: 'Pad 1 (New Age)',
    maxVoices: 3,
    ceilingMidi: 71,
    cc7Volume: 78,
    cc72Release: 80,
    cc74Cutoff: 60,
    cc91Reverb: 52,
    cc93Chorus: 26,
    baseVelocity: 60,
  },
  89: {
    program: 89,
    family: 'synth',
    name: '温暖模拟垫 (Warm Pad)',
    enName: 'Pad 2 (Warm)',
    maxVoices: 3,
    ceilingMidi: 69,
    cc7Volume: 80,
    cc72Release: 84,
    cc74Cutoff: 60,
    cc91Reverb: 48,
    cc93Chorus: 26,
    baseVelocity: 62,
  },
  90: {
    program: 90,
    family: 'synth',
    name: '模拟复音垫 (Polysynth)',
    enName: 'Pad 3 (Polysynth)',
    maxVoices: 3,
    ceilingMidi: 69,
    cc7Volume: 82,
    cc72Release: 80,
    cc74Cutoff: 58,
    cc91Reverb: 48,
    cc93Chorus: 28,
    baseVelocity: 62,
  },
  91: {
    program: 91,
    family: 'choir',
    name: '人声合成垫 (Choir Pad)',
    enName: 'Pad 4 (Choir)',
    maxVoices: 2,
    ceilingMidi: 69,
    cc7Volume: 86,
    cc72Release: 82,
    cc74Cutoff: 62,
    cc91Reverb: 52,
    cc93Chorus: 28,
    baseVelocity: 64,
  },
  92: {
    program: 92,
    family: 'synth',
    name: '弓弦玻璃 (Bowed Pad)',
    enName: 'Pad 5 (Bowed)',
    maxVoices: 3,
    ceilingMidi: 69,
    cc7Volume: 82,
    cc72Release: 86,
    cc74Cutoff: 62,
    cc91Reverb: 54,
    cc93Chorus: 24,
    baseVelocity: 64,
  },
  94: {
    program: 94,
    family: 'synth',
    name: '空灵光环 (Halo Pad)',
    enName: 'Pad 7 (Halo)',
    maxVoices: 3,
    ceilingMidi: 69,
    cc7Volume: 80,
    cc72Release: 84,
    cc74Cutoff: 62,
    cc91Reverb: 54,
    cc93Chorus: 28,
    baseVelocity: 62,
  },
  95: {
    program: 95,
    family: 'synth',
    name: '扫频大气 (Sweep Pad)',
    enName: 'Pad 8 (Sweep)',
    maxVoices: 3,
    ceilingMidi: 71,
    cc7Volume: 78,
    cc72Release: 86,
    cc74Cutoff: 60,
    cc91Reverb: 56,
    cc93Chorus: 28,
    baseVelocity: 60,
  },
};

/** Groove x [major, minor] native GM128 auto-selection pools (mirrored 1:1 in GNU C17). */
export const GROOVE_PAD_POOLS: Record<
  GrooveModeId,
  readonly [readonly PadProgramId[], readonly PadProgramId[]]
> = {
  boombap: [
    [89, 94],
    [89, 92, 53],
  ],
  lofi_halftime: [
    [89, 94, 53],
    [92, 53, 89, 94],
  ],
  jazz: [[16], [16]], // Manual preview fallback only (Jazz Seed roll is 0%)
  jazz_bossa: [[49], [49]], // Manual preview fallback only (Jazz Seed roll is 0%)
  rnb: [
    [89, 53, 16, 51],
    [89, 53, 91, 16],
  ],
  rnb_halftime: [
    [91, 53, 94, 89],
    [53, 91, 94, 89],
  ],
  pop: [
    [89, 50, 90, 48],
    [89, 51, 48, 95],
  ],
  pop_16th_ballad: [
    [49, 48, 88, 52],
    [49, 48, 52, 95],
  ],
  pianosong: [[42], [42]],
  pianosong_cinematic: [
    [49, 95, 52, 94],
    [49, 92, 95, 52],
  ],
};

export function defaultPadEnabledForStyle(style: GrooveStyleBankId): boolean {
  return style !== 'jazz';
}

export function isPadActiveForArrangement(
  style: GrooveStyleBankId,
  padEnabled: boolean | undefined,
  simpleTexture: boolean
): boolean {
  if (simpleTexture) return false;
  if (padEnabled === false) return false;
  if (padEnabled === true) return true;
  return defaultPadEnabledForStyle(style);
}

export function resolveStylePadProgram(
  _style: GrooveStyleBankId,
  groove: GrooveModeId,
  requested: 'auto' | PadProgramId | undefined,
  seed: number,
  isMinor = false
): PadProgramId {
  if (requested && requested !== 'auto') return requested;
  const pair = GROOVE_PAD_POOLS[groove];
  const pool = pair[isMinor ? 1 : 0];
  const mixed = ((seed >>> 0) ^ 0x50414434) >>> 0;
  return pool[mixed % pool.length];
}

export function resolvePadChannelCc(
  program: PadProgramId,
  style: GrooveStyleBankId
): { cc7: number; cc72: number; cc74: number; cc91: number; cc93: number } {
  const spec = PAD_PROGRAM_CATALOG[program] ?? PAD_PROGRAM_CATALOG[89];
  let cc7 = spec.cc7Volume;
  let cc74 = spec.cc74Cutoff;
  if (style === 'boombap') {
    cc7 = Math.max(66, cc7 - 3);
    cc74 = Math.min(cc74, 58);
  } else if (style === 'rnb') {
    cc7 = Math.max(68, cc7 - 3);
    cc74 = Math.min(cc74, 60);
  } else if (style === 'jazz') {
    cc7 = Math.max(64, cc7 - 6);
    cc74 = Math.min(cc74, 58);
  }
  return {
    cc7,
    cc72: spec.cc72Release,
    cc74,
    cc91: spec.cc91Reverb,
    cc93: spec.cc93Chorus,
  };
}

function normPc(pc: number): number {
  return ((pc % 12) + 12) % 12;
}

function rotateMask12(mask: number, shift: number): number {
  const s = normPc(shift);
  return ((mask << s) | (mask >>> (12 - s))) & 0xfff;
}

function bitHas(lo: number, hi: number, midi: number): boolean {
  if (midi < 36 || midi > 99) return false;
  if (midi < 68) return ((lo >>> (midi - 36)) & 1) !== 0;
  return ((hi >>> (midi - 68)) & 1) !== 0;
}

// All playable PAD keys (G2..B4) fit in one mask. A sustained RH blocks its
// semitone neighbours. Below C4 the LH also needs a whole tone of space.
function padKey(midi: number) {
  return midi >= 43 && midi <= 71 ? 1 << (midi - 43) : 0;
}

function compConflictKeys(midi: number, rh: boolean) {
  const adjacent = padKey(midi - 1) | padKey(midi + 1);
  return rh ? adjacent : (adjacent | padKey(midi - 2) | padKey(midi + 2)) & (padKey(60) - 1);
}

/** Deterministic Pad-safe harmonic avoid & altered-tension masks (12-bit absolute PC masks).
 * Note: dim7 is symmetric and keeps all 4 declared chord tones available for linear chromatic bridging;
 * altered dominants keep b9/#9/#5/b13/#11 exclusively in Comp, never held on sustained Pad. */
export function computePadAvoidMask(
  rootPc: number,
  intervals: readonly number[],
  extraAvoidMask = 0
): {
  avoidMask: number;
  sharpAlterMask: number;
  relMask: number;
  isDim7: boolean;
  isHalfDim: boolean;
  hasSharpAlts: boolean;
} {
  let relMask = 1;
  for (const iv of intervals) relMask |= 1 << normPc(iv);
  const hasMin3 = (relMask & (1 << 3)) !== 0;
  const hasMaj3 = (relMask & (1 << 4)) !== 0;
  const hasP4 = (relMask & (1 << 5)) !== 0;
  const hasDim5 = (relMask & (1 << 6)) !== 0;
  const hasP5 = (relMask & (1 << 7)) !== 0;
  const hasAug5 = (relMask & (1 << 8)) !== 0;
  const has6 = (relMask & (1 << 9)) !== 0;
  const hasMin7 = (relMask & (1 << 10)) !== 0;

  const isDim7 = hasMin3 && !hasMaj3 && hasDim5 && !hasP5 && has6 && !hasMin7;
  const isHalfDim = hasMin3 && !hasMaj3 && hasDim5 && !hasP5 && hasMin7;
  const hasSharpAlts =
    (relMask & (1 << 1)) !== 0 ||
    (hasMaj3 && hasMin3) ||
    hasAug5 ||
    (hasMaj3 && hasDim5);

  let relAvoid = 0;
  if (hasP4 && !hasMaj3 && !hasMin3) relAvoid |= (1 << 4) | (1 << 1);
  if (hasMaj3 && !hasP4) relAvoid |= 1 << 5;
  if (hasMin3 && !hasMaj3 && hasP5) relAvoid |= (1 << 8) | (1 << 1);
  if (isHalfDim) relAvoid |= (1 << 1) | (1 << 7);
  if (hasAug5) relAvoid |= 1 << 7;
  relAvoid &= ~relMask;

  // Altered dominants keep sharp outer tensions in Comp; dim7 keeps its 4 symmetric chord tones for bridging.
  let relSharp = 0;
  if (hasMaj3 && hasMin7) {
    if (relMask & (1 << 1)) relSharp |= 1 << 1;
    if (relMask & (1 << 3)) relSharp |= 1 << 3;
    if (relMask & (1 << 6)) relSharp |= 1 << 6;
    if (relMask & (1 << 8)) relSharp |= 1 << 8;
  }

  const avoidMask = (rotateMask12(relAvoid, rootPc) | (extraAvoidMask & 0xfff)) & 0xfff;
  const sharpAlterMask = rotateMask12(relSharp, rootPc) & 0xfff;
  return { avoidMask, sharpAlterMask, relMask, isDim7, isHalfDim, hasSharpAlts };
}

export const PAD_MOTION_LABEL: Record<PadMotion, string> = {
  pedal: '高位持续',
  line: '歌唱对位',
  bloom: '错拍浮入',
  block: '宽排长音',
};

/** Only called for audible slots. The C17 exporter evaluates this table at build time. */
export function resolvePadMotion(groove: GrooveModeId, profile: string | null): PadMotion {
  const outro = profile?.startsWith('out_');
  switch (groove) {
    case 'pianosong':
    case 'jazz_bossa':
      return 'line';
    case 'jazz':
      return 'block';
    case 'boombap':
    case 'lofi_halftime':
      return profile === 'C' || outro ? 'pedal' : 'bloom';
    case 'rnb':
    case 'rnb_halftime':
      if (profile === 'in_dom_hold') return 'pedal';
      return profile === 'B2' || profile === 'B' || profile === 'A3' ? 'block' : 'bloom';
    default:
      if (profile === 'A1' || profile === 'A2' || (outro && groove === 'pianosong_cinematic')) return 'pedal';
      return profile === 'B1' || profile === 'C' ? 'bloom' : 'block';
  }
}

// Delay only new attacks. Keep at least 600 ticks for slow ensemble patches, even before fills.
function bloomDelay(style: GrooveStyleBankId, lane: number, available: number): number {
  let delay = style === 'rnb' ? 240 : lane === 0 ? 0 : style === 'boombap' ? 480 : 960;
  while (delay && available - delay < 600) delay = delay > 240 ? delay / 2 : 0;
  return delay;
}

interface PadSlotPlan {
  tier: 0 | 1 | 2 | 3;
  swell: 0 | 1 | 2 | 3; // 0=normal, 1=gentle entrance, 2=crescendo buildup, 3=outro fade
  cutBeforeFill: boolean;
}

/**
 * Arranger Style x Section Pad choreography script (1:1 identical with GNU C17 `resolve_pad_slot_plan_c`).
 */
export function resolveSectionPadPlan(params: {
  style: GrooveStyleBankId;
  groove: GrooveModeId;
  profile: string | null;
  barInSec: number;
  secBars: number;
  isFinalBodySection: boolean;
  dramatic: boolean;
  barIdx: number;
  totalBars: number;
}): PadSlotPlan {
  const {
    style,
    groove,
    profile,
    barInSec,
    secBars,
    isFinalBodySection,
    dramatic,
    barIdx,
    totalBars,
  } = params;

  if (profile === null) {
    if (totalBars >= 8 && barIdx < 4) {
      return { tier: 0, swell: 0, cutBeforeFill: false };
    }
    const lastBar = barIdx === totalBars - 1;
    if (style === 'boombap') {
      return { tier: 2, swell: 0, cutBeforeFill: lastBar };
    }
    return { tier: 2, swell: lastBar ? 2 : 0, cutBeforeFill: false };
  }

  const isIntro = profile.startsWith('in_');
  const isOutro = profile.startsWith('out_');
  const lastOfSec = barInSec === secBars - 1;
  const lastTwo = barInSec >= secBars - 2;
  const secondHalf = barInSec >= 4;

  if (style === 'jazz') {
    if (isIntro || isOutro || profile === 'A1') return { tier: 0, swell: 0, cutBeforeFill: false };
    return { tier: 2, swell: 0, cutBeforeFill: false };
  }

  if (style === 'boombap') {
    if (isIntro || profile === 'A1' || profile === 'A2') {
      return { tier: 0, swell: 0, cutBeforeFill: false };
    }
    if (profile === 'C') {
      return { tier: 2, swell: barInSec === 0 ? 1 : 0, cutBeforeFill: lastOfSec };
    }
    if (isOutro) {
      if (profile === 'out_vamp_fade' && barInSec < 2) {
        return { tier: 2, swell: 3, cutBeforeFill: false };
      }
      return { tier: 0, swell: 0, cutBeforeFill: false };
    }
    return { tier: 2, swell: 0, cutBeforeFill: lastOfSec };
  }

  if (style === 'rnb') {
    if (isIntro) {
      return profile === 'in_dom_hold'
        ? { tier: 2, swell: 1, cutBeforeFill: false }
        : { tier: 0, swell: 0, cutBeforeFill: false };
    }
    if (profile === 'A1' || profile === 'A2') {
      return { tier: 0, swell: 0, cutBeforeFill: false };
    }
    if (profile === 'B1') {
      return { tier: 2, swell: barInSec === 0 ? 1 : 0, cutBeforeFill: false };
    }
    if (profile === 'C') {
      return { tier: 2, swell: lastOfSec ? 2 : 0, cutBeforeFill: false };
    }
    if (isOutro) {
      if (profile === 'out_half_strip') return { tier: 0, swell: 0, cutBeforeFill: false };
      return barInSec < 2
        ? { tier: 2, swell: 3, cutBeforeFill: false }
        : { tier: 0, swell: 0, cutBeforeFill: false };
    }
    return { tier: 3, swell: 0, cutBeforeFill: false };
  }

  if (style === 'pianosong') {
    if (isIntro) return { tier: 0, swell: 0, cutBeforeFill: false };
    if (profile === 'A1') {
      if (groove === 'pianosong_cinematic' && dramatic && lastTwo) {
        return { tier: 2, swell: 1, cutBeforeFill: false };
      }
      return { tier: 0, swell: 0, cutBeforeFill: false };
    }
    if (profile === 'A2') {
      if (isFinalBodySection) {
        return secondHalf
          ? { tier: 0, swell: 0, cutBeforeFill: false }
          : { tier: 2, swell: barInSec === 3 ? 3 : 0, cutBeforeFill: false };
      }
      if (groove === 'pianosong') {
        return { tier: 1, swell: 0, cutBeforeFill: false };
      }
      return secondHalf
        ? { tier: 2, swell: barInSec === 4 ? 1 : 0, cutBeforeFill: false }
        : { tier: 0, swell: 0, cutBeforeFill: false };
    }
    if (profile === 'B1') {
      return { tier: 2, swell: barInSec === 0 ? 1 : 0, cutBeforeFill: false };
    }
    if (profile === 'C') {
      return { tier: 2, swell: lastOfSec ? 2 : 0, cutBeforeFill: false };
    }
    if (isOutro) {
      if (profile === 'out_half_strip') return { tier: 0, swell: 0, cutBeforeFill: false };
      if (profile === 'out_vamp_pedal_fade' && barInSec >= 3) {
        return { tier: 0, swell: 0, cutBeforeFill: false };
      }
      return { tier: 2, swell: 3, cutBeforeFill: false };
    }
    return { tier: 3, swell: 0, cutBeforeFill: false };
  }

  // Pop
  if (isIntro) return { tier: 0, swell: 0, cutBeforeFill: false };
  if (profile === 'A1') {
    return !dramatic && lastTwo
      ? { tier: 2, swell: 1, cutBeforeFill: false }
      : { tier: 0, swell: 0, cutBeforeFill: false };
  }
  if (profile === 'A2') {
    return secondHalf
      ? { tier: 2, swell: barInSec === 4 ? 1 : 0, cutBeforeFill: false }
      : { tier: 0, swell: 0, cutBeforeFill: false };
  }
  if (profile === 'B1') {
    return { tier: 2, swell: barInSec === 0 ? 1 : 0, cutBeforeFill: false };
  }
  if (profile === 'C') {
    return { tier: 2, swell: lastOfSec ? 2 : 0, cutBeforeFill: false };
  }
  if (isOutro) {
    if (profile === 'out_half_strip') return { tier: 0, swell: 0, cutBeforeFill: false };
    return { tier: 2, swell: 3, cutBeforeFill: false };
  }
  return { tier: 3, swell: 0, cutBeforeFill: false };
}

interface CandidatePitch {
  midi: number;
  pc: number;
  roleScore: number; // lower is better
  isGuide: boolean;
  isEssential: boolean; // sus4 P4, sus2 M2, triad 3rd, or dim7 bridge tone
  isThird: boolean;
  isSeventh: boolean;
  isRoot: boolean;
  isChar: boolean;
}

interface RawTickPadNote {
  chordId: string;
  midi: number;
  onTick: number;
  offTick: number;
  velocity: number;
  mode: PadVoicingMode;
  motion: PadMotion;
  isPassing?: boolean;
  tieChain: number;
  releaseLead: number; // fixed articulation distance before the projected boundary
}

function isParallel58(p1: number, p2: number, n1: number, n2: number): boolean {
  const d1 = n1 - p1;
  const d2 = n2 - p2;
  if (d1 === 0 || d2 === 0) return false;
  if ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) return false;
  const iv1 = normPc(p2 - p1);
  if (iv1 !== 7 && iv1 !== 0) return false;
  return normPc(n2 - n1) === iv1;
}

// L1 publishes choreography before a note is voiced. Standalone PAD auditions
// use this same planner, including their section-less first four bars.
export function planPadBars(style: GrooveStyleBankId, groove: GrooveModeId, sections: SongSection[] | undefined,
  arc: DynamicArc | undefined, totalBars: number, enabled: boolean | undefined, simple: boolean,
  requested: 'auto' | PadProgramId | undefined, seed: number, minor: boolean) {
  const program = resolveStylePadProgram(style, groove, requested, seed, minor);
  const active = isPadActiveForArrangement(style, enabled, simple);
  let lastBody = -1;
  sections?.forEach((s, i) => { if (s.slotRef !== 'intro' && s.slotRef !== 'outro') lastBody = i; });
  let index = 0, start = 0;
  const bars = Array.from({ length: totalBars }, (_, barIdx) => {
    if (sections && index < sections.length-1 && barIdx >= start + sections[index].bars) {
      start += sections[index++].bars;
    }
    const sec = sections?.[index], profile = sec?.profile ?? null, barInSec = barIdx - start;
    const plan = resolveSectionPadPlan({ style, groove, profile, barInSec, secBars: sec?.bars ?? totalBars,
      isFinalBodySection: !!sec && index === lastBody, dramatic: arc === 'dramatic', barIdx, totalBars });
    const motion: PadMotion = program === 42 ? 'line' : resolvePadMotion(groove, profile);
    return Object.freeze({ ...plan, tier: active ? plan.tier : 0, motion, barInSec, lastBar: !!sec && barInSec === sec.bars - 1 });
  });
  return Object.freeze({ program, active, bars: Object.freeze(bars) });
}

/** L1 reserves absolute cuts for a drop, an ensemble rest or a section fill.
 * A held slot may span several bars. All cuts use straight ticks at 480 PPQN. */
export function planPadCutTick(ch: ChordEvent, beforeFill: boolean,
  barAt: (index: number) => { rhythmRest: boolean; fill: number }) {
  const start = ticks(ch.timing?.scoreStart ?? ch.beatStart);
  const end = start + ticks(ch.timing?.scoreDuration ?? ch.durationBeats);
  const first = Math.floor(start / 1920);
  if (ch.directive?.drum === 'drum_drop') return first * 1920 + 1320;
  for (let b = first; b * 1920 < end; ++b) {
    if (start >= b * 1920 + 1392) continue;
    const bar = barAt(b);
    if (bar.rhythmRest) return b * 1920 + 1380;
    if (beforeFill && bar.fill === 2) return b * 1920 + 1404;
  }
  return 0;
}

interface PadOptions {
  arrangement?: ArrangementPlan;
  padPlan?: ReturnType<typeof planPadBars>;
  chords: ChordEvent[];
  pianoNotes: PianoNoteEvent[];
  bassNotes: BassNoteEvent[];
  sections?: SongSection[];
  arc?: DynamicArc;
  isMinor?: boolean;
  fillKinds?: readonly number[];
  stopTimeBars?: Set<number>;
  avoidMasks?: readonly number[];
  style: GrooveStyleBankId;
  groove: GrooveModeId;
  keyRootPc: number;
  padEnabled?: boolean;
  simpleTexture?: boolean;
  requestedProgram?: 'auto' | PadProgramId;
  seed: number;
  totalBeats: number;
}

interface PadPerformance {
  padNotes: PadNoteEvent[];
  padCcEvents: PadCcEvent[];
  padProgram: PadProgramId;
  padModeLabel: string;
  activePadEnabled: boolean;
}

export interface PadScore {
  notes: readonly RawTickPadNote[];
  expression: readonly PadExpressionPoint[];
  padProgram: PadProgramId;
  padModeLabel: string;
  totalBeats: number;
}

const ticks = (beat: number) => Math.round(beat * MIDI_PPQN);
// Limit extensions of an existing voice, not the duration of a written slot.
export const PAD_MAX_TIE_TICKS = 16 * MIDI_PPQN;
type TimedKey = Pick<PianoNoteEvent, 'startBeat' | 'durationBeats' | 'midi'>;

// Gesture heads and late-added passing lines each run in onset order.
// Walk runs independently so a sustained note remains visible across a seam.
// The standalone fixture also accepts an unsorted input.
function intervalReader<T extends TimedKey>(keys: readonly T[]) {
  const runs: { next: number; end: number }[] = [];
  for (let i = 0; i < keys.length; ++i) {
    if (!i || keys[i].startBeat < keys[i-1].startBeat) runs.push({ next: i, end: i });
    runs[runs.length-1].end++;
  }
  return function* overlap(start: number, end: number) {
    for (const run of runs) {
      while (run.next < run.end) {
        const n = keys[run.next];
        if (ticks(n.startBeat + n.durationBeats) > start + 24) break;
        ++run.next;
      }
      for (let j = run.next; j < run.end; ++j) {
        const n = keys[j];
        const on = ticks(n.startBeat);
        if (on >= end - 24) break;
        const off = ticks(n.startBeat + n.durationBeats);
        if (off > start + 24) yield { n, on, off };
      }
    }
  };
}

/** L2. Publish only finalized notes. A held voice or a possible passing step
 * can delay publication of a suffix of the previous block, never edit it
 * after it has been handed to the caller. All times are straight ticks.
 * A streaming caller supplies a fresh read-only window before each block. */
export function* writePadBlocks(params: PadOptions, blockBars: BlockBars = 4,
  pull?: () => { pianoNotes: readonly PianoNoteEvent[]; bassNotes: readonly BassNoteEvent[] }) {
  const {
    chords,
    pianoNotes,
    bassNotes,
    sections,
    arc = 'progressive',
    isMinor = false,
    fillKinds,
    stopTimeBars,
    avoidMasks,
    style,
    groove,
    keyRootPc,
    padEnabled,
    simpleTexture = false,
    requestedProgram,
    seed,
    totalBeats,
  } = params;

  const totalBars = Math.max(1, Math.ceil(totalBeats / 4));
  const { program: padProgram, active, bars } = params.arrangement?.pad ?? params.padPlan ??
    planPadBars(style, groove, sections, arc, totalBars, padEnabled, simpleTexture, requestedProgram, seed, isMinor);

  if (!active || chords.length === 0) {
    return {
      totalBeats,
      padProgram,
      padModeLabel: simpleTexture
        ? '简洁档留白'
        : padEnabled === false
          ? '本曲未编入 / 关闭'
          : style === 'jazz'
            ? '爵士原声留白'
            : '静默',
    };
  }

  const spec = PAD_PROGRAM_CATALOG[padProgram] ?? PAD_PROGRAM_CATALOG[89];
  const totalEndTick = Math.round(totalBeats * MIDI_PPQN);
  const minAttackTicks = padProgram === 42 ? 240 : 600;

  let bassAt = intervalReader(pull ? [] : bassNotes);
  let compAt = intervalReader(pull ? [] : pianoNotes);
  const rawNotes: RawTickPadNote[] = [];
  const expression = createPadExpressionWriter();
  const usedMotions = new Set<PadMotion>();

  let prevVoices: number[] = [];
  let prevLaneIdx: number[] = [];
  let prevSectionIdx = -1;
  let prevWasDom = false;
  let prevDomRoot = -1;
  let prevDom7Midi = -1;
  let prevDom3Midi = -1;
  let prevBassMidi = 0;
  let lastCello = -1;
  let prevPassMask = 0;
  let prevPassTick = 0;
  let canTieFromPrev = false;

  const resetLanes = () => {
    prevVoices = [];
    prevLaneIdx = [];
    canTieFromPrev = false;
    prevDom7Midi = -1;
    prevDom3Midi = -1;
    prevPassMask = 0;
  };

  // Short chords and button tails carry the whole grip or release it together.
  const canExtendGrip = (end: number) => prevLaneIdx.every(idx => end - rawNotes[idx].onTick <= PAD_MAX_TIE_TICKS);

  const ranges = params.arrangement ? phraseBlocks(params.arrangement, blockBars)
    : [{ firstBar: 0, endBar: totalBars, firstSlot: 0, endSlot: chords.length }];
  for (const range of ranges) {
    if (pull) {
      const window = pull();
      bassAt = intervalReader(window.bassNotes);
      compAt = intervalReader(window.pianoNotes);
    }
    for (let i = range.firstSlot; i < range.endSlot; ++i) writeSlot(i);
    // Preserve attack order when the oldest of the three voices is tied.
    // A final hold can occupy a block without a new written chord.
    const flush = range.endBar === totalBars || !prevLaneIdx.length
      ? rawNotes.length : Math.min(...prevLaneIdx);
    const notes = rawNotes.splice(0, flush);
    prevLaneIdx = prevLaneIdx.map(idx => idx - flush);
    yield { ...range, notes, expression: expression.take() };
  }

  function writeSlot(i: number) {
    const ch = chords[i];
    // A cut releases the fingers, but the last sounding Bass/Cello interval
    // still matters for the next arrival. A silent slot clears that memory.
    const prevCello = lastCello;
    lastCello = -1;
    const entryTick = Math.round(ch.beatStart * MIDI_PPQN);
    const stopTick = Math.min(totalEndTick, Math.round((ch.beatStart + ch.durationBeats) * MIDI_PPQN));
    const scoreStartTick = Math.round((ch.timing?.scoreStart ?? ch.beatStart) * MIDI_PPQN);
    const scoreDurTick = Math.round((ch.timing?.scoreDuration ?? ch.durationBeats) * MIDI_PPQN);
    if (stopTick - entryTick < 120) {
      resetLanes();
      return;
    }

    const barIdx = Math.max(0, Math.min(totalBars - 1, Math.floor(scoreStartTick / 1920)));

    if (ch.directive?.hold === 2) {
      const tailEnd = stopTick - 48;
      if (canTieFromPrev && prevLaneIdx.length > 0 && tailEnd - entryTick >= 240 && canExtendGrip(tailEnd)) {
        for (const idx of prevLaneIdx) {
          rawNotes[idx].offTick = tailEnd;
          rawNotes[idx].releaseLead = 48;
        }
        expression.tail(entryTick, tailEnd);
      }
      resetLanes();
      return;
    }

    const plan = bars[barIdx];
    const { barInSec, motion } = plan;
    if (plan.tier === 0) {
      resetLanes();
      return;
    }

    const hardCutTick = params.arrangement?.slots[i].padCutTick ??
      planPadCutTick(ch, plan.cutBeforeFill, b => ({
        rhythmRest: !!stopTimeBars?.has(b + 1), fill: fillKinds?.[b] ?? 0,
      }));
    const isHardCut = hardCutTick > 0 && hardCutTick < stopTick;
    const releaseTick = isHardCut ? hardCutTick : Math.max(entryTick + 120, stopTick - 36);
    const releaseLead = isHardCut ? 0 : 36;
    if (releaseTick - entryTick < 120) {
      resetLanes();
      return;
    }

    // 1. Authoritative H44 harmony contract & 3-layer tonal context for this chord slot.
    const rootPc = normPc(ch.rootPc);
    const bassPc = normPc(ch.bassPc);
    const tctx = ch.tonalContext;
    const envLayer = tctx ? activeEnvLayer(tctx) : undefined;
    const activeTon = tctx ? activeTonicization(tctx) : undefined;
    const domainPc = envLayer ? envLayer.tonicPc : normPc(ch.tonalDomainPc ?? keyRootPc);
    const domainScaleMask = envLayer
      ? envLayer.scaleMask12
      : rotateMask12(isMinor ? 0x5ad : 0xab5, domainPc);
    const extraAvoid = params.arrangement?.slots[i].avoidMask ?? avoidMasks?.[i] ?? 0;
    const { avoidMask, sharpAlterMask, relMask, isDim7, isHalfDim, hasSharpAlts } =
      computePadAvoidMask(rootPc, ch.intervals, extraAvoid);

    const chordAbsMask = rotateMask12(relMask, rootPc);
    // Strict H44 chordScaleMask: every non-declared extension MUST lie inside this scale!
    const scaleMask = ch.chordScaleIntervals
      ? rotateMask12(ch.chordScaleIntervals & 0xfff, rootPc)
      : (chordAbsMask | domainScaleMask) & 0xfff;
    // Local borrowing restricts attacks and ties. On the written Aeolian bVII
    // the line can still pass through its own mode (the original H44 cadence).
    const absScaleMask = tctx?.localBorrow ? scaleMask & chordAbsMask : scaleMask;
    const aeolianVII = ch.harmonyStep === 1 && envLayer?.mode === 'aeolian' &&
      normPc(rootPc - domainPc) === 10 && scaleMask === domainScaleMask;
    const passScale = aeolianVII ? scaleMask : absScaleMask;
    // Characteristic non-diatonic color tones of modal interchange / tonicization (e.g. iv b6, bVI b6, bVII b7, V/vi leading tone).
    const charMask = (chordAbsMask & ~domainScaleMask & ~sharpAlterMask & ~avoidMask) & 0xfff;

    const hasMin3 = (relMask & (1 << 3)) !== 0;
    const hasMaj3 = (relMask & (1 << 4)) !== 0;
    const hasP4 = (relMask & (1 << 5)) !== 0;
    const hasDim5 = (relMask & (1 << 6)) !== 0;
    const hasP5 = (relMask & (1 << 7)) !== 0;
    const hasAug5 = (relMask & (1 << 8)) !== 0;
    const has6 = (relMask & (1 << 9)) !== 0;
    const hasMin7 = (relMask & (1 << 10)) !== 0;
    const hasMaj7 = (relMask & (1 << 11)) !== 0;
    const isSus4 = hasP4 && !hasMaj3 && !hasMin3;
    const isSus2 = !hasP4 && !hasMaj3 && !hasMin3 && (relMask & (1 << 2)) !== 0;
    const isDom7 = hasMaj3 && hasMin7;
    const isTonicizationDom = !!activeTon && (activeTon.phase === 'dom_v' || activeTon.phase === 'sub_v');
    const isDeceptiveDom = tctx?.localColor === 'special_dominant';
    const isLocalBorrow = !!tctx?.localBorrow;
    const isDomFunc = isDom7 || isTonicizationDom || ch.tsdFunction === 'D' || !!ch.mustResolve;
    const isEffectiveDom = (isDom7 && !isDeceptiveDom) || isTonicizationDom;
    const isSlashMaj3 = bassPc !== rootPc && normPc(bassPc - rootPc) === 4;
    const isBorrowedColor = tctx
      ? (isLocalBorrow || isDeceptiveDom || tctx.localColor === 'tritone_sub_home' || !!activeTon)
      : (ch.category === 'modal_interchange' || ch.category === 'secondary_dominant');

    // 2. Straight Bass and sustained Comp restrict candidate notes.
    let bassActive = false;
    let bassFirstMidi = 0;
    let bassMaxMidi = 0;
    let bassB9Mask = 0;
    let bassPcMask = 0;
    for (const { n: b } of bassAt(entryTick, releaseTick)) {
      bassActive = true;
      if (!bassFirstMidi) bassFirstMidi = b.midi;
      if (b.midi > bassMaxMidi) bassMaxMidi = b.midi;
      bassPcMask |= 1 << normPc(b.midi);
      bassB9Mask |= 1 << normPc(b.midi + 1);
    }

    let compRhLo = 0;
    let compRhHi = 0;
    const cello = padProgram === 42;
    const passTick = scoreStartTick + scoreDurTick - (cello ? 480 : 960);
    let compBlocked = 0;
    let passBlocked = 0;
    let compRhTop = 0;
    for (const { n: p, on, off } of compAt(entryTick, releaseTick)) {
      const pDur = off - on;
      const rh = p.hand === 'RH';
      // Ignore brief graces and <0.35-beat passing ornaments so a 16th passing note never evicts a 4-beat guide tone.
      if (rh && (pDur < 168 || ((p.compFlags ?? 0) & COMP_GRACE) !== 0)) {
        continue;
      }
      if (p.midi >= 36 && p.midi <= 99) {
        const conflict = compConflictKeys(p.midi, rh);
        compBlocked |= conflict;
        // A left-hand wave that ended earlier cannot clash with a late passing step.
        if (off > passTick + 24) passBlocked |= conflict;
        if (rh) {
          if (p.midi < 68) compRhLo |= 1 << (p.midi - 36);
          else compRhHi |= 1 << (p.midi - 68);
          if (p.midi > compRhTop) compRhTop = p.midi;
        }
      }
    }

    // Filter once before scoring. No harmonic preference can buy back a conflicting pitch.
    const allowedPcs = (chordAbsMask | absScaleMask) & ~(avoidMask | sharpAlterMask | bassB9Mask);
    const pitchBlocked = (m: number) =>
      !(allowedPcs & (1 << normPc(m))) || !!(compBlocked & padKey(m));
    const lo = cello ? (bassActive ? 53 : 43) : Math.max(55, bassMaxMidi + 10);
    const hi = cello && !bassActive ? 55 : spec.ceilingMidi;
    // 3. Harmonic Rhythm Filtering: ONLY truly short (< 2 beats) decorative chords hold-through or step aside.
    // Full 2-beat passing_chromatic / dim7 chords now run through the linear voice-leading solver (zero mid-chorus holes!).
    if (scoreDurTick < 960 && canTieFromPrev && prevSectionIdx === ch.cycleIndex && prevVoices.length > 0) {
      prevPassMask = 0;
      let cleanToHold = true;
      for (let p = 0; p < prevVoices.length; p++) {
        const m = prevVoices[p];
        const pc = normPc(m);
        if (m < lo || m > hi || !(absScaleMask & (1 << pc)) || pitchBlocked(m)) {
          cleanToHold = false;
          break;
        }
        if (!(chordAbsMask & (1 << pc))) {
          const adj = (1 << normPc(pc + 11)) | (1 << normPc(pc + 1));
          if (chordAbsMask & adj) {
            cleanToHold = false;
            break;
          }
        }
      }
      if (cleanToHold && canExtendGrip(releaseTick)) {
        if (cello && bassFirstMidi) lastCello = prevVoices[0];
        for (let p = 0; p < prevLaneIdx.length; p++) {
          const idx = prevLaneIdx[p];
          if (idx >= 0 && rawNotes[idx]) {
            rawNotes[idx].offTick = releaseTick;
            rawNotes[idx].releaseLead = releaseLead;
          }
        }
        if (isHardCut) resetLanes();
      } else {
        resetLanes();
      }
      prevWasDom = isEffectiveDom;
      prevDomRoot = rootPc;
      if (bassFirstMidi) prevBassMidi = bassFirstMidi;
      return;
    }

    if (releaseTick - entryTick < minAttackTicks) {
      resetLanes();
      prevWasDom = isEffectiveDom;
      prevDomRoot = rootPc;
      if (bassFirstMidi) prevBassMidi = bassFirstMidi;
      return;
    }

    // 4. Archetype-aware chord-tone extraction strictly bounded by H44 absScaleMask.
    // In 7#9 / alt the minor-third pitch class is the altered ninth, never the guide third.
    const thirdIv = hasMaj3 ? 4 : hasMin3 ? 3 : hasP4 ? 5 : 2;
    const seventhIv = hasMin7 ? 10 : hasMaj7 ? 11 : has6 ? 9 : -1;
    const fifthIv = hasP5 && !hasAug5 ? 7 : -1;

    const thirdPc = normPc(rootPc + thirdIv);
    const seventhPc = seventhIv >= 0 ? normPc(rootPc + seventhIv) : -1;
    const fifthPc = fifthIv >= 0 ? normPc(rootPc + fifthIv) : -1;
    const dim5Pc = hasDim5 ? normPc(rootPc + 6) : -1;
    const ninthCandPc = normPc(rootPc + 2);
    const eleventhCandPc = normPc(rootPc + 5);
    const thirteenthCandPc = normPc(rootPc + 9);

    // STRICT H44 contract fidelity: natural 9th ONLY if in absScaleMask (eliminates minor V7 / Phrygian iii7 outside-scale 9ths!).
    // On +0 local borrows, stay faithful to declared chord tones (avoid inventing undeclared 9th/11th extensions).
    const ninthInScale = (absScaleMask & (1 << ninthCandPc)) !== 0;
    const allowNinth =
      ninthInScale &&
      !hasSharpAlts &&
      !isDim7 &&
      !isHalfDim &&
      !(avoidMask & (1 << ninthCandPc)) &&
      ((relMask & (1 << 2)) !== 0 || (!isLocalBorrow && (hasMin7 || hasMaj7 || has6)));
    const ninthPc = allowNinth ? ninthCandPc : -1;

    // On Phrygian minor (no scale 9th) or m11, natural 11th in scale is a gorgeous modal anchor.
    const allowEleventh =
      hasMin3 &&
      !hasMaj3 &&
      !isDim7 &&
      ((absScaleMask & (1 << eleventhCandPc)) !== 0) &&
      !(avoidMask & (1 << eleventhCandPc)) &&
      ((relMask & (1 << 5)) !== 0 || (!isLocalBorrow && !ninthInScale));
    const eleventhPc = allowEleventh ? eleventhCandPc : -1;

    // Explicit declared 13th on clean dominants (e.g. backdoor bVII13) if inside H44 scale.
    const allowThirteenth =
      isDom7 &&
      !hasSharpAlts &&
      (relMask & (1 << 9)) !== 0 &&
      ((absScaleMask & (1 << thirteenthCandPc)) !== 0) &&
      !(avoidMask & (1 << thirteenthCandPc));
    const thirteenthPc = allowThirteenth ? thirteenthCandPc : -1;

    const domainFifthPc = normPc(domainPc + 7);
    const guideTargetPc = ch.compGuide ? normPc(rootPc + (ch.compGuide & 0x0f)) : -1;
    const isDomResolutionTarget =
      Boolean(tctx?.arrival) ||
      (prevWasDom &&
        prevDomRoot >= 0 &&
        (normPc(prevDomRoot - rootPc) === 7 || normPc(prevDomRoot - rootPc) === 1));
    const isFinalCadenceSlot = i === chords.length - 1 || (plan.lastBar && ch.tsdFunction === 'T');

    const solvedVoices: number[] = [];
    let mode: PadVoicingMode = 'silent';

    if (motion === 'pedal') {
      // Hold a real MIDI pitch, revalidating it against the new harmony and rendered parts every slot.
      mode = 'halo_line';
      const prev = canTieFromPrev && prevSectionIdx === ch.cycleIndex ? prevVoices[0] : -1;
      const center = Math.min(hi - 1, style === 'boombap' ? 64 : 68);
      let best = -1;
      let bestScore = 999999;
      for (let m = lo; m <= hi; m++) {
        const pc = normPc(m);
        const bit = 1 << pc;
        if (pitchBlocked(m)) continue;
        const anchor = pc === domainFifthPc || pc === domainPc;
        if (!(chordAbsMask & bit)) {
          if (!anchor && m !== prev) continue;
          if (chordAbsMask & ((1 << normPc(pc - 1)) | (1 << normPc(pc + 1)))) continue;
        }
        let sc = Math.abs(m - center) * 5;
        if (prev >= 0) sc += m === prev ? -64 : Math.abs(m - prev) * 5;
        if (anchor) sc -= pc === domainFifthPc ? 36 : 30;
        if (isSlashMaj3 && pc === bassPc) sc += 50;
        if (isBorrowedColor && (charMask & bit)) sc -= isLocalBorrow ? 54 : 44;
        // A safe written suspension takes precedence over keeping a common anchor.
        if ((isSus4 || isSus2) && pc === thirdPc) sc -= 256;
        if (sc < bestScore) { best = m; bestScore = sc; }
      }
      if (best >= 0) solvedVoices.push(best);
    } else if (motion === 'line') {
      // Solo cello and Bossa responses share a counterpoint solver but have different registers.
      mode = cello ? 'cello_counter' : 'halo_line';
      const refMidi =
        prevVoices.length > 0 && prevVoices[0] >= lo - 5 && prevVoices[0] <= hi + 5
          ? prevVoices[0]
          : cello ? (bassActive ? 58 : 48) : 64;
      const bassStep = bassActive && bassFirstMidi && prevBassMidi ? bassFirstMidi - prevBassMidi : 0;

      const candPcs: Array<{ pc: number; baseBonus: number }> = [];
      const addPc = (pc: number, baseBonus: number) => {
        if (pc < 0) return;
        if (!(allowedPcs & (1 << pc))) return;
        if (candPcs.some((c) => c.pc === pc)) return;
        let bonus = baseBonus;
        if (isBorrowedColor && (charMask & (1 << pc))) bonus -= 22;
        candPcs.push({ pc, baseBonus: bonus });
      };

      if (cello && !bassActive) {
        addPc(bassPc, -26);
        addPc(fifthPc, -10);
        addPc(thirdPc, -4);
        if (isHalfDim) addPc(dim5Pc, -8);
        addPc(rootPc, -6);
      } else {
        // Tenor counterpoint: prefer 3rd/6th/10th intervals & characteristic tones; strictly avoid Bass octave doubling & parallel 5/8.
        if (isSus4) {
          if (thirdPc !== bassPc) addPc(thirdPc, -28); // P4
          if (seventhPc >= 0 && seventhPc !== bassPc) addPc(seventhPc, -18);
          if (fifthPc >= 0 && fifthPc !== bassPc) addPc(fifthPc, -12);
        } else if (isDim7) {
          for (const iv of [0, 3, 6, 9]) {
            const dpc = normPc(rootPc + iv);
            if (dpc !== bassPc) addPc(dpc, -16);
          }
        } else if (isHalfDim) {
          if (thirdPc !== bassPc) addPc(thirdPc, -24);
          if (dim5Pc >= 0 && dim5Pc !== bassPc) addPc(dim5Pc, -22);
          if (seventhPc >= 0 && seventhPc !== bassPc) addPc(seventhPc, -18);
        } else if (isSlashMaj3) {
          if (fifthPc >= 0 && fifthPc !== bassPc) addPc(fifthPc, -22);
          if (rootPc !== bassPc) addPc(rootPc, -20);
          if (seventhPc >= 0 && seventhPc !== bassPc) addPc(seventhPc, -18);
          if (ninthPc >= 0 && ninthPc !== bassPc) addPc(ninthPc, -12);
        } else {
          if (thirdPc !== bassPc) addPc(thirdPc, -24);
          if (seventhPc >= 0 && seventhPc !== bassPc) addPc(seventhPc, -20);
          if (fifthPc >= 0 && fifthPc !== bassPc) addPc(fifthPc, -14);
          if (ninthPc >= 0 && ninthPc !== bassPc) addPc(ninthPc, -8);
          if (eleventhPc >= 0 && eleventhPc !== bassPc) addPc(eleventhPc, -8);
        }
        // Only allow Bass pitch-class octave as last-resort escape (or final cadence tonic closure).
        addPc(rootPc, isFinalCadenceSlot && rootPc === bassPc ? 8 : 42);
      }

      let bestMidi = -1;
      let bestScore = 999999;
      for (const c of candPcs) {
        for (let m = lo; m <= hi; m++) {
          if (normPc(m) !== c.pc) continue;
          if (pitchBlocked(m)) continue;
          let sc = c.baseBonus;
          const dist = Math.abs(m - refMidi);
          sc += dist * 4;
          if (dist >= 7) sc += (dist - 5) * 14;
          if (prevVoices.length > 0 && m === prevVoices[0]) sc -= 10;
          if (bassActive && bassFirstMidi) {
            if (cello && prevCello >= 0 && isParallel58(prevBassMidi, prevCello, bassFirstMidi, m)) continue;
            if (normPc(m) === normPc(bassFirstMidi) && !isFinalCadenceSlot) sc += 48;
            if (prevVoices.length > 0 && prevBassMidi > 0) {
              if (!cello && isParallel58(prevBassMidi, prevVoices[0], bassFirstMidi, m)) sc += 65;
              const celloStep = m - prevVoices[0];
              if (bassStep !== 0 && celloStep !== 0) {
                if ((bassStep > 0 && celloStep < 0) || (bassStep < 0 && celloStep > 0)) sc -= 14;
              }
            }
          }
          if (isDomResolutionTarget) {
            if (prevDom7Midi >= 0 && prevDom7Midi - m >= 1 && prevDom7Midi - m <= 2) sc -= 28;
            if (prevDom3Midi >= 0 && m - prevDom3Midi === 1) sc -= 24;
          }
          if (guideTargetPc >= 0 && c.pc === guideTargetPc) sc -= 24;
          if (bitHas(compRhLo, compRhHi, m)) sc += 12;
          if (sc < bestScore || (sc === bestScore && m < bestMidi)) {
            bestScore = sc;
            bestMidi = m;
          }
        }
      }
      if (bestMidi >= 0) {
        solvedVoices.push(bestMidi);
      }
    } else {
      // ENSEMBLE PAD / STRINGS / CHOIR / ORGAN
      const targetVoices = Math.min(plan.tier, spec.maxVoices, isDim7 ? 2 : 3) as 1 | 2 | 3;
      const lowCenter = hi === 67 ? 57 : 58;
      const highCenter = hi === 67 ? 64 : hi === 69 ? 65 : 67;

      const pcEntries: Array<{
        pc: number;
        roleScore: number;
        isGuide: boolean;
        isEssential: boolean;
        isThird: boolean;
        isSeventh: boolean;
        isRoot: boolean;
        isChar: boolean;
      }> = [];

      const addRolePc = (
        pc: number,
        roleScore: number,
        isGuide: boolean,
        isEssential: boolean,
        isThird: boolean,
        isSeventh: boolean,
        isRoot: boolean
      ) => {
        if (pc < 0) return;
        if (pcEntries.some((e) => e.pc === pc)) return;
        if (!(allowedPcs & (1 << pc))) return;
        const isChar = isBorrowedColor && (charMask & (1 << pc)) !== 0;
        pcEntries.push({
          pc,
          roleScore: roleScore - (isChar ? 34 : 0),
          isGuide,
          isEssential,
          isThird,
          isSeventh,
          isRoot,
          isChar,
        });
      };

      const rootPen = bassActive && (bassPcMask & (1 << rootPc)) ? 12 : -8;

      if (isDim7) {
        // Passing diminished 7th: symmetric 4 tones for smooth 0/±1 semitone linear voice-leading bridge.
        for (const iv of [0, 3, 6, 9]) {
          addRolePc(normPc(rootPc + iv), -20, true, true, iv === 3, iv === 9, iv === 0);
        }
      } else if (isSus4) {
        // Suspended 4th: P4 is non-negotiable skeleton; pair with b7 and scale-safe 9th/5th.
        addRolePc(thirdPc, -38, true, true, true, false, false);
        if (seventhPc >= 0) addRolePc(seventhPc, -24, true, false, false, true, false);
        if (ninthPc >= 0) addRolePc(ninthPc, -16, false, false, false, false, false);
        if (fifthPc >= 0) addRolePc(fifthPc, -12, false, false, false, false, false);
        addRolePc(rootPc, rootPen, false, false, false, false, true);
      } else if (isSus2) {
        addRolePc(thirdPc, -34, true, true, true, false, false); // M2
        if (fifthPc >= 0) addRolePc(fifthPc, -18, false, false, false, false, false);
        if (seventhPc >= 0) addRolePc(seventhPc, -16, true, false, false, true, false);
        addRolePc(rootPc, -8, false, false, false, false, true);
      } else if (isHalfDim) {
        // m7b5 = clean minor triad on b3 (e.g. Dm7b5 -> F - Ab - C above D bass).
        addRolePc(thirdPc, -28, true, true, true, false, false);
        if (seventhPc >= 0) addRolePc(seventhPc, -24, true, false, false, true, false);
        if (dim5Pc >= 0) addRolePc(dim5Pc, -22, true, false, false, false, false);
        if (eleventhPc >= 0) addRolePc(eleventhPc, -10, false, false, false, false, false);
        addRolePc(rootPc, rootPen, false, false, false, false, true);
      } else if (isSlashMaj3) {
        // 1st-inversion major/dominant (I/3, V7/3): Bass already states M3/leading tone -> avoid doubling M3 on top!
        if (seventhPc >= 0) addRolePc(seventhPc, -30, true, false, false, true, false);
        if (fifthPc >= 0) addRolePc(fifthPc, -24, false, false, false, false, false);
        addRolePc(rootPc, -22, false, false, false, false, true);
        if (ninthPc >= 0) addRolePc(ninthPc, -16, false, false, false, false, false);
        addRolePc(thirdPc, 24, false, false, true, false, false);
      } else if (isDomFunc) {
        // Dominant / Secondary Dominant: lock 3 + b7 tritone guide core, clean 5th / scale-safe 9th / declared 13th.
        addRolePc(thirdPc, -32, true, true, true, false, false);
        if (seventhPc >= 0) addRolePc(seventhPc, -30, true, false, false, true, false);
        if (thirteenthPc >= 0) addRolePc(thirteenthPc, -16, false, false, false, false, false);
        if (ninthPc >= 0) addRolePc(ninthPc, -14, false, false, false, false, false);
        if (fifthPc >= 0) addRolePc(fifthPc, -10, false, false, false, false, false);
        addRolePc(rootPc, rootPen, false, false, false, false, true);
      } else {
        // Standard major/minor/6th/m(maj7)/add9/madd9/maj9/m9/m11: 3rd is core identity, pair with 7th/6th or golden 5th/9th.
        const triadNeedsThird = seventhPc < 0;
        addRolePc(thirdPc, triadNeedsThird ? -36 : -30, true, triadNeedsThird, true, false, false);
        if (seventhPc >= 0) addRolePc(seventhPc, -26, true, hasMaj7 && hasMin3, false, true, false);
        if (fifthPc >= 0) addRolePc(fifthPc, -14, false, false, false, false, false);
        if (ninthPc >= 0) addRolePc(ninthPc, -12, false, false, false, false, false);
        if (eleventhPc >= 0) addRolePc(eleventhPc, -10, false, false, false, false, false);
        addRolePc(rootPc, rootPen, false, false, false, false, true);
      }

      const cands: CandidatePitch[] = [];
      for (const e of pcEntries) {
        for (let m = lo; m <= hi; m++) {
          if (normPc(m) !== e.pc) continue;
          if (pitchBlocked(m)) continue;
          let sc = e.roleScore;
          if (compRhTop >= 68 && m === compRhTop) sc += 18;
          else if (bitHas(compRhLo, compRhHi, m)) sc += 6;
          if (guideTargetPc >= 0 && e.pc === guideTargetPc) sc -= 28;
          // Moderate common-tone bonus (-18) so smooth legato never overrides guide tones or modal color.
          if (prevVoices.includes(m)) sc -= 18;
          if (isDim7 && prevVoices.length > 0) {
            let minStep = 99;
            for (const pm of prevVoices) {
              const d = Math.abs(m - pm);
              if (d < minStep) minStep = d;
            }
            if (minStep <= 1) sc -= 26;
            else if (minStep === 2) sc -= 10;
          }
          // Strong authentic/tritone-sub dominant resolution gravity (7 -> 3 down 1..2, 3 -> 1 up 1).
          if (isDomResolutionTarget) {
            if (prevDom7Midi >= 0 && e.isThird && prevDom7Midi - m >= 1 && prevDom7Midi - m <= 2) sc -= 36;
            else if (prevDom7Midi >= 0 && prevDom7Midi - m >= 1 && prevDom7Midi - m <= 2) sc -= 20;
            if (prevDom3Midi >= 0 && e.isRoot && m - prevDom3Midi === 1) sc -= 32;
          }
          cands.push({
            midi: m,
            pc: e.pc,
            roleScore: sc,
            isGuide: e.isGuide,
            isEssential: e.isEssential,
            isThird: e.isThird,
            isSeventh: e.isSeventh,
            isRoot: e.isRoot,
            isChar: e.isChar,
          });
        }
      }
      cands.sort((a, b) => a.midi - b.midi);

      const hasEssentialCandidate = cands.some((c) => c.isEssential);
      const hasGuideCandidate = cands.some((c) => c.isGuide);
      const hasCharCandidate = cands.some((c) => c.isChar);
      const prevLo = prevVoices[0] ?? lowCenter;
      const prevMid =
        prevVoices.length >= 3
          ? prevVoices[1]
          : prevVoices.length === 2
            ? Math.floor((prevVoices[0] + prevVoices[1]) / 2)
            : 62;
      const prevHi = prevVoices.at(-1) ?? highCenter;

      const dom7LeapPenalty = (midis: readonly number[]): number => {
        if (!isDomResolutionTarget || prevDom7Midi < 0) return 0;
        for (let u = 0; u < midis.length; u++) {
          const diff = prevDom7Midi - midis[u];
          if (diff >= 1 && diff <= 2) return 0;
        }
        return 52;
      };

      const topLeapPenalty = (topMidi: number): number => {
        if (prevVoices.length === 0) return 0;
        const jump = Math.abs(topMidi - prevHi);
        return jump >= 7 ? (jump - 5) * 18 : 0;
      };

      const solveN = (n: number): number[] | null => {
        if (cands.length < n) return null;
        let bestMidis: number[] | null = null;
        let bestScore = 999999;

        if (n === 1) {
          for (let a = 0; a < cands.length; a++) {
            const ca = cands[a];
            let sc = ca.roleScore + (prevVoices.length > 0 ? Math.abs(ca.midi - prevHi) * 3 : 0);
            sc += topLeapPenalty(ca.midi) + dom7LeapPenalty([ca.midi]);
            if (hasEssentialCandidate && !ca.isEssential) sc += 30;
            if (sc < bestScore) {
              bestScore = sc;
              bestMidis = [ca.midi];
            }
          }
        } else if (n === 2) {
          for (let a = 0; a < cands.length; a++) {
            const ca = cands[a];
            for (let b = a + 1; b < cands.length; b++) {
              const cb = cands[b];
              if (ca.pc === cb.pc) continue;
              const gap = cb.midi - ca.midi;
              if (gap < 3) continue;
              let sc = ca.roleScore + cb.roleScore;
              if (gap < 5) sc += 26;
              else if (gap >= 5 && gap <= 10) sc -= 8;
              else if (gap > 14) sc += (gap - 14) * 4;
              // Never allow maj7 outer clash unless top is maj7
              if (gap === 11 && !(hasMaj7 && cb.isSeventh)) sc += 24;
              // Strong chord-identity preservation
              if (hasGuideCandidate && !ca.isGuide && !cb.isGuide) sc += 75;
              if (hasEssentialCandidate && !ca.isEssential && !cb.isEssential) sc += isSus4 || isSus2 ? 90 : 45;
              if (hasCharCandidate && !ca.isChar && !cb.isChar) sc += 36;
              if (isDom7 && !isSlashMaj3 && ((ca.isThird && cb.isSeventh) || (ca.isSeventh && cb.isThird))) sc -= 20;
              sc += (Math.abs(ca.midi - lowCenter) + Math.abs(cb.midi - highCenter)) * 2;
              if (prevVoices.length > 0) {
                sc += (Math.abs(ca.midi - prevLo) + Math.abs(cb.midi - prevHi)) * 3;
                sc += topLeapPenalty(cb.midi);
                if (prevVoices.length >= 2 && isParallel58(prevLo, prevHi, ca.midi, cb.midi)) sc += 55;
              }
              sc += dom7LeapPenalty([ca.midi, cb.midi]);
              if (sc < bestScore) {
                bestScore = sc;
                bestMidis = [ca.midi, cb.midi];
              }
            }
          }
        } else {
          for (let a = 0; a < cands.length; a++) {
            const ca = cands[a];
            for (let b = a + 1; b < cands.length; b++) {
              const cb = cands[b];
              if (ca.pc === cb.pc) continue;
              const g1 = cb.midi - ca.midi;
              if (g1 < 3) continue;
              for (let c = b + 1; c < cands.length; c++) {
                const cc = cands[c];
                if (cc.pc === ca.pc || cc.pc === cb.pc) continue;
                const g2 = cc.midi - cb.midi;
                if (g2 < 3) continue;
                const span = cc.midi - ca.midi;
                if (span < 7 || span > 17) continue;
                let sc = ca.roleScore + cb.roleScore + cc.roleScore;
                if (g1 < 4) sc += 18;
                if (span < 9) sc += 16;
                if (span === 11 && !(hasMaj7 && cc.isSeventh)) sc += 24;
                if (hasGuideCandidate && !ca.isGuide && !cb.isGuide && !cc.isGuide) sc += 75;
                if (hasEssentialCandidate && !ca.isEssential && !cb.isEssential && !cc.isEssential) {
                  sc += isSus4 || isSus2 ? 90 : 45;
                }
                if (hasCharCandidate && !ca.isChar && !cb.isChar && !cc.isChar) sc += 36;
                if (
                  isDom7 &&
                  !isSlashMaj3 &&
                  (ca.isThird || cb.isThird || cc.isThird) &&
                  (ca.isSeventh || cb.isSeventh || cc.isSeventh)
                ) {
                  sc -= 18;
                }
                sc += (Math.abs(ca.midi - lowCenter) + Math.abs(cb.midi - 62) + Math.abs(cc.midi - highCenter)) * 2;
                if (prevVoices.length > 0) {
                  sc +=
                    (Math.abs(ca.midi - prevLo) +
                      Math.abs(cb.midi - prevMid) +
                      Math.abs(cc.midi - prevHi)) *
                    3;
                  sc += topLeapPenalty(cc.midi);
                  if (prevVoices.length >= 2) {
                    if (isParallel58(prevLo, prevHi, ca.midi, cc.midi)) sc += 55;
                    if (prevVoices.length >= 3) {
                      if (isParallel58(prevLo, prevMid, ca.midi, cb.midi)) sc += 45;
                      if (isParallel58(prevMid, prevHi, cb.midi, cc.midi)) sc += 45;
                    }
                  }
                }
                sc += dom7LeapPenalty([ca.midi, cb.midi, cc.midi]);
                if (sc < bestScore) {
                  bestScore = sc;
                  bestMidis = [ca.midi, cb.midi, cc.midi];
                }
              }
            }
          }
        }
        return bestMidis;
      };

      for (let n = targetVoices; n >= 1; n--) {
        const chosen = solveN(n);
        if (!chosen) continue;
        solvedVoices.push(...chosen);
        mode = n === 1 ? 'halo_line' : n === 2 ? 'guide_dyad' : 'open_triad';
        break;
      }
    }

    if (solvedVoices.length === 0) {
      resetLanes();
      prevWasDom = isEffectiveDom;
      prevDomRoot = rootPc;
      if (bassFirstMidi) prevBassMidi = bassFirstMidi;
      return;
    }

    usedMotions.add(motion);

    const energy = ch.sectionEnergy ?? 0.74;
    const energyPct = Math.max(0, Math.min(100, Math.round(energy * 100)));
    const styleTrim =
      style === 'jazz' ? -6 : style === 'boombap' ? -4 : style === 'rnb' ? -2 : 0;
    const swellBoost = plan.swell === 2 ? 5 : plan.swell === 3 ? -6 : 0;
    const velLo = padProgram === 42 ? 48 : 42;
    const velHi = padProgram === 42 ? 78 : 72;
    const baseVel = Math.max(
      velLo,
      Math.min(
        velHi,
        Math.floor((spec.baseVelocity * (84 + Math.floor((energyPct * 24) / 100))) / 100) +
          styleTrim +
          swellBoost
      )
    );

    const sameSection = canTieFromPrev && prevSectionIdx === ch.cycleIndex;
    const phraseBoundary = barInSec % 4 === 0 && scoreStartTick % 1920 === 0;
    // Wait for the actual next target before splitting the previous long note.
    // Only bridge a third by two scale steps. Never anticipate a rest or a new phrase.
    if (motion === 'line' && sameSection && !phraseBoundary && prevPassMask) {
      const source = prevVoices[0];
      const delta = solvedVoices[0] - source;
      if (Math.abs(delta) === 3 || Math.abs(delta) === 4) {
        for (let step = 2; step >= Math.abs(delta) - 2; step--) {
          const midi = source + Math.sign(delta) * step;
          if (!(prevPassMask & (1 << normPc(midi)))) continue;
          if (prevBassMidi && bassFirstMidi && isParallel58(prevBassMidi, midi, bassFirstMidi, solvedVoices[0])) continue;
          const prev = rawNotes[prevLaneIdx[0]];
          rawNotes.push({
            chordId: chords[i - 1].id, midi, onTick: prevPassTick, offTick: prev.offTick,
            velocity: Math.max(velLo, prev.velocity - 8), mode, motion, isPassing: true, tieChain: 0, releaseLead: prev.releaseLead,
          });
          prev.offTick = prevPassTick - 36;
          prev.releaseLead = 36;
          break;
        }
      }
    }
    prevPassMask = 0;
    if (motion === 'line' && scoreDurTick >= 1920 && !isHardCut && !ch.directive?.hold) {
      prevPassTick = passTick;
      if (prevPassTick - entryTick >= 960 && releaseTick - prevPassTick >= minAttackTicks) {
        for (let m = Math.max(lo, solvedVoices[0] - 2); m <= Math.min(hi, solvedVoices[0] + 2); m++) {
          const bit = 1 << normPc(m);
          if ((passScale & bit) && !((bassPcMask | avoidMask | sharpAlterMask | bassB9Mask) & bit) &&
              !(passBlocked & padKey(m))) {
            prevPassMask |= bit;
          }
        }
      }
    }

    const durTicks = releaseTick - entryTick;
    const nextLaneIdx: number[] = [];
    let anyNewAttack = false;

    for (let k = 0; k < solvedVoices.length; k++) {
      const m = solvedVoices[k];
      let tiedIdx = -1;
      if (sameSection && !phraseBoundary) {
        for (let p = 0; p < prevVoices.length; p++) {
          if (prevVoices[p] === m && prevLaneIdx[p] >= 0) {
            const prevNote = rawNotes[prevLaneIdx[p]];
            const pedal = motion === 'pedal';
            if (prevNote && prevNote.tieChain < (pedal ? 7 : 2) &&
                releaseTick - prevNote.onTick <= (pedal ? PAD_MAX_TIE_TICKS : 3840)) {
              prevNote.offTick = releaseTick;
              prevNote.releaseLead = releaseLead;
              prevNote.tieChain += 1;
              tiedIdx = prevLaneIdx[p];
              break;
            }
          }
        }
      }
      if (tiedIdx >= 0) {
        nextLaneIdx.push(tiedIdx);
      } else {
        anyNewAttack = true;
        const idx = rawNotes.length;
        rawNotes.push({
          chordId: ch.id,
          midi: m,
          onTick: entryTick + (motion === 'bloom' ? bloomDelay(style, k, durTicks) : 0),
          offTick: releaseTick, releaseLead,
          velocity: baseVel,
          mode,
          motion,
          tieChain: 0,
        });
        nextLaneIdx.push(idx);
      }
    }

    const curve = padCurve(plan.swell, ch.directive?.hold === 1, !sameSection, anyNewAttack, isHardCut, style === 'jazz');
    expression.write(entryTick, durTicks, curve, energyPct, isHardCut);

    if (cello && bassFirstMidi) lastCello = solvedVoices[0];
    if (isHardCut) {
      resetLanes();
    } else {
      prevVoices = solvedVoices;
      prevLaneIdx = nextLaneIdx;
      prevSectionIdx = ch.cycleIndex;
      canTieFromPrev = true;
      prevDom7Midi = isEffectiveDom && seventhPc >= 0 ? (solvedVoices.find((m) => normPc(m) === seventhPc) ?? -1) : -1;
      prevDom3Midi = isEffectiveDom && !isSus4 ? (solvedVoices.find((m) => normPc(m) === thirdPc) ?? -1) : -1;
    }
    prevWasDom = isEffectiveDom;
    prevDomRoot = rootPc;
    prevBassMidi = bassActive ? bassFirstMidi : 0;
  }

  const padModeLabel = [...usedMotions].map(m => PAD_MOTION_LABEL[m]).join(' · ') || '静默';
  return { padProgram, padModeLabel, totalBeats };
}

/** Workbench collector for audition and MIDI export. */
export function createPadCollector() {
  const notes: RawTickPadNote[] = [];
  const expression: PadExpressionPoint[] = [];
  return {
    append(block: { notes: RawTickPadNote[]; expression: PadExpressionPoint[] }) {
      notes.push(...block.notes);
      expression.push(...block.expression);
    },
    finish(summary: Omit<PadScore, 'notes' | 'expression'>): PadScore {
      return { ...summary, notes, expression };
    },
  };
}

export function generatePadScore(params: PadOptions, blockBars: BlockBars = 4): PadScore {
  const blocks = writePadBlocks(params, blockBars);
  const collector = createPadCollector();
  let step = blocks.next();
  while (!step.done) {
    collector.append(step.value);
    step = blocks.next();
  }
  return collector.finish(step.value);
}

/** L3 only projects the written attacks and expression. An early release is
 * a finger lift before a boundary, never a separate swung subdivision.
 * The safety pass may shorten a tail, but cannot select a replacement pitch. */
export function performPadScore(score: PadScore, project: (beat: number) => number,
  bass: readonly BassNoteEvent[], piano: readonly PianoNoteEvent[], tempoBpm?: number): PadPerformance {
  const { totalBeats, padProgram, padModeLabel } = score;
  const at = (tick: number) => ticks(project(tick / MIDI_PPQN));
  const converted: PadNoteEvent[] = [];
  const bassAt = intervalReader(bass);
  const compAt = intervalReader(piano);
  const minGate = padProgram === 42 ? 240 : 600;
  for (const [idx, n] of score.notes.entries()) {
    const on = at(n.onTick);
    let off = n.releaseLead ? at(n.offTick + n.releaseLead) - n.releaseLead : n.offTick;
    for (const { n: b, on: from } of bassAt(on, off)) {
      const gap = n.midi - b.midi;
      if ((padProgram !== 42 && gap < 10) || (padProgram === 42 && n.midi < 53) || normPc(gap) === 1)
        off = Math.min(off, from - 6);
    }
    for (const { n: p, on: from, off: to } of compAt(on, off)) {
      const rh = p.hand === 'RH';
      if (rh && (to - from < 168 || ((p.compFlags ?? 0) & COMP_GRACE))) continue;
      if (compConflictKeys(p.midi, rh) & padKey(n.midi)) off = Math.min(off, from - 6);
    }
    if (off - on < minGate) continue;
    converted.push({ id: `pad-${idx}`, chordId: n.chordId, midi: n.midi,
      startBeat: on / MIDI_PPQN, durationBeats: (off - on) / MIDI_PPQN,
      velocity: n.velocity, mode: n.mode, motion: n.motion, isPassing: n.isPassing });
  }
  const padNotes = closeNoteGates(converted, n => n.midi, totalBeats, 1, tempoBpm);
  const padCcEvents = score.expression.map(({ tick, value }) => ({ beat: at(tick) / MIDI_PPQN, cc: 11, value }));
  return { padNotes, padCcEvents, padProgram, padModeLabel, activePadEnabled: padNotes.length > 0 };
}

/** Standalone callers supply a single, already aligned time base. */
export function generatePadTrack(params: PadOptions): PadPerformance {
  return performPadScore(generatePadScore(params), beat => beat, params.bassNotes, params.pianoNotes);
}
