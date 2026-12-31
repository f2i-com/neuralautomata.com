import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {vote,SIDE,SIZE,STEPS} from './index.mjs';
import {five,three} from './weights.mjs';
import './train.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const file=new URL('./measurements.csv',import.meta.url);
const forms=['square','band','cut','scatter'];
const snapshots=[0,1,18,35,64];
const header='shape,side,initial_errors,seed,first_clear_five,first_clear_three,'+
  snapshots.map(t=>'five_errors_at_'+t+',three_errors_at_'+t).join(',')+
  ',five_last_changes,three_last_changes';

// Enumerate the entire input spaces. The unequal fifth weight must not
// change the decision on *any* of the binary neighbourhoods.
for(const [net,width] of [[five,5],[three,3]]){
  assert.equal(net.w.length,width);
  for(let k=0;k<2**width;k++){
    const bits=k.toString(2).padStart(width,'0').split('').map(Number);
    const z=net.w.reduce((t,w,i)=>t+w*bits[i],net.bias);
    const ordered=bits.slice().sort();
    assert.equal(Number(z>0),ordered[width>>1]);
    assert.ok(Math.abs(z)>=1);
  }
}

// Independent wraparound simulator. Count votes without neural weights.
// Record which local inputs were encountered by the end-to-end runs.
const seen=new Uint8Array(32);
function oracle(a,northEast){
  const out=new Uint8Array(SIZE);
  let errors=0,changed=0;
  for(let y=0;y<SIDE;y++){
    const up=((y+SIDE-1)%SIDE)*SIDE,down=((y+1)%SIDE)*SIDE;
    for(let x=0;x<SIDE;x++){
      const j=SIDE*y+x;
      const c=a[j],n=a[up+x],e=a[SIDE*y+(x+1)%SIDE];
      const s=a[down+x],w=a[SIDE*y+(x+SIDE-1)%SIDE];
      const bit=northEast?Number(c+n+e>=2):Number(c+n+e+s+w>=3);
      seen[c*16+n*8+e*4+s*2+w]=1;
      out[j]=bit;
      errors+=bit;
      changed+=Number(bit!==c);
    }
  }
  return {cells:out,errors,changed};
}

function checkStart(m,shape,side){
  const initial=side*side;
  assert.equal(m.initial,initial);
  assert.equal(m.start.length,SIZE);
  assert.equal(m.start.reduce((a,b)=>a+b),initial);
  if(shape==='scatter')return;
  const length=shape==='square'?side:SIDE;
  const height=initial/length;
  const firstRow=Math.floor((SIDE-height)/2);
  for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
    const col=x-SIDE/2;
    const row=y-firstRow;
    const body=row>=0&&row<height&&col>=-length/2&&col<length/2;
    const cap=row===-1&&col>=-height&&col<0;
    assert.equal(m.start[y*SIDE+x],Number(shape==='cut'?(body&&col!==0)||cap:body));
  }
}

let expected;
for(const backend of ['wasm','cpu-js']){
  const rt=await createRuntime({backend,wasmBytes});
  const m=await vote(rt),portable=await vote();
  const csv=[header];
  let rounds=0;
  seen.fill(0);
  try{
    for(const opts of [{shape:'other'},{side:13},{seed:-1},{seed:0},{seed:1.2}]){
      assert.throws(()=>m.reset(opts),RangeError);
    }
    const pending=m.step();
    m.reset({shape:'band',side:12});
    await pending;
    assert.equal(m.tick,0);
    assert.equal(m.three.errors,144);

    for(const side of [12,18,24]){
      let solved=[0,0];
      for(const shape of forms){
        const rows=new Set();
        const repeats=shape==='scatter'?32:1;
        for(let seed=1;seed<=repeats;seed++){
          const opts={side,shape,seed};
          m.reset(opts);portable.reset(opts);
          checkStart(m,shape,side);
          const start=m.start.slice();
          rows.add(start.join(''));
          const initial={cells:start,errors:side*side,changed:0};
          let a=initial,b=initial;
          let clearA=null,clearB=null;
          const counts=[];
          for(let t=0;t<=STEPS;t++){
            if(a.errors===0&&clearA===null)clearA=t;
            if(b.errors===0&&clearB===null)clearB=t;
            for(const sim of [m,portable]){
              assert.equal(sim.tick,t);
              for(const [arm,want,clear] of [[sim.five,a,clearA],[sim.three,b,clearB]]){
                assert.deepEqual(arm.cells,want.cells);
                assert.equal(arm.errors,want.errors);
                assert.equal(arm.changed,want.changed);
                assert.equal(arm.cleared,clear);
              }
            }
            if(shape!=='scatter')assert.deepEqual(a.cells,start);
            if(shape==='band')assert.deepEqual(b.cells,start);
            if(snapshots.includes(t))counts.push(a.errors,b.errors);
            if(t===STEPS)break;
            a=oracle(a.cells,false);b=oracle(b.cells,true);
            await m.step();await portable.step();rounds++;
          }
          if(shape==='scatter'){
            solved[0]+=Number(a.errors===0);
            solved[1]+=Number(b.errors===0);
          }else if(shape==='square'){
            assert.equal(clearB,2*side-1);
          }else if(shape==='cut'){
            assert.equal(clearB,SIDE-1+side*side/SIDE);
          }
          assert.deepEqual(m.start,start);
          await m.step();
          assert.equal(m.tick,STEPS);
          csv.push([shape,side,side*side,shape==='scatter'?seed:'',clearA,clearB,
            ...counts,a.changed,b.changed].join(','));
        }
        assert.equal(rows.size,repeats);
      }
      console.log('Local vote',backend,side*side,'scattered errors, exact recoveries / 32:',...solved);
    }
    assert.ok(seen.every(bit=>bit));
    const text=csv.join('\n')+'\n';
    if(backend==='wasm')expected=text;
    else assert.equal(text,expected);
    console.log('Local vote',backend,rounds,'paired updates matched portable and reference.');
  }finally{
    m.dispose();portable.dispose();
    assert.equal(rt.residentBytes(),0);
    rt.dispose();
  }
}
if(process.argv.includes('--record'))writeFileSync(file,expected);
assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),expected);
