import { isMinorTemplate } from './songForms';
import { templateCadenceEnd, templateHasRole, templateHasStyle } from './templateTags';
import {
  arrangeParts, BODY_SOURCE_BARS, bodySectionLabel, FORM_IDS, INTRO_IDS, INTRO_WEIGHTS, OUTRO_IDS, OUTRO_WEIGHTS,
  roleSectionLength, sectionBars, SONG_FORM_SKELETONS, STYLE_FORM_OPTIONS, STYLES,
} from './sectionArrangement';
import type { GeneratorConfig, GrooveStyleBankId, ResolvedSongFormId, SongFormArchitecture, SongPalette, SongSection, SongSectionSlotRef, TemplateId, TemplatePartRole } from './types';
export { SONG_FORM_SKELETONS };

export interface TemplateArrangementProfile {
  startRoot: number;        // 0..11 bar-1 downbeat relative root
  endRoot: number;          // 0..11 final chord relative root
  rootFingerprint: number;  // 4 x 4-bit packed bar-downbeat relative roots (bars 1..4)
  axisTierCode: 0 | 1 | 2;  // 0 = diatonic, 1 = tonicize_only, 2 = parallel_borrow
  cadenceClosed: boolean;   // true iff final chord lands on home tonic (relRoot === 0)
  bars: number;             // 4 | 8 | 12
}

type ArrangementProfileProvider = (id: TemplateId) => TemplateArrangementProfile;
let arrangementProfileProvider: ArrangementProfileProvider | null = null;

export function setArrangementProfileProvider(provider: ArrangementProfileProvider) {
  arrangementProfileProvider = provider;
}

export function computeRootFingerprint(
  bps: readonly { durationBeats: number; relRoot: number }[]
): number {
  let fp = 0;
  for (let bar = 0; bar < 4; bar++) {
    const targetBeat = bar * 4;
    let cursor = 0;
    let root = bps[0]?.relRoot ?? 0;
    for (let i = 0; i < bps.length; i++) {
      const end = cursor + bps[i].durationBeats;
      if (targetBeat < end - 1e-6) {
        root = bps[i].relRoot;
        break;
      }
      cursor = end;
    }
    fp |= (root & 0x0f) << (bar * 4);
  }
  return fp;
}

export function rootOverlapCount(fpA: number, fpB: number): number {
  let count = 0;
  for (let bar = 0; bar < 4; bar++) {
    if (((fpA >> (bar * 4)) & 0x0f) === ((fpB >> (bar * 4)) & 0x0f)) count++;
  }
  return count;
}

function pickScoredCandidate(
  pool: readonly TemplateId[],
  scores: readonly number[],
  roll: number,
  window = 28,
  minimum?: readonly number[]
): TemplateId {
  let maxScore = scores[0];
  for (let i = 1; i < scores.length; i++) {
    if (scores[i] > maxScore) maxScore = scores[i];
  }
  // Keep eligible scores reachable. B uses a lower floor for repeated starting roots.
  const baseOffset = maxScore - (window + 6);
  const weight = (i: number) => Math.max(minimum?.[i] ?? 4, scores[i] - baseOffset);
  let totalWeight = 0;
  for (let i = 0; i < scores.length; i++) totalWeight += weight(i);
  let target = Math.floor(roll * totalWeight);
  for (let i = 0; i < scores.length; i++) {
    const w = weight(i);
    if (target < w) return pool[i];
    target -= w;
  }
  return pool[0];
}

function profile(id: TemplateId) {
  if (!arrangementProfileProvider) throw new Error('Missing template arrangement profiles');
  return arrangementProfileProvider(id);
}

function compatible(a: TemplateId, b: TemplateId) {
  return a !== b && rootOverlapCount(profile(a).rootFingerprint, profile(b).rootFingerprint) < 3;
}

// This tier depends only on the form and source pools. Resolve it before
// exposing A to seed search, the inspector or the weighted draw.
function automaticHeads(form: ResolvedSongFormId, sources: TemplateId[], poolB: TemplateId[]) {
  if (!poolB.length) return sources;
  const viable = sources.filter(a => poolB.some(b => compatible(a, b)));
  if (!viable.length) return sources;
  // A blues chorus always begins on I/i. Tonic heads remain eligible.
  if (form === 'jazz_blues') return viable;
  const contrasting = viable.filter(a =>
    poolB.some(b => compatible(a, b) && profile(a).startRoot !== profile(b).startRoot));
  return contrasting.length ? contrasting : viable;
}

/**
 * First-principles coherent A -> B -> C palette solver (1:1 identical with GNU C17):
 * - A (Verse / Head): favors clean diatonic/head tonic-anchored skeletons
 * - B (Chorus / Peak): conditioned on A — rewards starting-gravity contrast (I -> IV/vi) & crushes lookalikes
 * - C (Bridge / Drop): conditioned on A & B — rewards away-from-tonic starts, OPEN dominant suspension, domain borrowing & zero overlap
 * Always consumes exact 2 (cycle_arc) or 3 (other forms) RNG draws so manual overrides never shift Intro/Outro/Arc.
 */
export function selectSongTemplatesABC(
  style: GrooveStyleBankId,
  isMinor: boolean,
  form: ResolvedSongFormId,
  pools: RolePools,
  rng: () => number,
  overrides: Pick<GeneratorConfig, 'templateA' | 'templateB' | 'templateC'> = {}
): { templateA: TemplateId; templateB: TemplateId; templateC: TemplateId } {
  const { A: heads, B: poolB, C: poolC, manualA } = pools;

  // 1. Select A (Verse / Head / Main Groove — Clean Tonic Anchor)
  const rollA = rng();
  const scoresA = heads.map((id) => {
    const p = profile(id);
    let sc = 50;
    if (p.axisTierCode === 0) sc += 16;
    else if (p.axisTierCode === 1) sc += style === 'jazz' ? 16 : 10;
    else sc += style === 'jazz' && isMinor ? 8 : -4;
    if (p.startRoot === 0) sc += 16;
    else if ((p.startRoot === 2 || p.startRoot === 5) && (style === 'boombap' || style === 'rnb')) sc += 10;
    if (!p.cadenceClosed) sc += 6;
    if (p.bars === 8 && style !== 'boombap') sc += 6;
    return sc;
  });
  const autoA = pickScoredCandidate(heads, scoresA, rollA, 28);
  const profAutoA = profile(autoA);

  // 2. Select B conditioned on autoA (Chorus / Peak — Contrasting Gravity & Zero Lookalike)
  let autoB = autoA;
  if (form !== 'cycle_arc') {
    const rollB = rng();
    const candB = poolB.filter((id) => id !== autoA);
    const distinct = candB.filter(id => compatible(autoA, id));
    const effB = distinct.length ? distinct : candB.length ? candB : poolB;
    const scoresB = effB.map((id) => {
      const p = profile(id);
      let sc = 50;
      if (profAutoA.startRoot === 0) {
        if (p.startRoot === 5) sc += 16;
        else if (p.startRoot === 8 || p.startRoot === 9) sc += 14;
        else if (p.startRoot === 2 || p.startRoot === 3) sc += 10;
      } else {
        if (p.startRoot === 0) sc += 14;
        else if (p.startRoot !== profAutoA.startRoot) sc += 12;
        else sc -= 4;
      }
      const ov = rootOverlapCount(profAutoA.rootFingerprint, p.rootFingerprint);
      if (ov >= 3) sc -= 50;
      else if (ov === 2) sc -= 14;
      else if (ov === 0) sc += 10;
      if (profAutoA.axisTierCode === 2 && p.axisTierCode === 0) sc -= 8;
      if (p.cadenceClosed) sc += 6;
      if (p.bars === 8) sc += 6;
      return sc;
    });
    autoB = pickScoredCandidate(effB, scoresB, rollB, 28);
  }
  const profAutoB = profile(autoB);

  // 3. Select C conditioned on autoA & autoB (Bridge / Drop — Away From Tonic + Open Suspension + domain borrowing)
  const rollC = rng();
  const candC = poolC.filter((id) => id !== autoA && id !== autoB);
  const effC = candC.length > 0 ? candC : poolC.filter((id) => id !== autoA);
  const finalPoolC = effC.length > 0 ? effC : poolC;
  const scoresC = finalPoolC.map((id) => {
    const p = profile(id);
    let sc = 50;
    if (p.startRoot !== 0) sc += 22;
    if (p.startRoot !== profAutoB.startRoot) sc += 14;
    if (p.startRoot !== profAutoA.startRoot) sc += 6;
    if (!p.cadenceClosed && p.endRoot === 7) sc += 16;
    else if (!p.cadenceClosed) sc += 10;
    else sc -= 8;
    if (style !== 'boombap' && p.axisTierCode <= 1) sc += 14;
    else if (style === 'boombap' && p.axisTierCode === 0) sc += 10;
    const ovA = rootOverlapCount(profAutoA.rootFingerprint, p.rootFingerprint);
    const ovB = rootOverlapCount(profAutoB.rootFingerprint, p.rootFingerprint);
    const maxOv = ovA > ovB ? ovA : ovB;
    if (maxOv >= 3) sc -= 45;
    else if (maxOv === 2) sc -= 12;
    return sc;
  });
  const autoC = pickScoredCandidate(finalPoolC, scoresC, rollC, 28);

  const templateA =
    overrides.templateA && overrides.templateA !== 'auto' && manualA.includes(overrides.templateA)
      ? overrides.templateA
      : autoA;
  const templateB =
    form === 'cycle_arc'
      ? templateA
      : overrides.templateB && overrides.templateB !== 'auto' && poolB.includes(overrides.templateB)
        ? overrides.templateB
        : autoB;
  const templateC =
    overrides.templateC && overrides.templateC !== 'auto' && poolC.includes(overrides.templateC)
      ? overrides.templateC
      : autoC;

  return { templateA, templateB, templateC };
}

export const SONG_FORM_OPTIONS = [
  { id: 'auto', shortLabel: '按风格', label: '按风格选择正文', summary: '流行、灵魂乐与钢琴采用标准曲式，爵士回旋/AABA，Lo-Fi Beat 循环' },
  ...FORM_IDS.map((id, i) => {
    const shortLabel = ['标准', '紧凑', '回旋', '渐进循环', '现代四段', '12 小节蓝调'][i];
    const summary = SONG_FORM_SKELETONS[id].map(bodySectionLabel).join(' → ');
    return { id, shortLabel, label: shortLabel + ' · ' + summary, summary };
  }),
];
export function isAssembledSongMode(mode?: SongFormArchitecture) {
  return mode !== undefined && mode !== 'single';
}
export function resolveSongFormForStyle(style: GrooveStyleBankId, requested?: SongFormArchitecture): ResolvedSongFormId {
  if (requested === 'jazz_blues' && style !== 'jazz') requested = 'auto';
  if (requested === 'lofi_arc') return 'cycle_arc';
  if (requested === 'jazz_head') return 'rondo';
  if (requested && requested !== 'auto' && requested !== 'single') return requested;
  return style === 'boombap' ? 'cycle_arc' : style === 'jazz' ? 'rondo' : 'standard';
}
export function arrangementRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function weightedIndex(weights: number[], roll: number) {
  let percent = Math.floor(roll * 100);
  for (const [index, weight] of weights.entries()) {
    if (percent < weight) return index;
    percent -= weight;
  }
  return 0;
}
export function resolveSlotTemplate(p: Pick<SongPalette, 'templateIntro' | 'templateOutro' | 'templateA' | 'templateB' | 'templateC'>, slot: SongSectionSlotRef) {
  return slot === 'intro' ? p.templateIntro : slot === 'outro' ? p.templateOutro : p[`template${slot}`];
}
/** Without a form, diagnostics see the union of roles available across the style. */
export function getRoleHarmonyPool(
  style: GrooveStyleBankId,
  isMinor: boolean,
  role: TemplatePartRole,
  templateOrder: readonly TemplateId[],
  getBars: (id: TemplateId) => number,
  form?: ResolvedSongFormId
): TemplateId[] {
  const pool = (id: ResolvedSongFormId) => rolePoolsFor(style, isMinor, templateOrder, getBars, id)[role];
  if (form) return pool(resolveSongFormForStyle(style, form));
  const union = new Set(STYLE_FORM_OPTIONS[style].flatMap(({ id }) => pool(id)));
  return templateOrder.filter(id => union.has(id));
}
type PaletteOptions = Pick<GeneratorConfig,
  'introMode' | 'outroMode' | 'dynamicArc' | 'templateA' | 'templateB' | 'templateC'> &
  Partial<Pick<GeneratorConfig, 'textureComplexity' | 'groove' | 'bassMode'>>;
// Explicit requests may use any source that fits the slot. They do not
// participate in the automatic A/B contrast ranking or change the RNG cursor.
export type RolePools = Record<TemplatePartRole, TemplateId[]> & { manualA: TemplateId[] };

export function rolePoolsFor(style: GrooveStyleBankId, isMinor: boolean,
  templateOrder: readonly TemplateId[], getBars: (id: TemplateId) => number, form: ResolvedSongFormId): RolePools {
  const sources = templateOrder.filter(id => templateHasStyle(id, style) && isMinorTemplate(id) === isMinor);
  const pool = (role: TemplatePartRole) => {
    const bars = roleSectionLength(form, role);
    if (!bars) return [];
    const lengths: readonly number[] = BODY_SOURCE_BARS[bars];
    return sources.filter(id => lengths.includes(getBars(id)) && templateHasRole(id, role));
  };
  const manualA = pool('A'), B = pool('B');
  return { A: automaticHeads(form, manualA, B), B, C: pool('C'), manualA };
}

// Seed inspection and arrangement must consume identical draws, including the
// missing B in cycle_arc. Keep the order in sync with C17 song_palette_options.
export function drawSongPalette(style: GrooveStyleBankId, isMinor: boolean, seed: number,
  form: ResolvedSongFormId, pools: RolePools, config: PaletteOptions = {}) {
  if (!pools.A.length || (!pools.B.length && form !== 'cycle_arc') || !pools.C.length) {
    throw new Error(`Missing ${style}/${isMinor} A/B/C progression pool`);
  }
  const rng = arrangementRng(seed ^ 0x41424350);
  const templates = selectSongTemplatesABC(style, isMinor, form, pools, rng, config);
  const styleIndex = STYLES.indexOf(style);
  const autoIntro = INTRO_IDS[weightedIndex(INTRO_WEIGHTS[styleIndex], rng())];
  const autoOutro = OUTRO_IDS[weightedIndex(OUTRO_WEIGHTS[styleIndex], rng())];
  const autoArc = rng() < 0.5 ? 'progressive' : 'dramatic';
  const introMode = config.introMode && config.introMode !== 'auto' ? config.introMode : autoIntro;
  const outroMode = config.outroMode && config.outroMode !== 'auto' ? config.outroMode : autoOutro;
  const dynamicArc: SongPalette['arc'] = config.dynamicArc && config.dynamicArc !== 'auto' ? config.dynamicArc : autoArc;
  return { ...templates, introMode, outroMode, dynamicArc, teaseB: rng() < 0.5 };
}

export function buildSongPalette(style: GrooveStyleBankId, isMinor: boolean, seed: number,
  requestedForm: SongFormArchitecture, templateOrder: readonly TemplateId[], getBars: (id: TemplateId) => number,
  config: PaletteOptions = {}): SongPalette {
  const form = resolveSongFormForStyle(style, requestedForm);
  const pools = rolePoolsFor(style, isMinor, templateOrder, getBars, form);
  const { templateA, templateB, templateC, introMode: intro, outroMode: outro, dynamicArc: arc, teaseB } =
    drawSongPalette(style, isMinor, seed, form, pools, config);
  const templateIntro = intro === 'half_strip' && style === 'pop' && teaseB ? templateB : templateA;
  const lastBody = SONG_FORM_SKELETONS[form].at(-1)!;
  const templateOutro =
    outro === 'tag_3x'
      ? (lastBody.startsWith('B') ? templateB : templateA)
      : outro === 'half_strip'
        ? (lastBody.startsWith('B') && templateCadenceEnd(templateB) === 'CLOSED'
            ? templateB
            : templateCadenceEnd(templateA) !== 'CLOSED' && form !== 'cycle_arc'
              ? templateB
              : templateA)
        : templateA;
  const templates = { templateA, templateB, templateC, templateIntro, templateOutro };
  const profiles = [...(intro === 'none' ? [] : ['in_' + intro]), ...SONG_FORM_SKELETONS[form],
  ...(outro === 'none' ? [] : ['out_' + outro])];
  let songBar = 0;
  const sections: SongSection[] = profiles.map((profile, cycleIndex) => {
    const slotRef = profile.startsWith('in_') ? 'intro' : profile.startsWith('out_') ? 'outro' : profile[0] as TemplatePartRole;
    const template = resolveSlotTemplate(templates, slotRef);
    const role = template === templateA ? 'A' : 'B';
    const label = slotRef === 'intro' ? role + '(引)' : slotRef === 'outro' ? role + '(尾)' : bodySectionLabel(profile);
    const rows = sectionBars(profile, arc, isMinor, style);
    const finalBody = cycleIndex === profiles.length - (outro === 'none' ? 1 : 2);
    const directives = rows.map(({ directive }, b) => ({
      ...directive, parts: arrangeParts(style, config.groove ?? style, profile, arc, b,
        rows.length, finalBody, config.textureComplexity === 'simple', directive, config.bassMode ?? 'auto', songBar + b),
    }));
    songBar += rows.length;
    return { cycleIndex, slotRef, template, profile, label, sectionMood: rows[0].mood, directives, bars: directives.length, energy: directives[0].energy, seam: 'none' };
  });
  for (const [i, sec] of sections.entries()) {
    const next = sections[i + 1];
    if (!next) continue;
    const bandEnters = next.sectionMood !== 'intimate';
    const sameThemeContinuation =
      sec.slotRef === next.slotRef && sec.profile === 'A1' && next.profile === 'A2';
    const rising =
      next.slotRef !== 'outro' &&
      bandEnters &&
      !sameThemeContinuation &&
      (sec.slotRef === 'intro' || next.energy >= sec.energy + 0.08);
    sec.seam = rising && !['in_dom_hold', 'in_last_4', 'in_vamp_pedal'].includes(sec.profile) ? 'buildup' : 'gentle';
    if (rising) next.directives[0].entry = true;
  }
  for (const section of sections) {
    section.directives.forEach(Object.freeze);
    Object.freeze(section.directives);
  }
  return { style, isMinor, form, ...templates, intro, outro, arc, sections };
}
