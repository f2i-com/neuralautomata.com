import {createLearner} from './learn.mjs';
import {question} from '../prose/read.mjs';
import {askAbout,fields} from '../story/board.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const training=[
 ['city','Where is [name] based these days?','Which place is Orin based these days?'],
 ['job','How does [name] earn a crust?','How does Elin earn her crust?'],
 ['instrument','What music gear does [name] use?','Tell me about Elin’s music gear.'],
 ['pet','Who is [name]’s furry pal?','What furry pal has Orin got?'],
 ['hobby','How does [name] unwind?','How can Orin unwind?'],
 ['friend','Who is [name]’s bestie?','Tell me about Elin’s bestie.'],
 ['city','Where is [name]’s home base?','What is Elin’s home base?'],
 ['job','What is [name]’s day gig?','Which day gig does Orin have?'],
 ['instrument','What does [name] make music with?','Which instrument does Orin make music with?'],
 ['pet','Which animal companion is [name]’s?','Tell me about Elin’s animal companion.'],
 ['hobby','What is [name]’s favourite pastime?','How does Elin spend her free time?'],
 ['friend','Who is [name]’s closest mate?','Who is Orin’s closest mate these days?']
];
const names=['Orin','Elin'];
const held=['What is Orin’s age?','Does Orin work from home?','What is Elin’s address?',
 'How much does Elin earn?','What is Orin’s favourite song?','Do Orin and Elin make music?',
 'Where is the closest shop to Elin?','How does Orin spend money?','Who was Orin’s bestie?',
 'Is Orin a music fan?','What is Elin’s best dish?','What is Elin’s hometown?'];
const model=createLearner(),recent=createLearner();
const result={total:training.length,base:0,learned:0,rehearsed:0,recentOnly:0,negative:held.length,declined:0,controls:0,retained:0,examples:[]};
for(const [expected,phrase] of training){
  model.teach(phrase,expected);
  recent.restore([]);recent.teach(phrase,expected);
}
const restored=createLearner();restored.restore(JSON.parse(JSON.stringify(model.save())));
for(const [expected,phrase,text] of training){
  const original=question(text),got=original||model.infer(text,names);
  assert.deepEqual(got,original||restored.infer(text,names));
  result.base+=Number(original?.relation===expected);
  result.learned+=Number(got?.relation===expected);
  const source=phrase.replace('[name]','Elin');
  result.rehearsed+=Number(model.infer(source,names)?.relation===expected);
  result.recentOnly+=Number(recent.infer(source,names)?.relation===expected);
  result.examples.push({text,expected,got:got?.relation||null});
}
result.declined=held.filter(text=>!(question(text)||model.infer(text,names))).length;
result.negatives=held.map(text=>({text,got:(question(text)||model.infer(text,names))?.relation||null}));
for(const subject of names)for(const relation of fields){
  const text=askAbout({subject,relation});
  result.controls++;
  if(question(text)?.relation===relation&&!model.infer(text,names))result.retained++;
}
assert.throws(()=>model.teach('bad','city'));
assert.throws(()=>model.teach('Where does [name] live?','job'));
const file=new URL('./results.json',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(file,JSON.stringify(result,null,2)+'\n');
assert.deepEqual(result,JSON.parse(readFileSync(file,'utf8')));
console.log('Continual learning',JSON.stringify({...result,examples:undefined,negatives:undefined}));
