// Actual workbench reroll from each of the first 50k seeds. Compare the first
// statement of every body role, relative to home. No performance layer.
import assert from 'node:assert/strict';
import { rollSeed } from '../../../src/workbenchSeed';
import { resolveSeedToConfig } from '../../../src/engine/seedFunnel';
import { createArrangementPlan } from '../../../src/engine/harmonyEngine';
import { writeFileSync } from 'node:fs';
const roles=['A','B','C'];
function extract(seed){
 const cfg=resolveSeedToConfig(seed),p=createArrangementPlan(cfg),pal=p.songPalette;
 const pc=v=>(v-cfg.keyRootPc+12)%12;
 const result={style:pal.style, songMinor:pal.isMinor,form:pal.form};
 const sections=pal.sections.map(()=>[]);
 for(const slot of p.slots)sections[slot.harmony.cycleIndex].push(slot);
 for(const section of pal.sections){
   const k=section.slotRef;
   if(!roles.includes(k)||result[k])continue;
   const slots=sections[section.cycleIndex], start=slots[0].timing.scoreStart;
   let j=0;
   const four=[];
   for(let t=start;t<start+16;t+=4){
     while(j+1<slots.length && slots[j+1].timing.scoreStart<=t)++j;
     const c=slots[j].harmony;
     four.push(pc(c.rootPc)+'/'+c.qualityId);
   }
   const full=slots.map(({harmony:c,timing:t})=>[pc(c.rootPc),pc(c.bassPc),c.qualityId,t.scoreDuration].join('/')).join(' ');
   result[k]={template:section.template,four:four.join(' '),full};
 }
 return result;
}
const empty=()=>({pairs:0,sameTemplate:0,sameFour:0,sameFull:0,differentTemplateSameFour:0});
const fresh=()=>({n:0,A:empty(),B:empty(),C:empty(),combo:0,anyFull:0,allFull:0});
function compare(out,a,b){
 ++out.n;
 let sameT=true,all=true,any=false;
 for(const k of roles){
   if(!a[k]||!b[k]){if(!!a[k]!==!!b[k]){sameT=false;all=false}continue}
   const g=out[k];g.pairs++;
   const same=a[k].template===b[k].template;
   if(same)g.sameTemplate++;else sameT=false;
   if(a[k].four===b[k].four){
     g.sameFour++;if(!same)g.differentTemplateSameFour++;
   }
   if(a[k].full===b[k].full){g.sameFull++;any=true}else all=false;
 }
 if(sameT)out.combo++;
 if(any)out.anyFull++;
 if(all)out.allFull++;
}
const result={all:fresh(),byMode:{},byStyle:{},examples:[]};
for(let seed=1;seed<=50000;seed++){
 const a=extract(seed),style=a.style,songMinor=a.songMinor;
 const next=rollSeed(seed,{style,songMinor});
 assert.ok(next&&next!==seed);
 const b=extract(next);
 assert.ok(b.style===style&&b.songMinor===songMinor);
 const before=result.all.allFull;
 compare(result.all,a,b);
 compare(result.byStyle[style]??=fresh(),a,b);
 compare(result.byMode[style+(songMinor?'/minor':'/major')]??=fresh(),a,b);
 if(result.all.allFull>before&&result.examples.length<8)result.examples.push([seed,next,style,songMinor,a.form,b.form]);
}
writeFileSync(new URL('played-pairs.json',import.meta.url), JSON.stringify(result,null,2)+'\n');
console.log(result.all);
