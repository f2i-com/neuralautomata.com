import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {inflateRawSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {native,sha} from './native.mjs';
import {prepare,workspace,generate,acknowledgeFact,finish} from './review.mjs';
import {display} from '../v67/display.mjs';
const path=k=>fileURLToPath(new URL(k,import.meta.url));
const read=k=>readFileSync(path(k));
function run(file,...args) {
  const result=spawnSync(file.endsWith('.py')?'python':process.execPath,
    [...(file.endsWith('.py')?['-B']:[]),path(file),...args],{stdio:'inherit'});
  assert.equal(result.status,0,file);
}
run('../v66/test-grid.py');
run('../v65/reader-test.mjs');
run('../v67/evidence-test.mjs');
const get=s=>read('../../../site/downloads/recall-six-'+s+'.softn');
for(const [slug,hash] of Object.entries({
  seven:'9017d7c04e5ea9470b579888e9a679fb0c41e5702e13f4c72bfed86ef9ccc2f8',
  six:'5a83063180a48b16ca1efb1cfd898427eca473ca3c63955b9f6ae9d7ab2584ee',
  four:'c4c9831b8b5fa77cc5dea47167ef6edcd824324b7ee14bf7478b1047bd386b28',
  five:'787a74a18befc0a45b822ae53814dad3db864458508e81b5fe3e8c3b5187414b',
  'five-large':'0abb41b04a8fc33812c553b356273d597f68c41488898acfd7455e4c79c37238',
  'five-ternary':'a6dc02fe244950bd222fcb3a8f24eb41edf15f5fbb54bfafb4fb5988c3294731'}))assert.equal(sha(get(slug)),hash);
const archive=get('eight'),files=new Map();
let size=0;
for(let i=0;archive.readUInt32LE(i)===0x04034b50;){
  const n=archive.readUInt32LE(i+18),h=i+30+archive.readUInt16LE(i+26);
  const key=archive.toString('utf8',i+30,h);
  assert(!files.has(key));i=h+archive.readUInt16LE(i+28);
  const data=inflateRawSync(archive.subarray(i,i+n));i+=n;
  files.set(key,data);size+=data.length;
}
const info=JSON.parse(files.get('manifest.json'));
const spec=JSON.parse(read('writer.json'));
const list='manifest.json permission.json index.html chat.js chat.css icon.svg recall.bin recall.wasm geist.woff2 geist-LICENSE.txt zipp-LICENSE.txt zipp-NOTICE.txt LICENSE.txt NOTICE.txt writer-NOTICE.txt';
assert.deepEqual(new Set(files.keys()),new Set(list.split(' ')));
assert(size<=64*1024**2&&archive.length<=64*1024**2);
assert.equal(info.id,'com.neuralautomata.recall-six-eight');
assert.deepEqual(JSON.parse(files.get('permission.json')),{permissions:{}});
assert.equal(spec.recipe.anneal,false);
assert.equal(spec.recipe.base,sha(read('../v67/recall.bin')));
assert.equal(spec.recipe.recovery.base,spec.recipe.base);
assert.equal(spec.recipe.trainData.train.sha256,'a75f2e8d10795cbdd861a70c8ae4510c02c37127379cc5f6a812e03beb06c881');
assert.equal(spec.recipe.steps,spec.progress.at(-1).step);
assert.equal(spec.recipe.trainData.train.rows,104850);
assert.equal(spec.recipe.trainData.train.multi,87662);
assert.equal(info.recall.writerParameters,249073920);
assert.equal(info.recall.reader,sha(read('../v65/parser/reader.json')));
assert.equal(info.recall.parameters,15171);
assert.equal(info.recall.writer,spec.sha256);
assert.equal(info.recall.wasm,spec.wasm);
assert.equal(spec.sha256,sha(files.get('recall.bin')));
assert.equal(spec.wasm,sha(files.get('recall.wasm')));
assert.equal(spec.recipe.arm,'learned');assert(!spec.recipe.smoke);
assert(spec.scales.changed>0&&spec.scales.ratioPercentiles[0]>0);
for(const [key,hash] of Object.entries(spec.recipe.source))assert.equal(sha(read(key)),hash,key);
console.log('Verified direct ternary writer, training provenance, model and decoder identities, licences, budgets and earlier editions.',sha(archive),archive.length,size);
const model=await native(),w=await workspace(),rows=[];
const safeQuestion='What sort of music do you like?';
const combined='Ask me a question about music, no tips.';
for(const [question,text,expected] of [
   [combined,safeQuestion,'Requested question'],
   [combined,'Would you like some tips?','Instruction repair'],
   [combined,'Why not try another instrument?','Instruction repair'],
   [combined,'Who? When?','Instruction repair'],
   ["Don't ask me about music, no advice.",safeQuestion,'Instruction repair'],
   ['Tom lives in Rome. Bye!','Okay.','Conversation repair'],
   ['Do not save this. I live in Miami. See you later!','Got it.','Generated conversation']
]){
  const turn=await prepare({question,history:[],snapshot:w.snapshot()},'D');
  const raw={text,status:'ok'};
  const checked=await finish(turn,raw,w.snapshot());
  assert.equal(checked.origin,expected,question);
  assert.equal(checked.raw.text,text);
  assert(!checked.verified);
  for(const change of [{stale:true},{verified:true}]){
    const before={origin:'Instruction repair',...change};
    assert.equal(display(turn,raw,before),before);
  }
}
assert.equal(w.entries().length,0);
console.log('Explicit questions, no-advice requests, multiple questions, mixed farewells and refusals passed.');
// Isolate the display safeguard from generation. Test a deliberately bad
// draft as well as the two naturally occurring cases in the browser suite.
const raw=Object.freeze({text:'Thanks for chatting. Bye!',status:'ok'});
const result=Object.freeze({checked:raw.text,verified:false,stale:false,raw});
const trigger={action:'acknowledge',mode:'D',status:'creative',question:'I live in Albany.'};
const repaired=acknowledgeFact(trigger,raw,result);
assert.equal(repaired.checked,'Thanks for telling me.');
assert.equal(repaired.raw,raw);
assert.equal(repaired.verified,false);
assert.equal(repaired.origin,'Conversation repair');
for(const change of [{mode:'A'},{action:'close'},{action:'listen'},{status:'unknown'},
  {question:'Do I live in Albany?'},{question:'I live in Albany. I need to go.'},
  {question:'I live in Albany. Bye!'},{question:'Do not save this. I live in Albany.'},
  {question:'Please save my details.'},{question:'What a lovely day.'}]){
  assert.equal(acknowledgeFact({...trigger,...change},raw,result),result);
}
for(const change of [{stale:true},{verified:true},{checked:'Another correction'}]){
  const prev={...result,...change};
  assert.equal(acknowledgeFact(trigger,raw,prev),prev);
}
assert.equal(acknowledgeFact(trigger,{...raw,status:'cancelled'},result),result);
for(const mode of 'BCD'){
  const before=w.snapshot(),t=await prepare({question:'Actually, Mia lives in Darwin.',history:[],snapshot:before},mode);
  const r=await finish(t,raw,before);
  assert.equal(r.checked,'Thanks for the correction.');
  assert.equal(r.raw.text,raw.text);
  assert.deepEqual(w.snapshot(),before);
}
console.log('Fact acknowledgements, draft visibility, sign-offs, unrelated requests and memory isolation passed.');
for(const [day,other] of [['Monday','Friday'],['Friday','Monday']]){
  for(const phrase of ['It is '+day+', not '+other+'.','It is not '+other+' but '+day+'.']){
    for(const mode of 'ABCD'){
      const t=await prepare({question:'What is the day now?',history:[[phrase,'Okay.']],snapshot:w.snapshot()},mode);
      const r=await finish(t,await generate(t,model),w.snapshot());
      const row={mode,day,phrase,raw:r.raw.text,checked:r.checked,correct:r.raw.text.includes(day)&&!r.raw.text.includes(other),
        proof:mode==='C'||mode==='D'?!!(r.verified&&r.value===day&&r.evidence.some(e=>e.value===day)):null};
      assert.equal(r.raw.status,'ok');rows.push(row);console.log(JSON.stringify(row));
    }
  }
}
assert(rows.every(r=>r.proof!==false));
assert.equal(rows.filter(r=>r.correct).length,16,'Weekday regression in raw writer');
assert.equal(w.entries().length,0);
console.log('Recall 6.8 integration passed.');
