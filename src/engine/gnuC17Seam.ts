// C mirror of seamPlanner.ts. Plan with immutable Step 2 slots in score order,
// then expand the caller-owned score once, right to left.
export const seamPlannerSource = `
enum { M3_KEEP, M3_CLASSIC, M3_DOM_PEDAL, M3_BACKDOOR, M3_EPIC, M3_DIM, M3_WALK, M3_COMMON };
typedef struct {
    const ChordSpec *prev, *tail, *head, *second, *third;
    uint32_t seed;
    int style, key;
    BassRegister bass_register;
    uint8_t mask, last_chorus;
    bool minor, buildup, loop, chorus, bridge, outro;
    bool has_backdoor, has_aeolian;
} M3Context;
typedef struct {
    const char *roman;
    TonalTagC op;
    uint16_t scale;
    uint8_t root, bass, quality, category;
} M3Slot;
typedef struct {
    M3Slot first, last; /* null first.roman retains the original downbeat */
    uint8_t kind;
    bool whole;
} M3Choice;

typedef struct {
    int section;
    M3Choice choice;
} M3BridgePivot;

static inline bool m3_dominant(const ChordSpec *ch) {
    return quality_has_dom7(ch->quality_id) ||
        (!l2_has_iv(ch->quality_id, 3) && quality_has_dom7_sus(ch->quality_id));
}

static inline uint8_t m3_local_color(const ChordSpec *ch) {
    const TonalTagC tag = ch->tonal_op.kind ? ch->tonal_op : ch->authored_tag;
    return tag.kind == TTAG_LOCAL_COLOR ? tag.a : LCOLOR_NONE;
}

static inline int m3_distance(int a, int b) {
    int d = pc12(a-b);
    return d > 6 ? 12-d : d;
}

static inline int m3_common(const ChordSpec *from, int root, ChordQualityId quality) {
    int shared = 0;
    for (size_t i = 0; i < from->interval_count && shared < 3; ++i)
        if (l2_has_iv(quality, from->rel_root + from->intervals[i] - root)) ++shared;
    return shared;
}

static inline void m3_consider(const M3Context *w, M3Choice *choice, int *best,
                               M3Choice candidate, int merit, int style_bonus) {
    if (w->chorus && candidate.kind == w->last_chorus) return;
    const M3Slot *entry = candidate.first.roman ? &candidate.first : &candidate.last;
    const ChordSpec *from = candidate.first.roman || candidate.whole ? w->prev : w->tail;
    int gap = m3_distance(from->rel_bass, entry->bass);
    if (gap == 6) return;
    int held = m3_common(from, entry->root, (ChordQualityId)entry->quality);
    if (candidate.first.roman && gap > 2 && !held) return;
    int score = merit + style_bonus + held + (gap <= 2 ? 2 : 0) - (gap > 3 ? 2 : 0);
    bool wins_tie = style_bonus && candidate.first.roman && choice->kind == M3_CLASSIC && !choice->first.roman;
    if (score > *best || (score == *best && wins_tie)) { *best = score; *choice = candidate; }
}

static inline bool m3_can_pivot(const M3Context *w, M3Slot target, int joined, int gap) {
    const ChordSpec *p = w->prev, *a = w->tail;
    if (joined || a->rel_bass != a->rel_root || a->rel_root != pc12(a->modal_shift+7) ||
        (a->l2_module && a->l2_module != 2)) return false;
    if (l2_is_minor_quality(p->quality_id) && pc12(a->rel_root-p->rel_root) == 5) return false;
    int entry = m3_distance(a->rel_bass, target.bass);
    return entry <= 2 && entry < gap && m3_distance(target.bass, w->head->rel_bass) < gap &&
        m3_common(a, target.root, (ChordQualityId)target.quality) > 0;
}

static inline M3Slot m3_target_dominant(const M3Context *w, int fifth, bool home, bool repeated_fifth) {
    const ChordSpec *x = w->head, *a = w->tail;
    bool x_minor = l2_is_minor_quality(x->quality_id);
    bool simple = repeated_fifth && w->style >= 3 && !x_minor;
    ChordQualityId quality;
    uint16_t scale;
    bool want_inversion;
    if (simple) { quality = QUAL_DOM7; scale = L2_SCALE_MIXOLYDIAN; want_inversion = true; }
    else l2_style_dom(w->style, x_minor, false, w->minor, &quality, &scale, &want_inversion);
    bool invert = l2_allows_1st_inv_bass(want_inversion, fifth, true,
                                        simple ? w->prev->rel_bass : a->rel_bass, a->rel_bass);
    return (M3Slot){home ? "V" : "V/X",
                    home ? ttag_home_dom() : ttag_ton(x->rel_root, x_minor, TPHASE_DOM_V, 2, 1),
                    scale, fifth, invert ? pc12(fifth+4) : fifth, quality,
                    home ? CAT_DIATONIC : CAT_SECONDARY_DOMINANT};
}

/* The shared arrival must have one octave in both M3 lines. */
static inline bool m3_seam_fits(const M3Context *w, int rise) {
    const ChordSpec *x = w->head, *y = w->second, *z = w->third;
    int low_pc = rise > 0 ? w->tail->rel_bass : x->rel_bass;
    int low = m3_line_low_midi(w->bass_register, w->key + low_pc, abs(rise));
    if (low < 0) return false;
    if (!y || y->l2_module != 3 || !z) return true;
    int drop = y->quality_id == QUAL_DIM7 ? 0 : pc12(x->rel_bass - z->rel_bass);
    int start = m3_line_low_midi(w->bass_register, w->key + x->rel_bass - drop, 0) + drop;
    return low + (rise > 0 ? rise : 0) == start;
}

static inline M3Choice m3_choose(const M3Context *w) {
    M3Choice choice = {0};
    const ChordSpec *p = w->prev, *a = w->tail, *x = w->head, *y = w->second, *z = w->third;
    if (!p || a->duration_beats != 4) return choice;
    int style = w->style, domain = x->modal_shift, degree = pc12(x->rel_root - domain);
    bool cross = domain != a->modal_shift, minor = w->minor;
    bool x_minor = l2_is_minor_quality(x->quality_id), a_minor = l2_is_minor_quality(a->quality_id);
    bool home = !degree && x_minor == minor;
    int fifth = pc12(x->rel_root + 7), change = pc12(x->rel_root - a->rel_root);
    bool same = a->rel_root == x->rel_root;
    bool repeated = p->rel_root == a->rel_root && l2_is_minor_quality(p->quality_id) == a_minor;
    bool written_v = m3_dominant(a), root_bass = a->rel_root == a->rel_bass && x->rel_root == x->rel_bass;
    if ((a_minor && l2_has_iv(a->quality_id, 6)) || (x_minor && l2_has_iv(x->quality_id, 6)) ||
        m3_dominant(x) || (!l2_has_iv(x->quality_id, 4) && !l2_has_iv(x->quality_id, 3)) ||
        x->rel_bass != x->rel_root || (a->l2_module && !a->modal_shift) || (same && a_minor != x_minor) ||
        (written_v && (change == 11 || (change == 2 && !x_minor))) ||
        (w->loop && same)) return choice;

    bool opens_ii_v = degree == 2 && x_minor && y && y->rel_root == pc12(domain+7) && m3_dominant(y);
    if (opens_ii_v && z && z->rel_root == domain) return choice;
    int joined = m3_common(a, x->rel_root, x->quality_id), bass_gap = m3_distance(a->rel_bass, x->rel_bass);
    int best = 17 + joined + (bass_gap <= 2 ? 2 : 0) + (opens_ii_v ? 6 : 0)
        + (w->outro ? 2 : 0) - (w->buildup ? 3 : 0) - (same ? 5 : 0) - (repeated ? 2 : 0);

    M3Slot strong = {minor ? "V7(b9)" : "V7", ttag_home_dom(),
                     minor ? L2_SCALE_PHRYGIAN_DOM : L2_SCALE_MIXOLYDIAN,
                     fifth, fifth, minor ? QUAL_DOM7B9 : QUAL_DOM7, CAT_DIATONIC};
    if (written_v && change == 5) {
        if (w->buildup && !cross && home && root_bass && !l2_has_iv(a->quality_id, 4))
            m3_consider(w, &choice, &best, (M3Choice){.kind=M3_CLASSIC, .last=strong}, 18, 0);
        return choice;
    }

    if (!cross && !w->loop && root_bass && !w->outro && style && p->l2_module != 3) {
        if (change == 2 && m3_seam_fits(w, 2)) {
            int mid = pc12(a->rel_root+1);
            if (!written_v || (style == 1 && m3_common(a, mid, QUAL_DIM7) >= 2)) {
                M3Slot dim = {"#dim7→", ttag_color(LCOLOR_PASSING), L2_SCALE_WH_DIM,
                              mid, mid, QUAL_DIM7, CAT_PASSING_CHROMATIC};
                m3_consider(w, &choice, &best, (M3Choice){.kind=M3_DIM, .last=dim},
                            17 + (w->bridge || style == 1 ? 3 : 0), 0);
            }
        }
        if (!written_v && style >= 2 && (change == 8 || change == 9) &&
            l2_has_iv(a->quality_id, 10) && m3_seam_fits(w, change-12)) {
            M3Slot walk = {"/♭7", ttag_color(LCOLOR_PASSING), a->chord_scale_intervals,
                           a->rel_root, pc12(a->rel_root+10), a->quality_id, CAT_PASSING_CHROMATIC};
            m3_consider(w, &choice, &best, (M3Choice){.kind=M3_WALK, .last=walk}, 18, 0);
        }
    }
    bool may_aim = home || (w->mask & HARMONY_L2_TONICIZE);
    if (!may_aim || (written_v && !cross)) return choice;

    bool natural = a->rel_root == fifth;
    M3Slot target = m3_target_dominant(w, fifth, home, natural && repeated);
    if (written_v && !m3_can_pivot(w, target, joined, bass_gap)) return choice;

    bool bound = lcolor_is_borrow(m3_local_color(a)) || m3_dominant(p) || p->l2_module ||
        (pc12(p->rel_root-domain) == 2 && l2_is_minor_quality(p->quality_id));
    if (natural && l2_has_iv(a->quality_id, 4)) {
        bool whole = repeated && !bound && !cross && p->rel_bass == a->rel_bass;
        m3_consider(w, &choice, &best, (M3Choice){.kind=M3_COMMON, .last=target, .whole=whole}, 21, 0);
    } else if (!opens_ii_v && !natural &&
               (home || same || cross || repeated || w->bridge || w->outro || (w->buildup && bass_gap > 2))) {
        m3_consider(w, &choice, &best, (M3Choice){.kind=M3_CLASSIC, .last=target},
                    home || cross || same ? 18 : 15, 0);
    }

    if (!home || cross || !w->buildup || !root_bass || bound || w->bridge || w->outro) return choice;
    int iv = pc12(domain+5), back = pc12(domain+10);
    unsigned draw = (w->seed * 0x85ebca6bu) >> 29;
    M3Slot prep = {minor ? "V7sus4" : "V9sus4", {0}, L2_SCALE_MIXOLYDIAN, fifth, fifth,
                   minor ? QUAL_DOM7SUS4 : QUAL_DOM9SUS4, CAT_DIATONIC};
    m3_consider(w, &choice, &best, (M3Choice){.kind=M3_CLASSIC, .first=prep, .last=strong},
                18, draw < 2 ? 4 : 0);
    if (style >= 2) {
        M3Slot pedal = {minor ? "iv7/V" : "IVmaj9/V", {0}, minor ? L2_SCALE_DORIAN : L2_SCALE_LYDIAN,
                        iv, fifth, minor ? QUAL_MIN7 : QUAL_MAJ9, CAT_DIATONIC};
        m3_consider(w, &choice, &best, (M3Choice){.kind=M3_DOM_PEDAL, .first=pedal, .last=strong},
                    18, draw >= 2 && draw < 5 ? 4 : 0);
    }
    if ((w->mask & HARMONY_L2_BORROW) && !domain) {
        bool keep_v = style == 1 && p->rel_root == iv && natural;
        if (style <= 2 && !minor && !w->has_backdoor && !keep_v) {
            TonalTagC op = ttag_color(LCOLOR_BACKDOOR);
            M3Slot iv9 = {"iv9", op, L2_SCALE_DORIAN, iv, iv, QUAL_MIN9, CAT_MODAL_INTERCHANGE};
            M3Slot b7 = {style == 1 ? "♭VII9#11" : "♭VII13", op, L2_SCALE_LYDIAN_DOM, back, back,
                         style == 1 ? QUAL_DOM9_SH11 : QUAL_FULL_DOM13, CAT_MODAL_INTERCHANGE};
            m3_consider(w, &choice, &best, (M3Choice){.kind=M3_BACKDOOR, .first=iv9, .last=b7},
                        18, draw >= 5 ? 5 : 0);
        }
        if (style >= 3 && !w->has_aeolian) {
            TonalTagC op = ttag_color(LCOLOR_AEOLIAN);
            int vi = pc12(domain+8);
            M3Slot b6 = {"♭VI", op, L2_SCALE_LYDIAN, vi, vi, QUAL_MAJ9, CAT_MODAL_INTERCHANGE};
            M3Slot b7 = {"♭VII", op, L2_SCALE_MIXOLYDIAN, back, back, QUAL_ADD9, CAT_MODAL_INTERCHANGE};
            m3_consider(w, &choice, &best, (M3Choice){.kind=M3_EPIC, .first=b6, .last=b7},
                        17, draw >= 5 ? 6 : 0);
        }
    }
    return choice;
}

static inline void m3_write_slot(ChordSpec *dst, const ChordSpec *src, const M3Slot *slot,
                                 uint8_t beats, uint8_t shift, uint8_t scope, uint8_t lift) {
    ChordSpec c = make_chord_q(src->cycle_index, beats, slot->root, slot->bass,
        (ChordQualityId)slot->quality, slot->roman, (ChordCategory)slot->category, "M3");
    const char *inv = slot->root == slot->bass ? "" : " (1转)";
    if (slot->op.kind == TTAG_HOME_DOM) {
        snprintf(c.roman, sizeof(c.roman), "V%.14s%s", c.quality, inv);
    } else if (slot->op.kind == TTAG_TONICIZATION) {
        static const char ESP_RODATA labels[2][12][5] = {
            {"I","bII","II","bIII","III","IV","#IV","V","bVI","VI","bVII","VII"},
            {"i","bii","ii","biii","iii","iv","#iv","v","bvi","vi","bvii","vii"}
        };
        int degree = pc12(slot->op.a-shift);
        snprintf(c.roman, sizeof(c.roman), "V/%s%s", labels[slot->op.c != 0][degree], inv);
    } else if (slot->category == CAT_PASSING_CHROMATIC && slot->root != slot->bass) {
        snprintf(c.roman, sizeof(c.roman), "%.18s/♭7", src->roman);
    }
    c.harmony_step = 3;
    c.chord_scale_intervals = slot->scale;
    c.tonal_op = slot->op;
    c.section_label = src->section_label;
    c.directive = src->directive;
    c.modal_shift = shift;
    if (shift) c.borrow_scope = scope;
    l2_set_energy(&c, src, lift);
    *dst = c;
}

typedef struct {
    M3Choice choice;
    size_t index;
    uint8_t shift, scope;
    bool buildup, bass_pivot;
} M3Edit;

static inline void m3_write(ChordSpec *downbeat, const M3Edit *edit) {
    const M3Choice *choice = &edit->choice;
    bool split = !choice->whole;
    ChordSpec *last = downbeat + split;
    m3_write_slot(last, downbeat, &choice->last, split ? 2 : 4, edit->shift, edit->scope,
                  edit->buildup ? (split ? 12 : 8) : 5);
    if (!split) return;
    if (choice->first.roman)
        m3_write_slot(downbeat, downbeat, &choice->first, 2, edit->shift, edit->scope, 8);
    else {
        downbeat->duration_beats = 2;
        downbeat->bass_pivot = edit->bass_pivot;
        if (edit->buildup) l2_set_energy(downbeat, downbeat, 8);
    }
}

static inline bool m3_apply_loop(ChordArray *out, size_t first, const GeneratorOptions *o, uint8_t mask) {
    size_t n = out->count - first;
    if (n < 2) return true;
    const ChordSpec *head = out->items + first;
    M3Context ctx = {
        .prev = head+n-2, .tail = head+n-1, .head = head,
        .second = head+1, .third = n > 2 ? head+2 : NULL,
        .seed = o->seed ^ 0x9e3779b9u, .style = o->groove_form / 2, .key = o->key_root_pc,
        .bass_register = MASTER_GROOVE_CONTRACTS[o->groove_form].bass_register,
        .mask = mask, .minor = is_minor_template(o->tpl), .loop = true
    };
    M3Edit edit = { .choice = m3_choose(&ctx), .index = out->count-1 };
    if (!edit.choice.kind) return true;
    if (!edit.choice.whole) {
        if (out->count >= out->capacity || n >= HARMONY_PLAN_SLOT_CAP) return false;
        ++out->count;
    }
    m3_write(out->items+edit.index, &edit);
    return true;
}

static inline bool m3_apply_song(ChordArray *out, size_t first, const GeneratorOptions *o, uint8_t mask,
                                 const PlannedSection *sections, int count, bool minor,
                                 const M3BridgePivot *pivot) {
    M3Edit edits[MAX_SONG_SECTIONS];
    if (count > MAX_SONG_SECTIONS || first > out->count || out->count > out->capacity) return false;
    int used = 0;
    uint8_t last_chorus = M3_KEEP;
    size_t end = first, extra = 0;
    for (int i = 0; i+1 < count; ++i) {
        const PlannedSection *s = sections+i, *next = s+1;
        size_t start = end;
        bool has_backdoor = false, has_aeolian = false;
        while (end < out->count && out->items[end].cycle_index == i) {
            uint8_t color = m3_local_color(out->items + end++);
            has_backdoor |= color == LCOLOR_BACKDOOR;
            has_aeolian |= color == LCOLOR_AEOLIAN;
        }
        if (end == start || end == out->count) return false;
        if (s->seam == SEAM_NONE || s->profile == SP_IN_DOM_HOLD || s->profile == SP_IN_VAMP_PEDAL)
            continue;
        ChordSpec *head = out->items+end;
        M3Context ctx = {
            .prev = end-start > 1 ? head-2 : NULL, .tail = head-1, .head = head,
            .second = end+1 < out->count && head[1].cycle_index == i+1 ? head+1 : NULL,
            .third = end+2 < out->count && head[2].cycle_index == i+1 ? head+2 : NULL,
            .seed = o->seed ^ (uint32_t)(i+1)*0x9e3779b9u, .style = o->groove_form / 2, .key = o->key_root_pc,
            .bass_register = MASTER_GROOVE_CONTRACTS[o->groove_form].bass_register,
            .mask = mask, .last_chorus = last_chorus, .minor = minor, .buildup = s->seam == SEAM_BUILDUP,
            .has_backdoor = has_backdoor, .has_aeolian = has_aeolian,
            .chorus = next->profile < SP_IN_NONE && next->label[0] == 'B',
            .bridge = next->profile == SP_C, .outro = next->profile >= SP_OUT_BUTTON
        };
        M3Choice choice = pivot->section == i ? pivot->choice : m3_choose(&ctx);
        if (!choice.kind) continue;
        if (ctx.chorus && ctx.buildup) last_chorus = choice.kind;
        edits[used++] = (M3Edit){choice, end-1, head->modal_shift, head->borrow_scope, ctx.buildup, pivot->section == i};
        if (!choice.whole) ++extra;
    }

    /* One additional slot per split, without allocation or a second score. */
    size_t src_end = out->count;
    if (extra > out->capacity-src_end || src_end-first > HARMONY_PLAN_SLOT_CAP-extra) return false;
    out->count += extra;
    size_t dst_end = out->count;
    while (used > 0) {
        const M3Edit *edit = &edits[--used];
        size_t after = edit->index + 1, span = src_end - after;
        dst_end -= span;
        if (dst_end != after)
            memmove(out->items+dst_end, out->items+after, span*sizeof(*out->items));
        dst_end -= edit->choice.whole ? 1u : 2u;
        if (dst_end != edit->index) out->items[dst_end] = out->items[edit->index];
        m3_write(out->items+dst_end, edit);
        src_end = edit->index;
    }
    return true;
}
`;
