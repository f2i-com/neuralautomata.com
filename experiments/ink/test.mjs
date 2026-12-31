import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {ink,SIDE,SIZE} from './index.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const table=new URL('./measurements.csv',import.meta.url);
const rows=['seed,reference,bias_pp,step,ink_cells,islands,boundary_edges,changed_cells'];
const samples=[0,1,2,4,8,16,32];
const results=new Map();
assert.equal(SIDE,64);
assert.equal(SIZE,4096);

// Separate geometry check. Count each disk independently on the torus,
// using integer cross products for the percentage-point comparison.
function reference(a,bias,inhibit){
  const next=new Uint8Array(SIZE);
  for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
    let small=0,large=0;
    for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
      const d=Math.hypot(i,j);
      const v=a[((x+i+SIDE)%SIDE)+SIDE*((y+j+SIDE)%SIDE)];
      if(d<=Math.sqrt(5))small+=v;
      if(d<=5)large+=v;
    }
    const left=100*small*60+bias*21*60;
    const right=100*21*(inhibit?large-small:30);
    const index=x+SIDE*y;
    next[index]=left===right?a[index]:+(left>right);
  }
  return next;
}

// Union by horizontal and vertical links independently checks the flood
// fill. Counting links toward the left and up counts each boundary once.
function geometry(m){
  const a=m.cells;
  const roots=new Uint16Array(SIZE);
  for(let i=0;i<SIZE;i++)roots[i]=i;
  function root(i){
    while(i!==roots[i])i=roots[i];
    return i;
  }
  let islands=0,count=0,edges=0;
  function link(i,j){
    if(a[i]!==a[j])edges++;
    else if(a[i]){
      const u=root(i),v=root(j);
      if(u!==v){roots[v]=u;islands--}
    }
  }
  for(let i=0;i<SIZE;i++){
    assert.ok(a[i]===0||a[i]===1);
    count+=a[i];
    islands+=a[i];
    link(i,i%SIDE?i-1:i+SIDE-1);
    link(i,i<SIDE?i+SIZE-SIDE:i-SIDE);
  }
  assert.equal(m.islands,islands);
  assert.equal(m.edges,edges);
  assert.equal(m.coverage,count/SIZE);
  assert.equal(m.count,count);
}

for(const backend of ['wasm','cpu-js']){
  const runtime=await createRuntime({backend,wasmBytes,limits:{maxDimension:1048576}});
  const live=await ink(runtime),portable=await ink();
  let checks=0;
  for(let seed=1;seed<=16;seed++){
    live.reset({seed});
    const initial=live.start.slice();
    for(const inhibit of [true,false])for(const bias of [-15,0,15]){
      live.reset({seed,bias,inhibit});
      portable.reset({seed,bias,inhibit});
      const control=inhibit?'ring':'fixed';
      for(let t=0;t<=32;t++){
        if(t){
          const before=live.cells.slice();
          await live.step();
          await portable.step();
          if(seed===1&&[1,2,16,32].includes(t))assert.deepEqual(live.cells,reference(before,bias,inhibit));
          let changes=0;
          for(let i=0;i<SIZE;i++)changes+=+(before[i]!==live.cells[i]);
          assert.equal(live.changed,changes);
          checks++;
        }
        assert.deepEqual(live.cells,portable.cells);
        assert.equal(live.tick,t);
        assert.equal(live.changed,portable.changed);
        if(!samples.includes(t))continue;
        assert.deepEqual(live.start,initial);
        geometry(live);
        if(backend==='wasm'){
          rows.push([seed,control,bias,t,live.count,live.islands,live.edges,live.changed].join(','));
          if(t===16){
            const key=control+' '+bias;
            const sums=results.get(key)??[0,0,0];
            sums[0]+=live.count;
            sums[1]+=live.islands;
            sums[2]+=live.edges;
            results.set(key,sums);
          }
        }
      }
    }
  }
  // Probe every setting exposed by the bias slider, including endpoints.
  for(const inhibit of [true,false])for(let bias=-20;bias<=20;bias++){
    live.reset({seed:0,bias,inhibit});
    portable.reset({seed:0,bias,inhibit});
    await live.step();
    await portable.step();
    assert.deepEqual(live.cells,portable.cells);
    if(Math.abs(bias)===20)assert.deepEqual(live.cells,reference(live.start,bias,inhibit));
  }
  live.reset();
  const old=live.step();
  live.reset({seed:22});
  await old;
  assert.equal(live.tick,0);
  assert.equal(live.seed,22);
  assert.throws(()=>live.reset({bias:21}),RangeError);
  live.dispose();
  portable.dispose();
  runtime.dispose();
  console.log('Ink',backend,checks,'step comparisons passed.');
}

const csv=rows.join('\n')+'\n';
if(process.argv.includes('--record'))writeFileSync(table,csv);
assert.equal(rows.length,673);
assert.equal(readFileSync(table,'utf8').replaceAll('\r\n','\n'),csv);
for(const [key,[count,islands,edges]] of results){
  console.log('Step 16',key,(100*count/(16*SIZE)).toFixed(2)+'% ink',islands/16,'islands',edges/16,'boundary edges');
}
