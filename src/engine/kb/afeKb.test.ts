import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AFE_CHTY_COUNT,
  AFE_CHTY_ENTRIES,
  AFE_H44_PROTOTYPES,
  AFE_H44_SCALES,
  AFE_KB_PROVENANCE,
  AFE_SANDBOX_SCALES,
  afeChordTypeId,
  afeChordTypeIntervals,
  afeChtyCanonicalDigest,
  afeH44PrototypeById,
  afeIsKnownChordType,
  afeNormalizeChordType,
  afeResolveBassAnchorPc,
  afeScaleByName,
  afeScaleMaskByName,
  afeScaleNameForPcs,
  afeStandaloneContract,
  afeTensionTableForChordType,
  afeWrittenIntervals,
} from './afeKb';
import { AFE_CHORD_VOCAB_DEFS, AFE_GROOVE_KB, afeLookupChordVocab } from './afeVocabGroove';
import { H44_IDS } from '../h44Catalog';
import {
  CHORD_QUALITY_REGISTRY,
  TEMPLATE_ORDER,
  generateProgression,
  resolveChordKbContract,
} from '../harmonyEngine';
import { resolveSeedToConfig } from '../seedFunnel';

test('copied AFE KB snapshot matches provenance counts and CHTY FNV-1a64 canonical digest', () => {
  assert.equal(AFE_CHTY_COUNT, 46);
  assert.equal(AFE_CHTY_ENTRIES.length, 46);
  assert.equal(AFE_H44_SCALES.length, 37);
  assert.equal(AFE_SANDBOX_SCALES.length, 8);
  assert.equal(AFE_H44_PROTOTYPES.length, 67);
  assert.equal(AFE_CHORD_VOCAB_DEFS.length, 114);
  assert.equal(afeChtyCanonicalDigest(), '0x7bd0397adee95eda');
  assert.equal(afeChtyCanonicalDigest(), AFE_KB_PROVENANCE.digests.chtyCanonicalFnv1a64);
});

test('afeNormalizeChordType mirrors afe_h44_kb_chords.c case-sensitivity and last-wins semantics', () => {
  assert.equal(afeNormalizeChordType('M7'), 'maj7');
  assert.equal(afeNormalizeChordType('m7'), 'm7');
  assert.equal(afeNormalizeChordType('M'), 'maj');
  assert.equal(afeNormalizeChordType('M3'), null); // /^M(\d|$)/ must not fold to minor
  assert.equal(afeNormalizeChordType('4'), 'quartal'); // last-wins over sus4
  assert.equal(afeNormalizeChordType(' 7(b13) '), '7b13');
  assert.equal(afeNormalizeChordType('ø7'), 'm7b5');
  assert.equal(afeChordTypeId('7alt'), 20);
  assert.deepEqual(afeWrittenIntervals('7(b13)'), [0, 4, 7, 10, 20]);
  assert.deepEqual(afeWrittenIntervals('nonexistent_chord'), []);
  assert.deepEqual(afeChordTypeIntervals('nonexistent_chord'), [0, 4, 7]);
});

test('afeTensionTableForChordType marks major 3rd as avoid on sus4 chords', () => {
  const g9sus4 = afeTensionTableForChordType(7, '9sus4', '7');
  // G9sus4 (root=7): major 3rd is B (11) -> must be avoid, NOT P4 C (0)!
  assert.deepEqual(g9sus4.avoid, [11]);
  assert.ok(g9sus4.stable.includes(0));

  const cmaj7 = afeTensionTableForChordType(0, 'maj7', 'maj7');
  assert.deepEqual(cmaj7.avoid, [5]); // P4 F is avoid on Cmaj7
});

test('afeStandaloneContract enforces declared subset of scale and disjoint 4-way masks across all 46 CHTY types', () => {
  for (const entry of AFE_CHTY_ENTRIES) {
    for (let root = 0; root < 12; root++) {
      for (const keyMinor of [false, true]) {
        const c = afeStandaloneContract({
          chordType: entry.name,
          rootPc: root,
          keyPc: 0,
          keyMinor,
        });
        assert.equal(c.declared & ~c.chordScaleMask, 0, `${entry.name} root=${root} declared must lie inside chordScale`);
        // Pairwise disjointness of declared, color, passing, avoid
        assert.equal(c.declared & c.color, 0);
        assert.equal(c.declared & c.passing, 0);
        assert.equal(c.declared & c.avoid, 0);
        assert.equal(c.color & c.passing, 0);
        assert.equal(c.color & c.avoid, 0);
        assert.equal(c.passing & c.avoid, 0);
      }
    }
  }

  // Spot-check dominant chord-scale routing against afe_h44_kb_chord_scales.c
  const checkDom = (type: string, expectedScale: string) => {
    const c = afeStandaloneContract({ chordType: type, rootPc: 7, keyPc: 0, keyMinor: false });
    assert.equal(afeScaleNameForPcs(7, c.chordScaleMask), expectedScale, `${type} should map to ${expectedScale}`);
  };
  checkDom('7alt', 'Altered');
  checkDom('7#9', 'Half-Whole Diminished');
  checkDom('7b13', 'Mixolydian b6');
  checkDom('7b9', 'Phrygian Dominant');
  checkDom('7#11', 'Lydian Dominant');
});

test('all 67 copied H44 prototypes are structurally valid and all 105 workbench progressions remain intact', () => {
  assert.equal(TEMPLATE_ORDER.length, 105);
  assert.equal(H44_IDS.length, 41);
  for (const proto of AFE_H44_PROTOTYPES) {
    let beats = 0;
    for (const slot of proto.slots) {
      assert.ok(afeIsKnownChordType(slot.type), `${proto.id} unknown CHTY type ${slot.type}`);
      if (slot.forcedScale) {
        assert.ok(afeScaleByName(slot.forcedScale), `${proto.id} unknown scale ${slot.forcedScale}`);
        assert.ok(afeScaleMaskByName(slot.forcedScale) > 0);
      }
      beats += slot.beats ?? 4;
    }
    assert.equal(beats, proto.lengthBars * 4, `${proto.id} beat sum`);
  }
  for (const id of H44_IDS) {
    assert.ok(afeH44PrototypeById(id), `workbench H44 id ${id} exists in copied KB`);
  }
});

test('CHORD_QUALITY_REGISTRY preserves all 38 entries (28 CHTY-backed + 10 untouched local entries)', () => {
  const entries = Object.values(CHORD_QUALITY_REGISTRY);
  assert.equal(entries.length, 38);
  let chtyBacked = 0;
  for (const spec of entries) {
    if (spec.chtyName) {
      chtyBacked++;
      assert.deepEqual([...spec.intervals], afeChordTypeIntervals(spec.chtyName), `${spec.id} matches CHTY ${spec.chtyName}`);
    }
  }
  assert.equal(chtyBacked, 28);
  // Confirm the 5 local chords requested to stay untouched are still intact
  assert.deepEqual([...CHORD_QUALITY_REGISTRY.m6.intervals], [0, 3, 7, 9]);
  assert.deepEqual([...CHORD_QUALITY_REGISTRY.m_maj7.intervals], [0, 3, 7, 11]);
  assert.deepEqual([...CHORD_QUALITY_REGISTRY.dom7_13.intervals], [0, 4, 7, 10, 21]);
  assert.deepEqual([...CHORD_QUALITY_REGISTRY.dom9_b13.intervals], [0, 4, 10, 14, 20]);
  assert.deepEqual([...CHORD_QUALITY_REGISTRY.dom7_sh5_sh9.intervals], [0, 4, 8, 10, 15]);
});

test('resolveChordKbContract, bass anchor, and lazy vocab/groove KB loaders work locally', () => {
  const cfg = resolveSeedToConfig(42);
  const prog = generateProgression(cfg);
  for (const ch of prog.chords) {
    const contract = resolveChordKbContract(ch, cfg.keyRootPc, !!cfg.songMinor);
    assert.equal(contract.declared & ~contract.chordScaleMask, 0);
  }
  assert.equal(afeResolveBassAnchorPc('3rd', 0, [0, 4, 7], -1), 4);
  assert.equal(afeResolveBassAnchorPc('pedal', 7, [0, 4, 7], 0), 0);

  const majDef = afeLookupChordVocab('maj');
  assert.ok(majDef && majDef.canonical === 'maj');
  assert.ok(Array.isArray(AFE_GROOVE_KB.drumPatternFamily.families));
});
