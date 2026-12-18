import { createCompModule, finishCompGestures, setCompChord } from './afeComp';
import { afeRotateMask12 } from './kb/afeKb';
import { resolveChordKbContract } from './harmonyEngine';
import { getGrooveDrumKit, GROOVE_MODE_META, regularKickGrid } from './corpus100';
import { COMP_GRACE, COMP_RELEASE, MIDI_PPQN } from './midiNotes';
import type { ArrangementPlan } from './arrangementPlan';
import type { ChordEvent, GeneratorConfig, PianoNoteEvent } from './types';

const tick = (beat: number) => Math.round(beat * MIDI_PPQN);

// The shared C17 phrase player works directly on one chord's already voiced keys.
// The next attack supplies real destinations, including early harmony entrances.
export function createCompPhraser(chords: ChordEvent[], config: GeneratorConfig,
  fills: ReadonlySet<number>, minor: boolean, plan?: ArrangementPlan) {
  const groove = GROOVE_MODE_META[config.groove];
  const style = groove.bankGroove;
  // Automatic F1/F2 scores already reserve beat four. Locked regular scores
  // keep their identity, but must also leave new attacks to the drummer.
  const locked = config.autoSectionArrangement === false && config.afePattern && style !== 'pianosong';
  let passing: PianoNoteEvent[];
  let keys: PianoNoteEvent[] = [];
  let chordId = '';
  const module = createCompModule(() => {}, {
    read(i, ptr) {
      const n = keys[i], index = ptr >>> 2;
      memory[index] = tick(n.startBeat);
      memory[index+1] = tick(n.startBeat + n.durationBeats);
      memory[index+2] = n.midi;
      memory[index+3] = n.velocity;
      memory[index+4] = n.compFlags ?? 0;
    },
    edit(i, off, velocity) {
      const n = keys[i];
      if (((n.compFlags ?? 0) & (COMP_GRACE | COMP_RELEASE)) && off > tick(n.startBeat + n.durationBeats))
        off = tick(n.startBeat + n.durationBeats);
      if (off !== tick(n.startBeat + n.durationBeats)) n.durationBeats = off / MIDI_PPQN - n.startBeat;
      n.velocity = velocity;
    },
    add(midi, velocity, on, off) {
      const startBeat = on / MIDI_PPQN;
      passing.push({ id: `passing-${chordId}-${on}-${midi}`, chordId, hand: 'RH', articulation: 'passing',
        midi, velocity, startBeat, durationBeats: (off-on) / MIDI_PPQN });
    },
  });
  const memory = new Int32Array(module.memory.buffer);
  const connectedStyle = style === 'rnb' || style === 'pop' || style === 'pianosong';
  const kit = plan?.kit ?? getGrooveDrumKit(config.groove, config.drumKitVariant ?? 0);
  const drumsEnabled = config.drumsEnabled !== false;
  const avoid = drumsEnabled ? (plan?.contract ?? groove.contract).compAvoidBeats.reduce((m,b) => m | (1 << (b*4)),0) : 0;
  function phraseSlot(i: number, byChord: ReadonlyMap<string, PianoNoteEvent[]>, bassAvoid: number) {
    const ch = chords[i];
    chordId = ch.id;
    keys = byChord.get(chordId) ?? [];
    if (!keys.length || ch.directive?.hold || plan?.slots[i].attackOnce ||
        ch.directive?.drum === 'fill_in' || ch.directive?.bridgeBar) return;
    const writtenEnd = (ch.timing?.scoreStart ?? ch.beatStart) + (ch.timing?.scoreDuration ?? ch.durationBeats);
    const bar = Math.ceil(writtenEnd / 4);
    let filled = false;
    for (let b = ch.bar; b <= bar; ++b) if (fills.has(b)) filled = true;
    const phraseFill = filled && ch.bar === bar && plan?.bars[bar - 1].transition === 'phrase' && style !== 'pianosong';
    if (filled && !phraseFill) return;
    // On a small fill a connected grip can decay under beat four, then lift
    // before 4&. The written release and grace flags still take precedence.
    const gateAvoid = phraseFill ? (avoid & ~(1 << 12)) | (1 << 14) : avoid;
    const next = chords[i+1], end = tick(next?.timing?.gridStart ?? writtenEnd);
    const start = tick(ch.timing?.compGridStart ?? ch.beatStart);
    const arrival = next && byChord.get(next.id);
    let targets = 0;
    const delay = arrival?.length ? tick(arrival[0].startBeat) - end : Infinity;
    // In the 16th-note R&B pocket one inner finger can bridge a brief offbeat block delay
    // without disturbing wide open-downbeat ghost patterns (e.g. PT-04C).
    let arrivalBlockCount = 0, firstMs = arrival?.[0]?.rollOffsetMs ?? 0;
    if (arrival?.length) {
      const headTick = tick(arrival[0].startBeat);
      for (const n of arrival) {
        if (tick(n.startBeat) > headTick + 36) break;
        firstMs = Math.min(firstMs, n.rollOffsetMs ?? 0);
        arrivalBlockCount++;
      }
    }
    const latePocket = !!next && config.groove === 'rnb' && delay > 72 && delay <= 180 &&
      arrivalBlockCount >= 2 &&
      !fills.has(next.bar) && !next.directive?.bridgeBar && next.directive?.drum !== 'fill_in';
    if (next && arrival?.length && (delay <= 72 || latePocket)) {
      for (const n of arrival) {
        if (tick(n.startBeat) > tick(arrival[0].startBeat) + 36) break;
        if (tick(n.startBeat) - tick(arrival[0].startBeat) +
            ((n.rollOffsetMs ?? 0) - firstMs) * config.tempoBpm * 480 / 60000 > 35) continue;
        const relative = (n.midi - next.rootPc + 12) % 12;
        if (n.midi >= 48 && n.midi <= 69 && next.intervals.some(iv => iv % 12 === relative))
          targets |= 1 << (n.midi-48);
      }
    }
    // Gating can follow the style on any grip. A new attack needs permission
    // from the pattern in the bar that owns the end of this chord.
    const scheduled = plan?.bars[bar - 1];
    const texture = ch.compTexture ?? config.auditionTexture;
    const tier = scheduled ? scheduled.comp.density & 3 :
      ch.directive?.tier ?? (texture === 'groove_pulse' ? 0 : texture === 'groove_flow' ? 2 : 1);
    const allowPassing = scheduled ? scheduled.comp.allowPassing : config.textureComplexity !== 'simple';
    const connect = !phraseFill && allowPassing && next && ch.symbol !== next.symbol && end - start >= 3 * MIDI_PPQN &&
      !next.directive?.hold && !next.directive?.entry && next.directive?.drum !== 'drum_drop' &&
      (connectedStyle || (!ch.directive || ['groove','drive'].includes(ch.directive.drum)));
    const solo = drumsEnabled && style === 'boombap'
      ? (scheduled?.kickGrid ?? regularKickGrid(kit, bar - 1, config.textureComplexity === 'simple', ch.directive?.drum)).solo : 0;
    setCompChord(module, 0, ch, config.keyRootPc, Number(minor), !next, plan?.slots[i].avoidMask);
    const scale = ch.chordScaleIntervals ? afeRotateMask12(ch.chordScaleIntervals, ch.rootPc)
      : resolveChordKbContract(ch, config.keyRootPc, minor).chordScaleMask;
    const target = module.play_phrase(keys.length, groove.cIndex, tier, bar, end, config.afeNarrow ? 60 : 69,
      scale & ~bassAvoid, targets, gateAvoid, solo,
      Number(connectedStyle), Number(!!connect));
    if (target >= 0 && latePocket && next && arrival) {
      passing.push({ id: 'arrival-' + i, chordId: next.id, hand: 'RH', midi: target,
        velocity: Math.max(1, arrival[0].velocity-12), startBeat: end / MIDI_PPQN,
        durationBeats: (delay-24) / MIDI_PPQN });
    }
  }

  // The voiced preview supplies the actual arrival even at a block boundary.
  // Only the owning block may articulate or publish that chord.
  return function phraseBlock(notes: PianoNoteEvent[], firstSlot: number, endSlot: number,
    bass: readonly { chordId: string, midi: number }[]) {
    passing = [];
    const bassAvoid = new Map<string, number>();
    for (const b of bass) bassAvoid.set(b.chordId, (bassAvoid.get(b.chordId) ?? 0) | (1 << ((b.midi + 1) % 12)));
    const byChord = new Map<string, PianoNoteEvent[]>();
    for (const note of notes) {
      if (locked && note.startBeat % 4 >= 3 && fills.has(Math.floor(note.startBeat / 4) + 1)) {
        note.velocity = 0;
        continue;
      }
      const keys = byChord.get(note.chordId);
      if (keys) keys.push(note);
      else byChord.set(note.chordId, [note]);
    }
    for (let i = firstSlot; i < endSlot; ++i) phraseSlot(i, byChord, bassAvoid.get(chords[i].id) ?? 0);
    const nextId = chords[endSlot]?.id;
    return { notes: finishCompGestures(notes, nextId), passing };
  };
}

export function articulateComp(notes: PianoNoteEvent[], chords: ChordEvent[], config: GeneratorConfig,
  fills: ReadonlySet<number>, minor: boolean, bass: readonly { chordId: string, midi: number }[] = [],
  plan?: ArrangementPlan) {
  const phrase = createCompPhraser(chords, config, fills, minor, plan);
  const result = phrase(notes, 0, chords.length, bass);
  const passingStarts = new Map<string, number>();
  for (const n of result.passing) {
    if (n.articulation === 'passing' && !passingStarts.has(n.chordId)) passingStarts.set(n.chordId, n.startBeat);
  }
  return { notes: result.notes.concat(result.passing), passingStarts };
}
