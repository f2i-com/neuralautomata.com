/* Fixed comparison on the 1,000 *previously used* 2.0 test families.
   The workers see passage text and ordered questions only. The main thread
   joins labels after both replays. Verify archived outputs without inference. */
'use strict';
const fs=require('node:fs'), path=require('node:path'), zlib=require('node:zlib');
const crypto=require('node:crypto'), assert=require('node:assert/strict');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const file=(...p)=>path.resolve(__dirname,...p);
const load=(...p)=>fs.readFileSync(file(...p));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const dataFile='../language-nca-2.0/runs/data/test.jsonl';
const dataHash='386a3a35188a005aa954ab28ab7bb011ae8571585bb00d056a0953376d0cc508';
const traceFile='results/generated.jsonl.gz',summaryFile='results/generated.json';
const roots={baseline:'../language-nca-2.1/viewer',mini:'viewer'};
const systems=Object.keys(roots);
const panels=['familiar','unfamiliar','combinations','long'];
const skills=['extraction','context','semantic','reasoning','response'];
const metrics=[...skills,'mean','dialogue','withAdditionalCitations'];
const key=(f,spans=true)=>JSON.stringify([f.subjectName,f.relation,String(f.value),f.status,
 ...(spans?[f.source.span,f.subjectSpan,f.objectSpan]:[])]);
const simplify=f=>({id:f.id,subjectName:f.subjectName,relation:f.relation,value:f.value,status:f.status,
 source:{sentence:f.source.sentence,span:f.source.span},subjectSpan:f.subjectSpan,objectSpan:f.objectSpan});
const mean=a=>{assert.ok(a.length);return a.reduce((s,v)=>s+Number(v),0)/a.length};
const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const count=(obj,k,n=1)=>obj[k]=(obj[k]||0)+Number(n);

function hashes(){
 const files=['generated.cjs'];
 for(const [version,root] of Object.entries(roots)){
  const names=['reader','weights','order','motion-weights','motion','walk','replies'];
  if(version==='mini')names.push('semantic','semantic-weights','worker','logic','saved','runtime.cjs');
  for(const k of names)files.push(root+'/'+(k.endsWith('.cjs')?k:k+'.js'));
 }
 return Object.fromEntries(files.map(k=>[k,sha(load(k))]));
}

async function infer({version,inputs}){
 let dispatch;
 if(version==='mini'){
  dispatch=await require('./viewer/runtime.cjs').start({mini:true});
 }else{
  for(const k of ['reader','weights','order','motion-weights','motion','walk','replies']){
   require(file(roots.baseline,k+'.js'));
  }
  let doc,state,metadata;
  dispatch=m=>{
   if(m.type==='read'){
    doc=Reader20.read(m.text);state={};
    metadata={admitted:doc.facts.map(f=>f.id),rows:[]};
    return {doc};
   }
   return {answer:Reading21.answer(doc,state,m.question,{query:()=>({})},metadata,m)};
  };
 }
 assert.equal(typeof globalThis.ReadingNet,'undefined');
 const out=[];
 for(const {text,questions} of inputs){
  const {doc}=await dispatch({type:'read',text});
  const turns=[];
  for(const question of questions){
   const {answer:a}=await dispatch({type:'ask',reader:'graph',mode:'conversation',question});
   turns.push(structuredClone({action:a.action,subject:a.subject,relation:a.relation,value:a.value,
    evidence:a.evidence,path:(a.path||[]).map(h=>h.id),candidates:a.candidates||[],reason:a.reason,
    raw:a.raw||'',final:a.text,fallback:a.fallback||''}));
  }
  out.push({facts:doc.facts.map(simplify),turns});
 }
 return out;
}
function work(version,inputs){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(__filename,{workerData:{version,inputs}});
  worker.once('message',resolve);worker.once('error',reject);
  worker.once('exit',code=>{if(code)reject(new Error('Worker exited with status '+code))});
 });
}
async function replay(worlds,jobs){
 const todo=worlds.flatMap(w=>w.passages.map(p=>({text:p.text,questions:p.turns.map(t=>t.question)})));
 const byVersion=Object.fromEntries(systems.map(s=>[s,Array(todo.length)]));
 const queue=[];
 for(let j=0;j<jobs;j++)for(const version of systems){
  const ids=todo.map((_,i)=>i).filter(i=>Math.floor(i/2)%jobs===j);
  queue.push({version,ids});
 }
 async function run(){
  while(queue.length){
   const {version,ids}=queue.shift();
   const answers=await work(version,ids.map(i=>todo[i]));
   assert.equal(answers.length,ids.length);
   ids.forEach((i,k)=>byVersion[version][i]=answers[k]);
  }
 }
 await Promise.all(Array.from({length:jobs},run));
 let i=0;
 return worlds.map(w=>({id:w.id,panel:w.panel,family:w.family,passages:w.passages.map(p=>{
  const j=i++;
  return {text:p.text,facts:p.facts.map(simplify),
   turns:p.turns.map(({id,pair,question,action,subject,relation,value,evidence,candidates,context,semantic})=>
    ({id,pair,question,action,subject,relation,value,evidence,candidates,context,semantic})),
   baseline:byVersion.baseline[j],mini:byVersion.mini[j]};
 })}));
}

function scoreFacts(gold,pred,counts){
 const facts=pred.filter(f=>f.status!=='unverified');
 count(counts,'rejected',pred.length-facts.length);
 const exact=same(gold.map(f=>key(f)).sort(),facts.map(f=>key(f)).sort());
 count(counts,'passages');count(counts,'exactPassages',exact);
 const dimensions={
  mentions:rows=>rows.flatMap(f=>[String(f.subjectSpan),String(f.objectSpan)]),
  relations:rows=>rows.map(f=>key(f,false)),evidence:rows=>rows.map(f=>key(f))
 };
 for(const [name,fn] of Object.entries(dimensions)){
  const g=new Set(fn(gold)),p=new Set(fn(facts));
  const c=counts[name]??={};
  count(c,'gold',g.size);count(c,'predicted',p.size);count(c,'matched',[...g].filter(v=>p.has(v)).length);
 }
 return exact;
}

function compare(t,a,gold,pred){
 const expected=t.evidence.map(id=>gold.get(id)),actual=a.evidence.map(id=>pred.get(id));
 assert.ok(expected.every(Boolean)&&actual.every(Boolean),'Dangling evidence ID');
 const choices=t.action!=='CLARIFY'||t.candidates.every(x=>a.candidates.includes(x));
 const context=a.action===t.action&&(!t.subject||a.subject===t.subject)&&choices;
 const content=context&&a.value===t.value&&
  (!['ANSWER','UNKNOWN'].includes(t.action)||a.relation===t.relation);
 const proof=content&&same(expected,actual);
 const extra=proof||content&&t.action==='ANSWER'&&same(a.path.map(id=>pred.get(id)),expected)&&
  expected.every(v=>actual.includes(v))&&actual.every(v=>[...gold.values()].includes(v));
 const missing=expected.some(v=>![...pred.values()].includes(v));
 const last=expected.length?JSON.parse(expected.at(-1))[1]:null;
 const check=text=>!!text&&!(last==='location'&&/\blives? in\b/i.test(text))&&
  (t.action!=='ANSWER'||text.toLowerCase().includes(t.value.toLowerCase()))&&
  (t.action!=='CLARIFY'||t.candidates.every(v=>text.includes(v)));
 const raw=proof&&!a.fallback&&check(a.raw),final=proof&&check(a.final);
 const stage=missing?'extraction':!choices||!!t.subject&&a.subject!==t.subject?'reference':
  a.action!==t.action?'action':!content?'relationOrValue':!proof?'proof':!raw?'wording':'passed';
 return {context,proof,extra,content,raw,final,stage};
}

function scoreWorld(w,version,c){
 const extraction=[],context=[],semantic=[],reasoning=[],response=[],dialogue=[],withAdditionalCitations=[];
 const pairs=new Map();
 assert.equal(w.passages.length,2);
 for(const [i,p] of w.passages.entries()){
  const pred=p[version];
  assert.equal(pred.turns.length,p.turns.length);
  extraction.push(scoreFacts(p.facts,pred.facts,c));
  const goldMap=new Map(p.facts.map(f=>[f.id,key(f)])),predMap=new Map(pred.facts.map(f=>[f.id,key(f)]));
  assert.equal(goldMap.size,p.facts.length);assert.equal(predMap.size,pred.facts.length);
  let all=true;
  for(const [j,t] of p.turns.entries()){
   const a=pred.turns[j],v=compare(t,a,goldMap,predMap);
   if(t.context){context.push(v.context);count(c,'context');count(c,'correctContext',v.context)}
   if(i===0)pairs.set(t.pair,{t,v});
   else if(t.semantic){
    const base=pairs.get(t.pair);assert.ok(base);
    const yes=v.proof&&base.v.proof;
    semantic.push(yes);
    const set=base.t.action!==t.action||base.t.value!==t.value?'changed':'stable';
    count(c,set);count(c,set+'Correct',yes);
   }
   reasoning.push(v.proof);response.push(v.raw);withAdditionalCitations.push(v.extra);
   if(!v.proof)all=false;
   count(c,'turns');count(c,'exactTurns',v.proof);count(c,'content',v.content);
   count(c,'exactWithAdditionalCitations',v.extra);
   count(c,'raw',v.raw);count(c,'final',v.final);count(c,'fallback',!!a.fallback);
   count(c,'answered',a.action==='ANSWER');
   count(c,'incorrectAnswers',a.action==='ANSWER'&&!v.proof);
   count(c,'incorrectContent',a.action==='ANSWER'&&!v.content);
   count(c,'answerable',t.action==='ANSWER');
   count(c,'attemptedAnswerable',t.action==='ANSWER'&&a.action==='ANSWER');
   if(['UNKNOWN','UNSUPPORTED'].includes(t.action)){
    count(c,'abstentions');count(c,'correctAbstentions',v.proof);
   }
   if(t.action==='ANSWER'){
    const n='proofLength'+t.evidence.length;
    count(c,n);count(c,n+'Correct',v.proof);
   }
   count(c.firstFailure,v.stage);
   if(v.stage!=='passed'&&!Object.hasOwn(c.examples,v.stage)){
    c.examples[v.stage]={turn:t.id,question:t.question,expected:t.value||t.action,actual:a.final,
      expectedProof:t.evidence.map(id=>p.facts.find(f=>f.id===id).source.sentence),
      actualProof:a.evidence.map(id=>pred.facts.find(f=>f.id===id).source.sentence)};
   }
  }
  dialogue.push(all);count(c,'complete',all);
 }
 const row={extraction:mean(extraction),context:mean(context),semantic:mean(semantic),
  reasoning:mean(reasoning),response:mean(response),dialogue:mean(dialogue),
  withAdditionalCitations:mean(withAdditionalCitations)};
 row.mean=mean(skills.map(k=>row[k]));
 return row;
}

function summarise(rows){
 const out={};
 for(const panel of panels){
  const group=rows.filter(r=>r.panel===panel);assert.equal(group.length,250);
  out[panel]=Object.fromEntries(metrics.map(k=>[k,mean(group.map(r=>r[k]))]));
 }
 out.overall=Object.fromEntries(metrics.map(k=>[k,mean(panels.map(p=>out[p][k]))]));
 return out;
}
function intervals(rows){
 // Resample 250 intact matched families in each panel in every replicate.
 const seed=2206021,draws=10000;
 let state=seed;
 const random=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296};
 const byPanel=panels.map(p=>rows.filter(w=>w.panel===p).map(w=>
  Float64Array.from(metrics.map(k=>w.mini[k]-w.baseline[k]))));
 const reps=metrics.map(()=>new Float64Array(draws));
 for(let i=0;i<draws;i++){
  const acc=new Float64Array(metrics.length);
  for(const group of byPanel)for(let j=0;j<group.length;j++){
   const d=group[Math.floor(random()*group.length)];
   for(let k=0;k<acc.length;k++)acc[k]+=d[k];
  }
  for(let k=0;k<acc.length;k++)reps[k][i]=acc[k]/rows.length;
 }
 return {seed,draws,unit:'family within panel',delta:'mini minus baseline',
  percentile95:Object.fromEntries(metrics.map((m,k)=>{
   const series=reps[k].sort();return [m,[series[250],series[9749]]];
  }))};
}
function score(worlds){
 assert.equal(worlds.length,1000);assert.equal(new Set(worlds.map(w=>w.family)).size,1000);
 const totals=Object.fromEntries(systems.map(s=>[s,{firstFailure:{},examples:{}}]));
 const rows=worlds.map(w=>({id:w.id,panel:w.panel,family:w.family,
  baseline:scoreWorld(w,'baseline',totals.baseline),mini:scoreWorld(w,'mini',totals.mini)}));
 for(const c of Object.values(totals)){
  for(const k of ['mentions','relations','evidence']){
   const x=c[k];x.f1=2*x.matched/(x.gold+x.predicted);
  }
  assert.equal(c.passages,2000);
  assert.equal(c.turns,Object.values(c.firstFailure).reduce((a,b)=>a+b,0));
 }
 const scores=Object.fromEntries(systems.map(s=>[s,summarise(rows.map(r=>({panel:r.panel,...r[s]})))]));
 const delta=Object.fromEntries(metrics.map(k=>[k,scores.mini.overall[k]-scores.baseline.overall[k]]));
 return {totals,scores,delta,intervals:intervals(rows)};
}
function fixtures(){
 const t={action:'ANSWER',subject:'X',relation:'trusts',value:'Y',evidence:['f1']};
 const a={...t,path:['f1'],raw:'X trusts Y.',final:'X trusts Y.'};
 const map=new Map([['f1','["X","trusts","Y"]'],['f2','["Z","helps","X"]']]);
 assert.ok(compare(t,a,map,map).raw);
 assert.ok(!compare(t,{...a,fallback:'unsafe'},map,map).raw);
 assert.ok(!compare(t,{...a,raw:'X trusts Z.'},map,map).raw);
 const plus=compare(t,{...a,evidence:['f1','f2']},map,map);
 assert.ok(plus.extra&&!plus.proof);
 const wrong=new Map(map);wrong.set('f2','["Q","helps","X"]');
 assert.ok(!compare(t,{...a,evidence:['f1','f2']},map,wrong).extra);
 assert.ok(!compare(t,{...a,evidence:[]},map,map).proof);
 const u={...t,value:'',action:'UNKNOWN',evidence:[]};
 assert.ok(!compare(u,{...u,relation:'knows'},map,map).proof);
}

async function main(){
 fixtures();
 const [mode,flag,jobsArg]=process.argv.slice(2);
 if(mode==='--self-test'){console.log('Generated scorer checks passed.');return}
 const parse=b=>b.toString('utf8').trim().split('\n').map(s=>JSON.parse(s));
 if(mode==='--verify'){
  const saved=JSON.parse(load(summaryFile)),packed=load(traceFile);
  assert.equal(saved.dataHash,dataHash);assert.equal(sha(packed),saved.traceSha256);
  for(const [name,expected] of Object.entries(saved.files)){
   if(name.startsWith('../')&&!fs.existsSync(file(name)))continue;
   assert.equal(sha(load(name)),expected,name);
  }
  if(fs.existsSync(file(dataFile)))assert.equal(sha(load(dataFile)),dataHash);
  assert.deepEqual(score(parse(zlib.gunzipSync(packed))),saved.results);
  console.log('Recomputed stored generated results and paired intervals.');return;
 }
 assert.ok(mode==='--run'&&(!flag||flag==='--jobs'),'Use --self-test, --run [--jobs 6] or --verify');
 const jobs=Number(jobsArg||6);assert.ok(Number.isInteger(jobs)&&jobs>=1&&jobs<=6);
 const start=performance.now(),data=load(dataFile),files=hashes();
 assert.equal(sha(data),dataHash);
 const worlds=await replay(parse(data),jobs);
 const packed=zlib.gzipSync(worlds.map(w=>JSON.stringify(w)).join('\n')+'\n',{level:7});
 const results=score(parse(zlib.gunzipSync(packed)));
 assert.deepEqual(hashes(),files);
 const out={version:'generated-2.2',node:process.version,dataHash,files,jobs,worlds:worlds.length,
  seconds:(performance.now()-start)/1000,traceSha256:sha(packed),results};
 fs.writeFileSync(file(traceFile),packed);
 fs.writeFileSync(file(summaryFile),JSON.stringify(out,null,2)+'\n');
 for(const s of systems)console.log(s,results.scores[s].overall);
 console.log('paired',results.intervals.percentile95.mean,'seconds',out.seconds);
}
if(isMainThread)main().catch(e=>{console.error(e);process.exitCode=1});
else infer(workerData).then(x=>parentPort.postMessage(x));
