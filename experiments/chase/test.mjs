import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {chase,SIDE,SIZE,STEPS,STARTS,THRESHOLDS} from './index.mjs';

const file=new URL('./measurements.csv',import.meta.url);
const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const samples=[0,1,16,48,96];
const csv=['start,threshold,seed,step,colour0,colour1,colour2,changed,edges,moved,first_no_change,first_all_rotate'];

// Independent oracle. Send one vote of the source colour to each surrounding
// square. Only after counting them all does each square read its target tally.
function oracle(row,threshold){
  const votes=new Uint8Array(SIZE*3);
  for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
    const offset=row[y*SIDE+x]*SIZE;
    for(let v=y-1;v<=y+1;v++)for(let u=x-1;u<=x+1;u++){
      if(u!==x||v!==y)votes[offset+((v+SIDE)%SIDE)*SIDE+(u+SIDE)%SIDE]++;
    }
  }
  const next=row.slice();
  for(let i=0;i<SIZE;i++){
    const target=[1,2,0][row[i]];
    if(votes[target*SIZE+i]>=threshold)next[i]=target;
  }
  return next;
}

// Mark boundaries to the left and above using two independent bits per cell.
function measure(row,prev){
  const counts=[0,0,0],flags=new Uint8Array(SIZE);
  let changed=0,edges=0,moved=0;
  const bits=[0,1,1,2];
  for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
    const i=y*SIDE+x,left=x?i-1:i+SIDE-1,above=y?i-SIDE:i+SIZE-SIDE;
    counts[row[i]]++;
    flags[i]=(row[i]!==row[left])|((row[i]!==row[above])<<1);
    edges+=bits[flags[i]];
    if(prev){
      changed+=row[i]!==prev.row[i];
      moved+=bits[flags[i]^prev.flags[i]];
    }
  }
  return {row,flags,counts,changed,edges,moved};
}

const runtimes=await Promise.all(['wasm','cpu-js'].map(backend=>createRuntime({backend,wasmBytes})));
const engines=await Promise.all([...runtimes,null].map(rt=>chase(rt)));
const starts=new Map();
try{
  for(const m of engines){
    for(const seed of [0,1.5,33])assert.throws(()=>m.reset({seed}),RangeError);
    assert.throws(()=>m.reset({threshold:1}),RangeError);
    assert.throws(()=>m.reset({start:'unknown'}),RangeError);
    const pending=m.step();
    m.reset({start:'random'});
    await pending;
    assert.equal(m.tick,0);
    assert.equal(m.start,'random');
  }
  for(const start of STARTS)for(const threshold of THRESHOLDS){
    const trials=start==='pinwheel'?1:32;
    let frozen=0,rotating=0,totalChanged=0,totalMoved=0;
    for(let seed=1;seed<=trials;seed++){
      for(const m of engines)m.reset({start,threshold,seed});
      const key=start+seed;
      if(!starts.has(key))starts.set(key,engines[0].cells.slice());
      const initial=starts.get(key);
      if(start==='pair')assert.deepEqual(initial,starts.get('random'+seed).map(c=>c===2?0:c));
      let data=measure(initial),stopped=null,rotation=null;
      const cycle=[];
      for(let t=0;t<=STEPS;t++){
        if(t){
          data=measure(oracle(data.row,threshold),data);
          if(data.changed===0)stopped??=t;
          if(data.changed===SIZE)rotation??=t;
        }
        const {row,counts,changed,edges,moved}=data;
        if(start==='pinwheel'&&threshold===2&&t>=30){
          if(t<42){
            for(const earlier of cycle)assert.notDeepEqual(row,earlier);
            cycle.push(row);
          }else assert.deepEqual(row,cycle[(t-30)%12]);
        }
        if(rotation!==null){
          assert.equal(changed,SIZE);
          assert.equal(moved,0);
        }
        if(stopped!==null)assert.equal(changed,0);
        if(start==='pair')assert.equal(counts[2],0);
        for(const m of engines){
          assert.equal(m.tick,t);
          assert.deepEqual(m.cells,row);
          assert.deepEqual(m.counts,counts);
          assert.equal(m.changed,changed);
          assert.equal(m.edges,edges);
          assert.equal(m.moved,moved);
          assert.equal(m.stopped,stopped);
        }
        if(samples.includes(t))csv.push([start,threshold,seed,t,...counts,changed,edges,moved,stopped,rotation].join(','));
        await Promise.all(engines.map(m=>m.step()));
      }
      for(const m of engines){
        assert.equal(m.tick,STEPS);
        assert.deepEqual(m.initial,initial);
      }
      if(start==='pair')assert.equal(data.counts[1],SIZE);
      frozen+=stopped!==null;
      rotating+=rotation!==null;
      totalChanged+=data.changed;
      totalMoved+=data.moved;
      if(start==='random'&&threshold===3)assert.ok(data.moved>0);
    }
    console.log('Colour chase',start,threshold,{trials,frozen,rotating,meanChanged:totalChanged/trials,meanMoved:totalMoved/trials});
    if(start==='random'){
      assert.equal(frozen,threshold===4?31:0);
      assert.equal(rotating,threshold===2?32:0);
    }
  }
}finally{
  for(const m of engines)m.dispose();
  for(const rt of runtimes){
    assert.equal(rt.residentBytes(),0);
    rt.dispose();
  }
}
const result=csv.join('\n')+'\n';
if(process.argv.includes('--record'))writeFileSync(file,result);
assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),result);
