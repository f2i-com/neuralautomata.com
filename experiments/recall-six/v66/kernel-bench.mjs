// Paired, single-process measurements. Every row locks the input and next token IDs.
// No labelled benchmark prompts and no generated text go into the timing controls.
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {cpus,platform,arch} from 'node:os';
import assert from 'node:assert/strict';
import {encode} from '../released.mjs';
const [dir,destination,repeat='4']=process.argv.slice(2);
const rounds=Number(repeat);
assert(dir&&destination&&Number.isInteger(rounds)&&rounds>0&&rounds%2===0,
  'Use node kernel-bench.mjs WEIGHT_DIRECTORY NEW_OUTPUT_DIRECTORY [EVEN_ROUNDS]');
const sha=data=>createHash('sha256').update(data).digest('hex');
const now=()=>performance.now();
const spec=JSON.parse(read(resolve(dir,'writer.json'))),weights=read(resolve(dir,'recall.bin'));
assert.equal(spec.format,'trit-128');
assert.equal(sha(weights),spec.sha256);
const direct='direct',legacy='expanded',names=[legacy,direct];
const code={expanded:read(new URL('../v65/ternary/recall.wasm',import.meta.url)),direct:read(new URL('./recall.wasm',import.meta.url))};
const modules=Object.fromEntries(names.map(name=>[name,new WebAssembly.Module(code[name])]));
assert.equal(sha(code.expanded),'bbc3b58cf506498a79cc51c86d3fc27bd0354d87bc0f8667c46ddd92411b87ae');
const report={weights:spec.sha256,format:spec.format,script:sha(read(new URL(import.meta.url))),
  device:{cpu:cpus()[0].model,node:process.version,v8:process.versions.v8,platform:platform(),arch:arch()},
  rounds,warmup:[16,32],init:{},summary:{},chat:[],rows:[]};
mkdirSync(destination);
const where=name=>resolve(destination,name);
function build(name){
  const k=new WebAssembly.Instance(modules[name]).exports;
  assert.equal(k.weights_len(),weights.length);
  const model=new Uint8Array(k.memory.buffer,k.weights_ptr(),weights.length);
  model.set(weights);
  const t=now(),ok=k.init();
  const initMs=now()-t;
  assert.equal(ok,1);
  if(name===direct)assert.equal(sha(model),spec.sha256);
  report.init[name]={sha256:sha(code[name]),initMs,linearBytes:k.memory.buffer.byteLength};
  return k;
}
const engines=Object.fromEntries(names.map(name=>[name,build(name)]));
const source=encode(('The morning ferry sailed across the harbour. Lia took photographs of the lighthouse. '+
  'The following afternoon we climbed the hill and watched the wind lift the kites. '+
  'Later, as we walked home, we heard a parade in town. ').repeat(4));
const lengths=[16,64,160];
const input=length=>[1,...source.slice(0,length-2),2];
const continuation=encode('We caught the early ferry back to the harbour before lunch.').slice(0,8);
assert.equal(continuation.length,8);
const median=values=>{
  const s=values.slice().sort((a,b)=>a-b),i=Math.floor(s.length/2);
  return (s.length%2?s[i]:(s[i]+s[i-1])/2);
};
function trial(name,ids){
  const k=engines[name];
  k.reset();
  new Uint32Array(k.memory.buffer,k.tokens_ptr(),ids.length).set(ids);
  const t=now();
  let at=k.prefill(ids.length,1);
  const prefillMs=now()-t;
  assert(at>0);
  const top=[k.greedy()],decodeMs=[];
  for(const [i,id] of continuation.entries()){
    const t1=now();
    at=k.step(id,ids.length+i,1);
    decodeMs.push(now()-t1);
    assert(at>0);
    top.push(k.greedy());
  }
  return {prefillMs,decodeMs,top,logits:new Float32Array(k.memory.buffer,at,4096).slice()};
}
for(const n of report.warmup)for(const name of names)trial(name,input(n));
report.testInputs=Object.fromEntries(lengths.map(n=>[n,input(n)]));
report.forcedContinuation=continuation;
for(let r=0;r<rounds;r++){
  for(const [j,length] of lengths.entries()){
    const ids=input(length),order=(r+j)%2?names.slice().reverse():names;
    assert.equal(ids.length,length);
    const row={r,length,order};
    const a=trial(order[0],ids),b=trial(order[1],ids);
    row.maxAbs=Math.max(...a.logits.map((v,i)=>Math.abs(v-b.logits[i])));
    assert(Number.isFinite(row.maxAbs));
    delete a.logits;delete b.logits;
    row[order[0]]=a;row[order[1]]=b;
    row.sameTop=a.top.filter((v,i)=>v===b.top[i]).length;
    report.rows.push(row);
    console.log(r,length,'ms',...names.map(k=>row[k].prefillMs.toFixed(2)),row.sameTop,'of',a.top.length);
  }
}
for(const length of [...lengths,'all']){
  const rows=report.rows.filter(r=>r.length===length||length==='all');
  const stats={};
  for(const name of names){
    const times=rows.flatMap(row=>row[name].decodeMs);
    stats[name]={stepMs:median(times),steps:times.length};
    if(length!=='all')stats[name].prefillMs=median(rows.map(row=>row[name].prefillMs));
  }
  stats.stepSpeedup=stats.expanded.stepMs/stats.direct.stepMs;
  if(length!=='all')stats.prefillSpeedup=stats.expanded.prefillMs/stats.direct.prefillMs;
  stats.sameTop=rows.reduce((a,b)=>a+b.sameTop,0);
  stats.topN=rows.length*(continuation.length+1);
  stats.maxAbs=Math.max(...rows.map(r=>r.maxAbs));
  report.summary[length]=stats;
}
// An independent end-to-end check uses real greedy tokens. Timings above
// always use the same eight follow-on IDs, even if a model predicts EOS.
for(const text of ['Hello there!', 'Émilie lives in Perth.\nWhere does Émilie live?',
  '[listen]\nI had a long afternoon. Please just listen.', 'See you later!']){
  const ids=[1,...encode(text),2],record={text,ids};
  for(const name of names){
    const k=engines[name],generated=[];
    k.reset();
    new Uint32Array(k.memory.buffer,k.tokens_ptr(),ids.length).set(ids);
    assert(k.prefill(ids.length,1)>0);
    for(let pos=ids.length;generated.length<96;pos++){
      const v=k.greedy();
      generated.push(v);
      if(v===3||generated.length===96)break;
      assert(k.step(v,pos,1)>0);
    }
    record[name]=generated;
  }
  record.same=JSON.stringify(record[legacy])===JSON.stringify(record[direct]);
  report.chat.push(record);
}
write(where('paired.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({init:report.init,summary:report.summary,matchingChats:report.chat.filter(r=>r.same).length}));
assert(report.chat.every(r=>r.same),'A greedy chat diverged. Inspect paired.json.');
