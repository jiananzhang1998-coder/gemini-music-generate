import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { arrangementChecksum } from './arrangementChecksum';
import { bassApproachAvoidMask, generateBassScore, generateBassTrack } from './bassPadEngine';
import {
  BASS_FILL_ORDER,
  bassFillStrokes,
  bassPattern,
  GROOVE_BASS_FILLS,
  GROOVE_BASS_PATTERNS,
  kickBassPattern,
  resolveBassPatternIndex,
} from './bassPattern';
import { GROOVE_MODES } from './corpus100';
import { GNU_C17_HEADER_CODE } from './gnuC17Source';
import { createArrangementPlan, generateArrangementScore, performArrangement, warpBeatByGrooveContract } from './harmonyEngine';
import { afeAbsoluteChordScale } from './kb/afeKb';
import { exportProgressionToMidiBytes } from './midiExport';
import { resolveSeedToConfig } from './seedFunnel';
import { BASS_INTENTS, type GrooveModeId } from './types';
import { bassLandings } from '../../scripts/bass-landing';
import { midiTracks } from '../../tests/readMidi';

test('L3 Bass V2 defines 25 curated patterns across all 10 grooves and 6 turnaround fills', () => {
  const expectedCounts: Record<GrooveModeId, number> = {
    boombap: 2,
    lofi_halftime: 2,
    jazz: 3,
    jazz_bossa: 2,
    rnb: 3,
    rnb_halftime: 2,
    pop: 4,
    pop_16th_ballad: 3,
    pianosong: 2,
    pianosong_cinematic: 2,
  };
  let total = 0;
  for (const g of GROOVE_MODES) {
    const pool = GROOVE_BASS_PATTERNS[g];
    assert.equal(pool.length, expectedCounts[g], g);
    total += pool.length;
    const seen = new Set<number>();
    for (let s = 1; s <= 80; s++) seen.add(resolveBassPatternIndex(g, (s ^ 0x42415353) >>> 0));
    assert.equal(seen.size, pool.length, `${g} did not reach every Bass pattern index`);
    // Each pattern in a groove has a distinct 4-beat recipe (or distinct kick-locked recipe for kick_lock grooves)
    const sigs = new Set<string>();
    for (const meta of pool) {
      const rows = meta.kickLocked
        ? kickBassPattern(g, 0, 0, false, meta.index)
        : bassPattern(g, 4, meta.index);
      sigs.add(rows.map(r => `${r.beat}:${r.degree}`).join(','));
    }
    if (g !== 'jazz') {
      assert.equal(sigs.size, pool.length, `${g} Bass patterns should be distinct`);
    }
  }
  assert.equal(total, 25);
  assert.equal(BASS_FILL_ORDER.length, 6);
  for (const fid of BASS_FILL_ORDER) {
    for (const jq of [false, true]) {
      const strokes = bassFillStrokes(fid, jq);
      assert.ok(strokes.length >= 2, `${fid} must have >= 2 strokes`);
      const last = strokes[strokes.length - 1];
      assert.ok(last.degree === 'approach' || last.degree === 'chromatic', `${fid} must end on approach/chromatic`);
      for (let i = 0; i < strokes.length - 1; i++) {
        assert.notEqual(strokes[i].degree, 'approach', `${fid} non-final stroke must not be approach`);
        assert.notEqual(strokes[i].degree, 'chromatic', `${fid} non-final stroke must not be chromatic`);
      }
    }
  }
  const allReferencedFills = new Set(GROOVE_MODES.flatMap(g => GROOVE_BASS_FILLS[g]));
  assert.equal(allReferencedFills.size, 6);
});

test('Pop Bass V2 produces genuine non-root idioms (City-Pop octave, 1-3-5-6 melodic, syncopated pocket)', () => {
  const byPattern = new Map<number, { seeds: number; octaveHits: number; melodic3PcBars: number; offbeat15: number }>();
  for (let s = 1; s <= 120; s++) {
    const base = resolveSeedToConfig(s);
    const cfg = { ...base, groove: 'pop' as const, textureComplexity: 'complex' as const, bassMode: 'on' as const };
    const plan = createArrangementPlan(cfg);
    const score = generateArrangementScore(plan);
    const pidx = score.bassScore.bassPatternIndex;
    const st = byPattern.get(pidx) ?? { seeds: 0, octaveHits: 0, melodic3PcBars: 0, offbeat15: 0 };
    st.seeds++;
    for (const ch of plan.slots.map(x => x.harmony)) {
      const notes = score.bassScore.bassNotes.filter(n => n.chordId === ch.id);
      if (!notes.length) continue;
      const rootMidi = notes[0].midi;
      if (notes.some(n => n.midi === rootMidi + 12)) st.octaveHits++;
      if (new Set(notes.map(n => n.midi % 12)).size >= 3) st.melodic3PcBars++;
      if (notes.some(n => Math.abs((n.startBeat % 4) - 1.5) < 1e-4 && n.midi !== rootMidi)) st.offbeat15++;
    }
    byPattern.set(pidx, st);
  }
  assert.equal(byPattern.size, 4, 'all 4 Pop patterns (PP-0..PP-3) must be reached');
  assert.ok((byPattern.get(1)?.octaveHits ?? 0) > 20, 'PP-1 City-Pop should produce octave leaps');
  assert.ok((byPattern.get(2)?.melodic3PcBars ?? 0) > 40, 'PP-2 Melodic should produce 3+ pitch-class bars');
  assert.ok((byPattern.get(3)?.offbeat15 ?? 0) > 20, 'PP-3 Syncopated should hit 2& fifth/octave answers');
});

test('Jazz Bass V2 exercises all 3 walking styles and syncopated two-feel without repeated answers or broken landings', () => {
  const seenJazz = new Set<number>();
  let skipBeats2And = 0;
  let twoFeelHits = 0;
  for (let s = 1; s <= 120; s++) {
    const cfg = { ...resolveSeedToConfig(s), groove: 'jazz' as const, textureComplexity: 'complex' as const, bassMode: 'on' as const };
    const plan = createArrangementPlan(cfg);
    const score = generateArrangementScore(plan);
    const song = performArrangement(score);
    seenJazz.add(score.bassScore.bassPatternIndex);
    const landings = bassLandings(song);
    for (const n of song.bassNotes) {
      if (n.targetSlot !== undefined) {
        assert.notEqual(landings.get(n.id)?.state, 'interrupted', `Jazz #${s} interrupted landing`);
      }
    }
    for (const ch of song.chords) {
      if ((ch.timing?.scoreDuration ?? ch.durationBeats) < 4 || ch.bassPc !== ch.rootPc) continue;
      if (ch.directive?.drum !== 'groove' && ch.directive?.drum !== 'drive') continue;
      const w = score.bassScore.bassNotes.filter(n => n.chordId === ch.id);
      if (w.some(n => n.ghost && n.startBeat % 4 === 1.5)) skipBeats2And++;
      for (let k = 1; k < w.length; k++) {
        assert.notEqual(w[k].midi, w[k - 1].midi, `Jazz #${s} bar ${ch.bar} consecutive duplicate pitch`);
        if (w[k - 1].ghost && k >= 2) {
          assert.notEqual(w[k].midi, w[k - 2].midi, `Jazz #${s} bar ${ch.bar} ghost masks a repeated quarter`);
        }
      }
    }
  }
  assert.equal(seenJazz.size, 3, 'all 3 Jazz walking styles (JZ-0..JZ-2) must fire');
  assert.ok(skipBeats2And > 10, 'JZ-2 Ray Brown 2& skip-beat must fire');

  for (let s = 1; s <= 60; s++) {
    const cfg = { ...resolveSeedToConfig(s), groove: 'jazz_bossa' as const, textureComplexity: 'complex' as const, bassMode: 'on' as const };
    const score = generateArrangementScore(createArrangementPlan(cfg));
    if (score.bassScore.bassPatternIndex !== 1) continue;
    const notes = score.bassScore.bassNotes;
    let syncopated = false;
    for (const [i, n] of notes.entries()) {
      const next = notes[i + 1];
      if (n.startBeat % 4 !== 1.5 || next?.chordId !== n.chordId || next.startBeat !== n.startBeat + 0.5) continue;
      assert.notEqual(n.midi, next.midi, `JB-1 #${s} 2& doubles beat 3 at ${next.startBeat}`);
      syncopated = true;
    }
    if (syncopated) twoFeelHits++;
  }
  assert.ok(twoFeelHits > 10, 'JB-1 two-feel 2& syncopation must fire');
});

function writtenBass(seed: number) {
  const plan = createArrangementPlan(resolveSeedToConfig(seed));
  const { bassScore } = generateArrangementScore(plan);
  const bar = (b: number) => bassScore.bassNotes.filter(n => Math.floor(n.startBeat / 4) + 1 === b);
  return { plan, bar };
}

test('L3 only shortens sustained bass for actual entries and preserves a held bridge across a kick', () => {
  const lofi = writtenBass(27);
  const answer = lofi.bar(5).find(n => n.startBeat === 17.5)!;
  assert.ok(answer.lockKick);
  assert.ok(answer.gate >= 1.9375, 'a skipped beat-4 octave must not cut the 2& answer');
  const bridge = writtenBass(119);
  const grid = bridge.plan.bars[7].kickGrid;
  assert.ok(grid.anchors & grid.pulse & (1 << 10));
  const covering = bridge.bar(8).filter(n => n.startBeat <= 30.5 && n.startBeat + n.durationBeats > 30.5);
  assert.deepEqual(covering.map(n => n.startBeat), [30], 'sustain through 3& without re-attacking');
});

test('L3 keeps the two-feel, City-Pop and ballad attacks clear of redundant offbeats', () => {
  const jazz = writtenBass(13);
  for (const b of [5, 6, 7]) {
    const notes = jazz.bar(b);
    const thirdBeat = notes.find(n => n.startBeat % 4 === 2);
    assert.ok(thirdBeat, 'retain beat 3 in two-feel');
    const answer = notes.find(n => n.startBeat % 4 === 1.5);
    if (answer) assert.notEqual(answer.midi, thirdBeat.midi);
    else assert.ok(notes[0].gate >= 1.8, 'carry beat 1 toward beat 3');
  }
  const pop = writtenBass(82);
  for (const b of [9, 10, 11]) {
    const notes = pop.bar(b);
    assert.ok(notes.some(n => n.startBeat % 4 === 1.5), 'keep the 2& accent');
    assert.ok(!notes.some(n => n.startBeat % 2 === 0.5), 'leave 1& and 3& open');
    assert.ok(notes.filter(n => Math.abs(n.midi - notes[0].midi) === 12).length <= 1);
  }
  const ballad = writtenBass(48);
  for (const b of [13, 14, 15]) {
    const notes = ballad.bar(b);
    assert.ok(notes.some(n => n.startBeat % 4 === 1.5 && n.lockKick));
    assert.ok(!notes.some(n => n.startBeat % 4 === 1), 'do not double the 2& kick on beat 2');
  }
});

test('Jazz respects a quiet taper and a single-template loop targets the actual first octave', () => {
  const jazz = writtenBass(51);
  const notes = jazz.bar(36);
  assert.equal(jazz.plan.bars[35].allowBassApproach, false);
  assert.deepEqual(notes.map(n => n.startBeat % 4), [0, 1, 2, 3]);
  assert.ok(notes.every(n => n.targetSlot === undefined && !n.ghost));
  const chord = jazz.plan.slots.find(sl => sl.harmony.id === notes[3].chordId)!.harmony;
  assert.ok(chord.intervals.some(iv => (chord.rootPc + iv) % 12 === notes[3].midi % 12));

  const plan = createArrangementPlan({ ...resolveSeedToConfig(951), template: 'rhythm_changes_a', keyRootPc: 9,
    textureComplexity: 'complex', bassMode: 'on', songAssembly: 'single', harmonyLayer: 'core' });
  const song = performArrangement(generateArrangementScore(plan));
  const last = song.bassNotes.at(-1)!;
  assert.equal(last.targetSlot, 0);
  assert.equal(last.targetMidi, song.bassNotes[0].midi);
  assert.equal(bassLandings(song).get(last.id)?.state, 'landed');
});

test('L3 writes complete bass fills at section-relative phrase ends and yields to early chord changes', () => {
  const played = new Set<string>();
  let offsetPhrase = false;
  for (const seed of [2, 6, 7, 8, 13, 40, 41, 51]) {
    const plan = createArrangementPlan({ ...resolveSeedToConfig(seed),
      textureComplexity: 'complex', bassMode: 'on', drumFillEnabled: false });
    const score = generateArrangementScore(plan);
    for (const b of plan.bars) {
      const notes = score.bassScore.bassNotes.filter(n => n.fillId && Math.floor(n.startBeat / 4) + 1 === b.bar);
      if (!notes.length) continue;
      const fill = notes[0].fillId!;
      const where = `#${seed} bar ${b.bar} ${fill}`;
      assert.equal((b.barInSection + 1) % 4, 0, where);
      assert.ok(b.allowBassApproach, where);
      const recipe = bassFillStrokes(fill, plan.config.groove === 'jazz');
      assert.deepEqual(notes.map(n => n.startBeat % 4), recipe.map(r => r.beat), where);
      assert.ok(notes.at(-1)!.targetSlot !== undefined, where);
      if (b.bar % 4) offsetPhrase = true;
      played.add(fill);
    }
  }
  assert.ok(offsetPhrase, 'include a section after a two-bar intro');
  assert.deepEqual([...played].sort(), [...BASS_FILL_ORDER].sort());
});

test('Bass V2 honors SAM5504 hardware gates, avoid safety, register ceilings and streaming block invariance', () => {
  for (let s = 1; s <= 100; s++) {
    const cfg = { ...resolveSeedToConfig(s), textureComplexity: 'complex' as const, bassMode: 'on' as const };
    const plan = createArrangementPlan(cfg);
    const score = generateArrangementScore(plan);
    const song = performArrangement(score);
    const msPerBeat = 60000 / cfg.tempoBpm;
    const landings = bassLandings(song);
    const chordById = new Map(plan.slots.map(sl => [sl.harmony.id, sl]));

    // Streaming block invariance (width=2 === width=4)
    const chords = plan.slots.map(({ harmony, timing }) => ({ ...harmony, timing }));
    const opts = {
      plan, chords, groove: cfg.groove, drumVariant: cfg.drumKitVariant ?? 0,
      drumsEnabled: cfg.drumsEnabled, bassMode: 'on' as const, keyRootPc: cfg.keyRootPc,
      isMinor: plan.minor, seed: (cfg.seed >>> 0) ^ 0x42415353,
      fillBarsSet: new Set(plan.bars.filter(b => b.fill).map(b => b.bar)),
      simpleTexture: false,
    };
    assert.deepEqual(generateBassScore(opts, 2), generateBassScore(opts, 4), `#${s} block invariance`);
    const standalone = generateBassTrack({ ...opts, tempoBpm: cfg.tempoBpm, warpBeat: warpBeatByGrooveContract });
    assert.deepEqual(standalone.bassNotes, song.bassNotes, `#${s} standalone and ensemble gates`);

    for (const n of song.bassNotes) {
      const slot = chordById.get(n.chordId)!;
      const ch = slot.harmony;
      const maxMidi = cfg.groove === 'jazz' ? 55 : 47;
      assert.ok(n.midi >= 33 && n.midi <= maxMidi, `#${s} ${cfg.groove} MIDI ${n.midi} > ${maxMidi}`);
      assert.ok(n.velocity >= 40, `#${s} velocity ${n.velocity} < 40`);
      assert.ok(n.durationBeats * msPerBeat >= 65, `#${s} gate ${(n.durationBeats * msPerBeat).toFixed(1)}ms < 65ms`);
      const landing = landings.get(n.id);
      if (n.targetSlot !== undefined) {
        assert.notEqual(landing?.state, 'interrupted', `#${s} interrupted landing`);
        assert.notEqual(landing?.state, 'changed', `#${s} changed landing`);
      }
      const sounding = landing?.state === 'rest' ? landing.handoff : landing?.actual;
      const isChromLead = !!sounding && sounding.midi === n.targetMidi && Math.abs(n.midi - sounding.midi) === 1;
      const bit = 1 << (((n.midi % 12) + 12) % 12);
      if (!isChromLead) {
        assert.ok(afeAbsoluteChordScale(ch) & bit, `#${s} ${ch.symbol} non-chromatic out of scale ${n.midi}`);
        assert.equal((slot.avoidMask & ~(1 << ch.bassPc)) & bit, 0, `#${s} ${ch.symbol} hit H44 avoid ${n.midi}`);
        if (n.intent !== 'anchor' && n.intent !== 'walk') {
          assert.equal(bassApproachAvoidMask(ch.rootPc, ch.bassPc, ch.intervals) & bit, 0, `#${s} ${ch.symbol} hit bass avoid`);
        }
      }
    }

    // SMF Ch3 strict monophony check
    if (s <= 40) {
      const [track] = midiTracks(exportProgressionToMidiBytes(song, 0));
      let active = 0;
      for (const m of track.messages) {
        if ((m.status & 15) !== 3) continue;
        const op = m.status >> 4;
        if (op === 9 && (m.value ?? 0) > 0) {
          assert.equal(++active, 1, `#${s} Ch3 monophonic overlap at tick ${m.tick}`);
        } else if (op === 8 || (op === 9 && (m.value ?? 0) === 0)) {
          active--;
        }
      }
      assert.equal(active, 0);
    }
  }
});

test('Bass V2 matches GNU C17 bit-for-bit across all 10 grooves and every pattern variant', { timeout: 30000 }, () => {
  const temp = mkdtempSync(join(tmpdir(), 'bass-v2-c17-'));
  const bin = join(temp, 'bass_v2_check');
  try {
    writeFileSync(join(temp, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    const fixture = new URL('../../tests/c17_audit.c', import.meta.url).pathname;
    execFileSync('cc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', '-I', temp, fixture, '-lm', '-o', bin]);
    // A two-beat bridge ends at the same local offset as the optional JB-1 third.
    // Its required lead-in is not a syncopation even with the drum fills switched off.
    const bridge = generateArrangementScore(createArrangementPlan({
      ...resolveSeedToConfig(46), textureComplexity: 'complex', drumFillEnabled: false,
    }));
    assert.equal(bridge.bassScore.bassNotes.find(n => n.startBeat === 15.5)?.intent, 'approach');
    const nativeBridge = execFileSync(bin, ['46', '46', '0', '0', '0', '1'], { encoding: 'utf8' });
    assert.equal(nativeBridge.split(' ')[1], arrangementChecksum(performArrangement(bridge)).toString(16).padStart(8, '0'));
    const count = 156;
    const patterns = GROOVE_MODES.flatMap(g => GROOVE_BASS_PATTERNS[g].map(m => m.code));
    for (const tier of ['complex', 'simple'] as const) {
      // Force Bass on in both engines so PianoSong is audible too.
      const sounded = new Set<string>();
      const lines = execFileSync(bin, ['1', String(count), tier === 'simple' ? '1' : '0', '0', '0', '0', '1'],
        { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trim().split('\n');
      assert.equal(lines.length, count);
      for (let seed = 1; seed <= count; seed++) {
        const cfg = { ...resolveSeedToConfig(seed), textureComplexity: tier, bassMode: 'on' as const };
        const score = generateArrangementScore(createArrangementPlan(cfg));
        const p = performArrangement(score);
        if (score.plan.slots.some(sl => sl.bass && !sl.bassSparse && sl.timing.scoreDuration === 4 &&
            sl.harmony.directive?.drum !== 'stripped' && (sl.harmony.sectionEnergy ?? 0) >= 0.68 &&
            p.bassNotes.some(n => n.chordId === sl.harmony.id))) {
          sounded.add(score.bassScore.bassPatternCode);
        }
        const [id, hash, , , intents] = lines[seed - 1].split(' ');
        assert.equal(Number(id), seed);
        assert.equal(intents, 'B' + p.bassNotes.map(n =>
          [BASS_INTENTS.indexOf(n.intent), n.targetSlot ?? 0, n.targetMidi ?? 0].join(':') + ',').join(''), `${tier} #${seed} intents`);
        assert.equal(hash, arrangementChecksum(p).toString(16).padStart(8, '0'), `${tier} #${seed} hash`);
      }
      assert.deepEqual([...sounded].sort(), [...patterns].sort(), `${tier} audible Bass recipes`);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
