/* Test the separately sealed preview, then repeat the four earlier panels as regressions.
   Pass no labels or outcomes to the worker. */
'use strict';
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const load=f=>JSON.parse(fs.readFileSync(f));
const unique=a=>[...new Set(a)].sort();
const sources={stress:'stress/panel.json',blind:'blind/panel.json',travel:'../language-nca-2.1/movement-heldout/panel.json',conversation:'../language-nca-2.1/independent/panel.json',archive:'../language-nca-2.0/independent/panel.json'};
async function replay({variant,docs}){
 const run=[];
 let d;
 if(variant==='previous'){
  for(const k of ['reader','weights','order','motion-weights','motion','walk','replies'])require('../language-nca-2.1/viewer/'+k+'.js');
  let doc,state;
  d=async msg=>{
   if(msg.type==='read'){doc=Reader20.read(msg.text);state={};return {doc}}
   return {answer:Reading21.answer(doc,state,msg.question,{query:()=>({})},{admitted:doc.facts.map(f=>f.id),rows:[]})};
  };
 }else{
  const runtime=require(variant==='preview'?'./runs/preview/runtime.cjs':'./viewer/runtime.cjs');
  if(variant==='supervised'){
   await runtime.start({mini:true});require('./results/supervised.js');
   d=await runtime.start({mini:true,verifier:Semantic22.create(MeaningWeights)});
  }else d=await runtime.start({mini:true,noVerifier:variant==='without'});
 }
 for(const {text,questions} of docs){
  const {doc}=await d({type:'read',text});
  for(const question of questions){
   const {answer:a}=await d({type:'ask',question});
   const evidence=a.evidence.map(id=>doc.facts.find(f=>f.id===id));
   run.push({text:a.text,subject:a.subject,relation:a.relation,action:a.action,values:unique(a.values?.length?a.values:a.value?[a.value]:[]),
    candidates:a.candidates||[],sentences:[...new Set(evidence.map(f=>f.source.sentence))].sort((a,b)=>a-b),learned:evidence.some(f=>f.method==='argument model')});
  }
 }
 return run;
}
function check(gold,x){
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const content=x.action===gold.action&&same(x.values,unique(gold.values?.length?gold.values:gold.value?[gold.value]:[]))&&
   (!gold.relation||x.relation===gold.relation)&&(!gold.subject||gold.subject===x.subject)&&(gold.candidates||[]).every(c=>x.candidates.includes(c));
 return {...x,content,exact:content&&same(x.sentences,gold.sentences)};
}
function count(samples,variant){
 const n=f=>samples.filter(r=>f(r[variant])).length;
 return {turns:samples.length,exact:n(x=>x.exact),answered:n(x=>x.action==='ANSWER'),wrong:n(x=>x.action==='ANSWER'&&!x.content),learned:n(x=>x.learned),
   complete:Object.values(Object.groupBy(samples,r=>r.story)).filter(g=>g.every(r=>r[variant].exact)).length};
}
async function main(){
 const locked=load('results/preview-build.json');
 assert.equal(locked.sha,'f0d298aa85f62f033eae098883d9054707a05631d56f401ebe8a987d22451da4');
 for(const [k,v] of Object.entries(locked.sources))assert.equal(hash(fs.readFileSync('runs/preview/'+k)),v);
 assert.equal(hash(fs.readFileSync(sources.stress)),'c0f3ddb85c099b7ac5a2bdd274b2dd79b077edb68b0533975af77b27b30e0338');
 const report={preview:locked.sha,script:hash(fs.readFileSync(__filename)),panels:{}};
 for(const [name,src] of Object.entries(sources)){
  const panel=load(src),docs=panel.map(d=>({text:d.text,questions:d.turns.map(t=>t.question)}));
  const rows=panel.flatMap(doc=>doc.turns.map((gold,j)=>({story:doc.id,family:doc.family,turn:j+1,gold})));
  const exp=report.panels[name]={source:hash(fs.readFileSync(src)),runs:{}};
  for(const variant of (name==='stress'?['previous','without','supervised','mini','preview']:['mini','preview'])){
   const answers=await new Promise((resolve,reject)=>new Worker(__filename,{workerData:{docs,variant}}).once('message',resolve).once('error',reject));
   assert.equal(answers.length,rows.length);
   rows.forEach((r,i)=>r[variant]=check(r.gold,answers[i]));
   exp.runs[variant]=count(rows,variant);
  }
  if(name!=='stress')assert.equal(exp.runs.mini.exact,load('results/dialogues.json').panels[name].runs.mini.exact);
  else{
   const {paired}=require('../language-nca-2.1/evaluate.cjs');
   const groups=[...new Set(rows.map(r=>r.family))];
   exp.relativeTo={};
   for(const control of ['previous','without','supervised','mini']){
    const pt=paired(rows.map(r=>({id:r.story,cluster:groups.indexOf(r.family)+1,baseline:{score:r[control]},candidate:{score:r.preview}})));
    delete pt.clusters;exp.relativeTo[control]=pt;
   }
   exp.categories=Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.gold.category)).map(([k,a])=>[k,Object.fromEntries(Object.keys(exp.runs).map(v=>[v,count(a,v)]))]));
  }
  exp.gained=rows.filter(r=>r.preview.exact&&!r.mini.exact).length;exp.lost=rows.filter(r=>r.mini.exact&&!r.preview.exact).length;
  const b=zlib.gzipSync(rows.map(r=>JSON.stringify(r)).join('\n')+'\n',{level:8});
  fs.writeFileSync('results/extra-'+name+'.jsonl.gz',b);exp.trace=hash(b);
  console.log(name,Object.entries(exp.runs).map(([k,v])=>[k,v.exact,v.wrong,v.learned]),exp.gained,exp.lost);
 }
 fs.writeFileSync('results/extension.json',JSON.stringify(report,null,2)+'\n');
}
if(isMainThread)main().catch(e=>{console.error(e);process.exitCode=1});
else replay(workerData).then(r=>parentPort.postMessage(r));
