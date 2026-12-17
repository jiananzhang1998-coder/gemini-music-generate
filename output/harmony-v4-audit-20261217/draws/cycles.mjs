// bun output/harmony-v4-audit-20261217/draws/cycles.mjs > output/harmony-v4-audit-20261217/draws/cycles.json
// Exercise the actual workbench selector. Pass the whole filter object on each call.
import assert from 'node:assert/strict';
import { rollSeed } from '../../../src/workbenchSeed';
import { GROOVE_MODE_META, GROOVE_MODES } from '../../../src/engine/corpus100';
import { createArrangementPlan } from '../../../src/engine/harmonyEngine';
import { inspectSeedFunnel, resolveSeedToConfig, seedMatchesInvariants } from '../../../src/engine/seedFunnel';
import { STYLES, SONG_FORM_SKELETONS } from '../../../src/engine/sectionArrangement';

const origin = 202604;
const styles = STYLES.map(style => ({style}));
const modes = STYLES.flatMap(style => [false, true].map(songMinor => ({style, songMinor})));
const all = [];
for (const groove of GROOVE_MODES) {
  const style = GROOVE_MODE_META[groove].bankGroove;
  for (const songMinor of [false, true]) {
    for (const textureComplexity of ['simple', 'complex']) {
      for (let keyRootPc = 0; keyRootPc < 12; ++keyRootPc) {
        all.push({style, groove, songMinor, textureComplexity, keyRootPc});
      }
    }
  }
}
assert.deepEqual([styles.length, modes.length, all.length], [5, 10, 480]);

function palette(seed) {
  const {songForm, templateA: A, templateB, templateC: C} = inspectSeedFunnel(seed);
  const B = SONG_FORM_SKELETONS[songForm].some(s => s.startsWith('B')) ? templateB : null;
  return {seed, songForm, A, B, C};
}

function opening(seed) {
  const plan = createArrangementPlan(resolveSeedToConfig(seed));
  const index = plan.songPalette.sections.find(s => s.profile === 'A1').cycleIndex;
  return plan.slots.filter(s => s.harmony.cycleIndex === index)
    .map(({harmony: c, timing: t}) => [c.symbol, c.rootPc, c.bassPc, c.qualityId, t.scoreDuration]);
}

function follow(filters) {
  let seed = origin;
  const seen = new Map();
  while (!seen.has(seed)) {
    seen.set(seed, seen.size);
    const next = rollSeed(seed, filters);
    assert.ok(next && next !== seed && seedMatchesInvariants(next, filters));
    seed = next;
  }
  const cycleStartAtRoll = seen.get(seed);
  const firstRepeatAtRoll = seen.size;
  const cycle = [...seen.keys()].slice(cycleStartAtRoll).map(palette);
  const period = cycle.length;
  assert.equal(period, firstRepeatAtRoll - cycleStartAtRoll);
  assert.equal(rollSeed(cycle.at(-1).seed, filters), cycle[0].seed);
  const count = key => new Set(cycle.map(key).filter(v => v !== null)).size;
  return {filters, cycleStartAtRoll, firstRepeatAtRoll, period, firstCycleSeed: seed,
    uniqueA: count(x => x.A), uniqueB: count(x => x.B), uniqueC: count(x => x.C),
    uniqueABC: count(x => [x.A, x.B, x.C].join('/')),
    songsWithoutB: cycle.filter(x => !x.B).length,
    cycle};
}

function summary(rows) {
  const shortest = Math.min(...rows.map(r => r.period));
  const count = predicate => rows.filter(predicate).length;
  return {cases: rows.length, shortest, longest: Math.max(...rows.map(r => r.period)),
    period2: count(r => r.period === 2), periodAtMost5: count(r => r.period <= 5),
    constantA: count(r => r.uniqueA === 1), constantC: count(r => r.uniqueC === 1),
    constantABC: count(r => r.uniqueABC === 1)};
}

function group(filters) {
  const rows = filters.map(follow);
  const totals = summary(rows);
  const byStyle = Object.fromEntries(STYLES.map(style => [
    style, summary(rows.filter(r => r.filters.style === style)),
  ]));
  // Include all tied shortest cases. Each seed is given in playback order,
  // with the first seed appended once to show the closing step.
  const cases = rows.map(({cycle, ...r}) => {
    if (r.uniqueA === 1) {
      r.renderedA1 = cycle.map(({seed}) => ({seed, chords: opening(seed)}));
      r.uniqueRenderedA1 = new Set(r.renderedA1.map(x => JSON.stringify(x.chords))).size;
    }
    if (r.period <= 5 || r.period === totals.shortest || r.uniqueA === 1 || r.uniqueC === 1) {
      r.orderThroughFirstRepeat = [...cycle.map(c => c.seed), cycle[0].seed];
      if (r.period <= 5) r.cyclePalettes = cycle;
    }
    return r;
  });
  return {totals, byStyle, cases};
}

console.log(JSON.stringify({
  origin,
  method: [
    '第 0 次为初始编号 202604。从第 1 次起，每次向工作台 rollSeed 传入同一组完整条件。',
    'cycleStartAtRoll 为首次进入循环的次序。firstRepeatAtRoll 为首次抽到先前编号的次序。两者之差为周期 period。',
    '不同原谱数只统计环内。无 B 的曲式按 B 为空处理。uniqueABC 对 A、B、C 原谱编号组合去重，不含调高、节奏、音色或后续和声修改。',
    'orderThroughFirstRepeat 从首次入环的编号开始，按重抽顺序列到首次重复，末项等于首项。',
    '仅对 A 原谱固定的组额外检查最终和声。renderedA1 按和弦符号、根音、低音、和弦性质和拍长列出 A1 段各槽。',
    '每组只从一个固定编号出发。条件组合的个数不能当作随机用户落进短循环的概率。'
  ],
  styleOnly: group(styles), styleAndMode: group(modes), allFive: group(all),
}, null, 2));
