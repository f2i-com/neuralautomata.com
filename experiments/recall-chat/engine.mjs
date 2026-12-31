// SoftN keeps this module in an isolated worker. The decoder has no imports.
export async function start(){
  const wasm=globalThis.softn?.wasm;
  if(!wasm)throw Error('Open this project with a SoftN player that supports softn.wasm.');
  const check=r=>{
    if(r?.error)throw Error(r.error);
    if(!r)throw Error('SoftN returned an empty response.');
    return r;
  };
  const {handle}=check(await wasm.load('recall.wasm'));
  const call=async (name,...args)=>check(await wasm.call(handle,name,args)).value;
  const ptr=await call('weights_ptr');
  const r=check(await wasm.write(handle,ptr,{bundle:'recall.bin'}));
  if(r.written!==50050848||await call('init')!==1)throw Error('Model did not load. Check the package and reload.');
  return {
    reset:()=>call('reset'),
    async step(id,pos,predict,greedy){
      const where=await call('step',id,pos,predict?1:0);
      if(where<0)throw Error('Invalid token or position.');
      if(!predict)return null;
      if(greedy)return await call('greedy');
      const logits=check(await wasm.read(handle,where,4096,'f32')).value;
      if(logits.length!==4096)throw Error('Incomplete scores.');
      return logits;
    }
  };
}
