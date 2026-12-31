import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createBoard} from './board.mjs';
import {reply,check,statement} from './reply.mjs';
const city='Where does Mira live?';
const q={subject:'Mira',relation:'city'},r={...q,value:'Perth'};
for(const text of ['Mira’s city is Perth. Also a pilot.','Leo’s city is Perth.','Mira’s pet is Perth.','Mira’s city is Oslo.']){
  const result=check(q,{text,value:'Perth'},r,r);
  assert.equal(result.kind,'literal');
  assert.equal(result.text,statement(r));
}
async function exercise(runtime){
  const b=await createBoard(runtime),trace=[];
  try{
    const ask=async(prompt=city,fault='none')=>{
      const a=await reply(b,prompt,{fault});
      trace.push([a.kind,a.text,a.index,a.rank,a.window,a.draft?.text]);return a;
    };
    assert.equal((await ask()).kind,'clarify');
    assert.equal((await ask('How old is Mira?')).kind,'unsupported');
    let review=b.preview('Mira lives in Perth. She plays the cello. Leo is a baker. He lives in Hobart.');
    assert.equal(review.items.length,4);assert.equal(b.stats().known,0);
    b.commit([0,1,2]);assert.throws(()=>b.commit([3]));
    assert.equal((await ask()).value,'Perth');
    assert.equal((await ask('Where does Leo live?')).kind,'clarify');
    assert.equal((await ask('What does Mira play?')).value,'cello');
    const before=b.save();
    review=b.preview('Mira lives in Darwin. Mira lives in Sydney.');
    assert.ok(review.items.every(r=>r.conflict&&r.current==='Perth'));
    assert.throws(()=>b.commit([0,1]));assert.deepEqual(b.save(),before);
    b.close();assert.throws(()=>b.commit([0]));
    review=b.preview('Actually, Mira now lives in Darwin.');
    review.items[0].value='Sydney';
    assert.equal((await ask()).value,'Perth');
    b.commit([0]);assert.equal((await ask()).value,'Darwin');
    const saved=b.save();
    assert.equal(JSON.stringify(saved).includes('Perth'),false);
    for(const fault of ['old','missing']){
      const a=await ask(city,fault);assert.equal(a.kind,'clarify');assert.equal(a.value,null);
    }
    assert.deepEqual(b.save(),saved);
    b.start();assert.deepEqual(b.recent(),[]);
    assert.equal((await ask()).value,'Darwin');
    b.load(JSON.parse(JSON.stringify(saved)));assert.deepEqual(b.recent(),[]);
    assert.equal((await ask()).previous,null);
    assert.equal((await ask('What is Leo’s job?')).value,'baker');
    b.clear();assert.equal(b.entries().length,0);
    for(let i=0;i<64;i++){
      const subject='Jara'+String.fromCharCode(97+Math.floor(i/26),97+i%26);
      b.preview(subject+' lives in York.');b.commit([0]);
    }
    const all=b.save();
    b.preview('Jaraaa lives in Berlin. Mira lives in Paris.');
    assert.throws(()=>b.commit([0,1]));assert.deepEqual(b.save(),all);
    assert.equal(b.recent().length,12);
    for(const it of b.entries()){
      const p=await b.lookup(it);
      assert.equal(p.current.value,it.value);trace.push([p.rank,p.index]);
    }
    return trace;
  }finally{b.dispose()}
}
const baseline=await exercise();
console.log('Story approvals, corrections, stale records, fresh sessions, reload, exact checking and capacity verified.');
if(process.argv.includes('--zipp')){
  const {createRuntime}=await import('../../../zipp/src/runtime.mjs');
  const wasmBytes=readFileSync(new URL('../../../zipp/wasm/kernels.wasm',import.meta.url));
  for(const backend of ['cpu-js','wasm']){
    const runtime=await createRuntime({backend,wasmBytes});
    try{assert.deepEqual(await exercise(runtime),baseline);console.log('Story retrieval match',backend)}
    finally{runtime.dispose?.()}
  }
}
