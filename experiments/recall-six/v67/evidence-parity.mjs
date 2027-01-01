// Run the same packed bytes and IDs through the released SIMD decoder.
// Sample by history length and failure type, irrespective of grades.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {read,lines,json,sha,dataHash} from '../eval/io.mjs';
import {lab,packed} from '../v64/eval/engine.mjs';

const [dir,writer]=process.argv.slice(2);
if(!dir||!writer)throw Error('Usage: node evidence-parity.mjs <study dir> <6.7 writer dir>');
const at=k=>resolve(dir,k),study=read(at('run.json'));
const code=readFileSync(resolve(lab,'v66/recall.wasm')),wasm=new WebAssembly.Module(code);
assert.equal(sha(code),read(resolve(lab,'v66/writer.json')).wasm);
const lengths=new Map(lines(at('challenge.jsonl')).map(t=>[t.group,t.history.length]));
const results={wasm:sha(code),writers:study.writers,trials:[],matched:0};
function decode(k,ids){
  k.reset();
  for(let i=0;i<ids.length;i+=32){
    const block=ids.slice(i,i+32);
    new Uint32Array(k.memory.buffer,k.tokens_ptr(),block.length).set(block);
    assert(k.prefill(block.length,Number(i+32>=ids.length))>=0);
  }
  const out=[];
  while(out.length<96){
    const id=k.greedy();
    out.push(id);
    if(id===3||out.length===96)break;
    assert(k.step(id,ids.length+out.length-1,1)>=0);
  }
  return out;
}
for(const [name,path] of Object.entries({v66:resolve(lab,'v66'),v67:writer})){
  const file=packed(path),bytes=readFileSync(file.path);
  assert.equal(sha(bytes),study.writers[name]);
  const k=new WebAssembly.Instance(wasm).exports;
  assert.equal(k.weights_len(),bytes.length);
  new Uint8Array(k.memory.buffer,k.weights_ptr(),bytes.length).set(bytes);
  assert.equal(k.init(),1);
  const on=lines(at(name+'-on.jsonl')),off=lines(at(name+'-off.jsonl'));
  const picked=[];
  for(const length of [13,21,37,53]){
    const i=on.findIndex(t=>lengths.get(t.group)===length&&t.compression);
    assert(i>=0);
    picked.push(off[i],on[i]);
  }
  for(const family of ['complete','gap','missing','conflict','depth'])
    picked.push(on.find(t=>t.family===family&&!t.compression));
  for(const row of picked){
    const {group,side,ids,draft,compression}=row;
    const tokens=decode(k,ids),match=dataHash(tokens)===dataHash(draft.tokens);
    results.trials.push({name,group,side,ids,compressed:!!compression,tokens,expected:draft.tokens,match});
    results.matched+=Number(match);
  }
}
json(at('parity.json'),results);
console.log('Matched WASM token sequences',results.matched,'/',results.trials.length);
assert.equal(results.matched,results.trials.length);
