import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangementContract } from './corpus100';
import { generateProgression, resolveChordKbContract, TEMPLATE_META, TEMPLATE_ORDER, warpBeatByGrooveContract } from './harmonyEngine';
import { COMP_GRACE, COMP_RELEASE, MIDI_PPQN } from './midiNotes';
import { compileMidiScore } from './midiExport';
import { performanceTimeline } from './performanceTimeline';
import { pianoAudio } from './pianoAudio';
import { findSeedWithRelaxation, inspectSeedFunnel, resolveSeedToConfig, seedMatchesInvariants } from './seedFunnel';
import { STYLES } from './sectionArrangement';
import { getRoleHarmonyPool } from './songAssembler';
import { assertAfeFillRoles } from '../../tests/assertFill';

const song = (seed: number, ov: Partial<ReturnType<typeof resolveSeedToConfig>> = {}) =>
  generateProgression({ ...resolveSeedToConfig(seed), ...ov });

test('every selectable role lock reaches the actual assembled section or returns an explicit failure', () => {
  for (const style of STYLES) for (const songMinor of [false, true]) {
    for (const role of ['A','B','C'] as const) {
      const key = `template${role}` as const;
      for (const id of getRoleHarmonyPool(style, songMinor, role, TEMPLATE_ORDER, t => TEMPLATE_META[t].bars)) {
        const inv = { style, songMinor, [key]: id };
        const hit = findSeedWithRelaxation(inv, 1, ['style', 'songMinor', key]);
        assert.ok(hit.seed !== null, style + '/' + key + '/' + id);
        assert.deepEqual(hit.relaxedKeys, []);
        const p = song(hit.seed).songPalette!;
        assert.equal(p[key], id);
        assert.ok(p.sections.some(s => s.slotRef === role && s.template === id));
      }
    }
  }
  const pinned = { outroMode: 'none' } as const;
  assert.deepEqual(findSeedWithRelaxation(pinned, 1, ['outroMode']), {
    seed: null, effectiveInvariants: pinned, relaxedKeys: [],
  });
  assert.equal(findSeedWithRelaxation({ style: 'pop' }, 1, ['style'], 0).seed, null);
});

test('minor choruses keep multiple templates across 10,000 deterministic draws', () => {
  const counts = new Map(STYLES.map(s => [s, new Map<string, number>()]));
  for (let seed = 1; seed <= 10000; ++seed) {
    const s = inspectSeedFunnel(seed);
    const hasB = s.songForm !== 'cycle_arc';
    assert.equal(seedMatchesInvariants(seed, { templateB: s.templateB }), hasB);
    assert.ok(seedMatchesInvariants(seed, { templateA: s.templateA, templateC: s.templateC }));
    if (!s.songMinor || !hasB) continue;
    const pool = counts.get(s.style)!;
    pool.set(s.templateB, (pool.get(s.templateB) ?? 0) + 1);
  }
  for (const [style, countsByTemplate] of counts) {
    const n = [...countsByTemplate.values()];
    assert.ok(n.length >= 3, style);
    assert.ok(Math.max(...n) < 0.9 * n.reduce((a,b) => a+b), style);
  }
});

test('final harmony stamps describe resolved local chains, with immutable earlier landings', () => {
  const iiV = song(6).chords.filter(c => c.bar === 36 || c.bar === 37);
  assert.deepEqual(iiV.slice(0,3).map(c => c.tsdFunction), ['S','D','T']);
  assert.deepEqual(iiV.slice(0,2).map(c => [c.localTonalCenterPc, c.appliedTargetMinor, c.mustResolve, c.appliedLength]),
    [[undefined,false,false,0], [undefined,false,true,0]]);
  assert.deepEqual(iiV.slice(0,3).map(c => [c.symbol, c.harmonyStep]),
    [['F#m9',1], ['B7(b9)',1], ['Emaj9',1]]);
  const intro = generateProgression({ ...resolveSeedToConfig(41), songAssembly: 'rondo' }).chords.find(c => c.bar === 2)!;
  assert.deepEqual([intro.tsdFunction, intro.localTonalCenterPc, intro.mustResolve, intro.appliedLength], ['D',10,true,2]);
  const seam = song(9).chords.filter(c => c.bar >= 32);
  assert.deepEqual(seam.slice(0,2).map(c => [c.harmonyStep, c.localTonalCenterPc]), [[2,7],[2,7]]);
  assert.equal(seam[2].rootPc, 7);
  assert.deepEqual(seam.slice(0,2).map(c => [c.mustResolve, c.appliedLength]), [[true,0], [true,3]]);
  for (const seed of [26,62,79,109,151,157,485,1533]) {
    const { chords } = song(seed);
    for (const [i,c] of chords.entries()) {
      if (c.harmonyStep === 3 && c.category === 'secondary_dominant') assert.ok(c.mustResolve);
      if (c.borrowedSource === 'secondary_ii_v') {
        assert.equal(chords[i+1].appliedLength, 3);
        assert.equal(c.localTonalCenterPc, chords[i+2].rootPc);
      }
    }
  }
});

test('CHTY quality lookup preserves parenthesized and slash spellings', () => {
  const contract = resolveChordKbContract({ symbol: 'Cm6(9)/Eb', rootPc: 0, intervals: [0,3,7,9,14],
    category: 'diatonic', functionLabel: '' }, 0, true);
  assert.equal(contract.canonicalChordType, 'm6/9');
  assert.equal(contract.color, 0x20);
});

test('the host applies the AFE clock once to phrases and preserves stop time and dry gestures', () => {
  assert.equal(arrangementContract('jazz_bossa').swingRatio, 0.62);
  assert.equal(arrangementContract('jazz_bossa').grid, 'eighth');
  let dry = 0, passing = 0, early = 0, pianoFills = 0, jz03Songs = 0;
  for (let seed = 1; seed <= 200; ++seed) {
    const p = song(seed), cfg = p.config;
    const clock = arrangementContract(cfg.groove, cfg.drumKitVariant);
    if (cfg.groove === 'jazz_bossa' && p.compPatterns?.includes('JZ-03')) {
      ++jz03Songs;
      const jzChords = new Set(p.chords.filter(c => c.afePatterns?.includes('JZ-03')).map(c => c.id));
      for (const n of p.notes) {
        if (!jzChords.has(n.chordId) || n.articulation === 'passing' || n.gridTick === undefined) continue;
        assert.equal(n.gridTick % 240, 0, `JZ-03 note at seed ${seed} tick ${n.gridTick} must sit on 8th swing grid`);
      }
    }
    const chords = new Map(p.chords.map(c => [c.id, c]));
    for (const n of p.notes) {
      if ((n.compFlags ?? 0) & (COMP_GRACE | COMP_RELEASE)) {
        ++dry;
        assert.ok(p.pedals.every(e => e.endBeat <= n.startBeat ||
          e.startBeat + 1e-7 >= n.startBeat + n.durationBeats), 'dry gesture under CC64 #' + seed);
      }
      if (n.articulation !== 'passing') continue;
      ++passing;
      const grid = n.gridTick! / MIDI_PPQN;
      const on = warpBeatByGrooveContract(grid, 'HARMONY', clock, false, cfg.tempoBpm);
      assert.equal(Math.round(n.startBeat*MIDI_PPQN), Math.round(on*MIDI_PPQN));
      const kb = resolveChordKbContract(chords.get(n.chordId)!, cfg.keyRootPc, !!cfg.songMinor);
      assert.ok(kb.chordScaleMask & (1 << (n.midi%12)));
    }
    for (const c of p.chords) {
      if (c.timing!.gridStart >= c.timing!.scoreStart) continue;
      ++early;
      assert.ok(p.notes.some(n => n.chordId === c.id && Math.abs(n.startBeat - c.beatStart) < 0.08),
        'unvoiced anticipation at seed ' + seed + ' bar ' + c.bar);
    }
    assertAfeFillRoles(p);
    if (cfg.groove.startsWith('pianosong')) pianoFills += p.fillBars.length;
  }
  assert.ok(dry && passing && early && pianoFills && jz03Songs);
});

test('Piano Song reserves both AFE fill sizes for the keyboard', () => {
  for (const groove of ['pianosong', 'pianosong_cinematic'] as const) {
    for (const drumKitVariant of [0, 1] as const) {
      const clock = arrangementContract(groove, drumKitVariant);
      assert.equal(clock.fillArchetype, 'FILL_PIANO_NEGATIVE_SPACE');
      assert.equal(clock.compFillAction, 'solo_piano_turnaround');
      for (const textureComplexity of ['simple', 'complex'] as const) {
        const p = generateProgression({ ...resolveSeedToConfig(4), groove, drumKitVariant, textureComplexity,
          songAssembly: 'single', template: '4536251', bassMode: 'on', padEnabled: true });
        assert.deepEqual(p.fillBars, textureComplexity === 'simple' ? [8] : [4, 8]);
        assertAfeFillRoles(p);
      }
    }
  }
});

test('small fills allow a held Pop grip without a new beat-four attack or a passing line', () => {
  const p = generateProgression({ ...resolveSeedToConfig(2), textureComplexity: 'complex' });
  const bar = 40;
  assert.ok(p.fillBars.includes(bar));
  assert.equal(p.chords.find(c => c.bar === bar)?.directive?.fill, 1);
  const tail = p.notes.filter(n => n.gridTick! >= (bar - 1) * 1920 && n.gridTick! < bar * 1920);
  assert.ok(tail.some(n => n.startBeat + n.durationBeats > bar * 4 - 1));
  assert.ok(tail.every(n => n.articulation !== 'passing'));
  assertAfeFillRoles(p);
  const locked = generateProgression({ ...p.config, autoSectionArrangement: false, afePattern: 1060 });
  assert.deepEqual(locked.compPatterns, ['PT-06A']);
  assertAfeFillRoles(locked);
});

test('the exported channel stream has monophonic bass, valid gates and hardware controllers', () => {
  for (const seed of [1,2,4,8,16,51,60,114,485,241338]) {
    const { events } = compileMidiScore(song(seed));
    const active = new Set<number>();
    let bass = 0;
    for (const { data: [status, key] } of events) {
      if (status === 255) continue;
      const channel = status & 15, op = status & 240, id = channel * 128 + key;
      assert.notEqual(channel, 0);
      if (op === 0x90) {
        if (channel === 3) assert.equal(++bass, 1);
        assert.ok(!active.has(id));
        active.add(id);
      } else if (op === 0x80) {
        if (channel === 3) --bass;
        assert.ok(active.delete(id));
      } else if (op === 0xb0) {
        assert.ok([7,11,64,72,74,91,93].includes(key) || channel === 9 && [6,98,99].includes(key));
      } else assert.equal(op, 0xc0);
    }
    assert.equal(active.size, 0);
  }
});

test('Web playback follows the SMF tempo map and restores open keys on seek', () => {
  const p = song(1);
  const t = performanceTimeline(p);
  const { events } = compileMidiScore(p);
  let tick = 0, micros = 0, elapsed = 0;
  for (const e of events) {
    if (e.data[0] !== 255 || e.data[1] !== 81) continue;
    elapsed += (e.tick-tick)*micros;
    tick = e.tick;
    micros = e.data[3]*65536 + e.data[4]*256 + e.data[5];
  }
  const seconds = (elapsed + (t.beats*MIDI_PPQN-tick)*micros)/MIDI_PPQN/1e6;
  assert.ok(Math.abs(t.duration - seconds) < 1e-8);
  assert.ok(t.duration > t.beats*60/p.config.tempoBpm);
  for (const beat of [0, 32, 128, 130, 132, 135.9, t.beats]) {
    assert.ok(Math.abs(t.beatAtSeconds(t.secondsAtBeat(beat))-beat) < 1e-8);
  }
  const held = t.seek(132).restore.filter(d => d[0] === 0x92);
  assert.equal(held.length, 4);
  assert.ok(!t.seek(128).restore.some(d => d[0] === 0x92));
  assert.ok(!t.seek(136).restore.some(d => d[0] === 0x92));
});

// In the solo opener the second 63 releases at tick 456. The 59 has been
// played again at 483 and remains held until 690. Pedal lift is at 1654.
const seekUnderPedal = () => performanceTimeline(song(5, {
  afePattern: 1085,
  templateA: 'jazz_8_minor_line_cliche', templateB: 'pop_8_minor_prechorus_bridge',
  templateC: 'acg_piano_minor_harmonic_cadence_4',
}));
const seekBeat = 600 / MIDI_PPQN;

test('seeking under CC64 distinguishes released fingers from held keys and honors the lift', () => {
  const t = seekUnderPedal();
  const cursor = t.seek(seekBeat);
  assert.deepEqual(cursor.restore.filter(d => d[0] === 0x92),
    [[0x92, 37, 56], [0x92, 52, 57], [0x92, 59, 57]]);
  assert.deepEqual(cursor.sustained, [[0x92, 63, 53]]);
  assert.deepEqual(t.seek(1653 / MIDI_PPQN).sustained,
    [[0x92, 37, 56], [0x92, 52, 57], [0x92, 63, 53]]);
  assert.deepEqual(t.seek(1654 / MIDI_PPQN).sustained, []);
  assert.deepEqual(t.seek(1655 / MIDI_PPQN).sustained, []);
  assert.deepEqual(t.seek(0).sustained, []);
});

test('Web seek restores pedal and released notes in time order before held notes', () => {
  const sent: { data: number[]; time: number }[] = [];
  const engine = Object.assign(Object.create(Object.getPrototypeOf(pianoAudio)), {
    timeline: seekUnderPedal(), ctx: { currentTime: 2 }, synth: {},
    dispatch(data: number[], time: number) { sent.push({ data, time }); },
  });
  engine.beginAt(seekBeat);
  assert.ok(sent.every((event, i) => !i || sent[i-1].time <= event.time));
  const piano = sent.filter(({ data: [s, key, v] }) =>
    (s === 0xb2 && key === 64 && v >= 64) || s === 0x92 || s === 0x82);
  assert.deepEqual(piano.map(e => e.data), [
    [0xb2, 64, 108], [0x92, 63, 53], [0x82, 63, 0],
    [0x92, 37, 56], [0x92, 52, 57], [0x92, 59, 57],
  ]);
  const [, attack, release, ...held] = piano;
  assert.ok(release.time - attack.time >= 0.005);
  assert.ok(held.every(e => e.time - release.time >= 0.005));
});

test('live preview sends every message to the keyboard and leaves the playing Comp channel alone', () => {
  const calls: string[] = [];
  const record = (op: string) => (channel: number) => calls.push(op + '/' + channel);
  const ctx = { currentTime: 2, state: 'running' };
  const engine = Object.assign(Reflect.construct(pianoAudio.constructor, []), {
    isPlaying: true, timerId: 1, progression: song(5), ctx, gmStatus: 'ready',
    synth: { programChange: record('program'), controllerChange: record('cc'),
      noteOn: record('on'), noteOff: record('off') },
  });
  engine.auditionNotes([{ id: 'key', chordId: '', midi: 59, hand: 'RH',
    startBeat: 0, durationBeats: 0.6, velocity: 80 }], 84);
  assert.ok(!calls.includes('off/0'));
  ctx.currentTime += 0.43;
  engine.schedulerTick();
  assert.ok(calls.every(call => call.endsWith('/0')));
  assert.deepEqual([...new Set(calls)], ['program/0', 'cc/0', 'on/0', 'off/0']);
});
