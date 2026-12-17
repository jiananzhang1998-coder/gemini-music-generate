import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointer, type ReactNode } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import { WIDTH, HEIGHT, clampCoordinate, type AuditNode, type Board, type Point } from './model';
import { centre, connection, fit, previewConnection, stageFrames, worldPoint, zoom, type Camera, type Size } from './geometry';
import type { Trace } from './trace';
import { Glyph, StatusMark } from './visual';
import { handoffs, stages } from './baseline';

export type Tool = 'select' | 'hand' | 'connect';
export type GraphHandle = { fit: () => void; focus: (node: AuditNode) => void; centre: () => Point; zoom: (amount: number) => void };
type Props = {
  board: Board; trace: Trace; selected: string; tool: Tool; linkSource: string;
  handle: React.RefObject<GraphHandle | null>; children: ReactNode;
  select: (id: string) => void; move: (id: string, to: Point) => void; edit: (id: string) => void;
  connect: (from: string, to: string) => void; startLink: (from: string) => void;
};
type Gesture =
  | { type: 'pan'; start: Point; view: Camera; pointer: number }
  | { type: 'drag'; start: Point; node: AuditNode; pointer: number }
  | { type: 'wire'; start: Point; from: string; pointer: number }
  | { type: 'pinch'; start: Point; distance: number; view: Camera };
const mid = (a: Point, b: Point) => ({x:(a.x+b.x)/2, y:(a.y+b.y)/2});
const distance = (a: Point,b: Point) => Math.hypot(a.x-b.x,a.y-b.y);
const initialCamera = { x: 0, y: 0, scale: 1 };

export function Graph({board,trace,selected,tool,linkSource,handle,children,select,move,edit,connect,startLink}: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const camera = useRef(initialCamera), size = useRef<Size>({width:0,height:0});
  const [view, setView] = useState(initialCamera);
  const manual = useRef(false), currentNodes = useRef(board.nodes);
  currentNodes.current = board.nodes;
  const [moving,setMoving] = useState<(Point & {id:string}) | null>(null);
  const [wire,setWire] = useState<{from:string; end:Point; target:string} | null>(null);
  const active = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number,Point>());
  const [space,setSpace] = useState(false);

  function apply(v: Camera, byUser = true) {
    camera.current = v;
    manual.current = byUser;
    setView(v);
  }
  function fitAll() {
    apply(fit(currentNodes.current, size.current, window.innerWidth <= 745), false);
  }
  function pivot() { return {x:size.current.width/2, y:size.current.height/2}; }
  const zoomBy = (amount:number) => apply(zoom(camera.current,pivot(),amount));
  useLayoutEffect(() => {
    handle.current = {
      fit: fitAll, zoom: zoomBy,
      centre: () => {
        const p = worldPoint(pivot(),camera.current);
        return {x: p.x-WIDTH/2,y: p.y-HEIGHT/2};
      },
      focus: (n) => {
        const p = centre(n), scale = Math.max(camera.current.scale,0.91);
        apply({ x:pivot().x-p.x*scale, y:pivot().y-p.y*scale, scale });
      },
    };
    const target = viewport.current!;
    const resize = () => {
      const width=target.clientWidth, height=target.clientHeight;
      const before=size.current;
      size.current={width,height};
      if (!manual.current) fitAll();
      else apply({...camera.current, x:camera.current.x+(width-before.width)/2, y:camera.current.y+(height-before.height)/2});
    };
    const observer = new ResizeObserver(resize);
    observer.observe(target);
    resize();
    function wheel(e: WheelEvent) {
      if ((e.target as HTMLElement).closest('[data-hud]')) return;
      e.preventDefault();
      const p = local(e), old=camera.current;
      const trackpad = e.deltaMode === 0 && (Math.abs(e.deltaY)<35 || !!e.deltaX);
      if (!e.ctrlKey && !e.metaKey && (trackpad || e.shiftKey)) {
        apply({...old, x:old.x-(e.deltaX || (e.shiftKey ? e.deltaY : 0)),y:old.y-(e.shiftKey ? 0 : e.deltaY)});
      } else {
        const dy = e.deltaMode === 1 ? e.deltaY*20 : e.deltaY;
        apply(zoom(old,p,Math.exp(Math.max(-0.36,Math.min(.36,-dy*(e.ctrlKey ? .009 : .002))))));
      }
    }
    target.addEventListener('wheel',wheel,{passive:false});
    return () => { handle.current=null; observer.disconnect(); target.removeEventListener('wheel',wheel); };
  }, [handle]);
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,button,select')) return;
      if (e.code === 'Space') {e.preventDefault();setSpace(true);}
      if (e.key === 'Escape') cancel();
    }
    const up = (e: KeyboardEvent) => {if(e.code==='Space') setSpace(false);};
    const reset = () => {setSpace(false);cancel();};
    window.addEventListener('keydown', down);
    window.addEventListener('keyup',up);
    window.addEventListener('blur',reset);
    return () => {
      window.removeEventListener('keydown',down);
      window.removeEventListener('keyup',up);
      window.removeEventListener('blur',reset);
    };
  },[]);
  function local(e:{clientX:number;clientY:number}) {
    const r = viewport.current!.getBoundingClientRect();
    return {x:e.clientX-r.left,y:e.clientY-r.top};
  }
  function cancel() {
    active.current=null;
    pointers.current.clear();
    setMoving(null);
    setWire(null);
  }
  function start(e: ReactPointer<HTMLDivElement>) {
    const el = e.target as HTMLElement;
    if (el.closest('[data-hud]') || (e.button !== 0 && e.button !== 1)) return;
    const p=local(e);
    pointers.current.set(e.pointerId,p);
    const nodeEl = el.closest<HTMLElement>('[data-node]');
    const id=nodeEl?.dataset.node;
    const item = board.nodes.find(n=>n.id===id);
    const edge = el.closest<SVGElement>('[data-edge]')?.dataset.edge;
    if (pointers.current.size >= 2) {
      const [a,b]=Array.from(pointers.current.values());
      viewport.current!.setPointerCapture(e.pointerId);
      active.current={type:'pinch',start:mid(a,b),view:camera.current,distance:Math.max(1,distance(a,b))};
      setMoving(null);setWire(null);return;
    }
    if (e.button===1 || tool==='hand' || space || (!item && !edge)) {
      if (linkSource && !item && !edge) startLink('');
      viewport.current!.setPointerCapture(e.pointerId);
      active.current={type:'pan',view:camera.current,start:p,pointer:e.pointerId};
      return;
    }
    if (edge) {select(edge);return;}
    if (!item || !nodeEl) return;
    nodeEl.setPointerCapture(e.pointerId);
    if (tool==='connect' || el.closest('.port')) {
      active.current={type:'wire',from:item.id,start:p,pointer:e.pointerId};
    } else active.current={type:'drag',start:p,node:item,pointer:e.pointerId};
  }
  function hit(e:ReactPointer) {
    const p = worldPoint(local(e),camera.current);
    const target = board.nodes.find(n => p.x >= n.x-5 && p.x <= n.x+WIDTH+5 && p.y >= n.y-5 && p.y <= n.y+HEIGHT+5);
    return {end:p,target:target?.id ?? ''};
  }
  function dragTo(g:Extract<Gesture,{type:'drag'}>,p:Point) {
    return {id:g.node.id,x:clampCoordinate(g.node.x+(p.x-g.start.x)/camera.current.scale),
      y:clampCoordinate(g.node.y+(p.y-g.start.y)/camera.current.scale)};
  }
  function onMove(e:ReactPointer) {
    const g=active.current;
    if (!g || !pointers.current.has(e.pointerId)) return;
    const p=local(e);
    pointers.current.set(e.pointerId,p);
    if (g.type==='pinch') {
      if (pointers.current.size < 2) return;
      const [a,b]=Array.from(pointers.current.values()), xy=mid(a,b);
      const v=zoom(g.view,g.start,distance(a,b)/g.distance);
      apply({...v,x:v.x+xy.x-g.start.x,y:v.y+xy.y-g.start.y});
    } else if (g.pointer===e.pointerId) {
      if (g.type==='pan') apply({...g.view,x:g.view.x+p.x-g.start.x,y:g.view.y+p.y-g.start.y});
      if (g.type==='drag' && distance(g.start,p)>3) setMoving(dragTo(g,p));
      if (g.type==='wire') setWire({from:g.from,...hit(e)});
    }
  }
  function end(e:ReactPointer) {
    pointers.current.delete(e.pointerId);
    const g=active.current;
    if (!g || (g.type!=='pinch' && g.pointer!==e.pointerId)) return;
    active.current=null;
    setMoving(null);setWire(null);
    const p=local(e);
    if (g.type==='drag') {
      if (distance(g.start,p)>3) move(g.node.id,dragTo(g,p));
      else select(g.node.id);
    }
    if (g.type==='wire') {
      const {target}=hit(e);
      if (target && target!==g.from) connect(g.from,target);
      else if (linkSource && g.from !== linkSource) connect(linkSource,g.from);
      else startLink(linkSource===g.from ? '' : g.from);
    }
  }

  const cards = board.nodes.map(n=> moving?.id===n.id ? {...n, ...moving} : n);
  const index = new Map(cards.map(n=>[n.id,n]));
  const dotStep = Math.max(11,22*view.scale);
  const pan=space || tool==='hand';
  return <div className={'graph '+(pan?'panning':tool)} ref={viewport}
      style={{backgroundPosition:`${view.x}px ${view.y}px`,backgroundSize:`${dotStep}px ${dotStep}px`}}
      onPointerDown={start} onPointerMove={onMove} onPointerUp={end} onPointerCancel={cancel}
      aria-label="可编辑的编曲架构画布">
    <div className="world" style={{transform:`translate(${view.x}px, ${view.y}px) scale(${view.scale})`}}>
      <svg className="connections" width="1" height="1" overflow="visible">
        <defs>{['normal','active','manual'].map(name=><marker key={name} id={'arrow-'+name} markerWidth="8" markerHeight="8"
          refX="6" refY="4" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0 0 L7 4 L0 8 Z" className={'arrow '+name}/>
        </marker>)}</defs>
        {stageFrames(cards).map(f=><g key={f.id} transform={`translate(${f.x} ${f.y})`} pointerEvents="none">
          <rect width={f.width} height={f.height} rx={20} fill={f.tint} fillOpacity=".88" stroke={f.line} strokeWidth={1.3}/>
          <rect x={f.titleX} y="11" width="39" height="22" rx="6" fill={f.ink}/>
          <text x={f.titleX+19.5} y="26.5" fill="white" textAnchor="middle" fontSize="13" fontWeight="650">{f.id}</text>
          <text x={f.titleX+47} y="28" fill={f.ink} fontSize="16" fontWeight="680">{f.name}</text>
          <text x={f.titleX+168} y="27" fill={f.ink} fontSize="14" fontWeight="500">{f.caption}</text>
        </g>)}
        {board.edges.map(edge=>{
          const a=index.get(edge.from)!, b=index.get(edge.to)!;
          const {path,mid}=connection(a,b,cards);
          const chosen=selected === edge.id;
          const color = chosen || selected===a.id || selected===b.id ? 'active' : edge.dashed ? 'manual' : 'normal';
          const label=edge.label.length>16 ? edge.label.slice(0,15)+'…' : edge.label;
          const spine=handoffs.some(h=>h.from===edge.from&&h.to===edge.to);
          return <g key={edge.id} data-edge={edge.id} className={'link '+color+(chosen?' chosen':'')+(spine?' boundary-wire':'')}>
            <title>{edge.label || a.title+' → '+b.title}</title>
            <path d={path} fill="none" stroke="transparent" strokeWidth="15" pointerEvents="stroke"/>
            <path d={path} className="line" fill="none" strokeDasharray={edge.dashed ? '6 5':undefined} markerEnd={`url(#arrow-${color})`}/>
            {label && <text x={mid.x} y={mid.y+4} textAnchor="middle">{label}</text>}
          </g>;
        })}
        {wire && index.has(wire.from) && <path d={previewConnection(index.get(wire.from)!,wire.end)}
          className="draft-line" strokeDasharray="6 4" fill="none" pointerEvents="none"/>}
      </svg>
      {cards.map(node=>{
        const active = node.id===selected || node.id===moving?.id;
        const target = linkSource===node.id || wire?.target===node.id;
        const value=trace.facts[node.id]?.value || node.note || node.description || '双击编辑节点';
        const stage=stages.find(s=>s.id===node.layer&&s.ids[0]===node.id);
        return <div role="button" tabIndex={0} key={node.id} data-node={node.id} data-kind={node.kind}
          aria-label={node.title+'，'+value} aria-pressed={active}
          className={'flow-card'+(active?' selected':'')+(target?' target':'')+(moving?.id===node.id?' dragged':'')+(stage?' layer-card':'')}
          style={{left:node.x,top:node.y,width:WIDTH,height:HEIGHT,background:stage?.ink}}
          onDoubleClick={()=>{if(tool==='select') edit(node.id);}}
          onKeyDown={e=>{if(e.key==='Enter') {e.preventDefault();
            if(tool==='connect') linkSource ? connect(linkSource,node.id) : startLink(node.id);
            else select(node.id);}}}>
          <Glyph node={node}/>
          <span className="card-text"><b>{node.title || '未命名节点'}</b><span>{value}</span></span>
          <StatusMark node={node}/>
          <span className="port" title="拖向另一节点建立连线"><Plus size={12}/></span>
        </div>;
      })}
    </div>
    <div className="zoom-controls island" data-hud="">
      <button aria-label="缩小" title="缩小" onClick={()=>zoomBy(1/1.2)}><Minus/></button>
      <button className="zoom-text" onClick={()=>zoomBy(1/view.scale)} title="回到 100%">{Math.round(view.scale*100)}%</button>
      <button aria-label="放大" title="放大" onClick={()=>zoomBy(1.2)}><Plus/></button>
      <i/>
      <button aria-label="适应画布" title="适应画布 (F)" onClick={fitAll}><Maximize/></button>
    </div>
    {children}
  </div>;
}

