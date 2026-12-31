import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {recall} from './model.mjs';
import {weights,vocab} from './weights.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url));
const fixtures=JSON.parse(read('./fixtures.json'));
const wasmBytes=read('../../zipp/wasm/kernels.wasm');
const channels=48,banks=64,page=channels*banks;
const topic=k=>Float32Array.from({length:8},(_,i)=>+(i===k));
const starts={cells:5*page,prev:channels,first:channels,focus:channels,totals:2*channels,mass:2,logits:vocab.length,writes:banks,reads:banks};
const best=a=>a.indexOf(Math.max(...a));
assert.ok(fixtures.length>0);
assert.equal(vocab.length,141);
assert.equal(vocab[140],'<unknown>');
const REF=vocab.indexOf('<ref>');
assert.equal(REF,79);
assert.ok(fixtures.some(r=>r.tokens.includes(REF)),'reference traces must exercise a pronoun');
assert.ok(fixtures.some(r=>r.tokens.some(id=>id>80&&id<=87)),'reference traces must exercise a topic switch');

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
  assert.deepEqual(m.topic,topic(0));
}

async function references(m,backend){
  const worst={logits:0,writes:0,reads:0,cells:0,focus:0,topic:0};
  const trace=['logits','writes','reads','focus','topic'];
  let steps=0;
  for(const ref of fixtures){
    m.reset();
    zero(m);
    assert.ok(ref.tokens.length>0);
    for(const key of trace)assert.equal(ref[key].length,ref.tokens.length);
    for(let t=0;t<ref.tokens.length;t++){
      const before=m.cells.slice(),focus=m.focus.slice(),id=ref.tokens[t];
      const mass=m.mass.slice(),totals=m.totals.slice(),current=m.topic.slice();
      const raw=Float32Array.from(weights.emb.slice(id*channels,(id+1)*channels));
      const value=m.totals.slice(channels).map(x=>x/(m.mass[1]+1e-8));
      assert.equal(await m.step(id),m.logits);
      assert.deepEqual(m.prev,id===REF?focus:raw);
      const rate=1/(1+Math.exp(-weights.retain[id]));
      const expectedFocus=focus.map((v,i)=>v+rate*(raw[i]-v));
      compare(m.focus,expectedFocus,1e-6,'focus update');
      assert.deepEqual(m.cells.subarray(page),before.subarray(0,4*page));
      for(let j=0;j<page;j++){
        const old=before[j],w=m.writes[Math.floor(j/channels)];
        const expected=old+w*(value[j%channels]-old);
        assert.ok(Math.abs(m.cells[j]-expected)<1e-6);
      }
      for(const key of trace){
        const err=compare(m[key],ref[key][t],key==='logits'?1e-4:1e-5,key+' at token '+t);
        worst[key]=Math.max(worst[key],err);
      }
      assert.ok(m.writes.every(w=>w>=0&&w<=1));
      assert.ok(m.reads.every(w=>w>=0&&w<=1));
      assert.ok(Math.abs(m.reads.reduce((a,b)=>a+b,0)-Number(id===3))<1e-6);
      if(id!==2)assert.ok(m.writes.every(w=>w===0));
      if(id<=3||id===11){
        assert.deepEqual(m.topic,topic(0));
        assert.ok(m.mass.every(x=>x===0));
        assert.ok(m.totals.every(x=>x===0));
      }else if(id>=80&&id<=87){
        assert.deepEqual(m.topic,topic(id-80));
        assert.deepEqual(m.mass,mass);
        assert.deepEqual(m.totals,totals);
      }else{
        assert.deepEqual(m.topic,current);
        assert.ok(m.mass.every(x=>x>0));
      }
      assert.equal(best(m.logits),best(ref.logits[t]),'top prediction at token '+t);
      steps++;
    }
    worst.cells=Math.max(worst.cells,compare(m.cells,ref.cells,1e-5,'final cells'));
  }
  console.log(backend,steps,'PyTorch token predictions matched. Largest absolute differences',worst);
}

async function persistence(m){
  m.reset();
  // Save once a fact has been written and the next clause is in progress.
  for(const id of [0,12,86,7,100,2,1,4,85,5])await m.step(id);
  const saved=JSON.parse(JSON.stringify(m.snapshot()));
  for(const key of ['cells','prev','first','mass','totals','focus','topic'])assert.deepEqual(saved[key],Array.from(m[key]));
  assert.deepEqual(saved.topic,Array.from(topic(5)));
  assert.ok(saved.focus.some(x=>x!==0));
  assert.ok(saved.cells.some(x=>x!==0));
  assert.ok(saved.mass.every(x=>x>0));
  const {cells,prev,first}=saved;
  m.restore({cells,prev,first});
  assert.deepEqual(m.topic,topic(0));
  assert.deepEqual(m.mass,new Float32Array(2));
  assert.deepEqual(m.focus,new Float32Array(channels));
  assert.deepEqual(m.totals,new Float32Array(2*channels));
  m.restore(saved);
  m.clearContext();
  assert.deepEqual(m.topic,topic(0));
  assert.deepEqual(m.mass,new Float32Array(2));
  assert.deepEqual(m.focus,new Float32Array(channels));
  assert.deepEqual(m.totals,new Float32Array(2*channels));
  assert.deepEqual(m.cells,Float32Array.from(saved.cells));
  assert.deepEqual(m.prev,new Float32Array(channels));
  assert.deepEqual(m.first,new Float32Array(channels));
  const probe=REF;
  await m.step(probe);
  assert.deepEqual(m.prev,new Float32Array(channels));
  const visit={reads:m.reads.slice(),writes:m.writes.slice(),first:m.first.slice()};
  m.reset();
  zero(m);
  await m.step(probe);
  for(const [key,value] of Object.entries(visit))assert.deepEqual(m[key],value);
  m.restore(saved);
  assert.deepEqual(m.snapshot(),saved);
  const next=await m.step(probe);
  assert.deepEqual(m.prev,Float32Array.from(saved.focus));
  const state=m.snapshot();
  m.reset();
  m.restore(saved);
  saved.mass.fill(0);
  saved.totals.fill(0);
  saved.cells.fill(0);
  saved.prev.fill(0);
  saved.first.fill(0);
  saved.focus.fill(0);
  saved.topic.fill(0);
  assert.deepEqual(await m.step(probe),next);
  assert.deepEqual(m.snapshot(),state);
  for(const change of [{mass:[-1,0]},{mass:null},{totals:[]},{totals:undefined},{cells:[]},{first:null},{prev:Array(channels).fill(Infinity)},
    {prev:Array(channels).fill('0')},{first:Array(channels).fill(1e50)},
    {focus:undefined},{focus:null},{focus:[]},{focus:Array(channels).fill(NaN)},
    {topic:undefined},{topic:null},{topic:[1]},{topic:Array(8).fill(0)},
    {topic:Array(8).fill(.125)},{topic:[1,0,0,0,1,0,0,0]}]){
    assert.throws(()=>m.restore({...state,...change}));
    assert.deepEqual(m.snapshot(),state);
  }
  for(const bad of ['1',-1,.5,vocab.length,NaN])await assert.rejects(m.step(bad),RangeError);
  assert.deepEqual(m.snapshot(),state);
  const pending=m.step(probe);
  m.reset();
  await pending;
  zero(m);
}

// Change a single channel at the writing end. It can influence a prediction
// exactly four shifts later. Neither the local context nor the router sees it.
async function delay(m){
  const ids=[5,12,6,3];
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

// Both evidence mixtures are insensitive to word order for named clauses.
async function order(m){
  async function run(ids){
    m.reset();
    for(const id of ids)await m.step(id);
    return {cells:m.cells.slice(),reads:m.reads.slice()};
  }
  const before=await run([0,9,12,7,25,2,1,9,4,5,12,6,3]);
  const after=await run([0,12,9,7,25,2,1,4,5,12,6,9,3]);
  compare(before.cells,after.cells,1e-5,'permuted write');
  compare(before.reads,after.reads,1e-5,'permuted read');
}

// Keep the same two facts and change only who was last mentioned in a
// question. For each pair we probe both possible targets. Erasing the 48
// focus channels makes the paired inputs identical, so an always-last rule
// cannot score above half. No answer token is supplied to either question.
async function switchFocus(m,backend){
  async function run(ids){
    for(const id of ids)await m.step(id);
    return best(m.logits);
  }
  const ask=key=>run([1,4,5,key,6,3]);
  const intact={read:0,write:0},cleared={read:0,write:0};
  let total=0;
  for(let i=0;i<8;i++){
    const a=12+i,b=12+(i+1)%8;
    const x=20+(5*i+1)%11,y=20+(5*i+4)%11;
    m.reset();
    await run([0,a,7,x,2,1,b,7,y,2]);
    const base=m.snapshot();
    for(const [target,answer] of [[a,x],[b,y]]){
      m.restore(base);
      assert.equal(await ask(target),answer);
      const focus=Array.from(m.focus);
      for(const tally of [intact,cleared]){
        const state={...base,focus:tally===intact?focus:Array(channels).fill(0)};
        m.restore(state);
        if(await ask(REF)===answer)tally.read++;
        m.restore(state);
        await run([1,REF,9,7,31,2]);
        const updated=m.snapshot();
        const left=await ask(a);
        m.restore(updated);
        const right=await ask(b);
        if(left===(target===a?31:x)&&right===(target===b?31:y))tally.write++;
      }
      total++;
    }
  }
  assert.deepEqual(intact,{read:total,write:total});
  assert.ok(cleared.read<=total/2&&cleared.write<=total/2);
  console.log(backend,'pronoun probes after a named question',{total,intact,cleared});
}

// Topic markers may occur before or after the name. They must never add
// evidence to the key or value. At a read, summing across the eight people
// recovers the learned topic distribution regardless of the name.
async function selectors(m){
  m.reset();
  for(const id of [80,86,87,80]){
    await m.step(id);
    assert.deepEqual(m.mass,new Float32Array(2));
    assert.deepEqual(m.topic,topic(id-80));
  }
  for(const boundary of [0,1,2,3,11]){
    await m.step(84);
    await m.step(boundary);
    assert.deepEqual(m.topic,topic(0));
  }
  for(let t=0;t<8;t++){
    for(const id of [1,4,5,80+(t+1)%8,12+t,80+t,3])await m.step(id);
    const scores=weights.topic.slice(t*8,t*8+8);
    const probs=scores.map(v=>Math.exp(v-Math.max(...scores)));
    const total=probs.reduce((x,y)=>x+y);
    const sum=Array.from({length:8},(_,i)=>m.reads.slice(8*i,8*i+8).reduce((x,y)=>x+y));
    compare(sum,probs.map(v=>v/total),1e-6,'topic probabilities');
  }
}

// Leave one pair per person and topic unknown, fill those gaps and then
// change a single answer. This uses all value aliases in one fixed order,
// separately from the shorter histories in the main benchmark.
async function capacity(m,backend){
  const value=i=>i<12?20+i:76+i;
  const answers=Array.from({length:64},(_,i)=>value((i*17+5)%64));
  const run=async ids=>{for(const id of ids)await m.step(id)};
  const write=async i=>run([12+i%8,80+(i>>3),answers[i],2]);
  async function queryAll(){
    const guesses=[],cells=m.cells.slice();
    for(let i=0;i<64;i++){
      // A question shifts the cells too. Probe from identical histories.
      m.cells.set(cells);
      m.clearContext();
      await run([1,4,5,12+i%8,80+(i>>3),3]);
      guesses.push(best(m.logits));
    }
    m.cells.set(cells);
    m.clearContext();
    return guesses;
  }
  m.reset();
  await m.step(0);
  const missing=i=>i%8===(i>>3);
  for(let i=0;i<64;i++)if(!missing(i))await write(i);
  const sparse=await queryAll();
  assert.deepEqual(sparse,answers.map((v,i)=>missing(i)?140:v));
  for(let i=0;i<64;i++)if(missing(i))await write(i);
  const initial=await queryAll();
  assert.deepEqual(initial,answers);
  const index=23;
  answers[index]=answers[0];
  await write(index);
  const changed=await queryAll();
  assert.deepEqual(changed,answers);
  console.log(backend,'64 pairs passed with 8 missing, then all present, then one edited.');
}

for(const backend of ['wasm','cpu-js','portable']){
  const rt=backend==='portable'?null:await createRuntime({backend,wasmBytes});
  const m=await recall(rt);
  try{
    zero(m);
    await references(m,backend);
    await persistence(m);
    await delay(m);
    await order(m);
    await selectors(m);
    await switchFocus(m,backend);
    await capacity(m,backend);
  }finally{
    m.dispose();
    m.dispose();
    await assert.rejects(m.step(0),/disposed/);
    if(rt){
      assert.equal(rt.residentBytes(),0);
      rt.dispose();
    }
  }
}
console.log('Topic selection, pronoun focus, snapshot isolation, context clearing, word order, delayed reads and resets passed on all backends.');
