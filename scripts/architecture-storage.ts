import { createHash } from 'node:crypto';
import { closeSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin, PreviewServer, ViteDevServer } from 'vite';
import { parseBoard, type Board } from '../src/architecture/model.ts';

const endpoint = '/__architecture/board';
// Room for every editable field at its character limit, including JSON escapes.
const maxBytes = 4 * 1024 * 1024;
const localPeers = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const privatePath = /(?:^|[/\\])\.architecture(?:[/\\?#]|$)/i;

class BoardError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function localRequest(req: IncomingMessage) {
  const { host, origin } = req.headers;
  if (!localPeers.has(req.socket.remoteAddress ?? '') || !host ||
      !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host)) return false;
  if (!origin) return req.method === 'GET';
  const scheme = 'encrypted' in req.socket && req.socket.encrypted ? 'https' : 'http';
  return origin === scheme + '://' + host;
}

function decode(data: Buffer): unknown {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
}

function snapshot(board: Board, data: Buffer) {
  return { board, revision: createHash('sha256').update(data).digest('hex') };
}

// A fixed file beneath the project root. Never follow links from a checkout.
function readBoard(dir: string) {
  const parent = lstatSync(dir, { throwIfNoEntry: false });
  if (parent && !parent.isDirectory()) throw new BoardError(409, '审计目录不可用，请检查 .architecture。');
  const file = path.join(dir, 'board.json');
  const info = lstatSync(file, { throwIfNoEntry: false });
  if (!info) return { revision: '0', board: null };
  if (info.isFile() && info.size <= maxBytes) {
    const data = readFileSync(file);
    try {
      return snapshot(parseBoard(decode(data)), data);
    } catch {
      // A damaged or newer board must never be replaced by a blank document.
    }
  }
  throw new BoardError(409, '无法读取已保存的审计图，请检查 .architecture/board.json。');
}

function writeBoard(dir: string, revision: string, board: Board) {
  const data = Buffer.from(JSON.stringify(board, null, 2) + '\n');
  if (data.length > maxBytes) throw new BoardError(413, '审计图超过 4 MiB。');
  if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir, { mode: 0o700 });
  if (!lstatSync(dir).isDirectory()) throw new BoardError(409, '审计目录不可用，请检查 .architecture。');

  // Dev and preview may run concurrently. Reserve the temporary file before
  // checking the revision, then publish the entire document in one rename.
  const staging = path.join(dir, 'board.pending');
  let fd: number;
  try {
    fd = openSync(staging, 'wx', 0o600);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST')
      throw new BoardError(409, '已有待完成的保存，请稍后重试或检查 .architecture/board.pending。');
    throw err;
  }
  try {
    try {
      if (revision !== readBoard(dir).revision)
        throw new BoardError(409, '审计图已有更新，请先导出当前修改再重新载入。');
      writeFileSync(fd, data);
    } finally {
      closeSync(fd);
    }
    renameSync(staging, path.join(dir, 'board.json'));
    return snapshot(board, data);
  } catch (err) {
    unlinkSync(staging);
    throw err;
  }
}

async function save(req: IncomingMessage, dir: string) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new BoardError(415, '保存时需要 JSON 格式。');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) {
      req.resume();
      throw new BoardError(413, '审计图超过 4 MiB。');
    }
    chunks.push(chunk);
  }
  let board: Board, revision: string;
  try {
    const value = decode(Buffer.concat(chunks, size)) as { revision: string; board: unknown };
    revision = value.revision;
    if (typeof revision !== 'string' || !/^(0|[a-f0-9]{64})$/.test(revision)) throw new Error();
    board = parseBoard(value.board);
  } catch {
    throw new BoardError(400, '审计图格式或版本号有误。');
  }
  return writeBoard(dir, revision, board);
}

function respond(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  res.end(JSON.stringify(value));
}

function mount(server: ViteDevServer | PreviewServer) {
  const dir = path.join(server.config.root, '.architecture');
  const handle: Connect.NextHandleFunction = async (req, res, next) => {
    const url = req.url?.split('?')[0] ?? '';
    // Vite also serves files directly from its root and through /@fs/.
    let decoded: string;
    try { decoded = decodeURIComponent(url); } catch { return next(); }
    if (privatePath.test(decoded)) return respond(res, 404, { error: '路径不可用。' });
    if (url !== endpoint) return next();
    try {
      if (!localRequest(req)) throw new BoardError(403, '请从本机 localhost 页面访问审计图。');
      if (req.method === 'GET') return respond(res, 200, readBoard(dir));
      if (req.method === 'PUT') return respond(res, 200, await save(req, dir));
      throw new BoardError(405, '请求方式有误。');
    } catch (err) {
      if (err instanceof BoardError) return respond(res, err.status, { error: err.message });
      respond(res, 500, { error: '无法读写本地审计图，请检查目录权限。' });
    }
  };
  server.middlewares.use(handle);
}

export function architectureStorage(): Plugin {
  return {
    name: 'architecture-storage',
    enforce: 'pre',
    config(config) {
      if (config.server?.watch !== null)
        return { server: { watch: { ignored: ['**/.architecture', '**/.architecture/**'] } } };
    },
    load(id) {
      if (privatePath.test(id)) this.error('审计图仅限本地接口读取。');
    },
    configureServer: mount,
    configurePreviewServer: mount,
  };
}
