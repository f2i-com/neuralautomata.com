import assert from 'node:assert/strict';
import {damage,consolidate} from './repair.mjs';

const make=()=>Float32Array.from({length:80*48},(_,i)=>(i+1)/32);
const row=(cells,i)=>cells.subarray(i*48,i*48+48);
const blank=new Float32Array(48);
const indexes=mask=>Array.from(mask.keys()).filter(i=>mask[i]);

// Fixed masks produced by the corresponding integer shuffle in Python.
for(const [pattern,seed,expected] of [
  ['scatter',1,[11,19,22,23,30,41,48,53,60,65,70,73,75]],
  ['banks',1,[8,12,15,24,28,31,40,44,47,56,60,72,76]],
  ['scatter',-1,[0,4,11,12,13,25,29,32,39,41,49,76,78]],
  ['banks',0,[0,1,12,16,17,28,32,33,44,48,49,64,65]]
]){
  // 12.5 missing rounds up to 13. The last bank loses its first three rows.
  assert.deepEqual(indexes(damage(make(),15.625,seed,pattern)),expected);
}
const original=make();
for(const pattern of ['scatter','banks'])for(const seed of [0,1,42,0xffffffff]){
  let prior=new Uint8Array(80);
  for(let count=0;count<=80;count++){
    const cells=make(),mask=damage(cells,count*1.25,seed,pattern);
    assert.ok(mask instanceof Uint8Array);
    assert.equal(mask.length,80);
    assert.equal(indexes(mask).length,count);
    for(let i=0;i<80;i++){
      assert.ok(prior[i]<=mask[i]);
      assert.deepEqual(row(cells,i),mask[i]?blank:row(original,i));
    }
    prior=mask.slice();
    const result=consolidate(cells,mask);
    assert.equal(result.restored+result.remaining,count);
    assert.equal(result.remaining,indexes(mask).length);
    if(pattern==='banks')assert.equal(result.remaining,Math.floor(count/5)*5);
    assert.deepEqual(consolidate(cells,mask),{steps:0,restored:0,remaining:result.remaining});
  }
}

// Exhaust all 32 patterns of loss in one five-cell bank. Compare each
// channel to the nearest original survivor within range, preferring youth
// at equal distances. Different banks have distinct contents and masks.
for(let pattern=0;pattern<32;pattern++)for(const limit of [0,1,2,3,4,7]){
  const cells=make(),mask=new Uint8Array(80),expected=make(),missing=new Uint8Array(80);
  let restored=0,steps=0,remaining=0;
  for(let b=0;b<16;b++){
    const loss=(pattern+7*b)%32;
    const valid=[0,1,2,3,4].filter(r=>!(loss&(1<<r)));
    for(let r=0;r<5;r++){
      if(!(loss&(1<<r)))continue;
      const i=r*16+b;
      mask[i]=1;
      row(cells,i).fill(0);
      const donor=valid.slice().sort((a,b)=>Math.abs(a-r)-Math.abs(b-r)||a-b)[0];
      const distance=Math.abs(r-donor);
      if(donor===undefined||distance>limit){
        missing[i]=1;
        row(expected,i).fill(0);
        remaining++;
      }else{
        row(expected,i).set(row(original,donor*16+b));
        steps=Math.max(distance,steps);
        restored++;
      }
    }
  }
  assert.deepEqual(consolidate(cells,mask,limit),{steps,restored,remaining});
  assert.deepEqual(mask,missing);
  assert.deepEqual(cells,expected);
}

// A genuine all-zero survivor is still valid. No donor can jump to an
// adjacent bank, even if that bank is entirely empty.
const cells=new Float32Array(80*48),mask=new Uint8Array(80).fill(1);
mask[0]=0;
assert.deepEqual(consolidate(cells,mask,1),{steps:1,restored:1,remaining:78});
assert.deepEqual(consolidate(cells,mask),{steps:3,restored:3,remaining:75});
assert.deepEqual(indexes(mask.map(v=>1-v)),[0,16,32,48,64]);
assert.deepEqual(damage(make(),25),damage(make(),25,1,'scatter'));
for(const p of [-1,101,NaN])assert.throws(()=>damage(make(),p),RangeError);
assert.throws(()=>damage(make(),50,1,'other'),RangeError);
assert.throws(()=>damage(new Float32Array(80),25),TypeError);
assert.throws(()=>consolidate(make(),new Uint8Array(5)),TypeError);
assert.throws(()=>consolidate(make(),new Uint8Array(80),-1),RangeError);
console.log('Recall repair passed both shuffles, 0–80 missing cells, all 32 line masks, ties and round limits.');
