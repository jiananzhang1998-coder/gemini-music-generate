import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { midiTracks } from '../../tests/readMidi';
import { arrangementContract, getGrooveDrumKit, GROOVE_MODES } from './corpus100';
import { defaultCompProgram, resolveL1Band } from './instrumentWhitelist';
import { GNU_C17_HEADER_CODE } from './gnuC17Source';
import {
  BASS_INSTRUMENT_CATALOG,
  BASS_PROGRAM_ORDER,
  createArrangementPlan,
  generateProgression,
  getGrooveInstrumentWhitelist,
  GROOVE_BASS_WHITELIST,
  GROOVE_COMP_WHITELIST,
  GROOVE_PAD_WHITELIST,
  PAD_PROGRAM_CATALOG,
  PAD_PROGRAM_ORDER,
} from './harmonyEngine';
import { exportProgressionToMidiBytes } from './midiExport';
import { resolveSeedToConfig } from './seedFunnel';

test('L1 instrument whitelist resolves frozen four-track assignments across all 10 grooves and variants', () => {
  for (const groove of GROOVE_MODES) {
    for (const variant of [0, 1] as const) {
      const kit = getGrooveDrumKit(groove, variant);
      const contract = arrangementContract(groove, variant);
      for (const minor of [false, true]) {
        const wl = getGrooveInstrumentWhitelist(groove, kit, minor);
        assert.ok(wl.comp.length >= 1 && wl.bass.length >= 1 && wl.drum.length >= 1 && wl.pad.length >= 1);
        const plan = createArrangementPlan({
          ...resolveSeedToConfig(11),
          groove,
          drumKitVariant: variant,
          songAssembly: 'single',
          songMinor: minor,
          template: minor ? 'pop_min_aeolian_8' : '1645',
        });
        const { comp, bass, drum, pad } = plan.instruments;
        assert.ok(Object.isFrozen(plan.instruments));
        assert.ok([comp, bass, drum, pad].every(i => Object.isFrozen(i) && Object.isFrozen(i.whitelist)));
        assert.ok(GROOVE_COMP_WHITELIST[groove].includes(comp.program), `${groove} comp PC ${comp.program}`);
        assert.ok(GROOVE_BASS_WHITELIST[groove].includes(bass.program), `${groove} bass PC ${bass.program}`);
        assert.ok(wl.drum.includes(drum.program), `${groove}/${variant} drum PC ${drum.program}`);
        assert.ok(GROOVE_PAD_WHITELIST[groove][minor ? 1 : 0].includes(pad.program), `${groove} pad PC ${pad.program}`);
        assert.deepEqual([...bass.registerMidi], [...contract.bassRegisterMidi]);
        assert.equal(pad.spec, PAD_PROGRAM_CATALOG[pad.program]);
        assert.equal(pad.spec.soloLine, pad.program === 42);
      }
    }
  }
  assert.equal(BASS_PROGRAM_ORDER.length, 5);
  assert.equal(PAD_PROGRAM_ORDER.length, 15);
  for (const prog of BASS_PROGRAM_ORDER) {
    assert.equal(BASS_INSTRUMENT_CATALOG[prog].program, prog);
  }
});

test('L1 considers the Comp whitelist before accepting a GrooveContract default', () => {
  assert.equal(defaultCompProgram('pianosong', 5), 0);
  assert.equal(defaultCompProgram('boombap', 0), 0);
});

test('L1 snapshots host pools before harmony and keeps programs independent of part mutes', () => {
  const pool = { comp: [5, 4], bass: [35, 33] as (35 | 33)[], drum: [40, 16], pad: [42, 89] as (42 | 89)[] };
  const config = { ...resolveSeedToConfig(2), instrumentWhitelist: pool };
  const band = resolveL1Band(config, config.songMinor!);
  const plan = createArrangementPlan(config);
  const muted = createArrangementPlan({ ...config, harmonyL2Mask: 0, drumsEnabled: false,
    bassMode: 'off', padEnabled: false });
  assert.deepEqual(plan.instruments, band.instruments);
  assert.deepEqual(muted.instruments, plan.instruments);
  assert.ok(muted.slots.every(s => !s.bass));
  assert.ok(muted.bars.every(b => !b.audible && !b.pad.tier));
  for (const track of ['comp', 'bass', 'drum', 'pad'] as const) {
    const before = [...pool[track]];
    pool[track].reverse();
    assert.deepEqual(plan.config.instrumentWhitelist![track], before);
    assert.deepEqual(plan.instruments[track].whitelist, before);
    assert.deepEqual(band.instruments[track].whitelist, before);
  }
});

test('L1 custom instrumentWhitelist dispatches exact Comp, Bass, Drum and PAD timbres through L3 into MIDI', () => {
  const cfg = {
    ...resolveSeedToConfig(4),
    padEnabled: true,
    bassMode: 'on' as const,
    drumsEnabled: true,
    instrumentWhitelist: {
      comp: [5],
      bass: [35] as const,
      drum: [40],
      pad: [42] as const,
    },
  };
  const plan = createArrangementPlan(cfg);
  assert.equal(plan.instruments.comp.program, 5);
  assert.equal(plan.instruments.bass.program, 35);
  assert.equal(plan.instruments.bass.timbre, 'fretless');
  assert.equal(plan.instruments.bass.cc74Cutoff, 68);
  assert.equal(plan.instruments.drum.program, 40);
  assert.equal(plan.instruments.drum.timbreFamily, 'brush');
  assert.equal(plan.instruments.pad.program, 42);
  assert.equal(plan.instruments.pad.spec.soloLine, true);
  assert.ok(plan.pad.bars.every(b => b.motion === 'line'));

  const song = generateProgression(cfg);
  assert.equal(song.pianoProgram, 5);
  assert.equal(song.bassProgram, 35);
  assert.equal(song.bassTimbre, 'fretless');
  assert.equal(song.drumProgram, 40);
  assert.equal(song.padProgram, 42);
  assert.ok(song.padNotes.length > 0 && song.padNotes.every(n => n.motion === 'line'));

  const [track] = midiTracks(exportProgressionToMidiBytes(song, 0));
  const hasPc = (ch: number, pc: number) => track.messages.some(m => m.status === (0xc0 | ch) && m.key === pc);
  const hasCc = (ch: number, cc: number, val: number) =>
    track.messages.some(m => m.status === (0xb0 | ch) && m.key === cc && m.value === val);
  assert.ok(hasPc(2, 5), 'Comp PC 5');
  assert.ok(hasPc(3, 35), 'Bass PC 35');
  assert.ok(hasCc(3, 74, 68), 'Bass CC74 68 for Fretless');
  assert.ok(hasPc(4, 42), 'PAD PC 42');
  assert.ok(hasPc(9, 40), 'Drum PC 40');

  // Explicit per-track Bass Pick override (PC 34) propagates cleanly without touching L3 logic
  const pickSong = generateProgression({ ...resolveSeedToConfig(4), bassProgram: 34 });
  assert.equal(pickSong.bassProgram, 34);
  assert.equal(pickSong.bassTimbre, 'pick_electric');
  const [pickTrack] = midiTracks(exportProgressionToMidiBytes(pickSong, 0));
  assert.ok(pickTrack.messages.some(m => m.status === 0xc3 && m.key === 34));
  assert.ok(pickTrack.messages.some(m => m.status === 0xb3 && m.key === 74 && m.value === 78));
});

test('GNU C17 resolve_l1_instruments matches TypeScript L1 whitelist dispatch for defaults and overrides', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'l1-whitelist-c17-'));
  try {
    fs.writeFileSync(path.join(tmp, 'harmony_engine.h'), GNU_C17_HEADER_CODE, 'utf8');
    const cSrc = `#include <stdio.h>
#include "harmony_engine.h"
int main(void) {
    for (int g = 0; g < GROOVE_FORM_COUNT; ++g) {
        GeneratorOptions o = resolve_seed_options(11u, g / 2);
        o.groove_form = (GrooveFormId)g;
        ArrangementInstrumentsC inst = resolve_l1_instruments(&o);
        printf("def %d %u %u %u %u %u %u %u %u\\n",
            g, (unsigned)inst.comp_program, (unsigned)inst.bass.program, (unsigned)inst.bass.cc74,
            (unsigned)inst.bass.base_vel, (unsigned)inst.drum_program, (unsigned)inst.drum_timbre,
            (unsigned)inst.pad_program, (unsigned)inst.pad_spec->solo_line);
    }
    GeneratorOptions ov = resolve_seed_options(4u, -1);
    ov.comp_program_plus_one = 6u;  /* PC 5 */
    ov.bass_program = 35u;          /* Fretless */
    ov.drum_program_plus_one = 41u; /* PC 40 Brush */
    ov.pad_program = 42u;           /* Cello solo_line */
    ArrangementInstrumentsC oi = resolve_l1_instruments(&ov);
    printf("ov %u %u %u %u %u %u %u %u\\n",
        (unsigned)oi.comp_program, (unsigned)oi.bass.program, (unsigned)oi.bass.cc74,
        (unsigned)oi.bass.base_vel, (unsigned)oi.drum_program, (unsigned)oi.drum_timbre,
        (unsigned)oi.pad_program, (unsigned)oi.pad_spec->solo_line);
    return 0;
}
`;
    const cPath = path.join(tmp, 'check.c');
    const binPath = path.join(tmp, 'check');
    fs.writeFileSync(cPath, cSrc, 'utf8');
    execFileSync('cc', ['-std=gnu17', '-O2', '-Wall', '-Wextra', '-Werror', cPath, '-o', binPath, '-lm'], { stdio: 'pipe' });
    const lines = execFileSync(binPath, [], { encoding: 'utf8' }).trim().split('\n');
    const timbreEnum = { brush: 0, electro: 1, jazz_kit: 2, rim_acoustic: 3, full_acoustic: 4 } as const;
    for (let g = 0; g < GROOVE_MODES.length; ++g) {
      const groove = GROOVE_MODES[g];
      const style = (['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const)[Math.floor(g / 2)];
      const cfg = { ...resolveSeedToConfig(11, style), groove };
      const plan = createArrangementPlan(cfg);
      const { comp, bass, drum, pad } = plan.instruments;
      const expected = `def ${g} ${comp.program} ${bass.program} ${bass.cc74Cutoff} ${bass.baseVelocity} ${drum.program} ${timbreEnum[drum.timbreFamily]} ${pad.program} ${pad.spec.soloLine ? 1 : 0}`;
      assert.equal(lines[g], expected);
    }
    const ovPlan = createArrangementPlan({
      ...resolveSeedToConfig(4),
      pianoProgram: 5,
      bassProgram: 35,
      drumProgram: 40,
      padProgram: 42,
    });
    const { comp, bass, drum, pad } = ovPlan.instruments;
    assert.equal(
      lines[GROOVE_MODES.length],
      `ov ${comp.program} ${bass.program} ${bass.cc74Cutoff} ${bass.baseVelocity} ${drum.program} ${timbreEnum[drum.timbreFamily]} ${pad.program} ${pad.spec.soloLine ? 1 : 0}`
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
