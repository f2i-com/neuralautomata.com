'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const edition=process.env.ROUTED?'routed':'viewer';
const {start}=require('./'+edition+'/runtime.cjs');
const sample='Dev offered to help Anya. Mira planned to help Anya. Theo helped Anya. Anya lives in Perth. Anya moved to York years ago.';
async function story(text=sample){
 const d=await start();
 const {doc}=await d({type:'read',text,docId:'status-test',revision:4});
 const ask=async question=>(await d({type:'ask',question})).answer;
 return {d,doc,ask};
}
test('the exact five source sentences answer five different questions',async()=>{
 const {doc,ask}=await story();
 assert.deepEqual(doc.timeline.map(e=>e.status),['offer','intention','completed','current','historical']);
 for(const [i,q] of ['Who offered to help Anya?','Who intended to help Anya?','Who actually helped Anya?','Where does Anya live now?','Where did Anya move to?'].entries()){
  const a=await ask(q);
  assert.deepEqual(a.values,[['Dev','Mira','Theo','Perth','York'][i]]);
  assert.equal(a.action,'ANSWER');assert.deepEqual(a.evidence,[doc.timeline[i].id]);
  assert.equal(doc.facts.find(f=>f.id===a.evidence[0]).source.sentence,i+1);assert.ok(a.text.includes(a.values[0]));
 }
});
test('same names and roles across minimal changes',async()=>{
 const rows=[['offered to help','offer'],['planned to help','intention'],['helped','completed'],['did not help','negated'],['might help','conditional'],['reportedly helped','reported']];
 for(const [phrase,status] of rows){
  const {doc,ask}=await story('Mira '+phrase+' Anya.');
  assert.equal(doc.timeline[0].status,status);
  for(const [q,which] of [['Who helped Anya?','completed'],['Who offered to help Anya?','offer'],['Who planned to help Anya?','intention']]){
   const r=await ask(q);assert.deepEqual(r.values,status===which?['Mira']:[],phrase+' / '+q);
   if(status!==which){assert.equal(r.action,'UNKNOWN');assert.deepEqual(r.evidence,[])}
  }
 }
});
test('old move does not establish a home',async()=>{
 const {ask}=await story('Anya moved to York years ago.');
 assert.equal((await ask('Where does Anya live now?')).action,'UNKNOWN');
 assert.deepEqual((await ask('Where did Anya move to?')).values,['York']);
});
test('dates, future intentions and present are independent',async()=>{
 const {ask}=await story('In 2018, Max lived in Lima. Now Max lives in Rome. Max planned to move to Paris.');
 for(const [q,v] of [['Where did Max live in 2018?','Lima'],['Where does Max live?','Rome'],['Where did Max plan to move?','Paris']])assert.deepEqual((await ask(q)).values,[v]);
 assert.deepEqual((await ask('Where did Max move?')).values,[]);
});
test('only confirmed claims can be reviewed, including a typed historical fact',async()=>{
 const {doc,d}=await story();
 const rows=doc.timeline;
 const commit=(ids,revision=4)=>d({type:'approve',image:null,confirmed:true,docId:doc.id,revision,selected:ids});
 for(const e of rows.slice(0,2))await assert.rejects(commit([e.id]));
 await assert.rejects(commit([rows[2].id],5));
 await assert.rejects(commit([rows[2].id,'fake']));
 const r=await commit(rows.slice(2).map(e=>e.id));assert.equal(r.events.length,3);
 const past=r.events.find(e=>e.value==='York');
 assert.equal(past.modality,'historical');assert.equal(past.relation,'past_move');
});
test('review cannot promote an offer by changing a client copy',async()=>{
 const {doc}=await story();const e=doc.timeline[0], f=doc.facts.find(f=>f.id===e.id);
 Object.assign(f,{relation:'helps',modality:'completed',status:'asserted'});
 Object.assign(e,{eligible:true,status:'completed'});
 doc.verification.find(v=>v.id===e.id).decision='keep';
 await assert.rejects(Saved20.apply(doc,{type:'approve',docId:doc.id,revision:doc.revision,selected:[f.id],image:null,confirmed:true}),/eligible|evidence/i);
});
test('passive help preserves direction, accented names and code-point offsets',async()=>{
 const {doc,ask}=await story('🗒️ Zoë was helped by Maël. Éva offered to help Zoë.');
 assert.deepEqual((await ask('Who helped Zoë?')).values,['Maël']);
 for(const f of doc.facts)assert.equal([...doc.text].slice(...f.source.span).join(''),f.wording);
});
test('nested wish remains readable without counting as a visit',async()=>{
 const {ask}=await story('Orla trusts Vera. Vera lives in Sydney. Vera wants to visit Hobart.');
 const a=await ask('Which city does the person Orla trusts want to visit?');
 assert.deepEqual(a.values,['Hobart']);assert.ok(a.text.includes('Hobart'));
 assert.deepEqual((await ask('Where did Vera visit?')).values,[]);
});
test('reading and clearing do not preserve a previous answer',async()=>{
 const {d,ask}=await story();
 await ask('Who helped Anya?');await d({type:'read',text:'Theo offered to help Anya.'});
 assert.equal((await ask('Who helped Anya?')).action,'UNKNOWN');
 await d({type:'clear'});await assert.rejects(ask('Who helped Anya?'));
});
test('FP32 browser replay agrees with stored PyTorch logits',async()=>{
 await start();const checks=require('./results/parity.json');
 let max=0;
 for(const sample of checks){
  const p=Events23.predict(sample.tokens);assert.equal(p.status,sample.label);
  p.logits.forEach((z,i)=>max=Math.max(max,Math.abs(z-sample.logits[i])));
 }
 console.log('PyTorch parity',checks.length,'largest logit error',max);
 // FP32 CUDA and JS accumulate in different precision. Require all labels,
 // a small logit tolerance and the independently checked CPU reconstruction.
 assert.ok(max<0.005);
});
