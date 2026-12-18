import { layers, parseBoard, type AuditNode, type Board, type Kind } from './model';

export const kindNames: Record<Kind, string> = {
  seed: '曲目编号', pool: '抽池', rule: '规则', manual: '用户可选', output: '输出', note: '批注',
};
export const statusNames = { open: '未审计', review: '待复核', done: '已确认' } as const;

// Each row is one unit. Only its primary card passes the accumulated
// context to the next unit. Internal arrows describe work within that row.
export const stages = [
  { id:'L1a', name:'用户条件', ids:['seed','mode','key','style','groove','complexity'],
    added:'五项可选条件共同筛选唯一 Seed     ｜     未选项随 Seed 确定，其余结果只读', ink:'#494f76', tint:'#eff1f8', line:'#dce0ef' },
  { id:'L1b', name:'曲式编排器', ids:['arranger','tempo','form','sections','markers'],
    added:'速度、曲式、起伏、段落衔接与四轨音色白名单', ink:'#5945bf', tint:'#eeecfc', line:'#d9d3fa' },
  { id:'L2', name:'和声器', ids:['harmonizer','abc','modulation','harmony'],
    added:'原谱、和声时间轴、段落连接与解决义务', ink:'#096f76', tint:'#e5f4f4', line:'#bce4e4' },
  { id:'L3', name:'声部编排器', ids:['plan','drums','bass','comp','pad'],
    added:'四个声部的直拍乐谱与释放意图', ink:'#1c5ba5', tint:'#e7f1fc', line:'#c5dbf6' },
  { id:'L4', name:'演奏投影', ids:['perform','score','expression','output','audition'],
    added:'演奏时序、力度、门控与 MIDI 事件     ｜     页面只读展示', ink:'#177453', tint:'#e5f5ed', line:'#bde6d1' },
] satisfies {id:typeof layers[number];name:string;ids:string[];added:string;ink:string;tint:string;line:string}[];

function node(id: string, title: string, kind: Kind, source: string, description: string, note = ''): AuditNode {
  const row = stages.findIndex(s => s.ids.includes(id));
  const {ids, id: layer} = stages[row];
  const i = ids.indexOf(id);
  // Leave the first column for the layer itself. Space out the detail cards.
  const x = i === 0 ? 0 : 244 + Math.round((i-1)*888/(ids.length-2));
  return { id, title, kind, layer, x, y: row * 150, source, description, note,
    status: note ? 'review' : 'open' };
}

// This is the proposed responsibility split. trace.ts only reads the current engine.
const nodes = [
  node('seed', '唯一 Seed', 'seed', 'seedFunnel.ts · findSeedMatching / resolveSeedToConfig',
    '五项都可选。更改、解除或清空条件会立即重抽，保留其余有效条件。直接载入编号会清空筛选并按同版本复现整曲。下游只接收 Seed 和解析后的五项结果。'),
  node('mode', '调性 · 大小调', 'manual', 'seedFunnel.ts · songMinor',
    '选择大调或小调。未指定时按风格权重抽取。大小调参与和声原谱筛选、离调处理与 PAD 音色选择。'),
  node('key', '调号 · 主音', 'manual', 'harmonyEngine.ts · KEY_OPTIONS',
    '沿用工作台的十二个主音选项。主音与大小调合成完整调性，供和声器移调和各声部安排音区。'),
  node('style', '风格 · 五选一', 'manual', 'seedFunnel.ts · resolveCoreFields',
    '风格限定成对的律动选项、曲式权重和各声部用料。换风格后仅允许该风格的两种律动参与搜索。'),
  node('groove', '律动 · 二选一', 'manual', 'corpus100.ts · GROOVE_STYLE_META',
    '每个风格提供两种 Groove。律动限定速度范围、鼓谱、时钟、低音、伴奏和 PAD 音色池。曲式编排器收到同一份律动信息。'),
  node('complexity', '复杂度 · 二选一', 'manual', 'seedFunnel.ts · textureComplexity',
    '简洁或复杂参与 Seed 搜索和反向解析。L1b 据此安排声部的疏密与进出，L3a 决定句尾如何衔接。相同编号在同一版本中始终解析为同一档。'),

  node('arranger', '曲式编排器', 'rule', 'songAssembler.ts · instrumentWhitelist.ts',
    '保留 Seed 与五项条件，确定速度、前尾奏、段落起伏和四轨分工。下发 Comp、Bass、Drum、PAD 的音色白名单和选定的 MIDI 音色编号。后续各层沿用同一份选择。'),
  node('tempo', '速度 BPM', 'pool', 'seedFunnel.ts · getGrooveBpmRange',
    '按 Seed 在当前律动的速度范围内抽取，步长为 2 BPM。速度随时间轴下发，试听页只显示结果。'),
  node('form', '曲式与起伏', 'pool', 'sectionArrangement.ts · SONG_FORM_SKELETONS',
    '编排器先确定正文顺序和段长。Jazz 可抽到回旋、标准曲或蓝调。蓝调正文为 A1 8 小节、B1 12 小节、C 8 小节、A2 8 小节，前尾奏另计。',
    '曲式跟随风格和 Seed。工作台切换律动时会重抽，保留其余有效条件。蓝调曲式在两种 Jazz 律动中都可抽到。'),
  node('sections', '段落时间轴', 'rule', 'songAssembler.ts · buildSongPalette',
    '将曲式展开为有序段落，标明每段的角色、起止小节和能量走向。结构与素材引用意图随基础信息一起交给和声器。'),
  node('markers', '连接标记', 'rule', 'songAssembler.ts · SongSection.seam',
    '编排器在时间轴上标明连接位置和目标段，例如前奏末引向 A1。最后一段标记终止。标记随原谱传给离调器，M3 决定如何衔接。'),

  node('harmonizer', '和声器', 'rule', 'harmonyEngine.ts · assembleSongProgressionBlueprints',
    '沿用曲目输入和 L1 的完整段落计划。和声抽取器与离调器补上原谱、和弦和连接结果，再将全部信息交给 L3。'),
  node('abc', '① 和声抽取器', 'pool', 'songAssembler.ts · selectSongTemplatesABC',
    '读取段落角色、长度、风格和调式，从 A/B/C 池抽取原谱，填入正文及前尾奏。原谱与连接标记按时间顺序一起交给离调器。',
    '整曲已覆盖 105 套原谱。Jazz 蓝调的 B1 只取同调式的 12 小节谱。可用 #28 大调与 #75 小调核对第 13 至 24 小节。'),
  node('modulation', '② 离调器', 'rule', 'harmonyEngine.ts · applyUnifiedLayer2Harmony',
    '先完成各段的 M2 借用、M1 离调和 M3 段内经过。M3 再看段尾两个和弦和下段开头最多三个和弦。原谱已经连贯时保留原句，需要推进时优先只改后两拍。'),
  node('harmony', '和声时间轴', 'output', 'harmonyEngine.ts · assembleSongProgressionBlueprints',
    '输出带有段落位置、和弦、时值与解决义务的完整和声时间轴。后续声部按同一时间轴编排。'),

  node('bass', 'Bass 低音', 'rule', 'arrangementBlocks.ts · createBassWriter',
    '读取 L1 下发的低音乐器画像、调性、和声目标与律动约束。跟随编曲计划提供的底鼓位置，处理导入音、休止和段末让位。'),
  node('comp', 'Comp 伴奏', 'rule', 'arrangementBlocks.ts · writeCompBlocks',
    '复现沿用主谱，按织体指定的落点与手势弹奏。L2 提供和声，实际低音约束手型，连接经过音需谱面授权。'),
  node('drums', 'Drum 鼓组', 'rule', 'corpus100.ts · planBarRhythm',
    '读取 L1 下发的鼓组音色与音色族。律动限定 A/B 鼓谱，按已冻结的合奏方案与接管位置演奏过门，钢琴曲把独奏过门留给键盘。'),
  node('pad', 'PAD 铺底', 'rule', 'padEngine.ts · planPadBars',
    'L1b 规划可选铺底并由 L1 乐器白名单下发音色与物理能力。PAD 读取低音和钢琴直拍谱，避让后选音或休止。开关 PAD 不改变其他三轨。'),
  node('plan', '声部编排器', 'rule', 'bandDirector.ts · arrangementPlan.ts',
    'L3a 按实际和声、段落衔接和 Groove 选择合奏方案。L3b 把节奏网格、执行谱和释放窗口写进同一份计划，四轨按计划写直拍谱。'),
  node('audition', '只读结果', 'output', 'ControlDeck.tsx · ControlDeck',
    '页面汇总各层的抽取结果、规则决定的状态和实际出声。速度、曲式、前尾奏、起伏、原谱、鼓组、过门、Bass、伴奏谱与 PAD 均不可手改。切换曲目时，所有结果由新编号重新计算。',
    '改变生成条件即重抽新 Seed。重新载入编号只按 Seed 生成，工作台试听和 MIDI 导出共用同一份实奏结果。'),
  node('score', '直拍谱与时钟', 'rule', 'arrangementBlocks.ts · writeArrangementBlocks',
    '读取 L3 的四轨直拍谱，按继承的 Groove 和速度将直拍位置映射到演奏时钟。'),
  node('perform', '演奏投影', 'rule', 'harmonyEngine.ts · performArrangement',
    '宿主按统一时钟投影摇摆、微时间和表情，复核同键门控与释放间隔。保留 5 ms 走带粒度。'),
  node('expression', '力度与门控', 'rule', 'harmonyEngine.ts · performArrangement',
    '结合段落动态和各轨释放意图生成力度、时值、踏板与表情事件。'),
  node('output', '试听与 MIDI', 'output', 'midiExport.ts · exportProgressionToMidiBytes',
    '引擎保留上游信息。MIDI 导出与 Web 试听消费实奏事件。通道 0 留给键盘，伴奏使用 2、3、4、9 通道。'),
];

export const handoffs = stages.slice(1).map((stage,i) => ({
  from: stages[i].ids[0], to: stage.ids[0], source: stages[i].id, target: stage.id,
}));

const internal = [
  ['form','sections','段落顺序'], ['sections','markers','位置与能量'],
  ['abc','modulation','原谱与标记'], ['modulation','harmony','含 M3 连接'],
  ['score','expression','演奏时钟'], ['expression','output','实奏事件'], ['output','audition','显示结果'],
];

export const baseline: Board = parseBoard({ version: 1,
  nodes: stages.flatMap(s=>s.ids.map(id=>nodes.find(n=>n.id===id)!)),
  edges: [...handoffs.map(h=>[h.from,h.to]), ...internal].map(([from,to,label]) =>
    ({ id: from + '-' + to, from, to, label: label || '', dashed: false })) });
