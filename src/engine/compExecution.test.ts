import assert from 'node:assert/strict';
import test from 'node:test';
import { midiTracks } from '../../tests/readMidi';
import { generateProgression } from './harmonyEngine';
import { exportProgressionToMidiBytes } from './midiExport';
import { MIDI_PPQN, transportStepTicks } from './midiNotes';
import { resolveSeedToConfig } from './seedFunnel';
import { COMP_BUTTON } from './types';

const barTicks = 4 * MIDI_PPQN;
function compMessages(song: ReturnType<typeof generateProgression>) {
  return midiTracks(exportProgressionToMidiBytes(song, 1, { loop: false }))
    .flatMap(t => t.messages).filter(e => (e.status & 15) === 2);
}

test('button endings reserve both bars for one sustained grip, without selecting a pattern', () => {
  const configs = [6, 51, 25, 48, 5].map(seed => resolveSeedToConfig(seed));
  configs.push({ ...resolveSeedToConfig(5), afePattern: 1081, autoSectionArrangement: false });
  for (const config of configs) for (const drumsEnabled of [false, true]) {
    const song = generateProgression({ ...config, drumsEnabled, outroMode: 'button' });
    const plan = song.arrangementPlan!;
    assert.deepEqual(song.chords.slice(-2).map(ch => ch.directive?.hold), [1, 2]);
    for (const { comp } of plan.bars.slice(-2)) {
      assert.equal(comp.role, config.afePattern ? 'free' : 'outro');
      assert.deepEqual([comp.pattern, comp.resolvedPattern, comp.use, comp.allowPassing], [0, 0, COMP_BUTTON, false]);
    }
    const start = (song.totalBars - 2) * barTicks;
    const events = compMessages(song).filter(e => e.tick >= start);
    const on = events.filter(e => e.status === 0x92 && e.value);
    assert.ok(on.length >= 3 && on.every(e => e.tick < start + 120));
    const off = events.filter(e => e.status === 0x82 && e.tick > start + barTicks * 1.9);
    assert.deepEqual(off.map(e => e.key).sort(), on.map(e => e.key).sort());
  }
});

test('the played halftime reply releases before beat three even after timing variation', () => {
  for (const [seed, bar] of [[948, 1], [22, 21], [10, 2]]) {
    const song = generateProgression(resolveSeedToConfig(seed));
    const mid = (bar - 1) * barTicks + 2 * MIDI_PPQN;
    const events = compMessages(song);
    const reply = events.find(e => e.status === 0x92 && e.value && Math.abs(e.tick - mid + 240) < 40)!;
    const release = events.find(e => e.status === 0x82 && e.tick > reply.tick && e.key === reply.key)!;
    assert.ok(release.tick <= mid - transportStepTicks(song.config.tempoBpm), `#${seed} bar ${bar}`);
  }
});

test('halftime beds lift all fingers and CC64 before beat three, then answer after the rest', () => {
  for (const [groove, afePattern] of [
    ['lofi_halftime', 1014], ['lofi_halftime', 1015], ['pianosong_cinematic', 1096],
  ] as const) for (const drumsEnabled of [false, true]) for (const bassMode of ['off', 'on'] as const) {
    const song = generateProgression({
      ...resolveSeedToConfig(10), groove, afePattern, drumsEnabled, bassMode,
      songAssembly: 'single', template: 'piano_8_minor_chromatic_sigh',
      autoSectionArrangement: false, harmonyL2Mask: 0, rhythmicDisplacement: false,
    });
    const events = compMessages(song);
    for (const b of [0, 1]) {
      const mid = b * barTicks + 2 * MIDI_PPQN;
      const step = transportStepTicks(song.config.tempoBpm);
      const label = [afePattern, b + 1, drumsEnabled, bassMode].join('/');
      const down = new Set<number>();
      let pedal = 0;
      for (const e of events) {
        if (e.tick > mid - step) break;
        if (e.status === 0xb2 && e.key === 64) pedal = e.value!;
        if (e.status === 0x92 && e.value) down.add(e.key);
        if (e.status === 0x82 || (e.status === 0x92 && !e.value)) down.delete(e.key);
      }
      assert.equal(down.size, 0, label);
      assert.equal(pedal, 24, label);
      const hits = events.filter(e => e.status === 0x92 && e.value && e.tick >= b * barTicks &&
        e.tick < (b + 1) * barTicks);
      assert.ok(hits.some(e => e.tick < mid - step) && hits.some(e => e.tick >= mid + 180), label);
      assert.ok(hits.every(e => e.tick <= mid - step || e.tick >= mid + 180), label);
    }
  }
});
