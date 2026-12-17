import test from 'node:test';
import assert from 'node:assert/strict';
import { baseline } from './baseline';
import { exportMarkdown, exportSvg } from './export';
import { connection } from './geometry';
import { parseBoard, removeItem } from './model';
import { traceSeed } from './trace';

const trace = traceSeed(345571);

test('report separates current proposals from actual engine results, even for deleted cards', () => {
  const board = parseBoard(baseline);
  const first = board.nodes[0], second = board.nodes[1];
  assert.match(exportMarkdown(board, trace), /与初始架构一致/);
  first.title = '新名称';
  second.status = 'done';
  second.note = '已听过，需复查\nA | B';
  second.x += 8;
  board.edges[0].label = '初始化';
  board.edges[0].dashed = true;
  board.nodes.push({ ...first, id: 'comment', kind: 'note', title: '额外记录' });
  board.edges.push({ id: 'proposal', from: 'comment', to: second.id, label: '建议', dashed: true });
  const md = exportMarkdown(removeItem(board, 'output'), trace);
  for (const value of ['#345571', trace.checksum, '21–28', 'lofi_iv_start_float_8', '已听过，需复查<br>A &#124; B',
    '名称', '审计状态', '已确认', '位置', '新增节点', '删除节点', '新增连线', '删除连线', '修改连线',
    '虚线 · 初始化', '新名称', '额外记录', 'Ch4 PAD', Object.fromEntries(trace.facts.output.rows)['Ch4 PAD'], 'exportProgressionToMidiBytes']) {
    assert.ok(md.includes(value), value);
  }
  assert.match(exportMarkdown(baseline, trace), /与初始架构一致/);
});

test('SVG reuses canvas geometry and treats user markup as literal text', () => {
  const board = parseBoard(baseline);
  const a = board.nodes.find(n=>n.id===board.edges[0].from)!;
  const b = board.nodes.find(n=>n.id===board.edges[0].to)!;
  a.x = -450;
  a.y = -51;
  a.title = '<script>alert(1)</script>';
  a.note = '📝\u0000 & </title><image href="a"/>';
  b.source = '[危险链接](javascript:alert(1))';
  board.edges[0].label = '<a>&';
  const svg = exportSvg(board, trace);
  assert.ok(svg.includes('曲式编排器') && svg.includes('和声器') && svg.includes('M3 连接'));
  assert.ok(svg.includes('translate(-450 -51)'));
  assert.ok(svg.includes(connection(a, b, board.nodes).path));
  assert.ok(svg.includes('&lt;a&gt;&amp;'));
  assert.ok(svg.includes('📝� &amp;'));
  assert.ok(svg.includes(trace.checksum));
  assert.equal(svg.match(/marker-end=/g)?.length, board.edges.length);
  const md = exportMarkdown(board, trace);
  assert.ok(md.includes('逐层下发') && md.includes('L2 和声器 → L3') && md.includes('L1a 用户条件、L1b 曲式编排器'));
  for (const result of [md,svg]) {
    assert.ok(result.includes('只读结果') && result.includes('复杂度') && result.includes('用户可选'));
    assert.doesNotMatch(result,/试听覆盖|旧试听样本|未加入 Seed 搜索/);
  }
  assert.ok(md.includes('段落连接对照') && md.includes('Step 3 实际连接'));
  assert.doesNotMatch(md, /\[危险链接\]/);
  for (const result of [svg, md]) {
    assert.doesNotMatch(result, /<script|<image|<a>|\u0000/);
    assert.ok(result.includes('&lt;script&gt;'));
  }
});

test('an empty or translated canvas has finite printable bounds', () => {
  const board = parseBoard({ version: 1, nodes: [], edges: [] });
  assert.doesNotMatch(exportSvg(board, trace), /NaN|Infinity/);
  assert.match(exportMarkdown(board, trace), /0 个节点 · 0 条连线/);
  board.nodes.push({ ...baseline.nodes[0], x: -30000, y: 30000 });
  assert.match(exportSvg(board, trace), /viewBox="0 0 800 324"/);
  delete board.nodes[0].layer;
  assert.match(exportSvg(board, trace), /viewBox="0 0 800 320"/);
});
