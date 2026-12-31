import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {vocab as earlier} from '../phrasing/weights.mjs';
import {parse} from './lexicon.mjs';
import {vocab} from './weights.mjs';

assert.deepEqual(vocab,[...earlier,'<ref>']);
const read=(text,lex)=>parse(text,lex,vocab);
const ids=turn=>turn.ids;
const named=['Zuri','Niko'];
const values=['dragon fruit','sea glass'];

// A compound entry is split without sharing a name slot or a value binding.
const start=read('Zuri likes dragon fruit and Niko prefers sea glass. What does Zuri like?');
assert.deepEqual(start.lex,{names:named,values,focus:'Zuri'});
assert.deepEqual(start.turns.map(ids),[[12,7,20,2],[13,8,21,2],[4,5,12,6,3]]);
for(const join of [' and ',' while ',' but ',' whereas ',', ', ', and ', ', while ', '; ']){
  const pair=read('Zuri likes dragon fruit'+join+'Niko prefers sea glass.');
  assert.deepEqual(pair.lex,{names:named,values,focus:null});
  assert.deepEqual(pair.turns,start.turns.slice(0,2));
  assert.throws(()=>read('What does she like?',pair.lex),/pronoun/);
  assert.throws(()=>read('They love coffee.',pair.lex),/pronoun/);
  assert.equal(read('What does Niko like?',pair.lex).lex.focus,'Niko');
}
assert.deepEqual(read('Now, Zuri likes dragon fruit.').turns[0].ids,[9,12,7,20,2]);
assert.deepEqual(read('Zuri likes dragon fruit now, Niko prefers sea glass.').lex,
  {names:named,values,focus:null});
const rewrite=read('She now likes mango sorbet.',start.lex);
assert.deepEqual(rewrite.lex,{names:named,values:[...values,'mango sorbet'],focus:'Zuri'});
assert.deepEqual(start.lex,{names:named,values,focus:'Zuri'});
assert.deepEqual(rewrite.turns[0].ids,[79,9,7,22,2]);
assert.equal(rewrite.turns[0].name,'Zuri');
assert.equal(rewrite.turns[0].ref,true);

// The network sees exactly the same reference token regardless of the
// previous name. The resolved label is metadata for the on-screen explanation.
for(const text of ['What does she prefer?', 'What does he like now?', 'What do they like?',
                   'What is her favourite colour?', "What's his favorite color?",
                   'What is their top choice?', 'They prefer ginger.', 'Her favourite is ginger.',
                   'He now likes ginger.', 'She would choose ginger.']){
  const [a,b]=named.map(focus=>read(text,{...start.lex,focus}).turns[0]);
  assert.equal(a.name,'Zuri');
  assert.equal(b.name,'Niko');
  assert.deepEqual(a.ids,b.ids);
  assert.ok(a.ids.includes(79)&&!a.ids.some(t=>t>=12&&t<20),text);
  if(text.endsWith('?'))assert.ok(!a.ids.some(t=>t>=20&&t<32));
  assert.throws(()=>read(text,{...start.lex,focus:null}),/pronoun/);
}
assert.deepEqual(read('Will enjoys kayaking and May adores skiing. What does May enjoy?').turns.map(ids),
  [[12,7,20,2],[13,7,21,2],[4,5,13,6,3]]);
const same=read('Élodie likes jade and she now likes river blue. What does she like?');
assert.equal(same.lex.focus,'Élodie');
assert.deepEqual(same.turns.map(t=>t.ref),[false,true,true]);
const chain=read("Jun prefers cherry tea. Rei likes matcha. What's their favourite?");
assert.equal(chain.lex.focus,'Rei');
assert.deepEqual(chain.turns.map(t=>t.name),['Jun','Rei','Rei']);
const independent=read('Rose likes violet. Violet likes rose. Rose now likes rose. What does Violet like?');
assert.deepEqual(independent.lex,{names:['Rose','Violet'],values:['violet','rose'],focus:'Violet'});
assert.deepEqual(independent.turns.map(ids),[[12,7,20,2],[13,7,21,2],[12,9,7,21,2],[4,5,13,6,3]]);
const fresh=read('Zoë Chen loves blackcurrant lemonade. Zoë Chen prefers jasmine tea. What does Zoe\u0308 Chen like?');
assert.deepEqual(fresh.lex,{names:['Zoë Chen'],values:['blackcurrant lemonade','jasmine tea'],focus:'Zoë Chen'});
assert.equal(read('What does ZOË CHEN like?',fresh.lex).turns[0].name,'Zoë Chen');
assert.deepEqual(read('青山 空 likes 抹茶. What does 青山 空 like?').turns.map(ids),[[12,7,20,2],[4,5,12,6,3]]);
assert.deepEqual(read("O’Neill likes Earl Grey. O'Neill prefers earl grey.").lex,
  {names:["O'Neill"],values:['Earl Grey'],focus:"O'Neill"});
assert.deepEqual(read("Gray is Mira’s favorite color. What's Mira's favourite colour?").turns.map(ids),
  [[20,37,12,51,52,53,2],[4,51,12,51,52,53,3]]);
assert.deepEqual(read('Sami likes gray. SAMI likes Grey.').lex,{names:['Sami'],values:['grey'],focus:'Sami'});

// Check Recall 2's wording variants with every old label assigned to a
// different alias. Matching a known spelling must never bypass the alias list.
const forms=JSON.parse(readFileSync(new URL('../phrasing/phrases.json',import.meta.url),'utf8'));
const names=vocab.slice(12,20).reverse(),oldValues=vocab.slice(20,32).reverse();
const bank={names,values:oldValues,focus:null};
let checked=0;
for(const [group,phrases] of Object.entries(forms)){
  const ask=group.endsWith('QUESTIONS');
  for(const phrase of phrases)for(const [i,n] of names.entries()){
    for(const [j,v] of (ask?[null]:oldValues).entries()){
      const body=phrase.replace('{name}',n).replace('{colour}',v);
      const expected=phrase.split(' ').map(word=>word==='{name}'?12+i:word==='{colour}'?20+j:vocab.indexOf(word));
      expected.push(ask?3:2);
      for(const text of [body+(ask?'?':'.'),body.toUpperCase()]){
        const {turns,lex}=read(text,bank);
        assert.equal(turns.length,1);
        const [turn]=turns;
        assert.equal(turn.kind,ask?'ask':'teach',text);
        assert.deepEqual(turn.ids,expected,text);
        assert.deepEqual(lex,{...bank,focus:n},text);
        assert.equal(turn.value,v,text);
      }
      checked++;
    }
  }
}

// All rejected entries are atomic, including failures after a valid clause.
const frozen=Object.freeze({names:Object.freeze(named),values:Object.freeze(values),focus:'Niko'});
for(const text of [
  '', '???', ' ', 'Zuri', 'Zuri likes', 'Zuri likes honey?', 'Zuri likes tea or coffee.',
  'Zuri likes honey and plum.', 'Zuri likes blue, red.', 'Zuri and Niko like tea.',
  'Zuri does not like green.', 'Zuri doesn’t like red.', 'Zuri never likes tea.',
  'Zuri may like blue.', 'Zuri might like honey.', 'Maybe Zuri likes tea.', 'Zuri hates tea.',
  'Zuri likes tea and Niko does not like coffee.', 'Zuri likes tea. Niko dislikes coffee.',
  'She prefers tea while Zuri likes coffee. What do they like?', 'Who likes tea?',
  'Do you remember Zuri likes tea', 'Can you tell me Niko likes tea', 'Tell me Zuri likes coffee',
  'Does Zuri like tea?', 'Is teal Zuri’s favourite colour?', 'What does Zuri dislike?',
  'What does Zuri like? Niko likes cake.', 'What does Zuri like? What does Niko like?',
  'What does Juniper like?', 'What does Niko or Zuri like?', 'Zuri likes <visit>.',
  'Zuri likes <script>alert(1)</script>.', 'Niko likes '.repeat(50)+'cake.',
  'Niko likes tea.'.repeat(13), 'Zuri likes '+('x'.repeat(65))+'.', 'Zuri likes one two three four five six seven.'
]){
  assert.throws(()=>read(text,frozen),error=>error.constructor===Error&&error.message.length>10,text);
  assert.deepEqual(frozen,{names:named,values,focus:'Niko'});
}
assert.throws(()=>read('New person likes teal.',bank),/8 people/);
assert.throws(()=>read('Mira likes kale.',bank),/12 preferences/);
assert.doesNotThrow(()=>read('Mira likes blue.',bank));
assert.throws(()=>read('Zuri likes tea. Niko likes cake.',{...frozen,values:oldValues.slice(0,11)}),/12 preferences/);
console.log('Recall 3 grammar passed',checked,'alias permutations, pronouns, joined facts, Unicode, capacity and rejection checks.');
