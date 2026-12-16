import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBaseBlueprints,
  classifyTemplateHarmonyTier,
  generateProgression,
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
import type { GeneratorConfig } from './types';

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
    assert.deepEqual(b.directives.flatMap((d, i) => d.fill ? [i + 1] : []), [4,8,12]);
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
      for (const d of sec.directives) {
        modes.add(d.drum);
        const hits = song.drums.filter(hit => hit.bar === bar);
        if (d.drum === 'tacet') assert.equal(hits.length, 0);
        if (d.drum === 'fill_in') assert.ok(hits.every(h => h.isFill && h.beatInBar >= 2));
        if (d.drum === 'stripped') assert.ok(hits.every(h => h.isFill || h.id.includes('sec-entry') || h.id.includes('strip-kick') || (LIGHT_PIECES as readonly string[]).includes(h.piece)));
        if (d.drum === 'drum_drop') {
          // Beat-3 Ensemble Stop Hit cuts cleanly by Beat 2.85, leaving air before optional 4& pickup (>= 3.5)
          assert.ok(hits.every(h => h.beatInBar >= 3.45 || h.beatInBar + h.durationBeats <= 2.86));
          assert.ok(song.bassNotes.every(n => n.startBeat >= bar * 4 || n.startBeat + n.durationBeats <= bar * 4 - 1.25 + 0.001));
        }
        bar++;
      }
      if (sec.bridge) {
        heard.add(sec.bridge);
        const last = song.chords.filter(ch => ch.cycleIndex === i).at(-1)!;
        const target = song.chords.find(ch => ch.cycleIndex === i + 1)!;
        const delta = (last.rootPc - target.rootPc + 12) % 12;
        assert.ok(last.chordScaleIntervals);
        assert.ok(({ 属踏板: [7], 降六降七上行: [10], 后门进行: [10], 小四级回落: [5], 经过减七: [11], 半音滑入: [1], 属和弦推进: [7] } as Record<string, number[]>)[sec.bridge].includes(delta));
      }
    }
    assert.equal(new Set(song.chords.map(ch => ch.compTexture ?? config.auditionTexture)).size > 1, seed !== 0);
  }
  assert.equal(heard.size, Object.keys(BRIDGE_LABELS).length);
  assert.equal(modes.size, 6);
});

test('all 20 AFE kits honor late fill-in entry or solo piano negative space, and keep resting when fills are off', () => {
  for (const groove of ['boombap', 'lofi_halftime', 'jazz', 'jazz_bossa', 'rnb', 'rnb_halftime', 'pop',
    'pop_16th_ballad', 'pianosong', 'pianosong_cinematic'] as const) for (const drumKitVariant of [0, 1] as const) {
      for (const drumFillEnabled of [true, false]) {
        const isPiano = groove.startsWith('pianosong');
        const song = generateProgression({
          ...config, groove, drumKitVariant, drumFillEnabled,
          introMode: 'half_strip', dynamicArc: 'dramatic',
        });
        // Band styles enter from silence on intro bar 4; Piano Song reserves fill_in bar 12 for solo piano negative space.
        const entryBar = isPiano ? 12 : 4;
        const pickup = song.drums.filter(h => h.bar === entryBar);
        assert.equal(pickup.length > 0, !isPiano && drumFillEnabled, `${groove} v${drumKitVariant} fill=${drumFillEnabled}`);
        assert.ok(pickup.every(h => h.isFill && h.startBeat >= (entryBar - 1) * 4 + 2));
        assert.ok(song.drums.every(h => h.bar >= (isPiano ? 13 : entryBar)));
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
    OUTRO_IDS.slice(0, 6).forEach((id, i) => {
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
  let sawA2ToCSustain = 0;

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
        // Count starting-root contrast only where the corpus makes it possible.
        // All Jazz minor heads and the single minor blues start on i. The
        // four-bar fingerprint gate still applies to every pair, including these.
        if (pal.form === 'jazz_blues' && pal.isMinor) {
          for (const role of ['A','B'] as const) {
            const ids = getRoleHarmonyPool(style, true, role, TEMPLATE_ORDER, id => TEMPLATE_META[id].bars, pal.form);
            assert.ok(ids.length && ids.every(id => getTemplateArrangementProfile(id).startRoot === 0));
          }
        } else canContrast++;
        if (pal.form === 'jazz_blues' && !pal.isMinor) assert.notEqual(pA.startRoot, pB.startRoot);
        if (pA.startRoot !== pB.startRoot) abContrast++;
        if (rootOverlapCount(pA.rootFingerprint, pB.rootFingerprint) >= 3) abLookalike++;
      }

      // First Chorus (B1) and Verse 1 (A1) NEVER lose Home Key to M2.2/M2.3; C is M2.2/M2.3 home (+ optional A2->C sustain).
      const shifted = pal.sections.filter(s => (s.modalShiftSemitones ?? 0) > 0);
      for (const sec of shifted) {
        assert.notEqual(sec.profile, 'A1', `#${seed} A1 must never M2.2/M2.3 shift`);
        assert.notEqual(sec.profile, 'B1', `#${seed} B1 first chorus must anchor Home Key (never M2.2/M2.3 shift)`);
      }
      if (shifted.length === 1) {
        assert.equal(shifted[0].profile, 'C', `#${seed} single-section M2.2/M2.3 must land on C Bridge`);
        sawBridgeOnlyBorrow++;
      } else if (shifted.length === 2) {
        assert.equal(shifted[0].profile, 'A2', `#${seed} 2-part M2.3 arc must start on A2`);
        assert.equal(shifted[1].profile, 'C', `#${seed} 2-part M2.3 arc must sustain into C`);
        assert.equal(shifted[1].modalSustainFromPrev, true);
        sawA2ToCSustain++;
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
        abContrast / Math.max(1, canContrast) >= 0.9,
        `${style} A->B starting-gravity contrast must be >= 90% where possible (got ${abContrast}/${canContrast})`
      );
    }
  }

  assert.ok(sawBridgeOnlyBorrow > 0, 'M2.2/M2.3 must fire on C Bridge');
  assert.ok(sawA2ToCSustain > 0, 'M2.2/M2.3 must exercise A2 -> C 2-part cinematic sustain');
});
