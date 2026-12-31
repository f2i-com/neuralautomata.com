import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseClaims} from './attribution.mjs';
import {parse} from './lexicon.mjs';
import {vocab} from './weights.mjs';
import {newLexicon} from './turns.mjs';

const read=(text,lex)=>parseClaims(text,lex,vocab);
const initial=read('Mira lives in Hobart. Mira likes teal.').lex;
const frozen=Object.freeze({...initial,names:Object.freeze(initial.names),
  values:Object.freeze(initial.values),topics:Object.freeze(initial.topics)});
const before=structuredClone(frozen);
const compact=turn=>[turn.name,turn.topic,turn.value,turn.source,turn.intent];
function one(text,expected,lex=frozen){
  const {turns}=read(text,lex);
  assert.equal(turns.length,1,text);
  assert.deepEqual(compact(turns[0]),expected,text);
}

for(const verb of ['says','says that','claims','believes','said','reported','reports that','told me that','tells me']){
  one('Zoe '+verb+' Ivy likes mint tea.',['Ivy','preference','mint tea','Zoe','report']);
}
for(const intro of ['Actually,','In fact,','Now,','I meant','I meant to say','No,','Correction:',
                     'I confirm that','Confirm','These days,','To correct that,']){
  one(intro+' she likes rose tea.',['Mira','preference','rose tea',null,'correct']);
}
for(const phrase of ['Mira now prefers','Mira actually likes','She currently likes','Her preference is now']){
  one(phrase+' coffee.',['Mira','preference','coffee',null,'correct']);
}
one('I like iced tea.',['You','preference','iced tea',null,'correct']);
one('My job is a nurse.',['You','job','nurse',null,'correct']);
one('Mira moved to Perth.',['Mira','city','Perth',null,'correct']);
one('Ivy likes hot soup.',['Ivy','preference','hot soup',null,'plain']);
one('Ivy says she likes pears.',['Ivy','preference','pears','Ivy','correct']);
one('Ivy says my job is a nurse.',['You','job','nurse','Ivy','report']);
one('Ivy says I live in Adelaide.',['You','city','Adelaide','Ivy','report']);
one('Ivy says Ivy likes tea.',['Ivy','preference','tea','Ivy','correct']);
one('IVY says Ivy likes tea.',['Ivy','preference','tea','IVY','correct']);
one('Theo says his job is a chef.',['Theo','job','chef','Theo','correct']);
one('Theo says she lives in London.',['Theo','city','London','Theo','correct']);
one('They now prefer tea.',['Mira','preference','tea',null,'correct']);
one('Sam says Mira actually prefers tea.',['Mira','preference','tea','Sam','report']);
one('Sam says Mira moved to Sydney.',['Mira','city','Sydney','Sam','report']);
one('According to Zoë O’Neill, Mira lives in Perth.',['Mira','city','Perth',"Zoë O'Neill",'report']);
one('林雨 says Aotearoa’s favourite book is Dune.',['Aotearoa','favourite book','Dune','林雨','report']);
one('May says Will O’Grady works as an engineer.',["Will O'Grady",'job','engineer','May','report']);

for(const join of ['. ',' and ',' while ',' but ',' whereas ', '; ', ', but ', ', ']){
  const {turns,lex}=read('Zoë says Ivy likes mint tea'+join+'Sam says Ivy likes apple pie. What does she like?');
  assert.deepEqual(turns.slice(0,2).map(compact),[['Ivy','preference','mint tea','Zoë','report'],
    ['Ivy','preference','apple pie','Sam','report']]);
  assert.deepEqual(lex.names,['Ivy']);
  assert.deepEqual(lex.values,['mint tea','apple pie']);
  assert.deepEqual(turns[2].ids,[4,5,79,80,3]);
  assert(!('source' in turns[2])&&!('intent' in turns[2]));
}
const batch=read('Zoe says Ivy likes tea and now lives in Perth. She works as a nurse. Tell me about her.');
assert.deepEqual(batch.turns.map(t=>t.source),['Zoe','Zoe',null,undefined]);
assert.deepEqual(batch.turns.map(t=>t.intent),['report','report','plain',undefined]);
assert.deepEqual(batch.lex.names,['Ivy']);
assert.deepEqual(batch.lex.topics,['preference','city','job']);
assert.equal(batch.turns.at(-1).kind,'summary');
assert.equal(batch.turns[1].ids[0],79);
const unrelated=read('Sam says Mira likes tea but Zoe says Ivy likes apple pie.');
assert.equal(unrelated.lex.focus,null);
assert.throws(()=>read('What does she like?',unrelated.lex));
assert.deepEqual(read('What does Ivy like?',unrelated.lex).lex.names,['Mira','Ivy']);

// No partial allocation on failure, including when a later report is rejected.
for(const text of [
  '', 'Zoe says.', 'Zoe says Ivy hates tea.', 'Sam says Mira likes tea. Zoe says Mira does not like tea.',
  'Someone says Ivy likes tea.', 'He claims Ivy likes tea.', 'Zoe never said Ivy likes tea.',
  'Zoe might say Ivy likes tea.', 'Zoe doesn’t say Ivy likes tea.', 'Not Zoe says Ivy likes tea.',
  'Zoe says Sam claims Ivy likes tea.', 'According to Zoe, Sam says Ivy likes tea.',
  'Mira likes tea and Zoe says Sam says Ivy lives in Perth.',
  'No, Ivy does not like tea.', 'Sam claims likes tea.', 'Sam says Where does Mira live?',
  'Sam says tell me about Mira.', 'Sam says Ivy likes tea?','Zoe claims Ivy likes tea or coffee.',
  'According to Zoe Ivy likes tea.', 'Zoe and Sam say Ivy likes tea.', 'Sam says Mira and Ivy like tea.',
  'One Two Three Four Five said Ivy likes tea.', 'Z'.repeat(49)+' says Ivy likes tea.',
  'Zoe says Ivy likes tea. '.repeat(13), 'Zoe says Ivy likes tea. '.repeat(25)
]){
  assert.throws(()=>read(text,frozen),Error,text);
  assert.deepEqual(frozen,before);
}

// Preserve the old grammar's neural inputs exactly, including question forms.
const forms=JSON.parse(readFileSync(new URL('../phrasing/phrases.json',import.meta.url),'utf8'));
let checked=0;
for(const [series,templates] of Object.entries(forms))for(const form of templates){
  const text=form.replace('{name}','Mira').replace('{colour}','teal')+(series.endsWith('QUESTIONS')?'?':'.');
  const changed=read(text,frozen),original=parse(text,frozen,vocab);
  assert.deepEqual(changed.lex,original.lex,text);
  assert.deepEqual(changed.turns.map(t=>t.ids),original.turns.map(t=>t.ids),text);
  checked++;
}
assert.deepEqual(frozen,before);
console.log('Attribution, corrections, joined reports, pronouns, rejection and',checked,'previous wordings passed.');
