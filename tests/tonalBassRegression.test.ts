import assert from 'node:assert/strict';
import test from 'node:test';
import { bassApproachAvoidMask } from '../src/engine/bassPadEngine';
import { beatBit } from '../src/engine/corpus100';
import { createArrangementPlan, generateArrangementScore, generateProgression, performArrangement } from '../src/engine/harmonyEngine';
import { afeAbsoluteChordScale } from '../src/engine/kb/afeKb';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { activeTonicization } from '../src/engine/tonalContext';
import type { GeneratorConfig } from '../src/engine/types';

// #341 blocks both semitones. #5042 has one safe neighbour that would repeat
// beat three. The other two should keep the safe chromatic approach.
for (const [seed, bar, symbol, expectedIntent, ov] of [
  [226, 19, 'F9(#11)', 'approach', {}],
  [5042, 15, 'Bmaj7(#11)', 'approach', { templateA: 'jazz_8_minor_diatonic', templateB: 'jazz_8_minor_diatonic', templateC: 'jazz_min_251_8' }],
  [355, 27, 'Abmaj7(#11)', 'chromatic', { templateA: 'lofi_8_jazzhop_minor_circle', templateB: 'rnb_8_just_two_of_us', templateC: 'jazz_8_minor_line_cliche' }],
  [208393, 31, 'Gmaj7(#11)', 'chromatic', {}],
] as readonly [number, number, string, 'approach' | 'chromatic', Partial<GeneratorConfig>][]) {
  test(`#${seed} Jazz beat four protects the sounding Comp and keeps the written #11`, () => {
    const song = generateProgression({ ...resolveSeedToConfig(seed), ...ov });
    const index = song.chords.findIndex(c => c.bar === bar && c.symbol === symbol);
    const chord = song.chords[index];
    assert.ok(chord?.tonalContext?.localBorrow);
    const walk = song.bassNotes.filter(b => b.chordId === chord.id);
    assert.equal(walk.length, 4);
    const tail = walk[3];
    const next = song.bassNotes.find(n => n.chordId === song.chords[index + 1].id);
    assert.ok(next);
    assert.deepEqual([tail.intent, tail.targetSlot, tail.targetMidi], [expectedIntent, index + 1, next.midi]);
    assert.equal(Math.abs(tail.midi - next.midi), expectedIntent === 'chromatic' ? 1 : 2);
    assert.notEqual(tail.midi, walk[2].midi);
    const bit = 1 << (tail.midi % 12);
    assert.equal(bassApproachAvoidMask(chord.rootPc, chord.bassPc, chord.intervals) & bit, 0);
    if (expectedIntent === 'approach') assert.ok(afeAbsoluteChordScale(chord) & bit);
    const comp = song.notes.filter(n => n.chordId === chord.id && n.articulation !== 'passing');
    assert.ok(comp.some(n => n.midi % 12 === (chord.rootPc + 6) % 12));
    for (const n of comp) {
      if (n.startBeat >= tail.startBeat + tail.durationBeats || tail.startBeat >= n.startBeat + n.durationBeats) continue;
      assert.ok(![13, 25].includes(n.midi - tail.midi), `Bass ${tail.midi} clashes with Comp ${n.midi}`);
    }
  });
}

test('#4 quiet stripped A7sus4 leads into Dmaj9 in the assembled song only on beat four', () => {
  const plan = createArrangementPlan(resolveSeedToConfig(4));
  const ch = plan.slots[9].harmony;
  assert.deepEqual([ch.bar, ch.symbol, ch.directive?.drum, ch.sectionEnergy], [10, 'A7sus4', 'stripped', 0.60]);
  assert.equal(activeTonicization(ch.tonalContext!)?.endSlot, 10);
  const score = generateArrangementScore(plan);
  const written = score.bassScore.bassNotes.filter(n => n.chordId === ch.id);
  assert.deepEqual(written.map(n => [n.startBeat, n.midi, n.intent]), [[36, 45, 'anchor'], [39, 40, 'approach']]);
  assert.deepEqual([written[1].targetSlot, written[1].targetMidi], [10, 38]);
  for (const i of [8, 10]) {
    const adjacent = score.bassScore.bassNotes.filter(n => n.chordId === plan.slots[i].harmony.id);
    assert.deepEqual(adjacent.map(n => n.intent), ['anchor']);
  }
  const bass = performArrangement(score).bassNotes;
  const pos = bass.findIndex(n => n.id === written[1].id);
  assert.ok(pos > 0);
  assert.equal(bass[pos + 1].midi, written[1].targetMidi);
  for (const i of [pos - 1, pos]) {
    const gap = bass[i + 1].startBeat - bass[i].startBeat - bass[i].durationBeats;
    assert.ok(gap * 60000 / plan.config.tempoBpm >= 5);
  }
});

test('#4 stripped pedal respects the energy window, simple texture, reserved kick and rest', () => {
  const config = resolveSeedToConfig(4);
  const plan = createArrangementPlan(config);
  function render(energy: number, blocked?: 'solo' | 'rest') {
    const slots = plan.slots.map((s, i) => i !== 9 ? s : {
      ...s, harmony: { ...s.harmony, sectionEnergy: energy },
      release: { ...s.release, restBar: blocked === 'rest' ? 10 : s.release.restBar },
    });
    const bars = plan.bars.map(b => b.bar !== 10 || blocked !== 'solo' ? b : {
      ...b, kickGrid: { ...b.kickGrid, solo: b.kickGrid.solo | beatBit(39) },
    });
    return generateArrangementScore({ ...plan, slots, bars }).bassScore.bassNotes.filter(n => n.chordId === 'ch-9');
  }
  assert.equal(render(0.45).length, 2);
  for (const notes of [render(0.44), render(0.62), render(0.6, 'solo')]) {
    assert.equal(notes.length, 1);
    assert.ok(notes[0].durationBeats > 3);
  }
  const rest = render(0.6, 'rest');
  assert.equal(rest.length, 1);
  assert.ok(rest[0].startBeat + rest[0].durationBeats < 39);
  const simple = generateProgression({ ...config, textureComplexity: 'simple' });
  assert.deepEqual(simple.bassNotes.filter(n => n.chordId === 'ch-9').map(n => n.intent), ['anchor']);
});

test('a quiet pedal can approach from above when the lower neighbours are blocked', () => {
  for (const [seed, pitch, target, ov] of [
    [2277, 47, 45, {}],
    [17200, 43, 46, { templateA: 'pop_min_aeolian_8', templateB: 'acg_piano_minor_harmonic_cadence_4', templateC: 'pop_8_minor_prechorus_bridge' }],
  ] as readonly [number, number, number, Partial<GeneratorConfig>][]) {
    const song = generateProgression({ ...resolveSeedToConfig(seed), ...ov });
    const chord = song.chords.find(c => c.bar === 10)!;
    assert.equal(chord.qualityId, 'dom7sus4');
    const n = song.bassNotes.find(b => b.chordId === chord.id && b.intent === 'approach')!;
    // #17200 would need MIDI 48 for the same figure, outside the piano bass register.
    assert.deepEqual([n.midi, n.targetMidi], [pitch, target]);
    const safe = afeAbsoluteChordScale(chord) & ~bassApproachAvoidMask(chord.rootPc, chord.bassPc, chord.intervals);
    assert.ok(safe & (1 << (n.midi % 12)));
  }
});
