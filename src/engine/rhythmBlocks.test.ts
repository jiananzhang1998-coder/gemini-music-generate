import test from 'node:test';
import assert from 'node:assert/strict';
import { bassScoreBlocks, generateBassScore } from './bassPadEngine';
import { drumScoreBlocks, generateDrumScore, GROOVE_MODES, resolveDrumFillVariationHits } from './corpus100';
import { createArrangementPlan, generateArrangementScore, performArrangement } from './harmonyEngine';
import { MIDI_PPQN } from './midiNotes';
import { resolveSeedToConfig } from './seedFunnel';
import { SECTION_VOICES } from './sectionPlan';
import { bassLandings } from '../../scripts/bass-landing';

function bassOptions(plan: ReturnType<typeof createArrangementPlan>) {
  const { config } = plan;
  const chords = plan.slots.map(({ harmony, timing }) => ({ ...harmony, timing }));
  return { plan, chords, groove: config.groove, drumVariant: config.drumKitVariant ?? 0,
    drumsEnabled: config.drumsEnabled, bassMode: config.bassMode ?? 'auto',
    keyRootPc: config.keyRootPc, isMinor: plan.minor, seed: config.seed ^ 0x42415353,
    fillBarsSet: new Set(plan.bars.filter(b => b.fill).map(b => b.bar)),
    simpleTexture: config.textureComplexity === 'simple' };
}

test('a rhythm iterator writes only the requested phrase and leaves the next one pending', () => {
  const original = createArrangementPlan(resolveSeedToConfig(298066));
  const options = bassOptions(original);
  for (const width of [2, 4] as const) {
    let futureDrum = false, futureBass = false;
    const bars = original.bars.map((b, i) => i !== width ? b :
      { ...b, get audible() { futureDrum = true; return b.audible; } });
    // Reading the next root for a pickup is fine. Evaluating its dynamics means
    // the writer has begun composing a slot that the caller has not requested.
    const chords = options.chords.map(c => c.bar !== width + 1 ? c :
      { ...c, get sectionEnergy() { futureBass = true; return c.sectionEnergy; } });
    const drums = drumScoreBlocks({ ...original, bars }, width);
    const bass = bassScoreBlocks({ ...options, chords }, width);
    const d = drums.next(), b = bass.next();
    assert.ok(!d.done && !b.done);
    assert.equal(d.value.endBar, width);
    assert.equal(b.value.endSlot, d.value.endSlot);
    assert.deepEqual([futureDrum, futureBass], [false, false]);
    drums.next();
    bass.next();
    assert.deepEqual([futureDrum, futureBass], [true, true]);
  }
});

test('open-hat choke, M3 bass line and velocity RNG survive a phrase boundary', () => {
  const pop = createArrangementPlan(resolveSeedToConfig(82));
  const piano = bassOptions(createArrangementPlan({ ...resolveSeedToConfig(42), textureComplexity: 'complex', bassMode: 'on' }));
  for (const width of [2, 4] as const) {
    const drums = [...drumScoreBlocks(pop, width)];
    const first = drums.findIndex(block => block.firstBar === 12);
    assert.ok(drums[first-1].hits.some(h => h.bar === 12 && h.piece === 'open_hat' && h.straightBeatInBar === 3.5));
    const chokes = drums[first].hits.filter(h => h.id === 'dr-b12-oh-choke');
    assert.deepEqual(chokes.map(h => [h.straightBeatInBar, h.piece, h.velocity]), [[0, 'pedal_hat', 37]]);
    const bass = [...bassScoreBlocks(piano, width)];
    const next = bass.findIndex(block => block.firstBar === 28);
    assert.equal(piano.chords[bass[next].firstSlot].bassDirection, -1);
    const line = [...bass[next-1].bassNotes, ...bass[next].bassNotes]
      .filter(n => n.startBeat >= 108 && n.startBeat <= 116 && n.startBeat % 4 === 0);
    assert.deepEqual(line.map(n => [n.midi, n.velocity]), [[46, 67], [44, 77], [43, 74]]);
  }
});

test('PianoSong auto keeps Cantabile bassless and brings Cinematic Bass in after the intro', () => {
  for (const textureComplexity of ['simple', 'complex'] as const) {
    for (const [seed, groove] of [[5, 'pianosong'], [4, 'pianosong_cinematic']] as const) {
      const cfg = { ...resolveSeedToConfig(seed), textureComplexity };
      assert.equal(cfg.groove, groove);
      const plan = createArrangementPlan(cfg);
      const song = performArrangement(generateArrangementScore(plan));
      const cinematic = groove === 'pianosong_cinematic';
      assert.equal(song.bassNotes.length > 0, cinematic);
      for (const sections of [plan.structure!.sections, song.sectionPlan!.sections]) {
        assert.equal(sections[0].role, 'INTRO');
        assert.equal(sections[0].voiceMask & SECTION_VOICES.bass, 0);
        assert.equal(sections.some(s => s.voiceMask & SECTION_VOICES.bass), cinematic);
      }
      if (cinematic) {
        assert.ok(song.bassNotes[0].startBeat >= 4 * song.sectionPlan!.sections[0].lastBar);
      } else {
        const forced = createArrangementPlan({ ...cfg, bassMode: 'on' });
        assert.ok(generateArrangementScore(forced).bassScore.bassNotes.length > 0);
      }
    }
  }
});

test('two- and four-bar rhythm scores match in all ten grooves and both kit rows', () => {
  for (const groove of GROOVE_MODES) for (const drumKitVariant of [0, 1] as const) {
    for (const textureComplexity of ['simple', 'complex'] as const) {
      const plan = createArrangementPlan({ ...resolveSeedToConfig(298066), groove, songAssembly: 'single',
        drumKitVariant, textureComplexity });
      const bass = bassOptions(plan);
      assert.deepEqual(generateDrumScore(plan, 2), generateDrumScore(plan, 4));
      assert.deepEqual(generateBassScore(bass, 2), generateBassScore(bass, 4));
    }
  }
});

function rhythmTake(seed: number, textureComplexity: 'simple' | 'complex' = 'complex') {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), textureComplexity, bassMode: 'on' });
  const score = generateArrangementScore(plan);
  return { plan, bass: score.bassScore.bassNotes, drums: score.drumScore.hits, song: performArrangement(score) };
}

test('a chord answer sharing the next bass pitch is not an approach (#149)', () => {
  const { bass, song } = rhythmTake(149);
  const reply = bass.find(n => n.startBeat === 109.5)!;
  const landing = bass.find(n => n.startBeat === 110)!;
  assert.equal(reply.midi, landing.midi);
  assert.equal(reply.role, 'walking_step');
  assert.deepEqual([reply.intent, reply.targetSlot, reply.targetMidi], ['answer', undefined, undefined]);
  assert.equal(song.bassNotes.find(n => n.id === reply.id)!.intent, 'answer');
  assert.equal(landing.intent, 'anchor');
  assert.ok(!bassLandings(song).has(reply.id));
});

test('the writer records destinations before swing, including Pop and PianoSong approaches', () => {
  for (const [seed, at, role, intent, targetSlot, targetMidi] of [
    [149, 27.75, 'pickup_4a', 'approach', 8, 46],
    [2, 51.5, 'pickup_4a', 'approach', 15, 38],
    [5, 51, 'walking_step', 'approach', 14, 35],
    [51, 19, 'walking_step', 'chromatic', 5, 43],
  ] as const) {
    const { plan, bass, song } = rhythmTake(seed);
    const source = bass.find(n => n.startBeat === at)!;
    for (const n of [source, song.bassNotes.find(n => n.id === source.id)!]) {
      assert.deepEqual([n.role, n.intent, n.targetSlot, n.targetMidi], [role, intent, targetSlot, targetMidi], '#' + seed);
    }
    const dest = plan.slots[targetSlot].harmony;
    assert.equal(targetMidi % 12, dest.bassPc);
    const result = bassLandings(song).get(source.id)!;
    assert.equal(result.state, 'landed');
    assert.equal(result.actual?.midi, targetMidi);
    assert.equal(result.actual?.chordId, dest.id);
  }
});

test('a Bass rest can hand off to Comp at the target, never to a later chord or a false loop', () => {
  for (const [seed, at, targetSlot, lh] of [[111, 79.5, 22, 36], [490, 143, 42, 44]] as const) {
    const { bass, song } = rhythmTake(seed);
    const source = bass.find(n => n.startBeat === at)!;
    assert.equal(source.targetSlot, targetSlot);
    assert.ok(!song.bassNotes.some(n => n.chordId === song.chords[targetSlot].id));
    if (seed === 111) assert.equal(song.bassNotes[0].midi, source.targetMidi);
    const result = bassLandings(song).get(source.id);
    assert.ok(result?.state === 'rest');
    assert.equal(result.handoff?.midi, lh);
    const notes = song.notes.map(n => n === result.handoff ? { ...n, gridTick: n.gridTick! + 1 } : n);
    const delayed = bassLandings({ ...song, notes }).get(source.id);
    assert.ok(delayed?.state === 'rest' && !delayed.handoff);
    const silentTarget = bassLandings({ ...song, notes: song.notes.filter(n => n.chordId !== song.chords[targetSlot].id) }).get(source.id);
    assert.ok(silentTarget?.state === 'rest' && !silentTarget.handoff);
  }
});

test('a written loop target resolves only against the actual opening attack', () => {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(1), songAssembly: 'single', bassMode: 'on', drumFillEnabled: false });
  const song = performArrangement(generateArrangementScore(plan));
  const tail = song.bassNotes.at(-1)!;
  assert.deepEqual([tail.intent, tail.targetSlot, tail.targetMidi], ['approach', 0, 42]);
  assert.equal(bassLandings(song).get(tail.id)?.state, 'landed');
  const altered = song.bassNotes.map((n, i) => i ? n : { ...n, midi: n.midi - 12 });
  assert.equal(bassLandings({ ...song, bassNotes: altered }).get(tail.id)?.state, 'changed');
  const interrupted = [...song.bassNotes, { ...song.bassNotes[0], id: 'late', chordId: tail.chordId,
    startBeat: tail.startBeat + 0.1 }];
  assert.equal(bassLandings({ ...song, bassNotes: interrupted }).get(tail.id)?.state, 'interrupted');
});

for (const piano of [false, true]) {
  test(`fill_in overrides bridge approaches and keeps bass silent ${piano ? 'through the piano bar' : 'until beat four'}`, () => {
    let bridges = 0;
    for (const seed of piano ? [7, 5, 23, 29] : [1, 11, 20, 21, 51, 106127]) {
      for (const tier of ['complex', 'simple'] as const) {
        const { plan, bass, song } = rhythmTake(seed, tier);
        if (plan.config.groove.startsWith('pianosong') !== piano) continue;
        for (const b of plan.bars.filter(b => b.drum === 'fill_in')) {
          const start = (b.bar - 1) * 4;
          const label = `#${seed} ${tier} bar ${b.bar}`;
          const slots = plan.slots.filter(s => s.harmony.bar === b.bar);
          if (slots.some(s => s.harmony.directive?.approach)) ++bridges;
          const hits = bass.filter(n => n.startBeat >= start && n.startBeat < start + 4);
          if (piano) {
            assert.equal(hits.length, 0, label);
          } else {
            assert.ok(hits.length && hits.every(n => n.startBeat >= start + 3), label);
            const chord = slots.find(s => s.harmony.id === hits[0].chordId)!.harmony;
            assert.equal(hits[0].midi % 12, chord.bassPc, label);
          }
          // Neither humanization nor a gate carried over from the prior bar may invade the rest.
          const end = start + (piano ? 4 : 3);
          assert.ok(song.bassNotes.every(n => n.startBeat + n.durationBeats <= start || n.startBeat >= end), label);
        }
      }
    }
    assert.ok(bridges > 0, 'exercise fill_in and approach on the same slot');
  });
}

for (const [seed, bar] of [[23, 18], [29, 14], [53, 10]]) {
  test(`drummer-only kicks stay solo across chord changes and pickups (#${seed})`, () => {
    const { plan, drums, bass, song } = rhythmTake(seed);
    const kicks = drums.filter(d => d.piece === 'kick' && !d.isFill &&
      ((d.bar % 2 ? plan.kit.drum_only_kick_mask_a : plan.kit.drum_only_kick_mask_b) & (1 << (d.straightBeatInBar * 4))));
    assert.ok(kicks.some(k => k.bar === bar), 'retain the actual drum solo');
    for (const k of kicks) {
      const at = (k.bar - 1) * 4 + k.straightBeatInBar;
      const label = `${plan.kit.code} bar ${k.bar} beat ${k.straightBeatInBar}`;
      assert.ok(!bass.some(n => n.startBeat === at), label);
      const kick = song.drums.find(d => d.id === k.id)!;
      assert.ok(song.bassNotes.every(n => Math.abs(Math.round(n.startBeat * MIDI_PPQN) -
        Math.round(kick.startBeat * MIDI_PPQN)) >= 24), label);
      const change = plan.slots.find(s => s.timing.bassGridStart === at && s.bass);
      if (change) {
        const first = bass.find(n => n.chordId === change.harmony.id);
        assert.ok(first && first.startBeat > at && first.startBeat < at + change.timing.scoreDuration, label);
        assert.equal(first.midi % 12, change.harmony.bassPc, label);
      }
    }
  });
}

test('Pop fill leaves beat four free after a mid-bar change', () => {
  const { plan, bass } = rhythmTake(2);
  const bar = plan.bars[19];
  const slots = plan.slots.filter(s => s.harmony.bar === bar.bar);
  assert.ok(bar.fill === 2 && !bar.stop && slots.length > 1);
  for (const s of slots) assert.ok(bass.some(n => n.startBeat === s.timing.bassGridStart));
  assert.ok(!bass.some(n => n.startBeat === bar.bar * 4 - 1));
});

for (const [seed, bar, tier] of [[6, 28, 'complex'], [6, 6, 'simple']] as const) {
  test(`Boom Bap follows the sounding ${tier === 'simple' ? 'simple row' : 'fill replacement'} (#${seed})`, () => {
    const { plan, drums, bass } = rhythmTake(seed, tier);
    const kicks = drums.filter(d => d.bar === bar && d.piece === 'kick');
    const anchors = bass.filter(n => Math.floor(n.startBeat / 4) + 1 === bar && n.role !== 'pickup_4a');
    assert.ok(plan.kit.bass_follow_mask_b & (1 << 10));
    assert.ok(kicks.length && !kicks.some(d => d.straightBeatInBar === 2.5));
    assert.ok(anchors.length && anchors.every(n => kicks.some(d => d.straightBeatInBar === n.startBeat % 4)));
  });
}

test('GK-01B retains the written independent pulse without a kick', () => {
  const { plan, drums, bass } = rhythmTake(11);
  assert.equal(plan.kit.code, 'GK-01B');
  assert.ok(!drums.some(d => d.bar === 5 && d.piece === 'kick' && d.straightBeatInBar === 1.5));
  assert.ok(bass.some(n => n.startBeat === 4 * 4 + 1.5 && n.independentPulse && !n.lockKick));
});

test('bass neighbors stay in 33..47 outside four-feel walking', () => {
  for (const seed of [1, 29, 39, 64, 66, 107, 182, 732, 1437]) {
    const { plan, song } = rhythmTake(seed);
    assert.notEqual(plan.config.groove, 'jazz');
    assert.ok(song.bassNotes.length);
    for (const n of song.bassNotes) assert.ok(n.midi >= 33 && n.midi <= 47,
      `#${seed} ${n.role} MIDI ${n.midi} at ${n.startBeat}`);
  }
});

test('jazz_bossa Complex uses swung 2-Feel', () => {
  const bossaBase = { ...resolveSeedToConfig(20), groove: 'jazz_bossa' as const };
  const simple = generateBassScore(bassOptions(createArrangementPlan({ ...bossaBase, textureComplexity: 'simple' })), 4);
  const complex = generateBassScore(bassOptions(createArrangementPlan({ ...bossaBase, textureComplexity: 'complex' })), 4);
  assert.ok(complex.bassNotes.length > simple.bassNotes.length, 'jazz_bossa Complex should enrich Simple 2-Feel');
  assert.ok(complex.bassNotes.some(b => b.role === 'pickup_4a'), 'jazz_bossa Complex should emit Beat-4 approach pickups');
});

test('style-specific drum fill variations 1..4 stay idiomatic and pop_16th_ballad locks to AFE kicks', () => {
  for (const g of GROOVE_MODES) {
    if (g.startsWith('pianosong')) {
      for (const v of [1, 2, 3, 4] as const) assert.equal(resolveDrumFillVariationHits(g, v, 2).length, 0);
      continue;
    }
    const sigs = new Set<string>();
    for (const v of [1, 2, 3, 4] as const) {
      for (const k of [1, 2] as const) {
        const hits = resolveDrumFillVariationHits(g, v, k);
        assert.ok(hits.length >= 2, `${g} v=${v} k=${k} should emit fill hits`);
        sigs.add(hits.map(h => `${h.step}:${h.piece}`).join(','));
        if (g === 'boombap') {
          assert.ok(hits.every(h => !h.piece.startsWith('tom_')), 'boombap fills should avoid rock tom cascades');
        }
        if (g === 'jazz_bossa') {
          assert.ok(hits.every(h => !h.piece.startsWith('tom_')), 'jazz_bossa brush trio fills should stay on brushes/rim');
        }
      }
    }
    assert.ok(sigs.size >= 4, `${g} should have >= 4 distinct variation fill patterns, got ${sigs.size}`);
  }
  const { plan, drums, bass } = rhythmTake(1);
  assert.equal(plan.config.groove, 'pop_16th_ballad');
  assert.equal(plan.contract.bassFeel, 'kick_lock');
  const follow = drums.filter(d => {
    const b = plan.bars[d.bar - 1];
    const mask = d.bar % 2 ? plan.kit.bass_follow_mask_a : plan.kit.bass_follow_mask_b;
    return d.piece === 'kick' && !b.fill && (b.drum === 'groove' || b.drum === 'drive') &&
      (mask & (1 << (d.straightBeatInBar * 4)));
  });
  assert.ok(follow.length);
  for (const d of follow) assert.ok(bass.some(n =>
    n.lockKick && n.startBeat === (d.bar - 1) * 4 + d.straightBeatInBar));
});

test('Drum Performer V2 invariants: zero stripped->fill_in dropouts, zero silent drum_drop chords, crash entries & 0ms Kick-Bass lock', () => {
  let dropBridgeChords = 0, crashEntries = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const cfg = { ...resolveSeedToConfig(seed), textureComplexity: 'complex' as const };
    const plan = createArrangementPlan(cfg);
    const song = performArrangement(generateArrangementScore(plan));
    for (let b = 0; b < plan.bars.length; b++) {
      const cur = plan.bars[b], prev = b > 0 ? plan.bars[b - 1] : undefined, next = plan.bars[b + 1];
      if (prev) {
        assert.ok(!(prev.drum === 'stripped' && cur.drum === 'fill_in'),
          `#${seed} bar ${cur.bar}: stripped -> fill_in 3-beat dropout must not occur`);
      }
      if (cur.drum === 'drum_drop') {
        for (const ch of song.chords.filter(c => c.bar === cur.bar && (c.timing?.scoreStart ?? c.beatStart) % 4 === 2)) {
          dropBridgeChords++;
          assert.ok(song.notes.some(n => n.chordId === ch.id), `#${seed} bar ${cur.bar}: drum_drop Beat-3 bridge chord went silent`);
        }
      }
      if (next && next.drum === 'tacet' && cur.drum !== 'fill_in') {
        assert.equal(cur.fill, 0, `#${seed} bar ${cur.bar}: must not blast fill into tacet`);
      }
      if (cur.entry && cur.drum === 'drive' && (cfg.groove === 'pop' || cfg.groove === 'pianosong_cinematic')) {
        if (song.drums.some(d => d.bar === cur.bar && (d.piece === 'crash' || d.piece === 'crash2'))) crashEntries++;
      }
    }
  }
  assert.ok(dropBridgeChords > 0 && crashEntries > 0);
  // Seed #30 regression: R&B Bass and anchored Kicks stay 0ms locked (zero bass rushing!)
  const s30 = performArrangement(generateArrangementScore(createArrangementPlan({ ...resolveSeedToConfig(30), textureComplexity: 'complex' })));
  const beatMs = 60000 / s30.config.tempoBpm;
  for (const b of s30.bassNotes) {
    if (b.role === 'pickup_4a') continue;
    const nearKick = s30.drums.find(d => d.piece === 'kick' && Math.abs(d.startBeat - b.startBeat) < 0.12);
    if (nearKick) {
      assert.ok(Math.abs(nearKick.startBeat - b.startBeat) * beatMs <= 2.0,
        `Seed #30 Kick-Bass flam at beat ${b.startBeat.toFixed(3)}: ${(Math.abs(nearKick.startBeat - b.startBeat) * beatMs).toFixed(1)}ms`);
    }
  }
});
