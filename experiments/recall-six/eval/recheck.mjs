// Replay answer-independent work after an application-only change. Never write
// to a trial, label, request cache, result file or the frozen run manifest.
import {Worker,workerData,isMainThread,parentPort} from 'node:worker_threads';
import {resolve} from 'node:path';
import {availableParallelism} from 'node:os';
import assert from 'node:assert/strict';
import {workspace,prepare,finish} from '../core.mjs';
import {cli,read,lines,dataHash,json,here,digest} from './io.mjs';

async function replay(item){
  const {x,r,label}=item;
  const opt={};
  const history=['off','noMemory'].includes(r.condition)?[]:x.history.map(t=>[t.user,t.assistant]);
  const input={question:x.question,history,seed:r.seed};
  if(['B','D'].includes(r.mode)){
    const w=await workspace(),kv=new Map();
    const events=r.condition==='noMemory'?[]:x.approvals;
    for(const [i,event] of events.entries()){
      const review=w.preview(event.text,i);
      const [item]=review.items;
      if(review.items.length===1&&!item.duplicate){
        const next=await w.commit([0],review.revision);
        const {id,subject,relation,value}=item;
        kv.set(id,{id,subject,relation,value,revision:next,sourceTurn:i,generation:next,approved:true});
      } else w.reject();
    }
    w.reject();
    input.snapshot=w.snapshot();
    if(r.condition==='kv')input.snapshot.kvEntries=[...kv.values()];
  }
  if(r.condition==='goldPlan'||r.condition==='goldEvidence')opt.goldPlan=structuredClone(label.plan);
  if(r.condition==='goldEvidence')opt.goldEvidence=label.path.map(e=>({...e,source:'gold'}));
  if(['kv','missing','shuffle'].includes(r.condition))opt[r.condition]=true;
  if(r.condition==='fullWindow')opt.full=true;
  const t=await prepare(input,r.mode,opt);
  const final=await finish(t,r.raw,input.snapshot);
  const changed=[];
  for(const field of ['ids','prompt','question','history','cost','dropped','overflow','status','value','revision',
    'evidence','plan','fingerprint','checked','verified','origin','failure','stale']){
    if(JSON.stringify(final[field])!==JSON.stringify(r[field]))changed.push(field);
  }
  if(changed.length)return {key:r.key,phase:item.phase,changed};
}
async function audit(){
  const {out,split}=cli();
  const p=f=>resolve(out,f);
  const manifest=read(p('manifest.json')),cases=lines(p('cases.jsonl')),labels=lines(p('labels.jsonl'));
  const data=read(p('split.json'));
  assert.equal(dataHash(cases),data.inputs);
  assert.equal(dataHash(labels),data.labels);
  const examples=new Map(cases.concat(lines(p('stress.jsonl'))).map(x=>[x.id,x]));
  const gold=new Map(labels.map(l=>[l.id,l]));
  const jobs=[],totals={};
  for(const phase of split==='full'?['main','reverse','controls','stress-results','open-0','open-1','open-2','open-3']:['main','reverse']){
    const path=p(phase+'.jsonl');
    assert.equal(digest(path),read(path+'.lock.json').hash);
    const rows=lines(path);
    totals[phase]=rows.length;
    for(const r of rows){
      const x=r.condition==='open'?{question:r.question,history:r.history.map(([user,assistant])=>({user,assistant})),approvals:[]}:examples.get(r.id);
      const label=r.condition.startsWith('gold')?gold.get(r.id):null;
      jobs.push({phase,r,x,label});
    }
  }
  const now=Object.fromEntries(Object.keys(manifest.source).map(f=>[f,digest(resolve(here,f))]));
  const changedSources=Object.keys(now).filter(f=>now[f]!==manifest.source[f]);
  const threads=Math.min(8,availableParallelism());
  const promises=Array.from({length:threads},(_,i)=>new Promise((ok,err)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:jobs.filter((j,k)=>k%threads===i)});
    worker.once('message',ok);
    worker.once('error',err);
    worker.once('exit',code=>{if(code)err(Error('Worker failed '+code))});
  }));
  const differences=(await Promise.all(promises)).flat();
  const result={original:dataHash(manifest),now,changedSources,totals,checked:jobs.length,
    changes:differences.length,tokenChanges:differences.filter(x=>x.changed.includes('ids')).length,
    answerChanges:differences.filter(x=>x.changed.includes('checked')).length,differences};
  json(p('runtime-recheck.json'),result);
  console.log(result.checked,'runtime replays',result.changes,'differences',
    result.tokenChanges,'input changes',result.answerChanges,'checked changes');
  if(result.changes)process.exitCode=1;
}
if(isMainThread)await audit();
else {
  const differences=[];
  for(const item of workerData){
    const diff=await replay(item);
    if(diff)differences.push(diff);
  }
  parentPort.postMessage(differences);
}
