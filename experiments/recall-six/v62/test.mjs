// Exercise the deployed writer and the actual SoftN package after npm run build.
import assert from 'node:assert/strict';
import {inflateRawSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {sha,hashes,native} from './native.mjs';
import {workspace,prepare,finish} from './chat.mjs';
import {generate} from '../core.mjs';
const read=path=>readFileSync(new URL(path,import.meta.url));
const writer=JSON.parse(read('writer.json'));
assert.equal(writer.parameters,49750400);
assert.equal(writer.recipe.base,sha(read('../v61/recall.bin')));
assert.notEqual(writer.sha256,writer.recipe.base);
assert.equal(writer.chosen.devNLL,Math.min(...writer.curve.map(x=>x.devNLL)));
for(const [name,digest] of Object.entries(writer.recipe.source))assert.equal(sha(read(name)),digest,name);
const getApp=name=>read('../../../site/downloads/recall-'+name+'.softn');
const bytes=getApp('six-two'),entries=new Map();
for(let at=0;bytes.readUInt32LE(at)===0x04034b50;){
  const n=bytes.readUInt16LE(at+26),size=bytes.readUInt32LE(at+18);
  const name=bytes.toString('utf8',at+30,at+30+n);
  const start=at+30+n+bytes.readUInt16LE(at+28);
  assert(!entries.has(name));
  entries.set(name,inflateRawSync(bytes.subarray(start,start+size)));
  at=start+size;
}
assert.deepEqual(JSON.parse(entries.get('permission.json')),{permissions:{}});
const m=JSON.parse(entries.get('manifest.json'));
assert.equal(m.engine,2);
assert.equal(m.id,'com.neuralautomata.recall-six-two');
assert.equal(sha(entries.get('recall.bin')),hashes.model);
assert.equal(sha(entries.get('recall.wasm')),hashes.wasm);
assert(![...entries.keys()].some(k=>/test|fixture|selector|jsonl|eval|corpus|\.pt$/.test(k)));
assert(bytes.length<64*1024**2);
assert.equal(sha(getApp('six-one')),'b399cc6295f0a0bb5f90a689d2adcd03bcf86a5bbb8bb87dc60c645b2633b4d8');
assert.equal(sha(getApp('six')),'0262bef58b0c313437cace21a9089f7af0fa521d5d38efe51cadff20ad09d2ee');
console.log('Verified 6.2 package',bytes.length,sha(bytes));
await import('./continuity-test.mjs');
// Verify the live home page example end to end without a durable write.
const w=await workspace(),model=await native(),history=[];
for(const [question,expected] of [['I live in Perth. Nora lives in Cairns.',null],['Where does Nora live?','Cairns'],['What about me?','Perth']]){
  const t=await prepare({question,history,snapshot:w.snapshot()},'D');
  assert(t.ids.length<=160);
  const a=await finish(t,await generate(t,model),w.snapshot());
  assert.equal(a.raw.status,'ok');
  if(expected){
    assert.equal(a.value,expected);
    assert(a.verified&&a.checked.includes(expected));
  }
  history.push([question,a.checked||a.raw.text]);
  console.log(question,'→',a.raw.text,'|',a.origin,'|',a.checked);
}
assert.equal(w.entries().length,0);
console.log('Home page transcript, isolated storage and offline archive passed.');
