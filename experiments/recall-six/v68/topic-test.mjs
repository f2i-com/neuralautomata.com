import assert from 'node:assert/strict';
import * as current from './chat.mjs';
import * as old from '../v67/chat.mjs';
import {finish as display67} from '../v67/display.mjs';
import {probes} from '../v67/eval/protocol.mjs';
import {challenge} from './topic-challenge.mjs';
import {prompt} from '../released.mjs';
import {missingHint} from './missing.mjs';

const w=await current.workspace(),before=w.snapshot();
const raw={status:'ok',text:'Bye now!'},h=rows=>rows.map(s=>[s,'Okay.']);
const step=(question,rows,mode='D',opt={})=>current.prepare({question,history:h(rows),snapshot:w.snapshot()},mode,opt);
const all=[...challenge(),...probes().filter(r=>r.family==='callback')];
for(const {question,history,gold,family} of all){
  const input={history,question,snapshot:before};
  const t=await current.prepare(input,'D'),r=await current.finish(t,raw,before);
  assert(t.topic&&t.cost<=48&&t.ids.length<=160&&!t.overflow);
  assert.deepEqual(prompt(t.formatted,t.history),{tokens:t.ids,omitted:0});
  assert.deepEqual(raw,r.raw);
  assert.equal(r.verified,!!(gold.value||gold.topic));
  if(r.verified){
    const [e]=r.evidence,u=history[e.sourceTurn][0];
    assert.equal(e.value,gold.value||gold.topic);
    assert.equal(e.sourceTurn,gold.source??0);
    assert.equal(u.slice(e.start,e.end),e.span);
    assert.equal(u.slice(e.valueSpan.start,e.valueSpan.end),e.value);
    assert.equal(r.checked.includes('?'),gold.ask??/^Ask me/.test(question));
    assert(r.checked.includes(e.value));
  }else{
    assert.equal(t.evidence.length,0);
    assert.equal(t.cue,'');
    if(family==='refusal')assert.equal(t.history.length,0);
  }
}
const history=['I like jazz.','Actually, I prefer folk music now.'];
for(const [question,target] of [['What do I like now?','folk music'],['What did I like before?','jazz']]){
  for(const mode of ['C','D']){
    const t=await step(question,history,mode);
    assert.equal(t.value,target);
    const a=await current.finish(t,{status:'cancelled',text:''},before);
    assert(!a.verified);
  }
  for(const mode of ['A','B']){
    assert(!(await step(question,history,mode)).topic);
  }
}
const callback='What was the first hobby I mentioned?';
for(const history of [
  ['I might start skating.'],['My cousin started skating.'],['“I started skating.”'],
  ['I started skating.','Please forget my hobbies.'],['I started skating.',...Array(64).fill('Hello.')],
  ['I started skating. Please do not save this.'],['If I started skating, I might fall.']
]){
  const t=await step(callback,history);
  assert(!t.value&&!t.cue&&!t.evidence.length);
}
const q='Ask me about the first hobby I mentioned.',ctx=['I started painting.','I tried origami yesterday.'];
const disabled=await step(q,ctx,'D',{topicsOff:true});
const previous=await old.prepare({history:h(ctx),question:q,snapshot:before},'D');
assert.deepEqual(disabled.ids,previous.ids);
assert.deepEqual(disabled.evidence,previous.evidence);
const first=await step(q,ctx);
assert.equal(first.value,'painting');
const good={status:'ok',text:'What do you enjoy about painting?'};
assert.equal((await current.finish(first,good,before)).checked,good.text);
const names=['Mira Stone is friends with Theo. Mira Hart is friends with Nora.'];
assert(!(await step('Where does Mira’s friend live?',names)).missingHint);
for(const [question,target] of [['Where does Mira Stone’s friend live?','Where does Theo live?'],
 ['Where does Mira Stone’s friend’s friend live?','Who is Theo’s friend?']]){
  const t=await step(question,names),r=await current.finish(t,raw,before);
  assert.equal(t.missingHint.question,target);
  assert.equal(r.verified,false);
  assert.equal(r.checked,target);
  assert.equal(r.raw.text,raw.text);
  assert(t.formatted.startsWith(t.reason+'\n'));
  assert(!(await step(question,names,'D',{missingHintOff:true})).missingHint);
  const broken=structuredClone(t);
  broken.evidence[0].valueSpan.start++;
  assert(!missingHint(broken,h(names)));
}
for(const question of ['Hey! How’s it going?','How’s it going?']){
  const t=await step(question,[]);
  assert(t.greeting&&!t.cue);
  const prior=await step(question,[],'D',{greetingOff:true});
  assert.equal(prior.action,'close');
}
for(const question of ['Hey! How’s it going? See you later.','Hey! How’s it going? No questions.'])
  assert(!(await step(question,[])).greeting);
const commute=await step('Actually, Mia lives in Darwin.',[]);
assert.equal((await current.finish(commute,raw,before)).checked,(await display67(commute,raw,before)).checked);
const big=await step("Where does Anikó's friend's friend's friend live?",
  ['Anikó is friends with Brynna.','Brynna is friends with Vasiliy.','Vasiliy is friends with Jelena.','Jelena lives in Helsinki.']);
assert(big.compression&&big.evidence.length===4);
assert.deepEqual(w.snapshot(),before);
const p=w.preview('Mira lives in Derby.',0);
await w.commit([0],p.revision);
const stale=await current.finish(first,good,w.snapshot());
assert(stale.stale&&!stale.verified);
assert.equal((await step('Where does Mira live?',[])).value,'Derby');
console.log('Passed',all.length,'topic turns, opt-outs, dialogue and graph controls, source spans, revision checks, missing details and greetings.');
