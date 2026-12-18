import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { midiTracks } from '../../tests/readMidi';
import { GNU_C17_HEADER_CODE } from './gnuC17Source';
import { generateProgression } from './harmonyEngine';
import { exportProgressionToMidiBytes } from './midiExport';
import { closeNoteGates, loopNoteOffTick, MIDI_PPQN } from './midiNotes';
import { performanceTimeline } from './performanceTimeline';
import { resolveSeedToConfig } from './seedFunnel';

const tick = (beat: number) => Math.round(beat * MIDI_PPQN);

test('SMF initializes each sounding drum key once and sends no per-key CCs for a muted kit', () => {
  for (const seed of [15, 51, 16, 2, 5]) for (const drumsEnabled of [true, false]) {
    const song = generateProgression({ ...resolveSeedToConfig(seed), drumsEnabled });
    const messages = midiTracks(exportProgressionToMidiBytes(song, 1)).at(-1)!.messages;
    const keys = new Set(messages.filter(m => m.status === 0x99).map(m => m.key));
    assert.equal(keys.size > 0, drumsEnabled);
    const cc = messages.filter(m => m.status === 0xb9 && [99, 98, 6].includes(m.key));
    assert.equal(cc.length, keys.size * 12);
    for (let i = 0; i < cc.length; i += 12) {
      const key = cc[i + 1].value!;
      assert.ok(keys.delete(key));
      for (const [j, msb] of [0x18, 0x1a, 0x1c, 0x1d].entries()) {
        const [a, b, c] = cc.slice(i + 3*j, i + 3*j + 3);
        assert.deepEqual([a.tick, a.key, a.value, b.tick, b.key, b.value, c.tick, c.key],
          [0, 99, msb, 0, 98, key, 0, 6]);
      }
    }
    assert.equal(keys.size, 0);
  }
});

test('performed gates keep the six-tick release or a full 5 ms at faster tempos', () => {
  const pair = (delta: number) => [0, delta].map((on, i) => ({
    startBeat: on / MIDI_PPQN, durationBeats: 1, velocity: 80 + i,
  }));
  const source = pair(240);
  for (const [bpm, gap] of [[84, 6], [150, 6], [151, 7], [160, 7], [180, 8], [200, 8]]) {
    const [first, second] = closeNoteGates(source, () => 0, 2, 1, bpm);
    assert.equal(tick(first.durationBeats), 240 - gap);
    assert.equal(tick(second.startBeat), 240);
  }
  // Straight-grid planning stays tempo-independent and the input remains untouched.
  assert.equal(tick(closeNoteGates(source, () => 0, 2)[0].durationBeats), 234);
  assert.equal(source[0].durationBeats, 1);
  // At 180 BPM, two full transport steps take 16 ticks. Closer hits are one stroke.
  const merged = closeNoteGates(pair(15), () => 0, 2, 1, 180);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].velocity, 81);
  assert.equal(tick(merged[0].durationBeats), MIDI_PPQN + 15);
  const split = closeNoteGates(pair(16), () => 0, 2, 1, 180);
  assert.equal(split.length, 2);
  assert.equal(tick(split[0].durationBeats), 8);
  assert.equal(closeNoteGates(pair(12), () => 0, 2, 12, 84).length, 1);
});

test('fast SMF playback gives both the stroke and the release one transport step', () => {
  for (const tempoBpm of [160, 180, 200]) {
    const song = generateProgression({ ...resolveSeedToConfig(15), tempoBpm, padEnabled: true });
    const [track] = midiTracks(exportProgressionToMidiBytes(song));
    const last = new Map<number, number>();
    const channels = new Set<number>();
    for (const { tick, status, key } of track.messages) {
      if (status >> 4 !== 9 && status >> 4 !== 8) continue;
      const channel = status & 15;
      const id = channel * 128 + key;
      const before = last.get(id);
      if (before !== undefined) {
        const elapsedMs = (tick - before) * 60000 / (tempoBpm * MIDI_PPQN);
        assert.ok(elapsedMs >= 5, JSON.stringify({ tempoBpm, channel, key, before, tick }));
        if (status >> 4 === 9) channels.add(channel);
      }
      last.set(id, tick);
    }
    assert.deepEqual(channels, new Set([2, 3, 4, 9]));
  }
});

test('the Web repeat and an explicitly looping SMF release each returning key for 5 ms', () => {
  // Both 42 and 57 return at tick zero in the first song. Keys 54 and 64
  // have no immediate retrigger and must retain the full written ending.
  for (const { config, tail, repeated } of [
    {
      config: { ...resolveSeedToConfig(22), afePattern: 1013 },
      tail: [[76800, 0x82, 42], [76800, 0x82, 54], [76800, 0x82, 57], [76800, 0x82, 64]],
      repeated: [[76797, 0x82, 42], [76797, 0x82, 57], [76800, 0x82, 54], [76800, 0x82, 64]],
    },
    {
      config: { ...resolveSeedToConfig(30), songAssembly: 'single' as const },
      tail: [[15360, 0x89, 36]], repeated: [[15356, 0x89, 36]],
    },
  ]) {
    const song = generateProgression(config);
    // Recreate the sustained last kick of an older saved #30, even if the
    // current fill gives that stroke its own release before the loop.
    if (config.songAssembly === 'single') {
      const kick = song.drums.filter(n => n.piece === 'kick').at(-1)!;
      kick.durationBeats = song.totalBeats - kick.startBeat;
    }
    const once = exportProgressionToMidiBytes(song);
    const timeline = performanceTimeline(song);
    const [repeat] = midiTracks(exportProgressionToMidiBytes(song, 0, { loop: true }));
    assert.deepEqual(repeat.messages, timeline.messages.map(({ beat, data: [status, key, value] }) =>
      ({ tick: tick(beat), status, key, value })));
    const first = new Map<number, number>(), last = new Map<number, number>();
    for (const { seconds, data: [status, pitch] } of timeline.messages) {
      const key = (status & 15) * 128 + pitch;
      if ((status >> 4) === 9 && !first.has(key)) first.set(key, seconds);
      if ((status >> 4) === 8) last.set(key, seconds);
    }
    for (const [key, start] of first) {
      const delay = timeline.duration - last.get(key)! + start;
      assert.ok(delay >= 0.005 - 1e-10, JSON.stringify({ seed: config.seed, key, delay }));
    }
    // Neither the one-shot SMF nor the original performed notes are clipped.
    assert.deepEqual(exportProgressionToMidiBytes(song, 0, { loop: false }), once);
    const finalReleases = (messages: readonly { status: number; key: number; tick: number }[]) => messages
      .filter(e => e.status >> 4 === 8 && e.tick >= repeated[0][0])
      .map(e => [e.tick, e.status, e.key]);
    assert.equal(tail[0][0], tick(song.totalBeats));
    for (const [off, status, key] of repeated) {
      if (off === tick(song.totalBeats)) continue;
      assert.equal(first.get((status & 15) * 128 + key), 0);
    }
    assert.deepEqual(finalReleases(midiTracks(once)[0].messages), tail);
    assert.deepEqual(finalReleases(repeat.messages), repeated);
    assert.notDeepEqual(midiTracks(once)[0].messages, repeat.messages);
  }
});

test('a solo texture with a written rest at the end needs no loop clipping', () => {
  const song = generateProgression({ ...resolveSeedToConfig(5), afePattern: 1081 });
  assert.deepEqual(song.chords.at(-1)?.afePatterns, ['PT-08B']);
  const [once] = midiTracks(exportProgressionToMidiBytes(song));
  const [repeat] = midiTracks(exportProgressionToMidiBytes(song, 0, { loop: true }));
  assert.equal(tick(song.totalBeats), 92160);
  assert.deepEqual(once.messages.filter(e => e.status === 0x82).at(-1),
    { tick: 91888, status: 0x82, key: 64, value: 0 });
  assert.deepEqual(repeat.messages, once.messages);
});

test('repeat guards use the physical MIDI key and the actual CC64 release', () => {
  const song = generateProgression({ ...resolveSeedToConfig(5), songAssembly: 'single', tempoBpm: 100 });
  const key = (midi: number, on: number, off: number) => ({ ...song.notes[0], midi,
    startBeat: on / MIDI_PPQN, durationBeats: (off - on) / MIDI_PPQN });
  const slice = { ...song, totalBeats: 4, chords: [], bassNotes: [], drums: [], padNotes: [],
    notes: [key(60, 1, 60), key(60, 1680, 1860), key(61, 1680, 1920),
      key(62, 4, 96), key(62, 1680, 1920), key(63, 0, 60), key(63, 1915, 1920)],
    pedals: [{ startBeat: 3.5, endBeat: 4, depth: 108 as const, chordId: 'tail' }] };
  const [repeat] = midiTracks(exportProgressionToMidiBytes(slice, 0, { loop: true }));
  const releases = repeat.messages.filter(e => e.status === 0x82 && e.tick > 960);
  assert.deepEqual(releases.map(e => [e.key, e.tick]), [[60, 1860], [61, 1920], [62, 1920]]);
  assert.equal(repeat.messages.filter(e => e.status === 0x92 && e.key === 63).length, 1);
  assert.equal(repeat.messages.find(e => e.status === 0xb2 && e.key === 64 && e.value === 24 && e.tick > 0)?.tick, 1917);
});

test('C17 host and TS apply the same integer tempo and pedal limits across pulls', () => {
  const dir = mkdtempSync(join(tmpdir(), 'repeat-gates-'));
  try {
    const binary = join(dir, 'gates');
    writeFileSync(join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    execFileSync('cc', ['-std=gnu17', '-Wall', '-Wextra', '-Werror', '-x', 'c', '-', '-lm', '-o', binary],
      { cwd: dir, input: `
#include "harmony_engine.h"
int main(void) {
    MidiLoopGates comp = {.end_tick = 1920u}, pad = {.end_tick = 1920u};
    uint32_t up = 1920u;
    unsigned channel, key, on, off;
    if (scanf("%u%u", &comp.first_us, &comp.last_us) != 2) return 1;
    pad = comp;
    while (scanf("%u%u%u%u", &channel, &key, &on, &off) == 4) {
        off = loop_note_off_tick(channel == 2 ? &comp : &pad, key, on, off, 1680u, channel == 2 ? &up : NULL);
        printf("%u %u\\n", off, up);
    }
    return 0;
}` });
    for (const [firstUs, lastUs] of [[480000, 600000], [342857, 342857], [300000, 300000]]) {
      const events = [[2, 60, 0, 60], [2, 61, 2, 60], [2, 62, 0, 60], [2, 63, 0, 60],
        [2, 61, 1680, 1920], [2, 60, 1680, 1860], [4, 60, 1680, 1920],
        [2, 63, 1800, 1920], [2, 62, 1913, 1920]];
      const input = [[firstUs, lastUs], ...events].map(e => e.join(' ')).join('\n');
      const keys = () => ({ endTick: 1920, firstUs, lastUs, lead: new Uint8Array(128) });
      const comp = keys(), pad = keys(), pedal = { down: 1680, up: { tick: 1920 } };
      const ts = events.map(([channel, pitch, on, off]) => {
        const release = loopNoteOffTick(channel === 2 ? comp : pad, pitch, on, off, channel === 2 ? pedal : undefined);
        return [release, pedal.up.tick].join(' ');
      });
      assert.deepEqual(execFileSync(binary, [], { input, encoding: 'utf8' }).trim().split('\n'), ts);
      const limit = 1920 - Math.ceil(5000 * MIDI_PPQN / lastUs);
      assert.deepEqual(ts.slice(-3), ['1920 ' + limit, limit + ' ' + limit, '0 ' + limit]);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
