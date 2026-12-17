// bun scripts/audit-m3.ts [500] [--before path/to/unpacked/repo] [--midi [--out output/dir]]
// Compare like-for-like seeds. Without a second checkout the listening pair is mask 3 vs 7.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createArrangementPlan, generateProgression } from '../src/engine/harmonyEngine';
import { compileMidiScore, exportProgressionToMidiBytes } from '../src/engine/midiExport';
import { COMP_GRACE, MIDI_PPQN } from '../src/engine/midiNotes';
import { resolveSeedToConfig } from '../src/engine/seedFunnel';
import type { ChordEvent, ProgressionResult } from '../src/engine/types';

const { values, positionals } = parseArgs({ allowPositionals: true,
  options: { before: { type: 'string' }, midi: { type: 'boolean' }, out: { type: 'string' } } });
if (values.out && !values.midi) throw Error('--out requires --midi');
const count = Number(positionals[0] ?? 500);
if (positionals.length > 1 || !Number.isSafeInteger(count) || count < 1) throw Error('Expected a positive seed count');
const current = { createArrangementPlan, generateProgression, compileMidiScore, exportProgressionToMidiBytes };
type Engine = typeof current;
const old = values.before && resolve(values.before, 'src/engine');
const previous: Engine | undefined = old ? {
  ...await import(join(old, 'harmonyEngine.ts')), ...await import(join(old, 'midiExport.ts')),
} : undefined;
const pc = (x: number) => (x + 12) % 12;
const has = (c: ChordEvent, x: number) => c.intervals.some(n => n % 12 === x);
const minorThird = (c: ChordEvent) => has(c, 3) && !has(c, 4);
const dominant = (c: ChordEvent) => has(c, 10) && (has(c, 4) || (has(c, 5) && !has(c, 3)));
const same = (a: ChordEvent, b: ChordEvent) =>
  a.rootPc === b.rootPc && a.qualityId === b.qualityId && a.bassPc === b.bassPc;
const connector = (c: ChordEvent) => c.harmonyStep === 3;
const duration = (c: ChordEvent) => c.timing?.scoreDuration ?? c.durationBeats;
const tick = (beat: number) => Math.round(beat * MIDI_PPQN);

// Measure the union of performed key-down intervals, clipped at chord boundaries.
// Do not add simultaneous notes, count ornaments, or infer sustain from CC64.
function compWindow(song: ProgressionResult, c: ChordEvent) {
  const start = tick(c.beatStart), end = tick(c.beatStart + c.durationBeats);
  let first = Infinity, cursor = start, total = 0;
  for (const n of song.notes) {
    if (n.chordId !== c.id || n.articulation === 'passing' || ((n.compFlags ?? 0) & COMP_GRACE)) continue;
    const on = Math.max(start, tick(n.startBeat)), off = Math.min(end, tick(n.startBeat + n.durationBeats));
    if (off <= on) continue;
    first = Math.min(first, on);
    total += Math.max(0, off - Math.max(cursor, on));
    cursor = Math.max(cursor, off);
  }
  return { delay: (first - start) / MIDI_PPQN, gate: total / MIDI_PPQN };
}

// Use CH-MAP v3 bass pitches after MIDI range and retrigger handling. The source
// supplies slot ownership even for pickups that cross the written bar boundary.
function midiTracks(engine: Engine, song: ProgressionResult) {
  const first = new Map<string, number>();
  const down = new Map<number, { on: number; velocity: number }>(), lastOff = new Map<number, number>();
  const drumBars: string[][] = [];
  const bass: { on: number; off: number; pitch: number; velocity: number }[] = [];
  let i = 0;
  for (const { tick: at, data: [status, pitch, velocity] } of engine.compileMidiScore(song, 1).events) {
    const channel = status & 15, kind = status & 240, key = channel * 128 + pitch;
    if (kind === 128) {
      const note = down.get(key);
      if (!note) throw Error('Unmatched note-off on seed ' + song.config.seed);
      down.delete(key);
      lastOff.set(key, at);
      if (channel === 3) bass.push({ ...note, off: at, pitch });
      if (channel === 9) (drumBars[Math.floor(note.on / tick(4)) + 1] ??= [])
        .push([note.on, at, pitch, note.velocity].join('/'));
    } else if (kind === 144) {
      if (!channel || down.has(key) || lastOff.get(key) === at) throw Error('Invalid note-on on seed ' + song.config.seed);
      down.set(key, { on: at, velocity });
      if (channel !== 3) continue;
      const n = song.bassNotes[i++];
      if (!n || tick(n.startBeat) !== at) throw Error('MIDI bass onset mismatch on seed ' + song.config.seed);
      if (!first.has(n.chordId)) first.set(n.chordId, pitch);
    }
  }
  if (down.size || i !== song.bassNotes.length) throw Error('Incomplete MIDI on seed ' + song.config.seed);
  return { first, bass, drumBars };
}

// Compare only preserved written splits. Earlier edits may still change the
// performance, so separate changes to the drum part from other differences.
function splitTake(song: ProgressionResult, midi: ReturnType<typeof midiTracks>, c: ChordEvent) {
  const plan = song.arrangementPlan!, bar = plan.bars[c.bar - 1];
  const start = tick(c.beatStart), end = tick(c.beatStart + c.durationBeats);
  return {
    ...compWindow(song, c), start, end, drum: bar.drum, fill: bar.fill,
    drums: midi.drumBars[c.bar]?.sort().join(',') ?? '',
    bassOn: plan.slots[song.chords.indexOf(c)].bass,
    bass: midi.bass.filter(n => n.on < end && n.off > start),
  };
}

function splitCounts() {
  return { bars: 0, drumModeChanged: 0, fillChanged: 0, drumNotesChanged: 0, windowChanged: 0,
    gateChanged: 0, delayChanged: 0, short3: 0, short7: 0, late3: 0, late7: 0,
    bassModeChanged: 0, bassOnBoth: 0, bassNotesChanged: 0, bassPitchSequenceChanged: 0,
    bassTimingChanged: 0, bassVelocityChanged: 0,
    silentBass3: 0, silentBass7: 0 };
}

type SplitTake = ReturnType<typeof splitTake>;
function compareSplit(row: ReturnType<typeof splitCounts>, off: SplitTake, on: SplitTake) {
  row.bars++;
  if (off.drum !== on.drum) row.drumModeChanged++;
  if (off.fill !== on.fill) row.fillChanged++;
  if (off.drums !== on.drums) row.drumNotesChanged++;
  if (off.start !== on.start || off.end !== on.end) row.windowChanged++;
  if (off.gate !== on.gate) row.gateChanged++;
  if (off.delay !== on.delay) row.delayChanged++;
  if (off.gate < 0.4) row.short3++;
  if (on.gate < 0.4) row.short7++;
  if (off.gate && off.delay >= 0.5) row.late3++;
  if (on.gate && on.delay >= 0.5) row.late7++;
  if (off.bassOn !== on.bassOn) row.bassModeChanged++;
  if (off.bassOn && on.bassOn) {
    row.bassOnBoth++;
    if (JSON.stringify(off.bass) !== JSON.stringify(on.bass)) row.bassNotesChanged++;
    if (off.bass.map(n => n.pitch).join() !== on.bass.map(n => n.pitch).join()) row.bassPitchSequenceChanged++;
    if (off.bass.map(n => [n.on, n.off]).join() !== on.bass.map(n => [n.on, n.off]).join()) row.bassTimingChanged++;
    if (off.bass.map(n => n.velocity).join() !== on.bass.map(n => n.velocity).join()) row.bassVelocityChanged++;
    if (!off.bass.length) row.silentBass3++;
    if (!on.bass.length) row.silentBass7++;
  }
}

type FillWindow = ReturnType<typeof compWindow>;
const baselineFills = new Map<string, FillWindow>();
const matchedFills = { sameSeedBarAndChords: 0, lateBefore: 0, lateAfter: 0, shortBefore: 0, shortAfter: 0 };

function audit(engine: Engine) {
  const totals = { boundaries: 0, M3Bars: 0, wholeBar: 0, bothSlots: 0, lastSlotOnly: 0 };
  const structure: Record<string, number> = {}, protection: Record<string, number> = {
    incomingIiVFirstChordChanged: 0, incomingIiVShortened: 0, incomingIiVCrossShortened: 0,
    incomingIiVShortenedWithNewRoot: 0 };
  const crossDomain = { source: 0, edited: 0, stillCrossAtBoundary: 0, advancedToTail: 0,
    writtenDominant: 0, wholeWrittenDominant: 0, wholeWrittenDominantEdited: 0 };
  const pairsByStyle: Record<string, Record<string, number>> = {};
  const retainedSplitMask3vs7 = { all: splitCounts(), sameDrums: splitCounts() };
  const lines: Record<string, number> = {}, switches: Record<string, number> = {};
  const performance: Record<string, Record<string, number>> = {};
  const flags: Record<string, { count: number; examples: string[] }> = {};
  const hit = (table: Record<string, number>, key: string) => { table[key] = (table[key] ?? 0) + 1; };
  for (let seed = 1; seed <= count; ++seed) {
    const cfg = resolveSeedToConfig(seed);
    const song = engine.generateProgression(cfg), plan = song.arrangementPlan!;
    const midi = midiTracks(engine, song), bass = midi.first;
    const style = pairsByStyle[song.songPalette!.style] ??= {
      songs: 0, buildup: 0, sameDomainTonicBuildup: 0, pairs: 0, classic: 0, dom_pedal: 0, backdoor: 0, epic: 0 };
    style.songs++;
    const flag = (name: string, bar: number) => {
      const entry = flags[name] ??= { count: 0, examples: [] };
      entry.count++;
      const site = seed + '/' + bar;
      if (entry.examples.length < 5 && !entry.examples.includes(site)) entry.examples.push(site);
    };
    // Mask 3 keeps both other modules active. Compare the score before groove displacement.
    const source = engine.createArrangementPlan({ ...cfg, harmonyL2Mask: 3 }).slots.map(s => s.harmony);
    let offSong: ProgressionResult, offMidi: ReturnType<typeof midiTracks>;
    for (const mask of [0, 1, 2, 3, 4, 5, 6, 7]) {
      const slots = mask === 7 ? song.chords : mask === 3 ? source :
        engine.createArrangementPlan({ ...cfg, harmonyL2Mask: mask }).slots.map(s => s.harmony);
      const prefix = 'mask' + mask + '.';
      switches[prefix + 'M3Slots'] ??= 0;
      for (const [i, c] of slots.entries()) {
        const next = slots[i + 1], dep = c.tonalContext?.departure;
        if (!(mask & 4) && (connector(c) || c.step2Module === 'M3_passing' || dep?.source === 'connector'))
          flag(prefix + 'M3WhileOff', c.bar);
        if (!connector(c)) continue;
        hit(switches, prefix + 'M3Slots');
        if (dep?.role === 'prep_ii' || dep?.role === 'sub_v' || c.appliedLength === 3)
          flag(prefix + 'iiVOrSubV', c.bar);
        if (!(mask & 2) && ['backdoor_cadence', 'aeolian_cadence'].includes(c.tonalContext!.localColor))
          flag(prefix + 'borrowWhileM2Off', c.bar);
        if (!(mask & 1) && next && next.cycleIndex !== c.cycleIndex && dominant(c) &&
            pc(c.rootPc - next.rootPc) === 7 && next.rootPc !== next.tonalDomainPc)
          flag(prefix + 'appliedDominantWhileM1Off', c.bar);
      }
    }
    for (let i = 1; i + 1 < song.chords.length; ++i) {
      const a = song.chords[i-1], c = song.chords[i], b = song.chords[i+1];
      const dim = c.qualityId === 'dim7';
      const walk = a.bar === c.bar && a.rootPc === c.rootPc && a.qualityId === c.qualityId && a.bassPc !== c.bassPc;
      if (c.step2Module === 'M3_passing' || (connector(c) && (dim || walk))) {
        const tag = (connector(c) ? 'seam.' : 'inside.') + (dim ? 'dim' : 'walk');
        hit(lines, tag);
        const steps = dim ? [1] : [-1, -2];
        const valid = [c.bassPc - a.bassPc, b.bassPc - c.bassPc].every(d => steps.some(s => pc(d - s) === 0));
        if (!valid || (dim && minorThird(b) && has(b, 6))) flag(tag + '.badScore', c.bar);
        const [x, y, z] = [a, c, b].map(ch => bass.get(ch.id));
        if (x === undefined || y === undefined || z === undefined) {
          if (plan.slots.slice(i-1, i+2).every(s => s.bass)) flag(tag + '.missingAttack', c.bar);
          else hit(lines, tag + '.bassOff');
        } else if (pc(x) !== a.bassPc || pc(y) !== c.bassPc || pc(z) !== b.bassPc) flag(tag + '.wrongMidiPitch', c.bar);
        else if (steps.includes(y-x) && steps.includes(z-y)) hit(lines, tag + '.literalMidi');
        else if (valid) flag(tag + '.octaveJump', c.bar);
        else hit(lines, tag + '.otherMidi');
      }
      if (c.cycleIndex === b.cycleIndex) continue;
      const section = song.songPalette!.sections[c.cycleIndex], seam = section.seam;
      const written = source.filter(ch => ch.bar === c.bar);
      const actual = song.chords.filter(ch => ch.bar === c.bar);
      const tail = written.at(-1)!, head = source[source.indexOf(tail) + 1];
      const cross = tail.tonalDomainPc !== head.tonalDomainPc;
      const edited = actual.some(connector);
      // The new last slot may already belong to the incoming domain.
      if (cross) {
        crossDomain.source++;
        if (edited) crossDomain.edited++;
        if (c.tonalDomainPc !== b.tonalDomainPc) crossDomain.stillCrossAtBoundary++;
        else if (edited && c.tonalDomainPc === head.tonalDomainPc) crossDomain.advancedToTail++;
        if (dominant(tail)) {
          crossDomain.writtenDominant++;
          if (duration(tail) === 4) {
            crossDomain.wholeWrittenDominant++;
            if (edited) crossDomain.wholeWrittenDominantEdited++;
          }
        }
      }
      if (seam === 'buildup') {
        style.buildup++;
        if (!cross && head.rootPc === head.tonalDomainPc && minorThird(head) === plan.minor)
          style.sameDomainTonicBuildup++;
      }
      const shape = actual.map(ch => (connector(ch) ? 'M3' : 'keep') + '(' + duration(ch) + ')').join('+');
      hit(structure, seam + '.' + shape);
      totals.boundaries++;
      if (edited) {
        totals.M3Bars++;
        if (actual.length === 1) totals.wholeBar++;
        else if (actual.every(connector)) totals.bothSlots++;
        else totals.lastSlotOnly++;
      }
      if (written.length > 1) {
        hit(protection, 'alreadySplit');
        if (written.length !== actual.length || !written.every((ch, j) => same(ch, actual[j]) && duration(ch) === duration(actual[j]))) {
          flag('changedOriginalSplit', c.bar);
        } else if (!edited) {
          offSong ??= engine.generateProgression({ ...cfg, harmonyL2Mask: 3 });
          offMidi ??= midiTracks(engine, offSong);
          const off = splitTake(offSong, offMidi, offSong.chords[source.indexOf(tail)]);
          const on = splitTake(song, midi, c);
          compareSplit(retainedSplitMask3vs7.all, off, on);
          if (off.drum === on.drum && off.fill === on.fill && off.drums === on.drums)
            compareSplit(retainedSplitMask3vs7.sameDrums, off, on);
        }
      }
      const first = written[0], prev = source[source.indexOf(first) - 1];
      if (prev && minorThird(prev) && pc(first.rootPc - prev.rootPc) === 5 && dominant(first)) {
        hit(protection, 'incomingIiV');
        if (!same(first, actual[0])) hit(protection, 'incomingIiVFirstChordChanged');
        else if (duration(actual[0]) < duration(first)) {
          protection.incomingIiVShortened++;
          if (cross) protection.incomingIiVCrossShortened++;
          if (first.rootPc !== c.rootPc) protection.incomingIiVShortenedWithNewRoot++;
        }
      }
      if (connector(c) && duration(c) === 4 && !(prev && prev.rootPc === first.rootPc &&
          first.rootPc === c.rootPc && dominant(c) && pc(c.rootPc - b.rootPc) === 7))
        flag('unexpectedFullBar', c.bar);
      if (actual.length === 2 && actual.every(connector)) {
        const domain = first.tonalDomainPc!;
        const roots = [pc(a.rootPc - domain), pc(c.rootPc - domain)].join(',');
        const kind = { '7,7': 'classic', '5,7': 'dom_pedal', '5,10': 'backdoor', '8,10': 'epic' }[roots];
        style.pairs++;
        hit(style, kind ?? 'other');
        if (seam !== 'buildup' || b.rootPc !== domain || domain !== b.tonalDomainPc || !kind)
          flag('unexpectedPair', c.bar);
      }
      if (a.bar !== c.bar) continue;
      // These groups intentionally overlap. The all-split cohort includes retained written ii–Vs.
      const bar = plan.bars[c.bar-1];
      const mode = bar.drum === 'drum_drop' ? 'drop' : bar.fill ? 'fill' : 'plain';
      if (connector(c) && duration(c) < 2 && mode !== 'plain') flag('shortSlotWithFillOrDrop', c.bar);
      const { gate, delay } = compWindow(song, c);
      // Removing a connector also changes the set of split bars. Keep a second
      // comparison restricted to the exact same written chords over a fill.
      if (previous && mode === 'fill') {
        const id = [seed, c.bar, a.symbol, c.symbol, duration(c)].join('/');
        if (engine === previous) baselineFills.set(id, { gate, delay });
        else {
          const old = baselineFills.get(id);
          if (old) {
            matchedFills.sameSeedBarAndChords++;
            if (old.gate && old.delay >= 0.5) matchedFills.lateBefore++;
            if (gate && delay >= 0.5) matchedFills.lateAfter++;
            if (old.gate < 0.4) matchedFills.shortBefore++;
            if (gate < 0.4) matchedFills.shortAfter++;
          }
        }
      }
      const groups = ['allSplit', connector(c) ? 'M3' : 'retained'];
      for (const key of groups.flatMap(group => [group, group + '.' + mode])) {
        const row = performance[key] ??= {};
        hit(row, 'slots');
        if (gate === 0) hit(row, 'silentComp');
        else if (delay >= 0.5) hit(row, 'lateCompGeHalfBeat');
        if (gate < 0.4) hit(row, 'gateLt0.4');
        if (bar.drum === 'stripped' && a.bassPc === c.bassPc && plan.slots[i].bass) {
          hit(row, 'sameStrippedBass');
          if (!song.bassNotes.some(n => n.startBeat < b.beatStart && n.startBeat + n.durationBeats > c.beatStart))
            hit(row, 'silentStrippedBass');
        }
      }
    }
  }
  return { songs: count, totals, structure, protection, crossDomain, pairsByStyle, retainedSplitMask3vs7,
    switches, lines, performance, flags };
}

const excerpts = [
  [66, 34, '借调段末 C#7sus4 进入 G 小调和弦'],
  [150, 20, '钢琴曲跨域时的半音低音与副属降九'],
  [84, 36, '钢琴左手从降 E 到 A 的连接'],
  [3, 8, '低音跨三全音时的右手声部连接'],
  [25, 20, 'R&B 副歌入口的准备和弦'],
  [85, 4, 'R&B 前奏结束时的低音与属和弦'],
  [2365, 12, '钢琴曲回主前的降六、降七上行'],
  [6, 4, '前奏进入下一句的二级和弦'],
  [12, 20, '保留小调二五与降六级落点'],
  [13, 12, '减七低音级进与钢琴进入时机'],
  [14, 28, '借调段内的 G7 与降六级落点'],
  [16, 20, '同根大和弦转小和弦'],
  [18, 28, '鼓组刹停时的二五解决'],
  [36, 16, '后门进行回到 D 大调'],
  [111, 20, '同根属化保留整小节，作为对照'],
  [223, 4, '小调属踏板与第三拍低音'],
] as const;

function exportPairs() {
  const root = resolve(values.out ?? 'output/m3-v2.1');
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, 'ab-'));
  const readme = ['# M3 段落连接试听', '',
    previous ? 'A 为改动前的版本，B 为改动后的版本。两版均开启 M1、M2 和 M3。'
      : 'A 关闭 M3，B 开启 M3。两版均开启 M1、M2。',
    '每对文件使用相同种子、速度与风格，均为整曲 MIDI。点击 A 或 B 打开文件。小节号从 1 开始。建议从段尾前一小节听到下一段第二小节。', '',
    '和弦按谱面分组，斜线表示低音。括号中是谱面拍数。最后一列只测段尾末和弦，依次为钢琴首次进入距和弦起点的拍数和实际按键覆盖的拍数。重叠按键只计一次，排除装饰音、踏板及音色尾音。', '',
    '| 种子 | 律动 | 段尾小节 | 段界 | 试听 | 关注点 | 前一小节 → 段尾 → 下一段前两小节 | 首击 / 按键覆盖（拍） |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |'];
  for (const [seed, bar, focus] of excerpts) {
    const cfg = resolveSeedToConfig(seed);
    for (const [label, engine] of [['A', previous ?? current], ['B', current]] as const) {
      const song = engine.generateProgression(!previous && label === 'A' ? { ...cfg, harmonyL2Mask: 3 } : cfg);
      const name = 'seed' + String(seed).padStart(4, '0') + '_bar' + bar + '_' + label + '.mid';
      const at = (b: number) => song.chords.filter(c => c.bar === b);
      const boundary = at(bar)[0].cycleLabel + ' → ' + at(bar+1)[0].cycleLabel;
      const phrase = [bar-1, bar, bar+1, bar+2].map(b => at(b).map(c =>
        c.symbol + (duration(c) === 4 ? '' : '(' + duration(c) + '拍)')).join(' ')).join(' → ');
      const { delay, gate } = compWindow(song, at(bar).at(-1)!);
      const timing = gate ? delay.toFixed(2) + ' / ' + gate.toFixed(2) : '无击键';
      writeFileSync(join(dir, name), engine.exportProgressionToMidiBytes(song, 1), { flag: 'wx' });
      readme.push('| ' + [seed, cfg.groove, bar, boundary, '[' + label + '](' + name + ')', focus, phrase, timing].join(' | ') + ' |');
    }
  }
  readme.push('', '[完整统计](audit.json) 使用种子 1 至 ' + count + '。试听样本独立于统计数量。各组的分母不同，matchedFills 仅对照同一种子、同一小节、和弦和时值相同且两版均有鼓花的拆分小节。延后至少半拍与覆盖不足 0.4 拍用于查找试听位置。',
    'retainedSplitMask3vs7 在每个版本内对照 M3 关闭与开启时保留的相同拆拍段尾。sameDrums 还要求鼓组模式、鼓花等级及本小节起音的鼓 MIDI 音符相同。贝斯仅在两侧都启用时比较，bassNotesChanged 包括力度和起止时刻，bassPitchSequenceChanged 只比较音高序列。',
    '跨域按关闭 M3 时的末槽与次段首槽判断，advancedToTail 记录提前进入新调域的次数。incomingIiVShortened 只计保留原属和弦并缩短其时值的段尾，含同根挂留解决。');
  writeFileSync(join(dir, 'README.md'), readme.join('\n') + '\n', { flag: 'wx' });
  return dir;
}

const report = { before: previous && audit(previous), current: audit(current), matchedFills: previous && matchedFills };
const out = values.midi ? exportPairs() : undefined;
if (out) writeFileSync(join(out, 'audit.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ ...report, out }, null, 2));
