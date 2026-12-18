import test from 'node:test';
import assert from 'node:assert/strict';
import { generateProgression } from './harmonyEngine';
import { compileMidiScore } from './midiExport';
import { COMP_GRACE, COMP_RELEASE, MIDI_PPQN } from './midiNotes';
import { SECTION_VOICES } from './sectionPlan';
import { resolveSeedToConfig } from './seedFunnel';
import type { PianoNoteEvent } from './types';

function take(seed: number, locked = 0, overrides: Partial<ReturnType<typeof resolveSeedToConfig>> = {}) {
  const config = { ...resolveSeedToConfig(seed), ...overrides, textureComplexity: 'complex', bassMode: 'on' } as const;
  const song = generateProgression(locked ? { ...config, afePattern: locked, autoSectionArrangement: false } : config);
  const grip = (beat: number) => song.notes.filter(n => n.hand === 'RH' && n.gridTick === beat * MIDI_PPQN &&
    n.articulation !== 'passing' && !((n.compFlags ?? 0) & COMP_GRACE));
  return { song, grip };
}

const pitches = (keys: PianoNoteEvent[]) => keys.map(k => k.midi);
const peak = (keys: PianoNoteEvent[]) => Math.max(...keys.map(k => k.velocity));

test('PT-00A keeps the snare release and the early next chord, then echoes the guides on the same 2&', () => {
  const { grip } = take(15);
  const raw = take(15, 1000).grip;
  const head = grip(16), echo = grip(17.5);
  assert.deepEqual(pitches(head), [53, 62, 67]);
  assert.ok(head.every(n => (n.compFlags! & COMP_RELEASE) && n.startBeat + n.durationBeats < 17));
  assert.deepEqual(pitches(raw(17.5)), [53, 62, 67]);
  assert.deepEqual(pitches(echo), [62, 67]);
  assert.equal(echo[0].startBeat, raw(17.5)[0].startBeat);
  assert.ok(peak(head) - peak(echo) >= 5);
  assert.ok(raw(17.5)[0].durationBeats < 0.35 && echo[0].durationBeats > 0.6);
  assert.ok(grip(21.5)[0].durationBeats < echo[0].durationBeats);
  assert.deepEqual(pitches(grip(19.5)), [60, 63, 68]); // 4& is a new chord
  assert.notEqual(grip(19.5)[0].chordId, head[0].chordId);
});

test('a change on 3& keeps the original rest after 2& free of a new passing tone', () => {
  const { song, grip } = take(26, 0, {
    templateA: 'jazz_8_modal_so_what', templateB: 'lofi_8_jazzhop_minor_circle', templateC: 'rnb_8_just_two_of_us',
  });
  const start = 12 * 4;
  // Eb13 now states C, which carries into the next two maj9 voicings.
  assert.ok(grip(start - 8 + 1.5).some(n => n.midi % 12 === 0));
  assert.deepEqual(pitches(grip(start + 1.5)), [63, 65, 72]);
  assert.ok(grip(start + 1.5).every(k => k.startBeat + k.durationBeats < start + 2.05));
  assert.ok(!song.notes.some(n => n.startBeat >= start + 2 && n.startBeat < start + 2.5));
  // B13(#11) states the shell twice, making room for both #11 and 13.
  assert.deepEqual(pitches(grip(start + 2.5)), [57, 63, 65]);
  assert.deepEqual(pitches(grip(start + 3.5)), [57, 63, 68]);
});

test('AFE-00E keeps rolled finger offsets and sustains the chord guides after the colour lifts', () => {
  const ov21 = { templateA: 'pop_8_dorian_rock_minor', templateB: 'pop_8_dorian_rock_minor', templateC: 'rnb_8_minor_velvet_bridge' } as const;
  const reply = take(21, 0, ov21).grip(17.5), locked = take(21, 1004, ov21).grip(17.5);
  assert.deepEqual(pitches(reply), [61, 68, 72]);
  assert.deepEqual(reply.map(k => k.startBeat), locked.map(k => k.startBeat));
  assert.ok(reply[2].durationBeats < 0.75 && locked[2].durationBeats > 1.8);
  assert.ok(reply[0].durationBeats > 1.8 && reply[1].durationBeats > 1.8);
});

test('rolled Lo-Fi chill textures PT-00B and PT-01A are reachable in primary sections', () => {
  assert.ok(take(63).song.compPatterns?.includes('PT-00B'));
  assert.ok(take(80).song.compPatterns?.includes('PT-00B'));
  assert.ok(take(22).song.compPatterns?.includes('PT-01A'));
  assert.ok(take(27).song.compPatterns?.includes('PT-01A'));
});

test('PT-01C keeps beat three open and leaves an actual revoicing intact', () => {
  const { grip } = take(11);
  // The reprise at bars 35–36 pairs an unchanged Bm9 grip with a moving E9sus4.
  const start = 34 * 4;
  assert.deepEqual(pitches(grip(start + 0.5)), [57, 62, 71]);
  assert.equal(grip(start + 2).length, 0);
  assert.deepEqual(pitches(grip(start + 2.5)), [57, 62]);
  assert.ok(peak(grip(start + 2.5)) < peak(grip(start + 0.5)));
  assert.deepEqual(pitches(grip(start + 4.5)), [57, 62, 71]);
  assert.deepEqual(pitches(grip(start + 6.5)), [57, 62, 66]);
});

test('all ten grooves keep a backing grip below the old soprano accent and leave Lead to AFE', () => {
  // Each example is a regular ensemble bar. PianoSong solo turns keep their own articulation.
  for (const [seed, beat, line] of [[21, 16], [11, 16.5], [51, 37.5], [13, 38.5], [25, 81.5],
    [12, 39.5, 42.25], [2, 49], [1, 24], [5, 41, 49.5], [60, 48, 82.5]]) {
    const { song, grip } = take(seed);
    const keys = grip(beat);
    assert.ok(keys.length >= 2, String(seed));
    assert.ok(keys.at(-1)!.velocity - peak(keys.slice(0, -1)) <= 5, String(seed));
    // A ribbon, inner step or pendulum has no upper chord voice to accent.
    if (line !== undefined) assert.equal(grip(line).length, 1, String(seed));
    assert.ok(song.sectionPlan!.sections.every(s => !(s.voiceMask & SECTION_VOICES.lead)));
    assert.ok(!compileMidiScore(song).events.some(e => (e.data[0] & 0xfe) === 0x90));
  }
});
