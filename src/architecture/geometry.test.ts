import test from 'node:test';
import assert from 'node:assert/strict';
import { baseline } from './baseline';
import { connection, fit, previewConnection, stageFrames, worldPoint, zoom } from './geometry';
import { canLink, HEIGHT, parseBoard, placeNode, removeItem, WIDTH } from './model';

test('the spine carries context one layer at a time and siblings share their frame', () => {
  const board = parseBoard(JSON.parse(JSON.stringify(baseline)));
  assert.deepEqual(stageFrames(board.nodes).map(f=>f.name),['用户条件','曲式编排器','和声器','声部编排器','演奏投影']);
  const layer = (id:string) => board.nodes.filter(n=>n.layer===id).map(n=>n.id);
  const options=['mode','key','style','groove','complexity'];
  assert.deepEqual(board.nodes.filter(n=>n.kind==='manual').map(n=>n.id),options);
  assert.deepEqual(layer('L1a'),['seed',...options]);
  assert.deepEqual(layer('L1b'),['arranger','tempo','form','sections','markers']);
  assert.deepEqual(layer('L2'),['harmonizer','abc','modulation','harmony']);
  assert.deepEqual(layer('L3'),['plan','drums','bass','comp','pad']);
  assert.deepEqual(layer('L4'),['perform','score','expression','output','audition']);
  assert.ok(!board.edges.some(e=>e.from==='audition'));
  const node = (id:string)=>board.nodes.find(n=>n.id===id)!;
  assert.deepEqual(board.edges.filter(e=>node(e.from).layer!==node(e.to).layer).map(e=>[e.from,e.to]),
    [['seed','arranger'],['arranger','harmonizer'],['harmonizer','plan'],['plan','perform']]);
  assert.ok(board.edges.some(e=>e.to==='modulation' && e.label==='原谱与标记'));
  assert.ok(connection(node('seed'),node('perform'),board.nodes).mid.x > node('plan').x+WIDTH);
  node('markers').y = -500;
  assert.ok(stageFrames(board.nodes).find(f=>f.id==='L1b')!.y < -500);
  assert.throws(()=>parseBoard({...board,nodes:[{...node('abc'),layer:'unknown'}]}));
});

test('previous input and arranger rows import into L1 without losing review marks', () => {
  const nodes = baseline.nodes.map(n=>({...n, layer:n.layer==='L1a'?'IN':n.layer==='L1b'?'L1':n.layer}));
  assert.deepEqual(parseBoard({...baseline,nodes}),baseline);
});

test('fit keeps cards clear of the toolbar at desktop and phone sizes', () => {
  for (const size of [{width: 1040, height: 720}, {width: 390, height: 640}]) {
    const compact = size.width < 745;
    const v = fit(baseline.nodes, size, compact);
    for (const n of baseline.nodes) {
      const x = v.x + n.x * v.scale, y = v.y + n.y * v.scale;
      assert.ok(x >= 0 && x + WIDTH * v.scale <= size.width);
      assert.ok(y >= (compact ? 66 : 76) - 1e-6);
      assert.ok(y + HEIGHT * v.scale <= size.height - (compact ? 126 : 78) + 1e-6);
    }
  }
});

test('zoom preserves the point under the cursor and draft wires reach it', () => {
  const v = { x: 32, y: -100, scale: 0.4 };
  const pivot = { x: 160, y: 200 };
  const pointer = worldPoint(pivot, v);
  assert.deepEqual(worldPoint(pivot, zoom(v, pivot, 1.25)), pointer);
  assert.ok(previewConnection(baseline.nodes[0], pointer).endsWith(`${pointer.x} ${pointer.y}`));
});

test('adding and removing nodes preserves valid connections through a JSON round trip', () => {
  const board = parseBoard(baseline);
  const p = placeNode(board, board.nodes[0]);
  assert.ok(board.nodes.every(n => Math.abs(n.x-p.x) >= WIDTH || Math.abs(n.y-p.y) >= HEIGHT));
  board.nodes.push({...board.nodes[0], id: 'extra', ...p});
  assert.ok(canLink(board, 'seed', 'extra'));
  board.edges.push({id:'new-link', from:'seed', to:'extra', label:'', dashed:false});
  assert.ok(!canLink(board, 'seed', 'extra'));
  assert.ok(!canLink(board, 'extra', 'extra'));
  const restored = parseBoard(JSON.parse(JSON.stringify(board)));
  assert.deepEqual(removeItem(restored, 'extra'), baseline);
});
