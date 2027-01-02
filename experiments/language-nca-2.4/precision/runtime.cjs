'use strict';
globalThis.self=globalThis;
module.exports.start=async(options={})=>{
 for(const k of ['reader','saved','weights','order','motion-weights','motion','semantic-weights','semantic','walk','replies','event-weights','events','lessons','scope-weights','scope','attribution'])require((k==='attribution'?'./':'../viewer/')+k+'.js');
 const d=require('../viewer/worker.js').createDispatch(options);
 await d({type:'init'});
 return d;
};
