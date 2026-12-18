import assert from 'node:assert/strict';
import type { ProgressionResult } from '../src/engine/types';

export function assertBassRegister(song: ProgressionResult) {
  const { groove, seed } = song.config;
  for (const [i, n] of song.bassNotes.entries()) {
    const label = `#${seed} ${groove} ${n.role} MIDI ${n.midi} at ${n.startBeat}`;
    const ceiling = groove === 'jazz' ? 55 : n.role === 'octave' ? 52 : 47;
    assert.ok(n.midi >= 33 && n.midi <= ceiling, label);
    if (n.role !== 'octave' || n.midi <= 47) continue;
    const ch = song.chords.find(c => c.id === n.chordId)!;
    const anchor = song.bassNotes.find(a => a.chordId === n.chordId && a.intent === 'anchor');
    assert.ok(anchor && anchor.midi + 12 === n.midi, label);
    assert.equal(ch.bassPc, ch.rootPc, label);
    assert.equal(n.midi % 12, ch.bassPc, label);
    assert.ok(!ch.intervals.some(iv => iv % 12 === 1), label);
    assert.ok(n.intent === 'answer' && n.durationBeats <= 0.92, label);
    for (const neighbor of [song.bassNotes[i - 1], song.bassNotes[i + 1]]) {
      if (neighbor?.chordId === n.chordId) assert.ok(Math.abs(n.midi - neighbor.midi) <= 12, label);
    }
  }
}
