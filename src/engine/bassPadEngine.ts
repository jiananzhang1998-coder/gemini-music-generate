import { afeAbsoluteChordScale, afeRotateMask12 } from './kb/afeKb';
import { activeTonicization } from './tonalContext';
import { phraseBlocks, type BlockBars } from './phraseBlocks';
import type { ArrangementPlan } from './arrangementPlan';
import { bassPattern, bassPatternSimple, kickBassPattern, kickBassPatternSimple } from './bassPattern';
import { arrangementContract, beatBit, getGrooveDrumKit, GROOVE_MODE_META, regularKickGrid } from './corpus100';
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

export interface BassStyleProfileSpec {
  timbre: BassStyleTimbre;
  gmProgram: number; // 0-indexed GM Program Change
  baseVelocity: number;
  pianosongPolicy: 'always' | 'off_auto' | 'climax_only' | 'pre_chorus_up';
  label: string;
}

export const BASS_STYLE_PROFILES: Record<GrooveModeId, BassStyleProfileSpec> = {
  boombap: {
    timbre: 'finger_electric',
    gmProgram: 33, // Electric Bass (Finger)
    baseVelocity: 82,
    pianosongPolicy: 'always',
    label: 'Boom Bap 0/7/10 锁底鼓低音',
  },
  lofi_halftime: {
    timbre: 'sub_sine',
    gmProgram: 38, // Synth Sub Bass
    baseVelocity: 78,
    pianosongPolicy: 'always',
    label: 'Halftime 亚低音延留 + 14 导音',
  },
  jazz: {
    timbre: 'upright_acoustic',
    gmProgram: 32, // Acoustic Upright Bass
    baseVelocity: 80,
    pianosongPolicy: 'always',
    label: '4-Feel Walking Bass (-3t 推进)',
  },
  jazz_bossa: {
    timbre: 'upright_acoustic',
    gmProgram: 32, // Acoustic Upright Bass
    baseVelocity: 76,
    pianosongPolicy: 'always',
    label: '2-Feel Brush 原声低音 · 1/3 呼吸与4拍级进过渡',
  },
  rnb: {
    timbre: 'finger_electric',
    gmProgram: 33, // Electric Bass (Finger)
    baseVelocity: 85,
    pianosongPolicy: 'always',
    label: 'Neo-Soul 指弹 · 根音锁底鼓，低声部轻答',
  },
  rnb_halftime: {
    timbre: 'fretless',
    gmProgram: 35, // Fretless Bass
    baseVelocity: 82,
    pianosongPolicy: 'always',
    label: 'Slow-Jam 无品贝斯 · 长音与句尾滑行',
  },
  pop: {
    timbre: 'finger_electric',
    gmProgram: 33, // Finger Electric Bass
    baseVelocity: 86,
    pianosongPolicy: 'always',
    label: '指弹电贝斯 · 根五脉冲与句尾级进',
  },
  pop_16th_ballad: {
    timbre: 'finger_electric',
    gmProgram: 33, // Finger Electric Bass
    baseVelocity: 82,
    pianosongPolicy: 'always',
    label: '指弹电贝斯 · 抒情长音与级进过渡',
  },
  pianosong: {
    timbre: 'upright_acoustic',
    gmProgram: 32, // Acoustic Upright Bass (Cello PC 42 decoupled to Ch4 PAD)
    baseVelocity: 74,
    pianosongPolicy: 'off_auto',
    label: '原声拨弦贝斯 · 轻柔低音脉冲',
  },
  pianosong_cinematic: {
    timbre: 'finger_electric',
    gmProgram: 33, // Finger Electric Bass (Strings/Sweep decoupled to Ch4 PAD)
    baseVelocity: 80,
    pianosongPolicy: 'pre_chorus_up',
    label: '影视电贝斯 · 低音托底与换和弦过渡',
  },
};

export function bassBrightness(timbre: BassStyleTimbre): number {
  return timbre === 'fretless' ? 68 : timbre === 'sub_sine' ? 48 : 74;
}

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
  prevPitch = root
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
    if (!isAvoid(mid) && (allowChromatic || (safeScale & (1 << normPc(mid))))) return mid;
    if (answer !== target && answer !== prevPitch) return answer;
    for (const cand of [target + step, target + 2 * step, target - 2 * step]) {
      if (okNeighbor(cand, false)) return cand;
    }
    return answer !== target ? answer : root;
  }
  for (let midi = target - step; midi !== root; midi -= step) {
    if (midi !== prevPitch && (safeScale & (1 << normPc(midi)))) return midi;
  }
  if (allowChromatic && okNeighbor(target - step, true)) return target - step;
  for (const cand of [target + step, target + 2 * step, target - 2 * step]) {
    if (okNeighbor(cand, false)) return cand;
  }
  if (answer !== target && answer !== prevPitch) return answer;
  for (let midi = target - step; midi !== root; midi -= step) {
    if (safeScale & (1 << normPc(midi))) return midi;
  }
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

export function shouldEnableBassForChord(
  groove: GrooveModeId,
  bassMode: BassTrackMode,
  cycleIndex: number,
  totalCycles: number,
  drumsEnabled: boolean,
  barNumber = 1,
  barEnergy = 0.78,
  totalBars = 8,
  authoredForm = false,
  assembledSong = false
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
  avoid: number, jazzWalk: boolean): number {
  const near = target >= previous ? -1 : 1;
  for (let distance = 1; distance <= (jazzWalk ? 7 : 2); ++distance) {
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
const ANSWER = { role: 'walking_step', intent: 'answer' } as const;
const WALK = { role: 'walking_step', intent: 'walk' } as const;

export type BassStrokeIntent = BassNoteEvent & {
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
    simpleTexture = false,
  } = params;

  const profile = BASS_STYLE_PROFILES[groove] ?? BASS_STYLE_PROFILES.boombap;
  const contract = params.plan?.contract ?? arrangementContract(groove, drumVariant);
  const kit = params.plan?.kit ?? getGrooveDrumKit(groove, drumVariant);
  const followKit = drumsEnabled && contract.bassFeel === 'kick_lock';
  const [regLo, regHi] = contract.bassRegisterMidi; // A1..B2 (33..47)
  // Standalone calls without an arrangement retain the legacy Bass policy.
  const totalCycles = params.plan ? 0 : chords.reduce((n,c) => Math.max(n, c.cycleIndex + 1), 1);
  const totalBars = params.plan?.totalBars ??
    chords.reduce((n,c) => Math.max(n, Math.ceil((c.beatStart + c.durationBeats) / 4)), 1);
  const rng = createBassSubRng(seed);
  const kickGridAt = (beat: number) => {
    const b = Math.floor(beat / 4);
    return params.plan?.bars[b]?.kickGrid ?? regularKickGrid(kit, b, simpleTexture, drumsEnabled ? 'groove' : 'tacet');
  };
  const reserved = (beat: number) => Boolean(kickGridAt(beat).solo & beatBit(beat));

  let prevBassMidi = clampBassMidi(chords[0]?.bassPc ?? 0, regLo, regHi);
  let noteCounter = 0;

  function writeSlot(idx: number, bassNotes: BassStrokeIntent[], bassActiveBars: Set<number>) {
    const chord = chords[idx];
    const barEnergy = chord.sectionEnergy ?? barEnergies?.[chord.bar - 1] ?? 0.78;
    const enabledForWindow = params.plan?.slots[idx].bass ?? shouldEnableBassForChord(
      groove,
      bassMode,
      chord.cycleIndex,
      totalCycles,
      drumsEnabled,
      chord.bar,
      barEnergy,
      totalBars,
      params.authoredForm || params.assembledSong,
      params.assembledSong
    );
    const mode = chord.directive?.drum;
    if (!enabledForWindow || mode === 'tacet') return;

    const nextSlot = (idx + 1) % chords.length;
    const nextChord = chords[nextSlot];
    const scoreStart = chord.timing?.scoreStart ?? chord.beatStart;
    const scoreDuration = chord.timing?.scoreDuration ?? chord.durationBeats;
    // Keep the harmonic window intact. A required inversion may wait an eighth
    // for an exclusive kick; optional ornaments simply yield to the drummer.
    const entryBeat = chord.timing?.bassGridStart ?? scoreStart;
    const bassEntry = reserved(entryBeat) ? entryBeat + 0.5 : entryBeat;
    const nextTiming = chords[idx + 1]?.timing;
    const gridEnd = nextTiming?.bassGridStart ?? scoreStart + scoreDuration;
    const barStart = (chord.bar - 1) * 4;
    let pickupLimit = nextTiming && nextTiming.gridStart < gridEnd
      ? nextTiming.gridStart : gridEnd;
    const change = pickupLimit;
    let cut = mode === 'drum_drop' ? barStart + 2.75 : mode ? barStart + 4 : Infinity;
    if (params.plan) {
      const restBar = params.plan.slots[idx].release.restBar;
      if (restBar) {
        pickupLimit = Math.min(pickupLimit, (restBar-1) * 4 + 2.95);
        cut = Math.min(cut, (restBar-1) * 4 + 2.96);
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
    const velBase = Math.max(54, Math.min(98, Math.round((profile.baseVelocity - 16) + barEnergy * 22)));
    const rootMidi = lineBassMidi(chords, idx, regLo, regHi) ?? clampBassMidi(chord.bassPc, regLo, regHi, prevBassMidi);
    const nextRootMidi = lineBassMidi(chords, nextSlot, regLo, regHi) ??
      clampBassMidi(nextChord.bassPc, regLo, regHi, rootMidi);
    const nextLanding = { targetSlot: nextSlot, targetMidi: nextRootMidi };
    const thirdIv = [3, 4, 5, 2].find(iv => chord.intervals.includes(iv)) ?? 2;
    const hasDim5 = chord.intervals.some(iv => iv % 12 === 6);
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
    const tctx = chord.tonalContext;
    const isLocalBorrow = !!tctx?.localBorrow;
    const activeTon = tctx ? activeTonicization(tctx) : undefined;
    const isTonicizationDom =
      !!activeTon &&
      (activeTon.phase === 'dom_v' || activeTon.phase === 'sub_v') &&
      activeTon.endSlot === nextSlot;
    let relChordMask = 1;
    for (const iv of chord.intervals) relChordMask |= 1 << normPc(iv);
    const chordToneSafeScale = afeRotateMask12(relChordMask, chord.rootPc) & ~avoidMask;
    const allowChromaticApproach = !(groove.startsWith('pianosong') || groove === 'pop_16th_ballad');
    const approachTo = (target: number, prev = rootMidi) =>
      resolveSafeBassApproach(rootMidi, target, scale, fifth, allowChromaticApproach, avoidMask, prev);
    let lastPitch = rootMidi;

    const humanizeMax = contract.humanizeMaxBeats ?? 0.01;
    const pushBass = (
      midi: number,
      straightBeat: number,
      durBeats: number,
      vel: number,
      action: BassAction
    ) => {
      const entry = straightBeat === scoreStart;
      const gridBeat = entry ? bassEntry : straightBeat;
      if ((!entry && gridBeat <= bassEntry) || gridBeat >= pickupLimit) return;
      const grid = kickGridAt(gridBeat), bit = beatBit(gridBeat);
      if (grid.solo & bit) return;
      const barIdx = Math.floor(gridBeat / 4);
      const barPlan = params.plan?.bars[barIdx];
      const beatInBar = gridBeat - barIdx * 4;
      const pulse = followKit && !!(grid.pulse & bit);
      // Lock Bass to feathered stripped Beat-1/3 kicks, Beat-4 fill_in entrance, and Beat-3 stop/section-fill anchors (0ms flam!)
      const ensembleDrumAnchor =
        drumsEnabled && (
          (mode === 'stripped' && groove !== 'pianosong' && (beatInBar === 0 || beatInBar === 2)) ||
          (mode === 'fill_in' && beatInBar === 3) ||
          (mode === 'drum_drop' && beatInBar === 2) ||
          (barPlan?.drumFill.mode === 'section_2beat' && beatInBar === 2)
        );
      const lockKick =
        ensembleDrumAnchor ||
        (!!(grid.kicks & bit) && (pulse || (beatInBar === 0 && (groove === 'jazz_bossa' || groove === 'jazz' || groove === 'pianosong_cinematic')))) ||
        (groove === 'jazz' && beatInBar % 1 === 0 && !!(grid.kicks & bit)) ||
        (beatInBar === 2 && !!(grid.kicks & bit) && (groove === 'jazz_bossa' || groove === 'pop' || groove === 'pianosong_cinematic'));
      const independentPulse = pulse && !lockKick;
      const jitter = !lockKick && !independentPulse && humanizeMax > 0 ? (rng() * 2 - 1) * humanizeMax : 0;
      const earliest = Math.max(chord.timing?.gridStart ?? 0, mode === 'fill_in' ? barStart + 3 : mode ? barStart : 0);
      const remaining = Math.min(change, cut) - gridBeat;
      if (remaining <= 0.04) return;
      const backbeat = Math.floor(gridBeat / 4) * 4 + 2;
      const snare = groove === 'rnb_halftime' && drumsEnabled && mode !== 'stripped' && mode !== 'fill_in' &&
        (kit.snareMask & (1 << 8)) && gridBeat < backbeat ? backbeat : Infinity;
      const gate = Math.max(0.10, durBeats);
      const velJitter = Math.round((rng() * 2 - 1) * 3);
      lastPitch = Math.max(regLo - 1, Math.min(55, midi));
      bassNotes.push({
        id: `bass-${noteCounter++}`,
        chordId: chord.id,
        midi: lastPitch,
        startBeat: gridBeat,
        durationBeats: Math.min(gate, remaining - 0.02, snare - 0.08 - gridBeat),
        lockKick, independentPulse, jitter, gate, earliest, change, cut, snare,
        velocity: Math.max(34, Math.min(108, Math.round(vel + velJitter))),
        ...action,
      });
      bassActiveBars.add(Math.floor(straightBeat / 4) + 1);
      prevBassMidi = rootMidi;
    };

    if (mode === 'fill_in') {
      // Wait for the drummer's Beat-4 fill-in entrance instead of jumping in 3 beats early on Beat 1.
      // Anchor on written rootMidi/bassPc for a solid V->I band drop-in; PianoSong stays silent for solo space.
      if (groove === 'pianosong' || groove === 'pianosong_cinematic') return;
      const beat4 = barStart + 3;
      if (beat4 >= scoreStart && beat4 < scoreStart + scoreDuration) {
        pushBass(rootMidi, beat4, 0.85, velBase - 6, ROOT);
      }
      return;
    }
    const isFullDrumFillBar = (barNum: number) => {
      const m = params.plan?.bars[barNum - 1]?.drumFill.mode;
      return m === 'phrase_1beat' || m === 'section_2beat';
    };
    if (!simpleTexture && chord.directive?.approach && mode !== 'drum_drop' && scoreDuration >= 1) {
      if (groove !== 'jazz' && isFullDrumFillBar(chord.bar)) {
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
    // Piano pedals cover the whole written slot. Only a quiet, resolving dominant
    // may add a pickup in a stripped verse. Keep the full gate if beat four is reserved.
    const quietDominant = isTonicizationDom && barEnergy >= 0.45 && barEnergy < 0.62;
    const approachBeat = scoreStart + scoreDuration - 1;
    const pedalApproach = sustained && !simpleTexture && scoreDuration >= 4 && nextRootMidi !== rootMidi &&
      (quietDominant || (mode !== 'stripped' && barEnergy >= 0.62)) &&
      approachBeat > bassEntry && approachBeat < pickupLimit && approachBeat < cut && !reserved(approachBeat);
    if (mode === 'stripped' && !pedalApproach) {
      if (scoreStart % 4 === 0 || chord.bassPc !== chords[idx-1]?.bassPc) {
        const nextDir = chords[idx + 1]?.directive?.drum;
        const nextEntersBand = nextDir === 'groove' || nextDir === 'drive';
        if ((groove === 'jazz' || groove === 'jazz_bossa') && scoreDuration >= 4) {
          // Authentic Jazz 2-Feel on stripped Verse/Bridge, with 2->4 ramp into full swing
          pushBass(rootMidi, scoreStart, 1.88, velBase - 6, ROOT);
          pushBass(fifth, scoreStart + 2, nextEntersBand && !simpleTexture ? 0.90 : 1.85, velBase - 10, FIFTH);
          if (nextEntersBand && !simpleTexture) {
            pushBass(approachTo(nextRootMidi, fifth), scoreStart + 3, 0.85, velBase - 8,
              { role: 'pickup_4a', intent: 'approach', ...nextLanding });
          }
        } else if (!simpleTexture && groove === 'pop' && scoreDuration >= 4) {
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
    const safeScale = scale & ~avoidMask;
    // Jazz quarter-note passing walks allow the diatonic major 2nd (9th) even above a minor 3rd.
    const hasB2 = chord.intervals.some(iv => iv % 12 === 1);
    const walkSafeScale = !hasB2 ? (scale & ~(avoidMask & ~(1 << normPc(chord.rootPc + 2)))) : safeScale;
    const pickSafeMidi = (cand: number, fb: number, mask = safeScale) =>
      cand >= 33 && cand <= 55 && (mask & (1 << normPc(cand))) ? cand : fb;
    for (let offset = 0; offset < windowLength; offset += sustained ? scoreDuration : 4) {
      const length = sustained ? scoreDuration : Math.min(4, windowLength - offset);
      // A repeated bar inside a long chord resolves back to the same slot.
      const landing = offset + length >= windowLength ? nextLanding : { targetSlot: idx, targetMidi: rootMidi };
      const target = landing.targetMidi;
      const pattern = followKit
        ? (simpleTexture
            ? kickBassPatternSimple(groove, drumVariant, scoreStart + offset)
            : kickBassPattern(groove, drumVariant, scoreStart + offset))
        : (simpleTexture
            ? bassPatternSimple(groove, length)
            : bassPattern(groove, length));
      for (let si = 0; si < pattern.length; si++) {
        const stroke = pattern[si];
        const sb = scoreStart + offset + stroke.beat;
        if (followKit && (sb >= gridEnd || (sb !== scoreStart && stroke.degree !== 'approach' &&
            !(kickGridAt(sb).pulse & beatBit(sb))))) continue;
        const bar = Math.floor(sb / 4) + 1;
        if (stroke.degree === 'approach' && (
            (groove !== 'jazz' && isFullDrumFillBar(bar)) ||
            (groove === 'jazz_bossa' && (fillBarsSet.has(bar) || target === rootMidi)) ||
            ((groove === 'boombap' || groove === 'pop_16th_ballad') && target === rootMidi))) continue;
        const anchorFifth = groove === 'boombap' && stroke.degree === 'fifth' && bar % 2 === 1;
        // Dynamic Pop density: low-energy verses thin weak offbeat 8ths into quarter-note groove + tail approach
        const isLastPopStep = stroke.degree === 'strong_eighth' && stroke.beat >= length - 0.51;
        if (stroke.degree === 'strong_eighth' && barEnergy < 0.68 && stroke.beat % 1 !== 0 && !isLastPopStep) {
          continue;
        }
        // Studio Pop breathing pocket: open Beat 2& on odd groove bars, open Beat 1& on even groove / odd drive bars,
        // and leave Beat 4 clear on fill bars so the drummer's tom fill breathes before the 4& pickup.
        if (!simpleTexture && stroke.degree === 'strong_eighth' && sb !== scoreStart) {
          const beatInBar = sb % 4;
          if (mode === 'groove' && barEnergy < 0.90) {
            if (bar % 2 === 1 && beatInBar === 1.5) continue;
            if (bar % 2 === 0 && beatInBar === 0.5) continue;
          } else if (mode === 'drive' && bar % 2 === 1 && beatInBar === 0.5) {
            continue;
          }
          if ((mode === 'groove' || mode === 'drive') && isFullDrumFillBar(bar) &&
              (beatInBar === 3.0 || (params.plan?.bars[bar - 1]?.drumFill.mode === 'section_2beat' && beatInBar >= 3.0))) {
            continue;
          }
        }
        if (!anchorFifth && stroke.chance < 1 && rng() >= stroke.chance) continue;
        let pitch = rootMidi;
        let action: BassAction = ROOT;
        let accent = stroke.accent;
        let gate = stroke.gate;
        const jazzWalk4 = groove === 'jazz' && !simpleTexture && length >= 4 && chord.bassPc === chord.rootPc;
        let walkContour = jazzWalk4 ? (((bar + (seed & 7)) % 4 + 4) % 4) : 0;
        if (jazzWalk4) {
          const delta = target - rootMidi;
          if (isLocalBorrow) {
            // +0 local borrow: stay faithful to declared chord tones (1-3-5 or 1-5-3) before Beat-4 approach.
            walkContour = (walkContour & 1) ? 3 : 0;
          } else {
            if (delta >= 3 && walkContour === 2) walkContour = (bar & 1) ? 1 : 0;
            else if (delta <= -3 && walkContour === 1) walkContour = (bar & 1) ? 2 : 3;
            if (isTonicizationDom && landing.targetSlot === nextSlot && walkContour === 3 && Math.abs(delta) >= 3) {
              walkContour = delta >= 3 ? ((bar & 1) ? 1 : 0) : ((bar & 1) ? 2 : 0);
            }
          }
        }
        switch (stroke.degree) {
          case 'third': {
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
            break;
          }
          case 'fifth': {
            if (groove === 'jazz') {
              const def5 = walkingTone(chord.rootPc + fifthIv, lastPitch, target, regLo);
              const def3b = walkingTone(thirdPc, lastPitch, target, regLo);
              if (walkContour === 1 || walkContour === 3) {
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
                  pickSafeMidi(target - dir * 2, -1, bridgeMask),
                  pickSafeMidi(target - dir * 3, -1, bridgeMask),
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
              action = walkContour === 0 ? { role: 'fifth', intent: 'walk' } : WALK;
            } else if (groove === 'jazz_bossa' && !simpleTexture) {
              // Smooth 2-Feel Beat-3 voice leading inside A1..B2 (33..47): pick closest of 5th or 3rd to midpoint.
              const mid = (rootMidi + target) * 0.5;
              const cand3 = chordToneAbove(chord.rootPc, thirdIv, rootMidi, 47);
              const cost5 = Math.abs(fifth - rootMidi) + Math.abs(fifth - mid) + (fifth === rootMidi ? 10 : 0);
              const cost3 = Math.abs(cand3 - rootMidi) + Math.abs(cand3 - mid) + (cand3 === rootMidi ? 10 : 0) + (bar % 2 === 0 ? 1 : 0);
              pitch = cost3 < cost5 ? cand3 : fifth;
              action = pitch === fifth ? FIFTH : ANSWER;
            } else if (!simpleTexture && (groove === 'rnb' || groove === 'boombap') && bar % 2 === 0 && chord.intervals.includes(10)) {
              // Prefer the authentic downward whole-step b7 pocket move (root - 2) over a +10st leap.
              const lowB7 = rootMidi - 2;
              if (lowB7 >= 33 && !(avoidMask & (1 << normPc(lowB7)))) {
                pitch = lowB7;
                action = ANSWER;
              } else {
                pitch = fifth;
                action = altered ? ANSWER : FIFTH;
              }
            } else {
              pitch = fifth;
              action = altered ? ANSWER : FIFTH;
            }
            break;
          }
          case 'chromatic':
            if (target === rootMidi) {
              action = WALK;
              const down = target - 2;
              const up = target + 2;
              const repeatMask = isLocalBorrow ? chordToneSafeScale : safeScale;
              if (down >= 33 && (repeatMask & (1 << normPc(down)))) pitch = down;
              else if (up <= 55 && (repeatMask & (1 << normPc(up)))) pitch = up;
              else pitch = (avoidMask & (1 << normPc(fifth))) ? rootMidi : fifth;
            } else {
              pitch = nearestApproach(rootMidi, lastPitch, target, scale, avoidMask, true);
              action = { role: 'walking_step',
                intent: Math.abs(pitch - target) === 1 ? 'chromatic' : 'approach', ...landing };
            }
            break;
          case 'approach':
            pitch = approachTo(target, lastPitch);
            action = { role: 'pickup_4a', intent: 'approach', ...landing };
            break;
          case 'strong_eighth':
            accent = sb % 2 === 0 ? 8 : (sb % 1 !== 0 ? -11 : 0);
            if (barEnergy < 0.68 && stroke.beat % 1 === 0) {
              gate = 0.88;
            }
            if (isLastPopStep && target !== rootMidi) {
              pitch = approachTo(target, lastPitch);
              accent = -4;
              action = { role: 'pickup_4a', intent: 'approach', ...landing };
            } else if (!simpleTexture && isLastPopStep && target === rootMidi && length >= 4 && mode !== undefined && fifth !== rootMidi) {
              pitch = fifth;
              accent = -6;
              action = altered ? ANSWER : FIFTH;
            } else if (!simpleTexture && barEnergy >= 0.88 && length >= 4 && target !== rootMidi && sb % 4 === 3.0) {
              pitch = fifth;
              accent = -2;
              action = altered ? ANSWER : FIFTH;
            } else if (sb > scoreStart && sb % 4 === 2.5 && (barEnergy > 0.85 || (!simpleTexture && mode !== undefined && barEnergy >= 0.72 && bar % 2 === 0))) {
              pitch = fifth;
              action = altered ? ANSWER : FIFTH;
            }
            break;
          case 'pedal':
            action = PEDAL;
            if (mode === 'stripped') accent = -8;
            if (pedalApproach) gate = length - 1.05;
            break;
        }
        pushBass(pitch, sb, gate, velBase + accent, action);
        if (stroke.degree === 'pedal' && pedalApproach) {
          const fallback = approachTo(target, lastPitch);
          const approachPitch = quietDominant
            ? nearestApproach(fallback, lastPitch, target, scale, avoidMask, false) : fallback;
          pushBass(approachPitch, approachBeat, 0.88, velBase - 10,
            { role: 'walking_step', intent: 'approach', ...landing });
        }
      }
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

  return { blocks, contract, drumsEnabled, bassTimbre: profile.timbre, bassProgram: profile.gmProgram };
}

/** Chord ownership follows the written slot, including anticipations and held bass. */
export function bassScoreBlocks(params: BassOptions & { plan: ArrangementPlan }, blockBars: BlockBars = 4) {
  return createBassWriter(params).blocks(blockBars);
}

/** L2 collects straight, unwarped events only when a full score is requested. */
export function generateBassScore(params: BassOptions, blockBars: BlockBars = 4) {
  const { blocks, contract, drumsEnabled, bassTimbre, bassProgram } = createBassWriter(params);
  const bassNotes: BassStrokeIntent[] = [];
  const bassActiveBars = new Set<number>();
  for (const block of blocks(blockBars)) {
    bassNotes.push(...block.bassNotes);
    for (const bar of block.bassActiveBars) bassActiveBars.add(bar);
  }
  return { bassNotes, contract, drumsEnabled, bassActiveBars, activeBassEnabled: bassNotes.length > 0,
    bassTimbre, bassProgram };
}

/** L3. Locks share the kick clock. Gates remain finger lengths, capped
 * by the actual harmony change, planned cut and halftime snare breath. */
export function performBass(score: ReturnType<typeof generateBassScore>, warp: WarpBeatFn, bpm: number) {
  const { contract, drumsEnabled } = score;
  const boundary = (beat: number) => warp(beat, 'HARMONY', contract, false, bpm);
  const notes: BassNoteEvent[] = [];
  for (const { lockKick, independentPulse, jitter, earliest, change, cut, gate, snare, ...note } of score.bassNotes) {
    const on = warp(note.startBeat, lockKick || independentPulse ? 'DRUM_KICK' : 'BASS', contract, drumsEnabled, bpm);
    const startBeat = Math.max(boundary(earliest), Math.round((on + jitter) * 10000) / 10000);
    const remaining = Math.min(boundary(change), cut) - startBeat;
    if (remaining <= 0.04) continue;
    const length = Math.min(gate, remaining - 0.02, startBeat < snare - 0.08 ? snare - 0.08 - startBeat : Infinity);
    notes.push({ ...note, startBeat, durationBeats: Math.round(length * 10000) / 10000 });
  }
  return notes;
}

// Standalone callers still receive performed events.
export function generateBassTrack(params: BassOptions & { tempoBpm: number; warpBeat: WarpBeatFn }) {
  const score = generateBassScore(params);
  const bassNotes = performBass(score, params.warpBeat, params.tempoBpm);
  return { bassNotes, bassActiveBars: score.bassActiveBars, activeBassEnabled: !!bassNotes.length,
    bassTimbre: score.bassTimbre, bassProgram: score.bassProgram };
}


