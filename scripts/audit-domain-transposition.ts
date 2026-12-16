// Compare the same two written harmonies with and without M2.2 / M2.3.
// bun scripts/audit-domain-transposition.ts 5000 [--check]
import assert from 'node:assert/strict';
import { createArrangementPlan, generateArrangementScore, performArrangement } from '../src/engine/harmonyEngine';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { afeRotateMask12 } from '../src/engine/kb/afeKb';
import type { ChordEvent } from '../src/engine/types';

const count = Number(process.argv[2] ?? 5000);
assert.ok(Number.isSafeInteger(count) && count > 0 && count <= 1_000_000);
const totals = { count, eligible:0, differentScale:0, differentDuty:0, differentTarget:0, differentTsd:0,
  differentTargetMode:0, differentCategory:0, differentBass:0, differentAvoid:0 };
const examples: Record<string,string> = {};
const transitions: Record<string,number> = {};
const affected = { bass:0, pad:0, comp:0 };
const heard = { bass:0, pad:0, comp:0 };

function sameSource(a: Readonly<ChordEvent>, b: Readonly<ChordEvent> | undefined, shift: number) {
  return b && b.harmonyStep === 1 && b.cycleIndex === a.cycleIndex && a.step2Module === 'M2_borrow' &&
    a.modalShiftSemitones === shift && a.durationBeats === b.durationBeats && a.qualityId === b.qualityId &&
    a.rootPc === (b.rootPc + shift) % 12;
}
for (let seed = 1; seed <= count; seed++) {
  const config = resolveSeedToConfig(seed);
  const plan = createArrangementPlan(config);
  if (!plan.slots.some(s=>s.harmony.modalShiftSemitones)) continue;
  // Never align by slot index. An inserted ii–V upstream shifts indices.
  const reference = createArrangementPlan({...config,harmonyL2Mask:0});
  const byBeat = new Map(reference.slots.map(s=>[s.timing.scoreStart,s]));
  const replacement = new Map<string,number>();
  for (let i = 0; i+1 < plan.slots.length; i++) {
    const slot = plan.slots[i], next = plan.slots[i+1], ch = slot.harmony;
    const shift = ch.modalShiftSemitones;
    if (!shift) continue;
    const written = byBeat.get(slot.timing.scoreStart);
    const following = byBeat.get(next.timing.scoreStart)?.harmony;
    if (!written || !sameSource(ch,written.harmony,shift) || !sameSource(next.harmony,following,shift)) continue;
    const base = written.harmony;
    ++totals.eligible;
    if (base.appliedTargetMinor !== ch.appliedTargetMinor) ++totals.differentTargetMode;
    if (base.category !== ch.category) ++totals.differentCategory;
    if ((base.bassPc + shift) % 12 !== ch.bassPc) ++totals.differentBass;
    if (afeRotateMask12(written.avoidMask,shift) !== slot.avoidMask) ++totals.differentAvoid;
    if (base.mustResolve !== ch.mustResolve) ++totals.differentDuty;
    if (base.tsdFunction !== ch.tsdFunction) ++totals.differentTsd;
    const target = base.localTonalCenterPc;
    if ((target === undefined ? undefined : (target+shift)%12) !== ch.localTonalCenterPc) ++totals.differentTarget;
    const original = base.chordScaleIntervals!, actual = ch.chordScaleIntervals!;
    if (original === actual) continue;
    ++totals.differentScale;
    const key = ch.qualityId+' '+original.toString(16)+' → '+actual.toString(16);
    transitions[key] = (transitions[key] ?? 0) + 1;
    examples[key] ??= '#'+seed+' b'+ch.bar+' '+base.symbol+' → '+ch.symbol;
    replacement.set(ch.id,original);
  }
  if (!replacement.size) continue;
  // Isolate the scale difference. Retain all actual roots, timings, overlays,
  // voice plans and target tags. This is a diagnostic, not a proposed retune.
  const corrected = plan.slots.map(s=>!replacement.has(s.harmony.id) ? s :
    {...s,harmony:{...s.harmony,chordScaleIntervals:replacement.get(s.harmony.id)!}});
  const actual = performArrangement(generateArrangementScore(plan));
  const other = performArrangement(generateArrangementScore({...plan,slots:corrected}));
  const pitches = (line: readonly {chordId:string;midi:number}[]) => line.map(n=>n.chordId+'='+n.midi).join(',');
  for (const [name,a,b] of [['bass',actual.bassNotes,other.bassNotes],['pad',actual.padNotes,other.padNotes],
      ['comp',actual.notes,other.notes]] as const) {
    if (pitches(a) !== pitches(b)) {
      ++affected[name];
      examples['changed_'+name] ??= '#'+seed;
    }
    for (const n of a) {
      const mask = replacement.get(n.chordId);
      if (!mask) continue;
      const ch = plan.slots.find(s=>s.harmony.id===n.chordId)!.harmony;
      const bit = 1 << ((n.midi+12-ch.rootPc)%12);
      if (!(ch.chordScaleIntervals! & bit) || (mask & bit)) continue;
      ++heard[name];
      examples['added_'+name] ??= '#'+seed+' b'+ch.bar+' '+ch.symbol+' MIDI '+n.midi;
    }
  }
}
console.log(JSON.stringify({totals,transitions,affected,heard,examples},null,2));
if (process.argv.includes('--check')) {
  assert.ok(totals.eligible, 'No comparable shifts in sample');
  for (const [key, value] of Object.entries(totals)) {
    if (key.startsWith('different')) assert.equal(value, 0, key);
  }
}
