'use strict';
// Exercise the real worker, retaining the same personal readout as a second
// approval is made. Only conversational context is cleared between probes.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {start}=require('../chat/runtime.cjs');
async function check(){
 const memory=new Map();
 let app=await start({memory});
 const run=(type,params={})=>app.dispatch({type,...params});
 const log=[];
 const teach=async(phrase,primary)=>{
  const state=await run('lesson',{lesson:{phrase,primary}});
  return state.lessons.at(-1);
 };
 let a,b,c;
 const step=async(label,n,first,second)=>{
  const before=await run('load');
  assert.equal(before.learning.active,n);
  const rows=[];
  for(const [message,expected] of [
   ['The copper kettle sings',first],['The copper kettle is singing',first],
   ['The copper kettle leaks',second],['The copper kettle is leaking',second],
   ['The copper kettle is boiling',null],['The copper kettle broke',null]
  ]){
   await run('new');
   const reply=(await run('ask',{message})).history.at(-1);
   const proposal=reply.plan.adapter;
   assert.equal(proposal?.used?proposal.primary:null,expected,label+' • '+message);
   const stable=id=>!id?null:id===a.id?'sing':id===b?.id?'leak':id===c?.id?'revised':'unexpected source';
   if(!second)assert(!proposal?.candidates.some(l=>l.id===b?.id));
   if(message.endsWith('broke'))assert.equal(reply.primary,'empathise');
   const chosen=stable(proposal?.sourceId);
   if(proposal?.used)assert(![null,'unexpected source'].includes(chosen));
   rows.push({message,expected,raw:proposal?.raw??null,approved:chosen,used:!!proposal?.used,method:proposal?.method,
     candidateIds:proposal?.candidates.map(l=>stable(l.id)),action:reply.primary,text:reply.text});
  }
  const after=await run('load');
  assert.equal(after.learning.updates,before.learning.updates,'probe changed weights');
  log.push({label,active:n,updates:before.learning.updates,norm:+before.learning.norm.toFixed(8),rows});
 };
 a=await teach('The copper kettle sings','celebrate');
 await step('one lesson',1,'celebrate',null);
 b=await teach('The copper kettle leaks','empathise');
 await step('two lessons',2,'celebrate','empathise');
 c=(await run('changeLesson',{id:a.id,primary:'close'})).lessons.at(-1);
 await step('change earlier lesson',2,'close','empathise');
 await run('undo',{id:c.id});
 await step('undo change',2,'celebrate','empathise');
 assert.deepEqual(log[3].rows,log[1].rows);
 app.close();app=await start({memory});
 await step('restart',2,'celebrate','empathise');
 assert.deepEqual(log[4].rows,log[1].rows);
 await run('forgetLesson',{id:b.id});
 app.close();app=await start({memory});
 await step('forget leak and restart',1,'celebrate',null);
 assert.deepEqual(log[5].rows,log[0].rows);
 assert.equal(log[5].norm,log[0].norm);
 app.close();
 const file=__dirname+'/sequence.json';
 if(process.argv.includes('--verify'))assert.deepEqual(log,JSON.parse(fs.readFileSync(file)));
 else fs.writeFileSync(file,JSON.stringify(log,null,2)+'\n');
 console.log('36 worker probes, two simulated storage restarts and no inference updates.');
}
check().catch(e=>{console.error(e);process.exitCode=1});
