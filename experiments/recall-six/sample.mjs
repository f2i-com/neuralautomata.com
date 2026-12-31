// Secondary analysis only. Never changes the greedy primary or its freeze.
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {grade} from './eval/score.mjs';
import {json,lines,jsonl,digest,locked,here} from './eval/io.mjs';

const [study,device='cpu']=process.argv.slice(2);
if(!study)throw Error('Pass a completed --full study folder and optional device');
const at=name=>resolve(study,name),out=name=>at('sampling/'+name);
const seeds=[17,29,43];
locked(out('plan.json'),{condition:'secondary only, D and B on hidden paths of length >1',seeds,
  temperature:0.88,p:0.92,unit:'75 independent worlds',bootstrap:10000,random:62905,
  protocol:digest(at('manifest.json')),inputs:digest(at('main.jsonl')),grade:digest(resolve(here,'score.mjs'))});
const labels=new Map(lines(at('labels.jsonl')).map(l=>[l.id,l]));
const rows=lines(at('main.jsonl')).filter(r=>r.family==='reset'&&['D','B'].includes(r.mode)&&labels.get(r.id).path.length>1);
assert.equal(rows.length,300);
const requests=rows.flatMap(r=>seeds.map(seed=>({id:r.key+'-'+seed,ids:r.ids,seed})));
jsonl(out('requests.jsonl'),requests);
const z=spawnSync('python',['-B',resolve(here,'../batch.py'),'--input',out('requests.jsonl'),'--output',out('responses.jsonl'),'--device',device],{stdio:'inherit'});
assert.equal(z.status,0);
const responses=lines(out('responses.jsonl'));
assert.equal(requests.length,responses.length);
const grouped=new Map(),pending=[];
const scored=responses.map((raw,i)=>{
  const r=rows[Math.floor(i/seeds.length)],seed=seeds[i%seeds.length];
  assert.equal(raw.id,r.key+'-'+seed);
  const mark=raw.status==='ok'?grade(raw.text,labels.get(r.id)):'fail';
  if(!grouped.has(r.world))grouped.set(r.world,{});
  const world=grouped.get(r.world);
  (world[r.mode+seed]??=[]).push(mark);
  if(mark==='pending')pending.push({id:raw.id,history:r.history,question:r.question,text:raw.text});
  return {id:r.id,mode:r.mode,world:r.world,side:r.side,seed,raw,mark,input:r.key};
});
jsonl(out('scored.jsonl'),scored);
let state=62905;
const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
for(let i=pending.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));
  [pending[i],pending[j]]=[pending[j],pending[i]];
}
jsonl(out('key.jsonl'),pending.map(({id},i)=>({i,id})));
jsonl(out('review.jsonl'),pending.map(({id,...r},i)=>({i,...r})));
state=62905;
const worlds=[...grouped.values()];
assert.equal(worlds.length,75);
const score=(w,m,pending=false)=>seeds.filter(seed=>{
  const a=w[m+seed];assert.equal(a.length,2);
  return a.every(x=>x==='pass'||(pending&&x==='pending'));
}).length;
const sum=a=>a.reduce((s,x)=>s+x,0);
const diff=worlds.map(w=>score(w,'D')-score(w,'B'));
const ci=Array.from({length:10000},()=>sum(worlds.map(()=>diff[Math.floor(random()*worlds.length)]))*100/225).sort((a,b)=>a-b);
const total=(mode,upper=false)=>sum(worlds.map(w=>score(w,mode,upper)));
const result={seeds,worlds:75,scheduled:900,completed:scored.filter(x=>x.raw.status==='ok').length,pending:pending.length,
  denominator:225,B:total('B'),D:total('D'),upperB:total('B',true),upperD:total('D',true),pp:sum(diff)*100/225,ci95:[ci[249],ci[9749]]};
json(out('results.json'),result);
console.log(result);
