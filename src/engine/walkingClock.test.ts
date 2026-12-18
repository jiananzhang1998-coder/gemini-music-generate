import assert from 'node:assert/strict';
import test from 'node:test';
import { createArrangementPlan, generateArrangementScore, performArrangement } from './harmonyEngine';
import { exportProgressionToMidiBytes } from './midiExport';
import { MIDI_PPQN } from './midiNotes';
import { resolveSeedToConfig } from './seedFunnel';
import { midiTracks } from '../../tests/readMidi';

test('walking bass states the new harmony on 3, while Comp answers on the swung 3&', () => {
  for (const seed of [110868, 197979]) {
    for (const drumsEnabled of [true, false]) for (const afeNarrow of [true, false]) {
      for (const bassMode of ['on', 'off'] as const) {
        const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), drumsEnabled, bassMode, afeNarrow });
        const score = generateArrangementScore(plan);
        const song = performArrangement(score);
        const bar = 13 * 4;
        const [first, change] = song.chords.filter(c => c.bar === 14);
        assert.equal(change.symbol, 'D7alt');
        const on = (n: {startBeat: number}) => Math.round((n.startBeat - bar) * MIDI_PPQN);
        const tracks = midiTracks(exportProgressionToMidiBytes(song, 1));
        const events = tracks.flatMap(t => t.messages);
        assert.ok(tracks.some(t => t.meta.some(m => m.type === 6 && m.text === change.symbol &&
          m.tick === Math.round(change.beatStart * MIDI_PPQN))));
        const bass = events.filter(e => e.status === 0x93 && e.value && e.tick >= bar * MIDI_PPQN &&
          e.tick < (bar + 4) * MIDI_PPQN);
        if (bassMode === 'on') {
          const notes = score.bassScore.bassNotes.filter(n => [first.id, change.id].includes(n.chordId));
          assert.deepEqual(notes.map(on), [0, 480, 960, 1440]);
          assert.equal(notes[2].earliest, bar + 2);
          assert.equal(notes[2].midi % 12, change.bassPc);
          assert.equal(Math.round((change.beatStart - bar) * MIDI_PPQN), 960);
          assert.equal(bass.length, 4);
          for (const [i, hit] of bass.entries()) {
            const offset = hit.tick - (bar + i) * MIDI_PPQN;
            assert.ok(Math.abs(offset) <= (notes[i].lockKick ? 0 : 6));
            assert.equal(hit.key, notes[i].midi);
          }
          const previous = song.notes.filter(n => n.chordId === first.id);
          assert.ok(previous.length && previous.every(n => on(n) + Math.round(n.durationBeats * MIDI_PPQN) <= 960));
        } else {
          assert.equal(bass.length, 0);
          assert.ok(Math.abs(Math.round((change.beatStart - bar) * MIDI_PPQN) - 1280) < 24);
        }
        const answer = song.notes.filter(n => n.chordId === change.id);
        assert.ok(answer.length > 0);
        assert.equal(answer[0].gridTick, (bar + 2.5) * MIDI_PPQN);
        assert.ok(on(answer[0]) > 1200 && on(answer[0]) < 1360);
        assert.ok(events.some(e => e.status === 0x92 && e.key === answer[0].midi &&
          e.tick === bar * MIDI_PPQN + on(answer[0])));
      }
    }
  }
});

test('R&B mid-bar displacement keeps the whole ensemble together at 3&', () => {
  for (const [seed, beat] of [[25, 70], [66, 58]]) {
    const plan = createArrangementPlan(resolveSeedToConfig(seed));
    const song = performArrangement(generateArrangementScore(plan));
    const ch = song.chords.find(c => c.timing!.scoreStart === beat)!;
    const { gridStart, compGridStart, bassGridStart } = ch.timing!;
    assert.deepEqual([gridStart, compGridStart, bassGridStart], Array(3).fill(beat + 0.5));
    const root = song.bassNotes.find(n => n.chordId === ch.id)!;
    assert.equal(root.midi % 12, ch.bassPc);
    assert.ok(root.startBeat >= beat + 0.5 && root.startBeat < beat + 0.52);
  }
});
