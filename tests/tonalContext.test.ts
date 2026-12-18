import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBaseBlueprints,
  createArrangementPlan,
  generateProgression,
  GROOVE_MODE_META,
  TEMPLATE_ORDER,
} from '../src/engine/harmonyEngine';
import { generateBassScore } from '../src/engine/bassPadEngine';
import { generatePadTrack } from '../src/engine/padEngine';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { isMinorTemplate } from '../src/engine/songForms';
import {
  activeEnvLayer,
  activeTonicization,
  AUTHORED_TEMPLATE_TONAL_TAGS,
  validateAuthoredTemplateTonalTags,
} from '../src/engine/tonalContext';
import type { GeneratorConfig, TemplateId } from '../src/engine/types';
import { toward, writtenScore } from './tonalFixtures';

function singleTemplatePlan(template: TemplateId, keyRootPc = 0) {
  const base = resolveSeedToConfig(1);
  const cfg: GeneratorConfig = {
    ...base,
    template,
    keyRootPc,
    tempoBpm: 96,
    groove: 'jazz',
    seed: 1,
    songAssembly: 'single',
    harmonyL2Mask: 0,
    secondaryDominantProb: 0,
    modalInterchangeProb: 0,
  };
  return createArrangementPlan(cfg);
}

/* ============================================================================
 * 1. Mandatory Gate for ALL 105 Current Templates & Any Future Progressions
 * ========================================================================== */

test('all 105 base templates pass the mandatory authored tonal tag gate with 0 errors', () => {
  assert.equal(TEMPLATE_ORDER.length, 105);
  assert.equal(Object.keys(AUTHORED_TEMPLATE_TONAL_TAGS).length, 105);
  const errors = validateAuthoredTemplateTonalTags(
    TEMPLATE_ORDER,
    id => buildBaseBlueprints(id, 0),
    isMinorTemplate
  );
  assert.deepEqual(errors, []);
});

test('validation gate rejects untagged non-diatonic slots in a hypothetical new progression', () => {
  const fakeMinor = () => false;
  // Pass a clean template ID ('1645', which has empty authored tags) with a synthetic non-diatonic chord
  const errors = validateAuthoredTemplateTonalTags(
    ['1645'],
    () => [
      { relRoot: 0, relBass: 0, intervals: [0, 4, 7, 11], category: 'diatonic', roman: 'Imaj7' },
      { relRoot: 5, relBass: 5, intervals: [0, 3, 7, 10], category: 'modal_interchange', roman: 'iv7' },
    ],
    fakeMinor
  );
  assert.equal(errors.length, 1);
  assert.match(errors[0], /NO authored tonal tag/);
});

test('validation gate rejects untagged minor bVII dominant resolving to relative major bIII', () => {
  const errors = validateAuthoredTemplateTonalTags(
    ['lofi_minor_aeolian_8'],
    () => [
      { relRoot: 5, relBass: 5, intervals: [0, 3, 7, 10], category: 'diatonic', roman: 'iv7' },
      { relRoot: 10, relBass: 10, intervals: [0, 4, 7, 10], category: 'diatonic', roman: 'bVII7' },
      { relRoot: 3, relBass: 3, intervals: [0, 4, 7, 11], category: 'diatonic', roman: 'bIIImaj7' },
    ],
    () => true
  );
  assert.equal(errors.length, 1);
  assert.match(errors[0], /relative major bIII/);
});

/* ============================================================================
 * 2. Berklee-Audited Baseline Rules on Standalone Raw Templates (L2 = 0)
 * ========================================================================== */

test('clean diatonic templates stay at depth 0 with no local color', () => {
  for (const id of ['1645', '4536251', 'canon'] as const) {
    const p = singleTemplatePlan(id, 0);
    for (const s of p.slots) {
      const ctx = s.harmony.tonalContext!;
      assert.equal(ctx.tempDepth, 0);
      assert.equal(ctx.localColor, 'none');
      assert.equal(ctx.localBorrow, false);
      assert.equal(ctx.isPassing, false);
    }
  }
});

test('minor home V7(b9) is 0-layer home dominant while single borrowed chords are +0 localBorrow', () => {
  const bb = singleTemplatePlan('blue_bossa', 0);
  const g7b9 = bb.slots[3].harmony.tonalContext!;
  const cmmaj7 = bb.slots[4].harmony.tonalContext!;
  assert.equal(g7b9.tempDepth, 0);
  assert.equal(g7b9.localColor, 'none');
  assert.equal(cmmaj7.tempDepth, 0);
  assert.equal(cmmaj7.localColor, 'borrowed_chord');
  assert.equal(cmmaj7.localBorrow, true);
});

test('backdoor (iv-bVII7-I), epic (bVI-bVII-I), special II7, deceptive (V7/X), and subV7/I stay at depth 0', () => {
  const epic = singleTemplatePlan('pop_epic_cadence_8', 0);
  assert.equal(epic.slots[4].harmony.tonalContext!.tempDepth, 0);
  assert.equal(epic.slots[4].harmony.tonalContext!.localColor, 'aeolian_cadence');
  assert.equal(epic.slots[5].harmony.tonalContext!.localColor, 'aeolian_cadence');
  assert.equal(epic.slots[5].harmony.tonalContext!.localBorrow, true);

  const bd = singleTemplatePlan('rnb_backdoor_8', 0);
  assert.equal(bd.slots[3].harmony.tonalContext!.tempDepth, 0);
  assert.equal(bd.slots[3].harmony.tonalContext!.localColor, 'special_dominant'); // deceptive A7#9 -> Fm9
  assert.equal(bd.slots[4].harmony.tonalContext!.localColor, 'backdoor_cadence');
  assert.equal(bd.slots[5].harmony.tonalContext!.localColor, 'backdoor_cadence');

  const ipanema = singleTemplatePlan('bossa_girl_ipanema', 0);
  assert.equal(ipanema.slots[2].harmony.tonalContext!.tempDepth, 0);
  assert.equal(ipanema.slots[2].harmony.tonalContext!.localColor, 'special_dominant'); // II7 -> Dm9
  assert.equal(ipanema.slots[5].harmony.tonalContext!.tempDepth, 0);
  assert.equal(ipanema.slots[5].harmony.tonalContext!.localColor, 'tritone_sub_home'); // subV7/I -> C

  const andal = singleTemplatePlan('andalusian_epic', 0);
  assert.equal(andal.slots[3].harmony.tonalContext!.tempDepth, 0);
  assert.equal(andal.slots[3].harmony.tonalContext!.localColor, 'special_dominant'); // E7(b9) -> Dm9
  assert.equal(andal.slots[5].harmony.tonalContext!.localColor, 'borrowed_chord'); // Fm6(9)
});

test('authored multi-bar modal domains push +1 environment layer with explicit mode', () => {
  const sw = singleTemplatePlan('jazz_8_modal_so_what', 0);
  assert.equal(sw.slots[0].harmony.tonalContext!.tempDepth, 0);
  for (const idx of [4, 5]) {
    const ctx = sw.slots[idx].harmony.tonalContext!;
    assert.equal(ctx.tempDepth, 1);
    const env = activeEnvLayer(ctx);
    assert.equal(env.tonicPc, 1); // C#
    assert.equal(env.mode, 'dorian');
    assert.equal(env.isMinor, true);
  }
  assert.equal(sw.slots[6].harmony.tonalContext!.tempDepth, 0);

  const dor = singleTemplatePlan('jazz_8_dorian_vamp_cadence', 0);
  for (let idx = 0; idx <= 4; idx++) {
    const ctx = dor.slots[idx].harmony.tonalContext!;
    assert.equal(ctx.tempDepth, 1);
    assert.equal(activeEnvLayer(ctx).mode, 'dorian');
    assert.equal(activeEnvLayer(ctx).tonicPc, 0);
  }
  assert.equal(dor.slots[5].harmony.tonalContext!.tempDepth, 0); // Abmaj9 exits C Dorian
});

test('authored minor relative-major ii-V-I (Autumn Leaves) pushes +1 tonicization and settles on bIII', () => {
  const al = singleTemplatePlan('jazz_autumn_leaves_8', 0);
  const ii = al.slots[0].harmony.tonalContext!;
  const v = al.slots[1].harmony.tonalContext!;
  const land = al.slots[2].harmony.tonalContext!;
  assert.equal(ii.tempDepth, 1);
  assert.equal(v.tempDepth, 1);
  assert.equal(activeTonicization(ii)?.tonicPc, 3); // Eb
  assert.equal(activeTonicization(ii)?.phase, 'prep_ii');
  assert.equal(activeTonicization(ii)?.chainLen, 3);
  assert.equal(activeTonicization(v)?.phase, 'dom_v');
  assert.equal(activeTonicization(v)?.chainLen, 3);
  assert.equal(land.tempDepth, 0);
  assert.equal(land.arrival?.resolvedTargetPc, 3);
  assert.equal(land.arrival?.resolvedMinor, false);
  assert.equal(land.arrival?.fromChainLen, 3);
});

test('Rhythm Changes bridge extended dominants keep arrival and departure side-by-side without overwrite', () => {
  const br = singleTemplatePlan('jazz_rhythm_bridge_8', 0);
  // E13(0,1) -> A13(2,3) -> D9(4,5) -> G13(6)
  const a13 = br.slots[2].harmony.tonalContext!;
  const d9 = br.slots[4].harmony.tonalContext!;
  const g13 = br.slots[6].harmony.tonalContext!;
  assert.equal(a13.arrival?.resolvedTargetPc, 9);
  assert.equal(a13.departure?.nextTargetPc, 2);
  assert.equal(d9.arrival?.resolvedTargetPc, 2);
  assert.equal(d9.departure?.nextTargetPc, 7);
  assert.equal(g13.arrival?.resolvedTargetPc, 7);
  assert.equal(g13.tempDepth, 0);
});

/* ============================================================================
 * 3. Full-Song 3-Layer Nesting, M1 Directly on Home, & Benchmark Seeds
 * ========================================================================== */

function slotAt(seed: number, bar: number, beat = 1, keyOverride?: number, overrides?: Partial<ReturnType<typeof resolveSeedToConfig>>) {
  const cfg = { ...resolveSeedToConfig(seed), ...overrides };
  const p = createArrangementPlan(keyOverride === undefined ? cfg : { ...cfg, keyRootPc: keyOverride });
  const targetBeat = (bar - 1) * 4 + (beat - 1);
  const slot = p.slots.find(s => Math.abs(s.timing.scoreStart - targetBeat) < 1e-6);
  assert.ok(slot, `Seed #${seed} bar ${bar}.${beat} not found`);
  return { p, ch: slot.harmony, ctx: slot.harmony.tonalContext! };
}

test('#10 M2 domain and nested M1 tonicizations expire before the next Home tonic', () => {
  const c9 = slotAt(10, 20, 3);
  const fm = slotAt(10, 21, 1);
  const e7 = slotAt(10, 26, 1);
  const am = slotAt(10, 27, 1);
  const tail = slotAt(10, 28, 1);
  const back = slotAt(10, 29, 1);

  // Layer 1 = M2 C Major (+3 from A Major), Layer 2 = M1 F Major
  assert.equal(c9.ctx.tempDepth, 2);
  assert.equal(activeEnvLayer(c9.ctx).tonicPc, 0);
  assert.equal(activeTonicization(c9.ctx)?.tonicPc, 5);
  assert.equal(activeTonicization(c9.ctx)?.isMinor, false);
  assert.equal(fm.ctx.tempDepth, 1);
  assert.equal(fm.ctx.arrival?.resolvedTargetPc, 5);
  assert.equal(fm.ctx.arrival?.resolvedMinor, false);

  // Layer 1 = M2 C Major, Layer 2 = M1 A minor (same pitch class as Home A Major, opposite quality!)
  assert.equal(e7.ctx.tempDepth, 2);
  assert.equal(activeEnvLayer(e7.ctx).tonicPc, 0);
  assert.equal(activeTonicization(e7.ctx)?.tonicPc, 9);
  assert.equal(activeTonicization(e7.ctx)?.isMinor, true);
  assert.equal(am.ctx.tempDepth, 1);
  assert.equal(am.ctx.arrival?.resolvedTargetPc, 9);
  assert.equal(am.ctx.arrival?.resolvedMinor, true);

  assert.equal(activeEnvLayer(tail.ctx).tonicPc, 0);
  assert.equal(tail.ch.durationBeats, 4);
  assert.equal(tail.ctx.departure, undefined);
  assert.equal(back.ch.rootPc, 9);
  assert.equal(back.ctx.tempDepth, 0);
  assert.equal(back.ctx.arrival, undefined);
});

test('#42 a single connector can aim at a non-tonic chord after M2 expires', () => {
  const tail = slotAt(42, 32), v = slotAt(42, 32, 3), landing = slotAt(42, 33);
  assert.equal(activeEnvLayer(tail.ctx).tonicPc, 3);
  assert.equal(v.ctx.tempDepth, 1);
  assert.equal(activeEnvLayer(v.ctx).tonicPc, 0);
  assert.equal(activeTonicization(v.ctx)?.tonicPc, 9);
  assert.equal(v.ch.appliedLength, 2);
  assert.equal(landing.ctx.tempDepth, 0);
  assert.equal(landing.ctx.arrival?.resolvedTargetPc, 9);
  assert.equal(activeEnvLayer(landing.ctx).tonicPc, 0);
});

test('#16 authored backdoor stays depth 0 and #7 M1 into sus4 preserves neutral targetQuality', () => {
  const em9 = slotAt(16, 18, 1);
  const a13 = slotAt(16, 19, 1);
  assert.equal(em9.ctx.tempDepth, 0);
  assert.equal(em9.ctx.localColor, 'backdoor_cadence');
  assert.equal(a13.ctx.tempDepth, 0);
  assert.equal(a13.ctx.localColor, 'backdoor_cadence');

  const c9 = slotAt(7, 19, 1);
  const f9sus4 = slotAt(7, 20, 1);
  assert.equal(c9.ctx.tempDepth, 1);
  assert.equal(activeTonicization(c9.ctx)?.tonicPc, 5);
  assert.equal(activeTonicization(c9.ctx)?.targetQuality, 'neutral');
  assert.equal(f9sus4.ctx.tempDepth, 0);
  assert.equal(f9sus4.ctx.arrival?.resolvedQuality, 'neutral');
});

test('#85 M2.1 single-chord borrowed Dorian IV is depth 0; M1 directly on Home is depth 1', () => {
  const ov85 = { templateA: 'rnb_8_minor_slowjam', templateB: 'lofi_minor_four_chord_soul_4', templateC: 'rnb_8_minor_velvet_bridge' } as const;
  const e13 = slotAt(85, 33, 1, undefined, ov85);
  const cs7 = slotAt(85, 33, 3, undefined, ov85);
  const fsm7 = slotAt(85, 34, 1, undefined, ov85);

  assert.equal(e13.ctx.tempDepth, 0);
  assert.equal(e13.ctx.localColor, 'borrowed_chord');
  assert.equal(e13.ctx.localBorrow, true);

  // M1 directly on clean Home key occupies Layer 1 (tempDepth = 1), NOT waiting for M2!
  assert.equal(cs7.ctx.tempDepth, 1);
  assert.equal(cs7.ctx.tempLayers[0].kind, 'tonicization');
  assert.equal(cs7.ctx.tempLayers[0].tonicPc, 6);
  assert.equal(cs7.ctx.localBorrow, false);
  assert.equal(fsm7.ctx.tempDepth, 0);
  assert.equal(fsm7.ctx.arrival?.resolvedTargetPc, 6);
});

test('#86 domain own ii-V-I stays depth 1 and #5 preserves its written iiø–V before VI', () => {
  // Inside Bb Major M2 domain, Cm9 -> F13 -> Bbmaj9 confirms Bb Major (no fake 2nd layer)
  assert.equal(slotAt(86, 11, 1).ctx.tempDepth, 1);
  assert.equal(slotAt(86, 12, 1).ctx.tempDepth, 1);
  assert.equal(slotAt(86, 13, 1).ctx.tempDepth, 1);

  const ov5 = { templateA: 'jazz_8_minor_line_cliche', templateB: 'pop_8_minor_prechorus_bridge', templateC: 'acg_piano_minor_harmonic_cadence_4' } as const;
  const ii = slotAt(5, 11, 1, undefined, ov5), v = slotAt(5, 12, 1, undefined, ov5), vi = slotAt(5, 13, 1, undefined, ov5);
  assert.deepEqual([ii.ch.qualityId, v.ch.rootPc, v.ch.durationBeats, vi.ch.rootPc], ['m7b5', 8, 4, 9]);
  assert.equal(v.ctx.departure, undefined);
  assert.equal(vi.ctx.arrival, undefined);
});

test('written Bm9 → Bb13(#11) → Amaj9 shares a three-slot ii–subV request in C# minor', () => {
  const [bm, bb13, amaj] = writtenScore(1, true, [
    [10, 'm9', 0, toward(8, false, 'prep_ii')], [9, 'dom13_sh11', 0, toward(8, false, 'sub_v')], [8, 'maj9'],
  ]).map(c => c.tonalContext!);
  assert.equal(bm.tempDepth, 1);
  assert.equal(activeTonicization(bm)?.phase, 'prep_ii');
  assert.equal(activeTonicization(bm)?.chainLen, 3);
  assert.equal(activeTonicization(bb13)?.phase, 'sub_v');
  assert.equal(activeTonicization(bb13)?.chainLen, 3);
  assert.equal(amaj.tempDepth, 0);
  assert.equal(amaj.arrival?.resolvedTargetPc, 9);
  assert.equal(amaj.arrival?.fromChainLen, 3);
});

test('#163 pivot Dm9 carries both M1 arrival and authored relative-major ii departure at depth 2', () => {
  const ov163 = { templateA: 'jazz_8_dorian_vamp_cadence', templateB: 'lofi_minor_aeolian_ebb_8', templateC: 'lofi_8_jazzhop_minor_circle' } as const;
  const eb9 = slotAt(163, 29, 3.5, undefined, ov163);
  const dm9 = slotAt(163, 30, 1, undefined, ov163);
  const g13 = slotAt(163, 31, 1, undefined, ov163);
  const cmaj9 = slotAt(163, 32, 1, undefined, ov163);

  assert.equal(eb9.ctx.tempDepth, 2);
  assert.equal(activeTonicization(eb9.ctx)?.tonicPc, 2);

  // Shared pivot chord: catches Dm arrival AND opens authored ii-V-I to C major (depth 2)
  assert.equal(dm9.ctx.tempDepth, 2);
  assert.equal(activeEnvLayer(dm9.ctx).tonicPc, 9); // Am M2 domain
  assert.equal(dm9.ctx.arrival?.resolvedTargetPc, 2);
  assert.equal(dm9.ctx.arrival?.resolvedMinor, true);
  assert.equal(dm9.ctx.departure?.nextTargetPc, 0);
  assert.equal(dm9.ctx.departure?.role, 'prep_ii');

  assert.equal(g13.ctx.tempDepth, 2);
  assert.equal(activeTonicization(g13.ctx)?.chainLen, 3);
  assert.equal(cmaj9.ctx.tempDepth, 1);
  assert.equal(cmaj9.ctx.arrival?.resolvedTargetPc, 0);
  assert.equal(cmaj9.ctx.arrival?.fromChainLen, 3);
});

test('#3 preserves the last M2 chord and #282 can return home through a short V7(b9)', () => {
  const abm9 = slotAt(3, 16, 1);
  const dbmaj9 = slotAt(3, 17, 1);

  assert.equal(abm9.ctx.tempDepth, 1);
  assert.equal(activeEnvLayer(abm9.ctx).tonicPc, 11);
  assert.equal(activeTonicization(abm9.ctx), undefined);
  assert.equal(abm9.ch.durationBeats, 4);
  assert.equal(dbmaj9.ctx.tempDepth, 0);
  const v = slotAt(282, 24, 3);
  assert.equal(v.ch.qualityId, 'dom7b9');
  assert.deepEqual([v.ch.tsdFunction, v.ch.mustResolve, v.ch.appliedLength], ['D', true, 0]);
  assert.equal(v.ctx.tempDepth, 0);
  assert.equal(slotAt(282, 25).ctx.tempDepth, 0);
});

test('#8 M3 passing dim7 inside M2 domain keeps depth 1 and sets isPassing', () => {
  const g7 = slotAt(8, 27, 1);
  const cm9 = slotAt(8, 28, 1);
  const adim = slotAt(8, 29, 3);

  assert.equal(g7.ctx.tempDepth, 2);
  assert.equal(activeTonicization(g7.ctx)?.tonicPc, 0);
  assert.equal(activeTonicization(g7.ctx)?.isMinor, true);
  assert.equal(cm9.ctx.tempDepth, 1);
  assert.equal(cm9.ctx.arrival?.resolvedTargetPc, 0);

  assert.equal(adim.ctx.tempDepth, 1);
  assert.equal(adim.ctx.isPassing, true);
  assert.equal(adim.ctx.localColor, 'passing_chromatic');
});

/* ============================================================================
 * 4. Step 2 Consumer Rules: PAD & Bass Reading SlotTonalContext
 * ========================================================================== */

test('PAD pedal shifts anchor to authored Layer-1 modal domain 5th on So What bars 5-6 and returns smoothly', () => {
  const swPlan = singleTemplatePlan('jazz_8_modal_so_what', 0);
  const swChords = swPlan.slots.map(s => s.harmony);
  const pad = generatePadTrack({
    style: GROOVE_MODE_META.boombap.bankGroove,
    groove: 'boombap',
    chords: swChords,
    totalBeats: swPlan.totalBeats,
    seed: 1,
    padEnabled: true,
    requestedProgram: 48,
    keyRootPc: 0,
    isMinor: true,
    pianoNotes: [],
    bassNotes: [],
    fillKinds: [],
    sections: [{
      cycleIndex: 0, slotRef: 'C', label: 'C', profile: 'C',
      bars: 8, energy: 0.8, template: 'jazz_8_modal_so_what', sectionMood: 'groove', directives: [], seam: 'none',
    }],
  });
  // Bars 1-4 (Home C Aeolian): G4 (67) -> Bars 5-6 (authored C# Dorian): Ab4 (68) -> Bars 7-8 (Home): G4 (67)
  assert.deepEqual(
    pad.padNotes.map(n => [n.chordId, n.motion, n.midi]),
    [
      ['ch-0', 'pedal', 67],
      ['ch-4', 'pedal', 68],
      ['ch-6', 'pedal', 67],
    ]
  );
});

test('PAD highlights borrowed color tones on +0 localBorrow and keeps bloom faithful to declared tones', () => {
  const bdPlan = singleTemplatePlan('rnb_backdoor_8', 0);
  const bdChords = bdPlan.slots.map(s => s.harmony);
  const pedal = generatePadTrack({
    style: GROOVE_MODE_META.boombap.bankGroove,
    groove: 'boombap',
    chords: bdChords,
    totalBeats: bdPlan.totalBeats,
    seed: 1,
    padEnabled: true,
    requestedProgram: 48,
    keyRootPc: 0,
    isMinor: false,
    pianoNotes: [],
    bassNotes: [],
    fillKinds: [],
    sections: [{
      cycleIndex: 0, slotRef: 'C', label: 'C', profile: 'C',
      bars: 8, energy: 0.8, template: 'rnb_backdoor_8', sectionMood: 'groove', directives: [], seam: 'none',
    }],
  });
  // Fm9 (ch-4) picks borrowed Eb4 (63), Bb13 (ch-5) picks borrowed Ab4 (68), Cmaj9 (ch-6) resolves semitone down to G4 (67)
  const pedalById = new Map(pedal.padNotes.map(n => [n.chordId, n.midi]));
  assert.equal(pedalById.get('ch-4'), 63);
  assert.equal(pedalById.get('ch-5'), 68);
  assert.equal(pedalById.get('ch-6'), 67);

  const bloom = generatePadTrack({
    style: GROOVE_MODE_META.pop.bankGroove,
    groove: 'pop',
    chords: bdChords,
    totalBeats: bdPlan.totalBeats,
    seed: 1,
    padEnabled: true,
    requestedProgram: 48,
    keyRootPc: 0,
    isMinor: false,
    pianoNotes: [],
    bassNotes: [],
    fillKinds: [],
    sections: [{
      cycleIndex: 0, slotRef: 'B', label: 'B1', profile: 'B1',
      bars: 8, energy: 0.8, template: 'rnb_backdoor_8', sectionMood: 'groove', directives: [], seam: 'none',
    }],
  });
  for (const idx of [4, 5]) {
    const ch = bdChords[idx];
    const declared = new Set(ch.intervals.map(iv => (ch.rootPc + iv) % 12));
    const notes = bloom.padNotes.filter(n => n.chordId === ch.id);
    assert.ok(notes.length > 0);
    for (const n of notes) {
      assert.ok(declared.has(n.midi % 12), `${ch.symbol} bloom note ${n.midi} must be a declared chord tone`);
    }
  }
});

test('Jazz 4-Feel Bass outlines declared chord tones on +0 localBorrow and avoids Beat-4 #11 clashes', () => {
  for (const [seed, bar, sym, ov] of [
    [208393, 31, 'Gmaj7(#11)', {}],
    [355, 27, 'Abmaj7(#11)', { templateA: 'lofi_8_jazzhop_minor_circle', templateB: 'rnb_8_just_two_of_us', templateC: 'jazz_8_minor_line_cliche' }],
  ] as const) {
    const song = generateProgression({ ...resolveSeedToConfig(seed), ...ov });
    const ch = song.chords.find(c => c.bar === bar && c.symbol === sym);
    assert.ok(ch, `Seed #${seed} bar ${bar} ${sym} not found`);
    assert.equal(ch.tonalContext?.localBorrow, true);

    const walk = song.bassNotes.filter(b => b.chordId === ch.id);
    assert.equal(walk.length, 4);
    const declared = new Set(ch.intervals.map(iv => (ch.rootPc + iv) % 12));
    // Beats 1-3 must strictly outline declared chord tones (1-3-5 or 1-5-3)
    for (let i = 0; i < 3; i++) {
      assert.ok(declared.has(walk[i].midi % 12), `Seed #${seed} beat ${i + 1} (${walk[i].midi}) should be chord tone of ${sym}`);
    }
    // Beat 4 must not land 1 semitone below #11 (which would erase #11 from COMP)
    const sharp11Pc = (ch.rootPc + 6) % 12;
    assert.notEqual((walk[3].midi + 1) % 12, sharp11Pc);
    // COMP retains declared #11 color tone
    const comp = song.notes.filter(n => n.chordId === ch.id && n.articulation !== 'passing');
    assert.ok(comp.some(n => n.midi % 12 === sharp11Pc), `Seed #${seed} ${sym} COMP must preserve #11`);
  }
});

test('Pedal bass emits Beat-4 approach on quiet tonicization dominant (0.45 <= energy < 0.62) only', () => {
  const tonPlan = singleTemplatePlan('jazz_autumn_leaves_8', 0);
  const tonChords = tonPlan.slots.map(s => ({ ...s.harmony, directive: undefined, sectionEnergy: 0.52 }));
  const bass = generateBassScore({
    chords: tonChords,
    groove: 'pianosong_cinematic',
    drumVariant: 0,
    drumsEnabled: false,
    bassMode: 'on',
    keyRootPc: 0,
    isMinor: true,
    fillBarsSet: new Set(),
    seed: 1,
    barEnergies: Array(8).fill(0.52),
  });
  // ch-1 (Bb7 -> Ebmaj7, Layer-1 tonicization dom_v) emits Beat-4 approach; all other quiet slots hold whole-bar pedal
  const bb7Notes = bass.bassNotes.filter(b => b.chordId === 'ch-1');
  assert.equal(bb7Notes.length, 2);
  assert.equal(bb7Notes[0].role, 'pedal');
  assert.equal(bb7Notes[1].role, 'walking_step');
  assert.equal(bb7Notes[1].startBeat, 7);

  for (const id of ['ch-0', 'ch-2', 'ch-3', 'ch-4', 'ch-5']) {
    const notes = bass.bassNotes.filter(b => b.chordId === id);
    assert.equal(notes.length, 1, `Quiet non-tonicization-dom slot ${id} should stay whole-bar pedal`);
  }
});
