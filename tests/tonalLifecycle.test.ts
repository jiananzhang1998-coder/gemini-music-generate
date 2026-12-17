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
import type { GeneratorConfig, TemplateId } from '../src/engine/types';
import { acrossDomains, toward, writtenScore } from './tonalFixtures';

function score(seed: number, overrides: Partial<GeneratorConfig> = {}) {
  return createArrangementPlan({ ...resolveSeedToConfig(seed), ...overrides }).slots.map(slot => slot.harmony);
}

test('#4 Em9 receives the M1 approach and keeps its authored ii–V to Dmaj9', () => {
  const [ii, v, land] = score(4).filter(ch => ch.bar >= 25 && ch.bar <= 27);
  assert.deepEqual([ii.symbol, v.symbol, land.symbol], ['Em9', 'A7sus4', 'Dmaj9']);
  assert.equal(ii.tonalContext!.arrival?.fromSource, 'M1_tonicize');
  assert.equal(ii.tonalContext!.departure?.source, 'authored');
  assert.equal(ii.tonalContext!.departure?.role, 'prep_ii');
  assert.equal(land.tonalContext!.arrival?.fromChainLen, 3);
});

test('a supplied score with Emaj9 in place of ii still shortens the surviving A7sus4 cadence', () => {
  const chords = writtenScore(11, true, [
    [5, 'maj9', 0, { kind: 'local_color', color: 'borrowed_chord', source: 'M2_borrow' }],
    [10, 'dom7sus4', 0, toward(3, false, 'dom_v')], [3, 'maj9'],
  ]);
  const i = 1;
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

const heldDominant = () => writtenScore(8, false, [
  [4, 'm7'], [9, 'dom9sus4', 0, toward(2, true, 'dom_v', 2)],
  [9, 'h44_alt', 0, toward(2, true, 'dom_v')], [2, 'm9'],
]);

test('Cm7 before F9sus4–F7alt does not create a nonadjacent ii–V–I', () => {
  const chords = heldDominant();
  const i = 1;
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
  const [, sus, alt, target] = heldDominant();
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

test('a written semitone approach into Bbm7(b5) retains its target without establishing a key', () => {
  const [sub, target] = writtenScore(8, true, [[3, 'full_dom13', 0, toward(2, true, 'sub_v')], [2, 'm7b5']]);
  assert.equal(target.qualityId, 'm7b5');
  assert.equal(sub.localTonalCenterPc, target.rootPc);
  assert.equal(sub.appliedLength, 0);
  assert.equal(sub.tonalContext!.departure, undefined);
  assert.equal(activeTonicization(sub.tonalContext!), undefined);
  assert.equal(target.tonalContext!.arrival, undefined);
});

test('#109 M3 leaves the half-diminished opening and its preceding tonic unaltered', () => {
  const chords = score(109, { templateA: 'jazz_8_minor_diatonic', templateB: 'jazz_autumn_leaves_8', templateC: 'jazz_min_251_8' });
  const i = chords.findIndex(ch => ch.bar === 21);
  const [prev, head] = chords.slice(i - 1, i + 1);
  assert.deepEqual([prev.qualityId, prev.rootPc, prev.durationBeats, head.qualityId], ['m9', 1, 4, 'm7b5']);
  assert.equal(prev.localTonalCenterPc, undefined);
  assert.equal(head.tonalContext!.arrival, undefined);
});

test('a written external ii–V can straddle two domains while a return to the home tonic stays local', () => {
  const [em, a, d] = acrossDomains(4, false).map(ch => ch.tonalContext!);
  assert.equal(activeEnvLayer(em).tonicPc, 4);
  assert.equal(activeEnvLayer(a).tonicPc, 6);
  assert.equal(em.departure?.role, 'prep_ii');
  assert.equal(a.departure?.role, 'dom_v');
  for (const ctx of [em, a]) {
    assert.equal(activeTonicization(ctx)?.tonicPc, 2);
    assert.equal(activeTonicization(ctx)?.chainLen, 3);
  }
  assert.equal(d.arrival?.fromChainLen, 3);
  const [csm, fs] = acrossDomains(11, true).map(ch => ch.tonalContext!);
  assert.equal(activeEnvLayer(csm).tonicPc, 1);
  assert.equal(activeEnvLayer(fs).tonicPc, 11);
  assert.equal(csm.departure, undefined);
  assert.equal(fs.departure, undefined);
});

test('#163 frozen shared contexts protect the pivot, its environment and both directions', () => {
  const chords = score(163, { templateA: 'jazz_8_dorian_vamp_cadence', templateB: 'lofi_minor_aeolian_ebb_8', templateC: 'lofi_8_jazzhop_minor_circle' });
  const pivot = chords.find(ch => ch.bar === 30)!.tonalContext!;
  const v = chords.find(ch => ch.bar === 31)!.tonalContext!;
  assert.equal(pivot.tempDepth, 2);
  assert.ok(pivot.arrival && pivot.departure);
  assert.equal(activeEnvLayer(pivot), activeEnvLayer(v));
  for (const value of [pivot, pivot.home, pivot.arrival, pivot.departure, pivot.tempLayers, ...pivot.tempLayers]) {
    assert.ok(Object.isFrozen(value));
  }
  assert.equal(Reflect.set(activeEnvLayer(pivot), 'tonicPc', 10), false);
  assert.equal(activeEnvLayer(v).tonicPc, 9);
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
