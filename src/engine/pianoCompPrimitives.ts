import { COMP_GRACE, COMP_RELEASE } from './midiNotes';
import {
  ChordEvent,
  GrooveAuditionTextureId,
  GrooveContract,
  GrooveModeId,
  PianoNoteEvent,
  Sam5504PedalDepth,
  SustainPedalEvent,
} from './types';

export const AUDITION_TEXTURE_C_ENUM: Record<GrooveAuditionTextureId, string> = {
  groove_pulse: 'AUDITION_PULSE',
  groove_comp: 'AUDITION_COMP',
  groove_flow: 'AUDITION_FLOW',
};

/** Default density tier fallback when a standalone chord has no section directive. */
export const DEFAULT_AUDITION_BY_GROOVE: Record<GrooveModeId, GrooveAuditionTextureId> = {
  boombap: 'groove_pulse',
  lofi_halftime: 'groove_flow',
  jazz: 'groove_pulse',
  jazz_bossa: 'groove_flow',
  rnb: 'groove_comp',
  rnb_halftime: 'groove_flow',
  pop: 'groove_pulse',
  pop_16th_ballad: 'groove_comp',
  pianosong: 'groove_pulse',
  pianosong_cinematic: 'groove_comp',
};

/** L3 derives release limits from the agreed window. L4 applies them.
 * All limits are in straight beats. The first reserved beat wins for long slots. */
export function planCompRelease(ch: ChordEvent, groove: GrooveModeId, contract: GrooveContract,
  barAt: (index: number) => { stop: boolean; rhythmRest: boolean; fill: boolean; cutStep: number; releaseBeat?: number }) {
  const start = ch.timing?.scoreStart ?? ch.beatStart;
  const end = start + (ch.timing?.scoreDuration ?? ch.durationBeats);
  const dry = !!ch.directive?.hold || ch.directive?.drum === 'fill_in' ||
    !(groove.startsWith('pop') || groove.startsWith('pianosong') || groove === 'rnb_halftime');
  let follow = false, stopBar = 0, restBar = 0;
  let lift = Infinity;
  for (let b = ch.bar-1; b*4 < end; ++b) {
    const bar = barAt(b);
    if (start < b*4 + 2.90) {
      if (bar.rhythmRest && !restBar) restBar = b+1;
      if (bar.stop && !stopBar) {
        stopBar = b+1;
        lift = Math.min(lift, bar.releaseBeat ?? b*4 + 2.90);
      }
    }
    if (!bar.fill) continue;
    if (contract.compFillAction === 'clear_beat4') lift = Math.min(lift, b*4 + bar.cutStep / 4 - 0.08);
    else follow = true;
  }
  const pedal = dry ? 'dry' : follow ? 'follow_release' : 'sustain';
  return Object.freeze({ pedal, stopBar, restBar, liftBy: Number.isFinite(lift) ? lift : undefined });
}

/** Schedule host CC64 against the performed C17 score and its phrase releases. */
export function generatePedalsForTexture(
  chords: ChordEvent[],
  groove: GrooveModeId,
  { notes, slots, project }: {
    notes: readonly PianoNoteEvent[];
    slots: readonly { release: ReturnType<typeof planCompRelease> }[];
    project: (beat: number) => number;
  },
): SustainPedalEvent[] {
  const pedals: SustainPedalEvent[] = [];
  const depth: Sam5504PedalDepth =
    groove === 'pianosong' || groove === 'pianosong_cinematic' ? 108 : 64;

  let pos = 0;
  const held = new Set<number>();
  const tick = (beat: number) => Math.round(beat * 480);
  for (const [i, chord] of chords.entries()) {
    const intent = slots[i].release;
    const first = pos;
    while (pos < notes.length && notes[pos].chordId === chord.id) ++pos;
    if (intent.pedal === 'dry' || pos === first) continue;
    const start = tick(chord.beatStart);
    const lift = intent.liftBy === undefined ? Infinity : project(intent.liftBy);
    const limit = tick(Math.min(chord.beatStart + chord.durationBeats - 0.12, lift));
    // A pedal spans one continuous run of safe keys. A rest starts only after
    // the last overlapping finger lifts. Dry gestures reserve their full gate.
    // Change pedal before a semitone step can catch the previous key.
    held.clear();
    let attack = -1, lastOff = 0, firstOff = Infinity, dryUntil = 0, split = false;
    const finish = (end: number) => {
      if (attack < 0) return;
      if (intent.pedal === 'follow_release' || end - lastOff >= 192) end = Math.min(end, lastOff);
      if (end - attack > 120 && firstOff < end) {
        pedals.push({ startBeat: (attack + 19) / 480, endBeat: end / 480, chordId: chord.id, depth: split ? 64 : depth });
      }
      attack = -1;
      firstOff = Infinity;
      held.clear();
    };
    for (let j = first; j < pos; j++) {
      const n = notes[j];
      const on = tick(n.startBeat), off = tick(n.startBeat + n.durationBeats);
      const passing = n.articulation === 'passing';
      const dry = passing || !!((n.compFlags ?? 0) & (COMP_GRACE | COMP_RELEASE));
      const step = held.has(n.midi - 1) || held.has(n.midi + 1);
      if (dry || step || (attack >= 0 && on - lastOff >= 192)) {
        split = true;
        finish(Math.min(lastOff, on - 20, limit));
      }
      if (passing || on >= limit) break;
      if (dry) dryUntil = Math.max(dryUntil, off);
      if (on < dryUntil) continue;
      if (attack < 0) attack = Math.max(start, on, lastOff);
      held.add(n.midi);
      if (off > attack + 19) firstOff = Math.min(firstOff, off);
      lastOff = Math.max(lastOff, off);
    }
    finish(limit);
  }
  return pedals;
}
