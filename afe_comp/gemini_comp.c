#include "gemini_comp.h"

#include <stdbool.h>
#include <string.h>

#define GA_ARRAY_LEN(a) ((uint16_t)(sizeof(a) / sizeof((a)[0])))
#define GA_NO_TEX 255u

/* Time, gate and articulation are one written event. The two reserved
 * transport fields stay zero. Omitting any musical field fails compilation. */
#define GA_EV(at, dur, velocity, hand, gesture, step, voices, gap, flags) \
    { at, dur, 0, velocity, 0, { GA_HAND_##hand, GA_GEST_##gesture, GA_STEP_##step, voices, gap, flags } }

/* ============================================================================
 * 1. EVENT TABLES — 45 MASTER REGULAR PATTERNS (30 GEMINI CORE + 15 AFE ADOPTED)
 *    All coordinates in 4/4 straight-beat units: 3000/beat, 12000/bar, 24000/2-bar.
 *    Bar 1 (odd song bar,  bar%2==0): [0, 11999]
 *    Bar 2 (even song bar, bar%2==1): [12000, 23999]
 * ============================================================================ */

/* ---------- GK-00: Lo-fi Boom Bap (62% 8th Swing, avoid steps 4 & 12) ---------- */

/* 1000: PT-00A — MPC Vinyl Chop Block (LH locked retained, >C5 stripped) */
static const ga_comp_event_t k_ev_1000[] = {
    GA_EV(    0,  2640,  74, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, GA_GEST_CUT),
    GA_EV( 4500,  1260,  72, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_LIGHT_REPLY | GA_GEST_LENGTHEN_REPLY),
    GA_EV(10500,  1020,  62, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  2640,  76, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, GA_GEST_CUT),
    GA_EV(16500,  1260,  73, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_LIGHT_REPLY | GA_GEST_LENGTHEN_REPLY),
    GA_EV(19500,  1080,  68, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_LIGHT_REPLY),
    GA_EV(23250,   750,  66, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};

/* 1001: PT-00B — Nujabes Rolled Rhodes + LH Wide-10th Hybrid (LH 1-5-10 retained) */
static const ga_comp_event_t k_ev_1001[] = {
    GA_EV(    0,  1500,  72, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  1320,  66, BOTH   , ROLL_UP        , FIFTH      , 3, 52, GA_GEST_CUT),
    GA_EV( 4500,  2850,  70, BOTH   , ROLL_UP        , UPPER_9_10 , 3, 52, GA_GEST_TIE),
    GA_EV( 7500,  1350,  62, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(12000,  1500,  73, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  1320,  67, BOTH   , ROLL_UP        , FIFTH      , 3, 52, GA_GEST_CUT),
    GA_EV(16500,  2850,  71, BOTH   , ROLL_UP        , UPPER_9_10 , 3, 52, GA_GEST_TIE),
    GA_EV(21750,   720,  58, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,   720,  63, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(23250,   750,  67, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};

/* 1002: PT-00C — Kiefer Syncopated Half-Broken (LH bass retained) */
static const ga_comp_event_t k_ev_1002[] = {
    GA_EV( 1500,  1020,  67, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV( 3750,   750,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  1350,  71, RH_ONLY, CRUSHED_GRACE  , GRIP       , 2,  0, 0),
    GA_EV( 6000,  1020,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 7500,  1260,  68, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(10500,  1020,  56, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(13500,  1020,  68, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(15750,   750,  51, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  1350,  72, RH_ONLY, CRUSHED_GRACE  , GRIP       , 2,  0, 0),
    GA_EV(18000,  1020,  51, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(19500,  1260,  69, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(21750,   750,  57, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(22500,   750,  62, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(23250,   750,  66, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};

/* 1003: AFE-00D — Adopted AFE E001 (COMP_LOFI #65), pure quiet BED 1 & 3 */
static const ga_comp_event_t k_ev_1003[] = {
    GA_EV(    0,  4500,  58, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 6000,  4500,  50, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  4500,  58, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(18000,  4500,  50, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* 1004: AFE-00E — Adopted AFE E004 (bright-bass/comp/0 #864), sustained syncopated push */
static const ga_comp_event_t k_ev_1004[] = {
    GA_EV(    0,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 4,  0, 0),
    GA_EV( 4500,  6000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_RELEASE_COLOR),
    GA_EV(10500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 4,  0, 0),
    GA_EV(16500,  6000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_RELEASE_COLOR),
    GA_EV(22500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ---------- GK-01: Lo-fi Halftime (54% 8th Swing, avoid step 8 = Beat 3) ---------- */

/* 1010: PT-01A — FKJ Felt Piano Sustained Block (Beat 3 completely open) */
static const ga_comp_event_t k_ev_1010[] = {
    GA_EV(    0,  5640,  66, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 38, GA_GEST_CUT),
    GA_EV( 7500,  2160,  60, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(10500,  1200,  54, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  5640,  68, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 38, GA_GEST_CUT),
    GA_EV(19500,  2160,  62, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(21750,   720,  62, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(22500,  1260,  66, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0)
};

/* 1011: PT-01B — Idealism Top-Down Raindrop Arp (capped inside D3-C5, Beat 3 open) */
static const ga_comp_event_t k_ev_1011[] = {
    GA_EV( 1500,  2550,  70, RH_ONLY, ROLL_DOWN      , HIGH       , 1,  0, 0),
    GA_EV( 3000,  2550,  64, RH_ONLY, ROLL_DOWN      , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  1440,  60, RH_ONLY, ROLL_DOWN      , LOW        , 1,  0, 0),
    GA_EV( 7500,  2550,  60, RH_ONLY, ROLL_DOWN      , HIGH       , 1,  0, 0),
    GA_EV( 9000,  2550,  56, RH_ONLY, ROLL_DOWN      , MIDDLE     , 1,  0, 0),
    GA_EV(13500,  2550,  71, RH_ONLY, ROLL_DOWN      , HIGH       , 1,  0, 0),
    GA_EV(15000,  2550,  65, RH_ONLY, ROLL_DOWN      , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  1440,  61, RH_ONLY, ROLL_DOWN      , LOW        , 1,  0, 0),
    GA_EV(19500,  2550,  61, RH_ONLY, ROLL_DOWN      , HIGH       , 1,  0, 0),
    GA_EV(21000,  1260,  66, RH_ONLY, ROLL_DOWN      , HIGH       , 1,  0, 0),
    GA_EV(22500,   750,  62, RH_ONLY, ROLL_DOWN      , MIDDLE     , 1,  0, 0),
    GA_EV(23250,   750,  56, RH_ONLY, ROLL_DOWN      , LOW        , 1,  0, 0)
};

/* 1012: PT-01C — LH Wide-10th Slow Wave + RH Sparse Block Hybrid (Beat 3 open) */
static const ga_comp_event_t k_ev_1012[] = {
    GA_EV(    0,  1500,  71, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  3600,  65, BOTH   , FULL_BLOCK     , FIFTH      , 3,  0, 0),
    GA_EV( 7500,  2460,  64, BOTH   , FULL_BLOCK     , UPPER_9_10 , 3,  0, GA_GEST_LIGHT_REPLY),
    GA_EV(12000,  1500,  72, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  3600,  66, BOTH   , FULL_BLOCK     , FIFTH      , 3,  0, 0),
    GA_EV(19500,  2460,  65, BOTH   , FULL_BLOCK     , UPPER_9_10 , 3,  0, GA_GEST_LIGHT_REPLY),
    GA_EV(22500,  1320,  67, BOTH   , UPPER_DYAD     , RETURN     , 2,  0, GA_GEST_LIGHT_REPLY)
};

/* 1013: AFE-01D — Adopted AFE E005 (hits-2/comp/0 #865), pure whole-bar OneShot wash */
static const ga_comp_event_t k_ev_1013[] = {
    GA_EV(    0, 12000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000, 12000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ---------- GK-02: Jazz 4-Feel Walking Swing (66.7% 8th Swing, avoid steps 0 & 8) ---------- */

/* 1020: PT-02A — Swung Charleston Rootless Block (avoids Beat 1/3 for Walking Bass) */
static const ga_comp_event_t k_ev_1020[] = {
    GA_EV( 1500,  1020,  67, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 4500,  1620,  74, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(10500,   900,  66, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(13500,   900,  69, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(19500,  1080,  72, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(21000,  1080,  60, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(22500,  1080,  72, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};

/* 1021: PT-02B — Red Garland Locked-Hands Anticipation (skips even 4& GK-02B drum-only kick) */
static const ga_comp_event_t k_ev_1021[] = {
    GA_EV( 1500,   840,  71, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 4500,  2340,  77, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(10500,  1140,  73, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(13500,   840,  72, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(16500,  2340,  78, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(19500,   900,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* 1022: PT-02C — Bill Evans Rootless Conversational Dialogue */
static const ga_comp_event_t k_ev_1022[] = {
    GA_EV( 1500,  1320,  61, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 4500,  3750,  68, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 9000,  1260,  58, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(13500,  1320,  62, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(16500,  2700,  69, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(19500,  1020,  61, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(21000,  1380,  66, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};

/* 1023: AFE-02D — Adopted AFE E002 (dolphin/comp/1 #862), ultra-sparse offbeat float */
static const ga_comp_event_t k_ev_1023[] = {
    GA_EV( 1500,  3750, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 7500,  3750, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(13500,  3750, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(19500,  3750, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ---------- GK-03: Jazz 2-Feel Brush Trio (62% 8th Swing, avoid 4 & 12; dual: even 12) ---------- */

/* 1030: PT-03A — Bill Evans 2-Feel Sustained Rootless Block (sustains across even step 12) */
static const ga_comp_event_t k_ev_1030[] = {
    GA_EV(    0,  5550,  65, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 7500,  3450,  66, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  5550,  66, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(19500,  3000,  67, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(22500,  1200,  66, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};

/* 1031: PT-03B — Chamber Trio Harp Roll + 3& Comp Hybrid (rests on even step 12) */
static const ga_comp_event_t k_ev_1031[] = {
    GA_EV(    0,  4950,  66, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 48, 0),
    GA_EV( 7500,  1500,  65, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  4950,  67, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 48, 0),
    GA_EV(19500,  1500,  66, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(22500,  1260,  67, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};

/* 1032: PT-03C — Ahmad Jamal Pershing 1.5-Beat Space (rests on even step 12) */
static const ga_comp_event_t k_ev_1032[] = {
    GA_EV( 1500,   780,  68, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 4500,   840,  71, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(10500,  1020,  65, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0),
    GA_EV(13500,   780,  69, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(16500,   840,  72, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(19500,   900,  68, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(22500,  1260,  72, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};

/* 1033: AFE-03D — Adopted AFE E080 (COMP_JAZZ #67), crisp 4-point offbeat comp */
static const ga_comp_event_t k_ev_1033[] = {
    GA_EV(    0,  1500,  60, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  1500,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 7500,  1500,  56, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(10500,  1500,  66, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  1500,  60, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  1500,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(19500,  1500,  56, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(22500,  1500,  66, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* 1034: AFE-03E — Adopted AFE E214 (swing-budpowell/comp/0 #1265), 2-bar asymmetric bebop */
static const ga_comp_event_t k_ev_1034[] = {
    GA_EV( 1500,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 6000,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(10500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(19500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ---------- GK-04: R&B Neo-Soul (58% 16th Swing, avoid 4 & 12; Bar-2 1a = 14250u!) ---------- */

/* 1040: PT-04A — Robert Glasper Grace Cluster Block (locks even 1a = 14250u!) */
static const ga_comp_event_t k_ev_1040[] = {
    GA_EV(    0,  1860,  70, BOTH   , CRUSHED_GRACE  , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 2250,   660,  68, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 2, 18, GA_GEST_CUT),
    GA_EV( 4500,  1950,  71, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 3,  0, 0),
    GA_EV( 7500,  1020,  68, RH_ONLY, CRUSHED_GRACE  , GRIP       , 2,  0, 0),
    GA_EV(10500,  1020,  59, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  1860,  71, BOTH   , CRUSHED_GRACE  , BASS_ANCHOR, 3,  0, 0),
    GA_EV(14250,   660,  72, BOTH   , QUARTAL_CLUSTER, BASS_ANCHOR, 3, 18, GA_GEST_CUT),
    GA_EV(16500,  1950,  72, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 3,  0, 0),
    GA_EV(20250,  1020,  69, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 3,  0, 0),
    GA_EV(21750,   750,  63, RH_ONLY, INNER_THUMB    , MIDDLE        , 1,  0, 0),
    GA_EV(22500,   750,  66, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(23250,   750,  70, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};

/* 1041: PT-04B — Erykah Badu 16th Velvet Waterfall Arp (capped <=C5, locks even 1a!) */
static const ga_comp_event_t k_ev_1041[] = {
    GA_EV(  750,  1860,  58, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 1500,  1350,  62, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 2250,   720,  68, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, GA_GEST_CUT),
    GA_EV( 4500,  2340,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 8250,  1140,  61, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 9750,  1080,  63, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(12750,  1860,  59, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(13500,  1350,  63, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(14250,   720,  70, RH_ONLY, ARP_UP         , HIGH       , 1,  0, GA_GEST_CUT),
    GA_EV(16500,  2340,  71, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(20250,  1140,  62, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(21750,   750,  60, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,   750,  64, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(23250,   750,  69, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};

/* 1042: PT-04C — LH Shell-Pocket + RH Syncopated Half-Broken Hybrid (locks even 1a!) */
static const ga_comp_event_t k_ev_1042[] = {
    GA_EV(  750,   960,  49, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 2250,   720,  68, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 2,  0, 0),
    GA_EV( 4500,  1560,  70, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 3,  0, 0),
    GA_EV( 6750,   720,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 7500,  1200,  67, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 2,  0, 0),
    GA_EV(12750,   960,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(14250,   720,  70, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 2, 16, GA_GEST_CUT),
    GA_EV(16500,  1560,  71, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 3,  0, 0),
    GA_EV(18750,   720,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(20250,  1200,  68, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 2,  0, 0),
    GA_EV(21750,   750,  62, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,   750,  66, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(23250,   750,  70, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};

/* 1043: AFE-04D — Adopted AFE E345 (blue-drag/comp/3 #1489), crisp 1-1a-2& soul stabs */
static const ga_comp_event_t k_ev_1043[] = {
    GA_EV(    0,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 2250,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 6000,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 8250,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(10500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(14250,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(18000,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(20250,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(22500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* 1044: AFE-04E — Adopted AFE E181 (amouri-a/comp/7 #1377), wide soul push 1-2&-3 */
static const ga_comp_event_t k_ev_1044[] = {
    GA_EV(    0,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 6000,  6000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(18000,  6000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ---------- GK-05: R&B Slow-Jam Halftime (56% 16th Swing, avoid step 8 = Beat 3) ---------- */

/* 1050: PT-05A — Daniel Caesar 60ms Slow-Jam Velvet Roll (Beat 3 open, <=C5) */
static const ga_comp_event_t k_ev_1050[] = {
    GA_EV(    0,  4350,  67, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 60, GA_GEST_CUT),
    GA_EV( 4500,  1200,  63, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 8250,  1500,  59, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 9750,  1500,  56, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0),
    GA_EV(12000,  4350,  68, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 60, GA_GEST_CUT),
    GA_EV(16500,  1200,  64, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(20250,  1500,  60, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(21750,   750,  64, RH_ONLY, CRUSHED_GRACE  , GRIP       , 2,  0, 0),
    GA_EV(22500,  1200,  66, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};

/* 1051: PT-05B — Anchor Block + 16th Ribbon Flow Hybrid (Beat 3 open) */
static const ga_comp_event_t k_ev_1051[] = {
    GA_EV(    0,  5250,  69, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, GA_GEST_CUT),
    GA_EV( 6750,  1350,  58, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 7500,  1440,  62, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 8250,  1500,  67, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 9750,  1350,  62, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  5250,  70, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, GA_GEST_CUT),
    GA_EV(18750,  1350,  59, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(19500,  1440,  63, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(20250,  1500,  68, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(21750,   750,  61, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(22500,  1050,  67, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0)
};

/* 1052: PT-05C — PJ Morton Gospel Parallel Dyad Walk (Beat 3 open) */
static const ga_comp_event_t k_ev_1052[] = {
    GA_EV( 2250,  1740,  66, RH_ONLY, CRUSHED_GRACE  , GRIP       , 2,  0, 0),
    GA_EV( 4500,  1380,  70, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 8250,  1320,  63, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(10500,  1080,  64, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(14250,  1740,  67, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(16500,  1380,  71, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(20250,  1320,  64, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(21750,   750,  64, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(22500,  1200,  69, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0)
};

/* 1053: AFE-05D — Adopted AFE E338 (blue-drag/comp/7 #1477), slow breath + late 3a/4& */
static const ga_comp_event_t k_ev_1053[] = {
    GA_EV(    0,  8250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 8250,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(10500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  8250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(20250,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(22500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ---------- GK-06: Pop Straight Studio (50% Straight 8th, avoid 14; dual: odd 14) ---------- */

/* 1060: PT-06A — Adele / Elton Quarter Push Block + 2& Tie (sustains across odd step 14) */
static const ga_comp_event_t k_ev_1060[] = {
    GA_EV(    0,  2760,  75, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 3000,  1320,  57, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  4140,  78, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV( 9000,  2550,  60, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  2760,  76, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(15000,  1320,  58, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  4140,  79, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV(21000,  2400,  64, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* 1061: PT-06B — LH Wide-10th 1-5-8-9-10 + RH Block Hybrid (rests on odd step 14) */
static const ga_comp_event_t k_ev_1061[] = {
    GA_EV(    0,  2850,  73, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 1500,  1380,  59, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 3000,  2550,  58, BOTH   , UPPER_DYAD     , OCTAVE     , 2,  0, 0),
    GA_EV( 7500,  1500,  75, BOTH   , UPPER_DYAD     , NINTH      , 2,  0, 0),
    GA_EV( 9000,  1500,  54, BOTH   , UPPER_DYAD     , UPPER_9_10 , 2,  0, 0),
    GA_EV(12000,  2850,  74, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(13500,  1380,  59, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(15000,  2550,  59, BOTH   , UPPER_DYAD     , OCTAVE     , 2,  0, 0),
    GA_EV(19500,  1500,  76, BOTH   , UPPER_DYAD     , NINTH      , 2,  0, 0),
    GA_EV(21000,  1500,  60, BOTH   , UPPER_DYAD     , UPPER_9_10 , 2,  0, 0)
};

/* 1062: PT-06C — Studio Rocking Half-Broken (rests on odd step 14) */
static const ga_comp_event_t k_ev_1062[] = {
    GA_EV(    0,  1380,  71, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 1500,  1260,  49, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 3000,  1380,  67, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 4500,  2640,  74, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV( 7500,  1320,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 9000,  1380,  66, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  1380,  72, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(13500,  1260,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(15000,  1380,  68, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(16500,  2640,  75, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV(19500,  1320,  51, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(21000,  1380,  68, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};

/* 1063: AFE-06D — Adopted AFE E018 (COMP_POP #66), crisp half-beat quarter pulse */
static const ga_comp_event_t k_ev_1063[] = {
    GA_EV(    0,  1500,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 3000,  1500,  54, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 6000,  1500,  64, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 9000,  1500,  54, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  1500,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(15000,  1500,  54, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(18000,  1500,  64, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(21000,  1500,  54, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* 1064: AFE-06E — Adopted AFE E049 (jethro/comp/0 #919), acoustic-guitar 8th strum feel */
static const ga_comp_event_t k_ev_1064[] = {
    GA_EV(    0,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 1500,  3000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 6000,  3000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 9000,  3000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(13500,  3000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(18000,  3000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(21000,  3000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ---------- GK-07: Pop 16th Ballad Chorus (50% Straight 16th, avoid 4 & 12!) ---------- */

/* 1070: PT-07A — Chorus 3+3+2 Driving Block (ZERO Beat 2/4 avoid hits!) */
static const ga_comp_event_t k_ev_1070[] = {
    GA_EV(    0,  2040,  76, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 2250,  2040,  75, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  2760,  78, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV( 8250,  1680,  75, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(10500,  1320,  71, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  2040,  77, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(14250,  2040,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  2760,  79, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV(20250,  1320,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(21750,   750,  69, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,   750,  73, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(23250,   750,  77, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0)
};

/* 1071: PT-07B — David Foster Two-Hand 16th Sweep Arp (<=C5, ZERO Beat 2/4 avoid!) */
static const ga_comp_event_t k_ev_1071[] = {
    GA_EV(    0,  2250,  80, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(  750,  1800,  58, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 1500,  1500,  62, LH_ONLY, LH_10TH_STEP   , UPPER_9_10 , 1,  0, 0),
    GA_EV( 2250,  3000,  74, RH_ONLY, ARP_UP         , HIGH       , 1,  0, GA_GEST_TIE),
    GA_EV( 5250,  1950,  62, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 7500,  2700,  74, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(12000,  2250,  81, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(12750,  1800,  59, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(13500,  1500,  63, LH_ONLY, LH_10TH_STEP   , UPPER_9_10 , 1,  0, 0),
    GA_EV(14250,  3000,  75, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(17250,  1950,  63, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(20250,  1500,  73, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(21750,   750,  60, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(22500,   750,  68, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(23250,   750,  75, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0)
};

/* 1072: PT-07C — Anchor Block + 16th Inner-Thumb Motor Hybrid (ZERO Beat 2/4 avoid!) */
static const ga_comp_event_t k_ev_1072[] = {
    GA_EV(    0,  1350,  75, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(  750,   900,  49, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 2250,  1500,  72, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 3750,   900,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  1800,  73, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV( 6750,   900,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 8250,  1500,  72, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 9750,  1020,  51, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  1350,  76, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(12750,   900,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(14250,  1500,  73, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(15750,   900,  51, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  1800,  74, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(18750,   900,  51, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(20250,  1350,  73, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(21750,   750,  61, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,   750,  67, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(23250,   750,  74, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0)
};

/* 1073: AFE-07D — Adopted AFE E058 (bayou/comp/1 #940), wide 1-1a dotted 16th push */
static const ga_comp_event_t k_ev_1073[] = {
    GA_EV(    0,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 2250,  3750, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 6000,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 8250,  3750, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(14250,  3750, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(18000,  2250, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(20250,  3750, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ---------- GK-08: Pianosong Acoustic (50% Straight 8th, avoid 14; dual: odd 14) ---------- */

/* 1080: PT-08A — Sakamoto Open Block & Reverberant Space (sustains across odd step 14) */
static const ga_comp_event_t k_ev_1080[] = {
    GA_EV(    0,  6000,  68, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 32, GA_GEST_TIE),
    GA_EV( 6000,  1500,  66, BOTH   , INNER_THUMB    , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 7500,  3900,  68, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  6000,  69, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 32, GA_GEST_TIE),
    GA_EV(18000,  1500,  67, BOTH   , INNER_THUMB    , BASS_ANCHOR, 1,  0, 0),
    GA_EV(19500,  2250,  69, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(21750,  1650,  58, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0)
};

/* 1081: PT-08B — Hisaishi LH 1-5-9-10-9-5 Arch Wave + RH Warm Dyad (rests on odd step 14) */
static const ga_comp_event_t k_ev_1081[] = {
    GA_EV(    0,  1500,  74, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  1500,  58, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 3000,  4350,  70, BOTH   , UPPER_DYAD     , UPPER_9_10 , 2, 20, 0),
    GA_EV( 6000,  1500,  62, LH_ONLY, LH_10TH_STEP   , RETURN     , 1,  0, 0),
    GA_EV( 7500,  2850,  70, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(12000,  1500,  75, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  1500,  59, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(15000,  4350,  71, BOTH   , UPPER_DYAD     , UPPER_9_10 , 2, 20, 0),
    GA_EV(18000,  1500,  63, LH_ONLY, LH_10TH_STEP   , RETURN     , 1,  0, 0),
    GA_EV(19500,  2700,  71, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0)
};

/* 1082: PT-08C — Two-Hand Harp Wave Arpeggio (>C5 starlight stripped, rests on odd 14) */
static const ga_comp_event_t k_ev_1082[] = {
    GA_EV(    0,  1500,  78, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  1500,  54, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 3000,  1500,  58, LH_ONLY, LH_10TH_STEP   , UPPER_9_10 , 1,  0, 0),
    GA_EV( 4500,  3000,  58, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 6000,  2400,  68, BOTH   , INNER_THUMB    , RETURN     , 1,  0, 0),
    GA_EV( 7500,  2700,  72, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 9000,  1500,  52, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  1500,  79, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  1500,  55, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(15000,  1500,  59, LH_ONLY, LH_10TH_STEP   , UPPER_9_10 , 1,  0, 0),
    GA_EV(16500,  3000,  60, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(18000,  2400,  69, BOTH   , INNER_THUMB    , RETURN     , 1,  0, 0),
    GA_EV(19500,  2400,  73, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(21000,  1500,  56, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0)
};

/* 1083: AFE-08D — Adopted AFE E005 (no-style/comp/0 #1379, Piano Flow Whitelist #1) */
static const ga_comp_event_t k_ev_1083[] = {
    GA_EV(    0, 12000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000, 12000, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* 1084: AFE-08E — Adopted AFE E285 (airflow/comp/2 #1417, Piano Flow Whitelist #2) */
static const ga_comp_event_t k_ev_1084[] = {
    GA_EV(    0,  3750, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 5250,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  3750, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(17250,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ---------- GK-09: Pianosong Cinematic Halftime (50% Straight 16th, avoid step 8 = Beat 3) ---------- */

/* 1090: PT-09A — Max Richter Epic Orchestral Block (Beat 3 sustained over, <=C5) */
static const ga_comp_event_t k_ev_1090[] = {
    GA_EV(    0,  4350,  76, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 24, 0),
    GA_EV( 4500,  3600,  78, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 8250,  2550,  69, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  4350,  77, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 24, 0),
    GA_EV(16500,  3600,  79, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(20250,  1500,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(22500,  1350,  73, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};

/* 1091: PT-09B — Ludovico Einaudi 3+3+2 Minimalist Pendulum (Beat 3 breath, <=C5) */
static const ga_comp_event_t k_ev_1091[] = {
    GA_EV(  750,  1440,  56, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 1500,  1440,  60, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 2250,  1440,  70, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 3000,  1440,  55, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 3750,  1440,  59, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  1440,  72, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 6750,  1440,  58, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 7500,  1440,  62, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 8250,  1440,  71, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 9750,  1320,  58, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(12750,  1440,  57, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(13500,  1440,  61, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(14250,  1440,  71, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(15000,  1440,  56, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(15750,  1440,  60, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  1440,  73, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(18750,  1440,  59, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(19500,  1440,  63, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(20250,  1440,  72, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(21750,   750,  61, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(22500,  1320,  68, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0)
};

/* 1092: PT-09C — Spacious Shinkai Wide-10th Hybrid (Beat 3 open, <=G4, <=6 peak keys, zero 16th clutter) */
static const ga_comp_event_t k_ev_1092[] = {
    GA_EV(    0,  2700,  80, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  2250,  54, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 3000,  2850,  64, RH_ONLY, ROLL_UP        , GRIP       , 3, 24, 0),
    GA_EV( 4500,  1440,  62, LH_ONLY, LH_10TH_STEP   , UPPER_9_10 , 1,  0, 0),
    GA_EV( 7500,  2400,  56, LH_ONLY, LH_10TH_STEP   , RETURN     , 1,  0, 0),
    GA_EV( 8250,  2550,  67, RH_ONLY, ROLL_UP        , GRIP       , 3, 22, 0),
    GA_EV(12000,  2700,  81, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  2250,  55, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(15000,  2850,  65, RH_ONLY, ROLL_UP        , GRIP       , 3, 24, 0),
    GA_EV(16500,  1440,  63, LH_ONLY, LH_10TH_STEP   , UPPER_9_10 , 1,  0, 0),
    GA_EV(19500,  2400,  57, LH_ONLY, LH_10TH_STEP   , RETURN     , 1,  0, 0),
    GA_EV(20250,  2100,  68, RH_ONLY, ROLL_UP        , GRIP       , 3, 22, 0),
    GA_EV(22500,  1320,  65, RH_ONLY, UPPER_DYAD     , GRIP       , 2, 20, 0)
};

/* 1093: AFE-09D — Adopted AFE E304 (oldtime1-a/comp/6 #1406), wide cinematic 1-2&-4& */
static const ga_comp_event_t k_ev_1093[] = {
    GA_EV(    0,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(10500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  4500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(22500,  1500, 127, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ============================================================================
 * 2. COMPANION DRUM-FILL PATTERNS (20 PATTERNS = 10 GKs x 2: SPARSE / ACTIVE)
 *    - GK-00..07: ZERO new group-head on Beat 4 (9000..11999 & 21000..23999)!
 *    - GK-08..09: Comp Solo Turnaround ON Beat 4 strictly inside C3-C5 (48-72)!
 * ============================================================================ */

/* GK-00 Fill (Sparse 2000 / Active 2001) — yields Beat 4 completely */
static const ga_comp_event_t k_ev_2000[] = {
    GA_EV(    0,  2640,  72, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 4500,  1260,  70, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  2640,  74, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(16500,  1260,  71, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(19500,  1080,  66, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0)
};
static const ga_comp_event_t k_ev_2001[] = {
    GA_EV( 1500,  1020,  66, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 4500,  1500,  70, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 7500,  1200,  65, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(13500,  1020,  67, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(16500,  1500,  71, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(19500,  1200,  66, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0)
};

/* GK-01 Fill (Sparse 2010 / Active 2011) — yields Beat 3 avoid & Beat 4 fill */
static const ga_comp_event_t k_ev_2010[] = {
    GA_EV(    0,  5640,  66, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 7500,  1320,  60, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  5640,  67, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(19500,  1320,  61, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};
static const ga_comp_event_t k_ev_2011[] = {
    GA_EV( 1500,  2250,  68, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 4500,  1440,  60, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 7500,  1320,  62, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(13500,  2250,  69, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(16500,  1440,  61, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(19500,  1320,  63, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0)
};

/* GK-02 Fill (Sparse 2020 / Active 2021) — yields Beat 1/3 avoid & Beat 4 fill */
static const ga_comp_event_t k_ev_2020[] = {
    GA_EV( 1500,  1020,  66, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 4500,  2250,  72, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(13500,  1020,  67, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(16500,  2250,  73, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};
static const ga_comp_event_t k_ev_2021[] = {
    GA_EV( 1500,   840,  70, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 4500,  1950,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 7500,  1200,  68, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(13500,   840,  71, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(16500,  1950,  77, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(19500,  1200,  69, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0)
};

/* GK-03 Fill (Sparse 2030 / Active 2031) — fixes Jazz 03B 11/13 fill collisions! */
static const ga_comp_event_t k_ev_2030[] = {
    GA_EV(    0,  5400,  65, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 7500,  1320,  64, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  5400,  66, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(19500,  1320,  65, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};
static const ga_comp_event_t k_ev_2031[] = {
    GA_EV( 1500,   780,  68, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 4500,   840,  71, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 7500,  1200,  65, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(13500,   780,  69, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(16500,   840,  72, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(19500,  1200,  66, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0)
};

/* GK-04 Fill (Sparse 2040 / Active 2041) — keeps even 1a lock, yields Beat 4 completely */
static const ga_comp_event_t k_ev_2040[] = {
    GA_EV(    0,  1860,  70, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 2250,   660,  68, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 2,  0, 0),
    GA_EV( 4500,  1950,  71, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 7500,  1200,  67, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  1860,  71, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(14250,   660,  72, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 2,  0, 0),
    GA_EV(16500,  1950,  72, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(20250,   660,  68, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};
static const ga_comp_event_t k_ev_2041[] = {
    GA_EV(  750,  1500,  58, BOTH   , INNER_THUMB    , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 2250,   660,  68, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 2,  0, 0),
    GA_EV( 4500,  1950,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 8250,   660,  64, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12750,  1500,  59, BOTH   , INNER_THUMB    , BASS_ANCHOR, 1,  0, 0),
    GA_EV(14250,   660,  70, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 2,  0, 0),
    GA_EV(16500,  1950,  71, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(20250,   660,  65, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};

/* GK-05 Fill (Sparse 2050 / Active 2051) — yields Beat 3 avoid & Beat 4 fill */
static const ga_comp_event_t k_ev_2050[] = {
    GA_EV(    0,  4350,  67, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 4500,  1200,  63, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV( 8250,   660,  60, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  4350,  68, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(16500,  1200,  64, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(20250,   660,  61, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0)
};
static const ga_comp_event_t k_ev_2051[] = {
    GA_EV( 2250,  1740,  66, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 4500,  1320,  70, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 8250,   660,  64, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(14250,  1740,  67, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(16500,  1320,  71, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(20250,   660,  65, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0)
};

/* GK-06 Fill (Sparse 2060 / Active 2061) — yields Beat 4 completely to tom fill */
static const ga_comp_event_t k_ev_2060[] = {
    GA_EV(    0,  2760,  75, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 3000,  1320,  57, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  4140,  78, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  2760,  76, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(15000,  1320,  58, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  4140,  79, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};
static const ga_comp_event_t k_ev_2061[] = {
    GA_EV(    0,  1380,  71, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 1500,  1260,  49, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  2640,  74, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV( 7500,  1200,  66, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  1380,  72, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(13500,  1260,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  2640,  75, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(19500,  1200,  67, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0)
};

/* GK-07 Fill (Sparse 2070 / Active 2071) — fixes Pop 07B 20/20 fill collisions! */
static const ga_comp_event_t k_ev_2070[] = {
    GA_EV(    0,  2040,  76, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 2250,  2040,  75, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  2760,  78, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV( 8250,   660,  72, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  2040,  77, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(14250,  2040,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  2760,  79, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV(20250,   660,  73, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};
static const ga_comp_event_t k_ev_2071[] = {
    GA_EV(    0,  1350,  75, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 2250,  1500,  72, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  1800,  73, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 8250,   660,  71, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  1350,  76, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(14250,  1500,  73, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  1800,  74, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(20250,   660,  72, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0)
};

/* GK-08 Fill (Sparse 2080 / Active 2081) — PIANOSONG SOLO TURNAROUND ON BEAT 4 (<=C5)! */
static const ga_comp_event_t k_ev_2080[] = {
    GA_EV(    0,  6000,  68, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 7500,  1380,  68, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV( 9000,   750,  66, RH_ONLY, SOLO_TURNAROUND, LOW        , 1,  0, 0),
    GA_EV( 9750,   750,  62, RH_ONLY, SOLO_TURNAROUND, MIDDLE     , 1,  0, 0),
    GA_EV(10500,   750,  59, RH_ONLY, SOLO_TURNAROUND, HIGH       , 1,  0, 0),
    GA_EV(11250,   750,  63, RH_ONLY, SOLO_TURNAROUND, RESOLVE    , 1,  0, 0),
    GA_EV(12000,  6000,  69, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(19500,  1380,  69, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(21000,   750,  67, RH_ONLY, SOLO_TURNAROUND, LOW        , 1,  0, 0),
    GA_EV(21750,   750,  63, RH_ONLY, SOLO_TURNAROUND, MIDDLE     , 1,  0, 0),
    GA_EV(22500,   750,  60, RH_ONLY, SOLO_TURNAROUND, HIGH       , 1,  0, 0),
    GA_EV(23250,   750,  64, RH_ONLY, SOLO_TURNAROUND, RESOLVE    , 1,  0, 0)
};
static const ga_comp_event_t k_ev_2081[] = {
    GA_EV(    0,  1500,  74, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  1500,  58, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 3000,  4200,  70, BOTH   , UPPER_DYAD     , UPPER_9_10 , 2,  0, 0),
    GA_EV( 7500,  1380,  70, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 9000,   750,  62, RH_ONLY, SOLO_TURNAROUND, LOW        , 1,  0, 0),
    GA_EV( 9750,   750,  66, RH_ONLY, SOLO_TURNAROUND, MIDDLE     , 1,  0, 0),
    GA_EV(10500,   750,  70, RH_ONLY, SOLO_TURNAROUND, HIGH       , 1,  0, 0),
    GA_EV(11250,   750,  73, RH_ONLY, SOLO_TURNAROUND, RESOLVE    , 1,  0, 0),
    GA_EV(12000,  1500,  75, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  1500,  59, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(15000,  4200,  71, BOTH   , UPPER_DYAD     , UPPER_9_10 , 2,  0, 0),
    GA_EV(19500,  1380,  71, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(21000,   750,  63, RH_ONLY, SOLO_TURNAROUND, LOW        , 1,  0, 0),
    GA_EV(21750,   750,  67, RH_ONLY, SOLO_TURNAROUND, MIDDLE     , 1,  0, 0),
    GA_EV(22500,   750,  71, RH_ONLY, SOLO_TURNAROUND, HIGH       , 1,  0, 0),
    GA_EV(23250,   750,  74, RH_ONLY, SOLO_TURNAROUND, RESOLVE    , 1,  0, 0)
};

/* GK-09 Fill (Sparse 2090 / Active 2091) — PIANOSONG CINEMATIC SOLO TURNAROUND ON BEAT 4 (<=C5)! */
static const ga_comp_event_t k_ev_2090[] = {
    GA_EV(    0,  4350,  76, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 4500,  3600,  78, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 9000,   750,  64, RH_ONLY, SOLO_TURNAROUND, LOW        , 1,  0, 0),
    GA_EV( 9750,   750,  68, RH_ONLY, SOLO_TURNAROUND, MIDDLE     , 1,  0, 0),
    GA_EV(10500,   750,  72, RH_ONLY, SOLO_TURNAROUND, HIGH       , 1,  0, 0),
    GA_EV(11250,   750,  75, RH_ONLY, SOLO_TURNAROUND, RESOLVE    , 1,  0, 0),
    GA_EV(12000,  4350,  77, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(16500,  3600,  79, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(21000,   750,  65, RH_ONLY, SOLO_TURNAROUND, LOW        , 1,  0, 0),
    GA_EV(21750,   750,  69, RH_ONLY, SOLO_TURNAROUND, MIDDLE     , 1,  0, 0),
    GA_EV(22500,   750,  73, RH_ONLY, SOLO_TURNAROUND, HIGH       , 1,  0, 0),
    GA_EV(23250,   750,  76, RH_ONLY, SOLO_TURNAROUND, RESOLVE    , 1,  0, 0)
};
static const ga_comp_event_t k_ev_2091[] = {
    GA_EV(  750,  1440,  56, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 2250,  1440,  70, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  1440,  72, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 8250,   720,  71, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 9000,   750,  63, RH_ONLY, SOLO_TURNAROUND, LOW        , 1,  0, 0),
    GA_EV( 9750,   750,  67, RH_ONLY, SOLO_TURNAROUND, MIDDLE     , 1,  0, 0),
    GA_EV(10500,   750,  71, RH_ONLY, SOLO_TURNAROUND, HIGH       , 1,  0, 0),
    GA_EV(11250,   750,  74, RH_ONLY, SOLO_TURNAROUND, RESOLVE    , 1,  0, 0),
    GA_EV(12750,  1440,  57, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(14250,  1440,  71, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  1440,  73, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(20250,   720,  72, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(21000,   750,  64, RH_ONLY, SOLO_TURNAROUND, LOW        , 1,  0, 0),
    GA_EV(21750,   750,  68, RH_ONLY, SOLO_TURNAROUND, MIDDLE     , 1,  0, 0),
    GA_EV(22500,   750,  72, RH_ONLY, SOLO_TURNAROUND, HIGH       , 1,  0, 0),
    GA_EV(23250,   750,  75, RH_ONLY, SOLO_TURNAROUND, RESOLVE    , 1,  0, 0)
};

/* ============================================================================
 * 3. COMPANION DRUMS-OFF SELF-PHRASING PATTERNS (10 PATTERNS = 1 PER GK)
 *    Full-song drums-off self-sufficient piano accompaniment (LH + RH <= C5).
 * ============================================================================ */

static const ga_comp_event_t k_ev_3000[] = {
    GA_EV(    0,  4200,  68, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 4500,  2700,  66, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 7500,  2700,  64, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(10500,  1350,  60, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0),
    GA_EV(12000,  4200,  70, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(16500,  2700,  68, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(19500,  2100,  65, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(22500,  1350,  62, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0)
};
static const ga_comp_event_t k_ev_3010[] = {
    GA_EV(    0,  5700,  66, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 32, 0),
    GA_EV( 6000,  4200,  60, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(10500,  1350,  56, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  5700,  67, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 32, 0),
    GA_EV(18000,  4200,  62, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(22500,  1350,  58, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};
static const ga_comp_event_t k_ev_3020[] = {
    GA_EV(    0,  1500,  68, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 4500,  2700,  72, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 9000,  1350,  64, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(10500,  1350,  68, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(12000,  1500,  69, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(16500,  2700,  73, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(19500,  1500,  66, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(22500,  1350,  70, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};
static const ga_comp_event_t k_ev_3030[] = {
    GA_EV(    0,  5700,  66, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 24, 0),
    GA_EV( 6000,  4500,  64, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(10500,  1350,  60, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(12000,  5700,  67, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 24, 0),
    GA_EV(18000,  4500,  65, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(22500,  1350,  62, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};
static const ga_comp_event_t k_ev_3040[] = {
    GA_EV(    0,  2100,  70, BOTH   , QUARTAL_CLUSTER, BASS_ANCHOR, 2,  0, 0),
    GA_EV( 2250,  2100,  68, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  2700,  71, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 3,  0, 0),
    GA_EV( 7500,  2700,  66, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(12000,  2100,  71, BOTH   , QUARTAL_CLUSTER, BASS_ANCHOR, 2,  0, 0),
    GA_EV(14250,  2100,  70, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  2700,  72, RH_ONLY, QUARTAL_CLUSTER, GRIP       , 3,  0, 0),
    GA_EV(20250,  2700,  68, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};
static const ga_comp_event_t k_ev_3050[] = {
    GA_EV(    0,  4350,  67, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 26, 0),
    GA_EV( 4500,  2700,  64, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 8250,  2700,  62, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(12000,  4350,  68, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 26, 0),
    GA_EV(16500,  2700,  65, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(20250,  2100,  63, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(22500,  1350,  66, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};
static const ga_comp_event_t k_ev_3060[] = {
    GA_EV(    0,  2850,  74, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 3000,  1350,  62, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  4200,  76, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 9000,  2700,  64, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0),
    GA_EV(12000,  2850,  75, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(15000,  1350,  63, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(16500,  4200,  77, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(21000,  2700,  66, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0)
};
static const ga_comp_event_t k_ev_3070[] = {
    GA_EV(    0,  2100,  76, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 18, 0),
    GA_EV( 2250,  2100,  74, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 4500,  2700,  77, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 7500,  2700,  72, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(10500,  1350,  68, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  2100,  77, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 18, 0),
    GA_EV(14250,  2100,  75, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(16500,  2700,  78, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(20250,  2100,  73, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,  1350,  70, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};
static const ga_comp_event_t k_ev_3080[] = {
    GA_EV(    0,  1500,  74, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  1500,  58, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 3000,  3000,  70, BOTH   , UPPER_DYAD     , UPPER_9_10 , 2,  0, 0),
    GA_EV( 6000,  1500,  66, LH_ONLY, LH_10TH_STEP   , RETURN     , 1,  0, 0),
    GA_EV( 7500,  3900,  71, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(12000,  1500,  75, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  1500,  59, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(15000,  3000,  71, BOTH   , UPPER_DYAD     , UPPER_9_10 , 2,  0, 0),
    GA_EV(18000,  1500,  67, LH_ONLY, LH_10TH_STEP   , RETURN     , 1,  0, 0),
    GA_EV(19500,  2100,  72, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(21750,  1800,  64, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0)
};
static const ga_comp_event_t k_ev_3090[] = {
    GA_EV(    0,  2100,  76, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 2250,  2100,  68, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 4500,  3600,  77, BOTH   , ROLL_UP        , UPPER_9_10 , 3, 22, 0),
    GA_EV( 8250,  2700,  70, LH_ONLY, LH_10TH_STEP   , RETURN     , 1,  0, 0),
    GA_EV(12000,  2100,  77, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(14250,  2100,  69, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(16500,  3600,  78, BOTH   , ROLL_UP        , UPPER_9_10 , 3, 22, 0),
    GA_EV(20250,  1800,  71, LH_ONLY, LH_10TH_STEP   , RETURN     , 1,  0, 0),
    GA_EV(22500,  1350,  73, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0)
};

/* ============================================================================
 * 4. NARROW-REGISTER FALLBACK PATTERNS (10 PATTERNS = 1 PER GK)
 *    - GK-00/01: Universal D3-C5 (50-72), 2-3 voices covering all 5 Lo-fi foundations.
 *    - GK-08/09: Strict C3-C4 (48-60), 3 distinct-PC ascending Flow skeleton.
 *    - GK-02..07: Compact C3-C4 (48-60), 2-3 voices when Lead claims C4+.
 * ============================================================================ */

static const ga_comp_event_t k_ev_4000[] = {
    GA_EV(    0,  2700,  68, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV( 4500,  1350,  66, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(10500,  1050,  60, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  2700,  69, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(16500,  1350,  67, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(19500,  1200,  64, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};
static const ga_comp_event_t k_ev_4010[] = {
    GA_EV(    0,  5640,  64, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV( 7500,  2400,  60, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(12000,  5640,  65, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(19500,  2400,  61, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0)
};
static const ga_comp_event_t k_ev_4020[] = {
    GA_EV( 1500,  1020,  65, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  2250,  71, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(10500,   960,  64, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(13500,  1020,  66, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(19500,  1200,  68, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};
static const ga_comp_event_t k_ev_4030[] = {
    GA_EV(    0,  5400,  64, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 7500,  3450,  64, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  5400,  65, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(19500,  3000,  65, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};
static const ga_comp_event_t k_ev_4040[] = {
    GA_EV(    0,  1800,  68, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 2250,   660,  67, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  1950,  69, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 7500,  1200,  66, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  1800,  69, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(14250,   660,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  1950,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(20250,  1200,  67, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};
static const ga_comp_event_t k_ev_4050[] = {
    GA_EV(    0,  4350,  65, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  1200,  62, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 8250,  1500,  60, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  4350,  66, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  1200,  63, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(20250,  1500,  61, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};
static const ga_comp_event_t k_ev_4060[] = {
    GA_EV(    0,  2700,  72, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  4140,  75, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV( 9000,  1500,  60, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  2700,  73, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  4140,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV(21000,  1500,  62, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};
static const ga_comp_event_t k_ev_4070[] = {
    GA_EV(    0,  2040,  74, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 2250,  2040,  73, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  2760,  75, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV( 8250,  1680,  72, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  2040,  75, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(14250,  2040,  74, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  2760,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_ACCENT),
    GA_EV(20250,  1680,  73, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};
/* 4080 & 4090: Pianosong C3-C4 (48-60) 3-voice Piano Flow compatible skeletons (<=8 events total!) */
static const ga_comp_event_t k_ev_4080[] = {
    GA_EV(    0,  6000,  68, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 6000,  1500,  65, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 7500,  3900,  68, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  6000,  69, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(18000,  1500,  66, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(19500,  2700,  69, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};
static const ga_comp_event_t k_ev_4090[] = {
    GA_EV(    0,  4350,  72, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  3600,  74, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 8250,  2550,  68, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  4350,  73, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  3600,  75, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(20250,  2550,  69, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* ============================================================================
 * 5. MASTER PATTERN DIRECTORY (93 PATTERNS: 53 REG + 20 FILL + 10 DRUMS-OFF + 10 NARROW)
 *    Grouped cleanly by gk_index (0..9) for O(1) bounded queries.
 * ============================================================================ */

/* LF-03 — Broken eighths with alternating rests. */
static const ga_comp_event_t k_ev_1005[] = {
    GA_EV(    0,  1650,  74, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 1500,  1650,  61, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  1650,  61, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 7500,  1650,  61, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(10500,  1500,  61, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(12000,  1650,  74, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  1650,  61, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(18000,  1650,  61, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(19500,  1650,  61, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,  1500,  61, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0)
};

/* JZ-03 — 2-Feel swung broken guide-tone dialogue (62% 8th grid; rests on even step 12). */
static const ga_comp_event_t k_ev_1035[] = {
    GA_EV(    0,  1380,  65, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 1500,  1350,  60, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, GA_GEST_CUT),
    GA_EV( 4500,  2700,  70, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, GA_GEST_TIE),
    GA_EV( 7500,  1350,  62, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, GA_GEST_CUT),
    GA_EV(10500,  1350,  63, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, GA_GEST_LIGHT_REPLY),
    GA_EV(13500,  1350,  67, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, GA_GEST_CUT),
    GA_EV(16500,  1350,  71, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(18000,  1350,  58, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(19500,  1350,  66, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, GA_GEST_CUT),
    GA_EV(22500,  1350,  64, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, GA_GEST_LIGHT_REPLY)
};

/* RB-02 — Inner pickup into a held top voice. */
static const ga_comp_event_t k_ev_1045[] = {
    GA_EV(    0,  4090,  74, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 18, 0),
    GA_EV( 6750,   600,  50, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV( 7500,  3250,  65, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0),
    GA_EV(12000,  2000,  73, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 18, 0),
    GA_EV(14250,  1800,  60, RH_ONLY, UPPER_DYAD     , GRIP       , 2,  0, 0),
    GA_EV(18750,   600,  51, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(19500,  3250,  65, RH_ONLY, TOP_VOICE_ONLY , HIGH       , 1,  0, 0)
};

/* RB-01 — Three broad gospel swells. */
static const ga_comp_event_t k_ev_1054[] = {
    GA_EV(    0,  4350,  75, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 22, 0),
    GA_EV( 4500,  2920,  65, RH_ONLY, ROLL_UP        , GRIP       , 3, 18, 0),
    GA_EV( 9000,  2180,  73, RH_ONLY, ROLL_UP        , GRIP       , 3, 16, 0),
    GA_EV(12000,  4350,  75, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 22, 0),
    GA_EV(16500,  2920,  65, RH_ONLY, ROLL_UP        , GRIP       , 3, 18, 0),
    GA_EV(21000,  2180,  73, RH_ONLY, ROLL_UP        , GRIP       , 3, 16, 0)
};

/* PP-01 — Accented straight eighth blocks. */
static const ga_comp_event_t k_ev_1065[] = {
    GA_EV(    0,  1250,  76, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV( 1500,  1250,  61, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 3000,  1250,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 4500,  1250,  61, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 6000,  1250,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 7500,  1250,  61, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV( 9000,  1250,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(12000,  1250,  76, BOTH   , FULL_BLOCK     , BASS_ANCHOR, 3,  0, 0),
    GA_EV(13500,  1250,  61, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(15000,  1250,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(16500,  1250,  61, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(18000,  1250,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(19500,  1250,  61, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0),
    GA_EV(21000,  1250,  76, RH_ONLY, FULL_BLOCK     , GRIP       , 3,  0, 0)
};

/* PP-02 — Sustained ballad eighths. */
static const ga_comp_event_t k_ev_1074[] = {
    GA_EV(    0,  2340,  76, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 1500,  2340,  62, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  2340,  62, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 6000,  2340,  76, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 7500,  2340,  62, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(10500,  1260,  62, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(12000,  2340,  76, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(13500,  2340,  62, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  2340,  62, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(18000,  2340,  76, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(19500,  2340,  62, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,  1260,  62, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0)
};

/* PS-01 — Alberti low-high-middle-high under held upper voices. */
static const ga_comp_event_t k_ev_1085[] = {
    GA_EV(    0,  5550,  71, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 20, 0),
    GA_EV( 1500,  1300,  60, RH_ONLY, ALBERTI        , HIGH       , 1,  0, 0),
    GA_EV( 3000,  1300,  69, RH_ONLY, ALBERTI        , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  1300,  60, RH_ONLY, ALBERTI        , HIGH       , 1,  0, 0),
    GA_EV( 6000,  1300,  69, RH_ONLY, ALBERTI        , LOW        , 1,  0, 0),
    GA_EV( 7500,  1300,  60, RH_ONLY, ALBERTI        , HIGH       , 1,  0, 0),
    GA_EV( 9000,  1300,  69, RH_ONLY, ALBERTI        , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  5550,  71, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 20, 0),
    GA_EV(13500,  1300,  60, RH_ONLY, ALBERTI        , HIGH       , 1,  0, 0),
    GA_EV(15000,  1300,  69, RH_ONLY, ALBERTI        , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  1300,  60, RH_ONLY, ALBERTI        , HIGH       , 1,  0, 0),
    GA_EV(18000,  1300,  69, RH_ONLY, ALBERTI        , LOW        , 1,  0, 0),
    GA_EV(19500,  1300,  60, RH_ONLY, ALBERTI        , HIGH       , 1,  0, 0),
    GA_EV(21000,  1300,  69, RH_ONLY, ALBERTI        , MIDDLE     , 1,  0, 0)
};

/* PS-02 — Crescendo eighth-note dyads. */
static const ga_comp_event_t k_ev_1094[] = {
    GA_EV(    0,  1260,  55, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV( 1500,  1260,  57, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 3000,  1260,  59, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV( 4500,  1260,  61, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV( 7500,  1260,  65, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV( 9000,  1260,  67, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(10500,  1200,  69, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(12000,  1260,  55, BOTH   , UPPER_DYAD     , BASS_ANCHOR, 2,  0, 0),
    GA_EV(13500,  1260,  57, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(15000,  1260,  59, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(16500,  1260,  61, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(19500,  1260,  65, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0),
    GA_EV(21000,  1260,  67, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(22500,  1200,  69, RH_ONLY, UPPER_DYAD     , LOW_PAIR   , 2,  0, 0)
};

/* LF-04 — Warm 44ms bedroom Rhodes rolled bed with soft 3& inner breath (GK-00 BED). */
static const ga_comp_event_t k_ev_1006[] = {
    GA_EV(    0,  5700,  62, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 44, 0),
    GA_EV( 7500,  2700,  52, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  5700,  63, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 44, 0),
    GA_EV(19500,  2400,  53, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(22500,  1350,  55, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0)
};

/* LF-05 — Sparse floating offbeat broken Rhodes bed dodging Beat 2/4 snare (GK-00 BED). */
static const ga_comp_event_t k_ev_1007[] = {
    GA_EV(    0,  4350,  64, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  2700,  56, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 4500,  2700,  62, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 7500,  2700,  54, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(10500,  1380,  58, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(12000,  4350,  65, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  2700,  57, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(16500,  2700,  63, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(19500,  2700,  55, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,  1380,  56, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0)
};

/* LF-06 — Halftime 52ms felt wide-spread roll releasing before Beat 3 snare (GK-01 BED). */
static const ga_comp_event_t k_ev_1014[] = {
    GA_EV(    0,  5640,  62, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 52, GA_GEST_CUT),
    GA_EV( 7500,  3600,  54, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(12000,  5640,  63, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 52, GA_GEST_CUT),
    GA_EV(19500,  2400,  53, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, 0),
    GA_EV(22500,  1350,  56, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0)
};

/* LF-07 — Halftime wide-10th LH sweep into serene broken RH cascade (GK-01 BED). */
static const ga_comp_event_t k_ev_1015[] = {
    GA_EV(    0,  2700,  66, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  2400,  54, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 3000,  1440,  58, LH_ONLY, LH_10TH_STEP   , OCTAVE     , 1,  0, 0),
    GA_EV( 4500,  1380,  57, RH_ONLY, ARP_UP         , LOW        , 1,  0, GA_GEST_CUT),
    GA_EV( 7500,  2700,  61, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 9000,  1500,  55, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(10500,  1380,  53, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(12000,  2700,  67, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  2400,  55, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(15000,  1440,  59, LH_ONLY, LH_10TH_STEP   , OCTAVE     , 1,  0, 0),
    GA_EV(16500,  1380,  58, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, GA_GEST_CUT),
    GA_EV(19500,  2400,  62, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(21000,  1500,  56, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,  1380,  57, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0)
};

/* PP-03 — Spacious ballad open-spread 36ms prelude roll with delicate tail answers (GK-07). */
static const ga_comp_event_t k_ev_1075[] = {
    GA_EV(    0,  5700,  66, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 36, 0),
    GA_EV( 7500,  1380,  56, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(10500,  1380,  60, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(12000,  5700,  67, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 36, 0),
    GA_EV(19500,  1380,  56, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(22500,  1380,  61, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0)
};

/* PS-03 — Long sweeping two-hand nocturne arpeggio (LH 1-5-8 -> RH arch, rests on step 14). */
static const ga_comp_event_t k_ev_1086[] = {
    GA_EV(    0,  2700,  70, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  2400,  56, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 3000,  1440,  60, LH_ONLY, LH_10TH_STEP   , OCTAVE     , 1,  0, 0),
    GA_EV( 4500,  2700,  62, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 6000,  2700,  65, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 7500,  2700,  69, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 9000,  1380,  58, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  2700,  71, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  2400,  57, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(15000,  1440,  61, LH_ONLY, LH_10TH_STEP   , OCTAVE     , 1,  0, 0),
    GA_EV(16500,  2700,  63, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(18000,  2700,  69, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(19500,  2400,  62, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(21000,  1380,  57, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0)
};

/* PS-04 — Intimate minimalist broken-eighth bed over calm pedal bass (rests on step 14). */
static const ga_comp_event_t k_ev_1087[] = {
    GA_EV(    0,  5700,  68, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  2700,  56, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 3000,  2700,  60, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 4500,  2700,  66, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV( 6000,  4350,  62, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 7500,  2700,  58, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 9000,  1380,  55, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(12000,  5700,  69, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  2700,  57, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV(15000,  2700,  66, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(16500,  2700,  60, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(18000,  4350,  63, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(19500,  2400,  64, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(21000,  1380,  56, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0)
};

/* PS-05 — Cinematic long sweeping two-hand arpeggio breathing over Beat 3 (GK-09 BED). */
static const ga_comp_event_t k_ev_1095[] = {
    GA_EV(    0,  2700,  72, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV( 1500,  2400,  58, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV( 3000,  1440,  62, LH_ONLY, LH_10TH_STEP   , OCTAVE     , 1,  0, 0),
    GA_EV( 4500,  2850,  64, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0),
    GA_EV( 7500,  2400,  66, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV( 9000,  2700,  70, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(10500,  1380,  58, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(12000,  2700,  73, LH_ONLY, LH_10TH_STEP   , BASS_ANCHOR, 1,  0, 0),
    GA_EV(13500,  2400,  59, LH_ONLY, LH_10TH_STEP   , FIFTH      , 1,  0, 0),
    GA_EV(15000,  1440,  63, LH_ONLY, LH_10TH_STEP   , OCTAVE     , 1,  0, 0),
    GA_EV(16500,  2850,  65, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(19500,  2400,  71, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(21000,  1380,  62, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0),
    GA_EV(22500,  1380,  57, RH_ONLY, ARP_UP         , LOW        , 1,  0, 0)
};

/* PS-06 — Cinematic minimalist open-spread 42ms prelude roll with echoing high replies (GK-09 BED). */
static const ga_comp_event_t k_ev_1096[] = {
    GA_EV(    0,  5700,  66, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 42, GA_GEST_CUT),
    GA_EV( 7500,  2700,  58, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(10500,  1380,  55, RH_ONLY, UPPER_DYAD     , HIGH_PAIR  , 2,  0, 0),
    GA_EV(12000,  5700,  67, BOTH   , ROLL_UP        , BASS_ANCHOR, 3, 42, GA_GEST_CUT),
    GA_EV(16500,  1380,  56, RH_ONLY, INNER_THUMB    , MIDDLE     , 1,  0, GA_GEST_CUT),
    GA_EV(19500,  2700,  60, RH_ONLY, ARP_UP         , HIGH       , 1,  0, 0),
    GA_EV(22500,  1380,  54, RH_ONLY, ARP_UP         , MIDDLE     , 1,  0, 0)
};

#undef GA_EV

#define GA_PAT(id, w, evs, gk, rmask, dens, buse) \
    { (id), (w), 24000u, GA_ARRAY_LEN(evs), (gk), (rmask), (dens), (buse), (evs) }

static const ga_comp_pattern_t k_gk0_patterns[] = {
    GA_PAT(1000, 340, k_ev_1000, 0, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1001, 300, k_ev_1001, 0, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1002, 260, k_ev_1002, 0, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1003, 220, k_ev_1003, 0, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1004, 240, k_ev_1004, 0, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1005, 220, k_ev_1005, 0, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1006, 240, k_ev_1006, 0, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1007, 220, k_ev_1007, 0, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(2000, 300, k_ev_2000, 0, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(2001, 260, k_ev_2001, 0, GA_BOTH_ROWS, 2, GA_DRUM_FILL),
    GA_PAT(3000, 280, k_ev_3000, 0, GA_BOTH_ROWS, 1, GA_DRUMS_OFF),
    GA_PAT(4000, 260, k_ev_4000, 0, GA_BOTH_ROWS, 1, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk1_patterns[] = {
    GA_PAT(1010, 340, k_ev_1010, 1, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1011, 280, k_ev_1011, 1, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1012, 300, k_ev_1012, 1, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1013, 240, k_ev_1013, 1, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1014, 260, k_ev_1014, 1, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1015, 240, k_ev_1015, 1, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(2010, 300, k_ev_2010, 1, GA_BOTH_ROWS, 0, GA_DRUM_FILL),
    GA_PAT(2011, 260, k_ev_2011, 1, GA_BOTH_ROWS, 2, GA_DRUM_FILL),
    GA_PAT(3010, 280, k_ev_3010, 1, GA_BOTH_ROWS, 0, GA_DRUMS_OFF),
    GA_PAT(4010, 260, k_ev_4010, 1, GA_BOTH_ROWS, 0, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk2_patterns[] = {
    GA_PAT(1020, 340, k_ev_1020, 2, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1021, 300, k_ev_1021, 2, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1022, 280, k_ev_1022, 2, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1023, 220, k_ev_1023, 2, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(2020, 300, k_ev_2020, 2, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(2021, 260, k_ev_2021, 2, GA_BOTH_ROWS, 2, GA_DRUM_FILL),
    GA_PAT(3020, 280, k_ev_3020, 2, GA_BOTH_ROWS, 1, GA_DRUMS_OFF),
    GA_PAT(4020, 260, k_ev_4020, 2, GA_BOTH_ROWS, 1, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk3_patterns[] = {
    GA_PAT(1030, 340, k_ev_1030, 3, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1031, 280, k_ev_1031, 3, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1032, 280, k_ev_1032, 3, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1033, 240, k_ev_1033, 3, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1034, 240, k_ev_1034, 3, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1035, 260, k_ev_1035, 3, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(2030, 300, k_ev_2030, 3, GA_BOTH_ROWS, 0, GA_DRUM_FILL),
    GA_PAT(2031, 260, k_ev_2031, 3, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(3030, 280, k_ev_3030, 3, GA_BOTH_ROWS, 0, GA_DRUMS_OFF),
    GA_PAT(4030, 260, k_ev_4030, 3, GA_BOTH_ROWS, 0, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk4_patterns[] = {
    GA_PAT(1040, 360, k_ev_1040, 4, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1041, 280, k_ev_1041, 4, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1042, 300, k_ev_1042, 4, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1043, 260, k_ev_1043, 4, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1044, 240, k_ev_1044, 4, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1045, 220, k_ev_1045, 4, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(2040, 300, k_ev_2040, 4, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(2041, 260, k_ev_2041, 4, GA_BOTH_ROWS, 2, GA_DRUM_FILL),
    GA_PAT(3040, 280, k_ev_3040, 4, GA_BOTH_ROWS, 1, GA_DRUMS_OFF),
    GA_PAT(4040, 260, k_ev_4040, 4, GA_BOTH_ROWS, 1, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk5_patterns[] = {
    GA_PAT(1050, 340, k_ev_1050, 5, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1051, 300, k_ev_1051, 5, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1052, 280, k_ev_1052, 5, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1053, 240, k_ev_1053, 5, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1054, 220, k_ev_1054, 5, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(2050, 300, k_ev_2050, 5, GA_BOTH_ROWS, 0, GA_DRUM_FILL),
    GA_PAT(2051, 260, k_ev_2051, 5, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(3050, 280, k_ev_3050, 5, GA_BOTH_ROWS, 0, GA_DRUMS_OFF),
    GA_PAT(4050, 260, k_ev_4050, 5, GA_BOTH_ROWS, 0, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk6_patterns[] = {
    GA_PAT(1060, 340, k_ev_1060, 6, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1061, 320, k_ev_1061, 6, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1062, 280, k_ev_1062, 6, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1063, 240, k_ev_1063, 6, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1064, 240, k_ev_1064, 6, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1065, 220, k_ev_1065, 6, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(2060, 300, k_ev_2060, 6, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(2061, 260, k_ev_2061, 6, GA_BOTH_ROWS, 2, GA_DRUM_FILL),
    GA_PAT(3060, 280, k_ev_3060, 6, GA_BOTH_ROWS, 1, GA_DRUMS_OFF),
    GA_PAT(4060, 260, k_ev_4060, 6, GA_BOTH_ROWS, 1, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk7_patterns[] = {
    GA_PAT(1070, 360, k_ev_1070, 7, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1071, 300, k_ev_1071, 7, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1072, 300, k_ev_1072, 7, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1073, 240, k_ev_1073, 7, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1074, 220, k_ev_1074, 7, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1075, 240, k_ev_1075, 7, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(2070, 300, k_ev_2070, 7, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(2071, 260, k_ev_2071, 7, GA_BOTH_ROWS, 2, GA_DRUM_FILL),
    GA_PAT(3070, 280, k_ev_3070, 7, GA_BOTH_ROWS, 2, GA_DRUMS_OFF),
    GA_PAT(4070, 260, k_ev_4070, 7, GA_BOTH_ROWS, 1, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk8_patterns[] = {
    GA_PAT(1080, 320, k_ev_1080, 8, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1081, 320, k_ev_1081, 8, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1082, 280, k_ev_1082, 8, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1083, 160, k_ev_1083, 8, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1084, 180, k_ev_1084, 8, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1085, 220, k_ev_1085, 8, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1086, 320, k_ev_1086, 8, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1087, 280, k_ev_1087, 8, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(2080, 300, k_ev_2080, 8, GA_BOTH_ROWS, 0, GA_DRUM_FILL),
    GA_PAT(2081, 280, k_ev_2081, 8, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(3080, 320, k_ev_3080, 8, GA_BOTH_ROWS, 1, GA_DRUMS_OFF),
    GA_PAT(4080, 280, k_ev_4080, 8, GA_BOTH_ROWS, 0, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk9_patterns[] = {
    GA_PAT(1090, 340, k_ev_1090, 9, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1091, 300, k_ev_1091, 9, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1092, 300, k_ev_1092, 9, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1093, 260, k_ev_1093, 9, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1094, 220, k_ev_1094, 9, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1095, 320, k_ev_1095, 9, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1096, 280, k_ev_1096, 9, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(2090, 300, k_ev_2090, 9, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(2091, 280, k_ev_2091, 9, GA_BOTH_ROWS, 2, GA_DRUM_FILL),
    GA_PAT(3090, 320, k_ev_3090, 9, GA_BOTH_ROWS, 1, GA_DRUMS_OFF),
    GA_PAT(4090, 280, k_ev_4090, 9, GA_BOTH_ROWS, 1, GA_REGULAR)
};

typedef struct {
    const ga_comp_pattern_t *items;
    size_t count;
} ga_gk_bucket_t;

static const ga_gk_bucket_t k_gk_buckets[10] = {
    { k_gk0_patterns, GA_ARRAY_LEN(k_gk0_patterns) },
    { k_gk1_patterns, GA_ARRAY_LEN(k_gk1_patterns) },
    { k_gk2_patterns, GA_ARRAY_LEN(k_gk2_patterns) },
    { k_gk3_patterns, GA_ARRAY_LEN(k_gk3_patterns) },
    { k_gk4_patterns, GA_ARRAY_LEN(k_gk4_patterns) },
    { k_gk5_patterns, GA_ARRAY_LEN(k_gk5_patterns) },
    { k_gk6_patterns, GA_ARRAY_LEN(k_gk6_patterns) },
    { k_gk7_patterns, GA_ARRAY_LEN(k_gk7_patterns) },
    { k_gk8_patterns, GA_ARRAY_LEN(k_gk8_patterns) },
    { k_gk9_patterns, GA_ARRAY_LEN(k_gk9_patterns) }
};

/* ============================================================================
 * 6. COMPANION VOICING, REGISTER, LH-RETENTION & AFE ROUTING SPEC TABLE
 *    One entry per pattern_id.
 * ============================================================================ */

static const ga_comp_voice_spec_t k_voice_specs[] = {
    { 1005, 1005, 2000, 0, 4000, 0, GA_STYLE_LOFI, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 50, 72, 1, 1, 1, 5, GA_LH_NONE, GA_LOFI_ROLE_ANSWER, GA_DUAL_STEP_REST, 0, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2, "LF-03", "Signature", "Broken eighths with alternating rests" },
    { 1035, 1035, 2031, 3030, 4030, 0, GA_STYLE_JAZZ, GA_ORIGIN_SIGNATURE, GA_PATH_DIRECT_EXTERNAL, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 2, 3, 5, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "JZ-03", "Signature", "2-Feel swung broken guide-tone dialogue; rests on even step 12" },
    { 1045, 1045, 2040, 3040, 4040, 0, GA_STYLE_RNB, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 1, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "RB-02", "Signature", "Inner pickup into a held top voice" },
    { 1054, 1054, 2050, 3050, 4050, 0, GA_STYLE_RNB, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 2, 3, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "RB-01", "Signature", "Three broad gospel swells" },
    { 1065, 1065, 2060, 0, 4060, 0, GA_STYLE_POP, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 2, 3, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2_4, "PP-01", "Signature", "Accented straight eighth blocks" },
    { 1074, 1074, 2070, 0, 4070, 0, GA_STYLE_POP, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 1, 1, 5, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2_4, "PP-02", "Signature", "Sustained ballad eighths" },
    { 1085, 1085, 2080, 0, 4080, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 1, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PS-01", "Signature", "Alberti low-high-middle-high under held upper voices" },
    { 1094, 1094, 2090, 0, 4090, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 2, 2, 2, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2_4, "PS-02", "Signature", "Crescendo eighth-note dyads" },
    { 1006, 1006, 2000, 0, 4000, 0, GA_STYLE_LOFI, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 50, 72, 1, 3, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2, "LF-04", "Signature", "Warm 44ms rolled Rhodes bed with 3& breath" },
    { 1007, 1007, 2001, 0, 4000, 0, GA_STYLE_LOFI, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 50, 72, 1, 1, 1, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2, "LF-05", "Signature", "Sparse offbeat broken Rhodes bed dodging Beat 2/4" },
    { 1014, 1014, 2010, 0, 4010, 0, GA_STYLE_LOFI, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 50, 72, 1, 3, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_3, "LF-06", "Signature", "Halftime 52ms felt wide-spread roll bed clearing Beat 3" },
    { 1015, 1015, 2011, 0, 4010, 0, GA_STYLE_LOFI, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 50, 72, 1, 1, 1, 5, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_3, "LF-07", "Signature", "Halftime wide-10th LH sweep into broken RH cascade" },
    { 1075, 1075, 2070, 0, 4070, 0, GA_STYLE_POP, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 3, 3, 6, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2_4, "PP-03", "Signature", "Ballad open-spread 36ms prelude roll with delicate tail" },
    { 1086, 1086, 2081, 0, 4080, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 1, 1, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PS-03", "Signature", "Long sweeping two-hand nocturne arpeggio" },
    { 1087, 1087, 2080, 0, 4080, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 1, 1, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PS-04", "Signature", "Intimate minimalist broken-eighth bed over pedal bass" },
    { 1095, 1095, 2091, 0, 4090, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 1, 1, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PS-05", "Signature", "Cinematic long sweeping two-hand arpeggio breathing over Beat 3" },
    { 1096, 1096, 2090, 0, 4090, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 3, 3, 6, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_CONTAINS_ROLL | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PS-06", "Signature", "Cinematic open-spread 42ms prelude roll with echoing replies" },
    /* --- GK-00 Lo-fi Boom Bap --- */
    { 1000, 1000, 2000, 3000, 4000, 0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 20, 52, 50, 72, 1, 3, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-00A", "NEW", "Dry chop; instant mute on Beat 2/4 snare" },
    { 1001, 1001, 2001, 0, 4000, 0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 21, 19, 50, 72, 1, 3, 3, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP | GA_SPEC_CONTAINS_ROLL, 11250, GA_TEXTURE_WAVE_10TH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2, "PT-00B", "NEW", "Half-pedal snare lift; 52ms Rhodes roll tail" },
    { 1002, 1002, 2001, 3000, 4000, 0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 24, 52, 50, 72, 1, 1, 2, 4, GA_LH_NONE, GA_LOFI_ROLE_ANSWER, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-00C", "NEW", "Half-pedal snare lift; light thumb release" },
    { 1003, 1003, 2000, 3000, 4000, 65, GA_STYLE_LOFI, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "AFE-00D", "E001", "Gentle bed wash; clean release on 2&/4&" },
    { 1004, 1004, 2000, 3000, 4000, 864, GA_STYLE_LOFI, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 23, 20, 50, 72, 2, 3, 4, 5, GA_LH_NONE, GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "AFE-00E", "E004", "Sustained syncopated push across Beat 3" },
    { 2000, 1000, 0, 3000, 4000, 0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 20, 52, 50, 72, 1, 3, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-00F1", "NEW", "Lift damper before Beat 4 drum fill" },
    { 2001, 1001, 0, 3000, 4000, 0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 20, 52, 50, 72, 1, 2, 2, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANSWER, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-00F2", "NEW", "Lift damper before Beat 4 drum fill" },
    { 3000, 1000, 0, 0, 4000, 0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 1, 1, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_HYBRID, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2, "PT-00DO", "NEW", "Self-phrasing felt sustain without drums" },
    { 4000, 1000, 2000, 3000, 0, 0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 20, 52, 50, 72, 2, 2, 2, 3, GA_LH_NONE, GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-00N", "NEW", "Universal Lo-fi D3-C5 (50-72) 2-3v fallback" },

    /* --- GK-01 Lo-fi Halftime --- */
    { 1010, 1010, 2010, 3010, 4010, 0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 1, 2, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP | GA_SPEC_CONTAINS_ROLL | GA_SPEC_PRIMARY_ROLL, 11250, GA_TEXTURE_ROLL_WASH, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-01A", "NEW", "Felt 38ms soft roll; lift cleanly on Beat 3 snare" },
    { 1011, 1011, 2011, 0, 4010, 0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 27, 24, 50, 72, 1, 1, 1, 5, GA_LH_NONE, GA_LOFI_ROLE_ANSWER, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2, "PT-01B", "NEW", "Deep raindrop halo inside D3-C5; Beat 3 open" },
    { 1012, 1012, 2010, 0, 4010, 0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 19, 27, 50, 72, 2, 3, 3, 5, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_WAVE_10TH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_3, "PT-01C", "NEW", "DeepLH 1-5-9-10 wash; Beat 3 clear for snare" },
    { 1013, 1013, 2010, 3010, 4010, 865, GA_STYLE_LOFI, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_LOFI_DEDICATED, 26, 25, 50, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, GA_SPEC_FLOW_WHITELIST_OK, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "AFE-01D", "E005", "Full-bar ambient one-shot wash" },
    { 2010, 1010, 0, 3010, 4010, 0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 2, 3, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-01F1", "NEW", "Lift before Beat 4 halftime fill" },
    { 2011, 1011, 0, 3010, 4010, 0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 1, 2, 2, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANSWER, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-01F2", "NEW", "Clear Beat 4 for halftime fill" },
    { 3010, 1010, 0, 0, 4010, 0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 1, 3, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_3, "PT-01DO", "NEW", "Warm continuous felt sustain without drums" },
    { 4010, 1010, 2010, 3010, 0, 0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 2, 2, 2, 3, GA_LH_NONE, GA_LOFI_ROLE_BED, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-01N", "NEW", "Universal Lo-fi D3-C5 (50-72) 2-3v fallback" },

    /* --- GK-02 Jazz 4-Feel Walking Swing --- */
    { 1020, 1020, 2020, 3020, 4020, 0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_VARIANT, GA_PATH_DIRECT_EXTERNAL, 37, 50, 48, 72, 1, 3, 3, 5, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-02A", "NEW", "Dry unpedaled swung Charleston comp" },
    { 1021, 1021, 2021, 3020, 4020, 0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 38, 50, 48, 72, 2, 3, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-02B", "NEW", "Dry locked-hands anticipation; no pedal wash" },
    { 1022, 1022, 2020, 3020, 4020, 0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 36, 17, 48, 72, 1, 2, 3, 4, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-02C", "NEW", "Finger-legato sustain across Beat 3; dry floor" },
    { 1023, 1023, 2020, 3020, 4020, 862, GA_STYLE_JAZZ, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 36, 13, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "AFE-02D", "E002", "Sparse offbeat float leaving Walking Bass wide open" },
    { 2020, 1020, 0, 3020, 4020, 0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 37, 36, 48, 72, 2, 3, 3, 4, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-02F1", "NEW", "Dry Beat-4 clearance for Ride/Snare turnaround" },
    { 2021, 1021, 0, 3020, 4020, 0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 38, 37, 48, 72, 1, 2, 3, 5, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-02F2", "NEW", "Dry Beat-4 clearance for jazz fill" },
    { 3020, 1020, 0, 0, 4020, 0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 37, 36, 48, 72, 1, 2, 2, 5, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2, "PT-02DO", "NEW", "Self-swinging solo jazz comp without drums" },
    { 4020, 1020, 2020, 3020, 0, 0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 36, 37, 48, 60, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-02N", "NEW", "Compact C3-C4 (48-60) rootless shell fallback" },

    /* --- GK-03 Jazz 2-Feel Brush Trio (Dual step: even step 12 = 21000u) --- */
    { 1030, 1030, 2030, 3030, 4030, 0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 36, 38, 48, 72, 2, 3, 3, 5, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-03A", "NEW", "Half-pedal brush bloom; 3& sustains across even step 12" },
    { 1031, 1031, 2030, 3030, 4030, 0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 39, 17, 48, 72, 2, 3, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-03B", "NEW", "48ms chamber harp roll; rests on even step 12" },
    { 1032, 1032, 2031, 3030, 4030, 0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 37, 17, 48, 72, 1, 2, 2, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-03C", "NEW", "Dry Pershing space; explicit rest on even step 12" },
    { 1033, 1033, 2031, 3030, 4030, 67, GA_STYLE_JAZZ, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 37, 36, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "AFE-03D", "E080", "Dry 4-point offbeat comp; rests on even step 12" },
    { 1034, 1034, 2030, 3030, 4030, 1265, GA_STYLE_JAZZ, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 36, 17, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "AFE-03E", "E214", "2-bar asymmetric Bud Powell comp; rests on even step 12" },
    { 2030, 1030, 0, 3030, 4030, 0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 36, 38, 48, 72, 2, 3, 3, 4, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-03F1", "NEW", "Clean release before Beat-4 brush sweep fill" },
    { 2031, 1032, 0, 3030, 4030, 0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 37, 36, 48, 72, 2, 2, 2, 4, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-03F2", "NEW", "Dry Beat-4 yield for brush turnaround" },
    { 3030, 1030, 0, 0, 4030, 0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 36, 38, 48, 72, 1, 3, 3, 5, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_3, "PT-03DO", "NEW", "2-Feel chamber piano phrasing without brushes" },
    { 4030, 1030, 2030, 3030, 0, 0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 36, 38, 48, 60, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_NARROW_FALLBACK, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2, "PT-03N", "NEW", "Compact C3-C4 (48-60) 2-Feel sustained fallback" },

    /* --- GK-04 R&B Neo-Soul (locks Bar-2 1a = 14250u!) --- */
    { 1040, 1040, 2040, 3040, 4040, 0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 11, 31, 48, 72, 1, 3, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-04A", "NEW", "Half-pedal lift on 2/4 late snare; tight 1a stop" },
    { 1041, 1041, 2041, 0, 4040, 0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 35, 30, 48, 72, 1, 1, 3, 5, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_3, "PT-04B", "NEW", "16th waterfall stops cleanly before Beat-2 snare" },
    { 1042, 1042, 2041, 3040, 4040, 0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 33, 28, 48, 72, 1, 1, 3, 5, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-04C", "NEW", "Snare-lift pocket; LH shell locks even 1a" },
    { 1043, 1043, 2040, 3040, 4040, 1489, GA_STYLE_RNB, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 33, 31, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "AFE-04D", "E345", "Crisp 1-1a-2& soul stabs locking Bar-10 1a" },
    { 1044, 1044, 2040, 3040, 4040, 1377, GA_STYLE_RNB, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 14, 11, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "AFE-04E", "E181", "Wide Neo-Soul sustain 1-2&-3" },
    { 2040, 1040, 0, 3040, 4040, 0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 11, 31, 48, 72, 2, 3, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-04F1", "NEW", "Hard damper lift before Beat-4 linear drum fill" },
    { 2041, 1041, 0, 3040, 4040, 0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 33, 31, 48, 72, 1, 2, 3, 4, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-04F2", "NEW", "Clear Beat 4 for linear fill" },
    { 3040, 1040, 0, 0, 4040, 0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 11, 31, 48, 72, 1, 2, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_HYBRID, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_3, "PT-04DO", "NEW", "Self-grooving Neo-Soul Rhodes without drums" },
    { 4040, 1040, 2040, 3040, 0, 0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 11, 33, 48, 60, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-04N", "NEW", "Compact C3-C4 (48-60) Neo-Soul quartal fallback" },

    /* --- GK-05 R&B Slow-Jam Halftime --- */
    { 1050, 1050, 2050, 3050, 4050, 0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 29, 30, 48, 72, 1, 1, 3, 6, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP | GA_SPEC_CONTAINS_ROLL, 11250, GA_TEXTURE_ROLL_WASH, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-05A", "NEW", "60ms velvet roll; honey lift on Beat-3 halftime snare" },
    { 1051, 1051, 2051, 0, 4050, 0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 32, 35, 48, 72, 1, 1, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_3, "PT-05B", "NEW", "Half-pedal bloom into 3e-3&-3a 16th ribbon" },
    { 1052, 1052, 2051, 3050, 4050, 0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 34, 15, 48, 72, 2, 2, 2, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-05C", "NEW", "Snare-lift gospel dyads; Beat 3 clean" },
    { 1053, 1053, 2050, 3050, 4050, 1477, GA_STYLE_RNB, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 15, 13, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "AFE-05D", "E338", "Slow-jam long hold across Beat 3 + late 3a/4& answer" },
    { 2050, 1050, 0, 3050, 4050, 0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 15, 14, 48, 72, 1, 3, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-05F1", "NEW", "Clear Beat 4 for Slow-Jam open-hat swell" },
    { 2051, 1052, 0, 3050, 4050, 0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 34, 15, 48, 72, 2, 2, 2, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-05F2", "NEW", "Clear Beat 4 for Slow-Jam swell" },
    { 3050, 1050, 0, 0, 4050, 0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 15, 14, 48, 72, 1, 1, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_3, "PT-05DO", "NEW", "Lush Slow-Jam velvet comp without drums" },
    { 4050, 1050, 2050, 3050, 0, 0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 15, 14, 48, 60, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_3, "PT-05N", "NEW", "Compact C3-C4 (48-60) Slow-Jam fallback" },

    /* --- GK-06 Pop Straight Studio (Dual step: odd step 14 = 10500u) --- */
    { 1060, 1060, 2060, 3060, 4060, 0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 4, 0, 48, 72, 2, 3, 3, 6, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-06A", "NEW", "Half-pedal studio push; Beat 4 sustains across odd step 14" },
    { 1061, 1061, 2060, 0, 4060, 0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 16, 18, 48, 72, 2, 2, 3, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, GA_TEXTURE_WAVE_10TH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2_4, "PT-06B", "NEW", "Deep chord pedal for LH 1-5-8-9-10; rests on odd step 14" },
    { 1062, 1062, 2061, 3060, 4060, 0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 3, 2, 48, 72, 1, 2, 3, 5, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-06C", "NEW", "Half-pedal studio rocking; rests on odd step 14" },
    { 1063, 1063, 2060, 3060, 4060, 66, GA_STYLE_POP, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 0, 4, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "AFE-06D", "E018", "Crisp studio quarter-note pulse; rests on odd step 14" },
    { 1064, 1064, 2061, 3060, 4060, 919, GA_STYLE_POP, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 9, 10, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "AFE-06E", "E049", "Acoustic pop 8th strum feel; Beat 4 sustains across odd 14" },
    { 2060, 1060, 0, 3060, 4060, 0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 4, 0, 48, 72, 2, 3, 3, 5, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-06F1", "NEW", "Clear Beat 4 completely for Pop tom fill" },
    { 2061, 1062, 0, 3060, 4060, 0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 0, 9, 48, 72, 1, 1, 3, 4, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-06F2", "NEW", "Clear Beat 4 for Pop fill" },
    { 3060, 1060, 0, 0, 4060, 0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 4, 0, 48, 72, 1, 1, 3, 6, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, 0, 0, GA_TEXTURE_HYBRID, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2_4, "PT-06DO", "NEW", "Acoustic Pop ballad piano self-drive without drums" },
    { 4060, 1060, 2060, 3060, 0, 0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 0, 4, 48, 60, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_NARROW_FALLBACK, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-06N", "NEW", "Compact C3-C4 (48-60) Pop block fallback" },

    /* --- GK-07 Pop 16th Ballad Chorus (Fixes 07B 118/120 avoid + 20/20 fill!) --- */
    { 1070, 1070, 2070, 3070, 4070, 0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 4, 9, 48, 72, 1, 3, 3, 6, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-07A", "NEW", "Deep chorus pedal; 3+3+2 dodges Beat 2/4 avoid" },
    { 1071, 1071, 2070, 0, 4070, 0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 5, 6, 48, 72, 1, 1, 1, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_WAVE_10TH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2_4, "PT-07B", "NEW", "Deep sweep pedal; LH 1-5-10 -> RH <=C5 apex ties across Beat 2" },
    { 1072, 1072, 2071, 0, 4070, 0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 9, 12, 48, 72, 1, 1, 3, 6, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_HYBRID, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2_4, "PT-07C", "NEW", "Deep chord pedal; 16th motor dodges Beat 2/4 snare" },
    { 1073, 1073, 2070, 3070, 4070, 940, GA_STYLE_POP, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 14, 11, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "AFE-07D", "E058", "Wide 1-1a dotted 16th emotional chorus pad" },
    { 2070, 1070, 0, 3070, 4070, 0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 4, 9, 48, 72, 2, 3, 3, 5, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-07F1", "NEW", "Lift damper cleanly before Beat-4 linear tom fill" },
    { 2071, 1072, 0, 3070, 4070, 0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 9, 4, 48, 72, 1, 2, 2, 5, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, GA_TEXTURE_DYAD_GROOVE, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-07F2", "NEW", "Zero Beat-4 attack for Drumeo linear fill" },
    { 3070, 1070, 0, 0, 4070, 0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 4, 9, 48, 72, 1, 1, 3, 6, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2_4, "PT-07DO", "NEW", "Full ballad chorus piano without drums" },
    { 4070, 1070, 2070, 3070, 0, 0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 4, 9, 48, 60, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-07N", "NEW", "Compact C3-C4 (48-60) 3+3+2 fallback" },

    /* --- GK-08 Pianosong Acoustic (Dual step: odd 14 = 10500u; Beat-4 Solo Fill ALLOWED!) --- */
    { 1080, 1080, 2080, 0, 4080, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 48, 43, 48, 72, 1, 1, 3, 6, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_CONTAINS_ROLL | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PT-08A", "NEW", "Deep concert pedal; 3& sustains across odd step 14" },
    { 1081, 1081, 2081, 0, 4080, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 42, 44, 48, 72, 1, 2, 2, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_WAVE_10TH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PT-08B", "NEW", "Deep Hisaishi 1-5-9-10 pedal; rests on odd step 14" },
    { 1082, 1082, 2081, 0, 4080, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 41, 40, 48, 72, 1, 1, 1, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_WAVE_10TH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PT-08C", "NEW", "Deep harp wave inside C3-C5 (>C5 starlight stripped)" },
    { 1083, 1083, 2080, 3080, 4080, 1379, GA_STYLE_PIANOSONG, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_PIANOSONG_FLOW, 51, 47, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_FLOW_WHITELIST_OK | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_HISAISHI_INNER_2ND, "AFE-08D", "E005", "Piano Flow official whitelist #1 (no-style/comp/0)" },
    { 1084, 1084, 2080, 3080, 4080, 1417, GA_STYLE_PIANOSONG, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_PIANOSONG_FLOW, 51, 48, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_FLOW_WHITELIST_OK | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_HISAISHI_INNER_2ND, "AFE-08E", "E285", "Piano Flow official whitelist #2 (airflow/comp/2)" },
    { 2080, 1080, 0, 3080, 4080, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 48, 51, 48, 72, 1, 1, 3, 6, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_STRIKE, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_HISAISHI_INNER_2ND, "PT-08F1", "NEW", "Bar-4 drum silence -> 4-note Sakamoto solo inside C3-C5" },
    { 2081, 1081, 0, 3080, 4080, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_GROUP_HEAD_HOOK, 42, 51, 48, 72, 1, 1, 2, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_STRIKE, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_WAVE_10TH, GA_SOLO_SWITCH_COMPANION, GA_ARCH_HISAISHI_INNER_2ND, "PT-08F2", "NEW", "Bar-4 drum silence -> 4-note Hisaishi solo inside C3-C5" },
    { 3080, 1080, 0, 0, 4080, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_PIANOSONG_FLOW, 51, 42, 48, 72, 1, 1, 2, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_WAVE_10TH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PT-08DO", "NEW", "Full drums-off solo acoustic piano self-phrasing" },
    { 4080, 1080, 2080, 3080, 0, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_PIANOSONG_FLOW, 51, 48, 48, 60, 3, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_NARROW_FALLBACK | GA_SPEC_FLOW_WHITELIST_OK | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_HISAISHI_INNER_2ND, "PT-08N", "NEW", "Strict C3-C4 (48-60) 3-PC Flow skeleton for PLANNED_UNKNOWN" },

    /* --- GK-09 Pianosong Cinematic Halftime (avoid Beat 3; Beat-4 Solo Fill ALLOWED!) --- */
    { 1090, 1090, 2090, 0, 4090, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 46, 48, 48, 72, 2, 3, 3, 6, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_CONTAINS_ROLL | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_ROLL_WASH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PT-09A", "NEW", "Deep cinematic pedal; 2& swells across Beat 3" },
    { 1091, 1091, 2091, 0, 4090, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 45, 41, 48, 72, 1, 1, 1, 6, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_BROKEN_ARP, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_DROP_2_4, "PT-09B", "NEW", "Deep Einaudi 3+3+2 pendulum; Beat 3 suspended breath" },
    { 1092, 1092, 2091, 0, 4090, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 42, 49, 48, 72, 2, 3, 3, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO | GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_WAVE_10TH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PT-09C", "NEW", "Deep Shinkai 10th + C3-C5 broken hybrid (>C5 stripped)" },
    { 1093, 1093, 2090, 3090, 4090, 1406, GA_STYLE_PIANOSONG, GA_ORIGIN_AFE_REUSE_BODY, GA_PATH_DIRECT_EXTERNAL, 46, 51, 48, 72, 2, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_FLOW_WHITELIST_OK | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "AFE-09D", "E304", "Wide 1-2&-4& cinematic push; zero Beat-3 avoid" },
    { 2090, 1090, 0, 3090, 4090, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 46, 51, 48, 72, 1, 1, 3, 6, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_HISAISHI_INNER_2ND, "PT-09F1", "NEW", "Bar-4 drum silence -> 4-note orchestral swell inside C3-C5" },
    { 2091, 1091, 0, 3090, 4090, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_GROUP_HEAD_HOOK, 45, 51, 48, 72, 1, 1, 2, 6, GA_LH_OCTAVE_EPIC, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_HYBRID, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-09F2", "NEW", "Bar-4 drum silence -> 4-note crescendo inside C3-C5" },
    { 3090, 1090, 0, 0, 4090, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_PIANOSONG_FLOW, 51, 46, 48, 72, 1, 3, 3, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO | GA_SPEC_CONTAINS_ROLL, 0, GA_TEXTURE_WAVE_10TH, GA_SOLO_SELF_SUFFICIENT, GA_ARCH_HISAISHI_INNER_2ND, "PT-09DO", "NEW", "Full drums-off cinematic piano phrasing" },
    { 4090, 1090, 2090, 3090, 0, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_PIANOSONG_FLOW, 51, 46, 48, 60, 3, 3, 3, 4, GA_LH_NONE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK | GA_SPEC_FLOW_WHITELIST_OK | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, GA_TEXTURE_BLOCK, GA_SOLO_SWITCH_COMPANION, GA_ARCH_DROP_2_4, "PT-09N", "NEW", "Strict C3-C4 (48-60) 3-PC Flow skeleton for PLANNED_UNKNOWN" }
};

/* ============================================================================
 * 8. READ-ONLY BOUNDED QUERY IMPLEMENTATIONS
 * ============================================================================ */

size_t ga_comp_pattern_count(uint8_t gk_index) {
    if (gk_index >= 10u) {
        return 0u;
    }
    return k_gk_buckets[gk_index].count;
}

const ga_comp_pattern_t *ga_comp_pattern_at(uint8_t gk_index, size_t ordinal) {
    if (gk_index >= 10u) {
        return NULL;
    }
    if (ordinal >= k_gk_buckets[gk_index].count) {
        return NULL;
    }
    return &k_gk_buckets[gk_index].items[ordinal];
}

const ga_comp_pattern_t *ga_comp_pattern_by_id(uint16_t pattern_id) {
    for (uint8_t gk = 0u; gk < 10u; ++gk) {
        for (size_t i = 0u; i < k_gk_buckets[gk].count; ++i) {
            if (k_gk_buckets[gk].items[i].pattern_id == pattern_id) {
                return &k_gk_buckets[gk].items[i];
            }
        }
    }
    return NULL;
}

size_t ga_comp_total_pattern_count(void) {
    size_t total = 0u;
    for (uint8_t gk = 0u; gk < 10u; ++gk) {
        total += k_gk_buckets[gk].count;
    }
    return total;
}

const ga_comp_voice_spec_t *ga_comp_voice_spec_by_id(uint16_t pattern_id) {
    const size_t n = sizeof(k_voice_specs) / sizeof(k_voice_specs[0]);
    for (size_t i = 0u; i < n; ++i) {
        if (k_voice_specs[i].pattern_id == pattern_id) {
            return &k_voice_specs[i];
        }
    }
    return NULL;
}

size_t ga_comp_voice_spec_count(void) {
    return sizeof(k_voice_specs) / sizeof(k_voice_specs[0]);
}

const ga_comp_voice_spec_t *ga_comp_voice_spec_at(size_t index) {
    const size_t n = sizeof(k_voice_specs) / sizeof(k_voice_specs[0]);
    if (index >= n) {
        return NULL;
    }
    return &k_voice_specs[index];
}

const ga_comp_gesture_t *ga_comp_gesture_for_event(uint16_t pattern_id, uint16_t event_index) {
    const ga_comp_pattern_t *p = ga_comp_pattern_by_id(pattern_id);
    return p && event_index < p->event_count ? &p->events[event_index].action : NULL;
}

size_t ga_comp_gesture_count(void) {
    size_t count = 0;
    for (uint8_t gk = 0; gk < 10; ++gk)
        for (size_t i = 0; i < k_gk_buckets[gk].count; ++i)
            count += k_gk_buckets[gk].items[i].event_count;
    return count;
}

const ga_comp_gesture_t *ga_comp_gesture_at(size_t index) {
    for (uint8_t gk = 0; gk < 10; ++gk) {
        for (size_t i = 0; i < k_gk_buckets[gk].count; ++i) {
            const ga_comp_pattern_t *p = &k_gk_buckets[gk].items[i];
            if (index < p->event_count) return &p->events[index].action;
            index -= p->event_count;
        }
    }
    return NULL;
}

size_t ga_comp_rodata_bytes_estimate(void) {
    size_t bytes = sizeof(k_gk_buckets) + sizeof(k_voice_specs);
    for (uint8_t gk = 0u; gk < 10u; ++gk) {
        bytes += k_gk_buckets[gk].count * sizeof(ga_comp_pattern_t);
        for (size_t i = 0u; i < k_gk_buckets[gk].count; ++i) {
            bytes += (size_t)k_gk_buckets[gk].items[i].event_count * sizeof(ga_comp_event_t);
        }
    }
    return bytes;
}

/* ============================================================================
 * 9. FULL-REPLACEMENT C17 COMP REALIZATION ENGINE
 *    Zero dynamic allocation, zero mutable global state (ESP32-S3 safe).
 * ============================================================================ */

static const uint16_t k_gk_avoid_masks[10] = {
    (uint16_t)((1u << 4) | (1u << 12)), /* GK-00 Lo-fi Boom Bap */
    (uint16_t)(1u << 8),                /* GK-01 Lo-fi Halftime */
    (uint16_t)((1u << 0) | (1u << 8)),  /* GK-02 Jazz 4-Feel */
    (uint16_t)((1u << 4) | (1u << 12)), /* GK-03 Jazz 2-Feel */
    (uint16_t)((1u << 4) | (1u << 12)), /* GK-04 R&B Neo-Soul */
    (uint16_t)(1u << 8),                /* GK-05 R&B Slow-Jam */
    (uint16_t)(1u << 14),               /* GK-06 Pop Straight Studio */
    (uint16_t)((1u << 4) | (1u << 12)), /* GK-07 Pop 16th Ballad */
    (uint16_t)(1u << 14),               /* GK-08 Pianosong Acoustic */
    (uint16_t)(1u << 8)                 /* GK-09 Pianosong Cinematic */
};

static const int8_t k_phrase_vel_arc[4] = { -4, 0, +6, +2 };

static const uint8_t k_style_default_vel[5] = {
    64u, /* GA_STYLE_LOFI */
    68u, /* GA_STYLE_JAZZ */
    70u, /* GA_STYLE_RNB */
    76u, /* GA_STYLE_POP */
    70u  /* GA_STYLE_PIANOSONG */
};

static int ga_iabs(int x) {
    return (x < 0) ? -x : x;
}

static uint8_t ga_clamp_vel(int v) {
    if (v < 28) return 28u;
    if (v > 118) return 118u;
    return (uint8_t)v;
}

static bool ga_pc_in_mask(uint16_t mask, uint8_t pc) {
    return ((mask >> (pc % 12u)) & 1u) != 0u;
}

static bool ga_is_dom_b9_chord(const ga_comp_chord_t *ch) {
    if (!ch || ch->third_pc == GA_COMP_NO_PC || ch->seventh_pc == GA_COMP_NO_PC) {
        return false;
    }
    uint8_t r = (uint8_t)(ch->root_pc % 12u);
    uint8_t t_rel = (uint8_t)((ch->third_pc + 12u - r) % 12u);
    uint8_t s_rel = (uint8_t)((ch->seventh_pc + 12u - r) % 12u);
    return (t_rel == 4u && s_rel == 10u && ga_pc_in_mask(ch->chord_pc_mask, (uint8_t)((r + 1u) % 12u)));
}

static bool ga_is_allowed_dom_root_b9(const ga_comp_chord_t *ch, uint8_t low_midi, uint8_t high_midi) {
    if (!ga_is_dom_b9_chord(ch)) {
        return false;
    }
    uint8_t r = (uint8_t)(ch->root_pc % 12u);
    return ((low_midi % 12u) == r) && ((high_midi % 12u) == (uint8_t)((r + 1u) % 12u));
}

/* A moving LH tone must leave both RH phases clear, including their
 * releases under pedal. Intentional dominant b9 above the *written* bass
 * is handled separately when the solver states the chord. */
static bool ga_lh_interval_clash(int a, int b) {
    const int gap = ga_iabs(a - b);
    return gap == 1 || gap == 13 || gap == 25;
}

static bool ga_is_b9_over_bass_for_chord(const ga_comp_chord_t *ch, uint8_t midi, uint8_t actual_bass_midi) {
    if (actual_bass_midi == 0u || midi <= actual_bass_midi) {
        return false;
    }
    int diff = (int)midi - (int)actual_bass_midi;
    if (diff != 13 && diff != 25) {
        return false;
    }
    if (ga_is_allowed_dom_root_b9(ch, actual_bass_midi, midi)) {
        return false;
    }
    return true;
}

void ga_comp_state_init(ga_comp_state_t *st) {
    if (!st) {
        return;
    }
    memset(st, 0, sizeof(*st));
    st->next_group_id = 1u;
}

ga_comp_voicing_arch_t ga_comp_resolve_arch(uint8_t gk_index, uint16_t pattern_id) {
    const ga_comp_voice_spec_t *spec = ga_comp_voice_spec_by_id(pattern_id);
    if (spec) return (ga_comp_voicing_arch_t)spec->voicing_arch;
    /* A standalone ending has no score. */
    if (gk_index == 8u) return GA_ARCH_HISAISHI_INNER_2ND;
    if (gk_index >= 6u) return GA_ARCH_DROP_2_4;
    return gk_index >= 4u ? GA_ARCH_DROP_3 : GA_ARCH_DROP_2;
}

/* Classify AFE canonical texture ID (0..49) into semantic family for cross-GK fallback */
typedef enum {
    GA_FAM_BLOCK   = 0,
    GA_FAM_ROLL    = 1,
    GA_FAM_ARP     = 2,
    GA_FAM_WASH    = 3,
    GA_FAM_ANSWER  = 4
} ga_tex_family_t;

static ga_tex_family_t ga_classify_afe_tex(uint16_t afe_tex_id) {
    switch (afe_tex_id) {
        case 21u: case 29u: case 39u: case 48u:
            return GA_FAM_ROLL;
        case 5u: case 6u: case 16u: case 18u: case 19u: case 27u:
        case 32u: case 35u: case 40u: case 41u: case 42u: case 45u: case 49u:
            return GA_FAM_ARP;
        case 13u: case 14u: case 15u: case 23u: case 25u: case 26u: case 30u: case 46u: case 47u:
            return GA_FAM_WASH;
        case 2u: case 3u: case 17u: case 24u: case 28u: case 33u: case 34u: case 43u: case 44u:
            return GA_FAM_ANSWER;
        default:
            return GA_FAM_BLOCK;
    }
}

/* A role owns its base draw. A fill owns its turnaround. During solo
 * bars the written policy, not the absence of a drummer, chooses the score.
 * The pitch solver independently enforces the register for every route. */
uint16_t ga_comp_bar_pattern(uint16_t base_id, uint8_t bar_use, uint8_t narrow_mode) {
    const ga_comp_voice_spec_t *spec = ga_comp_voice_spec_by_id(base_id);
    if (!spec) return 0u;
    switch (bar_use) {
        case GA_DRUM_FILL:
            return spec->fill_companion_id ? spec->fill_companion_id : base_id;
        case GA_DRUMS_OFF:
            switch (spec->solo_policy) {
                case GA_SOLO_SELF_SUFFICIENT: return base_id;
                case GA_SOLO_SWITCH_COMPANION: return spec->drums_off_id;
                default: return 0u;
            }
        case GA_REGULAR:
            return narrow_mode && spec->narrow_variant_id ? spec->narrow_variant_id : base_id;
        default: return 0u;
    }
}

static uint16_t ga_map_afe_base(uint8_t gk_index, uint16_t afe_tex_id, uint8_t lofi_role,
                                uint8_t require_flow_whitelist) {
    if (gk_index >= 10u) return 0u;
    const size_t n = ga_comp_pattern_count(gk_index);
    uint16_t chosen = 0u;

    /* A requested Lo-fi role takes precedence within its dedicated path. */
    if (!require_flow_whitelist && (afe_tex_id == 52u || lofi_role != GA_LOFI_ROLE_ANY) && gk_index <= 1u) {
        uint8_t target_role = (lofi_role != GA_LOFI_ROLE_ANY) ? lofi_role : GA_LOFI_ROLE_SUPPORT;
        for (size_t i = 0u; i < n; ++i) {
            const ga_comp_pattern_t *p = ga_comp_pattern_at(gk_index, i);
            const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
            if (p->bar_use == GA_REGULAR && s && !(s->spec_flags & GA_SPEC_NARROW_FALLBACK)) {
                if (s->lofi_role == target_role) {
                    chosen = p->pattern_id;
                    break;
                }
            }
        }
        if (chosen != 0u) {
            return chosen;
        }
    }

    /* Flow restricts the candidates without swallowing named requests.
     * An exact primary outranks an alias. For equal bindings prefer the
     * original AFE body, then its authored weight, independent of row order. */
    const bool named = afe_tex_id < 53u && afe_tex_id != 50u;
    if (named || require_flow_whitelist) {
        unsigned best = 0u, weight = 0u;
        for (size_t i = 0u; i < n; ++i) {
            const ga_comp_pattern_t *p = ga_comp_pattern_at(gk_index, i);
            if (p->bar_use != GA_REGULAR) continue;
            const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
            if (!s || (s->spec_flags & GA_SPEC_NARROW_FALLBACK) ||
                (require_flow_whitelist && !(s->spec_flags & GA_SPEC_FLOW_WHITELIST_OK))) continue;
            const unsigned match = named && s->primary_tex_id == afe_tex_id ? 3u :
                                   named && s->secondary_tex_id == afe_tex_id ? 2u :
                                   require_flow_whitelist ? 1u : 0u;
            if (!match) continue;
            const unsigned rank = 2u * match + (s->origin == GA_ORIGIN_AFE_REUSE_BODY);
            if (rank > best || (rank == best && p->weight_x10 > weight)) {
                chosen = p->pattern_id;
                best = rank;
                weight = p->weight_x10;
            }
        }
        if (chosen) return chosen;
        if (require_flow_whitelist) return 1083u; /* Official cross-GK Flow cell E005. */
    }

    /* Priority 4: Semantic family fallback inside this GK for any named texture 0..49 */
    if (afe_tex_id < 50u) {
        ga_tex_family_t fam = ga_classify_afe_tex(afe_tex_id);
        for (size_t i = 0u; i < n; ++i) {
            const ga_comp_pattern_t *p = ga_comp_pattern_at(gk_index, i);
            const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
            if (!s || p->bar_use != GA_REGULAR || (s->spec_flags & GA_SPEC_NARROW_FALLBACK)) {
                continue;
            }
            if (fam == GA_FAM_ROLL && (s->spec_flags & GA_SPEC_CONTAINS_ROLL) != 0u) {
                chosen = p->pattern_id;
                break;
            }
            if (fam == GA_FAM_ARP && (s->texture_family == GA_TEXTURE_BROKEN_ARP ||
                                      s->texture_family == GA_TEXTURE_WAVE_10TH)) {
                chosen = p->pattern_id;
                break;
            }
            if (fam == GA_FAM_WASH && p->density == 0u) {
                chosen = p->pattern_id;
                break;
            }
            if (fam == GA_FAM_ANSWER && (s->texture_family == GA_TEXTURE_DYAD_GROOVE || p->density == 2u)) {
                chosen = p->pattern_id;
                break;
            }
        }
        if (chosen != 0u) {
            return chosen;
        }
    }

    /* Priority 5: Default GK primary pattern (1000 + gk * 10) */
    chosen = (uint16_t)(1000u + (uint16_t)gk_index * 10u);
    return chosen;
}

uint16_t ga_comp_map_afe_texture(uint8_t gk_index, uint16_t afe_tex_id, uint8_t lofi_role,
                                 uint8_t bar_use, uint8_t narrow_mode, uint8_t require_flow_whitelist) {
    const uint16_t base = ga_map_afe_base(gk_index, afe_tex_id, lofi_role, require_flow_whitelist);
    return ga_comp_bar_pattern(base, bar_use, narrow_mode);
}

/* Clip the whole voicing window before choosing pitches or a Lead-aware texture. */
static void ga_comp_effective_register(const ga_comp_window_req_t *req, uint8_t *lo, uint8_t *hi) {
    uint8_t lower = req->reg_lo < 48u ? 48u : req->reg_lo;
    uint8_t upper = (req->reg_hi == 0u || req->reg_hi > 72u) ? 72u : req->reg_hi;
    if (req->lead_floor_midi != 0u && req->lead_floor_midi <= upper) {
        upper = (uint8_t)(req->lead_floor_midi - 1u);
    }
    if (req->pianosong_unknown_lead && upper > 60u) upper = 60u;
    if (req->gk_index <= 1u && lower < 50u && upper >= 62u) {
        lower = 50u; /* Lo-fi foundation D3 when at least one octave fits */
    }
    *lo = lower;
    *hi = upper;
}

static bool ga_base_eligible(const ga_comp_window_req_t *req, const ga_comp_pattern_t *p) {
    if (p->bar_use != GA_REGULAR || (req->drum_row && !(p->row_mask & req->drum_row))) return false;
    const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
    if (!s || (s->spec_flags & GA_SPEC_NARROW_FALLBACK) ||
        (req->exclude_straight_bossa && (s->spec_flags & GA_SPEC_STRAIGHT_ONLY))) return false;
    if (req->lofi_role == GA_LOFI_ROLE_ANY) return true;
    /* The primary roll shares the support pool in seeded arrangements.
     * Its canonical AFE binding remains available to explicitly named requests. */
    const uint8_t role = (s->spec_flags & GA_SPEC_PRIMARY_ROLL) ? GA_LOFI_ROLE_SUPPORT : s->lofi_role;
    return role == req->lofi_role;
}

uint16_t ga_comp_base_pattern(const ga_comp_window_req_t *req, const ga_comp_state_t *st) {
    if (!req || req->gk_index >= 10u) return 0u;
    if (req->pattern_id) {
        return ga_comp_pattern_by_id(req->pattern_id) ? req->pattern_id : 0u;
    }
    /* Keep the section base across successive fills and solo bars. */
    if (st && st->active_group_root_id && req->bar_use != GA_REGULAR) {
        const ga_comp_pattern_t *root = ga_comp_pattern_by_id(st->active_group_root_id);
        if (root && root->gk_index == req->gk_index) return root->pattern_id;
    }
    if (req->preferred_afe_tex_id < 53u || req->require_flow_whitelist || req->pianosong_unknown_lead) {
        return ga_map_afe_base(req->gk_index, req->preferred_afe_tex_id, req->lofi_role,
                               req->require_flow_whitelist);
    }

    /* A named Lo-Fi role has its own weights. Density and the simple bit
     * only affect the local grip after this theme is chosen. */
    const bool role_pool = req->lofi_role != GA_LOFI_ROLE_ANY;
    const bool simple_mode = (req->density_hint & GA_DENSITY_SIMPLE_FLAG) != 0u;
    const uint8_t eff_density = (uint8_t)(req->density_hint & 0x7Fu);
    const size_t n = ga_comp_pattern_count(req->gk_index);
    uint8_t min_dens = 255u;
    bool has_low_mid = false;
    bool has_mid_high = false;
    for (size_t i = 0u; !role_pool && i < n; ++i) {
        const ga_comp_pattern_t *p = ga_comp_pattern_at(req->gk_index, i);
        if (!ga_base_eligible(req, p)) continue;
        if (p->density < min_dens) {
            min_dens = p->density;
        }
        if (p->density <= 1u) {
            has_low_mid = true;
        }
        if (p->density >= 1u) {
            has_mid_high = true;
        }
    }

    uint16_t candidates[16];
    uint32_t weights[16];
    size_t cand_n = 0u;
    uint32_t total_w = 0u;

    for (size_t i = 0u; i < n && cand_n < 16u; ++i) {
        const ga_comp_pattern_t *p = ga_comp_pattern_at(req->gk_index, i);
        if (!ga_base_eligible(req, p)) continue;
        uint32_t w = (uint32_t)p->weight_x10;
        if (!role_pool) {
            /* Simple arrangements choose the lightest tier. Otherwise avoid
             * a busy opening or a sparse climax when alternatives exist. */
            if (simple_mode) {
                if (p->density > min_dens) continue;
            } else if ((eff_density == 0u && has_low_mid && p->density >= 2u) ||
                       (eff_density >= 2u && has_mid_high && p->density == 0u)) continue;
            const int d_diff = ga_iabs((int)p->density - (int)eff_density);
            if (d_diff == 0) w *= 4u;
            else if (d_diff >= 2) w = (w / 4u) + 1u;
        }
        candidates[cand_n] = p->pattern_id;
        weights[cand_n] = w;
        total_w += w;
        cand_n++;
    }

    if (!total_w) return 0u;
    const uint32_t draw = (req->seed * 2654435761u) % total_w;
    /* Lo-Fi has always assigned the first candidate the highest interval. */
    const uint32_t pick = role_pool ? total_w - 1u - draw : draw;
    uint32_t acc = 0u;
    for (size_t i = 0u; i < cand_n; ++i) {
        acc += weights[i];
        if (pick < acc) return candidates[i];
    }
    return 0u;
}

typedef struct { uint16_t base, resolved; } ga_window_selection_t;

static ga_window_selection_t ga_select_window(const ga_comp_window_req_t *req, const ga_comp_state_t *st) {
    if (!req || req->gk_index >= 10u || req->bar_use > GA_DRUMS_OFF) return (ga_window_selection_t){0};
    if (req->pattern_resolved) {
        const ga_comp_pattern_t *p = ga_comp_pattern_by_id(req->pattern_id);
        if (!p || p->gk_index != req->gk_index) return (ga_window_selection_t){0};
        return (ga_window_selection_t){p->pattern_id, p->pattern_id};
    }
    const uint16_t base = ga_comp_base_pattern(req, st);
    uint8_t reg_lo, reg_hi;
    if (req->lead_floor_midi != 0u && req->bar_use == GA_REGULAR) {
        ga_comp_effective_register(req, &reg_lo, &reg_hi);
    } else {
        /* Keep the host's original routing for unscored Lead and fill/drums-off companions.
         * Their pitches still respect the effective register in ga_comp_solve_voicing. */
        reg_lo = req->reg_lo == 0u ? 48u : req->reg_lo;
        reg_hi = (req->reg_hi > 72u || req->reg_hi == 0u) ? 72u : req->reg_hi;
    }
    uint8_t narrow_mode = (req->pianosong_unknown_lead != 0u ||
                           (reg_hi >= reg_lo && (uint8_t)(reg_hi - reg_lo) <= 14u)) ? 1u : 0u;

    return (ga_window_selection_t){base, ga_comp_bar_pattern(base, req->bar_use, narrow_mode)};
}

uint16_t ga_comp_select_pattern(const ga_comp_window_req_t *req, const ga_comp_state_t *st) {
    return ga_select_window(req, st).resolved;
}

/* Berklee Harmonic Priority score for a pitch class in Phase 1 or Phase 2 */
static int ga_berklee_pc_score(const ga_comp_chord_t *ch, uint8_t pc, int phase) {
    uint8_t rel = (uint8_t)((pc + 12u - (ch->root_pc % 12u)) % 12u);
    bool is_slash = (ch->bass_pc % 12u) != (ch->root_pc % 12u);
    bool has_7th = (ch->seventh_pc != GA_COMP_NO_PC);
    bool has_color = (ch->color_pc_mask != 0u);
    bool is_triad = (!has_7th && !has_color);

    if (ch->third_pc != GA_COMP_NO_PC && pc == (ch->third_pc % 12u)) {
        return 88;
    }
    if (ch->third_pc == GA_COMP_NO_PC && (rel == 2u || rel == 5u)) {
        return 88; /* sus2 / sus4 guide tone */
    }
    bool is_dom = (ch->third_pc != GA_COMP_NO_PC &&
                   ((ch->third_pc + 12u - (ch->root_pc % 12u)) % 12u) == 4u &&
                   has_7th && ((ch->seventh_pc + 12u - (ch->root_pc % 12u)) % 12u) == 10u);
    if ((rel == 6u || rel == 8u || (is_dom && (rel == 1u || rel == 3u))) &&
        ga_pc_in_mask(ch->chord_pc_mask, pc)) {
        return 82; /* altered 5th (b5 / #5) or dominant altered 9th (b9 / #9) */
    }
    if (has_7th && pc == (ch->seventh_pc % 12u)) {
        return 84;
    }
    if (!has_7th && rel == 9u && ga_pc_in_mask(ch->chord_pc_mask, pc)) {
        return 70; /* 6th chord identity */
    }
    if (ga_pc_in_mask(ch->color_pc_mask, pc)) {
        /* A 13th distinguishes a written 13 from a 9. Keep the slash
         * root, required inner line and alterations ahead of this choice. */
        if (rel == 9u && has_7th) return 200;
        return (phase == 2) ? 82 : 58;
    }
    if (pc == (ch->root_pc % 12u)) {
        if (is_slash) return 76; /* Slash-chord upper triad identity! */
        return is_triad ? 34 : 12;
    }
    if (rel == 7u) {
        return is_triad ? 76 : 10;
    }
    return 15;
}

/* Written b5/#5, b9/#9, #11 and b13. A minor third is a guide, not a #9. */
static uint16_t ga_altered_mask(const ga_comp_chord_t *ch) {
    unsigned root = ch->root_pc;
    return ch->chord_pc_mask &
        ((1u << ((root+1u)%12u)) | (1u << ((root+6u)%12u)) | (1u << ((root+8u)%12u)) |
         (ch->color_pc_mask & (1u << ((root+3u)%12u))));
}

/* A 13(#11) needs two colours, just like a 7(#9,b13). A sixth is a guide. */
static uint16_t ga_defining_tensions(const ga_comp_chord_t *ch) {
    uint16_t thirteenth = ch->seventh_pc < 12u ? (1u << ((ch->root_pc + 9u) % 12u)) : 0u;
    return ga_altered_mask(ch) | (thirteenth & ch->color_pc_mask);
}

static uint16_t ga_grip_mask(const uint8_t *voices, unsigned n) {
    uint16_t mask = 0;
    for (unsigned i = 0; i < n; ++i) mask |= 1u << (voices[i] % 12u);
    return mask;
}

typedef struct {
    const ga_comp_chord_t  *ch;
    const ga_comp_state_t  *prev_st;
    const uint8_t          *phase1_midis;
    uint8_t                 phase1_count;
    ga_comp_voicing_arch_t  arch;
    int                     phase;
    bool                    require_distinct_pcs;
    uint32_t                bass_avoid_keys;
    bool                    has_playable_third;
    bool                    has_playable_seventh;
    uint8_t                 playable_distinct_pcs;
    int                     target_center;
} ga_voicing_eval_ctx_t;

static int ga_score_voicing_combo(
    const ga_voicing_eval_ctx_t *ctx,
    const uint8_t *v,
    uint8_t n
) {
    if (n == 0u || n > 4u) {
        return -1000000;
    }
    uint8_t span = (uint8_t)(v[n - 1u] - v[0]);
    if (span > 14u || (n >= 3u && span < 7u)) {
        return -1000000;
    }

    uint16_t pc_seen = 0u;
    uint8_t distinct_pcs = 0u;
    bool has_third = false;
    bool has_seventh = false;
    bool has_color = false;
    bool has_b5 = false;
    int berklee_sum = 0;
    uint8_t root_pc_m = (uint8_t)(ctx->ch->root_pc % 12u);
    bool chord_needs_b5 = ga_pc_in_mask(ctx->ch->chord_pc_mask, (uint8_t)((root_pc_m + 6u) % 12u)) &&
                          !ga_pc_in_mask(ctx->ch->chord_pc_mask, (uint8_t)((root_pc_m + 7u) % 12u));

    for (uint8_t i = 0u; i < n; ++i) {
        uint8_t pc = (uint8_t)(v[i] % 12u);
        uint16_t bit = (uint16_t)(1u << pc);
        if ((pc_seen & bit) == 0u) {
            pc_seen |= bit;
            distinct_pcs++;
            berklee_sum += ga_berklee_pc_score(ctx->ch, pc, ctx->phase);
        } else {
            if (ctx->require_distinct_pcs || n <= 3u) {
                return -1000000;
            }
            /* Octave doubling on 4-voice voicing only allowed if >= 12st apart */
            bool ok_oct = false;
            for (uint8_t j = 0u; j < i; ++j) {
                if ((v[j] % 12u) == pc && ((int)v[i] - (int)v[j]) >= 12) {
                    ok_oct = true;
                }
            }
            if (!ok_oct) {
                return -1000000;
            }
        }
        if (pc == ga_comp_third_or_sus(ctx->ch)) {
            has_third = true;
        }
        if (ga_pc_in_mask(ga_comp_guide_mask(ctx->ch), pc) && pc != ga_comp_third_or_sus(ctx->ch)) {
            has_seventh = true;
        }
        if (ga_pc_in_mask(ctx->ch->color_pc_mask, pc)) {
            has_color = true;
        }
        if (pc == (uint8_t)((root_pc_m + 6u) % 12u)) {
            has_b5 = true;
        }
    }

    /* Require max distinct PCs when chord actually provides >= n distinct PCs */
    if (n == 4u && ctx->playable_distinct_pcs >= 4u && distinct_pcs < 4u) {
        return -1000000;
    }

    /* Hard Berklee 3rd preservation whenever >= 2 voices and 3rd is playable */
    if (n >= 2u && ctx->has_playable_third && !has_third) {
        return -1000000;
    }
    /* Preserve diminished 5th on dim7 / m7b5 so it never degenerates into plain minor 7th */
    if (n >= 3u && chord_needs_b5 && !has_b5) {
        berklee_sum -= 140;
    }

    /* Hard AFE Anti-Muddy & Anti-b9 interval guards */
    bool has_inner_m2_sparkle = false;
    for (uint8_t i = 0u; i + 1u < n; ++i) {
        uint8_t gap = (uint8_t)(v[i + 1u] - v[i]);
        if (gap == 1u) {
            return -1000000;
        } else if (gap == 2u) {
            if (v[i] < 50u) {
                return -1000000;
            }
            has_inner_m2_sparkle = true;
        }
    }
    for (uint8_t i = 0u; i < n; ++i) {
        for (uint8_t j = (uint8_t)(i + 1u); j < n; ++j) {
            uint8_t diff = (uint8_t)(v[j] - v[i]);
            if ((diff == 13u || diff == 25u) && !ga_is_allowed_dom_root_b9(ctx->ch, v[i], v[j])) {
                return -1000000;
            }
        }
    }
    /* Prevent Phase-2 replies from clashing against sustained/pedaled Phase-1 voices */
    if (ctx->phase == 2 && ctx->phase1_midis != NULL && ctx->phase1_count > 0u) {
        for (uint8_t i = 0u; i < n; ++i) {
            for (uint8_t k = 0u; k < ctx->phase1_count; ++k) {
                uint8_t lo = (v[i] < ctx->phase1_midis[k]) ? v[i] : ctx->phase1_midis[k];
                uint8_t hi = (v[i] > ctx->phase1_midis[k]) ? v[i] : ctx->phase1_midis[k];
                uint8_t diff = (uint8_t)(hi - lo);
                if (diff > 14u || diff == 1u || (diff == 2u && lo < 50u)) {
                    return -1000000;
                }
                if ((diff == 13u || diff == 25u) && !ga_is_allowed_dom_root_b9(ctx->ch, lo, hi)) {
                    return -1000000;
                }
            }
        }
    }

    int score = berklee_sum;
    /* Prefer an actual inner line within the legal grips. Never add a
       pitch to the chord or relax the guide-shell and collision guards. */
    if (ctx->ch->guide && n >= 2u) {
        const int pc = (root_pc_m + (ctx->ch->guide & 15u)) % 12;
        const int delta = (ctx->ch->guide & 16u) ? 1 : 0;
        for (uint8_t i = 0; i < n; ++i) {
            if (v[i] % 12 != pc) continue;
            score += 210;
            if (ctx->prev_st) {
                for (uint8_t j = 0; j < ctx->prev_st->prev_count; ++j) {
                    if (ctx->prev_st->prev_midis[j] == v[i] + delta) score += 320;
                }
            }
            break;
        }
    }
    for (uint8_t i = 0; i < n; ++i) {
        if (v[i] >= 48 && v[i] <= 72 && (ctx->bass_avoid_keys & (1u << (v[i] - 48))) &&
            !ga_is_allowed_dom_root_b9(ctx->ch, v[i] - 13, v[i])) score -= 1500;
    }
    /* Keep declared altered tensions in the available fingers after the guide shell. */
    uint16_t alterations = pc_seen & ga_altered_mask(ctx->ch);
    const uint16_t attack = ga_grip_mask(ctx->phase1_midis, ctx->phase1_count);
    for (uint16_t bitset = alterations; bitset; bitset &= bitset-1u) score += 540;
    for (uint16_t fresh = alterations & ~attack; fresh; fresh &= fresh-1u) score += 120;
    if (n >= 3 && ctx->ch->root_pc != ctx->ch->bass_pc && !(pc_seen & (1u << root_pc_m))) score -= 200;

    if (n >= 2u && ctx->has_playable_seventh && !has_seventh) return -1000000;

    if (ctx->phase == 2 && has_color) score += 45;

    /* Architecture-specific voicing geometry */
    int centroid_sum = 0;
    for (uint8_t i = 0u; i < n; ++i) {
        centroid_sum += (int)v[i];
    }
    int centroid = centroid_sum / (int)n;

    const int tgt_c = (ctx->target_center > 0) ? ctx->target_center : 61;
    if (ctx->arch == GA_ARCH_DROP_2) {
        if (span >= 7u) score += 28;
        score -= ga_iabs(centroid - tgt_c) * 2;
    } else if (ctx->arch == GA_ARCH_DROP_3) {
        if (span >= 10u) score += 30;
        if (n >= 3u) {
            uint8_t low_gap = (uint8_t)(v[1] - v[0]);
            if (low_gap >= 5u && low_gap <= 9u) {
                score += 26;
            }
        }
        score -= ga_iabs(centroid - (tgt_c - 1)) * 2;
    } else if (ctx->arch == GA_ARCH_DROP_2_4) {
        if (span >= 10u) score += 30;
        if (n >= 3u && ((int)v[1] - (int)v[0]) >= 5 && ((int)v[2] - (int)v[1]) >= 4) {
            score += 22;
        }
        score -= ga_iabs(centroid - (tgt_c - 1)) * 2;
    } else { /* GA_ARCH_HISAISHI_INNER_2ND */
        if (has_inner_m2_sparkle) {
            score += 38;
        }
        if (span >= 7u) score += 22;
        score -= ga_iabs(centroid - tgt_c) * 2;
    }

    /* Cross-window smooth voice leading against previous chord */
    if (ctx->prev_st && ctx->prev_st->prev_count > 0u) {
        const uint8_t pn = ctx->prev_st->prev_count;
        const uint8_t *pm = ctx->prev_st->prev_midis;
        int vl_cost = 0;
        int common_tones = 0;
        for (uint8_t i = 0u; i < n; ++i) {
            int best_d = 99;
            for (uint8_t j = 0u; j < pn; ++j) {
                int d = ga_iabs((int)v[i] - (int)pm[j]);
                if (d < best_d) best_d = d;
            }
            vl_cost += best_d;
            if (best_d == 0) {
                common_tones++;
            }
        }
        score -= vl_cost * 4;
        score += common_tones * 16;

        int top_d = ga_iabs((int)v[n - 1u] - (int)pm[pn - 1u]);
        if (top_d <= 2) score += 22;
        else if (top_d <= 4) score += 10;
        else if (top_d > 7) score -= (top_d - 7) * 14;

        /* Anti-parallel-5th / parallel-octave penalty on outer voices */
        if (n >= 2u && pn >= 2u) {
            int d_bot = (int)v[0] - (int)pm[0];
            int d_top = (int)v[n - 1u] - (int)pm[pn - 1u];
            int cur_outer = ((int)v[n - 1u] - (int)v[0]) % 12;
            int prv_outer = ((int)pm[pn - 1u] - (int)pm[0]) % 12;
            if (d_bot != 0 && d_bot == d_top && (cur_outer == 0 || cur_outer == 7) && cur_outer == prv_outer) {
                score -= 28;
            }
        }
    }

    return score;
}

static uint8_t ga_search_best_voicing(
    const uint8_t *cands,
    uint8_t cand_n,
    uint8_t target_n,
    const ga_voicing_eval_ctx_t *ctx,
    uint8_t out_v[4]
) {
    if (cand_n == 0u || target_n == 0u) {
        return 0u;
    }
    if (target_n > 4u) target_n = 4u;
    if (target_n > cand_n) target_n = cand_n;

    int best_score = -1000000;
    bool found = false;
    uint8_t best_v[4] = { 0u, 0u, 0u, 0u };

    if (target_n == 1u) {
        for (uint8_t a = 0u; a < cand_n; ++a) {
            uint8_t v[1] = { cands[a] };
            int sc = ga_score_voicing_combo(ctx, v, 1u);
            if (sc > best_score) {
                best_score = sc;
                best_v[0] = v[0];
                found = true;
            }
        }
    } else if (target_n == 2u) {
        for (uint8_t a = 0u; a < cand_n; ++a) {
            for (uint8_t b = (uint8_t)(a + 1u); b < cand_n; ++b) {
                uint8_t v[2] = { cands[a], cands[b] };
                int sc = ga_score_voicing_combo(ctx, v, 2u);
                if (sc > best_score) {
                    best_score = sc;
                    best_v[0] = v[0]; best_v[1] = v[1];
                    found = true;
                }
            }
        }
    } else if (target_n == 3u) {
        for (uint8_t a = 0u; a < cand_n; ++a) {
            for (uint8_t b = (uint8_t)(a + 1u); b < cand_n; ++b) {
                for (uint8_t c = (uint8_t)(b + 1u); c < cand_n; ++c) {
                    uint8_t v[3] = { cands[a], cands[b], cands[c] };
                    int sc = ga_score_voicing_combo(ctx, v, 3u);
                    if (sc > best_score) {
                        best_score = sc;
                        best_v[0] = v[0]; best_v[1] = v[1]; best_v[2] = v[2];
                        found = true;
                    }
                }
            }
        }
    } else { /* target_n == 4u */
        for (uint8_t a = 0u; a < cand_n; ++a) {
            for (uint8_t b = (uint8_t)(a + 1u); b < cand_n; ++b) {
                for (uint8_t c = (uint8_t)(b + 1u); c < cand_n; ++c) {
                    for (uint8_t d = (uint8_t)(c + 1u); d < cand_n; ++d) {
                        uint8_t v[4] = { cands[a], cands[b], cands[c], cands[d] };
                        int sc = ga_score_voicing_combo(ctx, v, 4u);
                        if (sc > best_score) {
                            best_score = sc;
                            best_v[0] = v[0]; best_v[1] = v[1];
                            best_v[2] = v[2]; best_v[3] = v[3];
                            found = true;
                        }
                    }
                }
            }
        }
    }

    if (!found) {
        return 0u;
    }
    for (uint8_t i = 0u; i < target_n; ++i) {
        out_v[i] = best_v[i];
    }
    return target_n;
}

static uint8_t ga_collect_candidates(
    const ga_comp_chord_t *ch,
    uint8_t eff_lo,
    uint8_t eff_hi,
    uint8_t actual_bass_midi,
    uint32_t bass_avoid_keys,
    bool exclude_slash_bass,
    uint8_t out_cands[32],
    bool *out_has_third,
    bool *out_has_seventh,
    uint8_t *out_distinct_pcs
) {
    uint8_t n = 0u;
    uint16_t pc_mask_seen = 0u;
    uint8_t distinct = 0u;
    bool has_3 = false;
    bool has_7 = false;
    bool is_slash = (ch->bass_pc % 12u) != (ch->root_pc % 12u);

    const uint16_t guides = ga_comp_guide_mask(ch);
    for (uint8_t m = eff_lo; m <= eff_hi && n < 32u; ++m) {
        uint8_t pc = (uint8_t)(m % 12u);
        if (!ga_pc_in_mask(ch->chord_pc_mask, pc) || ga_pc_in_mask(ch->avoid_pc_mask, pc)) {
            continue;
        }
        uint8_t interval = (pc + 12u - ch->root_pc) % 12u;
        if (m < 52u && interval >= 1u && interval <= 3u && ga_pc_in_mask(ch->color_pc_mask, pc)) continue;
        if (exclude_slash_bass && is_slash && pc == (ch->bass_pc % 12u) &&
            !ga_pc_in_mask(ga_comp_guide_mask(ch), pc)) {
            continue;
        }
        if (!ga_pc_in_mask(guides, pc) && m >= 48 && m <= 72 && (bass_avoid_keys & (1u << (m-48))) &&
            !ga_is_allowed_dom_root_b9(ch, (uint8_t)(m-13), m)) continue;
        if (actual_bass_midi > 0u) {
            if (m < (uint8_t)(actual_bass_midi + 4u)) {
                continue;
            }
            /* Only reject b9 against chord-tone bass notes (not transient Beat-4 chromatic approaches),
             * and never discard the chord's defining 3rd/sus guide tone due to a passing bass note. */
            bool bass_is_chord_tone = ga_pc_in_mask(ch->chord_pc_mask, (uint8_t)(actual_bass_midi % 12u)) ||
                                      ((actual_bass_midi % 12u) == (ch->bass_pc % 12u));
            if (bass_is_chord_tone && ga_is_b9_over_bass_for_chord(ch, m, actual_bass_midi)) {
                continue;
            }
            /* Also protect against b9 over the chord's primary written bass PC when maxBass is a higher fifth/walk note */
            uint8_t bpc = (uint8_t)(ch->bass_pc % 12u);
            if (!ga_pc_in_mask(guides, pc) && pc == (uint8_t)((bpc + 1u) % 12u) && pc != (ch->root_pc % 12u) &&
                !(ga_is_dom_b9_chord(ch) && bpc == (ch->root_pc % 12u))) {
                continue;
            }
        }
        out_cands[n++] = m;
        if (((pc_mask_seen >> pc) & 1u) == 0u) {
            pc_mask_seen |= (uint16_t)(1u << pc);
            distinct++;
        }
        if (pc == ga_comp_third_or_sus(ch)) {
            has_3 = true;
        }
        if (ga_pc_in_mask(guides, pc) && pc != ga_comp_third_or_sus(ch)) {
            has_7 = true;
        }
    }

    if (out_has_third) *out_has_third = has_3;
    if (out_has_seventh) *out_has_seventh = has_7;
    if (out_distinct_pcs) *out_distinct_pcs = distinct;
    return n;
}

int ga_comp_solve_voicing(
    const ga_comp_window_req_t *req,
    ga_comp_voicing_arch_t arch,
    const ga_comp_state_t *prev_st,
    ga_comp_voicing_result_t *out
) {
    if (!req || !out) {
        return -1;
    }
    memset(out, 0, sizeof(*out));
    out->arch = (uint8_t)arch;
    out->transition_lead_midi = GA_COMP_NO_MIDI;

    /* 1. Resolve effective register window (NEVER clamp individual pitches!) */
    uint8_t eff_lo, eff_hi;
    ga_comp_effective_register(req, &eff_lo, &eff_hi);

    out->eff_lo = eff_lo;
    out->eff_hi = eff_hi;

    if (eff_lo > eff_hi || req->chord.chord_pc_mask == 0u) {
        out->fallback_level = GA_FALLBACK_REST;
        return 0;
    }

    /* 2. Collect strictly valid chord-tone MIDI candidates inside [eff_lo, eff_hi].
     * Whenever there is no external Bass track (actual_bass_midi == 0 && allow_lh_inner != 0),
     * anchor the piano's own LH bass on written bass_pc (root for root-position, slash bass for slash chords)
     * in C2..B2 (36..47), strictly below eff_lo so RH stays clean, root-anchored, and clash-free. */
    bool is_slash = (req->chord.bass_pc % 12u) != (req->chord.root_pc % 12u);
    uint8_t actual_bass = req->actual_bass_midi;
    if (req->bass_at)
        actual_bass = req->bass_at(req->bass_ctx, (uint32_t)req->song_bar * GA_COMP_UNITS_PER_BAR + req->bar_offset_units);
    ga_comp_lh_pool_t *lh = &out->lh_pool;
    lh->owner = actual_bass ? GA_BASS_EXTERNAL : req->allow_lh_inner ? GA_BASS_SOLO : GA_BASS_OMITTED;
    if (lh->owner == GA_BASS_SOLO) lh->anchor = 36u + req->chord.bass_pc % 12u;
    const uint8_t bass_floor = actual_bass ? actual_bass : lh->anchor;

    uint8_t cands[32];
    bool has_3 = false, has_7 = false;
    uint8_t distinct_pcs = 0u;
    uint8_t cand_n = ga_collect_candidates(
        &req->chord, eff_lo, eff_hi, bass_floor, req->bass_avoid_keys, true,
        cands, &has_3, &has_7, &distinct_pcs
    );
    if (cand_n == 0u && is_slash) {
        /* Ultra-narrow fallback if excluding slash bass left zero chord tones */
        cand_n = ga_collect_candidates(
            &req->chord, eff_lo, eff_hi, bass_floor, req->bass_avoid_keys, false,
            cands, &has_3, &has_7, &distinct_pcs
        );
    }
    if (cand_n == 0u) {
        out->fallback_level = GA_FALLBACK_REST;
        return 0;
    }

    /* 3. Determine desired attack voice count */
    uint8_t target_n = (req->max_voices > 0u && req->max_voices <= 4u) ? req->max_voices : 3u;
    if (req->pianosong_unknown_lead != 0u && target_n > 3u) {
        target_n = 3u;
    }
    const uint8_t orig_target_n = target_n;
    if (target_n > distinct_pcs && distinct_pcs >= 1u && (req->pianosong_unknown_lead != 0u || target_n <= 3u)) {
        target_n = distinct_pcs;
    }

    const uint8_t eff_d = (uint8_t)(req->density_hint & 0x7Fu);
    int target_c = (eff_d == 0u) ? 59 : (eff_d >= 2u ? (req->phrase_bar_pos >= 2u ? 64 : 63) : 61);
    if (eff_hi <= 60u) {
        target_c = 55;
    }

    ga_voicing_eval_ctx_t ctx = {0};
    ctx.ch = &req->chord;
    ctx.bass_avoid_keys = req->bass_avoid_keys;
    ctx.prev_st = prev_st;
    ctx.phase1_midis = NULL;
    ctx.phase1_count = 0u;
    ctx.arch = arch;
    ctx.phase = 1;
    ctx.require_distinct_pcs = (req->pianosong_unknown_lead != 0u);
    ctx.has_playable_third = has_3;
    ctx.has_playable_seventh = has_7;
    ctx.playable_distinct_pcs = distinct_pcs;
    ctx.target_center = target_c;

    /* Search target_n, cascading cleanly down (4 -> 3 -> 2 -> 1) if window is too tight */
    uint8_t solved_n = 0u;
    for (uint8_t try_n = target_n; try_n >= 1u; --try_n) {
        solved_n = ga_search_best_voicing(cands, cand_n, try_n, &ctx, out->phase1_midis);
        if (solved_n > 0u) {
            break;
        }
    }
    if (solved_n == 0u) {
        out->fallback_level = GA_FALLBACK_REST;
        return 0;
    }
    out->phase1_count = solved_n;
    if (solved_n < orig_target_n) {
        out->fallback_level = GA_FALLBACK_REDUCED_VOICES;
    } else if ((uint8_t)(eff_hi - eff_lo) <= 14u || req->pianosong_unknown_lead != 0u) {
        out->fallback_level = GA_FALLBACK_NARROW;
    } else {
        out->fallback_level = GA_FALLBACK_NONE;
    }

    /* Phase 2 can change color while retaining the same guide tones. */
    ctx.phase = 2;
    ctx.phase1_midis = out->phase1_midis;
    ctx.phase1_count = solved_n;
    uint8_t p2_target = (solved_n > 3u) ? 3u : solved_n;
    uint8_t p2_n = ga_search_best_voicing(cands, cand_n, p2_target, &ctx, out->phase2_midis);
    if (p2_n > 0u) {
        out->phase2_count = p2_n;
    } else {
        memcpy(out->phase2_midis, out->phase1_midis, solved_n);
        out->phase2_count = solved_n;
    }

    /* The LH inventory is independent of the RH grip. Keep it sorted and
     * bounded. An occupied pitch is tested at the actual finger's onset. */
    if (lh->owner != GA_BASS_OMITTED) {
        const bool external = lh->owner == GA_BASS_EXTERNAL;
        /* reg_lo is the RH floor. An independent LH may use the lower
         * part of the middle register, always above the entire Bass line. */
        const unsigned lo = external ? 41u : lh->anchor + 3u;
        const unsigned hi = eff_hi < 60u ? eff_hi : 60u;
        for (unsigned m = lo; m <= hi && lh->count < GA_ARRAY_LEN(lh->midis); ++m) {
            const uint8_t pc = m % 12u;
            if (!ga_pc_in_mask(req->chord.chord_pc_mask, pc) ||
                ga_pc_in_mask(req->chord.avoid_pc_mask, pc) ||
                ga_is_b9_over_bass_for_chord(&req->chord, m, bass_floor)) continue;
            if (external && (m < req->lh_wave_floor || m < actual_bass + 5u ||
                pc == actual_bass % 12u || pc == req->chord.bass_pc ||
                (m >= 48u && (req->bass_avoid_keys & (1u << (m - 48u)))))) continue;
            if (m < 52u && ga_pc_in_mask(req->chord.color_pc_mask, pc)) continue;
            /* A finger released under sustain can ring into either RH phase. */
            bool adjacent = false;
            for (unsigned j = 0; j < solved_n; ++j)
                if (ga_lh_interval_clash(m, out->phase1_midis[j])) adjacent = true;
            for (unsigned j = 0; j < out->phase2_count; ++j)
                if (ga_lh_interval_clash(m, out->phase2_midis[j])) adjacent = true;
            if (adjacent) continue;
            lh->midis[lh->count++] = (uint8_t)m;
        }
    }

    /* 6. Option A: Harmony-Aware Transition Solver into req->next_chord */
    if (req->has_next_chord != 0u && req->next_chord.chord_pc_mask != 0u) {
        /* Preview where next_chord's Phase-1 voicing lands from current Phase-1 */
        ga_comp_state_t tmp_st;
        ga_comp_state_init(&tmp_st);
        memcpy(tmp_st.prev_midis, out->phase1_midis, out->phase1_count);
        tmp_st.prev_count = out->phase1_count;

        uint8_t next_cands[32];
        bool nh3 = false, nh7 = false;
        uint8_t ndist = 0u;
        uint8_t next_cn = ga_collect_candidates(
            &req->next_chord, eff_lo, eff_hi, 0u, 0u, true,
            next_cands, &nh3, &nh7, &ndist
        );
        uint8_t next_v[4] = { 0u, 0u, 0u, 0u };
        uint8_t next_n = 0u;
        if (next_cn > 0u) {
            ga_voicing_eval_ctx_t nctx = {0};
            nctx.ch = &req->next_chord;
            nctx.prev_st = &tmp_st;
            nctx.phase1_midis = NULL;
            nctx.phase1_count = 0u;
            nctx.arch = arch;
            nctx.phase = 1;
            nctx.require_distinct_pcs = (req->pianosong_unknown_lead != 0u);
            nctx.has_playable_third = nh3;
            nctx.has_playable_seventh = nh7;
            nctx.playable_distinct_pcs = ndist;
            nctx.target_center = target_c;
            uint8_t nt = (out->phase1_count <= ndist) ? out->phase1_count : ndist;
            if (nt == 0u) nt = 1u;
            for (uint8_t try_n = nt; try_n >= 1u; --try_n) {
                next_n = ga_search_best_voicing(next_cands, next_cn, try_n, &nctx, next_v);
                if (next_n > 0u) break;
            }
        }

        if (next_n > 0u) {
            /* Pick single Option A transition_lead_midi strictly <= 2st to next_v (else -1 breath!) */
            int best_lead = GA_COMP_NO_MIDI;
            int best_lead_sc = -10000;
            for (uint8_t i = 0u; i < out->phase1_count; ++i) {
                uint8_t m = out->phase1_midis[i];
                int min_step = 99;
                bool resolves_to_guide = false;
                for (uint8_t j = 0u; j < next_n; ++j) {
                    int d = ga_iabs((int)m - (int)next_v[j]);
                    if (d < min_step) {
                        min_step = d;
                        uint8_t npc = (uint8_t)(next_v[j] % 12u);
                        resolves_to_guide =
                            (req->next_chord.third_pc != GA_COMP_NO_PC && npc == (req->next_chord.third_pc % 12u)) ||
                            (req->next_chord.seventh_pc != GA_COMP_NO_PC && npc == (req->next_chord.seventh_pc % 12u)) ||
                            (j == (uint8_t)(next_n - 1u));
                    }
                }
                if (min_step <= 2) {
                    /* Prefer 1st/2st stepwise pull into next guide tone over static 0st */
                    int sc = (min_step == 1 ? 44 : (min_step == 2 ? 36 : 24));
                    if (resolves_to_guide) sc += 18;
                    /* Keep the lowest finger available when it leads better,
                     * but let an equally smooth upper voice sing the answer. */
                    if (i > 0u) sc += 10;
                    if (sc > best_lead_sc) {
                        best_lead_sc = sc;
                        best_lead = (int)m;
                    }
                }
            }
            out->transition_lead_midi = (int16_t)best_lead;

            /* Pick up to 2..3 current chord tones voice-leading cleanly into next_v */
            uint8_t t_n = (out->phase1_count >= 2u) ? 2u : out->phase1_count;
            int best_t_sc = -100000;
            uint8_t best_t[3] = { 0u, 0u, 0u };
            if (t_n == 2u) {
                for (uint8_t a = 0u; a < out->phase1_count; ++a) {
                    for (uint8_t b = (uint8_t)(a + 1u); b < out->phase1_count; ++b) {
                        uint8_t gap = (uint8_t)(out->phase1_midis[b] - out->phase1_midis[a]);
                        if ((out->phase1_midis[a] % 12u) == (out->phase1_midis[b] % 12u)) continue;
                        uint16_t pcs = (1u << (out->phase1_midis[a] % 12u)) | (1u << (out->phase1_midis[b] % 12u));
                        uint16_t guides = ga_comp_guide_mask(&req->chord);
                        if ((pcs & guides) != guides) continue;
                        if (gap == 2u && out->phase1_midis[a] < 50u) continue;
                        if (gap > 12u) continue;
                        int da = 99, db = 99;
                        for (uint8_t j = 0u; j < next_n; ++j) {
                            int d1 = ga_iabs((int)out->phase1_midis[a] - (int)next_v[j]);
                            int d2 = ga_iabs((int)out->phase1_midis[b] - (int)next_v[j]);
                            if (d1 < da) da = d1;
                            if (d2 < db) db = d2;
                        }
                        if (da <= 2 && db <= 2) {
                            int sc = 100 - (da + db) * 10 + (int)out->phase1_midis[b];
                            if (sc > best_t_sc) {
                                best_t_sc = sc;
                                best_t[0] = out->phase1_midis[a];
                                best_t[1] = out->phase1_midis[b];
                            }
                        }
                    }
                }
                if (best_t_sc > -100000) {
                    out->transition_midis[0] = best_t[0];
                    out->transition_midis[1] = best_t[1];
                    out->transition_count = 2u;
                }
            }
        }
    }

    return 0;
}

/* Thin a solved block without dropping its identity. Preserve pitch order for rolls. */
static void ga_reduce_grip(const ga_comp_chord_t *ch, const uint8_t *voices,
                           uint8_t count, uint8_t wanted, bool first_attack, uint16_t heard, uint8_t result[4]) {
    const uint16_t shell = ga_comp_guide_mask(ch);
    uint16_t guides = shell;
    const uint16_t present = ga_grip_mask(voices, count);
    const uint16_t tensions = ga_defining_tensions(ch);
    const uint16_t fresh = present & ~heard & ~shell & (tensions | ch->color_pc_mask);
    /* On arrival play the descending fifth with the third. Subsequent
       dyads restore the 3/7 shell. Keep the same voice cap and register. */
    if (first_attack && wanted == 2 && count > 2 && ch->root_pc != ch->bass_pc) {
        /* Express the upper chord without adding fingers: the inversion
         * bass is already sounding, and later dyads can answer with 3/7. */
        guides &= ~(1u << ch->bass_pc);
        if (ga_comp_third_or_sus(ch) != ch->bass_pc && ga_comp_third_or_sus(ch) < 12u)
            guides = 1u << ga_comp_third_or_sus(ch);
        guides |= 1u << ch->root_pc;
    } else if (first_attack && wanted == 2 && count > 2 && ch->guide == (16u | 7u)) {
        uint16_t pair = (1u << ((ch->root_pc + 7u) % 12u));
        uint8_t third = ga_comp_third_or_sus(ch);
        if (third < 12) pair |= 1u << third;
        if (third < 12 && (present & pair) == pair) guides = pair;
    } else if (!first_attack && wanted == 2 && fresh && (heard & shell) == shell && (shell & (shell-1u))) {
        /* Once the shell has sounded, move one finger to a new colour.
         * Keep whichever guide allows the smaller step. */
        int best = 128;
        for (unsigned i = 0; i < count; ++i) {
            uint16_t bit = 1u << (voices[i] % 12u);
            if (!(shell & bit)) continue;
            for (unsigned j = 0; j < count; ++j) {
                uint16_t tone = 1u << (voices[j] % 12u);
                int distance = ga_iabs(voices[j] - voices[i]);
                if (!(fresh & tone) || distance >= best) continue;
                guides = (shell & ~bit) | tone;
                best = distance;
            }
        }
    }
    uint8_t keep = 0, used = 0;
    const uint16_t order[] = {guides, fresh & tensions, tensions};
    for (unsigned pass = 0; pass < GA_ARRAY_LEN(order) && used < wanted; ++pass) {
        uint16_t priority = order[pass];
        for (uint8_t i = 0; i < count && used < wanted; ++i) {
            uint16_t bit = 1u << (voices[i] % 12u);
            if ((priority & bit) && !(keep & (1u << i))) {
                keep |= 1u << i;
                priority &= ~bit;
                ++used;
            }
        }
    }
    for (uint8_t i = count; i > 0 && used < wanted; --i) {
        uint8_t bit = 1u << (i - 1);
        if (!(keep & bit)) { keep |= bit; ++used; }
    }
    used = 0;
    for (uint8_t i = 0; i < count; ++i)
        if (keep & (1u << i)) result[used++] = voices[i];
}

/* Check whether a candidate crushed-grace pitch is safe against target block & ringing notes */
static bool ga_is_grace_safe(
    uint8_t grace_midi,
    const ga_comp_window_req_t *req,
    const ga_comp_voicing_result_t *v,
    const uint8_t *target_midis,
    uint8_t target_n,
    const ga_comp_note_out_t *emitted,
    size_t emitted_n,
    uint16_t start_units
) {
    if (grace_midi >= 48 && grace_midi <= 72 && (req->bass_avoid_keys & (1u << (grace_midi-48))) &&
        !ga_is_allowed_dom_root_b9(&req->chord, (uint8_t)(grace_midi-13), grace_midi)) return false;
    if (grace_midi < v->eff_lo || grace_midi > v->eff_hi ||
        ga_pc_in_mask(req->chord.avoid_pc_mask, grace_midi % 12u)) return false;
    const uint8_t interval = (grace_midi % 12u + 12u - req->chord.root_pc) % 12u;
    if (grace_midi < 52u && interval >= 1 && interval <= 3 &&
        ga_pc_in_mask(req->chord.color_pc_mask, grace_midi % 12u)) return false;
    for (uint8_t k = 0; k < v->phase1_count; ++k)
        if (ga_iabs((int)grace_midi - v->phase1_midis[k]) == 1 || ga_iabs((int)grace_midi - v->phase1_midis[k]) > 14) return false;
    for (uint8_t k = 0; k < v->phase2_count; ++k)
        if (ga_iabs((int)grace_midi - v->phase2_midis[k]) == 1 || ga_iabs((int)grace_midi - v->phase2_midis[k]) > 14) return false;
    bool is_slash = (req->chord.bass_pc % 12u) != (req->chord.root_pc % 12u);
    if (is_slash && (grace_midi % 12u) == (req->chord.bass_pc % 12u)) return false;
    uint8_t bass_ref = (req->actual_bass_midi > 0u)
        ? req->actual_bass_midi
        : v->lh_pool.anchor;
    if (bass_ref > 0u) {
        if (grace_midi < (uint8_t)(bass_ref + 4u)) return false;
        if (ga_is_b9_over_bass_for_chord(&req->chord, grace_midi, bass_ref)) return false;
    }
    for (uint8_t i = 0u; i < target_n; ++i) {
        if (target_midis[i] == grace_midi) return false;
        uint8_t lo = (grace_midi < target_midis[i]) ? grace_midi : target_midis[i];
        uint8_t hi = (grace_midi > target_midis[i]) ? grace_midi : target_midis[i];
        uint8_t gap = (uint8_t)(hi - lo);
        if (gap == 1u) return false;
        if (gap == 2u && lo < 50u) return false;
        if ((gap == 13u || gap == 25u) && !ga_is_allowed_dom_root_b9(&req->chord, lo, hi)) return false;
    }
    /* Guard against currently ringing Comp notes at start_units */
    for (size_t i = 0u; i < emitted_n; ++i) {
        if (emitted[i].start_units <= start_units &&
            (uint32_t)emitted[i].start_units + (uint32_t)emitted[i].dur_units > (uint32_t)start_units) {
            uint8_t lo = (grace_midi < emitted[i].midi) ? grace_midi : emitted[i].midi;
            uint8_t hi = (grace_midi > emitted[i].midi) ? grace_midi : emitted[i].midi;
            uint8_t gap = (uint8_t)(hi - lo);
            if (gap == 1u) return false;
            if (gap == 2u && lo < 50u) return false;
            if ((gap == 13u || gap == 25u) && !ga_is_allowed_dom_root_b9(&req->chord, lo, hi)) return false;
        }
    }
    return true;
}

static int ga_pick_diatonic_grace(
    uint8_t anchor_midi,
    const ga_comp_window_req_t *req,
    const ga_comp_voicing_result_t *v,
    const uint8_t *target_midis,
    uint8_t target_n,
    const ga_comp_note_out_t *emitted,
    size_t emitted_n,
    uint16_t start_units
) {
    /* Strictly in-chord crushed grace (lower 2nd, then lower 3rd) — never an H44 avoid or out-of-chord tone */
    for (uint8_t step = 2u; step <= 4u; ++step) {
        if (anchor_midi >= step) {
            uint8_t g = (uint8_t)(anchor_midi - step);
            if (ga_pc_in_mask(req->chord.chord_pc_mask, (uint8_t)(g % 12u)) &&
                ga_is_grace_safe(g, req, v, target_midis, target_n, emitted, emitted_n, start_units)) {
                return (int)g;
            }
        }
    }
    return GA_COMP_NO_MIDI;
}

static void ga_push_note(
    ga_comp_note_out_t *buf,
    size_t cap,
    size_t *written,
    size_t *total,
    const ga_comp_note_out_t *note
) {
    (*total)++;
    if (buf && *written < cap) {
        buf[(*written)++] = *note;
    }
}

static uint8_t ga_scale_event_vel(uint8_t raw_vel, uint8_t style, uint8_t phrase_bar_pos) {
    int base = (raw_vel >= 120u) ? (int)k_style_default_vel[style % 5u] : (int)raw_vel;
    int arc = (int)k_phrase_vel_arc[phrase_bar_pos & 3u];
    return ga_clamp_vel(base + arc);
}

/* The host writes its melody after freezing Comp. Distribute the written
 * accent across the grip instead of repeatedly projecting its soprano.
 * Keep the rhythmic peaks of the score, including syncopated arrivals.
 * R&B, Pop and PianoSong already thin weak repeats in comp_phrase.h. */
static int ga_backing_touch(uint8_t groove, unsigned phase, bool first, bool same,
                            uint8_t finger, uint8_t voices) {
    const bool top = finger + 1u == voices;
    if (groove <= 1u) {
        if (first) return top ? 4 : 2;
        const int echo = phase >= 10500u ? 5 : (groove == 0u ? 2 : 1);
        return (top ? -1 : 0) + (same ? -echo : 1);
    }
    if (groove <= 3u) {
        /* Keep the four-feel player's long offbeat accent. A brush reply
         * and a backbeat re-strike can sit below it. */
        const bool backbeat = phase == 3000u || phase == 9000u;
        int accent = same && (groove == 3u || backbeat) ? -3 : 0;
        return accent + (top ? (first ? 2 : 0) : -1);
    }
    if (groove <= 5u) {
        /* Neo-soul / Slow-jam: let inner voices carry arrivals without lifting
         * repeated/thinned weak-beat replies above the original score dynamics. */
        if (first) return top ? 2 : (finger == 0u ? -2 : -1);
        return top ? -1 : (finger == 0u ? -3 : -2);
    }
    if (groove <= 7u) {
        /* Preserve the eighth-note pulse, easing only a repeated chord
         * coincident with the backbeat. */
        int accent = same && (phase == 3000u || phase == 9000u) ? -2 : 0;
        return accent + (top ? (first ? 3 : 1) : -1);
    }
    /* The written piano figure carries its own dynamics (e.g. 3+3+2). */
    return top ? (first ? 3 : 0) : (finger == 0u ? -2 : -1);
}

/* A held key and a written rest across beat three have different meanings.
 * Revoice only the part of a cut sustain that still belongs to the original
 * gesture. A halftime backbeat moves this quiet shell to 3&, never to 3.
 * Keep Jazz space and drum fills intact. A piano fill may use this pickup
 * before its solo begins on beat four. */
static int ga_split_hold(const ga_comp_window_req_t *req, const ga_comp_pattern_t *pat,
                         uint32_t split, ga_comp_event_t *response) {
    const bool piano_fill = req->bar_use == GA_DRUM_FILL && req->gk_index >= 8u;
    if (req->bar_offset_units != 6000u || (req->bar_use != GA_REGULAR && !piano_fill) ||
        req->gk_index == 2u || req->gk_index == 3u) return -1;
    const uint32_t delay = (k_gk_avoid_masks[req->gk_index] & (1u << 8)) ? 1500u : 0u;
    uint32_t first = req->window_dur_units;
    int held = -1;
    for (uint16_t i = 0u; i < pat->event_count; ++i) {
        const ga_comp_event_t *e = &pat->events[i];
        if (e->at_units >= split) {
            if (e->at_units - split < first) first = e->at_units - split;
            break;
        }
        if ((uint32_t)e->at_units + e->dur_units > split + delay) held = i;
    }
    /* Never crowd a written response with another attack one sixteenth before it. */
    if (held < 0 || first <= 1500u || first < delay + 1500u) return -1;
    const ga_comp_event_t *source = &pat->events[held];
    uint32_t stop = (uint32_t)source->at_units + source->dur_units - split;
    if (stop > first - 120u) stop = first - 120u;
    if (stop < delay + 600u) return -1;
    *response = (ga_comp_event_t){ .at_units = (uint16_t)(split + delay),
                                   .dur_units = (uint16_t)(stop - delay), .velocity = 54u,
                                   .action = { GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, GA_STEP_GRIP, 2, 0, 0 } };
    return held;
}

/* A grip is an event result, not a second voicing pool. Only horizontal
 * gestures address individual members of the first phase across a bar. */
typedef struct {
    uint8_t midi[4], n, gap, flags;
} ga_rh_step_t;

typedef struct { uint16_t heard; bool second; uint8_t middle, arp; } ga_rh_phrase_t;

static void ga_advance_phrase(ga_rh_phrase_t *phrase, const ga_rh_step_t *rh, const ga_comp_gesture_t *g) {
    phrase->heard |= ga_grip_mask(rh->midi, rh->n);
    phrase->middle += g->step_role == GA_STEP_MIDDLE;
    phrase->arp = g->gesture == GA_GEST_ARP_UP && rh->n == 1 ? rh->midi[0] : 0;
    if (rh->n >= 2) phrase->second = true;
}

static bool ga_key_clash(int a, int b) {
    return a == b || ga_lh_interval_clash(a, b) || (ga_iabs(a - b) == 2 && (a < 50 || b < 50));
}

/* Resolve the score's bass, fifth, expansion and return in one place.
 * External bass owns all low attacks. A wave can move above it using the
 * full-window floor and exclusion set, even if the drummer is silent. */
static int ga_realize_lh_step(const ga_comp_lh_pool_t *pool, uint8_t role,
                              bool wave, int prev, uint16_t choices, const ga_rh_step_t *rh,
                              const ga_comp_note_out_t *notes, size_t count, unsigned start) {
    const bool solo = pool->owner == GA_BASS_SOLO;
    if (solo && (role == GA_STEP_BASS_ANCHOR || !prev)) return pool->anchor;
    if (!wave || !pool->count) return GA_COMP_NO_MIDI;

    int offset;
    switch (role) {
        case GA_STEP_BASS_ANCHOR: offset = 0; break;
        case GA_STEP_FIFTH:       offset = 7; break;
        case GA_STEP_OCTAVE:      offset = 12; break;
        case GA_STEP_NINTH:       offset = 14; break;
        case GA_STEP_UPPER_9_10:  offset = 16; break;
        case GA_STEP_RETURN:      offset = 7; break;
        default: return GA_COMP_NO_MIDI;
    }
    const int bottom = pool->midis[0], top = pool->midis[pool->count-1u];
    const int target = solo ? pool->anchor + offset : bottom + ((top-bottom)*offset + 8)/16;
    int best = GA_COMP_NO_MIDI, cost = 1000;
    for (uint8_t i = 0; i < pool->count; ++i) {
        if (!(choices & (1u << i))) continue;
        const int m = pool->midis[i];
        bool busy = false;
        for (unsigned j = 0; j < rh->n; ++j) {
            if (ga_key_clash(m, rh->midi[j])) busy = true;
        }
        for (size_t j = 0; j < count && !busy; ++j) {
            const ga_comp_note_out_t *held = notes + j;
            if (held->start_units + held->dur_units > start && ga_key_clash(m, held->midi)) busy = true;
        }
        if (busy) continue;
        int d = ga_iabs(m - target);
        if (m == prev) continue;
        if (prev && (role == GA_STEP_RETURN ? m > prev : role != GA_STEP_BASS_ANCHOR && m < prev))
            d += 8;
        if (d < cost) { cost = d; best = m; }
    }
    return best;
}

/* A solo pianist can reinforce the written opening anchor. Keep the second
 * finger below both RH grips, even if the pedal carries it into a reply.
 * The solved LH pool already excludes avoids and cross-register clashes. */
static int ga_lh_anchor_partner(const ga_comp_window_req_t *req, const ga_comp_voice_spec_t *spec,
                                const ga_comp_voicing_result_t *v, unsigned right_fingers) {
    const ga_comp_lh_pool_t *lh = &v->lh_pool;
    const bool octave = spec->lh_mode == GA_LH_OCTAVE_EPIC;
    if ((!octave && spec->lh_mode != GA_LH_SHELL_GUIDE) || lh->owner != GA_BASS_SOLO ||
        req->chord.root_pc != req->chord.bass_pc || right_fingers + 2u > spec->peak_held_keys ||
        (req->density_hint & GA_DENSITY_SIMPLE_FLAG) || req->window_dur_units <= 2u * GA_COMP_UNITS_PER_BEAT ||
        v->eff_hi - v->eff_lo <= 14) return GA_COMP_NO_MIDI;
    for (unsigned j = lh->count; j; --j) {
        const unsigned m = lh->midis[j - 1u], gap = m - lh->anchor;
        if (gap > 12u || m + 3u > v->phase1_midis[0] || m + 3u > v->phase2_midis[0]) continue;
        if (octave) {
            if (gap == 12u) return (int)m;
        } else {
            /* Prefer a wide seventh. Keep close thirds out of the low bass. */
            if (m % 12u == req->chord.seventh_pc ||
                (m >= 45u && gap <= 4u && m % 12u == req->chord.third_pc)) return (int)m;
        }
    }
    return GA_COMP_NO_MIDI;
}

static uint8_t ga_wrist_gap(const ga_comp_window_req_t *req, unsigned phase, unsigned gate, bool first) {
    bool strong = first || gate >= 2800u || phase % 6000u == 0u;
    if (req->gk_index >= 8u) return strong ? (req->chord.is_final_chord ? 14u : 12u) : 8u;
    if (req->gk_index == 5u || req->gk_index == 7u || req->gk_index <= 1u) return strong ? 11u : 0u;
    if (first && gate >= 2200u) return req->gk_index == 4u ? 10u : req->gk_index == 6u ? 9u : 8u;
    return 0u;
}

/* An invalid step never turns into a chord. The full score is validated
 * independently of window clipping by the C catalog test. */
static bool ga_realize_rh_step(const ga_comp_window_req_t *req, const ga_comp_voicing_result_t *v,
                                const ga_comp_gesture_t *g, ga_rh_phrase_t phrase, bool transition,
                                bool thin, uint8_t compact, ga_rh_step_t *out) {
    const bool phase2 = phrase.second;
    const uint8_t *pool = phase2 ? v->phase2_midis : v->phase1_midis;
    uint8_t n = phase2 ? v->phase2_count : v->phase1_count;
    const uint8_t cap = req->max_voices ? req->max_voices : 4u;
    if (!g->voice_count || !g->step_role || g->hand > GA_HAND_LH_ONLY) return false;
    if (g->hand == GA_HAND_LH_ONLY && !compact) return g->gesture == GA_GEST_LH_10TH_STEP;
    uint8_t want = g->voice_count;
    const bool closing = g->gesture == GA_GEST_SOLO_TURNAROUND;
    const bool compress = !closing && compact > want;
    if (compress) {
        want = compact;
    } else switch (g->gesture) {
        case GA_GEST_TOP_VOICE_ONLY:
        case GA_GEST_INNER_THUMB:
        case GA_GEST_ARP_UP:
        case GA_GEST_ALBERTI:
        case GA_GEST_ROLL_DOWN:
        case GA_GEST_SOLO_TURNAROUND: {
            uint8_t idx;
            const uint8_t last = v->phase1_count - 1u;
            /* In a BOTH step, role addresses the LH, gesture the RH. */
            switch (g->gesture == GA_GEST_INNER_THUMB ? GA_STEP_MIDDLE : g->step_role) {
                case GA_STEP_LOW: idx = 0; break;
                case GA_STEP_MIDDLE:
                    /* A four-tone altered pool has two inner voices. Alternate
                     * them horizontally, keeping each written finger single. */
                    idx = last == 3u ? 1u + (phrase.middle & 1u) : v->phase1_count / 2u;
                    break;
                case GA_STEP_HIGH: idx = last; break;
                case GA_STEP_RESOLVE: idx = v->phase1_count > 3u ? last : 0u; break;
                default: return false;
            }
            /* In a two-key register MIDDLE and HIGH share a key. Keep
             * successive arpeggio fingers moving between the two voices. */
            if (g->gesture == GA_GEST_ARP_UP && last == 1u && v->phase1_midis[idx] == phrase.arp)
                idx ^= 1u;
            out->midi[0] = v->phase1_midis[idx];
            if (transition && (g->gesture == GA_GEST_TOP_VOICE_ONLY || g->step_role == GA_STEP_RESOLVE)) {
                if (v->transition_lead_midi >= 0) {
                    out->midi[0] = (uint8_t)v->transition_lead_midi;
                    out->flags = GA_NOTE_TRANSITION;
                } else if (!closing) return true;
            } else if (transition && closing && g->step_role == GA_STEP_HIGH &&
                       out->midi[0] == v->transition_lead_midi) {
                out->midi[0] = v->phase2_midis[v->phase2_count-1u];
            }
            out->n = 1;
            return true;
        }
        case GA_GEST_UPPER_DYAD:
            if (transition && v->transition_count >= 2u) {
                pool = v->transition_midis;
                n = v->transition_count;
                out->flags = GA_NOTE_TRANSITION;
            }
            break;
        case GA_GEST_FULL_BLOCK:
        case GA_GEST_ROLL_UP:
        case GA_GEST_QUARTAL_CLUSTER:
        case GA_GEST_CRUSHED_GRACE: break;
        default: return false;
    }
    if (want > n) want = n;
    if (want > cap) want = cap;
    if (thin && want > 2u) want = 2u;
    out->n = want;
    out->gap = g->finger_gap_ms;
    if (!compress && want == 2u && (g->step_role == GA_STEP_LOW_PAIR || g->step_role == GA_STEP_HIGH_PAIR)) {
        memcpy(out->midi, pool + (g->step_role == GA_STEP_LOW_PAIR ? 0u : n - 2u), 2u);
    } else {
        /* A three-finger reply may need the other alteration from the
         * four-tone arrival. Both pools have passed the sounding-key guards. */
        const uint16_t pending = ga_defining_tensions(&req->chord) & ~phrase.heard;
        if (phase2 && !out->flags && (pending & ga_grip_mask(v->phase1_midis, v->phase1_count)) &&
            !(pending & ga_grip_mask(pool, n))) {
            pool = v->phase1_midis;
            n = v->phase1_count;
        }
        ga_reduce_grip(&req->chord, pool, n, want, !phase2, phrase.heard, out->midi);
    }
    return true;
}

static bool ga_light_reply(const ga_comp_gesture_t *g, bool repeated, bool sparse) {
    return repeated && !(g->flags & GA_GEST_ACCENT) && (sparse || (g->flags & GA_GEST_LIGHT_REPLY));
}

/* In a clipped phrase several fingers may all pick the same guide.
 * Count actual pitch classes through the same step interpreter, excluding
 * the independent turnaround. Full windows never rewrite a gesture. */
typedef struct { int index; uint8_t fingers; } ga_arrival_t;

static ga_arrival_t ga_short_arrival(const ga_comp_pattern_t *pat, unsigned begin, unsigned end,
                                const ga_comp_window_req_t *req, const ga_comp_voicing_result_t *v,
                                int resumed, const ga_comp_event_t *response, bool repeated, bool sparse) {
    const ga_arrival_t unchanged = {-1, 0};
    if (req->attack_once || end - begin > 2u * GA_COMP_UNITS_PER_BEAT) return unchanged;
    uint16_t required = ga_comp_guide_mask(&req->chord) | ga_altered_mask(&req->chord);
    if (req->chord.root_pc != req->chord.bass_pc) required |= 1u << req->chord.root_pc;
    required &= ga_grip_mask(v->phase1_midis, v->phase1_count);
    ga_rh_phrase_t phrase = {0};
    int first_left = -1, first_right = -1;
    for (unsigned i = 0; i < pat->event_count; ++i) {
        const ga_comp_event_t *e = (int)i == resumed ? response : &pat->events[i];
        if (e->at_units < begin || e->at_units + 120u > end ||
            e->action.gesture == GA_GEST_SOLO_TURNAROUND) continue;
        if (e->action.hand == GA_HAND_LH_ONLY) {
            if (first_left < 0) first_left = (int)i;
            continue;
        }
        if (first_right < 0) first_right = (int)i;
        const bool transition = req->has_next_chord && end-begin >= 3000u && end-e->at_units <= 2250u;
        ga_rh_step_t rh = {0};
        if (!ga_realize_rh_step(req, v, &e->action, phrase, transition,
                                ga_light_reply(&e->action, phrase.second && repeated, sparse), 0, &rh)) return unchanged;
        ga_advance_phrase(&phrase, &rh, &e->action);
    }
    if ((phrase.heard & required) == required && (phrase.heard & (phrase.heard-1u))) return unchanged;
    /* Only a clipped window with no surviving right-hand step places a
     * shell on the LH attack. A full arch never acquires extra fingers. */
    const uint8_t width = (ga_altered_mask(&req->chord) || req->chord.root_pc != req->chord.bass_pc)
        ? v->phase1_count : 2u;
    return (ga_arrival_t){first_right >= 0 ? first_right : first_left, width};
}

/* Work back from the written RH entry through a run of LH fingers. Each
 * step reserves room above it for the rest of the ascent. With only two
 * usable keys a turn is preferable to striking the handoff key twice. */
static uint16_t ga_arp_approach(const ga_comp_pattern_t *pat, unsigned i, unsigned end, int prev,
                                const ga_comp_window_req_t *req, const ga_comp_voicing_result_t *v,
                                ga_rh_phrase_t phrase, ga_arrival_t compact) {
    unsigned j = i + 1u;
    while (j < pat->event_count && pat->events[j].action.hand == GA_HAND_LH_ONLY) ++j;
    if (j == pat->event_count) return UINT16_MAX;
    const ga_comp_event_t *e = &pat->events[j];
    if (e->at_units + 120u > end || e->action.gesture != GA_GEST_ARP_UP) return UINT16_MAX;
    ga_rh_step_t entry = {0};
    if (!ga_realize_rh_step(req, v, &e->action, phrase, false, false,
                            (int)j == compact.index ? compact.fingers : 0u, &entry)) return 0;
    const ga_comp_lh_pool_t *pool = &v->lh_pool;
    const uint16_t all = (1u << pool->count) - 1u;
    uint16_t open = all, thumb = all, different = all;
    for (unsigned k = 0; k < pool->count; ++k) {
        if (pool->midis[k] == prev) different &= ~(1u << k);
        if (pool->midis[k] == entry.midi[0]) thumb &= ~(1u << k);
        for (unsigned f = 0; f < entry.n; ++f)
            if (pool->midis[k] == entry.midi[f]) open &= ~(1u << k);
    }
    /* When a compact grip occupies the whole register, reserve its thumb.
     * Track both rising and merely moving paths back to the current step. */
    uint16_t moving = open ? open : thumb, rising = moving;
    while (--j > i && moving) {
        uint16_t lower = 0;
        for (unsigned k = 1; k < pool->count; ++k)
            if (rising & (1u << k)) lower = (1u << k) - 1u;
        rising = lower;
        moving = (moving & (moving - 1u)) ? all : all & ~moving;
    }
    return (rising & different) ? rising : moving;
}

/* An empty pattern window may wait for the offbeat or the next sixteenth.
 * Reserve at least one sixteenth of gate after the chosen attack. */
static int ga_empty_window_start(const ga_comp_window_req_t *req) {
    const uint16_t avoid = k_gk_avoid_masks[req->gk_index];
    const unsigned step = req->bar_offset_units / 750u;
    if (!(avoid & (1u << (step & 15u)))) return 0;
    if (req->window_dur_units >= 2250u && !(avoid & (1u << ((step + 2u) & 15u)))) return 1500;
    if (req->window_dur_units >= 1500u && !(avoid & (1u << ((step + 1u) & 15u)))) return 750;
    return -1;
}

/* A short 3& or 3a answer can be the entire statement of the new chord.
 * Bring that one grip forward, retaining the written release and all finger
 * offsets. The regular avoid mask reserves beat three on halftime and swing. */
void ga_comp_support_fill(const ga_comp_window_req_t *req, ga_comp_note_out_t *notes, size_t count) {
    if (!req || !notes || !count || !req->planned_pattern || req->attack_once ||
        req->bar_use != GA_DRUM_FILL || req->gk_index >= 8u ||
        (req->bar_offset_units != 6000u && req->bar_offset_units != 7500u)) return;
    const unsigned start = notes[0].start_units;
    const unsigned at = req->bar_offset_units + start;
    if (at != 7500u && at != 8250u) return;
    const int entry = ga_empty_window_start(req);
    if (entry < 0 || (unsigned)entry >= start) return;
    for (size_t i = 0; i < count; ++i) {
        const ga_comp_note_out_t *n = &notes[i];
        if (n->group_id != notes[0].group_id || n->start_units != start ||
            at + n->dur_units > 9000u || (n->flags & (GA_NOTE_GRACE | GA_NOTE_TRANSITION))) return;
    }
    for (size_t i = 0; i < count; ++i) {
        notes[i].start_units = (uint16_t)entry;
        notes[i].dur_units += (uint16_t)(start - (unsigned)entry);
    }
}

int ga_comp_render_window(
    const ga_comp_window_req_t *req,
    ga_comp_state_t *st,
    ga_comp_note_out_t *out_notes,
    size_t out_cap,
    ga_comp_render_result_t *out_meta
) {
    if (!req || req->gk_index >= 10u) {
        return -1;
    }

    ga_comp_state_t local_st;
    if (!st) {
        ga_comp_state_init(&local_st);
        st = &local_st;
    }
    if (st->next_group_id == 0u) {
        st->next_group_id = 1u;
    }

    ga_comp_render_result_t meta;
    memset(&meta, 0, sizeof(meta));

    /* 1. Select the single authoritative pattern for this time window */
    const ga_window_selection_t selection = ga_select_window(req, st);
    const uint16_t pat_id = selection.resolved;
    const ga_comp_pattern_t *pat = ga_comp_pattern_by_id(pat_id);
    const ga_comp_voice_spec_t *spec = ga_comp_voice_spec_by_id(pat_id);
    if (!pat || !spec) {
        if (out_meta) *out_meta = meta;
        return -1;
    }

    const ga_comp_voicing_arch_t arch = ga_comp_resolve_arch(req->gk_index, pat_id);
    meta.used_pattern_id = pat_id;
    meta.used_arch = (uint8_t)arch;

    /* 2. Solve a shared pitch pool independently of the host finger cap.
     * Arpeggio/sparse patterns (norm_attack_voices 1..2) still need a >=3-voice harmonic pool
     * so ARP_UP/ROLL_DOWN/UPPER_DYAD express 3rd + 7th + altered tension cleanly. */
    ga_comp_window_req_t eff_req = *req;
    if (req->bass_at) {
        uint32_t straight = (uint32_t)req->song_bar * GA_COMP_UNITS_PER_BAR + req->bar_offset_units;
        eff_req.actual_bass_midi = req->bass_at(req->bass_ctx, straight);
        eff_req.bass_at = NULL;
    }
    /* A host finger cap limits each strike, not the number of pitches
     * available to consecutive fingers. Keep both alterations when possible. */
    uint16_t colors = ga_defining_tensions(&req->chord);
    eff_req.max_voices = req->max_voices == 4u || (colors & (colors - 1u)) ? 4u : 3u;
    if (eff_req.reg_lo == 0u) {
        eff_req.reg_lo = spec->rh_min_midi;
    }
    if (eff_req.reg_hi == 0u) {
        eff_req.reg_hi = spec->rh_max_midi;
    }

    /* 3. Solve Phase-1, Phase-2, and Option A transition voicings */
    if (ga_comp_solve_voicing(&eff_req, arch, st, &meta.voicing) != 0) {
        if (out_meta) *out_meta = meta;
        return -1;
    }
    eff_req.max_voices = req->max_voices;
    req = &eff_req; /* use the sampled Bass and restore the per-strike finger cap */
    meta.fallback_level = meta.voicing.fallback_level;

    /* Shared narrow scores cannot identify the original section theme.
     * Keep the base even when this window is too short to sound. */
    if (req->bar_use == GA_REGULAR) {
        st->active_pattern_id = pat_id;
        st->active_group_root_id = selection.base;
    }

    /* Clean musical rest if register/chord is unplayable or micro-window < 1 sixteenth */
    if (meta.voicing.phase1_count == 0u || req->window_dur_units < 750u) {
        meta.fallback_level = GA_FALLBACK_REST;
        if (out_meta) *out_meta = meta;
        return 0;
    }

    /* 4. Realize pattern events intersecting song-absolute phase window */
    const uint16_t phase_bar_base = (uint16_t)((req->song_bar & 1u) ? 12000u : 0u);
    const uint32_t win_start_abs = (uint32_t)phase_bar_base + (uint32_t)req->bar_offset_units;
    const uint32_t win_dur = (uint32_t)req->window_dur_units;
    const uint32_t win_end_abs = win_start_abs + win_dur;

    size_t written = 0u;
    size_t total_gen = 0u;
    const bool simple_mode = (req->density_hint & GA_DENSITY_SIMPLE_FLAG) != 0u;
    const bool backing = req->planned_pattern && req->bar_use == GA_REGULAR &&
                         !(spec->spec_flags & GA_SPEC_NARROW_FALLBACK);
    const ga_comp_voicing_result_t *v = &meta.voicing;
    const bool wave = spec->lh_mode == GA_LH_WIDE_10TH_FLOW;
    const bool need_solo_bass = v->lh_pool.owner == GA_BASS_SOLO && spec->lh_mode == GA_LH_NONE;
    const bool repeated = backing && v->phase1_count == v->phase2_count &&
                          !memcmp(v->phase1_midis, v->phase2_midis, v->phase1_count);
    const bool sparse = simple_mode && spec->min_attack_voices <= 2u;
    ga_rh_phrase_t phrase = {0};
    int previous_lh = 0;
    bool first_rh = true;
    ga_comp_event_t response;
    const int resumed = req->attack_once ? -1 : ga_split_hold(req, pat, win_start_abs, &response);
    const ga_arrival_t compact = ga_short_arrival(pat, win_start_abs, win_end_abs, req, v,
                                              resumed, &response, repeated, sparse);
    const unsigned events = req->attack_once ? 0 : pat->event_count;
    for (unsigned i = 0; i < events; ++i) {
        const bool resume = (int)i == resumed;
        const ga_comp_event_t *e = resume ? &response : &pat->events[i];
        const unsigned rel = (e->at_units + GA_COMP_UNITS_PER_2BAR - win_start_abs) % GA_COMP_UNITS_PER_2BAR;
        if (rel >= win_dur) continue;
        const unsigned remaining = win_dur - rel;
        unsigned gate = e->dur_units < remaining ? e->dur_units : remaining;
        if (gate < 120u) continue;
        const ga_comp_gesture_t *g = &e->action;
        const unsigned phase = e->at_units % GA_COMP_UNITS_PER_BAR;
        const bool transition = !resume && req->has_next_chord && win_dur >= 3000u && remaining <= 2250u;
        const bool same = phrase.second && repeated;
        const bool light = ga_light_reply(g, same, sparse);
        ga_rh_step_t rh = {0};
        if (!ga_realize_rh_step(req, v, g, phrase, transition, light,
                                (int)i == compact.index ? compact.fingers : 0u, &rh)) return -1;

        /* Clip a two-bar LH line at a harmony change. Its first surviving
         * group starts a new bass phrase, even on the return half of an arch. */
        const bool arrival = previous_lh == 0 && v->lh_pool.owner == GA_BASS_SOLO;
        const bool solo_entry = arrival && (need_solo_bass || req->bar_offset_units || resume);
        const bool left = g->hand != GA_HAND_RH_ONLY || solo_entry;
        const uint16_t choices = wave && g->hand == GA_HAND_LH_ONLY && !rh.n
            ? ga_arp_approach(pat, i, win_end_abs, previous_lh, req, v, phrase, compact) : UINT16_MAX;
        const int lh = left ? ga_realize_lh_step(&v->lh_pool, solo_entry ? GA_STEP_BASS_ANCHOR : g->step_role,
                                                  wave, previous_lh, choices, &rh, out_notes, written, rel) : GA_COMP_NO_MIDI;
        if (!rh.n && lh < 0) continue;

        const int velocity = ga_scale_event_vel(e->velocity, spec->style, req->phrase_bar_pos);
        const uint8_t common = ((g->flags & GA_GEST_CUT) ? GA_NOTE_RELEASE_BEFORE_SNARE : 0u) |
                               ((g->flags & GA_GEST_ACCENT) ? GA_NOTE_ACCENT : 0u);
        ga_comp_note_out_t key = {
            .start_units = (uint16_t)rel, .dur_units = (uint16_t)gate, .group_id = st->next_group_id++,
            .flags = GA_NOTE_GROUP_HEAD | common
        };
        if (lh >= 0) {
            previous_lh = lh;
            key.hand = GA_HAND_LH_ONLY;
            key.midi = (uint8_t)lh;
            /* Behind a bassist, keep four fifths of the written touch.
             * A fixed subtraction disproportionately buries quiet steps. */
            key.velocity = ga_clamp_vel(v->lh_pool.owner == GA_BASS_EXTERNAL
                                        ? (velocity * 4 + 2) / 5 : velocity - 5);
            if (need_solo_bass) {
                unsigned sustain = remaining;
                if (req->bar_use == GA_DRUM_FILL && phase < 9000u && sustain > 9000u - phase)
                    sustain = 9000u - phase;
                key.dur_units = (uint16_t)sustain;
            } else if (wave && i + 1u < events) {
                const int gap = pat->events[i+1].at_units - e->at_units;
                if (gap > 120 && gap <= key.dur_units) key.dur_units = (uint16_t)(gap - 60);
            }
            ga_push_note(out_notes, out_cap, &written, &total_gen, &key);
            if (arrival && first_rh && g->step_role == GA_STEP_BASS_ANCHOR) {
                const int partner = ga_lh_anchor_partner(req, spec, v, rh.n);
                if (partner >= 0) {
                    key.midi = (uint8_t)partner;
                    key.velocity = ga_clamp_vel(velocity - 12);
                    key.voice_slot = 1u;
                    key.flags = common;
                    ga_push_note(out_notes, out_cap, &written, &total_gen, &key);
                }
            }
        }
        if (!rh.n) continue;
        key.hand = GA_HAND_RH_ONLY;
        if (!simple_mode && g->gesture == GA_GEST_CRUSHED_GRACE) {
            int grace = ga_pick_diatonic_grace(rh.midi[rh.n-1u], req, v, rh.midi, rh.n, out_notes, written, rel);
            if (grace >= 0) {
                key.midi = (uint8_t)grace;
                key.velocity = ga_clamp_vel(velocity - 14);
                key.voice_slot = rh.n-1u;
                key.dur_units = gate < 420u ? (uint16_t)gate : 420u;
                key.roll_offset_ms = -28;
                key.flags = GA_NOTE_GRACE | common;
                ga_push_note(out_notes, out_cap, &written, &total_gen, &key);
            }
        }
        if (light && (g->flags & GA_GEST_LENGTHEN_REPLY) && remaining > GA_COMP_UNITS_PER_BEAT)
            gate = phase_bar_base ? 1800u : 2250u;
        const bool early = same && (g->flags & GA_GEST_RELEASE_COLOR) && rh.n >= 3u && gate > 2250u;
        uint8_t held[4] = {0};
        if (early) ga_reduce_grip(&req->chord, rh.midi, rh.n, 2u, false, 0, held);
        if (!rh.gap && rh.n >= 2u && g->gesture != GA_GEST_CRUSHED_GRACE &&
            g->gesture != GA_GEST_UPPER_DYAD)
            rh.gap = ga_wrist_gap(req, phase, gate, !phrase.second);
        for (uint8_t j = 0; j < rh.n; ++j) {
            key.midi = rh.midi[j];
            key.voice_slot = j;
            key.dur_units = (uint16_t)gate;
            if (early && key.midi != held[0] && key.midi != held[1]) key.dur_units = 2250u;
            key.roll_offset_ms = (int16_t)(j * rh.gap);
            key.flags = common | rh.flags;
            if (lh < 0 && !j) key.flags |= GA_NOTE_GROUP_HEAD;
            else if (key.roll_offset_ms) key.flags |= GA_NOTE_ROLL_MEMBER;
            if ((g->flags & GA_GEST_TIE) && req->has_next_chord &&
                ga_pc_in_mask(req->next_chord.chord_pc_mask, key.midi % 12u)) key.flags |= GA_NOTE_CROSS_TIE_OK;
            const bool lyrical = req->gk_index >= 7u || req->gk_index == 5u || req->gk_index == 1u;
            const bool top = j + 1u == rh.n;
            int touch = lyrical ? (top ? 6 : j ? -6 : -3) : (top ? 4 : j ? -5 : -2);
            if (rh.n == 1u) {
                touch = g->gesture == GA_GEST_INNER_THUMB ? -8 :
                    g->gesture == GA_GEST_SOLO_TURNAROUND ? 2 :
                    g->gesture == GA_GEST_TOP_VOICE_ONLY ? (backing ? 0 : 2) :
                    g->step_role == GA_STEP_HIGH ? (backing ? 0 : 3) : -2;
            } else if (backing && !rh.flags) {
                touch = ga_backing_touch(req->gk_index, phase, first_rh, same, j, rh.n);
            } else if (g->gesture == GA_GEST_UPPER_DYAD) touch = top ? 3 : -3;
            key.velocity = ga_clamp_vel(velocity + touch);
            ga_push_note(out_notes, out_cap, &written, &total_gen, &key);
        }
        ga_advance_phrase(&phrase, &rh, g);
        first_rh = false;
    }

    /* 5. A planned attack and an empty-window fallback share the solved grip.
     * Only the fallback may move away from the drummer's normal backbeat. */
    if (total_gen == 0u) {
        const int start = req->attack_once ? 0 : ga_empty_window_start(req);
        if (start < 0) {
            meta.fallback_level = GA_FALLBACK_REST;
        } else {
            const uint16_t max_gate = req->attack_once ? 2100u : GA_COMP_UNITS_PER_BEAT;
            const uint16_t remaining = (uint16_t)(req->window_dur_units - start);
            const uint8_t release = req->attack_once ? GA_NOTE_RELEASE_BEFORE_SNARE : 0u;
            const int gap_ms = req->attack_once && !simple_mode ? 6 : 0;
            const int vel = ga_scale_event_vel(k_style_default_vel[spec->style], spec->style, req->phrase_bar_pos)
                            + (req->attack_once ? 6 : 0);
            ga_comp_note_out_t key = {
                .start_units = (uint16_t)start, .dur_units = remaining < max_gate ? remaining : max_gate,
                .group_id = st->next_group_id++
            };
            const int anchor = ga_realize_lh_step(&v->lh_pool, GA_STEP_BASS_ANCHOR, false, 0, UINT16_MAX,
                                                  &(ga_rh_step_t){0}, NULL, 0u, start);
            if (anchor >= 0) {
                key.midi = (uint8_t)anchor;
                key.velocity = ga_clamp_vel(vel - 6);
                key.hand = GA_HAND_LH_ONLY;
                key.flags = GA_NOTE_GROUP_HEAD | release;
                ga_push_note(out_notes, out_cap, &written, &total_gen, &key);
            }
            const ga_comp_gesture_t shell = {GA_HAND_RH_ONLY, GA_GEST_FULL_BLOCK, GA_STEP_GRIP, v->phase1_count, 0, 0};
            ga_rh_step_t grip = {0};
            if (!ga_realize_rh_step(req, v, &shell, (ga_rh_phrase_t){0}, false, false, 0, &grip)) return -1;
            for (uint8_t i = 0u; i < grip.n; ++i) {
                key.midi = grip.midi[i];
                key.velocity = ga_clamp_vel(vel + (i + 1u == grip.n ? 2 : -3));
                key.voice_slot = i;
                key.hand = GA_HAND_RH_ONLY;
                key.roll_offset_ms = (int16_t)(i * gap_ms);
                key.flags = release;
                if (anchor < 0 && !i) key.flags |= GA_NOTE_GROUP_HEAD;
                if (key.roll_offset_ms) key.flags |= GA_NOTE_ROLL_MEMBER;
                ga_push_note(out_notes, out_cap, &written, &total_gen, &key);
            }
            if (!req->attack_once) meta.fallback_level = GA_FALLBACK_MINIMAL_PATTERN;
        }
    }

    /* 6. Sort deterministically by (start_units, roll_offset_ms, midi) and sanitize same-MIDI overlaps */
    if (out_notes && written > 1u) {
        for (size_t i = 0u; i < written; ++i) {
            for (size_t j = i + 1u; j < written; ++j) {
                bool swap = false;
                if (out_notes[j].start_units < out_notes[i].start_units) {
                    swap = true;
                } else if (out_notes[j].start_units == out_notes[i].start_units) {
                    if (out_notes[j].roll_offset_ms < out_notes[i].roll_offset_ms) {
                        swap = true;
                    } else if (out_notes[j].roll_offset_ms == out_notes[i].roll_offset_ms &&
                               out_notes[j].midi < out_notes[i].midi) {
                        swap = true;
                    }
                }
                if (swap) {
                    ga_comp_note_out_t tmp = out_notes[i];
                    out_notes[i] = out_notes[j];
                    out_notes[j] = tmp;
                }
            }
        }
        /* Trim any earlier note whose tail overlaps a subsequent strike on the exact same MIDI pitch */
        for (size_t i = 0u; i < written; ++i) {
            for (size_t j = i + 1u; j < written; ++j) {
                if (out_notes[j].midi != out_notes[i].midi) {
                    continue;
                }
                if (out_notes[j].start_units > out_notes[i].start_units) {
                    uint32_t end_i = (uint32_t)out_notes[i].start_units + (uint32_t)out_notes[i].dur_units;
                    if (end_i + 60u > (uint32_t)out_notes[j].start_units) {
                        uint32_t max_d = (out_notes[j].start_units > out_notes[i].start_units + 60u)
                            ? (uint32_t)(out_notes[j].start_units - out_notes[i].start_units - 60u)
                            : 60u;
                        out_notes[i].dur_units = (uint16_t)max_d;
                    }
                }
                break;
            }
        }
    }

    /* 7. Update the previous grip only for a playable window. */
    memcpy(st->prev_midis, meta.voicing.phase1_midis, meta.voicing.phase1_count);
    st->prev_count = meta.voicing.phase1_count;
    st->prev_arch = (uint8_t)arch;

    meta.note_count = written;
    meta.total_generated = total_gen;
    if (out_meta) {
        *out_meta = meta;
    }
    return (int)written;
}
