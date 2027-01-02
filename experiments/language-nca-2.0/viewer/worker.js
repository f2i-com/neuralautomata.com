'use strict';
if(!self.present20){if(typeof importScripts==='function')importScripts('presentation.js');else require('./presentation.js')}
if(!self.ReadingNet)importScripts('net.js','reader.js','logic.js','saved.js');
let model,doc,neural,state={};
async function asset(name){
 if(self.resources20){
  const s=self.resources20[name];
  if(!s)throw Error('Missing offline file '+name);
  const arr=Uint8Array.from(atob(s),c=>c.charCodeAt(0));delete self.resources20[name];return arr.buffer;
 }
 const r=await fetch(name);if(!r.ok)throw Error('Unable to load '+name);return r.arrayBuffer();
}
async function dispatch(m){
 if(m.type==='init'){
  if(!model){
   postMessage({id:m.id,type:'progress',message:'Loading local weights…'});
   const [bytes,code]=await Promise.all([asset('model.bin'),asset('kernels.wasm')]);
   model=await ReadingNet.load(bytes,code);
  }
  return {type:'ready',model:'Language NCA 2.0 · '+model.cfg.size.toUpperCase(),precision:model.cfg.precision.toUpperCase(),backend:'WebAssembly CPU',bytes:model.bytes};
 }
 if(m.type==='clear'){doc=null;neural=null;state={};return {type:'document',doc:null}}
 if(m.type==='read'){
  doc=null;state={};neural=null;
  if(!m.text?.trim())throw Error('Enter a passage first.');
  const next=Reader20.read(m.text,{id:m.docId,revision:m.revision});
  neural=Logic20.encodeDoc(model,next);
  next.neural=neural;doc=next;
  return {type:'document',doc};
 }
 if(!doc)throw Error('Read a passage first.');
 if(m.type==='ask'){
   const answer=present20(Logic20.decide(doc,state,m.question,model,neural,m),m.mode);
   return {type:'answer',answer,state};
 }
 if(m.type==='approve')return {type:'saved',...await Saved20.apply(doc,m)};
 throw Error('Unknown request');
}
let chain=Promise.resolve();
self.onmessage=({data:m})=>{
 chain=chain.then(async()=>{
  try{postMessage({id:m.id,...await dispatch(m)})}
  catch(e){postMessage({id:m.id,type:'error',message:(m.type==='init'?'Model load failed. Check available memory. ':'')+e.message})}
 });
};
