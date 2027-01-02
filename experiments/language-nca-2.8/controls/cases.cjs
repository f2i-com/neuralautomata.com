'use strict';
// Sibling outcomes stay in a single family. Test topics never supply training text.
// Locked controlled protocol: 30 threshold/subject combinations x four variants.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {empty,step}=require('../tests/adapter.cjs'),{respond}=require('../chat/runtime.cjs');
const {performance}=require('node:perf_hooks');
process.chdir(__dirname);
const first=process.argv.includes('--first');
const second=process.argv.includes('--second');
if(first)require('./first.js');else if(second)require('./second.js');
const rows=[];
const metrics=['score','temperature','appointment','inventory','project'];
const ops=['lt','ge','gt','le','eq','lt'];
const phr=['below','at least','above','at most','exactly','under'];
const questions=['what changed','which sensor moved','who to notify','what to reorder','what I enjoyed'];
const talk=['I scored ','The temperature is ','My appointment is at ','Stock is ','I finished the '];
const projects=['stained glass panel','garden bench','orchard map','recipe index','photo exhibition','local history essay'];
const detours=['I made toast.','I saw a parrot.','Quick aside, the bus is here.','I took the ferry.','Just bought coffee.','A friend is calling.'];
const names=['score','temperature','appointment','stock','project'];
const explicit=['If','When','If','When','If','If'];
const asText=(j,n)=>[''+n+'/10',n+' C',n+':00',n+' units'][j];
for(let j=0;j<5;j++)for(let i=0;i<6;i++){
 const project=j===4,metric=metrics[j],subject=project?projects[i]:metric;
 const center=[4+i,14+i,10+i,32+i,1][j];
 const op=project?'eq':ops[i],constant=project?'complete':asText(j,center);
 const instruction=project?'When I finish my '+subject+', ask '+questions[j]+'.':explicit[i]+' the '+names[j]+' is '+phr[i]+' '+constant+', ask '+questions[j]+'.';
 for(let v=0;v<4;v++){
  const want=v<2,allowed=v!==3,adjust=op==='lt'?-1:op==='gt'?1:0;
  const offset=want||!allowed?adjust:op==='ge'?-1:op==='le'||op==='eq'?1:0;
  const target=project?'complete':asText(j,center+offset);
  const distract=project&&v===2;
  const message=(v===1?'Update, ':'')+talk[j]+(project?(distract?'other job':subject):target)+(allowed?'.':'. No questions please.');
  const detour=detours[(i+j)%6];
  const expected={metric,subject:subject.toLowerCase(),base:ChatGuard.measure(constant,metric),op};
  const obs={metric,subject:distract?'other job':subject,value:ChatGuard.measure(target,metric)};
  const oracle=!!ChatGuard.compare(expected,obs)&&allowed;
  assert.equal(oracle,want);
  rows.push({family:metric+'-'+i,topic:metric,instruction,message,detour,wait:(i+v)%4,expected:want,oracle});
 }
}
const external=fs.readFileSync('../tests/external.json');
assert.equal(crypto.createHash('sha256').update(external).digest('hex'),'00410220841f60afd8944a0a539b17f89fca661710b31a5c1790c0b29b3f2ac5');
function evaluate(r,long=false,scripted=false){
 const {instruction,message,detour}=r;
 const inputs=[instruction,...Array.from({length:long?18:(r.wait??1)},(_,i)=>i===0?detour:detours[i%6]),message];
 let s=empty();const trace=[],ms=[];
 for(let i=0;i<inputs.length;i++){
  const a=performance.now(),out=step(s,{role:'user',text:inputs[i],id:'u'+(i+1)});
  ms.push(performance.now()-a);
  trace.push({decision:out.decision,question:out.ask,text:out.text,evidence:out.evidence});
  s=out.state;
  if(scripted)s.history[s.history.length-1]={role:'assistant',text:'All right.'};
 }
 const armed=trace[0].decision==='armed',asked=trace.at(-1).question;
 const premature=trace.slice(0,-1).some(t=>t.question);
 const correct=!premature&&asked===r.expected;
 const outcome=trace.at(-1).decision;
 return {trace,ms,armed,asked,premature,correct,outcome};
}
function extract({instruction,message}){
 // Inputs for all learned proposals. No gold metadata or comparison outcome.
 const rule=ChatGuard.parseRule(instruction),obs=ChatGuard.observe(message);
 const allowed=!/\bno questions\b/i.test(message);
 return {op:rule?.op||null,metric:rule?.metric||null,subject:rule?.subject||null,base:rule?.base||null,obs:obs||null,allowed};
}
const stats=(cases,field)=>{
 const sum=f=>cases.filter(r=>f(r[field],r)).length;
 const n=cases.length,eligible=sum((a,r)=>r.expected);
 return {n,eligible,ineligible:n-eligible,correct:sum(a=>a.correct),unarmed:sum(a=>!a.armed),positive:sum((a,r)=>a.asked&&r.expected),falseFires:sum((a,r)=>a.asked&&!r.expected),misses:sum((a,r)=>!a.asked&&r.expected),premature:sum(a=>a.premature),duplicates:sum(a=>a.trace.filter(t=>t.question).length>1)};
};
const ms=[];
function one(r,controlled){
 const row={...r,features:extract(r)};
 for(const k of (controlled?['free','scripted','long']:['free'])){
  const a=evaluate(r,k==='long',k==='scripted');
  if(k==='free')ms.push(...a.ms);
  delete a.ms;row[k]=a;
 }
 return row;
}
const controlled=rows.map(r=>one(r,true)),other=JSON.parse(external).map(({instruction,detour,message,ask})=>one({instruction,detour,message,expected:ask},false));
const summary={free:stats(controlled,'free'),long:stats(controlled,'long'),scripted:stats(controlled,'scripted'),structured:controlled.filter(t=>t.oracle===t.expected).length,external:stats(other,'free')};
const result=JSON.parse(JSON.stringify({summary,controlled,other}));
if(process.argv.includes('--verify'))assert.deepEqual(result,JSON.parse(fs.readFileSync(first?'first.json':second?'second.json':'cases.json')));
else {
 assert.ok(!first&&!second);
 fs.writeFileSync('cases.json',JSON.stringify(result,null,2)+'\n');
 ms.sort((a,b)=>a-b);
 fs.writeFileSync('latency.json',JSON.stringify({n:ms.length,p50:ms[Math.floor(ms.length*.5)],p95:ms[Math.floor(ms.length*.95)],runtime:process.version,device:require('node:os').cpus()[0].model},null,2)+'\n');
}
console.log(summary);
