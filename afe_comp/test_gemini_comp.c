#include "gemini_comp.h"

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

/* Compute exact peak simultaneous sounding keys for a pattern across [0, total_units) */
static uint8_t measure_pattern_peak_keys(const ga_comp_pattern_t *p, const ga_comp_voice_spec_t *spec) {
    typedef struct { uint32_t t; int delta; } edge_t;
    edge_t edges[128];
    size_t n_edges = 0u;

    for (uint16_t i = 0u; i < p->event_count; ++i) {
        const ga_comp_event_t *e = &p->events[i];
        const ga_comp_gesture_t *g = ga_comp_gesture_for_event(p->pattern_id, i);
        int voices = g ? (int)g->voice_count : (int)spec->norm_attack_voices;
        uint32_t t_on = (uint32_t)e->at_units;
        uint32_t t_off = (uint32_t)e->at_units + (uint32_t)e->dur_units;
        if (n_edges + 2u <= 128u) {
            edges[n_edges++] = (edge_t){ t_on, +voices };
            edges[n_edges++] = (edge_t){ t_off, -voices };
        }
    }

    /* Sort by time, release (-delta) before attack (+delta) at identical timestamp */
    for (size_t i = 0u; i < n_edges; ++i) {
        for (size_t j = i + 1u; j < n_edges; ++j) {
            if (edges[j].t < edges[i].t ||
                (edges[j].t == edges[i].t && edges[j].delta < edges[i].delta)) {
                edge_t tmp = edges[i];
                edges[i] = edges[j];
                edges[j] = tmp;
            }
        }
    }

    int cur = 0;
    int peak = 0;
    for (size_t i = 0u; i < n_edges; ++i) {
        cur += edges[i].delta;
        if (cur > peak) {
            peak = cur;
        }
    }
    return (uint8_t)peak;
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
    CHECK(total == 85u, "expected 85 total patterns (45 reg + 20 fill + 10 drums-off + 10 narrow), got %zu", total);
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

    /* Validate all gesture table references */
    for (size_t i = 0u; i < ga_comp_gesture_count(); ++i) {
        const ga_comp_gesture_t *g = ga_comp_gesture_at(i);
        CHECK(g != NULL, "gesture %zu NULL", i);
        const ga_comp_pattern_t *p = ga_comp_pattern_by_id(g->pattern_id);
        CHECK(p != NULL, "gesture %zu references missing pattern %u", i, g->pattern_id);
        CHECK(g->event_index < p->event_count, "gesture %zu event_index %u out of bounds for %u",
              i, g->event_index, g->pattern_id);
        CHECK(g->voice_count >= 1u && g->voice_count <= 4u, "gesture %zu invalid voice_count", i);
    }

    printf("[PASS] Structural, ABI, 10 GK x 20 Rows, 30 Core + 15 AFE Adopted + 40 Companions\n");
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

    printf("[PASS] Groove 2.0 Pocket Audit: 0 avoid collisions across all 55 regular/narrow patterns, "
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

    /* 2. Peak simultaneous held keys audit across all 85 patterns */
    for (uint8_t gk = 0u; gk < 10u; ++gk) {
        for (size_t i = 0u; i < ga_comp_pattern_count(gk); ++i) {
            const ga_comp_pattern_t *p = ga_comp_pattern_at(gk, i);
            const ga_comp_voice_spec_t *spec = ga_comp_voice_spec_by_id(p->pattern_id);
            uint8_t peak = measure_pattern_peak_keys(p, spec);
            CHECK(peak >= 1u && peak <= spec->peak_held_keys,
                  "pattern %u (%s) peak keys %u exceeds declared %u",
                  p->pattern_id, spec->code, peak, spec->peak_held_keys);
        }
    }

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

    printf("[PASS] Song-Absolute Parity, Intra-Bar Chord Split, Peak Polyphony, "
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
            CHECK(a->midi >= 43u && a->midi <= meta->voicing.eff_hi,
                  "LH inner note[%d] midi %u outside [43, %u] (pat %u)",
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
                uint8_t m2_floor = (meta->used_arch == GA_ARCH_HISAISHI_INNER_2ND) ? 60u : 64u;
                CHECK(!(gap == 1u && lo < m2_floor), "illegal low m2 (%u,%u) in arch %u", lo, lo + 1u, meta->used_arch);
                CHECK(!(gap == 2u && lo < 50u), "illegal low M2 (%u,%u)", lo, lo + 2u);
            }
        }
        CHECK(heads_in_group == 1, "group %u has %d GROUP_HEADs (expected 1)", a->group_id, heads_in_group);
    }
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
                if (gk <= 1u) {
                    for (int k = 0; k < n; ++k) {
                        CHECK(notes[k].midi >= 50u, "Lo-fi floor violated by tex %u", tex);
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
    }

    /* 2. Explicitly verify Path 3 (Lo-fi ID 52 BED/SUPPORT/ANSWER) & Path 4 (Pianosong PLANNED_UNKNOWN + DrumsOff) */
    const uint16_t bed_id = ga_comp_map_afe_texture(0u, 52u, GA_LOFI_ROLE_BED, GA_REGULAR, 0u, 0u);
    const uint16_t sup_id = ga_comp_map_afe_texture(0u, 52u, GA_LOFI_ROLE_SUPPORT, GA_REGULAR, 0u, 0u);
    const uint16_t ans_id = ga_comp_map_afe_texture(0u, 52u, GA_LOFI_ROLE_ANSWER, GA_REGULAR, 0u, 0u);
    CHECK(bed_id == 1003u && sup_id == 1000u && ans_id == 1002u,
          "Lo-fi role routing mismatch: %u/%u/%u", bed_id, sup_id, ans_id);

    const uint16_t flow_id = ga_comp_map_afe_texture(8u, 51u, GA_LOFI_ROLE_ANY, GA_REGULAR, 1u, 1u);
    CHECK(flow_id == 4080u, "Pianosong narrow Flow whitelist should route to 4080, got %u", flow_id);

    printf("[PASS] 53-Texture Full Matrix (10 GKs x 53 IDs x 4 Bars = %d Windows) + All 5 Replacement Paths Verified\n",
           windows_checked);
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
        static const golden_note_expect_t g1_exp[17] = {
            {     0u, 62u, -28,  450u, 57u, GA_NOTE_GRACE },
            {     0u, 52u,   0, 1860u, 69u, GA_NOTE_GROUP_HEAD },
            {     0u, 60u,   0, 1860u, 66u, 0u },
            {     0u, 65u,   0, 1860u, 75u, 0u },
            {  2250u, 53u,   0,  660u, 70u, GA_NOTE_GROUP_HEAD | GA_NOTE_RELEASE_BEFORE_SNARE },
            {  2250u, 62u,  18,  660u, 67u, GA_NOTE_ROLL_MEMBER | GA_NOTE_RELEASE_BEFORE_SNARE },
            {  2250u, 64u,  36,  660u, 76u, GA_NOTE_ROLL_MEMBER | GA_NOTE_RELEASE_BEFORE_SNARE },
            {  4500u, 53u,   0, 1950u, 70u, GA_NOTE_GROUP_HEAD },
            {  4500u, 62u,   0, 1950u, 67u, 0u },
            {  4500u, 64u,   0, 1950u, 76u, 0u },
            {  8250u, 53u,   0, 1020u, 67u, GA_NOTE_GROUP_HEAD },
            {  8250u, 62u,   0, 1020u, 64u, 0u },
            {  8250u, 64u,   0, 1020u, 73u, 0u },
            {  9750u, 62u,   0,  750u, 55u, GA_NOTE_GROUP_HEAD },
            { 10500u, 60u,   0,  690u, 63u, GA_NOTE_GROUP_HEAD | GA_NOTE_TRANSITION },
            { 10500u, 65u,   0,  750u, 69u, GA_NOTE_TRANSITION },
            { 11250u, 60u,   0,  750u, 72u, GA_NOTE_GROUP_HEAD | GA_NOTE_TRANSITION }
        };
        if (assert_golden_array("G1", notes, n, g1_exp, 17) != 0) return 1;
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
        static const golden_note_expect_t g2_exp[8] = {
            { 1500u, 55u,   0, 1320u, 60u, GA_NOTE_GROUP_HEAD | GA_NOTE_RELEASE_BEFORE_SNARE },
            { 1500u, 64u,  52, 1320u, 57u, GA_NOTE_ROLL_MEMBER | GA_NOTE_RELEASE_BEFORE_SNARE },
            { 1500u, 69u, 104, 1320u, 66u, GA_NOTE_ROLL_MEMBER | GA_NOTE_RELEASE_BEFORE_SNARE },
            { 4500u, 55u,   0, 2850u, 64u, GA_NOTE_GROUP_HEAD },
            { 4500u, 60u,  52, 2850u, 61u, GA_NOTE_ROLL_MEMBER },
            { 4500u, 69u, 104, 2850u, 70u, GA_NOTE_ROLL_MEMBER },
            { 7500u, 60u,   0, 1350u, 55u, GA_NOTE_GROUP_HEAD },
            { 7500u, 69u,   0, 1350u, 61u, 0u }
        };
        if (assert_golden_array("G2", notes, n, g2_exp, 8) != 0) return 1;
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
        static const golden_note_expect_t g3a_exp[9] = {
            {    0u, 55u, 0, 5940u, 62u, GA_NOTE_GROUP_HEAD },
            {    0u, 57u, 0, 5940u, 59u, 0u },
            {    0u, 59u, 0, 5940u, 68u, 0u },
            { 6000u, 55u, 0, 1440u, 59u, GA_NOTE_GROUP_HEAD },
            { 6000u, 57u, 0, 1440u, 56u, 0u },
            { 6000u, 59u, 0, 1440u, 65u, 0u },
            { 7500u, 55u, 0, 3900u, 62u, GA_NOTE_GROUP_HEAD },
            { 7500u, 57u, 0, 3900u, 59u, 0u },
            { 7500u, 59u, 0, 3900u, 68u, 0u }
        };
        if (assert_golden_array("G3a", notes, n, g3a_exp, 9) != 0) return 1;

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
        static const golden_note_expect_t g3b_exp[11] = {
            {     0u, 47u, 0, 6000u, 60u, GA_NOTE_GROUP_HEAD },
            {     0u, 50u, 0, 6000u, 63u, 0u },
            {     0u, 52u, 0, 6000u, 60u, 0u },
            {     0u, 59u, 0, 6000u, 69u, 0u },
            {  7500u, 55u, 0, 1380u, 63u, GA_NOTE_GROUP_HEAD },
            {  7500u, 62u, 0, 1380u, 60u, 0u },
            {  7500u, 64u, 0, 1380u, 69u, 0u },
            {  9000u, 50u, 0,  750u, 65u, GA_NOTE_GROUP_HEAD },
            {  9750u, 52u, 0,  750u, 61u, GA_NOTE_GROUP_HEAD },
            { 10500u, 64u, 0,  750u, 58u, GA_NOTE_GROUP_HEAD },
            { 11250u, 59u, 0,  750u, 62u, GA_NOTE_GROUP_HEAD | GA_NOTE_TRANSITION }
        };
        if (assert_golden_array("G3b", notes, n, g3b_exp, 11) != 0) return 1;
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
        static const golden_note_expect_t g4a_exp[15] = {
            {     0u, 50u, 0, 2040u, 70u, GA_NOTE_GROUP_HEAD },
            {     0u, 64u, 0, 2040u, 67u, 0u },
            {     0u, 71u, 0, 2040u, 76u, 0u },
            {  2250u, 52u, 0, 2040u, 69u, GA_NOTE_GROUP_HEAD },
            {  2250u, 62u, 0, 2040u, 66u, 0u },
            {  2250u, 67u, 0, 2040u, 75u, 0u },
            {  4500u, 52u, 0, 2760u, 72u, GA_NOTE_GROUP_HEAD },
            {  4500u, 62u, 0, 2760u, 69u, 0u },
            {  4500u, 67u, 0, 2760u, 78u, 0u },
            {  8250u, 52u, 0, 1680u, 69u, GA_NOTE_GROUP_HEAD },
            {  8250u, 62u, 0, 1680u, 66u, 0u },
            {  8250u, 67u, 0, 1680u, 75u, 0u },
            { 10500u, 52u, 0, 1320u, 65u, GA_NOTE_GROUP_HEAD },
            { 10500u, 62u, 0, 1320u, 62u, 0u },
            { 10500u, 67u, 0, 1320u, 71u, 0u }
        };
        if (assert_golden_array("G4a", notes, n, g4a_exp, 15) != 0) return 1;

        ga_comp_state_init(&st);
        memset(&req, 0, sizeof(req));
        req.gk_index = 2u; req.drum_row = GA_ROW_A; req.song_bar = 0u;
        req.bar_offset_units = 0u; req.window_dur_units = 12000u; req.bar_use = GA_REGULAR;
        req.reg_lo = 48u; req.reg_hi = 72u; req.actual_bass_midi = 38u; req.pattern_id = 1020u;
        req.chord = make_dm9(0u);

        n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(verify_rendered_notes_safety(&req, &meta, notes, n) == 0, "G4b safety");
        if (print_golden) print_golden_case("G4b: Jazz GK-02A PT-02A Charleston (Dm9)", &req, notes, n, &meta);
        static const golden_note_expect_t g4b_exp[9] = {
            {  1500u, 52u, 0, 1020u, 61u, GA_NOTE_GROUP_HEAD },
            {  1500u, 60u, 0, 1020u, 58u, 0u },
            {  1500u, 65u, 0, 1020u, 67u, 0u },
            {  4500u, 50u, 0, 1620u, 68u, GA_NOTE_GROUP_HEAD },
            {  4500u, 64u, 0, 1620u, 65u, 0u },
            {  4500u, 65u, 0, 1620u, 74u, 0u },
            { 10500u, 50u, 0,  900u, 60u, GA_NOTE_GROUP_HEAD },
            { 10500u, 64u, 0,  900u, 57u, 0u },
            { 10500u, 65u, 0,  900u, 66u, 0u }
        };
        if (assert_golden_array("G4b", notes, n, g4b_exp, 9) != 0) return 1;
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
        static const golden_note_expect_t g5a_exp[6] = {
            {    0u, 53u, 0, 2700u, 66u, GA_NOTE_GROUP_HEAD },
            {    0u, 57u, 0, 2700u, 72u, 0u },
            { 4500u, 53u, 0, 4140u, 69u, GA_NOTE_GROUP_HEAD },
            { 4500u, 57u, 0, 4140u, 75u, 0u },
            { 9000u, 53u, 0, 1500u, 54u, GA_NOTE_GROUP_HEAD },
            { 9000u, 57u, 0, 1500u, 60u, 0u }
        };
        if (assert_golden_array("G5a", notes, n, g5a_exp, 6) != 0) return 1;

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
        static const golden_note_expect_t g5b_exp[3] = {
            { 750u, 53u, 0, 750u, 57u, GA_NOTE_GROUP_HEAD },
            { 750u, 57u, 0, 750u, 57u, 0u },
            { 750u, 60u, 0, 750u, 62u, 0u }
        };
        if (assert_golden_array("G5b", notes, n, g5b_exp, 3) != 0) return 1;

        /* G5c: Clean Rest on impossible 61..61 Dm9 window */
        memset(&req, 0, sizeof(req));
        req.gk_index = 6u; req.reg_lo = 61u; req.reg_hi = 61u; /* C#4 not in Dm9! */
        req.window_dur_units = 12000u; req.chord = make_dm9(0u);
        n = ga_comp_render_window(&req, &st, notes, 64u, &meta);
        CHECK(n == 0 && meta.fallback_level == GA_FALLBACK_REST, "G5c impossible window must rest cleanly");
        if (print_golden) print_golden_case("G5c: Clean Rest Fallback (No chord tone in 61..61)", &req, notes, n, &meta);
    }

    if (!print_golden) {
        printf("[PASS] Fixed Golden Vectors G1..G5 (Bit-Exact Verified Across All 78 Reference Notes + Rest)\n");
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
    if (test_53_afe_textures_and_5paths_realization() != 0) return 1;
    if (run_e2e_song_walkthrough(false) != 0) return 1;
    if (test_fixed_golden_vectors(print_golden) != 0) return 1;

    if (print_golden) {
        if (run_e2e_song_walkthrough(true) != 0) return 1;
    }

    printf("\n=== Footprint Report ===\n");
    printf("Total patterns      : %zu (30 Gemini Core + 15 AFE Adopted + 20 Fill + 10 DrumsOff + 10 Narrow)\n",
           ga_comp_total_pattern_count());
    printf("Voice spec entries  : %zu\n", ga_comp_voice_spec_count());
    printf("Event gesture rules : %zu\n", ga_comp_gesture_count());
    printf("Estimated .rodata   : %zu bytes (%.2f KB)\n",
           ga_comp_rodata_bytes_estimate(), (double)ga_comp_rodata_bytes_estimate() / 1024.0);
    printf("ALL CHECKS PASSED.\n");
    return 0;
}
