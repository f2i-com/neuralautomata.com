/* Additional lifecycle checks with simultaneous dispatchers and disposable local images. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {start}=require('../viewer/runtime.cjs');
process.chdir(__dirname);
const save=(d,doc,id,confirmed,revision)=>d({type:'approve',docId:doc.id,revision,selected:[id],image:null,confirmed});
async function teach(d,definition){
 const {proposal:p}=await d({type:'lesson',op:'preview',definition});
 await d({type:'lesson',op:'confirm',lessonId:p.id,confirmed:true});
}
async function test(){
 const rows=[];
 for(const f of require('./cases.json')){
  const primary=await start();
  await teach(primary,f.definition);
  const newReader=await start(),other=await start();
  await teach(other,'A '+f.term+' B means '+(f.inverse?'A helped B.':'B helped A.'));
  const ask=async(d,q)=>(await d({type:'ask',question:q})).answer.values;
  const text=f.teaching+' Leon lives in Lima.';
  const read=async(d,revision)=>(await d({type:'read',docId:'example',revision,text})).doc;
  const first=await read(primary,1);
  await read(other,1);await read(newReader,1);
  const q=f.inverse?'Who helped Tara?':'Who helped Leon?';
  const actor=f.inverse?'Leon':'Tara';
  assert.deepEqual(await ask(primary,q),[actor]);
  assert.deepEqual(await ask(other,q),[]);
  assert.deepEqual(await ask(newReader,q),[]);
  assert.deepEqual(await ask(other,'Who helped '+actor+'?'),[f.inverse?'Tara':'Leon']);
  const home=first.facts.find(x=>x.relation==='lives_in');
  assert(first.reviewable.includes(home.id));
  const second=await read(primary,2);
  await assert.rejects(save(primary,first,home.id,true,1));
  const updated=second.facts.find(x=>x.relation==='lives_in');
  const out=await save(primary,second,updated.id,true,2);
  assert.equal(out.events.length,1);assert.equal(out.events[0].value,'Lima');
  assert.deepEqual(await ask(newReader,q),[]);
  rows.push({id:f.id,concurrentIsolation:true,staleRevisionBlocked:true,explicitHomeControl:true});
 }
 const result={groups:rows.length,rows};
 if(process.argv.includes('--verify'))assert.deepEqual(require('./isolation.json'),result);
 else fs.writeFileSync('isolation.json',JSON.stringify(result,null,2)+'\n');
 console.log(rows.length,'isolated sessions, rejected stale approval, accepted reviewed home');
}
test().catch(e=>{console.error(e);process.exitCode=1});
