// bun scripts/audit-tonal-nesting.ts 50000 [--notes]
// A read-only counterfactual. Compare the actual chord contract with two
// proposed scale replacements. No notes are rewritten or fed back to the plan.
import assert from 'node:assert/strict';
import { createArrangementPlan, generateArrangementScore, performArrangement } from '../src/engine/harmonyEngine';
import { afeAbsoluteChordScale } from '../src/engine/kb/afeKb';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { declared, natural, replay, third } from '../tests/tonalNesting';

const args = process.argv.slice(2);
const count = Number(args.find(a => !a.startsWith('--')) ?? 5000);
assert.ok(Number.isSafeInteger(count) && count > 0 && count <= 1_000_000);
const inspectNotes = args.includes('--notes');
const domain = { entries:0, returns:0, firstRootIsHome:0, firstRootNotHome:0 };
const chains = { withShift:0, enterDuringIiV:0, leaveDuringIiV:0, changedAtLanding:0,
  staleParentOnBlindRestore:0 };
const nested = { songs:0, slots:0, resolutions:0, targetEqualsHome:0, oppositeHomeThird:0,
  targetEqualsDomain:0, threeDistinctRoots:0, unknownThird:0, landingHasNextTarget:0,
  parentChangedAtLanding:0, sameTargetIiV:0 };
const scale = { outerDropsTone:0, targetFlagDropsTone:0, knownThirdSlots:0,
  knownThirdTargetDropsTone:0, knownThirdBothDropTone:0, frozenDropsTone:0 };
const notes = { songsWithLostTone:0, slotsWithLostTone:0, comp:0, bass:0, pad:0 };
const examples: Record<string,string> = {};
let slots = 0;

for (let seed = 1; seed <= count; seed++) {
  const plan = createArrangementPlan(resolveSeedToConfig(seed));
  const rows = replay(plan);
  slots += rows.length;
  const lost = new Map<string,number>();
  let hasNested = false;
  for (const r of rows) {
    const { index:i, chord:ch, home, domain:active } = r;
    const prev = rows[i-1];
    if (active !== home && (!prev || prev.domain === home)) domain.entries++;
    if (active === home && prev && prev.domain !== home) {
      domain.returns++;
      if (ch.rootPc === home) domain.firstRootIsHome++;
      else domain.firstRootNotHome++;
    }
    if (r.settled) {
      const g = r.settled, source = prev.chord;
      const label = '#' + seed + ' b' + rows[g.start].chord.bar + ' ' +
        rows.slice(g.start, i+1).map(x => x.chord.symbol).join(' → ');
      if (g.startDomain !== home || prev.domain !== home) {
        chains.withShift++;
        if (g.startDomain !== prev.domain) {
          const kind = g.startDomain === home ? 'enterDuringIiV' : 'leaveDuringIiV';
          chains[kind]++;
          examples[kind] ??= label;
        }
        if (prev.domain !== active) chains.changedAtLanding++;
        // A simple push at the ii and pop on landing would restore the start domain.
        if (g.startDomain !== active) chains.staleParentOnBlindRestore++;
      }
      // One resolution per final approach. The ii and V may have different authors.
      if (prev.domain !== home && source.step2Module === 'M1_tonicize') {
        nested.resolutions++;
        if (g.start < i-1) nested.sameTargetIiV++;
        if (prev.domain !== active) nested.parentChangedAtLanding++;
        const quality = third(ch);
        if (quality === 'unknown') {
          nested.unknownThird++;
          examples.unknownThird ??= label;
        }
        if (g.pc === home) {
          nested.targetEqualsHome++;
          if (quality !== 'unknown' && (quality === 'minor') !== plan.minor) nested.oppositeHomeThird++;
        } else if (g.pc === prev.domain) nested.targetEqualsDomain++;
        else nested.threeDistinctRoots++;
        if (r.pending) {
          nested.landingHasNextTarget++;
          examples.landingHasNextTarget ??= label + ' → ' +
            rows.slice(i+1,r.pending.due+1).map(x => x.chord.symbol).join(' → ');
        }
      }
    }
    if (active === home || ch.step2Module !== 'M1_tonicize') continue;
    hasNested = true;
    nested.slots++;
    const goal = r.pending!;
    const tones = declared(ch);
    const outerLoss = tones & ~natural(active, plan.minor);
    const targetLoss = tones & ~natural(goal.pc, goal.minorFlag);
    if (tones & ~afeAbsoluteChordScale(ch)) scale.frozenDropsTone++;
    if (outerLoss) scale.outerDropsTone++;
    if (targetLoss) scale.targetFlagDropsTone++;
    if (third(rows[goal.due].chord) === 'unknown') continue;
    scale.knownThirdSlots++;
    if (targetLoss) {
      scale.knownThirdTargetDropsTone++;
      if (outerLoss) scale.knownThirdBothDropTone++;
      lost.set(ch.id, targetLoss);
    }
  }
  if (hasNested) nested.songs++;
  if (!inspectNotes || !lost.size) continue;
  // Count only actually played, explicitly declared tones absent from the
  // proposed target scale. Ignore passing notes, drums and note duration.
  const song = performArrangement(generateArrangementScore(plan));
  const affected = new Set<string>();
  for (const [part, line] of [['comp',song.notes],['bass',song.bassNotes],['pad',song.padNotes]] as const) {
    for (const n of line) if ((lost.get(n.chordId) ?? 0) & (1 << (n.midi % 12))) {
      notes[part]++;
      affected.add(n.chordId);
    }
  }
  if (affected.size) notes.songsWithLostTone++;
  notes.slotsWithLostTone += affected.size;
}
assert.equal(domain.entries,domain.returns);
assert.equal(scale.frozenDropsTone,0);
console.log(JSON.stringify({count,slots,domain,chains,nested,scale,...(inspectNotes && {notes}),examples}, null, 2));
