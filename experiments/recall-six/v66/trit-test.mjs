// Exercise the shipped binary on a known operator independently of training.
// The first feed-forward transform cycles through every valid packed byte at
// every group position. All attention and other residual branches are zero.
// No generated calibration weights are written to disk or bundled in SoftN.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';

const D=1280,F=4096,V=4096,N=14,G=128,B=26;
const binary=read(new URL('./recall.wasm',import.meta.url));
const k=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
const buf=k.memory.buffer,start=k.weights_ptr();
let off=start;
function take(Type,n){
  const values=new Type(buf,off,n);
  off+=values.byteLength;
  return values;
}
function scales(n){
  return take(Float32Array,n).fill(1);
}
function matrix(rows,width){
  const blocks=rows*width/G;
  const scale=scales(blocks);
  const trits=take(Uint8Array,blocks*B);
  // Digit 1 means zero. 11111 in base three is 121. The final group
  // contains only three trits, for which the zero code is 13.
  trits.fill(121);
  for(let j=B-1;j<trits.length;j+=B)trits[j]=13;
  return {scale,trits};
}
function identity(rows,width){
  const {trits}=matrix(rows,width);
  for(let r=0;r<Math.min(rows,width);r++){
    const base=(r*width/G+Math.floor(r/G))*B;
    trits[base+Math.floor((r%G)/5)]+=3**(r%G%5);
  }
}
const norm=v=>{
  const mean=Math.fround(v.reduce((s,x)=>s+x*x,0)/D+1e-5);
  const gain=Math.fround(1/Math.fround(Math.sqrt(mean)));
  return Float32Array.from(v,x=>x*gain);
};
const ids=[0,97,403,4095];
scales(V);
const embeddings=take(Int8Array,V*D);
const raw=ids.map((id,i)=>{
  const x=embeddings.subarray(id*D,(id+1)*D);
  // Absolute value 64 makes the input RMS exactly 64 after f32 rounding.
  let state=193+(i>>1);
  for(let j=0;j<D;j++){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    x[j]=((state>>>31)^(i%2))?64:-64;
  }
  return x;
});
const expected=raw.map(x=>Float32Array.from(x));
const seen=Array.from({length:D/G*B},()=>new Set());
for(let layer=0;layer<N;layer++){
  scales(D);
  matrix(3*D,D);
  matrix(D,D);
  scales(D);
  const expand=matrix(F,D);
  if(layer){matrix(D,F);continue}
  for(let row=0;row<D;row++){
    const dot=[0,0,0,0];
    for(let g=0;g<D/G;g++){
      // Vary the scale per group. Powers of two keep sums exact in float32.
      const j=row*D/G+g;
      const scale=expand.scale[j]=2**((g+row)%5-3);
      for(let b=0;b<B;b++){
        const n=b===B-1?3:5;
        // Every multiplier is coprime to 3, so each code occurs at least once.
        const code=(row*(3*b+1)+17*g+7*b)%(3**n);
        expand.trits[j*B+b]=code;
        seen[g*B+b].add(code);
        // Decode the balanced coefficients one by one in ordinary JS.
        for(let d=0;d<n;d++){
          const sign=Math.floor(code/(3**d))%3-1;
          for(let i=0;i<ids.length;i++)dot[i]+=raw[i][g*G+b*5+d]/64*sign*scale;
        }
      }
    }
    for(let i=0;i<ids.length;i++)expected[i][row]+=Math.max(0,dot[i]);
  }
  identity(D,F);
}
scales(D);
identity(V,D);
assert.equal(off-start,k.weights_len());
for(const [j,codes] of seen.entries())assert.equal(codes.size,j%B===B-1?27:243);
assert.equal(k.init(),1);
const tokens=new Uint32Array(buf,k.tokens_ptr(),256);
const check=(where,i)=>{
  assert(where>0);
  const scores=new Float32Array(buf,where,V);
  assert.deepEqual(scores.subarray(0,D),norm(expected[i]));
  assert(scores.subarray(D).every(v=>v===0));
};
for(const [i,id] of ids.entries()){
  k.reset();
  check(k.step(id,0,1),i);
  k.reset();
  tokens.set(ids.slice(i+1).concat(ids.slice(0,i+1)));
  check(k.prefill(4,1),i);
}
console.log(JSON.stringify({wasm:createHash('sha256').update(binary).digest('hex'),groups:D/G,
  fullByteCases:243,tailCases:27,scalarLogits:V*ids.length,simdLogits:V*ids.length,exact:true}));
