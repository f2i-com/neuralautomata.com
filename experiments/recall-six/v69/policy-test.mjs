import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {predict} from './choice.mjs';
import {parameters} from './policy.mjs';
import {workspace,prepare,finish} from './chat.mjs';
import * as previous from '../v68/review.mjs';
const dir=process.argv[2];
if(dir){
 const cases=JSON.parse(read(dir+'/parity.json','utf8'));
 let maxDelta=0;
 for(const [q,expected,prob] of cases){
   const out=predict(q);
   assert.equal(out.label,expected);
   maxDelta=Math.max(maxDelta,Math.abs(prob-out.confidence));
 }
 assert(maxDelta<.0001);
 console.log('Policy parity',cases.length,'maximum probability difference',maxDelta);
}
const w=await workspace();
const snapshot=w.snapshot();
const actor=(question,history=[])=>({question,history,snapshot});
const samples=[
 ['Just listen for a minute. I had a tough day.','listen'],
 ['I’m getting into pottery. Could you give me one tip?','advise'],
 ['Can you ask me something about my garden?','ask'],
 ['No tips, just one question please.','ask'],
 ['I have to go to work tomorrow','acknowledge'],
 ['I don’t like jazz anymore.','acknowledge'],
 ['Please don’t ask me anything.','listen'],
 ['Hi!','acknowledge']
];
for(const [q,expected] of samples){
 const x=actor(q);
 const t=await prepare(x,'D');
 assert.equal(t.action,expected,q);
 assert(t.ids.length<=160);
 assert.deepEqual((await prepare(x,'D',{choiceOff:true})).ids,(await previous.prepare(x,'D')).ids);
 for(const mode of ['A','B'])assert.deepEqual((await prepare(x,mode)).ids,(await previous.prepare(x,mode)).ids);
}
for(const [q,h] of [
 ['Where does Aya live?',[['Aya lives in Reykjavík.','Okay.']]],
 ['What do I like?', [['I like jazz.','Okay.'],['I don’t like jazz anymore.','Okay.']]],
 ['What was the first hobby I mentioned?', [['I enjoy sailing.','Okay.'],['I like pottery now.','Okay.']]],
 ['Where do I live?', []],
 ['Mara lives in London.', []]
]){
 const x=actor(q,h),t=await prepare(x,'D');
 assert(!t.choice?.active,q);
 const prior=await previous.prepare(x,'D');
 assert.deepEqual(t.ids,prior.ids);
 assert.deepEqual(t.evidence,prior.evidence);
 const r=await finish(t,{status:'cancelled',text:''},snapshot);
 assert(!r.bound&&!r.verified);
}
assert.deepEqual(snapshot,w.snapshot());
console.log('Passed choice, evidence, cancellation, history and mode tests with',parameters,'parameters');
