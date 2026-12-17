// Read-only comprehensive BASS musicality audit across all 5 styles x 10 grooves x Simple/Complex/PAD-on.
// Usage: bun scripts/audit-bass.ts [seeds=2000]
import { createArrangementPlan, generateArrangementScore, generateProgression, GROOVE_MODE_META,
  GROOVE_MODES, midiToNoteName, performArrangement, warpBeatByGrooveContract } from '../src/engine/harmonyEngine';
import { afeAbsoluteChordScale } from '../src/engine/kb/afeKb';
import { bassFillStrokes, type BassFillId } from '../src/engine/bassPattern';
import { bassApproachAvoidMask, BASS_STYLE_PROFILES } from '../src/engine/bassPadEngine';
import { exportProgressionToMidiBytes } from '../src/engine/midiExport';
import { MIDI_PPQN } from '../src/engine/midiNotes';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import type { BassNoteEvent, ChordEvent, GrooveModeId, ProgressionResult } from '../src/engine/types';
import { midiTracks } from '../tests/readMidi';
import { bassLandings } from './bass-landing';

const count = Number(process.argv[2] ?? 2000);
if (!Number.isSafeInteger(count) || count < 1 || count > 999999) throw new RangeError('Expected 1..999999 seeds');
const tick = (beat: number) => Math.round(beat * MIDI_PPQN);
const pc = (m: number) => ((m % 12) + 12) % 12;
const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) + '%' : '—');
const avg = (sum: number, n: number) => (n ? (sum / n).toFixed(2) : '—');

interface Example {
  seed: number;
  groove: GrooveModeId;
  bar: number;
  detail: string;
}

function pushSample(list: Example[], ex: Example, limit = 8) {
  if (list.length < limit) list.push(ex);
}

function rhythmStats() {
  return { soloKicksTotal: 0, soloKicksViolated: 0, anchors: 0, missingAnchors: 0,
    followHits: 0, followHolds: 0, followGaps: 0,
    locks: 0, missingLocks: 0, independentPulses: 0, fillInViolations: 0, popFillDownbeats: 0, outOfRegister: 0,
    dropAttackViolations: 0, drumDropOverrun: 0, stopBarOverrun: 0, soloOverrun: 0 };
}

interface GrooveStats extends ReturnType<typeof rhythmStats> {
  songs: number;
  totalBars: number;
  activeBars: number;
  tacetBars: number;
  strippedBars: number;
  fillInBars: number;
  fillInBeat1BassBars: number;
  grooveBars: number;
  driveBars: number;
  drumDropBars: number;
  notes: number;
  soundBeats: number;
  intents: Record<BassNoteEvent['intent'], number>;
  // Register
  midiHist: Uint32Array;
  below33: number;
  in33to47: number;
  in48to50: number;
  above50: number;
  // Chords & diversity
  activeChords: number;
  singlePitchChords: number;
  slashChords: number;
  slashFirstMatch: number;
  slashHighFifth: number;
  maxIdenticalPitchStreak: number;
  maxIdenticalPitchSeed: number;
  // Intervals
  intervalsTotal: number;
  intUnison: number;
  intStep: number;
  intThird: number;
  intFourthFifth: number;
  intTritone: number;
  intLeap8Plus: number;
  intOctavePlus: number;
  // Pop monotony
  bars7PlusNotes: number;
  // Kick lock & groove rhythm
  nonFollowKitKicksTotal: number;
  nonFollowKitKicksMatched: number;
  oddBarsActive: number;
  oddBarsPureRoot: number;
  evenBarsActive: number;
  evenBarsPureRoot: number;
  pocketGhosts: number;
  rayBrownSkips: number;
  rayBrownBreaksLeadingTone: number;
  rayBrownBeatInBarSum: number;
  // Jazz walking specific
  jazzWalk4Bars: number;
  jazzWalkConsecutiveDup: number;
  jazzWalkLeap8Plus: number;
  jazzWalkChromaticToNextExact1: number;
  jazzWalkChromaticTotal: number;
  // Harmony & approach safety
  outOfScaleTotal: number;
  outOfScaleNonChromatic: number;
  h44AvoidHits: number;
  bassAvoidHits: number;
  jazzPassingSeconds: number;
  alteredChords: number;
  alteredBadP5Hits: number;
  sus4BadM3Hits: number;
  approachTotal: number;
  approachRest: number;
  chromaticRest: number;
  lhExact: number;
  lhOctave: number;
  changedLandings: number;
  interruptedLandings: number;
  approachLandsSameAsNextRoot: number;
  approachSameAsPrevNote: number;
  approachLargeJump5Plus: number;
  // Cross-track collisions
  compBelowOrUnison: number;
  compLowMud: number;
  compM2Rub: number;
  compB9Clash: number;
  compB9Entry: number;
  compB9WalkTail: number;
  compB9Second: number;
  bassGe48OverComp: number;
  crossHarmonyBassLeak: number;
  padBadGap: number;
  padB9Clash: number;
  padParallel5or8: number;
  // Pickup & boundaries
  compPickupSlotsWithBass: number;
  compPickupVacuumSumBeats: number;
  compPickupVacuumGeHalfBeat: number;
  bigFillNonStopBars: number;
  bigFillNonStopNotesInBeat4: number;
  // Hardware / SAM5504
  velMin: number;
  velMax: number;
  velSum: number;
  velBelow40: number;
  shortGateBelow65ms: number;
  shortGateBelow45ms: number;
  // Section stats
  secActive: Record<string, { bars: number; active: number; notes: number; velSum: number }>;
  // M3 line
  m3Slots: number;
  m3MonotonicOk: number;
  m3Broken: number;
}

function makeGrooveStats(): GrooveStats {
  return {
    songs: 0, totalBars: 0, activeBars: 0, tacetBars: 0, strippedBars: 0, fillInBars: 0, fillInBeat1BassBars: 0,
    grooveBars: 0, driveBars: 0, drumDropBars: 0, notes: 0, soundBeats: 0,
    intents: { anchor: 0, answer: 0, walk: 0, approach: 0, chromatic: 0 },
    midiHist: new Uint32Array(128), below33: 0, in33to47: 0, in48to50: 0, above50: 0,
    activeChords: 0, singlePitchChords: 0, slashChords: 0, slashFirstMatch: 0, slashHighFifth: 0,
    maxIdenticalPitchStreak: 0, maxIdenticalPitchSeed: 0,
    intervalsTotal: 0, intUnison: 0, intStep: 0, intThird: 0, intFourthFifth: 0, intTritone: 0, intLeap8Plus: 0, intOctavePlus: 0,
    bars7PlusNotes: 0,
    ...rhythmStats(),
    nonFollowKitKicksTotal: 0, nonFollowKitKicksMatched: 0,
    oddBarsActive: 0, oddBarsPureRoot: 0, evenBarsActive: 0, evenBarsPureRoot: 0,
    pocketGhosts: 0, rayBrownSkips: 0, rayBrownBreaksLeadingTone: 0, rayBrownBeatInBarSum: 0,
    jazzWalk4Bars: 0, jazzWalkConsecutiveDup: 0, jazzWalkLeap8Plus: 0,
    jazzWalkChromaticToNextExact1: 0, jazzWalkChromaticTotal: 0,
    outOfScaleTotal: 0, outOfScaleNonChromatic: 0, h44AvoidHits: 0, bassAvoidHits: 0, jazzPassingSeconds: 0,
    alteredChords: 0, alteredBadP5Hits: 0, sus4BadM3Hits: 0,
    approachTotal: 0, approachLandsSameAsNextRoot: 0, approachSameAsPrevNote: 0, approachLargeJump5Plus: 0,
    approachRest: 0, chromaticRest: 0, lhExact: 0, lhOctave: 0, changedLandings: 0, interruptedLandings: 0,
    compBelowOrUnison: 0, compLowMud: 0, compM2Rub: 0, compB9Clash: 0, bassGe48OverComp: 0, crossHarmonyBassLeak: 0,
    compB9Entry: 0, compB9WalkTail: 0, compB9Second: 0,
    padBadGap: 0, padB9Clash: 0, padParallel5or8: 0,
    compPickupSlotsWithBass: 0, compPickupVacuumSumBeats: 0, compPickupVacuumGeHalfBeat: 0,
    bigFillNonStopBars: 0, bigFillNonStopNotesInBeat4: 0,
    velMin: 127, velMax: 0, velSum: 0, velBelow40: 0, shortGateBelow65ms: 0, shortGateBelow45ms: 0,
    secActive: {}, m3Slots: 0, m3MonotonicOk: 0, m3Broken: 0,
  };
}

const byGroove = Object.fromEntries(GROOVE_MODES.map(g => [g, makeGrooveStats()])) as Record<GrooveModeId, GrooveStats>;
const simpleByGroove = Object.fromEntries(GROOVE_MODES.map(g => [g, {
  ...rhythmStats(), songs: 0, activeBars: 0, notes: 0, nonRootNotes: 0, uniquePcBarsSum: 0,
}]));

const examples: Record<string, Example[]> = {
  soloKick: [], missingAnchor: [], missingLock: [], fillIn: [], popBeat4: [], outOfRegister: [],
  dropAttack: [], dropOverrun: [], stopOverrun: [], soloOverrun: [],
  fillInBeat1: [], phrase: [],
  rayBrownBroken: [],
  jazzWalkLeap: [],
  jazzWalkDup: [],
  outOfScaleNonChrom: [],
  h44Avoid: [],
  bassAvoid: [],
  alteredBadP5: [],
  approachBad: [],
  landingChanged: [],
  landingRest: [],
  compCollision: [],
  compB9: [],
  bassGe48Comp: [],
  crossHarmonyLeak: [],
  padIssue: [],
  shortGate: [],
  tacetCompNoLh: [],
  popMonotony: [],
  m3Broken: [],
  below33: [],
  above50: [],
};

const fillCounts: Record<string, Partial<Record<BassFillId, number>>> = { simple: {}, complex: {} };
let invalidPhrases = 0;
let monoOverlapsSmf = 0;
let monoOverlaps = 0, brokenTargets = 0;
let jazzApproachViolations = 0;
const pianoAutoStats = {
  cantabileSongs: 0, cantabileForcedOnNotes: 0, cantabileAutoNotes: 0, cantabileForcedOnCompGapsGe1b: 0, cantabileAutoCompGapsGe1b: 0,
  cinematicSongs: 0, cinematicForcedOnNotes: 0, cinematicAutoNotes: 0,
};
let tacetWithCompBars = 0;
let tacetCompMissingLhBass = 0;

function countCompGapsGe1b(song: ProgressionResult): number {
  let gaps = 0;
  for (let i = 0; i < song.chords.length - 1; i++) {
    const a = song.chords[i], b = song.chords[i + 1];
    if (a.cycleIndex !== b.cycleIndex || a.directive?.hold || b.directive?.hold || a.directive?.drum === 'tacet') continue;
    const na = song.notes.filter(n => n.chordId === a.id);
    const nb = song.notes.filter(n => n.chordId === b.id);
    if (!na.length || !nb.length) continue;
    const endA = Math.max(...na.map(n => n.startBeat + n.durationBeats));
    const startB = Math.min(...nb.map(n => n.startBeat));
    if (startB - endA >= 1.0 - 1e-4) gaps++;
  }
  return gaps;
}

// Pair written hits with the performed notes by ID. Rounding a swung kick to the
// closest sixteenth can put it in a different slot or in a replaced part of a fill.
function auditRhythm(cfg: ProgressionResult['config']) {
  const plan = createArrangementPlan(cfg);
  const score = generateArrangementScore(plan);
  const song = performArrangement(score);
  const { kit, contract } = plan;
  const g = cfg.groove, simple = cfg.textureComplexity === 'simple';
  const st = byGroove[g], stats = simple ? simpleByGroove[g] : st;
  const report = (key: string, bar: number, detail: string) => pushSample(examples[key], {
    seed: cfg.seed, groove: g, bar, detail: `${cfg.textureComplexity} ${kit.code} ${detail}`,
  });
  const playedKicks = new Map(song.drums.filter(d => d.piece === 'kick').map(d => [d.id, tick(d.startBeat)]));
  const bassTicks = song.bassNotes.map(n => tick(n.startBeat));
  const playedBass = new Map(song.bassNotes.map((n, i) => [n.id, bassTicks[i]]));
  const landings = bassLandings(song);
  for (const { state } of landings.values()) {
    if (state === 'changed' || state === 'interrupted') ++brokenTargets;
  }
  for (let i = 1; i < bassTicks.length; ++i) {
    const prev = song.bassNotes[i - 1];
    if (tick(prev.startBeat + prev.durationBeats) >= bassTicks[i]) ++monoOverlaps;
  }
  const entries = new Map(plan.slots.map(s => [s.harmony.id, s.timing.bassGridStart]));
  const bassAt = new Map(score.bassScore.bassNotes.map(n => [n.startBeat, n]));
  const project = (beat: number) => tick(warpBeatByGrooveContract(beat, 'HARMONY', contract, false, cfg.tempoBpm));
  const sounds = (notes: readonly Pick<BassNoteEvent, 'startBeat' | 'durationBeats'>[], from: number, until: number) =>
    notes.some(n => tick(n.startBeat + n.durationBeats) > from && tick(n.startBeat) < until);
  const kicks = new Map<number, number>();
  for (const hit of score.drumScore.hits) {
    if (hit.piece !== 'kick') continue;
    const kt = playedKicks.get(hit.id);
    if (kt === undefined) continue;
    const b = plan.bars[hit.bar - 1], even = b.kickGrid.even;
    const step = hit.straightBeatInBar * 4, bit = Number.isInteger(step) ? 1 << step : 0;
    const at = (hit.bar - 1) * 4 + hit.straightBeatInBar;
    kicks.set(at, kt);
    // A replacement fill can supply an anchor. Only the surviving regular
    // row owes the original kit its authored follow and drummer-only masks.
    const solo = even ? kit.drum_only_kick_mask_b : kit.drum_only_kick_mask_a;
    if ((b.kickGrid.solo | (hit.isFill ? 0 : solo)) & bit) {
      // Every groove reserves these attacks, including pedal bass and split chords.
      ++stats.soloKicksTotal;
      if (bassTicks.some(bt => Math.abs(bt - kt) < 24) || bassAt.has(at)) {
        ++stats.soloKicksViolated;
        report('soloKick', hit.bar, `drummer-only step ${step} doubled by bass`);
      }
    } else if (contract.bassFeel !== 'kick_lock' && !hit.isFill && !simple && !b.fill &&
        (b.drum === 'groove' || b.drum === 'drive') &&
        ((even ? kit.bass_follow_mask_b : kit.bass_follow_mask_a) & bit)) {
      ++st.nonFollowKitKicksTotal;
      if (bassTicks.some(bt => Math.abs(bt - kt) <= 24)) ++st.nonFollowKitKicksMatched;
    }
  }
  for (const b of plan.bars) {
    const start = (b.bar - 1) * 4, end = start + 4;
    const grid = b.kickGrid;
    const followBar = b.audible && contract.bassFeel === 'kick_lock' && (b.drum === 'groove' || b.drum === 'drive');
    if (followBar) {
      // A fill replaces only the tail. Also check the plan against the original
      // kit so dropping a pulse from both score and grid cannot hide a miss.
      const kept = (1 << b.drumFill.cutStep) - 1;
      const pulse = kept & (grid.even ? kit.bass_follow_mask_b : kit.bass_follow_mask_a) &
        ~(grid.even ? kit.drum_only_kick_mask_b : kit.drum_only_kick_mask_a);
      if (grid.pulse !== pulse || grid.anchors !== (pulse & (grid.even ? kit.kickMaskB : kit.kickMaskA))) {
        ++stats.missingLocks;
        report('missingLock', b.bar, 'kick grid lost the authored follow mask before fill takeover');
      }
    }
    // An anchor guarantees a kick. A sparse or walking Bass may rest there.
    for (let step = 0; step < 16; ++step) {
      const bit = 1 << step;
      const at = start + step / 4;
      if ((grid.solo & bit) && !kicks.has(at)) {
        ++stats.soloKicksViolated;
        report('soloKick', b.bar, `drummer-only step ${step} has no kick`);
      }
      if (grid.anchors & bit) {
        ++stats.anchors;
        if (!(grid.kicks & bit) || (grid.solo & bit) || kicks.get(at) !== project(at)) {
          ++stats.missingAnchors;
          report('missingAnchor', b.bar, `${b.drum} step ${step}: planned ${project(at)} kick ${kicks.get(at)}`);
        }
      }
      if (!followBar || !(grid.pulse & bit)) continue;
      const slot = plan.slots.find(s => s.timing.scoreStart <= at && at < s.timing.scoreStart + s.timing.scoreDuration);
      if (!slot?.bass || slot.bassSparse) continue;
      const bass = bassAt.get(at), target = project(at);
      const aligned = grid.anchors & bit ? bass?.lockKick && kicks.get(at) === target :
        bass?.independentPulse && !kicks.has(at);
      if (bass && aligned && playedBass.get(bass.id) === target) {
        ++stats.followHits;
        continue;
      }
      const held = song.bassNotes.find(n => tick(n.startBeat) < target && tick(n.startBeat + n.durationBeats) > target);
      if (held) ++stats.followHolds;
      else ++stats.followGaps;
      // Only the planned bridge pedal can replace a fresh attack.
      const ch = slot.harmony;
      if (!(ch.directive?.bridgeBar && ch.directive.approach && held?.role === 'pedal' &&
          held.chordId === ch.id && pc(held.midi) === ch.bassPc)) {
        ++stats.missingLocks;
        report('missingLock', b.bar, `step ${step}: ${held ? 'unexpected sustain' : 'missing attack'}`);
      }
    }
    if (b.drum === 'fill_in') {
      const entry = !g.startsWith('pianosong') && b.audible && cfg.drumFillEnabled !== false ? start + 3 : undefined;
      const until = entry ?? end;
      if (b.bassEntryBeat !== entry || (entry !== undefined && !bassAt.get(entry)?.lockKick) ||
          score.bassScore.bassNotes.some(n => n.startBeat >= start && n.startBeat < until) ||
          sounds(song.bassNotes, tick(start), tick(until))) {
        ++stats.fillInViolations;
        report('fillIn', b.bar, entry === undefined ? 'bass in silent pickup' : 'expected a beat-four entrance with kick');
      }
    }
    // D6. Compare actual sounding intervals, including ties from a previous
    // bar. The bridge attack is shared, but the piano may retain RH layback.
    if (b.drum === 'drum_drop') {
      const at = start + 2;
      const attack = project(at), endTick = tick(end);
      const slot = plan.slots.find(s => s.timing.scoreStart === at);
      const bass = bassAt.get(at);
      const comp = song.notes.filter(n => n.chordId === slot?.harmony.id);
      if (b.attackBeat !== at || !slot?.attackOnce || !bass?.lockKick || bass.chordId !== slot.harmony.id ||
          pc(bass.midi) !== slot.harmony.bassPc || playedBass.get(bass.id) !== attack ||
          bassTicks.some(t => t > attack && t < endTick) ||
          new Set(comp.map(n => n.groupId)).size !== 1 || comp.some(n => n.gridTick !== tick(at))) {
        ++stats.dropAttackViolations;
        report('dropAttack', b.bar, 'expected one beat-three bridge attack with kick, bass and comp');
      }
      const cut = b.releaseBeat === undefined ? undefined : project(b.releaseBeat);
      if (cut === undefined || cut <= attack || cut >= tick(start + 3) ||
          [song.bassNotes, song.notes, song.padNotes].some(track => sounds(track, cut, endTick)) ||
          song.pedals.some(p => tick(p.startBeat) < endTick && tick(p.endBeat) > cut)) {
        ++stats.drumDropOverrun;
        report('dropOverrun', b.bar, `invalid drop release or backing still sounding past tick ${cut}`);
      }
    } else if (b.stop && sounds(song.bassNotes, tick(start + 2.98), tick(end))) {
      ++stats.stopBarOverrun;
      report('stopOverrun', b.bar, 'bass overran ordinary stop');
    } else if (b.transition === 'solo' && sounds(song.bassNotes, tick(start + 3), tick(end))) {
      ++stats.soloOverrun;
      report('soloOverrun', b.bar, 'bass sounding during beat-four piano solo');
    }
  }
  const [lo, hi] = contract.bassRegisterMidi;
  const tails = new Map<number, typeof score.bassScore.bassNotes>();
  for (const n of score.bassScore.bassNotes) {
    const b = plan.bars[Math.floor(n.startBeat / 4)];
    const beat = n.startBeat % 4;
    if (n.fillId) {
      const tail = tails.get(b.bar) ?? [];
      tail.push(n);
      tails.set(b.bar, tail);
    }
    if (!b.allowBassApproach && (n.targetSlot !== undefined || n.ghost)) {
      ++invalidPhrases;
      report('phrase', b.bar, 'lead-in or ghost in a reserved bar');
    }
    const walking = contract.bassFeel === 'walking_4' && n.intent !== 'anchor';
    if (n.midi < lo || n.midi > (walking ? 55 : hi)) {
      ++stats.outOfRegister;
      report('outOfRegister', b.bar, `${n.role} MIDI ${n.midi} at ${beat}`);
    }
    const step = beat * 4, bit = Number.isInteger(step) ? 1 << step : 0;
    const kt = kicks.get(n.startBeat), bt = playedBass.get(n.id);
    const anchor = !!(b.kickGrid.anchors & bit);
    if (n.lockKick) ++stats.locks;
    if (anchor !== n.lockKick || (n.lockKick && (kt === undefined || kt !== bt))) {
      ++stats.missingLocks;
      report('missingLock', b.bar, `${b.drum} step ${step}: anchor=${anchor} lock=${n.lockKick} kick=${kt} bass=${bt}`);
    }
    const independent = contract.bassFeel === 'kick_lock' && !!(b.kickGrid.pulse & ~b.kickGrid.kicks & bit);
    if (independent !== n.independentPulse || (independent && (n.lockKick || kt !== undefined || bt !== project(n.startBeat)))) {
      ++stats.missingLocks;
      report('missingLock', b.bar, `inconsistent independent pulse at step ${step}`);
    }
    if (n.independentPulse) ++stats.independentPulses;
    if (b.drum !== 'groove' && b.drum !== 'drive') continue;
    const entry = entries.get(n.chordId) === n.startBeat;
    if (!simple && g === 'pop' && b.fill === 2 && !b.stop && !entry && beat === 3) {
      ++stats.popFillDownbeats;
      report('popBeat4', b.bar, 'bass reattack on beat four of a section fill');
    }
    // Compare L1 with the original kit up to the takeover. After that point
    // the drummer's old mask no longer describes the surviving attacks.
    if (contract.bassFeel !== 'kick_lock' || step >= b.drumFill.cutStep) continue;
    const even = b.kickGrid.even;
    const follow = even ? kit.bass_follow_mask_b : kit.bass_follow_mask_a;
    const writtenKicks = even ? kit.kickMaskB : kit.kickMaskA;
    const kitPulse = !!(follow & ~writtenKicks & bit);
    if (kitPulse !== independent || (!entry && n.targetSlot === undefined && (follow & bit) && !kitPulse && !n.lockKick)) {
      ++stats.missingLocks;
      report('missingLock', b.bar, `lost authored follow pulse at step ${step}`);
    }
  }
  for (const [bar, tail] of tails) {
    const fill = tail[0].fillId!;
    const b = plan.bars[bar - 1];
    const counts = fillCounts[simple ? 'simple' : 'complex'];
    counts[fill] = (counts[fill] ?? 0) + 1;
    const recipe = bassFillStrokes(fill, g === 'jazz');
    if ((b.barInSection + 1) % 4 || !b.allowBassApproach || tail.length !== recipe.length ||
        tail.at(-1)?.targetSlot === undefined || tail.some((n, i) =>
          n.fillId !== fill || n.startBeat % 4 !== recipe[i].beat || !playedBass.has(n.id))) {
      ++invalidPhrases;
      report('phrase', bar, fill + ' outside a phrase boundary or missing a performed stroke');
    }
  }
  return { song, landings, written: score.bassScore.bassNotes };
}

function analyzeSong(seed: number, { song, landings, written }: ReturnType<typeof auditRhythm>, checkPad: boolean, checkSmf: boolean) {
  const cfg = song.config;
  const g = cfg.groove;
  const st = byGroove[g];
  const plan = song.arrangementPlan!;
  const ghosts = new Set(written.filter(n => n.ghost).map(n => n.id));
  const quarters = new Map(written.filter(n => Number.isInteger(n.startBeat) && !n.ghost)
    .map(n => [n.id, Math.floor(n.startBeat / 4) + 1]));
  const bpm = cfg.tempoBpm;
  const msPerBeat = 60000 / bpm;
  st.songs++;
  st.totalBars += song.totalBars;

  // Map bar -> section profile
  const barSecProfile: string[] = [];
  if (song.songPalette) {
    for (const sec of song.songPalette.sections) {
      const tag = sec.slotRef === 'intro' ? 'intro' : sec.slotRef === 'outro' ? 'outro' : sec.profile;
      for (let b = 0; b < sec.bars; b++) barSecProfile.push(tag);
    }
  } else {
    for (let b = 0; b < song.totalBars; b++) barSecProfile.push('single');
  }

  // Group bass notes by bar and chordId
  const bassByBar = new Map<number, BassNoteEvent[]>();
  const bassByChord = new Map<string, BassNoteEvent[]>();
  for (const n of song.bassNotes) {
    const b = Math.floor(n.startBeat / 4) + 1;
    let bl = bassByBar.get(b);
    if (!bl) { bl = []; bassByBar.set(b, bl); }
    bl.push(n);
    let cl = bassByChord.get(n.chordId);
    if (!cl) { cl = []; bassByChord.set(n.chordId, cl); }
    cl.push(n);
  }

  // SMF monophonic check (first 200 seeds to keep runtime fast)
  if (checkSmf) {
    const [track] = midiTracks(exportProgressionToMidiBytes(song, 0));
    let activeBass = 0;
    for (const m of track.messages) {
      const ch = m.status & 15, op = m.status >> 4;
      if (ch !== 3) continue;
      if (op === 9 && (m.value ?? 0) > 0) {
        activeBass++;
        if (activeBass > 1) monoOverlapsSmf++;
      } else if (op === 8 || (op === 9 && (m.value ?? 0) === 0)) {
        activeBass--;
      }
    }
  }

  // Per-bar stats (D1, D2, D6)
  const chordByBar = new Map<number, ChordEvent[]>();
  for (const ch of song.chords) {
    let cl = chordByBar.get(ch.bar);
    if (!cl) { cl = []; chordByBar.set(ch.bar, cl); }
    cl.push(ch);
  }

  for (let bIdx = 0; bIdx < song.totalBars; bIdx++) {
    const barNum = bIdx + 1;
    const barPlan = plan.bars[bIdx];
    const dm = barPlan.drum;
    const secKey = barSecProfile[bIdx] ?? 'other';
    const secStat = st.secActive[secKey] ?? (st.secActive[secKey] = { bars: 0, active: 0, notes: 0, velSum: 0 });
    secStat.bars++;

    if (dm === 'tacet') st.tacetBars++;
    else if (dm === 'stripped') st.strippedBars++;
    else if (dm === 'fill_in') st.fillInBars++;
    else if (dm === 'groove') st.grooveBars++;
    else if (dm === 'drive') st.driveBars++;
    else if (dm === 'drum_drop') st.drumDropBars++;

    const bNotes = bassByBar.get(barNum) ?? [];
    if (bNotes.length > 0) {
      st.activeBars++;
      secStat.active++;
      secStat.notes += bNotes.length;
      for (const n of bNotes) secStat.velSum += n.velocity;
      if (bNotes.length >= 7) {
        st.bars7PlusNotes++;
        if (g === 'pop') {
          const pcs = new Set(bNotes.map(n => n.midi));
          if (pcs.size === 1) {
            pushSample(examples.popMonotony, {
              seed, groove: g, bar: barNum,
              detail: `${bNotes.length} notes all ${midiToNoteName(bNotes[0].midi)} (${secKey}, ${dm}, E=${barPlan.energy})`,
            });
          }
        }
      }
      if (dm === 'fill_in' && bNotes[0].startBeat - bIdx * 4 < 0.25) {
        st.fillInBeat1BassBars++;
        const firstDrum = song.drums.filter(d => d.bar === barNum).sort((a, b) => a.startBeat - b.startBeat)[0];
        pushSample(examples.fillInBeat1, {
          seed, groove: g, bar: barNum,
          detail: `fill_in (${secKey}): Bass enters at beat ${(bNotes[0].startBeat - bIdx * 4).toFixed(2)} (${midiToNoteName(bNotes[0].midi)}, dur=${bNotes[0].durationBeats.toFixed(2)}), first drum at ${firstDrum ? firstDrum.beatInBar.toFixed(2) : 'NONE'}`,
        });
      }
      // Odd vs even bar pure-root check on normal groove/drive non-fill single-chord bars
      const bChords = chordByBar.get(barNum) ?? [];
      if ((dm === 'groove' || dm === 'drive') && !barPlan.fill && bChords.length === 1 && (bChords[0].timing?.scoreDuration ?? bChords[0].durationBeats) >= 4) {
        const isOdd = barNum % 2 === 1;
        const allRoot = bNotes.every(n => pc(n.midi) === bChords[0].bassPc);
        if (isOdd) { st.oddBarsActive++; if (allRoot) st.oddBarsPureRoot++; }
        else { st.evenBarsActive++; if (allRoot) st.evenBarsPureRoot++; }
      }
    } else if (dm === 'tacet') {
      // Check whether Comp has LH bass anchor (36..47) when Bass is forced silent by tacet
      const bChords = chordByBar.get(barNum) ?? [];
      for (const ch of bChords) {
        if (ch.directive?.hold === 2) continue;
        const cNotes = song.notes.filter(n => n.chordId === ch.id && n.articulation !== 'passing');
        if (cNotes.length > 0) {
          tacetWithCompBars++;
          const hasLhAnchor = cNotes.some(n => n.hand === 'LH' && n.midi >= 36 && n.midi <= 47 && pc(n.midi) === ch.bassPc);
          if (!hasLhAnchor) {
            tacetCompMissingLhBass++;
            pushSample(examples.tacetCompNoLh, {
              seed, groove: g, bar: barNum,
              detail: `${ch.symbol} (tacet ${secKey}): lowest Comp=${Math.min(...cNotes.map(n => n.midi))} (${midiToNoteName(Math.min(...cNotes.map(n => n.midi)))})`,
            });
          }
        }
      }
    }

    // D6: non-stop big fills. The shared rhythm audit checks both tiers' stops.
    if (barPlan.fill === 2 && !barPlan.stop && !barPlan.rhythmRest && (dm === 'groove' || dm === 'drive')) {
      st.bigFillNonStopBars++;
      const beat4Notes = bNotes.filter(n => n.startBeat >= bIdx * 4 + 3.0 - 0.02);
      st.bigFillNonStopNotesInBeat4 += beat4Notes.length;
    }
  }

  // Omit ghosts from melodic intervals. Walking quarters also have their own check.
  let streak = 1;
  let previousMain: BassNoteEvent | undefined;
  for (let i = 0; i < song.bassNotes.length; i++) {
    const n = song.bassNotes[i];
    st.notes++;
    st.soundBeats += n.durationBeats;
    st.intents[n.intent]++;
    const landing = landings.get(n.id);
    if (n.targetSlot !== undefined && landing && landing.state !== 'landed') {
      if (landing.state === 'rest') {
        if (n.intent === 'chromatic') st.chromaticRest++;
        else st.approachRest++;
        if (landing.handoff) {
          if (landing.handoff.midi === n.targetMidi) st.lhExact++;
          else st.lhOctave++;
        }
      } else if (landing.state === 'interrupted') st.interruptedLandings++;
      else st.changedLandings++;
      const target = song.chords[n.targetSlot];
      if (landing.state !== 'rest' || !landing.handoff) pushSample(landing.state === 'rest' ? examples.landingRest : examples.landingChanged, {
        seed, groove: g, bar: target.bar,
        detail: `${n.intent} ${midiToNoteName(n.midi)} -> ${target.symbol} ${midiToNoteName(n.targetMidi)} (${target.directive?.drum}, ${landing.state})`,
      });
    }
    st.midiHist[n.midi]++;
    if (n.midi < 33) {
      st.below33++;
      pushSample(examples.below33, { seed, groove: g, bar: Math.floor(n.startBeat / 4) + 1, detail: `${midiToNoteName(n.midi)} (${n.midi}) role=${n.role}` });
    } else if (n.midi <= 47) st.in33to47++;
    else if (n.midi <= 50) st.in48to50++;
    else {
      st.above50++;
      pushSample(examples.above50, { seed, groove: g, bar: Math.floor(n.startBeat / 4) + 1, detail: `${midiToNoteName(n.midi)} (${n.midi}) role=${n.role}` });
    }
    st.velMin = Math.min(st.velMin, n.velocity);
    st.velMax = Math.max(st.velMax, n.velocity);
    st.velSum += n.velocity;
    if (n.velocity < 40) st.velBelow40++;
    const gateMs = n.durationBeats * msPerBeat;
    if (gateMs < 65) {
      st.shortGateBelow65ms++;
      if (gateMs < 45) {
        st.shortGateBelow45ms++;
        pushSample(examples.shortGate, {
          seed, groove: g, bar: Math.floor(n.startBeat / 4) + 1,
          detail: `${midiToNoteName(n.midi)} dur=${n.durationBeats.toFixed(3)}b (${gateMs.toFixed(1)}ms @ ${bpm}bpm) vel=${n.velocity} role=${n.role}`,
        });
      }
    }
    // Ghost is a written gesture. Gate, velocity and placement can change in L4.
    if (ghosts.has(n.id)) {
      if (g !== 'jazz') {
        ++st.pocketGhosts;
        continue;
      }
      st.rayBrownSkips++;
      st.rayBrownBeatInBarSum += (n.startBeat % 4);
      const prevN = song.bassNotes[i - 1];
      if (prevN && landings.get(prevN.id)?.state === 'interrupted') {
        st.rayBrownBreaksLeadingTone++;
        pushSample(examples.rayBrownBroken, {
          seed, groove: g, bar: Math.floor(n.startBeat / 4) + 1,
          detail: `Beat ${(n.startBeat % 4).toFixed(3)}: ghost interrupted ${midiToNoteName(prevN.midi)} ${prevN.intent}`,
        });
      }
      continue;
    }

    if (previousMain) {
      const prev = previousMain;
      const gap = n.startBeat - (prev.startBeat + prev.durationBeats);
      if (gap < 4.0) {
        const diff = Math.abs(n.midi - prev.midi);
        st.intervalsTotal++;
        if (diff === 0) st.intUnison++;
        else if (diff <= 2) st.intStep++;
        else if (diff <= 4) st.intThird++;
        else if (diff === 5 || diff === 7) st.intFourthFifth++;
        else if (diff === 6) st.intTritone++;
        else if (diff >= 8) {
          st.intLeap8Plus++;
          if (diff >= 12) st.intOctavePlus++;
        }
        if (n.midi === prev.midi) {
          streak++;
          if (streak > st.maxIdenticalPitchStreak) {
            st.maxIdenticalPitchStreak = streak;
            st.maxIdenticalPitchSeed = seed;
          }
        } else {
          streak = 1;
        }
      } else {
        streak = 1;
      }
    }
    previousMain = n;
  }

  // Per-chord audit (D3, D4, D5, D6)
  for (let i = 0; i < song.chords.length; i++) {
    const ch = song.chords[i];
    const next = song.chords[i + 1];
    const slotPlan = plan.slots[i];
    const cBass = bassByChord.get(ch.id) ?? [];

    // M3 monotonic bass line check
    if (ch.bassDirection && i > 0 && i + 1 < song.chords.length) {
      const prevB = bassByChord.get(song.chords[i - 1].id)?.[0];
      const curB = cBass[0];
      const nextB = bassByChord.get(song.chords[i + 1].id)?.[0];
      if (prevB && curB && nextB) {
        st.m3Slots++;
        const d1 = curB.midi - prevB.midi;
        const d2 = nextB.midi - curB.midi;
        const dir = ch.bassDirection;
        if (Math.sign(d1) === dir && Math.sign(d2) === dir && Math.abs(d1) <= 2 && Math.abs(d2) <= 2) {
          st.m3MonotonicOk++;
        } else {
          st.m3Broken++;
          pushSample(examples.m3Broken, {
            seed, groove: g, bar: ch.bar,
            detail: `dir=${dir}: ${midiToNoteName(prevB.midi)} -> ${midiToNoteName(curB.midi)} -> ${midiToNoteName(nextB.midi)} (${song.chords[i - 1].symbol} -> ${ch.symbol} -> ${song.chords[i + 1].symbol})`,
          });
        }
      }
    }

    if (!cBass.length) continue;
    st.activeChords++;

    const uniquePitches = new Set(cBass.map(n => n.midi));
    if (uniquePitches.size === 1) st.singlePitchChords++;

    // Slash chord check
    if (ch.bassPc !== ch.rootPc) {
      st.slashChords++;
      if (pc(cBass[0].midi) === ch.bassPc) st.slashFirstMatch++;
      if (cBass.some(n => pc(n.midi - ch.rootPc) === 7 && n.midi >= 48)) st.slashHighFifth++;
    }

    // Count complete four-beat walks by written bar even for multi-bar chords.
    const scoreDur = slotPlan.timing.scoreDuration;
    for (let offset = 0; g === 'jazz' && offset + 4 <= scoreDur; offset += 4) {
      const bar = ch.bar + offset / 4, dm = plan.bars[bar - 1].drum;
      if (ch.bassPc !== ch.rootPc || slotPlan.bassSparse || (dm !== 'groove' && dm !== 'drive')) continue;
      const main4 = cBass.filter(n => quarters.get(n.id) === bar);
      if (main4.length !== 4) continue;
      st.jazzWalk4Bars++;
      for (let k = 1; k < main4.length; k++) {
        const diff = Math.abs(main4[k].midi - main4[k - 1].midi);
        if (diff === 0) {
          st.jazzWalkConsecutiveDup++;
          pushSample(examples.jazzWalkDup, {
            seed, groove: g, bar,
            detail: `${ch.symbol}: ${main4.map(x => midiToNoteName(x.midi)).join(' -> ')}`,
          });
        }
        if (diff >= 8) {
          st.jazzWalkLeap8Plus++;
          pushSample(examples.jazzWalkLeap, {
            seed, groove: g, bar,
            detail: `${ch.symbol} leap=${diff}st: ${main4.map(x => midiToNoteName(x.midi)).join(' -> ')}`,
          });
        }
      }
      for (const b of main4) {
        if (b.intent !== 'chromatic') continue;
        const dest = landings.get(b.id)?.actual;
        if (!dest) continue;
        st.jazzWalkChromaticTotal++;
        if (Math.abs(b.midi - dest.midi) === 1) st.jazzWalkChromaticToNextExact1++;
      }
    }

    // Harmony & avoid checks
    const scale = afeAbsoluteChordScale(ch);
    const bAvoid = bassApproachAvoidMask(ch.rootPc, ch.bassPc, ch.intervals);
    const h44Avoid = slotPlan.avoidMask & ~(1 << ch.bassPc);
    const hasP5 = ch.intervals.some(iv => iv % 12 === 7);
    const hasDim5 = ch.intervals.includes(6); // #11 (18) does not imply b5 when the fifth is omitted.
    const hasAug5 = ch.intervals.some(iv => iv % 12 === 8);
    const hasMaj3 = ch.intervals.some(iv => iv % 12 === 4);
    const hasMin3 = ch.intervals.some(iv => iv % 12 === 3);
    const hasP4 = ch.intervals.some(iv => iv % 12 === 5);
    const isAltered = hasAug5 || (!hasP5 && hasDim5);
    const isSus4 = hasP4 && !hasMaj3 && !hasMin3;
    const isDomB9 = hasMaj3 && ch.intervals.some(iv => iv % 12 === 10) && ch.intervals.some(iv => iv % 12 === 1);
    if (isAltered) st.alteredChords++;

    for (let bi = 0; bi < cBass.length; bi++) {
      const b = cBass[bi];
      const bpc = pc(b.midi);
      const inScale = (scale & (1 << bpc)) !== 0;
      const landing = landings.get(b.id);
      // A chromatic exception requires an actual semitone resolution.
      const sounding = landing?.state === 'rest' ? landing.handoff : landing?.actual;
      const isChromLead = !!sounding && sounding.midi === b.targetMidi && Math.abs(b.midi - sounding.midi) === 1;
      // Resolving on the next beat cannot remove a clash on this beat.
      const jazzWalk = g === 'jazz' && b.role === 'walking_step' &&
        (b.intent === 'approach' || b.intent === 'chromatic');
      if (jazzWalk && ((bAvoid | h44Avoid) & (1 << bpc))) jazzApproachViolations++;
      if (!inScale) {
        st.outOfScaleTotal++;
        if (!isChromLead) {
          st.outOfScaleNonChromatic++;
          pushSample(examples.outOfScaleNonChrom, {
            seed, groove: g, bar: ch.bar,
            detail: `${ch.symbol} beat=${(b.startBeat % 4).toFixed(2)} ${midiToNoteName(b.midi)} role=${b.role} scale=0x${scale.toString(16)}`,
          });
        }
      }
      if ((jazzWalk || !isChromLead) && (h44Avoid & (1 << bpc))) {
        st.h44AvoidHits++;
        pushSample(examples.h44Avoid, {
          seed, groove: g, bar: ch.bar,
          detail: `${ch.symbol} beat=${(b.startBeat % 4).toFixed(2)} ${midiToNoteName(b.midi)} role=${b.role} (H44 avoid)`,
        });
      }
      if ((jazzWalk || !isChromLead) && b.intent !== 'anchor' && (bAvoid & (1 << bpc))) {
        st.bassAvoidHits++;
        // The quarter-note walk can put a scale 2 on its second or third step.
        // Keep raw hits visible and never exempt a written b9 or an H44 avoid.
        if (b.intent === 'walk' &&
            inScale && bpc === pc(ch.rootPc + 2) && !(h44Avoid & (1 << bpc)) &&
            !ch.intervals.some(iv => iv % 12 === 1)) st.jazzPassingSeconds++;
        else pushSample(examples.bassAvoid, {
          seed, groove: g, bar: ch.bar,
          detail: `${ch.symbol} beat=${(b.startBeat % 4).toFixed(2)} ${midiToNoteName(b.midi)} role=${b.role} (bassAvoid)`,
        });
      }
      if (isAltered && bpc === pc(ch.rootPc + 7) && bpc !== ch.bassPc && !isChromLead) {
        st.alteredBadP5Hits++;
        pushSample(examples.alteredBadP5, {
          seed, groove: g, bar: ch.bar,
          detail: `${ch.symbol} hit natural P5 ${midiToNoteName(b.midi)} role=${b.role}`,
        });
      }
      if (isSus4 && bpc === pc(ch.rootPc + 4) && bpc !== ch.bassPc && !isChromLead) {
        st.sus4BadM3Hits++;
      }

      // Only the writer knows whether this was a pickup, reply or walking tone.
      if (b.intent === 'approach' && landing?.actual) {
        st.approachTotal++;
        const dist = Math.abs(b.midi - landing.actual.midi);
        if (dist === 0) st.approachLandsSameAsNextRoot++;
        if (b.midi === cBass[bi - 1]?.midi) st.approachSameAsPrevNote++;
        if (dist >= 5) st.approachLargeJump5Plus++;
        if (!dist || dist >= 5) pushSample(examples.approachBad, {
          seed, groove: g, bar: ch.bar,
          detail: `${ch.symbol}->${song.chords[b.targetSlot].symbol}: ${midiToNoteName(b.midi)} -> ${midiToNoteName(landing.actual.midi)} (${dist}st)`,
        });
      }
    }

    // D6: Comp anticipation vacuum & cross-harmony Bass leak
    if (next && plan.slots[i + 1].pickup === 'comp') {
      const nextBass = bassByChord.get(next.id)?.[0];
      if (nextBass) {
        st.compPickupSlotsWithBass++;
        const lastOff = Math.max(...cBass.map(b => b.startBeat + b.durationBeats));
        const vac = Math.max(0, nextBass.startBeat - lastOff);
        st.compPickupVacuumSumBeats += vac;
        if (vac >= 0.48) st.compPickupVacuumGeHalfBeat++;
      }
      for (const b of cBass) {
        if (b.startBeat + b.durationBeats > next.beatStart + 0.015) {
          st.crossHarmonyBassLeak++;
          pushSample(examples.crossHarmonyLeak, {
            seed, groove: g, bar: ch.bar,
            detail: `${ch.symbol} bass ends ${(b.startBeat + b.durationBeats).toFixed(3)} > next ${next.symbol} beatStart ${next.beatStart.toFixed(3)}`,
          });
        }
      }
    }

    // D5: Cross-track Bass vs Comp collisions inside same chord
    const cComp = song.notes.filter(n => n.chordId === ch.id);
    for (const b of cBass) {
      const bon = tick(b.startBeat), boff = tick(b.startBeat + b.durationBeats);
      for (const c of cComp) {
        const con = tick(c.startBeat), coff = tick(c.startBeat + c.durationBeats);
        const ov = Math.min(boff, coff) - Math.max(bon, con);
        if (ov <= 24) continue;
        const diff = c.midi - b.midi;
        if (diff <= 0) {
          st.compBelowOrUnison++;
          pushSample(examples.compCollision, {
            seed, groove: g, bar: ch.bar,
            detail: `${ch.symbol} COMP ${midiToNoteName(c.midi)} (${c.hand}) <= BASS ${midiToNoteName(b.midi)} (${b.role})`,
          });
        } else if (diff <= 2) {
          st.compM2Rub++;
          pushSample(examples.compCollision, {
            seed, groove: g, bar: ch.bar,
            detail: `${ch.symbol} m2/M2 rub: BASS ${midiToNoteName(b.midi)} + COMP ${midiToNoteName(c.midi)} (${c.hand})`,
          });
        } else if (b.midi >= 45 && c.midi < 52 && diff <= 4) {
          st.compLowMud++;
        }
        if (b.midi >= 48) {
          st.bassGe48OverComp++;
          if (c.hand === 'LH' && diff <= 5) {
            pushSample(examples.bassGe48Comp, {
              seed, groove: g, bar: ch.bar,
              detail: `${ch.symbol} high BASS ${midiToNoteName(b.midi)} (${b.role}) vs Comp LH ${midiToNoteName(c.midi)} (gap=${diff}st)`,
            });
          }
        }
        const allowDomB9 = isDomB9 && pc(b.midi) === ch.rootPc && pc(c.midi) === pc(ch.rootPc + 1);
        if ((diff === 13 || diff === 25) && !allowDomB9) {
          st.compB9Clash++;
          // Split out the window anchor from later walking tones without
          // discounting any of these pairs from the overlap count.
          if (b === cBass[0]) st.compB9Entry++;
          else if (b.intent === 'chromatic') st.compB9WalkTail++;
          else if (pc(b.midi - ch.rootPc) === 2) st.compB9Second++;
          pushSample(examples.compB9, {
            seed, groove: g, bar: ch.bar,
            detail: `${ch.symbol} b9 clash: BASS ${midiToNoteName(b.midi)} (${b.role}) + COMP ${midiToNoteName(c.midi)} (${c.articulation ?? c.hand})`,
          });
        }
      }
    }
  }

  // D5: Cross-track Bass vs PAD collisions
  if (checkPad && song.activePadEnabled && song.padNotes.length > 0 && song.bassNotes.length > 0) {
    const cello = song.padProgram === 42;
    for (const p of song.padNotes) {
      const pon = tick(p.startBeat), poff = tick(p.startBeat + p.durationBeats);
      for (const b of song.bassNotes) {
        const bon = tick(b.startBeat), boff = tick(b.startBeat + b.durationBeats);
        if (Math.min(poff, boff) - Math.max(pon, bon) <= 24) continue;
        if ((cello && p.midi < 53) || (!cello && p.midi - b.midi < 10)) {
          st.padBadGap++;
          pushSample(examples.padIssue, {
            seed, groove: g, bar: Math.floor(b.startBeat / 4) + 1,
            detail: `PAD(PC${song.padProgram}) ${midiToNoteName(p.midi)} too close to BASS ${midiToNoteName(b.midi)} (gap=${p.midi - b.midi}st)`,
          });
        }
        if (pc(p.midi - b.midi) === 1) {
          st.padB9Clash++;
          pushSample(examples.padIssue, {
            seed, groove: g, bar: Math.floor(b.startBeat / 4) + 1,
            detail: `PAD(PC${song.padProgram}) ${midiToNoteName(p.midi)} b9 clash vs BASS ${midiToNoteName(b.midi)}`,
          });
        }
      }
    }
    // Check parallel 5ths/8ves with monophonic Cello across adjacent chords
    if (cello) {
      let prevB = -1, prevP = -1;
      for (const ch of song.chords) {
        const b = bassByChord.get(ch.id)?.[0];
        const on = tick(ch.beatStart), off = tick(ch.beatStart + ch.durationBeats);
        const p = song.padNotes.find(n => tick(n.startBeat + n.durationBeats) > on + 48 && tick(n.startBeat) < off - 48);
        if (b && p) {
          if (prevB >= 0 && prevP >= 0 && b.midi !== prevB && p.midi !== prevP) {
            const iv1 = pc(prevP - prevB), iv2 = pc(p.midi - b.midi);
            if ((iv1 === 0 && iv2 === 0) || (iv1 === 7 && iv2 === 7)) {
              if (Math.sign(b.midi - prevB) === Math.sign(p.midi - prevP)) st.padParallel5or8++;
            }
          }
          prevB = b.midi; prevP = p.midi;
        } else {
          prevB = -1; prevP = -1;
        }
      }
    }
  }
}

console.log(`=== BASS MUSICALITY AUDIT (Read-Only, Seeds 1..${count}) ===\n`);
console.log('Baseline uses complex texture and forced Bass on. Each comparison changes one setting.');

// 1. Main complex corpus + Simple contrast + PAD-on check + PianoSong auto comparison
for (let seed = 1; seed <= count; seed++) {
  const cfg = { ...resolveSeedToConfig(seed), textureComplexity: 'complex', bassMode: 'on' } as const;
  const baseline = auditRhythm(cfg);
  const { song } = baseline;
  analyzeSong(seed, baseline, true, seed <= 200);

  // Simple contrast
  const { song: sim } = auditRhythm({ ...cfg, textureComplexity: 'simple' });
  const sg = simpleByGroove[cfg.groove];
  sg.songs++;
  const simBars = new Map<number, Set<number>>();
  const chordMap = new Map(sim.chords.map(c => [c.id, c]));
  for (const n of sim.bassNotes) {
    sg.notes++;
    const ch = chordMap.get(n.chordId);
    if (ch && pc(n.midi) !== ch.bassPc) sg.nonRootNotes++;
    const b = Math.floor(n.startBeat / 4) + 1;
    let s = simBars.get(b);
    if (!s) { s = new Set(); simBars.set(b, s); }
    s.add(pc(n.midi));
  }
  sg.activeBars += simBars.size;
  for (const s of simBars.values()) sg.uniquePcBarsSum += s.size;

  // Compare PianoSong's auto policy with forced Bass on at the same complexity.
  if (cfg.groove === 'pianosong' || cfg.groove === 'pianosong_cinematic') {
    const autoSong = generateProgression({ ...cfg, bassMode: 'auto' });
    if (cfg.groove === 'pianosong') {
      pianoAutoStats.cantabileSongs++;
      pianoAutoStats.cantabileForcedOnNotes += song.bassNotes.length;
      pianoAutoStats.cantabileAutoNotes += autoSong.bassNotes.length;
      pianoAutoStats.cantabileForcedOnCompGapsGe1b += countCompGapsGe1b(song);
      pianoAutoStats.cantabileAutoCompGapsGe1b += countCompGapsGe1b(autoSong);
    } else {
      pianoAutoStats.cinematicSongs++;
      pianoAutoStats.cinematicForcedOnNotes += song.bassNotes.length;
      pianoAutoStats.cinematicAutoNotes += autoSong.bassNotes.length;
    }
  }

  // Also test --pad-on collisions on Jazz / non-pad seeds (first 400 seeds)
  if (seed <= 400 && !cfg.padEnabled) {
    const padSong = generateProgression({ ...cfg, padEnabled: true });
    if (padSong.activePadEnabled && padSong.padNotes.length > 0 && padSong.bassNotes.length > 0) {
      const cello = padSong.padProgram === 42;
      const st = byGroove[cfg.groove];
      for (const p of padSong.padNotes) {
        const pon = tick(p.startBeat), poff = tick(p.startBeat + p.durationBeats);
        for (const b of padSong.bassNotes) {
          const bon = tick(b.startBeat), boff = tick(b.startBeat + b.durationBeats);
          if (Math.min(poff, boff) - Math.max(pon, bon) <= 24) continue;
          if ((cello && p.midi < 53) || (!cello && p.midi - b.midi < 10)) st.padBadGap++;
          if (pc(p.midi - b.midi) === 1) st.padB9Clash++;
        }
      }
    }
  }
}

// Helper for histogram quantiles
function histQuantile(hist: Uint32Array, q: number): number {
  let total = 0;
  for (let i = 0; i < hist.length; i++) total += hist[i];
  if (!total) return 0;
  let target = Math.floor(q * (total - 1));
  for (let i = 0; i < hist.length; i++) {
    target -= hist[i];
    if (target < 0) return i;
  }
  return 0;
}

console.log('--- D1: Section Activity, Tacet Coupling & Fill-In Beat-1 Anomaly ---');
console.table(GROOVE_MODES.map(g => {
  const s = byGroove[g];
  return {
    groove: g,
    prog: BASS_STYLE_PROFILES[g].gmProgram,
    songs: s.songs,
    activeBarPct: pct(s.activeBars, s.totalBars),
    tacetBarPct: pct(s.tacetBars, s.totalBars),
    fillInBars: s.fillInBars,
    fillInBeat1Bass: `${s.fillInBeat1BassBars}/${s.fillInBars} (${pct(s.fillInBeat1BassBars, s.fillInBars)})`,
    notesPerActBar: avg(s.notes, s.activeBars),
    dutyCycle: pct(s.soundBeats, s.activeBars * 4),
  };
}));

console.log('Tacet bars with Comp playing:', tacetWithCompBars, '| Missing LH 36..47 anchor:', tacetCompMissingLhBass);
console.log('PianoSong forced Bass on vs auto', pianoAutoStats);

console.log('\n--- D1b: Section Energy/Density Arc (notes/bar & avg vel by section) ---');
for (const g of GROOVE_MODES) {
  const s = byGroove[g];
  const order = ['intro', 'A1', 'B1', 'A2', 'C', 'B2', 'A3', 'outro'];
  const row = order.filter(k => s.secActive[k]).map(k => {
    const x = s.secActive[k];
    return `${k}:${pct(x.active, x.bars)} act(${avg(x.notes, x.active)}n/b,v${avg(x.velSum, x.notes)})`;
  }).join(' | ');
  console.log(`  ${g.padEnd(20)} ${row}`);
}

console.log('\n--- D2: Kick-Lock, Groove Idiom & Rhythm Pocket ---');
console.table(GROOVE_MODES.map(g => {
  const s = byGroove[g];
  return {
    groove: g,
    feel: GROOVE_MODE_META[g].contract.bassFeel,
    soloKickViol: s.soloKicksTotal ? `${s.soloKicksViolated}/${s.soloKicksTotal}` : '—',
    nonLockKickMatch: s.nonFollowKitKicksTotal ? `${pct(s.nonFollowKitKicksMatched, s.nonFollowKitKicksTotal)}` : '—',
    oddPureRoot: pct(s.oddBarsPureRoot, s.oddBarsActive),
    evenPureRoot: pct(s.evenBarsPureRoot, s.evenBarsActive),
    bars7PlusN: pct(s.bars7PlusNotes, s.activeBars),
    pocketGhosts: s.pocketGhosts,
    rayBrownSkips: s.rayBrownSkips,
    approaches: s.intents.approach,
  };
}));

console.log('\n--- D2b: Rhythm contract checks across both tiers, including fills ---');
console.log('Performed bass fills by tier', fillCounts);
console.log('Invalid bass phrases or disallowed pickups', invalidPhrases);
let rhythmErrors = invalidPhrases;
let anchors = 0, locks = 0, independent = 0, hits = 0, holds = 0, gaps = 0;
console.table(GROOVE_MODES.flatMap(groove => (['complex', 'simple'] as const).map(tier => {
  const s = tier === 'simple' ? simpleByGroove[groove] : byGroove[groove];
  anchors += s.anchors;
  locks += s.locks;
  independent += s.independentPulses;
  hits += s.followHits;
  holds += s.followHolds;
  gaps += s.followGaps;
  rhythmErrors += s.soloKicksViolated + s.missingAnchors + s.missingLocks + s.fillInViolations + s.popFillDownbeats +
    s.outOfRegister + s.dropAttackViolations + s.drumDropOverrun + s.stopBarOverrun + s.soloOverrun;
  return { groove, tier, soloKicks: s.soloKicksTotal, badSolo: s.soloKicksViolated,
    anchors: s.anchors, missingAnchors: s.missingAnchors, locks: s.locks,
    followHits: s.followHits, held: s.followHolds, gaps: s.followGaps,
    missingLocks: s.missingLocks, independent: s.independentPulses, badFillIn: s.fillInViolations,
    popBeat4: s.popFillDownbeats, outOfRegister: s.outOfRegister };
})));
console.log(`Both tiers checked ${anchors} kick anchors, ${locks} Bass locks and ${independent} independent pulses.`);
console.log(`Active non-sparse kick_lock pulses in groove/drive: ${hits} attacks, ${holds} sustained, ${gaps} gaps.`);

console.log('\n--- D3: Register, Melodic Contour, Diversity & Slash/M3 ---');
console.table(GROOVE_MODES.map(g => {
  const s = byGroove[g];
  return {
    groove: g,
    min: histQuantile(s.midiHist, 0),
    p10: histQuantile(s.midiHist, 0.1),
    p50: histQuantile(s.midiHist, 0.5),
    p90: histQuantile(s.midiHist, 0.9),
    max: histQuantile(s.midiHist, 1),
    '<33': s.below33,
    '48-50': pct(s.in48to50, s.notes),
    '>50': pct(s.above50, s.notes),
    '1PitchChord%': pct(s.singlePitchChords, s.activeChords),
    maxStreak: `${s.maxIdenticalPitchStreak}(#${s.maxIdenticalPitchSeed})`,
    unisonPct: pct(s.intUnison, s.intervalsTotal),
    stepPct: pct(s.intStep, s.intervalsTotal),
    tritonePct: pct(s.intTritone, s.intervalsTotal),
    leap8Pct: pct(s.intLeap8Plus, s.intervalsTotal),
    slashOk: pct(s.slashFirstMatch, s.slashChords),
    m3Ok: s.m3Slots ? `${s.m3MonotonicOk}/${s.m3Slots}` : '—',
  };
}));

const jz = byGroove.jazz;
const nonWalking = GROOVE_MODES.filter(g => GROOVE_MODE_META[g].contract.bassFeel !== 'walking_4').map(g => byGroove[g]);
console.log('Non-walking main line, excluding ghosts and rests of 4+ beats (complex):', {
  intervals: nonWalking.reduce((n, s) => n + s.intervalsTotal, 0),
  leapsGe8st: nonWalking.reduce((n, s) => n + s.intLeap8Plus, 0),
  leapsGe12st: nonWalking.reduce((n, s) => n + s.intOctavePlus, 0),
});
console.log('Jazz 4-Feel Walking Audit:', {
  bars: jz.jazzWalk4Bars,
  consecutiveDups: `${jz.jazzWalkConsecutiveDup} (${pct(jz.jazzWalkConsecutiveDup, jz.jazzWalk4Bars * 3)})`,
  leapsGe8st: `${jz.jazzWalkLeap8Plus} (${pct(jz.jazzWalkLeap8Plus, jz.jazzWalk4Bars * 3)})`,
  chromaticExact1stToNext: `${jz.jazzWalkChromaticToNextExact1}/${jz.jazzWalkChromaticTotal} (${pct(jz.jazzWalkChromaticToNextExact1, jz.jazzWalkChromaticTotal)})`,
  rayBrownTotal: jz.rayBrownSkips,
  rayBrownInterruptions: jz.rayBrownBreaksLeadingTone,
  rayBrownAvgPerformedBeat: avg(jz.rayBrownBeatInBarSum, jz.rayBrownSkips),
});

console.log('\n--- D4: Bass intent and sounding targets (LH columns subdivide the two Bass rest columns) ---');
console.table(GROOVE_MODES.map(g => {
  const s = byGroove[g];
  return { groove: g, ...s.intents, approachRest: s.approachRest, chromaticRest: s.chromaticRest,
    lhExact: s.lhExact, lhOctave: s.lhOctave, noAnchor: s.approachRest + s.chromaticRest - s.lhExact - s.lhOctave,
    changed: s.changedLandings, interrupted: s.interruptedLandings };
}));

console.log('\n--- D4b: Harmony and approaches with a sounding Bass target ---');
console.table(GROOVE_MODES.map(g => {
  const s = byGroove[g];
  return {
    groove: g,
    outScaleAll: pct(s.outOfScaleTotal, s.notes),
    outScaleNonChrom: s.outOfScaleNonChromatic,
    h44Avoid: s.h44AvoidHits,
    bassAvoidRaw: s.bassAvoidHits,
    jazzPassing2: s.jazzPassingSeconds,
    bassAvoidOther: s.bassAvoidHits - s.jazzPassingSeconds,
    alteredBadP5: `${s.alteredBadP5Hits}/${s.alteredChords}`,
    sus4BadM3: s.sus4BadM3Hits,
    apprTotal: s.approachTotal,
    apprSameNext: s.approachLandsSameAsNextRoot,
    apprSamePrev: s.approachSameAsPrevNote,
    apprJump5Plus: `${s.approachLargeJump5Plus} (${pct(s.approachLargeJump5Plus, s.approachTotal)})`,
  };
}));

console.log('\n--- D5: Cross-Track Collisions (Bass vs Comp & PAD) ---');
console.table(GROOVE_MODES.map(g => {
  const s = byGroove[g];
  return {
    groove: g,
    compLeBass: s.compBelowOrUnison,
    compM2Rub: s.compM2Rub,
    compLowMud: s.compLowMud,
    compB9: s.compB9Clash,
    b9FirstBass: s.compB9Entry,
    b9Chromatic: s.compB9WalkTail,
    b9Later2: s.compB9Second,
    b9Other: s.compB9Clash - s.compB9Entry - s.compB9WalkTail - s.compB9Second,
    bassGe48Comp: s.bassGe48OverComp,
    xHarmLeak: s.crossHarmonyBassLeak,
    padBadGap: s.padBadGap,
    padB9: s.padB9Clash,
    celloPar58: s.padParallel5or8,
  };
}));

console.log('\n--- D6: Pickup Vacuums & Fill/Stop Boundaries ---');
console.table(GROOVE_MODES.map(g => {
  const s = byGroove[g];
  return {
    groove: g,
    compPickups: s.compPickupSlotsWithBass,
    avgVacuumB: avg(s.compPickupVacuumSumBeats, s.compPickupSlotsWithBass),
    vacGeHalfB: pct(s.compPickupVacuumGeHalfBeat, s.compPickupSlotsWithBass),
    bigFillNonStop: s.bigFillNonStopBars,
    bigFillBeat4N: avg(s.bigFillNonStopNotesInBeat4, s.bigFillNonStopBars),
    badDropAttackBothTiers: s.dropAttackViolations + simpleByGroove[g].dropAttackViolations,
    dropOverrunBothTiers: s.drumDropOverrun + simpleByGroove[g].drumDropOverrun,
    stopOverrunBothTiers: s.stopBarOverrun + simpleByGroove[g].stopBarOverrun,
    soloOverrunBothTiers: s.soloOverrun + simpleByGroove[g].soloOverrun,
  };
}));

console.log('\n--- D7: Complex vs Simple Contrast ---');
console.table(GROOVE_MODES.map(g => {
  const c = byGroove[g], s = simpleByGroove[g];
  const cNonRoot = c.notes - c.intents.anchor;
  return {
    groove: g,
    complexNBar: avg(c.notes, c.activeBars),
    simpleNBar: avg(s.notes, s.activeBars),
    densityRatio: c.activeBars && s.activeBars ? ((s.notes / s.activeBars) / (c.notes / c.activeBars)).toFixed(2) : '—',
    complexNonRootPct: pct(cNonRoot, c.notes),
    simpleNonRootPct: pct(s.nonRootNotes, s.notes),
    simpleAvgPcBar: avg(s.uniquePcBarsSum, s.activeBars),
  };
}));

console.log('\n--- D8: Hardware / SAM5504 & 5ms Gate Hygiene ---');
console.table(GROOVE_MODES.map(g => {
  const s = byGroove[g];
  return {
    groove: g,
    gmProg: BASS_STYLE_PROFILES[g].gmProgram,
    velMin: s.velMin,
    velAvg: avg(s.velSum, s.notes),
    velMax: s.velMax,
    velLt40: s.velBelow40,
    gateLt65ms: s.shortGateBelow65ms,
    gateLt45ms: s.shortGateBelow45ms,
  };
}));
console.log(`SMF Ch3 monophonic overlaps (seeds 1..${Math.min(count, 200)})`, monoOverlapsSmf);

console.log('\n--- Concrete Examples ---');
for (const [k, list] of Object.entries(examples)) {
  if (!list.length) continue;
  console.log(`\n[${k}] (${list.length} shown):`);
  for (const ex of list) console.log(`  #${ex.seed} ${ex.groove} bar ${ex.bar}: ${ex.detail}`);
}
const harmonyErrors = GROOVE_MODES.reduce((sum, g) => {
  const s = byGroove[g];
  return sum + s.h44AvoidHits + (s.slashChords - s.slashFirstMatch);
}, 0);
console.log(`Rhythm contract violations: ${rhythmErrors}`);
console.log(`Unresolved H44 avoids or wrong slash entries (complex): ${harmonyErrors}`);
console.log(`Both tiers: ${monoOverlaps} overlapping or touching bass notes, ${brokenTargets} changed or interrupted targets.`);
console.log(`Jazz walking approach avoid violations: ${jazzApproachViolations}`);
if (rhythmErrors || harmonyErrors || jazzApproachViolations || monoOverlaps || monoOverlapsSmf || brokenTargets) process.exitCode = 1;
