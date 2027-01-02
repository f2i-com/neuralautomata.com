'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
require('../frozen/runtime.cjs');require('../chat/context-weights.js');require('../chat/context.js');require('../chat/pair.js');
const {load}=require('./embed.cjs');
function pairs(name){
 const data=require('./'+name+'.json'),model=load(name),out=[];
 let i=0;
 for(const r of data){
  if(name==='source'&&i++%10>=2)continue;
  const lesson=r.lesson||r.lessons[0];
  const probes=name==='source'?{near:r.probes.near,far:r.probes.distant,opposite:r.probes.contrast,related:r.probes.reversal,unrelated:r.probes.unrelated}:{near:r.near,far:r.far,opposite:r.opposite,related:r.related};
  if(name!=='source'){
   const j=data.indexOf(r);
   for(const k of [3,7])probes['other'+k]=data[(j+k)%data.length].lesson;
  }
  for(const [kind,text] of Object.entries(probes)){
   const f=ChatPair.features(lesson,text,model.get(lesson),model.get(text));
   assert.ok(f.every(Number.isFinite));
   out.push({kind,y:+['near','far'].includes(kind),veto:ChatPair.guard(lesson,text),f:f.map(x=>+x.toFixed(6))});
  }
 }
 return out;
}
const data={train:[...pairs('train'),...pairs('social')],old:pairs('source'),validation:pairs('validation')};
console.log('Training pairs, earlier pairs, validation',Object.values(data).map(d=>d.length));
fs.writeFileSync(__dirname+'/pairs.json',JSON.stringify(data)+'\n');
