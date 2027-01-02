'use strict';
globalThis.self=globalThis;
module.exports.start=async(options={})=>{
 for(const k of ['reader','saved','weights','order','motion-weights','motion','semantic-weights','semantic','walk','replies','event-weights','events','lessons','scope-weights','scope','attribution','speech-weights','discourse'])require('./'+k+'.js');
 const d=require('./worker.js').createDispatch(options);
 await d({type:'init'});
 return d;
};
