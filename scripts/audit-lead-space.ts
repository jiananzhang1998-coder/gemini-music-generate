// bun scripts/audit-lead-space.ts [seeds=2000]
// Read only the Comp part that precedes AFE Lead. These are register and
// articulation measurements, not predicted lead collisions or audio levels.
import assert from 'node:assert/strict';
import { generateProgression, GROOVE_MODES } from '../src/engine/harmonyEngine';
import { COMP_GRACE, MIDI_PPQN as Q } from '../src/engine/midiNotes';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import type { PianoNoteEvent } from '../src/engine/types';

const count = Number(process.argv[2] ?? 2000);
assert.ok(Number.isSafeInteger(count) && count > 0, 'seed count must be a positive integer');
const BAR = 4 * Q;
const tick = (beat: number) => Math.round(beat * Q);
const mean = (sum: number, n: number) => n ? +(sum / n).toFixed(2) : null;

function summary() {
  return {
    songs: 0, bars: 0, grips: 0, voices: 0, ornaments: 0, repeats: 0,
    blocks: 0, topAccent: 0,
    held: 0, heldC4: 0, heldG4: 0,
    heads: 0, headPeak: 0, headMs: 0, replies: 0, replyPeak: 0,
    offbeats: 0, offbeatPeak: 0, offbeatMs: 0, offbeatNotes: 0, offbeatDelta: 0,
  };
}
const stats = new Map(GROOVE_MODES.map(g => [g, summary()]));

// Merge actual key gates independently at each pitch floor. Include ties from
// preceding bars, passing notes and graces, but no pedal or synth release tail.
function heldTicks(rh: PianoNoteEvent[], eligible: boolean[], floor: number) {
  let held = 0, end = 0;
  for (const n of rh) {
    if (n.midi < floor) continue;
    let t = Math.max(end, tick(n.startBeat));
    end = Math.max(end, tick(n.startBeat + n.durationBeats));
    while (t < end) {
      const b = Math.floor(t / BAR);
      const next = Math.min(end, (b + 1) * BAR);
      if (eligible[b]) held += next - t;
      t = next;
    }
  }
  return held;
}

for (let seed = 1; seed <= count; ++seed) {
  const cfg = resolveSeedToConfig(seed);
  const song = generateProgression(cfg);
  const a = stats.get(cfg.groove)!;
  const eligible = song.arrangementPlan!.bars.map(b => {
    const slot = song.songPalette!.sections[b.section].slotRef;
    return slot !== 'intro' && slot !== 'outro' && !b.fill && (b.drum === 'groove' || b.drum === 'drive');
  });
  ++a.songs;
  a.bars += eligible.filter(Boolean).length;
  const rh = song.notes.filter(n => n.hand === 'RH').sort((x, y) => x.startBeat - y.startBeat);
  a.held += heldTicks(rh, eligible, 0);
  a.heldC4 += heldTicks(rh, eligible, 60);
  a.heldG4 += heldTicks(rh, eligible, 67);

  // A rolled grip has one written onset and multiple performed key-downs.
  // Count by written bar, so a laid-back hand and a pickup keep their identity.
  const grips = new Map<string, PianoNoteEvent[]>();
  for (const n of rh) {
    assert.ok(n.gridTick !== undefined);
    if (n.articulation === 'passing' || (n.compFlags ?? 0) & COMP_GRACE) {
      if (eligible[Math.floor(n.gridTick / BAR)]) ++a.ornaments;
      continue;
    }
    const key = [n.chordId, n.groupId, n.gridTick].join('/');
    if (!grips.has(key)) grips.set(key, []);
    grips.get(key)!.push(n);
  }
  const first = new Map<string, number>(), previous = new Map<string, string>();
  const offbeat = cfg.groove === 'boombap' ? 1.5 * Q : cfg.groove === 'lofi_halftime' ? 2.5 * Q : -1;
  for (const grip of grips.values()) {
    const { chordId, gridTick } = grip[0];
    const pitches = grip.map(n => n.midi).sort((x, y) => x - y).join(',');
    const peak = Math.max(...grip.map(n => n.velocity));
    const initial = first.get(chordId);
    const repeated = previous.get(chordId) === pitches;
    // A chord may have been anticipated in an excluded bar.
    if (initial === undefined) first.set(chordId, peak);
    previous.set(chordId, pitches);
    if (!eligible[Math.floor(gridTick! / BAR)]) continue;
    const lastOff = Math.max(...grip.map(n => tick(n.startBeat + n.durationBeats)));
    const ms = (lastOff - tick(grip[0].startBeat)) * 60000 / (cfg.tempoBpm * Q);
    ++a.grips;
    a.voices += grip.length;
    if (grip.length > 1) {
      // The same key cannot sound twice in one grip. Measure emphasis
      // relative to the strongest other finger, independent of roll order.
      const high = grip.reduce((a, b) => a.midi > b.midi ? a : b);
      const restPeak = Math.max(...grip.filter(k => k !== high).map(k => k.velocity));
      ++a.blocks;
      a.topAccent += high.velocity - restPeak;
    }
    if (initial === undefined) {
      ++a.heads;
      a.headPeak += peak;
      a.headMs += ms;
      continue;
    }
    ++a.replies;
    a.replyPeak += peak;
    if (repeated) ++a.repeats;
    if (gridTick! % BAR === offbeat) {
      ++a.offbeats;
      a.offbeatNotes += grip.length;
      a.offbeatPeak += peak;
      a.offbeatDelta += peak - initial;
      a.offbeatMs += ms;
    }
  }
}

const measured = [...stats].filter(([, a]) => a.songs);
console.log(`Seeds 1..${count} · body groove/drive without fills · RH gates only · velocity = mean group peak`);
console.table(measured.map(([groove, a]) => ({
  groove, songs: a.songs, bars: a.bars, 'grips/bar': mean(a.grips, a.bars),
  'notes/grip': mean(a.voices, a.grips), 'ornaments/bar': mean(a.ornaments, a.bars),
  'top minus rest peak V': mean(a.topAccent, a.blocks),
  'held%': mean(100 * a.held, a.bars * BAR), '>=C4%': mean(100 * a.heldC4, a.bars * BAR),
  '>=G4%': mean(100 * a.heldG4, a.bars * BAR), 'head V': mean(a.headPeak, a.heads),
  'head ms': mean(a.headMs, a.heads), 'reply V': mean(a.replyPeak, a.replies),
  'same pitches/replies%': mean(100 * a.repeats, a.replies),
})));
console.log('Lo-Fi · same-chord replies on 2& or 3& · delta vs first RH grip of that chord');
console.table(measured.filter(([g]) => g === 'boombap' || g === 'lofi_halftime').map(([groove, a]) => ({
  groove, grid: groove === 'boombap' ? '2&' : '3&', replies: a.offbeats,
  'notes/grip': mean(a.offbeatNotes, a.offbeats), velocity: mean(a.offbeatPeak, a.offbeats),
  'delta V': mean(a.offbeatDelta, a.offbeats), 'gate ms': mean(a.offbeatMs, a.offbeats),
})));
