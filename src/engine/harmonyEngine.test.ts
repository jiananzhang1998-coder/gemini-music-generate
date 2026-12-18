import { afeAbsoluteChordScale, afeRotateMask12, afeScaleMaskByName } from './kb/afeKb';
import { BorrowScope } from './types';
import { midiTracks } from '../../tests/readMidi';
import { assertBassRegister } from '../../tests/assertBassRegister';
import { buildHarmonyLabProgression, HARMONY_LAB_EXAMPLES, HARMONY_LAB_TECHNIQUES } from './harmonyLabCatalog';
import { FORM_IDS, INTRO_IDS, OUTRO_IDS, STYLES } from './sectionArrangement';
import { H44_IDS, H44_GROOVE, h44Score, isH44Template } from './h44Catalog';
import { arrangementChecksum } from './arrangementChecksum';
import { generateDrumScore } from './corpus100';
import { COMP_GRACE, DRUM_GM_NOTE, MIDI_PPQN } from './midiNotes';
import { bassApproachAvoidMask, generateBassTrack, resolveSafeBassApproach } from './bassPadEngine';
import { articulateComp } from './compContinuity';
import { afePatterns } from './afeComp';
import { isMinorTemplate, SONG_FORM_IDS, SONG_FORMS } from './songForms';
import {
  findSeedMatching,
  findSeedWithRelaxation,
  getGrooveBpmRange,
  getUnifiedCompPool,
  getUnifiedDrumPool,
  inspectSeedFunnel,
  resolveSeedToConfig,
  STYLE_BPM_RANGE,
  STYLE_PAD_PCT,
} from './styleRoller';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AFE_DRUM_KITS,
  analyzeTemplateCleanZones,
  buildBaseBlueprints,
  buildSongPalette,
  CHORD_QUALITY_REGISTRY,
  classifyTemplateHarmonyTier,
  createArrangementPlan,
  DEFAULT_AUDITION_BY_GROOVE,
  ESP32_CLOCK_PPQN,
  ESP32_TICKS_PER_BAR,
  generateProgression,
  getChordPreviewNotes,
  getGrooveDrumKit,
  getTemplatePurityTier,
  GROOVE_MODE_META,
  GROOVE_MODES,
  GROOVE_STYLE_META,
  GROOVE_STYLE_ORDER,
  LOCKED_MODAL_INTERCHANGE_PROB,
  LOCKED_RHYTHMIC_DISPLACEMENT,
  LOCKED_SECONDARY_DOMINANT_PROB,
  midiToNoteName,
  resolveChordKbContract,
  resolveBpmAlignedPocketOffsets,
  resolveBpmAlignedSwingRatio,
  TEMPLATE_META,
  TEMPLATE_ORDER,
  templateCadenceEnd,
  templateHasStyle,
  templatePartRole,
  warpBeatByGrooveContract,
} from './harmonyEngine';
const AUDITION_TEXTURE_ORDER = ['groove_pulse', 'groove_comp', 'groove_flow'] as const;
import { buildGnuC17MainCode, GNU_C17_HEADER_CODE } from './gnuC17Source';
import { exportProgressionToMidiBytes } from './midiExport';
import {
  CLEAN_ZONE_ANCHOR,
  CLEAN_ZONE_BUFFER,
  CLEAN_ZONE_CLEAN,
  CLEAN_ZONE_FROZEN,
  GeneratorConfig,
  GrooveModeId,
  TemplateId,
} from './types';

function isDropRest(ch: import('./types').ChordEvent) {
  return ch.directive?.drum === 'drum_drop' && (ch.timing?.scoreStart ?? ch.beatStart) % 4 >= 2.85;
}

function makeConfig(overrides: Partial<GeneratorConfig> = {}): GeneratorConfig {
  const groove: GrooveModeId = overrides.groove ?? 'boombap';
  return {
    template: '4536251',
    groove,
    auditionTexture: overrides.auditionTexture ?? DEFAULT_AUDITION_BY_GROOVE[groove],
    keyRootPc: 0,
    tempoBpm: overrides.tempoBpm ?? GROOVE_MODE_META[groove].defaultBpm,
    secondaryDominantProb: 0,
    modalInterchangeProb: 0,
    rhythmicDisplacement: false,
    drumsEnabled: true,
    drumFillEnabled: true,
    bassMode: 'auto',
    seed: 42,
    ...overrides,
  };
}

function midiMessages(bytes: Uint8Array) { return midiTracks(bytes).flatMap(t => t.messages); }

test('each of the 102 C17 Comp scores is reachable from normal arranger options', () => {
  const used = new Set<string>();
  for (const groove of GROOVE_MODES) {
    for (const { id, code } of afePatterns(groove)) {
      for (const mode of ['full', 'narrow', 'quiet']) {
        const song = generateProgression(makeConfig({ template: '4536251', groove, afePattern: id,
          drumsEnabled: mode !== 'quiet', afeNarrow: mode === 'narrow' }));
        assert.ok(song.notes.length);
        if (mode === 'full') assert.ok(song.compPatterns?.includes(code), code);
        if (mode === 'narrow') assert.ok(song.notes.every(n => n.hand !== 'RH' || n.midi <= 60));
        song.compPatterns?.forEach(code => used.add(code));
      }
    }
  }
  assert.equal(used.size, 102);
  assert.equal([...used].filter(c => c.startsWith('AFE-')).length, 15);
});

test('SMF Type 1 preserves Type 0 channel messages, authored section cues and exact loop ends', () => {
  for (const drumsEnabled of [true, false]) {
    const song = generateProgression(makeConfig({ template: 'pop_8_ballad_arc', groove: 'pop_16th_ballad',
      drumsEnabled, bassMode: drumsEnabled ? 'on' : 'off' }));
    const smf = exportProgressionToMidiBytes(song, 1);
    const tracks = midiTracks(smf);
    assert.equal(new DataView(smf.buffer).getUint16(8), 1);
    assert.equal(new DataView(smf.buffer).getUint16(12), 480);
    const expectedTracks = song.activePadEnabled
      ? ['Conductor', 'Piano Comp', 'Bass', 'Pad / Strings', 'Drums']
      : ['Conductor', 'Piano Comp', 'Bass', 'Drums'];
    assert.deepEqual(tracks.map(t => t.meta.find(m => m.type === 3)?.text), expectedTracks);
    const all = midiMessages(exportProgressionToMidiBytes(song, 0));
    const expectedChannels = song.activePadEnabled ? [-1, 2, 3, 4, 9] : [-1, 2, 3, 9];
    for (const [index, channel] of expectedChannels.entries()) {
      assert.deepEqual(tracks[index].messages, all.filter(m => (m.status & 15) === channel));
      assert.deepEqual(tracks[index].meta.at(-1), { tick: song.totalBeats * 480, type: 47, text: '' });
    }
    assert.ok(all.every(m => [2, 3, 4, 9].includes(m.status & 15)));
    const sections = [1,2].map(n => 'A · '+TEMPLATE_META.pop_8_ballad_arc.title+' · 第'+n+'句');
    assert.deepEqual(tracks[0].meta.filter(m => m.type === 7).map(m => m.text), sections);
  }
});

test('the unified 20-kit drum book plays alternating bars and halftime fills leave beat four free of main snare', () => {
  const row = getGrooveDrumKit('rnb', 0);
  assert.deepEqual(row.stepHits.filter(h => h.piece === 'kick').map(h => h.step), [0,6,10]);
  assert.deepEqual(row.evenStepHits.filter(h => h.piece === 'kick').map(h => h.step), [0,3,10]);
  for (const g of ['lofi_halftime', 'rnb_halftime'] as const) {
    for (const v of [0,1] as const) {
      const soft = generateProgression(makeConfig({ groove: g, drumKitVariant: v }));
      assert.ok(!soft.drums.some(d => d.bar % 4 === 0 && d.beatInBar >= 3 && d.piece === 'snare'));
    }
  }
});

test('authored V2 slots retain sections and produce chromatic substitutions and syncopated cadence splits', () => {
  let syncopations = 0, substitutions = 0;
  for (const id of SONG_FORM_IDS) {
    const form = SONG_FORMS[id];
    for (const seed of [1, 2, 42, 99]) {
      const result = generateProgression(makeConfig({ template: id, groove: form.groove, seed,
        rhythmicDisplacement: true, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3 }));
      assert.equal(result.totalBeats, form.bars * 4);
      let index = 0, end: number = form.slots[0][4];
      for (const chord of result.chords) {
        const start = chord.timing?.scoreStart ?? chord.beatStart;
        while (start >= end) end += form.slots[++index][4];
        assert.equal(chord.cycleIndex, form.slots[index][5]);
        assert.equal(chord.cycleLabel, templatePartRole(id)+' · '+TEMPLATE_META[id].title +
          (form.bars > 4 ? ' · 第'+(Math.floor(start/16)+1)+'句' : ''));
        const lift = chord.sectionEnergy! - form.slots[index][6];
        assert.ok(lift >= 0 && lift <= 0.060001);
        if (chord.timing?.scoreDuration === 1.5) syncopations++;
        if (chord.roman === 'subV7') substitutions++;
      }
    }
  }
  assert.ok(syncopations > 0 && substitutions > 0);
});

test('all 105 vetted 4/8/12-bar templates preserve their written length and generate playable arrangements', () => {
  assert.equal(TEMPLATE_ORDER.length, 105);
  assert.equal(Object.keys(CHORD_QUALITY_REGISTRY).length, 38);

  for (const tpl of TEMPLATE_ORDER) {
    const meta = TEMPLATE_META[tpl];
    assert.ok(meta, `TEMPLATE_META must exist for ${tpl}`);
    const res = generateProgression(makeConfig({ template: tpl }));
    assert.equal(res.totalBeats, meta.bars * 4, `${tpl} totalBeats must equal ${meta.bars} * 4`);
    assert.equal(res.totalBars, meta.bars);
    assert.ok(res.chords.length >= 4, `${tpl} must emit >= 4 chords`);
    assert.ok(res.notes.length > 0, `${tpl} must emit piano notes`);
  }
});

test('H44 originals are distinct from the workbench and keep their harmony in every key', () => {
  const seen = new Map<string, string>();
  let slots = 0;
  assert.equal(H44_IDS.length, 41);
  for (const id of TEMPLATE_ORDER) {
    const written = buildBaseBlueprints(id);
    const signature = JSON.stringify(written.map(s => [s.relRoot, s.relBass, s.durationBeats,
      [...new Set(s.intervals.map(iv => iv % 12))].sort((a, b) => a - b)]));
    if (isH44Template(id)) {
      assert.ok(!seen.has(signature), id + ' duplicates ' + seen.get(signature));
      const original = h44Score(id);
      assert.equal(written.length, original.slots.length);
      slots += written.length;
      for (let key = 0; key < 12; key++) {
        const score = generateProgression(makeConfig({ template: id, groove: H44_GROOVE[original.style], keyRootPc: key,
          secondaryDominantProb: 1, modalInterchangeProb: 1, rhythmicDisplacement: true, seed: 17 + key }));
        let beat = 0;
        for (const [i, c] of score.chords.entries()) {
          const raw = original.slots[i];
          assert.deepEqual([c.roman, c.rootPc, c.bassPc, c.timing?.gridStart, c.timing?.scoreDuration, c.intervals],
            [raw.roman, (key + raw.rootOffset) % 12, id === 'acg_suspended_arrival_8' && raw.bassRole === 'pedal' ? key : raw.bassPedalPc ?? (key + written[i].relBass) % 12,
              beat, raw.beats ?? 4, written[i].intervals], id);
          beat += raw.beats ?? 4;
        }
        assert.equal(beat, original.lengthBars * 4);
      }
    }
    seen.set(signature, id);
  }
  assert.equal(slots, 307);
  assert.equal(buildBaseBlueprints('pop_minor_iv_sigh_8')[2].relRoot, 5, 'pop_minor_iv_sigh_8 preserves minor iv sigh on bar 3');
  assert.equal(buildBaseBlueprints('acg_suspended_arrival_8', 4)[0].relBass, 0, 'suspended arrival holds the transposed tonic');
});

test('C17 exposes distinct playable patterns across all ten grooves', () => {
  assert.equal(GROOVE_STYLE_ORDER.length, 5);
  assert.equal(GROOVE_MODES.length, 10);
  assert.equal(AFE_DRUM_KITS.length, 20);
  assert.deepEqual(AUDITION_TEXTURE_ORDER, ['groove_pulse', 'groove_comp', 'groove_flow']);

  for (const g of GROOVE_MODES) {
    assert.ok(GROOVE_MODE_META[g].defaultBpm >= 60 && GROOVE_MODE_META[g].defaultBpm <= 120);
    assert.ok(DEFAULT_AUDITION_BY_GROOVE[g], `Default audition texture missing for ${g}`);

    // Verify all 3 textures within each style produce distinct musical fingerprints
    const fingerprints = new Set<string>();
    for (const { id: afePattern, code } of afePatterns(g).slice(0, 3)) {
      const prog = generateProgression(makeConfig({ afePattern, template: '4536251', groove: g, seed: 42 }));
      assert.ok(prog.notes.length > 0 && prog.compPatterns?.includes(code));
      const fp = prog.notes
        .slice(0, 16)
        .map((n) => `${n.hand}:${Math.round(n.startBeat * 8)}:${n.midi}`)
        .join('|');
      fingerprints.add(fp);
    }
    assert.equal(fingerprints.size, 3, `${g} three regular C17 patterns must produce distinct fingerprints`);
  }
  const adopted = ['LF-03','LF-04','LF-05','LF-06','LF-07','JZ-03','RB-01','RB-02','PP-01','PP-02','PP-03','PS-01','PS-02','PS-03','PS-04','PS-05','PS-06'];
  const catalog = GROOVE_MODES.flatMap(groove => afePatterns(groove).map(p => ({ ...p, groove })));
  assert.equal(catalog.length, 62);
  for (const code of adopted) {
    const hits = catalog.filter(p => p.code === code);
    assert.equal(hits.length, 1, code);
    const { groove, id } = hits[0];
    const options = makeConfig({ groove, afePattern: id, drumFillEnabled: false, bassMode: 'on' });
    const current = generateProgression(options);
    assert.deepEqual(current.compPatterns, [code]);
  }
});

test('Unified AFE 2.0 GrooveContract Pocket Hierarchy differentiates all 5 styles', () => {
  // 1. Lo-Fi Boom Bap: Kick(0) === LH(0) < Bass(+0.004) < Snare(+0.008) < RH(+0.028), 8th swing 0.62
  const bb = GROOVE_MODE_META.boombap.contract;
  const bbLh = warpBeatByGrooveContract(1.0, 'LH', bb, true, 84);
  const bbRh = warpBeatByGrooveContract(1.0, 'RH', bb, true, 84);
  const bbBass = warpBeatByGrooveContract(1.0, 'BASS', bb, true, 84);
  const bbSnare = warpBeatByGrooveContract(1.0, 'DRUM_SNARE', bb, true, 84);
  assert.equal(bbLh, 1.0, 'AFE LH anchors on the swung grid');
  assert.ok(bbBass > 1.0 && bbSnare > bbBass && bbRh > bbSnare, 'Lo-Fi AFE pocket hierarchy: Kick/LH < Bass < Snare < RH');
  assert.ok(Math.abs(warpBeatByGrooveContract(0.5, 'DRUM_KICK', bb, false, 84) - 0.62) < 0.001);

  // 2. Jazz Swing: Ride/Bass on swung 8th grid (2/3), Snare(+0.005) & RH(+0.015) sit behind
  const jz = GROOVE_MODE_META.jazz.contract;
  const jzHat = warpBeatByGrooveContract(1.0, 'DRUM_HAT', jz, true, 112);
  const jzBass = warpBeatByGrooveContract(1.0, 'BASS', jz, true, 112);
  const jzLh = warpBeatByGrooveContract(1.0, 'LH', jz, true, 112);
  const jzRh = warpBeatByGrooveContract(1.0, 'RH', jz, true, 112);
  const jzSnare = warpBeatByGrooveContract(1.0, 'DRUM_SNARE', jz, true, 112);
  assert.equal(jzLh, 1.0);
  assert.equal(jzHat, 1.0);
  assert.equal(jzBass, 1.0);
  assert.ok(jzSnare > 1.0 && jzRh > jzSnare, 'Jazz Snare & RH sit behind the grid');
  const jzUpbeat = warpBeatByGrooveContract(0.5, 'DRUM_KICK', jz, false, 112);
  assert.ok(Math.abs(jzUpbeat - 2 / 3) < 0.002, `Jazz 8th upbeat must swing to 2/3 (got ${jzUpbeat})`);

  // 3. R&B 16th pocket swing keeps 8th upbeat at 0.50 while swinging 16th pairs
  const rnb = GROOVE_MODE_META.rnb.contract;
  const rnb8th = warpBeatByGrooveContract(0.5, 'DRUM_KICK', rnb, false, 78);
  const rnb16e = warpBeatByGrooveContract(0.25, 'DRUM_KICK', rnb, false, 78);
  assert.equal(rnb8th, 0.5, '16th-note pocket swing keeps 8th upbeat locked at 0.50');
  assert.ok(Math.abs(rnb16e - 0.29) < 0.002, `R&B 16th 'e' should swing to 0.29 (got ${rnb16e})`);

  // 4. Pop Straight-8 locks zero offset on LH/Bass, subtle 5ms-perceptible pocket on Snare (< RH)
  const pop = GROOVE_MODE_META.pop.contract;
  assert.equal(warpBeatByGrooveContract(1.0, 'LH', pop, true, 106), 1.0);
  assert.equal(warpBeatByGrooveContract(1.0, 'BASS', pop, true, 106), 1.0);
  const popSnare = warpBeatByGrooveContract(1.0, 'DRUM_SNARE', pop, true, 106);
  const popRh = warpBeatByGrooveContract(1.0, 'RH', pop, true, 106);
  assert.ok(popSnare > 1.0 && popRh > popSnare, 'Pop Snare sits subtly behind Kick/Bass and ahead of RH');

  // 5. BPM swing compression above 116 BPM prevents rushed trailing 16ths
  assert.ok(resolveBpmAlignedSwingRatio(rnb, 140) < rnb.swingRatio);
  const pocketSlow = resolveBpmAlignedPocketOffsets(bb, 60);
  assert.ok(pocketSlow.snareLaybackMs <= 18.01);
});

test('C17 COMP gives the solo pianist the bass and leaves room for a walking bassist', () => {
  // 2. End-to-end Jazz Bill Evans with Bass ON vs Bass OFF
  const evansBand = generateProgression(
    makeConfig({ template: '4536251', groove: 'jazz', auditionTexture: 'groove_comp', bassMode: 'on' })
  );
  assert.ok(evansBand.bassNotes.length >= 16, 'Jazz Walking Bass must play quarter-note walking line');
  assert.equal(
    evansBand.notes.filter((n) => n.hand === 'LH').length,
    0,
    'Bill Evans texture rests LH cleanly when Walking Bass is active'
  );
  const evansSolo = generateProgression(
    makeConfig({ template: '4536251', groove: 'jazz', auditionTexture: 'groove_comp', bassMode: 'off' })
  );
  assert.ok(
    evansSolo.notes.filter((n) => n.hand === 'LH').length > 0,
    'Bill Evans texture restores warm LH foundation when Bass is off'
  );

  // 3. Expressive continuous piano velocities (NO harsh 127 hammering!)
  for (const g of GROOVE_MODES) {
    const res = generateProgression(makeConfig({ template: 'canon', groove: g, seed: 202604 }));
    const maxVel = Math.max(...res.notes.map((n) => n.velocity));
    const minVel = Math.min(...res.notes.map((n) => n.velocity));
    const distinctVels = new Set(res.notes.map((n) => n.velocity));
    assert.ok(maxVel <= 102, `${g} Piano velocities must stay expressive (<=102, no 127 hammering), got ${maxVel}`);
    assert.ok(minVel >= 36, `${g} Piano velocities stay audible (>=36), got ${minVel}`);
    assert.ok(distinctVels.size >= 6, `${g} Piano dynamics must be continuous (>=6 distinct values, not 3-tier quantized)`);
  }
});

test('all 10 grooves keep written grips on chord tones and passing fingers in the local scale', () => {
  for (const g of GROOVE_MODES) {
    for (const tex of AUDITION_TEXTURE_ORDER) {
      for (const tpl of ['4536251', '1645', 'canon'] as const) {
        const prog = generateProgression(
          makeConfig({ template: tpl, groove: g, auditionTexture: tex, seed: 42 })
        );
        for (const ch of prog.chords) {
          const chPcs = new Set([
            ...ch.intervals.map((iv) => ((ch.rootPc + iv) % 12 + 12) % 12),
            ((ch.bassPc % 12) + 12) % 12,
          ]);
          const cNotes = prog.notes.filter((n) => n.chordId === ch.id);
          assert.ok(cNotes.length > 0, `${g}/${tex}/${tpl} ${ch.symbol} must emit notes`);
          for (const n of cNotes) {
            const pc = ((n.midi % 12) + 12) % 12;
            assert.ok(
              n.articulation === 'passing'
                ? !!(afeAbsoluteChordScale(ch) & (1 << pc))
                : chPcs.has(pc),
              `${g}/${tex}/${tpl} ${ch.symbol} emitted out-of-chord pitch ${midiToNoteName(n.midi)}`
            );
          }
        }
      }
    }
  }
});

test('Deterministic generation, locked 30% harmony policy, and isolated sub-seeds', () => {
  assert.equal(LOCKED_SECONDARY_DOMINANT_PROB, 0.3);
  assert.equal(LOCKED_MODAL_INTERCHANGE_PROB, 0.3);
  assert.equal(LOCKED_RHYTHMIC_DISPLACEMENT, true);

  const a = generateProgression(makeConfig({ template: '4536251', groove: 'rnb', seed: 1337 }));
  const b = generateProgression(makeConfig({ template: '4536251', groove: 'rnb', seed: 1337 }));
  assert.deepEqual(a.notes, b.notes);
  assert.deepEqual(a.bassNotes, b.bassNotes);
  assert.deepEqual(a.drums, b.drums);

  // Turning Drums OFF must not alter Bass notes on non-fill bars (isolated sub-seeds)
  const withDrums = generateProgression(makeConfig({ template: '4536251', groove: 'jazz', drumsEnabled: true, seed: 99 }));
  const noDrums = generateProgression(makeConfig({ template: '4536251', groove: 'jazz', drumsEnabled: false, seed: 99 }));
  assert.equal(withDrums.bassNotes[0].midi, noDrums.bassNotes[0].midi);

  // 100% secondary dominant & modal interchange inject non-diatonic chords
  const mutated = generateProgression(
    makeConfig({
      template: '4536251',
      secondaryDominantProb: 1,
      modalInterchangeProb: 1,
      rhythmicDisplacement: true,
      seed: 7,
    })
  );
  assert.ok(mutated.stats.secondaryDominantCount > 0 || mutated.stats.modalInterchangeCount > 0);
});

test('GrooveContract-locked Bass, Style-matched Piano/EP Programs, Pop Four-on-the-Floor, and Native GM128 Ch4 Pad SMF MIDI Export', () => {
  // 1. Style-specific Piano/EP Program Change assignments
  assert.equal(generateProgression(makeConfig({ groove: 'boombap' })).pianoProgram, 4);
  assert.equal(generateProgression(makeConfig({ groove: 'lofi_halftime' })).pianoProgram, 4);
  assert.equal(generateProgression(makeConfig({ groove: 'rnb' })).pianoProgram, 4);
  assert.equal(generateProgression(makeConfig({ groove: 'rnb_halftime' })).pianoProgram, 5);
  assert.equal(generateProgression(makeConfig({ groove: 'jazz' })).pianoProgram, 0);
  assert.equal(generateProgression(makeConfig({ groove: 'pop' })).pianoProgram, 0);
  assert.equal(generateProgression(makeConfig({ groove: 'pianosong' })).pianoProgram, 0);

  // 2. Cello (PC 42) and Strings/Sweep are decoupled from Bass; Ch3 Bass uses pure bass instruments (32/33/35/38)
  const pianoAuto = generateProgression(makeConfig({ template: 'canon', groove: 'pianosong' }));
  assert.equal(pianoAuto.bassNotes.length, 0);
  const pianoManual = generateProgression(makeConfig({ template: 'canon', groove: 'pianosong', bassMode: 'on' }));
  assert.ok(pianoManual.bassNotes.length > 0 && pianoManual.bassProgram === 32);

  const cinematic = generateProgression(makeConfig({ template: '4536251', songAssembly: 'compact', groove: 'pianosong_cinematic' }));
  assert.equal(cinematic.bassNotes.filter((b) => b.startBeat < 15.5).length, 0);
  assert.ok(cinematic.bassNotes.filter((b) => b.startBeat >= 15.5).length > 0 && cinematic.bassProgram === 33);

  // 3. Pop Variant B Verse Cross-Stick drives 2 kicks + 2 side-sticks + 4& open hat (PC 24)
  const popB = generateProgression(makeConfig({ template: '1645', groove: 'pop', drumKitVariant: 1 }));
  assert.equal(popB.drumProgram, 24);
  assert.equal(popB.drums.filter((d) => d.bar === 1 && d.piece === 'kick').length, 2);
  assert.equal(popB.drums.filter((d) => d.bar === 1 && d.piece === 'side_stick').length, 2);
  assert.equal(popB.drums.filter((d) => d.bar === 1 && d.piece === 'open_hat').length, 1);

  const rnbProg = generateProgression(makeConfig({ template: '4536251', groove: 'rnb' }));
  assert.equal(rnbProg.activePadEnabled, true);
  assert.ok(rnbProg.padNotes.length > 0);
  const messages = midiMessages(exportProgressionToMidiBytes(rnbProg));
  assert.deepEqual([...new Set(messages.map(m => m.status & 15))].sort(), [2, 3, 4, 9]);
  assert.ok(messages.some(m => m.status === 0xc2 && m.key === 4), 'COMP Rhodes program');
  assert.ok(messages.some(m => m.status === 0xc4 && m.key === rnbProg.padProgram), 'Ch4 native GM128 PAD program');
  assert.ok(!messages.some(m => m.status === 0xb4 && m.key === 64), 'Ch4 PAD must NEVER emit CC64 sustain pedal');
  assert.ok(!messages.some(m => (m.status & 0xf0) === 0xb0 && [10, 73].includes(m.key)));
  assert.ok(messages.some(m => m.status === 0xb2 && m.key === 93 && m.value === 28), 'R&B Rhodes CC93 stereo chorus');
  assert.ok(messages.every(m => (m.status & 0xf0) !== 0xb0 || [7,11,64,72,74,91,93].includes(m.key) ||
    (m.status === 0xb9 && [99,98,6].includes(m.key))));
  assert.ok(messages.some(m => m.status === 0x93));
  assert.ok(messages.some(m => m.status === 0x94));
  assert.ok(messages.some(m => m.status === 0xb3 && m.key === 91 && m.value === 0));
  assert.ok(messages.some(m => m.status === 0x99));

  // Verify explicit padEnabled=false yields pure 3-track [2, 3, 9] SMF export
  const rnbNoPad = generateProgression(makeConfig({ template: '4536251', groove: 'rnb', padEnabled: false }));
  assert.equal(rnbNoPad.activePadEnabled, false);
  const noPadMsgs = midiMessages(exportProgressionToMidiBytes(rnbNoPad));
  assert.deepEqual([...new Set(noPadMsgs.map(m => m.status & 15))].sort(), [2, 3, 9]);

  const preview = getChordPreviewNotes(rnbProg.chords[0]);
  assert.deepEqual(preview.map(n => n.midi), [...rnbProg.chords[0].lhNotes, ...rnbProg.chords[0].rhNotes]);
  assert.ok(preview.length >= 2);
  assert.equal(ESP32_CLOCK_PPQN, 96);
  assert.equal(ESP32_TICKS_PER_BAR, 384);
  assert.ok(getGrooveDrumKit('jazz', 0).code.startsWith('GK-'));
  assert.equal(AFE_DRUM_KITS.filter(k => k.groove === 'pop').length, 2);
  assert.ok(GROOVE_STYLE_META.jazz.label.length > 0);
});

test('Universal Zero-Overlap Hygiene across ALL 10 Grooves x 3 density settings for Piano and Bass', () => {
  const checkZeroOverlap = (
    label: string,
    items: Array<{ midi: number; startBeat: number; durationBeats: number }>
  ) => {
    const byPitch = new Map<number, Array<{ startBeat: number; durationBeats: number }>>();
    for (const n of items) {
      const list = byPitch.get(n.midi) ?? [];
      list.push(n);
      byPitch.set(n.midi, list);
    }
    for (const [midi, list] of byPitch.entries()) {
      list.sort((a, b) => a.startBeat - b.startBeat);
      for (let i = 0; i < list.length - 1; i++) {
        const end = list[i].startBeat + list[i].durationBeats;
        assert.ok(
          end <= list[i + 1].startBeat + 0.0005,
          `${label} same-pitch overlap on MIDI ${midi}: ${end} > ${list[i + 1].startBeat}`
        );
      }
    }
  };

  for (const g of GROOVE_MODES) {
    for (const tex of AUDITION_TEXTURE_ORDER) {
      const res = generateProgression(
        makeConfig({ template: 'canon', groove: g, auditionTexture: tex, bassMode: 'on', seed: 77 })
      );
      checkZeroOverlap(`${g}/${tex}/piano`, res.notes);
      checkZeroOverlap(`${g}/${tex}/bass`, res.bassNotes);
    }
  }
});

test('the harmony clock gives each groove a repeatable piano entrance and bass response', () => {
  const cases: Array<[GrooveModeId, number, number, number]> = [
    // Destination chord index, performed boundary (AFE 2.0 clock), bass entrance before instrument pocket.
    ['boombap', 1, 3.81, 4], ['jazz', 1, 3 + 2 / 3, 4], ['rnb', 1, 3.5, 4], ['jazz_bossa', 1, 3.62, 4],
    ['pop', 1, 4, 4], ['pop', 2, 7.5, 8], ['pianosong', 1, 4, 4],
  ];
  for (const [groove, index, boundary, bassBeat] of cases) {
    const config = makeConfig({
      template: 'canon', groove, seed: 202604, rhythmicDisplacement: true,
      ...(groove === 'boombap' ? { afePattern: 1003 } : {}),
    });
    const p = generateProgression(config);
    const chord = p.chords[index];
    assert.equal(chord.timing?.scoreStart, index * 4);
    assert.ok(Math.abs(chord.beatStart - boundary) < 0.001, `${groove} boundary ${chord.beatStart} != ${boundary}`);
    assert.equal(chord.timing?.bassGridStart, bassBeat);
    const piano = p.notes.find(n => n.chordId === chord.id)!;
    // The first sounding group must voice the planned anticipation, including PT-02A.
    assert.ok(Math.abs(piano.startBeat - boundary) < 0.05, groove);
    assert.ok(chord.intervals.some(iv => iv % 12 === (piano.midi - chord.rootPc) % 12) || piano.midi % 12 === chord.bassPc);
    const bass = p.bassNotes.find(n => n.chordId === chord.id);
    if (groove === 'pianosong') {
      assert.equal(bass, undefined);
    } else {
      assert.ok(bass && Math.abs(bass.startBeat - bassBeat) < 0.05);
      assert.equal(bass.midi % 12, chord.bassPc);
    }
    if (groove === 'jazz') {
      const walk = p.bassNotes.filter(n => n.chordId === p.chords[0].id);
      assert.equal(walk.length, 4);
      const last = walk[3];
      assert.ok(last.startBeat + last.durationBeats <= boundary);
      assert.ok(last.startBeat + last.durationBeats <= bassBeat);
    }
    const straight = generateProgression({ ...config, rhythmicDisplacement: false });
    assert.equal(straight.chords[index].beatStart, index * 4);
    assert.deepEqual(straight.drums, p.drums);
  }
});

test('a swung ii–V pickup leaves the tonic resolution on beat one in every key', () => {
  for (let keyRootPc = 0; keyRootPc < 12; keyRootPc++) {
    const p = generateProgression(makeConfig({
      template: 'lofi_4_dusty_loop', harmonyLayer: 'core', groove: 'jazz', rhythmicDisplacement: true, keyRootPc,
    }));
    const [, dominant, tonic] = p.chords;
    assert.equal(dominant.rootPc, (keyRootPc + 7) % 12);
    assert.ok(Math.abs(dominant.beatStart - (3 + 2 / 3)) < 0.001);
    assert.equal(tonic.rootPc, keyRootPc);
    assert.equal(tonic.beatStart, 8);
    assert.equal(tonic.timing?.bassGridStart, 8);
  }
});

test('half-bar changes follow the swung upbeat and every texture releases at its handoff', () => {
  for (const groove of GROOVE_MODES) {
    for (const auditionTexture of AUDITION_TEXTURE_ORDER) {
      const p = generateProgression(makeConfig({
        template: '4536251', seed: 202604, rhythmicDisplacement: true, secondaryDominantProb: 0.3,
        modalInterchangeProb: 0.3, groove, auditionTexture,
      }));
      if (groove === 'rnb' || groove === 'jazz') {
        const halfBar = generateProgression(makeConfig({
          template: 'rhythm_changes_a', seed: 202604, rhythmicDisplacement: true, secondaryDominantProb: 0.3,
          modalInterchangeProb: 0.3, groove, auditionTexture,
        }));
        const delayed = halfBar.chords.find(c => c.timing!.compGridStart > c.timing!.scoreStart);
        assert.ok(delayed);
        assert.equal(delayed.timing!.compGridStart % 4, 2.5);
        const expected = groove === 'jazz' ? 2 : 2.5;
        assert.equal(delayed.timing!.bassGridStart % 4, expected);
        assert.ok(Math.abs(delayed.beatStart % 4 - expected) < 0.001);
      }
      for (const [i, chord] of p.chords.entries()) {
        const next = p.chords[i + 1];
        const end = chord.beatStart + chord.durationBeats;
        assert.ok(chord.durationBeats > 0);
        assert.ok(Math.abs(end - (next?.beatStart ?? p.totalBeats)) < 0.0001);
        if (chord.timing!.scoreStart % 16 === 0 || ((!next || next.cycleIndex !== chord.cycleIndex) && chord.timing!.scoreStart % 4 === 0)) {
          assert.equal(chord.beatStart, chord.timing!.scoreStart);
        }
        const notes = p.notes.filter(n => n.chordId === chord.id);
        assert.ok(notes.length > 0);
        for (const n of notes) {
          assert.ok(n.startBeat >= chord.beatStart && n.startBeat + n.durationBeats <= end + 0.0001);
        }
        for (const pedal of p.pedals.filter(e => e.chordId === chord.id)) {
          assert.ok(pedal.startBeat >= chord.beatStart && pedal.startBeat < pedal.endBeat && pedal.endBeat <= end);
        }
      }
    }
  }
});

test('SMF harmony markers, note entrances and loop end use performed ticks', () => {
  const p = generateProgression(makeConfig({ template: 'canon', groove: 'jazz', rhythmicDisplacement: true }));
  const bytes = exportProgressionToMidiBytes(p);
  let cursor = 22; // Format 0 header and MTrk length.
  let tick = 0;
  const markers: Array<[number, string]> = [];
  const piano: number[] = [];
  const bass: number[] = [];
  const readVarLen = () => {
    let n = 0, b: number;
    do {
      b = bytes[cursor++];
      n = (n << 7) | (b & 127);
    } while (b & 128);
    return n;
  };
  while (cursor < bytes.length) {
    tick += readVarLen();
    const status = bytes[cursor++];
    if (status === 0xff) {
      const type = bytes[cursor++];
      const length = readVarLen();
      if (type === 6) markers.push([tick, new TextDecoder().decode(bytes.subarray(cursor, cursor + length))]);
      if (type === 0x2f) assert.equal(tick, p.totalBeats * 480);
      cursor += length;
    } else {
      if (status === 0x92) piano.push(tick);
      if (status === 0x93) bass.push(tick);
      cursor += (status & 0xf0) === 0xc0 ? 1 : 2;
    }
  }
  assert.deepEqual(markers, p.chords.map(c => [Math.round(c.beatStart * 480), c.symbol]));
  assert.deepEqual(piano, p.notes.map(n => Math.round(n.startBeat * 480)));
  assert.deepEqual(bass, p.bassNotes.map(n => Math.round(n.startBeat * 480)));
  assert.deepEqual(Array.from(bytes.slice(-3)), [0xff, 0x2f, 0]);
});

test('GNU C17 (-std=gnu17) core compiles cleanly with -O2 -Wall -Wextra -Werror and runs', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harmonic-atelier-c17-'));
  try {
    const headerPath = path.join(tmpDir, 'harmony_engine.h');
    const mainPath = path.join(tmpDir, 'main.c');
    const binPath = path.join(tmpDir, 'atelier');

    fs.writeFileSync(headerPath, GNU_C17_HEADER_CODE, 'utf8');
    // Canonical Boom Bap with a first-bar pickup. No UI configuration is embedded.
    const config = resolveSeedToConfig(4565);
    const main = buildGnuC17MainCode(config.seed);
    assert.match(main, /resolve_seed_options\(4565u, -1\)/);
    assert.doesNotMatch(main, /\.simple_texture\s*=|\.drum_kit_variant\s*=/);
    fs.writeFileSync(mainPath, main, 'utf8');

    execFileSync('gcc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', mainPath, '-o', binPath, '-lm'], {
      stdio: 'pipe',
    });
    const out = execFileSync(binPath, [], { encoding: 'utf8' });
    const two = execFileSync(binPath, ['2'], { encoding: 'utf8' });
    assert.match(out, /MIDI\/stream 480 PPQN \| reference clock 96 PPQN/);
    if (process.platform === 'darwin' || process.platform === 'linux') {
      const symbols = execFileSync('nm', ['-u', binPath], { encoding: 'utf8' });
      assert.doesNotMatch(symbols, /\b_?(?:malloc|calloc|realloc|free)\b/);
    }
    const digest = arrangementChecksum(generateProgression(config)).toString(16).padStart(8, '0');
    assert.ok(out.includes('Score FNV-1a: ' + digest));
    assert.match(out, /blocks \(4 bars\)/);
    assert.match(two, /blocks \(2 bars\)/);
    const messages = (text: string) => text.split('\n').filter(line => !line.includes(' blocks ('));
    assert.deepEqual(messages(out), messages(two));
    assert.match(out, /Bar\s+1 Beat\s+3\.620\s+\| Em9/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('band comp, walking bass and pickups retain their written gestures on the hardware channels', () => {
  for (const groove of ['boombap', 'jazz', 'rnb', 'jazz_bossa', 'pop'] as const) {
    const config = makeConfig({ template: '4536251', groove, seed: 202604, keyRootPc: 3,
      rhythmicDisplacement: true, modalInterchangeProb: 0.3, secondaryDominantProb: 0.3 });
    const p = generateProgression(config);
    const messages = midiMessages(exportProgressionToMidiBytes(p));
    const active = new Set<number>();
    for (const m of messages) {
      const channel = m.status & 15, type = m.status & 0xf0;
      assert.ok([2, 3, 4, 9].includes(channel));
      const key = channel * 128 + m.key;
      if (type === 0x90) {
        assert.ok(!active.has(key), `${groove} retriggers ${m.key} before Note Off`);
        active.add(key);
      } else if (type === 0x80) assert.ok(active.delete(key));
    }
    assert.equal(active.size, 0);
    // The right hand has a register floor. The left hand yields to the
    // actual bass line, including notes entering later in the same slot.
    for (const n of p.notes.filter(n => n.hand === 'LH')) {
      const bass = p.bassNotes.filter(b => b.chordId === n.chordId);
      const chord = p.chords.find(c => c.id === n.chordId)!;
      assert.ok(bass.length > 0);
      assert.ok(n.midi >= Math.max(41, ...bass.map(b => b.midi + 5)) && n.midi <= 60, groove);
      assert.notEqual(n.midi % 12, chord.bassPc);
      assert.ok(bass.every(b => ![13, 25].includes(n.midi - b.midi)));
    }
    if (groove === 'boombap' || groove === 'rnb') {
      assert.deepEqual(messages.filter(m => m.status === 0xb2 && m.key === 64).map(m => m.value), [24]);
      const early = p.chords.filter(ch => ch.timing && ch.beatStart < ch.timing.scoreStart);
      assert.ok(early.length);
      for (const ch of early) assert.ok(p.bassNotes.every(n =>
        n.startBeat + n.durationBeats <= ch.beatStart || n.startBeat >= ch.timing!.scoreStart));
      const ghostFill = p.drums.find(d => d.isFill && d.piece === 'ghost_snare')!;
      assert.ok(messages.some(m => m.status === 0x99 && m.key === 38 && m.tick === Math.round(ghostFill.startBeat * 480)));
    }
    if (groove === 'rnb' || groove === 'jazz_bossa') {
      for (const kick of p.drums.filter(d => d.piece === 'kick' && d.startBeat % 4 === 0))
        assert.ok(p.bassNotes.some(b => Math.abs(b.startBeat - kick.startBeat) < 0.02), `${groove} beat one ${kick.startBeat}`);
    }
    if (groove === 'jazz_bossa') assert.ok(messages.some(m => m.status === 0x99 && m.key === 38));
    if (groove === 'jazz') {
      for (const chord of p.chords.filter(ch => ch.timing?.scoreDuration === 4)) {
        const walk = p.bassNotes.filter(n => n.chordId === chord.id);
        assert.notEqual(walk[1].midi, walk[2].midi);
      }
      const upperWalk = generateProgression({ ...config, keyRootPc: 3 });
      assert.ok(upperWalk.bassNotes.some(n => n.midi > 50 && n.midi <= 55));
    }
    if (groove !== 'jazz_bossa') {
      const noFill = generateProgression({ ...config, drumFillEnabled: false });
      const unaffected = new Set(p.chords.filter(ch => !p.fillBars.some(bar => Math.abs(bar-ch.bar) <= 1)).map(ch => ch.id));
      const regular = (n: typeof p.notes[number]) => unaffected.has(n.chordId);
      // Sequential group IDs change with the number of preceding attacks.
      const audible = ({ groupId, ...note }: typeof p.notes[number]) => note;
      assert.deepEqual(p.notes.filter(regular).map(audible), noFill.notes.filter(regular).map(audible));
      assert.ok(p.notes.filter(n => n.articulation === 'passing').every(n =>
        !p.fillBars.includes(p.chords.find(ch => ch.id === n.chordId)!.bar)));
    }
  }
  const pop = generateProgression(makeConfig({ template: '1645', groove: 'pop', seed: 2 }));
  assert.ok(pop.chords[3].sectionEnergy! > 0.85);
  assert.ok(pop.bassNotes.some(n => n.chordId === pop.chords[3].id && (n.role === 'fifth' || n.intent === 'answer')));
  for (const chord of pop.chords) {
    const pulse = pop.bassNotes.filter(n => n.chordId === chord.id);
    assert.ok(pulse[0].velocity > pulse[2].velocity && pulse[4].velocity > pulse[6].velocity);
  }
});

test('the C17 Bossa roll spreads adjacent fingers by 48 ms in every transposition', () => {
  for (let keyRootPc = 0; keyRootPc < 12; ++keyRootPc) {
    const song = generateProgression(makeConfig({ template: 'canon', groove: 'jazz_bossa', keyRootPc,
      afePattern: 1031, drumFillEnabled: false, tempoBpm: 100, bassMode: 'off' }));
    const first = song.notes.filter(n => n.chordId === song.chords[0].id && n.startBeat < 0.4);
    assert.equal(first[0].hand, 'LH');
    const rh = first.filter(n => n.hand === 'RH');
    assert.ok(rh.length >= 2);
    for (let j = 1; j < rh.length; ++j) {
      assert.ok(rh[j].midi > rh[j-1].midi);
      const ticks = Math.round(480 * (rh[j].startBeat - rh[j-1].startBeat));
      assert.ok(Math.abs(ticks - 48 * 100 * 480 / 60000) <= 1);
    }
  }
});

test('band comp states the upper chord root while the bass plays the written inversion', () => {
  for (const groove of GROOVE_MODES) {
    for (const auditionTexture of AUDITION_TEXTURE_ORDER) {
      for (const keyRootPc of [0, 3, 11]) {
        const song = generateProgression(makeConfig({ template: 'gospel_plagal_walk', groove,
          auditionTexture, keyRootPc, bassMode: 'on', rhythmicDisplacement: true }));
        const inversions = song.chords.filter(c => c.rootPc !== c.bassPc);
        assert.ok(inversions.length > 0);
        for (const chord of inversions) {
          const bass = song.bassNotes.find(n => n.chordId === chord.id)!;
          assert.equal(bass.midi % 12, chord.bassPc);
          assert.ok(song.notes.some(n => n.chordId === chord.id && n.midi % 12 === chord.rootPc),
            `${groove}/${auditionTexture} lost the root of ${chord.symbol}`);
        }
      }
    }
  }
});

test('first-inversion walks use a semitone where safe, otherwise a legal whole step', () => {
  for (let keyRootPc = 0; keyRootPc < 12; keyRootPc++) {
    const song = generateProgression(makeConfig({ template: 'canon', groove: 'jazz', keyRootPc,
      rhythmicDisplacement: true, seed: 202604, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3 }));
    const chords = song.chords.filter(c => c.timing?.scoreDuration === 4 &&
      [3, 4].includes((c.bassPc - c.rootPc + 12) % 12));
    assert.ok(chords.length > 0);
    for (const chord of chords) {
      const walk = song.bassNotes.filter(n => n.chordId === chord.id);
      assert.equal(walk.length, 4);
      assert.equal(walk[0].midi % 12, chord.bassPc);
      assert.equal(walk[1].midi % 12, chord.rootPc);
      for (let i = 1; i < walk.length; i++) assert.ok(Math.abs(walk[i].midi - walk[i - 1].midi) < 12);
      const next = song.bassNotes[song.bassNotes.indexOf(walk[3]) + 1];
      const avoid = bassApproachAvoidMask(chord.rootPc, chord.bassPc, chord.intervals);
      const legalSemitone = [next.midi - 1, next.midi + 1].some(m => m >= 33 && m <= 55 &&
        m !== walk[2].midi && Math.abs(m - walk[2].midi) < 12 && !(avoid & (1 << (m % 12))));
      const bit = 1 << (walk[3].midi % 12);
      assert.equal(avoid & bit, 0);
      assert.equal(Math.abs(walk[3].midi - next.midi), legalSemitone ? 1 : 2);
      assert.equal(walk[3].intent, legalSemitone ? 'chromatic' : 'approach');
      if (!legalSemitone) assert.ok(afeAbsoluteChordScale(chord) & bit);
    }
  }
});

test('kick-lock bass follows the selected kit at exact MIDI ticks and leaves drummer-only kicks free', { timeout: 15000 }, () => {
  for (const groove of ['boombap', 'lofi_halftime', 'rnb', 'rnb_halftime'] as const) {
    for (const drumKitVariant of [0, 1] as const) {
      const kit = getGrooveDrumKit(groove, drumKitVariant);
      for (const template of TEMPLATE_ORDER) {
        const song = generateProgression(makeConfig({ template, groove, drumKitVariant, keyRootPc: 3,
          rhythmicDisplacement: true, seed: 202604, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3 }));
        const bassTicks = new Set(song.bassNotes.map(n => Math.round(n.startBeat * 480)));
        for (const kick of song.drums.filter(d => !d.isFill && d.piece === 'kick')) {
          const anchors = kick.bar % 2 ? kit.bass_follow_mask_a : kit.bass_follow_mask_b;
          const soloMask = kick.bar % 2 ? kit.drum_only_kick_mask_a : kit.drum_only_kick_mask_b;
          // Identify the written kick from the active odd/even bar's swung grid, including jitter on drummer-only kicks.
          const barHits = kick.bar % 2 ? kit.stepHits : kit.evenStepHits;
          const steps = barHits.filter(h => h.piece === 'kick');
          const gridTick = (step: number) => Math.round(480 * warpBeatByGrooveContract(
            (kick.bar - 1) * 4 + step / 4, 'DRUM_KICK', GROOVE_MODE_META[groove].contract, true, song.config.tempoBpm));
          const tick = Math.round(kick.startBeat * 480);
          const nearest = steps.reduce((a, b) => Math.abs(gridTick(a.step) - tick) <= Math.abs(gridTick(b.step) - tick) ? a : b);
          if (anchors & (1 << nearest.step)) {
            assert.equal(tick, gridTick(nearest.step));
            assert.ok(bassTicks.has(tick), `${groove}/${drumKitVariant}/${template} missing anchor at tick ${tick}`);
          } else if (soloMask & (1 << nearest.step)) {
            assert.ok(!song.bassNotes.some(n => Math.abs(n.startBeat * 480 - tick) < 24));
          }
        }
      }
    }
  }
});

test('native C17 arrangement matches exported SMF notes, CC64 and PAD CC11 events', { timeout: 60000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arrangement-parity-'));
  try {
    fs.writeFileSync(path.join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    const binary = path.join(dir, 'render');
    const fixture = new URL('../../tests/c17_arrangement.c', import.meta.url);
    execFileSync('cc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', '-I', dir,
      fileURLToPath(fixture), '-o', binary, '-lm']);
    function verify(config: GeneratorConfig) {
      const song = generateProgression(config);
      const expected = midiMessages(exportProgressionToMidiBytes(song))
        .filter(m => (m.status & 0xf0) === 0x90 || (m.status & 0xf0) === 0x80 || (m.status === 0xb2 && m.key === 64) || (m.status === 0xb3 && m.key === 74) || (m.status === 0xb4 && m.key === 11))
        .map(m => [m.tick, m.status, m.key, m.value].join(' ')).sort();
      expected.push('score ' + arrangementChecksum(song).toString(16).padStart(8, '0') + ' pc ' + song.drumProgram);
      const layerArg = config.harmonyLayer === 'core' ? 1 : config.harmonyLayer === 'borrowed_connector' ? 2 : 0;
      const l2MaskArg = config.harmonyL2Mask !== undefined ? (0x80 | (config.harmonyL2Mask & 7)) : 0;
      const tplArg = (t?: TemplateId | 'auto') => (t && t !== 'auto' ? TEMPLATE_ORDER.indexOf(t) + 1 : 0);
      const args = [TEMPLATE_ORDER.indexOf(config.template), GROOVE_MODES.indexOf(config.groove),
        AUDITION_TEXTURE_ORDER.indexOf(config.auditionTexture), config.drumKitVariant, config.tempoBpm, config.keyRootPc,
        config.seed, ['auto', 'on', 'off'].indexOf(config.bassMode ?? 'auto'), Number(config.drumsEnabled),
        config.afePattern ?? 0,
        Number(!!config.afeNarrow), Number(config.drumFillEnabled), Number(config.rhythmicDisplacement), layerArg,
        config.popBKitProgram ?? 0, l2MaskArg,
        ['single','auto',...FORM_IDS].indexOf(config.songAssembly ?? 'single'),
        config.songMinor === undefined ? 0 : config.songMinor ? 2 : 1,
        config.introMode && config.introMode !== 'auto' ? INTRO_IDS.indexOf(config.introMode)+1 : 0,
        config.outroMode && config.outroMode !== 'auto' ? OUTRO_IDS.indexOf(config.outroMode)+1 : 0,
        config.dynamicArc === 'progressive' ? 1 : config.dynamicArc === 'dramatic' ? 2 : 0,
        Number(config.autoSectionArrangement === false),
        tplArg(config.templateA), tplArg(config.templateB), tplArg(config.templateC)];
      const actual = execFileSync(binary, args.map(String), { encoding: 'utf8' }).trim().split('\n').sort();
      expected.sort();
      assert.equal(actual.length, expected.length, JSON.stringify(config));
      for (let i = 0; i < actual.length; i++) assert.equal(actual[i], expected[i], JSON.stringify(config));
    }
    for (const [i, template] of H44_IDS.entries()) {
      const groove = H44_GROOVE[h44Score(template).style];
      verify(makeConfig({ template, groove, keyRootPc: (i + 1) % 12,
        drumKitVariant: i % 2 ? 1 : 0, rhythmicDisplacement: i % 3 === 0, auditionTexture: AUDITION_TEXTURE_ORDER[i % 3],
        seed: 4052 + i, bassMode: 'on' }));
    }
    // Outside the seed tempo range the 5 ms transport step exceeds the six-tick release.
    for (const tempoBpm of [160, 180, 200]) {
      verify(makeConfig({ template: '4536251', groove: 'boombap', tempoBpm, seed: 1000,
        bassMode: 'on', drumKitVariant: 0,
        secondaryDominantProb: 0.3, modalInterchangeProb: 0.3 }));
    }
    // Fixed pedal-bass H44 exercises pedal protection under Layer 2.
    verify(makeConfig({ template: 'acg_suspended_arrival_8', groove: 'pianosong',
      auditionTexture: 'groove_pulse', drumKitVariant: 0, keyRootPc: 6, bassMode: 'off', harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7 }));
    // Verify Pop B A/B audition parity between SAM5504 PC 16 Power and PC 24 Electro (including Reverse Cymbal MIDI 52).
    verify(makeConfig({ template: 'pop_8_ballad_arc', groove: 'pop', drumKitVariant: 1, popBKitProgram: 16,
      seed: 202604, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3 }));
    verify(makeConfig({ template: 'pop_8_ballad_arc', groove: 'pop', drumKitVariant: 1, popBKitProgram: 24,
      seed: 202604, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3 }));
    // Verify Cinematic AFE kit parity across both variants.
    verify(makeConfig({ template: 'pop_8_ballad_arc', groove: 'pianosong_cinematic', drumKitVariant: 0,
      seed: 202604, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3 }));
    verify(makeConfig({ template: 'pop_8_ballad_arc', groove: 'pianosong_cinematic', drumKitVariant: 1,
      seed: 202604, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3 }));
    // Verify Layer 1 (core) and Layer 2 (borrowed_connector) parity across all 5 styles on H44 & core templates.
    const fiveStyleGrooves = ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const;
    for (const [si, groove] of fiveStyleGrooves.entries()) {
      for (const harmonyLayer of ['core', 'borrowed_connector'] as const) {
        verify(makeConfig({
          template: 'pop_8_ballad_arc', harmonyLayer, groove,
          auditionTexture: 'groove_comp', drumKitVariant: 0, keyRootPc: si * 2,
          seed: 777 + si, bassMode: 'on', secondaryDominantProb: 0.3, modalInterchangeProb: 0.3,
        }));
      }
      verify(makeConfig({
        template: 'pop_min_aeolian_8', harmonyLayer: 'borrowed_connector', groove,
        auditionTexture: 'groove_comp', drumKitVariant: si % 2 ? 1 : 0, keyRootPc: (si * 3 + 1) % 12,
        seed: 999 + si, bassMode: 'on', secondaryDominantProb: 0.3, modalInterchangeProb: 0.3,
      }));
      verify(makeConfig({
        template: '4536251', harmonyLayer: 'core', groove,
        auditionTexture: 'groove_pulse', drumKitVariant: 0, keyRootPc: si,
        seed: 888 + si, bassMode: 'auto', secondaryDominantProb: 0.3, modalInterchangeProb: 0.3,
      }));
      // Verify independent 3-pillar bitmask parity (1=Tonicize, 2=Borrow, 4=Connector, 7=All, 0=Explicit Off)
      for (const mask of [0, 1, 2, 4, 7]) {
        verify(makeConfig({
          template: si % 2 ? '4536251' : 'pop_min_aeolian_8',
          harmonyLayer: 'borrowed_connector', harmonyL2Mask: mask, groove,
          auditionTexture: 'groove_comp', drumKitVariant: 0,
          keyRootPc: si * 2, seed: 202604 + mask, bassMode: 'on',
          secondaryDominantProb: 0.3, modalInterchangeProb: 0.3, rhythmicDisplacement: true,
        }));
      }
    }
    for (const [g, groove] of GROOVE_MODES.entries()) {
      for (const [t, texture] of AUDITION_TEXTURE_ORDER.entries()) {
        for (const variant of [0, 1] as const) {
          const index = g * 6 + t * 2 + variant;
          const template = SONG_FORM_IDS[index % SONG_FORM_IDS.length];
          const mode = ['auto', 'on', 'off'] as const;
          const afePattern = t === 2 ? afePatterns(groove).at(-1)!.id : 0;
          const config = makeConfig({ template, groove, afePattern,
            afeNarrow: index % 4 === 0, drumFillEnabled: index % 5 !== 1, auditionTexture: texture, drumKitVariant: variant,
            seed: 202604 + index, keyRootPc: index % 12, bassMode: mode[index % 3],
            drumsEnabled: index % 7 !== 3, rhythmicDisplacement: true, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3 });
          verify(config);
        }
      }
    }
    let caseIndex = 0;
    for (const style of ['boombap','jazz','rnb','pop','pianosong'] as const)
      for (const songMinor of [false,true]) for (const songAssembly of FORM_IDS)
        for (const dynamicArc of ['progressive','dramatic'] as const) {
          const i = ++caseIndex;
          const groove = GROOVE_MODES[GROOVE_MODES.indexOf(style) + Number(i%3 === 0)];
          verify(makeConfig({groove,songAssembly,songMinor,dynamicArc,
            introMode:INTRO_IDS[i%6],outroMode:OUTRO_IDS[i%7],autoSectionArrangement:i%5 !== 0,
            auditionTexture:'groove_comp',drumKitVariant:i%2 ? 1 : 0,bassMode:'on',keyRootPc:i*7%12,
            harmonyLayer:'borrowed_connector',harmonyL2Mask:7,tempoBpm:92,seed:202605+i,rhythmicDisplacement:true}));
        }
    // Verify explicit A/B/C harmony pool overrides match GNU C17 bit-for-bit across all 5 styles.
    verify(makeConfig({
      groove: 'pop', songAssembly: 'standard', songMinor: false, templateA: 'canon', templateB: '4536251',
      templateC: 'pop_jpop_chromatic_walkdown_8', introMode: 'half_strip', outroMode: 'plagal_cadence',
      dynamicArc: 'dramatic', bassMode: 'on', harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7,
      tempoBpm: 96, keyRootPc: 0, seed: 202604, rhythmicDisplacement: true,
    }));
    verify(makeConfig({
      groove: 'jazz', songAssembly: 'rondo', songMinor: false, templateA: 'rhythm_changes_a', templateB: 'jazz_autumn_leaves_8',
      templateC: 'jazz_rhythm_bridge_8', introMode: 'last_4', outroMode: 'tag_3x',
      dynamicArc: 'progressive', bassMode: 'on', harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7,
      tempoBpm: 112, keyRootPc: 10, seed: 202604, rhythmicDisplacement: true,
    }));
    verify(makeConfig({
      groove: 'boombap', songAssembly: 'cycle_arc', songMinor: true, templateA: 'lofi_dorian_soft_8',
      templateB: '4536251', templateC: 'lofi_phrygian_hint_8', introMode: 'vamp_2x', outroMode: 'vamp_fade',
      dynamicArc: 'dramatic', bassMode: 'on', harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7,
      tempoBpm: 84, keyRootPc: 2, seed: 202604, rhythmicDisplacement: true,
    }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('all 75 vetted progressions match GNU C17 bit-for-bit under BOTH Layer 1 (core) and Stratified Layer 2 (mask=7)', { timeout: 15000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'all62-c17-parity-'));
  try {
    fs.writeFileSync(path.join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    const binary = path.join(dir, 'render');
    const fixture = new URL('../../tests/c17_arrangement.c', import.meta.url);
    execFileSync('cc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', '-I', dir,
      fileURLToPath(fixture), '-o', binary, '-lm']);
    for (const [i, template] of TEMPLATE_ORDER.entries()) {
      const styleGroove = TEMPLATE_META[template].styleTags[0];
      for (const harmonyLayer of ['core', 'borrowed_connector'] as const) {
        const config = makeConfig({
          template, harmonyLayer, harmonyL2Mask: 7, groove: styleGroove,
          auditionTexture: AUDITION_TEXTURE_ORDER[i % 3], drumKitVariant: i % 2 ? 1 : 0,
          keyRootPc: (i * 5) % 12, seed: 202604 + i, bassMode: 'on',
          secondaryDominantProb: 0.3, modalInterchangeProb: 0.3, rhythmicDisplacement: true,
        });
        const song = generateProgression(config);
        const tsSum = arrangementChecksum(song).toString(16).padStart(8, '0');
        const layerArg = harmonyLayer === 'core' ? 1 : 2;
        const args = [TEMPLATE_ORDER.indexOf(config.template), GROOVE_MODES.indexOf(config.groove),
          AUDITION_TEXTURE_ORDER.indexOf(config.auditionTexture), config.drumKitVariant, config.tempoBpm, config.keyRootPc,
          config.seed, 1, 1, 0,
          0, 1, 1, layerArg, 0, 0x80 | 7];
        const firstLine = execFileSync(binary, args.map(String), { encoding: 'utf8' }).split('\n')[0];
        const m = firstLine.match(/score ([0-9a-f]{8})/);
        assert.equal(m?.[1], tsSum, `C17 parity mismatch on ${template} (${harmonyLayer})`);
      }
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('all 62 progressions carry valid 5-style multi-tags and Layer 1/2 differentiates the 5 styles', () => {
  const styles = ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const;
  const counts = Object.fromEntries(styles.map(s => [s, 0])) as Record<(typeof styles)[number], number>;
  let multiTagged = 0;

  for (const id of TEMPLATE_ORDER) {
    const tags = TEMPLATE_META[id].styleTags;
    assert.ok(tags.length >= 1 && tags.length <= 3, `${id} must have 1..3 style tags`);
    assert.equal(new Set(tags).size, tags.length, `${id} must not have duplicate style tags`);
    if (tags.length > 1) multiTagged++;
    for (const t of tags) {
      assert.ok((styles as readonly string[]).includes(t), `${id} has invalid style tag ${t}`);
      counts[t]++;
    }
  }
  assert.ok(multiTagged >= 25, 'cross-style progressions should carry multiple style tags');
  for (const s of styles) {
    assert.ok(counts[s] >= 15, `style ${s} should have a rich progression pool (got ${counts[s]})`);
  }

  // Layer 1 (core) suppresses dynamic borrowing/connectors on both workbench & H44 progressions.
  const core4536 = generateProgression(makeConfig({
    template: '4536251', harmonyLayer: 'core', groove: 'pop',
    secondaryDominantProb: 1, modalInterchangeProb: 1, seed: 42,
  }));
  assert.equal(core4536.stats.secondaryDominantCount, 0);
  assert.equal(core4536.stats.modalInterchangeCount, 0);

  // Layer 2 (borrowed_connector) on pure_clean pop_8_ballad_arc produces distinct 5-style colorings.
  const styleSignatures = new Set<string>();
  for (const groove of styles) {
    const res = generateProgression(makeConfig({
      template: 'pop_8_ballad_arc', harmonyLayer: 'borrowed_connector', groove,
      secondaryDominantProb: 1, modalInterchangeProb: 1, seed: 101,
    }));
    assert.equal(res.totalBars, 8);
    assert.ok(res.stats.secondaryDominantCount + res.stats.modalInterchangeCount > 0, `${groove} should apply Layer 2 connectors`);
    styleSignatures.add(res.chords.map(c => c.symbol).join('|'));
  }
  assert.equal(styleSignatures.size, 5, 'all 5 styles must produce distinct Layer 2 voicings on pop_8_ballad_arc');
});

test('drum fills are embedded in drum textures and follow harmonic section boundaries across 4/8/12 bars and assembled songs', () => {
  // 4-bar Lo-Fi loop gets a subtle turnaround on bar 4 without Pop tom cascades.
  const fourBar = generateProgression(makeConfig({ template: 'lofi_4_dusty_loop', groove: 'boombap' }));
  assert.deepEqual(fourBar.fillBars, [4]);
  assert.ok(!fourBar.drums.some(d => d.isFill && (d.piece === 'tom_hi' || d.piece === 'tom_mid')), 'Lo-Fi fills must not use Pop tom cascades');

  // 12-bar Jazz Blues gets phrase fills at 4/8 and turnaround fill at 12.
  const twelveBar = generateProgression(makeConfig({ template: 'jazz_12_bebop_blues', groove: 'jazz' }));
  assert.deepEqual(twelveBar.fillBars, [4, 8, 12]);

  // 8-bar progression gets phrase fill on bar 4 and section fill on bar 8 (distinct fill patterns).
  const eightBar = generateProgression(makeConfig({ template: '4536251', groove: 'pop' }));
  assert.deepEqual(eightBar.fillBars, [4, 8]);
  const bar4Fill = eightBar.drums.filter(d => d.bar === 4 && d.isFill).map(d => d.piece);
  const bar8Fill = eightBar.drums.filter(d => d.bar === 8 && d.isFill).map(d => d.piece);
  assert.ok(bar8Fill.length > bar4Fill.length, 'section-end fill on bar 8 should be fuller than mid-phrase fill on bar 4');

  // Multi-section A/B/C assembled Pop song places section fills before entry boundaries whenever the preceding bar is groove/drive.
  const assembledPop = generateProgression(makeConfig({ template: '4536251', songAssembly: 'standard', groove: 'pop' }));
  const allDirs = assembledPop.songPalette!.sections.flatMap(s => s.directives);
  let barCursor = 1;
  const entryPreBars: number[] = [];
  for (const sec of assembledPop.songPalette!.sections) {
    const prevDrum = barCursor > 1 ? allDirs[barCursor - 2].drum : undefined;
    if (sec.directives[0].entry && sec.directives[0].drum !== 'tacet' && (prevDrum === 'groove' || prevDrum === 'drive')) {
      entryPreBars.push(barCursor - 1);
    }
    barCursor += sec.bars;
  }
  assert.ok(entryPreBars.length > 0);
  for (const pre of entryPreBars) assert.ok(assembledPop.fillBars.includes(pre), `expected section fill on bar ${pre}`);

  // Lyrical pianosong (GK-08) and cinematic pianosong (GK-09) both reserve fill bars for solo piano turnaround.
  for (const groove of ['pianosong', 'pianosong_cinematic'] as const) {
    const piano = generateProgression(makeConfig({ template: '4536251', groove }));
    assert.equal(piano.drums.filter(d => d.bar === 4 && d.isFill).length, 0);
    assert.ok(piano.drums.filter(d => d.bar === 8 && d.isFill).every(d => d.piece === 'brush_swirl'));
  }

  // Pop B A/B audition toggles cleanly between SAM5504 PC 16 Power and PC 24 Electro (+ Reverse Cymbal MIDI 52 on big fills).
  const popB16 = generateProgression(makeConfig({ template: '4536251', groove: 'pop', drumKitVariant: 1, popBKitProgram: 16 }));
  const popB24 = generateProgression(makeConfig({ template: '4536251', groove: 'pop', drumKitVariant: 1, popBKitProgram: 24 }));
  assert.equal(popB16.drumProgram, 16);
  assert.equal(popB24.drumProgram, 24);
  assert.equal(popB16.drums.filter(d => d.piece === 'reverse_cymbal').length, 0);
  assert.ok(popB24.drums.some(d => d.bar === 8 && d.piece === 'reverse_cymbal'));
});

test('major/minor tagging, unified single-layer Drum/COMP pools, and style-level Seed roller work across all 5 styles', () => {
  // Verify minor progressions (including fixed piano_8_cinematic_horizon and new jazz_12_minor_blues) are accurately flagged as minor.
  for (const id of ['piano_8_cinematic_horizon', 'jazz_8_minor_diatonic', 'jazz_12_minor_blues', 'blue_bossa', 'minor_blues_sad', 'pop_min_aeolian_8'] as const) {
    assert.equal(isMinorTemplate(id), true, `${id} should be marked Minor`);
  }
  const minorCount = TEMPLATE_ORDER.filter(id => isMinorTemplate(id)).length;
  assert.equal(minorCount, 43);

  // Verify Minor Layer 2 produces distinct 5-style connectors (V/V, harmonic dominant / subV7, Dorian IV).
  const styles = ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const;
  const minorSignatures = new Set<string>();
  for (const groove of styles) {
    const res = generateProgression(makeConfig({
      template: 'pop_min_aeolian_8', harmonyLayer: 'borrowed_connector', groove,
      secondaryDominantProb: 1, modalInterchangeProb: 1, seed: 303,
    }));
    assert.ok(res.stats.secondaryDominantCount + res.stats.modalInterchangeCount > 0);
    minorSignatures.add(res.chords.map(c => c.symbol).join('|'));
  }
  assert.ok(minorSignatures.size >= 4, 'Minor Layer 2 should differentiate style flavors');

  // Verify unified single-layer Drum (2 kits A/B per groove = 20 total) & COMP pools and style-locked BPM ranges.
  const usedPrograms = new Set<number>();
  for (const groove of GROOVE_MODES) {
    assert.equal(getUnifiedDrumPool(groove).length, 2);
    for (const v of [0, 1] as const) {
      usedPrograms.add(getGrooveDrumKit(groove, v).program);
    }
    const pool = getUnifiedCompPool(groove);
    assert.equal(pool.length, 1 + afePatterns(groove).length);
    const { min, max } = STYLE_BPM_RANGE[GROOVE_MODE_META[groove].bankGroove];
    const def = GROOVE_MODE_META[groove].defaultBpm;
    assert.ok(def >= min && def <= max, `${groove} default BPM ${def} must sit within [${min}, ${max}]`);
  }
  // All 7 AFE 2.0 SAM5504 GMBK5X128 drumsets (PC 0, 8, 16, 24, 25, 32, 40) are represented across the 20 kits.
  assert.deepEqual([...usedPrograms].sort((a, b) => a - b), [0, 8, 16, 24, 25, 32, 40]);

  // The pinned-style debug path uses the same resolver and lets the arranger choose COMP.
  for (const style of styles) {
    const { min, max } = STYLE_BPM_RANGE[style];
    const seenKeys = new Set<number>();
    const seenBpms = new Set<number>();
    const seenTemplates = new Set<string>();
    const seenModes = new Set<boolean>();
    const seenDrums = new Set<string>();
    const seenComps = new Set<string>();
    for (let s = 1; s <= 40; s++) {
      const a = resolveSeedToConfig(s * 7919, style);
      const b = resolveSeedToConfig(s * 7919, style);
      assert.deepEqual(a, b, 'style-pinned seed resolution must be deterministic');
      assert.equal(GROOVE_MODE_META[a.groove].bankGroove, style);
      assert.ok(a.tempoBpm >= min && a.tempoBpm <= max, `${style} rolled BPM ${a.tempoBpm} out of [${min}, ${max}]`);
      assert.ok(TEMPLATE_META[a.template].styleTags.includes(style));
      seenKeys.add(a.keyRootPc);
      seenBpms.add(a.tempoBpm);
      seenTemplates.add(a.template);
      seenModes.add(isMinorTemplate(a.template));
      seenDrums.add(`${a.groove}:${a.drumKitVariant}`);
      assert.equal(a.afePattern, 0);
      assert.equal(a.autoSectionArrangement, true);
      const catalog = new Set(afePatterns(a.groove).map(pattern => pattern.code));
      for (const code of generateProgression(a).compPatterns ?? []) {
        if (catalog.has(code)) seenComps.add(code);
      }
    }
    assert.ok(seenKeys.size >= 8, `${style} roller should vary keys`);
    assert.ok(seenBpms.size >= 4, `${style} roller should vary BPM within locked range`);
    assert.ok(seenTemplates.size >= 8, `${style} roller should vary progressions`);
    assert.equal(seenModes.size, 2, `${style} roller should draw both Major and Minor progressions`);
    assert.equal(seenDrums.size, 4, `${style} roller should draw across all 4 unified drum kits (2 grooves x A/B)`);
    assert.ok(seenComps.size >= 5, `${style} roller should draw across unified COMP textures`);
  }
});

test('dynamic Bassline and Ch4 native GM128 PAD adapt cleanly to style, complexity, and section energy', () => {
  // 1. PAD defaults ON for complex non-Jazz, OFF for Jazz and simple complexity, and obeys explicit padEnabled.
  for (const groove of ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const) {
    const complexDefault = generateProgression(makeConfig({ template: '4536251', groove, textureComplexity: 'complex' }));
    if (groove === 'jazz') {
      assert.equal(complexDefault.activePadEnabled, false);
      assert.equal(complexDefault.padNotes.length, 0);
    } else {
      assert.equal(complexDefault.activePadEnabled, true, `${groove} complex default should enable Ch4 PAD`);
      assert.ok(complexDefault.padNotes.length > 0);
    }
    const simpleMode = generateProgression(makeConfig({ template: '4536251', groove, padEnabled: true, textureComplexity: 'simple' }));
    assert.equal(simpleMode.activePadEnabled, false, `${groove} simple must keep PAD silent via Arranger`);
    const forcedOn = generateProgression(makeConfig({ template: '4536251', groove, padEnabled: true, textureComplexity: 'complex' }));
    assert.equal(forcedOn.activePadEnabled, true, `${groove} explicit padEnabled=true should enable PAD`);
  }

  // 2. Pop dynamic bassline adapts density from quiet verse (< 0.68) to energetic chorus (> 0.85) in A/B/C assembled song.
  const popSong = generateProgression(makeConfig({ template: '4536251', songAssembly: 'standard', groove: 'pop', bassMode: 'on' }));
  const verseSec = popSong.songPalette!.sections.find(s => s.slotRef === 'A')!;
  const chorusSec = popSong.songPalette!.sections.find(s => s.slotRef === 'B')!;
  const verseStart = popSong.chords.find(c => c.cycleIndex === verseSec.cycleIndex)!.beatStart;
  const chorusStart = popSong.chords.find(c => c.cycleIndex === chorusSec.cycleIndex)!.beatStart;
  const verseBass = popSong.bassNotes.filter(b => b.startBeat >= verseStart && b.startBeat < verseStart + 16).length;
  const chorusBass = popSong.bassNotes.filter(b => b.startBeat >= chorusStart && b.startBeat < chorusStart + 16).length;
  assert.ok(chorusBass > verseBass, `Pop dynamic bassline should grow denser in chorus (${verseBass} -> ${chorusBass})`);

  // 3. Pianosong bass (PC 32) uses pure bass instrument and adds stepwise transition on 4-beat chords.
  const pianoBass = generateProgression(makeConfig({ template: '4536251', groove: 'pianosong', bassMode: 'on' }));
  assert.equal(pianoBass.bassProgram, 32);
  assert.ok(pianoBass.bassNotes.some(b => b.role === 'walking_step'));
});

test('5-Gate Corpus Admission, 4-Zone Clean Zone micro-terrain, and 3-Tier Stratified Layer 2 across all 62 progressions', () => {
  // Gate 1: Strict 4 / 8 / 12-bar squareness (12-bar exclusively Jazz/Blues), exact beat sum, >= 3 distinct roots, zero duplicates.
  const seenSigs = new Set<string>();
  const tierCounts = { pure_clean: 0, semi_clean: 0, rich_colored: 0 };
  for (const id of TEMPLATE_ORDER) {
    const meta = TEMPLATE_META[id];
    assert.ok(meta.bars === 4 || meta.bars === 8 || meta.bars === 12, `${id} invalid bars=${meta.bars}`);
    if (meta.bars === 12) {
      assert.ok(meta.styleTags.includes('jazz'), `12-bar template ${id} must belong to Jazz/Blues`);
    }
    const bp = buildBaseBlueprints(id);
    const totalBeats = bp.reduce((s, slot) => s + slot.durationBeats, 0);
    assert.equal(totalBeats, meta.bars * 4, `${id} beat sum must match bars*4`);
    const uniqueRoots = new Set(bp.map(slot => slot.relRoot)).size;
    assert.ok(uniqueRoots >= 3, `${id} must move across >= 3 distinct harmonic roots (got ${uniqueRoots})`);
    const sig = JSON.stringify(bp.map(s => [s.relRoot, s.relBass, s.durationBeats,
      [...new Set(s.intervals.map(iv => iv % 12))].sort((a, b) => a - b)]));
    assert.ok(!seenSigs.has(sig), `${id} duplicates another progression in the vetted corpus`);
    seenSigs.add(sig);

    // Gate 2: Every Minor template carries a genuine minor tonic (relRoot === 0 with minor 3rd interval 3).
    if (isMinorTemplate(id)) {
      const hasMinorTonic = bp.some(slot => slot.relRoot === 0 && slot.intervals.some(iv => iv % 12 === 3));
      assert.ok(hasMinorTonic, `Minor template ${id} must contain a real minor tonic chord (relRoot=0 with b3)`);
    }

    tierCounts[getTemplatePurityTier(id)]++;
  }
  assert.deepEqual(tierCounts, { pure_clean: 48, semi_clean: 29, rich_colored: 28 });

  // Gate 3: 4-Zone Clean Zone micro-terrain assertions on signature progressions.
  const czCanon = analyzeTemplateCleanZones('canon');
  assert.equal(czCanon.tier, 'pure_clean');
  assert.deepEqual(czCanon.zones, [
    CLEAN_ZONE_ANCHOR, CLEAN_ZONE_FROZEN, CLEAN_ZONE_CLEAN, CLEAN_ZONE_FROZEN,
    CLEAN_ZONE_CLEAN, CLEAN_ZONE_FROZEN, CLEAN_ZONE_CLEAN, CLEAN_ZONE_CLEAN,
  ], 'canon must freeze slash-bass inversions G/B, Em/G, C/E while leaving diatonic slots clean');

  const czSigh = analyzeTemplateCleanZones('pop_minor_iv_sigh_8');
  assert.equal(czSigh.tier, 'semi_clean');
  assert.equal(czSigh.authoredBorrow, 1);
  assert.deepEqual(czSigh.zones, [
    CLEAN_ZONE_ANCHOR, CLEAN_ZONE_FROZEN, CLEAN_ZONE_FROZEN, CLEAN_ZONE_FROZEN,
    CLEAN_ZONE_BUFFER, CLEAN_ZONE_CLEAN, CLEAN_ZONE_CLEAN, CLEAN_ZONE_CLEAN,
  ], 'pop_minor_iv_sigh_8 must freeze IV->iv->I sigh island, buffer vi, and keep ii-V-I clean');

  const czGospel = analyzeTemplateCleanZones('gospel_plagal_walk');
  assert.equal(czGospel.tier, 'rich_colored');
  assert.deepEqual(czGospel.zones.slice(1, 6), [3, 3, 3, 3, 3], 'gospel_plagal_walk must freeze bars 2-6 slash-bass run');

  for (const id of ['take_a_train', 'rhythm_changes_a', 'jazz_12_bebop_blues', 'jazz_12_minor_blues'] as const) {
    const cz = analyzeTemplateCleanZones(id);
    // A functional minor V belongs to the minor canvas even when altered.
    assert.equal(cz.tier, id === 'jazz_12_minor_blues' ? 'semi_clean' : 'rich_colored', id);
    assert.equal(cz.hasNativeTurnaround, true, `${id} must detect native turnaround`);
  }

  // Gate 4: 3-Tier Stratified Layer 2 execution & invariants across ALL 62 templates.
  // 4A. Pure Clean workbench template differentiates all 5 styles & all 5 sub-toggle masks (0/1/2/4/7).
  const wbSigs = new Set<string>();
  for (const groove of ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const) {
    const res = generateProgression(makeConfig({
      template: '4536251', harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7, groove,
      seed: 202604, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3, rhythmicDisplacement: true,
    }));
    wbSigs.add(res.chords.map(c => c.symbol).join('|'));
  }
  assert.equal(wbSigs.size, 5, '4536251 must produce 5 distinct style-colored chord sequences');

  // 1645 can close on a home dominant under M3 alone. On 4536251 the
  // incoming IV would require M1, so masks 0 and 4 may agree there.
  const maskSigs = new Map<number, string>();
  for (const mask of [0, 1, 2, 4, 7]) {
    const res = generateProgression(makeConfig({
      template: '1645', harmonyLayer: 'borrowed_connector', harmonyL2Mask: mask, groove: 'jazz',
      seed: 202604, secondaryDominantProb: 0.3, modalInterchangeProb: 0.3, rhythmicDisplacement: true,
    }));
    maskSigs.set(mask, res.chords.map(c => `${c.symbol}@${c.beatStart}`).join('|'));
  }
  assert.equal(new Set(maskSigs.values()).size, 5, 'mask 0/1/2/4/7 must each produce a distinct progression');

  // 4B. Semi-clean complementary rule: pop_minor_iv_sigh_8 already owns a borrow, so Layer 2 adds 0 borrows and preserves IV-iv-I.
  for (const groove of ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const) {
    const l1 = generateProgression(makeConfig({ template: 'pop_minor_iv_sigh_8', harmonyLayer: 'core', groove, seed: 202604 }));
    const l2 = generateProgression(makeConfig({ template: 'pop_minor_iv_sigh_8', harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7, groove, seed: 202604 }));
    assert.equal(l2.stats.modalInterchangeCount, l1.stats.modalInterchangeCount, `${groove} must not stack extra borrow on semi_clean pop_minor_iv_sigh_8`);
    assert.deepEqual(
      l2.chords.slice(1, 4).map(c => [c.rootPc, c.symbol]),
      l1.chords.slice(1, 4).map(c => [c.rootPc, c.symbol]),
      `${groove} must preserve frozen IV->iv->I sigh island`
    );
  }

  // 4C. Full-corpus scan: pure_clean transforms 100%, rich_colored adds 0 borrows/tonicizations,
  // every Layer 2 chord carries local chordScaleIntervals, and zero dangling dominants!
  let pureTransformed = 0;
  for (const template of TEMPLATE_ORDER) {
    const cz = analyzeTemplateCleanZones(template);
    const groove = TEMPLATE_META[template].styleTags[0];
    const baseCfg = makeConfig({
      template, groove, seed: 202604,
      secondaryDominantProb: 0.3, modalInterchangeProb: 0.3, rhythmicDisplacement: true,
    });
    const l1 = generateProgression({ ...baseCfg, harmonyLayer: 'core' });
    const l2 = generateProgression({ ...baseCfg, harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7 });
    const l1Sig = l1.chords.map(c => `${c.symbol}@${c.beatStart}`).join('|');
    const l2Sig = l2.chords.map(c => `${c.symbol}@${c.beatStart}`).join('|');

    if (cz.tier === 'pure_clean' && l1Sig !== l2Sig) pureTransformed++;
    if (cz.tier === 'rich_colored') {
      const l2AddedBorrow = l2.chords.filter(c => c.mutationReason?.startsWith('借调')).length;
      const l2AddedTon = l2.chords.filter(c => c.mutationReason?.startsWith('离调')).length;
      assert.equal(l2AddedBorrow, 0, `rich_colored ${template} must not add Layer 2 borrows`);
      assert.equal(l2AddedTon, 0, `rich_colored ${template} must not add Layer 2 tonicizations`);
      if (cz.hasNativeTurnaround) {
        assert.equal(l2Sig, l1Sig, `rich_colored ${template} with native turnaround must remain 100% intact`);
      }
    }

    const baseReasons = new Set(l1.chords.map(c => c.mutationReason).filter(Boolean));
    for (let i = 0; i < l2.chords.length; i++) {
      const ch = l2.chords[i];
      if (!ch.mutationReason || baseReasons.has(ch.mutationReason)) continue;
      assert.ok((ch.chordScaleIntervals ?? 0) > 0, `${template} Layer 2 chord ${ch.symbol} must carry local chordScaleIntervals`);
      if (ch.category === 'secondary_dominant') {
        const nxt = l2.chords[(i + 1) % l2.chords.length];
        const resolves5th = (ch.rootPc + 5) % 12 === nxt.rootPc;
        const resolvesSub = (ch.rootPc + 11) % 12 === nxt.rootPc;
        assert.ok(resolves5th || resolvesSub, `${template} dangling secondary dominant ${ch.symbol} -> ${nxt.symbol}`);
      }
    }
  }
  assert.ok(pureTransformed >= tierCounts.pure_clean - 1, `expected >= ${tierCounts.pure_clean - 1} pure_clean progressions to transform under Layer 2 (got ${pureTransformed})`);
});

test('A/B/C full-song palette selection, section assembly, Intro/Outro subtraction, and Layer 2 seam coherence across all 5 styles x Major/Minor', () => {
  // 1. Every single one of the 62 templates carries exact CLOSED/OPEN cadenceEnd matching final chord relRoot === 0.
  for (const id of TEMPLATE_ORDER) {
    const bp = buildBaseBlueprints(id);
    const actual = bp[bp.length - 1].relRoot === 0 ? 'CLOSED' : 'OPEN';
    assert.equal(templateCadenceEnd(id), actual, `${id} cadenceEnd tag must match actual final chord`);
  }

  // 2. All 10 (style x Major/Minor) 4/8-bar pools have full A, B, C, and CLOSED coverage.
  const styles = ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const;
  for (const style of styles) {
    for (const minor of [false, true]) {
      const pool = TEMPLATE_ORDER.filter((id) => {
        const b = TEMPLATE_META[id].bars;
        return (b === 4 || b === 8) && templateHasStyle(id, style) && isMinorTemplate(id) === minor;
      });
      assert.ok(pool.some((id) => templatePartRole(id) === 'A'), `${style}/${minor} missing A pool`);
      assert.ok(pool.some((id) => templatePartRole(id) === 'B'), `${style}/${minor} missing B pool`);
      assert.ok(pool.some((id) => templatePartRole(id) === 'C'), `${style}/${minor} missing C pool`);
      assert.ok(pool.some((id) => templateCadenceEnd(id) === 'CLOSED'), `${style}/${minor} missing CLOSED pool`);

      // Palette invariants across 20 deterministic seeds
      for (let s = 1; s <= 20; s++) {
        const pal = buildSongPalette(style, minor, s * 7919, 'auto', TEMPLATE_ORDER, (id) => TEMPLATE_META[id].bars);
        if (style === 'boombap') {
          assert.equal(pal.templateB, pal.templateA, 'boombap must keep B === A for Lo-Fi loop continuity');
        } else {
          assert.notEqual(pal.templateB, pal.templateA, `${style}/${minor} must enforce B !== A`);
        }
        assert.notEqual(pal.templateC, pal.templateA, `${style}/${minor} must enforce C !== A`);
        assert.notEqual(pal.templateC, pal.templateB, `${style}/${minor} must enforce C !== B`);
        assert.ok(
          pal.templateIntro === pal.templateA || pal.templateIntro === pal.templateB,
          'Intro must reuse A or B (no separate Intro pool)'
        );
        assert.ok([pal.templateA,pal.templateB].includes(pal.templateOutro), 'tail material must come from the palette');
      }
    }
  }

  // 3. All general forms across all styles, plus the jazz-only blues form.
  const styleGroove: Record<(typeof styles)[number], GrooveModeId> = {
    boombap: 'boombap',
    jazz: 'jazz',
    rnb: 'rnb',
    pop: 'pop',
    pianosong: 'pianosong_cinematic',
  };
  for (const style of styles) {
    for (const form of FORM_IDS) {
      if (form === 'jazz_blues' && style !== 'jazz') continue;
      for (const minor of [false, true]) {
        const res = generateProgression(makeConfig({
          template: '4536251',
          songAssembly: form,
          songMinor: minor,
          harmonyLayer: 'borrowed_connector',
          harmonyL2Mask: 7,
          groove: styleGroove[style],
          keyRootPc: minor ? 9 : 0,
          bassMode: 'on',
          drumsEnabled: true,
          drumFillEnabled: true,
          seed: 202604,
        }));
        assert.ok(res.songPalette, 'songPalette must be attached in assembled mode');
        assert.equal(res.songPalette!.form, form);
        assert.equal(res.songPalette!.isMinor, minor);
        assert.equal(res.totalBars, res.songPalette!.sections.reduce((s, sec) => s + sec.bars, 0));

        const planned = res.songPalette!.sections.flatMap(sec => sec.directives);
        assert.ok(res.drums.every(d => planned[d.bar-1].drum !== 'tacet'));
        assert.ok(res.bassNotes.every(n => planned[Math.floor(n.startBeat/4)].drum !== 'tacet'));
        assert.deepEqual(res.songPalette!.sections.filter(s => s.slotRef.length === 1).map(s => s.label),
          {standard:['A1','B1','A2','C','B2'],compact:['A1','C','B1'],rondo:['A1','B1','C','A2'],cycle_arc:['A1','A2','C','A3'],abcb:['A1','B1','C','B2'],jazz_blues:['A1','B1','C','A2']}[form]);

        // Outro resolves cleanly on tonic (CLOSED cadence, no turnaround dominant on final chord)
        const lastChord = res.chords[res.chords.length - 1];
        assert.equal(lastChord.rootPc, res.config.keyRootPc, `${style}/${form}/${minor} Outro must resolve on tonic`);

        // Zero dangling secondary dominants across all internal and cross-section boundaries
        for (let i = 0; i < res.chords.length - 1; i++) {
          const ch = res.chords[i];
          if (!ch.mutationReason?.startsWith('离调') && !ch.mutationReason?.startsWith('连接器')) continue;
          assert.ok((ch.chordScaleIntervals ?? 0) > 0, `L2 chord ${ch.symbol} must carry local scale`);
          if (ch.category === 'secondary_dominant') {
            const nxt = res.chords[i + 1];
            const resolves5th = (ch.rootPc + 5) % 12 === nxt.rootPc;
            const resolvesSub = (ch.rootPc + 11) % 12 === nxt.rootPc;
            assert.ok(resolves5th || resolvesSub, `${style}/${form} dangling dominant ${ch.symbol} -> ${nxt.symbol}`);
          }
        }
      }
    }
  }
});

test('A/B/C full-song native GNU C17 engine matches TypeScript arrangement bit-for-bit across all 5 styles and skeletons', { timeout: 15000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abc-c17-parity-'));
  try {
    fs.writeFileSync(path.join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    const bin = path.join(dir, 'c17_arrangement');
    const driverPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tests/c17_arrangement.c');
    execFileSync('gcc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', '-I', dir, driverPath, '-lm', '-o', bin]);

    const cases: Array<{ groove: GrooveModeId; form: 'auto' | 'standard' | 'compact' | 'jazz_head' | 'lofi_arc'; formCode: number; minor: boolean; seed: number }> = [
      { groove: 'pop', form: 'standard', formCode: 2, minor: false, seed: 202604 },
      { groove: 'pop', form: 'compact', formCode: 3, minor: true, seed: 202705 },
      { groove: 'rnb', form: 'standard', formCode: 2, minor: true, seed: 202806 },
      { groove: 'rnb', form: 'auto', formCode: 1, minor: false, seed: 202907 },
      { groove: 'jazz', form: 'jazz_head', formCode: 4, minor: false, seed: 203008 },
      { groove: 'jazz', form: 'jazz_head', formCode: 4, minor: true, seed: 203109 },
      { groove: 'boombap', form: 'lofi_arc', formCode: 5, minor: false, seed: 203210 },
      { groove: 'boombap', form: 'lofi_arc', formCode: 5, minor: true, seed: 203311 },
      { groove: 'pianosong_cinematic', form: 'standard', formCode: 2, minor: false, seed: 203412 },
      { groove: 'pianosong', form: 'compact', formCode: 3, minor: true, seed: 203513 },
    ];

    for (const tc of cases) {
      const cfg = makeConfig({
        template: '4536251',
        songAssembly: tc.form,
        songMinor: tc.minor,
        harmonyLayer: 'borrowed_connector',
        harmonyL2Mask: 7,
        groove: tc.groove,
        drumKitVariant: 0,
        popBKitProgram: 24,
        auditionTexture: 'groove_comp',
        keyRootPc: tc.minor ? 9 : 0,
        tempoBpm: 92,
        bassMode: 'on',
        drumsEnabled: true,
        drumFillEnabled: true,
        rhythmicDisplacement: true,
        seed: tc.seed,
      });
      const prog = generateProgression(cfg);
      const tsSum = arrangementChecksum(prog).toString(16).padStart(8, '0');
      const out = execFileSync(bin, [
        String(TEMPLATE_ORDER.indexOf(cfg.template)),
        String(GROOVE_MODE_META[cfg.groove].cIndex),
        '1', '0', String(cfg.tempoBpm), String(cfg.keyRootPc), String(cfg.seed),
        '1', '1', '0', '0', '1', '1',
        '2', '24', String(0x80 | 7), String(tc.formCode), tc.minor ? '2' : '1',
      ], { encoding: 'utf8' });
      const m = out.split('\n')[0].match(/score ([0-9a-f]{8})/);
      assert.equal(m?.[1], tsSum, `C17 parity mismatch on ${tc.groove}/${tc.form}/minor=${tc.minor}`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bass approaches transpose across all keys, including a semitone descent and a whole-tone neighbor', () => {
  for (let key = 0; key < 12; ++key) {
    const f = 36 + (key + 5) % 12, answer = f + (f <= 43 ? 7 : -5);
    const scale = afeRotateMask12(afeScaleMaskByName('Ionian'), key);
    // Test the whole upper-neighbor figure in every key within A1..B2.
    // In the high octave Bb/B would require C3/C#3. Keep the in-range
    // chord answer there instead of clipping either neighbor to B2.
    const lowF = f > 45 ? f - 12 : f;
    assert.equal(resolveSafeBassApproach(lowF, lowF-1, scale, lowF + (lowF <= 40 ? 7 : -5)), lowF+2);
    if (f > 45) assert.equal(resolveSafeBassApproach(f, f-1, scale, answer), answer);
    assert.equal(resolveSafeBassApproach(f, f+2, scale, answer), f+1);
    assert.equal(resolveSafeBassApproach(f, f-2, scale, answer), f-1);
    assert.equal(resolveSafeBassApproach(f, f+2, scale, answer, false), answer);
    const g = 36 + (key + 7) % 12, gAnswer = g + (g <= 43 ? 7 : -5);
    assert.equal(resolveSafeBassApproach(g, g-2, scale, gAnswer, false), gAnswer);
    const local = afeRotateMask12(afeScaleMaskByName('Altered'), f % 12);
    const step = resolveSafeBassApproach(f, f+5, local, answer);
    assert.ok(step > f && step < f+5 && (local & (1 << (step % 12))));
  }
});

test('performed bass, finger connections and pedal releases respect all 12 transpositions', () => {
  const heard = new Set<string>();
  for (const groove of GROOVE_MODES) {
    for (let key = 0; key < 12; ++key) {
      const cfg = makeConfig({groove, songAssembly:'auto', songMinor: !!(key % 2),
        keyRootPc:key, seed:40+key, afeNarrow: key % 3 === 0, drumKitVariant: key % 2 ? 1 : 0,
        bassMode:'on', rhythmicDisplacement:true, harmonyLayer:'borrowed_connector', harmonyL2Mask:7});
      const song = generateProgression(cfg);
      if (groove.startsWith('rnb') || groove.startsWith('pop')) {
        assertBassRegister(song);
      }
      if (groove === 'rnb_halftime') {
        assert.equal(song.bassProgram,35);
        assert.ok(midiMessages(exportProgressionToMidiBytes(song)).some(m => m.status === 0xb3 && m.key === 74 && m.value === 68));
      }
      for (const [i,ch] of song.chords.entries()) {
        const next = song.chords[i+1], pass = song.notes.filter(n => n.chordId === ch.id && n.articulation === 'passing');
        if (next?.timing && next.timing.gridStart < next.timing.scoreStart)
          assert.ok(song.bassNotes.filter(n => n.chordId === ch.id).every(n => n.startBeat+n.durationBeats <= next.beatStart));
        if (!pass.length) continue;
        heard.add(groove);
        assert.ok(song.arrangementPlan!.bars[ch.bar - 1].comp.allowPassing);
        assert.ok(next && next.symbol !== ch.symbol && ch.durationBeats >= 3 && !song.fillBars.includes(ch.bar));
        assert.ok(!ch.directive?.hold && !ch.directive?.bridgeBar && ch.directive?.drum !== 'drum_drop');
        const scale = afeAbsoluteChordScale(ch);
        assert.ok(pass.every(n => n.midi >= 48 && n.midi <= (cfg.afeNarrow ? 60 : 69)
          && (scale & (1 << (n.midi % 12))) && n.startBeat >= ch.beatStart && n.startBeat+n.durationBeats <= next.beatStart));
        // Passing notes must never clash against the chord's actual quality intervals (even on borrowed Layer-1 chords).
        const hasMin3 = ch.intervals.some(iv => iv % 12 === 3);
        const hasMaj3 = ch.intervals.some(iv => iv % 12 === 4);
        const hasDim5 = ch.intervals.some(iv => iv % 12 === 6);
        const hasMin7 = ch.intervals.some(iv => iv % 12 === 10);
        const hasMaj7 = ch.intervals.some(iv => iv % 12 === 11);
        const isDom = (hasMaj3 || !hasMin3) && hasMin7;
        for (const p of pass) {
          const rel = ((p.midi - ch.rootPc) % 12 + 12) % 12;
          assert.ok(!(rel === 1 && !isDom && !hasDim5), `${groove} ${ch.symbol} passing b9 clash ${p.midi}`);
          assert.ok(!(rel === 4 && hasMin3 && !hasMaj3), `${groove} ${ch.symbol} passing M3-on-minor clash ${p.midi}`);
          assert.ok(!(rel === 3 && hasMaj3 && !hasMin3 && !isDom), `${groove} ${ch.symbol} passing m3-on-major clash ${p.midi}`);
          assert.ok(!(rel === 11 && hasMin7 && !hasMaj7), `${groove} ${ch.symbol} passing M7-on-b7 clash ${p.midi}`);
          assert.ok(!(rel === 10 && hasMaj7 && !hasMin7), `${groove} ${ch.symbol} passing b7-on-M7 clash ${p.midi}`);
        }
        // First passing note must be a genuine moving pitch, never a duplicate of the immediately preceding chord block.
        const compNotes = song.notes.filter(n => n.chordId === ch.id && n.articulation !== 'passing');
        const lastCompOn = Math.max(...compNotes.map(n => n.startBeat), -1);
        const lastPitches = new Set(compNotes.filter(n => Math.abs(n.startBeat - lastCompOn) <= 0.08).map(n => n.midi));
        assert.ok(!lastPitches.has(pass[0].midi), `${groove} ${ch.symbol} repeated chord pitch ${pass[0].midi}`);
        assert.ok(pass.length <= (groove.startsWith('lofi') || groove === 'boombap' ? 1 : 3));
        assert.ok(song.pedals.filter(p => p.chordId === ch.id).every(p => p.endBeat <= pass[0].startBeat - 0.0399));
        const arrival = song.notes.filter(n => n.chordId === next.id);
        assert.ok(arrival.some(n => n.startBeat-arrival[0].startBeat <= 0.076 && Math.abs(n.midi-pass.at(-1)!.midi) <= 2));
      }
      for (const track of [song.notes, song.bassNotes]) {
        const off = new Map<number,number>();
        for (const n of track) {
          const start = Math.round(n.startBeat*480), end = Math.round((n.startBeat+n.durationBeats)*480);
          assert.ok(start > (off.get(n.midi) ?? -1) && end > start, groove + ' repeated MIDI key ' + n.midi);
          off.set(n.midi,end);
        }
      }
    }
  }
  assert.deepEqual(heard, new Set(['pop', 'pop_16th_ballad']),
    'only explicitly licensed regular Pop and Ballad scores may add a passing line');
});

test('repeated weak blocks retain two softer fingers and connected pairs keep at least 92% coverage', () => {
  const cfg = makeConfig({groove:'rnb', rhythmicDisplacement:false});
  const ch = generateProgression(cfg).chords[0];
  const chord = {...ch, symbol:'B9', rootPc:11, bassPc:11, intervals:[0,4,7,10,14], id:'block', beatStart:0, durationBeats:4, bar:1, timing:undefined};
  const blocks = [0,0.75,1.5,2].flatMap((beat,index) => [51,57,61].map(midi => ({
    id: index + '-' + midi, chordId:chord.id, hand:'RH' as const, midi, velocity:80,
    startBeat:beat, durationBeats:0.30,
  })));
  const {notes} = articulateComp(blocks,[chord],cfg,new Set(),false);
  assert.deepEqual(notes.filter(n => n.startBeat === 0.75).map(n => [n.midi,n.velocity]), [[51,72],[57,72]]);
  assert.equal(notes.filter(n => n.startBeat === 2).length,3);
  // Two consecutive eligible inter-attack intervals (the pocket's beat-two rest is measured separately).
  for (const [on,next] of [[0,0.75],[1.5,2]]) {
    const release = Math.max(...notes.filter(n => n.startBeat === on).map(n => n.startBeat+n.durationBeats));
    assert.ok(next-release <= 0.05 + 1e-8);
  }
  assert.ok(notes.filter(n => n.startBeat === 0.75).every(n => n.startBeat+n.durationBeats < 1.5));
});

test('non-jazz bass answers on the minor seventh of altered and half-diminished grips', () => {
  const cfg = makeConfig({groove:'rnb'});
  const source = generateProgression(cfg).chords[0];
  for (const quality of ['dom7_alt','h44_alt','m7b5'] as const) for (let key = 0; key < 12; ++key) {
    const chord = {...source, rootPc:key, bassPc:key, durationBeats:4, beatStart:0, timing:undefined,
      intervals:[...CHORD_QUALITY_REGISTRY[quality].intervals]};
    const {bassNotes} = generateBassTrack({chords:[chord], groove:'rnb', drumVariant:0, drumsEnabled:false,
      bassMode:'on', tempoBpm:88, keyRootPc:key, fillBarsSet:new Set(), warpBeat:b => b});
    const answer = bassNotes.find(n => n.intent === 'answer' && n.midi % 12 !== key);
    assert.ok(answer, quality);
    assert.equal(answer.midi % 12,(key+10) % 12,quality);
    assert.ok(answer.midi >= 33 && answer.midi <= 47);
  }
});

test('ballad/pianosong avoid full-beat chromatic bass clashes, rnb_halftime stripped intro sustains, and Pop/Ballad passing lines bloom cleanly', () => {
  // 1. PianoSong Cinematic & Pop 16th Ballad never emit out-of-scale chromatic bass on whole-step moves (e.g. Fmaj9 -> G9sus4).
  for (const groove of ['pianosong', 'pianosong_cinematic', 'pop_16th_ballad'] as const) {
    const song = generateProgression(makeConfig({
      groove, songAssembly: 'auto', keyRootPc: 0, seed: 42,
      bassMode: 'on', rhythmicDisplacement: true, harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7,
    }));
    for (const ch of song.chords) {
      const scale = afeAbsoluteChordScale(ch);
      for (const b of song.bassNotes.filter(n => n.chordId === ch.id)) {
        assert.ok((scale & (1 << (b.midi % 12))) !== 0, `${groove} bar ${ch.bar} ${ch.symbol} emitted out-of-scale bass ${b.midi}`);
      }
    }
  }

  // 2. rnb_halftime stripped intro bars sustain full root rather than choking before an unplayed beat-3 snare.
  for (const variant of [0, 1] as const) {
    const song = generateProgression(makeConfig({
      groove: 'rnb_halftime', songAssembly: 'auto', keyRootPc: 0, seed: 42,
      drumKitVariant: variant, bassMode: 'on', drumsEnabled: true, rhythmicDisplacement: true,
    }));
    const firstStripped = song.chords.find(c => c.directive?.drum === 'stripped' && c.durationBeats >= 3.7);
    assert.ok(firstStripped);
    const introBass = song.bassNotes.filter(b => b.chordId === firstStripped!.id);
    assert.equal(introBass.length, 1);
    assert.ok(introBass[0].durationBeats >= 3.5, `rnb_halftime kit ${variant} stripped bass chopped to ${introBass[0].durationBeats}`);
  }

  // 3. Pop produces genuine 2-note passing runs; Pop 16th Ballad preserves lower LH foundation and blooms beat-4 blocks >= 0.40b.
  const popSong = generateProgression(makeConfig({
    groove: 'pop', songAssembly: 'auto', keyRootPc: 0, seed: 1,
    bassMode: 'on', rhythmicDisplacement: true, harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7,
  }));
  const twoNotePopChords = popSong.chords.filter(ch =>
    popSong.notes.filter(n => n.chordId === ch.id && n.articulation === 'passing').length >= 2);
  assert.ok(twoNotePopChords.length >= 3, `expected >= 3 two-note passing runs in Pop AFE, got ${twoNotePopChords.length}`);
  const popSmoothSong = generateProgression(makeConfig({
    groove: 'pop', songAssembly: 'auto', keyRootPc: 0, seed: 42,
    bassMode: 'on', rhythmicDisplacement: true, harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7,
  }));
  const smoothPassCount = popSmoothSong.chords.filter(ch =>
    popSmoothSong.notes.filter(n => n.chordId === ch.id && n.articulation === 'passing').length >= 1).length;
  assert.ok(smoothPassCount >= 5, `expected >= 5 passing phrases on smooth Pop palette (seed 42), got ${smoothPassCount}`);

  const balladSong = generateProgression(makeConfig({
    groove: 'pop_16th_ballad', songAssembly: 'auto', keyRootPc: 0, seed: 2,
    bassMode: 'off', rhythmicDisplacement: true, harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7,
  }));
  let preservedFoundationCount = 0;
  for (const ch of balladSong.chords) {
    const pass = balladSong.notes.filter(n => n.chordId === ch.id && n.articulation === 'passing').sort((a, b) => a.startBeat - b.startBeat);
    if (!pass.length) continue;
    const comp = balladSong.notes.filter(n => n.chordId === ch.id && n.articulation !== 'passing');
    const lastAttackBeat = Math.max(...comp.map(n => n.startBeat));
    const lastAttack = comp.filter(n => Math.abs(n.startBeat - lastAttackBeat) <= 0.08);
    assert.ok(pass[0].startBeat - lastAttackBeat >= 0.40, `beat-4 block chopped to ${(pass[0].startBeat - lastAttackBeat).toFixed(2)}b`);
    if (lastAttack.some(n => n.startBeat + n.durationBeats > pass[0].startBeat + 0.2)) {
      preservedFoundationCount++;
    }
  }
  assert.ok(preservedFoundationCount > 0, 'expected selective lift to sustain lower LH foundation during ballad passing runs');
});

test('unique top-of-funnel Seed sandbox differentiates from Style down, supports invariant-locked rerolls, and matches GNU C17 bit-for-bit', { timeout: 30000 }, () => {
  // 1. Top-of-funnel coverage across 300 seeds: all 5 styles, 10 grooves, 12 keys, major/minor, all 5 song forms, kits, and COMP engines.
  const seenStyles = new Set<string>();
  const seenGrooves = new Set<string>();
  const seenKeys = new Set<number>();
  const seenModes = new Set<boolean>();
  const seenForms = new Set<string>();
  const seenDrums = new Set<number>();
  for (let s = 1; s <= 300; s++) {
    const snap = inspectSeedFunnel(s);
    assert.deepEqual(snap, inspectSeedFunnel(s), 'inspectSeedFunnel must be deterministic');
    const range = getGrooveBpmRange(snap.groove);
    assert.ok(snap.tempoBpm >= range.min && snap.tempoBpm <= range.max && snap.tempoBpm % 2 === 0);
    seenStyles.add(snap.style);
    seenGrooves.add(snap.groove);
    seenKeys.add(snap.keyRootPc);
    seenModes.add(snap.songMinor);
    seenForms.add(snap.songForm);
    seenDrums.add(snap.drumKitVariant);
  }
  assert.equal(seenStyles.size, 5);
  assert.equal(seenGrooves.size, 10);
  assert.equal(seenKeys.size, 12);
  assert.equal(seenModes.size, 2);
  assert.deepEqual(seenForms, new Set(FORM_IDS));
  assert.equal(seenDrums.size, 2);

  // 2. Style-layer domain separation: same seed across 5 pinned styles produces distinct lower-layer keys/tempos.
  const keySetSameSeed = new Set(
    (['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const).map((st) => inspectSeedFunnel(202604, st).keyRootPc)
  );
  assert.ok(keySetSameSeed.size >= 3, 'same seed across styles should branch independently from the style layer');

  // 3. Invariant-locked reroll: locking any single or multi-layer invariant returns a pure canonical Seed satisfying it.
  const multi = findSeedMatching(
    { style: 'rnb', groove: 'rnb_halftime', songMinor: true, keyRootPc: 2, songForm: 'abcb', drumKitVariant: 1 },
    202604
  );
  assert.ok(multi !== null);
  const multiSnap = inspectSeedFunnel(multi!);
  assert.equal(multiSnap.style, 'rnb');
  assert.equal(multiSnap.groove, 'rnb_halftime');
  assert.equal(multiSnap.songMinor, true);
  assert.equal(multiSnap.keyRootPc, 2);
  assert.equal(multiSnap.songForm, 'abcb');
  assert.equal(multiSnap.drumKitVariant, 1);

  // Over-constrained combination relaxes lower-priority old locks cleanly while keeping pinned invariants.
  const relaxed = findSeedWithRelaxation(
    {
      style: 'pop', groove: 'pop', keyRootPc: 4, songMinor: false, tempoBpm: 96, songForm: 'standard',
      introMode: 'half_strip', outroMode: 'plagal_cadence', dynamicArc: 'dramatic',
      templateA: 'canon', templateB: '4536251', templateC: 'pop_8_ballad_arc', drumKitVariant: 1,
    },
    202604,
    ['style', 'songMinor', 'templateA'],
    2000
  );
  assert.notEqual(relaxed.seed, null);
  const relaxedSnap = inspectSeedFunnel(relaxed.seed!);
  assert.equal(relaxedSnap.style, 'pop');
  assert.equal(relaxedSnap.songMinor, false);
  assert.equal(relaxedSnap.templateA, 'canon');

  // 4. Native GNU C17 parity: single integer `--seed <seed>` AND `--find-seed` match TS bit-for-bit!
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-funnel-c17-'));
  try {
    fs.writeFileSync(path.join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    const bin = path.join(dir, 'c17_arrangement');
    const driverPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tests/c17_arrangement.c');
    execFileSync('cc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', '-I', dir, driverPath, '-lm', '-o', bin]);

    // An independent host must be able to distinguish tuplets from swung offbeats.
    for (const seed of [6, 403]) {
      const { hits } = generateDrumScore(createArrangementPlan(resolveSeedToConfig(seed)));
      assert.ok(hits.some(h => h.unwarpedBeatInBar));
      const expected = hits.map(h => {
        const beat = (h.bar - 1) * 4 + h.straightBeatInBar;
        return [Math.round(beat * MIDI_PPQN), Math.round(beat * 60000), DRUM_GM_NOTE[h.piece],
          Number(!!h.unwarpedBeatInBar)].join(' ');
      });
      for (const width of [2, 4]) {
        const actual = execFileSync(bin, ['--written-drums', String(seed), String(width)], { encoding: 'utf8' });
        assert.deepEqual(actual.trim().split('\n'), expected, `#${seed} written drums, ${width} bars per page`);
      }
    }

    // Pick 15 seeds spanning all 5 styles & both config formats
    const testSeeds = [202604, 1, 2, 4, 5, 42, 51, 100, multi!];
    for (const style of ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const) {
      const s = findSeedMatching({ style }, 7000 + testSeeds.length * 13);
      assert.ok(s !== null);
      testSeeds.push(s!);
    }
    for (const seed of testSeeds) {
      const seeded = resolveSeedToConfig(seed);
      for (const complexity of ['seeded', 'complex', 'simple'] as const) {
        const cfg = complexity === 'seeded' ? seeded : { ...seeded, textureComplexity: complexity };
        const song = generateProgression(cfg);
        const expected = midiMessages(exportProgressionToMidiBytes(song))
          .filter(m => (m.status & 0xf0) === 0x90 || (m.status & 0xf0) === 0x80 || (m.status === 0xb2 && m.key === 64) || (m.status === 0xb3 && m.key === 74) || (m.status === 0xb4 && m.key === 11))
          .map(m => [m.tick, m.status, m.key, m.value].join(' ')).sort();
        expected.push('score ' + arrangementChecksum(song).toString(16).padStart(8, '0') + ' pc ' + song.drumProgram);
        expected.sort();
        const cArgs = ['--seed', String(seed)];
        if (complexity !== 'seeded') cArgs.push('-1', complexity === 'simple' ? '1' : '0');
        const plan = song.sectionPlan!;
        const expectedPlan = [
          ...plan.sections.map((s, i) => {
            const m = plan.modulation[i];
            return ['S', s.firstBar, s.lastBar, ['INTRO','VERSE','CHORUS','BRIDGE','OUTRO'].indexOf(s.role),
              s.repriseOf, s.firstSlot, s.slotCount, s.voiceMask, s.peakTier, Math.round(s.energy*100),
              ['none','gentle','buildup'].indexOf(s.seam), m.shift, m.targetPc, +m.minor, +m.continued, m.firstShiftedSlot, m.borrowScope].join(' ');
          }),
          ...plan.phrases.map(p => ['P', p.sectionIndex, p.firstBar, p.lastBar,
            ['open','half','authentic','climax'].indexOf(p.cadence)].join(' ')),
          ...plan.slots.map(t => ['T', t.sectionIndex, t.startTick, t.gridTick, t.durationTicks].join(' ')),
        ];
        const nativePlan = execFileSync(bin, ['--plan', ...cArgs.slice(1)], { encoding: 'utf8' });
        assert.deepEqual(nativePlan.trim().split('\n'), expectedPlan, 'section plan for seed ' + seed);
        const actual = execFileSync(bin, cArgs, { encoding: 'utf8' }).trim().split('\n').sort();
        assert.equal(actual.length, expected.length, `C17 --seed ${seed} (${complexity}) event count mismatch`);
        for (let i = 0; i < actual.length; i++) {
          assert.equal(actual[i], expected[i], `C17 --seed ${seed} (${complexity}) mismatch at line ${i}`);
        }
      }
    }

    // Verify C17 `find_seed_matching` finds the exact same canonical seed as TS `findSeedMatching`
    const searchCases: Array<{
      start: number;
      inv: Parameters<typeof findSeedMatching>[0];
      cArgs: number[];
    }> = [
      { start: 202604, inv: { style: 'rnb', groove: 'rnb_halftime', songMinor: true, keyRootPc: 2, songForm: 'abcb', drumKitVariant: 1 }, cArgs: [2, 5, 1, 2, 6, 1] },
      { start: 12345, inv: { style: 'pop', songMinor: false }, cArgs: [3, -1, 0, -1, -1, -1] },
      { start: 99991, inv: { style: 'jazz', groove: 'jazz_bossa', songForm: 'cycle_arc', drumKitVariant: 0 }, cArgs: [1, 3, -1, -1, 5, 0] },
      { start: 54321, inv: { style: 'pianosong', songMinor: true, keyRootPc: 9, songForm: 'rondo' }, cArgs: [4, -1, 1, 9, 4, -1] },
      { start: 77777, inv: { style: 'boombap', groove: 'lofi_halftime', songMinor: true, songForm: 'compact' }, cArgs: [0, 1, 1, -1, 3, -1] },
      { start: 77777, inv: { style: 'pop', textureComplexity: 'simple' }, cArgs: [3, -1, -1, -1, -1, -1, 1] },
      { start: 77777, inv: { style: 'pop', textureComplexity: 'complex' }, cArgs: [3, -1, -1, -1, -1, -1, 0] },
    ];
    for (const sc of searchCases) {
      const tsFound = findSeedMatching(sc.inv, sc.start);
      assert.ok(tsFound !== null);
      const out = execFileSync(bin, ['--find-seed', String(sc.start), ...sc.cArgs.map(String)], { encoding: 'utf8' }).trim();
      assert.equal(out, `found ${tsFound}`, `C17 find_seed_matching diverged on ${JSON.stringify(sc.inv)}`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('performed COMP retains guide tones through pickups, weak hits, split bars and CC64', () => {
  for (const seed of [924007, 208393, 105438, 113359, 11, 22, 33, 59, 60, 107, 153, 161]) {
    const song = generateProgression(resolveSeedToConfig(seed));
    const events: { tick: number; kind: number; midi: number; rh: boolean }[] = [];
    for (const n of song.notes) {
      const rh = n.hand === 'RH';
      events.push({ tick: Math.round(n.startBeat * 480), kind: 3, midi: n.midi, rh },
        { tick: Math.round((n.startBeat + n.durationBeats) * 480), kind: 1, midi: n.midi, rh });
    }
    for (const p of song.pedals) events.push(
      { tick: Math.round(p.startBeat * 480), kind: 2, midi: 0, rh: false },
      { tick: Math.round(p.endBeat * 480), kind: 0, midi: 0, rh: false });
    const sounding = new Map<number, boolean>(), down = new Set<number>();
    let pedal = false;
    for (const { kind, midi, rh } of events.sort((a,b) => a.tick-b.tick || a.kind-b.kind)) {
      if (kind === 0) {
        pedal = false;
        for (const pitch of sounding.keys()) if (!down.has(pitch)) sounding.delete(pitch);
      } else if (kind === 1) {
        down.delete(midi);
        if (!pedal) sounding.delete(midi);
      } else if (kind === 2) pedal = true;
      else {
        assert.ok(!down.has(midi) && !sounding.has(midi-1) && !sounding.has(midi+1), `seed ${seed} pitch ${midi}`);
        sounding.set(midi, rh);
        down.add(midi);
        const right = [...sounding].filter(([,hand]) => hand).map(([pitch]) => pitch);
        assert.ok(Math.max(...right) - Math.min(...right) <= 14, `seed ${seed} RH ${right}`);
      }
    }
    for (const ch of song.chords.filter(c => c.directive?.hold !== 2)) {
      const played = song.notes.filter(n => n.chordId === ch.id);
      if (isDropRest(ch)) { assert.equal(played.length, 0); continue; }
      const written = new Set(ch.intervals.map(iv => (iv + ch.rootPc) % 12));
      for (const iv of [[4,3,5,2].find(v => ch.intervals.includes(v)), [11,10,9].find(v => ch.intervals.includes(v))]) {
        if (iv !== undefined) assert.ok(played.some(n => n.articulation !== 'passing' && n.midi % 12 === (iv+ch.rootPc)%12),
          `seed ${seed} bar ${ch.bar}: ${ch.symbol} missing interval ${iv}`);
      }
      const colors = ch.intervals.filter(iv => [6,8,13,15,18,20].includes(iv));
      const heardColors = colors.filter(iv => played.some(n => n.articulation !== 'passing' && n.midi%12 === (iv+ch.rootPc)%12));
      if (ch.symbol.includes('7alt')) assert.ok(heardColors.length > 0, ch.symbol);
      else assert.deepEqual(heardColors, colors, ch.symbol);
      for (const n of played.filter(n => n.hand === 'RH')) {
        const pc = n.midi % 12;
        if (n.articulation === 'passing') {
          const contract = resolveChordKbContract(ch, song.config.keyRootPc, !!song.config.songMinor);
          assert.equal(contract.avoid & (1 << pc), 0, ch.symbol);
          for (const tone of [...written, ch.bassPc]) assert.ok(![1,11].includes((pc-tone+12)%12));
          if (ch.symbol === 'Badd9') assert.notEqual(pc, 9);
          if (ch.symbol === 'Ab7(b9)') assert.notEqual(pc, 8);
        } else assert.ok(written.has(pc));
        if (ch.intervals.some(iv => iv >= 13 && iv <= 15 && (iv+ch.rootPc)%12 === pc)) assert.ok(n.midi >= 52);
      }
    }
  }
});

test('performed Comp keeps the written fingers, moving lines and bass ownership on a four-beat Fmaj9', () => {
  // Measured on the performed notes, grouped by the unwarped strike. A roll
  // counts as one grip. Leading grace notes are separate from the grip.
  const fixtures: [GrooveModeId, number, number[], number[]?][] = [
    ['boombap', 1001, [3,3,2], [41,48,60]],
    ['boombap', 1005, [1,1,1,1,1]],
    ['lofi_halftime', 1011, [1,1,1,1,1]],
    ['lofi_halftime', 1012, [3,3], [41,48,57]],
    ['rnb', 1041, [1,1,1,3,1,1]],
    ['rnb_halftime', 1051, [3,1,1,1,1]],
    ['rnb_halftime', 1052, [2,2,2,2]],
    ['pop', 1061, [3,2,2,2], [41,48,53,55,57]],
    ['pop_16th_ballad', 1071, [1,1,1], [41,48,57]],
    ['pop_16th_ballad', 1074, [1,1,1,1,1,1]],
    ['pianosong', 1081, [2,1], [41,48,55,48]],
    ['pianosong', 1082, [1,1,1,1], [41,48,57,48]],
    ['pianosong', 1085, [3,1,1,1,1,1,1]],
    ['pianosong_cinematic', 1091, [1,1,1,1,1,1,1,1,1,1]],
    ['pianosong_cinematic', 1092, [3,3], [41,48,60,48]],
  ];
  for (const [groove, afePattern, widths, soloWave] of fixtures) {
    for (const bassMode of ['on','off'] as const) {
      const label = `${groove}/${afePattern} Bass ${bassMode}`;
      const song = generateProgression(makeConfig({ groove, afePattern, bassMode, drumFillEnabled: false }));
      const chord = song.chords[0];
      assert.equal(chord.symbol, 'Fmaj9');
      assert.equal(chord.durationBeats, 4);
      const bass = song.bassNotes.filter(n => n.chordId === chord.id);
      assert.equal(!!bass.length, bassMode === 'on', label);
      const attacks = new Map<number, number[]>(), left: number[] = [];
      for (const n of song.notes.filter(n => n.chordId === chord.id)) {
        assert.ok(n.midi <= 72 && n.durationBeats > 0, label);
        if ((n.compFlags ?? 0) & COMP_GRACE || n.articulation === 'passing') continue;
        if (n.hand === 'LH') { left.push(n.midi); continue; }
        const group = attacks.get(n.gridTick!) ?? [];
        group.push(n.midi);
        attacks.set(n.gridTick!, group);
      }
      const right = [...attacks.values()];
      assert.deepEqual(right.map(g => g.length), widths, label);
      for (let i = 1; i < right.length; ++i) {
        if (right[i].length === 1 && right[i-1].length === 1)
          assert.notEqual(right[i][0], right[i-1][0], label);
      }
      if (afePattern === 1091) assert.deepEqual(right.flat(), [55,64,69,55,64,69,55,64,69,64]);
      if (afePattern === 1052) assert.deepEqual(right.slice(-3), [[64,69],[55,64],[64,69]]);
      if (bassMode === 'off') {
        assert.deepEqual(left, soloWave ?? [36 + chord.bassPc], label);
      } else if (soloWave) {
        assert.ok(new Set(left).size >= 2 && left.every((m, i) => m !== left[i-1]), label);
        assert.ok(left.every(m => m >= Math.max(...bass.map(n => n.midi)) + 5 && m % 12 !== chord.bassPc), label);
      } else assert.deepEqual(left, [], label);
    }
  }
});

test('a returning LH avoids the previous RH release after performed timing moves the onset', () => {
  for (const [seed, bar] of [[1017,4], [1099,2], [286,46]]) {
    const song = generateProgression({ ...resolveSeedToConfig(seed), afePattern: 1083 });
    const ch = song.chords.find(c => c.bar === bar)!;
    const notes = song.notes.filter(n => n.chordId === ch.id);
    const left = notes.filter(n => n.hand === 'LH');
    assert.ok(new Set(left.map(n => n.midi)).size >= 2);
    const right = notes.filter(n => n.hand === 'RH');
    assert.ok(right.length > 0);
    for (const a of left) for (const b of right) {
      if (a.startBeat + a.durationBeats <= b.startBeat || b.startBeat + b.durationBeats <= a.startBeat) continue;
      assert.ok(![0,1,13,25].includes(Math.abs(a.midi - b.midi)), `seed ${seed} bar ${bar}: ${a.midi}/${b.midi}`);
    }
  }
});

test('harmony and bass-vs-comp audit invariants hold across all five styles', () => {
  const normPc = (n: number) => ((n % 12) + 12) % 12;

  // 1. Regression check on previously orphaned secondary-dominant seam seeds (#112259, #502152, #153739, #169675)
  for (const seed of [112259, 502152, 153739, 169675]) {
    const song = generateProgression(resolveSeedToConfig(seed));
    for (let i = 0; i < song.chords.length - 1; i++) {
      const ch = song.chords[i];
      const next = song.chords[i + 1];
      const hasDom = ch.intervals.some(iv => iv % 12 === 4) && ch.intervals.some(iv => iv % 12 === 10);
      if (ch.category === 'secondary_dominant' && hasDom) {
        const ok = normPc(ch.rootPc + 5) === next.rootPc || normPc(ch.rootPc + 11) === next.rootPc || ch.rootPc === next.rootPc;
        assert.ok(ok, `seed #${seed} bar${ch.bar} ${ch.symbol} -> ${next.symbol} unresolved secondary dominant`);
      }
    }
  }

  // 2. Broad 50-song Seed-Funnel audit (10 canonical seeds per style x 5 styles)
  const styles = ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const;
  for (let sIdx = 0; sIdx < styles.length; sIdx++) {
    const style = styles[sIdx];
    let cursor = 1000 + sIdx * 10000;
    for (let k = 0; k < 10; k++) {
      const seed = findSeedMatching({ style }, cursor)!;
      cursor = seed + 97;
      const song = generateProgression(resolveSeedToConfig(seed));

      for (const ch of song.chords) {
        // 2a. Authored explicit chordScaleIntervals must contain every declared chord tone
        if (ch.chordScaleIntervals) {
          for (const iv of ch.intervals) {
            assert.ok(
              (ch.chordScaleIntervals & (1 << normPc(iv))) !== 0,
              `#${seed} ${ch.symbol} scale 0x${ch.chordScaleIntervals.toString(16)} missing iv ${iv}`
            );
          }
        }

        const cBass = song.bassNotes.filter(b => b.chordId === ch.id).sort((a, b) => a.startBeat - b.startBeat);
        const cComp = song.notes.filter(n => n.chordId === ch.id);
        const cNonPass = cComp.filter(n => n.articulation !== 'passing');
        const chordPcMask = ch.intervals.reduce((m, iv) => m | (1 << normPc(ch.rootPc + iv)), 0) | (1 << ch.bassPc);
        const isDomB9 = ch.intervals.some(iv => iv % 12 === 4) &&
          ch.intervals.some(iv => iv % 12 === 10) &&
          ch.intervals.some(iv => iv % 12 === 1);

        // 2b. First bass stroke of chord must anchor on written bassPc
        if (cBass.length > 0) {
          assert.equal(normPc(cBass[0].midi), ch.bassPc, `#${seed} bar${ch.bar} ${ch.symbol} wrong bass entry`);
        }

        // 2c. Non-hold-continuation chords must not be silent in AFE COMP
        if (isDropRest(ch)) {
          assert.equal(cBass.length + cComp.length, 0);
        } else if (ch.directive?.hold !== 2) {
          assert.ok(cComp.length > 0, `#${seed} bar${ch.bar} ${ch.symbol} silent in AFE COMP`);
        }

        // 2d. Solo piano slash chords must voice their written slash bass as the lowest COMP note
        if (cBass.length === 0 && ch.bassPc !== ch.rootPc && cNonPass.length > 0) {
          const lowest = Math.min(...cNonPass.map(n => n.midi));
          assert.equal(normPc(lowest), ch.bassPc, `#${seed} bar${ch.bar} ${ch.symbol} solo slash bass missing`);
        }

        // 2e. AFE COMP written non-passing notes (including crushed graces) must stay on chord tones
        for (const n of cNonPass) {
          assert.ok((chordPcMask & (1 << normPc(n.midi))) !== 0, `#${seed} bar${ch.bar} ${ch.symbol} out-of-chord ${n.midi}`);
        }

        // 2f. AFE COMP internal b9 & low m2/M2 hygiene
        for (let a = 0; a < cNonPass.length; a++) {
          for (let b = a + 1; b < cNonPass.length; b++) {
            const na = cNonPass[a], nb = cNonPass[b];
            const ov = Math.min(na.startBeat + na.durationBeats, nb.startBeat + nb.durationBeats) -
              Math.max(na.startBeat, nb.startBeat);
            if (ov <= 0.06) continue;
            const lo = Math.min(na.midi, nb.midi), hi = Math.max(na.midi, nb.midi), diff = hi - lo;
            const allowRootB9 = isDomB9 && normPc(lo) === ch.rootPc && normPc(hi) === normPc(ch.rootPc + 1);
            assert.ok(!((diff === 13 || diff === 25) && !allowRootB9), `#${seed} bar${ch.bar} ${ch.symbol} internal b9 ${lo}+${hi}`);
            assert.ok(diff !== 1, `#${seed} bar${ch.bar} ${ch.symbol} low m2 ${lo}+${hi}`);
            assert.ok(!(diff === 2 && lo < 50), `#${seed} bar${ch.bar} ${ch.symbol} low M2 ${lo}+${hi}`);
          }
        }

        // 2g. Bass vs COMP register clearance & b9 hygiene
        for (const b of cBass) {
          for (const n of cComp) {
            const ov = Math.min(b.startBeat + b.durationBeats, n.startBeat + n.durationBeats) -
              Math.max(b.startBeat, n.startBeat);
            if (ov <= 0.06) continue;
            assert.ok(n.midi > b.midi, `#${seed} bar${ch.bar} ${ch.symbol} COMP ${n.midi} <= BASS ${b.midi}`);
            const diff = n.midi - b.midi;
            const allowRootB9 = isDomB9 && normPc(b.midi) === ch.rootPc && normPc(n.midi) === normPc(ch.rootPc + 1);
            if (n.articulation === 'passing') {
              assert.ok(!((diff === 13 || diff === 25) && !allowRootB9), `#${seed} bar${ch.bar} ${ch.symbol} passing b9 ${b.midi}+${n.midi}`);
            } else if (style !== 'jazz') {
              assert.ok(!((diff === 13 || diff === 25) && !allowRootB9), `#${seed} bar${ch.bar} ${ch.symbol} bass-comp b9 ${b.midi}+${n.midi}`);
            }
          }
        }
      }
    }
  }
});

test('AFE bassless and solo-piano modes always ground every chord with clean LH root/slash bass (36..47)', () => {
  const cases = [
    { groove: 'boombap', drumsEnabled: true, bassMode: 'off', afeNarrow: false },
    { groove: 'lofi_halftime', drumsEnabled: true, bassMode: 'off', afeNarrow: false },
    { groove: 'rnb', drumsEnabled: true, bassMode: 'off', afeNarrow: false },
    { groove: 'rnb_halftime', drumsEnabled: true, bassMode: 'off', afeNarrow: false },
    { groove: 'pop', drumsEnabled: false, bassMode: 'off', afeNarrow: false },
    { groove: 'pop_16th_ballad', drumsEnabled: false, bassMode: 'off', afeNarrow: false },
    { groove: 'pianosong', drumsEnabled: false, bassMode: 'auto', afeNarrow: false },
    { groove: 'rnb', drumsEnabled: true, bassMode: 'off', afeNarrow: true },
    { groove: 'pop', drumsEnabled: false, bassMode: 'off', afeNarrow: true },
    { groove: 'pianosong', drumsEnabled: false, bassMode: 'auto', afeNarrow: true },
  ] as const;

  let cursor = 4100;
  for (const c of cases) {
    const seed = findSeedMatching({ groove: c.groove }, cursor)!;
    assert.ok(seed !== null, `seed found for ${c.groove}`);
    cursor = seed + 1;
    const base = resolveSeedToConfig(seed);
    for (const complexity of ['complex', 'simple'] as const) {
      const p = generateProgression({
        ...base,
        drumsEnabled: c.drumsEnabled,
        bassMode: c.bassMode,
        afeNarrow: c.afeNarrow,
        textureComplexity: complexity,
      });
      assert.equal(p.bassNotes.length, 0, `${c.groove} (${complexity}) should have no standalone Bass track`);

      const byMidi = new Map<number, Array<{ start: number; end: number }>>();
      for (const n of p.notes) {
        const arr = byMidi.get(n.midi) ?? [];
        arr.push({ start: n.startBeat, end: n.startBeat + n.durationBeats });
        byMidi.set(n.midi, arr);
      }
      for (const [midi, arr] of byMidi.entries()) {
        arr.sort((a, b) => a.start - b.start);
        for (let i = 1; i < arr.length; i++) {
          assert.ok(arr[i].start >= arr[i - 1].end - 1e-4, `${c.groove} (${complexity}) midi ${midi} overlap`);
        }
      }

      for (const ch of p.chords) {
        if (ch.directive?.hold) continue;
        const pool = p.notes.filter(n => n.chordId === ch.id && n.articulation !== 'passing');
        if (isDropRest(ch)) { assert.equal(pool.length, 0); continue; }
        assert.ok(pool.length >= 2, `${c.groove} (${complexity}) bar${ch.bar} ${ch.symbol} must emit LH+RH notes`);
        const lowest = Math.min(...pool.map(n => n.midi));
        assert.equal(lowest % 12, ch.bassPc, `${c.groove} (${complexity}) bar${ch.bar} ${ch.symbol} lowest ${lowest} != bassPc ${ch.bassPc}`);
        assert.ok(
          pool.some(n => n.hand === 'LH' && n.midi >= 36 && n.midi <= 47 && n.midi % 12 === ch.bassPc),
          `${c.groove} (${complexity}) bar${ch.bar} ${ch.symbol} missing LH bass anchor in 36..47`
        );
        if (c.afeNarrow) {
          assert.ok(
            pool.every(n => n.hand !== 'RH' || n.midi <= 60),
            `${c.groove} (${complexity}) narrow RH exceeded C4 (60)`
          );
        }
        const isDomB9 = ch.intervals.includes(4) && ch.intervals.includes(10) && ch.intervals.some(iv => iv % 12 === 1);
        for (let i = 0; i < pool.length; i++) {
          for (let j = i + 1; j < pool.length; j++) {
            const a = pool[i], b = pool[j];
            const ov = Math.min(a.startBeat + a.durationBeats, b.startBeat + b.durationBeats) - Math.max(a.startBeat, b.startBeat);
            if (ov < 0.05) continue;
            const lo = Math.min(a.midi, b.midi), hi = Math.max(a.midi, b.midi);
            const diff = hi - lo;
            assert.ok(diff !== 1, `${c.groove} (${complexity}) bar${ch.bar} low m2 ${lo}+${hi}`);
            assert.ok(!(diff === 2 && lo < 50), `${c.groove} (${complexity}) bar${ch.bar} low M2 ${lo}+${hi}`);
            if (diff === 13 || diff === 25) {
              const allowedDom = isDomB9 && lo % 12 === ch.rootPc && hi % 12 === (ch.rootPc + 1) % 12;
              assert.ok(allowedDom, `${c.groove} (${complexity}) bar${ch.bar} ${ch.symbol} b9 clash ${lo}+${hi}`);
            }
          }
        }
      }
    }
  }
});

test('simple vs complex 2-tier texture preserves harmony and 3-piece band while cleanly separating COMP, Bass, and Drum density', () => {
  // Style-authentic PAD policy: Jazz never forces synth PAD; other styles reserve style-fit PAD.
  assert.equal(STYLE_PAD_PCT[STYLES.indexOf('jazz')], 0);
  for (const s of ['boombap', 'rnb', 'pop', 'pianosong'] as const) {
    assert.ok(STYLE_PAD_PCT[STYLES.indexOf(s)] > 0, `${s} should support style-fit PAD reservation`);
  }

  const totals = [0, 0, 0];
  for (const groove of GROOVE_MODES) {
    const style = GROOVE_MODE_META[groove].bankGroove;
    const seed = findSeedMatching({ groove }, 6000)!;
    assert.ok(seed !== null, `seed found for ${groove}`);
    const base = resolveSeedToConfig(seed);
    const complex = generateProgression({ ...base, textureComplexity: 'complex' });
    const simple = generateProgression({ ...base, textureComplexity: 'simple' });

    // 1. Harmony is 100% invariant between Simple and Complex
    assert.equal(simple.chords.length, complex.chords.length, `${groove} chord count changed`);
    for (let i = 0; i < complex.chords.length; i++) {
      assert.equal(simple.chords[i].symbol, complex.chords[i].symbol, `${groove} chord[${i}] symbol mutated`);
      // Written harmony and Bass entrances are invariant. An accepted Comp
      // anticipation depends on whether that particular score has a pickup.
      const a = simple.arrangementPlan!.slots[i], b = complex.arrangementPlan!.slots[i];
      const written = (s: typeof a) => [s.timing.scoreStart, s.timing.scoreDuration, s.timing.bassGridStart,
        s.harmony.tsdFunction, s.harmony.mustResolve, s.harmony.localTonalCenterPc, s.harmony.appliedLength,
        s.harmony.appliedTargetMinor, s.harmony.chordScaleIntervals, s.harmony.compGuide, s.harmony.bassDirection];
      assert.deepEqual(written(a), written(b), `${groove} changed slot ${i}`);
      if (simple.chords[i].beatStart !== complex.chords[i].beatStart) {
        assert.ok(a.pickup === 'comp' || b.pickup === 'comp');
        assert.ok(Math.abs(a.timing.gridStart - b.timing.gridStart) <= 0.5);
      }
    }

    // 2. Band styles always retain all 3 instruments in both Simple and Complex
    assert.ok(simple.notes.length > 0 && complex.notes.length > 0, `${groove} COMP active`);
    if (style !== 'pianosong') {
      assert.ok(simple.drums.length > 0 && complex.drums.length > 0, `${groove} Drums active`);
      assert.ok(simple.bassNotes.length > 0 && complex.bassNotes.length > 0, `${groove} Bass active`);
    }

    // 3. Simple mode suppresses passing runs and reduces density across COMP, Bass, and Drums
    assert.equal(
      simple.notes.filter(n => n.articulation === 'passing').length,
      0,
      `${groove} simple mode must have 0 passing runs`
    );
    // A shorter fill may expose extra written notes. Measure the whole sample,
    // and check each song's instructions and pattern identity directly.
    const light = simple.arrangementPlan!.bars, full = complex.arrangementPlan!.bars;
    assert.deepEqual(light.map(b => b.comp.pattern), full.map(b => b.comp.pattern));
    assert.ok(light.some(b => b.drumSparse) && light.some(b => !b.drumSparse));
    assert.ok(light.some(b => b.comp.density & 128) && light.some(b => !(b.comp.density & 128)));
    assert.ok(full.every(b => !b.drumSparse && !(b.comp.density & 128)));
    assert.ok(light.every(b => !b.comp.allowPassing));
    totals[0] += complex.notes.length - simple.notes.length;
    totals[1] += complex.bassNotes.length - simple.bassNotes.length;
    totals[2] += complex.drums.length - simple.drums.length;

    // 4. Zero silent non-hold chords in Simple mode & permanent C3-C5 (48..72) RH register contract
    for (const ch of simple.chords) {
      if (ch.directive?.hold) continue;
      if (isDropRest(ch)) { assert.ok(!simple.notes.some(n => n.chordId === ch.id)); continue; }
      assert.ok(
        simple.notes.some(n => n.chordId === ch.id),
        `${groove} simple mode bar${ch.bar} ${ch.symbol} went silent`
      );
    }
    for (const [label, song] of [['simple', simple], ['complex', complex]] as const) {
      for (const n of song.notes) {
        if (n.hand !== 'RH') continue;
        assert.ok(
          n.midi >= 48 && n.midi <= 72,
          `${groove}/${label} RH note ${n.midi} violated C3-C5 (48..72)`
        );
      }
    }
  }

  assert.ok(totals.every(delta => delta > 0), 'expected a lighter band across the ten grooves: ' + totals);
  // Button hold ending in B major (rootPc=11) must also stay strictly <= C5 (72)
  const bButton = generateProgression({
    ...resolveSeedToConfig(findSeedMatching({ groove: 'pop', keyRootPc: 11, songMinor: false }, 1)!),
    outroMode: 'button',
  });
  for (const n of bButton.notes) {
    if (n.hand === 'RH') {
      assert.ok(n.midi >= 48 && n.midi <= 72, `B-major button RH note ${n.midi} exceeded C3-C5 (48..72)`);
    }
  }
});

test('M1-M5 musicality: stripped rimshot, drive escalation, natural rolls, multi-contour walking, and SAM5504 pure MIDI polish', () => {
  // 1. Pop A1 stripped uses side_stick with ZERO misplaced Crash, while B2 climax drives tambourine & ride
  const popSong = generateProgression(resolveSeedToConfig(113867));
  const strippedPopBars = new Set<number>();
  const climaxPopBars = new Set<number>();
  let popBar = 1;
  for (const sec of popSong.songPalette!.sections) {
    for (let b = 0; b < sec.bars; b++) {
      if (sec.directives[b].drum === 'stripped') strippedPopBars.add(popBar + b);
      if (sec.directives[b].drum === 'drive' && sec.directives[b].energy >= 0.91) climaxPopBars.add(popBar + b);
    }
    popBar += sec.bars;
  }
  assert.ok(strippedPopBars.size > 0 && climaxPopBars.size > 0);
  const strippedDrums = popSong.drums.filter(d => strippedPopBars.has(d.bar));
  assert.ok(strippedDrums.some(d => d.piece === 'side_stick'), 'Pop stripped verse should play intimate side_stick');
  assert.equal(strippedDrums.filter(d => d.piece === 'crash').length, 0, 'Pop stripped verse must not fire Crash');
  assert.ok(popSong.drums.some(d => climaxPopBars.has(d.bar) && d.piece === 'tambourine'), 'Pop B2 climax should layer tambourine');

  // 2. AFE PianoSong emits natural wrist micro-rolls (8..14ms) and stays strictly <= C5 (72)
  const psSong = generateProgression(resolveSeedToConfig(10920));
  let rolledPairs = 0;
  for (let i = 1; i < psSong.notes.length; i++) {
    const dt = Math.round((psSong.notes[i].startBeat - psSong.notes[i - 1].startBeat) * 480);
    if (dt >= 4 && dt <= 36) rolledPairs++;
  }
  assert.ok(rolledPairs >= 10, `PianoSong should emit natural wrist micro-rolls (got ${rolledPairs})`);

  // 3. Jazz stripped bars play True 2-Feel (2..3 hits/bar) and walking bars use multiple melodic contours
  const jzSong = generateProgression(resolveSeedToConfig(42596));
  const jzStripped = new Set<number>();
  let jzBar = 1;
  for (const sec of jzSong.songPalette!.sections) {
    for (let b = 0; b < sec.bars; b++) {
      if (sec.directives[b].drum === 'stripped') jzStripped.add(jzBar + b);
    }
    jzBar += sec.bars;
  }
  for (const b of jzStripped) {
    const hits = jzSong.bassNotes.filter(n => Math.floor(n.startBeat / 4) + 1 === b);
    assert.ok(hits.length >= 2 && hits.length <= 3, `Jazz stripped bar ${b} should be 2-Feel (got ${hits.length})`);
  }

  // 4. SAM5504 Pure MIDI Polish: Rhodes CC93 Chorus, Lo-Fi CC74 breath, Outro Ritardando
  const lofiSong = generateProgression(resolveSeedToConfig(18839));
  const lofiMsgs = midiMessages(exportProgressionToMidiBytes(lofiSong));
  assert.ok(!lofiMsgs.some(m => (m.status & 0xf0) === 0xb0 && [10, 73].includes(m.key)));
  assert.ok(lofiMsgs.some(m => m.status === 0xb2 && m.key === 93 && m.value === 32), 'Lo-Fi Rhodes CC93 chorus');
  const lofiCc74 = new Set(lofiMsgs.filter(m => m.status === 0xb2 && m.key === 74).map(m => m.value));
  assert.ok(lofiCc74.size >= 2, `Lo-Fi should breathe CC74 across Intro/Drop/Outro (got ${[...lofiCc74]})`);

  const slowJam = generateProgression(resolveSeedToConfig(34677));
  const sjMsgs = midiMessages(exportProgressionToMidiBytes(slowJam));
  assert.ok(!sjMsgs.some(m => (m.status & 0xf0) === 0xe0), 'the hardware performance profile excludes pitch bends');

  const psTracks = midiTracks(exportProgressionToMidiBytes(psSong, 1));
  const tempoEvents = psTracks[0].meta.filter(m => m.type === 0x51);
  assert.ok(tempoEvents.length >= 2, `PianoSong non-looping ending should emit Outro Ritardando tempo curve (got ${tempoEvents.length})`);
});

test('3-step harmony pipeline: Step 1 pool -> Step 2 cooled borrow/tonicize -> Step 3 universal final connectors', () => {
  // Check the exact seeds that previously exhibited circus stacking (#15161), dangling V/V (#21910),
  // rich_colored orphan seam dominant (#10397), duplicate seam chords (#33820), broken 1st-inv bass (#14367),
  // and buildup-overwritten passing dim7 (#87022, #38920, #223419, #468506).
  const auditSeeds = [15161, 21910, 10397, 33820, 14367, 12382, 17543, 36202, 56846, 65977, 87022, 38920, 223419, 468506];
  const hasDom7 = (ivs: number[]) => ivs.some(v => v % 12 === 4) && ivs.some(v => v % 12 === 10);
  for (const seed of auditSeeds) {
    const song = generateProgression(resolveSeedToConfig(seed));
    const st = song.stats;
    assert.equal(
      (st.step1BaseCount ?? 0) +
        (st.step2BorrowCount ?? 0) +
        (st.step2TonicizeCount ?? 0) +
        (st.step2PassingCount ?? 0) +
        (st.step3ConnectorCount ?? 0),
      st.totalChords,
      `#${seed} 3-step counts must partition totalChords`
    );
    assert.equal(st.step3ConnectorCount, song.chords.filter(c => c.harmonyStep === 3).length);
    const reference = generateProgression({...song.config, harmonyL2Mask: 3});
    for (const [i, c] of song.chords.entries()) {
      if (c.harmonyStep === 3 || song.chords[i+1]?.cycleIndex === c.cycleIndex) continue;
      assert.equal(c.symbol, reference.chords.filter(x => x.cycleIndex === c.cycleIndex).at(-1)?.symbol);
    }
    const secEndBars: number[] = [];
    let barAcc = 0;
    for (const sec of song.songPalette!.sections) {
      barAcc += sec.bars;
      secEndBars.push(barAcc);
    }
    for (let i = 0; i < song.chords.length - 1; i++) {
      const a = song.chords[i], b = song.chords[i + 1];
      const rootDiff = (b.rootPc - a.rootPc + 12) % 12;
      const bassDiff = (b.bassPc - a.bassPc + 12) % 12;
      assert.ok(!a.roman.includes('(3转)'), `#${seed} erroneous (3转) label on ${a.symbol}`);
      if (a.roman.includes('(1转)')) {
        assert.equal(bassDiff, 1, `#${seed} 1st-inversion leading bass ${a.symbol} -> ${b.symbol} must step +1st`);
      }
      if (a.harmonyStep === 3) {
        const secEndBar = secEndBars[a.cycleIndex];
        assert.equal(a.bar, secEndBar, `#${seed} Step-3 connector ${a.symbol} at bar ${a.bar} must live ONLY on section end bar ${secEndBar}`);
      }
      if (a.cycleIndex !== b.cycleIndex && a.harmonyStep === 3) {
        assert.notEqual(a.symbol, b.symbol, `#${seed} cross-section duplicate chord ${a.symbol} -> ${b.symbol}`);
      }
      if (a.borrowScope === BorrowScope.Local && b.step2Module === 'M1_tonicize' && a.bar === b.bar) {
        assert.equal(a.timing!.scoreDuration, 2);
        assert.equal(b.timing!.scoreDuration, 2);
        assert.equal(b.mustResolve, true);
        assert.ok(!a.roman.startsWith('iv') && !a.roman.startsWith('bVII'));
      }
      if (a.harmonyStep === 2 && a.step2Module !== 'M2_borrow' && a.category === 'secondary_dominant') {
        assert.ok(!(b.intervals.includes(3) && b.intervals.includes(6)), `#${seed} Step-2 tonicize into diminished ${b.symbol}`);
      }
      if (a.harmonyStep && a.harmonyStep >= 2 && a.step2Module !== 'M2_borrow' && a.category === 'secondary_dominant' && hasDom7(a.intervals)) {
        assert.ok(rootDiff === 5 || rootDiff === 11, `#${seed} dangling Step-${a.harmonyStep} dominant ${a.symbol} -> ${b.symbol}`);
      }
      if (a.harmonyStep === 2 && a.roman === '#dim7→') {
        assert.equal(bassDiff, 1, `#${seed} Step-2 passing dim7 ${a.symbol} -> ${b.symbol} must ascend +1st in bass`);
        assert.notEqual(song.songPalette!.style, 'boombap', `#${seed} Lo-Fi must not emit Step-2 passing dim7`);
      }
      // AFE Contract 1 sticker checks on every chord
      assert.ok(a.tsdFunction === 'T' || a.tsdFunction === 'S' || a.tsdFunction === 'D', `#${seed} missing TSD sticker on ${a.symbol}`);
      if (a.appliedLength && a.appliedLength > 0) {
        assert.equal(a.localTonalCenterPc, b.rootPc, `#${seed} applied chord ${a.symbol} localTonalCenterPc must match target ${b.symbol}`);
        assert.equal(a.mustResolve, true, `#${seed} applied chord ${a.symbol} mustResolve must be true`);
      }
    }
  }
});

test('V2.1 harmony coloring (M1/M2/M3), natural Step-3 connectors, and AFE Contract 1 downstream stickers', () => {
  const byStyle = (groove: 'boombap' | 'jazz' | 'rnb' | 'pop' | 'pianosong') =>
    generateProgression(makeConfig({
      template: '4536251', groove, keyRootPc: 0, tempoBpm: 90,
      seed: 202604, harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7,
      secondaryDominantProb: 0.3, modalInterchangeProb: 0.3, rhythmicDisplacement: false,
    }));

  const lofi = byStyle('boombap');
  const jazz = byStyle('jazz');
  const rnb = byStyle('rnb');
  const pop = byStyle('pop');
  const piano = byStyle('pianosong');

  // 1. True-bass protection: NO style inserts V/V before slash-bass Bar 2 G(add9)/F!
  for (const [name, p] of [['lofi', lofi], ['jazz', jazz], ['rnb', rnb], ['pop', pop], ['piano', piano]] as const) {
    assert.equal(p.chords[0].symbol, 'Fmaj9', `${name} must preserve Bar 1 Fmaj9`);
    assert.equal(p.chords[0].durationBeats, 4, `${name} must not split Bar 1 before slash G(add9)/F`);
    assert.equal(p.chords[1].symbol, 'G(add9)/F', `${name} must preserve Bar 2 G(add9)/F`);
  }

  // 2. Clean style tension table & full-bar breathing:
  // Pop & PianoSong: NO harsh b13/b9/subV7 on M1; epic bVI -> bVII -> I local borrow on Bars 5-6!
  // Lo-Fi (3A): warm E7(b13) M1 (zero fake sus4!), two-bar Fm9 | Bb13 backdoor, root-pos C9 turnaround!
  assert.ok(pop.chords.some(c => c.symbol === 'E7' && c.harmonyStep === 2 && c.step2Module === 'M1_tonicize'));
  assert.ok(!pop.chords.some(c => c.symbol.includes('b13') || c.symbol.includes('b9') || c.roman === 'subV7'));
  assert.ok(pop.chords.some(c => c.bar === 5 && c.symbol === 'Abmaj9' && c.durationBeats === 4));
  assert.ok(pop.chords.some(c => c.bar === 6 && c.symbol === 'Bbadd9' && c.durationBeats === 4));
  assert.ok(lofi.chords.some(c => c.bar === 3 && c.symbol === 'E7(b13)' && c.durationBeats === 4));
  assert.ok(lofi.chords.some(c => c.bar === 5 && c.symbol === 'Fm9' && c.durationBeats === 4));
  assert.ok(lofi.chords.some(c => c.bar === 6 && c.symbol === 'Bb13' && c.durationBeats === 4 && c.borrowedSource === 'backdoor_dominant'));
  assert.ok(lofi.chords.some(c => c.bar === 8 && c.symbol === 'C9' && c.durationBeats === 2 && c.bassPc === 0), 'Lo-Fi Step 3 uses warm root-pos C9');

  // 3. Two-bar paired M2 borrows (8 full beats of breathing!):
  // R&B: Fm9 (4b) | Bb13 (4b); Jazz: Fm9 (4b) | Bb9(#11) (4b); PianoSong: Dm7(b5) (4b) | G7(b9) (4b)
  assert.ok(rnb.chords.some(c => c.bar === 5 && c.symbol === 'Fm9' && c.durationBeats === 4 && c.borrowedFrom === 'parallel minor iv'));
  assert.ok(rnb.chords.some(c => c.bar === 6 && c.symbol === 'Bb13' && c.durationBeats === 4 && c.borrowedSource === 'backdoor_dominant'));
  assert.ok(jazz.chords.some(c => c.bar === 5 && c.symbol === 'Fm9' && c.durationBeats === 4));
  assert.ok(jazz.chords.some(c => c.bar === 6 && c.symbol === 'Bb9(#11)' && c.durationBeats === 4 && c.borrowedSource === 'backdoor_dominant'));
  assert.ok(piano.chords.some(c => c.bar === 3 && c.symbol === 'E7' && c.bassPc === 4 && c.durationBeats === 4), 'PianoSong M1 avoids F->G# aug-2nd bass leap');
  assert.ok(piano.chords.some(c => c.bar === 5 && c.symbol === 'Dm7(b5)' && c.durationBeats === 4));
  assert.ok(piano.chords.some(c => c.bar === 6 && c.symbol === 'G7(b9)' && c.durationBeats === 4));

  // 4. Step 3 natural repeated-tonic Bar 8 connectors + AFE Contract 1 stickers:
  const popTail = pop.chords.filter(c => c.bar === 8);
  assert.deepEqual(popTail.map(c => [c.symbol, c.durationBeats]), [['Cmaj9/E', 2], ['C7/E', 2]]);
  const popBar8 = popTail[1];
  assert.equal(popBar8.symbol, 'C7/E');
  assert.equal(popBar8.durationBeats, 2);
  assert.equal(popBar8.harmonyStep, 3);
  assert.equal(popBar8.tsdFunction, 'D');
  assert.equal(popBar8.localTonalCenterPc, 5); // targets Fmaj9
  assert.equal(popBar8.appliedLength, 2);
  assert.equal(popBar8.mustResolve, true);

  const rnbBar8 = rnb.chords.filter(c => c.bar === 8);
  assert.equal(rnbBar8.length, 2);
  assert.equal(rnbBar8[0].symbol, 'Cmaj9/E');
  assert.equal(rnbBar8[0].harmonyStep, 1);
  assert.equal(rnbBar8[0].localTonalCenterPc, undefined);
  assert.equal(rnbBar8[1].symbol, 'C13');
  assert.equal(rnbBar8[1].appliedLength, 2);
  assert.equal(rnbBar8[1].localTonalCenterPc, 5);
  assert.equal(rnbBar8[1].mustResolve, true);

  // 5. M3-B safe Walkdown upgrades sus2 -> add9/3 (zero sus4 M3 clash!)
  const balladPop = generateProgression(makeConfig({
    template: 'pop_8_ballad_arc', groove: 'pop', keyRootPc: 0, tempoBpm: 92,
    seed: 101, harmonyLayer: 'borrowed_connector', harmonyL2Mask: 7,
    secondaryDominantProb: 1, modalInterchangeProb: 1, rhythmicDisplacement: false,
  }));
  const walkBar2 = balladPop.chords.find(c => c.bar === 2)!;
  assert.equal(walkBar2.symbol, 'G(add9)/B');
  assert.equal(walkBar2.step2Module, 'M3_passing');
  assert.ok(!walkBar2.intervals.some(iv => iv % 12 === 5), 'Walkdown V/3 must never contain a clashing P4');
});

test('M2.2 / M2.3 domain borrowing: Bridge-only authentic shifts (+3/+5/+8 major, +5/+9/+2 minor), Bar-1 preservation, Phrase Cut & C17 parity', { timeout: 15000 }, () => {
  const majorValidShifts = new Set([3, 5, 8]);
  const minorValidShifts = new Set([5, 9, 2]);
  let sawMajorReturn = 0, sawMajorPhrase = 0, sawMinorDomain = 0, sawKeepBar1 = 0;
  let parityReturnSeed = 0, parityPhraseSeed = 0, parityMinorSeed = 0;

  // Scan deterministic seeds across all 5 styles
  for (const style of ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const) {
    let cursor = 1000;
    for (let k = 0; k < 24; k++) {
      const seed = findSeedMatching({ style }, cursor)!;
      cursor = seed + 1;
      const cfg = resolveSeedToConfig(seed);
      const song = generateProgression(cfg);
      const secs = song.songPalette!.sections;
      const isMinor = song.songPalette!.isMinor;
      const st = song.stats;

      // Exact 3-step partition including M2.2/M2.3
      assert.equal(
        (st.step1BaseCount ?? 0) +
          (st.step2BorrowCount ?? 0) +
          (st.step2TonicizeCount ?? 0) +
          (st.step2PassingCount ?? 0) +
          (st.step3ConnectorCount ?? 0),
        st.totalChords,
        `#${seed} partition must equal totalChords`
      );

      assert.equal(st.step2BorrowCount, st.step2LocalBorrowCount! + st.step2PhraseBorrowCount! + st.step2SectionBorrowCount!);
      assert.equal(st.step2ModalShiftCount, st.step2PhraseBorrowCount! + st.step2SectionBorrowCount!);
      assert.equal(st.step2BorrowCount, song.chords.filter(c => c.step2Module === 'M2_borrow').length);
      for (const c of song.chords) {
        const domain = secs[c.cycleIndex + (c.harmonyStep === 3 ? 1 : 0)];
        const expected = c.modalShiftSemitones
          ? (domain.modalPhraseStart ? BorrowScope.Phrase : BorrowScope.Section)
          : c.step2Module === 'M2_borrow' ? BorrowScope.Local : BorrowScope.None;
        assert.equal(c.borrowScope, expected, '#' + seed + ' ' + c.id);
      }

      // Final chord ALWAYS returns to Home Tonic
      const last = song.chords[song.chords.length - 1];
      assert.equal(last.rootPc, cfg.keyRootPc, `#${seed} song must end on Home Tonic`);
      assert.equal(last.tonalDomainPc, cfg.keyRootPc, `#${seed} song must end in Home Domain`);

      // Lo-Fi MUST NEVER trigger M2.2/M2.3
      if (style === 'boombap') {
        assert.equal(st.step2ModalShiftCount ?? 0, 0, `#${seed} Lo-Fi must not trigger M2.2/M2.3`);
        assert.ok(secs.every(s => (s.modalShiftSemitones ?? 0) === 0));
        continue;
      }

      const shiftedSecs = secs.filter(s => (s.modalShiftSemitones ?? 0) > 0);
      if (shiftedSecs.length === 0) continue;

      // Intro, A1, A2, B1, B2, Outro NEVER shift; M2.2/M2.3 stays strictly on C Bridge!
      assert.equal(shiftedSecs.length, 1, `#${seed} M2.2/M2.3 must stay scoped to Bridge C only`);
      assert.equal(shiftedSecs[0].profile, 'C', `#${seed} M2.2/M2.3 must land on C Bridge only`);
      assert.equal(secs[0].slotRef === 'intro' ? (secs[0].modalShiftSemitones ?? 0) : 0, 0);
      assert.equal(secs[secs.length - 1].modalShiftSemitones ?? 0, 0, `#${seed} final section must stay in Home Key`);
      for (const s of secs) {
        if (s.profile !== 'C') {
          assert.equal(s.modalShiftSemitones ?? 0, 0, `#${seed} ${s.profile} must never shift`);
        }
      }

      // Authentic shift sets (1A): Major {3,5,8}, Minor {5,9,2}
      const entrySec = shiftedSecs[0];
      const sh = entrySec.modalShiftSemitones!;
      assert.equal(entrySec.modalSustainFromPrev, false);
      if (!isMinor) assert.ok(majorValidShifts.has(sh), `#${seed} invalid major shift +${sh}`);
      else assert.ok(minorValidShifts.has(sh), `#${seed} invalid minor shift +${sh}`);

      const entryChords = song.chords.filter(c => c.cycleIndex === entrySec.cycleIndex);
      if (entrySec.modalPhraseStart) {
        const start = entryChords[0].timing!.scoreStart;
        const first = entryChords.find(c => c.step2Module === 'M2_borrow' && c.borrowScope === BorrowScope.Phrase)!;
        assert.equal(first.timing!.scoreStart - start, 16);
        for (const c of entryChords.filter(c => c.modalShiftSemitones && c.timing!.scoreStart < start + 16)) {
          assert.equal(c.step2Module, 'M1_tonicize');
          assert.equal(c.timing!.scoreStart + c.timing!.scoreDuration, start + 16);
        }
        if (!isMinor) sawMajorPhrase++;
        if (!parityPhraseSeed) parityPhraseSeed = seed;
      } else if ((entryChords[0].modalShiftSemitones ?? 0) === 0) {
        // Bar-1 tonic preserved!
        sawKeepBar1++;
        assert.equal(entryChords[0].rootPc, cfg.keyRootPc, `#${seed} kept Bar-1 tonic must be Home Tonic`);
        assert.equal(entryChords[0].harmonyStep, 1);
        const pickup = entryChords[1].step2Module === 'M1_tonicize';
        assert.equal(entryChords[1].modalShiftSemitones, sh);
        if (pickup) assert.equal(entryChords[1].localTonalCenterPc, entryChords[2].rootPc);
        assert.equal(entryChords[pickup ? 2 : 1].step2Module, 'M2_borrow');
        assert.equal(entryChords[pickup ? 2 : 1].borrowScope, BorrowScope.Section);
        if (!isMinor) sawMajorReturn++;
        if (!parityReturnSeed) parityReturnSeed = seed;
      } else {
        assert.equal(entryChords[0].modalShiftSemitones, sh);
        assert.equal(entryChords[0].step2Module, 'M2_borrow');
        assert.equal(entryChords[0].borrowScope, BorrowScope.Section);
        if (!isMinor) sawMajorReturn++;
      }

      if (isMinor) {
        sawMinorDomain++;
        if (!parityMinorSeed) parityMinorSeed = seed;
      }

      // Every M2.2/M2.3-shifted chord has consistent tonalDomainPc, valid shifted scale, and TSD sticker
      for (const ch of song.chords) {
        if (ch.step2Module === 'M2_borrow' && ch.modalShiftSemitones) {
          assert.equal(ch.modalShiftSemitones, sh);
          assert.equal(ch.tonalDomainPc, (cfg.keyRootPc + sh) % 12);
          assert.ok(ch.tsdFunction === 'T' || ch.tsdFunction === 'S' || ch.tsdFunction === 'D');
          const scale = afeAbsoluteChordScale(ch);
          for (const iv of ch.intervals) {
            const pc = (ch.rootPc + iv) % 12;
            assert.ok((scale & (1 << pc)) !== 0, `#${seed} shifted chord ${ch.symbol} tone pc=${pc} missing from scale`);
          }
        }
      }
    }
  }

  assert.ok(sawMajorReturn > 0, 'must exercise Major M2.3 Bridge Return');
  assert.ok(sawMajorPhrase > 0, 'must exercise Major M2.2 Bridge Phrase Cut');
  assert.ok(sawMinorDomain > 0, 'must exercise Minor M2.2/M2.3 Bridge Domain');
  assert.ok(sawKeepBar1 > 0, 'must exercise Bar-1 Home Tonic preservation');
  assert.ok(parityReturnSeed > 0 && parityPhraseSeed > 0 && parityMinorSeed > 0);

  // Verify TS == GNU C17 bit-for-bit parity on real M2.2/M2.3 Return, Phrase Cut, and Minor seeds!
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-m2-domain-c17-'));
  try {
    const header = path.join(dir, 'harmony_engine.h');
    const binary = path.join(dir, 'c17_m2_domain');
    fs.writeFileSync(header, GNU_C17_HEADER_CODE, 'utf8');
    execFileSync(
      'cc',
      ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', '-I', dir,
        path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tests/c17_arrangement.c'),
        '-lm', '-o', binary],
      { stdio: 'pipe' }
    );
    for (const seed of [parityReturnSeed, parityPhraseSeed, parityMinorSeed]) {
      const cfg = resolveSeedToConfig(seed);
      const tsSong = generateProgression(cfg);
      const tsHash = arrangementChecksum(tsSong).toString(16).padStart(8, '0');
      const cOut = execFileSync(binary, ['--seed', String(seed)], { encoding: 'utf8' });
      const firstLine = cOut.split('\n')[0];
      assert.ok(firstLine.includes(`score ${tsHash}`), `M2.2/M2.3 seed #${seed} TS hash ${tsHash} !== C17 (${firstLine})`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // Verify Harmony Lab M2.3 tab & all 5 section examples build cleanly with proper domain stickers
  assert.ok(HARMONY_LAB_TECHNIQUES.some(t => t.id === 'm2_section'));
  const sectionExamples = HARMONY_LAB_EXAMPLES.filter(e => e.techniqueId === 'm2_section');
  assert.equal(sectionExamples.length, 5);
  for (const ex of sectionExamples) {
    const plain = buildHarmonyLabProgression({ example: ex, variant: 'plain', keyRootPc: ex.defaultKeyPc, tempoBpm: ex.defaultBpm, timbre: ex.defaultTimbre, bassEnabled: true });
    const colored = buildHarmonyLabProgression({ example: ex, variant: 'colored', keyRootPc: ex.defaultKeyPc, tempoBpm: ex.defaultBpm, timbre: ex.defaultTimbre, bassEnabled: true });
    assert.equal(plain.totalBeats, colored.totalBeats, `Lab M2.3 ${ex.id} A/B beat-lock mismatch`);
    assert.ok((colored.stats.step2SectionBorrowCount ?? 0) >= 6, `Lab M2.3 ${ex.id} must have shifted chords`);
    assert.ok(colored.chords.some(c => (c.modalShiftSemitones ?? 0) > 0 && c.tonalDomainPc !== ex.defaultKeyPc));
    for (const ch of [...plain.chords, ...colored.chords]) {
      const scale = afeAbsoluteChordScale(ch);
      for (const iv of ch.intervals) assert.ok(scale & (1 << ((ch.rootPc + iv) % 12)));
      if (ch.modalShiftSemitones && ch.step2Module === 'M2_borrow') {
        assert.equal(ch.category, 'diatonic', ex.id + ' ' + ch.symbol);
      }
    }
  }
});

test('V2.3 3-axis harmony architecture: 75-template tiers, unified Modal Interchange (0 2nd-order borrow), M3/Step3 wall, clean bridges & C17 parity', { timeout: 15000 }, () => {
  // 1. Exact 105-template 3-axis classification
  const tierCounts = { diatonic: 0, tonicize_only: 0, parallel_borrow: 0 };
  for (const id of TEMPLATE_ORDER) tierCounts[classifyTemplateHarmonyTier(id)]++;
  assert.deepEqual(tierCounts, { diatonic: 47, tonicize_only: 20, parallel_borrow: 38 });
  for (const id of ['rnb_8_just_two_of_us', 'jazz_8_minor_line_cliche', 'jazz_min_251_8'] as const)
    assert.equal(classifyTemplateHarmonyTier(id), 'tonicize_only', id);
  assert.equal(classifyTemplateHarmonyTier('pop_jpop_canon_251_bar_replace_8'), 'tonicize_only');
  assert.equal(classifyTemplateHarmonyTier('rnb_4_neosoul_pocket'), 'tonicize_only');
  assert.equal(classifyTemplateHarmonyTier('jazz_autumn_leaves_8'), 'tonicize_only');
  for (const id of [
    'andalusian_epic',
    'pop_jpop_chromatic_walkdown_8',
    'acg_borrowed_cadence_8',
    'acg_topvoice_common_tone_8',
    'neo_soul_chromatic',
    'lofi_dorian_soft_8',
    'lofi_phrygian_hint_8',
    'blue_bossa',
    'jazz_8_iv_bridge',
    'jazz_8_modal_so_what',
  ] as const) {
    assert.equal(classifyTemplateHarmonyTier(id), 'parallel_borrow', `${id} must be parallel_borrow`);
  }
  for (const id of [
    'canon', '4536251', '1645', 'pop_min_aeolian_8', 'acg_suspended_arrival_8',
    'pop_8_vi_6415', 'pop_8_anthem_4156', 'pop_8_diatonic_bridge', 'pop_8_minor_andalusian',
    'rnb_8_neosoul_diatonic', 'rnb_8_minor_slowjam', 'jazz_8_fly_me_circle',
    'piano_8_ascending_bass', 'piano_8_minor_line_bass', 'piano_8_minor_chromatic_sigh', 'lofi_8_plagal_float', 'lofi_minor_aeolian_ebb_8',
  ] as const) {
    assert.equal(classifyTemplateHarmonyTier(id), 'diatonic', `${id} must be diatonic`);
  }
  // Verify exact linear slash-bass lines on our PianoSong & minor chromatic signature templates
  assert.deepEqual(buildBaseBlueprints('piano_8_ascending_bass', 0).map(b => b.relBass), [0, 2, 4, 5, 7, 9, 2, 7]);
  assert.deepEqual(buildBaseBlueprints('piano_8_minor_line_bass', 0).map(b => b.relBass), [0, 10, 8, 7, 5, 3, 2, 7]);
  assert.deepEqual(buildBaseBlueprints('piano_8_minor_chromatic_sigh', 7).map(b => b.relBass), [0, 8, 3, 10, 5, 8, 7, 7]);
  assert.deepEqual(buildBaseBlueprints('piano_8_minor_chromatic_sigh', 7).map(b => b.qualityId), [
    'm9', 'maj9', 'add9', 'add9', 'm9', 'maj7_sh11', 'm9', 'dom7sus4',
  ]);
  assert.deepEqual(buildBaseBlueprints('pop_8_minor_hotel_descent', 11).map(b => b.relBass), [0, 11, 10, 9, 8, 7, 5, 7]);
  assert.deepEqual(buildBaseBlueprints('jazz_8_minor_valentine_cliche', 0).map(b => b.relBass), [0, 0, 0, 0, 8, 5, 2, 7]);
  assert.deepEqual(buildBaseBlueprints('jazz_8_minor_iv_line_cliche', 7).map(b => b.relBass), [5, 4, 3, 2, 7, 0, 8, 7]);
  assert.deepEqual(buildBaseBlueprints('rnb_8_minor_lament_walk', 5).map(b => b.relBass), [0, 10, 9, 8, 5, 7, 2, 7]);
  assert.deepEqual(buildBaseBlueprints('pop_8_minor_stairway_epic', 9).map(b => b.relBass), [0, 11, 10, 9, 8, 10, 0, 10]);

  // 2. 150-song cross-style scan + concrete regression seeds (incl. Jazz M2.2/M2.3 seam seeds #9362, #7031, #20, #222, #338)
  const regressionSeeds = [57434, 33677, 168304, 73278, 144551, 9362, 7031, 20, 222, 338];
  const scanSeeds: number[] = [...regressionSeeds];
  for (let k = 0; k < 150; k++) scanSeeds.push(1000 + k * 7919);

  const hasDom7 = (ivs: readonly number[]) => ivs.some(v => v % 12 === 4) && ivs.some(v => v % 12 === 10);
  let sawTonicizeOnlyInDomain = 0;

  for (const seed of scanSeeds) {
    const cfg = resolveSeedToConfig(seed);
    const style = GROOVE_MODE_META[cfg.groove].bankGroove;
    const song = generateProgression(cfg);
    const secs = song.songPalette!.sections;

    const endBars = new Set<number>();
    const secEndBarByIdx: number[] = [];
    let barAcc = 0;
    for (const [idx, sec] of secs.entries()) {
      barAcc += sec.bars;
      endBars.add(barAcc);
      secEndBarByIdx.push(barAcc);
      const tier = classifyTemplateHarmonyTier(sec.template);

      if ((sec.modalShiftSemitones ?? 0) > 0) {
        assert.notEqual(
          tier,
          'parallel_borrow',
          `#${seed} ${sec.label} (${sec.template}) must NEVER get M2.2/M2.3 on authored parallel_borrow`
        );
        if (tier === 'tonicize_only') sawTonicizeOnlyInDomain++;
      }

      if ((style === 'boombap' || style === 'rnb') && sec.bridge === '后门进行') {
        const nextHead = song.chords.find(c => c.cycleIndex === idx + 1);
        assert.ok(nextHead, `#${seed} backdoor bridge must have next section`);
        assert.equal(
          nextHead.rootPc,
          cfg.keyRootPc,
          `#${seed} ${style} backdoor bridge must target home tonic, not ${nextHead.symbol}`
        );
      }

      const secChords = song.chords.filter(c => c.cycleIndex === idx);
      const hasDomain = secChords.some(c => c.step2Module === 'M2_borrow' && c.modalShiftSemitones);
      const hasLocal = secChords.some(c => c.borrowScope === BorrowScope.Local);
      assert.ok(!(hasDomain && hasLocal), `#${seed} ${sec.label} must not combine M2 local borrow and M2.2/M2.3 domain shift`);
      if (tier === 'parallel_borrow') {
        assert.ok(!hasDomain && !hasLocal, `#${seed} ${sec.label} (${sec.template}) must not stack M2 borrow on authored parallel_borrow`);
      }
    }

    for (let i = 0; i < song.chords.length; i++) {
      const ch = song.chords[i];
      if (ch.step2Module === 'M3_passing') {
        assert.ok(!endBars.has(ch.bar), `#${seed} M3_passing ${ch.symbol} must stay strictly bar < section.endBar`);
      }
      if (ch.harmonyStep === 3) {
        assert.equal(
          ch.bar,
          secEndBarByIdx[ch.cycleIndex],
          `#${seed} Step-3 connector ${ch.symbol} must live ONLY on section.endBar`
        );
        if ((style === 'pop' || style === 'pianosong' || style === 'boombap') && !cfg.songMinor) {
          const isDomB13 = hasDom7(ch.intervals) && ch.intervals.some(v => v % 12 === 8);
          assert.ok(
            !isDomB13 && !ch.symbol.includes('(b13)'),
            `#${seed} ${style} major Step-3 bridge must never emit dom7_b13 (${ch.symbol})`
          );
        }
      }
      if (i + 1 < song.chords.length) {
        const nxt = song.chords[i + 1];
        if (ch.cycleIndex !== nxt.cycleIndex && ch.harmonyStep === 3) {
          assert.notEqual(ch.symbol, nxt.symbol, `#${seed} cross-section duplicate ${ch.symbol} -> ${nxt.symbol}`);
        }
        if (ch.roman.startsWith('subV')) {
          assert.ok(
            !hasDom7(nxt.intervals),
            `#${seed} subV7 ${ch.symbol} must never target dominant-7th ${nxt.symbol}`
          );
        }
        // M2.2/M2.3 return seam must never mistake a b9 dominant (e.g. Bb7(b9)) for a backdoor bVII->I!
        if ((ch.modalShiftSemitones ?? 0) > 0 && (nxt.modalShiftSemitones ?? 0) === 0 && ch.cycleIndex !== nxt.cycleIndex) {
          const isB9Backdoor = hasDom7(ch.intervals) && ch.intervals.some(v => v % 12 === 1) && (nxt.rootPc - ch.rootPc + 12) % 12 === 2;
          if (isB9Backdoor) {
            // A retained blues chord may have this root motion. It must never
            // be generated or advertised as a backdoor by the seam planner.
            assert.notEqual(ch.harmonyStep, 3);
            assert.notEqual(ch.borrowedSource, 'backdoor_dominant');
            assert.notEqual(ch.tonalContext?.localColor, 'backdoor_cadence');
          }
        }
        // Pre-connector guard: no unresolved dominant immediately preceding a Step-3 connector bar.
        if (nxt.harmonyStep === 3 && ch.harmonyStep !== 3 && ch.cycleIndex === nxt.cycleIndex && ch.bar < nxt.bar && hasDom7(ch.intervals)) {
          const rDiff = (nxt.rootPc - ch.rootPc + 12) % 12;
          const ok = rDiff === 0 || rDiff === 5 || rDiff === 11 || (!ch.intervals.some(v => v % 12 === 1) && rDiff === 2);
          assert.ok(ok, `#${seed} bar ${ch.bar}->${nxt.bar} dangling dominant ${ch.symbol} before Step-3 ${nxt.symbol}`);
        }
      }
    }
  }
  assert.ok(sawTonicizeOnlyInDomain > 0, 'Axis 1 (local 2-5-1) must be allowed inside Axis 2 (M2.2/M2.3 domain shift)');

  // 3. Bit-for-bit TS == GNU C17 parity across all 5 concrete V2.3 regression seeds
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-v23-c17-'));
  try {
    const header = path.join(dir, 'harmony_engine.h');
    const binary = path.join(dir, 'c17_v23');
    fs.writeFileSync(header, GNU_C17_HEADER_CODE, 'utf8');
    execFileSync(
      'cc',
      ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', '-I', dir,
        path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tests/c17_arrangement.c'),
        '-lm', '-o', binary],
      { stdio: 'pipe' }
    );
    for (const seed of regressionSeeds) {
      const cfg = resolveSeedToConfig(seed);
      const tsSong = generateProgression(cfg);
      const tsHash = arrangementChecksum(tsSong).toString(16).padStart(8, '0');
      const cOut = execFileSync(binary, ['--seed', String(seed)], { encoding: 'utf8' });
      const firstLine = cOut.split('\n')[0];
      assert.ok(firstLine.includes(`score ${tsHash}`), `V2.3 seed #${seed} TS hash ${tsHash} !== C17 (${firstLine})`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
