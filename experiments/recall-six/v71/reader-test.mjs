// Reader checks run on CPU. Fabricated bad drafts exercise the verifier only,
// never the writer benchmarks or the published conversation examples.
import assert from 'node:assert/strict';
import {route} from '../v64/eval/engine.mjs';
import {prompt,encode} from '../released.mjs';
import {threadState,encodeThread,decodeThread} from './state.mjs';
import {featureNames} from './gate.mjs';
import {weights} from './gate-weights.mjs';
import * as current from './chat.mjs';
import * as previous from '../v70/review.mjs';

const pairs=(...u)=>u.map(text=>[text,'All right.']);
const answer=(text,status='ok')=>({status,text,tokens:[]});
const silent=(n=19)=>pairs(...Array.from({length:n},(_,i)=>'We had a short rest on the way, part '+(1+i)+'.'));
const timed=(obj)=>JSON.parse(JSON.stringify(obj,(k,v)=>k==='ms'?undefined:v));
let count=0;
function source(ref,h){
  if(!ref)return;
  const {sourceTurn,start,end,text,spanStart,spanEnd,span}=ref;
  assert(Number.isInteger(sourceTurn)&&sourceTurn<h.length&&sourceTurn>=Math.max(0,h.length-64));
  assert.equal(h[sourceTurn][0].slice(start,end),text);
  assert.equal(h[sourceTurn][0].slice(spanStart,spanEnd),span);
  assert(spanStart<=start&&start<end&&end<=spanEnd);
}
async function run(h,q,opts={},mode='D'){
  count++;
  const job=await route(current,q,h,mode,[],opts),t=job.turn;
  assert.deepEqual(t.ids,prompt(t.formatted,t.history).tokens);
  assert(t.ids.length<=160&&t.cost<=t.reserve);
  for(const k of ['current','previous','first','detail','project','projectOwner','switched'])source(t.thread?.[k],h);
  if(t.context?.active&&!opts.contextOff){
    source(t.context,h);
    assert.equal(t.context.gate.decision,'send');
    assert.equal(t.formatted,t.context.cue+'\n'+q);
  }
  return job;
}

const project=pairs('I’m interested in stained glass.',
  'I called my project Milk Glass.','Correction, the new title is Étoile Bleue.');
const title='What did I call my project?';
const long=[...project,...pairs('By the way, we took the scenic train.'),...silent(26)];
for(const mode of ['C','D']){
  const encoded=encodeThread(long,mode),restored=decodeThread(encoded);
  assert.deepEqual(restored,{history:long,mode});
  const state=threadState(restored.history);
  assert.equal(state.first.text,'stained glass');assert(state.interrupted);
  assert.equal(state.project.text,'Étoile Bleue');
  const q=await run(restored.history,title,{},mode);
  const t=q.turn,r=await q.finish(answer('You called it Milk Glass.'));
  assert(t.context.active);assert.equal(t.context.kind,'project');
  assert.equal(t.cue,'Project: Étoile Bleue');
  assert(t.dropped>2);assert(!t.prompt.includes('Milk Glass'));assert(!t.prompt.includes('stained glass'));
  assert.equal(t.evidence[0].valueSpan.text,'Étoile Bleue');
  assert.equal(t.evidence[0].sourceTurn,2);
  assert.equal(r.raw.text,'You called it Milk Glass.');assert.equal(r.checked,'You called it Étoile Bleue.');
  assert(r.verified);assert.equal(r.origin,'Checked from evidence');
  const ok=await q.finish(answer('You named it Étoile Bleue.'));
  assert.equal(ok.origin,'Verified writer');assert.equal(ok.checked,ok.raw.text);
  for(const stop of ['empty','timeout','error','cancelled']){
    const x=await q.finish(answer('',stop));
    assert(!x.verified&&!x.checked.includes('Étoile Bleue'));
  }
}
for(const k of ['city','private','project','recent']){
 const bad=JSON.parse(encodeThread(long,'D'));
 if(k==='city')bad.history[0][0]='Now I live in Brno.';
 if(k==='project')bad.history[2][0]='I renamed my project Willow.';
 if(k==='recent')bad.history.pop();
 if(k==='private')bad.hidden=true;
 assert.throws(()=>decodeThread(JSON.stringify(bad)));
}
const special=[['A line\nwith a tab\t🌻','東京 and Göteborg.']];
assert.deepEqual(decodeThread(encodeThread(special,'C')).history,special);
for(const h of [[],silent(65),[['','x']],[['x','']],[[4,'x']],[['x','y','z']],pairs('word '.repeat(300))]){
 assert.throws(()=>encodeThread(h,'D'));
}
for(const mode of ['A','B','d',null])assert.throws(()=>encodeThread(project,mode));
for(const str of ['','{}','false','null','[]','[','{"history":42}'])assert.throws(()=>decodeThread(str));
assert.equal(decodeThread(encodeThread(silent(64),'C')).history.length,64);
assert.equal(threadState([...project,...silent(64)]).project,null);

const actor=pairs('I’ve taken up whitewater rafting.');
const switched=[...actor,...pairs('I’ve started etching copper.','Let’s move on to kite surfing.')];
const state=threadState(switched);
assert.deepEqual([state.first.text,state.previous.text,state.current.text],
                 ['whitewater rafting','etching copper','kite surfing']);
const after=threadState([...switched,...pairs('Back to the original subject.')]);
assert.equal(after.current.text,state.first.text);
assert.equal(after.previous.text,state.current.text);
const noFeedback=switched.map(([u])=>[u,'I called my project Phoenix. Let’s talk about golf.']);
assert.deepEqual(threadState(noFeedback),state);
assert(!threadState([['','My hobby is painting.']]).current);
const first=await run([...switched,...silent()],'What did we start out talking about?');
assert.equal(first.turn.value,'whitewater rafting');
assert.equal(first.turn.evidence[0].sourceTurn,0);
assert.equal((await first.finish(answer('Golf.'))).display,'You mentioned whitewater rafting.');
const changed=pairs('I started walking.','Actually, I meant hill running, not walking.');
assert.equal(threadState(changed).first.text,'hill running');
assert.equal((await run(changed,'What was our first topic?')).turn.value,'hill running');
const shot=pairs('My hobby is rock hounding.','I switched from rock hounding to stamp collecting.');
assert.equal(threadState(shot).current.text,'stamp collecting');
assert.equal(threadState(shot).previous.text,'rock hounding');
const abstain=async(h,q)=>{
 const {turn:t,finish}=await run(h,q);
 const r=await finish(answer('You named it Tangle.'));
 assert(!t.context?.active&&!t.evidence.length&&!r.verified,q+' '+JSON.stringify(h.slice(0,4)));
};
for(const u of [
 'I might name my project Tangle.','A neighbour said “I called my project Tangle.”',
 'My colleague called the project Tangle.','What if I named the project Tangle?',
 'I did not call my project Tangle.','If it works, I’m calling the project Tangle.',
 'I’m thinking of calling this project Tangle.','Pretend I named my project Tangle.',
 'I named the project Deer or Tangle.','My dog is named Tangle.','I called the project [Tangle].'
])await abstain(pairs(u),title);
await abstain([],title);
await abstain(noFeedback,title);
await abstain([...project,...silent(64)],title);
for(const q of ['What should I name my project?', 'What was the name of Bruno’s project?',
 'How long is my project name?','Which city did I name my project after?',
 'What did I originally call my project?','What is a good title for my project?'])
 await abstain(project,q);
const conflict=pairs('I named this project Rowan.','I named this project Sorrel.');
assert(threadState(conflict).ambiguous);
await abstain(conflict,title);
const resolved=[...conflict,...pairs('I renamed the project Alpenglow.')];
assert.equal((await run(resolved,title)).turn.value,'Alpenglow');
for(const u of ['That name was wrong.','I’m not calling my project Alpenglow anymore.',
    'Please forget the project name.','I no longer use that name.']){
 const h=[...resolved,...pairs(u)];
 await abstain(h,title);
 assert(!threadState(h).project);
}
const privacy=[...switched,...pairs('Please forget those details.')];
const forget=await run(privacy,'Can you ask about my first hobby?');
assert(!forget.turn.context?.active&&forget.turn.history.length===0);
assert(!forget.turn.prompt.includes('rafting'));
assert(!(await forget.finish(answer('What do you enjoy about whitewater rafting?'))).verified);
assert(!threadState(privacy).first);
const rescope=[...privacy,...pairs('Now I’m learning archery.')];
assert(!threadState(rescope).first);
assert.equal(threadState(rescope).current.text,'archery');
const denied=[...actor,...pairs('I gave up whitewater rafting.')];
await abstain(denied,'What is our first topic?');
const together=pairs('I took up basketry and singing.');
assert(threadState(together).ambiguous);
await abstain(together,'What were we talking about?');
const broad=[...switched,...silent(65),...pairs('I like dancing.')];
assert(!threadState(broad).first);
await abstain(broad,'What was my first topic?');

// Conditional routing, source text fidelity and controlled withholding.
assert.equal(featureNames.length,13);assert.equal(weights.hidden.length,8);
assert.equal(weights.hidden.flat().length+weights.output.length,121);
const ask='What would you like to know about it?';
const covered=await run(actor,ask);
assert(!covered.turn.context.active);assert.equal(covered.turn.cue,'[ask]');
assert(covered.turn.context.gate.visible);
const older=[...actor,...silent(8)];
const hint=await run(older,ask);
assert.equal(hint.turn.cue,'[ask]\nTopic: whitewater rafting');
assert(!hint.turn.context.gate.visible);
assert(!(await hint.finish(answer('Is there anything else?'))).verified);
const back=await run([...switched,...silent()],'Ask about the very first hobby, please.');
assert.equal(back.turn.context.text,'whitewater rafting');
assert.equal(back.turn.cue,'[ask]\nTopic: whitewater rafting');
for(const [h,want] of [[actor,false],[older,true]]){
 for(const gate of ['learned','heuristic','always','never']){
   const t=(await run(h,ask,{gate})).turn;
   assert.equal(t.context.gate.source,gate);
   assert.equal(t.context.active,gate==='always'||gate!=='never'&&want);
   assert.equal(t.action,'ask');
   assert.deepEqual(t.history,(await run(h,ask)).turn.history);
 }
}
const hardStop=(await run(privacy,ask,{gate:'always'})).turn;
assert(!hardStop.context?.active&&!hardStop.history.length);
const noMemory=(await run(actor,ask,{historyOff:true})).turn;
assert(!noMemory.history.length&&!noMemory.context?.active&&!noMemory.thread);
const problem='My grip keeps slipping on the paddle.';
const advice='Could you suggest a practical step?';
const early=[...actor,...pairs(problem)];
const tip=await run(early,advice);
assert.equal(tip.turn.cue,'[suggest]\nEarlier: '+problem);
assert.equal(tip.turn.context.sourceTurn,1);
const interrupt=[...early,...pairs('Quick aside. We went to the park.'),...silent()];
assert(threadState(interrupt).interrupted);
assert(!(await run(interrupt,advice)).turn.context?.active);
assert.equal((await run(interrupt,'Back to rafting. Can I have one idea?')).turn.context.text,problem);
const repaired=[...early,...pairs('I fixed it.')];
assert(!threadState(repaired).detail);
assert(!(await run(repaired,advice)).turn.context?.active);
for(const q of ['Just listen, no tips please.','Don’t offer any suggestions.','No questions for now.',
   'How do I change the subject?','Can you ask something about drawing?','Bye for now!']){
  assert(!(await run(early,q,{gate:'always'})).turn.context?.active,q);
}
const fixed=(await run(long,title,{gate:'never'}));
assert(!fixed.turn.context.active);assert.equal(fixed.turn.cue,'');
assert.equal(fixed.turn.value,'Étoile Bleue');
assert.equal((await fixed.finish(answer('You called it Ember.'))).checked,'You called it Étoile Bleue.');
// Exercise the token boundary without truncating the user's question.
let wide=title;
while(encode(wide+' yes').length<=158)wide+=' yes';
const tight=await run(long,wide,{gate:'always'});
assert(tight.turn.overflow);assert(!tight.turn.context.active);
assert.equal(tight.turn.formatted,wide);
assert.equal(tight.turn.value,'Étoile Bleue');

const memory=await current.workspace(),snapshot=memory.snapshot();
const stable=await current.prepare({history:project,question:title,snapshot},'D');
const stale=await current.finish(stable,answer('You called it Étoile Bleue.'),{...snapshot,revision:snapshot.revision+1});
assert(stale.stale&&!stale.verified);
for(const damage of [t=>{t.evidence[0].valueSpan.end--},t=>{t.focus.ref.text='Tangle'},
  t=>{t.evidence=[]},t=>{t.question='Who is this?'},t=>{t.value='New'},t=>{t.thread.project=null}]){
 const turn=structuredClone(stable);damage(turn);
 const r=await current.finish(turn,answer('You called it Tangle.'),snapshot);
 assert(!r.verified&&r.stale);
}
assert.deepEqual(snapshot,memory.snapshot());
const facts=pairs('Juno is friends with Lyn.','Lyn lives in Tórshavn.');
const city='Where does Juno’s friend live?';
async function equivalent(h,q,mode,opt){
 const old=await route(previous,q,h,mode);
 const app=await run(h,q,opt,mode);
 const compare=obj=>{const {thread,...content}=timed(obj);return content};
 assert.deepEqual(compare(app.turn),compare(old.turn));
 const raw=answer('I’m listening.');
 assert.deepEqual(compare(await app.finish(raw)),compare(await old.finish(raw)));
}
for(const mode of ['A','B','C','D']){
 for(const [h,q] of [[early,advice],[older,ask],[facts,city],[long,title],[project,'What was our first topic?']]){
    await equivalent(h,q,mode,{contextOff:true});
    if(['A','B'].includes(mode))await equivalent(h,q,mode,{});
 }
 if(mode==='A'||mode==='B')continue;
 await equivalent(facts,city,mode,{});
 await equivalent(facts.slice(0,1),city,mode,{});
 await equivalent(pairs('I like violin.','Actually, I prefer oboe now.'),'What did I like before?',mode,{});
}
console.log('Recall 7.1 reader passed',count,'CPU turn checks, state, reload, provenance, privacy and controls.');
