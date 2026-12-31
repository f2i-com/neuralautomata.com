// Compare the current app's actual preparation and checking against the
// matched writer-only experiment. When a prompt changes, do fresh inference.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {Worker,workerData,isMainThread,parentPort} from 'node:worker_threads';
import {prepare,finish,workspace} from '../chat.mjs';
import {hashes,native} from '../native.mjs';
import {generate} from '../../core.mjs';
import {digest,dataHash,read,lines,json,jsonl} from '../../eval/io.mjs';
import {grade} from '../../eval/score.mjs';

function code(){
  return Object.fromEntries(['chat.mjs','memory.mjs','native.mjs'].map(f=>[f,digest(new URL('../'+f,import.meta.url))]));
}
async function replay({row,input},get){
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
  const diff=['ids','history','status','evidence','value','cost','revision'].filter(k=>JSON.stringify(t[k])!==JSON.stringify(row[k]));
  const rerun=diff.includes('ids');
  const raw=rerun?await generate(t,await get()):row.raw;
  assert.equal(raw.status,'ok');
  const result=await finish(t,raw,request.snapshot);
  for(const k of ['checked','verified','origin','stale'])if(row[k]!==result[k])diff.push(k);
  assert(!result.stale);
  return {key:row.key,id:row.id,mode:row.mode,family:row.family,phase:row.condition,rerun,diff,
    value:result.value,verified:result.verified,checked:result.checked,text:raw.text,
    ...rerun&&{input:t.ids,raw,formatted:t.formatted}};
}
if(!isMainThread){
  const result=[];
  let model;
  for(const job of workerData)result.push(await replay(job,()=>model??=native()));
  parentPort.postMessage(result);
}else{
  const [dir]=process.argv.slice(2);
  if(!dir)throw Error('Pass completed full Recall 6.2 run directory.');
  const source=code();
  const path=f=>resolve(dir,f);
  const inputs=new Map(['cases','stress'].flatMap(f=>lines(path(f+'.jsonl'))).map(x=>[x.id,x]));
  const labels=new Map(lines(path('labels.jsonl')).map(x=>[x.id,x]));
  const jobs=[];
  for(const name of ['main','stress-results','open']){
    const file=path(name+'.jsonl');
    assert.equal(digest(file),read(file+'.lock.json').hash);
    for(const row of lines(file)){
      const input=inputs.get(row.id);
      if(name!=='open')assert.ok(input);
      jobs.push({row,input});
    }
  }
  const n=6;
  const rows=(await Promise.all(Array.from({length:n},(_,i)=>new Promise((done,fail)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:jobs.filter((_,k)=>k%n===i)});
    worker.once('error',fail);
    worker.once('message',done);
    worker.once('exit',c=>{if(c)fail(Error('Replay thread failed'));});
  })))).flat();
  assert.deepEqual(code(),source);
  assert.equal(rows.length,4880);
  const summary={source,model:hashes.model,manifest:dataHash(read(path('manifest.json'))),phases:{},factual:{}};
  for(const [phase,items] of Object.entries(Object.groupBy(rows,r=>r.phase))){
    const counts={rows:items.length};
    for(const k of ['ids','history','status','evidence','value','cost','revision','checked','verified','origin','stale'])
      counts[k]=items.filter(r=>r.diff.includes(k)).length;
    summary.phases[phase]=counts;
  }
  for(const mode of 'ABCD'){
    const sides=rows.filter(r=>r.mode===mode&&r.phase==='main'&&r.family!=='intent');
    assert.equal(sides.length,1000);
    const pairs=Object.values(Object.groupBy(sides,r=>r.id.slice(0,-2)));
    assert.equal(pairs.length,500);
    assert(pairs.every(xs=>xs.length===2));
    const raw=r=>grade(r.text,labels.get(r.id))==='pass';
    const checked=r=>r.verified&&grade(r.checked,labels.get(r.id))==='pass';
    summary.factual[mode]={pairs:pairs.length,raw:pairs.filter(xs=>xs.every(raw)).length,
      checked:pairs.filter(xs=>xs.every(checked)).length};
  }
  json(path('v62-routes.json'),summary);
  jsonl(path('v62-changes.jsonl'),rows.filter(x=>x.diff.length));
  console.log(summary);
}
