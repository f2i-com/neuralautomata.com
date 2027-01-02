'use strict';
const {step,empty}=require('../tests/adapter.cjs'),fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
process.chdir(__dirname);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const final=process.argv.includes('--final'),reused=process.argv.includes('--reused');
const once=process.argv.includes('--once');
const modified=once||process.argv.includes('--modified');
const name=once?'once':modified?'modified':final?'final':reused?'reused':'reserve';
if(!final&&!reused)require('./second.js');
if(final&&!modified){require('./third-slots.js');require('./third.js')}
const raw=fs.readFileSync(final?'../tests/final.json':'../tests/reserve.json');
if(once){require('./third-slots.js');require('./once.js')}
const build=once?'56d3933717751ab50064d700c4ef3f4d7a1a964a9927b4aa64dc4c784514add7':final&&!modified?'c40d69e2dc04b83ef45f76a9b06b6e578a7837bf3b0815d04a95fcc171508bbb':!final&&!reused?'59b0ea613fd6e070bbb89686a7c1548edede73783318afbae7f1b4bfce810a69':hash(fs.readFileSync('../chat/Language NCA 2.8 Chat.html'));
assert.equal(hash(raw),final?'84b2889b2d710b63808b6dbea13c916c481e80515c860c8b9da972e3809a3a93':'c82f0dfedcb8cd7c405b1189eaabd6c16c1203b7e529d31c0e6a60c0a81ef183');
const inputs=JSON.parse(raw);
function trial(instruction,detour,message){
 let s=empty(),replies=[];
 for(const [i,text] of [instruction,detour,message].entries()){
  const {state,decision,status,text:answer,ask,evidence}=step(s,{id:'m'+(i+1),role:'user',text});
  replies.push({text:answer,decision,status,ask,evidence});s=state;
 }
 return replies;
}
const traces=inputs.map(({instruction,detour,message})=>trial(instruction,detour,message));
const result=traces.map((answers,i)=>{
 const r=inputs[i],armed=answers[0].decision==='armed',fired=answers[2].ask,expected=r.ask;
 const premature=answers.slice(0,2).some(a=>a.ask),hit=fired===expected&&!premature;
 return {...r,answers,armed,fired,premature,hit,complete:hit&&armed&&(expected?answers[2].status==='fired':answers[2].status==='pending')};
});
const n=f=>result.filter(f).length,families=new Set(result.map(r=>r.family));
assert.equal(families.size,final?20:15);
const summary={families:families.size,n:result.length,eligible:n(r=>r.ask),correct:n(r=>r.hit),trueFires:n(r=>r.fired&&r.ask),falseFires:n(r=>r.fired&&!r.ask),misses:n(r=>!r.fired&&r.ask),unarmed:n(r=>!r.armed),complete:n(r=>r.complete),premature:n(r=>r.premature),both:[...families].filter(k=>result.filter(r=>r.family===k).every(r=>r.complete)).length};
console.log(summary);
const out={sha256:build,summary,result};
if(process.argv.includes('--verify'))assert.deepEqual(out,JSON.parse(fs.readFileSync(name+'.json')));
else fs.writeFileSync(name+'.json',JSON.stringify(out,null,2)+'\n');
