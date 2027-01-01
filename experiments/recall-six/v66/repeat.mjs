// Exploratory second training seed, Combined D drafts only. No reader,
// display checks or checkpoint selection. Use --first to sanity-check the
// same procedure against the first seed's archived full comparison.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {dataHash,digest,json,jsonl,lines,read} from '../eval/io.mjs';
import {grade,protocol} from '../eval/score.mjs';
import {packed} from '../v64/eval/engine.mjs';
import {paired} from '../v64/eval/score.mjs';
import {inference} from './eval/inference.mjs';

const [legacy,train,out,device='cuda:1',flag,...rest]=process.argv.slice(2);
if(!out||rest.length||(flag&&flag!=='--first'))
  throw Error('Usage: node repeat.mjs <legacy> <train> <new-output> [device] [--first]');
if(existsSync(out)&&readdirSync(out).length)throw Error('Use a new output directory.');
const first=flag==='--first',seed=first?660713:660714,batch=48;
const from=k=>resolve(legacy,k),to=k=>resolve(out,k);
const arms=['static','learned'],models={},writers={};
for(const arm of arms){
  const path=resolve(train,first?arm:arm+'-repeat');
  const {recipe,format,selection}=writers[arm]=read(resolve(path,'writer.json'));
  assert.equal(recipe.seed,seed);
  assert.equal(format,'trit-128');
  assert.equal(recipe.arm,arm);
  assert.equal(recipe.smoke,false);
  assert.deepEqual(selection,{arm,step:recipe.steps});
  models[arm]=packed(path);
}
for(const k of ['base','tokenizer','steps','trainData','batch','group'])
  assert.deepEqual(writers.static.recipe[k],writers.learned.recipe[k]);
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
  static:sides.every(t=>t.static.mark==='pass'),learned:sides.every(t=>t.learned.mark==='pass')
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
if(first){
  const prior=read(from('summary.json')).arms;
  result.identicalDrafts={};
  for(const [k,old] of [['static','static'],['learned','candidate']]){
    const {rawAll,raw,pending}=prior[old].scores.D;
    const original=lines(from(old+'.jsonl')).filter(t=>t.family==='D');
    result.identicalDrafts[k]=original.filter((t,i)=>
      dataHash(t.raw.tokens)===dataHash(replies[k][i].tokens)).length;
    assert.deepEqual([scores[k].passed,scores[k].sides,scores[k].pending],[rawAll,raw,pending]);
  }
  assert.deepEqual(comparison,prior.candidate.vs_static.paired.D.raw);
  result.reproducedFirstSeed=true;
}
json(to('scores.json'),result);
console.log({seed,scores,pp:comparison.pp,lo:comparison.lo,hi:comparison.hi,
  gained:comparison.gained.length,lost:comparison.lost.length});
