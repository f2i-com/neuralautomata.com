'use strict';
// Main 2.4 reader. The original evaluation worker in viewer/ remains reproducible.
globalThis.self=globalThis;
module.exports.start=async(options={})=>{
 for(const k of ['reader','saved','weights','order','motion-weights','motion','semantic-weights','semantic','walk','replies','event-weights','events','lessons','scope-weights','scope','attribution']){
  require((['events','attribution'].includes(k)?'./reader/':'./viewer/')+k+'.js');
 }
 const d=require('./viewer/worker.js').createDispatch(options);
 await d({type:'init'});
 return d;
};
