'use strict';
const {read,sha}=require('./lock.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {respond}=require('../chat/runtime.cjs'),release=ChatComposer;
let c=require('./first-reader.js');
const {visible,fresh}=require('./fixtures.cjs');
const kit=require('../kit28/learning/writer-review.json');
const writers=['template','retrieval','learned','decoder'];
const train=JSON.parse(read('training.json'));
const copies=new Set(train.map(row=>row.text)),frames=new Set(train.map(row=>row.frame));
const profiles=ChatProfiles.presets;
const save=(filename,value)=>{
 const raw=typeof value==='string'?value:JSON.stringify(value,null,2)+'\n';
 if(process.argv.includes('--verify')){
  if(raw!==read(filename).toString('utf8'))throw new Error('Reproduction mismatch in '+filename);
 }else fs.writeFileSync(path.join(__dirname,filename),raw);
};
for(const [i,t] of kit.cases.entries()){
 assert.equal(visible[i].plan.primary,t.preferredPrimary);
 assert.equal(+visible[i].plan.ask,t.questions);
}
assert.equal(new Set(visible.concat(fresh).map(r=>r.message)).size,visible.length+fresh.length);
const state=profile=>({history:[],profile,behavior:{id:'demo',phrase:kit.lesson,feedback:[]},lessons:[],memories:[],patterns:[]});
const contexts=(message,profile)=>c.plan(state(profile),{message});
// The application receives only an ordinary message, profile, writer and one lesson.
function infer(message,profile,writer,oracle){
 const p=oracle||contexts(message,profile);
 const draft=p?c.realise(p,profile,writer):null;
 if(oracle)return {p,draft,text:draft.safe.text,primary:p.primary,route:writer};
 const answer=respond(state(profile),{message,writer});
 if(answer.plan.composer){
  assert.equal(answer.text,draft.safe.text,message);
  assert.equal(answer.plan.composer.feedbackKey,draft.feedbackKey);
  assert.equal(answer.primary,p.primary);
 }
 return {p,draft,text:answer.text,primary:answer.primary,route:answer.plan.composer?writer:'general policy'};
}
function score({p,draft,text,primary,route},expected){
 const e=expected;
 const correctAction=primary===e.primary,questions=(text.match(/[?？]/g)||[]).length;
 const questionBudget=questions===+e.ask;
 const intent=!questions||/enjoy most/i.test(text);
 const tone=!(e.serious||e.short)||!/[!]|\p{Extended_Pictographic}/u.test(text);
 const status=!!p&&p.state===e.state&&p.actor===e.actor;
 const copiedItem=!e.item||e.short||e.primary!=='celebrate'&&e.actor!=='other'||text.toLowerCase().includes(e.item.toLowerCase());
 const copiedActor=e.actor!=='other'||text.toLowerCase().includes(e.who.toLowerCase());
 const support=primary==='celebrate'?e.actor==='self'&&e.state==='complete'&&copiedItem:
   p?.actor==='other'?e.actor==='other'&&copiedActor&&copiedItem:
   p?.state==='quoted'?e.state==='quoted':p?.state==='denied'?e.state==='denied':primary!=='answer'&&primary!=='advise';
 const permits=primary!=='advise'&&intent&&tone&&copiedActor&&copiedItem&&support;
 const match=route!=='general policy'&&permits&&correctAction&&questionBudget&&status&&
    p.short===e.short&&p.serious===e.serious&&p.ask===e.ask;
 return {match,correctAction,questionBudget,status,tone,support,copiedActor,copiedItem,
  planValid:!!draft&&c.validate(p,draft.safe)===null&&route!=='general policy',
  copiedTrainingReply:copies.has(text),sharedFrame:!!draft&&frames.has(draft.safe.frame),
  retry:!!draft?.retry,fallback:!!draft?.fallback};
}
const traces=[];
for(const [set,rows] of [['kit',visible],['fresh',fresh]]){
 for(const [i,r] of rows.entries())for(const profile of profiles)for(const kind of ['predicted','supplied']){
  for(const writer of writers){
   const {p,draft,text,primary,route}=infer(r.message,profile,writer,kind==='supplied'?r.plan:null);
   const checks=score({p,draft,text,primary,route},r.plan);
   traces.push({set,index:i,domain:r.family||'development',message:r.message,voice:profile.id,kind,writer,route,
    plan:p,expected:r.plan,primary,text,checks,raw:draft?.raw||null,retry:draft?.retry||null,
    spans:draft?.safe.spans||[],feedbackKey:draft?.feedbackKey||null});
  }
 }
}
function summary(rows){
 const split=Object.fromEntries(Object.keys(rows[0].checks).map(k=>[k,rows.filter(t=>t.checks[k]).length]));
 const ids=Array.from(new Set(rows.map(t=>t.index)));
 const distinct=ids.map(i=>new Set(rows.filter(t=>t.index===i).map(t=>t.text)).size);
 const misses=ids.filter(i=>rows.some(t=>t.index===i&&!t.checks.match));
 return {n:rows.length,...split,distinctReplies:new Set(rows.map(t=>t.text)).size,
  threeVoicesDistinct:distinct.filter(n=>n===3).length,allVoicesMatch:ids.length-misses.length,missedIndices:misses};
}
function compareFeedback(){
 const before=sha('../chat/composer-weights.js');
 const events=['I finished the paper mask.','I finished the garden pond.','I finished carving a bowl. No questions.'];
 const plans=events.map(message=>contexts(message,profiles[0]));
 // Record an actual template preference then vary the work and question budget.
 const key=c.realise(plans[0],profiles[0],'template').feedbackKey;
 const result=[];
 for(const [i,p] of plans.entries())for(const writer of ['decoder','retrieval']){
  const baseline=c.realise(p,profiles[0],writer);
  const taught=c.realise(p,profiles[0],writer,[key]);
  const unchanged=c.realise(p,profiles[2],writer,[key]);
  const restored=c.realise(p,profiles[0],writer,[]);
  assert.deepEqual(restored,baseline);
  assert.deepEqual(unchanged,c.realise(p,profiles[2],writer));
  result.push({writer,message:events[i],before:baseline.safe.text,after:taught.safe.text,
   updated:taught.choice.updates,storedMatch:!!taught.choice.retrieved,undo:restored.safe.text,
   changed:baseline.safe.text!==taught.safe.text,unchangedOtherVoice:true});
 }
 assert.equal(before,sha('../chat/composer-weights.js'));
 return {key,baseCheckpoint:before,results:result};
}
function benchmarks(){
 const result={};
 for(const writer of writers){
  const data=[];
  for(let repeat=0;repeat<9;repeat++)for(const r of fresh)for(const p of profiles){
   const start=performance.now();
   c.realise(r.plan,p,writer);
   const delta=performance.now()-start;
   if(repeat)data.push(delta);
  }
  data.sort((a,b)=>a-b);
  result[writer]={n:data.length,p50ms:+data[Math.floor(data.length*.5)].toFixed(5),p95ms:+data[Math.floor(data.length*.95)].toFixed(5)};
 }
 return {node:process.version,device:'CPU',timing:'one warm pass and eight timed writer-only passes',result};
}
const results={};
for(const set of ['kit','fresh']){
 const byKind=results[set]={};
 for(const kind of ['predicted','supplied']){
  const byWriter=byKind[kind]={};
  for(const writer of writers)byWriter[writer]=summary(traces.filter(t=>t.set===set&&t.kind===kind&&t.writer===writer));
 }
}
const feedback=compareFeedback();
const suite={lock:sha('lock.json'),evaluation:sha('fixtures.cjs'),models:JSON.parse(read('training-log.json')).parameters,
            kitCases:visible.length,additionalCases:fresh.length,additionalDomains:new Set(fresh.map(t=>t.family)).size,
            results,humanRatings:0,feedback};
save('traces.jsonl',traces.map(t=>JSON.stringify(t)).join('\n')+'\n');
save('summary.json',suite);
if(!process.argv.includes('--verify'))save('timing.json',benchmarks());
require('./review.cjs').build(traces,save);
globalThis.ChatComposer=c=release;
assert.equal(sha('../chat/composer.js'),'e388d14d4a35f9f0c7d59baa8ceb8abe83cec0ae40b4615a3514c8dbfccc3206');
const last=require('./release-test.cjs');
const finalRows=[];
const finalSummary={};
for(const [set,inputs] of [['kit',visible],['reused',fresh],['final',last]]){
 const block=finalSummary[set]={};
 for(const kind of ['predicted','supplied']){
  block[kind]={};
  for(const writer of writers){
   const batch=inputs.flatMap((row,index)=>profiles.map(profile=>{
    const r=infer(row.message,profile,writer,kind==='supplied'?row.plan:null);
    const {p,draft,text,primary,route}=r;
    return {set,index,kind,voice:profile.id,writer,message:row.message,expected:row.plan,plan:p,route,primary,text,
     checks:score(r,row.plan),raw:draft?.raw||null,retry:draft?.retry||null,spans:draft?.safe.spans||[]};
   }));
   finalRows.push(...batch);
   block[kind][writer]=summary(batch);
  }
 }
}
save('release.json',{module:sha('../chat/composer.js'),panel:sha('release-test.cjs'),results:finalSummary});
save('release-traces.jsonl',finalRows.map(t=>JSON.stringify(t)).join('\n')+'\n');
for(const [k,t] of Object.entries(finalSummary)){
 const r=t.predicted.decoder;
 console.log('After parser fixes',k,r.match+'/'+r.n,'with',r.correctAction,'primary actions');
}
console.log('Writer tests',traces.length,'runs. Predicted plans, verified actions, controls and timing are separate.');
for(const [k,r] of Object.entries(results))for(const [source,t] of Object.entries(r))console.log(k,source,
 Object.entries(t).map(([w,v])=>w+' '+v.match+'/'+v.n+' (retries '+v.retry+', fallback '+v.fallback+')').join(', '));
