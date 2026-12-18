import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GNU_C17_HEADER_CODE } from './gnuC17Source';
import { generateProgression, getRoleHarmonyPool, GROOVE_MODES, GROOVE_MODE_META, TEMPLATE_META, TEMPLATE_ORDER } from './harmonyEngine';
import { FORM_IDS, INTRO_IDS, OUTRO_IDS, OUTRO_WEIGHTS } from './sectionArrangement';
import { findSeedMatching, findSeedWithRelaxation, inspectSeedFunnel, isTemplateInPool, resolveSeedToConfig, seedMatchesInvariants } from './seedFunnel';
import { STYLE_BPM_RANGE } from './styleRoller';

test('minor blues exposes playable heads and retains manual bass lines outside the automatic draw', () => {
  const inv = { style: 'jazz', songMinor: true, songForm: 'jazz_blues' } as const;
  const heads = getRoleHarmonyPool('jazz', true, 'A', TEMPLATE_ORDER, id => TEMPLATE_META[id].bars, inv.songForm);
  assert.deepEqual(heads, ['blue_bossa', 'jazz_8_minor_diatonic', 'lofi_8_jazzhop_minor_circle', 'piano_8_minor_chromatic_sigh']);
  for (const templateA of getRoleHarmonyPool('jazz', true, 'A', TEMPLATE_ORDER, id => TEMPLATE_META[id].bars)) {
    const automatic = heads.includes(templateA);
    assert.equal(isTemplateInPool('jazz', true, 'A', templateA, inv.songForm), automatic);
    const seed = findSeedMatching({ ...inv, templateA }, 1);
    assert.equal(seed !== null, automatic, templateA);
    const config = resolveSeedToConfig(seed ?? 75);
    const song = generateProgression({ ...config, ...(automatic ? {} : { templateA }),
      harmonyLayer: 'core', harmonyL2Mask: 0, rhythmicDisplacement: false });
    const head = song.songPalette!.sections.find(s => s.slotRef === 'A')!;
    assert.equal(head.template, templateA);
    assert.equal(song.songPalette!.templateB, 'jazz_12_minor_blues');
    const start = (song.sectionPlan!.sections[head.cycleIndex].firstBar - 1) * 4;
    const downbeats = Array.from({ length: 4 }, (_, i) => start + i * 4);
    const written = downbeats.map(beat => song.chords.find(ch => ch.beatStart === beat)!.bassPc);
    const played = downbeats.map(beat => song.bassNotes.find(n => Math.abs(n.startBeat - beat) < 0.05)!.midi % 12);
    assert.deepEqual(played, written, templateA);
  }
});

test('diagnostic relaxation can release complexity alone, while pinned locks and explicit endings remain authoritative', () => {
  const { style, textureComplexity } = inspectSeedFunnel(1);
  const inv = { style, textureComplexity: textureComplexity === 'simple' ? 'complex' : 'simple' } as const;
  assert.deepEqual(findSeedWithRelaxation(inv, 0, ['style'], 1),
    { seed: 1, effectiveInvariants: { style }, relaxedKeys: ['textureComplexity'] });
  assert.deepEqual(findSeedWithRelaxation(inv, 0, ['style', 'textureComplexity'], 1),
    { seed: null, effectiveInvariants: inv, relaxedKeys: [] });
  for (const weights of OUTRO_WEIGHTS) assert.equal(weights[OUTRO_IDS.indexOf('none')], 0);
  assert.equal(findSeedMatching({ outroMode: 'none' }, 1), null);
  assert.equal(STYLE_BPM_RANGE.pop.max, 120);
  const seed = findSeedMatching({ style: 'pop', tempoBpm: STYLE_BPM_RANGE.pop.max }, 1)!;
  const song = generateProgression({ ...resolveSeedToConfig(seed), outroMode: 'none' });
  assert.equal(song.config.tempoBpm, 120);
  assert.ok(song.songPalette!.sections.every(s => s.slotRef !== 'outro'));
  assert.equal(song.chords.at(-1)!.rootPc, song.config.keyRootPc);
});

// Resolve the native seed with no style override and no manual texture selection.
const matrix = `
#include "harmony_engine.h"
int main(void) {
    SeedConstraints c = default_seed_constraints();
    if (c.simple_texture != -1) return 1;
    for (c.groove = 0; c.groove < GROOVE_FORM_COUNT; ++c.groove)
    for (c.key_root_pc = 0; c.key_root_pc < 12; ++c.key_root_pc)
    for (c.song_minor = 0; c.song_minor < 2; ++c.song_minor)
    for (c.simple_texture = 0; c.simple_texture < 2; ++c.simple_texture) {
        c.style = c.groove / 2;
        uint32_t seed;
        if (!find_seed_matching(UINT32_MAX, &c, 400000u, &seed)) return 2;
        SeedConstraints inverse = c;
        inverse.simple_texture = !c.simple_texture;
        if (seed_matches_constraints(seed, &inverse)) return 3;
        GeneratorOptions o = resolve_seed_options(seed, -1);
        SongPaletteC p = song_palette_options(&o, c.style, c.song_minor, o.song_assembly);
        SeedConstraints deep = c;
        deep.tpl_a = p.tpl_a;
        deep.tpl_b = p.form == SONG_FORM_CYCLE_ARC ? -1 : (int)p.tpl_b;
        deep.tpl_c = p.tpl_c;
        deep.intro_mode = p.intro;
        deep.outro_mode = p.outro;
        if (!seed_has_candidate_palette(&deep)) return 4;
        printf("%u %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d\\n", (unsigned)o.seed,
               (int)o.groove_form, o.key_root_pc, o.song_minor == SONG_MODE_MINOR, o.simple_texture,
               (int)o.tempo_bpm, o.song_assembly, o.drum_kit_variant, o.pop_b_kit_program,
               o.pad_mode, (int)o.bass_mode, o.drums_enabled, p.intro, p.outro, p.arc, p.tpl_a, p.tpl_b, p.tpl_c);
    }
    c = default_seed_constraints();
    c.song_form = SONG_FORM_JAZZ_BLUES;
    c.tpl_a = TPL_JAZZ_8_MODAL_SO_WHAT;
    if (seed_has_candidate_palette(&c)) return 5;
    c.song_form = SONG_FORM_RONDO;
    if (!seed_has_candidate_palette(&c)) return 6;
    c.outro_mode = SP_OUT_NONE - SP_OUT_BUTTON;
    if (seed_has_candidate_palette(&c)) return 7;
    if (clamp_style_bpm(3u, 122) != 120) return 8;
    return 0;
}`;

test('all 480 L1 choices resolve to distinct seeds and round-trip identically in TS and GNU C17', () => {
  const expected: string[] = [];
  const seeds = new Set<number>();
  for (const [index, groove] of GROOVE_MODES.entries()) {
    const style = GROOVE_MODE_META[groove].bankGroove;
    for (let keyRootPc = 0; keyRootPc < 12; keyRootPc++)
    for (const songMinor of [false, true])
    for (const textureComplexity of ['complex', 'simple'] as const) {
      const constraints = { style, groove, keyRootPc, songMinor, textureComplexity };
      const seed = findSeedMatching(constraints, 0xffffffff);
      assert.ok(seed !== null, JSON.stringify(constraints));
      seeds.add(seed);
      assert.ok(seedMatchesInvariants(seed, constraints));
      assert.ok(!seedMatchesInvariants(seed, {
        ...constraints, textureComplexity: textureComplexity === 'simple' ? 'complex' : 'simple',
      }));
      const snap = inspectSeedFunnel(seed);
      const config = resolveSeedToConfig(seed);
      assert.equal(snap.style, style);
      for (const key of ['groove', 'keyRootPc', 'songMinor', 'textureComplexity'] as const) {
        assert.equal(snap[key], constraints[key]);
        assert.equal(config[key], constraints[key]);
      }
      assert.equal(config.bassMode, style === 'pianosong' ? 'auto' : 'on');
      assert.equal(config.drumsEnabled, true);
      expected.push([seed, index, keyRootPc, +songMinor, +(textureComplexity === 'simple'),
        snap.tempoBpm, FORM_IDS.indexOf(snap.songForm) + 2, snap.drumKitVariant, snap.popBKitProgram,
        snap.padAssigned ? 1 : 2, +(config.bassMode === 'on'), +config.drumsEnabled,
        INTRO_IDS.indexOf(snap.introMode), OUTRO_IDS.indexOf(snap.outroMode), +(snap.dynamicArc === 'dramatic'),
        TEMPLATE_ORDER.indexOf(snap.templateA), TEMPLATE_ORDER.indexOf(snap.templateB), TEMPLATE_ORDER.indexOf(snap.templateC),
      ].join(' '));
    }
  }
  assert.equal(seeds.size, 480);
  const dir = mkdtempSync(join(tmpdir(), 'seed-grid-'));
  try {
    writeFileSync(join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    const bin = join(dir, 'grid');
    execFileSync('cc', ['-std=gnu17', '-O1', '-Wall', '-Wextra', '-Werror', '-I', dir,
      '-x', 'c', '-', '-lm', '-o', bin], { input: matrix });
    const actual = execFileSync(bin, { encoding: 'utf8' }).trim().split('\n');
    assert.equal(actual.length, expected.length);
    expected.forEach((row, i) => assert.equal(actual[i], row, 'L1 combination ' + i));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
