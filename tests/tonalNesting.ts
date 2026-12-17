// Diagnostic only. Replay written slots without changing the musical score.
// A domain can end while a ii–V is still pending, and the landing can itself
// launch another target. Keep these lifetimes independent.
import assert from 'node:assert/strict';
import type { createArrangementPlan } from '../src/engine/harmonyEngine';
import { afeRotateMask12, afeScaleMaskByName } from '../src/engine/kb/afeKb';
import { BorrowScope } from '../src/engine/types';

type Plan = ReturnType<typeof createArrangementPlan>;
type Chord = Plan['slots'][number]['harmony'];
type Goal = { start: number; due: number; pc: number; minorFlag: boolean; startDomain: number };
type Frame = {
  index: number; beat: number; chord: Chord; home: number; domain: number;
  settled?: Goal; pending?: Goal;
};

export function declared(ch: Chord) {
  return afeRotateMask12(ch.intervals.reduce((m, iv) => m | (1 << (iv % 12)), 1), ch.rootPc);
}

export function natural(pc: number, minor: boolean) {
  return afeRotateMask12(afeScaleMaskByName(minor ? 'Aeolian' : 'Ionian'), pc);
}

// A third describes the landing chord. It does not prove the key or the mode.
// A #9 at interval 15 is not the chord's minor third.
export function third(ch: Chord) {
  if (ch.intervals.includes(4)) return 'major';
  if (ch.intervals.includes(3)) return 'minor';
  return 'unknown';
}

export function replay(plan: Plan): Frame[] {
  const home = plan.config.keyRootPc;
  const frames: Frame[] = [];
  let pending: Goal | undefined;
  let end = 0;
  for (const [i, { timing, harmony: ch }] of plan.slots.entries()) {
    const at = '#' + plan.config.seed + ' slot ' + i + ' ' + ch.symbol;
    assert.equal(timing.scoreStart, end, at + ' written time');
    end += timing.scoreDuration;
    const domain = (home + (ch.modalShiftSemitones ?? 0)) % 12;
    assert.equal(ch.tonalDomainPc, domain, at + ' domain');
    assert.equal(domain !== home, ch.borrowScope === BorrowScope.Phrase ||
      ch.borrowScope === BorrowScope.Section, at + ' scope');

    // Complete the previous request against the real chord, before accepting
    // a new request on that same chord. Never restore a saved domain blindly.
    let settled: Goal | undefined;
    if (pending?.due === i) {
      assert.equal(ch.rootPc, pending.pc, at + ' landing root');
      const quality = third(ch);
      if (quality !== 'unknown') assert.equal(quality === 'minor', pending.minorFlag, at + ' landing third');
      settled = pending;
      pending = undefined;
    }
    if (ch.step2Module === 'M1_tonicize') {
      assert.ok(ch.mustResolve && ch.localTonalCenterPc !== undefined, at + ' missing M1 target');
    }
    if (pending) {
      assert.equal(ch.appliedLength, 3, at + ' missing V after ii');
      assert.equal(ch.localTonalCenterPc, pending.pc, at + ' ii and V disagree');
      assert.equal(ch.appliedTargetMinor, pending.minorFlag, at + ' target changed');
    } else if (ch.localTonalCenterPc !== undefined) {
      const ii = ch.borrowedSource === 'secondary_ii_v';
      assert.notEqual(ch.appliedLength, 3, at + ' missing ii');
      if (ii) assert.equal(ch.rootPc, (ch.localTonalCenterPc + 2) % 12, at + ' ii root');
      pending = { start: i, due: i + (ii ? 2 : 1), pc: ch.localTonalCenterPc,
        minorFlag: !!ch.appliedTargetMinor, startDomain: domain };
    }
    frames.push({ index: i, beat: timing.scoreStart, chord: ch, home, domain, settled, pending });
  }
  assert.ok(!pending, '#' + plan.config.seed + ' dangling target');
  assert.equal(end, plan.totalBeats);
  return frames;
}
