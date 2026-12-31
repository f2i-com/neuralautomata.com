import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {prepare,finish} from './chat.mjs';
import {native,hashes,sha} from './native.mjs';
import {workspace,generate} from '../core.mjs';
import {prompt} from '../released.mjs';

const read=path=>readFileSync(new URL(path,import.meta.url));
const meta=JSON.parse(read('writer.json'));
assert.equal(meta.parameters,49750400);
assert.notEqual(meta.sha256,meta.recipe.base);
assert.equal(meta.recipe.base,sha(read('../../recall-chat/recall.bin')));
for(const [name,value] of Object.entries(meta.recipe.source))assert.equal(sha(read(name)),value);
if(meta.refinement)assert.equal(sha(read('refine.py')),meta.refinement.source);
const bytes=read('../../../site/downloads/recall-six-one.softn');
const entries=new Map();
for(let at=0;bytes.readUInt32LE(at)===0x04034b50;){
  const n=bytes.readUInt16LE(at+26),size=bytes.readUInt32LE(at+18);
  const name=bytes.toString('utf8',at+30,at+30+n);
  const start=at+30+n+bytes.readUInt16LE(at+28);
  assert(!entries.has(name));
  entries.set(name,inflateRawSync(bytes.subarray(start,start+size)));
  at=start+size;
}
assert.equal(JSON.parse(entries.get('manifest.json')).id,'com.neuralautomata.recall-six-one');
assert.equal(sha(entries.get('recall.bin')),hashes.model);
assert.equal(sha(entries.get('recall.wasm')),hashes.wasm);
assert.deepEqual(JSON.parse(entries.get('permission.json')),{permissions:{}});
assert(![...entries.keys()].some(k=>/test|fixture|selector|jsonl|eval|corpus|\.pt$/.test(k)));
assert(bytes.length<64*1024**2);
assert.equal(sha(read('../../../site/downloads/recall-six.softn')),'0262bef58b0c313437cace21a9089f7af0fa521d5d38efe51cadff20ad09d2ee');
console.log('Checked package',sha(bytes),'and frozen control');
const w=await workspace(),model=await native();
async function run(question,mode='D',history=[]){
  const before=w.snapshot();
  const input={question,history};
  if(mode==='B'||mode==='D')input.snapshot=before;
  const turn=await prepare(input,mode);
  assert(turn.ids.length<=160);
  const raw=await generate(turn,model);
  assert.equal(raw.status,'ok');
  assert(raw.tokens.length>0&&raw.tokens.length<=96);
  assert.deepEqual(before,w.snapshot());
  return finish(turn,raw,w.snapshot());
}
for(const mode of 'ABCD'){
  const turn=await run('hey',mode);
  assert.equal(turn.status,'creative');
  assert(!turn.verified);
  assert.match(turn.raw.text,/\b(hi|hey|hello)\b/i);
  assert.equal(turn.checked,turn.raw.text);
  assert.deepEqual(turn.ids,prompt('hey',[]).tokens);
}
const prior=[['The day is Tuesday.','Got it.'],['I need someone to listen.','Go ahead.']];
for(const q of ['g’day mate','I’ve had a rough day','thanks for listening','how is your day going?', 'what about you?', 'what’s up?']){
  const r=await run(q,'D',prior);
  assert.equal(r.origin,'Generated conversation',q);
  assert.equal(r.checked,r.raw.text);
  assert.equal(r.evidence.length,0);
  assert.equal(r.formatted,q);
  assert.deepEqual(r.ids,prompt(q,r.history).tokens);
}
for(const q of ['What day is it?','Where does Theo live?','Who is Jan’s friend?']){
  const r=await prepare({question:q,history:[],snapshot:w.snapshot()},'D');
  assert.notEqual(r.status,'creative',q);
}
async function approve(line){
  const p=w.preview(line);
  await w.commit(p.items.map((_,i)=>i),p.revision);
}
await approve('Mira is friends with Leo. Leo lives in Perth.');
const q='Where does Mira’s friend live?';
for(const city of ['Perth','Hobart']){
  if(city==='Hobart')await approve('Actually, Leo lives in Hobart.');
  const r=await run(q);
  assert.equal(r.value,city);
  assert.equal(r.verified,true);
  assert.match(r.raw.text,new RegExp('\\b'+city+'\\b','i'));
  assert.deepEqual(r.evidence.map(e=>e.value),['Leo',city]);
  console.log('D',city,r.raw.text,r.origin);
}
for(const mode of 'ABC'){
  const r=await run(q,mode);
  assert.equal(r.value,null);
  assert(!r.verified);
}
const dd=await run('Where does Leo live?','B');
assert.equal(dd.value,'Hobart');
const day=[['It is not Friday but Monday.','Got it.']];
for(const [question,answer] of [['Is it Friday?','no'],['Is Friday ruled out?','yes']]){
  const r=await run(question,'D',day);
  assert.equal(r.value,answer);
  assert.equal(r.verified,true);
  console.log(question,'Draft',r.raw.text,'Display',r.checked);
}
await w.clear();
assert.equal(w.entries().length,0);
console.log('Real SIMD turns, chat routing, approvals, corrections and isolated stores passed.');
