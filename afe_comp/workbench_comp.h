// Emit straight 480 PPQN phrase input. The host applies its clock after all phrase edits.
#ifndef WORKBENCH_COMP_H
#define WORKBENCH_COMP_H
#include "gemini_comp.h"
#include "comp_plan.h"
#include <math.h>
#include <stdbool.h>

typedef struct {
    ga_comp_state_t state;
    ga_comp_chord_t current, next;
    ga_comp_note_out_t notes[128]; /* One bar, at most 16 attacks of up to six fingers. */
} CompWindowPlayer;

typedef bool (*CompEmit)(void *context, int midi, int lh, int velocity, int on, int off,
                         int flags, int jitter_ticks, int roll_ms, int group_id);

static inline ga_comp_chord_t comp_chord(int key, int minor, int root, int bass,
                                         uint32_t intervals, int final, unsigned chord_scale_intervals, unsigned avoids) {
    ga_comp_chord_t ch = {.root_pc = root, .bass_pc = bass, .third_pc = GA_COMP_NO_PC,
                          .seventh_pc = GA_COMP_NO_PC, .is_final_chord = final, .avoid_pc_mask = avoids};
    unsigned scale = chord_scale_intervals ? chord_scale_intervals : minor ? 0x5adu : 0xab5u;
    if (chord_scale_intervals) key = root;
    ch.key_scale_mask = ((scale << key) | (scale >> (12 - key))) & 0xfff;
    for (int i = 0; i < 32; ++i) {
        if (!(intervals & (UINT32_C(1) << i))) continue;
        int pc = (root + i) % 12;
        ch.chord_pc_mask |= 1u << pc;
        if (i >= 12 || i == 9) ch.color_pc_mask |= 1u << pc;
        else ch.stable_pc_mask |= 1u << pc;
        if (i == 3 || i == 4) ch.third_pc = pc;
        if (i == 10 || i == 11) ch.seventh_pc = pc;
    }
    if (ch.third_pc == GA_COMP_NO_PC) {
        if (intervals & (UINT32_C(1) << 5)) ch.third_pc = (root + 5) % 12;
        else if (intervals & (UINT32_C(1) << 2)) ch.third_pc = (root + 2) % 12;
    }
    return ch;
}

/* A button ending is one sustained attack using the normal chord solver. */
static inline bool comp_play_button(CompWindowPlayer *p, int groove, int narrow, int tick,
                                    CompEmit emit, void *ctx) {
    ga_comp_window_req_t req = {.chord = p->current, .gk_index = groove, .allow_lh_inner = 1,
                                .max_voices = 3, .reg_lo = 48, .reg_hi = narrow ? 60 : 72};
    ga_comp_voicing_result_t v;
    if (ga_comp_solve_voicing(&req, ga_comp_resolve_arch(groove, 0), &p->state, &v)) return false;
    if (!v.phase1_count) return true;
    if (v.lh_inner_midi >= 0 && !emit(ctx, v.lh_inner_midi, 1, 70, tick, tick + 3782, 0, 0, 0, 0)) return false;
    for (int i = 0; i < v.phase1_count; ++i)
        if (!emit(ctx, v.phase1_midis[i], 0, 67-3*i, tick + (19*(i+1)), tick + 3782, 0, 0, 0, 0)) return false;
    return true;
}

static inline int comp_play_window(CompWindowPlayer *p, int groove, int row, unsigned seed,
        int use, int pattern, int planned, int narrow, int bass, int bass_high, unsigned bass_avoids, int density, float energy, int afe_clock,
        float written, float length, float entry, float end, float jitter, bool attack_once, bool support_fill,
        CompEmit emit, void *ctx) {
    /* Fixed-point gain avoids a fused multiply-add rounding a half-step
     * velocity differently on WASM and native hosts. Energy is in [0,1]. */
    const int gain = 780000 + 28 * (int)lroundf(energy * 10000);
    float win_lo = fmaxf(written, entry);
    float win_hi = fminf(written + length, end);
    const ga_comp_pattern_t *selected = pattern ? ga_comp_pattern_by_id(pattern) : NULL;
    if (win_hi <= win_lo + 1e-6f) {
        return selected && selected->gk_index == groove ? selected->pattern_id : (1000 + groove * 10);
    }
    int bar = (int)floorf(win_lo / 4.0f);
    ga_comp_window_req_t req = {
        .exclude_straight_bossa = afe_clock != 0,
        .planned_pattern = planned != 0,
        .attack_once = attack_once,
        .pattern_id = selected && selected->gk_index == groove ? selected->pattern_id : 0,
        .gk_index = groove, .drum_row = row + 1, .song_bar = bar,
        .bar_offset_units = (uint16_t)lroundf((win_lo - bar * 4.0f) * GA_COMP_UNITS_PER_BEAT),
        .window_dur_units = (uint16_t)lroundf((win_hi - win_lo) * GA_COMP_UNITS_PER_BEAT),
        .bar_use = use, .density_hint = density, .phrase_bar_pos = bar % 4,
        .actual_bass_midi = bass, .allow_lh_inner = !bass,
        .lh_wave_floor = bass && (groove >= 7 || groove < 2) ? bass_high + 4 : 0,
        .bass_avoid_keys = bass_avoids,
        .reg_lo = bass_high >= (groove < 2 ? 50 : 48) ? bass_high + 1 : (groove < 2 ? 50 : 48), .reg_hi = narrow ? 60 : 72,
        .preferred_afe_tex_id = 255, .seed = seed,
        .chord = p->current, .next_chord = p->next, .has_next_chord = !p->current.is_final_chord
    };
    ga_comp_render_result_t meta;
    /* Offbeat-only patterns keep all their original attacks. The previous
     * pattern's own upbeat is read in its original phase using the new grip. */
    if (!attack_once && entry < written && !comp_attack(req.pattern_id, bar, 0, bass)) {
        ga_comp_window_req_t pickup = req;
        pickup.song_bar = bar - 1;
        pickup.phrase_bar_pos = (bar - 1) % 4;
        pickup.window_dur_units = (uint16_t)lroundf((float)(written-entry) * GA_COMP_UNITS_PER_BEAT);
        pickup.bar_offset_units = GA_COMP_UNITS_PER_BAR - pickup.window_dur_units;
        int n = ga_comp_render_window(&pickup, &p->state, p->notes, 128, &meta);
        if (n < 0 || meta.total_generated > 128) return -1;
        const int tick = (int)lroundf((float)entry * 480);
        for (int i = 0; i < n; ++i) {
            const ga_comp_note_out_t *key = &p->notes[i];
            if (key->start_units || key->roll_offset_ms < 0) continue;
            int off = tick + (key->dur_units * 4 + 12) / 25;
            int vel = (key->velocity * gain + 500000) / 1000000;
            if (!emit(ctx, key->midi, key->hand == GA_HAND_LH_ONLY, vel > 127 ? 127 : vel,
                      tick, off, key->flags, 0, key->roll_offset_ms, key->group_id)) return -1;
        }
    }
    const int base = (int)lroundf(win_lo * 480);
    const int entry_tick = (int)lroundf(entry * 480);
    const int end_tick = (int)lroundf(end * 480);
    int count = ga_comp_render_window(&req, &p->state, p->notes, 128, &meta);
    if (count < 0 || meta.total_generated > 128) return -1;
    if (support_fill) ga_comp_support_fill(&req, p->notes, (size_t)count);
    for (int i = 0; i < count; ++i) {
        ga_comp_note_out_t n = p->notes[i];
        /* Advance only an authored beat-one group. Its release remains tied
         * to the written phrase so the next breath does not grow by a pickup. */
        const int pushed = entry < written && !n.start_units;
        const int on = pushed ? entry_tick : base + (n.start_units * 4 + 12) / 25;
        if (on < entry_tick || on >= end_tick) continue;
        uint32_t h = (seed ^ ((uint32_t)bar * GA_COMP_UNITS_PER_BAR + req.bar_offset_units + n.start_units)) * 2654435761u;
        int jitter_ticks = attack_once ? 0 : (int)lroundf(jitter * 480 * ((h >> 16) / 32768.0f - 1));
        if (on == entry_tick) {
            if (n.roll_offset_ms < 0) continue;
            if (jitter_ticks < 0 || entry < written) jitter_ticks = 0;
        }
        int off = base + ((n.start_units + n.dur_units) * 4 + 12) / 25;
        if (off > end_tick) off = end_tick;
        if (off <= on) continue;
        int vel = (n.velocity * gain + 500000) / 1000000;
        if (!emit(ctx, n.midi, n.hand == GA_HAND_LH_ONLY, vel > 127 ? 127 : vel,
                  on, off, n.flags, jitter_ticks, n.roll_offset_ms, n.group_id)) return -1;
    }
    return meta.used_pattern_id;
}
#endif
