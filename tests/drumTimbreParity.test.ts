import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { AFE_DRUM_KITS, getGrooveDrumKit } from '../src/engine/corpus100';
import { GNU_C17_HEADER_CODE } from '../src/engine/gnuC17Source';
import { generateProgression } from '../src/engine/harmonyEngine';
import { DRUM_GM_NOTE, MIDI_PPQN } from '../src/engine/midiNotes';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';

// Different drum pieces may share a MIDI key. Verify their actual identities,
// even on fills where the old native table used the row's default kit.
const probe = `#include "harmony_engine.h"
static const char *const names[] = {
    ${Object.keys(DRUM_GM_NOTE).map(k => `[DRUM_${k.toUpperCase()}] = "${k}"`).join(', ')}
};
int main(void) {
    unsigned seed, override;
    while (scanf("%u %u", &seed, &override) == 2) {
        GeneratorOptions o = resolve_seed_options(seed, -1);
        o.drum_program_plus_one = override;
        MasterClockBus clock = init_master_clock_bus(o.tempo_bpm, arrangement_contract(&o));
        ATTR_CLEANUP(chord_array_free) ChordArray score = {0};
        ATTR_CLEANUP(drum_array_free) DrumArray drums = {0};
        if (!build_and_mutate_progression(&o, &score)) return 1;
        double beats = 0;
        for (size_t i = 0; i < score.count; ++i) beats += score.items[i].duration_beats;
        if (!render_drum_score(&score, (int)ceil(beats / 4), &o, &clock, &drums)) return 2;
        printf("%u", drum_program(&o));
        for (size_t i = 0; i < drums.count; ++i) {
            const DrumEvent d = drums.items[i];
            printf(" %ld:%ld:%s:%d:%d", lround(d.start_beat * 480),
                lround((d.start_beat + d.duration_beats) * 480), names[d.piece], d.velocity, d.is_fill);
        }
        puts("");
    }
    return 0;
}`;

test('GNU C17 renders every drum row with the L1b kit, including cross-family overrides', { timeout: 30000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'drum-timbre-'));
  try {
    const file = join(dir, 'probe.c'), bin = join(dir, 'probe');
    writeFileSync(join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    writeFileSync(file, probe);
    execFileSync('cc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', file, '-o', bin, '-lm']);
    const seeds = new Map<number, number>();
    for (let seed = 1; seed <= 512 && seeds.size < AFE_DRUM_KITS.length; ++seed) {
      const cfg = resolveSeedToConfig(seed);
      const id = getGrooveDrumKit(cfg.groove, cfg.drumKitVariant).id;
      if (cfg.textureComplexity === 'complex' && !seeds.has(id)) seeds.set(id, seed);
    }
    assert.equal(seeds.size, AFE_DRUM_KITS.length);
    const takes = [...seeds.values()].flatMap(seed =>
      [undefined, 0, 16, 24, 25, 32, 40].map(drumProgram => ({seed, drumProgram})));
    takes.push({seed: 2, drumProgram: 40}); // Sparse Pop, previously snare/toms instead of brush strokes.
    const input = takes.map(t => `${t.seed} ${(t.drumProgram ?? -1) + 1}\n`).join('');
    const output = execFileSync(bin, [], { input, encoding: 'utf8', maxBuffer: 4 << 20 }).trim().split('\n');
    assert.equal(output.length, takes.length);
    const tick = (beat: number) => Math.round(beat * MIDI_PPQN);
    for (const [i, {seed, drumProgram}] of takes.entries()) {
      const song = generateProgression({ ...resolveSeedToConfig(seed), drumProgram });
      const [pc, ...notes] = output[i].split(' ');
      const label = `seed ${seed}, kit ${drumProgram ?? 'default'}`;
      assert.equal(Number(pc), song.drumProgram, label);
      const expected = song.drums.map(d => [tick(d.startBeat), tick(d.startBeat + d.durationBeats),
        d.piece, d.velocity, Number(!!d.isFill)].join(':'));
      assert.deepEqual(notes.sort(), expected.sort(), label);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
