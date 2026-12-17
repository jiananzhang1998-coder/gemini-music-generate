// bun scripts/audit-native-harmony.ts [seeds] [--matrix] [--single]
// --single defaults to all templates in all 12 keys. No section modulation table.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GNU_C17_HEADER_CODE } from '../src/engine/gnuC17Source';
import { createArrangementPlan, TEMPLATE_ORDER } from '../src/engine/harmonyEngine';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { activeEnvLayer, activeTonicization } from '../src/engine/tonalContext';

const args = process.argv.slice(2);
const single = args.includes('--single');
const inputs = args.filter(arg => arg !== '--matrix' && arg !== '--single');
const count = Number(inputs[0] ?? (single ? TEMPLATE_ORDER.length * 12 : 5000));
assert.ok(inputs.length <= 1 && Number.isSafeInteger(count) && count > 0 && count <= 999999,
  'Usage: bun scripts/audit-native-harmony.ts [1..999999] [--matrix] [--single]');
const masks = args.includes('--matrix') ? [0, 1, 2, 3, 4, 5, 6, 7] : [-1];

type Plan = ReturnType<typeof createArrangementPlan>;
type Slot = Plan['slots'][number];
type Modulation = NonNullable<Plan['structure']>['modulation'][number];
const categories = ['diatonic', 'secondary_dominant', 'modal_interchange', 'passing_chromatic'];
const sources = ['none', 'secondary_dominant', 'secondary_ii_v', 'modal_interchange', 'backdoor_dominant', 'chromatic_color'];
const modes = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'];
const colors = ['none', 'borrowed_chord', 'backdoor_cadence', 'aeolian_cadence', 'special_dominant',
  'tritone_sub_home', 'passing_chromatic'];
const phases = ['none', 'prep_ii', 'dom_v', 'sub_v'];
const qualities = ['major', 'minor', 'neutral'];
const env = (s: Slot) => activeEnvLayer(s.harmony.tonalContext!);
const ton = (s: Slot) => activeTonicization(s.harmony.tonalContext!);

// Keep both projections and the diagnostic name together, in wire order.
const allFields: [string, string, (slot: Slot, modulation?: Modulation) => number | undefined][] = [
  ['cycleIndex', 's->cycle_index', s => s.harmony.cycleIndex],
  ['rootPc', 'root', s => s.harmony.rootPc],
  ['bassPc', 'pc12(o.key_root_pc + s->rel_bass)', s => s.harmony.bassPc],
  ['bassDirection', 's->bass_direction', s => s.harmony.bassDirection ?? 0],
  ['intervalMask', 'intervals', s => s.harmony.intervals.reduce((bits, n) => bits | (1 << n), 0)],
  ['durationTicks', 'duration', s => Math.round(480 * (s.harmony.timing?.scoreDuration ?? s.harmony.durationBeats))],
  ['approach', 's->directive.approach', s => Number(!!s.harmony.directive?.approach)],
  ['bridgeBar', 's->directive.bridge_bar', s => Number(!!s.harmony.directive?.bridgeBar)],
  ['splitSeam', 's->split_seam', s => Number(s.splitSeam)],
  ['energyPct', 'energy_pct', s => Math.round(100 * s.harmony.sectionEnergy!)],
  ['harmonyStep', 's->harmony_step', s => s.harmony.harmonyStep],
  ['step2Module', 's->l2_module', s => Number(s.harmony.step2Module?.[1] ?? 0)],
  ['category', 's->category', s => categories.indexOf(s.harmony.category)],
  ['borrowScope', 's->borrow_scope', s => s.harmony.borrowScope],
  ['modalShiftSemitones', 's->modal_shift', s => s.harmony.modalShiftSemitones ?? 0],
  ['tonalDomainPc', 's->tonal_domain_pc', s => s.harmony.tonalDomainPc],
  ['tsdFunction', 's->tsd_func', s => ' TSD'.indexOf(s.harmony.tsdFunction ?? '?')],
  ['mustResolve', 's->must_resolve', s => Number(s.harmony.mustResolve)],
  ['localTonalCenterPc', 's->local_tonal_center_pc', s => s.harmony.localTonalCenterPc ?? -1],
  ['appliedLength', 's->applied_length', s => s.harmony.appliedLength],
  ['appliedTargetMinor', 's->applied_target_minor', s => Number(s.harmony.appliedTargetMinor)],
  ['borrowedSource', 's->borrowed_source', s => sources.indexOf(s.harmony.borrowedSource ?? '?')],
  ['chordScaleIntervals', 's->chord_scale_intervals', s => s.harmony.chordScaleIntervals],
  ['avoidMask', 'host_chord_avoid(s->quality_id, root)', s => s.avoidMask],
  ['modulation.firstShiftedSlot', 'm->first_shifted_slot', (_, m) => m?.firstShiftedSlot],
  ['modulation.borrowScope', 'm->borrow_scope', (_, m) => m?.borrowScope],
  ['modulation.targetPc', 'm->target_pc', (_, m) => m?.targetPc],
  // All 14 fields of the compact native context, including inactive sentinels.
  ['env.scaleMask12', 'ctx->env_scale_mask12', s => env(s).scaleMask12],
  ['env.tonicPc', 'ctx->env_tonic_pc', s => env(s).tonicPc],
  ['env.mode', 'ctx->env_mode', s => modes.indexOf(env(s).mode)],
  ['env.isMinor', 'ctx->env_is_minor', s => Number(env(s).isMinor)],
  ['tempDepth', 'ctx->temp_depth', s => s.harmony.tonalContext!.tempDepth],
  ['localColor', 'ctx->local_color', s => colors.indexOf(s.harmony.tonalContext!.localColor)],
  ['ton.phase', 'ctx->ton_phase', s => phases.indexOf(ton(s)?.phase ?? 'none')],
  ['ton.tonicPc', 'ctx->ton_target_pc', s => ton(s)?.tonicPc ?? 0],
  ['ton.chainLen', 'ctx->ton_chain_len', s => ton(s)?.chainLen ?? 0],
  ['ton.targetQuality', 'ctx->ton_target_quality', s => qualities.indexOf(ton(s)?.targetQuality ?? 'major')],
  ['ton.endSlot', 'ctx->ton_end_slot', s => ton(s)?.endSlot ?? -1],
  ['arrived', 'ctx->arrived', s => Number(!!s.harmony.tonalContext!.arrival)],
  ['arrival.resolvedTargetPc', 'ctx->arr_target_pc', s => s.harmony.tonalContext!.arrival?.resolvedTargetPc ?? 0],
  ['arrival.fromChainLen', 'ctx->arr_chain_len', s => s.harmony.tonalContext!.arrival?.fromChainLen ?? 0],
];

const fields = single ? allFields.filter(([name]) => !name.startsWith('modulation.')) : allFields;
const fixture = `
#define HARMONY_FIXED_STORAGE 1
#include "harmony_engine.h"
int main(int argc, char **argv) {
    if (argc != 4) return 1;
    const int end = atoi(argv[2]), mask = atoi(argv[3]);
    for (int seed = atoi(argv[1]); seed <= end; ++seed) {
        GeneratorOptions o = resolve_seed_options(seed, -1);
        ${single ? `o.tpl = (TemplateKind)((seed-1)%TEMPLATE_COUNT);
        o.key_root_pc = ((seed-1)/TEMPLATE_COUNT)%12;
        o.song_assembly = SONG_FORM_SINGLE;` : ''}
        if (mask >= 0) o.harmony_l2_mask = HARMONY_L2_EXPLICIT | mask;
        SectionPlan plan;
        ChordSpec slots[sizeof(plan.slots) / sizeof(plan.slots[0])];
        ChordArray score = {slots, 0, sizeof(slots) / sizeof(slots[0]), true};
        MasterClockBus clock = init_master_clock_bus(o.tempo_bpm, arrangement_contract(&o));
        if (!build_and_mutate_progression(&o, &score) || !score.count ||
            (is_assembled_song(&o) && !build_planned_sections(&o, &score, &clock, &plan))) {
            fprintf(stderr, "C17 plan failed seed=%d mask=%d\\n", seed, mask);
            return 2;
        }
        printf("%d", seed);
        unsigned tick = 0;
        for (size_t i = 0; i < score.count; ++i)
            tick += (unsigned)lroundf((float)slots[i].duration_beats * 480);
        const int bars = (tick + 1919u) / 1920u;
        const int cycles = slots[score.count - 1].cycle_index + 1;
        tick = 0;
        for (size_t i = 0; i < score.count; ++i) {
            const ChordSpec *s = &slots[i];
            const SlotTonalCtxC *ctx = &s->tonal_ctx;
            ${single ? '' : 'const SectionModulation *m = &plan.modulation[s->cycle_index];'}
            const int root = pc12(o.key_root_pc + s->rel_root);
            unsigned intervals = 0;
            for (size_t k = 0; k < s->interval_count; ++k) intervals |= 1u << s->intervals[k];
            const unsigned duration = (unsigned)lroundf((float)s->duration_beats * 480);
            /* Single templates can leave dynamics to the host phrase envelope. */
            const int energy_pct = (int)lround(100 * (s->section_energy > 0 ? s->section_energy :
                phrase_energy(tick / 480.0f, s->cycle_index, cycles, bars)));
            tick += duration;
            printf(" ${fields.map(() => '%d').join(',')}",
                ${fields.map(([, expr]) => '(int)(' + expr + ')').join(',\n                ')});
        }
        putchar('\\n');
    }
    return 0;
}
`;

const dir = mkdtempSync(join(tmpdir(), 'native-harmony-'));
const bin = join(dir, 'audit');
try {
  writeFileSync(join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
  execFileSync(process.env.CC || 'cc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror',
    '-I', dir, '-x', 'c', '-', '-lm', '-o', bin], { input: fixture });
  let songs = 0, slots = 0;
  for (const mask of masks) {
    for (let start = 1; start <= count; start += 100) {
      const end = Math.min(start + 99, count);
      const rows = execFileSync(bin, [String(start), String(end), String(mask)],
        { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trimEnd().split('\n');
      assert.equal(rows.length, end - start + 1, `seed=${start}..${end} mask=${mask} field=songCount`);
      for (let seed = start; seed <= end; ++seed) {
        const label = `seed=${seed} mask=${mask < 0 ? 'default' : mask}`;
        const [id, ...native] = rows[seed - start].split(' ');
        assert.equal(Number(id), seed, label + ' field=seed');
        const config = resolveSeedToConfig(seed);
        if (single) {
          config.template = TEMPLATE_ORDER[(seed - 1) % TEMPLATE_ORDER.length];
          config.keyRootPc = Math.floor((seed - 1) / TEMPLATE_ORDER.length) % 12;
          config.songAssembly = 'single';
        }
        const plan = createArrangementPlan(mask < 0 ? config : { ...config, harmonyL2Mask: mask });
        assert.ok(single || plan.structure, label + ' missing section plan');
        assert.equal(native.length, plan.slots.length, label + ' field=slotCount');
        for (const [index, slot] of plan.slots.entries()) {
          assert.ok(slot.harmony.tonalContext, label + ' missing context at slot ' + index);
          const modulation = plan.structure?.modulation[slot.harmony.cycleIndex];
          assert.ok(single || modulation, label + ' missing section modulation at slot ' + index);
          const expected = fields.map(([, , read]) => read(slot, modulation));
          if (native[index] === expected.join(',')) continue;
          const actual = native[index].split(',');
          const where = `${label} slot=${index}`;
          assert.equal(actual.length, fields.length, where + ' field=fieldCount');
          const diff = fields.flatMap(([name], i) => actual[i] === String(expected[i]) ? [] :
            [`field=${name} TS=${expected[i]} C17=${actual[i]}`]);
          throw new Error(where + ' ' + diff.join(' '));
        }
        ++songs;
        slots += native.length;
      }
    }
  }
  console.log(`Native harmony OK: ${songs} songs, ${slots} slots, ${fields.length} fields per slot`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
