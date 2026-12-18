import {
  hasDominant7Intervals, hasDom7SusIntervals, hasIntervalMod12, isMinorQualityIntervals,
} from './harmonyIntervals';
import { LOCAL_BORROW_MODE } from './modalBorrowing';
import type { ChordCategory, ChordQualityId } from './types';

/**
 * M2 Borrowing Planner (1:1 bit-exact mirror of gnuC17Borrow.ts):
 * - M2.2 / M2.3 Domain Shift: Bridge-only (never A2), boundary-scored with common-tone
 *   & dominant-resolution gates, stepwise-bass keepBar1 protection, and authentic shift tables
 *   (Major: +3/+5/+8; Minor: +5/+9/+2[Jazz-only], removing dissonant +4 Lydian).
 * - M2.1 Local Borrowing: Candidate-generating voice-leading scorer across authentic idioms
 *   (including Lo-Fi 2-bar backdoor iv9|bVII13, Pop/Piano epic bVI|bVII, Mixolydian bVIIadd9,
 *   chromatic bIIImaj9, minor Dorian IV/i6(9), Neapolitan bIImaj7#11, Picardy Imaj9; zero fake bVImaj9#11).
 * Uses pure integer bit-mix hashing (zero bare double) for deterministic ESP32-S3 C17 parity.
 */

export interface BorrowChordSummary {
  relRoot: number;
  relBass: number;
  qualityId: ChordQualityId;
  intervals: readonly number[];
  category: ChordCategory;
  durationHalfBeats: number;
}

export interface DomainShiftInput {
  style: number; // 0=boombap, 1=jazz, 2=rnb, 3=pop, 4=pianosong
  isMinor: boolean;
  seed: number;
  bridgeBars: number;
  bridgeAxisTier: 0 | 1 | 2;
  hasStepwiseBass: boolean;
  prevTail: BorrowChordSummary;
  bridgeHead: BorrowChordSummary;
  bridgeSecond: BorrowChordSummary | null;
  bridgeBar4: BorrowChordSummary | null;
  bridgeBar5: BorrowChordSummary | null;
  bridgeTail: BorrowChordSummary;
  nextHead: BorrowChordSummary;
  /** A written V at a tritone from the arrival is only valid as a two-beat
   * approach to a verified new dominant. M3 supplies that actual exit. */
  pivot?: { shift: number; root: number; bass: number; intervals: readonly number[] };
}

export interface DomainShiftDecision {
  shift: number;
  phraseCut: boolean;
  keepBar1: boolean;
}

export const BORROW_KIND = {
  NONE: 0,
  BACKDOOR_2BAR: 1,
  IV_IV_SPLIT: 2,
  SINGLE_II_HDIM: 3,
  MIXOLYDIAN_BVII: 4,
  CLEAN_BVI: 5,
  MINOR_II_V_2BAR: 7,
  EPIC_2BAR: 8,
  CHROMATIC_BIII: 9,
  IV_TO_IV_FULL: 10,
  DORIAN_IV: 11,
  NEAPOLITAN_BII: 13,
  DORIAN_TONIC_I69: 15,
  PARALLEL_IV_MAJ: 16,
  PICARDY_I_MAJ: 17,
} as const;

// A pair is scored and written from the same two endpoints. Each chord has its root in the bass.
export const BORROW_PAIRS = {
  [BORROW_KIND.BACKDOOR_2BAR]: { headRoot: 5, headQuality: 'm9', tailRoot: 10, tailQuality: 'full_dom13', jazzTail: 'dom9_sh11' },
  [BORROW_KIND.MINOR_II_V_2BAR]: { headRoot: 2, headQuality: 'm7b5', tailRoot: 7, tailQuality: 'dom7b9', jazzTail: 'h44_alt' },
  [BORROW_KIND.EPIC_2BAR]: { headRoot: 8, headQuality: 'maj9', tailRoot: 10, tailQuality: 'add9', jazzTail: 'add9' },
} as const;

interface BorrowSpan {
  headRoot: number;
  headBass: number;
  headQuality: ChordQualityId;
  tailRoot: number;
  tailQuality: ChordQualityId;
}

export function borrowPair(kind: keyof typeof BORROW_PAIRS, style: number): BorrowSpan {
  const { headRoot, headQuality, tailRoot, tailQuality, jazzTail } = BORROW_PAIRS[kind];
  return { headRoot, headBass: headRoot, headQuality, tailRoot, tailQuality: style === 1 ? jazzTail : tailQuality };
}

function singleChord(root: number, quality: ChordQualityId): BorrowSpan {
  return { headRoot: root, headBass: root, headQuality: quality, tailRoot: root, tailQuality: quality };
}

export interface LocalBorrowSlotInfo {
  relRoot: number;
  relBass: number;
  qualityId: ChordQualityId;
  intervals: readonly number[];
  category: ChordCategory;
  durationHalfBeats: number;
  beatEndHalf: number;
  cleanZone: number; // 0=CLEAN
  protectedTarget: boolean;
  isPhraseStart: boolean;
  isCadenceLanding: boolean;
}

export interface LocalBorrowInput {
  slots: readonly LocalBorrowSlotInfo[];
  style: number;
  isMinor: boolean;
  seed: number;
  borrowBudget: number;
  hasSeamOverride: boolean;
  isBuildupSeam: boolean;
  seamLastBarHalf: number;
  seamNextRoot: number; // -1 if none
  intervalsOf: (q: ChordQualityId) => readonly number[];
}

export interface LocalBorrowPick {
  idx: number;
  kind: number;
  useAltVariant: boolean; // deterministic bit for minor style sub-choice (e.g. iv6/9 vs iv9 in Lo-Fi)
}

const pc12 = (n: number): number => ((n % 12) + 12) % 12;

const pcDist = (a: number, b: number): number => {
  const d = pc12(a - b);
  return d > 6 ? 12 - d : d;
};

function chordPcMask(root: number, ivs: readonly number[]): number {
  let m = 0;
  for (let i = 0; i < ivs.length; i++) m |= 1 << pc12(root + ivs[i]);
  return m & 0xfff;
}

function rotMask12(mask: number, shift: number): number {
  const s = pc12(shift);
  return ((mask << s) | (mask >>> (12 - s))) & 0xfff;
}

function popcount12(mask: number): number {
  let x = mask & 0xfff;
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

function commonCount(rootA: number, ivsA: readonly number[], rootB: number, ivsB: readonly number[], cap = 4): number {
  const c = popcount12(chordPcMask(rootA, ivsA) & chordPcMask(rootB, ivsB));
  return c > cap ? cap : c;
}

function mixHash32(a: number, b: number, c: number): number {
  let h = (a ^ Math.imul(b, 0x9e3779b9) ^ Math.imul(c, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x27d4eb2d) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

function localDraw(seed: number, idx: number, kind: number, style: number, isMinor: boolean): number {
  return mixHash32(seed >>> 0, idx * 31 + kind, style * 17 + (isMinor ? 1 : 0));
}

const useAltVariant = (h: number): boolean => ((h >>> 24) & 1) === 1;

// An IV already occupies the preceding slot. The replacement for V may itself
// contain both backdoor chords, without consuming the preceding slot.
function afterIV(style: number, seed: number, idx: number): BorrowSpan {
  if (style === 2) return borrowPair(BORROW_KIND.BACKDOOR_2BAR, style);
  const use69 = style === 4 || (style === 0 && useAltVariant(localDraw(seed, idx, BORROW_KIND.IV_TO_IV_FULL, style, false)));
  return singleChord(5, use69 ? 'm6_9' : 'm9');
}

const DOMAIN_PROB_256 = [0, 108, 115, 115, 141] as const; // 0%, 42.2%, 44.9%, 44.9%, 55.1%

const DOMAIN_SHIFT_TABLE = [
  // Major: bIII (Aeolian +3), IV (Mixolydian bridge +5), bVI (chromatic mediant +8, gated)
  [
    { shift: 3, base: 12 },
    { shift: 5, base: 10 },
    { shift: 8, base: 7 },
  ],
  // Minor: iv (Subdominant bridge +5), parallel-major relative minor (Ionian +9, gated), ii (+2 Jazz-only)
  [
    { shift: 5, base: 12 },
    { shift: 9, base: 10 },
    { shift: 2, base: 6 },
  ],
] as const;

export function chooseDomainShift(input: DomainShiftInput): DomainShiftDecision {
  const none: DomainShiftDecision = { shift: 0, phraseCut: false, keepBar1: false };
  if (input.style <= 0 || input.style > 4 || input.bridgeAxisTier >= 2) return none;

  const h0 = mixHash32(input.seed >>> 0, 0x4d344943, input.isMinor ? 1 : 0);
  if ((h0 >>> 24) >= DOMAIN_PROB_256[input.style]) return none;

  const { prevTail, bridgeHead, bridgeSecond, bridgeBar4, bridgeBar5 } = input;
  // A phrase must stand on its actual bar 4 -> 5 boundary before M1 ever sees it.
  if (
    input.bridgeBars === 8 && input.bridgeAxisTier === 0 && !input.hasStepwiseBass &&
    bridgeBar4 && bridgeBar5 && ((h0 >>> 16) & 0xff) < 77
  ) {
    const phrase = scoreDomainShifts(input, bridgeBar4, bridgeBar5, true, false);
    if (phrase.shift) return phrase;
  }

  const keepBar1 =
    !input.hasStepwiseBass &&
    bridgeSecond !== null &&
    bridgeHead.relRoot === 0 &&
    bridgeHead.relBass === 0 &&
    bridgeHead.category === 'diatonic' &&
    !hasDominant7Intervals(bridgeHead.intervals);

  return keepBar1
    ? scoreDomainShifts(input, bridgeHead, bridgeSecond, false, true)
    : scoreDomainShifts(input, prevTail, bridgeHead, false, false);
}

function scoreDomainShifts(
  input: DomainShiftInput, from: BorrowChordSummary, to: BorrowChordSummary,
  phraseCut: boolean, keepBar1: boolean
): DomainShiftDecision {
  const { bridgeTail, nextHead } = input;
  const fromMask = chordPcMask(from.relRoot, from.intervals);
  const headMask = chordPcMask(to.relRoot, to.intervals);
  const tailMask = chordPcMask(bridgeTail.relRoot, bridgeTail.intervals);
  const nextMask = chordPcMask(nextHead.relRoot, nextHead.intervals);
  const prevIsDom = hasDominant7Intervals(from.intervals) || hasDom7SusIntervals(from.intervals);
  const tailIsDom = hasDominant7Intervals(bridgeTail.intervals) || hasDom7SusIntervals(bridgeTail.intervals);
  const tailIsSus = hasDom7SusIntervals(bridgeTail.intervals);
  const nextIsMin = isMinorQualityIntervals(nextHead.intervals);

  const table = DOMAIN_SHIFT_TABLE[input.isMinor ? 1 : 0];
  let bestShift = 0;
  let bestScore = -9999;

  for (let i = 0; i < table.length; i++) {
    const { shift: s, base } = table[i];
    if (input.isMinor && s === 2 && input.style !== 1) continue; // +2 minor is Jazz-only

    const toRoot = pc12(to.relRoot + s);
    const toBass = pc12(to.relBass + s);
    const toMask = rotMask12(headMask, s);

    const entryCommon = Math.min(4, popcount12(fromMask & toMask));
    const entryGap = pcDist(from.relBass, toBass);

    // Entry gates: block raw tritone bass slams and unpivoted chromatic mediants (+8/+9)
    if (entryGap === 6 || (phraseCut && entryCommon < 2)) continue;
    const isDistant = (!input.isMinor && s === 8) || (input.isMinor && s === 9);
    if (isDistant && entryCommon < 2 && !(entryGap <= 2 && entryCommon >= 1)) continue;

    let entryDomBonus = 0;
    if (!keepBar1 && prevIsDom) {
      const entryChange = pc12(toRoot - from.relRoot);
      if (entryChange === 5) entryDomBonus = 6;
      else if (entryChange === 11 || (entryChange === 2 && !isMinorQualityIntervals(to.intervals))) entryDomBonus = 3;
      else if (entryCommon === 0 && entryGap > 2) continue;
    }

    // Score the chord that leads into the home section. A reserved V/X has
    // already passed the two-leg voice-leading check, and is in home coordinates.
    const pivot = input.pivot?.shift === s ? input.pivot : undefined;
    const exitRoot = pivot?.root ?? pc12(bridgeTail.relRoot + s);
    const exitBass = pivot?.bass ?? pc12(bridgeTail.relBass + s);
    const exitMask = pivot ? chordPcMask(exitRoot, pivot.intervals) : rotMask12(tailMask, s);
    const exitCommon = Math.min(4, popcount12(exitMask & nextMask));
    const exitGap = pcDist(exitBass, nextHead.relBass);
    const exitChange = pc12(nextHead.relRoot - exitRoot);

    let exitDomBonus = 0;
    if (tailIsDom) {
      if (exitGap === 6) continue; // zero tritone orphan dominant exits!
      if (exitChange === 5) {
        exitDomBonus = 8; // shifted V resolves down a 5th into home nextHead!
      } else if (exitChange === 11 || (exitChange === 2 && !nextIsMin)) {
        exitDomBonus = 5; // tritone sub or backdoor resolution!
      } else if (exitGap === 0) {
        if (exitCommon >= 2 && tailIsSus) exitDomBonus = 4; // clean sus pedal (e.g. C7sus4 -> Cm9)
        else continue; // block raw C7 -> Cmaj9 clash
      } else if (exitCommon >= 2) {
        exitDomBonus = 1;
      } else if (exitGap <= 2 && exitCommon >= 1) {
        exitDomBonus = 0;
      } else {
        continue; // block orphan dominant slamming into unrelated home chord
      }
    }

    const jitter = mixHash32(input.seed >>> 0, s, 0x62726964) >>> 29; // 0..7
    const score =
      base +
      entryCommon * 3 +
      exitCommon * 3 +
      (entryGap <= 2 ? 3 : 0) +
      (exitGap <= 2 ? 3 : 0) -
      (exitGap === 6 ? 6 : 0) +
      entryDomBonus +
      exitDomBonus +
      jitter;

    if (score > bestScore || (score === bestScore && input.pivot?.shift === bestShift && !pivot)) {
      bestScore = score;
      bestShift = s;
    }
  }

  return { shift: bestShift, phraseCut: bestShift !== 0 && phraseCut, keepBar1: bestShift !== 0 && keepBar1 };
}

interface LocalCand {
  idx: number;
  kind: number;
  score: number;
  useAlt: boolean;
}

// First choose where to write. At that window, let equivalent gestures
// compete without disturbing its length, source mode or protected neighbour.
// One shared entry tone is worth 3 points. Four such steps span a tier.
export const BORROW_WEIGHT_BY_GAP = [16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4] as const;

function drawLocalGesture(cands: LocalCand[], first: number, modes: readonly number[], seed: number) {
  const best = cands[first];
  const pair = best.kind in BORROW_PAIRS;
  // The low nibble breaks ties between locations, never between idioms.
  const high = best.score >>> 4;
  let winner = best;
  let total: number = BORROW_WEIGHT_BY_GAP[0];
  // Weighted reservoir sampling, independent of the ranking and voicing draw.
  for (let i = first + 1; i < cands.length; i++) {
    const c = cands[i];
    const gap = high - (c.score >>> 4);
    if (gap >= BORROW_WEIGHT_BY_GAP.length) break;
    if (c.idx !== best.idx || modes[c.kind] !== modes[best.kind] ||
        (c.kind in BORROW_PAIRS) !== pair ||
        (c.kind === BORROW_KIND.IV_TO_IV_FULL) !== (best.kind === BORROW_KIND.IV_TO_IV_FULL)) continue;
    const weight = BORROW_WEIGHT_BY_GAP[gap];
    total += weight;
    if (mixHash32(seed, c.kind, 0x4d324452) % total < weight) winner = c;
  }
  return winner;
}

function sortLocalCandsDesc(cands: LocalCand[]): void {
  for (let i = 1; i < cands.length; i++) {
    const cur = cands[i];
    let j = i - 1;
    while (
      j >= 0 &&
      (cands[j].score < cur.score ||
        (cands[j].score === cur.score &&
          (cands[j].idx > cur.idx || (cands[j].idx === cur.idx && cands[j].kind > cur.kind))))
    ) {
      cands[j + 1] = cands[j];
      j--;
    }
    cands[j + 1] = cur;
  }
}

export function planLocalBorrows(input: LocalBorrowInput): LocalBorrowPick[] {
  const { slots, style, isMinor, seed, borrowBudget, hasSeamOverride, isBuildupSeam, seamLastBarHalf, seamNextRoot, intervalsOf } = input;
  const n = slots.length;
  if (n === 0 || borrowBudget <= 0) return [];

  const cands: LocalCand[] = [];

  const pushCand = (
    idx: number,
    kind: number,
    merit: number,
    span: BorrowSpan,
    prevSlot: LocalBorrowSlotInfo | null,
    nextSlot: LocalBorrowSlotInfo
  ) => {
    if (merit <= 0) return;
    const { headRoot, headQuality, tailRoot, tailQuality } = span;
    let score = merit;
    if (prevSlot) {
      const gapIn = pcDist(prevSlot.relBass, span.headBass);
      if (gapIn === 6 && style !== 1) return; // avoid non-Jazz tritone bass jump into borrowed chord
      score += commonCount(prevSlot.relRoot, prevSlot.intervals, headRoot, intervalsOf(headQuality), 3) * 3;
      if (gapIn <= 2) score += 3;
      else if (gapIn === 6) score -= 4;
    }
    const gapOut = pcDist(tailRoot, nextSlot.relBass);
    score += commonCount(tailRoot, intervalsOf(tailQuality), nextSlot.relRoot, nextSlot.intervals, 3) * 2;
    if (gapOut <= 2) score += 2;
    if (kind in BORROW_PAIRS) score += 2;

    const h = localDraw(seed, idx, kind, style, isMinor);
    const jitter = h >>> 28; // rank equal-scoring windows deterministically
    const useAlt = useAltVariant(h);
    cands.push({ idx, kind, score: score * 16 + jitter, useAlt });
  };

  const pushPair = (idx: number, kind: keyof typeof BORROW_PAIRS, merit: number, nextSlot: LocalBorrowSlotInfo) =>
    pushCand(idx, kind, merit, borrowPair(kind, style), slots[idx - 2] ?? null, nextSlot);

  for (let i = 0; i < n; i++) {
    const cur = slots[i];
    if (cur.cleanZone !== 0 || cur.category !== 'diatonic' || cur.protectedTarget) continue;
    if (hasSeamOverride && cur.beatEndHalf > seamLastBarHalf && n > 3) continue;
    if (isBuildupSeam && cur.beatEndHalf >= seamLastBarHalf) continue;

    const nextSlot = i + 1 < n ? slots[i + 1] : slots[0];
    const nextRelRoot = i + 1 === n && seamNextRoot >= 0 ? seamNextRoot : nextSlot.relRoot;
    const prevSlot = i > 0 ? slots[i - 1] : null;
    const durH = cur.durationHalfBeats;
    const keepDownbeat = cur.isPhraseStart || cur.isCadenceLanding;

    if (!isMinor) {
      const prevCleanPair =
        prevSlot !== null &&
        prevSlot.durationHalfBeats >= 8 &&
        prevSlot.category === 'diatonic' &&
        prevSlot.cleanZone === 0 &&
        !prevSlot.protectedTarget &&
        !prevSlot.isCadenceLanding;

      // 1. 2-bar Backdoor (iv9 | bVII13 or bVII9#11 -> I): Jazz, R&B, AND Lo-Fi (3A!)
      if (
        !keepDownbeat &&
        cur.relRoot === 7 &&
        nextRelRoot === 0 &&
        durH >= 8 &&
        prevCleanPair &&
        prevSlot!.relRoot === 2 &&
        (style === 0 || style === 1 || style === 2)
      ) {
        const merit = style === 2 ? 34 : style === 0 ? 32 : 30;
        pushPair(i, BORROW_KIND.BACKDOOR_2BAR, merit, nextSlot);
      }

      // 2. 2-bar Minor ii-V (iiø7 | V7(b9)/V7alt -> I): PianoSong & Jazz
      if (
        !keepDownbeat &&
        cur.relRoot === 7 &&
        nextRelRoot === 0 &&
        durH >= 8 &&
        prevCleanPair &&
        prevSlot!.relRoot === 2 &&
        (style === 1 || style === 4)
      ) {
        const merit = style === 4 ? 37 : 30;
        pushPair(i, BORROW_KIND.MINOR_II_V_2BAR, merit, nextSlot);
      }

      // 3. 2-bar Epic Aeolian (bVImaj9 | bVIIadd9 -> I): Pop & PianoSong
      if (
        !keepDownbeat &&
        cur.relRoot === 7 &&
        nextRelRoot === 0 &&
        durH >= 8 &&
        prevCleanPair &&
        (prevSlot!.relRoot === 2 || prevSlot!.relRoot === 5) &&
        (style === 3 || style === 4)
      ) {
        const merit = style === 3 ? 32 : 30;
        pushPair(i, BORROW_KIND.EPIC_2BAR, merit, nextSlot);
      }

      // 4. Jazz keeps the written V. Only R&B can put both backdoor chords in its place.
      if (
        style !== 1 && !keepDownbeat &&
        prevSlot !== null &&
        prevSlot.relRoot === 5 &&
        cur.relRoot === 7 &&
        nextRelRoot === 0 &&
        durH >= 8
      ) {
        const merit = style >= 3 ? 31 : style === 0 ? 30 : 28;
        pushCand(i, BORROW_KIND.IV_TO_IV_FULL, merit, afterIV(style, seed, i), prevSlot, nextSlot);
      }

      // 5. Direct IV(2b) -> iv(2b) -> I sigh split
      if (i > 0 && cur.relRoot === 5 && nextRelRoot === 0 && durH >= 8) {
        const merit = style === 4 ? 31 : style === 3 ? 29 : 27;
        pushCand(i, BORROW_KIND.IV_IV_SPLIT, merit, {
          headRoot: cur.relRoot, headBass: cur.relBass, headQuality: cur.qualityId,
          tailRoot: 5, tailQuality: style === 4 || style === 1 ? 'm6_9' : 'm9',
        }, prevSlot, nextSlot);
      }

      // 6. Mixolydian bVIIadd9 -> I (Pop, Lo-Fi, PianoSong, R&B)
      if (
        !keepDownbeat &&
        i > 0 &&
        cur.relRoot === 7 &&
        nextRelRoot === 0 &&
        durH >= 8 &&
        style !== 1
      ) {
        const merit = style === 3 ? 30 : style === 0 ? 28 : style === 4 ? 26 : 24;
        pushCand(i, BORROW_KIND.MIXOLYDIAN_BVII, merit, singleChord(10, 'add9'), prevSlot, nextSlot);
      }

      // 7. Single ii -> iiø7 before V (when V has no nat-9 clash)
      if (
        !keepDownbeat &&
        i > 0 &&
        cur.relRoot === 2 &&
        nextRelRoot === 7 &&
        style !== 3 &&
        !hasIntervalMod12(nextSlot.intervals, 2)
      ) {
        const merit = style === 1 || style === 4 ? 28 : style === 2 ? 26 : 24;
        pushCand(i, BORROW_KIND.SINGLE_II_HDIM, merit, singleChord(2, 'm7b5'), prevSlot, nextSlot);
      }

      // 8. Clean vi -> bVImaj9 (no ii->bVI tritone; requires >= 1 common tone with prev)
      if (
        !keepDownbeat &&
        i > 0 &&
        cur.relRoot === 9 &&
        prevSlot!.relRoot !== 2 &&
        (nextRelRoot === 7 || nextRelRoot === 10 || nextRelRoot === 0 || nextRelRoot === 5) &&
        durH >= 8 &&
        commonCount(prevSlot!.relRoot, prevSlot!.intervals, 8, intervalsOf('maj9'), 3) >= 1
      ) {
        const merit = style === 4 ? 28 : style === 3 || style === 2 ? 26 : style === 1 ? 25 : 22;
        pushCand(i, BORROW_KIND.CLEAN_BVI, merit, singleChord(8, 'maj9'), prevSlot, nextSlot);
      }

      // 9. I → bIIImaj9 → IV. The written tonic substitute can be iii or vi.
      if (
        !keepDownbeat &&
        i > 0 &&
        (cur.relRoot === 4 || cur.relRoot === 9) &&
        nextRelRoot === 5 &&
        prevSlot!.relRoot === 0 &&
        durH >= 8 &&
        style !== 1
      ) {
        const merit = style === 4 ? 27 : style === 3 || style === 2 ? 25 : 22;
        pushCand(i, BORROW_KIND.CHROMATIC_BIII, merit, singleChord(3, 'maj9'), prevSlot, nextSlot);
      }
    } else {
      // Minor Key Idioms (zero fake diatonic bVImaj9#11!)
      // 11 / 16. Dorian IV9/IV13 (Jazz/R&B/Lo-Fi) or Parallel Major IVmaj9 (Pop/PianoSong)
      if (i > 0 && cur.relRoot === 5 && nextRelRoot !== 8 && nextRelRoot !== 2 && durH >= 6) {
        if (style >= 3) {
          pushCand(i, BORROW_KIND.PARALLEL_IV_MAJ, 30, singleChord(5, 'maj9'), prevSlot, nextSlot);
        } else {
          const q: ChordQualityId = style === 1 || style === 2 ? 'full_dom13' : 'dom9';
          pushCand(i, BORROW_KIND.DORIAN_IV, style === 0 ? 31 : 30, singleChord(5, q), prevSlot, nextSlot);
        }
      }

      // 13. Neapolitan / Phrygian bIImaj7(#11) -> V (all styles; strongest in PianoSong & Jazz!)
      if (
        !keepDownbeat &&
        i > 0 &&
        (cur.relRoot === 2 || cur.relRoot === 5) &&
        nextRelRoot === 7 &&
        durH >= 8
      ) {
        const merit = style === 4 || style === 1 ? 32 : style === 2 ? 28 : 25;
        pushCand(i, BORROW_KIND.NEAPOLITAN_BII, merit, singleChord(1, 'maj7_sh11'), prevSlot, nextSlot);
      }

      // 15. Dorian tonic i6(9) on clean non-anchor i (avoid b6 clash before bVI or iiø)
      if (
        i > 0 &&
        cur.relRoot === 0 &&
        durH >= 6 &&
        nextRelRoot !== 8 &&
        nextRelRoot !== 2
      ) {
        const merit = style === 1 || style === 0 ? 28 : style === 2 ? 26 : style === 4 ? 25 : 22;
        pushCand(i, BORROW_KIND.DORIAN_TONIC_I69, merit, singleChord(0, 'm6_9'), prevSlot, nextSlot);
      }

      // 17. Warm Picardy Imaj9 in lyrical PianoSong / Pop (after V or iv, or loop end)
      if (
        i > 0 &&
        cur.relRoot === 0 &&
        durH >= 8 &&
        (style === 3 || style === 4) &&
        nextRelRoot !== 3 &&
        (prevSlot!.relRoot === 7 || prevSlot!.relRoot === 5 || (i === n - 1 && !hasSeamOverride))
      ) {
        const merit = style === 4 ? 27 : 23;
        pushCand(i, BORROW_KIND.PICARDY_I_MAJ, merit, singleChord(0, 'maj9'), prevSlot, nextSlot);
      }
    }
  }

  sortLocalCandsDesc(cands);

  const picks: LocalBorrowPick[] = [];
  const chosen: number[] = [];
  const usedSlot = new Array<boolean>(n).fill(false);
  let sourceMode = 0;
  const minDist = n <= 3 ? 1 : 2;

  for (let k = 0; k < cands.length && picks.length < borrowBudget; k++) {
    const c = cands[k];
    const modes = LOCAL_BORROW_MODE[isMinor ? 1 : 0];
    const mode = modes[c.kind];
    if (!mode || (sourceMode && sourceMode !== mode)) continue;
    const isPair = c.kind in BORROW_PAIRS;
    if (usedSlot[c.idx] || slots[c.idx].protectedTarget) continue;
    if (
      (isPair || c.kind === BORROW_KIND.IV_TO_IV_FULL) &&
      (c.idx === 0 || usedSlot[c.idx - 1] || slots[c.idx - 1].protectedTarget)
    ) {
      continue;
    }
    let tooClose = false;
    for (let j = 0; j < chosen.length; j++) {
      if (
        Math.abs(chosen[j] - c.idx) < minDist ||
        (isPair && Math.abs(chosen[j] - (c.idx - 1)) < minDist)
      ) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    sourceMode = mode;
    usedSlot[c.idx] = true;
    if (isPair) {
      usedSlot[c.idx - 1] = true;
      chosen.push(c.idx - 1);
    }
    chosen.push(c.idx);
    const pick = drawLocalGesture(cands, k, modes, localDraw(seed, c.idx, BORROW_KIND.NONE, style, isMinor));
    picks.push({ idx: pick.idx, kind: pick.kind, useAltVariant: pick.useAlt });
  }

  return picks;
}
