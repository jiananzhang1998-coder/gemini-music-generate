import assert from 'node:assert/strict';
import test from 'node:test';
import { midiTracks } from '../../tests/readMidi';
import { generateProgression } from './harmonyEngine';
import { exportProgressionToMidiBytes } from './midiExport';
import { MIDI_PPQN } from './midiNotes';
import { resolveSeedToConfig } from './seedFunnel';
import type { GeneratorConfig } from './types';

// Match the straight gesture to the actual rolled Note Ons, including velocity.
function take(seed: number, settings: Partial<GeneratorConfig> = {}) {
  const song = generateProgression({ ...resolveSeedToConfig(seed), ...settings });
  const piano = midiTracks(exportProgressionToMidiBytes(song, 1)).flatMap(t => t.messages)
    .filter(m => m.status === 0x92 && m.value);
  return (bar: number, beat: number) => {
    const grid = ((bar - 1) * 4 + beat) * MIDI_PPQN;
    return song.notes.filter(n => n.gridTick === grid && n.hand === 'RH').map(n => {
      const tick = Math.round(n.startBeat * MIDI_PPQN);
      const hit = piano.find(m => m.tick === tick && m.key === n.midi);
      assert.equal(hit?.value, n.velocity);
      return [n.midi, n.velocity];
    });
  };
}

test('Pop pushes retain their three fingers beside light replies at the same metrical position', () => {
  const push = take(2), eighths = take(8), ballad = take(48);
  assert.deepEqual(push(1, 1.5), [[54, 66], [59, 66], [62, 68]]); // sparse opening
  assert.deepEqual(push(25, 1), [[57, 41], [63, 41]]);
  assert.deepEqual(push(25, 1.5), [[57, 72], [63, 72], [68, 74]]);
  assert.deepEqual(push(25, 3), [[57, 44], [63, 44]]);
  assert.deepEqual(eighths(13, 1.5), [[65, 49], [70, 51]]);
  assert.deepEqual(ballad(13, 1.5), [[49, 75], [56, 75], [59, 77]]);
  assert.deepEqual(ballad(13, 2.75), [[49, 64], [56, 64]]);
});

test('a written push respects the available chord tones in the narrow register', () => {
  for (const drumsEnabled of [false, true]) for (const bassMode of ['on', 'off'] as const) {
    const locked = { drumsEnabled, bassMode, afePattern: 1060, autoSectionArrangement: false };
    assert.deepEqual(take(2, locked)(25, 1.5), [[57, 71], [63, 68], [68, 77]]);
    assert.deepEqual(take(2, { ...locked, afeNarrow: true })(25, 1.5), [[51, 68], [57, 74]]);
  }
});

test('G13 keeps E and dyad answers state a fresh colour without thickening the attack', () => {
  const jazz = take(28), pop = take(64);
  const pitches = (grip: number[][]) => grip.map(([key]) => key);
  assert.deepEqual(pitches(jazz(19, 1.5)), [53, 59, 64]); // G13, F-B-E
  assert.deepEqual(pitches(jazz(8, 0.5)), [55, 61]); // A9(#11), G-C#
  assert.deepEqual(pitches(jazz(8, 1.5)), [55, 63]); // G-D#
  assert.deepEqual(pitches(jazz(8, 2.5)), [55, 61]);
  assert.deepEqual(pitches(pop(30, 0)), [55, 59, 61]); // Eb7(#9,b13), G-B-Db
  assert.deepEqual(pitches(pop(30, 1)), [55, 66]); // G-F#
});
