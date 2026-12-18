import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { midiTracks } from '../../tests/readMidi';
import { GROOVE_MODES } from './corpus100';
import { GNU_C17_HEADER_CODE } from './gnuC17Source';
import { generateProgression } from './harmonyEngine';
import { PAD_PROGRAM_ORDER } from './instrumentWhitelist';
import { exportProgressionToMidiBytes } from './midiExport';
import { resolveSeedToConfig } from './seedFunnel';

test('C17 host PAD profiles match channel 4 in the exported MIDI for every groove and program', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pad-cc-'));
  try {
    writeFileSync(join(dir, 'harmony_engine.h'), GNU_C17_HEADER_CODE);
    const bin = join(dir, 'profiles');
    execFileSync('cc', ['-std=gnu17', '-Wall', '-Wextra', '-Werror', '-I', dir, '-x', 'c', '-', '-lm', '-o', bin], {
      input: `#include <stdio.h>
#include "harmony_engine.h"
int main(void) {
    for (unsigned g = 0; g < ${GROOVE_MODES.length}u; ++g) {
        for (size_t p = 0; p < sizeof PAD_PROGRAMS / sizeof *PAD_PROGRAMS; ++p) {
            uint8_t pc = PAD_PROGRAMS[p].program;
            const PadChannelCc *cc = resolve_pad_channel_cc(pc, g / 2u);
            if (!cc) return 1;
            printf("%u %d %d %d %d %d %d\\n", g, pc, cc->cc7, cc->cc72, cc->cc74, cc->cc91, cc->cc93);
        }
    }
    return 0;
}`,
    });
    const rows = execFileSync(bin, { encoding: 'utf8' }).trim().split('\n');
    const seen = new Set<string>();
    for (const seed of [1, 2, 4, 5, 6, 11, 12, 13, 25, 51]) {
      const cfg = resolveSeedToConfig(seed);
      const g = GROOVE_MODES.indexOf(cfg.groove);
      seen.add(cfg.groove);
      for (const [i, padProgram] of PAD_PROGRAM_ORDER.entries()) {
        const song = generateProgression({ ...cfg, textureComplexity: 'complex', padEnabled: true, padProgram });
        const [track] = midiTracks(exportProgressionToMidiBytes(song, 0));
        assert.ok(track.messages.some(m => m.status === 0x94 && (m.value ?? 0) > 0));
        const init = track.messages.filter(m => m.tick === 0);
        const pc = init.find(m => m.status === 0xc4)?.key;
        const values = [7, 72, 74, 91, 93].map(cc => init.find(m => m.status === 0xb4 && m.key === cc)?.value);
        assert.equal(rows[g * PAD_PROGRAM_ORDER.length + i], [g, pc, ...values].join(' '));
      }
    }
    assert.equal(seen.size, GROOVE_MODES.length);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
