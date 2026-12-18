import type { ArrangementPlan } from './arrangementPlan';
import { isSplitSeam } from './arrangementSeam';
import { COMP_HEAD, COMP_ROLL, COMP_GRACE, COMP_RELEASE, COMP_RH_POCKET_MS, TRANSPORT_MS, transportStepTicks } from './midiNotes';
import binary from './afeComp.wasm.b64?raw';
import { resolveChordKbContract } from './harmonyEngine';
import { arrangementContract, GROOVE_MODE_META } from './corpus100';
import { isMinorTemplate } from './songForms';
import type { BassNoteEvent, ChordEvent, GeneratorConfig, GrooveModeId, PianoNoteEvent } from './types';

type Warp = (grid: number, piano: number) => number;
interface CompExports {
  memory: WebAssembly.Memory;
  plan_pattern: (groove: number, row: number, seed: number, role: number, density: number, manual: number, afe: number) => number;
  plan_bar: (base: number, locked: number, solo: number, fill: number, narrow: number) => number;
  plan_role: (section: number, bar: number, answerBars: 2 | 4) => number;
  plan_pickup: (...args: number[]) => number;
  play_phrase: (...args: number[]) => number;
  set_chord: (...args: number[]) => void;
  play_button: (groove: number, narrow: number, tick: number) => void;
  play_window: (...args: number[]) => number;
  regular_pattern: (groove: number, ordinal: number) => number;
  voice_pitch: (slot: number) => number;
  pattern_code: (id: number) => number;
}

const noop = () => {};
let compiled: WebAssembly.Module;
export function createCompModule(note: (...args: number[]) => void,
  phrase?: { read(index: number, ptr: number): void; edit(index: number, off: number, vel: number): void;
    add(pitch: number, vel: number, on: number, off: number): void }): CompExports {
  compiled ??= new WebAssembly.Module(Uint8Array.from(atob(binary.trim()), c => c.charCodeAt(0)));
  return new WebAssembly.Instance(compiled, { env: { web_note: note, web_phrase_read: phrase?.read ?? noop,
    web_phrase_edit: phrase?.edit ?? noop, web_phrase_note: phrase?.add ?? noop } }).exports as unknown as CompExports;
}

/** Unpack the single native decision. Keep solo intent separate from the score it authorizes. */
export function planCompBar(engine: CompExports, pattern: number, config: GeneratorConfig, solo: boolean, fill: boolean) {
  const locked = config.autoSectionArrangement === false && !!config.afePattern;
  const bar = engine.plan_bar(pattern, +locked, +solo, +fill, +!!config.afeNarrow);
  const resolvedPattern = bar & 0xffff;
  if (!resolvedPattern) throw new Error(`Invalid Comp pattern or routing for ${config.groove} (${config.afePattern || pattern})`);
  return { resolvedPattern, use: bar >>> 16 };
}

function codeOf(engine: CompExports, id: number) {
  const start = engine.pattern_code(id);
  const bytes = new Uint8Array(engine.memory.buffer);
  return new TextDecoder().decode(bytes.subarray(start, bytes.indexOf(0, start)));
}

const catalog = new Map<GrooveModeId, { id: number; code: string }[]>();
export function afePatterns(groove: GrooveModeId) {
  if (!catalog.has(groove)) {
    const engine = createCompModule(() => {});
    const bank = [];
    for (let i = 0; ; i++) {
      const id = engine.regular_pattern(GROOVE_MODE_META[groove].cIndex, i);
      if (id < 0) break;
      if (id) bank.push({ id, code: codeOf(engine, id) });
    }
    catalog.set(groove, bank);
  }
  return catalog.get(groove)!;
}

export function setCompChord(engine: CompExports, next: number, ch: ChordEvent, key: number, minor: number, final: boolean, avoidMask?: number) {
  const intervals = ch.intervals.reduce((mask, iv) => mask | (1 << iv), 0);
  engine.set_chord(next, key, minor, ch.rootPc, ch.bassPc, intervals, Number(final), ch.chordScaleIntervals ?? 0,
    avoidMask ?? resolveChordKbContract(ch, key, !!minor).avoid, ch.compGuide ?? 0);
}

// GA_NOTE_* in gemini_comp.h. The straight anchor survives a phrase edit even
// when the first remaining finger starts a few milliseconds after that anchor.
function gesture(notes: PianoNoteEvent[], first: number) {
  const n = notes[first];
  let end = first;
  let anchor: PianoNoteEvent | undefined;
  do {
    const key = notes[end++];
    if (!key.velocity || ((key.compFlags ?? 0) & COMP_GRACE)) continue;
    if (!anchor || ((key.compFlags ?? 0) & COMP_HEAD) ||
        (!((anchor.compFlags ?? 0) & COMP_HEAD) && (key.rollOffsetMs ?? 0) < (anchor.rollOffsetMs ?? 0))) anchor = key;
  } while (n.groupId && end < notes.length && notes[end].groupId === n.groupId &&
           notes[end].startBeat === n.startBeat);
  return { end, anchor };
}

/** Commit the edited grips only. An ornament cannot outlive its entire chord. */
export function finishCompGestures(notes: PianoNoteEvent[], previewId?: string) {
  const kept: PianoNoteEvent[] = [];
  for (let i = 0; i < notes.length;) {
    const { end, anchor } = gesture(notes, i);
    if (anchor && anchor.chordId !== previewId) {
      const flags = anchor.compFlags ?? 0;
      if (anchor.groupId && !(flags & COMP_HEAD)) anchor.compFlags = (flags & ~COMP_ROLL) | COMP_HEAD;
      for (let j = i; j < end; ++j) if (notes[j].velocity) kept.push(notes[j]);
    }
    i = end;
  }
  return kept;
}

export function performComp(notes: PianoNoteEvent[], warp: Warp, bpm: number, humanizeBeats = 0) {
  const result: PianoNoteEvent[] = [];
  const minGate = transportStepTicks(bpm);
  // Allow one transport step beyond the deepest RH pocket. Scale the signed
  // humanization range symmetrically, keeping the authored roll independent.
  const budget = Math.floor((COMP_RH_POCKET_MS + TRANSPORT_MS) * bpm * 480 / 60000);
  const spread = Math.round(humanizeBeats * 480);
  for (let i = 0; i < notes.length;) {
    // A grace can sort before its head. Find the head within this gesture
    // before projecting its straight onset and applying signed finger offsets.
    const { end, anchor } = gesture(notes, i);
    if (!anchor) { i = end; continue; }
    const gridTick = Math.round(anchor.startBeat * 480);
    const rh = anchor.groupId && anchor.hand === 'RH' ? 1 : 0;
    const pulse = Math.round(warp(gridTick / 480, 0) * 480);
    const pocket = rh ? Math.round(warp(gridTick / 480, 1) * 480) - pulse : 0;
    const room = Math.max(0, budget - Math.abs(pocket));
    const jitter = anchor.jitterTicks ?? 0;
    const head = pulse + pocket + (spread > room ? Math.round(jitter * room / spread) : jitter);
    const origin = anchor.rollOffsetMs ?? 0;
    // Move a free release with the hand, never with each rolled finger.
    // Keep the 24-tick breath used by comp_phrase.h before the next attack
    // or the window end. A phrase edit or retrigger already sets a hard gate.
    const shift = rh ? head - pulse : 0;
    const next = notes[end];
    const nextTick = next?.groupId && next.chordId === anchor.chordId ? Math.round(next.startBeat * 480) : Infinity;
    const limit = Math.min(anchor.compEndTick ?? Infinity, nextTick) - 24;
    for (; i < end; ++i) {
      const n = notes[i];
      if (!n.velocity) continue;
      const gate = Math.round((n.startBeat + n.durationBeats) * 480);
      const flags = n.compFlags ?? 0;
      // The first surviving finger owns the attack. A grace is already
      // signed relative to that attack, never to a missing finger.
      const roll = (n.rollOffsetMs ?? 0) - (flags & COMP_GRACE ? 0 : origin);
      const on = head + Math.round(roll * bpm * 480 / 60000);
      let off = flags & COMP_GRACE ? head : Math.floor(warp(gate / 480, 0) * 480 + 1e-7);
      if (shift && !(flags & (COMP_GRACE | COMP_RELEASE)) && (n.compGateTick ?? gate) === gate && gate < limit) {
        off += shift;
        if (shift > 0 && Number.isFinite(limit)) off = Math.min(off, Math.floor(warp(limit / 480, 0) * 480 + 1e-7));
      }
      if (off - on < minGate) continue;
      result.push({ ...n, gridTick, startBeat: on / 480, durationBeats: (off - on) / 480 });
    }
  }
  return result;
}

/** One voicing state per take. Replacing the local Bass window must not
 * restart the two-bar phase or forget the previous grip. */
export function createCompVoicer(config: GeneratorConfig, chords: ChordEvent[], bass: readonly BassNoteEvent[],
  fillBarsSet?: ReadonlySet<number>, minorKey?: boolean, plan?: ArrangementPlan) {
  let notes: PianoNoteEvent[];
  const patterns = new Set<string>();
  let prevVoices: number[] = [], distances = 0, voiceCount = 0;
  let current: ChordEvent, bassIndex = 0;
  let windowEnd = 0, writtenTick = 0;
  const engine = createCompModule((midi, lh, velocity, on, off, compFlags, jitterTicks, rollOffsetMs, groupId) => {
    const chordId = current.id;
    if (lh && !current.lhNotes.length) current.lhNotes.push(midi);
    if (current.directive?.hold && !lh) current.rhNotes.push(midi);
    notes.push({ id: `afe-${chordId}-${lh}-${on}-${midi}`, chordId, midi, velocity, hand: lh ? 'LH' : 'RH',
      compGateTick: off, compEndTick: on < writtenTick ? writtenTick : windowEnd,
      compFlags, jitterTicks, rollOffsetMs, groupId, startBeat: on / 480, durationBeats: (off - on) / 480 });
  });
  const groove = GROOVE_MODE_META[config.groove];
  const contract = plan?.contract ?? arrangementContract(config.groove, config.drumKitVariant);
  const minor = Number(minorKey ?? (
    config.songAssembly && config.songAssembly !== 'single' && config.songMinor !== undefined
      ? config.songMinor
      : isMinorTemplate(config.template)
  ));
  function useBassWindow(window: readonly BassNoteEvent[]) {
    bass = window;
    bassIndex = 0;
  }
  function writeSlot(index: number, into: PianoNoteEvent[]) {
    const ch = chords[index];
    notes = into;
    current = ch;
    const chordId = ch.id;
    const next = chords[index + 1];
    setCompChord(engine, 0, ch, config.keyRootPc, minor, !next, plan?.slots[index].avoidMask);
    if (next) setCompChord(engine, 1, next, config.keyRootPc, minor, index + 2 === chords.length, plan?.slots[index+1].avoidMask);
    const written = ch.timing?.scoreStart ?? ch.beatStart;
    if (ch.directive?.hold) {
      writtenTick = windowEnd = 0;
      if (ch.directive.hold === 1) engine.play_button(groove.cIndex, Number(!!config.afeNarrow), Math.round(written * 480));
      return;
    }
    const attackOnce = !!plan?.slots[index].attackOnce;
    const splitSeam = plan?.slots[index].splitSeam ?? isSplitSeam(chords, index);
    const stop = written + (ch.timing?.scoreDuration ?? ch.durationBeats);
    for (let at = written; at < stop;) {
      if (attackOnce && at !== written) break;
      const bar = Math.floor(at / 4);
      const until = Math.min(stop, (bar + 1) * 4);
      const entry = at === written ? ch.timing?.compGridStart ?? at : at;
      const scheduled = plan?.bars[bar].comp;
      const isFillBar = !scheduled && config.drumsEnabled !== false && ch.directive?.drum !== 'tacet' &&
        (fillBarsSet ? fillBarsSet.has(bar + 1) : config.drumFillEnabled !== false && bar % 4 === 3);
      const end = Math.min(until === stop ? next?.timing?.gridStart ?? until : until,
        scheduled?.endBeat ?? (isFillBar && contract.compFillAction === 'clear_beat4' ? bar * 4 + 3 : Infinity));
      if (entry >= end) { at = until; continue; }
      while (bassIndex < bass.length && bass[bassIndex].startBeat + bass[bassIndex].durationBeats <= entry) bassIndex++;
      let actualBass = 0, bassHigh = 0, bassAvoids = 0;
      for (let j = bassIndex; j < bass.length && bass[j].startBeat < end; j++) {
        if (bass[j].chordId === chordId && bass[j].startBeat + bass[j].durationBeats > entry) {
          const pitch = bass[j].midi;
          if (!actualBass) actualBass = pitch;
          bassHigh = Math.max(bassHigh, pitch);
          for (const gap of [13, 25]) {
            const key = pitch + gap;
            if (key >= 48 && key <= 72) bassAvoids |= 1 << (key - 48);
          }
        }
      }
      const energy = ch.sectionEnergy ?? 0.76;
      const seed = scheduled?.seed ?? (config.seed ^ 0x5049414e ^ Math.imul(ch.cycleIndex, 0x9e3779b9)) >>> 0;
      // Planned bars own the tier and the light-grip bit. Only a standalone
      // audition needs to interpret the raw controls.
      const densityArg = scheduled?.density ?? (
        (ch.compTexture && ch.directive ? ch.directive.tier :
          config.auditionTexture === 'groove_flow' ? 2 : config.auditionTexture === 'groove_pulse' ? 0 : 1) |
        (config.textureComplexity === 'simple' && !config.afePattern ? 0x80 : 0)
      );
      // Harmony Lab can audition a chord without a song plan. Use the same
      // base draw and solo policy as the assembled path before writing it.
      const { use, resolvedPattern } = scheduled ?? planCompBar(engine,
        engine.plan_pattern(groove.cIndex, config.drumKitVariant ?? 0, seed, 0, densityArg, config.afePattern ?? 0, 1),
        config, ch.directive?.parts?.compSolo ?? (config.drumsEnabled === false || ch.directive?.drum === 'tacet'), isFillBar);
      writtenTick = Math.round(at * 480);
      windowEnd = Math.round(Math.min(until, end) * 480);
      const id = engine.play_window(groove.cIndex, config.drumKitVariant ?? 0, seed, use, resolvedPattern,
        Number(!config.afePattern), +!!config.afeNarrow, actualBass, bassHigh, bassAvoids, densityArg, energy, 1,
        at, until - at, entry, end, contract.humanizeMaxBeats ?? 0, Number(attackOnce),
        Number(splitSeam));
      if (id !== resolvedPattern) throw new Error(`Comp window failed for planned pattern ${resolvedPattern} (got ${id})`);
      const code = codeOf(engine, id);
      patterns.add(code);
      if (ch.directive) (ch.afePatterns ??= []).push(code);
      if (at === written) {
        const voices = [0, 1, 2, 3].map(i => engine.voice_pitch(i)).filter(p => p >= 0);
        ch.rhNotes = voices;
        if (prevVoices.length) {
          for (const pitch of voices) distances += Math.min(...prevVoices.map(old => Math.abs(pitch - old)));
          voiceCount += voices.length;
        }
        prevVoices = voices;
      }
      at = until;
    }
  }
  function summary() {
    return { patterns: [...patterns], averageVoiceLeadMovement: voiceCount ? Math.round(10 * distances / voiceCount) / 10 : 0 };
  }
  return { useBassWindow, writeSlot, summary };
}

// The Harmony Lab also auditions its own independent chords without an L1 plan.
export function renderAfeComp(config: GeneratorConfig, chords: ChordEvent[], bass: BassNoteEvent[],
  fillBarsSet?: Set<number>, minorKey?: boolean, plan?: ArrangementPlan) {
  const voicer = createCompVoicer(config, chords, bass, fillBarsSet, minorKey, plan);
  const notes: PianoNoteEvent[] = [];
  for (let i = 0; i < chords.length; ++i) voicer.writeSlot(i, notes);
  return { notes, ...voicer.summary() };
}
