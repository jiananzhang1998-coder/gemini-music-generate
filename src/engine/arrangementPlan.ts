import { createCompModule } from './afeComp';
import { isSplitSeam } from './arrangementSeam';
import { shouldEnableBassForChord } from './bassPadEngine';
import { computeSectionFillPlan, GROOVE_MODE_META, planBarRhythm } from './corpus100';
import type { PlannedBand } from './instrumentWhitelist';
import { COMP_CONNECT_PATTERNS } from './sectionArrangement';
import { MIDI_PPQN } from './midiNotes';
import { planCompRelease } from './pianoCompPrimitives';
import { planPadBars, planPadCutTick } from './padEngine';
import type { ChordEvent, GeneratorConfig, SongPalette } from './types';

// Enum order shared with comp_plan.h. The palette binds a base pattern. A fill,
// a tacet or a narrow register still uses the corresponding authored companion.
const roles = ['free', 'bed', 'primary', 'lift', 'answer'] as const;
type Part = 'intro' | 'A' | 'B' | 'C' | 'outro';
const partRole: Record<Part, number> = { intro: 1, A: 2, B: 3, C: 4, outro: 1 };

export function planArrangement(config: GeneratorConfig, score: ChordEvent[], palette: SongPalette | undefined,
  barEnergies: number[], band: PlannedBand, authoredForm: boolean, originalH44: boolean,
  avoidMasks: readonly number[]) {
  const totalBars = barEnergies.length;
  const groove = config.groove, meta = GROOVE_MODE_META[groove];
  const variant = config.drumKitVariant ?? 0;
  const { minor, contract, kit, instruments } = band;
  const simple = config.textureComplexity === 'simple';
  const drums = config.drumsEnabled !== false;
  const drumSeed = (config.seed ^ 0x4452554d) >>> 0;
  const directives = palette?.sections.flatMap(s => s.directives);
  // Overwrite only the execution copy. L1b directives stay frozen across L2/L3.
  // The final score owns the seam. A written 2+2 buildup gets the same
  // two-slot bridge and one bass approach as an inserted 2+2 buildup.
  if (palette && directives) {
    for (let i = 1; i < score.length; ++i) {
      const ch = score[i], sec = palette.sections[ch.cycleIndex];
      if (sec.seam !== 'buildup' || ch.durationBeats !== 2 || score[i-1].durationBeats !== 2 ||
          !isSplitSeam(score, i)) continue;
      const end = directives[ch.bar - 1];
      const cue = Object.freeze({ ...end, bridgeBar: true,
        ...(drums && end.dropOnSplit ? { drum: 'drum_drop' as const, fill: 0 as const } : {}) });
      directives[ch.bar - 1] = cue;
      score[i-1].directive = ch.directive = cue;
    }
  }
  const fills = computeSectionFillPlan(score, totalBars, !!palette);
  const pad = planPadBars(meta.bankGroove, groove, palette?.sections, palette?.arc, totalBars,
    config.padEnabled, simple, instruments.pad);
  const planner = createCompModule(() => {});
  const locked = !!palette && config.autoSectionArrangement === false && !!config.afePattern;
  const usePalette = !!palette && config.autoSectionArrangement !== false && !config.afePattern;
  const totalCycles = Math.max(1, ...score.map(c => c.cycleIndex + 1));
  const patterns = new Uint16Array(roles.length);
  const slotPatterns = new Uint16Array(roles.length);
  let cursor = 0, sectionStart = 0, sectionIndex = -1;
  const bars = barEnergies.map((energy, b) => {
    while (cursor + 1 < score.length && score[cursor+1].bar <= b + 1) ++cursor;
    const ch = score[cursor], section = palette?.sections[ch.cycleIndex];
    if (ch.cycleIndex !== sectionIndex) { sectionStart = b; sectionIndex = ch.cycleIndex; }
    const dir = directives?.[b];
    const parts = dir?.parts;
    const nextDir = directives?.[b + 1];
    const nextSection = palette?.sections[ch.cycleIndex + 1];
    const sectionEnd = section ? (b - sectionStart === section.bars - 1) : ((b + 1) % 8 === 0);
    const rhythm = planBarRhythm(kit, b, drumSeed, parts?.drumSparse ?? simple, drums, config.drumFillEnabled !== false, fills[b], {
      drum: dir?.drum, nextDrum: nextDir?.drum, nextEntry: nextDir?.entry,
      nextIsOutro: sectionEnd && nextSection?.slotRef === 'outro',
      energy, sectionEnd, barInSection: b-sectionStart,
    });
    const { audible, fill, drumFill } = rhythm;
    // The form retains its authored phrase markers, even when a simple
    // performance leaves them silent. Only bar.fill drives the arrangement.
    const drop = rhythm.drum === 'drum_drop';
    const solo = !!fill && contract.compFillAction === 'solo_piano_turnaround';
    const stop = drop || (!!fill && (contract.compFillAction === 'clear_beat4' || drumFill.bandStop));
    const transition = drop ? 'drop' : solo ? 'solo' : stop ? 'stop' :
      fill === 2 ? 'section' : fill === 1 ? 'phrase' : 'none';
    const role = usePalette && section ? planner.plan_role(partRole[section.slotRef], b-sectionStart, 0) : 0;
    const tier = ch.compTexture && dir ? dir.tier :
      config.auditionTexture === 'groove_flow' ? 2 : config.auditionTexture === 'groove_pulse' ? 0 : 1;
    const density = (parts?.compSparse ?? simple) && !config.afePattern ? tier | 0x80 : tier;
    const slotKey = !role && section ? partRole[section.slotRef] : 0;
    const seed = (config.seed ^ 0x5049414e ^ Math.imul(ch.cycleIndex, 0x9e3779b9)) >>> 0;
    const drawSeed = role ? config.seed ^ 0x5049414e :
      slotKey ? (config.seed ^ 0x5049414e ^ Math.imul(slotKey, 0x9e3779b9)) >>> 0 : seed;
    let pattern = role ? patterns[role] : slotKey ? slotPatterns[slotKey] : 0;
    if (!pattern) {
      pattern = planner.plan_pattern(meta.cIndex, variant, drawSeed,
        role, density, config.afePattern ?? 0, +!!config.afeNarrow, 1);
      if (role) patterns[role] = pattern;
      else if (slotKey) slotPatterns[slotKey] = pattern;
    }
    const use = locked ? 0 : (parts?.compSolo ?? !audible) ? 2 : fill ? 1 : 0;
    const allowPassing = !config.afePattern && !config.afeNarrow && !use &&
      (parts?.allowPassing ?? !simple) && COMP_CONNECT_PATTERNS.includes(pattern);
    const comp = Object.freeze({ role: roles[role], pattern, seed, density, use, allowPassing,
      releaseBy: rhythm.releaseBeat ?? (stop ? b*4 + 2.94 : undefined),
      endBeat: rhythm.releaseBeat ?? b*4 + (stop && contract.compFillAction === 'clear_beat4' ? 3 : 4) });
    return Object.freeze({ ...rhythm, bar: b+1, section: ch.cycleIndex, energy, entry: dir?.entry,
      attackBeat: drop ? b*4 + 2 : undefined, transition, stop, rhythmRest: solo || stop, comp, pad: pad.bars[b] });
  });

  // Entry belongs only to the slot covering its beat. Never reopen an
  // unavailable instrument, a silent pickup or a solo piano window.
  const bass = score.map(ch => {
    const bar = bars[ch.bar-1], entry = bar.bassEntryBeat;
    if (ch.directive?.parts?.bass === 'off' || (bar.drum === 'fill_in' &&
        (entry === undefined || entry < ch.beatStart || entry >= ch.beatStart + ch.durationBeats))) return false;
    // The assembled part already includes the user switch and auto policy.
    if (ch.directive?.parts) return true;
    return shouldEnableBassForChord(groove, config.bassMode ?? 'auto', ch.cycleIndex, totalCycles,
      drums, ch.bar, ch.sectionEnergy, totalBars, authoredForm || !!palette);
  });
  const rule = contract.chordChanges;
  const slots = score.map((ch, i) => {
    const prev = score[i-1], next = score[i+1], b = ch.bar - 1;
    const splitSeam = isSplitSeam(score, i);
    if (ch.directive && ch.directive.drum !== bars[b].drum)
      ch.directive = { ...ch.directive, drum: bars[b].drum, fill: bars[b].fill };
    if (splitSeam && ch.directive?.bridgeBar)
      ch.directive = { ...ch.directive, approach: true };
    const bassSparse = ch.directive?.parts ? ch.directive.parts.bass === 'support' : simple;
    const attackOnce = bars[b].attackBeat === ch.beatStart;
    const scoreStart = ch.beatStart, phraseBar = b % 4 + 1;
    const approach = prev && (prev.rootPc - ch.rootPc + 12) % 12;
    const resolving = phraseBar >= 3 && ch.rootPc === (ch.tonalDomainPc ?? config.keyRootPc) &&
      (approach === 7 || approach === 1);
    let gridStart = scoreStart;
    if (config.rhythmicDisplacement && !originalH44 && !ch.directive?.bridgeBar && rule.pickupBars.includes(phraseBar) &&
        prev && next && prev.cycleIndex === ch.cycleIndex && next.cycleIndex === ch.cycleIndex &&
        prev.durationBeats >= 2 && ch.durationBeats >= 2 && prev.symbol !== ch.symbol && !resolving) {
      if (scoreStart % 4 === 0 && !prev.directive?.hold && !ch.directive?.hold &&
          bars[b-1].transition === 'none' && bars[b-1].drumFill.mode !== 'quiet_taper' && !bars[b-1].comp.use && !bars[b].comp.use) {
        const request = Math.round(rule.pickupBeats * MIDI_PPQN);
        const lead = rule.bassEntry === 'with_piano' ? request :
          planner.plan_pickup(bars[b-1].comp.pattern, bars[b].comp.pattern, b, +bass[i], request, 0);
        gridStart -= lead / MIDI_PPQN;
      }
      if (scoreStart % 4 === 2 && rule.delayHalfBar) gridStart += 0.5;
    }
    const bassGridStart = (bass[i] ? bars[b].bassEntryBeat : undefined) ??
      (rule.bassEntry === 'with_piano' ? gridStart : Math.max(gridStart, scoreStart));
    const timing = Object.freeze({ scoreStart, scoreDuration: ch.durationBeats, gridStart, bassGridStart });
    const pickup = gridStart >= scoreStart ? 'none' : rule.bassEntry === 'with_piano' ? 'band' : 'comp';
    const release = planCompRelease(ch, groove, contract, j => {
      const bar = bars[j];
      return { stop: bar.stop, rhythmRest: bar.rhythmRest, fill: !!bar.fill, cutStep: bar.drumFill.cutStep, releaseBeat: bar.releaseBeat };
    });
    const padCutTick = planPadCutTick(ch, bars[b].pad.cutBeforeFill, j => bars[j]);
    ch.intervals = [...ch.intervals];
    Object.freeze(ch.intervals);
    Object.freeze(ch.lhNotes);
    Object.freeze(ch.rhNotes);
    if (ch.directive) Object.freeze(ch.directive);
    return Object.freeze({ harmony: Object.freeze(ch), timing, pickup, attackOnce, splitSeam, bass: bass[i], bassSparse, release, padCutTick, avoidMask: avoidMasks[i] });
  });
  return Object.freeze({ contract, kit, instruments, drumSeed, minor, pad, bars: Object.freeze(bars),
    slots: Object.freeze(slots), totalBars, ppqn: MIDI_PPQN });
}

export type ArrangementPlan = ReturnType<typeof planArrangement>;
