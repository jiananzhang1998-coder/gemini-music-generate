import test from 'node:test';
import assert from 'node:assert/strict';
import { midiTracks } from '../../tests/readMidi';
import { generateProgression } from './harmonyEngine';
import { exportProgressionToMidiBytes } from './midiExport';
import { closeNoteGates, MIDI_PPQN } from './midiNotes';
import { resolveSeedToConfig } from './seedFunnel';

const tick = (beat: number) => Math.round(beat * MIDI_PPQN);

test('performed gates keep the six-tick release or a full 5 ms at faster tempos', () => {
  const pair = (delta: number) => [0, delta].map((on, i) => ({
    startBeat: on / MIDI_PPQN, durationBeats: 1, velocity: 80 + i,
  }));
  const source = pair(240);
  for (const [bpm, gap] of [[84, 6], [150, 6], [151, 7], [160, 7], [180, 8], [200, 8]]) {
    const [first, second] = closeNoteGates(source, () => 0, 2, 1, bpm);
    assert.equal(tick(first.durationBeats), 240 - gap);
    assert.equal(tick(second.startBeat), 240);
  }
  // Straight-grid planning stays tempo-independent and the input remains untouched.
  assert.equal(tick(closeNoteGates(source, () => 0, 2)[0].durationBeats), 234);
  assert.equal(source[0].durationBeats, 1);
  // At 180 BPM, two full transport steps take 16 ticks. Closer hits are one stroke.
  const merged = closeNoteGates(pair(15), () => 0, 2, 1, 180);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].velocity, 81);
  assert.equal(tick(merged[0].durationBeats), MIDI_PPQN + 15);
  const split = closeNoteGates(pair(16), () => 0, 2, 1, 180);
  assert.equal(split.length, 2);
  assert.equal(tick(split[0].durationBeats), 8);
  assert.equal(closeNoteGates(pair(12), () => 0, 2, 12, 84).length, 1);
});

test('fast SMF playback gives both the stroke and the release one transport step', () => {
  for (const tempoBpm of [160, 180, 200]) {
    const song = generateProgression({ ...resolveSeedToConfig(15), tempoBpm, padEnabled: true });
    const [track] = midiTracks(exportProgressionToMidiBytes(song));
    const last = new Map<number, number>();
    const channels = new Set<number>();
    for (const { tick, status, key } of track.messages) {
      if (status >> 4 !== 9 && status >> 4 !== 8) continue;
      const channel = status & 15;
      const id = channel * 128 + key;
      const before = last.get(id);
      if (before !== undefined) {
        const elapsedMs = (tick - before) * 60000 / (tempoBpm * MIDI_PPQN);
        assert.ok(elapsedMs >= 5, JSON.stringify({ tempoBpm, channel, key, before, tick }));
        if (status >> 4 === 9) channels.add(channel);
      }
      last.set(id, tick);
    }
    assert.deepEqual(channels, new Set([2, 3, 4, 9]));
  }
});
