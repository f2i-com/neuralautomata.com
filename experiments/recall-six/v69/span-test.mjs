// Standalone stage checks. Include fake bad drafts here, never in scores.
import assert from 'node:assert/strict';
import * as prior from '../v68/review.mjs';
import {bindSpans,applySpans,renderSpans} from './spans.mjs';
import {cases} from './span-challenge.mjs';

const w=await prior.workspace(),state=w.snapshot();
const raw=Object.freeze({text:'Tomas lives in Rome.',status:'ok',tokens:[123,3]});
const tests=cases();
let copies=0,questions=0,skipped=0;
for(const test of tests){
  const {question,history,gold}=test,req={question,history,snapshot:state};
  const original=await prior.prepare(req,'D');
  assert.equal(bindSpans(original,req,{spansOff:true}),original);
  const turn=bindSpans(original,req);
  const checked=await prior.finish(turn,raw,state);
  const result=applySpans(turn,raw,checked);
  if(!gold.expected){
    assert.equal(turn,original);
    assert.equal(result,checked);
    assert(!result.verified&&!result.bound);
    skipped++;continue;
  }
  const {copyPlan,...unchanged}=turn;
  assert.deepEqual(unchanged,original);
  assert.equal(renderSpans(copyPlan),gold.expected);
  assert.equal(result.bound.text,gold.expected);
  assert.equal(result.checked,gold.expected);
  assert.equal(result.raw,raw);
  assert.equal(result.bound.priorOrigin,checked.origin);
  assert.equal(result.bound.priorChecked,checked.checked);
  const missing=test.family.startsWith('missing');
  assert.equal(result.verified,!missing);
  assert.equal(result.origin,missing?'Missing detail':'Evidence copy');
  if(missing)questions++;else copies++;
  for(const slot of copyPlan.slots){
    assert.equal(slot.sourceTurn,gold.source);
    assert.equal(history[slot.sourceTurn][0].slice(slot.start,slot.end),slot.text);
    assert.equal(slot.text,gold[slot.role]);
  }
  for(const e of copyPlan.proof){
    for(const s of [e.subject,e.value])assert.equal(history[s.sourceTurn][0].slice(s.start,s.end),s.text);
  }
}
assert.deepEqual([copies,questions,skipped],[96,64,160]);
assert.deepEqual(w.snapshot(),state);
const item=tests.find(t=>t.family==='linked'),req={history:item.history,question:item.question,snapshot:state};
const base=await prior.prepare(req,'D'),bound=bindSpans(base,req);
const ok=await prior.finish(bound,raw,state);
for(const mode of ['A','B']){
  const t=await prior.prepare(req,mode);
  assert.equal(bindSpans(t,req),t);
}
assert.deepEqual(bindSpans(await prior.prepare(req,'C'),req).copyPlan,bound.copyPlan);
for(const change of [
  t=>t.plan.polarity='negative',t=>t.plan.time='past',t=>t.plan.target='Madrid',
  t=>t.evidence.shift(),t=>t.evidence[0].value='Mira',t=>t.evidence[0].source='cell',
  t=>t.evidence[0].sourceTurn++,t=>t.evidence[0].subject='Wrong',t=>t.evidence[1].start++,
  t=>t.evidence[1].valueSpan.end--,t=>t.evidence[1].personSpan.start++,t=>t.evidence[1].polarity='negative',
  t=>t.evidence[1].valueSpan.text='Rome',t=>t.evidence[1].time='past'
]){
  const t=structuredClone(base);
  change(t);
  assert.equal(bindSpans(t,req),t);
}
for(const change of [
  t=>t.copyPlan.template='Unsupported',t=>t.copyPlan.slots[0].text='Mira',t=>t.copyPlan.proof.shift()
]){
  const t=structuredClone(bound);change(t);
  assert.equal(applySpans(t,raw,ok),ok);
}
for(const props of [{verified:false},{stale:true},{checked:'Madrid.'},{value:'Rome'},{origin:'Unknown'},{evidence:[]}]){
  const rejected={...ok,...props};
  assert.equal(applySpans(bound,raw,rejected),rejected);
}
for(const status of ['cancelled','timeout','error','empty']){
  const interrupted={...raw,status},partial=await prior.finish(bound,interrupted,state);
  assert.equal(applySpans(bound,interrupted,partial),partial);
}
const altered=structuredClone(req);
altered.history[1][0]='This is unrelated.';
assert.equal(bindSpans(base,altered),base);
const denied=structuredClone(req);
denied.history[1][0]+=' Do not save this.';
assert.equal(bindSpans(base,denied),base);
const claim=w.preview('Mira lives in Madrid.',0);
await w.commit([0],claim.revision);
const stale=await prior.finish(bound,raw,w.snapshot());
assert(stale.stale);
assert.equal(applySpans(bound,raw,stale),stale);
const saved={question:'Where does Mira live?',snapshot:w.snapshot(),history:[]};
const t=await prior.prepare(saved,'D');
assert(t.status==='verified'&&t.evidence[0].source==='cell');
assert.equal(bindSpans(t,saved),t);
console.log({copies,questions,skipped,controls:'source bounds, malformed paths, history, opt-out, revision, cell, status, display and draft checks passed'});
