import type { ArrangementPlan } from './arrangementPlan';
import { BorrowScope } from './types';
import type { BassNoteEvent, ChordEvent, DrumEvent, PadNoteEvent, SongPalette } from './types';
import { MIDI_PPQN } from './midiNotes';

// Bits describe parts produced by this workbench. Lead remains inactive until assigned by the host.
export const SECTION_VOICES = { bass: 1, comp: 2, pad: 4, lead: 8, drum: 16 } as const;
const ROLES = { intro: 'INTRO', A: 'VERSE', B: 'CHORUS', C: 'BRIDGE', outro: 'OUTRO' } as const;
type Cadence = 'open' | 'half' | 'authentic' | 'climax';
interface Phrase {
  sectionIndex: number;
  firstBar: number;
  lastBar: number;
  cadence: Cadence;
}

/** Bars are 1-based, inclusive. Section and slot indices are 0-based.
 * Slots index the finalized harmony array. No swing, pocket or pedal is included here. */
export function buildSectionPlan(palette: SongPalette, keyPc: number, plan: ArrangementPlan) {
  const chords = plan.slots.map(s => s.harmony);
  if (palette.sections.length > 14 || chords.length > 320) throw new RangeError('Arrangement exceeds section or slot capacity');
  const phrases: Phrase[] = [];
  const slots = plan.slots.map(({ harmony: ch, timing }) => ({
    sectionIndex: ch.cycleIndex,
    startTick: Math.round(timing.scoreStart * MIDI_PPQN),
    durationTicks: Math.round(timing.scoreDuration * MIDI_PPQN),
    gridTick: Math.round(timing.gridStart * MIDI_PPQN),
  }));
  let firstBar = 1, cursor = 0;
  const sections = palette.sections.map((s, index) => {
    const lastBar = firstBar + s.bars - 1;
    const firstSlot = cursor;
    const repriseOf = palette.sections.findIndex((prev, i) => i < index && prev.slotRef === s.slotRef && prev.template === s.template);
    let voiceMask: number = SECTION_VOICES.comp;
    for (let bar = firstBar; bar <= lastBar; ++bar) if (plan.bars[bar-1].audible) voiceMask |= SECTION_VOICES.drum;
    for (let bar = firstBar; bar <= lastBar; bar += 4) {
      const end = Math.min(bar + 3, lastBar);
      while (cursor < chords.length && chords[cursor].bar <= end) {
        if (plan.slots[cursor].bass) voiceMask |= SECTION_VOICES.bass;
        if (plan.bars[chords[cursor].bar-1].pad.tier) voiceMask |= SECTION_VOICES.pad;
        ++cursor;
      }
      const tail = chords[cursor - 1];
      const cadence = s.slotRef === 'B' && end === lastBar ? 'climax'
        : tail.tsdFunction === 'D' ? 'half'
        : tail.rootPc === tail.tonalDomainPc && chords[cursor - 2]?.tsdFunction === 'D' ? 'authentic' : 'open';
      phrases.push({ sectionIndex: index, firstBar: bar, lastBar: end, cadence });
    }
    const section = { index, role: ROLES[s.slotRef], repriseOf, firstBar, lastBar, firstSlot,
      slotCount: cursor - firstSlot, voiceMask, peakTier: Math.max(...s.directives.map(d => d.tier)),
      energy: s.energy, seam: s.seam };
    firstBar = lastBar + 1;
    return section;
  });
  const modulation = palette.sections.map((s, i) => {
    const shift = s.modalShiftSemitones ?? 0;
    const { firstSlot, slotCount } = sections[i];
    let firstShiftedSlot = -1; // absolute score index, includes any M1 pickup
    for (let j = firstSlot; shift && j < firstSlot + slotCount; ++j) {
      if (chords[j].modalShiftSemitones === shift) { firstShiftedSlot = j; break; }
    }
    return { borrowScope: s.borrowScope ?? BorrowScope.None, shift, firstShiftedSlot, targetPc: (keyPc + shift) % 12, minor: palette.isMinor, continued: !!s.modalSustainFromPrev };
  });
  // L4 reuses the timing, phrase and modulation tables. Only the played
  // section records (with their own voice masks) are copied below.
  for (const rows of [sections, modulation, phrases, slots]) {
    rows.forEach(Object.freeze);
    Object.freeze(rows);
  }
  return Object.freeze({ ppqn: MIDI_PPQN, sections, modulation, phrases, slots });
}

// The existing host-facing mask describes actual events. A planned part can
// legitimately be silent (e.g. the PAD solver finds no safe voicing).
export function playedSectionPlan(plan: ReturnType<typeof buildSectionPlan>, chords: ChordEvent[],
  bass: BassNoteEvent[], drums: DrumEvent[], pad: PadNoteEvent[]) {
  const bassIds = new Set(bass.map(n => n.chordId));
  const padIds = new Set(pad.map(n => n.chordId));
  const drumBars = new Set(drums.map(n => n.bar));
  const sections = plan.sections.map(section => {
    let voiceMask: number = SECTION_VOICES.comp;
    for (let b = section.firstBar; b <= section.lastBar; ++b) if (drumBars.has(b)) voiceMask |= SECTION_VOICES.drum;
    for (let i = section.firstSlot; i < section.firstSlot + section.slotCount; ++i) {
      if (bassIds.has(chords[i].id)) voiceMask |= SECTION_VOICES.bass;
      if (padIds.has(chords[i].id)) voiceMask |= SECTION_VOICES.pad;
    }
    return { ...section, voiceMask };
  });
  return { ...plan, sections };
}
