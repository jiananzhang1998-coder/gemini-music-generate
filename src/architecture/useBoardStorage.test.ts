import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardStorage } from './useBoardStorage';
import type { Board } from './model';

const blank: Board = { version: 1, nodes: [], edges: [] };
const a: Board = { ...blank, sample: 'seed=5' };
const b: Board = { ...blank, sample: 'seed=6' };
const v1 = 'a'.repeat(64), v2 = 'b'.repeat(64);
const snapshot = (revision: string, board: Board | null) => Response.json({ revision, board });

function fixture() {
  let draft: string | null = null;
  const store = {
    getItem: () => draft,
    setItem: (_: string, text: string) => { draft = text; },
    removeItem: () => { draft = null; },
  };
  const writes: { revision: string; board: Board }[] = [];
  const states: string[] = [];
  const loads: Board[] = [];
  const remote = {
    get: () => snapshot('0', null),
    put: async (board: Board) => snapshot(v1, board),
  };
  const open = () => new BoardStorage(blank, board => loads.push(board), s => states.push(s.state),
    store, async (url, init) => {
      assert.equal(url, '/__architecture/board');
      if (!init.method) return remote.get();
      assert.equal(init.method, 'PUT');
      const write = JSON.parse(String(init.body));
      writes.push(write);
      return remote.put(write.board);
    });
  return { open, states, loads, remote, writes, draft: () => draft && JSON.parse(draft) };
}

test('initial load never writes, rapid edits coalesce and the latest browser draft survives the debounce', async () => {
  const f = fixture();
  const s = f.open();
  f.remote.get = () => snapshot(v1, a);
  await s.load();
  assert.deepEqual(f.loads, [a]);
  s.edit(f.loads[0]); // React receives the response.
  assert.equal(f.states.at(-1), 'saved');
  assert.deepEqual(f.writes, []);
  s.edit(b);
  s.edit(blank);
  assert.deepEqual(f.draft(), { revision: v1, board: blank });
  assert.deepEqual(f.writes, []);
  await new Promise(resolve => setTimeout(resolve, 920));
  assert.deepEqual(f.writes, [{ revision: v1, board: blank }]);
  assert.equal(f.states.at(-1), 'saved');
  assert.equal(f.draft(), null);
  s.close();
});

test('edits that arrive during PUT wait and use the returned revision', async () => {
  const f = fixture();
  const s = f.open();
  await s.load();
  let finish!: (response: Response) => void;
  f.remote.put = () => new Promise(resolve => { finish = resolve; });
  s.edit(a);
  const first = s.save();
  s.edit(b);
  await s.save();
  assert.deepEqual(f.writes, [{ revision: '0', board: a }]);
  assert.deepEqual(f.draft(), { revision: '0', board: b });
  f.remote.put = async () => snapshot(v2, b);
  finish(snapshot(v1, a));
  await first;
  assert.deepEqual(f.writes, [{ revision: '0', board: a }, { revision: v1, board: b }]);
  assert.equal(f.states.at(-1), 'saved');
  assert.equal(f.draft(), null);
  s.close();
});

test('static host restores drafts without automatic writes, unversioned retry cannot replace a project file', async () => {
  const f = fixture();
  f.remote.get = () => new Response('<html></html>');
  const s = f.open();
  await s.load();
  assert.equal(f.states.at(-1), 'local');
  s.edit(a);
  s.close();
  assert.deepEqual(f.draft(), { revision: null, board: a });
  const t = f.open();
  await t.load();
  assert.deepEqual(f.loads, [a]);
  assert.deepEqual(f.writes, []);
  f.remote.put = async () => Response.json({ error: '版本冲突' }, { status: 409 });
  await t.save();
  assert.equal(f.states.at(-1), 'conflict');
  t.edit(b);
  await t.save();
  assert.deepEqual(f.writes, [{ revision: '0', board: a }]);
  assert.deepEqual(f.draft(), { revision: null, board: b });
  f.remote.get = () => snapshot(v1, a);
  await t.load(true);
  assert.equal(f.states.at(-1), 'saved');
  assert.equal(f.draft(), null);
  assert.deepEqual(f.loads, [a, a]);
  t.close();
});

test('failed save restores matching drafts, detects stale drafts and blocks writes to a damaged project', async () => {
  const f = fixture();
  f.remote.get = () => snapshot(v1, b);
  f.remote.put = async () => { throw new Error('offline'); };
  const first = f.open();
  await first.load();
  first.edit(a);
  await first.save();
  assert.equal(f.states.at(-1), 'error');
  first.close();
  const second = f.open();
  await second.load();
  assert.equal(f.states.at(-1), 'dirty');
  assert.deepEqual(f.loads.at(-1), a);
  second.close();
  f.remote.get = () => snapshot(v2, blank);
  const last = f.open();
  await last.load();
  assert.equal(f.states.at(-1), 'conflict');
  await last.save();
  f.remote.get = () => Response.json({ error: '审计图损坏' }, { status: 409 });
  await last.load(true);
  await last.save();
  assert.equal(f.states.at(-1), 'conflict');
  assert.deepEqual(f.draft(), { revision: v1, board: a });
  assert.equal(f.writes.length, 1);
  last.close();
});
