// Freeze first. No probing of alternative wordings or repeated sampling.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {digest,lines,jsonl,locked} from '../../eval/io.mjs';
import {route,lab,packed} from '../../v64/eval/engine.mjs';
import {freeze} from './freeze.mjs';
import {retrieval,reply} from './score.mjs';

const [out,phase]=process.argv.slice(2);
assert(out&&['reader','release'].includes(phase),'Pass output folder and reader or release');
const at=(file,pass=phase)=>resolve(out,pass,file);
assert(existsSync(resolve(out,'freeze.json')),'Run freeze.mjs before study.mjs');
const fixed=freeze(out),full=phase==='release';
const versions={v70:await import('../../v70/review.mjs'),v71:await import('../chat.mjs')};
const jobs={},readers={},run={
  lock:fixed.digest,data:fixed.data,script:digest(new URL(import.meta.url)),phase,
  reader:{},writers:{},scored:{}
};
function preserve(file,rows,required=false){
  const records=JSON.parse(JSON.stringify(rows));
  if(required||existsSync(file))assert.deepEqual(lines(file),records,'Trace changed: '+file);
  else jsonl(file,records);
  return digest(file);
}

for(const [arm,module] of Object.entries(versions)){
  const rows=readers[arm]=[],prepared=jobs[arm]=[];
  for(const test of fixed.cases){
    const job=await route(module,test.question,test.history,'D');
    prepared.push(job);
    const t=job.turn;
    rows.push({id:test.id,style:test.style,family:test.family,response:test.response,
      status:t.status,ids:t.ids,formatted:t.formatted,prompt:t.prompt,
      evidence:t.evidence,value:t.value,context:t.context,overflow:t.overflow,
      dropped:t.dropped,reader:retrieval(test,t)});
  }
  run.reader[arm]=preserve(at(arm+'.jsonl','reader'),rows,full);
}

async function decode(arm){
  const {native,hashes}=arm==='v70'?await import('../../v70/native.mjs'):await import('../native.mjs');
  const {generate}=await import('../../core.mjs');
  assert.equal(hashes.model,packed(resolve(lab,arm)).sha256);
  run.writers[arm]={model:hashes.model,wasm:hashes.wasm,
    runtime:digest(resolve(lab,arm,'native.mjs')),generator:digest(resolve(lab,'core.mjs'))};
  const decoder=await native(),queue=[];
  const model={reset(){queue.length=0;decoder.reset()},step(id,pos,predict,greedy){
    if(!predict||queue.length){
      queue.push(id);
      if(!predict&&queue.length<32)return null;
      return decoder.prefill(queue.splice(0),predict,greedy);
    }
    return decoder.step(id,pos,predict,greedy);
  }};
  const rows=[];
  for(const [i,job] of jobs[arm].entries()){
    const raw=await generate({...job.turn,seed:0},model);
    const r=await job.finish(raw),base=readers[arm][i];
    assert.deepEqual(r.raw,raw);
    const {text,tokens,status}=raw;
    rows.push({...base,raw:{text,tokens,status},display:r.display,
      checked:r.checked,verified:!!r.verified,origin:r.origin,stale:r.stale,
      grade:reply(fixed.cases[i],base.reader,r)});
    if(rows.length%12===0)console.log(arm,rows.length,'decoded');
  }
  run.scored[arm]=preserve(at(arm+'.jsonl'),rows);
  return rows;
}

if(full){
  // Revalidate the original reader protocol and all prepared rows before decoding.
  assert(existsSync(at('run.json','reader')));
  locked(at('run.json','reader'),{...run,phase:'reader'});
}
const rows=full?{v70:await decode('v70'),v71:await decode('v71')}:readers;
const fields=['retrieved','support','edge','reminder','withheld','invalidSource',
  ...(full?['draft','display','checked','wrongVerification']:[])];
function compare(include){
  const ids=fixed.cases.flatMap((test,i)=>include(test)?[i]:[]);
  const scores={n:ids.length};
  for(const field of fields){
    const s=scores[field]={v70:0,v71:0,gained:[],lost:[]};
    for(const i of ids){
      const check=arm=>{
        const r=rows[arm][i];
        assert.equal(r.id,fixed.cases[i].id);
        const y=r.reader[field]??r.grade?.[field];
        assert.equal(typeof y,'boolean',field);
        s[arm]+=Number(y);
        return y;
      };
      const a=check('v70'),b=check('v71');
      if(a!==b)s[b?'gained':'lost'].push(fixed.cases[i].id);
    }
  }
  return scores;
}
const scores={all:compare(()=>true),supported:compare(t=>t.sourceTurn!==null)};
for(const field of ['style','family']){
  for(const key of new Set(fixed.cases.map(t=>t[field]))){
    scores[key]=compare(t=>t[field]===key);
  }
}
locked(at('scores.json'),scores);
locked(at('run.json'),run);
console.table(Object.fromEntries(Object.entries(scores).map(([k,v])=>[k,{
  n:v.n,...Object.fromEntries(fields.map(f=>[f,v[f].v70+'→'+v[f].v71]))
}])));
console.log('scores',digest(at('scores.json')),'run',digest(at('run.json')));
