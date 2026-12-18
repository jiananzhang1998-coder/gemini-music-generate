// bun scripts/audit-pad.ts [seeds] [--pad-on]
// The default measures the actual Seed roll. --pad-on also exercises manual Jazz.
import assert from 'node:assert/strict';
import { generateProgression } from '../src/engine/harmonyEngine';
import { COMP_GRACE, MIDI_PPQN } from '../src/engine/midiNotes';
import { computePadAvoidMask, PAD_PROGRAM_CATALOG } from '../src/engine/padEngine';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';

const args = process.argv.slice(2);
const count = Number(args.find(x => x !== '--pad-on') ?? 1500);
assert.ok(Number.isSafeInteger(count) && count > 0);
const tick = (beat: number) => Math.round(beat * MIDI_PPQN);
const pc = (m: number) => (m % 12 + 12) % 12;
const histograms = new Map<string, Uint32Array>();
function add(group: string, midi: number) {
  const hist = histograms.get(group) ?? new Uint32Array(128);
  hist[midi]++;
  histograms.set(group, hist);
}
const stats = { seeds: count, active: 0, notes: 0, passing: 0, atOrAboveC5: 0, pedalSlots: 0,
  pedalHeld: 0, ensembleSus4: 0, sus4Kept: 0, outside: 0, avoided: 0, badBass: 0, compMinorSeconds: 0,
  leftClashes: 0, shortGates: 0 };

for (let seed = 1; seed <= count; seed++) {
  const cfg = resolveSeedToConfig(seed);
  if (args.includes('--pad-on')) cfg.padEnabled = true;
  const s = generateProgression(cfg);
  if (!s.activePadEnabled) continue;
  stats.active++;
  const cello = s.padProgram === 42;
  const comp = s.notes.filter(n => n.hand === 'RH' && !((n.compFlags ?? 0) & COMP_GRACE) &&
    tick(n.startBeat + n.durationBeats) - tick(n.startBeat) >= 168);
  const left = s.notes.filter(n => n.hand === 'LH');
  for (const n of s.padNotes) {
    stats.notes++;
    if (n.isPassing) stats.passing++;
    if (n.midi >= 72) stats.atOrAboveC5++;
    add(cello ? 'cello' : 'ensemble', n.midi);
    add(n.motion, n.midi);
    add(cfg.groove, n.midi);
    assert.ok(n.midi <= PAD_PROGRAM_CATALOG[s.padProgram].ceilingMidi && (cello || n.midi >= 55));
    const on = tick(n.startBeat), off = tick(n.startBeat + n.durationBeats);
    if (off-on < (cello ? 240 : 600)) stats.shortGates++;
    const overlaps = (p: { startBeat: number; durationBeats: number }) =>
      tick(p.startBeat + p.durationBeats) > on + 24 && tick(p.startBeat) < off - 24;
    if (comp.some(p => overlaps(p) && Math.abs(n.midi - p.midi) === 1)) stats.compMinorSeconds++;
    if (left.some(p => overlaps(p) && n.midi !== p.midi && Math.abs(n.midi - p.midi) <= (n.midi < 60 ? 2 : 1)))
      stats.leftClashes++;
    if (s.bassNotes.some(b => overlaps(b) &&
        ((cello ? n.midi < 53 : n.midi - b.midi < 10) || pc(n.midi - b.midi) === 1))) stats.badBass++;
  }

  // Include sustained pitches in every chord they traverse, regardless of the originating chord ID.
  for (const [idx, ch] of s.chords.entries()) {
    const on = tick(ch.beatStart), off = tick(ch.beatStart + ch.durationBeats);
    const notes = s.padNotes.filter(n => tick(n.startBeat + n.durationBeats) > on + 48 && tick(n.startBeat) < off - 48);
    if (!notes.length) continue;
    const { relMask, avoidMask, sharpAlterMask } = computePadAvoidMask(ch.rootPc, ch.intervals,
      s.arrangementPlan!.slots[idx].avoidMask);
    for (const n of notes) {
      if (!((relMask | (ch.chordScaleIntervals ?? 0)) & (1 << pc(n.midi - ch.rootPc)))) stats.outside++;
      if ((avoidMask | sharpAlterMask) & (1 << pc(n.midi))) stats.avoided++;
    }
    if (notes[0].motion === 'pedal') {
      stats.pedalSlots++;
      if (tick(notes[0].startBeat) < on - 48) stats.pedalHeld++;
    }
    if (!cello && !(relMask & ((1 << 3) | (1 << 4))) && (relMask & (1 << 5))) {
      stats.ensembleSus4++;
      if (notes.some(n => pc(n.midi - ch.rootPc) === 5)) stats.sus4Kept++;
    }
  }
}

console.table([...histograms].map(([group, hist]) => {
  const notes = hist.reduce((sum, n) => sum + n, 0);
  const quantile = (q: number) => {
    let rank = Math.floor(q * (notes - 1));
    return hist.findIndex(n => (rank -= n) < 0);
  };
  return { group, notes, min: quantile(0), p10: quantile(0.1), p50: quantile(0.5), p90: quantile(0.9), max: quantile(1) };
}));
console.log(stats);
assert.equal(stats.outside + stats.avoided + stats.badBass + stats.compMinorSeconds +
  stats.atOrAboveC5 + stats.leftClashes + stats.shortGates, 0);
