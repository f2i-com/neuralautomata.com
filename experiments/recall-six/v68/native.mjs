import {readFileSync as read} from 'node:fs';
import {hashes as base,sha} from '../native.mjs';
export {sha};
function edition(root,format) {
  const file=name=>read(new URL(name,root));
  const info=JSON.parse(file('writer.json'));
  const hashes={...base,model:info.sha256,wasm:info.wasm};
  async function native() {
    const model=file('recall.bin'),wasm=file('../v66/recall.wasm');
    if(info.format!==format||info.parameters!==249073920||sha(model)!==hashes.model||sha(wasm)!==hashes.wasm||
       sha(file('../../recall-chat/tokenizer.json'))!==hashes.tokenizer)throw Error('Recall 6.8 assets mismatch');
    const {instance:{exports:k}}=await WebAssembly.instantiate(wasm,{});
    if(k.weights_len()!==model.length||k.memory.buffer.byteLength>256*1024**2)throw Error('Decoder memory mismatch');
    new Uint8Array(k.memory.buffer,k.weights_ptr(),model.length).set(model);
    if(k.init()!==1)throw Error('Scale decoder init failed');
    const value=(ptr,predict,greedy)=>{
      if(ptr<0)throw Error('Invalid sequence');
      return !predict?null:greedy?k.greedy():new Float32Array(k.memory.buffer,ptr,4096).slice();
    };
    return {reset:()=>k.reset(),step(id,pos,predict=true,greedy=false){
      return value(k.step(id,pos,+predict),predict,greedy);
    },prefill(ids,predict=true,greedy=false) {
      if(ids.length<1||ids.length>256)throw Error('Invalid input length');
      new Uint32Array(k.memory.buffer,k.tokens_ptr(),ids.length).set(ids);
      return value(k.prefill(ids.length,+predict),predict,greedy);
    }};
  }
  return {hashes,native};
}

export const {hashes,native}=edition(import.meta.url,'trit-128');
