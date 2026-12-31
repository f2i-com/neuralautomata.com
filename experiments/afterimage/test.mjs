import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {localRule,afterimage,stamp,randomMask,all,disc} from './index.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const rows=[], measurements=new URL('./measurements.csv',import.meta.url);
for(const backend of ['cpu-js','wasm']){
  const runtime=await createRuntime({backend,wasmBytes,limits:{maxDimension:1024*1024}});
  const features=[], labels=[];
  for(let v=-1;v<=1;v++)for(let e=-4;e<=4;e++)for(let s=-4;s<=4;s++){
    features.push(v,e,s);
    labels.push(Math.sign(v||e||s));
  }
  const net=await localRule(runtime,labels.length);
  assert.deepEqual(await net.run(Float32Array.from(features)),Int8Array.from(labels));
  net.dispose();
  console.log(backend,labels.length,'local inputs agree with teacher');
  const model=await afterimage(runtime);
  const shapes=['moth','orbit','lace'];
  for(const shape of shapes){
    const stampImage=stamp(shape);
    for(const mode of ['scatter','disc','visible','complete']){
      const count=mode==='scatter' ? 10 : 1;
      for(let seed=1;seed<=count;seed++){
        const mask=mode==='scatter' ? randomMask(seed) : mode==='disc' ? disc(42,32,14) : all;
        for(const echoes of [true,false]){
          model.reset(stampImage,echoes);
          model.erase(mask,mode!=='visible');
          const held=model.score(0);
          for(let t=1;t<=8;t++)await model.step();
          const cut=model.score(0),replay=model.score(1);
          assert.equal(replay,1);
          if(mode==='complete')assert.equal(cut,0);
          if(mode==='visible')assert.equal(cut,echoes?1:0);
          const row={shape,mode,seed,echoes,held,cut,replay};
          if(backend==='cpu-js')rows.push(row);
          else assert.deepEqual(row,rows.find(r=>r.shape===shape&&r.mode===mode&&r.seed===seed&&r.echoes===echoes));
        }
      }
    }
  }
  model.dispose();
}
const csv=[Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n';
if(process.argv.includes('--record'))writeFileSync(measurements,csv);
assert.equal(csv,readFileSync(measurements,'utf8').replaceAll('\r\n','\n'));
for(const mode of new Set(rows.map(r=>r.mode))){
  for(const echoes of [true,false]){
    const subset=rows.filter(r=>r.mode===mode&&r.echoes===echoes);
    console.log(mode,echoes,subset.length,...['held','cut','replay'].map(k=>(subset.reduce((n,row)=>n+row[k],0)/subset.length*100).toFixed(2)));
  }
}
