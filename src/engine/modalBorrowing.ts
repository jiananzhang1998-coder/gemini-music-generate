import { BorrowScope, type ChordEvent } from './types';

export const BORROW_LABEL = {
  [BorrowScope.None]: '无借用',
  [BorrowScope.Local]: 'M2.1 局部借用',
  [BorrowScope.Phrase]: 'M2.2 乐句借用',
  [BorrowScope.Section]: 'M2.3 段落借用',
} as const;

// Count the module that wrote each slot once. A domain can also contain
// M1/M3 overlays, which carry the scope but belong to their own modules.
export function countBorrowedSlots(chords: readonly ChordEvent[]) {
  let local = 0, phrase = 0, section = 0;
  for (const ch of chords) {
    if (ch.step2Module !== 'M2_borrow') continue;
    if (ch.borrowScope === BorrowScope.Phrase) ++phrase;
    else if (ch.borrowScope === BorrowScope.Section) ++section;
    else ++local;
  }
  return {
    step2BorrowCount: local + phrase + section,
    step2LocalBorrowCount: local,
    step2PhraseBorrowCount: phrase,
    step2SectionBorrowCount: section,
    step2ModalShiftCount: phrase + section,
  };
}

// Same source modes for local substitutions and longer phrases. A zero weight
// permits the local idiom only. Local ids refer to the M2.1 borrow planner kinds.
export const BORROW_MODES = [
  [
    { mode: 'Aeolian', shift: 3, weight: 50, local: [1, 2, 3, 5, 6, 7, 8, 9, 10] },
    { mode: 'Mixolydian', shift: 5, weight: 30, local: [4] },
    { mode: 'Phrygian', shift: 8, weight: 20, local: [] },
  ],
  [
    { mode: 'Subdominant', shift: 5, weight: 45, local: [] },
    { mode: 'Ionian', shift: 9, weight: 40, local: [16, 17] },
    { mode: 'Mixolydian', shift: 2, weight: 15, local: [] },
    { mode: 'Dorian', shift: 0, weight: 0, local: [11, 15] },
    { mode: 'Phrygian', shift: 0, weight: 0, local: [13] },
  ],
];

export function selectDomainShift(minor: boolean, roll: number) {
  let cutoff = 0;
  for (const row of BORROW_MODES[+minor]) {
    cutoff += row.weight;
    if (roll * 100 < cutoff) return row.shift;
  }
  return 0;
}

// Index zero means no local substitution. A nonzero id locks the phrase
// to one source mode, including when both local substitutions are available.
export const LOCAL_BORROW_MODE = BORROW_MODES.map(rows =>
  Array.from({ length: 18 }, (_, k) => 1 + rows.findIndex(row => row.local.includes(k))));

// Fraction of already colored song sections open to an additional M1 gesture,
// in 256ths. Order: Lo-Fi, Jazz, R&B, Pop, PianoSong.
export const OVERLAY_LIMIT = [64, 256, 208, 144, 208] as const;

// First-pass (A1/B1) probability gates in 256ths for recurring sections, leaving
// canvas room for reprises (A2/B2) to inherit and complement without muddiness.
// Order: Lo-Fi, Jazz, R&B, Pop, PianoSong.
export const FIRST_PASS_CLEAN_LIMIT = [90, 166, 128, 128, 128] as const;
export const FIRST_PASS_SEMI_LIMIT = 64;
export const FIRST_PASS_TON_PREF = [128, 166, 140, 140, 128] as const;
