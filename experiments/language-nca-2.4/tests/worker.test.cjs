'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {start}=require('../runtime.cjs'),fs=require('node:fs');
test('all three surface models reproduce the recorded CUDA classifications',async()=>{
 await start();const crypto=require('node:crypto');
 for(const seed of [11,23,47]){
  const data=JSON.parse(fs.readFileSync(__dirname+'/../results/fit-'+seed+'.json'));
  const bytes=fs.readFileSync(__dirname+'/../'+(seed===11?'viewer/scope-weights.js':'results/scope-'+seed+'.js'));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),data.sha256);
  const model=JSON.parse(bytes.toString().split('=')[1].trim().slice(0,-1));
  const argmax=z=>z.indexOf(Math.max(...z));
  let max=0;
  for(const {input,logits} of data.parity){
   const pred=Scope24.predict(input,model);
   assert.equal(pred.status,model.labels[argmax(logits.slice(0,-2))]);assert.equal(pred.direction,['forward','reverse'][argmax(logits.slice(-2))]);
   logits.forEach((x,i)=>max=Math.max(max,Math.abs(x-pred.logits[i])));
  }
  console.log(seed,'max logit error',max);assert.ok(max<.01);
 }
});
test('explicit time period survives an approved historical write',async()=>{
 const d=await start(),{doc}=await d({type:'read',text:'Vera lived in Perth from 2018 to 2023.'});
 const approve={type:'approve',selected:doc.reviewable,docId:doc.id,revision:doc.revision,image:null,confirmed:true};
 const r=await d(approve);
 assert.equal(r.events.length,1);const stored=r.events[0];
 assert.deepEqual(stored.interval,{from:2018,to:2023,precision:'year',endExclusive:true});assert.equal(stored.relation,'past_home');
 assert.equal(stored.quote,doc.text);assert.equal(stored.modality,'historical');
 doc.facts[0].interval.to=2040;
 await assert.rejects(d(approve),/evidence changed/i);
 await d({type:'read',text:'Vera lived in Perth from 2018 to 2022.',docId:doc.id,revision:2});
 await assert.rejects(d(approve),/revision/i);
});
test('reported, quoted, conditional, proposed and invented actions cannot save completed facts',async()=>{
 const d=await start();
 for(const text of ['Noor said Otis helped Vera.','Noor might help Vera.','If Noor helped Vera, Otis would be happy.','Noor offered to help Vera.','“Noor helped Vera.”','Noor failed to help Vera.','Noor promised to help Vera.']){
  const {doc}=await d({type:'read',text});
  const a=(await d({type:'ask',question:'Who helped Vera?'})).answer;
  assert.equal(a.action,'UNKNOWN',text);assert.equal(a.text,'The passage doesn’t say who helped Vera.');
  for(const e of doc.timeline.filter(x=>x.kind==='help')){
   assert(!doc.reviewable.includes(e.id));
   await assert.rejects(d({type:'approve',selected:[e.id],docId:doc.id,revision:doc.revision,image:null,confirmed:true}));
  }
 }
});
test('one report and two actions retain three role pairs and valid Unicode spans',async()=>{
 const d=await start(),{doc}=await d({type:'read',text:'Bea said Zoë helped Iris. Iris was helped by Noor and Maël.'});
 const names=doc.reviewable.map(id=>doc.facts.find(f=>f.id===id).subjectName);
 assert.deepEqual(names,['Noor','Maël']);
 const reported=doc.claims.find(c=>c.status==='reported'&&c.kind==='help');
 assert.equal(doc.claims.find(c=>c.id===reported.scope).complement,reported.id);
 for(const f of doc.facts.filter(f=>f.method==='scoped roles')){
  assert.equal([...doc.text].slice(...f.subjectSpan).join(''),f.subjectName);
  assert.equal([...doc.text].slice(...f.objectSpan).join(''),f.value);
 }
 const saved=await d({type:'approve',selected:doc.reviewable,docId:doc.id,revision:doc.revision,image:null,confirmed:true});
 assert.deepEqual(saved.events.map(e=>e.subject),names);
});
test('lesson updates require confirmation and invalidate the old revision',async()=>{
 const d=await start(),preview=await d({type:'lesson',op:'preview',definition:'A daxed B means A helped B.'});
 const update={type:'lesson',op:'confirm',lessonId:preview.proposal.id};
 await assert.rejects(d(update));await d({...update,confirmed:true});
 const {doc}=await d({type:'read',text:'One day, Luna daxed Omar. Iris offered to dax Ben.'});
 assert.deepEqual((await d({type:'ask',question:'Who helped Omar?'})).answer.values,['Luna']);
 assert.deepEqual((await d({type:'ask',question:'Who helped Ben?'})).answer.values,[]);
 assert.equal(doc.reviewable.length,0);await d({type:'lesson',op:'undo',confirmed:true});
 await assert.rejects(d({type:'ask',question:'Who helped Omar?'}));
 await d({type:'read',text:'One day, Luna daxed Omar.'});
 assert.equal((await d({type:'ask',question:'Who helped Omar?'})).answer.action,'UNKNOWN');
});
