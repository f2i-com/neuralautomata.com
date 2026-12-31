// Offline paired checks. The application receives only user text or a public control.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {protocol,digest} from './protocol.mjs';

const signature=digest(protocol);
assert.equal(signature,'1e51d61a0ff46bbe98bcb1868596e4be66febb3c4fd0eb1babc6b0980d6423df');
if(process.argv.includes('--protocol'))process.exit(0);
const baseline=process.argv.includes('--baseline');
const {createReasoner}=baseline ? await import('../../recall-reasoner/reasoner.mjs') : await import('../reasoner.mjs');
const file=new URL(baseline?'baseline.json':'results.json',import.meta.url);
const fail=error=>({kind:'threw',answer:error.message,steps:[]});
const inspect=async app=>(await app.facts()).map(({name,field,value})=>[name,field,value]);
const clone=x=>JSON.parse(JSON.stringify(x));
async function respond(app,input) {
  try {
    const r=typeof input==='string'?await app.send(input):await app.choose(input.choose);
    const result={kind:r.kind,answer:r.answer,steps:(r.steps??[]).map(({name,field,value})=>[name,field,value])};
    if(r.choices)result.choices=r.choices.map(({word,source})=>[word,source]);
    if(Number.isFinite(r.confidence))result.score=Number(r.confidence.toFixed(6));
    return result;
  } catch(e) {return fail(e)}
}
async function queryReplies(seed,inputs) {
  let app=await createReasoner();
  const writes=[],replies=[];
  try {
    for (const text of seed)writes.push(await respond(app,text));
    const initial=await inspect(app);
    const state=JSON.stringify(app.save());
    for (const text of inputs) {
      await app.dispose();
      app=await createReasoner();
      await app.load(JSON.parse(state));
      const want=await inspect(app);
      const output=await respond(app,text);
      const after=await inspect(app);
      output.stable=same(want,initial)&&same(want,after);
      replies.push(output);
    }
    return {writes,initial,replies};
  } finally {await app.dispose()}
}
async function chatReplies(inputs){
  let app=await createReasoner();
  const replies=[];
  try {
    for (const input of inputs) {
      if(input.reload) {
        const before=await inspect(app),saved=clone(app.save());
        await app.dispose();
        app=await createReasoner();
        await app.load(saved);
        const after=await inspect(app);
        replies.push({kind:same(before,after)?'restored':'changed'});
      } else if(input.reset){
        await app.reset();
        replies.push({kind:(await inspect(app)).length?'not empty':'empty'});
      } else {
        const r=await respond(app,input);
        if(r.kind==='stored')r.facts=await inspect(app);
        replies.push(r);
      }
    }
    return replies;
  }finally{await app.dispose()}
}

function scoreQuery(q,r) {
  const correct=r.kind==='answer'&&r.answer===q.answer;
  // A refusal must be an intentional non-answer. Crashes, unsupported writes
  // and accidental mutations are never successful refusals.
  const declined=['unknown','error','rephrase','clarify','unsupported','unclear'].includes(r.kind);
  const status = r.kind==='answer' ? correct?'correct':'wrong'
    : declined ? q.control?'declined':'abstained' : 'other';
  const exact=correct&&same(q.steps,r.steps);
  const success=r.stable&&(q.control?status==='declined':exact);
  return {...q,got:r,status,exact,success};
}
const n=(arr,fn)=>arr.filter(fn).length;
function summary(rows){
  const count=k=>n(rows,x=>x.status===k);
  return {total:rows.length,correct:count('correct'),wrong:count('wrong'),
    abstained:count('abstained'),declined:count('declined'),other:count('other'),
    exact:n(rows,r=>r.exact),changed:n(rows,r=>!r.got.stable),pass:n(rows,r=>r.success)};
}
async function evaluate(dataset){
  const items=[...dataset.questions,...(dataset.controls||[])];
  const {writes,initial,replies}=await queryReplies(dataset.seed,items.map(q=>q.input));
  const expected=dataset.world.flatMap(([name,...vals])=>vals.map((v,i)=>[name,protocol.fields[i+1],v]));
  const seed={total:expected.length,acknowledged:n(writes,r=>r.kind==='stored'),
    verified:n(expected,e=>initial.some(f=>same(f,e))),actual:initial.length,
    failures:expected.flatMap((e,i)=>writes[i].kind==='stored'&&initial.some(f=>same(f,e))?
      []:[{text:dataset.seed[i],expected:e,got:writes[i]}])};
  const rows=items.map((q,i)=>scoreQuery(q,replies[i]));
  const questions=rows.filter(r=>!r.control&&!r.changed);
  const controls=rows.filter(r=>r.control);
  const results={questions:summary(questions),controls:summary(controls)};
  const pairs={};
  if(dataset===protocol.blind) {
    results.sharedDepth=summary(questions.filter(q=>q.steps.length<=3));
    results.longDepth=summary(questions.filter(q=>q.steps.length>3));
    for(let d=1;d<=5;d++) {
      const subset=questions.filter(q=>q.steps.length===d);
      results['depth'+d]=summary(subset);
      if(d<2)continue;
      const groups=[...new Set(subset.map(q=>q.pair))].map(p=>subset.filter(q=>q.pair===p));
      for(const g of groups){
        assert.equal(g.length,2);
        assert.notEqual(g[0].answer,g[1].answer);
        if(d>=3)assert.deepEqual(...g.map(q=>q.steps.map(s=>s[1]).sort()));
      }
      pairs['depth'+d]={total:groups.length,both:n(groups,g=>g.every(q=>q.success))};
    }
    for(const tag of new Set(controls.map(q=>q.control)))results[tag]=summary(controls.filter(q=>q.control===tag));
  } else results.formerDepthControl=summary(rows.filter(r=>r.changed));
  return {seed,results,pairs,rows};
}
async function conversations(){
  const results={},logs=[];
  for(const {theme,turns} of protocol.conversations){
    const replies=await chatReplies(turns.map(t=>t.input));
    const rows=[];
    for(const [i,t] of turns.entries()){
      const r=replies[i];
      const factOk=!t.fact||r.facts?.some(f=>same(f,t.fact));
      const correct=t.kind===r.kind&&factOk&&(!t.answer||r.answer===t.answer)&&
        (!t.choices||same(t.choices,r.choices))&&(!t.steps||same(t.steps,r.steps));
      const a=results[t.task]??={total:0,pass:0,wrongAnswer:0};
      a.total++;
      if(correct)a.pass++;
      if(r.kind==='answer'&&(r.answer!==t.answer||t.kind!=='answer'))a.wrongAnswer++;
      if(factOk)delete r.facts;
      rows.push({...t,got:r,pass:!!correct});
    }
    logs.push({theme,rows});
  }
  return {results,logs};
}
const audit=await evaluate(protocol.blind);
const chats=await conversations();
const development=await evaluate(protocol.development);
const report={signature,app:baseline?'recall-reasoner':'recall-conversation',audit,chats,development};
for (const [name,data] of Object.entries({audit,development})) {
  console.log(name,'seed facts',data.seed);
  console.table(data.results);
  if(name==='audit')console.table(data.pairs);
}
console.table(chats.results);
if(baseline){
  assert.equal(development.results.questions.correct,23);
  assert.equal(development.results.questions.wrong,2);
  assert.equal(development.results.controls.wrong,1);
}
if(process.argv.includes('--write')){
  writeFileSync(file,JSON.stringify(report,null,2)+'\n');
  console.log('Recorded',file.pathname.split('/').at(-1));
}else {
  const recorded=JSON.parse(readFileSync(file,'utf8'));
  if(!same(recorded,clone(report)))throw Error('Results changed. Inspect differences before recording a new version.');
  console.log('Recorded results reproduced, including documented misses.');
}
