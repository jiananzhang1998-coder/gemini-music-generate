import { baseline, handoffs, kindNames, stages, statusNames } from './baseline';
import { connection, stageFrames } from './geometry';
import { HEIGHT, WIDTH, statuses, type AuditNode, type Board, type Edge, type Kind } from './model';
import type { Trace } from './trace';

// User edits are text only. Strip XML-invalid controls and isolated surrogates
// before escaping markup, including text that goes into SVG tooltips.
function escapeText(value: string) {
  return value.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '�')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function cell(value: string) {
  return escapeText(value).trim().replace(/[\\|`*~!\[\]]/g, c => '&#' + c.charCodeAt(0) + ';')
    .replace(/\r\n?|\n/g, '<br>') || '—';
}

function table(head: string[], rows: string[][]) {
  const line = (row: string[]) => '| ' + row.map(cell).join(' | ') + ' |';
  return rows.length ? [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n') : '无记录';
}

const title = (n: AuditNode) => n.title.trim() || '未命名';
const reference = (n: AuditNode) => title(n) + ' (' + n.id + ')';
const layer = (n: AuditNode) => n.layer ? n.layer + ' ' + stages.find(s=>s.id===n.layer)!.name : '独立节点';
const position = (n: AuditNode) => '(' + n.x + ', ' + n.y + ')';
const stroke = (e: Edge) => e.dashed ? '虚线' : '实线';
const indexById = (board: Board) => new Map(board.nodes.map(n => [n.id, n]));
const pair = (e: Edge) => e.from + ' → ' + e.to;
const label = (e: Edge) => [stroke(e), e.label].filter(Boolean).join(' · ');
const sample = (t: Trace) =>
  `Seed #${t.seed} · ${t.style} · ${t.groove} · ${t.key} · ${t.facts.complexity.value} · ${t.bpm} BPM · ${t.sections.length} 段 · ${t.totalBars} 小节`;

// Compare nodes by persistent ID and links by ordered endpoints. Replacing
// a connection with the same relation should not produce a false change.
function differences(board: Board) {
  const changes: string[][] = [];
  const before = indexById(baseline), after = indexById(board);
  for (const n of baseline.nodes) {
    if (!after.has(n.id)) changes.push(['删除节点', n.id, title(n), '']);
  }
  for (const node of board.nodes) {
    const old = before.get(node.id);
    if (!old) {
      changes.push(['新增节点', node.id, '', title(node)]);
      continue;
    }
    const compare = (field: string, a: string, b: string) => {
      if (a !== b) changes.push([field, node.id, a, b]);
    };
    compare('名称', old.title, node.title);
    compare('所属模块', layer(old), layer(node));
    compare('类型', kindNames[old.kind], kindNames[node.kind]);
    compare('说明', old.description, node.description);
    compare('代码位置', old.source, node.source);
    compare('审计状态', statusNames[old.status], statusNames[node.status]);
    compare('批注', old.note, node.note);
    compare('位置', position(old), position(node));
  }
  const previous = new Map(baseline.edges.map(e => [pair(e), label(e)]));
  for (const e of board.edges) {
    const id = pair(e), prior = previous.get(id);
    if (prior !== label(e)) changes.push([prior ? '修改连线' : '新增连线', id, prior ?? '', label(e)]);
    previous.delete(id);
  }
  for (const [id, prior] of previous) changes.push(['删除连线', id, prior, '']);
  return changes;
}

export function exportMarkdown(board: Board, trace: Trace): string {
  const nodes = indexById(board), changes = differences(board);
  const counts = statuses.map(s => statusNames[s] + ' ' + board.nodes.filter(n => n.status === s).length);
  const report = [
    '# Harmonic Atelier · 编曲架构审计',
    cell(sample(trace)) + ' · FNV-1a ' + cell(trace.checksum),
    `${nodes.size} 个节点 · ${board.edges.length} 条连线 · ${counts.join(' · ')}`,
    '画布记录审计意见和拟议结构。以下段落及实奏数据由现有引擎按样本设置生成，编辑画布不会改变这些数据。',
    '## 逐层下发的目标设计',
    'L1a 仅开放调性、调号、风格、律动和复杂度。已选条件约束 Seed，未选项自动解析。L1b 起的所有工程设置只读。重新输入编号后，试听与审计均由同一 Seed 重建。',
    '每层保留全部上游信息并追加本层结果。表中按当前样本汇总，MIDI 只导出演奏事件。',
    table(['层间交接','继承','本层新增或输入'],stages.map(({id,name})=>{
      const receipt=trace.handoffs[id];
      const next=handoffs.find(h=>h.source===id)?.target;
      return [id+' '+name+(next?' → '+next:''),receipt.received.map(g=>g.id+' '+g.name).join('、'),
        receipt.added.rows.map(([k,v])=>k+' '+v).join('\n')];
    })),
    '## 样本段落',
    table(['小节', '段落', '原谱 ID', '实际编排'], trace.sections.map(s =>
      [s.start + '–' + s.end, s.label, s.template, s.summary])),
    '## 段落连接对照',
    '目标设计由曲式编排器标出位置和目标段，离调器内的 M3 处理连接。当前引擎分别统计 M3 段内经过与 Step 3 跨段连接。下表按实算段落边界列出。',
    table(['段末小节','段落','衔接意图','末和弦','下段首和弦','Step 3 实际连接'], trace.boundaries.map(b=>
      [String(b.bar), b.from+' → '+b.to, b.seam, b.lastChord, b.target, b.connectors.join(' → ') || '无改写'])),
    '## 相对初始架构的变化',
    changes.length ? table(['变更', '节点或方向', '原始', '当前'], changes) : '与初始架构一致。',
    '## 节点与审计意见',
    table(['所属模块', '节点', '类型', '审计状态', '说明', '批注', '代码位置'], board.nodes.map(n =>
      [layer(n), reference(n), kindNames[n.kind], statusNames[n.status], n.description, n.note, n.source])),
    '## 当前连线',
    table(['起点', '终点', '线型', '关系'], board.edges.map(e =>
      [reference(nodes.get(e.from)!), reference(nodes.get(e.to)!), stroke(e), e.label])),
    '## 引擎核对数据',
  ];
  // Keep all engine results, even when a reviewer deletes or renames a node.
  for (const node of baseline.nodes) {
    const fact = trace.facts[node.id];
    if (!fact) continue;
    report.push('### ' + cell(title(node)) + ' · ' + cell(fact.value),
      cell(node.source), table(['核对项', '结果'], fact.rows));
  }
  return report.join('\n\n') + '\n';
}

const colors: Record<Kind, string> = {
  seed: '#36298f', pool: '#6152df', rule: '#147f87', manual: '#b77318', output: '#11845b', note: '#bd7727',
};
const statusColors = { open: '#78849a', review: '#b46518', done: '#138160' };

// Standalone SVGs have no DOM text metrics. Keep a conservative allowance
// for wide glyphs and leave unabridged content in the title and report.
function shorten(text: string, ems: number) {
  let result = '', remaining = ems;
  for (const char of text.replace(/\s+/g, ' ').trim()) {
    remaining -= /[ .·]/.test(char) ? 0.35 : /[a-z0-9-]/.test(char) ? 0.62 : /[A-Z]/.test(char) ? 0.8 : 1;
    if (remaining < 0) return result + '…';
    result += char;
  }
  return result;
}

function card(n: AuditNode, trace: Trace) {
  const stage = stages.find(s=>s.id===n.layer&&s.ids[0]===n.id);
  const color = stage?.ink ?? colors[n.kind], dark = !!stage || n.kind === 'seed';
  const detail = trace.facts[n.id]?.value || n.note || n.description || n.source;
  const tooltip = [title(n), detail, n.note, n.description, n.source].filter(Boolean);
  return `<g transform="translate(${n.x} ${n.y})">
    <title>${escapeText([...new Set(tooltip)].join('\n'))}</title>
    <rect width="${WIDTH}" height="${HEIGHT}" rx="12" fill="${dark ? color : '#fff'}" stroke="${dark ? color : '#dce1eb'}" filter="url(#shadow)"/>
    <circle cx="17" cy="17" r="3.5" fill="${dark ? '#c5befd' : color}"/>
    <text x="26" y="21" font-size="11" font-weight="600" fill="${dark ? '#f5f7ff' : color}">${stage?.id ?? kindNames[n.kind]}</text>
    <text x="${WIDTH-14}" y="21" text-anchor="end" font-size="11" fill="${dark ? '#e1dcff' : statusColors[n.status]}">${statusNames[n.status]}</text>
    <text x="14" y="44" font-size="15" font-weight="650" fill="${dark ? '#fff' : '#20253c'}">${escapeText(shorten(title(n), 10))}</text>
    <text x="14" y="64" font-size="12" fill="${dark ? '#e1dcff' : '#535f75'}">${escapeText(shorten(detail, 12.5))}</text>
  </g>`;
}

export function exportSvg(board: Board, trace: Trace): string {
  const { nodes, edges } = board, byId = indexById(board);
  const xs = nodes.length ? nodes.map(n => n.x) : [0], ys = nodes.length ? nodes.map(n => n.y) : [0];
  const frames = stageFrames(nodes);
  const left = Math.min(...xs,...frames.map(f=>f.x)), top = Math.min(...ys,...frames.map(f=>f.y));
  const graphWidth = Math.max(Math.max(...xs)+WIDTH,...frames.map(f=>f.x+f.width)) - left;
  const graphHeight = Math.max(Math.max(...ys)+HEIGHT,...frames.map(f=>f.y+f.height)) - top;
  const width = Math.max(800, graphWidth + 88), height = Math.max(320, graphHeight + 184);
  const links = edges.map(e => {
    const a = byId.get(e.from)!, b = byId.get(e.to)!;
    const { path, mid } = connection(a, b, nodes);
    const room = Math.abs(a.y - b.y) > HEIGHT + 20 ? 12 : (Math.abs(a.x - b.x) - WIDTH - 24) / 11;
    const text = escapeText(shorten(e.label, Math.min(12, Math.max(1, room))));
    return `<g><title>${escapeText(pair(e) + ' · ' + label(e))}</title>
      <path d="${path}" stroke="#929bb5" stroke-width="1.7" fill="none" marker-end="url(#arrow)"${e.dashed ? ' stroke-dasharray="6 4"' : ''}/>
      ${text ? `<text x="${mid.x}" y="${mid.y + 4}" text-anchor="middle" font-size="11" paint-order="stroke" stroke="#f8f9fd" stroke-width="6" stroke-linejoin="round" fill="#4e5977">${text}</text>` : ''}
    </g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui, PingFang SC, Microsoft YaHei, sans-serif">
  <title>Harmonic Atelier · 编曲架构审计</title>
  <desc>${escapeText(sample(trace))}</desc>
  <defs>
    <pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="#d8ddea"/></pattern>
    <filter id="shadow" x="-15%" y="-20%" width="130%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#1e285e" flood-opacity=".08"/></filter>
    <marker id="arrow" viewBox="0 0 8 8" markerWidth="6" markerHeight="6" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#929bb5"/></marker>
  </defs>
  <rect width="100%" height="100%" fill="#fff"/>
  <rect x="32" y="22" width="5" height="44" rx="2.5" fill="#6152df"/>
  <text x="50" y="39" font-size="19" font-weight="650" fill="#20253c">Harmonic Atelier · 编曲架构审计 · 目标设计</text>
  <text x="50" y="63" font-size="13" fill="#535f75">${escapeText(sample(trace))}</text>
  <text x="${width-32}" y="39" text-anchor="end" font-size="13" font-weight="600" fill="#6152df">${nodes.length} 个节点 · ${edges.length} 条连线</text>
  <text x="${width-32}" y="63" text-anchor="end" font-size="12" fill="#535f75">FNV-1a · ${escapeText(trace.checksum)}</text>
  <rect y="86" width="100%" height="${height-86}" fill="#f8f9fd"/>
  <rect y="86" width="100%" height="${height-86}" fill="url(#dots)"/>
  <g transform="translate(${(width-graphWidth)/2-left} ${(height+86-graphHeight)/2-top})">
    ${frames.map(f=>`<g transform="translate(${f.x} ${f.y})">
      <rect width="${f.width}" height="${f.height}" rx="20" fill="${f.tint}" stroke="${f.line}"/>
      <rect x="${f.titleX}" y="11" width="39" height="22" rx="6" fill="${f.ink}"/>
      <text x="${f.titleX+19.5}" y="26.5" fill="white" text-anchor="middle" font-size="13" font-weight="650">${f.id}</text>
      <text x="${f.titleX+47}" y="28" fill="${f.ink}" font-size="16" font-weight="680">${f.name}</text>
      <text x="${f.titleX+168}" y="27" fill="${f.ink}" font-size="14" font-weight="500">${escapeText(f.caption)}</text></g>`).join('\n')}
    ${links.join('\n')}
    ${nodes.map(n => card(n, trace)).join('\n')}
  </g>
</svg>`;
}
