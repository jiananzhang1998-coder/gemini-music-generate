// bun scripts/audit-tonal-context.ts 5000 [--stress] [--labels-only] [--check]
// Read-only audit of the final slot timeline and straight score. The probes
// change copies AFTER H44 has frozen the scale. No override reaches the UI.
import assert from 'node:assert/strict';
import { createArrangementPlan, generateArrangementScore, performArrangement } from '../src/engine/harmonyEngine';
import { bassLandings } from './bass-landing';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { afeRotateMask12 as rotate, afeScaleMaskByName } from '../src/engine/kb/afeKb';
import { bassApproachAvoidMask } from '../src/engine/bassPadEngine';
import { computePadAvoidMask } from '../src/engine/padEngine';
import { activeEnvLayer, activeTonicization } from '../src/engine/tonalContext';
import { beatBit } from '../src/engine/corpus100';
import { BorrowScope, type ChordEvent } from '../src/engine/types';

const args = process.argv.slice(2);
const count = Number(args.find(x => !x.startsWith('--')) ?? 5000);
assert.ok(Number.isSafeInteger(count) && count >= 1 && count <= 1_000_000);
const stress = args.includes('--stress');
const labelsOnly = args.includes('--labels-only');
type Plan = ReturnType<typeof createArrangementPlan>;
type Score = ReturnType<typeof generateArrangementScore>;
type Chord = Readonly<ChordEvent>;
const labels: Record<string, number> = {
  wrongDomain:0, invalidScale:0, scopeMismatch:0, noDomainText:0, failedReturn:0,
  M1NoTarget:0, M1NoObligation:0, wrongTargetOrMode:0, brokenIi:0, brokenV:0,
  authoredAeolianScaleChanged:0, authoredAeolianSourceLost:0, shiftSusRemote:0,
  brokenContext:0, brokenArrival:0, brokenChain:0, brokenProjection:0,
  susNoRemoteTarget:0, susNoFunctionOrDuty:0, backdoorMismatch:0,
  brokenLayerOrder:0, missingDomainLayer:0, missingBorrowSource:0, missingLocalColor:0,
  missingM1Layer:0, missingM2Scope:0, unverifiedAppliedLength:0, shortScale:0, dorianMismatch:0,
};
const contractChecks = Object.keys(labels);
if (!labelsOnly) Object.assign(labels, {alteredPitchBass:0, alteredPitchPAD:0, alteredPitchComp:0});
const bass: Record<string, number> = {changed:0, interrupted:0, unresolvedH44Avoid:0, approachAvoid:0};
const pad: Record<string, number> = {outsideOrAvoid:0};
const examples: Record<string, string> = {};
const coverage: Record<string, number> = {};
const inc = (stats: Record<string, number>, field: string) => stats[field] = (stats[field] ?? 0) + 1;
const bit = (pc: number) => 1 << (pc % 12);
const declared = (ch: Chord) => ch.intervals.reduce((m, iv) => m | bit(ch.rootPc + iv), bit(ch.rootPc));
const absScale = (ch: Chord) => rotate(ch.chordScaleIntervals ?? 0, ch.rootPc);
// Independent oracle for the written bVII. Avoid checking H44 against itself.
const aeolian = (ch: Chord) => rotate(afeScaleMaskByName('Aeolian'), ch.tonalDomainPc!);
const has = (ch: Chord, iv: number) => !!(declared(ch) & bit(ch.rootPc + iv));
const minor = (ch: Chord) => has(ch, 3) && !has(ch, 4);
const active = (ch: Chord) => ch.step2Module === 'M1_tonicize' || !!ch.borrowScope ||
  !!ch.tonalContext?.tempDepth || !!ch.tonalContext?.localBorrow;
const where = (seed: number, ch: Chord) => '#' + seed + ' b' + ch.bar + ' ' + ch.id + ' ' + ch.symbol;

function checkLabels(plan: Plan) {
  const { slots, config: { seed, keyRootPc: key } } = plan;
  const home = rotate(plan.minor ? 0x5ad : 0xab5, key);
  for (const [i, {harmony: ch}] of slots.entries()) {
    const prev = slots[i - 1]?.harmony, next = slots[i + 1]?.harmony;
    const note = (reason: string) => {
      inc(labels, reason);
      examples[reason] ??= where(seed, ch) + ' → ' + next?.symbol;
    };
    inc(labels,'slots');
    const ctx = ch.tonalContext;
    if (!ctx || ctx.tempDepth !== ctx.tempLayers.length || ctx.tempDepth > 2 || ctx.home.tonicPc !== key) {
      note('brokenContext');
      continue;
    }
    const t = activeTonicization(ctx);
    const env = activeEnvLayer(ctx);
    if (ctx.tempDepth === 2) {
      inc(labels, 'threeLayerSlots');
      if (ctx.tempLayers[0].kind !== 'mode_shift' || ctx.tempLayers[1].kind !== 'tonicization') {
        note('brokenLayerOrder');
      }
    }
    if (ctx.arrival && ctx.departure) inc(labels, 'pivotSlots');
    if (ctx.localBorrow || ch.category === 'modal_interchange') {
      inc(labels, 'borrowedColorOrMode');
      if (!ch.borrowedFrom || !ch.borrowedSource || ch.borrowedSource === 'none') note('missingBorrowSource');
    }
    if (ch.appliedLength && !t) note('unverifiedAppliedLength');
    if (t) {
      const dest = slots[t.endSlot]?.harmony;
      const arrival = dest?.tonalContext?.arrival;
      const delta = t.phase === 'prep_ii' ? 10 : t.phase === 'dom_v' ? 5 : 11;
      if (!dest || t.tonicPc !== dest.rootPc || dest.qualityId === 'm7b5' ||
          t.tonicPc !== (ch.rootPc + delta) % 12 || ctx.departure?.role !== t.phase ||
          ctx.departure.nextTargetPc !== t.tonicPc || t.startSlot > i || t.endSlot <= i) note('brokenContext');
      if (arrival?.resolvedTargetPc !== t.tonicPc || arrival.fromChainLen !== t.chainLen ||
          arrival.resolvedQuality !== t.targetQuality) note('brokenArrival');
      const first = slots[t.startSlot]?.harmony.tonalContext;
      const head = first && activeTonicization(first);
      if (!head || head.endSlot !== t.endSlot || head.tonicPc !== t.tonicPc || head.chainLen !== t.chainLen ||
          (head.phase === 'prep_ii') !== (t.chainLen === 3)) note('brokenChain');
      const direct = t.endSlot === i + 1;
      if (direct && t.phase === 'dom_v') inc(labels,'directDominant');
      if (!ch.mustResolve || ch.tsdFunction !== (t.phase === 'prep_ii' ? 'S' : 'D') ||
          (direct && (ch.localTonalCenterPc !== t.tonicPc || ch.appliedTargetMinor !== (t.targetQuality === 'minor') ||
            ch.appliedLength !== (t.phase === 'dom_v' ? t.chainLen : 0)))) note('brokenProjection');
    }
    const shift = ch.modalShiftSemitones ?? 0;
    const scope = ch.borrowScope ?? BorrowScope.None;
    if (ch.tonalDomainPc !== (key + shift) % 12) note('wrongDomain');
    if (!ch.chordScaleIntervals || (declared(ch) & ~absScale(ch))) note('invalidScale');
    if (absScale(ch).toString(2).replaceAll('0', '').length < 7) note('shortScale');
    if (env.mode === 'dorian' && !t && !ctx.localBorrow && absScale(ch) !== env.scaleMask12) note('dorianMismatch');
    if (!!shift !== (scope === BorrowScope.Phrase || scope === BorrowScope.Section)) note('scopeMismatch');
    if (scope === BorrowScope.Local && !ctx.localBorrow) note('missingLocalColor');
    if (shift) {
      if (!('source' in env) || env.source !== 'M2_domain' || env.tonicPc !== ch.tonalDomainPc ||
          env.startSlot > i || env.endSlot < i) note('missingDomainLayer');
      inc(labels, 'domainSlots');
      if (!ch.modalDomainLabel) note('noDomainText');
      if (ch.step2Module !== 'M2_borrow') inc(labels, 'domainOverlayOrSeam');
      if (!prev?.modalShiftSemitones) inc(labels, 'domainStart');
      if (next && !next.modalShiftSemitones) {
        inc(labels,'returns');
        if (next.tonalDomainPc !== key) note('failedReturn');
        if (next.rootPc === key) inc(labels, 'returnRootMatchesHome');
      }
    }
    if (ch.step2Module === 'M2_borrow') {
      if (scope === BorrowScope.None) note('missingM2Scope');
      inc(labels, 'M2_' + BorrowScope[scope]);
      if (scope === BorrowScope.Local && plan.minor && ch.qualityId === 'maj9_sh11' &&
          (ch.rootPc - key + 12) % 12 === 8 && !(declared(ch) & ~home)) note('naturalMinorVISharp11');
    }
    if (ch.step2Module === 'M1_tonicize') {
      inc(labels, 'M1');
      // A V of the current tonic has a resolution duty without adding a temporary center.
      if (!t && ch.localTonalCenterPc !== env.tonicPc) note('missingM1Layer');
      else inc(labels, t ? 'M1Tonicized' : 'M1DomainCadence');
      if (shift) inc(labels, 'M1InsideDomain');
      if (ch.localTonalCenterPc === undefined) note('M1NoTarget');
      if (!ch.mustResolve) note('M1NoObligation');
      if (ch.borrowedSource === 'none') inc(labels, 'M1PlainSource');
      if (ch.appliedLength && ch.tonalDomainPc === ch.localTonalCenterPc) inc(labels,'M1HomeApplied');
    }
    if (ch.localTonalCenterPc !== undefined) {
      inc(labels,'targetSlots');
      const ii = ch.borrowedSource === 'secondary_ii_v';
      const dest = slots[i + (ii ? 2 : 1)]?.harmony;
      if (!dest || dest.rootPc !== ch.localTonalCenterPc || minor(dest) !== ch.appliedTargetMinor) note('wrongTargetOrMode');
      if (dest && !has(dest,3) && !has(dest,4) && ch.appliedLength) {
        note('appliedToNoThird');
        if (ch.step2Module === 'M1_tonicize') inc(labels,'M1ToNoThird');
      }
      if (ii && (next?.appliedLength !== 3 || next.localTonalCenterPc !== ch.localTonalCenterPc ||
          (ch.localTonalCenterPc + 2) % 12 !== ch.rootPc || !minor(ch) || ch.tsdFunction !== 'S')) note('brokenIi');
    }
    if (ch.appliedLength) {
      inc(labels, 'Vchain' + ch.appliedLength);
      if (ch.tsdFunction !== 'D' || !ch.mustResolve || !next || next.rootPc !== (ch.rootPc + 5) % 12 ||
          next.rootPc !== ch.localTonalCenterPc || (ch.appliedLength === 3 && prev?.borrowedSource !== 'secondary_ii_v')) note('brokenV');
    }
    // Restrict these diagnostics to written connector intent, avoiding the
    // false assumption that every pair of roots a fifth apart is a V–I.
    if (next && ch.harmonyStep === 3 && /^V[79]sus4/.test(ch.roman) && next.rootPc === (ch.rootPc + 5) % 12) {
      inc(labels,'bridgeSus5');
      if (next.rootPc !== ch.tonalDomainPc && ch.localTonalCenterPc === undefined) {
        note('susNoRemoteTarget');
        if (prev && minor(prev) && prev.rootPc === (next.rootPc + 2) % 12) inc(labels,'susWithIi');
      }
      if (ch.tsdFunction !== 'D' || !ch.mustResolve) note('susNoFunctionOrDuty');
    }
    if (next && ch.harmonyStep === 3 && /^[♭b]VII13/.test(ch.roman) && next.rootPc === (ch.rootPc + 2) % 12) {
      inc(labels,'bridgeBackdoor');
      if (ch.borrowedSource !== 'backdoor_dominant' || ch.tsdFunction !== 'D' || !ch.mustResolve) note('backdoorMismatch');
    }
    if (ch.harmonyStep === 3 && ch.roman === 'iv6/9' && next && (next.rootPc+5)%12 === ch.rootPc &&
        next.rootPc !== ch.tonalDomainPc) note('plagalToRemote');
    if (ch.step2Module === 'M2_borrow' && shift && ch.qualityId === 'dom7sus4' && next &&
        (ch.rootPc+5)%12 === next.rootPc && next.rootPc !== ch.tonalDomainPc && !ch.mustResolve) note('shiftSusRemote');
    if (ch.functionLabel === 'Aeolian modal cadence') {
      inc(labels, 'authoredAeolianSlots');
      if (ch.borrowedFrom !== ch.functionLabel) note('authoredAeolianSourceLost');
      if (absScale(ch) !== aeolian(ch)) note('authoredAeolianScaleChanged');
    }
  }
}

function checkNotes(score: Score) {
  const {slots, config: {seed}, ppqn, totalBeats} = score.plan;
  const index = new Map(slots.map((s, i) => [s.harmony.id, i]));
  const song = performArrangement(score);
  const landings = bassLandings(song);
  const line = song.bassNotes;
  const voices = score.padScore.notes;
  if (line.length) inc(bass,'songs');
  if (voices.length) inc(pad,'songs');
  for (const n of line) {
    const j = index.get(n.chordId)!;
    const ch = slots[j].harmony;
    inc(bass,'notes');
    const jazzWalk = score.plan.config.groove === 'jazz' && n.role === 'walking_step' &&
      (n.intent === 'approach' || n.intent === 'chromatic');
    if (!active(ch) && !jazzWalk) continue;
    inc(bass,'onContext');
    const outside = !(absScale(ch) & bit(n.midi));
    const landing = landings.get(n.id);
    const actual = landing?.state === 'rest' ? landing.handoff : landing?.actual;
    const resolves = n.targetMidi !== undefined && actual?.midi === n.targetMidi &&
      Math.abs(n.midi - n.targetMidi) === 1;
    if (jazzWalk) {
      inc(bass, 'jazzWalkApproaches');
      if (n.targetMidi === undefined || (n.intent === 'chromatic') !== (Math.abs(n.midi - n.targetMidi) === 1) ||
          (outside && n.intent !== 'chromatic')) {
        inc(bass, 'badJazzIntent');
        examples.badJazzIntent ??= where(seed,ch) + ' ' + n.midi;
      }
    }
    if ((jazzWalk || !resolves) && (slots[j].avoidMask & bit(n.midi)) && n.midi % 12 !== ch.bassPc) {
      inc(bass,'unresolvedH44Avoid');
      examples.unresolvedH44Avoid ??= where(seed,ch) + ' ' + n.midi;
    }
    if (n.targetSlot === undefined) {
      if (outside) {
        inc(bass,'outside_' + n.intent);
        examples['outside_' + n.intent] ??= where(seed,ch) + ' ' + n.midi;
      }
      continue;
    }
    inc(bass,'approaches');
    assert.ok(landing);
    inc(bass,landing.state);
    if (landing.state==='rest') {
      if (landing.handoff) inc(bass,'lhHandoff');
      else examples.noHandoff ??= where(seed,ch)+' → '+slots[n.targetSlot].harmony.symbol;
    }
    if (outside) {
      inc(bass,'chromaticOutside');
      if (resolves) inc(bass,'outsideSemitone');
      else examples.unresolvedOutside ??= where(seed,ch)+' '+n.midi+' → '+actual?.midi+' expected '+n.targetMidi;
    }
    if ((jazzWalk || !resolves) && (bassApproachAvoidMask(ch.rootPc,ch.bassPc,ch.intervals) & bit(n.midi))) {
      inc(bass,'approachAvoid');
      examples.approachAvoid ??= where(seed,ch) + ' ' + n.midi;
    }
  }
  if (score.plan.config.groove.startsWith('pianosong') && score.plan.config.textureComplexity === 'complex') {
    for (const [i, slot] of slots.entries()) {
      const ch = slot.harmony, next = slots[i+1];
      const t = activeTonicization(ch.tonalContext!);
      const beat = slot.timing.scoreStart + slot.timing.scoreDuration - 1;
      if (!slot.bass || !next || !t || t.phase === 'prep_ii' || t.endSlot !== i+1 ||
          ch.directive?.drum !== 'stripped' || ch.directive.approach || slot.timing.scoreDuration < 4 ||
          !(ch.sectionEnergy! >= 0.45 && ch.sectionEnergy! < 0.62) || ch.bassPc === next.harmony.bassPc ||
          slot.release.restBar || beat >= Math.min(next.timing.gridStart, next.timing.bassGridStart, ch.bar*4) ||
          (score.plan.bars[Math.floor(beat/4)].kickGrid.solo & beatBit(beat))) continue;
      inc(bass, 'quietDominants');
      if (!score.bassScore.bassNotes.some(n => n.chordId === ch.id && n.intent === 'approach' &&
          n.targetSlot === i+1 && n.startBeat === beat)) {
        inc(bass,'missingQuietApproach');
        examples.missingQuietApproach ??= where(seed,ch);
      }
    }
  }
  for (const {harmony:ch} of slots) if (ch.functionLabel === 'Aeolian modal cadence') {
    const added = absScale(ch) & ~aeolian(ch);
    for (const [name,notes] of [['Bass',line],['PAD',song.padNotes],['Comp',song.notes]] as const) {
      if (notes?.some(n=>n.chordId===ch.id && (added & bit(n.midi)))) {
        inc(labels,'alteredPitch'+name);
        examples['alteredPitch'+name] ??= where(seed,ch);
      }
    }
  }
  // Check the entire sounding span, including ties across borrowed domains.
  const windows = slots.map((s,i) => {
    const ch = s.harmony;
    const masks = computePadAvoidMask(ch.rootPc,ch.intervals,s.avoidMask);
    return {ch, start:Math.round(s.timing.gridStart * ppqn),
      end:Math.round((slots[i+1]?.timing.gridStart ?? totalBeats)*ppqn),
      avoid:masks.avoidMask | masks.sharpAlterMask, scale:absScale(ch)};
  });
  const sounding: typeof voices[number][][] = windows.map(() => []);
  for (const n of voices) {
    inc(pad, 'notes');
    if (n.isPassing) inc(pad,'passing');
    for (let j=index.get(n.chordId)!; j<windows.length && windows[j].start < n.offTick; ++j) {
      const {ch,start,end,avoid,scale} = windows[j];
      if (Math.min(n.offTick,end) <= Math.max(n.onTick,start)) continue;
      sounding[j].push(n);
      inc(pad,'spans');
      if (active(ch)) inc(pad,'onContext');
      if (ch.modalShiftSemitones && n.isPassing) inc(pad,'passingShifted');
      if (n.onTick < start && slots[j-1]?.harmony.modalShiftSemitones && !ch.modalShiftSemitones) inc(pad,'heldAcrossReturn');
      if (!(scale & bit(n.midi)) || (avoid & bit(n.midi))) {
        inc(pad,'outsideOrAvoid');
        examples.padOutside ??= where(seed,ch)+' '+n.midi;
      }
      if (ch.tonalContext?.localBorrow && !(declared(ch) & bit(n.midi))) {
        if (n.isPassing && ch.functionLabel === 'Aeolian modal cadence' && (aeolian(ch) & bit(n.midi))) {
          inc(pad,'writtenAeolianPassing');
        } else {
          inc(pad,'undeclaredBorrow');
          examples.undeclaredBorrow ??= where(seed,ch)+' '+n.midi;
        }
      }
    }
  }
  // One exposed pedal per slot, not an inferred assignment of voices in a stack.
  for (let j=0; j+1<windows.length; ++j) {
    const {ch}=windows[j], to=windows[j+1].ch;
    if (ch.step2Module !== 'M1_tonicize' || !ch.appliedLength || ch.localTonalCenterPc !== to.rootPc) continue;
    const a=sounding[j], b=sounding[j+1];
    if (a.length !== 1 || b.length !== 1 || a[0].motion !== 'pedal' || b[0].motion !== 'pedal') continue;
    const from=a[0].midi, dest=b[0].midi;
    if ((from+1)%12 !== to.rootPc) continue;
    inc(pad,'pedalLeadingTone');
    if (dest===from+1) inc(pad,'pedalUpOne');
    if (Math.abs(dest-from)>=6) {
      inc(pad,'pedalLargeLeap');
      examples.pedalLeap ??= where(seed,ch)+' → '+to.symbol+' '+from+' → '+dest;
    }
  }
}

const probes = ['target','domain','M1scale','M2scale'] as const;
type Probe = typeof probes[number];
function changedPlan(plan: Plan, kind: Probe): Plan | null {
  let changes = 0;
  const home = rotate(plan.minor ? 0x5ad : 0xab5,plan.config.keyRootPc);
  const slots = plan.slots.map(slot => {
    const ch = slot.harmony;
    let patch: Partial<ChordEvent>;
    if (kind === 'target' || kind === 'domain') {
      const ctx = ch.tonalContext!;
      const target = kind === 'target';
      const tempLayers = ctx.tempLayers.filter(l => l.kind !== (target ? 'tonicization' : 'mode_shift'));
      if (tempLayers.length === ctx.tempDepth && (target
        ? ch.localTonalCenterPc === undefined && !ctx.arrival : !ch.modalShiftSemitones)) return slot;
      const reduced = { ...ctx, tempLayers, tempDepth: tempLayers.length as 0 | 1 };
      patch = target
        ? {localTonalCenterPc:undefined, appliedTargetMinor:undefined, appliedLength:0,
            tonalContext:{...reduced, arrival:undefined, departure:undefined}}
        : {tonalDomainPc:plan.config.keyRootPc, modalShiftSemitones:undefined, tonalContext:reduced};
    } else {
      if (kind === 'M1scale' ? ch.step2Module !== 'M1_tonicize' : !ch.borrowScope) return slot;
      // Preserve the written chord and constraints. Change only extension space.
      const replacement = rotate(home | declared(ch), -ch.rootPc);
      if (replacement === ch.chordScaleIntervals) return slot;
      patch = {chordScaleIntervals:replacement};
    }
    ++changes;
    return {...slot,harmony:{...ch,...patch}};
  });
  return changes ? {...plan,slots} : null;
}
const effects = Object.fromEntries(probes.map(k => [k,{tested:0,bass:0,pad:0,comp:0}]));
const pitches = (notes: readonly {chordId:string; midi:number}[]) => notes.map(n=>n.chordId+'='+n.midi).join(',');
function fingerprint(score: Score) {
  return {bass:pitches(score.bassScore.bassNotes), pad:pitches(score.padScore.notes), comp:pitches(score.phrased.notes)};
}
for (let seed=1; seed<=count; ++seed) {
  const cfg=resolveSeedToConfig(seed);
  const plan=createArrangementPlan(stress ? {...cfg,textureComplexity:'complex',padEnabled:true} : cfg);
  inc(coverage,cfg.groove);
  checkLabels(plan);
  if (labelsOnly) continue;
  const score=generateArrangementScore(plan);
  checkNotes(score);
  const original=fingerprint(score);
  for (const kind of probes) {
    const alt=changedPlan(plan,kind);
    if (!alt) continue;
    ++effects[kind].tested;
    const after=fingerprint(generateArrangementScore(alt));
    for (const part of ['bass','pad','comp'] as const) if (original[part] !== after[part]) {
      ++effects[kind][part];
      examples[kind+'_'+part] ??= '#'+seed;
    }
  }
}
console.log(JSON.stringify({ count, stress, labelsOnly, coverage, labels,
  ...(!labelsOnly && {bass, pad, effects}), examples }, null, 2));
if (args.includes('--check')) {
  const check = (stats: Record<string, number>, keys: string[]) => {
    for (const name of keys) assert.equal(stats[name] ?? 0, 0, name + ' ' + (examples[name] ?? ''));
  };
  check(labels, [...contractChecks, 'alteredPitchBass', 'alteredPitchPAD', 'alteredPitchComp']);
  check(bass, ['unresolvedH44Avoid', 'approachAvoid', 'badJazzIntent', 'missingQuietApproach']);
  check(pad, ['outsideOrAvoid', 'undeclaredBorrow']);
}
