'use strict';
// Matched online multinomial learners. Model choices fixed in this file before evaluation.
const {D,labels,dot,make}=Continual;
const names=['once','uniform','confusing','rebuild'];
function train(model,{x,y}) {
 const z=labels.map((_,i)=>dot(model.W,x,D*i)),top=Math.max(...z);
 let d=0;
 for(let i=0;i<z.length;i++)d+=(z[i]=Math.exp(z[i]-top));
 for(let i=0;i<z.length;i++){
  const err=(+(i===y)-z[i]/d); // unit learning rate, no decay
  for(let j=0;j<D;j++)model.W[i*D+j]+=err*x[j];
 }
 model.n++;
}
function random(seed){
 let s=seed>>>0;
 return function(n){s=(Math.imul(s,1664525)+1013904223)>>>0;return Math.floor((s/4294967296)*n)};
}
function makeState(name,seed){
 const model={W:make().W,classes:labels.length,n:0};
 const buffer=[],sample=random(seed^0xcafef00d),cycle=random(seed^0xebea);
 let replay=0,updates=0,examples=0;
 function next(row,active,insert){
  if(name==='rebuild'){
   // Each operation rebuilds in first-teaching order with the current approved label.
   model.W.fill(0);model.n=0;
   for(const r of active)train(model,r);
   updates+=active.length;
   return;
  }
  train(model,row);updates++;
  if(name==='once')return;
  const peers=buffer.filter(r=>r!==row);
  if(name==='confusing'){
   // Mine near neighbours with incompatible labels, then fill open slots with similar peers.
   const scores=new Map(peers.map(r=>[r,dot(row.x,r.x)+3*+(r.y!==row.y)]));
   peers.sort((a,b)=>scores.get(b)-scores.get(a));
  }else{
   for(let i=peers.length-1;i>0;i--){const j=cycle(i+1);[peers[i],peers[j]]=[peers[j],peers[i]]}
  }
  for(const p of peers.slice(0,4)){train(model,p);replay++;updates++}
  if(insert){
   examples++;
   if(buffer.length<64)buffer.push(row);
   else{const j=sample(examples);if(j<64)buffer[j]=row}
  }
 }
 function snapshot(){
  return {model,buffer:buffer.map(r=>({id:r.id,y:r.y,x:r.x})),updates,replay,examples};
 }
 return {next,model,snapshot};
}
function runControls(ops,rows,seed,onEval){
 const methods=names.map(k=>[k,makeState(k,seed)]),active=[],ids=new Map();
 const initial={},duration={};
 for(const name of names){initial[name]=[];duration[name]={teach:[],revise:[],undo:[]}}
 for(const e of ops){
  if(e.op==='evaluate'){onEval(e,methods,active,initial);continue}
  let r=ids.get(e.id);
  if(e.op==='teach'){
   const y=labels.indexOf(e.action);
   r={id:e.id,x:rows[active.length].x,y,initial:y};
   ids.set(e.id,r);active.push(r);
  }else r.y=e.op==='undo'?r.initial:labels.indexOf(e.action);
  for(const [name,control] of methods){
   const t=performance.now();
   control.next(r,active,e.op==='teach');
   duration[name][e.op].push(performance.now()-t);
   if(e.op==='teach')initial[name].push(labels[Continual.rank(control.model,r.x).index]);
  }
 }
 return {initial,duration};
}
module.exports={names,runControls,makeState};
