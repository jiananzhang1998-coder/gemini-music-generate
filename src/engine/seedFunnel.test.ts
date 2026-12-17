import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GNU_C17_HEADER_CODE } from './gnuC17Source';
import { GROOVE_MODES, GROOVE_MODE_META } from './harmonyEngine';
import { FORM_IDS, INTRO_IDS, OUTRO_IDS } from './sectionArrangement';
import { findSeedMatching, inspectSeedFunnel, resolveSeedToConfig, seedMatchesInvariants } from './seedFunnel';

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
        printf("%u %d %d %d %d %d %d %d %d %d %d %d %d %d %d\\n", (unsigned)o.seed,
               (int)o.groove_form, o.key_root_pc, o.song_minor == SONG_MODE_MINOR, o.simple_texture,
               (int)o.tempo_bpm, o.song_assembly, o.drum_kit_variant, o.pop_b_kit_program,
               o.pad_mode, (int)o.bass_mode, o.drums_enabled, p.intro, p.outro, p.arc);
    }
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
