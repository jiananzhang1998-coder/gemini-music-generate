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
  contract: GrooveContract,
  fillBarsSet: Set<number>,
  performance?: { notes: readonly PianoNoteEvent[]; passingStarts: ReadonlyMap<string, number>;
    fillCuts?: ReadonlyMap<number, number>; stopTimeBars?: ReadonlySet<number>;
    project?: (beat: number) => number;
    slots?: readonly { release: ReturnType<typeof planCompRelease> }[] }
): SustainPedalEvent[] {
  const pedals: SustainPedalEvent[] = [];
  const depth: Sam5504PedalDepth =
    groove === 'pianosong' || groove === 'pianosong_cinematic' ? 108 : 64;

  const firstKey = new Map<string, number>();
  const lastRelease = new Map<string, number>();
  const dry = new Set<string>();
  // A pedal cannot sustain just the harmony while letting a grace note or a snare cut release.
  // Preserve rests of >= 192 ticks across the entire grip, including overlapping fingers.
  for (const n of performance?.notes ?? []) {
    if (!firstKey.has(n.chordId)) firstKey.set(n.chordId, n.startBeat);
    const released = lastRelease.get(n.chordId);
    if (((n.compFlags ?? 0) & (COMP_GRACE | COMP_RELEASE)) ||
        (released !== undefined && Math.round((n.startBeat - released) * 480) >= 192)) {
      dry.add(n.chordId);
    }
    lastRelease.set(n.chordId, Math.max(lastRelease.get(n.chordId) ?? 0, n.startBeat + n.durationBeats));
  }
  for (const [i, chord] of chords.entries()) {
    const intent = performance?.slots?.[i].release ?? planCompRelease(chord, groove, contract, b => ({
      stop: performance?.stopTimeBars?.has(b+1) ?? false, rhythmRest: false, fill: fillBarsSet.has(b+1),
      cutStep: ((performance?.fillCuts?.get(b+1) ?? (b*4 + (contract.fillStartBeat ?? 3.0))) - b*4)*4,
    }));
    if (dry.has(chord.id) || intent.pedal === 'dry') continue;
    const start = chord.beatStart;
    const attack = Math.max(start, performance ? firstKey.get(chord.id) ?? Infinity : start);
    const lift = intent.liftBy === undefined ? Infinity : performance?.project?.(intent.liftBy) ?? intent.liftBy;
    let effectiveEnd = Math.min(start + chord.durationBeats - 0.12,
      (performance?.passingStarts.get(chord.id) ?? Infinity) - 0.04, lift);
    if (intent.pedal === 'follow_release') effectiveEnd = Math.min(effectiveEnd, lastRelease.get(chord.id) ?? Infinity);
    const release = lastRelease.get(chord.id);
    if (release !== undefined && Math.round((effectiveEnd - release) * 480) >= 192) effectiveEnd = release;
    if (effectiveEnd <= attack + 0.25) continue;

    pedals.push({ startBeat: attack + 0.04, endBeat: effectiveEnd, chordId: chord.id, depth });
  }

  return pedals;
}
