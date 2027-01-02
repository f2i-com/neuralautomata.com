'use strict';
// Post-evaluation replay. Feedback is private to one local lesson, never part of training.
const {start}=require('../chat/runtime.cjs'),assert=require('node:assert/strict');
const errors=require('../results/study.json').sets.blind.filter(r=>!r.expected&&r.used);
async function fresh(d,message,semantic=true){
 await d({type:'new'});
 const {history}=await d({type:'ask',message,semantic});
 return history.at(-1).plan.adapter?.used===true;
}
(async()=>{
 assert.equal(errors.length,2);
 for(const {lesson:phrase,action:primary,message} of errors){
  const memory=new Map(),app=await start({memory}),d=app.dispatch;
  const {id}=(await d({type:'lesson',lesson:{phrase,primary}})).lessons[0];
  assert.equal(await fresh(d,message,false),false);
  assert.equal(await fresh(d,message),true);
  const revised=await d({type:'teachMeaning',id,text:message,same:false});
  const exampleId=revised.lessons[0].meanings[0].id;
  for(const other of [{owner:'guest'},{workspace:'other'},{temporary:true}]){
   assert.equal((await d({type:'load',...other})).lessons.length,0);
   await assert.rejects(d({type:'removeMeaning',id,exampleId,...other}));
  }
  assert.equal(await fresh(d,message),false);
  assert.equal(await fresh(d,phrase),true);
  app.close();
  const restarted=await start({memory}),again=restarted.dispatch;
  assert.equal(await fresh(again,message),false);
  await again({type:'removeMeaning',id,exampleId});
  assert.equal(await fresh(again,message),true);
  restarted.close();
  console.log('Corrected and undone after restart',message);
 }
 const app=await start({memory:new Map()}),d=app.dispatch;
 const phrase='The overnight build passed.',text='Every check on the nightly run came back green.';
 const {id}=(await d({type:'lesson',lesson:{phrase,primary:'celebrate'}})).lessons[0];
 for(const other of ['The overnight build failed.','The overnight build might pass.']){
  assert.equal(await fresh(d,other),false);
  await assert.rejects(d({type:'teachMeaning',id,text:other,same:true}),/scope/);
 }
 assert.equal(await fresh(d,text,false),false);
 assert.equal(await fresh(d,text),true);
 await d({type:'teachMeaning',id,text,same:true});
 assert.equal(await fresh(d,text),true);
 const changed=await d({type:'teachMeaning',id,text,same:false});
 assert.equal(changed.lessons[0].meanings.length,1);
 assert.equal(await fresh(d,text),false);
 await d({type:'forgetLesson',id});
 assert.equal(await fresh(d,phrase),false);
 assert.equal((await d({type:'load'})).lessons.length,0);
 app.close();
 console.log('Scope, feedback, private settings and deletion passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
