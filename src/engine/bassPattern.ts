import { getGrooveDrumKit, maskToStepBeats, regularKickGrid } from './corpus100';
import type { DrumKitVariantIndex, GrooveModeId } from './types';

export type BassDegree = 'root' | 'third' | 'fifth' | 'strong_eighth'
  | 'chromatic' | 'approach' | 'pedal';

export interface BassStroke {
  beat: number;
  degree: BassDegree;
  gate: number;
  accent: number;
  chance: number;
}

// One written chord, up to a bar. Long chords repeat the groove on the next downbeat.
export function bassPattern(groove: GrooveModeId, beats: number): BassStroke[] {
  const notes: BassStroke[] = [];
  function add(beat: number, degree: BassDegree, gate: number, accent: number, chance = 1) {
    notes.push({ beat, degree, gate, accent, chance });
  }
  switch (groove) {
    case 'jazz':
      for (let b = 0; b < Math.max(1, Math.floor(beats)); b++) {
        const degree = b === 0 ? 'root' : b === Math.floor(beats) - 1 ? 'chromatic' : b === 1 ? 'third' : 'fifth';
        add(b, degree, 0.9, b === 0 ? 8 : degree === 'third' ? -4 : -2);
      }
      break;
    case 'jazz_bossa':
      // AFE GK-03 is a 62%-swung Jazz 2-Feel Brush Trio (Bill Evans / Ahmad Jamal):
      // keep the open 1 & 3 two-feel pulse, adding a gentle Beat-4 walking pickup into changes.
      if (beats >= 4) {
        add(0, 'root', 1.85, 5);
        add(2, 'fifth', 1.85, -4);
        add(3, 'approach', 0.85, -8, 0.65);
      } else {
        add(0, 'root', Math.max(0.5, beats - 0.12), 4);
        if (beats >= 3) add(2, 'approach', 0.85, -7, 0.65);
      }
      break;
    case 'boombap':
      if (beats >= 4) {
        add(0, 'root', 1.625, 6);
        add(1.75, 'fifth', 0.625, -8, 0.65);
        add(2.5, 'root', 1.125, 2);
        add(3.75, 'approach', 0.25, -12, 0.65);
      } else add(0, 'root', Math.max(0.5, beats - 0.1), 4);
      break;
    case 'lofi_halftime':
      if (beats >= 4) {
        add(0, 'root', 2.375, 6);
        add(2.5, 'root', 1.125, 0);
        add(3.5, 'approach', 0.45, -10, 0.45);
      } else add(0, 'root', Math.max(0.5, beats - 0.08), 4);
      break;
    case 'rnb':
      if (beats >= 4) {
        add(0, 'root', 1.375, 6);
        add(1.75, 'fifth', 0.55, -8);
        add(2.5, 'root', 1, 2);
        add(3.5, 'approach', 0.45, -8, 0.6);
      } else {
        add(0, 'root', Math.max(0.45, beats - 0.55), 4);
        if (beats >= 2) add(beats - 0.5, 'fifth', 0.45, -6);
      }
      break;
    case 'rnb_halftime':
      add(0, 'root', Math.min(2.375, beats - 0.08), 4);
      if (beats >= 4) {
        add(2.5, 'fifth', 0.90, -8);
        add(3.5, 'approach', 0.40, -12, 0.5);
      }
      break;
    case 'pop':
      for (let i = 0; i < beats * 2; i++) add(i / 2, 'strong_eighth', 0.4375, 0);
      break;
    case 'pop_16th_ballad':
      if (beats >= 4) {
        add(0, 'root', 2.35, 4);
        add(2.5, 'fifth', 0.90, -6);
        add(3.5, 'approach', 0.43, -10);
      } else add(0, 'root', Math.max(0.5, beats * 0.94), 4);
      break;
    default:
      add(0, 'pedal', Math.max(0.5, beats * 0.96), 0);
  }
  return notes;
}

// Kick-lock grooves use the kit's written bar even when a new chord enters mid-bar.
// The chord entrance supplies the inversion bass. Pickups have their own quiet slot.
export function kickBassPattern(groove: GrooveModeId, variant: DrumKitVariantIndex,
  startBeat: number, simple = false): BassStroke[] {
  const kit = getGrooveDrumKit(groove, variant);
  const recipe = bassPattern(groove, 4);
  const pickup = recipe[recipe.length - 1];
  const notes: BassStroke[] = [];
  const end = startBeat + 4;
  for (let bar = Math.floor(startBeat / 4); bar * 4 < end; bar++) {
    const { pulse: follow, solo } = regularKickGrid(kit, bar, simple);
    const anchors = maskToStepBeats(follow);
    let pickupBeat = pickup.beat;
    while (pickupBeat < 4 && ((follow | solo) & (1 << (pickupBeat * 4)))) {
      pickupBeat += 0.25;
    }
    for (let step = 0; step < 16; step++) {
      const local = step / 4;
      const beat = bar * 4 + local;
      if (beat < startBeat || beat >= end) continue;
      const anchor = anchors.indexOf(local);
      if (beat === startBeat || anchor >= 0) {
        // Three-hit bars answer the first root with a low chord tone. Two-hit bars hold roots.
        const answer = anchor === 1 && anchors.length >= 3 && beat !== startBeat;
        const source = answer ? recipe[1] : recipe[0];
        const degree = answer && groove === 'lofi_halftime' ? 'fifth' : source.degree;
        notes.push({ ...source, degree, beat: beat - startBeat, chance: 1,
          accent: beat === startBeat || local === 0 ? recipe[0].accent : answer ? (groove === 'rnb_halftime' ? -8 : -6) : 2 });
      } else if (local === pickupBeat) {
        notes.push({ ...pickup, beat: beat - startBeat });
      }
    }
  }
  for (let i = 0; i < notes.length; i++) {
    const gap = (notes[i + 1]?.beat ?? 4) - notes[i].beat;
    notes[i].gate = Math.min(notes[i].gate, gap - 0.0625);
  }
  return notes;
}

// Sparse/simple bass recipe ("简洁"): keeps Bass active in every band style while calming
// busy 4-feel / 8th-note / syncopated answers into grounded 2-feel & sustained root anchors.
export function bassPatternSimple(groove: GrooveModeId, beats: number): BassStroke[] {
  const notes: BassStroke[] = [];
  function add(beat: number, degree: BassDegree, gate: number, accent: number) {
    notes.push({ beat, degree, gate, accent, chance: 1 });
  }
  const sustain = Math.max(0.5, beats - 0.12);
  switch (groove) {
    case 'jazz':
    case 'jazz_bossa':
      add(0, 'root', beats >= 4 ? 1.85 : sustain, 4);
      if (beats >= 4) add(2, 'fifth', 1.85, -4);
      break;
    case 'boombap':
    case 'rnb':
      add(0, 'root', beats >= 4 ? 2.35 : sustain, 4);
      if (beats >= 4) add(2.5, 'root', 1.35, -2);
      break;
    case 'lofi_halftime':
    case 'rnb_halftime':
    case 'pop_16th_ballad':
      add(0, 'root', sustain, 2);
      break;
    case 'pop':
      add(0, 'root', beats >= 4 ? 1.85 : sustain, 4);
      if (beats >= 4) add(2, 'root', 1.85, -2);
      break;
    default:
      add(0, 'pedal', Math.max(0.5, beats * 0.96), 0);
  }
  return notes;
}

// Kick-locked sparse bass ("简洁"): retains Beat-1 entry root (plus at most one second-half
// kick-locked root on standard Boom Bap / R&B), omitting fifth answers and 16th pickups.
export function kickBassPatternSimple(groove: GrooveModeId, variant: DrumKitVariantIndex,
  startBeat: number): BassStroke[] {
  const full = kickBassPattern(groove, variant, startBeat, true);
  const halftime = groove === 'lofi_halftime' || groove === 'rnb_halftime' || groove === 'pop_16th_ballad';
  const kept: BassStroke[] = [];
  for (const s of full) {
    if (s.degree !== 'root') continue;
    if (kept.length === 0) {
      kept.push({ ...s, chance: 1, accent: 4 });
    } else if (!halftime && kept.length === 1 && s.beat >= 2.0) {
      kept.push({ ...s, chance: 1, accent: -2 });
    }
  }
  if (kept.length === 0 && full.length > 0) {
    kept.push({ ...full[0], degree: 'root', chance: 1, accent: 4 });
  }
  for (let i = 0; i < kept.length; i++) {
    const gap = (kept[i + 1]?.beat ?? 4) - kept[i].beat;
    kept[i].gate = Math.max(0.5, gap - 0.08);
  }
  return kept;
}
