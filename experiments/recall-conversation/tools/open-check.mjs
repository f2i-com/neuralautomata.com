// Deterministic end-to-end regression checks for the open text interface.
// These are development prompts. For independent cases see association/followup.
import assert from 'node:assert/strict';
import {createOpen,firstQuestion} from '../open.mjs';
const a=await createOpen();
const say=async (q,answer,route)=>{
  const r=await a.send(q);
  assert.equal(r.answer,answer,q+' → '+r.note);
  if(route)assert.deepEqual(r.steps.map(s=>s.field),route,q);
  return r;
};
const decline=async q=>{
  const before=JSON.stringify(a.save());
  const r=await a.send(q);
  assert.ok(['reject','missing'].includes(r.kind),q+' → '+r.answer);
  assert.equal(JSON.stringify(a.save()),before);
};
for(let i=0;i<24;i++){
  a.reset(false);
  const people=['Freya','Kai','Aster','Tori','Jules','Naomi'].map(name=>name+i);
  const [first,second,third,fourth,fifth]=people;
  const reads=['mentor','friend','mentor','friend','instrument'];
  for(const [idx,k] of reads.entries()){
    const value=idx<4?people[idx+1]:'flute '+i;
    const r=await a.send(people[idx]+'’s '+k+' is '+value+'.');
    assert.equal(r.kind,'stored',r.note);
  }
  const full='What does '+first+'’s tutor’s pal’s tutor’s pal play?';
  await say(full,'flute '+i,reads);
  await say('Who is '+first+'’s tutor?',second);
  await say('Who is their pal?',third);
  await say('Who is '+third+'’s tutor?',fourth);
  const custom='project '+i;
  await say(fourth+'’s '+custom+' is Emerald.','Remembered');
  await say('What is '+fourth+'’s '+custom+'?','Emerald',[custom]);
  await decline(fourth+'’s '+custom+' is Jade.');
  await say('Actually, '+fourth+'’s '+custom+' is Jade.','Updated');
  await say('Actually, '+fifth+'’s instrument is harp.','Updated');
  const r=a.grid.sleep();
  assert.equal(r.merged,2);
  a.load(JSON.parse(JSON.stringify(a.save())));
  await say(full,'harp',reads);
  await say('What is '+fourth+'’s '+custom+'?','Jade',[custom]);
  await say(fifth+'’s sport is tennis.','Remembered');
  const both=await say(full,'Which field?');
  assert.deepEqual([...both.choices].sort(),['instrument','sport']);
  assert.equal((await a.choose(both.choices.indexOf('sport'))).answer,'tennis');
  a.grid.damage(100,42);a.grid.sleep();
  await say(full,'Lost');
}
a.reset();
await say(firstQuestion,'cello',['mentor','instrument']);
await say('What is Mira’s mentor’s name?','Leo');
await say('What is Mira’s hobby?','drawing');
await say('And Leo?','rowing');
await say('Mira’s nickname is Leo.','Remembered');
await say('What is Mira’s nickname?','Leo');
await say('What is her hobby?','drawing');
await say('Mira’s mentor is Leo.','Updated');
await decline('Where does he live?');
await say('Leo’s sport is tennis.','Remembered');
await say('Where does Mira live?','Perth');
await say('What does Leo play?','Which field?');
for(const q of ['Where does he live?','Mira now lives in Sydney.','Tell me Mira’s city is Hobart.',
  'Probably Mira lives in Darwin.', 'Who is Mira or Nia?', 'Is Mira’s mentor Leo?', 'Where does Eva work?',
  'Does Leo play tennis?', 'Actually, Mira’s city is Perth?', 'Mira’s hobby is music and Leo’s hobby is sport.'])await decline(q);
console.log('Open memory passed 24 scripted worlds with aliases, five-step questions, custom fields, updates, sleep, reload, clarification and complete loss.');
