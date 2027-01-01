// Validate boundary and malformed-input handling on a real packed checkpoint.
import {readFileSync as read} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dir=process.argv[2],info=JSON.parse(read(resolve(dir,'writer.json')));
assert.equal(info.format,'trit-128');
const binary=read(new URL('recall.wasm',import.meta.url));
const model=read(resolve(dir,'recall.bin'));
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(model),info.sha256);
if(info.wasm&&resolve(dir)===resolve(fileURLToPath(new URL('.',import.meta.url))))assert.equal(sha(binary),info.wasm);
const k=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
assert.equal(k.weights_len(),model.length);
const memory=new Uint8Array(k.memory.buffer,k.weights_ptr(),model.length);
const input=new Uint32Array(k.memory.buffer,k.tokens_ptr(),256);
memory.set(model);
for(const firstScale of [0,-1,Number.NaN,Number.POSITIVE_INFINITY]){
  new DataView(k.memory.buffer,k.weights_ptr(),4).setFloat32(0,firstScale,true);
  assert.equal(k.init(),-1);
  assert.equal(k.step(0,0,1),-1);
}
{
  const first=4096*(4+1280)+4*1280+4*3*1280*1280/128;
  for(const [offset,value] of [[first,243],[first+25,27],[model.length-2,243],[model.length-1,27]]){
    memory.set(model);
    memory[offset]=value;
    assert.equal(k.init(),-1);
  }
}
memory.set(model);
assert.equal(k.init(),1);
k.reset();
for(let i=0;i<256;i++)input[i]=(369*i+51)%4096;
input[255]=4096;
assert.equal(k.prefill(256,0),-2);
input[255]=4095;
const start=performance.now();
assert.equal(k.prefill(255,0),0);
assert.equal(k.greedy(),-1);
assert(k.prefill(2,1)<0&&k.step(0,256,1)<0);
const end=k.step(4095,255,1);
assert(end>0);
assert(k.prefill(1,1)<0&&k.step(0,256,1)<0);
const scores=new Float32Array(k.memory.buffer,end,4096);
assert(scores.every(Number.isFinite));
const last=k.greedy();
assert(last===3||last>=5&&last<4096);
assert.equal(sha(memory),info.sha256);
k.reset();
assert(scores.every(x=>x===0));
assert.equal(k.greedy(),-1);
assert(k.step(0,0,1)>0);
console.log(JSON.stringify({format:info.format,sha256:info.sha256,wasm:sha(binary),
    memory:k.memory.buffer.byteLength,positions:256,invalidScales:4,invalidTrits:4,last,ms:performance.now()-start}));
