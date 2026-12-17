/* Shared by the workbench planner (WASM) and the native C17 export.
 * All bar positions are zero-based. No swing, MIDI or mutable song state here. */
#ifndef COMP_PLAN_H
#define COMP_PLAN_H
#include "gemini_comp.h"

enum { COMP_FREE, COMP_BED, COMP_PRIMARY, COMP_LIFT, COMP_ANSWER };

/* Keep the two-bar answer away from the last pair (often a cadence or a fill). */
static inline int comp_role(int section, int bar_in_section, int simple) {
    (void)simple; /* Kept for existing callers. The part owns its role in both arrangements. */
    if (section == COMP_PRIMARY) return COMP_PRIMARY;
    if (section == COMP_LIFT) return COMP_LIFT;
    if (section == COMP_ANSWER && (bar_in_section == 4 || bar_in_section == 5)) return COMP_ANSWER;
    return COMP_BED;
}

static inline int comp_lofi_family(const ga_comp_pattern_t *p, int row) {
    if (p->bar_use != GA_REGULAR || !(p->row_mask & row)) return COMP_FREE;
    const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
    if (!s || (s->spec_flags & GA_SPEC_NARROW_FALLBACK)) return COMP_FREE;
    /* Let rolled chill textures (PT-00B 52ms Rhodes roll & PT-01A 38ms Felt roll)
     * share primary sections with dry/wide-10th hooks instead of starving in C bars 5-6. */
    if (p->pattern_id == 1010u) return COMP_PRIMARY;
    if (s->lofi_role == GA_LOFI_ROLE_BED) return COMP_BED;
    if (s->lofi_role == GA_LOFI_ROLE_SUPPORT) return COMP_PRIMARY;
    return COMP_ANSWER;
}

static inline int comp_plan_pattern(int groove, int row, uint32_t seed, int role, int density,
                                    int manual, int narrow, int afe) {
    const ga_comp_pattern_t *locked = manual ? ga_comp_pattern_by_id(manual) : NULL;
    ga_comp_window_req_t r = {
        .gk_index = groove, .drum_row = row + 1, .preferred_afe_tex_id = 255,
        .exclude_straight_bossa = afe, .density_hint = density,
        .pattern_id = locked && locked->gk_index == groove ? manual : 0,
        .reg_lo = groove < 2 ? 50 : 48, .reg_hi = narrow ? 60 : 72, .seed = seed
    };
    if (role && !r.pattern_id) {
        /* Reprises share the role's draw. Bar phase and performance dynamics stay local. */
        if (role == COMP_LIFT && groove < 2) role = COMP_PRIMARY;
        r.seed ^= (uint32_t)role * 0x9e3779b9u;
        /* Register and hand weight remain local to each bar after this draw. */
        r.density_hint = role == COMP_BED ? 0 : role == COMP_LIFT ? 2 : 1;
        if (groove < 2) {
            /* Respect the original Lo-Fi role metadata. LF-03 is a two-bar reply.
             * Reserve rolled support for the answer pair when a dry hook is needed. */
            const size_t n = ga_comp_pattern_count(groove);
            uint32_t total = 0;
            for (size_t i = 0; i < n; ++i) {
                const ga_comp_pattern_t *p = ga_comp_pattern_at(groove, i);
                if (comp_lofi_family(p, r.drum_row) == role) total += p->weight_x10;
            }
            const uint32_t draw = total ? (r.seed * 2654435761u) % total : 0;
            for (size_t i = 0; i < n && total; ++i) {
                const ga_comp_pattern_t *p = ga_comp_pattern_at(groove, i);
                if (comp_lofi_family(p, r.drum_row) != role) continue;
                total -= p->weight_x10;
                if (draw >= total) { r.pattern_id = p->pattern_id; break; }
            }
        }
    }
    return ga_comp_select_pattern(&r, NULL);
}

/* Check written attacks at the correct odd/even phase, after bass ownership.
 * A pure left-hand root on beat one does not authorize moving a later RH attack. */
static inline int comp_attack(int pattern, int bar, int units, int bass) {
    const ga_comp_pattern_t *p = ga_comp_pattern_by_id(pattern);
    if (!p) return 0;
    const int at = (bar & 1) * GA_COMP_UNITS_PER_BAR + units;
    for (uint16_t i = 0; i < p->event_count; ++i) {
        if (p->events[i].at_units != at) continue;
        const ga_comp_gesture_t *g = ga_comp_gesture_for_event(pattern, i);
        if (!bass || !g || g->hand != GA_HAND_LH_ONLY) return 1;
    }
    return 0;
}

/* Return the accepted lead in 480 PPQN. An existing 4& replaces a proposed
 * 4a so a syncopated block never gets a second, sixteenth-spaced attack. */
static inline int comp_pickup_ticks(int prev, int pattern, int bar, int bass, int request, int simple) {
    (void)simple; /* An authored upbeat survives a lighter grip. */
    if (!request || bar <= 0) return 0;
    const int on_one = comp_attack(pattern, bar, 0, bass);
    const int upbeat = comp_attack(prev, bar - 1, 10500, bass);
    /* Preserve the whole descending/ascending tag at 4e, 4& and 4a. */
    if (upbeat && comp_attack(prev, bar - 1, 11250, bass)) return 0;
    if (!on_one) {
        /* The written LH root belongs to the bassist. A quiet mid-register
         * substitute, when playable, must still meet it on beat one. */
        if (bass && comp_attack(pattern, bar, 0, 0)) return 0;
        /* Keep the entire destination rhythm. Only revoice an existing upbeat,
         * never invent one in an authored rest or break a written turnaround. */
        if (!upbeat || prev != pattern) return 0;
        return 240;
    }
    return upbeat ? 240 : request;
}
#endif
