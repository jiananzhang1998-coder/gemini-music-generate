// Run with bun final-roots.mjs 50000 > final-roots.json
// Only first statements of A/B/C, in the finalized score. Count each role once per song.
import assert from 'node:assert/strict';
import {createArrangementPlan} from '../../../src/engine/harmonyEngine';
import {inspectSeedFunnel, resolveSeedToConfig} from '../../../src/engine/seedFunnel';

const songs = Number(process.argv[2] ?? 50000);
assert.ok(Number.isSafeInteger(songs) && songs > 0 && songs <= 0xffffffff);
const groups = new Map(), within = new Map();
const round = x => Number(x.toFixed(7));
const rate = (n, d) => d ? round(n / d) : null;
function ensure(map, id, make) {
  if (!map.has(id)) map.set(id, make());
  return map.get(id);
}
function series() {
  return {counts: new Map(), n: 0, repeats: 0, prev: null, run: 0, longest: 0};
}
function add(s, value, seed) {
  const item = ensure(s.counts, value, () => ({n: 0, seed}));
  item.n++;
  s.n++;
  if (s.prev === value) { s.repeats++; s.run++; }
  else { s.prev = value; s.run = 1; s.first = seed; }
  if (s.run > s.longest) {
    s.longest = s.run;
    s.example = {value, first: s.first, last: seed};
  }
}
function report(s) {
  const ranked = [...s.counts].sort((a,b) => b[1].n - a[1].n);
  const top = ranked.slice(0,3).map(([value,{n, seed}]) => ({value, n, share: rate(n,s.n), seed}));
  return {unique: ranked.length, top, repeats: s.repeats, adjacent: rate(s.repeats, s.n - 1),
    sumP2: round(ranked.reduce((sum,[,item]) => sum + (item.n/s.n)**2,0)),
    longest: s.longest, example: s.example};
}
const pairs = ['AB','AC','BC'];
function checkWithin(key, data, seed) {
  const s = ensure(within,key,() => ({songs:0, any:0, pairs: {}}));
  s.songs++;
  let hit = false;
  for (const pair of pairs) {
    const a = data[pair[0]], b = data[pair[1]];
    if (!a || !b) continue;
    const row = s.pairs[pair] ??= {songs: 0, roots: 0, chords: 0};
    row.songs++;
    if (a.roots === b.roots) {
      row.roots++; hit = true;
      row.example ??= {seed, roots: a.roots};
      if (a.chords === b.chords) row.chords++;
    }
  }
  if (hit) s.any++;
}
let slots = 0, checks = 0;
for (let seed = 1; seed <= songs; ++seed) {
  const snap = inspectSeedFunnel(seed);
  const plan = createArrangementPlan(resolveSeedToConfig(seed));
  const p = plan.songPalette;
  assert.ok(p.style === snap.style && p.isMinor === snap.songMinor && p.form === snap.songForm &&
    p.templateA === snap.templateA && p.templateB === snap.templateB && p.templateC === snap.templateC, 'palette '+seed);
  slots += plan.slots.length;
  const mode = snap.songMinor ? 'minor' : 'major';
  const results = {};
  let beat = 0, i = 0;
  for (const sec of p.sections) {
    const role = sec.slotRef, start = beat;
    beat += sec.bars*4;
    if (!['A','B','C'].includes(role) || results[role]) continue;
    assert.ok(sec.template === snap['template'+role] && sec.bars >= 4);
    const roots = [], chords = [];
    for (let b = start; b < start+16; b += 4) {
      while (i+1 < plan.slots.length && plan.slots[i+1].timing.scoreStart <= b) ++i;
      const {timing:t,harmony:c} = plan.slots[i];
      assert.ok(t.scoreStart <= b && t.scoreStart + t.scoreDuration > b && c.cycleIndex === sec.cycleIndex, 'beat '+seed+'/'+b);
      const root = (c.rootPc - snap.keyRootPc + 12) % 12;
      roots.push(root); chords.push(root + ':' + c.qualityId);
    }
    const v = results[role] = {roots: roots.join(' '), chords: chords.join(' ')};
    for (const key of [p.style+'/'+mode+'/'+role,p.style+'/both/'+role]) {
      const group = ensure(groups, key, () => ({roots:series(), chords:series()}));
      add(group.roots,v.roots,seed); add(group.chords,v.chords,seed);
    }
    ++checks;
  }
  assert.ok(results.A && results.C && !!results.B === (p.form !== 'cycle_arc') && beat === plan.totalBeats);
  for (const key of ['all', p.style+'/both', p.style+'/'+mode]) checkWithin(key,results,seed);
}
const ordered = (map, format) => Object.fromEntries([...map.keys()].sort().map(k=>[k,format(map.get(k))]));
console.log(JSON.stringify({songs, slots, checks,
  groups: ordered(groups,v=>({songs:v.roots.n,roots:report(v.roots),chords:report(v.chords)})),
  within: ordered(within,s=>({...s,anyRate:rate(s.any,s.songs)}))},null,2));
