/**
 * ============================================================================
 * Drum Performer V2 — Standalone Live-Drummer Engine (TS prototype, C17-ready)
 * ============================================================================
 * Keeps AFE's 20-kit kick/bass-lock skeleton intact while replacing the entire
 * fill, micro-fill, dropout/entry, and human-feel performance layers with a
 * clean, table-driven, 5ms-transport-aware drummer model:
 *
 *   Layer 1 · Phrase Director   (section context, restraint, entry/crash, drop)
 *   Layer 2 · Micro-Fill & Ghost (true ghost_snare, Bar 2/6 lifts, Jazz comping)
 *   Layer 3 · Kit-Aware & Swing-Native Fill Bank (true triplets, zero mismatch)
 *   Layer 4 · 5ms-Aware Human Feel & Moeller Dynamics (pocket + phrase breath)
 *
 * All output is pure standard MIDI note intent (Note-On/Off + velocity) for
 * ESP32-S3 + SAM5504 DREAM (5ms transport step) with zero WebAudio DSP hacks.
 */
import type { BarFillKind, DrumScoreHit, GrooveDrumKitSpec } from './corpus100';
import { LIGHT_PIECES } from './sectionArrangement';
import type {
  BarDirective,
  DrumPiece,
  GrooveContract,
  GrooveModeId,
  RhythmAlignmentRole,
} from './types';

// ---------------------------------------------------------------------------
// 1. Kit Timbre Classification & Deterministic Sub-RNG
// ---------------------------------------------------------------------------

export type KitTimbreFamily =
  | 'brush'         // GM PC 40 Brush Kit (GK-02B, 03A, 03B, 05B, 08B)
  | 'electro'       // GM PC 24 Electro / PC 25 TR-808 (GK-01A, 06B-PC24)
  | 'jazz_kit'      // GM PC 32 Jazz Kit (GK-02A)
  | 'rim_acoustic'  // Acoustic kit whose backbeat is side_stick (GK-00B, 01B, 04B, 09B)
  | 'full_acoustic'; // Full acoustic kit with snare backbeat (GK-00A, 04A, 05A, 06A, 07A/B, 08A, 09A)

export function classifyKitTimbre(kit: GrooveDrumKitSpec, activeProgram: number): KitTimbreFamily {
  if (activeProgram === 40) return 'brush';
  if (activeProgram === 24 || activeProgram === 25) return 'electro';
  if (activeProgram === 32) return 'jazz_kit';
  if (kit.snarePiece === 'side_stick') return 'rim_acoustic';
  return 'full_acoustic';
}

function createPerformerRng(seed: number): () => number {
  let s = (seed >>> 0) || 0x4452554d;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicHash(seed: number, bar: number, salt: number): number {
  let x = (seed ^ Math.imul(bar + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39) >>> 0;
  return (x ^ (x >>> 15)) >>> 0;
}

// ---------------------------------------------------------------------------
// 2. 5ms-Aware Human Feel Profiles & Moeller Dynamics (Const RODATA Tables)
// ---------------------------------------------------------------------------

interface DrumFeelProfile {
  /** Extra ms offset on syncopated/non-downbeat kicks (negative = slight push). */
  readonly kickOffbeatMs: number;
  /** Extra ms offset on timekeeper downbeats (Jazz ride sits slightly on top!). */
  readonly hatDownbeatMs: number;
  /** Extra ms offset on offbeat hats/rides (Lo-Fi/R&B dusty lazy drag). */
  readonly hatOffbeatMs: number;
  /** Extra ms offset on ghost notes beyond half-snare layback. */
  readonly ghostExtraMs: number;
  /** Deterministic 4-bar phrase micro-drift in ms (creates organic breathing). */
  readonly phraseDriftMs: readonly [number, number, number, number];
  /** Bounded per-hit human jitter amplitude in ms (0 on Beat-1 kick anchor). */
  readonly jitterMs: number;
  /** Global kick velocity multiplier (feathers Jazz Brush & Cinematic kits). */
  readonly kickVelScale: number;
}

const DRUM_FEEL_PROFILES: Record<GrooveModeId, DrumFeelProfile> = {
  boombap: {
    kickOffbeatMs: -3,
    hatDownbeatMs: 1,
    hatOffbeatMs: 5,
    ghostExtraMs: 2,
    phraseDriftMs: [0, 2, -1, 2],
    jitterMs: 2.5,
    kickVelScale: 0.94,
  },
  lofi_halftime: {
    kickOffbeatMs: -2,
    hatDownbeatMs: 1,
    hatOffbeatMs: 6,
    ghostExtraMs: 2,
    phraseDriftMs: [0, 2, -1, 3],
    jitterMs: 3.0,
    kickVelScale: 0.90,
  },
  jazz: {
    kickOffbeatMs: 1,
    hatDownbeatMs: -2,
    hatOffbeatMs: 2,
    ghostExtraMs: 2,
    phraseDriftMs: [0, 1, -1, 1],
    jitterMs: 2.5,
    kickVelScale: 0.95,
  },
  jazz_bossa: {
    kickOffbeatMs: 1,
    hatDownbeatMs: 0,
    hatOffbeatMs: 3,
    ghostExtraMs: 2,
    phraseDriftMs: [0, 1, 0, 2],
    jitterMs: 2.5,
    kickVelScale: 0.68, // Feathering kick for Bill Evans / Ahmad Jamal 2-Feel Brush Trio
  },
  rnb: {
    kickOffbeatMs: -3,
    hatDownbeatMs: 1,
    hatOffbeatMs: 4,
    ghostExtraMs: 2,
    phraseDriftMs: [0, 1, -1, 2],
    jitterMs: 2.0,
    kickVelScale: 0.96,
  },
  rnb_halftime: {
    kickOffbeatMs: -2,
    hatDownbeatMs: 1,
    hatOffbeatMs: 5,
    ghostExtraMs: 2,
    phraseDriftMs: [0, 2, -1, 2],
    jitterMs: 2.5,
    kickVelScale: 0.94,
  },
  pop: {
    kickOffbeatMs: -1,
    hatDownbeatMs: 0,
    hatOffbeatMs: 2,
    ghostExtraMs: 1,
    phraseDriftMs: [0, 1, -1, 1],
    jitterMs: 1.5,
    kickVelScale: 0.98,
  },
  pop_16th_ballad: {
    kickOffbeatMs: 0,
    hatDownbeatMs: 1,
    hatOffbeatMs: 3,
    ghostExtraMs: 1,
    phraseDriftMs: [0, 1, 0, 2],
    jitterMs: 2.0,
    kickVelScale: 0.95,
  },
  pianosong: {
    kickOffbeatMs: 1,
    hatDownbeatMs: 1,
    hatOffbeatMs: 3,
    ghostExtraMs: 2,
    phraseDriftMs: [0, 1, -1, 2],
    jitterMs: 2.0,
    kickVelScale: 0.80,
  },
  pianosong_cinematic: {
    kickOffbeatMs: 1,
    hatDownbeatMs: 1,
    hatOffbeatMs: 3,
    ghostExtraMs: 2,
    phraseDriftMs: [0, 1, -1, 2],
    jitterMs: 2.0,
    kickVelScale: 0.84, // Chamber/cinematic pulse instead of hard rock kick
  },
};

// Moeller 4-beat wrist contour across 16 steps (Beat 1 strongest, 2 & 4 yield to snare)
const MOELLER_HAT_DELTA: readonly number[] = [
  +5, -6, -2, -4, // Beat 1: 1, 1e, 1&, 1a
  -3, -6, +2, -3, // Beat 2: 2, 2e, 2&, 2a
  +2, -6, -1, -4, // Beat 3: 3, 3e, 3&, 3a
  -4, -6, +3, -2, // Beat 4: 4, 4e, 4&, 4a
];

// Jazz Ride Spang-a-Lang accent contour (iconic push on Beats 2 & 4)
const JAZZ_RIDE_DELTA: readonly number[] = [
  +1, -6, -2, -4,
  +6, -6, -2, -2,
   0, -6, -2, -4,
  +7, -6,  0, -2,
];

const PHRASE_BAR_VEL_DELTA: readonly [number, number, number, number] = [+3, 0, +1, +2];

// ---------------------------------------------------------------------------
// 3. Layer 1 — Phrase Director (Context-Aware Fill / Entry / Stop Planning)
// ---------------------------------------------------------------------------

export type FillPlanMode =
  | 'none'
  | 'micro_tail'     // 0.5-beat subtle tail (cutStep=14, preserves Beat 4 snare!)
  | 'light_pickup'   // gentle fill_in into stripped verse (cutStep=12)
  | 'phrase_1beat'   // 1-beat musical turnaround (cutStep=12)
  | 'section_2beat'  // 1.5–2 beat high-energy section climb (cutStep=8 or 10)
  | 'stop_drop'      // Beat-3 full-band stop hit + dramatic air + optional 4& pickup
  | 'quiet_taper';   // bar before tacet/outro: gentle decrescendo, zero jarring fill

export interface PlannedDrumFillV2 {
  readonly variation: number;  // 0..7 recipe index (never 0-locked on bar 4/8)
  readonly cutStep: number;    // straight 16th takeover step (8, 10, 12, 14, or 16)
  readonly bandStop: boolean;  // ensemble stop-time before Beat 4
  readonly mode: FillPlanMode;
}

export interface BarContextMeta {
  readonly drum: BarDirective['drum'];
  readonly entry?: boolean;
  readonly energy: number;
  readonly fill: BarFillKind;
  readonly section: number;
  readonly nextDrum?: BarDirective['drum'];
  readonly nextEntry?: boolean;
  readonly nextEnergy?: number;
  readonly nextIsOutro?: boolean;
  readonly prevDrum?: BarDirective['drum'];
  readonly prevFill?: BarFillKind;
  readonly barInSection: number;
  readonly sectionBars: number;
}

export function planDrumFillV2(
  kit: GrooveDrumKitSpec,
  bar: number,
  kind: BarFillKind,
  seed: number,
  simple: boolean,
  ctx?: {
    drum?: BarDirective['drum'];
    nextDrum?: BarDirective['drum'];
    nextEntry?: boolean;
    nextIsOutro?: boolean;
    energy?: number;
    sectionEnd?: boolean;
  }
): PlannedDrumFillV2 {
  const drum = ctx?.drum ?? 'groove';
  const nextDrum = ctx?.nextDrum;
  const nextIsOutro = !!ctx?.nextIsOutro;
  const isFillIn = drum === 'fill_in';
  const isPiano = kit.groove === 'pianosong' || kit.groove === 'pianosong_cinematic';

  // 1. Beat-3 Ensemble Stop-Hit Drop (preserves written Beat-3 bridge chord!)
  if (drum === 'drum_drop') {
    const h = deterministicHash(seed, bar, 11);
    return Object.freeze({
      variation: h % 4,
      cutStep: 8,
      bandStop: false, // drum_drop manages its own Beat-3 stop at 2.75b
      mode: 'stop_drop',
    });
  }

  // 2. Never blast a fill into a quiet tacet section or silent outro!
  if (kind > 0 && !isFillIn && (nextDrum === 'tacet' || (nextIsOutro && nextDrum === 'stripped'))) {
    return Object.freeze({
      variation: 0,
      cutStep: 16,
      bandStop: false,
      mode: 'quiet_taper',
    });
  }

  if (kind === 0) {
    return Object.freeze({
      variation: 0,
      cutStep: 16,
      bandStop: false,
      mode: 'none',
    });
  }

  // 3. Simple mode: clean, restrained 1-beat turnaround only
  if (simple) {
    if (isPiano) {
      return Object.freeze({ variation: 0, cutStep: 12, bandStop: false, mode: 'phrase_1beat' });
    }
    return Object.freeze({
      variation: 0,
      cutStep: 12,
      bandStop: false,
      mode: isFillIn && nextDrum === 'stripped' ? 'light_pickup' : 'phrase_1beat',
    });
  }

  // 4. PianoSong Cantabile vs Cinematic
  if (isPiano) {
    if (kit.groove === 'pianosong') {
      // Cantabile keeps Beat 4 open for solo piano turnaround
      return Object.freeze({ variation: 0, cutStep: 12, bandStop: false, mode: 'phrase_1beat' });
    }
    // Cinematic: on section climb (fill=2 into groove/drive), give a warm orchestral Beat 3 lift
    const bigClimb = kind === 2 && (nextDrum === 'drive' || nextDrum === 'groove' || ctx?.nextEntry);
    return Object.freeze({
      variation: bigClimb ? 1 : 0,
      cutStep: bigClimb ? 8 : 12,
      bandStop: false,
      mode: bigClimb ? 'section_2beat' : 'phrase_1beat',
    });
  }

  // 5. Intro / Tacet fill_in entering a quiet stripped verse -> gentle pickup!
  if (isFillIn && nextDrum === 'stripped') {
    const h = deterministicHash(seed, bar, 17);
    return Object.freeze({
      variation: h % 3,
      cutStep: 12,
      bandStop: false,
      mode: 'light_pickup',
    });
  }

  // 6. Musical restraint on mid-phrase bar 4 (fill === 1, not a section boundary):
  //    ~38% of mid-phrase bar 4s use a crisp 0.5-beat micro-tail (preserving Beat 4 snare!),
  //    avoiding robotic metronomic full fills every 4 bars!
  const hMode = deterministicHash(seed, bar, 23);
  const hVar = deterministicHash(seed, bar, 37);
  if (kind === 1 && !ctx?.sectionEnd && !isFillIn && (hMode % 100) < 38) {
    return Object.freeze({
      variation: hVar % 4,
      cutStep: 14,
      bandStop: false,
      mode: 'micro_tail',
    });
  }

  // 7. Section climb (fill === 2) into full groove/drive:
  //    Mix expressive 2-beat turnarounds (50%), tight 1-beat showcase fills (38%),
  //    and tasteful full-band stop-time breaks (12% on non-jazz grooves).
  if (kind === 2 && !isFillIn && nextDrum !== 'stripped') {
    const roll = hMode % 100;
    const allowBandStop = kit.groove !== 'jazz' && kit.groove !== 'jazz_bossa';
    if (allowBandStop && roll < 12) {
      return Object.freeze({
        variation: hVar % 3,
        cutStep: 12,
        bandStop: true,
        mode: 'phrase_1beat',
      });
    }
    if (roll < 64) {
      const cut = kit.groove === 'boombap' || kit.groove === 'lofi_halftime' || kit.groove === 'rnb_halftime'
        ? (hVar % 2 === 0 ? 8 : 10)
        : 8;
      return Object.freeze({
        variation: hVar % 4,
        cutStep: cut,
        bandStop: false,
        mode: 'section_2beat',
      });
    }
    return Object.freeze({
      variation: hVar % 5,
      cutStep: 12,
      bandStop: false,
      mode: 'phrase_1beat',
    });
  }

  // 8. Standard 1-beat phrase fill or fill_in into groove/drive
  return Object.freeze({
    variation: hVar % 5,
    cutStep: 12,
    bandStop: false,
    mode: 'phrase_1beat',
  });
}

// ---------------------------------------------------------------------------
// 4. Layer 3 — Kit-Aware & Swing-Native Fill Vocabulary Bank
// ---------------------------------------------------------------------------

interface FillStroke {
  readonly beat: number;      // 0..4 beat in bar (may be exact triplet like 3.3333!)
  readonly piece: DrumPiece;
  readonly vel: number;
  readonly dur: number;
  readonly unwarped?: boolean; // true = exact triplet/swung coordinate, bypass linear 8th-swing distortion
}

const f = (beat: number, piece: DrumPiece, vel: number, dur = 0.22, unwarped = false): FillStroke =>
  ({ beat, piece, vel, dur, unwarped });

/** Resolve timbre-safe piece palette for a kit so Brush never hits rock toms and 808 never hits acoustic toms. */
function kitPalette(kit: GrooveDrumKitSpec, timbre: KitTimbreFamily) {
  const mainSnare: DrumPiece =
    timbre === 'brush'
      ? (kit.snarePiece === 'brush_tap' ? 'brush_tap' : 'brush_slap')
      : timbre === 'rim_acoustic'
        ? 'side_stick'
        : kit.snarePiece;
  const softSnare: DrumPiece =
    timbre === 'brush'
      ? 'brush_tap'
      : timbre === 'rim_acoustic'
        ? 'side_stick'
        : timbre === 'electro'
          ? 'side_stick'
          : 'ghost_snare';
  const hiVoice: DrumPiece =
    timbre === 'brush'
      ? 'brush_tap'
      : timbre === 'electro'
        ? 'clap'
        : timbre === 'rim_acoustic'
          ? 'side_stick'
          : 'tom_hi';
  const midVoice: DrumPiece =
    timbre === 'brush'
      ? 'brush_slap'
      : timbre === 'electro'
        ? mainSnare
        : timbre === 'rim_acoustic'
          ? 'side_stick'
          : 'tom_mid';
  const loVoice: DrumPiece =
    timbre === 'brush'
      ? 'brush_swirl'
      : timbre === 'electro'
        ? 'kick'
        : timbre === 'rim_acoustic'
          ? (kit.groove === 'boombap' || kit.groove === 'lofi_halftime' ? 'side_stick' : 'tom_low')
          : 'tom_low';
  const openTop: DrumPiece = kit.openTopPiece; // respects ride-only kits!
  const top: DrumPiece = kit.topPiece;
  const bellOrTop: DrumPiece = top === 'ride' && timbre !== 'brush' ? 'ride_bell' : top;
  const kickCap = timbre === 'brush' ? 68 : timbre === 'jazz_kit' ? 74 : 96;
  return { mainSnare, softSnare, hiVoice, midVoice, loVoice, openTop, top, bellOrTop, kickCap };
}

function buildFillStrokes(
  kit: GrooveDrumKitSpec,
  timbre: KitTimbreFamily,
  plan: PlannedDrumFillV2,
  recipeIdx: number,
  isFillIn: boolean
): FillStroke[] {
  const p = kitPalette(kit, timbre);
  const k = (v: number) => Math.min(p.kickCap, v);
  const g = kit.groove;

  // --- PianoSong Cantabile vs Cinematic (preserves FILL_PIANO_NEGATIVE_SPACE on Beat 4 & fill_in!) ---
  if (g === 'pianosong') return [];
  if (g === 'pianosong_cinematic') {
    if (isFillIn) return [];
    if (plan.mode === 'section_2beat') {
      // Orchestral chamber lift on Beat 3 & 3&, finishing cleanly before Beat 4 solo piano turnaround
      return [
        f(2.0, 'tom_low', 56, 0.36),
        f(2.5, 'tom_low', 64, 0.30),
      ];
    }
    return [];
  }

  // --- Mode A: Gentle Light Pickup (Intro fill_in -> stripped verse) ---
  // Always anchors Beat 4 (3.0) with soft kick + top/rim so Bass Beat-4 entry locks 0ms with drums!
  if (plan.mode === 'light_pickup') {
    if (g === 'jazz' || g === 'jazz_bossa' || timbre === 'brush') {
      const r = recipeIdx % 3;
      if (r === 0) return [f(3.0, 'kick', k(54), 0.24, true), f(3.0, p.top, 60, 0.24, true), f(3.0, 'pedal_hat', 52, 0.14, true), f(3.667, p.softSnare, 56, 0.20, true)];
      if (r === 1) return [f(3.0, 'kick', k(54), 0.24, true), f(3.0, p.softSnare, 54, 0.20, true), f(3.333, p.softSnare, 46, 0.18, true), f(3.667, p.mainSnare, 62, 0.22, true)];
      return [f(3.0, 'kick', k(54), 0.24, true), f(3.0, p.top, 58, 0.22, true), f(3.333, p.softSnare, 50, 0.18, true), f(3.667, 'kick', k(58), 0.20, true)];
    }
    const r = recipeIdx % 3;
    const isSwungEighth = g === 'boombap' || g === 'lofi_halftime';
    const tail = isSwungEighth ? 3.833 : 3.75;
    if (r === 0) return [f(3.0, 'kick', k(64), 0.24, isSwungEighth), f(3.0, p.softSnare, 56, 0.20, isSwungEighth), f(3.5, p.openTop, 56, 0.28), f(tail, 'kick', k(72), 0.22, isSwungEighth)];
    if (r === 1) return [f(3.0, 'kick', k(64), 0.24, isSwungEighth), f(3.0, 'side_stick', 66, 0.20, isSwungEighth), f(3.5, 'side_stick', 72, 0.20), f(tail, 'kick', k(74), 0.22, isSwungEighth)];
    return [f(3.0, 'kick', k(64), 0.24, isSwungEighth), f(3.0, p.top, 60, 0.18, isSwungEighth), f(3.5, p.softSnare, 60, 0.20), f(tail, 'kick', k(70), 0.22, isSwungEighth)];
  }

  // --- Mode B: Beat-3 Ensemble Stop-Hit Drop (drum_drop) ---
  if (plan.mode === 'stop_drop') {
    const out: FillStroke[] = [
      // Beat 3 crisp stop-hit aligned WITH the written Beat-3 bridge chord!
      f(2.0, 'kick', k(94), 0.32),
      f(2.0, p.mainSnare, 88, 0.26),
    ];
    if (timbre === 'full_acoustic' || timbre === 'electro') {
      out.push(f(2.0, p.openTop, 62, 0.28));
    } else {
      out.push(f(2.0, p.top, 66, 0.26));
    }
    // 50% crisp pickup on 4&/4a after 1.5 beats of clean air; 50% pure dramatic silence into Beat 1!
    const r = recipeIdx % 4;
    const isSwungEighth = g === 'boombap' || g === 'lofi_halftime';
    if (r === 0) {
      out.push(f(3.5, p.openTop, 60, 0.28), f(isSwungEighth ? 3.833 : 3.75, 'kick', k(86), 0.22, isSwungEighth));
    } else if (r === 1) {
      if (isSwungEighth) {
        out.push(f(3.667, p.softSnare, 52, 0.18, true), f(3.833, 'kick', k(84), 0.20, true));
      } else {
        out.push(f(3.5, p.softSnare, 54, 0.18), f(3.75, p.mainSnare, 84, 0.22));
      }
    }
    return out;
  }

  // --- Mode C: 0.5-Beat Micro-Tail (cutStep=14, KEEPS Beat 4 backbeat!) ---
  if (plan.mode === 'micro_tail') {
    const r = recipeIdx % 4;
    if (g === 'jazz' || g === 'jazz_bossa') {
      if (r === 0) return [f(3.667, p.mainSnare, 68, 0.20, true)];
      if (r === 1) return [f(3.667, p.bellOrTop, 70, 0.22, true), f(3.667, 'kick', k(58), 0.20, true)];
      if (r === 2) return [f(3.667, p.softSnare, 54, 0.18, true), f(3.833, p.mainSnare, 66, 0.18, true)];
      return [f(3.667, p.top, 66, 0.20, true), f(3.667, p.softSnare, 58, 0.20, true)];
    }
    if (g === 'boombap' || g === 'lofi_halftime') {
      if (r === 0) return [f(3.667, 'kick', k(76), 0.20, true), f(3.833, 'kick', k(86), 0.20, true)];
      if (r === 1) return [f(3.5, p.openTop, 58, 0.28), f(3.833, 'kick', k(82), 0.20, true)];
      if (r === 2) return [f(3.667, p.softSnare, 46, 0.16, true), f(3.833, p.mainSnare, 80, 0.20, true)];
      return [f(3.667, p.mainSnare, 78, 0.20, true), f(3.833, 'kick', k(84), 0.20, true)];
    }
    // R&B / Pop straight & 16th-swung (keep 3.50 open for Bass 4& pickup, kick lands cleanly on 3.75!)
    if (r === 0) return [f(3.5, p.openTop, 62, 0.28), f(3.75, 'kick', k(84), 0.20)];
    if (r === 1) return [f(3.5, p.softSnare, 48, 0.16), f(3.75, p.mainSnare, 84, 0.22)];
    if (r === 2) return [f(3.5, p.softSnare, 46, 0.16), f(3.75, 'kick', k(86), 0.20)];
    return [f(3.5, p.loVoice, 82, 0.22), f(3.75, 'kick', k(86), 0.20)];
  }

  // --- Mode D: Band-Stop 1-Beat Break (after Beat 1-3 stop at 2.90b) ---
  if (plan.bandStop) {
    const r = recipeIdx % 3;
    if (g === 'boombap' || g === 'lofi_halftime') {
      if (r === 0) return [f(3.333, p.softSnare, 46, 0.16, true), f(3.667, p.mainSnare, 88, 0.22, true), f(3.833, 'kick', k(88), 0.20, true)];
      if (r === 1) return [f(3.5, p.openTop, 60, 0.28), f(3.833, 'kick', k(86), 0.20, true)];
      return [f(3.0, p.mainSnare, 86, 0.24, true), f(3.667, 'kick', k(80), 0.20, true), f(3.833, 'kick', k(88), 0.20, true)];
    }
    if (r === 0) return [f(3.25, p.softSnare, 46, 0.16), f(3.5, p.mainSnare, 86, 0.22), f(3.75, 'kick', k(90), 0.20)];
    if (r === 1) return [f(3.5, p.openTop, 64, 0.28), f(3.75, 'kick', k(88), 0.20)];
    return [f(3.0, p.mainSnare, 90, 0.22), f(3.5, p.loVoice, 86, 0.24), f(3.75, 'kick', k(90), 0.20)];
  }

  // --- Mode E: 1.5–2 Beat High-Energy Section Turnaround (section_2beat) ---
  if (plan.mode === 'section_2beat') {
    const r = recipeIdx % 4;
    switch (g) {
      case 'boombap':
      case 'lofi_halftime':
        if (plan.cutStep === 8) {
          if (r % 2 === 0) {
            // Iconic Boom-Bap Beat-3 Stop + Swung Triplet Pickup
            return [
              f(2.0, 'kick', k(92), 0.30, true),
              f(2.0, p.mainSnare, 86, 0.24, true),
              f(3.0, p.softSnare, 48, 0.16, true),
              f(3.333, p.mainSnare, 78, 0.20, true),
              f(3.667, p.mainSnare, 90, 0.22, true),
              f(3.833, 'kick', k(88), 0.20, true),
            ];
          }
          // Swung Hip-Hop Double-Bar Roll
          return [
            f(2.0, 'kick', k(88), 0.26, true),
            f(2.667, p.mainSnare, 78, 0.22, true),
            f(3.0, p.mainSnare, 86, 0.22, true),
            f(3.333, p.softSnare, 44, 0.16, true),
            f(3.667, p.openTop, 60, 0.26, true),
            f(3.833, 'kick', k(88), 0.20, true),
          ];
        }
        // cutStep = 10 (Beat 3& start)
        return [
          f(2.62, p.mainSnare, 78, 0.20, true),
          f(3.0, p.softSnare, 46, 0.16, true),
          f(3.333, p.mainSnare, 82, 0.20, true),
          f(3.667, p.loVoice, 84, 0.24, true),
          f(3.833, 'kick', k(88), 0.20, true),
        ];

      case 'jazz':
        // True Bebop 2-beat Triplet Conversation (unwarped exact triplets!)
        if (r === 0) {
          return [
            f(2.0, p.top, 74, 0.22, true),
            f(2.333, p.softSnare, 56, 0.18, true),
            f(2.667, p.hiVoice, 70, 0.20, true),
            f(3.0, p.mainSnare, 74, 0.22, true),
            f(3.0, 'pedal_hat', 56, 0.14, true),
            f(3.333, p.midVoice, 70, 0.20, true),
            f(3.667, p.mainSnare, 78, 0.22, true),
            f(3.833, 'kick', k(64), 0.18, true),
          ];
        }
        if (r === 1) {
          return [
            f(2.0, p.mainSnare, 70, 0.22, true),
            f(2.0, 'kick', k(64), 0.24, true),
            f(2.667, p.mainSnare, 72, 0.20, true),
            f(3.0, p.bellOrTop, 74, 0.22, true),
            f(3.0, 'pedal_hat', 58, 0.14, true),
            f(3.333, p.hiVoice, 72, 0.20, true),
            f(3.667, p.loVoice, 74, 0.22, true),
            f(3.833, p.mainSnare, 76, 0.20, true),
          ];
        }
        if (r === 2) {
          // 6-stroke triplet roll on Beat 4 after Beat 3 accent
          return [
            f(2.0, p.top, 74, 0.24, true),
            f(2.667, p.mainSnare, 70, 0.20, true),
            f(3.0, p.mainSnare, 74, 0.18, true),
            f(3.167, p.softSnare, 42, 0.14, true),
            f(3.333, p.softSnare, 46, 0.14, true),
            f(3.5, p.hiVoice, 70, 0.18, true),
            f(3.667, p.mainSnare, 78, 0.20, true),
            f(3.833, 'kick', k(64), 0.18, true),
          ];
        }
        return [
          f(2.0, p.bellOrTop, 74, 0.22, true),
          f(2.333, p.mainSnare, 64, 0.18, true),
          f(2.667, p.mainSnare, 72, 0.20, true),
          f(3.0, 'pedal_hat', 58, 0.14, true),
          f(3.333, p.hiVoice, 68, 0.20, true),
          f(3.667, p.mainSnare, 76, 0.22, true),
        ];

      case 'jazz_bossa':
        // Pure Brush 2-beat Triplet Swirl (never heavy toms!)
        if (r % 2 === 0) {
          return [
            f(2.0, 'brush_swirl', 62, 0.45, true),
            f(2.667, 'brush_tap', 56, 0.18, true),
            f(3.0, 'brush_tap', 60, 0.18, true),
            f(3.0, 'pedal_hat', 54, 0.14, true),
            f(3.333, 'brush_tap', 48, 0.16, true),
            f(3.667, 'brush_slap', 68, 0.22, true),
            f(3.833, 'kick', k(58), 0.18, true),
          ];
        }
        return [
          f(2.0, p.top, 60, 0.30, true),
          f(2.333, 'brush_tap', 50, 0.16, true),
          f(2.667, 'side_stick', 62, 0.18, true),
          f(3.0, 'brush_swirl', 64, 0.36, true),
          f(3.0, 'pedal_hat', 54, 0.14, true),
          f(3.667, 'brush_tap', 66, 0.20, true),
        ];

      case 'rnb':
      case 'rnb_halftime':
        if (timbre === 'brush') {
          return [
            f(2.5, 'brush_swirl', 60, 0.34, true),
            f(3.0, 'brush_tap', 64, 0.18, true),
            f(3.333, 'brush_tap', 50, 0.16, true),
            f(3.667, 'brush_slap', 70, 0.22, true),
            f(3.833, 'kick', k(68), 0.20, true),
          ];
        }
        if (r === 0) {
          // Gospel 16th-Triplet Linear Cascade!
          return [
            f(2.0, p.mainSnare, 84, 0.24, true),
            f(2.667, 'kick', k(82), 0.20, true),
            f(3.0, p.mainSnare, 88, 0.18, true),
            f(3.167, p.softSnare, 40, 0.14, true),
            f(3.333, p.hiVoice, 78, 0.18, true),
            f(3.5, p.loVoice, 84, 0.20, true),
            f(3.667, 'kick', k(86), 0.18, true),
            f(3.833, 'kick', k(92), 0.18, true),
          ];
        }
        if (r === 1) {
          // Questlove Pocket Linear 2-Beat
          return [
            f(2.5, 'kick', k(82), 0.20),
            f(2.75, p.softSnare, 46, 0.16),
            f(3.0, p.mainSnare, 88, 0.22),
            f(3.25, p.softSnare, 42, 0.16),
            f(3.5, p.loVoice, 86, 0.24),
            f(3.75, 'kick', k(92), 0.20),
          ];
        }
        if (r === 2) {
          // Syncopated Broken 16th + Open Hat Lift
          return [
            f(2.0, 'kick', k(86), 0.24),
            f(2.5, p.mainSnare, 80, 0.20),
            f(2.75, 'kick', k(80), 0.18),
            f(3.0, p.softSnare, 46, 0.16),
            f(3.25, p.mainSnare, 84, 0.20),
            f(3.5, p.openTop, 64, 0.26),
            f(3.75, 'kick', k(90), 0.20),
          ];
        }
        return [
          f(2.5, p.softSnare, 48, 0.16),
          f(2.75, p.mainSnare, 82, 0.20),
          f(3.0, 'kick', k(84), 0.20),
          f(3.25, p.hiVoice, 78, 0.20),
          f(3.5, p.loVoice, 86, 0.22),
          f(3.75, 'kick', k(90), 0.20),
        ];

      case 'pop':
      case 'pop_16th_ballad':
      default:
        if (timbre === 'electro') {
          return [
            f(2.0, 'kick', k(88), 0.22),
            f(2.5, p.mainSnare, 82, 0.20),
            f(3.0, p.mainSnare, 88, 0.18),
            f(3.25, 'kick', k(84), 0.18),
            f(3.5, 'clap', 88, 0.20),
            f(3.75, p.mainSnare, 94, 0.22),
          ];
        }
        if (r === 0) {
          // Studio 2-Beat Snare-to-Tom Cascade
          return [
            f(2.0, 'kick', k(86), 0.24),
            f(2.5, p.mainSnare, 82, 0.20),
            f(2.75, p.softSnare, 46, 0.16),
            f(3.0, p.hiVoice, 84, 0.20),
            f(3.25, p.midVoice, 88, 0.20),
            f(3.5, p.loVoice, 92, 0.24),
            f(3.75, 'kick', k(94), 0.20),
          ];
        }
        if (r === 1) {
          // Iconic Ballad 2-Beat Triplet Tom Cascade!
          return [
            f(2.0, p.mainSnare, 86, 0.24, true),
            f(2.333, p.hiVoice, 80, 0.22, true),
            f(2.667, p.midVoice, 84, 0.22, true),
            f(3.0, p.midVoice, 86, 0.22, true),
            f(3.333, p.loVoice, 90, 0.24, true),
            f(3.667, p.loVoice, 94, 0.26, true),
            f(3.667, 'kick', k(90), 0.22, true),
          ];
        }
        if (r === 2) {
          // Broken-16th 3-3-2 Syncopated Stadium Push
          return [
            f(2.0, p.mainSnare, 84, 0.22),
            f(2.25, p.softSnare, 44, 0.16),
            f(2.5, 'kick', k(82), 0.20),
            f(2.75, p.mainSnare, 86, 0.20),
            f(3.0, p.hiVoice, 84, 0.20),
            f(3.5, p.loVoice, 90, 0.24),
            f(3.75, p.mainSnare, 94, 0.22),
          ];
        }
        // Linear K-S-T-K Chorus Launch
        return [
          f(2.0, 'kick', k(86), 0.22),
          f(2.5, p.mainSnare, 84, 0.20),
          f(3.0, p.mainSnare, 88, 0.20),
          f(3.25, 'kick', k(84), 0.18),
          f(3.5, p.hiVoice, 86, 0.20),
          f(3.75, p.loVoice, 92, 0.24),
        ];
    }
  }

  // --- Mode F: Standard 1-Beat Turnaround (phrase_1beat, cutStep=12) ---
  const r = recipeIdx % 5;
  switch (g) {
    case 'boombap':
      // 100% Swung-Triplet / 8th vocabulary (ZERO limping 16ths, ZERO rock toms!)
      if (r === 0) return [f(3.0, p.mainSnare, 88, 0.22, true), f(3.333, p.softSnare, 42, 0.16, true), f(3.667, p.mainSnare, 84, 0.22, true), f(3.833, 'kick', k(86), 0.20, true)];
      if (r === 1) return [f(3.0, p.mainSnare, 88, 0.24, true), f(3.667, 'kick', k(80), 0.20, true), f(3.833, 'kick', k(88), 0.20, true)];
      if (r === 2) return [f(3.0, p.mainSnare, 86, 0.22, true), f(3.5, p.openTop, 60, 0.28), f(3.833, 'kick', k(86), 0.20, true)];
      if (r === 3) return [f(3.0, p.softSnare, 46, 0.16, true), f(3.333, p.mainSnare, 78, 0.20, true), f(3.667, p.mainSnare, 90, 0.22, true), f(3.833, 'kick', k(86), 0.20, true)];
      return [f(3.0, 'side_stick', 74, 0.20, true), f(3.333, p.softSnare, 42, 0.16, true), f(3.667, 'kick', k(82), 0.20, true), f(3.833, p.mainSnare, 86, 0.20, true)];

    case 'lofi_halftime':
      // Halftime backbeat is Beat 3: keep Beat 4 free of heavy main snare (use rim/ghost/tom/open_hat/kick!)
      if (r === 0) return [f(3.0, 'side_stick', 68, 0.20, true), f(3.667, 'kick', k(74), 0.20, true), f(3.833, 'kick', k(84), 0.20, true)];
      if (r === 1) return [f(3.0, p.softSnare, 50, 0.18, true), f(3.5, p.openTop, 58, 0.28), f(3.833, 'kick', k(82), 0.20, true)];
      if (r === 2) return [f(3.0, p.top, 56, 0.18, true), f(3.333, 'side_stick', 66, 0.20, true), f(3.667, p.loVoice, 76, 0.22, true), f(3.833, 'kick', k(82), 0.20, true)];
      if (r === 3) return [f(3.0, p.softSnare, 48, 0.16, true), f(3.333, p.loVoice, 74, 0.24, true), f(3.667, 'kick', k(82), 0.20, true)];
      return [f(3.0, 'side_stick', 68, 0.20, true), f(3.333, p.top, 50, 0.16, true), f(3.667, p.softSnare, 54, 0.18, true), f(3.833, 'kick', k(82), 0.20, true)];

    case 'jazz':
      // 100% True Jazz Triplet / Swung 8th (unwarped!)
      if (r === 0) return [f(3.0, p.top, 74, 0.22, true), f(3.0, 'pedal_hat', 58, 0.14, true), f(3.333, p.softSnare, 58, 0.18, true), f(3.667, p.mainSnare, 74, 0.22, true)];
      if (r === 1) return [f(3.0, p.top, 72, 0.22, true), f(3.0, 'pedal_hat', 56, 0.14, true), f(3.333, p.hiVoice, 68, 0.20, true), f(3.667, p.mainSnare, 76, 0.22, true), f(3.833, 'kick', k(62), 0.18, true)];
      if (r === 2) return [f(3.0, p.bellOrTop, 74, 0.22, true), f(3.0, 'pedal_hat', 56, 0.14, true), f(3.333, p.softSnare, 48, 0.16, true), f(3.667, p.bellOrTop, 70, 0.20, true), f(3.667, p.mainSnare, 72, 0.20, true)];
      if (r === 3) return [f(3.0, p.mainSnare, 72, 0.18, true), f(3.167, p.softSnare, 40, 0.14, true), f(3.333, p.softSnare, 44, 0.14, true), f(3.5, p.hiVoice, 68, 0.18, true), f(3.667, p.mainSnare, 76, 0.20, true), f(3.833, 'kick', k(62), 0.18, true)];
      return [f(3.0, p.mainSnare, 68, 0.22, true), f(3.0, 'pedal_hat', 56, 0.14, true), f(3.333, p.hiVoice, 68, 0.20, true), f(3.667, p.loVoice, 72, 0.22, true)];

    case 'jazz_bossa':
      // Pure Brush Triplet Vocabulary
      if (r === 0) return [f(3.0, 'brush_swirl', 58, 0.40, true), f(3.0, 'pedal_hat', 54, 0.14, true), f(3.333, 'brush_tap', 52, 0.18, true), f(3.667, 'brush_tap', 64, 0.20, true)];
      if (r === 1) return [f(3.0, 'brush_tap', 58, 0.18, true), f(3.0, 'pedal_hat', 52, 0.14, true), f(3.333, 'brush_tap', 44, 0.16, true), f(3.667, 'brush_slap', 66, 0.22, true), f(3.833, 'kick', k(56), 0.18, true)];
      if (r === 2) return [f(3.0, 'side_stick', 60, 0.18, true), f(3.0, 'pedal_hat', 52, 0.14, true), f(3.333, 'brush_tap', 46, 0.16, true), f(3.667, 'brush_swirl', 64, 0.30, true)];
      if (r === 3) return [f(3.0, p.top, 60, 0.24, true), f(3.0, 'pedal_hat', 54, 0.14, true), f(3.667, 'brush_tap', 64, 0.20, true), f(3.833, 'kick', k(56), 0.18, true)];
      return [f(3.0, 'brush_tap', 56, 0.18, true), f(3.333, 'brush_swirl', 54, 0.26, true), f(3.667, 'brush_tap', 66, 0.20, true)];

    case 'rnb':
      if (r === 0) return [f(3.0, p.mainSnare, 90, 0.22), f(3.25, p.softSnare, 42, 0.16), f(3.5, 'kick', k(84), 0.20), f(3.75, p.mainSnare, 88, 0.22)];
      if (r === 1) return [f(3.0, p.mainSnare, 86, 0.18, true), f(3.167, p.softSnare, 38, 0.14, true), f(3.333, p.hiVoice, 74, 0.18, true), f(3.5, p.loVoice, 82, 0.20, true), f(3.667, 'kick', k(84), 0.18, true), f(3.833, 'kick', k(90), 0.18, true)];
      if (r === 2) return [f(3.0, p.mainSnare, 88, 0.22), f(3.25, p.softSnare, 44, 0.16), f(3.5, p.openTop, 62, 0.28), f(3.75, 'kick', k(88), 0.20)];
      if (r === 3) return [f(3.0, p.softSnare, 46, 0.16), f(3.25, p.mainSnare, 80, 0.20), f(3.5, p.loVoice, 84, 0.24), f(3.75, 'kick', k(88), 0.20)];
      return [f(3.0, 'kick', k(82), 0.20), f(3.25, p.softSnare, 42, 0.16), f(3.5, p.mainSnare, 86, 0.22), f(3.75, p.openTop, 62, 0.26)];

    case 'rnb_halftime':
      if (timbre === 'brush') {
        if (r % 2 === 0) return [f(3.0, 'brush_swirl', 56, 0.32, true), f(3.333, 'brush_tap', 48, 0.16, true), f(3.667, 'ride', 64, 0.24, true), f(3.833, 'kick', k(68), 0.20, true)];
        return [f(3.0, 'side_stick', 62, 0.18, true), f(3.333, 'brush_tap', 48, 0.16, true), f(3.667, 'brush_slap', 68, 0.22, true), f(3.833, 'kick', k(66), 0.20, true)];
      }
      // Halftime backbeat is Beat 3: keep Beat 4 lush with ghost/rim/toms/open-hat/kick (no double main snare!)
      if (r === 0) return [f(3.0, p.softSnare, 48, 0.16), f(3.25, 'side_stick', 68, 0.18), f(3.5, p.openTop, 62, 0.28), f(3.75, 'kick', k(86), 0.20)];
      if (r === 1) return [f(3.0, p.hiVoice, 72, 0.20), f(3.25, p.softSnare, 42, 0.16), f(3.5, p.loVoice, 80, 0.24), f(3.75, 'kick', k(86), 0.20)];
      if (r === 2) return [f(3.0, p.softSnare, 44, 0.16, true), f(3.333, p.hiVoice, 74, 0.20, true), f(3.667, p.loVoice, 82, 0.22, true), f(3.833, 'kick', k(86), 0.20, true)];
      if (r === 3) return [f(3.0, 'side_stick', 72, 0.18), f(3.25, 'kick', k(80), 0.20), f(3.5, p.softSnare, 48, 0.16), f(3.75, 'kick', k(86), 0.20)];
      return [f(3.0, p.softSnare, 46, 0.16), f(3.5, p.loVoice, 80, 0.24), f(3.75, 'kick', k(84), 0.20)];

    case 'pop':
    case 'pop_16th_ballad':
    default:
      if (timbre === 'electro') {
        if (r % 3 === 0) return [f(3.0, p.mainSnare, 86, 0.20), f(3.25, 'kick', k(82), 0.18), f(3.5, 'clap', 86, 0.20), f(3.75, p.mainSnare, 90, 0.20)];
        if (r % 3 === 1) return [f(3.0, p.mainSnare, 86, 0.20), f(3.5, 'open_hat', 64, 0.28), f(3.75, 'kick', k(88), 0.20)];
        return [f(3.0, 'side_stick', 78, 0.18), f(3.25, 'closed_hat', 58, 0.14), f(3.5, 'clap', 84, 0.20), f(3.75, 'kick', k(88), 0.20)];
      }
      if (r === 0) return [f(3.0, p.mainSnare, 90, 0.22), f(3.25, p.softSnare, 42, 0.16), f(3.5, p.loVoice, 86, 0.24), f(3.75, p.mainSnare, 92, 0.22)];
      if (r === 1) return [f(3.0, p.mainSnare, 88, 0.20), f(3.25, p.hiVoice, 80, 0.20), f(3.5, p.midVoice, 84, 0.22), f(3.75, p.loVoice, 90, 0.24)];
      if (r === 2) return [f(3.0, p.mainSnare, 88, 0.20), f(3.25, 'kick', k(82), 0.20), f(3.5, p.mainSnare, 88, 0.20), f(3.75, 'kick', k(90), 0.20)];
      if (r === 3) return [f(3.0, p.mainSnare, 86, 0.22, true), f(3.333, p.hiVoice, 82, 0.22, true), f(3.667, p.loVoice, 92, 0.24, true)];
      return [f(3.0, p.mainSnare, 88, 0.22), f(3.5, p.openTop, 64, 0.28), f(3.75, p.mainSnare, 90, 0.22)];
  }
}

// ---------------------------------------------------------------------------
// 5. Role Resolver & Main Stateful Bar Writer (Streaming-Safe!)
// ---------------------------------------------------------------------------

function resolveRole(
  piece: DrumPiece,
  baseVelocity: number,
  step: number,
  isFill: boolean,
  kit: GrooveDrumKitSpec
): RhythmAlignmentRole {
  if (piece === 'snare' || piece === 'clap' || piece === 'brush_tap' || piece === 'brush_slap') {
    return 'DRUM_SNARE';
  }
  if (piece === 'ghost_snare' || piece === 'side_stick' || piece === 'brush_swirl') {
    if (piece === 'ghost_snare') return 'DRUM_GHOST';
    if (piece === kit.topPiece) return 'DRUM_HAT';
    const ghost = isFill ? baseVelocity < 60 : (kit.ghostMask & ~kit.snareMask & (1 << step)) !== 0;
    return ghost ? 'DRUM_GHOST' : 'DRUM_SNARE';
  }
  if (
    piece === 'closed_hat' ||
    piece === 'open_hat' ||
    piece === 'pedal_hat' ||
    piece === 'ride' ||
    piece === 'ride_bell' ||
    piece === 'shaker' ||
    piece === 'maracas' ||
    piece === 'cabasa' ||
    piece === 'tambourine' ||
    piece === 'triangle' ||
    piece === 'crash' ||
    piece === 'crash2' ||
    piece === 'reverse_cymbal'
  ) {
    return 'DRUM_HAT';
  }
  return 'DRUM_KICK';
}

export interface DrumPerformerBarInput {
  readonly audible: boolean;
  readonly energy: number;
  readonly fill: BarFillKind;
  readonly drum: BarDirective['drum'];
  readonly entry?: boolean;
  readonly section?: number;
  readonly drumFill: PlannedDrumFillV2;
  readonly kickGrid: {
    readonly even: boolean;
    readonly kicks: number;
    readonly solo: number;
    readonly pulse: number;
  };
}

export function createDrumPerformerV2(
  kit: GrooveDrumKitSpec,
  _contract: GrooveContract,
  bars: readonly DrumPerformerBarInput[],
  drumSeed: number,
  tempoBpm: number | undefined,
  activeProg: number,
  simpleTexture: boolean
) {
  const groove = kit.groove;
  const safeBpm = tempoBpm ? Math.max(40, Math.min(200, tempoBpm)) : 96;
  const msToBeats = (ms: number) => ms * safeBpm / 60000;
  const timbre = classifyKitTimbre(kit, activeProg);
  const feel = DRUM_FEEL_PROFILES[groove];
  const palette = kitPalette(kit, timbre);
  const rng = createPerformerRng(drumSeed ^ 0x56324452);

  // Precompute section-relative bar indices for phrase awareness
  const barInSec = new Int16Array(bars.length);
  const secLen = new Int16Array(bars.length);
  for (let i = 0; i < bars.length; ) {
    const sec = bars[i].section ?? 0;
    let j = i + 1;
    while (j < bars.length && (bars[j].section ?? 0) === sec) j++;
    for (let k = i; k < j; k++) {
      barInSec[k] = k - i;
      secLen[k] = j - i;
    }
    i = j;
  }

  let prevEndedOpenHat = false;
  let lastFillKey = '';

  return (b: number, score: DrumScoreHit[]) => {
    const bar = bars[b];
    if (!bar.audible) {
      prevEndedOpenHat = false;
      return;
    }

    const mode = bar.drum;
    const prev = b > 0 ? bars[b - 1] : undefined;
    const next = b + 1 < bars.length ? bars[b + 1] : undefined;
    const inSec = barInSec[b];
    const inPhrase = inSec % 4;
    const energy = bar.energy;
    const velScale = 0.78 + energy * 0.28;
    const fillPlan = bar.drumFill;
    const isDrive = !simpleTexture && mode === 'drive';
    const isClimax = isDrive && energy >= 0.90;
    const isQuietTaper = fillPlan.mode === 'quiet_taper';
    const hasActiveFill = fillPlan.mode !== 'none' && fillPlan.mode !== 'quiet_taper';
    const fillCutStep = hasActiveFill ? fillPlan.cutStep : 16;

    const pushHit = (
      tag: string,
      piece: DrumPiece,
      beatInBar: number,
      durBeats: number,
      baseVel: number,
      opts?: {
        isFill?: boolean;
        anchor?: boolean;
        unwarped?: boolean;
        extraMs?: number;
      }
    ) => {
      const isFill = !!opts?.isFill;
      const step = Math.max(0, Math.min(15, Math.round(beatInBar * 4)));
      const role = resolveRole(piece, baseVel, step, isFill, kit);

      // --- Layer 4: Human Micro-Timing (5ms-perceptible pocket + 4-bar phrase drift) ---
      let offsetMs = opts?.extraMs ?? 0;
      if (!simpleTexture && !opts?.anchor) {
        offsetMs += feel.phraseDriftMs[b & 3];
        if (role === 'DRUM_HAT' && piece !== 'crash' && piece !== 'crash2' && piece !== 'reverse_cymbal') {
          offsetMs += step % 4 === 0 ? feel.hatDownbeatMs : feel.hatOffbeatMs;
        } else if (role === 'DRUM_KICK' && beatInBar > 0.05) {
          offsetMs += feel.kickOffbeatMs;
        } else if (role === 'DRUM_GHOST') {
          offsetMs += feel.ghostExtraMs;
        }
        const microJitter = (rng() * 2 - 1) * feel.jitterMs;
        offsetMs += microJitter;
      } else {
        rng(); // preserve deterministic cadence
      }

      // --- Layer 4: Moeller Hand-Wave + Phrase Dynamics ---
      let dynDelta = 0;
      if (!simpleTexture) {
        if (!isFill) {
          dynDelta += PHRASE_BAR_VEL_DELTA[inPhrase];
          if (isQuietTaper && beatInBar >= 2.0) dynDelta -= 8;
          if (piece === 'closed_hat' || piece === 'pedal_hat') {
            dynDelta += MOELLER_HAT_DELTA[step];
          } else if (piece === 'ride') {
            dynDelta += (groove === 'jazz' || groove === 'jazz_bossa')
              ? JAZZ_RIDE_DELTA[step]
              : MOELLER_HAT_DELTA[step];
          } else if (piece === 'snare' || piece === 'side_stick') {
            if (step === 4) dynDelta -= 2;
            else if (step === 12) dynDelta += 2;
          } else if (piece === 'kick') {
            if (step === 0) dynDelta += 2;
            else if (step === 3 || step === 14 || step === 15) dynDelta -= 6;
          }
        }
      }

      const velJitter = Math.round((rng() * 2 - 1) * (opts?.anchor ? 2 : 4));
      let scaledBase = baseVel;
      if (piece === 'kick' && !isFill) {
        scaledBase = Math.round(scaledBase * feel.kickVelScale);
      }
      const rawVel = Math.round((scaledBase + dynDelta) * velScale) + velJitter;
      const minVel = role === 'DRUM_GHOST' ? 22 : 26;
      const finalVel = Math.max(minVel, Math.min(116, rawVel));

      score.push({
        id: `dr-b${b}-${tag}`,
        bar: b + 1,
        piece,
        straightBeatInBar: beatInBar,
        unwarpedBeatInBar: opts?.unwarped,
        role,
        jitterBeats: simpleTexture ? 0 : Math.round(msToBeats(offsetMs) * 10000) / 10000,
        earliestBeat: mode === 'fill_in' ? b * 4 + 2 : b * 4,
        releaseBy: mode === 'drum_drop' && beatInBar < 2.9 ? (b + 1) * 4 - 1.15 : (b + 1) * 4,
        durationBeats: durBeats,
        velocity: finalVel,
        isFill,
      });
    };

    // -----------------------------------------------------------------------
    // Downbeat Landing / Entry Crash Decision (consumes bar.entry!)
    // -----------------------------------------------------------------------
    const prevWasBigFill = !!prev && prev.audible && prev.drumFill.mode !== 'none' &&
      prev.drumFill.mode !== 'micro_tail' && prev.drumFill.mode !== 'quiet_taper' &&
      (prev.fill === 2 || prev.drum === 'drum_drop');
    const needsEntryAccent =
      mode !== 'fill_in' &&
      mode !== 'stripped' &&
      (bar.entry || prevWasBigFill);

    let firedCrashAt0 = false;
    let barHasHatAt0 = false;
    let barEndedOpenHat = false;

    if (needsEntryAccent) {
      if (groove === 'pop' || groove === 'pop_16th_ballad') {
        const cPiece: DrumPiece = (isClimax && (b % 2 === 1)) ? 'crash2' : 'crash';
        const cVel = isDrive ? 88 : 76;
        pushHit('entry-crash', cPiece, 0.0, isDrive ? 1.55 : 1.25, cVel, { anchor: true });
        firedCrashAt0 = true;
      } else if (groove === 'rnb' || groove === 'rnb_halftime') {
        if (timbre === 'brush') {
          if (isDrive) {
            pushHit('entry-cym', 'crash2', 0.0, 1.25, 62, { anchor: true });
            firedCrashAt0 = true;
          }
        } else if (isDrive || prevWasBigFill) {
          pushHit('entry-crash', 'crash', 0.0, 1.25, isDrive ? 76 : 68, { anchor: true });
          firedCrashAt0 = true;
        }
      } else if (groove === 'pianosong_cinematic') {
        pushHit('entry-crash2', 'crash2', 0.0, 1.75, isDrive ? 74 : 64, { anchor: true });
        firedCrashAt0 = true;
      } else if (groove === 'pianosong' && isDrive) {
        pushHit('entry-shimmer', timbre === 'brush' ? 'triangle' : 'crash2', 0.0, 1.35, 54, { anchor: true });
        firedCrashAt0 = true;
      } else if (groove === 'jazz') {
        if (timbre === 'jazz_kit' && (isDrive || prevWasBigFill)) {
          pushHit('entry-jz-cym', 'crash', 0.0, 1.15, isDrive ? 72 : 64, { anchor: true });
          firedCrashAt0 = true;
        } else if (timbre === 'brush' && isDrive) {
          pushHit('entry-jz-hat', 'open_hat', 0.0, 0.40, 64, { anchor: true });
          firedCrashAt0 = true;
        }
      } else if ((groove === 'boombap' || groove === 'lofi_halftime') && (isDrive || prevWasBigFill)) {
        // Authentic Lo-Fi: warm open-hat bark (or ride accent), NEVER cheesy rock crash!
        if (kit.topPiece === 'closed_hat') {
          pushHit('entry-lofi-oh', 'open_hat', 0.0, 0.36, 58, { anchor: true });
          firedCrashAt0 = true;
        }
      }
    }

    // -----------------------------------------------------------------------
    // Regular Groove Skeleton (preserves 20-kit kick/bass-follow contract)
    // -----------------------------------------------------------------------
    const { kickGrid } = bar;
    const hits = kickGrid.even ? kit.evenStepHits : kit.stepHits;
    const isPopOrRnb =
      groove === 'pop' || groove === 'pop_16th_ballad' || groove === 'rnb' || groove === 'rnb_halftime';
    const hasSideStickAt = (step: number) => hits.some(h => h.step === step && h.piece === 'side_stick');
    const hasPieceAt = (piece: DrumPiece, step: number) => hits.some(h => h.step === step && h.piece === piece);
    const hasAnyAtStep = (step: number, pieces: readonly DrumPiece[]) =>
      hits.some(h => h.step === step && pieces.includes(h.piece));

    // Mid-phrase Bar 2 / Bar 6 Micro-Fill plan (only on non-fill groove/drive bars!)
    const midBarHash = deterministicHash(drumSeed, b, 71);
    const canMicroFill = !simpleTexture && (mode === 'groove' || mode === 'drive') && !hasActiveFill && !isQuietTaper;
    const isBar2or6 = inPhrase === 1;
    const doOpenHatBark =
      canMicroFill &&
      kit.topPiece === 'closed_hat' &&
      !hasPieceAt('open_hat', 14) &&
      ((isPopOrRnb && (isBar2or6 || (isClimax && b % 2 === 0)) && (midBarHash % 100) < 62) ||
       ((groove === 'boombap' || groove === 'lofi_halftime') && isDrive && inSec === 5 && (midBarHash % 100) < 40));
    const lofiBreathSkipStep =
      canMicroFill &&
      (groove === 'boombap' || groove === 'lofi_halftime') &&
      kit.topPiece === 'closed_hat' &&
      (inPhrase === 2 || inPhrase === 1) &&
      (midBarHash % 100) < 35
        ? ((midBarHash >>> 4) % 2 === 0 ? 10 : 14)
        : -1;

    let emittedKickAt0 = false;

    hits.forEach((hit, idx) => {
      if (mode === 'fill_in') return;
      if (mode === 'drum_drop' && hit.step >= 8) return;
      if (hasActiveFill && hit.step >= fillCutStep) return;
      if (hit.piece === 'kick' && !(kickGrid.kicks & (1 << hit.step))) return;

      let piece: DrumPiece = hit.piece;
      let vel = hit.velocity;

      // Suppress redundant Beat-1 hat/ride if Crash already owns right hand on Beat 1
      if (firedCrashAt0 && hit.step === 0 && (piece === 'closed_hat' || piece === 'ride' || piece === 'open_hat')) {
        return;
      }

      // Stripped mode: keep light timekeeper + rimshot backbeat
      if (mode === 'stripped') {
        const isStrippedRim =
          isPopOrRnb &&
          (hit.piece === 'snare' || hit.piece === 'clap') &&
          (hit.step === 4 || hit.step === 12 || (groove === 'rnb_halftime' && hit.step === 8)) &&
          !hasSideStickAt(hit.step);
        if (isStrippedRim) {
          piece = 'side_stick';
          vel = Math.max(46, vel - 16);
        } else if (!(LIGHT_PIECES as readonly DrumPiece[]).includes(hit.piece)) {
          return;
        }
      }

      if (simpleTexture) {
        if (piece === 'ghost_snare' || piece === 'clap' || piece === 'tambourine') return;
        if (hit.step % 4 !== 0 && (
          piece === 'closed_hat' || piece === 'open_hat' || piece === 'shaker' ||
          piece === 'cabasa' || piece === 'maracas' ||
          piece === 'brush_tap' || piece === 'brush_swirl' ||
          ((groove === 'pop_16th_ballad' || groove === 'jazz_bossa') && piece === 'ride') ||
          (groove === 'jazz' && piece === 'snare')
        )) return;
      }

      // Upgrade static AFE side_stick ghost notes on full_acoustic snare kits into breathing ghost_snare!
      const isAfeGhost = (kit.ghostMask & ~kit.snareMask & (1 << hit.step)) !== 0 && piece === kit.ghostPiece;
      if (!simpleTexture && isAfeGhost && timbre === 'full_acoustic') {
        // Breathe dynamically across the phrase (75% hit rate instead of 100% machine loop)
        if ((deterministicHash(drumSeed, b, 103 + hit.step) % 100) >= 78) return;
        piece = 'ghost_snare';
        vel = 32 + (deterministicHash(drumSeed, b, 131 + hit.step) % 10);
      }

      // Lo-Fi tape breath: occasionally skip one offbeat closed hat so the pocket breathes
      if (hit.step === lofiBreathSkipStep && piece === 'closed_hat') return;

      // Drive lifts: Pop closed_hat -> Ride, Jazz Ride Bell color, Open Hat Bark replacement
      if (isDrive) {
        if ((kit.id === 12 || kit.id === 14) && piece === 'closed_hat') {
          piece = 'ride';
          vel = Math.min(108, vel + 3);
        }
        if (groove === 'jazz' && b % 2 === 0 && hit.step === 4 && piece === 'ride') {
          piece = 'ride_bell';
          vel = Math.min(104, vel + 4);
        }
        if ((groove === 'boombap' || groove === 'lofi_halftime' || groove === 'rnb' || groove === 'rnb_halftime') &&
            piece === 'kick' && hit.step === 0) {
          vel = Math.min(114, vel + 4);
        }
      }
      if (doOpenHatBark && hit.step === 14 && (piece === 'closed_hat' || piece === 'ride')) {
        return; // replaced by open_hat below
      }

      if (hit.step === 0 && (piece === 'closed_hat' || piece === 'pedal_hat')) barHasHatAt0 = true;
      if (hit.step === 0 && piece === 'kick') emittedKickAt0 = true;
      if (piece === 'open_hat' && hit.step >= 12) barEndedOpenHat = true;

      // Lock every Bass-followed kick (and Beat-1 / Beat-3 / Jazz walking quarter anchor kicks) to 0ms so Kick & Bass NEVER flam!
      const isBassLockedKick =
        piece === 'kick' &&
        (hit.step === 0 ||
         ((kickGrid.pulse & (1 << hit.step)) !== 0) ||
         (groove === 'jazz' && hit.step % 4 === 0) ||
         (hit.step === 8 && (groove === 'jazz_bossa' || groove === 'pop' || groove === 'pianosong_cinematic')));
      pushHit(`s${hit.step}-${piece}-${idx}`, piece, hit.step * 0.25, hit.durBeats ?? 0.24, vel, {
        anchor: isBassLockedKick,
      });
    });

    // -----------------------------------------------------------------------
    // Feathered Beat-1 Kick for Stripped Mode (fixes floating 8-bar zero-kick verses!)
    // -----------------------------------------------------------------------
    if (mode === 'stripped' && !emittedKickAt0 && groove !== 'pianosong') {
      const featherVel = (groove === 'jazz' || groove === 'jazz_bossa') ? 54 :
        groove === 'pianosong_cinematic' ? 62 : 60;
      pushHit('strip-kick0', 'kick', 0.0, 0.32, featherVel, { anchor: true });
      // Gentle Beat-3 feather lift on second half of an 8-bar stripped verse/bridge (Pop/R&B)
      if (!simpleTexture && isPopOrRnb && inSec >= 4 && !hasActiveFill) {
        pushHit('strip-kick8', 'kick', 2.0, 0.28, featherVel - 6, { anchor: true });
      }
    }

    // Natural pedal-hat choke after previous bar ended on an open hat
    if (prevEndedOpenHat && mode !== 'fill_in' && !barHasHatAt0 && !firedCrashAt0) {
      pushHit('oh-choke', 'pedal_hat', 0.0, 0.14, 28, { anchor: true });
    }

    // -----------------------------------------------------------------------
    // Layer 2 — Micro-Fill & Ghost Note Layer (breaks 2-bar loop monotony!)
    // -----------------------------------------------------------------------
    if (canMicroFill) {
      // 2a. Open-hat bark on Bar 2 / Bar 6 (choked cleanly on next Beat 1)
      if (doOpenHatBark) {
        const ohVel = (groove === 'pop' || groove === 'pop_16th_ballad') ? 62 : 56;
        pushHit('mf-oh14', 'open_hat', 3.5, 0.30, ohVel);
        barEndedOpenHat = true;
      }

      // 2b. Authentic Left-Hand Ghost Notes (phrase-varied, never colliding with Kick/Snare!)
      const occupiedKickSnare = (step: number) =>
        ((kickGrid.kicks & (1 << step)) !== 0) ||
        ((kit.snareMask & (1 << step)) !== 0) ||
        hasAnyAtStep(step, ['ghost_snare', 'side_stick', 'brush_tap']);

      if (timbre === 'full_acoustic') {
        const gHash = deterministicHash(drumSeed, b, 157);
        if (groove === 'boombap' || groove === 'rnb') {
          if (inPhrase === 1 && !occupiedKickSnare(7)) {
            pushHit('mf-gh7', 'ghost_snare', 1.75, 0.14, 32 + (gHash % 8));
          } else if (inPhrase === 2 && !occupiedKickSnare(9) && (gHash % 100) < 65) {
            pushHit('mf-gh9', 'ghost_snare', 2.25, 0.14, 30 + (gHash % 8));
          } else if (inPhrase === 0 && !occupiedKickSnare(15) && (gHash % 100) < 40) {
            pushHit('mf-gh15', 'ghost_snare', 3.75, 0.14, 30 + (gHash % 8));
          }
          // Subtle Bar-6 double-ghost shimmer before phrase climax
          if (inSec === 5 && !occupiedKickSnare(11) && (gHash % 100) < 55) {
            pushHit('mf-gh11', 'ghost_snare', 2.75, 0.14, 32 + ((gHash >>> 3) % 7));
          }
        } else if (groove === 'lofi_halftime' || groove === 'rnb_halftime') {
          if (inPhrase === 1 && !occupiedKickSnare(7) && (gHash % 100) < 70) {
            pushHit('mf-gh7', 'ghost_snare', 1.75, 0.14, 30 + (gHash % 8));
          } else if (inPhrase === 2 && !occupiedKickSnare(11) && (gHash % 100) < 60) {
            pushHit('mf-gh11', 'ghost_snare', 2.75, 0.14, 29 + (gHash % 7));
          }
        } else if (groove === 'pop' || groove === 'pop_16th_ballad') {
          // Jeff Porcaro / Steve Jordan studio ghost notes on Pop!
          if (inPhrase === 1 && !occupiedKickSnare(7) && (gHash % 100) < 55) {
            pushHit('mf-gh7', 'ghost_snare', 1.75, 0.13, 30 + (gHash % 7));
          } else if (inPhrase === 2 && !occupiedKickSnare(9) && (gHash % 100) < 50) {
            pushHit('mf-gh9', 'ghost_snare', 2.25, 0.13, 29 + (gHash % 7));
          }
        }
      } else if ((timbre === 'rim_acoustic' || timbre === 'electro') &&
                 (groove === 'boombap' || groove === 'lofi_halftime' || groove === 'rnb' || groove === 'pop')) {
        const gHash = deterministicHash(drumSeed, b, 173);
        if (inPhrase === 1 && !occupiedKickSnare(7) && (gHash % 100) < 55) {
          pushHit('mf-rim7', 'side_stick', 1.75, 0.13, 34 + (gHash % 7));
        } else if (groove === 'lofi_halftime' && inPhrase === 2 && !occupiedKickSnare(11) && (gHash % 100) < 50) {
          pushHit('mf-rim11', 'side_stick', 2.75, 0.13, 33 + (gHash % 6));
        }
      }

      // 2c. Bar 2 / Bar 6 Drum-Only Soft Kick Pickup (micro-fill: tagged isFill=true so regular kick contract stays pure!)
      if (
        isBar2or6 &&
        (groove === 'boombap' || groove === 'lofi_halftime' || groove === 'rnb' || groove === 'rnb_halftime' || groove === 'pop' || groove === 'pop_16th_ballad') &&
        !doOpenHatBark &&
        !occupiedKickSnare(15) &&
        (midBarHash % 100) < 52
      ) {
        const unwarped = groove === 'boombap' || groove === 'lofi_halftime';
        pushHit('mf-k15', 'kick', unwarped ? 3.833 : 3.75, 0.20, Math.min(palette.kickCap, 74), { isFill: true, unwarped });
      }

      // 2d. Bar-6 Subtle 2-Hit Whisper Turnaround (inSec === 5, keeps Beat 4 snare intact!)
      if (
        inSec === 5 &&
        !doOpenHatBark &&
        (groove === 'rnb' || groove === 'pop' || groove === 'pop_16th_ballad') &&
        !occupiedKickSnare(14) &&
        (midBarHash % 100) < 42
      ) {
        pushHit('mf-w14', palette.softSnare, 3.5, 0.14, 38, { isFill: true });
        if (!occupiedKickSnare(15)) {
          pushHit('mf-w15', 'kick', 3.75, 0.18, Math.min(palette.kickCap, 76), { isFill: true });
        }
      }

      // 2e. Jazz 4-Feel & 2-Feel Brush Interactive Comping Conversation (breaks 1.35-pattern monotony!)
      if (groove === 'jazz' || groove === 'jazz_bossa') {
        const jzHash = deterministicHash(drumSeed, b, 211);
        const cell = jzHash % 6;
        const compVoice: DrumPiece = timbre === 'brush' ? 'brush_tap' : 'snare';
        const compVel = timbre === 'brush' ? 48 : 54;
        // Swung 8th offbeat comping cells (step 2 = 1&, step 6 = 2&, step 10 = 3&, step 14 = 4&)
        if (cell === 0 && !hasAnyAtStep(6, [compVoice, 'side_stick'])) {
          pushHit('mf-jz6', compVoice, 1.5, 0.16, compVel);
        } else if (cell === 1 && !hasAnyAtStep(14, [compVoice, 'side_stick'])) {
          pushHit('mf-jz14', compVoice, 3.5, 0.18, compVel + 4);
        } else if (cell === 2) {
          if (!hasAnyAtStep(6, [compVoice, 'side_stick'])) pushHit('mf-jz6', compVoice, 1.5, 0.15, compVel - 4);
          if (!hasAnyAtStep(14, [compVoice, 'side_stick'])) pushHit('mf-jz14', compVoice, 3.5, 0.18, compVel + 4);
        } else if (cell === 3 && !hasAnyAtStep(10, [compVoice, 'side_stick'])) {
          pushHit('mf-jz10', compVoice, 2.5, 0.16, compVel);
          if (isBar2or6 && !(kickGrid.kicks & (1 << 14))) {
            pushHit('mf-jzbomb14', 'kick', 3.5, 0.22, 58, { isFill: true }); // Feathered Kenny Clarke bomb on 4&!
          }
        } else if (cell === 4 && isBar2or6 && !(kickGrid.kicks & (1 << 14))) {
          pushHit('mf-jzbomb14', 'kick', 3.5, 0.22, 60, { isFill: true });
        }
        // Occasional Jazz Ride triplet skip-beat ornament on Beat 3& (true triplet, no collision with 0x5151!)
        if (groove === 'jazz' && kit.topPiece === 'ride' && !hasPieceAt('ride', 10) && (jzHash % 5 === 0)) {
          pushHit('mf-jz-skip', 'ride', 2.667, 0.16, 56, { unwarped: true });
        }
      }

      // 2f. Drive Climax Percussion Shimmer (Pop tambourine, R&B shaker, PianoSong tom/triangle)
      if (isDrive) {
        if ((groove === 'pop' || groove === 'pop_16th_ballad') && isClimax) {
          if (!hasPieceAt('tambourine', 4)) pushHit('drv-tamb4', 'tambourine', 1.0, 0.20, 52);
          if (!hasPieceAt('tambourine', 12)) pushHit('drv-tamb12', 'tambourine', 3.0, 0.20, 54);
        }
        if (groove === 'rnb' && isClimax && !hasPieceAt('shaker', 0)) {
          for (const s of [0, 4, 8, 12]) {
            pushHit(`drv-shk${s}`, 'shaker', s * 0.25, 0.16, s % 8 === 0 ? 44 : 38);
          }
        }
        if (groove === 'pianosong' && inPhrase === 0 && !firedCrashAt0) {
          if (kit.id === 16) pushHit('drv-ps-tom0', 'tom_low', 0.0, 0.45, 54, { anchor: true });
          else if (kit.id === 17) pushHit('drv-ps-tri0', 'triangle', 0.0, 0.60, 46, { anchor: true });
        }
      }
    }

    // -----------------------------------------------------------------------
    // Layer 3 — Fill / Turnaround / Stop-Drop Execution (Zero Consecutive Repeats!)
    // -----------------------------------------------------------------------
    if (hasActiveFill) {
      let recipeIdx = fillPlan.variation;
      const key = `${fillPlan.mode}:${recipeIdx}`;
      if (key === lastFillKey) {
        recipeIdx = (recipeIdx + 1) % 5;
      }
      lastFillKey = `${fillPlan.mode}:${recipeIdx}`;

      const rawStrokes = buildFillStrokes(kit, timbre, fillPlan, recipeIdx, mode === 'fill_in');
      const isHalftime = groove === 'lofi_halftime' || groove === 'rnb_halftime';
      const strokes = isHalftime
        ? rawStrokes.map(s =>
            s.beat >= 3.0 && s.piece === 'snare'
              ? { ...s, piece: (s.vel >= 72 ? 'side_stick' : palette.softSnare) as DrumPiece }
              : s
          )
        : rawStrokes;
      // On fill_in (non-pianosong), ensure Beat 4 (3.0) has a kick anchor locked with Bass Beat-4 entry!
      if (mode === 'fill_in' && groove !== 'pianosong' && groove !== 'pianosong_cinematic' &&
          !strokes.some(s => s.piece === 'kick' && Math.abs(s.beat - 3.0) < 0.05)) {
        const kickVel = fillPlan.mode === 'light_pickup' ? 62 : Math.min(palette.kickCap, 82);
        pushHit('fillin-k12', 'kick', 3.0, 0.24, kickVel, { isFill: true, anchor: true });
      }
      for (let i = 0; i < strokes.length; i++) {
        const s = strokes[i];
        if (mode === 'fill_in' && s.beat < 2.0) continue;
        if (s.piece === 'open_hat' && s.beat >= 3.0) barEndedOpenHat = true;
        // Anchor ensemble downbeat hits (Beat-3 stop_drop/section_2beat & Beat-4 fill_in kick) at 0ms to lock with Bass!
        const isEnsembleAnchor =
          (fillPlan.mode === 'stop_drop' && Math.abs(s.beat - 2.0) < 0.05) ||
          (s.piece === 'kick' && Math.abs(s.beat - 2.0) < 0.05) ||
          (mode === 'fill_in' && s.piece === 'kick' && Math.abs(s.beat - 3.0) < 0.05);
        pushHit(`fill-${i}-${s.piece}`, s.piece, s.beat, s.dur, s.vel, {
          isFill: true,
          unwarped: s.unwarped,
          anchor: isEnsembleAnchor,
        });
      }

      // Electro PC 24 reverse cymbal ONLY on section_2beat climbing into full drive (never into outro!)
      if (fillPlan.mode === 'section_2beat' && kit.id === 13 && activeProg === 24 && next?.drum !== 'tacet') {
        pushHit('fill-revcym', 'reverse_cymbal', 3.0, 1.0, 82, { isFill: true, anchor: true });
      }
    }

    prevEndedOpenHat = barEndedOpenHat;
  };
}
