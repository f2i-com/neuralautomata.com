import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {sha,hashes,native} from './native.mjs';
import {prepare,workspace,finish,generate} from './chat.mjs';
const read=file=>readFileSync(new URL(file,import.meta.url));
const json=file=>JSON.parse(read(file));
function run(name){
  const r=spawnSync(process.execPath,[fileURLToPath(new URL(name,import.meta.url))],{stdio:'inherit'});
  assert.equal(r.status,0,name+' failed');
}
run('parser/test.mjs');
const smoke=process.argv.includes('--smoke'),writer=json('writer.json');
assert.equal(writer.recipe.smoke,smoke);
assert.equal(writer.recipe.base,sha(read('../v63/recall.bin')));
assert.equal(writer.parameters,49750400);
assert.equal(writer.sha256,writer.selection.sha256);
assert.equal(writer.recipe.source,sha(read('choose.py')));
assert.equal(writer.trials.length,2);
for(const row of writer.trials){
  for(const [file,digest] of Object.entries(row.recipe.source))assert.equal(sha(read(file)),digest,file);
}
const [a,b]=writer.trials.map(r=>r.recipe.data.train);
assert.equal(a.replyTokens,b.replyTokens);
assert.equal(a.rows,b.rows);
assert.equal(b.groups.old.replyTokens*5,b.replyTokens*2);
const packages=name=>read('../../../site/downloads/recall-'+name+'.softn');
for(const [k,hash] of Object.entries({
  'six':'0262bef58b0c313437cace21a9089f7af0fa521d5d38efe51cadff20ad09d2ee',
  'six-one':'b399cc6295f0a0bb5f90a689d2adcd03bcf86a5bbb8bb87dc60c645b2633b4d8',
  'six-two':'f67db46bd10b25acae7ed0490edbff83c15c8f6a0d3288f1a534a251e0f71384',
  'six-three':'08d81cc315800adf2386b3a5d2eced4be5fdb17df77e472f88618230a1ebcec4',
  'chat':'cba94e3c080dd7982f3f5a823b41a62e8afe65b7e879c4fb4bc16f893d955ef2'
}))assert.equal(sha(packages(k)),hash,k);
const bytes=packages('six-four'),entries=new Map();
for(let at=0;bytes.readUInt32LE(at)===0x04034b50;){
  const size=bytes.readUInt32LE(at+18),n=bytes.readUInt16LE(at+26);
  const name=bytes.toString('utf8',at+30,at+30+n);
  const start=at+30+n+bytes.readUInt16LE(at+28);
  assert(!entries.has(name));
  entries.set(name,inflateRawSync(bytes.subarray(start,start+size)));
  at=start+size;
}
assert.deepEqual(new Set(entries.keys()),new Set('permission.json manifest.json index.html chat.css chat.js icon.svg recall.bin recall.wasm geist.woff2 geist-LICENSE.txt zipp-LICENSE.txt zipp-NOTICE.txt LICENSE.txt NOTICE.txt writer-NOTICE.txt'.split(' ')));
assert.deepEqual(JSON.parse(entries.get('permission.json')),{permissions:{}});
assert.equal(JSON.parse(entries.get('manifest.json')).engine,2);
assert.equal(JSON.parse(entries.get('manifest.json')).id,'com.neuralautomata.recall-six-four');
assert.equal(sha(entries.get('recall.bin')),hashes.model);
assert.equal(sha(entries.get('recall.wasm')),hashes.wasm);
assert.equal(sha(read('../../recall-chat/tokenizer.json')),hashes.tokenizer);
assert(bytes.length<=64*1024**2);
const wasm=new WebAssembly.Instance(new WebAssembly.Module(entries.get('recall.wasm'))).exports;
assert(wasm.memory.buffer.byteLength<=256*1024**2);
console.log('Archive',sha(bytes),'bytes',bytes.length,'decoder',wasm.memory.buffer.byteLength);
const model=await native();
for(const {ids,tokens} of json('writer-reference.json')){
  model.reset();
  let i=0,token;
  for(const t of ids)token=model.step(t,i++,i===ids.length,true);
  const actual=[];
  while(actual.length<96){
    actual.push(token);
    if(token===3||actual.length===96)break;
    token=model.step(token,i++,true,true);
  }
  assert.deepEqual(actual,tokens);
}
console.log('PyTorch selection and ZIPP agree on all three reference replies.');
const w=await workspace();
const t=await prepare({question:'Just listen.',history:[],snapshot:w.snapshot()},'D');
assert.equal(t.action,'listen');
const r=await finish(t,await generate(t,model),w.snapshot());
assert.equal(r.raw.status,'ok');
assert(!r.checked.includes('?'));
assert(!w.entries().length);
if(!smoke){
  for(const script of ['baseline-entities.mjs','entity-test.mjs','scenario-test.mjs','weekdays.mjs'])run(script);
}
console.log(smoke?'Smoke integration passed. No quality claims.':'Full Recall 6.4 checks passed.');
