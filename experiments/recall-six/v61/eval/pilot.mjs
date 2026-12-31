// Exploratory within-pilot change relative to the initial 6.1 writer.
// Keep the primary writer comparison against the original release intact.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {compare} from './compare.mjs';
import {lines,json} from '../../eval/io.mjs';
import {pairs,interval} from '../../eval/score.mjs';

const [trained,candidate]=process.argv.slice(2);
if(!candidate)throw Error('Pass trained and candidate directories');
const p=f=>resolve(trained,f),q=f=>resolve(candidate,f);
const result=compare(p,f=>q(f==='writer-comparison.json'?'vs-trained.json':f),'full');
result.criterion='Exploratory refinement minus the first 6.1 checkpoint. The refinement was motivated by the initial evidence-order results.';
result.armLabels={original:'Initial 6.1',trained:'Exploratory refinement'};
function measured(at){
  const grades=lines(at('grades.jsonl')).filter(x=>x.mode==='D'&&['visible','reset'].includes(x.family));
  const collect=condition=>pairs(grades.filter(x=>x.condition===condition));
  return {ordered:collect('main'),reversed:collect('shuffle')};
}
const a=measured(p),b=measured(q);
const matched=(old,updated)=>{
  assert.deepEqual(old.map(x=>x.world),updated.map(x=>x.world));
  const count=xs=>xs.filter(x=>x.raw).length;
  return {before:count(old),after:count(updated),...interval(updated.map((x,i)=>x.raw-old[i].raw))};
};
result.orderEffect={
  trained:matched(a.ordered,a.reversed),
  candidate:matched(b.ordered,b.reversed),
  changeReversed:matched(a.reversed,b.reversed),
  changeOrdered:matched(a.ordered,b.ordered)
};
json(q('vs-trained.json'),result);
console.log('Exploratory pilot change',result.groups.overall.D.raw,result.groups.multi.D.raw,result.orderEffect);
