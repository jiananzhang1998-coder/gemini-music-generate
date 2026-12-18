import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GNU_C17_HEADER_CODE } from './gnuC17Source';
import { createArrangementPlan, generateArrangementScore, GROOVE_MODES, TEMPLATE_ORDER } from './harmonyEngine';
import { closeNoteGates, MIDI_PPQN } from './midiNotes';
import { resolveSeedToConfig } from './seedFunnel';

// Erase performed times before each downstream part reads the preceding ones.
// Every note, including PAD ties and release leads, must still match L2 in TS.
const fixture = `
#include "harmony_engine.h"
_Static_assert(sizeof(PianoNoteEvent) <= 40, "the straight grid must fit the original host event");
_Static_assert(sizeof(RegularKickGrid) <= 32, "bar resolution must fit the existing rhythm row");
static void dump(const NoteArray *notes, bool comp) {
    for (size_t i = 0; i < notes->count; ++i) {
        const PianoNoteEvent *n = &notes->items[i];
        printf("%u/%u/%u/%u/%u/%u", (unsigned)n->grid_tick, (unsigned)n->grid_duration,
               (unsigned)n->chord_index, (unsigned)n->midi_note,
               (unsigned)n->velocity, (unsigned)n->pad_release);
        if (comp) printf("/%u/%u/%d", (unsigned)n->group_id, (unsigned)n->comp_flags, (int)n->roll_ms);
        putchar(' ');
    }
    puts("");
}
int main(int argc, char **argv) {
    const bool single = argc == 2 && strcmp(argv[1], "--single") == 0;
    const int count = single ? TEMPLATE_COUNT * GROOVE_FORM_COUNT : argc - 1;
    for (int i = 0; i < count; ++i) {
        GeneratorOptions opts = resolve_seed_options(single ? (uint32_t)i+1 : (uint32_t)atoi(argv[i+1]), -1);
        if (single) {
            opts.song_assembly = SONG_FORM_SINGLE;
            opts.tpl = (TemplateKind)(i / GROOVE_FORM_COUNT);
            opts.groove_form = (GrooveFormId)(i % GROOVE_FORM_COUNT);
        } else {
            int base, narrow, locked;
            if (sscanf(argv[i+1], "%*u/%d/%d/%d", &base, &narrow, &locked) == 3) {
                opts.afe_pattern = base;
                opts.afe_narrow = narrow != 0;
                opts.lock_comp_texture = locked != 0;
            }
        }
        opts.simple_texture = false; /* Exercise the full PAD choreography. */
        opts.bass_mode = BASS_ON;
        opts.pad_mode = 1u; /* Exercise the manually enabled Jazz path as well. */
        MasterClockBus clock = init_master_clock_bus(opts.tempo_bpm, arrangement_contract(&opts));
        ATTR_CLEANUP(chord_array_free) ChordArray score = {0};
        ATTR_CLEANUP(note_array_free) NoteArray bass = {0}, piano = {0};
        if (!build_and_mutate_progression(&opts, &score)) return 1;
        if (!single) {
            for (size_t j = 0; j < score.count; ++j) {
                const ChordSpec *ch = &score.items[j];
                printf("%u/%u/%u ", (unsigned)ch->comp_pattern, (unsigned)ch->rhythm.comp_use,
                       (unsigned)ch->rhythm.comp_resolved_pattern);
            }
            puts("");
        }
        int ticks = 0;
        for (size_t i = 0; i < score.count; ++i)
            ticks += (int)lroundf((float)score.items[i].duration_beats * 480);
        int bars = (ticks+1919) / 1920;
        if (!apply_bass_track(&score, bars, &opts, &clock, &bass)) return 2;
        if (!single) dump(&bass, false);
        for (size_t i = 0; i < bass.count; ++i)
            bass.items[i].start_beat = bass.items[i].duration_beats = 0;
        if (!render_comp_with_bass(&bass, opts.audition_texture, &score, bars, &opts, &clock, &piano)) return 3;
        if (!single) dump(&piano, true);
        for (size_t i = 0; i < piano.count; ++i)
            piano.items[i].start_beat = piano.items[i].duration_beats = 0;
        for (int block = 2; block <= 4; block += 2) {
            ATTR_CLEANUP(note_array_free) NoteArray pad = {0};
            if (!write_pad_score(&score, bars, &bass, &piano, &opts, block, &pad, NULL)) return 4;
            dump(&pad, false);
        }
    }
    return 0;
}`;

test('native Comp and PAD read straight intervals across two- and four-bar blocks', { timeout: 30000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'native-grid-'));
  try {
    writeFileSync(join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    writeFileSync(join(dir, 'grid.c'), fixture);
    execFileSync('cc', ['-std=gnu17', '-O1', '-Wall', '-Wextra', '-Werror', 'grid.c', '-lm', '-o', 'grid'], { cwd: dir });
    const read = (args: string[]) => execFileSync(join(dir, 'grid'), args,
      { encoding: 'utf8', maxBuffer: 4*1024*1024 }).split('\n');
    const seeds = [127, 945, 1341, 87115, 110868, 197979, 298066, ...Array.from({ length: 64 }, (_, i) => i+1)];
    const cases = seeds.map(seed => ({ seed, afePattern: 0, afeNarrow: false, autoSectionArrangement: true }));
    for (const afePattern of [1081, 1083, 1085]) for (const afeNarrow of [false, true])
      for (const autoSectionArrangement of [false, true])
        cases.push({ seed: 5, afePattern, afeNarrow, autoSectionArrangement });
    const songs = read(cases.map(c => [c.seed, c.afePattern, +c.afeNarrow, +!c.autoSectionArrangement].join('/')));
    const singles = read(['--single']);
    assert.equal(songs.length, 5 * cases.length + 1);
    assert.equal(singles.length, 2 * TEMPLATE_ORDER.length * GROOVE_MODES.length + 1);
    const releases = new Set<number>();
    const tick = (b: number) => Math.round(b * MIDI_PPQN);
    function check(plan: ReturnType<typeof createArrangementPlan>, lines: string[], label: string) {
      const native = lines.map(line => line.split(' ').filter(Boolean).sort());
      assert.deepEqual(native.at(-2), native.at(-1), 'native PAD block boundaries, ' + label);
      for (const block of [2, 4] as const) {
        const score = generateArrangementScore(plan, block);
        const bass = closeNoteGates(score.bassScore.bassNotes, () => 0, plan.totalBeats);
        const slots = new Map(score.chords.map((ch, index) => [ch.id, index]));
        const context = label + ', ' + block + ' bars, ';
        if (native.length === 4) for (const [track, notes] of [bass, score.phrased.notes].entries()) {
          const ts = notes.map(n => {
            const on = tick(n.startBeat), off = tick(n.startBeat + n.durationBeats);
            const row = [on, off-on, slots.get(n.chordId), n.midi, n.velocity, 0];
            if (track === 1) {
              const key = n as (typeof score.phrased.notes)[number];
              row.push(key.groupId ?? 0, key.compFlags ?? 0, key.rollOffsetMs ?? 0);
            }
            return row.join('/');
          }).sort();
          assert.deepEqual(native[track], ts, context + (track ? 'Comp' : 'Bass'));
        }
        const pad = score.padScore.notes.map(n => {
          releases.add(n.releaseLead);
          return [n.onTick, n.offTick-n.onTick, slots.get(n.chordId), n.midi, n.velocity, n.releaseLead].join('/');
        }).sort();
        if (plan.songPalette) assert.ok(pad.length > 0, context + 'forced PAD');
        assert.deepEqual(native.at(block === 2 ? -2 : -1), pad, context + 'PAD');
      }
    }
    const withParts = (seed: number) => ({
      ...resolveSeedToConfig(seed), textureComplexity: 'complex', bassMode: 'on', padEnabled: true,
    } as const);
    for (const [i, c] of cases.entries()) {
      const plan = createArrangementPlan({ ...withParts(c.seed), ...c });
      const label = JSON.stringify(c);
      const choices = plan.slots.map(s => {
        const { pattern, use, resolvedPattern } = plan.bars[s.harmony.bar - 1].comp;
        return [pattern, use, resolvedPattern].join('/');
      });
      assert.deepEqual(songs[5*i].trim().split(' '), choices, label + ' Comp choices');
      check(plan, songs.slice(5*i+1, 5*i+5), label);
    }
    let i = 0;
    for (const template of TEMPLATE_ORDER) for (const groove of GROOVE_MODES) {
      check(createArrangementPlan({ ...withParts(i+1), template, groove, songAssembly: 'single' }),
        singles.slice(2*i, 2*i+2), template + ' ' + groove);
      ++i;
    }
    assert.deepEqual(releases, new Set([0, 36, 48]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
