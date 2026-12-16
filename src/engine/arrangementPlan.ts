import { createCompModule } from './afeComp';
import { shouldEnableBassForChord } from './bassPadEngine';
import { arrangementContract, computeSectionFillPlan, getGrooveDrumKit, GROOVE_MODE_META,
  planDrumFill, regularKickGrid, type BarFillKind } from './corpus100';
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
  barEnergies: number[], minor: boolean, authoredForm: boolean, originalH44: boolean,
  avoidMasks: readonly number[]) {
  const totalBars = barEnergies.length;
  const groove = config.groove, meta = GROOVE_MODE_META[groove];
  const variant = config.drumKitVariant ?? 0;
  const contract = Object.freeze(arrangementContract(groove, variant));
  const kit = getGrooveDrumKit(groove, variant);
  const simple = config.textureComplexity === 'simple';
  const drums = config.drumsEnabled !== false;
  const drumSeed = (config.seed ^ 0x4452554d) >>> 0;
  const fills = computeSectionFillPlan(score, totalBars, !!palette);
  const pad = planPadBars(meta.bankGroove, groove, palette?.sections, palette?.arc, totalBars,
    config.padEnabled, simple, config.padProgram, config.seed, minor);
  const directives = palette?.sections.flatMap(s => s.directives);
  const planner = createCompModule(() => {});
  const locked = !!palette && config.autoSectionArrangement === false && !!config.afePattern;
  const usePalette = !!palette && config.autoSectionArrangement !== false && !config.afePattern;
  const totalCycles = Math.max(1, ...score.map(c => c.cycleIndex + 1));
  // A bridge approach is optional. It cannot reopen a silent slot or anticipate
  // a fill-in. Only the harmony covering beat four can supply the band pickup.
  const bass = score.map(ch => ch.directive?.drum !== 'tacet' &&
    (ch.directive?.drum !== 'fill_in' || (contract.compFillAction !== 'solo_piano_turnaround' &&
      ch.beatStart % 4 <= 3 && ch.beatStart % 4 + ch.durationBeats > 3)) &&
    shouldEnableBassForChord(groove, config.bassMode ?? 'auto', ch.cycleIndex, totalCycles, drums, ch.bar,
      ch.sectionEnergy, totalBars, authoredForm || !!palette, !!palette));
  const patterns = new Uint16Array(roles.length);
  let cursor = 0, sectionStart = 0, sectionIndex = -1;
  const bars = barEnergies.map((energy, b) => {
    while (cursor + 1 < score.length && score[cursor+1].bar <= b + 1) ++cursor;
    const ch = score[cursor], section = palette?.sections[ch.cycleIndex];
    if (ch.cycleIndex !== sectionIndex) { sectionStart = b; sectionIndex = ch.cycleIndex; }
    const dir = directives?.[b];
    const nextDir = directives?.[b + 1];
    const nextSection = palette?.sections[ch.cycleIndex + 1];
    const sectionEnd = section ? (b - sectionStart === section.bars - 1) : ((b + 1) % 8 === 0);
    const audible = drums && dir?.drum !== 'tacet';
    const fill: BarFillKind = !audible || config.drumFillEnabled === false ? 0 :
      simple ? (fills[b] === 2 ? 1 : 0) : fills[b];
    const drumFill = planDrumFill(kit, b, fill, drumSeed, simple, dir?.drum === 'fill_in', {
      drum: dir?.drum ?? 'groove',
      nextDrum: nextDir?.drum,
      nextEntry: nextDir?.entry,
      nextIsOutro: sectionEnd && nextSection?.slotRef === 'outro',
      energy,
      sectionEnd,
    });
    const activeFill = fill && drumFill.mode !== 'none' && drumFill.mode !== 'quiet_taper';
    const fullBarFill = activeFill && drumFill.mode !== 'micro_tail';
    const kickGrid = regularKickGrid(kit, b, simple, audible ? dir?.drum : 'tacet', activeFill ? drumFill.cutStep : 16);
    const solo = !!fullBarFill && contract.compFillAction === 'solo_piano_turnaround';
    const stop = !!fullBarFill && (contract.compFillAction === 'clear_beat4' || drumFill.bandStop);
    const transition = dir?.drum === 'drum_drop' ? 'drop' : solo ? 'solo' : stop ? 'stop' :
      fullBarFill && fill === 2 ? 'section' : fullBarFill && fill === 1 ? 'phrase' : 'none';
    const role = usePalette && section ? planner.plan_role(partRole[section.slotRef], b-sectionStart, +simple) : 0;
    const tier = ch.compTexture && dir ? dir.tier :
      config.auditionTexture === 'groove_flow' ? 2 : config.auditionTexture === 'groove_pulse' ? 0 : 1;
    const density = simple && !config.afePattern ? tier | 0x80 : tier;
    const seed = (config.seed ^ 0x5049414e ^ Math.imul(ch.cycleIndex, 0x9e3779b9)) >>> 0;
    let pattern = patterns[role];
    if (!pattern) {
      pattern = planner.plan_pattern(meta.cIndex, variant, role ? config.seed ^ 0x5049414e : seed,
        role, density, config.afePattern ?? 0, +!!config.afeNarrow, 1);
      if (role) patterns[role] = pattern;
    }
    const use = locked ? 0 : !audible ? 2 : fullBarFill ? 1 : 0;
    const comp = Object.freeze({ role: roles[role], pattern, seed, density, use,
      releaseBy: transition === 'drop' ? b*4 + 2.72 : stop ? b*4 + 2.94 : undefined,
      endBeat: b*4 + (transition === 'drop' ? 2.85 : stop && contract.compFillAction === 'clear_beat4' ? 3 : 4) });
    return Object.freeze({ bar: b+1, section: ch.cycleIndex, energy, drum: dir?.drum ?? 'groove', entry: dir?.entry,
      audible, fill: fullBarFill ? fill : 0, drumFill, kickGrid, transition, stop, rhythmRest: solo || stop, comp, pad: pad.bars[b] });
  });

  const rule = contract.chordChanges;
  const slots = score.map((ch, i) => {
    const prev = score[i-1], next = score[i+1], b = ch.bar - 1;
    const scoreStart = ch.beatStart, phraseBar = b % 4 + 1;
    const approach = prev && (prev.rootPc - ch.rootPc + 12) % 12;
    const resolving = phraseBar >= 3 && ch.rootPc === (ch.tonalDomainPc ?? config.keyRootPc) &&
      (approach === 7 || approach === 1);
    let gridStart = scoreStart;
    if (config.rhythmicDisplacement && !originalH44 && !ch.directive?.bridgeBar && rule.pickupBars.includes(phraseBar) &&
        prev && next && prev.cycleIndex === ch.cycleIndex && next.cycleIndex === ch.cycleIndex &&
        prev.durationBeats >= 2 && ch.durationBeats >= 2 && prev.symbol !== ch.symbol && !resolving) {
      if (scoreStart % 4 === 0 && !prev.directive?.hold && !ch.directive?.hold &&
          bars[b-1].transition === 'none' && !bars[b-1].comp.use && !bars[b].comp.use) {
        const request = Math.round(rule.pickupBeats * MIDI_PPQN);
        const lead = rule.bassEntry === 'with_piano' ? request :
          planner.plan_pickup(bars[b-1].comp.pattern, bars[b].comp.pattern, b, +bass[i], request, +simple);
        gridStart -= lead / MIDI_PPQN;
      }
      if (scoreStart % 4 === 2 && rule.delayHalfBar) gridStart += 0.5;
    }
    const bassGridStart = rule.bassEntry === 'with_piano' ? gridStart : Math.max(gridStart, scoreStart);
    const timing = Object.freeze({ scoreStart, scoreDuration: ch.durationBeats, gridStart, bassGridStart });
    const pickup = gridStart >= scoreStart ? 'none' : rule.bassEntry === 'with_piano' ? 'band' : 'comp';
    const release = planCompRelease(ch, groove, contract, j => {
      const bar = bars[j];
      return { stop: bar.stop, rhythmRest: bar.rhythmRest, fill: !!bar.fill, cutStep: bar.drumFill.cutStep };
    });
    const padCutTick = planPadCutTick(ch, bars[b].pad.cutBeforeFill, j => bars[j]);
    ch.intervals = [...ch.intervals];
    Object.freeze(ch.intervals);
    Object.freeze(ch.lhNotes);
    Object.freeze(ch.rhNotes);
    if (ch.directive) Object.freeze(ch.directive);
    return Object.freeze({ harmony: Object.freeze(ch), timing, pickup, bass: bass[i], release, padCutTick, avoidMask: avoidMasks[i] });
  });
  return Object.freeze({ contract, kit, drumSeed, minor, pad, bars: Object.freeze(bars),
    slots: Object.freeze(slots), totalBars, ppqn: MIDI_PPQN });
}

export type ArrangementPlan = ReturnType<typeof planArrangement>;
