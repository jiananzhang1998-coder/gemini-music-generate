import { DRUM_GM_NOTE, MIDI_PPQN } from './midiNotes';
import type { ProgressionResult } from './types';

const OFFSET = 0x811c9dc5;
function word(hash: number, value: number) {
  for (let i = 0; i < 4; i++, value >>>= 8) hash = Math.imul(hash ^ (value & 255), 0x01000193);
  return hash >>> 0;
}

// Fingerprint performed harmony and each MIDI key's chronological notes, including gates.
// Independent key lanes keep simultaneous chords independent of the host's sort order.
export function arrangementChecksum(song: ProgressionResult): number {
  let hash = word(OFFSET, song.config.tempoBpm * 1000);
  for (const ch of song.chords) {
    hash = word(hash, ch.rootPc | (ch.bassPc << 8));
    hash = word(hash, Math.round(ch.beatStart * 480));
    hash = word(hash, Math.round((ch.beatStart + ch.durationBeats) * 480));
  }
  function track<T extends {velocity: number; startBeat: number; durationBeats: number}>(
    notes: T[], pitchOf: (n: T) => number) {
    const lanes = new Uint32Array(128).fill(OFFSET);
    for (const n of notes) {
      const key = pitchOf(n);
      lanes[key] = word(word(word(lanes[key], n.velocity), Math.round(n.startBeat * 480)),
        Math.round((n.startBeat + n.durationBeats) * 480));
    }
    for (const lane of lanes) hash = word(hash, lane);
  }
  track(song.notes, n => n.midi);
  track(song.bassNotes, n => n.midi);
  track(song.padNotes ?? [], n => n.midi);
  track(song.drums, n => DRUM_GM_NOTE[n.piece]);
  let expression = OFFSET;
  let count = 0;
  for (const e of song.padCcEvents ?? []) {
    if (e.cc !== 11) continue;
    expression = word(word(expression, Math.round(e.beat * MIDI_PPQN)), e.value);
    count++;
  }
  if (count) hash = word(word(hash, count), expression);
  return hash;
}
