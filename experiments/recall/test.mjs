import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {query} from './query.mjs';
import {damage} from './repair.mjs';
import {recall} from './model.mjs';
import {weights,vocab} from './weights.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url));
const fixtures=JSON.parse(read('./fixtures.json'));
const wasmBytes=read('../../zipp/wasm/kernels.wasm');
const channels=48,banks=16,page=channels*banks;
const starts={cells:5*page,prev:channels,first:channels,logits:32,writes:banks,reads:banks+1};
const best=a=>a.indexOf(Math.max(...a));
assert.ok(fixtures.length>0);
assert.equal(vocab.length,32);

function compare(x,y,tolerance,field){
  assert.equal(x.length,y.length,field);
  let error=0;
  for(let i=0;i<x.length;i++){
    const d=Math.abs(x[i]-y[i]);
    if(!(d<=tolerance))assert.fail(field+'['+i+'] expected '+y[i]+', got '+x[i]);
    error=Math.max(error,d);
  }
  return error;
}

function zero(m){
  for(const [key,n] of Object.entries(starts))assert.deepEqual(m[key],new Float32Array(n),key);
}

async function references(m,backend){
  const worst={logits:0,writes:0,reads:0,cells:0};
  let steps=0;
  for(const ref of fixtures){
    m.reset();
    zero(m);
    assert.ok(ref.tokens.length>0);
    for(const key of ['logits','writes','reads'])assert.equal(ref[key].length,ref.tokens.length);
    for(let t=0;t<ref.tokens.length;t++){
      const before=m.cells.slice(),id=ref.tokens[t];
      assert.equal(await m.step(id),m.logits);
      assert.deepEqual(m.prev,Float32Array.from(weights.emb.slice(id*channels,(id+1)*channels)));
      assert.deepEqual(m.cells.subarray(page),before.subarray(0,4*page));
      for(let j=0;j<page;j++){
        const old=before[j],w=m.writes[Math.floor(j/channels)];
        const expected=old+w*(m.prev[j%channels]-old);
        assert.ok(Math.abs(m.cells[j]-expected)<1e-6);
      }
      for(const key of ['logits','writes','reads']){
        const err=compare(m[key],ref[key][t],key==='logits'?1e-4:1e-5,key+' at token '+t);
        worst[key]=Math.max(worst[key],err);
      }
      assert.ok(m.writes.every(w=>w>=0&&w<=1));
      assert.ok(m.reads.every(w=>w>=0&&w<=1));
      assert.ok(Math.abs(m.reads.reduce((a,b)=>a+b,0)-1)<1e-6);
      assert.equal(best(m.logits),best(ref.logits[t]),'top prediction at token '+t);
      steps++;
    }
    worst.cells=Math.max(worst.cells,compare(m.cells,ref.cells,1e-5,'final cells'));
  }
  console.log(backend,steps,'PyTorch token predictions matched. Largest absolute differences',worst);
}

async function persistence(m){
  m.reset();
  const sequence=fixtures[0].tokens;
  for(const id of sequence.slice(0,12))await m.step(id);
  const saved=JSON.parse(JSON.stringify(m.snapshot()));
  for(const key of ['cells','prev','first'])assert.deepEqual(saved[key],Array.from(m[key]));
  assert.ok(saved.cells.some(x=>x!==0));
  m.clearContext();
  assert.deepEqual(m.cells,Float32Array.from(saved.cells));
  assert.deepEqual(m.prev,new Float32Array(channels));
  assert.deepEqual(m.first,new Float32Array(channels));
  const probe=sequence.at(-1);
  await m.step(probe);
  const visit={reads:m.reads.slice(),writes:m.writes.slice(),first:m.first.slice()};
  m.reset();
  zero(m);
  await m.step(probe);
  for(const [key,value] of Object.entries(visit))assert.deepEqual(m[key],value);
  m.restore(saved);
  assert.deepEqual(m.snapshot(),saved);
  const next=await m.step(probe);
  const state=m.snapshot();
  m.reset();
  m.restore(saved);
  saved.cells.fill(0);
  saved.prev.fill(0);
  saved.first.fill(0);
  assert.deepEqual(await m.step(probe),next);
  assert.deepEqual(m.snapshot(),state);
  for(const change of [{cells:[]},{first:null},{prev:Array(channels).fill(Infinity)},
    {prev:Array(channels).fill('0')},{first:Array(channels).fill(1e50)}]){
    assert.throws(()=>m.restore({...state,...change}));
    assert.deepEqual(m.snapshot(),state);
  }
  for(const bad of ['1',-1,.5,32,NaN])await assert.rejects(m.step(bad),RangeError);
  assert.deepEqual(m.snapshot(),state);
  const pending=m.step(probe);
  m.reset();
  await pending;
  zero(m);
}

// Change a single channel at the writing end. It can influence a prediction
// exactly four shifts later. Neither the local context nor the router sees it.
async function delay(m){
  // Choose a real read from the fixtures so that a near-null read cannot
  // conceal a mistimed hop. Only the last few words determine routing.
  let strength=-1,ids;
  for(const ref of fixtures)for(let t=3;t<ref.tokens.length;t++){
    const max=Math.max(...ref.reads[t].slice(0,banks));
    if(max>strength){
      strength=max;
      ids=ref.tokens.slice(t-3,t+1);
    }
  }
  assert.ok(ids,'The delay check needs a fixture at least four tokens long');
  m.reset();
  const reference=[];
  for(const id of ids){
    await m.step(id);
    reference.push({logits:m.logits.slice(),reads:m.reads.slice(),writes:m.writes.slice()});
  }
  const slot=best(reference[3].reads.slice(0,banks));
  const pulse=2,channel=best(weights.emb.map(v=>Math.abs(v)))%channels;
  m.reset();
  m.cells[slot*channels+channel]=pulse;
  for(let i=0;i<ids.length;i++){
    await m.step(ids[i]);
    const ref=reference[i];
    assert.deepEqual(m.reads,ref.reads);
    assert.deepEqual(m.writes,ref.writes);
    assert.equal(m.cells[(i+1)*page+slot*channels+channel],pulse);
    if(i<3)assert.deepEqual(m.logits,ref.logits);
    else{
      const expected=Array.from(ref.logits,(v,j)=>v+pulse*ref.reads[slot]*weights.emb[j*channels+channel]);
      assert.ok(expected.some((v,j)=>Math.abs(v-ref.logits[j])>1e-5));
      compare(m.logits,expected,1e-5,'delayed contribution');
    }
  }
}

async function interactive(m){
  const clean=new Uint8Array(80);
  for(const name of vocab.slice(12,20))for(const colour of vocab.slice(20)){
    m.reset();
    for(const word of ['<start>',name,'likes',colour,'.'])await m.step(vocab.indexOf(word));
    m.clearContext();
    const state=m.snapshot();
    assert.equal((await query(m,clean,name)).word,colour);
    assert.deepEqual(m.snapshot(),state);
  }
  m.reset();
  for(const [i,name] of vocab.slice(12,20).entries()){
    const colour=['teal','gold','red','purple','blue','pink','orange','green'][i];
    for(const word of [i?'Now':'<start>',name,'likes',colour,'.'])await m.step(vocab.indexOf(word));
  }
  m.clearContext();
  const mask=damage(m.cells,50),holes=mask.slice(),start=m.snapshot();
  for(const [name,word,rounds] of [['Mira','teal',0],['Jude','blue',1],['Ari','red',2]]){
    const r=await query(m,mask,name,'plain',true);
    assert.equal(r.rounds,rounds);
    assert.equal(r.word,word);
    assert.equal(r.tokens,6*(rounds+1));
    assert.deepEqual(mask,holes);
    assert.deepEqual(m.snapshot(),start);
  }
  assert.equal((await query(m,mask,'Jude')).word,'teal');
}

for(const backend of ['wasm','cpu-js','portable']){
  const rt=backend==='portable'?null:await createRuntime({backend,wasmBytes});
  const m=await recall(rt);
  try{
    zero(m);
    await references(m,backend);
    await persistence(m);
    await delay(m);
    await interactive(m);
  }finally{
    m.dispose();
    if(rt){
      assert.equal(rt.residentBytes(),0);
      rt.dispose();
    }
  }
}
console.log('Snapshot isolation, context clearing, delayed reads and resets passed on all backends.');
