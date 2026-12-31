// The study isolates a weight change. This separate check asks whether the 6.1
// conversational route changes the prompts, evidence or display in that study.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {availableParallelism} from 'node:os';
import {Worker,workerData,isMainThread,parentPort} from 'node:worker_threads';
import {prepare,finish} from '../chat.mjs';
import {workspace} from '../../core.mjs';
import {hashes} from './native.mjs';
import {digest,dataHash,read,lines,json,here} from '../../eval/io.mjs';

async function replay({row,input}){
  assert.equal(row.hashes.model,hashes.model);
  const request={question:input?.question??row.question,seed:row.seed,
    history:input?input.history.map(({user,assistant})=>[user,assistant]):row.history};
  if(['B','D'].includes(row.mode)){
    const w=await workspace();
    for(const [i,event] of (input?.approvals||[]).entries()){
      const {items,revision}=w.preview(event.text,i);
      if(items.length===1&&!items[0].duplicate)await w.commit([0],revision);
      else w.reject();
    }
    w.reject();
    request.snapshot=w.snapshot();
  }
  const t=await prepare(request,row.mode);
  const identity=['ids','history','status','evidence','value','cost','revision'];
  const diff=identity.filter(k=>JSON.stringify(t[k])!==JSON.stringify(row[k]));
  const fresh=!diff.includes('ids');
  if(fresh){
    const result=await finish(t,row.raw,request.snapshot);
    for(const k of ['checked','verified','origin','stale'])if(row[k]!==result[k])diff.push(k);
  }
  return {key:row.key,family:row.family,phase:row.condition,fresh,diff};
}
if(isMainThread){
  const [folder]=process.argv.slice(2);
  if(!folder)throw Error('Pass the completed 6.1 full directory.');
  const path=f=>resolve(folder,f);
  const examples=new Map(['cases','stress'].flatMap(f=>lines(path(f+'.jsonl'))).map(x=>[x.id,x]));
  const chat=resolve(here,'../v61/chat.mjs');
  const hash=digest(chat);
  const jobs=[];
  for(const name of ['main','stress-results','open']){
    const file=path(name+'.jsonl');
    assert.equal(digest(file),read(file+'.lock.json').hash);
    for(const row of lines(file)){
      const input=examples.get(row.id);
      if(name!=='open')assert.ok(input);
      jobs.push({row,input});
    }
  }
  const n=Math.min(6,availableParallelism());
  const outcomes=(await Promise.all(Array.from({length:n},(_,i)=>new Promise((ok,fail)=>{
    const thread=new Worker(new URL(import.meta.url),{workerData:jobs.filter((_,k)=>k%n===i)});
    thread.once('error',fail);
    thread.once('message',ok);
    thread.once('exit',code=>{if(code)fail(Error('Replay worker failed'));});
  })))).flat();
  assert.equal(digest(chat),hash);
  assert.equal(outcomes.length,4880);
  const groups={};
  for(const [phase,items] of Object.entries(Object.groupBy(outcomes,r=>r.phase))){
    const counts={rows:items.length};
    for(const f of ['ids','history','status','evidence','value','cost','revision','checked','verified','origin','stale']){
      counts[f]=items.filter(r=>r.diff.includes(f)).length;
    }
    groups[phase]=counts;
  }
  const differences=outcomes.filter(x=>x.diff.length);
  const result={chat:hash,model:hashes.model,manifest:dataHash(read(path('manifest.json'))),
    replayed:jobs.length,groups,differences};
  json(path('chat-compatibility.json'),result);
  console.log(groups);
  if(differences.some(r=>!r.fresh||r.diff.includes('stale')||r.diff.includes('evidence')))process.exitCode=1;
}else{
  const result=[];
  for(const job of workerData)result.push(await replay(job));
  parentPort.postMessage(result);
}
