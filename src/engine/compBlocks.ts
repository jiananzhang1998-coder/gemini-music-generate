import { createCompVoicer } from './afeComp';
import { createCompPhraser } from './compContinuity';
import { closeNoteGates } from './midiNotes';
import { phraseBlocks, type BlockBars } from './phraseBlocks';
import type { BassNoteEvent, ChordEvent, PianoNoteEvent } from './types';

type Plan = ReturnType<typeof import('./harmonyEngine').createArrangementPlan>;
type BassInput = readonly BassNoteEvent[] | (() => readonly BassNoteEvent[]);

/** A single player crosses all boundaries. The first slot of the following
 * block is voiced once, so the current hand can aim at its actual pitches.
 * The unedited preview becomes the next block's first grip. */
export function* writeCompBlocks(plan: Plan, chords: ChordEvent[], bassInput: BassInput,
  fills: ReadonlySet<number>, blockBars: BlockBars = 4) {
  let bass = typeof bassInput === 'function' ? [] : bassInput;
  const voicer = createCompVoicer(plan.config, chords, bass, fills, plan.minor, plan);
  const phrase = createCompPhraser(chords, plan.config, fills, plan.minor, plan);
  let preview: PianoNoteEvent[] = [];
  let arrival: PianoNoteEvent | undefined;
  let nextSlot = 0, bassIndex = 0;
  for (const range of phraseBlocks(plan, blockBars)) {
    const { firstSlot, endSlot } = range;
    if (firstSlot === endSlot) {
      // A held slot can span the entire block. Keep the bar cursor aligned
      // with Drums and Bass without touching the already voiced preview.
      yield { ...range, notes: [] as PianoNoteEvent[], passing: [] as PianoNoteEvent[] };
      continue;
    }
    if (typeof bassInput === 'function') {
      // The window can include the preceding tail and the following pickup.
      // Both readers restart locally. Only this block owns passing-tone edits.
      bass = bassInput();
      voicer.useBassWindow(bass);
      bassIndex = 0;
      const start = plan.slots[firstSlot].timing.bassGridStart;
      while (bassIndex < bass.length && bass[bassIndex].startBeat < start) ++bassIndex;
    }
    const raw = preview;
    while (nextSlot < endSlot) voicer.writeSlot(nextSlot++, raw);
    preview = [];
    if (nextSlot < chords.length) voicer.writeSlot(nextSlot++, preview);
    raw.push(...preview);
    raw.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);
    // closeNoteGates copies events. Edits to a preceding grip therefore see
    // retriggers across the seam and never modify the incoming raw preview.
    const voiced = closeNoteGates(raw, n => n.midi, plan.totalBeats);
    const bassStart = bassIndex;
    const until = plan.slots[endSlot]?.timing.bassGridStart ?? plan.totalBeats;
    while (bassIndex < bass.length && bass[bassIndex].startBeat < until) ++bassIndex;
    const block = phrase(voiced, firstSlot, endSlot, bass.slice(bassStart, bassIndex));
    // A late R&B answer can write one short finger for the destination
    // harmony. Publish that finger alongside its own slot on the next pull.
    if (arrival) block.passing.unshift(arrival);
    arrival = undefined;
    if (endSlot < chords.length && block.passing.at(-1)?.chordId === chords[endSlot].id)
      arrival = block.passing.pop();
    yield { ...range, ...block };
  }
  return voicer.summary();
}

/** Workbench collector. Keep the existing gesture-then-passing order for L3.
 * Only the finished score and its exported metadata accumulate across bars. */
export function createCompCollector() {
  const notes: PianoNoteEvent[] = [], passing: PianoNoteEvent[] = [];
  const passingStarts = new Map<string, number>();
  function append(block: { notes: PianoNoteEvent[]; passing: PianoNoteEvent[] }) {
    notes.push(...block.notes);
    for (const n of block.passing) {
      if (n.articulation === 'passing' && !passingStarts.has(n.chordId)) passingStarts.set(n.chordId, n.startBeat);
      passing.push(n);
    }
  }
  function finish() {
    for (const n of passing) notes.push(n);
    passing.length = 0;
    return { notes, passingStarts };
  }
  return { append, finish };
}

export function generateCompBlocks(plan: Plan, chords: ChordEvent[], bass: readonly BassNoteEvent[],
  fills: ReadonlySet<number>, blockBars: BlockBars = 4) {
  const blocks = writeCompBlocks(plan, chords, bass, fills, blockBars);
  const collector = createCompCollector();
  let step = blocks.next();
  while (!step.done) {
    collector.append(step.value);
    step = blocks.next();
  }
  return { comp: step.value, phrased: collector.finish() };
}
