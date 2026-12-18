#include "harmony_engine.h"

static void pedal(double beat, uint8_t value, void *ctx) {
    (void)ctx;
    printf("%ld:%u,", lround(beat * 480), value);
}

static void cc11(uint32_t tick, uint8_t value, void *ctx) {
    uint32_t *hash = ctx;
    *hash = fnv_word(fnv_word(*hash, tick), value);
}

/* Batch host fixture. Print one line per seed, retaining the fields outside the note checksum. */
int main(int argc, char **argv) {
    if (argc != 4 && argc != 7 && argc != 8 && argc != 9 && !(argc == 5 && !strcmp(argv[4], "--pad-on"))) return 1;
    const bool force_pad = argc == 5 || (argc >= 7 && atoi(argv[4]));
    const int end = atoi(argv[2]);
    for (int seed = atoi(argv[1]); seed <= end; ++seed) {
        GeneratorOptions o = resolve_seed_options((uint32_t)seed, -1);
        o.simple_texture = atoi(argv[3]) != 0;
        if (force_pad) o.pad_mode = 1u;
        if (argc >= 7 && atoi(argv[5])) o.tempo_bpm = atoi(argv[5]);
        if (argc >= 7 && atoi(argv[6])) o.drum_fill_enabled = false;
        if (argc == 9 && atoi(argv[8])) o.drums_enabled = false;
        if (argc >= 8 && atoi(argv[7])) o.bass_mode = BASS_ON;
        MasterClockBus clock = init_master_clock_bus(o.tempo_bpm, arrangement_contract(&o));
        ATTR_CLEANUP(chord_array_free) ChordArray score = {0};
        ATTR_CLEANUP(note_array_free) NoteArray bass = {0}, piano = {0}, pad = {0};
        ATTR_CLEANUP(drum_array_free) DrumArray drums = {0};
        PadExpressionPoint points[3*320];
        PadExpressionBuffer expression = {points, 0, 3*320};
        if (!build_and_mutate_progression(&o, &score)) return 2;
        double beats = 0;
        for (size_t i = 0; i < score.count; ++i) beats += score.items[i].duration_beats;
        const int bars = (int)ceil(beats / 4);
        SectionPlan plan;
        if (!build_planned_sections(&o, &score, &clock, &plan)) return 4;
        uint8_t planned[14];
        for (int i = 0; i < plan.section_count; ++i) planned[i] = plan.sections[i].voice_mask;
        if (!apply_bass_track(&score, bars, &o, &clock, &bass) ||
            !render_comp_with_bass(&bass, o.audition_texture, &score, bars, &o, &clock, &piano) ||
            !apply_pad_track(&score, bars, &bass, &piano, &o, &clock, &pad, &expression) ||
            !render_drum_score(&score, bars, &o, &clock, &drums)) return 3;
        if (!build_section_plan(&o, &score, &bass, &pad, &drums, &clock, &plan)) return 4;
        printf("%d %08x ", seed, (unsigned)arrangement_checksum(&o, &clock, &score, &piano, &bass, &pad, &drums, &expression));
        render_comp_pedal_for_notes(&piano, &score, &o, &clock, pedal, NULL);
        printf(" E");
        for (size_t j = 0; j < expression.count; ++j)
            printf("%u:%u:%u,", (unsigned)points[j].grid_tick, (unsigned)points[j].tick, points[j].value);
        uint32_t expression_hash = 0x811c9dc5u;
        if (pad.count) {
            PadExpressionCursor cursor = {0};
            cc11(0, 92, &expression_hash);
            for (size_t j = 0; j < expression.count; ++j)
                render_pad_expression(&cursor, points + j, 1, o.tempo_bpm, cc11, &expression_hash);
        }
        printf(" B");
        for (size_t j = 0; j < bass.count; ++j) {
            const PianoNoteEvent *n = &bass.items[j];
            printf("%u:%u:%u,", n->bass_intent, n->bass_target_slot, n->bass_target_midi);
        }
        printf(" %08x", (unsigned)expression_hash);
        for (size_t i = 0; i < score.count; ++i) {
            const ChordSpec *ch = &score.items[i];
            unsigned mask = 0;
            for (size_t j = 0; j < ch->interval_count; ++j) mask |= 1u << ch->intervals[j];
            printf(" %d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%u,%u,%d,%d,%d,%d,%d,%d,%d,%d", ch->cycle_index, ch->tonal_domain_pc,
                ch->tsd_func, ch->must_resolve, ch->local_tonal_center_pc, ch->applied_length, ch->applied_target_minor,
                ch->borrowed_source, ch->modal_shift, ch->harmony_step, ch->chord_scale_intervals, ch->directive.drum,
                mask, (unsigned)plan.slots[i].grid_tick, ch->l2_module, ch->comp_guide, ch->bass_direction,
                pc12(o.key_root_pc + ch->rel_root), pc12(o.key_root_pc + ch->rel_bass),
                plan.modulation[ch->cycle_index].first_shifted_slot,
                ch->borrow_scope, plan.modulation[ch->cycle_index].borrow_scope);
            printf(",%d,%d,%d,%d,%d,%d,%d", ch->comp_role, ch->comp_pattern, ch->bass_planned,
                ch->comp_stop_bar, ch->backing_rest_bar, ch->pedal_intent, ch->lift_by_100);
            printf(",%d,%d,%d,%d,%u", ch->pad_tier, ch->pad_swell, ch->pad_motion, ch->pad_flags,
                (unsigned)ch->pad_cut_tick);
            printf(",%u", (unsigned)host_chord_avoid(ch->quality_id, pc12(o.key_root_pc + ch->rel_root)));
            printf(",%u,%u", planned[ch->cycle_index], plan.sections[ch->cycle_index].voice_mask);
            const RegularKickGrid *r = &ch->rhythm;
            printf(",%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u", ch->attack_once, r->kind, r->cut,
                r->kicks, r->anchors, r->pulse, r->solo, r->bass_rest_mask,
                r->allow_bass_approach, r->drum_pickup_step, r->allow_micro_fill,
                (unsigned)r->release_tick, (unsigned)r->bass_entry_tick,
                (unsigned)(r->comp_end_tick ? r->comp_end_tick : ch->planned_bar * 1920u));
            printf(",%d,%d,%d,%d,%d", r->drum_sparse,
                (ch->directive.parts & ARR_BASS_SPARSE) != 0, comp_sparse(&o,ch),
                comp_solo(&o,ch), comp_connect_allowed(&o,ch));
            printf(",%u,%u,%u,%u", r->cue, r->bass_fill, r->comp_use, r->comp_resolved_pattern);
            printf(",%d,%d", ch->comp_shift_ticks, ch->bass_shift_ticks);
        }
        puts("");
    }
    return 0;
}
