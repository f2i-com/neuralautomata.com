import assert from 'node:assert/strict';
import {createSession} from './dialogue.mjs';

const d=await createSession();
const send=(s,opts)=>d.send(s,opts);
const ask='What does Ivy like?';
const pair='Zoe says Ivy likes tea. Sam says Ivy likes juice.';
const saved=()=>JSON.parse(JSON.stringify(d.save()));
const answer=async(q,expected)=>assert.equal((await send(q)).answer,expected,q);
try{
  // The last statement in a message need not be the clarification target.
  const start=await send(pair+' Dana likes pears.');
  assert.equal(start.name,'Ivy');
  assert.equal(d.state.lex.focus,'Ivy');
  await send('Actually, she likes tea.');
  await answer(ask,'tea');
  await answer('What does Dana like?','pears');
  assert.deepEqual(d.open,[]);

  for(const [text,result] of [['Sam is right','juice'],['Ivy likes tea.','tea'],
    ['She likes juice.','juice'],['Actually, it’s peach tea.','peach tea'],
    ['Neither, it is milk.','milk'],['It’s actually coffee','coffee'],['the first one','tea']]){
    d.reset();
    await send(pair);
    await send(text);
    assert.equal(d.open.length,0,text);
    d.load(saved());
    await send('Zoe says Ivy likes cola.');
    await answer(ask,result);
  }

  d.reset();
  await send('Zoe says Ivy likes tea, but actually Ivy likes juice.');
  assert.equal(d.open.length,0);
  await answer(ask,'juice');
  for(let i=0;i<70;i++)await send('Zoe says Ivy likes item'+i+'.');
  assert.deepEqual(d.state.lex.values,['tea','juice']);
  const report=await send('Zoe says Ivy likes orange. Dana likes pears.');
  assert.match(report.note,/Stored 1 fact\./);
  assert.deepEqual(d.state.lex.values,['tea','juice','pears']);
  await answer('What does Dana like?','pears');
  await send('Actually, Ivy likes coffee.');
  d.damage(100,99);
  d.repair();
  await answer('Zoe says Ivy likes tea.','Unavailable');
  await answer(ask,'Unavailable');

  d.reset();
  await send('Ivy lives in Perth.');
  const old=saved();
  delete old.claims; // protected Recall 4 save from before the upgrade
  d.load(old);
  await answer('Where does Ivy live?','Perth');
  await send(pair);
  const base=saved();
  await assert.rejects(send('Mira likes sea glass. Sam says Ivy does not like tea.'));
  assert.deepEqual(saved(),base);
  assert.equal(d.pending.name,'Ivy');
  await answer('I’m not sure','Unresolved');
  assert.equal(d.open.length,1);
  d.visit();
  await assert.rejects(send('She likes tea.'));
  await assert.rejects(send('second'));
  await answer('Tell me about Ivy.','Disputed');
  await send('Zoe says Ivy likes soda.');
  assert.deepEqual(d.pending.choices.map(c=>c.word),['tea','juice']);
  assert(!d.state.lex.values.includes('soda'));
  d.damage(50,11);
  d.repair();
  d.load(saved());
  await answer(ask,'Disputed');
  await send('The second one',{option:1});
  await answer(ask,'juice');
  await answer('Where does Ivy live?','Perth');

  const invalid=structuredClone(base);
  invalid.lex.names.push('Dana');
  invalid.claims.entries[0].person=1;
  assert.throws(()=>d.load(invalid),/Invalid report/);
  await answer(ask,'juice');
  const wrong=structuredClone(base);
  wrong.claims.entries[0].alternate[4]=Infinity;
  assert.throws(()=>d.load(wrong),/Invalid report/);
  d.load(base);
  d.damage(100,21);
  const gone=saved();
  assert(gone.claims.entries[0].alternate.every(x=>x===0));
  d.load(gone);
  d.repair();
  await answer(ask,'Unavailable');
  assert.equal(d.pending,null);
  await send('Actually, Ivy likes water.');
  await answer(ask,'water');
  console.log('Correction focus, choices, deferral, rejected reports, saved data and damage passed.');
}finally{d.dispose()}
