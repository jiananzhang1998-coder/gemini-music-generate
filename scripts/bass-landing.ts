import { MIDI_PPQN } from '../src/engine/midiNotes';
import type { BassNoteEvent, PianoNoteEvent, ProgressionResult } from '../src/engine/types';

type Landing =
  | { state: 'landed' | 'changed'; actual: BassNoteEvent }
  | { state: 'interrupted'; actual?: never }
  | { state: 'rest'; actual?: never; handoff?: PianoNoteEvent };

/** Audit the final monophonic line in playback order. A target names both a
 * score slot and a sounding MIDI pitch. Never skip a silent slot to find it. */
export function bassLandings({ chords, bassNotes, notes, arrangementPlan }: ProgressionResult) {
  const slots = new Map(chords.map((ch, i) => [ch.id, i]));
  const result = new Map<string, Landing>();
  for (const [i, note] of bassNotes.entries()) {
    if (note.intent !== 'approach' && note.intent !== 'chromatic') {
      if (note.targetSlot !== undefined || note.targetMidi !== undefined)
        throw new Error(note.id + ' declares an unexpected bass target');
      continue;
    }
    const slot = slots.get(note.chordId);
    const target = chords[note.targetSlot];
    if (slot === undefined || !target || (note.targetSlot !== slot && note.targetSlot !== (slot + 1) % chords.length) ||
        note.targetMidi % 12 !== target.bassPc) throw new Error(note.id + ' has an invalid bass target');

    const loop = slot === chords.length - 1 && note.targetSlot === 0;
    const actual = bassNotes[i + 1] ?? (loop ? bassNotes[0] : undefined);
    if (actual && actual.chordId === target.id) {
      result.set(note.id, { state: actual.midi === note.targetMidi ? 'landed' : 'changed', actual });
    } else if (actual?.chordId === note.chordId) {
      result.set(note.id, { state: 'interrupted' });
    } else {
      // A silent Bass slot may hand its written bass to Comp. Keep this
      // separate from a same-track landing. Never use an arbitrary later LH.
      const entry = (arrangementPlan?.slots[note.targetSlot].timing ?? target.timing)?.compGridStart;
      const handoff = entry === undefined ? undefined : notes.find(n => n.chordId === target.id &&
        n.hand === 'LH' && n.gridTick === Math.round(entry * MIDI_PPQN) && n.midi % 12 === target.bassPc);
      result.set(note.id, { state: 'rest', handoff });
    }
  }
  return result;
}
