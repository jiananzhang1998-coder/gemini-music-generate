// bun scripts/audit-comp-continuity.ts [seed count] [--simple] [--controls] [--manual] [--auto-bass] [--seed=N] [--bars=21-28]
// Read-only audit of the workbench MIDI path. Times are 480 PPQN, bars are one-based.
import assert from 'node:assert/strict';
import { afePatterns } from '../src/engine/afeComp';
import { generateProgression } from '../src/engine/harmonyEngine';
import { compileMidiScore } from '../src/engine/midiExport';
import { MIDI_PPQN as Q, COMP_GRACE, COMP_RELEASE } from '../src/engine/midiNotes';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { TEMPLATE_STYLE_TAGS } from '../src/engine/templateTags';
import type { ProgressionResult } from '../src/engine/types';

const args = process.argv.slice(2);
const count = Number(args.find(v => !v.startsWith('--')) ?? 2000);
const only = Number(args.find(v => v.startsWith('--seed='))?.slice(7) ?? 0);
const range = args.find(v => v.startsWith('--bars='))?.slice(7).split('-').map(Number);
if (range) assert.ok(only && range.length === 2 && range.every(Number.isSafeInteger) && range[0] >= 1 && range[0] <= range[1],
  'Use --seed=N --bars=first-last (inclusive)');
const manual = args.includes('--manual');
const controls = args.includes('--controls');
assert.ok(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(only) && only >= 0);
const tick = (beats: number) => Math.round(beats * Q);
const ratio = (a: number, b: number) => b ? +(100 * a / b).toFixed(1) : null;
type Span = { on: number; off: number; lift: number };

// Match final onsets to the arranger for provenance, then use the actual MIDI gate & CC64.
// Treat depth 64 and 108 as full sustain until lift, a generous bound for half pedal.
function gates(song: ProgressionResult) {
  const owners = new Map(song.notes.map(n => [tick(n.startBeat) * 128 + n.midi, n]));
  const groups = new Map<string, Span[]>();
  const down = new Map<number, Span>();
  const ringing: Span[] = [];
  let pedal = false, matched = 0;
  for (const { tick: t, data: [status, pitch, vel] } of compileMidiScore(song).events) {
    if (status === 0xb2 && pitch === 64) {
      pedal = vel >= 64;
      if (!pedal) {
        for (const n of ringing) n.lift = t;
        ringing.length = 0;
      }
    } else if (status === 0x92 && vel) {
      const source = owners.get(t * 128 + pitch);
      assert.ok(source && !down.has(pitch));
      const n = { on: t, off: -1, lift: -1 };
      const bucket = groups.get(source.chordId) ?? [];
      bucket.push(n);
      groups.set(source.chordId, bucket);
      down.set(pitch, n);
      matched++;
    } else if (status === 0x82 || status === 0x92) {
      const n = down.get(pitch);
      assert.ok(n && t > n.on);
      n.off = n.lift = t;
      if (pedal) ringing.push(n);
      down.delete(pitch);
    }
  }
  assert.equal(matched, song.notes.length);
  assert.equal(down.size + ringing.length, 0);
  return groups;
}

// Merge the physical keys in chronological order, independent of chord ownership.
// A native upbeat may move to the next chord without changing the audible rest.
// This metric uses Note-Off only, so it can also be used when comparing dry takes.
function keySpans(groups: ReturnType<typeof gates>) {
  const spans: { on: number, off: number }[] = [];
  for (const {on, off} of [...groups.values()].flat().sort((a,b) => a.on - b.on)) {
    const prev = spans[spans.length-1];
    if (prev && prev.off >= on) prev.off = Math.max(prev.off, off);
    else spans.push({on, off});
  }
  return spans;
}

function rangeStats(spans: ReturnType<typeof keySpans>, first: number, last: number) {
  const start = (first-1)*4*Q, end = last*4*Q, rests: number[] = [];
  let held = 0, cursor = start;
  for (const n of spans) {
    if (n.off <= start || n.on >= end) continue;
    const on = Math.max(start, n.on);
    if (on - cursor >= Q) rests.push(on - cursor);
    cursor = Math.min(end, n.off);
    held += cursor - on;
  }
  if (end - cursor >= Q) rests.push(end - cursor);
  return { first, last, noteGateCoveragePct: ratio(held, end-start), longRestTicks: rests };
}

function slots(s: ProgressionResult, groups = gates(s)) {
  const fills = new Set(s.fillBars);
  return s.chords.map((c, i) => {
    const d = c.directive!;
    const notes = groups.get(c.id) ?? [];
    const start = tick(c.beatStart), end = tick(s.chords[i + 1]?.beatStart ?? s.totalBeats);
    const profile = s.songPalette!.sections[c.cycleIndex].profile;
    const body = !profile.startsWith('in_') && !profile.startsWith('out_');
    const fill = fills.has(c.bar);
    const playing = body && !d.hold && !d.bridgeBar && (d.drum === 'groove' || d.drum === 'drive');
    let internal = 0, held = 0, last = -1;
    for (const n of notes) {
      if (last >= 0) internal = Math.max(internal, n.on - last);
      held += Math.max(0, Math.min(end, n.lift) - Math.max(n.on, start, last));
      last = Math.max(last, n.lift);
    }
    const first = notes[0]?.on ?? -1;
    const release = Math.max(-1, ...notes.map(n => n.off));
    const score = [c.cycleIndex, c.timing?.scoreStart ?? c.beatStart, c.timing?.scoreDuration ?? c.durationBeats, c.symbol].join('/');
    return { c, score, start, end, profile, playing, fill, regular: playing && !fill, first, last, release,
      internal, held, code: c.afePatterns?.join('+') ?? 'hold', pickup: !!c.timing && c.timing.gridStart < c.timing.scoreStart };
  });
}

type Slot = ReturnType<typeof slots>[number];
// Re-generating can move a passing chord. Match the original written slots, never array indices.
function comparison(rows: Slot[]) {
  const byScore = new Map(rows.map((r,i) => [r.score, i]));
  return {
    slot(a: Slot) { return rows[byScore.get(a.score) ?? -1]; },
    gap(a: Slot, b: Slot, samePattern: boolean) {
      const i = byScore.get(a.score);
      if (i === undefined || rows[i+1]?.score !== b.score) return null;
      if (samePattern && (rows[i].code !== a.code || rows[i+1].code !== b.code)) return null;
      return gap(rows[i], rows[i+1]);
    },
  };
}
function gap(a: Slot, b: Slot) {
  return a.last < 0 || b.first < 0 ? null : Math.max(0, b.first - a.last);
}
function counters() {
  return { songs: 0, regularGateRests: 0, splitSlots: 0, splitLate: 0, notes: 0, noAttack: 0, dropRest: 0, regular: 0, empty: 0, total: 0, held: 0, inside1: 0, passing: 0,
    pedal: 0, dryCue: 0, pairs: 0, half: 0, one: 0, beforeHalf: 0, afterHalf: 0, rawOne: 0, changed: 0, changedOne: 0,
    fromFill: 0, fromFillOne: 0, longFillPaired: 0, longFillNoFill: 0, straightPaired: 0, straightOne: 0, normalOne: 0,
    short: 0, shortOne: 0, pickup: 0, pickupInside: 0, kick: 0, lock: 0, attacks: 0, odd16: 0, lh: 0, tops: 0, topOdd: 0,
    matchedPickup: 0, matchedInside: 0, straightPickupInside: 0, bassPairs: 0, bassOne: 0, noBassOne: 0,
    pickupPairs: 0, pickupEither: 0, straightEither: 0,
    repeatedA: 0, sameA: 0, rnbTag: 0, primaryLoFi: 0, template: {} as Record<string,number>,
    examples: [] as string[], gaps: [] as number[] };
}
const totals = new Map<string, ReturnType<typeof counters>>();
function bucket(key: string) {
  if (!totals.has(key)) totals.set(key, counters());
  return totals.get(key)!;
}
function inspect(seed: number, pattern?: { id: number; code: string }) {
  const cfg = resolveSeedToConfig(seed);
  if (pattern) { cfg.autoSectionArrangement = false; cfg.afePattern = pattern.id; }
  if (args.includes('--simple')) cfg.textureComplexity = 'simple';
  if (args.includes('--auto-bass')) cfg.bassMode = 'auto';
  const s = generateProgression(cfg);
  const groove = cfg.groove;
  const groups = gates(s), rows = slots(s, groups), spans = keySpans(groups);
  if (range) {
    assert.ok(range[1] <= s.totalBars);
    console.log(seed, pattern?.code ?? groove, rangeStats(spans, range[0], range[1]));
  }
  const control = (opts: Partial<typeof cfg>) => controls
    ? comparison(slots(generateProgression({ ...cfg, ...opts }))) : null;
  const withoutFills = control({ drumFillEnabled: false });
  const straight = control({ rhythmicDisplacement: false });
  const noBass = control({ bassMode: 'off' });
  const g = bucket(pattern ? groove + '/' + pattern.code : groove);
  g.songs++;
  for (let i = 1; i < spans.length; ++i) {
    const prev = spans[i-1].off, next = spans[i].on;
    if (next - prev < Q) continue;
    const first = Math.floor(prev / (4*Q))+1, last = Math.floor(next / (4*Q))+1;
    const within = rows.filter(r => r.c.bar >= first && r.c.bar <= last);
    if (within.length && within.every(r => r.regular && r.c.cycleIndex === within[0].c.cycleIndex))
      ++g.regularGateRests;
  }
  for (const r of rows) {
    if (!r.regular || (r.c.timing?.scoreStart ?? r.c.beatStart) % 4 !== 2) continue;
    ++g.splitSlots;
    if (r.first >= r.start + Q) ++g.splitLate;
  }
  g.notes += s.notes.length;
  const template = s.songPalette!.templateA;
  g.template[template] = (g.template[template] ?? 0) + 1;
  const tags: readonly string[] = TEMPLATE_STYLE_TAGS[template];
  if (tags.includes('rnb')) g.rnbTag++;
  if (tags[0] === 'boombap') g.primaryLoFi++;
  const regularIds = new Set(rows.filter(r => r.regular).map(r => r.c.id));
  const regularBars = new Set(rows.filter(r => r.regular).map(r => r.c.bar));
  const bass = s.bassNotes.map(n => tick(n.startBeat));
  for (const d of s.drums) {
    if (!regularBars.has(d.bar)) continue;
    if (d.piece === 'kick') {
      g.kick++;
      if (bass.some(t => Math.abs(t - tick(d.startBeat)) <= 5)) g.lock++;
    }
    if (['closed_hat','open_hat','ride','pedal_hat','ride_bell'].includes(d.piece)) {
      g.tops++;
      // beatInBar has already been swung. Use the source step for the hats and ride.
      if (Number(d.id.match(/-s(\d+)-/)?.[1] ?? 0) % 2) g.topOdd++;
    }
  }
  const attacks = new Set<number>(), dry = new Set<string>(), lh = new Set<string>();
  for (const n of s.notes) {
    if (!regularIds.has(n.chordId)) continue;
    if (n.hand === 'LH') lh.add(n.chordId);
    if (n.articulation === 'passing') g.passing++;
    if ((n.compFlags ?? 0) & (COMP_RELEASE | COMP_GRACE)) dry.add(n.chordId);
    if (!((n.compFlags ?? 0) & COMP_GRACE)) attacks.add(n.gridTick!);
  }
  g.lh += lh.size;
  g.dryCue += dry.size;
  g.pedal += s.pedals.filter(p => regularIds.has(p.chordId)).length;
  g.attacks += attacks.size;
  g.odd16 += [...attacks].filter(t => Math.round(t / 120) % 2).length;
  const a1 = rows.find(r => r.profile === 'A1' && r.regular);
  const a2 = rows.find(r => r.profile === 'A2' && r.regular);
  if (a1 && a2) { g.repeatedA++; if (a1.code === a2.code) g.sameA++; }
  for (const [i, a] of rows.entries()) {
    const b = rows[i+1];
    if (pattern && a.regular) assert.equal(a.code, pattern.code);
    const metrics = pattern || !a.regular ? [g] : [g, bucket('pattern/' + a.code)];
    if (a.first < 0 && a.c.directive?.hold !== 2) {
      g.noAttack++;
      if (a.c.directive?.drum === 'drum_drop' && a.c.directive.bridgeBar &&
          (a.c.timing?.scoreStart ?? a.c.beatStart) % 4 >= 2) g.dropRest++;
    }
    if (a.regular) for (const m of metrics) {
      m.regular++;
      if (a.first < 0) m.empty++;
      m.total += a.end - a.start;
      m.held += a.held;
      if (a.internal >= Q) m.inside1++;
      if (a.pickup) {
        m.pickup++;
        if (a.internal >= Q) m.pickupInside++;
        const v = straight?.slot(a);
        if (v && !v.pickup && v.code === a.code && v.regular && v.first >= 0 && a.first >= 0) {
          m.matchedPickup++;
          if (a.internal >= Q) m.matchedInside++;
          if (v.internal >= Q) m.straightPickupInside++;
        }
      }
    }
    const pause = b && gap(a,b);
    if (only) {
      console.log([seed, groove, a.profile, a.c.bar, a.c.symbol, a.code, a.fill ? 'fill' : a.c.directive?.drum,
        'start',a.start,'first',a.first,'release',a.release,'lift',a.last,'internal',a.internal,'next',pause ?? '-',
        ...(controls && b ? ['noFillNext',withoutFills!.gap(a,b,false) ?? '-', 'noBassNext',noBass!.gap(a,b,true) ?? '-',
          'noShiftInternal',straight!.slot(a)?.internal ?? '-', 'noShiftNext',straight!.gap(a,b,true) ?? '-'] : [])].join(' '));
    }
    if (!b) break;
    if (pause === null) continue;
    if (a.fill && a.playing && b.regular && b.c.cycleIndex === a.c.cycleIndex) {
      g.fromFill++;
      if (pause >= Q) g.fromFillOne++;
      if (withoutFills && pause >= Q) {
        const alt = withoutFills.gap(a,b,false);
        if (alt !== null) { g.longFillPaired++; if (alt >= Q) g.longFillNoFill++; }
      }
    }
    if (!a.regular || !b.regular || a.c.cycleIndex !== b.c.cycleIndex) continue;
    for (const m of metrics) {
      m.pairs++;
      m.gaps.push(pause);
      if (b.first - a.release >= Q) m.rawOne++;
      if (pause >= Q / 2) m.half++;
      if (pause >= Q) {
        m.one++;
        if (a.end - a.last >= Q / 2) m.beforeHalf++;
        if (b.first - a.end >= Q / 2) m.afterHalf++;
        if (m.examples.length < 3) m.examples.push('#' + seed + '/b' + a.c.bar + '/' + pause);
      }
      if (a.code !== b.code) { m.changed++; if (pause >= Q) m.changedOne++; }
      if ((a.c.timing?.scoreDuration ?? a.c.durationBeats) < 4 || (b.c.timing?.scoreDuration ?? b.c.durationBeats) < 4) {
        m.short++; if (pause >= Q) m.shortOne++;
      }
      if (straight) {
        const alt = straight.gap(a,b,true);
        if (alt !== null) {
          m.straightPaired++;
          if (pause >= Q) m.normalOne++;
          if (alt >= Q) m.straightOne++;
          // A pickup can relocate a rest from before the first grip to just after it.
          const dest = straight.slot(b);
          if (b.pickup && !dest.pickup) {
            m.pickupPairs++;
            if (Math.max(pause,b.internal) >= Q) m.pickupEither++;
            if (Math.max(alt,dest.internal) >= Q) m.straightEither++;
          }
        }
      }
      if (noBass) {
        const alt = noBass.gap(a,b,true);
        if (alt !== null) {
          m.bassPairs++;
          if (pause >= Q) m.bassOne++;
          if (alt >= Q) m.noBassOne++;
        }
      }
    }
  }
}
for (let seed = only || 1; seed <= (only || count); seed++) {
  if (manual) for (const p of afePatterns(resolveSeedToConfig(seed).groove)) inspect(seed,p);
  else inspect(seed);
}
const report = [...totals].sort(([a],[b]) => a.localeCompare(b)).map(([id,m]) => {
  const {gaps, ...metrics} = m;
  gaps.sort((a,b) => a-b);
  const common = {id, regular:m.regular, empty:m.empty, pairs:m.pairs, one:m.one, examples:m.examples,
    p90: gaps[Math.floor((gaps.length-1)*0.9)], coveragePct: ratio(m.held,m.total),
    internal1Pct: ratio(m.inside1,m.regular), halfPct: ratio(m.half,m.pairs), onePct: ratio(m.one,m.pairs),
    matchedPickup:m.matchedPickup, matchedInside:m.matchedInside, straightPickupInside:m.straightPickupInside,
    pickupPairs:m.pickupPairs, pickupEither:m.pickupEither, straightEither:m.straightEither };
  if (id.startsWith('pattern/')) return common;
  return {...metrics, ...common, fill1Pct: ratio(m.fromFillOne,m.fromFill),
    lockPct: ratio(m.lock,m.kick), odd16Pct: ratio(m.odd16,m.attacks)};
});
if (!only) console.log(JSON.stringify(report, null, 2));
