import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BORROW_KIND,
  chooseDomainShift,
  planLocalBorrows,
  type BorrowChordSummary,
  type DomainShiftInput,
} from '../src/engine/borrowPlanner';
import { CHORD_QUALITY_REGISTRY, createArrangementPlan, generateProgression, HARMONY_L2_BORROW } from '../src/engine/harmonyEngine';
import { exportProgressionToMidiBytes } from '../src/engine/midiExport';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import type { ChordQualityId } from '../src/engine/types';
import { midiTracks } from './readMidi';

const intervalsOf = (q: ChordQualityId) => CHORD_QUALITY_REGISTRY[q].intervals;

function chord(relRoot: number, qualityId: ChordQualityId = 'maj', relBass = relRoot): BorrowChordSummary {
  return { relRoot, relBass, qualityId, intervals: intervalsOf(qualityId), category: 'diatonic', durationHalfBeats: 8 };
}

function pickOne(chords: BorrowChordSummary[], style: number, seed: number) {
  const slots = chords.map((c, i) => ({
    ...c, cleanZone: 0, beatEndHalf: (i + 1) * 8,
    protectedTarget: false, isPhraseStart: false, isCadenceLanding: false,
  }));
  return planLocalBorrows({
    slots, style, seed, isMinor: false, borrowBudget: 1, intervalsOf,
    hasSeamOverride: false, isBuildupSeam: false, seamLastBarHalf: (slots.length - 1) * 8, seamNextRoot: -1,
  })[0];
}

test('M2.1 preserves the best two-bar window and weights equivalent cadences by the actual landing', () => {
  const cases = [
    [0, chord(9, 'min'), chord(0, 'maj9'), BORROW_KIND.BACKDOOR_2BAR],
    [2, chord(0), chord(0, 'maj9'), BORROW_KIND.BACKDOOR_2BAR],
    [3, chord(0), chord(0, 'maj9'), BORROW_KIND.EPIC_2BAR],
  ] as const;
  for (const [style, before, landing, kind] of cases) {
    const chords = [before, chord(2, 'm9'), chord(7, 'dom9'), landing];
    for (let seed = 0; seed < 32; seed++) {
      const pick = pickOne(chords, style, seed);
      assert.deepEqual([pick.idx, pick.kind], [2, kind], `style ${style}, seed ${seed}`);
    }
  }
  function minorCount(style: 1 | 4, landing: BorrowChordSummary) {
    const before = style === 1 ? chord(0) : chord(9, 'm7');
    const chords = [before, chord(2, 'm9'), chord(7, 'dom9'), landing];
    const alternative = style === 1 ? BORROW_KIND.BACKDOOR_2BAR : BORROW_KIND.EPIC_2BAR;
    let count = 0;
    for (let seed = 0; seed < 2048; seed++) {
      const pick = pickOne(chords, style, seed);
      assert.equal(pick.idx, 2);
      if (pick.kind === BORROW_KIND.MINOR_II_V_2BAR) count++;
      else assert.equal(pick.kind, alternative);
    }
    assert.ok(count > 0 && count < 2048);
    return count;
  }
  // Changing only the landing bass to G favours the G7alt ending.
  const jazz = minorCount(1, chord(0, 'maj7'));
  assert.ok(minorCount(1, chord(0, 'maj9')) < jazz);
  assert.ok(jazz < 1024 && minorCount(1, chord(0, 'maj7', 7)) > 1024);
  assert.ok(minorCount(4, chord(0)) < 1024 && minorCount(4, chord(0, 'maj9')) > 1024);
});

function performance(seed: number) {
  const song = generateProgression(resolveSeedToConfig(seed));
  const [track] = midiTracks(exportProgressionToMidiBytes(song));
  const keys = (status: number, bar: number) => track.messages
    .filter(m => m.status === status && m.value && m.tick >= (bar - 1) * 1920 && m.tick < bar * 1920)
    .map(m => m.key);
  return {
    at: (bar: number) => song.chords.find(c => c.bar === bar)!,
    bass: (bar: number) => keys(0x93, bar)[0],
    comp: (bar: number) => keys(0x92, bar).map(m => m % 12),
  };
}

test('M2.1 Jazz iiø–V7alt and backdoor both sound their colour and resolve to G', () => {
  for (const [seed, names, bass, colour] of [
    [226, ['Am7(b5)', 'D7alt', 'G6(9)'], [33, 38, 43], 3], // D7 b9
    [341, ['Cm9', 'F9(#11)', 'G6(9)'], [36, 41, 43], 11], // F9 #11
  ] as const) {
    const p = performance(seed);
    assert.deepEqual([18, 19, 20].map(b => p.at(b).symbol), names);
    assert.deepEqual([18, 19, 20].map(p.bass), bass);
    for (const b of [18, 19]) {
      assert.equal(p.at(b).step2Module, 'M2_borrow');
      assert.equal(p.at(b).timing!.scoreDuration, 4);
    }
    const v = p.at(19);
    assert.deepEqual([v.tsdFunction, v.mustResolve, v.appliedLength], ['D', true, 0]);
    for (const pc of [(v.rootPc + 4) % 12, (v.rootPc + 10) % 12, colour]) {
      assert.ok(p.comp(19).includes(pc), `#${seed} missing PC ${pc}`);
    }
  }
});

test('M2.1 I → bIIImaj9 → IV sounds the mediant without a tritone bass entrance', () => {
  const p = performance(313);
  assert.deepEqual([21, 22, 23].map(b => p.at(b).symbol), ['Eadd9', 'Gmaj9', 'Amaj9']);
  assert.equal(p.at(22).step2Module, 'M2_borrow');
  assert.deepEqual([21, 22, 23].map(p.bass), [40, 43, 45]);
  for (const pc of [11, 6, 9]) assert.ok(p.comp(22).includes(pc)); // B, F#, A
  const mediant = (lead: BorrowChordSummary) =>
    pickOne([lead, chord(4, 'm7'), chord(5, 'maj9'), chord(2, 'm9')], 3, 42);
  assert.equal(mediant(chord(0))?.kind, BORROW_KIND.CHROMATIC_BIII);
  assert.equal(mediant(chord(9, 'm9')), undefined);
  assert.equal(mediant(chord(0, 'dom6_9', 9)), undefined);
});

test('M3-B H44 sus2 becomes add9 over a third only inside a playable descending bass line', () => {
  const original = createArrangementPlan({ ...resolveSeedToConfig(1570), harmonyL2Mask: 0 });
  assert.equal(original.slots.find(s => s.harmony.bar === 24)!.harmony.qualityId, 'h44_sus2');
  const p = performance(1570);
  assert.equal(p.at(24).step2Module, 'M3_passing');
  assert.deepEqual([23, 24, 25].map(b => p.at(b).symbol), ['Cadd9', 'G(add9)/B', 'Amadd9']);
  assert.deepEqual([23, 24, 25].map(p.bass), [36, 35, 33]);
  assert.ok(p.comp(24).includes(11) && p.comp(24).includes(9) && !p.comp(24).includes(0));
  for (let keyRootPc = 0; keyRootPc < 12; keyRootPc++) {
    const song = generateProgression({ ...resolveSeedToConfig(1570), keyRootPc });
    const [a, b, c] = [23, 24, 25].map(bar => {
      const ch = song.chords.find(ch => ch.bar === bar)!;
      return song.bassNotes.find(n => n.chordId === ch.id)!.midi;
    });
    assert.ok(a <= 47 && c >= 33);
    assert.deepEqual([a - b, b - c], [1, 2]);
  }
});

test('M2.1 ranks a split slot using its preserved downbeat and actual outgoing chord', () => {
  const maj9 = chord(0, 'maj9'), firstInv = chord(0, 'maj', 4);
  const iv = chord(5, 'maj9'), ii = chord(2, 'm9'), v = chord(7, 'dom9');
  const twoCadences = [chord(0), iv, v, maj9, ii, v, maj9];
  const jazz = pickOne(twoCadences, 1, 0);
  // The second cadence remains eligible. The written IV–V–I cannot spend the Jazz draw.
  assert.equal(jazz.idx, 5);
  assert.ok(jazz.kind === BORROW_KIND.BACKDOOR_2BAR || jazz.kind === BORROW_KIND.MINOR_II_V_2BAR);
  assert.equal(pickOne(twoCadences.slice(0, 4), 1, 0), undefined);
  assert.equal(pickOne(twoCadences.slice(0, 4), 2, 0).kind, BORROW_KIND.IV_TO_IV_FULL);
  const pop = pickOne([chord(0), iv, firstInv, ii, v, firstInv], 3, 0);
  assert.deepEqual([pop.idx, pop.kind], [1, BORROW_KIND.IV_IV_SPLIT]);

  // Lo-Fi's iv6/9 variant can outrank the two-bar cadence, but iv9 alone cannot here.
  const lofi = Array.from({ length: 32 }, (_, seed) => pickOne(twoCadences, 0, seed));
  const variants = lofi.filter(p => p.kind === BORROW_KIND.IV_TO_IV_FULL);
  assert.ok(variants.length > 0 && variants.length < lofi.length);
  assert.ok(variants.every(p => p.useAltVariant));
});

test('Jazz leaves the V of IV–V–I sounding for four beats, R&B can still split it', () => {
  const base = { ...resolveSeedToConfig(1), songAssembly: 'single', songMinor: false,
    template: 'pop_8_komuro_6451', keyRootPc: 7 } as const;
  for (const harmonyL2Mask of [2, 7]) {
    for (const groove of ['jazz', 'jazz_bossa', 'rnb_halftime'] as const) {
      const song = generateProgression({ ...base, groove, harmonyL2Mask });
      const chords = [...song.chords.filter(c => c.bar === 2 || c.bar === 3), song.chords.find(c => c.bar === 4)!];
      const [smf] = midiTracks(exportProgressionToMidiBytes(song));
      const notes = smf.messages.filter(m => m.tick >= 3840 && m.tick < 5760 && m.value);
      const bass = notes.filter(m => m.status === 0x93);
      if (groove === 'rnb_halftime') {
        assert.deepEqual(chords.map(c => c.symbol), ['Cmaj9', 'Cm9', 'F13', 'Gmaj9']);
        assert.deepEqual([bass[0].key, bass.find(n => n.tick >= 4800)!.key], [36, 41]);
      } else {
        assert.deepEqual(chords.map(c => c.symbol), ['Cmaj9', 'D9sus4', 'Gmaj9']);
        assert.equal(chords[1].timing!.scoreDuration, 4);
        assert.equal(bass[0].key, 38);
        const comp = notes.filter(m => m.status === 0x92).map(m => m.key % 12);
        for (const tone of [7, 0, 4]) assert.ok(comp.includes(tone)); // G, C, E over D
      }
    }
  }
});

const bridge: DomainShiftInput = {
  style: 3, isMinor: false, seed: 36, bridgeBars: 8, bridgeAxisTier: 0, hasStepwiseBass: false,
  prevTail: chord(0), bridgeHead: chord(0), bridgeSecond: null,
  bridgeBar4: chord(0), bridgeBar5: chord(7), bridgeTail: chord(0), nextHead: chord(0),
};

test('M2.2 evaluates the actual bar 4 → 5 handoff before any M1 pickup exists', () => {
  const whole = chooseDomainShift({ ...bridge, bridgeBar5: null });
  assert.deepEqual(whole, { shift: 3, phraseCut: false, keepBar1: false });

  // G transposed by +5 shares all three pitches with C. The whole-section winner (+3) does not.
  assert.deepEqual(chooseDomainShift(bridge), { shift: 5, phraseCut: true, keepBar1: false });

  // No admissible shift of a C triad shares two pitches with C. A whole bar in root
  // position before that boundary cannot be used as a promise of a later pickup.
  assert.deepEqual(chooseDomainShift({ ...bridge, bridgeBar5: chord(0) }), whole);
  // Even identical pitch sets must not introduce a tritone bass jump.
  assert.deepEqual(chooseDomainShift({ ...bridge, bridgeBar5: chord(7, 'maj', 1) }), whole);
  // A valid pivot cannot override an invalid exit (G7 +5 would land on C7 → C).
  assert.deepEqual(chooseDomainShift({ ...bridge, bridgeTail: chord(7, 'dom7') }), whole);
});

test('M2 passes through when its draw fails or neither scope has an admissible boundary', () => {
  const unchanged = { shift: 0, phraseCut: false, keepBar1: false };
  assert.deepEqual(chooseDomainShift({ ...bridge, seed: 1 }), unchanged);
  assert.deepEqual(chooseDomainShift({ ...bridge, bridgeTail: chord(0, 'dom7') }), unchanged);
});

test('M2-only output preserves both pivot conditions on the actual phrase boundary', () => {
  let checked = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), harmonyL2Mask: HARMONY_L2_BORROW });
    for (const section of plan.songPalette!.sections) {
      if (section.modalPhraseStart !== 5) continue;
      const chords = plan.slots.map(slot => slot.harmony).filter(c => c.cycleIndex === section.cycleIndex);
      const cut = chords.findIndex(c => c.bar === chords[0].bar + 4);
      assert.ok(cut > 0, `missing phrase boundary at seed ${seed}`);
      const from = chords[cut - 1], to = chords[cut];
      const left = new Set(from.intervals.map(i => (i + from.rootPc) % 12));
      const right = new Set(to.intervals.map(i => (i + to.rootPc) % 12));
      assert.ok([...right].filter(pc => left.has(pc)).length >= 2, `weak pivot at seed ${seed}`);
      assert.notEqual(Math.abs(from.bassPc - to.bassPc), 6, `bass tritone at seed ${seed}`);
      checked++;
    }
  }
  assert.ok(checked > 0, 'the sample must exercise phrase borrowing');
});
