// Router, isolation and verification tests. Synthetic drafts are deliberate.
// Run development.mjs separately to record end-to-end greedy answers.
import assert from 'node:assert/strict';
import {prepare,finish,workspace,generate} from './chat.mjs';
import {graph,trace} from './events.mjs';
import {prompt} from '../released.mjs';
const w=await workspace(),initial=w.snapshot();
const first='On Monday, May lent Will a camera for the week.';
const hand='On Tuesday, Will handed the camera to Bill because Will’s bag had torn.';
const last='On Wednesday, Bill gave the camera back to May. Bill hoped to borrow it on Friday.';
const after='Who held the camera after Tuesday’s handover?';
const why='Why did Will hand it over?';
const next='Who had it after Wednesday?';
const rows=a=>a.map(q=>[q,'Okay.']);
const fillers=n=>Array.from({length:n},(_,i)=>'We talked about recipe number '+(i+1)+' on the ferry crossing.');
const story=[first,hand,...fillers(19),last];
const ask=(q,h=[],mode='D',opts={})=>prepare({history:rows(h),question:q,snapshot:w.snapshot()},mode,opts);
const draft=text=>({text,status:'ok',tokens:[],ms:0});
for(const [q,value] of [[after,'Bill'],[next,'May'],[why,'Will’s bag had torn'],['Did the Friday loan happen?',null]]){
  for(const mode of 'ABCD'){
    const t=await ask(q,story,mode);
    assert(t.ids.length<=160&&t.history.length<=12&&t.cost<=48);
    assert.deepEqual(t.ids,prompt(t.formatted,t.history).tokens);
    if('AB'.includes(mode)){
      assert(!t.evidence.some(e=>e.source==='cell'||e.relation==='event'));
      assert(!t.verified);
      if(mode==='A')assert.equal(t.formatted,q);
      continue;
    }
    const r=await finish(t,draft('An invented answer.'),w.snapshot());
    assert.equal(t.value,value,q+' '+mode);
    assert.equal(r.verified,!!value);
    assert.equal(r.raw.text,'An invented answer.');
    if(value){
      assert(r.checked.includes(value));
      assert.equal(t.evidence[0].span,first);
      assert.equal(t.evidence[1].span,hand);
      for(const e of t.evidence)assert.equal(story[e.sourceTurn].slice(e.start,e.end),e.span);
      assert(!t.history.some(([s])=>s===first));
    }else assert(r.checked.includes('plan'));
  }
}
const proof=(h,q,opts={})=>trace(rows(h),q,opts);
assert.equal(proof([last,hand,first],next).value,'May');
assert.equal(proof([first,hand.split(' because')[0]+'.'],why).value,null);
assert.equal(proof(story,'Who owns the camera?').value,null);
assert.equal(proof(story,next,{maxSteps:2}).status,'exhausted');
assert.equal(proof(story,next,{maxEvents:1}).status,'exhausted');
assert.equal(proof([...story,'Wednesday was before Monday.'],after).status,'clarify');
const corrected=[...story,'Correction: On Tuesday, Will handed the camera to Rose.'];
assert.equal(proof(corrected,after).value,'Rose');
assert.equal(proof(corrected,next).status,'clarify');
const resolved=[...corrected,'Correction: On Wednesday, Rose gave the camera back to May.'];
assert.equal(proof(resolved,next).value,'May');
assert.equal(proof(resolved,why).value,null);
const returned=proof([...story,'On Thursday, May handed the camera to Will.'],'Who had the camera after Thursday?');
assert.equal(returned.value,'Will');
assert.equal(returned.evidence.length,4);
assert.equal(returned.edges.filter(e=>e.type==='transfer').length,3);
assert(graph(rows(story)).edges.some(e=>e.type==='because'&&e.span==='Will’s bag had torn'));
for(const n of [11,32,64,65]){
  const history=[first,...fillers(n-2),hand];
  const t=await ask(after,history);
  assert.equal(t.value,n===65?null:'Bill');
  if(n===65)assert(t.reason.includes('first lent'));
  assert.equal(t.readTurns,Math.min(64,n));
}
const long=[first,hand.replace('Will’s bag had torn',Array(19).fill('the cupboard was full').join(' and '))];
const overflow=await ask(why,long);
assert(overflow.overflow&&overflow.cost===0);
assert.equal(overflow.formatted,why);
assert.equal((await ask(why,story,'C',{historyOff:true})).value,null);
const planned=graph(rows(['Bill will move to Perth in May.', 'Will will move in May. The price rose.']));
assert.equal(planned.nodes.length,2);
assert.deepEqual(planned.nodes.map(t=>[t.actor,t.time,t.status]),[['Bill','May','plan'],['Will','May','plan']]);
assert.equal(planned.nodes[0].destination,'Perth');
for(const mode of 'AC'){
  const t=await prepare({history:rows(story),question:after,get snapshot(){throw Error('Illegal read')}},mode);
  assert(!t.evidence.some(e=>e.source==='cell'));
}
const listen='That was a rotten day. Just listen.';
const idea='Actually, give me one idea.';
for(const [q,h,act] of [
  [listen,[],'listen'],['There’s a bit more to it.',[listen],'listen'],[idea,[listen],'advise'],
  ['I finally got the bike running!',[listen,idea],'acknowledge'],['Let’s talk about music instead.',[listen],'switch'],
  ['Ask me about my first photo.',[listen],'ask'],['Where do they live?',['Ada lives in Perth. Max lives in York.'],'clarify']
]){
  const t=await ask(q,h);
  assert.equal(t.action,act,q);
  assert(t.cost<=48&&t.ids.length<=160);
  const plain=await ask(q,h,'A');
  assert(!plain.cue&&plain.formatted===q);
  assert.equal((await ask(q,h,'D',{cueOff:true})).cue,'');
}
assert.notEqual((await ask('I listen to music.')).action,'listen');
assert.equal((await ask('There’s more.')).cue,'');
const t=await ask(listen),repair=await finish(t,draft('Try going out?'),w.snapshot());
assert.equal(repair.origin,'Instruction repair');
assert(!repair.checked.includes('?'));
assert.equal(repair.raw.text,'Try going out?');
assert.equal((await finish(t,{status:'cancelled',text:'',tokens:[]},w.snapshot())).verified,false);
assert.deepEqual(w.snapshot(),initial);
const stale=await ask(after,story);
const p=w.preview('Uma lives in Riga.',0);
await w.commit([0],p.revision);
assert((await finish(stale,draft('Bill'),w.snapshot())).stale);
console.log('Four modes, event order, correction, plan, missing cause, 11/32/64/65 windows, intent, budget, source, cancellation, stale proof and isolation passed.');
