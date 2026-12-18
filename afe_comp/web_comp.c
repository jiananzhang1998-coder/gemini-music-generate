#include "workbench_comp.h"

int plan_pattern(int groove, int row, unsigned seed, int role, int density, int manual, int afe) {
    return comp_plan_pattern(groove, row, seed, role, density, manual, afe);
}
/* WASM i32 contains the chosen uint16 pattern and the GA_* bar use at bit 16. */
int plan_bar(int base, int locked, int solo, int fill, int narrow) {
    const CompBarPlan bar = comp_plan_bar(base, locked, solo, fill, narrow);
    return bar.pattern | (bar.use << 16);
}
int plan_pickup(int prev, int pattern, int bar, int bass, int request, int simple) {
    return comp_pickup_ticks(prev, pattern, bar, bass, request, simple);
}
int plan_role(int section, int bar, int answer_bars) { return comp_role(section, bar, answer_bars); }

// One instance per synchronous Web arrangement. The native caller owns its own player.
static CompWindowPlayer player;
extern void web_note(int midi, int lh, int velocity, int on, int off, int flags, int jitter, int roll, int group);
static bool emit(void *ctx, int midi, int lh, int velocity, int on, int off, int flags, int jitter, int roll, int group) {
    (void)ctx;
    web_note(midi, lh, velocity, on, off, flags, jitter, roll, group);
    return true;
}
void set_chord(int next, int key, int minor, int root, int bass, unsigned intervals, int final, unsigned chord_scale_intervals, unsigned avoids, unsigned guide) {
    ga_comp_chord_t ch = comp_chord(key, minor, root, bass, intervals, final, chord_scale_intervals, avoids);
    ch.guide = (uint8_t)guide;
    if (next) player.next = ch;
    else player.current = ch;
}
void play_button(int groove, int narrow, int tick) {
    comp_play_button(&player, groove, narrow, tick, emit, NULL);
}
int play_window(int groove, int row, unsigned seed, int use, int pattern, int planned, int narrow, int bass, int bass_high, unsigned bass_avoids, int density,
                float energy, int afe_clock, float written, float length, float entry, float end, float jitter, int attack_once,
                int support_fill) {
    return comp_play_window(&player, groove, row, seed, use, pattern, planned, narrow, bass, bass_high, bass_avoids, density, energy, afe_clock,
                            written, length, entry, end, jitter, attack_once != 0, support_fill != 0, emit, NULL);
}

int regular_pattern(int groove, int ordinal) {
    const ga_comp_pattern_t *p = ga_comp_pattern_at(groove, ordinal);
    if (!p) return -1;
    const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
    return p->bar_use == GA_REGULAR && !(s->spec_flags & GA_SPEC_NARROW_FALLBACK) ? p->pattern_id : 0;
}
const char *pattern_code(int id) { return ga_comp_voice_spec_by_id(id)->code; }

int voice_pitch(int i) { return i >= 0 && i < player.state.prev_count ? player.state.prev_midis[i] : -1; }

#include "comp_phrase.h"
// Indices address the current chord in the host's score. No song-sized WASM copy.
extern void web_phrase_read(int index, PhraseKey *key);
extern void web_phrase_edit(int index, int off, int velocity);
extern void web_phrase_note(int pitch, int velocity, int on, int off);
static PhraseKey phrase_web_key(void *host, int i) {
    (void)host;
    PhraseKey key;
    web_phrase_read(i, &key);
    return key;
}
static void phrase_web_edit(void *host, int i, int off, int velocity) {
    (void)host;
    web_phrase_edit(i,off,velocity);
}
int play_phrase(int count, int groove, int tier, int bar, int end, int ceiling,
                 unsigned scale, unsigned targets, unsigned avoid, unsigned solo, int legato, int connect) {
    PhraseWindow w = {groove,tier,bar,end,ceiling,scale,targets,avoid,solo,legato,connect,0,0};
    phrase_apply_chord(&w, &player.current);
    PhraseLine line = phrase_render((PhraseKeys){NULL,phrase_web_key,phrase_web_edit},count,w);
    for (int j = 0; j < line.count; ++j) {
        PhraseKey n = line.keys[j];
        web_phrase_note(n.pitch,n.vel,n.on,n.off);
    }
    return line.count ? line.target : -1;
}
