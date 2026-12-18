#include "gemini_comp.h"
#include "comp_plan.h"

#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond, ...)                                                       \
    do {                                                                       \
        if (!(cond)) {                                                         \
            fprintf(stderr, "FAIL [%s:%d]: ", __FILE__, __LINE__);             \
            fprintf(stderr, __VA_ARGS__);                                      \
            fprintf(stderr, "\n");                                             \
            return 1;                                                          \
        }                                                                      \
    } while (0)

typedef struct {
    uint8_t  gk_index;
    const char *label;
    uint16_t rec_odd_mask;
    uint16_t rec_even_mask;
    uint16_t avoid_mask;
    bool     solo_fill_allowed;
} gk_contract_t;

static uint16_t step_bit(int s) {
    return (uint16_t)(1u << (unsigned)s);
}

static const gk_contract_t k_gk_contracts[10] = {
    { 0, "GK-00 Lo-fi Boom Bap",   (uint16_t)((1u<<2)|(1u<<6)|(1u<<10)|(1u<<14)), (uint16_t)((1u<<2)|(1u<<6)|(1u<<10)|(1u<<15)), (uint16_t)((1u<<4)|(1u<<12)), false },
    { 1, "GK-01 Lo-fi Halftime",   (uint16_t)((1u<<2)|(1u<<6)|(1u<<14)),          (uint16_t)((1u<<6)|(1u<<10)),                    (uint16_t)(1u<<8),            false },
    { 2, "GK-02 Jazz 4-Feel",      (uint16_t)((1u<<2)|(1u<<6)|(1u<<14)),          (uint16_t)((1u<<2)|(1u<<10)),                    (uint16_t)((1u<<0)|(1u<<8)),  false },
    { 3, "GK-03 Jazz 2-Feel",      (uint16_t)((1u<<2)|(1u<<6)|(1u<<10)|(1u<<14)), (uint16_t)((1u<<2)|(1u<<6)|(1u<<12)),            (uint16_t)((1u<<4)|(1u<<12)), false },
    { 4, "GK-04 R&B Neo-Soul",     (uint16_t)((1u<<3)|(1u<<6)|(1u<<10)|(1u<<14)), (uint16_t)((1u<<3)|(1u<<6)|(1u<<11)),            (uint16_t)((1u<<4)|(1u<<12)), false },
    { 5, "GK-05 R&B Halftime",     (uint16_t)((1u<<3)|(1u<<6)|(1u<<13)),          (uint16_t)((1u<<6)|(1u<<11)|(1u<<14)),           (uint16_t)(1u<<8),            false },
    { 6, "GK-06 Pop Studio",       (uint16_t)((1u<<2)|(1u<<6)|(1u<<10)|(1u<<14)), (uint16_t)((1u<<2)|(1u<<6)|(1u<<10)),            (uint16_t)(1u<<14),           false },
    { 7, "GK-07 Pop 16th Ballad",  (uint16_t)((1u<<3)|(1u<<7)|(1u<<10)|(1u<<14)), (uint16_t)((1u<<3)|(1u<<7)|(1u<<11)),            (uint16_t)((1u<<4)|(1u<<12)), false },
    { 8, "GK-08 Pianosong Acou.",  (uint16_t)((1u<<2)|(1u<<8)|(1u<<10)|(1u<<14)), (uint16_t)((1u<<2)|(1u<<6)|(1u<<10)),            (uint16_t)(1u<<14),           true  },
    { 9, "GK-09 Pianosong Cine.",  (uint16_t)((1u<<3)|(1u<<6)|(1u<<11)|(1u<<14)), (uint16_t)((1u<<6)|(1u<<11)),                    (uint16_t)(1u<<8),            true  }
};

/* Pitch-class-preserving close/rootless voicing realizer inside [lo, hi] (NEVER clamps pitch!) */
typedef struct {
    const char *name;
    uint8_t root_pc;
    uint8_t bass_pc;
    uint8_t pc_count;
    uint8_t pcs[5]; /* ordered by harmonic priority: 3rd, 7th, 9th/color, root, 5th */
} test_chord_t;

static int realize_voicing_in_window(
    const test_chord_t *ch,
    uint8_t lo,
    uint8_t hi,
    uint8_t target_voices,
    uint8_t out_midis[4]
) {
    uint8_t count = 0u;
    for (uint8_t i = 0u; i < ch->pc_count && count < target_voices && count < 4u; ++i) {
        uint8_t pc = ch->pcs[i];
        int chosen = -1;
        /* Pick highest octave in [lo, hi] that keeps voicing compact & ascending */
        for (int m = (int)lo; m <= (int)hi; ++m) {
            if ((uint8_t)(m % 12) == pc) {
                if (chosen < 0) {
                    chosen = m;
                }
            }
        }
        if (chosen >= 0) {
            bool dup = false;
            for (uint8_t j = 0u; j < count; ++j) {
                if (out_midis[j] == (uint8_t)chosen) {
                    dup = true;
                }
            }
            if (!dup) {
                out_midis[count++] = (uint8_t)chosen;
            }
        }
    }
    /* Sort ascending */
    for (uint8_t i = 0u; i < count; ++i) {
        for (uint8_t j = (uint8_t)(i + 1u); j < count; ++j) {
            if (out_midis[j] < out_midis[i]) {
                uint8_t tmp = out_midis[i];
                out_midis[i] = out_midis[j];
                out_midis[j] = tmp;
            }
        }
    }
    return (int)count;
}

static test_chord_t transpose_chord(const test_chord_t *base, uint8_t semitones) {
    test_chord_t out = *base;
    out.root_pc = (uint8_t)((base->root_pc + semitones) % 12u);
    out.bass_pc = (uint8_t)((base->bass_pc + semitones) % 12u);
    for (uint8_t i = 0u; i < base->pc_count; ++i) {
        out.pcs[i] = (uint8_t)((base->pcs[i] + semitones) % 12u);
    }
    return out;
}

static int test_structural_and_api_bounds(void) {
    /* Boundary checks on unknown GK / out-of-range ordinals / unknown IDs */
    CHECK(ga_comp_pattern_count(10u) == 0u, "gk 10 must return 0");
    CHECK(ga_comp_pattern_count(255u) == 0u, "gk 255 must return 0");
    CHECK(ga_comp_pattern_at(10u, 0u) == NULL, "gk 10 ordinal 0 must return NULL");
    CHECK(ga_comp_pattern_by_id(0u) == NULL, "unknown id 0 must return NULL");
    CHECK(ga_comp_pattern_by_id(9999u) == NULL, "unknown id 9999 must return NULL");
    CHECK(ga_comp_voice_spec_by_id(9999u) == NULL, "unknown spec id must return NULL");
    CHECK(ga_comp_gesture_for_event(9999u, 0u) == NULL, "unknown gesture must return NULL");

    const size_t total = ga_comp_total_pattern_count();
    CHECK(total == 102u, "expected 102 total patterns (62 reg + 20 fill + 10 drums-off + 10 narrow), got %zu", total);
    CHECK(ga_comp_voice_spec_count() == total, "voice_spec count %zu must equal total patterns %zu",
          ga_comp_voice_spec_count(), total);

    size_t core_count = 0u;
    size_t afe_adopted_count = 0u;
    size_t fill_count = 0u;
    size_t drums_off_count = 0u;
    size_t narrow_count = 0u;

    for (uint8_t gk = 0u; gk < 10u; ++gk) {
        const size_t cnt = ga_comp_pattern_count(gk);
        CHECK(cnt >= 8u, "GK-%02u must have >= 8 patterns, got %zu", gk, cnt);
        CHECK(ga_comp_pattern_at(gk, cnt) == NULL, "out-of-range ordinal must return NULL");

        bool has_row_a = false, has_row_b = false;
        bool has_reg = false, has_fill = false, has_do = false, has_narrow = false;

        for (size_t i = 0u; i < cnt; ++i) {
            const ga_comp_pattern_t *p = ga_comp_pattern_at(gk, i);
            CHECK(p != NULL, "valid ordinal returned NULL");
            CHECK(p->gk_index == gk, "pattern %u gk mismatch", p->pattern_id);
            CHECK(p->total_units == 24000u, "pattern %u total_units must be 24000", p->pattern_id);
            CHECK(p->event_count > 0u, "pattern %u must have >0 events", p->pattern_id);
            CHECK(p->events != NULL, "pattern %u events NULL", p->pattern_id);
            CHECK(p->weight_x10 > 0u, "pattern %u weight must be >0", p->pattern_id);
            CHECK((p->row_mask & GA_BOTH_ROWS) != 0u, "pattern %u empty row_mask", p->pattern_id);
            CHECK(ga_comp_pattern_by_id(p->pattern_id) == p, "by_id lookup mismatch for %u", p->pattern_id);

            if (p->row_mask & GA_ROW_A) has_row_a = true;
            if (p->row_mask & GA_ROW_B) has_row_b = true;

            const ga_comp_voice_spec_t *spec = ga_comp_voice_spec_by_id(p->pattern_id);
            CHECK(spec != NULL, "missing voice_spec for pattern %u", p->pattern_id);
            CHECK(spec->rh_max_midi <= 72u, "pattern %u (%s) RH ceiling %u exceeds C5(72) Lead boundary!",
                  p->pattern_id, spec->code, spec->rh_max_midi);
            CHECK(spec->rh_min_midi >= 48u && spec->rh_min_midi < spec->rh_max_midi,
                  "pattern %u invalid RH register %u..%u", p->pattern_id, spec->rh_min_midi, spec->rh_max_midi);
            if (spec->style == GA_STYLE_LOFI) {
                CHECK(spec->rh_min_midi >= 50u, "Lo-fi pattern %u (%s) must respect foundation #4 D3(50) floor",
                      p->pattern_id, spec->code);
            }
            if (spec->fill_companion_id != 0u) {
                const ga_comp_pattern_t *fc = ga_comp_pattern_by_id(spec->fill_companion_id);
                CHECK(fc != NULL && fc->bar_use == GA_DRUM_FILL && fc->gk_index == gk,
                      "pattern %u invalid fill_companion_id %u", p->pattern_id, spec->fill_companion_id);
            }
            if (spec->drums_off_id != 0u) {
                const ga_comp_pattern_t *dc = ga_comp_pattern_by_id(spec->drums_off_id);
                CHECK(dc != NULL && dc->bar_use == GA_DRUMS_OFF && dc->gk_index == gk,
                      "pattern %u invalid drums_off_id %u", p->pattern_id, spec->drums_off_id);
            }
            if (spec->narrow_variant_id != 0u) {
                const ga_comp_voice_spec_t *ns = ga_comp_voice_spec_by_id(spec->narrow_variant_id);
                CHECK(ns != NULL && (ns->spec_flags & GA_SPEC_NARROW_FALLBACK) != 0u,
                      "pattern %u invalid narrow_variant_id %u", p->pattern_id, spec->narrow_variant_id);
            }

            if (p->bar_use == GA_REGULAR && !(spec->spec_flags & GA_SPEC_NARROW_FALLBACK)) {
                has_reg = true;
                if (spec->origin == GA_ORIGIN_GEMINI_CORE_NEW || spec->origin == GA_ORIGIN_GEMINI_CORE_VARIANT) {
                    core_count++;
                } else if (spec->origin == GA_ORIGIN_AFE_REUSE_BODY) {
                    afe_adopted_count++;
                }
            } else if (p->bar_use == GA_DRUM_FILL) {
                has_fill = true;
                fill_count++;
            } else if (p->bar_use == GA_DRUMS_OFF) {
                has_do = true;
                drums_off_count++;
            } else if (spec->spec_flags & GA_SPEC_NARROW_FALLBACK) {
                has_narrow = true;
                narrow_count++;
            }

            /* Check strict event ordering, positive dur, bounds, velocity, op_flags */
            for (uint16_t e_idx = 0u; e_idx < p->event_count; ++e_idx) {
                const ga_comp_event_t *e = &p->events[e_idx];
                CHECK(e->dur_units > 0u, "pattern %u ev %u dur must be >0", p->pattern_id, e_idx);
                CHECK(e->at_units < p->total_units, "pattern %u ev %u at out of range", p->pattern_id, e_idx);
                CHECK((uint32_t)e->at_units + (uint32_t)e->dur_units <= (uint32_t)p->total_units,
                      "pattern %u ev %u at(%u)+dur(%u) exceeds total_units(%u)",
                      p->pattern_id, e_idx, e->at_units, e->dur_units, p->total_units);
                CHECK(e->velocity >= 1u && e->velocity <= 127u,
                      "pattern %u ev %u invalid velocity %u", p->pattern_id, e_idx, e->velocity);
                CHECK(e->op_flags <= 1u, "pattern %u ev %u invalid op_flags %u", p->pattern_id, e_idx, e->op_flags);
                if (e_idx > 0u) {
                    CHECK(e->at_units >= p->events[e_idx - 1u].at_units,
                          "pattern %u ev %u not monotonic (%u < %u)",
                          p->pattern_id, e_idx, e->at_units, p->events[e_idx - 1u].at_units);
                }
            }
        }

        CHECK(has_row_a && has_row_b, "GK-%02u must cover both Row A and Row B", gk);
        CHECK(has_reg && has_fill && has_do && has_narrow,
              "GK-%02u must have Regular, DrumFill, DrumsOff, and Narrow patterns", gk);
    }

    CHECK(core_count == 30u, "expected 30 Gemini core textures, got %zu", core_count);
    CHECK(afe_adopted_count == 15u, "expected 15 distinct AFE adopted textures, got %zu", afe_adopted_count);
    CHECK(fill_count == 20u, "expected 20 DrumFill companions, got %zu", fill_count);
    CHECK(drums_off_count == 10u, "expected 10 DrumsOff companions, got %zu", drums_off_count);
    CHECK(narrow_count == 10u, "expected 10 Narrow companions, got %zu", narrow_count);

    size_t ordinal = 0;
    for (uint8_t gk = 0; gk < 10; ++gk) {
        for (size_t i = 0; i < ga_comp_pattern_count(gk); ++i) {
            const ga_comp_pattern_t *p = ga_comp_pattern_at(gk, i);
            const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
            CHECK(s->texture_family >= GA_TEXTURE_BLOCK && s->texture_family <= GA_TEXTURE_HYBRID,
                  "%s missing texture family", s->code);
            CHECK((s->solo_policy == GA_SOLO_SELF_SUFFICIENT && !s->drums_off_id) ||
                  (s->solo_policy == GA_SOLO_SWITCH_COMPANION && s->drums_off_id),
                  "%s invalid solo policy", s->code);
            CHECK(s->min_attack_voices && s->min_attack_voices <= s->norm_attack_voices &&
                  s->norm_attack_voices <= s->max_attack_voices && s->max_attack_voices <= 4,
                  "bad RH contract on %s", s->code);
            unsigned left = 0, anchors = 0;
            for (unsigned j = 0; j < p->event_count; ++j) {
                const ga_comp_gesture_t *g = ga_comp_gesture_for_event(p->pattern_id, j);
                CHECK(g && g == ga_comp_gesture_at(ordinal++), "%s missing gesture %u", s->code, j);
                CHECK(g->hand <= GA_HAND_LH_ONLY && g->gesture <= GA_GEST_ALBERTI &&
                      g->step_role >= GA_STEP_GRIP && g->step_role <= GA_STEP_RETURN &&
                      g->voice_count && g->voice_count <= 4, "%s incomplete gesture %u", s->code, j);
                CHECK((g->hand == GA_HAND_LH_ONLY) == (g->gesture == GA_GEST_LH_10TH_STEP) &&
                      (g->hand != GA_HAND_RH_ONLY) == (g->step_role >= GA_STEP_BASS_ANCHOR),
                      "%s invalid hand/step pairing %u", s->code, j);
                CHECK(!(g->flags & GA_GEST_ACCENT) || (g->hand != GA_HAND_LH_ONLY &&
                      !(g->flags & (GA_GEST_LIGHT_REPLY | GA_GEST_LENGTHEN_REPLY))),
                      "%s contradictory accent/reply at %u", s->code, j);
                if (g->hand != GA_HAND_LH_ONLY) {
                    CHECK(g->voice_count >= s->min_attack_voices && g->voice_count <= s->max_attack_voices,
                          "%s width at %u", s->code, j);
                }
                if (g->hand != GA_HAND_RH_ONLY) ++left;
                if (g->step_role == GA_STEP_BASS_ANCHOR) ++anchors;
                if (g->gesture == GA_GEST_ROLL_UP)
                    CHECK(g->finger_gap_ms >= 5 && g->finger_gap_ms <= 60, "%s roll gap", s->code);
            }
            CHECK((!left) == (s->lh_mode == GA_LH_NONE) && (!left || anchors >= 2),
                  "%s LH ownership not explicit", s->code);
            CHECK(!ga_comp_gesture_for_event(p->pattern_id, p->event_count), "gesture bounds");
        }
    }
    CHECK(ordinal == ga_comp_gesture_count() && !ga_comp_gesture_at(ordinal), "incomplete gesture count");

    printf("[PASS] Structural, ABI, 10 GK x 20 Rows, 30 Core + 15 AFE + 17 Signature rhythms + 40 Companions\n");
    return 0;
}

static int test_groove2_pocket_avoid_and_fills(void) {
    bool rnb04_even_1a_hit = false;
    int lofi00_rec_hits = 0;

    for (uint8_t gk = 0u; gk < 10u; ++gk) {
        const gk_contract_t *c = &k_gk_contracts[gk];
        for (size_t i = 0u; i < ga_comp_pattern_count(gk); ++i) {
            const ga_comp_pattern_t *p = ga_comp_pattern_at(gk, i);
            const ga_comp_voice_spec_t *spec = ga_comp_voice_spec_by_id(p->pattern_id);

            if (p->bar_use == GA_REGULAR) {
                int avoid_hits = 0;
                int rec_hits = 0;
                for (uint16_t e_idx = 0u; e_idx < p->event_count; ++e_idx) {
                    const uint16_t u = p->events[e_idx].at_units;
                    const int bar = u / 12000;
                    const int in_bar = u % 12000;
                    const int step = in_bar / 750;
                    CHECK(in_bar % 750 == 0, "pattern %u ev %u not on straight 16th grid (%u)", p->pattern_id, e_idx, u);
                    const uint16_t bit = step_bit(step);
                    if (c->avoid_mask & bit) {
                        avoid_hits++;
                    } else if ((bar == 0 ? c->rec_odd_mask : c->rec_even_mask) & bit) {
                        rec_hits++;
                    }
                    if (gk == 4u && bar == 1 && step == 3) {
                        rnb04_even_1a_hit = true;
                    }
                }
                CHECK(avoid_hits == 0, "%s pattern %u (%s) struck %d avoid steps!",
                      c->label, p->pattern_id, spec->code, avoid_hits);
                if (gk == 0u) {
                    lofi00_rec_hits += rec_hits;
                }
            } else if (p->bar_use == GA_DRUM_FILL) {
                int beat4_heads = 0;
                for (uint16_t e_idx = 0u; e_idx < p->event_count; ++e_idx) {
                    const int in_bar = p->events[e_idx].at_units % 12000;
                    if (in_bar >= 9000) {
                        beat4_heads++;
                    }
                }
                if (!c->solo_fill_allowed) {
                    CHECK(beat4_heads == 0, "%s fill %u (%s) must have ZERO Beat-4 heads, got %d",
                          c->label, p->pattern_id, spec->code, beat4_heads);
                } else {
                    CHECK(beat4_heads >= 4, "%s fill %u (%s) must provide Beat-4 piano solo turnaround",
                          c->label, p->pattern_id, spec->code);
                }
            }
        }
    }

    CHECK(lofi00_rec_hits > 0, "Lo-fi GK-00 must fix baseline 0/180 rec hits");
    CHECK(rnb04_even_1a_hit, "R&B GK-04 must lock Bar-10 even-bar step 3 (1a = 14250u)");

    printf("[PASS] Groove 2.0 Pocket Audit: 0 avoid collisions across all regular/narrow patterns, "
           "GK-00..07 Fill 0 Beat-4 collisions, GK-08/09 Beat-4 solo verified, R&B 04A 1a locked\n");
    return 0;
}

static int test_transposition_narrow_and_lofi_floor(void) {
    /* Reference chords: Dm7, G7, Cmaj7, Fmaj9, C/G (slash bass G handled by Bass/LH) */
    const test_chord_t base_chords[5] = {
        { "Dm7",   2, 2, 4, { 5, 0, 9, 2, 0 } },   /* F, C, A, D */
        { "G7",    7, 7, 4, { 11, 5, 2, 7, 0 } },  /* B, F, D, G */
        { "Cmaj7", 0, 0, 4, { 4, 11, 7, 0, 0 } },  /* E, B, G, C */
        { "Fmaj9", 5, 5, 5, { 9, 7, 4, 0, 5 } },   /* A, G(9), E(7), C(5), F(1) */
        { "C/G",   0, 7, 3, { 4, 7, 0, 0, 0 } }    /* E, G, C (bass=G) */
    };

    for (uint8_t semi = 0u; semi < 12u; ++semi) {
        for (size_t ci = 0u; ci < 5u; ++ci) {
            test_chord_t ch = transpose_chord(&base_chords[ci], semi);
            uint8_t midis[4];

            /* 1. General 48..72 (C3..C5): ZERO notes > 72 */
            int n_std = realize_voicing_in_window(&ch, 48u, 72u, 3u, midis);
            CHECK(n_std == 3, "std voicing failed on %s +%u", ch.name, semi);
            for (int k = 0; k < n_std; ++k) {
                CHECK(midis[k] >= 48u && midis[k] <= 72u, "std MIDI %u outside 48..72", midis[k]);
            }

            /* 2. Lo-fi foundation #4 floor 50..72 (D3..C5) */
            int n_lofi = realize_voicing_in_window(&ch, 50u, 72u, 3u, midis);
            CHECK(n_lofi == 3, "lofi 50..72 voicing failed on %s +%u", ch.name, semi);
            for (int k = 0; k < n_lofi; ++k) {
                CHECK(midis[k] >= 50u && midis[k] <= 72u, "lofi MIDI %u outside 50..72", midis[k]);
            }

            /* 3. Pianosong PLANNED_UNKNOWN narrow 48..60 (C3..C4): 3 distinct ascending PCs */
            int n_narrow = realize_voicing_in_window(&ch, 48u, 60u, 3u, midis);
            CHECK(n_narrow == 3, "narrow 48..60 voicing failed on %s +%u", ch.name, semi);
            for (int k = 0; k < n_narrow; ++k) {
                CHECK(midis[k] >= 48u && midis[k] <= 60u, "narrow MIDI %u outside 48..60", midis[k]);
                if (k > 0) {
                    CHECK(midis[k] > midis[k - 1], "narrow voicing not strictly ascending");
                    CHECK((midis[k] % 12u) != (midis[k - 1] % 12u), "duplicate PC in Piano Flow narrow route");
                }
            }
        }
    }

    printf("[PASS] 12-Key Transposition, C3-C5 Hard Ceiling (0 notes >72), Lo-fi D3(50) Floor, "
           "and Pianosong C3-C4(48-60) 3-PC Flow Route\n");
    return 0;
}

static int test_parity_intrabar_chord_polyphony_roll_and_drumsoff(void) {
    /* 1. Odd-length section (3-bar intro -> Chorus starts at 0-based song bar 3 = Even phase!)
     *    Plus intra-bar chord split at beat 2 (6000u: Dm7 -> G7). */
    const ga_comp_pattern_t *rnb04 = ga_comp_pattern_by_id(1040u); /* PT-04A */
    CHECK(rnb04 != NULL, "missing PT-04A");
    const int song_bar = 3; /* 0-based bar 3 -> Even bar phase [12000, 23999]! */
    const uint16_t phase_start = (uint16_t)((song_bar & 1) ? 12000u : 0u);
    const uint16_t phase_end = (uint16_t)(phase_start + 12000u);
    int chord0_hits = 0, chord1_hits = 0;
    bool hit_1a_in_chorus_bar1 = false;

    for (uint16_t i = 0u; i < rnb04->event_count; ++i) {
        const ga_comp_event_t *e = &rnb04->events[i];
        if (e->at_units < phase_start || e->at_units >= phase_end) continue;
        uint16_t rel = (uint16_t)(e->at_units - phase_start);
        uint16_t chord_end = (rel < 6000u) ? 6000u : 12000u;
        uint16_t clipped_dur = (rel + e->dur_units > chord_end) ? (uint16_t)(chord_end - rel) : e->dur_units;
        CHECK(clipped_dur > 0u, "intra-bar clipped dur must be >0");
        if (rel < 6000u) chord0_hits++;
        else chord1_hits++;
        if (rel == 2250u) hit_1a_in_chorus_bar1 = true;
    }
    CHECK(chord0_hits > 0 && chord1_hits > 0, "intra-bar chord split must trigger both chords");
    CHECK(hit_1a_in_chorus_bar1, "odd-length intro transition must read Even-bar phase (1a)");

    /* 3. Rolled chord crossing key beat without spurious new group-head */
    const uint16_t roll_ids[3] = { 1001u, 1031u, 1050u }; /* PT-00B, PT-03B, PT-05A */
    for (size_t r = 0u; r < 3u; ++r) {
        const ga_comp_pattern_t *p = ga_comp_pattern_by_id(roll_ids[r]);
        const ga_comp_voice_spec_t *spec = ga_comp_voice_spec_by_id(roll_ids[r]);
        CHECK(p != NULL && spec != NULL && (spec->spec_flags & GA_SPEC_CONTAINS_ROLL) != 0u,
              "roll pattern %u missing flag", roll_ids[r]);
        bool found_roll_gest = false;
        for (uint16_t i = 0u; i < p->event_count; ++i) {
            const ga_comp_gesture_t *g = ga_comp_gesture_for_event(roll_ids[r], i);
            if (g && g->gesture == GA_GEST_ROLL_UP && g->finger_gap_ms >= 24u) {
                found_roll_gest = true;
                /* Verify roll holds smoothly across Beat 2 (3000u) or Beat 3 (6000u) without new head on avoid */
                uint32_t end_u = (uint32_t)p->events[i].at_units + (uint32_t)p->events[i].dur_units;
                if (roll_ids[r] == 1001u && p->events[i].at_units == 4500u) {
                    CHECK(end_u > 6000u, "PT-00B 2& roll must sustain cleanly across Beat 3");
                } else if (roll_ids[r] == 1031u && p->events[i].at_units == 0u) {
                    CHECK(end_u > 3000u, "PT-03B Beat-1 roll must sustain cleanly across Beat-2 avoid");
                }
            }
        }
        CHECK(found_roll_gest, "roll pattern %u missing GA_GEST_ROLL_UP side-table entry", roll_ids[r]);
    }

    /* 4. Full-song Drums-Off (8 bars) across all 10 GKs */
    for (uint8_t gk = 0u; gk < 10u; ++gk) {
        const uint16_t do_id = (uint16_t)(3000u + (uint16_t)gk * 10u);
        const ga_comp_pattern_t *p = ga_comp_pattern_by_id(do_id);
        CHECK(p != NULL && p->bar_use == GA_DRUMS_OFF, "missing GA_DRUMS_OFF for GK-%02u", gk);
        for (int bar = 0; bar < 8; ++bar) {
            uint16_t b0 = (uint16_t)((bar & 1) ? 12000u : 0u);
            uint16_t b1 = (uint16_t)(b0 + 12000u);
            int bar_events = 0;
            for (uint16_t e = 0u; e < p->event_count; ++e) {
                if (p->events[e].at_units >= b0 && p->events[e].at_units < b1) {
                    bar_events++;
                }
            }
            CHECK(bar_events >= 2, "Drums-Off GK-%02u bar %d has insufficient phrasing (%d events)", gk, bar, bar_events);
        }
    }

    printf("[PASS] Song-Absolute Parity, Intra-Bar Chord Split, "
           "Roll Crossing Key Beats Without New Head, Full-Song Drums-Off (10/10 GKs)\n");
    return 0;
}

static uint16_t pc_mask1(uint8_t a) {
    return (uint16_t)(1u << (a % 12u));
}

static ga_comp_chord_t make_dm9(uint8_t is_final) {
    ga_comp_chord_t c;
    memset(&c, 0, sizeof(c));
    c.root_pc = 2u; c.bass_pc = 2u; /* D */
    c.third_pc = 5u; /* F */
    c.seventh_pc = 0u; /* C */
    c.stable_pc_mask = (uint16_t)(pc_mask1(2u) | pc_mask1(5u) | pc_mask1(9u) | pc_mask1(0u));
    c.color_pc_mask = pc_mask1(4u); /* E(9) */
    c.chord_pc_mask = (uint16_t)(c.stable_pc_mask | c.color_pc_mask);
    c.key_scale_mask = (uint16_t)(pc_mask1(0u)|pc_mask1(2u)|pc_mask1(4u)|pc_mask1(5u)|pc_mask1(7u)|pc_mask1(9u)|pc_mask1(11u));
    c.is_final_chord = is_final;
    return c;
}

static ga_comp_chord_t make_g13(uint8_t is_final) {
    ga_comp_chord_t c;
    memset(&c, 0, sizeof(c));
    c.root_pc = 7u; c.bass_pc = 7u; /* G */
    c.third_pc = 11u; /* B */
    c.seventh_pc = 5u; /* F */
    c.stable_pc_mask = (uint16_t)(pc_mask1(7u) | pc_mask1(11u) | pc_mask1(2u) | pc_mask1(5u));
    c.color_pc_mask = (uint16_t)(pc_mask1(9u) | pc_mask1(4u)); /* A(9), E(13) */
    c.chord_pc_mask = (uint16_t)(c.stable_pc_mask | c.color_pc_mask);
    c.key_scale_mask = (uint16_t)(pc_mask1(0u)|pc_mask1(2u)|pc_mask1(4u)|pc_mask1(5u)|pc_mask1(7u)|pc_mask1(9u)|pc_mask1(11u));
    c.is_final_chord = is_final;
    return c;
}

static ga_comp_chord_t make_cmaj9(uint8_t is_final) {
    ga_comp_chord_t c;
    memset(&c, 0, sizeof(c));
    c.root_pc = 0u; c.bass_pc = 0u; /* C */
    c.third_pc = 4u; /* E */
    c.seventh_pc = 11u; /* B */
    c.stable_pc_mask = (uint16_t)(pc_mask1(0u) | pc_mask1(4u) | pc_mask1(7u) | pc_mask1(11u));
    c.color_pc_mask = pc_mask1(2u); /* D(9) */
    c.chord_pc_mask = (uint16_t)(c.stable_pc_mask | c.color_pc_mask);
    c.key_scale_mask = (uint16_t)(pc_mask1(0u)|pc_mask1(2u)|pc_mask1(4u)|pc_mask1(5u)|pc_mask1(7u)|pc_mask1(9u)|pc_mask1(11u));
    c.is_final_chord = is_final;
    return c;
}

static ga_comp_chord_t make_fmaj9(uint8_t is_final) {
    ga_comp_chord_t c;
    memset(&c, 0, sizeof(c));
    c.root_pc = 5u; c.bass_pc = 5u; /* F */
    c.third_pc = 9u; /* A */
    c.seventh_pc = 4u; /* E */
    c.stable_pc_mask = (uint16_t)(pc_mask1(5u) | pc_mask1(9u) | pc_mask1(0u) | pc_mask1(4u));
    c.color_pc_mask = pc_mask1(7u); /* G(9) */
    c.chord_pc_mask = (uint16_t)(c.stable_pc_mask | c.color_pc_mask);
    c.key_scale_mask = (uint16_t)(pc_mask1(0u)|pc_mask1(2u)|pc_mask1(4u)|pc_mask1(5u)|pc_mask1(7u)|pc_mask1(9u)|pc_mask1(10u));
    c.is_final_chord = is_final;
    return c;
}

static ga_comp_chord_t make_gadd9_over_f(uint8_t is_final) {
    ga_comp_chord_t c;
    memset(&c, 0, sizeof(c));
    c.root_pc = 7u; c.bass_pc = 5u; /* G/F */
    c.third_pc = 11u; /* B */
    c.seventh_pc = 5u; /* F in bass */
    c.stable_pc_mask = (uint16_t)(pc_mask1(7u) | pc_mask1(11u) | pc_mask1(2u) | pc_mask1(5u));
    c.color_pc_mask = pc_mask1(9u); /* A(9) */
    c.chord_pc_mask = (uint16_t)(c.stable_pc_mask | c.color_pc_mask);
    c.key_scale_mask = (uint16_t)(pc_mask1(0u)|pc_mask1(2u)|pc_mask1(4u)|pc_mask1(5u)|pc_mask1(7u)|pc_mask1(9u)|pc_mask1(11u));
    c.is_final_chord = is_final;
    return c;
}

static ga_comp_chord_t make_a7b9_over_cs(uint8_t is_final) {
    ga_comp_chord_t c;
    memset(&c, 0, sizeof(c));
    c.root_pc = 9u; c.bass_pc = 1u; /* A7(b9)/C# */
    c.third_pc = 1u; /* C# */
    c.seventh_pc = 7u; /* G */
    c.stable_pc_mask = (uint16_t)(pc_mask1(9u) | pc_mask1(1u) | pc_mask1(4u) | pc_mask1(7u));
    c.color_pc_mask = pc_mask1(10u); /* Bb(b9) */
    c.chord_pc_mask = (uint16_t)(c.stable_pc_mask | c.color_pc_mask);
    c.key_scale_mask = (uint16_t)(pc_mask1(2u)|pc_mask1(4u)|pc_mask1(5u)|pc_mask1(7u)|pc_mask1(9u)|pc_mask1(10u)|pc_mask1(1u));
    c.is_final_chord = is_final;
    return c;
}

static void fmt_midi_name(uint8_t midi, char out[8]) {
    static const char *k_names[12] = {
        "C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"
    };
    int oct = ((int)midi / 12) - 1;
    snprintf(out, 8u, "%s%d", k_names[midi % 12u], oct);
}

static void fmt_note_flags(uint8_t flags, char out[32]) {
    out[0] = '\0';
    if (flags & GA_NOTE_GROUP_HEAD) strcat(out, "HEAD");
    if (flags & GA_NOTE_ROLL_MEMBER) {
        if (out[0]) strcat(out, "|");
        strcat(out, "ROLL");
    }
    if (flags & GA_NOTE_GRACE) {
        if (out[0]) strcat(out, "|");
        strcat(out, "GRACE");
    }
    if (flags & GA_NOTE_TRANSITION) {
        if (out[0]) strcat(out, "|");
        strcat(out, "TRANS");
    }
    if (flags & GA_NOTE_CROSS_TIE_OK) {
        if (out[0]) strcat(out, "|");
        strcat(out, "TIE");
    }
    if (flags & GA_NOTE_RELEASE_BEFORE_SNARE) {
        if (out[0]) strcat(out, "|");
        strcat(out, "REL_SNR");
    }
    if (flags & GA_NOTE_ACCENT) {
        if (out[0]) strcat(out, "|");
        strcat(out, "ACC");
    }
    if (!out[0]) strcpy(out, "-");
}

static int verify_rendered_notes_safety(
    const ga_comp_window_req_t *req,
    const ga_comp_render_result_t *meta,
    const ga_comp_note_out_t *notes,
    int n
) {
    CHECK(n >= 0, "render returned error %d", n);
    CHECK((size_t)n == meta->note_count, "return count %d != meta->note_count %zu", n, meta->note_count);

    for (int i = 0; i < n; ++i) {
        const ga_comp_note_out_t *a = &notes[i];
        if (a->hand == GA_HAND_LH_ONLY) {
            CHECK(a->midi >= (req->actual_bass_midi ? req->actual_bass_midi + 5u : 36u) && a->midi <= meta->voicing.eff_hi,
                  "LH inner note[%d] midi %u outside LH register [36, %u] (pat %u)",
                  i, a->midi, meta->voicing.eff_hi, meta->used_pattern_id);
        } else {
            CHECK(a->midi >= meta->voicing.eff_lo && a->midi <= meta->voicing.eff_hi,
                  "note[%d] midi %u outside [%u, %u] (pat %u)",
                  i, a->midi, meta->voicing.eff_lo, meta->voicing.eff_hi, meta->used_pattern_id);
        }
        CHECK(a->midi <= 72u, "note[%d] midi %u exceeds C5(72)", i, a->midi);
        CHECK(a->velocity >= 28u && a->velocity <= 118u, "note[%d] vel %u out of range", i, a->velocity);
        CHECK(a->start_units < req->window_dur_units, "note[%d] start %u >= win %u", i, a->start_units, req->window_dur_units);
        CHECK(a->dur_units > 0u, "note[%d] zero dur", i);
        CHECK((uint32_t)a->start_units + (uint32_t)a->dur_units <= (uint32_t)req->window_dur_units,
              "note[%d] exceeds window end", i);

        if (req->actual_bass_midi > 0u) {
            CHECK(a->midi >= req->actual_bass_midi + 4u,
                  "note[%d] midi %u clashes with actual_bass %u", i, a->midi, req->actual_bass_midi);
            int bass_diff = (int)a->midi - (int)req->actual_bass_midi;
            CHECK(bass_diff != 13 && bass_diff != 25,
                  "note[%d] midi %u forms b9 over bass %u", i, a->midi, req->actual_bass_midi);
        }

        if (i > 0) {
            const ga_comp_note_out_t *prev = &notes[i - 1];
            bool ordered = (a->start_units > prev->start_units) ||
                           (a->start_units == prev->start_units && a->roll_offset_ms > prev->roll_offset_ms) ||
                           (a->start_units == prev->start_units && a->roll_offset_ms == prev->roll_offset_ms && a->midi >= prev->midi);
            CHECK(ordered, "notes out of canonical order at %d", i);
        }

        /* Group head & anti-muddy interval check against simultaneous notes */
        int heads_in_group = 0;
        for (int j = 0; j < n; ++j) {
            if (notes[j].group_id == a->group_id && (notes[j].flags & GA_NOTE_GROUP_HEAD)) {
                heads_in_group++;
            }
            if (j <= i) continue;
            if (notes[j].midi == a->midi) {
                CHECK((uint32_t)a->start_units + (uint32_t)a->dur_units <= (uint32_t)notes[j].start_units,
                      "same-MIDI overlap on pitch %u (%u+%u > %u)",
                      a->midi, a->start_units, a->dur_units, notes[j].start_units);
            }
            if (!(a->flags & GA_NOTE_GRACE) && !(notes[j].flags & GA_NOTE_GRACE) &&
                notes[j].start_units == a->start_units) {
                uint8_t lo = (a->midi < notes[j].midi) ? a->midi : notes[j].midi;
                uint8_t gap = (uint8_t)(a->midi < notes[j].midi ? (notes[j].midi - a->midi) : (a->midi - notes[j].midi));
                CHECK(gap != 1u, "semitone at MIDI %u in arch %u", lo, meta->used_arch);
                if (a->hand == GA_HAND_RH_ONLY && notes[j].hand == GA_HAND_RH_ONLY)
                    CHECK(gap <= 14u, "right-hand span %u", gap);
                CHECK(!(gap == 2u && lo < 50u), "illegal low M2 (%u,%u)", lo, lo + 2u);
            }
        }
        CHECK(heads_in_group == 1, "group %u has %d GROUP_HEADs (expected 1)", a->group_id, heads_in_group);
    }
    return 0;
}

/* Compare the fingers actually emitted (including sustained keys from prior
 * attacks), not the pitch-class count or a sum of declared widths. */
static int test_rendered_textures(void) {
    unsigned cases = 0, kept = 0, switched = 0;
    for (uint8_t gk = 0; gk < 10; ++gk) {
        for (size_t p = 0; p < ga_comp_pattern_count(gk); ++p) {
            const ga_comp_pattern_t *pat = ga_comp_pattern_at(gk, p);
            const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(pat->pattern_id);
            bool norm_heard = false;
            for (unsigned bar = 0; bar < 2; ++bar)
            for (unsigned ext = 0; ext < 2; ++ext)
            for (unsigned narrow = 0; narrow < 2; ++narrow)
            for (unsigned harmony = 0; harmony < 3; ++harmony)
            for (unsigned short_win = 0; short_win < 2; ++short_win) {
                ga_comp_chord_t ch = harmony == 0 ? make_dm9(0) :
                    harmony == 1 ? make_gadd9_over_f(0) : make_a7b9_over_cs(0);
                ga_comp_window_req_t req = {
                    .gk_index = gk, .drum_row = GA_ROW_A, .song_bar = bar,
                    .window_dur_units = short_win ? 3000 : GA_COMP_UNITS_PER_BAR,
                    .pattern_id = pat->pattern_id, .pattern_resolved = 1, .bar_use = pat->bar_use,
                    .chord = ch, .actual_bass_midi = ext ? 36 + ch.bass_pc : 0,
                    .allow_lh_inner = !ext, .reg_hi = narrow ? 60 : 72
                };
                ga_comp_render_result_t meta;
                ga_comp_note_out_t notes[64];
                int n = ga_comp_render_window(&req, NULL, notes, 64, &meta);
                CHECK(n >= 0 && (unsigned)n == meta.total_generated &&
                      !verify_rendered_notes_safety(&req, &meta, notes, n),
                      "%s safety bar=%u ext=%u narrow=%u harmony=%u short=%u", s->code, bar, ext, narrow, harmony, short_win);
                ++cases;
                if (short_win) {
                    /* A one-beat slice through the LH pickup must retain the
                     * harmony even when its first written RH finger is later. */
                    if (!harmony && s->lh_mode == GA_LH_WIDE_10TH_FLOW) {
                        uint16_t heard = 0;
                        for (int i = 0; i < n; ++i)
                            if (notes[i].hand == GA_HAND_RH_ONLY) heard |= pc_mask1(notes[i].midi);
                        const uint16_t guides = ga_comp_guide_mask(&ch);
                        CHECK((heard & guides) == guides, "%s short LH pickup lost guides", s->code);
                    }
                    continue;
                }
                CHECK(n && meta.used_pattern_id == pat->pattern_id, "%s missing full bar", s->code);
                int prev = -1, singles = 0, changes = 0, pairs = 0, attacks = 0;
                int first_lh = -1, moved = 0;
                for (int i = 0; i < n; ++i) {
                    const ga_comp_note_out_t *a = &notes[i];
                    if (a->hand == GA_HAND_LH_ONLY) {
                        if (first_lh < 0) first_lh = a->midi;
                        moved |= first_lh != a->midi;
                        if (ext) CHECK(a->midi >= req.actual_bass_midi + 5 && a->midi % 12 != ch.bass_pc,
                                       "%s competes with Bass", s->code);
                    }
                    int held = 0;
                    for (int j = 0; j < n; ++j) {
                        const ga_comp_note_out_t *b = &notes[j];
                        if (b->start_units > a->start_units || b->start_units + b->dur_units <= a->start_units ||
                            (b->flags & GA_NOTE_GRACE)) continue;
                        ++held;
                        if (a->hand != b->hand && !(a->flags & GA_NOTE_GRACE)) {
                            int gap = abs((int)a->midi - b->midi);
                            CHECK(gap > 1 && gap != 13 && gap != 25, "%s LH/RH %u vs %u", s->code, a->midi, b->midi);
                        }
                    }
                    CHECK(held <= s->peak_held_keys, "%s held %d > %u", s->code, held, s->peak_held_keys);
                }
                if (!ext) CHECK(first_lh == 36 + ch.bass_pc, "%s bass %d vs pc %u", s->code, first_lh, ch.bass_pc);
                if (s->lh_mode == GA_LH_WIDE_10TH_FLOW && !harmony)
                    CHECK(moved, "%s stagnant LH bar=%u ext=%u narrow=%u", s->code, bar, ext, narrow);
                for (unsigned j = 0; j < pat->event_count; ++j) {
                    const ga_comp_event_t *e = &pat->events[j];
                    if (e->at_units / GA_COMP_UNITS_PER_BAR != bar) continue;
                    const ga_comp_gesture_t *g = ga_comp_gesture_for_event(pat->pattern_id, j);
                    int rh = 0, pitch = 0;
                    for (int i = 0; i < n; ++i) {
                        if (notes[i].start_units != e->at_units % GA_COMP_UNITS_PER_BAR ||
                            notes[i].hand != GA_HAND_RH_ONLY || (notes[i].flags & GA_NOTE_GRACE)) continue;
                        ++rh;
                        pitch = notes[i].midi;
                    }
                    const int expected = g->hand == GA_HAND_LH_ONLY ? 0 : g->voice_count;
                    CHECK(rh <= expected && (rh == expected || rh >= meta.voicing.phase1_count),
                          "%s event %u gave %d RH fingers instead of %d", s->code, j, rh, expected);
                    if (!rh) continue;
                    ++attacks;
                    if (!narrow && !harmony) {
                        CHECK(rh >= s->min_attack_voices && rh <= s->max_attack_voices,
                              "%s actual width %d", s->code, rh);
                        norm_heard |= rh == s->norm_attack_voices;
                    }
                    if (rh == 1) {
                        ++singles;
                        if (prev >= 0) { ++pairs; changes += prev != pitch; }
                        prev = pitch;
                    } else prev = -1;
                }
                if (!harmony && s->texture_family == GA_TEXTURE_BROKEN_ARP) {
                    CHECK(singles * 3 >= attacks * 2 && pairs && changes * 4 >= pairs * 3,
                          "%s singles %d/%d, moves %d/%d", s->code, singles, attacks, changes, pairs);
                }
                if (pat->bar_use != GA_REGULAR || (s->spec_flags & GA_SPEC_NARROW_FALLBACK) || harmony) continue;
                req.pattern_resolved = 0;
                req.bar_use = GA_DRUMS_OFF;
                ga_comp_note_out_t other[64];
                int m = ga_comp_render_window(&req, NULL, other, 64, &meta);
                CHECK(m > 0 && verify_rendered_notes_safety(&req, &meta, other, m) == 0, "%s solo safety", s->code);
                if (s->solo_policy == GA_SOLO_SELF_SUFFICIENT) {
                    CHECK(meta.used_pattern_id == pat->pattern_id && m == n, "%s lost its solo texture", s->code);
                    for (int i = 0; i < m; ++i) CHECK(other[i].midi == notes[i].midi && other[i].hand == notes[i].hand &&
                        other[i].start_units == notes[i].start_units, "%s changed solo fingers", s->code);
                    ++kept;
                } else {
                    CHECK(meta.used_pattern_id == s->drums_off_id, "%s wrong solo companion", s->code);
                    ++switched;
                }
            }
            CHECK(norm_heard, "%s never reaches norm width %u", s->code, s->norm_attack_voices);
        }
    }
    CHECK(cases == 102 * 48 && kept + switched == 62 * 8 && kept && switched, "incomplete texture matrix");
    printf("[PASS] %u real windows, %u retained and %u switched solo bars\n", cases, kept, switched);
    return 0;
}

/* The same two alterations fit horizontally in a pendulum. A single
 * surviving finger in a quarter-beat pickup must instead state the grip. */
static int test_altered_window_budget(void) {
    const uint16_t shell = pc_mask1(11) | pc_mask1(5); /* B, F */
    const uint16_t colors = pc_mask1(10) | pc_mask1(3); /* #9, b13 */
    ga_comp_window_req_t r = {
        .gk_index = 9, .drum_row = GA_ROW_A, .pattern_id = 1091, .bar_use = GA_DRUMS_OFF,
        .window_dur_units = 12000, .actual_bass_midi = 43, .max_voices = 1,
        .chord = {.root_pc = 7, .bass_pc = 7, .third_pc = 11, .seventh_pc = 5,
                  .stable_pc_mask = shell | pc_mask1(7), .color_pc_mask = colors,
                  .chord_pc_mask = shell | pc_mask1(7) | colors}
    };
    ga_comp_note_out_t notes[64];
    ga_comp_render_result_t meta;
    for (unsigned bar = 0; bar < 2; ++bar) {
        r.song_bar = bar;
        int n = ga_comp_render_window(&r, NULL, notes, 64, &meta);
        CHECK(n >= 10 && meta.voicing.phase1_count == 4, "four-note pool under one-finger cap");
        uint16_t heard = 0;
        for (int i = 0; i < n; ++i) {
            CHECK(!i || (notes[i].start_units > notes[i-1].start_units && notes[i].midi != notes[i-1].midi),
                  "altered pendulum lost its single moving fingers");
            heard |= pc_mask1(notes[i].midi);
        }
        CHECK(heard == (shell | colors), "missing horizontal alterations: %x", heard);
    }
    r.song_bar = 0;
    r.bar_offset_units = 750;
    r.window_dur_units = 750;
    r.max_voices = 4;
    int n = ga_comp_render_window(&r, NULL, notes, 64, &meta);
    CHECK(n == 4 && !verify_rendered_notes_safety(&r, &meta, notes, n), "compact altered arrival");
    uint16_t heard = 0;
    for (int i = 0; i < n; ++i) heard |= pc_mask1(notes[i].midi);
    CHECK(heard == (shell | colors), "compact shell dropped a color");
    return 0;
}

static int test_bassless_group_heads(void) {
    /* Exercise the extra LH anchor on RH-only attacks, including fills and
     * drums-off companions. The texture matrix below always supplies Bass. */
    ga_comp_note_out_t notes[64];
    int mixed = 0, graces = 0;
    for (uint8_t gk = 0u; gk < 10u; ++gk) {
        for (size_t p = 0; p < ga_comp_pattern_count(gk); ++p) {
            const ga_comp_pattern_t *pat = ga_comp_pattern_at(gk, p);
            for (uint16_t bar = 0u; bar < 2u; ++bar) {
                ga_comp_window_req_t req = {
                    .gk_index = gk, .drum_row = GA_ROW_A, .song_bar = bar,
                    .window_dur_units = GA_COMP_UNITS_PER_BAR, .bar_use = pat->bar_use,
                    .pattern_id = pat->pattern_id, .planned_pattern = 1u,
                    .allow_lh_inner = 1u, .chord = make_dm9(0u)
                };
                ga_comp_render_result_t meta;
                int count = ga_comp_render_window(&req, NULL, notes, 64u, &meta);
                CHECK(count >= 0 && (size_t)count == meta.total_generated, "incomplete group fixture");
                CHECK(meta.used_pattern_id == pat->pattern_id, "expected %u got %u", pat->pattern_id, meta.used_pattern_id);
                for (int i = 0; i < count; ) {
                    int j = i, heads = 0;
                    bool left = false, right = false, left_head = false;
                    while (j < count && notes[j].group_id == notes[i].group_id && notes[j].start_units == notes[i].start_units) {
                        const ga_comp_note_out_t *n = &notes[j++];
                        left |= n->hand == GA_HAND_LH_ONLY;
                        right |= n->hand == GA_HAND_RH_ONLY;
                        if (n->flags & GA_NOTE_GRACE) ++graces;
                        if (n->flags & GA_NOTE_GROUP_HEAD) {
                            ++heads;
                            left_head = n->hand == GA_HAND_LH_ONLY;
                            CHECK(!(n->flags & GA_NOTE_GRACE) && !n->roll_offset_ms, "invalid raw anchor");
                        }
                    }
                    CHECK(heads == 1, "bassless pattern %u group %u has %d heads",
                          meta.used_pattern_id, notes[i].group_id, heads);
                    if (left && right) {
                        CHECK(left_head, "mixed gesture must keep the left-hand clock");
                        ++mixed;
                    }
                    i = j;
                }
            }
        }
    }
    CHECK(mixed && graces, "missing two-hand or grace groups");
    puts("[PASS] Bassless patterns keep one non-grace head per gesture on both bar phases");
    return 0;
}

/* With a playable full bar, no Bass and no change of harmony, every written
 * gesture has a place. A lighter part can change the grip at that place. */
static int test_authored_rhythm(void) {
    ga_comp_note_out_t notes[64];
    unsigned thinned = 0u;
    for (uint8_t gk = 0; gk < 10u; ++gk) {
        for (size_t p = 0; p < ga_comp_pattern_count(gk); ++p) {
            const ga_comp_pattern_t *pat = ga_comp_pattern_at(gk, p);
            for (uint16_t bar = 0; bar < 2u; ++bar) {
                ga_comp_window_req_t req = {
                    .gk_index = gk, .song_bar = bar, .bar_use = pat->bar_use,
                    .pattern_id = pat->pattern_id, .planned_pattern = 1u,
                    .window_dur_units = GA_COMP_UNITS_PER_BAR,
                    .allow_lh_inner = 1u, .chord = make_dm9(0u)
                };
                unsigned base = bar * GA_COMP_UNITS_PER_BAR;
                int full = 0;
                for (int light = 0; light <= 1; ++light) {
                    req.density_hint = 1u | (light ? GA_DENSITY_SIMPLE_FLAG : 0u);
                    ga_comp_render_result_t meta;
                    int n = ga_comp_render_window(&req, NULL, notes, 64u, &meta);
                    CHECK(n > 0 && (size_t)n == meta.total_generated, "incomplete pattern %u", pat->pattern_id);
                    int cursor = 0;
                    for (uint16_t e = 0; e < pat->event_count; ++e) {
                        const unsigned at = pat->events[e].at_units;
                        if (at < base || at >= base + GA_COMP_UNITS_PER_BAR) continue;
                        CHECK(cursor < n && notes[cursor].start_units == at - base,
                              "pattern %u lost or inserted a gesture before %u", pat->pattern_id, at);
                        const ga_comp_gesture_t *gesture = ga_comp_gesture_for_event(pat->pattern_id, e);
                        while (cursor < n && notes[cursor].start_units == at - base) {
                            if (notes[cursor].flags & GA_NOTE_GRACE) {
                                CHECK(!light && gesture && gesture->gesture == GA_GEST_CRUSHED_GRACE,
                                      "unauthorized grace in pattern %u at %u", pat->pattern_id, at);
                            }
                            ++cursor;
                        }
                    }
                    CHECK(cursor == n, "pattern %u gained an unwritten tail", pat->pattern_id);
                    if (!light) full = n;
                    else {
                        CHECK(n <= full, "light pattern %u gained fingers", pat->pattern_id);
                        if (n < full) ++thinned;
                    }
                }
            }
        }
    }
    CHECK(thinned > 0u, "light backing never thinned any grips");
    puts("[PASS] Both grip weights preserve the authored attacks of every pattern on both bar phases");
    return 0;
}

static int test_lh_anchor_partners(void) {
    /* Dm9: the Jazz shell takes C3, the Pop/Pianosong octave takes D3.
     * Four-key fills have no spare finger under a three-key RH grip. */
    static const struct { uint16_t id; uint8_t partner; } cases[] = {
        {1020, 48}, {3020, 48}, {1060, 50}, {3060, 50}, {1090, 50}, {2090, 50},
        {2020, 0}, {2030, 0}, {2061, 0}, {1040, 0}
    };
    enum { FULL, EXTERNAL, NARROW, SHORT, LIGHT, SLASH };
    for (size_t i = 0; i < sizeof(cases) / sizeof(cases[0]); ++i) {
        const ga_comp_pattern_t *p = ga_comp_pattern_by_id(cases[i].id);
        CHECK(p, "unknown pattern %u", cases[i].id);
        for (unsigned shape = FULL; shape <= SLASH; ++shape) {
            ga_comp_window_req_t req = {
                .gk_index = p->gk_index, .drum_row = GA_ROW_A,
                .pattern_id = p->pattern_id, .pattern_resolved = 1, .bar_use = p->bar_use,
                .window_dur_units = shape == SHORT ? 6000 : 12000,
                .chord = shape == SLASH ? make_gadd9_over_f(0) : make_dm9(0),
                .actual_bass_midi = shape == EXTERNAL ? 38 : 0, .allow_lh_inner = shape != EXTERNAL,
                .density_hint = shape == LIGHT ? GA_DENSITY_SIMPLE_FLAG : 0,
                .reg_hi = shape == NARROW ? 60 : 72
            };
            ga_comp_note_out_t notes[64];
            ga_comp_render_result_t meta;
            int n = ga_comp_render_window(&req, NULL, notes, 64, &meta);
            CHECK(n > 0 && !verify_rendered_notes_safety(&req, &meta, notes, n),
                  "anchor %u shape %u unsafe", p->pattern_id, shape);
            const ga_comp_note_out_t *head = NULL;
            int left = 0;
            for (int j = 0; j < n; ++j) {
                const ga_comp_note_out_t *a = &notes[j];
                if (a->hand != GA_HAND_LH_ONLY) continue;
                if (!left++) {
                    head = a;
                    CHECK(a->midi == (shape == SLASH ? 41 : 38), "%u lost its bass", p->pattern_id);
                } else {
                    CHECK(a->midi == cases[i].partner && a->group_id == head->group_id &&
                          a->start_units == head->start_units && a->dur_units == head->dur_units &&
                          a->velocity < head->velocity && !(a->flags & GA_NOTE_GROUP_HEAD),
                          "%u malformed LH reinforcement", p->pattern_id);
                }
            }
            const int expected = shape == EXTERNAL ? 0 : 1 + (shape == FULL && cases[i].partner);
            CHECK(left == expected, "pattern %u shape %u: %d LH, expected %d", p->pattern_id, shape, left, expected);
        }
    }
    puts("[PASS] Solo LH shells and octaves respect bass, register, time, density, inversion and hand limits");
    return 0;
}

static int test_53_afe_textures_and_5paths_realization(void) {
    const ga_comp_chord_t chords[4] = {
        make_dm9(0u), make_g13(0u), make_cmaj9(0u), make_a7b9_over_cs(0u)
    };
    const uint8_t basses[4] = { 38u, 43u, 36u, 37u }; /* D2, G2, C2, C#2 */
    ga_comp_note_out_t notes[64];
    ga_comp_render_result_t meta;
    ga_comp_state_t st;
    int windows_checked = 0;

    /* 1. Sweep all 10 GKs x all 53 canonical AFE texture IDs (0..52) */
    for (uint8_t gk = 0u; gk < 10u; ++gk) {
        uint16_t heard[53] = {0};
        for (uint16_t tex = 0u; tex <= 52u; ++tex) {
            ga_comp_state_init(&st);
            for (uint16_t bar = 0u; bar < 4u; ++bar) {
                ga_comp_window_req_t req;
                memset(&req, 0, sizeof(req));
                req.gk_index = gk;
                req.drum_row = (bar & 1u) ? GA_ROW_B : GA_ROW_A;
                req.song_bar = bar;
                req.bar_offset_units = 0u;
                req.window_dur_units = 12000u;
                req.bar_use = (bar == 3u) ? GA_DRUM_FILL : GA_REGULAR;
                req.lofi_role = (tex == 52u && gk <= 1u) ? (uint8_t)(1u + (gk & 1u)) : GA_LOFI_ROLE_ANY;
                req.phrase_bar_pos = (uint8_t)(bar & 3u);
                req.reg_lo = (gk <= 1u) ? 50u : 48u;
                req.reg_hi = 72u;
                req.actual_bass_midi = basses[bar];
                req.preferred_afe_tex_id = tex;
                req.seed = 100u + (uint32_t)gk * 7u + tex;
                req.chord = chords[bar];
                req.has_next_chord = 1u;
                req.next_chord = chords[(bar + 1u) & 3u];
                if (tex == 51u && (gk == 8u || gk == 9u)) {
                    req.require_flow_whitelist = 1u;
                }

                int n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
                CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0,
                      "safety fail gk=%u tex=%u bar=%u", gk, tex, bar);
                CHECK(n > 0, "expected >=1 note for gk=%u tex=%u bar=%u", gk, tex, bar);
                if (!bar) {
                    heard[tex] = meta.used_pattern_id;
                    CHECK(heard[tex] == ga_comp_map_afe_texture(gk, tex, req.lofi_role, GA_REGULAR, 0,
                                                                  req.require_flow_whitelist),
                          "GK-%02u tex=%u rendered a different binding", gk, tex);
                }
                if (gk <= 1u) {
                    for (int k = 0; k < n; ++k) {
                        CHECK(notes[k].hand == GA_HAND_LH_ONLY || notes[k].midi >= 50u, "Lo-fi RH floor violated by tex %u", tex);
                    }
                }
                if (bar == 3u && gk <= 7u) {
                    for (int k = 0; k < n; ++k) {
                        if (notes[k].flags & GA_NOTE_GROUP_HEAD) {
                            CHECK(notes[k].start_units < 9000u,
                                  "GK-%02u Fill tex=%u struck Beat-4 at %u", gk, tex, notes[k].start_units);
                        }
                    }
                }
                windows_checked++;
            }
        }
        /* Every regular body with a canonical binding must still sound after
         * duplicate priorities change. Signature scores have no AFE ID. */
        for (size_t i = 0; i < ga_comp_pattern_count(gk); ++i) {
            const ga_comp_pattern_t *p = ga_comp_pattern_at(gk, i);
            const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
            if (p->bar_use != GA_REGULAR || s->origin == GA_ORIGIN_SIGNATURE ||
                (s->spec_flags & GA_SPEC_NARROW_FALLBACK)) continue;
            bool found = false;
            for (unsigned t = 0; t < 53; ++t) found |= heard[t] == p->pattern_id;
            CHECK(found, "AFE texture lookup masked %s (%u)", s->code, p->pattern_id);
        }
    }

    /* 2. Explicitly verify Path 3 (Lo-fi ID 52 BED/SUPPORT/ANSWER) & Path 4 (Pianosong PLANNED_UNKNOWN + DrumsOff) */
    const uint16_t bed_id = ga_comp_map_afe_texture(0u, 52u, GA_LOFI_ROLE_BED, GA_REGULAR, 0u, 0u);
    const uint16_t sup_id = ga_comp_map_afe_texture(0u, 52u, GA_LOFI_ROLE_SUPPORT, GA_REGULAR, 0u, 0u);
    const uint16_t ans_id = ga_comp_map_afe_texture(0u, 52u, GA_LOFI_ROLE_ANSWER, GA_REGULAR, 0u, 0u);
    CHECK(bed_id == 1003u && sup_id == 1000u && ans_id == 1002u,
          "Lo-fi role routing mismatch: %u/%u/%u", bed_id, sup_id, ans_id);

    const uint16_t flow_id = ga_comp_map_afe_texture(8u, 51u, GA_LOFI_ROLE_ANY, GA_REGULAR, 1u, 1u);
    CHECK(flow_id == 4080u, "Pianosong narrow Flow whitelist should route to 4080, got %u", flow_id);
    /* The two allowed Flow bodies share ID 51 but have distinct aliases. */
    for (unsigned reply = 0; reply < 2; ++reply) {
        ga_comp_window_req_t req = {
            .gk_index = 8, .drum_row = GA_ROW_A, .window_dur_units = 12000,
            .actual_bass_midi = 36, .chord = make_cmaj9(0),
            .require_flow_whitelist = 1, .preferred_afe_tex_id = 47 + reply
        };
        int n = ga_comp_render_window(&req, NULL, notes, 64, &meta);
        CHECK(n == (reply ? 6 : 3) && !verify_rendered_notes_safety(&req, &meta, notes, n),
              "wrong Flow attacks: %d for alias %u", n, req.preferred_afe_tex_id);
        for (int j = 0; j < n; ++j) {
            CHECK(notes[j].start_units == (j < 3 ? 0 : 5250) &&
                  notes[j].dur_units == (reply ? (j < 3 ? 3750 : 4500) : 12000),
                  "Flow alias %u finger %d: %u/%u", req.preferred_afe_tex_id, j, notes[j].start_units, notes[j].dur_units);
        }
    }

    printf("[PASS] 53-Texture Full Matrix (10 GKs x 53 IDs x 4 Bars = %d Windows) + All 5 Replacement Paths Verified\n",
           windows_checked);
    return 0;
}

static int test_planned_backing(void) {
    ga_comp_note_out_t notes[64];
    ga_comp_render_result_t meta;
    ga_comp_window_req_t r = {
        .pattern_id = 1000u, .planned_pattern = 1u, .window_dur_units = 12000u,
        .preferred_afe_tex_id = 255u, .actual_bass_midi = 38u, .chord = make_dm9(0u)
    };
    for (unsigned bar = 0u; bar < 2u; ++bar) {
        r.song_bar = bar;
        int n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
        CHECK(n > 0 && verify_rendered_notes_safety(&r, &meta, notes, n) == 0, "backing bar %u", bar);
        uint16_t held = 0u;
        int count = 0;
        for (int i = 0; i < n; ++i) {
            if (notes[i].start_units != 4500u) continue;
            CHECK(notes[i].dur_units == (bar ? 1800u : 2250u), "unexpected straight 2& gate");
            CHECK(notes[i].velocity < notes[0].velocity, "2& louder than the arrival");
            held |= pc_mask1(notes[i].midi);
            ++count;
        }
        CHECK(count == 2 && held == (pc_mask1(5u) | pc_mask1(0u)), "Dm9 should retain F and C on 2&");
    }
    /* The same 2& is the first statement if a window starts there. */
    r.bar_offset_units = 4500u;
    r.window_dur_units = 3000u;
    int n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
    CHECK(n == 3 && notes[0].dur_units == 1260u, "new harmony must keep the written three fingers");

    /* AFE-00E (1004): on 3v identical repeat, keep rolled offsets and release colour early;
     * on 4v Dm9, Phase 2 already thins 4->3 voices so the genuine revoicing stays intact. */
    for (uint8_t mv = 3u; mv <= 4u; ++mv) {
        ga_comp_window_req_t e4 = {
            .pattern_id = 1004u, .planned_pattern = 1u, .window_dur_units = 12000u,
            .preferred_afe_tex_id = 255u, .actual_bass_midi = 38u, .max_voices = mv,
            .chord = make_dm9(0u)
        };
        int en = ga_comp_render_window(&e4, NULL, notes, 64u, &meta);
        CHECK(en > 0 && verify_rendered_notes_safety(&e4, &meta, notes, en) == 0, "AFE-00E %uv safety", mv);
        int held_long = 0, released_early = 0;
        for (int i = 0; i < en; ++i) {
            if (notes[i].start_units != 4500u) continue;
            if (notes[i].dur_units == 2250u) ++released_early;
            else if (notes[i].dur_units > 2250u) ++held_long;
        }
        if (mv == 3u) {
            CHECK(held_long == 2 && released_early == 1,
                  "AFE-00E 3v 2& should keep 2 long guides and release 1 colour finger");
        } else {
            CHECK(held_long == 3 && released_early == 0,
                  "AFE-00E 4v 2& should keep Phase-2 thinned 3-voice revoicing intact");
        }
    }

    /* PT-01C (1012): Halftime 3& reply thins repeated grip to its two guides. */
    ga_comp_window_req_t ht = {
        .gk_index = 1u, .pattern_id = 1012u, .planned_pattern = 1u, .window_dur_units = 12000u,
        .preferred_afe_tex_id = 255u, .actual_bass_midi = 38u, .chord = make_dm9(0u)
    };
    int hn = ga_comp_render_window(&ht, NULL, notes, 64u, &meta);
    CHECK(hn > 0 && verify_rendered_notes_safety(&ht, &meta, notes, hn) == 0, "PT-01C backing safety");
    int ht_3and = 0;
    for (int i = 0; i < hn; ++i) if (notes[i].start_units == 7500u && notes[i].hand == GA_HAND_RH_ONLY) ++ht_3and;
    CHECK(ht_3and == 2, "PT-01C 3& repeat should thin to 2 guides, got %d", ht_3and);

    /* All 5 styles' backing touch must keep top-minus-rest <= 5 and soften repeats on R&B Slow-Jam. */
    const uint8_t style_gks[5] = { 0u, 2u, 5u, 6u, 8u };
    for (size_t s = 0u; s < 5u; ++s) {
        ga_comp_window_req_t sr = {
            .gk_index = style_gks[s], .planned_pattern = 1u, .window_dur_units = 12000u,
            .preferred_afe_tex_id = 255u, .actual_bass_midi = 38u, .chord = make_dm9(0u)
        };
        int sn = ga_comp_render_window(&sr, NULL, notes, 64u, &meta);
        CHECK(sn > 0 && verify_rendered_notes_safety(&sr, &meta, notes, sn) == 0, "style gk %u backing", style_gks[s]);
        for (int i = 0; i < sn; ) {
            int j = i + 1;
            while (j < sn && notes[j].group_id == notes[i].group_id && notes[j].start_units == notes[i].start_units) ++j;
            if (j - i >= 2 && notes[i].hand == GA_HAND_RH_ONLY) {
                int top_v = notes[j - 1].velocity, rest_peak = 0;
                for (int k = i; k < j - 1; ++k) if (notes[k].velocity > rest_peak) rest_peak = notes[k].velocity;
                CHECK(top_v - rest_peak <= 5, "gk %u soprano accent %d exceeds backing ceiling", style_gks[s], top_v - rest_peak);
            }
            i = j;
        }
    }
    printf("[PASS] Planned backing preserves first statements, shapes Lo-Fi replies, and balances all 5 styles\n");
    return 0;
}

static int test_lead_floor_routing(void) {
    ga_comp_note_out_t notes[64];
    ga_comp_render_result_t meta;
    ga_comp_window_req_t r = {
        .reg_lo = 48u, .reg_hi = 72u, .lead_floor_midi = 61u,
        .window_dur_units = 12000u, .preferred_afe_tex_id = 255u,
        .actual_bass_midi = 38u, .chord = make_dm9(0u)
    };
    for (uint8_t gk = 0u; gk < 10u; ++gk) {
        r.gk_index = gk;
        int n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
        CHECK(meta.used_pattern_id == 4000u + 10u * gk && meta.voicing.eff_hi == 60u,
              "GK %u should select its compact companion below the Lead", gk);
        CHECK(n > 0 && verify_rendered_notes_safety(&r, &meta, notes, n) == 0,
              "GK %u should sound inside the Lead-limited register", gk);
    }

    /* A 14-semitone span is narrow. Check both register floors at that edge. */
    r.gk_index = 0u;
    r.pattern_id = 1001u;
    r.lead_floor_midi = 65u;
    CHECK(ga_comp_select_pattern(&r, NULL) == 4000u, "Lo-fi D3..E4 should use PT-00N");
    r.lead_floor_midi = 66u;
    CHECK(ga_comp_select_pattern(&r, NULL) == 1001u, "Lo-fi D3..F4 should retain the requested roll");
    r.lead_floor_midi = 0u;
    r.reg_hi = 64u;
    CHECK(ga_comp_select_pattern(&r, NULL) == 1001u, "absent Lead must preserve host routing");

    r.gk_index = 2u;
    r.pattern_id = 1020u;
    r.reg_lo = 40u;
    r.reg_hi = 72u;
    r.lead_floor_midi = 63u;
    CHECK(ga_comp_select_pattern(&r, NULL) == 4020u, "Jazz C3..D4 should use PT-02N");
    r.lead_floor_midi = 48u;
    CHECK(ga_comp_render_window(&r, NULL, notes, 64u, &meta) == 0 &&
          meta.fallback_level == GA_FALLBACK_REST, "empty register must rest");

    /* Flow's explicit compact whitelist must not displace a bar-specific companion. */
    r.gk_index = 8u;
    r.pattern_id = 0u;
    r.reg_lo = 48u;
    r.lead_floor_midi = 61u;
    r.require_flow_whitelist = 1u;
    const uint16_t flow_patterns[] = {
        [GA_REGULAR] = 4080u, [GA_DRUM_FILL] = 2080u, [GA_DRUMS_OFF] = 3080u
    };
    for (r.bar_use = GA_REGULAR; r.bar_use <= GA_DRUMS_OFF; ++r.bar_use) {
        int n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
        CHECK(meta.used_pattern_id == flow_patterns[r.bar_use] && meta.voicing.eff_hi == 60u,
              "wrong Flow companion or register for bar use %u", r.bar_use);
        CHECK(n > 0 && verify_rendered_notes_safety(&r, &meta, notes, n) == 0,
              "Flow companion %u escaped the Lead-limited register", meta.used_pattern_id);
    }
    printf("[PASS] Lead floor routes all 10 GKs to compact patterns and preserves bar companions\n");
    return 0;
}

static int test_split_response_and_lh_waves(void) {
    ga_comp_note_out_t notes[64];
    ga_comp_render_result_t meta;
    /* Seed 298066, bar 18: Badd9 | E9sus4. The previous 2& sustain spans
     * the change, and 4& may already belong to the following chord. */
    ga_comp_window_req_t r = {.song_bar=17, .pattern_id=1004, .bar_offset_units=6000,
        .window_dur_units=4500, .actual_bass_midi=40, .chord={
            .root_pc=4, .bass_pc=4, .third_pc=9, .seventh_pc=2,
            .stable_pc_mask=0xa14, .color_pc_mask=0x040, .chord_pc_mask=0xa54 }};
    int n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
    CHECK(verify_rendered_notes_safety(&r, &meta, notes, n) == 0, "E9sus4 response");
    CHECK(n == 2 && (pc_mask1(notes[0].midi) | pc_mask1(notes[1].midi)) == (pc_mask1(9) | pc_mask1(2)),
          "missing sus4 + b7 at the split");
    for (int i = 0; i < n; ++i) {
        CHECK(notes[i].start_units == 0 && notes[i].dur_units == 4380 && notes[i].velocity <= 60,
              "expected a quiet held response up to the pickup");
    }
    r.window_dur_units = 6000;
    n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
    CHECK(n >= 4 && notes[0].start_units == 0 && notes[n-1].start_units == 4500,
          "keep the written 4& when no pickup is planned");

    /* The same late 4& can be an intentional rest. Respect both the written
     * cut on PT-00A and the Jazz space on PT-02B / PT-03C. */
    r.song_bar = 0;
    r.chord = make_dm9(0);
    r.actual_bass_midi = 38;
    const uint16_t rests[] = {1000, 1021, 1032};
    for (size_t i = 0; i < sizeof(rests)/sizeof(rests[0]); ++i) {
        r.pattern_id = rests[i];
        r.gk_index = ga_comp_pattern_by_id(r.pattern_id)->gk_index;
        n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
        CHECK(n > 0 && notes[0].start_units == 4500, "written rest lost on %u", r.pattern_id);
    }
    const uint16_t halftime[] = {1013, 1053, 1090, 1093};
    for (size_t i = 0; i < sizeof(halftime)/sizeof(halftime[0]); ++i) {
        r.pattern_id = halftime[i];
        r.gk_index = ga_comp_pattern_by_id(r.pattern_id)->gk_index;
        n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
        /* No extra sixteenth before an existing 3a answer. */
        const int first = (r.pattern_id == 1090 || r.pattern_id == 1053) ? 2250 : 1500;
        CHECK(n > 0 && notes[0].start_units == first, "halftime snare / response spacing on %u", r.pattern_id);
    }

    r.bar_offset_units = 0;
    r.window_dur_units = 12000;
    const uint16_t waves[] = {1071, 1081, 1082, 1092};
    for (size_t i = 0; i < sizeof(waves)/sizeof(waves[0]); ++i) {
        r.pattern_id = waves[i];
        r.gk_index = ga_comp_pattern_by_id(r.pattern_id)->gk_index;
        r.lh_wave_floor = 0;
        n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
        CHECK(n > 0 && notes[0].hand == GA_HAND_LH_ONLY && notes[0].midi >= r.actual_bass_midi + 5, "default single Bass floor %u", r.pattern_id);
        r.lh_wave_floor = 50; /* bassHigh 45 + 5 */
        r.bass_avoid_keys = 1u << (58 - 48);
        n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&r, &meta, notes, n) == 0, "wave safety");
        CHECK(n > 2 && notes[0].start_units == 0 && notes[0].hand == GA_HAND_LH_ONLY &&
              notes[1].hand == GA_HAND_LH_ONLY && notes[0].midi < notes[1].midi,
              "inner wave was lost on %u", r.pattern_id);
        for (int j = 0; j < n; ++j) if (notes[j].hand == GA_HAND_LH_ONLY) {
            CHECK(notes[j].midi >= 50 && notes[j].midi <= 60 && notes[j].midi != 58 &&
                  notes[j].midi % 12 != r.chord.bass_pc, "wave intrudes on bass");
        }
        r.lh_wave_floor = 61;
        n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
        CHECK(n > 0 && notes[0].start_units > 0, "no safe LH pitch must yield");
    }
    printf("[PASS] Split sustain, authored rests, halftime snare and independent Bass / LH coordination\n");
    return 0;
}

static int test_piano_fill_in_simple_mode(void) {
    const uint16_t parents[] = {1080, 1081, 1090, 1092};
    for (size_t i = 0; i < sizeof(parents)/sizeof(parents[0]); ++i) {
        ga_comp_window_req_t r = {.gk_index=ga_comp_pattern_by_id(parents[i])->gk_index,
            .pattern_id=parents[i], .planned_pattern=1, .bar_use=GA_DRUM_FILL, .window_dur_units=12000,
            .density_hint=GA_DENSITY_SIMPLE_FLAG, .actual_bass_midi=38, .chord=make_dm9(0)};
        for (r.song_bar = 0; r.song_bar < 2; ++r.song_bar) {
            ga_comp_note_out_t notes[64];
            ga_comp_render_result_t meta;
            int n = ga_comp_render_window(&r, NULL, notes, 64u, &meta);
            CHECK(verify_rendered_notes_safety(&r, &meta, notes, n) == 0, "simple turnaround");
            int fingers = 0;
            for (int j = 0; j < n; ++j) {
                if (notes[j].start_units < 9000) {
                    CHECK(notes[j].start_units + notes[j].dur_units <= 9000, "previous grip overran turnaround");
                } else {
                    CHECK(notes[j].start_units == 9000 + 750 * fingers, "turnaround order");
                    ++fingers;
                }
            }
            CHECK(fingers == 4, "piano fill %u lost its solo in simple mode", meta.used_pattern_id);
            ga_comp_window_req_t split = r;
            split.bar_offset_units = 6000;
            split.window_dur_units = 6000;
            split.actual_bass_midi = 0;
            split.allow_lh_inner = 1;
            split.chord = make_a7b9_over_cs(0);
            n = ga_comp_render_window(&split, NULL, notes, 64u, &meta);
            CHECK(n > 4 && notes[0].start_units >= 1500 && notes[0].start_units < 3000,
                  "missing split response before the turnaround");
            for (int j = 0; j < n-4; ++j)
                CHECK(notes[j].start_units + notes[j].dur_units <= 3000, "sustain over solo");
            for (int j = 0; j < 4; ++j)
                CHECK(notes[n-4+j].start_units == 3000 + j*750 && notes[n-4+j].hand == GA_HAND_RH_ONLY,
                      "slash/altered arrival must not thicken the turnaround");
        }
    }
    printf("[PASS] Piano fill preserves all four turnaround fingers in simple mode\n");
    return 0;
}

typedef struct {
    uint32_t at;
    unsigned calls;
    uint8_t midi;
} bass_probe_t;

static uint8_t window_bass(void *ctx, uint32_t at) {
    bass_probe_t *probe = ctx;
    probe->at = at;
    ++probe->calls;
    return probe->midi;
}

static int test_bass_window_inputs(void) {
    /* Same-slot D2 then A2. The workbench passes the first pitch (38),
     * the wave floor (45 + 5), and b9 keys for both pitches. */
    ga_comp_window_req_t req = {
        .gk_index = 7u, .song_bar = 6u, .drum_row = GA_ROW_A, .pattern_id = 1071u,
        .window_dur_units = 12000u, .chord = make_dm9(0u), .reg_lo = 48u, .reg_hi = 72u,
        .has_next_chord = 1u, .next_chord = make_g13(0u), .actual_bass_midi = 38u,
        .lh_wave_floor = 50u, .bass_avoid_keys = (1u << 3) | (1u << 15) | (1u << 10) | (1u << 22)
    };
    ga_comp_note_out_t expected[64], notes[64];
    ga_comp_render_result_t meta;
    int count = ga_comp_render_window(&req, NULL, expected, 64u, &meta);
    CHECK(count > 2 && expected[0].start_units == 0 && expected[0].hand == GA_HAND_LH_ONLY,
          "missing mid-register wave in Bass fixture");

    /* A callback can reproduce the first pitch only if the summary fields
     * are still supplied. It overrides even an unplayable scalar. */
    bass_probe_t probe = {.midi = 38u};
    req.bass_at = window_bass;
    req.bass_ctx = &probe;
    req.actual_bass_midi = 71u;
    int n = ga_comp_render_window(&req, NULL, notes, 64u, &meta);
    CHECK(probe.calls == 1u && probe.at == 72000u && n == count, "unexpected point query or note count");
    for (int i = 0; i < n; ++i) {
        const ga_comp_note_out_t *a = &notes[i], *b = &expected[i];
        CHECK(a->midi == b->midi && a->velocity == b->velocity && a->voice_slot == b->voice_slot &&
              a->hand == b->hand && a->start_units == b->start_units && a->dur_units == b->dur_units &&
              a->group_id == b->group_id && a->roll_offset_ms == b->roll_offset_ms && a->flags == b->flags,
              "first-pitch adapter changed note %d", i);
    }

    /* A literal query in an opening rest overrides the later first pitch
     * with zero. The callback does not recalculate the host's LH policy. */
    req.actual_bass_midi = 38u;
    probe = (bass_probe_t){0};
    n = ga_comp_render_window(&req, NULL, notes, 64u, &meta);
    CHECK(probe.calls == 1u && probe.at == 72000u && n > 0 && notes[0].start_units > 0 &&
          meta.voicing.lh_pool.anchor == 0, "zero query must override the later first pitch");

    req.allow_lh_inner = 1u;
    req.lh_wave_floor = 0u;
    req.bass_avoid_keys = 0u;
    req.bar_offset_units = 6000u;
    req.window_dur_units = 6000u;
    probe = (bass_probe_t){0};
    n = ga_comp_render_window(&req, NULL, notes, 64u, &meta);
    CHECK(probe.calls == 1u && probe.at == 78000u && n > 0 && meta.voicing.lh_pool.anchor == 38,
          "silent split window must permit the written D2 anchor");
    probe = (bass_probe_t){0};
    ga_comp_voicing_result_t grip;
    CHECK(!ga_comp_solve_voicing(&req, ga_comp_resolve_arch(req.gk_index, req.pattern_id), NULL, &grip) &&
          probe.calls == 1u && probe.at == 78000u && grip.lh_pool.anchor == 38,
          "standalone solver must use the same absolute straight position");
    puts("[PASS] Bass point queries override the scalar, including rests, and preserve window summaries");
    return 0;
}

static int test_split_fill_support(void) {
    /* Same authored 3a, with and without a beat-three backbeat. */
    const uint16_t patterns[] = { 1073u, 1053u };
    for (size_t k = 0; k < sizeof(patterns) / sizeof(patterns[0]); ++k) {
        ga_comp_window_req_t req = {
            .gk_index = ga_comp_pattern_by_id(patterns[k])->gk_index, .pattern_id = patterns[k],
            .bar_use = GA_DRUM_FILL, .drum_row = GA_ROW_A, .song_bar = 7u,
            .bar_offset_units = 6000u, .window_dur_units = 6000u,
            .chord = make_dm9(0u), .actual_bass_midi = 38u, .planned_pattern = 1u
        };
        ga_comp_note_out_t notes[8], before[8];
        ga_comp_render_result_t meta;
        int n = ga_comp_render_window(&req, NULL, notes, 8u, &meta);
        CHECK(n >= 2 && (size_t)n == meta.total_generated && notes[0].start_units == 2250u,
              "expected a single late fill answer");
        memcpy(before, notes, (size_t)n * sizeof(*notes));
        req.planned_pattern = 0u;
        ga_comp_support_fill(&req, notes, (size_t)n);
        CHECK(!memcmp(before, notes, (size_t)n * sizeof(*notes)), "moved locked fill");
        req.planned_pattern = 1u;
        ga_comp_support_fill(&req, notes, (size_t)n);
        CHECK(!verify_rendered_notes_safety(&req, &meta, notes, n), "split fill safety");
        for (int i = 0; i < n; ++i) {
            CHECK(notes[i].start_units == (k ? 1500u : 0u) &&
                  notes[i].start_units + notes[i].dur_units == before[i].start_units + before[i].dur_units &&
                  notes[i].midi == before[i].midi && notes[i].roll_offset_ms == before[i].roll_offset_ms &&
                  notes[i].group_id == before[i].group_id, "changed grip or lost the fill release");
        }
    }
    puts("[PASS] Split fills advance one short grip, respect beat-three snare and retain finger releases");
    return 0;
}

static int test_ensemble_attack(void) {
    /* The ordinary halftime answer avoids beat three. A planned attack must
     * use the same grip there, including when a short window has no hits. */
    ga_comp_window_req_t req = {
        .gk_index = 5u, .pattern_id = 1053u, .song_bar = 7u, .drum_row = GA_ROW_A,
        .bar_offset_units = 6000u, .window_dur_units = 2250u,
        .chord = make_dm9(0u), .actual_bass_midi = 38u
    };
    ga_comp_note_out_t notes[8];
    ga_comp_render_result_t regular, hit;
    int n = ga_comp_render_window(&req, NULL, notes, 8u, &regular);
    CHECK(n > 0 && notes[0].start_units > 0u, "ordinary halftime must keep beat three clear");
    req.attack_once = 1u;
    ga_comp_state_t st;
    ga_comp_state_init(&st);
    n = ga_comp_render_window(&req, &st, notes, 8u, &hit);
    CHECK(!verify_rendered_notes_safety(&req, &hit, notes, n), "ensemble grip safety");
    CHECK(n >= 2 && n == regular.voicing.phase1_count && st.prev_count == n &&
          hit.used_pattern_id == regular.used_pattern_id && hit.fallback_level != GA_FALLBACK_MINIMAL_PATTERN,
          "ensemble attack changed the selected grip");
    for (int i = 0; i < n; ++i) {
        const ga_comp_note_out_t *k = &notes[i];
        CHECK(!k->start_units && k->group_id == notes[0].group_id && k->dur_units == 2100u &&
              k->roll_offset_ms == i * 6 && (k->flags & GA_NOTE_RELEASE_BEFORE_SNARE) &&
              k->midi == regular.voicing.phase1_midis[i] && st.prev_midis[i] == k->midi,
              "lost ensemble attack or voice-leading memory at finger %d", i);
    }
    /* Simple mode, no bassist, narrow register and a shorter release. */
    req.density_hint = GA_DENSITY_SIMPLE_FLAG;
    req.actual_bass_midi = 0u;
    req.allow_lh_inner = 1u;
    req.reg_hi = 60u;
    req.window_dur_units = 1500u;
    n = ga_comp_render_window(&req, &st, notes, 8u, &hit);
    CHECK(n > 1 && notes[0].hand == GA_HAND_LH_ONLY && notes[0].midi == 38u &&
          (notes[0].flags & GA_NOTE_GROUP_HEAD), "solo attack missing D2 anchor");
    for (int i = 0; i < n; ++i)
        CHECK(!notes[i].start_units && !notes[i].roll_offset_ms && notes[i].midi <= 60u &&
              notes[i].dur_units == 1500u && notes[i].group_id == notes[0].group_id &&
              !!(notes[i].flags & GA_NOTE_GROUP_HEAD) == (i == 0), "invalid solo attack finger %d", i);
    puts("[PASS] One planned grip at window entry, with unchanged voicing and a dry release");
    return 0;
}

static int test_window_theme_continuity(void) {
    ga_comp_note_out_t actual[64], expected[64];
    ga_comp_render_result_t meta;
    for (unsigned gk = 0; gk < 10; ++gk) {
        for (size_t i = 0; i < ga_comp_pattern_count(gk); ++i) {
            const ga_comp_pattern_t *p = ga_comp_pattern_at(gk, i);
            const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
            if (p->bar_use != GA_REGULAR || (s->spec_flags & GA_SPEC_NARROW_FALLBACK)) continue;
            ga_comp_window_req_t r = {
                .gk_index = gk, .drum_row = GA_ROW_A, .preferred_afe_tex_id = 255,
                .reg_lo = 48, .reg_hi = 60, .window_dur_units = 12000, .allow_lh_inner = 1,
                .chord = make_dm9(0), .density_hint = p->density
            };
            while (r.seed < 4096 && ga_comp_base_pattern(&r, NULL) != p->pattern_id) ++r.seed;
            CHECK(r.seed < 4096, "%s unreachable in window selector", s->code);
            ga_comp_state_t st;
            ga_comp_state_init(&st);
            int n = ga_comp_render_window(&r, &st, actual, 64, &meta);
            CHECK(n > 0 && meta.used_pattern_id == s->narrow_variant_id &&
                  st.active_group_root_id == p->pattern_id, "%s lost its theme during narrowing", s->code);

            /* The next two windows inherit the base even if their seed changes.
             * Compare every finger to an independently supplied execution score. */
            for (unsigned bar = 1; bar <= 2; ++bar) {
                r.song_bar = bar;
                r.bar_use = bar == 1 ? GA_DRUMS_OFF : GA_DRUM_FILL;
                r.seed += 17;
                ga_comp_window_req_t reference = r;
                reference.pattern_resolved = 1;
                reference.pattern_id = bar == 2 ? s->fill_companion_id :
                    s->solo_policy == GA_SOLO_SELF_SUFFICIENT ? p->pattern_id : s->drums_off_id;
                ga_comp_state_t prior = st;
                int m = ga_comp_render_window(&reference, &prior, expected, 64, &meta);
                n = ga_comp_render_window(&r, &st, actual, 64, &meta);
                CHECK(m > 0 && n == m && meta.used_pattern_id == reference.pattern_id,
                      "%s bar %u expected %u, heard %u", s->code, bar, reference.pattern_id, meta.used_pattern_id);
                for (int j = 0; j < n; ++j) {
                    const ga_comp_note_out_t *a = actual+j, *b = expected+j;
                    CHECK(a->midi == b->midi && a->hand == b->hand && a->start_units == b->start_units &&
                          a->dur_units == b->dur_units && a->roll_offset_ms == b->roll_offset_ms,
                          "%s bar %u changed finger %d", s->code, bar, j);
                }
            }
        }
    }
    puts("[PASS] All section themes survive a narrow bar, solo and fill in successive windows");
    return 0;
}

static int test_role_draws(void) {
    const struct { int gk, role, family; uint16_t ids[3]; } pools[] = {
        {0, COMP_BED,     GA_LOFI_ROLE_BED,     {1003,1006,1007}},
        {1, COMP_BED,     GA_LOFI_ROLE_BED,     {1013,1014,1015}},
        {0, COMP_PRIMARY, GA_LOFI_ROLE_SUPPORT, {1000,1001,1004}},
        {1, COMP_PRIMARY, GA_LOFI_ROLE_SUPPORT, {1010,1012}},
        {0, COMP_ANSWER,  GA_LOFI_ROLE_ANSWER,  {1002,1005}},
        {1, COMP_ANSWER,  GA_LOFI_ROLE_ANSWER,  {1011}},
    };
    for (size_t i = 0; i < sizeof(pools)/sizeof(*pools); ++i) {
        unsigned seen = 0;
        for (unsigned seed = 0; seed < 1024; ++seed) {
            const int gk = pools[i].gk, role = pools[i].role;
            ga_comp_window_req_t r = {
                .gk_index = gk, .drum_row = 1 + (seed & 1), .preferred_afe_tex_id = 255,
                .lofi_role = pools[i].family, .seed = comp_role_seed(seed, role),
                .density_hint = GA_DENSITY_SIMPLE_FLAG | 2
            };
            const uint16_t id = ga_comp_select_pattern(&r, NULL);
            CHECK(id && id == comp_plan_pattern(gk, seed & 1, seed, role, 0, 0, 1),
                  "Lo-Fi GK%u role %u seed %u diverged between hosts", gk, role, seed);
            unsigned j = 0;
            while (j < 3 && id != pools[i].ids[j]) ++j;
            CHECK(j < 3, "GK%u selected %u outside role %u", gk, id, role);
            seen |= 1u << j;
        }
        for (unsigned j = 0; j < 3; ++j)
            CHECK(!pools[i].ids[j] || (seen & (1u << j)), "role never reached %u", pools[i].ids[j]);
    }
    /* Check each pair, since biases in opposite directions can cancel out
     * when counting only songs with different opening and closing scores. */
    enum { draws = 16384 };
    for (int gk = 0; gk < 10; ++gk) {
        int opening[10] = {0}, ending[10] = {0}, joint[10][10] = {{0}};
        const int first = 1000 + 10*gk;
        for (unsigned i = 1; i <= draws; ++i) {
            const uint32_t seed = i ^ 0x5049414eu;
            const int a = comp_plan_pattern(gk, i & 1, seed, COMP_BED, 0, 0, 1) - first;
            const int b = comp_plan_pattern(gk, i & 1, seed, COMP_OUTRO, 0, 0, 1) - first;
            CHECK(a >= 0 && a < 10 && b >= 0 && b < 10, "invalid theme for GK%u", gk);
            ++opening[a];
            ++ending[b];
            ++joint[a][b];
        }
        for (int a = 0; a < 10; ++a) {
            CHECK(!!opening[a] == !!ending[a], "different BED and OUTRO candidates for %d", first+a);
            for (int b = 0; b < 10; ++b) {
                int expected = (opening[a]*ending[b] + draws/2)/draws;
                CHECK(abs(joint[a][b] - expected) <= draws/64,
                      "biased %d -> %d: heard %d times, expected %d", first+a, first+b, joint[a][b], expected);
            }
        }
    }
    puts("[PASS] Shared Lo-Fi role pools and per-groove intro/outro pair frequencies");
    return 0;
}

static int test_adopted_rhythms_and_bass_callback(void) {
    const uint16_t ids[] = {
        1005, 1006, 1007, 1014, 1015, 1035, 1045, 1054,
        1065, 1074, 1075, 1085, 1086, 1087, 1094, 1095, 1096
    };
    for (size_t i = 0; i < sizeof(ids)/sizeof(ids[0]); ++i) {
        const ga_comp_pattern_t *p = ga_comp_pattern_by_id(ids[i]);
        CHECK(p && ga_comp_voice_spec_by_id(ids[i])->origin == GA_ORIGIN_SIGNATURE, "lost adopted rhythm %u", ids[i]);
        ga_comp_window_req_t req = {.gk_index=p->gk_index, .density_hint=p->density, .drum_row=GA_ROW_A,
            .preferred_afe_tex_id=255u, .exclude_straight_bossa=1u, .chord=make_dm9(0u), .window_dur_units=12000u};
        bool found = false;
        for (req.seed = 0; req.seed < 4096 && !found; ++req.seed)
            found = ga_comp_select_pattern(&req, NULL) == ids[i];
        CHECK(found, "rhythm %u unreachable from automatic selection", ids[i]);
    }

    /* JZ-03 (1035) must natively ride GK-03's 62% 8th-swing clock with zero 16th offbeats,
     * explicit rest on even step 12 (21000u), and hybrid 1/2/3-voice phrasing across 2 bars. */
    const ga_comp_pattern_t *jz03 = ga_comp_pattern_by_id(1035u);
    const ga_comp_voice_spec_t *jz03_spec = ga_comp_voice_spec_by_id(1035u);
    CHECK(jz03 && jz03_spec && !(jz03_spec->spec_flags & GA_SPEC_STRAIGHT_ONLY) &&
          jz03_spec->texture_family == GA_TEXTURE_HYBRID &&
          jz03_spec->lh_mode == GA_LH_SHELL_GUIDE, "JZ-03 swung hybrid metadata mismatch");
    unsigned jz_widths = 0u;
    for (uint16_t e = 0u; e < jz03->event_count; ++e) {
        const ga_comp_event_t *ev = &jz03->events[e];
        CHECK(ev->at_units % 1500u == 0u, "JZ-03 ev %u at %u is not on 8th-note swing grid", e, ev->at_units);
        if (ev->at_units >= 12000u && ev->at_units < 21000u)
            CHECK(ev->at_units + ev->dur_units <= 21000u, "JZ-03 ev %u crosses even step 12", e);
        CHECK(ev->at_units != 21000u, "JZ-03 must rest on even step 12");
        jz_widths |= 1u << ev->action.voice_count;
    }
    CHECK((jz_widths & ((1u << 1) | (1u << 2) | (1u << 3))) == ((1u << 1) | (1u << 2) | (1u << 3)),
          "JZ-03 must combine 1-, 2- and 3-voice gestures (mask=0x%x)", jz_widths);

    bass_probe_t probe = {.midi = 38u};
    ga_comp_window_req_t req = {.gk_index=8u, .song_bar=5u, .bar_offset_units=1500u,
        .window_dur_units=10500u, .pattern_id=1085u, .chord=make_dm9(0u),
        .actual_bass_midi=71u, .bass_at=window_bass, .bass_ctx=&probe};
    ga_comp_render_result_t meta;
    ga_comp_note_out_t notes[64];
    int n = ga_comp_render_window(&req, NULL, notes, 64u, &meta);
    CHECK(probe.calls == 1u && probe.at == 61500u && n >= 3 && meta.voicing.phase1_count >= 3, "window-scoped bass query");
    const uint8_t *voices = meta.voicing.phase1_midis;
    uint8_t count = meta.voicing.phase1_count;
    CHECK(notes[0].midi == voices[count-1] && notes[1].midi == voices[count/2] &&
          notes[2].midi == voices[count-1], "Alberti high-middle-high contour");
    printf("[PASS] Adopted rhythms in seeded pool, Alberti fingers and straight-time bass callback\n");
    return 0;
}

static int run_e2e_song_walkthrough(bool print_out) {
    /* Realistic 4-bar verse-to-turnaround walkthrough receiving AFE HarmonicPlan + Bass + GrooveContract:
     * Bar 0 (GK-04A): Dm9 (bass D2=38) -> G13
     * Bar 1 (GK-04A, even): G13 (bass G2=43) -> Cmaj9
     * Bar 2 (GK-04A, intra-bar split 0..6000 Dm9 / 6000..12000 G13)
     * Bar 3 (GK-08A Fill turnaround): Cmaj9 (bass C2=36) -> Dm9 */
    const ga_comp_chord_t dm9 = make_dm9(0u);
    const ga_comp_chord_t g13 = make_g13(0u);
    const ga_comp_chord_t cmaj9 = make_cmaj9(0u);

    typedef struct {
        const char *label;
        uint8_t gk;
        uint16_t bar;
        uint16_t offset;
        uint16_t dur;
        uint8_t bar_use;
        uint16_t afe_tex;
        uint8_t bass;
        ga_comp_chord_t cur;
        ga_comp_chord_t nxt;
    } step_cfg_t;

    const step_cfg_t steps[5] = {
        { "Bar 0 [0..12000) Dm9 (GK-04A R&B Neo-Soul)",       4u, 0u,    0u, 12000u, GA_REGULAR,   11u, 38u, dm9,   g13   },
        { "Bar 1 [0..12000) G13 Even (GK-04A 1a Bass Lock)",  4u, 1u,    0u, 12000u, GA_REGULAR,   11u, 43u, g13,   cmaj9 },
        { "Bar 2 [0..6000) Split-A Dm9 (GK-04A)",             4u, 2u,    0u,  6000u, GA_REGULAR,   11u, 38u, dm9,   g13   },
        { "Bar 2 [6000..12000) Split-B G13 (GK-04A)",         4u, 2u, 6000u,  6000u, GA_REGULAR,   11u, 43u, g13,   cmaj9 },
        { "Bar 3 [0..12000) Cmaj9->Dm9 Fill Solo (GK-08F1)",  8u, 3u,    0u, 12000u, GA_DRUM_FILL, 48u, 36u, cmaj9, dm9   }
    };

    ga_comp_state_t st;
    ga_comp_state_init(&st);
    ga_comp_note_out_t notes[64];
    ga_comp_render_result_t meta;

    if (print_out) {
        printf("\n=== E2E REAL HOST CALL TRACE (Locked HarmonicPlan + Bass + GrooveContract -> Per-Note Output) ===\n");
    }

    for (size_t s = 0u; s < 5u; ++s) {
        ga_comp_window_req_t req;
        memset(&req, 0, sizeof(req));
        req.gk_index = steps[s].gk;
        req.drum_row = GA_ROW_A;
        req.song_bar = steps[s].bar;
        req.bar_offset_units = steps[s].offset;
        req.window_dur_units = steps[s].dur;
        req.bar_use = steps[s].bar_use;
        req.lofi_role = GA_LOFI_ROLE_ANY;
        req.phrase_bar_pos = (uint8_t)(steps[s].bar & 3u);
        req.reg_lo = 48u;
        req.reg_hi = 72u;
        req.actual_bass_midi = steps[s].bass;
        req.preferred_afe_tex_id = steps[s].afe_tex;
        req.seed = 2026u;
        req.chord = steps[s].cur;
        req.has_next_chord = 1u;
        req.next_chord = steps[s].nxt;

        int n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0, "E2E step %zu safety fail", s);
        CHECK(n >= 2, "E2E step %zu produced too few notes (%d)", s, n);

        if (print_out) {
            printf("-- %s | pat=%u arch=%u fb=%u notes=%d --\n",
                   steps[s].label, meta.used_pattern_id, meta.used_arch, meta.fallback_level, n);
            for (int i = 0; i < n; ++i) {
                char nm[8], fl[32];
                fmt_midi_name(notes[i].midi, nm);
                fmt_note_flags(notes[i].flags, fl);
                printf("   [%2d] start=%5u(%5u) roll=%+4dms dur=%5u midi=%2u(%-3s) vel=%3u slot=%u gid=%2u flags=%s\n",
                       i, notes[i].start_units, (unsigned)(req.bar_offset_units + notes[i].start_units),
                       notes[i].roll_offset_ms, notes[i].dur_units, notes[i].midi, nm,
                       notes[i].velocity, notes[i].voice_slot, notes[i].group_id, fl);
            }
        }
    }

    if (!print_out) {
        printf("[PASS] Real End-to-End 4-Bar Host Integration Trace (Cross-Bar + Intra-Bar Split + Turnaround)\n");
    }
    return 0;
}

static void print_golden_case(const char *title, const ga_comp_window_req_t *req, const ga_comp_note_out_t *notes, int n, const ga_comp_render_result_t *meta) {
    printf("\n=== %s | pat=%u arch=%u fb=%u eff=%u..%u count=%d ===\n",
           title, meta->used_pattern_id, meta->used_arch, meta->fallback_level,
           meta->voicing.eff_lo, meta->voicing.eff_hi, n);
    for (int i = 0; i < n; ++i) {
        char nm[8], fl[32];
        fmt_midi_name(notes[i].midi, nm);
        fmt_note_flags(notes[i].flags, fl);
        printf("  { start=%5u, abs=%5u, midi=%2u(%-3s), roll=%+4d, dur=%5u, vel=%3u, slot=%u, gid=%2u, flags=%s }\n",
               notes[i].start_units, (unsigned)(req->bar_offset_units + notes[i].start_units),
               notes[i].midi, nm, notes[i].roll_offset_ms, notes[i].dur_units,
               notes[i].velocity, notes[i].voice_slot, notes[i].group_id, fl);
    }
}

typedef struct {
    uint16_t start_units;
    uint8_t  midi;
    int16_t  roll_offset_ms;
    uint16_t dur_units;
    uint8_t  velocity;
    uint8_t  flags;
} golden_note_expect_t;

static int assert_golden_array(
    const char *label,
    const ga_comp_note_out_t *got,
    int got_n,
    const golden_note_expect_t *exp,
    int exp_n
) {
    CHECK(got_n == exp_n, "%s note count %d != expected %d", label, got_n, exp_n);
    for (int i = 0; i < exp_n; ++i) {
        CHECK(got[i].start_units == exp[i].start_units &&
              got[i].midi == exp[i].midi &&
              got[i].roll_offset_ms == exp[i].roll_offset_ms &&
              got[i].dur_units == exp[i].dur_units &&
              got[i].velocity == exp[i].velocity &&
              got[i].flags == exp[i].flags,
              "%s[%d] mismatch: got(st=%u,m=%u,r=%d,d=%u,v=%u,f=0x%02x) != exp(st=%u,m=%u,r=%d,d=%u,v=%u,f=0x%02x)",
              label, i,
              got[i].start_units, got[i].midi, got[i].roll_offset_ms, got[i].dur_units, got[i].velocity, got[i].flags,
              exp[i].start_units, exp[i].midi, exp[i].roll_offset_ms, exp[i].dur_units, exp[i].velocity, exp[i].flags);
    }
    return 0;
}

static int test_fixed_golden_vectors(bool print_golden) {
    ga_comp_note_out_t notes[64];
    ga_comp_render_result_t meta;
    ga_comp_state_t st;

    /* G1: R&B GK-04A (PT-04A even bar 1) Dm9 -> G13, Bass D2(38), reg 48..72 */
    {
        ga_comp_state_init(&st);
        ga_comp_window_req_t req;
        memset(&req, 0, sizeof(req));
        req.gk_index = 4u; req.drum_row = GA_ROW_B; req.song_bar = 1u;
        req.bar_offset_units = 0u; req.window_dur_units = 12000u; req.bar_use = GA_REGULAR;
        req.phrase_bar_pos = 1u; req.reg_lo = 48u; req.reg_hi = 72u;
        req.actual_bass_midi = 38u; req.pattern_id = 1040u;
        req.chord = make_dm9(0u); req.has_next_chord = 1u; req.next_chord = make_g13(0u);

        int n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0, "G1 safety");
        if (print_golden) print_golden_case("G1: R&B GK-04A Even Bar (Dm9->G13)", &req, notes, n, &meta);
        CHECK(meta.used_pattern_id == 1040u && meta.used_arch == GA_ARCH_DROP_3 && meta.fallback_level == GA_FALLBACK_NONE,
              "G1 meta mismatch");
        static const golden_note_expect_t g1_exp[] = {
            {     0u, 62u, -28,  420u, 57u, GA_NOTE_GRACE },
            {     0u, 53u,   0, 1860u, 69u, GA_NOTE_GROUP_HEAD },
            {     0u, 60u,   0, 1860u, 66u, 0u },
            {     0u, 64u,   0, 1860u, 75u, 0u },
            {  2250u, 53u,   0,  660u, 70u, GA_NOTE_GROUP_HEAD | GA_NOTE_RELEASE_BEFORE_SNARE },
            {  2250u, 60u,  18,  660u, 67u, GA_NOTE_ROLL_MEMBER | GA_NOTE_RELEASE_BEFORE_SNARE },
            {  2250u, 64u,  36,  660u, 76u, GA_NOTE_ROLL_MEMBER | GA_NOTE_RELEASE_BEFORE_SNARE },
            {  4500u, 53u,   0, 1950u, 70u, GA_NOTE_GROUP_HEAD },
            {  4500u, 60u,   0, 1950u, 67u, 0u },
            {  4500u, 64u,   0, 1950u, 76u, 0u },
            {  8250u, 53u,   0, 1020u, 67u, GA_NOTE_GROUP_HEAD },
            {  8250u, 60u,   0, 1020u, 64u, 0u },
            {  8250u, 64u,   0, 1020u, 73u, 0u },
            {  9750u, 60u,   0,  690u, 55u, GA_NOTE_GROUP_HEAD },
            { 10500u, 53u,   0,  750u, 63u, GA_NOTE_GROUP_HEAD | GA_NOTE_TRANSITION },
            { 10500u, 60u,   0,  690u, 69u, GA_NOTE_TRANSITION },
            { 11250u, 60u,   0,  750u, 72u, GA_NOTE_GROUP_HEAD | GA_NOTE_TRANSITION }
        };
        if (assert_golden_array("G1", notes, n, g1_exp, (int)(sizeof(g1_exp) / sizeof(g1_exp[0]))) != 0) return 1;
    }

    /* G2: Lo-fi GK-00A (PT-00B Roll tex 21) Fmaj9, Bass F2(41), floor 50..72 */
    {
        ga_comp_state_init(&st);
        ga_comp_window_req_t req;
        memset(&req, 0, sizeof(req));
        req.gk_index = 0u; req.drum_row = GA_ROW_A; req.song_bar = 0u;
        req.bar_offset_units = 0u; req.window_dur_units = 12000u; req.bar_use = GA_REGULAR;
        req.phrase_bar_pos = 0u; req.reg_lo = 48u; req.reg_hi = 72u;
        req.actual_bass_midi = 41u; req.preferred_afe_tex_id = 21u;
        req.chord = make_fmaj9(0u);

        int n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0, "G2 safety");
        if (print_golden) print_golden_case("G2: Lo-fi GK-00A PT-00B Roll (Fmaj9, 50..72)", &req, notes, n, &meta);
        CHECK(meta.used_pattern_id == 1001u && meta.voicing.eff_lo == 50u, "G2 pattern/floor mismatch");
        static const golden_note_expect_t g2_exp[] = {
            {     0u, 48u,   0, 1440u, 54u, GA_NOTE_GROUP_HEAD },
            {  1500u, 52u,   0, 1320u, 50u, GA_NOTE_GROUP_HEAD | GA_NOTE_RELEASE_BEFORE_SNARE },
            {  1500u, 55u,   0, 1320u, 60u, GA_NOTE_RELEASE_BEFORE_SNARE },
            {  1500u, 57u,  52, 1320u, 57u, GA_NOTE_ROLL_MEMBER | GA_NOTE_RELEASE_BEFORE_SNARE },
            {  1500u, 64u, 104, 1320u, 66u, GA_NOTE_ROLL_MEMBER | GA_NOTE_RELEASE_BEFORE_SNARE },
            {  4500u, 55u,   0, 2850u, 64u, 0u },
            {  4500u, 60u,   0, 2850u, 53u, GA_NOTE_GROUP_HEAD },
            {  4500u, 57u,  52, 2850u, 61u, GA_NOTE_ROLL_MEMBER },
            {  4500u, 64u, 104, 2850u, 70u, GA_NOTE_ROLL_MEMBER },
            {  7500u, 57u,   0, 1350u, 55u, GA_NOTE_GROUP_HEAD },
            {  7500u, 64u,   0, 1350u, 61u, 0u }
        };
        if (assert_golden_array("G2", notes, n, g2_exp, (int)(sizeof(g2_exp) / sizeof(g2_exp[0]))) != 0) return 1;
    }

    /* G3: Pianosong GK-08 (PT-08N PLANNED_UNKNOWN 48..60 + PT-08F1 Bar-4 solo turnaround), Cmaj9 -> Gadd9/F */
    {
        ga_comp_state_init(&st);
        ga_comp_window_req_t req;
        memset(&req, 0, sizeof(req));
        req.gk_index = 8u; req.drum_row = GA_ROW_A; req.song_bar = 0u;
        req.bar_offset_units = 0u; req.window_dur_units = 12000u; req.bar_use = GA_REGULAR;
        req.reg_lo = 48u; req.reg_hi = 72u;
        req.actual_bass_midi = 41u; req.pianosong_unknown_lead = 1u; req.require_flow_whitelist = 1u;
        req.chord = make_gadd9_over_f(0u); req.has_next_chord = 1u; req.next_chord = make_cmaj9(0u);

        int n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0, "G3a safety");
        if (print_golden) print_golden_case("G3a: Pianosong Unknown-Lead Narrow 48..60 (Gadd9/F)", &req, notes, n, &meta);
        CHECK(meta.used_pattern_id == 4080u && meta.voicing.eff_lo == 48u && meta.voicing.eff_hi == 60u, "G3a narrow mismatch");
        static const golden_note_expect_t g3a_exp[] = {
            {     0u, 50u,   0, 5940u, 61u, GA_NOTE_GROUP_HEAD },
            {     0u, 53u,  12, 5940u, 58u, GA_NOTE_ROLL_MEMBER },
            {     0u, 59u,  24, 5940u, 70u, GA_NOTE_ROLL_MEMBER },
            {  6000u, 50u,   0, 1440u, 58u, GA_NOTE_GROUP_HEAD },
            {  6000u, 53u,  12, 1440u, 55u, GA_NOTE_ROLL_MEMBER },
            {  6000u, 59u,  24, 1440u, 67u, GA_NOTE_ROLL_MEMBER },
            {  7500u, 50u,   0, 3900u, 61u, GA_NOTE_GROUP_HEAD },
            {  7500u, 53u,  12, 3900u, 58u, GA_NOTE_ROLL_MEMBER },
            {  7500u, 59u,  24, 3900u, 70u, GA_NOTE_ROLL_MEMBER }
        };
        if (assert_golden_array("G3a", notes, n, g3a_exp, (int)(sizeof(g3a_exp) / sizeof(g3a_exp[0]))) != 0) return 1;

        /* G3b: Bar-3 DrumFill solo turnaround PT-08F1 (2080) with allow_lh_inner=1 */
        memset(&req, 0, sizeof(req));
        req.gk_index = 8u; req.drum_row = GA_ROW_A; req.song_bar = 3u;
        req.bar_offset_units = 0u; req.window_dur_units = 12000u; req.bar_use = GA_DRUM_FILL;
        req.reg_lo = 48u; req.reg_hi = 72u; req.actual_bass_midi = 36u;
        req.allow_lh_inner = 1u; req.pattern_id = 1080u;
        req.chord = make_cmaj9(0u); req.has_next_chord = 1u; req.next_chord = make_dm9(0u);

        n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0, "G3b safety");
        if (print_golden) print_golden_case("G3b: Pianosong GK-08 Fill Bar-4 Solo Turnaround (Cmaj9->Dm9)", &req, notes, n, &meta);
        CHECK(meta.used_pattern_id == 2080u, "G3b should resolve Fill companion 2080");
        static const golden_note_expect_t g3b_exp[] = {
            {     0u, 52u,   0, 6000u, 62u, GA_NOTE_GROUP_HEAD },
            {     0u, 59u,  12, 6000u, 59u, GA_NOTE_ROLL_MEMBER },
            {     0u, 62u,  24, 6000u, 71u, GA_NOTE_ROLL_MEMBER },
            {  7500u, 52u,   0, 1380u, 62u, GA_NOTE_GROUP_HEAD },
            {  7500u, 59u,   0, 1380u, 68u, 0u },
            {  9000u, 52u,   0,  750u, 65u, GA_NOTE_GROUP_HEAD },
            {  9750u, 59u,   0,  750u, 61u, GA_NOTE_GROUP_HEAD },
            { 10500u, 62u,   0,  750u, 58u, GA_NOTE_GROUP_HEAD },
            /* B3 approaches the next Dm9 seventh C4 by semitone. */
            { 11250u, 59u,   0,  750u, 62u, GA_NOTE_GROUP_HEAD | GA_NOTE_TRANSITION }
        };
        if (assert_golden_array("G3b", notes, n, g3b_exp, (int)(sizeof(g3b_exp) / sizeof(g3b_exp[0]))) != 0) return 1;
    }

    /* G4: Pop GK-07B (PT-07A 3+3+2, Drop 2&4) & Jazz GK-02A (PT-02A Charleston rootless) */
    {
        ga_comp_state_init(&st);
        ga_comp_window_req_t req;
        memset(&req, 0, sizeof(req));
        req.gk_index = 7u; req.drum_row = GA_ROW_B; req.song_bar = 0u;
        req.bar_offset_units = 0u; req.window_dur_units = 12000u; req.bar_use = GA_REGULAR;
        req.reg_lo = 48u; req.reg_hi = 72u; req.actual_bass_midi = 36u; req.pattern_id = 1070u;
        req.chord = make_cmaj9(0u);

        int n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0, "G4a safety");
        if (print_golden) print_golden_case("G4a: Pop GK-07B PT-07A 3+3+2 Drop 2&4 (Cmaj9)", &req, notes, n, &meta);
        CHECK(meta.used_pattern_id == 1070u && meta.used_arch == GA_ARCH_DROP_2_4, "G4a arch mismatch");
        static const golden_note_expect_t g4a_exp[] = {
            {     0u, 52u,   0, 2040u, 69u, GA_NOTE_GROUP_HEAD },
            {     0u, 59u,  11, 2040u, 66u, GA_NOTE_ROLL_MEMBER },
            {     0u, 62u,  22, 2040u, 78u, GA_NOTE_ROLL_MEMBER },
            {  2250u, 52u,   0, 2040u, 68u, GA_NOTE_GROUP_HEAD },
            {  2250u, 59u,   0, 2040u, 65u, 0u },
            {  2250u, 62u,   0, 2040u, 77u, 0u },
            {  4500u, 52u,   0, 2760u, 71u, GA_NOTE_GROUP_HEAD | GA_NOTE_ACCENT },
            {  4500u, 59u,   0, 2760u, 68u, GA_NOTE_ACCENT },
            {  4500u, 62u,   0, 2760u, 80u, GA_NOTE_ACCENT },
            {  8250u, 52u,   0, 1680u, 68u, GA_NOTE_GROUP_HEAD },
            {  8250u, 59u,   0, 1680u, 65u, 0u },
            {  8250u, 62u,   0, 1680u, 77u, 0u },
            { 10500u, 52u,   0, 1320u, 64u, GA_NOTE_GROUP_HEAD },
            { 10500u, 59u,   0, 1320u, 61u, 0u },
            { 10500u, 62u,   0, 1320u, 73u, 0u }
        };
        if (assert_golden_array("G4a", notes, n, g4a_exp, (int)(sizeof(g4a_exp) / sizeof(g4a_exp[0]))) != 0) return 1;

        ga_comp_state_init(&st);
        memset(&req, 0, sizeof(req));
        req.gk_index = 2u; req.drum_row = GA_ROW_A; req.song_bar = 0u;
        req.bar_offset_units = 0u; req.window_dur_units = 12000u; req.bar_use = GA_REGULAR;
        req.reg_lo = 48u; req.reg_hi = 72u; req.actual_bass_midi = 38u; req.pattern_id = 1020u;
        req.chord = make_dm9(0u);

        n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0, "G4b safety");
        if (print_golden) print_golden_case("G4b: Jazz GK-02A PT-02A Charleston (Dm9)", &req, notes, n, &meta);
        static const golden_note_expect_t g4b_exp[] = {
            {  1500u, 53u,   0, 1020u, 61u, GA_NOTE_GROUP_HEAD },
            {  1500u, 60u,   0, 1020u, 58u, 0u },
            {  1500u, 64u,   0, 1020u, 67u, 0u },
            {  4500u, 53u,   0, 1620u, 68u, GA_NOTE_GROUP_HEAD },
            {  4500u, 60u,   0, 1620u, 65u, 0u },
            {  4500u, 64u,   0, 1620u, 74u, 0u },
            { 10500u, 53u,   0,  900u, 59u, GA_NOTE_GROUP_HEAD },
            { 10500u, 60u,   0,  900u, 65u, 0u }
        };
        if (assert_golden_array("G4b", notes, n, g4b_exp, (int)(sizeof(g4b_exp) / sizeof(g4b_exp[0]))) != 0) return 1;
    }

    /* G5: 4-Level Graceful Fallback Stress (Zero individual MIDI pitch-clamping!) */
    {
        ga_comp_state_init(&st);
        ga_comp_window_req_t req;
        memset(&req, 0, sizeof(req));
        req.gk_index = 6u; req.drum_row = GA_ROW_A; req.song_bar = 0u;
        req.bar_offset_units = 0u; req.window_dur_units = 12000u; req.bar_use = GA_REGULAR;
        req.reg_lo = 53u; req.reg_hi = 57u; /* Only F3(53) & A3(57) inside 53..57 for Dm9 */
        req.max_voices = 3u; req.pattern_id = 1060u;
        req.chord = make_dm9(0u);

        int n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0, "G5a safety");
        if (print_golden) print_golden_case("G5a: Reduced-Voices Fallback (Dm9 in tight 53..57)", &req, notes, n, &meta);
        CHECK(meta.fallback_level == GA_FALLBACK_REDUCED_VOICES && meta.voicing.phase1_count == 2u, "G5a fallback mismatch");
        static const golden_note_expect_t g5a_exp[] = {
            {     0u, 53u,   0, 2700u, 66u, GA_NOTE_GROUP_HEAD },
            {     0u, 57u,   9, 2700u, 72u, GA_NOTE_ROLL_MEMBER },
            {  4500u, 53u,   0, 4140u, 69u, GA_NOTE_GROUP_HEAD | GA_NOTE_ACCENT },
            {  4500u, 57u,   0, 4140u, 75u, GA_NOTE_ACCENT },
            {  9000u, 53u,   0, 1500u, 54u, GA_NOTE_GROUP_HEAD },
            {  9000u, 57u,   0, 1500u, 60u, 0u }
        };
        if (assert_golden_array("G5a", notes, n, g5a_exp, (int)(sizeof(g5a_exp) / sizeof(g5a_exp[0]))) != 0) return 1;

        /* G5b: Minimal pattern fallback on short tail window (3000..4500u -> GK-00 avoid at 3000u -> auto-shifts to 3750u!) */
        memset(&req, 0, sizeof(req));
        req.gk_index = 0u; req.drum_row = GA_ROW_A; req.song_bar = 0u;
        req.bar_offset_units = 3000u; req.window_dur_units = 1500u; req.bar_use = GA_REGULAR;
        req.reg_lo = 50u; req.reg_hi = 72u; req.pattern_id = 1003u; /* AFE-00D only hits 0 and 6000 -> misses 3000..4500! */
        req.chord = make_dm9(0u);
        n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0, "G5b safety");
        if (print_golden) print_golden_case("G5b: Minimal-Pattern Avoid-Dodging Fallback (3000..4500u)", &req, notes, n, &meta);
        CHECK(meta.fallback_level == GA_FALLBACK_MINIMAL_PATTERN, "G5b fallback mismatch");
        static const golden_note_expect_t g5b_exp[] = {
            {   750u, 53u,   0,  750u, 57u, GA_NOTE_GROUP_HEAD },
            {   750u, 57u,   0,  750u, 57u, 0u },
            {   750u, 60u,   0,  750u, 62u, 0u }
        };
        if (assert_golden_array("G5b", notes, n, g5b_exp, (int)(sizeof(g5b_exp) / sizeof(g5b_exp[0]))) != 0) return 1;

        /* G5c: Clean Rest on impossible 61..61 Dm9 window */
        memset(&req, 0, sizeof(req));
        req.gk_index = 6u; req.reg_lo = 61u; req.reg_hi = 61u; /* C#4 not in Dm9! */
        req.window_dur_units = 12000u; req.chord = make_dm9(0u);
        n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(n == 0 && meta.fallback_level == GA_FALLBACK_REST, "G5c impossible window must rest cleanly");
        if (print_golden) print_golden_case("G5c: Clean Rest Fallback (No chord tone in 61..61)", &req, notes, n, &meta);
    }

    if (!print_golden) {
        printf("[PASS] Fixed Golden Vectors G1..G5 (Bit-Exact Verified Across All Reference Notes + Rest)\n");
    }
    return 0;
}

int main(int argc, char **argv) {
    bool print_golden = false;
    for (int i = 1; i < argc; ++i) {
        if (strcmp(argv[i], "--print-golden") == 0) {
            print_golden = true;
        }
    }

    printf("=== AuraFlow x Gemini Comp 3.0 C17 Verification Suite ===\n");
    if (test_structural_and_api_bounds() != 0) return 1;
    if (test_groove2_pocket_avoid_and_fills() != 0) return 1;
    if (test_transposition_narrow_and_lofi_floor() != 0) return 1;
    if (test_parity_intrabar_chord_polyphony_roll_and_drumsoff() != 0) return 1;
    if (test_rendered_textures() != 0) return 1;
    if (test_altered_window_budget() != 0) return 1;
    if (test_bassless_group_heads() != 0) return 1;
    if (test_lh_anchor_partners() != 0) return 1;
    if (test_authored_rhythm() != 0) return 1;
    if (test_53_afe_textures_and_5paths_realization() != 0) return 1;
    if (test_planned_backing() != 0) return 1;
    if (test_lead_floor_routing() != 0) return 1;
    if (test_window_theme_continuity() != 0) return 1;
    if (test_role_draws() != 0) return 1;
    if (test_adopted_rhythms_and_bass_callback() != 0) return 1;
    if (test_bass_window_inputs() != 0) return 1;
    if (test_split_fill_support() != 0) return 1;
    if (test_ensemble_attack() != 0) return 1;
    if (test_split_response_and_lh_waves() != 0) return 1;
    if (test_piano_fill_in_simple_mode() != 0) return 1;
    if (run_e2e_song_walkthrough(false) != 0) return 1;
    if (test_fixed_golden_vectors(print_golden) != 0) return 1;

    if (print_golden) {
        if (run_e2e_song_walkthrough(true) != 0) return 1;
    }

    printf("\n=== Footprint Report ===\n");
    printf("Total patterns      : %zu (30 Gemini Core + 15 AFE Adopted + 17 Signature rhythms + 20 Fill + 10 DrumsOff + 10 Narrow)\n",
           ga_comp_total_pattern_count());
    printf("Voice spec entries  : %zu\n", ga_comp_voice_spec_count());
    printf("Event gesture rules : %zu\n", ga_comp_gesture_count());
    printf("Estimated .rodata   : %zu bytes (%.2f KB)\n",
           ga_comp_rodata_bytes_estimate(), (double)ga_comp_rodata_bytes_estimate() / 1024.0);
    printf("ALL CHECKS PASSED.\n");
    return 0;
}
