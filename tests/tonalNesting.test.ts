import test from 'node:test';
import assert from 'node:assert/strict';
import { createArrangementPlan, generateProgression } from '../src/engine/harmonyEngine';
import { afeAbsoluteChordScale, afeRotateMask12, afeScaleMaskByName } from '../src/engine/kb/afeKb';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { BorrowScope } from '../src/engine/types';
import { exportProgressionToMidiBytes } from '../src/engine/midiExport';
import { MIDI_PPQN } from '../src/engine/midiNotes';
import { midiTracks } from './readMidi';
import { declared, natural, replay, third } from './tonalNesting';

const plan = (seed: number) => createArrangementPlan(resolveSeedToConfig(seed));
type Row = ReturnType<typeof replay>[number];

// Fixed musical expectations from the original key. Transpose the expectation
// independently, including zero as the home, temporary or applied pitch class.
function allKeys(seed: number, check: (at: (bar: number, beat?: number) => Row, pc: (original: number) => number) => void) {
  const config = resolveSeedToConfig(seed);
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

test('#8 a minor target on the home pitch does not cancel the outer major domain', () => {
  const source = plan(8).songPalette!.sections.find(s => s.modalShiftSemitones);
  assert.equal(source?.modalDomainLabel, 'Bb Dorian → Ab 大调 (+10)');
  allKeys(8, (at, pc) => {
    const f7 = at(17, 3.5), bbm = at(18), c7 = at(27), fm = at(28);
    // Same pitch collection, different tonics. Same tonic, different minor modes.
    const dorian = afeRotateMask12(afeScaleMaskByName('Dorian'), bbm.home);
    assert.equal(dorian, natural(bbm.domain, false));
    assert.notEqual(dorian, natural(bbm.home, true));
    assert.equal(afeAbsoluteChordScale(bbm.chord), dorian);
    assert.equal(at(17).domain, pc(10));
    assert.deepEqual([f7.home,f7.domain,f7.pending?.pc], [pc(10),pc(8),pc(10)]);
    assert.equal(f7.pending?.minorFlag, true);
    assert.equal(bbm.settled, f7.pending);
    assert.equal(third(bbm.chord), 'minor');
    assert.equal(bbm.domain, pc(8));
    assert.deepEqual([c7.home,c7.domain,c7.pending?.pc], [pc(10),pc(8),pc(5)]);
    assert.equal(fm.settled, c7.pending);
    assert.equal(fm.pending, undefined);
    assert.equal(fm.domain, pc(8));
    const back = at(32);
    assert.deepEqual([back.domain,back.chord.rootPc,back.chord.bassPc], [pc(10),pc(8),pc(10)]);
    assert.equal(at(33).chord.rootPc, pc(3)); // IV after the two connectors
  });
});

test('#8 both natural scales would remove the actual major thirds in the exported MIDI', () => {
  const rows = replay(plan(8)), song = generateProgression(resolveSeedToConfig(8));
  const [track] = midiTracks(exportProgressionToMidiBytes(song, 0));
  for (const [bar, pitch] of [[17,69],[27,52]]) {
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

test('#99 ii and V share one request even when the target equals the active tonic', () => {
  allKeys(99, (at, pc) => {
    const ii = at(20), v = at(20,3), i = at(21);
    assert.equal(ii.domain, pc(9));
    assert.equal(ii.pending?.pc, pc(9));
    assert.equal(ii.pending, v.pending);
    assert.equal(i.settled, v.pending);
    assert.equal(i.pending, undefined);
    assert.equal(i.domain, pc(9));
  });
});

test('#1060 Gm9 can resolve D7(#9) and initiate ii–V to F at the same written instant', () => {
  allKeys(1060, (at, pc) => {
    const pivot = at(22);
    assert.equal(pivot.settled, at(21,3).pending);
    assert.deepEqual([pivot.domain,pivot.settled?.pc,pivot.pending?.pc], [pc(2),pc(7),pc(5)]);
    assert.equal(pivot.pending, at(23).pending);
    assert.equal(pivot.pending, at(24).settled);
  });
});

for (const [seed, bar, oldDomain, newDomain, target] of [
  [1091,28,1,11,11], // C#m9 – F#7(b9) – Bm9, shift expires before V
  [1740,17,5,7,3],   // Fmadd9 – Bb9 – Ebadd9, shift begins at V
]) {
  test('#' + seed + ' a ii–V crosses a domain boundary and blind restoration fails', () => {
    allKeys(seed, (at, pc) => {
      const ii = at(bar), v = at(bar,3), landing = at(bar+1);
      assert.equal(ii.pending?.pc, pc(target));
      assert.equal(ii.pending, v.pending);
      assert.equal(v.pending, landing.settled);
      assert.deepEqual([ii.domain,v.domain,landing.domain], [pc(oldDomain),pc(newDomain),pc(newDomain)]);
      assert.notEqual(landing.settled?.startDomain, landing.domain);
    });
  });
}

test('#100 the M2 phrase can begin with a pickup and end halfway through a bar', () => {
  allKeys(100, (at, pc) => {
    const before = at(24), pickup = at(24,3), after = at(28,3);
    assert.equal(pickup.chord.borrowScope, BorrowScope.Phrase);
    assert.deepEqual([before.domain,pickup.domain,pickup.pending?.pc], [pc(1),pc(9),pc(11)]);
    assert.equal(pickup.pending, at(25).settled);
    assert.equal(at(28).domain, pc(9));
    assert.equal(after.domain, pc(1));
    assert.equal(after.pending?.pc, pc(1));
  });
});

test('#27 a borrowed Dorian IV keeps the home pitch and expires before the next M1', () => {
  allKeys(27, (at, pc) => {
    const iv = at(25), v = at(25,3);
    assert.equal(iv.domain, pc(10));
    assert.equal(iv.chord.borrowScope, BorrowScope.Local);
    const raisedSixth = 1 << pc(7);
    assert.ok(declared(iv.chord) & raisedSixth);
    assert.equal(natural(iv.home,true) & raisedSixth, 0);
    assert.equal(v.chord.borrowScope, BorrowScope.None);
    assert.equal(v.domain, iv.domain);
    assert.equal(v.pending, at(26).settled);
  });
});

test('#16 B13 aims at E9sus4 without establishing a major or minor third', () => {
  allKeys(16, (at, pc) => {
    const b = at(27), e = at(28);
    assert.equal(b.pending?.pc, pc(4));
    assert.equal(b.pending, e.settled);
    assert.equal(third(e.chord), 'unknown');
  });
});

test('replay rejects a stale target, an interrupted ii–V or an invalid parent on copied slots', () => {
  const p = plan(99);
  const corrupt = (beat: number, patch: Partial<Row['chord']>) => ({
    ...p, slots: p.slots.map(s => s.timing.scoreStart === beat ? { ...s, harmony:{...s.harmony,...patch} } : s),
  });
  assert.throws(() => replay(corrupt(80, { rootPc: 2 })), /landing root/);
  assert.throws(() => replay(corrupt(78, { appliedLength: 2 })), /missing V/);
  assert.throws(() => replay(corrupt(80, { tonalDomainPc: 0 })), /domain/);
  assert.ok(replay(p).length > 0);
});
