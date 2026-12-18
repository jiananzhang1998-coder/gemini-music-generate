/**
 * Deterministic Seed resolver, mirrored by GNU C17 resolve_seed_options.
 * L1a selects the song by style, groove, root, mode and texture complexity.
 * L1b supplies tempo and form. The assembler and preview share their palette
 * draws, including the reference material for L2. L3 uses the same seed for
 * drum kit and PAD decisions. L4 projects the resulting performance.
 *
 * Deeper search fields and pinned styles are for corpus diagnostics only.
 */
import {
  DEFAULT_AUDITION_BY_GROOVE,
  GROOVE_MODES,
  LOCKED_MODAL_INTERCHANGE_PROB,
  LOCKED_RHYTHMIC_DISPLACEMENT,
  LOCKED_SECONDARY_DOMINANT_PROB,
  TEMPLATE_META,
  TEMPLATE_ORDER,
} from './harmonyEngine';
import { INTRO_IDS, INTRO_WEIGHTS, OUTRO_IDS, OUTRO_WEIGHTS, STYLE_FORM_OPTIONS, STYLES } from './sectionArrangement';
import { drawSongPalette, rolePoolsFor, type RolePools } from './songAssembler';
import { isMinorTemplate } from './songForms';
import type {
  DrumKitVariantIndex,
  DynamicArc,
  GeneratorConfig,
  GrooveModeId,
  GrooveStyleBankId,
  IntroMode,
  OutroMode,
  ResolvedSongFormId,
  TemplateId,
  TemplatePartRole,
  TextureComplexity,
} from './types';

/** Style-authentic minor-key probability (%) indexed by STYLES order. */
export const STYLE_MINOR_PCT: readonly number[] = [55, 40, 50, 35, 40];

/** Style-authentic Arranger Ch4 PAD probability (%) when rolling a Seed (boombap, jazz, rnb, pop, pianosong). */
export const STYLE_PAD_PCT: readonly number[] = [60, 0, 75, 85, 85];

/** Per-groove musical BPM bounds [min, max] (even steps, strictly within STYLE_BPM_RANGE). */
export const GROOVE_BPM_MIN: readonly number[] = [76, 66, 96, 88, 78, 60, 88, 70, 66, 60];
export const GROOVE_BPM_MAX: readonly number[] = [92, 80, 132, 120, 96, 74, 120, 86, 90, 82];

/** Weighted song-form cutoffs matching STYLE_FORM_OPTIONS[style] order. */
export const STYLE_FORM_WEIGHTS: Record<GrooveStyleBankId, readonly number[]> = {
  boombap: [70, 30],       // cycle_arc, compact
  jazz: [48, 32, 20],      // rondo, cycle_arc, jazz_blues
  rnb: [50, 30, 20],       // standard, abcb, compact
  pop: [50, 30, 20],       // standard, abcb, compact
  pianosong: [50, 30, 20], // standard, rondo, compact
};


/** SplitMix32 / Murmur3 finalizer — pure 32-bit unsigned arithmetic, bit-exact with C17 `seed_mix32`. */
export function seedMix32(x: number): number {
  let h = (x + 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** TEX1 uses its own bit so no other pool's draw or RNG cursor changes. */
export const SEED_TEXTURE_DOMAIN = 0x54455831;

function complexityForStyleRoot(styleRoot: number): TextureComplexity {
  return seedMix32((styleRoot ^ SEED_TEXTURE_DOMAIN) >>> 0) & 1 ? 'simple' : 'complex';
}

export function getGrooveBpmRange(groove: GrooveModeId): { min: number; max: number } {
  const idx = GROOVE_MODES.indexOf(groove);
  return {
    min: GROOVE_BPM_MIN[idx] ?? 70,
    max: GROOVE_BPM_MAX[idx] ?? 120,
  };
}

interface CoreSeedFields {
  seed: number;
  styleIndex: number;
  style: GrooveStyleBankId;
  grooveIndex: number;
  groove: GrooveModeId;
  keyRootPc: number;
  songMinor: boolean;
  textureComplexity: TextureComplexity;
  tempoBpm: number;
  songForm: ResolvedSongFormId;
  drumKitVariant: DrumKitVariantIndex;
  popBKitProgram: 16 | 24;
  padAssigned: boolean;
}

export interface SeedFunnelSnapshot extends CoreSeedFields {
  introMode: IntroMode;
  outroMode: OutroMode;
  dynamicArc: DynamicArc;
  templateA: TemplateId;
  templateB: TemplateId;
  templateC: TemplateId;
}

export type SeedInvariants = Partial<Pick<SeedFunnelSnapshot,
  | 'style' | 'groove' | 'keyRootPc' | 'songMinor' | 'textureComplexity'
  | 'tempoBpm' | 'songForm' | 'introMode' | 'outroMode' | 'dynamicArc'
  | 'templateA' | 'templateB' | 'templateC' | 'drumKitVariant' | 'popBKitProgram'
>>;

// Deep corpus probes may check many candidate songs against the same pool.
const rolePoolCache = new Map<string, RolePools>();
function getCachedRolePools(style: GrooveStyleBankId, minor: boolean, form: ResolvedSongFormId): RolePools {
  const key = [style, +minor, form].join('/');
  let pools = rolePoolCache.get(key);
  if (!pools) {
    pools = rolePoolsFor(style, minor, TEMPLATE_ORDER, id => TEMPLATE_META[id].bars, form);
    rolePoolCache.set(key, pools);
  }
  return pools;
}

function pickWeighted(weights: readonly number[], roll100: number): number {
  let rem = roll100;
  for (let i = 0; i < weights.length; i++) {
    if (rem < weights[i]) return i;
    rem -= weights[i];
  }
  return 0;
}

function resolveCoreFields(rawSeed: number, pinnedStyleIndex = -1): CoreSeedFields {
  const seed = rawSeed >>> 0;
  const styleIndex =
    pinnedStyleIndex >= 0 && pinnedStyleIndex < STYLES.length
      ? pinnedStyleIndex
      : seedMix32((seed ^ 0x5354594c) >>> 0) % STYLES.length;
  const style = STYLES[styleIndex];
  // Domain-separate immediately at the Style layer so identical seeds across styles never collide.
  const styleRoot = seedMix32((seed ^ Math.imul(styleIndex + 1, 0x27d4eb2d)) >>> 0);

  const subGroove = seedMix32((styleRoot ^ 0x47525631) >>> 0) & 1;
  const grooveIndex = styleIndex * 2 + subGroove;
  const groove = GROOVE_MODES[grooveIndex];
  const keyRootPc = seedMix32((styleRoot ^ 0x4b455931) >>> 0) % 12;
  const songMinor = seedMix32((styleRoot ^ 0x4d4f4431) >>> 0) % 100 < STYLE_MINOR_PCT[styleIndex];

  const minBpm = GROOVE_BPM_MIN[grooveIndex];
  const maxBpm = GROOVE_BPM_MAX[grooveIndex];
  const bpmSteps = ((maxBpm - minBpm) >> 1) + 1;
  const tempoBpm = minBpm + (seedMix32((styleRoot ^ 0x42504d31) >>> 0) % bpmSteps) * 2;

  const formRoll = seedMix32((styleRoot ^ 0x46524d31) >>> 0) % 100;
  const formIdx = pickWeighted(STYLE_FORM_WEIGHTS[style], formRoll);
  const songForm = STYLE_FORM_OPTIONS[style][formIdx].id;

  const drumKitVariant = (seedMix32((styleRoot ^ 0x44524d31) >>> 0) & 1) as DrumKitVariantIndex;
  const popBKitProgram: 16 | 24 = seedMix32((styleRoot ^ 0x504f5042) >>> 0) & 1 ? 24 : 16;
  const padAssigned = seedMix32((styleRoot ^ 0x50414430) >>> 0) % 100 < STYLE_PAD_PCT[styleIndex];

  return {
    seed,
    styleIndex,
    style,
    grooveIndex,
    groove,
    keyRootPc,
    songMinor,
    textureComplexity: complexityForStyleRoot(styleRoot),
    tempoBpm,
    songForm,
    drumKitVariant,
    popBKitProgram,
    padAssigned,
  };
}

function resolvePaletteFields(core: CoreSeedFields): Pick<
  SeedFunnelSnapshot,
  'templateA' | 'templateB' | 'templateC' | 'introMode' | 'outroMode' | 'dynamicArc'
> {
  const pools = getCachedRolePools(core.style, core.songMinor, core.songForm);
  const { templateA, templateB, templateC, introMode, outroMode, dynamicArc } =
    drawSongPalette(core.style, core.songMinor, core.seed, core.songForm, pools);
  return { templateA, templateB, templateC, introMode, outroMode, dynamicArc };
}

/**
 * Inspect every compositional layer resolved strictly from a single Seed
 * (or with an optional pinned style for C17/tool callers).
 */
export function inspectSeedFunnel(
  seed: number,
  pinnedStyle?: GrooveStyleBankId
): SeedFunnelSnapshot {
  const styleIdx = pinnedStyle ? STYLES.indexOf(pinnedStyle) : -1;
  const core = resolveCoreFields(seed, styleIdx);
  const pal = resolvePaletteFields(core);
  return { ...core, ...pal };
}

/**
 * Resolve a single 32-bit Seed into a complete, canonical `GeneratorConfig`
 * (1:1 identical with GNU C17 `resolve_seed_options(seed, style_override)`).
 */
export function resolveSeedToConfig(
  seed: number,
  pinnedStyle?: GrooveStyleBankId
): GeneratorConfig {
  const snap = inspectSeedFunnel(seed, pinnedStyle);
  return {
    template: snap.templateA,
    songAssembly: snap.songForm,
    songMinor: snap.songMinor,
    introMode: 'auto',
    outroMode: 'auto',
    dynamicArc: 'auto',
    templateA: 'auto',
    templateB: 'auto',
    templateC: 'auto',
    autoSectionArrangement: true,
    textureComplexity: snap.textureComplexity,
    harmonyLayer: 'borrowed_connector',
    harmonyL2Mask: 7,
    groove: snap.groove,
    drumKitVariant: snap.drumKitVariant,
    popBKitProgram: snap.popBKitProgram,
    auditionTexture: DEFAULT_AUDITION_BY_GROOVE[snap.groove] ?? 'groove_comp',
    afePattern: 0,
    afeNarrow: false,
    keyRootPc: snap.keyRootPc,
    tempoBpm: snap.tempoBpm,
    secondaryDominantProb: LOCKED_SECONDARY_DOMINANT_PROB,
    modalInterchangeProb: LOCKED_MODAL_INTERCHANGE_PROB,
    rhythmicDisplacement: LOCKED_RHYTHMIC_DISPLACEMENT,
    drumsEnabled: true,
    drumFillEnabled: true,
    bassMode: snap.style === 'pianosong' ? 'auto' : 'on',
    padEnabled: snap.padAssigned,
    padProgram: 'auto',
    seed: snap.seed,
  };
}

/** Fast check whether `seed` matches all invariants (checks O(1) hashes before palette RNG). */
export function seedMatchesInvariants(seed: number, inv: SeedInvariants): boolean {
  const core = resolveCoreFields(seed);
  if (inv.style !== undefined && core.style !== inv.style) return false;
  if (inv.groove !== undefined && core.groove !== inv.groove) return false;
  if (inv.keyRootPc !== undefined && core.keyRootPc !== inv.keyRootPc) return false;
  if (inv.songMinor !== undefined && core.songMinor !== inv.songMinor) return false;
  if (inv.textureComplexity !== undefined && core.textureComplexity !== inv.textureComplexity) return false;
  if (inv.tempoBpm !== undefined && core.tempoBpm !== inv.tempoBpm) return false;
  if (inv.songForm !== undefined && core.songForm !== inv.songForm) return false;
  if (inv.drumKitVariant !== undefined && core.drumKitVariant !== inv.drumKitVariant) return false;
  if (inv.popBKitProgram !== undefined && core.popBKitProgram !== inv.popBKitProgram) return false;

  const needPalette =
    inv.introMode !== undefined ||
    inv.outroMode !== undefined ||
    inv.dynamicArc !== undefined ||
    inv.templateA !== undefined ||
    inv.templateB !== undefined ||
    inv.templateC !== undefined;

  if (!needPalette) return true;

  if (core.songForm === 'cycle_arc' && inv.templateB !== undefined) return false;
  const palette = resolvePaletteFields(core);
  for (const key of ['templateA', 'templateB', 'templateC', 'introMode', 'outroMode', 'dynamicArc'] as const) {
    if (inv[key] !== undefined && palette[key] !== inv[key]) return false;
  }
  return true;
}

/** Advance a seed deterministically to a fresh readable starting point (always != currentSeed). */
export function nextFunnelSeedStart(currentSeed: number): number {
  const mixed = ((Math.imul((currentSeed >>> 0) ^ 0x517cc1b7, 1664525) + 1013904223) >>> 0);
  const next = (1 + (mixed % 999999)) >>> 0;
  return next === (currentSeed >>> 0) ? (next % 999999) + 1 : next;
}

// Rule out impossible source/edge locks once, before visiting any seeds.
// B and C still depend on the actual preceding draws inside each palette.
function hasCandidatePalette(inv: SeedInvariants): boolean {
  const locked = inv.templateA ?? inv.templateB ?? inv.templateC;
  if (!locked && !inv.introMode && !inv.outroMode) return true;
  const minor = locked !== undefined && isMinorTemplate(locked);
  if (locked && inv.songMinor !== undefined && inv.songMinor !== minor) return false;
  return STYLES.some((style, i) => {
    if (inv.style && inv.style !== style) return false;
    if (inv.groove && (GROOVE_MODES.indexOf(inv.groove) >> 1) !== i) return false;
    if (inv.introMode && !INTRO_WEIGHTS[i][INTRO_IDS.indexOf(inv.introMode)]) return false;
    if (inv.outroMode && !OUTRO_WEIGHTS[i][OUTRO_IDS.indexOf(inv.outroMode)]) return false;
    return STYLE_FORM_OPTIONS[style].some(({ id }) => {
      if (inv.songForm && inv.songForm !== id) return false;
      if (!locked) return true;
      const pools = getCachedRolePools(style, minor, id);
      return (!inv.templateA || pools.A.includes(inv.templateA)) &&
        (!inv.templateB || pools.B.includes(inv.templateB)) &&
        (!inv.templateC || pools.C.includes(inv.templateC));
    });
  });
}

/**
 * Constrained Seed Search (1:1 identical with C17 `find_seed_matching`):
 * - Phase 1 scans readable 6-digit seeds in `[1 .. 999,999]` (up to 65,536 steps, stride 7919, gcd=1)
 * - Phase 2 spills into full 32-bit `uint32` space (stride 2654435761, coprime to 2^32) for dense multi-locks.
 */
export function findSeedMatching(
  invariants: SeedInvariants,
  startSeed: number,
  maxAttempts = 400_000
): number | null {
  if (!hasCandidatePalette(invariants)) return null;
  const base = startSeed >>> 0;
  const phase1 = Math.min(maxAttempts, 65_536);
  for (let k = 0; k < phase1; k++) {
    const cand = (1 + ((base + Math.imul(k, 7919)) >>> 0) % 999_999) >>> 0;
    if (seedMatchesInvariants(cand, invariants)) return cand;
  }
  for (let k = phase1; k < maxAttempts; k++) {
    const cand = (base + Math.imul(k + 1, 2654435761)) >>> 0;
    if (cand === 0) continue;
    if (seedMatchesInvariants(cand, invariants)) return cand;
  }
  return null;
}

const RELAX_ORDER: ReadonlyArray<keyof SeedInvariants> = [
  'templateC',
  'templateB',
  'templateA',
  'outroMode',
  'introMode',
  'dynamicArc',
  'tempoBpm',
  'popBKitProgram',
  'drumKitVariant',
  'songForm',
  'textureComplexity',
  'keyRootPc',
  'groove',
  'songMinor',
  'style',
];

/**
 * Corpus diagnostic for over-constrained combinations. Browser selection uses findSeedMatching.
 * If an extreme multi-lock combination cannot be satisfied within budget, gracefully relaxes only
 * the lowest-priority older locks. Callers pin any required parents along with the selection.
 * If even the pinned combination fails, return null and preserve the original locks.
 */
export function findSeedWithRelaxation(
  invariants: SeedInvariants,
  startSeed: number,
  pinnedKeys: ReadonlyArray<keyof SeedInvariants> = [],
  maxAttempts = 250_000
): { seed: number | null; effectiveInvariants: SeedInvariants; relaxedKeys: Array<keyof SeedInvariants> } {
  const direct = findSeedMatching(invariants, startSeed, maxAttempts);
  if (direct !== null) {
    return { seed: direct, effectiveInvariants: { ...invariants }, relaxedKeys: [] };
  }
  const pinned = new Set(pinnedKeys);
  const working: SeedInvariants = { ...invariants };
  const relaxedKeys: Array<keyof SeedInvariants> = [];
  for (const key of RELAX_ORDER) {
    if (working[key] === undefined || pinned.has(key)) continue;
    delete working[key];
    relaxedKeys.push(key);
    const hit = findSeedMatching(working, startSeed, maxAttempts);
    if (hit !== null) {
      return { seed: hit, effectiveInvariants: working, relaxedKeys };
    }
  }
  // An exhausted search must never commit an unverified seed or release existing locks.
  return { seed: null, effectiveInvariants: { ...invariants }, relaxedKeys: [] };
}

/** Validate whether a template belongs to (style, songMinor, role) pool. */
export function isTemplateInPool(
  style: GrooveStyleBankId,
  songMinor: boolean,
  role: TemplatePartRole,
  templateId: TemplateId,
  form?: ResolvedSongFormId
): boolean {
  return STYLE_FORM_OPTIONS[style]?.some(({ id }) =>
    (!form || form === id) && getCachedRolePools(style, songMinor, id)[role].includes(templateId)) ?? false;
}
