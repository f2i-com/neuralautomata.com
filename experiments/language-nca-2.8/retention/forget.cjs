'use strict';
// Separate deletion branches for manual lessons, no source chat turn.
const fs=require('node:fs'),v8=require('node:v8'),assert=require('node:assert/strict');
const {corpus,sha}=require('./data.cjs');
const [kind,seed,mode='frozen']=process.argv.slice(2);
const live=mode==='current';
const {start}=require(live?'../chat/runtime.cjs':'../frozen/runtime.cjs');
const {makeState,names}=require('./strategies.cjs');
const {base,ops,prefix}=corpus(kind,+seed);
const every=ops.filter(e=>e.op==='teach');
const record=m=>[...m.values()][0];
const bytes=x=>Buffer.from(x.buffer,x.byteOffset,x.byteLength);
const digest=net=>sha(Buffer.concat([bytes(net.W),bytes(net.P)]));
function rebuild(method,rows){
 // Replay on a clean slate. Reconstruct all replay and search records from retained examples.
 const agent=makeState(method,+seed),active=[];
 for(const l of rows){
  const r={id:Continual.key(l.phrase),x:Continual.encode(l.phrase),y:Continual.labels.indexOf(l.primary)};
  active.push(r);agent.next(r,active,true);
 }
 const s=agent.snapshot();
 // V8 wire bytes may differ for the same value depending on engine representation.
 const canonical={w:sha(bytes(s.model.W)),n:s.model.n,replay:s.replay,examples:s.examples,updates:s.updates,
  buffer:s.buffer.map(r=>[r.id,r.y,sha(bytes(r.x))])};
 return {state:sha(JSON.stringify(canonical)),keys:s.buffer.map(r=>r.id),examples:active.length};
}
async function check(n){
 const toRemove=new Set([0,Math.floor(n/2),n-1]);
 const branch=every.slice(0,n),del=branch.filter((_,i)=>toRemove.has(i));
 const keep=branch.filter((_,i)=>!toRemove.has(i));
 // A real corrected item in the 2.8 branch must lose *both* versions.
 const memory=live?new Map():v8.deserialize(fs.readFileSync(base+'.'+n+'.restored.bin'));
 const app=await start({memory});
 const send=(app,r)=>app.dispatch({type:'lesson',lesson:{phrase:r.phrase,primary:r.action}});
 if(live){
  for(const t of branch)await send(app,t);
  const id=record(memory).lessons[0].id;
  const old=record(memory).lessons[0].primary;
  await app.dispatch({type:'changeLesson',id,primary:Continual.labels.find(l=>l!==old)});
  assert.equal(record(memory).lessons.length,n+1);
 }
 const prior=record(memory),removed=prior.lessons.filter(r=>del.some(t=>t.phrase===r.phrase));
 let ms=performance.now();
 for(const t of del){
  const id=prior.lessons.find(r=>r.phrase===t.phrase).id;
  await app.dispatch({type:live?'forgetLesson':'undo',id});
 }
 ms=performance.now()-ms;
 app.close();
 const file=base+'.'+n+'.'+mode+'.forgot.bin';
 fs.writeFileSync(file,v8.serialize(memory));
 memory.clear();
 const saved=fs.readFileSync(file),disk=v8.deserialize(saved);
 const renewed=await start({memory:disk}),reloaded=await renewed.dispatch({type:'load'});
 const fresh=new Map(),clean=await start({memory:fresh});
 for(const t of keep)await send(clean,t);
 const a=record(disk),b=record(fresh);
 assert.equal(reloaded.lessons.length,n-del.length);
 assert.deepEqual(a.lessons.map(r=>[r.phrase,r.primary]),b.lessons.map(r=>[r.phrase,r.primary]));
 assert.deepEqual(a.adaptive.social,b.adaptive.social,'model state must match never-seen control');
 assert.deepEqual(a.adaptive.language,b.adaptive.language);
 const value=JSON.stringify({...a,adaptive:undefined});
 for(const t of removed){
  assert(!value.includes(t.phrase),'phrase retained');
  assert(!a.lessons.some(r=>r.id===t.id),'lesson reference retained');
 }
 const queries=[];
 for(const r of [...del,keep[0],keep.at(-1)]){
  const candidate=await renewed.dispatch({type:'ask',message:r.phrase});
  const control=await clean.dispatch({type:'ask',message:r.phrase});
  const answer=x=>x.history.at(-1);
  assert.equal(answer(candidate).primary,answer(control).primary);
  assert.equal(answer(candidate).text,answer(control).text);
  const proposal=answer(candidate).plan?.adapter;
  if(del.includes(r)){
   assert(!proposal?.recovered);
   for(const t of removed)assert(!JSON.stringify(answer(candidate)).includes(t.id));
  }
  queries.push({deleted:del.includes(r),action:answer(candidate).primary,personal:!!proposal?.used,matched:true});
 }
 const controls={};
 for(const method of names){
  const old=rebuild(method,a.lessons),ideal=rebuild(method,b.lessons);
  assert.deepEqual(old,ideal);
  assert(old.keys.every(k=>!del.some(t=>Continual.key(t.phrase)===k)));
  controls[method]=old.state;
 }
 clean.close();renewed.close();
 return {n,removed:removed.length,active:a.lessons.length,matchedModel:digest(a.adaptive.social),neverSeen:digest(b.adaptive.social),
   memoryBytes:saved.length,controls,queries,ms};
}
(async()=>{
 const checks=[];
 for(const n of live?[10,100]:[10,100,1000]){
  checks.push(await check(n));console.log(prefix,mode,n,'deletion verified');
 }
 fs.writeFileSync(base+'.'+mode+'.forget.json',JSON.stringify(checks));
})().catch(e=>{console.error(e);process.exitCode=1});
