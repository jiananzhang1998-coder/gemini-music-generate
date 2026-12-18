import test from 'node:test';
import assert from 'node:assert/strict';
import { createArrangementPlan, generateArrangementScore, generateProgression, performArrangement,
  CHORD_QUALITY_REGISTRY, TEMPLATE_ORDER, warpBeatByGrooveContract } from './harmonyEngine';
import { afePatterns } from './afeComp';
import { AFE_DRUM_KITS, GROOVE_MODES } from './corpus100';
import { SECTION_VOICES } from './sectionPlan';
import { MIDI_PPQN } from './midiNotes';
import { resolveSeedToConfig } from './seedFunnel';
import { compileMidiScore } from './midiExport';

const tick = (beat: number) => Math.round(beat * MIDI_PPQN);

test('turning off pickups keeps the bass entry window and projects the swung kit only once', () => {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(15), rhythmicDisplacement: false });
  const score = generateArrangementScore(plan);
  const song = performArrangement(score);
  for (const [i, slot] of plan.slots.entries()) {
    assert.equal(slot.timing.gridStart, slot.timing.scoreStart);
    assert.deepEqual(score.chords[i].timing, slot.timing);
    assert.deepEqual(song.chords[i].timing, slot.timing);
  }
  const entry = score.chords.find(ch => ch.beatStart === 14)!;
  assert.equal(entry.timing.bassGridStart, 15);
  assert.equal(song.bassNotes[0].chordId, entry.id);
  assert.equal(song.bassNotes[0].startBeat, 15);
  const hit = score.bassScore.bassNotes.find(n => n.startBeat === 17.5 && n.lockKick)!;
  const on = tick(song.bassNotes.find(n => n.id === hit.id)!.startBeat);
  assert.equal(on, tick(17.62));
  const messages = compileMidiScore(song).events.filter(e => e.tick === on);
  assert.ok(messages.some(e => e.data[0] === 0x93 && e.data[1] === hit.midi));
  assert.ok(messages.some(e => e.data[0] === 0x99 && e.data[1] === 36));
});

const locked = (seed: number, afePattern: number) => ({
  ...resolveSeedToConfig(seed), textureComplexity: 'complex' as const, autoSectionArrangement: false, afePattern, bassMode: 'on' as const,
});

test('arrangement retains the full template, chord, drum and regular Comp libraries', () => {
  assert.equal(new Set(TEMPLATE_ORDER).size, 105);
  assert.equal(Object.keys(CHORD_QUALITY_REGISTRY).length, 38);
  assert.equal(new Set(AFE_DRUM_KITS.map(k => k.code)).size, 20);
  assert.equal(new Set(GROOVE_MODES.flatMap(g => afePatterns(g).map(p => p.id))).size, 62);
});

test('an editable performed chord cannot mutate L1 or the next take’s drum row', () => {
  const config = resolveSeedToConfig(75);
  const plan = createArrangementPlan(config);
  const song = performArrangement(generateArrangementScore(plan));
  const initial = [...plan.slots[4].harmony.intervals];
  song.chords[4].intervals[0] = 99;
  assert.deepEqual(plan.slots[4].harmony.intervals, initial);
  assert.ok(Object.isFrozen(plan.slots[4].harmony.intervals));
  assert.ok(Object.isFrozen(plan.contract.chordChanges) && Object.isFrozen(plan.contract.chordChanges.pickupBars));
  assert.ok(Object.isFrozen(plan.contract.compAvoidBeats) && Object.isFrozen(plan.contract.bassRegisterMidi));
  assert.ok(plan.bars.every(bar => Object.isFrozen(bar.kickGrid)));
  for (const row of [plan.kit.stepHits, plan.kit.evenStepHits]) {
    assert.ok(Object.isFrozen(row) && row.every(Object.isFrozen));
  }
  assert.deepEqual(createArrangementPlan(config).slots[4].harmony.intervals, initial);
});

test('the same L1 plan can be scored and performed twice without changing the written song', () => {
  const config = resolveSeedToConfig(298066);
  const plan = createArrangementPlan(config);
  const written = JSON.stringify(plan);
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.bars) && Object.isFrozen(plan.slots));
  for (const rows of [plan.structure!.sections, plan.structure!.phrases, plan.structure!.slots,
    plan.structure!.modulation, plan.songPalette!.sections]) {
    assert.ok(Object.isFrozen(rows) && rows.every(Object.isFrozen));
  }
  assert.ok(Object.isFrozen(plan.songPalette));
  assert.ok(plan.songPalette!.sections.every(s => Object.isFrozen(s.directives) && s.directives.every(Object.isFrozen)));
  assert.ok(plan.structure!.phrases.length > plan.structure!.sections.length);
  assert.ok(plan.structure!.sections[1].voiceMask & SECTION_VOICES.bass);
  assert.equal(plan.bars[4].comp.role, 'primary');
  assert.equal(plan.bars[20].comp.role, 'lift');
  assert.equal(plan.bars[4].comp.pattern, plan.bars[20].comp.pattern);
  assert.deepEqual(plan.bars.filter(b => b.comp.role === 'answer').map(b => b.bar), [17, 18]);

  const score = generateArrangementScore(plan);
  assert.ok(score.drumScore.hits.some(d => d.bar === 5 && d.piece === 'kick' && d.straightBeatInBar === 1.5));
  const bass = score.bassScore.bassNotes.find(b => b.lockKick && b.startBeat === 17.5)!;
  assert.ok(bass);
  const slot = plan.slots.findIndex(s => s.timing.scoreStart === 20);
  // 298066 draws PT-00B (beat-1 LH-owned), so bass owns beat 1 and comp pickup stays 'none'.
  assert.equal(plan.bars[4].comp.pattern, 1001);
  assert.equal(plan.slots[slot].pickup, 'none');
  const song = performArrangement(score);
  assert.equal(tick(song.drums.find(n => n.bar === 5 && n.piece === 'kick' && n.beatInBar > 1)!.beatInBar), 778);
  assert.equal(tick(song.bassNotes.find(n => n.id === bass.id)!.startBeat - 16), 778);
  const events = compileMidiScore(song).events;
  assert.deepEqual(compileMidiScore(performArrangement(score)).events, events);
  assert.deepEqual(compileMidiScore(performArrangement(generateArrangementScore(plan))).events, events);
  assert.equal(JSON.stringify(plan), written);

  // A PT-00A primary song (seed 15) exercises the 4& comp pickup aligned with the same 778-tick swing grid.
  const pPlan = createArrangementPlan(resolveSeedToConfig(15));
  assert.equal(pPlan.bars[4].comp.pattern, 1000);
  const pScore = generateArrangementScore(pPlan);
  const pSlot = pPlan.slots.findIndex(s => s.timing.scoreStart === 20);
  assert.equal(pPlan.slots[pSlot].pickup, 'comp');
  assert.equal(pPlan.slots[pSlot].timing.bassGridStart, 20);
  assert.equal(pScore.chords[pSlot].beatStart, 19.5);
  const pSong = performArrangement(pScore);
  assert.equal(tick(pSong.chords[pSlot].beatStart - 18), 778);
  assert.equal(pScore.chords[pSlot].beatStart, 19.5);
});

test('seed 1742 keeps the secondary dominant audible on beat three, including locked PT-00B and AFE-00E', () => {
  for (const cfg of [resolveSeedToConfig(1742), locked(1742, 1001), locked(1742, 1004)]) {
    const s = generateProgression(cfg);
    const split = s.chords.filter(ch => ch.bar === 26);
    assert.deepEqual(split.map(ch => ch.symbol), ['Dm7', 'G7(#9,b13)']);
    const answer = s.notes.filter(n => n.chordId === split[1].id);
    const guide = answer.filter(n => n.gridTick === tick(102));
    assert.equal(tick(guide[0].startBeat) - tick(102), 13);
    // These clipped answers cannot state both alterations through their remaining steps.
    assert.deepEqual(guide.map(n => n.midi), [59, 63, 65, 70]);
    if (cfg.afePattern === 1004) {
      assert.ok(guide.every(n => tick(n.durationBeats) >= 240));
      assert.deepEqual(s.compPatterns, ['AFE-00E']);
      assert.equal(s.chords.find(ch => ch.bar === 27)!.timing!.gridStart, 103.5);
      assert.ok(!s.notes.some(n => n.gridTick === tick(103.75)));
    } else if (cfg.afePattern === 1001) {
      assert.ok(guide.every(n => tick(n.durationBeats) >= 240));
      assert.deepEqual(answer.slice(-3).map(n => n.gridTick), [103.25, 103.5, 103.75].map(tick));
      assert.equal(s.chords.find(ch => ch.bar === 27)!.timing!.gridStart, 104);
    } else {
      // Auto answer PT-00C articulates beat 3 (>=160 ticks) then restates on 3& + 4e/4&/4a turnaround.
      assert.ok(guide.every(n => tick(n.durationBeats) >= 160));
      assert.deepEqual(answer.filter(n => n.gridTick === tick(102.5)).map(n => n.midi), [59, 65]);
      assert.deepEqual([...new Set(answer.slice(-4).map(n => n.gridTick))], [103.25, 103.5, 103.75].map(tick));
      assert.equal(s.chords.find(ch => ch.bar === 27)!.timing!.gridStart, 104);
    }
  }
});

test('Bass leaves room for LH motion while the first written RH upbeat stays at 1&', () => {
  for (const [seed, id] of [[11, 1012], [21, 1001], [5, 1081], [5, 1082]]) {
    const score = generateArrangementScore(createArrangementPlan(locked(seed, id)));
    let left = 0;
    for (const n of score.phrased.notes.filter(n => n.hand === 'LH')) {
      const bass = score.bassScore.bassNotes.filter(b => b.chordId === n.chordId);
      if (!bass.length) continue;
      ++left;
      assert.ok(n.midi >= Math.max(...bass.map(b => b.midi)) + 4 && n.midi <= 60);
      assert.ok(bass.every(b => ![13,25].includes(n.midi - b.midi)));
    }
    assert.ok(left > 0, String(id));
    if (seed === 5) continue;
    const bar = score.chords.find(c => c.bar === 6)!;
    const rh = score.phrased.notes.filter(n => n.chordId === bar.id && n.hand === 'RH');
    assert.equal(rh[0].startBeat, 20.5);
    if (seed === 11) assert.ok(!rh.some(n => n.startBeat === 22));
  }
});

test('a reprise keeps its base pattern across sections, with separate per-bar fill decisions', () => {
  for (const seed of [2, 5, 11, 21]) {
    const p = createArrangementPlan(resolveSeedToConfig(seed));
    const sections = p.structure!.sections;
    const reprises = sections.filter(s => s.repriseOf >= 0);
    assert.ok(reprises.length);
    for (const section of reprises) {
      const first = sections[section.repriseOf];
      assert.equal(p.bars[section.firstBar-1].comp.pattern, p.bars[first.firstBar-1].comp.pattern);
    }
    const silent = createArrangementPlan({ ...p.config, drumsEnabled: false });
    assert.ok(silent.bars.every(b => !b.audible && !b.fill && !b.stop));
    assert.equal(generateArrangementScore(silent).drumScore.hits.length, 0);
  }
});

test('the release plan distinguishes backing silence, band stops and small fills', () => {
  const piano = createArrangementPlan(resolveSeedToConfig(5));
  const solo = piano.slots.find(s => s.release.restBar === 16)!.release;
  assert.deepEqual([solo.stopBar, solo.pedal], [0, 'follow_release']);
  assert.equal(piano.bars[15].transition, 'solo');

  const band = createArrangementPlan(resolveSeedToConfig(119));
  const small = band.slots.find(s => s.harmony.bar === 16)!.release;
  const stop = band.slots.find(s => s.harmony.bar === 24)!.release;
  assert.deepEqual([small.stopBar, small.restBar], [0, 0]);
  assert.deepEqual([stop.stopBar, stop.restBar, stop.pedal], [24, 24, 'dry']);
  assert.ok(stop.liftBy! < band.bars[23].comp.releaseBy!);
  const song = performArrangement(generateArrangementScore(band));
  const cut = warpBeatByGrooveContract(band.bars[23].comp.releaseBy!, 'HARMONY', band.contract, false, band.config.tempoBpm);
  assert.ok(cut > 94.94);
  assert.ok(song.notes.filter(n => n.startBeat >= 92 && n.startBeat < 96)
    .every(n => n.startBeat + n.durationBeats <= cut + 1 / MIDI_PPQN));
});

test('a drop owns a single beat-three gesture and an independently controlled drum pickup', () => {
  for (const [seed, bar] of [[8, 8], [9, 12], [16, 12]]) {
    for (const drumFillEnabled of [true, false]) {
      const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), drumFillEnabled });
      const b = plan.bars[bar-1], at = (bar-1)*4+2;
      assert.equal(b.transition, 'drop');
      assert.ok(b.stop && b.rhythmRest);
      assert.equal(b.releaseBeat, at + 0.75);
      const bridge = plan.slots.find(s => s.timing.scoreStart === at)!;
      assert.ok(bridge.attackOnce);
      const written = generateArrangementScore(plan);
      const keys = written.phrased.notes.filter(n => n.chordId === bridge.harmony.id);
      assert.ok(keys.length && keys.every(n => n.startBeat === at));
      assert.deepEqual(written.bassScore.bassNotes.filter(n => n.startBeat >= at && n.startBeat < bar*4)
        .map(n => [n.startBeat,n.lockKick]), [[at,true]]);
      const song = performArrangement(written);
      assert.ok(song.drums.some(n => n.piece === 'kick' && tick(n.startBeat) === tick(at)));
      assert.ok(song.notes.some(n => n.chordId === bridge.harmony.id && tick(n.startBeat - at) < 32));
      const limit = warpBeatByGrooveContract(b.releaseBeat, 'HARMONY', plan.contract, false, plan.config.tempoBpm);
      for (const n of [...song.bassNotes, ...song.notes, ...song.padNotes ?? []]) {
        if (n.startBeat >= bar*4 || n.startBeat < at-2) continue;
        assert.ok(tick(n.startBeat+n.durationBeats) <= tick(limit));
      }
      assert.ok(song.drums.filter(d => d.bar === bar && d.beatInBar > 2.25)
        .every(d => drumFillEnabled && d.beatInBar >= 3.45));
    }
  }
});

test('entry, taper and halftime preserve their musical roles without a mandatory fill tier', () => {
  for (const patch of [{}, {drumFillEnabled:false}, {drumsEnabled:false}, {bassMode:'off' as const}]) {
    const cfg = { ...resolveSeedToConfig(2), ...patch };
    const song = generateProgression(cfg);
    const enabled = cfg.drumsEnabled && cfg.drumFillEnabled;
    assert.equal(song.drums.some(d => d.piece === 'kick' && d.startBeat === 15), enabled);
    assert.deepEqual(song.bassNotes.filter(b => b.startBeat >= 12 && b.startBeat < 16).map(b => b.startBeat),
      enabled && cfg.bassMode !== 'off' ? [15] : []);
  }
  const p = createArrangementPlan(resolveSeedToConfig(30));
  assert.equal(p.bars[43].drumFill.mode,'quiet_taper');
  assert.ok(generateArrangementScore(p).drumScore.hits.filter(h => h.bar === 44 && h.straightBeatInBar >= 3)
    .every(h => h.velocity <= 82 && !/mf-|drv-/.test(h.id)));
  const half = generateArrangementScore(createArrangementPlan({
    ...resolveSeedToConfig(40), templateA: 'rnb_8_minor_slowjam', templateB: 'lofi_minor_aeolian_ebb_8', templateC: 'lofi_4_dilla_slide',
  }));
  const third = half.drumScore.hits.filter(h => h.bar === 18 && h.straightBeatInBar === 2);
  assert.ok(third.some(h => h.piece === 'side_stick') && !third.some(h => h.piece === 'kick'));
  assert.equal(half.bassScore.bassNotes.find(n => n.startBeat === 70)?.lockKick, false);
});
