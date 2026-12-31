// Prepare the same complete history suffix for every selector, before scoring.
// Never pass approvals, family, candidate, gold or planner metadata through this boundary.
import {resolve} from 'node:path';
import {lines, jsonl} from '../eval/io.mjs';
import {encode} from '../released.mjs';

const cache=new Map();
function length(s) {
  if(!cache.has(s)) cache.set(s,encode(s).length);
  return cache.get(s);
}
export function windowFor({id,history,question}){
  const questionTokens=length(question)+2;
  if(questionTokens>160) throw Error('Overlong question');
  const cap=Math.min(48,160-questionTokens);
  let budget=160-questionTokens-cap;
  const costs=[];
  for(const turn of history.slice(-12).reverse()){
    const cost=3+length(turn.user)+length(turn.assistant);
    if(cost>budget) break;
    costs.unshift(cost);
    budget-=cost;
  }
  const dropped=history.length-costs.length;
  return {id,question,questionTokens,history:history.slice(dropped).map(({user,assistant})=>({user,assistant})),
    dropped,costs,cap};
}
const [, , out, ...names]=process.argv;
for(const name of names){
  jsonl(resolve(out,name+'.windows.jsonl'),lines(resolve(out,name+'.jsonl')).map(windowFor));
}
