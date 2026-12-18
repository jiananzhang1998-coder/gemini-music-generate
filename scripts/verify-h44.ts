// bun scripts/verify-h44.ts [/path/to/auraflow_engine/core]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { H44_IDS, h44Score, h44ScaleIntervals } from '../src/engine/h44Catalog';
import {
  AFE_CHTY_COUNT,
  AFE_H44_PROTOTYPES,
  AFE_KB_PROVENANCE,
  afeChordTypeIntervals,
  afeChtyCanonicalDigest,
  afeH44PrototypeById,
  afeScaleMaskByName,
  type AfeH44ProgressionSlot,
} from '../src/engine/kb/afeKb';
import { buildBaseBlueprints, createArrangementPlan } from '../src/engine/harmonyEngine';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';

const upstreamCore = process.argv[2];

assert.equal(AFE_CHTY_COUNT, 46);
assert.equal(afeChtyCanonicalDigest(), AFE_KB_PROVENANCE.digests.chtyCanonicalFnv1a64);
assert.equal(AFE_H44_PROTOTYPES.length, 67);

if (upstreamCore) {
  const readUpstream = (file: string) =>
    JSON.parse(readFileSync(join(upstreamCore, 'data/src', file), 'utf8'));
  const upstreamProgs = readUpstream('progressions/progressions.json');
  assert.deepEqual(AFE_H44_PROTOTYPES, upstreamProgs.prototypes, 'local copied progressions.json must match upstream');
  const upstreamChty = readUpstream('iv/chord_types.json');
  assert.equal(upstreamChty.count, AFE_CHTY_COUNT);
}

let total = 0;
let resolutions = 0, targets = 0;
// Keep the two existing workbench interpretations auditable. The raw slot
// comparison below must still detect any edit to the copied forced scale.
const interpreted: string[] = [];
const config = resolveSeedToConfig(1);
for (const id of H44_IDS) {
  const original = afeH44PrototypeById(id);
  if (!original) throw new Error(`Missing H44 prototype ${id}`);
  const { id: _id, ...expected } = original;
  void _id;
  assert.deepEqual(h44Score(id), expected, id);

  const blueprints = buildBaseBlueprints(id);
  const { slots } = createArrangementPlan({
    ...config, template: id, keyRootPc: 0, songAssembly: 'single', harmonyLayer: 'core',
  });
  assert.equal(blueprints.length, original.slots.length, id);
  assert.equal(slots.length, original.slots.length, id);
  for (let j = 0; j < blueprints.length; j++) {
    const c = blueprints[j];
    const origSlot: AfeH44ProgressionSlot = original.slots[j];
    const writtenMask = origSlot.forcedScale ? afeScaleMaskByName(origSlot.forcedScale) : 0;
    assert.equal(h44ScaleIntervals(h44Score(id).slots[j]), writtenMask, id + ' written scale');
    const expectedMask: number = writtenMask || (origSlot.borrowedSource === 'chromatic_color' && origSlot.type === '7#9'
      ? afeScaleMaskByName('Half-Whole Diminished')
      : original.mode === 'Minor' && origSlot.scaleDegree === 6 && origSlot.type === '7alt' && !origSlot.borrowedSource
        ? afeScaleMaskByName('Altered') : 0);
    if (expectedMask !== writtenMask) {
      interpreted.push(id + '/' + (j+1));
      assert.equal(c.category, 'passing_chromatic');
      assert.equal(slots[j].harmony.chordScaleIntervals, expectedMask);
    }
    assert.deepEqual(
      [c.roman, c.relRoot, c.intervals, c.durationBeats, c.chordScaleIntervals],
      [origSlot.roman, origSlot.rootOffset, afeChordTypeIntervals(origSlot.type), origSlot.beats ?? 4, expectedMask],
      `${id} slot ${j + 1}`
    );
    const final = slots[j].harmony;
    if (origSlot.mustResolve !== undefined) {
      assert.equal(final.mustResolve, origSlot.mustResolve, `${id} slot ${j + 1} mustResolve`);
      ++resolutions;
    }
    if (origSlot.appliedTarget) {
      assert.equal(final.localTonalCenterPc, origSlot.appliedTarget.rootOffset, `${id} slot ${j + 1} appliedTarget`);
      ++targets;
    }
    total++;
  }
}

assert.deepEqual(interpreted.sort(), ['jazz_min_251_8/8', 'rnb_backdoor_8/4']);
console.log(
  `Verified ${H44_IDS.length} active H44 templates (${total} slots, ${resolutions} resolution flags, ${targets} applied targets) against copied AFE KB (${AFE_H44_PROTOTYPES.length} total prototypes, CHTY ${AFE_CHTY_COUNT}).`
);
