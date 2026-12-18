// Articulate one straight 480 PPQN harmony window. Both hosts provide the actual,
// onset-ordered keys. Only attack-sized scratch is needed on the generation stack.
#ifndef AURAFLOW_COMP_PHRASE_H
#define AURAFLOW_COMP_PHRASE_H
#include "gemini_comp.h"
#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>

typedef struct { int on, off, pitch, vel, flags; } PhraseKey;
typedef struct {
    void *host;
    PhraseKey (*read)(void *, int);
    void (*edit)(void *, int, int off, int velocity);
} PhraseKeys;
typedef struct {
    int groove, tier, bar, end, ceiling;
    unsigned scale, targets, avoid_steps, solo_steps;
    bool legato, connect;
    unsigned guides, low_avoids;
} PhraseWindow;
typedef struct { int count, target; PhraseKey keys[3]; } PhraseLine;

/* Passing tones bridge the local scale only where the sounding chord permits it.
 * Exclude both semitone neighbours (also catches compound ninths), including
 * the written slash bass. A plain triad/add9 cannot acquire a seventh here. */
static inline void phrase_apply_chord(PhraseWindow *w, const ga_comp_chord_t *ch) {
    unsigned sounding = ch->chord_pc_mask | (1u << ch->bass_pc);
    unsigned neighbours = ((sounding << 1) | (sounding >> 11) |
                           (sounding >> 1) | (sounding << 11)) & 0xfffu;
    unsigned sevenths = (1u << ((ch->root_pc + 10u) % 12u)) | (1u << ((ch->root_pc + 11u) % 12u));
    w->scale &= ~(ch->avoid_pc_mask | neighbours | (sevenths & ~ch->chord_pc_mask));
    w->low_avoids = ch->color_pc_mask & ((1u << ((ch->root_pc + 1u) % 12u)) |
                    (1u << ((ch->root_pc + 2u) % 12u)) | (1u << ((ch->root_pc + 3u) % 12u)));
    w->guides = ga_comp_guide_mask(ch);
}

static inline int phrase_max(int a, int b) { return a > b ? a : b; }
static inline int phrase_min(int a, int b) { return a < b ? a : b; }
static inline bool phrase_has_bit(const uint32_t bits[4], int pitch) {
    return pitch >= 0 && pitch < 128 && (bits[pitch / 32] & (UINT32_C(1) << (pitch % 32))) != 0u;
}
static inline void phrase_set_bit(uint32_t bits[4], int pitch) {
    if (pitch >= 0 && pitch < 128) bits[pitch / 32] |= UINT32_C(1) << (pitch % 32);
}

// Middle-register target mask, C3..A4. Never octave-fold a destination voice.
static inline unsigned phrase_target(int pitch) {
    return pitch >= 48 && pitch <= 69 ? 1u << (pitch - 48) : 0;
}
static inline bool phrase_reserved(unsigned mask, int tick) {
    int step = ((tick + 30) % 1920) / 120;
    return ((tick + 30) % 120) <= 60 && (mask & (1u << step));
}
// Do not lengthen a finger into an unplayed backbeat. A written sustain is intentional.
static inline int phrase_gate(int off, int until, unsigned avoid) {
    for (int slot = (off + 119) / 120; slot * 120 < until; ++slot)
        if (avoid & (1u << (slot % 16))) return phrase_max(off, slot * 120 - 24);
    return phrase_max(off, until);
}
static inline bool phrase_conflicts_line(int pitch, PhraseLine line, int pass_lo) {
    if (pitch > pass_lo - 3) return true;
    for (int k = 0; k < line.count; ++k) {
        int diff = abs(pitch - line.keys[k].pitch);
        if (diff <= 2 || diff == 13) return true;
    }
    return false;
}

typedef struct { uint32_t bits[4]; int high, second, velocity, on, off, count; bool accented; } PhraseGrip;
static inline PhraseGrip phrase_grip(PhraseKeys io, int from, int count, int *after) {
    PhraseGrip grip = {0};
    grip.on = io.read(io.host, from).on;
    int i = from;
    for (; i < count; ++i) {
        PhraseKey n = io.read(io.host, i);
        if (n.on - grip.on > 36) break; // rolled fingers at one attack, never a sixteenth
        if (n.flags & GA_NOTE_ACCENT) grip.accented = true;
        if (!phrase_has_bit(grip.bits, n.pitch)) {
            phrase_set_bit(grip.bits, n.pitch);
            if (n.pitch > grip.high) { grip.second = grip.high; grip.high = n.pitch; }
            else if (n.pitch > grip.second) grip.second = n.pitch;
            ++grip.count;
        }
        grip.velocity = phrase_max(grip.velocity, n.vel);
        grip.off = phrase_max(grip.off, n.off);
    }
    *after = i;
    return grip;
}

static inline PhraseLine phrase_line(PhraseWindow w, PhraseGrip g, const uint32_t held[4]) {
    PhraseLine best = {0};
    int tail = w.end - g.on;
    if (!w.connect || !w.targets || tail < 360) return best;
    bool sparse_style = w.groove < 4;
    int budget = sparse_style ? 1 : w.tier == 0 ? 2 : 2 + (w.bar % 3 == 0);
    bool sparse_turn = w.bar % 4 == 2 || (w.groove == 0 && w.bar % 8 == 3);
    if ((sparse_style && !sparse_turn) || (w.tier == 0 && w.bar % 2 != 0)) return best;
    int cap = phrase_min(w.ceiling, g.high + 2), best_cost = 1000;
    // Passing tones respect snare backbeats (beats 2/3/4), never choking Pop's 4& pickup slot.
    unsigned backbeat_avoid = w.avoid_steps & ((1u << 4) | (1u << 8) | (1u << 12));
    int min_bloom = sparse_style ? 120 : 210;
    for (int source = 48; source <= cap; ++source) {
        if (!phrase_has_bit(g.bits, source)) continue;
        for (int target = 48; target <= cap; ++target) {
            if (!(w.targets & phrase_target(target)) || abs(target-source) > 8) continue;
            PhraseLine path = {0};
            int dir = target > source ? 1 : -1, prev = source;
            for (int m = source + dir; m != target && target != source; m += dir) {
                if (!(w.scale & (1u << (m % 12)))) continue;
                if (abs(m-prev) > 2 || path.count >= budget) { path.count = 0; break; }
                // Never emit a pseudo-passing note that simply re-strikes an already sounding pitch.
                if (path.count == 0 && phrase_has_bit(held, m)) { path.count = 0; break; }
                path.keys[path.count++].pitch = m;
                prev = m;
            }
            // A common tone can turn through one fresh diatonic neighbor and resolve.
            if (source == target) {
                int side = w.bar % 2 ? 1 : -1;
                for (int gap = 1; gap <= 2; ++gap) {
                    int m = source + side * gap;
                    if (m >= 48 && m <= cap && !phrase_has_bit(held, m) && (w.scale & (1u << (m % 12)))) {
                        path.keys[path.count++].pitch = m;
                        break;
                    }
                }
            }
            if (!path.count || abs(path.keys[path.count-1].pitch-target) > 2) continue;
            if (path.count == 1 && phrase_has_bit(held, path.keys[0].pitch)) continue;
            // Pace passing lines naturally without starving the final chord block or creating >1b vacuums:
            // - 3-note runs always glide as tight 16ths (0.75b total)
            // - 2-note runs use smooth 8ths (1.0b) on spacious PianoSong/Ballad tails, tight 16ths (0.5b) otherwise
            // - 1-note pickups use 8th (0.5b) when space permits, 16th (0.25b) otherwise.
            int step_ticks = 120;
            if (!sparse_style && w.groove >= 6) {
                if (path.count == 2 && tail >= 690 && (w.groove >= 8 || (w.groove == 7 && tail >= 720)))
                    step_ticks = 240;
                else if (path.count == 1 && tail >= 450)
                    step_ticks = 240;
            }
            bool ok = true;
            for (int k = 0; k < path.count; ++k)
                if (path.keys[k].pitch < 52 && (w.low_avoids & (1u << (path.keys[k].pitch % 12)))) ok = false;
            for (int k = 0; k < path.count; ++k) {
                int left = path.count - k;
                int lead;
                if (sparse_style) lead = w.groove < 2 ? 120 : 240;
                else if (w.groove / 2 == 2) {
                    int shift = (w.bar % 2 == 0 && path.count <= 2 && tail >= left * 120 + 120 + min_bloom) ? 120 : 0;
                    lead = left * 120 + shift;
                } else {
                    lead = left * step_ticks;
                }
                int on = w.end - lead;
                if (phrase_reserved(backbeat_avoid, on)) on += 120;
                if (on < g.on + min_bloom || on > w.end - 60 || (k && on < path.keys[k-1].on + 60) ||
                    phrase_reserved(w.solo_steps, on)) { ok = false; break; }
                path.keys[k].on = on;
                path.keys[k].vel = phrase_max(1, g.velocity - 16 + (k % 3)*2);
            }
            if (!ok || (sparse_style && path.keys[0].on - g.off > 120)) continue;
            // Allow the drummer-only kick its full swung sixteenth, including layback.
            if (w.solo_steps) {
                int first = phrase_max(0,path.keys[0].on-120)/120;
                for (int step = first; step*120 < w.end; ++step)
                    if (w.solo_steps & (1u << (step % 16))) ok = false;
                if (!ok) continue;
            }
            for (int k = 0; k < path.count; ++k) {
                int stop = k+1 < path.count ? path.keys[k+1].on : w.end;
                path.keys[k].off = phrase_gate(path.keys[k].on + 24, stop - 12, w.solo_steps | backbeat_avoid);
            }
            int cost = abs(target-62) + abs(source-62) + 3*(budget-path.count) + (source==target ? 5 : 0);
            if (cost < best_cost) { best_cost = cost; best = path; best.target = target; }
        }
    }
    return best;
}

static inline PhraseLine phrase_render(PhraseKeys io, int count, PhraseWindow w) {
    PhraseLine line = {0};
    PhraseGrip prev = {0};
    if (!w.legato && !w.connect) return line;
    int last_from = 0;
    for (int i = 0, after; i < count; i = after) {
        PhraseGrip g = phrase_grip(io,i,count,&after);
        bool last = after == count;
        bool repeated = g.count >= 3 && prev.count == g.count;
        for (int k = 0; k < 4; ++k) repeated = repeated && prev.bits[k] == g.bits[k];
        const bool echo = w.legato && repeated && !g.accented && (g.on+45) % 960 > 90;
        PhraseGrip source = g;
        if (echo) {
            for (int k = 0; k < 4; ++k) source.bits[k] = 0;
            unsigned remaining_guides = w.guides;
            int kept = 0;
            for (int pass = 0; pass < 2; ++pass) {
                for (int m = g.high; m >= 0 && kept < 2; --m) {
                    unsigned bit = 1u << (m % 12);
                    if (!phrase_has_bit(g.bits, m) || phrase_has_bit(source.bits, m)) continue;
                    if (!pass && !(remaining_guides & bit)) continue;
                    phrase_set_bit(source.bits, m);
                    remaining_guides &= ~bit;
                    ++kept;
                }
            }
        }
        if (last) {
            last_from = i;
            uint32_t held[4] = {0};
            for (int k = 0; k < 4; ++k) held[k] = source.bits[k];
            for (int j = 0; j < i; ++j) {
                PhraseKey h = io.read(io.host, j);
                if (h.vel && h.off > g.on + 12) phrase_set_bit(held, h.pitch);
            }
            line = phrase_line(w, source, held);

        }
        int pass_lo = 127;
        if (last && line.count) {
            for (int k = 0; k < line.count; ++k)
                if (line.keys[k].pitch < pass_lo) pass_lo = line.keys[k].pitch;
        }
        int next = last ? w.end : io.read(io.host,after).on;
        for (int j = i; j < after; ++j) {
            PhraseKey n = io.read(io.host,j);
            int vel = n.vel, off = n.off;
            if (echo)
                vel = phrase_has_bit(source.bits, n.pitch) ? phrase_max(1, vel-8) : 0;
            int stop_at = (last && line.count && phrase_conflicts_line(n.pitch, line, pass_lo))
                ? line.keys[0].on : next;
            if (w.legato && vel && g.off-g.on >= 90 && (g.count >= 2 || prev.count >= 2) && stop_at > n.on + 48)
                off = phrase_gate(off, stop_at-24, w.avoid_steps);
            if (off != n.off || vel != n.vel) io.edit(io.host,j,off,vel);
        }
        prev = g;
    }
    // Selectively lift conflicting upper/adjacent fingers before the moving voice,
    // allowing non-clashing lower foundation keys to sustain warmly underneath.
    if (line.count) {
        int pass_lo = line.keys[0].pitch;
        for (int k = 1; k < line.count; ++k)
            if (line.keys[k].pitch < pass_lo) pass_lo = line.keys[k].pitch;
        int cut = line.keys[0].on - 12;
        for (int j = 0; j < count; ++j) {
            PhraseKey n = io.read(io.host,j);
            if (!n.vel) continue;
            if (phrase_conflicts_line(n.pitch, line, pass_lo)) {
                if (n.off > cut) io.edit(io.host,j,cut,n.vel);
            } else if (j >= last_from && n.off > w.end - 24) {
                io.edit(io.host,j,w.end - 24,n.vel);
            }
        }
    }
    return line;
}
#endif
