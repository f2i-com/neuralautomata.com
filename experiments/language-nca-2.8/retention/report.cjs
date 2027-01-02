'use strict';
// Compact traces use one character per action, preserving fixture order through revisions.
const {readFileSync:read,writeFileSync:write}=require('node:fs');
const os=require('node:os'),{gzipSync,gunzipSync}=require('node:zlib'),path=require('node:path');
const assert=require('node:assert/strict');
const {corpus}=require('./data.cjs');
require('../frozen/runtime.cjs');
const {names}=require('./strategies.cjs');
const modes=['history','frozen',...names,'current'];
const files=['summary.json','individual.json.gz','timing.json'];
const root=__dirname;
const records=[],timings=[];
const load=name=>JSON.parse(read(name));
function assemble(){
 for(const kind of ['kit','natural'])for(const seed of [11,23,47]){
  const {base,digest}=corpus(kind,seed);
  const trace=load(base+'.trace.json');
  assert.equal(trace.digest,digest);
  const current=load(base+'.current.json');
  const {checks,rebuild,times}=load(base+'.correction.json');
  trace.correction=checks;
  const costs=load(base+'.costs.json');
  costs.current=load(base+'.current.costs.json');
  for(const checkpoint of costs.clocks)checkpoint.costs.history.updates=checkpoint.costs.frozen.updates;
  costs.correction={rebuild,times};
  trace.deletion={};costs.deletion={};
  for(const v of ['frozen','current']){
   const a=load(base+'.'+v+'.forget.json');
   trace.deletion[v]=a.map(({ms,memoryBytes,...r})=>r);
   costs.deletion[v]=a.map(({ms,memoryBytes,n})=>({n,ms,memoryBytes}));
  }
  for(const [index,r] of trace.stages.entries()){
   const c=current[index];
   assert.equal(r.phase,c.phase);assert.equal(r.n,c.n);
   r.methods.current=c;
  }
  records.push(trace);timings.push(costs);
 }
}
function summary(records){
 const result={};
 for(const kind of ['kit','natural']){
  const seeds=records.filter(r=>r.kind===kind);
  assert.equal(seeds.length,3);
  const rows=[];
  for(const n of [10,100,1000])for(const phase of ['original','revised','restored']){
   const stages=seeds.map(r=>r.stages.find(s=>s.phase===phase&&s.n===n));
   const methods={};
   const total=(f)=>stages.reduce((s,t)=>s+f(t),0);
   for(const key of modes){
    const entry=k=>k.methods[key];
    const sum=f=>total(t=>f(entry(t),t));
    const ref=k=>k.methods[key==='current'?'frozen':key];
    const rawAgg=(metric)=>total(t=>metric(ref(t).phrase.metrics));
    const originalCount=(f,k,select=()=>true)=>sum((r,s)=>[...r[f][k]].reduce((a,v,i)=>a+ +(v===s.target[i]&&select(i)),0));
    const count=(f,k)=>sum(r=>r[f][k].replaceAll('-','').length);
    const first=i=>i<n/10;
    methods[key]={
     raw:rawAgg(m=>m.raw.hits),gate:rawAgg(m=>m.gated.hits),recoveries:count('phrase','fallback'),
     used:originalCount('phrase','used'),final:originalCount('phrase','final'),
     paraphraseRaw:total(t=>ref(t).alt.metrics.raw.hits),paraphraseUsed:originalCount('alt','used'),
     paraphraseActivations:count('alt','used'),paraphraseFinal:originalCount('alt','final'),
     falseActivations:count('decoy','used'),rawLoss:rawAgg(m=>m.forgetting.hits),
     unchanged:rawAgg(m=>m.forgetting.n),firstRaw:rawAgg(m=>m.ages.first.hits),
     lastRaw:rawAgg(m=>m.ages.last.hits),firstUsed:originalCount('phrase','used',first),
     newestRaw:rawAgg(m=>m.ages.newestBatch.hits),newestN:rawAgg(m=>m.ages.newestBatch.n)
    };
    if(phase==='revised'){
     methods[key].oldLabel=rawAgg(m=>m.resurfaced.hits);
     methods[key].usedOldLabel=sum((r,s)=>[...r.phrase.used.slice(0,n/10)].filter((v,i)=>v===s.known[i]).length);
    }
    if(key==='current'){
     methods[key].wording=sum(r=>r.alt.metrics.wording);
     methods[key].gate=undefined; // the earlier gate belongs to the frozen readout
    }
   }
   rows.push({n,phase,total:3*n,oldest:3*n/10,methods});
  }
  result[kind]=rows;
 }
 return result;
}
function validate(arr){
 assert.equal(arr.length,6);
 for(const run of arr){
  const {digest}=corpus(run.kind,run.seed);
  assert.equal(run.digest,digest);
  assert.equal(run.stages.length,9);
  assert.equal(run.correction.length,9);
  for(const [i,r] of run.correction.entries()){
   assert.equal(r.probes,run.stages[i].n*3);
   assert(r.w<1e-9&&r.p<1e-9&&r.rawDifferences===0&&r.gateDifferences===0);
  }
  for(const name of ['current','frozen']){
   assert.equal(run.deletion[name].length,name==='current'?2:3);
   for(const row of run.deletion[name]){
    assert.equal(row.matchedModel,row.neverSeen);assert(row.queries.every(q=>q.matched));
    assert.equal(row.active,row.n-3);
   }
  }
  for(const s of run.stages){
   assert.equal(s.target.length,s.n);
   const raw=s.methods.frozen.phrase.raw;
   if(s.phase==='restored'){
    const before=run.stages.find(r=>r.phase==='original'&&r.n===s.n);
    assert.equal(raw,before.methods.frozen.phrase.raw);
    assert.equal(s.target,before.target);
   }
   for(const m of modes){
    const r=s.methods[m];
    for(const f of ['phrase','alt','decoy'])for(const k of ['used','final','fallback']){
     assert.equal(r[f][k].length,s.n);
     assert(/^[0-4x-]+$/.test(r[f][k]));
    }
    if(m==='current')continue;
    assert.equal(r.initial.length,s.n);
    const flags=[...r.phrase.raw].map((v,i)=>v===s.target[i]);
    assert.equal(flags.filter(Boolean).length,r.phrase.metrics.raw.hits);
    assert.equal(flags.filter((ok,i)=>!ok&&r.best[i]==='1'&&s.known[i]===s.target[i]).length,r.phrase.metrics.forgetting.hits);
   }
  }
 }
}
const mode=process.argv[2];
const [page,archive,telemetry]=files.map(f=>path.join(root,f));
if(mode==='check'){
 // Exercise the isolated correction formula against the actual 2.7 rebuild.
 const {replace}=require('./correction.cjs');
 const a=Continual.make(),b=Continual.make(),x=Continual.encode('The copper bell sings');
 Continual.update(a,x,0);Continual.update(b,x,1);
 for(const row of corpus('kit',11).rows.slice(0,12)){
  const z=Continual.encode(row.phrase);
  Continual.update(a,z,2);Continual.update(b,z,2);
 }
 replace(a,x,0,1);
 assert.deepEqual(a.P,b.P);assert(a.W.every((w,i)=>Math.abs(w-b.W[i])<1e-9));
 const existing=JSON.parse(gunzipSync(read(archive)));
 validate(existing);
 assert.deepEqual(JSON.parse(JSON.stringify(summary(existing))),load(page));
 assert.equal(load(telemetry).runs.length,6);
 console.log('Verified continual-learning traces, formulae, data fingerprints and summaries.');
}else{
 assemble();validate(records);
 const body=JSON.stringify(summary(records),null,2)+'\n';
 if(mode==='verify'){
  assert.equal(body,read(page,'utf8'));
  assert.equal(JSON.stringify(records),gunzipSync(read(archive)).toString());
  console.log('Full continual-learning replay matches. Timing excluded.');
 }else{
  write(page,body);
  write(archive,gzipSync(JSON.stringify(records),{level:9}));
  write(telemetry,JSON.stringify({machine:os.cpus()[0].model,node:process.version,platform:process.platform,
   elapsed:'milliseconds',memory:'bytes',runs:timings},null,2)+'\n');
  console.log('Wrote',files.join(', '));
 }
}
