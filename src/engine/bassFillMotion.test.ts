import assert from 'node:assert/strict';
import test from 'node:test';
import { midiTracks } from '../../tests/readMidi';
import { createArrangementPlan, generateArrangementScore, performArrangement } from './harmonyEngine';
import { exportProgressionToMidiBytes } from './midiExport';
import { resolveSeedToConfig } from './seedFunnel';

function render(seed: number, afeNarrow: boolean, drumsEnabled = true, bassMode: 'on' | 'off' = 'on', drumFillEnabled = true, ov: Record<string, unknown> = {}) {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), ...ov, textureComplexity: 'complex',
    afeNarrow, drumsEnabled, bassMode, drumFillEnabled });
  const score = generateArrangementScore(plan);
  const [track] = midiTracks(exportProgressionToMidiBytes(performArrangement(score), 0));
  const onsets = track.messages.filter(m => m.status === 0x93 && (m.value ?? 0) > 0);
  const throughDownbeat = (bar: number) => onsets.filter(m =>
    m.tick >= (bar - 1) * 1920 - 30 && m.tick <= bar * 1920 + 30).map(m => m.key);
  return { written: score.bassScore.bassNotes, throughDownbeat };
}

test('bass fills move through the last pulse and land on the written bass in MIDI', () => {
  // Bbmaj9 avoids A against Bb, so G (the sixth) carries the answer.
  // F#m9 keeps its own E. The three E pulses in Pop precede the fill.
  for (const [seed, bar, fill, keys, ov] of [
    [87115, 20, 'soul_5_b7_1', [34, 41, 38, 43, 38, 39], {}],
    [11, 16, 'soul_5_b7_1', [42, 37, 42, 40, 37, 38], {}],
    [64, 16, 'soul_5_b7_1', [40, 40, 40, 47, 44, 47, 42], {}],
    [2228, 16, 'double_chrom', [35, 38, 42, 35, 38, 33], {}],
    [78, 32, 'ballad_late_pickup', [44, 47, 44, 39, 42, 37], { templateA: 'pop_8_minor_hotel_descent', templateB: 'acg_piano_minor_harmonic_cadence_4', templateC: 'pop_8_minor_prechorus_bridge' }],
  ] as const) for (const narrow of [true, false]) {
    const { written, throughDownbeat } = render(seed, narrow, true, 'on', true, ov);
    const notes = written.filter(n => n.fillId === fill && Math.floor(n.startBeat / 4) === bar - 1);
    const label = '#' + seed + ' bar ' + bar;
    assert.deepEqual(notes.map(n => n.startBeat % 4), fill === 'soul_5_b7_1' ? [2.5, 3, 3.5] : [3, 3.5], label);
    assert.equal(notes.at(-1)!.targetMidi, keys.at(-1), label);
    assert.deepEqual(throughDownbeat(bar), [...keys], label);
  }
});

test('an independent bass pickup leaves the previous colour and lands on the next fifth', () => {
  const { throughDownbeat } = render(350, false, true, 'on', false);
  // F13 already used Eb. Repeating it as the pickup would stall before C.
  assert.deepEqual(throughDownbeat(8), [41, 45, 36, 39, 41, 36]);
});

test('split slots keep their own pulses and unavailable players do not admit a bass fill', () => {
  for (const drums of [true, false]) for (const bass of ['on', 'off'] as const) {
    const { written, throughDownbeat } = render(87115, false, drums, bass);
    // Dm7(b5) → G7(#9,b13). Keep the ordinary G restrike when drums are present.
    assert.deepEqual(throughDownbeat(6), bass === 'off' ? [] : drums ? [38, 36, 43, 43, 36] : [38, 43, 36]);
    if (!drums || bass === 'off') {
      assert.ok(written.every(n => !n.fillId));
      assert.deepEqual(throughDownbeat(20), bass === 'off' ? [] : [34, 41, 39]);
    }
  }
});
