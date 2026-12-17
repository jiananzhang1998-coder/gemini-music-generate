import {writeFileSync,readFileSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url)));
const d=read('distribution'), reroll=read('rerolls'),walk=read('walks'), fin=read('final-roots'), paired=read('played-pairs');
const styles={boombap:'Lo-Fi',jazz:'Jazz',rnb:'R&B',pop:'Pop',pianosong:'钢琴曲'};
const forms={cycle_arc:'循环',standard:'标准',jazz_blues:'12 小节蓝调',rondo:'回旋',compact:'紧凑',abcb:'现代四段'};
const roles=['A','B','C'], fmt=x=>x.toLocaleString('en-US'),pct=x=>(100*x).toFixed(2)+'%';
const safe=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const grid=(cols,rs)=>'<div class="scroll"><table><thead><tr>'+cols.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+rs.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const keys=Object.keys(styles).flatMap(k=>[k+'/major',k+'/minor']);
function name(key){
 const [k,m]=key.split('/');
 return styles[k]+(m==='major'?' · 大调':m==='minor'?' · 小调':'');
}
const heat=v=>'<span class="heat" style="--p:'+pct(v)+'">'+pct(v)+'</span>';
function distribution(r){
 if(!r)return '<p>本曲式没有独立 B 段。</p>';
 const v=r.id;
 const rows=Object.entries(v.counts).map(([id,n])=>{
   const t=d.templates[id];
   return '<div class="item"><div class="info"><b>'+safe(t.title)+'</b><code>'+id+'</code><small>'+t.roots+'</small></div><div class="meter"><span>'+pct(n/v.n)+'</span> · '+fmt(n)+' 次<div><i style="width:'+pct(n/v.n)+'"></i></div></div></div>';
 });
 return '<p>在 '+fmt(v.n)+' 次中选出 '+v.unique+' / '+v.eligible+' 套。最高 '+pct(v.max)+'，前三合计 '+pct(v.top3)+'。首四小节最常见根音为 '+r.opening.top+'，占 '+pct(r.opening.max)+'。</p>'+rows.join('')+(v.missing.length?'<p>本组未选中 '+v.missing.join('、')+'</p>':'');
}
function entry(key){
 const g=d.byMode[key];
 const sub=Object.entries(d.byForm).filter(([k])=>k.startsWith(key+'/'));
 return '<details><summary>'+name(key)+'<small>'+fmt(g.n)+' 首</small></summary>'
  +roles.map(role=>'<details class="tier"><summary>'+role+' 段 · '+g.roles[role].id.unique+' 套<small>最高 '+pct(g.roles[role].id.max)+'</small></summary>'+distribution(g.roles[role])+'</details>').join('')
  +'<h3>按曲式拆开看</h3>'+sub.map(([k,v])=>'<details class="tier"><summary>'+forms[k.split('/')[2]]+'<small>'+fmt(v.n)+' 首</small></summary>'+roles.map(r=>'<h3>'+r+' 段</h3>'+distribution(v.roles[r])).join('')+'</details>').join('')+'</details>';
}
const header='五风格和声走向抽取审计';
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${header}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f5ef;color:#203b36;font:15px/1.65 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;font-variant-numeric:tabular-nums}main{max-width:1000px;padding:24px clamp(14px,4vw,48px) 64px;margin:auto}header{border-top:5px solid #1a5d50;padding:18px 0}header b,small,code{font-size:13px;color:#55716a}h1{font-size:clamp(25px,4vw,40px);letter-spacing:-.035em;line-height:1.23;margin:14px 0}h2{font-size:22px;margin:36px 0 8px}h3{font-size:16px;margin:14px 0 6px}p{margin:6px 0 15px}strong{color:#a63e22}.scroll{overflow:auto}table{background:white;border-collapse:collapse;white-space:nowrap;width:100%;font-size:14px}td,th{text-align:right;border-bottom:1px solid #e2e7e3;padding:9px 12px}td:first-child,th:first-child{text-align:left;position:sticky;left:0;background:white;font-weight:600}th,th:first-child{color:white;background:#205548}.heat{display:block;background:linear-gradient(to right,#f9c897 var(--p),#faf6ee var(--p));padding:3px 7px}a{color:#1c5e50;text-underline-offset:4px}nav{display:flex;gap:18px;flex-wrap:wrap}summary{cursor:pointer;font-weight:600;padding:12px 8px}summary small{float:right;font-weight:400}details{padding:0 12px;background:white;border-bottom:1px solid #d8e1da}details[open]{padding-bottom:18px}details[open]>summary{background:#e1efe6}.tier{margin:5px 0}.item{display:grid;grid-template-columns:3fr 2fr;align-items:center;gap:16px;padding:10px 4px;border-bottom:1px dashed #ddd}.info>*{display:block;overflow-wrap:anywhere}.meter{text-align:right;font-size:12px;color:#587168}.meter span{color:#154d41;font-size:15px;font-weight:600}.meter div{background:#eee;height:6px;margin-top:4px}.meter i{display:block;height:100%;background:#19816c}.box{border-left:4px solid #b35c32;padding:14px 18px;background:#fff3e4}footer{margin-top:30px;color:#536a64;font-size:13px} @media(max-width:570px){.item{grid-template-columns:1fr;gap:4px}td,th{padding:8px 6px}body{font-size:14px}details{padding:0 4px}}
</style><main><header><b>HARMONY　/　五风格　·　999,999 个常用种子　·　50,000 对实谱</b><h1>${header}</h1>
<p>99 套模板均有被抽中。最集中的位置是 Pop 和钢琴曲的小调 C 段，以及 Jazz 小调回旋曲的 B 段。工作台连续重抽还会出现种子循环。</p>
<nav><a href="#mix">模板分布</a><a href="#repeat">重抽概率</a><a href="#real">成曲对照</a><a href="#loop">连续循环</a><a href="#list">逐套明细</a></nav></header>
<h2 id="mix">01　每个段落最常抽到哪一套</h2>
<p>下表每格是排名第一的单套模板占比。每首每个角色只计一次，重复的 A2、A3、B2 不会再次增加计数。无独立 B 的循环曲式不计入 B。</p>
${grid(['风格与调式','首数','A 最高','B 最高','C 最高','C 最常见根音开头'],keys.map(k=>{const g=d.byMode[k];return [name(k),fmt(g.n),...roles.map(r=>heat(g.roles[r].id.max)),g.roles.C.opening.top]}))}
<p class="box">Pop 小调 C 段共 5 套，第一名占 <strong>49.35%</strong>。同一套小调叙事桥段也占钢琴曲小调 C 的 <strong>43.68%</strong>。Jazz 小调回旋曲 B 的《秋叶》占 <strong>56.71%</strong>。Jazz 蓝调的 12 小节 B 段每个调式各有一套。</p>
<h2 id="repeat">02　按工作台重抽，下一首会不会相同</h2>
<p>遍历 1 至 999,999，每个当前种子保留自身风格与大小调，调用一次实际重抽。A、B、C 分别比较同角色模板。只有两首都含 B 才参与 B 的比较。整组相同要求全部独立角色模板一致，且 B 的有无一致。三连和五连从当前首开始，分别连续点击两次和四次。</p>
${grid(['固定风格与调式','A 重复','B 重复','C 重复','C 三连','C 五连','整组相同'],keys.map(k=>{const g=reroll.mode.perMode[k],w=walk.mode.byMode[k];return [name(k),...roles.map(r=>heat(g[r].id/g[r].pairs)),pct(w.C3/w.n),pct(w.C5/w.n),pct(g.combo/g.n)]}))}
<h3>只锁风格，允许大小调变化</h3>
${grid(['风格','A 重复','B 重复','C 重复','至少一段相同','整组相同'],Object.keys(styles).map(k=>{const g=reroll.style.perStyle[k];return [name(k),...roles.map(r=>pct(g[r].id/g[r].pairs)),pct(g.any/g.n),pct(g.combo/g.n)]}))}
<h2 id="real">03　经过 M2 → M1 → M3 后还会相同吗</h2>
<p>以 1 至 50,000 为起点，固定风格与大小调重抽一首。每个角色只对比首次出现的段落，按全曲主音归一。开头比较四个小节首拍的根音和和弦性质，整段比较全部和弦的相对根音、低音、性质和拍长。最常见 C 开头的占比按起点歌曲统计，其余各列比较前后两首。</p>
${grid(['风格与调式','C 开头最高占比','A 整段重复','B 整段重复','C 开头重复','C 整段重复'],keys.map(k=>{const g=paired.byMode[k];return [name(k),pct(fin.groups[k+'/C'].chords.top[0].share),...roles.slice(0,2).map(r=>pct(g[r].sameFull/g[r].pairs)),pct(g.C.sameFour/g.C.pairs),pct(g.C.sameFull/g.C.pairs)]}))}
<p>同一首歌内部，50,000 首中有 250 首的不同角色前四个小节首拍根音完全相同。再要求和弦性质一致时为 0 首。此处排除了曲式指定的同一主题复现。</p>
<h2 id="loop">04　连续点击会不会回到旧种子</h2>
<p>对每个起点沿相同条件一直重抽，统计前 N 次点击里已出现相同种子的起点比例，含回到当前首。这里统计编号的重复，与前面的和声相似度分开。</p>
${grid(['锁定条件','5 次内','10 次内','20 次内','50 次内','最终进入两首循环'],[['none','不锁定'],['style','风格'],['mode','风格与大小调'],['full','全部五项']].map(([k,n])=>{const g=walk[k].all;return [n,...[5,10,20,50].map(t=>pct(g['within'+t]/g.n)),pct(g.period2/g.n)]}))}
<p>只锁 Lo-Fi 和大调，从 #719452 重抽到 #439125，再点回 #719452。两首都取相同的 A 和 C 模板。固定 Pop、pop_16th_ballad、小调、主音 1、复杂织体，#512713 与 #37982 互相跳转，A1 整段相同。</p>
<h2 id="list">05　展开查看每套走向</h2><p>条形长度按 0–100% 显示。每套下方标出原谱各小节的首拍根音，相对主音 1 标记。展开曲式可查看子池和零命中模板。</p>
${keys.map(entry).join('')}
<footer>审计范围仅含自动模板选择、工作台重抽和符号和声。百分比按给定种子范围等权计算，未对用户实际使用习惯加权。和声相同不代表编配或音频相同。</footer></main></html>`;
writeFileSync(new URL('index.html',import.meta.url),page);
