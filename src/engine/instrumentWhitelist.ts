/**
 * ============================================================================
 * L1 Instrument Whitelist & Track Timbre Dispatch (1:1 C17-mirrorable)
 * ============================================================================
 * Single source of truth in L1 (Arranger) for ALL accompaniment track timbres:
 *   - Comp (Ch2)  : GM128 keyboard whitelist & resolved program
 *   - Bass (Ch3)  : GM128 bass whitelist, physical profile & CC74 cutoff
 *   - Drum (Ch9)  : GM128 kit whitelist, resolved program & KitTimbreFamily
 *   - PAD  (Ch4)  : GM128 pad/strings/choir/organ/cello whitelist, capability
 *                   descriptor & channel CC profile
 *
 * L3 performers (Drum / Bass / Comp / PAD) NEVER own timbre selection or
 * program pools; they consume the frozen `ArrangementInstruments` record
 * dispatched by L1 (`ArrangementPlan.instruments`).
 */
import { arrangementContract, drumProgram, getGrooveDrumKit, GROOVE_MODE_META, type GrooveDrumKitSpec } from './corpus100';
import { classifyKitTimbre, type KitTimbreFamily } from './drumPerformer';
import type {
  BassProgramId,
  BassStyleTimbre,
  GeneratorConfig,
  GrooveContract,
  GrooveModeId,
  GrooveStyleBankId,
  PadProgramId,
  TrackInstrumentWhitelist,
} from './types';

// Keep the caller's arrays editable without changing a plan already in use.
function frozenPool<T extends number>(pool: readonly T[]): readonly T[] {
  return Object.isFrozen(pool) ? pool : Object.freeze([...pool]);
}

export function snapshotInstrumentWhitelist(input: TrackInstrumentWhitelist): TrackInstrumentWhitelist {
  return Object.freeze({
    ...(input.comp && { comp: frozenPool(input.comp) }),
    ...(input.bass && { bass: frozenPool(input.bass) }),
    ...(input.drum && { drum: frozenPool(input.drum) }),
    ...(input.pad && { pad: frozenPool(input.pad) }),
  });
}

/* ============================================================================
 * 1. Comp (Ch2) Whitelist
 * ========================================================================== */

export const GROOVE_COMP_WHITELIST: Readonly<Record<GrooveModeId, readonly number[]>> = {
  boombap: [4, 0, 5],
  lofi_halftime: [4, 0, 5],
  jazz: [0, 4],
  jazz_bossa: [0, 4],
  rnb: [4, 5, 0],
  rnb_halftime: [5, 4, 0],
  pop: [0, 4, 5],
  pop_16th_ballad: [0, 4, 5],
  pianosong: [0],
  pianosong_cinematic: [0, 4],
};

export interface ResolvedCompInstrument {
  readonly program: number;
  readonly whitelist: readonly number[];
}

/** The GrooveContract default is valid only while it belongs to the L1 pool. */
export function defaultCompProgram(groove: GrooveModeId, preferred?: number): number {
  const pool = GROOVE_COMP_WHITELIST[groove];
  return preferred !== undefined && pool.includes(preferred) ? preferred : pool[0];
}

/* ============================================================================
 * 2. Bass (Ch3) Catalog & Whitelist
 * ========================================================================== */

export interface BassInstrumentSpec {
  readonly program: BassProgramId;
  readonly timbre: BassStyleTimbre;
  readonly name: string;
  readonly enName: string;
  readonly defaultBaseVelocity: number;
  readonly cc74Cutoff: number;
}

export const BASS_PROGRAM_ORDER: readonly BassProgramId[] = [32, 33, 34, 35, 38];

export const BASS_INSTRUMENT_CATALOG: Readonly<Record<BassProgramId, BassInstrumentSpec>> = {
  32: {
    program: 32,
    timbre: 'upright_acoustic',
    name: '原声贝斯 (Acoustic Bass)',
    enName: 'Acoustic Bass',
    defaultBaseVelocity: 78,
    cc74Cutoff: 74,
  },
  33: {
    program: 33,
    timbre: 'finger_electric',
    name: '指弹电贝斯 (Electric Bass Finger)',
    enName: 'Electric Bass (Finger)',
    defaultBaseVelocity: 84,
    cc74Cutoff: 74,
  },
  34: {
    program: 34,
    timbre: 'pick_electric',
    name: '拨片电贝斯 (Electric Bass Pick)',
    enName: 'Electric Bass (Pick)',
    defaultBaseVelocity: 86,
    cc74Cutoff: 78,
  },
  35: {
    program: 35,
    timbre: 'fretless',
    name: '无品贝斯 (Fretless Bass)',
    enName: 'Fretless Bass',
    defaultBaseVelocity: 82,
    cc74Cutoff: 68,
  },
  38: {
    program: 38,
    timbre: 'sub_sine',
    name: '亚低音合成贝斯 (Synth Bass 1)',
    enName: 'Synth Bass 1',
    defaultBaseVelocity: 78,
    cc74Cutoff: 48,
  },
};

export interface BassStyleProfileSpec {
  timbre: BassStyleTimbre;
  gmProgram: BassProgramId;
  baseVelocity: number;
  pianosongPolicy: 'always' | 'off_auto' | 'climax_only' | 'pre_chorus_up';
  label: string;
}

export const BASS_STYLE_PROFILES: Record<GrooveModeId, BassStyleProfileSpec> = {
  boombap: {
    timbre: 'finger_electric',
    gmProgram: 33,
    baseVelocity: 82,
    pianosongPolicy: 'always',
    label: 'Boom Bap 0/7/10 锁底鼓低音',
  },
  lofi_halftime: {
    timbre: 'sub_sine',
    gmProgram: 38,
    baseVelocity: 78,
    pianosongPolicy: 'always',
    label: 'Halftime 亚低音延留 + 14 导音',
  },
  jazz: {
    timbre: 'upright_acoustic',
    gmProgram: 32,
    baseVelocity: 80,
    pianosongPolicy: 'always',
    label: '4-Feel Walking Bass (-3t 推进)',
  },
  jazz_bossa: {
    timbre: 'upright_acoustic',
    gmProgram: 32,
    baseVelocity: 76,
    pianosongPolicy: 'always',
    label: '2-Feel Brush 原声低音 · 1/3 呼吸与4拍级进过渡',
  },
  rnb: {
    timbre: 'finger_electric',
    gmProgram: 33,
    baseVelocity: 85,
    pianosongPolicy: 'always',
    label: 'Neo-Soul 指弹 · 根音锁底鼓，低声部轻答',
  },
  rnb_halftime: {
    timbre: 'fretless',
    gmProgram: 35,
    baseVelocity: 82,
    pianosongPolicy: 'always',
    label: 'Slow-Jam 无品贝斯 · 长音与句尾滑行',
  },
  pop: {
    timbre: 'finger_electric',
    gmProgram: 33,
    baseVelocity: 86,
    pianosongPolicy: 'always',
    label: '指弹电贝斯 · 根五脉冲与句尾级进',
  },
  pop_16th_ballad: {
    timbre: 'finger_electric',
    gmProgram: 33,
    baseVelocity: 82,
    pianosongPolicy: 'always',
    label: '指弹电贝斯 · 抒情长音与级进过渡',
  },
  pianosong: {
    timbre: 'upright_acoustic',
    gmProgram: 32,
    baseVelocity: 74,
    pianosongPolicy: 'off_auto',
    label: '原声拨弦贝斯 · 轻柔低音脉冲',
  },
  pianosong_cinematic: {
    timbre: 'finger_electric',
    gmProgram: 33,
    baseVelocity: 80,
    pianosongPolicy: 'pre_chorus_up',
    label: '影视电贝斯 · 低音托底与换和弦过渡',
  },
};

/** Per-groove Bass GM128 whitelist; index 0 is the canonical default for each groove. */
export const GROOVE_BASS_WHITELIST: Readonly<Record<GrooveModeId, readonly BassProgramId[]>> = {
  boombap: [33, 32, 38],
  lofi_halftime: [38, 33, 32],
  jazz: [32],
  jazz_bossa: [32, 35],
  rnb: [33, 35, 38],
  rnb_halftime: [35, 38, 33],
  pop: [33, 34, 38, 32],
  pop_16th_ballad: [33, 35, 32],
  pianosong: [32, 35, 33],
  pianosong_cinematic: [33, 32, 35],
};

export function bassBrightness(timbre: BassStyleTimbre): number {
  return timbre === 'fretless' ? 68 : timbre === 'sub_sine' ? 48 : timbre === 'pick_electric' ? 78 : 74;
}

export interface ResolvedBassInstrument {
  readonly program: BassProgramId;
  readonly timbre: BassStyleTimbre;
  readonly baseVelocity: number;
  readonly cc74Cutoff: number;
  readonly registerMidi: readonly [number, number];
  readonly pianosongPolicy: BassStyleProfileSpec['pianosongPolicy'];
  readonly whitelist: readonly BassProgramId[];
}

export function resolveBassInstrument(
  groove: GrooveModeId,
  requested?: 'auto' | BassProgramId,
  registerMidi: readonly [number, number] = [33, 47],
  customWhitelist?: readonly BassProgramId[]
): ResolvedBassInstrument {
  const defaultWhitelist = GROOVE_BASS_WHITELIST[groove] ?? GROOVE_BASS_WHITELIST.boombap;
  const whitelist = customWhitelist?.length ? customWhitelist : defaultWhitelist;
  const styleProfile = BASS_STYLE_PROFILES[groove] ?? BASS_STYLE_PROFILES.boombap;
  const program: BassProgramId =
    requested && requested !== 'auto'
      ? requested
      : whitelist[0] ?? styleProfile.gmProgram;
  const spec = BASS_INSTRUMENT_CATALOG[program] ?? BASS_INSTRUMENT_CATALOG[33];
  const isCanonicalDefault = program === styleProfile.gmProgram;
  return Object.freeze({
    program: spec.program,
    timbre: spec.timbre,
    baseVelocity: isCanonicalDefault ? styleProfile.baseVelocity : spec.defaultBaseVelocity,
    cc74Cutoff: spec.cc74Cutoff,
    registerMidi: Object.freeze([registerMidi[0], registerMidi[1]] as const),
    pianosongPolicy: styleProfile.pianosongPolicy,
    whitelist: frozenPool(whitelist),
  });
}

/* ============================================================================
 * 3. Drum (Ch9) Whitelist & Dispatch
 * ========================================================================== */

export interface ResolvedDrumInstrument {
  readonly program: number;
  readonly kitCode: string;
  readonly timbreFamily: KitTimbreFamily;
  readonly whitelist: readonly number[];
}

export function getDrumInstrumentWhitelist(kit: GrooveDrumKitSpec): readonly number[] {
  return kit.id === 13 ? [24, 16] : [kit.program];
}

export function resolveDrumInstrument(
  kit: GrooveDrumKitSpec,
  requested?: 'auto' | number,
  popBKitProgram?: 16 | 24,
  customWhitelist?: readonly number[]
): ResolvedDrumInstrument {
  const whitelist = customWhitelist?.length ? customWhitelist : getDrumInstrumentWhitelist(kit);
  let program: number;
  if (typeof requested === 'number' && Number.isFinite(requested)) {
    program = requested & 0x7f;
  } else if (customWhitelist?.length) {
    program = customWhitelist[0] & 0x7f;
  } else {
    program = drumProgram(kit, popBKitProgram);
  }
  return Object.freeze({
    program,
    kitCode: kit.code,
    timbreFamily: classifyKitTimbre(kit, program),
    whitelist: frozenPool(whitelist),
  });
}

/* ============================================================================
 * 4. PAD (Ch4) Catalog, Physical Capabilities & Whitelist
 * ========================================================================== */

export type PadInstrumentFamily = 'organ' | 'cello' | 'strings' | 'choir' | 'synth';

export interface PadProgramSpec {
  readonly program: PadProgramId;
  readonly family: PadInstrumentFamily;
  readonly name: string;
  readonly enName: string;
  readonly maxVoices: 1 | 2 | 3;
  readonly ceilingMidi: number;
  readonly cc7Volume: number;
  readonly cc72Release: number;
  readonly cc74Cutoff: number;
  readonly cc91Reverb: number;
  readonly cc93Chorus: number;
  readonly baseVelocity: number;
  /** True for monophonic melodic line instruments (e.g., Cello PC 42) vs polyphonic beds. */
  readonly soloLine: boolean;
  /** Minimum playable attack/gate length in 480-PPQN ticks before safety pruning. */
  readonly minAttackTicks: number;
  /** Dynamic velocity floor/ceiling for L3 voicing. */
  readonly velRange: readonly [number, number];
}

/** 15 curated native GM128 (Bank 0) Pad / Strings / Choir / Organ / Cello programs.
 * Level-matched on GM2 / SF2 / SAM5504 concave volume curves so sustained PAD sits smoothly
 * behind Comp & future Lead (~-9..-14 dB below Comp for band pads, ~-7.5..-9.5 dB for solo Cello). */
export const PAD_PROGRAM_ORDER: readonly PadProgramId[] = [
  16, 42, 48, 49, 50, 51, 52, 53, 88, 89, 90, 91, 92, 94, 95,
];

function padSpec(
  raw: Omit<PadProgramSpec, 'soloLine' | 'minAttackTicks' | 'velRange'>
): PadProgramSpec {
  const soloLine = raw.family === 'cello';
  return Object.freeze({
    ...raw,
    soloLine,
    minAttackTicks: soloLine ? 240 : 600,
    velRange: Object.freeze(soloLine ? ([48, 78] as const) : ([42, 72] as const)),
  });
}

export const PAD_PROGRAM_CATALOG: Readonly<Record<PadProgramId, PadProgramSpec>> = {
  16: padSpec({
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
  }),
  42: padSpec({
    program: 42,
    family: 'cello',
    name: '大提琴 (Cello)',
    enName: 'Cello',
    maxVoices: 1,
    ceilingMidi: 64,
    cc7Volume: 84,
    cc72Release: 74,
    cc74Cutoff: 70,
    cc91Reverb: 42,
    cc93Chorus: 0,
    baseVelocity: 68,
  }),
  48: padSpec({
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
  }),
  49: padSpec({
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
  }),
  50: padSpec({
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
  }),
  51: padSpec({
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
  }),
  52: padSpec({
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
  }),
  53: padSpec({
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
  }),
  88: padSpec({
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
  }),
  89: padSpec({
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
  }),
  90: padSpec({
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
  }),
  91: padSpec({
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
  }),
  92: padSpec({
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
  }),
  94: padSpec({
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
  }),
  95: padSpec({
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
  }),
};

/** L1 Groove x [major, minor] PAD instrument whitelist (mirrored 1:1 in GNU C17). */
export const GROOVE_PAD_WHITELIST: Readonly<
  Record<GrooveModeId, readonly [readonly PadProgramId[], readonly PadProgramId[]]>
> = {
  boombap: [
    [89, 94],
    [89, 92, 53],
  ],
  lofi_halftime: [
    [89, 94, 53],
    [92, 53, 89, 94],
  ],
  jazz: [[16], [16]],
  jazz_bossa: [[49], [49]],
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

export function resolveStylePadProgram(
  _style: GrooveStyleBankId,
  groove: GrooveModeId,
  requested: 'auto' | PadProgramId | undefined,
  seed: number,
  isMinor = false,
  customWhitelist?: readonly PadProgramId[]
): PadProgramId {
  if (requested && requested !== 'auto') return requested;
  const whitelist = customWhitelist?.length
    ? customWhitelist
    : GROOVE_PAD_WHITELIST[groove][isMinor ? 1 : 0];
  const mixed = ((seed >>> 0) ^ 0x50414434) >>> 0;
  return whitelist[mixed % whitelist.length];
}

export function resolvePadChannelCc(
  program: PadProgramId,
  style: GrooveStyleBankId
): Readonly<{ cc7: number; cc72: number; cc74: number; cc91: number; cc93: number }> {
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
  return Object.freeze({
    cc7,
    cc72: spec.cc72Release,
    cc74,
    cc91: spec.cc91Reverb,
    cc93: spec.cc93Chorus,
  });
}

export interface ResolvedPadInstrument {
  readonly program: PadProgramId;
  readonly spec: PadProgramSpec;
  readonly cc: Readonly<{ cc7: number; cc72: number; cc74: number; cc91: number; cc93: number }>;
  readonly whitelist: readonly PadProgramId[];
}

export function resolvePadInstrument(
  style: GrooveStyleBankId,
  groove: GrooveModeId,
  requested: 'auto' | PadProgramId | undefined,
  seed: number,
  isMinor = false,
  customWhitelist?: readonly PadProgramId[]
): ResolvedPadInstrument {
  const whitelist = customWhitelist?.length
    ? customWhitelist
    : GROOVE_PAD_WHITELIST[groove][isMinor ? 1 : 0];
  const program = resolveStylePadProgram(style, groove, requested, seed, isMinor, whitelist);
  const spec = PAD_PROGRAM_CATALOG[program] ?? PAD_PROGRAM_CATALOG[89];
  return Object.freeze({
    program,
    spec,
    cc: resolvePadChannelCc(program, style),
    whitelist: frozenPool(whitelist),
  });
}

/* ============================================================================
 * 5. Unified L1 Arrangement Instrument Dispatch
 * ========================================================================== */

export interface ArrangementInstruments {
  readonly comp: ResolvedCompInstrument;
  readonly bass: ResolvedBassInstrument;
  readonly drum: ResolvedDrumInstrument;
  readonly pad: ResolvedPadInstrument;
}

export function getGrooveInstrumentWhitelist(
  groove: GrooveModeId,
  kit: GrooveDrumKitSpec,
  minor: boolean
): Required<TrackInstrumentWhitelist> {
  return Object.freeze({
    comp: frozenPool(GROOVE_COMP_WHITELIST[groove]),
    bass: frozenPool(GROOVE_BASS_WHITELIST[groove]),
    drum: frozenPool(getDrumInstrumentWhitelist(kit)),
    pad: frozenPool(GROOVE_PAD_WHITELIST[groove][minor ? 1 : 0]),
  });
}

/**
 * L1 Arranger single entry point for resolving all four accompaniment track
 * instruments from the curated GM128 whitelists (or explicit host/L1 overrides).
 * L3 performers consume this frozen record and never decide timbres themselves.
 */
export function resolveArrangementInstruments(
  config: Pick<
    GeneratorConfig,
    'groove' | 'seed' | 'pianoProgram' | 'bassProgram' | 'drumProgram' | 'popBKitProgram' | 'padProgram' | 'instrumentWhitelist'
  >,
  style: GrooveStyleBankId,
  kit: GrooveDrumKitSpec,
  contract: Pick<GrooveContract, 'pianoProgram' | 'bassRegisterMidi'>,
  minor: boolean
): ArrangementInstruments {
  const wl = config.instrumentWhitelist;
  const compWhitelist = wl?.comp?.length ? wl.comp : GROOVE_COMP_WHITELIST[config.groove];
  const compProgram =
    typeof config.pianoProgram === 'number' && Number.isFinite(config.pianoProgram)
      ? config.pianoProgram & 0x7f
      : wl?.comp?.length
        ? wl.comp[0] & 0x7f
        : defaultCompProgram(config.groove, contract.pianoProgram);

  return Object.freeze({
    comp: Object.freeze({ program: compProgram, whitelist: frozenPool(compWhitelist) }),
    bass: resolveBassInstrument(config.groove, config.bassProgram, contract.bassRegisterMidi, wl?.bass),
    drum: resolveDrumInstrument(kit, config.drumProgram, config.popBKitProgram, wl?.drum),
    pad: resolvePadInstrument(style, config.groove, config.padProgram, config.seed, minor, wl?.pad),
  });
}

/** L1b resolves the band from song inputs alone, before L2 writes any chords. */
export function resolveL1Band(config: GeneratorConfig, minor: boolean) {
  const { groove, drumKitVariant = 0 } = config;
  const kit = getGrooveDrumKit(groove, drumKitVariant);
  const contract = Object.freeze(arrangementContract(groove, drumKitVariant));
  const instruments = resolveArrangementInstruments(config, GROOVE_MODE_META[groove].bankGroove, kit, contract, minor);
  return Object.freeze({ minor, kit, contract, instruments });
}

export type PlannedBand = ReturnType<typeof resolveL1Band>;
