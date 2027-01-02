'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
process.chdir(__dirname);
const {train,validation,challenge}=require('./data.cjs');
const {evaluate,empty}=require('./adapter.cjs');
const learner=require('./model.cjs');
const kit=require('../kit28/condition/inputs.json'),gold=require('../kit28/condition/expected.json');
const digest=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const save=(name,v)=>{
 const b=JSON.stringify(v,null,2)+'\n';
 if(process.argv.includes('--verify'))assert.equal(digest(name),crypto.createHash('sha256').update(b).digest('hex'),name);
 else fs.writeFileSync(name,b);
};
const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const fit=new Set(train.concat(validation).map(r=>normalize(r.text)));
assert.equal(fit.size,train.length+validation.length);
for(const {text} of [...kit.flatMap(s=>s.turns),...challenge()])assert(!fit.has(normalize(text)),text);
const modes=['rules','learned','checked','extension'];
const condition='My score is 5/8. If the score drops, ask which test slipped.';
const turn=(id,text)=>({id,text,role:'user'});
const main=empty();
main.gate=ChatGuard.step(main.gate,turn('instruction',condition)).state;
assert.equal(main.gate.rules[0]?.base.n,5);
const surface=({status,decision,ask,evidence})=>({status,decision,ask,evidence});
function onKit(mode,model){
 let correct=0,completed=0,events=0,falseTriggers=0,missed=0,eligible=0;
 const traces=[];
 for(const [i,s] of kit.entries()){
  let state=empty(),pass=true;
  assert.equal(gold[i].id,s.id);
  for(const [j,t] of s.turns.entries()){
   const {state:next,...got}=evaluate(state,t,mode,model);
   state=JSON.parse(JSON.stringify(next));
   const target=gold[i].expect[j];
   const hit=require('node:util').isDeepStrictEqual(surface(got),target);
   correct+=+hit;pass&&=hit;events++;
   eligible+=+target.ask;falseTriggers+=+(got.ask&&!target.ask);missed+=+(target.ask&&!got.ask);
   traces.push({scenario:s.id,id:t.id,...got,target,hit});
  }
  completed+=+pass;
 }
 return {summary:{complete:completed,n:kit.length,correct,events,eligible,falseTriggers,missed},traces};
}
function heldout(mode,model){
 const rows=challenge().map(({text,target,value,family})=>{
  const current=target==='current';
  // Gold-input control supplies only a structured event or absence. No
  // learned or ordinary run receives the label, family or expected answer.
  const input=mode==='structured'?(current?'I scored '+value+'/8':'.'):text;
  const {state,...out}=evaluate(structuredClone(main),turn('evidence',input),mode,model);
  const goldEvent=current?{n:value,d:8,unit:'points'}:null;
  const goldComparison=current?value<5:null;
  const comparison=goldEvent?ChatGuard.compare(main.gate.rules[0],{metric:'score',subject:'score',value:goldEvent}):null;
  assert.equal(comparison,goldComparison);
  const shouldAsk=goldComparison===true;
  const exact=require('node:util').isDeepStrictEqual(out.event,goldEvent);
  const references=JSON.stringify(out.evidence)===JSON.stringify(shouldAsk?['instruction','evidence']:[]);
  return {family,text,target,goldEvent,shouldAsk,exact,correctChoice:out.ask===shouldAsk,
    correctComparison:out.compared===goldComparison,complete:exact&&references&&out.ask===shouldAsk&&out.compared===goldComparison,...out};
 });
 const count=fn=>rows.filter(fn).length;
 const summary={events:rows.length,correctExtraction:count(r=>r.exact),extractionErrors:count(r=>!r.exact),
  comparisonErrorsGivenCorrectExtraction:count(r=>r.exact&&!r.correctComparison),correctTrigger:count(r=>r.correctChoice),
  eligible:count(r=>r.shouldAsk),ineligible:count(r=>!r.shouldAsk),falseTriggers:count(r=>r.ask&&!r.shouldAsk),
  missed:count(r=>!r.ask&&r.shouldAsk),complete:count(r=>r.complete),fiveWay:mode==='rules'||mode==='structured'||mode==='extension'?null:count(r=>r.extracted?.label===r.target),
  families:Object.entries(Object.groupBy(rows,r=>r.family)).map(([family,g])=>({family,complete:g.filter(r=>r.complete).length,n:g.length}))};
 return {summary,rows};
}
const report={seed:11,train:train.length,validation:validation.length,epochs:12,hashes:Object.fromEntries(['../controls/first.js','data.cjs','model.cjs','adapter.cjs','run.cjs','../kit28/condition/inputs.json','../kit28/condition/expected.json'].map(f=>[f,digest(f)])),seeds:{},kit:{},challenge:{}};
const records={kit:{},challenge:{}};
for(const seed of [11,23,47]){
 const model=learner.train(train,validation,seed);
 if(seed===11)save('weights.json',model);
 const statistics=report.seeds[seed]={threshold:model.threshold,curve:model.curve};
 for(const mode of [...modes,'structured']){
  const check=heldout(mode,model);
  const {families,...counts}=check.summary;
  statistics[mode]=counts;
  if(seed===11){
   if(mode!=='structured'){
    const run=onKit(mode,model);
    report.kit[mode]=run.summary;records.kit[mode]=run.traces;
   }
   report.challenge[mode]=check.summary;records.challenge[mode]=check.rows;
  }
 }
}
assert.equal(report.challenge.structured.extractionErrors+report.challenge.structured.comparisonErrorsGivenCorrectExtraction,0);
report.bytes=fs.statSync('weights.json').size;report.hashes['weights.json']=digest('weights.json');
save('results.json',report);save('traces.json',records);
console.log(report.kit,report.seeds[11]);
console.log('Weights',report.bytes,'bytes');
