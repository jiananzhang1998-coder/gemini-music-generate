// Census of the actual deterministic "next" graph. Every start uses the filters
// of its own seed, then repeats those same filters on each subsequent click.
import { inspectSeedFunnel } from '../../../src/engine/seedFunnel';
import { rollSeed } from '../../../src/workbenchSeed';
import { STYLES } from '../../../src/engine/sectionArrangement';
import { TEMPLATE_ORDER } from '../../../src/engine/harmonyEngine';
import { readFileSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const N=999999, style=new Uint8Array(N+1),minor=new Uint8Array(N+1);
const A=new Uint8Array(N+1),B=new Uint8Array(N+1),C=new Uint8Array(N+1);
const codes=new Map(TEMPLATE_ORDER.map((k,i)=>[k,i+1]));
for(let i=1;i<=N;i++){
  const x=inspectSeedFunnel(i);
  style[i]=x.styleIndex;minor[i]=+x.songMinor;
  A[i]=codes.get(x.templateA);B[i]=x.songForm==='cycle_arc'?0:codes.get(x.templateB);C[i]=codes.get(x.templateC);
}
const data={N};
const pairs=JSON.parse(readFileSync(new URL('rerolls.json',import.meta.url)));
for(const lock of ['none','style','mode','full']){
 const edge=new Uint32Array(N+1),length=new Uint32Array(N+1),firstRepeat=new Uint32Array(N+1);
 const mark=new Uint32Array(N+1),cycleFlags=new Uint8Array(N+1);
 let cycles=0;const examples=[];
 for(let i=1;i<=N;i++){
   let c={};
   if(lock==='style')c={style:STYLES[style[i]]};
   if(lock==='mode')c={style:STYLES[style[i]],songMinor:!!minor[i]};
   if(lock==='full')c=inspectSeedFunnel(i); // rollSeed extracts just the five supported conditions.
   edge[i]=rollSeed(i,c);
   if(edge[i]>N||!edge[i]||edge[i]===i)throw Error('Unexpected edge');
 }
 const trail=[];
 for(let root=1;root<=N;root++){
   if(length[root])continue;
   let s=root;
   while(!length[s]&&!mark[s]){trail.push(s);mark[s]=trail.length;s=edge[s]}
   if(!length[s]){
     ++cycles;
     const at=mark[s]-1,cycle=trail.slice(at),p=cycle.length;
     const same=arr=>cycle.every(v=>arr[v]===arr[s]);
     const flags=(same(A)?1:0)|(same(C)?2:0)|(same(B)?4:0);
     if(flags===7 && examples.length<10)examples.push({cycle,style:STYLES[style[s]],minor:!!minor[s],
       ids:[A[s],B[s],C[s]].map(k=>TEMPLATE_ORDER[k-1]??null)});
     for(const v of cycle){length[v]=p;firstRepeat[v]=p;cycleFlags[v]=flags}
     trail.length=at;
   }
   while(trail.length){
     const k=trail.pop(),v=edge[k];
     length[k]=length[v];cycleFlags[k]=cycleFlags[v];firstRepeat[k]=1+firstRepeat[v];
   }
 }
 const fresh=()=>({n:0,A2:0,A3:0,A5:0,C2:0,C3:0,C5:0,combo2:0,combo3:0,combo5:0,
   within5:0,within10:0,within20:0,within50:0,within100:0,period2:0,periodAtMost5:0,constantA:0,constantC:0,constantCombo:0});
 const all=fresh(), byStyle={}, byMode={};
 for(let i=1;i<=N;i++){
   let s=i,a=true,b=true,c=true;
   const name=STYLES[style[i]], mode=name+(minor[i]?'/minor':'/major');
   const gs=[all, byStyle[name]??=fresh(), byMode[mode]??=fresh()];
   for(let h=2;h<=5;h++){
     s=edge[s]; a=a&&A[s]===A[i];b=b&&B[s]===B[i];c=c&&C[s]===C[i];
     if(h===4)continue;
     for(const g of gs){if(a)g['A'+h]++;if(c)g['C'+h]++;if(a&&b&&c)g['combo'+h]++}
   }
   for(const g of gs){
     ++g.n;
     for(const h of [5,10,20,50,100])if(firstRepeat[i]<=h)g['within'+h]++;
     if(length[i]===2)g.period2++;
     if(length[i]<=5)g.periodAtMost5++;
     if(cycleFlags[i]&1)g.constantA++;
     if(cycleFlags[i]&2)g.constantC++;
     if(cycleFlags[i]===7)g.constantCombo++;
   }
 }
 if(lock!=='none')for(const [name,g] of Object.entries(byStyle)){
   const ref=pairs[lock].perStyle[name];
   assert.deepEqual([g.n,g.A2,g.C2,g.combo2],[ref.n,ref.A.id,ref.C.id,ref.combo]);
 }
 data[lock]={cycles,all,byStyle,byMode,examples};console.log(lock,cycles,all);
 writeFileSync(new URL('walks.json',import.meta.url),JSON.stringify(data,null,2)+'\n');
}
