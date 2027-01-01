import {reviewAdvice,workspace,prepare,finish} from './review.mjs';
import * as study from './chat.mjs';
import {finish as ordinary} from '../v69/review.mjs';
import assert from 'node:assert/strict';
const w=await workspace(),snapshot=w.snapshot();
const t=Object.freeze({mode:'D',context:{active:true},status:'creative',action:'advise',evidence:[]});
const raw=Object.freeze({text:'Try moving the paper away from the paper away from the paper.',status:'ok'});
const r=Object.freeze({checked:raw.text,raw,origin:'Generated conversation'});
const checked=reviewAdvice(t,raw,r);
assert.equal(checked.origin,'Repetition check');
assert.equal(checked.raw,raw);
for(const extra of [{mode:'A'},{mode:'B'},{context:null},{status:'unknown'},{action:'listen'},{evidence:['a']}]){
  assert.equal(reviewAdvice({...t,...extra},raw,r),r);
}
for(const extra of [{stale:true},{bound:{}},{verified:true},{checked:'Already checked.'}]){
  const guarded={...r,...extra};assert.equal(reviewAdvice(t,raw,guarded),guarded);
}
for(const text of ['Try folding it step by step.','Try a small batch first.','Try folding the paper carefully.']){
  const candidate={...raw,text},display={...r,checked:text};
  assert.equal(reviewAdvice(t,candidate,display),display);
}
const input={question:'What should I try first?',history:[['I’ve been learning photography.','Okay.'],
   ['My photos come out blurry when the light fades.','Okay.']],snapshot};
const draft={text:'You might take the light fades away from the light fades away.',status:'ok',tokens:[]};
const plan=await prepare(input,'D');
assert(plan.context.active);
assert.deepEqual(plan.ids,(await study.prepare(input,'D')).ids);
const previous=await study.finish(plan,draft,snapshot);
const current=await finish(plan,draft,snapshot);
assert.equal(previous.origin,'Contextual suggestion');
assert.deepEqual(current,await ordinary(plan,draft,snapshot));
assert.equal(current.origin,'Instruction repair');
assert.equal(current.raw.text,draft.text);
assert(!current.verified);
assert.deepEqual(w.snapshot(),snapshot);
console.log('Review preserves drafts, prior repairs, supported answers and mode isolation.');
