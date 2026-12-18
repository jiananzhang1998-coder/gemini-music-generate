import assert from 'node:assert/strict';
import test from 'node:test';
import { arrangementContract, getGrooveDrumKit, planBarRhythm, type DrumScoreHit } from './corpus100';
import { createDrumPerformerV2 } from './drumPerformer';
import { createArrangementPlan, generateArrangementScore, performArrangement } from './harmonyEngine';
import { compileMidiScore } from './midiExport';
import { DRUM_GM_NOTE, MIDI_PPQN } from './midiNotes';
import { resolveSeedToConfig } from './seedFunnel';
import type { GrooveModeId } from './types';

// Hold the requested arrangement fixed so changes to song-form frequencies
// cannot hide a missing gesture. Both test bars use the even groove row.
function writeBar(groove: GrooveModeId, variant: 0 | 1, seed: number, bar: 6 | 8) {
  const kit = getGrooveDrumKit(groove, variant);
  const rhythm = planBarRhythm(kit, bar - 1, seed, false, true, true, bar === 8 ? 2 : 0,
    { drum: 'drive', barInSection: bar - 1, sectionEnd: bar === 8, nextDrum: 'drive' });
  const bars = Array.from({ length: bar }, () => ({ ...rhythm, energy: 0.95 }));
  const hits: DrumScoreHit[] = [];
  createDrumPerformerV2(kit, arrangementContract(groove, variant), bars, seed, 84, kit.program)(bar - 1, hits);
  return { rhythm, hits, kit };
}

test('Lo-Fi has two sounding two-beat fills per row and keeps the half-time backbeat', () => {
  for (const groove of ['boombap', 'lofi_halftime'] as const) for (const variant of [0, 1] as const) {
    let stop = 0, roll = 0;
    for (let seed = 1; seed <= 512; ++seed) {
      const { rhythm, hits, kit } = writeBar(groove, variant, seed, 8);
      if (rhythm.drumFill.mode !== 'section_2beat') continue;
      if (groove === 'lofi_halftime') {
        assert.ok(hits.some(h => h.straightBeatInBar === 2 && h.piece === kit.snarePiece));
        assert.ok(!hits.some(h => h.straightBeatInBar >= 3 && h.piece === 'snare'));
      }
      if (rhythm.drumFill.cutStep !== 8) continue;
      assert.ok(hits.some(h => h.isFill && h.straightBeatInBar === 2 && h.piece === 'kick'));
      const beat3and = hits.filter(h => h.straightBeatInBar === 2.5);
      if (beat3and.length) {
        assert.equal(beat3and.length, 1);
        assert.ok(beat3and[0].isFill && !beat3and[0].unwarpedBeatInBar);
        assert.ok(hits.some(h => h.piece === kit.openTopPiece && h.straightBeatInBar > 3.6));
        ++roll;
      } else {
        assert.ok(hits.some(h => h.straightBeatInBar === 2 && h.piece === kit.snarePiece));
        ++stop;
      }
    }
    assert.ok(roll > 0 && stop > 0 && Math.max(roll, stop) < 2 * Math.min(roll, stop),
      `${groove}/${variant}: ${stop} stops, ${roll} rolls`);
  }
});

test('GK-06A bar six chooses one tail, with a dedicated kick gate for the two-hit answer', () => {
  const shapes = new Set<string>();
  for (let seed = 1; seed <= 128; ++seed) {
    const { hits } = writeBar('pop', 0, seed, 6);
    const tail = hits.filter(h => h.straightBeatInBar >= 3.5);
    const shape = tail.map(h => `${h.piece}@${h.straightBeatInBar}`).join(' ');
    shapes.add(shape);
    if (tail.some(h => h.piece === 'ghost_snare')) {
      assert.ok(tail[1].velocity < tail[2].velocity);
      assert.equal(tail[2].durationBeats, 0.18);
    } else if (tail.some(h => h.piece === 'kick')) {
      assert.equal(tail[1].durationBeats, 0.20);
    }
  }
  assert.deepEqual(shapes, new Set(['ride@3.5', 'open_hat@3.5', 'ride@3.5 kick@3.75',
    'ride@3.5 ghost_snare@3.5 kick@3.75']));
});

function take(seed: number, drumKitVariant: 0 | 1) {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), textureComplexity: 'complex', drumKitVariant });
  const score = generateArrangementScore(plan);
  const events = compileMidiScore(performArrangement(score)).events.filter(e => e.data[0] === 0x99 && e.data[2] > 0);
  function entry(profile: 'B1' | 'B2') {
    const bar = plan.bars.find(b => b.entry && plan.songPalette!.sections[b.section].profile === profile)!;
    const start = (bar.bar - 1) * 4 * MIDI_PPQN;
    return { hits: score.drumScore.hits.filter(h => h.bar === bar.bar),
      ticks: (pitch: number) => events.filter(e => e.data[1] === pitch && e.tick >= start && e.tick < start + 4 * MIDI_PPQN)
        .map(e => e.tick - start) };
  }
  return { entry, kit: plan.kit };
}

test('Pop and Ballad play distinct cymbals on the first and climactic chorus downbeats in MIDI', () => {
  for (const seed of [2, 77]) for (const variant of [0, 1] as const) {
    const { entry } = take(seed, variant);
    assert.deepEqual(entry('B1').ticks(DRUM_GM_NOTE.crash), [0]);
    assert.deepEqual(entry('B2').ticks(DRUM_GM_NOTE.crash2), [0]);
  }
});

function drumMidi(seed: number, bar: number, overrides: Partial<ReturnType<typeof resolveSeedToConfig>> = {}) {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), ...overrides });
  const song = performArrangement(generateArrangementScore(plan));
  const start = (bar - 1) * 4 * MIDI_PPQN;
  return compileMidiScore(song).events.filter(e => e.tick >= start && e.tick < start + 4 * MIDI_PPQN &&
    e.data[0] === 0x99 && e.data[2] > 0).map(e => ({ at: e.tick - start, key: e.data[1], velocity: e.data[2] }));
}

test('half-time backbeats keep their delayed attack, dynamics and ghost separation in MIDI', () => {
  for (const [seed, bar, at, velocity] of [[18, 5, 969, 89], [12, 9, 969, 84], [29, 13, 964, 80]]) {
    const snare = drumMidi(seed, bar).filter(h => h.key === DRUM_GM_NOTE.snare);
    assert.deepEqual(snare.map(h => [h.at, h.velocity]), seed === 12 ? [[859, 35], [at, velocity]] : [[at, velocity]]);
  }
  const rim = drumMidi(4, 13).filter(h => h.key === DRUM_GM_NOTE.side_stick);
  assert.deepEqual(rim.map(h => [h.at, h.velocity]), [[964, 84]]);
});

test('feathered kicks keep all four Jazz anchors and follow the selected brush kit on a fixed row', () => {
  const kicks = (seed: number, bar: number, drumProgram?: number) =>
    drumMidi(seed, bar, { drumProgram }).filter(h => h.key === DRUM_GM_NOTE.kick).map(h => [h.at, h.velocity]);
  assert.deepEqual(kicks(110868, 14), [[0, 49], [480, 41], [960, 41], [1440, 38]]);
  assert.deepEqual(kicks(28, 5), [[0, 55], [960, 48]]);
  assert.deepEqual(kicks(5, 13), [[0, 59]]);
  assert.deepEqual(kicks(5, 13, 0), [[0, 89]]);
  assert.deepEqual(kicks(40, 7), [[0, 62], [720, 59]]);
});

test('the ballad right hand plays eighths, written sixteenths and an eighth-note ride in one MIDI take', () => {
  const { closed_hat, ride, open_hat, tambourine, kick } = DRUM_GM_NOTE;
  for (const [bar, step, pulse, last] of [
    [2, 240, closed_hat, closed_hat], [10, 120, closed_hat, open_hat], [13, 240, ride, open_hat],
  ]) {
    const hits = drumMidi(77, bar);
    const hand = hits.filter(h => [closed_hat, open_hat, ride, tambourine].includes(h.key));
    assert.deepEqual(hand.map(h => h.at), Array.from({ length: 1920 / step }, (_, i) => i * step));
    for (const h of hand) {
      const traded = bar === 13 && (h.at === 480 || h.at === 1440);
      assert.equal(h.key, traded ? tambourine : h.at === 1680 ? last : pulse);
    }
    if (bar === 13) assert.deepEqual(hits.filter(h => h.key === kick).map(h => h.at), [0, 960, 1200]);
  }
});

test('Cinematic writes the planned tom lift without an entry kick, then leaves beat four to piano', () => {
  const start = 11 * 4 * MIDI_PPQN;
  for (const drumKitVariant of [0, 1] as const) for (const bassMode of ['on', 'off'] as const) {
    for (const [textureComplexity, drumsEnabled, drumFillEnabled] of [
      ['complex', true, true], ['simple', true, true], ['complex', false, true], ['complex', true, false],
    ] as const) {
      const plan = createArrangementPlan({ ...resolveSeedToConfig(29), drumKitVariant, bassMode,
        textureComplexity, drumsEnabled, drumFillEnabled, afeNarrow: drumKitVariant === 1 });
      const bar = plan.bars[11];
      assert.equal(bar.drum, 'fill_in');
      assert.equal(bar.kickGrid.kicks, 0);
      const lift = drumsEnabled && drumFillEnabled && textureComplexity === 'complex';
      assert.equal(bar.cue === 'drum_climb', lift);
      const score = generateArrangementScore(plan);
      const hits = score.drumScore.hits.filter(h => h.bar === bar.bar);
      assert.deepEqual(hits.map(h => [h.piece, h.straightBeatInBar]), lift ? [['tom_low', 2], ['tom_low', 2.5]] : []);
      const song = performArrangement(score);
      const events = compileMidiScore(song).events.filter(e => e.tick >= start && e.tick < start + 4 * MIDI_PPQN);
      assert.ok(!events.some(e => e.data[0] === 0x93 && e.data[2] > 0));
      const drum = events.filter(e => e.data[0] === 0x99 && e.data[2] > 0);
      assert.deepEqual(drum.map(e => [e.tick - start, e.data[1]]),
        lift ? [[960, DRUM_GM_NOTE.tom_low], [1200, DRUM_GM_NOTE.tom_low]] : []);
      if (lift) {
        assert.ok(drum[0].data[2] < drum[1].data[2]);
        const off = events.filter(e => e.data[0] === 0x89);
        assert.equal(off.length, 2);
        assert.ok(off[0].tick < drum[1].tick && off[1].tick < start + 3 * MIDI_PPQN);
      }
      if (drumsEnabled && drumFillEnabled) {
        const answer = song.notes.filter(n => n.hand === 'RH' && n.gridTick! >= start + 3 * MIDI_PPQN &&
          n.gridTick! < start + 4 * MIDI_PPQN);
        assert.deepEqual(answer.map(n => n.gridTick! - start), [1440, 1560, 1680, 1800]);
      }
    }
  }
});

test('R&B shaker reaches MIDI on all four beats with the written backbeat intact and two hands', () => {
  for (const variant of [0, 1] as const) {
    const { entry, kit } = take(41, variant);
    const { hits, ticks } = entry('B2');
    assert.deepEqual(ticks(DRUM_GM_NOTE.shaker), [0, 480, 960, 1440]);
    for (const beat of [1, 3]) {
      const hands = hits.filter(h => h.straightBeatInBar === beat && !['pedal_hat', 'kick'].includes(h.piece));
      assert.deepEqual(hands.map(h => h.piece).sort(), [kit.snarePiece, 'shaker'].sort());
    }
    assert.deepEqual(entry('B1').ticks(DRUM_GM_NOTE.shaker), []);
  }
});
