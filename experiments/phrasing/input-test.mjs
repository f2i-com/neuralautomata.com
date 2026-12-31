import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {vocab} from './weights.mjs';
import {parseTurn} from './input.mjs';

const phrases=JSON.parse(readFileSync(new URL('./phrases.json',import.meta.url),'utf8'));
const parse=text=>parseTurn(text,vocab);
const words=text=>parse(text).ids.map(i=>vocab[i]);
const token=new Map(vocab.map((w,i)=>[w.toLowerCase(),i]));

// The input guard must pass every trained and held-out phrase to the model
// in the same token order as the generator, including reverse-order facts.
let checked=0;
for(const key of ['TRAIN_FACTS','TRAIN_QUESTIONS','TEST_FACTS','TEST_QUESTIONS']){
  const teaching=key.endsWith('_FACTS'),end=teaching?'.':'?';
  assert.ok(phrases[key].length);
  for(const template of phrases[key]){
    for(const name of vocab.slice(12,20))for(const colour of teaching?vocab.slice(20,32):[null]){
      const text=template.replace('{name}',name).replace('{colour}',colour);
      const expected=text.split(' ').map(w=>token.get(w.toLowerCase()));
      expected.push(token.get(end));
      const turn=parse(text+end);
      assert.equal(turn.kind,teaching?'teach':'ask',text);
      assert.equal(turn.name,name,text);
      assert.equal(turn.colour,colour,text);
      assert.deepEqual(turn.ids,expected,text);
      assert.deepEqual(parse(text.toUpperCase()).ids,expected,text);
      checked++;
    }
  }
}

assert.deepEqual(words('  mIRA  likes TEAL! '),['Mira','likes','teal','.']);
assert.deepEqual(words('Now, Mira likes teal.'),['Now','Mira','likes','teal','.']);
assert.deepEqual(words('Mira now likes teal.'),['Mira','Now','likes','teal','.']);
assert.deepEqual(words('What does Mira like now?'),['What','does','Mira','like','Now','?']);
assert.deepEqual(words('Now what does Mira like?'),['Now','What','does','Mira','like','?']);
assert.deepEqual(words("What's Mira’s favorite color?"),words("What 's Mira 's favourite colour?"));
assert.deepEqual(words("Mira's favorite color is gray"),words("Mira’s favourite colour is grey."));
for(const text of [
  '', 'Mira', 'Mira likes', 'Mira blue', 'red likes blue', 'Ada likes teal.',
  'Mira likes cyan.', 'Mira likes blue or red.', 'Mira likes gold and Theo likes red.',
  'Mira likes blue. Theo likes gold.', 'Mira likes blue?','Does Mira like teal',
  'Is red Mira’s favourite colour?', 'Mira does not like red.',
  'Now is Mira’s favourite colour red', 'These days would Mira pick red',
  'Mira doesn’t like red.', 'Mira never likes red.', 'Mira likes red no longer.',
  'Mira might like red.', 'Maybe Mira likes teal.', 'What does Mira or Jude like?',
  'Who likes teal?', 'Mira hates blue.', 'Mira and Theo like gold.',
  'Mira likes blue <visit>', 'What does <script> Mira like?', 'Mira likes blue 3',
  'Mira likes blue??? Never!', 'Which shade does Mira not like?',
  'Now '.repeat(22)+'Mira likes blue.'
])assert.throws(()=>parse(text),Error,text);
console.log('Recall input passed',checked,'phrase variants, spelling, word order and invalid turns.');
