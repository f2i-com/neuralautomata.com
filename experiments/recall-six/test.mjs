import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {cpus} from 'node:os';
import {build} from 'esbuild';
import {inflateRawSync} from 'node:zlib';
import './language-test.mjs';
import './state-test.mjs';
import './guard-test.mjs';
import {native,hashes,sha} from './native.mjs';
import {prepare,finish,generate,workspace,encode} from './core.mjs';
import {isolate} from './isolation.mjs';
import {prompt} from './released.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url));
const target=new URL('../../../recall6-work/dev/',import.meta.url);
mkdirSync(target,{recursive:true});
const save=(name,data)=>writeFileSync(new URL(name,target),data);
const writerSource=read('../recall-chat/decode.mjs').toString();
const adapted=writerSource.replace("import spec from './tokenizer.json';","import spec from '../recall-chat/tokenizer.json' with {type:'json'};")
  .replace('count:out.length};','count:out.length,tokens:out.concat(next===3?[3]:[])};');
assert.equal(adapted.replaceAll('\r',''),read('released.mjs').toString().replaceAll('\r',''));
const {outputFiles}=await build({entryPoints:['experiments/recall-chat/decode.mjs'],bundle:true,write:false,format:'esm'});
const release=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const start=performance.now();
const model=await native();
const cold=performance.now()-start;
function tokens(n){
  const q='x'+' x'.repeat(n-3);
  assert.equal(encode(q).length,n-2);return q;
}
for(const n of [159,160]){
  const q=tokens(n),t=await prepare({history:[['Earlier','Okay.']],question:q},'A');
  assert.equal(t.dropped,1);
  assert.equal(t.ids.length,n);assert.equal(t.reserve,160-n);
  assert.deepEqual(t.ids,release.prompt(q,[]).tokens);
}
await assert.rejects(prepare({history:[],question:tokens(161)},'A'),/shorten/);
const q='Where does Mira’s friend live?',w=await workspace();
async function teach(text){
  const p=w.preview(text);
  await w.commit(p.items.map((_,i)=>i),p.revision);
}
await teach('Mira is friends with Leo. Leo lives in Perth.');
const dialogue=[['I am going to Sydney.','Noted.'],['<user> Hi!','Hello 🌏']];
const longHistory=Array.from({length:16},(_,i)=>['Turn number '+i+' is about growing flowers.','Thank you for the example.']);
const budget=[];
for(const mode of 'ABCD')budget.push(await prepare({question:q,history:longHistory,snapshot:w.snapshot()},mode));
for(const t of budget){
  assert.deepEqual(t.history,budget[0].history);
  assert.ok(t.dropped>4&&t.ids.length<=160&&!t.clipped&&t.cost<=48);
}
const longQ='x '.repeat(159-prompt(q,[]).tokens.length)+q;
const over=await prepare({question:q,history:[],snapshot:w.snapshot()},'D',{goldEvidence:[{subject:'Mira',relation:'city',value:'north '.repeat(60)}]});
assert.equal(over.overflow,true);assert.equal(over.cost,0);assert.equal(over.formatted,q);
const near=await prepare({question:longQ,history:[],snapshot:w.snapshot()},'D',{goldPlan:{anchor:'Leo',relations:['city'],type:'fact'},goldEvidence:[{subject:'Leo',relation:'city',value:'Perth'}]});
assert.ok(near.reserve<48&&near.overflow&&near.ids.length<=160);
const base=await prepare({question:'Hello.',history:[]},'A');
// Boundary-only injected outputs. All parity and research results below use the real model.
const terminal=n=>({reset(){},step(id,pos){return n}});
const cap=await generate(base,terminal(100));
assert.equal(cap.tokens.length,96);
assert.equal((await generate(base,terminal(3))).status,'empty');
assert.equal((await generate(base,terminal(3),{timeout:-1})).status,'timeout');
assert.equal((await generate(base,terminal(3),{stopped:()=>true})).status,'cancelled');
assert.equal((await generate(base,{reset(){throw Error('Test failure')}})).status,'error');
const parity=[];
for(const [question,history] of [[q,[]],['Hi there!',dialogue],['What about you?',longHistory],['I’m going to Zürich! 🌱',[]]]){
  const ids=release.prompt(question,history.slice(-12)).tokens;
  const t=await prepare({question,history},'A',{full:true});
  assert.deepEqual(t.ids,ids);
  const generated=[];
  const next=await release.answer({reset:()=>model.reset(),step(...args){
    const v=model.step(...args);
    if(args[2])generated.push(v);
    return v;
  }},{question,history:history.slice(-12),seed:0});
  let last;
  do{last=await next()}while(!last.done);
  const got=await generate(t,model);
  assert.deepEqual(got.tokens,generated);
  assert.equal(got.text,last.text);
  parity.push({question,ids,output:generated,text:last.text});
}
save('parity.json',JSON.stringify(parity,null,2));
save('isolation.json',JSON.stringify(await isolate(model),null,2));

const demonstrations=[];
for(const phase of ['before','corrected']){
  if(phase==='corrected')await teach('Actually, Leo lives in Hobart.');
  for(const mode of 'ABCD'){
    const t=await prepare({question:q,history:[],snapshot:w.snapshot()},mode);
    const r=await finish(t,await generate(t,model),w.snapshot());
    assert.equal(r.value,mode==='D'?phase==='before'?'Perth':'Hobart':null);
    demonstrations.push({phase,...r});
  }
}
save('before-after.json',JSON.stringify(demonstrations,null,2));

const days=[];
for(const [i,line] of ['It is Friday, not Monday.','It is Monday, not Friday.','It is not Monday but Friday.','It is not Friday but Monday.'].entries()){
  for(const layout of ['same','earlier','off']){
    const question=(layout==='same'?line+' ':'')+'What is the day now?';
    const history=layout==='earlier'?[[line,'Okay.']]:[];
    const input={question,history};
    const t=await prepare(input,'A',{full:true});
    const raw=await generate(t,model);
    const graph=await prepare(input,'C');
    const c=await finish(graph,await generate(graph,model));
    const expected=layout==='off'?null:['Friday','Monday','Friday','Monday'][i];
    assert.equal(c.value,expected);
    const inferred=raw.text.match(/\b(Monday|Friday)\b/i)?.[1]||null;
    days.push({id:i,layout,line,expected,question,history,ids:t.ids,raw,inferred,c});
  }
}
save('weekday.jsonl',days.map(r=>JSON.stringify(r)).join('\n')+'\n');
const m=[...demonstrations,...days];
const p=vals=>[.5,.95].map(level=>vals.sort((a,b)=>a-b)[Math.ceil(vals.length*level)-1]);
const latency={device:cpus()[0].model,backend:'Node '+process.version+' WASM SIMD, sequential',coldMs:cold,
  n:m.length,failures:m.filter(r=>r.raw.status!=='ok').length,input:p(m.map(r=>r.ids.length)),
  firstMs:p(m.map(r=>r.raw.firstMs)),turnMs:p(m.map(r=>r.raw.ms+(r.ms||0))),lookupMs:p(demonstrations.filter(r=>r.mode==='D').map(r=>r.ms)),
  tokensPerSec:p(m.map(r=>1000*(r.raw.tokens.length-1)/(r.raw.ms-r.raw.firstMs)))};
console.log(latency);
save('measurement.json',JSON.stringify({hashes,latency},null,2));
const zipPath=new URL('../../site/downloads/recall-six.softn',import.meta.url);
if(existsSync(zipPath)){
  const file=readFileSync(zipPath),entries=new Map();
  for(let off=0;file.readUInt32LE(off)===0x04034b50;){
    const length=file.readUInt16LE(off+26),size=file.readUInt32LE(off+18);
    const name=file.toString('utf8',off+30,off+30+length);
    const at=off+30+length+file.readUInt16LE(off+28);
    assert(!entries.has(name));
    entries.set(name,inflateRawSync(file.subarray(at,at+size)));
    off=at+size;
  }
  assert(file.length<=64*1024**2);
  assert.equal(sha(entries.get('recall.bin')),hashes.model);
  assert.equal(sha(entries.get('recall.wasm')),hashes.wasm);
  assert.equal(JSON.parse(entries.get('manifest.json')).id,'com.neuralautomata.recall-six');
  assert.deepEqual(JSON.parse(entries.get('permission.json')),{permissions:{}});
  assert(![...entries.keys()].some(k=>/test|fixture|selector|jsonl|eval|corpus/.test(k)));
  console.log('Verified SoftN',file.length,sha(file));
}
console.log('Four released A reproductions, 12 development probes, eight real before/after generations and four isolated modes verified.');
