import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {read,digest,dataHash,lines,json,jsonl,write,norm,shuffle} from '../../eval/io.mjs';
import {lab} from '../../v64/eval/engine.mjs';

const [out,baseline]=process.argv.slice(2);
const at=(...k)=>resolve(out,...k);
const study=read(at('study.json')),result=read(at('complete.json'));
assert.equal(result.split,'full');
assert.equal(result.totals.records,23320);
assert.equal(result.blindRows,2400);
assert.equal(study.manifests.v69.sha256,digest(at('reserved.jsonl')));
for(const [file,sha] of Object.entries(study.source))assert.equal(sha,digest(resolve(lab,file)),file);
const folders=Object.keys(result.scores),sessions=read(at('live/cases.json'));
assert.equal(sessions.length,88);
const report={archived:null,primary:{},rewritten:[],guard:{},rollout:{},replay:{},blind:{},conversation:{},bindings:{}};
const sheets=lines(at('blind.jsonl')),keys=lines(at('private-key.jsonl'));
assert.equal(sheets.length,result.blindRows);
assert.equal(keys.length,sheets.length);
for(const [i,r] of sheets.entries()){
 assert.equal(i,r.id);
 assert.equal(i,keys[i].id);
 assert(!('tag' in r));
 assert.equal(r.appropriate,null);
}
for(const tag of ['prior','app']){
 const n=keys.filter(r=>r.tag===tag).length;
 assert.equal(n,1200);report.blind[tag]=n;
}
const worldRows=[],review=[];
const same=r=>dataHash([r.ids,r.supplied,r.evidence,r.raw.text,r.raw.tokens,r.raw.status,r.display,r.verified,r.checked,r.origin]);
const columns=['prior','candidate','reader','app','unguarded'];
const table=['| Suite | Task | Count | Previous | Writer only | Reader only | Both | Guard off |',
             '|---|---|---:|---:|---:|---:|---:|---:|'];
for(const folder of folders){
 const scores=result.scores[folder];
 const rows=Object.fromEntries(Object.keys(scores).map(name=>[name,lines(at(folder,name+'.jsonl'))]));
 const chat=['matched','live'].includes(folder);
 if(baseline&&folder!=='social69'){
   const old=folder==='legacy'?lines(resolve(baseline,'release',folder,'candidate.jsonl')):lines(resolve(baseline,'review-final',folder+'.jsonl'));
   assert.equal(old.length,rows.prior.length);
   const index=new Map(rows.prior.map(r=>[r.key,r]));
   for(const r of old)assert.equal(same(r),same(index.get(r.key)),r.key);
   report.replay[folder]=old.length;
 }
 for(const [task,[,,n]] of Object.entries(scores.prior)){
   if(task==='context')continue;
   table.push('| '+[folder,task,n+(chat?' turns':' pairs'),...columns.map(k=>{
     if(!scores[k])return '–';
     const [a,b,total]=scores[k][task];assert.equal(n,total);
     return a+' / '+(folder==='legacy'&&task==='A'?'–':b);
   })].join(' | ')+' |');
 }
 if(folder!=='legacy')for(const name of ['reader','app']){
   const result=(report.bindings[folder]??={})[name]={plans:0,released:0,slots:0,changed:0};
   for(const r of rows[name]){
     if(r.copyPlan)result.plans++;
     if(!r.bound)continue;
     result.released++;
     assert(r.copyPlan);
     assert.equal(r.display,r.bound.text);
     assert.equal(r.verified,r.bound.kind==='city');
     assert.deepEqual(r.copyPlan.slots,r.bound.slots);
     result.changed+=Number(r.bound.text!==r.bound.priorChecked);
     for(const slot of r.bound.slots){
       assert.equal(slot.source,'visible');
       assert.equal(r.supplied[slot.sourceTurn][0].slice(slot.start,slot.end),slot.text);
       assert(r.evidence.some(e=>e.id===slot.edgeId));
       result.slots++;
     }
   }
 }
 if(folder==='diversity'||folder==='social69'||folder==='matched'){
   for(const [i,r] of rows.app.entries()){
     if(folder==='matched'&&r.family!=='social')continue;
     const a=rows.prior[i];
     assert.deepEqual(a.supplied,r.supplied);
     assert.equal(a.question,r.question);
     review.push({folder,key:r.key,history:r.supplied,question:r.question,previous:a.display,candidate:r.display});
   }
 }
 if(folder==='contrast'||folder==='diversity'||folder==='social69'){
   for(const [name,arm] of Object.entries(rows)){
     const table=(report.conversation[folder]??={})[name]={};
     const type=r=>r.family+'/'+(r.family==='callback'?r.question.startsWith('Ask me')?'ask':'recall':r.grade.action);
     for(const [action,records] of Object.entries(Object.groupBy(arm,type))){
       const by=table[action]={n:records.length,repairs:records.filter(r=>r.repaired).length};
       for(const [form,field] of [['raw','rawSocial'],['shown','shownSocial']]){
         const reply=r=>norm(form==='raw'?r.raw.text:r.display);
         const count=f=>records.filter(r=>f(r.grade[field])).length;
         by[form]={passed:records.filter(r=>r.grade[form]).length,
          topic:count(g=>g.topical),rival:count(g=>g.rival),closed:count(g=>g.closed),questions:count(g=>g.questions>0),
          exactRepeats:records.filter(r=>r.supplied.some(([,x])=>norm(x)===reply(r))).length,
          distinct:new Set(records.map(reply)).size};
       }
     }
   }
 }
 if(folder==='legacy'){
   for(const [name,items] of Object.entries(rows)){
     const subsets=Object.groupBy(items.filter(r=>r.family==='D'),r=>r.kind);
     const kinds=report.primary[name]={};
     for(const [kind,subset] of Object.entries(subsets)){
       const v=kinds[kind]={n:0,raw:0,pending:0,upper:0,checked:0};
       for(const [key,pair] of Object.entries(Object.groupBy(subset,r=>r.group))){
         assert.equal(pair.length,2);
         const raw=pair.every(r=>r.grade.raw),upper=pair.every(r=>r.grade.raw||r.grade.pending),shown=pair.every(r=>r.grade.shown);
         v.pending+=pair.filter(r=>r.grade.pending).length;
         v.n++;v.raw+=+raw;v.upper+=+upper;v.checked+=+shown;
         worldRows.push({key,name,kind,raw,upper,shown});
       }
     }
     assert.deepEqual(scores[name].D,Object.values(kinds).reduce((a,v)=>[a[0]+v.raw,a[1]+v.checked,a[2]+v.n],[0,0,0]));
   }
 }else if(chat){
   if(folder==='live')for(const [name,records] of Object.entries(rows)){
     const current=new Map(records.map(r=>[r.key,r]));
     for(const c of sessions){
       const h=structuredClone(c.history);
       for(const [j,t] of c.turns.entries()){
         const r=current.get(c.group+'-'+j);
         assert.equal(r.question,t.question);
         assert.deepEqual(r.supplied,h);
         h.push([t.question,r.display]);
       }
     }
     const matched=lines(at('matched',name+'.jsonl'));
     assert.equal(matched.length,220);
     const changes=report.rollout[name]={};
     for(const field of ['ids','display','supplied'])changes[field]=matched.filter(r=>dataHash(r[field])!==dataHash(current.get(r.key)[field])).length;
   }
   const diff=report.guard[folder]={};
   for(const field of ['ids','raw','display','evidence','verified'])diff[field]=rows.candidate.filter((r,i)=>dataHash(r[field])!==dataHash(rows.unguarded[i][field])).length;
   for(const col of ['raw','shown'])diff[col+'Grades']=rows.candidate.filter((r,i)=>r.grade[col]!==rows.unguarded[i].grade[col]).length;
 }else for(const [i,r] of rows.app.entries()){
   const base=rows.prior[i];
   assert.deepEqual(base.supplied,r.supplied);
   assert.deepEqual(base.evidence,r.evidence);
   if(r.choice||r.copyPlan||r.bound){
     report.rewritten.push({folder,key:r.key,type:r.choice?'choice':'spans',inputChanged:dataHash(base.ids)!==dataHash(r.ids),
       raw:columns.slice(0,4).map(n=>rows[n][i].grade.raw),shown:columns.slice(0,4).map(n=>rows[n][i].grade.shown)});
   }else{
     assert.equal(same(base),same(rows.reader[i]),r.key);
     assert.equal(same(r),same(rows.candidate[i]),r.key);
   }
 }
}
if(baseline){
 report.archived=Object.values(report.replay).reduce((a,b)=>a+b,0);
 assert.equal(report.archived,7464);
}
assert.equal(review.length,552);
const order=shuffle(review,69076),sides=shuffle(review.map((_,i)=>i%2),69077);
jsonl(at('social-pairs.jsonl'),order.map(({history,question,previous,candidate},i)=>({
 id:i,history,question,left:sides[i]?candidate:previous,right:sides[i]?previous:candidate,
 relevance:null,context:null,repetition:null,preference:null,notes:''
})));
jsonl(at('social-key.jsonl'),order.map(({folder,key},i)=>({id:i,folder,key,app:sides[i]?'left':'right'})));
write(at('tables.md'),table.join('\n')+'\n');
jsonl(at('legacy-pairs.jsonl'),worldRows);
json(at('audit.json'),report);
console.log({archived:report.archived,rewritten:report.rewritten.length,guard:report.guard,blind:report.blind});
