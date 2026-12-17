import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowUpRight, AudioLines, Check, ChevronDown, CircleHelp, CloudCheck, CloudOff,
  Download, FileJson, FileText, Hand, ImageDown, MoveUpRight, MousePointer2, PanelRightOpen,
  Plus, Redo2, RotateCcw, Save, Shuffle, StickyNote, Undo2, Upload, X,
} from 'lucide-react';
import { DEFAULT_SEED, readSeed, selectSong, workbenchUrlFor, type Conditions } from '../workbenchSeed';
import { baseline } from './baseline';
import { Graph, type GraphHandle, type Tool } from './Graph';
import { Inspector } from './Inspector';
import { canLink, limits, parseBoard, placeNode, removeItem, uniqueId, type AuditNode, type Board, type Edge } from './model';
import { traceSeed, type Trace } from './trace';
import { exportMarkdown, exportSvg } from './export';
import { useBoardStorage } from './useBoardStorage';

const isNarrow=()=>matchMedia('(max-width: 960px)').matches;
const initialSample=new URLSearchParams(location.search).has('seed') ? sampleOf(location.search) : '';
const example='seed='+DEFAULT_SEED;
const samples=[
  [example,'Jazz · 回旋'],['seed=345571','钢琴曲 · 歌唱独奏'],
  ['seed=28','Jazz · 12 小节大调蓝调'],['seed=75','Jazz · 12 小节小调蓝调'],
  ['seed=6','Lo-Fi · 无 B 段'],['seed=1','Pop · 抒情'],['seed=12','R&B · 半速'],
];
function sampleOf(search: string) {
  return 'seed='+readSeed(search);
}

function saveFile(name:string, text:string, type:string) {
  const url=URL.createObjectURL(new Blob([text],{type}));
  const link=document.createElement('a');
  link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}

function SeedPicker({trace,sample,pick}:{trace:Trace;sample:string;pick:(v:string)=>void}) {
  const [value,setValue]=useState(String(trace.seed));
  const [error,setError]=useState(false);
  function submit() {
    const num=Number(value);
    if(!/^[0-9]{1,10}$/.test(value) || num<1 || num>0xffffffff) { setError(true);return; }
    pick('seed='+num);
  }
  return <div className="popup seed-popup">
    <b>按 Seed 重算</b>
    <form onSubmit={e=>{e.preventDefault();submit();}}>
      <input autoFocus inputMode="numeric" aria-label="输入 Seed" value={value} onFocus={e=>e.target.select()} onChange={e=>{setValue(e.target.value);setError(false);}}/>
      <button className="primary" type="submit">应用</button>
    </form>
    {error && <small className="warn">输入 1 至 4294967295 的整数</small>}
    <small>载入编号会清空筛选条件，保留画布与批注。</small>
    <hr/>
    {samples.map(([q,name])=><button key={q} className="menu-action" onClick={()=>pick(q)}>
      <code>#{new URLSearchParams(q).get('seed')}</code>{name}{sample===q && <Check/>}
    </button>)}
  </div>;
}

function Guide({close}:{close:()=>void}) {
  return <div className="veil" onClick={close}>
    <section role="dialog" aria-label="画布操作帮助" className="guide" onClick={e=>e.stopPropagation()}>
      <h2>画布操作<button className="icon" aria-label="关闭帮助" onClick={close}><X/></button></h2>
      <dl>{[
        ['移动与编辑','拖动卡片，双击修改。点选连线可调整方向、文字和起止节点。'],
        ['建立连线','拖动卡片右侧的加号，或切换到连线工具并依次点选两个节点。'],
        ['查看全图','拖动空白处平移。鼠标滚轮缩放，触控板双指平移，捏合缩放。按 F 适应画布。'],
        ['审计与共享','审计清单可定位节点。修改自动写入本机项目的 .architecture/board.json，可在对话中让我读取。'],
        ['撤销与恢复','⌘ / Ctrl + Z 撤销，按住 Shift 重做。Delete 删除选中项，Esc 取消操作。'],
        ['用户条件','更改、解除或清空 L1a 条件时立即重抽。点「只读结果」核对其余各项的抽值与实奏。'],
        ['逐层下发','点左侧深色卡片或层间箭头，查看本层继承与新增的内容。L1a 与 L1b 同属 L1。'],
        ['模块归属','双击节点调整所属模块。分组边框会随节点移动。工作台实算和四层数据对照独立于画布编辑。'],
        ['连接审计','点选连接标记或离调器，逐段核对连接位置、下段首和弦和当前引擎的处理。'],
        ['范围','画布展示目标设计，实算值始终取自当前代码。'],
      ].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  </div>;
}

type Menu='seed'|'export'|'help'|'';
export default function Editor() {
  const [board,setBoard]=useState<Board>(baseline);
  const [sample,setSample]=useState(initialSample || example);
  const [conditions,setConditions]=useState<Conditions>({});
  const [selected,setSelected]=useState('seed');
  const [panel,setPanel]=useState(!isNarrow());
  const [tab,setTab]=useState<'detail'|'list'>('detail');
  const [editing,setEditing]=useState(false);
  const [tool,setTool]=useState<Tool>('select');
  const [linkSource,setLinkSource]=useState('');
  const [menu,setMenu]=useState<Menu>('');
  const [message,setMessage]=useState('');
  const past=useRef<Board[]>([]), future=useRef<Board[]>([]);
  const lastEdit=useRef({key:'',at:0});
  const handle=useRef<GraphHandle>(null);
  const input=useRef<HTMLInputElement>(null);
  const toastTimer=useRef<number | undefined>(undefined);
  const trace=useMemo(()=>traceSeed(readSeed(sample)),[sample]);
  function notify(text: string) {
    window.clearTimeout(toastTimer.current);setMessage(text);
    toastTimer.current=window.setTimeout(()=>setMessage(''),2700);
  }
  const storage=useBoardStorage({board,onLoad:b=>{
    setBoard(b);setSample(initialSample || sampleOf(b.sample || example));
    setConditions({});
    past.current=[];future.current=[];lastEdit.current.key='';
    setSelected(b.nodes.find(n=>n.id==='seed')?.id || b.nodes[0]?.id || '');
    setEditing(false);resetTool();
    requestAnimationFrame(()=>handle.current?.fit());
  }});
  function resetTool(next:Tool='select') { setTool(next);setLinkSource(''); }
  function select(id:string,edit=false) {
    setSelected(id);setPanel(true);setTab('detail');setEditing(edit);
  }
  function focus(id:string) {
    const n=board.nodes.find(n=>n.id===id);if(!n) return;
    select(id);handle.current?.focus(n);
  }
  function commit(next:Board,group?:string) {
    if (!storage.loaded) return;
    const now=Date.now();
    if(!group || lastEdit.current.key!==group || now-lastEdit.current.at>800) {
      past.current=[...past.current.slice(-79),board];
    }
    lastEdit.current={key:group||'',at:now};future.current=[];
    setBoard({...next,sample});
  }
  function undo(redo=false) {
    const take=redo?future:past, give=redo?past:future;
    const previous=take.current.pop();if (!previous) return;
    give.current.push(board);lastEdit.current.key='';
    setBoard({...previous,sample});
    if (![...previous.nodes,...previous.edges].some(n=>n.id===selected)) setSelected(previous.nodes[0]?.id||'');
    resetTool();setEditing(false);
  }
  function changeNode(id:string,patch:Partial<AuditNode>,group?:string) {
    commit({...board,nodes:board.nodes.map(n=>n.id===id?{...n,...patch}:n)},group?id+'/'+group:undefined);
  }
  function changeEdge(patch:Partial<Edge>,group?:string) {
    commit({...board,edges:board.edges.map(e=>e.id===selected?{...e,...patch}:e)},group?selected+'/'+group:undefined);
  }
  function add(kind:'rule'|'note',copy=false) {
    if(board.nodes.length>=limits.nodes) return notify('画布已达 150 个节点');
    const src=copy ? board.nodes.find(n=>n.id===selected) : null;
    const note=kind==='note';
    const to=placeNode(board,src ? {x:src.x+30,y:src.y+100} : handle.current!.centre());
    const n: AuditNode={
      kind, title:note?'新批注':'新节点',description:'',source:'',note:'',status:note?'review':'open',
      ...src, ...to, id:uniqueId(),
    };
    if (src) n.title=(src.title+' 副本').slice(0,limits.title);
    commit({...board,nodes:[...board.nodes,n]});
    resetTool();select(n.id,!note);
    handle.current?.focus(n);
    if(note) requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>('.note-label textarea')?.focus());
  }
  function remove() {
    if(!selected) return;
    const next=removeItem(board,selected);
    commit(next);resetTool();setEditing(false);
    setSelected(next.nodes[0]?.id || '');notify('已删除，可撤销');
  }
  function connect(from:string,to:string) {
    if(!canLink(board,from,to)) {
      notify(from===to?'请选择另一个节点':'已有相同连线或数量已达上限');return;
    }
    const edge={id:uniqueId(),from,to,dashed:false,label:''};
    commit({...board,edges:[...board.edges,edge]});resetTool();select(edge.id);
  }
  function startLink(id:string) {
    setTool('connect');setLinkSource(id);
    if (id) setSelected(id);
    if(isNarrow()) setPanel(false);
  }
  function pick(query:string, filters:Conditions={}) {
    const value=sampleOf(query);
    setConditions(filters);
    setSample(value);setMenu('');
    window.history.replaceState(null,'','?'+value);
    // Save an explicitly picked sample as audit context without putting it
    // into the drawing's undo history. Opening a link alone never writes.
    setBoard(current=>({...current,sample:value}));
  }
  function applyConditions(filters:Conditions) {
    const next=selectSong(trace.seed,filters);
    if (next===null) return notify('未找到新的匹配编号，已保留当前曲目和条件。');
    pick('seed='+next.seed,next.constraints);
  }
  function reroll() { applyConditions(conditions); }
  function fitNext() {
    resetTool(); setEditing(false);
    requestAnimationFrame(()=>handle.current?.fit());
  }
  function reset() {
    setMenu('');
    if (!confirm('恢复初始架构和审计批注？本次操作可以撤销。')) return;
    commit(baseline);setSelected('seed');fitNext();
  }
  function save() {
    if (storage.state==='conflict') {
      if(confirm('载入仓库版本会丢弃当前浏览器的修改。请先导出 JSON 备份。继续载入？')) storage.reload();
    } else if (board.sample!==sample) {
      // Submit the current sample even if no diagram edit has happened.
      setBoard({...board,sample});
      requestAnimationFrame(()=>storage.save());
    } else storage.save();
  }
  async function upload(e:ChangeEvent<HTMLInputElement>) {
    const file=e.target.files?.[0];e.target.value='';
    if(!file) return;
    try {
      if(file.size>4*1024*1024) throw new Error();
      const next=parseBoard(JSON.parse(await file.text()));
      if(!confirm('导入 '+next.nodes.length+' 个节点和 '+next.edges.length+' 条连线，替换当前图？可撤销。')) return;
      commit(next);setSelected(next.nodes[0]?.id||'');fitNext();
      if(next.sample) {
        const incoming=sampleOf(next.sample);
        pick(incoming);setBoard({...next,sample:incoming});
      }
      notify('架构图已导入');
    } catch { notify('无法读取文件，请使用本页导出的架构图 JSON'); }
  }
  function download(format:'json'|'md'|'svg') {
    const name='Harmonic-Atelier-'+trace.seed+'.'+format;
    if(format==='json') saveFile(name,JSON.stringify({...board,sample},null,2),'application/json');
    else if(format==='svg') saveFile(name,exportSvg(board,trace),'image/svg+xml;charset=utf-8');
    else saveFile(name,exportMarkdown(board,trace),'text/markdown;charset=utf-8');
    setMenu('');
  }
  useEffect(()=>{
    const keydown=(e:KeyboardEvent)=>{
      const mod=e.metaKey||e.ctrlKey, k=e.key.toLowerCase();
      if (k==='escape') {setMenu('');resetTool();setEditing(false);return;}
      if (mod && k==='s') {e.preventDefault();save();return;}
      if (menu==='help'||!storage.loaded || (e.target instanceof HTMLElement && e.target.closest('input,textarea,select'))) return;
      if(mod && (k==='z'||k==='y')) {e.preventDefault();undo(k==='y'||e.shiftKey);return;}
      if (mod||e.altKey) return;
      if (k==='delete'||k==='backspace') {e.preventDefault();remove();}
      if (k==='v') resetTool();
      if (k==='h') resetTool('hand');
      if (k==='c') resetTool('connect');
      if (k==='f') handle.current?.fit();
      if (k==='='||k==='+') handle.current?.zoom(1.2);
      if (k==='-') handle.current?.zoom(1/1.2);
    };
    const outside=(e:PointerEvent)=>{
      if(menu!=='help' && e.target instanceof Element && !e.target.closest('.menu-anchor')) setMenu('');
    };
    window.addEventListener('keydown',keydown);window.addEventListener('pointerdown',outside);
    return ()=>{window.removeEventListener('keydown',keydown);window.removeEventListener('pointerdown',outside);};
  });
  const issue=storage.state==='local'||storage.state==='error'||storage.state==='conflict';
  const toolbar = [
    ['select','选择与拖动 (V)',MousePointer2],['hand','平移画布 (H)',Hand],['connect','建立连线 (C)',MoveUpRight],
    ['new','添加节点',Plus],['note','添加批注',StickyNote],
  ] as const;
  return <main className="editor">
    <header className="appbar">
      <a className="brand" href={workbenchUrlFor(trace.seed)} target="_blank" rel="noopener" title="打开试听工作台">
        <span className="logo"><AudioLines size={23}/></span><span>Harmonic Atelier</span>
      </a>
      <span className="slash">/</span>
      <h1>编曲架构审计<span className="design-tag desktop-only">目标设计</span></h1>
      <div className="saved" title={storage.message} role="status">{issue?<CloudOff/>:<CloudCheck/>}<span>{storage.message}</span></div>
      <div className="bar-actions">
        <button className="icon" aria-label="撤销" title="撤销 (⌘ Z)" disabled={!past.current.length} onClick={()=>undo()}><Undo2/></button>
        <button className="icon" aria-label="重做" title="重做 (⌘ ⇧ Z)" disabled={!future.current.length} onClick={()=>undo(true)}><Redo2/></button>
        <i/>
        <div className="menu-anchor">
          <button className="flat download" aria-label="导出或导入" aria-expanded={menu==='export'} onClick={()=>setMenu(menu==='export'?'':'export')}>
            <Download/><span>导出</span><ChevronDown size={14}/>
          </button>
          {menu==='export'&&<div className="popup export-menu">
            <button className="menu-action" onClick={()=>download('svg')}><ImageDown/>导出架构图 SVG</button>
            <button className="menu-action" onClick={()=>download('md')}><FileText/>导出审计报告 Markdown</button>
            <button className="menu-action" onClick={()=>download('json')}><FileJson/>导出可编辑 JSON</button>
            <hr/>
            <button className="menu-action" onClick={()=>{setMenu('');input.current?.click();}}><Upload/>导入架构图</button>
            <button className="menu-action" onClick={reset}><RotateCcw/>恢复初始架构</button>
          </div>}
          <input type="file" ref={input} hidden accept="application/json,.json" onChange={upload}/>
        </div>
        <button className="primary save" disabled={!storage.loaded||storage.state==='saving'} title="保存到本地项目 (⌘ S)" onClick={save}>
          <Save/>{storage.state==='conflict'?'重新载入':'保存'}<span>{storage.state==='conflict'?'':'到仓库'}</span>
        </button>
      </div>
    </header>
    {issue && <div className="notice" role="alert">{storage.message}</div>}
    <div className="body" inert={!storage.loaded}>
      <Graph board={board} selected={selected} trace={trace} tool={tool} linkSource={linkSource} handle={handle}
        select={select} edit={id=>select(id,true)} startLink={startLink} connect={connect}
        move={(id,p)=>{changeNode(id,{x:p.x,y:p.y});setSelected(id);setEditing(false);setTab('detail');}}>
        <div className="context" data-hud="">
          <div className="island">
            <div className="menu-anchor">
              <button className="current-seed" onClick={()=>setMenu(menu==='seed'?'':'seed')} aria-expanded={menu==='seed'}>
                Seed <b>#{trace.seed}</b><ChevronDown size={15}/>
              </button>
              {menu==='seed' && <SeedPicker trace={trace} sample={sample} pick={pick}/>}
            </div>
            <i/><button title="按当前条件重抽" aria-label="按当前条件重抽" onClick={reroll}>
              <Shuffle/>{Object.keys(conditions).length>0 && <small>{Object.keys(conditions).length}</small>}
            </button>
          </div>
          <span className="summary">{trace.style}<em/> {trace.key}<em/> {trace.bpm} BPM <em/>{trace.facts.complexity.value}<em/>{trace.totalBars} 小节</span>
        </div>
        <div className="graph-actions" data-hud="">
          <a href={workbenchUrlFor(trace.seed)} target="_blank" rel="noopener">试听工作台<ArrowUpRight size={15}/></a>
          {!panel&&<button title="打开审计面板" aria-label="打开审计面板" className="icon" onClick={()=>setPanel(true)}><PanelRightOpen/></button>}
        </div>
        <div className="tools island" data-hud="">
          {toolbar.map(([id,name,Icon])=><button key={id} title={name} aria-label={name} aria-pressed={tool===id}
            onClick={()=>id==='new'?add('rule'):id==='note'?add('note'):resetTool(id)}><Icon/></button>)}
        </div>
        <div className="legend" data-hud="">
          <span><i/>抽池</span><span><i/>规则</span><span><i/>用户可选</span>
          <button className="icon" title="画布操作帮助" aria-label="画布操作帮助" onClick={()=>setMenu('help')}><CircleHelp/></button>
        </div>
        {(message || tool==='connect')&&<span role="status" className="toast">{message || (linkSource?'选择终点 · Esc 取消':'依次选择起点和终点')}</span>}
      </Graph>
      {panel && <>
        <button aria-label="关闭详情" className="scrim mobile-only" onClick={()=>setPanel(false)}/>
        <Inspector {...{board,trace,selected,editing,tab,setTab,setEditing,changeEdge,focus,remove,conditions,reroll}}
          setConditions={applyConditions}
          change={(patch,g)=>changeNode(selected,patch,g)} close={()=>setPanel(false)} duplicate={()=>add('rule',true)} link={()=>startLink(selected)}/>
      </>}
    </div>
    {menu==='help' && <Guide close={()=>setMenu('')}/>}
  </main>;
}

