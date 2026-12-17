// Run with Bun from any directory. No engine hooks. Cover every readable number once.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { TEMPLATE_META, TEMPLATE_ORDER as ids, getTemplateArrangementProfile, buildBaseBlueprints } from '../../../src/engine/harmonyEngine';
import { STYLES as styles, SONG_FORM_SKELETONS } from '../../../src/engine/sectionArrangement';
import { getRoleHarmonyPool } from '../../../src/engine/songAssembler';
import { inspectSeedFunnel } from '../../../src/engine/seedFunnel';
import { rollSeed } from '../../../src/workbenchSeed';

const N=999999, modes=['major','minor'], roles=['A','B','C'];
const degrees=['1','♭2','2','♭3','3','4','♯4','5','♭6','6','♭7','7'];
const templates=Object.fromEntries(ids.map(id=>{
  const p=getTemplateArrangementProfile(id), base=buildBaseBlueprints(id,0);
  let end=0, j=0;
  const roots=Array.from({length:p.bars},(_,bar)=>{
    while(end+base[j].durationBeats<=bar*4){end+=base[j++].durationBeats}
    return base[j].relRoot;
  });
  assert.ok(roots.slice(0,4).every((r,i)=>r===((p.rootFingerprint>>>(i*4))&15)));
  const degreeString=arr=>arr.map(r=>degrees[r]).join('–');
  return [id,{title:TEMPLATE_META[id].title,opening:degreeString(roots.slice(0,4)),roots:degreeString(roots),bars:p.bars}];
}));
const byStyle={}, byMode={}, byForm={}, samples=new Array(N+1);
const add=(obj,k)=>{obj[k]=(obj[k]??0)+1};
const fresh=()=>({n:0,draws:{A:{},B:{},C:{}},combos:{},sameOpening:{AB:0,AC:0,BC:0},forms:{}});
const opening=id=>templates[id].opening;
const hasB=Object.fromEntries(Object.entries(SONG_FORM_SKELETONS).map(([f,s])=>[f,s.some(label=>label[0]==='B')]));
const counter=(group,x)=>{
  group.n++;add(group.forms,x.form);
  add(group.draws.A,x.A);if(x.B)add(group.draws.B,x.B);add(group.draws.C,x.C);
  add(group.combos,x.combo);
  if(opening(x.A)===opening(x.C))group.sameOpening.AC++;
  if(x.B){
    if(opening(x.A)===opening(x.B))group.sameOpening.AB++;
    if(opening(x.B)===opening(x.C))group.sameOpening.BC++;
  }
};
for(let seed=1;seed<=N;seed++){
  const s=inspectSeedFunnel(seed),style=s.style, mode=modes[+s.songMinor], key=style+'/'+mode,form=s.songForm;
  const A=s.templateA,B=hasB[form]?s.templateB:null,C=s.templateC;
  if(!B)assert.equal(s.templateA,s.templateB);
  const x={style,key,form,A,B,C,combo:[A,B,C].join('|')};
  samples[seed]=x;
  counter(byStyle[style]??=fresh(),x);
  counter(byMode[key]??=fresh(),x);
  counter(byForm[key+'/'+form]??=fresh(),x);
}
function stats(counts,all,detail=true){
  const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  const n=sorted.reduce((sum,item)=>sum+item[1],0);
  const collision=sorted.reduce((sum,item)=>sum+(item[1]/n)**2,0);
  return {n,unique:sorted.length,eligible:all?.length,missing:all?.filter(x=>!counts[x]),
    max:sorted[0]?.[1]/n,top:sorted[0]?.[0],top3:sorted.slice(0,3).reduce((s,x)=>s+x[1],0)/n,
    collision, effective:1/collision, counts:Object.fromEntries(detail?sorted:sorted.slice(0,5))};
}
function summarize(groups) {
  for(const [key,g] of Object.entries(groups)){
    const [style,mode,form]=key.split('/');
    g.combo=stats(g.combos,undefined,false);
    const ab={},a={};
    for(const [combo,n] of Object.entries(g.combos)){
      const [A,B,C]=combo.split('|');
      if(B)(a[A]??={})[B]=((a[A]??{})[B]??0)+n;
      (ab[[A,B].join('|')]??={})[C]=n;
    }
    for(const [name,buckets] of [['B_given_A',a],['C_given_AB',ab]]){
      const records=Object.entries(buckets).map(([given,c])=>({given,...stats(c,undefined,false)}));
      g[name]=records.filter(r=>r.n>=100).sort((x,y)=>y.max-x.max||y.n-x.n).slice(0,3);
    }
    delete g.combos;
    g.roles={};
    for(const role of roles){
      const eligible=[...new Set((mode?[mode]:modes).flatMap(m=>getRoleHarmonyPool(style,m==='minor',role,ids,id=>templates[id].bars,form)))];
      const counts=g.draws[role], openings={};
      if(!Object.keys(counts).length){assert.equal(eligible.length,0);continue}
      for(const [id,freq] of Object.entries(counts)){
        assert.ok(eligible.includes(id));
        const k=opening(id);openings[k]=(openings[k]??0)+freq;
      }
      g.roles[role]={id:stats(counts,eligible),opening:stats(openings)};
    }
    delete g.draws;
  }
}
for(const g of [byStyle,byMode,byForm])summarize(g);
const used=new Set(Object.values(byStyle).flatMap(g=>Object.values(g.roles).flatMap(x=>Object.keys(x.id.counts))));
const result={N,templates,used:used.size,unused:ids.filter(id=>!used.has(id)),byStyle,byMode,byForm};
writeFileSync(new URL('distribution.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log('used',result.used,result.unused);
for(const [key,g] of Object.entries(byMode).sort())console.log(key,g.n,...roles.map(r=>{
 const v=g.roles[r].id;return [v.unique+'/'+v.eligible,v.top,(v.max*100).toFixed(2),g.roles[r].opening.top,(g.roles[r].opening.max*100).toFixed(2)].join(' ');
}));
const empty=()=>({pairs:0,id:0,opening:0}), pairGroup=()=>({n:0,A:empty(),B:empty(),C:empty(),combo:0,any:0,allOpenings:0,sameAB:0,sameAC:0});
function compare(g,x,y){
  g.n++;
  let any=false,sameOpen=!!x.B===!!y.B;
  for(const k of roles){
    if(!x[k]||!y[k])continue;
    const p=g[k];p.pairs++;
    if(x[k]===y[k]){p.id++;any=true}
    if(opening(x[k])===opening(y[k]))p.opening++;else sameOpen=false;
  }
  if(x.combo===y.combo)g.combo++;
  if(x.A===y.A&&x.C===y.C)g.sameAC++;
  if(x.B&&x.A===y.A&&x.B===y.B)g.sameAB++;
  if(any)g.any++;
  if(sameOpen)g.allOpenings++;
}
// UI transitions are deterministic. Each possible current seed supplies one edge.
// B is compared only if it occurs in both songs. No re-use of a placeholder for cycle_arc.
const transitions={N};
for(const lock of ['style','mode','full']){
  const perStyle={}, perMode={};
  for(let seed=1;seed<=N;seed++){
    const x=samples[seed],style=x.style,songMinor=x.key.endsWith('/minor');
    let conditions=lock==='style'?{style}:{style,songMinor};
    if(lock==='full'){
      const {groove,keyRootPc,textureComplexity}=inspectSeedFunnel(seed);
      conditions={...conditions,groove,keyRootPc,textureComplexity};
    }
    const dest=rollSeed(seed,conditions);
    if(!dest||dest===seed||dest>N)throw Error('Unexpected reroll '+seed+' -> '+dest);
    const y=samples[dest];
    if(y.style!==style||(lock!=='style'&&x.key!==y.key))throw Error('wrong style or key mode');
    compare(perStyle[style]??=pairGroup(),x,y);
    compare(perMode[x.key]??=pairGroup(),x,y);
  }
  transitions[lock]={perStyle,perMode};
  for(const [k,g] of Object.entries(perStyle).sort())console.log(lock,k,...roles.map(r=>(g[r].id/g[r].pairs*100).toFixed(2)),(g.combo/g.n*100).toFixed(3));
  writeFileSync(new URL('rerolls.json',import.meta.url),JSON.stringify(transitions,null,2)+'\n');
}
