import assert from 'node:assert/strict';
import test from 'node:test';
import { afeScaleMaskByName } from '../src/engine/kb/afeKb';
import { H44_IDS } from '../src/engine/h44Catalog';
import {
  buildBaseBlueprints,
  createArrangementPlan,
  generateProgression,
  GROOVE_MODE_META,
  TEMPLATE_META,
  TEMPLATE_ORDER,
} from '../src/engine/harmonyEngine';
import { STYLES } from '../src/engine/sectionArrangement';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { getRoleHarmonyPool } from '../src/engine/songAssembler';
import { isMinorTemplate } from '../src/engine/songForms';
import { activeEnvLayer, validateAuthoredTemplateTonalTags } from '../src/engine/tonalContext';
import { BorrowScope, type GrooveModeId, type TemplateId } from '../src/engine/types';

function popcount12(mask: number): number {
  let x = mask & 0xfff;
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

const SCALE_LYDIAN_DOM = afeScaleMaskByName('Lydian Dominant');
const SCALE_ALTERED = afeScaleMaskByName('Altered');
const STEPWISE_BASS_TEMPLATES = new Set<TemplateId>([
  'canon',
  'pop_jpop_chromatic_walkdown_8',
  'jazz_8_minor_line_cliche',
  'piano_8_ascending_bass',
  'piano_8_minor_line_bass',
  'pop_8_minor_velvet_verse',
  'rnb_8_minor_velvet_bridge',
  'pop_8_minor_hotel_descent',
  'jazz_8_minor_iv_line_cliche',
  'rnb_8_minor_lament_walk',
  'pop_8_minor_stairway_epic',
]);

test('V4 corpus: 105 progressions, 0 authored tag errors, 0 short fallback scales, and fair B-pool distribution', () => {
  assert.equal(TEMPLATE_ORDER.length, 105);
  assert.equal(H44_IDS.length, 41);

  const requiredClassics: TemplateId[] = [
    'lofi_short_four_cell_4',
    'lofi_minor_iv_sigh_8',
    'pop_8_creep_sigh',
    'pop_8_marunouchi_citypop',
    'pop_8_komuro_6451',
    'pop_8_minor_velvet_verse',
    'pop_8_dorian_rock_minor',
    'lofi_8_nujabes_2536',
    'lofi_8_jazzhop_minor_circle',
    'lofi_4_dilla_slide',
    'rnb_8_gospel_736',
    'rnb_8_minor_velvet_bridge',
    'jazz_8_misty_standard',
    'jazz_8_lady_bird_bridge',
    'jazz_8_diatonic_bridge',
    'piano_8_ghibli_lydian',
    'piano_8_chromatic_mediant',
    'piano_8_neapolitan_minor',
    'piano_8_minor_chromatic_sigh',
    'pop_8_minor_hotel_descent',
    'jazz_8_minor_valentine_cliche',
    'jazz_8_minor_iv_line_cliche',
    'rnb_8_minor_lament_walk',
    'pop_8_minor_stairway_epic',
  ];
  for (const id of requiredClassics) {
    assert.ok(TEMPLATE_ORDER.includes(id), `missing classic progression ${id}`);
  }

  // Zero authored tonal tag gate errors
  const tagErrors = validateAuthoredTemplateTonalTags(
    TEMPLATE_ORDER,
    id => buildBaseBlueprints(id, 0),
    isMinorTemplate
  );
  assert.deepEqual(tagErrors, []);

  // Zero fallback/short chord scales (< 7 pitch classes) across all 99 templates
  const baseCfg = resolveSeedToConfig(1);
  for (const template of TEMPLATE_ORDER) {
    const plan = createArrangementPlan({
      ...baseCfg,
      template,
      keyRootPc: 0,
      songAssembly: 'single',
      harmonyL2Mask: 0,
      secondaryDominantProb: 0,
      modalInterchangeProb: 0,
    });
    for (const [i, slot] of plan.slots.entries()) {
      const mask = slot.harmony.chordScaleIntervals ?? 0;
      assert.ok(
        popcount12(mask) >= 7,
        `${template} slot ${i} (${slot.harmony.symbol}) fell back to short chord scale (${popcount12(mask)} pcs)`
      );
    }
  }

  // Non-empty pools across all 5 styles x Major/Minor x A/B/C
  for (const style of STYLES) {
    for (const minor of [false, true]) {
      for (const role of ['A', 'B', 'C'] as const) {
        const pool = getRoleHarmonyPool(style, minor, role, TEMPLATE_ORDER, id => TEMPLATE_META[id].bars);
        assert.ok(pool.length >= 2, `${style}/${minor ? 'min' : 'maj'}/${role} pool too small (${pool.length})`);
      }
    }
  }

  // Pool fairness across 1,000 seeds: no B pool (outside single-template jazz_blues) monopolized > 45%
  const bCounts = new Map<string, Map<string, number>>();
  for (let seed = 1; seed <= 1000; seed++) {
    const cfg = resolveSeedToConfig(seed);
    const plan = createArrangementPlan(cfg);
    const pal = plan.songPalette!;
    if (pal.form === 'cycle_arc' || pal.form === 'jazz_blues') continue;
    const key = `${pal.style}_${pal.isMinor ? 'min' : 'maj'}`;
    let m = bCounts.get(key);
    if (!m) {
      m = new Map();
      bCounts.set(key, m);
    }
    m.set(pal.templateB, (m.get(pal.templateB) ?? 0) + 1);
  }
  for (const [cell, counts] of bCounts) {
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    if (total < 20) continue;
    const maxShare = Math.max(...counts.values()) / total;
    const cap = cell === 'jazz_min' ? 0.75 : 0.45;
    assert.ok(maxShare <= cap, `${cell} B-pool monopolized (${(maxShare * 100).toFixed(1)}% > ${(cap * 100).toFixed(0)}%)`);
  }
});

test('V4 1A/3A musicality invariants across 600 seeded songs (M2 domain & local borrow, M1 style identity & voice leading)', () => {
  const validMajShifts = new Set([3, 5, 8]);
  const validMinShifts = new Set([5, 9, 2]);

  let bridgeShiftCount = 0;
  let lofiBackdoorCount = 0;
  let lofiM1Count = 0;
  let rnbMinorM1AltCount = 0;
  let jazzSubVCount = 0;
  let popMajM1Total = 0;
  let popMajM1Vvi = 0;
  const popMajLocalKinds = new Set<string>();
  let jazzMinDorianIv = 0;

  for (let seed = 1; seed <= 600; seed++) {
    const cfg = resolveSeedToConfig(seed);
    const style = GROOVE_MODE_META[cfg.groove].bankGroove;
    const isMinor = !!cfg.songMinor;
    const plan = createArrangementPlan(cfg);
    const pal = plan.songPalette!;
    const slots = plan.slots;

    // Compare on written beats: a valid final tag alone cannot detect an erased ii.
    const original = createArrangementPlan({ ...cfg, harmonyL2Mask: 0 });
    for (const { harmony: source, timing } of original.slots) {
      const role = source.tonalContext!.departure?.role;
      if (!role) continue;
      const actual = slots.find(s => s.timing.scoreStart === timing.scoreStart)?.harmony;
      assert.ok(actual, `#${seed} lost ${role} at beat ${timing.scoreStart}`);
      assert.equal(actual.rootPc, (source.rootPc + (actual.modalShiftSemitones ?? 0)) % 12);
      assert.equal(actual.qualityId, source.qualityId, `#${seed} rewrote ${role} in bar ${source.bar}`);
    }

    // 1A: M2.2/M2.3 domain shifting — Bridge C only, authentic shift sets, stepwise-bass keepBar1 protection
    const shiftedSecs = pal.sections.filter(s => (s.modalShiftSemitones ?? 0) > 0);
    assert.ok(shiftedSecs.length <= 1, `#${seed} shifted ${shiftedSecs.length} sections (must be <= 1, Bridge C only)`);
    for (const sec of shiftedSecs) {
      bridgeShiftCount++;
      assert.equal(sec.profile, 'C', `#${seed} shifted non-Bridge section ${sec.profile}`);
      assert.equal(sec.modalSustainFromPrev, false, `#${seed} must not sustain shift across sections`);
      const sh = sec.modalShiftSemitones!;
      if (!isMinor) {
        assert.ok(validMajShifts.has(sh), `#${seed} invalid major shift +${sh}`);
      } else {
        assert.ok(validMinShifts.has(sh), `#${seed} invalid minor shift +${sh}`);
        if (sh === 2) assert.equal(style, 'jazz', `#${seed} minor +2 shift must be Jazz-only`);
      }
      if (STEPWISE_BASS_TEMPLATES.has(sec.template)) {
        const secSlots = slots.filter(s => s.harmony.cycleIndex === sec.cycleIndex);
        if (!sec.modalPhraseStart) {
          assert.equal(
            secSlots[0].harmony.modalShiftSemitones,
            sh,
            `#${seed} stepwise-bass bridge ${sec.template} must not break bassline with keepBar1Tonic`
          );
        }
      }
    }

    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const ch = s.harmony;
      const next = slots[i + 1]?.harmony;

      if (ch.step2Module === 'M1_tonicize') {
        // 3A: Lo-Fi NEVER emits fake sus4 dominants; uses warm dom7_b13 / dom9
        if (style === 'boombap') {
          lofiM1Count++;
          assert.notEqual(ch.qualityId, 'dom7sus4', `#${seed} Lo-Fi M1 must not emit fake dom7sus4`);
          assert.notEqual(ch.qualityId, 'dom9sus4', `#${seed} Lo-Fi M1 must not emit fake dom9sus4`);
        }

        // Non-Jazz/R&B NEVER emit 2.5+1.5 M1 syncopation
        if (style === 'boombap' || style === 'pop' || style === 'pianosong') {
          assert.notEqual(
            s.timing.scoreDuration,
            1.5,
            `#${seed} ${style} M1 must not emit 2.5+1.5 syncopation (${ch.symbol})`
          );
        }

        // R&B minor targets use dom7_alt (Altered), NEVER dom7_sh9 (HW_DIM clash)
        if (style === 'rnb' && ch.appliedTargetMinor && ch.category === 'secondary_dominant') {
          assert.notEqual(ch.qualityId, 'dom7_sh9', `#${seed} R&B minor M1 must not use dom7_sh9`);
          if (ch.qualityId === 'dom7_alt') {
            rnbMinorM1AltCount++;
            assert.equal(ch.chordScaleIntervals, SCALE_ALTERED);
          }
        }

        // Jazz subV7 uses Lydian Dominant (dom13_sh11 / dom9_sh11), NEVER h44_alt
        if (style === 'jazz' && ch.roman === 'subV7') {
          jazzSubVCount++;
          assert.notEqual(ch.qualityId, 'h44_alt', `#${seed} Jazz subV7 must not use h44_alt`);
          assert.equal(ch.chordScaleIntervals, SCALE_LYDIAN_DOM);
        }

        // PianoSong NEVER puts 1st-inv M1 into a thirdless sus4 target
        if (style === 'pianosong' && ch.roman.includes('(1转)') && next) {
          const nextIsSus = !next.intervals.some(iv => iv % 12 === 3 || iv % 12 === 4);
          assert.ok(!nextIsSus, `#${seed} PianoSong 1st-inv M1 ${ch.symbol} must not target sus4 ${next.symbol}`);
        }

        // Zero home-dominant mislabeling: V/I in major or V/i in minor
        if (!isMinor) {
          assert.notEqual(ch.roman, 'V/I', `#${seed} major home dominant mislabeled V/I (${ch.symbol})`);
        } else {
          assert.notEqual(ch.roman, 'V/i', `#${seed} minor home dominant mislabeled V/i (${ch.symbol})`);
        }

        // Track Pop Major M1 target distribution
        if (style === 'pop' && !isMinor && ch.category === 'secondary_dominant') {
          popMajM1Total++;
          if (ch.roman.startsWith('V/vi')) popMajM1Vvi++;
        }
      }

      // A Dorian passage already supplies IV13. It needs no second local borrow.
      if (style === 'jazz' && isMinor && ch.roman.startsWith('IV13')) {
        const ctx = ch.tonalContext!;
        const env = activeEnvLayer(ctx);
        assert.equal(ch.rootPc, (env.tonicPc + 5) % 12);
        assert.ok(env.mode === 'dorian' || (ctx.localBorrow && ch.borrowedFrom === 'dorian IV'));
        jazzMinDorianIv++;
      }
      if (ch.borrowScope === BorrowScope.Local && ch.step2Module === 'M2_borrow') {
        if (style === 'boombap' && !isMinor && ch.borrowedSource === 'backdoor_dominant') {
          lofiBackdoorCount++;
        }
        if (style === 'pop' && !isMinor) {
          popMajLocalKinds.add(ch.roman);
        }
        if (style === 'rnb' && isMinor) {
          assert.notEqual(ch.roman, 'bVImaj9#11', `#${seed} R&B minor must not emit fake bVImaj9#11`);
        }
      }
    }
  }

  assert.ok(bridgeShiftCount > 20, `expected bridge domain shifts > 20, got ${bridgeShiftCount}`);
  assert.ok(lofiM1Count > 20, `expected Lo-Fi M1 chords > 20, got ${lofiM1Count}`);
  assert.ok(lofiBackdoorCount > 5, `expected Lo-Fi 2-bar backdoors > 5, got ${lofiBackdoorCount}`);
  assert.ok(rnbMinorM1AltCount > 10, `expected R&B minor dom7_alt > 10, got ${rnbMinorM1AltCount}`);
  assert.ok(jazzSubVCount > 5, `expected Jazz Lydian Dominant subV7 > 5, got ${jazzSubVCount}`);
  assert.ok(popMajM1Total >= 20 && popMajM1Vvi / popMajM1Total < 0.50,
    `Pop Major M1 V/vi share must stay balanced (< 50%, got ${popMajM1Vvi}/${popMajM1Total})`);
  assert.ok(popMajLocalKinds.size >= 2, `Pop Major M2.1 should emit >= 2 borrow idioms (got ${[...popMajLocalKinds].join(',')})`);
  assert.ok(jazzMinDorianIv > 0, 'Jazz minor songs should include Dorian IV13');
});

test('Jazz minor can borrow Dorian IV13 on a free iv while preserving the same root as ii of III', () => {
  const cfg = resolveSeedToConfig(51);
  assert.equal(GROOVE_MODE_META[cfg.groove].bankGroove, 'jazz');
  const { slots } = createArrangementPlan({ ...cfg, songAssembly: 'single', template: 'rnb_min_neo_soul_8' });
  const ii = slots.find(s => s.harmony.bar === 2)!.harmony;
  const iv = slots.find(s => s.harmony.bar === 6)!.harmony;
  assert.equal(ii.rootPc, iv.rootPc);
  assert.equal(ii.tonalContext!.departure?.role, 'prep_ii');
  assert.equal(ii.tonalContext!.localBorrow, false);
  assert.equal(iv.step2Module, 'M2_borrow');
  assert.equal(iv.borrowScope, BorrowScope.Local);
  assert.equal(iv.roman, 'IV13 (Dorian)');
  assert.equal(iv.tonalContext!.localBorrow, true);
});

test('V4 5-style showcase on 4536251 produces 5 distinct, textbook-idiomatic harmonic identities', () => {
  const styles: GrooveModeId[] = ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'];
  const seqs = new Map<GrooveModeId, string[]>();
  for (const groove of styles) {
    const res = generateProgression({
      template: '4536251',
      groove,
      auditionTexture: 'groove_comp',
      keyRootPc: 0,
      tempoBpm: 90,
      secondaryDominantProb: 0.3,
      modalInterchangeProb: 0.3,
      rhythmicDisplacement: false,
      drumsEnabled: false,
      drumFillEnabled: false,
      bassMode: 'on',
      padEnabled: false,
      harmonyLayer: 'borrowed_connector',
      harmonyL2Mask: 7,
      seed: 202604,
    });
    seqs.set(groove, res.chords.map(c => c.symbol));
  }
  assert.equal(new Set([...seqs.values()].map(s => s.join('|'))).size, 5);
  assert.deepEqual(seqs.get('boombap'), ['Fmaj9', 'G(add9)/F', 'E7(b13)', 'Am9', 'Fm9', 'Bb13', 'Cmaj9', 'Cmaj9/E', 'C9']);
  assert.deepEqual(seqs.get('jazz'), ['Fmaj9', 'G(add9)/F', 'Em7', 'Am9', 'F#13(#11)', 'Fm9', 'Bb9(#11)', 'Cmaj9', 'Cmaj9/E', 'C13']);
  assert.deepEqual(seqs.get('rnb'), ['Fmaj9', 'G(add9)/F', 'Em7', 'Am9', 'F#9(#11)', 'Fm9', 'Bb13', 'Cmaj9', 'Cmaj9/E', 'C13']);
  assert.deepEqual(seqs.get('pop'), ['Fmaj9', 'G(add9)/F', 'E7', 'Am9', 'Abmaj9', 'Bbadd9', 'Cmaj9', 'Cmaj9/E', 'C7/E']);
  assert.deepEqual(seqs.get('pianosong'), ['Fmaj9', 'G(add9)/F', 'E7', 'Am9', 'Dm7(b5)', 'G7(b9)', 'Cmaj9', 'Cmaj9/E', 'C7/E']);
});

test('romantic minor Plan 2 (piano_8_minor_chromatic_sigh) renders lush diatonic voicings in solo and cinematic piano', () => {
  const baseCfg = resolveSeedToConfig(4);
  const key = 7; // G minor
  const aeolianMask = afeScaleMaskByName('Aeolian');
  for (const groove of ['pianosong', 'pianosong_cinematic'] as const) {
    const song = generateProgression({
      ...baseCfg,
      songAssembly: 'single',
      template: 'piano_8_minor_chromatic_sigh',
      keyRootPc: key,
      groove,
      harmonyL2Mask: 0,
    });
    assert.equal(song.chords.length, 8);
    assert.deepEqual(
      song.chords.map(c => c.roman),
      ['im9', 'bVImaj9', 'bIIIadd9', 'bVIIadd9', 'ivm9', 'bVImaj7#11', 'im9/5', 'V7sus4']
    );
    for (const ch of song.chords) {
      const barNotes = song.notes.filter(
        n => n.startBeat >= ch.beatStart - 0.01 && n.startBeat < ch.beatStart + ch.durationBeats - 0.01
      );
      assert.ok(barNotes.length > 0, `${groove} bar ${ch.bar} must render Comp notes`);
      // Every played Comp pitch must stay inside the home Aeolian diatonic palette (no spooky raised-7th/bvi clashes)
      for (const n of barNotes) {
        const rel = (n.midi - key + 120) % 12;
        assert.ok((aeolianMask & (1 << rel)) !== 0, `${groove} bar ${ch.bar} note ${n.midi} left diatonic Aeolian`);
      }
      // Bar 6 (bVImaj7#11) must sound the dreamy #11 (scale degree 2 = A in G minor)
      if (ch.bar === 6) {
        assert.ok(
          barNotes.some(n => (n.midi - key + 120) % 12 === 2),
          `${groove} bar 6 bVImaj7#11 must voice its #11 color tone`
        );
      }
      // Bars 7-8 (im9/5 -> V7sus4) must ground the 5th pedal in the lowest voice (LH or Bass)
      if (ch.bar === 7 || ch.bar === 8) {
        const bassBar = song.bassNotes.filter(
          n => n.startBeat >= ch.beatStart - 0.01 && n.startBeat < ch.beatStart + ch.durationBeats - 0.01
        );
        const lowest = [...barNotes, ...bassBar].sort((a, b) => a.midi - b.midi)[0];
        assert.equal((lowest.midi - key + 120) % 12, 7, `${groove} bar ${ch.bar} must anchor 5th pedal`);
      }
    }
  }
});
