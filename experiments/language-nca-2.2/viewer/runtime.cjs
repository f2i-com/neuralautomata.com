'use strict';
const fs=require('node:fs'),path=require('node:path');
globalThis.self=globalThis;
if(!globalThis.postMessage)globalThis.postMessage=()=>{};
module.exports.start=async({model,mini=false,...features}={})=>{
 if(!mini)require('./net.js');
 for(const k of ['reader','logic','saved','weights','order','motion-weights','motion','semantic-weights','semantic','walk','replies'])require('./'+k+'.js');
 const {createDispatch}=require('./worker.js');
 const d=createDispatch({mini,...features});
 const resources=mini?{}:Object.fromEntries(['model.bin','kernels.wasm'].map(k=>[k,fs.readFileSync(k==='model.bin'&&model?model:path.join(__dirname,k))]));
 await d({type:'init',resources});
 return d;
};
