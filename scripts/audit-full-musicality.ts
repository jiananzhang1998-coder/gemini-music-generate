// Comprehensive read-only multi-track musicality audit across all 5 styles x 10 grooves.
// Measures: Mix/Orchestration (relative MIDI gain estimates), Groove/Microtiming (ms), Multi-Track Alignment,
// Drums & Drum Fills, Comp Voicings/Pedal/Continuity, Bass Integration, PAD Orchestration,
// and a dedicated deep-dive on why Lo-Fi currently does not sound chill.
// Usage: bun scripts/audit-full-musicality.ts [seeds=2000]

import { generateProgression, GROOVE_MODE_META, GROOVE_MODES, midiToNoteName, warpBeatByGrooveContract } from '../src/engine/harmonyEngine';
import { BASS_STYLE_PROFILES, bassBrightness } from '../src/engine/bassPadEngine';
import { GM128_GROOVE_CC_PROFILES } from '../src/engine/corpus100';
import { resolveCompChorusSend } from '../src/engine/midiExport';
import { performanceTimeline } from '../src/engine/performanceTimeline';
import { COMP_GRACE, COMP_RELEASE, MIDI_PPQN } from '../src/engine/midiNotes';
import { PAD_PROGRAM_CATALOG, resolvePadChannelCc } from '../src/engine/padEngine';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import type { DrumPiece, GrooveModeId } from '../src/engine/types';
import { pairedPadMidiGain } from './pad-midi-gain';

const count = Number(process.argv[2] ?? 2000);
const tick = (b: number) => Math.round(b * MIDI_PPQN);
const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) + '%' : '—');
const avg = (s: number, n: number) => (n ? (s / n).toFixed(2) : '—');
// Legacy drum/bass comparisons use whole-song mean velocities and fixed controller assumptions.
function legacyMidiDb(cc7: number, cc11: number, vel: number, nrpnLevel = 127): number {
  const g = Math.max(1e-6, (cc7 / 127) * (cc11 / 127) * (vel / 127) * (nrpnLevel / 127));
  return 40 * Math.log10(g);
}

interface GrooveAudit {
  songs: number;
  bpmSum: number;
  bpmMin: number;
  bpmMax: number;
  totalBars: number;
  // Drums & Fills
  drumHits: number;
  kickVelSum: number; kickCount: number;
  snareVelSum: number; snareCount: number;
  hatVelSum: number; hatCount: number;
  hatDistinctVelsPerSongSum: number;
  crashCount: number;
  drumPrograms: Record<number, number>;
  fillBarsTotal: number;
  fillBigBars: number;
  fillVarCounts: [number, number, number, number, number];
  fillWithToms: number;
  fillWithFlam: number;
  fillWithBandStop: number;
  fillWithOpenHatKick: number;
  fillJazz16thSteps: number; // Jazz fills hitting 16th e/a steps
  strippedBars: number;
  strippedWithKick: number;
  driveBars: number;
  driveOpenHatLift: number;
  // Comp
  compNotes: number;
  compGrips: number;
  compVelSum: number;
  compVelMin: number;
  compVelMax: number;
  compRolledGrips: number;
  compLhNotes: number;
  compRhNotes: number;
  compVoicesPerGripSum: number;
  compSpanSum: number;
  compRhTopSum: number;
  compRhMin: number;
  compRhMax: number;
  compPassingNotes: number;
  compGraceNotes: number;
  compPedalChords: number;
  compTotalChords: number;
  compSoundingBeats: number; // union of note+pedal coverage across active chords
  compTotalChordBeats: number;
  compGapsGe1b: number;
  compChordPairs: number;
  compPatternCounts: Record<string, number>;
  compVelByPatternType: { ptSum: number; ptN: number; afeSum: number; afeN: number };
  compOnSnareBackbeatHits: number;
  compTotalNonPassGrips: number;
  // Groove / Alignment
  compBeat1OnKickDiffTicksAbsSum: number;
  compBeat1OnKickPairs: number;
  compBeat1LagTicksSum: number; // signed (comp - kick)
  compRhOnlyBeat1LagSum: number; compRhOnlyBeat1N: number;
  compMixedBeat1LagSum: number; compMixedBeat1N: number;
  bassBeat1OnKickDiffSum: number; bassBeat1OnKickN: number;
  snareBeat24LaybackMsSum: number; snareBeat24N: number;
  // Bass mix snapshot
  bassVelSum: number; bassNotes: number;
  // PAD
  padSongs: number;
  padActiveBars: number;
  padTotalBarsInPadSongs: number;
  padNotes: number;
  padVelSum: number;
  padPrograms: Record<number, number>;
  padMotions: Record<string, number>;
  padCc7Sum: number; padCc74Sum: number;
  padBelowCompTopNotes: number;
  padOverlappingCompNotes: number;
  padSectionActive: Record<string, { bars: number; active: number }>;
  // Harmony rhythm / chill index
  chordsPerBarSum: number;
  dom7Chords: number;
  alteredDomChords: number;
  maj7m9WarmChords: number;
  splitHalfBarSlots: number;
  step3BridgeSlots: number;
  // Mix dB accumulators (per song averages)
  dbKickSum: number; dbSnareSum: number; dbHatSum: number;
  dbBassSum: number; dbCompSum: number;
  padCompDbSum: number; padCompSongs: number; padCompSeconds: number;
}

function makeGrooveAudit(): GrooveAudit {
  return {
    songs: 0, bpmSum: 0, bpmMin: 999, bpmMax: 0, totalBars: 0,
    drumHits: 0, kickVelSum: 0, kickCount: 0, snareVelSum: 0, snareCount: 0,
    hatVelSum: 0, hatCount: 0, hatDistinctVelsPerSongSum: 0, crashCount: 0, drumPrograms: {},
    fillBarsTotal: 0, fillBigBars: 0, fillVarCounts: [0, 0, 0, 0, 0],
    fillWithToms: 0, fillWithFlam: 0, fillWithBandStop: 0, fillWithOpenHatKick: 0, fillJazz16thSteps: 0,
    strippedBars: 0, strippedWithKick: 0, driveBars: 0, driveOpenHatLift: 0,
    compNotes: 0, compGrips: 0, compVelSum: 0, compVelMin: 127, compVelMax: 0,
    compRolledGrips: 0, compLhNotes: 0, compRhNotes: 0, compVoicesPerGripSum: 0, compSpanSum: 0,
    compRhTopSum: 0, compRhMin: 127, compRhMax: 0, compPassingNotes: 0, compGraceNotes: 0,
    compPedalChords: 0, compTotalChords: 0, compSoundingBeats: 0, compTotalChordBeats: 0,
    compGapsGe1b: 0, compChordPairs: 0, compPatternCounts: {},
    compVelByPatternType: { ptSum: 0, ptN: 0, afeSum: 0, afeN: 0 },
    compOnSnareBackbeatHits: 0, compTotalNonPassGrips: 0,
    compBeat1OnKickDiffTicksAbsSum: 0, compBeat1OnKickPairs: 0, compBeat1LagTicksSum: 0,
    compRhOnlyBeat1LagSum: 0, compRhOnlyBeat1N: 0, compMixedBeat1LagSum: 0, compMixedBeat1N: 0,
    bassBeat1OnKickDiffSum: 0, bassBeat1OnKickN: 0, snareBeat24LaybackMsSum: 0, snareBeat24N: 0,
    bassVelSum: 0, bassNotes: 0,
    padSongs: 0, padActiveBars: 0, padTotalBarsInPadSongs: 0, padNotes: 0, padVelSum: 0,
    padPrograms: {}, padMotions: {}, padCc7Sum: 0, padCc74Sum: 0,
    padBelowCompTopNotes: 0, padOverlappingCompNotes: 0, padSectionActive: {},
    chordsPerBarSum: 0, dom7Chords: 0, alteredDomChords: 0, maj7m9WarmChords: 0, splitHalfBarSlots: 0, step3BridgeSlots: 0,
    dbKickSum: 0, dbSnareSum: 0, dbHatSum: 0, dbBassSum: 0, dbCompSum: 0,
    padCompDbSum: 0, padCompSongs: 0, padCompSeconds: 0,
  };
}

const stats = Object.fromEntries(GROOVE_MODES.map(g => [g, makeGrooveAudit()])) as Record<GrooveModeId, GrooveAudit>;

// Collect concrete Lo-Fi & cross-style forensic samples
const samples: Record<string, string[]> = {
  lofiTomFills: [],
  jazz16thFills: [],
  compSnareClash: [],
  afeVelSpike: [],
  lofiMixSnapshot: [],
  padMix: [],
};

const push = (k: string, msg: string, max = 8) => { if (samples[k].length < max) samples[k].push(msg); };
const TOMS = new Set<DrumPiece>(['tom_hi', 'tom_mid', 'tom_low']);
const HATS = new Set<DrumPiece>(['closed_hat', 'open_hat', 'pedal_hat', 'ride', 'ride_bell', 'brush_swirl']);
const SNARES = new Set<DrumPiece>(['snare', 'side_stick', 'clap', 'brush_tap']);

// Helper: merge intervals [a, b] and return total covered length
function coveredLength(intervals: Array<[number, number]>): number {
  if (!intervals.length) return 0;
  intervals.sort((a, b) => a[0] - b[0]);
  let total = 0, [curA, curB] = intervals[0];
  for (let i = 1; i < intervals.length; i++) {
    const [a, b] = intervals[i];
    if (a <= curB) curB = Math.max(curB, b);
    else { total += curB - curA; curA = a; curB = b; }
  }
  return total + (curB - curA);
}

for (let seed = 1; seed <= count; seed++) {
  const cfg = resolveSeedToConfig(seed);
  const s = generateProgression(cfg);
  const g = cfg.groove;
  const st = stats[g];
  const plan = s.arrangementPlan!;
  const cc = GM128_GROOVE_CC_PROFILES[g];
  const bpm = cfg.tempoBpm;
  const msPerBeat = 60000 / bpm;

  st.songs++;
  st.bpmSum += bpm;
  st.bpmMin = Math.min(st.bpmMin, bpm);
  st.bpmMax = Math.max(st.bpmMax, bpm);
  st.totalBars += s.totalBars;
  const dProg = s.drumProgram ?? 0;
  st.drumPrograms[dProg] = (st.drumPrograms[dProg] ?? 0) + 1;

  // Map bar -> section profile
  const barSec: string[] = [];
  if (s.songPalette) {
    for (const sec of s.songPalette.sections) {
      const k = sec.slotRef === 'intro' ? 'intro' : sec.slotRef === 'outro' ? 'outro' : sec.profile;
      for (let b = 0; b < sec.bars; b++) barSec.push(k);
    }
  }

  // 1. Drums & Fills
  const songHatVels = new Set<number>();
  let sKickSum = 0, sKickN = 0, sSnareSum = 0, sSnareN = 0, sHatSum = 0, sHatN = 0;
  const drumsByBar = new Map<number, typeof s.drums>();
  for (const d of s.drums) {
    st.drumHits++;
    let arr = drumsByBar.get(d.bar);
    if (!arr) { arr = []; drumsByBar.set(d.bar, arr); }
    arr.push(d);
    if (d.piece === 'kick') { st.kickVelSum += d.velocity; st.kickCount++; sKickSum += d.velocity; sKickN++; }
    if (SNARES.has(d.piece) && !d.isFill) {
      st.snareVelSum += d.velocity; st.snareCount++; sSnareSum += d.velocity; sSnareN++;
      // Measure actual layback on beat 1.0/3.0 (or 2.0 for halftime)
      const nearestBeat = Math.round(d.beatInBar);
      if (Math.abs(d.beatInBar - nearestBeat) < 0.08 && (nearestBeat === 1 || nearestBeat === 2 || nearestBeat === 3)) {
        st.snareBeat24LaybackMsSum += (d.beatInBar - nearestBeat) * msPerBeat;
        st.snareBeat24N++;
      }
    }
    if (HATS.has(d.piece)) {
      st.hatVelSum += d.velocity; st.hatCount++; sHatSum += d.velocity; sHatN++;
      songHatVels.add(d.velocity);
    }
    if (d.piece === 'crash' || d.piece === 'crash2') st.crashCount++;
  }
  st.hatDistinctVelsPerSongSum += songHatVels.size;

  for (let bIdx = 0; bIdx < s.totalBars; bIdx++) {
    const barNum = bIdx + 1;
    const bp = plan.bars[bIdx];
    const bDrums = drumsByBar.get(barNum) ?? [];
    if (bp.drum === 'stripped') {
      st.strippedBars++;
      if (bDrums.some(d => d.piece === 'kick')) st.strippedWithKick++;
    }
    if (bp.drum === 'drive') {
      st.driveBars++;
      if (bDrums.some(d => d.id.includes('drv-oh-14'))) st.driveOpenHatLift++;
    }
    if (bp.fill > 0) {
      st.fillBarsTotal++;
      if (bp.fill === 2) st.fillBigBars++;
      const v = bp.drumFill.variation;
      st.fillVarCounts[v]++;
      if (bp.drumFill.bandStop) st.fillWithBandStop++;
      const fillHits = bDrums.filter(d => d.isFill);
      const hasTom = fillHits.some(d => TOMS.has(d.piece));
      const hasFlam = fillHits.some(d => d.id.includes('fill-flam'));
      const hasOhKick = v === 1 && fillHits.some(d => d.piece === 'open_hat') && fillHits.some(d => d.piece === 'kick');
      if (hasTom) {
        st.fillWithToms++;
        if (g === 'boombap' || g === 'lofi_halftime') {
          push('lofiTomFills', `#${seed} ${g} bar${barNum} (fill=${bp.fill}, var=${v}, ${barSec[bIdx]}): ${fillHits.map(h => `${h.piece}@${h.beatInBar.toFixed(2)}(v${h.velocity})`).join(', ')}`);
        }
      }
      if (hasFlam) st.fillWithFlam++;
      if (hasOhKick) st.fillWithOpenHatKick++;
      if ((g === 'jazz' || g === 'jazz_bossa') && v === 2) {
        st.fillJazz16thSteps++;
        push('jazz16thFills', `#${seed} ${g} bar${barNum} (fill=${bp.fill}, ${bpm}bpm): ${fillHits.map(h => `${h.piece}@${h.beatInBar.toFixed(3)}(v${h.velocity})`).join(', ')}`);
      }
    }
  }

  // 2. Comp analysis (Voicing, Pedal, Gaps, Pattern Mix, Snare Collision, Timing)
  const pedalByChord = new Map<string, typeof s.pedals>();
  for (const p of s.pedals) {
    let arr = pedalByChord.get(p.chordId);
    if (!arr) { arr = []; pedalByChord.set(p.chordId, arr); }
    arr.push(p);
  }
  const notesByChord = new Map<string, typeof s.notes>();
  let sCompVelSum = 0, sCompN = 0;
  for (const n of s.notes) {
    st.compNotes++;
    st.compVelSum += n.velocity;
    st.compVelMin = Math.min(st.compVelMin, n.velocity);
    st.compVelMax = Math.max(st.compVelMax, n.velocity);
    sCompVelSum += n.velocity; sCompN++;
    if (n.hand === 'LH') st.compLhNotes++; else st.compRhNotes++;
    if (n.articulation === 'passing') st.compPassingNotes++;
    if ((n.compFlags ?? 0) & COMP_GRACE) st.compGraceNotes++;
    let arr = notesByChord.get(n.chordId);
    if (!arr) { arr = []; notesByChord.set(n.chordId, arr); }
    arr.push(n);
  }

  for (const [ci, ch] of s.chords.entries()) {
    const scoreDur = ch.timing?.scoreDuration ?? ch.durationBeats;
    if (scoreDur <= 2.01) st.splitHalfBarSlots++;
    if (ch.harmonyStep === 3) st.step3BridgeSlots++;
    const hasMaj3 = ch.intervals.some(iv => iv % 12 === 4);
    const hasMin3 = ch.intervals.some(iv => iv % 12 === 3);
    const hasMin7 = ch.intervals.some(iv => iv % 12 === 10);
    const hasMaj7 = ch.intervals.some(iv => iv % 12 === 11);
    const hasAlt = ch.intervals.some(iv => [1, 6, 8].includes(iv % 12)) || (hasMaj3 && hasMin3);
    if (hasMaj3 && hasMin7) {
      st.dom7Chords++;
      if (hasAlt) st.alteredDomChords++;
    } else if (hasMaj7 || (hasMin3 && hasMin7) || ch.intervals.some(iv => iv === 14 || iv === 9)) {
      st.maj7m9WarmChords++;
    }

    if (ch.directive?.hold === 2) continue;
    const cNotes = notesByChord.get(ch.id) ?? [];
    if (!cNotes.length) continue;
    st.compTotalChords++;
    const peds = pedalByChord.get(ch.id) ?? [];
    if (peds.length > 0) st.compPedalChords++;

    const patCode = ch.afePatterns?.[0] ?? 'unknown';
    st.compPatternCounts[patCode] = (st.compPatternCounts[patCode] ?? 0) + 1;
    const isAfePat = patCode.startsWith('AFE-');
    for (const n of cNotes) {
      if (n.articulation === 'passing') continue;
      if (isAfePat) { st.compVelByPatternType.afeSum += n.velocity; st.compVelByPatternType.afeN++; }
      else { st.compVelByPatternType.ptSum += n.velocity; st.compVelByPatternType.ptN++; }
    }

    // Coverage including CC64 pedal
    const chStart = ch.beatStart, chEnd = ch.beatStart + ch.durationBeats;
    const ivs: Array<[number, number]> = cNotes.map(n => [Math.max(chStart, n.startBeat), Math.min(chEnd, n.startBeat + n.durationBeats)]);
    for (const p of peds) ivs.push([Math.max(chStart, p.startBeat), Math.min(chEnd, p.endBeat)]);
    st.compSoundingBeats += coveredLength(ivs);
    st.compTotalChordBeats += ch.durationBeats;

    // Cross-chord gap >= 1 beat (same section, non-hold, non-drop)
    const next = s.chords[ci + 1];
    if (next && next.cycleIndex === ch.cycleIndex && !ch.directive?.hold && !next.directive?.hold &&
        ch.directive?.drum !== 'drum_drop' && next.directive?.drum !== 'drum_drop') {
      const nextNotes = notesByChord.get(next.id) ?? [];
      if (nextNotes.length > 0) {
        st.compChordPairs++;
        const endA = Math.max(...cNotes.map(n => n.startBeat + n.durationBeats), ...peds.map(p => p.endBeat));
        const startB = Math.min(...nextNotes.map(n => n.startBeat));
        if (startB - endA >= 1.0 - 1e-4) st.compGapsGe1b++;
      }
    }

    // Group into grips (attacks within 70ms / groupId)
    const nonPass = cNotes.filter(n => n.articulation !== 'passing').sort((a, b) => a.startBeat - b.startBeat);
    const grips: Array<typeof nonPass> = [];
    for (const n of nonPass) {
      const prevG = grips[grips.length - 1];
      if (prevG && ((n.groupId && prevG[0].groupId === n.groupId) || n.startBeat - prevG[0].startBeat < 0.08)) {
        prevG.push(n);
      } else {
        grips.push([n]);
      }
    }
    const barSnareTicks = (drumsByBar.get(ch.bar) ?? [])
      .filter(d => SNARES.has(d.piece) && !d.isFill && d.velocity >= 60)
      .map(d => tick(d.startBeat));
    const barKickBeat1 = (drumsByBar.get(ch.bar) ?? []).find(d => d.piece === 'kick' && d.beatInBar < 0.05);

    for (const grp of grips) {
      st.compGrips++;
      st.compTotalNonPassGrips++;
      const midis = grp.map(x => x.midi);
      st.compVoicesPerGripSum += midis.length;
      st.compSpanSum += Math.max(...midis) - Math.min(...midis);
      const rh = grp.filter(x => x.hand === 'RH');
      if (rh.length) {
        const top = Math.max(...rh.map(x => x.midi));
        const lo = Math.min(...rh.map(x => x.midi));
        st.compRhTopSum += top;
        st.compRhMax = Math.max(st.compRhMax, top);
        st.compRhMin = Math.min(st.compRhMin, lo);
      }
      if (grp.some(x => (x.rollOffsetMs ?? 0) > 0)) st.compRolledGrips++;

      // Check snare backbeat collision (within 35 ticks = ~30ms of strong snare!)
      const headTick = tick(grp[0].startBeat);
      if (barSnareTicks.some(stck => Math.abs(headTick - stck) <= 35)) {
        st.compOnSnareBackbeatHits++;
        if (g === 'boombap' || g === 'lofi_halftime' || g === 'rnb') {
          push('compSnareClash', `#${seed} ${g} bar${ch.bar} ${patCode} ${ch.symbol}: grip@${(grp[0].startBeat%4).toFixed(3)} hits snare backbeat`);
        }
      }

      // Check beat-1 alignment with kick (for non-pickup chords on beat 0)
      if (barKickBeat1 && Math.abs(grp[0].startBeat - (ch.bar - 1) * 4) < 0.08 && ch.timing?.gridStart === (ch.bar - 1) * 4) {
        const diff = headTick - tick(barKickBeat1.startBeat);
        st.compBeat1OnKickPairs++;
        st.compBeat1OnKickDiffTicksAbsSum += Math.abs(diff);
        st.compBeat1LagTicksSum += diff;
        const hasLh = grp.some(x => x.hand === 'LH');
        if (hasLh) { st.compMixedBeat1LagSum += diff; st.compMixedBeat1N++; }
        else { st.compRhOnlyBeat1LagSum += diff; st.compRhOnlyBeat1N++; }
      }
    }
  }
  st.chordsPerBarSum += s.chords.length / s.totalBars;

  // 3. Bass mix & beat-1 alignment
  let sBassSum = 0, sBassN = 0;
  for (const b of s.bassNotes) {
    st.bassVelSum += b.velocity; st.bassNotes++;
    sBassSum += b.velocity; sBassN++;
    const bar = Math.floor(b.startBeat / 4) + 1;
    if (Math.abs(b.startBeat - (bar - 1) * 4) < 0.05) {
      const k1 = (drumsByBar.get(bar) ?? []).find(d => d.piece === 'kick' && d.beatInBar < 0.05);
      if (k1) {
        st.bassBeat1OnKickDiffSum += tick(b.startBeat) - tick(k1.startBeat);
        st.bassBeat1OnKickN++;
      }
    }
  }

  // 4. PAD analysis
  if (s.activePadEnabled && s.padNotes.length > 0) {
    st.padSongs++;
    st.padTotalBarsInPadSongs += s.totalBars;
    st.padPrograms[s.padProgram] = (st.padPrograms[s.padProgram] ?? 0) + 1;
    const padCc = resolvePadChannelCc(s.padProgram, GROOVE_MODE_META[g].bankGroove);
    st.padCc7Sum += padCc.cc7;
    st.padCc74Sum += padCc.cc74;

    const midi = performanceTimeline(s);
    const pair = pairedPadMidiGain(midi, plan.bars);
    if (pair) {
      st.padCompDbSum += pair.db;
      st.padCompSongs++;
      st.padCompSeconds += pair.seconds;
      if (samples.padMix.length < 6) {
        const cc11 = midi.messages.filter(e => e.data[0] === 0xb4 && e.data[1] === 11).map(e => e.data[2]);
        push('padMix', `#${seed} ${g} PC${s.padProgram} full-song PAD CC11 n=${cc11.length} range=${Math.min(...cc11)}–${Math.max(...cc11)} ` +
          `drive overlap=${pair.seconds.toFixed(2)}s PAD-Comp=${pair.db.toFixed(2)}dB`);
      }
    }

    const padActiveSet = new Set<number>();
    for (let bIdx = 0; bIdx < s.totalBars; bIdx++) {
      const sk = barSec[bIdx] ?? 'single';
      const ps = st.padSectionActive[sk] ?? (st.padSectionActive[sk] = { bars: 0, active: 0 });
      ps.bars++;
      if (plan.bars[bIdx].pad.tier > 0) {
        padActiveSet.add(bIdx + 1);
        ps.active++;
      }
    }
    st.padActiveBars += padActiveSet.size;

    for (const p of s.padNotes) {
      st.padNotes++;
      st.padVelSum += p.velocity;
      st.padMotions[p.motion] = (st.padMotions[p.motion] ?? 0) + 1;
      // Compare PAD pitch vs concurrent Comp RH top
      const pOn = tick(p.startBeat), pOff = tick(p.startBeat + p.durationBeats);
      const compHere = s.notes.filter(c => c.hand === 'RH' && tick(c.startBeat + c.durationBeats) > pOn + 24 && tick(c.startBeat) < pOff - 24);
      if (compHere.length > 0) {
        st.padOverlappingCompNotes++;
        const compTop = Math.max(...compHere.map(c => c.midi));
        if (p.midi < compTop) st.padBelowCompTopNotes++;
      }
    }
  }

  // 5. Preserve the legacy non-PAD mix estimates for comparison with previous runs.
  const dbKick = sKickN ? legacyMidiDb(cc.drumCc7Volume, 127, sKickSum / sKickN, 127) : -60;
  const dbSnare = sSnareN ? legacyMidiDb(cc.drumCc7Volume, 127, sSnareSum / sSnareN, 122) : -60;
  const dbHat = sHatN ? legacyMidiDb(cc.drumCc7Volume, 127, sHatSum / sHatN, 106) : -60;
  const dbBass = sBassN ? legacyMidiDb(108, 120, sBassSum / sBassN, 127) : -60;
  const dbComp = sCompN ? legacyMidiDb(cc.pianoCc7Volume, 120, sCompVelSum / sCompN, 127) : -60;
  st.dbKickSum += dbKick; st.dbSnareSum += dbSnare; st.dbHatSum += dbHat;
  st.dbBassSum += dbBass; st.dbCompSum += dbComp;
  if ((g === 'boombap' || g === 'lofi_halftime') && samples.lofiMixSnapshot.length < 6) {
    push('lofiMixSnapshot',
      `#${seed} ${g} v${cfg.drumKitVariant} ${bpm}bpm drPC=${s.drumProgram} bassPC=${s.bassProgram} pad=${s.activePadEnabled ? `PC${s.padProgram}` : 'OFF'}: ` +
      `Kick=${dbKick.toFixed(1)}dB Snare=${dbSnare.toFixed(1)}dB Bass=${dbBass.toFixed(1)}dB Comp=${dbComp.toFixed(1)}dB (Kick-Comp=+${(dbKick - dbComp).toFixed(1)}dB, Bass-Comp=+${(dbBass - dbComp).toFixed(1)}dB)`
    );
  }
}

console.log(`=== FULL MULTI-TRACK MUSICALITY AUDIT (Read-Only, Seeds 1..${count}) ===\n`);

console.log('--- PART 1: INSTRUMENTATION, RELATIVE MIDI GAIN ESTIMATES & CC PROFILE ---');
console.log('PAD-Comp averages one dB ratio per paired song. Only drive bars with simultaneous nonzero ch4 and ch2 output count.');
console.log('Per song, 10 log10(PAD energy / Comp energy). Integrate summed (CC7 × CC11 × note velocity / 127³)⁴ over shared seconds using MIDI tempo and CC events.');
console.log('CC64 ≥ 64 holds released keys until lift or retrigger. Other ratios retain whole-song mean velocities and fixed CC/NRPN assumptions.');
console.log('No device measurements. Estimates omit timbre, envelopes and effects and cannot establish acoustic loudness.');
const paired = Object.values(stats).reduce((n, s) => n + s.padCompSongs, 0);
const padSongs = Object.values(stats).reduce((n, s) => n + s.padSongs, 0);
console.log(`Paired ${paired}/${padSongs} songs containing PAD notes. Excluded ${padSongs - paired} without shared drive time.`);
console.table(GROOVE_MODES.map(g => {
  const s = stats[g];
  const cc = GM128_GROOVE_CC_PROFILES[g];
  const dKick = s.dbKickSum / s.songs, dSnare = s.dbSnareSum / s.songs, dHat = s.dbHatSum / s.songs;
  const dBass = s.dbBassSum / s.songs, dComp = s.dbCompSum / s.songs;
  const padComp = s.padCompSongs ? s.padCompDbSum / s.padCompSongs : null;
  return {
    groove: g,
    bpm: `${s.bpmMin}-${s.bpmMax} (${avg(s.bpmSum, s.songs)})`,
    'Comp/Bass/DrCC7': `${cc.pianoCc7Volume}/${108}/${cc.drumCc7Volume}`,
    'CompCC74/72/91/93': `${cc.pianoCc74Brightness}/${cc.pianoCc72Release}/${cc.pianoCc91Reverb}/${resolveCompChorusSend(g)}`,
    'DrCC74/72/91': `${cc.drumCc74Brightness}/${cc.drumCc72Release}/${cc.drumCc91Reverb}`,
    'Kick-Comp(dB)': (dKick - dComp >= 0 ? '+' : '') + (dKick - dComp).toFixed(1),
    'Snare-Comp(dB)': (dSnare - dComp >= 0 ? '+' : '') + (dSnare - dComp).toFixed(1),
    'Bass-Comp(dB)': (dBass - dComp >= 0 ? '+' : '') + (dBass - dComp).toFixed(1),
    'Hat-Snare(dB)': (dHat - dSnare).toFixed(1),
    'PAD-Comp(dB)': padComp === null ? (s.padSongs ? 'N/A' : 'OFF') : (padComp >= 0 ? '+' : '') + padComp.toFixed(1),
    'paired/PAD songs': `${s.padCompSongs}/${s.padSongs}`,
    'overlap(s)': s.padCompSeconds.toFixed(1),
  };
}));

console.log('\n--- PART 2: GROOVE & MICRO-TIMING (Actual ms at Groove Avg BPM) ---');
console.table(GROOVE_MODES.map(g => {
  const s = stats[g];
  const c = GROOVE_MODE_META[g].contract;
  const avgBpm = s.bpmSum / s.songs;
  const ms = (beats: number) => (beats * 60000 / avgBpm).toFixed(1) + 'ms';
  return {
    groove: g,
    gridSwing: `${c.grid} ${(c.swingRatio * 100).toFixed(1)}%`,
    avgBpm: avgBpm.toFixed(1),
    rhLayback: ms(c.rhLaybackBeats),
    snareLayback: ms(c.snareBackbeatLaybackBeats ?? 0),
    measSnareLag: avg(s.snareBeat24LaybackMsSum, s.snareBeat24N) + 'ms',
    hatOffset: ms(c.hatOffsetBeats ?? 0),
    bassOffset: ms(c.bassPocketOffsetBeats),
    'compB1(RHonly/Mix)t': `${avg(s.compRhOnlyBeat1LagSum, s.compRhOnlyBeat1N)}t / ${avg(s.compMixedBeat1LagSum, s.compMixedBeat1N)}t`,
    'bassB1-kick(t)': avg(s.bassBeat1OnKickDiffSum, s.bassBeat1OnKickN) + 't',
  };
}));

console.log('\n--- PART 3: DRUMS & DRUM FILLS ---');
console.table(GROOVE_MODES.map(g => {
  const s = stats[g];
  return {
    groove: g,
    kitsPC: Object.entries(s.drumPrograms).map(([k, v]) => `PC${k}:${v}`).join(' '),
    'vKick/Snr/Hat': `${avg(s.kickVelSum, s.kickCount)}/${avg(s.snareVelSum, s.snareCount)}/${avg(s.hatVelSum, s.hatCount)}`,
    hatUniqV: avg(s.hatDistinctVelsPerSongSum, s.songs),
    crashes: s.crashCount,
    fillBars: s.fillBarsTotal,
    'var0/1/2/3/4': s.fillVarCounts.join('/'),
    tomFills: `${s.fillWithToms} (${pct(s.fillWithToms, s.fillBarsTotal)})`,
    flamFills: `${s.fillWithFlam} (${pct(s.fillWithFlam, s.fillBarsTotal)})`,
    bandStops: s.fillWithBandStop,
    jazz16thFills: s.fillJazz16thSteps,
    strippedKick: `${s.strippedWithKick}/${s.strippedBars}`,
    driveOHLift: `${s.driveOpenHatLift}/${s.driveBars}`,
  };
}));

console.log('\n--- PART 4: COMP PIANO / EP TEXTURES, PEDAL, VOICING & ALIGNMENT ---');
console.table(GROOVE_MODES.map(g => {
  const s = stats[g];
  return {
    groove: g,
    'vel(min/avg/max)': `${s.compVelMin}/${avg(s.compVelSum, s.compNotes)}/${s.compVelMax}`,
    'PT/AFE vel': `${avg(s.compVelByPatternType.ptSum, s.compVelByPatternType.ptN)} / ${avg(s.compVelByPatternType.afeSum, s.compVelByPatternType.afeN)}`,
    pedalPct: pct(s.compPedalChords, s.compTotalChords),
    dutyCycle: pct(s.compSoundingBeats, s.compTotalChordBeats),
    gapsGe1b: pct(s.compGapsGe1b, s.compChordPairs),
    'v/grip': avg(s.compVoicesPerGripSum, s.compGrips),
    spanSt: avg(s.compSpanSum, s.compGrips),
    rhTopAvg: avg(s.compRhTopSum, s.compGrips),
    rolledPct: pct(s.compRolledGrips, s.compGrips),
    snareHitPct: pct(s.compOnSnareBackbeatHits, s.compTotalNonPassGrips),
    passingN: s.compPassingNotes,
  };
}));

console.log('\n--- PART 4b: TOP COMP PATTERNS PER GROOVE ---');
for (const g of GROOVE_MODES) {
  const s = stats[g];
  const top = Object.entries(s.compPatternCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k, v]) => `${k}:${pct(v, s.compTotalChords)}`)
    .join(', ');
  console.log(`  ${g.padEnd(20)} ${top}`);
}

console.log('\n--- PART 5: PAD ORCHESTRATION & REGISTER ---');
console.table(GROOVE_MODES.map(g => {
  const s = stats[g];
  const progs = Object.entries(s.padPrograms).sort((a, b) => b[1] - a[1]).map(([k, v]) => `PC${k}:${v}`).join(' ');
  const mots = Object.entries(s.padMotions).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${pct(v, s.padNotes)}`).join(' ');
  return {
    groove: g,
    padRate: pct(s.padSongs, s.songs),
    actBarsInPadSongs: pct(s.padActiveBars, s.padTotalBarsInPadSongs),
    avgVel: avg(s.padVelSum, s.padNotes),
    'avgCC7/74': s.padSongs ? `${avg(s.padCc7Sum, s.padSongs)}/${avg(s.padCc74Sum, s.padSongs)}` : '—',
    belowCompTop: pct(s.padBelowCompTopNotes, s.padOverlappingCompNotes),
    programs: progs || '(OFF)',
    motions: mots || '—',
  };
}));

console.log('\n--- PART 5b: PAD SECTION ACTIVITY (Inside PAD-Enabled Songs) ---');
for (const g of GROOVE_MODES) {
  const s = stats[g];
  if (!s.padSongs) continue;
  const order = ['intro', 'A1', 'B1', 'A2', 'C', 'B2', 'A3', 'outro'];
  const row = order.filter(k => s.padSectionActive[k]).map(k => {
    const x = s.padSectionActive[k];
    return `${k}:${pct(x.active, x.bars)}`;
  }).join(' | ');
  console.log(`  ${g.padEnd(20)} ${row}`);
}

console.log('\n--- PART 6: HARMONIC RHYTHM & CHILL COLOR PROFILE ---');
console.table(GROOVE_MODES.map(g => {
  const s = stats[g];
  const totalCh = Math.max(1, s.compTotalChords);
  return {
    groove: g,
    chordsPerBar: avg(s.chordsPerBarSum, s.songs),
    warmMaj7m9Pct: pct(s.maj7m9WarmChords, totalCh),
    dom7Pct: pct(s.dom7Chords, totalCh),
    alteredDomPct: pct(s.alteredDomChords, totalCh),
    halfBarSplitPct: pct(s.splitHalfBarSlots, totalCh),
    step3BridgePct: pct(s.step3BridgeSlots, totalCh),
  };
}));

console.log('\n--- PART 7: FORENSIC SAMPLES ---');
for (const [k, list] of Object.entries(samples)) {
  if (!list.length) continue;
  console.log(`\n[${k}] (${list.length} shown):`);
  for (const item of list) console.log('  ' + item);
}
