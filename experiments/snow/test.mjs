import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {snow,SIZE,STEPS,logit} from './index.mjs';
import './train.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const file=new URL('./measurements.csv',import.meta.url);
const header='rule,extra_seed,step,ice_cells,new_ice,exposed_sides,rotation_misses,rotation_match_fraction,changed_from_single_seed';
const rules={lace:[1],star:[1,3],solid:[1,2]};
let margin=Infinity;
for(const [name,labels] of Object.entries(rules)){
  for(let i=0;i<=6;i++){
    const score=logit(name,i);
    assert.equal(score>0,labels.includes(i));
    margin=Math.min(margin,Math.abs(score));
  }
}
assert.ok(margin>5.9);
console.log('Snow stars matched all 21 local decisions. Minimum absolute score',margin);

// Sparse reference on an unbounded hexagonal lattice. Each occupied site
// scatters a vote to its neighbours. No grid or neural layers are involved.
const key=(q,r)=>q+','+r;
const pos=label=>label.split(',').map(Number);
function nextIce(frozen,allowed){
  const votes=new Map();
  for(const label of frozen.keys()){
    const [q,r]=pos(label);
    for(let dq=-1;dq<=1;dq++)for(let dr=-1;dr<=1;dr++){
      if(Math.max(Math.abs(dq),Math.abs(dr),Math.abs(dq+dr))!==1)continue;
      const n=key(q+dq,r+dr);
      if(!frozen.has(n))votes.set(n,(votes.get(n)||0)+1);
    }
  }
  const add=[];
  for(const [site,count] of votes)if(allowed.includes(count))add.push(site);
  return add;
}

let expected;
for(const backend of ['wasm','cpu-js']){
  const rt=await createRuntime({backend,wasmBytes});
  const m=await snow(rt),guest=await snow();
  const csv=[header];
  try{
    assert.throws(()=>m.reset({rule:'wrong'}),RangeError);
    assert.throws(()=>m.reset({extra:'yes'}),TypeError);
    const stale=m.step();
    m.reset({extra:true});
    await stale;
    assert.equal(m.tick,0);
    assert.equal(m.count,2);
    for(const [name,labels] of Object.entries(rules)){
      const single=[];
      for(const extra of [false,true]){
        m.reset({rule:name,extra});
        guest.reset({rule:name,extra});
        const frozen=new Map([[key(0,0),0]]);
        if(extra)frozen.set(key(1,0),0);
        for(let step=0;step<=STEPS;step++){
          const add=step===0?[]:nextIce(frozen,labels);
          if(step){
            for(const label of add)frozen.set(label,step);
            await m.step();
            await guest.step();
          }
          assert.equal(m.tick,step);
          assert.equal(m.rule,name);
          assert.equal(m.added,add.length);
          assert.equal(m.count,frozen.size);
          const ice=new Uint8Array(SIZE*SIZE);
          const born=new Int16Array(SIZE*SIZE).fill(-1);
          let shared=0,match=0;
          for(const [label,arrival] of frozen){
            const [q,r]=pos(label);
            assert.ok(Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=step+Number(extra));
            const i=(SIZE*SIZE-1)/2+q+r*SIZE;
            ice[i]=1;
            born[i]=arrival;
            // Count each shared side just once. Rotate the other way to
            // check the size of the intersection independently.
            shared+=Number(frozen.has(key(q+1,r)))+Number(frozen.has(key(q,r+1)))
              +Number(frozen.has(key(q-1,r+1)));
            if(frozen.has(key(q+r,-q)))match++;
          }
          assert.deepEqual(m.cells,ice);
          assert.deepEqual(m.born,born);
          assert.deepEqual(guest.cells,ice);
          assert.deepEqual(guest.born,born);
          assert.equal(m.edges,6*frozen.size-2*shared);
          assert.equal(m.mismatch,frozen.size-match);
          assert.equal(m.symmetry,match/frozen.size);
          if(!extra){
            assert.equal(m.symmetry,1);
            single.push(ice);
            if(name==='solid'){
              assert.equal(m.count,1+3*step*(step+1));
              assert.equal(m.edges,6+12*step);
            }
          }
          let diff=0;
          for(let i=0;i<ice.length;i++)diff+=ice[i]^single[step][i];
          csv.push([name,Number(extra),step,m.count,m.added,m.edges,m.mismatch,
            m.symmetry.toFixed(8),diff].join(','));
        }
        await m.step();
        assert.equal(m.tick,STEPS);
        console.log(backend,csv.at(-1));
      }
    }
    const text=csv.join('\n')+'\n';
    if(backend==='wasm')expected=text;
    else assert.equal(text,expected);
    console.log('Snow stars',backend,csv.length-1,'frames matched the independent and portable rules.');
  }finally{
    m.dispose();
    guest.dispose();
    assert.equal(rt.residentBytes(),0);
    rt.dispose();
  }
}
if(process.argv.includes('--record'))writeFileSync(file,expected);
assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),expected);
