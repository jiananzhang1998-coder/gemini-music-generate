import assert from 'node:assert/strict';
import test from 'node:test';
import { formatContractSticker } from '../src/components/ChordTimeline';
import { createArrangementPlan, generateArrangementScore, stampHarmonyContractStickers } from '../src/engine/harmonyEngine';
import { buildHarmonyLabProgression, HARMONY_LAB_EXAMPLES } from '../src/engine/harmonyLabCatalog';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { activeTonicization } from '../src/engine/tonalContext';
import { toward, writtenScore } from './tonalFixtures';

const plan = (seed: number) => createArrangementPlan(resolveSeedToConfig(seed));
const bar = (seed: number, b: number) => plan(seed).slots.map(s => s.harmony).filter(c => c.bar === b);

const suspendedIiV = (key: number) => writtenScore(key, false, [
  [4, 'm7b5', 0, toward(2, true, 'prep_ii')], [9, 'dom9sus4', 0, toward(2, true, 'dom_v')], [2, 'm9'],
]);

test('written suspended ii–V publishes the same duty, center and length as the final score in all keys', () => {
  for (let keyRootPc = 0; keyRootPc < 12; keyRootPc++) {
    const [ii, v, dest] = suspendedIiV(keyRootPc);
    assert.equal(dest.rootPc, (keyRootPc + 2) % 12);
    assert.equal(v.qualityId, 'dom9sus4');
    assert.deepEqual([ii, v].map(ch => [ch.tsdFunction, ch.mustResolve, ch.localTonalCenterPc,
      ch.appliedTargetMinor, ch.appliedLength, ch.borrowedSource]), [
      ['S', true, dest.rootPc, true, 0, 'secondary_ii_v'],
      ['D', true, dest.rootPc, true, 3, 'secondary_dominant'],
    ]);
    assert.equal(dest.tonalContext!.arrival?.fromChainLen, 3);
  }
});

test('only a looping score publishes a final ii preparing the first V', () => {
  const [ii, v, dest] = suspendedIiV(4);
  const op = { kind:'tonicization', source:'connector', relTarget:dest.rootPc, targetMinor:true, chainLen:3 } as const;
  const written = [{ tonalOp: { ...op, phase:'dom_v', targetOffset:1 } }, {},
    { tonalOp: { ...op, phase:'prep_ii', targetOffset:2 } }] as const;
  for (const assembled of [false, true]) {
    stampHarmonyContractStickers([v, dest, ii], 0, false, assembled, written);
    assert.equal(v.appliedLength, assembled ? 2 : 3);
    assert.equal(ii.localTonalCenterPc, assembled ? undefined : dest.rootPc);
    assert.equal(ii.borrowedSource === 'secondary_ii_v', !assembled);
    assert.equal(dest.tonalContext!.arrival?.fromChainLen, v.appliedLength);
  }
  const stale = { ...v, qualityId: 'min' as const, intervals: [0, 3, 7] };
  stampHarmonyContractStickers([stale, dest, ii], 0, false, false, written);
  assert.equal(stale.tonalContext!.departure, undefined);
  assert.equal(dest.tonalContext!.arrival, undefined);
  assert.equal(ii.tonalContext!.departure, undefined);
});

test('#2749 backdoor connector stays local and #7 suspended destination does not imply major', () => {
  const [iv, backdoor] = bar(2749, 20);
  assert.deepEqual([iv.rootPc, backdoor.rootPc, bar(2749, 21)[0].rootPc], [2, 7, 9]);
  for (const c of [iv, backdoor]) {
    assert.equal(c.harmonyStep, 3);
    assert.equal(c.tonalContext!.localColor, 'backdoor_cadence');
    assert.equal(c.tonalContext!.tempDepth, 0);
  }
  assert.deepEqual([backdoor.tsdFunction, backdoor.mustResolve, backdoor.borrowedSource,
    backdoor.appliedLength, backdoor.tonalContext!.departure], ['D', true, 'backdoor_dominant', 0, undefined]);
  const text = formatContractSticker(bar(7, 19)[0]);
  assert.match(text, /局部调 → F \(无三度，调式待定 · 链长 2\)/);
});

test('contract length follows protected ii, sustained V, pivots and cross-domain preparations', () => {
  assert.equal(bar(4, 26)[0].appliedLength, 3);
  assert.deepEqual([bar(28, 25)[0], bar(28, 26)[0]].map(c => [c.mustResolve, c.appliedLength]), [[true, 0], [true, 2]]);
  for (const seed of [8, 36, 41, 99, 290, 1060, 1091, 1740]) {
    const { slots } = plan(seed);
    for (const [i, { harmony: c }] of slots.entries()) {
      const t = activeTonicization(c.tonalContext!);
      if (t?.phase !== 'dom_v' || t.endSlot !== i + 1) continue;
      assert.equal(c.appliedLength, t.chainLen);
      assert.equal(c.localTonalCenterPc, t.tonicPc);
      assert.equal(c.appliedTargetMinor, t.targetQuality === 'minor');
    }
  }
});

test('Blues I13 and Dorian IV13 keep their written functions across fifth motion', () => {
  for (const [seed, b, fn] of [[28, 13, 'T'], [50, 8, 'S']] as const) {
    const ch = bar(seed, b)[0];
    assert.deepEqual([ch.tsdFunction, ch.mustResolve, ch.appliedLength, ch.localTonalCenterPc],
      [fn, false, 0, undefined]);
    assert.equal(ch.tonalContext!.departure, undefined);
  }
});

test('hand-written lessons and clipped scores publish immutable local bounds', () => {
  const lesson = (id: string, keyRootPc = 0) => buildHarmonyLabProgression({
    example: HARMONY_LAB_EXAMPLES.find(e => e.id === id)!, variant: 'colored',
    keyRootPc, tempoBpm: 90, timbre: 'grand_piano', bassEnabled: true,
  }).chords;
  const e = lesson('rule-m1-clean-fullbar-v').find(c => c.symbol === 'E7')!;
  assert.equal(e.tonalContext!.departure?.nextTargetPc, 9);
  assert.equal(activeTonicization(e.tonalContext!)?.chainLen, 2);
  const ii = lesson('rule-m1-stepwise-iiv').find(c => c.roman === 'ii/vi')!;
  assert.equal(ii.tonalContext!.departure?.role, 'prep_ii');
  assert.equal(activeTonicization(ii.tonalContext!)?.chainLen, 3);
  const f = lesson('overlay-96', 9)[1].tonalContext!;
  assert.deepEqual(f.tempLayers.map(l => [l.startSlot, l.endSlot]), [[1, 4], [1, 2]]);
  for (const ex of HARMONY_LAB_EXAMPLES.filter(e => e.excerpt)) {
    const chords = lesson(ex.id, ex.defaultKeyPc);
    for (const [i, c] of chords.entries()) {
      const ctx = c.tonalContext!;
      assert.ok(Object.isFrozen(ctx) && Object.isFrozen(ctx.tempLayers));
      for (const layer of ctx.tempLayers) {
        assert.ok(Object.isFrozen(layer));
        assert.ok(layer.startSlot >= 0 && layer.startSlot <= i && layer.endSlot >= i && layer.endSlot < chords.length);
        if (layer.kind === 'tonicization') assert.equal(chords[layer.endSlot].rootPc, layer.tonicPc);
      }
    }
  }
});

test('PAD checks the entire sounding window on local borrowing including holds and passing notes', () => {
  for (const [seed, b] of [[1, 20], [3, 20]]) {
    const p = plan(seed);
    const i = p.slots.findIndex(s => s.harmony.bar === b);
    const ch = p.slots[i].harmony;
    assert.ok(ch.tonalContext!.localBorrow);
    const start = Math.round(p.slots[i].timing.gridStart * p.ppqn);
    const end = Math.round(p.slots[i+1].timing.gridStart * p.ppqn);
    const sounding = generateArrangementScore(p).padScore.notes.filter(n => n.onTick < end && n.offTick > start);
    assert.ok(sounding.length);
    for (const n of sounding) assert.ok(ch.intervals.some(iv => (ch.rootPc + iv) % 12 === n.midi % 12));
  }
});
