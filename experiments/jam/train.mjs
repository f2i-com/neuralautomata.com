// Fit one local update on all eight binary triples. The numerical
// convention for an elementary rule puts input 000 at bit zero.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const width=4;
let seed=184;
function weights(n) {
  return Array.from({length:n},()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/2147483648-1;
  });
}
const w=weights(3*width),b=weights(width),v=weights(width);
let bias=0;
for(let epoch=0;epoch<1200;epoch++){
  const dw=w.map(()=>0),db=b.map(()=>0),dv=v.map(()=>0);
  let dbias=0;
  for(let i=0;i<8;i++){
    const x=[i>>2,(i>>1)&1,i&1];
    const y=(184>>i)&1;
    const h=b.map((z,j)=>Math.tanh(z+x[0]*w[j]+x[1]*w[j+width]+x[2]*w[j+2*width]));
    const score=h.reduce((sum,a,j)=>sum+a*v[j],bias);
    const grad=1/(1+Math.exp(-score))-y;
    dbias+=grad;
    for(let j=0;j<width;j++){
      dv[j]+=grad*h[j];
      const d=grad*v[j]*(1-h[j]*h[j]);
      db[j]+=d;
      for(let k=0;k<3;k++)dw[k*width+j]+=d*x[k];
    }
  }
  const rate=.5/8;
  for(let i=0;i<w.length;i++)w[i]-=rate*dw[i];
  for(let j=0;j<width;j++){
    b[j]-=rate*db[j];
    v[j]-=rate*dv[j];
  }
  bias-=rate*dbias;
}
const file=new URL('./weights.mjs',import.meta.url);
const out='// Generated with train.mjs\nexport const net='+JSON.stringify(
  {w,b,v,bias},(_,n)=>typeof n==='number'?Number(n.toFixed(6)):n,2
)+';\n';
if(process.argv.includes('--record'))writeFileSync(file,out);
assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),out);
console.log('Ghost jams reproduced the 21 trained parameters.');
