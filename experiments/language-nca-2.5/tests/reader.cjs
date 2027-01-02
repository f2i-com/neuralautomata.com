'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {start}=require('../runtime.cjs');
test('Time, addressees, witnesses, nested listeners, private views and narrative fact',async()=>{
 const dispatch=await start();
 const text='At noon, Mira told Leo that Finn helped Iris. At dawn, Ada told Sam that Bea told Pat that Theo helped Iris. Bo overheard Mira. Leo believes Finn helped Iris. In fact, Noor helped Iris.';
 const {doc}=await dispatch({type:'read',text,docId:'roles',revision:1});
 async function ask(question,values,sentences){
  const {answer:a}=await dispatch({type:'ask',question});
  assert.deepEqual([a.action,a.values],[values.length?'ANSWER':'UNKNOWN',values],question);
  assert.deepEqual([...new Set(a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence))].sort(),sentences,question);
 }
 await ask('Who spoke first?',['Ada'],[1,2]);
 await ask('Who spoke last?',['Mira'],[1,2]);
 await ask('Who did Ada say Bea told?',['Pat'],[2]);
 await ask('Who did Ada say Bea said helped Iris?',['Theo'],[2]);
 await ask('Who did Bea tell?',[],[]);
 await ask('Who heard that Finn helped Iris?',['Leo','Bo'],[1,3]);
 await ask('Who did Mira tell that Finn helped Iris?',['Leo'],[1]);
 await ask('Who believes Finn helped Iris?',['Leo'],[4]);
 await ask('Who actually helped Iris?',['Noor'],[5]);
 assert.equal(doc.reviewable.length,1);
 assert.equal(doc.facts.find(f=>f.id===doc.reviewable[0]).subjectName,'Noor');
 for(const f of doc.facts.filter(x=>x.method==='discourse')){
  await assert.rejects(dispatch({type:'approve',selected:[f.id],docId:'roles',revision:1,confirmed:true}),/verified/);
 }
 const edit=await dispatch({type:'read',docId:'roles',revision:2,text:text.replace('At dawn','At dusk').replace('Noor helped Iris','Iris rested')});
 assert.equal(edit.doc.reviewable.length,0);
 assert.deepEqual((await dispatch({type:'ask',question:'Who spoke first?'})).answer.values,['Mira']);
 assert.equal((await dispatch({type:'ask',question:'Who actually helped Iris?'})).answer.action,'UNKNOWN');
});
test('A change of mind is scoped to the holder and claim',async()=>{
 const d=await start();
 const {doc}=await d({type:'read',text:'Mira believes Ada helped Sam. Leo believes Ada helped Sam. Mira believes Finn helped Sam. Later Mira doubts Ada helped Sam.'});
 assert.deepEqual(doc.discourse.stances.map(t=>t.active),[false,true,true,true]);
 for(const [question,values] of [['Who believes Ada helped Sam?',['Leo']],['Who doubts Ada helped Sam?',['Mira']],['Who does Mira believe helped Sam?',['Finn']],['Who actually helped Sam?',[]]]){
  assert.deepEqual((await d({type:'ask',question})).answer.values,values);
 }
});
test('All trained speech heads match the archived CPU logits',async()=>{
 globalThis.self=globalThis;
 require('../viewer/scope.js');require('../viewer/discourse.js');
 for(const seed of [11,23,47]){
  require(seed===11?'../viewer/speech-weights.js':'../results/speech-'+seed+'.js');
  const meta=require('../results/fit-'+seed+'.json');
  for(const c of meta.checks){
   const y=Discourse25.predict(c.input,SpeechWeights);
   assert.equal(y.logits.length,c.logits.length);
   y.logits.forEach((v,i)=>assert(Math.abs(c.logits[i]-v)<.0001));
  }
 }
});
