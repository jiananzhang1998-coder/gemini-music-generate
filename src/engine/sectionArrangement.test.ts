import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBaseBlueprints,
  createArrangementPlan,
  classifyTemplateHarmonyTier,
  generateProgression,
  warpBeatByGrooveContract,
  getRoleHarmonyPool,
  getTemplateArrangementProfile,
  GROOVE_MODE_META,
  TEMPLATE_META,
  TEMPLATE_ORDER,
} from './harmonyEngine';
import { rootOverlapCount } from './songAssembler';
import { resolveSeedToConfig } from './styleRoller';
import { isMinorTemplate } from './songForms';
import { templateHasStyle, templatePartRole } from './templateTags';
import {
  BRIDGE_LABELS,
  INTRO_IDS,
  INTRO_WEIGHTS,
  LIGHT_PIECES,
  OUTRO_IDS,
  OUTRO_WEIGHTS,
  STYLE_FORM_OPTIONS,
  STYLE_INTRO_POOLS,
  STYLE_OUTRO_POOLS,
  STYLES,
} from './sectionArrangement';
import { BorrowScope, type GeneratorConfig } from './types';

const config: GeneratorConfig = {
  template: '1645', groove: 'pop', songAssembly: 'standard', seed: 42, auditionTexture: 'groove_pulse',
  keyRootPc: 2, tempoBpm: 96, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3,
  rhythmicDisplacement: true, drumsEnabled: true, drumFillEnabled: true, bassMode: 'on',
};
test('style pools offer alternative jazz contrast and minor R&B lift and contrast', () => {
  for (const [style, minor, role] of [['jazz', false, 'C'], ['jazz', true, 'C'], ['rnb', true, 'B'], ['rnb', true, 'C']] as const) {
    assert.ok(TEMPLATE_ORDER.filter(id => TEMPLATE_META[id].bars <= 8 && isMinorTemplate(id) === minor
      && templateHasStyle(id, style) && templatePartRole(id) === role).length >= 2);
  }
});
test('both jazz grooves play a whole 12-bar blues chorus as three phrases in one B section', () => {
  for (const seed of [28, 74, 75, 114, 127]) {
    const cfg = resolveSeedToConfig(seed);
    const expected = cfg.songMinor ? 'jazz_12_minor_blues' : 'jazz_12_bebop_blues';
    assert.equal(cfg.songAssembly, 'jazz_blues');
    const song = generateProgression(cfg);
    const body = song.songPalette!.sections.filter(s => s.slotRef.length === 1);
    assert.deepEqual(body.map(s => [s.label, s.bars]), [['A1',8],['B1',12],['C',8],['A2',8]]);
    const b = body[1];
    assert.equal(b.template, expected);
    assert.ok(b.directives.every(d => !('fill' in d)));
    const plan = song.sectionPlan!;
    const { firstBar, lastBar } = plan.sections[b.cycleIndex];
    const phrases = plan.phrases.filter(p => p.sectionIndex === b.cycleIndex);
    assert.deepEqual(phrases.map(p => [p.firstBar - firstBar + 1, p.lastBar - firstBar + 1]), [[1,4],[5,8],[9,12]]);
    assert.equal(phrases.at(-1)!.cadence, 'climax');
    assert.equal(plan.sections[b.cycleIndex + 1].firstBar, lastBar + 1);
    // Inspect the unaltered source before connectors, borrowing and anticipation.
    const raw = generateProgression({ ...cfg, harmonyLayer: 'core', harmonyL2Mask: 0, rhythmicDisplacement: false });
    const cells = raw.chords.filter(c => c.cycleIndex === b.cycleIndex);
    assert.deepEqual(cells.map(c => [(c.rootPc - cfg.keyRootPc + 12) % 12, c.durationBeats]),
      buildBaseBlueprints(expected).map(c => [c.relRoot, c.durationBeats]));
  }
});

test('the arranged length filters the role pool before overrides and scoring', () => {
  for (const minor of [false, true]) {
    const slot = minor ? 'jazz_12_minor_blues' : 'jazz_12_bebop_blues';
    const bars = (id: typeof TEMPLATE_ORDER[number]) => TEMPLATE_META[id].bars;
    const regular = getRoleHarmonyPool('jazz', minor, 'B', TEMPLATE_ORDER, bars, 'rondo');
    assert.ok(regular.length && regular.every(id => bars(id) <= 8));
    assert.deepEqual(getRoleHarmonyPool('jazz', minor, 'B', TEMPLATE_ORDER, bars, 'jazz_blues'), [slot]);
    assert.deepEqual(getRoleHarmonyPool('jazz', minor, 'B', TEMPLATE_ORDER, bars, 'cycle_arc'), []);
    const jazz = { ...config, groove: 'jazz' as const, songMinor: minor };
    assert.equal(generateProgression({ ...jazz, songAssembly: 'jazz_blues', templateB: regular[0] }).songPalette!.templateB, slot);
    assert.ok(regular.includes(generateProgression({ ...jazz, songAssembly: 'rondo', templateB: slot }).songPalette!.templateB));
    for (const style of STYLES) if (style !== 'jazz') {
      const song = generateProgression({ ...config, groove: style, songMinor: minor, songAssembly: 'jazz_blues' });
      assert.ok(song.songPalette!.sections.every(s => s.bars <= 8 && bars(s.template) <= 8));
    }
  }
});
test('optional edges derive from the selected palette and retain bar counts and tonic closure', () => {
  for (const [i, introMode] of INTRO_IDS.entries()) for (const outroMode of OUTRO_IDS) {
    const song = generateProgression({ ...config, introMode, outroMode, songMinor: !!(i % 2), harmonyLayer: 'core' });
    const p = song.songPalette!;
    assert.equal(p.intro, introMode); assert.equal(p.outro, outroMode);
    assert.equal(song.totalBars, 40 + (introMode === 'none' ? 0 : introMode === 'dom_hold' ? 2 : 4)
      + (outroMode === 'none' ? 0 : outroMode === 'button' ? 2 : 4));
    assert.equal(song.chords.at(-1)!.rootPc, config.keyRootPc);
    const chords = song.chords.filter(ch => ch.cycleIndex === 0);
    if (introMode === 'vamp_pedal') assert.ok(chords.every(ch => ch.bassPc === config.keyRootPc));
    if (introMode.startsWith('vamp')) {
      const symbols = (b: number) => chords.filter(ch => ch.bar === b).map(ch => ch.symbol);
      assert.deepEqual(symbols(1), symbols(3)); assert.deepEqual(symbols(2), symbols(4));
    }
  }
});
test('buildups land on the following section, while drum masks and manual locks apply to rendered events', () => {
  const heard = new Set<string>(), modes = new Set<string>();
  for (const groove of ['pop', 'rnb', 'jazz', 'boombap', 'pianosong'] as const) for (let seed = 0; seed < 10; seed++) {
    const song = generateProgression({
      ...config, groove, seed, songMinor: !!(seed % 2), introMode: 'half_strip', dynamicArc: seed % 2 ? 'dramatic' : 'progressive',
      harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7, autoSectionArrangement: seed !== 0
    });
    const sections = song.songPalette!.sections;
    let bar = 1;
    for (const [i, sec] of sections.entries()) {
      for (const request of sec.directives) {
        const d = song.arrangementPlan!.bars[bar-1];
        if (d.drum === 'drum_drop') {
          assert.equal(sec.seam, 'buildup');
          const slots = song.arrangementPlan!.slots.filter(s => s.harmony.bar === bar);
          assert.deepEqual(slots.map(s => [s.timing.scoreDuration, s.attackOnce]), [[2,false],[2,true]]);
        } else assert.equal(d.drum, request.drum);
        assert.ok(Object.isFrozen(request) && !('bridgeBar' in request) && request.drum !== 'drum_drop');
        modes.add(d.drum);
        const hits = song.drums.filter(hit => hit.bar === bar);
        if (d.drum === 'tacet') assert.equal(hits.length, 0);
        if (d.drum === 'fill_in') assert.ok(hits.every(h => h.isFill && h.beatInBar >= 2));
        if (d.drum === 'stripped') assert.ok(hits.every(h => h.isFill || h.id.includes('sec-entry') || h.id.includes('strip-kick') || (LIGHT_PIECES as readonly string[]).includes(h.piece)));
        if (d.drum === 'drum_drop') {
          const plan = song.arrangementPlan!, cue = plan.bars[bar - 1];
          const cut = warpBeatByGrooveContract(cue.releaseBeat!, 'HARMONY', plan.contract, false, song.config.tempoBpm);
          assert.ok(hits.every(h => (cue.drumPickupStep && h.beatInBar >= cue.drumPickupStep / 4) ||
            h.startBeat + h.durationBeats <= cut + 1 / 480));
          assert.ok(song.bassNotes.every(n => n.startBeat >= bar * 4 || n.startBeat + n.durationBeats <= cut + 1 / 480));
        }
        bar++;
      }
      if (sec.bridge) {
        heard.add(sec.bridge);
        const last = song.chords.filter(ch => ch.cycleIndex === i).at(-1)!;
        const target = song.chords.find(ch => ch.cycleIndex === i + 1)!;
        const delta = (last.rootPc - target.rootPc + 12) % 12;
        assert.ok(last.chordScaleIntervals);
        assert.ok(({ 属踏板: [7], 降六降七上行: [10], 后门进行: [10], 低音下行: [3, 4], 经过减七: [11], 同根属化: [7], 属和弦推进: [7] } as Record<string, number[]>)[sec.bridge].includes(delta));
      }
    }
    assert.equal(new Set(song.chords.map(ch => ch.compTexture ?? config.auditionTexture)).size > 1, seed !== 0);
  }
  // Cover rarer legal entries with deterministic examples instead of
  // relying on a random transition to visit every recipe in fifty songs.
  for (const seed of [2, 9, 13, 36, 48, 58, 108, 223]) {
    for (const sec of createArrangementPlan(resolveSeedToConfig(seed)).songPalette!.sections) {
      if (sec.bridge) heard.add(sec.bridge);
    }
  }
  assert.deepEqual(heard, new Set(Object.values(BRIDGE_LABELS)));
  assert.equal(modes.size, 6);
});

test('all 20 AFE kits play only the assigned pickup and rest when fills are off', () => {
  for (const groove of ['boombap', 'lofi_halftime', 'jazz', 'jazz_bossa', 'rnb', 'rnb_halftime', 'pop',
    'pop_16th_ballad', 'pianosong', 'pianosong_cinematic'] as const) for (const drumKitVariant of [0, 1] as const) {
      for (const drumFillEnabled of [true, false]) {
        const isPiano = groove.startsWith('pianosong');
        const song = generateProgression({
          ...config, groove, drumKitVariant, drumFillEnabled,
          introMode: 'half_strip', dynamicArc: 'dramatic',
        });
        // Band pickups lock the kick to beat four. A cinematic climb ends before the piano's beat four.
        const entryBar = isPiano ? 12 : 4;
        const pickup = song.drums.filter(h => h.bar === entryBar);
        assert.ok(song.drums.every(h => h.bar >= entryBar));
        assert.ok(pickup.every(h => h.isFill && h.startBeat >= (entryBar - 1) * 4 + 2));
        if (!drumFillEnabled || groove === 'pianosong') assert.deepEqual(pickup, []);
        else if (isPiano) {
          assert.deepEqual(pickup.map(h => h.piece), ['tom_low', 'tom_low']);
          assert.ok(pickup.every(h => h.startBeat + h.durationBeats <= entryBar * 4 - 1));
        } else {
          assert.equal(pickup.filter(h => h.piece === 'kick' && h.beatInBar === 3).length, 1);
        }
      }
    }
});

test('all 5 styles enforce distinct authentic section-arrangement scripts and curated pools', () => {
  // Style intro/outro weight tables stay strictly inside each style's curated UI pools and sum to 100.
  STYLES.forEach((style, si) => {
    assert.equal(INTRO_WEIGHTS[si].reduce((a, b) => a + b, 0), 100);
    assert.equal(OUTRO_WEIGHTS[si].reduce((a, b) => a + b, 0), 100);
    INTRO_IDS.forEach((id, i) => {
      if (INTRO_WEIGHTS[si][i] > 0) assert.ok(STYLE_INTRO_POOLS[style].includes(id), `${style} intro ${id}`);
    });
    OUTRO_IDS.forEach((id, i) => {
      if (OUTRO_WEIGHTS[si][i] > 0) assert.ok(STYLE_OUTRO_POOLS[style].includes(id), `${style} outro ${id}`);
    });
    assert.ok(STYLE_FORM_OPTIONS[style].length >= 2);
  });

  // 1. Lo-Fi: A1 immediately drops into full core boom-bap groove; C performs beat drop; A3 caps warm <= 0.90.
  const lofi = generateProgression({ ...config, groove: 'boombap', songAssembly: 'cycle_arc', introMode: 'vamp_2x', dynamicArc: 'dramatic' });
  const lofiA1 = lofi.songPalette!.sections.find(s => s.label === 'A1')!;
  const lofiC = lofi.songPalette!.sections.find(s => s.label === 'C')!;
  const lofiA3 = lofi.songPalette!.sections.find(s => s.label === 'A3')!;
  assert.ok(lofiA1.directives.every(d => d.drum === 'groove'));
  assert.equal(lofiC.directives[0].drum, 'tacet');
  assert.ok(lofiA3.directives.every(d => d.energy <= 0.90));

  // 2. Jazz: A1 progressive enters full combo swing; dramatic C keeps pulse (no dead tacet); rondo A2 Head Out stays strong.
  const jazzProg = generateProgression({ ...config, groove: 'jazz', songAssembly: 'rondo', introMode: 'last_4', dynamicArc: 'progressive' });
  const jazzDram = generateProgression({ ...config, groove: 'jazz', songAssembly: 'rondo', introMode: 'last_4', dynamicArc: 'dramatic' });
  assert.ok(jazzProg.songPalette!.sections.find(s => s.label === 'A1')!.directives.every(d => d.drum === 'groove'));
  assert.ok(jazzDram.songPalette!.sections.find(s => s.label === 'C')!.directives.every(d => d.drum !== 'tacet'));
  assert.ok(jazzDram.songPalette!.sections.find(s => s.label === 'A2')!.directives.every(d => d.drum === 'drive'));

  // 3. R&B: modern abcb 4-section form works and progressive A1 glides from stripped into groove.
  const rnb = generateProgression({ ...config, groove: 'rnb', songAssembly: 'abcb', introMode: 'dom_hold', dynamicArc: 'progressive' });
  assert.deepEqual(rnb.songPalette!.sections.filter(s => s.slotRef.length === 1).map(s => s.label), ['A1', 'B1', 'C', 'B2']);
  const rnbA1 = rnb.songPalette!.sections.find(s => s.label === 'A1')!;
  assert.equal(rnbA1.directives[0].drum, 'stripped');
  assert.equal(rnbA1.directives[4].drum, 'groove');

  // 4. Piano Song: solo piano intro + solo piano A1 opening + solo piano outro (zero premature drum/bass hits).
  const piano = generateProgression({ ...config, groove: 'pianosong', songAssembly: 'standard', introMode: 'vamp_pedal', outroMode: 'vamp_pedal_fade', dynamicArc: 'dramatic' });
  const pianoIntro = piano.songPalette!.sections[0];
  const pianoA1 = piano.songPalette!.sections.find(s => s.label === 'A1')!;
  const pianoOutro = piano.songPalette!.sections.at(-1)!;
  assert.ok(pianoIntro.directives.every(d => d.drum === 'tacet'));
  assert.equal(pianoIntro.seam, 'gentle');
  assert.ok(pianoA1.directives.slice(0, 7).every(d => d.drum === 'tacet'));
  assert.equal(pianoA1.directives[7].drum, 'fill_in');
  assert.ok(pianoOutro.directives.every(d => d.drum === 'tacet'));
});

test('the button is one held attack, and disabling connectors preserves written seams', () => {
  const song = generateProgression({
    ...config, outroMode: 'button', introMode: 'none',
    harmonyLayer: 'borrowed_connector', harmonyL2Mask: 3
  });
  assert.ok(song.songPalette!.sections.every(s => !s.bridge));
  const downbeat = song.totalBeats - 8;
  const held = song.notes.filter(n => n.startBeat >= downbeat);
  assert.equal(held.length, 4);
  assert.ok(held.every(n => n.startBeat < downbeat + 0.15 && n.durationBeats > 7.5));
  assert.ok(song.pedals.every(p => p.endBeat <= downbeat));
});

test('locked AFE patterns survive solo, fill and band bars', () => {
  const song = generateProgression({
    ...config, groove: 'jazz', autoSectionArrangement: false,
    afePattern: 1020, introMode: 'half_strip', outroMode: 'half_strip', dynamicArc: 'dramatic'
  });
  assert.equal(new Set(song.chords.flatMap(ch => ch.afePatterns ?? [])).size, 1);
});

test('single-template scores retain the four-bar phrase labels across the entire corpus', () => {
  for (const id of TEMPLATE_ORDER) {
    const song = generateProgression({ ...config, songAssembly: 'single', template: id, harmonyLayer: 'core' });
    const labels = [...new Set(song.chords.map(ch => ch.cycleLabel))];
    assert.equal(labels.length, TEMPLATE_META[id].bars / 4);
    assert.ok(labels.every(label => label.startsWith(templatePartRole(id) + ' · ' + TEMPLATE_META[id].title)));
  }
});

test('manual A/B/C harmony pool overrides respect pool membership, preserve RNG isolation, and reuse A in cycle_arc', () => {
  const poolA = getRoleHarmonyPool('pop', false, 'A', TEMPLATE_ORDER, id => TEMPLATE_META[id].bars);
  const poolB = getRoleHarmonyPool('pop', false, 'B', TEMPLATE_ORDER, id => TEMPLATE_META[id].bars);
  const poolC = getRoleHarmonyPool('pop', false, 'C', TEMPLATE_ORDER, id => TEMPLATE_META[id].bars);
  assert.ok(poolA.includes('canon') && poolB.includes('4536251') && poolC.includes('pop_jpop_chromatic_walkdown_8'));

  const base = generateProgression({ ...config, groove: 'pop', songAssembly: 'standard', songMinor: false, seed: 77 });
  const customA = poolA.find(id => id !== base.songPalette!.templateA)!;
  const withA = generateProgression({
    ...config, groove: 'pop', songAssembly: 'standard', songMinor: false, seed: 77,
    templateA: customA,
  });
  assert.equal(withA.songPalette!.templateA, customA);
  // Overriding A must not perturb seeded picks for B, C, intro, outro, or arc.
  assert.equal(withA.songPalette!.templateB, base.songPalette!.templateB);
  assert.equal(withA.songPalette!.templateC, base.songPalette!.templateC);
  assert.equal(withA.songPalette!.intro, base.songPalette!.intro);
  assert.equal(withA.songPalette!.outro, base.songPalette!.outro);
  assert.equal(withA.songPalette!.arc, base.songPalette!.arc);

  // Invalid cross-style/cross-mode override falls back cleanly to seeded pool pick.
  const fallback = generateProgression({
    ...config, groove: 'jazz', songAssembly: 'rondo', songMinor: false, seed: 77,
    templateA: 'canon', templateB: '4536251',
  });
  const jazzA = getRoleHarmonyPool('jazz', false, 'A', TEMPLATE_ORDER, id => TEMPLATE_META[id].bars);
  const jazzB = getRoleHarmonyPool('jazz', false, 'B', TEMPLATE_ORDER, id => TEMPLATE_META[id].bars);
  assert.ok(jazzA.includes(fallback.songPalette!.templateA));
  assert.ok(jazzB.includes(fallback.songPalette!.templateB));

  // cycle_arc has no B section and always reuses templateA even if templateB is specified.
  const lofiA = getRoleHarmonyPool('boombap', false, 'A', TEMPLATE_ORDER, id => TEMPLATE_META[id].bars)[0];
  const lofiB = getRoleHarmonyPool('boombap', false, 'B', TEMPLATE_ORDER, id => TEMPLATE_META[id].bars)[0];
  const cycle = generateProgression({
    ...config, groove: 'boombap', songAssembly: 'cycle_arc', songMinor: false, seed: 77,
    templateA: lofiA, templateB: lofiB,
  });
  assert.equal(cycle.songPalette!.templateA, lofiA);
  assert.equal(cycle.songPalette!.templateB, lofiA);
});

test('first-principles A/B/C arrangement: 10-cell clean C pools, coherent A->B contrast, zero lookalikes, C-primary M2.2/M2.3 & smooth A1->A2', () => {
  // 1. Every (style x major/minor) cell has >= 1 clean (diatonic or tonicize_only) template in A, B, AND C.
  for (const style of STYLES) {
    for (const minor of [false, true]) {
      for (const role of ['A', 'B', 'C'] as const) {
        const pool = getRoleHarmonyPool(style, minor, role, TEMPLATE_ORDER, id => TEMPLATE_META[id].bars);
        assert.ok(pool.length >= 2, `${style}/${minor}/${role} must have >= 2 candidates`);
        assert.ok(
          pool.some(id => classifyTemplateHarmonyTier(id) !== 'parallel_borrow'),
          `${style}/${minor}/${role} must include at least one non-parallel-borrow candidate`
        );
      }
    }
  }

  // 2. Scan 200 seeded songs (40 per style) to enforce coherent A/B/C contrast & M2.2/M2.3 placement invariants.
  const byStyle = Object.fromEntries(STYLES.map(s => [s, [] as number[]])) as Record<(typeof STYLES)[number], number[]>;
  for (let seed = 1000; STYLES.some(s => byStyle[s].length < 40); seed += 37) {
    const cfg = resolveSeedToConfig(seed);
    const st = GROOVE_MODE_META[cfg.groove].bankGroove;
    if (byStyle[st].length < 40) byStyle[st].push(seed);
  }

  let sawBridgeOnlyBorrow = 0;

  for (const style of STYLES) {
    let canContrast = 0;
    let abContrast = 0;
    let abLookalike = 0;

    for (const seed of byStyle[style]) {
      const song = generateProgression(resolveSeedToConfig(seed));
      const pal = song.songPalette!;
      const pA = getTemplateArrangementProfile(pal.templateA);
      const pB = getTemplateArrangementProfile(pal.templateB);

      if (pal.form !== 'cycle_arc') {
        if (pal.form === 'jazz_blues' && pal.isMinor) {
          for (const role of ['A','B'] as const) {
            const ids = getRoleHarmonyPool(style, true, role, TEMPLATE_ORDER, id => TEMPLATE_META[id].bars, pal.form);
            assert.ok(ids.length && ids.every(id => getTemplateArrangementProfile(id).startRoot === 0));
          }
        } else canContrast++;
        if (pA.startRoot !== pB.startRoot) abContrast++;
        if (rootOverlapCount(pA.rootFingerprint, pB.rootFingerprint) >= 3) abLookalike++;
      }

      // First Chorus (B1), Verse 1 (A1), AND Verse 2 (A2) NEVER lose Home Key to M2.2/M2.3; C Bridge ONLY.
      const shifted = pal.sections.filter(s => (s.modalShiftSemitones ?? 0) > 0);
      assert.ok(shifted.length <= 1, `#${seed} M2.2/M2.3 must stay scoped to Bridge C only`);
      for (const sec of shifted) {
        assert.equal(sec.profile, 'C', `#${seed} M2.2/M2.3 must land on C Bridge only (got ${sec.profile})`);
        assert.equal(sec.modalSustainFromPrev, false);
        sawBridgeOnlyBorrow++;
      }

      // A1 -> A2 same-theme continuation never forces a premature buildup seam.
      for (let i = 0; i + 1 < pal.sections.length; i++) {
        if (pal.sections[i].profile === 'A1' && pal.sections[i + 1].profile === 'A2') {
          assert.equal(pal.sections[i].seam, 'gentle', `#${seed} A1 -> A2 continuation must stay gentle`);
        }
      }
    }

    assert.equal(abLookalike, 0, `${style} must produce 0 A/B 4-bar root-fingerprint lookalikes`);
    if (style !== 'boombap') {
      assert.ok(
        abContrast / Math.max(1, canContrast) >= 0.60,
        `${style} A->B starting-gravity contrast must remain healthy (>= 60%, got ${abContrast}/${canContrast})`
      );
    }
  }

  assert.ok(sawBridgeOnlyBorrow > 0, 'M2.2/M2.3 must fire on C Bridge');
});

test('a single A1 shares one body rewrite across M2, M1 and M3, preserving paired cadences', () => {
  const changes = (seed: number) => {
    const song = generateProgression(resolveSeedToConfig(seed));
    assert.equal(song.songPalette!.sections.filter(s => s.slotRef === 'A').length, 1);
    return song.chords.filter(c => c.cycleLabel === 'A1' && c.harmonyStep === 2)
      .map(c => [c.bar, c.step2Module, c.symbol]);
  };
  assert.deepEqual(changes(36), [[3, 'M2_borrow', 'Bbmaj9']]);
  assert.deepEqual(changes(25), [[7, 'M1_tonicize', 'E7(#9,b13)']]);
  assert.deepEqual(changes(31), [[3, 'M2_borrow', 'Ab13']]);
  assert.deepEqual(changes(41), [[7, 'M2_borrow', 'Dbm9'], [8, 'M2_borrow', 'Gb13']]);
});

test('#46 preserves the A1 minor ii–V split across A2 without losing the two-beat split', () => {
  const song = generateProgression(resolveSeedToConfig(46));
  const secondBar = (label: 'A1' | 'A2') => {
    const section = song.chords.filter(c => c.cycleLabel === label);
    return section.filter(c => c.bar === section[0].bar + 1);
  };
  const a1 = secondBar('A1'), a2 = secondBar('A2');
  assert.deepEqual(a1.map(c => c.symbol), ['C#m7(b5)', 'F#7alt']);
  assert.deepEqual(a2.map(c => c.symbol), ['C#m7(b5)', 'F#7alt']);
  for (const bar of [a1, a2]) {
    assert.deepEqual(bar.map(c => [c.timing!.scoreStart % 4, c.timing!.scoreDuration, c.step2Module]),
      [[0, 2, 'M1_tonicize'], [2, 2, 'M1_tonicize']]);
  }
  assert.ok(a2.every(c => c.borrowScope === BorrowScope.None && !c.modalShiftSemitones));
});

test('L1 reprise canvas inheritance, role-locked Comp pools, and destination-aware M3 connectors', () => {
  let pairsA = 0, pairsB = 0, a2a3Pairs = 0;
  let a1Mods = 0, b1Mods = 0, a2Complementary = 0, b2Complementary = 0;
  let bridgePivots = 0, bridgeDim7 = 0, outroConnectors = 0, chorusBridgePairs = 0;

  for (let seed = 1; seed <= 300; seed++) {
    const cfg = resolveSeedToConfig(seed);
    const song = generateProgression(cfg);
    const pal = song.songPalette!;
    const plan = song.arrangementPlan!;
    const secs = pal.sections.map((s, idx) => {
      const chords = song.chords.filter(c => c.cycleIndex === idx);
      const firstBar = chords[0].bar - 1;
      return { s, chords, bars: plan.bars.slice(firstBar, firstBar + s.bars) };
    });

    const bodyMods = (x: typeof secs[0]) => {
      const sb = x.chords[0].bar;
      return x.chords
        .filter(c => c.bar < sb + x.s.bars - 1 && c.step2Module)
        .map(c => `${c.bar - sb}:${Math.round(((c.timing?.scoreStart ?? c.beatStart) % 4) * 2)}:${c.step2Module}:${c.symbol}`);
    };
    const bodyFull = (x: typeof secs[0]) => {
      const sb = x.chords[0].bar;
      return x.chords
        .filter(c => c.bar < sb + x.s.bars - 1)
        .map(c => `${c.bar - sb}:${Math.round(((c.timing?.scoreStart ?? c.beatStart) % 4) * 2)}:${c.symbol}`)
        .join('|');
    };

    const aList = secs.filter(x => x.s.slotRef === 'A');
    if (aList.length >= 2) {
      pairsA++;
      const [a1, a2] = aList;
      const m1 = bodyMods(a1), m2 = bodyMods(a2);
      if (m1.length) a1Mods++;
      if (a2.s.modalShiftSemitones) {
        // M2.3 shifted A2 preserves zero 2nd-order local borrow
        assert.ok(!a2.chords.some(c => c.borrowScope === 1), `#${seed} shifted A2 must not double-borrow`);
      } else {
        const s2 = new Set(m2);
        for (const tok of m1) assert.ok(s2.has(tok), `#${seed} A2 dropped A1 mutation ${tok}`);
        if (bodyFull(a1) !== bodyFull(a2)) a2Complementary++;
      }
      assert.deepEqual(
        [...new Set(a1.bars.map(b => b.comp.pattern))],
        [...new Set(a2.bars.map(b => b.comp.pattern))],
        `#${seed} A1/A2 must share base Comp pattern`
      );
    }
    if (aList.length >= 3) {
      a2a3Pairs++;
      const ref = aList[1].s.modalShiftSemitones ? aList[0] : aList[1];
      assert.equal(bodyFull(aList[2]), bodyFull(ref), `#${seed} A3 must faithfully reprise prior non-shifted A`);
    }

    const bList = secs.filter(x => x.s.slotRef === 'B');
    if (bList.length >= 2) {
      pairsB++;
      const [b1, b2] = bList;
      const m1 = bodyMods(b1), m2 = bodyMods(b2);
      if (m1.length) b1Mods++;
      const s2 = new Set(m2);
      for (const tok of m1) assert.ok(s2.has(tok), `#${seed} B2 dropped B1 mutation ${tok}`);
      if (bodyFull(b1) !== bodyFull(b2)) b2Complementary++;
      assert.deepEqual(
        [...new Set(b1.bars.map(b => b.comp.pattern))],
        [...new Set(b2.bars.map(b => b.comp.pattern))],
        `#${seed} B1/B2 must share base Comp pattern`
      );
    }

    // M3 destination differentiation checks
    const bBridges = secs.filter((x, i) => x.s.bridge && secs[i + 1]?.s.slotRef === 'B').map(x => x.s.bridge!);
    if (bBridges.length >= 2) {
      chorusBridgePairs++;
      assert.notEqual(bBridges[0], bBridges[1], `#${seed} repeated chorus buildup bridges should differentiate`);
    }
    for (let i = 0; i + 1 < secs.length; i++) {
      const lastCh = secs[i].chords.at(-1)!;
      if (secs[i + 1].s.slotRef === 'C' && secs[i].s.seam === 'gentle' && lastCh.harmonyStep === 3) {
        bridgePivots++;
        if (lastCh.qualityId === 'dim7') bridgeDim7++;
      }
      if (secs[i + 1].s.slotRef === 'outro' && lastCh.harmonyStep === 3) {
        outroConnectors++;
        // Outro gentle connectors stay on-beat (no syncopation) and resolve cleanly
        assert.notEqual((lastCh.timing?.scoreStart ?? lastCh.beatStart) % 4, 2.5, `#${seed} outro connector must not syncopate`);
      }
    }

    // Even when autoSectionArrangement is disabled (without manual afePattern), reprises lock Comp per section role
    if (seed <= 60) {
      const manual = generateProgression({ ...cfg, autoSectionArrangement: false });
      const mp = manual.arrangementPlan!;
      const mSecs = manual.songPalette!.sections.map((s, idx) => {
        const ch = manual.chords.filter(c => c.cycleIndex === idx);
        return { s, bars: mp.bars.slice(ch[0].bar - 1, ch[0].bar - 1 + s.bars) };
      });
      for (const slot of ['A', 'B'] as const) {
        const list = mSecs.filter(x => x.s.slotRef === slot);
        if (list.length >= 2) {
          assert.deepEqual(
            [...new Set(list[0].bars.map(b => b.comp.pattern))],
            [...new Set(list[1].bars.map(b => b.comp.pattern))],
            `#${seed} manual mode ${slot} reprise must not redraw Comp pattern`
          );
        }
      }
    }
  }

  assert.ok(pairsA > 150 && pairsB > 100 && a2a3Pairs > 40);
  assert.ok(a1Mods > 40 && b1Mods > 15 && a2Complementary > 50 && b2Complementary > 20);
  // A second chorus with only the previous connector available keeps its score.
  assert.ok(bridgePivots > 0 && bridgeDim7 > 0 && outroConnectors > 0 && chorusBridgePairs > 0);
});
