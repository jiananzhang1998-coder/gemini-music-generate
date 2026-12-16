import { createBassWriter, type BassStrokeIntent } from './bassPadEngine';
import { createCompCollector, writeCompBlocks } from './compBlocks';
import { drumScoreBlocks, drumScoreFromHits, GROOVE_MODE_META, type DrumScoreHit } from './corpus100';
import { closeNoteGates } from './midiNotes';
import { createPadCollector, writePadBlocks, type PadScore } from './padEngine';
import type { BlockBars } from './phraseBlocks';
import type { BassNoteEvent, ChordEvent, PianoNoteEvent } from './types';

type Plan = ReturnType<typeof import('./harmonyEngine').createArrangementPlan>;

/** L2 advances the four players together on the straight grid. Only copies
 * of the planned chords acquire realized grips. A block owns written attacks
 * including pickups. PAD can publish an older hold once its end is known. */
export function* writeArrangementBlocks(plan: Plan, blockBars: BlockBars = 4) {
  const { config, songPalette, authoredForm, totalBeats: currentBeat } = plan;
  const activeGroove = config.groove, activeDrumVariant = config.drumKitVariant ?? 0;
  const assembledSong = !!songPalette, drumsEnabled = config.drumsEnabled !== false;
  const simpleTexture = config.textureComplexity === 'simple';
  const displaced = config.rhythmicDisplacement || plan.originalH44;
  const chords: ChordEvent[] = plan.slots.map(({ harmony, timing }, i) => ({
    ...harmony, intervals: [...harmony.intervals], beatStart: timing.gridStart,
    durationBeats: (plan.slots[i+1]?.timing.gridStart ?? currentBeat) - timing.gridStart,
    timing: displaced ? timing : undefined, lhNotes: [], rhNotes: [],
  }));
  const barEnergies = plan.bars.map(b => b.energy);
  const fillBars = plan.bars.filter(b => b.fill).map(b => b.bar);
  const fillBarsSet = new Set(fillBars);
  const bassMode = config.bassMode ?? 'auto';
  const { blocks, ...bassConfig } = createBassWriter({
    plan, chords, groove: activeGroove, drumVariant: activeDrumVariant,
    authoredForm, assembledSong, drumsEnabled, bassMode,
    keyRootPc: config.keyRootPc ?? 0, isMinor: plan.minor, fillBarsSet,
    seed: (config.seed >>> 0) ^ 0x42415353, barEnergies, simpleTexture,
  });
  const bassParts = blocks(blockBars);
  // Comp previews the next written slot even across several bars of a hold.
  // Keep only its owning block. A written slot with silent Bass still counts.
  function nextBassBlock() {
    let step = bassParts.next();
    while (!step.done && step.value.firstSlot === step.value.endSlot) step = bassParts.next();
    return step.done ? undefined : step.value;
  }
  let previousBass: BassStrokeIntent[] = [];
  let straightBass: BassNoteEvent[] = [];
  let previousPiano: PianoNoteEvent[] = [], padPiano: PianoNoteEvent[] = [];
  const compParts = writeCompBlocks(plan, chords, () => straightBass, fillBarsSet, blockBars);
  const padParts = writePadBlocks({
    arrangement: plan, chords, pianoNotes: [], bassNotes: [],
    isMinor: plan.minor, style: GROOVE_MODE_META[activeGroove].bankGroove,
    groove: activeGroove, keyRootPc: config.keyRootPc ?? 0,
    padEnabled: config.padEnabled, simpleTexture, requestedProgram: config.padProgram,
    seed: config.seed >>> 0, totalBeats: currentBeat,
  }, blockBars, () => ({ bassNotes: straightBass, pianoNotes: padPiano }));

  let padSummary: Omit<PadScore, 'notes' | 'expression'> | undefined;
  let pendingBass = nextBassBlock();
  for (const drums of drumScoreBlocks(plan, blockBars)) {
    const hasSlots = drums.firstSlot < drums.endSlot;
    const bass = hasSlots ? pendingBass : undefined;
    if (hasSlots && bass?.firstBar !== drums.firstBar) throw new Error('Bass and Drums lost block alignment');
    if (bass) pendingBass = nextBassBlock();
    straightBass = bass ? closeNoteGates([...previousBass, ...bass.bassNotes,
      ...(pendingBass?.bassNotes ?? [])], () => 0, currentBeat) : [];
    const piano = compParts.next();
    if (piano.done) throw new Error('Comp ended before the last bar');
    const comp = piano.value;
    const currentPiano = [...comp.notes, ...comp.passing];
    padPiano = hasSlots ? [...previousPiano, ...currentPiano] : [];
    // A disabled PAD has only a summary, even on the first pull.
    const pad = padSummary ? undefined : padParts.next();
    if (pad?.done) padSummary = pad.value;
    yield {
      ...drums, bassNotes: bass?.bassNotes ?? [], bassActiveBars: bass?.bassActiveBars ?? new Set<number>(), comp,
      pad: pad && !pad.done ? pad.value : { notes: [], expression: [] },
    };
    if (bass) {
      previousBass = bass.bassNotes;
      previousPiano = currentPiano;
    }
  }
  const end = compParts.next();
  if (!end.done || pendingBass) throw new Error('Part extends beyond the last bar');
  if (!padSummary) {
    const pad = padParts.next();
    if (!pad.done) throw new Error('PAD extends beyond the last bar');
    padSummary = pad.value;
  }
  return { chords, fillBars, bassConfig, comp: end.value, padSummary };
}

/** Only the workbench collector keeps all events for seeking and export. */
export function generateArrangementScore(plan: Plan, blockBars: BlockBars = 4) {
  const hits: DrumScoreHit[] = [];
  const bassNotes: BassStrokeIntent[] = [];
  const bassActiveBars = new Set<number>();
  const piano = createCompCollector(), pad = createPadCollector();
  const parts = writeArrangementBlocks(plan, blockBars);
  let step = parts.next();
  while (!step.done) {
    const block = step.value;
    hits.push(...block.hits);
    bassNotes.push(...block.bassNotes);
    for (const bar of block.bassActiveBars) bassActiveBars.add(bar);
    piano.append(block.comp);
    pad.append(block.pad);
    step = parts.next();
  }
  const { chords, fillBars, bassConfig, comp, padSummary } = step.value;
  const bassScore = { ...bassConfig, bassNotes, bassActiveBars, activeBassEnabled: bassNotes.length > 0 };
  return { plan, chords, drumScore: drumScoreFromHits(plan, hits), bassScore, comp,
    phrased: piano.finish(), fillBars, padScore: pad.finish(padSummary) };
}
