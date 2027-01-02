'use strict';
// Isolated label-only update for multiclass ridge regression with a fixed feature map.
// The caller must provide the approved feature at its original weight and the current label.
const fs=require('node:fs'),v8=require('node:v8'),assert=require('node:assert/strict');
const {corpus}=require('./data.cjs');
require('../frozen/runtime.cjs');
const {encode,make,update,dot,D,labels}=Continual;
function replace(net,vector,oldLabel,newLabel){
 if(vector.length!==D||![oldLabel,newLabel].every(y=>Number.isInteger(y)&&y>=0&&y<net.classes)||!net.n)
  throw Error('Expected a valid approved row, old label and new label');
 if(oldLabel===newLabel)return;
 for(let d=0;d<D;d++){
  const amount=dot(net.P,vector,d*D);
  net.W[oldLabel*D+d]-=amount;
  net.W[newLabel*D+d]+=amount;
 }
}
function maxGap(a,b){
 assert.equal(a.length,b.length);
 let r=0;for(let i=0;i<a.length;i++)r=Math.max(r,Math.abs(a[i]-b[i]));
 return r;
}
function run(){
 const [kind,seed]=process.argv.slice(2);
 const {ops,rows,base}=corpus(kind,+seed);
 const trace=JSON.parse(fs.readFileSync(base+'.trace.json'));
 const records=new Map(),m=make(),checks=[],times=[],rebuild=[];
 let i=0;
 for(const e of ops){
  if(e.op==='teach'){
   const x=encode(e.phrase),y=labels.indexOf(e.action);
   update(m,x,y);
   records.set(e.id,{x,y,initial:y});
  }else if(e.op==='evaluate'){
   const snapshot=fs.readFileSync(base+'.'+e.at+'.'+e.phase+'.bin');
   const d=[...v8.deserialize(snapshot).values()][0],original=d.adaptive.social;
   const examples=Continual.samples(Continual.active(d.lessons));
   const t=performance.now();
   const fresh=make();
   for(const l of examples)update(fresh,l.x,l.y);
   const rebuildMs=performance.now()-t;
   assert.deepEqual(fresh,original);
   rebuild.push({n:e.at,ms:rebuildMs,phase:e.phase});
   const w=maxGap(m.W,original.W),p=maxGap(m.P,original.P);
   assert(w<1e-9&&p<1e-9);
   let probes=0,rawDifferences=0,gateDifferences=0;
   for(const field of ['phrase','alt','decoy']){
    const a=trace.stages[i].methods.frozen[field];
    for(let j=0;j<e.at;j++){
     const text=rows[j][field],g=Continual.gated(m,encode(text),text,examples);
     const code=label=>label?String(labels.indexOf(label)):'-';
     rawDifferences+=+(code(g.raw)!==a.raw[j]);gateDifferences+=+(code(g.primary)!==a.gated[j]);probes++;
    }
   }
   checks.push({n:e.at,phase:e.phase,probes,rawDifferences,gateDifferences,w,p});i++;
  }else{
   const r=records.get(e.id),next=e.op==='undo'?r.initial:labels.indexOf(e.action);
   const t=performance.now();
   replace(m,r.x,r.y,next);
   times.push({n:m.n,op:e.op,ms:performance.now()-t});r.y=next;
  }
 }
 assert.equal(checks.length,9);assert.equal(times.length,222);
 fs.writeFileSync(base+'.correction.json',JSON.stringify({checks,rebuild,times}));
 console.log(kind,seed,'checked',checks.reduce((t,c)=>t+c.probes,0),'probes');
}
if(require.main===module)run();
module.exports={replace};
