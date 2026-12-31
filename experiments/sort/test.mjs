import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import './train.mjs';
import {sort,score,SIZES,STEPS} from './index.mjs';

const file=new URL('./measurements.csv',import.meta.url);
const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const header='size,start,seed,schedule,input,inversions_at_0,inversions_at_1,inversions_at_16,inversions_at_32,inversions_at_64,correct_positions_at_64,total_swaps,first_sorted';
for(const size of [8,...SIZES]){
  let errors=0;
  for(let a=1;a<=size;a++)for(let b=1;b<=size;b++){
    assert.equal(score(a,b,'centred')>0,a>b);
    const positive=score(a,b,'raw')>0;
    if(positive)assert.ok(a>b);
    if(positive!==(a>b))errors++;
  }
  assert.equal(errors,({8:0,16:6,32:39,64:185})[size]);
  console.log('Ranks 1 to',size,'centred misses 0, raw misses',errors,'of',size**2);
}

// No gather indices or neural routines. Compare disjoint pairs directly,
// using the raw neuron's decision boundary for the raw control.
function advance(row,mode,input,tick){
  let swaps=0;
  for(let i=mode==='fixed'?0:tick%2;i+1<row.length;i+=2){
    if(mode==='cut'&&i+1===row.length/2)continue;
    const a=row[i],b=row[i+1];
    if(input==='centred'?a>b:42*a+4>47*b){
      row[i]=b;
      row[i+1]=a;
      swaps++;
    }
  }
  return swaps;
}

let expected;
for(const backend of ['wasm','cpu-js']){
  const rt=await createRuntime({backend,wasmBytes});
  const m=await sort(rt),portable=await sort();
  const csv=[header],summary={};
  try{
    for(const opts of [{size:20},{seed:0},{mode:'invalid'},{start:'invalid'},{input:'invalid'}]){
      assert.throws(()=>m.reset(opts),RangeError);
    }
    const pending=m.step();
    m.reset({size:16});
    await pending;
    assert.equal(m.tick,0);
    assert.equal(m.row.length,16);

    for(const size of SIZES)for(const start of ['shuffle','reverse','near']){
      for(let seed=1;seed<=(start==='shuffle'?32:1);seed++){
        m.reset({size,start,seed});
        const first=m.row.slice(),ordered=Uint8Array.from({length:size},(_,i)=>i+1);
        assert.deepEqual(first.slice().sort(),ordered);
        if(start==='reverse')assert.deepEqual(first,ordered.slice().reverse());
        if(start==='near')assert.deepEqual(first,Uint8Array.of(...ordered.slice(1),1));
        let initial=0;
        for(let i=0;i<size;i++)for(let j=i+1;j<size;j++)if(first[i]>first[j])initial++;

        for(const mode of ['alternate','fixed','cut'])for(const input of ['centred','raw']){
          const opts={size,start,seed,mode,input},row=first.slice();
          m.reset(opts);
          portable.reset(opts);
          const samples=[];
          let moved=0,swaps=0,sorted=null;
          for(let t=0;t<=STEPS;t++){
            if(t){
              moved=advance(row,mode,input,t-1);
              swaps+=moved;
              await m.step();
              await portable.step();
            }
            let correct=0;
            for(let i=0;i<size;i++)if(row[i]===ordered[i])correct++;
            if(correct===size&&sorted===null)sorted=t;
            if([0,1,16,32,64].includes(t))samples.push(initial-swaps);
            for(const state of [m,portable]){
              assert.deepEqual(state.row,row);
              assert.equal(state.history.length,t+1);
              assert.equal(state.history[t],state.row);
              assert.equal(state.tick,t);
              assert.equal(state.moved,moved);
              assert.equal(state.swaps,swaps);
              assert.equal(state.initial,initial);
              assert.equal(state.inversions,initial-swaps);
              assert.equal(state.correct,correct);
              assert.equal(state.sorted,sorted);
            }
          }
          await m.step();
          assert.equal(m.tick,STEPS);
          assert.deepEqual(m.history[0],first);
          if(input==='centred'){
            const span=mode==='fixed'?2:mode==='cut'?size/2:size;
            for(let i=0;i<size;i+=span){
              assert.deepEqual(m.history[span].slice(i,i+span),first.slice(i,i+span).sort());
            }
            if(mode==='alternate'&&start!=='shuffle')assert.equal(sorted,start==='near'?size-1:size);
          }
          if(mode==='alternate'&&start==='shuffle'){
            const key=size+' '+input;
            summary[key]??={sorted:0,total:0,remaining:0};
            const s=summary[key];
            if(sorted!==null)s.sorted++;
            s.remaining+=m.inversions;
            s.total++;
          }
          csv.push([size,start,start==='shuffle'?seed:'',mode,input,...samples,m.correct,swaps,sorted].join(','));
        }
      }
    }
    const text=csv.join('\n')+'\n';
    if(backend==='wasm'){
      expected=text;
      console.table(summary);
    }else assert.equal(text,expected);
    console.log('Sorting waves',backend,'matched portable and reference for',csv.length-1,'runs of',STEPS,'steps.');
  }finally{
    m.dispose();
    portable.dispose();
    assert.equal(rt.residentBytes(),0);
    rt.dispose();
  }
}
if(process.argv.includes('--record'))writeFileSync(file,expected);
assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),expected);
