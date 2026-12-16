/**
 * Local mirror of the AFE Knowledge Base (copied from 02_aurafow_tap_esp32s3/components/auraflow_engine/core).
 *
 * Keeps gemini-music-generate completely self-contained for local workbench debugging
 * while sharing the exact same chord-type (CHTY 46), scale (37), tension, chord-scale,
 * 4-way harmony contract, bass-anchor, and H44 progression (67) definitions as the
 * target ESP32-S3 engine.
 *
 * Sync & check: `python3 scripts/sync-afe-kb.py --check`
 */
import chtyRaw from './afe_source/chord_types.json';
import h44ScalesRaw from './afe_source/h44_scales.json';
import theoryRulesRaw from './afe_source/h44_theory_rules.json';
import provenanceRaw from './afe_source/kb_provenance.json';
import progressionsRaw from './afe_source/progressions.json';
import sandboxScalesRaw from './afe_source/scales.json';

/* ============================================================================
 * 1. Types & Provenance
 * ========================================================================== */

export type AfeNarrowQuality = 'maj' | 'min' | 'maj7' | 'm7' | '7' | 'm7b5' | 'dim7';

export type AfeHarmonyStyle = 'POP' | 'JAZZ' | 'RNB' | 'BLUES' | 'LOFI' | 'ACG';
export type AfeProtoMode = 'Major' | 'Minor';
export type AfeProtoSectionRole = 'intro' | 'verse' | 'chorus' | 'bridge' | 'ending' | 'loop';
export type AfeBassRole = 'root' | '3rd' | '5th' | '7th' | 'pedal';
export type AfeTsdFunc = 'T' | 'S' | 'D';

export interface AfeChtyEntry {
  readonly name: string;
  readonly intervals: readonly number[];
  readonly aliases: readonly string[];
}

export interface AfeH44ScaleEntry {
  readonly name: string;
  readonly intervals: readonly number[];
  readonly mask: number;
}

export interface AfeSandboxScaleEntry {
  readonly id: string;
  readonly intervals: readonly number[];
  readonly parent_mode: 'major' | 'minor';
  readonly is_blues: boolean;
}

export interface AfeH44ProgressionSlot {
  readonly roman: string;
  readonly type: string;
  readonly scaleDegree: number;
  readonly rootOffset: number;
  readonly beats?: number;
  readonly bassRole?: AfeBassRole;
  readonly bassPedalPc?: number;
  readonly lockType?: boolean;
  readonly borrowedFrom?: string;
  readonly effectiveFunc?: AfeTsdFunc;
  readonly borrowedSource?: string;
  readonly mustResolve?: boolean;
  readonly tonicizationPlacement?: string;
  readonly preserveType?: boolean;
  readonly forcedScale?: string;
  readonly appliedTarget?: { readonly roman: string; readonly rootOffset: number };
}

export interface AfeH44ProgressionPrototype {
  readonly id: string;
  readonly style: AfeHarmonyStyle;
  readonly mode: AfeProtoMode;
  readonly sectionRoles: readonly AfeProtoSectionRole[];
  readonly lengthBars: number;
  readonly slots: readonly AfeH44ProgressionSlot[];
  readonly weight?: number;
  readonly cadence?: string;
  readonly transformPolicy?: Record<string, unknown>;
}

export interface AfeTensionTable {
  readonly stable: readonly number[];
  readonly acceptable: readonly number[];
  readonly avoid: readonly number[];
}

export interface AfeChordScaleCtx {
  readonly isSecondaryIi?: boolean;
  readonly isBorrowed?: boolean;
  readonly hasTargetMode?: boolean;
  readonly targetIsMinor?: boolean;
  readonly quality?: AfeNarrowQuality;
  readonly chordType?: string | null;
  readonly borrowedFrom?: string | null;
  readonly declared: number;
  readonly explicitScale?: number;
}

export interface AfeMelodyContract {
  /** Absolute 12-bit pitch-class masks (disjoint categories). */
  readonly declared: number;
  readonly color: number;
  readonly passing: number;
  readonly avoid: number;
}

export type AfeToneClass = 'core' | 'passing' | 'avoid' | 'outside';

export interface AfeResolvedChordContract extends AfeMelodyContract {
  readonly canonicalChordType: string | null;
  readonly narrowQuality: AfeNarrowQuality;
  readonly chordScalePcs: readonly number[];
  readonly chordScaleMask: number;
  readonly relativeScaleMask: number;
  readonly stableMask: number;
  readonly acceptableMask: number;
  readonly usedFallback: boolean;
}

export const AFE_KB_PROVENANCE = provenanceRaw;

/* ============================================================================
 * 2. CHTY 46 Chord Library (1:1 mirror of afe_h44_kb_chords.c)
 * ========================================================================== */

export const AFE_CHTY_ENTRIES: readonly AfeChtyEntry[] = chtyRaw.entries;
export const AFE_CHTY_COUNT: number = chtyRaw.count;

const CHTY_BY_NAME = new Map<string, AfeChtyEntry>();
const CHTY_ID_BY_NAME = new Map<string, number>();
// Exact AST literal order: last-wins semantics (e.g. "4" -> "quartal").
const ALIAS_TO_CANONICAL = new Map<string, string>();

for (let i = 0; i < AFE_CHTY_ENTRIES.length; i++) {
  const entry = AFE_CHTY_ENTRIES[i];
  CHTY_BY_NAME.set(entry.name, entry);
  CHTY_ID_BY_NAME.set(entry.name, i);
  for (const alias of entry.aliases) {
    ALIAS_TO_CANONICAL.set(alias, entry.name);
  }
}

const NARROW_CHORD_TONES: Record<AfeNarrowQuality, readonly number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  '7': [0, 4, 7, 10],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
};

function normPc(pc: number): number {
  return ((pc % 12) + 12) % 12;
}

export function afePcMask(pcs: readonly number[]): number {
  let mask = 0;
  for (const pc of pcs) {
    if (pc >= 0 && pc < 12) mask |= 1 << pc;
  }
  return mask;
}

export function afeRotateMask12(mask: number, shift: number): number {
  const s = normPc(shift);
  const m = mask & 0xfff;
  return (((m << s) | (m >>> (12 - s))) & 0xfff);
}

/** Read the finalized H44 scale. A voice must never supply its own missing harmony. */
export function afeAbsoluteChordScale(chord: { readonly chordScaleIntervals?: number; readonly rootPc: number }): number {
  if (!chord.chordScaleIntervals) throw new Error('Missing H44 scale on a finalized chord');
  return afeRotateMask12(chord.chordScaleIntervals, chord.rootPc);
}

/** 1:1 mirror of afe_h44_kb_normalize_chord_type (case-sensitive M7 != m7, last-wins). */
export function afeNormalizeChordType(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  const exact = ALIAS_TO_CANONICAL.get(trimmed);
  if (exact) return exact;
  // /^M(\d|$)/: bare "M" or "M<digit>" must never degrade to minor via toLowerCase().
  if (trimmed.length >= 1 && trimmed[0] === 'M' && (trimmed.length === 1 || (trimmed[1] >= '0' && trimmed[1] <= '9'))) {
    return null;
  }
  return ALIAS_TO_CANONICAL.get(trimmed.toLowerCase()) ?? null;
}

export function afeIsKnownChordType(chordType: string | null | undefined): boolean {
  return !!chordType && CHTY_BY_NAME.has(chordType);
}

export function afeChordTypeId(name: string | null | undefined): number {
  const canonical = afeNormalizeChordType(name);
  if (!canonical) return -1;
  return CHTY_ID_BY_NAME.get(canonical) ?? -1;
}

export function afeChordTypeName(id: number): string | null {
  return id >= 0 && id < AFE_CHTY_ENTRIES.length ? AFE_CHTY_ENTRIES[id].name : null;
}

/** 1:1 mirror of afe_h44_chord_type_intervals (unknown falls back to [0, 4, 7]). */
export function afeChordTypeIntervals(chordType: string): number[] {
  const hit = CHTY_BY_NAME.get(chordType);
  return hit ? [...hit.intervals] : [0, 4, 7];
}

/** 1:1 mirror of afe_h44_written_intervals (exact or alias; unknown returns []). */
export function afeWrittenIntervals(chordType: string | null | undefined): number[] {
  if (!chordType) return [];
  const exact = CHTY_BY_NAME.get(chordType);
  if (exact) return [...exact.intervals];
  const canonical = afeNormalizeChordType(chordType);
  if (!canonical || canonical === chordType) return [];
  const hit = CHTY_BY_NAME.get(canonical);
  return hit ? [...hit.intervals] : [];
}

/** 1:1 mirror of afe_h44_spelled_pcs. */
export function afeSpelledPcs(chordType: string | null | undefined, rootPc: number): number[] {
  if (rootPc < 0 || rootPc >= 12) return [];
  return afeWrittenIntervals(chordType).map(iv => (rootPc + iv) % 12);
}

/** 1:1 mirror of afe_h44_narrow_quality (afe_h44_harmony_realize.c). */
export function afeNarrowQuality(chordType: string): AfeNarrowQuality {
  if (chordType === 'm7b5' || chordType === 'm9b5' || chordType === 'm11b5') return 'm7b5';
  if (chordType === 'dim7' || chordType === 'dim') return 'dim7';
  if (
    chordType === 'add9' ||
    chordType === '6' ||
    chordType === '6/9' ||
    chordType === 'maj' ||
    chordType === 'sus2' ||
    chordType === 'sus4'
  ) {
    return 'maj';
  }
  if (chordType === 'm' || chordType === 'min') return 'min';
  if (chordType.startsWith('maj')) return 'maj7';
  if (chordType.startsWith('m')) return 'm7';
  return '7';
}

/** Infer narrow quality from raw interval list (used for local extension chords not in CHTY). */
export function afeInferNarrowQualityFromIntervals(intervals: readonly number[]): AfeNarrowQuality {
  let mask = 0;
  for (const iv of intervals) mask |= 1 << normPc(iv);
  const hasMin3 = (mask & (1 << 3)) !== 0;
  const hasMaj3 = (mask & (1 << 4)) !== 0;
  const hasDim5 = (mask & (1 << 6)) !== 0;
  const hasP5 = (mask & (1 << 7)) !== 0;
  const hasDim7 = (mask & (1 << 9)) !== 0;
  const hasMin7 = (mask & (1 << 10)) !== 0;
  const hasMaj7 = (mask & (1 << 11)) !== 0;
  if (hasMin3 && !hasMaj3 && hasDim5 && !hasP5) {
    return hasDim7 && !hasMin7 ? 'dim7' : 'm7b5';
  }
  if (hasMin3 && !hasMaj3) return hasMin7 || hasMaj7 ? 'm7' : 'min';
  if (hasMaj3 && hasMin7) return '7';
  if (hasMaj3 && hasMaj7) return 'maj7';
  if (!hasMaj3 && !hasMin3 && hasMin7) return '7';
  return 'maj';
}

/** 1:1 mirror of gen_chty.py / afe_chty_rom_digest FNV-1a64 canonical digest. */
export function afeChtyCanonicalDigest(): string {
  const FNV_OFF = 0xcbf29ce484222325n;
  const FNV_PRIME = 0x100000001b3n;
  const MASK = 0xffffffffffffffffn;
  const enc = new TextEncoder();
  let h = FNV_OFF;
  const feed = (bytes: Uint8Array) => {
    for (const b of bytes) {
      h = ((h ^ BigInt(b)) * FNV_PRIME) & MASK;
    }
  };
  const pushStr = (s: string) => {
    feed(enc.encode(s));
    feed(Uint8Array.of(0));
  };
  feed(Uint8Array.of(AFE_CHTY_COUNT & 0xff, (AFE_CHTY_COUNT >>> 8) & 0xff));
  for (const e of AFE_CHTY_ENTRIES) {
    pushStr(e.name);
    feed(Uint8Array.of(e.intervals.length));
    feed(Uint8Array.from(e.intervals.map(v => v & 0xff)));
    feed(Uint8Array.of(e.aliases.length));
    for (const a of e.aliases) pushStr(a);
  }
  return '0x' + h.toString(16).padStart(16, '0');
}

/* ============================================================================
 * 3. H44 37 Scales + 8 Sandbox Scales (1:1 mirror of afe_h44_kb_scales.c)
 * ========================================================================== */

export const AFE_H44_MAJOR_SCALE: readonly number[] = h44ScalesRaw.majorScale;
export const AFE_H44_NATURAL_MINOR: readonly number[] = h44ScalesRaw.naturalMinorScale;
export const AFE_H44_SCALES: readonly AfeH44ScaleEntry[] = h44ScalesRaw.scales;
export const AFE_SANDBOX_SCALES: readonly AfeSandboxScaleEntry[] = sandboxScalesRaw.scales as readonly AfeSandboxScaleEntry[];

const SCALE_BY_NAME = new Map<string, AfeH44ScaleEntry>();
const SCALE_IDX_BY_NAME = new Map<string, number>();
for (let i = 0; i < AFE_H44_SCALES.length; i++) {
  SCALE_BY_NAME.set(AFE_H44_SCALES[i].name, AFE_H44_SCALES[i]);
  SCALE_IDX_BY_NAME.set(AFE_H44_SCALES[i].name, i);
}

export function afeScaleIndexByName(name: string | null | undefined): number {
  if (!name) return -1;
  return SCALE_IDX_BY_NAME.get(name) ?? -1;
}

export function afeScaleByName(name: string | null | undefined): AfeH44ScaleEntry | undefined {
  if (!name) return undefined;
  return SCALE_BY_NAME.get(name);
}

/** Relative 12-bit scale mask (root at bit 0) for any of the 37 H44 scale names. */
export function afeScaleMaskByName(name: string | null | undefined): number {
  if (!name) return 0;
  return SCALE_BY_NAME.get(name)?.mask ?? 0;
}

export function afeScalePitchClasses(rootPc: number, nameOrIdx: string | number): number[] {
  const entry = typeof nameOrIdx === 'number' ? AFE_H44_SCALES[nameOrIdx] : SCALE_BY_NAME.get(nameOrIdx);
  if (!entry) return [];
  const r = normPc(rootPc);
  return entry.intervals.map(iv => (r + iv) % 12);
}

export function afeScaleNameForPcs(rootPc: number, absPcMask: number): string | null {
  const r = normPc(rootPc);
  const rel = ((absPcMask >>> r) | (absPcMask << (12 - r))) & 0xfff;
  for (const s of AFE_H44_SCALES) {
    if (s.mask === rel) return s.name;
  }
  return null;
}

function namedAbsScaleMask(rootPc: number, scaleName: string): number {
  const entry = SCALE_BY_NAME.get(scaleName);
  if (!entry) return 0;
  return afeRotateMask12(entry.mask, rootPc);
}

/* ============================================================================
 * 4. H44 Tension Table, Real Chord-Scale Solver & 4-Way Contract
 *    (1:1 mirror of afe_h44_kb_tension.c + afe_h44_kb_chord_scales.c
 *     + afe_h44_melody_contract.h + declared-chord-members.h)
 * ========================================================================== */

const TENSION_ACCEPTABLE: Record<AfeNarrowQuality, readonly number[]> =
  theoryRulesRaw.tension.acceptable as Record<AfeNarrowQuality, readonly number[]>;
const TENSION_AVOID: Record<AfeNarrowQuality, readonly number[]> =
  theoryRulesRaw.tension.avoid as Record<AfeNarrowQuality, readonly number[]>;

export const AFE_H44_CHURCH_MODES = theoryRulesRaw.churchModes;
export const AFE_H44_TONICIZATION = theoryRulesRaw.tonicization;
export const AFE_H44_DYNAMIC_TSD = theoryRulesRaw.dynamicTsd;
export const AFE_H44_MELODY_POLICY = theoryRulesRaw.melodyPolicyFortieths;

export function afeTensionTableFor(rootPc: number, quality: AfeNarrowQuality): AfeTensionTable {
  const r = normPc(rootPc);
  const stable = NARROW_CHORD_TONES[quality].map(iv => (r + iv) % 12);
  const acceptable: number[] = [];
  for (const iv of TENSION_ACCEPTABLE[quality]) {
    const p = (r + iv) % 12;
    if (!stable.includes(p)) acceptable.push(p);
  }
  const avoid: number[] = [];
  for (const iv of TENSION_AVOID[quality]) {
    const p = (r + iv) % 12;
    if (!stable.includes(p) && !acceptable.includes(p)) avoid.push(p);
  }
  return { stable, acceptable, avoid };
}

/** 1:1 mirror of afe_h44_tension_table_for_chord_type (with optional raw intervals fallback for local chords). */
export function afeTensionTableForChordType(
  rootPc: number,
  chordType: string | null | undefined,
  narrowQuality: AfeNarrowQuality,
  explicitIntervals?: readonly number[]
): AfeTensionTable {
  const r = normPc(rootPc);
  const ivs =
    explicitIntervals && explicitIntervals.length > 0
      ? explicitIntervals
      : chordType
        ? afeChordTypeIntervals(chordType)
        : NARROW_CHORD_TONES[narrowQuality];

  const stable: number[] = [];
  for (const iv of ivs) {
    if (iv > 11) continue;
    const p = (r + iv) % 12;
    if (!stable.includes(p)) stable.push(p);
  }
  const acceptable: number[] = [];
  for (const iv of ivs) {
    if (iv <= 11) continue;
    const p = (r + iv) % 12;
    if (!acceptable.includes(p) && !stable.includes(p)) acceptable.push(p);
  }
  for (const iv of TENSION_ACCEPTABLE[narrowQuality]) {
    const p = (r + iv) % 12;
    if (!acceptable.includes(p) && !stable.includes(p)) acceptable.push(p);
  }

  // Exact sus4 rule from afe_h44_kb_tension.c:88-99:
  // A suspended fourth replaces the third; mark major third as avoid.
  const third = (r + 4) % 12;
  const sus4 =
    stable.includes((r + 5) % 12) &&
    stable.includes((r + 7) % 12) &&
    !stable.includes(third) &&
    !stable.includes((r + 3) % 12);
  if (sus4 && !acceptable.includes(third)) {
    return { stable, acceptable, avoid: [third] };
  }

  const avoid: number[] = [];
  for (const iv of TENSION_AVOID[narrowQuality]) {
    const p = (r + iv) % 12;
    if (!stable.includes(p) && !acceptable.includes(p)) avoid.push(p);
  }
  return { stable, acceptable, avoid };
}

function lowerDegree(scaleMask: number, rootPc: number, interval: number): number {
  const degree = (rootPc + interval) % 12;
  return ((scaleMask & ~(1 << degree)) | (1 << ((degree + 11) % 12))) & 0xfff;
}

function dominantScale(rootPc: number, chordType: string | null | undefined, minorTarget: boolean): number {
  const t = (chordType ?? '').toLowerCase();
  const flat9 = t.includes('b9');
  const sharp9 = t.includes('#9');
  const sharp11 = t.includes('#11');
  const flat13 = t.includes('b13');
  const sharp5 = t.includes('#5');
  if (t.includes('alt') || ((flat9 || sharp9) && (flat13 || sharp5))) return namedAbsScaleMask(rootPc, 'Altered');
  if (sharp9 || (flat9 && sharp11) || t === '13b9') return namedAbsScaleMask(rootPc, 'Half-Whole Diminished');
  if (sharp11 && flat13) return lowerDegree(namedAbsScaleMask(rootPc, 'Lydian Dominant'), rootPc, 9);
  if (flat9) return namedAbsScaleMask(rootPc, 'Phrygian Dominant');
  if (sharp5) return namedAbsScaleMask(rootPc, 'Whole Tone');
  if (sharp11 || t.startsWith('7b5')) return namedAbsScaleMask(rootPc, 'Lydian Dominant');
  if (flat13 || t.includes('b6')) return namedAbsScaleMask(rootPc, 'Mixolydian b6');
  if (t.startsWith('9') || t.startsWith('11') || t.startsWith('13')) return namedAbsScaleMask(rootPc, 'Mixolydian');
  return namedAbsScaleMask(rootPc, minorTarget ? 'Phrygian Dominant' : 'Mixolydian');
}

function labelHasWord(label: string | null | undefined, word: string): boolean {
  if (!label) return false;
  const lo = label.toLowerCase();
  let pos = 0;
  while ((pos = lo.indexOf(word, pos)) !== -1) {
    const after = lo[pos + word.length];
    if (!after || !/[a-z]/.test(after)) return true;
    pos += 1;
  }
  return false;
}

/** Decode the H44 source field once for the native score table. Never parse a UI domain label. */
export function afeWrittenBorrowMode(label: string | null | undefined): string | undefined {
  if (labelHasWord(label, 'phrygian') || labelHasWord(label, 'bii')) return 'Phrygian';
  if (labelHasWord(label, 'dorian')) return 'Dorian';
  if (labelHasWord(label, 'mixolydian')) return 'Mixolydian';
  if (labelHasWord(label, 'parallel major')) return 'Ionian';
  if (labelHasWord(label, 'aeolian') || labelHasWord(label, 'parallel minor')) return 'Aeolian';
}

function borrowedMode(ctx: AfeChordScaleCtx, relativeRoot: number, keyMinor: boolean): string {
  const source = afeWrittenBorrowMode(ctx.borrowedFrom);
  if (source) return source;
  if (relativeRoot === 1) return 'Phrygian';
  if (keyMinor && (ctx.quality === 'maj' || ctx.quality === 'maj7' || ctx.quality === '7')) {
    if (relativeRoot === 5) return 'Dorian';
    if (relativeRoot === 0) return 'Ionian';
  }
  return 'Aeolian';
}

function qualityMode(ctx: AfeChordScaleCtx, rootPc: number): string {
  switch (ctx.quality) {
    case 'm7b5':
      return (ctx.declared & (1 << ((rootPc + 2) % 12))) !== 0 ? 'Locrian Natural 2' : 'Locrian';
    case 'dim7':
      return 'Whole-Half Diminished';
    case 'min':
    case 'm7':
      return 'Dorian';
    case '7':
      return 'Mixolydian';
    default:
      return 'Lydian';
  }
}

/** 1:1 mirror of afe_h44_real_chord_scale (always guarantees declared ⊆ scaleMask). */
export function afeRealChordScale(
  rootPc: number,
  keyPc: number,
  keyMinor: boolean,
  ctx: AfeChordScaleCtx
): { readonly pcs: readonly number[]; readonly mask: number; readonly usedFallback: boolean } {
  const r = normPc(rootPc);
  const k = normPc(keyPc);
  let scale = (ctx.explicitScale ?? 0) & 0xfff;
  let fallback = scale !== 0 && (ctx.declared & ~scale) !== 0;

  if (!scale || fallback) {
    if (ctx.isSecondaryIi) {
      scale = namedAbsScaleMask(r, qualityMode(ctx, r));
    } else if (ctx.isBorrowed && !ctx.hasTargetMode) {
      const relativeRoot = (r + 12 - k) % 12;
      scale = namedAbsScaleMask(k, borrowedMode(ctx, relativeRoot, keyMinor));
      if ((ctx.declared & ~scale) !== 0 && relativeRoot === 5 && keyMinor) {
        scale = namedAbsScaleMask(k, 'Ionian');
      }
    } else if (ctx.quality === '7') {
      const minor = ctx.hasTargetMode ? !!ctx.targetIsMinor : keyMinor;
      scale = dominantScale(r, ctx.chordType, minor);
    } else {
      scale = namedAbsScaleMask(k, keyMinor ? 'Aeolian' : 'Ionian');
    }
  }

  if ((ctx.declared & ~scale) !== 0) {
    fallback = true;
    scale = namedAbsScaleMask(r, qualityMode(ctx, r));
    if ((ctx.declared & ~scale) !== 0 && ctx.quality === 'm7') {
      scale = namedAbsScaleMask(r, 'Melodic Minor');
    }
    if ((ctx.declared & ~scale) !== 0) {
      scale = ctx.declared & 0xfff;
    }
  }

  const pcs: number[] = [];
  for (let pc = 0; pc < 12; pc++) {
    if ((scale & (1 << pc)) !== 0) pcs.push(pc);
  }
  return { pcs, mask: scale, usedFallback: fallback };
}

/** 1:1 mirror of afe_h44_classify_pcs (afe_h44_melody_contract.h). */
export function afeClassifyPcs(
  declared: number,
  acceptable: number,
  scale: number,
  avoid: number
): AfeMelodyContract {
  const decl = declared & 0xfff;
  const av = avoid & 0xfff & ~decl;
  const available = scale & 0xfff & ~(decl | av);
  const color = available & acceptable & 0xfff;
  const passing = available & ~color;
  return { declared: decl, color, passing, avoid: av };
}

export function afeCorePcs(m: AfeMelodyContract): number {
  return (m.declared | m.color) & 0xfff;
}

export function afeToneClass(m: AfeMelodyContract, pc: number): AfeToneClass {
  const bit = 1 << normPc(pc);
  const union = (m.declared | m.color | m.passing | m.avoid) & 0xfff;
  if ((union & bit) === 0) return 'outside';
  if ((afeCorePcs(m) & bit) !== 0) return 'core';
  return (m.avoid & bit) !== 0 ? 'avoid' : 'passing';
}

/**
 * 1:1 mirror of afe_h44_standalone_contract, extended to also accept raw intervals
 * for local extension chords (while keeping CHTY 46 chords 100% identical to firmware).
 */
export function afeStandaloneContract(args: {
  readonly chordType?: string | null;
  readonly intervals?: readonly number[];
  readonly rootPc: number;
  readonly keyPc: number;
  readonly keyMinor: boolean;
  readonly forcedScale?: string | null;
  readonly borrowedFrom?: string | null;
  readonly explicitScaleMask?: number;
  readonly isSecondaryIi?: boolean;
  readonly hasTargetMode?: boolean;
  readonly targetIsMinor?: boolean;
}): AfeResolvedChordContract {
  const r = normPc(args.rootPc);
  const canonical = args.chordType ? afeNormalizeChordType(args.chordType) : null;
  const typeLabel = canonical ?? args.chordType ?? null;
  const spelled =
    args.intervals && args.intervals.length > 0
      ? args.intervals.map(iv => (r + normPc(iv)) % 12)
      : typeLabel
        ? afeSpelledPcs(typeLabel, r)
        : [];
  const declared = afePcMask(spelled);
  const narrowQuality: AfeNarrowQuality = canonical
    ? afeNarrowQuality(canonical)
    : args.intervals && args.intervals.length > 0
      ? afeInferNarrowQualityFromIntervals(args.intervals)
      : typeLabel
        ? afeNarrowQuality(typeLabel)
        : 'maj';

  let explicitScale = (args.explicitScaleMask ?? 0) & 0xfff;
  if (!explicitScale && args.forcedScale && afeScaleIndexByName(args.forcedScale) >= 0) {
    explicitScale = namedAbsScaleMask(r, args.forcedScale);
  }

  const tension = afeTensionTableForChordType(r, typeLabel, narrowQuality, args.intervals);
  const scaleRes = afeRealChordScale(r, args.keyPc, args.keyMinor, {
    chordType: typeLabel,
    quality: narrowQuality,
    declared,
    explicitScale,
    isBorrowed: !!args.borrowedFrom,
    borrowedFrom: args.borrowedFrom ?? null,
    isSecondaryIi: args.isSecondaryIi,
    hasTargetMode: args.hasTargetMode,
    targetIsMinor: args.targetIsMinor,
  });

  const stableMask = afePcMask(tension.stable);
  const acceptableMask = afePcMask(tension.acceptable);
  const avoidMask = afePcMask(tension.avoid);
  const contract = afeClassifyPcs(declared, acceptableMask, scaleRes.mask, avoidMask);
  const relativeScaleMask = afeRotateMask12(scaleRes.mask, -r);

  return {
    ...contract,
    canonicalChordType: canonical,
    narrowQuality,
    chordScalePcs: scaleRes.pcs,
    chordScaleMask: scaleRes.mask,
    relativeScaleMask,
    stableMask,
    acceptableMask,
    usedFallback: scaleRes.usedFallback,
  };
}

/** 1:1 mirror of afe_h44_resolve_bass_anchor_pc (afe_render_bass_anchor.c). */
export function afeResolveBassAnchorPc(
  role: AfeBassRole | undefined,
  rootPc: number,
  intervals: readonly number[],
  pedalPc = -1
): number {
  switch (role) {
    case '3rd':
      return normPc(rootPc + (intervals.length > 1 ? intervals[1] : 4));
    case '5th':
      return normPc(rootPc + (intervals.length > 2 ? intervals[2] : 7));
    case '7th':
      return normPc(rootPc + (intervals.length > 3 ? intervals[3] : 10));
    case 'pedal':
      return normPc(pedalPc >= 0 ? pedalPc : rootPc);
    case 'root':
    default:
      return normPc(rootPc);
  }
}

/* ============================================================================
 * 5. Full 67 H44 Progressions Pool (from progressions.json)
 * ========================================================================== */

export const AFE_H44_PROTOTYPES: readonly AfeH44ProgressionPrototype[] =
  progressionsRaw.prototypes as readonly AfeH44ProgressionPrototype[];

const H44_PROTOTYPE_BY_ID = new Map<string, AfeH44ProgressionPrototype>(
  AFE_H44_PROTOTYPES.map(proto => [proto.id, proto])
);

export function afeH44PrototypeById(id: string): AfeH44ProgressionPrototype | undefined {
  return H44_PROTOTYPE_BY_ID.get(id);
}

export function afeListH44Prototypes(filter?: {
  readonly style?: AfeHarmonyStyle;
  readonly mode?: AfeProtoMode;
  readonly role?: AfeProtoSectionRole;
  readonly maxBars?: number;
}): AfeH44ProgressionPrototype[] {
  return AFE_H44_PROTOTYPES.filter(p => {
    if (filter?.style && p.style !== filter.style) return false;
    if (filter?.mode && p.mode !== filter.mode) return false;
    if (filter?.role && !p.sectionRoles.includes(filter.role)) return false;
    if (filter?.maxBars !== undefined && p.lengthBars > filter.maxBars) return false;
    return true;
  });
}
