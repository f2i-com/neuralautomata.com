/* Exact paired dialogue comparisons. Inference workers receive text and unlabelled questions only. */
'use strict';
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const load=f=>JSON.parse(fs.readFileSync(f));
const ordered=a=>[...new Set(a)].sort();
async function infer({variant,docs}){
 const old=variant==='previous';
 const full=['full','decoder','hybrid','grid','plain','passage','template'].includes(variant);
 let d;
 if(old){
  const dir='../language-nca-2.1/viewer/';
  for(const k of ['reader','weights','order','motion-weights','motion','walk','replies'])require(dir+k+'.js');
  let doc,state,metadata;
  d=async m=>{
   if(m.type==='read'){
    doc=Reader20.read(m.text);
    state={};metadata={rows:[],admitted:doc.facts.map(f=>f.id)};
    return {doc};
   }
   return {answer:Reading21.answer(doc,state,m.question,{query:()=>({})},metadata),state};
  };
 }else{
  const {start}=require('./viewer/runtime.cjs');
  if(variant==='supervised'){
   await start({mini:true});
   require('./results/supervised.js');
   d=await start({mini:true,verifier:Semantic22.create(MeaningWeights)});
  }else d=await start({mini:!full,noVerifier:variant==='without'});
 }
 const mode=['decoder','template'].includes(variant)?variant:'conversation';
 const reader=['hybrid','grid','plain','passage'].includes(variant)?variant:'graph';
 const rows=[];
 for(const {text,questions} of docs){
  const {doc}=await d({type:'read',text});
  for(const question of questions){
   const {answer:a,state}=await d({type:'ask',reader,question,mode,ticks:4});
   const evidence=a.evidence.map(id=>{
    const f=doc.facts.find(f=>f.id===id);
    assert.ok(f&&Reader20.supported(doc,f),id);
    return [id,f.source.sentence,f.source.span,f.relation,f.subjectName,f.value];
   });
   if(a.action==='ANSWER')assert.ok(evidence.length);
   const snapshot={...state};delete snapshot.reader;
   const values=ordered(a.values?.length?a.values:a.value?[a.value]:[]);
   rows.push({action:a.action,subject:a.subject,relation:a.relation,values,
    candidates:a.candidates||[],sentences:[...new Set(evidence.map(e=>e[1]))].sort((a,b)=>a-b),evidence,
    text:a.text,reason:a.reason,state:hash(JSON.stringify(snapshot)),route:(a.path||[]).map(h=>h.id),
    learned:a.evidence.some(id=>doc.facts.find(f=>f.id===id).method==='argument model'),
    ...(mode==='decoder'?{draft:a.draft,fallback:a.fallback}:{})});
  }
 }
 return rows;
}
const dispatch=(variant,docs)=>new Promise((resolve,reject)=>{
 const w=new Worker(__filename,{workerData:{variant,docs}});
 w.once('message',resolve);w.once('error',reject);
});
function score(g,x){
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const content=g.action===x.action&&(!g.relation||g.relation===x.relation)&&(!g.subject||g.subject===x.subject)&&
   eq(ordered(g.values?.length?g.values:g.value?[g.value]:[]),x.values)&&(g.candidates||[]).every(c=>x.candidates.includes(c));
 return {...x,content,exact:content&&eq(g.sentences,x.sentences)};
}
function counts(rows){
 const n=fn=>rows.filter(fn).length;
 const byStory=Object.groupBy(rows,r=>r.story);
 return {turns:rows.length,exact:n(r=>r.exact),content:n(r=>r.content),answerable:n(r=>r.gold.action==='ANSWER'),
   answered:n(r=>r.action==='ANSWER'),correct:n(r=>r.exact&&r.action==='ANSWER'),incorrectContent:n(r=>!r.content&&r.action==='ANSWER'),
   learnedEvidence:n(r=>r.learned),fallbacks:n(r=>r.fallback),complete:Object.values(byStory).filter(a=>a.every(r=>r.exact)).length};
}
function paired(traces,control){
 const grouped=Object.values(Object.groupBy(traces,t=>t.family)).map(a=>[a.length,a.reduce((v,r)=>v+r.mini.exact-r[control].exact,0)]);
 let seed=220022;
 const diffs=Array.from({length:10000},()=>{
  let n=0,s=0;
  for(let i=0;i<grouped.length;i++){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   const [k,d]=grouped[Math.floor(seed*grouped.length/4294967296)];n+=k;s+=d;
  }
  return s/n;
 }).sort((a,b)=>a-b);
 return {gained:traces.filter(x=>x.mini.exact&&!x[control].exact).length,lost:traces.filter(x=>!x.mini.exact&&x[control].exact).length,groups:grouped.length,interval:[diffs[249],diffs[9749]]};
}
async function main(){
 const lock=load('results/freeze.json');
 const validate=()=>{for(const [f,d] of Object.entries(lock.files))assert.equal(hash(fs.readFileSync(f)),d,f)};
 validate();
 const files={blind:'blind/panel.json',conversation:'../language-nca-2.1/independent/panel.json',travel:'../language-nca-2.1/movement-heldout/panel.json',archive:'../language-nca-2.0/independent/panel.json'};
 const out={script:hash(fs.readFileSync(__filename)),panels:{}};
 for(const [name,file] of Object.entries(files)){
  const panel=load(file);
  const docs=panel.map(x=>({text:x.text,questions:x.turns.map(t=>t.question)}));
  const rows=panel.flatMap((x,i)=>x.turns.map((gold,j)=>({story:x.id,family:x.family||x.design||x.id,turn:j+1,gold})));
  if(name==='conversation'){
   const archived=zlib.gunzipSync(fs.readFileSync('../language-nca-2.1/results/heldout.jsonl.gz')).toString().trim().split('\n');
   rows.forEach((r,i)=>{r.family=JSON.parse(archived[i]).cluster});
  }
  const p=out.panels[name]={worlds:panel.length,source:hash(fs.readFileSync(file)),runs:{},pairs:{}};
  const variants=['mini','previous','without','supervised','full'];
  if(name==='blind')variants.push('template','decoder','plain','grid','hybrid','passage');
  async function next(){
   while(variants.length){
    const v=variants.shift(),answers=await dispatch(v,docs);
    assert.equal(answers.length,rows.length);
    rows.forEach((r,i)=>r[v]=score(r.gold,answers[i]));
   }
  }
  await Promise.all([next(),next(),next()]);
  const names=Object.keys(rows[0]).slice(4).sort();
  for(const v of names){
   const predictions=rows.map(r=>({...r[v],story:r.story,gold:r.gold}));
   p.runs[v]={...counts(predictions),categories:Object.fromEntries(Object.entries(Object.groupBy(predictions,r=>r.gold.category||r.gold.relation||'all')).map(([k,a])=>[k,counts(a)]))};
   if(v!=='mini')p.pairs[v]=paired(rows,v);
  }
  for(const r of rows){
   assert.deepEqual(r.full,r.mini);
   if(r.decoder)for(const v of ['decoder','template'])for(const k of ['values','action','sentences','state','route','evidence'])assert.deepEqual(r[v][k],r.full[k]);
  }
  if(name!=='blind')assert.equal(p.runs.previous.exact,{travel:142,archive:166,conversation:126}[name]);
  p.verifiedMini=rows.length;
  if(name==='blind')p.wordingChanges=rows.filter(r=>r.full.text!==r.template.text).length;
  const stable=rows.map(({story,turn,family,gold,...others})=>JSON.stringify({story,turn,family,gold,...Object.fromEntries(names.map(k=>[k,others[k]]))}));
  const data=zlib.gzipSync(stable.join('\n')+'\n',{level:8});
  fs.writeFileSync('results/'+name+'.jsonl.gz',data);
  p.trace=hash(data);
  console.log(name,Object.fromEntries(names.map(k=>[k,p.runs[k].exact])),p.pairs.previous);
 }
 validate();
 fs.writeFileSync('results/dialogues.json',JSON.stringify(out,null,2)+'\n');
}
if(isMainThread)main().catch(e=>{console.error(e);process.exitCode=1});
else infer(workerData).then(data=>parentPort.postMessage(data));
