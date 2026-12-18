import test from 'node:test';
import assert from 'node:assert/strict';
import { createArrangementPlan, generateArrangementScore, performArrangement } from './harmonyEngine';
import { GROOVE_MODE_META } from './corpus100';
import { closeNoteGates, COMP_GRACE, MIDI_PPQN } from './midiNotes';
import { exportProgressionToMidiBytes } from './midiExport';
import { arrangementChecksum } from './arrangementChecksum';
import { performPadScore, writePadBlocks, type PadScore } from './padEngine';
import { phraseBlocks } from './phraseBlocks';
import { resolveSeedToConfig } from './seedFunnel';
import type { PianoNoteEvent } from './types';

test('the score fingerprint covers the performed expression contour independently of PAD notes', () => {
  const score = generateArrangementScore(createArrangementPlan({
    ...resolveSeedToConfig(5), templateA: 'piano_8_minor_line_bass',
    templateB: 'pop_8_minor_prechorus_bridge', templateC: 'acg_piano_minor_harmonic_cadence_4',
  }));
  const song = performArrangement(score);
  const events = song.padCcEvents!;
  // Bar 19 has a sustained cello A2 under the moving piano arpeggio.
  assert.equal(events.length, 104);
  assert.deepEqual(events.filter(e => e.beat >= 72 && e.beat < 76).map(e => [e.cc, e.value]),
    [[11, 84], [11, 96], [11, 86]]);
  assert.equal(events.length, score.padScore.expression.length);
  const fingerprint = arrangementChecksum(song);
  for (const padCcEvents of [[], events.slice(1),
    events.map((e, i) => i === 2 ? { ...e, beat: e.beat + 1 / MIDI_PPQN } : e),
    events.map((e, i) => i === 2 ? { ...e, value: e.value + 1 } : e)])
    assert.notEqual(arrangementChecksum({ ...song, padCcEvents }), fingerprint);
});

test('PAD publishes only closed voices while a tie or a passing step spans two phrases', () => {
  let ties = 0, passing = 0, delayed = 0;
  for (const seed of [5, 20, 26, 42, 127, 621, 945, 1115, 298066]) {
    const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), textureComplexity: 'complex', padEnabled: true });
    const score = generateArrangementScore(plan);
    const { config } = plan;
    const options = {
      arrangement: plan, chords: score.chords, seed, groove: config.groove,
      style: GROOVE_MODE_META[config.groove].bankGroove, keyRootPc: config.keyRootPc,
      isMinor: plan.minor, totalBeats: plan.totalBeats,
      bassNotes: closeNoteGates(score.bassScore.bassNotes, () => 0, plan.totalBeats),
      pianoNotes: score.phrased.notes,
    };
    for (const size of [2, 4] as const) {
      const notes = [], expression = [];
      for (const part of writePadBlocks(options, size)) {
        for (const n of part.notes) {
          // A generator must never come back and lengthen a published note.
          Object.freeze(n);
          if (n.tieChain) ++ties;
          if (n.isPassing) ++passing;
          if (n.onTick < part.firstBar * 1920 - MIDI_PPQN) ++delayed;
        }
        notes.push(...part.notes);
        expression.push(...part.expression);
      }
      assert.deepEqual(notes, score.padScore.notes, 'PAD notes #' + seed);
      assert.deepEqual(expression, score.padScore.expression, 'PAD expression #' + seed);
    }
    const two = performArrangement(generateArrangementScore(plan, 2));
    const four = performArrangement(score);
    for (const format of [0, 1] as const)
      assert.deepEqual(exportProgressionToMidiBytes(two, format), exportProgressionToMidiBytes(four, format));
  }
  assert.ok(ties && passing && delayed, JSON.stringify({ ties, passing, delayed }));
});

test('a short jazz chord can release a forbidden common tone at the written seam', () => {
  for (const [seed, songAssembly, bar, pitch, symbol, ov] of [
    [26, 'rondo', 13, 60, 'B13(#11)', { templateA: 'jazz_8_modal_so_what', templateB: 'lofi_8_jazzhop_minor_circle', templateC: 'rnb_8_just_two_of_us' }],
    [1229, 'jazz_blues', 37, 61, 'C13(#11)', { templateA: 'lofi_8_jazzhop_minor_circle', templateB: 'jazz_12_minor_blues', templateC: 'rnb_8_just_two_of_us' }],
    [127, 'jazz_blues', 35, 59, 'D13(#11)', {}],
  ] as const) {
    const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), ...ov, songAssembly, textureComplexity: 'complex', padEnabled: true });
    const score = generateArrangementScore(plan, 2);
    const slot = plan.slots.find(s => s.harmony.bar === bar && s.harmony.symbol === symbol)!;
    const tick = slot.timing.gridStart * MIDI_PPQN;
    assert.equal(slot.timing.scoreDuration, 1.5);
    assert.ok(score.padScore.notes.some(n => n.midi === pitch && n.offTick === tick - 36));
    assert.ok(!score.padScore.notes.some(n => n.onTick < bar * 1920 && n.offTick > tick));
    if (seed === 26 || seed === 1229) {
      assert.ok(score.bassScore.bassNotes.some(n => n.chordId === slot.harmony.id && pitch - n.midi === 25));
    } else {
      assert.ok(score.phrased.notes.some(n => n.chordId === slot.harmony.id &&
        n.hand === 'RH' && n.midi === pitch+1 && Math.round(n.durationBeats * MIDI_PPQN) >= 168));
    }
  }
});

test('PAD host protects performed intervals without changing pitch or stretching the release lead', () => {
  const score: PadScore = { padProgram: 49, padModeLabel: 'Block', totalBeats: 4,
    notes: [Object.freeze({ chordId: 'a', midi: 64, velocity: 72, onTick: 0, offTick: 1404,
      releaseLead: 36, mode: 'guide_dyad', motion: 'block', tieChain: 0 } as const)],
    expression: [{ tick: 480, value: 90 }] };
  const rh: PianoNoteEvent = { id: 'p', chordId: 'a', midi: 65, startBeat: 2, durationBeats: 1, velocity: 64, hand: 'RH' };
  const project = (b: number) => b * 1.125;
  const gate = (piano: PianoNoteEvent[]) => performPadScore(score, project, [], piano)
    .padNotes.map(n => [n.midi, Math.round(n.durationBeats * MIDI_PPQN)]);
  assert.deepEqual(gate([]), [[64, 1584]]);
  assert.deepEqual(gate([rh]), [[64, 954]]);
  assert.deepEqual(gate([{ ...rh, startBeat: 1 }]), []);
  assert.deepEqual(gate([{ ...rh, compFlags: COMP_GRACE }]), gate([]));
  assert.deepEqual(gate([{ ...rh, durationBeats: 0.25 }]), gate([]));
  assert.equal(performPadScore(score, project, [], []).padCcEvents[0].beat, 1.125);
  const cut = { ...score, notes: [{ ...score.notes[0], releaseLead: 0 }] };
  assert.equal(performPadScore(cut, project, [], []).padNotes[0].durationBeats * MIDI_PPQN,
    Math.round(project(1404 / MIDI_PPQN) * MIDI_PPQN));
});

test('phrase cursors cover a partial tail and reject unsupported widths', () => {
  const plan = createArrangementPlan(resolveSeedToConfig(298066));
  const tail = { ...plan, slots: plan.slots.filter(s => s.harmony.bar <= 7), totalBars: 7 };
  assert.deepEqual([...phraseBlocks(tail, 4)].map(b => [b.firstBar, b.endBar]), [[0, 4], [4, 7]]);
  assert.equal([...phraseBlocks(tail, 2)].at(-1)!.endSlot, tail.slots.length);
  assert.throws(() => phraseBlocks(plan, 3 as 2).next(), RangeError);
});
