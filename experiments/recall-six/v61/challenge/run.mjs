import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,appendFileSync,readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {workspace,generate} from '../../core.mjs';
import cases from './cases.mjs';
import {grade,rules,explicit,social} from './grade.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const sha=x=>createHash('sha256').update(x).digest('hex');
const filehash=f=>sha(readFileSync(resolve(here,f)));
const [arm,dir]=process.argv.slice(2);
assert(['freeze','base','trained','report'].includes(arm),'Choose freeze, base, trained or report');
const out=resolve(dir||resolve(here,'../../../../../recall61-work/challenge'));
const at=f=>resolve(out,f);
mkdirSync(out,{recursive:true});
const save=(name,data)=>writeFileSync(at(name),data);
const json=(name,data)=>save(name,JSON.stringify(data,null,2)+'\n');
const lines=r=>r.map(x=>JSON.stringify(x)+'\n').join('');
const lock={n:cases.length,cases:filehash('cases.mjs'),labels:sha(lines(cases)),grade:filehash('grade.mjs'),rules};
assert.equal(cases.length,100);
assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
const facts=cases.filter(c=>c.kind==='fact');
const groups=Array.from(new Set(facts.map(c=>c.group)));
const pairs=groups.map(g=>facts.filter(c=>c.group===g));
assert.equal(pairs.length,20);
for(const [a,b] of pairs){
  assert.equal(a.question,b.question);
  assert.notEqual(a.expected,b.expected);
  assert(explicit(a,a.expected+'.'));
  assert(!explicit(a,b.expected));
  assert(!explicit(a,'Not '+a.expected));
  assert(!explicit(a,a.expected+' and '+b.expected));
}
assert(social(cases[0],'Hey there!'));
assert(!social(cases[0],'The hay is dry.'));
if(arm==='freeze'){
  assert(!existsSync(at('freeze.json')),'Refusing to overwrite the freeze');
  save('cases.jsonl',lines(cases));
  json('freeze.json',{...lock,at:new Date().toISOString()});
  console.log('Frozen',lock.n,lock.labels);
  process.exit(0);
}
const {at:frozen,...frozenContract}=JSON.parse(readFileSync(at('freeze.json')));
assert.deepEqual(frozenContract,lock);
assert.equal(lock.labels,sha(readFileSync(at('cases.jsonl'))));
if(arm!=='report'){
  const newer=arm==='trained';
  const source=newer?'../chat.mjs':'../../core.mjs';
  const backend=newer?'../native.mjs':'../../native.mjs';
  const {prepare,finish}=await import(source);
  const {native}=await import(backend);
  const model=await native();
  const contract={frozen,labels:lock.labels,arm,model:filehash(newer?'../recall.bin':'../../../recall-chat/recall.bin'),
    code:Object.fromEntries([source,backend,'../../core.mjs','../../language.mjs','../../memory.mjs','../../resolve.mjs','../../released.mjs'].map(f=>[f,filehash(f)])),
    runtime:'Node '+process.version+' WASM SIMD CPU',mode:'D',seed:0};
  const filename=arm+'.jsonl';
  assert(!existsSync(at(filename)),'Use a new folder for each run');
  json(arm+'.contract.json',contract);
  let live=[];
  for(const [i,c] of cases.entries()){
    const w=await workspace();
    if(c.turn===0)live=[];
    for(const [turn,span] of c.approvals.entries()){
      const p=w.preview(span,turn);
      assert.equal(p.skipped.length,0);
      assert.equal(p.items.length,span.split('.').length-1);
      await w.commit(p.items.map((_,k)=>k),p.revision);
    }
    const snapshot=w.snapshot(),history=c.kind==='live'?live:c.history;
    const t=await prepare({snapshot,question:c.question,history,seed:0},'D');
    const r=await finish(t,await generate(t,model),w.snapshot());
    assert.deepEqual(w.snapshot(),snapshot);
    assert(r.ids.length<=160);
    assert(r.raw.tokens.length<=96);
    appendFileSync(at(filename),JSON.stringify({id:c.id,model:contract.model,...r})+'\n');
    if(c.kind==='live')live.push([c.question,r.raw.text]);
    if((i+1)%10===0)console.log(arm,i+1);
  }
  console.log('Finished',arm,sha(readFileSync(at(filename))));
}else{
  const {summarize}=await import('./report.mjs');
  summarize({out,cases,pairs,grade,at,json,save,lines,sha});
}
