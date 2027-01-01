// Verify exact greedy output on the same packed weights with 32-ID WebAssembly prefill.
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {lab,packed} from '../v64/eval/engine.mjs';
import {read,sha} from '../eval/io.mjs';
export function parityDecoder(model,run,report){
  let k;
  if(model){
    const wasm=readFileSync(resolve(lab,'v66/recall.wasm'));
    report.wasm=sha(wasm);
    assert.equal(report.wasm,read(resolve(lab,'v66/writer.json')).wasm);
    const file=packed(model);
    assert.equal(file.sha256,run.writers.v70);
    k=new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
    const bytes=readFileSync(file.path);
    assert.equal(bytes.length,k.weights_len());
    new Uint8Array(k.memory.buffer,k.weights_ptr(),bytes.length).set(bytes);
    assert.equal(k.init(),1);
  }
  function greedy(ids){
    k.reset();
    for(let i=0;i<ids.length;i+=32){
      const chunk=ids.slice(i,i+32);
      new Uint32Array(k.memory.buffer,k.tokens_ptr(),chunk.length).set(chunk);
      assert(k.prefill(chunk.length,Number(i+32>=ids.length))>=0);
    }
    const tokens=[];
    while(tokens.length<96){
      const token=k.greedy();
      assert(token===3||token>=5&&token<4096);
      tokens.push(token);
      if(token===3||tokens.length===96)break;
      assert(k.step(token,ids.length+tokens.length-1,1)>=0);
    }
    return tokens;
  }
  return model?greedy:null;
}
