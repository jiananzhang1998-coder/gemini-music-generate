import { HEIGHT, WIDTH, type Point } from './model';
import { stages } from './baseline';

export function stageFrames(nodes: (Point & {layer?: string})[]) {
  return stages.flatMap((stage,i) => {
    const group = nodes.filter(n => n.layer === stage.id);
    if (!group.length) return [];
    const xs = group.map(n => n.x), ys = group.map(n => n.y);
    const x = Math.min(...xs)-17, y = Math.min(...ys)-45;
    const width = Math.max(...xs)+WIDTH+17-x;
    const titleX = width >= 630 ? 261 : width - 65 - 16*stage.name.length;
    const inherited = i===1 ? 'Seed 与五项结果' : [...new Set(stages.slice(0,i).map(s=>s.id.slice(0,2)))].join(' + ');
    const caption = width<1060 ? '' : inherited ? '继承 '+inherited+'     ｜     新增 '+stage.added : stage.added;
    return [{...stage, x, y, width, height: Math.max(...ys)+HEIGHT+17-y,
      titleX, caption}];
  });
}

export type Camera = Point & { scale: number };
export type Size = { width: number; height: number };
export const worldPoint = (p: Point, v: Camera) => ({ x: (p.x-v.x)/v.scale, y: (p.y-v.y)/v.scale });
export const centre = ({ x, y }: Point) => ({ x: x+WIDTH/2, y: y+HEIGHT/2 });
export const zoom = (v: Camera, pivot: Point, amount: number): Camera => {
  const w = worldPoint(pivot, v);
  const scale = Math.max(Math.min(v.scale, 0.09), Math.min(2.25, v.scale * amount));
  return { x: pivot.x - w.x * scale, y: pivot.y - w.y * scale, scale };
};
export function fit(nodes: Point[], size: Size, compact = false): Camera {
  if (!nodes.length) return { x: size.width/2, y: size.height/2, scale: 1 };
  const frames = stageFrames(nodes);
  const left = Math.min(...nodes.map(n => n.x),...frames.map(f=>f.x));
  const top = Math.min(...nodes.map(n => n.y),...frames.map(f=>f.y));
  const w = Math.max(...nodes.map(n => n.x+WIDTH),...frames.map(f=>f.x+f.width)) - left;
  const h = Math.max(...nodes.map(n => n.y+HEIGHT),...frames.map(f=>f.y+f.height)) - top;
  const insetTop = compact ? 66 : 76, insetBottom = compact ? 126 : 78;
  const k = Math.max(.001, Math.min((size.width - (compact ? 28 : 78))/w,
    Math.max(64, size.height - insetTop - insetBottom)/h, 1.26));
  return { x: (size.width-w*k)/2-left*k, y: (size.height+insetTop-insetBottom-h*k)/2-top*k, scale:k };
}

export function previewConnection(a: Point, pointer: Point) {
  const p = centre(a);
  const dir = pointer.x >= p.x ? 1 : -1;
  const x = p.x + dir * WIDTH/2, midX = (x + pointer.x) / 2;
  return `M ${x} ${p.y} C ${midX} ${p.y}, ${midX} ${pointer.y}, ${pointer.x} ${pointer.y}`;
}

// Tangents leave and enter the card at right angles. Vertical branches
// share the same port so the path stays readable after a node moves.
export function connection(a: Point, b: Point, cards: Point[] = []) {
  const dx = b.x - a.x, dy = b.y - a.y;
  // Route a long vertical link outside the intervening cards. The same
  // geometry is used in the interactive editor and the saved SVG.
  const between = cards.filter(c => Math.abs(c.x - a.x) < WIDTH &&
    c.y > Math.min(a.y, b.y) + HEIGHT && c.y < Math.max(a.y,b.y) - HEIGHT);
  if (Math.abs(dx) < WIDTH/2 && between.length) {
    const x = a.x+WIDTH+1, y = centre(a).y, tx = b.x+WIDTH+4, ty = centre(b).y;
    const lane = Math.max(x,tx,...between.map(c=>c.x+WIDTH))+26;
    const bend = Math.sign(dy)*14;
    const path = `M ${x} ${y} H ${lane-14} Q ${lane} ${y} ${lane} ${y+bend} V ${ty-bend} Q ${lane} ${ty} ${lane-14} ${ty} H ${tx}`;
    return {path,mid:{x:lane,y:(y+ty)/2}};
  }
  const vertical = Math.abs(dy) >= HEIGHT + 24 || Math.abs(dx) < WIDTH && Math.abs(dy)*WIDTH > Math.abs(dx)*HEIGHT;
  const ox = vertical ? 0 : Math.sign(dx || 1), oy = vertical ? Math.sign(dy || 1) : 0;
  const start = centre(a), end = centre(b);
  const x = start.x + ox*(WIDTH/2+1), y = start.y + oy*(HEIGHT/2+1);
  const tx = end.x - ox*(WIDTH/2+4), ty = end.y - oy*(HEIGHT/2+4);
  const distance = Math.max(16, Math.abs(vertical ? ty-y : tx-x)*0.56);
  const path = `M ${x} ${y} C ${x+ox*distance} ${y+oy*distance}, ${tx-ox*distance} ${ty-oy*distance}, ${tx} ${ty}`;
  return { path, mid: {x: (x+tx)/2, y: (y+ty)/2} };
}
