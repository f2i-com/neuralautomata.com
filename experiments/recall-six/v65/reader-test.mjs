// Independent interface tests. These draft strings test only the guards.
import assert from 'node:assert/strict';
import {workspace,prepare,finish} from './chat.mjs';
const w=await workspace();
const ask=(question,history=[],mode='D',opts={})=>prepare({
  history:history.map(v=>typeof v==='string'?[v,'Okay.']:v),question,
  get snapshot(){assert('BD'.includes(mode));return w.snapshot()}
},mode,opts);
const answer=(t,text)=>finish(t,{text,status:'ok',tokens:[]},w.snapshot());
for(const name of ['Noël','Léa','Maëlys','João','Anaïs','Íñigo','Sørén','Hà','Mélina','Łukasz','Çınar','D’Arcy','李安','Ada-Lynn']){
  const literal=name.normalize('NFD'),text='☀️ '+literal+' lives in São Luís. Nia lives in Berlin.';
  const p=w.preview(text);
  assert.equal(p.items.length,2,name);
  assert.equal(p.items[0].personSpan.text,literal);
  const v=p.items[0].valueSpan;
  assert.equal(text.slice(v.start,v.end),'São Luís');
  w.reject();
  for(const q of ['Where does '+name+' live?', 'What’s '+name+'’s current city?', 'Do you happen to know where '+name+' lives?']){
    for(const mode of 'CD'){
      const t=await ask(q,[text],mode);
      assert.equal(t.value,'São Luís',q+' '+JSON.stringify(t.plan));
      assert.equal(t.evidence[0].personSpan.text,literal);
      assert.equal((await answer(t,'Nia lives in Berlin.')).origin,'Checked from evidence');
    }
  }
}
for(const city of ['León','Noël','A Coruña','Białystok','Nagoya']){
  const story='Jo lives in '+city+'.';
  assert.equal((await ask('Where does Jo live?',[story])).value,city);
}
const story='Noël lives in Hobart. Zoë lives in Darwin.';
for(const [source,q] of [
  ['Vera is a local in Ghent.', 'What town is Vera a resident of?'],
  ['Vera is based out of Ghent.', 'Which city is Vera based out of?'],
  ['Vera lives in the city of Ghent.', 'What part of the world does Vera live in?'],
  ['Vera makes her home in Ghent.', 'Which place is home to Vera?']
])assert.equal((await ask(q,[source])).value,'Ghent',source);
const possessive=w.preview('Ari’s home is Berlin.').items[0];
assert.equal(possessive.personSpan.text,'Ari');
const repeated=w.preview('Jordan lives in Jordan.').items[0];
assert.equal(repeated.valueSpan.start,16);
w.reject();
assert.equal((await ask('Where does Noël live?',[story])).value,'Hobart');
assert.equal((await ask('And Zoë?',[story,'Where does Noël live?'])).value,'Darwin');
assert.equal((await ask('Where does Mira’s friend live?',['Mira is friends with Leo. Leo lives in Perth.','Actually, Leo lives in Hobart.'])).value,'Hobart');
const pair='Alex Hill lives in Lima. Alex North lives in Bristol.';
for(const q of ['Where do they live?','Which town does Alex live in?']){
  const h=[pair,q];
  assert.equal((await ask(q,[pair])).status,'clarify');
  assert.equal((await ask('I meant Alex North.',h)).value,'Bristol');
  assert.equal((await ask('Alex Hill please.',h)).value,'Lima');
  assert.equal((await ask('Alex Hill please.')).value,null);
}
const who='Where does Jose live?',accented='José lives in Madrid.';
const thin=await ask(who,[accented]);
assert.equal(thin.status,'clarify');
assert.match(thin.reason,/José/);
assert.equal((await ask('José',[accented,who])).value,'Madrid');
assert.equal((await ask(who,[accented,'Jose lives in Lima.'])).value,'Lima');
const row=w.preview(accented);
await w.commit([0],row.revision);
for(const m of 'BD'){
  assert.equal((await ask(who,[],m)).status,'clarify');
  assert.equal((await ask('José',[who],m)).value,'Madrid');
}
assert.equal((await ask(who,[],'C')).status,'unknown');
assert.equal((await ask('José',[who],'C')).value,null);
assert.equal(w.preview('Ryan regularly plays the saxophone.').items[0]?.subject,'Ryan');
for(const span of ['Milo does not live in Athens.', 'Noël doesn’t live in Madrid.', 'Greta could live in Leeds.',
  'Ana will live in Tokyo.', 'Milo used to live in Rome.', 'Where might Noël live?', 'Jo says Amal lives in Lisbon.',
  'I am travelling in Vienna.', 'Would Sarah live in Bristol?', 'I’ll never live in Oslo.']){
  assert.equal(w.preview(span).items.length,0,span);
}
const listen='It’s been a rough day in the garden. Just listen.';
const idea='Actually, give me one idea for gardening.';
for(const [q,h,act,re] of [
  [listen,[],'listen',/hear|listen|here|rough|hard/iu],
  [idea,[listen],'advise',/garden|plant|soil/i],
  ['Ask me about my first photo.',[listen,idea],'ask',/photo.*\?/i],
  ['I finally finished my painting! No questions, please.',[],'acknowledge',/did it|congratulations|well done|great|celebrat/i],
  ['Let’s talk about archaeology instead.',[listen],'switch',/archaeology/i],
  ['Give me a single suggestion for birdwatching.',[idea],'advise',/birdwatching/i],
]){
  const t=await ask(q,h);
  assert.equal(t.action,act,q);
  const a=await answer(t,'Have you checked your tyres?');
  assert.equal(a.raw.text,'Have you checked your tyres?');
  assert.equal(a.origin,'Instruction repair');
  assert.match(a.checked,re);
  if(act!=='ask'&&act!=='switch')assert(!a.checked.includes('?'));
  assert.equal((await ask(q,h,'A')).cue,'');
}
const seen=new Set(),history=[];
for(const q of ['I need to vent.','It’s been hard.','That’s part of it.','There’s more.']){
  const t=await ask(q,history);
  const r=await answer(t,'I’m listening. Take your time.');
  assert.equal(t.action,'listen');
  assert(!seen.has(r.checked),r.checked);
  seen.add(r.checked);
  history.push([q,r.checked]);
}
console.log('Reader 6.5 accents, source offsets, scoped clarification, modal guards and explicit actions passed.');
await import('./parser/test.mjs');
await import('./question-test.mjs');
await import('./entity-test.mjs');
await import('./scenario-test.mjs');
