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
    timing, lhNotes: [], rhNotes: [],
  }));
  return { plan, bass, fills, blank };
}

test('light hands retain the section role, its base pattern and the written upbeat', () => {
  const planner = createCompModule(() => {});
  for (const [section, bar, role] of [[1, 0, 1], [2, 0, 2], [3, 0, 3], [4, 4, 4], [4, 6, 1], [5, 0, 5]]) {
    assert.equal(planner.plan_role(section, bar, 2), role);
    assert.equal(planner.plan_role(section, bar, 4), section === 4 && bar >= 4 ? 4 : role);
    for (let groove = 0; groove < 10; ++groove) {
      for (const variant of [0, 1]) {
        const draw = (density: number) => planner.plan_pattern(groove, variant, 77, role, density, 0, 1);
        assert.equal(draw(0x81), draw(1));
      }
    }
  }
  for (const light of [0, 1]) {
    assert.equal(planner.plan_pickup(1074, 1074, 1, 1, 120, light), 240); // PP-02 already plays 4&
    assert.equal(planner.plan_pickup(1070, 1070, 2, 1, 120, light), 0); // preserve the 4e, 4&, 4a tag
  }
});

test('PianoSong routes each bar once, retaining self-sufficient solo textures through the actual take', () => {
  const cases = [
    { base: 1080, code: 'PT-08A', solo: 1080, soloCode: 'PT-08A', fill: 2080, fillCode: 'PT-08F1' },
    { base: 1081, code: 'PT-08B', solo: 1081, soloCode: 'PT-08B', fill: 2081, fillCode: 'PT-08F2' },
    { base: 1083, code: 'AFE-08D', solo: 3080, soloCode: 'PT-08DO', fill: 2080, fillCode: 'PT-08F1' },
    { base: 1085, code: 'PS-01', solo: 1085, soloCode: 'PS-01', fill: 2080, fillCode: 'PT-08F1' },
    { base: 1086, code: 'PS-03', solo: 1086, soloCode: 'PS-03', fill: 2081, fillCode: 'PT-08F2' },
    { base: 1087, code: 'PS-04', solo: 1087, soloCode: 'PS-04', fill: 2080, fillCode: 'PT-08F1' },
  ];
  for (const row of cases) for (const afeNarrow of [false, true]) {
    const config = { ...resolveSeedToConfig(5), textureComplexity: 'complex' as const, bassMode: 'off' as const,
      afePattern: row.base, afeNarrow, autoSectionArrangement: true };
    const plan = createArrangementPlan(config);
    const score = generateArrangementScore(plan);
    const seen = new Set<number>();
    for (const ch of score.chords) {
      if (ch.directive?.hold) continue;
      const bar = plan.bars[ch.bar - 1];
      const use = ch.directive?.parts?.compSolo ? 2 : bar.fill ? 1 : 0;
      const expected = use === 2 ? row.solo : use ? row.fill : afeNarrow ? 4080 : row.base;
      const code = use === 2 ? row.soloCode : use ? row.fillCode : afeNarrow ? 'PT-08N' : row.code;
      assert.deepEqual([bar.comp.pattern, bar.comp.use, bar.comp.resolvedPattern], [row.base, use, expected]);
      assert.deepEqual(ch.afePatterns, [code]);
      seen.add(use);
    }
    assert.deepEqual(seen, new Set([0, 1, 2]));
    assert.ok(score.phrased.notes.every(n => n.midi <= (afeNarrow ? 60 : 72)));

    // The independent chord audition has no L1b directives. Its solo route
    // and performed wave or Alberti motion must agree with the planned bar.
    const first = score.chords[0];
    assert.equal(plan.bars[0].comp.use, 2);
    const audition = renderAfeComp({ ...config, drumsEnabled: false }, [
      { ...first, directive: undefined, timing: undefined, rhNotes: [], lhNotes: [] },
    ], []);
    assert.deepEqual(audition.patterns, [row.soloCode]);
    for (const notes of [audition.notes, score.phrased.notes.filter(n => n.chordId === first.id)]) {
      const left = notes.filter(n => n.hand === 'LH');
      assert.equal(left[0].midi % 12, first.bassPc);
      if (row.soloCode === 'PS-01') {
        const line = notes.filter(n => n.hand === 'RH' && n.startBeat > 0);
        assert.ok(line.length >= 5);
        assert.equal(new Set(line.map(n => n.startBeat)).size, line.length);
        assert.ok(line.every((n, i) => !i || line[i-1].midi !== n.midi));
      } else if (row.soloCode === 'PT-08A') {
        assert.ok(notes.some(n => n.hand === 'RH' && (n.rollOffsetMs ?? 0) >= 24));
      } else if (row.soloCode === 'PS-04') {
        const line = notes.filter(n => n.hand === 'RH');
        assert.ok(line.length >= 4 && line.every((n, i) => !i || line[i-1].midi !== n.midi));
      } else {
        assert.ok(new Set(left.map(n => n.midi)).size >= 3);
      }
    }

    const locked = createArrangementPlan({ ...config, autoSectionArrangement: false });
    assert.ok(locked.bars.every(b => b.comp.pattern === row.base && b.comp.use === 0 &&
      b.comp.resolvedPattern === (afeNarrow ? 4080 : row.base)));
    const lockedTake = generateArrangementScore(locked);
    assert.deepEqual(lockedTake.comp.patterns, [afeNarrow ? 'PT-08N' : row.code]);
  }
  assert.throws(() => createArrangementPlan({ ...resolveSeedToConfig(5), afePattern: 9999 }), /Invalid Comp pattern/);
});

test('a thinned grip keeps written offsets and plays its first remaining finger at the head', () => {
  for (const seed of [1, 2, 5, 6, 12, 22, 80]) {
    const cfg = seed === 1 ? { ...resolveSeedToConfig(seed), afePattern: 1073 } : resolveSeedToConfig(seed);
    const { plan, bass, fills, blank } = take(cfg);
    assertCompGestures(renderAfeComp(plan.config, blank(), bass, fills, plan.minor, plan).notes);
    for (const width of [2, 4] as const) {
      const score = generateArrangementScore(plan, width);
      assertCompGestures(score.phrased.notes);
      const song = performArrangement(score);
      assertCompGestures(song.notes);
      if (seed === 1) {
        const roll = song.notes.filter(n => n.gridTick === 360);
        assert.deepEqual(roll.map(n => [n.rollOffsetMs, Math.round(n.startBeat * 480)]), [[11,361],[22,368]]);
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
    // PT-02A answers the full 2& grip with its two written guide tones on 4&.
    assert.deepEqual(score.phrased.notes.filter(n => Math.round(n.startBeat * 480) === bar + 720)
      .map(n => n.midi), [59, 66, 70]);
    assert.deepEqual(grip.map(n => Math.round(n.durationBeats * 480)), [144, 144]);
    const played = performArrangement(score).notes.filter(n => n.gridTick === bar + 1680);
    // Swing alone maps 1680..1824 to 1749..1851. RH and jitter move
    // both ends by 13 ticks, leaving the intended 102 ticks of sound.
    assert.deepEqual(played.map(n => [n.midi, Math.round(n.startBeat * 480) - bar, Math.round(n.durationBeats * 480)]),
      [[59, 1762, 102], [66, 1762, 102]]);
  }
});

test('a free roll lifts as one hand while edits, slot ends, breaths and explicit releases stay fixed', () => {
  const part = performArrangement(generateArrangementScore(createArrangementPlan({
    ...resolveSeedToConfig(1), afePattern: 1073,
  })));
  const at = (tick: number, song = part) => song.notes.filter(n => n.gridTick === tick)
    .map(n => [Math.round(n.startBeat * 480), Math.round((n.startBeat + n.durationBeats) * 480)]);
  assert.deepEqual(at(13440), [[13446, 13772], [13453, 13772], [13459, 13772]]);
  assert.deepEqual(at(1320), [[1324, 1920], [1331, 1914]]);
  // The drums-off roll and the single answering finger share the written release limits.
  assert.deepEqual(at(30720), [[30724, 31056], [30724, 31056], [30735, 31056], [30746, 31056]]);
  assert.deepEqual(at(32400), [[32409, 32616]]);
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
  // PT-04B has four attacks for C13 in the original 2+2 bar. With only
  // half a beat before the next change it must state the guides together.
  const clipped = () => blank().map(ch => {
    if (ch.bar !== 29) return ch;
    const first = ch.beatStart === 112;
    const beatStart = first ? 112 : 112.5, durationBeats = first ? 0.5 : 3.5;
    return { ...ch, beatStart, durationBeats, timing: {
      scoreStart: beatStart, scoreDuration: durationBeats, gridStart: beatStart, compGridStart: beatStart, bassGridStart: beatStart,
    } };
  });
  for (const size of [2, 4] as const) {
    const open = generateCompBlocks(authorized, blank(), bass, fills, size);
    assert.deepEqual(open.phrased.notes.filter(n => n.startBeat > 112 && n.startBeat < 113)
      .map(n => n.midi), [58, 64, 69]);
    assert.ok(!open.phrased.notes.some(n => n.id.startsWith('arrival-')));
    const regular = generateCompBlocks(plan, clipped(), bass, fills, size);
    assert.deepEqual(regular.phrased.notes.filter(n => n.startBeat === 112.25).map(n => n.midi), [58, 64]);
    assert.equal(regular.phrased.passingStarts.size, 0);
    assert.ok(!regular.phrased.notes.some(n => n.id.startsWith('arrival-')));
    let arrivals = 0;
    const chords = clipped();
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

test('sweeping arpeggios join the hands without a repeated key across both bar phases and all 12 keys', () => {
  for (const [groove, afePattern] of [
    ['lofi_halftime', 1015],
    ['pianosong', 1086],
    ['pianosong_cinematic', 1095],
  ] as const) for (let keyRootPc = 0; keyRootPc < 12; keyRootPc++) {
    const cfg = {
      ...resolveSeedToConfig(4),
      songAssembly: 'single' as const,
      template: 'piano_8_minor_chromatic_sigh' as const,
      keyRootPc,
      groove,
      afePattern,
      autoSectionArrangement: true,
      drumsEnabled: false,
      bassMode: 'off' as const,
      harmonyL2Mask: 0,
    };
    const plan = createArrangementPlan(cfg);
    for (const afeNarrow of [false, true]) for (const external of [false, true]) for (const durationBeats of [1, 2, 4]) {
      const chords: ChordEvent[] = plan.slots.slice(0, 2).map(({ harmony }, i) => ({
        ...harmony, directive: undefined, timing: undefined, beatStart: i * 4, durationBeats, lhNotes: [], rhNotes: [],
      }));
      const bass: BassNoteEvent[] = external ? chords.map(ch => ({
        id: 'bass-' + ch.id, chordId: ch.id, role: 'root', intent: 'anchor', midi: 36 + ch.bassPc,
        startBeat: ch.beatStart, durationBeats, velocity: 70,
      })) : [];
      const take = renderAfeComp({ ...cfg, afeNarrow }, chords, bass);
      for (const ch of chords) {
        const label = [afePattern, ch.bar, ch.symbol, afeNarrow, external, durationBeats].join(' ');
        const keys = take.notes.filter(n => n.chordId === ch.id);
        const lh = keys.filter(n => n.hand === 'LH').map(n => n.midi);
        const rh = keys.filter(n => n.hand === 'RH');
        const anchor = 36 + ch.bassPc;
        // In one beat the opening shell can occupy every key above the bassist.
        if (durationBeats > 1) assert.equal(lh.length, 3, label);
        else if (!external) assert.equal(lh.length, 2, label);
        else assert.ok(lh.every(m => rh.every(n => n.midi !== m)), label);
        if (external) assert.ok(lh.every(m => m >= anchor + 5 && m % 12 !== ch.bassPc), label);
        else {
          assert.equal(lh[0], anchor, label);
          assert.ok(lh.every((m, i) => !i || m > lh[i - 1]), label);
          if (keyRootPc === 7 && !afeNarrow && durationBeats === 4)
            assert.deepEqual(lh, [anchor, anchor + 7, anchor + 12], label);
        }
        assert.ok(lh.every((m, i) => !i || m !== lh[i - 1]), label);
        assert.ok(rh.every(n => n.midi <= (afeNarrow ? 60 : 72)), label);
        if (durationBeats === 4) {
          assert.equal(rh.length, 4, label);
          assert.equal(new Set(rh.map(n => n.startBeat)).size, 4, label);
          assert.ok(rh.every((n, i) => !i || n.midi !== rh[i - 1].midi), label);
        } else {
          assert.ok(rh.length >= 2 && rh.every(n => n.startBeat === ch.beatStart + (durationBeats === 1 ? 0 : 1.5)), label);
        }
        if (durationBeats > 1) assert.notEqual(lh.at(-1), rh[0].midi, label);
      }
    }
  }
});

test('performed arpeggios keep their written RH contour through inversions and active Bass', () => {
  for (const [seed, bar, pattern, external, expected] of [
    [4, 2, 1095, false, [59, 66, 59, 55]],
    [4, 29, 1095, true, [57, 59, 66, 59]],
    [11, 21, 1015, true, [54, 64, 61, 54]],
    [67, 2, 1015, false, [57, 60, 50]],
    [91, 3, 1086, false, [59, 62, 66, 62]],
  ] as const) {
    const plan = createArrangementPlan(resolveSeedToConfig(seed));
    const slot = plan.slots.find(s => s.harmony.bar === bar)!;
    assert.equal(plan.bars[bar - 1].comp.resolvedPattern, pattern);
    assert.equal(slot.bass, external);
    const song = performArrangement(generateArrangementScore(plan));
    const keys = song.notes.filter(n => n.chordId === slot.harmony.id);
    assert.deepEqual(keys.slice(0, 3).map(n => n.hand), ['LH', 'LH', 'LH']);
    assert.deepEqual(keys.filter(n => n.hand === 'RH').map(n => n.midi), expected);
    assert.ok(keys.every((n, i) => !i || n.midi !== keys[i - 1].midi), `#${seed} bar ${bar}`);
  }
});

test('solo rolls preserve the bass anchor and the performed finger spacing of the first grip', () => {
  for (const [groove, afePattern, gap] of [
    ['boombap', 1006, 44],
    ['lofi_halftime', 1014, 52],
    ['pop_16th_ballad', 1075, 36],
    ['pianosong', 1080, 32],
    ['pianosong_cinematic', 1090, 24],
    ['pianosong_cinematic', 1096, 42],
  ] as const) {
    const cfg = {
      ...resolveSeedToConfig(4),
      songAssembly: 'single' as const,
      template: 'piano_8_minor_chromatic_sigh' as const,
      keyRootPc: 7,
      groove,
      afePattern,
      autoSectionArrangement: true,
      drumsEnabled: false,
      bassMode: 'off' as const,
      harmonyL2Mask: 0,
    };
    const plan = createArrangementPlan(cfg);
    assert.equal(plan.bars[0].comp.use, 2);
    assert.equal(plan.bars[0].comp.resolvedPattern, afePattern, `${groove} ${afePattern} self-sufficient solo`);
    const song = performArrangement(generateArrangementScore(plan));
    const first = song.notes.filter(n => n.gridTick === 0);
    const rh = first.filter(n => n.hand === 'RH');
    assert.equal(first.find(n => n.hand === 'LH')?.midi, 43);
    assert.deepEqual(rh.map(n => n.rollOffsetMs), [0, gap, gap * 2]);
    assert.deepEqual(rh.map(n => Math.round((n.startBeat - first[0].startBeat) * 480)),
      [0, gap, gap * 2].map(ms => Math.round(ms * cfg.tempoBpm * 480 / 60000)));
  }
});

test('expanded bed textures diversify openings and decouple outro draws', () => {
  // Count the performed opening, excluding sustained buttons from the paired draws.
  const counts = new Map<string, Map<number, number>>();
  let introOutroBoth = 0, introOutroDiff = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const cfg = resolveSeedToConfig(seed);
    const plan = createArrangementPlan(cfg);
    const first = plan.songPalette?.sections[0];
    const last = plan.songPalette?.sections.at(-1);
    if (first?.slotRef === 'intro') {
      const m = counts.get(cfg.groove) ?? new Map<number, number>();
      const p = plan.bars[0].comp.resolvedPattern;
      m.set(p, (m.get(p) ?? 0) + 1);
      counts.set(cfg.groove, m);
    }
    if (last?.slotRef === 'outro') {
      const outBar = plan.bars[plan.bars.length - last.bars];
      assert.equal(outBar.comp.role, 'outro');
      if (first?.slotRef === 'intro' && plan.songPalette?.outro !== 'button') {
        introOutroBoth++;
        if (plan.bars[0].comp.resolvedPattern !== outBar.comp.resolvedPattern) introOutroDiff++;
      }
    }
  }
  for (const g of ['boombap', 'lofi_halftime', 'pop_16th_ballad', 'pianosong', 'pianosong_cinematic']) {
    const m = counts.get(g)!;
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    const top = Math.max(...m.values());
    assert.ok(m.size >= 3, `${g} should draw >= 3 distinct intro textures (got ${m.size})`);
    assert.ok(top / total <= 0.45, `${g} top intro texture share too high (${top}/${total})`);
  }
  assert.ok(introOutroBoth >= 100 && introOutroDiff / introOutroBoth >= 0.45,
    `Outro should decouple from Intro (${introOutroDiff}/${introOutroBoth})`);
});
