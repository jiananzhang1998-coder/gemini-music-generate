import type { performanceTimeline } from '../src/engine/performanceTimeline';
import type { BarDirective } from '../src/engine/types';

type Timeline = Pick<ReturnType<typeof performanceTimeline>, 'messages' | 'beats' | 'secondsAtBeat'>;

// A note retrigger replaces any pedal-held voice on that key. Both pedal depths
// count as sustain. No assumption about decay, effects or sound-bank loudness.
class MidiChannel {
  private notes = new Map<number, { velocity: number; released: boolean }>();
  private volume = 0;
  private expression = 0;
  private sustain = false;

  apply(status: number, key: number, value: number) {
    if (status === 0xb0) {
      if (key === 7) this.volume = value;
      if (key === 11) this.expression = value;
      if (key === 64) {
        this.sustain = value >= 64;
        if (!this.sustain) {
          for (const [pitch, note] of this.notes) if (note.released) this.notes.delete(pitch);
        }
      }
    } else if (status === 0x90 && value > 0) {
      this.notes.set(key, { velocity: value, released: false });
    } else if (status === 0x80 || status === 0x90) {
      const note = this.notes.get(key);
      if (note && this.sustain) note.released = true;
      else this.notes.delete(key);
    }
  }

  power() {
    // Model amplitude as (CC7 * CC11 * velocity / 127³)² and sum voice powers.
    const gain = this.volume * this.expression / 127 ** 3;
    let sum = 0;
    for (const note of this.notes.values()) sum += (gain * note.velocity) ** 4;
    return sum;
  }
}

/** Pair ch4 and ch2 only during their shared, non-silent portions of 4/4 drive bars.
 * Read the complete, ordered MIDI stream so notes and controllers carry across boundaries.
 * Return one time-integrated MIDI power ratio per eligible song, or null for no overlap.
 */
export function pairedPadMidiGain(timeline: Timeline, bars: readonly Pick<BarDirective, 'drum'>[]) {
  const comp = new MidiChannel(), pad = new MidiChannel();
  let cursor = 0, seconds = 0, padEnergy = 0, compEnergy = 0;
  function advance(to: number) {
    while (cursor < to) {
      const bar = Math.floor(cursor / 4);
      const end = Math.min(to, (bar + 1) * 4);
      if (bars[bar]?.drum === 'drive') {
        const p = pad.power(), c = comp.power();
        if (p > 0 && c > 0) {
          const dt = timeline.secondsAtBeat(end) - timeline.secondsAtBeat(cursor);
          seconds += dt;
          padEnergy += p * dt;
          compEnergy += c * dt;
        }
      }
      cursor = end;
    }
  }

  for (const { beat, data } of timeline.messages) {
    if (beat >= timeline.beats) break;
    const [status, key, value] = data;
    const channel = status & 0xf;
    if (channel !== 2 && channel !== 4) continue;
    advance(beat);
    (channel === 2 ? comp : pad).apply(status & 0xf0, key, value);
  }
  advance(timeline.beats);
  return seconds > 0 ? { seconds, db: 10 * Math.log10(padEnergy / compEnergy) } : null;
}
