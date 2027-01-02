'use strict';
// Sparse multinomial logistic regression over words and ordered word pairs.
// Numeric values are masked so the score itself is unavailable to this head.
const classes=['current','hypothetical','negated','reported','other'];
const number=/\b(?:[0-9]+|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen)\b(?:\s*(?:\/|out of)\s*(?:[0-9]+|ten|twelve|fifteen)\b)?/gi;
function terms(s){
 const t=s.toLowerCase().replace(number,' NUM ').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').match(/[a-z']+|NUM|["?]/g)||[];
 t.unshift('^');t.push('$');
 return ['bias',...t,...t.slice(1).map((w,i)=>t[i]+' '+w)];
}
function score(weights,input){
 const z=classes.map(()=>0);
 for(const w of input){
  const a=weights['v:'+w];if(a)for(let j=0;j<z.length;j++)z[j]+=a[j];
 }
 const m=Math.max(...z),p=z.map(v=>Math.exp(v-m)),sum=p.reduce((a,b)=>a+b);
 return p.map(v=>v/sum);
}
function predict(model,text){
 const p=score(model.weights,terms(text));
 return {label:classes[p.indexOf(Math.max(...p))],p:p[0],current:p[0]>=model.threshold};
}
function train(rows,validation,seed){
 let state=seed;
 const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const weights=Object.create(null),data=rows.map(({text,target})=>[terms(text),classes.indexOf(target)]);
 for(let epoch=0;epoch<12;epoch++){
  for(let i=data.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[data[i],data[j]]=[data[j],data[i]]}
  for(const [x,y] of data){
   const p=score(weights,x),lr=.09/(1+.14*epoch);
   for(const w of x){
    const a=weights['v:'+w]??=classes.map(()=>0);
    for(let j=0;j<classes.length;j++)a[j]+=lr*((j===y?1:0)-p[j]-.0005*a[j]);
   }
  }
 }
 for(const a of Object.values(weights))for(let j=0;j<a.length;j++)a[j]=+a[j].toFixed(7);
 let best=-Infinity,threshold;
 const curve=[];
 for(const t of [.2,.35,.5,.65,.8,.9,.95,.99]){
  let tp=0,fp=0;
  for(const row of validation)if(predict({weights,threshold:t},row.text).current)row.target==='current'?tp++:fp++;
  const utility=tp-4*fp;
  curve.push({t,tp,fp,utility});
  if(utility>=best){best=utility;threshold=t}
 }
 return {weights,threshold,curve,seed};
}
module.exports={train,predict,number};
