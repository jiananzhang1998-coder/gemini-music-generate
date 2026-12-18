import {
  hasDominant7Intervals, hasDom7SusIntervals, hasIntervalMod12, isMinorQualityIntervals,
} from './harmonyIntervals';
import type { Bridge } from './sectionArrangement';
import { isLocalBorrowColor } from './tonalContext';
import { HARMONY_L2_BORROW, HARMONY_L2_TONICIZE, type ChordQualityId, type HarmonyStep2Module, type LocalColorKind } from './types';

export interface SeamChord {
  relRoot: number;
  relBass: number;
  qualityId: ChordQualityId;
  intervals: readonly number[];
  durationBeats: number;
  modalShiftSemitones?: number;
  step2Module?: HarmonyStep2Module;
}

export interface SeamNote {
  root: number;
  bass: number;
  quality: ChordQualityId;
  scale?: number; // An M1 dominant carries its own scale through materialization.
}

// A four-beat replacement is only valid for a repeated-root recoloring.
export type SeamDecision =
  | { kind: 'common'; whole: boolean; first?: never; last: SeamNote }
  | { kind: Exclude<Bridge, 'common'>; whole?: never; first?: SeamNote; last: SeamNote };

interface SeamWindow {
  prev: SeamChord;
  tail: SeamChord;
  head: SeamChord;
  second?: SeamChord;
  third?: SeamChord;
  style: number;
  minor: boolean;
  mask: number;
  buildup: boolean;
  hasBackdoor: boolean;
  hasAeolian: boolean;
  tailColor: LocalColorKind;
  nextRole: string;
  loop: boolean;
  seed: number;
  key: number;
  register: readonly [number, number];
  lastChorus?: Bridge;
  targetDominant: (repeatedFifth: boolean) => SeamNote & { scale: number };
  backdoor: ChordQualityId;
  intervals: (quality: ChordQualityId) => readonly number[];
}

const pc = (n: number) => ((n % 12) + 12) % 12;
const distance = (a: number, b: number) => Math.min(pc(a - b), pc(b - a));
const has = (c: SeamChord, iv: number) => hasIntervalMod12(c.intervals, iv);
const minorThird = (c: SeamChord) => isMinorQualityIntervals(c.intervals);
const dominant = (c: SeamChord) => hasDominant7Intervals(c.intervals) || hasDom7SusIntervals(c.intervals);
const diminished = (c: SeamChord) => has(c, 6) && minorThird(c);
const note = (root: number, quality: ChordQualityId, bass = root): SeamNote => ({root, bass, quality});

// Count pitch classes, independent of voicing, octaves and doubled extensions.
function common(a: SeamChord, root: number, intervals: readonly number[]) {
  let shared = 0;
  for (const iv of a.intervals) if (intervals.some(x => pc(root + x - a.relRoot - iv) === 0)) ++shared;
  return Math.min(3, shared);
}

// An existing V can yield its last two beats only if the new V connects
// both sides better. Distances are pitch-class distances, before voicing.
function canPivot(w: SeamWindow, target: SeamNote, joined: number, gap: number) {
  const {prev, tail, head} = w;
  if (joined || tail.relBass !== tail.relRoot || tail.relRoot !== pc((tail.modalShiftSemitones ?? 0) + 7) ||
      (tail.step2Module && tail.step2Module !== 'M2_borrow')) return false;
  if (minorThird(prev) && pc(tail.relRoot - prev.relRoot) === 5) return false;
  const entry = distance(tail.relBass, target.bass);
  return entry <= 2 && Math.max(entry, distance(target.bass, head.relBass)) < gap &&
    common(tail, target.root, w.intervals(target.quality)) > 0;
}

/** Bounded lookahead over the surviving score, before voicing and groove.
 * The written ending wins ties. Never search or modify a neighbouring section. */
export function chooseSeam(w: SeamWindow): SeamDecision | undefined {
  const {prev: p, tail: a, head: x, second: y, third: z, buildup: lift, style, mask, minor} = w;
  const domain = x.modalShiftSemitones ?? 0;
  const cross = domain !== (a.modalShiftSemitones ?? 0);
  const degree = pc(x.relRoot - domain);
  const home = degree === 0 && minorThird(x) === minor;
  const fifth = pc(x.relRoot + 7);
  const same = a.relRoot === x.relRoot;
  const repeated = p.relRoot === a.relRoot && minorThird(p) === minorThird(a);
  const writtenV = dominant(a);
  const rootBass = x.relRoot === x.relBass && a.relRoot === a.relBass;
  const change = pc(x.relRoot - a.relRoot);
  const chorus = w.nextRole === 'B';
  const outro = w.nextRole === 'outro';
  const turn = w.nextRole === 'C';

  // A split tail is a complete phrase. Never replace either half in isolation.
  if (a.durationBeats !== 4 || diminished(a) || diminished(x) || dominant(x) ||
      (!has(x, 4) && !has(x, 3)) || x.relBass !== x.relRoot ||
      (a.step2Module && !a.modalShiftSemitones) || (same && minorThird(a) !== minorThird(x)) ||
      (writtenV && (change === 11 || (change === 2 && !minorThird(x)))) ||
      (w.loop && same)) return;

  // The arrival may already be preparing its own cadence (including iiø–V–i).
  const opensTwoFive = degree === 2 && minorThird(x) && y && y.relRoot === pc(domain + 7) && dominant(y);
  if (opensTwoFive && z?.relRoot === domain) return;
  const joined = common(a, x.relRoot, x.intervals);
  const bassGap = distance(a.relBass, x.relBass);
  let best = 17 + joined + (bassGap <= 2 ? 2 : 0) + (opensTwoFive ? 6 : 0)
    + (outro ? 2 : 0) - (lift ? 3 : 0) - (same ? 5 : 0) - (repeated ? 2 : 0);
  let choice: SeamDecision | undefined;
  function consider(candidate: SeamDecision, merit: number, styleBonus = 0) {
    if (chorus && candidate.kind === w.lastChorus) return;
    const entry = candidate.first ?? candidate.last;
    const from = candidate.first || candidate.whole ? p : a;
    const gap = distance(from.relBass, entry.bass);
    if (gap === 6) return;
    const held = common(from, entry.root, w.intervals(entry.quality));
    if (candidate.first && gap > 2 && !held) return;
    const score = merit + styleBonus + held + (gap <= 2 ? 2 : 0) - (gap > 3 ? 2 : 0);
    // Only a selected pair may displace an already winning single V on a tie.
    // The written phrase, linear bass and repeated-root edits keep priority.
    const winsTie = styleBonus > 0 && candidate.first && choice?.kind === 'classic' && !choice.first;
    if (score > best || (score === best && winsTie)) { best = score; choice = candidate; }
  }

  // Keep the V already pointing at the next section. In a rising phrase
  // the fourth of a sustained, root-position Vsus may resolve to its third.
  if (writtenV && change === 5) {
    if (lift && !cross && home && rootBass && !has(a, 4)) {
      consider({kind: 'classic', last: note(fifth, minor ? 'dom7b9' : 'dom7')}, 18);
    }
    return choice;
  }

  // Step 2 may already have pinned the arrival as the start of another M3.
  // Both lines must choose the same octave there, as in lineBassMidi.
  if (!cross && !w.loop && rootBass && !outro && style !== 0 && p.step2Module !== 'M3_passing') {
    const [lo, hi] = w.register;
    const lowest = (bass: number) => lo + pc(w.key + bass - lo);
    const fits = (rise: number) => {
      const low = lowest(rise > 0 ? a.relBass : x.relBass);
      if (low + Math.abs(rise) > hi) return false;
      if (y?.step2Module !== 'M3_passing' || !z) return true;
      const drop = y.qualityId === 'dim7' ? 0 : pc(x.relBass - z.relBass);
      return low + Math.max(0, rise) === lowest(x.relBass - drop) + drop;
    };
    if (change === 2 && fits(2)) {
      const mid = pc(a.relRoot + 1);
      const shared = common(a, mid, w.intervals('dim7'));
      if (!writtenV || (shared >= 2 && style === 1)) {
        consider({kind: 'dim', last: note(mid, 'dim7')}, 17 + (turn || style === 1 ? 3 : 0));
      }
    }
    // A written seventh can walk down in the bass. Never manufacture a new
    // chord quality just to obtain a slash bass.
    if (!writtenV && style >= 2 && (change === 8 || change === 9) &&
        has(a, 10) && fits(change - 12)) {
      consider({kind: 'walk', last: note(a.relRoot, a.qualityId, pc(a.relRoot + 10))}, 18);
    }
  }
  const mayAim = home || !!(mask & HARMONY_L2_TONICIZE);
  if (!mayAim || (writtenV && !cross)) return choice;

  const natural = a.relRoot === fifth;
  const target = w.targetDominant(natural && repeated);
  if (writtenV && !canPivot(w, target, joined, bassGap)) return choice;

  // A borrowed downbeat may lead into a connector, but cannot be replaced by it.
  const bound = isLocalBorrowColor(w.tailColor) || dominant(p) || !!p.step2Module ||
    (pc(p.relRoot - domain) === 2 && minorThird(p));
  if (natural && has(a, 4)) {
    const whole = repeated && !bound && !cross && p.relBass === a.relBass;
    consider({kind: 'common', last: target, whole}, 21);
  } else if (!opensTwoFive && !natural &&
      (home || same || cross || repeated || turn || outro || (lift && bassGap > 2))) {
    // M1 supplies one legal V/X. In particular a non-tonic target cannot
    // transpose a two-slot cadence, or turn the rest of its phrase into X major.
    consider({kind: 'classic', last: target}, home || cross || same ? 18 : 15);
  }

  if (!home || cross || !lift || !rootBass || bound || turn || outro) return choice;
  const iv = pc(domain + 5), back = pc(domain + 10);
  const draw = (Math.imul(w.seed, 0x85ebca6b) >>> 29);
  // The style draw only breaks close calls between legal preparations.
  const prep = note(fifth, minor ? 'dom7sus4' : 'dom9sus4');
  const strong = note(fifth, minor ? 'dom7b9' : 'dom7');
  consider({kind: 'classic', first: prep, last: strong}, 18, draw < 2 ? 4 : 0);
  if (style >= 2) {
    consider({kind: 'dom_pedal', first: note(iv, minor ? 'm7' : 'maj9', fifth), last: strong},
      18, draw >= 2 && draw < 5 ? 4 : 0);
  }
  if ((mask & HARMONY_L2_BORROW) && !domain) {
    // IV–V–I retains its dominant in Jazz, including a plain V without a seventh.
    const keepV = style === 1 && p.relRoot === iv && natural;
    if (style <= 2 && !minor && !w.hasBackdoor && !keepV) {
      consider({kind: 'backdoor', first: note(iv, 'm9'), last: note(back, w.backdoor)}, 18, draw >= 5 ? 5 : 0);
    }
    if (style >= 3 && !w.hasAeolian) {
      consider({kind: 'epic', first: note(pc(domain + 8), 'maj9'), last: note(back, 'add9')},
        17, draw >= 5 ? 6 : 0);
    }
  }
  return choice;
}
