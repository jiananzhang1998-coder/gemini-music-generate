// bun scripts/audit-phrase-blocks.ts [seeds per tier | --seed=N] [--pad-on]
import assert from 'node:assert/strict';
import { assertCompGestures } from '../tests/assertCompGestures';
import { createArrangementPlan, generateArrangementScore, performArrangement } from '../src/engine/harmonyEngine';
import { exportProgressionToMidiBytes } from '../src/engine/midiExport';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';

const args = process.argv.slice(2);
const padOn = args.includes('--pad-on');
const inputs = args.filter(x => x !== '--pad-on');
const input = inputs[0] ?? '2000';
const single = input.startsWith('--seed=');
const last = Number(single ? input.slice(7) : input);
assert.ok(inputs.length <= 1 && Number.isSafeInteger(last) && last >= 1 && last <= 999999,
  'Use [seed count | --seed=N] [--pad-on]');

for (const textureComplexity of ['complex', 'simple'] as const) {
  const total = { songs: 0, slots: 0, drumHits: 0, bassNotes: 0, compNotes: 0,
    compGestures: 0, playedGestures: 0, padWritten: 0, padPlayed: 0, padSongs: 0, jazzPadSongs: 0, smf0Bytes: 0, smf1Bytes: 0 };
  for (let seed = single ? last : 1; seed <= last; seed++) {
    const config = { ...resolveSeedToConfig(seed), textureComplexity };
    if (padOn && textureComplexity === 'complex') config.padEnabled = true;
    const label = textureComplexity + ' ' + config.groove + ' #' + seed;
    try {
      const plan = createArrangementPlan(config);
      const two = generateArrangementScore(plan, 2), four = generateArrangementScore(plan, 4);
      // Compare the straight score too. A later gate or dropout can hide a mismatch in either SMF.
      for (const part of ['chords', 'fillBars', 'drumScore', 'bassScore', 'comp', 'phrased', 'padScore'] as const)
        assert.deepEqual(two[part], four[part], label + ' straight ' + part);

      const song = performArrangement(two), reference = performArrangement(four);
      total.compGestures += assertCompGestures(two.phrased.notes, label + ' phrased');
      total.playedGestures += assertCompGestures(song.notes, label + ' played');
      for (const format of [0, 1] as const) {
        const a = exportProgressionToMidiBytes(song, format);
        const b = exportProgressionToMidiBytes(reference, format);
        assert.equal(a.length, b.length, label + ' SMF ' + format + ' length');
        for (let i = 0; i < a.length; ++i)
          if (a[i] !== b[i]) assert.fail(label + ' SMF ' + format + ' byte ' + i + ' (2 bars ' + a[i] + ', 4 bars ' + b[i] + ')');
        if (format === 0) total.smf0Bytes += a.length;
        else total.smf1Bytes += a.length;
      }
      total.songs++;
      total.slots += plan.slots.length;
      total.drumHits += two.drumScore.hits.length;
      total.bassNotes += two.bassScore.bassNotes.length;
      total.compNotes += two.phrased.notes.length;
      total.padWritten += two.padScore.notes.length;
      total.padPlayed += song.padNotes.length;
      if (song.activePadEnabled) {
        total.padSongs++;
        if (config.groove.startsWith('jazz')) total.jazzPadSongs++;
      }
    } catch (error) {
      console.error(label, 'Replay with bun scripts/audit-phrase-blocks.ts --seed=' + seed + (padOn ? ' --pad-on' : ''));
      throw error;
    }
  }
  console.log(textureComplexity, total);
}
