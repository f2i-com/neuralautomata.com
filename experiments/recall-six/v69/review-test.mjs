import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {prepare,finish,workspace,perspective,boundary} from './review.mjs';
import {lines,json} from '../eval/io.mjs';
const w=await workspace(),snapshot=w.snapshot();
const q='Can you ask me something about my garden?';
const t=await prepare({question:q,history:[],snapshot},'D');
const text='What got you interested in my garden?';
const raw={text,status:'ok'};
const r=await finish(t,raw,snapshot);
assert.equal(r.raw.text,text);
assert.equal(r.checked,'What got you interested in your garden?');
assert.equal(r.origin,'Perspective correction');
const prior={checked:text,verified:false};
for(const change of [{status:'verified'},{mode:'A'},{mode:'B'},{topic:{}},{action:'listen'},
  {evidence:[{}]},{question:'Can you ask me about my bike?'},{question:'I said “ask me about my garden”.'},
  {question:'Do not ask me about my garden.'}]){
  assert.equal(perspective({...t,...change},raw,prior),prior);
}
for(const change of [{stale:true},{bound:{}},{verified:true},{checked:'Something else.'}]){
  const initial={...prior,...change};
  assert.equal(perspective(t,raw,initial),initial);
}
for(const status of ['cancelled','empty','timeout'])
  assert.equal(perspective(t,{...raw,status},prior),prior);
for(const [question,text,expected] of [
  ['Please hold off on asking questions for a while.','How was it?','Question pause'],
  ['Ask me a question about sailing, no advice please.','Okay.','Question without advice'],
  ['Please ask me about my artwork, without suggestions.','What about your artwork?','Question without advice'],
  ['No more questions. Actually, ask me about sailing.','How was it?',undefined],
  ['Please don’t skip the questions.','How was it?',undefined],
  ['Do you think I should pause the questions?','How was it?',undefined],
  ['He said “no more questions”.','How was it?',undefined]]){
  const draft={text,status:'ok'},initial={checked:text};
  const turn={...t,question,action:'listen',choice:{action:'ask'}};
  const final=boundary(turn,draft,initial);
  assert.equal(final.origin,expected,question);
  if(expected==='Question pause')assert(!final.checked.includes('?'));
  if(expected==='Question without advice')assert(final.checked.endsWith('?'));
  assert.equal(boundary({...turn,status:'verified'},draft,initial),initial);
  assert.equal(boundary(turn,{...draft,status:'cancelled'},initial),initial);
}
assert.deepEqual(w.snapshot(),snapshot);
console.log('Perspective correction and exclusion checks passed.');
if(process.argv[2]){
 const root=resolve(process.argv[2]),study=resolve(root,'eval/release');
 const report={turns:0,changed:[]};
 assert(existsSync(resolve(study,'complete.json')));
 for(const name of ['routed','fresh','reserved','held','contrast','diversity','social69','live','matched']){
   const file=resolve(study,name,'app.jsonl');
   assert(existsSync(file),file);
   for(const x of lines(file)){
     const r=perspective(x,x.raw,boundary(x,x.raw,x));
     report.turns++;
     if(r!==x)report.changed.push({name,key:x.key,group:x.group,question:x.question,before:x.checked,after:r.checked});
   }
 }
 json(resolve(root,'review.json'),report);
 console.log('Applied display pass to',report.turns,'recorded outputs. Changes',report.changed.length);
}
