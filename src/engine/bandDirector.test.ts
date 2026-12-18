import assert from 'node:assert/strict';
import test from 'node:test';
import { createArrangementPlan, generateArrangementScore, performArrangement } from './harmonyEngine';
import { resolveSeedToConfig } from './seedFunnel';
import { exportProgressionToMidiBytes } from './midiExport';
import { midiTracks } from '../../tests/readMidi';
import { assertAfeFillRoles } from '../../tests/assertFill';
import type { GeneratorConfig } from './types';

function play(seed: number, options: Partial<GeneratorConfig> = {}) {
  const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), ...options });
  const score = generateArrangementScore(plan);
  const song = performArrangement(score);
  const [track] = midiTracks(exportProgressionToMidiBytes(song, 0));
  const messages = (bar: number, status: number) => track.messages.filter(e =>
    e.status === status && e.tick >= (bar - 1) * 1920 && e.tick < bar * 1920);
  const keys = (bar: number) => score.phrased.notes.filter(n =>
    n.startBeat >= (bar - 1) * 4 && n.startBeat < bar * 4);
  return { plan, score, song, messages, keys, midi: track.messages };
}

test('a Jazz drum answer leaves all four walking quarters audible, a Bass answer takes the swung pickup', () => {
  const { plan, score, messages } = play(51, {
    templateA: 'lofi_8_jazzhop_minor_circle',
    templateB: 'rnb_8_just_two_of_us',
    templateC: 'jazz_min_251_8',
  });
  const answer = plan.bars[7];
  assert.equal(answer.cue, 'drum_conversation');
  assert.equal(answer.bassRestMask, 0);
  const walk = messages(8, 0x93);
  assert.deepEqual(walk.map(n => n.key), [47, 51, 47, 39]);
  assert.ok(walk.every((n, i) => Math.abs(n.tick - (28 + i) * 480) <= 10));
  const brush = score.drumScore.hits.filter(h => h.bar === 8 && h.isFill);
  assert.ok(brush.some(h => h.piece === 'brush_tap' && h.straightBeatInBar > 3));
  assert.ok(messages(8, 0x99).filter(m => m.tick >= 31 * 480).length >= 3);
  assert.equal(plan.bars[31].cue, 'bass_spotlight');
  assert.ok(!score.drumScore.hits.some(h => h.bar === 32 && h.isFill));
  const pickup = messages(32, 0x93);
  assert.deepEqual(pickup.map(n => n.key), [47, 51, 47, 42, 39]);
  assert.ok(pickup[3].tick > 126.5 * 480 && pickup[3].tick < 127 * 480);
});

test('a thinned Jazz phrase keeps the two-feel, while a fills-off drummer leaves room for Bass', () => {
  const simple = play(46, { textureComplexity: 'simple' });
  const full = play(46, { textureComplexity: 'complex' });
  const fillsOff = play(46, { textureComplexity: 'simple', drumFillEnabled: false });
  const drumsOff = play(46, { textureComplexity: 'simple', drumsEnabled: false });
  const bassOff = play(46, { textureComplexity: 'simple', drumFillEnabled: false, bassMode: 'off' });

  function bassAt(take: ReturnType<typeof play>, bar: number) {
    const written = take.score.bassScore.bassNotes.filter(n => Math.floor(n.startBeat / 4) === bar - 1);
    const midi = take.messages(bar, 0x93);
    assert.deepEqual(midi.map(m => m.key), written.map(n => n.midi));
    for (const [i, note] of written.entries()) {
      const beat = note.startBeat % 4;
      const swung = Math.floor(beat) + (beat % 1 ? take.plan.contract.swingRatio : 0);
      assert.ok(Math.abs(midi[i].tick - ((bar - 1) * 4 + swung) * 480) < 20);
    }
    return written.map(n => n.startBeat % 4);
  }
  // Both drive phrases have full Bass. Only the first has a sparse drummer.
  assert.ok(simple.plan.bars[15].drumSparse && !simple.plan.bars[31].drumSparse);
  assert.equal(simple.plan.bars[15].cue, 'steady_pocket');
  assert.deepEqual(bassAt(simple, 16), [0, 2]);
  assert.deepEqual(simple.messages(16, 0x93).map(m => m.key), [40, 44]);
  assert.deepEqual(bassAt(full, 16), [0, 2, 3.5]);
  for (const [take, bar] of [[simple, 32], [full, 32], [fillsOff, 16]] as const) {
    assert.equal(take.plan.bars[bar - 1].cue, 'bass_spotlight');
    assert.deepEqual(bassAt(take, bar), [0, 2, 2.5, 3, 3.5]);
    assert.ok(!take.score.drumScore.hits.some(h => h.bar === bar && h.isFill));
  }
  assert.deepEqual(bassAt(drumsOff, 16), [0, 2]);
  assert.deepEqual(bassAt(bassOff, 16), []);
  assert.ok(drumsOff.song.drums.length === 0 && bassOff.song.drums.length > 0);
});

test('a half-time Rhodes buildup answers across both changes and releases beat four', () => {
  const { plan, keys, messages } = play(22);
  const bar = plan.bars[27];
  assert.equal(plan.songPalette!.sections[bar.section].seam, 'buildup');
  assert.equal(bar.comp.role, 'answer');
  assert.equal(bar.comp.resolvedPattern, 2011);
  const rh = keys(28).filter(n => n.hand === 'RH');
  assert.deepEqual(rh.map(n => n.startBeat - 108), [0.5, 0.5, 1.5, 2.5, 2.5, 2.5, 2.5]);
  assert.deepEqual(messages(28, 0x92).filter(n => n.tick >= 110 * 480).map(n => n.key).sort(),
    [57, 59, 62, 65]);
  assert.ok(messages(28, 0x82).every(n => n.tick < 111 * 480));
});

test('a slow jam swell supports both ii–V grips without an extra drum turnaround', () => {
  const { plan, keys, messages, score } = play(12, { padEnabled: true });
  assert.equal(plan.bars[19].cue, 'harmonic_swell');
  assert.deepEqual(score.chords.filter(c => c.bar === 20).map(c => c.symbol), ['Dm7(b5)', 'G7alt']);
  assert.deepEqual(keys(20).filter(n => n.startBeat >= 78).map(n => n.startBeat - 76),
    [2.25, 2.5, 2.75, 3.25, 3.5]);
  const contour = score.padScore.expression.filter(e => e.tick >= 76*480 && e.tick < 80*480);
  assert.deepEqual(contour.map(e => e.value), [76,94,108,76,94,108]);
  const cc = messages(20, 0xb4).filter(n => n.key === 11);
  assert.equal(cc.filter(e => e.value === 108).length, 2);
  assert.ok(cc.every((e, i) => !i || (e.tick > cc[i-1].tick && Math.abs(e.value! - cc[i-1].value!) <= 3)));
  assert.ok(!score.drumScore.hits.some(h => h.bar === 20 && h.isFill));
});

test('a muted swell keeps the original pocket, including all non-PAD MIDI events', () => {
  // Pop B2 would gain a tambourine if the quiet bar reopened drum ornaments.
  // Jazz defaults to PAD off. The slow jam covers a split chord and a single-voice reprise.
  for (const [seed, bar] of [[1,28], [13,28], [12,20], [16,40], [35,28], [10,20], [152,12]]) {
    const on = play(seed, { padEnabled: true });
    const off = play(seed, seed === 13 || seed === 152 ? {} : { padEnabled: false });
    const a = on.plan.bars[bar-1], b = off.plan.bars[bar-1];
    assert.equal(a.cue, 'harmonic_swell');
    assert.ok(a.pad.tier && a.pad.swell === 2);
    assert.ok(on.messages(bar, 0x94).length);
    assert.ok(on.messages(bar, 0xb4).some(m => m.key === 11 && m.value === 108));
    assert.equal(b.cue, 'steady_pocket');
    assert.equal(b.allowMicroFill, false);
    assert.ok(off.plan.bars.every(row => row.cue !== 'harmonic_swell' && !row.pad.tier && !row.pad.swell));
    assert.deepEqual(off.midi, on.midi.filter(m => (m.status & 15) !== 4), 'seed ' + seed);
  }
});

test('enabling PAD cannot open an excluded verse in a light arrangement', () => {
  const { plan, messages } = play(3, { padEnabled: true, textureComplexity: 'simple' });
  assert.equal(plan.bars[7].cue, 'steady_pocket');
  assert.equal(plan.bars[7].pad.tier, 0);
  assert.equal(plan.bars[7].pad.swell, 0);
  assert.deepEqual(messages(8, 0x94), []);
  assert.deepEqual(messages(8, 0xb4), []);
  // Eb4 sustains across both bars. Verify its sounding gate, not a retrigger.
  assert.ok(messages(19, 0x94).some(e => e.key === 63 && e.tick === 72 * 480));
  assert.deepEqual(messages(20, 0x94), []);
  assert.deepEqual(messages(20, 0x84).map(e => [e.key, e.tick]), [[63, 80 * 480 - 36]]);
});

test('Cantabile keeps the singing piano answer on the last active half-phrase before a taper', () => {
  const { plan, keys, song } = play(57);
  assert.equal(plan.bars[39].cue, 'piano_turnaround');
  assert.equal(plan.bars[43].cue, 'quiet_taper');
  assert.deepEqual(keys(40).filter(n => n.hand === 'RH' && n.startBeat >= 159)
    .map(n => [n.startBeat - 159, n.midi]), [[0,54],[0.25,63],[0.5,68],[0.75,63]]);
  assertAfeFillRoles(song);
});

test('manual drums-off Jazz plays its companion on long and split chords with independent Bass and register controls', () => {
  const ov51 = {
    templateA: 'lofi_8_jazzhop_minor_circle',
    templateB: 'rnb_8_just_two_of_us',
    templateC: 'jazz_min_251_8',
  } as const;
  for (const [seed, pattern, split, attacks] of [[51,3020,9,[0,1.5,3,3.5]], [28,3030,11,[0,2,3.5]]] as const) {
    for (const bassMode of ['on','off'] as const) for (const afeNarrow of [false,true]) {
      const { plan, score, keys, song, messages } = play(seed, {
        ...(seed === 51 ? ov51 : {}),
        drumsEnabled: false, bassMode, afeNarrow,
      });
      assert.equal(song.drums.length, 0);
      for (const bar of [5, split]) {
        const slots = score.chords.filter(c => c.bar === bar);
        assert.equal(slots.length, bar === 5 ? 1 : 2);
        assert.equal(plan.bars[bar-1].comp.resolvedPattern, pattern);
        const rh = keys(bar).filter(n => n.hand === 'RH');
        assert.deepEqual([...new Set(rh.map(n => n.startBeat % 4))], [...attacks]);
        assert.equal(new Set(rh.map(n => n.chordId)).size, slots.length);
        assert.ok(rh.filter(n => n.startBeat % 4 === 3.5).length >= 2);
        assert.ok(messages(bar, 0x92).length >= rh.length);
        const lh = keys(bar).filter(n => n.hand === 'LH');
        const low = messages(bar, 0x93);
        if (bassMode === 'on') {
          assert.equal(lh.length, 0);
          assert.equal(low[0].key % 12, slots[0].bassPc);
        } else {
          assert.equal(low.length, 0);
          assert.equal(lh[0].startBeat % 4, 0);
          assert.equal(lh[0].midi % 12, slots[0].bassPc);
        }
      }
    }
  }
});
