import { CHORD_QUALITY_REGISTRY, stampHarmonyContractStickers } from '../src/engine/harmonyEngine';
import type { RuntimeTonalOpTag } from '../src/engine/tonalContext';
import { BorrowScope, type ChordEvent, type ChordQualityId } from '../src/engine/types';

// Explicit scores exercise the tonal contract independently of which cadences
// the section planner is allowed to insert. Roots and shifts are relative to home.
type Slot = [root: number, quality: ChordQualityId, shift?: number, op?: RuntimeTonalOpTag];
export function toward(relTarget: number, targetMinor: boolean, phase: 'prep_ii' | 'dom_v' | 'sub_v',
  targetOffset = phase === 'prep_ii' ? 2 : 1): RuntimeTonalOpTag {
  return { kind: 'tonicization', source: 'authored', relTarget, targetMinor, phase, targetOffset,
    chainLen: phase === 'prep_ii' ? 3 : 2 };
}

export function writtenScore(home: number, minor: boolean, slots: Slot[]) {
  const chords: ChordEvent[] = slots.map(([root, qualityId, shift, op], i) => {
    const rootPc = (home + root) % 12;
    const quality = CHORD_QUALITY_REGISTRY[qualityId];
    const dominant = op?.kind === 'tonicization' && op.phase !== 'prep_ii';
    return {
      id: 'written-' + i, cycleIndex: 0, cycleLabel: 'written', bar: 1 + Math.floor(i / 2),
      beatStart: i * 2, durationBeats: 2, qualityId, rootPc, bassPc: rootPc, intervals: [...quality.intervals],
      symbol: 'C Db D Eb E F Gb G Ab A Bb B'.split(' ')[rootPc] + quality.suffix,
      roman: '', functionLabel: '', category: dominant ? 'secondary_dominant' : 'diatonic',
      modalShiftSemitones: shift, borrowScope: shift ? BorrowScope.Phrase : BorrowScope.None,
      lhNotes: [], rhNotes: [],
    };
  });
  stampHarmonyContractStickers(chords, home, minor, true, slots.map(([, , modalShiftSemitones, tonalOp]) =>
    ({ modalShiftSemitones, tonalOp })));
  return chords;
}

// The ii is natural in the preceding phrase. Only V declares its destination.
export function acrossDomains(home: number, returnsHome: boolean) {
  return writtenScore(home, true, returnsHome
    ? [[2, 'm9', 2], [7, 'dom7b9', 0, toward(0, true, 'dom_v')], [0, 'm9']]
    : [[0, 'm9'], [5, 'full_dom13', 2, toward(10, false, 'dom_v')], [10, 'maj9', 2]]);
}
