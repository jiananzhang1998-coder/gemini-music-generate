// bun scripts/verify-engine-audit.ts [seeds per texture tier] [--pad-on] [--bpm=N] [--fills-off] [--drums-off]
import { ENSEMBLE_CUES } from '../src/engine/bandDirector';
import { BASS_FILL_ORDER } from '../src/engine/bassPattern';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arrangementChecksum } from '../src/engine/arrangementChecksum';
import { GNU_C17_HEADER_CODE } from '../src/engine/gnuC17Source';
import { BASS_INTENTS } from '../src/engine/types';
import { createArrangementPlan, generateArrangementScore, performArrangement, resolveChordKbContract, warpBeatByGrooveContract } from '../src/engine/harmonyEngine';
import { arrangementContract } from '../src/engine/corpus100';
import { DRUM_IDS } from '../src/engine/sectionArrangement';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { exportProgressionToMidiBytes } from '../src/engine/midiExport';
import { COMP_GRACE, COMP_RELEASE, MIDI_PPQN } from '../src/engine/midiNotes';
import { midiTracks } from '../tests/readMidi';
import { assertAfeFillRoles } from '../tests/assertFill';

const args = process.argv.slice(2);
const forcePad = args.includes('--pad-on');
const bpm = Number(args.find(arg => arg.startsWith('--bpm='))?.slice(6) ?? 0);
assert.ok(!bpm && !args.some(arg => arg.startsWith('--bpm=')) || Number.isInteger(bpm) && bpm >= 40 && bpm <= 200);
const drumsOff = args.includes('--drums-off');
const fillsOff = args.includes('--fills-off');
const count = Number(args.find(arg => !arg.startsWith('--')) ?? 2000);
assert.ok(Number.isInteger(count) && count > 0 && count <= 999999);
const temp = mkdtempSync(join(tmpdir(), 'engine-audit-'));
const bin = join(temp, 'audit');
const tick = (beat: number) => Math.round(beat * MIDI_PPQN);
const sources = ['none','secondary_dominant','secondary_ii_v','modal_interchange','backdoor_dominant','chromatic_color'];

function audit(textureComplexity: 'simple' | 'complex') {
  const total = { songs: 0, slots: 0, attacks: 0, expression: 0, bassIntents: 0, ritard: 0, pickups: 0, passing: 0, dryGestures: 0, pianoFills: 0 };
  for (let start = 1; start <= count; start += 100) {
    const end = Math.min(count, start + 99);
    const batch = execFileSync(bin, [String(start), String(end), textureComplexity === 'simple' ? '1' : '0',
      String(+forcePad), String(bpm), String(+fillsOff), '0', String(+drumsOff)],
      { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trim().split('\n');
    assert.equal(batch.length, end-start+1);
    for (let seed = start; seed <= end; ++seed) {
      const label = textureComplexity + ' #' + seed;
      const config = { ...resolveSeedToConfig(seed), textureComplexity };
      if (forcePad) config.padEnabled = true;
      if (bpm) config.tempoBpm = bpm;
      if (fillsOff) config.drumFillEnabled = false;
      if (drumsOff) config.drumsEnabled = false;
      const score = generateArrangementScore(createArrangementPlan(config));
      const p = performArrangement(score);
      const [id, hash, pedals, contour, intents, cc11Hash, ...slots] = batch[seed-start].split(' ');
      assert.equal(Number(id), seed);
      const expression = p.padCcEvents ?? [];
      assert.equal(expression.length, score.padScore.expression.length, label);
      assert.equal(contour, 'E' + score.padScore.expression.map((point,i) =>
        [point.tick, tick(expression[i].beat), point.value].join(':') + ',').join(''), label + ' PAD contour');
      assert.equal(intents, 'B' + p.bassNotes.map(n =>
        [BASS_INTENTS.indexOf(n.intent), n.targetSlot ?? 0, n.targetMidi ?? 0].join(':') + ',').join(''), label + ' bass intent');
      total.expression += expression.length;
      total.bassIntents += p.bassNotes.length;
      assert.equal(pedals, '0:24,' + p.pedals.map(e => tick(e.startBeat)+':'+e.depth+','+tick(e.endBeat)+':24,').join(''), label);
      assert.equal(slots.length, p.chords.length, label);
      ++total.songs;
      total.slots += slots.length;
      const clock = arrangementContract(config.groove,config.drumKitVariant);
      const chords = new Map(p.chords.map(c => [c.id,c]));
      const first = new Map<string,number>();
      for (const n of p.notes) {
        if (!first.has(n.chordId)) first.set(n.chordId, n.startBeat);
        if ((n.compFlags ?? 0) & (COMP_GRACE | COMP_RELEASE)) {
          ++total.dryGestures;
          assert.ok(p.pedals.every(e => tick(e.endBeat) <= tick(n.startBeat) ||
            tick(e.startBeat) >= tick(n.startBeat + n.durationBeats)), label + ' pedal over dry gesture');
        }
        if (n.articulation !== 'passing') continue;
        ++total.passing;
        const kb = resolveChordKbContract(chords.get(n.chordId)!,config.keyRootPc,!!config.songMinor);
        assert.ok(kb.chordScaleMask & (1 << (n.midi % 12)), label);
        assert.equal(tick(n.startBeat), tick(warpBeatByGrooveContract(n.gridTick! / MIDI_PPQN,
          'HARMONY', clock, false, config.tempoBpm)), label);
      }
      for (const [i,c] of p.chords.entries()) {
        const planned = p.arrangementPlan!;
        const part = planned.bars[c.bar-1].comp, release = planned.slots[i].release;
        const bar = planned.bars[c.bar-1], { pad, kickGrid } = bar;
        const row = [c.cycleIndex,c.tonalDomainPc,' TSD'.indexOf(c.tsdFunction!),Number(c.mustResolve),
          c.localTonalCenterPc ?? -1,c.appliedLength,Number(c.appliedTargetMinor),sources.indexOf(c.borrowedSource!),
          c.modalShiftSemitones ?? 0,c.harmonyStep,c.chordScaleIntervals,DRUM_IDS.indexOf(c.directive!.drum),
          c.intervals.reduce((m,j) => m | (1 << j),0),p.sectionPlan!.slots[i].gridTick,
          Number(c.step2Module?.[1] ?? 0), c.compGuide ?? 0, c.bassDirection ?? 0, c.rootPc, c.bassPc,
          p.sectionPlan!.modulation[c.cycleIndex].firstShiftedSlot,
          c.borrowScope, p.sectionPlan!.modulation[c.cycleIndex].borrowScope,
          ['free','bed','primary','lift','answer','outro'].indexOf(part.role), part.pattern, Number(planned.slots[i].bass),
          release.stopBar, release.restBar, ['dry','sustain','follow_release'].indexOf(release.pedal),
          Math.round((release.liftBy ?? 0) * 100),
          pad.tier, pad.swell, ['pedal','line','bloom','block'].indexOf(pad.motion),
          Number(pad.barInSec % 4 === 0) | (Number(pad.lastBar) << 1) | (Number(pad.cutBeforeFill) << 2),
          planned.slots[i].padCutTick, planned.slots[i].avoidMask,
          planned.structure!.sections[c.cycleIndex].voiceMask, p.sectionPlan!.sections[c.cycleIndex].voiceMask,
          Number(planned.slots[i].attackOnce), bar.fill, bar.drumFill.cutStep,
          kickGrid.kicks, kickGrid.anchors, kickGrid.pulse, kickGrid.solo, bar.bassRestMask,
          Number(bar.allowBassApproach), bar.drumPickupStep, Number(bar.allowMicroFill),
          tick(bar.releaseBeat ?? 0), tick(bar.bassEntryBeat ?? 0), tick(part.endBeat),
          Number(bar.drumSparse), Number(planned.slots[i].bassSparse), Number(!!(part.density & 0x80)),
          Number(part.use === 2), Number(part.allowPassing), ENSEMBLE_CUES.indexOf(bar.cue),
          bar.bassFill ? BASS_FILL_ORDER.indexOf(bar.bassFill) + 1 : 0, part.use, part.resolvedPattern,
          tick(c.timing!.compGridStart - c.timing!.scoreStart), tick(c.timing!.bassGridStart - c.timing!.scoreStart)];
        assert.equal(slots[i], row.join(','), label + ' slot ' + i);
        if (c.timing!.gridStart < c.timing!.scoreStart) {
          ++total.pickups;
          assert.ok(Math.abs((first.get(c.id) ?? Infinity)-c.beatStart) < 0.08, label + ' pickup ' + i);
        }
        if (c.harmonyStep === 3 && c.category === 'secondary_dominant') assert.ok(c.mustResolve, label);
        const landing = p.chords[i + 1];
        if (c.step2Module === 'M1_tonicize' && c.category === 'diatonic' && c.mustResolve &&
            landing && c.localTonalCenterPc === landing.rootPc && landing.intervals.includes(3) &&
            !landing.intervals.includes(4)) {
          assert.equal(c.appliedTargetMinor, true, label + ' M1 minor target at slot ' + i);
        }
      }
      assert.equal(hash, arrangementChecksum(p).toString(16).padStart(8, '0'), label);
      assertAfeFillRoles(p);
      if (config.groove.startsWith('pianosong')) total.pianoFills += p.fillBars.length;

      const [track] = midiTracks(exportProgressionToMidiBytes(p, 0));
      let cc11 = 0x811c9dc5;
      for (const m of track.messages) if (m.status === 0xb4 && m.key === 11) {
        for (let word of [m.tick, m.value!]) for (let b = 0; b < 4; ++b, word >>>= 8)
          cc11 = Math.imul(cc11 ^ (word & 255), 0x01000193) >>> 0;
      }
      assert.equal(cc11.toString(16).padStart(8, '0'), cc11Hash, label + ' SMF CC11');
      if (track.meta.filter(e => e.type === 81).length > 1) ++total.ritard;
      const active = new Map<number,number>(), released = new Map<number,number>();
      const minTicks = config.tempoBpm * MIDI_PPQN * 5 / 60000;
      let bass = 0;
      for (const m of track.messages) {
        const ch = m.status & 15, op = m.status >> 4, key = ch * 128 + m.key;
        assert.notEqual(ch, 0, label);
        if (op === 9 && m.value) {
          ++total.attacks;
          if (ch === 3) assert.equal(++bass, 1, label + ' overlapping bass at ' + m.tick);
          assert.ok(!active.has(key) && m.tick - (released.get(key) ?? -Infinity) >= minTicks, label);
          active.set(key,m.tick);
        } else if (op === 8 || op === 9) {
          if (ch === 3) --bass;
          assert.ok(active.has(key) && m.tick-active.get(key)! >= minTicks, label);
          active.delete(key);
          released.set(key,m.tick);
        }
      }
      assert.equal(active.size, 0, label);
    }
  }
  console.log(textureComplexity, total);
}

try {
  writeFileSync(join(temp, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
  const fixture = fileURLToPath(new URL('../tests/c17_audit.c', import.meta.url));
  execFileSync('cc', ['-std=gnu17','-O2','-Wall','-Wextra','-Werror','-I',temp,fixture,'-lm','-o',bin]);
  audit('complex');
  audit('simple');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
