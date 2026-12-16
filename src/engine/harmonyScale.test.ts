import test from 'node:test';
import assert from 'node:assert/strict';
import { createArrangementPlan, generateProgression, resolveChordKbContract } from './harmonyEngine';
import { h44Score } from './h44Catalog';
import { afeRotateMask12, afeScaleMaskByName } from './kb/afeKb';
import { resolveSeedToConfig } from './seedFunnel';
import { BorrowScope } from './types';

for (const [seed, bar, quality, scale] of [
  [102, 26, 'h44_alt', 'Altered'],
  [130, 26, 'dom7_sh5_sh9', 'Altered'],
  [333, 24, 'dom7', 'Phrygian Dominant'],
  [17, 28, 'dom7', 'Phrygian Dominant'],
  [215, 24, 'dom7sus4', 'Phrygian Dominant'],
  [213, 22, 'dom7sus4', 'Mixolydian'],
  [1, 22, 'm7', 'Phrygian'],
  [505, 19, 'min', 'Aeolian'],
  [37, 33, 'm9', 'Dorian'], // M2 phrase
  [2, 33, 'add9', 'Mixolydian'],
] as const) {
  test('M2 transposes the frozen ' + quality + ' contract at #' + seed + ' bar ' + bar, () => {
    const config = resolveSeedToConfig(seed);
    const plan = createArrangementPlan(config);
    const reference = createArrangementPlan({ ...config, harmonyL2Mask: 0 });
    const index = plan.slots.findIndex(s => s.harmony.bar === bar && s.harmony.qualityId === quality);
    assert.ok(index >= 0);
    const slot = plan.slots[index], next = plan.slots[index + 1];
    const ch = slot.harmony, shift = ch.modalShiftSemitones;
    assert.ok(shift);
    // Earlier insertions change slot indices. Match the written beat and verify
    // the same landing, even when a later passing chord shortens that landing.
    const [original] = [slot, next].map(s => {
      const source = reference.slots.find(t => t.timing.scoreStart === s.timing.scoreStart);
      assert.ok(source);
      assert.equal(source.harmony.harmonyStep, 1);
      assert.equal(s.harmony.step2Module, 'M2_borrow');
      assert.equal(s.harmony.modalShiftSemitones, shift);
      assert.equal(s.harmony.qualityId, source.harmony.qualityId);
      assert.equal(s.harmony.rootPc, (source.harmony.rootPc + shift) % 12);
      return source;
    });
    assert.equal(slot.timing.scoreDuration, original.timing.scoreDuration);
    assert.ok(Object.isFrozen(ch));
    assert.equal(original.harmony.chordScaleIntervals, afeScaleMaskByName(scale));
    assert.equal(ch.chordScaleIntervals, original.harmony.chordScaleIntervals);
    assert.equal(ch.category, original.harmony.category);
    assert.equal(ch.mustResolve, original.harmony.mustResolve);
    assert.equal(ch.localTonalCenterPc, original.harmony.localTonalCenterPc === undefined
      ? undefined : (original.harmony.localTonalCenterPc + shift) % 12);
    const before = resolveChordKbContract(original.harmony, config.keyRootPc, reference.minor);
    const after = resolveChordKbContract(ch, config.keyRootPc, plan.minor);
    assert.equal(slot.avoidMask, after.avoid);
    for (const field of ['declared', 'color', 'passing', 'avoid', 'chordScaleMask'] as const) {
      assert.equal(after[field], afeRotateMask12(before[field], shift), field);
    }
  });
}

test('M2 retains written H44 forced scales across successive changes of mode', () => {
  const plan = createArrangementPlan(resolveSeedToConfig(419));
  const template = 'acg_suspended_arrival_8';
  const source = h44Score(template).slots;
  for (const bar of [22, 23, 24, 25]) {
    const ch = plan.slots.find(s => s.harmony.bar === bar)!.harmony;
    assert.equal(plan.songPalette!.sections[ch.cycleIndex].template, template);
    assert.ok(ch.modalShiftSemitones);
    const written = source[bar - plan.structure!.sections[ch.cycleIndex].firstBar];
    assert.ok(written.forcedScale);
    assert.equal(ch.chordScaleIntervals, afeScaleMaskByName(written.forcedScale));
  }
});

test('the original Aeolian bVII survives transposition and PAD uses the written mode', () => {
  for (const [seed, bar] of [[2, 33], [19, 13], [737, 33], [3048, 25]]) {
    const song = generateProgression(resolveSeedToConfig(seed));
    const ch = song.chords.find(c => c.bar === bar && c.qualityId === 'add9')!;
    assert.equal(ch.borrowedFrom, 'Aeolian modal cadence');
    const pool = afeRotateMask12(afeScaleMaskByName('Aeolian'), ch.tonalDomainPc!);
    assert.equal(afeRotateMask12(ch.chordScaleIntervals!, ch.rootPc), pool);
    const pitches = song.padNotes.filter(n => n.chordId === ch.id).map(n => n.midi);
    if (seed === 737 || seed === 3048) {
      assert.ok(pitches.includes(53), 'F natural resolves the written Aeolian color');
      assert.ok(!pitches.includes(54));
    }
    for (const midi of pitches) assert.ok(pool & (1 << (midi % 12)));
  }
});

test('local M2 color uses its Lydian Dominant recipe over the home key', () => {
  const plan = createArrangementPlan(resolveSeedToConfig(130));
  const ch = plan.slots.find(s => s.harmony.bar === 22)!.harmony;
  assert.equal(ch.borrowScope, BorrowScope.Local);
  assert.equal(ch.tonalDomainPc, plan.config.keyRootPc);
  assert.equal(ch.chordScaleIntervals, afeScaleMaskByName('Lydian Dominant'));
});

for (const [seed, bar, scope] of [[8, 27, BorrowScope.Section], [100, 24, BorrowScope.Phrase]] as const) {
  test('M1 retains its minor-target scale inside M2 and releases each tonal center in order at #' + seed, () => {
    const config = resolveSeedToConfig(seed);
    // Pitch class zero is a valid tonic in any of the three layers.
    for (let home = 0; home < 12; ++home) {
      const plan = createArrangementPlan({ ...config, keyRootPc: home });
      const index = plan.slots.findIndex(s => s.harmony.bar === bar && s.harmony.step2Module === 'M1_tonicize');
      assert.ok(index >= 0);
      const approach = plan.slots[index].harmony, landing = plan.slots[index + 1].harmony;
      assert.equal(approach.borrowScope, scope);
      assert.ok(approach.modalShiftSemitones);
      const domain = (home + approach.modalShiftSemitones) % 12;
      assert.equal(new Set([home, domain, landing.rootPc]).size, 3);
      assert.equal(plan.config.keyRootPc, home);
      assert.equal(approach.tonalDomainPc, domain);
      assert.equal(approach.localTonalCenterPc, landing.rootPc);
      assert.equal(approach.appliedTargetMinor, true);
      assert.equal(approach.chordScaleIntervals, afeScaleMaskByName('Mixolydian b6'));
      assert.equal(landing.step2Module, 'M2_borrow');
      assert.equal(landing.localTonalCenterPc, undefined);
      assert.equal(landing.tonalDomainPc, domain);
      const returned = plan.slots.slice(index + 2).find(s => !s.harmony.modalShiftSemitones);
      assert.equal(returned?.harmony.tonalDomainPc, home);
    }
  });
}
