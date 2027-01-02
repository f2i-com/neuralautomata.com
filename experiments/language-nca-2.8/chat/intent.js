(function(root){
'use strict';
function input(text){
 const x=new Float32Array(1536);
 x.set(Continual.encode(text));
 const words=Continual.key(text).split(' ');
 for(let j=0;j<words.length;j++){
  for(const s of [words[j],...(j?[words[j-1]+' '+words[j]]:[])]){
   let h=2166136261;
   for(let k=0;k<s.length;k++)h=Math.imul(h^s.charCodeAt(k),16777619);
   x[512+(h&1023)]=h<0?-.32:.32;
  }
 }
 return x;
}
function predict(t){
 const x=input(t),[a,b,c,d]=IntentWeights.weights;
 function affine(v,w,bias){
  const y=bias.slice();let j=0;
  for(let i=0;i<y.length;i++)for(let k=0;k<v.length;k++)y[i]+=v[k]*w[j++];
  return y;
 }
 const logits=affine(affine(x,a,b).map(Math.tanh),c,d);
 const top=Math.max(...logits),label=IntentWeights.labels[logits.indexOf(top)];
 return {label,score:1/logits.reduce((s,z)=>s+Math.exp(z-top),0),logits};
}
root.ChatIntent={predict};
if(typeof module!=='undefined'&&require.main===module&&process.argv.includes('--encode')){
 require('./vectors.js');require('./continual.js');
 const fs=require('node:fs'),turns=require('../runs/train-intent.json'),file=fs.openSync('../runs/turns.bin','w');
 for(const t of turns)fs.writeSync(file,Buffer.from(input(t).buffer));fs.closeSync(file);
}
})(globalThis);
