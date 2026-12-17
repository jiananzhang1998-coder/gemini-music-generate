/* Embedded in the generated workbench header after the four part writers.
 * The caller owns the workspace, options, clock and immutable arrangement plan.
 * Bind the workspace to scratch memory, never the generation task stack.
 * One cursor per take. No event buffer depends on song duration. */
enum {
    ARR_DRUM_CAP = 144, ARR_BASS_CAP = 96, ARR_COMP_CAP = 352,
    ARR_GRIP_CAP = 272, ARR_PAD_CAP = 40, ARR_EXPRESSION_CAP = 96, /* 4 bars × 8 slots × 3 points */
    ARR_BAR_TICKS = 1920, ARR_BEAT_TICKS = 480
};

typedef enum {
    ARR_DONE = 0, ARR_BLOCK, ARR_INVALID, ARR_DRUM_FULL, ARR_BASS_FULL,
    ARR_COMP_FULL, ARR_PAD_FULL, ARR_ORDER_ERROR, ARR_SCORE_FULL
} ArrangementStatus;

/* The bar range describes how far writing advanced. Closed Bass/Comp slots
 * may lag behind, e.g. while a pedal voice is still deciding whether to tie.
 * Each track is an ordered prefix. Views expire on the next call. */
typedef struct {
    uint16_t first_bar, end_bar, first_slot, end_slot;
    uint32_t first_tick; /* Straight position at ARR_BEAT_TICKS (480 PPQN). */
    bool final;
    const DrumEvent *drums;
    const PianoNoteEvent *bass, *comp, *pad;
    size_t drum_count, bass_count, comp_count, pad_count;
    const PadExpressionPoint *expression;
    size_t expression_count;
} ArrangementBlock;

typedef struct {
    const ChordArray *score;
    const GeneratorOptions *options;
    const MasterClockBus *clock;
    uint16_t bars, width, bar, slot, committed;
    uint32_t written_tick, committed_tick;
    ArrangementStatus status;
    bool score_only;
    DrumWriteState drum_writer;
    BassWriteState bass_writer;
    CompWriteState comp_writer;
    PadWriteState pad_writer;
    DrumArray drums;
    NoteArray bass, comp, grips, open_pad, pad;
    PadExpressionBuffer expression;
    ArrangementBlock issued;
} ArrangementCursor;

typedef struct {
    ArrangementCursor cursor;
    PadExpressionPoint expression[ARR_EXPRESSION_CAP];
    DrumEvent drums[ARR_DRUM_CAP];
    PianoNoteEvent bass[ARR_BASS_CAP], comp[ARR_COMP_CAP], grips[ARR_GRIP_CAP];
    PianoNoteEvent open_pad[ARR_PAD_CAP], pad[ARR_PAD_CAP];
} ArrangementStream;

_Static_assert(sizeof(ArrangementStream) <= 40u * 1024u, "stream workspace exceeds 40 KiB");

static inline uint32_t arrangement_slot_ticks(const ChordSpec *ch) {
    return (uint32_t)lroundf((float)ch->duration_beats * ARR_BEAT_TICKS);
}

ATTR_WARN_UNUSED static inline bool arrangement_stream_begin(ArrangementStream *work,
        const ChordArray *score, const GeneratorOptions *o, const MasterClockBus *clock, int width) {
    if (!work) return false;
    ArrangementCursor *s = &work->cursor;
    memset(s, 0, sizeof(*s));
    s->status = ARR_INVALID;
    if (!score || !o || !clock || !score->items || !score->count || score->count > 320 ||
        (width != 2 && width != 4)) return false;
    uint32_t total = 0;
    for (size_t i = 0; i < score->count; ++i) {
        const ChordSpec *ch = &score->items[i];
        if (!(ch->duration_beats > 0 && ch->duration_beats <= 256)) return false;
        const uint32_t duration = arrangement_slot_ticks(ch);
        if (!duration) return false;
        total += duration;
    }
    s->bars = (uint16_t)((total + ARR_BAR_TICKS - 1) / ARR_BAR_TICKS);
    s->width = (uint16_t)width;
    s->score = score;
    s->clock = clock;
    s->options = o;
    s->expression = (PadExpressionBuffer){work->expression, 0, ARR_EXPRESSION_CAP};
    s->drums = (DrumArray){work->drums, 0, ARR_DRUM_CAP, true};
    s->bass = (NoteArray){work->bass, 0, ARR_BASS_CAP, true};
    s->comp = (NoteArray){work->comp, 0, ARR_COMP_CAP, true};
    s->grips = (NoteArray){work->grips, 0, ARR_GRIP_CAP, true};
    s->open_pad = (NoteArray){work->open_pad, 0, ARR_PAD_CAP, true};
    s->pad = (NoteArray){work->pad, 0, ARR_PAD_CAP, true};
    s->status = ARR_BLOCK;
    return true;
}

static inline void arrangement_drop_notes(NoteArray *part, size_t n) {
    if (!n) return;
    part->count -= n;
    memmove(part->items, part->items+n, part->count * sizeof(*part->items));
}

/* A co-owned interval can end on different ticks in the straight and
 * performed clocks. Keep it until it is behind both, including retriggers. */
static inline bool arrangement_note_done(const PianoNoteEvent *n, uint32_t before) {
    return n->grid_tick + n->grid_duration <= before &&
        lroundf(((float)n->start_beat + (float)n->duration_beats) * ARR_BEAT_TICKS) <= (long)before;
}

static inline size_t arrangement_slot_limit(const NoteArray *part, uint32_t before, size_t stop) {
    for (size_t i = 0; i < part->count; ++i) {
        const PianoNoteEvent *n = part->items + i;
        if (n->chord_index < stop && !arrangement_note_done(n, before)) stop = n->chord_index;
    }
    return stop;
}

static inline size_t arrangement_closed_keys(const NoteArray *part, size_t slot) {
    size_t n = 0;
    while (n < part->count && part->items[n].chord_index < slot) ++n;
    return n;
}

/* On failure nothing from this pull is published. Reinitialize to retry.
 * No caller-owned output is consumed until the caller requests more. */
static inline ArrangementStatus arrangement_advance(
        ArrangementStream *work, ArrangementBlock *out, WrittenBuffer *page) {
    if (!out || (work && out == &work->cursor.issued)) return ARR_INVALID;
    *out = (ArrangementBlock){0};
    if (!work) return ARR_INVALID;
    ArrangementCursor *s = &work->cursor;
    if (s->score_only != (page != NULL)) return ARR_INVALID;
    if (s->status != ARR_BLOCK) return s->status;
    const ChordArray *score = s->score;
    const GeneratorOptions *o = s->options;
    const MasterClockBus *clock = s->clock;
    const ArrangementBlock *prev = &s->issued;
    if (prev->final) return s->status = ARR_DONE;
    if (prev->drum_count) {
        s->drums.count -= prev->drum_count;
        memmove(s->drums.items, s->drums.items + prev->drum_count, s->drums.count * sizeof(DrumEvent));
    }
    arrangement_drop_notes(&s->bass, prev->bass_count);
    arrangement_drop_notes(&s->comp, prev->comp_count);
    arrangement_drop_notes(&s->pad, prev->pad_count);

    const uint16_t end_bar = s->bar + s->width < s->bars ? s->bar + s->width : s->bars;
    const bool final = end_bar == s->bars;
    const uint32_t boundary = end_bar * ARR_BAR_TICKS;
    while (s->slot < score->count && s->written_tick < boundary)
        s->written_tick += arrangement_slot_ticks(&score->items[s->slot++]);

    /* The following Comp grip can affect the last PAD release. Comp itself
     * needs one unedited grip beyond that, with the actual Bass underneath. */
    size_t comp_end = s->slot + (s->slot < score->count);
    size_t bass_end = comp_end + (comp_end < score->count);
    if (!render_drum_range(score, s->bars, o, clock, &s->drums, &s->drum_writer, end_bar, 0, page))
        return s->status = ARR_DRUM_FULL;
    if (!apply_bass_range(score, s->bars, o, clock, &s->bass, &s->bass_writer, bass_end, 0, page))
        return s->status = ARR_BASS_FULL;
    if (!write_comp_range(&s->bass, o->audition_texture, score, s->bars, o, clock, &s->comp,
                           &s->comp_writer, comp_end, &s->grips, page))
        return s->status = ARR_COMP_FULL;
    s->expression.count = 0;
    if (!write_pad_until(score, s->bars, &s->bass, &s->comp, o, &s->open_pad, &s->pad_writer, s->slot, &s->expression))
        return s->status = ARR_PAD_FULL;
    if (!page) perform_pad_expression(&s->expression, 0, o, clock);
    const size_t ready = pad_closed_count(&s->pad_writer, &s->open_pad, final);
    if (ready) {
        const size_t first = s->pad.count;
        if (ready > s->pad.capacity - first) return s->status = ARR_PAD_FULL;
        memcpy(s->pad.items + first, s->open_pad.items, ready * sizeof(PianoNoteEvent));
        s->pad.count += ready;
        pad_consume(&s->pad_writer, &s->open_pad, ready);
        if (page) {
            for (size_t i = first; i < s->pad.count; ++i) {
                const PianoNoteEvent *n = &s->pad.items[i];
                WrittenAttack *a = written_attack(page, WR_PAD, n);
                if (!a) return s->status = ARR_SCORE_FULL;
                a->lift = n->pad_release;
            }
        } else if (!perform_pad_range(&s->bass, &s->comp, o, clock, &s->pad, first, s->bars))
            return s->status = ARR_PAD_FULL;
    }

    /* Keep one beat for the next pickup, swing, hand offsets and reattack
     * gap. A held PAD additionally protects its actual Bass/Comp context. */
    const uint32_t safe = boundary - ARR_BEAT_TICKS;
    size_t closed = s->slot;
    size_t drums = s->drums.count, pad = s->pad.count;
    if (!final) {
        uint32_t before = safe;
        for (size_t i = 0; i < s->open_pad.count; ++i) {
            const PianoNoteEvent *n = s->open_pad.items+i;
            const uint32_t start = n->grid_tick > ARR_BEAT_TICKS ? n->grid_tick-ARR_BEAT_TICKS : 0;
            if (before > start) before = start;
            if (closed > n->chord_index) closed = n->chord_index;
        }
        closed = arrangement_slot_limit(&s->bass, before, closed);
        closed = arrangement_slot_limit(&s->comp, before, closed);
        drums = 0;
        while (drums < s->drums.count) {
            const DrumEvent *d = s->drums.items + drums;
            if (lroundf(((float)d->start_beat + (float)d->duration_beats) * ARR_BEAT_TICKS) > (long)safe) break;
            ++drums;
        }
        pad = 0;
        while (pad < s->pad.count && arrangement_note_done(s->pad.items+pad, before)) ++pad;
    }
    if (closed < s->committed) return s->status = ARR_ORDER_ERROR;
    *out = (ArrangementBlock){
        .first_bar = s->bar, .end_bar = end_bar, .final = final,
        .first_slot = s->committed, .end_slot = (uint16_t)closed, .first_tick = s->committed_tick,
        .drums = s->drums.items, .drum_count = drums,
        .bass = s->bass.items, .bass_count = arrangement_closed_keys(&s->bass, closed),
        .comp = s->comp.items, .comp_count = arrangement_closed_keys(&s->comp, closed),
        .expression = s->expression.items, .expression_count = s->expression.count,
        .pad = s->pad.items, .pad_count = pad
    };
    while (s->committed < closed)
        s->committed_tick += arrangement_slot_ticks(&score->items[s->committed++]);
    s->bar = end_bar;
    s->issued = *out;
    return ARR_BLOCK;
}

ATTR_WARN_UNUSED static inline ArrangementStatus arrangement_stream_next(
        ArrangementStream *work, ArrangementBlock *out) {
    return arrangement_advance(work, out, NULL);
}

/* L3-only pull. The writer may deliver early Bass/Comp attacks and late PAD
 * holds. The bar range tracks progress, never ownership of an attack. Keep
 * every successful page until ARR_DONE; discard the whole job on failure.
 * The expression view expires on the next pull. Its grid_tick is authoritative. */
typedef struct {
    uint16_t first_bar, end_bar;
    const WrittenAttack *notes;
    size_t count;
    const PadExpressionPoint *expression;
    size_t expression_count;
} ArrangementWrittenBlock;

ATTR_WARN_UNUSED static inline bool arrangement_score_begin(ArrangementStream *work,
        const ChordArray *score, const GeneratorOptions *o, const MasterClockBus *clock, int width) {
    if (!arrangement_stream_begin(work, score, o, clock, width)) return false;
    /* Leave UINT32_MAX for an absent bound in 60000 units/beat. */
    if ((uint64_t)work->cursor.bars * 4 * 60000 >= UINT32_MAX) {
        work->cursor.status = ARR_INVALID;
        return false;
    }
    work->cursor.score_only = true;
    return true;
}

ATTR_WARN_UNUSED static inline ArrangementStatus arrangement_score_next(ArrangementStream *work,
        WrittenAttack *storage, size_t capacity, ArrangementWrittenBlock *out) {
    if (!out) return ARR_INVALID;
    *out = (ArrangementWrittenBlock){0};
    if (!work || !storage || !capacity) return ARR_INVALID;
    WrittenBuffer page = {.notes = storage, .capacity = capacity};
    ArrangementBlock step;
    ArrangementStatus status = arrangement_advance(work, &step, &page);
    if (status != ARR_BLOCK) {
        if (page.overflow) return work->cursor.status = ARR_SCORE_FULL;
        return status;
    }
    *out = (ArrangementWrittenBlock){step.first_bar, step.end_bar, storage, page.count,
                                    step.expression, step.expression_count};
    return ARR_BLOCK;
}

/* L4 host adapter. Every committed harmony slot is visited once, including
 * empty ones. Always send the initial light-pedal reset exactly once. */
static inline void arrangement_block_pedal(const ArrangementStream *work, const ArrangementBlock *block,
                                            CompPedalSink emit, void *user) {
    if (!work || work->cursor.score_only || !block || !emit || block->end_bar <= block->first_bar) return;
    const ArrangementCursor *s = &work->cursor;
    /* A successful pull may have no committed slots yet. Only that live view
     * owns the reset, never the zeroed result of a failed or finished pull. */
    if (s->status != ARR_BLOCK || block->end_bar != s->bar || block->comp != s->issued.comp) return;
    if (!block->first_bar) emit(0, 24, user);
    render_comp_pedal_range(block->comp, block->comp_count, block->first_slot, block->end_slot,
                            block->first_tick, s->score, s->options, s->clock, emit, user);
}
