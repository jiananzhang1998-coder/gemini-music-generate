import { BorrowScope } from './types';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBaseBlueprints, createArrangementPlan, generateProgression, stampHarmonyContractStickers } from './harmonyEngine';
import { H44_IDS, h44Score } from './h44Catalog';
import { resolveSeedToConfig } from './seedFunnel';
import { buildHarmonyLabProgression, HARMONY_LAB_EXAMPLES } from './harmonyLabCatalog';
import { COMP_GRACE } from './midiNotes';
import { exportProgressionToMidiBytes } from './midiExport';
import { midiTracks } from '../../tests/readMidi';

const song = (seed: number, harmonyL2Mask = 7) =>
  generateProgression({ ...resolveSeedToConfig(seed), harmonyL2Mask });
const bars = (seed: number, start: number, end: number) =>
  song(seed).chords.filter(c => c.bar >= start && c.bar <= end);

test('H44 written obligations and applied targets survive finalization in every key', () => {
  const config = resolveSeedToConfig(9);
  for (const template of H44_IDS) {
    const original = h44Score(template).slots;
    for (let keyRootPc = 0; keyRootPc < 12; ++keyRootPc) {
      const { slots } = createArrangementPlan({ ...config, keyRootPc, template, songAssembly: 'single', harmonyLayer: 'core' });
      assert.equal(slots.length, original.length);
      for (const [i, source] of original.entries()) {
        const ch = slots[i].harmony;
        const at = template + ' key ' + keyRootPc + ' slot ' + (i + 1);
        if (source.borrowedSource === 'modal_interchange' && source.borrowedFrom) {
          assert.equal(ch.borrowedFrom, source.borrowedFrom, at);
        }
        if (source.mustResolve !== undefined) assert.equal(ch.mustResolve, source.mustResolve, at);
        if (source.appliedTarget) {
          assert.equal(ch.localTonalCenterPc, (keyRootPc + source.appliedTarget.rootOffset) % 12, at);
        }
      }
    }
  }
});

test('H44 resolution follows the surviving landing through a rewrite, transposition and incomplete ii–IV', () => {
  const [kept, changed] = song(8).chords.filter(c => c.bar === 10 || c.bar === 14);
  assert.equal(kept.symbol, changed.symbol);
  assert.deepEqual([kept.mustResolve, changed.mustResolve], [true, false]);
  const [shifted, tonic] = bars(419, 26, 27);
  assert.ok(shifted.modalShiftSemitones);
  assert.equal(shifted.tonalDomainPc, tonic.rootPc);
  assert.equal(shifted.mustResolve, true);
  const [ii, iv] = bars(9, 31, 32);
  assert.equal(ii.roman, 'ii/IV');
  assert.deepEqual([ii.localTonalCenterPc, ii.appliedTargetMinor, ii.appliedLength], [iv.rootPc, false, 0]);
  assert.notEqual(ii.borrowedSource, 'secondary_ii_v');
});

test('a changed or missing landing clears a previously stamped direct target', () => {
  const template = 'pop_jpop_chromatic_walkdown_8';
  const { slots } = createArrangementPlan({ ...resolveSeedToConfig(9), template,
    keyRootPc: 0, songAssembly: 'single', harmonyLayer: 'core' });
  const written = buildBaseBlueprints(template).slice(2, 4);
  const [ii, iv, borrowedIv] = slots.slice(2, 5).map(s => ({ ...s.harmony }));
  assert.equal(ii.localTonalCenterPc, iv.rootPc);
  assert.equal(iv.rootPc, borrowedIv.rootPc);
  assert.notEqual(iv.qualityId, borrowedIv.qualityId);
  const truncated = { ...ii };
  stampHarmonyContractStickers([ii, borrowedIv], 0, false, true, written);
  stampHarmonyContractStickers([truncated], 0, false, true, written);
  for (const c of [ii, truncated]) {
    assert.deepEqual([c.localTonalCenterPc, c.mustResolve, c.appliedLength], [undefined, false, 0]);
  }
});

test('M1 targets the M2 entrance without splitting backdoor or ii–V pairs', () => {
  const [, v, iv, flatVII, I] = bars(86, 14, 17);
  assert.deepEqual([v, iv, flatVII, I].map(c => c.rootPc), [5, 10, 3, 5]);
  assert.deepEqual([v.step2Module, v.localTonalCenterPc, v.appliedTargetMinor], ['M1_tonicize', iv.rootPc, true]);
  assert.deepEqual([iv, flatVII].map(c => [c.step2Module, c.timing!.scoreDuration]),
    [['M2_borrow', 4], ['M2_borrow', 4]]);
  assert.deepEqual([v, iv, flatVII, I].map(c => c.borrowScope),
    [BorrowScope.None, BorrowScope.Local, BorrowScope.Local, BorrowScope.None]);
  assert.equal(flatVII.borrowedSource, 'backdoor_dominant');
  assert.ok(flatVII.mustResolve);
  const [ii, dom, target] = bars(26, 26, 27);
  assert.equal(target.step2Module, 'M2_borrow');
  assert.deepEqual([ii, dom].map(c => [c.step2Module, c.tsdFunction, c.localTonalCenterPc, c.appliedLength]),
    [['M1_tonicize', 'S', target.rootPc, 0], ['M1_tonicize', 'D', target.rootPc, 3]]);
  const [color, approach, landing] = bars(27, 25, 26);
  assert.deepEqual([color, approach].map(c => [c.step2Module, c.timing!.scoreDuration]),
    [['M2_borrow', 2], ['M1_tonicize', 2]]);
  assert.equal(approach.localTonalCenterPc, landing.rootPc);
  assert.equal(color.qualityId, song(27, 2).chords.find(c => c.bar === 25)!.qualityId);
});

test('M2.2 and M2.3 approach keeps home downbeat and distinguishes the active domain from the temporary target', () => {
  for (const [seed, bar] of [[8, 17], [100, 24]]) {
    const p = song(seed);
    const [home, approach, landing] = p.chords.filter(c => c.bar === bar || c.bar === bar + 1);
    const section = p.songPalette!.sections[home.cycleIndex];
    assert.equal(home.tonalDomainPc, p.config.keyRootPc);
    assert.equal(approach.step2Module, 'M1_tonicize');
    assert.equal(approach.localTonalCenterPc, landing.rootPc);
    assert.equal(approach.tonalDomainPc, landing.tonalDomainPc);
    assert.notEqual(approach.tonalDomainPc, approach.localTonalCenterPc);
    assert.equal(p.sectionPlan!.modulation[home.cycleIndex].firstShiftedSlot, p.chords.indexOf(approach));
    assert.equal(section.modalPhraseStart, seed === 100 ? 5 : undefined);
    const scope = seed === 100 ? BorrowScope.Phrase : BorrowScope.Section;
    assert.equal(section.borrowScope, scope);
    assert.equal(p.sectionPlan!.modulation[home.cycleIndex].borrowScope, scope);
    assert.equal(home.borrowScope, BorrowScope.None);
    assert.equal(approach.borrowScope, scope);
    assert.equal(landing.step2Module, 'M2_borrow');
    assert.equal(landing.borrowScope, scope);
    assert.ok(!p.chords.some(c => c.cycleIndex === home.cycleIndex && c.borrowScope === BorrowScope.Local));
  }
  assert.ok(song(16).chords.some(c => c.borrowScope === BorrowScope.Section && c.step2Module === 'M3_passing'));
});

test('minor V7 remains intact, v and suspended V resolve without a fictitious secondary chain', () => {
  const [v] = bars(2, 15, 15);
  assert.equal(v.qualityId, 'dom7');
  assert.ok(v.mustResolve && v.intervals.includes(4));
  for (const [seed, bar] of [[14, 24], [40, 16]]) {
    const cs = bars(seed, bar, bar + 1);
    const dom = cs.at(-2)!, tonic = cs.at(-1)!;
    assert.deepEqual([dom.step2Module, dom.category, dom.mustResolve, dom.appliedLength],
      ['M1_tonicize', 'diatonic', true, 0]);
    assert.equal(dom.localTonalCenterPc, tonic.rootPc);
    assert.equal(dom.appliedTargetMinor, true);
    assert.equal(dom.tonalDomainPc, tonic.rootPc);
    assert.ok(dom.intervals.includes(4));
    if (seed === 14) {
      assert.equal(cs[0].qualityId, 'dom7sus4');
      assert.deepEqual(cs.map(c => c.timing!.scoreDuration), [2, 2, 4]);
    } else {
      assert.equal(song(seed, 2).chords.find(c => c.bar === bar)!.qualityId, 'm7');
    }
  }
});

test('the guide survives Comp thinning, and M3 chooses the entire bass line in register', () => {
  for (const [seed, start, pitches] of [[7, 18, [55,54,53]], [32, 37, [58,58,57]]] as const) {
    const p = song(seed);
    const index = p.chords.findIndex(c => c.bar === start);
    const [track] = midiTracks(exportProgressionToMidiBytes(p, 0));
    pitches.forEach((pitch, i) => {
      const c = p.chords[index + i];
      const note = p.notes.find(n => n.chordId === c.id && n.midi === pitch && n.articulation !== 'passing' &&
        !((n.compFlags ?? 0) & COMP_GRACE));
      assert.ok(note, '#' + seed + ' ' + c.symbol + ' missing ' + pitch);
      assert.ok(track.messages.some(m => m.status === 0x92 && m.key === pitch && m.value &&
        m.tick === Math.round(note.startBeat * 480)));
    });
  }
  const p = generateProgression({ ...resolveSeedToConfig(39), harmonyL2Mask: 7, textureComplexity: 'complex', bassMode: 'on' });
  assert.deepEqual(p.chords.filter(c => c.bar >= 14 && c.bar <= 16)
    .map(c => p.bassNotes.find(n => n.chordId === c.id)!.midi), [47,46,44]);
  // C → Bb → Ab would need 48 or 32, outside the host's 33..47 range.
  assert.ok(!bars(1401, 24, 24).some(c => c.bassDirection === -1));
});

test('independent masks and live V3 excerpts keep identical written time in A and B', () => {
  const allowed = { M1_tonicize: 1, M2_borrow: 2, M3_passing: 4 };
  for (const seed of [8, 14, 26, 27, 30, 39, 100]) {
    const core = song(seed, 0);
    for (let mask = 1; mask <= 7; ++mask) {
      const p = song(seed, mask);
      assert.equal(p.totalBeats, core.totalBeats);
      for (const c of p.chords) if (c.step2Module) assert.ok(mask & allowed[c.step2Module]);
    }
  }
  const examples = HARMONY_LAB_EXAMPLES.filter(e => e.techniqueId === 'v3_overlay');
  assert.ok(examples.length >= 7);
  for (const example of examples) {
    const versions = (['plain','colored'] as const).map(variant => buildHarmonyLabProgression({
      example, variant, keyRootPc: example.defaultKeyPc, tempoBpm: example.defaultBpm,
      timbre: example.defaultTimbre, bassEnabled: true,
    }));
    for (const p of versions) {
      assert.equal(p.totalBeats, 16);
      assert.ok(p.notes.length && p.bassNotes.length);
      assert.ok(p.notes.every(n => n.startBeat >= 0 && n.startBeat + n.durationBeats <= 16.001));
    }
    assert.notDeepEqual(versions[0].chords.map(c => c.symbol), versions[1].chords.map(c => c.symbol));
  }
});

test('M2.2 listening examples leave bars 1–4 untouched and shift exactly the second phrase', () => {
  const phrases = HARMONY_LAB_EXAMPLES.filter(e => e.techniqueId === 'm2_phrase');
  assert.equal(phrases.length, 3);
  for (const example of phrases) {
    const [a, b] = (['plain', 'colored'] as const).map(variant => buildHarmonyLabProgression({
      example, variant, keyRootPc: example.defaultKeyPc, tempoBpm: example.defaultBpm,
      timbre: example.defaultTimbre, bassEnabled: true,
    }));
    assert.equal(a.totalBeats, 32);
    assert.equal(b.totalBeats, 32);
    assert.equal(a.stats.step2BorrowCount, 0);
    assert.equal(b.stats.step2BorrowCount, b.stats.step2PhraseBorrowCount);
    assert.equal(b.stats.step2PhraseBorrowCount, 4);
    for (const [i, c] of b.chords.entries()) {
      assert.equal(c.borrowScope, c.bar <= 4 ? BorrowScope.None : BorrowScope.Phrase);
      assert.equal(c.step2Module, c.bar <= 4 ? undefined : 'M2_borrow');
      assert.equal(c.qualityId, a.chords[i].qualityId);
      assert.equal(c.rootPc, (a.chords[i].rootPc + (c.modalShiftSemitones ?? 0)) % 12);
      assert.equal(!!c.modalShiftSemitones, c.bar > 4);
    }
  }
});
