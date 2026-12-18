import test from 'node:test';
import assert from 'node:assert/strict';
import { bassScoreBlocks, generateBassScore } from './bassPadEngine';
import { drumScoreBlocks, generateDrumScore, GROOVE_MODES, planBarRhythm } from './corpus100';
import { createArrangementPlan, generateArrangementScore, performArrangement } from './harmonyEngine';
import { DRUM_GM_NOTE, MIDI_PPQN } from './midiNotes';
import { resolveSeedToConfig } from './seedFunnel';
import { SECTION_VOICES } from './sectionPlan';
import { bassLandings } from '../../scripts/bass-landing';
import { assertBassRegister } from '../../tests/assertBassRegister';

function bassOptions(plan: ReturnType<typeof createArrangementPlan>) {
  const { config } = plan;
  const chords = plan.slots.map(({ harmony, timing }) => ({ ...harmony, timing }));
  return { plan, chords, groove: config.groove, drumVariant: config.drumKitVariant ?? 0,
    drumsEnabled: config.drumsEnabled, bassMode: config.bassMode ?? 'auto',
    keyRootPc: config.keyRootPc, isMinor: plan.minor, seed: config.seed ^ 0x42415353,
    fillBarsSet: new Set(plan.bars.filter(b => b.fill).map(b => b.bar)),
    simpleTexture: config.textureComplexity === 'simple' };
}

test('Bass follows the planned slots through a drum rest and keeps standalone audition defaults', () => {
  const plan = createArrangementPlan(resolveSeedToConfig(16));
  assert.equal(plan.config.groove, 'rnb_halftime');
  assert.equal(plan.bars[0].drum, 'tacet');
  const slots = plan.slots.map((s, i) => ({ ...s, bass: i === 0, bassSparse: true }));
  const options = bassOptions({ ...plan, slots });
  const { bassNotes } = generateBassScore({ ...options, simpleTexture: false });
  assert.equal(bassNotes.length, 1);
  assert.equal(bassNotes[0].chordId, slots[0].harmony.id);
  assert.ok(bassNotes[0].durationBeats > 3.5);
  assert.equal(bassNotes[0].lockKick, false);
  assert.equal(bassNotes[0].snare, Infinity);
  const standalone = generateBassScore({ ...options, plan: undefined, chords: options.chords.slice(0, 1) });
  assert.equal(standalone.bassNotes.length, 0);
});

test('a single Jazz plan can switch from two-feel to walking regardless of the audition setting', () => {
  const plan = createArrangementPlan(resolveSeedToConfig(114));
  assert.equal(plan.config.groove, 'jazz');
  const slots = plan.slots.map(s => ({ ...s, bass: [9, 10].includes(s.harmony.bar), bassSparse: s.harmony.bar === 9 }));
  const options = bassOptions({ ...plan, slots });
  const part = generateBassScore({ ...options, simpleTexture: true }, 2);
  assert.deepEqual(part, generateBassScore({ ...options, simpleTexture: false }, 4));
  const beats = part.bassNotes.map(n => n.startBeat);
  assert.deepEqual(beats.filter(b => b < 36), [32, 34]);
  assert.deepEqual(beats.filter(b => b >= 36 && Number.isInteger(b)), [36, 37, 38, 39]);
  const muted = createArrangementPlan({ ...plan.config, bassMode: 'off' });
  assert.equal(generateBassScore(bassOptions(muted)).bassNotes.length, 0);
});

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
  const pop = createArrangementPlan(resolveSeedToConfig(17));
  const piano = bassOptions(createArrangementPlan({ ...resolveSeedToConfig(140), textureComplexity: 'complex', bassMode: 'on' }));
  for (const width of [2, 4] as const) {
    const drums = [...drumScoreBlocks(pop, width)];
    const first = drums.findIndex(block => block.firstBar === 40);
    assert.ok(drums[first-1].hits.some(h => h.bar === 40 && h.piece === 'open_hat' && h.straightBeatInBar === 3.5));
    const chokes = drums[first].hits.filter(h => h.id === 'dr-b40-oh-choke');
    assert.deepEqual(chokes.map(h => [h.straightBeatInBar, h.piece, h.velocity]), [[0, 'pedal_hat', 39]]);
    const bass = [...bassScoreBlocks(piano, width)];
    const next = bass.findIndex(block => block.firstBar === 32);
    assert.equal(piano.chords[bass[next].firstSlot].bassDirection, -1);
    const line = [...bass[next-1].bassNotes, ...bass[next].bassNotes]
      .filter(n => n.startBeat >= 124 && n.startBeat <= 132 && n.startBeat % 4 === 0);
    assert.deepEqual(line.map(n => [n.midi, n.velocity]), [[38, 64], [36, 73], [35, 76]]);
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

function rhythmTake(
  seed: number,
  textureComplexity: 'simple' | 'complex' = 'complex',
  overrides: Partial<ReturnType<typeof resolveSeedToConfig>> = {}
) {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), ...overrides, textureComplexity, bassMode: 'on' });
  const score = generateArrangementScore(plan);
  return { plan, bass: score.bassScore.bassNotes, drums: score.drumScore.hits, song: performArrangement(score) };
}

test('Pop leaves room before a repeated beat-four root in a split bar (#19)', () => {
  const { bass } = rhythmTake(19, 'complex', {
    templateA: 'pop_8_dorian_rock_minor', templateB: 'acg_piano_minor_aeolian_theme_8', templateC: 'acg_minor_circle_8',
  });
  const kept = bass.filter(n => n.startBeat >= 62 && n.startBeat <= 63);
  assert.deepEqual(kept.map(n => n.startBeat), [62, 63]);
  assert.equal(kept[0].midi, kept[1].midi);
  assert.ok(kept[0].durationBeats >= 0.85);
});

test('a chord answer sharing the next bass pitch is not an approach (#6)', () => {
  const { bass, song } = rhythmTake(6);
  const reply = bass.find(n => n.startBeat === 30.5)!;
  const landing = bass.find(n => n.startBeat === 32)!;
  assert.equal(reply.midi, landing.midi);
  assert.equal(reply.role, 'walking_step');
  assert.deepEqual([reply.intent, reply.targetSlot, reply.targetMidi], ['answer', undefined, undefined]);
  assert.equal(song.bassNotes.find(n => n.id === reply.id)!.intent, 'answer');
  assert.equal(landing.intent, 'anchor');
  assert.ok(!bassLandings(song).has(reply.id));
});

test('the writer records destinations before swing, including Pop and PianoSong approaches', () => {
  for (const [seed, at, role, intent, targetSlot, targetMidi, ov] of [
    [149, 23.75, 'pickup_4a', 'approach', 7, 44, {}],
    [2, 51.5, 'pickup_4a', 'approach', 14, 38, { templateA: 'piano_8_minor_line_bass', templateB: 'acg_piano_minor_harmonic_cadence_4', templateC: 'pop_min_modal_cad_8' }],
    [5, 51, 'walking_step', 'approach', 13, 47, { templateA: 'jazz_8_minor_line_cliche', templateB: 'pop_8_minor_prechorus_bridge', templateC: 'acg_piano_minor_harmonic_cadence_4' }],
    [51, 31, 'walking_step', 'chromatic', 8, 42, { templateA: 'jazz_8_dorian_vamp_cadence', templateB: 'rnb_8_just_two_of_us', templateC: 'jazz_autumn_leaves_8' }],
  ] as const) {
    const { plan, bass, song } = rhythmTake(seed, 'complex', ov);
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

test('a taper omits the optional 4& pickup before a silent Bass slot', () => {
  const { plan, bass } = rhythmTake(1);
  assert.equal(plan.bars[15].drumFill.mode, 'quiet_taper');
  assert.equal(plan.slots[16].bass, false);
  assert.ok(bass.some(n => n.startBeat === 62 && n.intent === 'anchor'));
  assert.ok(!bass.some(n => n.startBeat > 62 && n.startBeat < 64));
});

test('a Bass rest can hand off to Comp at the target, never to a later chord or a false loop', () => {
  for (const [seed, at, lh] of [[240, 159, 39], [75, 159, 44]] as const) {
    const { plan, bass } = rhythmTake(seed);
    const bar = Math.floor(at / 4);
    assert.equal(plan.bars[bar].allowBassApproach, false);
    assert.equal(bass.find(n => n.startBeat === at)?.intent, 'walk');
    // Explicitly allow a lead-in to exercise the silent-slot handoff independently of taper policy.
    const score = generateArrangementScore({ ...plan, bars: plan.bars.map((b, i) =>
      i === bar ? { ...b, allowBassApproach: true } : b) });
    const song = performArrangement(score);
    const source = score.bassScore.bassNotes.find(n => n.startBeat === at)!;
    const targetSlot = plan.slots.findIndex(s => s.timing.scoreStart === at + 1);
    assert.ok(targetSlot > 0);
    assert.equal(source.targetSlot, targetSlot);
    assert.ok(!song.bassNotes.some(n => n.chordId === song.chords[targetSlot].id));
    if (seed === 240) assert.equal(song.bassNotes[0].midi, source.targetMidi);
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
    for (const seed of piano ? [7, 5, 23, 29, 60] : [1, 2, 11, 20, 21, 51, 106127]) {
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

test('sparse and full climaxes share the eighth-note ride pulse, with percussion trading hands only in full bars', () => {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(9), songAssembly: 'single',
    groove: 'pop_16th_ballad', drumKitVariant: 0, textureComplexity: 'simple' });
  const bars = plan.bars.map((bar, b) => ({
    ...bar, ...planBarRhythm(plan.kit, b, plan.drumSeed, b % 2 === 0, true, true, 0,
      { drum: 'drive', barInSection: b }), energy: 0.99, entry: false,
  }));
  const { hits } = generateDrumScore({ ...plan, bars });
  assert.deepEqual(generateDrumScore({ ...plan, bars, config: { ...plan.config, textureComplexity: 'complex' } }).hits, hits);
  for (const bar of [1, 2]) {
    const tops = hits.filter(h => h.bar === bar && ['ride', 'open_hat', 'tambourine', 'closed_hat'].includes(h.piece))
      .sort((a, b) => a.straightBeatInBar - b.straightBeatInBar);
    assert.deepEqual(tops.map(h => h.straightBeatInBar), [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
    const backbeat = bar === 1 ? 'ride' : 'tambourine';
    assert.deepEqual(tops.map(h => h.piece), ['ride', 'ride', backbeat, 'ride', 'ride', 'ride', backbeat, 'open_hat']);
  }
});

test('the bar decides whether an R&B ghost sounds without removing the backbeat', () => {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(9), songAssembly: 'single', drumFillEnabled: false,
    groove: 'rnb', drumKitVariant: 1, textureComplexity: 'simple' });
  assert.ok(plan.bars.every(b => b.drumSparse));
  const bars = plan.bars.map((bar, b) => b === 2 ? { ...bar, drumSparse: false } : bar);
  const { hits } = generateDrumScore({ ...plan, bars });
  const rim = (bar: number) => hits.filter(h => h.bar === bar && h.piece === 'side_stick').map(h => h.straightBeatInBar);
  assert.deepEqual(rim(1), [1, 3]);
  assert.deepEqual(rim(3), [1, 1.75, 3]);
});

for (const [seed, bar, tier] of [[6, 28, 'complex'], [6, 6, 'simple']] as const) {
  test(`Boom Bap follows the sounding ${tier === 'simple' ? 'even row' : 'fill replacement'} (#${seed})`, () => {
    const { plan, drums, bass } = rhythmTake(seed, tier);
    const kicks = drums.filter(d => d.bar === bar && d.piece === 'kick');
    const anchors = bass.filter(n => Math.floor(n.startBeat / 4) + 1 === bar && n.role !== 'pickup_4a');
    assert.ok(plan.kit.bass_follow_mask_b & (1 << 10));
    assert.equal(plan.bars[bar - 1].kickGrid.even, true);
    assert.equal(kicks.some(d => d.straightBeatInBar === 2.5), tier === 'simple');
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
    assertBassRegister(song);
  }
});

test('jazz_bossa keeps swung two-feel and admits pickups only in full Bass slots', () => {
  // #20 changes harmony every two beats in A1. #56 has whole-bar changes
  // where an optional beat-four pickup can enrich the same two-feel pulse.
  for (const seed of [20, 56]) {
    const base = { ...resolveSeedToConfig(seed), groove: 'jazz_bossa' as const };
    const simple = createArrangementPlan({ ...base, textureComplexity: 'simple' });
    const complex = createArrangementPlan({ ...base, textureComplexity: 'complex' });
    assert.equal(simple.contract.swingRatio, 0.62);
    assert.equal(complex.contract.bassFeel, 'two_feel');
    const light = generateBassScore(bassOptions(simple)).bassNotes;
    const full = generateBassScore(bassOptions(complex)).bassNotes;
    const a1 = simple.songPalette!.sections.find(s => s.profile === 'A1')!;
    const verse = simple.slots.filter(s => s.harmony.cycleIndex === a1.cycleIndex);
    assert.ok(verse.length && verse.every(s => s.bassSparse));
    const ids = new Set(verse.map(s => s.harmony.id));
    const start = verse[0].timing.scoreStart;
    assert.deepEqual(light.filter(n => ids.has(n.chordId)).map(n => n.startBeat),
      Array.from({ length: a1.bars * 2 }, (_, i) => start + i * 2));
    for (const notes of [light, full]) {
      assert.ok(notes.some(n => n.role === 'pickup_4a' && !ids.has(n.chordId) && n.startBeat % 4 >= 3));
    }
    if (seed === 56) {
      assert.ok(full.some(n => ids.has(n.chordId) && n.role === 'pickup_4a' && n.startBeat % 4 >= 3));
      assert.ok(full.length > light.length);
    }
  }
});

test('V2 writes idiomatic, playable fills within the takeover window on both rows of every kit', () => {
  for (const groove of GROOVE_MODES) for (const drumKitVariant of [0, 1] as const) {
    const patterns = new Set<string>();
    for (const seed of [1, 2, 6, 30, 40, 51, 403]) {
      const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), groove, drumKitVariant,
        textureComplexity: 'complex' });
      const { hits } = generateDrumScore(plan);
      const used = new Set<string>();
      const hands = new Map<number, number>();
      for (const h of hits) {
        const at = Math.round(((h.bar - 1) * 4 + h.straightBeatInBar) * MIDI_PPQN);
        const key = `${at}/${DRUM_GM_NOTE[h.piece]}`;
        assert.ok(!used.has(key), `${plan.kit.code} #${seed} doubled ${key}`);
        used.add(key);
        if (h.piece !== 'kick' && h.piece !== 'pedal_hat') {
          const count = (hands.get(at) ?? 0) + 1;
          assert.ok(count <= 2, `${plan.kit.code} #${seed} needs a third hand at tick ${at}`);
          hands.set(at, count);
        }
      }
      for (const bar of plan.bars) {
        if (bar.drumFill.mode === 'none') continue;
        const fill = hits.filter(h => h.bar === bar.bar && h.isFill);
        if (groove.startsWith('pianosong')) {
          assert.ok(fill.every(h => h.straightBeatInBar < 3), 'preserve the beat-four piano solo');
          continue;
        }
        if (!fill.length) continue;
        assert.ok(fill.every(h => h.straightBeatInBar * 4 >= bar.drumFill.cutStep));
        if (groove === 'boombap' || groove === 'jazz_bossa') {
          assert.ok(fill.every(h => !h.piece.startsWith('tom_')), `${groove} should avoid rock toms`);
        }
        patterns.add(fill.map(h => `${h.straightBeatInBar}:${h.piece}`).join(','));
      }
    }
    if (!groove.startsWith('pianosong')) assert.ok(patterns.size >= 4, `${groove} lacks fill variety`);
  }
});

test('V2 compares consecutive fill rhythms after selecting kit voices, independent of dynamics', () => {
  for (const [seed, first, next] of [[350, 24, 28], [492, 8, 12]] as const) {
    const { hits } = generateDrumScore(createArrangementPlan(resolveSeedToConfig(seed)));
    const strokes = (bar: number) => hits.filter(h => h.bar === bar && h.isFill)
      .map(h => [h.straightBeatInBar, h.piece]);
    assert.ok(strokes(first).length && strokes(next).length);
    assert.notDeepEqual(strokes(first), strokes(next));
  }
  // Cinematic has a single two-note lift. Keep it rather than inventing a hit in the piano solo.
  const { hits } = generateDrumScore(createArrangementPlan(resolveSeedToConfig(4)));
  for (const bar of [12, 36]) {
    assert.deepEqual(hits.filter(h => h.bar === bar && h.isFill).map(h => [h.straightBeatInBar, h.piece]),
      [[2, 'tom_low'], [2.5, 'tom_low']]);
  }
});

test('a brush sweep keeps its hand and disabling fills preserves only the structural stop', () => {
  const jazz = generateDrumScore(createArrangementPlan(resolveSeedToConfig(51)));
  assert.deepEqual(jazz.hits.filter(h => h.bar === 7 && h.straightBeatInBar === 1.5)
    .map(h => h.piece).sort(), ['brush_swirl', 'closed_hat']);
  const off = createArrangementPlan({ ...resolveSeedToConfig(9), drumFillEnabled: false });
  const { hits } = generateDrumScore(off);
  const stop = hits.filter(h => h.bar === 12 && h.straightBeatInBar >= 2);
  assert.ok(stop.some(h => h.piece === 'kick'));
  assert.ok(stop.every(h => h.straightBeatInBar === 2));
  assert.ok(hits.every(h => !h.id.includes('-mf-')));
});

test('pop_16th_ballad locks to AFE kicks', () => {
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
    const nearKick = s30.drums.find(d => d.piece === 'kick' && !d.isFill && Math.abs(d.startBeat - b.startBeat) < 0.12);
    if (nearKick) {
      assert.ok(Math.abs(nearKick.startBeat - b.startBeat) * beatMs <= 2.0,
        `Seed #30 Kick-Bass flam at beat ${b.startBeat.toFixed(3)}: ${(Math.abs(nearKick.startBeat - b.startBeat) * beatMs).toFixed(1)}ms`);
    }
  }
});
