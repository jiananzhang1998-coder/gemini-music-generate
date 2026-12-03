import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ALL_20_GROOVE_DRUM_KITS,
  AUDITION_TEXTURE_META,
  AUDITION_TEXTURE_ORDER,
  buildHarmonyContextFrame,
  buildVoiceLedCompVoicing,
  CHORD_QUALITY_REGISTRY,
  DEFAULT_AUDITION_BY_GROOVE,
  ESP32_CLOCK_PPQN,
  ESP32_TICKS_PER_BAR,
  generateProgression,
  getChordPreviewNotes,
  getGrooveDrumKit,
  getGroovePianoTexture,
  GROOVE_DRUM_KIT_BANK,
  GROOVE_MODE_META,
  GROOVE_MODES,
  GROOVE_PIANO_TEXTURE_BANK,
  GROOVE_STYLE_META,
  GROOVE_STYLE_ORDER,
  LOCKED_MODAL_INTERCHANGE_PROB,
  LOCKED_RHYTHMIC_DISPLACEMENT,
  LOCKED_SECONDARY_DOMINANT_PROB,
  midiToNoteName,
  resolveBpmAlignedPocketOffsets,
  resolveBpmAlignedSwingRatio,
  SIGNATURE_15_PIANO_TEXTURES,
  TEMPLATE_META,
  TEMPLATE_ORDER,
  TEXTURE_GROOVE_CONTRACTS_20,
  warpBeatByGrooveContract,
} from './harmonyEngine';
import { buildGnuC17MainCode, GNU_C17_HEADER_CODE } from './gnuC17Source';
import { exportProgressionToMidiBytes } from './midiExport';
import { GeneratorConfig, GrooveModeId } from './types';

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

test('all 27 square 4/4 templates (4-bar, 8-bar, 12-bar, 32-bar) & 26 chord qualities generate valid progressions', () => {
  assert.equal(TEMPLATE_ORDER.length, 27);
  assert.equal(Object.keys(CHORD_QUALITY_REGISTRY).length, 26);

  for (const tpl of TEMPLATE_ORDER) {
    const meta = TEMPLATE_META[tpl];
    assert.ok(meta, `TEMPLATE_META must exist for ${tpl}`);
    const res = generateProgression(makeConfig({ template: tpl }));
    assert.equal(res.totalBeats, meta.bars * 4, `${tpl} totalBeats must equal ${meta.bars} * 4`);
    assert.equal(res.totalBars, meta.bars);
    assert.ok(res.chords.length >= 4, `${tpl} must emit chords`);
    assert.ok(res.notes.length > 0, `${tpl} must emit piano notes`);
  }
});

test('15 Signature Piano Textures (5 Styles x 3) expose unique IDs, distinct rhythmic fingerprints, and auto-matched defaults for all 10 grooves', () => {
  assert.equal(GROOVE_STYLE_ORDER.length, 5);
  assert.equal(GROOVE_MODES.length, 10);
  assert.equal(ALL_20_GROOVE_DRUM_KITS.length, 20);
  assert.equal(TEXTURE_GROOVE_CONTRACTS_20.length, 20);
  assert.deepEqual(AUDITION_TEXTURE_ORDER, ['groove_pulse', 'groove_comp', 'groove_flow']);
  assert.equal(SIGNATURE_15_PIANO_TEXTURES.length, 15, 'Must expose exactly 15 signature textures (5 styles x 3)');

  const uniqueSigIds = new Set(SIGNATURE_15_PIANO_TEXTURES.map((t) => t.signatureId));
  assert.equal(uniqueSigIds.size, 15, 'All 15 signature texture IDs must be unique');

  for (const g of GROOVE_MODES) {
    assert.ok(GROOVE_MODE_META[g].defaultBpm >= 60 && GROOVE_MODE_META[g].defaultBpm <= 120);
    assert.ok(DEFAULT_AUDITION_BY_GROOVE[g], `Default audition texture missing for ${g}`);
    const bank = GROOVE_PIANO_TEXTURE_BANK[g];
    assert.equal(bank.length, 3, `${g} must expose exactly 3 signature textures`);

    // Verify all 3 textures within each style produce distinct musical fingerprints
    const fingerprints = new Set<string>();
    for (const tex of AUDITION_TEXTURE_ORDER) {
      const prog = generateProgression(makeConfig({ template: '4536251', groove: g, auditionTexture: tex, seed: 42 }));
      assert.ok(prog.notes.length > 0, `${g}/${tex} must emit notes`);
      const fp = prog.notes
        .slice(0, 16)
        .map((n) => `${n.hand}:${Math.round(n.startBeat * 8)}:${n.midi}`)
        .join('|');
      fingerprints.add(fp);
    }
    assert.equal(fingerprints.size, 3, `${g} 3 signature textures must produce 3 distinct fingerprints`);
  }
});

test('Unified GrooveContract Pocket Hierarchy applies identical Piano LH & RH layback and differentiates all 5 styles', () => {
  // 1. Lo-Fi Boom Bap: Kick(0) < Bass(+4t) < Piano LH===RH(+8t) < Snare(+14t)
  const bb = GROOVE_MODE_META.boombap.contract;
  const bbLh = warpBeatByGrooveContract(1.0, 'LH', bb, true, 84);
  const bbRh = warpBeatByGrooveContract(1.0, 'RH', bb, true, 84);
  const bbBass = warpBeatByGrooveContract(1.0, 'BASS', bb, true, 84);
  const bbSnare = warpBeatByGrooveContract(1.0, 'DRUM_SNARE', bb, true, 84);
  assert.equal(bbLh, bbRh, 'Piano LH and RH MUST share the exact same GrooveContract pocket offset');
  assert.ok(bbBass > 1.0 && bbRh > bbBass && bbSnare > bbRh, 'Lo-Fi pocket hierarchy: Kick < Bass < Piano < Snare');

  // 2. Jazz Swing: Ride(-4t) & Bass(-3t) push AHEAD of beat, Piano(+4t) & Snare(+6t) sit behind, 8th upbeat swings to 0.64
  const jz = GROOVE_MODE_META.jazz.contract;
  const jzHat = warpBeatByGrooveContract(1.0, 'DRUM_HAT', jz, true, 112);
  const jzBass = warpBeatByGrooveContract(1.0, 'BASS', jz, true, 112);
  const jzLh = warpBeatByGrooveContract(1.0, 'LH', jz, true, 112);
  const jzRh = warpBeatByGrooveContract(1.0, 'RH', jz, true, 112);
  const jzSnare = warpBeatByGrooveContract(1.0, 'DRUM_SNARE', jz, true, 112);
  assert.equal(jzLh, jzRh, 'Jazz Piano LH & RH must share unified pocket timing');
  assert.ok(jzHat < 1.0 && jzBass < 1.0, 'Jazz Ride & Walking Bass push slightly ahead of the beat');
  assert.ok(jzRh > 1.0 && jzSnare > jzRh, 'Jazz Piano & Snare sit slightly behind for push-pull elasticity');

  const jzUpbeat = warpBeatByGrooveContract(0.5, 'DRUM_KICK', jz, false, 112);
  assert.ok(Math.abs(jzUpbeat - 0.64) < 0.005, `Jazz 8th upbeat must swing to 0.64 (got ${jzUpbeat})`);

  // 3. Lo-Fi 16th pocket swing keeps 8th upbeat at 0.50 while swinging 16th pairs
  const lofi8th = warpBeatByGrooveContract(0.5, 'DRUM_KICK', bb, false, 84);
  const lofi16e = warpBeatByGrooveContract(0.25, 'DRUM_KICK', bb, false, 84);
  assert.equal(lofi8th, 0.5, '16th-note pocket swing keeps 8th upbeat locked at 0.50');
  assert.ok(lofi16e > 0.28 && lofi16e < 0.31, `Lo-Fi 16th 'e' should swing to ~0.295 (got ${lofi16e})`);

  // 4. Pop Straight-8 locks zero offset on Hat/Bass/Piano
  const pop = GROOVE_MODE_META.pop.contract;
  assert.equal(warpBeatByGrooveContract(1.0, 'LH', pop, true, 106), 1.0);
  assert.equal(warpBeatByGrooveContract(1.0, 'RH', pop, true, 106), 1.0);
  assert.equal(warpBeatByGrooveContract(1.0, 'BASS', pop, true, 106), 1.0);

  // 5. BPM swing compression above 116 BPM prevents rushed trailing 16ths
  assert.ok(resolveBpmAlignedSwingRatio(bb, 140) < bb.swingRatio);
  const pocketSlow = resolveBpmAlignedPocketOffsets(bb, 60);
  assert.ok(pocketSlow.snareLaybackMs <= 34.01);
});

test('Drums -> Bass(activeBars) -> Piano Comp native adaptation: Band Rootless+Shell vs Solo Wide-10th & expressive 38..100 velocities', () => {
  // 1. Direct voicing test on Fmaj9 (5 tones: F, A, C, E, G)
  const sampleProg = generateProgression(makeConfig({ template: '4536251', groove: 'boombap' }));
  const fmaj = sampleProg.chords[0];

  const bandVoicing = buildVoiceLedCompVoicing({
    chord: fmaj,
    groove: 'boombap',
    bassActiveInBar: true,
    prevRhCenter: 63,
  });
  assert.ok(bandVoicing.isRootless, 'Band mode with 4+ tone chord must switch RH to Rootless');
  assert.ok(
    bandVoicing.rh.every((m) => m >= 53 && m <= 75),
    `Band RH must sit inside F3-Eb5 (53..75), got ${bandVoicing.rh}`
  );
  assert.ok(
    bandVoicing.lh.every((m) => m >= 48 && m <= 64),
    `Band LH Shell must sit >= C3 (48) clear of Bass, got ${bandVoicing.lh}`
  );

  const soloVoicing = buildVoiceLedCompVoicing({
    chord: fmaj,
    groove: 'pianosong',
    bassActiveInBar: false,
    prevRhCenter: 63,
  });
  assert.equal(soloVoicing.isRootless, false, 'Solo mode keeps full root-inclusive RH voicing');
  assert.ok(
    soloVoicing.lh[0] >= 38 && soloVoicing.lh[0] <= 49,
    `Solo Piano Song LH drops warmly into D2-C#3 (38..49), got ${soloVoicing.lh}`
  );
  assert.ok(
    soloVoicing.lh.length >= 3 && soloVoicing.lh[soloVoicing.lh.length - 1] - soloVoicing.lh[0] >= 14,
    `Solo Piano Song LH spreads wide 10th, got ${soloVoicing.lh}`
  );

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
    const res = generateProgression(makeConfig({ template: 'nested', groove: g, seed: 202604 }));
    const maxVel = Math.max(...res.notes.map((n) => n.velocity));
    const minVel = Math.min(...res.notes.map((n) => n.velocity));
    const distinctVels = new Set(res.notes.map((n) => n.velocity));
    assert.ok(maxVel <= 102, `${g} Piano velocities must stay expressive (<=102, no 127 hammering), got ${maxVel}`);
    assert.ok(minVel >= 36, `${g} Piano velocities stay audible (>=36), got ${minVel}`);
    assert.ok(distinctVels.size >= 6, `${g} Piano dynamics must be continuous (>=6 distinct values, not 3-tier quantized)`);
  }
});

test('100% Harmonic Contract Purity across all 10 Grooves x 3 Signature Textures x 3 Core Templates', () => {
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
              chPcs.has(pc),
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

  const a = generateProgression(makeConfig({ template: 'nested', groove: 'rnb', seed: 1337 }));
  const b = generateProgression(makeConfig({ template: 'nested', groove: 'rnb', seed: 1337 }));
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

test('GrooveContract-locked Bass, Style-matched Piano/EP Programs, Pop Four-on-the-Floor, and ZERO-Pad Clean SMF MIDI Export', () => {
  // 1. Style-specific Piano/EP Program Change assignments
  assert.equal(generateProgression(makeConfig({ groove: 'boombap' })).pianoProgram, 4);
  assert.equal(generateProgression(makeConfig({ groove: 'lofi_halftime' })).pianoProgram, 4);
  assert.equal(generateProgression(makeConfig({ groove: 'rnb' })).pianoProgram, 4);
  assert.equal(generateProgression(makeConfig({ groove: 'rnb_halftime' })).pianoProgram, 5);
  assert.equal(generateProgression(makeConfig({ groove: 'jazz' })).pianoProgram, 0);
  assert.equal(generateProgression(makeConfig({ groove: 'pop' })).pianoProgram, 0);
  assert.equal(generateProgression(makeConfig({ groove: 'pianosong' })).pianoProgram, 0);

  // 2. Pianosong Cantabile stays pure solo piano (0 Bass) in auto, Cello PC=42 in manual 'on';
  //    Pianosong Cinematic holds bars 1-4 silent in long form then enters Contrabass PC=43
  const pianoAuto = generateProgression(makeConfig({ template: 'nested', groove: 'pianosong' }));
  assert.equal(pianoAuto.bassNotes.length, 0);
  const pianoManual = generateProgression(makeConfig({ template: 'nested', groove: 'pianosong', bassMode: 'on' }));
  assert.ok(pianoManual.bassNotes.length > 0 && pianoManual.bassProgram === 42);

  const cinematic = generateProgression(makeConfig({ template: 'nested', groove: 'pianosong_cinematic' }));
  assert.equal(cinematic.bassNotes.filter((b) => b.startBeat < 16).length, 0);
  assert.ok(cinematic.bassNotes.filter((b) => b.startBeat >= 16).length > 0 && cinematic.bassProgram === 43);

  // 3. Pop Variant B Four-on-the-Floor drives 4 kicks + 2 claps + 4 offbeat open hats
  const popB = generateProgression(makeConfig({ template: '1645', groove: 'pop', drumKitVariant: 1 }));
  assert.equal(popB.drums.filter((d) => d.bar === 1 && d.piece === 'kick').length, 4);
  assert.equal(popB.drums.filter((d) => d.bar === 1 && d.piece === 'clap').length, 2);
  assert.equal(popB.drums.filter((d) => d.bar === 1 && d.piece === 'open_hat').length, 4);

  // 4. Multi-Channel MIDI Export: Ch1 Rhodes PC=4 & centered Pan=64, Ch2 Dry Bass (CC91=0, 0x91), Ch10 Drums, and STRICTLY ZERO Ch3 Pad events!
  const rnbProg = generateProgression(makeConfig({ template: '4536251', groove: 'rnb' }));
  const rnbMidi = exportProgressionToMidiBytes(rnbProg);
  assert.equal(String.fromCharCode(...rnbMidi.slice(0, 4)), 'MThd');

  let hasCh1RhodesPc4 = false;
  let hasCh1Pan64 = false;
  let hasCh2NoteOn = false;
  let hasCh2DryReverb = false;
  let hasCh10NoteOn = false;
  let hasAnyCh3PadByte = false;

  for (let i = 0; i < rnbMidi.length - 2; i++) {
    if (rnbMidi[i] === 0xc0 && rnbMidi[i + 1] === 4) hasCh1RhodesPc4 = true;
    if (rnbMidi[i] === 0xb0 && rnbMidi[i + 1] === 10 && rnbMidi[i + 2] === 64) hasCh1Pan64 = true;
    if (rnbMidi[i] === 0x91) hasCh2NoteOn = true;
    if (rnbMidi[i] === 0xb1 && rnbMidi[i + 1] === 91 && rnbMidi[i + 2] === 0) hasCh2DryReverb = true;
    if (rnbMidi[i] === 0x99) hasCh10NoteOn = true;
    if (rnbMidi[i] === 0x92 || rnbMidi[i] === 0xc2 || rnbMidi[i] === 0xb2) hasAnyCh3PadByte = true;
  }

  assert.ok(hasCh1RhodesPc4, 'R&B MIDI export must emit Channel 1 PC 4 (Rhodes EP)');
  assert.ok(hasCh1Pan64, 'MIDI export must center Piano stereo pan (CC10=64)');
  assert.ok(hasCh2NoteOn && hasCh2DryReverb, 'MIDI export must emit Channel 2 dry Bass (0x91 + CC91=0)');
  assert.ok(hasCh10NoteOn, 'MIDI export must emit Channel 10 Drums (0x99)');
  assert.equal(hasAnyCh3PadByte, false, 'Pad is abandoned: exported MIDI must contain ZERO Channel 3 events');

  // Preview helper & HarmonyContextFrame smoke checks
  const preview = getChordPreviewNotes(rnbProg.chords[0]);
  assert.ok(preview.length >= 4);
  const frame = buildHarmonyContextFrame(rnbProg.chords[0], rnbProg.chords[1], 0, rnbProg.chords.length, new Set(), true);
  assert.equal(frame.chordId, rnbProg.chords[0].id);
  assert.equal(ESP32_CLOCK_PPQN, 96);
  assert.equal(ESP32_TICKS_PER_BAR, 384);
  assert.ok(getGrooveDrumKit('jazz', 0).code.startsWith('GK-'));
  assert.ok(getGroovePianoTexture('jazz', 'groove_pulse').code === 'JZ-01');
  assert.ok(GROOVE_DRUM_KIT_BANK.pop.length === 2);
  assert.ok(GROOVE_STYLE_META.jazz.label.length > 0);
  assert.ok(AUDITION_TEXTURE_META.groove_pulse.cEnumName === 'AUDITION_PULSE');
});

test('Universal Zero-Overlap Hygiene across ALL 10 Grooves x 3 Signature Textures for Piano and Bass', () => {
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
        makeConfig({ template: 'nested', groove: g, auditionTexture: tex, bassMode: 'on', seed: 77 })
      );
      checkZeroOverlap(`${g}/${tex}/piano`, res.notes);
      checkZeroOverlap(`${g}/${tex}/bass`, res.bassNotes);
    }
  }
});

test('GNU C17 (-std=gnu17) core compiles cleanly with -O2 -Wall -Wextra -Werror and runs', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harmonic-atelier-c17-'));
  try {
    const headerPath = path.join(tmpDir, 'harmony_engine.h');
    const mainPath = path.join(tmpDir, 'main.c');
    const binPath = path.join(tmpDir, 'atelier');

    fs.writeFileSync(headerPath, GNU_C17_HEADER_CODE, 'utf8');
    fs.writeFileSync(mainPath, buildGnuC17MainCode(makeConfig({ template: 'nested', groove: 'boombap' })), 'utf8');

    execFileSync('gcc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', mainPath, '-o', binPath, '-lm'], {
      stdio: 'pipe',
    });
    const out = execFileSync(binPath, [], { encoding: 'utf8' });
    assert.ok(out.length > 0, 'Compiled GNU C17 binary must run cleanly and produce output');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
