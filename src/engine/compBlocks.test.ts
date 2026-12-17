import assert from 'node:assert/strict';
import test from 'node:test';
import { assertCompGestures } from '../../tests/assertCompGestures';
import { createCompModule, finishCompGestures, performComp, renderAfeComp } from './afeComp';
import { createCompCollector, generateCompBlocks, writeCompBlocks } from './compBlocks';
import { articulateComp } from './compContinuity';
import { createArrangementPlan, generateArrangementScore, performArrangement } from './harmonyEngine';
import { closeNoteGates, COMP_GRACE, COMP_RELEASE } from './midiNotes';
import { phraseBlocks } from './phraseBlocks';
import { resolveSeedToConfig } from './seedFunnel';
import type { BassNoteEvent, ChordEvent, GeneratorConfig, PianoNoteEvent } from './types';

function take(config: GeneratorConfig) {
  const plan = createArrangementPlan(config);
  const { bassScore, fillBars } = generateArrangementScore(plan);
  const bass = closeNoteGates(bassScore.bassNotes, () => 0, plan.totalBeats);
  const fills = new Set(fillBars);
  const blank = (): ChordEvent[] => plan.slots.map(({ harmony, timing }, i) => ({
    ...harmony, beatStart: timing.gridStart,
    durationBeats: (plan.slots[i+1]?.timing.gridStart ?? plan.totalBeats) - timing.gridStart,
    timing: config.rhythmicDisplacement || plan.originalH44 ? timing : undefined, lhNotes: [], rhNotes: [],
  }));
  return { plan, bass, fills, blank };
}

test('light hands retain the section role, its base pattern and the written upbeat', () => {
  const planner = createCompModule(() => {});
  for (const [section, bar, role] of [[1, 0, 1], [2, 0, 2], [3, 0, 3], [4, 4, 4], [4, 6, 1]]) {
    for (const light of [0, 1]) assert.equal(planner.plan_role(section, bar, light), role);
    for (let groove = 0; groove < 10; ++groove) {
      for (const variant of [0, 1]) {
        const draw = (density: number) => planner.plan_pattern(groove, variant, 77, role, density, 0, 0, 1);
        assert.equal(draw(0x81), draw(1));
      }
    }
  }
  for (const light of [0, 1]) {
    assert.equal(planner.plan_pickup(1074, 1074, 1, 1, 120, light), 240); // PP-02 already plays 4&
    assert.equal(planner.plan_pickup(1070, 1070, 2, 1, 120, light), 0); // preserve the 4e, 4&, 4a tag
  }
});

test('bassless grips and thinned repeats keep one non-grace head without shifting the roll', () => {
  for (const seed of [1, 2, 5, 6, 12, 22, 80]) {
    const { plan, bass, fills, blank } = take(resolveSeedToConfig(seed));
    assertCompGestures(renderAfeComp(plan.config, blank(), bass, fills, plan.minor, plan).notes);
    for (const width of [2, 4] as const) {
      const score = generateArrangementScore(plan, width);
      assertCompGestures(score.phrased.notes);
      const song = performArrangement(score);
      assertCompGestures(song.notes);
      if (seed === 1) {
        const roll = song.notes.filter(n => n.gridTick === 360);
        assert.deepEqual(roll.map(n => [n.rollOffsetMs, Math.round(n.startBeat * 480)]), [[11,368],[22,374]]);
        assert.ok(roll[0].compFlags! & 1);
      }
    }
  }
});

test('a planned attack keeps the first half of the bar and voices one dry grip across block sizes', () => {
  const cfg = resolveSeedToConfig(426);
  for (const textureComplexity of ['simple', 'complex'] as const) {
    for (const bassMode of ['on', 'off'] as const) {
      const { plan, bass, fills, blank } = take({ ...cfg, textureComplexity, bassMode, afeNarrow: bassMode === 'off' });
      const slot = plan.slots.find(s => s.timing.scoreStart === 30)!;
      assert.ok(slot.attackOnce);
      const ordinary = { ...plan, slots: plan.slots.map(s => s === slot ? { ...s, attackOnce: false } : s) };
      // Compare before same-key gating shortens a preceding note for the new attack.
      const firstHalf = (p: typeof plan) => renderAfeComp(p.config, blank(), bass, fills, p.minor, p).notes
        .filter(n => n.startBeat >= 28 && n.startBeat < 30);
      assert.deepEqual(firstHalf(plan), firstHalf(ordinary));
      for (const width of [2, 4] as const) {
        const keys = generateCompBlocks(plan, blank(), bass, fills, width).phrased.notes;
        const grip = keys.filter(n => n.chordId === slot.harmony.id);
        assert.equal(assertCompGestures(grip), 1);
        assert.ok(grip.every(n => n.startBeat === 30 && !n.jitterTicks && (n.compFlags! & COMP_RELEASE)));
        assert.equal(grip.some(n => n.hand === 'LH'), bassMode === 'off');
        const right = grip.filter(n => n.hand === 'RH');
        assert.ok(right.length >= 2 && right.every(n => n.midi <= (bassMode === 'off' ? 60 : 72)));
        const light = !!(plan.bars[slot.harmony.bar - 1].comp.density & 0x80);
        assert.deepEqual(right.map(n => n.rollOffsetMs), right.map((_, i) => light ? 0 : i * 6));
      }
    }
  }
});

test('Jazz 4& keeps its swung length when the right hand sits behind the pulse', () => {
  const plan = createArrangementPlan(resolveSeedToConfig(51));
  const bar = 14 * 1920;
  for (const width of [2, 4] as const) {
    const score = generateArrangementScore(plan, width);
    const grip = score.phrased.notes.filter(n => Math.round(n.startBeat * 480) === bar + 1680);
    assert.deepEqual(grip.map(n => Math.round(n.durationBeats * 480)), [144, 144, 144]);
    const played = performArrangement(score).notes.filter(n => n.gridTick === bar + 1680);
    // Swing alone maps 1680..1824 to 1749..1851. RH and jitter move
    // both ends by 13 ticks, leaving the intended 102 ticks of sound.
    assert.deepEqual(played.map(n => [n.midi, Math.round(n.startBeat * 480) - bar, Math.round(n.durationBeats * 480)]),
      [[59, 1762, 102], [66, 1762, 102], [70, 1762, 102]]);
  }
});

test('a free roll lifts as one hand while edits, slot ends, breaths and explicit releases stay fixed', () => {
  const part = performArrangement(generateArrangementScore(createArrangementPlan(resolveSeedToConfig(1))));
  const at = (tick: number, song = part) => song.notes.filter(n => n.gridTick === tick)
    .map(n => [Math.round(n.startBeat * 480), Math.round((n.startBeat + n.durationBeats) * 480)]);
  assert.deepEqual(at(13440), [[13446, 13772], [13453, 13772], [13459, 13772]]);
  assert.deepEqual(at(1320), [[1331, 1920], [1337, 1914]]);
  assert.deepEqual(at(32400), [[32409, 32616], [32409, 32616]]);
  const drop = performArrangement(generateArrangementScore(createArrangementPlan(resolveSeedToConfig(9))));
  assert.deepEqual(at(22080, drop), [[22086, 22416], [22090, 22416], [22093, 22416]]);
});

test('a preceding grace uses its own group head and one clock projection per attack', () => {
  const key: PianoNoteEvent = { id: 'head', chordId: 'ch', midi: 53, hand: 'RH',
    startBeat: 2, durationBeats: 1, velocity: 66, groupId: 2, compFlags: 1, jitterTicks: 3 };
  const calls: number[] = [];
  const notes = performComp([
    { ...key, id: 'previous', groupId: 1, startBeat: 1, durationBeats: 0.5, jitterTicks: 0 },
    { ...key, id: 'grace', midi: 62, rollOffsetMs: -28, compFlags: COMP_GRACE, jitterTicks: 0 },
    key,
    { ...key, id: 'member', midi: 60, rollOffsetMs: 18, compFlags: 2 },
  ], (beat, rh) => { if (rh) calls.push(beat); return beat; }, 100);
  assert.deepEqual(calls, [1, 2]);
  assert.deepEqual(notes.map(n => Math.round(n.startBeat * 480)), [480, 941, 963, 977]);
  assert.equal(Math.round((notes[1].startBeat + notes[1].durationBeats) * 480), 963);
});

test('thinning preserves each attack and drops a grace if its entire grip was cut', () => {
  const cut: PianoNoteEvent = { id: 'cut', chordId: 'ch', midi: 52, hand: 'RH',
    startBeat: 1, durationBeats: 0.5, velocity: 0, groupId: 7, compFlags: 1 };
  const grace = { ...cut, id: 'grace', midi: 61, velocity: 54, compFlags: COMP_GRACE, rollOffsetMs: -28 };
  const roll = { ...cut, startBeat: 2, velocity: 62, compFlags: 2 | COMP_RELEASE };
  const notes = finishCompGestures([
    grace, cut,
    { ...cut, startBeat: 2 },
    { ...roll, id: 'late', midi: 57, rollOffsetMs: 22 },
    { ...grace, startBeat: 2 },
    { ...roll, id: 'early', midi: 64, rollOffsetMs: 11 },
    { ...cut, id: 'other', startBeat: 2, groupId: 8, velocity: 64 },
    { ...cut, id: 'preview', chordId: 'next', startBeat: 3, groupId: 9, velocity: 64 },
  ], 'next');
  assert.deepEqual(notes.map(n => [n.id, n.compFlags, n.rollOffsetMs ?? 0]), [
    ['late', 2 | COMP_RELEASE, 22], ['grace', COMP_GRACE, -28],
    ['early', 1 | COMP_RELEASE, 11], ['other', 1, 0],
  ]);
});

test('a Comp iterator voices one preview slot and never rewrites an earlier phrase', () => {
  const { plan, bass, fills, blank } = take(resolveSeedToConfig(298066));
  for (const size of [2, 4] as const) {
    const chords = blank();
    const cursor = writeCompBlocks(plan, chords, bass, fills, size);
    assert.ok(chords.every(ch => !ch.afePatterns));
    const first = cursor.next();
    assert.equal(first.done, false);
    const { endSlot, notes } = first.value;
    assert.equal(first.value.endBar, size);
    assert.equal(chords[endSlot].afePatterns?.length, 1);
    assert.ok(chords.slice(endSlot+1).every(ch => !ch.afePatterns));
    assert.ok(notes.every(n => n.chordId !== chords[endSlot].id));
    const snapshot = structuredClone(first.value);
    for (const block of cursor) {
      const ids = new Set(chords.slice(block.firstSlot, block.endSlot).map(ch => ch.id));
      assert.ok(block.notes.every(n => ids.has(n.chordId)));
    }
    assert.deepEqual(first.value, snapshot);
    assert.equal(chords[endSlot].afePatterns?.length, 1);
  }
});

test('an R&B arrival across bars 28–29 needs explicit permission and belongs to its destination once', () => {
  const ov1494 = { templateA: 'rnb_8_minor_slowjam', templateB: 'lofi_8_jazzhop_minor_circle', templateC: 'rnb_8_minor_velvet_bridge' } as const;
  const { plan, bass, fills, blank } = take({ ...resolveSeedToConfig(1494), ...ov1494, textureComplexity: 'complex' });
  assert.equal(plan.bars[27].comp.allowPassing, false);
  // Exercise the player independently of the regular score's permissions.
  const authorized = { ...plan, bars: plan.bars.map(b => b.bar === 28
    ? { ...b, comp: { ...b.comp, allowPassing: true } } : b) };
  for (const size of [2, 4] as const) {
    const regular = generateCompBlocks(plan, blank(), bass, fills, size);
    assert.equal(regular.phrased.passingStarts.size, 0);
    assert.ok(!regular.phrased.notes.some(n => n.id.startsWith('arrival-')));
    let arrivals = 0;
    const chords = blank();
    for (const block of writeCompBlocks(authorized, chords, bass, fills, size)) {
      const ids = new Set(chords.slice(block.firstSlot, block.endSlot).map(ch => ch.id));
      for (const n of block.passing) {
        assert.ok(ids.has(n.chordId));
        if (n.startBeat === 112 && n.id.startsWith('arrival-')) {
          assert.equal(block.firstBar, 28);
          ++arrivals;
        }
      }
    }
    assert.equal(arrivals, 1);
  }
});

test('Comp reads each moving Bass window once without replaying the preview or changing the collected score', () => {
  for (const seed of [11, 21, 1266, 298066]) {
    const { plan, bass, fills, blank } = take(resolveSeedToConfig(seed));
    for (const size of [2, 4] as const) {
      const all = blank(), chords = blank();
      const expected = generateCompBlocks(plan, all, bass, fills, size);
      const collector = createCompCollector();
      const ranges = [...phraseBlocks(plan, size)];
      let reads = 0, window: readonly BassNoteEvent[] = [];
      const cursor = writeCompBlocks(plan, chords, () => { ++reads; return window; }, fills, size);
      assert.equal(reads, 0);
      for (const [i, range] of ranges.entries()) {
        const start = ranges[i - 1]?.firstSlot ?? range.firstSlot;
        const end = ranges[i + 1]?.endSlot ?? range.endSlot;
        const ids = new Set(chords.slice(start, end).map(ch => ch.id));
        window = Object.freeze(bass.filter(n => ids.has(n.chordId)));
        const before: number = reads;
        const step = cursor.next();
        assert.equal(step.done, false);
        assert.equal(reads - before, Number(range.firstSlot < range.endSlot));
        collector.append(step.value);
      }
      const summary = cursor.next();
      assert.equal(summary.done, true);
      assert.deepEqual(summary.value, expected.comp);
      assert.deepEqual(chords, all);
      assert.deepEqual(collector.finish(), expected.phrased);
    }
  }
});

test('two and four bar Comp buffers agree with unpartitioned C17 voicing and phrase edits', () => {
  // Ten grooves, plus a rolled reply, a chord split and a late R&B entrance at a seam.
  const ov1494 = { templateA: 'rnb_8_minor_slowjam', templateB: 'lofi_8_jazzhop_minor_circle', templateC: 'rnb_8_minor_velvet_bridge' } as const;
  const configs = [1, 2, 4, 5, 6, 11, 12, 13, 51, 1494, 298066].map(seed => ({
    ...resolveSeedToConfig(seed), ...(seed === 1494 ? ov1494 : {}), textureComplexity: 'complex' as const,
  }));
  let passing = 0;
  for (const cfg of [...configs,
    { ...resolveSeedToConfig(21), autoSectionArrangement: false, afePattern: 1001 },
    { ...resolveSeedToConfig(11), textureComplexity: 'complex' as const, autoSectionArrangement: false, afePattern: 1012 },
    { ...resolveSeedToConfig(298066), autoSectionArrangement: false, afePattern: 1004 },
    { ...resolveSeedToConfig(5), textureComplexity: 'simple' as const },
  ]) {
    const { plan, bass, fills, blank } = take(cfg);
    const all = blank();
    const comp = renderAfeComp(plan.config, all, bass, fills, plan.minor, plan);
    comp.notes.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);
    const gated = closeNoteGates(comp.notes, n => n.midi, plan.totalBeats);
    const expected = articulateComp(gated, all, plan.config, fills, plan.minor, bass, plan);
    passing += expected.passingStarts.size;
    for (const id of expected.passingStarts.keys()) {
      const ch = plan.slots.find(s => s.harmony.id === id)!.harmony;
      assert.ok(plan.bars[ch.bar - 1].comp.allowPassing);
    }
    for (const size of [2, 4] as const) {
      const chords = blank();
      const actual = generateCompBlocks(plan, chords, bass, fills, size);
      const label = cfg.groove + ' seed ' + cfg.seed + ' bars ' + size;
      assert.deepEqual(actual.phrased, expected, label);
      assert.deepEqual(chords, all, label);
      assert.deepEqual(actual.comp.patterns, comp.patterns, label);
      assert.equal(actual.comp.averageVoiceLeadMovement, comp.averageVoiceLeadMovement, label);
    }
  }
  assert.ok(passing > 0);
});
