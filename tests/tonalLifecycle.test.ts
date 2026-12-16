import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBaseBlueprints, createArrangementPlan } from '../src/engine/harmonyEngine';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { isMinorTemplate } from '../src/engine/songForms';
import {
  activeEnvLayer,
  activeTonicization,
  buildScoreTonalContexts,
  validateAuthoredTemplateTonalTags,
  type AuthoredBlueprintSnapshot,
  type SlotTonalWriteRecord,
} from '../src/engine/tonalContext';
import type { TemplateId } from '../src/engine/types';

function score(seed: number) {
  return createArrangementPlan(resolveSeedToConfig(seed)).slots.map(slot => slot.harmony);
}

test('#18 replacing the authored ii with C9 shortens the surviving F13sus4 cadence', () => {
  const chords = score(18);
  const i = chords.findIndex(ch => ch.bar === 15);
  const [borrow, v, land] = chords.slice(i - 1, i + 2).map(ch => ch.tonalContext!);
  assert.equal(borrow.localBorrow, true);
  assert.equal(borrow.departure, undefined);
  const layer = activeTonicization(v)!;
  assert.equal(layer.phase, 'dom_v');
  assert.equal(layer.startSlot, i);
  assert.equal(layer.endSlot, i + 1);
  assert.equal(layer.chainLen, 2);
  assert.equal(land.arrival?.fromChainLen, 2);
});

test('#41 Cm7 before F9sus4–F7alt does not create a nonadjacent ii–V–I', () => {
  const chords = score(41);
  const i = chords.findIndex(ch => ch.bar === 10);
  assert.equal(chords[i - 1].tonalContext!.departure, undefined);
  for (const ch of chords.slice(i, i + 2)) {
    const layer = activeTonicization(ch.tonalContext!)!;
    assert.equal(layer.phase, 'dom_v');
    assert.equal(layer.startSlot, i);
    assert.equal(layer.endSlot, i + 2);
    assert.equal(layer.chainLen, 2);
  }
  assert.equal(chords[i + 2].tonalContext!.arrival?.fromChainLen, 2);
});

test('a repeated dominant requires both slots, and only single-template playback wraps', () => {
  const [sus, alt, target] = score(41).filter(ch => ch.bar === 10 || ch.bar === 11);
  const repeated = (targetOffset: number): SlotTonalWriteRecord => ({
    opTag: { kind: 'tonicization', source: 'connector', phase: 'dom_v',
      relTarget: target.rootPc, targetMinor: true, chainLen: 2, targetOffset },
  });
  const loop = [alt, target, sus];
  const tags = [repeated(1), {}, repeated(2)];
  const wrapped = buildScoreTonalContexts(loop, 0, false, false, tags);
  assert.equal(activeTonicization(wrapped[0])?.startSlot, 2);
  assert.equal(activeTonicization(wrapped[2])?.endSlot, 1);
  assert.equal(wrapped[1].arrival?.fromChainLen, 2);
  const cut = buildScoreTonalContexts(loop, 0, false, true, tags);
  assert.equal(activeTonicization(cut[0])?.startSlot, 0);
  assert.equal(cut[2].departure, undefined);
  const orphan = buildScoreTonalContexts(loop, 0, false, false, [{}, {}, repeated(2)]);
  assert.equal(orphan[2].departure, undefined);
  assert.equal(orphan[1].arrival, undefined);
});

test('#51 a semitone connector into Bbm7(b5) retains its target without establishing a key', () => {
  const chords = score(51);
  const i = chords.findIndex(ch => ch.bar === 21);
  const [sub, target] = chords.slice(i - 1, i + 1);
  assert.equal(target.qualityId, 'm7b5');
  assert.equal(sub.localTonalCenterPc, target.rootPc);
  assert.equal(sub.appliedLength, 0);
  assert.equal(sub.tonalContext!.departure, undefined);
  assert.equal(activeTonicization(sub.tonalContext!), undefined);
  assert.equal(target.tonalContext!.arrival, undefined);
});

test('#1740 an external ii–V can straddle two domains while #1091 returns to the home tonic', () => {
  const [fm, bb, eb] = score(1740).filter(ch => ch.bar === 17 || ch.bar === 18).map(ch => ch.tonalContext!);
  assert.equal(activeEnvLayer(fm).tonicPc, 5);
  assert.equal(activeEnvLayer(bb).tonicPc, 7);
  assert.equal(fm.departure?.role, 'prep_ii');
  assert.equal(bb.departure?.role, 'dom_v');
  for (const ctx of [fm, bb]) {
    assert.equal(activeTonicization(ctx)?.tonicPc, 3);
    assert.equal(activeTonicization(ctx)?.chainLen, 3);
  }
  assert.equal(eb.arrival?.fromChainLen, 3);
  const [csm, fs] = score(1091).filter(ch => ch.bar === 28).map(ch => ch.tonalContext!);
  assert.equal(activeEnvLayer(csm).tonicPc, 1);
  assert.equal(activeEnvLayer(fs).tonicPc, 11);
  assert.equal(csm.departure, undefined);
  assert.equal(fs.departure, undefined);
});

test('#1060 frozen shared contexts protect the pivot, its environment and both directions', () => {
  const chords = score(1060);
  const pivot = chords.find(ch => ch.bar === 22)!.tonalContext!;
  const v = chords.find(ch => ch.bar === 23)!.tonalContext!;
  assert.equal(pivot.tempDepth, 2);
  assert.ok(pivot.arrival && pivot.departure);
  assert.equal(activeEnvLayer(pivot), activeEnvLayer(v));
  for (const value of [pivot, pivot.home, pivot.arrival, pivot.departure, pivot.tempLayers, ...pivot.tempLayers]) {
    assert.ok(Object.isFrozen(value));
  }
  assert.equal(Reflect.set(activeEnvLayer(pivot), 'tonicPc', 10), false);
  assert.equal(activeEnvLayer(v).tonicPc, 2);
  assert.ok(Object.isFrozen(buildScoreTonalContexts(chords, 0, false, true)));
});

test('the authored gate rejects stale source, landing and mode tags even if the slot count is unchanged', () => {
  const check = (id: TemplateId, index: number, patch: Partial<AuthoredBlueprintSnapshot>) => {
    const rows = buildBaseBlueprints(id).map((row, i) => i === index ? { ...row, ...patch } : row);
    return validateAuthoredTemplateTonalTags([id], () => rows, isMinorTemplate).join('\n');
  };
  assert.match(check('jazz_autumn_leaves_8', 0, { intervals: [0, 4, 7, 10] }), /invalid prep_ii source/);
  assert.match(check('jazz_autumn_leaves_8', 1, { relRoot: 0, relBass: 0 }), /invalid dom_v source/);
  assert.match(check('jazz_autumn_leaves_8', 1, { intervals: [0, 3, 7, 10] }), /invalid dom_v source/);
  assert.match(check('take_a_train', 6, { intervals: [0, 3, 6, 10] }), /half-diminished target/);
  assert.match(check('bossa_girl_ipanema', 5, { intervals: [0, 4, 7, 11] }), /tritone_sub_home/);
  assert.match(check('jazz_8_modal_so_what', 5, { relRoot: 2, relBass: 2 }), /dorian mode_shift/);
});
