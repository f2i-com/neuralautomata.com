// No model, training process or browser required.
import assert from 'node:assert/strict';
import {probes} from '../v66/eval/protocol.mjs';
import {challenge} from './graph-challenge.mjs';
import {prepare as previous,acknowledgeFact} from '../v66/chat.mjs';
import {prepare,workspace,finish,acknowledgeFact as guard} from './chat.mjs';
import {shortenPath} from './evidence.mjs';
import {prompt} from '../released.mjs';

assert.equal(guard,acknowledgeFact);
const w=await workspace(),snapshot=w.snapshot(),held=probes();
const sample=held.find(t=>t.group==='path66-008');
const strip=t=>{
  const copy=structuredClone(t);
  delete copy.ms;
  if(copy.parser)delete copy.parser.ms;
  return copy;
};
const affected=new Set(['ids','cost','wanted','prompt','formatted','overflow','compression','fingerprint']);
async function check(cell,mode='D'){
  const {history,question}=cell,input={history,question,snapshot};
  const before=strip(await previous(input,mode)),after=strip(await prepare(input,mode));
  if(!after.compression){
    assert.deepEqual(after,before);
    return 0;
  }
  for(const key of Object.keys(before))if(!affected.has(key))assert.deepEqual(before[key],after[key],key);
  const {originalCost,used,cue,sourceIds}=after.compression;
  assert(before.overflow&&originalCost>before.reserve&&originalCost===before.wanted);
  assert(!after.overflow&&used===after.cost&&used<=after.reserve&&used>0);
  assert.equal(after.ids.length,before.ids.length+used);
  assert.deepEqual(sourceIds,before.evidence.map(e=>e.id));
  assert.equal(after.formatted,cue+'\n'+question);
  assert.equal(after.prompt,before.prompt.slice(0,-(question+'\nAssistant:').length)+after.formatted+'\nAssistant:');
  assert.deepEqual(prompt(after.formatted,after.history),{tokens:after.ids,omitted:0});
  assert.notEqual(after.fingerprint,before.fingerprint);
  assert.equal(after.value,cell.gold.value);
  assert.equal(cue,cell.gold.who+' lives in '+cell.gold.value+'.');
  for(const edge of after.evidence){
    assert.equal(history[edge.sourceTurn][0].slice(edge.start,edge.end),edge.span);
  }
  return 1;
}
let old=0,long=0;
for(const t of held)old+=await check(t);
assert.equal(old,12);
for(const t of challenge()){
  const n=await check(t);
  if(!t.gold)assert.equal(n,0);
  long+=n;
}
assert.equal(long,117);
for(const mode of 'ABC')assert.equal(await check(sample,mode),Number(mode==='C'));
assert.deepEqual(w.snapshot(),snapshot);
const input={question:sample.question,history:sample.history,snapshot};
const off=await prepare(input,'D',{compressionOff:true});
assert.deepEqual(strip(off),strip(await previous(input,'D')));
for(const change of [
  t=>t.reserve=1,t=>t.status='unknown',t=>t.value='Madrid',t=>t.plan.time='past',
  t=>t.plan.target='Helsinki',t=>t.evidence.pop(),t=>t.evidence[0].sourceTurn++,
  t=>t.evidence[1].subject='Otis',t=>t.evidence[2].relation='pet',t=>t.evidence[2].end--,
  t=>t.evidence[3].polarity='negative',t=>t.evidence[3].valueSpan.start++
]){
  const t=structuredClone(off);
  change(t);
  assert.equal(shortenPath(t,sample.history),t);
}
const raw={status:'ok',text:'Jelena lives in Darwin.'};
for(const [i,[q]] of sample.history.entries()){
  const p=w.preview(q,i);
  if(i>0&&i<5)await w.commit([0],p.revision);
  else w.reject();
}
const saved=w.snapshot();
const turn=await prepare({question:sample.question,history:[],snapshot:saved},'D');
assert(turn.compression&&turn.evidence.every(e=>e.approved&&e.source==='cell'));
const repaired=await finish(turn,raw,w.snapshot());
assert.equal(repaired.raw.text,raw.text);
assert.equal(repaired.checked,turn.compression.cue);
assert(repaired.verified);
assert(!(await finish(turn,{...raw,status:'cancelled'},w.snapshot())).verified);
assert.deepEqual(w.snapshot(),saved);
await w.forget(turn.evidence[0].id);
const stale=await finish(turn,raw,w.snapshot());
assert(stale.stale&&!stale.verified);
const missing=await prepare({question:sample.question,history:[],snapshot:w.snapshot()},'D');
assert(missing.status==='unknown'&&!missing.compression);
console.log({held:held.length,compressed:old,long:challenge().length,compressedLong:long,
  controls:'A–D, unchanged history, original offsets, malformed inputs, cancellation, stale cells and guard passed'});
