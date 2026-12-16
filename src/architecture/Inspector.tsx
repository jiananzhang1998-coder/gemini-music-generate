import { useMemo, useState } from 'react';
import {
  ArrowDown, ArrowRight, Check, ChevronRight, ClipboardCheck, CodeXml, Copy, CornerDownRight,
  ListChecks, MessageSquareText, PanelRightClose, Pencil, Search, Trash2, Unplug, X,
} from 'lucide-react';
import { canLink, kinds, limits, statuses, type AuditNode, type Board, type Edge, type Status } from './model';
import { handoffs, kindNames, stages, statusNames } from './baseline';
import { grooves, probeConditions, styles, type Trace } from './trace';
import { GROOVE_STYLE_META } from '../engine/corpus100';
import { withCondition, type Conditions } from '../workbenchSeed';
import { KEY_OPTIONS } from '../engine/harmonyEngine';
import { STYLES } from '../engine/sectionArrangement';
import { Glyph, StatusMark } from './visual';

type Props = {
  board: Board; trace: Trace; selected: string; tab: 'detail'|'list'; editing:boolean;
  setTab:(t:'detail'|'list')=>void; setEditing:(v:boolean)=>void; close:()=>void;
  change:(fields:Partial<AuditNode>,group?:string)=>void; changeEdge:(fields:Partial<Edge>,group?:string)=>void;
  focus:(id:string)=>void; remove:()=>void; duplicate:()=>void; link:()=>void;
  conditions:Conditions; setConditions:(next:Conditions)=>void; reroll:()=>void;
};

function SeedProbe({trace,conditions:c,setConditions:set,reroll}: Pick<Props,'trace'|'conditions'|'setConditions'|'reroll'>) {
  const {combinations,match,reason}=useMemo(()=>probeConditions(trace.seed,c),[trace.seed,c]);
  const pair=GROOVE_STYLE_META[c.style ?? trace.styleId].grooves;
  function choose<K extends keyof Conditions>(key: K, value: Conditions[K]) {
    set(withCondition(c,key,value));
  }
  return <section className="section probe">
    <div className="section-heading">改动即重抽<span>{combinations} 种组合</span>
      <button disabled={!Object.keys(c).length} onClick={()=>set({})}>清空条件</button>
    </div>
    <div className="condition-grid">
      <label>调性<select value={c.songMinor===undefined?'':String(c.songMinor)}
        onChange={({target:{value}})=>choose('songMinor',value===''?undefined:value==='true')}>
        <option value="">随 Seed</option><option value="false">大调</option><option value="true">小调</option>
      </select></label>
      <label>调号 · 主音<select value={c.keyRootPc??''}
        onChange={({target:{value}})=>choose('keyRootPc',value===''?undefined:Number(value))}>
        <option value="">随 Seed</option>
        {KEY_OPTIONS.map(k=><option key={k.pc} value={k.pc}>{k.name}</option>)}
      </select></label>
      <label>风格<select value={c.style??''} onChange={e=>choose('style',STYLES.find(s=>s===e.target.value))}>
        <option value="">随 Seed</option>
        {STYLES.map(s=><option key={s} value={s}>{styles[s]}</option>)}
      </select></label>
      <label>律动<select value={c.groove??''} onChange={e=>choose('groove',pair.find(g=>g===e.target.value))}>
        <option value="">随 Seed</option>
        {pair.map(g=><option key={g} value={g}>{grooves[g]}</option>)}
      </select></label>
      <label>复杂度<select value={c.textureComplexity??''}
        onChange={e=>choose('textureComplexity',(e.target.value||undefined) as Conditions['textureComplexity'])}>
        <option value="">随 Seed</option><option value="simple">简洁</option><option value="complex">复杂</option>
      </select></label>
      <button className="primary" disabled={!match} onClick={reroll}>
        {match?'重抽 #'+match:'暂无匹配'}
      </button>
    </div>
    {reason && <p role="status" className="seed-status">{reason}</p>}
  </section>;
}

function ReviewList({board,focus}: Pick<Props,'board'|'focus'>) {
  const [filter,setFilter] = useState<Status|'all'>('all');
  const [query,setQuery] = useState('');
  const count = (s:Status|'all')=>board.nodes.filter(n=>s==='all'||n.status===s).length;
  const order = ['review','open','done'];
  const nodes = board.nodes.filter(n=>(filter==='all'||n.status===filter) &&
    [n.title,n.source,n.description,n.note].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status));
  return <div className="review-list">
    <label className="search"><Search size={16}/><input aria-label="搜索节点" placeholder="搜索节点、代码和批注" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <div className="filters">
      {(['all','review','open','done'] as const).map(s=><button key={s} aria-pressed={filter===s} onClick={()=>setFilter(s)}>
        {s==='all'?'全部':statusNames[s]} {count(s)}</button>)}
    </div>
    {nodes.map(n=><button key={n.id} data-kind={n.kind} className="item" onClick={()=>focus(n.id)}>
      <Glyph node={n}/><span><b>{n.title || '未命名节点'} <StatusMark node={n}/></b>
        <small>{n.note || n.description || statusNames[n.status]}</small></span><ChevronRight size={15}/>
    </button>)}
    {!nodes.length && <p className="empty">没有匹配的节点</p>}
  </div>;
}

function EdgeEditor({edge,board,changeEdge,remove}: Pick<Props,'board'|'changeEdge'|'remove'> & {edge:Edge}) {
  const {from,to}=edge;
  return <div className="section edge-editor">
    <h2><Unplug size={19}/>编辑连线</h2>
    {(['from','to'] as const).map(k=><label key={k}>{k==='from'?'起点':'终点'}
      <select value={edge[k]} onChange={e=>changeEdge({[k]:e.target.value})}>
      {board.nodes.map(n=><option key={n.id} value={n.id}
        disabled={!canLink(board,k==='from'?n.id:from,k==='to'?n.id:to,edge.id)}>{n.title}</option>)}</select>
    </label>)}
    <button className="flat" disabled={!canLink(board,to,from,edge.id)} onClick={()=>changeEdge({from:to,to:from})}>反转方向</button>
    <label>连线文字<input value={edge.label} maxLength={limits.label} placeholder="例如，按大小调筛选" onChange={e=>changeEdge({label:e.target.value},'label')}/></label>
    <label>线型<select value={edge.dashed?'dash':'solid'} onChange={e=>changeEdge({dashed:e.target.value==='dash'})}>
      <option value="solid">实线</option><option value="dash">虚线</option></select></label>
    <button className="flat danger" onClick={remove}><Trash2/>删除连线</button>
  </div>;
}

function NodeEdit({node,change}: Pick<Props,'change'> & {node:AuditNode}) {
  return <div className="node-edit">
    <label>节点名称<input autoFocus onFocus={e=>e.target.select()} placeholder="未命名节点" maxLength={limits.title}
      value={node.title} onChange={e=>change({title:e.target.value},'title')}/></label>
    <label>类型<select value={node.kind} onChange={e=>change({kind:e.target.value as AuditNode['kind']})}>
      {kinds.map(k=><option key={k} value={k}>{kindNames[k]}</option>)}</select></label>
    <label>所属模块<select value={node.layer ?? ''} onChange={e=>change({layer:(e.target.value || undefined) as AuditNode['layer']})}>
      <option value="">独立节点</option>
      {stages.map(s=><option key={s.id} value={s.id}>{s.id} · {s.name}</option>)}</select></label>
    <label>规则说明<textarea rows={4} value={node.description} maxLength={limits.description}
      onChange={e=>change({description:e.target.value},'description')}/></label>
    <label>代码位置<input value={node.source} maxLength={limits.source} placeholder="文件或函数名" onChange={e=>change({source:e.target.value},'source')}/></label>
  </div>;
}

function FormWeights({trace}:{trace:Trace}) {
  return <div className="weights">
    <div className="section-heading">曲式抽取权重<span>{trace.style}</span></div>
    {trace.forms.map(f=><div className={f.selected?'weight selected':'weight'} key={f.name}>
      <span>{f.name}{f.selected && <Check size={14}/>}</span>
      <div><i style={{width:f.weight+'%'}}/></div><b>{f.weight}%</b>
    </div>)}
  </div>;
}

function BoundaryComparison({trace}: {trace:Trace}) {
  return <section className="section junctions">
    <div className="section-heading">段落连接对照<span className="mini-seed">#{trace.seed}</span></div>
    <p>目标设计由 M3 读取标记。现有引擎用 Step 3 处理跨段连接，M3 处理段内经过。</p>
    <div className="junction-head"><span>段末与目标段</span><span>实算和弦与处理</span></div>
    {trace.boundaries.map(b=><div key={b.bar} className="junction">
      <div><b>{b.from} → {b.to}</b><small>第 {b.bar} 小节 · {b.seam}</small></div>
      <div><b>{b.connectors.length ? b.connectors.join(' · ') : b.lastChord} → {b.target}</b>
        <small className={b.connectors.length?'changed':''}>{b.connectors.length ? 'Step 3 · '+b.connectors.length+' 槽' : '自然衔接'}</small></div>
    </div>)}
    <div className="junction end"><span>第 {trace.totalBars} 小节 · 终止</span><span>无下一段</span></div>
  </section>;
}

function Delivery({trace,layer,expanded=false}: {trace:Trace;layer:NonNullable<AuditNode['layer']>;expanded?:boolean}) {
  const {received,sent}=trace.handoffs[layer];
  const next=handoffs.find(h=>h.source===layer)?.target;
  return <section className="section delivery">
    <div className="section-heading">{next?layer+' → '+next+' · 下发内容':'L4 · 最终结果'}<span className="mini-seed">#{trace.seed}</span></div>
    <p>目标设计 · 按当前样本汇总{next?'':'，MIDI 仅导出演奏事件'}</p>
    {sent.map(group=>{
      const stage=stages.find(s=>s.id===group.id)!;
      const carried=received.includes(group);
      return <details key={group.id} open={expanded||group.id==='L1a'}>
        <summary style={{color:stage.ink}}><ChevronRight size={15}/>{stage.id} · {group.name}
          <span>{carried?'继承':layer==='L1a'?'输入':'本层新增'}</span>
        </summary>
        <dl>{group.rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </details>;
    })}
  </section>;
}

function Detail({node,board,trace,change,editing,setEditing,focus,remove,duplicate,link,conditions,setConditions,reroll}:Props & {node:AuditNode}) {
  const fact=trace.facts[node.id];
  const stage=stages.find(s=>s.id===node.layer);
  const primary=stage?.ids[0]===node.id;
  const links=board.edges.filter(e=>e.from===node.id || e.to===node.id);
  return <div data-kind={node.kind}>
    <section className="section identity">
      {stage && <div className="layer-name" style={{color:stage.ink}}>{stage.id} · {stage.name} / 目标设计</div>}
      <div className="identity-title">
        <Glyph node={node}/>
        <h2>{node.title || '未命名节点'}</h2>
        <span className="tag">{kindNames[node.kind]}</span>
        <button className={'icon edit'+(editing?' active':'')} onClick={()=>setEditing(!editing)} aria-label={editing?'完成编辑':'编辑节点'} title={editing?'完成编辑':'编辑节点'}>
          {editing?<Check/>:<Pencil/>}
        </button>
      </div>
      {editing ? <><NodeEdit node={node} change={change}/><button className="primary finish" onClick={()=>setEditing(false)}>完成编辑</button></>
        : <>
          {node.description && <p className="description">{node.description}</p>}
          {node.source && <div className="source" title={node.source}><CodeXml size={14}/><code>{node.source}</code></div>}
        </>}
    </section>
    {!editing && node.id==='seed' && <SeedProbe {...{trace,conditions,setConditions,reroll}}/>}
    {!editing && stage && primary && <Delivery trace={trace} layer={stage.id} expanded/>}
    {!editing && (node.id==='markers'||node.id==='modulation') && <BoundaryComparison trace={trace}/>}
    {fact && !editing && node.id!=='markers' && node.id!=='arranger' && node.id!=='harmonizer' && <section className="section facts">
      {node.id==='form' && <FormWeights trace={trace}/>}
      <div className="section-heading">引擎实算<span className="mini-seed">#{trace.seed}</span></div>
      <dl>{fact.rows.filter(([key])=>node.id!=='form'||key!=='曲式池').map(([k,v])=>
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>}
    {!editing && stage && !primary && <Delivery trace={trace} layer={stage.id}/>}
    <section className="section review">
      <div className="section-heading">审计状态</div>
      <div className="status-options">{statuses.map(s=>
        <button key={s} data-status={s} aria-pressed={node.status===s} onClick={()=>change({status:s})}><i/>{statusNames[s]}</button>)}</div>
      <label className="note-label"><span><MessageSquareText size={14}/>审计批注</span>
        <textarea rows={3} value={node.note} maxLength={limits.note} onChange={e=>change({note:e.target.value},'note')}
          placeholder="记录疑问、冲突或修改建议…"/></label>
    </section>
    <section className="section relation">
      <div className="section-heading">关联节点<span>{links.length}</span></div>
      {stage && board.nodes.filter(n=>n.layer===node.layer && n.id!==node.id && (primary || n.id===stage.ids[0])).map(n=>
        <button key={n.id} onClick={()=>focus(n.id)}><CornerDownRight/><span>{primary?'本层':'所属层'}</span><b>{n.title}</b><ChevronRight/></button>)}
      {links.map(e=>{
        const input=e.to===node.id;
        const other = board.nodes.find(n=>n.id===(input?e.from:e.to))!;
        return <button key={e.id} title={e.label} onClick={()=>focus(other.id)}>{input?<CornerDownRight/>:<ArrowRight/>}
          <span>{input?'上游':'下游'}</span><b>{other.title || '未命名节点'}</b><ChevronRight/></button>;
      })}
      <button className="add-link" onClick={link}><ArrowDown/>从此节点连线</button>
    </section>
    <div className="actions"><button className="flat" onClick={duplicate}><Copy/>复制节点</button><button className="flat danger" onClick={remove}><Trash2/>删除节点</button></div>
  </div>;
}

export function Inspector(props: Props) {
  const {board,selected,tab,setTab,close}=props;
  const node=board.nodes.find(n=>n.id===selected);
  const edge=board.edges.find(e=>e.id===selected);
  const handoff=edge && handoffs.find(h=>h.from===edge.from&&h.to===edge.to);
  const reviews=board.nodes.filter(n=>n.status==='review').length;
  return <aside className="inspector" aria-label="架构审计面板">
    <div className="tabs">
      <button aria-pressed={tab==='detail'} onClick={()=>setTab('detail')}> {edge?'连线属性':'节点详情'}</button>
      <button aria-pressed={tab==='list'} onClick={()=>setTab('list')}><ListChecks size={16}/>审计清单{reviews>0 && <span>{reviews}</span>}</button>
      <button className="icon" title="收起面板" aria-label="收起面板" onClick={close}><PanelRightClose className="desktop-only"/><X className="mobile-only"/></button>
    </div>
    <div className="panel-body" key={tab==='list'?'list':selected}>
      {tab==='list' ? <ReviewList board={board} focus={props.focus}/> :
        node ? <Detail {...props} node={node}/> : edge ? <>
          {handoff && <Delivery trace={props.trace} layer={handoff.source} expanded/>}
          <EdgeEditor {...props} edge={edge}/></> :
          <div className="empty"><ClipboardCheck/><p>选择一个节点或连线查看详情</p></div>}
    </div>
  </aside>;
}

