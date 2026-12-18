// bun scripts/audit-ensemble.ts [seeds=1000] [--bass-on] [--fills-off]
import assert from 'node:assert/strict';
import { ENSEMBLE_CUES } from '../src/engine/bandDirector';
import { bassFillStrokes } from '../src/engine/bassPattern';
import { createArrangementPlan, generateArrangementScore, performArrangement } from '../src/engine/harmonyEngine';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { bassLandings } from './bass-landing';

const args = process.argv.slice(2);
const count = Number(args.find(a => !a.startsWith('--')) ?? 1000);
assert.ok(Number.isSafeInteger(count) && count > 0 && count <= 999999);
const drumFillEnabled = !args.includes('--fills-off');
const forceBass = args.includes('--bass-on');
const histogram = () => Object.fromEntries(ENSEMBLE_CUES.map(cue => [cue, 0]));
const all = histogram(), endings = histogram();
const grooves: Record<string, {songs: number; phrases: number; steady: number; bass: number; drum: number; piano: number}> = {};
let verified = 0;
for (let seed = 1; seed <= count; ++seed) {
  const base = resolveSeedToConfig(seed);
  const plan = createArrangementPlan({ ...base, drumFillEnabled,
    ...(forceBass && { bassMode: 'on' as const, textureComplexity: 'complex' as const }) });
  const score = generateArrangementScore(plan), song = performArrangement(score);
  const row = grooves[base.groove] ??= { songs: 0, phrases: 0, steady: 0, bass: 0, drum: 0, piano: 0 };
  ++row.songs;
  const drumFills = new Set(song.drums.filter(n => n.isFill).map(n => n.bar));
  const performed = new Set(song.bassNotes.map(n => n.id));
  const landings = bassLandings(song);
  for (const bar of plan.bars) {
    ++all[bar.cue];
    const role = plan.songPalette!.sections[bar.section].slotRef;
    if (role !== 'intro' && role !== 'outro' && bar.barInSection % 4 === 3) {
      ++row.phrases;
      ++endings[bar.cue];
      if (bar.cue === 'steady_pocket') ++row.steady;
      if (drumFills.has(bar.bar)) ++row.drum;
      if (bar.transition === 'solo') {
        const fourth = (bar.bar * 4 - 1) * 480;
        const reply = song.notes.filter(n => n.hand === 'RH' && n.gridTick! >= fourth && n.gridTick! < fourth + 480);
        assert.deepEqual(reply.map(n => n.gridTick! - fourth), [0,120,240,360]);
        ++row.piano;
      }
    }
    const where = '#' + seed + ' bar ' + bar.bar;
    const bass = score.bassScore.bassNotes.filter(n => Math.floor(n.startBeat / 4) + 1 === bar.bar);
    const strokes = bass.filter(n => n.fillId);
    assert.equal(!!bar.bassFill, bar.cue === 'bass_spotlight', where);
    if (!bar.bassFill) { assert.equal(strokes.length, 0, where); continue; }
    const recipe = bassFillStrokes(bar.bassFill, base.groove === 'jazz');
    assert.deepEqual(strokes.map(n => n.startBeat % 4), recipe.map(r => r.beat), where);
    assert.ok(strokes.every(n => n.fillId === bar.bassFill && performed.has(n.id)), where);
    const attacks = bass.reduce((mask,n) => mask | (1 << (n.startBeat % 4 * 4)), 0);
    assert.equal(attacks & (bar.kickGrid.solo | bar.bassRestMask), 0, where);
    if (plan.contract.bassFeel === 'kick_lock')
      assert.equal(attacks & bar.kickGrid.pulse, bar.kickGrid.pulse, where);
    assert.equal(landings.get(strokes.at(-1)!.id)?.state, 'landed', where);
    ++verified;
    ++row.bass;
  }
}
console.log(JSON.stringify({ count, forceBass, drumFillEnabled, verified, all, endings, grooves }, null, 2));
