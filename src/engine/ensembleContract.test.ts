import assert from 'node:assert/strict';
import test from 'node:test';
import { GROOVE_MODES } from './corpus100';
import { createArrangementPlan, generateArrangementScore, performArrangement } from './harmonyEngine';
import { MIDI_PPQN } from './midiNotes';
import { resolveSeedToConfig } from './seedFunnel';
import type { GeneratorConfig, GrooveModeId } from './types';

// One natural seed per groove. Jazz normally omits PAD, so exercise its
// explicit ON path too. Keep every other input from the original seed.
const seeds: Record<GrooveModeId, number> = {
  boombap: 24, lofi_halftime: 61, jazz: 79, jazz_bossa: 28, rnb: 41,
  rnb_halftime: 16, pop: 2, pop_16th_ballad: 49, pianosong: 14, pianosong_cinematic: 23,
};

function render(config: GeneratorConfig) {
  const plan = createArrangementPlan(config);
  const score = generateArrangementScore(plan);
  return { plan, score, song: performArrangement(score) };
}

function writtenSong(plan: ReturnType<typeof createArrangementPlan>) {
  const { textureComplexity, padEnabled, ...inputs } = plan.config;
  const { sections, ...form } = plan.songPalette!;
  return {
    inputs, form, contract: plan.contract,
    sections: sections.map(({ directives, ...section }) => section),
    // Written beats and harmonic obligations precede the players' pickups.
    slots: plan.slots.map(({ harmony: { directive, compTexture, ...ch }, avoidMask }) => ({ ...ch, avoidMask })),
  };
}

for (const groove of GROOVE_MODES) {
  test(`${groove}: complexity preserves the written song and PAD only affects its own part`, () => {
    const base = resolveSeedToConfig(seeds[groove]);
    assert.equal(base.groove, groove);
    let reference: ReturnType<typeof writtenSong> | undefined;
    for (const textureComplexity of ['simple', 'complex'] as const) {
      const off = render({ ...base, textureComplexity, padEnabled: false });
      const on = render({ ...base, textureComplexity, padEnabled: true });
      reference ??= writtenSong(off.plan);
      assert.deepEqual(writtenSong(off.plan), reference);
      assert.deepEqual(writtenSong(on.plan), reference);
      assert.deepEqual(on.score.drumScore, off.score.drumScore);
      assert.deepEqual(on.score.bassScore, off.score.bassScore);
      assert.deepEqual(on.score.phrased, off.score.phrased);
      assert.deepEqual(on.song.drums, off.song.drums);
      assert.deepEqual(on.song.bassNotes, off.song.bassNotes);
      assert.deepEqual(on.song.notes, off.song.notes);
      assert.deepEqual(on.song.pedals, off.song.pedals);
      assert.ok(off.plan.bars.every(b => b.pad.tier === 0));
      assert.equal(off.score.padScore.notes.length, 0);
      assert.equal(off.song.padNotes.length + off.song.padCcEvents.length, 0);
      assert.ok(on.song.padNotes.length > 0);

      if (textureComplexity !== 'simple') continue;
      const tiers = on.plan.songPalette!.sections.flatMap(s => s.directives.map(d => d.parts!.pad.tier));
      assert.ok(tiers.includes(0) && tiers.includes(1) && tiers.every(t => t <= 1));
      assert.deepEqual(on.plan.bars.map(b => b.pad.tier), tiers);
      // A pickup belongs to its written chord, even before the bar line.
      const allowed = new Set(on.plan.slots.filter(s => tiers[s.harmony.bar - 1] === 1).map(s => s.harmony.id));
      assert.ok(on.score.padScore.notes.every(n => allowed.has(n.chordId)));
      let end = 0;
      for (const n of on.song.padNotes) {
        assert.ok(allowed.has(n.chordId));
        assert.ok(Math.round(n.startBeat * MIDI_PPQN) >= end, 'tier 1 must remain monophonic');
        end = Math.round((n.startBeat + n.durationBeats) * MIDI_PPQN);
      }
    }
  });
}

test('Pop drum rests keep the band pattern at the edges and allow a solo only where requested', () => {
  const config = resolveSeedToConfig(seeds.pop);
  for (const drumsEnabled of [true, false]) {
    const p = createArrangementPlan({ ...config, drumsEnabled, textureComplexity: 'simple' });
    const sections = p.songPalette!.sections;
    const requests = sections.flatMap(s => s.directives);
    const heard = new Set<string>();
    for (const bar of p.bars) {
      const request = requests[bar.bar - 1];
      const parts = request.parts!;
      assert.ok(Object.isFrozen(parts) && Object.isFrozen(parts.pad));
      const body = ['A','B','C'].includes(sections[bar.section].slotRef);
      assert.equal(bar.comp.use === 2, parts.compSolo || (!drumsEnabled && body));
      assert.equal(bar.drumSparse, parts.drumSparse);
      assert.equal(Boolean(bar.comp.density & 0x80), parts.compSparse);
      assert.equal(bar.comp.allowPassing, false);
      if (request.drum !== 'tacet') continue;
      const ref = sections[bar.section].slotRef;
      heard.add(ref);
      assert.equal(parts.compSolo, ref === 'C');
      assert.equal(parts.bass, 'off');
    }
    assert.deepEqual([...heard], ['intro', 'C', 'outro']);
    const section = (name: string) => p.bars.filter(b => sections[b.section].profile === name);
    const first = section('B1'), second = section('B2');
    assert.equal(first.length, 8);
    assert.deepEqual(first.map(b => b.comp.pattern), second.map(b => b.comp.pattern));
    assert.ok(first.slice(0, 4).every(b => b.drumSparse));
    assert.ok([...first.slice(4), ...second].every(b => !b.drumSparse));
  }
});

test('PianoSong Bass availability is settled before harmony and cannot reopen a solo', () => {
  for (const seed of [seeds.pianosong, seeds.pianosong_cinematic]) {
    for (const bassMode of ['auto', 'on', 'off'] as const) {
      const p = createArrangementPlan({ ...resolveSeedToConfig(seed), bassMode });
      const requests = p.songPalette!.sections.flatMap(s => s.directives);
      const available = bassMode === 'on' || (seed === seeds.pianosong_cinematic && bassMode === 'auto');
      assert.equal(requests.some(d => d.parts!.bass !== 'off'), available);
      assert.equal(p.slots.some(s => s.bass), available);
      for (const s of p.slots) {
        const parts = requests[s.harmony.bar - 1].parts!;
        if (parts.compSolo || parts.bass === 'off') assert.equal(s.bass, false);
        assert.equal(s.bassSparse, parts.bass === 'support');
      }
    }
  }
});
