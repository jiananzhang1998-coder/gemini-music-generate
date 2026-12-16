import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { parseBoard, type Board } from './model';

const DRAFT = 'harmonic-atelier:architecture:draft:v1';
const endpoint = '/__architecture/board';
type State = 'loading' | 'saved' | 'dirty' | 'saving' | 'error' | 'conflict' | 'local';
type Status = { state: State; message: string };
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Draft = { revision: string | null; board: Board };
const loading: Status = { state: 'loading', message: '正在读取审计图' };
const validRevision = (r: unknown): r is string => typeof r === 'string' && /^(0|[0-9a-f]{64})$/.test(r);
const same = (a: Board, b: Board) => a === b || JSON.stringify(a) === JSON.stringify(b);

class Conflict extends Error {}

// Keep one writer per editor. A PUT always carries the revision on which
// the edit was based, including when a browser draft survives a reload.
export class BoardStorage {
  private board: Board;
  private revision: string | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  private state: State = 'loading';
  private closed = false;
  private draftText: string | null = null;
  constructor(
    private initial: Board,
    private onLoad: (board: Board) => void,
    private notify: (status: Status) => void,
    private store: Store | undefined,
    private request: (url: string, init: RequestInit) => Promise<Response> = (url, init) => fetch(url, init),
  ) { this.board = initial; }

  private report(state: State, message: string) {
    this.state = state;
    this.notify({ state, message });
  }

  private async exchange(write?: Draft) {
    const response = await this.request(endpoint, {
      cache: 'no-store', signal: AbortSignal.timeout(8000),
      ...(write && { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(write) }),
    });
    if (!response.headers.get('content-type')?.includes('application/json')) throw new Error();
    const data = await response.json();
    if (response.status === 409) throw new Conflict(data.error);
    if (!response.ok) throw new Error();
    try {
      if (!validRevision(data.revision)) throw new Error();
      const board = data.board === null ? null : parseBoard(data.board);
      if ((data.revision === '0') !== (board === null) || (write && !board)) throw new Error();
      return { revision: data.revision, board };
    } catch {
      throw new Conflict('仓库图纸格式错误，请先检查 .architecture/board.json。');
    }
  }

  private readDraft(): Draft | undefined {
    try {
      this.draftText = this.store?.getItem(DRAFT) ?? null;
      if (!this.draftText) return;
      const data = JSON.parse(this.draftText);
      if (data.revision === null || validRevision(data.revision))
        return { revision: data.revision, board: parseBoard(data.board) };
    } catch { /* A damaged draft must not prevent loading the project. */ }
  }

  private backUp() {
    if (!this.store) return false;
    try {
      const text = JSON.stringify({ revision: this.revision, board: this.board });
      this.store.setItem(DRAFT, text);
      this.draftText = text;
      return true;
    } catch { return false; }
  }

  private forget() {
    try {
      // A different tab might have created another draft while we saved.
      if (this.draftText && this.store?.getItem(DRAFT) === this.draftText) this.store.removeItem(DRAFT);
      this.draftText = null;
    } catch { /* The disk revision is authoritative. */ }
  }

  async load(discard = false) {
    if (this.closed || this.state === 'saving') return;
    clearTimeout(this.timer);
    this.report('loading', loading.message);
    const draft = this.readDraft();
    try {
      const remote = await this.exchange();
      if (this.closed) return;
      const base = remote.board ?? this.initial;
      if (!discard && draft && !same(base, draft.board)) {
        this.board = draft.board;
        this.onLoad(this.board);
        this.revision = draft.revision;
        if ((draft.revision ?? '0') !== remote.revision)
          this.report('conflict', '草稿和仓库版本不同，请先导出草稿再载入仓库版本。');
        else this.report('dirty', '已恢复浏览器草稿，点击保存同步至仓库。');
        return;
      }
      this.forget();
      this.revision = remote.revision;
      this.board = base;
      if (remote.board || discard) this.onLoad(base);
      this.report('saved', remote.board ? '已保存到仓库' : '默认架构图');
    } catch (err) {
      if (this.closed) return;
      // Don't discard an edited canvas if the requested reload failed.
      if (!discard && draft) {
        this.revision = draft.revision;
        this.board = draft.board;
        this.onLoad(this.board);
      }
      if (err instanceof Conflict) this.report('conflict', err.message);
      else this.report('local', this.store ? '仓库连接不可用，仅保存在浏览器。' : '无法存储，请导出备份。');
    }
  }

  edit(board: Board) {
    if (this.closed || this.state === 'loading' || same(board, this.board)) return;
    this.board = board;
    const backedUp = this.backUp();
    if (this.state === 'conflict' || this.state === 'saving') return;
    if (this.state === 'local') {
      if (!backedUp) this.report('error', '无法保存浏览器草稿，请导出备份。');
      return;
    }
    this.report('dirty', '有未保存的修改');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), 850);
  }

  async save() {
    if (this.closed || ['loading', 'saving', 'conflict'].includes(this.state)) return;
    clearTimeout(this.timer);
    this.report('saving', '正在保存');
    try {
      // An unversioned offline edit may only create a new project file.
      // The storage endpoint rejects revision 0 if a file already exists.
      let sent: Board;
      do {
        sent = this.board;
        const remote = await this.exchange({ board: sent, revision: this.revision ?? '0' });
        if (this.closed) return;
        this.revision = remote.revision;
        if (sent !== this.board) this.backUp();
      } while (sent !== this.board);
      this.forget();
      this.report('saved', '已保存到仓库');
    } catch (err) {
      if (this.closed) return;
      const backedUp = this.backUp();
      if (err instanceof Conflict) this.report('conflict', err.message);
      else this.report('error', backedUp ? '已保留浏览器草稿，点击保存重试。' : '保存失败，请先导出备份。');
    }
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
  }
}

export function useBoardStorage({ board, onLoad }: { board: Board; onLoad: (board: Board) => void }) {
  const [status, setStatus] = useState<Status>(loading);
  const initial = useRef(board);
  const controller = useRef<BoardStorage | null>(null);
  const receive = useRef(onLoad);
  useLayoutEffect(() => { receive.current = onLoad; }, [onLoad]);
  useEffect(() => {
    let store: Store | undefined;
    try { store = window.localStorage; } catch { /* Browser storage disabled. */ }
    const instance = new BoardStorage(initial.current, b => receive.current(b), setStatus, store);
    controller.current = instance;
    void instance.load();
    return () => instance.close();
  }, []);
  useLayoutEffect(() => { controller.current?.edit(board); }, [board]);
  return {
    ...status, loaded: status.state !== 'loading',
    save: () => { void controller.current?.save(); },
    reload: () => { void controller.current?.load(true); },
  };
}
