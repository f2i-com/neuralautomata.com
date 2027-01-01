import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [dir,out]=process.argv.slice(2),p=name=>resolve(out,name);
const {ids,sha256,format}=JSON.parse(read(p('reference.json')));
const source=new URL('recall.wasm',import.meta.url);
const wasm=read(source),mod=new WebAssembly.Module(wasm),k=new WebAssembly.Instance(mod).exports;
const model=read(resolve(dir,'recall.bin')),sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(model),sha256);
assert.equal(model.length,k.weights_len());
assert(k.memory.buffer.byteLength<=256*1024**2);
assert.deepEqual(WebAssembly.Module.imports(mod),[]);
const ref=read(p('reference.f32'));
assert.equal(ref.length,ids.length*4096*4);
assert(k.greedy()<0&&k.prefill(1,1)<0&&k.step(0,0,1)<0);
new Uint8Array(k.memory.buffer,k.weights_ptr(),model.length).set(model);
const start=performance.now();
assert.equal(k.init(),1);
assert.equal(sha(new Uint8Array(k.memory.buffer,k.weights_ptr(),model.length)),sha256);
const init=performance.now()-start;
assert(k.init()<0);
k.reset();
const input=new Uint32Array(k.memory.buffer,k.tokens_ptr(),256);
input[0]=4096;
assert(k.prefill(1,1)<0&&k.step(4096,0,1)<0&&k.step(1,1,1)<0&&k.prefill(257,0)<0&&k.prefill(0,0)<0);
const rows=[];
let max=0;
const ms=[];
for(const [i,id] of ids.entries()){
  const t=performance.now();
  const at=k.step(id,i,1);
  assert(at>0);
  ms.push(performance.now()-t);
  const row=new Float32Array(k.memory.buffer,at,4096).slice();
  let top=3;
  for(let j=0;j<4096;j++){
    const y=ref.readFloatLE((i*4096+j)*4);
    max=Math.max(max,Math.abs(row[j]-y));
    if(j>=5&&y>ref.readFloatLE((i*4096+top)*4))top=j;
  }
  assert.equal(k.greedy(),top,'Greedy mismatch at '+i);
  rows.push(row);
}
assert(max<0.0001,'Reference error '+max);
k.reset();
assert(k.greedy()<0);
input.set(ids);
const ready=performance.now(),at=k.prefill(ids.length,1),elapsed=performance.now()-ready;
assert(at>0);
assert.deepEqual(new Float32Array(k.memory.buffer,at,4096),rows.at(-1));
assert(k.step(1,0,1)<0);
k.reset();
input.set(ids);
assert.equal(k.prefill(ids.length-1,0),0);
assert(k.greedy()<0);
const last=k.step(ids.at(-1),ids.length-1,1);
assert.deepEqual(new Float32Array(k.memory.buffer,last,4096),rows.at(-1));
// Simulate a host splitting one prefill across several messages. Exercise
// both short tails and complete groups of four adjacent causal positions.
k.reset();
let count=0;
for(const n of [1,2,3,4,9,33,64,110,30]){
  input.set(ids.slice(count,count+n));
  const offset=k.prefill(n,1);
  count+=n;
  assert(offset>0);
  assert.deepEqual(new Float32Array(k.memory.buffer,offset,4096),rows[count-1]);
}
assert.equal(count,ids.length);
const result={pieces:9,format,sha256,wasm:sha(wasm),ram:k.memory.buffer.byteLength,checked:ids.length*4096,greedy:ids.length,
  max,initMs:init,firstPrefillMs:elapsed,singleStepMs:ms,blockedPrefillExact:true};
write(p('parity.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({...result,singleStepMs:ms.slice(0,4)}));
