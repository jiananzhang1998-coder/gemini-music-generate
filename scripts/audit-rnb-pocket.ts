// bun scripts/audit-rnb-pocket.ts [seeds=2500] [--fills-off]
// Pin R&B before the Groove draw. Both texture tiers play the same seed.
// Measure surviving fingers on their original L3 ticks, before swing and rolls.
import assert from 'node:assert/strict';
import { createArrangementPlan, generateArrangementScore, performArrangement } from '../src/engine/harmonyEngine';
import { MIDI_PPQN } from '../src/engine/midiNotes';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import type { PianoNoteEvent } from '../src/engine/types';

const args = process.argv.slice(2);
const count = Number(args.find(arg => !arg.startsWith('--')) ?? 2500);
assert.ok(Number.isSafeInteger(count) && count > 0, 'seed count must be a positive integer');
const drumFillEnabled = !args.includes('--fills-off');
const tick = (beat: number) => Math.round(beat * MIDI_PPQN);
const rows = new Map<string, ReturnType<typeof summary>>();
const examples: { seed: number; bar: number; groove: string; pattern: number; delay: number; notes: string }[] = [];

function summary() {
  return {
    songs: 0, phraseEnds: 0, steady: 0, windows: 0, lateSingle: 0, lateGrip: 0,
    withTarget: 0, eligible: 0, played: 0, midBarLateGrip: 0,
  };
}

for (let seed = 1; seed <= count; seed++) {
  const base = resolveSeedToConfig(seed, 'rnb');
  for (const textureComplexity of ['simple', 'complex'] as const) {
    const plan = createArrangementPlan({ ...base, textureComplexity, drumFillEnabled });
    const song = performArrangement(generateArrangementScore(plan));
    const key = base.groove + '/' + textureComplexity;
    const row = rows.get(key) ?? summary();
    rows.set(key, row);
    row.songs++;
    const byChord = new Map<string, PianoNoteEvent[]>();
    for (const n of song.notes) {
      if (n.id.startsWith('arrival-')) { row.played++; continue; }
      if (n.articulation === 'passing') continue;
      assert.ok(n.gridTick !== undefined);
      const notes = byChord.get(n.chordId) ?? [];
      notes.push(n);
      byChord.set(n.chordId, notes);
    }
    for (let i = 0; i + 1 < plan.slots.length; i++) {
      const from = plan.slots[i], to = plan.slots[i+1];
      const ch = from.harmony, next = to.harmony;
      const bar = Math.ceil(to.timing.scoreStart / 4);
      const current = plan.bars[bar - 1], arrival = plan.bars[next.bar - 1];
      const section = plan.songPalette!.sections[current.section];
      if (section.slotRef === 'intro' || section.slotRef === 'outro' || current.barInSection % 4 !== 3) continue;
      const src = byChord.get(ch.id), dst = byChord.get(next.id);
      if (!src?.length || !dst?.length) continue;
      const end = tick(to.timing.gridStart);
      const head = Math.min(...dst.map(n => n.gridTick!));
      const delay = head - end;
      const late = delay > 72 && delay <= 180;
      const grip = dst.filter(n => n.gridTick! <= head + 36);
      const pitches = new Set(grip.map(n => n.midi));
      // A 2+2 change on beat three is not the start of the next phrase.
      if (next.bar === bar) {
        if (late && pitches.size >= 2) row.midBarLateGrip++;
        continue;
      }
      row.phraseEnds++;
      if (current.cue !== 'steady_pocket') continue;
      row.steady++;
      if (current.fill || current.stop || current.entry || current.comp.use || from.attackOnce ||
          arrival.fill || arrival.stop || arrival.entry || arrival.comp.use || to.attackOnce ||
          ch.directive?.hold || ch.directive?.bridgeBar || next.directive?.hold || next.directive?.bridgeBar ||
          ch.symbol === next.symbol || end - tick(from.timing.gridStart) < 3 * MIDI_PPQN) continue;
      row.windows++;
      if (!late) continue;
      if (pitches.size === 1) { row.lateSingle++; continue; }
      row.lateGrip++;
      const firstMs = Math.min(...grip.map(n => n.rollOffsetMs ?? 0));
      const target = grip.some(n => n.midi >= 48 && n.midi <= 69 &&
        next.intervals.some(iv => (next.rootPc + iv) % 12 === n.midi % 12) &&
        n.gridTick! - head + ((n.rollOffsetMs ?? 0) - firstMs) * base.tempoBpm * MIDI_PPQN / 60000 <= 35);
      if (!target) continue;
      row.withTarget++;
      if (textureComplexity === 'simple' || end - Math.max(...src.map(n => n.gridTick!)) < 360) continue;
      row.eligible++;
      if (examples.length < 12) examples.push({ seed, bar, groove: base.groove,
        pattern: arrival.comp.resolvedPattern, delay, notes: [...pitches].join(',') });
    }
  }
}

console.log(`R&B 1..${count} · fills ${drumFillEnabled ? 'on' : 'off'} · 72 < delay ≤ 180 ticks · grip within 36 ticks`);
console.log('Eligible counts complex windows with a target and tail space. Played counts actual arrival notes in the whole song.');
console.table(Object.fromEntries(rows));
if (examples.length) console.table(examples);
