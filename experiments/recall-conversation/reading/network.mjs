// Portable bidirectional encoder. It produces a seven-way field decision and
// an outside / subject / value prediction for each token in one forward pass.
import {config,weights as w} from './weights.mjs';
const {width:D,length:T,heads,depth}=config;
const H=D/heads;
const ids=new Map(config.vocab.map((word,i)=>[word,i]));
const layer=prefix=>({a:w[prefix+'.weight'],b:w[prefix+'.bias']});
const blocks=Array.from({length:depth},(_,i)=>{
  const f=k=>layer('blocks.'+i+'.'+k);
  return {a:f('a'),q:f('qkv'),m:f('mix'),b:f('b'),ff:f('ff'),out:f('out')};
});
const norm=layer('norm'),field=layer('field'),role=layer('role');
function linear(x,{a,b},relu=false){
  const y=Array(b.length);
  for(let i=0,p=0;i<b.length;i++){
    let v=b[i];
    for(let j=0;j<x.length;j++)v+=x[j]*a[p++];
    y[i]=relu&&v<0?0:v;
  }
  return y;
}
function normalized(x,{a,b}){
  let m=0,v=0;
  for(const value of x)m+=value;
  m/=D;
  for(const value of x)v+=(value-m)**2;
  const scale=1/Math.sqrt(v/D+1e-5);
  return x.map((value,j)=>(value-m)*scale*a[j]+b[j]);
}
function attention(row,all){
  const out=Array(D).fill(0),scores=Array(T);
  for(let j=0;j<D;j+=H){
    let peak=-Infinity;
    for(let i=0;i<T;i++){
      let sum=0;
      for(let d=j;d<j+H;d++)sum+=row[d]*all[i][D+d];
      scores[i]=sum/Math.sqrt(H);
      peak=Math.max(peak,scores[i]);
    }
    let total=0;
    for(let i=0;i<T;i++)total+=(scores[i]=Math.exp(scores[i]-peak));
    for(let i=0;i<T;i++){
      const p=scores[i]/total;
      for(let d=j;d<j+H;d++)out[d]+=p*all[i][2*D+d];
    }
  }
  return out;
}
function classify(scores){
  const peak=Math.max(...scores);
  let mass=0;
  for(const z of scores)mass+=Math.exp(z-peak);
  return {id:scores.indexOf(peak),p:1/mass};
}
export function infer(tokens){
  if(!tokens.length||tokens.length>=T||!tokens.every(word=>ids.has(word)))return null;
  const x=Array.from({length:T},(_,i)=>{
    const ix=i===0?1:i<=tokens.length?ids.get(tokens[i-1]):0;
    return Array.from({length:D},(_,j)=>w['embedding.weight'][ix*D+j]+w.pos[i*D+j]);
  });
  // Training uses all 16 positions, including the padded tail. Each
  // attention layer reads the previous layer's complete representation.
  for(const b of blocks){
    const q=x.map(row=>linear(normalized(row,b.a),b.q));
    for(let i=0;i<T;i++){
      const z=linear(attention(q[i],q),b.m);
      for(let j=0;j<D;j++)x[i][j]+=z[j];
      const y=linear(linear(normalized(x[i],b.b),b.ff,true),b.out);
      for(let j=0;j<D;j++)x[i][j]+=y[j];
    }
  }
  const label=classify(linear(normalized(x[0],norm),field));
  const roles=tokens.map((_,i)=>classify(linear(normalized(x[i+1],norm),role)));
  return {label,roles,confidence:Math.min(label.p,...roles.map(t=>t.p))};
}
