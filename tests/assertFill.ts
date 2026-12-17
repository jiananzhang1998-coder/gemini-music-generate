import assert from 'node:assert/strict';
import { MIDI_PPQN } from '../src/engine/midiNotes';
import type { ProgressionResult } from '../src/engine/types';

// Check actual attacks on the written grid and sounding backing gates after the clock.
// A following chord's pickup belongs to this beat too, irrespective of its chord ID.
export function assertAfeFillRoles(p: ProgressionResult) {
  const piano = p.config.groove.startsWith('pianosong');
  for (const b of p.fillBars) {
    const label = `${p.config.groove} #${p.config.seed} bar ${b}`;
    const end = b * 4;
    const startTick = (end - 1) * MIDI_PPQN;
    const attacks = p.notes.filter(n => n.gridTick! >= startTick && n.gridTick! < end * MIDI_PPQN);
    if (!piano) {
      assert.equal(attacks.length, 0, label + ' beat four belongs to the drummer');
      continue;
    }
    for (const lane of [p.drums, p.bassNotes, p.padNotes]) {
      assert.ok(lane.every(n => n.startBeat >= end || n.startBeat + n.durationBeats <= end - 1),
        label + ' backing overlaps the piano solo');
    }
    const heads = attacks.filter(n => n.hand === 'RH');
    assert.ok(heads.every(n => n.midi <= 72), label);
    assert.deepEqual(heads.map(n => n.gridTick! - startTick), [0, 120, 240, 360], label);
  }
}
