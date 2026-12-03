/*
 * Harmonic Atelier 2.0 — Isomorphic GNU C17 Core Engine (harmony_engine.h)
 * Standard: -std=gnu17 -O2 -Wall -Wextra -Werror
 * Architecture: Master Clock -> Harmony Engine -> Multi-Track Arranger -> SMF Writer
 */
#ifndef HARMONIC_ATELIER_ENGINE_H
#define HARMONIC_ATELIER_ENGINE_H

#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

#define HA_PPQN               480u
#define HA_BEATS_PER_BAR      4u
#define HA_TICKS_PER_BAR      (HA_PPQN * HA_BEATS_PER_BAR)
#define HA_TICKS_PER_16TH     (HA_PPQN / 4u)
#define HA_MAX_NOTES          8192u
#define HA_MAX_CCS            4096u
#define HA_MAX_CHORDS         128u

/* Locked Harmony Policy Constants */
#define HA_LOCKED_SEC_DOM_PCT       30u
#define HA_LOCKED_MODAL_BORROW_PCT  30u
#define HA_LOCKED_RHYTHM_COMPRESS   1u

typedef enum {
    HA_TRI_AUTO = 0,
    HA_TRI_ON   = 1,
    HA_TRI_OFF  = 2
} ha_tristate_t;

typedef enum {
    HA_TRACK_PIANO = 0,
    HA_TRACK_BASS  = 1,
    HA_TRACK_PAD   = 2,
    HA_TRACK_DRUMS = 3
} ha_track_id_t;

typedef struct {
    const char *suffix;
    uint8_t interval_count;
    uint8_t intervals[6];
    uint8_t guide_count;
    uint8_t guides[3];
} ha_chord_quality_t;

static const ha_chord_quality_t HA_CHORD_REGISTRY[] = {
  { "7", 4u, { 0, 4, 7, 10, 0, 0 }, 2u, { 4, 10, 0 } },
  { "9", 5u, { 0, 4, 7, 10, 14, 0 }, 3u, { 4, 10, 14 } },
  { "13", 6u, { 0, 4, 7, 10, 14, 21 }, 3u, { 4, 10, 21 } },
  { "maj7", 4u, { 0, 4, 7, 11, 0, 0 }, 2u, { 4, 11, 0 } },
  { "maj9", 5u, { 0, 4, 7, 11, 14, 0 }, 3u, { 4, 11, 14 } },
  { "6/9", 5u, { 0, 4, 7, 9, 14, 0 }, 3u, { 4, 9, 14 } },
  { "add9", 4u, { 0, 4, 7, 14, 0, 0 }, 2u, { 4, 14, 0 } },
  { "sus2", 4u, { 0, 2, 7, 14, 0, 0 }, 2u, { 2, 7, 0 } },
  { "m7", 4u, { 0, 3, 7, 10, 0, 0 }, 2u, { 3, 10, 0 } },
  { "m9", 5u, { 0, 3, 7, 10, 14, 0 }, 3u, { 3, 10, 14 } },
  { "m11", 6u, { 0, 3, 7, 10, 14, 17 }, 3u, { 3, 10, 17 } },
  { "m(maj7)", 4u, { 0, 3, 7, 11, 0, 0 }, 2u, { 3, 11, 0 } },
  { "7sus4", 5u, { 0, 5, 7, 10, 14, 0 }, 3u, { 5, 10, 14 } },
  { "7b9", 5u, { 0, 4, 7, 10, 13, 0 }, 3u, { 4, 10, 13 } },
  { "7alt", 5u, { 0, 4, 8, 10, 15, 0 }, 3u, { 4, 10, 15 } },
  { "m7b5", 4u, { 0, 3, 6, 10, 0, 0 }, 3u, { 3, 6, 10 } },
  { "dim7", 4u, { 0, 3, 6, 9, 0, 0 }, 3u, { 3, 6, 9 } },
  { "maj7#11", 5u, { 0, 4, 7, 11, 18, 0 }, 3u, { 4, 11, 18 } }
};

typedef struct {
    uint32_t bar;
    uint32_t start_tick;
    uint32_t duration_ticks;
    uint8_t  root_pc;
    uint8_t  quality_idx;
    uint8_t  energy_pct;
    const char *symbol;
    const char *roman;
} ha_chord_event_t;

typedef struct {
    uint8_t  channel;
    uint8_t  pitch;
    uint8_t  velocity;
    uint32_t start_tick;
    uint32_t duration_ticks;
} ha_note_t;

typedef struct {
    uint8_t  channel;
    uint8_t  controller;
    uint8_t  value;
    uint32_t tick;
} ha_cc_t;

typedef struct {
    uint8_t   channel;
    uint8_t   program;
    uint8_t   volume;
    uint8_t   pan;
    uint8_t   reverb_send;
    uint8_t   chorus_send;
    uint8_t   brightness;
    uint8_t   attack_time;
    size_t    note_count;
    ha_note_t notes[HA_MAX_NOTES];
    size_t    cc_count;
    ha_cc_t   ccs[HA_MAX_CCS];
} ha_track_t;

typedef struct {
    uint32_t ppqn;
    uint32_t bpm;
    uint32_t total_bars;
    uint32_t total_ticks;
    double   swing_ratio;
    int32_t  snare_layback_ticks;
    int32_t  hat_offset_ticks;
    int32_t  bass_offset_ticks;
    int32_t  piano_offset_ticks;
    int32_t  humanize_max_ticks;
    uint8_t  gm_piano_prog;
    uint8_t  gm_bass_prog;
    uint8_t  gm_pad_prog;
    uint8_t  gm_drum_kit;
    bool     default_bass_auto;
    bool     default_pad_auto;
} ha_groove_contract_t;

typedef struct {
    uint32_t      seed;
    uint8_t       key_pc;
    uint32_t      bpm;
    uint32_t      groove_index;
    uint32_t      piano_texture_index;
    uint8_t       drum_variant; /* 0 = A, 1 = B */
    bool          drums_enabled;
    bool          drum_fill_enabled;
    ha_tristate_t bass_mode;
    ha_tristate_t pad_mode;
} ha_config_t;

typedef struct {
    ha_groove_contract_t contract;
    ha_track_t piano;
    ha_track_t bass;
    ha_track_t pad;
    ha_track_t drums;
    uint32_t   checksum;
} ha_arrangement_t;

/* Deterministic Mulberry32 PRNG (identical to TypeScript engine) */
typedef struct {
    uint32_t state;
} ha_rng_t;

static inline void ha_rng_init(ha_rng_t *rng, uint32_t seed) {
    rng->state = seed ? seed : 0x9e3779b9u;
}

static inline uint32_t ha_rng_next(ha_rng_t *rng) {
    rng->state += 0x6d2b79f5u;
    uint32_t t = (rng->state ^ (rng->state >> 15)) * (1u | rng->state);
    t = (t + ((t ^ (t >> 7)) * (61u | t))) ^ t;
    return t ^ (t >> 14);
}

static inline int32_t ha_rng_range(ha_rng_t *rng, int32_t lo, int32_t hi) {
    if (hi <= lo) return lo;
    uint32_t span = (uint32_t)(hi - lo + 1);
    return lo + (int32_t)(ha_rng_next(rng) % span);
}

static inline uint32_t ha_derive_seed(uint32_t base, uint32_t salt) {
    uint32_t x = base ^ (salt * 0x9e3779b1u);
    x ^= x >> 16;
    x *= 0x7feb352du;
    x ^= x >> 15;
    x *= 0x846ca68bu;
    x ^= x >> 16;
    return x;
}

static inline uint8_t ha_clamp_u8(int32_t v, int32_t lo, int32_t hi) {
    if (v < lo) return (uint8_t)lo;
    if (v > hi) return (uint8_t)hi;
    return (uint8_t)v;
}

/* Layer 1: Shared GrooveContract micro-timing mapper */
static inline uint32_t ha_apply_groove_tick(
    uint32_t bar,
    uint32_t step16,
    ha_track_id_t track,
    bool is_snare,
    bool is_hat,
    const ha_groove_contract_t *c,
    ha_rng_t *rng
) {
    uint32_t beat = step16 / 4u;
    uint32_t sub  = step16 % 4u;
    double offset = (double)sub * (double)HA_TICKS_PER_16TH;

    if (c->swing_ratio >= 0.60) {
        if (sub == 2u) offset = (double)HA_PPQN * c->swing_ratio;
        else if (sub == 1u) offset = (double)HA_PPQN * 0.30;
        else if (sub == 3u) offset = (double)HA_PPQN * 0.82;
    } else if (c->swing_ratio > 0.505) {
        double pair = (double)HA_PPQN / 2.0;
        if (sub == 1u) offset = pair * c->swing_ratio;
        else if (sub == 3u) offset = pair + pair * c->swing_ratio;
    }

    int32_t role = 0;
    if (track == HA_TRACK_DRUMS) {
        if (is_snare) role = c->snare_layback_ticks;
        else if (is_hat) role = c->hat_offset_ticks;
    } else if (track == HA_TRACK_BASS) {
        role = c->bass_offset_ticks;
    } else if (track == HA_TRACK_PIANO) {
        role = c->piano_offset_ticks;
    }

    int32_t hum = (rng && c->humanize_max_ticks > 0)
        ? ha_rng_range(rng, -c->humanize_max_ticks, c->humanize_max_ticks)
        : 0;

    int64_t raw = (int64_t)(bar * HA_TICKS_PER_BAR + beat * HA_PPQN)
                + (int64_t)llround(offset) + (int64_t)role + (int64_t)hum;
    if (raw < 0) raw = 0;
    if (raw > (int64_t)(c->total_ticks - 20u)) raw = (int64_t)(c->total_ticks - 20u);
    return (uint32_t)raw;
}

static inline void ha_push_note(ha_track_t *t, uint8_t pitch, uint8_t vel, uint32_t start, uint32_t dur) {
    if (t->note_count >= HA_MAX_NOTES) return;
    t->notes[t->note_count++] = (ha_note_t){
        .channel = t->channel,
        .pitch = ha_clamp_u8((int32_t)pitch, 0, 127),
        .velocity = ha_clamp_u8((int32_t)vel, 1, 127),
        .start_tick = start,
        .duration_ticks = dur < 20u ? 20u : dur
    };
}

static inline void ha_push_cc(ha_track_t *t, uint8_t cc, uint8_t val, uint32_t tick) {
    if (t->cc_count >= HA_MAX_CCS) return;
    t->ccs[t->cc_count++] = (ha_cc_t){
        .channel = t->channel,
        .controller = cc & 0x7fu,
        .value = val & 0x7fu,
        .tick = tick
    };
}

static int ha_cmp_note(const void *a, const void *b) {
    const ha_note_t *na = (const ha_note_t *)a;
    const ha_note_t *nb = (const ha_note_t *)b;
    if (na->start_tick != nb->start_tick) return na->start_tick < nb->start_tick ? -1 : 1;
    if (na->pitch != nb->pitch) return na->pitch < nb->pitch ? -1 : 1;
    return 0;
}

/* Strict zero-overlap hygiene pass */
static inline void ha_sanitize_track(ha_track_t *t, uint32_t total_ticks) {
    if (t->note_count == 0) return;
    qsort(t->notes, t->note_count, sizeof(ha_note_t), ha_cmp_note);

    int32_t last_idx[128];
    for (int i = 0; i < 128; i++) last_idx[i] = -1;

    size_t write_pos = 0;
    for (size_t i = 0; i < t->note_count; i++) {
        ha_note_t cur = t->notes[i];
        if (cur.start_tick >= total_ticks - 20u) continue;
        if (cur.start_tick + cur.duration_ticks > total_ticks - 2u) {
            cur.duration_ticks = (total_ticks - 2u) - cur.start_tick;
        }
        if (cur.duration_ticks < 15u) cur.duration_ticks = 15u;

        int32_t prev_i = last_idx[cur.pitch];
        if (prev_i >= 0) {
            ha_note_t *prev = &t->notes[prev_i];
            if (prev->start_tick == cur.start_tick) {
                if (cur.velocity > prev->velocity) prev->velocity = cur.velocity;
                continue;
            }
            if (cur.start_tick <= prev->start_tick + 19u) {
                continue;
            }
            uint32_t max_end = cur.start_tick - 4u;
            if (prev->start_tick + prev->duration_ticks > max_end) {
                prev->duration_ticks = max_end - prev->start_tick;
            }
        }
        last_idx[cur.pitch] = (int32_t)write_pos;
        t->notes[write_pos++] = cur;
    }
    t->note_count = write_pos;
}

/* Verify strictly zero same-pitch overlaps */
static inline size_t ha_count_overlaps(const ha_track_t *t) {
    size_t overlaps = 0;
    uint32_t end_by_pitch[128];
    bool seen[128];
    memset(end_by_pitch, 0, sizeof(end_by_pitch));
    memset(seen, 0, sizeof(seen));
    for (size_t i = 0; i < t->note_count; i++) {
        uint8_t p = t->notes[i].pitch;
        if (seen[p] && t->notes[i].start_tick < end_by_pitch[p]) {
            overlaps++;
        }
        seen[p] = true;
        end_by_pitch[p] = t->notes[i].start_tick + t->notes[i].duration_ticks;
    }
    return overlaps;
}

/* Layer 3: Multi-track arrangement renderer */
static inline void ha_render_arrangement(
    const ha_config_t *cfg,
    const ha_groove_contract_t *contract,
    const ha_chord_event_t *chords,
    size_t chord_count,
    ha_arrangement_t *out
) {
    memset(out, 0, sizeof(*out));
    out->contract = *contract;

    out->piano.channel = 0; out->piano.program = contract->gm_piano_prog; out->piano.volume = 104; out->piano.pan = 58; out->piano.reverb_send = 24;
    out->bass.channel  = 1; out->bass.program  = contract->gm_bass_prog;  out->bass.volume  = 94;  out->bass.pan  = 64; out->bass.reverb_send  = 0; /* Strict dry low-end */
    out->pad.channel   = 2; out->pad.program   = contract->gm_pad_prog;   out->pad.volume   = 62;  out->pad.pan   = 74; out->pad.reverb_send   = 60;
    out->pad.chorus_send = 28; out->pad.brightness = 48; out->pad.attack_time = 78; /* Tucked rear halo (-12.5 dB, dark cutoff, slow attack) */
    out->drums.channel = 9; out->drums.program = contract->gm_drum_kit;   out->drums.volume = 96;  out->drums.pan = 64; out->drums.reverb_send = 8;

    ha_rng_t rng_d, rng_b, rng_p;
    ha_rng_init(&rng_d, ha_derive_seed(cfg->seed, 0x4452554du));
    ha_rng_init(&rng_b, ha_derive_seed(cfg->seed, 0x42415353u));
    ha_rng_init(&rng_p, ha_derive_seed(cfg->seed, 0x5049414eu));

    /* 1. Drums (Variant A / B + 4-bar Transition Fill) */
    if (cfg->drums_enabled) {
        for (uint32_t bar = 0; bar < contract->total_bars; bar++) {
            bool is_fill = cfg->drum_fill_enabled && ((bar + 1u) % 4u == 0u);
            for (uint32_t s = 0; s < 16u; s += 2u) {
                if (is_fill && s >= 10u) continue;
                uint8_t hat_p = (cfg->groove_index == 2u) ? 51u : 42u;
                uint32_t tk = ha_apply_groove_tick(bar, s, HA_TRACK_DRUMS, false, true, contract, &rng_d);
                ha_push_note(&out->drums, hat_p, (uint8_t)(s % 4u == 0u ? 62u : 46u), tk, HA_TICKS_PER_16TH);
            }
            uint32_t k0 = ha_apply_groove_tick(bar, 0u, HA_TRACK_DRUMS, false, false, contract, &rng_d);
            ha_push_note(&out->drums, 36u, 94u, k0, HA_TICKS_PER_16TH);
            uint32_t k2 = ha_apply_groove_tick(bar, cfg->drum_variant == 0u ? 10u : 9u, HA_TRACK_DRUMS, false, false, contract, &rng_d);
            if (!is_fill) ha_push_note(&out->drums, 36u, 84u, k2, HA_TICKS_PER_16TH);

            uint32_t sn1 = ha_apply_groove_tick(bar, 4u, HA_TRACK_DRUMS, true, false, contract, &rng_d);
            ha_push_note(&out->drums, cfg->drum_variant == 0u ? 38u : 37u, 82u, sn1, HA_TICKS_PER_16TH);
            if (!is_fill) {
                uint32_t sn2 = ha_apply_groove_tick(bar, 12u, HA_TRACK_DRUMS, true, false, contract, &rng_d);
                ha_push_note(&out->drums, 38u, 86u, sn2, HA_TICKS_PER_16TH);
            } else {
                const uint8_t fill_p[4] = { 38u, 50u, 47u, 45u };
                const uint32_t fill_s[4] = { 10u, 12u, 13u, 14u };
                for (int f = 0; f < 4; f++) {
                    uint32_t ft = ha_apply_groove_tick(bar, fill_s[f], HA_TRACK_DRUMS, f == 0, false, contract, &rng_d);
                    ha_push_note(&out->drums, fill_p[f], (uint8_t)(70u + f * 6u), ft, HA_TICKS_PER_16TH);
                }
            }
        }
    }

    /* 2. Bass, Piano Comp & Rule-Driven Pad (with CC11 Expression) */
    for (size_t i = 0; i < chord_count; i++) {
        const ha_chord_event_t *ch = &chords[i];
        const ha_chord_quality_t *q = &HA_CHORD_REGISTRY[ch->quality_idx];
        bool bass_on = (cfg->bass_mode == HA_TRI_ON) || (cfg->bass_mode == HA_TRI_AUTO && contract->default_bass_auto);
        bool pad_on  = (cfg->pad_mode  == HA_TRI_ON) || (cfg->pad_mode  == HA_TRI_AUTO && contract->default_pad_auto);

        uint8_t bass_root = (uint8_t)(36u + (ch->root_pc % 12u));
        if (bass_root > 47u) bass_root -= 12u;

        if (bass_on) {
            uint32_t bt = ha_apply_groove_tick(ch->bar, (ch->start_tick % HA_TICKS_PER_BAR) / HA_TICKS_PER_16TH, HA_TRACK_BASS, false, false, contract, &rng_b);
            uint32_t bdur = ch->duration_ticks > 40u ? ch->duration_ticks - 20u : ch->duration_ticks;
            ha_push_note(&out->bass, bass_root, 86u, bt, bdur);
        }

        /* Piano Comping: adapts left hand cleanly when Bass is active */
        uint32_t start_step = (ch->start_tick % HA_TICKS_PER_BAR) / HA_TICKS_PER_16TH;
        uint32_t p_tick = ha_apply_groove_tick(ch->bar, start_step, HA_TRACK_PIANO, false, false, contract, &rng_p);
        uint32_t p_dur  = ch->duration_ticks > 60u ? ch->duration_ticks - 30u : ch->duration_ticks;
        uint8_t base_root = (uint8_t)((bass_on ? 48u : 40u) + (ch->root_pc % 12u));
        for (uint8_t iv = 0; iv < q->interval_count && iv < 4u; iv++) {
            uint8_t pitch = (uint8_t)(base_root + q->intervals[iv]);
            if (bass_on && pitch < 52u) pitch += 12u;
            if (pitch > 75u) pitch -= 12u;
            ha_push_note(&out->piano, pitch, (uint8_t)(68u + (ch->energy_pct / 6u)), p_tick + (uint32_t)iv * 10u, p_dur);
        }

        /* Rule-Driven Pad with tucked background level & smooth CC11 Expression curve */
        if (pad_on) {
            uint32_t pad_dur = ch->duration_ticks > 32u ? ch->duration_ticks - 20u : ch->duration_ticks;
            for (uint8_t g = 0; g < q->guide_count; g++) {
                uint8_t pp = (uint8_t)(60u + ((ch->root_pc + q->guides[g]) % 12u));
                if (pp < 55u) pp += 12u;
                if (pp > 71u) pp -= 12u;
                uint8_t pvel = ha_clamp_u8((int32_t)(36u + (ch->energy_pct / 5u)), 34, 56);
                ha_push_note(&out->pad, pp, pvel, ch->start_tick, pad_dur);
            }
            for (uint32_t k = 0; k <= 6u; k++) {
                double t = (double)k / 6.0;
                double shape = sin(t * 3.14159265 * 0.88 + 0.12);
                uint8_t expr = ha_clamp_u8((int32_t)llround(52.0 + shape * 44.0), 48, 98);
                uint32_t cc_tick = ch->start_tick + (uint32_t)llround(t * (double)(pad_dur > 8u ? pad_dur - 8u : 0u));
                ha_push_cc(&out->pad, 11u, expr, cc_tick);
            }
        }
    }

    ha_sanitize_track(&out->piano, contract->total_ticks);
    ha_sanitize_track(&out->bass,  contract->total_ticks);
    ha_sanitize_track(&out->pad,   contract->total_ticks);
    ha_sanitize_track(&out->drums, contract->total_ticks);

    /* Deterministic FNV-1a arrangement checksum */
    uint32_t h = 0x811c9dc5u;
    const ha_track_t *all_t[4] = { &out->piano, &out->bass, &out->pad, &out->drums };
    for (int ti = 0; ti < 4; ti++) {
        for (size_t ni = 0; ni < all_t[ti]->note_count; ni++) {
            const ha_note_t *n = &all_t[ti]->notes[ni];
            h ^= ((uint32_t)n->channel << 20) ^ ((uint32_t)n->pitch << 12) ^ ((uint32_t)n->velocity << 4) ^ (n->start_tick & 0xffffu);
            h *= 0x01000193u;
        }
    }
    out->checksum = h;
}

/* Minimal Standard MIDI File (SMF Type 1) binary writer */
static inline void ha_write_be16(FILE *f, uint16_t v) {
    fputc((int)((v >> 8) & 0xffu), f);
    fputc((int)(v & 0xffu), f);
}

static inline void ha_write_be32(FILE *f, uint32_t v) {
    fputc((int)((v >> 24) & 0xffu), f);
    fputc((int)((v >> 16) & 0xffu), f);
    fputc((int)((v >> 8) & 0xffu), f);
    fputc((int)(v & 0xffu), f);
}

static inline size_t ha_encode_vlq(uint8_t *buf, uint32_t v) {
    uint8_t tmp[5];
    size_t n = 0;
    tmp[n++] = (uint8_t)(v & 0x7fu);
    v >>= 7;
    while (v > 0u) {
        tmp[n++] = (uint8_t)((v & 0x7fu) | 0x80u);
        v >>= 7;
    }
    for (size_t i = 0; i < n; i++) buf[i] = tmp[n - 1u - i];
    return n;
}

typedef struct {
    uint32_t tick;
    uint8_t  order;
    uint8_t  len;
    uint8_t  data[4];
} ha_smf_ev_t;

static int ha_cmp_smf_ev(const void *a, const void *b) {
    const ha_smf_ev_t *ea = (const ha_smf_ev_t *)a;
    const ha_smf_ev_t *eb = (const ha_smf_ev_t *)b;
    if (ea->tick != eb->tick) return ea->tick < eb->tick ? -1 : 1;
    if (ea->order != eb->order) return ea->order < eb->order ? -1 : 1;
    return 0;
}

static inline void ha_write_track_chunk(FILE *f, const ha_track_t *t) {
    size_t cap = t->note_count * 2u + t->cc_count + 16u;
    ha_smf_ev_t *evs = (ha_smf_ev_t *)calloc(cap, sizeof(ha_smf_ev_t));
    if (!evs) return;
    size_t count = 0;
    uint8_t ch = t->channel & 0x0fu;

    evs[count++] = (ha_smf_ev_t){ 0u, 0u, 2u, { (uint8_t)(0xc0u | ch), t->program, 0u, 0u } };
    evs[count++] = (ha_smf_ev_t){ 0u, 0u, 3u, { (uint8_t)(0xb0u | ch), 7u,  t->volume, 0u } };
    evs[count++] = (ha_smf_ev_t){ 0u, 0u, 3u, { (uint8_t)(0xb0u | ch), 10u, t->pan, 0u } };
    evs[count++] = (ha_smf_ev_t){ 0u, 0u, 3u, { (uint8_t)(0xb0u | ch), 91u, t->reverb_send, 0u } };
    if (t->chorus_send > 0u) evs[count++] = (ha_smf_ev_t){ 0u, 0u, 3u, { (uint8_t)(0xb0u | ch), 93u, t->chorus_send, 0u } };
    if (t->brightness > 0u)  evs[count++] = (ha_smf_ev_t){ 0u, 0u, 3u, { (uint8_t)(0xb0u | ch), 74u, t->brightness, 0u } };
    if (t->attack_time > 0u) evs[count++] = (ha_smf_ev_t){ 0u, 0u, 3u, { (uint8_t)(0xb0u | ch), 73u, t->attack_time, 0u } };

    for (size_t i = 0; i < t->cc_count; i++) {
        evs[count++] = (ha_smf_ev_t){ t->ccs[i].tick, 2u, 3u, { (uint8_t)(0xb0u | ch), t->ccs[i].controller, t->ccs[i].value, 0u } };
    }
    for (size_t i = 0; i < t->note_count; i++) {
        const ha_note_t *n = &t->notes[i];
        evs[count++] = (ha_smf_ev_t){ n->start_tick, 3u, 3u, { (uint8_t)(0x90u | ch), n->pitch, n->velocity, 0u } };
        evs[count++] = (ha_smf_ev_t){ n->start_tick + n->duration_ticks, 1u, 3u, { (uint8_t)(0x80u | ch), n->pitch, 0u, 0u } };
    }

    qsort(evs, count, sizeof(ha_smf_ev_t), ha_cmp_smf_ev);

    uint8_t *buf = (uint8_t *)malloc(count * 9u + 16u);
    if (!buf) { free(evs); return; }
    size_t pos = 0;
    uint32_t prev_tick = 0u;
    for (size_t i = 0; i < count; i++) {
        uint32_t delta = evs[i].tick >= prev_tick ? evs[i].tick - prev_tick : 0u;
        pos += ha_encode_vlq(buf + pos, delta);
        for (uint8_t b = 0; b < evs[i].len; b++) buf[pos++] = evs[i].data[b];
        prev_tick = evs[i].tick;
    }
    buf[pos++] = 0x00u; buf[pos++] = 0xffu; buf[pos++] = 0x2fu; buf[pos++] = 0x00u;

    fwrite("MTrk", 1, 4, f);
    ha_write_be32(f, (uint32_t)pos);
    fwrite(buf, 1, pos, f);

    free(buf);
    free(evs);
}

static inline bool ha_export_smf(const char *path, const ha_arrangement_t *arr) {
    FILE *f = fopen(path, "wb");
    if (!f) return false;

    /* MThd: Format 1, 5 tracks (Conductor + 4 Instrument tracks) */
    fwrite("MThd", 1, 4, f);
    ha_write_be32(f, 6u);
    ha_write_be16(f, 1u);
    ha_write_be16(f, 5u);
    ha_write_be16(f, (uint16_t)arr->contract.ppqn);

    /* Track 0: Conductor Tempo & 4/4 Time Signature */
    uint32_t mpqn = 60000000u / arr->contract.bpm;
    uint8_t tempo_track[19] = {
        0x00u, 0xffu, 0x58u, 0x04u, 0x04u, 0x02u, 0x18u, 0x08u,
        0x00u, 0xffu, 0x51u, 0x03u,
        (uint8_t)((mpqn >> 16) & 0xffu), (uint8_t)((mpqn >> 8) & 0xffu), (uint8_t)(mpqn & 0xffu),
        0x00u, 0xffu, 0x2fu, 0x00u
    };
    fwrite("MTrk", 1, 4, f);
    ha_write_be32(f, sizeof(tempo_track));
    fwrite(tempo_track, 1, sizeof(tempo_track), f);

    ha_write_track_chunk(f, &arr->piano);
    ha_write_track_chunk(f, &arr->bass);
    ha_write_track_chunk(f, &arr->pad);
    ha_write_track_chunk(f, &arr->drums);

    fclose(f);
    return true;
}

#endif /* HARMONIC_ATELIER_ENGINE_H */
