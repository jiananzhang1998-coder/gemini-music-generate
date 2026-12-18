import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { arrangementChecksum } from './arrangementChecksum';
import { GNU_C17_HEADER_CODE } from './gnuC17Source';
import { generateProgression, GROOVE_MODE_META, GROOVE_MODES } from './harmonyEngine';
import { compileMidiScore } from './midiExport';
import { COMP_GRACE, MIDI_PPQN } from './midiNotes';
import {
  computePadAvoidMask,
  generatePadScore,
  generatePadTrack,
  GROOVE_PAD_POOLS,
  PAD_PROGRAM_CATALOG,
  PAD_PROGRAM_ORDER,
  resolveStylePadProgram,
} from './padEngine';
import { SECTION_VOICES } from './sectionPlan';
import { findSeedMatching, inspectSeedFunnel, resolveSeedToConfig, STYLE_PAD_PCT } from './seedFunnel';
import { STYLES } from './sectionArrangement';
import type { ChordEvent, GrooveModeId } from './types';

test('Ch4 PAD catalog uses strictly native GM128 Bank 0 programs with valid family ceilings and groove x mode pools', () => {
  assert.equal(PAD_PROGRAM_ORDER.length, 15);
  for (const pc of PAD_PROGRAM_ORDER) {
    assert.ok(pc >= 0 && pc <= 127, `GM128 program out of range: ${pc}`);
    const spec = PAD_PROGRAM_CATALOG[pc];
    assert.equal(spec.program, pc);
    assert.ok(spec.maxVoices >= 1 && spec.maxVoices <= 3);
    assert.ok(spec.cc7Volume <= 86, `PAD PC ${pc} cc7=${spec.cc7Volume} must stay tucked under Comp`);
    assert.ok(spec.baseVelocity <= 68, `PAD PC ${pc} baseVelocity=${spec.baseVelocity} must stay under Comp`);
    if (spec.family === 'cello') assert.equal(spec.maxVoices, 1);
    if (spec.family === 'organ') {
      assert.equal(spec.maxVoices, 2);
      assert.equal(spec.ceilingMidi, 67, 'Organ pad must stay at or below G4');
    }
    if (spec.family === 'choir') assert.equal(spec.maxVoices, 2);
  }
  for (const groove of GROOVE_MODES) {
    const [majPool, minPool] = GROOVE_PAD_POOLS[groove];
    assert.ok(majPool.length >= 1 && minPool.length >= 1);
    for (const pc of [...majPool, ...minPool]) {
      assert.ok(PAD_PROGRAM_CATALOG[pc], `Unknown GM128 program ${pc} in ${groove}`);
    }
  }
  // Pianosong Cantabile locks Cello (42); Jazz manual fallbacks pick Organ (16) and Slow Strings (49)
  assert.equal(resolveStylePadProgram('pianosong', 'pianosong', 'auto', 123, false), 42);
  assert.equal(resolveStylePadProgram('pianosong', 'pianosong', 'auto', 456, true), 42);
  assert.equal(resolveStylePadProgram('jazz', 'jazz', 'auto', 789, false), 16);
  assert.equal(resolveStylePadProgram('jazz', 'jazz_bossa', 'auto', 789, true), 49);
});

// Force the full section choreography when a test needs more than a single voice.
const withPad = (seed: number) => ({
  ...resolveSeedToConfig(seed), textureComplexity: 'complex' as const, padEnabled: true,
});

test('Ch4 PAD honors Seed style probabilities, complexity gate, Jazz purity, section choreography, and sectionPlan voiceMask bits', () => {
  // 0. Seed Funnel rolls PAD per style probability (60/0/75/85/85%) cleanly without distorting other layers.
  const counts = STYLES.map(() => ({ hit: 0, total: 0 }));
  for (let s = 1; s <= 1500; s++) {
    const snap = inspectSeedFunnel(s);
    counts[snap.styleIndex].total++;
    if (snap.padAssigned) counts[snap.styleIndex].hit++;
  }
  for (let i = 0; i < STYLES.length; i++) {
    const rate = (100 * counts[i].hit) / counts[i].total;
    if (STYLE_PAD_PCT[i] === 0) {
      assert.equal(counts[i].hit, 0, `${STYLES[i]} must have 0% Seed PAD roll`);
    } else {
      assert.ok(
        Math.abs(rate - STYLE_PAD_PCT[i]) < 8,
        `${STYLES[i]} PAD rate ${rate.toFixed(1)}% drifted from ${STYLE_PAD_PCT[i]}%`
      );
    }
  }

  // 1. Explicit assignment permits a thin bed only where L1b assigned one.
  for (const style of STYLES) {
    const seed = findSeedMatching({ style, textureComplexity: 'complex' }, 100)!;
    const baseCfg = resolveSeedToConfig(seed);
    const simpleSong = generateProgression({ ...baseCfg, padEnabled: true, textureComplexity: 'simple' });
    const plan = simpleSong.arrangementPlan!;
    assert.ok(simpleSong.activePadEnabled && simpleSong.padNotes.length > 0);
    assert.ok(plan.bars.every(b => b.pad.tier <= 1));
    for (const sec of simpleSong.sectionPlan!.sections) {
      const ids = new Set(plan.slots.slice(sec.firstSlot, sec.firstSlot+sec.slotCount).map(s => s.harmony.id));
      const played = simpleSong.padNotes.some(note => ids.has(note.chordId));
      assert.equal(!!(sec.voiceMask & SECTION_VOICES.pad), played);
      if (played) assert.ok(plan.bars.slice(sec.firstBar-1, sec.lastBar).some(b => b.pad.tier === 1));
    }

    if (style === 'jazz') {
      assert.equal(baseCfg.padEnabled, false, 'Jazz Seed roll must keep PAD off');
      const jazzSeedSong = generateProgression(baseCfg);
      assert.equal(jazzSeedSong.activePadEnabled, false);
      const jazzManual = generateProgression({ ...baseCfg, padEnabled: true });
      assert.equal(jazzManual.activePadEnabled, true, 'Jazz manual padEnabled=true should preview PAD');
      assert.ok(jazzManual.padProgram === 16 || jazzManual.padProgram === 49);
    } else {
      const enabledSong = generateProgression({ ...baseCfg, padEnabled: true });
      assert.equal(enabledSong.activePadEnabled, true, `${style} complex enabled must activate Ch4 PAD`);
      assert.ok(enabledSong.padNotes.length > 0);
      const padChordIds = new Set(enabledSong.padNotes.map((n) => n.chordId));
      for (const sec of enabledSong.sectionPlan!.sections) {
        let hasPadInSec = false;
        for (let k = sec.firstSlot; k < sec.firstSlot + sec.slotCount; k++) {
          if (padChordIds.has(enabledSong.chords[k].id)) hasPadInSec = true;
        }
        assert.equal(Boolean(sec.voiceMask & SECTION_VOICES.pad), hasPadInSec);
      }
    }
  }

  // 2. Pianosong Cantabile keeps Intro & A1 pure solo piano, and enters with Cello (PC 42) in B1/C/B2.
  const cantabileSeed = findSeedMatching({ style: 'pianosong', groove: 'pianosong', songForm: 'standard' }, 1)!;
  const cantabile = generateProgression(withPad(cantabileSeed));
  assert.equal(cantabile.padProgram, 42);
  for (const sec of cantabile.songPalette!.sections) {
    const planSec = cantabile.sectionPlan!.sections[sec.cycleIndex];
    if (sec.profile.startsWith('in_') || sec.profile === 'A1') {
      assert.equal(planSec.voiceMask & SECTION_VOICES.pad, 0, `Cantabile ${sec.profile} must stay solo piano`);
    } else if (sec.profile === 'B1' || sec.profile === 'B2') {
      assert.ok((planSec.voiceMask & SECTION_VOICES.pad) !== 0, `Cantabile ${sec.profile} should bring in Cello`);
    }
  }

  // 3. Lo-Fi Boom Bap keeps Intro / A1 / A2 crisp and brings PAD in on C Drop / A3 return.
  const lofiSeed = findSeedMatching({ style: 'boombap', songForm: 'cycle_arc' }, 1)!;
  const lofi = generateProgression(withPad(lofiSeed));
  for (const sec of lofi.songPalette!.sections) {
    const planSec = lofi.sectionPlan!.sections[sec.cycleIndex];
    if (sec.profile.startsWith('in_') || sec.profile === 'A1' || sec.profile === 'A2') {
      assert.equal(planSec.voiceMask & SECTION_VOICES.pad, 0, `Lo-Fi ${sec.profile} must leave Beat open`);
    } else if (sec.profile === 'C' || sec.profile === 'A3') {
      assert.ok((planSec.voiceMask & SECTION_VOICES.pad) !== 0, `Lo-Fi ${sec.profile} should add warm haze`);
    }
  }

  // 4. Dramatic Pop keeps A1 completely open so B1 chorus entrance hits with full contrast.
  const popDramaticSeed = findSeedMatching({ style: 'pop', dynamicArc: 'dramatic', songForm: 'standard' }, 1)!;
  const popDramatic = generateProgression(withPad(popDramaticSeed));
  for (const sec of popDramatic.songPalette!.sections) {
    const planSec = popDramatic.sectionPlan!.sections[sec.cycleIndex];
    if (sec.profile === 'A1') {
      assert.equal(planSec.voiceMask & SECTION_VOICES.pad, 0, 'Dramatic Pop A1 must leave space before B1');
    } else if (sec.profile === 'B1' || sec.profile === 'B2') {
      assert.ok((planSec.voiceMask & SECTION_VOICES.pad) !== 0);
    }
  }
});

// Keep the score and the MIDI clock fixed to isolate entry timing and tie decisions.
function padFixture(groove: GrooveModeId, profile: string, lengths: number[]) {
  let totalBeats = 0;
  const chords: ChordEvent[] = lengths.map((durationBeats, i) => {
    const beatStart = totalBeats;
    totalBeats += durationBeats;
    return {
      id: String(i), cycleIndex: 0, cycleLabel: profile, bar: Math.floor(beatStart / 4) + 1,
      beatStart, durationBeats, symbol: 'Cmaj7', roman: 'I', functionLabel: 'Tonic',
      category: 'diatonic', rootPc: 0, bassPc: 0, intervals: [0, 4, 7, 11],
      chordScaleIntervals: 0xab5, lhNotes: [], rhNotes: [],
    };
  });
  return {
    style: GROOVE_MODE_META[groove].bankGroove, groove, chords, totalBeats, seed: 1,
    padEnabled: true, requestedProgram: 48, keyRootPc: 0, pianoNotes: [], bassNotes: [], fillKinds: [],
    sections: [{
      cycleIndex: 0, slotRef: 'A', label: profile, profile, bars: Math.ceil(totalBeats / 4),
      energy: 0.8, template: '4536251', sectionMood: 'groove', directives: [], seam: 'none',
    }],
  } satisfies Parameters<typeof generatePadTrack>[0];
}

test('Pedal holds across real chord changes, then yields to a sustained Comp conflict', () => {
  const input = padFixture('boombap', 'C', [4, 4, 4, 4]);
  Object.assign(input.chords[1], { rootPc: 9, bassPc: 9, intervals: [0, 3, 7, 10], chordScaleIntervals: 0x5ad });
  const held = generatePadTrack(input);
  assert.deepEqual(held.padNotes.map(n => [n.motion, n.midi, n.durationBeats]), [['pedal', 67, 16 - 36 / 480]]);
  const guarded = generatePadTrack({
    ...input,
    pianoNotes: [{ id: 'rh', chordId: '1', midi: 66, hand: 'RH', velocity: 80, startBeat: 4, durationBeats: 4 }],
  });
  assert.equal(guarded.padNotes[0].durationBeats, 4 - 36 / 480);
  assert.equal(guarded.padNotes[1].startBeat, 4);
  assert.notEqual(guarded.padNotes[1].midi, 67);
});

test('PAD keeps a long written slot but releases repeated short chords and button tails at the tie limit', () => {
  const score = (lengths: number[], button = false) => {
    const input = padFixture('boombap', 'C', lengths);
    if (button) input.chords[1].directive = { drum: 'tacet', fill: 0, energy: 0.6, entry: false, tier: 1, hold: 2 };
    return generatePadScore(input);
  };
  const gates = (part: ReturnType<typeof score>) =>
    part.notes.map(n => [n.onTick, n.offTick, n.releaseLead]);
  assert.deepEqual(gates(score([160])), [[0, 76764, 36]]);
  assert.deepEqual(gates(score([4, ...Array(24).fill(1)])), [[0, 7644, 36]]);
  assert.deepEqual(gates(score([4, 4], true)), [[0, 3792, 48]]);
  assert.deepEqual(gates(score([4, 0.25], true)), [[0, 1884, 36]]);
  const stopped = score([16, 4], true);
  assert.deepEqual(gates(stopped), [[0, 7644, 36]]);
  assert.ok(stopped.expression.every(e => e.tick < 16 * MIDI_PPQN));
});

test('Bloom staggers new voices by style and shortens delays before cuts. Block attacks together', () => {
  const entries = (groove: GrooveModeId, profile: string, length = 4, cut = false) => {
    const result = generatePadTrack({
      ...padFixture(groove, profile, [length]),
      stopTimeBars: cut ? new Set([1]) : undefined,
    });
    return result.padNotes.map(n => {
      assert.ok(Math.round(n.durationBeats * MIDI_PPQN) >= 600);
      assert.equal(Math.round((n.startBeat + n.durationBeats) * MIDI_PPQN), cut ? 1380 : length * 480 - 36);
      return [n.motion, n.startBeat];
    });
  };
  assert.deepEqual(entries('pop', 'B1'), [['bloom', 0], ['bloom', 2]]);
  assert.deepEqual(entries('pianosong_cinematic', 'C', 4, true), [['bloom', 0], ['bloom', 1]]);
  assert.deepEqual(entries('pop_16th_ballad', 'B1', 2), [['bloom', 0], ['bloom', 0.5]]);
  assert.deepEqual(entries('rnb', 'C'), [['bloom', 0.5], ['bloom', 0.5]]);
  assert.deepEqual(entries('lofi_halftime', 'A3'), [['bloom', 0], ['bloom', 1]]);
  assert.deepEqual(entries('pop', 'B2'), [['block', 0], ['block', 0], ['block', 0]]);
});

test('Line connects actual targets in steps and stays monophonic in Cantabile and manual Bossa', () => {
  const ov701 = { templateA: 'jazz_8_modal_so_what', templateB: 'jazz_autumn_leaves_8', templateC: 'jazz_min_251_8' } as const;
  for (const seed of [7, 5, 57, 701, 20, 13]) {
    const song = generateProgression(seed === 701 ? { ...withPad(seed), ...ov701 } : withPad(seed));
    const line = song.padNotes;
    assert.equal(song.padProgram, [5, 7, 57].includes(seed) ? 42 : 49);
    if (seed === 701) {
      // Comp sustains F4. PAD holds Eb4 through the two Cm11 bars without doubling the piano.
      const bar = song.chords.find(c => c.bar === 31)!;
      const start = bar.timing!.scoreStart + 2;
      assert.ok(song.notes.some(n => n.chordId === bar.id && n.hand === 'RH' && n.midi === 65 &&
        n.startBeat >= start && n.durationBeats * MIDI_PPQN >= 168));
      const sustained = line.filter(n => n.chordId === bar.id);
      assert.deepEqual(sustained.map(n => n.midi), [63]);
      assert.ok(!sustained[0].isPassing && sustained[0].durationBeats > 7);
    } else if (seed === 57 || seed === 20) {
      assert.equal(line.length, seed === 57 ? 29 : 30);
      assert.ok(line.every(n => !n.isPassing));
    } else {
      const passing = line.filter(n => n.isPassing);
      assert.equal(passing.length, 1);
      if (seed === 7) {
        // The piano approaches G3 through F3 in bar 13. Cello has room for G2–A2–Bb2.
        assert.equal(line.length, 22);
        assert.deepEqual(line.filter(n => n.startBeat >= 48 && n.startBeat <= 52).map(n => n.midi), [43, 45, 46]);
      }
      if (seed === 13) assert.equal(passing[0].midi, 64);
    }
    for (const [i, n] of line.entries()) {
      assert.equal(n.motion, 'line');
      if (i > 0) assert.ok(line[i - 1].startBeat + line[i - 1].durationBeats < n.startBeat);
      if (!n.isPassing) continue;
      const from = line[i - 1], to = line[i + 1];
      assert.ok(from && to && !from.isPassing && !to.isPassing);
      assert.ok(n.velocity < from.velocity);
      const a = n.midi - from.midi, b = to.midi - n.midi;
      assert.ok(a * b > 0 && Math.abs(a) <= 2 && Math.abs(b) <= 2);
      const ch = song.chords.find(c => c.id === n.chordId)!;
      assert.ok(ch.chordScaleIntervals! & (1 << ((n.midi - ch.rootPc) % 12)));
      assert.equal(n.startBeat, ch.timing!.scoreStart + ch.timing!.scoreDuration - (song.padProgram === 42 ? 1 : 2));
    }
  }
});

test('Cantabile releases before the solo fill and remembers the last interval at the next entry', () => {
  const song = generateProgression({ ...withPad(39), bassMode: 'on' });
  const last = song.chords.filter(c => c.bar === 36).at(-1)!;
  const next = song.chords.find(c => c.bar === 37)!;
  const from = song.padNotes.find(n => n.chordId === last.id)!;
  const to = song.padNotes.find(n => n.chordId === next.id)!;
  assert.ok(song.fillBars.includes(36) && from.startBeat + from.durationBeats <= 143);
  assert.equal(to.startBeat, 144);
  const bass = [last, next].map(ch => song.bassNotes.find(n => n.chordId === ch.id)!.midi);
  assert.deepEqual(bass, [47, 44]);
  assert.equal((from.midi - bass[0]) % 12, 7);
  assert.notEqual((to.midi - bass[1]) % 12, 7);
});

test('Manual jazz organ keeps the major third on Eb7alt when the #9 is excluded', () => {
  const song = generateProgression({
    ...withPad(51), templateA: 'jazz_8_dorian_vamp_cadence', templateB: 'rnb_8_just_two_of_us', templateC: 'jazz_autumn_leaves_8',
  });
  const alt = song.chords.find(c => c.bar === 20 && c.symbol === 'Eb7alt')!;
  assert.equal(song.padProgram, 16);
  assert.ok(song.padNotes.some(n => n.motion === 'block' && n.chordId === alt.id && n.midi === 55));
});

test('5D anti-collision & H44 musicality invariants hold across 200 assembled songs', () => {
  const ensemble: number[] = [];
  let totalPadNotes = 0;
  let tiedNotes = 0;
  let celloBassOffCount = 0;
  let celloBassOnCount = 0;
  let celloParallel58 = 0;
  let compCoreM2Count = 0;
  let sus4Total = 0;
  let sus4KeptP4 = 0;
  let slashMaj3Total = 0;
  let slashMaj3Doubled = 0;
  let borrowCharTotal = 0;
  let borrowCharHit = 0;
  let domResTotal = 0;
  let dom7Resolved = 0;

  const pc12 = (n: number) => ((n % 12) + 12) % 12;
  const rot12 = (mask: number, s: number) => (((mask << pc12(s)) | (mask >>> (12 - pc12(s)))) & 0xfff);
  const isPar58 = (p1: number, p2: number, n1: number, n2: number) => {
    const d1 = n1 - p1;
    const d2 = n2 - p2;
    if (d1 === 0 || d2 === 0 || (d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) return false;
    const iv = pc12(p2 - p1);
    return (iv === 7 || iv === 0) && pc12(n2 - n1) === iv;
  };

  for (let seed = 1; seed <= 200; seed++) {
    // Exercise the Cello/Bass collision checks even for Cantabile, whose auto mode is solo.
    const cfg = { ...resolveSeedToConfig(seed), textureComplexity: 'complex', bassMode: 'on' } as const;
    const res = generateProgression(cfg);
    if (!res.activePadEnabled) continue;
    const spec = PAD_PROGRAM_CATALOG[res.padProgram];
    assert.ok(res.padCcEvents.length <= res.chords.length * 3);
    const chordsById = new Map(res.chords.map((c) => [c.id, c]));

    // Hardware MIDI stream hygiene on Ch4: zero CC64, strictly whitelisted CCs, zero note overlap.
    const { events } = compileMidiScore(res);
    const activeCh4 = new Set<number>();
    for (const { data: [st, key] } of events) {
      if ((st & 15) !== 4) continue;
      const op = st & 0xf0;
      if (op === 0x90) {
        assert.ok(!activeCh4.has(key), `Ch4 overlapping note ${key} at seed ${seed}`);
        activeCh4.add(key);
      } else if (op === 0x80) {
        assert.ok(activeCh4.delete(key), `Ch4 unmatched note-off ${key} at seed ${seed}`);
      } else if (op === 0xb0) {
        assert.notEqual(key, 64, `Ch4 must never emit CC64 (seed ${seed})`);
        assert.ok([7, 11, 72, 74, 91, 93].includes(key), `Non-whitelisted Ch4 CC${key} at seed ${seed}`);
      }
    }
    assert.equal(activeCh4.size, 0, `Unclosed Ch4 notes at seed ${seed}`);

    // Full-lifetime conflict & H44 scale fidelity audit against Bass, Comp RH, avoid masks, register bounds, and breaks.
    for (const n of res.padNotes) {
      totalPadNotes++;
      const on = Math.round(n.startBeat * MIDI_PPQN);
      const off = Math.round((n.startBeat + n.durationBeats) * MIDI_PPQN);
      const ch = chordsById.get(n.chordId)!;
      if (n.durationBeats > ch.durationBeats + 0.1) tiedNotes++;

      if (res.padProgram !== 42) {
        ensemble.push(n.midi);
        assert.ok(n.midi >= 55, `Ensemble PAD below viola floor G3 (${n.midi}) at seed ${seed}`);
      }
      assert.ok(n.midi <= spec.ceilingMidi, `PAD above ceiling (${n.midi} > ${spec.ceilingMidi}) at seed ${seed}`);

      let bassOverlap = false;
      for (const b of res.bassNotes) {
        const bon = Math.round(b.startBeat * MIDI_PPQN);
        const boff = Math.round((b.startBeat + b.durationBeats) * MIDI_PPQN);
        if (boff <= on + 24 || bon >= off - 24) continue;
        bassOverlap = true;
        if (res.padProgram !== 42) {
          assert.ok(
            n.midi - b.midi >= 10,
            `Viola-pocket PAD too close to Bass (${n.midi} vs ${b.midi}) at seed ${seed}`
          );
        }
        assert.ok(
          n.midi - b.midi !== 13 && n.midi - b.midi !== 25,
          `PAD b9 clash with Bass (${n.midi} vs ${b.midi}) at seed ${seed}`
        );
      }
      if (res.padProgram === 42) {
        if (bassOverlap) {
          celloBassOnCount++;
          assert.ok(n.midi >= 53 && n.midi <= 64, `Cello with Bass out of tenor range (${n.midi}) at seed ${seed}`);
        } else {
          celloBassOffCount++;
          assert.ok(n.midi >= 43 && n.midi <= 55, `Cello without Bass out of low range (${n.midi}) at seed ${seed}`);
        }
      }

      for (const p of res.notes) {
        if (p.hand !== 'RH') continue;
        const pon = Math.round(p.startBeat * MIDI_PPQN);
        const poff = Math.round((p.startBeat + p.durationBeats) * MIDI_PPQN);
        if (poff <= on + 24 || pon >= off - 24) continue;
        // Ignore transient grace / <0.35b passing ornaments, matching the PAD solver's sustained Comp mask.
        if (poff - pon < 168 || ((p.compFlags ?? 0) & COMP_GRACE) !== 0) continue;
        if (Math.abs(n.midi - p.midi) === 1) compCoreM2Count++;
      }

      const { avoidMask, relMask } = computePadAvoidMask(ch.rootPc, ch.intervals, 0);
      assert.equal(avoidMask & (1 << pc12(n.midi)), 0, `PAD hit avoid tone at seed ${seed}`);

      // Strict H44 chordScaleIntervals contract check (zero out-of-scale extensions!)
      if (ch.chordScaleIntervals) {
        const allowed = (rot12(relMask, ch.rootPc) | rot12(ch.chordScaleIntervals & 0xfff, ch.rootPc)) & 0xfff;
        assert.ok(
          (allowed & (1 << pc12(n.midi))) !== 0,
          `PAD note ${n.midi} outside H44 chordScale on ${ch.symbol} at seed ${seed}`
        );
      }

      if (cfg.groove === 'pianosong_cinematic' && res.fillBars.includes(ch.bar)) {
        assert.ok(n.startBeat + n.durationBeats <= ch.bar * 4 - 1 + 1e-4, `Cinematic PAD bled past Beat 4 fill cut`);
      }
    }

    // Per-slot archetype & voice-leading musicality metrics
    const domainIsMinor = res.songPalette?.isMinor ?? false;
    let prevCelloMidi = -1;
    let prevCelloBass = -1;
    let prevDom7Midi = -1;
    let prevDomRoot = -1;
    for (let ci = 0; ci < res.chords.length; ci++) {
      const ch = res.chords[ci];
      const on = Math.round(ch.beatStart * MIDI_PPQN);
      const off = Math.round((ch.beatStart + ch.durationBeats) * MIDI_PPQN);
      const sounding = res.padNotes.filter((n) => {
        const non = Math.round(n.startBeat * MIDI_PPQN);
        const noff = Math.round((n.startBeat + n.durationBeats) * MIDI_PPQN);
        return noff > on + 48 && non < off - 48;
      });
      if (sounding.length === 0) {
        prevCelloMidi = -1;
        prevCelloBass = -1;
        prevDom7Midi = -1;
        prevDomRoot = -1;
        continue;
      }
      // Tied notes must remain legal in every subsequent chord as well as their attack chord.
      const { avoidMask, sharpAlterMask, relMask } = computePadAvoidMask(ch.rootPc, ch.intervals);
      for (const n of sounding) {
        assert.equal((avoidMask | sharpAlterMask) & (1 << pc12(n.midi)), 0);
        assert.ok((relMask | ch.chordScaleIntervals!) & (1 << pc12(n.midi - ch.rootPc)));
      }
      const pcs = new Set(sounding.map((n) => pc12(n.midi)));
      const hasMin3 = (relMask & (1 << 3)) !== 0;
      const hasMaj3 = (relMask & (1 << 4)) !== 0;
      const hasP4 = (relMask & (1 << 5)) !== 0;
      const hasMin7 = (relMask & (1 << 10)) !== 0;
      const isSus4 = hasP4 && !hasMaj3 && !hasMin3;
      const isDom7 = hasMaj3 && hasMin7;
      const isSlashMaj3 = pc12(ch.bassPc) !== pc12(ch.rootPc) && pc12(ch.bassPc - ch.rootPc) === 4;

      if (res.padProgram === 42) {
        const bNote = res.bassNotes.find((b) => {
          const bon = Math.round(b.startBeat * MIDI_PPQN);
          const boff = Math.round((b.startBeat + b.durationBeats) * MIDI_PPQN);
          return boff > on + 48 && bon < off - 48;
        });
        if (bNote && prevCelloMidi >= 0 && prevCelloBass >= 0) {
          if (isPar58(prevCelloBass, prevCelloMidi, bNote.midi, sounding[0].midi)) celloParallel58++;
        }
        prevCelloMidi = sounding[0].midi;
        prevCelloBass = bNote ? bNote.midi : -1;
      } else {
        if (isSus4) {
          sus4Total++;
          if (pcs.has(pc12(ch.rootPc + 5))) sus4KeptP4++;
        }
        if (isSlashMaj3) {
          slashMaj3Total++;
          if (pcs.has(pc12(ch.rootPc + 4))) slashMaj3Doubled++;
        }
        if (ch.category === 'modal_interchange') {
          const domPc = pc12(ch.tonalDomainPc ?? (cfg.keyRootPc ?? 0));
          const domScale = rot12(domainIsMinor ? 0x5ad : 0xab5, domPc);
          const charMask = rot12(relMask, ch.rootPc) & ~domScale & 0xfff;
          if (charMask !== 0) {
            borrowCharTotal++;
            if (sounding.some((n) => (charMask & (1 << pc12(n.midi))) !== 0)) borrowCharHit++;
          }
        }
        if (prevDom7Midi >= 0 && (pc12(prevDomRoot - ch.rootPc) === 7 || pc12(prevDomRoot - ch.rootPc) === 1)) {
          domResTotal++;
          if (sounding.some((n) => prevDom7Midi - n.midi >= 1 && prevDom7Midi - n.midi <= 2)) dom7Resolved++;
        }
        prevDom7Midi = isDom7 ? (sounding.find((n) => pc12(n.midi) === pc12(ch.rootPc + 10))?.midi ?? -1) : -1;
        prevDomRoot = isDom7 ? pc12(ch.rootPc) : -1;
      }
    }
  }

  // Also test Cello with Bass explicitly OFF on Cantabile to verify dual-register lock.
  const cantabileSeed = findSeedMatching({ style: 'pianosong', groove: 'pianosong' }, 42)!;
  const celloSolo = generateProgression({ ...withPad(cantabileSeed), bassMode: 'off' });
  assert.ok(celloSolo.padNotes.length > 0);
  for (const n of celloSolo.padNotes) {
    assert.ok(n.midi >= 43 && n.midi <= 55, `Bass-off Cello should anchor G2..G3 (got ${n.midi})`);
    celloBassOffCount++;
  }

  assert.ok(totalPadNotes > 2500, `Expected substantial PAD output (got ${totalPadNotes})`);
  ensemble.sort((a, b) => a - b);
  const median = ensemble[Math.floor(ensemble.length / 2)];
  assert.ok(median >= 61 && median <= 64, `Unexpected ensemble register center ${median}`);
  assert.ok(ensemble[Math.floor(ensemble.length * 0.9)] <= 69);
  assert.ok(ensemble.at(-1)! <= 71);
  assert.ok(tiedNotes / totalPadNotes > 0.18, `Expected >=18% true common-tone ties (got ${(100 * tiedNotes / totalPadNotes).toFixed(1)}%)`);
  assert.ok(celloBassOnCount > 0 && celloBassOffCount > 0, 'Both Cello bass-on and bass-off registers must be exercised');
  assert.equal(celloParallel58, 0, `Cello must never move in parallel 5th/8ve against Bass (got ${celloParallel58})`);
  assert.equal(compCoreM2Count, 0, `Sustained Comp RH m2 clash must be strictly zero (got ${compCoreM2Count}/${totalPadNotes})`);
  if (sus4Total >= 10) {
    assert.ok(sus4KeptP4 / sus4Total >= 0.94, `sus4 P4 retention too low: ${sus4KeptP4}/${sus4Total}`);
  }
  if (slashMaj3Total >= 10) {
    assert.ok(slashMaj3Doubled / slashMaj3Total <= 0.25, `1st-inv slash M3 doubling too high: ${slashMaj3Doubled}/${slashMaj3Total}`);
  }
  if (borrowCharTotal >= 10) {
    assert.ok(borrowCharHit / borrowCharTotal >= 0.6, `Modal borrow char-tone hit too low: ${borrowCharHit}/${borrowCharTotal}`);
  }
  if (domResTotal >= 10) {
    assert.ok(dom7Resolved / domResTotal >= 0.4, `V7->I 7th resolution rate too low: ${dom7Resolved}/${domResTotal}`);
  }
});

test('Ch4 PAD TS vs GNU C17 parity across 100 seeds, both tiers and manual PAD including Jazz', { timeout: 30000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pad-c17-parity-'));
  try {
    fs.writeFileSync(path.join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    const bin = path.join(dir, 'c17_audit');
    const auditPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tests/c17_audit.c');
    execFileSync('cc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', '-I', dir, auditPath, '-lm', '-o', bin]);

    for (const variant of ['complex', 'simple', 'manual'] as const) {
      const args = ['1', '100', variant === 'simple' ? '1' : '0'];
      if (variant === 'manual') args.push('--pad-on');
      const lines = execFileSync(bin, args, { encoding: 'utf8' }).trim().split('\n');
      assert.equal(lines.length, 100);
      for (let seed = 1; seed <= 100; seed++) {
        const cfg = resolveSeedToConfig(seed);
        cfg.textureComplexity = variant === 'simple' ? 'simple' : 'complex';
        if (variant === 'manual') cfg.padEnabled = true;
        const song = generateProgression(cfg);
        const tsHash = arrangementChecksum(song).toString(16).padStart(8, '0');
        const cHash = lines[seed - 1].split(' ')[1];
        assert.equal(cHash, tsHash, `Seed ${seed} (${variant}, ${cfg.groove}) 4-track checksum mismatch`);
      }
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('PAD leaves semitone space around a left-hand C4 without changing the played trio', () => {
  const cfg = resolveSeedToConfig(1341);
  const song = generateProgression({ ...cfg, padEnabled: true });
  const without = generateProgression({ ...cfg, padEnabled: false });
  const nonPad = (s: typeof song) => compileMidiScore(s).events
    .filter(e => (e.data[0] & 15) !== 4 && e.data[0] < 0xf0).map(e => [e.tick, e.data]);
  assert.deepEqual(nonPad(song), nonPad(without));
  const left = song.notes.find(n => n.hand === 'LH' && n.midi === 60 && n.gridTick === 116 * MIDI_PPQN)!;
  assert.ok(left && left.durationBeats > 0.9);
  const pad = song.padNotes.filter(n => n.startBeat < left.startBeat + left.durationBeats &&
    n.startBeat + n.durationBeats > left.startBeat);
  assert.deepEqual(pad.map(n => [n.midi, n.startBeat, n.durationBeats]), [[67, 116, 3.425]]);
  assert.ok(song.padNotes.some(n => n.startBeat === 119.5 && Math.abs(n.midi - pad[0].midi) <= 2));
});
