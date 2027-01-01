// Load exactly the weights listed in this app's build-time edition.
// SoftN reads directly from its local archive into the isolated WASM host.
export async function start(edition){
  const wasm=globalThis.softn?.wasm;
  if(!wasm)throw Error('Open this app in a SoftN player with WebAssembly support.');
  function ok(result){
    if(!result||result.error)throw Error(result?.error||'Empty response from SoftN.');
    return result;
  }
  const {handle}=ok(await wasm.load('recall.wasm'));
  const call=async (name,...args)=>ok(await wasm.call(handle,name,args)).value;
  let offset=await call('weights_ptr');
  for(const [bundle,bytes] of edition.parts){
    const {written}=ok(await wasm.write(handle,offset,{bundle}));
    if(written!==bytes)throw Error('Incomplete model. Check the archive.');
    offset+=bytes;
  }
  if(await call('init')!==1)throw Error('Could not initialise the bundled model.');
  const queue=[];
  const address=edition.prefill?await call('tokens_ptr'):null;
  return {
    reset(){
      queue.length=0;
      return call('reset');
    },
    async step(id,pos,predict,greedy){
      // Combine prompt steps to read each weight block once per group.
      // The final block asks for logits. Subsequent tokens are decoded singly.
      let where;
      if(edition.prefill&&(!predict||queue.length)){
        queue.push(id);
        if(!predict&&queue.length<32)return null;
        const ids=queue.splice(0);
        const sent=ok(await wasm.write(handle,address,{u32:ids}));
        if(sent.written!==ids.length*4)throw Error('Incomplete prompt.');
        where=await call('prefill',ids.length,predict?1:0);
      }else where=await call('step',id,pos,predict?1:0);
      if(where<0)throw Error('Invalid token or position.');
      if(!predict)return null;
      if(greedy)return await call('greedy');
      const logits=ok(await wasm.read(handle,where,4096,'f32')).value;
      if(logits.length!==4096)throw Error('Incomplete model scores.');
      return logits;
    }
  };
}
