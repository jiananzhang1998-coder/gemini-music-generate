import assert from 'node:assert/strict';
import test from 'node:test';
import { CHORD_QUALITY_REGISTRY, createArrangementPlan, generateProgression } from './harmonyEngine';
import { afeScaleMaskByName } from './kb/afeKb';
import { chooseSeam } from './seamPlanner';
import { buildHarmonyLabProgression, HARMONY_LAB_EXAMPLES } from './harmonyLabCatalog';
import { resolveSeedToConfig } from './seedFunnel';
import { exportProgressionToMidiBytes } from './midiExport';
import { midiTracks } from '../../tests/readMidi';
import type { ChordEvent, ChordQualityId } from './types';

const score = (seed: number, harmonyL2Mask = 7, ov: Record<string, unknown> = {}) =>
  createArrangementPlan({ ...resolveSeedToConfig(seed), ...ov, harmonyL2Mask }).slots.map(s => s.harmony);
const shape = (c: ChordEvent) => [c.rootPc, c.bassPc, c.qualityId, c.timing?.scoreDuration ?? c.durationBeats];

test('M3 keeps written ii–V pairs, deceptive cadences, parallel roots and the next phrase’s ii–V–I', () => {
  for (const [seed, bar] of [[6, 4], [12, 20], [14, 28], [16, 20], [18, 28]]) {
    const at = (mask: number) => score(seed, mask).filter(c => c.bar === bar || c.bar === bar + 1);
    const result = at(7);
    assert.deepEqual(result.map(shape), at(3).map(shape), 'seed ' + seed);
    assert.ok(result.every(c => c.harmonyStep !== 3));
  }
});

test('two new slots lead home in the same domain and use a minor preparation for minor pedal bass', () => {
  const cases = [
    [9, 4, 'dom9sus4', 'dom7', 7, 7, {}],
    [223, 4, 'm7', 'dom7b9', 5, 7, { templateA: 'pop_8_minor_andalusian', templateB: 'acg_piano_minor_harmonic_cadence_4', templateC: 'pop_min_dorian_lift_8' }],
    [2749, 20, 'm9', 'full_dom13', 5, 10, {}],
    [71, 4, 'maj9', 'add9', 8, 10, {}],
  ] as const;
  for (const [seed, bar, opening, last, firstDegree, lastDegree, ov] of cases) {
    const [a, b, head] = score(seed, 7, ov).filter(c => c.bar >= bar);
    assert.deepEqual([a.qualityId, b.qualityId], [opening, last]);
    assert.equal(head.rootPc, head.tonalDomainPc);
    for (const [c, degree] of [[a, firstDegree], [b, lastDegree]] as const) {
      assert.equal(c.harmonyStep, 3);
      assert.equal(c.durationBeats, 2);
      assert.equal(c.tonalDomainPc, head.rootPc);
      assert.equal(c.rootPc, (head.rootPc + degree) % 12);
      assert.equal(c.appliedLength, 0);
    }
    if (lastDegree === 7) assert.equal(a.bassPc, b.rootPc);
    if (firstDegree === 5 && lastDegree === 10) assert.equal(b.borrowedSource, 'backdoor_dominant');
  }
});

test('M3 respects the current section’s borrowed cadences and keeps a borrowed downbeat', () => {
  for (const [seed, end, color] of [
    [38, 16, 'backdoor_cadence'], [6134, 34, 'backdoor_cadence'], [3441, 8, 'aeolian_cadence'],
  ] as const) {
    const song = score(seed);
    const pair = song.filter(c => c.bar === end - 3 || c.bar === end - 2);
    assert.equal(pair.length, 2);
    assert.ok(pair.every(c => c.step2Module === 'M2_borrow' && c.tonalContext!.localColor === color));
    const tail = song.filter(c => c.bar === end);
    assert.ok(tail.some(c => c.harmonyStep === 3));
    assert.ok(tail.every(c => c.cycleIndex === pair[0].cycleIndex && c.tonalContext!.localColor !== color));
  }
  const downbeat = (mask: number) => score(750, mask).find(c => c.bar === 36)!;
  assert.equal(downbeat(7).tonalContext!.localColor, 'borrowed_chord');
  assert.deepEqual(shape(downbeat(7)), shape(downbeat(3)));
});

test('a preferred pair wins a tie with a single V, respecting M2 and the written bass line', () => {
  const bar = (seed: number, n: number, mask = 7) => score(seed, mask).filter(c => c.bar === n).map(c => c.symbol);
  assert.deepEqual(bar(101, 12, 5), ['Cm9', 'Bb13']);
  assert.deepEqual(bar(101, 12), ['Abm9', 'Db13']);
  assert.deepEqual(bar(462, 4), ['Dm7/E', 'E7(b9)']);
  assert.deepEqual(bar(60, 12, 5), ['Absus2', 'F7(b9)/A']);
  assert.deepEqual(bar(60, 12), ['Gbmaj9', 'Abadd9']);
  assert.deepEqual(bar(8, 8), ['Gm11', 'Gm11/F']);
});

test('a cross-domain pivot preserves the downbeat and carries the M1 scale only to its actual target', () => {
  for (const [seed, bar, quality, scale, targetMinor] of [
    [86, 18, 'full_dom13', 'Mixolydian', false],
    [42, 32, 'dom7', 'Mixolydian b6', true],
  ] as const) {
    for (let keyRootPc = 0; keyRootPc < 12; ++keyRootPc) {
      const at = (harmonyL2Mask: number) =>
        createArrangementPlan({ ...resolveSeedToConfig(seed), keyRootPc, harmonyL2Mask })
          .slots.map(s => s.harmony).filter(c => c.bar >= bar);
      const [written, originalHead] = at(3);
      const [kept, pivot, head] = at(7);
      assert.deepEqual(shape(kept), [...shape(written).slice(0, 3), 2]);
      assert.equal(kept.tonalDomainPc, written.tonalDomainPc);
      assert.notEqual(kept.tonalDomainPc, head.tonalDomainPc);
      assert.deepEqual(shape(head), shape(originalHead));
      assert.equal(head.tonalContext?.tempDepth, 0);
      assert.deepEqual([pivot.durationBeats, pivot.harmonyStep, pivot.qualityId, pivot.chordScaleIntervals],
        [2, 3, quality, afeScaleMaskByName(scale)]);
      assert.deepEqual([pivot.rootPc, pivot.tonalDomainPc, pivot.localTonalCenterPc, pivot.appliedTargetMinor,
        pivot.appliedLength, pivot.tsdFunction, pivot.mustResolve],
        [(head.rootPc + 7) % 12, head.tonalDomainPc, head.rootPc, targetMinor, 2, 'D', true]);
      assert.deepEqual(at(6).filter(c => c.bar === bar).map(shape), [shape(written)]);
    }
  }
});

test('an outgoing ii–V and a common-tone crossing both outrank a new dominant', () => {
  // In C minor, the borrowed domain is E minor. B7sus4 → Fmadd9 is exposed
  // unless F#ø7 has already prepared the B7sus4.
  const intervals = (q: ChordQualityId) => CHORD_QUALITY_REGISTRY[q].intervals;
  const chord = (root: number, qualityId: ChordQualityId, modalShiftSemitones = 4) => ({
    relRoot: root, relBass: root, intervals: intervals(qualityId), qualityId, durationBeats: 4, modalShiftSemitones,
  });
  const w: Parameters<typeof chooseSeam>[0] = {
    prev: chord(0, 'maj9'), tail: chord(11, 'dom7sus4'), head: chord(5, 'madd9', 0),
    style: 2, minor: true, mask: 7, buildup: true, nextRole: 'B', loop: false,
    hasBackdoor: false, hasAeolian: false, tailColor: 'none',
    seed: 1, key: 0, register: [33, 47], intervals, backdoor: 'full_dom13',
    targetDominant: () => ({root: 0, bass: 0, quality: 'dom7_sh9', scale: afeScaleMaskByName('Half-Whole Diminished')}),
  };
  assert.equal(chooseSeam(w)?.last.root, 0);
  assert.equal(chooseSeam({...w, prev: chord(6, 'm7b5')}), undefined);
  assert.equal(chooseSeam({...w, tail: {...w.tail, step2Module: 'M1_tonicize'}}), undefined);
  for (const [seed, bar] of [[3, 8], [68, 20]]) {
    const phrase = (mask: number) => score(seed, mask).filter(c => c.bar === bar || c.bar === bar + 1);
    assert.deepEqual(phrase(7).map(shape), phrase(3).map(shape));
  }
});

test('an entire bar of Eb7 leading to IV reuses the repeated root and never retunes the new phrase', () => {
  const [prev, original] = score(176, 3).filter(c => c.bar >= 23);
  const [v, iv, next] = score(176).filter(c => c.bar >= 24);
  assert.deepEqual([prev.rootPc, original.rootPc, v.rootPc], [3, 3, 3]);
  assert.deepEqual([v.qualityId, v.durationBeats, v.appliedLength, v.localTonalCenterPc], ['dom7', 4, 2, 8]);
  assert.deepEqual([iv.rootPc, iv.tonalDomainPc, next.tonalDomainPc], [8, 3, 3]);
  assert.equal(iv.tonalContext?.tempDepth, 0);
});

test('M3 honors independent switches even at vamp intros and never creates ii/X or subV/X', () => {
  for (const seed of [6, 13, 36, 48, 111, 223, 367]) {
    for (let mask = 0; mask < 8; mask++) {
      for (const c of score(seed, mask)) {
        if (!(mask & 4)) assert.ok(c.harmonyStep !== 3 && c.step2Module !== 'M3_passing');
        if (c.harmonyStep !== 3) continue;
        if (!(mask & 1)) assert.equal(c.appliedLength, 0);
        if (!(mask & 2)) assert.notEqual(c.category, 'modal_interchange');
        assert.notEqual(c.appliedLength, 3);
        assert.notEqual(c.tonalContext?.departure?.role, 'sub_v');
        assert.notEqual(c.tonalContext?.departure?.role, 'prep_ii');
      }
    }
  }
});

test('the first bass attacks cross the barline by semitones in every key', () => {
  for (let keyRootPc = 0; keyRootPc < 12; keyRootPc++) {
    const song = generateProgression({ ...resolveSeedToConfig(13), keyRootPc, bassMode: 'on' });
    const [a, passing, b] = song.chords.filter(c => c.bar >= 12);
    assert.equal(passing.qualityId, 'dim7');
    const pitches = [a, passing, b].map(c => song.bassNotes.find(n => n.chordId === c.id)!.midi);
    assert.ok(pitches[0] >= 33 && pitches[2] <= 47);
    assert.deepEqual(pitches, [pitches[0], pitches[0] + 1, pitches[0] + 2]);
  }
});

test('an M3 seam shares the next walk’s actual octave or leaves that walk intact', () => {
  for (let keyRootPc = 0; keyRootPc < 12; ++keyRootPc) {
    const song = generateProgression({ ...resolveSeedToConfig(320), keyRootPc, bassMode: 'on' });
    const line = song.chords.filter(c => c.bar >= 16 && c.bar <= 19);
    const [a, bridge, head, slash, end] = line;
    assert.equal(slash.bassDirection, -1);
    const pitch = (c: ChordEvent) => song.bassNotes.find(n => n.chordId === c.id)!.midi;
    const landing = pitch(head);
    assert.deepEqual([pitch(slash), pitch(end)], [landing - 1, landing - 3]);
    assert.ok(pitch(end) >= 33 && landing <= 47);
    if (landing + 4 <= 47) {
      assert.equal(bridge.bassDirection, -1);
      assert.deepEqual([pitch(a), pitch(bridge)], [landing + 4, landing + 2]);
    } else {
      assert.ok(!bridge.bassDirection);
      if (keyRootPc === 10) assert.deepEqual(line.map(c => c.symbol), ['Dm7', 'F9', 'Bbadd9', 'F(add9)/A', 'Gm9']);
    }
  }
});

test('M3 lab excerpts reproduce the two live scores with M1 and M2 held constant', () => {
  const examples = HARMONY_LAB_EXAMPLES.filter(e => e.techniqueId === 'm3_passing_and_step3' && e.excerpt);
  for (const seed of [3, 101, 86, 462, 42, 60]) assert.ok(examples.some(e => e.excerpt!.seed === seed));
  assert.ok(examples.length >= 14);
  for (const example of examples) {
    const { seed, firstBar, bars } = example.excerpt!;
    for (const variant of ['plain', 'colored'] as const) {
      const lab = buildHarmonyLabProgression({ example, variant, keyRootPc: example.defaultKeyPc,
        tempoBpm: example.defaultBpm, timbre: example.defaultTimbre, bassEnabled: true });
      const full = score(seed, variant === 'plain' ? 3 : 7);
      const expected = full.filter(c => c.bar >= firstBar && c.bar < firstBar + bars);
      assert.deepEqual(lab.chords.map(shape), expected.map(shape), example.id + ' ' + variant);
      assert.ok(lab.notes.length && lab.bassNotes.length);
    }
  }
});

test('a bridge and its two-beat dominant are chosen together, including a repeated chorus', () => {
  for (const [seed, bar, names, bass] of [
    [6795, 28, ['Db9sus4', 'D7', 'Gm9'], [37, 38, 43]],
    [8084, 36, ['Eb9sus4', 'E7', 'Am9'], [39, 40, 45]],
    [1823, 36, ['Ab9sus4', 'A7', 'Dm9'], [44, 45, 38]],
  ] as const) {
    const song = generateProgression(resolveSeedToConfig(seed));
    const [tail, link, head] = song.chords.filter(c => c.bar >= bar);
    assert.deepEqual([tail.symbol, link.symbol, head.symbol], [...names]);
    assert.deepEqual([tail.timing!.scoreDuration, link.timing!.scoreDuration], [2, 2]);
    assert.deepEqual([tail.modalShiftSemitones, link.harmonyStep, link.tonalDomainPc], [8, 3, head.tonalDomainPc]);
    assert.deepEqual([link.tsdFunction, link.mustResolve, link.appliedLength, link.localTonalCenterPc,
      link.appliedTargetMinor, link.chordScaleIntervals], ['D', true, 2, head.rootPc, true, afeScaleMaskByName('Mixolydian b6')]);
    const [smf] = midiTracks(exportProgressionToMidiBytes(song));
    const tick = (bar - 1) * 1920;
    const notes = smf.messages.filter(m => m.value && m.tick >= tick - 12 && m.tick < tick + 1932);
    const keys = notes.filter(m => m.status === 0x93);
    assert.deepEqual([0,960,1920].map(t => keys.find(m => Math.abs(m.tick - tick - t) < 12)!.key), [...bass]);
    const comp = notes.filter(m => m.status === 0x92 && m.tick >= tick + 940 && m.tick < tick + 1910);
    for (const iv of [4, 10]) assert.ok(comp.some(m => (m.key - link.rootPc) % 12 === iv));
    for (const mask of [2, 3, 6]) {
      const [before, after] = score(seed, mask).filter(c => c.bar >= bar);
      assert.equal(before.durationBeats, 4);
      assert.equal(after.bar, bar + 1);
      assert.notEqual(Math.abs(before.bassPc - after.bassPc), 6);
      assert.equal(after.symbol, head.symbol);
    }
  }
});

test('the two roots of a reserved pivot form a real semitone across all transpositions', () => {
  // #485 has a kick on beat 2&, #9803 can approach B from the upper octave.
  for (const seed of [485, 9803]) for (let keyRootPc = 0; keyRootPc < 12; keyRootPc++) {
    for (const drumsEnabled of [false, true]) {
      const song = generateProgression({ ...resolveSeedToConfig(seed), keyRootPc, drumsEnabled });
      const i = song.chords.findIndex(c => c.bassPivot);
      assert.ok(i > 0);
      const [a, b] = song.chords.slice(i, i + 2);
      const bass = (id: string) => song.bassNotes.filter(n => n.chordId === id);
      const roots = bass(a.id), landing = bass(b.id)[0];
      assert.ok(roots.length && landing);
      assert.ok(roots.every(n => n.midi >= 33 && n.midi % 12 === a.bassPc && n.midi + 1 === landing.midi));
      assert.ok(landing.midi <= 47 && landing.midi % 12 === b.bassPc);
      if (seed === 485 && drumsEnabled) assert.deepEqual(roots.map(n => n.startBeat % 4), [0, 1.5]);
    }
  }
  const solo = generateProgression(resolveSeedToConfig(518));
  assert.equal(solo.bassNotes.length, 0);
  assert.ok(solo.chords.some(c => c.bassPivot));
  assert.ok(solo.notes.some(n => n.hand === 'LH' && n.startBeat >= 110 && n.startBeat < 112));
});

test('Jazz keeps the V at a IV–V–I seam even without a written seventh', () => {
  const intervals = (id: ChordQualityId) => CHORD_QUALITY_REGISTRY[id].intervals;
  const chord = (root: number, qualityId: ChordQualityId) => ({
    relRoot: root, relBass: root, qualityId, intervals: intervals(qualityId), durationBeats: 4,
  });
  const w: Parameters<typeof chooseSeam>[0] = {
    prev: chord(5, 'maj9'), tail: chord(7, 'maj'), head: chord(0, 'dom6_9'),
    style: 1, minor: false, mask: 7, buildup: true, nextRole: 'B', loop: false,
    hasBackdoor: false, hasAeolian: false, tailColor: 'none', seed: 7, key: 7,
    register: [33,47], intervals, backdoor: 'dom9_sh11',
    targetDominant: () => ({ root: 7, bass: 7, quality: 'full_dom13', scale: afeScaleMaskByName('Mixolydian') }),
  };
  assert.equal(chooseSeam(w)?.last.root, 7);
  assert.equal(chooseSeam({...w, style: 2, backdoor: 'full_dom13'})?.kind, 'backdoor');
});
