// Check CPU/Torch or CUDA/Torch greedy IDs and complete candidate losses
// against the same WASM decoder bundled in the app, outside the timed runs.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {Worker,workerData,isMainThread,parentPort} from 'node:worker_threads';
import {native,hashes} from './native.mjs';
import {generate,encode} from '../../core.mjs';
import {lines,json,read} from '../../eval/io.mjs';

const [folder,parallel='1']=process.argv.slice(2);
const slots=Number(parallel);
assert.ok(Number.isInteger(slots)&&slots>0&&slots<=8);
if(!folder)throw Error('Pass the trained smoke folder.');
const p=name=>resolve(folder,name);
const manifest=read(p('manifest.json'));
assert.deepEqual(manifest.hashes,hashes);
assert.equal(read(p('split.json')).split,'smoke');
const model=slots===1||!isMainThread?await native():null;
const rows=lines(p('main.jsonl')),requests=lines(p('main-requests.jsonl'));
assert.equal(rows.length,96);

async function score(ids,text){
  const continuation=encode(text).concat(3);
  model.reset();
  let at=0,last=ids.at(-1),sum=0;
  for(const t of ids.slice(0,-1))model.step(t,at++,false);
  for(const t of continuation){
    const logits=model.step(last,at++),peak=Math.max(...logits);
    let mass=0;
    for(const x of logits)mass+=Math.exp(x-peak);
    sum+=peak+Math.log(mass)-logits[t];
    last=t;
  }
  return sum/continuation.length;
}
const result={model:hashes.model,device:manifest.device,wasm:hashes.wasm,decisions:0,matched:0,
  candidateCount:0,maxNllError:0,details:[]};
if(slots>1&&isMainThread){
  const workers=Array.from({length:slots},(_,slot)=>new Promise((ok,fail)=>{
    const worker=new Worker(new URL(import.meta.url),{argv:[folder,parallel],workerData:slot});
    worker.once('message',ok);
    worker.once('error',fail);
    worker.once('exit',code=>{if(code)fail(Error('Parity worker failed'));});
  }));
  for(const part of await Promise.all(workers)){
    result.decisions+=part.decisions;
    result.matched+=part.matched;
    result.candidateCount+=part.candidateCount;
    result.maxNllError=Math.max(result.maxNllError,part.maxNllError);
    result.details.push(...part.details);
  }
  const order=new Map(rows.map((r,i)=>[r.key,i]));
  result.details.sort((a,b)=>order.get(a.key)-order.get(b.key));
}else for(const [i,row] of rows.entries()){
  if(i%slots!==(workerData??0))continue;
  const raw=await generate(row,model),q=requests[i];
  assert.equal(row.key,q.id);
  const same=raw.status===row.raw.status&&raw.text===row.raw.text&&
    JSON.stringify(raw.tokens)===JSON.stringify(row.raw.tokens);
  const nll=await Promise.all(q.candidates.map(answer=>score(row.ids,answer)));
  result.maxNllError=Math.max(result.maxNllError,...nll.map((x,k)=>Math.abs(x-row.raw.nll[k])));
  result.decisions++;
  result.candidateCount+=nll.length;
  if(same)result.matched++;
  result.details.push({key:row.key,same,tokens:raw.tokens,text:raw.text,status:raw.status,nll});
  if(isMainThread&&(i+1)%16===0)console.log(result.matched,'of',result.decisions,'matched');
}
if(!isMainThread)parentPort.postMessage(result);
else{
assert.equal(result.decisions,rows.length);
json(p('wasm-parity.json'),result);
console.log(result.matched,'of',result.decisions,result.candidateCount,'candidate scores, max error',result.maxNllError);
assert.equal(result.matched,result.decisions);
assert.ok(result.maxNllError<.0001);
}
