/* Native regression oracle. Only the harness owns the large reference take.
 * The generated code must run with all heap entry points disabled. */
#include <assert.h>
#include <stdlib.h>
#define malloc(n) (abort(), (void *)0)
#define calloc(n, m) (abort(), (void *)0)
#define realloc(p, n) (abort(), (void *)0)
#define free(p) abort()
#include "harmony_engine.h"
#undef malloc
#undef calloc
#undef realloc
#undef free

typedef struct { uint32_t words[641]; size_t count; } Pedals;
typedef struct {
    ArrangementStream work;
    ArrangementDigest digest;
    ChordSpec chords[320];
    DrumEvent drums[4096];
    PianoNoteEvent bass[1024], comp[8192], pad[512];
    PadExpressionPoint points[3 * 320];
    Pedals full, sliced;
} Fixture;

typedef struct {
    size_t songs, blocks, notes, cc, max_total, max_live, first_delivery, max_slots_held;
    size_t drums, bass, comp, grips, open_pad, pad, expression, cc11;
} Stats;

static void pedal_sink(double beat, uint8_t value, void *context) {
    Pedals *p = context;
    assert(p->count < 641);
    p->words[p->count++] = ((uint32_t)lround(beat * 480) << 8) | value;
}

static void compare_notes(const char *part, const NoteArray *full, size_t *read,
                          const PianoNoteEvent *block, size_t count, uint32_t seed, int bar) {
    assert(*read + count <= full->count);
    const bool is_bass = !strcmp(part, "bass");
    for (size_t i = 0; i < count; ++i) {
        const PianoNoteEvent *x = &full->items[*read+i], *y = &block[i];
        if (x->midi_note != y->midi_note || x->grid_tick != y->grid_tick ||
            x->grid_duration != y->grid_duration || x->start_beat != y->start_beat ||
            x->duration_beats != y->duration_beats || x->chord_index != y->chord_index ||
            x->velocity != y->velocity || x->comp_flags != y->comp_flags ||
            x->roll_ms != y->roll_ms || x->pad_release != y->pad_release ||
            x->jitter_ticks != y->jitter_ticks || x->original_pitch != y->original_pitch ||
            (is_bass ? x->bass_intent != y->bass_intent || x->bass_target_midi != y->bass_target_midi ||
                       x->bass_target_slot != y->bass_target_slot : x->group_id != y->group_id) ||
            x->is_rh != y->is_rh || x->is_pickup != y->is_pickup) {
            fprintf(stderr, "seed %u %s bar %d note %zu grid %u+%u/%u+%u pitch %u/%u slot %u/%u\n",
                seed, part, bar, *read+i, x->grid_tick,x->grid_duration,y->grid_tick,y->grid_duration,
                x->midi_note,y->midi_note,x->chord_index,y->chord_index);
            abort();
        }
    }
    *read += count;
}

static void peak(size_t *value, size_t sample) {
    if (*value < sample) *value = sample;
}

static void check_full(Fixture *f, const ChordArray *score, const GeneratorOptions *o, const MasterClockBus *clock) {
    ArrangementBlock block;
    ArrangementStream *w = &f->work;
    assert(!arrangement_stream_begin(w, score, o, clock, 3));
    assert(arrangement_stream_next(w, &block) == ARR_INVALID);
    for (int i = 0; i < 7; ++i) {
        assert(arrangement_stream_begin(w, score, o, clock, 2));
        ArrangementCursor *s = &w->cursor;
        size_t *capacities[] = { &s->drums.capacity, &s->bass.capacity, &s->comp.capacity,
                                &s->grips.capacity, &s->open_pad.capacity, &s->pad.capacity,
                                &s->expression.capacity };
        const ArrangementStatus expected[] = { ARR_DRUM_FULL, ARR_BASS_FULL, ARR_COMP_FULL,
                                              ARR_COMP_FULL, ARR_PAD_FULL, ARR_PAD_FULL, ARR_PAD_FULL };
        *capacities[i] = 0;
        ArrangementStatus status;
        do status = arrangement_stream_next(w, &block); while (status == ARR_BLOCK);
        assert(status == expected[i]);
        assert(!block.drums && !block.bass && !block.comp && !block.pad);
        assert(!block.expression && !block.expression_count);
        f->sliced.count = 0;
        arrangement_block_pedal(w, &block, pedal_sink, &f->sliced);
        assert(!f->sliced.count);
        if (status == ARR_COMP_FULL) {
            /* No hand may be committed on this failed first pull. Restoring
             * capacity alone cannot reconstruct the unphrased preview. */
            assert(!s->comp_writer.next_slot && !s->comp_writer.voiced_slot);
            assert(!s->grips.count && !s->comp.count && s->slot > 0);
            *capacities[i] = i == 2 ? ARR_COMP_CAP : ARR_GRIP_CAP;
            assert(!render_comp_until(&s->bass, o->audition_texture, score, s->bars, o, clock,
                                      &s->comp, &s->comp_writer, s->slot, &s->grips));
        }
        assert(arrangement_stream_next(w, &block) == status);
    }
    assert(arrangement_stream_begin(w, score, o, clock, 2));
    assert(arrangement_stream_next(w, &block) == ARR_BLOCK);
    arrangement_block_pedal(NULL, &block, pedal_sink, &f->sliced);
    arrangement_block_pedal(w, NULL, pedal_sink, &f->sliced);
    arrangement_block_pedal(w, &block, NULL, &f->sliced);
    arrangement_block_pedal(w, &(ArrangementBlock){0}, pedal_sink, &f->sliced);
    assert(!f->sliced.count);
    arrangement_block_pedal(w, &block, pedal_sink, &f->sliced);
    assert(f->sliced.count && f->sliced.words[0] == 24);
    assert(arrangement_stream_next(w, &(ArrangementBlock){0}) == ARR_BLOCK);
    const size_t count = f->sliced.count;
    arrangement_block_pedal(w, &block, pedal_sink, &f->sliced);
    assert(f->sliced.count == count);
}

/* The whole-score and streaming paths share the PAD writer. Check the actual
 * gates here so the same narrowing or tie error in both cannot pass by parity. */
static void check_pad_boundaries(Fixture *f) {
    GeneratorOptions o = resolve_seed_options(8, 0);
    o.groove_form = GROOVE_FORM_LOFI_HALFTIME;
    o.song_assembly = SONG_FORM_SINGLE;
    o.simple_texture = false;
    o.bass_mode = BASS_OFF;
    o.drums_enabled = true;
    o.pad_mode = 1;
    o.pad_program = 89;
    MasterClockBus clock = init_master_clock_bus(o.tempo_bpm, arrangement_contract(&o));
    ChordArray score = { f->chords, 0, 320, true };
    assert(build_and_mutate_progression(&o, &score));
    ChordSpec *ch = score.items;
    ch->directive.hold = 0;
    ch->grid_shift_ticks = 0;
    ch->pad_cut_tick = 0;
    ch->pad_tier = 2;
    ch->pad_motion = PAD_PEDAL;
    ch->pad_flags = PAD_START_PHRASE;
    const uint32_t long_gate = 160u * ARR_BEAT_TICKS - 36u;
    NoteArray empty = {0}, pad = { f->pad, 0, 512, true };
    for (int width = 2; width <= 4; width += 2) {
        /* One bar followed by 24 identical one-beat slots. The last legal
         * release stays at the end of bar four minus its original lead. */
        score.count = 25;
        ch->duration_beats = 4;
        for (size_t i = 1; i < score.count; ++i) {
            ch[i] = ch[0];
            ch[i].duration_beats = 1;
            ch[i].pad_flags = i == 13 ? PAD_START_PHRASE : 0;
        }
        pad.count = 0;
        assert(write_pad_score(&score, 7, &empty, &empty, &o, width, &pad, NULL));
        assert(pad.count && pad.items[0].grid_tick == 0);
        assert(pad.items[0].grid_duration == 4 * ARR_BAR_TICKS - 36 && pad.items[0].pad_release == 36);

        /* A legal button continuation changes the lead to 48. A continuation
         * beyond four bars must leave both the gate and the lead intact. */
        score.count = 2;
        ch[1].duration_beats = 4;
        ch[1].directive.hold = 2;
        pad.count = 0;
        assert(write_pad_score(&score, 2, &empty, &empty, &o, width, &pad, NULL));
        assert(pad.count && pad.items[0].grid_duration == 2 * ARR_BAR_TICKS - 48 && pad.items[0].pad_release == 48);
        ch[1].duration_beats = 0.25f;
        pad.count = 0;
        assert(write_pad_score(&score, 2, &empty, &empty, &o, width, &pad, NULL));
        assert(pad.count && pad.items[0].grid_duration == ARR_BAR_TICKS - 36 && pad.items[0].pad_release == 36);
        ch[1].duration_beats = 4;
        ch->duration_beats = 16;
        pad.count = 0;
        assert(write_pad_score(&score, 5, &empty, &empty, &o, width, &pad, NULL));
        assert(pad.count && pad.items[0].grid_duration == 4 * ARR_BAR_TICKS - 36 && pad.items[0].pad_release == 36);

        /* A single written note may exceed 16 bits even without any ties.
         * This take has no conflicting finger or swing offset at the end. */
        score.count = 1;
        ch->duration_beats = 160;
        assert(arrangement_stream_begin(&f->work, &score, &o, &clock, width));
        ArrangementStatus status;
        ArrangementBlock block;
        size_t seen = 0;
        while ((status = arrangement_stream_next(&f->work, &block)) == ARR_BLOCK) {
            for (size_t i = 0; i < block.pad_count; ++i) {
                const PianoNoteEvent *n = &block.pad[i];
                assert(n->grid_tick == 0 && n->grid_duration == long_gate);
                assert(lround((n->start_beat + n->duration_beats) * ARR_BEAT_TICKS) == (long)long_gate);
                ++seen;
            }
        }
        assert(status == ARR_DONE && seen);
    }

    /* A failed append must restore the full-width gate of an earlier lane. */
    score.count = 2;
    ch->duration_beats = 160;
    ch[1].duration_beats = 4;
    ch[1].directive.hold = 0;
    PadWriteState state = {0};
    pad.count = 0;
    assert(write_pad_until(&score, 41, &empty, &empty, &o, &pad, &state, 1, NULL));
    assert(pad.count && pad.items[0].grid_duration == long_gate);
    pad.capacity = pad.count;
    assert(!write_pad_until(&score, 41, &empty, &empty, &o, &pad, &state, 2, NULL));
    assert(state.next_slot == 1 && pad.items[0].grid_duration == long_gate);

    /* Fail after one point of a button tail, when the earlier grip has
     * already been extended. Both lanes must be retryable together. */
    ch->duration_beats = 8;
    ch->pad_swell = 2;
    ch[1].directive.hold = 2;
    pad = (NoteArray){f->pad, 0, 512, true};
    state = (PadWriteState){0};
    PadExpressionBuffer expression = {f->points, 0, 4};
    assert(write_pad_until(&score, 3, &empty, &empty, &o, &pad, &state, 1, &expression));
    const size_t notes = pad.count;
    assert(notes && expression.count == 3);
    const uint8_t last = expression.items[2].value;
    assert(!write_pad_until(&score, 3, &empty, &empty, &o, &pad, &state, 2, &expression));
    assert(state.next_slot == 1 && state.last_expression == last);
    assert(expression.count == 3 && expression.items[2].value == last && pad.count == notes);
    assert(pad.items[0].grid_duration == 2 * ARR_BAR_TICKS - 36 && pad.items[0].pad_release == 36);
    expression.capacity = 6;
    assert(write_pad_until(&score, 3, &empty, &empty, &o, &pad, &state, 2, &expression));
    assert(state.next_slot == 2 && expression.count == 6 && pad.count == notes);
    assert(expression.items[3].grid_tick == 2 * ARR_BAR_TICKS);
    assert(pad.items[0].grid_duration == 3 * ARR_BAR_TICKS - 48 && pad.items[0].pad_release == 48);

    /* Whole-score failure must also retract its successful first block. */
    pad.count = expression.count = 0;
    expression.capacity = 4;
    assert(!write_pad_score(&score, 3, &empty, &empty, &o, 2, &pad, &expression));
    assert(!pad.count && !expression.count);
}

/* Check physical key intervals independently of the gate writer. The exact
 * per-event comparisons below transfer these checks to both stream widths. */
static void check_gates(const GeneratorOptions *o, const NoteArray *part, const DrumArray *drums) {
    const long step = (long)ceil(o->tempo_bpm * ARR_BEAT_TICKS * 5 / 60000);
    const size_t count = part ? part->count : drums->count;
    long released[128] = {0};
    for (size_t i = 0; i < count; ++i) {
        const PianoNoteEvent *note = part ? &part->items[i] : NULL;
        const DrumEvent *hit = part ? NULL : &drums->items[i];
        const unsigned key = note ? note->midi_note : gm_drum_midi_note(hit->piece);
        const long on = lround((note ? note->start_beat : hit->start_beat) * ARR_BEAT_TICKS);
        const long off = lround((note ? note->start_beat + note->duration_beats :
                                 hit->start_beat + hit->duration_beats) * ARR_BEAT_TICKS);
        if (note && i) assert(note->chord_index >= part->items[i-1].chord_index);
        assert(key < 128);
        if (off - on < step || (released[key] && on - released[key] < step)) {
            fprintf(stderr, "seed %u groove %d pattern %u key %u ticks %ld -> %ld..%ld, minimum %ld\n",
                    o->seed, o->groove_form, o->afe_pattern, key, released[key], on, off, step);
            abort();
        }
        released[key] = off;
    }
}

static void check_song(Fixture *f, GeneratorOptions o, Stats stats[2], bool check_errors) {
    ChordArray score = { f->chords, 0, 320, true };
    DrumArray drums = { f->drums, 0, 4096, true };
    NoteArray bass = { f->bass, 0, 1024, true }, comp = { f->comp, 0, 8192, true }, pad = { f->pad, 0, 512, true };
    PadExpressionBuffer expression = { f->points, 0, 3 * 320 };
    MasterClockBus clock = init_master_clock_bus(o.tempo_bpm, arrangement_contract(&o));
    assert(build_and_mutate_progression(&o, &score));
    uint32_t ticks = 0;
    for (size_t i = 0; i < score.count; ++i) ticks += arrangement_slot_ticks(&score.items[i]);
    const int bars = (ticks + 1919) / 1920;
    assert(render_drum_score(&score, bars, &o, &clock, &drums));
    assert(apply_bass_track(&score, bars, &o, &clock, &bass));
    assert(render_comp_with_bass(&bass, o.audition_texture, &score, bars, &o, &clock, &comp));
    assert(apply_pad_track(&score, bars, &bass, &comp, &o, &clock, &pad, &expression));
    for (size_t i = 0; i < bass.count; ++i) {
        const PianoNoteEvent *n = &bass.items[i];
        if (n->bass_intent == BASS_INTENT_APPROACH || n->bass_intent == BASS_INTENT_CHROMATIC) {
            assert(n->bass_target_slot < score.count && n->bass_target_midi > 0 && n->bass_target_midi <= 127);
        } else {
            assert(!n->bass_target_midi && !n->bass_target_slot);
        }
    }
    check_gates(&o, &bass, NULL);
    check_gates(&o, &comp, NULL);
    check_gates(&o, &pad, NULL);
    check_gates(&o, NULL, &drums);
    const uint32_t expected = arrangement_checksum(&o, &clock, &score, &comp, &bass, &pad, &drums, &expression);
    f->full.count = 0;
    render_comp_pedal_for_notes(&comp, &score, &o, &clock, pedal_sink, &f->full);
    if (check_errors) {
        assert(expression.count);
        expression.items[0].value ^= 1;
        assert(arrangement_checksum(&o, &clock, &score, &comp, &bass, &pad, &drums, &expression) != expected);
        expression.items[0].value ^= 1;
        SectionPlan plan;
        assert(build_section_plan(&o, &score, &bass, &pad, &drums, &clock, &plan));
        /* The low 16 bits alone would masquerade as the original duration. */
        const ChordSpec first = score.items[0];
        score.items[0].duration_beats += 65536.0f / ARR_BEAT_TICKS;
        assert(!build_section_plan(&o, &score, &bass, &pad, &drums, &clock, &plan));
        score.items[0] = first;
        check_full(f,&score,&o,&clock);
    }
    for (int j = 0; j < 2; ++j) {
        int width = j ? 4 : 2;
        Stats *r = stats + j;
        ArrangementStream *w = &f->work;
        /* 0xa5 cannot be a velocity. Observe temporary peaks before compaction. */
        memset(w, 0xa5, sizeof(*w));
        assert(arrangement_stream_begin(w, &score, &o, &clock, width));
        arrangement_digest_begin(&f->digest);
        ArrangementBlock block;
        size_t d=0,b=0,c=0,p=0,e=0,slot=0,bar=0;
        f->sliced.count = 0;
        bool delivered = false;
        for (;;) {
            ArrangementStatus status = arrangement_stream_next(w, &block);
            if (status == ARR_DONE) break;
            if (status != ARR_BLOCK) {
                fprintf(stderr, "seed %u width %d bar %zu stopped (%d)\n",o.seed,width,bar,status);
                abort();
            }
            assert(block.first_slot == slot && block.first_bar == bar && block.end_bar > bar &&
                   block.end_bar <= bar + width && block.final == (block.end_bar == bars));
            slot = block.end_slot;
            bar = block.end_bar;
            assert(d + block.drum_count <= drums.count);
            for (size_t k = 0; k < block.drum_count; ++k) {
                const DrumEvent *x = &drums.items[d++], *y = &block.drums[k];
                assert(x->start_beat == y->start_beat && x->duration_beats == y->duration_beats &&
                       x->piece == y->piece && x->velocity == y->velocity && x->bar == y->bar &&
                       x->beat_in_bar == y->beat_in_bar && x->is_fill == y->is_fill);
            }
            compare_notes("bass", &bass, &b, block.bass, block.bass_count, o.seed, bar);
            compare_notes("comp", &comp, &c, block.comp, block.comp_count, o.seed, bar);
            compare_notes("pad", &pad, &p, block.pad, block.pad_count, o.seed, bar);
            assert(e + block.expression_count <= expression.count);
            assert(!block.expression_count || block.expression);
            for (size_t k = 0; k < block.expression_count; ++k) {
                const PadExpressionPoint *x = &expression.items[e++], *y = &block.expression[k];
                assert(x->grid_tick == y->grid_tick && x->tick == y->tick && x->value == y->value);
                assert(x->value <= 127 && x->tick == (uint32_t)pad_host_tick((int32_t)x->grid_tick, &o, &clock));
            }
            arrangement_digest_add(&f->digest, &block);
            arrangement_block_pedal(w, &block, pedal_sink, &f->sliced);
            ++r->blocks;
            const ArrangementCursor *s = &w->cursor;
            peak(&r->max_slots_held, s->slot - slot);
            if (!delivered && (d+b+c+p)) { peak(&r->first_delivery, bar); delivered = true; }
            peak(&r->max_live, s->drums.count + s->bass.count + s->comp.count +
                s->grips.count + s->pad.count + s->open_pad.count + s->expression.count);
            peak(&r->expression, block.expression_count);
        }
        assert(arrangement_stream_next(w, &block) == ARR_DONE);
        assert(!block.expression && !block.expression_count);
        arrangement_block_pedal(w, &block, pedal_sink, &f->sliced);
        assert(bar == (size_t)bars && slot == score.count);
        assert(d == drums.count && b == bass.count && c == comp.count && p == pad.count);
        assert(e == expression.count);
        assert(arrangement_digest_end(&f->digest, &o, &clock, &score) == expected);
        assert(f->sliced.count == f->full.count &&
               !memcmp(f->sliced.words, f->full.words, f->full.count * sizeof(uint32_t)));
        ++r->songs;
        r->notes += d+b+c+p;
        r->cc += f->full.count;
        r->cc11 += e;
        peak(&r->max_total,d+b+c+p);
#define PROBE(name) while (r->name < sizeof(w->name)/sizeof(w->name[0]) && (uint8_t)w->name[r->name].velocity != 0xa5) ++r->name
        PROBE(drums); PROBE(bass); PROBE(comp); PROBE(grips); PROBE(open_pad); PROBE(pad);
#undef PROBE
    }
}

/* Full cross-product for manually locked patterns. Exercise the extremes
 * independently of the default seed distribution and all single templates. */
static void matrix(Fixture *f, Stats stats[2]) {
    for (int t = 0; t < TEMPLATE_COUNT; ++t) for (int g = 0; g < GROOVE_FORM_COUNT; ++g) {
        GeneratorOptions o = resolve_seed_options(1 + t * GROOVE_FORM_COUNT + g, -1);
        o.simple_texture = false; /* Exercise PAD for every template, independently of the seed. */
        o.bass_mode = BASS_ON;
        o.tpl = t;
        o.groove_form = g;
        o.song_assembly = SONG_FORM_SINGLE;
        o.pad_mode = 1;
        check_song(f, o, stats, false);
    }
    for (int g = 0; g < GROOVE_FORM_COUNT; ++g) for (size_t k = 0; k < ga_comp_pattern_count(g); ++k) {
        for (unsigned v = 0; v < 16; ++v) for (unsigned pass = 0; pass <= 5; ++pass) {
            unsigned round = pass ? pass - 1 : 0;
            unsigned seed = pass ? 1 + ((v+1)*4389 + k*1994 + g*3891 + round*191) % 999998 : 401+v+g*100;
            GeneratorOptions o = resolve_seed_options(seed, pass ? g/2 : -1);
            o.simple_texture = false; /* Force the full pattern even on naturally simple seeds. */
            o.groove_form = g;
            o.afe_pattern = ga_comp_pattern_at(g,k)->pattern_id;
            o.lock_comp_texture = true;
            o.bass_mode = v & 1 ? BASS_OFF : BASS_ON;
            o.afe_narrow = (v & 2) != 0;
            o.drums_enabled = !(v & 4);
            o.drum_kit_variant = (v & 8) != 0;
            o.pad_mode = 1;
            if (pass) {
                o.rhythmic_displacement = round != 3;
                o.drum_fill_enabled = round % 3 != 2;
                o.tempo_bpm = round & 1 ? SEED_GROOVE_BPM_MIN[g] : SEED_GROOVE_BPM_MAX[g];
                o.pad_program = !round ? 42 : PAD_PROGRAMS[(seed+round)%15].program;
                o.song_assembly = 2 + (seed+round)%5;
                o.dynamic_arc = 1 + (seed+round)%2;
                o.intro_mode = 1 + (seed+round)%6;
                o.outro_mode = 1 + ((seed+round)/7)%6;
            }
            check_song(f, o, stats, false);
        }
    }
}

/* Reproduce the extra capacity and high-tempo probes with the same field,
 * CC64, gate and allocation checks as the regular matrix. */
static GeneratorOptions stress_options(unsigned seed, int g, size_t pattern, bool bass_off, bool borrowed) {
    GeneratorOptions o = resolve_seed_options(seed, g / 2);
    o.groove_form = g;
    o.afe_pattern = ga_comp_pattern_at(g, pattern)->pattern_id;
    o.lock_comp_texture = true;
    o.audition_texture = AUDITION_FLOW;
    o.simple_texture = false;
    o.bass_mode = bass_off ? BASS_OFF : BASS_ON;
    o.pad_mode = 1;
    o.pad_program = 89;
    if (borrowed) {
        o.secondary_dominant_prob = o.modal_interchange_prob = 1;
        o.harmony_layer = HARMONY_LAYER_BORROWED_CONNECTOR;
        o.harmony_l2_mask = HARMONY_L2_EXPLICIT | 7u;
    }
    return o;
}

static void stress_matrix(Fixture *f, Stats stats[2]) {
    const uint8_t programs[] = {89, 42, 95, 49};
    const uint8_t forms[] = {SONG_FORM_STANDARD, SONG_FORM_CYCLE_ARC, SONG_FORM_RONDO, SONG_FORM_SINGLE};
    for (int g = 0; g < GROOVE_FORM_COUNT; ++g) {
        const size_t patterns = ga_comp_pattern_count(g);
        for (size_t k = 0; k < patterns; ++k) for (unsigned mode = 0; mode < 4; ++mode) {
            GeneratorOptions o = stress_options(1000 + g*313 + k*17 + mode*97, g, k, false, true);
            o.rhythmic_displacement = mode & 1;
            o.drums_enabled = true;
            o.drum_fill_enabled = mode < 2;
            o.pad_program = programs[mode];
            o.song_assembly = forms[mode];
            o.tempo_bpm = mode & 1 ? 60 : 180;
            o.intro_mode = 1 + mode;
            o.outro_mode = 3 + mode;
            if (o.song_assembly == SONG_FORM_SINGLE) o.tpl = (g*7 + k) % TEMPLATE_COUNT;
            check_song(f, o, stats, false);
        }
        for (unsigned off = 0; off < 2; ++off) {
            for (int t = 0; t < TEMPLATE_COUNT; ++t) {
                GeneratorOptions o = stress_options(5000 + t*37 + g*13 + off*7, g, (t+off)%patterns, off, true);
                o.tpl = t;
                o.song_assembly = SONG_FORM_SINGLE;
                o.rhythmic_displacement = true;
                o.tempo_bpm = 160;
                check_song(f, o, stats, false);
            }
            for (size_t k = 0; k < patterns; ++k) {
                GeneratorOptions o = stress_options(9001 + g*53 + k*7 + off, g, k, off, true);
                o.song_assembly = SONG_FORM_STANDARD;
                o.drums_enabled = o.drum_fill_enabled = true;
                check_song(f, o, stats, false);
            }
            for (unsigned seed = 1; seed <= 120; ++seed) {
                GeneratorOptions o = stress_options(seed, g, 0, off, seed%4 == 0);
                o.drums_enabled = seed%3 != 0;
                o.drum_fill_enabled = seed%2 == 0;
                o.pad_program = seed%2 ? 89 : 95;
                o.song_assembly = seed%6 == 0 ? SONG_FORM_SINGLE : 1 + seed%5;
                if (o.song_assembly == SONG_FORM_SINGLE) o.tpl = seed % TEMPLATE_COUNT;
                check_song(f, o, stats, false);
            }
        }
    }
}

static void seed_matrix(Fixture *f, Stats stats[2], int n) {
    assert(n > 0 && n <= 999999);
    for (int seed = 1; seed <= n; ++seed) {
        GeneratorOptions o = resolve_seed_options(seed, -1);
        check_song(f,o,stats,false);
        o.simple_texture = !o.simple_texture;
        check_song(f,o,stats,false);
        o.simple_texture = false;
        o.pad_mode = 1;
        check_song(f,o,stats,false);
    }
    GeneratorOptions special = resolve_seed_options(298066,-1);
    check_song(f,special,stats,false);
    special.pad_mode = 1;
    check_song(f,special,stats,true);
}

int main(int argc, char **argv) {
    Fixture *f = calloc(1,sizeof(*f));
    assert(f);
    check_pad_boundaries(f);
    Stats stats[2] = {0};
    if (argc == 2 && !strcmp(argv[1], "--stress")) {
        stress_matrix(f, stats);
    } else {
        seed_matrix(f, stats, argc > 1 ? atoi(argv[1]) : 2000);
        if (argc == 3 && !strcmp(argv[2], "--matrix")) matrix(f, stats);
    }
    for (int j = 0; j < 2; ++j) {
        const Stats *r = stats + j;
        printf("width=%d takes=%zu blocks=%zu notes=%zu CC64=%zu CC11=%zu maxSong=%zu maxResidentAtPull=%zu "
               "maxDeferredSlots=%zu firstDeliveryByBar=%zu bytes=%zu\n", j ? 4 : 2, r->songs,
               r->blocks,r->notes,r->cc,r->cc11,r->max_total,r->max_live,r->max_slots_held,r->first_delivery,sizeof(f->work));
        printf("used/capacity drums=%zu/%u bass=%zu/%u comp=%zu/%u grips=%zu/%u openPad=%zu/%u pad=%zu/%u expression=%zu/%u\n",
               r->drums,ARR_DRUM_CAP,r->bass,ARR_BASS_CAP,r->comp,ARR_COMP_CAP,r->grips,ARR_GRIP_CAP,
               r->open_pad,ARR_PAD_CAP,r->pad,ARR_PAD_CAP,r->expression,ARR_EXPRESSION_CAP);
    }
    free(f);
    return 0;
}
