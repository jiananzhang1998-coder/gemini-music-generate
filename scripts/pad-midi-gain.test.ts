import assert from 'node:assert/strict';
import test from 'node:test';
import { generateProgression } from '../src/engine/harmonyEngine';
import { performanceTimeline } from '../src/engine/performanceTimeline';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { pairedPadMidiGain } from './pad-midi-gain';

const drive = { drum: 'drive' } as const;
const verse = { drum: 'groove' } as const;
const event = (beat: number, ...data: number[]) => ({ beat, seconds: beat, data });
const setup = [0xb2, 0xb4].flatMap(ch => [event(0, ch, 7, 100), event(0, ch, 11, 100)]);
const timeline = (...events: ReturnType<typeof event>[]) => ({
  messages: [...setup, ...events], beats: 12, secondsAtBeat: (beat: number) => beat,
});
function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
}

test('PAD ratio clips sustained notes at drive boundaries and weights controller changes by seconds', () => {
  const midi = timeline(
    event(0, 0x92, 60, 100), event(0, 0x94, 64, 100),
    event(6, 0xb4, 11, 50), event(7, 0xb2, 7, 50),
  );
  // Beats 4–6 take two seconds. Beats 6–7 and 7–8 also take two seconds each.
  midi.secondsAtBeat = beat => beat + Math.max(0, beat - 6);
  const pair = pairedPadMidiGain(midi, [verse, drive, verse])!;
  assert.equal(pair.seconds, 6);
  close(pair.db, 10 * Math.log10((1 + 1 / 16 + 1 / 16) / (1 + 1 + 1 / 16)));
});

test('PAD ratio adds voice power, follows CC64 lift and replaces a held pitch on retrigger', () => {
  const midi = timeline(
    event(0, 0x92, 60, 100), event(0, 0xb2, 64, 64),
    event(1, 0x82, 60, 0), event(1, 0x94, 62, 50), event(1, 0x94, 67, 50),
    event(2, 0x92, 60, 50), event(2.5, 0x92, 60, 0),
    event(3, 0xb2, 64, 24),
  );
  const pair = pairedPadMidiGain(midi, [drive])!;
  assert.equal(pair.seconds, 2);
  close(pair.db, 10 * Math.log10((2 * 2 / 16) / (1 + 1 / 16)));
});

test('PAD pairs exclude silent, non-drive and non-overlapping spans', () => {
  const midi = timeline(
    event(0, 0x92, 60, 100), event(1, 0x82, 60, 0), event(1, 0x94, 65, 100),
    event(2, 0xb4, 7, 0), event(2, 0x92, 60, 100), event(5, 0xb4, 7, 100),
  );
  assert.equal(pairedPadMidiGain(midi, [drive, verse, verse]), null);
});

test('seed 5 tracks the exported PAD expression events', () => {
  const song = generateProgression(resolveSeedToConfig(5));
  const midi = performanceTimeline(song);
  const bars = song.arrangementPlan!.bars;
  const pair = pairedPadMidiGain(midi, bars)!;
  assert.ok(pair.seconds > 0 && Number.isFinite(pair.db));
  const messages = midi.messages.map(e => e.data[0] === 0xb4 && e.data[1] === 11
    ? { ...e, data: [0xb4, 11, 127] } : e);
  const fullExpression = pairedPadMidiGain({ ...midi, messages }, bars)!;
  assert.equal(fullExpression.seconds, pair.seconds);
  assert.ok(fullExpression.db > pair.db);
});
