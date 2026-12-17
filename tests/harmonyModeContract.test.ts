import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBaseBlueprints, createArrangementPlan, resolveChordKbContract, TEMPLATE_ORDER } from '../src/engine/harmonyEngine';
import { afeRotateMask12, afeScaleMaskByName } from '../src/engine/kb/afeKb';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { activeEnvLayer, AUTHORED_TEMPLATE_TONAL_TAGS, validateAuthoredTemplateTonalTags } from '../src/engine/tonalContext';

test('the tag validator rejects an Aeolian scale on a Dorian chord even when all chord tones coincide', () => {
  const template = 'jazz_8_dorian_vamp_cadence';
  const rows = buildBaseBlueprints(template);
  rows[0].chordScaleIntervals = afeScaleMaskByName('Aeolian');
  const errors = validateAuthoredTemplateTonalTags([template], () => rows, () => true);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /slot #0 .*dorian mode_shift/);
});

test('authored mode spans and one-chord colors share their pitch pool with the harmony contract in all keys', () => {
  const modes = new Set<string>();
  for (const template of TEMPLATE_ORDER) {
    const tags = Object.entries(AUTHORED_TEMPLATE_TONAL_TAGS[template].slots);
    if (!tags.some(([, tag]) => 'mode' in tag && tag.mode)) continue;
    for (let keyRootPc = 0; keyRootPc < 12; ++keyRootPc) {
      const plan = createArrangementPlan({
        ...resolveSeedToConfig(1), template, keyRootPc, songAssembly: 'single', harmonyL2Mask: 0,
      });
      for (const [index, tag] of tags) {
        if (!(tag.kind === 'mode_shift' || tag.kind === 'local_color') || !tag.mode) continue;
        modes.add(tag.mode);
        const ch = plan.slots[Number(index)].harmony;
        const ctx = ch.tonalContext!;
        const tonic = keyRootPc + (tag.kind === 'mode_shift' ? tag.relTonic : 0);
        const kbName = tag.mode.replace(/\b[a-z]/g, c => c.toUpperCase());
        const pool = afeRotateMask12(afeScaleMaskByName(kbName), tonic);
        const name = `${template} #${index} ${ch.symbol}`;
        assert.equal(afeRotateMask12(ch.chordScaleIntervals!, ch.rootPc), pool, name);
        if (ch.borrowedSource === 'modal_interchange') {
          assert.ok(ch.borrowedFrom?.startsWith(tag.mode + ' '), name);
        }
        if (tag.kind === 'mode_shift') {
          assert.equal(activeEnvLayer(ctx).scaleMask12, pool, name);
        } else {
          assert.equal(ctx.tempDepth, 0, name);
        }
      }
    }
  }
  for (const mode of ['dorian', 'mixolydian', 'lydian', 'melodic minor']) assert.ok(modes.has(mode));
});

test('M2 standalone bVII uses home Mixolydian while bVI–bVII keeps its shared Aeolian pool', () => {
  for (const [seed, color, mode, source] of [
    [11, 'borrowed_chord', 'Mixolydian', 'mixolydian bVII'],
    [9, 'aeolian_cadence', 'Aeolian', 'parallel minor bVII'],
  ] as const) {
    for (let keyRootPc = 0; keyRootPc < 12; ++keyRootPc) {
      const { slots } = createArrangementPlan({ ...resolveSeedToConfig(seed), keyRootPc });
      const index = slots.findIndex(({ harmony: ch }) => ch.step2Module === 'M2_borrow' &&
        ch.roman === 'bVIIadd9' && ch.tonalContext?.localColor === color);
      assert.ok(index >= 0);
      const ch = slots[index].harmony;
      const pool = afeRotateMask12(afeScaleMaskByName(mode), keyRootPc);
      assert.ok(ch.borrowedFrom?.startsWith(source));
      assert.equal(ch.tonalContext!.tempDepth, 0);
      assert.equal(afeRotateMask12(ch.chordScaleIntervals!, ch.rootPc), pool);
      if (color === 'aeolian_cadence') {
        const prev = slots[index - 1].harmony;
        assert.equal(prev.tonalContext!.localColor, color);
        assert.equal(afeRotateMask12(prev.chordScaleIntervals!, prev.rootPc), pool);
      }
    }
  }
});

test('a clipped chromatic dominant retains its complete quality scale without a fictitious landing', () => {
  for (const [seed, quality, scale] of [
    [55, 'dom9_sh11', 'Lydian Dominant'],
    [187, 'h44_alt', 'Altered'],
  ] as const) {
    for (let keyRootPc = 0; keyRootPc < 12; ++keyRootPc) {
      const plan = createArrangementPlan({ ...resolveSeedToConfig(seed), keyRootPc, harmonyL2Mask: 0 });
      const matches = plan.slots.filter(({ harmony: ch }) => ch.qualityId === quality &&
        ch.borrowedSource === 'chromatic_color' && ch.localTonalCenterPc === undefined);
      assert.ok(matches.length);
      for (const { harmony: ch } of matches) {
        assert.ok(ch.borrowedFrom);
        assert.equal(ch.appliedLength, 0);
        assert.equal(ch.chordScaleIntervals, afeScaleMaskByName(scale));
        const kb = resolveChordKbContract({ ...ch, chordScaleIntervals: undefined }, keyRootPc, plan.minor);
        assert.equal(kb.usedFallback, false);
        assert.equal(kb.relativeScaleMask, ch.chordScaleIntervals);
      }
    }
  }
});
