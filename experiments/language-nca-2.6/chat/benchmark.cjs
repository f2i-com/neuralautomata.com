// Evaluate the trained action heads without application checks, then through
// the actual application, then evaluate the visible development dialogue kit.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {respond}=require('./runtime.cjs'),{score}=require('./dialogue/score.cjs');
const independent=require('./results/independent.json'),synthetic=require('./results/challenge.json');
assert.equal(createHash('sha256').update(fs.readFileSync(path.join(__dirname,'results/independent.json'))).digest('hex'),
 '14bf03dc661e247c5df8c51fc0fe3cc156e4c703839b3d6a0de3ec8f58baafb7');
assert.equal(independent.length,40);
const kinds=['rules','last','context','grid','local'];
function infer({history,message},policy){
 const state={history,profile:ChatProfiles.presets[0],memories:[],lessons:[]};
 const {primary,plan,questionCount,text,values,evidence}=respond(state,{message,policy,writer:'template'});
 return {primary,questionCount,text,values,evidence,raw:plan.suggestion?.primary||null,used:plan.selectedBy==='suggestion'};
}
function metrics(rows,field){
 let pairs=0,correct=0,advice=0;
 for(let i=0;i<rows.length;i+=2){
  const a=rows[i],b=rows[i+1];
  assert.equal(a.message,b.message);assert.equal(a.family,b.family);assert.notEqual(a.gold,b.gold);
  if(a[field]===a.gold&&b[field]===b.gold)pairs++;
  for(const r of [a,b]){
   correct+=+(r[field]===r.gold);
   advice+=+(r[field]==='advise'&&r.gold!=='advise');
  }
 }
 return {n:rows.length,correct,pairs,advice};
}
function scenario(inputs,kind){
 const rows=inputs.map(t=>({family:t.family,message:t.message,gold:t.gold,...infer(t,kind)}));
 return {raw:kind==='rules'?null:metrics(rows,'raw'),application:metrics(rows,'primary'),used:rows.filter(x=>x.used).length,rows};
}
function dev(kind){
 const preds=require('./dialogue/inputs.json').map(t=>({id:t.id,...infer(t,kind)}));
 const {turnsPassed,pairsPassed,wordingPassed,unwantedQuestions}=score(preds);
 return {turnsPassed,pairsPassed,wordingPassed,unwantedQuestions};
}
const results={};
for(const kind of kinds){
 const a=scenario(synthetic,kind),b=scenario(independent,kind);
 const agreement=kind==='rules'?null:a.rows.filter((r,j)=>r.raw===ChatWeights.labels[require('./results/policies.json')[kind+'11'].predictions[j]]).length;
 const kit=dev(kind);
 results[kind]={synthetic:a,independent:b,agreement,kit};
 console.log(kind,'kit',kit.turnsPassed,'synthetic',a.raw?.correct,a.application.correct,'independent',b.raw?.correct,b.application.correct,b.application.pairs,'JS agreement',agreement);
}
const file=path.join(__dirname,'results/benchmark.json');
if(process.argv.includes('--verify'))assert.deepEqual(results,require(file));
else fs.writeFileSync(file,JSON.stringify(results,null,2)+'\n');
