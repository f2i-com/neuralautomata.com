import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from './lexicon.mjs';
import {newLexicon,label} from './turns.mjs';
import {vocab} from './weights.mjs';

const read=(text,lex)=>parse(text,lex,vocab);
const ids=t=>t.ids;
const initial=newLexicon();
const profile=read('Mira lives in Hobart and works as a nurse. She likes tea.',initial);
assert.deepEqual(initial,newLexicon());
assert.deepEqual(profile.lex,{
  names:['Mira'],values:['Hobart','nurse','tea'],topics:['preference','city','job'],focus:'Mira',topic:'preference'
});
assert.deepEqual(profile.turns.map(ids),[[12,81,20,2],[79,82,21,2],[79,80,22,2]]);
assert.deepEqual(profile.turns.map(t=>t.ref),[false,true,true]);
const updated=read('Actually, she lives in Melbourne. Where does she live?',profile.lex);
assert.deepEqual(updated.turns.map(ids),[[79,81,23,2],[4,5,79,81,3]]);
assert.deepEqual(updated.lex.values,['Hobart','nurse','tea','Melbourne']);
assert.deepEqual(read('Mira moved to Perth.',profile.lex).turns[0].ids,[12,81,23,2]);
assert.deepEqual(read('She works as an engineer.',profile.lex).turns[0].value,'engineer');
assert.equal(read('Mira’s job is a nurse.',profile.lex).turns[0].name,'Mira');
// First person is always an explicit mention of a single local label.
const personal=read('I live in Sydney and work as a chef. My hobby is chess. I like tea.',profile.lex);
assert.deepEqual(personal.lex.names,['Mira','You']);
assert.deepEqual(personal.turns.map(ids),[[13,81,23,2],[79,82,24,2],[13,83,25,2],[13,80,22,2]]);
assert.deepEqual(personal.turns.map(t=>t.value),['Sydney','chef','chess','tea']);
const afterMira=read('Tell me about Mira',personal.lex).lex;
for(const [text,topic] of [
  ['Where do I live?',81], ['What do I like?',80], ['What do I do for work?',82],
  ['What’s my hobby?',83], ['My job?',82], ['Could you remind me where I live?',81]
]){
  const [turn]=read(text,afterMira).turns;
  assert.deepEqual(turn.ids,[4,5,13,topic,3],text);
  assert.equal(turn.name,'You');
  assert.equal(turn.ref,false);
}
assert.equal(read('What about me?',personal.lex).turns[0].name,'You');
assert.equal(read('I’m a pilot.',afterMira).turns[0].value,'pilot');
assert.equal(read('Actually, I’m now a ceramic artist.',afterMira).turns[0].value,'ceramic artist');
assert.equal(read('Mira is now an engineer.',afterMira).turns[0].value,'engineer');
assert.deepEqual(read('Where am I based?',afterMira).turns[0].ids,[4,5,13,81,3]);
assert.equal(read('I work as a chef.',afterMira).turns[0].name,'You');
assert.equal(read('What do you know about me?',afterMira).turns[0].kind,'summary');
assert.equal(read('What do you remember about me?',afterMira).turns[0].name,'You');
assert.equal(read('My favourite colour is gold.',afterMira).turns[0].topic,'colour');
assert.throws(()=>read('Where do I live?',profile.lex),/yourself/);

const attributes=read('Her favourite colour is teal. Her hobby is chess. Mira has a dog named Pip. '+
  'Her favorite food is apple pie. Her star sign is Aries.',profile.lex);
assert.deepEqual(attributes.lex.topics,['preference','city','job','colour','hobby','pet','food','star sign']);
assert.deepEqual(attributes.turns.map(t=>t.value),['teal','chess','Pip','apple pie','Aries']);
assert.deepEqual(attributes.turns.map(ids),[[79,83,23,2],[79,84,24,2],[12,85,25,2],[79,86,26,2],[79,87,27,2]]);
assert.deepEqual(read('Mira’s dog is called Pip.',attributes.lex).turns[0].ids,[12,85,25,2]);

for(const [topic,sentences] of Object.entries({
  city:['Where does she live?', 'Where does Mira live?', 'Could you tell me where Mira lives?', 'And her city?'],
  job:['What does she do for work?', 'What does he do for a living?', 'And her job?', 'What is Mira’s occupation?'],
  preference:['What do they like?', 'What does Mira like now?', 'What does she prefer?'],
  colour:['What’s her favorite color?', 'What is Mira’s favourite colour?', 'What colour does he like best?'],
  pet:['What is her pet called?', 'What’s her dog’s name?', 'What is Mira’s dog called?'],
  food:['What does she like to eat?', 'What is Mira’s favourite meal?'],
  hobby:['What does she do for fun?', 'What is Mira’s hobby?'],
  'star sign':['What is her star sign?', 'And Mira’s star sign?']
})){
  for(const text of sentences){
    const {lex,turns}=read(text,attributes.lex);
    assert.equal(turns.length,1,text);
    const [turn]=turns;
    assert.equal(turn.kind,'ask',text);
    assert.equal(turn.value,null,text);
    assert.equal(turn.topic,topic,text);
    assert.equal(lex.topic,topic,text);
    assert.equal(turn.ref,!text.includes('Mira'),text);
    assert.deepEqual(turn.ids,[4,5,turn.ref?79:12,80+attributes.lex.topics.indexOf(topic),3],text);
  }
}

// A follow-up carries only the last topic. A summary asks the player for a
// set of independent model reads. Its answer is absent from the spelling lists.
const both=read('Niko lives in Taupō. Where does Mira live?',profile.lex);
assert.equal(both.lex.focus,'Mira');
for(const text of ['What about Niko?', 'How about Niko?', 'And Niko?']){
  const follow=read(text,both.lex);
  assert.deepEqual(follow.turns[0].ids,[4,5,13,81,3]);
  assert.equal(follow.lex.focus,'Niko');
  assert.deepEqual(read('And her job?',follow.lex).turns[0].ids,[4,5,79,82,3]);
}
for(const text of ['Tell me about Mira', 'What do you remember about her?', 'Could you tell me about Mira?']){
  const {turns,lex}=read(text,both.lex);
  const [turn]=turns;
  assert.equal(turn.kind,'summary');
  assert.equal(turn.name,'Mira');
  assert.equal(turn.ref,text.includes(' her'));
  assert.equal(turn.topic,null);
  assert.equal(turn.value,null);
  assert.deepEqual(turn.ids,[]);
  assert.equal(lex.topic,null);
  assert.throws(()=>read('What about Niko?',lex),/topic/);
}
const tentative=read('What is her favourite book?',both.lex);
assert.equal(tentative.lex.topics.length,4);
assert.equal(both.lex.topics.length,3);
assert.equal(tentative.turns[0].ids[3],83);

for(const [first,second,topic,value] of [
  ['has moved to New Plymouth','is a violin maker','job','violin maker'],
  ['works as a teacher','is based in Sydney','city','Sydney'],
  ['works as a teacher','has moved to Melbourne','city','Melbourne'],
  ['likes coffee','also lives in Perth','city','Perth'],
  ['is based in Perth','now works as a chef','job','chef'],
  ['is based in Sydney','has a dog named Pip','pet','Pip']
]){
  const pair=read('林雨 '+first+' and '+second+'.');
  assert.deepEqual(pair.lex.names,['林雨']);
  assert.equal(pair.turns[1].ref,true);
  assert.equal(pair.turns[1].topic,topic);
  assert.equal(pair.turns[1].value,value);
}
const mixed=read('Iñaki lives in North Melbourne and works as a science teacher. '+
  'She likes rose tea. She has a dog named Blue Moon. What is her pet called?');
assert.deepEqual(mixed.lex.values,['North Melbourne','science teacher','rose tea','Blue Moon']);
assert.deepEqual(mixed.turns.at(-1).ids,[4,5,79,83,3]);
assert.equal(read('Where does In\u0303aki live?',mixed.lex).turns[0].name,'Iñaki');
assert.deepEqual(read('青山 空’s hobby is 水彩 絵具. What is their hobby?').turns.map(ids),
  [[12,81,20,2],[4,5,79,81,3]]);
assert.equal(read("Will O’Neill likes black tea. What does will o'neill like?").lex.names.length,1);

for(const join of [' and ', ' while ', ' but ', ', ', ', and ', '; ']){
  const pair=read('Mira lives in Perth'+join+'Niko likes coffee.');
  assert.equal(pair.lex.focus,null);
  for(const text of ['Where does she live?', 'What do they like?', 'Works as a chef.', 'Tell me about him.'])
    assert.throws(()=>read(text,pair.lex),/pronoun/i,text);
}
const restored=newLexicon(both.lex);
assert.equal(restored.focus,null);
assert.equal(restored.topic,null);
assert.throws(()=>read('What about Niko?',restored),/topic/);
assert.throws(()=>read('And her job?',restored),/pronoun/i);
assert.doesNotThrow(()=>read('Where does Mira live?',restored));

// An error after one or several valid clauses must not allocate any aliases.
const frozen=Object.freeze({...both.lex,names:Object.freeze(both.lex.names),
  values:Object.freeze(both.lex.values),topics:Object.freeze(both.lex.topics)});
const copy=structuredClone(frozen);
for(const text of [
  '', 'Mira', 'Mira lives in.', 'Mira lives in Perth?', 'Does Mira live in Auckland?',
  'Mira never lived in Perth.', 'She does not like tea.', 'She doesn’t work as a nurse.',
  'Mira hates coffee.', 'Mira might live in Perth.', 'Mira lives in Adelaide or Sydney.',
  'Mira likes tea and Niko does not like coffee.', 'Mira likes tea. Niko hates coffee.',
  'Mira lives in Perth. Where does Juniper live?', 'Tell me about Basil.', 'Where does she live? She likes tea.',
  'What does Mira like? What does Niko like?', 'Mira and Niko live in Adelaide.',
  'Mira moved to Perth last year.', 'Mira likes Unknown.', 'Mira likes <script>.', 'Mira likes '+('a'.repeat(65))+'.', 'Mira likes tea.'.repeat(13),
  'Mira likes one two three four five six seven.', 'Mira lives in Perth.'.repeat(25)
]){
  assert.throws(()=>read(text,frozen),error=>error.constructor===Error&&error.message.length>10,text);
  assert.deepEqual(frozen,copy);
}

// All 64 value slots are contiguous in the table but split in the model
// vocabulary to preserve the old name, colour and reference token indices.
let lex=newLexicon();
for(let i=0;i<64;i++){
  const who='Member'+Math.floor(i/8),field=i%8?'field'+(i%8):'preference';
  const parsed=read(who+'’s '+field+' is item'+i+'.',lex);
  lex=parsed.lex;
  const token=i<12?20+i:88+i-12;
  assert.deepEqual(parsed.turns[0].ids,[12+Math.floor(i/8),80+i%8,token,2]);
  assert.equal(label(token,lex),'item'+i);
}
assert.throws(()=>read('Niko likes item1.',lex),/8 names/);
assert.throws(()=>read('Member0 lives in Perth.',lex),/8 topics/);
assert.throws(()=>read('Member0 likes item64.',lex),/64 values/);
assert.deepEqual(read('Member0 likes item63.',lex).turns[0].ids,[12,80,139,2]);

const forms=JSON.parse(readFileSync(new URL('../phrasing/phrases.json',import.meta.url),'utf8'));
let count=0;
for(const [series,templates] of Object.entries(forms))for(const form of templates){
  const ask=series.endsWith('QUESTIONS');
  const text=form.replace('{name}','Mira').replace('{colour}','teal')+(ask?'?':'.');
  const [turn]=read(text,profile.lex).turns;
  assert.equal(turn.name,'Mira',text);
  assert.equal(turn.kind,ask?'ask':'teach',text);
  assert.equal(turn.value,ask?null:'teal',text);
  count++;
}
console.log('Conversation grammar passed',count,'prior forms, topic changes, cross-person follow-ups, summaries, rejection and all 64 value slots.');
