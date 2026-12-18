import { ENSEMBLE_CUES, PHRASE_WEIGHTS } from './bandDirector';
import { GROOVE_MODES } from './corpus100';

// The firmware-sized table is emitted from the same ten pairs of phrase pools.
// Check every combination of optional players before emitting the reference.
const rows = GROOVE_MODES.map(g => PHRASE_WEIGHTS[g].map(pool => {
  const weights = ENSEMBLE_CUES.map(cue => pool[cue] ?? 0);
  if (weights.some(w => !Number.isInteger(w) || w < 0) || weights.reduce((a,b) => a+b, 0) !== 100 ||
      !((pool.steady_pocket ?? 0) || pool.drum_push || pool.piano_turnaround || pool.drum_conversation))
    throw new Error('Incomplete ensemble pool: ' + g);
  return '{' + weights.join(',') + '}';
}));
export const directorSource = `
enum { ${ENSEMBLE_CUES.map(cue => 'CUE_' + cue.toUpperCase()).join(', ')}, CUE_COUNT };
_Static_assert(CUE_COUNT <= 16, "4-bit ensemble cue");
static const uint8_t ESP_RODATA CUE_WEIGHTS[GROOVE_FORM_COUNT][2][CUE_COUNT] = {
    ${rows.map(pair => '{' + pair.join(',') + '}').join(',\n    ')}
};

static inline uint8_t draw_phrase_c(int g, const BarContextC *ctx, bool climb, uint32_t hash) {
    const uint8_t *row = CUE_WEIGHTS[g][ctx->section_end];
    uint8_t weights[CUE_COUNT];
    unsigned total = 0;
    for (unsigned i=0; i<CUE_COUNT; ++i) {
        const bool blocked = (i == CUE_BASS_SPOTLIGHT && !ctx->bass_candidate) ||
            (i == CUE_HARMONIC_SWELL && !ctx->pad_slot) ||
            ((i == CUE_DRUM_CLIMB || i == CUE_STOP_TIME_BREAK) && !climb);
        const bool favor = ctx->resolving
            ? i == CUE_DRUM_CLIMB || i == CUE_DRUM_CONVERSATION || i == CUE_HARMONIC_SWELL
            : ctx->same_root && (i == CUE_STEADY_POCKET || i == CUE_MICRO_BREATH);
        weights[i] = blocked ? 0u : row[i] * (favor ? 2u : 1u);
        total += weights[i];
    }
    unsigned draw = hash % total;
    uint8_t cue = 0;
    while (draw >= weights[cue]) { draw -= weights[cue]; ++cue; }
    return cue;
}

/* Planning only. Never publish this request as a drum fill tier. */
enum { REQUEST_BASS_ONLY = 3 };
static inline PlannedDrumFillC plan_ensemble_c(int g, int bar, uint8_t kind, uint32_t seed,
                                               bool sparse, bool brush, const BarContextC *ctx) {
    const int drum = ctx->drum, next = ctx->next_drum;
    const bool entry = drum == SD_FILL_IN, piano = g >= GROOVE_FORM_PIANOSONG;
    const bool jazz = g == GROOVE_FORM_JAZZ || g == GROOVE_FORM_JAZZ_BOSSA;
    const uint32_t h = drum_det_hash_c(seed,bar,23), v = drum_det_hash_c(seed,bar,37);
    if (drum == SD_DRUM_DROP)
        return (PlannedDrumFillC){drum_det_hash_c(seed,bar,11)%4u,8,FPM_STOP_DROP,false,CUE_BAND_STOP_DROP};
    if (drum != SD_TACET && !entry && (next == SD_TACET || (ctx->next_is_outro && next == SD_STRIPPED)))
        return (PlannedDrumFillC){0,16,FPM_QUIET_TAPER,false,CUE_QUIET_TAPER};
    if (kind == 0 || kind == REQUEST_BASS_ONLY) {
        uint8_t cue = kind == REQUEST_BASS_ONLY && ctx->bass_candidate && h % 3u != 2 ? CUE_BASS_SPOTLIGHT :
            ctx->entry && drum != SD_TACET ? CUE_GEAR_SHIFT_ENTRY : CUE_STEADY_POCKET;
        return (PlannedDrumFillC){0,16,FPM_NONE,false,cue};
    }
    if (entry && next == SD_STRIPPED && !piano)
        return (PlannedDrumFillC){sparse ? 0 : drum_det_hash_c(seed,bar,17)%3u,12,FPM_LIGHT_PICKUP,false,CUE_GEAR_SHIFT_ENTRY};
    const bool big = kind == 2 && !entry && next != SD_STRIPPED;
    const bool lift = next == SD_DRIVE || next == SD_GROOVE || ctx->next_entry;
    uint8_t cue = piano ? CUE_PIANO_TURNAROUND : jazz ? CUE_DRUM_CONVERSATION : CUE_DRUM_PUSH;
    if (!sparse && ctx->phrase && !entry) {
        cue = draw_phrase_c(g,ctx,big && (!piano || lift),h);
    } else if (!sparse) {
        if (piano) {
            if (g == GROOVE_FORM_PIANOSONG_CINEMATIC && kind == 2 && lift) cue = CUE_DRUM_CLIMB;
        } else if (kind == 1 && !ctx->section_end && !entry && h % 100u < 38u) cue = CUE_MICRO_BREATH;
        else if (big && !jazz && h % 100u < 12u) cue = CUE_STOP_TIME_BREAK;
        else if (big && h % 100u < 64u) cue = CUE_DRUM_CLIMB;
    }
    switch (cue) {
        case CUE_BASS_SPOTLIGHT: case CUE_HARMONIC_SWELL: case CUE_STEADY_POCKET:
            return (PlannedDrumFillC){0,16,FPM_NONE,false,cue};
        case CUE_MICRO_BREATH: return (PlannedDrumFillC){v%4u,14,FPM_MICRO_TAIL,false,cue};
        case CUE_STOP_TIME_BREAK: return (PlannedDrumFillC){v%3u,12,FPM_PHRASE_1BEAT,true,cue};
        case CUE_DRUM_CLIMB: {
            if (piano) return (PlannedDrumFillC){1,8,FPM_SECTION_2BEAT,false,cue};
            const bool rnb = g == GROOVE_FORM_RNB || g == GROOVE_FORM_RNB_HALFTIME;
            const bool late = (rnb && brush) ||
                ((rnb || g == GROOVE_FORM_BOOMBAP || g == GROOVE_FORM_LOFI_HALFTIME) && (v & 4u));
            return (PlannedDrumFillC){v%4u,late ? 10u : 8u,FPM_SECTION_2BEAT,false,cue};
        }
        case CUE_DRUM_PUSH: case CUE_DRUM_CONVERSATION: case CUE_PIANO_TURNAROUND:
            return (PlannedDrumFillC){sparse || piano ? 0u : v%5u,12,FPM_PHRASE_1BEAT,false,cue};
        default: __builtin_trap(); /* invalid compile-time pool */
    }
}
`;
