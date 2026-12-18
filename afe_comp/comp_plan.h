/* Shared by the workbench planner (WASM) and the native C17 export.
 * All bar positions are zero-based. No swing, MIDI or mutable song state here. */
#ifndef COMP_PLAN_H
#define COMP_PLAN_H
#include "gemini_comp.h"

enum { COMP_FREE, COMP_BED, COMP_PRIMARY, COMP_LIFT, COMP_ANSWER, COMP_OUTRO };

/* L3a chooses a two- or four-bar answer. The density never changes the role. */
static inline int comp_role(int section, int bar_in_section, int answer_bars) {
    if (section == COMP_PRIMARY) return COMP_PRIMARY;
    if (section == COMP_LIFT) return COMP_LIFT;
    if (section == COMP_ANSWER && bar_in_section >= 4 && bar_in_section < 4 + answer_bars) return COMP_ANSWER;
    if (section == COMP_OUTRO) return COMP_OUTRO;
    return COMP_BED;
}

/* Keep the existing theme draws. Mix all bits of the new outro stream before
 * the weighted draw so two salts modulo the same pool stay decorrelated. */
static inline uint32_t comp_role_seed(uint32_t seed, int role) {
    uint32_t x = seed ^ ((uint32_t)role * 0x9e3779b9u);
    if (role != COMP_OUTRO) return x;
    x = (x ^ (x >> 16)) * 0x85ebca6bu;
    x = (x ^ (x >> 13)) * 0xc2b2ae35u;
    return x ^ (x >> 16);
}

/* Cache only the base. Narrow, fill and solo are independent per-bar inputs. */
static inline int comp_plan_pattern(int groove, int row, uint32_t seed, int role, int density,
                                    int manual, int afe) {
    const ga_comp_pattern_t *locked = manual ? ga_comp_pattern_by_id(manual) : NULL;
    if (manual && (!locked || locked->gk_index != groove)) return 0;
    ga_comp_window_req_t r = {
        .gk_index = groove, .drum_row = row + 1, .preferred_afe_tex_id = 255,
        .exclude_straight_bossa = afe, .density_hint = density,
        .pattern_id = manual, .seed = seed
    };
    if (role && !r.pattern_id) {
        /* Reprises share the role's draw. Bar phase and performance dynamics stay local. */
        if (role == COMP_LIFT && groove < 2) role = COMP_PRIMARY;
        r.seed = comp_role_seed(seed, role);
        /* Register and hand weight remain local to each bar after this draw. */
        r.density_hint = (role == COMP_BED || role == COMP_OUTRO) ? 0 : role == COMP_LIFT ? 2 : 1;
        if (groove < 2) {
            switch (role) {
                case COMP_BED:
                case COMP_OUTRO:  r.lofi_role = GA_LOFI_ROLE_BED; break;
                case COMP_PRIMARY: r.lofi_role = GA_LOFI_ROLE_SUPPORT; break;
                case COMP_ANSWER:  r.lofi_role = GA_LOFI_ROLE_ANSWER; break;
                default: return 0;
            }
        }
    }
    return ga_comp_base_pattern(&r, NULL);
}

typedef struct {
    uint16_t pattern;
    uint8_t use;
} CompBarPlan;

/* L3a requests solo. The base score specifies whether it needs a companion.
 * A manual lock disables bar substitutions but keeps the host register. */
static inline CompBarPlan comp_plan_bar(uint16_t base, int locked, int solo, int fill, int narrow) {
    const uint8_t use = locked ? GA_REGULAR : solo ? GA_DRUMS_OFF : fill ? GA_DRUM_FILL : GA_REGULAR;
    return (CompBarPlan){ga_comp_bar_pattern(base, use, narrow != 0), use};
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
        if (g && (!bass || g->hand != GA_HAND_LH_ONLY)) return 1;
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
