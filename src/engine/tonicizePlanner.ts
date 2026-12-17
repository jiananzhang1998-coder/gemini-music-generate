import {
  hasDominant7Intervals, hasDom7SusIntervals, hasIntervalMod12, isMinorQualityIntervals,
} from './harmonyIntervals';
import { afeScaleMaskByName } from './kb/afeKb';
import type { ChordCategory, ChordQualityId } from './types';

/**
 * M1 Tonicization Planner (1:1 bit-exact mirror of gnuC17Tonicize.ts):
 * - Authentic style dominant table:
 *   - Lo-Fi (0): warm dom7_b13 (minor target) / dom9 (major target) — zero fake diatonic sus4!
 *   - Jazz (1): dom13_sh11 + Lydian Dominant on subV7; h44_alt / full_dom13 on V/X.
 *   - R&B (2): dom7_alt (7#9,b13) + Altered on minor targets (fixes HW_DIM clash).
 *   - Pop (3): clean dom7 / dom9.
 *   - PianoSong (4): clean dom7 (major) / dom7b9 (minor), 1st-inv strictly gated (never into sus4!).
 * - Candidate-generating voice-leading scorer ("written chord wins ties"):
 *   - Evaluates whole-bar V, back-half V, stepwise ii-V, subV7, and minor home cadence.
 *   - Blocks 0-common-tone mid-bar splits, blocks 1st-inv/ii-V/subV into thirdless sus4 targets,
 *     balances Major/Minor targets (eliminates 77% V/vi monopoly), disables 2.5+1.5 syncopation
 *     in Lo-Fi/Pop/PianoSong, and tags domain-tonic approaches as home_dominant (never V/I or V/i).
 * Uses pure integer bit-mix hashing (zero bare double) for deterministic ESP32-S3 C17 parity.
 */

const SCALE_MIXOLYDIAN    = afeScaleMaskByName('Mixolydian');
const SCALE_PHRYGIAN_DOM  = afeScaleMaskByName('Phrygian Dominant');
const SCALE_MIXOLYDIAN_B6 = afeScaleMaskByName('Mixolydian b6');
const SCALE_LYDIAN_DOM    = afeScaleMaskByName('Lydian Dominant');
const SCALE_ALTERED       = afeScaleMaskByName('Altered');

export const TON_ACTION = {
  KEEP: 0,
  MINOR_CADENCE_WHOLE: 1,
  MINOR_CADENCE_DELAYED: 2,
  WHOLE_V: 3,
  BACK_HALF_V: 4,
  II_V: 5,
  SUB_V_WHOLE: 6,
  SUB_V_BACK_HALF: 7,
} as const;

export type TonActionCode = (typeof TON_ACTION)[keyof typeof TON_ACTION];

export interface StyleDominantSpec {
  qualityId: ChordQualityId;
  scaleMask: number;
  use1stInv: boolean;
}

export function chooseStyleDominant(
  style: number,
  targetMinor: boolean,
  useSubV: boolean,
  isMinorKey = false
): StyleDominantSpec {
  if (useSubV) {
    return style === 1
      ? { qualityId: 'dom13_sh11', scaleMask: SCALE_LYDIAN_DOM, use1stInv: false }
      : { qualityId: 'dom9_sh11', scaleMask: SCALE_LYDIAN_DOM, use1stInv: false };
  }
  switch (style) {
    case 0: // Lo-Fi (3A): warm soulful 7(b13) for minor targets, lush dom9 for major targets
      return targetMinor
        ? { qualityId: 'dom7_b13', scaleMask: SCALE_MIXOLYDIAN_B6, use1stInv: false }
        : { qualityId: 'dom9', scaleMask: SCALE_MIXOLYDIAN, use1stInv: false };
    case 1: // Jazz: altered minor targets, full 13th major targets
      return targetMinor
        ? { qualityId: 'h44_alt', scaleMask: SCALE_ALTERED, use1stInv: false }
        : { qualityId: 'full_dom13', scaleMask: SCALE_MIXOLYDIAN, use1stInv: false };
    case 2: // R&B: soulful altered 7(#9,b13) minor targets (fits Altered cleanly!), full 13th major
      return targetMinor
        ? { qualityId: 'dom7_alt', scaleMask: SCALE_ALTERED, use1stInv: false }
        : { qualityId: 'full_dom13', scaleMask: SCALE_MIXOLYDIAN, use1stInv: false };
    case 3: // Pop: pure clean dom7 / dom9
      return targetMinor
        ? { qualityId: 'dom7', scaleMask: SCALE_MIXOLYDIAN_B6, use1stInv: false }
        : { qualityId: 'dom9', scaleMask: SCALE_MIXOLYDIAN, use1stInv: false };
    default: // PianoSong: clean dom7 in major, expressive b9 in minor; 1st-inv gated strictly
      return targetMinor
        ? isMinorKey
          ? { qualityId: 'dom7b9', scaleMask: SCALE_PHRYGIAN_DOM, use1stInv: true }
          : { qualityId: 'dom7', scaleMask: SCALE_MIXOLYDIAN_B6, use1stInv: true }
        : { qualityId: 'dom9', scaleMask: SCALE_MIXOLYDIAN, use1stInv: true };
  }
}

export interface TonicizeSlotInfo {
  relRoot: number;
  relBass: number;
  qualityId: ChordQualityId;
  intervals: readonly number[];
  category: ChordCategory;
  durationHalfBeats: number;
  beatEndHalf: number;
  modalShift: number;
  cleanZone: number; // 0=CLEAN, 1=ANCHOR, 2=BUFFER, 3=FROZEN
  protectedTarget: boolean;
  borrowed: boolean;
  canSplitBorrow: boolean;
  isPhraseStart: boolean;
  isCadenceLanding: boolean;
}

export interface TonicizeInput {
  slots: readonly TonicizeSlotInfo[];
  style: number;
  isMinor: boolean;
  seed: number;
  tonBudget: number;
  czTier: 0 | 1 | 2;
  totalBars: number;
  hasSeamOverride: boolean;
  isBuildupSeam: boolean;
  seamLastBarHalf: number;
  rhythmicDisplacement: boolean;
  intervalsOf: (q: ChordQualityId) => readonly number[];
}

export interface TonicizePick {
  idx: number;
  targetIdx: number;
  action: TonActionCode;
  domRoot: number;
  domBass: number;
  domQuality: ChordQualityId;
  domScale: number;
  use1stInv: boolean;
  isHomeTarget: boolean;
  syncAnticipate: boolean; // true -> 2.5 + 1.5 split (Jazz & R&B only!)
}

const pc12 = (n: number): number => ((n % 12) + 12) % 12;

const pcDist = (a: number, b: number): number => {
  const d = pc12(a - b);
  return d > 6 ? 12 - d : d;
};

const isDimIvs = (ivs: readonly number[]): boolean => isMinorQualityIntervals(ivs) && hasIntervalMod12(ivs, 6);

function chordPcMask(root: number, ivs: readonly number[]): number {
  let m = 0;
  for (let i = 0; i < ivs.length; i++) m |= 1 << pc12(root + ivs[i]);
  return m & 0xfff;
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

function commonCount(rootA: number, ivsA: readonly number[], rootB: number, ivsB: readonly number[], cap = 3): number {
  const c = popcount12(chordPcMask(rootA, ivsA) & chordPcMask(rootB, ivsB));
  return c > cap ? cap : c;
}

function mixHash32(a: number, b: number, c: number): number {
  let h = (a ^ Math.imul(b, 0x9e3779b9) ^ Math.imul(c, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x27d4eb2d) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

function allows1stInv(
  want1st: boolean,
  domRoot: number,
  targetIsRootPos: boolean,
  prevBass: number,
  curBass: number
): boolean {
  if (!want1st || !targetIsRootPos) return false;
  const invBass = (domRoot + 4) % 12;
  if (curBass === invBass) return true;
  if (prevBass < 0) return true;
  return pcDist(invBass, prevBass) <= 2;
}

interface ScoredPick extends TonicizePick {
  score: number;
}

function sortPicksDesc(arr: ScoredPick[]): void {
  for (let i = 1; i < arr.length; i++) {
    const cur = arr[i];
    let j = i - 1;
    while (
      j >= 0 &&
      (arr[j].score < cur.score || (arr[j].score === cur.score && arr[j].idx > cur.idx))
    ) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = cur;
  }
}

export function planTonicizations(input: TonicizeInput): TonicizePick[] {
  const {
    slots, style, isMinor, seed, tonBudget, czTier, totalBars,
    hasSeamOverride, isBuildupSeam, seamLastBarHalf, rhythmicDisplacement, intervalsOf,
  } = input;
  const n = slots.length;
  if (n === 0 || tonBudget <= 0) return [];

  const cands: ScoredPick[] = [];

  for (let i = 0; i < n; i++) {
    const cur = slots[i];
    const editable = cur.borrowed ? cur.canSplitBorrow : cur.category === 'diatonic';
    if (!editable || cur.protectedTarget) continue;
    const tIdx = (i + 1) % n;
    const tgt = slots[tIdx];

    const curDegree = pc12(cur.relRoot - cur.modalShift);
    const tRoot = tgt.relRoot;
    const tMinor = isMinorQualityIntervals(tgt.intervals);
    const isMinorCad =
      isMinor &&
      curDegree === 7 &&
      tRoot === cur.modalShift &&
      tMinor &&
      !cur.borrowed;

    if (i > 0 && slots[i - 1].borrowed && !(slots[i - 1].canSplitBorrow && isMinorCad)) continue;
    if (cur.relBass !== cur.relRoot) continue;

    const zoneOk = cur.cleanZone === 0 || (czTier === 0 && cur.cleanZone === 1 && cur.durationHalfBeats >= 8);
    if (!zoneOk) continue;
    if (i === 0 && cur.durationHalfBeats < 6) continue;
    if ((hasSeamOverride ? cur.beatEndHalf > seamLastBarHalf : i === n - 1) && (hasSeamOverride || n > 3)) continue;
    if (isBuildupSeam && cur.beatEndHalf >= seamLastBarHalf) continue;

    const crossing = cur.modalShift !== tgt.modalShift;
    if (tRoot === cur.relRoot && !crossing) continue;
    if (tgt.cleanZone === 3 && !tgt.borrowed) continue;
    if (isDimIvs(tgt.intervals)) continue;
    if (tgt.relBass !== tgt.relRoot) continue;

    const tDegree = pc12(tRoot - tgt.modalShift);
    const tIsSus = !hasIntervalMod12(tgt.intervals, 3) && !hasIntervalMod12(tgt.intervals, 4);
    const tIsDom = hasDominant7Intervals(tgt.intervals);
    const isHomeTarget = tDegree === 0 && tMinor === isMinor;
    const sourceRoot = cur.relRoot;
    const sourceBass = cur.relBass;
    const durH = cur.durationHalfBeats;
    const naturalFifth = sourceRoot === (tRoot + 7) % 12;

    // Case A: Home minor dominant cadence (vm7 -> V7 -> i, or Vsus -> Vsus+V7 -> i)
    if (isMinorCad) {
      if (i === 0 || durH < 8) continue;
      const curIsMin = isMinorQualityIntervals(cur.intervals);
      const curIsSus = hasDom7SusIntervals(cur.intervals);
      if (!curIsMin && !curIsSus) continue;
      if (curIsSus) {
        // Keep Lo-Fi V7sus4 soft without chopping; skip if adjacent bar is already split
        if (style === 0) continue;
        if (
          tgt.durationHalfBeats < 8 ||
          slots[i - 1].durationHalfBeats < 8
        ) {
          continue;
        }
      }
      const dom = chooseStyleDominant(style, true, false, true);
      const h = mixHash32(seed >>> 0, i * 29 + (curIsSus ? 2 : 1), style * 19 + 7);
      const jitter = ((h >>> 24) * 12) >>> 8;
      const baseScore = curIsMin ? 46 : 36;
      cands.push({
        idx: i,
        targetIdx: tIdx,
        action: curIsSus ? TON_ACTION.MINOR_CADENCE_DELAYED : TON_ACTION.MINOR_CADENCE_WHOLE,
        domRoot: sourceRoot,
        domBass: sourceBass,
        domQuality: dom.qualityId,
        domScale: dom.scaleMask,
        use1stInv: false,
        isHomeTarget: true,
        syncAnticipate: false,
        score: baseScore * 2 + jitter,
      });
      continue;
    }

    if (!cur.borrowed && hasDominant7Intervals(cur.intervals) && (cur.relRoot + 5) % 12 === tRoot) continue;

    // Balanced target merits so Major V/vi, V/IV, V/ii, V/V rotate naturally
    let targetMerit = 14;
    if (!isMinor) {
      if (tDegree === 9) targetMerit = 22;
      else if (tDegree === 5) targetMerit = 22;
      else if (tDegree === 2) targetMerit = 21;
      else if (tDegree === 7) targetMerit = 20;
      else if (tDegree === 0 && curDegree !== 7) targetMerit = 17;
      else if (tDegree === 4) targetMerit = 15;
    } else {
      if (tDegree === 5) targetMerit = 23;
      else if (tDegree === 3) targetMerit = 21;
      else if (tDegree === 7) targetMerit = 19;
      else if (tDegree === 8) targetMerit = 19;
      else if (tDegree === 0 && curDegree !== 7) targetMerit = 18;
      else if (tDegree === 10) targetMerit = 15;
    }
    if (crossing) targetMerit += 14;
    else if (tgt.borrowed || (tIdx + 1 < n && tgt.protectedTarget && slots[tIdx + 1].borrowed)) targetMerit += 8;
    else if (cur.canSplitBorrow) targetMerit += 5;
    if (tgt.modalShift !== 0 && tDegree === 0) targetMerit += 6;
    if (tIsSus) targetMerit -= 6;
    if (cur.beatEndHalf % 32 === 0 && i < n - 1) {
      if (style === 1) targetMerit += 5;
      else if (style === 2) targetMerit += 3;
      else if (style === 0) targetMerit -= 5;
    }

    const isBar4Anchor = totalBars >= 8 && cur.beatEndHalf === 32 && (curDegree === 9 || curDegree === 0);
    const protectFullSlot =
      cur.canSplitBorrow ||
      crossing ||
      i === 0 ||
      czTier === 1 ||
      cur.isPhraseStart ||
      cur.isCadenceLanding ||
      isBar4Anchor ||
      (cur.modalShift !== 0 && curDegree === 0);

    const adjacentSplit =
      (i > 0 && slots[i - 1].durationHalfBeats < 8) ||
      (i + 1 < n && slots[i + 1].durationHalfBeats < 8);

    const prevSlot = i > 0 ? slots[i - 1] : null;
    const domV = chooseStyleDominant(style, tMinor, false, isMinor);
    const domSub = chooseStyleDominant(style, tMinor, true, isMinor);
    const vRoot = (tRoot + 7) % 12;
    const subRoot = (tRoot + 1) % 12;
    const alreadySameDomV = sourceRoot === vRoot && hasDominant7Intervals(cur.intervals);
    const alreadySameSubV = sourceRoot === subRoot && hasDominant7Intervals(cur.intervals);
    const allow1stBase = domV.use1stInv && !tIsSus; // NEVER 1st-inv into a thirdless sus4!

    let bestAct: ScoredPick | null = null;
    const minAccept = crossing ? 20 : 28;

    const considerAction = (
      act: TonActionCode,
      dRoot: number,
      dBass: number,
      dQual: ChordQualityId,
      dScale: number,
      used1st: boolean,
      baseBonus: number,
      vlScore: number,
      sync: boolean
    ) => {
      const actMerit = targetMerit + baseBonus + vlScore + (naturalFifth ? 6 : 0);
      if (actMerit < minAccept) return;
      const h = mixHash32(seed >>> 0, i * 29 + act, style * 19 + tDegree);
      const jitter = ((h >>> 24) * 12) >>> 8; // uniform 0..11
      const totalScore = actMerit * 2 + jitter;
      if (!bestAct || totalScore > bestAct.score) {
        bestAct = {
          idx: i,
          targetIdx: tIdx,
          action: act,
          domRoot: dRoot,
          domBass: dBass,
          domQuality: dQual,
          domScale: dScale,
          use1stInv: used1st,
          isHomeTarget,
          syncAnticipate: sync,
          score: totalScore,
        };
      }
    };

    const domVIvs = intervalsOf(domV.qualityId);
    const domSubIvs = intervalsOf(domSub.qualityId);

    // Action 3: WHOLE_V (full-bar dominant on natural 5th or 2-beat slot)
    if (!protectFullSlot && !cur.canSplitBorrow && !alreadySameDomV && (naturalFifth || durH < 6)) {
      const use1st = allows1stInv(allow1stBase, vRoot, true, prevSlot ? prevSlot.relBass : -1, cur.relBass);
      const dBass = use1st ? (vRoot + 4) % 12 : vRoot;
      let ok = true;
      let vl = 4;
      if (prevSlot) {
        const gap = pcDist(prevSlot.relBass, dBass);
        if (vRoot === prevSlot.relRoot || (gap === 6 && style !== 1)) ok = false;
        const shared = commonCount(prevSlot.relRoot, prevSlot.intervals, vRoot, domVIvs, 3);
        vl = shared * 3 + (gap <= 2 ? 3 : gap > 3 ? -2 : 0);
      }
      if (ok) {
        const bonus = style === 0 ? 7 : style >= 3 ? 5 : style === 2 ? 3 : 2;
        considerAction(TON_ACTION.WHOLE_V, vRoot, dBass, domV.qualityId, domV.scaleMask, use1st, bonus, vl, false);
      }
    }

    // Action 4: BACK_HALF_V (keep downbeat chord, insert V/X in back half)
    if (durH >= 6 && !alreadySameDomV && (!adjacentSplit || style === 1)) {
      const use1st = allows1stInv(allow1stBase, vRoot, true, sourceBass, -1);
      const dBass = use1st ? (vRoot + 4) % 12 : vRoot;
      const gap = pcDist(sourceBass, dBass);
      const shared = commonCount(sourceRoot, cur.intervals, vRoot, domVIvs, 3);
      const susOk = !tIsSus || style === 1 || naturalFifth || shared >= 2;
      const lofiSmoothOk = style !== 0 || crossing || shared >= 2 || gap <= 2;
      if (sourceBass !== dBass && gap !== 6 && (crossing || shared > 0) && susOk && lofiSmoothOk) {
        const vl = shared * 3 + (gap <= 2 ? 3 : gap > 3 ? -2 : 0);
        const bonus =
          style === 0 ? (isMinor ? -5 : -2) :
          style >= 3 ? (isMinor ? -1 : 1) : 2;
        const syncH = mixHash32(seed >>> 0, i * 41 + 4, style * 13 + 1);
        const sync =
          !cur.canSplitBorrow &&
          rhythmicDisplacement &&
          (style === 1 || style === 2) &&
          durH === 8 &&
          ((syncH >>> 20) & 3) === 0;
        considerAction(TON_ACTION.BACK_HALF_V, vRoot, dBass, domV.qualityId, domV.scaleMask, use1st, bonus, vl, sync);
      }
    }

    // Action 5: II_V (stepwise descending ii/X -> V/X; Jazz, R&B, Pop, PianoSong; never Lo-Fi or sus4 or home tonic)
    if (
      !protectFullSlot &&
      !cur.canSplitBorrow &&
      !alreadySameDomV &&
      !isHomeTarget &&
      !tIsSus &&
      style !== 0 &&
      durH >= 8 &&
      prevSlot !== null &&
      (!adjacentSplit || style === 1)
    ) {
      const iiRoot = (tRoot + 2) % 12;
      const dDown = pc12(prevSlot.relBass - iiRoot);
      const bassOk =
        style === 1
          ? dDown !== 6
          : dDown === 1 ||
            dDown === 2 ||
            (style === 2 && (dDown === 10 || dDown === 11 || (iiRoot === sourceRoot && dDown !== 6)));
      if (iiRoot !== prevSlot.relRoot && bassOk) {
        const iiQ: ChordQualityId = tMinor ? 'm7b5' : 'm7';
        const shared = commonCount(prevSlot.relRoot, prevSlot.intervals, iiRoot, intervalsOf(iiQ), 3);
        const use1st = allows1stInv(allow1stBase, vRoot, true, iiRoot, -1);
        const dBass = use1st ? (vRoot + 4) % 12 : vRoot;
        const vl = shared * 3 + (dDown <= 2 ? 4 : 2);
        const bonus = style === 2 ? 6 : style === 1 ? 5 : style === 4 ? 2 : 1;
        considerAction(TON_ACTION.II_V, vRoot, dBass, domV.qualityId, domV.scaleMask, use1st, bonus, vl, false);
      }
    }

    // Action 6 & 7: SUB_V (Jazz & R&B only; Lydian Dominant; never into dom7 or sus4)
    if ((style === 1 || style === 2) && !cur.canSplitBorrow && !alreadySameSubV && !tIsDom && !tIsSus) {
      if (!protectFullSlot && (naturalFifth || durH < 6)) {
        let ok = true;
        let vl = 4;
        if (prevSlot) {
          const gap = pcDist(prevSlot.relBass, subRoot);
          if (subRoot === prevSlot.relRoot || (gap === 6 && style !== 1)) ok = false;
          const shared = commonCount(prevSlot.relRoot, prevSlot.intervals, subRoot, domSubIvs, 3);
          vl = shared * 3 + (gap <= 2 ? 3 : gap > 3 ? -2 : 0);
        }
        if (ok) {
          const bonus = style === 1 ? 4 : 2;
          considerAction(TON_ACTION.SUB_V_WHOLE, subRoot, subRoot, domSub.qualityId, domSub.scaleMask, false, bonus, vl, false);
        }
      } else if (durH >= 6 && (!adjacentSplit || style === 1)) {
        const gap = pcDist(sourceBass, subRoot);
        const shared = commonCount(sourceRoot, cur.intervals, subRoot, domSubIvs, 3);
        if (sourceBass !== subRoot && gap !== 6 && (crossing || shared > 0)) {
          const vl = shared * 3 + (gap <= 2 ? 3 : gap > 3 ? -2 : 0);
          const bonus = style === 1 ? 4 : 2;
          const syncH = mixHash32(seed >>> 0, i * 41 + 7, style * 13 + 2);
          const sync = rhythmicDisplacement && durH === 8 && ((syncH >>> 20) & 1) === 0;
          considerAction(TON_ACTION.SUB_V_BACK_HALF, subRoot, subRoot, domSub.qualityId, domSub.scaleMask, false, bonus, vl, sync);
        }
      }
    }

    if (bestAct) cands.push(bestAct);
  }

  sortPicksDesc(cands);

  const picks: TonicizePick[] = [];
  const chosen: number[] = [];
  const minDist = n <= 3 ? 1 : 2;

  for (let k = 0; k < cands.length && picks.length < tonBudget; k++) {
    const c = cands[k];
    let tooClose = false;
    for (let j = 0; j < chosen.length; j++) {
      if (Math.abs(chosen[j] - c.idx) < minDist) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    // Prevent adjacent split conflicts among multiple M1 picks in non-Jazz
    const isSplit =
      c.action === TON_ACTION.MINOR_CADENCE_DELAYED ||
      c.action === TON_ACTION.BACK_HALF_V ||
      c.action === TON_ACTION.II_V ||
      c.action === TON_ACTION.SUB_V_BACK_HALF;
    if (isSplit && style !== 1) {
      let conflict = false;
      for (let j = 0; j < picks.length; j++) {
        const p = picks[j];
        const pSplit =
          p.action === TON_ACTION.MINOR_CADENCE_DELAYED ||
          p.action === TON_ACTION.BACK_HALF_V ||
          p.action === TON_ACTION.II_V ||
          p.action === TON_ACTION.SUB_V_BACK_HALF;
        if (pSplit && Math.abs(p.idx - c.idx) <= 1) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;
    }

    chosen.push(c.idx);
    picks.push(c);
  }

  return picks;
}
