// Only editable graph data lives in the board. Seed facts are calculated by
// the engine and deliberately never copied into a user's proposed design.
export const kinds = ['seed', 'pool', 'rule', 'manual', 'output', 'note'] as const;
export const statuses = ['open', 'review', 'done'] as const;
export const layers = ['L1a', 'L1b', 'L2', 'L3', 'L4'] as const;
export type Kind = typeof kinds[number];
export type Status = typeof statuses[number];
export type Point = { x: number; y: number };
export type AuditNode = Point & {
  id: string;
  title: string;
  description: string;
  source: string;
  kind: Kind;
  layer?: typeof layers[number];
  status: Status;
  note: string;
};
export type Edge = { id: string; from: string; to: string; label: string; dashed: boolean };
export type Board = { version: 1; nodes: AuditNode[]; edges: Edge[]; sample?: string };
export const limits = { nodes: 150, edges: 500, title: 60, description: 700, source: 200, note: 2000, label: 60 };
export const WIDTH = 196;
export const HEIGHT = 78;
export const clampCoordinate = (n: number) => Math.max(-30000, Math.min(30000, Math.round(n)));

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('架构图格式不正确，检查节点、连线和版本号。');
}
function record(v: unknown): asserts v is Record<string, unknown> {
  check(v && typeof v === 'object' && !Array.isArray(v));
}
function identifier(v: unknown): string {
  check(typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v) && !(v in Object.prototype));
  return v;
}
function field(v: unknown, length: number): string {
  check(typeof v === 'string' && v.length <= length);
  return v;
}
function axis(v: unknown): number {
  check(typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 30000);
  return v;
}
function member<T extends string>(v: unknown, choices: readonly T[]): T {
  check(choices.some(item => item === v));
  return v as T;
}

export function parseBoard(value: unknown): Board {
  record(value);
  check(value.version === 1 && Array.isArray(value.nodes) && value.nodes.length <= limits.nodes &&
    Array.isArray(value.edges) && value.edges.length <= limits.edges);
  const ids = new Set<string>();
  const nodes = value.nodes.map((n: unknown): AuditNode => {
    record(n);
    const id = identifier(n.id);
    check(!ids.has(id));
    ids.add(id);
    // Original v1 boards used IN for the input row and L1 for the arranger.
    const layer = n.layer === 'IN' ? 'L1a' : n.layer === 'L1' ? 'L1b' : n.layer;
    return { id, x: axis(n.x), y: axis(n.y), title: field(n.title, limits.title),
      description: field(n.description, limits.description), source: field(n.source, limits.source),
      kind: member(n.kind, kinds), status: member(n.status, statuses), note: field(n.note, limits.note),
      ...(layer === undefined ? {} : {layer: member(layer, layers)}) };
  });
  const links = new Set<string>();
  const nodeIds = new Set(ids);
  const edges = value.edges.map((e: unknown): Edge => {
    record(e);
    const id = identifier(e.id), from = identifier(e.from), to = identifier(e.to);
    const pair = from + '/' + to;
    check(!ids.has(id) && from !== to && nodeIds.has(from) && nodeIds.has(to) &&
      !links.has(pair) && typeof e.dashed === 'boolean');
    ids.add(id);
    links.add(pair);
    return { id, from, to, label: field(e.label, limits.label), dashed: e.dashed };
  });
  if (value.sample !== undefined) {
    const sample = field(value.sample, 256);
    check(/^[a-zA-Z0-9_=&]*$/.test(sample));
    return { version: 1, nodes, edges, sample };
  }
  return { version: 1, nodes, edges };
}

export function removeItem(board: Board, id: string): Board {
  return { ...board, nodes: board.nodes.filter(n => n.id !== id),
    edges: board.edges.filter(e => e.id !== id && e.from !== id && e.to !== id) };
}

export function uniqueId() {
  return 'a-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join('-');
}

export function canLink(board: Board, from: string, to: string, editing?: string) {
  return (editing !== undefined || board.edges.length < limits.edges) && from !== to &&
    board.nodes.some(n => n.id === from) && board.nodes.some(n => n.id === to) &&
    !board.edges.some(e => e.id !== editing && e.from === from && e.to === to);
}

export function placeNode(board: Board, position: Point): Point {
  // Search outward near the viewport centre, including at the document limits.
  for (let r = 0; r <= board.nodes.length; r++) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (Math.max(Math.abs(x), Math.abs(y)) !== r) continue;
      const px = clampCoordinate(position.x + x * (WIDTH + 28)), py = clampCoordinate(position.y + y * (HEIGHT + 30));
      if (board.nodes.every(n => Math.abs(n.x - px) >= WIDTH + 12 || Math.abs(n.y - py) >= HEIGHT + 12))
        return { x: px, y: py };
    }
  }
  return position;
}

