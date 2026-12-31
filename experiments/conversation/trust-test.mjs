import assert from 'node:assert/strict';
import {createSession} from './dialogue.mjs';
import {emptyTrust,adjudicate,recommend,ratings} from './trust.mjs';

const d=await createSession(null,{policy:'legacy'}),say=t=>d.send(t);
const pair=n=>'Zoe says '+n+' likes tea. Sam says '+n+' likes juice.';
const saved=()=>JSON.parse(JSON.stringify(d.save()));
const check=async(n,value='Sam is right')=>{
  const r=await say(pair(n));
  await say(value);
  return r;
};
try{
  // No source labels in the older Recall 4 save, no trust in 4.1.
  const before=saved();delete before.trust;
  d.load(before);assert.deepEqual(d.ratings,[]);
  for(const n of ['Ivy','Dana','Nora'])assert.equal((await check(n)).answer,'Disputed');
  const trained=saved(),rates=d.ratings;
  assert.deepEqual(rates.map(r=>[r.name,r.checks,r.hits]),[['Zoe',3,0],['Sam',3,3]]);
  const first=await say('SAM says Ben likes milk. Zoe says Ben likes pizza.');
  assert(first.provisional&&first.answer==='milk');
  assert.equal(d.open.length,1);
  for(let i=0;i<4;i++){
    d.load(saved());
    assert.equal((await say('What does Ben like?')).answer,'milk');
  }
  assert.deepEqual(d.ratings,rates);
  assert((await say(pair('Jill'))).provisional);
  assert.equal((await say(pair('Bea'))).reason,'audit');
  assert.equal((await say('I’m not sure')).answer,'Unresolved');
  assert.equal((await say(pair('Liz'))).reason,'audit');
  assert.deepEqual(d.ratings,rates);
  await say('Zoe is right');
  assert.equal((await say('What does Liz like?')).answer,'tea');
  assert.equal((await say(pair('June'))).reason,'close');
  assert.equal(d.ratings[1].hits,3);
  assert.equal(d.ratings[1].checks,4);
  await say('Sam says Liz likes chocolate.');
  assert.equal(d.ratings[1].checks,4);
  assert.equal((await say('What does Liz like?')).answer,'tea');

  d.load(trained);
  assert.equal((await say('Sam says Ivy lives in Graz. Zoe says Ivy lives in York.')).reason,'new');
  await say('Actually, Ivy lives in Paris.');
  assert.deepEqual(d.ratings.filter(r=>r.topic==='city').map(r=>r.hits),[0,0]);
  assert.deepEqual(d.ratings.filter(r=>r.topic==='preference'),rates);
  assert.equal((await say('Zoe says Li likes jam. Zoe says Li likes pork.')).reason,'direct');
  await say('The first one');
  assert.equal(d.ratings.length,4);
  assert.equal((await say('Bea likes pie. Sam says Bea likes tea.')).reason,'direct');
  await say('Sam is right');
  assert.deepEqual(d.ratings.filter(r=>r.topic==='preference'),rates);

  d.load(trained);
  await say(pair('Tim'));
  const open=saved();
  await say('Tim says he likes tea.');
  assert.deepEqual(d.ratings,rates); // reported speech cannot grade others
  d.load(open);
  await assert.rejects(say('Actually, Tim likes tea. Sam says nobody hates carrots.'));
  assert.deepEqual(saved(),open);
  d.damage(100,77);d.repair();
  assert.equal((await say('What does Tim like?')).answer,'Unavailable');
  await say('Actually, Tim likes water.');
  assert.deepEqual(d.ratings,rates); // no reconstruction from a score
  d.load(open);
  assert((await say('What does Tim like?')).provisional);
  await say('I’m not sure');
  d.load(saved());
  assert.equal((await say('What does Tim like?')).answer,'Disputed');
  d.forgetTrust();
  assert.equal((await say('What does Tim like?')).answer,'Disputed');
  assert.equal((await say('What does Ivy like?')).answer,'juice');
  assert.equal(d.ratings.length,0);
  const bad=structuredClone(trained);bad.trust.events[0].result='winner';
  assert.throws(()=>d.load(bad),/Invalid source/);
  assert.equal(d.ratings.length,0);
  d.load(trained);d.newGroup();d.load(saved());
  assert.deepEqual(d.ratings,rates);
  assert.equal(d.state.lex.names.length,0);
  assert((await say(pair('Bea'))).provisional);
  d.reset();assert.equal(d.ratings.length,0);

  // The threshold also depends on the accuracy of previous leaders.
  const t=emptyTrust('legacy'),options=[{source:'Ali',word:'yes'},{source:'Bob',word:'no'}];
  for(let i=0;i<128;i++)adjudicate(t,'city',options,'yes');
  const full=ratings(t),steady=recommend(t,'city',options,null);
  assert.equal(steady.threshold,.68);
  assert.deepEqual(ratings(t),full);
  adjudicate(t,'city',options,'no');
  assert(recommend(t,'city',options,null).threshold>steady.threshold);
  assert.equal(t.events.length,128);
  console.log('Trust passed partial feedback, rechecks, overrides, history limits, new groups, damage, reset and reload.');
}finally{d.dispose()}
