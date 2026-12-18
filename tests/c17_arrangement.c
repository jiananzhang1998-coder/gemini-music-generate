#include "harmony_engine.h"

static void note(int channel, int key, int vel, double start, double duration) {
    printf("%ld %d %d %d\n", lround(start * 480), 0x90 | channel, key, vel);
    printf("%ld %d %d 0\n", lround((start + duration) * 480), 0x80 | channel, key);
}

static void cc64(double beat, uint8_t value, void *user) {
    (void)user;
    printf("%ld %d 64 %d\n", lround(beat * 480), 0xb2, value);
}

static void cc11(uint32_t tick, uint8_t value, void *user) {
    (void)user;
    printf("%u 180 11 %u\n", (unsigned)tick, value);
}

/* A caller-owned PSRAM-style buffer can be retried after capacity failure.
   Keep one pre-existing item to check append and rollback semantics. */
static bool fixed_score_matches(const GeneratorOptions *opts, const ChordArray *expected) {
    ChordSpec *items = calloc(expected->count + 1, sizeof(*items));
    if (!items) return false;
    items[0].cycle_index = -17;
    items[0].tonal_ctx.ton_end_slot = 0;
    ChordArray score = {items, 1, expected->count, true};
    bool ok = !build_and_mutate_progression(opts, &score) && score.count == 1;
    ++score.capacity;
    ok = ok && build_and_mutate_progression(opts, &score) && score.count == expected->count + 1 &&
         items[0].cycle_index == -17 && items[0].tonal_ctx.ton_end_slot == 0;
    for (size_t i = 0; ok && i < expected->count; ++i) {
        const ChordSpec *a = &items[i + 1], *b = &expected->items[i];
        ok = a->quality_id == b->quality_id && a->rel_root == b->rel_root && a->rel_bass == b->rel_bass &&
             a->cycle_index == b->cycle_index && a->duration_beats == b->duration_beats &&
             a->tonal_ctx.ton_end_slot == (b->tonal_ctx.ton_end_slot < 0 ? -1 : b->tonal_ctx.ton_end_slot + 1);
        if (ok && a->tonal_ctx.ton_end_slot >= 0) {
            const size_t end = (size_t)a->tonal_ctx.ton_end_slot;
            ok = end > 0 && end < score.count &&
                 pc12(opts->key_root_pc + items[end].rel_root) == a->tonal_ctx.ton_target_pc;
        }
    }
    free(items);
    return ok;
}

/* Rotate the #6 cadence to put the explicit ii on the loop seam. */
static bool loop_contract_matches(void) {
    ChordSpec row[] = {
        make_chord_q(0, 2, 1, 1, QUAL_DOM9SUS4, "V", CAT_PASSING_CHROMATIC, ""),
        make_chord_q(0, 4, 6, 6, QUAL_M9, "i", CAT_DIATONIC, ""),
        make_chord_q(0, 2, 8, 8, QUAL_M7B5, "ii", CAT_PASSING_CHROMATIC, "")
    };
    ChordArray score = {row, 3, 3, true};
    row[0].tonal_op = ttag_ton(6, true, TPHASE_DOM_V, 3, 1);
    row[2].tonal_op = ttag_ton(6, true, TPHASE_PREP_II, 3, 2);
    stamp_harmony_contract_stickers_c(&score, 0, false, false);
    build_score_tonal_contexts_c(&score, 0, false, false);
    project_tonal_contract_c(&score, 0, false);
    return row[0].applied_length == 3 && row[1].tonal_ctx.arr_chain_len == 3 &&
           row[2].local_tonal_center_pc == 6 && row[2].borrowed_source == BS_SECONDARY_II_V;
}

/* Read the public straight-score stream exactly as an external clock would. */
static bool print_written_drums(const GeneratorOptions *opts, const ChordArray *score,
                                const MasterClockBus *clock, int width) {
    enum { CAP = ARR_DRUM_CAP + ARR_BASS_CAP + ARR_COMP_CAP + ARR_PAD_CAP };
    struct Fixture { ArrangementStream work; WrittenAttack storage[CAP]; };
    struct Fixture *f = calloc(1, sizeof(*f));
    if (!f) return false;
    ArrangementStatus status = ARR_INVALID;
    if (arrangement_score_begin(&f->work, score, opts, clock, width)) {
        ArrangementWrittenBlock page;
        while ((status = arrangement_score_next(&f->work, f->storage, CAP, &page)) == ARR_BLOCK) {
            for (size_t i = 0; i < page.count; ++i) {
                const WrittenAttack *a = &page.notes[i];
                if (a->part == WR_DRUM)
                    printf("%u %u %u %d\n", (unsigned)a->start, (unsigned)a->drum.onset,
                           (unsigned)a->midi, !!(a->flags & WR_UNWARPED));
            }
        }
    }
    free(f);
    return status == ARR_DONE;
}

int main(int argc, char **argv) {
    GeneratorOptions opts;
    bool print_plan = argc >= 3 && strcmp(argv[1], "--plan") == 0;
    bool written_drums = argc == 4 && strcmp(argv[1], "--written-drums") == 0;
    if (written_drums) {
        opts = resolve_seed_options((uint32_t)strtoul(argv[2], NULL, 10), -1);
    } else if (print_plan || (argc >= 3 && strcmp(argv[1], "--seed") == 0)) {
        uint32_t seed = (uint32_t)strtoul(argv[2], NULL, 10);
        int pinned_style = argc >= 4 ? atoi(argv[3]) : -1;
        opts = resolve_seed_options(seed, pinned_style);
        if (argc >= 5) opts.simple_texture = atoi(argv[4]) != 0;
    } else if (argc >= 6 && strcmp(argv[1], "--find-seed") == 0) {
        uint32_t start = (uint32_t)strtoul(argv[2], NULL, 10);
        SeedConstraints c = default_seed_constraints();
        c.style = (int8_t)atoi(argv[3]);
        c.groove = (int8_t)atoi(argv[4]);
        c.song_minor = (int8_t)atoi(argv[5]);
        if (argc >= 7) c.key_root_pc = (int8_t)atoi(argv[6]);
        if (argc >= 8) c.song_form = (int8_t)atoi(argv[7]);
        if (argc >= 9) c.drum_kit_variant = (int8_t)atoi(argv[8]);
        if (argc >= 10) c.simple_texture = (int8_t)atoi(argv[9]);
        uint32_t found = 0;
        if (!find_seed_matching(start, &c, 400000u, &found)) return 5;
        printf("found %u\n", (unsigned)found);
        return 0;
    } else {
        if (argc < 14 || argc > 26) return 1;
        opts = (GeneratorOptions){
            .tpl = atoi(argv[1]), .groove_form = atoi(argv[2]), .audition_texture = atoi(argv[3]),
            .song_assembly = argc >= 18 ? (uint8_t)atoi(argv[17]) : SONG_FORM_SINGLE,
            .intro_mode = argc >= 20 ? (uint8_t)atoi(argv[19]) : 0,
            .outro_mode = argc >= 21 ? (uint8_t)atoi(argv[20]) : 0,
            .dynamic_arc = argc >= 22 ? (uint8_t)atoi(argv[21]) : 0,
            .tpl_a = argc >= 24 ? (uint8_t)atoi(argv[23]) : 0,
            .tpl_b = argc >= 25 ? (uint8_t)atoi(argv[24]) : 0,
            .tpl_c = argc >= 26 ? (uint8_t)atoi(argv[25]) : 0,
            .lock_comp_texture = argc >= 23 && atoi(argv[22]),
            .song_minor = argc >= 19 ? (uint8_t)atoi(argv[18]) : SONG_MODE_INHERIT,
            .harmony_layer = argc >= 15 ? (uint8_t)atoi(argv[14]) : HARMONY_LAYER_AUTO,
            .harmony_l2_mask = argc >= 17 ? (uint8_t)atoi(argv[16]) : 0u,
            .drum_kit_variant = atoi(argv[4]), .tempo_bpm = atof(argv[5]), .key_root_pc = atoi(argv[6]),
            .seed = (uint32_t)strtoul(argv[7], NULL, 10), .bass_mode = atoi(argv[8]),
            .afe_pattern = atoi(argv[10]),
            .afe_narrow = atoi(argv[11]), .drums_enabled = atoi(argv[9]), .drum_fill_enabled = atoi(argv[12]), .rhythmic_displacement = atoi(argv[13]),
            .pop_b_kit_program = argc >= 16 ? (uint8_t)atoi(argv[15]) : 0u,
            .secondary_dominant_prob = 0.3, .modal_interchange_prob = 0.3
        };
    }
    ATTR_CLEANUP(chord_array_free) ChordArray score = {0};
    ATTR_CLEANUP(note_array_free) NoteArray bass = {0}, piano = {0}, pad = {0};
    ATTR_CLEANUP(drum_array_free) DrumArray drums = {0};
    PadExpressionPoint points[3*320];
    PadExpressionBuffer expression = {points, 0, 3*320};
    MasterClockBus clock = init_master_clock_bus(opts.tempo_bpm, arrangement_contract(&opts));
    if (!build_and_mutate_progression(&opts, &score)) return 2;
    if (written_drums) return print_written_drums(&opts, &score, &clock, atoi(argv[3])) ? 0 : 7;
    if ((print_plan || argc >= 20) && (!fixed_score_matches(&opts, &score) || !loop_contract_matches())) return 4;
    double beats = 0;
    for (size_t i = 0; i < score.count; ++i) beats += score.items[i].duration_beats;
    int bars = (int)ceil(beats / 4);
    if (!apply_bass_track(&score, bars, &opts, &clock, &bass) ||
        !render_comp_with_bass(&bass, opts.audition_texture, &score, bars, &opts, &clock, &piano) ||
        !apply_pad_track(&score, bars, &bass, &piano, &opts, &clock, &pad, &expression) ||
        !render_drum_score(&score, bars, &opts, &clock, &drums)) return 3;
    if (print_plan) {
        SectionPlan plan;
        if (!build_section_plan(&opts, &score, &bass, &pad, &drums, &clock, &plan)) return 6;
        for (int i=0; i<plan.section_count; ++i) {
            const SectionInfo *s = &plan.sections[i];
            const SectionModulation *m = &plan.modulation[i];
            printf("S %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d\n", s->first_bar, s->last_bar,
                s->role, s->reprise_of, s->first_slot, s->slot_count, s->voice_mask, s->peak_tier,
                s->energy_pct, s->seam, m->shift, m->target_pc, m->minor, m->continued, m->first_shifted_slot, m->borrow_scope);
        }
        for (int i=0; i<plan.phrase_count; ++i) {
            const PhraseInfo *p = &plan.phrases[i];
            printf("P %d %d %d %d\n", p->section, p->first_bar, p->last_bar, p->cadence);
        }
        for (int i=0; i<plan.slot_count; ++i) {
            const SlotTiming *t = &plan.slots[i];
            printf("T %d %u %u %u\n", t->section, (unsigned)t->start_tick, (unsigned)t->grid_tick, t->duration_ticks);
        }
        return 0;
    }
    printf("score %08x pc %u\n", (unsigned)arrangement_checksum(&opts, &clock, &score, &piano, &bass, &pad, &drums, &expression), drum_program(&opts));
    if (bass.count) printf("0 179 74 %u\n", BASS_MIDI_PROFILES[opts.groove_form].cc74);
    render_comp_pedal_for_notes(&piano, &score, &opts, &clock, cc64, NULL);
    if (pad.count) {
        puts("0 180 11 92");
        PadExpressionCursor cursor = {0};
        render_pad_expression(&cursor, points, expression.count, opts.tempo_bpm, cc11, NULL);
    }
    for (size_t i = 0; i < bass.count; ++i) {
        PianoNoteEvent n = bass.items[i];
        note(3, n.midi_note, n.velocity, n.start_beat, n.duration_beats);
    }
    for (size_t i = 0; i < piano.count; ++i) {
        PianoNoteEvent n = piano.items[i];
        note(2, n.midi_note, n.velocity, n.start_beat, n.duration_beats);
    }
    for (size_t i = 0; i < pad.count; ++i) {
        PianoNoteEvent n = pad.items[i];
        note(4, n.midi_note, n.velocity, n.start_beat, n.duration_beats);
    }
    for (size_t i = 0; i < drums.count; ++i) {
        DrumEvent n = drums.items[i];
        note(9, gm_drum_midi_note(n.piece), n.velocity, n.start_beat, n.duration_beats);
    }
    return 0;
}
