import assert from 'node:assert/strict';
import test from 'node:test';
import { midiTracks } from '../../tests/readMidi';
import { generateProgression } from './harmonyEngine';
import { exportProgressionToMidiBytes } from './midiExport';
import { resolveSeedToConfig } from './seedFunnel';

function take(seed: number, tempoBpm?: number, ov: Record<string, unknown> = {}) {
  const cfg = resolveSeedToConfig(seed);
  const song = generateProgression({ ...cfg, ...ov, tempoBpm: tempoBpm ?? cfg.tempoBpm });
  const smf = midiTracks(exportProgressionToMidiBytes(song, 1, { loop: false }));
  const events = smf.flatMap(t => t.messages);
  const bar = (number: number, status: number) => events
    .filter(e => e.status === status && Math.floor(e.tick / 1920) + 1 === number)
    .map(e => [e.tick % 1920, e.key, e.value]);
  return { song, smf, bar };
}

test('the surviving finger owns the pulse at every tempo and the remaining roll stays relative', () => {
  for (const bpm of [40, 62, 84, 160, 200]) {
    const { bar } = take(331, bpm);
    const push = bar(13, 0x92).filter(([on]) => on! >= 720 && on! < 960);
    assert.deepEqual(push.map(x => x[1]), [61, 66]);
    const first = push[0][0]!, second = push[1][0]!;
    assert((first - 720) * 125 / bpm <= 33);
    assert.equal(second - first, Math.round(18 * bpm / 125));
  }
});

test('dry rolled entrance keeps 120 ms of spread and can give way to a separate half pedal', () => {
  const { bar } = take(66);
  assert.deepEqual(bar(1, 0x92).slice(0, 4).map(a => a.slice(0, 2)), [[0,45],[0,50],[31,55],[61,59]]);
  assert.deepEqual(bar(1, 0xb2).filter(e => e[1] === 64), [[0,64,24],[1368,64,64],[1862,64,24]]);
});

test('a half pedal lifts before the next semitone, then supports the rest of the chord', () => {
  const { bar } = take(60, undefined, { afePattern: 1092 });
  const keys = bar(18, 0x92).filter(e => e[1] === 53 || e[1] === 54);
  assert.deepEqual(keys.map(a => a.slice(0, 2)), [[5,53],[236,54],[717,53],[1199,54]]);
  assert.deepEqual(bar(18, 0xb2).filter(e => e[1] === 64),
    [[255,64,64],[697,64,24],[1218,64,64],[1862,64,24]]);
});

test('a cello can leave the piano bass its G2 and move by steps while the bass track is off', () => {
  const { bar, song } = take(312);
  assert.equal(song.padProgram, 42);
  assert.equal(song.bassNotes.length, 0);
  assert.deepEqual(bar(13, 0x92)[0].slice(0, 2), [5, 43]);
  assert.deepEqual([13,14,15].map(b => bar(b, 0x94).map(a => a.slice(0, 2))), [[[0,50]],[[0,51]],[[0,53]]]);
});

test('button tempo changes lead into the sounding attack, leaving the two-bar tail intact', () => {
  const { bar, song, smf } = take(1);
  const beats = smf.flatMap(t => t.meta).filter(e => e.type === 0x51).map(e => e.tick / 480);
  assert.deepEqual(beats, [0,122,124,126,127]);
  assert.equal(song.totalBeats, 136);
  assert.equal(bar(33, 0x92)[0][0], 0);
  assert.equal(bar(34, 0x92).length, 0);
});
