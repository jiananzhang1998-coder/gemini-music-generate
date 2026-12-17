import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BORROW_KIND,
  chooseDomainShift,
  planLocalBorrows,
  type BorrowChordSummary,
  type DomainShiftInput,
} from '../src/engine/borrowPlanner';
import { CHORD_QUALITY_REGISTRY, createArrangementPlan, HARMONY_L2_BORROW } from '../src/engine/harmonyEngine';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import type { ChordQualityId } from '../src/engine/types';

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

test('M2.1 scores the first chord against the lead-in and the style-specific last chord against the landing', () => {
  // One budget unit forces competing substitutions for Dm9 | G9 to be ranked.
  // In Jazz, keeping Cmaj7 and changing only its bass to G favors the G7alt ending.
  const cases = [
    [0, chord(9, 'min'), chord(0, 'maj9'), BORROW_KIND.BACKDOOR_2BAR],
    [1, chord(0), chord(0, 'maj7'), BORROW_KIND.BACKDOOR_2BAR],
    [1, chord(0), chord(0, 'maj7', 7), BORROW_KIND.MINOR_II_V_2BAR],
    [1, chord(0), chord(0, 'maj9'), BORROW_KIND.BACKDOOR_2BAR],
    [2, chord(0), chord(0, 'maj9'), BORROW_KIND.BACKDOOR_2BAR],
    [3, chord(0), chord(0, 'maj9'), BORROW_KIND.EPIC_2BAR],
    [4, chord(9, 'm7'), chord(0), BORROW_KIND.EPIC_2BAR],
    [4, chord(9, 'm7'), chord(0, 'maj9'), BORROW_KIND.MINOR_II_V_2BAR],
  ] as const;
  for (const [style, before, landing, kind] of cases) {
    const chords = [before, chord(2, 'm9'), chord(7, 'dom9'), landing];
    // A strict voice-leading advantage must survive the deterministic tie breaker.
    for (let seed = 0; seed < 32; seed++) {
      const pick = pickOne(chords, style, seed);
      assert.deepEqual([pick.idx, pick.kind], [2, kind], `style ${style}, seed ${seed}`);
    }
  }
});

test('M2.1 ranks a split slot using its preserved downbeat and actual outgoing chord', () => {
  const maj9 = chord(0, 'maj9'), firstInv = chord(0, 'maj', 4);
  const iv = chord(5, 'maj9'), ii = chord(2, 'm9'), v = chord(7, 'dom9');
  const twoCadences = [chord(0), iv, v, maj9, ii, v, maj9];
  const jazz = pickOne(twoCadences, 1, 0);
  assert.deepEqual([jazz.idx, jazz.kind], [2, BORROW_KIND.IV_TO_IV_FULL]);
  const pop = pickOne([chord(0), iv, firstInv, ii, v, firstInv], 3, 0);
  assert.deepEqual([pop.idx, pop.kind], [1, BORROW_KIND.IV_IV_SPLIT]);

  // Lo-Fi's iv6/9 variant can outrank the two-bar cadence, but iv9 alone cannot here.
  const lofi = Array.from({ length: 32 }, (_, seed) => pickOne(twoCadences, 0, seed));
  const variants = lofi.filter(p => p.kind === BORROW_KIND.IV_TO_IV_FULL);
  assert.ok(variants.length > 0 && variants.length < lofi.length);
  assert.ok(variants.every(p => p.useAltVariant));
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
