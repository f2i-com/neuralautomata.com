import {readFileSync} from 'node:fs';
import {hashes as original,sha} from '../../native.mjs';

const local=path=>readFileSync(new URL('../'+path,import.meta.url));
const released=path=>readFileSync(new URL('../../../recall-chat/'+path,import.meta.url));
export {sha};
export const hashes={...original,model:JSON.parse(local('writer.json')).sha256};

export async function native(){
  const weights=local('recall.bin'),wasm=released('native/recall.wasm');
  if(weights.length!==50050848||sha(weights)!==hashes.model||sha(wasm)!==hashes.wasm||
    sha(released('tokenizer.json'))!==hashes.tokenizer)throw Error('Recall 6.1 assets changed');
  const {instance:{exports:k}}=await WebAssembly.instantiate(wasm,{});
  new Uint8Array(k.memory.buffer,k.weights_ptr(),weights.length).set(weights);
  if(k.init()!==1)throw Error('Decoder unavailable');
  return {reset:()=>k.reset(),step(id,pos,predict=true,greedy=false){
    const ptr=k.step(id,pos,+predict);
    if(ptr<0)throw Error('Invalid token or step');
    return !predict?null:greedy?k.greedy():new Float32Array(k.memory.buffer,ptr,4096).slice();
  }};
}
