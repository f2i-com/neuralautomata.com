// Run from the site root. Freeze once, collect each version separately, then score.
import {strict as assert} from 'node:assert';
import {existsSync,appendFileSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Worker,workerData,parentPort,isMainThread} from 'node:worker_threads';
import {digest,read,lines,json,jsonl,shuffle,dataHash} from '../../eval/io.mjs';
import {fixtures,protocol,exact,assess} from './protocol.mjs';
import {generate,workspace as oldWorkspace} from '../../core.mjs';

const [op,folder,slots='1']=process.argv.slice(2);
const parallel=Number(slots);
assert(Number.isInteger(parallel)&&parallel>=1&&parallel<=8);
if(!folder||!['freeze','v61','v62','report'].includes(op))throw Error('Use freeze|v61|v62|report and an output directory');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const out=resolve(folder);
const to=f=>resolve(out,f);
const cases=fixtures();
assert.equal(cases.length,114);
assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
for(const c of cases){
  if(c.target){
    assert(exact(c,c.target+'.'));
    assert(!exact(c,'Not '+c.target+'.'));
    assert(!exact(c,c.target+'?'));
    assert(!exact(c,'Maybe '+c.target+'.'));
  }
  assert(!assess(c,c.question)||c.kind==='hello');
}
const descriptor={protocol,file:digest(resolve(root,'v62/eval/protocol.mjs')),worlds:dataHash(cases),n:cases.length};
if(op==='freeze'){
  assert(!existsSync(to('freeze.json')),'Create a new run folder');
  jsonl(to('cases.jsonl'),cases);
  json(to('freeze.json'),{...descriptor,timestamp:new Date().toISOString()});
  console.log('Frozen',cases.length,descriptor.worlds);
  process.exit(0);
}
const {timestamp,...frozen}=read(to('freeze.json'));
assert.deepEqual(frozen,descriptor);
assert.deepEqual(lines(to('cases.jsonl')),cases);
if(op==='report'){
  const blind=[],report={},keys=[];
  for(const arm of ['v61','v62']){
    const gen=lines(to(arm+'.jsonl'));
    const spec=read(to(arm+'.contract.json'));
    assert.equal(gen.length,cases.length);
    assert.equal(spec.fixture,descriptor.worlds);
    assert.equal(spec.model,digest(resolve(root,arm,'recall.bin')),'Model changed. Rerun the challenge.');
    for(const [file,expected] of Object.entries(spec.code))
      assert.equal(digest(resolve(root,file)),expected,'Challenge source changed: '+file);
    const graded=[],groups={};
    let seen=[];
    for(const [i,c] of cases.entries()){
      const r=gen[i];
      assert.equal(c.id,r.id);
      assert.equal(r.question,c.question);
      if(c.turn===0)seen=[];
      assert.deepEqual(r.supplied,c.turn===undefined?c.history:seen);
      assert.equal(r.model,spec.model);
      assert.equal(r.raw.status,'ok');
      assert(r.ids.length<=160&&r.raw.tokens.length<=96);
      assert(r.raw.text.trim());
      const g=groups[c.kind]??={total:0,raw:0,display:0,copy:0,approvals:0};
      const answerOk=assess(c,r.display)&&(!c.target||r.verified);
      const raw=assess(c,r.raw.text);
      g.total++;g.raw+=raw;g.display+=answerOk;g.copy+=r.verified&&r.display===r.raw.text;g.approvals+=r.approved;
      if(c.turn!==undefined)seen.push([r.question,r.display]);
      graded.push({id:c.id,kind:c.kind,group:c.group,raw,display:answerOk,origin:r.origin,verified:r.verified});
      blind.push({id:c.id,mode:arm,history:r.supplied,question:r.question,reply:r.raw.text});
    }
    const bundles={};
    for(const kind of ['trio','change']){
      const all=Object.groupBy(graded.filter(r=>r.kind===kind),r=>r.group);
      const count=key=>Object.values(all).filter(block=>block.every(q=>q[key])).length;
      bundles[kind]={n:Object.keys(all).length,raw:count('raw'),display:count('display')};
    }
    report[arm]={model:spec.model,scheduled:cases.length,generated:gen.length,groups,bundles};
    jsonl(to(arm+'-grades.jsonl'),graded);
  }
  const shuffled=shuffle(blind,620076);
  jsonl(to('blind.jsonl'),shuffled.map(({id,mode,...v},key)=>{keys.push({key,id,mode});return {key,...v,rating:null}}));
  jsonl(to('private-key.jsonl'),keys);
  json(to('results.json'),report);
  console.log(JSON.stringify(report,null,2));
  process.exit(0);
}
const dir=resolve(root,op);
const router=await import('../../'+op+'/chat.mjs');
const workspace=router.workspace||oldWorkspace;
const {native}=await import('../../'+op+'/native.mjs');
const model=digest(resolve(dir,'recall.bin'));
assert.equal(model,read(resolve(dir,'writer.json')).sha256);
const code=Object.fromEntries(['core.mjs','released.mjs','language.mjs','memory.mjs','resolve.mjs','v61/chat.mjs',...readdirSync(dir).filter(name=>name.endsWith('.mjs')).map(name=>op+'/'+name)].map(name=>[name,digest(resolve(root,name))]));
const spec={mode:'D',seed:0,node:process.version,fixture:descriptor.worlds,model,code,backend:'CPU SIMD'};
const path=to(op+'.jsonl');
if(isMainThread){
  assert(!existsSync(path),'Use a fresh output folder or move the old arm before replaying it');
  json(to(op+'.contract.json'),{...spec,parallel});
}
if(isMainThread&&parallel>1){
  const outputs=await Promise.all(Array.from({length:parallel},(_,slot)=>new Promise((done,fail)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{slot},argv:[op,folder,slots]});
    worker.once('message',done);
    worker.once('error',fail);
    worker.once('exit',code=>{if(code)fail(Error('Challenge worker failed.'));});
  })));
  const all=outputs.flat().sort((x,y)=>x.index-y.index);
  assert.deepEqual(all.map(x=>x.row.id),cases.map(x=>x.id));
  jsonl(path,all.map(x=>x.row));
  console.log('Complete',op,digest(path));
  process.exit(0);
}
const runtime=await native();
const generated=[];
const groups=[...new Set(cases.map(c=>c.group))];
let live=[];
for(const [i,c] of cases.entries()){
  if(!isMainThread&&groups.indexOf(c.group)%parallel!==workerData.slot)continue;
  const w=await workspace();
  let approved=0;
  for(const span of c.approve){
    const p=w.preview(span,0);
    const ids=p.items.map((_,i)=>i);
    if(ids.length){
      await w.commit(ids,p.revision);
      approved+=ids.length;
    }
  }
  if(c.turn===0)live=[];
  const supplied=c.turn===undefined?c.history:live;
  const before=w.snapshot();
  const turn=await router.prepare({question:c.question,snapshot:before,history:supplied,seed:0},'D');
  const raw=await generate(turn,runtime);
  const r=await router.finish(turn,raw,w.snapshot());
  assert.deepEqual(before,w.snapshot(),'Read mutated approved state');
  assert.equal(raw.status,'ok');
  assert.equal(turn.dropped,0);
  assert.deepEqual(turn.history,supplied);
  const display=r.status!=='creative'&&r.checked&&r.checked!=='Unavailable'?r.checked:raw.text;
  const row={id:c.id,model,approved,supplied:structuredClone(supplied),...r,display};
  if(isMainThread)appendFileSync(path,JSON.stringify(row)+'\n');
  else generated.push({index:i,row});
  if(c.turn!==undefined)live.push([r.question,display]);
  if(isMainThread&&(i+1)%10===0)console.log(op,i+1,'of',cases.length);
}
if(isMainThread)console.log('Complete',op,digest(path));
else parentPort.postMessage(generated);
