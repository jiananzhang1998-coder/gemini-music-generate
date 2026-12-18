import { answerLength, directSectionBar, phraseWindow, soloComp } from './bandDirector';
import { createCompModule, planCompBar } from './afeComp';
import { isSplitSeam } from './arrangementSeam';
import { shouldEnableBassForChord } from './bassPadEngine';
import { computeSectionFillPlan, GROOVE_MODE_META, planBarRhythm, regularKickGrid } from './corpus100';
import type { PlannedBand } from './instrumentWhitelist';
import { COMP_CONNECT_PATTERNS } from './sectionArrangement';
import { MIDI_PPQN } from './midiNotes';
import { planCompRelease } from './pianoCompPrimitives';
import { planPadBars, planPadCutTick } from './padEngine';
import { COMP_BUTTON, type ChordEvent, type GeneratorConfig, type SongPalette } from './types';

// Enum order shared with comp_plan.h. Cache the theme, never a per-bar companion.
const roles = ['free', 'bed', 'primary', 'lift', 'answer', 'outro'] as const;
type Part = 'intro' | 'A' | 'B' | 'C' | 'outro';
const partRole: Record<Part, number> = { intro: 1, A: 2, B: 3, C: 4, outro: 5 };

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
  const templateFills = palette ? undefined : computeSectionFillPlan(score, totalBars);
  const padPlan = planPadBars(meta.bankGroove, groove, palette?.sections, palette?.arc, totalBars,
    config.padEnabled, simple, instruments.pad);
  const planner = createCompModule(() => {});
  const usePalette = !!palette && config.autoSectionArrangement !== false && !config.afePattern;
  const totalCycles = Math.max(1, ...score.map(c => c.cycleIndex + 1));
  const patterns = new Uint16Array(roles.length);
  const slotPatterns = new Uint16Array(roles.length);
  function selectPattern(role: number, slotKey: number, seed: number, density: number, solo: boolean, fill: boolean) {
    const drawSeed = role ? config.seed ^ 0x5049414e :
      slotKey ? (config.seed ^ 0x5049414e ^ Math.imul(slotKey, 0x9e3779b9)) >>> 0 : seed;
    let pattern = role ? patterns[role] : slotKey ? slotPatterns[slotKey] : 0;
    if (!pattern) {
      pattern = planner.plan_pattern(meta.cIndex, variant, drawSeed,
        role, density, config.afePattern ?? 0, 1);
      if (role) patterns[role] = pattern;
      else if (slotKey) slotPatterns[slotKey] = pattern;
    }
    return { pattern, ...planCompBar(planner, pattern, config, solo, fill) };
  }
  let cursor = 0, sectionStart = 0, sectionIndex = -1;
  const bars = barEnergies.map((energy, b) => {
    while (cursor + 1 < score.length && score[cursor+1].bar <= b + 1) ++cursor;
    const ch = score[cursor], section = palette?.sections[ch.cycleIndex];
    if (ch.cycleIndex !== sectionIndex) { sectionStart = b; sectionIndex = ch.cycleIndex; }
    const split = ch.bar === b + 1 && ch.durationBeats === 2 && score[cursor-1]?.bar === ch.bar &&
      score[cursor-1].durationBeats === 2 && ch.beatStart === b * 4 + 2;
    const dir = palette && section ? directSectionBar(config, palette.style, section, b - sectionStart, split) : undefined;
    const parts = dir?.parts;
    const nextDir = directives?.[b + 1];
    const nextSection = palette?.sections[ch.cycleIndex + 1];
    const sectionEnd = section ? (b - sectionStart === section.bars - 1) : ((b + 1) % 8 === 0);
    const phrase = dir && section && section.slotRef !== 'intro' && section.slotRef !== 'outro' &&
      (b-sectionStart+1) % 4 === 0 && (dir.drum === 'drive' || dir.drum === 'groove' || dir.drum === 'stripped')
      ? phraseWindow(config, dir, nextDir, ch, score[cursor+1], regularKickGrid(kit, b, simple, dir.drum), padPlan.bars[b].tier)
      : undefined;
    const rhythm = planBarRhythm(kit, b, drumSeed, parts?.drumSparse ?? simple, drums, config.drumFillEnabled !== false, dir?.fill ?? templateFills![b], {
      drum: dir?.drum, entry: dir?.entry, phrase, nextDrum: nextDir?.drum, nextEntry: nextDir?.entry,
      nextIsOutro: sectionEnd && nextSection?.slotRef === 'outro',
      energy, sectionEnd, barInSection: b-sectionStart,
    });
    const { fill, drumFill } = rhythm;
    if (dir) {
      // All changes in this bar share the same decision. Only the final
      // change of a split buildup carries the approach to the next section.
      for (let j = cursor; j >= 0 && score[j].bar === b+1; --j) {
        score[j].directive = { ...dir, fill, ...(dir.bridgeBar && j === cursor && { approach: true }) };
      }
    }
    const drop = rhythm.drum === 'drum_drop';
    const solo = !!fill && contract.compFillAction === 'solo_piano_turnaround';
    const stop = drop || (!!fill && (contract.compFillAction === 'clear_beat4' || drumFill.bandStop));
    const transition = drop ? 'drop' : solo ? 'solo' : stop ? 'stop' :
      fill === 2 ? 'section' : fill === 1 ? 'phrase' : 'none';
    const role = usePalette && section ? planner.plan_role(partRole[section.slotRef], b-sectionStart, answerLength(config, section)) : 0;
    const tier = ch.compTexture && dir ? dir.tier :
      config.auditionTexture === 'groove_flow' ? 2 : config.auditionTexture === 'groove_pulse' ? 0 : 1;
    const density = (parts?.compSparse ?? simple) && !config.afePattern ? tier | 0x80 : tier;
    const slotKey = !role && section ? partRole[section.slotRef] : 0;
    const seed = (config.seed ^ 0x5049414e ^ Math.imul(ch.cycleIndex, 0x9e3779b9)) >>> 0;
    const { pattern, use, resolvedPattern } = dir?.hold
      ? { pattern: 0, use: COMP_BUTTON, resolvedPattern: 0 }
      : selectPattern(role, slotKey, seed, density, soloComp(drums, section, parts?.compSolo), !!fill);
    const allowPassing = !rhythm.bassFill && !config.afePattern && !config.afeNarrow && !use &&
      (parts?.allowPassing ?? !simple) && COMP_CONNECT_PATTERNS.includes(resolvedPattern);
    const comp = Object.freeze({ role: roles[role], pattern, resolvedPattern, seed, density, use, allowPassing,
      releaseBy: rhythm.releaseBeat ?? (stop ? b*4 + 2.94 : undefined),
      endBeat: rhythm.releaseBeat ?? b*4 + (stop && contract.compFillAction === 'clear_beat4' ? 3 : 4) });
    return Object.freeze({ ...rhythm, bar: b+1, section: ch.cycleIndex, energy, entry: dir?.entry,
      attackBeat: drop ? b*4 + 2 : undefined, transition, stop, rhythmRest: solo || stop, comp,
      pad: rhythm.cue === 'harmonic_swell' ? Object.freeze({ ...padPlan.bars[b], swell: 2 as const }) : padPlan.bars[b] });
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
    const bassSparse = ch.directive?.parts ? ch.directive.parts.bass === 'support' : simple;
    const attackOnce = bars[b].attackBeat === ch.beatStart;
    const scoreStart = ch.beatStart, phraseBar = b % 4 + 1;
    const approach = prev && (prev.rootPc - ch.rootPc + 12) % 12;
    const resolving = phraseBar >= 3 && ch.rootPc === (ch.tonalDomainPc ?? config.keyRootPc) &&
      (approach === 7 || approach === 1);
    let compGridStart = scoreStart;
    if (config.rhythmicDisplacement && !originalH44 && !ch.directive?.bridgeBar && rule.pickupBars.includes(phraseBar) &&
        prev && next && prev.cycleIndex === ch.cycleIndex && next.cycleIndex === ch.cycleIndex &&
        prev.durationBeats >= 2 && ch.durationBeats >= 2 && prev.symbol !== ch.symbol && !resolving) {
      if (scoreStart % 4 === 0 && !prev.directive?.hold && !ch.directive?.hold &&
          bars[b-1].transition === 'none' && !bars[b-1].bassFill && bars[b-1].drumFill.mode !== 'quiet_taper' && !bars[b-1].comp.use && !bars[b].comp.use) {
        const request = Math.round(rule.pickupBeats * MIDI_PPQN);
        const lead = rule.bassEntry === 'with_piano' ? request :
          planner.plan_pickup(bars[b-1].comp.resolvedPattern, bars[b].comp.resolvedPattern, b, +bass[i], request, 0);
        compGridStart -= lead / MIDI_PPQN;
      }
      if (scoreStart % 4 === 2 && rule.halfBarDelay !== 'none') compGridStart += 0.5;
    }
    // With a bass-led change the previous harmony closes on 3. Only Comp waits for 3&.
    const bassLeads = compGridStart > scoreStart && rule.halfBarDelay === 'after_bass' && bass[i];
    const gridStart = bassLeads ? scoreStart : compGridStart;
    const pickup = gridStart >= scoreStart ? 'none' : rule.bassEntry === 'with_piano' ? 'band' : 'comp';
    const bassGridStart = (bass[i] ? bars[b].bassEntryBeat : undefined) ??
      (pickup === 'comp' ? scoreStart : gridStart);
    const timing = Object.freeze({ scoreStart, scoreDuration: ch.durationBeats, gridStart, compGridStart, bassGridStart });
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
  const pad = Object.freeze({ ...padPlan, bars: Object.freeze(bars.map(b => b.pad)) });
  return Object.freeze({ contract, kit, instruments, drumSeed, minor, pad, bars: Object.freeze(bars),
    slots: Object.freeze(slots), totalBars, ppqn: MIDI_PPQN });
}

export type ArrangementPlan = ReturnType<typeof planArrangement>;
