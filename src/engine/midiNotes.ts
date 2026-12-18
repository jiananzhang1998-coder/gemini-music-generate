import type { DrumPiece } from './types';

export const DRUM_GM_NOTE: Record<DrumPiece, number> = {
  kick: 36,
  snare: 38,
  ghost_snare: 38,
  side_stick: 37,
  clap: 39,
  closed_hat: 42,
  open_hat: 46,
  shaker: 82,        // SAM5504 GMBK5X128 MIDI 82 = Shaker-X
  maracas: 70,       // SAM5504 GMBK5X128 MIDI 70 = Maracas-X / 808 Maracas
  cabasa: 69,        // SAM5504 GMBK5X128 MIDI 69 = Cabasa-X
  tambourine: 54,    // SAM5504 GMBK5X128 MIDI 54 = Tambourine-X
  triangle: 81,      // SAM5504 GMBK5X128 MIDI 81 = Triangle_v127X2
  surdo_mute: 86,    // SAM5504 GMBK5X128 MIDI 86 = Mute Surdo-X
  surdo_open: 87,    // SAM5504 GMBK5X128 MIDI 87 = Open Surdo-X
  ride: 51,
  ride_bell: 53,
  pedal_hat: 44,
  brush_tap: 38,     // GM Brush Kit (Ch10 PC 40): MIDI 38 = Brush Tap
  brush_slap: 39,    // GM Brush Kit (Ch10 PC 40): MIDI 39 = Brush Slap
  brush_swirl: 40,   // GM Brush Kit (Ch10 PC 40): MIDI 40 = Brush Swirl
  tom_low: 45,
  tom_mid: 47,
  tom_hi: 48,
  crash: 49,
  crash2: 57,        // Standard Crash 2 / Orchestra Kit (PC 48): MIDI 57 = Concert Cymbal 2
  reverse_cymbal: 52,// Electro Kit (PC 24): MIDI 52 = Reverse Cymbal
};

export const MIDI_PPQN = 480;
export const TRANSPORT_MS = 5;
export const COMP_RH_POCKET_MS = 28;

// One 5 ms transport step, rounded up. A missing tempo denotes a straight L3 score.
export function transportStepTicks(tempoBpm = 0) {
  return Math.max(1, Math.ceil(tempoBpm * MIDI_PPQN * TRANSPORT_MS / 60000));
}

// One zeroed row per MIDI channel. Feed performed attacks in tick order.
// Only attacks in the first 5 ms can require an earlier release in the last
// 5 ms. The two sides of a repeat may use different integer FF 51 tempi.
export function loopNoteOffTick(
  { lead, endTick, firstUs, lastUs }: { lead: Uint8Array; endTick: number; firstUs: number; lastUs: number },
  key: number, on: number, off: number, pedal?: { down: number; up: { tick: number } }
) {
  const step = 5000 * MIDI_PPQN;
  const remaining = step - on * firstUs;
  if (remaining > 0 && !lead[key]) lead[key] = Math.ceil(remaining / lastUs);
  if (!lead[key]) return off;
  const limit = endTick - lead[key];
  if (off > limit) {
    // An unplayably short tail yields to the downbeat on the next pass.
    if ((limit - on) * lastUs < step) return 0;
    off = limit;
  }
  // A saved take may sustain a released key right up to the repeat.
  if (pedal && pedal.down < off && pedal.up.tick > limit) pedal.up.tick = limit;
  return off;
}

// Retrigger a MIDI key only after its previous gate has closed. Voices sharing
// an onset tick (e.g. a section-entry ride over the groove ride) are one stroke.
export function closeNoteGates<T extends { startBeat: number; durationBeats: number; velocity: number }>(
  events: T[], pitchOf: (event: T) => number, endBeat: number, mergeWithinTicks = 1, tempoBpm = 0
): T[] {
  const last = new Map<number, T>();
  const clean: T[] = [];
  const endTick = Math.round(endBeat * MIDI_PPQN);
  const step = transportStepTicks(tempoBpm);
  const release = Math.max(6, step);
  // Two distinct attacks need room for both a sounding step and a released step.
  const merge = Math.max(mergeWithinTicks, 2 * step - 1);
  for (const event of [...events].sort((a, b) => a.startBeat - b.startBeat)) {
    const on = Math.max(0, Math.round(event.startBeat * MIDI_PPQN));
    if (on >= endTick) continue;
    const end = Math.min(endBeat, event.startBeat + event.durationBeats);
    if (Math.round(end * MIDI_PPQN) - on < step) continue;
    const pitch = pitchOf(event);
    const prev = last.get(pitch);
    if (prev) {
      const prevOn = Math.round(prev.startBeat * MIDI_PPQN);
      if (on - prevOn <= merge) {
        prev.velocity = Math.max(prev.velocity, event.velocity);
        prev.durationBeats = Math.max(prev.durationBeats, end - prev.startBeat);
        continue;
      }
      const gap = Math.min(release, on - prevOn - step);
      prev.durationBeats = Math.min(prev.durationBeats, (on - gap) / MIDI_PPQN - prev.startBeat);
    }
    const note = { ...event, durationBeats: Math.min(event.durationBeats, endBeat - event.startBeat) };
    clean.push(note);
    last.set(pitch, note);
  }
  return clean;
}

// Flags are defined in gemini_comp.h. Preserve grace timing and written releases through phrasing.
export const COMP_HEAD = 1 << 0;
export const COMP_ROLL = 1 << 1;
export const COMP_GRACE = 1 << 2;
export const COMP_RELEASE = 1 << 5;
