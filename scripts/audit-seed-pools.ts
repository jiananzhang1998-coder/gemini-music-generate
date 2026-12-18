// bun scripts/audit-seed-pools.ts [count | --seed=N]
// The sample is generated from bare seeds. A separate controlled Groove swap
// measures the dependence of form and comp on the selected groove.
import assert from 'node:assert/strict';
import { drumProgram, GROOVE_MODE_META, GROOVE_STYLE_META } from '../src/engine/corpus100';
import { createArrangementPlan, generateProgression, getTemplateArrangementProfile, TEMPLATE_META, TEMPLATE_ORDER } from '../src/engine/harmonyEngine';
import { GROOVE_PAD_POOLS } from '../src/engine/padEngine';
import {
  BRIDGE_LABELS, BRIDGE_POOLS, INTRO_IDS, INTRO_WEIGHTS, OUTRO_IDS, OUTRO_WEIGHTS,
  SONG_FORM_SKELETONS, STYLES, STYLE_FORM_OPTIONS, STYLE_INTRO_POOLS, STYLE_OUTRO_POOLS,
} from '../src/engine/sectionArrangement';
import {
  getGrooveBpmRange, inspectSeedFunnel, isTemplateInPool,
  resolveSeedToConfig, seedMatchesInvariants, STYLE_FORM_WEIGHTS, type SeedInvariants,
} from '../src/engine/seedFunnel';
import { rollSeed } from '../src/workbenchSeed';
import { getRoleHarmonyPool, rootOverlapCount } from '../src/engine/songAssembler';
import { isMinorTemplate } from '../src/engine/songForms';
import { getUnifiedCompPool, getUnifiedDrumPool } from '../src/engine/styleRoller';
import { templateHasRole, templateHasStyle } from '../src/engine/templateTags';
import { COMP_BUTTON, type GrooveStyleBankId, type ResolvedSongFormId, type SongPalette, type TemplateId } from '../src/engine/types';

const input = process.argv[2] ?? '2000';
const single = input.startsWith('--seed=');
const last = Number(single ? input.slice(7) : input);
assert.ok(process.argv.length <= 3 && Number.isSafeInteger(last) && last > 0 && last <= 0xffff_ffff,
  'Use bun scripts/audit-seed-pools.ts [count | --seed=N]');
const first = single ? last : 1;
const roles = ['A', 'B', 'C'] as const;
const examples = new Map<string, string>();
function example(kind: string, seed: number, details: string) {
  if (!examples.has(kind)) examples.set(kind, '#' + seed + ' ' + details);
}

// Compare menu candidates to positive weights and to the search cache.
function weighted(ids: readonly string[], weights: readonly number[], menu: readonly string[]) {
  assert.equal(weights.length, ids.length);
  assert.equal(weights.reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(ids.filter((_, i) => weights[i] > 0).sort(), [...menu].sort());
}
const eligible = new Set<TemplateId>(), used = new Set<TemplateId>();
function rolePools(style: GrooveStyleBankId, minor: boolean, form?: ResolvedSongFormId) {
  // Check the automatic head tier independently of the seed resolver.
  const profile = getTemplateArrangementProfile;
  const available = TEMPLATE_ORDER.filter(id => templateHasStyle(id, style) && isMinorTemplate(id) === minor);
  const heads = available.filter(id => templateHasRole(id, 'A') && TEMPLATE_META[id].bars <= 8);
  const blues = form === 'jazz_blues';
  const tails = available.filter(id => templateHasRole(id, 'B') && (TEMPLATE_META[id].bars === 12) === blues);
  const tier = (a: TemplateId) => Math.max(0, ...tails.map(b => {
    if (a === b || rootOverlapCount(profile(a).rootFingerprint, profile(b).rootFingerprint) >= 3) return 0;
    return !blues && profile(a).startRoot !== profile(b).startRoot ? 2 : 1;
  }));
  const best = form && form !== 'cycle_arc' ? Math.max(...heads.map(tier)) : 0;
  return roles.map(role => {
    const pool = getRoleHarmonyPool(style, minor, role, TEMPLATE_ORDER, id => TEMPLATE_META[id].bars, form);
    for (const id of TEMPLATE_ORDER) {
      const bars = TEMPLATE_META[id].bars;
      const blues = style === 'jazz' && role === 'B';
      const fits = bars === 12 ? blues && (!form || form === 'jazz_blues')
        : [4, 8].includes(bars) && !(blues && form === 'jazz_blues');
      const allowed = templateHasStyle(id, style) && isMinorTemplate(id) === minor &&
        templateHasRole(id, role) && fits && !(role === 'B' && form === 'cycle_arc') &&
        (role !== 'A' || tier(id) >= best);
      const label = [style, form ?? 'all', minor ? 'minor' : 'major', role, id].join('/');
      assert.equal(pool.includes(id), allowed, label + ' menu');
      assert.equal(isTemplateInPool(style, minor, role, id, form), allowed, label + ' search');
      if (allowed && form) eligible.add(id);
    }
    return pool;
  });
}
const banks = STYLES.map((style, i) => {
  const forms = STYLE_FORM_OPTIONS[style].map(f => f.id);
  weighted(forms, STYLE_FORM_WEIGHTS[style], forms);
  weighted(INTRO_IDS, INTRO_WEIGHTS[i], STYLE_INTRO_POOLS[style]);
  weighted(OUTRO_IDS, OUTRO_WEIGHTS[i], STYLE_OUTRO_POOLS[style].filter(x => x !== 'none'));
  return { style, forms, grooves: GROOVE_STYLE_META[style].grooves,
    pools: [rolePools(style, false), rolePools(style, true)],
    byForm: new Map(forms.map(form => [form, [rolePools(style, false, form), rolePools(style, true, form)]])),
    stats: { songs: 0, simple: 0, complex: 0, groove1: 0, groove2: 0, minor: 0, intro: 0, outro: 0, noB: 0, aliasIntro: 0, aliasOutro: 0,
      sections: 0, edgeDiff: 0, energyDiff: 0, bars: 0, barDiff: 0, bridges: 0, shifts: 0, matched: 0, swapFrame: 0, swapComp: 0,
      pc24Draw: 0, pcApplicable: 0, pcUsed: 0, pc24Used: 0, padDraw: 0, padPlanned: 0, padPlayed: 0,
      fills: 0, fillsPlayed: 0, extraComp: 0, bluesMajor: 0, bluesMinor: 0 },
  };
});
assert.deepEqual(eligible, new Set(TEMPLATE_ORDER), 'every source fits at least one legal form');

function frame(p: SongPalette) {
  return [p.style, p.isMinor, p.form, p.intro, p.outro, p.arc, p.templateA, p.templateB, p.templateC,
    p.sections.map(s => [s.profile, s.slotRef, s.template, s.bars])];
}

const extraCodes = new Set<string>();
for (let seed = first; seed <= last; seed++) {
  const snap = inspectSeedFunnel(seed);
  const { style, groove, songMinor, songForm, drumKitVariant, popBKitProgram, padAssigned, textureComplexity } = snap;
  const bank = banks[snap.styleIndex], n = bank.stats;
  const cfg = resolveSeedToConfig(seed);
  const song = generateProgression(cfg);
  const plan = song.arrangementPlan!, p = song.songPalette!;
  const tag = '#' + seed + ' ' + style + '/' + groove;
  assert.equal(bank.style, style, tag);
  assert.equal(GROOVE_MODE_META[groove].bankGroove, style, tag);
  assert.ok(bank.grooves.includes(groove) && bank.forms.includes(songForm), tag);
  const { min, max } = getGrooveBpmRange(groove);
  assert.ok(snap.tempoBpm >= min && snap.tempoBpm <= max && (snap.tempoBpm - min) % 2 === 0, tag);
  assert.deepEqual([cfg.seed, cfg.groove, cfg.tempoBpm, cfg.keyRootPc, cfg.drumKitVariant, cfg.popBKitProgram, cfg.padEnabled],
    [seed, groove, snap.tempoBpm, snap.keyRootPc, drumKitVariant, popBKitProgram, padAssigned], tag);
  assert.deepEqual([p.style, p.isMinor, p.form, p.intro, p.outro, p.arc, p.templateA, p.templateB, p.templateC],
    [style, songMinor, songForm, snap.introMode, snap.outroMode, snap.dynamicArc, snap.templateA, snap.templateB, snap.templateC], tag);
  assert.ok(INTRO_WEIGHTS[snap.styleIndex][INTRO_IDS.indexOf(p.intro)] > 0, tag + ' intro');
  assert.ok(OUTRO_WEIGHTS[snap.styleIndex][OUTRO_IDS.indexOf(p.outro)] > 0, tag + ' outro');
  const body = SONG_FORM_SKELETONS[songForm];
  const selectedPools = bank.byForm.get(songForm)![+songMinor];
  if (songForm === 'jazz_blues') {
    assert.equal(style, 'jazz', tag);
    assert.equal(p.templateB, songMinor ? 'jazz_12_minor_blues' : 'jazz_12_bebop_blues', tag);
    n[songMinor ? 'bluesMinor' : 'bluesMajor']++;
  }
  const profiles = [...(p.intro === 'none' ? [] : ['in_' + p.intro]), ...body,
    ...(p.outro === 'none' ? [] : ['out_' + p.outro])];
  assert.deepEqual(p.sections.map(s => s.profile), profiles, tag + ' skeleton');
  n.songs++;
  n[textureComplexity]++;
  assert.equal(cfg.textureComplexity, textureComplexity, tag + ' complexity');
  assert.equal(cfg.bassMode, style === 'pianosong' ? 'auto' : 'on', tag + ' bass');
  assert.ok(cfg.drumsEnabled && cfg.drumFillEnabled && cfg.autoSectionArrangement, tag + ' auto arrangement');
  assert.equal(cfg.afePattern, 0, tag + ' automatic comp');
  assert.equal(cfg.padProgram, 'auto', tag + ' automatic pad');
  const conditions = { style, groove, songMinor, keyRootPc: cfg.keyRootPc, textureComplexity };
  const fresh = rollSeed(seed, conditions);
  assert.ok(fresh && fresh !== seed && seedMatchesInvariants(fresh, conditions), tag + ' strict reroll');
  n.matched++;

  n[groove === bank.grooves[0] ? 'groove1' : 'groove2']++;
  n.minor += +songMinor;
  n.intro += +(p.intro !== 'none');
  n.outro += +(p.outro !== 'none');
  const hasB = body.some(profile => profile.startsWith('B'));
  if (!hasB) {
    n.noB++;
    assert.equal(p.templateB, p.templateA, tag + ' absent B');
    assert.ok(!seedMatchesInvariants(seed, { templateB: p.templateB }), tag + ' phantom B lock');
    example('B 占位', seed, p.form + ' A=B=' + p.templateA + ' ' + p.sections.map(s => s.label).join(' '));
  }
  const locks: SeedInvariants = { ...conditions, songForm, drumKitVariant, popBKitProgram,
    tempoBpm: snap.tempoBpm, keyRootPc: snap.keyRootPc, introMode: p.intro, outroMode: p.outro, dynamicArc: p.arc,
    templateA: p.templateA, templateB: hasB ? p.templateB : undefined, templateC: p.templateC };
  assert.ok(seedMatchesInvariants(seed, locks), tag + ' full locks');
  assert.ok(!seedMatchesInvariants(seed, { ...locks, songMinor: !songMinor }), tag + ' inverted mode');
  assert.ok(!seedMatchesInvariants(seed, { ...locks, popBKitProgram: popBKitProgram === 24 ? 16 : 24 }), tag + ' raw PC lock');
  assert.equal(song.sectionPlan!.sections.length, profiles.length, tag);
  assert.equal(p.sections.reduce((sum, s) => sum + s.bars, 0), song.totalBars, tag);
  for (const [i, sec] of p.sections.entries()) {
    const { firstBar, lastBar } = song.sectionPlan!.sections[i];
    const bars = plan.bars.slice(firstBar - 1, lastBar);
    assert.ok(bars.length === sec.bars && sec.directives.length === sec.bars && bars.every(b => b.section === i), tag);
    if (sec.slotRef === 'intro' || sec.slotRef === 'outro') {
      const intro = sec.slotRef === 'intro';
      assert.equal(sec.template, intro ? p.templateIntro : p.templateOutro, tag);
      // Comparing IDs alone would misidentify the source of an edge.
      if (!hasB && sec.template === p.templateB) n[intro ? 'aliasIntro' : 'aliasOutro']++;
    } else {
      assert.equal(sec.slotRef, sec.profile[0], tag);
      assert.equal(sec.template, p[`template${sec.slotRef}`], tag);
      assert.ok(selectedPools[roles.indexOf(sec.slotRef)].includes(sec.template), tag + ' ' + sec.profile);
      assert.equal(sec.bars, songForm === 'jazz_blues' && sec.slotRef === 'B' ? 12 : 8, tag);
      assert.equal(song.sectionPlan!.phrases.filter(x => x.sectionIndex === i).length, sec.bars / 4, tag);
      used.add(sec.template);
    }
    n.sections++;
    if (sec.bridge) {
      assert.ok(BRIDGE_POOLS[style].some(id => BRIDGE_LABELS[id] === sec.bridge), tag + ' bridge');
      n.bridges++;
    }
    if (sec.modalShiftSemitones) n.shifts++;
    n.bars += bars.length;
    const differences = bars.filter((b, k) => Math.abs(b.energy - sec.directives[k].energy) > 1e-6);
    n.barDiff += differences.length;
    if (differences.some(b => b.bar === firstBar || b.bar === lastBar)) n.edgeDiff++;
    if (differences.length) {
      n.energyDiff++;
      const { bar, energy } = differences[0];
      example('指令与落谱能量不同', seed, sec.profile + ' bar ' + bar + ' ' + sec.directives[bar - firstBar].energy.toFixed(3) + ' → ' + energy.toFixed(3));
    }
  }

  // Controlled intervention, not a search result. Hold even BPM fixed to
  // isolate the groove input, although it can be outside its sibling's range.
  const sibling = bank.grooves.find(g => g !== groove)!;
  const alt = createArrangementPlan({ ...cfg, groove: sibling });
  if (JSON.stringify(frame(p)) !== JSON.stringify(frame(alt.songPalette!))) {
    n.swapFrame++;
    example('只换 groove 改变骨架', seed, groove + ' → ' + sibling);
  }
  if (plan.bars.some((b, j) => b.comp.pattern !== alt.bars[j]?.comp.pattern)) n.swapComp++;

  // A PC match alone is insufficient. The kit must respond to the selector.
  const kit = plan.kit;
  assert.equal(kit.groove, groove, tag);
  assert.equal(kit.variant, drumKitVariant, tag);
  const menuKit = getUnifiedDrumPool(groove, popBKitProgram).find(k => k.drumKitVariant === drumKitVariant)!;
  assert.equal(song.drumProgram, menuKit.program, tag + ' drum program');
  const applies = drumProgram(kit, 16) !== drumProgram(kit, 24);
  n.pc24Draw += +(popBKitProgram === 24);
  if (applies) {
    n.pcApplicable++;
    assert.equal(song.drumProgram, popBKitProgram, tag + ' Pop B');
    if (song.drums.length) { n.pcUsed++; n.pc24Used += +(popBKitProgram === 24); }
  } else if (popBKitProgram !== song.drumProgram) {
    example('Pop B 抽值不适用', seed, groove + ' ' + kit.code + ' 抽 PC' + popBKitProgram + ' 鼓轨 PC' + song.drumProgram);
  }
  const padPool = GROOVE_PAD_POOLS[groove][+songMinor];
  assert.ok(padPool.includes(plan.pad.program), tag + ' PAD pool');
  assert.equal(plan.pad.active, padAssigned, tag + ' PAD assignment');
  assert.ok(!song.padNotes.length || (plan.pad.active && song.padProgram === plan.pad.program), tag + ' PAD notes');
  n.padDraw += +padAssigned;
  n.padPlanned += +plan.pad.active;
  n.padPlayed += +(song.padNotes.length > 0);
  const comp = getUnifiedCompPool(groove).filter(c => c.afePattern);
  const fillBars = new Set(song.drums.filter(d => d.isFill).map(d => d.bar));
  const directives = p.sections.flatMap(s => s.directives);
  for (const b of plan.bars) {
    if (directives[b.bar - 1].hold) {
      assert.deepEqual([b.comp.use, b.comp.pattern, b.comp.resolvedPattern], [COMP_BUTTON, 0, 0], tag + ' button');
    } else {
      assert.ok(comp.some(c => c.afePattern === b.comp.pattern), tag + ' COMP base');
    }
    if (b.fill) {
      n.fills++;
      n.fillsPlayed += +fillBars.has(b.bar);
      if (!fillBars.has(b.bar)) example('计划过门无鼓事件', seed, groove + ' bar ' + b.bar + ' ' + b.transition);
    }
  }
  const extra = song.compPatterns!.filter(code => !comp.some(c => c.shortLabel === code));
  if (extra.length) {
    n.extraComp++;
    extra.forEach(code => extraCodes.add(code));
    example('基谱池以外的 COMP 实际谱号', seed, groove + ' ' + extra.join(' '));
  }
  if (single) {
    console.log('Seed #' + seed + ' · ' + (textureComplexity === 'simple' ? '简洁' : '复杂'));
    console.log('├─ ' + style + '  →  ' + groove + ' · ' + cfg.tempoBpm + ' BPM · 根音 PC ' +
      cfg.keyRootPc + (songMinor ? ' 小调' : ' 大调'));
    console.log('├─ 曲式候选  ' + bank.forms.map((f,i) => f + ' ' + STYLE_FORM_WEIGHTS[style][i] + '%').join(' / '));
    console.log('│  └─ ' + p.form + ' · ' + body.join(' → ') + ' · ' + p.arc);
    for (const [i, role] of roles.entries()) {
      const pool = selectedPools[i];
      const pick = role === 'B' && !hasB ? '本曲式跳过' : p[`template${role}`];
      console.log('├─ ' + role + ' 静态池 ' + pool.length + '  →  ' + pick + '\n│  ' + pool.join(' '));
    }
    console.log('├─ 前奏 ' + p.intro + ' · 尾奏 ' + p.outro + ' · 共 ' + song.totalBars + ' 小节');
    console.log('├─ 鼓 ' + kit.code + ' · PC ' + song.drumProgram + ' · Pop B 抽值 ' + popBKitProgram +
      (applies ? ' 生效' : ' 未启用'));
    console.log('├─ Comp 实奏 ' + song.compPatterns!.join(' ') + ' · Bass ' + song.bassNotes.length + ' 音');
    console.log('└─ PAD 候选 ' + padPool.join('/') + (plan.pad.active ? ' → PC ' + plan.pad.program : ' → 关闭'));
    console.table(p.sections.map((s, i) => {
      const { firstBar, lastBar } = song.sectionPlan!.sections[i];
      const bars = plan.bars.slice(firstBar - 1, lastBar);
      return { bars: firstBar + '–' + lastBar, part: s.label, template: s.template,
        seam: s.seam, bridge: s.bridge ?? '—', shift: s.modalShiftSemitones ?? 0,
        fills: bars.filter(b => b.fill).map(b => b.bar + '/' + b.transition).join(' '),
        energyChanged: bars.filter((b, j) => Math.abs(b.energy - s.directives[j].energy) > 1e-6)
          .map(b => b.bar).join(' ') };
    }));
    console.log('固定 L1 五项重抽 → #' + fresh);
  }
}

if (single) {
  for (const [kind, detail] of examples) console.log(kind, detail);
  process.exit(0);
}

console.log('Canonical Seed #' + first + '…#' + last + ' · A/B/C 为各合法曲式的候选并集，正文使用只计实际存在的角色');
console.table(banks.map(b => ({ style: b.style, groove1: b.grooves[0], groove2: b.grooves[1],
  major: b.pools[0].map(p => p.length).join('/'), minor: b.pools[1].map(p => p.length).join('/') })));
const total = { ...banks[0].stats };
for (const b of banks.slice(1)) for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += b.stats[k];
const rows = [...banks, { style: 'ALL', stats: total }];
function report(label: string, keys: (keyof typeof total)[]) {
  console.log(label);
  console.table(rows.map(({ style, stats }) => ({ style, ...Object.fromEntries(keys.map(k => [k, stats[k]])) })));
}
report('按首统计。noB 为正文无 B，alias 为前尾奏模板 ID 等于缺席的 B。matched 为保留五项条件后命中的新 Seed，swap 固定 Seed 只换同风格律动。',
  ['songs', 'simple', 'complex', 'groove1', 'groove2', 'minor', 'intro', 'outro', 'noB', 'aliasIntro', 'aliasOutro', 'matched', 'swapFrame', 'swapComp']);
report('energyDiff / barDiff 为指令与落谱能量有差的段数 / 小节数。edgeDiff 只计首尾小节有差的段数。fills 为计划过门小节，fillsPlayed 另须有鼓过门事件。',
  ['sections', 'energyDiff', 'edgeDiff', 'bridges', 'shifts', 'bars', 'barDiff', 'fills', 'fillsPlayed']);
report('按首统计。pc24Draw 为所有原始 PC24 抽值，pcApplicable 为套件接受此选择器，pcUsed 另须有鼓事件，pc24Used 限实际用到 PC24。extraComp 为出现基谱池外的谱号。',
  ['pc24Draw', 'pcApplicable', 'pcUsed', 'pc24Used', 'padDraw', 'padPlanned', 'padPlayed', 'extraComp']);
console.log({ catalog: TEMPLATE_ORDER.length, eligible: eligible.size, used: used.size,
  bluesMajor: total.bluesMajor, bluesMinor: total.bluesMinor,
  excluded: TEMPLATE_ORDER.filter(id => !eligible.has(id)), eligibleUnseen: [...eligible].filter(id => !used.has(id)),
  extraCompCodes: [...extraCodes].sort() });
for (const [kind, detail] of examples) console.log(kind, detail);
