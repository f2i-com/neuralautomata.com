/* Native JS replay of the fitted bidirectional GRU. Input is a grammar-token sequence. */
(function(root){
'use strict';
function tagger({vocab,width:d,weights},limit){
const w=Object.fromEntries(Object.entries(weights).map(([k,v])=>[k,new Float32Array(v)]));
function affine(x,A,b){
 const z=Float64Array.from(b);
 for(let j=0;j<z.length;j++){
   let v=b[j];
   for(let k=0;k<x.length;k++)v+=x[k]*A[j*x.length+k];
   z[j]=v;
 }
 return z;
}
const sig=x=>1/(1+Math.exp(-x));
function scan(xs,back){
 const suffix=back?'_reverse':'',get=k=>w['rnn.'+k+'_l0'+suffix];
 const out=[];
 let h=new Float64Array(d);
 for(let i=0;i<xs.length;i++){
   const j=back?xs.length-i-1:i;
   const x=affine(xs[j],get('weight_ih'),get('bias_ih'));
   const u=affine(h,get('weight_hh'),get('bias_hh'));
   const next=new Float64Array(d);
   for(let k=0;k<d;k++){
     const r=sig(x[k]+u[k]),z=sig(x[d+k]+u[d+k]);
     next[k]=(1-z)*Math.tanh(x[2*d+k]+r*u[2*d+k])+z*h[k];
   }
   h=next;out[j]=next;
 }
 return out;
}
function logits(tokens){
 if(tokens.length>limit)throw Error('Question too deep');
 const xs=Array.from({length:limit},(_,j)=>{
  const id=vocab.indexOf(tokens[j]||'_');
  if(id<0)throw Error('Unknown structure '+tokens[j]);
  return w['emb.weight'].subarray(16*id,16*(id+1));
 });
 const l=scan(xs,false),r=scan(xs,true);
 return tokens.map((t,j)=>Array.from(affine([...l[j],...r[j]],w['out.weight'],w['out.bias'])));
}
return logits;
}
root.Tagger21=tagger;
const logits=tagger(root.RouteWeights,32);
// Constrained decoding uses each observed verb once and each depth once.
function decode(tokens,verbs){
 if(!verbs.length||verbs.length>4||tokens.length>32)return null;
 const all=logits(tokens),rows=verbs.map(v=>all[v.at]);
 let best=-Infinity,second=-Infinity,tags=null;
 function search(i,order,score){
  if(i===rows.length){
   if(score>best){second=best;best=score;tags=order}
   else if(score>second)second=score;
   return;
  }
  for(let j=0;j<2*rows.length;j++){
   if(!order.some(t=>(t>>1)===(j>>1)))search(i+1,[...order,j],score+rows[i][j]);
  }
 }
 search(0,[],0);
 const steps=tags.map((t,i)=>({relation:verbs[i].relation,inverse:!!(t&1),rank:t>>1,
  phrase:verbs[i].phrase,score:1/rows[i].reduce((s,z)=>s+Math.exp(z-rows[i][t]),0)})).sort((a,b)=>a.rank-b.rank);
 return {tokens,steps,margin:best-second};
}
root.Order21={logits,decode};
})(globalThis);
