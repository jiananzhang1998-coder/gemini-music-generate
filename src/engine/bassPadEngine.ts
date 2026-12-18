import { afeAbsoluteChordScale, afeRotateMask12 } from './kb/afeKb';
import { closeNoteGates } from './midiNotes';
import { activeTonicization } from './tonalContext';
import { phraseBlocks, type BlockBars } from './phraseBlocks';
import type { ArrangementPlan } from './arrangementPlan';
import { isSplitSeam } from './arrangementSeam';
import {
  bassFillStrokes,
  bassPattern,
  bassPatternMeta,
  bassPatternSimple,
  selectBassFill,
  kickBassPattern,
  kickBassPatternSimple,
  resolveBassPatternIndex,
  type BassFillId,
  type BassStroke,
} from './bassPattern';
import { arrangementContract, beatBit, getGrooveDrumKit, GROOVE_MODE_META, regularKickGrid } from './corpus100';
import {
  BASS_STYLE_PROFILES,
  bassBrightness,
  resolveBassInstrument,
  type BassStyleProfileSpec,
  type ResolvedBassInstrument,
} from './instrumentWhitelist';
export { BASS_STYLE_PROFILES, bassBrightness, type BassStyleProfileSpec };
import {
  BassAction,
  BassNoteEvent,
  BassStyleTimbre,
  BassTrackMode,
  ChordEvent,
  DrumKitVariantIndex,
  GrooveContract,
  GrooveModeId,
  RhythmAlignmentRole,
} from './types';

export type WarpBeatFn = (
  straightBeat: number,
  role: RhythmAlignmentRole,
  contract: GrooveContract,
  drumsEnabled: boolean,
  tempoBpm?: number
) => number;

export function bassApproachAvoidMask(
  rootPc: number,
  bassPc: number,
  intervals: readonly number[]
): number {
  let relMask = 1;
  for (const iv of intervals) relMask |= 1 << normPc(iv);
  const hasMin3 = (relMask & (1 << 3)) !== 0;
  const hasMaj3 = (relMask & (1 << 4)) !== 0;
  const hasP4 = (relMask & (1 << 5)) !== 0;
  const hasDim5 = (relMask & (1 << 6)) !== 0;
  const hasP5 = (relMask & (1 << 7)) !== 0;
  const hasAug5 = (relMask & (1 << 8)) !== 0;
  let relAvoid = 0;
  if (hasP4 && !hasMaj3 && !hasMin3) relAvoid |= (1 << 4) | (1 << 1); // sus4 avoids M3 & b2 (b9 over root)
  if (!hasMaj3 && !hasMin3 && !hasP4) relAvoid |= 1 << 5;         // sus2 avoids P4 (matches H44 avoid table)
  if (hasMaj3 && !hasP4) relAvoid |= 1 << 5;                     // maj/dom avoids P4
  if (hasMin3 && !hasMaj3 && hasP5) relAvoid |= 1 << 8;          // minor avoids b6 (m2/M7 rub against P5)
  if (hasMin3 && hasDim5 && !hasP5) relAvoid |= 1 << 1;          // m7b5 avoids b2
  let absAvoid = afeRotateMask12(relAvoid & ~relMask, rootPc);
  if (hasAug5) absAvoid |= 1 << normPc(rootPc + 7);              // b13/#5 avoids P5
  // Never land a Bass approach 1 semitone (b9 = +13/+25) below any sounding chord tone
  const absChord = afeRotateMask12(relMask, rootPc);
  absAvoid |= afeRotateMask12(absChord, 11);
  // Never block the chord's own written bassPc
  absAvoid &= ~(1 << normPc(bassPc));
  return absAvoid & 0xfff;
}

export function resolveSafeBassApproach(
  root: number,
  target: number,
  scale: number,
  answer: number,
  allowChromatic = true,
  avoidMask = 0,
  prevPitch = root,
  melodic = false
): number {
  const safeScale = scale & ~avoidMask;
  const step = target >= root ? 1 : -1;
  const distance = Math.abs(target - root);
  const isAvoid = (m: number) => (avoidMask & (1 << normPc(m))) !== 0;
  const okNeighbor = (m: number, chrom: boolean) =>
    m >= 33 && m <= 47 && m !== target && m !== prevPitch &&
    !isAvoid(m) && (chrom || (safeScale & (1 << normPc(m))) !== 0);
  // A semitone change already supplies its own leading tone. Answer on a stable chord tone
  // or a smooth neighbor without colliding with target or repeating prevPitch.
  if (distance <= 1) {
    const neighbor = root - 2 * step;
    if (distance && Math.abs(target - answer) > 3 && okNeighbor(neighbor, false)) return neighbor;
    if (answer !== target && answer !== prevPitch) return answer;
    for (const cand of [target - 2 * step, target + step, target + 2 * step, target - step]) {
      if (okNeighbor(cand, false)) return cand;
    }
    if (allowChromatic) {
      for (const cand of [target + step, target - step]) {
        if (okNeighbor(cand, true)) return cand;
      }
    }
    return answer !== target ? answer : root;
  }
  if (distance === 2) {
    const mid = root + step;
    if ((!melodic || mid !== prevPitch) && !isAvoid(mid) && (allowChromatic || (safeScale & (1 << normPc(mid))))) return mid;
    if (answer !== target && answer !== prevPitch) return answer;
    for (const cand of [target + step, target + 2 * step, target - 2 * step]) {
      if (okNeighbor(cand, false)) return cand;
    }
    return answer !== target ? answer : root;
  }
  // Only the ordinary pulse may rearticulate the preceding tone. Remember
  // that option during the first pass so a fill never re-admits it later.
  let restrike = -1;
  for (let midi = target - step; midi !== root; midi -= step) {
    if (!(safeScale & (1 << normPc(midi)))) continue;
    if (midi !== prevPitch) return midi;
    if (!melodic) restrike = midi;
  }
  if (allowChromatic && okNeighbor(target - step, true)) return target - step;
  for (const cand of [target + step, target + 2 * step, target - 2 * step]) {
    if (okNeighbor(cand, false)) return cand;
  }
  if (answer !== target && answer !== prevPitch) return answer;
  if (restrike >= 0) return restrike;
  if (root !== target && root !== prevPitch) return root;
  return answer !== target ? answer : root;
}

function createBassSubRng(seed: number): () => number {
  let s = (seed >>> 0) || 0x42415353;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normPc(pc: number): number {
  return ((pc % 12) + 12) % 12;
}

// Fit the entire M3 line before choosing the first octave. The same answer
// is used for the previous chord's approach, even when a window is tacet.
export function lineBassMidi(chords: readonly ChordEvent[], idx: number, lo: number, hi: number): number | undefined {
  // Fit both roots of a domain pivot before either is voiced. B2 → C2
  // and B1 → C2 share pitch classes but only the latter keeps the step.
  const from = chords[idx]?.bassPivot ? idx : idx - 1;
  if (chords[from]?.bassPivot && chords[from + 1]) {
    const a = chords[from].bassPc, b = chords[from + 1].bassPc;
    const step = normPc(b - a + 6) - 6;
    const low = lo + normPc((step > 0 ? a : b) - lo);
    if (low + Math.abs(step) <= hi) {
      const start = step < 0 ? low - step : low;
      return idx === from ? start : start + step;
    }
  }
  for (let middle = Math.max(1, idx - 1); middle <= idx + 1 && middle + 1 < chords.length; ++middle) {
    const dir = chords[middle].bassDirection;
    if (!dir) continue;
    const a = chords[middle - 1].bassPc, b = chords[middle].bassPc, c = chords[middle + 1].bassPc;
    const first = normPc((b - a) * dir), second = normPc((c - b) * dir);
    if (first < 1 || first > 2 || second < 1 || second > 2) continue;
    const span = first + second;
    const low = dir > 0 ? lo : lo + span;
    const start = low + normPc(a - low);
    if (start > hi || start + dir * span > hi) continue;
    return start + dir * (idx < middle ? 0 : idx === middle ? first : span);
  }
}

function clampBassMidi(pc: number, minMidi: number, maxMidi: number, refMidi?: number): number {
  const targetPc = normPc(pc);
  let best = -1;
  let bestScore = 9999;
  const center = refMidi ?? Math.min(41, minMidi + 5);
  for (let m = minMidi; m <= maxMidi; m++) {
    if (normPc(m) !== targetPc) continue;
    const upperPenalty = m >= 48 ? 8 : 0;
    const score = Math.abs(m - center) + upperPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = m;
    }
  }
  if (best >= 0) return best;
  let m = 36 + targetPc;
  while (m < minMidi) m += 12;
  while (m > maxMidi) m -= 12;
  return m;
}

// Compatibility for template auditions and callers with no arrangement plan.
// Assembled songs already have a single L1b decision in directive.parts.bass.
export function shouldEnableBassForChord(
  groove: GrooveModeId,
  bassMode: BassTrackMode,
  cycleIndex: number,
  totalCycles: number,
  drumsEnabled: boolean,
  barNumber = 1,
  barEnergy = 0.78,
  totalBars = 8,
  authoredForm = false
): boolean {
  if (bassMode === 'off') return false;
  if (bassMode === 'on') return true;

  const policy = BASS_STYLE_PROFILES[groove]?.pianosongPolicy ?? 'always';
  if (policy === 'always') return true;
  if (policy === 'off_auto') return false; // piano_cantabile keeps pure solo piano in auto mode
  if (authoredForm && policy === 'pre_chorus_up') return totalBars < 12 || barNumber > 4 || barEnergy >= 0.6;
  if (!drumsEnabled) return false;
  if (policy === 'climax_only') {
    return totalCycles >= 3 ? cycleIndex === totalCycles - 2 || cycleIndex === 2 : cycleIndex >= 1;
  }
  // piano_cinematic: in long forms (12/32 bars), keep first 4 bars silent when energy < 0.6
  if (totalBars >= 12 && barNumber <= 4 && barEnergy < 0.6) {
    return false;
  }
  return cycleIndex >= 1 || totalCycles === 1;
}

// Place a fifth above the written bass, folding it down if it exceeds the register.
function chordToneAbove(rootPc: number, interval: number, above: number, ceiling: number): number {
  const pitch = above + normPc(rootPc + interval - above);
  return pitch <= ceiling ? pitch : pitch - 12;
}

// Place a scale- and avoid-safe chord color (3rd, 6th, b7, etc.) cleanly inside [lo, hi].
function pickChordColorMidi(
  rootPc: number,
  iv: number,
  refMidi: number,
  lo: number,
  hi: number,
  mask: number,
  fallback: number
): number {
  const pc = normPc(rootPc + iv);
  if (!(mask & (1 << pc))) return fallback;
  let up = refMidi + normPc(pc - refMidi);
  if (up === refMidi) up += 12;
  if (up >= lo && up <= hi) return up;
  const down = up - 12;
  if (down >= lo && down <= hi) return down;
  return fallback;
}

// A major seventh directly below the sounding root is an avoid tone. The
// diatonic sixth keeps the colour step above the fifth in a major-key fill.
export const BASS_COLOR_INTERVALS = { sixth: [9, 8, 10], b7: [10, 11], melodicSeventh: [10, 9] } as const;

// Only a written octave accent can leave the anchor register. Its longest
// articulation is the detached quarter used by the 1-5-8 piano bass line.
export const BASS_OCTAVE_ACCENT = { ceiling: 52, gate: 0.92 } as const;

// Balance incoming leap against distance to the next bass, penalizing leaps > 7st and exact repeats.
function walkingTone(pc: number, previous: number, target: number, low: number): number {
  let pitch = low + normPc(pc - low);
  let bestCost = Infinity;
  for (let candidate = pitch; candidate <= 55; candidate += 12) {
    const inLeap = Math.abs(candidate - previous);
    const outLeap = Math.abs(candidate - target);
    const cost = inLeap * 2 + outLeap + (inLeap > 7 ? (inLeap - 7) * 4 : 0) +
      (candidate === previous ? 14 : 0) + (candidate > 52 ? 4 : 0);
    if (cost < bestCost) {
      pitch = candidate;
      bestCost = cost;
    }
  }
  return pitch;
}

// Check both sides of the landing before widening the interval. Piano prefers
// a scale step in its lower register. Jazz can also use a chromatic neighbour.
function nearestApproach(fallback: number, previous: number, target: number, scale: number,
  avoid: number, jazzWalk: boolean, maxDistance: number): number {
  const near = target >= previous ? -1 : 1;
  for (let distance = 1; distance <= maxDistance; ++distance) {
    const allowed = (jazzWalk && distance === 1 ? 0xfff : scale) & ~avoid;
    for (let side = 0; side < 2; ++side) {
      const m = target + (side ? -near : near) * distance;
      if (m < 33 || m > (jazzWalk ? 55 : 47) || m === previous || Math.abs(m - previous) >= 12) continue;
      if (allowed & (1 << normPc(m))) return m;
    }
  }
  return fallback;
}

const ROOT = { role: 'root', intent: 'anchor' } as const;
const PEDAL = { role: 'pedal', intent: 'anchor' } as const;
const FIFTH = { role: 'fifth', intent: 'answer' } as const;
const OCTAVE = { role: 'octave', intent: 'answer' } as const;
const ANSWER = { role: 'walking_step', intent: 'answer' } as const;
const WALK = { role: 'walking_step', intent: 'walk' } as const;

export type BassStrokeIntent = BassNoteEvent & {
  /** L3 diagnostics only. These do not travel on MIDI or in the performance ABI. */
  ghost?: true;
  fillId?: BassFillId;
  lockKick: boolean;
  independentPulse: boolean;
  jitter: number;
  gate: number;
  earliest: number;
  change: number;
  cut: number;
  snare: number;
};

interface BassOptions {
  plan?: ArrangementPlan;
  bassInstrument?: ResolvedBassInstrument;
  chords: ChordEvent[];
  groove: GrooveModeId;
  drumVariant: DrumKitVariantIndex;
  authoredForm?: boolean;
  assembledSong?: boolean;
  drumsEnabled: boolean;
  bassMode: BassTrackMode;
  keyRootPc: number;
  isMinor?: boolean;
  fillBarsSet: Set<number>;
  stopTimeBarsSet?: Set<number>;
  seed?: number;
  barEnergies?: number[];
  simpleTexture?: boolean;
}

/** Keep the RNG, id cursor and previous bass register across every phrase.
 * Each stroke still sees the original harmonic neighbours, including M3 lines
 * straddling a phrase and the final pickup resolving back to slot zero. */
export function createBassWriter(params: BassOptions) {
  const {
    chords,
    groove,
    drumVariant,
    drumsEnabled,
    bassMode,
    fillBarsSet,
    stopTimeBarsSet,
    seed = 0x42415353,
    barEnergies,
  } = params;

  const contract = params.plan?.contract ?? arrangementContract(groove, drumVariant);
  const kit = params.plan?.kit ?? getGrooveDrumKit(groove, drumVariant);
  const bassInst = params.plan?.instruments.bass ?? params.bassInstrument ??
    resolveBassInstrument(groove, undefined, contract.bassRegisterMidi);
  const [regLo, regHi] = bassInst.registerMidi; // A1..B2 (33..47)
  // Standalone calls without an arrangement retain the legacy Bass policy.
  const totalCycles = params.plan ? 0 : chords.reduce((n,c) => Math.max(n, c.cycleIndex + 1), 1);
  const totalBars = params.plan?.totalBars ??
    chords.reduce((n,c) => Math.max(n, Math.ceil((c.beatStart + c.durationBeats) / 4)), 1);
  const rng = createBassSubRng(seed);
  const bassPatternIndex = resolveBassPatternIndex(groove, seed);
  const bassMeta = bassPatternMeta(groove, bassPatternIndex);
  const kickGridAt = (beat: number) => {
    const b = Math.floor(beat / 4);
    return params.plan?.bars[b]?.kickGrid ?? regularKickGrid(kit, b, !!params.simpleTexture, drumsEnabled ? 'groove' : 'tacet');
  };
  const reserved = (beat: number) => Boolean(kickGridAt(beat).solo & beatBit(beat));

  const firstBassMidi = clampBassMidi(chords[0]?.bassPc ?? 0, regLo, regHi);
  let prevBassMidi = firstBassMidi;
  let prevWalkPitch = prevBassMidi;
  let noteCounter = 0;

  function writeSlot(idx: number, bassNotes: BassStrokeIntent[], bassActiveBars: Set<number>) {
    const chord = chords[idx];
    const barEnergy = chord.sectionEnergy ?? barEnergies?.[chord.bar - 1] ?? 0.78;
    const slot = params.plan?.slots[idx], barPlan = params.plan?.bars[chord.bar-1];
    const mode = chord.directive?.drum;
    if (slot) {
      if (!slot.bass) return;
    } else if (mode === 'tacet' || !shouldEnableBassForChord(
      groove,
      bassMode,
      chord.cycleIndex,
      totalCycles,
      drumsEnabled,
      chord.bar,
      barEnergy,
      totalBars,
      params.authoredForm || params.assembledSong
    )) return;
    // The plan owns participation and density. Silent drums leave the bass
    // on its own pattern, without kick locks or a halftime snare cutoff.
    const bassSparse = slot ? slot.bassSparse : !!params.simpleTexture;
    const drumPlaying = drumsEnabled && mode !== 'tacet';
    const followKit = drumPlaying && contract.bassFeel === 'kick_lock';

    const nextSlot = (idx + 1) % chords.length;
    const nextChord = chords[nextSlot];
    const timing = slot?.timing ?? chord.timing;
    const scoreStart = timing?.scoreStart ?? chord.beatStart;
    const scoreDuration = timing?.scoreDuration ?? chord.durationBeats;
    // Keep the harmonic window intact. A required inversion may wait an eighth
    // for an exclusive kick; optional ornaments simply yield to the drummer.
    const barStart = (chord.bar - 1) * 4;
    const pickup = slot ? barPlan?.bassEntryBeat !== undefined : mode === 'fill_in';
    const standaloneEntry = !slot && pickup ? barStart + 3 : undefined;
    if (standaloneEntry !== undefined && (!drumsEnabled || groove.startsWith('pianosong') ||
        standaloneEntry < scoreStart || standaloneEntry >= scoreStart + scoreDuration)) return;
    const entryBeat = standaloneEntry ?? timing?.bassGridStart ?? scoreStart;
    const bassEntry = reserved(entryBeat) ? entryBeat + 0.5 : entryBeat;
    const nextTiming = params.plan?.slots[idx + 1]?.timing ?? chords[idx + 1]?.timing;
    const gridEnd = nextTiming?.bassGridStart ?? scoreStart + scoreDuration;
    let pickupLimit = nextTiming && nextTiming.gridStart < gridEnd
      ? nextTiming.gridStart : gridEnd;
    const change = pickupLimit;
    let cut = barPlan?.releaseBeat ?? (mode ? barStart + 4 : Infinity);
    if (params.plan) {
      const restBar = params.plan.slots[idx].release.restBar;
      if (restBar) {
        const stop = params.plan.bars[restBar-1].releaseBeat;
        pickupLimit = Math.min(pickupLimit, stop ?? (restBar-1) * 4 + 2.95);
        cut = Math.min(cut, stop ?? (restBar-1) * 4 + 2.96);
      }
    } else if (stopTimeBarsSet && stopTimeBarsSet.size > 0) {
      const endBarIdx = Math.ceil((scoreStart + scoreDuration) / 4);
      for (let sbBar = chord.bar - 1; sbBar < endBarIdx; sbBar++) {
        if (stopTimeBarsSet.has(sbBar + 1) && scoreStart < sbBar * 4 + 2.90) {
          pickupLimit = Math.min(pickupLimit, sbBar * 4 + 2.95);
          cut = Math.min(cut, sbBar * 4 + 2.96);
          break;
        }
      }
    }
    const velBase = Math.max(54, Math.min(98, Math.round((bassInst.baseVelocity - 16) + barEnergy * 22)));
    const rootMidi = lineBassMidi(chords, idx, regLo, regHi) ?? clampBassMidi(chord.bassPc, regLo, regHi, prevBassMidi);
    const nextRootMidi = lineBassMidi(chords, nextSlot, regLo, regHi) ??
      (nextSlot === 0 ? firstBassMidi : clampBassMidi(nextChord.bassPc, regLo, regHi, rootMidi));
    const nextLanding = { targetSlot: nextSlot, targetMidi: nextRootMidi };
    const thirdIv = [3, 4, 5, 2].find(iv => chord.intervals.includes(iv)) ?? 2;
    const hasDim5 = chord.intervals.includes(6); // 18 is #11, not a lowered fifth
    const hasP5 = chord.intervals.some(iv => iv % 12 === 7);
    const hasAug5 = chord.intervals.some(iv => iv % 12 === 8);
    // H44 writes b13 as 20 and #11 as 18; pick a chord-valid fifth/answer interval without P5-vs-b13 clashes.
    const fifthIv = (!hasP5 && hasDim5) ? 6 : (!hasP5 && hasAug5) ? 8 : hasAug5 ? (chord.intervals.includes(10) ? 10 : 8) : 7;
    const thirdPc = normPc(chord.rootPc + thirdIv);
    const jazz = groove.startsWith('jazz');
    const altered = !jazz && (hasAug5 || (!hasP5 && hasDim5));
    const answerIv = altered ? (chord.intervals.includes(10) ? 10 : 0) : jazz ? fifthIv : 7;
    const answerCeiling = groove === 'jazz' ? 50 : 47;
    const fifth = altered && !answerIv ? rootMidi : chordToneAbove(chord.rootPc, answerIv, rootMidi, answerCeiling);
    const scale = afeAbsoluteChordScale(chord);
    const avoidMask = bassApproachAvoidMask(chord.rootPc, chord.bassPc, chord.intervals);
    const slotAvoid = slot?.avoidMask ?? 0;
    const strictAvoid = (avoidMask | slotAvoid) & ~(1 << normPc(chord.bassPc));
    let relChordMask = 1;
    for (const iv of chord.intervals) relChordMask |= 1 << normPc(iv);
    const effectiveScale = scale | afeRotateMask12(relChordMask, chord.rootPc);
    const safeScale = effectiveScale & ~strictAvoid;
    const safeFifth = (strictAvoid & (1 << normPc(fifth))) || !(effectiveScale & (1 << normPc(fifth))) ? rootMidi : fifth;
    const tctx = chord.tonalContext;
    const isLocalBorrow = !!tctx?.localBorrow;
    const activeTon = tctx ? activeTonicization(tctx) : undefined;
    const isTonicizationDom =
      !!activeTon &&
      (activeTon.phase === 'dom_v' || activeTon.phase === 'sub_v') &&
      activeTon.endSlot === nextSlot;
    const chordToneSafeScale = afeRotateMask12(relChordMask, chord.rootPc) & ~strictAvoid;
    const colorMidi = (degree: 'sixth' | 'b7', from: number, melodic: boolean) => {
      // The ordinary pocket moves down from the written bass, including inversions.
      const low = rootMidi - 2;
      if (!melodic && degree === 'b7' && from <= rootMidi && low >= regLo && (safeScale & (1 << normPc(low)))) return low;
      const colors = BASS_COLOR_INTERVALS[melodic && degree === 'b7' ? 'melodicSeventh' : degree];
      for (const iv of colors) {
        const m = pickChordColorMidi(chord.rootPc, iv, rootMidi, regLo, regHi, safeScale, -1);
        if (m < 0) continue;
        if (!melodic) return m;
        const near = m - 12 >= regLo && Math.abs(m - 12 - from) < Math.abs(m - from) ? m - 12 : m;
        if (near !== from && Math.abs(near - from) <= 7) return near;
      }
      return melodic ? -1 : safeFifth;
    };
    // A pulse may reiterate the same note. A melodic answer must move from
    // the last sounded stroke and leave the next written degree available.
    const voiceAnswer = (from: number, preferred: number, next: BassStroke['degree'] | undefined,
      melodic: boolean, target: number) => {
      if (melodic) {
        if (preferred >= 0 && preferred !== from) return preferred;
      } else if (jazz || altered || preferred === rootMidi + 12 || Math.abs(preferred - from) <= 7) return preferred;
      const reserved = next === 'fifth' ? safeFifth :
        melodic && (next === 'b7' || next === 'sixth') ? colorMidi(next, from, true) : -1;
      const toward = reserved >= 0 ? reserved : target;
      let best = melodic ? rootMidi : preferred, bestCost = Infinity;
      for (let m = regLo; m <= regHi; ++m) {
        const step = Math.abs(m - from);
        if (!step || step > 7 || m === reserved || !(chordToneSafeScale & scale & (1 << normPc(m)))) continue;
        const cost = melodic ? 2 * step + Math.abs(m - toward) : Math.abs(m - preferred);
        if (cost < bestCost) { best = m; bestCost = cost; }
      }
      return best;
    };
    const allowChromaticApproach = !(groove.startsWith('pianosong') || groove === 'pop_16th_ballad');
    const approachTo = (target: number, prev = rootMidi, melodic = false) =>
      resolveSafeBassApproach(rootMidi, target, scale, safeFifth, allowChromaticApproach, strictAvoid, prev, melodic);
    let lastPitch = rootMidi;

    const humanizeMax = contract.humanizeMaxBeats ?? 0.01;
    const pushBass = (
      midi: number,
      straightBeat: number,
      durBeats: number,
      vel: number,
      action: BassAction,
      steady = false,
      ghost = false,
      fillId?: BassFillId
    ) => {
      const entry = straightBeat === scoreStart;
      const gridBeat = entry ? bassEntry : straightBeat;
      if ((!entry && gridBeat <= bassEntry) || gridBeat >= pickupLimit) return;
      const grid = kickGridAt(gridBeat), bit = beatBit(gridBeat);
      if (grid.solo & bit) return;
      const lockKick = !!(grid.anchors & bit);
      const independentPulse = followKit && !!(grid.pulse & bit) && !lockKick;
      const jitter = !steady && !lockKick && !independentPulse && humanizeMax > 0 ? (rng() * 2 - 1) * humanizeMax : 0;
      const remaining = Math.min(change, cut) - gridBeat;
      if (remaining <= 0.04) return;
      const backbeat = Math.floor(gridBeat / 4) * 4 + 2;
      const snare = groove === 'rnb_halftime' && drumPlaying && mode !== 'stripped' && mode !== 'fill_in' &&
        (kit.snareMask & (1 << 8)) && gridBeat < backbeat ? backbeat : Infinity;
      const gate = Math.max(0.10, durBeats);
      const velJitter = steady ? 0 : Math.round((rng() * 2 - 1) * 3);
      // Enforce monophonic zero-overlap within the same slot (block-width invariant).
      const prevEv = bassNotes.length > 0 ? bassNotes[bassNotes.length - 1] : undefined;
      if (prevEv && prevEv.chordId === chord.id && prevEv.startBeat < gridBeat) {
        const maxPrevGate = gridBeat - prevEv.startBeat - 0.0625;
        if (maxPrevGate > 0.10 && prevEv.gate > maxPrevGate) {
          prevEv.gate = maxPrevGate;
          prevEv.durationBeats = Math.min(prevEv.durationBeats, maxPrevGate);
        }
      }
      // The passing skip must not change the next quarter's walking contour.
      if (!ghost || groove !== 'jazz') lastPitch = midi;
      bassNotes.push({
        id: `bass-${noteCounter++}`,
        chordId: chord.id,
        midi,
        ...(ghost ? { ghost: true as const } : {}),
        ...(fillId ? { fillId } : {}),
        startBeat: gridBeat,
        durationBeats: Math.min(gate, remaining - 0.02, snare - 0.08 - gridBeat),
        lockKick, independentPulse, jitter, gate, earliest: entryBeat, change, cut, snare,
        velocity: Math.max(34, Math.min(108, Math.round(vel + velJitter))),
        ...action,
      });
      bassActiveBars.add(Math.floor(straightBeat / 4) + 1);
      prevBassMidi = rootMidi;
    };

    if (pickup || slot?.attackOnce) {
      // Enter through the slot's planned grid, even when the harmony starts earlier.
      pushBass(rootMidi, scoreStart, slot?.attackOnce ? 0.70 : 0.85, velBase + (slot?.attackOnce ? 6 : -6), ROOT);
      return;
    }
    const allowApproach = barPlan?.allowBassApproach ?? true;
    if (!bassSparse && chord.directive?.approach && scoreDuration >= 1) {
      if (!allowApproach) {
        // Let the drummer own Beat 4 cleanly during full fills instead of rushing ahead on 4&!
        pushBass(rootMidi, scoreStart, scoreDuration - 0.14, velBase - 4, PEDAL);
        return;
      }
      pushBass(rootMidi, scoreStart, scoreDuration - 0.58, velBase - 4, PEDAL);
      pushBass(approachTo(nextRootMidi), scoreStart + scoreDuration - 0.5, 0.38, velBase - 6,
        { role: 'pickup_4a', intent: 'approach', ...nextLanding });
      return;
    }
    const sustained = groove === 'pianosong' || groove === 'pianosong_cinematic';
    const sustainedPedal = sustained && !barPlan?.bassFill &&
      (bassPatternIndex === 0 || bassSparse || mode === 'stripped' || barEnergy < 0.68 || scoreDuration < 4);
    // Piano pedals cover the whole written slot. Only a quiet, resolving dominant
    // may add a pickup in a stripped verse. Keep the full gate if beat four is reserved.
    const quietDominant = isTonicizationDom && barEnergy >= 0.45 && barEnergy < 0.62;
    const approachBeat = scoreStart + scoreDuration - 1;
    const pedalApproach = allowApproach && sustainedPedal && !bassSparse && scoreDuration >= 4 && nextRootMidi !== rootMidi &&
      (quietDominant || (mode !== 'stripped' && barEnergy >= 0.62)) &&
      approachBeat > bassEntry && approachBeat < pickupLimit && approachBeat < cut && !reserved(approachBeat);
    if (mode === 'stripped' && !pedalApproach) {
      // The previous gate ends at the slot boundary even on a pedal bass.
      // Give Comp a bass in this window without advancing the next phrase's RNG.
      if (scoreStart % 4 !== 0 && chord.bassPc === chords[idx-1]?.bassPc) {
        if (slot?.splitSeam ?? isSplitSeam(chords, idx))
          pushBass(rootMidi, scoreStart, scoreDuration - 0.12, velBase - 8, ROOT, true);
      } else {
        const nextDir = chords[idx + 1]?.directive?.drum;
        const nextEntersBand = allowApproach && (nextDir === 'groove' || nextDir === 'drive');
        if ((groove === 'jazz' || groove === 'jazz_bossa') && scoreDuration >= 4) {
          // Authentic Jazz 2-Feel on stripped Verse/Bridge, with 2->4 ramp into full swing
          pushBass(rootMidi, scoreStart, 1.88, velBase - 6, ROOT);
          pushBass(safeFifth, scoreStart + 2, nextEntersBand && !bassSparse ? 0.90 : 1.85, velBase - 10, FIFTH);
          if (nextEntersBand && !bassSparse) {
            pushBass(approachTo(nextRootMidi, safeFifth), scoreStart + 3, 0.85, velBase - 8,
              { role: 'pickup_4a', intent: 'approach', ...nextLanding });
          }
        } else if (!bassSparse && groove === 'pop' && scoreDuration >= 4) {
          // Warm Pop studio half-note verse foundation (instead of dead whole-notes)
          pushBass(rootMidi, scoreStart, 1.88, velBase - 6, ROOT);
          pushBass(rootMidi, scoreStart + 2, 1.85, velBase - 10, ROOT);
        } else {
          pushBass(rootMidi, scoreStart, scoreDuration - 0.12, velBase - 8, ROOT);
        }
      }
      return;
    }
    const windowLength = followKit ? gridEnd - scoreStart : scoreDuration;
    // Jazz quarter-note passing walks allow the diatonic major 2nd (9th) even above a minor 3rd.
    const hasB2 = !!(relChordMask & (1 << 1));
    // Keep the bass low under a flat ninth and preserve written inversions.
    const octaveCeiling = chord.bassPc === chord.rootPc && !hasB2 ? BASS_OCTAVE_ACCENT.ceiling : regHi;
    const walkSafeScale = !hasB2 ? (scale & ~(strictAvoid & ~(1 << normPc(chord.rootPc + 2)))) : safeScale;
    const pickSafeMidi = (cand: number, fb: number, mask = safeScale, hi = 55) =>
      cand >= 33 && cand <= hi && (mask & (1 << normPc(cand))) ? cand : fb;
    const isPrepIi = !!activeTon && activeTon.phase === 'prep_ii';
    for (let offset = 0; offset < windowLength; offset += sustainedPedal ? scoreDuration : 4) {
      const length = sustainedPedal ? scoreDuration : Math.min(4, windowLength - offset);
      // A repeated bar inside a long chord resolves back to the same slot.
      const landing = offset + length >= windowLength ? nextLanding : { targetSlot: idx, targetMidi: rootMidi };
      const target = landing.targetMidi;
      let pattern: BassStroke[] = followKit
        ? (bassSparse
            ? kickBassPatternSimple(groove, drumVariant, scoreStart + offset)
            : kickBassPattern(groove, drumVariant, scoreStart + offset, false, bassPatternIndex))
        : (bassSparse
            ? bassPatternSimple(groove, length)
            : bassPattern(groove, length, sustainedPedal ? 0 : bassPatternIndex));

      const phraseStart = scoreStart + offset;
      const phraseBar = Math.floor(phraseStart / 4) + 1;
      const phrasePlan = params.plan?.bars[phraseBar - 1];
      let activeFill = phrasePlan?.bassFill;
      // A standalone template has no director. Keep its own phrase cadence,
      // but use the same tail admission test and respect early change windows.
      if ((!phrasePlan || mode === undefined) && !bassSparse && !sustainedPedal && mode !== 'stripped' &&
          length >= 4 && offset + length >= windowLength && phraseStart % 4 === 0 &&
          phraseBar % 4 === 0 && barEnergy >= 0.68 && target !== rootMidi &&
          chord.bassPc === chord.rootPc && !isLocalBorrow && phrasePlan?.allowBassApproach !== false &&
          (followKit || groove === 'jazz_bossa' ? !phrasePlan?.fill : (phrasePlan?.fill ?? 0) <= 1) &&
          (Math.floor(phraseBar / 4) + (seed >>> 4)) % 3 !== 2) {
        const openSteps = Math.max(0, Math.min(16, Math.ceil((Math.min(pickupLimit, cut) - phraseStart - 0.04) * 4)));
        const restMask = (phrasePlan?.bassRestMask ?? 0) | (0xffff << openSteps);
        activeFill = selectBassFill(groove, seed ^ 0x42415353, phraseBar, kickGridAt(phraseStart), restMask);
      }
      const fillRows = activeFill ? bassFillStrokes(activeFill, groove === 'jazz') : undefined;
      const fillStartBeat = fillRows?.[0].beat ?? Infinity;
      if (fillRows) pattern = [...pattern.filter(s => s.beat < fillStartBeat), ...fillRows];

      // Plan beat 3 first so an optional 2& can never double it.
      let twoFeelAnswer = safeFifth;
      if (groove === 'jazz_bossa' && !bassSparse &&
          (bassPatternIndex === 0 || Math.abs(safeFifth - target) >= 8 || Math.abs(safeFifth - rootMidi) >= 8)) {
        const third = pickChordColorMidi(chord.rootPc, thirdIv, rootMidi, regLo, regHi, safeScale, safeFifth);
        const cost = (m: number) => 2 * Math.abs(m - rootMidi) + Math.abs(2 * m - rootMidi - target) + (m === rootMidi ? 20 : 0);
        if (cost(third) + (phraseBar % 2 === 0 ? 2 : 0) < cost(safeFifth)) twoFeelAnswer = third;
      }
      const jazzWalk4Bar = groove === 'jazz' && !bassSparse && length >= 4 && chord.bassPc === chord.rootPc;
      for (let si = 0; si < pattern.length; si++) {
        const stroke = pattern[si];
        const sb = scoreStart + offset + stroke.beat;
        const bar = Math.floor(sb / 4) + 1;
        const beatPlan = params.plan?.bars[bar - 1];
        const fillId = stroke.beat >= fillStartBeat ? activeFill : undefined;
        if (followKit) {
          if (sb >= gridEnd) continue;
          const isEntry = sb === scoreStart;
          const inPulse = !!(kickGridAt(sb).pulse & beatBit(sb));
          if (!isEntry && stroke.degree !== 'approach' && !inPulse) {
            if (!fillId && (activeFill || beatPlan?.allowBassApproach === false || beatPlan?.fill || ((kickGridAt(sb).kicks | kickGridAt(sb).solo) & beatBit(sb)))) continue;
            if ((beatPlan?.bassRestMask ?? 0) & beatBit(sb)) continue;
          }
        }
        if (stroke.degree === 'approach' && (
            beatPlan?.allowBassApproach === false ||
            (groove === 'jazz_bossa' && (fillBarsSet.has(bar) || target === rootMidi)) ||
            ((groove === 'boombap' || groove === 'pop_16th_ballad' || groove === 'lofi_halftime' ||
              groove === 'rnb_halftime' || (groove === 'rnb' && bassPatternIndex > 0)) && target === rootMidi))) continue;
        // Pop fill Beat-4 & rest mask discipline across all 4 Pop patterns (PP-0..PP-3)
        if (!bassSparse && groove === 'pop' && sb !== scoreStart && stroke.degree !== 'approach' &&
            ((beatPlan?.bassRestMask ?? 0) & beatBit(sb))) {
          continue;
        }
        if (groove === 'pop' && bassPatternIndex === 1 && !fillId &&
            stroke.degree === 'octave' && barEnergy < 0.68) continue;

        // Let the straight 1/3 or the four walking quarters carry a quiet or busy bar.
        const syncopation = (groove === 'jazz' && stroke.degree === 'ghost') ||
          (groove === 'jazz_bossa' && stroke.degree === 'third' && stroke.beat === 1.5);
        if (syncopation && (isLocalBorrow || fillBarsSet.has(bar) || beatPlan?.fill ||
            beatPlan?.allowBassApproach === false || activeFill || ((beatPlan?.bassRestMask ?? 0) & beatBit(sb)))) continue;
        const anchorFifth = groove === 'boombap' && bassPatternIndex === 0 && stroke.degree === 'fifth' && bar % 2 === 1;
        const isLastPopStep = stroke.degree === 'strong_eighth' && stroke.beat >= length - 0.51;
        if (stroke.degree === 'strong_eighth' && stroke.beat % 1 !== 0 && !isLastPopStep) {
          if (barEnergy < 0.68 || (mode !== undefined && sb % 4 === 0.5) ||
              (mode === 'groove' && sb % 4 === 1.5)) continue;
        }
        if (!anchorFifth && stroke.chance < 1 && rng() >= stroke.chance) continue;
        let pitch = rootMidi;
        let action: BassAction = ROOT;
        let accent = stroke.accent;
        let gate = stroke.gate;
        const jazzWalk4 = jazzWalk4Bar;
        let arcDir = 1;
        if (jazzWalk4) {
          const delta = target - rootMidi;
          if (isPrepIi || (isTonicizationDom && landing.targetSlot === nextSlot)) {
            arcDir = delta >= 0 ? 1 : -1;
          } else if (rootMidi <= 37) {
            arcDir = 1;
          } else if (prevWalkPitch >= 49) {
            arcDir = -1;
          } else {
            arcDir = (((Math.floor((bar - 1) / 2) + (seed & 3)) & 1) === 0) ? 1 : -1;
          }
        }
        let walkContour = jazzWalk4 ? (((bar + (seed & 7)) % 4 + 4) % 4) : 0;
        if (jazzWalk4) {
          const delta = target - rootMidi;
          if (isLocalBorrow) {
            // +0 local borrow: stay faithful to declared chord tones (1-3-5 or 1-5-3) before Beat-4 approach.
            walkContour = (walkContour & 1) ? 3 : 0;
          } else {
            if (arcDir > 0 && walkContour === 2) walkContour = (bar & 1) ? 1 : 0;
            else if (arcDir < 0 && walkContour === 1) walkContour = (bar & 1) ? 2 : 3;
            if (rootMidi >= 45 && delta <= -5) walkContour = 2;
            else if (delta >= 3 && walkContour === 2) walkContour = (bar & 1) ? 1 : 0;
            else if (delta <= -3 && walkContour === 1) walkContour = (bar & 1) ? 2 : 3;
            if (isTonicizationDom && landing.targetSlot === nextSlot && walkContour === 3 && Math.abs(delta) >= 3) {
              walkContour = delta >= 3 ? ((bar & 1) ? 1 : 0) : ((bar & 1) ? 2 : 0);
            }
          }
        }
        const useJazzEnclosure = beatPlan?.allowBassApproach !== false && jazzWalk4 && !isLocalBorrow && target !== rootMidi &&
          (fillId === 'jazz_enclosure' || (bassPatternIndex === 1 && !activeFill && bar % 2 === 0));
        const useDoubleChrom = beatPlan?.allowBassApproach !== false && !isLocalBorrow && target !== rootMidi &&
          (fillId === 'double_chrom' || (jazzWalk4 && bassPatternIndex === 1 && !activeFill && bar % 4 === 3));
        const enclosureSide = (bar & 1) ? 1 : -1;
        // Preview beat 3 for a prospective skip. The skip must fit on both sides
        // without changing either of the two structural quarters.
        const preview = groove === 'jazz' && stroke.degree === 'ghost';
        const degree = chord.bassPivot ? 'root' : preview ? 'fifth' : stroke.degree;
        switch (degree) {
          case 'third': {
            if (groove === 'jazz') {
              const def3 = walkingTone(thirdPc === chord.bassPc ? chord.rootPc : thirdPc, lastPitch, target, regLo);
              if (walkContour === 1) {
                // Ascending scalar walk: 1 -> 2 -> 3 -> approach (diatonic 2nd allowed in Jazz passing walk)
                pitch = pickSafeMidi(rootMidi + 2, pickSafeMidi(rootMidi + 1, def3, walkSafeScale), walkSafeScale);
              } else if (walkContour === 2) {
                // Descending scalar walk: 1 -> 7/b7 -> 6/5 -> approach
                const downBase = rootMidi >= 37 ? rootMidi : rootMidi + 12;
                pitch = pickSafeMidi(downBase - 2, pickSafeMidi(downBase - 1, def3, walkSafeScale), walkSafeScale);
                if (Math.abs(pitch - lastPitch) >= 8) pitch = def3;
              } else if (walkContour === 3) {
                // 5th-pivot contour: 1 -> 5 -> 3 -> approach
                pitch = walkingTone(chord.rootPc + fifthIv, lastPitch, target, regLo);
              } else {
                pitch = def3;
              }
              action = WALK;
            } else {
              pitch = pickChordColorMidi(chord.rootPc, thirdIv, rootMidi, regLo, regHi, safeScale, safeFifth);
              if (syncopation && (pitch === twoFeelAnswer || pitch === rootMidi ||
                  Math.abs(rootMidi - pitch) > 7 || Math.abs(twoFeelAnswer - pitch) > 7)) continue;
              action = ANSWER;
            }
            break;
          }
          case 'fifth': {
            if (groove === 'jazz') {
              const def5 = walkingTone(chord.rootPc + fifthIv, lastPitch, target, regLo);
              const def3b = walkingTone(thirdPc, lastPitch, target, regLo);
              let pickedSpecial = -1;
              if (useJazzEnclosure) {
                const c2 = target + enclosureSide * 2;
                const c1 = target + enclosureSide * 1;
                const eCand = pickSafeMidi(c2, pickSafeMidi(c1, -1, walkSafeScale), walkSafeScale);
                if (eCand >= regLo && eCand !== lastPitch && Math.abs(eCand - lastPitch) <= 7) {
                  pickedSpecial = eCand;
                }
              } else if (useDoubleChrom) {
                const dir = target >= lastPitch ? 1 : -1;
                const dCand = pickSafeMidi(target - dir * 2, -1, walkSafeScale);
                if (dCand >= regLo && dCand !== lastPitch && Math.abs(dCand - lastPitch) <= 7) {
                  pickedSpecial = dCand;
                }
              }
              if (pickedSpecial >= regLo) {
                pitch = pickedSpecial;
              } else if (walkContour === 1 || walkContour === 3) {
                pitch = def3b;
              } else if (walkContour === 2) {
                pitch = pickSafeMidi(lastPitch - 2, pickSafeMidi(lastPitch - 1, def5, walkSafeScale), walkSafeScale);
              } else {
                pitch = def5;
              }
              if (pitch === lastPitch || Math.abs(pitch - lastPitch) >= 8 || Math.abs(pitch - target) >= 8) {
                // Bridge Beat 3 smoothly between Beat 2 and Beat 4's target without an awkward leap.
                const dir = target >= lastPitch ? 1 : -1;
                const bridgeMask = isLocalBorrow ? chordToneSafeScale : walkSafeScale;
                const bridgeCands = [
                  def5, def3b,
                  pickSafeMidi(lastPitch + dir * 2, -1, bridgeMask),
                  pickSafeMidi(lastPitch + dir * 1, -1, bridgeMask),
                  pickSafeMidi(lastPitch + dir * 3, -1, bridgeMask),
                  pickSafeMidi(lastPitch + dir * 4, -1, bridgeMask),
                  pickSafeMidi(target - dir * 2, -1, bridgeMask),
                  pickSafeMidi(target - dir * 3, -1, bridgeMask),
                  pickSafeMidi(target - dir * 4, -1, bridgeMask),
                  pickSafeMidi(target - dir * 5, -1, bridgeMask),
                ];
                let bestP = pitch, bestC = 10000;
                for (const c of bridgeCands) {
                  if (c < 33 || c > 55 || c === lastPitch) continue;
                  const cIn = Math.abs(c - lastPitch), cOut = Math.abs(c - target);
                  const cost = cIn * 2 + cOut * 2 + (cIn >= 8 ? 30 : 0) + (cOut >= 8 ? 30 : 0);
                  if (cost < bestC) { bestC = cost; bestP = c; }
                }
                pitch = bestP;
              }
              action = walkContour === 0 && pickedSpecial < 0 ? { role: 'fifth', intent: 'walk' } : WALK;
            } else if (useDoubleChrom && activeFill === 'double_chrom' && stroke.beat >= 2.99) {
              const dir = target >= lastPitch ? 1 : -1;
              const dCand = pickSafeMidi(target - dir * 2, -1, safeScale, 47);
              pitch = dCand >= regLo && dCand !== lastPitch ? dCand : safeFifth;
              action = ANSWER;
            } else if (groove === 'jazz_bossa' && !bassSparse && !fillId) {
              pitch = twoFeelAnswer;
              action = pitch === safeFifth ? FIFTH : ANSWER;
            } else if (!bassSparse && !activeFill &&
                (groove === 'rnb' || groove === 'boombap' || groove === 'rnb_halftime') &&
                bar % 2 === 0 && chord.intervals.includes(10)) {
              // Prefer the authentic downward whole-step b7 pocket move (root - 2) over a +10st leap.
              const lowB7 = rootMidi - 2;
              if (lowB7 >= 33 && (safeScale & (1 << normPc(lowB7)))) {
                pitch = lowB7;
                action = ANSWER;
              } else {
                pitch = safeFifth;
                action = altered ? ANSWER : FIFTH;
              }
            } else {
              pitch = safeFifth;
              action = altered ? ANSWER : FIFTH;
            }
            break;
          }
          case 'octave': {
            // Keep both sides of a high accent within an octave. A pickup can
            // yield to the drummer, so the actual target must be reachable too.
            const high = rootMidi + 12;
            const next = pattern[si + 1]?.degree;
            const exit = next === 'fifth' ? safeFifth :
              next === 'approach' && target >= rootMidi ? approachTo(target, high) : -1;
            const lift = high <= regHi || (high <= octaveCeiling && lastPitch >= rootMidi && exit >= rootMidi);
            if (lift) {
              pitch = high;
              if (high > regHi) gate = Math.min(gate, BASS_OCTAVE_ACCENT.gate);
              action = OCTAVE;
            } else {
              pitch = lastPitch !== rootMidi ? rootMidi :
                pickChordColorMidi(chord.rootPc, thirdIv, rootMidi, regLo, regHi, safeScale, safeFifth);
              action = ANSWER;
            }
            if (pitch === lastPitch && !fillId && !((kickGridAt(sb).pulse & beatBit(sb)) && followKit)) continue;
            break;
          }
          case 'sixth':
          case 'b7': {
            pitch = colorMidi(degree, lastPitch, !!fillId);
            action = ANSWER;
            break;
          }
          case 'ghost':
            action = ANSWER;
            break;
          case 'chromatic':
            if (beatPlan?.allowBassApproach === false) {
              // Preserve four-feel without pointing at a chord after a planned cut.
              pitch = safeFifth !== lastPitch ? safeFifth : rootMidi !== lastPitch ? rootMidi :
                pickChordColorMidi(chord.rootPc, thirdIv, rootMidi, regLo, regHi, chordToneSafeScale, rootMidi);
              action = WALK;
            } else if (target === rootMidi) {
              action = WALK;
              const down = target - 2;
              const up = target + 2;
              const down1 = target - 1;
              const up1 = target + 1;
              const repeatMask = isLocalBorrow ? chordToneSafeScale : safeScale;
              if (down >= 33 && down !== lastPitch && (repeatMask & (1 << normPc(down)))) pitch = down;
              else if (up <= 55 && up !== lastPitch && (repeatMask & (1 << normPc(up)))) pitch = up;
              else if (down1 >= 33 && down1 !== lastPitch && (repeatMask & (1 << normPc(down1)))) pitch = down1;
              else if (up1 <= 55 && up1 !== lastPitch && (repeatMask & (1 << normPc(up1)))) pitch = up1;
              else if (safeFifth !== lastPitch && safeFifth !== rootMidi) pitch = safeFifth;
              else pitch = pickChordColorMidi(chord.rootPc, thirdIv, rootMidi, regLo, 55, repeatMask, safeFifth);
            } else {
              const hiWalk = groove === 'jazz' ? 55 : 47;
              let specialLead = -1;
              if (useJazzEnclosure) {
                const encLead = target - enclosureSide * 1;
                if (encLead >= regLo && encLead <= hiWalk && encLead !== lastPitch &&
                    Math.abs(encLead - lastPitch) <= 7 && !(strictAvoid & (1 << normPc(encLead)))) {
                  specialLead = encLead;
                }
              } else if (useDoubleChrom) {
                const dir = target >= lastPitch ? 1 : -1;
                const lead1 = target - dir * 1;
                if (lead1 >= regLo && lead1 <= hiWalk && lead1 !== lastPitch &&
                    Math.abs(lead1 - lastPitch) <= 7 && !(strictAvoid & (1 << normPc(lead1)))) {
                  specialLead = lead1;
                }
              }
              pitch = specialLead >= regLo
                ? specialLead
                : nearestApproach(rootMidi, lastPitch, target, scale, strictAvoid, groove === 'jazz', 7);
              action = { role: groove === 'jazz' ? 'walking_step' : 'pickup_4a',
                intent: Math.abs(pitch - target) === 1 ? 'chromatic' : 'approach', ...landing };
            }
            break;
          case 'approach':
            if (target === rootMidi && (groove === 'pop' || groove.startsWith('pianosong'))) {
              pitch = safeFifth;
              action = altered ? ANSWER : FIFTH;
            } else {
              pitch = approachTo(target, lastPitch, !!fillId);
              action = { role: 'pickup_4a', intent: 'approach', ...landing };
            }
            break;
          case 'strong_eighth':
            accent = sb % 2 === 0 ? 8 : (sb % 1 !== 0 ? -11 : 0);
            if (stroke.beat % 1 === 0) gate = 0.88;
            if (isLastPopStep && target !== rootMidi && beatPlan?.allowBassApproach !== false) {
              pitch = approachTo(target, lastPitch);
              accent = -4;
              action = { role: 'pickup_4a', intent: 'approach', ...landing };
            } else if (!bassSparse && isLastPopStep && target === rootMidi && length >= 4 && mode !== undefined && safeFifth !== rootMidi) {
              pitch = safeFifth;
              accent = -6;
              action = altered ? ANSWER : FIFTH;
            } else if (!bassSparse && barEnergy >= 0.88 && length >= 4 && target !== rootMidi && sb % 4 === 3.0 && lastPitch !== safeFifth) {
              pitch = safeFifth;
              accent = -2;
              action = altered ? ANSWER : FIFTH;
            } else if (sb > scoreStart && sb % 4 === 2.5 && (barEnergy > 0.85 || (!bassSparse && mode !== undefined && barEnergy >= 0.72 && bar % 2 === 0))) {
              if (!bassSparse && barEnergy >= 0.85 && bar % 2 === 1 && rootMidi + 12 <= regHi) {
                pitch = rootMidi + 12;
                action = OCTAVE;
              } else {
                pitch = safeFifth;
                action = altered ? ANSWER : FIFTH;
              }
            }
            break;
          case 'pedal':
            action = PEDAL;
            if (mode === 'stripped') accent = -8;
            if (pedalApproach) gate = length - 1.05;
            break;
        }
        if (stroke.degree === 'strong_eighth' && mode !== undefined && stroke.beat % 1 !== 0 &&
            !isLastPopStep && pitch === lastPitch && !(kickGridAt(sb).anchors & beatBit(sb))) continue;
        if (action.intent === 'answer' && stroke.degree !== 'ghost') {
          const voiced = voiceAnswer(lastPitch, pitch, pattern[si + 1]?.degree, !!fillId, target);
          if (voiced !== pitch) {
            pitch = voiced;
            action = ANSWER;
          }
        }
        if (preview) {
          if (rootMidi === lastPitch || rootMidi === pitch ||
              Math.abs(rootMidi - lastPitch) > 7 || Math.abs(rootMidi - pitch) > 7) continue;
          pitch = rootMidi;
          action = WALK;
        }
        const targetVel = stroke.degree === 'ghost' ? Math.max(44, velBase + accent) : velBase + accent;
        pushBass(pitch, sb, gate, targetVel, action, false, stroke.degree === 'ghost', fillId);
        if (stroke.degree === 'pedal' && pedalApproach) {
          const fallback = approachTo(target, lastPitch);
          const approachPitch = quietDominant
            ? nearestApproach(fallback, lastPitch, target, scale, strictAvoid, false, 2) : fallback;
          pushBass(approachPitch, approachBeat, 0.88, velBase - 10,
            { role: 'walking_step', intent: 'approach', ...landing });
        }
      }
      if (jazzWalk4Bar) prevWalkPitch = lastPitch;
    }
  }

  function* blocks(blockBars: BlockBars) {
    const ranges = params.plan ? phraseBlocks(params.plan, blockBars)
      : [{ firstBar: 0, endBar: totalBars, firstSlot: 0, endSlot: chords.length }];
    for (const block of ranges) {
      const bassNotes: BassStrokeIntent[] = [];
      const bassActiveBars = new Set<number>();
      for (let i = block.firstSlot; i < block.endSlot; ++i) writeSlot(i, bassNotes, bassActiveBars);
      yield { ...block, bassNotes, bassActiveBars };
    }
  }

  return { blocks, contract, drumsEnabled, bassTimbre: bassInst.timbre, bassProgram: bassInst.program,
    bassPatternIndex, bassPatternCode: bassMeta.code };
}

/** Chord ownership follows the written slot, including anticipations and held bass. */
export function bassScoreBlocks(params: BassOptions & { plan: ArrangementPlan }, blockBars: BlockBars = 4) {
  return createBassWriter(params).blocks(blockBars);
}

/** L3 collects straight, unwarped events only when a full score is requested. */
export function generateBassScore(params: BassOptions, blockBars: BlockBars = 4) {
  const { blocks, contract, drumsEnabled, bassTimbre, bassProgram, bassPatternIndex, bassPatternCode } = createBassWriter(params);
  const bassNotes: BassStrokeIntent[] = [];
  const bassActiveBars = new Set<number>();
  for (const block of blocks(blockBars)) {
    bassNotes.push(...block.bassNotes);
    for (const bar of block.bassActiveBars) bassActiveBars.add(bar);
  }
  return { bassNotes, contract, drumsEnabled, bassActiveBars, activeBassEnabled: bassNotes.length > 0,
    bassTimbre, bassProgram, bassPatternIndex, bassPatternCode };
}

/** L4. Locks share the kick clock. Gates remain finger lengths, capped
 * by the actual harmony change, planned cut and halftime snare breath. */
export function performBass(score: ReturnType<typeof generateBassScore>, warp: WarpBeatFn, bpm: number) {
  const { contract, drumsEnabled } = score;
  const boundary = (beat: number) => warp(beat, 'HARMONY', contract, false, bpm);
  const notes: BassNoteEvent[] = [];
  for (const { ghost, fillId, lockKick, independentPulse, jitter, earliest, change, cut, gate, snare, ...note } of score.bassNotes) {
    const on = warp(note.startBeat, lockKick || independentPulse ? 'DRUM_KICK' : 'BASS', contract, drumsEnabled, bpm);
    const startBeat = Math.max(boundary(earliest), Math.round((on + jitter) * 10000) / 10000);
    const remaining = Math.min(boundary(change), Number.isFinite(cut) ? boundary(cut) : Infinity) - startBeat;
    if (remaining <= 0.04) continue;
    const length = Math.min(gate, remaining - 0.02, startBeat < snare - 0.08 ? snare - 0.08 - startBeat : Infinity);
    notes.push({ ...note, startBeat, durationBeats: Math.round(length * 10000) / 10000 });
  }
  return notes;
}

// Standalone callers still receive performed events.
export function generateBassTrack(params: BassOptions & { tempoBpm: number; warpBeat: WarpBeatFn }) {
  const score = generateBassScore(params);
  const end = params.plan ? params.plan.totalBars * 4 : params.chords.reduce((limit, ch) =>
    Math.max(limit, (ch.timing?.scoreStart ?? ch.beatStart) + (ch.timing?.scoreDuration ?? ch.durationBeats)), 0);
  const bassNotes = closeNoteGates(performBass(score, params.warpBeat, params.tempoBpm), () => 0, end, 1, params.tempoBpm);
  return { bassNotes, bassActiveBars: score.bassActiveBars, activeBassEnabled: !!bassNotes.length,
    bassTimbre: score.bassTimbre, bassProgram: score.bassProgram };
}


