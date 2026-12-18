/* Host-only reader of the C17 straight score. The PC inputs use the same
 * auto sentinels as GeneratorOptions. Never project or close the gates here. */
#include <assert.h>
#include "harmony_engine.h"

static void emit(const WrittenAttack *a) {
    printf("%u %u %u %d %u %u %u", a->part, a->start, a->end, a->slot,
           a->midi, a->velocity, a->flags);
    switch (a->part) {
        case WR_BASS:
            printf(" %u %u %u %u %u %d %u %u %u", a->bass.gate, a->bass.earliest,
                   a->bass.change, a->bass.cut, a->bass.snare, a->bass.jitter_q31,
                   a->bass.intent, a->bass.destination, a->bass.pitch);
            break;
        case WR_COMP:
            printf(" %u %u %d %d %u", a->comp.hand, a->comp.group, a->comp.roll_ms,
                   a->comp.jitter, a->comp.gate_limit);
            break;
        case WR_PAD: printf(" %u", a->lift); break;
        case WR_DRUM:
            printf(" %u %u %u %u %u %u", a->drum.piece, a->drum.alignment,
                   a->drum.onset, a->drum.duration, a->drum.earliest, a->drum.release);
            break;
        default: abort();
    }
    putchar('\n');
}

int main(int argc, char **argv) {
    if (argc != 9) return 1;
    GeneratorOptions o = resolve_seed_options((uint32_t)strtoul(argv[1], NULL, 10), -1);
    o.comp_program_plus_one = atoi(argv[2]);
    o.bass_program = atoi(argv[3]);
    o.pad_program = atoi(argv[4]);
    o.drum_program_plus_one = atoi(argv[5]);
    if (atoi(argv[6])) o.pad_mode = atoi(argv[6]);
    if (atoi(argv[7])) o.bass_mode = BASS_OFF;
    if (atoi(argv[8])) o.drums_enabled = false;

    const ArrangementInstrumentsC inst = resolve_l1_instruments(&o);
    printf("%u %u %u %u %u %u %u\n", inst.comp_program, inst.bass.program,
           inst.pad_program, inst.drum_program, inst.bass.cc74, inst.bass.base_vel,
           inst.pad_spec->solo_line);
    /* Host test storage. Embedded owners provide their own bounded pools. */
    ChordSpec slots[320];
    ChordArray score = {slots, 0, 320, true};
    MasterClockBus clock = init_master_clock_bus(o.tempo_bpm, arrangement_contract(&o));
    assert(build_and_mutate_progression(&o, &score));
    for (size_t i = 0; i < score.count; ++i) {
        const ChordSpec *ch = &score.items[i];
        printf("%u %u %u %u\n", (unsigned)ch->planned_bar, (unsigned)ch->comp_pattern,
               (unsigned)ch->rhythm.comp_use, (unsigned)ch->rhythm.comp_resolved_pattern);
    }
    ArrangementStream work;
    WrittenAttack buf[ARR_DRUM_CAP + ARR_BASS_CAP + ARR_COMP_CAP + ARR_PAD_CAP];
    for (int width = 2; width <= 4; width += 2) {
        assert(arrangement_score_begin(&work, &score, &o, &clock, width));
        ArrangementWrittenBlock b;
        ArrangementStatus status;
        unsigned bar = 0;
        while ((status = arrangement_score_next(&work, buf, sizeof buf / sizeof *buf, &b)) == ARR_BLOCK) {
            assert(b.first_bar == bar && b.end_bar > bar && b.end_bar <= bar + width);
            bar = b.end_bar;
            for (size_t i = 0; i < b.count; ++i) emit(&b.notes[i]);
            for (size_t i = 0; i < b.expression_count; ++i)
                printf("cc %u %u\n", b.expression[i].grid_tick, b.expression[i].value);
        }
        assert(status == ARR_DONE && bar == work.cursor.bars);
        puts("done");
    }
}
