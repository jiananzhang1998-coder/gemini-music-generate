#include "gemini_comp.h"

#include <stdbool.h>
#include <string.h>

#define GA_ARRAY_LEN(a) ((uint16_t)(sizeof(a) / sizeof((a)[0])))
#define GA_NO_TEX 255u

/* ============================================================================
 * 1. EVENT TABLES — 45 MASTER REGULAR PATTERNS (30 GEMINI CORE + 15 AFE ADOPTED)
 *    All coordinates in 4/4 straight-beat units: 3000/beat, 12000/bar, 24000/2-bar.
 *    Bar 1 (odd song bar,  bar%2==0): [0, 11999]
 *    Bar 2 (even song bar, bar%2==1): [12000, 23999]
 * ============================================================================ */

/* ---------- GK-00: Lo-fi Boom Bap (62% 8th Swing, avoid steps 4 & 12) ---------- */

/* 1000: PT-00A — MPC Vinyl Chop Block (LH locked retained, >C5 stripped) */
static const ga_comp_event_t k_ev_1000[] = {
    {     0, 2640, 0, 74, 0 }, /* Odd  1  : 4-voice warm chop block + LH root */
    {  4500, 1260, 0, 72, 0 }, /* Odd  2& : swung chop after Beat-2 snare rest */
    { 10500, 1020, 0, 62, 0 }, /* Odd  4& : light inner-dyad tag (Beat 4 silent) */
    { 12000, 2640, 0, 76, 0 }, /* Even 1  : 4-voice warm chop block + LH root */
    { 16500, 1260, 0, 73, 0 }, /* Even 2& : swung chop */
    { 19500, 1080, 0, 68, 0 }, /* Even 3& : Bar-2 bass-locked syncopated chop */
    { 23250,  750, 0, 66, 0 }  /* Even 4a : C3-C5 chord chime answering GK-00A 4a */
};

/* 1001: PT-00B — Nujabes Rolled Rhodes + LH Wide-10th Hybrid (LH 1-5-10 retained) */
static const ga_comp_event_t k_ev_1001[] = {
    {     0, 1500, 0, 72, 0 }, /* Odd  1  : LH 10th flow root anchor */
    {  1500, 1320, 0, 66, 0 }, /* Odd  1& : RH 52ms harp-rolled chord */
    {  4500, 2850, 0, 70, 0 }, /* Odd  2& : lush rolled chord sustaining across Beat 3 */
    {  7500, 1350, 0, 62, 0 }, /* Odd  3& : warm top-in-C5 answer */
    { 12000, 1500, 0, 73, 0 }, /* Even 1  : LH 10th flow root anchor */
    { 13500, 1320, 0, 67, 0 }, /* Even 1& : RH 52ms harp-rolled chord */
    { 16500, 2850, 0, 71, 0 }, /* Even 2& : lush rolled chord sustaining across Beat 3 */
    { 21750,  720, 0, 58, 0 }, /* Even 4e : lazy 3-note turnaround step 1 (<=C5) */
    { 22500,  720, 0, 63, 0 }, /* Even 4& : lazy 3-note turnaround step 2 (<=C5) */
    { 23250,  750, 0, 67, 0 }  /* Even 4a : lazy 3-note turnaround step 3 (<=C5) */
};

/* 1002: PT-00C — Kiefer Syncopated Half-Broken (LH bass retained) */
static const ga_comp_event_t k_ev_1002[] = {
    {  1500, 1020, 0, 67, 0 }, /* Odd  1& : RH crisp dyad */
    {  3750,  750, 0, 50, 0 }, /* Odd  2e : quiet inner thumb ghost into 2& */
    {  4500, 1350, 0, 71, 0 }, /* Odd  2& : crushed-grace dyad */
    {  6000, 1020, 0, 50, 0 }, /* Odd  3  : quiet inner thumb */
    {  7500, 1260, 0, 68, 0 }, /* Odd  3& : RH dyad inside C3-C5 */
    { 10500, 1020, 0, 56, 0 }, /* Odd  4& : subtle inner echo */
    { 13500, 1020, 0, 68, 0 }, /* Even 1& : RH crisp dyad */
    { 15750,  750, 0, 51, 0 }, /* Even 2e : quiet thumb ghost */
    { 16500, 1350, 0, 72, 0 }, /* Even 2& : crushed-grace dyad */
    { 18000, 1020, 0, 51, 0 }, /* Even 3  : quiet inner thumb */
    { 19500, 1260, 0, 69, 0 }, /* Even 3& : RH dyad */
    { 21750,  750, 0, 57, 0 }, /* Even 4e : Bar-2 turnaround step 1 */
    { 22500,  750, 0, 62, 0 }, /* Even 4& : Bar-2 turnaround step 2 */
    { 23250,  750, 0, 66, 0 }  /* Even 4a : Bar-2 turnaround step 3 */
};

/* 1003: AFE-00D — Adopted AFE E001 (COMP_LOFI #65), pure quiet BED 1 & 3 */
static const ga_comp_event_t k_ev_1003[] = {
    {     0, 4500, 0, 58, 0 },
    {  6000, 4500, 0, 50, 0 },
    { 12000, 4500, 0, 58, 0 },
    { 18000, 4500, 0, 50, 0 }
};

/* 1004: AFE-00E — Adopted AFE E004 (bright-bass/comp/0 #864), sustained syncopated push */
static const ga_comp_event_t k_ev_1004[] = {
    {     0, 4500, 0, 127, 0 },
    {  4500, 6000, 0, 127, 0 },
    { 10500, 1500, 0, 127, 0 },
    { 12000, 4500, 0, 127, 0 },
    { 16500, 6000, 0, 127, 0 },
    { 22500, 1500, 0, 127, 0 }
};

/* ---------- GK-01: Lo-fi Halftime (54% 8th Swing, avoid step 8 = Beat 3) ---------- */

/* 1010: PT-01A — FKJ Felt Piano Sustained Block (Beat 3 completely open) */
static const ga_comp_event_t k_ev_1010[] = {
    {     0, 5640, 0, 66, 0 }, /* Odd  1  : 38ms soft rolled felt block -> stops cleanly before Beat 3 */
    {  7500, 2160, 0, 60, 0 }, /* Odd  3& : warm echo after Beat-3 halftime snare */
    { 10500, 1200, 0, 54, 0 }, /* Odd  4& : gentle inner sigh */
    { 12000, 5640, 0, 68, 0 }, /* Even 1  : 38ms soft rolled felt block */
    { 19500, 2160, 0, 62, 0 }, /* Even 3& : warm echo */
    { 21750,  720, 0, 62, 0 }, /* Even 4e : warm grace lift */
    { 22500, 1260, 0, 66, 0 }  /* Even 4& : C3-C5 cadence dyad */
};

/* 1011: PT-01B — Idealism Top-Down Raindrop Arp (capped inside D3-C5, Beat 3 open) */
static const ga_comp_event_t k_ev_1011[] = {
    {  1500, 2550, 0, 70, 0 }, /* Odd  1& : top voice (<=C5) raindrop 1 */
    {  3000, 2550, 0, 64, 0 }, /* Odd  2  : descending raindrop 2 */
    {  4500, 1440, 0, 60, 0 }, /* Odd  2& : descending raindrop 3 (clears Beat 3) */
    {  7500, 2550, 0, 60, 0 }, /* Odd  3& : raindrop 4 after Beat-3 snare */
    {  9000, 2550, 0, 56, 0 }, /* Odd  4  : raindrop 5 */
    { 13500, 2550, 0, 71, 0 }, /* Even 1& : raindrop 1 */
    { 15000, 2550, 0, 65, 0 }, /* Even 2  : raindrop 2 */
    { 16500, 1440, 0, 61, 0 }, /* Even 2& : raindrop 3 */
    { 19500, 2550, 0, 61, 0 }, /* Even 3& : raindrop 4 */
    { 21000, 1260, 0, 66, 0 }, /* Even 4  : Bar-2 3-note raindrop fall (<=C5) */
    { 22500,  750, 0, 62, 0 }, /* Even 4& : step 2 */
    { 23250,  750, 0, 56, 0 }  /* Even 4a : step 3 */
};

/* 1012: PT-01C — LH Wide-10th Slow Wave + RH Sparse Block Hybrid (Beat 3 open) */
static const ga_comp_event_t k_ev_1012[] = {
    {     0, 1500, 0, 71, 0 }, /* Odd  1  : LH 1-5-9-10 wave root */
    {  1500, 3600, 0, 65, 0 }, /* Odd  1& : RH warm 3-voice block */
    {  7500, 2460, 0, 64, 0 }, /* Odd  3& : RH warm 3-voice block (Beat 3 silent) */
    { 12000, 1500, 0, 72, 0 }, /* Even 1  : LH 1-5-9-10 wave root */
    { 13500, 3600, 0, 66, 0 }, /* Even 1& : RH warm 3-voice block */
    { 19500, 2460, 0, 65, 0 }, /* Even 3& : RH warm 3-voice block */
    { 22500, 1320, 0, 67, 0 }  /* Even 4& : warm C3-C5 closing dyad */
};

/* 1013: AFE-01D — Adopted AFE E005 (hits-2/comp/0 #865), pure whole-bar OneShot wash */
static const ga_comp_event_t k_ev_1013[] = {
    {     0, 12000, 0, 127, 0 },
    { 12000, 12000, 0, 127, 0 }
};

/* ---------- GK-02: Jazz 4-Feel Walking Swing (66.7% 8th Swing, avoid steps 0 & 8) ---------- */

/* 1020: PT-02A — Swung Charleston Rootless Block (avoids Beat 1/3 for Walking Bass) */
static const ga_comp_event_t k_ev_1020[] = {
    {  1500, 1020, 0, 67, 0 }, /* Odd  1& : crisp swung Charleston entry */
    {  4500, 1620, 0, 74, 0 }, /* Odd  2& : accented Charleston push */
    { 10500,  900, 0, 66, 0 }, /* Odd  4& : light barline anticipation */
    { 13500,  900, 0, 69, 0 }, /* Even 1& : reverse Charleston punch */
    { 19500, 1080, 0, 72, 0 }, /* Even 3& : crisp stab */
    { 21000, 1080, 0, 60, 0 }, /* Even 4  : Wynton pickup step 1 */
    { 22500, 1080, 0, 72, 0 }  /* Even 4& : Wynton pickup step 2 (<=C5) */
};

/* 1021: PT-02B — Red Garland Locked-Hands Anticipation (skips even 4& GK-02B drum-only kick) */
static const ga_comp_event_t k_ev_1021[] = {
    {  1500,  840, 0, 71, 0 }, /* Odd  1& : crisp locked-hands tap */
    {  4500, 2340, 0, 77, 0 }, /* Odd  2& : signature Red Garland push across Beat 3 */
    { 10500, 1140, 0, 73, 0 }, /* Odd  4& : barline anticipation */
    { 13500,  840, 0, 72, 0 }, /* Even 1& : crisp tap */
    { 16500, 2340, 0, 78, 0 }, /* Even 2& : locked-hands push across Beat 3 */
    { 19500,  900, 0, 70, 0 }  /* Even 3& : crisp close (even 4& open for GK-02B kick) */
};

/* 1022: PT-02C — Bill Evans Rootless Conversational Dialogue */
static const ga_comp_event_t k_ev_1022[] = {
    {  1500, 1320, 0, 61, 0 }, /* Odd  1& : late conversational entrance */
    {  4500, 3750, 0, 68, 0 }, /* Odd  2& : sustained 3-7-9 tie across Beat 3 */
    {  9000, 1260, 0, 58, 0 }, /* Odd  4  : gentle inner voice reply */
    { 13500, 1320, 0, 62, 0 }, /* Even 1& : late entrance */
    { 16500, 2700, 0, 69, 0 }, /* Even 2& : sustained tie across Beat 3 */
    { 19500, 1020, 0, 61, 0 }, /* Even 3& : breath pickup */
    { 21000, 1380, 0, 66, 0 }  /* Even 4  : quiet conversational cadence */
};

/* 1023: AFE-02D — Adopted AFE E002 (dolphin/comp/1 #862), ultra-sparse offbeat float */
static const ga_comp_event_t k_ev_1023[] = {
    {  1500, 3750, 0, 127, 0 },
    {  7500, 3750, 0, 127, 0 },
    { 13500, 3750, 0, 127, 0 },
    { 19500, 3750, 0, 127, 0 }
};

/* ---------- GK-03: Jazz 2-Feel Brush Trio (62% 8th Swing, avoid 4 & 12; dual: even 12) ---------- */

/* 1030: PT-03A — Bill Evans 2-Feel Sustained Rootless Block (sustains across even step 12) */
static const ga_comp_event_t k_ev_1030[] = {
    {     0, 5550, 0, 65, 0 }, /* Odd  1  : warm sustained rootless block over brush swirl */
    {  7500, 3450, 0, 66, 0 }, /* Odd  3& : floating reply sustaining across Beat 4 */
    { 12000, 5550, 0, 66, 0 }, /* Even 1  : warm sustained rootless block */
    { 19500, 3000, 0, 67, 0 }, /* Even 3& : sustains cleanly across dual even step 12 (21000) */
    { 22500, 1200, 0, 66, 0 }  /* Even 4& : whispered C3-C5 closing dyad */
};

/* 1031: PT-03B — Chamber Trio Harp Roll + 3& Comp Hybrid (rests on even step 12) */
static const ga_comp_event_t k_ev_1031[] = {
    {     0, 4950, 0, 66, 0 }, /* Odd  1  : 48ms 4-voice chamber harp roll (<=C5) */
    {  7500, 1500, 0, 65, 0 }, /* Odd  3& : crisp 2-feel comp answer */
    { 12000, 4950, 0, 67, 0 }, /* Even 1  : 48ms 4-voice chamber harp roll */
    { 19500, 1500, 0, 66, 0 }, /* Even 3& : crisp answer -> rests on dual even step 12 */
    { 22500, 1260, 0, 67, 0 }  /* Even 4& : chamber ripple inside C3-C5 */
};

/* 1032: PT-03C — Ahmad Jamal Pershing 1.5-Beat Space (rests on even step 12) */
static const ga_comp_event_t k_ev_1032[] = {
    {  1500,  780, 0, 68, 0 }, /* Odd  1& : crisp dry C4-C5 stab */
    {  4500,  840, 0, 71, 0 }, /* Odd  2& : crisp dry stab -> 1.5-beat dramatic silence! */
    { 10500, 1020, 0, 65, 0 }, /* Odd  4& : single dry high-in-C5 question */
    { 13500,  780, 0, 69, 0 }, /* Even 1& : crisp dry stab */
    { 16500,  840, 0, 72, 0 }, /* Even 2& : crisp dry stab */
    { 19500,  900, 0, 68, 0 }, /* Even 3& : Bar-2 answer (rests on dual even step 12) */
    { 22500, 1260, 0, 72, 0 }  /* Even 4& : crisp C4-C5 closing ping */
};

/* 1033: AFE-03D — Adopted AFE E080 (COMP_JAZZ #67), crisp 4-point offbeat comp */
static const ga_comp_event_t k_ev_1033[] = {
    {     0, 1500, 0, 60, 0 },
    {  4500, 1500, 0, 70, 0 },
    {  7500, 1500, 0, 56, 0 },
    { 10500, 1500, 0, 66, 0 },
    { 12000, 1500, 0, 60, 0 },
    { 16500, 1500, 0, 70, 0 },
    { 19500, 1500, 0, 56, 0 },
    { 22500, 1500, 0, 66, 0 }
};

/* 1034: AFE-03E — Adopted AFE E214 (swing-budpowell/comp/0 #1265), 2-bar asymmetric bebop */
static const ga_comp_event_t k_ev_1034[] = {
    {  1500, 4500, 0, 127, 0 },
    {  6000, 4500, 0, 127, 0 },
    { 10500, 1500, 0, 127, 0 },
    { 16500, 1500, 0, 127, 0 },
    { 19500, 1500, 0, 127, 0 }
};

/* ---------- GK-04: R&B Neo-Soul (58% 16th Swing, avoid 4 & 12; Bar-2 1a = 14250u!) ---------- */

/* 1040: PT-04A — Robert Glasper Grace Cluster Block (locks even 1a = 14250u!) */
static const ga_comp_event_t k_ev_1040[] = {
    {     0, 1860, 0, 70, 0 }, /* Odd  1  : crushed-grace quartal cluster + LH anchor */
    {  2250,  660, 0, 68, 0 }, /* Odd  1a : crushed cluster stopping dead before Beat-2 snare */
    {  4500, 1950, 0, 71, 0 }, /* Odd  2& : warm 4-note cluster bloom */
    {  7500, 1020, 0, 68, 0 }, /* Odd  3& : crushed quartal punch */
    { 10500, 1020, 0, 59, 0 }, /* Odd  4& : subtle inner choke */
    { 12000, 1860, 0, 71, 0 }, /* Even 1  : crushed-grace quartal cluster */
    { 14250,  660, 0, 72, 0 }, /* Even 1a : SIGNATURE GK-04A Bar-10 1a lock! */
    { 16500, 1950, 0, 72, 0 }, /* Even 2& : warm cluster bloom */
    { 20250, 1020, 0, 69, 0 }, /* Even 3a : Neo-Soul even-bar rec step 11 */
    { 21750,  750, 0, 63, 0 }, /* Even 4e : turnaround step 1 */
    { 22500,  750, 0, 66, 0 }, /* Even 4& : turnaround step 2 */
    { 23250,  750, 0, 70, 0 }  /* Even 4a : turnaround step 3 (<=C5) */
};

/* 1041: PT-04B — Erykah Badu 16th Velvet Waterfall Arp (capped <=C5, locks even 1a!) */
static const ga_comp_event_t k_ev_1041[] = {
    {   750, 1860, 0, 58, 0 }, /* Odd  1e : waterfall note 1 */
    {  1500, 1350, 0, 62, 0 }, /* Odd  1& : waterfall note 2 */
    {  2250,  720, 0, 68, 0 }, /* Odd  1a : waterfall apex (<=C5), hard stop before Beat 2 */
    {  4500, 2340, 0, 70, 0 }, /* Odd  2& : warm Rhodes bloom */
    {  8250, 1140, 0, 61, 0 }, /* Odd  3a : inner answer */
    {  9750, 1080, 0, 63, 0 }, /* Odd  4e : soft sigh inside C3-C5 */
    { 12750, 1860, 0, 59, 0 }, /* Even 1e : waterfall note 1 */
    { 13500, 1350, 0, 63, 0 }, /* Even 1& : waterfall note 2 */
    { 14250,  720, 0, 70, 0 }, /* Even 1a : Bar-2 1a lock! */
    { 16500, 2340, 0, 71, 0 }, /* Even 2& : warm Rhodes bloom */
    { 20250, 1140, 0, 62, 0 }, /* Even 3a : inner answer */
    { 21750,  750, 0, 60, 0 }, /* Even 4e : 16th run step 1 */
    { 22500,  750, 0, 64, 0 }, /* Even 4& : 16th run step 2 */
    { 23250,  750, 0, 69, 0 }  /* Even 4a : 16th run step 3 */
};

/* 1042: PT-04C — LH Shell-Pocket + RH Syncopated Half-Broken Hybrid (locks even 1a!) */
static const ga_comp_event_t k_ev_1042[] = {
    {   750,  960, 0, 49, 0 }, /* Odd  1e : soft thumb ghost */
    {  2250,  720, 0, 68, 0 }, /* Odd  1a : quartal dyad */
    {  4500, 1560, 0, 70, 0 }, /* Odd  2& : quartal block */
    {  6750,  720, 0, 50, 0 }, /* Odd  3e : soft thumb ghost */
    {  7500, 1200, 0, 67, 0 }, /* Odd  3& : quartal dyad */
    { 12750,  960, 0, 50, 0 }, /* Even 1e : soft thumb ghost */
    { 14250,  720, 0, 70, 0 }, /* Even 1a : LH shell + RH quartal dyad lock! */
    { 16500, 1560, 0, 71, 0 }, /* Even 2& : quartal block */
    { 18750,  720, 0, 50, 0 }, /* Even 3e : soft thumb ghost */
    { 20250, 1200, 0, 68, 0 }, /* Even 3a : quartal dyad */
    { 21750,  750, 0, 62, 0 }, /* Even 4e : dyad ladder 1 */
    { 22500,  750, 0, 66, 0 }, /* Even 4& : dyad ladder 2 */
    { 23250,  750, 0, 70, 0 }  /* Even 4a : dyad ladder 3 */
};

/* 1043: AFE-04D — Adopted AFE E345 (blue-drag/comp/3 #1489), crisp 1-1a-2& soul stabs */
static const ga_comp_event_t k_ev_1043[] = {
    {     0, 2250, 0, 127, 0 },
    {  2250, 2250, 0, 127, 0 },
    {  4500, 1500, 0, 127, 0 },
    {  6000, 2250, 0, 127, 0 },
    {  8250, 2250, 0, 127, 0 },
    { 10500, 1500, 0, 127, 0 },
    { 12000, 2250, 0, 127, 0 },
    { 14250, 2250, 0, 127, 0 },
    { 16500, 1500, 0, 127, 0 },
    { 18000, 2250, 0, 127, 0 },
    { 20250, 2250, 0, 127, 0 },
    { 22500, 1500, 0, 127, 0 }
};

/* 1044: AFE-04E — Adopted AFE E181 (amouri-a/comp/7 #1377), wide soul push 1-2&-3 */
static const ga_comp_event_t k_ev_1044[] = {
    {     0, 4500, 0, 127, 0 },
    {  4500, 1500, 0, 127, 0 },
    {  6000, 6000, 0, 127, 0 },
    { 12000, 4500, 0, 127, 0 },
    { 16500, 1500, 0, 127, 0 },
    { 18000, 6000, 0, 127, 0 }
};

/* ---------- GK-05: R&B Slow-Jam Halftime (56% 16th Swing, avoid step 8 = Beat 3) ---------- */

/* 1050: PT-05A — Daniel Caesar 60ms Slow-Jam Velvet Roll (Beat 3 open, <=C5) */
static const ga_comp_event_t k_ev_1050[] = {
    {     0, 4350, 0, 67, 0 }, /* Odd  1  : 60ms velvet 4-voice roll -> releases cleanly before 2& */
    {  4500, 1200, 0, 63, 0 }, /* Odd  2& : soft upper dyad kiss (clears Beat 3) */
    {  8250, 1500, 0, 59, 0 }, /* Odd  3a : inner sigh after Beat-3 snare */
    {  9750, 1500, 0, 56, 0 }, /* Odd  4e : gentle tail (rec step 13) */
    { 12000, 4350, 0, 68, 0 }, /* Even 1  : 60ms velvet 4-voice roll */
    { 16500, 1200, 0, 64, 0 }, /* Even 2& : soft upper dyad kiss (clears Beat 3) */
    { 20250, 1500, 0, 60, 0 }, /* Even 3a : inner sigh (rec step 11) */
    { 21750,  750, 0, 64, 0 }, /* Even 4e : grace dyad lift */
    { 22500, 1200, 0, 66, 0 }  /* Even 4& : C3-C5 sigh close (rec step 14; skips 4a kick) */
};

/* 1051: PT-05B — Anchor Block + 16th Ribbon Flow Hybrid (Beat 3 open) */
static const ga_comp_event_t k_ev_1051[] = {
    {     0, 5250, 0, 69, 0 }, /* Odd  1  : thick Rhodes anchor block */
    {  6750, 1350, 0, 58, 0 }, /* Odd  3e : delicate 16th ribbon 1 */
    {  7500, 1440, 0, 62, 0 }, /* Odd  3& : delicate 16th ribbon 2 */
    {  8250, 1500, 0, 67, 0 }, /* Odd  3a : delicate 16th ribbon 3 */
    {  9750, 1350, 0, 62, 0 }, /* Odd  4e : ribbon tail */
    { 12000, 5250, 0, 70, 0 }, /* Even 1  : thick Rhodes anchor block */
    { 18750, 1350, 0, 59, 0 }, /* Even 3e : 16th ribbon 1 */
    { 19500, 1440, 0, 63, 0 }, /* Even 3& : 16th ribbon 2 */
    { 20250, 1500, 0, 68, 0 }, /* Even 3a : 16th ribbon 3 */
    { 21750,  750, 0, 61, 0 }, /* Even 4e : ribbon ascent 1 */
    { 22500, 1050, 0, 67, 0 }  /* Even 4& : ribbon ascent 2 (skips even 4a drum-only kick) */
};

/* 1052: PT-05C — PJ Morton Gospel Parallel Dyad Walk (Beat 3 open) */
static const ga_comp_event_t k_ev_1052[] = {
    {  2250, 1740, 0, 66, 0 }, /* Odd  1a : crushed-grace gospel dyad (rec step 3) */
    {  4500, 1380, 0, 70, 0 }, /* Odd  2& : warm gospel dyad (rec step 6) */
    {  8250, 1320, 0, 63, 0 }, /* Odd  3a : gospel answer after Beat-3 snare */
    { 10500, 1080, 0, 64, 0 }, /* Odd  4& : dyad close */
    { 14250, 1740, 0, 67, 0 }, /* Even 1a : gospel dyad */
    { 16500, 1380, 0, 71, 0 }, /* Even 2& : gospel dyad */
    { 20250, 1320, 0, 64, 0 }, /* Even 3a : gospel answer (rec step 11) */
    { 21750,  750, 0, 64, 0 }, /* Even 4e : parallel dyad walk 1 */
    { 22500, 1200, 0, 69, 0 }  /* Even 4& : parallel dyad walk 2 (rec step 14; skips 4a) */
};

/* 1053: AFE-05D — Adopted AFE E338 (blue-drag/comp/7 #1477), slow breath + late 3a/4& */
static const ga_comp_event_t k_ev_1053[] = {
    {     0, 8250, 0, 127, 0 },
    {  8250, 2250, 0, 127, 0 },
    { 10500, 1500, 0, 127, 0 },
    { 12000, 8250, 0, 127, 0 },
    { 20250, 2250, 0, 127, 0 },
    { 22500, 1500, 0, 127, 0 }
};

/* ---------- GK-06: Pop Straight Studio (50% Straight 8th, avoid 14; dual: odd 14) ---------- */

/* 1060: PT-06A — Adele / Elton Quarter Push Block + 2& Tie (sustains across odd step 14) */
static const ga_comp_event_t k_ev_1060[] = {
    {     0, 2760, 0, 75, 0 }, /* Odd  1  : grounded 4-voice Pop block + LH octave */
    {  3000, 1320, 0, 57, 0 }, /* Odd  2  : softened behind snare transient */
    {  4500, 4140, 0, 78, 0 }, /* Odd  2& : signature Pop tied push across Beat 3 */
    {  9000, 2550, 0, 60, 0 }, /* Odd  4  : sustains cleanly across dual odd step 14 (10500) */
    { 12000, 2760, 0, 76, 0 }, /* Even 1  : grounded Pop block */
    { 15000, 1320, 0, 58, 0 }, /* Even 2  : softened behind snare */
    { 16500, 4140, 0, 79, 0 }, /* Even 2& : signature tied push across Beat 3 */
    { 21000, 2400, 0, 64, 0 }  /* Even 4  : firm cadence (zero 22500 avoid!) */
};

/* 1061: PT-06B — LH Wide-10th 1-5-8-9-10 + RH Block Hybrid (rests on odd step 14) */
static const ga_comp_event_t k_ev_1061[] = {
    {     0, 2850, 0, 73, 0 }, /* Odd  1  : LH 1-5-8-9-10 root + RH warm block */
    {  3000, 2550, 0, 58, 0 }, /* Odd  2  : softened RH block */
    {  7500, 1500, 0, 75, 0 }, /* Odd  3& : warm syncopated peak */
    {  9000, 1500, 0, 54, 0 }, /* Odd  4  : soft release at 10500 (rests on dual odd 14) */
    { 12000, 2850, 0, 74, 0 }, /* Even 1  : LH 1-5-8-9-10 root + RH warm block */
    { 15000, 2550, 0, 59, 0 }, /* Even 2  : softened RH block */
    { 19500, 1500, 0, 76, 0 }, /* Even 3& : warm syncopated peak */
    { 21000, 1500, 0, 60, 0 }  /* Even 4  : clean release before 22500 */
};

/* 1062: PT-06C — Studio Rocking Half-Broken (rests on odd step 14) */
static const ga_comp_event_t k_ev_1062[] = {
    {     0, 1380, 0, 71, 0 }, /* Odd  1  : upper dyad */
    {  1500, 1260, 0, 49, 0 }, /* Odd  1& : quiet thumb ghost */
    {  3000, 1380, 0, 67, 0 }, /* Odd  2  : upper dyad */
    {  4500, 2640, 0, 74, 0 }, /* Odd  2& : tied push across Beat 3 */
    {  7500, 1320, 0, 50, 0 }, /* Odd  3& : quiet thumb ghost */
    {  9000, 1380, 0, 66, 0 }, /* Odd  4  : upper dyad -> rests on dual odd step 14 */
    { 12000, 1380, 0, 72, 0 }, /* Even 1  : upper dyad */
    { 13500, 1260, 0, 50, 0 }, /* Even 1& : quiet thumb ghost */
    { 15000, 1380, 0, 68, 0 }, /* Even 2  : upper dyad */
    { 16500, 2640, 0, 75, 0 }, /* Even 2& : tied push across Beat 3 */
    { 19500, 1320, 0, 51, 0 }, /* Even 3& : quiet thumb ghost */
    { 21000, 1380, 0, 68, 0 }  /* Even 4  : upper dyad (rests on 22500) */
};

/* 1063: AFE-06D — Adopted AFE E018 (COMP_POP #66), crisp half-beat quarter pulse */
static const ga_comp_event_t k_ev_1063[] = {
    {     0, 1500, 0, 70, 0 },
    {  3000, 1500, 0, 54, 0 },
    {  6000, 1500, 0, 64, 0 },
    {  9000, 1500, 0, 54, 0 },
    { 12000, 1500, 0, 70, 0 },
    { 15000, 1500, 0, 54, 0 },
    { 18000, 1500, 0, 64, 0 },
    { 21000, 1500, 0, 54, 0 }
};

/* 1064: AFE-06E — Adopted AFE E049 (jethro/comp/0 #919), acoustic-guitar 8th strum feel */
static const ga_comp_event_t k_ev_1064[] = {
    {     0, 1500, 0, 127, 0 },
    {  1500, 3000, 0, 127, 0 },
    {  4500, 1500, 0, 127, 0 },
    {  6000, 3000, 0, 127, 0 },
    {  9000, 3000, 0, 127, 0 },
    { 12000, 1500, 0, 127, 0 },
    { 13500, 3000, 0, 127, 0 },
    { 16500, 1500, 0, 127, 0 },
    { 18000, 3000, 0, 127, 0 },
    { 21000, 3000, 0, 127, 0 }
};

/* ---------- GK-07: Pop 16th Ballad Chorus (50% Straight 16th, avoid 4 & 12!) ---------- */

/* 1070: PT-07A — Chorus 3+3+2 Driving Block (ZERO Beat 2/4 avoid hits!) */
static const ga_comp_event_t k_ev_1070[] = {
    {     0, 2040, 0, 76, 0 }, /* Odd  1  : 3+3+2 punch 1 */
    {  2250, 2040, 0, 75, 0 }, /* Odd  1a : 3+3+2 punch 2 (rec step 3; carries over Beat 2) */
    {  4500, 2760, 0, 78, 0 }, /* Odd  2& : 3+3+2 punch 3 */
    {  8250, 1680, 0, 75, 0 }, /* Odd  3a : driving push across Beat 4 */
    { 10500, 1320, 0, 71, 0 }, /* Odd  4& : chorus lift (rec step 14) */
    { 12000, 2040, 0, 77, 0 }, /* Even 1  : 3+3+2 punch 1 */
    { 14250, 2040, 0, 76, 0 }, /* Even 1a : 3+3+2 punch 2 (rec step 3) */
    { 16500, 2760, 0, 79, 0 }, /* Even 2& : 3+3+2 punch 3 */
    { 20250, 1320, 0, 76, 0 }, /* Even 3a : driving push (rec step 11) */
    { 21750,  750, 0, 69, 0 }, /* Even 4e : chorus climb 1 */
    { 22500,  750, 0, 73, 0 }, /* Even 4& : chorus climb 2 */
    { 23250,  750, 0, 77, 0 }  /* Even 4a : chorus climb 3 (<=C5) */
};

/* 1071: PT-07B — David Foster Two-Hand 16th Sweep Arp (<=C5, ZERO Beat 2/4 avoid!) */
static const ga_comp_event_t k_ev_1071[] = {
    {     0, 2250, 0, 80, 0 }, /* Odd  1  : LH low root sweep start */
    {   750, 1800, 0, 58, 0 }, /* Odd  1e : LH 5th */
    {  1500, 1500, 0, 62, 0 }, /* Odd  1& : LH 10th */
    {  2250, 3000, 0, 74, 0 }, /* Odd  1a : RH sweep apex (<=C5) ties cleanly across Beat 2! */
    {  5250, 1950, 0, 62, 0 }, /* Odd  2a : lyrical fall (rec step 7) */
    {  7500, 2700, 0, 74, 0 }, /* Odd  3& : warm swell (rec step 10; sustains across Beat 4) */
    { 12000, 2250, 0, 81, 0 }, /* Even 1  : LH low root */
    { 12750, 1800, 0, 59, 0 }, /* Even 1e : LH 5th */
    { 13500, 1500, 0, 63, 0 }, /* Even 1& : LH 10th */
    { 14250, 3000, 0, 75, 0 }, /* Even 1a : RH apex (<=C5) ties across Beat 2 */
    { 17250, 1950, 0, 63, 0 }, /* Even 2a : lyrical fall (rec step 7) */
    { 20250, 1500, 0, 73, 0 }, /* Even 3a : swell (rec step 11; skips GK-07B even 3& kick) */
    { 21750,  750, 0, 60, 0 }, /* Even 4e : Bar-2 wave lift 1 */
    { 22500,  750, 0, 68, 0 }, /* Even 4& : Bar-2 wave lift 2 */
    { 23250,  750, 0, 75, 0 }  /* Even 4a : Bar-2 wave lift 3 (<=C5) */
};

/* 1072: PT-07C — Anchor Block + 16th Inner-Thumb Motor Hybrid (ZERO Beat 2/4 avoid!) */
static const ga_comp_event_t k_ev_1072[] = {
    {     0, 1350, 0, 75, 0 }, /* Odd  1  : full anchor block */
    {   750,  900, 0, 49, 0 }, /* Odd  1e : inner-thumb 16th motor */
    {  2250, 1500, 0, 72, 0 }, /* Odd  1a : upper dyad (rec step 3) */
    {  3750,  900, 0, 50, 0 }, /* Odd  2e : inner-thumb motor */
    {  4500, 1800, 0, 73, 0 }, /* Odd  2& : upper dyad */
    {  6750,  900, 0, 50, 0 }, /* Odd  3e : inner-thumb motor */
    {  8250, 1500, 0, 72, 0 }, /* Odd  3a : upper dyad */
    {  9750, 1020, 0, 51, 0 }, /* Odd  4e : inner-thumb motor */
    { 12000, 1350, 0, 76, 0 }, /* Even 1  : full anchor block */
    { 12750,  900, 0, 50, 0 }, /* Even 1e : inner-thumb motor */
    { 14250, 1500, 0, 73, 0 }, /* Even 1a : upper dyad */
    { 15750,  900, 0, 51, 0 }, /* Even 2e : inner-thumb motor */
    { 16500, 1800, 0, 74, 0 }, /* Even 2& : upper dyad */
    { 18750,  900, 0, 51, 0 }, /* Even 3e : inner-thumb motor */
    { 20250, 1350, 0, 73, 0 }, /* Even 3a : upper dyad (rec step 11) */
    { 21750,  750, 0, 61, 0 }, /* Even 4e : sprint step 1 */
    { 22500,  750, 0, 67, 0 }, /* Even 4& : sprint step 2 */
    { 23250,  750, 0, 74, 0 }  /* Even 4a : sprint step 3 */
};

/* 1073: AFE-07D — Adopted AFE E058 (bayou/comp/1 #940), wide 1-1a dotted 16th push */
static const ga_comp_event_t k_ev_1073[] = {
    {     0, 2250, 0, 127, 0 },
    {  2250, 3750, 0, 127, 0 },
    {  6000, 2250, 0, 127, 0 },
    {  8250, 3750, 0, 127, 0 },
    { 12000, 2250, 0, 127, 0 },
    { 14250, 3750, 0, 127, 0 },
    { 18000, 2250, 0, 127, 0 },
    { 20250, 3750, 0, 127, 0 }
};

/* ---------- GK-08: Pianosong Acoustic (50% Straight 8th, avoid 14; dual: odd 14) ---------- */

/* 1080: PT-08A — Sakamoto Open Block & Reverberant Space (sustains across odd step 14) */
static const ga_comp_event_t k_ev_1080[] = {
    {     0, 6000, 0, 68, 0 }, /* Odd  1  : 32ms poetic open block + LH root/5th -> 1.5B room space */
    {  6000, 1500, 0, 66, 0 }, /* Odd  3  : warm LH heartbeat re-anchor (rec step 8) */
    {  7500, 3900, 0, 68, 0 }, /* Odd  3& : cantabile dyad (<=C5) sustains across dual odd 14! */
    { 12000, 6000, 0, 69, 0 }, /* Even 1  : poetic open block */
    { 18000, 1500, 0, 67, 0 }, /* Even 3  : LH heartbeat */
    { 19500, 2250, 0, 69, 0 }, /* Even 3& : cantabile dyad */
    { 21750, 1650, 0, 58, 0 }  /* Even 4e : tender inner echo (zero 22500 avoid) */
};

/* 1081: PT-08B — Hisaishi LH 1-5-9-10-9-5 Arch Wave + RH Warm Dyad (rests on odd step 14) */
static const ga_comp_event_t k_ev_1081[] = {
    {     0, 1500, 0, 74, 0 }, /* Odd  1  : LH arch 1 (root) */
    {  1500, 1500, 0, 58, 0 }, /* Odd  1& : LH arch 5 (rec step 2) */
    {  3000, 4350, 0, 70, 0 }, /* Odd  2  : LH arch 9/10 + RH cantabile dyad (<=C5) */
    {  6000, 1500, 0, 62, 0 }, /* Odd  3  : LH arch descent (rec step 8) */
    {  7500, 2850, 0, 70, 0 }, /* Odd  3& : RH floating chord tone (<=C5; rests on odd 14) */
    { 12000, 1500, 0, 75, 0 }, /* Even 1  : LH arch 1 */
    { 13500, 1500, 0, 59, 0 }, /* Even 1& : LH arch 5 (rec step 2) */
    { 15000, 4350, 0, 71, 0 }, /* Even 2  : LH arch 9/10 + RH cantabile dyad */
    { 18000, 1500, 0, 63, 0 }, /* Even 3  : LH arch descent */
    { 19500, 2700, 0, 71, 0 }  /* Even 3& : RH floating chord tone (rests on 22500) */
};

/* 1082: PT-08C — Two-Hand Harp Wave Arpeggio (>C5 starlight stripped, rests on odd 14) */
static const ga_comp_event_t k_ev_1082[] = {
    {     0, 1500, 0, 78, 0 }, /* Odd  1  : LH 1 */
    {  1500, 1500, 0, 54, 0 }, /* Odd  1& : LH 5 (rec step 2) */
    {  3000, 1500, 0, 58, 0 }, /* Odd  2  : LH 10 */
    {  4500, 3000, 0, 58, 0 }, /* Odd  2& : RH inner voice 1 */
    {  6000, 2400, 0, 68, 0 }, /* Odd  3  : LH Beat-3 lock + RH inner voice 2 (rec step 8) */
    {  7500, 2700, 0, 72, 0 }, /* Odd  3& : RH upper wave peak inside C3-C5 (rec step 10) */
    {  9000, 1500, 0, 52, 0 }, /* Odd  4  : gentle wave return (releases at 10500) */
    { 12000, 1500, 0, 79, 0 }, /* Even 1  : LH 1 */
    { 13500, 1500, 0, 55, 0 }, /* Even 1& : LH 5 */
    { 15000, 1500, 0, 59, 0 }, /* Even 2  : LH 10 */
    { 16500, 3000, 0, 60, 0 }, /* Even 2& : RH inner voice 1 (rec step 6) */
    { 18000, 2400, 0, 69, 0 }, /* Even 3  : LH Beat-3 lock + RH inner voice 2 */
    { 19500, 2400, 0, 73, 0 }, /* Even 3& : RH upper wave peak <=C5 (rec step 10) */
    { 21000, 1500, 0, 56, 0 }  /* Even 4  : gentle return (zero 22500 avoid) */
};

/* 1083: AFE-08D — Adopted AFE E005 (no-style/comp/0 #1379, Piano Flow Whitelist #1) */
static const ga_comp_event_t k_ev_1083[] = {
    {     0, 12000, 0, 127, 0 },
    { 12000, 12000, 0, 127, 0 }
};

/* 1084: AFE-08E — Adopted AFE E285 (airflow/comp/2 #1417, Piano Flow Whitelist #2) */
static const ga_comp_event_t k_ev_1084[] = {
    {     0, 3750, 0, 127, 0 },
    {  5250, 4500, 0, 127, 0 },
    { 12000, 3750, 0, 127, 0 },
    { 17250, 4500, 0, 127, 0 }
};

/* ---------- GK-09: Pianosong Cinematic Halftime (50% Straight 16th, avoid step 8 = Beat 3) ---------- */

/* 1090: PT-09A — Max Richter Epic Orchestral Block (Beat 3 sustained over, <=C5) */
static const ga_comp_event_t k_ev_1090[] = {
    {     0, 4350, 0, 76, 0 }, /* Odd  1  : LH octave + 24ms epic rolled block */
    {  4500, 3600, 0, 78, 0 }, /* Odd  2& : epic swell sustaining across Beat 3 (rec step 6) */
    {  8250, 2550, 0, 69, 0 }, /* Odd  3a : warm harmonic answer (rec step 11) */
    { 12000, 4350, 0, 77, 0 }, /* Even 1  : LH octave + epic rolled block */
    { 16500, 3600, 0, 79, 0 }, /* Even 2& : epic swell sustaining across Beat 3 */
    { 20250, 1500, 0, 70, 0 }, /* Even 3a : cinematic answer (rec step 11) */
    { 22500, 1350, 0, 73, 0 }  /* Even 4& : C3-C5 cadence push */
};

/* 1091: PT-09B — Ludovico Einaudi 3+3+2 Minimalist Pendulum (Beat 3 breath, <=C5) */
static const ga_comp_event_t k_ev_1091[] = {
    {   750, 1440, 0, 56, 0 }, /* Odd  1e : pendulum low */
    {  1500, 1440, 0, 60, 0 }, /* Odd  1& : pendulum mid */
    {  2250, 1440, 0, 70, 0 }, /* Odd  1a : group-1 peak (rec step 3) */
    {  3000, 1440, 0, 55, 0 }, /* Odd  2  : pendulum low */
    {  3750, 1440, 0, 59, 0 }, /* Odd  2e : pendulum mid */
    {  4500, 1440, 0, 72, 0 }, /* Odd  2& : group-2 peak (rec step 6; clears Beat 3) */
    {  6750, 1440, 0, 58, 0 }, /* Odd  3e : pendulum low after Beat-3 breath */
    {  7500, 1440, 0, 62, 0 }, /* Odd  3& : pendulum mid */
    {  8250, 1440, 0, 71, 0 }, /* Odd  3a : group-3 peak (rec step 11) */
    {  9750, 1320, 0, 58, 0 }, /* Odd  4e : suspended breath */
    { 12750, 1440, 0, 57, 0 }, /* Even 1e */
    { 13500, 1440, 0, 61, 0 }, /* Even 1& */
    { 14250, 1440, 0, 71, 0 }, /* Even 1a */
    { 15000, 1440, 0, 56, 0 }, /* Even 2 */
    { 15750, 1440, 0, 60, 0 }, /* Even 2e */
    { 16500, 1440, 0, 73, 0 }, /* Even 2& (rec step 6) */
    { 18750, 1440, 0, 59, 0 }, /* Even 3e */
    { 19500, 1440, 0, 63, 0 }, /* Even 3& */
    { 20250, 1440, 0, 72, 0 }, /* Even 3a (rec step 11) */
    { 21750,  750, 0, 61, 0 }, /* Even 4e */
    { 22500, 1320, 0, 68, 0 }  /* Even 4& */
};

/* 1092: PT-09C — Spacious Shinkai Wide-10th Hybrid (Beat 3 open, <=G4, <=6 peak keys, zero 16th clutter) */
static const ga_comp_event_t k_ev_1092[] = {
    {     0, 2700, 0, 80, 0 }, /* Odd  1  : LH 1 deep root */
    {  1500, 2250, 0, 54, 0 }, /* Odd  1& : LH 5 */
    {  3000, 2850, 0, 64, 0 }, /* Odd  2  : RH restrained C3-G4 Hisaishi pad */
    {  4500, 1440, 0, 62, 0 }, /* Odd  2& : LH 10 arch apex (clears Beat 3) */
    {  7500, 2400, 0, 56, 0 }, /* Odd  3& : LH 5 breath return */
    {  8250, 2550, 0, 67, 0 }, /* Odd  3a : RH warm Phase-2 pad (rec step 11) */
    { 12000, 2700, 0, 81, 0 }, /* Even 1  : LH 1 deep root */
    { 13500, 2250, 0, 55, 0 }, /* Even 1& : LH 5 */
    { 15000, 2850, 0, 65, 0 }, /* Even 2  : RH restrained C3-G4 Hisaishi pad */
    { 16500, 1440, 0, 63, 0 }, /* Even 2& : LH 10 arch apex (clears Beat 3) */
    { 19500, 2400, 0, 57, 0 }, /* Even 3& : LH 5 breath return */
    { 20250, 2100, 0, 68, 0 }, /* Even 3a : RH warm Phase-2 pad (rec step 11) */
    { 22500, 1320, 0, 65, 0 }  /* Even 4& : gentle mid-phrase dyad lift */
};

/* 1093: AFE-09D — Adopted AFE E304 (oldtime1-a/comp/6 #1406), wide cinematic 1-2&-4& */
static const ga_comp_event_t k_ev_1093[] = {
    {     0, 4500, 0, 127, 0 },
    {  4500, 4500, 0, 127, 0 },
    { 10500, 1500, 0, 127, 0 },
    { 12000, 4500, 0, 127, 0 },
    { 16500, 4500, 0, 127, 0 },
    { 22500, 1500, 0, 127, 0 }
};

/* ============================================================================
 * 2. COMPANION DRUM-FILL PATTERNS (20 PATTERNS = 10 GKs x 2: SPARSE / ACTIVE)
 *    - GK-00..07: ZERO new group-head on Beat 4 (9000..11999 & 21000..23999)!
 *    - GK-08..09: Comp Solo Turnaround ON Beat 4 strictly inside C3-C5 (48-72)!
 * ============================================================================ */

/* GK-00 Fill (Sparse 2000 / Active 2001) — yields Beat 4 completely */
static const ga_comp_event_t k_ev_2000[] = {
    {     0, 2640, 0, 72, 0 }, {  4500, 1260, 0, 70, 0 },
    { 12000, 2640, 0, 74, 0 }, { 16500, 1260, 0, 71, 0 }, { 19500, 1080, 0, 66, 0 }
};
static const ga_comp_event_t k_ev_2001[] = {
    {  1500, 1020, 0, 66, 0 }, {  4500, 1500, 0, 70, 0 }, {  7500, 1200, 0, 65, 0 },
    { 13500, 1020, 0, 67, 0 }, { 16500, 1500, 0, 71, 0 }, { 19500, 1200, 0, 66, 0 }
};

/* GK-01 Fill (Sparse 2010 / Active 2011) — yields Beat 3 avoid & Beat 4 fill */
static const ga_comp_event_t k_ev_2010[] = {
    {     0, 5640, 0, 66, 0 }, {  7500, 1320, 0, 60, 0 },
    { 12000, 5640, 0, 67, 0 }, { 19500, 1320, 0, 61, 0 }
};
static const ga_comp_event_t k_ev_2011[] = {
    {  1500, 2250, 0, 68, 0 }, {  4500, 1440, 0, 60, 0 }, {  7500, 1320, 0, 62, 0 },
    { 13500, 2250, 0, 69, 0 }, { 16500, 1440, 0, 61, 0 }, { 19500, 1320, 0, 63, 0 }
};

/* GK-02 Fill (Sparse 2020 / Active 2021) — yields Beat 1/3 avoid & Beat 4 fill */
static const ga_comp_event_t k_ev_2020[] = {
    {  1500, 1020, 0, 66, 0 }, {  4500, 2250, 0, 72, 0 },
    { 13500, 1020, 0, 67, 0 }, { 16500, 2250, 0, 73, 0 }
};
static const ga_comp_event_t k_ev_2021[] = {
    {  1500,  840, 0, 70, 0 }, {  4500, 1950, 0, 76, 0 }, {  7500, 1200, 0, 68, 0 },
    { 13500,  840, 0, 71, 0 }, { 16500, 1950, 0, 77, 0 }, { 19500, 1200, 0, 69, 0 }
};

/* GK-03 Fill (Sparse 2030 / Active 2031) — fixes Jazz 03B 11/13 fill collisions! */
static const ga_comp_event_t k_ev_2030[] = {
    {     0, 5400, 0, 65, 0 }, {  7500, 1320, 0, 64, 0 },
    { 12000, 5400, 0, 66, 0 }, { 19500, 1320, 0, 65, 0 }
};
static const ga_comp_event_t k_ev_2031[] = {
    {  1500,  780, 0, 68, 0 }, {  4500,  840, 0, 71, 0 }, {  7500, 1200, 0, 65, 0 },
    { 13500,  780, 0, 69, 0 }, { 16500,  840, 0, 72, 0 }, { 19500, 1200, 0, 66, 0 }
};

/* GK-04 Fill (Sparse 2040 / Active 2041) — keeps even 1a lock, yields Beat 4 completely */
static const ga_comp_event_t k_ev_2040[] = {
    {     0, 1860, 0, 70, 0 }, {  2250,  660, 0, 68, 0 }, {  4500, 1950, 0, 71, 0 }, {  7500, 1200, 0, 67, 0 },
    { 12000, 1860, 0, 71, 0 }, { 14250,  660, 0, 72, 0 }, { 16500, 1950, 0, 72, 0 }, { 20250,  660, 0, 68, 0 }
};
static const ga_comp_event_t k_ev_2041[] = {
    {   750, 1500, 0, 58, 0 }, {  2250,  660, 0, 68, 0 }, {  4500, 1950, 0, 70, 0 }, {  8250,  660, 0, 64, 0 },
    { 12750, 1500, 0, 59, 0 }, { 14250,  660, 0, 70, 0 }, { 16500, 1950, 0, 71, 0 }, { 20250,  660, 0, 65, 0 }
};

/* GK-05 Fill (Sparse 2050 / Active 2051) — yields Beat 3 avoid & Beat 4 fill */
static const ga_comp_event_t k_ev_2050[] = {
    {     0, 4350, 0, 67, 0 }, {  4500, 1200, 0, 63, 0 }, {  8250,  660, 0, 60, 0 },
    { 12000, 4350, 0, 68, 0 }, { 16500, 1200, 0, 64, 0 }, { 20250,  660, 0, 61, 0 }
};
static const ga_comp_event_t k_ev_2051[] = {
    {  2250, 1740, 0, 66, 0 }, {  4500, 1320, 0, 70, 0 }, {  8250,  660, 0, 64, 0 },
    { 14250, 1740, 0, 67, 0 }, { 16500, 1320, 0, 71, 0 }, { 20250,  660, 0, 65, 0 }
};

/* GK-06 Fill (Sparse 2060 / Active 2061) — yields Beat 4 completely to tom fill */
static const ga_comp_event_t k_ev_2060[] = {
    {     0, 2760, 0, 75, 0 }, {  3000, 1320, 0, 57, 0 }, {  4500, 4140, 0, 78, 0 },
    { 12000, 2760, 0, 76, 0 }, { 15000, 1320, 0, 58, 0 }, { 16500, 4140, 0, 79, 0 }
};
static const ga_comp_event_t k_ev_2061[] = {
    {     0, 1380, 0, 71, 0 }, {  1500, 1260, 0, 49, 0 }, {  4500, 2640, 0, 74, 0 }, {  7500, 1200, 0, 66, 0 },
    { 12000, 1380, 0, 72, 0 }, { 13500, 1260, 0, 50, 0 }, { 16500, 2640, 0, 75, 0 }, { 19500, 1200, 0, 67, 0 }
};

/* GK-07 Fill (Sparse 2070 / Active 2071) — fixes Pop 07B 20/20 fill collisions! */
static const ga_comp_event_t k_ev_2070[] = {
    {     0, 2040, 0, 76, 0 }, {  2250, 2040, 0, 75, 0 }, {  4500, 2760, 0, 78, 0 }, {  8250,  660, 0, 72, 0 },
    { 12000, 2040, 0, 77, 0 }, { 14250, 2040, 0, 76, 0 }, { 16500, 2760, 0, 79, 0 }, { 20250,  660, 0, 73, 0 }
};
static const ga_comp_event_t k_ev_2071[] = {
    {     0, 1350, 0, 75, 0 }, {  2250, 1500, 0, 72, 0 }, {  4500, 1800, 0, 73, 0 }, {  8250,  660, 0, 71, 0 },
    { 12000, 1350, 0, 76, 0 }, { 14250, 1500, 0, 73, 0 }, { 16500, 1800, 0, 74, 0 }, { 20250,  660, 0, 72, 0 }
};

/* GK-08 Fill (Sparse 2080 / Active 2081) — PIANOSONG SOLO TURNAROUND ON BEAT 4 (<=C5)! */
static const ga_comp_event_t k_ev_2080[] = {
    {     0, 6000, 0, 68, 0 }, {  7500, 1380, 0, 68, 0 },
    {  9000,  750, 0, 66, 0 }, {  9750,  750, 0, 62, 0 }, { 10500,  750, 0, 59, 0 }, { 11250,  750, 0, 63, 0 },
    { 12000, 6000, 0, 69, 0 }, { 19500, 1380, 0, 69, 0 },
    { 21000,  750, 0, 67, 0 }, { 21750,  750, 0, 63, 0 }, { 22500,  750, 0, 60, 0 }, { 23250,  750, 0, 64, 0 }
};
static const ga_comp_event_t k_ev_2081[] = {
    {     0, 1500, 0, 74, 0 }, {  1500, 1500, 0, 58, 0 }, {  3000, 4200, 0, 70, 0 }, {  7500, 1380, 0, 70, 0 },
    {  9000,  750, 0, 62, 0 }, {  9750,  750, 0, 66, 0 }, { 10500,  750, 0, 70, 0 }, { 11250,  750, 0, 73, 0 },
    { 12000, 1500, 0, 75, 0 }, { 13500, 1500, 0, 59, 0 }, { 15000, 4200, 0, 71, 0 }, { 19500, 1380, 0, 71, 0 },
    { 21000,  750, 0, 63, 0 }, { 21750,  750, 0, 67, 0 }, { 22500,  750, 0, 71, 0 }, { 23250,  750, 0, 74, 0 }
};

/* GK-09 Fill (Sparse 2090 / Active 2091) — PIANOSONG CINEMATIC SOLO TURNAROUND ON BEAT 4 (<=C5)! */
static const ga_comp_event_t k_ev_2090[] = {
    {     0, 4350, 0, 76, 0 }, {  4500, 3600, 0, 78, 0 },
    {  9000,  750, 0, 64, 0 }, {  9750,  750, 0, 68, 0 }, { 10500,  750, 0, 72, 0 }, { 11250,  750, 0, 75, 0 },
    { 12000, 4350, 0, 77, 0 }, { 16500, 3600, 0, 79, 0 },
    { 21000,  750, 0, 65, 0 }, { 21750,  750, 0, 69, 0 }, { 22500,  750, 0, 73, 0 }, { 23250,  750, 0, 76, 0 }
};
static const ga_comp_event_t k_ev_2091[] = {
    {   750, 1440, 0, 56, 0 }, {  2250, 1440, 0, 70, 0 }, {  4500, 1440, 0, 72, 0 }, {  8250,  720, 0, 71, 0 },
    {  9000,  750, 0, 63, 0 }, {  9750,  750, 0, 67, 0 }, { 10500,  750, 0, 71, 0 }, { 11250,  750, 0, 74, 0 },
    { 12750, 1440, 0, 57, 0 }, { 14250, 1440, 0, 71, 0 }, { 16500, 1440, 0, 73, 0 }, { 20250,  720, 0, 72, 0 },
    { 21000,  750, 0, 64, 0 }, { 21750,  750, 0, 68, 0 }, { 22500,  750, 0, 72, 0 }, { 23250,  750, 0, 75, 0 }
};

/* ============================================================================
 * 3. COMPANION DRUMS-OFF SELF-PHRASING PATTERNS (10 PATTERNS = 1 PER GK)
 *    Full-song drums-off self-sufficient piano accompaniment (LH + RH <= C5).
 * ============================================================================ */

static const ga_comp_event_t k_ev_3000[] = {
    {     0, 4200, 0, 68, 0 }, {  4500, 2700, 0, 66, 0 }, {  7500, 2700, 0, 64, 0 }, { 10500, 1350, 0, 60, 0 },
    { 12000, 4200, 0, 70, 0 }, { 16500, 2700, 0, 68, 0 }, { 19500, 2100, 0, 65, 0 }, { 22500, 1350, 0, 62, 0 }
};
static const ga_comp_event_t k_ev_3010[] = {
    {     0, 5700, 0, 66, 0 }, {  6000, 4200, 0, 60, 0 }, { 10500, 1350, 0, 56, 0 },
    { 12000, 5700, 0, 67, 0 }, { 18000, 4200, 0, 62, 0 }, { 22500, 1350, 0, 58, 0 }
};
static const ga_comp_event_t k_ev_3020[] = {
    {     0, 1500, 0, 68, 0 }, {  4500, 2700, 0, 72, 0 }, {  9000, 1350, 0, 64, 0 }, { 10500, 1350, 0, 68, 0 },
    { 12000, 1500, 0, 69, 0 }, { 16500, 2700, 0, 73, 0 }, { 19500, 1500, 0, 66, 0 }, { 22500, 1350, 0, 70, 0 }
};
static const ga_comp_event_t k_ev_3030[] = {
    {     0, 5700, 0, 66, 0 }, {  6000, 4500, 0, 64, 0 }, { 10500, 1350, 0, 60, 0 },
    { 12000, 5700, 0, 67, 0 }, { 18000, 4500, 0, 65, 0 }, { 22500, 1350, 0, 62, 0 }
};
static const ga_comp_event_t k_ev_3040[] = {
    {     0, 2100, 0, 70, 0 }, {  2250, 2100, 0, 68, 0 }, {  4500, 2700, 0, 71, 0 }, {  7500, 2700, 0, 66, 0 },
    { 12000, 2100, 0, 71, 0 }, { 14250, 2100, 0, 70, 0 }, { 16500, 2700, 0, 72, 0 }, { 20250, 2700, 0, 68, 0 }
};
static const ga_comp_event_t k_ev_3050[] = {
    {     0, 4350, 0, 67, 0 }, {  4500, 2700, 0, 64, 0 }, {  8250, 2700, 0, 62, 0 },
    { 12000, 4350, 0, 68, 0 }, { 16500, 2700, 0, 65, 0 }, { 20250, 2100, 0, 63, 0 }, { 22500, 1350, 0, 66, 0 }
};
static const ga_comp_event_t k_ev_3060[] = {
    {     0, 2850, 0, 74, 0 }, {  3000, 1350, 0, 62, 0 }, {  4500, 4200, 0, 76, 0 }, {  9000, 2700, 0, 64, 0 },
    { 12000, 2850, 0, 75, 0 }, { 15000, 1350, 0, 63, 0 }, { 16500, 4200, 0, 77, 0 }, { 21000, 2700, 0, 66, 0 }
};
static const ga_comp_event_t k_ev_3070[] = {
    {     0, 2100, 0, 76, 0 }, {  2250, 2100, 0, 74, 0 }, {  4500, 2700, 0, 77, 0 }, {  7500, 2700, 0, 72, 0 }, { 10500, 1350, 0, 68, 0 },
    { 12000, 2100, 0, 77, 0 }, { 14250, 2100, 0, 75, 0 }, { 16500, 2700, 0, 78, 0 }, { 20250, 2100, 0, 73, 0 }, { 22500, 1350, 0, 70, 0 }
};
static const ga_comp_event_t k_ev_3080[] = {
    {     0, 1500, 0, 74, 0 }, {  1500, 1500, 0, 58, 0 }, {  3000, 3000, 0, 70, 0 }, {  6000, 1500, 0, 66, 0 }, {  7500, 3900, 0, 71, 0 },
    { 12000, 1500, 0, 75, 0 }, { 13500, 1500, 0, 59, 0 }, { 15000, 3000, 0, 71, 0 }, { 18000, 1500, 0, 67, 0 }, { 19500, 2100, 0, 72, 0 }, { 21750, 1800, 0, 64, 0 }
};
static const ga_comp_event_t k_ev_3090[] = {
    {     0, 2100, 0, 76, 0 }, {  2250, 2100, 0, 68, 0 }, {  4500, 3600, 0, 77, 0 }, {  8250, 2700, 0, 70, 0 },
    { 12000, 2100, 0, 77, 0 }, { 14250, 2100, 0, 69, 0 }, { 16500, 3600, 0, 78, 0 }, { 20250, 1800, 0, 71, 0 }, { 22500, 1350, 0, 73, 0 }
};

/* ============================================================================
 * 4. NARROW-REGISTER FALLBACK PATTERNS (10 PATTERNS = 1 PER GK)
 *    - GK-00/01: Universal D3-C5 (50-72), 2-3 voices covering all 5 Lo-fi foundations.
 *    - GK-08/09: Strict C3-C4 (48-60), 3 distinct-PC ascending Flow skeleton.
 *    - GK-02..07: Compact C3-C4 (48-60), 2-3 voices when Lead claims C4+.
 * ============================================================================ */

static const ga_comp_event_t k_ev_4000[] = {
    {     0, 2700, 0, 68, 0 }, {  4500, 1350, 0, 66, 0 }, { 10500, 1050, 0, 60, 0 },
    { 12000, 2700, 0, 69, 0 }, { 16500, 1350, 0, 67, 0 }, { 19500, 1200, 0, 64, 0 }
};
static const ga_comp_event_t k_ev_4010[] = {
    {     0, 5640, 0, 64, 0 }, {  7500, 2400, 0, 60, 0 },
    { 12000, 5640, 0, 65, 0 }, { 19500, 2400, 0, 61, 0 }
};
static const ga_comp_event_t k_ev_4020[] = {
    {  1500, 1020, 0, 65, 0 }, {  4500, 2250, 0, 71, 0 }, { 10500,  960, 0, 64, 0 },
    { 13500, 1020, 0, 66, 0 }, { 19500, 1200, 0, 68, 0 }
};
static const ga_comp_event_t k_ev_4030[] = {
    {     0, 5400, 0, 64, 0 }, {  7500, 3450, 0, 64, 0 },
    { 12000, 5400, 0, 65, 0 }, { 19500, 3000, 0, 65, 0 }
};
static const ga_comp_event_t k_ev_4040[] = {
    {     0, 1800, 0, 68, 0 }, {  2250,  660, 0, 67, 0 }, {  4500, 1950, 0, 69, 0 }, {  7500, 1200, 0, 66, 0 },
    { 12000, 1800, 0, 69, 0 }, { 14250,  660, 0, 70, 0 }, { 16500, 1950, 0, 70, 0 }, { 20250, 1200, 0, 67, 0 }
};
static const ga_comp_event_t k_ev_4050[] = {
    {     0, 4350, 0, 65, 0 }, {  4500, 1200, 0, 62, 0 }, {  8250, 1500, 0, 60, 0 },
    { 12000, 4350, 0, 66, 0 }, { 16500, 1200, 0, 63, 0 }, { 20250, 1500, 0, 61, 0 }
};
static const ga_comp_event_t k_ev_4060[] = {
    {     0, 2700, 0, 72, 0 }, {  4500, 4140, 0, 75, 0 }, {  9000, 1500, 0, 60, 0 },
    { 12000, 2700, 0, 73, 0 }, { 16500, 4140, 0, 76, 0 }, { 21000, 1500, 0, 62, 0 }
};
static const ga_comp_event_t k_ev_4070[] = {
    {     0, 2040, 0, 74, 0 }, {  2250, 2040, 0, 73, 0 }, {  4500, 2760, 0, 75, 0 }, {  8250, 1680, 0, 72, 0 },
    { 12000, 2040, 0, 75, 0 }, { 14250, 2040, 0, 74, 0 }, { 16500, 2760, 0, 76, 0 }, { 20250, 1680, 0, 73, 0 }
};
/* 4080 & 4090: Pianosong C3-C4 (48-60) 3-voice Piano Flow compatible skeletons (<=8 events total!) */
static const ga_comp_event_t k_ev_4080[] = {
    {     0, 6000, 0, 68, 0 }, {  6000, 1500, 0, 65, 0 }, {  7500, 3900, 0, 68, 0 },
    { 12000, 6000, 0, 69, 0 }, { 18000, 1500, 0, 66, 0 }, { 19500, 2700, 0, 69, 0 }
};
static const ga_comp_event_t k_ev_4090[] = {
    {     0, 4350, 0, 72, 0 }, {  4500, 3600, 0, 74, 0 }, {  8250, 2550, 0, 68, 0 },
    { 12000, 4350, 0, 73, 0 }, { 16500, 3600, 0, 75, 0 }, { 20250, 2550, 0, 69, 0 }
};

/* ============================================================================
 * 5. MASTER PATTERN DIRECTORY (93 PATTERNS: 53 REG + 20 FILL + 10 DRUMS-OFF + 10 NARROW)
 *    Grouped cleanly by gk_index (0..9) for O(1) bounded queries.
 * ============================================================================ */

/* LF-03 — Broken eighths with alternating rests. */
static const ga_comp_event_t k_ev_1005[] = {
    {     0, 1650, 0, 74, 0 },
    {  1500, 1650, 0, 61, 0 },
    {  4500, 1650, 0, 61, 0 },
    {  7500, 1650, 0, 61, 0 },
    { 10500, 1500, 0, 61, 0 },
    { 12000, 1650, 0, 74, 0 },
    { 16500, 1650, 0, 61, 0 },
    { 18000, 1650, 0, 61, 0 },
    { 19500, 1650, 0, 61, 0 },
    { 22500, 1500, 0, 61, 0 }
};

/* JZ-03 — Bossa sixteenth anticipation. */
static const ga_comp_event_t k_ev_1035[] = {
    {     0, 1260, 0, 73, 0 },
    {  2250, 1260, 0, 63, 0 },
    {  4500, 1260, 0, 69, 0 },
    {  7500, 1260, 0, 65, 0 },
    { 10500, 1260, 0, 59, 0 },
    { 12000, 1260, 0, 73, 0 },
    { 14250, 1260, 0, 63, 0 },
    { 16500, 1260, 0, 69, 0 },
    { 19500, 1260, 0, 65, 0 },
    { 22500, 1260, 0, 59, 0 }
};

/* RB-02 — Inner pickup into a held top voice. */
static const ga_comp_event_t k_ev_1045[] = {
    {     0, 4090, 0, 74, 0 },
    {  6750,  600, 0, 50, 0 },
    {  7500, 3250, 0, 65, 0 },
    { 12000, 2000, 0, 73, 0 },
    { 14250, 1800, 0, 60, 0 },
    { 18750,  600, 0, 51, 0 },
    { 19500, 3250, 0, 65, 0 }
};

/* RB-01 — Three broad gospel swells. */
static const ga_comp_event_t k_ev_1054[] = {
    {     0, 4350, 0, 75, 0 },
    {  4500, 2920, 0, 65, 0 },
    {  9000, 2180, 0, 73, 0 },
    { 12000, 4350, 0, 75, 0 },
    { 16500, 2920, 0, 65, 0 },
    { 21000, 2180, 0, 73, 0 }
};

/* PP-01 — Accented straight eighth blocks. */
static const ga_comp_event_t k_ev_1065[] = {
    {     0, 1250, 0, 76, 0 },
    {  1500, 1250, 0, 61, 0 },
    {  3000, 1250, 0, 76, 0 },
    {  4500, 1250, 0, 61, 0 },
    {  6000, 1250, 0, 76, 0 },
    {  7500, 1250, 0, 61, 0 },
    {  9000, 1250, 0, 76, 0 },
    { 12000, 1250, 0, 76, 0 },
    { 13500, 1250, 0, 61, 0 },
    { 15000, 1250, 0, 76, 0 },
    { 16500, 1250, 0, 61, 0 },
    { 18000, 1250, 0, 76, 0 },
    { 19500, 1250, 0, 61, 0 },
    { 21000, 1250, 0, 76, 0 }
};

/* PP-02 — Sustained ballad eighths. */
static const ga_comp_event_t k_ev_1074[] = {
    {     0, 2340, 0, 76, 0 },
    {  1500, 2340, 0, 62, 0 },
    {  4500, 2340, 0, 62, 0 },
    {  6000, 2340, 0, 76, 0 },
    {  7500, 2340, 0, 62, 0 },
    { 10500, 1260, 0, 62, 0 },
    { 12000, 2340, 0, 76, 0 },
    { 13500, 2340, 0, 62, 0 },
    { 16500, 2340, 0, 62, 0 },
    { 18000, 2340, 0, 76, 0 },
    { 19500, 2340, 0, 62, 0 },
    { 22500, 1260, 0, 62, 0 }
};

/* PS-01 — Alberti low-high-middle-high under held upper voices. */
static const ga_comp_event_t k_ev_1085[] = {
    {     0, 5550, 0, 71, 0 },
    {  1500, 1300, 0, 60, 0 },
    {  3000, 1300, 0, 69, 0 },
    {  4500, 1300, 0, 60, 0 },
    {  6000, 1300, 0, 69, 0 },
    {  7500, 1300, 0, 60, 0 },
    {  9000, 1300, 0, 69, 0 },
    { 12000, 5550, 0, 71, 0 },
    { 13500, 1300, 0, 60, 0 },
    { 15000, 1300, 0, 69, 0 },
    { 16500, 1300, 0, 60, 0 },
    { 18000, 1300, 0, 69, 0 },
    { 19500, 1300, 0, 60, 0 },
    { 21000, 1300, 0, 69, 0 }
};

/* PS-02 — Crescendo eighth-note dyads. */
static const ga_comp_event_t k_ev_1094[] = {
    {     0, 1260, 0, 55, 0 },
    {  1500, 1260, 0, 57, 0 },
    {  3000, 1260, 0, 59, 0 },
    {  4500, 1260, 0, 61, 0 },
    {  7500, 1260, 0, 65, 0 },
    {  9000, 1260, 0, 67, 0 },
    { 10500, 1200, 0, 69, 0 },
    { 12000, 1260, 0, 55, 0 },
    { 13500, 1260, 0, 57, 0 },
    { 15000, 1260, 0, 59, 0 },
    { 16500, 1260, 0, 61, 0 },
    { 19500, 1260, 0, 65, 0 },
    { 21000, 1260, 0, 67, 0 },
    { 22500, 1200, 0, 69, 0 }
};

#define GA_PAT(id, w, evs, gk, rmask, dens, buse) \
    { (id), (w), 24000u, GA_ARRAY_LEN(evs), (gk), (rmask), (dens), (buse), (evs) }

static const ga_comp_pattern_t k_gk0_patterns[] = {
    GA_PAT(1000, 340, k_ev_1000, 0, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1001, 300, k_ev_1001, 0, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1002, 260, k_ev_1002, 0, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1003, 220, k_ev_1003, 0, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1004, 240, k_ev_1004, 0, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1005, 220, k_ev_1005, 0, GA_BOTH_ROWS, 1, GA_REGULAR),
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
    GA_PAT(1035, 220, k_ev_1035, 3, GA_BOTH_ROWS, 1, GA_REGULAR),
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
    GA_PAT(2070, 300, k_ev_2070, 7, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(2071, 260, k_ev_2071, 7, GA_BOTH_ROWS, 2, GA_DRUM_FILL),
    GA_PAT(3070, 280, k_ev_3070, 7, GA_BOTH_ROWS, 2, GA_DRUMS_OFF),
    GA_PAT(4070, 260, k_ev_4070, 7, GA_BOTH_ROWS, 1, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk8_patterns[] = {
    GA_PAT(1080, 340, k_ev_1080, 8, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1081, 320, k_ev_1081, 8, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1082, 280, k_ev_1082, 8, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1083, 240, k_ev_1083, 8, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1084, 260, k_ev_1084, 8, GA_BOTH_ROWS, 0, GA_REGULAR),
    GA_PAT(1085, 220, k_ev_1085, 8, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(2080, 300, k_ev_2080, 8, GA_BOTH_ROWS, 0, GA_DRUM_FILL),
    GA_PAT(2081, 280, k_ev_2081, 8, GA_BOTH_ROWS, 1, GA_DRUM_FILL),
    GA_PAT(3080, 320, k_ev_3080, 8, GA_BOTH_ROWS, 1, GA_DRUMS_OFF),
    GA_PAT(4080, 280, k_ev_4080, 8, GA_BOTH_ROWS, 0, GA_REGULAR)
};

static const ga_comp_pattern_t k_gk9_patterns[] = {
    GA_PAT(1090, 340, k_ev_1090, 9, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1091, 300, k_ev_1091, 9, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1092, 300, k_ev_1092, 9, GA_BOTH_ROWS, 2, GA_REGULAR),
    GA_PAT(1093, 260, k_ev_1093, 9, GA_BOTH_ROWS, 1, GA_REGULAR),
    GA_PAT(1094, 220, k_ev_1094, 9, GA_BOTH_ROWS, 2, GA_REGULAR),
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
    { 1005, 1005, 2000, 3000, 4000, 0, GA_STYLE_LOFI, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 50, 72, 1, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, "LF-03", "Signature", "Broken eighths with alternating rests" },
    { 1035, 1035, 2030, 3030, 4030, 0, GA_STYLE_JAZZ, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, "JZ-03", "Signature", "Bossa sixteenth anticipation" },
    { 1045, 1045, 2040, 3040, 4040, 0, GA_STYLE_RNB, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_CONTAINS_ROLL, 0, "RB-02", "Signature", "Inner pickup into a held top voice" },
    { 1054, 1054, 2050, 3050, 4050, 0, GA_STYLE_RNB, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_CONTAINS_ROLL, 0, "RB-01", "Signature", "Three broad gospel swells" },
    { 1065, 1065, 2060, 3060, 4060, 0, GA_STYLE_POP, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, "PP-01", "Signature", "Accented straight eighth blocks" },
    { 1074, 1074, 2070, 3070, 4070, 0, GA_STYLE_POP, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, "PP-02", "Signature", "Sustained ballad eighths" },
    { 1085, 1085, 2080, 3080, 4080, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_CONTAINS_ROLL, 0, "PS-01", "Signature", "Alberti low-high-middle-high under held upper voices" },
    { 1094, 1094, 2090, 3090, 4090, 0, GA_STYLE_PIANOSONG, GA_ORIGIN_SIGNATURE, GA_PATH_GROUP_HEAD_HOOK, GA_NO_TEX, GA_NO_TEX, 48, 72, 1, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, "PS-02", "Signature", "Crescendo eighth-note dyads" },
    /* --- GK-00 Lo-fi Boom Bap --- */
    { 1000, 1000, 2000, 3000, 4000,   0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 20, 52, 50, 72, 2, 3, 4, 5, GA_LH_LOCKED_ANCHOR,  GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-00A", "NEW",  "Dry chop; instant mute on Beat 2/4 snare" },
    { 1001, 1001, 2001, 3000, 4000,   0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 21, 19, 50, 72, 2, 3, 4, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP | GA_SPEC_CONTAINS_ROLL, 11250, "PT-00B", "NEW", "Half-pedal snare lift; 52ms Rhodes roll tail" },
    { 1002, 1002, 2001, 3000, 4000,   0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 24, 52, 50, 72, 1, 2, 3, 4, GA_LH_LOCKED_ANCHOR,  GA_LOFI_ROLE_ANSWER,  GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-00C", "NEW",  "Half-pedal snare lift; light thumb release" },
    { 1003, 1003, 2000, 3000, 4000,  65, GA_STYLE_LOFI, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 2, 3, 3, 3, GA_LH_NONE,           GA_LOFI_ROLE_BED,     GA_DUAL_STEP_NA, 0, 0, "AFE-00D", "E001", "Gentle bed wash; clean release on 2&/4&" },
    { 1004, 1004, 2000, 3000, 4000, 864, GA_STYLE_LOFI, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL, 23, 20, 50, 72, 2, 3, 4, 4, GA_LH_NONE,           GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, 0, 0, "AFE-00E", "E004", "Sustained syncopated push across Beat 3" },
    { 2000, 1000,    0, 3000, 4000,   0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 20, 52, 50, 72, 2, 3, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-00F1", "NEW", "Lift damper before Beat 4 drum fill" },
    { 2001, 1001,    0, 3000, 4000,   0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 20, 52, 50, 72, 2, 3, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANSWER,  GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-00F2", "NEW", "Lift damper before Beat 4 drum fill" },
    { 3000, 1000,    0,    0, 4000,   0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 2, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_BED,     GA_DUAL_STEP_NA, 0, 0, "PT-00DO", "NEW", "Self-phrasing felt sustain without drums" },
    { 4000, 1000, 2000, 3000,    0,   0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 20, 52, 50, 72, 2, 2, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, "PT-00N", "NEW", "Universal Lo-fi D3-C5 (50-72) 2-3v fallback" },

    /* --- GK-01 Lo-fi Halftime --- */
    { 1010, 1010, 2010, 3010, 4010,   0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 2, 3, 4, 5, GA_LH_LOCKED_ANCHOR,  GA_LOFI_ROLE_BED,     GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP | GA_SPEC_CONTAINS_ROLL, 11250, "PT-01A", "NEW", "Felt 38ms soft roll; lift cleanly on Beat 3 snare" },
    { 1011, 1011, 2011, 3010, 4010,   0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 27, 24, 50, 72, 1, 1, 2, 5, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANSWER,  GA_DUAL_STEP_NA, 0, 0, "PT-01B", "NEW", "Deep raindrop halo inside D3-C5; Beat 3 open" },
    { 1012, 1012, 2010, 3010, 4010,   0, GA_STYLE_LOFI, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 19, 27, 50, 72, 2, 3, 3, 5, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_SUPPORT, GA_DUAL_STEP_NA, 0, 0, "PT-01C", "NEW", "DeepLH 1-5-9-10 wash; Beat 3 clear for snare" },
    { 1013, 1013, 2010, 3010, 4010, 865, GA_STYLE_LOFI, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_LOFI_DEDICATED,  26, 25, 50, 72, 2, 3, 3, 3, GA_LH_NONE,           GA_LOFI_ROLE_BED,     GA_DUAL_STEP_NA, GA_SPEC_FLOW_WHITELIST_OK, 0, "AFE-01D", "E005", "Full-bar ambient one-shot wash" },
    { 2010, 1010,    0, 3010, 4010,   0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 2, 3, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_BED,     GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-01F1", "NEW", "Lift before Beat 4 halftime fill" },
    { 2011, 1011,    0, 3010, 4010,   0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 1, 2, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANSWER,  GA_DUAL_STEP_NA, 0, 0, "PT-01F2", "NEW", "Clear Beat 4 for halftime fill" },
    { 3010, 1010,    0,    0, 4010,   0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 2, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_BED,     GA_DUAL_STEP_NA, 0, 0, "PT-01DO", "NEW", "Warm continuous felt sustain without drums" },
    { 4010, 1010, 2010, 3010,    0,   0, GA_STYLE_LOFI, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 23, 52, 50, 72, 2, 2, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_BED,     GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, "PT-01N", "NEW", "Universal Lo-fi D3-C5 (50-72) 2-3v fallback" },

    /* --- GK-02 Jazz 4-Feel Walking Swing --- */
    { 1020, 1020, 2020, 3020, 4020,   0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_VARIANT, GA_PATH_DIRECT_EXTERNAL, 37, 50, 48, 72, 2, 3, 4, 5, GA_LH_SHELL_GUIDE,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "PT-02A", "NEW",  "Dry unpedaled swung Charleston comp" },
    { 1021, 1021, 2021, 3020, 4020,   0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_NEW,     GA_PATH_DIRECT_EXTERNAL, 38, 50, 48, 72, 3, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-02B", "NEW", "Dry locked-hands anticipation; no pedal wash" },
    { 1022, 1022, 2020, 3020, 4020,   0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_NEW,     GA_PATH_DIRECT_EXTERNAL, 36, 17, 48, 72, 2, 3, 3, 4, GA_LH_SHELL_GUIDE,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-02C", "NEW", "Finger-legato sustain across Beat 3; dry floor" },
    { 1023, 1023, 2020, 3020, 4020, 862, GA_STYLE_JAZZ, GA_ORIGIN_AFE_REUSE_BODY,      GA_PATH_DIRECT_EXTERNAL, 36, 13, 48, 72, 2, 3, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "AFE-02D", "E002", "Sparse offbeat float leaving Walking Bass wide open" },
    { 2020, 1020,    0, 3020, 4020,   0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED,   GA_PATH_DIRECT_EXTERNAL, 37, 36, 48, 72, 2, 3, 3, 4, GA_LH_SHELL_GUIDE,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "PT-02F1", "NEW", "Dry Beat-4 clearance for Ride/Snare turnaround" },
    { 2021, 1021,    0, 3020, 4020,   0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED,   GA_PATH_DIRECT_EXTERNAL, 38, 37, 48, 72, 2, 3, 4, 5, GA_LH_SHELL_GUIDE,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-02F2", "NEW", "Dry Beat-4 clearance for jazz fill" },
    { 3020, 1020,    0,    0, 4020,   0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED,   GA_PATH_DIRECT_EXTERNAL, 37, 36, 48, 72, 2, 3, 4, 5, GA_LH_SHELL_GUIDE,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "PT-02DO", "NEW", "Self-swinging solo jazz comp without drums" },
    { 4020, 1020, 2020, 3020,    0,   0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED,   GA_PATH_DIRECT_EXTERNAL, 36, 37, 48, 60, 2, 3, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, "PT-02N", "NEW", "Compact C3-C4 (48-60) rootless shell fallback" },

    /* --- GK-03 Jazz 2-Feel Brush Trio (Dual step: even step 12 = 21000u) --- */
    { 1030, 1030, 2030, 3030, 4030,   0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 36, 38, 48, 72, 2, 3, 4, 5, GA_LH_SHELL_GUIDE,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, 0, 0, "PT-03A", "NEW", "Half-pedal brush bloom; 3& sustains across even step 12" },
    { 1031, 1031, 2030, 3030, 4030,   0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 39, 17, 48, 72, 2, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_CONTAINS_ROLL, 0, "PT-03B", "NEW", "48ms chamber harp roll; rests on even step 12" },
    { 1032, 1032, 2031, 3030, 4030,   0, GA_STYLE_JAZZ, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 37, 17, 48, 72, 1, 2, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-03C", "NEW", "Dry Pershing space; explicit rest on even step 12" },
    { 1033, 1033, 2031, 3030, 4030,  67, GA_STYLE_JAZZ, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL, 37, 36, 48, 72, 2, 3, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, "AFE-03D", "E080", "Dry 4-point offbeat comp; rests on even step 12" },
    { 1034, 1034, 2030, 3030, 4030,1265, GA_STYLE_JAZZ, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL, 36, 17, 48, 72, 2, 3, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, "AFE-03E", "E214", "2-bar asymmetric Bud Powell comp; rests on even step 12" },
    { 2030, 1030,    0, 3030, 4030,   0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 36, 38, 48, 72, 2, 3, 3, 4, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, "PT-03F1", "NEW", "Clean release before Beat-4 brush sweep fill" },
    { 2031, 1032,    0, 3030, 4030,   0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 37, 36, 48, 72, 2, 2, 3, 4, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-03F2", "NEW", "Dry Beat-4 yield for brush turnaround" },
    { 3030, 1030,    0,    0, 4030,   0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 36, 38, 48, 72, 2, 3, 4, 5, GA_LH_SHELL_GUIDE, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, 0, 0, "PT-03DO", "NEW", "2-Feel chamber piano phrasing without brushes" },
    { 4030, 1030, 2030, 3030,    0,   0, GA_STYLE_JAZZ, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 36, 38, 48, 60, 2, 3, 3, 3, GA_LH_NONE,        GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_NARROW_FALLBACK, 0, "PT-03N", "NEW", "Compact C3-C4 (48-60) 2-Feel sustained fallback" },

    /* --- GK-04 R&B Neo-Soul (locks Bar-2 1a = 14250u!) --- */
    { 1040, 1040, 2040, 3040, 4040,   0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 11, 31, 48, 72, 2, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-04A", "NEW", "Half-pedal lift on 2/4 late snare; tight 1a stop" },
    { 1041, 1041, 2041, 3040, 4040,   0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 35, 30, 48, 72, 1, 1, 3, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-04B", "NEW", "16th waterfall stops cleanly before Beat-2 snare" },
    { 1042, 1042, 2041, 3040, 4040,   0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 33, 28, 48, 72, 1, 2, 3, 5, GA_LH_SHELL_GUIDE,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-04C", "NEW", "Snare-lift pocket; LH shell locks even 1a" },
    { 1043, 1043, 2040, 3040, 4040,1489, GA_STYLE_RNB, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL, 33, 31, 48, 72, 2, 3, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "AFE-04D", "E345", "Crisp 1-1a-2& soul stabs locking Bar-10 1a" },
    { 1044, 1044, 2040, 3040, 4040,1377, GA_STYLE_RNB, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL, 14, 11, 48, 72, 2, 3, 4, 4, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "AFE-04E", "E181", "Wide Neo-Soul sustain 1-2&-3" },
    { 2040, 1040,    0, 3040, 4040,   0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 11, 31, 48, 72, 2, 3, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-04F1", "NEW", "Hard damper lift before Beat-4 linear drum fill" },
    { 2041, 1041,    0, 3040, 4040,   0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 33, 31, 48, 72, 1, 2, 3, 4, GA_LH_SHELL_GUIDE,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-04F2", "NEW", "Clear Beat 4 for linear fill" },
    { 3040, 1040,    0,    0, 4040,   0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 11, 31, 48, 72, 2, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "PT-04DO", "NEW", "Self-grooving Neo-Soul Rhodes without drums" },
    { 4040, 1040, 2040, 3040,    0,   0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 11, 33, 48, 60, 2, 3, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, "PT-04N", "NEW", "Compact C3-C4 (48-60) Neo-Soul quartal fallback" },

    /* --- GK-05 R&B Slow-Jam Halftime --- */
    { 1050, 1050, 2050, 3050, 4050,   0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 29, 30, 48, 72, 2, 3, 4, 6, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP | GA_SPEC_CONTAINS_ROLL, 11250, "PT-05A", "NEW", "60ms velvet roll; honey lift on Beat-3 halftime snare" },
    { 1051, 1051, 2051, 3050, 4050,   0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 32, 35, 48, 72, 1, 1, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-05B", "NEW", "Half-pedal bloom into 3e-3&-3a 16th ribbon" },
    { 1052, 1052, 2051, 3050, 4050,   0, GA_STYLE_RNB, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 34, 15, 48, 72, 2, 2, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-05C", "NEW", "Snare-lift gospel dyads; Beat 3 clean" },
    { 1053, 1053, 2050, 3050, 4050,1477, GA_STYLE_RNB, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL, 15, 13, 48, 72, 2, 3, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "AFE-05D", "E338", "Slow-jam long hold across Beat 3 + late 3a/4& answer" },
    { 2050, 1050,    0, 3050, 4050,   0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 15, 14, 48, 72, 2, 3, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-05F1", "NEW", "Clear Beat 4 for Slow-Jam open-hat swell" },
    { 2051, 1052,    0, 3050, 4050,   0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 34, 15, 48, 72, 2, 2, 3, 4, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-05F2", "NEW", "Clear Beat 4 for Slow-Jam swell" },
    { 3050, 1050,    0,    0, 4050,   0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 15, 14, 48, 72, 2, 3, 4, 5, GA_LH_LOCKED_ANCHOR, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "PT-05DO", "NEW", "Lush Slow-Jam velvet comp without drums" },
    { 4050, 1050, 2050, 3050,    0,   0, GA_STYLE_RNB, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 15, 14, 48, 60, 2, 3, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, "PT-05N", "NEW", "Compact C3-C4 (48-60) Slow-Jam fallback" },

    /* --- GK-06 Pop Straight Studio (Dual step: odd step 14 = 10500u) --- */
    { 1060, 1060, 2060, 3060, 4060,   0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL,  4,  0, 48, 72, 3, 3, 4, 6, GA_LH_OCTAVE_EPIC,    GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-06A", "NEW", "Half-pedal studio push; Beat 4 sustains across odd step 14" },
    { 1061, 1061, 2060, 3060, 4060,   0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 16, 18, 48, 72, 2, 3, 3, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, "PT-06B", "NEW", "Deep chord pedal for LH 1-5-8-9-10; rests on odd step 14" },
    { 1062, 1062, 2061, 3060, 4060,   0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK,  3,  2, 48, 72, 1, 2, 3, 5, GA_LH_OCTAVE_EPIC,    GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-06C", "NEW", "Half-pedal studio rocking; rests on odd step 14" },
    { 1063, 1063, 2060, 3060, 4060,  66, GA_STYLE_POP, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL,  0,  4, 48, 72, 2, 3, 3, 3, GA_LH_NONE,           GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, 0, 0, "AFE-06D", "E018", "Crisp studio quarter-note pulse; rests on odd step 14" },
    { 1064, 1064, 2061, 3060, 4060, 919, GA_STYLE_POP, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL,  9, 10, 48, 72, 2, 3, 3, 3, GA_LH_NONE,           GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, 0, 0, "AFE-06E", "E049", "Acoustic pop 8th strum feel; Beat 4 sustains across odd 14" },
    { 2060, 1060,    0, 3060, 4060,   0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 4,  0, 48, 72, 2, 3, 4, 5, GA_LH_OCTAVE_EPIC,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-06F1", "NEW", "Clear Beat 4 completely for Pop tom fill" },
    { 2061, 1062,    0, 3060, 4060,   0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 0,  9, 48, 72, 1, 2, 3, 4, GA_LH_OCTAVE_EPIC,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-06F2", "NEW", "Clear Beat 4 for Pop fill" },
    { 3060, 1060,    0,    0, 4060,   0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 4,  0, 48, 72, 3, 3, 4, 6, GA_LH_OCTAVE_EPIC,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, 0, 0, "PT-06DO", "NEW", "Acoustic Pop ballad piano self-drive without drums" },
    { 4060, 1060, 2060, 3060,    0,   0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 0,  4, 48, 60, 2, 3, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_NARROW_FALLBACK, 0, "PT-06N", "NEW", "Compact C3-C4 (48-60) Pop block fallback" },

    /* --- GK-07 Pop 16th Ballad Chorus (Fixes 07B 118/120 avoid + 20/20 fill!) --- */
    { 1070, 1070, 2070, 3070, 4070,   0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL,  4,  9, 48, 72, 3, 3, 4, 6, GA_LH_OCTAVE_EPIC,    GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-07A", "NEW", "Deep chorus pedal; 3+3+2 dodges Beat 2/4 avoid" },
    { 1071, 1071, 2070, 3070, 4070,   0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK,  5,  6, 48, 72, 1, 1, 3, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "PT-07B", "NEW", "Deep sweep pedal; LH 1-5-10 -> RH <=C5 apex ties across Beat 2" },
    { 1072, 1072, 2071, 3070, 4070,   0, GA_STYLE_POP, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL,  9, 12, 48, 72, 1, 2, 4, 6, GA_LH_OCTAVE_EPIC,    GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-07C", "NEW", "Deep chord pedal; 16th motor dodges Beat 2/4 snare" },
    { 1073, 1073, 2070, 3070, 4070, 940, GA_STYLE_POP, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL, 14, 11, 48, 72, 2, 3, 4, 4, GA_LH_NONE,           GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "AFE-07D", "E058", "Wide 1-1a dotted 16th emotional chorus pad" },
    { 2070, 1070,    0, 3070, 4070,   0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 4,  9, 48, 72, 2, 3, 4, 5, GA_LH_OCTAVE_EPIC,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-07F1", "NEW", "Lift damper cleanly before Beat-4 linear tom fill" },
    { 2071, 1072,    0, 3070, 4070,   0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 9,  4, 48, 72, 1, 2, 3, 5, GA_LH_OCTAVE_EPIC,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_HAS_LH_PICKUP, 11250, "PT-07F2", "NEW", "Zero Beat-4 attack for Drumeo linear fill" },
    { 3070, 1070,    0,    0, 4070,   0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 4,  9, 48, 72, 3, 3, 4, 6, GA_LH_OCTAVE_EPIC,   GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, 0, 0, "PT-07DO", "NEW", "Full ballad chorus piano without drums" },
    { 4070, 1070, 2070, 3070,    0,   0, GA_STYLE_POP, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 4,  9, 48, 60, 2, 3, 3, 3, GA_LH_NONE,          GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK, 0, "PT-07N", "NEW", "Compact C3-C4 (48-60) 3+3+2 fallback" },

    /* --- GK-08 Pianosong Acoustic (Dual step: odd 14 = 10500u; Beat-4 Solo Fill ALLOWED!) --- */
    { 1080, 1080, 2080, 3080, 4080,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 48, 43, 48, 72, 2, 3, 4, 6, GA_LH_LOCKED_ANCHOR,  GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_CONTAINS_ROLL | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-08A", "NEW", "Deep concert pedal; 3& sustains across odd step 14" },
    { 1081, 1081, 2081, 3080, 4080,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 42, 44, 48, 72, 1, 2, 3, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-08B", "NEW", "Deep Hisaishi 1-5-9-10 pedal; rests on odd step 14" },
    { 1082, 1082, 2081, 3080, 4080,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 41, 40, 48, 72, 1, 1, 3, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-08C", "NEW", "Deep harp wave inside C3-C5 (>C5 starlight stripped)" },
    { 1083, 1083, 2080, 3080, 4080,1379, GA_STYLE_PIANOSONG, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_PIANOSONG_FLOW,  51, 47, 48, 72, 3, 3, 3, 3, GA_LH_NONE,           GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_FLOW_WHITELIST_OK | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "AFE-08D", "E005", "Piano Flow official whitelist #1 (no-style/comp/0)" },
    { 1084, 1084, 2080, 3080, 4080,1417, GA_STYLE_PIANOSONG, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_PIANOSONG_FLOW,  51, 48, 48, 72, 3, 3, 3, 3, GA_LH_NONE,           GA_LOFI_ROLE_ANY, GA_DUAL_STEP_REST, GA_SPEC_FLOW_WHITELIST_OK | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "AFE-08E", "E285", "Piano Flow official whitelist #2 (airflow/comp/2)" },
    { 2080, 1080,    0, 3080, 4080,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 48, 51, 48, 72, 1, 3, 4, 6, GA_LH_LOCKED_ANCHOR,  GA_LOFI_ROLE_ANY, GA_DUAL_STEP_STRIKE, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-08F1", "NEW", "Bar-4 drum silence -> 4-note Sakamoto solo inside C3-C5" },
    { 2081, 1081,    0, 3080, 4080,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_GROUP_HEAD_HOOK, 42, 51, 48, 72, 1, 2, 3, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_STRIKE, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-08F2", "NEW", "Bar-4 drum silence -> 4-note Hisaishi solo inside C3-C5" },
    { 3080, 1080,    0,    0, 4080,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_PIANOSONG_FLOW,  51, 42, 48, 72, 1, 3, 4, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-08DO", "NEW", "Full drums-off solo acoustic piano self-phrasing" },
    { 4080, 1080, 2080, 3080,    0,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_PIANOSONG_FLOW,  51, 48, 48, 60, 3, 3, 3, 3, GA_LH_NONE,           GA_LOFI_ROLE_ANY, GA_DUAL_STEP_SUSTAIN_ACROSS, GA_SPEC_NARROW_FALLBACK | GA_SPEC_FLOW_WHITELIST_OK | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-08N", "NEW", "Strict C3-C4 (48-60) 3-PC Flow skeleton for PLANNED_UNKNOWN" },

    /* --- GK-09 Pianosong Cinematic Halftime (avoid Beat 3; Beat-4 Solo Fill ALLOWED!) --- */
    { 1090, 1090, 2090, 3090, 4090,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_DIRECT_EXTERNAL, 46, 48, 48, 72, 3, 3, 4, 6, GA_LH_OCTAVE_EPIC,    GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_CONTAINS_ROLL | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-09A", "NEW", "Deep cinematic pedal; 2& swells across Beat 3" },
    { 1091, 1091, 2091, 3090, 4090,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 45, 41, 48, 72, 1, 1, 3, 6, GA_LH_OCTAVE_EPIC,    GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-09B", "NEW", "Deep Einaudi 3+3+2 pendulum; Beat 3 suspended breath" },
    { 1092, 1092, 2091, 3090, 4090,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_GEMINI_CORE_NEW, GA_PATH_GROUP_HEAD_HOOK, 42, 49, 48, 72, 1, 1, 3, 6, GA_LH_WIDE_10TH_FLOW, GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-09C", "NEW", "Deep Shinkai 10th + C3-C5 broken hybrid (>C5 stripped)" },
    { 1093, 1093, 2090, 3090, 4090,1406, GA_STYLE_PIANOSONG, GA_ORIGIN_AFE_REUSE_BODY,  GA_PATH_DIRECT_EXTERNAL, 46, 51, 48, 72, 3, 3, 3, 3, GA_LH_NONE,           GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_FLOW_WHITELIST_OK | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "AFE-09D", "E304", "Wide 1-2&-4& cinematic push; zero Beat-3 avoid" },
    { 2090, 1090,    0, 3090, 4090,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_DIRECT_EXTERNAL, 46, 51, 48, 72, 1, 3, 4, 6, GA_LH_OCTAVE_EPIC,  GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-09F1", "NEW", "Bar-4 drum silence -> 4-note orchestral swell inside C3-C5" },
    { 2091, 1091,    0, 3090, 4090,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_GROUP_HEAD_HOOK, 45, 51, 48, 72, 1, 2, 3, 6, GA_LH_OCTAVE_EPIC,  GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-09F2", "NEW", "Bar-4 drum silence -> 4-note crescendo inside C3-C5" },
    { 3090, 1090,    0,    0, 4090,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_PIANOSONG_FLOW,  51, 46, 48, 72, 2, 3, 4, 6, GA_LH_OCTAVE_EPIC,  GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-09DO", "NEW", "Full drums-off cinematic piano phrasing" },
    { 4090, 1090, 2090, 3090,    0,   0, GA_STYLE_PIANOSONG, GA_ORIGIN_COMPANION_DERIVED, GA_PATH_PIANOSONG_FLOW,  51, 46, 48, 60, 3, 3, 3, 3, GA_LH_NONE,         GA_LOFI_ROLE_ANY, GA_DUAL_STEP_NA, GA_SPEC_NARROW_FALLBACK | GA_SPEC_FLOW_WHITELIST_OK | GA_SPEC_ALLOWS_BEAT4_SOLO, 0, "PT-09N", "NEW", "Strict C3-C4 (48-60) 3-PC Flow skeleton for PLANNED_UNKNOWN" }
};

/* ============================================================================
 * 7. PER-EVENT GESTURE & HAND/SUBSET SIDE TABLE
 *    Keyed by (pattern_id, event_index). Any event not listed defaults to
 *    GA_HAND_RH_ONLY + GA_GEST_FULL_BLOCK (op_flags=0, selector=0).
 * ============================================================================ */

static const ga_comp_gesture_t k_gestures[] = {
    { 1005,  0, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1005,  1, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1005,  2, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1005,  3, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1005,  4, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1005,  5, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1005,  6, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1005,  7, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1005,  8, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1005,  9, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1035,  0, GA_HAND_BOTH, GA_GEST_FULL_BLOCK, 3, 0, 0, 0 },
    { 1035,  5, GA_HAND_BOTH, GA_GEST_FULL_BLOCK, 3, 0, 0, 0 },
    { 1045,  0, GA_HAND_BOTH, GA_GEST_ROLL_UP, 3, 18, 0, 0 },
    { 1045,  1, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB, 1, 0, 0, 0 },
    { 1045,  2, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1, 0, 0, 0 },
    { 1045,  3, GA_HAND_BOTH, GA_GEST_ROLL_UP, 3, 18, 0, 0 },
    { 1045,  4, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1045,  5, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB, 1, 0, 0, 0 },
    { 1045,  6, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1, 0, 0, 0 },
    { 1054,  0, GA_HAND_BOTH, GA_GEST_ROLL_UP, 3, 22, 0, 0 },
    { 1054,  1, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP, 3, 18, 0, 0 },
    { 1054,  2, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP, 3, 16, 0, 0 },
    { 1054,  3, GA_HAND_BOTH, GA_GEST_ROLL_UP, 3, 22, 0, 0 },
    { 1054,  4, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP, 3, 18, 0, 0 },
    { 1054,  5, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP, 3, 16, 0, 0 },
    { 1065,  0, GA_HAND_BOTH, GA_GEST_FULL_BLOCK, 3, 0, 0, 0 },
    { 1065,  7, GA_HAND_BOTH, GA_GEST_FULL_BLOCK, 3, 0, 0, 0 },
    { 1074,  0, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074,  1, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074,  2, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074,  3, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074,  4, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074,  5, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074,  6, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074,  7, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074,  8, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074,  9, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074, 10, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1074, 11, GA_HAND_RH_ONLY, GA_GEST_ARP_UP, 1, 0, 0, 0 },
    { 1085,  0, GA_HAND_BOTH, GA_GEST_ROLL_UP, 3, 20, 0, 0 },
    { 1085,  1, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085,  2, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085,  3, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085,  4, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085,  5, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085,  6, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085,  7, GA_HAND_BOTH, GA_GEST_ROLL_UP, 3, 20, 0, 0 },
    { 1085,  8, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085,  9, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085, 10, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085, 11, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085, 12, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1085, 13, GA_HAND_RH_ONLY, GA_GEST_ALBERTI, 1, 0, 0, 0 },
    { 1094,  0, GA_HAND_BOTH, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094,  1, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094,  2, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094,  3, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094,  4, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094,  5, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094,  6, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094,  7, GA_HAND_BOTH, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094,  8, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094,  9, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094, 10, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094, 11, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094, 12, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },
    { 1094, 13, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD, 2, 0, 0, 0 },

    /* PT-00A: Both-hand chop anchors + Bar-2 4a upper dyad chime */
    { 1000, 0, GA_HAND_BOTH,    GA_GEST_FULL_BLOCK,     4,  0, 0x05u, 0x02u },
    { 1000, 2, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD,     2,  0, 0x01u, 0x00u },
    { 1000, 3, GA_HAND_BOTH,    GA_GEST_FULL_BLOCK,     4,  0, 0x05u, 0x02u },
    { 1000, 6, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1,  0, 0x00u, 0x00u },

    /* PT-00B: Retained LH wide-10th + 52ms Rhodes harp rolls + Beat-4 turnaround */
    { 1001, 0, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1001, 1, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP,        3, 52, 0x03u, 0x02u },
    { 1001, 2, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP,        3, 52, 0x03u, 0x01u },
    { 1001, 3, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD,     2,  0, 0x00u, 0x00u },
    { 1001, 4, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1001, 5, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP,        3, 52, 0x03u, 0x02u },
    { 1001, 6, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP,        3, 52, 0x03u, 0x01u },
    { 1001, 7, GA_HAND_RH_ONLY, GA_GEST_ARP_UP,         1,  0, 0x00u, 0x00u },
    { 1001, 8, GA_HAND_RH_ONLY, GA_GEST_ARP_UP,         1,  0, 0x00u, 0x00u },
    { 1001, 9, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1,  0, 0x00u, 0x00u },

    /* PT-00C: Kiefer half-broken dyads <-> quiet inner thumb + crushed grace + Beat-4 turnaround */
    { 1002, 0, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD,     2,  0, 0x00u, 0x00u },
    { 1002, 1, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1002, 2, GA_HAND_RH_ONLY, GA_GEST_CRUSHED_GRACE,  2, 16, 0x00u, 0x00u },
    { 1002, 3, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1002, 4, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD,     2,  0, 0x00u, 0x00u },
    { 1002, 5, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1002, 6, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD,     2,  0, 0x00u, 0x00u },
    { 1002, 7, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1002, 8, GA_HAND_RH_ONLY, GA_GEST_CRUSHED_GRACE,  2, 16, 0x00u, 0x00u },
    { 1002, 9, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1002,10, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD,     2,  0, 0x00u, 0x00u },
    { 1002,11, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1002,12, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD,     2,  0, 0x00u, 0x00u },
    { 1002,13, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1,  0, 0x00u, 0x00u },

    /* PT-01A / PT-01B (full raindrop arpeggio) / PT-01C */
    { 1010, 0, GA_HAND_BOTH,    GA_GEST_ROLL_UP,        4, 38, 0x03u, 0x02u },
    { 1010, 3, GA_HAND_BOTH,    GA_GEST_ROLL_UP,        4, 38, 0x03u, 0x02u },
    { 1011, 0, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011, 1, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011, 2, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011, 3, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011, 4, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011, 5, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011, 6, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011, 7, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011, 8, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011, 9, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011,10, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1011,11, GA_HAND_RH_ONLY, GA_GEST_ROLL_DOWN,      1,  0, 0x00u, 0x00u },
    { 1012, 0, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1012, 3, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },

    /* PT-02A: Wynton Beat-4 pickup step 1 -> Option A top transition */
    { 1020, 5, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1020, 6, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1,  0, 0x00u, 0x00u },

    /* PT-03B: 48ms chamber harp roll */
    { 1031, 0, GA_HAND_BOTH,    GA_GEST_ROLL_UP,        4, 48, 0x03u, 0x00u },
    { 1031, 2, GA_HAND_BOTH,    GA_GEST_ROLL_UP,        4, 48, 0x03u, 0x00u },

    /* PT-04A / PT-04B / PT-04C: Neo-Soul Glasper crushed quartal clusters + even 1a lock + Beat-4 ladder */
    { 1040, 0, GA_HAND_BOTH,    GA_GEST_CRUSHED_GRACE,  3, 22, 0x01u, 0x00u },
    { 1040, 1, GA_HAND_RH_ONLY, GA_GEST_QUARTAL_CLUSTER,2, 18, 0x00u, 0x02u },
    { 1040, 5, GA_HAND_BOTH,    GA_GEST_CRUSHED_GRACE,  3, 22, 0x01u, 0x00u },
    { 1040, 6, GA_HAND_BOTH,    GA_GEST_QUARTAL_CLUSTER,3, 18, 0x01u, 0x02u }, /* Bar-10 1a lock! */
    { 1040, 9, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1040,10, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD,     2,  0, 0x00u, 0x00u },
    { 1040,11, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1,  0, 0x00u, 0x00u },
    { 1041, 0, GA_HAND_RH_ONLY, GA_GEST_ARP_UP,         1,  0, 0x00u, 0x00u },
    { 1041, 1, GA_HAND_RH_ONLY, GA_GEST_ARP_UP,         1,  0, 0x00u, 0x00u },
    { 1041, 2, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1,  0, 0x00u, 0x02u },
    { 1041, 3, GA_HAND_RH_ONLY, GA_GEST_FULL_BLOCK,     3,  0, 0x01u, 0x00u },
    { 1041, 4, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1041, 5, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1,  0, 0x00u, 0x00u },
    { 1041, 6, GA_HAND_RH_ONLY, GA_GEST_ARP_UP,         1,  0, 0x00u, 0x00u },
    { 1041, 7, GA_HAND_RH_ONLY, GA_GEST_ARP_UP,         1,  0, 0x00u, 0x00u },
    { 1041, 8, GA_HAND_BOTH,    GA_GEST_TOP_VOICE_ONLY, 2,  0, 0x00u, 0x02u }, /* Bar-10 1a lock! */
    { 1041, 9, GA_HAND_RH_ONLY, GA_GEST_FULL_BLOCK,     3,  0, 0x01u, 0x00u },
    { 1041,10, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1041,11, GA_HAND_RH_ONLY, GA_GEST_ARP_UP,         1,  0, 0x00u, 0x00u },
    { 1041,12, GA_HAND_RH_ONLY, GA_GEST_ARP_UP,         1,  0, 0x00u, 0x00u },
    { 1041,13, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1,  0, 0x00u, 0x00u },
    { 1042, 0, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1042, 3, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1042, 5, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1042, 6, GA_HAND_BOTH,    GA_GEST_QUARTAL_CLUSTER,3, 16, 0x00u, 0x02u }, /* Bar-10 1a lock! */
    { 1042, 8, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1042,10, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1042,11, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD,     2,  0, 0x00u, 0x00u },
    { 1042,12, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1,  0, 0x00u, 0x00u },

    /* PT-05A & PT-05B: Daniel Caesar 60ms velvet rolls + Slow-Jam ribbon anchor blocks */
    { 1050, 0, GA_HAND_BOTH,    GA_GEST_ROLL_UP,        4, 60, 0x03u, 0x02u },
    { 1050, 4, GA_HAND_BOTH,    GA_GEST_ROLL_UP,        4, 60, 0x03u, 0x02u },
    { 1051, 0, GA_HAND_BOTH,    GA_GEST_FULL_BLOCK,     4,  0, 0x01u, 0x02u },
    { 1051, 5, GA_HAND_BOTH,    GA_GEST_FULL_BLOCK,     4,  0, 0x01u, 0x02u },

    /* PT-06B / PT-06C / PT-07B / PT-07C: Retained LH Wide-10th & Rocking/Motor */
    { 1061, 0, GA_HAND_BOTH,    GA_GEST_LH_10TH_STEP,   4, 16, 0x01u, 0x04u },
    { 1061, 4, GA_HAND_BOTH,    GA_GEST_LH_10TH_STEP,   4, 16, 0x01u, 0x04u },
    { 1062, 1, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1062, 4, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1062, 7, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1062,10, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1071, 0, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1071, 1, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1071, 2, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1071, 3, GA_HAND_RH_ONLY, GA_GEST_TOP_VOICE_ONLY, 1,  0, 0x00u, 0x01u },
    { 1071, 6, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1071, 7, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1071, 8, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1072, 0, GA_HAND_BOTH,    GA_GEST_FULL_BLOCK,     4,  0, 0x01u, 0x00u },
    { 1072, 1, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1072, 3, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1072, 5, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1072, 7, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1072, 8, GA_HAND_BOTH,    GA_GEST_FULL_BLOCK,     4,  0, 0x01u, 0x00u },
    { 1072, 9, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1072,11, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },
    { 1072,13, GA_HAND_RH_ONLY, GA_GEST_INNER_THUMB,    1,  0, 0x00u, 0x00u },

    /* PT-08A / PT-08B / PT-08C / PT-09A / PT-09B / PT-09C + Solo Turnaround Fills */
    { 1080, 0, GA_HAND_BOTH,    GA_GEST_ROLL_UP,        4, 32, 0x01u, 0x01u },
    { 1080, 3, GA_HAND_BOTH,    GA_GEST_ROLL_UP,        4, 32, 0x01u, 0x01u },
    { 1081, 0, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1081, 1, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1081, 2, GA_HAND_BOTH,    GA_GEST_UPPER_DYAD,     3, 20, 0x00u, 0x00u },
    { 1081, 3, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1081, 5, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1081, 6, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1081, 7, GA_HAND_BOTH,    GA_GEST_UPPER_DYAD,     3, 20, 0x00u, 0x00u },
    { 1081, 8, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1082, 0, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1082, 1, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1082, 2, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1082, 4, GA_HAND_BOTH,    GA_GEST_UPPER_DYAD,     2,  0, 0x00u, 0x00u },
    { 1082, 7, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1082, 8, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1082, 9, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1082,11, GA_HAND_BOTH,    GA_GEST_UPPER_DYAD,     2,  0, 0x00u, 0x00u },
    { 1090, 0, GA_HAND_BOTH,    GA_GEST_ROLL_UP,        4, 24, 0x01u, 0x00u },
    { 1090, 3, GA_HAND_BOTH,    GA_GEST_ROLL_UP,        4, 24, 0x01u, 0x00u },
    { 1092, 0, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1092, 1, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1092, 2, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP,        3, 24, 0x01u, 0x00u },
    { 1092, 3, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1092, 5, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP,        3, 22, 0x01u, 0x00u },
    { 1092, 6, GA_HAND_LH_ONLY, GA_GEST_LH_10TH_STEP,   1,  0, 0x00u, 0x04u },
    { 1092, 8, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP,        3, 24, 0x01u, 0x00u },
    { 1092,11, GA_HAND_RH_ONLY, GA_GEST_ROLL_UP,        3, 22, 0x01u, 0x00u },
    { 1092,12, GA_HAND_RH_ONLY, GA_GEST_UPPER_DYAD,     2, 20, 0x00u, 0x00u },
    /* Beat-4 Solo Piano Turnaround markers on GK-08/09 Fill patterns (Odd & Even bars!) */
    { 2080, 0, GA_HAND_BOTH,    GA_GEST_FULL_BLOCK,      3,  0, 0x01u, 0x00u },
    { 2080, 2, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2080, 3, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2080, 4, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2080, 5, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2080, 6, GA_HAND_BOTH,    GA_GEST_FULL_BLOCK,      3,  0, 0x01u, 0x00u },
    { 2080, 8, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2080, 9, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2080,10, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2080,11, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2081, 4, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2081, 5, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2081, 6, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2081, 7, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2081,12, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2081,13, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2081,14, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2081,15, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2090, 0, GA_HAND_BOTH,    GA_GEST_FULL_BLOCK,      3,  0, 0x01u, 0x00u },
    { 2090, 2, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2090, 3, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2090, 4, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2090, 5, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2090, 6, GA_HAND_BOTH,    GA_GEST_FULL_BLOCK,      3,  0, 0x01u, 0x00u },
    { 2090, 8, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2090, 9, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2090,10, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2090,11, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2091, 4, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2091, 5, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2091, 6, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2091, 7, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2091,12, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2091,13, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2091,14, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u },
    { 2091,15, GA_HAND_RH_ONLY, GA_GEST_SOLO_TURNAROUND, 1,  0, 0x00u, 0x00u }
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
    const size_t n = sizeof(k_gestures) / sizeof(k_gestures[0]);
    for (size_t i = 0u; i < n; ++i) {
        if (k_gestures[i].pattern_id == pattern_id &&
            k_gestures[i].event_index == event_index) {
            return &k_gestures[i];
        }
    }
    return NULL;
}

size_t ga_comp_gesture_count(void) {
    return sizeof(k_gestures) / sizeof(k_gestures[0]);
}

const ga_comp_gesture_t *ga_comp_gesture_at(size_t index) {
    const size_t n = sizeof(k_gestures) / sizeof(k_gestures[0]);
    if (index >= n) {
        return NULL;
    }
    return &k_gestures[index];
}

size_t ga_comp_rodata_bytes_estimate(void) {
    size_t bytes = sizeof(k_gk_buckets) + sizeof(k_voice_specs) + sizeof(k_gestures);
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
    if (gk_index == 0u) {
        return GA_ARCH_DROP_2;
    }
    if (gk_index == 1u) {
        if (pattern_id == 1010u || pattern_id == 1012u || pattern_id == 2010u || pattern_id == 3010u) {
            return GA_ARCH_DROP_3;
        }
        return GA_ARCH_DROP_2;
    }
    if (gk_index == 2u) {
        return GA_ARCH_DROP_2;
    }
    if (gk_index == 3u) {
        if (pattern_id == 1030u || pattern_id == 1031u || pattern_id == 2030u || pattern_id == 3030u) {
            return GA_ARCH_DROP_3;
        }
        return GA_ARCH_DROP_2;
    }
    if (gk_index == 4u || gk_index == 5u) {
        return GA_ARCH_DROP_3;
    }
    if (gk_index == 6u || gk_index == 7u) {
        return GA_ARCH_DROP_2_4;
    }
    if (gk_index == 8u) {
        return GA_ARCH_HISAISHI_INNER_2ND;
    }
    /* GK-09 Pianosong Cinematic */
    if (pattern_id == 1090u || pattern_id == 1092u || pattern_id == 2090u || pattern_id == 3090u) {
        return GA_ARCH_HISAISHI_INNER_2ND;
    }
    return GA_ARCH_DROP_2_4;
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

static uint16_t ga_apply_bar_and_narrow_companion(
    uint16_t base_id,
    uint8_t bar_use,
    uint8_t narrow_mode
) {
    const ga_comp_voice_spec_t *spec = ga_comp_voice_spec_by_id(base_id);
    if (!spec) {
        return base_id;
    }
    if (bar_use == GA_DRUM_FILL && spec->fill_companion_id != 0u) {
        return spec->fill_companion_id;
    }
    if (bar_use == GA_DRUMS_OFF && spec->drums_off_id != 0u) {
        return spec->drums_off_id;
    }
    if (narrow_mode != 0u && spec->narrow_variant_id != 0u) {
        return spec->narrow_variant_id;
    }
    return base_id;
}

uint16_t ga_comp_map_afe_texture(
    uint8_t gk_index,
    uint16_t afe_tex_id,
    uint8_t lofi_role,
    uint8_t bar_use,
    uint8_t narrow_mode,
    uint8_t require_flow_whitelist
) {
    if (gk_index >= 10u) {
        return 0u;
    }

    const size_t n = ga_comp_pattern_count(gk_index);
    uint16_t chosen = 0u;

    /* Priority 1: Piano Flow whitelist (Pianosong ID 51 / E005 / E285 / Narrow 4080/4090) */
    if (require_flow_whitelist != 0u) {
        if (narrow_mode != 0u) {
            uint16_t nid = (uint16_t)(4000u + (uint16_t)gk_index * 10u);
            const ga_comp_voice_spec_t *ns = ga_comp_voice_spec_by_id(nid);
            if (ns && (ns->spec_flags & GA_SPEC_FLOW_WHITELIST_OK) != 0u) {
                return nid;
            }
        }
        for (size_t i = 0u; i < n; ++i) {
            const ga_comp_pattern_t *p = ga_comp_pattern_at(gk_index, i);
            const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
            if (p->bar_use == GA_REGULAR && s && (s->spec_flags & GA_SPEC_FLOW_WHITELIST_OK) != 0u) {
                chosen = p->pattern_id;
                break;
            }
        }
        if (chosen != 0u) {
            return ga_apply_bar_and_narrow_companion(chosen, bar_use, narrow_mode);
        }
        /* Cross-GK Piano Flow whitelist fallback -> AFE-08D (E005) or PT-08N */
        return narrow_mode ? 4080u : 1083u;
    }

    /* Priority 2: Lo-fi Dedicated Comp (ID 52 or explicit lofi_role) */
    if ((afe_tex_id == 52u || lofi_role != GA_LOFI_ROLE_ANY) && gk_index <= 1u) {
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
            return ga_apply_bar_and_narrow_companion(chosen, bar_use, narrow_mode);
        }
    }

    /* Priority 3: Exact primary_tex_id or secondary_tex_id match inside this GK */
    if (afe_tex_id < 53u && afe_tex_id != 50u) {
        for (size_t pass = 0u; pass < 2u && chosen == 0u; ++pass) {
            for (size_t i = 0u; i < n; ++i) {
                const ga_comp_pattern_t *p = ga_comp_pattern_at(gk_index, i);
                const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
                if (!s || p->bar_use != GA_REGULAR || (s->spec_flags & GA_SPEC_NARROW_FALLBACK)) {
                    continue;
                }
                if ((pass == 0u && s->primary_tex_id == afe_tex_id) ||
                    (pass == 1u && s->secondary_tex_id == afe_tex_id)) {
                    chosen = p->pattern_id;
                    break;
                }
            }
        }
        if (chosen != 0u) {
            return ga_apply_bar_and_narrow_companion(chosen, bar_use, narrow_mode);
        }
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
            if (fam == GA_FAM_ARP && s->entry_path == GA_PATH_GROUP_HEAD_HOOK) {
                chosen = p->pattern_id;
                break;
            }
            if (fam == GA_FAM_WASH && p->density == 0u) {
                chosen = p->pattern_id;
                break;
            }
            if (fam == GA_FAM_ANSWER && (s->min_attack_voices == 1u || p->density == 2u)) {
                chosen = p->pattern_id;
                break;
            }
        }
        if (chosen != 0u) {
            return ga_apply_bar_and_narrow_companion(chosen, bar_use, narrow_mode);
        }
    }

    /* Priority 5: Default GK primary pattern (1000 + gk * 10) */
    chosen = (uint16_t)(1000u + (uint16_t)gk_index * 10u);
    return ga_apply_bar_and_narrow_companion(chosen, bar_use, narrow_mode);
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

uint16_t ga_comp_select_pattern(
    const ga_comp_window_req_t *req,
    const ga_comp_state_t *st
) {
    if (!req || req->gk_index >= 10u) {
        return 0u;
    }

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

    /* Explicit pattern_id override from host */
    if (req->pattern_id != 0u && ga_comp_pattern_by_id(req->pattern_id) != NULL) {
        return ga_apply_bar_and_narrow_companion(req->pattern_id, req->bar_use, narrow_mode);
    }

    /* Keep section continuity across Fill / Drums-Off bars if group_root belongs to this GK */
    if (st && st->active_group_root_id != 0u && req->bar_use != GA_REGULAR) {
        const ga_comp_pattern_t *rp = ga_comp_pattern_by_id(st->active_group_root_id);
        if (rp && rp->gk_index == req->gk_index) {
            return ga_apply_bar_and_narrow_companion(st->active_group_root_id, req->bar_use, narrow_mode);
        }
    }

    /* Explicit AFE texture / Lo-fi role / Flow whitelist routing */
    if (req->preferred_afe_tex_id < 53u || req->lofi_role != GA_LOFI_ROLE_ANY ||
        req->require_flow_whitelist != 0u || req->pianosong_unknown_lead != 0u) {
        uint16_t mapped = ga_comp_map_afe_texture(
            req->gk_index,
            req->preferred_afe_tex_id,
            req->lofi_role,
            req->bar_use,
            narrow_mode,
            req->require_flow_whitelist
        );
        if (mapped != 0u) {
            return mapped;
        }
    }

    /* Auto-select by GK + density_hint + deterministic seed among regular patterns */
    const bool simple_mode = (req->density_hint & GA_DENSITY_SIMPLE_FLAG) != 0u;
    const uint8_t eff_density = (uint8_t)(req->density_hint & 0x7Fu);
    const size_t n = ga_comp_pattern_count(req->gk_index);
    uint8_t min_dens = 255u;
    bool has_low_mid = false;
    bool has_mid_high = false;
    for (size_t i = 0u; i < n; ++i) {
        const ga_comp_pattern_t *p = ga_comp_pattern_at(req->gk_index, i);
        const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
        if (!s || p->bar_use != GA_REGULAR || (s->spec_flags & GA_SPEC_NARROW_FALLBACK)) {
            continue;
        }
        if (req->exclude_straight_bossa && p->pattern_id == 1035u) continue;
        if (req->drum_row != 0u && (p->row_mask & req->drum_row) == 0u) {
            continue;
        }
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
        const ga_comp_voice_spec_t *s = ga_comp_voice_spec_by_id(p->pattern_id);
        if (!s || p->bar_use != GA_REGULAR || (s->spec_flags & GA_SPEC_NARROW_FALLBACK)) {
            continue;
        }
        if (req->exclude_straight_bossa && p->pattern_id == 1035u) continue;
        if (req->drum_row != 0u && (p->row_mask & req->drum_row) == 0u) {
            continue;
        }
        if (simple_mode && min_dens <= 2u && p->density > min_dens) {
            continue;
        }
        /* Prevent section-energy inversion: sparse tier-0 verses never pick busy d2 climax patterns,
         * and climax tier-2 choruses never collapse to sparse d0 pads. */
        if (!simple_mode) {
            if (eff_density == 0u && has_low_mid && p->density >= 2u) {
                continue;
            }
            if (eff_density >= 2u && has_mid_high && p->density == 0u) {
                continue;
            }
        }
        int d_diff = ga_iabs((int)p->density - (int)eff_density);
        uint32_t w = (uint32_t)p->weight_x10;
        if (d_diff == 0) {
            w = w * 4u;
        } else if (d_diff >= 2) {
            w = (w / 4u) + 1u;
        }
        candidates[cand_n] = p->pattern_id;
        weights[cand_n] = w;
        total_w += w;
        cand_n++;
    }

    uint16_t base_id = (uint16_t)(1000u + (uint16_t)req->gk_index * 10u);
    if (cand_n > 0u && total_w > 0u) {
        uint32_t pick = (req->seed * 2654435761u) % total_w;
        uint32_t acc = 0u;
        for (size_t i = 0u; i < cand_n; ++i) {
            acc += weights[i];
            if (pick < acc) {
                base_id = candidates[i];
                break;
            }
        }
    }
    return ga_apply_bar_and_narrow_companion(base_id, req->bar_use, narrow_mode);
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
    uint16_t attack = 0;
    for (uint8_t i = 0; i < ctx->phase1_count; ++i)
        attack |= 1u << (ctx->phase1_midis[i] % 12u);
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
    out->lh_inner_midi = GA_COMP_NO_MIDI;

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
    uint8_t solo_lh_bass = 0u;
    if (actual_bass == 0u && req->allow_lh_inner != 0u) {
        uint8_t bpc = (uint8_t)(req->chord.bass_pc % 12u);
        solo_lh_bass = (uint8_t)(36u + bpc); /* Solo / bassless LH bass anchor in C2..B2 */
    }
    uint8_t bass_floor = (actual_bass > 0u) ? actual_bass : solo_lh_bass;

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

    /* 5. Optional LH bass / inner guide (ONLY when allow_lh_inner == 1 and strictly safe against RH & Bass) */
    if (req->allow_lh_inner != 0u) {
        if (solo_lh_bass > 0u) {
            out->lh_inner_midi = (int16_t)solo_lh_bass;
        } else {
            uint8_t lh_lo = (actual_bass > 0u) ? (uint8_t)(actual_bass + 4u) : 43u;
            if (lh_lo < 43u) lh_lo = 43u;
            uint8_t lh_hi = (out->phase1_midis[0] > 45u) ? (uint8_t)(out->phase1_midis[0] - 3u) : 42u;
            if (lh_hi > eff_hi) lh_hi = eff_hi;
            if (lh_lo <= lh_hi) {
                int best_lh = GA_COMP_NO_MIDI;
                int best_lh_sc = -10000;
                for (uint8_t m = lh_lo; m <= lh_hi; ++m) {
                    uint8_t pc = (uint8_t)(m % 12u);
                    if (!ga_pc_in_mask(req->chord.stable_pc_mask, pc)) continue;
                    if (ga_is_b9_over_bass_for_chord(&req->chord, m, actual_bass)) continue;
                    bool clash = false;
                    for (uint8_t k = 0u; k < out->phase1_count; ++k) {
                        int g = ga_iabs((int)out->phase1_midis[k] - (int)m);
                        if (g == 1 || (g == 2 && m < 50u)) clash = true;
                        if ((g == 13 || g == 25) && !ga_is_allowed_dom_root_b9(&req->chord, m, out->phase1_midis[k])) clash = true;
                    }
                    for (uint8_t k = 0u; k < out->phase2_count; ++k) {
                        int g = ga_iabs((int)out->phase2_midis[k] - (int)m);
                        if (g == 1 || (g == 2 && m < 50u)) clash = true;
                        if ((g == 13 || g == 25) && !ga_is_allowed_dom_root_b9(&req->chord, m, out->phase2_midis[k])) clash = true;
                    }
                    if (clash) continue;
                    int sc = ga_berklee_pc_score(&req->chord, pc, 1) - ga_iabs((int)m - 50);
                    if (sc > best_lh_sc) {
                        best_lh_sc = sc;
                        best_lh = (int)m;
                    }
                }
                out->lh_inner_midi = (int16_t)best_lh;
            }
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
                    if (m >= out->phase1_midis[0]) sc += 10;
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
                           uint8_t count, uint8_t wanted, bool first_attack, uint8_t result[4]) {
    uint16_t guides = ga_comp_guide_mask(ch);
    /* On arrival play the descending fifth with the third. Subsequent
       dyads restore the 3/7 shell. Keep the same voice cap and register. */
    if (first_attack && wanted == 2 && count > 2 && ch->guide == (16u | 7u)) {
        uint16_t pair = (1u << ((ch->root_pc + 7u) % 12u));
        uint8_t third = ga_comp_third_or_sus(ch);
        if (third < 12) pair |= 1u << third;
        uint16_t present = 0;
        for (uint8_t i = 0; i < count; ++i) present |= 1u << (voices[i] % 12u);
        if (third < 12 && (present & pair) == pair) guides = pair;
    }
    uint8_t keep = 0, used = 0;
    for (uint8_t i = 0; i < count && used < wanted; ++i) {
        uint16_t bit = 1u << (voices[i] % 12u);
        if (guides & bit) {
            keep |= 1u << i;
            guides &= ~bit;
            ++used;
        }
    }
    uint16_t altered = ga_altered_mask(ch);
    for (uint8_t i = 0; i < count && used < wanted; ++i) {
        uint16_t bit = 1u << (voices[i] % 12u);
        if ((altered & bit) && !(keep & (1u << i))) {
            keep |= 1u << i;
            altered &= ~bit;
            ++used;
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
        : (v->lh_inner_midi > 0 ? (uint8_t)v->lh_inner_midi : 0u);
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
                                   .dur_units = (uint16_t)(stop - delay), .velocity = 54u };
    return held;
}

/* With a separate bassist, the wide-10th figure can still describe an arch
 * in the middle register. Use only stable written tones or guides and let a
 * finger rest when no safe step remains. Never double the bass or a held key. */
static int ga_lh_wave_pitch(const ga_comp_window_req_t *req, const ga_comp_voicing_result_t *v,
                            const ga_comp_note_out_t *notes, size_t count, uint16_t start) {
    const uint16_t at = req->bar_offset_units + start;
    const int target = at == 0u ? 48 : at < 1500u ? 54 : at <= 4500u ? 59 : 52;
    const uint16_t tones = req->chord.stable_pc_mask | ga_comp_guide_mask(&req->chord);
    int best = GA_COMP_NO_MIDI, cost = 100;
    for (uint8_t m = v->eff_lo; m <= v->eff_hi && m <= 60u; ++m) {
        uint8_t pc = m % 12u;
        if (m < req->lh_wave_floor || pc == req->actual_bass_midi % 12u || pc == req->chord.bass_pc ||
            !ga_pc_in_mask(tones & req->chord.chord_pc_mask, pc) ||
            (req->bass_avoid_keys & (1u << (m - 48u)))) continue;
        /* The Lo-Fi LH pickup releases before the RH enters. It belongs to
         * a different hand, so the RH 14-semitone grip limit does not span
         * these two attacks. Keep both b9 checks, the avoid mask and floor. */
        if (req->gk_index < 2u && !at && !count) {
            if (ga_pc_in_mask(req->chord.avoid_pc_mask, pc) ||
                ga_is_b9_over_bass_for_chord(&req->chord, m, req->actual_bass_midi)) continue;
        } else if (!ga_is_grace_safe(m, req, v, NULL, 0u, notes, count, start)) continue;
        bool occupied = false;
        for (size_t i = 0; i < count; ++i)
            if (notes[i].midi == m && notes[i].start_units + notes[i].dur_units > start) occupied = true;
        if (occupied) continue;
        int distance = ga_iabs((int)m - target);
        if (count && notes[count-1u].hand == GA_HAND_LH_ONLY && notes[count-1u].midi == m) distance += 12;
        if (distance < cost) { best = m; cost = distance; }
    }
    return best;
}

/* The quiet drum beat at the end of a piano fill belongs to the pianist.
 * Even simple mode keeps its four turnaround fingers, including the 4&. */
static bool ga_simple_keeps(const ga_comp_pattern_t *pat, uint16_t at) {
    return (at % 6000u) == 0u ||
        (pat->bar_use == GA_DRUM_FILL && pat->gk_index >= 8u && at % GA_COMP_UNITS_PER_BAR >= 9000u);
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
    const uint16_t pat_id = ga_comp_select_pattern(req, st);
    const ga_comp_pattern_t *pat = ga_comp_pattern_by_id(pat_id);
    const ga_comp_voice_spec_t *spec = ga_comp_voice_spec_by_id(pat_id);
    if (!pat || !spec) {
        if (out_meta) *out_meta = meta;
        return -1;
    }

    const ga_comp_voicing_arch_t arch = ga_comp_resolve_arch(req->gk_index, pat_id);
    meta.used_pattern_id = pat_id;
    meta.used_arch = (uint8_t)arch;

    /* 2. Build an effective request with pattern-derived voice pool if host left max_voices == 0.
     * Arpeggio/sparse patterns (norm_attack_voices 1..2) still need a >=3-voice harmonic pool
     * so ARP_UP/ROLL_DOWN/UPPER_DYAD express 3rd + 7th + altered tension cleanly. */
    ga_comp_window_req_t eff_req = *req;
    if (req->bass_at) {
        uint32_t straight = (uint32_t)req->song_bar * GA_COMP_UNITS_PER_BAR + req->bar_offset_units;
        eff_req.actual_bass_midi = req->bass_at(req->bass_ctx, straight);
        eff_req.bass_at = NULL;
        req = &eff_req;
    }
    if (eff_req.max_voices == 0u) {
        uint8_t pool_v = spec->norm_attack_voices;
        if (pool_v < 3u) {
            pool_v = (spec->max_attack_voices >= 3u) ? spec->max_attack_voices : 3u;
        }
        uint16_t altered = ga_altered_mask(&req->chord);
        uint16_t remaining = altered ? altered & (altered - 1u) : 0u;
        bool two_written_alterations = remaining && !(remaining & (remaining - 1u));
        if (two_written_alterations ||
            (spec->max_attack_voices >= 4u && altered && (remaining || req->chord.root_pc != req->chord.bass_pc)))
            pool_v = 4u;
        if (pool_v > 4u) {
            pool_v = 4u;
        }
        eff_req.max_voices = pool_v;
    }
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
    meta.fallback_level = meta.voicing.fallback_level;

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
    uint16_t rh_block_hits = 0u;
    uint16_t arp_step = 0u;
    uint16_t solo_step = 0u;
    const bool need_solo_bass = (req->actual_bass_midi == 0u && req->allow_lh_inner != 0u &&
                                 meta.voicing.lh_inner_midi >= 0);
    const bool simple_mode = (req->density_hint & GA_DENSITY_SIMPLE_FLAG) != 0u;
    const bool simple_thin_offbeats = simple_mode && (pat->event_count >= 7u) && (!req->pattern_id || req->planned_pattern);
    const bool backing = req->planned_pattern && !simple_mode && req->bar_use == GA_REGULAR &&
                         !(spec->spec_flags & GA_SPEC_NARROW_FALLBACK);
    bool emitted_lh_bass = false;
    bool first_rh = true;

    ga_comp_event_t response;
    const int resumed = ga_split_hold(req, pat, win_start_abs, &response);
    const ga_comp_gesture_t shell = { .gesture = GA_GEST_UPPER_DYAD, .voice_count = 2u };
    for (uint16_t e_idx = 0u; e_idx < pat->event_count; ++e_idx) {
        const ga_comp_event_t *e = e_idx == resumed ? &response : &pat->events[e_idx];
        /* Match event inside [win_start_abs, win_end_abs), supporting 24000u 2-bar wrap */
        int32_t rel_start = -1;
        if ((uint32_t)e->at_units >= win_start_abs && (uint32_t)e->at_units < win_end_abs) {
            rel_start = (int32_t)((uint32_t)e->at_units - win_start_abs);
        } else if (win_end_abs > 24000u && (uint32_t)e->at_units < (win_end_abs - 24000u)) {
            rel_start = (int32_t)((24000u - win_start_abs) + (uint32_t)e->at_units);
        }
        if (rel_start < 0 || (uint32_t)rel_start >= win_dur) {
            continue;
        }

        /* In simple mode, calm busier patterns (>=7 events / 2 bars) to Beat 1 & Beat 3 swells
         * while always keeping the window's first attack intact. */
        if (simple_thin_offbeats && written > 0u && !ga_simple_keeps(pat, e->at_units)) {
            continue;
        }

        const ga_comp_gesture_t *g = e_idx == resumed ? &shell : ga_comp_gesture_for_event(pat_id, e_idx);
        const uint8_t hand = g ? g->hand : (uint8_t)GA_HAND_RH_ONLY;
        uint8_t gest = g ? g->gesture : (uint8_t)GA_GEST_FULL_BLOCK;
        if (simple_mode && gest == GA_GEST_CRUSHED_GRACE) {
            gest = (uint8_t)GA_GEST_FULL_BLOCK;
        }
        const uint8_t g_gap_ms = g ? g->finger_gap_ms : 0u;
        const uint8_t g_flags = g ? g->flags : 0u;
        const uint8_t g_voices = g ? g->voice_count : spec->norm_attack_voices;

        const bool mid_wave = req->lh_wave_floor && req->actual_bass_midi && !req->allow_lh_inner &&
                              hand == GA_HAND_LH_ONLY && gest == GA_GEST_LH_10TH_STEP && (g_flags & 0x04u);
        if (hand == GA_HAND_LH_ONLY && !req->allow_lh_inner && !mid_wave) {
            continue;
        }

        const uint16_t start_u = (uint16_t)rel_start;
        uint32_t max_dur = win_dur - (uint32_t)start_u;
        uint32_t want_dur = (uint32_t)e->dur_units;
        if (simple_thin_offbeats) {
            /* Sustain smoothly across skipped offbeats until the next Beat-1/Beat-3 anchor or window end. */
            uint32_t next_kept = win_dur;
            for (uint16_t k = (uint16_t)(e_idx + 1u); k < pat->event_count; ++k) {
                const ga_comp_event_t *ne = &pat->events[k];
                int32_t nrel = -1;
                if ((uint32_t)ne->at_units >= win_start_abs && (uint32_t)ne->at_units < win_end_abs) {
                    nrel = (int32_t)((uint32_t)ne->at_units - win_start_abs);
                } else if (win_end_abs > 24000u && (uint32_t)ne->at_units < (win_end_abs - 24000u)) {
                    nrel = (int32_t)((24000u - win_start_abs) + (uint32_t)ne->at_units);
                }
                if (nrel > rel_start && (uint32_t)nrel < next_kept && ga_simple_keeps(pat, ne->at_units)) {
                    next_kept = (uint32_t)nrel;
                    break;
                }
            }
            if (req->bar_use == GA_DRUM_FILL && req->gk_index < 8u) {
                uint32_t abs_in_bar = (uint32_t)req->bar_offset_units + (uint32_t)start_u;
                if (abs_in_bar < 9000u) {
                    uint32_t fill_cap = (uint32_t)start_u + (9000u - abs_in_bar);
                    if (fill_cap < next_kept) {
                        next_kept = fill_cap;
                    }
                }
            }
            uint32_t span_dur = (next_kept > (uint32_t)start_u + 180u)
                ? (next_kept - (uint32_t)start_u - 120u)
                : want_dur;
            if (span_dur > want_dur) {
                want_dur = span_dur;
            }
            if (want_dur > 12000u) {
                want_dur = 12000u;
            }
        }
        uint16_t clipped_dur = (want_dur > max_dur) ? (uint16_t)max_dur : (uint16_t)want_dur;
        if (clipped_dur < 120u) {
            continue;
        }

        const uint8_t base_vel = ga_scale_event_vel(e->velocity, spec->style, req->phrase_bar_pos);
        const uint16_t gid = st->next_group_id++;
        uint8_t common_flags = 0u;
        if (g_flags & 0x02u) {
            common_flags |= GA_NOTE_RELEASE_BEFORE_SNARE;
        }

        /* Active Two-Phase voicing slice for this event */
        const uint8_t *v_ptr = (rh_block_hits == 0u) ? meta.voicing.phase1_midis : meta.voicing.phase2_midis;
        uint8_t v_n = (rh_block_hits == 0u) ? meta.voicing.phase1_count : meta.voicing.phase2_count;
        if (v_n == 0u) {
            v_ptr = meta.voicing.phase1_midis;
            v_n = meta.voicing.phase1_count;
        }

        const bool near_window_end = (e_idx != resumed && req->has_next_chord != 0u &&
                                      win_dur >= 3000u &&
                                      (uint32_t)start_u >= (win_dur - 2250u));

        /* Helper lambda-style emission per gesture kind */
        if (hand == GA_HAND_LH_ONLY) {
            const int pitch = mid_wave ? ga_lh_wave_pitch(req, &meta.voicing, out_notes, written, start_u)
                                       : meta.voicing.lh_inner_midi;
            if (pitch >= 0) {
                ga_comp_note_out_t n_out;
                n_out.midi = (uint8_t)pitch;
                n_out.velocity = ga_clamp_vel((int)base_vel - (mid_wave ? 14 : 4));
                n_out.voice_slot = 0u;
                n_out.hand = GA_HAND_LH_ONLY;
                n_out.start_units = start_u;
                n_out.dur_units = clipped_dur;
                if (mid_wave && e_idx + 1u < pat->event_count) {
                    const int gap = pat->events[e_idx + 1u].at_units - e->at_units;
                    if (gap > 120 && gap <= clipped_dur) n_out.dur_units = (uint16_t)(gap - 60);
                }
                n_out.group_id = gid;
                n_out.roll_offset_ms = 0;
                n_out.flags = (uint8_t)(GA_NOTE_GROUP_HEAD | common_flags);
                ga_push_note(out_notes, out_cap, &written, &total_gen, &n_out);
                emitted_lh_bass = true;
            }
            continue;
        }

        /* Ensure bassless / solo piano always grounds the chord with its LH bass (root or slash bass)
         * on the first attack of the window, even on pure RH-only patterns (e.g. PT-06DO/07DO/AFE-*). */
        bool has_head = false; /* This gesture only. emitted_lh_bass applies to the whole window. */
        if (need_solo_bass && !emitted_lh_bass && hand == GA_HAND_RH_ONLY && gest != GA_GEST_SOLO_TURNAROUND) {
            uint32_t lh_rem = win_dur - (uint32_t)start_u;
            if (req->bar_use == GA_DRUM_FILL) {
                uint32_t abs_in_bar = (uint32_t)req->bar_offset_units + (uint32_t)start_u;
                if (abs_in_bar < 9000u && (9000u - abs_in_bar) < lh_rem) {
                    lh_rem = 9000u - abs_in_bar;
                }
            }
            if (lh_rem < (uint32_t)clipped_dur) {
                lh_rem = (uint32_t)clipped_dur;
            }
            uint16_t lh_dur = (lh_rem > 12000u) ? 12000u : (uint16_t)lh_rem;
            ga_comp_note_out_t lh_out;
            lh_out.midi = (uint8_t)meta.voicing.lh_inner_midi;
            lh_out.velocity = ga_clamp_vel((int)base_vel - 6);
            lh_out.voice_slot = 0u;
            lh_out.hand = GA_HAND_LH_ONLY;
            lh_out.start_units = start_u;
            lh_out.dur_units = lh_dur;
            lh_out.group_id = gid;
            lh_out.roll_offset_ms = 0;
            lh_out.flags = (uint8_t)(GA_NOTE_GROUP_HEAD | common_flags);
            ga_push_note(out_notes, out_cap, &written, &total_gen, &lh_out);
            has_head = true;
            emitted_lh_bass = true;
        }

        /* A split-bar harmony can leave just one attack of a longer arpeggio.
         * State its guide shell on that first finger, then resume the written figure. */
        bool single = gest == GA_GEST_TOP_VOICE_ONLY || gest == GA_GEST_INNER_THUMB ||
                      gest == GA_GEST_ARP_UP || gest == GA_GEST_ROLL_DOWN || gest == GA_GEST_ALBERTI;
        if (first_rh && e_idx != resumed && gest != GA_GEST_SOLO_TURNAROUND &&
            (ga_altered_mask(&req->chord) || req->chord.root_pc != req->chord.bass_pc) &&
            v_n >= 3u &&
            (single || g_voices < v_n)) {
            /* State altered or slash harmony once before thinning its later responses. */
            gest = GA_GEST_FULL_BLOCK;
        } else if (first_rh && win_dur <= 2u * GA_COMP_UNITS_PER_BEAT && single && v_n >= 2u) {
            gest = GA_GEST_UPPER_DYAD;
        }
        const bool arrival = first_rh;
        first_rh = false;
        const unsigned phase = e->at_units % GA_COMP_UNITS_PER_BAR;
        const bool same = backing && rh_block_hits && v_n == meta.voicing.phase1_count &&
                          memcmp(v_ptr, meta.voicing.phase1_midis, v_n) == 0;

        const uint8_t single_flags = (uint8_t)(common_flags | (has_head ? 0u : GA_NOTE_GROUP_HEAD));
        if (gest == GA_GEST_INNER_THUMB) {
            uint8_t idx = (v_n >= 3u) ? 1u : 0u;
            ga_comp_note_out_t n_out;
            n_out.midi = v_ptr[idx];
            n_out.velocity = ga_clamp_vel((int)base_vel - 8);
            n_out.voice_slot = idx;
            n_out.hand = GA_HAND_RH_ONLY;
            n_out.start_units = start_u;
            n_out.dur_units = clipped_dur;
            n_out.group_id = gid;
            n_out.roll_offset_ms = 0;
            n_out.flags = single_flags;
            ga_push_note(out_notes, out_cap, &written, &total_gen, &n_out);
        } else if (gest == GA_GEST_TOP_VOICE_ONLY) {
            int16_t midi_sel = (int16_t)v_ptr[v_n - 1u];
            uint8_t extra_flag = 0u;
            if (near_window_end) {
                /* Option A: strictly use <=2st voice-led transition tone, or rest cleanly! */
                if (meta.voicing.transition_lead_midi == GA_COMP_NO_MIDI) {
                    continue;
                }
                midi_sel = meta.voicing.transition_lead_midi;
                extra_flag = GA_NOTE_TRANSITION;
            }
            ga_comp_note_out_t n_out;
            n_out.midi = (uint8_t)midi_sel;
            n_out.velocity = ga_clamp_vel((int)base_vel +
                (backing && !arrival && !extra_flag ? -3 : (backing && extra_flag ? 0 : 2)));
            n_out.voice_slot = (uint8_t)(v_n - 1u);
            n_out.hand = GA_HAND_RH_ONLY;
            n_out.start_units = start_u;
            n_out.dur_units = clipped_dur;
            n_out.group_id = gid;
            n_out.roll_offset_ms = 0;
            n_out.flags = (uint8_t)(single_flags | extra_flag);
            ga_push_note(out_notes, out_cap, &written, &total_gen, &n_out);
        } else if (gest == GA_GEST_ARP_UP || gest == GA_GEST_ROLL_DOWN || gest == GA_GEST_ALBERTI) {
            uint8_t p1_n = meta.voicing.phase1_count;
            uint8_t idx = (gest == GA_GEST_ARP_UP)
                ? (uint8_t)(arp_step % p1_n)
                : (uint8_t)((p1_n - 1u) - (arp_step % p1_n));
            if (gest == GA_GEST_ALBERTI) {
                const unsigned eighth = (e->at_units % GA_COMP_UNITS_PER_BAR) / 1500u;
                idx = eighth % 2u ? p1_n - 1u : (eighth % 4u ? p1_n / 2u : 0u);
            }
            arp_step++;
            ga_comp_note_out_t n_out;
            n_out.midi = meta.voicing.phase1_midis[idx];
            n_out.velocity = ga_clamp_vel((int)base_vel + (idx == (uint8_t)(p1_n - 1u) ? (backing ? 0 : 3) : -2));
            n_out.voice_slot = idx;
            n_out.hand = GA_HAND_RH_ONLY;
            n_out.start_units = start_u;
            n_out.dur_units = clipped_dur;
            n_out.group_id = gid;
            n_out.roll_offset_ms = 0;
            n_out.flags = single_flags;
            ga_push_note(out_notes, out_cap, &written, &total_gen, &n_out);
        } else if (gest == GA_GEST_SOLO_TURNAROUND) {
            /* GK-08/09 Beat-4 piano solo turnaround strictly inside [eff_lo, eff_hi] */
            uint8_t p1_n = meta.voicing.phase1_count;
            uint8_t idx = (uint8_t)(solo_step % p1_n);
            solo_step++;
            uint8_t midi_sel = meta.voicing.phase1_midis[idx];
            uint8_t extra_flag = 0u;
            if (near_window_end && solo_step == 3u &&
                meta.voicing.transition_lead_midi == (int16_t)midi_sel &&
                meta.voicing.phase2_count > 0u) {
                uint8_t p2_top = meta.voicing.phase2_midis[meta.voicing.phase2_count - 1u];
                if (p2_top != midi_sel) {
                    midi_sel = p2_top;
                }
            }
            if (near_window_end && solo_step >= 4u && meta.voicing.transition_lead_midi != GA_COMP_NO_MIDI) {
                midi_sel = (uint8_t)meta.voicing.transition_lead_midi;
                extra_flag = GA_NOTE_TRANSITION;
            }
            ga_comp_note_out_t n_out;
            n_out.midi = midi_sel;
            n_out.velocity = ga_clamp_vel((int)base_vel + 2);
            n_out.voice_slot = idx;
            n_out.hand = GA_HAND_RH_ONLY;
            n_out.start_units = start_u;
            n_out.dur_units = clipped_dur;
            n_out.group_id = gid;
            n_out.roll_offset_ms = 0;
            n_out.flags = (uint8_t)(single_flags | extra_flag);
            ga_push_note(out_notes, out_cap, &written, &total_gen, &n_out);
        } else if (gest == GA_GEST_UPPER_DYAD) {
            const uint8_t *dyad_ptr = v_ptr;
            uint8_t dyad_n = v_n;
            uint8_t want_n = (g && g_voices >= 2u && g_voices <= v_n) ? g_voices : ((v_n >= 2u) ? 2u : 1u);
            if (req->max_voices > 0u && req->max_voices < want_n) {
                want_n = req->max_voices;
            }
            uint8_t dyad[4];
            ga_reduce_grip(&req->chord, v_ptr, v_n, want_n, !rh_block_hits, dyad);
            dyad_ptr = dyad;
            dyad_n = want_n;
            uint8_t extra_flag = 0u;
            if (near_window_end && meta.voicing.transition_count >= 2u) {
                dyad_ptr = meta.voicing.transition_midis;
                dyad_n = meta.voicing.transition_count;
                if (dyad_n > want_n) dyad_n = want_n;
                extra_flag = GA_NOTE_TRANSITION;
            }
            if (hand == GA_HAND_BOTH && req->allow_lh_inner != 0u && meta.voicing.lh_inner_midi >= 0) {
                ga_comp_note_out_t lh_out;
                lh_out.midi = (uint8_t)meta.voicing.lh_inner_midi;
                lh_out.velocity = ga_clamp_vel((int)base_vel - 5);
                lh_out.voice_slot = 0u;
                lh_out.hand = GA_HAND_LH_ONLY;
                lh_out.start_units = start_u;
                lh_out.dur_units = clipped_dur;
                lh_out.group_id = gid;
                lh_out.roll_offset_ms = 0;
                lh_out.flags = (uint8_t)(GA_NOTE_GROUP_HEAD | common_flags | extra_flag);
                ga_push_note(out_notes, out_cap, &written, &total_gen, &lh_out);
                has_head = true;
                emitted_lh_bass = true;
            }
            for (uint8_t i = 0; i < dyad_n; ++i) {
                uint8_t ord = i;
                uint8_t n_flags = (uint8_t)(common_flags | extra_flag);
                if (!has_head && ord == 0u) {
                    n_flags |= GA_NOTE_GROUP_HEAD;
                    has_head = true;
                } else if (g_gap_ms > 0u) {
                    n_flags |= GA_NOTE_ROLL_MEMBER;
                }
                ga_comp_note_out_t n_out;
                n_out.midi = dyad_ptr[i];
                int touch = backing && !extra_flag
                    ? ga_backing_touch(req->gk_index, phase, arrival, false, i, dyad_n)
                    : (i == (uint8_t)(dyad_n - 1u) ? 3 : -3);
                n_out.velocity = ga_clamp_vel((int)base_vel + touch);
                n_out.voice_slot = i;
                n_out.hand = GA_HAND_RH_ONLY;
                n_out.start_units = start_u;
                n_out.dur_units = clipped_dur;
                n_out.group_id = gid;
                n_out.roll_offset_ms = (g_gap_ms > 0u) ? (int16_t)(ord * g_gap_ms) : 0;
                n_out.flags = n_flags;
                ga_push_note(out_notes, out_cap, &written, &total_gen, &n_out);
            }
            rh_block_hits++;
        } else {
            /* GA_GEST_FULL_BLOCK, GA_GEST_ROLL_UP, GA_GEST_QUARTAL_CLUSTER, GA_GEST_CRUSHED_GRACE, GA_GEST_LH_10TH_STEP(BOTH) */
            uint8_t emit_n = v_n;
            if (g && g_voices < emit_n && gest != GA_GEST_ROLL_UP && gest != GA_GEST_FULL_BLOCK) {
                emit_n = g_voices;
            }
            if (req->max_voices > 0u && req->max_voices < emit_n) {
                emit_n = req->max_voices;
            }
            /* On the established Lo-Fi hook, leave the kick its transient.
             * Only reduce an unchanged block to its guides. A new harmony
             * (including a split bar) or a changed phase-2 colour stays whole. */
            const bool lofi_reply = same && gest == GA_GEST_FULL_BLOCK &&
                ((pat_id == 1000u && (phase == 4500u || phase == 7500u)) ||
                 (pat_id == 1012u && (phase == 7500u || phase == 10500u)));
            if (lofi_reply && emit_n > 2u) emit_n = 2u;
            if (lofi_reply && pat_id == 1000u && phase == 4500u && max_dur > GA_COMP_UNITS_PER_BEAT) {
                /* PT-00A: warmer 2& in bar one, shorter before bar two's 3&.
                 * Keep the original cutoff when a new harmony arrives by
                 * 3& so the phrasing pass won't bridge that rest. */
                clipped_dur = e->at_units < GA_COMP_UNITS_PER_BAR ? 2250u : 1800u;
            }
            if (emit_n == 0u) emit_n = 1u;
            uint8_t reduced[4];
            if (emit_n < v_n) {
                ga_reduce_grip(&req->chord, v_ptr, v_n, emit_n, !rh_block_hits, reduced);
                v_ptr = reduced;
            }

            /* Optional diatonic crushed grace note before block (authored or tasteful mid-bar Neo-Soul/Ballad flick) */
            const uint8_t d_tier = (uint8_t)(req->density_hint & 0x03u);
            const bool style_mid_grace = (
                !simple_mode &&
                gest != GA_GEST_CRUSHED_GRACE &&
                d_tier >= 1u &&
                (req->gk_index == 4u || req->gk_index == 5u || req->gk_index == 7u) &&
                rh_block_hits == 1u && start_u >= 3000u && emit_n >= 3u &&
                ((req->song_bar + req->chord.root_pc) % 2u) == 0u
            );
            if ((gest == GA_GEST_CRUSHED_GRACE || style_mid_grace) && emit_n >= 1u) {
                uint8_t anchor = v_ptr[emit_n - 1u];
                int grace_m = ga_pick_diatonic_grace(
                    anchor, req, &meta.voicing, v_ptr, emit_n, out_notes, written, start_u
                );
                if (grace_m != GA_COMP_NO_MIDI) {
                    ga_comp_note_out_t g_out;
                    g_out.midi = (uint8_t)grace_m;
                    g_out.velocity = ga_clamp_vel((int)base_vel - (gest == GA_GEST_CRUSHED_GRACE ? 14 : 16));
                    g_out.voice_slot = (uint8_t)(emit_n - 1u);
                    g_out.hand = GA_HAND_RH_ONLY;
                    g_out.start_units = start_u;
                    g_out.dur_units = (clipped_dur < 420u) ? clipped_dur : 420u;
                    g_out.group_id = gid;
                    g_out.roll_offset_ms = (gest == GA_GEST_CRUSHED_GRACE) ? -28 : -22;
                    g_out.flags = (uint8_t)(GA_NOTE_GRACE | common_flags);
                    ga_push_note(out_notes, out_cap, &written, &total_gen, &g_out);
                }
            }

            /* Optional synchronized LH inner guide on GA_HAND_BOTH if host allows it */
            if (hand == GA_HAND_BOTH && req->allow_lh_inner != 0u && meta.voicing.lh_inner_midi >= 0) {
                ga_comp_note_out_t lh_out;
                lh_out.midi = (uint8_t)meta.voicing.lh_inner_midi;
                lh_out.velocity = ga_clamp_vel((int)base_vel - 5);
                lh_out.voice_slot = 0u;
                lh_out.hand = GA_HAND_LH_ONLY;
                lh_out.start_units = start_u;
                lh_out.dur_units = clipped_dur;
                lh_out.group_id = gid;
                lh_out.roll_offset_ms = 0;
                lh_out.flags = (uint8_t)(GA_NOTE_GROUP_HEAD | common_flags);
                ga_push_note(out_notes, out_cap, &written, &total_gen, &lh_out);
                has_head = true;
                emitted_lh_bass = true;
            }

            const bool is_roll = (gest == GA_GEST_ROLL_UP || (g_gap_ms > 0u && gest != GA_GEST_CRUSHED_GRACE));
            uint8_t gap_ms = is_roll ? g_gap_ms : 0u;
            /* Natural style-authentic wrist micro-roll on strong/sustained multi-finger chords
             * (8..14ms per finger: cleanly above SAM5504's 5ms scan & keeps 3-4 note span <= 36 ticks). */
            if (gap_ms == 0u && gest != GA_GEST_CRUSHED_GRACE && emit_n >= 2u) {
                bool strong_or_long = (rh_block_hits == 0u || clipped_dur >= 2800u || (e->at_units % 6000u) == 0u);
                if (req->gk_index >= 8u) {
                    gap_ms = strong_or_long ? (req->chord.is_final_chord ? 14u : 12u) : 8u;
                } else if (req->gk_index == 5u || req->gk_index == 7u || req->gk_index <= 1u) {
                    gap_ms = strong_or_long ? 11u : 0u;
                } else if (rh_block_hits == 0u && clipped_dur >= 2200u) {
                    gap_ms = (req->gk_index == 4u) ? 10u : (req->gk_index == 6u ? 9u : 8u);
                }
            }
            const bool lyrical_bal = (req->gk_index >= 7u || req->gk_index == 5u || req->gk_index == 1u);
            /* AFE-00E holds through beat three. Keep the complete roll and
             * the source notes for voice leading, then release the colour
             * finger early. Keep the two guide fingers under the melody. */
            const bool long_reply = same && pat_id == 1004u && phase == 4500u &&
                                    emit_n >= 3u && clipped_dur > 2250u;
            uint8_t held_pair[4];
            if (long_reply) ga_reduce_grip(&req->chord, v_ptr, emit_n, 2u, false, held_pair);

            for (uint8_t i = 0u; i < emit_n; ++i) {
                int v_adj = lyrical_bal
                    ? ((i == (uint8_t)(emit_n - 1u)) ? +6 : (i == 0u ? -3 : -6))
                    : ((i == (uint8_t)(emit_n - 1u)) ? +4 : (i == 0u ? -2 : -5));
                if (backing) v_adj = ga_backing_touch(req->gk_index, phase, arrival, same, i, emit_n);
                uint8_t n_flags = common_flags;
                if (!has_head && i == 0u) {
                    n_flags |= GA_NOTE_GROUP_HEAD;
                    has_head = true;
                } else if (gap_ms > 0u) {
                    n_flags |= GA_NOTE_ROLL_MEMBER;
                }
                if ((g_flags & 0x01u) && req->has_next_chord != 0u &&
                    ga_pc_in_mask(req->next_chord.chord_pc_mask, (uint8_t)(v_ptr[i] % 12u))) {
                    n_flags |= GA_NOTE_CROSS_TIE_OK;
                }

                ga_comp_note_out_t n_out;
                n_out.midi = v_ptr[i];
                n_out.velocity = ga_clamp_vel((int)base_vel + v_adj);
                n_out.voice_slot = i;
                n_out.hand = GA_HAND_RH_ONLY;
                n_out.start_units = start_u;
                n_out.dur_units = clipped_dur;
                if (long_reply && v_ptr[i] != held_pair[0] && v_ptr[i] != held_pair[1])
                    n_out.dur_units = 2250u;
                n_out.group_id = gid;
                n_out.roll_offset_ms = (int16_t)((uint16_t)i * (uint16_t)gap_ms);
                n_out.flags = n_flags;
                ga_push_note(out_notes, out_cap, &written, &total_gen, &n_out);
            }
            rh_block_hits++;
            /* Lyrical Hisaishi/Sakamoto/Slow-Jam oblique inner-voice breath on long unbroken pads (>= 2.8 beats) */
            if (!simple_mode && d_tier >= 1u && rh_block_hits == 1u &&
                (req->gk_index >= 7u || req->gk_index == 5u) &&
                !req->chord.is_final_chord && req->bar_use == GA_REGULAR &&
                start_u < 1500u && clipped_dur >= 8400u && emit_n >= 3u) {
                bool has_mid_event = false;
                for (uint16_t k = (uint16_t)(e_idx + 1u); k < pat->event_count; ++k) {
                    const ga_comp_event_t *ne = &pat->events[k];
                    int32_t nrel = -1;
                    if ((uint32_t)ne->at_units >= win_start_abs && (uint32_t)ne->at_units < win_end_abs) {
                        nrel = (int32_t)((uint32_t)ne->at_units - win_start_abs);
                    } else if (win_end_abs > 24000u && (uint32_t)ne->at_units < (win_end_abs - 24000u)) {
                        nrel = (int32_t)((24000u - win_start_abs) + (uint32_t)ne->at_units);
                    }
                    if (nrel > (int32_t)start_u && nrel < (int32_t)(start_u + 7500u)) {
                        has_mid_event = true;
                        break;
                    }
                }
                if (!has_mid_event) {
                    uint16_t ob_start = (uint16_t)(start_u + 6000u);
                    uint16_t ob_dur = (uint16_t)(clipped_dur - 6000u);
                    int ob_midi = GA_COMP_NO_MIDI;
                    for (uint8_t pi = 0u; pi < meta.voicing.phase2_count; ++pi) {
                        uint8_t cand = meta.voicing.phase2_midis[pi];
                        if (cand >= 48u && cand + 2u <= v_ptr[emit_n - 1u] &&
                            ga_pc_in_mask(req->chord.chord_pc_mask, (uint8_t)(cand % 12u)) &&
                            ga_is_grace_safe(cand, req, &meta.voicing, v_ptr, emit_n, out_notes, written, ob_start)) {
                            ob_midi = (int)cand;
                            break;
                        }
                    }
                    if (ob_midi == GA_COMP_NO_MIDI && v_ptr[1] >= 48u && v_ptr[1] + 2u <= meta.voicing.eff_hi &&
                        ga_pc_in_mask(req->chord.chord_pc_mask, (uint8_t)(v_ptr[1] % 12u))) {
                        ob_midi = (int)v_ptr[1];
                    }
                    if (ob_midi != GA_COMP_NO_MIDI && ob_dur >= 900u) {
                        ga_comp_note_out_t ob_out;
                        ob_out.midi = (uint8_t)ob_midi;
                        ob_out.velocity = ga_clamp_vel((int)base_vel - 15);
                        ob_out.voice_slot = 1u;
                        ob_out.hand = GA_HAND_RH_ONLY;
                        ob_out.start_units = ob_start;
                        ob_out.dur_units = ob_dur;
                        ob_out.group_id = st->next_group_id++;
                        ob_out.roll_offset_ms = 0;
                        ob_out.flags = (uint8_t)(GA_NOTE_GROUP_HEAD | common_flags);
                        ga_push_note(out_notes, out_cap, &written, &total_gen, &ob_out);
                    }
                }
            }
        }
    }

    /* 5. Level-3 Minimal Pattern Fallback when short intra-bar window had 0 pattern hits */
    if (total_gen == 0u && req->window_dur_units >= 750u) {
        uint16_t fb_start = 0u;
        uint16_t abs_in_bar = (uint16_t)((req->bar_offset_units + fb_start) % 12000u);
        uint16_t step_bit = (uint16_t)(1u << ((abs_in_bar / 750u) & 15u));
        bool on_avoid = (k_gk_avoid_masks[req->gk_index] & step_bit) != 0u;
        if (on_avoid && req->window_dur_units >= 2250u) {
            fb_start = 1500u;
            abs_in_bar = (uint16_t)((req->bar_offset_units + fb_start) % 12000u);
            step_bit = (uint16_t)(1u << ((abs_in_bar / 750u) & 15u));
            on_avoid = (k_gk_avoid_masks[req->gk_index] & step_bit) != 0u;
        }
        if (on_avoid && req->window_dur_units >= 1500u) {
            fb_start = 750u;
            abs_in_bar = (uint16_t)((req->bar_offset_units + fb_start) % 12000u);
            step_bit = (uint16_t)(1u << ((abs_in_bar / 750u) & 15u));
            on_avoid = (k_gk_avoid_masks[req->gk_index] & step_bit) != 0u;
        }
        if (!on_avoid) {
            uint16_t fb_dur = (uint16_t)(req->window_dur_units - fb_start);
            if (fb_dur > 3000u) fb_dur = 3000u;
            uint16_t gid = st->next_group_id++;
            uint8_t fb_vel = ga_scale_event_vel(k_style_default_vel[spec->style], spec->style, req->phrase_bar_pos);
            if (need_solo_bass) {
                ga_comp_note_out_t lh_out;
                lh_out.midi = (uint8_t)meta.voicing.lh_inner_midi;
                lh_out.velocity = ga_clamp_vel((int)fb_vel - 6);
                lh_out.voice_slot = 0u;
                lh_out.hand = GA_HAND_LH_ONLY;
                lh_out.start_units = fb_start;
                lh_out.dur_units = fb_dur;
                lh_out.group_id = gid;
                lh_out.roll_offset_ms = 0;
                lh_out.flags = GA_NOTE_GROUP_HEAD;
                ga_push_note(out_notes, out_cap, &written, &total_gen, &lh_out);
            }
            for (uint8_t i = 0u; i < meta.voicing.phase1_count; ++i) {
                ga_comp_note_out_t n_out;
                n_out.midi = meta.voicing.phase1_midis[i];
                n_out.velocity = ga_clamp_vel((int)fb_vel + (i == (uint8_t)(meta.voicing.phase1_count - 1u) ? 2 : -3));
                n_out.voice_slot = i;
                n_out.hand = GA_HAND_RH_ONLY;
                n_out.start_units = fb_start;
                n_out.dur_units = fb_dur;
                n_out.group_id = gid;
                n_out.roll_offset_ms = 0;
                n_out.flags = (!need_solo_bass && i == 0u) ? GA_NOTE_GROUP_HEAD : 0u;
                ga_push_note(out_notes, out_cap, &written, &total_gen, &n_out);
            }
            meta.fallback_level = GA_FALLBACK_MINIMAL_PATTERN;
        } else {
            meta.fallback_level = GA_FALLBACK_REST;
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

    /* 7. Update cross-window voice-leading & section continuity state */
    memcpy(st->prev_midis, meta.voicing.phase1_midis, meta.voicing.phase1_count);
    st->prev_count = meta.voicing.phase1_count;
    st->prev_arch = (uint8_t)arch;
    if (req->bar_use == GA_REGULAR) {
        st->active_pattern_id = pat_id;
        st->active_group_root_id = spec->group_root_id;
    }

    meta.note_count = written;
    meta.total_generated = total_gen;
    if (out_meta) {
        *out_meta = meta;
    }
    return (int)written;
}
