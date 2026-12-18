import test from 'node:test';
import assert from 'node:assert/strict';
import { generateProgression } from './harmonyEngine';
import { pianoAudio } from './pianoAudio';
import { resolveSeedToConfig } from './seedFunnel';
import type { PianoNoteEvent } from './types';

const note = (midi: number, startBeat = 0, durationBeats = 1): PianoNoteEvent =>
  ({ id: 'preview', chordId: '', midi, startBeat, durationBeats, velocity: 81, hand: 'RH' });

// Model the worklet's irreversible queue. Stopping sounding voices does not
// remove any future MIDI event already committed by the scheduler.
function playback(run: (h: ReturnType<typeof harness>) => void) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const h = harness();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: h.timers });
  try { run(h); } finally {
    h.engine.stop();
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  }
}

function harness() {
  const ctx = { currentTime: 0, state: 'running', sampleRate: 48000 };
  const muted = new Set<number>(), active = new Set<number>();
  const played: number[] = [];
  const queued: { key: number; on: boolean; time: number }[] = [];
  const callbacks = new Map<number, { due: number; delay: number; fn: () => void }>();
  let id = 0;
  const timers = {
    setInterval(fn: () => void, delay: number) {
      callbacks.set(++id, { fn, due: ms + delay, delay });
      return id;
    },
    setTimeout(fn: () => void, delay: number) {
      callbacks.set(++id, { fn, due: ms + delay, delay: 0 });
      return id;
    },
    clearTimeout: (n: number) => callbacks.delete(n),
    clearInterval: (n: number) => callbacks.delete(n),
    requestAnimationFrame: () => ++id,
    cancelAnimationFrame() {},
  };
  let ms = 0;
  const synth = {
    programChange() {}, controllerChange() {}, sendMessage() {},
    stopAll() { active.clear(); },
    midiChannels: Array.from({ length: 16 }, (_, channel) => ({
      setSystemParameter(name: string, value: boolean) {
        assert.equal(name, 'isMuted');
        if (value) {
          muted.add(channel);
          for (const key of active) if ((key >> 7) === channel) active.delete(key);
        } else muted.delete(channel);
      },
    })),
    noteOn(channel: number, pitch: number, _: number, { time }: { time: number }) {
      queued.push({ key: channel * 128 + pitch, on: true, time });
    },
    noteOff(channel: number, pitch: number, { time }: { time: number }) {
      queued.push({ key: channel * 128 + pitch, on: false, time });
    },
  };
  const engine: typeof pianoAudio = Object.assign(Reflect.construct(pianoAudio.constructor, []),
    { ctx, synth, gmStatus: 'ready' });
  function advance(to: number) {
    const quantum = 128 / ctx.sampleRate;
    while (ms < to) {
      ctx.currentTime = Math.floor(++ms / 1000 / quantum) * quantum;
      for (const [key, timer] of callbacks) if (timer.due === ms) {
        if (timer.delay) timer.due += timer.delay;
        else callbacks.delete(key);
        timer.fn();
      }
      queued.sort((a, b) => a.time - b.time);
      while (queued.length && queued[0].time <= ctx.currentTime - quantum) {
        const { key, on } = queued.shift()!;
        if (!on) active.delete(key);
        else if (!muted.has(key >> 7)) {
          active.add(key);
          played.push(key);
        }
      }
    }
  }
  return { engine, timers, advance, active, played, callbacks };
}

test('a preceding stop cannot kill the next audition during its gate', () => playback(({ engine, advance, active }) => {
  engine.stop();
  engine.auditionNotes([note(63)], 120);
  advance(100);
  assert.ok(active.has(63));
  advance(540);
  assert.equal(active.size, 0);
}));

test('a replacement between the worklet clock boundary and MIDI dequeue drops the old attack', () =>
  playback(({ engine, advance, played }) => {
    engine.auditionNotes([note(62)], 120);
    advance(22); // 48 kHz. Clock reads 21.33 ms, last rendered block began at 18.67 ms.
    engine.auditionNotes([note(60)], 120);
    advance(150);
    assert.deepEqual(played, [60]);
  }));

test('replacing a chord discards queued fingers and old note-offs for reused keys', () =>
  playback(({ engine, advance, active, played, callbacks }) => {
    engine.auditionNotes([note(60, 0, 0.4), note(63, 0.06), note(67, 1)], 120);
    advance(30);
    engine.auditionNotes([note(60, 0, 2)], 120);
    advance(630);
    assert.deepEqual(played, [60, 60]);
    assert.ok(active.has(60));
    advance(1200);
    assert.equal(active.size, 0);
    assert.equal(callbacks.size, 0);
  }));

test('a cancelled playback cannot leak queued notes into ch0 preview or a new playback', () =>
  playback(({ engine, advance, played, active }) => {
    const song = generateProgression({
      ...resolveSeedToConfig(5), afePattern: 1085,
      templateA: 'jazz_8_minor_line_cliche', templateB: 'pop_8_minor_prechorus_bridge', templateC: 'acg_piano_minor_harmonic_cadence_4',
    });
    engine.start(song);
    engine.stop();
    engine.auditionNotes([note(72)], 120);
    advance(120);
    assert.deepEqual(played, [72]);
    engine.start(song);
    advance(200);
    const comp = 2 * 128 + 59;
    assert.ok(active.has(comp));
    engine.auditionNotes([note(59)], 120);
    advance(240);
    engine.auditionNotes([note(60)], 120);
    advance(290);
    assert.ok(active.has(comp) && active.has(60) && !active.has(59));
    engine.stop();
    advance(1200);
    assert.equal(active.size, 0);
  }));
