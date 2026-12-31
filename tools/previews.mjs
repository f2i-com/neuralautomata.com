import {deflateSync,crc32} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {createRuntime} from '../zipp/src/runtime.mjs';
import {bloom} from '../experiments/bloom/index.mjs';
import {stamp,N} from '../experiments/afterimage/index.mjs';
import {seed,WIDTH,HEIGHT} from '../experiments/pulse/shared.mjs';
import {mothPixels,wavePixels} from '../src/pixels.mjs';

// Lossless previews from the same initial frames as the interactive lab.
export function png(w,h,pixels){
  const int=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
  const chunk=(type,data)=>{
    const bytes=Buffer.concat([Buffer.from(type),data]);
    return Buffer.concat([int(data.length),bytes,int(crc32(bytes))]);
  };
  const rows=[];
  for(let y=0;y<h;y++)rows.push(Buffer.of(0),Buffer.from(pixels.subarray(y*w*4,(y+1)*w*4)));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([int(w),int(h),Buffer.of(8,6,0,0,0)])),
    chunk('IDAT',deflateSync(Buffer.concat(rows))),chunk('IEND',Buffer.alloc(0))]);
}
export async function previews(write){
  const runtime=await createRuntime({backend:'wasm',wasmBytes:readFileSync('zipp/wasm/kernels.wasm')});
  const model=await bloom(runtime);
  for(let i=0;i<90;i++)await model.step();
  write('figures/bloom.png',png(model.size,model.size,model.frame()));
  model.dispose();
  write('figures/afterimage.png',png(N,N,mothPixels(stamp())));
  write('figures/pulse.png',png(WIDTH,HEIGHT,wavePixels(seed())));
}
