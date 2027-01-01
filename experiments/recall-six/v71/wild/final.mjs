// Decode all informal scripts with the final app (post-study privacy check).
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {digest,lines,locked} from '../../eval/io.mjs';
import {route} from '../../v64/eval/engine.mjs';
import {freeze} from './freeze.mjs';
import {reply,retrieval} from './score.mjs';
import {native,hashes} from '../native.mjs';
import * as app from '../privacy.mjs';
const d=process.argv[2];
const {cases}=freeze(d),prev=lines(resolve(d,'release/v71.jsonl'));
const decoder=await native(),queue=[];
const model={reset(){queue.length=0;decoder.reset()},step(id,pos,predict,greedy){
  if(!predict||queue.length){
    queue.push(id);
    if(!predict&&queue.length<32)return null;
    return decoder.prefill(queue.splice(0),predict,greedy);
  }
  return decoder.step(id,pos,predict,greedy);
}};
const results=[],totals={};
for(const [i,t] of cases.entries()){
  const job=await route(app,t.question,t.history,'D');
  const r=await job.finish(await app.generate({...job.turn,seed:0},model));
  assert(!r.stale&&r.raw.status==='ok');
  const grade=reply(t,retrieval(t,job.turn),r);
  const changed=String(job.turn.ids)!==String(prev[i].ids);
  if(!changed)assert.equal(r.raw.text,prev[i].raw.text);
  for(const [k,x] of Object.entries(grade))totals[k]=(totals[k]||0)+Number(x);
  results.push({id:t.id,changed,draft:r.raw.text,display:r.display,origin:r.origin,verified:r.verified,grade});
}
console.log(totals,results.filter(r=>r.changed).map(r=>r.id));
locked(resolve(d,'final.json'),{hashes,guard:digest(new URL('../privacy.mjs',import.meta.url)),totals,results});
