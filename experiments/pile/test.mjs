import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {pile,SIDE} from './index.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const file=new URL('./measurements.csv',import.meta.url);
const rows=['layout,grains_added,background_per_cell,initial_mass,different_round_32,peak_different,first_peak_round,parallel_stable_round,checker_stable_round,final_different,topples_each,lost_each,remaining_each,cells_0,cells_1,cells_2,cells_3'];
const N=SIDE*SIDE;
assert.equal(SIDE,33);

// An independent reference uses a stack, a padded sink border and exactly
// one toppling per pop. It never uses colours, batches or simultaneous moves.
function serial(initial){
  const pitch=SIDE+2, size=pitch*pitch, stack=[];
  const board=new Int32Array(size).fill(-10000000), odom=new Uint32Array(size);
  const slot=i=>pitch*(1+Math.floor(i/SIDE))+1+i%SIDE;
  for(let i=0;i<N;i++){
    const j=slot(i);
    board[j]=initial[i];
    if(board[j]>=4)stack.push(j);
  }
  let lost=0,topples=0;
  const delta=[1,-1,pitch,-pitch];
  while(stack.length){
    const j=stack.pop();
    assert.ok(board[j]>=4);
    board[j]-=4;
    odom[j]++;
    topples++;
    if(board[j]>=4)stack.push(j);
    for(const d of delta){
      const value=++board[j+d];
      if(value<0)lost++;
      if(value===4)stack.push(j+d);
    }
  }
  return {lost,topples,cells:Float32Array.from(initial,(_,i)=>board[slot(i)]),
    odometer:Uint32Array.from(initial,(_,i)=>odom[slot(i)])};
}

function check(m,ref){
  for(const key of ['tick','mass','diff','done'])assert.equal(m[key],ref[key]);
  for(const side of ['parallel','checker']){
    const a=m[side];
    for(const key of ['active','lost','settled','topples'])assert.equal(a[key],ref[side][key]);
    assert.deepEqual(a.cells,ref[side].cells);
    assert.deepEqual(a.odometer,ref[side].odometer);
    let sum=0,escaped=0,active=0;
    for(let j=0;j<N;j++){
      const h=a.cells[j];
      assert.ok(h>=0 && Number.isInteger(h));
      sum+=h;
      if(h>3)active++;
      if(j<SIDE || j>=N-SIDE)escaped+=a.odometer[j];
      if(j%SIDE===0 || j%SIDE===SIDE-1)escaped+=a.odometer[j];
    }
    assert.equal(active,a.active);
    assert.equal(sum+escaped,m.mass);
    assert.equal(a.lost,escaped);
  }
}

async function measure(backend){
  const runtime=await createRuntime({backend,wasmBytes});
  const m=await pile(runtime), ref=await pile();
  let rounds=0,diverged=0,lagged=0;
  try{
    for(const layout of ['patch','twins','point'])for(const base of [0,1,2])for(const grains of [512,1024,2048,4096]){
      m.reset({layout,grains,base});
      ref.reset({layout,grains,base});
      assert.equal(m.mass,N*base+grains);
      assert.equal(m.diff,0);
      assert.equal(m.parallel.active,layout==='point'?1:layout==='patch'?9:18);
      assert.equal(m.parallel.cells[(N-1)/2],layout==='point'?base+grains:layout==='patch'?base+Math.floor(grains/9)+grains%9:base);
      const oracle=serial(m.parallel.cells);
      let d32,peak=0,first=0;
      check(m,ref);
      while(!m.done){
        assert.ok(m.tick<1000);
        await m.step();
        await ref.step();
        rounds++;
        check(m,ref);
        if(m.tick===32)d32=m.diff;
        if(m.diff>peak){peak=m.diff;first=m.tick}
      }
      assert.equal(m.diff,0);
      assert.equal(peak===0,layout==='point');
      if(peak)diverged++;
      if(m.parallel.settled!==m.checker.settled)lagged++;
      for(const arm of [m.parallel,m.checker]){
        assert.equal(arm.active,0);
        for(const key of Object.keys(oracle))assert.deepEqual(arm[key],oracle[key]);
      }
      const histogram=[0,0,0,0];
      for(const h of m.parallel.cells)histogram[h]++;
      if(backend==='wasm')rows.push([layout,grains,base,m.mass,d32,peak,first||'',m.parallel.settled,
        m.checker.settled,m.diff,m.parallel.topples,m.parallel.lost,m.mass-m.parallel.lost,...histogram].join(','));
      await m.step();
      check(m,ref);
    }
    m.reset();
    const pending=m.step();
    m.reset({layout:'twins'});
    await pending;
    assert.equal(m.tick,0);
    assert.equal(m.parallel.active,18);
    assert.throws(()=>m.reset({grains:5000}),RangeError);
    assert.throws(()=>m.reset({base:3}),RangeError);
    console.log('Sand symmetry',backend,rounds,'rounds checked,',diverged,'divergent transients,',lagged,'distinct settling times, all 36 final grids and odometers match serial topplings.');
  }finally{
    m.dispose();
    ref.dispose();
    assert.equal(runtime.residentBytes(),0);
    runtime.dispose();
  }
}

await measure('wasm');
await measure('cpu-js');
const text=rows.join('\n')+'\n';
if(process.argv.includes('--record'))writeFileSync(file,text);
assert.equal(text,readFileSync(file,'utf8').replaceAll('\r\n','\n'));
