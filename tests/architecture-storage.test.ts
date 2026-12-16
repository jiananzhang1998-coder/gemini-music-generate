import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import type { Connect, ViteDevServer } from 'vite';
import { architectureStorage } from '../scripts/architecture-storage';

const board = { version: 1, nodes: [
  { id: 'a', title: '曲式', x: 22, y: -8, kind: 'pool', status: 'review', source: '', note: '谁控制曲式？', description: '' },
], edges: [] };
const url = '/__architecture/board';
const local = { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json' };

// Exercise Vite's registered middleware directly, without binding a socket or
// ever opening the workspace board.
async function fixture(check: (dir: string, request: ReturnType<typeof client>) => Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), 'architecture-board-'));
  try {
    await check(join(root, '.architecture'), client(root));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
function client(root: string) {
  const plugin = architectureStorage();
  assert.equal(plugin.configureServer, plugin.configurePreviewServer);
  const hook = plugin.configureServer!;
  let middleware: Connect.NextHandleFunction;
  const server = { config: { root }, middlewares: { use(fn: Connect.NextHandleFunction) { middleware = fn; } } };
  assert(typeof hook === 'function');
  hook.call({} as ThisParameterType<typeof hook>, server as unknown as ViteDevServer);

  return async (method: string, payload?: unknown, options: {
    url?: string; remote?: string; headers?: Record<string, string>;
  } = {}) => {
    const data = Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload) ?? '');
    const req = Object.assign(Readable.from([data.subarray(0, 7), data.subarray(7)]), {
      method, url: options.url ?? url, headers: { ...local, ...options.headers },
      socket: { remoteAddress: options.remote ?? '::1' },
    });
    let status = 0;
    let result: { revision: string; board: typeof board | null; error?: string } | undefined;
    const res = {
      writeHead(code: number, headers: Record<string, string>) {
        status = code;
        assert.equal(headers['Cache-Control'], 'no-store');
      },
      end(body: string) { result = JSON.parse(body); },
    };
    await middleware(req as unknown as Connect.IncomingMessage, res as unknown as ServerResponse, () => { status = -1; });
    return { status, result };
  };
}

test('architecture board survives reload, rejects stale revisions and respects concurrent saves', () =>
  fixture(async (dir, request) => {
    assert.deepEqual(await request('GET', undefined, { headers: { origin: '' } }),
      { status: 200, result: { revision: '0', board: null } });
    assert(!existsSync(dir));
    const first = await request('PUT', { revision: '0', board }, { remote: '::ffff:127.0.0.1' });
    assert.equal(first.status, 200);
    const revision = first.result!.revision;
    assert.notEqual(revision, '0');
    assert.deepEqual((await request('GET')).result, { revision, board });
    const race = await Promise.all(['保留', '改为共享池'].map(note =>
      request('PUT', { revision, board: { ...board, nodes: [{ ...board.nodes[0], note }] } })));
    assert.deepEqual(race.map(r => r.status).sort(), [200, 409]);
    const saved = race.find(r => r.status === 200)!.result!;
    assert.deepEqual(readdirSync(dir), ['board.json']);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8')), saved.board);
    const again = client(join(dir, '..'));
    assert.deepEqual((await again('GET')).result, saved);
    const edited = { ...board, nodes: [] };
    writeFileSync(join(dir, 'board.json'), JSON.stringify(edited));
    assert.equal((await again('PUT', { revision: saved.revision, board })).status, 409);
    assert.deepEqual((await again('GET')).result!.board, edited);
  }));

test('architecture storage is private to the local editor and validates every write', () =>
  fixture(async (dir, request) => {
    const value = { revision: '0', board };
    assert.equal((await request('GET', undefined, { remote: '192.168.0.2' })).status, 403);
    assert.equal((await request('PUT', value, { headers: { host: 'example.org', origin: 'http://example.org' } })).status, 403);
    assert.equal((await request('PUT', value, { headers: { origin: '' } })).status, 403);
    assert.equal((await request('PUT', value, { headers: { origin: 'http://localhost:3001' } })).status, 403);
    assert.equal((await request('PUT', value, { headers: { 'content-type': 'text/plain' } })).status, 415);
    assert.equal((await request('DELETE')).status, 405);
    assert.equal((await request('PUT', '{')).status, 400);
    assert.equal((await request('PUT', 'x'.repeat(4 * 1024 * 1024 + 1))).status, 413);
    assert.equal((await request('PUT', { revision: '0', board: { ...board, edges: [{}] } })).status, 400);
    assert(!existsSync(dir));
    for (const path of ['/.architecture/board.json', '/%2Earchitecture/board.json?raw', '/@fs/' + dir + '/board.pending']) {
      assert.equal((await request('GET', undefined, { url: path })).status, 404);
    }
    assert.equal((await request('GET', undefined, { url: '/architecture.html' })).status, -1);
  }));

test('malformed data and symlinks are never replaced', () => fixture(async (dir, request) => {
  const file = join(dir, 'board.json');
  const value = { revision: '0', board };
  mkdirSync(dir);
  writeFileSync(file, '{');
  assert.equal((await request('GET')).status, 409);
  assert.equal((await request('PUT', value)).status, 409);
  assert.equal(readFileSync(file, 'utf8'), '{');
  const outside = join(dir, '..', 'other.json');
  writeFileSync(outside, JSON.stringify(board));
  rmSync(file);
  symlinkSync(outside, file);
  assert.equal((await request('GET')).status, 409);
  assert.equal((await request('PUT', value)).status, 409);
  assert.equal(readFileSync(outside, 'utf8'), JSON.stringify(board));
  rmSync(dir, { recursive: true });
  symlinkSync(join(dir, '..'), dir);
  assert.equal((await request('PUT', value)).status, 409);
  assert(!existsSync(join(dir, '..', 'board.json')));
}));
