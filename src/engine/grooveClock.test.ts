import assert from 'node:assert/strict';
import test from 'node:test';
import { performComp } from './afeComp';
import { arrangementContract, generateDrumScore, GROOVE_MODES, performDrums, renderDrumTrackForGroove } from './corpus100';
import { createArrangementPlan, warpBeatByGrooveContract as warp } from './harmonyEngine';
import { resolveSeedToConfig } from './seedFunnel';
import type { PianoNoteEvent } from './types';

// AURAFLOW_GROOVE_DRUM_V2_HANDOVER §2.4, before any hand-gesture offsets.
test('AFE 2.0 reference attacks at 96 and 480 PPQN hold for both kit variants', () => {
  const cases = [
    ['boombap', 84, 1.5, 'DRUM_KICK', 156, 778],
    ['boombap', 84, 3.75, 'DRUM_GHOST', 366, 1831],
    ['boombap', 84, 1, 'DRUM_SNARE', 97, 484],
    ['boombap', 84, 1.5, 'RH', 158, 791],
    ['jazz', 94, 1.5, 'DRUM_HAT', 160, 800],
    ['jazz_bossa', 78, 1.5, 'DRUM_SNARE', 156, 778],
    ['rnb', 78, 0.75, 'DRUM_KICK', 76, 379],
    ['rnb', 78, 0.75, 'BASS', 76, 382],
    ['rnb', 78, 1, 'DRUM_SNARE', 97, 487],
    ['rnb', 78, 1.75, 'DRUM_GHOST', 173, 863],
    ['rnb', 140, 0.75, 'DRUM_KICK', 75, 374],
    ['rnb_halftime', 68, 1.75, 'DRUM_GHOST', 171, 857],
    ['rnb_halftime', 68, 3.75, 'DRUM_KICK', 363, 1814],
    ['rnb_halftime', 50, 2, 'RH', 194, 971],
    ['pop_16th_ballad', 76, 0.75, 'DRUM_HAT', 72, 360],
  ] as const;
  for (const [groove, bpm, written, role, pp96, pp480] of cases) {
    for (const variant of [0, 1] as const) {
      const beat = warp(written, role, arrangementContract(groove, variant), true, bpm);
      assert.deepEqual([Math.round(beat * 96), Math.round(beat * 480)], [pp96, pp480], groove + '/' + role);
    }
  }
});

test('AFE maps interstitial positions continuously across all ten grooves', () => {
  for (const groove of GROOVE_MODES) {
    const clock = arrangementContract(groove);
    let previous = -1;
    for (let tick = 0; tick <= 480; tick++) {
      const beat = warp(tick / 480, 'LH', clock, true, 84);
      assert.ok(beat > previous, groove + ' tick ' + tick);
      assert.equal(beat, warp(tick / 480, 'DRUM_KICK', clock, false, 84));
      previous = beat;
    }
    assert.equal(previous, 1);
  }
});

test('AFE drum events retain the odd/even score and distinguish rim backbeats from ghosts', () => {
  for (const variant of [0, 1] as const) {
    const clock = arrangementContract('boombap', variant);
    for (const seed of [11, 298066]) {
      const { drums } = renderDrumTrackForGroove('boombap', 2, clock, false, warp, variant, 84, seed, undefined);
      const ticks = (bar: number, piece: string) => drums
        .filter(d => d.bar === bar && d.piece === piece).map(d => Math.round(d.beatInBar * 480));
      assert.deepEqual(ticks(1, 'kick'), [0, 778]);
      assert.deepEqual(ticks(2, 'kick'), variant ? [0, 778, 1258, 1829] : [0, 778, 1258]);
      assert.deepEqual(ticks(1, 'side_stick'), variant ? [484, 1444] : []);
      assert.deepEqual(ticks(2, 'side_stick'), variant ? [484, 1444] : [1831]);
      if (!variant) assert.deepEqual(ticks(2, 'snare'), [484, 1444]);
    }
  }
});

test('AFE mixed-hand rolls share one LH onset and RH-only rolls share one delayed onset', () => {
  const clock = arrangementContract('boombap');
  const n: PianoNoteEvent = { id: 'a', chordId: 'c', midi: 48, hand: 'LH', groupId: 1, startBeat: 1.5,
    durationBeats: 1, velocity: 80 };
  const notes = [n, { ...n, id: 'b', midi: 60, hand: 'RH' as const, rollOffsetMs: 52 },
    { ...n, id: 'c', midi: 64, hand: 'RH' as const, groupId: 2, startBeat: 2.5 }];
  const out = performComp(notes, (beat, rh) => warp(beat, rh ? 'RH' : 'HARMONY', clock, !!rh, 84), 84);
  assert.deepEqual(out.map(note => Math.round(note.startBeat * 480)), [778, 778 + 35, 791 + 480]);
});

test('drum score keeps straight attacks, then the host projects each hit once without rerolling dynamics', () => {
  const plan = createArrangementPlan(resolveSeedToConfig(298066));
  const score = generateDrumScore(plan);
  assert.equal(score.contract, plan.contract);
  const ghost = score.hits.find(h => h.bar === 6 && h.role === 'DRUM_GHOST')!;
  assert.deepEqual([ghost.straightBeatInBar, ghost.jitterBeats, ghost.velocity], [3.75, 0, 48]);
  let calls = 0;
  const drums = performDrums(score, (...args) => {
    ++calls;
    return warp(...args);
  });
  assert.equal(calls, score.hits.length);
  assert.equal(Math.round(drums.find(d => d.id === ghost.id)!.beatInBar * 480), 1831);
  const straight = performDrums(score, beat => beat);
  assert.equal(straight.find(d => d.id === ghost.id)!.beatInBar, 3.75);
  assert.deepEqual(performDrums(score, warp), drums);
});

test('drum score respects planned simple fills and tacet bars', () => {
  const config = { ...resolveSeedToConfig(298066), textureComplexity: 'simple' as const };
  const plan = createArrangementPlan(config);
  const score = generateDrumScore(plan);
  const fills = plan.bars.filter(b => b.fill).map(b => b.bar);
  assert.ok(fills.length > 0);
  assert.deepEqual([...new Set(score.hits.filter(h => h.isFill).map(h => h.bar))], fills);
  assert.ok(score.hits.every(h => plan.bars[h.bar - 1].audible));
  assert.equal(generateDrumScore(createArrangementPlan({ ...config, drumsEnabled: false })).hits.length, 0);
});
