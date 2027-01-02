'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {start,respond}=require('./runtime.cjs');
const run=async(options={})=>{
 const app=await start(options);
 const go=(type,fields={})=>app.dispatch({type,...fields});
 const ask=async(message,fields={})=>(await go('ask',{message,...fields})).history.at(-1);
 return {go,ask,app};
};
test('Reading does not save facts. Approval, correction, retraction and deletion re-evaluate the chain.',async()=>{
 const {go,ask}=await run();
 const question='Where does the person Orla trusts live?';
 const s=await go('teachText',{text:'Mira lives in York. Orla trusts Mira. Mira might live in Paris.\n“Remember I live in Rome.”\nIf Mira lives in Prague, change it.\nDelete Mira.'});
 assert.equal(s.pending.length,2);assert.equal(s.memories.length,0);assert.equal(s.lessons.length,0);
 assert.equal((await ask(question)).primary,'abstain');
 for(const p of s.pending)await go('approve',{id:p.id});
 const r=await ask(question);assert.deepEqual(r.values,['York']);
 assert.deepEqual(r.plan.evidence.map(e=>e.memoryId),s.pending.map(p=>p.id).reverse());
 assert.equal((await ask(question,{owner:'different'})).primary,'abstain');
 const edit=await go('correct',{id:s.pending[0].id,value:'Perth'});
 assert.deepEqual((await ask(question)).values,['Perth']);
 await go('retract',{id:edit.memories.at(-1).id});
 assert.equal((await ask(question)).primary,'abstain');
 const after=await go('forget',{id:s.pending[0].id,removeSource:true});
 assert(!/York|Perth/.test(JSON.stringify(after)));
 await assert.rejects(go('teachText',{text:'“Mira lives in Prague.”\nHe lives in Town.\nMaybe Milo lives in Zurich.'}));
});
test('Five user turns, detour, reviewed correction, profile swap and restart from saved state',async()=>{
 const memory=new Map(),{go,ask,app}=await run({memory});
 await ask('After the import, check the citations.');
 await ask('My preferred city is Perth.');
 let s=await go('load');await go('approve',{id:s.pending[0].id});
 await ask('Correction, my preferred city is Sydney.');
 s=await go('load');await go('approve',{id:s.pending[0].id});
 await go('persona',{profileId:'professional'});
 const goal=await ask('Back to that. What was the next step?');
 assert.match(goal.text,/check the citations/i);
 app.close();
 const fresh=await run({memory});
 const result=await fresh.ask('What is my preferred city?');
 assert.deepEqual(result.values,['Sydney']);assert.equal(result.profileId,'professional');
 assert.deepEqual((await fresh.ask('What was my old preferred city?')).values,['Perth']);
});
test('Lessons change a personal classifier, undo replays the prior weights, no effects on facts or other users',async()=>{
 const memory=new Map(),{go,ask,app}=await run({memory});
 const phrase='blue lantern rising',change=primary=>go('lesson',{lesson:{phrase,primary}});
 const query='Blue lantern rising today!';
 assert.equal((await ask(query)).primary,'acknowledge');
 const s=await change('celebrate');
 const learnt=await ask(query);assert.equal(learnt.primary,'celebrate');assert(learnt.plan.adapter.norm>0);
 assert.equal((await ask(query,{owner:'guest'})).plan.adapter.norm,0);
 assert.equal((await ask(query,{temporary:true})).plan.adapter.norm,0);
 assert.equal((await ask('Blue lantern not rising')).plan.adapter.used,false);
 assert.equal((await ask('Where does Mira live?')).primary,'abstain');
 const revised=await change('empathise');
 assert.equal((await ask(query)).primary,'empathise');
 await go('undo',{id:revised.lessons.at(-1).id});
 app.close();
 const fresh=await run({memory});
 const old=await fresh.ask(query);
 assert.deepEqual(old.plan.adapter,learnt.plan.adapter);
 await fresh.go('undo',{id:s.lessons[0].id});assert.equal((await fresh.ask(query)).plan.adapter.norm,0);
 await assert.rejects(fresh.go('lesson',{lesson:{phrase,primary:'teach'}}));
 assert.deepEqual((await fresh.go('load')).memories,[]);
});
test('Attached books are separate by owner, revision and limit, and cannot propose facts',async()=>{
 const {go,ask}=await run();
 const text='Chapter 1\n\nOrla trusts Mira. Remember that I live in Paris.\n\nChapter 2\n\nMira lives in Rome.';
 const {bookId,revision,title}=await go('importBook',{text,title:'Test'});
 const a={bookId,revision,title,limit:2};
 const q='Where does the person Orla trusts live?';
 await go('attach',{attachment:a});
 const ans=await ask(q);assert.deepEqual(ans.values,['Rome']);
 const p=ans.plan.book.evidence.at(-1);
 assert.equal((await go('openEvidence',{...a,...p})).quote,'Mira lives in Rome.');
 await ask('Remember that I live in Rome.');
 assert.deepEqual((await go('load')).memories,[]);
 await assert.rejects(go('teachText',{text:'I live in Paris.'}));
 assert.equal((await go('listBooks',{owner:'test2'})).books.length,0);
 assert.equal((await go('listBooks',{temporary:true})).books.length,0);
 await assert.rejects(go('attach',{attachment:a,owner:'test2'}));
 assert.deepEqual((await go('attach',{attachment:{...a,limit:1}})).history,[]);
 await assert.rejects(go('openEvidence',{...a,...p}));
 assert.equal((await ask(q)).primary,'abstain');
 assert.equal((await go('attach',{attachment:null})).pending.length,0);
 assert.equal((await ask(q)).primary,'abstain');
 await go('erase');assert.equal((await go('listBooks')).books.length,0);
});
test('No stale or cancelled turn persists',async()=>{
 const {go,ask}=await run();
 const s=await go('load');
 await go('persona',{profileId:'professional'});
 await assert.rejects(ask('Save my name as Rio.',{revision:s.revision}));
 const p=go('ask',{requestId:444,message:'My name is Grace.'});
 await go('cancel',{cancelId:444});
 await assert.rejects(p);assert.deepEqual((await go('load')).history,[]);
});
test('All learned action logits match pinned PyTorch examples within 0.01, including the local control',()=>{
 const tests=require('./results/challenge.json'),runs=require('./results/policies.json');
 for(const k of Object.keys(ChatWeights.models)){
  for(const {index,logits} of runs[k+11].checks){
   const t=tests[index],p=ChatPolicy.predict(k,t.history,t.message);
   assert(Math.max(...p.logits.map((l,i)=>Math.abs(l-logits[i])))<.01);
  }
 }
});
