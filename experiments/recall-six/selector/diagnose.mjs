import assert from 'node:assert/strict';
import {readFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {lines, jsonl, json, norm, digest, shuffle} from '../eval/io.mjs';
import {grade} from '../eval/score.mjs';
import {prompt} from '../released.mjs';
import {createSelector, fitTurns, select} from './selector.mjs';

const [, , dir, operation, ...runs]=process.argv;
const path=file=>resolve(dir,file);
const windows=lines(path('test.windows.jsonl'));
const result=[];
const parity=[];
function append(run,w,selected,{scores=null,overflow=false}={}){
  const history=selected.map(i=>[w.history[i].user,w.history[i].assistant]);
  const {tokens,omitted}=prompt(w.question,history);
  const cost=selected.reduce((sum,i)=>sum+w.costs[i],0);
  assert.equal(omitted,0);
  assert.equal(tokens.length,w.questionTokens+cost);
  assert(cost<=w.cap);
  assert.deepEqual(selected,[...new Set(selected)].sort((a,b)=>a-b));
  result.push({id:run+'/'+w.id,caseId:w.id,run,selected,scores,cost,overflow,dropped:w.dropped,ids:tokens});
}

function verify(run){
  const tmp=path(run+'.bin.tmp'),dest=path(run+'.bin');
  const bytes=readFileSync(tmp);
  const scorer=createSelector(bytes);
  const refs=lines(path(run+'.reference.jsonl'));
  assert.equal(refs.length,windows.length);
  let drift=0,logits=0;
  for(const [idx,w] of windows.entries()){
    const scores=scorer(w.question,w.history);
    const selected=select(scores,w.costs,w.cap);
    const ref=refs[idx];
    assert.equal(ref.id,w.id);
    assert.equal(ref.scores.length,scores.length);
    scores.forEach((s,i)=>{drift=Math.max(drift,Math.abs(s-ref.scores[i])); logits++;});
    assert(drift<=1e-4,'Selector score drift over 1e-4');
    assert.deepEqual(selected,ref.selected,'Selector decisions diverged');
    append(run,w,selected,{scores});
  }
  // Publish to the user's private output folder only after all decision checks.
  renameSync(tmp,dest);
  parity.push({run,sha256:digest(dest),size:bytes.length,logits,maxError:drift,decisions:windows.length,disagreements:0});
}

if(operation==='select'){
  for(const run of runs)verify(run);
  for(const w of windows){
    const order=w.history.map((_,i)=>i).reverse();
    const q=new Set(norm(w.question).split(' '));
    const overlap=w.history.map(t=>new Set(norm(t.user).split(' ').filter(v=>q.has(v))).size);
    append('recency',w,fitTurns(order,w.costs,w.cap));
    order.sort((a,b)=>overlap[b]-overlap[a]||b-a);
    append('overlap',w,fitTurns(order,w.costs,w.cap));
  }
  json(path('parity.json'),parity);
  jsonl(path('predictions.jsonl'),result);
}else if(operation==='gold'){
  // This separate oracle sees only support turn IDs. A proof either fits whole or is omitted.
  const oracle=lines(path('oracle.jsonl'));
  for(const [i,w] of windows.entries()){
    assert.equal(w.id,oracle[i].id);
    const support=oracle[i].support;
    const overflow=support.reduce((n,j)=>n+w.costs[j],0)>w.cap;
    append('gold',w,overflow?[]:[...support].sort((a,b)=>a-b),{overflow});
  }
  jsonl(path('gold.jsonl'),result);
}else if(operation==='grade'){
  const labels=new Map(lines(path('test.labels.jsonl')).map(l=>[l.id,l]));
  const raw=new Map(lines(path('generated.jsonl')).map(x=>[x.id,x]));
  const cases=new Map(lines(path('test.jsonl')).map(c=>[c.id,c]));
  const review=[];
  for(const r of [...lines(path('predictions.jsonl')),...lines(path('gold.jsonl'))]){
    const answer=raw.get(r.id)||{status:'missing',text:''};
    const judgment=answer.status==='ok'?grade(answer.text,labels.get(r.caseId)):'fail';
    if(judgment==='pending'){
      const {question,history}=cases.get(r.caseId);
      review.push({id:r.id,question,history:history.slice(r.dropped),reply:answer.text});
    }
    result.push({id:r.id,judgment});
  }
  const sheet=shuffle(review,8344).map(({id,...row},i)=>({key:'rating-'+i,id,...row}));
  jsonl(path('rating-key.jsonl'),sheet.map(({key,id})=>({key,id})));
  jsonl(path('pending-review.jsonl'),sheet.map(({id,...row})=>({...row,rating:null})));
  jsonl(path('grades.jsonl'),result);
}else throw Error('Unknown diagnostic action');
