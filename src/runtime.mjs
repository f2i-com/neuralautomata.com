import {createRuntime} from '../zipp/src/runtime.mjs';
import wasmBytes from '../zipp/wasm/kernels.wasm';

// Match Studio's use of ZIPP GPU Lab. A flat gather may have one index
// per cell per neighbour. Keep the upstream memory and work limits.
export async function runtime(){
  const limits={maxDimension:1024*1024};
  try {
    return await createRuntime({backend:'wasm',wasmBytes,limits});
  }catch {
    return createRuntime({backend:'cpu-js',limits});
  }
}
