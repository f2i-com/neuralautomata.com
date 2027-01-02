/* Signed subword features. Surface words survive even if the prior grammar encoded them as x. */
(function(root){
'use strict';
function features(text,width){
 const x=new Int16Array(width);
 for(const term of text.split(' ')){
  const word='^'+term+'$';
  const add=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.codePointAt(0),16777619)>>>0;
    x[h%width]+=h&0x80000000?1:-1};
  add('='+term);
  for(const n of [2,3,4])for(let i=0;i+n<=word.length;i++)add(word.slice(i,i+n));
 }
 return x.map(v=>Math.sign(v));
}
function predict(text,model=ScopeWeights){
 const w=model.weights,x=features(text,model.width),idx=[];
 x.forEach((v,i)=>{if(v)idx.push(i)});
 const hidden=Array.from(w['0.bias'],(v,j)=>{
  for(const i of idx)v+=x[i]*w['0.weight'][j*x.length+i];
  return Math.tanh(v);
 });
 const logits=Array.from(w['2.bias'],(v,j)=>{
  for(let i=0;i<hidden.length;i++)v+=hidden[i]*w['2.weight'][j*hidden.length+i];return v;
 });
 function classify(values,labels){
  const m=Math.max(...values);
  return {label:labels[values.indexOf(m)],score:1/values.reduce((s,v)=>s+Math.exp(v-m),0)};
 }
 const scope=classify(logits.slice(0,-2),model.labels),direction=classify(logits.slice(-2),['forward','reverse']);
 return {input:text,status:scope.label,score:scope.score,direction:direction.label,directionScore:direction.score,logits};
}
root.Scope24={predict,features};
})(globalThis);
