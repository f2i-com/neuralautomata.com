import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRuntime} from '../../zipp/src/runtime.mjs';
import {copy,logit,stampFor} from './index.mjs';
import './train.mjs';

const wasmBytes=readFileSync(new URL('../../zipp/wasm/kernels.wasm',import.meta.url));
const path=new URL('./measurements.csv',import.meta.url);
const header='design,neighbours,step,stamp_pixels,lit_pixels,matching_windows,wrong_pixels,exact';
const margins=Array.from({length:9},(_,i)=>logit(i)*(i%2?1:-1));
assert.ok(Math.min(...margins)>5.7);
console.log('Stamp echo matched all nine training labels. Minimum signed score',Math.min(...margins));

// Independent reference. Each lit cell toggles its neighbours. The
// scatter runs on a larger array, so unexpected edge leaks are visible.
const W=89,M=44;
function scatter(field,n){
  const next=new Uint8Array(W*W);
  for(let i=0;i<field.length;i++){
    if(!field[i])continue;
    next[i-1]^=1;next[i+1]^=1;next[i-W]^=1;next[i+W]^=1;
    if(n===8){
      next[i-W-1]^=1;next[i+W-1]^=1;next[i-W+1]^=1;next[i+W+1]^=1;
    }
  }
  return next;
}
function positions(n,t){
  const list=[];
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
    if((!x&&!y)||(n===4&&x&&y))continue;
    list.push([40+x*t,40+y*t]);
  }
  return list;
}
function picture(stamp,sites){
  const a=new Uint8Array(81*81);
  for(const [x,y] of sites){
    for(let k=0;k<49;k++)if(stamp[k])a[x-3+k%7+81*(y-3+Math.floor(k/7))]=1;
  }
  return a;
}
const total=a=>a.reduce((x,y)=>x+y,0);
function check(m,stamp,neighbours,t,ref){
  assert.equal(m.size,81);
  assert.equal(m.tick,t);
  assert.equal(m.ink,total(stamp));
  assert.equal(m.count,total(ref));
  assert.deepEqual(m.cells,ref);
  assert.deepEqual(m.stamp,stamp);
  const score=t>=7&&total(stamp)>0;
  assert.equal(m.ready,score);
  if(!score){
    assert.deepEqual(m.targets,[]);
    assert.equal(m.copies,null);
    assert.equal(m.difference,null);
    assert.equal(m.exact,false);
    return;
  }
  const centres=positions(neighbours,t);
  const expected=picture(stamp,centres);
  const mismatches=[];
  for(let i=0;i<expected.length;i++)if(expected[i]!==ref[i])mismatches.push(i);
  const targets=centres.map(([x,y])=>({x,y,
    match:!mismatches.some(i=>Math.abs(i%81-x)<=3&&Math.abs(Math.floor(i/81)-y)<=3)}));
  assert.deepEqual([...m.targets].sort((a,b)=>a.y-b.y||a.x-b.x),targets);
  assert.equal(m.copies,targets.filter(a=>a.match).length);
  assert.equal(m.difference,mismatches.length);
  assert.equal(m.exact,mismatches.length===0);
  if([8,16,32].includes(t)){
    assert.ok(m.exact);
    assert.equal(m.count,m.ink*neighbours);
  }
}

let csv;
for(const backend of ['wasm','cpu-js']){
  const rt=await createRuntime({backend,wasmBytes});
  const m=await copy(rt),guest=await copy();
  const lines=[header];
  try{
    assert.throws(()=>m.reset({neighbours:6}),RangeError);
    assert.throws(()=>m.reset({design:'missing'}),RangeError);
    assert.throws(()=>m.reset({stamp:[0,1]}),RangeError);
    assert.throws(()=>m.reset({stamp:Array(49).fill(2)}),RangeError);
    const pending=m.step();
    m.reset({neighbours:'4'});
    await pending;
    assert.equal(m.tick,0);
    assert.equal(m.neighbours,4);
    const slant=Uint8Array.from({length:49},(_,i)=>Number(i%8===0||i===1));
    const examples=[{design:'heart'},{design:'boat'},{design:'rocket'},
      {stamp:slant},{stamp:new Uint8Array(49)},{stamp:Array(49).fill(1)}];
    for(const opts of examples)for(const n of [4,8]){
      const stamp=opts.stamp?Uint8Array.from(opts.stamp):stampFor(opts.design);
      const input={...opts,neighbours:n};
      m.reset(input);
      guest.reset(input);
      let field=new Uint8Array(W*W);
      for(let i=0;i<49;i++)field[(M-3+Math.floor(i/7))*W+M-3+i%7]=stamp[i];
      for(let t=0;t<=32;t++){
        if(t){
          field=scatter(field,n);
          await m.step();await guest.step();
        }
        const ref=new Uint8Array(81*81);
        for(let y=0;y<81;y++)ref.set(field.subarray((y+4)*W+4,(y+4)*W+85),81*y);
        assert.equal(total(ref),total(field));
        for(const arm of [m,guest])check(arm,stamp,n,t,ref);
        if(opts.design)lines.push([opts.design,n,t,m.ink,m.count,m.copies??'',m.difference??'',m.ready?Number(m.exact):''].join(','));
      }
      await m.step();
      assert.equal(m.tick,32);
    }
    const text=lines.join('\n')+'\n';
    if(backend==='wasm')csv=text;
    else assert.equal(text,csv);
    console.log('Stamp echo',backend,'396 frames matched portable and independent simulation.');
  }finally{
    m.dispose();
    guest.dispose();
    assert.equal(rt.residentBytes(),0);
    rt.dispose();
  }
}

// Verify each possible source pixel in isolation. Together with the nine
// exact local decisions, additivity covers arbitrary combinations of pixels.
const m=await copy();
for(const n of [4,8])for(let i=0;i<49;i++){
  const stamp=new Uint8Array(49);
  stamp[i]=1;
  m.reset({neighbours:n,stamp});
  stamp.fill(0);
  assert.equal(m.stamp[i],1);
  for(let t=1;t<=32;t++){
    await m.step();
    if([8,16,32].includes(t)){
      assert.equal(m.count,n);
      assert.deepEqual(m.cells,picture(m.stamp,positions(n,t)));
    }
  }
}
m.dispose();
console.log('All 49 individual source pixels replicated at 8, 16 and 32 steps under both neighbourhoods.');
if(process.argv.includes('--record'))writeFileSync(path,csv);
assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),csv);
