// Additional descriptive measures on blinded social dialogues.
import assert from 'node:assert/strict';
import {norm} from '../../eval/io.mjs';
import {interval} from '../../eval/score.mjs';

const forms=['raw','shown'];
const answer=(r,form)=>norm(form==='raw'?r.raw.text:r.display);
const key=r=>r.family+'/'+(Number(r.group.split('-').at(-1))%16);
const hasRoute=r=>r.grade.actionMatch!==undefined;
function outcomes(rows){
 const groups=Object.values(Object.groupBy(rows,r=>r.group));
 const result={n:rows.length};
 for(const field of forms){
   const details=rows.map(r=>r.grade[field+'Social']);
   const messages=rows.map(r=>answer(r,field));
   const frequencies=Object.values(Object.groupBy(messages,r=>r)).map(g=>g.length);
   const s=result[field]={
     passed:rows.filter(r=>r.grade[field]).length,
     distinct:frequencies.length,openings:new Set(details.map(r=>r.opening)).size,topFrequency:Math.max(...frequencies),
     collisions:frequencies.reduce((n,f)=>n+f*(f-1)/2,0),possibleCollisions:rows.length*(rows.length-1)/2
   };
   if(groups.every(g=>g.length===2)){
     s.pairs=groups.length;
     s.both=groups.filter(g=>g.every(r=>r.grade[field])).length;
     s.sameBoth=groups.filter(g=>answer(g[0],field)===answer(g[1],field)).length;
   }
   for(const k of ['repeat','near','closed','setback','rival','questions','topical','advice','positive','acceptable'])s[k]=details.filter(d=>d[k]).length;
 }
 return result;
}

export function measure(rows,full){
 const families=Object.groupBy(rows,r=>r.family);
 const strata=Object.groupBy(rows,r=>r.grade.stratum);
 const counts={};
 for(const [action,items] of Object.entries(Object.groupBy(rows,r=>r.grade.action))){
   counts[action]={...outcomes(items),predictions:{}};
   for(const r of items){
     const name=r.action||'other',d=counts[action].predictions;
     d[name]=(d[name]||0)+1;
   }
 }
 const cases=rows.filter(hasRoute);
 const action={opportunities:cases.length,matches:cases.filter(r=>r.grade.actionMatch).length,
    byHistory:Object.fromEntries(Object.entries(Object.groupBy(cases,r=>r.grade.stratum)).map(([k,v])=>[k,[v.filter(r=>r.grade.actionMatch).length,v.length]]))};
 // The base action is preserved when the policy adds a cue only.
 // Count missing predictions and effective use separately. "suggest"
 // is the policy's own name for an explicit request for advice.
 const policy={available:0,active:0,changed:0,correct:0,activeCorrect:0,changedCorrect:0,actions:{}};
 for(const r of cases){
   const goal=r.grade.action==='advise'?'suggest':r.grade.action;
   const predicts=r.choice?.label??'unavailable';
   const d=policy.actions[goal]??={n:0,predictions:{},active:0,changed:0,correct:0,activeCorrect:0,changedCorrect:0};
   d.n++;
   d.predictions[predicts]=(d.predictions[predicts]||0)+1;
   if(predicts!=='unavailable')policy.available++;
   if(predicts===goal){d.correct++;policy.correct++}
   if(r.choice?.active){
     d.active++;policy.active++;
     if(predicts===goal){d.activeCorrect++;policy.activeCorrect++}
     if(r.choice.changed){
       d.changed++;policy.changed++;
       if(predicts===goal){d.changedCorrect++;policy.changedCorrect++}
     }
   }
 }
 action.policy=policy;
 const report={all:outcomes(rows),actions:counts,action,byHistory:Object.fromEntries(Object.entries(strata).map(([k,v])=>[k,outcomes(v)])),
   families:Object.fromEntries(Object.entries(families).map(([k,v])=>[k,outcomes(v)]))};
 if(full){
   const paired=Object.values(Object.groupBy(rows,r=>key(r)+'/'+r.grade.action));
   assert.equal(paired.length,128);
   report.history=[];
   for(const form of forms){
     const stats={form,n:paired.length,same:0,opportunities:0,avoided:0,fixed:0,lost:0};
     for(const pair of paired){
       assert.equal(pair.length,2);
       const a=pair.find(r=>r.grade.stratum==='brief'),b=pair.find(r=>r.grade.stratum==='extended');
       assert.equal(a.question,b.question);
       const old=answer(a,form),now=answer(b,form);
       if(old===now)stats.same++;
       if(b.supplied.slice(0,2).some(([,r])=>norm(r)===old)){
         stats.opportunities++;
         if(!b.grade[form+'Social'].repeat)stats.avoided++;
       }
       stats.fixed+=Number(!a.grade[form]&&b.grade[form]);
       stats.lost+=Number(a.grade[form]&&!b.grade[form]);
     }
     report.history.push(stats);
   }
 }
 return report;
}

// Keep both histories and both sides together when comparing the same
// activity between versions. Within each family there are 16 activities.
export function pairedActivities(old,now){
 const before=Object.groupBy(old,key),after=Object.groupBy(now,key);
 assert.deepEqual(Object.keys(before),Object.keys(after));
 const result={};
 for(const family of new Set(old.map(r=>r.family))){
   const keys=Object.keys(before).filter(k=>k.startsWith(family+'/'));
   assert.equal(keys.length,16);
   const stat=result[family]={};
   for(const form of forms){
     const score=rows=>{
       const histories=Object.values(Object.groupBy(rows,r=>r.grade.stratum));
       assert.equal(histories.length,2);
       return histories.filter(g=>g.every(r=>r.grade[form])).length/2;
     };
     stat[form]=interval(keys.map(k=>score(after[k])-score(before[k])));
   }
 }
 return result;
}
