import assert from 'node:assert/strict';
import { COMP_GRACE, COMP_HEAD, MIDI_PPQN } from '../src/engine/midiNotes';
import type { PianoNoteEvent } from '../src/engine/types';

// Group IDs can be reused outside a window. Never count a rolled finger's
// performed onset as a separate gesture, even when it precedes the head.
export function assertCompGestures(notes: readonly PianoNoteEvent[], label = '') {
  const heads = new Map<string, number>();
  for (const n of notes) {
    if (!n.groupId) continue;
    const tick = n.gridTick ?? Math.round(n.startBeat * MIDI_PPQN);
    const key = n.chordId + '/' + tick + '/' + n.groupId;
    const flags = n.compFlags ?? 0;
    const head = Number(Boolean(flags & COMP_HEAD));
    if (head) assert.ok(!(flags & COMP_GRACE), label + ' grace head ' + key);
    heads.set(key, (heads.get(key) ?? 0) + head);
  }
  for (const [key, count] of heads) assert.equal(count, 1, label + ' head count ' + key);
  return heads.size;
}
