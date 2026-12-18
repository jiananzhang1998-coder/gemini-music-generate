import type { EnsembleCue } from '../engine/bandDirector';
import { arrangementChecksum } from '../engine/arrangementChecksum';
import { getGrooveDrumKit, GROOVE_STYLE_META } from '../engine/corpus100';
import {
  createArrangementPlan, formatDomainTonic, generateArrangementScore, getRoleHarmonyPool, KEY_OPTIONS,
  performArrangement, resolveBpmAlignedSwingRatio,
  TEMPLATE_META, TEMPLATE_ORDER,
} from '../engine/harmonyEngine';
import { MIDI_PPQN, transportStepTicks } from '../engine/midiNotes';
import {
  BRIDGE_LABELS, BRIDGE_POOLS, DRUM_LABELS, INTRO_IDS, INTRO_LABELS, INTRO_WEIGHTS,
  OUTRO_IDS, OUTRO_LABELS, OUTRO_WEIGHTS, STYLES, STYLE_FORM_OPTIONS,
} from '../engine/sectionArrangement';
import {
  getGrooveBpmRange, getUnifiedCompPool, inspectSeedFunnel,
  resolveSeedToConfig, STYLE_FORM_WEIGHTS, STYLE_MINOR_PCT, STYLE_PAD_PCT,
} from '../engine/styleRoller';
import { rollSeed, validSeed, type Conditions } from '../workbenchSeed';
import type { GrooveModeId, GrooveStyleBankId } from '../engine/types';
import { stages } from './baseline';
import type { layers } from './model';

type Layer = typeof layers[number];
type DataGroup = { id: Layer; name: string; rows: [string, string][] };
export type Handoff = { received: readonly DataGroup[]; added: DataGroup; sent: readonly DataGroup[] };

// Display the proposed layer boundaries using a single engine run. Every
// recipient reads exactly the previous output, even when a track is silent.
function handoffSummary(values: Record<Layer, DataGroup['rows']>) {
  const result = {} as Record<Layer, Handoff>;
  let received: readonly DataGroup[] = [];
  for (const {id, name} of stages) {
    const added = {id, name, rows: values[id]};
    const sent = [...received, added];
    result[id] = { received, added, sent };
    received = sent;
  }
  return result;
}

export type Trace = {
  seed: number;
  styleId: GrooveStyleBankId;
  style: string;
  groove: string;
  key: string;
  bpm: number;
  checksum: string;
  handoffs: Record<Layer, Handoff>;
  totalBars: number;
  forms: { name: string; weight: number; selected: boolean }[];
  sections: { label: string; start: number; end: number; template: string; summary: string }[];
  boundaries: {
    bar: number; from: string; to: string; seam: string;
    target: string; lastChord: string; connectors: string[];
  }[];
  facts: Record<string, { value: string; rows: [string, string][] }>;
};

export const styles: Record<GrooveStyleBankId, string> = {
  boombap: '低保真', jazz: '爵士', rnb: '节奏布鲁斯', pop: '流行', pianosong: '钢琴曲',
};
export const grooves: Record<GrooveModeId, string> = {
  boombap: '采样律动', lofi_halftime: '极简半速', jazz: '四拍摇摆', jazz_bossa: '钢刷两拍',
  rnb: '新灵魂乐', rnb_halftime: '丝绒慢板', pop: '流行直拍', pop_16th_ballad: '抒情大歌',
  pianosong: '歌唱独奏', pianosong_cinematic: '影视钢琴',
};

export function probeConditions(seed: number, conditions: Conditions) {
  const {style,groove,songMinor,keyRootPc,textureComplexity}=conditions;
  const grooveCount = (style ? [style] : STYLES).flatMap(s=>GROOVE_STYLE_META[s].grooves)
    .filter(g=>groove===undefined||g===groove).length;
  const combinations = grooveCount * (songMinor===undefined ? 2 : 1) *
    (keyRootPc===undefined ? KEY_OPTIONS.length : 1) * (textureComplexity===undefined ? 2 : 1);
  if (!combinations) return {combinations, match:null, reason:'当前律动与风格不匹配。'};
  const match=rollSeed(seed,conditions);
  return {combinations, match, reason:match ? '' : '本轮未找到其他匹配的 Seed，已保留全部条件。'};
}

const cueNames: Record<EnsembleCue, string> = {
  steady_pocket: '自然延续', micro_breath: '轻收尾', bass_spotlight: '低音接句',
  drum_push: '鼓组推动', drum_climb: '长过门', drum_conversation: '鼓与低音对话',
  stop_time_break: '停奏留鼓', band_stop_drop: '第三拍齐停', piano_turnaround: '钢琴答句',
  harmonic_swell: '和声渐强', quiet_taper: '减弱收束', gear_shift_entry: '声部进入',
};

function weights(labels: string[], percentages: readonly number[]) {
  return labels.flatMap((label, i) => percentages[i] ? [label + ' ' + percentages[i] + '%'] : []).join(' · ');
}
function list(values: (number | string)[]) {
  return [...new Set(values)].join('、') || '无';
}

// Read the finalized slots. A pickup may already belong to the following
// domain, and restoring the home key need not land on its tonic chord.
function tonalRows(plan: ReturnType<typeof createArrangementPlan>): DataGroup['rows'] {
  const home = formatDomainTonic(plan.config.keyRootPc, plan.minor);
  const entries: string[] = [], targets: string[] = [], returns: string[] = [];
  const { slots } = plan;
  for (const [i, { harmony: ch, timing }] of slots.entries()) {
    const prev = slots[i - 1]?.harmony;
    if (!ch.modalShiftSemitones && !prev?.modalShiftSemitones) continue;
    const beat = timing.scoreStart % 4 + 1;
    const beatLabel = beat % 1 === 0.5 ? Math.floor(beat) + ' 拍后半' : beat + ' 拍';
    const at = '第 ' + ch.bar + ' 小节' + (beat === 1 ? '' : '第 ' + beatLabel);
    if (!ch.modalShiftSemitones) {
      returns.push(at + ' · 实际和弦 ' + ch.symbol);
      continue;
    }
    if (prev?.tonalDomainPc !== ch.tonalDomainPc) {
      entries.push(formatDomainTonic(ch.tonalDomainPc!, plan.minor) + ' · ' + at + '进入');
    }
    // The ii and V share one target. Show the actual landing only once.
    const next = slots[i + 1]?.harmony;
    if (next && ch.localTonalCenterPc === next.rootPc && ch.borrowedSource !== 'secondary_ii_v') {
      const source = ch.step2Module === 'M1_tonicize' ? 'M1' : ch.harmonyStep === 3 ? '连接' : '原谱';
      targets.push(at + ' · ' + source + ' ' + ch.symbol + ' → ' + next.symbol);
    }
  }
  return [['主调一级', home], ['临时调域一级', list(entries)], ['域内指向', list(targets)], ['恢复主调', list(returns)]];
}

/** Project the engine's actual L1b cues, L2 harmony, L3 score and L4 performance into the
 * audit panel. An editable diagram is never an input to music generation. */
export function traceSeed(seed: number): Trace {
  if (!validSeed(seed)) throw new RangeError('Seed 须为 1 到 4294967295 的整数');
  const config = resolveSeedToConfig(seed);
  const plan = createArrangementPlan(config);
  const score = generateArrangementScore(plan);
  const song = performArrangement(score);
  const palette = plan.songPalette!;
  const { style, isMinor } = palette;
  const { groove, tempoBpm: bpm } = config;
  const { kit, contract, bars, structure, instruments } = plan;
  const { stats, totalBars } = song;
  const ix = STYLES.indexOf(style);
  const root = KEY_OPTIONS.find(k => k.pc === config.keyRootPc)!.name;
  const mode = isMinor ? '小调' : '大调';
  const key = root + ' ' + mode;
  const complexity = config.textureComplexity === 'simple' ? '简洁' : '复杂';
  const checksum = arrangementChecksum(song).toString(16).padStart(8, '0');
  const snap = inspectSeedFunnel(seed);
  const agrees = snap.songForm === palette.form && snap.templateA === palette.templateA &&
    snap.templateB === palette.templateB && snap.templateC === palette.templateC &&
    snap.introMode === palette.intro && snap.outroMode === palette.outro && snap.dynamicArc === palette.arc;

  const sections = palette.sections.map((s, i) => {
    const { firstBar: start, lastBar: end } = structure!.sections[i];
    const sectionBars = bars.slice(start - 1, end);
    const energy = sectionBars.map(b => Math.round(100 * b.energy));
    const drum = list(sectionBars.map(b => b.audible ? DRUM_LABELS[b.drum] : '留白'));
    const summary = [TEMPLATE_META[s.template].title, drum, '能量 ' + energy[0] + '% → ' + energy.at(-1) + '%',
      s.modalDomainLabel, s.bridge].filter(Boolean).join(' · ');
    return { label: s.label, start, end, template: s.template, summary };
  });
  const body = palette.sections.filter(s => s.slotRef !== 'intro' && s.slotRef !== 'outro');
  // A structural boundary need not have any rewritten slots. Keep the
  // arranger's intent separate from the existing Step 3 connector events.
  const harmony = plan.slots.map(s => s.harmony);
  const tonal = tonalRows(plan);
  const chordsBySection = sections.map((_, i) => harmony.filter(c => c.cycleIndex === i));
  const boundaries = sections.slice(0, -1).map((section, i) => ({
    bar: section.end, from: section.label, to: sections[i + 1].label,
    seam: { gentle: '平接', buildup: '推进', none: '无' }[palette.sections[i].seam],
    target: chordsBySection[i + 1][0].symbol,
    lastChord: chordsBySection[i].at(-1)!.symbol,
    connectors: chordsBySection[i].filter(c => c.harmonyStep === 3).map(c => c.symbol),
  }));
  const roles = (['A', 'B', 'C'] as const).filter(role => body.some(s => s.slotRef === role));
  const pools = roles.map(role => ({
    role,
    size: getRoleHarmonyPool(style, isMinor, role, TEMPLATE_ORDER, id => TEMPLATE_META[id].bars, palette.form).length,
    template: palette[`template${role}`],
  }));
  const forms = STYLE_FORM_OPTIONS[style];
  const form = forms.find(f => f.id === palette.form)!;
  const tempo = getGrooveBpmRange(groove);
  const arc = palette.arc === 'progressive' ? '标准递进' : '跌宕反差';
  const intro = INTRO_LABELS[palette.intro], outro = OUTRO_LABELS[palette.outro];
  const fills = bars.filter(b => b.fill);
  const phraseCues = list(bars.filter(b => b.barInSection % 4 === 3 &&
    !['intro','outro'].includes(palette.sections[b.section].slotRef))
    .map(b => b.bar + ' ' + cueNames[b.cue]));
  const drumFills = new Set(song.drums.filter(d => d.isFill).map(d => d.bar));
  const compPool = getUnifiedCompPool(groove).filter(p => p.afePattern);
  const compCodes = compPool.map(p => p.shortLabel);
  const bass = { auto: '自动', off: '关闭', on: '开启' }[config.bassMode!];
  const bassFeel = { kick_lock: '底鼓锁拍', walking_4: '四拍行走', two_feel: '两拍行走',
    root_5_pulse: '根音与五音', pedal_ballad: '持续低音' }[contract.bassFeel];
  const pad = 'PC ' + instruments.pad.program + ' · ' + instruments.pad.spec.name.split(' (')[0];
  // A muted part still receives a program. Its actual note count belongs to L3/L4.
  const instrumentRows = (['comp', 'bass', 'drum', 'pad'] as const).map((track): [string, string] => {
    const label = { comp: 'Comp', bass: 'Bass', drum: 'Drum', pad: 'PAD' }[track];
    const { whitelist, program } = instruments[track];
    return [label + ' 白名单', 'PC ' + whitelist.join('、') + ' → PC ' + program];
  });
  const swing = Math.round(resolveBpmAlignedSwingRatio(contract, bpm) * 1000) / 10 + '%';
  const performed = song.notes.length + song.bassNotes.length + song.drums.length + song.padNotes.length;
  const written = score.phrased.notes.length + score.bassScore.bassNotes.length + score.drumScore.hits.length +
    score.padScore.notes.length;
  const writtenLabel = written + ' 个直拍事件';
  const structureLabel = sections.map((s,i) => {
    const role = palette.sections[i].slotRef;
    return role === 'intro' ? '前奏' : role === 'outro' ? '尾奏' : s.label;
  });
  const handoffs = handoffSummary({
    L1a: [
      ['Seed', '#'+seed], ['调性', mode], ['调号', root], ['风格', styles[style]],
      ['律动', grooves[groove]], ['复杂度', complexity],
    ],
    L1b: [
      ['速度', bpm+' BPM'],
      ['曲式', form.shortLabel+' · '+arc], ['首尾', intro+' / '+outro],
      ['段落', structureLabel.join(' → ')], ['长度', sections.length+' 段 · '+totalBars+' 小节'],
      ['正文段长', body.map(s=>s.bars).join(' + ')+' 小节'],
      ['连接位置', list(boundaries.map(b=>b.bar))+' 小节末'], ['终止', '第 '+totalBars+' 小节'],
      ...instrumentRows,
    ],
    L2: [
      ['原谱', pools.map(p=>p.role+' · '+TEMPLATE_META[p.template].title).join(' / ')],
      ['和声时间轴', harmony.length+' 槽 · '+harmony[0].symbol+' → '+harmony.at(-1)!.symbol],
      ...tonal,
      ['跨段连接', stats.step3ConnectorCount+' 槽'], ['解决义务', harmony.filter(ch=>ch.mustResolve).length+' 槽'],
    ],
    L3: [
      ['正文句尾',phraseCues], ['直拍谱',writtenLabel], ['Drum',score.drumScore.hits.length+' 击'],
      ['Bass',score.bassScore.bassNotes.length+' 音'], ['Comp',score.phrased.notes.length+' 音'],
      ['PAD',score.padScore.notes.length+' 音'], ['释放意图',list(plan.slots.map(s=>s.release.pedal))],
    ],
    L4: [
      ['投影',swing+' 摇摆 · '+MIDI_PPQN+' PPQN'], ['实奏起音',performed+' 个'],
      ['踏板',song.pedals.length+' 段'], ['PAD 表情',song.padCcEvents.length+' 点'], ['校验',checksum],
    ],
  });
  const facts: Trace['facts'] = {
    seed: { value: '#' + seed, rows: [
      ['筛选范围', '调性、调号、风格、律动和复杂度，共 480 种组合'],
      ['更改条件', '选择、解除或清空都会重抽新 Seed，其他有效条件保留'],
      ['恢复曲目', '只读取 Seed，所有编排结果重新计算'],
      ['预览与组装', agrees ? '曲式、原谱、前尾奏与起伏一致' : '存在差异'],
    ] },
    mode: { value: mode, rows: [
      ['选项', '大调 · 小调'], ['本曲', key], ['未指定时', styles[style]+'的小调概率为 '+STYLE_MINOR_PCT[ix]+'%'],
      ['下游', '和声原谱、离调、PAD 音色池'],
    ] },
    key: { value: root, rows: [
      ['可选主音', KEY_OPTIONS.map(k=>k.name).join(' · ')], ['主音音级', String(config.keyRootPc)],
      ['本曲', key], ['字段', 'keyRootPc 记录主音，大小调由 songMinor 决定'],
    ] },
    complexity: { value: complexity, rows: [
      ['目标选项', '简洁 · 复杂'], ['本曲', complexity],
      ['来源', 'Seed 在风格下独立抽取，简洁与复杂各占一半'],
      ['下游', 'L1b 按小节下发鼓组、低音、钢琴和可选 PAD 的层次'],
    ] },
    style: { value: styles[style], rows: [
      ['风格池', STYLES.map(s => styles[s]).join(' · ')], ['本曲', GROOVE_STYLE_META[style].label],
      ['律动池', GROOVE_STYLE_META[style].grooves.map(g => grooves[g]).join(' · ')],
      ['下游', '曲式和律动分别选择，风格约束两者'],
    ] },
    arranger: {value: sections.length+' 段 · '+totalBars+' 小节', rows:handoffs.L1b.added.rows},
    harmonizer: {value:harmony.length+' 个和声槽', rows:handoffs.L2.added.rows},
    form: { value: form.shortLabel, rows: [
      ['曲式池', weights(forms.map(f => f.shortLabel), STYLE_FORM_WEIGHTS[style])],
      ['选中', form.shortLabel + ' · ' + palette.form],
      ['正文', body.map(s => s.label).join(' → ')], ['各段小节数', body.map(s => s.bars).join(' + ')],
      ['前奏', intro], ['前奏池', weights(INTRO_IDS.map(k => INTRO_LABELS[k]), INTRO_WEIGHTS[ix])],
      ['尾奏', outro], ['尾奏池', weights(OUTRO_IDS.map(k => OUTRO_LABELS[k]), OUTRO_WEIGHTS[ix])],
      ['起伏', arc + ' · 两种曲线各 50%'],
      ['现行抽法', '骨架按风格抽取。前尾奏和起伏仍在 A/B/C 抽取后，沿用同一随机数序列。'],
    ] },
    sections: { value: [palette.intro !== 'none' && '前奏',body.map(s=>s.slotRef).join(''),
      palette.outro !== 'none' && '尾奏'].filter(Boolean).join(' · '), rows: [
      ['完整顺序', structureLabel.join(' → ')],
      ...sections.map((s,i): [string,string] => {
        const energies = palette.sections[i].directives.map(d => Math.round(d.energy * 100));
        return [structureLabel[i], s.start + '–' + s.end + ' 小节 · 能量 ' + energies[0] + '% → ' + energies.at(-1) + '%'];
      }),
    ] },
    markers: { value: boundaries.length + ' 处衔接 · 1 处终止', rows: [
      ['段末标记', '由当前段落边界和衔接意图推得，具体处理范围由目标设计定义。'],
      ...boundaries.map((b): [string,string] => ['第 ' + b.bar + ' 小节', b.from + ' → ' + b.to + ' · ' + b.seam]),
      ['第 ' + totalBars + ' 小节', sections.at(-1)!.label + ' · 终止'],
    ] },
    abc: { value: pools.map(p => p.role + ' ' + p.size).join(' · '), rows: [
      ['原谱库', TEMPLATE_ORDER.length + ' 套，按曲式段长筛选'],
      ['本曲段长', body.map(s => s.label+' × '+s.bars).join(' · ')+' 小节'],
      ['筛选', '8 小节段取 4 或 8 小节谱，12 小节段只取完整蓝调谱。再按风格、大小调与角色过滤。'],
      ...pools.map((p): [string, string] => [p.role + ' 池 ' + p.size + ' 套', TEMPLATE_META[p.template].title]),
      ['抽取顺序', roles.includes('B') ? '先检查 A 和 B 的开头能否形成对比，再抽 A、B，最后按两段结果抽 C' : 'A → C，跳过 B 抽取'],
      ['前尾奏引用', list(palette.sections.filter(s => s.slotRef === 'intro' || s.slotRef === 'outro').map(s => s.label))],
    ] },
    groove: { value: grooves[groove], rows: [
      ['风格', styles[style]], ['二选一', GROOVE_STYLE_META[style].grooves.map(g=>grooves[g]).join(' · ')],
      ['律动', grooves[groove] + ' · ' + groove], ['低音写法', bassFeel],
      ['约束', '时钟、鼓谱、低音、钢琴与 PAD 音色池'],
    ] },
    tempo: { value: bpm + ' BPM', rows: [
      ['律动', grooves[groove]], ['速度池', tempo.min + '–' + tempo.max + ' BPM，每档 2 BPM'],
      ['本曲', bpm + ' BPM'], ['摇摆比例', swing],
    ] },
    drums: { value: kit.code + (song.drums.length ? ' · PC ' + instruments.drum.program : ' · 静音'), rows: [
      ['直拍鼓击', score.drumScore.hits.length+' 击'],
      ['L1 音色白名单', instruments.drum.whitelist.join('、')],
      ['下发音色', 'PC ' + instruments.drum.program + ' · ' + instruments.drum.timbreFamily],
      ['鼓组池', list([getGrooveDrumKit(groove, 0).code, getGrooveDrumKit(groove, 1).code])],
      ['本曲', kit.code + ' · ' + kit.name],
      ['Pop B 抽值', 'PC ' + snap.popBKitProgram],
      ['计划过门', list(fills.map(b => b.bar))], ['实际鼓过门', list([...drumFills])],
      ['鼓过门变体', list(fills.filter(b => drumFills.has(b.bar)).map(b => b.drumFill.variation))],
      ['钢琴独奏过门', list(fills.filter(b => b.transition === 'solo').map(b => b.bar))],
    ] },
    bass: { value:bassFeel+' · '+score.bassScore.bassNotes.length+' 音', rows:[
      ['L1 音色白名单', instruments.bass.whitelist.join('、')],
      ['下发音色', 'PC ' + instruments.bass.program + ' · ' + instruments.bass.timbre],
      ['低音方式',bassFeel], ['声部策略',bass], ['直拍低音',score.bassScore.bassNotes.length+' 音'],
      ['低音计划', plan.slots.filter(s=>s.bass).length+' / '+plan.slots.length+' 槽'],
    ] },
    comp: { value:score.phrased.notes.length+' 音 · 随段自动', rows:[
      ['L1 音色白名单', instruments.comp.whitelist.join('、')], ['下发音色', 'PC ' + instruments.comp.program],
      ['直拍钢琴',score.phrased.notes.length+' 音'], ['基谱池',list(compCodes)],
      ['实际钢琴谱', list(song.compPatterns??[])],
      ['伴随谱',list((song.compPatterns??[]).filter(code=>!compCodes.includes(code)))],
    ] },
    pad: { value: song.padNotes.length ? pad : '未发声', rows: [
      ['风格概率', STYLE_PAD_PCT[ix] + '%'], ['Seed 抽值', snap.padAssigned ? '开启' : '关闭'],
      ['L1 音色白名单', instruments.pad.whitelist.join('、')], ['下发音色', pad],
      ['编曲计划', plan.pad.active ? '启用' : '关闭'],
      ['直拍铺底', score.padScore.notes.length + ' 音'],
    ] },
    modulation: { value: 'M1 · M2 · M3 连接', rows: [
      ...tonal,
      ['M1 离调', stats.step2TonicizeCount + ' 槽'], ['M2 借用', stats.step2BorrowCount + ' 槽'],
      ['M3 段内经过', stats.step2PassingCount + ' 槽'], ['Step 3 跨段连接', stats.step3ConnectorCount + ' 槽'],
      ['衔接候选', list(BRIDGE_POOLS[style].map(v => BRIDGE_LABELS[v]))],
      ['推进式衔接', list(palette.sections.filter(s => s.bridge).map(s => s.label + ' 末' + s.bridge))],
      ['调域变化', list(palette.sections.filter(s => s.modalDomainLabel).map(s => s.label + ' ' + s.modalDomainLabel))],
    ] },
    harmony: { value: stats.totalChords + ' 个和声槽', rows: [
      ['保留原谱槽', String(stats.step1BaseCount)],
      ...sections.map((s,i): [string,string] => [s.label, chordsBySection[i].length + ' 槽 · ' +
        chordsBySection[i][0].symbol + ' → ' + chordsBySection[i].at(-1)!.symbol]),
    ] },
    plan: { value: writtenLabel, rows: [
      ['总长', totalBars + ' 小节 · ' + structure!.phrases.length + ' 个乐句'],
      ['逐段', sections.map(s => s.label + ' ' + s.start + '–' + s.end).join(' · ')],
      ['正文句尾', phraseCues],
      ['低音接句', list(bars.filter(b => b.bassFill).map(b => b.bar + ' ' + b.bassFill))],
      ['和声局部推动', list(bars.filter((b, i) => Math.abs(b.energy -
        palette.sections[b.section].directives[i + 1 - sections[b.section].start].energy) > 1e-6).map(b => b.bar))],
      ['停奏小节', list(bars.filter(b => b.stop || b.transition === 'drop').map(b => b.bar))],
      ['低音计划', plan.slots.filter(s => s.bass).length + ' / ' + plan.slots.length + ' 槽'],
    ] },
    audition: { value: '整曲 · '+totalBars+' 小节', rows: [
      ['样本来源', '仅 Seed'], ['配置', key+' · '+styles[style]+' · '+grooves[groove]+' · '+complexity],
      ['速度与曲式', bpm+' BPM · '+form.shortLabel+' · '+arc],
      ['首尾', intro+' / '+outro], ['段落', structureLabel.join(' → ')],
      ['和声原谱', pools.map(p=>p.role+' · '+TEMPLATE_META[p.template].title).join(' / ')],
      ['鼓组', kit.code+' · '+(song.drums.length ? song.drums.length+' 击' : '未发声')],
      ['鼓过门', drumFills.size ? '第 '+list([...drumFills])+' 小节' : '无'],
      ['Bass', bassFeel+' · '+(song.bassNotes.length ? song.bassNotes.length+' 音' : '未发声')],
      ['Comp 谱', list(song.compPatterns??[])],
      ['PAD 抽取', snap.padAssigned ? '抽中' : '未抽中'],
      ['PAD 实奏', song.padNotes.length ? pad+' · '+song.padNotes.length+' 音' :
        '未发声'],
    ] },
    score: { value: writtenLabel, rows: [
      ['鼓击', String(score.drumScore.hits.length)], ['Bass', score.bassScore.bassNotes.length + ' 音 · ' + bassFeel],
      ['钢琴', score.phrased.notes.length + ' 音'], ['PAD', score.padScore.notes.length + ' 音'],
      ['时钟',bpm+' BPM · '+MIDI_PPQN+' PPQN'],
    ] },
    expression: {value:performed+' 个实奏起音',rows:[
      ['踏板',song.pedals.length+' 段 CC64'],['表情',song.padCcEvents.length+' 个 CC11'],
      ['最小走带步长',transportStepTicks(bpm)+' ticks'],
    ]},
    perform: { value: swing + ' · ' + MIDI_PPQN + ' PPQN', rows: [
      ['时钟投影', bpm + ' BPM · ' + swing], ['走带步长', '5 ms 至少 ' + transportStepTicks(bpm) + ' ticks'],
      ['CC64', song.pedals.length + ' 段踏板'], ['CC11', song.padCcEvents.length + ' 个动态表情点'],
      ['实际起音', performed + ' 个，含鼓击'],
    ] },
    output: { value: checksum, rows: [
      ['FNV-1a', checksum], ['响音与鼓击', performed + ' 个'],
      ['Ch2 钢琴', song.notes.length + ' 音'], ['Ch3 Bass', song.bassNotes.length + ' 音'],
      ['Ch4 PAD', song.padNotes.length + ' 音'], ['Ch9 鼓组', song.drums.length + ' 击'],
      ['校验范围', '和声、起止时间、音高、力度及动态 PAD 表情'],
    ] },
  };
  return { seed, styleId: style, style: styles[style], groove: grooves[groove], key, bpm, checksum, totalBars, sections, boundaries, facts, handoffs,
    forms: forms.map((f, i) => ({name: f.shortLabel, weight: STYLE_FORM_WEIGHTS[style][i], selected: f.id === palette.form})) };
}
