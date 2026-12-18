import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangementChecksum } from '../engine/arrangementChecksum';
import { createArrangementPlan, generateProgression, KEY_OPTIONS } from '../engine/harmonyEngine';
import { resolveSeedToConfig } from '../engine/styleRoller';
import { GROOVE_STYLE_META } from '../engine/corpus100';
import { STYLES } from '../engine/sectionArrangement';
import { probeConditions, traceSeed } from './trace';
import { readSeed, rollSeed, workbenchUrlFor, auditUrlFor } from '../workbenchSeed';
import { baseline, handoffs } from './baseline';

test('each layer reads the previous full output and appends only its own information', () => {
  for (const seed of [202604,6,345571,1,12,28]) {
    const t=traceSeed(seed);
    for(const {source,target} of handoffs) {
      const up=t.handoffs[source], down=t.handoffs[target];
      assert.equal(down.received,up.sent);
      assert.deepEqual(down.sent,[...up.sent,down.added]);
      assert.equal(down.added.id,target);
    }
    const {L2,L3,L4}=t.handoffs;
    assert.deepEqual(L2.sent.map(g=>g.id),['L1a','L1b','L2']);
    const inputs=Object.fromEntries(L3.received[0].rows);
    assert.deepEqual(inputs,{Seed:'#'+seed,调性:t.facts.mode.value,调号:t.facts.key.value,
      风格:t.style,律动:t.groove,复杂度:t.facts.complexity.value});
    assert.equal(inputs['调号']+' '+inputs['调性'],t.key);
    assert.equal(Object.fromEntries(L3.received[1].rows)['速度'],t.bpm+' BPM');
    assert.equal(Object.fromEntries(L3.received[1].rows)['段落'].includes('A1'),true);
    assert.equal(parseInt(Object.fromEntries(L3.received[2].rows)['和声时间轴']),parseInt(t.facts.harmony.value));
    assert.deepEqual(L4.sent.map(g=>g.id),['L1a','L1b','L2','L3','L4']);
    assert.equal(Object.fromEntries(L4.received[3].rows)['直拍谱'],t.facts.score.value);
    assert.equal(Object.fromEntries(L4.added.rows)['校验'],t.checksum);
  }
});

test('L1b passes all four instrument lists and selected programs through to the players, even for silent tracks', () => {
  // Both GK-06B programs, a silent Jazz PAD, and Cantabile with automatic Bass off.
  const programs = new Set<number>();
  for (const seed of [19, 68, 28, 345571]) {
    const plan = createArrangementPlan(resolveSeedToConfig(seed));
    const t = traceSeed(seed);
    const sent = Object.fromEntries(t.handoffs.L1b.added.rows);
    assert.equal(t.facts.arranger.rows, t.handoffs.L1b.added.rows);
    for (const layer of ['L2', 'L3', 'L4'] as const) {
      assert.equal(t.handoffs[layer].received[1], t.handoffs.L1b.added);
    }
    for (const [track, card, label] of [
      ['comp', 'comp', 'Comp'], ['bass', 'bass', 'Bass'], ['drum', 'drums', 'Drum'], ['pad', 'pad', 'PAD'],
    ] as const) {
      const { whitelist, program } = plan.instruments[track];
      assert.equal(sent[label + ' 白名单'], 'PC ' + whitelist.join('、') + ' → PC ' + program);
      const player = Object.fromEntries(t.facts[card].rows);
      assert.equal(player['L1 音色白名单'], whitelist.join('、'));
      assert.equal(player['下发音色'].split(' · ')[0], 'PC ' + program);
    }
    if (plan.kit.code === 'GK-06B') programs.add(plan.instruments.drum.program);
    if (seed === 28) assert.equal(t.facts.pad.value, '未发声');
    if (seed === 345571) assert.equal(Object.fromEntries(t.facts.bass.rows)['直拍低音'], '0 音');
  }
  assert.deepEqual(programs, new Set([16, 24]));
});

test('L2 reports both tonics, a nested M1 and the actual chord on return', () => {
  const t = traceSeed(8);
  const rows = Object.fromEntries(t.facts.modulation.rows);
  assert.equal(rows['主调一级'], 'Bb 大调');
  assert.equal(rows['临时调域一级'], 'Eb 大调 · 第 25 小节进入');
  assert.match(rows['域内指向'], /第 27 小节 · M1 G7 → Cm9/);
  assert.equal(rows['恢复主调'], '第 32 小节第 3 拍 · 实际和弦 Bb9');
  const downstream = Object.fromEntries(t.handoffs.L3.received[2].rows);
  for (const k of ['主调一级', '临时调域一级', '域内指向', '恢复主调']) assert.equal(downstream[k], rows[k]);
  const pickup = Object.fromEntries(traceSeed(10).facts.modulation.rows);
  assert.match(pickup['域内指向'], /第 20 小节第 3 拍 · 连接 C9 → Fmaj9/);
  assert.match(pickup['恢复主调'], /实际和弦 Aadd9/);
  assert.match(Object.fromEntries(traceSeed(5).facts.modulation.rows)['临时调域一级'], /^F# 小调/);
  const noShift = Object.fromEntries(traceSeed(6).facts.modulation.rows);
  assert.equal(noShift['临时调域一级'], '无');
  assert.equal(noShift['恢复主调'], '无');
});

test('the workbench and audit probe strictly match all 480 settings without silently releasing any', () => {
  assert.equal(probeConditions(202604,{}).combinations,480);
  assert.equal(probeConditions(202604,{style:'jazz'}).combinations,96);
  assert.equal(probeConditions(202604,{style:'jazz',groove:'pop'}).match,null);
  const hits = new Set<number>();
  for (const style of STYLES) for (const groove of GROOVE_STYLE_META[style].grooves)
    for (const {pc:keyRootPc} of KEY_OPTIONS) for (const songMinor of [true,false])
      for (const textureComplexity of ['simple','complex'] as const) {
        const c={style,groove,keyRootPc,songMinor,textureComplexity};
        const {match,combinations}=probeConditions(202604,c);
        assert.equal(combinations,1);
        assert.ok(match);
        assert.equal(match,rollSeed(202604,c));
        assert.notEqual(match,202604);
        const next=rollSeed(match,c);
        assert.ok(next && next!==match);
        for (const id of [match,next]) {
          const cfg=resolveSeedToConfig(id);
          assert.deepEqual([cfg.groove,cfg.keyRootPc,cfg.songMinor,cfg.textureComplexity],
            [groove,keyRootPc,songMinor,textureComplexity]);
        }
        hits.add(match);
      }
  assert.equal(hits.size,480);
});

test('the piano sample uses automatic bass directly from the seed', () => {
  const live=traceSeed(345571);
  assert.equal(Object.fromEntries(live.facts.audition.rows)['样本来源'],'仅 Seed');
  assert.equal(Object.fromEntries(traceSeed(202604).facts.audition.rows)['PAD 实奏'],'未发声');
  assert.equal(live.checksum,'4dbe7aa7'); // PS-03 in the four-bar outro
  assert.equal(Object.fromEntries(live.facts.output.rows)['Ch2 钢琴'], '373 音');
  assert.deepEqual(live.sections.map(s => [s.start, s.end]), [[1, 4], [5, 12], [13, 20], [21, 28], [29, 36], [37, 40]]);
  assert.equal(live.facts.abc.value, 'A 9 · B 15 · C 9');
  assert.equal(Object.fromEntries(live.facts.output.rows)['Ch3 Bass'], '0 音');
  assert.equal(Object.fromEntries(live.facts.output.rows)['Ch4 PAD'], '20 音');
  assert.equal(Object.fromEntries(live.facts.drums.rows)['实际鼓过门'], '无');
  assert.equal(Object.fromEntries(live.facts.drums.rows)['钢琴独奏过门'], '12、16');
});

test('the Jazz trace reports the selected form’s B pool and the boundary after all three phrases', () => {
  for (const [seed,template] of [[28,'jazz_12_bebop_blues'],[75,'jazz_12_minor_blues']] as const) {
    const t=traceSeed(seed);
    assert.equal(Object.fromEntries(t.handoffs.L1b.added.rows)['正文段长'],'8 + 12 + 8 + 8 小节');
    assert.match(t.facts.abc.value,/B 1 ·/);
    assert.deepEqual(t.sections.filter(s=>s.label==='B1').map(s=>[s.start,s.end,s.template]),[[13,24,template]]);
    assert.equal(t.boundaries.find(b=>b.from==='B1')?.bar,24);
    assert.equal(t.forms.find(f=>f.selected)?.weight,20);
  }
  assert.match(traceSeed(202604).facts.abc.value,/B 5 ·/);
});

test('each trace uses assembled roles and covers the actual song exactly once', () => {
  for (const seed of [1, 6, 12, 202604, 345571, 0xffffffff]) {
    const { sections, totalBars, facts } = traceSeed(seed);
    assert.equal(sections[0].start, 1);
    for (let i = 1; i < sections.length; i++) assert.equal(sections[i].start, sections[i - 1].end + 1);
    assert.equal(sections.at(-1)!.end, totalBars);
    assert.deepEqual(Object.keys(facts).sort(), baseline.nodes.map(n=>n.id).sort());
    for (const { value, rows } of Object.values(facts)) {
      assert.ok(value.length && rows.length);
      assert.ok(rows.every(([key, text]) => key && text && !text.includes('undefined')));
    }
  }
  const noB = traceSeed(6);
  assert.doesNotMatch(noB.facts.abc.value, /B/);
  assert.equal(Object.fromEntries(noB.facts.abc.rows)['前尾奏引用'], 'A(引)、A(尾)');
  assert.equal(noB.facts.sections.value, '前奏 · AACA · 尾奏');
});

test('the proposed arranger and harmonizer separate boundaries from actual connector writes', () => {
  const t = traceSeed(202604);
  assert.equal(t.boundaries.length,t.sections.length-1);
  assert.deepEqual(t.boundaries.map(b=>b.bar),[2,10,18,26,34]);
  assert.deepEqual(t.boundaries[0],{bar:2,from:'A(引)',to:'A1',seam:'平接',
    lastChord:'C7(b13)',target:'Fmaj9',connectors:[]});
  assert.equal(t.boundaries[1].lastChord, 'C13');
  assert.deepEqual(t.boundaries[1].connectors, []);
  assert.equal(t.boundaries[1].target,'Fmaj9');
  assert.equal(Object.fromEntries(t.facts.modulation.rows)['M3 段内经过'],'0 槽');
  assert.equal(Object.fromEntries(t.facts.modulation.rows)['Step 3 跨段连接'],'0 槽');
  assert.equal(traceSeed(1).boundaries[0].from,'A1');
  assert.deepEqual(traceSeed(6).boundaries[0].connectors, []);
  assert.deepEqual(traceSeed(38).boundaries.find(b => b.bar === 16)?.connectors, ['E9']);
  assert.deepEqual(traceSeed(2749).boundaries.find(b => b.bar === 20)?.connectors, ['Dm9','G13']);
  assert.equal(Object.fromEntries(traceSeed(345571).facts.modulation.rows)['Step 3 跨段连接'], '3 槽');
  for (const t of [traceSeed(1),traceSeed(6),traceSeed(345571)]) {
    assert.deepEqual(t.boundaries.map(b=>[b.bar,b.to]),t.sections.slice(1).map(s=>[s.start-1,s.label]));
    assert.equal(t.facts.markers.rows.at(-1)?.[0],'第 '+t.totalBars+' 小节');
  }
});

test('only the seed travels between the workbench and the audit, even with stale parameters', () => {
  for (const seed of [1,6,12,28,202604,345571,0xffffffff]) {
    const cfg=resolveSeedToConfig(seed);
    const checksum=arrangementChecksum(generateProgression(cfg)).toString(16).padStart(8,'0');
    for (const path of [workbenchUrlFor(seed),auditUrlFor(seed)]) {
      const url=new URL(path,'http://localhost:3000');
      assert.equal(url.search,'?seed='+seed);
      const linked=readSeed(url.search+'&groove=pop&tempoBpm=50&templateB=canon&padProgram=49'+
        '&textureComplexity=simple&bassMode=off&drumsEnabled=false&padEnabled=true&afePattern=1');
      assert.equal(linked,seed);
      assert.equal(traceSeed(linked).checksum,checksum);
    }
  }
  const oldSettings={style:'pop' as const,tempoBpm:501,templateA:'canon',drumKitVariant:1};
  assert.equal(rollSeed(5454,oldSettings),rollSeed(5454,{style:'pop'}));
  for (const seed of ['0','-1','4.5','1e6','4294967296','NaN']) {
    assert.equal(readSeed('?seed='+seed),readSeed(''));
  }
  assert.throws(()=>traceSeed(-1),RangeError);
});
