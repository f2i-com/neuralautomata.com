import assert from 'node:assert/strict';
import {lines,json,jsonl} from '../../eval/io.mjs';
import {fixtures} from '../../eval/fixtures.mjs';
import * as core from '../../core.mjs';
import {sessions} from '../../v63/eval/protocol.mjs';
import {route,trace} from '../../v64/eval/engine.mjs';
import {grade,factual,dialogue,kind,summarize,compare} from './score.mjs';

export const referenceTag=folder=>folder==='legacy'?'v65':'v65-v65';
export function referenceRows(folder,ref){
 const rows=lines(ref(folder+'/'+referenceTag(folder)+'.jsonl'));
 return folder==='legacy'?rows.filter(r=>r.family==='D'):rows;
}
function row(tag,task,r){
 return {tag,key:task.key,group:task.group,side:task.side,family:task.family,kind:task.kind,...trace(r),
  repaired:r.origin==='Instruction repair',error:r.raw.status!=='ok',grade:task.score(r)};
}
function collector(folder,cfg){
 const {to,ref}=cfg,arms={},stored=new Map(),sheets=[];
 const base=ref?referenceTag(folder):folder==='legacy'?'v64':'v64-v64';
 if(ref)stored.set(base,referenceRows(folder,ref));
 function add(tag,task,result,own){
   const record=row(tag,task,result);
   if(own&&(task.family==='social'||task.family==='intent')){
     sheets.push({tag,group:task.group,side:task.side,history:result.supplied,question:result.question,display:result.display});
   }
   if(!stored.has(tag))stored.set(tag,[]);
   stored.get(tag).push(record);
 }
 function save(){
   const baseline=stored.get(base);
   for(const [tag,rows] of stored){
     if(ref&&tag!==base){
       assert.equal(rows.length,baseline.length);
       for(let i=0;i<rows.length;i++){
         const r=rows[i],prev=baseline[i];
         assert.equal(r.key,prev.key);
         assert.deepEqual(r.ids,prev.ids,'Request IDs changed '+r.key);
         assert.deepEqual(r.supplied,prev.supplied);
         assert.deepEqual(JSON.parse(JSON.stringify(r.evidence)),prev.evidence);
       }
     }
     jsonl(to(folder+'/'+tag+'.jsonl'),rows);
     arms[tag]=summarize(folder,rows);
     if(tag!==base)arms[tag].vsBaseline=compare(folder,baseline,rows);
   }
   const report={base,arms};
   json(to(folder+'/summary.json'),report);
   return {report,sheets};
 }
 return {add,save};
}

async function run(folder,cfg,reader,tasks,store){
 const {engine,models,router}=cfg;
 const module=reader?router[reader]:core;
 for(let i=0;i<tasks.length;i+=96){
   const part=tasks.slice(i,i+96),batch=[];
   for(const t of part)batch.push(await route(module,t.question,t.history,t.mode,t.approvals));
   for(const [writer,model] of Object.entries(models)){
     const tag=reader?reader+'-'+writer:writer;
     const output=await engine.decode(model,batch.map(x=>x.turn));
     for(const [j,t] of part.entries()){
       const r=await batch[j].finish(output[j]);
       store.add(tag,t,r,writer===reader);
     }
   }
   if(!(i%960))console.log(folder,reader||'frozen',i+part.length,'/',tasks.length);
 }
}

export async function legacy(cfg,routed=false){
 const {full,ref,router,to}=cfg;
 const folder=routed?'routed':'legacy';
 const {cases,labels}=fixtures({out:to('legacy'),split:full?'full':'smoke'});
 const label=new Map(labels.map(x=>[x.id,x]));
 const jobs=cases.filter(x=>x.family!=='intent');
 if(!full)jobs.splice(2);
 assert.equal(jobs.length,full?1000:2);
 const tasks=jobs.flatMap(input=>(full&&!routed&&!ref?['A','B','C','D']:['D']).map(mode=>{
   const key='main/'+input.id+'/'+mode+'/0';
   return {key,mode,question:input.question,history:input.history.map(t=>[t.user,t.assistant]),approvals:input.approvals,
     family:mode,kind:input.family,side:input.side,group:input.world,score:r=>factual(input,label.get(input.id),r,key)};
 }));
 const store=collector(folder,cfg);
 for(const reader of routed?Object.keys(router):[null])await run(folder,cfg,reader,tasks,store);
 const result=store.save();
 if(full&&!ref){
   const a=result.report.arms;
   assert.equal(a[routed?'v63-v63':'v63'].scores.D.rawAll,455);
   assert.equal(a[routed?'v64-v64':'v64'].scores.D.rawAll,417);
   assert.equal(a[routed?'v64-v64':'v64'].scores.D.shownAll,500);
 }
 return result;
}

export async function challenge(cfg,reserved=false){
 const {full,router,to}=cfg;
 const folder=reserved?'reserved':'fresh',store=collector(folder,cfg);
 const tests=lines(to(reserved?'reserved.jsonl':'challenge.jsonl')).filter(t=>full||t.group.endsWith('-000'));
 const tasks=tests.map(t=>({...t,key:t.group+'-'+t.side,kind:t.gold.item,score:r=>grade(t,r)}));
 for(const reader of Object.keys(router))await run(folder,cfg,reader,tasks,store);
 const result=store.save();
 if(full&&!cfg.ref&&!reserved){
   const control=result.report.arms['v64-v64'].scores;
   assert.deepEqual(['names','wording','reasoning','intent','narrative'].map(k=>control[k].shownAll),[88,71,100,65,100]);
 }
 return result;
}

export async function live(cfg){
 const {engine,models,full,ref,router,to}=cfg;
 const folder='live',store=collector(folder,cfg);
 const chats=sessions().filter(c=>full||['ask-0-0','ask-0-1','chat-0'].includes(c.group));
 json(to('live/cases.json'),chats);
 const supplied=ref?new Map(referenceRows(folder,ref).map(r=>[r.key,r.supplied])):null;
 for(const [reader,module] of Object.entries(router)){
   const histories=chats.map(c=>structuredClone(c.history));
   for(let j=0;j<Math.max(...chats.map(c=>c.turns.length));j++){
     const active=chats.map((c,i)=>i).filter(i=>chats[i].turns[j]);
     const batch=[];
     for(const i of active){
       // Snapshot the exact prior transcript. Later appends must not alter a
       // recorded request, a blind sheet or another writer's grading context.
       const history=ref?supplied.get(chats[i].group+'-'+j):structuredClone(histories[i]);
       batch.push(await route(module,chats[i].turns[j].question,history));
     }
     for(const [writer,model] of Object.entries(models)){
       const output=await engine.decode(model,batch.map(x=>x.turn));
       const tag=reader+'-'+writer;
       for(const [k,i] of active.entries()){
         const test=chats[i].turns[j],g=chats[i].group;
         const r=await batch[k].finish(output[k]);
         const task={key:g+'-'+j,group:test.pair||g,side:j,kind:test.kind,family:kind(test),score:v=>dialogue(test,v)};
         store.add(tag,task,r,reader===writer);
         if(reader===writer)histories[i].push([test.question,r.display]);
       }
     }
   }
   console.log('live',reader,chats.length);
 }
 const result=store.save();
 if(full&&!ref){
   for(const [tag,expected] of [['v63-v63',[48,30,17,38]],['v64-v64',[46,36,18,29]]]){
     const s=result.report.arms[tag].scores;
     assert.deepEqual([s.novel.raw,s.novel.shown,s.long.shown,s.social.display.question],expected);
   }
 }
 return result;
}
