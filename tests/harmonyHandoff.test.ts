import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHORD_QUALITY_REGISTRY, createArrangementPlan, HARMONY_L2_ALL, HARMONY_L2_BORROW,
  HARMONY_L2_TONICIZE,
} from '../src/engine/harmonyEngine';
import { hasDom7SusIntervals, hasDominant7Intervals } from '../src/engine/harmonyIntervals';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { activeEnvLayer, activeTonicization } from '../src/engine/tonalContext';
import { BorrowScope, type GeneratorConfig } from '../src/engine/types';

const m2 = HARMONY_L2_BORROW;
const m2m1 = m2 | HARMONY_L2_TONICIZE;
const all = HARMONY_L2_ALL;
function bars(seed: number, mask: number, start: number, end = start, overrides: Partial<GeneratorConfig> = {}) {
  return createArrangementPlan({ ...resolveSeedToConfig(seed), ...overrides, harmonyL2Mask: mask })
    .slots.map(({ harmony, timing }) => ({ ...harmony, timing })).filter(ch => ch.bar >= start && ch.bar <= end);
}

test('authored ii–V arrivals survive borrowing, tonicization and passing even when the chain is diatonic', () => {
  const cases: readonly [number, number, Partial<GeneratorConfig>][] = [
    [286, 25, { templateA: 'pop_min_aeolian_8', templateB: 'piano_8_minor_line_bass', templateC: 'jazz_8_minor_line_cliche' }],
    [12, 22, { templateA: 'lofi_minor_four_chord_soul_4', templateB: 'rnb_8_just_two_of_us', templateC: 'lofi_8_jazzhop_minor_circle' }],
    [26, 10, { templateA: 'jazz_8_modal_so_what', templateB: 'lofi_8_jazzhop_minor_circle', templateC: 'rnb_8_just_two_of_us' }],
    [203, 9, {}],
  ];
  for (const [seed, at, ov] of cases) {
    const written = bars(seed, 0, at, at + 2, ov);
    for (const mask of [m2, HARMONY_L2_TONICIZE, m2m1, all]) {
      const chords = bars(seed, mask, at, at + 2, ov);
      assert.deepEqual(chords.map(c => c.symbol), written.map(c => c.symbol), `#${seed} mask ${mask}`);
      const [ii, v, target] = chords;
      assert.deepEqual([ii, v].map(c => c.tonalContext!.departure?.role), ['prep_ii', 'dom_v']);
      assert.equal(ii.tonalContext!.departure?.nextTargetPc, target.rootPc);
      assert.equal(v.appliedLength, 3);
      assert.equal(target.tonalContext!.arrival?.fromChainLen, 3);
      assert.equal(target.tonalContext!.arrival?.fromSource, 'authored');
    }
  }
  assert.deepEqual(bars(286, all, 24, 24, cases[0][2]).map(c => c.symbol), ['Ebadd9']);
});

test('a closed M2 gate passes B1 through and does not require M1 to be enabled', () => {
  const original = bars(1, 0, 13, 16);
  const through = bars(1, m2, 13, 16);
  assert.equal(original.length, 4);
  const signature = (seq: typeof original) => seq.map(c => [
    c.symbol, c.bassPc, c.timing.scoreDuration, c.step2Module, c.chordScaleIntervals, c.tonalContext!.localColor,
  ]);
  assert.deepEqual(signature(through), signature(original));
  for (const mask of [m2m1, all]) {
    const [v, landing] = bars(1, mask, 14, 15);
    assert.equal(v.step2Module, 'M1_tonicize');
    assert.equal(v.tonalContext!.departure?.nextTargetPc, landing.rootPc);
    assert.equal(landing.symbol, original[2].symbol);
  }
});

test('M1 splits the committed M2 chord and keeps the color, energy allowance and landing through M3', () => {
  const [written] = bars(8, 0, 19);
  const [donor] = bars(8, m2, 19);
  assert.notEqual(donor.rootPc, written.rootPc);
  assert.equal(donor.timing.scoreDuration, 4);
  for (const mask of [m2m1, all]) {
    const [head, tail, landing] = bars(8, mask, 19, 20);
    assert.deepEqual([head, tail].map(c => c.timing.scoreDuration), [2, 2]);
    assert.deepEqual([head, tail].map(c => c.step2Module), ['M2_borrow', 'M1_tonicize']);
    assert.equal(head.chordScaleIntervals, donor.chordScaleIntervals);
    assert.equal(head.borrowedFrom, donor.borrowedFrom);
    assert.equal(head.symbol, donor.symbol);
    assert.equal(head.tonalContext!.localBorrow, true);
    assert.equal(tail.tonalContext!.localBorrow, false);
    assert.ok(tail.sectionEnergy! - written.sectionEnergy! <= 0.060001);
    assert.equal(activeTonicization(tail.tonalContext!)?.tonicPc, landing.rootPc);
    assert.equal(landing.tonalContext!.arrival?.fromSource, 'M1_tonicize');
  }
});

test('a borrowed environment survives M1 and M3 and expires independently of the approach', () => {
  for (const mask of [m2m1, all]) {
    const [, approach, target] = bars(34, mask, 32, 33);
    const ctx = approach.tonalContext!;
    assert.equal(ctx.home.tonicPc, 2);
    assert.deepEqual(ctx.tempLayers.map(t => [t.kind, t.source, t.tonicPc]), [
      ['mode_shift', 'M2_domain', 7], ['tonicization', 'M1_tonicize', 0],
    ]);
    assert.equal(target.tonalContext!.tempDepth, 1);
    assert.equal(activeEnvLayer(target.tonalContext!), activeEnvLayer(ctx));
    assert.equal(target.tonalContext!.arrival?.resolvedTargetPc, target.rootPc);
  }
  const [input] = bars(173, m2m1, 29);
  const [output] = bars(173, all, 29);
  assert.equal(output.step2Module, 'M3_passing');
  assert.notEqual(output.bassPc, input.bassPc);
  assert.equal(output.rootPc, input.rootPc);
  assert.equal(output.borrowScope, BorrowScope.Section);
  assert.equal(output.chordScaleIntervals, input.chordScaleIntervals);
  assert.equal(activeEnvLayer(output.tonalContext!).tonicPc, activeEnvLayer(input.tonalContext!).tonicPc);
});

test('written plagal colors publish their source and a redirected V of the home tonic stays local', () => {
  for (const [seed, source] of [[4, 'dorian IV'], [16, 'parallel minor iv']] as const) {
    const [ch] = bars(seed, all, 46);
    assert.equal(ch.harmonyStep, 1);
    assert.equal(ch.borrowedSource, 'modal_interchange');
    assert.equal(ch.borrowedFrom, source);
    assert.equal(ch.tonalContext!.localBorrow, true);
    assert.equal(ch.tonalContext!.tempDepth, 0);
    assert.equal(ch.borrowScope, BorrowScope.None);
  }
  const [v, tonic] = bars(187, all, 2, 3);
  assert.equal(tonic.rootPc, v.tonalContext!.home.tonicPc);
  assert.equal(v.roman, 'V13');
  assert.equal(v.mustResolve, true);
  assert.equal(v.appliedLength, 0);
  assert.equal(v.borrowedSource, 'none');
  assert.equal(v.tonalContext!.departure, undefined);
});

test('a new landing at an intro cut supersedes a deceptive color only when the dominant resolves', () => {
  for (let keyRootPc = 0; keyRootPc < 12; keyRootPc++) {
    const config = { ...resolveSeedToConfig(17785), keyRootPc };
    const written = createArrangementPlan({ ...config, template: 'andalusian_epic',
      songAssembly: 'single', harmonyL2Mask: 0 }).slots[3].harmony;
    assert.equal(written.tonalContext!.localColor, 'special_dominant');
    assert.equal(written.tonalContext!.departure, undefined);
    const slots = createArrangementPlan(config).slots;
    const v = slots[3].harmony, target = slots[4].harmony;
    assert.equal(v.symbol, written.symbol);
    assert.equal(v.tonalContext!.localColor, 'none');
    assert.equal(v.tonalContext!.departure?.nextTargetPc, target.rootPc);
    assert.equal(v.tonalContext!.departure?.nextTargetQuality, 'minor');
    assert.equal(target.tonalContext!.arrival?.fromChainLen, 2);
  }
});

test('the eleventh in m11 never implies a suspended dominant', () => {
  const q = CHORD_QUALITY_REGISTRY;
  assert.equal(hasDom7SusIntervals(q.m11.intervals), false);
  assert.equal(hasDominant7Intervals(q.m11.intervals), false);
  assert.equal(hasDom7SusIntervals(q.dom7sus4.intervals), true);
  assert.equal(hasDom7SusIntervals(q.dom9sus4.intervals), true);
  assert.equal(hasDom7SusIntervals(q.dom7_alt.intervals), false);
  assert.equal(hasDominant7Intervals(q.dom7_alt.intervals), true);
});
