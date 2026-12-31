import assert from 'node:assert/strict';
import {createSession} from './dialogue.mjs';
import {adjudicate,emptyTrust,recommend,ratings} from './trust.mjs';

const d=await createSession(null,{policy:'early'});
const ask=n=>'What does '+n+' like?';
const say=s=>d.send(s);
const report=(name,reverse=false)=>{
  const claims=['Zoe says '+name+' likes tea.','Sam says '+name+' likes juice.'];
  return say((reverse?claims.reverse():claims).join(' '));
};
const reload=()=>d.load(JSON.parse(JSON.stringify(d.save())));
async function confirm(n,winner,reverse=false){
  await report(n,reverse);
  return (await say(winner+' is right')).change;
}
try{
  for(const n of ['Ana','Mila','Kim'])await confirm(n,'Sam');
  const trained=d.save();
  assert.equal((await report('Bea')).answer,'juice');
  const offered=d.save();
  assert.equal((await report('Carl')).reason,'audit');
  assert.equal((await say('Zoe is right')).change.count,1);
  assert.equal((await say(ask('Bea'))).reason,'watch');
  assert.equal((await say('I’m not sure')).answer,'Unresolved');
  reload();
  assert.equal(d.change.count,1);
  assert.equal((await confirm('Frank','sAM',true)).stage,'cleared');
  assert.equal(d.change.count,0);
  d.load(offered);
  assert.equal((await confirm('Carl','ZoE',true)).count,1);
  const once=d.save();
  await report('Dana');
  const neither=await say('Actually, Dana likes nectar.');
  assert.equal(neither.change.stage,'neither');
  assert.equal((await confirm('Fran','Zoe')).count,1);
  d.load(once);
  assert.equal((await confirm('Gino','Zoe',true)).count,2);
  await say('Zoe says Kim likes tea.'); // locked and ungraded
  assert.equal(d.change.count,2);
  reload();
  assert.equal((await confirm('Hank','Zoe')).stage,'switched');
  assert.equal((await say(ask('Ana'))).answer,'juice');
  assert.equal((await say(ask('Bea'))).reason,'revisit');
  assert.equal((await say(ask('Bea'))).answer,'Disputed');
  d.newGroup();reload();
  assert.equal((await report('Ian')).answer,'tea');
  const rates=d.ratings;
  assert.equal(rates.find(x=>x.name==='Zoe').hits,3);
  assert.equal(rates.find(x=>x.name==='Sam').hits,3);
  assert.equal((await say('Sam says Kim lives in Perth. Zoe says Kim lives in Milan.')).reason,'new');
  await say('Sam is right');
  assert.deepEqual(d.ratings.filter(x=>x.topic==='preference'),rates);

  // Old saves omitted both the policy and the originally offered source.
  const old=structuredClone(offered);
  delete old.trust.policy;
  for(const c of old.claims.entries)delete c.original;
  d.load(old);
  assert.equal((await say(ask('Bea'))).answer,'Disputed');
  assert.equal((await say(ask('Ana'))).answer,'juice');
  const bad=structuredClone(offered);
  bad.claims.entries.find(c=>c.review==='offer').original='Pat';
  assert.throws(()=>d.load(bad),/reporter/);
  d.load(trained);
  d.togglePace();reload();
  assert.equal(d.state.trust.policy,'balanced');
  assert((await report('Ben')).provisional);
  assert((await report('Cass')).provisional);
  assert.equal((await report('Dee')).reason,'audit');
  d.forgetTrust();
  assert.equal(d.change,null);
  assert.equal(d.ratings.length,0);
  d.load(trained);
  await confirm('Ben','Zoe');await confirm('Cass','Zoe',true);
  await report('Dee');
  const checked=d.ratings;
  d.damage(100,1);d.repair();reload();
  assert.equal((await say(ask('Dee'))).answer,'Unavailable');
  await say('Actually, Dee likes tea.');
  assert.deepEqual(d.ratings,checked);
  assert.equal(d.change.count,2);

  // The same name in other topics never earns credit on this topic.
  const t=emptyTrust(),duo=[{source:'Sam',word:'tea'},{source:'Zoe',word:'cake'}];
  for(let i=0;i<3;i++)adjudicate(t,'food',duo,'tea');
  assert.equal(recommend(t,'city',duo,null).reason,'new');
  assert.equal(adjudicate(t,'food',duo,'cake').count,1);
  assert.equal(adjudicate(t,'food',duo,'cake').count,2);
  const three=[duo[0],{source:'Lou',word:'milk'}];
  adjudicate(t,'food',three,'tea');
  assert.notEqual(adjudicate(t,'food',duo,'cake').stage,'switched');
  assert.equal(ratings(t).length,3);
  console.log('Switch detection passed order, interruptions, review, score restart, pace, older saves, loss and isolated topics.');
}finally{d.dispose()}
