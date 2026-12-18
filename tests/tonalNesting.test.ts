import test from 'node:test';
import assert from 'node:assert/strict';
import { createArrangementPlan, generateProgression } from '../src/engine/harmonyEngine';
import { afeAbsoluteChordScale, afeRotateMask12, afeScaleMaskByName } from '../src/engine/kb/afeKb';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { BorrowScope, type GeneratorConfig } from '../src/engine/types';
import { exportProgressionToMidiBytes } from '../src/engine/midiExport';
import { MIDI_PPQN } from '../src/engine/midiNotes';
import { midiTracks } from './readMidi';
import { declared, natural, replay, third } from './tonalNesting';
import { acrossDomains } from './tonalFixtures';

const plan = (seed: number) => createArrangementPlan(resolveSeedToConfig(seed));
type Row = ReturnType<typeof replay>[number];

// Fixed musical expectations from the original key. Transpose the expectation
// independently, including zero as the home, temporary or applied pitch class.
function allKeys(
  seed: number,
  check: (at: (bar: number, beat?: number) => Row, pc: (original: number) => number) => void,
  overrides: Partial<GeneratorConfig> = {}
) {
  const config = { ...resolveSeedToConfig(seed), ...overrides };
  for (let keyRootPc = 0; keyRootPc < 12; ++keyRootPc) {
    const frames = replay(createArrangementPlan({ ...config, keyRootPc }));
    const pc = (original: number) => (original - config.keyRootPc + keyRootPc + 12) % 12;
    const at = (bar: number, beat = 1) => {
      const row = frames.find(f => f.beat === (bar-1)*4 + beat-1);
      assert.ok(row, '#' + seed + ' bar ' + bar + ' beat ' + beat);
      return row;
    };
    check(at, pc);
  }
}

test('#10 a minor target on the home pitch does not cancel the outer major domain', () => {
  const source = plan(10).songPalette!.sections.find(s => s.modalShiftSemitones);
  assert.equal(source?.modalDomainLabel, 'A Aeolian → C 大调 (+3)');
  allKeys(10, (at, pc) => {
    const c9 = at(20, 3), fm = at(21), e7 = at(26), am = at(27);
    // Same pitch collection, different tonics: A Aeolian === C Major.
    const aeolian = afeRotateMask12(afeScaleMaskByName('Aeolian'), am.home);
    assert.equal(aeolian, natural(am.domain, false));
    assert.notEqual(aeolian, natural(am.home, false));
    assert.equal(afeAbsoluteChordScale(am.chord), aeolian);
    assert.equal(at(20).domain, pc(9));
    assert.deepEqual([c9.home,c9.domain,c9.pending?.pc], [pc(9),pc(0),pc(5)]);
    assert.equal(c9.pending?.minorFlag, false);
    assert.equal(fm.settled, c9.pending);
    assert.equal(fm.domain, pc(0));
    assert.deepEqual([e7.home,e7.domain,e7.pending?.pc], [pc(9),pc(0),pc(9)]);
    assert.equal(e7.pending?.minorFlag, true);
    assert.equal(am.settled, e7.pending);
    assert.equal(third(am.chord), 'minor');
    assert.equal(am.pending, undefined);
    assert.equal(am.domain, pc(0));
    const tail = at(28), back = at(29);
    assert.deepEqual([tail.domain,tail.chord.rootPc,tail.chord.bassPc], [pc(0),pc(7),pc(7)]);
    assert.deepEqual([back.domain,back.chord.rootPc,back.settled], [pc(9),pc(9),undefined]);
  });
});

test('#10 and #8 both natural scales would remove the actual major thirds in the exported MIDI', () => {
  for (const [seed, bar, pitch] of [[10, 26, 56], [8, 27, 59]]) {
    const rows = replay(plan(seed)), song = generateProgression(resolveSeedToConfig(seed));
    const [track] = midiTracks(exportProgressionToMidiBytes(song, 0));
    const r = rows.find(f => f.chord.bar === bar && f.chord.step2Module === 'M1_tonicize')!;
    const bit = 1 << (pitch % 12);
    assert.equal((r.chord.rootPc + 4) % 12, pitch % 12);
    assert.ok(declared(r.chord) & bit);
    assert.ok(afeAbsoluteChordScale(r.chord) & bit);
    assert.equal(natural(r.domain,false) & bit, 0);
    assert.equal(natural(r.pending!.pc,true) & bit, 0);
    const note = song.notes.find(n => n.chordId === r.chord.id && n.midi === pitch);
    assert.ok(note);
    assert.ok(track.messages.some(m => m.status === 0x92 && m.value && m.key === pitch &&
      m.tick === Math.round(note.startBeat * MIDI_PPQN)));
  }
});

test('#9 ii and V share one request inside an active M2 domain', () => {
  allKeys(9, (at, pc) => {
    const ii = at(32), v = at(32, 3), land = at(33);
    assert.equal(ii.domain, pc(2));
    assert.equal(ii.pending?.pc, pc(7));
    assert.equal(ii.pending, v.pending);
    assert.equal(land.settled, v.pending);
    assert.equal(land.pending, undefined);
    assert.equal(land.domain, pc(2));
  });
});

test('#163 Dm9 can resolve Eb9(#11) and initiate ii–V to C at the same written instant', () => {
  allKeys(163, (at, pc) => {
    const pivot = at(30);
    assert.equal(pivot.settled, at(29, 3.5).pending);
    assert.deepEqual([pivot.domain,pivot.settled?.pc,pivot.pending?.pc], [pc(9),pc(2),pc(0)]);
    assert.equal(pivot.pending, at(31).pending);
    assert.equal(pivot.pending, at(32).settled);
  }, { templateA: 'jazz_8_dorian_vamp_cadence', templateB: 'lofi_minor_aeolian_ebb_8', templateC: 'lofi_8_jazzhop_minor_circle' });
});

for (const [seed, returnsHome, oldDomain, newDomain, target] of [
  [1091,true,2,0,0], // C#m9 – F#7(b9) – Bm9, shift expires before V
  [622,false,0,2,10], // Em9 – A13 – Dmaj9, shift begins at V
] as const) {
  test('written ii–V crosses a domain boundary ' + (returnsHome ? 'leaving M2' : 'entering M2'), () => {
    const base = plan(seed);
    for (let keyRootPc = 0; keyRootPc < 12; ++keyRootPc) {
      const pc = (degree: number) => (keyRootPc + degree) % 12;
      const slots = acrossDomains(keyRootPc, returnsHome).map((harmony, i) => ({
        ...base.slots[i], harmony,
        timing: { scoreStart: i * 2, scoreDuration: 2, gridStart: i * 2, compGridStart: i * 2, bassGridStart: i * 2 },
      }));
      const [ii, v, landing] = replay({ ...base, config: { ...base.config, keyRootPc }, slots, totalBeats: 6 });
      assert.equal(ii.pending?.pc, pc(target));
      assert.equal(ii.pending, v.pending);
      assert.equal(v.pending, landing.settled);
      assert.deepEqual([ii.domain,v.domain,landing.domain], [pc(oldDomain),pc(newDomain),pc(newDomain)]);
      assert.notEqual(landing.settled?.startDomain, landing.domain);
    }
  });
}

test('#34 M2 enters with a pickup and #1028 leaves the borrowed phrase halfway through the bar', () => {
  allKeys(34, (at, pc) => {
    const before = at(32), pickup = at(32, 3);
    assert.equal(pickup.chord.borrowScope, BorrowScope.Phrase);
    assert.deepEqual([before.domain,pickup.domain,pickup.pending?.pc], [pc(2),pc(7),pc(0)]);
    assert.equal(pickup.pending, at(33).settled);
    assert.equal(at(36).domain, pc(7));
    assert.equal(at(37).domain, pc(2));
  });
  allKeys(1028, (at, pc) => {
    const before = at(36), after = at(36, 3), landing = at(37);
    assert.equal(before.chord.borrowScope, BorrowScope.Phrase);
    assert.deepEqual([before.domain, after.domain, landing.domain], [pc(6), pc(1), pc(1)]);
    assert.equal(after.pending?.pc, pc(10));
    assert.equal(landing.settled, after.pending);
  });
});

test('#85 a borrowed Dorian IV keeps the home pitch and expires before the next M1', () => {
  allKeys(85, (at, pc) => {
    const iv = at(33), v = at(33, 3);
    assert.equal(iv.domain, pc(11));
    assert.equal(iv.chord.borrowScope, BorrowScope.Local);
    const raisedSixth = 1 << pc(8);
    assert.ok(declared(iv.chord) & raisedSixth);
    assert.equal(natural(iv.home,true) & raisedSixth, 0);
    assert.equal(v.chord.borrowScope, BorrowScope.None);
    assert.equal(v.domain, iv.domain);
    assert.equal(v.pending, at(34).settled);
  }, { templateA: 'rnb_8_minor_slowjam', templateB: 'lofi_minor_four_chord_soul_4', templateC: 'rnb_8_minor_velvet_bridge' });
});

test('#7 C9 aims at F9sus4 without establishing a major or minor third', () => {
  allKeys(7, (at, pc) => {
    const c = at(19), f = at(20);
    assert.equal(c.pending?.pc, pc(5));
    assert.equal(c.pending, f.settled);
    assert.equal(third(f.chord), 'unknown');
  });
});

test('replay rejects a stale target, an interrupted ii–V or an invalid parent on copied slots', () => {
  const p = plan(9);
  const corrupt = (beat: number, patch: Partial<Row['chord']>) => ({
    ...p, slots: p.slots.map(s => s.timing.scoreStart === beat ? { ...s, harmony:{...s.harmony,...patch} } : s),
  });
  assert.throws(() => replay(corrupt(128, { rootPc: 2 })), /landing root/);
  assert.throws(() => replay(corrupt(126, { appliedLength: 2 })), /missing V/);
  assert.throws(() => replay(corrupt(128, { tonalDomainPc: 0 })), /domain/);
  assert.ok(replay(p).length > 0);
});
