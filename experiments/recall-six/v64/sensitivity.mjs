// Secondary study. Compare the full (uninterpolated) updates at two seeds.
// Never replace the frozen release candidate with a result from this study.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {lines,read,json,jsonl} from '../eval/io.mjs';
import {gradeRow} from '../eval/score.mjs';
import * as reader from '../core.mjs';
import {route,decoder,packed} from './eval/engine.mjs';

const [study,first,second,out,device='cpu']=process.argv.slice(2);
assert(out,'Supply the full study, two training roots, fresh output path and optional device.');
const get=f=>lines(resolve(study,'legacy',f+'.jsonl'));
const jobs=get('cases').filter(c=>c.family!=='intent');
const labels=new Map(get('labels').map(x=>[x.id,x]));
const previous=Object.fromEntries(['new','mixed','v63'].map(name=>[name,get(name).filter(x=>x.family==='D')]));
assert.equal(jobs.length,1000);
for(const rows of Object.values(previous))assert.equal(rows.length,jobs.length);
const meta=read(resolve(study,'study.json'));
const seeds=[],models={};
for(const folder of [first,second]){
  const seed=read(resolve(folder,'new/writer.json')).recipe.seed;
  assert(!seeds.includes(seed));
  seeds.push(seed);
  for(const arm of ['new','mixed']){
    const dir=resolve(folder,arm),info=read(resolve(dir,'writer.json'));
    assert.equal(info.recipe.seed,seed);
    assert.equal(info.recipe.arm,arm);
    assert.equal(info.recipe.base,meta.models.v63.sha256);
    assert.equal(info.recipe.data.train.replyTokens,1075200);
    if(folder===first)assert.equal(info.sha256,meta.models[arm].sha256);
    models[arm+seed]=packed(dir);
  }
}
mkdirSync(out);
const engine=await decoder(device,out);
const rows=[];
try{
  for(let i=0;i<jobs.length;i+=64){
    const tasks=jobs.slice(i,i+64),batch=[];
    for(const input of tasks)batch.push(await route(reader,input.question,input.history.map(x=>[x.user,x.assistant]),'D',input.approvals));
    for(const [j,{id,world,side}] of tasks.entries()){
      const prev=previous.v63[i+j];
      assert.equal(prev.key,'main/'+id+'/D/0');
      assert.deepEqual(prev.ids,batch[j].turn.ids);
      rows.push({id,world,side,ids:prev.ids,correct:{parent:+prev.grade.raw},output:{}});
    }
    for(const [key,model] of Object.entries(models)){
      const raw=await engine.decode(model,batch.map(b=>b.turn));
      for(const [j,input] of tasks.entries()){
        const r=await batch[j].finish(raw[j]);
        assert.equal(r.raw.status,'ok');
        const score=gradeRow({...r,key:previous.v63[i+j].key,condition:'main'},labels.get(input.id),input);
        rows[i+j].correct[key]=+score.raw;
        rows[i+j].output[key]=r.raw;
        for(const arm of ['new','mixed'])if(key===arm+seeds[0]){
          assert.deepEqual(previous[arm][i+j].raw.tokens,r.raw.tokens);
          assert.equal(+previous[arm][i+j].grade.raw,+score.raw);
        }
      }
    }
  }
}finally{engine.close()}
jsonl(resolve(out,'rows.jsonl'),rows);
const pairs=Object.entries(Object.groupBy(rows,r=>r.world)).map(([world,sides])=>{
  assert.equal(sides.length,2);
  return {world,...Object.fromEntries(Object.keys(rows[0].correct).map(k=>[k,+sides.every(r=>r.correct[k])]))};
});
assert.equal(pairs.length,500);
jsonl(resolve(out,'pairs.jsonl'),pairs);
const counts=Object.fromEntries(Object.keys(rows[0].correct).map(k=>[k,pairs.reduce((s,p)=>s+p[k],0)]));
function paired(a,b){
  const values=pairs.map(p=>seeds.reduce((v,k)=>v+p[b+k]-p[a==='parent'?a:a+k],0)/seeds.length);
  const mean=values.reduce((x,y)=>x+y,0)/5;
  let state=640002;
  const draws=Array.from({length:10000},()=>{
    let sum=0;
    for(let i=0;i<500;i++){
      state=(1664525*state+1013904223)>>>0;
      sum+=values[Math.floor(state*500/4294967296)];
    }
    return sum/5;
  }).sort((x,y)=>x-y);
  return {mean,lo:draws[249],hi:draws[9749]};
}
const result={seeds,models,condition:'Secondary, fixed Combined input, strict raw pairs, full update. Resample whole worlds with both seeds together.',counts,
    mixedMinusNew:paired('new','mixed'),mixedMinusParent:paired('parent','mixed'),newMinusParent:paired('parent','new')};
json(resolve(out,'summary.json'),result);
console.log(JSON.stringify(result));
