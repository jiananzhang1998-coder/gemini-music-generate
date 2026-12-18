import { arrangementRng } from './songAssembler';
import type { BarDirective, ChordEvent, GeneratorConfig, GrooveModeId, GrooveStyleBankId, SectionBarIntent, SongSection } from './types';
import { selectBassFill, type BassFillId } from './bassPattern';
import type { BarFillKind, GrooveDrumKitSpec } from './corpus100';
import { deterministicHash, type PlannedDrumFillV2 } from './drumPerformer';

// L3a receives a completed L2 bar. Preserve the independent seam draw so
// changes to the form, harmony and drum variation streams cannot move a stop.
export const SPLIT_DROP_PERCENT: Readonly<Record<GrooveStyleBankId, number>> = {
  boombap: 35, jazz: 0, rnb: 35, pop: 35, pianosong: 0,
};

export function directSectionBar(config: GeneratorConfig, style: GrooveStyleBankId,
  section: SongSection, local: number, split: boolean): BarDirective {
  const intent = section.directives[local];
  const end = local + 1 === section.bars;
  const bridgeBar = end && split && section.seam === 'buildup';
  let drum = intent.drum;
  if (bridgeBar && config.drumsEnabled !== false && drum !== 'tacet' && drum !== 'fill_in' && SPLIT_DROP_PERCENT[style]) {
    const draw = arrangementRng(config.seed ^ Math.imul(section.cycleIndex + 1, 0x9e3779b9) ^ 0x5345414d);
    draw();
    if (draw() < SPLIT_DROP_PERCENT[style] / 100) drum = 'drum_drop';
  }

  const full = drum === 'groove' || drum === 'drive';
  const build = drum === 'drive' || (drum === 'stripped' && (section.slotRef === 'intro' || section.slotRef === 'C'));
  const fill = drum === 'fill_in' || (end && build) ? 2 : full && local % 4 === 3 ? 1 : 0;
  return { ...intent, drum, fill, ...(bridgeBar && { bridgeBar }) };
}

export function soloComp(drumsEnabled: boolean, section?: SongSection, authoredSolo = false) {
  return authoredSolo || (!drumsEnabled && section?.slotRef !== 'intro' && section?.slotRef !== 'outro');
}

// Only half-time Rhodes carries its answer into an advancing C-section cadence.
export function answerLength(config: GeneratorConfig, section: SongSection): 2 | 4 {
  return config.groove === 'lofi_halftime' && section.slotRef === 'C' &&
    section.seam === 'buildup' && config.drumsEnabled !== false ? 4 : 2;
}

// The order is shared by the TS draw, the generated C17 rows and the audit.
// Conditional gestures (drop, entry and taper) have dedicated score windows.
export const ENSEMBLE_CUES = [
  'stop_time_break', 'drum_climb', 'micro_breath', 'bass_spotlight', 'harmonic_swell',
  'steady_pocket', 'drum_push', 'drum_conversation', 'piano_turnaround',
  'band_stop_drop', 'quiet_taper', 'gear_shift_entry',
] as const;
export type EnsembleCue = typeof ENSEMBLE_CUES[number];
type PhraseCue = Exclude<EnsembleCue, 'band_stop_drop' | 'quiet_taper' | 'gear_shift_entry'>;
type Weights = Partial<Record<PhraseCue, number>> & Partial<Record<Exclude<EnsembleCue, PhraseCue>, never>>;

// Two rows per Groove: internal four-bar answers, then section cadences.
// A 12-bar blues has two internal answers. Its third phrase closes the section.
export const PHRASE_WEIGHTS: Readonly<Record<GrooveModeId, readonly [Weights, Weights]>> = {
  boombap: [
    { steady_pocket: 30, micro_breath: 30, bass_spotlight: 25, drum_push: 15 },
    { stop_time_break: 12, drum_climb: 52, drum_push: 36 },
  ],
  lofi_halftime: [
    { steady_pocket: 35, micro_breath: 30, bass_spotlight: 20, drum_push: 15 },
    { drum_climb: 45, harmonic_swell: 25, drum_push: 30 },
  ],
  jazz: [
    { steady_pocket: 25, micro_breath: 10, bass_spotlight: 25, drum_conversation: 40 },
    { steady_pocket: 10, bass_spotlight: 15, drum_conversation: 75 },
  ],
  jazz_bossa: [
    { steady_pocket: 40, micro_breath: 10, bass_spotlight: 20, drum_conversation: 30 },
    { steady_pocket: 15, harmonic_swell: 15, drum_conversation: 70 },
  ],
  rnb: [
    { steady_pocket: 20, micro_breath: 30, bass_spotlight: 35, drum_push: 15 },
    { stop_time_break: 20, drum_climb: 50, drum_push: 30 },
  ],
  rnb_halftime: [
    { steady_pocket: 35, harmonic_swell: 25, bass_spotlight: 25, micro_breath: 15 },
    { harmonic_swell: 45, drum_climb: 30, drum_push: 25 },
  ],
  pop: [
    { steady_pocket: 20, micro_breath: 25, bass_spotlight: 25, drum_push: 30 },
    { stop_time_break: 15, drum_climb: 55, drum_push: 30 },
  ],
  pop_16th_ballad: [
    { steady_pocket: 25, micro_breath: 20, bass_spotlight: 25, harmonic_swell: 30 },
    { stop_time_break: 12, harmonic_swell: 30, drum_climb: 38, drum_push: 20 },
  ],
  // In active Cantabile phrases the piano sings the answer. Quiet sections
  // and tapers already supply the rest bars before we draw from this pool.
  pianosong: [
    { piano_turnaround: 100 },
    { piano_turnaround: 100 },
  ],
  pianosong_cinematic: [
    { bass_spotlight: 15, piano_turnaround: 85 },
    { harmonic_swell: 40, piano_turnaround: 30, drum_climb: 30 },
  ],
};

export interface PhraseWindow {
  readonly sameRoot: boolean;
  readonly resolving: boolean;
  // The section owns the draw slot. The optional player only owns its sound.
  readonly padSlot: boolean;
  readonly padTier: number;
  readonly bassCandidate?: BassFillId;
}

export interface BandContext {
  drum?: BarDirective['drum'];
  nextDrum?: BarDirective['drum'];
  entry?: boolean;
  nextEntry?: boolean;
  nextIsOutro?: boolean;
  energy?: number;
  sectionEnd?: boolean;
  phrase?: PhraseWindow;
}

function drawPhrase(groove: GrooveModeId, end: boolean, window: PhraseWindow, climb: boolean, hash: number): EnsembleCue {
  const pool = PHRASE_WEIGHTS[groove][end ? 1 : 0];
  const weight = (cue: EnsembleCue) => {
    const base = pool[cue] ?? 0;
    if (!base || (cue === 'bass_spotlight' && !window.bassCandidate) ||
        (cue === 'harmonic_swell' && !window.padSlot) ||
        ((cue === 'drum_climb' || cue === 'stop_time_break') && !climb)) return 0;
    const favor = window.resolving
      ? cue === 'drum_climb' || cue === 'drum_conversation' || cue === 'harmonic_swell'
      : window.sameRoot && (cue === 'steady_pocket' || cue === 'micro_breath');
    return favor ? base * 2 : base;
  };
  let total = 0;
  for (const cue of ENSEMBLE_CUES) total += weight(cue);
  if (!total) throw new Error('No playable phrase for ' + groove);
  let roll = hash % total;
  for (const cue of ENSEMBLE_CUES) if ((roll -= weight(cue)) < 0) return cue;
  throw new Error('Invalid ensemble cue weights');
}

// A zero tier leaves the phrase alone. Only the user's drum-fill switch
// hands an otherwise playable answer to Bass without an ensemble draw.
export type EnsembleRequest = BarFillKind | 'bass_only';

// L3a chooses the ensemble before L3b expands the masks. An isolated template
// has explicit fill tiers but no song sections or phrase-level orchestration.
export function planEnsembleCue(kit: GrooveDrumKitSpec, bar: number, kind: EnsembleRequest,
  seed: number, sparse: boolean, ctx: BandContext) {
  const { groove } = kit;
  const { drum, nextDrum, phrase } = ctx;
  const piano = groove === 'pianosong' || groove === 'pianosong_cinematic';
  const jazz = groove === 'jazz' || groove === 'jazz_bossa';
  const entry = drum === 'fill_in';
  const h = deterministicHash(seed, bar, 23), variant = deterministicHash(seed, bar, 37);
  function plan(intent: EnsembleCue, mode: PlannedDrumFillV2['mode'], cutStep: number, variation: number) {
    // A muted swell leaves the other players' written space intact. In
    // particular, it must not license new drum ornaments or a second draw.
    const drumOrnaments = intent === 'steady_pocket' || intent === 'gear_shift_entry';
    const drumFill: PlannedDrumFillV2 = Object.freeze({ mode, variation, cutStep, bandStop: intent === 'stop_time_break' });
    const cue = intent === 'harmonic_swell' && !phrase?.padTier ? 'steady_pocket' : intent;
    return { cue, drumOrnaments, drumFill, bassFill: intent === 'bass_spotlight' ? phrase?.bassCandidate : undefined };
  }
  if (drum === 'drum_drop') return plan('band_stop_drop', 'stop_drop', 8, deterministicHash(seed, bar, 11) % 4);
  if (drum !== 'tacet' && !entry && (nextDrum === 'tacet' || (ctx.nextIsOutro && nextDrum === 'stripped')))
    return plan('quiet_taper', 'quiet_taper', 16, 0);
  if (kind === 0 || kind === 'bass_only') {
    const cue = kind === 'bass_only' && phrase?.bassCandidate && h % 3 !== 2 ? 'bass_spotlight' :
      ctx.entry && drum !== 'tacet' ? 'gear_shift_entry' : 'steady_pocket';
    return plan(cue, 'none', 16, 0);
  }
  if (entry && nextDrum === 'stripped' && !piano)
    return plan('gear_shift_entry', 'light_pickup', 12, sparse ? 0 : deterministicHash(seed, bar, 17) % 3);
  const big = kind === 2 && !entry && nextDrum !== 'stripped';
  const climb = big && (!piano || nextDrum === 'drive' || nextDrum === 'groove' || !!ctx.nextEntry);
  let cue: EnsembleCue = piano ? 'piano_turnaround' : jazz ? 'drum_conversation' : 'drum_push';
  if (!sparse && phrase && !entry) {
    cue = drawPhrase(groove, !!ctx.sectionEnd, phrase, climb, h);
  } else if (!sparse) {
    if (piano) {
      if (groove === 'pianosong_cinematic' && kind === 2 &&
          (nextDrum === 'drive' || nextDrum === 'groove' || ctx.nextEntry)) cue = 'drum_climb';
    } else if (kind === 1 && !ctx.sectionEnd && !entry && h % 100 < 38) cue = 'micro_breath';
    else if (big && !jazz && h % 100 < 12) cue = 'stop_time_break';
    else if (big && h % 100 < 64) cue = 'drum_climb';
  }
  switch (cue) {
    case 'bass_spotlight': case 'harmonic_swell': case 'steady_pocket': return plan(cue, 'none', 16, 0);
    case 'micro_breath': return plan(cue, 'micro_tail', 14, variant % 4);
    case 'stop_time_break': return plan(cue, 'phrase_1beat', 12, variant % 3);
    case 'drum_climb': {
      if (piano) return plan(cue, 'section_2beat', 8, 1);
      const rnb = groove === 'rnb' || groove === 'rnb_halftime';
      const late = (rnb && kit.program === 40) ||
        ((rnb || groove === 'boombap' || groove === 'lofi_halftime') && (variant & 4) !== 0);
      return plan(cue, 'section_2beat', late ? 10 : 8, variant % 4);
    }
    case 'drum_push': case 'drum_conversation': case 'piano_turnaround':
      return plan(cue, 'phrase_1beat', 12, sparse || piano ? 0 : variant % 5);
    default: throw new Error('Invalid phrase draw: ' + cue);
  }
}

export function phraseWindow(config: GeneratorConfig, dir: BarDirective, nextDir: SectionBarIntent | undefined,
  last: ChordEvent, next: ChordEvent | undefined, grid: { solo: number; pulse: number }, padTier: number): PhraseWindow {
  const eligible = !!next && config.drumsEnabled !== false && last.durationBeats === 4 &&
    (dir.drum === 'groove' || dir.drum === 'drive') && dir.parts?.bass === 'full' &&
    nextDir?.parts?.bass !== 'off' && nextDir?.drum !== 'tacet' && nextDir?.drum !== 'fill_in' &&
    last.bassPc === last.rootPc && next.bassPc !== last.bassPc && !last.tonalContext?.localBorrow;
  return {
    sameRoot: next?.rootPc === last.rootPc,
    resolving: (last.tsdFunction === 'D' && !!last.mustResolve) || (last.appliedLength ?? 0) >= 2,
    padSlot: !!dir.parts?.pad.tier,
    padTier,
    bassCandidate: eligible ? selectBassFill(config.groove, config.seed, last.bar, grid) : undefined,
  };
}
