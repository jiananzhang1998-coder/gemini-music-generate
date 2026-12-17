// Host-only SEED v2 check. The input hashes are read-only, including during packaging.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createArrangementPlan, generateArrangementScore, performArrangement } from '../src/engine/harmonyEngine';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import { BASS_INTENTS, type GeneratorConfig } from '../src/engine/types';
import { GNU_C17_HEADER_CODE } from '../src/engine/gnuC17Source';
import { exportProgressionToMidiBytes, compileMidiScore } from '../src/engine/midiExport';
import { COMP_GRACE, COMP_HEAD, COMP_RELEASE, DRUM_GM_NOTE, MIDI_PPQN } from '../src/engine/midiNotes';
import { midiTracks } from '../tests/readMidi';
import seeds from '../tests/fixtures/afe-seed-v2.json';

type Take = {
  group: string; seed: number; id?: string; overrides?: Partial<GeneratorConfig>;
  programs: number[]; writtenSha256: string; sha256: string;
};
type Score = ReturnType<typeof generateArrangementScore>;
const channels = { bass: 3, comp: 2, pad: 4, drum: 9 } as const;
const parts = Object.keys(channels) as (keyof typeof channels)[];
const pieces = ['kick','snare','ghost_snare','clap','closed_hat','open_hat','shaker','maracas','cabasa',
  'tambourine','triangle','ride','ride_bell','pedal_hat','brush_tap','brush_slap','brush_swirl','surdo_mute',
  'surdo_open','tom_low','tom_hi','tom_mid','crash','crash2','reverse_cymbal','side_stick'];
const alignments = ['DRUM_KICK', 'DRUM_SNARE', 'DRUM_HAT', 'DRUM_GHOST'];
const tick = (beat: number) => Math.round(beat * MIDI_PPQN);
const units = (beat?: number) => Number.isFinite(beat) ? Math.round(beat! * 60000) : 0xffffffff;
const sha = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
const args = process.argv.slice(2);
assert(!args.length || (args.length === 2 && args[0] === '--out'), 'usage: bun scripts/verify-afe-handoff.ts [--out NEW_DIRECTORY]');
const out = args[1];
if (out) {
  mkdirSync(out);
  for (const dir of ['default','pairings','probes']) mkdirSync(join(out, dir));
  save('probes/schema.json', {
    version: 1, ppqn: MIDI_PPQN, unitsPerBeat: 60000, absentUnits: 0xffffffff,
    parts, channels, pieces, alignments, bassIntents: BASS_INTENTS,
    common: ['part','startTick','endTick','slot','midi','velocity','flags'],
    bass: ['gateUnits','earliestUnits','changeUnits','cutUnits','snareUnits','jitterQ31','intent','targetSlot','targetMidi'],
    comp: ['hand','group','rollMs','jitterTicks','gateLimitTick'],
    pad: ['releaseLeadTicks'],
    drum: ['piece','alignment','onsetUnits','durationUnits','earliestUnits','releaseUnits'],
    cc: ['cc','padExpressionTick','value'],
  });
}
function save(path: string, data: unknown) {
  if (out) writeFileSync(join(out, path), data instanceof Uint8Array ? data : JSON.stringify(data, null, 2) + '\n');
}

// Compare the written grid, not note-on order. Keep duplicates and all sub-tick intentions.
function written(s: Score) {
  const ids = new Map(s.chords.map((h, i) => [h.id, i]));
  const rows: string[] = [];
  function add(...row: number[]) {
    assert(row.every(Number.isSafeInteger));
    rows.push(row.join(' '));
  }
  for (const n of s.bassScore.bassNotes) {
    add(0, tick(n.startBeat), tick(n.startBeat + n.durationBeats), ids.get(n.chordId)!, n.midi, n.velocity,
      +n.lockKick | (+n.independentPulse << 1), units(n.gate), units(n.earliest), units(n.change), units(n.cut),
      units(n.snare), Math.round(n.jitter * 2147483648), BASS_INTENTS.indexOf(n.intent), n.targetSlot ?? 0, n.targetMidi ?? 0);
  }
  const notes = s.phrased.notes;
  for (let i = 0; i < notes.length;) {
    const first = notes[i];
    let end = i + 1;
    while (first.groupId && notes[end]?.groupId === first.groupId && first.startBeat === notes[end].startBeat) end++;
    const head = notes.slice(i,end).find(n => (n.compFlags ?? 0) & COMP_HEAD);
    const next = notes[end];
    const limit = head?.groupId && head.hand === 'RH' ? Math.min(head.compEndTick!,
      next?.groupId && next.chordId === head.chordId ? tick(next.startBeat) : Infinity) - 24 : 0;
    for (; i < end; i++) {
      const n = notes[i], gate = tick(n.startBeat + n.durationBeats), flags = n.compFlags ?? 0;
      const movable = !(flags & (COMP_GRACE | COMP_RELEASE)) && gate === n.compGateTick && gate < limit;
      add(1, tick(n.startBeat), gate, ids.get(n.chordId)!, n.midi, n.velocity, flags,
        n.hand === 'RH' ? 1 : 2, n.groupId ?? 0, Math.round(n.rollOffsetMs ?? 0), n.jitterTicks ?? 0, movable ? limit : 0);
    }
  }
  for (const n of s.padScore.notes) add(2, n.onTick, n.offTick, ids.get(n.chordId)!, n.midi, n.velocity, 0, n.releaseLead);
  for (const h of s.drumScore.hits) {
    const at = (h.bar - 1) * 4 + h.straightBeatInBar;
    add(3, tick(at), tick(at + h.durationBeats), -1, DRUM_GM_NOTE[h.piece], h.velocity,
      +h.isFill | (h.unwarpedBeatInBar ? 2 : 0), pieces.indexOf(h.piece), alignments.indexOf(h.role),
      units(at), units(h.durationBeats), units(h.earliestBeat), units(h.releaseBy));
  }
  for (const p of s.padScore.expression) rows.push('cc ' + p.tick + ' ' + p.value);
  return rows.sort();
}

function native(bin: string, item: Take, score: Score) {
  const o = item.overrides ?? {};
  const plusOne = (pc?: number | 'auto') => typeof pc === 'number' ? pc + 1 : 0;
  const params = [item.seed, plusOne(o.pianoProgram), o.bassProgram ?? 0, o.padProgram ?? 0,
    plusOne(o.drumProgram), o.padEnabled == null ? 0 : o.padEnabled ? 1 : 2,
    +(o.bassMode === 'off'), +(o.drumsEnabled === false)];
  const lines = execFileSync(bin, params.map(String), {encoding:'utf8'}).trimEnd().split('\n');
  const { comp, bass, pad, drum } = score.plan.instruments;
  const label = item.group + ' #' + item.seed;
  assert.deepEqual(parts.map(k=>score.plan.instruments[k].program),item.programs,label + ' L1b programs');
  assert.equal(lines.shift(), [comp.program,bass.program,pad.program,drum.program,bass.cc74Cutoff,
    bass.baseVelocity,+pad.spec.soloLine].join(' '), label + ' L1b instruments');
  const expected = written(score);
  for (const width of [2,4]) {
    const count = lines.indexOf('done');
    assert.equal(count, expected.length, label + ' width ' + width);
    const actual = lines.splice(0,count).sort();
    lines.shift();
    for (let i = 0; i < count; ++i) assert.equal(actual[i], expected[i], label + ' L3 width ' + width + ' event ' + i);
  }
  assert(!lines.length);
  return expected;
}

function auditMidi(score: Score, item: Take) {
  const song = performArrangement(score);
  const bytes = exportProgressionToMidiBytes(song, 1, {loop:false});
  const events = midiTracks(bytes).flatMap(t => t.messages);
  const hash = sha(bytes);
  const label = item.group + ' #' + item.seed;
  assert.equal(hash, item.sha256, label + ' SMF1 changed');
  assert(events.every(m => parts.some(k => channels[k] === (m.status & 15))), label + ' unexpected channel');
  const tracks = Object.fromEntries(parts.map(k => {
    const ch = channels[k], pc = score.plan.instruments[k].program;
    const lane = events.filter(e => (e.status & 15) === ch);
    const programs = lane.filter(e => (e.status >> 4) === 12);
    const hits = lane.filter(e => (e.status >> 4) === 9 && e.value);
    if (programs.length || hits.length) {
      assert.deepEqual(programs.map(e => [e.tick,e.key]), [[0,pc]], label + ' channel ' + ch);
    }
    if (k === 'comp') assert(hits.every(e=>e.key <= 72), label + ' Comp range');
    const setup = lane.filter(e => (e.status >> 4) === 11 && e.tick === 0).map(e => [e.key, e.value]);
    return [k,{ch, program:pc, smfPC:programs[0]?.key ?? null, attacks:hits.length, tick0Cc:setup,
      eventsSha256:sha(JSON.stringify(lane.map(e => [e.tick,e.status,e.key,e.value])))}];
  }));
  const {events: midi, endTick} = compileMidiScore(song,1,{loop:false});
  const tempo = midi.filter(e => e.data[0] === 255 && e.data[1] === 81)
    .map(({tick,data})=>[tick,data[3]*65536 + data[4]*256 + data[5]]);
  const file = item.group + '/' + item.seed + '.mid';
  save(file,bytes);
  return {file,tracks,tempo,endTick};
}

function probe(s: Score, rows: string[]) {
  const {config,structure,bars,slots,instruments} = s.plan;
  const stops = bars.filter(b=>b.releaseBeat !== undefined)
    .map(b=>({bar:b.bar,startTick:tick(b.releaseBeat!),endTick:b.bar*1920}));
  const bySlot = slots.map(({harmony:h,timing,attackOnce,bass,avoidMask},idx)=>{
    assert(h.chordScaleIntervals! > 0 && h.chordScaleIntervals! <= 4095 && h.tonalContext);
    return {idx,bar:h.bar,symbol:h.symbol,root:h.rootPc,bass:h.bassPc,quality:h.qualityId,
      intervals:h.intervals,scale:h.chordScaleIntervals,tsd:h.tsdFunction,mustResolve:h.mustResolve,
      tonalDomainPc:h.tonalDomainPc,localTonalCenterPc:h.localTonalCenterPc,appliedLength:h.appliedLength,
      targetMinor:h.appliedTargetMinor,borrowedSource:h.borrowedSource,borrowScope:h.borrowScope,
      harmonyStep:h.harmonyStep,tonal:h.tonalContext,timing,attackOnce,bassPlanned:bass,avoidMask};
  });
  switch (config.seed) {
    case 4: assert(bySlot[25].tonal.arrival && bySlot[25].tonal.departure); break;
    case 7: assert.equal(bySlot[20].tonal.departure?.nextTargetQuality,'neutral'); break;
    case 9: assert(stops.some(x=>x.startTick===22440 && x.endTick===23040)); break;
    case 320: assert.equal(bySlot[16].symbol,'F9'); break;
  }
  save('probes/' + config.seed + '.json',{seed:config.seed,ppqn:MIDI_PPQN,config,instruments,structure,
    bars,stops,slots:bySlot, written:rows.map(r=>r.startsWith('cc ') ? ['cc',...r.slice(3).split(' ').map(Number)] : r.split(' ').map(Number))});
}

function run(bin: string, input: Take[]) {
  const cases = new Set<string>();
  const outputs = [];
  let total = 0, peak = 0;
  for (const item of input) {
    const {group,seed,overrides} = item;
    const key = group + '/' + seed;
    assert(!cases.has(key) && Number.isSafeInteger(seed) && seed > 0 && seed <= 0xffffffff);
    cases.add(key);
    assert.equal(!!overrides,group==='pairings');
    const config = {...resolveSeedToConfig(seed), ...overrides};
    const plan = createArrangementPlan(config);
    const score = generateArrangementScore(plan,4);
    const rows = native(bin,item,score);
    const notes = rows.length - score.padScore.expression.length;
    assert(plan.structure && plan.structure.sections.length<=14 && plan.slots.length<=256 && notes<=7168);
    assert.equal(sha(rows.join('\n')),item.writtenSha256,key + ' written score changed');
    const narrow = generateArrangementScore(plan,2);
    assert.equal(sha(written(narrow).join('\n')),item.writtenSha256,key + ' TS block width');
    if (group !== 'pairings' && [4,7,9,320].includes(seed)) probe(score,rows);
    const smf = auditMidi(score,item);
    outputs.push({...item,groove:config.groove,drumRow:plan.kit.code,bpm:config.tempoBpm,
      bars:plan.bars.length,slots:plan.slots.length,straightNotes:notes,...smf});
    total += notes;
    peak = Math.max(peak,notes);
  }
  const defaults = outputs.filter(x=>x.group==='default'), pairings = outputs.filter(x=>x.group==='pairings');
  assert.equal(defaults.length,100);
  assert.equal(pairings.length,10);
  assert.equal(outputs.length,111);
  assert.equal(new Set(pairings.map(x=>x.groove)).size,10);
  assert.equal(new Set(defaults.map(x=>x.drumRow)).size,20);
  for (const key of ['default/4','default/7','default/9','probes/320']) assert(cases.has(key));
  save('index.json',outputs);
  console.log(JSON.stringify({seedVersion:2,format:'SMF1',loop:false,ppqn:MIDI_PPQN,
    defaults:defaults.length,pairings:pairings.length,extra:1,matched:outputs.length,
    widths:[2,4],writtenNotes:total,peakNotes:peak,headerSha256:sha(GNU_C17_HEADER_CODE)},null,2));
}
const tmp = mkdtempSync(join(tmpdir(),'afe-seed-check-'));
try {
  const bin = join(tmp,'written');
  writeFileSync(join(tmp,'harmony_engine.h'),GNU_C17_HEADER_CODE);
  execFileSync(process.env.CC ?? 'cc',['-std=gnu17','-O2','-Wall','-Wextra','-Werror','-I',tmp,
    fileURLToPath(new URL('../tests/c17_written.c',import.meta.url)),'-lm','-o',bin],{stdio:'inherit'});
  run(bin,seeds as Take[]);
} finally {
  rmSync(tmp,{recursive:true,force:true});
}

