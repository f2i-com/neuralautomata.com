import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import './train.mjs';
import {jam,logit,N,STEPS} from './index.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const file=new URL('./measurements.csv',import.meta.url);
const header='sites,cars,layout,seed,steps,moving_at_0,moving_at_100,stopped_at_100,flow_at_100,speed_at_100,first_at_capacity,total_moves,tracked_moves,steady_transitions,pattern_shift_sites_per_step';
let margin=Infinity;
for(let i=0;i<8;i++){
  const score=logit(i>>2,(i>>1)&1,i&1);
  assert.equal(Number(score>0),(184>>i)&1);
  margin=Math.min(margin,Math.abs(score));
}
assert.ok(margin>4.6);
console.log('Ghost jams matched all eight labels. Minimum absolute logit',margin);

// Move identifiable cars forward into vacant sites in an independent
// synchronous simulator. Old destinations remain occupied until the tick ends.
function reference(row,probe){
  const next=new Uint8Array(N);
  let moving=0,tracked=probe,triples=0;
  for(let j=0;j<N;j++){
    const ahead=(j+1)%N;
    triples|=1<<((row[(j+N-1)%N]<<2)+(row[j]<<1)+row[ahead]);
    if(!row[j])continue;
    const dst=row[ahead]?j:ahead;
    if(dst!==j)moving++;
    if(j===probe)tracked=dst;
    assert.equal(next[dst],0);
    next[dst]=1;
  }
  return {next,tracked,moving,triples};
}

let expected;
for(const backend of ['wasm','cpu-js']){
  const rt=await createRuntime({backend,wasmBytes});
  const m=await jam(rt), portable=await jam();
  const csv=[header];
  let covered=0;
  try{
    for(const cars of [-1,0,2.5,N])assert.throws(()=>m.reset({cars}),RangeError);
    assert.throws(()=>m.reset({start:'invalid'}),RangeError);
    const pending=m.step();
    m.reset({cars:40});
    await pending;
    assert.equal(m.tick,0);
    assert.equal(m.cars,40);

    for(let cars=1;cars<N;cars++){
      const capacity=Math.min(cars,N-cars);
      for(const start of ['even','packed','random']){
        const repetitions=start==='random'?8:1;
        for(let seed=1;seed<=repetitions;seed++){
          m.reset({cars,start,seed});
          portable.reset({cars,start,seed});
          let row=m.row,probe=row.indexOf(1),first=null,total=0,distance=0;
          const initial=m.moving;
          assert.equal(row.reduce((a,b)=>a+b),cars);
          if(start==='packed')assert.equal(initial,1);
          if(start==='even')assert.equal(initial,capacity);
          for(let tick=0;tick<=STEPS;tick++){
            const {next,tracked,moving,triples}=reference(row,probe);
            covered|=triples;
            assert.equal(m.tick,tick);
            assert.equal(m.history.length,tick+1);
            assert.equal(m.row,m.history[tick]);
            assert.deepEqual(m.row,row);
            assert.deepEqual(portable.row,row);
            assert.equal(m.trail[tick],probe);
            assert.equal(moving,m.moving);
            assert.equal(m.stopped,cars-moving);
            assert.equal(m.flow,moving/N);
            assert.equal(m.flows[tick],moving/N);
            assert.equal(m.speed,moving/cars);
            assert.equal(m.peak,capacity/N);
            if(moving===capacity&&first===null)first=tick;
            assert.equal(m.settled,first);
            if(first!==null){
              assert.equal(moving,capacity);
              for(let j=0;j<N;j++){
                if(cars>=50)assert.equal(next[j],row[(j+1)%N]);
                if(cars<=50)assert.equal(next[j],row[(j+N-1)%N]);
              }
            }
            if(tick===STEPS)break;
            total+=moving;
            if(tracked!==probe)distance++;
            row=next;
            probe=tracked;
            await m.step();
            await portable.step();
          }
          await m.step();
          assert.equal(m.tick,STEPS);
          assert.ok(first!==null&&first<=capacity-1);
          if(start==='packed')assert.equal(first,capacity-1);
          csv.push([N,cars,start,start==='random'?seed:'',STEPS,initial,m.moving,m.stopped,
            m.flow.toFixed(2),m.speed.toFixed(8),first,total,distance,STEPS-first,
            cars>50?'-1':cars<50?'1':'either'].join(','));
        }
      }
    }
    assert.equal(covered,255);
    const text=csv.join('\n')+'\n';
    if(backend==='wasm')expected=text;
    else assert.equal(text,expected);
    console.log('Ghost jams',backend,'matched the portable network and independent car moves for',
      csv.length-1,'runs of',STEPS,'updates.');
  }finally{
    m.dispose();
    portable.dispose();
    assert.equal(rt.residentBytes(),0);
    rt.dispose();
  }
}
if(process.argv.includes('--record'))writeFileSync(file,expected);
assert.equal(expected,readFileSync(file,'utf8').replaceAll('\r\n','\n'));
