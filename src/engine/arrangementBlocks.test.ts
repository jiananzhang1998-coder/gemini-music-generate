import test from 'node:test';
import assert from 'node:assert/strict';
import { createArrangementPlan, generateArrangementScore, writeArrangementBlocks } from './harmonyEngine';
import { planArrangement } from './arrangementPlan';
import { generateBassScore } from './bassPadEngine';
import { resolveSeedToConfig } from './seedFunnel';
import { generatePadScore } from './padEngine';
import { generateCompBlocks } from './compBlocks';
import { closeNoteGates } from './midiNotes';
import { GROOVE_MODE_META } from './corpus100';

test('each pull advances the four writers without generating the rest of the song', () => {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(298066), padEnabled: true });
  for (const width of [2, 4] as const) {
    const read = { drums: 0, bass: 0, comp: 0, pad: 0 };
    const bars = plan.bars.map(bar => ({
      ...bar,
      get audible() { read.drums = Math.max(read.drums, bar.bar); return bar.audible; },
      get comp() { read.comp = Math.max(read.comp, bar.bar); return bar.comp; },
    }));
    const slots = plan.slots.map(slot => ({
      ...slot, get bass() { read.bass = Math.max(read.bass, slot.harmony.bar); return slot.bass; },
    }));
    const pad = { ...plan.pad, bars: plan.pad.bars.map((bar, i) => ({
      ...bar, get tier() { read.pad = Math.max(read.pad, i + 1); return bar.tier; },
    })) };
    const cursor = writeArrangementBlocks({ ...plan, bars, slots, pad }, width);
    assert.deepEqual(read, { drums: 0, bass: 0, comp: 0, pad: 0 });
    for (let i = 1; i <= 2; ++i) {
      const step = cursor.next();
      assert.ok(!step.done);
      const end = i * width;
      assert.equal(step.value.endBar, end);
      assert.deepEqual(read, { drums: end, bass: end + width, comp: end + 1, pad: end });
    }
  }
});

test('Comp previews Bass across one or more held blocks, including pickups and a final PAD release', () => {
  const base = createArrangementPlan({ ...resolveSeedToConfig(101), songAssembly: 'single', template: '1645',
    groove: 'boombap', padEnabled: true, bassMode: 'on', rhythmicDisplacement: true });
  const { config, minor } = base;
  for (const lengths of [[4, 2], [6, 2, 4], [10, 2, 4]]) {
    // The second slot arrives on beat one of bar 5, or anticipates bar 7 / 11.
    // Its first grip needs the Bass for that same slot even across empty blocks.
    const slots = base.slots.slice(0, lengths.length);
    let bars = 0;
    const written = slots.map(({ harmony }, i) => {
      const chord = { ...harmony, bar: bars + 1, beatStart: bars * 4, durationBeats: lengths[i] * 4 };
      bars += lengths[i];
      return chord;
    });
    const planned = planArrangement(config, written, undefined, Array(bars).fill(0.76), minor,
      base.authoredForm, base.originalH44, slots.map(s => s.avoidMask));
    const plan = { ...base, ...planned, totalBeats: bars * 4 };
    assert.equal(plan.slots[1].pickup, lengths[0] === 4 ? 'none' : 'comp');
    const chords = plan.slots.map(({ harmony, timing }, i) => ({ ...harmony, timing,
      beatStart: timing.gridStart, durationBeats: (plan.slots[i + 1]?.timing.gridStart ?? plan.totalBeats) - timing.gridStart }));
    const fills = new Set(plan.bars.filter(b => b.fill).map(b => b.bar));
    const bass = generateBassScore({ plan, chords, groove: config.groove, drumVariant: config.drumKitVariant ?? 0,
      drumsEnabled: true, bassMode: 'on', keyRootPc: config.keyRootPc,
      isMinor: minor, seed: config.seed ^ 0x42415353, fillBarsSet: fills });
    const bassNotes = closeNoteGates(bass.bassNotes, () => 0, plan.totalBeats);
    assert.ok(bassNotes.some(n => n.chordId === chords[1].id));
    const { phrased } = generateCompBlocks(plan, chords, bassNotes, fills);
    const pad = generatePadScore({ arrangement: plan, chords, pianoNotes: phrased.notes, bassNotes,
      style: GROOVE_MODE_META[config.groove].bankGroove, groove: config.groove, keyRootPc: config.keyRootPc,
      isMinor: minor, padEnabled: true, requestedProgram: config.padProgram, seed: config.seed, totalBeats: plan.totalBeats });
    assert.ok(pad.notes.length);
    for (const width of [2, 4] as const) {
      const reads: number[] = [];
      const tracked = plan.slots.map((slot, i) => ({ ...slot, get bass() { reads.push(i); return slot.bass; } }));
      const blocks = Array.from(writeArrangementBlocks({ ...plan, slots: tracked }, width), block => {
        // During the hold only its own Bass and the preview block are needed.
        if (block.endSlot === 1) assert.deepEqual(reads, [0, 1]);
        return block;
      });
      assert.equal(blocks.length, Math.ceil(bars / width));
      assert.deepEqual(reads, slots.map((_, i) => i));
      for (const block of blocks.filter(b => b.firstSlot === b.endSlot)) {
        assert.equal(block.bassNotes.length + block.bassActiveBars.size, 0);
        assert.equal(block.comp.notes.length + block.comp.passing.length, 0);
      }
      assert.deepEqual(blocks.flatMap(b => b.bassNotes), bass.bassNotes);
      assert.deepEqual([...blocks.flatMap(b => b.comp.notes), ...blocks.flatMap(b => b.comp.passing)], phrased.notes);
      assert.deepEqual(blocks.flatMap(b => b.pad.notes), pad.notes);
      assert.deepEqual(blocks.flatMap(b => b.pad.expression), pad.expression);
    }
  }
});

test('committed attacks stay unchanged through later holds and the final release', () => {
  for (const seed of [298066, 621, 1115, 1266, 127, 945]) {
    const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), textureComplexity: 'complex', padEnabled: seed !== 298066 });
    const { config } = plan;
    const score = generateArrangementScore(plan);
    const bass = closeNoteGates(score.bassScore.bassNotes, () => 0, plan.totalBeats);
    // Independent readers inspect the complete upstream parts at once.
    const chords = score.chords.map(ch => ({ ...ch, lhNotes: [], rhNotes: [], afePatterns: undefined }));
    const { phrased } = generateCompBlocks(plan, chords, bass, new Set(score.fillBars));
    const pad = generatePadScore({
      arrangement: plan, chords, pianoNotes: phrased.notes, bassNotes: bass,
      style: GROOVE_MODE_META[config.groove].bankGroove, groove: config.groove,
      keyRootPc: config.keyRootPc, isMinor: plan.minor, padEnabled: config.padEnabled,
      requestedProgram: config.padProgram, seed: config.seed, totalBeats: plan.totalBeats,
    });
    for (const width of [2, 4] as const) {
      const blocks = Array.from(writeArrangementBlocks(plan, width), block => {
        for (const items of [block.hits, block.bassNotes, block.comp.notes, block.comp.passing,
          block.pad.notes, block.pad.expression]) {
          items.forEach(Object.freeze);
          Object.freeze(items);
        }
        return block;
      });
      assert.equal(blocks.length, Math.ceil(plan.totalBars / width));
      assert.deepEqual(blocks.flatMap(b => b.hits), score.drumScore.hits);
      assert.deepEqual(blocks.flatMap(b => b.bassNotes), score.bassScore.bassNotes);
      assert.deepEqual([...blocks.flatMap(b => b.comp.notes), ...blocks.flatMap(b => b.comp.passing)], phrased.notes);
      assert.deepEqual(blocks.flatMap(b => b.pad.notes), pad.notes);
      assert.deepEqual(blocks.flatMap(b => b.pad.expression), pad.expression);
    }
  }
});
