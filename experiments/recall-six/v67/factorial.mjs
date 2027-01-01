// Matched 2 x 2 comparison on identical packed D inputs.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {dataHash,digest,json,jsonl,lines,read} from '../eval/io.mjs';
import {grade,protocol} from '../eval/score.mjs';
import {packed} from '../v64/eval/engine.mjs';
import {paired} from '../v64/eval/score.mjs';
import {inference} from '../v66/eval/inference.mjs';

const [legacy,prior,train,out,device='cuda:1']=process.argv.slice(2);
if(!out)throw Error('Usage: node factorial.mjs <legacy> <v66-train> <v67-train> <new-output> [device]');
if(existsSync(out)&&readdirSync(out).length)throw Error('Use a new output directory.');
const seed=660713,batch=48;
const from=k=>resolve(legacy,k),to=k=>resolve(out,k);
const arms=['static','scale','ramp','learned'],models={},writers={};
for(const arm of arms){
  const path=resolve(['static','learned'].includes(arm)?prior:train,arm);
  const {recipe,format,selection}=writers[arm]=read(resolve(path,'writer.json'));
  assert.equal(recipe.seed,seed);
  assert.equal(format,'trit-128');
  assert.equal(recipe.arm,arm);
  assert.equal(recipe.smoke,false);
  assert.deepEqual(selection,{arm,step:recipe.steps});
  assert.equal(recipe.anneal,arm==='ramp'||arm==='learned');
  assert.equal(recipe.scaleRate,['learned','scale'].includes(arm)?.0014:0);
  models[arm]=packed(path);
}
for(const k of ['base','tokenizer','steps','trainData','batch','group','kd','rate','temperature','precision','torch'])
  for(const arm of arms)assert.deepEqual(writers.static.recipe[k],writers[arm].recipe[k]);
const inputs=file=>lines(from(file)).filter(t=>t.family==='D')
  .map(({key,group,side,kind,ids})=>({key,group,side,kind,ids}));
const rows=inputs('candidate.jsonl');
assert.deepEqual(rows,inputs('static.jsonl'));
assert.equal(rows.length,1000);
assert.equal(new Set(rows.map(t=>t.key)).size,rows.length);
const groups=Object.groupBy(rows,t=>t.group);
assert.equal(Object.keys(groups).length,500);
for(const [group,pair] of Object.entries(groups)){
  assert.deepEqual(pair.map(t=>t.side),[0,1]);
  for(const t of pair)assert.equal(t.key,'main/'+group+'-'+t.side+'/D/0');
}
mkdirSync(out,{recursive:true});
const manifest={seed,steps:writers.static.recipe.steps,batch,device,mode:'D',draftOnly:true,
  inputs:dataHash(rows),labels:digest(from('labels.jsonl')),
  models:Object.fromEntries(arms.map(k=>[k,models[k].sha256]))};
json(to('study.json'),manifest);
const engine=await inference({device,batch,to,models}),replies={};
try{
  for(const arm of arms)replies[arm]=await engine.decode(arm,rows.map(({ids})=>({ids})));
}finally{engine.close()}

const labels=new Map(lines(from('labels.jsonl')).map(t=>[t.id,t]));
const records=rows.map(({key,group,side,kind,ids},i)=>{
  const label=labels.get(group+'-'+side);
  assert.equal(label.family,kind);
  const item={key,group,side,kind,input:dataHash(ids)};
  for(const arm of arms){
    const reply=replies[arm][i];
    const mark=reply.status==='ok'?grade(reply.text,label):'fail';
    item[arm]={...reply,mark};
  }
  return item;
});
const pairs=Object.entries(Object.groupBy(records,t=>t.group)).map(([group,sides])=>({
  group,kind:sides[0].kind,sides,
  ...Object.fromEntries(arms.map(arm=>[arm,sides.every(t=>t[arm].mark==='pass')]))
}));
const grades=k=>records.map(t=>({group:t.group,family:'D',raw:t[k].mark==='pass'}));
const comparison=paired(grades('static'),grades('learned'),['raw']).D.raw;
const scores={};
for(const arm of arms){
  const count=f=>records.filter(t=>f(t[arm])).length;
  scores[arm]={passed:pairs.filter(t=>t[arm]).length,pairs:pairs.length,
    sides:count(x=>x.mark==='pass'),pending:count(x=>x.mark==='pending'),errors:count(x=>x.status!=='ok'),
    byKind:Object.fromEntries(Object.entries(Object.groupBy(pairs,t=>t.kind))
      .map(([kind,list])=>[kind,list.filter(t=>t[arm]).length]))};
}
const {bootstrapSeed,resamples,interval}=protocol;
const result={...manifest,scores,comparison,bootstrapSeed,resamples,interval,decoder:engine.stats};
jsonl(to('pairs.jsonl'),pairs);
const ref=read(from('summary.json')).arms;
result.identicalDrafts={};
for(const [arm,old] of [['static','static'],['learned','candidate']]){
  const previous=lines(from(old+'.jsonl')).filter(t=>t.family==='D');
  result.identicalDrafts[arm]=previous.filter((t,i)=>dataHash(t.raw.tokens)===dataHash(replies[arm][i].tokens)).length;
  assert.equal(result.identicalDrafts[arm],1000);
}
assert.deepEqual(comparison,ref.candidate.vs_static.paired.D.raw);
result.conditional={};
for(const [a,b] of [['static','scale'],['static','ramp'],['scale','learned'],['ramp','learned']]){
  result.conditional[a+'To'+b]=paired(grades(a),grades(b),['raw']).D.raw;
}
// Paired resampling of whole worlds, keeping both sides and all four models.
function estimate(effect){
  const delta=pairs.map(effect);
  let state=67031;
  const sample=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
  const estimates=Array.from({length:10000},()=>{
    let t=0;
    for(let i=0;i<delta.length;i++)t+=delta[Math.floor(sample()*delta.length)];
    return t*100/delta.length;
  }).sort((a,b)=>a-b);
  return {pp:100*delta.reduce((a,b)=>a+b,0)/delta.length,lo:estimates[249],hi:estimates[9749]};
}
result.factorial={
  scale:estimate(p=>((p.scale-p.static)+(p.learned-p.ramp))/2),
  ramp:estimate(p=>((p.ramp-p.static)+(p.learned-p.scale))/2),
  interaction:estimate(p=>(p.learned-p.scale)-(p.ramp-p.static)),
  resamples:10000,seed:67031};
json(to('scores.json'),result);
console.log(arms.map(k=>k+' '+scores[k].passed).join(', '),result.factorial);
