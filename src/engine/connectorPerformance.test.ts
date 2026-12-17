import assert from 'node:assert/strict';
import test from 'node:test';
import { renderAfeComp } from './afeComp';
import { generateBassScore } from './bassPadEngine';
import { createArrangementPlan, generateArrangementScore } from './harmonyEngine';
import { resolveSeedToConfig } from './seedFunnel';
import type { ChordEvent } from './types';

// Hold the written G7sus4 – G7 | Cmaj7 constant while changing only its role.
function cadence(role: 'inside' | 'connector' | 'preserved', split = 2): ChordEvent[] {
  return ['G7sus4', 'G7', 'Cmaj7'].map((symbol, i) => ({
    id: symbol, symbol, cycleIndex: i === 2 && role !== 'inside' ? 1 : 0,
    cycleLabel: i === 2 && role !== 'inside' ? 'B' : 'A',
    bar: i === 2 ? 2 : 1, beatStart: [0, split, 4][i], durationBeats: [split, 4 - split, 4][i],
    rootPc: i === 2 ? 0 : 7, bassPc: i === 2 ? 0 : 7, roman: i === 2 ? 'I' : 'V',
    category: 'diatonic', functionLabel: '', lhNotes: [], rhNotes: [],
    intervals: [[0, 5, 7, 10], [0, 4, 7, 10], [0, 4, 7, 11]][i],
    chordScaleIntervals: i === 2 ? 0xab5 : 0x6b5,
    harmonyStep: i === 1 && role === 'connector' ? 3 : 1,
    directive: { drum: 'stripped', tier: 1, energy: 0.7, entry: false, fill: i === 2 ? 0 : 1 },
  }));
}

test('a split seam repeats its stripped pedal bass without rerolling the next phrase', () => {
  const play = (chords: ChordEvent[], bassMode: 'on' | 'off' = 'on') =>
    generateBassScore({ chords, groove: 'pop_16th_ballad', drumsEnabled: true, drumVariant: 0, bassMode,
      keyRootPc: 0, fillBarsSet: new Set([1]), simpleTexture: true }).bassNotes;
  for (const split of [2, 2.5]) {
    const reference = play(cadence('inside', split));
    assert.equal(reference.length, 2);
    for (const role of ['connector', 'preserved'] as const) {
      const chords = cadence(role, split);
      const [first, second, next] = play(chords);
      assert.equal(first.midi, second.midi);
      assert.ok(first.startBeat + first.durationBeats < second.startBeat);
      assert.equal(second.startBeat, split);
      assert.ok(second.durationBeats > 1 && second.startBeat + second.durationBeats < 4);
      assert.deepEqual(next, { ...reference[1], id: next.id });
      assert.equal(play(chords, 'off').length, 0);
    }
  }
});

test('WASM advances one seam grip while keeping the snare, original release and locked score', () => {
  for (const groove of ['pop_16th_ballad', 'rnb_halftime'] as const) {
    const config = { ...resolveSeedToConfig(1), groove, textureComplexity: 'complex' as const,
      keyRootPc: 0, autoSectionArrangement: true, drumsEnabled: true };
    const play = (chords: ChordEvent[], afePattern?: number) =>
      renderAfeComp({ ...config, afePattern }, chords, [], new Set([1]), false)
        .notes.filter(n => n.chordId === 'G7');
    const ordinary = play(cadence('inside'));
    assert.ok(ordinary.length && ordinary.every(n => n.startBeat === 2.75));
    for (const role of ['connector', 'preserved'] as const) {
      const supported = play(cadence(role));
      assert.equal(supported.length, ordinary.length);
      for (const [i, key] of supported.entries()) {
        assert.equal(key.startBeat, groove === 'rnb_halftime' ? 2.5 : 2);
        assert.equal(key.midi, ordinary[i].midi);
        assert.equal(key.startBeat + key.durationBeats, ordinary[i].startBeat + ordinary[i].durationBeats);
      }
      const locked = groove === 'rnb_halftime' ? 1053 : 1073;
      assert.deepEqual(play(cadence(role), locked), play(cadence('inside'), locked));
    }
  }
});

test('an intact ii–V receives the same fill response at a gentle seam with M3 off and on', () => {
  for (const [seed, bar, beat] of [[12, 20, 2.5], [31, 16, 2]]) {
    for (const harmonyL2Mask of [3, 7]) {
      const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), harmonyL2Mask });
      const slots = plan.slots.filter(s => s.harmony.bar === bar);
      assert.equal(plan.songPalette!.sections[slots[0].harmony.cycleIndex].seam, 'gentle');
      assert.deepEqual(slots.map(s => [s.harmony.harmonyStep, s.timing.scoreDuration]), [[1, 2], [1, 2]]);
      assert.deepEqual(slots.map(s => s.splitSeam), [false, true]);
      assert.ok(slots.every(s => !s.harmony.directive?.bridgeBar && !s.harmony.directive?.approach));
      const keys = generateArrangementScore(plan).phrased.notes.filter(n => n.chordId === slots[1].harmony.id);
      assert.ok(keys.length >= 2);
      assert.ok(keys.every(k => k.startBeat % 4 === beat));
    }
  }
});

test('a written 2+2 buildup keeps its drum drop and gives only the last slot an approach', () => {
  for (const harmonyL2Mask of [3, 7]) {
    const plan = createArrangementPlan({ ...resolveSeedToConfig(18), harmonyL2Mask });
    const slots = plan.slots.filter(s => s.harmony.bar === 28);
    assert.equal(plan.bars[27].drum, 'drum_drop');
    assert.deepEqual(slots.map(s => [s.harmony.symbol, s.harmony.harmonyStep, s.timing.scoreDuration]),
      [['Am7(b5)', 1, 2], ['D7alt', 1, 2]]);
    assert.ok(slots.every(s => s.harmony.directive?.bridgeBar && s.harmony.directive.drum === 'drum_drop'));
    assert.deepEqual(slots.map(s => [s.splitSeam, !!s.harmony.directive?.approach, s.attackOnce]),
      [[false, false, false], [true, true, true]]);
    const score = generateArrangementScore(plan);
    for (const part of [score.bassScore.bassNotes, score.phrased.notes]) {
      const group = part.filter(n => n.chordId === slots[1].harmony.id);
      assert.ok(group.length && group.every(n => n.startBeat % 4 === 2));
    }
  }
});

test('a single template supports the loop ending without treating its inner cycles as section changes', () => {
  const { slots } = createArrangementPlan({ ...resolveSeedToConfig(7), songAssembly: 'single',
    template: 'jazz_12_bebop_blues', harmonyL2Mask: 7 });
  const inner = slots.filter((s, i) => s.harmony.bar === slots[i-1]?.harmony.bar &&
    slots[i+1] && slots[i+1].harmony.cycleIndex !== s.harmony.cycleIndex);
  assert.ok(inner.length && inner.every(s => !s.splitSeam));
  assert.deepEqual(slots.filter(s => s.splitSeam), [slots.at(-1)!]);
});
