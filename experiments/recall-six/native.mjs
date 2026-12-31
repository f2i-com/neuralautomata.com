import {readFileSync as file} from 'node:fs';
import {createHash} from 'node:crypto';
const read=name=>file(new URL('../recall-chat/'+name,import.meta.url));
export const sha=b=>createHash('sha256').update(b).digest('hex');
export const hashes={model:'5fb0e1eb2b8bdd6d4a503fdc8ca72d39365792e17a65ce2db2a556afa475c691',wasm:'2536aed19e2cf76c2ac99ca4434fccefd562cd9c9b34a215cb73b2ffb408f7dd',tokenizer:'82a4f75e0e840492f5e168b23b9c8a40d80febdcce8d40c0209f6fd06ace7089'};
export async function native(){
  const weights=read('recall.bin'),wasm=read('native/recall.wasm');
  const pub=JSON.parse(file(new URL('../../public/data/recall-chat.json',import.meta.url)));
  if(sha(weights)!==hashes.model||pub.quantized.packed!==hashes.model||sha(wasm)!==hashes.wasm||sha(read('tokenizer.json'))!==hashes.tokenizer)throw Error('Released assets changed');
  const {instance:{exports:k}}=await WebAssembly.instantiate(wasm,{});
  new Uint8Array(k.memory.buffer,k.weights_ptr(),weights.length).set(weights);
  if(k.init()!==1)throw Error('Decoder unavailable');
  return {reset:()=>k.reset(),step(id,pos,predict=true,greedy=false){
    const ptr=k.step(id,pos,+predict);
    if(ptr<0)throw Error('Invalid token or step');
    return !predict?null:greedy?k.greedy():new Float32Array(k.memory.buffer,ptr,4096).slice();
  }};
}
