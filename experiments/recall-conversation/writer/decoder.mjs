// Native JS forward pass for a single-layer conditional GRU, in PyTorch's
// reset, update, new gate order. Only the field type and seed reach it.
import {config as c,weights as W} from './weights.mjs';

const H=c.hidden, D=c.embedding;
const table=W['table.weight'];
const wx=W['gru.weight_ih_l0'], wh=W['gru.weight_hh_l0'];
const bx=W['gru.bias_ih_l0'], bh=W['gru.bias_hh_l0'];
const out=W['out.weight'], bias=W['out.bias'];
const sigmoid=x=>1/(1+Math.exp(-x));

export function sample(kind,seed=1){
  const slot=c.kinds.indexOf(kind);
  if(slot<0||!Number.isSafeInteger(seed))throw Error('Expected a known condition and integer seed.');
  let previous=slot+c.vocab.length;
  let point=((Math.imul(seed,2654435761)>>>0)+.5)/4294967296;
  const state=new Float64Array(H), h=new Float64Array(3*H), x=new Float64Array(3*H);
  const p=new Float64Array(c.vocab.length), tokens=[], scores=[];
  for(let step=0;step<c.limit;step++){
    const offset=previous*D;
    for(let i=0;i<3*H;i++){
      let a=bx[i], b=bh[i];
      for(let k=0;k<D;k++)a+=table[offset+k]*wx[i*D+k];
      for(let k=0;k<H;k++)b+=state[k]*wh[i*H+k];
      x[i]=a;h[i]=b;
    }
    for(let j=0;j<H;j++){
      const reset=sigmoid(x[j]+h[j]);
      const update=sigmoid(x[j+H]+h[j+H]);
      const candidate=Math.tanh(x[j+2*H]+reset*h[j+2*H]);
      state[j]=update*state[j]+(1-update)*candidate;
    }
    let maximum=-Infinity, sum=0;
    for(let k=0;k<p.length;k++){
      let score=bias[k];
      for(let j=0;j<H;j++)score+=out[k*H+j]*state[j];
      p[k]=score/c.temperature;
      maximum=Math.max(maximum,p[k]);
    }
    for(let k=0;k<p.length;k++)sum+=(p[k]=Math.exp(p[k]-maximum));
    // Pick a token from the whole vocabulary. Rescale the quantile within
    // its interval, then feed that token back into the next recurrent step.
    let index=0;
    while(index<p.length-1 && point>=p[index]/sum){point-=p[index]/sum;index++}
    const mass=p[index]/sum;
    point/=mass;
    previous=index;
    tokens.push(c.vocab[index]);scores.push(mass);
    if(c.vocab[index]==='<end>')break;
  }
  return {tokens,scores};
}
