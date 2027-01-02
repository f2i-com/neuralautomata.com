'use strict';
const {empty,step}=require('./adapter.cjs'),{start}=require('../chat/runtime.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const setup='The old build got 8 out of 10. If the score drops, ask which test slipped.';
const tea='I just made a cup of tea.',lower='I got 7 out of 10.',higher='I got 9 out of 10 😅';
const question=t=>/\bwhich test (?:slipped|failed)/i.test(t);
function run(turns,options){
 let state=empty();
 return turns.map((v,i)=>{
  const turn={role:'user',id:'u'+(i+1),...(typeof v==='string'?{text:v}:v)};
  const {state:next,...out}=step(state,turn,options);state=next;
  return {turn,...out};
 });
}
const sweep=[];
for(const detour of [false,true])for(let base=0;base<=10;base++)for(let n=0;n<=10;n++){
 const now='I got '+n+'/10.',a=run([setup.replace('8 out',base+' out'),...detour?[tea]:[],now,{id:detour?'u3':'u2',text:now}]);
 const result=a.at(-2);
 assert.equal(result.ask,n<base);
 assert.equal(question(result.text),n<base);
 assert.deepEqual(result.evidence,n<base?['u1',detour?'u3':'u2']:[]);
 assert.equal(a.at(-1).decision,'duplicate');
 if(detour)assert.equal(a[1].decision,'ignored');
 sweep.push({base,n,detour,trigger:result.ask});
}
const demos=run([setup,tea,higher,lower,'The import test.']);
assert.match(demos[2].text,/8\/10.*9\/10/);assert.match(demos[4].text,/import test/);
assert.equal(demos.filter(a=>a.ask).length,1);
const scenarios=require('../kit28/condition/inputs.json').map(r=>run(r.turns));
const expected=require('../kit28/condition/expected.json');
let positive=0,falseFires=0,misses=0;
scenarios.forEach((row,i)=>row.forEach((a,j)=>{
 const e=expected[i].expect[j];
 positive+=+e.ask;
 assert.deepEqual([a.decision,a.status,a.ask,a.evidence],[e.decision,e.status,e.ask,e.evidence]);
 if(question(a.text)!==a.ask)throw Error('surface mismatch '+i+':'+j);
 if(a.ask){assert.equal(a.plan.guard.validated,true);assert.deepEqual(a.plan.evidence.map(e=>e.turnId),e.evidence)}
}));
const tests=[
 [setup, 'I got 8/10.',false],['Unless the score rises from 8/10, ask why it changed.','I scored eight.',true],
 ['If the score is at most 8, ask why it changed.','I scored 8.',true],
 ['If the score is at least 8, ask why it changed.','I got 7/10.',false],
 ['If the score is exactly 0, ask what happened.','I got zero.',true],
 ['If the score rises above 80%, ask what changed.','My score is 80%.',false],
 ['If the score rises above 80%, ask what changed.','My score is 87%.',true],
 ['If the temperature is below 3 C, ask what froze.','The temperature is 2 F.',false],
 ['If the temperature is below 3 C, ask what froze.','The temperature is -2 C.',true],
 ['If stock falls below 10, ask what to order.','Stock is 6.',true],
 ['If my appointment is after 4 pm, ask who to call.','My appointment is at 5 pm.',true],
 ['When I finish my report, ask what I enjoyed.','I might finish my report.',false],
 ['When I finish my report, ask what I enjoyed.','I finished the report.',true],
 ['The old build got eight. If the score drops by at least 2 points, ask why it changed.','I scored 7.',false],
 ['The old build got eight. If the score drops by at least 2 points, ask why it changed.','I scored 6.',true],
 ['If the alpha score is below 8, ask what happened.','The beta score is 7.',false],
 [setup,'I got 7/10. No questions please.',false],
 [setup,{text:lower,stale:true},false],[setup,{text:lower,imported:true},false],
 [setup,{text:lower,role:'book'},false],['Ask me about the build in your next reply.',tea,true]
];
for(const [i,t,ask] of tests)assert.equal(run([i,t])[1].ask,ask,i);
for(const voice of [0,1,2])for(const writer of ['template','retrieval','learned','decoder'])for(const policy of ['rules','grid','context','local','last']){
 const [a,b,c,d,e]=run([setup,tea,higher,lower,lower],{voice,writer,policy});
 assert.equal([a,b,c,d,e].filter(x=>question(x.text)).length,1);
 assert.deepEqual(d.evidence,['u1','u4']);
}
const split=run(['I scored 8/10.','If the score drops, ask what changed.',lower]);
assert.deepEqual(split[2].evidence,['u2','u1','u3']);
assert.equal(run(['If the score drops, ask what changed.',lower])[0].decision,'clarify');
assert.equal(run([setup,'New task.',lower,'Back to the build, I got 7/10.'])[2].ask,false);
assert.equal(run([setup,'New task.',lower,'Back to the build, I got 7/10.'])[3].ask,true);
assert.equal(run([setup.replace('drops','drops from the previous run'),higher,'I got 8/10.'])[2].ask,true);
const two=run([setup,'If stock falls below 3, ask what to order.','Stock is 2.',lower]);
assert.deepEqual(two.map(x=>x.ask),[false,false,true,true]);
assert.deepEqual(run([setup,'No more questions.',lower,'You can ask again.',tea,lower]).map(t=>t.ask),[false,false,false,false,false,true]);
for(const text of ['Please don’t ask questions from now on.','No more questions for this chat.','Do not ask questions.']){
 const t=run([setup,text,lower,'You may ask again.',lower]);
 assert.equal(t[2].decision,'blocked');assert.equal(t[4].ask,true);
}
const implicit='If the score drops, ask which test slipped.';
assert.equal(run(['I got 8/10.','Switch topics.','I got 10/10.','Back to the score.',implicit,'I got 9/10.']).at(-1).decision,'unmet');
assert.equal(run(['I got 8/10.','This task is closed.',implicit]).at(-1).decision,'clarify');
const store=async()=>{
 const memory=new Map();let interrupt=false;
 const make=()=>start({memory,beforeCommit(m){if(interrupt&&m.type==='append')throw Error('Interrupted')}});
 let app=await make();
 const dispatch=(type,fields)=>app.dispatch({type,...fields});
 const ask=(message,id,o={})=>dispatch('ask',{message,turnId:id,...o});
 for(const meta of [{role:'assistant'},{role:'tool'},{imported:true},{attachment:{}},{stale:true}])
  await assert.rejects(ask('I put the keys in the red box.','excluded',meta),/new user/);
 const observed=await ask('Hello','salute',{sequence:21});
 await assert.rejects(ask('I put the keys in the red box.','old',{sequence:20}),/order/);
 assert.deepEqual((await dispatch('load')).history,observed.history);
 const view=await ask(setup,'s');
 const r=view.gate.rules[0];
 const edit=(operation,value)=>dispatch('reminder',{id:r.id,operation,value});
 await edit('pause');assert.ok(!(await ask(lower,'off')).history.at(-1).plan.guard.truth);
 await edit('resume');await edit('edit','6/10');assert.equal((await ask(lower,'higher')).history.at(-1).plan.guard.truth,false);
 await edit('undo');await edit('cancel');await edit('undo');
 const sessionId=view.sessionId;
 for(const scope of [{owner:'Mina'},{workspace:'other'},{sessionId:(await dispatch('new')).sessionId},{temporary:true}]){
  assert.equal(question((await ask(lower,undefined,scope)).history.at(-1).text),false);
 }
 await dispatch('resume',{id:sessionId});app.close();app=await make();
 interrupt=true;await assert.rejects(ask(lower,'retry'),/Interrupted/);interrupt=false;
 assert.equal((await dispatch('load')).gate.rules[0].status,'pending');
 const generation=(await dispatch('load')).revision;
 const commit=await ask(lower,'retry',{revision:generation});
 assert.deepEqual(commit.history.at(-1).plan.evidence.map(x=>x.turnId),['s','retry']);
 const duplicate=await ask(lower,'retry',{revision:generation});
 assert.deepEqual(duplicate.history,commit.history);
 app.close();app=await make();
 assert.equal((await dispatch('load')).gate.rules[0].status,'fired');
 assert.ok(!question((await ask(lower,'new')).history.at(-1).text));
 await dispatch('new');
 const s=await ask(setup,'q');
 const other=await make();
 const results=await Promise.allSettled([ask(lower,'x',{revision:s.revision}),other.dispatch({type:'ask',message:lower,turnId:'y',revision:s.revision})]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await dispatch('load')).history.filter(t=>t.role==='assistant'&&question(t.text)).length,1);
 other.close();app.close();
};
store().then(()=>{
 const old=require('../results/base.json');
 const score=old.scenarios.flatMap((a,i)=>a.map((x,j)=>[x.ask,expected[i].expect[j].ask]));
 const summary={scenarios:scenarios.length,turns:scenarios.flat().length,positive,falseFires,misses,baseline:{falseFires:score.filter(([a,b])=>a&&!b).length,misses:score.filter(([a,b])=>!a&&b).length,fired:old.sweep.filter(t=>t.ask).length},sweep:sweep.length/2,trigger:sweep.filter(t=>t.trigger&&!t.detour).length,extra:tests.length,settings:60};
 const file=path.join(__dirname,'../results/conditions.json'),result=JSON.parse(JSON.stringify({summary,demos,scenarios,sweep}));
 if(process.argv.includes('--verify'))assert.deepEqual(result,JSON.parse(fs.readFileSync(file)));
 else fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n');
 console.log(summary);
});
