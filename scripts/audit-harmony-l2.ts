// bun scripts/audit-harmony-l2.ts [number of seeds] [--midi]
// Descriptive counts, not pass/fail thresholds for a particular musical style.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { arrangementChecksum } from '../src/engine/arrangementChecksum';
import { generateProgression } from '../src/engine/harmonyEngine';
import { exportProgressionToMidiBytes } from '../src/engine/midiExport';
import { COMP_GRACE } from '../src/engine/midiNotes';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { BorrowScope, type ChordEvent, type ProgressionResult } from '../src/engine/types';

const args = process.argv.slice(2);
const count = Number(args.find(arg => arg !== '--midi') ?? 2000);
if (!Number.isSafeInteger(count) || count < 1) throw new Error('Expected a positive number of seeds');
const out = args.includes('--midi') ? mkdtempSync(join(tmpdir(), 'harmony-l2-')) : undefined;
const examples = new Map([
  [14, '24-25'], [27, '25-26'], [65, '23-25'], [66, '13-15'], [26, '26-28'], [30, '24-27'], [100, '24-28'], [2, '14-16'], [7, '17-19'], [8, '8-9'], [11, '25-27'], [13, '17-20'],
  [32, '13-15_37-39'], [39, '14-16'], [40, '12-15'], [51, '21-29'],
  [58, '28-37'], [192, '29-32'],
]);
const totals: Record<string, number> = {};
const styles: Record<string, Record<string, number>> = {};
const mod = (n: number) => (n % 12 + 12) % 12;
const has = (c: ChordEvent, interval: number) => c.intervals.some(x => mod(x) === interval);
const sameChord = (a: ChordEvent, b: ChordEvent) =>
  a.rootPc === b.rootPc && a.bassPc === b.bassPc && a.qualityId === b.qualityId;
const start = (c: ChordEvent) => c.timing!.scoreStart;
const dur = (c: ChordEvent) => c.timing!.scoreDuration;
const signature = (s: ProgressionResult) => JSON.stringify([arrangementChecksum(s),
  s.chords.map(c => [start(c), dur(c), c.symbol, c.step2Module, c.harmonyStep, c.tsdFunction])]);

for (let seed = 1; seed <= count; seed++) {
  const cfg = resolveSeedToConfig(seed);
  const song = generateProgression(cfg);
  const core = generateProgression({ ...cfg, harmonyLayer: 'core' });
  const local = generateProgression({ ...cfg, harmonyL2Mask: 3 });
  const { style, isMinor, sections } = song.songPalette!;
  const byStyle = styles[style] ??= {};
  function hit(key: string) {
    totals[key] = (totals[key] ?? 0) + 1;
    byStyle[key] = (byStyle[key] ?? 0) + 1;
  }
  hit('songs');
  if (seed <= 200) {
    const ref = signature(song);
    if ([0.01, 1].every(x => signature(generateProgression({ ...cfg, harmonyL2Mask: undefined,
      secondaryDominantProb: x, modalInterchangeProb: x })) === ref)) hit('equalPositiveProb');
  }
  if (out && examples.has(seed)) {
    for (const [label, result] of [['A-core', core], ['B-full', song]] as const) {
      const name = String(seed).padStart(4, '0') + '_bars' + examples.get(seed) + '_' + label + '.mid';
      writeFileSync(join(out, name), exportProgressionToMidiBytes(result, 1));
    }
  }
  const chords = song.chords;
  const home = cfg.keyRootPc;
  const piano = (c: ChordEvent) => song.notes.filter(n => n.chordId === c.id &&
    n.articulation !== 'passing' && !((n.compFlags ?? 0) & COMP_GRACE)).sort((a, b) => a.startBeat - b.startBeat);
  const comp = (c: ChordEvent) => piano(c).map(n => n.midi);
  const edge = (c: ChordEvent, first: boolean) => {
    const notes = piano(c);
    if (!notes.length) return [];
    const t = notes[first ? 0 : notes.length - 1].startBeat;
    return notes.filter(n => Math.abs(t - n.startBeat) < 0.2).map(n => n.midi);
  };
  const bass = (c: ChordEvent) => song.bassNotes.filter(n => n.chordId === c.id)
    .sort((a, b) => a.startBeat - b.startBeat).map(n => n.midi);
  const played = (c: ChordEvent, pc: number) => [...comp(c), ...bass(c)].some(x => mod(x - pc) === 0);
  const attacks = [...song.notes, ...song.bassNotes, ...song.padNotes];
  if (isMinor) {
    for (const [i, v] of core.chords.entries()) {
      const next = core.chords[i + 1];
      const section = sections[v.cycleIndex];
      if (v.qualityId !== 'm7' || mod(v.rootPc - home) !== 7 || next?.rootPc !== home ||
        next.cycleIndex !== v.cycleIndex || section.profile === 'A1' || section.modalShiftSemitones ||
        section.slotRef === 'intro' || section.slotRef === 'outro') continue;
      hit('minor.v7ToI.' + section.template);
      if (chords.some(c => c.cycleIndex === v.cycleIndex && c.bar === v.bar - 1 &&
        c.borrowScope === BorrowScope.Local && c.roman.includes('Dorian'))) hit('minor.dorianBeforeV7');
    }
  }
  for (const tag of new Set(chords.map(c => c.step2Module?.slice(0, 2)))) if (tag) hit(tag + '.songs');
  const borrowTags = new Set(chords.filter(c => c.step2Module === 'M2_borrow').map(c => c.borrowScope));
  for (const scope of borrowTags) hit('M2.' + scope + '.songs');
  // M1/M3 can own a slot inside M2.2/M2.3. Count what the domain actually
  // contains, independent of which operation last touched the chord.
  const inDomain = (c: ChordEvent) => !!c.modalShiftSemitones && c.harmonyStep === 2;
  const shifted = chords.filter(inDomain);

  if (shifted.length) {
    hit('M2.domain.songs');
    const tonic = shifted[0].tonalDomainPc!;
    if (shifted.some(c => c.rootPc === tonic && has(c, isMinor ? 3 : 4) && (isMinor || !has(c, 10)))) hit('M2.domain.tonicChord');
    if (shifted.some(c => c.rootPc === tonic && dur(c) >= 4)) hit('M2.domain.fullBarTonic');
    if (sections.some(s => s.modalSustainFromPrev)) hit('M2.3.twoSections');
    if (!shifted.some(c => c.rootPc === tonic)) {
      hit('M2.domain.noTonicRoot');
      if (isMinor) hit('M2.domain.noTonicRoot.minor');
      if (local.chords.some(c => inDomain(c) && c.rootPc === tonic)) hit('M2.domain.tonicLostAtSeam');
    }
  }
  for (const c of local.chords) {
    if (c.step2Module && !(c.step2Module === 'M2_borrow' && c.modalShiftSemitones) &&
      !chords.some(x => start(x) === start(c) && sameChord(x, c))) hit('localSlotMissingAfterSeam');
  }
  let src = 0;
  for (let i = 0; i < chords.length; i++) {
    const c = chords[i], a = chords[i - 1], b = chords[i + 1];
    while (core.chords[src + 1] && start(core.chords[src + 1]) <= start(c)) src++;
    const orig = core.chords[src];
    if (c.step2Module) hit(c.step2Module.slice(0, 2) + '.slots');
    if (c.step2Module === 'M2_borrow') hit('M2.' + c.borrowScope + '.slots');
    if (!b) continue;
    if (c.cycleIndex !== b.cycleIndex) {
      const seam = sections[c.cycleIndex].seam;
      hit('boundary.' + seam);
      if (c.harmonyStep === 3) {
        hit('connector.' + seam);
        if (!attacks.some(n => n.chordId === c.id)) {
          hit('noAttack.' + c.directive?.drum);
          if (c.mustResolve) hit('noAttack.mustResolve');
          if (attacks.some(n => n.startBeat >= c.beatStart && n.startBeat < b.beatStart)) hit('noAttack.otherSlotStarts');
        }
        if (c.roman === 'V9sus4' && mod(c.rootPc - b.rootPc) === 7) hit('seamSus.' + c.tsdFunction);
      }
    }
    if (c.step2Module === 'M1_tonicize' && c.category === 'diatonic') {
      hit('M1.minorCadence');
      if (has(orig, 5) && !has(orig, 4)) hit('M1.susToV');
      if (has(orig, 3) && !has(orig, 4)) hit('M1.vToV');
      if (b.rootPc !== c.tonalDomainPc || !c.mustResolve || !has(c, 4) ||
          c.appliedLength || c.localTonalCenterPc !== b.rootPc) hit('M1.badCadence');
    }
    if (c.step2Module === 'M1_tonicize' && c.category === 'secondary_dominant') {
      if (b.borrowScope === BorrowScope.Local) hit('M1.intoBorrow');
      if (a?.borrowScope === BorrowScope.Local && a.bar === c.bar) hit('M1.splitBorrow');
      if (c.modalShiftSemitones) {
        hit('M1.inShift');
        if (!a?.modalShiftSemitones) hit('M1.enterShift');
      }
      hit('M1.dominants');
      hit('M1.target.' + (isMinor ? 'minor.' : 'major.') + mod(b.rootPc - home));
      const distance = mod(c.rootPc - b.rootPc);
      if (![1, 7].includes(distance) || !c.mustResolve || c.localTonalCenterPc !== b.rootPc) hit('M1.badTarget');
      if (b.bassPc !== b.rootPc || (has(b, 3) && !has(b, 4) && has(b, 6))) hit('M1.slashOrDimTarget');
      if (distance === 1) hit('M1.subV');
      else if (has(c, 4) && has(c, 10)) {
        hit('M1.V7family');
        if (played(c, c.rootPc + 4)) hit('M1.playedThird');
        // The two notes can belong to different voices. Only test availability.
        const tail = edge(c, false), head = edge(b, true);
        const thirds = tail.filter(n => mod(n - c.rootPc) === 4);
        const sevenths = tail.filter(n => mod(n - c.rootPc) === 10);
        if ((has(b, 3) || has(b, 4)) && thirds.length && sevenths.length) {
          const up = thirds.some(n => head.includes(n + 1));
          const down = sevenths.some(n => head.includes(n - (has(b, 4) ? 1 : 2)));
          hit('M1.guidePairs');
          if (up || down) hit('M1.anyGuideStep');
          if (up && down) hit('M1.bothGuideSteps');
        }
      } else if (has(c, 5) && !has(c, 4)) {
        hit('M1.sus');
        const scale = isMinor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
        if (c.intervals.every(n => scale.includes(mod(c.rootPc + n - home)))) hit('M1.susAllDiatonic');
      }
      if (a?.step2Module === 'M1_tonicize' && a.roman.startsWith('ii/')) hit('M1.newIiV');
      else if (style !== 'jazz' && dur(orig) === 4) {
        hit('M1.singleFromFour');
        if (mod(orig.rootPc - b.rootPc) === 7) hit('M1.naturalFifthBefore');
        if (dur(c) < 4) {
          hit('M1.split');
          if (dur(c) === 1.5) hit('M1.syncopated');
          const last = bass(a).at(-1), first = bass(c)[0];
          if (last !== undefined && first !== undefined && Math.abs(last - first) === 6) hit('M1.splitBassTritone');
        }
      }
    }
    if (isMinor && orig.qualityId === 'dom7' && c.qualityId === 'dom7sus4' &&
        mod(orig.rootPc - home) === 7 && c.harmonyStep === 2) hit('minor.V7toSus');
    if (c.borrowScope === BorrowScope.Local) {
      hit('M2.1.' + (isMinor ? 'minor.' : 'major.') + c.roman);
      if (isMinor && /^(V|subV)/.test(c.roman)) {
        hit('M2.1.minorDomFrom.' + orig.qualityId);
        if (sameChord(orig, c)) hit('M2.1.unchanged');
        if (c.qualityId === 'dom7sus4') hit('M2.1.susSource.' + c.borrowedFrom);
        if (orig.qualityId === 'dom7' && c.qualityId === 'dom7sus4') {
          hit('M2.1.V7toSus');
          if (core.notes.some(n => n.chordId === orig.id && mod(n.midi + 1 - home) === 0)
            && !played(c, home - 1)) hit('M2.1.lostLeadingTone');
        }
      }
      if (isMinor && c.roman.startsWith('IV') && played(c, home + 9)) hit('M2.1.raisedSixthPlayed');
      if (!isMinor && c.roman.startsWith('bVII') && b.rootPc === home && c.mustResolve) hit('M2.1.backdoorToI');
      if (!isMinor && c.roman.startsWith('iv') && a.rootPc === c.rootPc && has(a, 4) && b.rootPc === home) {
        hit('M2.1.IVivI');
        if (played(a, home + 9) && played(c, home + 8)) hit('M2.1.firstTwoTones');
        if (!played(b, home + 7)) hit('M2.1.missingFifth');
        if (comp(a).some(n => mod(n - home) === 9 && comp(c).includes(n - 1) && comp(b).includes(n - 2))) hit('M2.1.sameRegister');
      }
      if (!isMinor && c.roman === 'V7(b9)' && a.roman === 'iim7b5' && b.rootPc === home) {
        hit('M2.1.minorIiVtoMajor');
        if (played(a, home + 8) && played(c, home + 8) && !played(b, home + 7)) hit('M2.1.flatNineNoFifth');
      }
    }
    if (c.step2Module === 'M3_passing') {
      if (c.modalShiftSemitones) hit('M3.inShift');
      const dim = c.qualityId === 'dim7';
      const tag = dim ? 'M3.dim' : 'M3.walk';
      hit(tag);
      const allowed = dim ? [1] : [-1, -2];
      const written = [c.bassPc - a.bassPc, b.bassPc - c.bassPc];
      if (written.every(d => allowed.some(step => mod(d - step) === 0))) hit(tag + '.written');
      const [x, y, z] = [a, c, b].map(ch => bass(ch)[0]);
      if (x !== undefined && y !== undefined && z !== undefined) {
        hit(tag + '.threeBassAttacks');
        const playedSteps = [y - x, z - y];
        if (playedSteps.every(d => allowed.includes(d))) hit(tag + '.literal');
        else if (written.every((d, j) => mod(d - playedSteps[j]) === 0)) hit(tag + '.octaveDisplacement');
      }
    }
  }
}
console.log(JSON.stringify({ totals, styles, out }, null, 2));
