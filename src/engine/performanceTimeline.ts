import { compileMidiScore } from './midiExport';
import type { ProgressionResult } from './types';

export interface PlaybackEvent {
  beat: number;
  seconds: number;
  data: number[];
}

/** Integrate the exact integer FF 51 tempi, including rounding at the SMF tick boundary. */
export function performanceTimeline(song: ProgressionResult) {
  const { events, ticksPerQuarter, endTick } = compileMidiScore(song, 0, { loop: true });
  const beats = endTick / ticksPerQuarter;
  const messages: PlaybackEvent[] = [];
  const segments: { beat: number; seconds: number; spb: number }[] = [];
  let segment = { beat: 0, seconds: 0, spb: 60 / song.config.tempoBpm };
  for (const { tick, data } of events) {
    const beat = tick / ticksPerQuarter;
    const seconds = segment.seconds + (beat - segment.beat) * segment.spb;
    if (data[0] !== 0xff) messages.push({ beat, seconds, data });
    else if (data[1] === 0x51) {
      const micros = (data[3] << 16) | (data[4] << 8) | data[5];
      segment = { beat, seconds, spb: micros / 1e6 };
      segments.push(segment);
    }
  }
  const duration = segment.seconds + (beats - segment.beat) * segment.spb;

  // Both conversions operate within one loop. The audio scheduler advances by duration.
  function secondsAtBeat(beat: number) {
    let i = segments.length - 1;
    while (i > 0 && segments[i].beat > beat) --i;
    const s = segments[i];
    return s.seconds + (beat - s.beat) * s.spb;
  }
  function beatAtSeconds(seconds: number) {
    let i = segments.length - 1;
    while (i > 0 && segments[i].seconds > seconds) --i;
    const s = segments[i];
    return s.beat + (seconds - s.seconds) / s.spb;
  }

  function seek(beat: number) {
    // Keep open key gates separate from voices held solely by the damper.
    // One voice per pitch is enough for a retrigger while the pedal is down.
    const setup: number[][] = [];
    const controls = new Map<number, number[]>();
    const held = new Map<number, number[]>();
    const sustained = new Map<number, number[]>();
    const pedal = new Set<number>();
    function lift(channel: number) {
      pedal.delete(channel);
      for (const id of sustained.keys()) if ((id >> 7) === channel) sustained.delete(id);
    }
    function release(channel: number, key: number) {
      const note = held.get(key);
      if (note && pedal.has(channel)) sustained.set(key, note);
      held.delete(key);
    }
    let index = 0;
    for (; index < messages.length; ++index) {
      const ev = messages[index];
      if (ev.beat >= beat) break;
      const [status, pitch] = ev.data;
      const kind = status & 0xf0;
      const channel = status & 15;
      const key = channel * 128 + pitch;
      if (kind === 0x80) release(channel, key);
      else if (kind === 0x90) {
        sustained.delete(key);
        if (channel !== 9) held.set(key, ev.data);
      } else {
        if (kind === 0xb0 && pitch === 64) {
          if (ev.data[2] >= 64) pedal.add(channel);
          else lift(channel);
        }
        // Preserve the written order of initialization and NRPN triples.
        if (ev.beat === 0 || kind === 0xc0) setup.push(ev.data);
        else controls.set(key, ev.data);
      }
    }
    // A gate ending exactly at the cursor should only receive its scheduled Note Off.
    for (let i = index; i < messages.length && messages[i].beat === beat; ++i) {
      const [status, pitch, value] = messages[i].data;
      const kind = status & 0xf0, channel = status & 15, key = channel * 128 + pitch;
      if (kind === 0x80) release(channel, key);
      if (kind === 0x90) sustained.delete(key);
      if (kind === 0xb0 && pitch === 64 && value < 64) lift(channel);
    }
    return { index, restore: [...setup, ...controls.values(), ...held.values()], sustained: [...sustained.values()] };
  }
  return { messages, beats, duration, beatAtSeconds, secondsAtBeat, seek };
}
