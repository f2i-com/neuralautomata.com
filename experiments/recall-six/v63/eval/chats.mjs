// Test the actual CPU ZIPP writers. The outputs go to a local results folder.
import {strict as assert} from 'node:assert';
import {existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Worker,workerData,parentPort,isMainThread} from 'node:worker_threads';
import {digest,read,lines,json,jsonl,shuffle,dataHash} from '../../eval/io.mjs';
import {sessions,score,protocol} from './protocol.mjs';
import {assess,fixtures} from '../../v62/eval/protocol.mjs';
import {generate} from '../../core.mjs';

const [op,folder,slots='2']=process.argv.slice(2);
const parallel=Number(slots),root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
assert(Number.isInteger(parallel)&&parallel>=1&&parallel<=8);
if(!folder||!['freeze','v62','v63','report'].includes(op))throw Error('Use freeze|v62|v63|report and an output directory');
const to=f=>resolve(folder,f);
const cases=sessions(),old=fixtures();
assert.equal(cases.flatMap(c=>c.turns).length,220);
for(const c of cases.flatMap(c=>c.turns).filter(t=>t.target)){
  assert(score(c,c.target).pass&&!score(c,c.target+'?').pass&&!score(c,'Not '+c.target).pass);
}
// Keep the earlier benchmark verbatim, including its deliberately strict lexical rules.
for(const c of old){
  const group='previous-'+(c.turn===undefined?c.id:c.group);
  if(!c.turn)cases.push({group,history:c.history,turns:[],approve:c.approve,previous:true});
  const chat=cases.at(-1);
  assert.equal(group,chat.group);
  chat.turns.push(c);
}
assert.equal(cases.flatMap(c=>c.turns).length,334);
assert.equal(new Set(cases.map(c=>c.group)).size,cases.length);
const descriptor={protocol,cases:dataHash(cases),sources:['v63/eval/protocol.mjs','v62/eval/protocol.mjs'].map(f=>digest(resolve(root,f)))};
if(op==='freeze'){
  assert(!existsSync(to('freeze.json')),'Use a fresh output folder');
  jsonl(to('cases.jsonl'),cases);
  json(to('freeze.json'),{...descriptor,timestamp:new Date().toISOString()});
  console.log('Frozen',descriptor.cases);
  process.exit(0);
}
const {timestamp,...frozen}=read(to('freeze.json'));
assert.deepEqual(frozen,descriptor);
assert.deepEqual(lines(to('cases.jsonl')),cases);
function contract(arm){
  const model=digest(resolve(root,arm,'recall.bin'));
  assert.equal(model,read(resolve(root,arm,'writer.json')).sha256);
  const names=['core','released','language','memory','resolve','v61/chat','v62/chat','v62/memory','v63/eval/chats','v62/eval/protocol',
    arm+'/native',arm+'/chat',arm+'/memory'];
  return {model,protocol:descriptor,code:Object.fromEntries(names.map(f=>[f,digest(resolve(root,f+'.mjs'))])),backend:'CPU SIMD'};
}
if(op==='report'){
  const {report}=await import('./report.mjs');
  report({cases,contract,to,score,assess});
  process.exit(0);
}
const spec=contract(op);
if(isMainThread){
  const path=to(op+'.jsonl');
  assert(!existsSync(path),'Create a new output folder');
  const outputs=await Promise.all(Array.from({length:parallel},(_,slot)=>new Promise((done,fail)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{slot},argv:[op,folder,slots]});
    worker.once('message',done);
    worker.once('error',fail);
    worker.once('exit',code=>{if(code)fail(Error('Challenge worker failed.'));});
  })));
  const all=outputs.flat().sort((x,y)=>x.i-y.i||x.j-y.j);
  assert.equal(all.length,334);
  jsonl(path,all);
  json(to(op+'.contract.json'),{spec,parallel,digest:digest(path),node:process.version});
  console.log('Complete',op,digest(path));
  process.exit(0);
}
const router=await import('../../'+op+'/chat.mjs');
const {native}=await import('../../'+op+'/native.mjs');
const runtime=await native(),generated=[];
for(const [i,chat] of cases.entries()){
  if(i%parallel!==workerData.slot)continue;
  const w=await router.workspace(),history=structuredClone(chat.history);
  let approved=0;
  for(const span of chat.approve||[]){
    const p=w.preview(span,0),ids=p.items.map((_,i)=>i);
    if(ids.length){await w.commit(ids,p.revision);approved+=ids.length}
  }
  for(const [j,{question}] of chat.turns.entries()){
    const before=w.snapshot(),supplied=structuredClone(history);
    const t=await router.prepare({question,history:supplied,snapshot:before,seed:0},'D');
    const raw=await generate(t,runtime);
    const r=await router.finish(t,raw,w.snapshot());
    assert.deepEqual(before,w.snapshot(),'Read mutated approved state');
    assert.deepEqual(history,supplied);
    assert.equal(raw.status,'ok');
    if(chat.previous){assert.equal(t.dropped,0);assert.deepEqual(t.history,supplied)}
    const display=r.status!=='creative'&&r.checked&&r.checked!=='Unavailable'?r.checked:raw.text;
    generated.push({i,j,group:chat.group,model:spec.model,approved,supplied,...r,display});
    history.push([question,display]);
  }
  if(generated.length%10===0)console.log(op,'worker',workerData.slot,generated.length);
}
parentPort.postMessage(generated);
