'use strict';
if(!self.Discourse25 && typeof importScripts==='function')
 importScripts('reader.js','saved.js','weights.js','order.js','motion-weights.js','motion.js','semantic-weights.js','semantic.js','walk.js','replies.js','event-weights.js','events.js','lessons.js','scope-weights.js','scope.js','attribution.js','speech-weights.js','discourse.js');

function createDispatch(options={}){
 const glossary=Lessons24.create();
 let doc,neural,state={},ready;
 const model={query:()=>({})};
 async function dispatch(m){
  if(m.type==='init'){
   const bytes=[RouteWeights,MotionWeights,MeaningWeights,EventWeights,ScopeWeights,SpeechWeights].reduce((n,g)=>n+Object.values(g.weights).reduce((s,w)=>s+w.length*4,0),0);
   return ready={type:'ready',model:'Language NCA 2.5',precision:'FP32',backend:'JavaScript CPU',bytes};
  }
  if(!ready)throw Error('Initialise the reader first.');
  if(m.type==='lesson'){
   const r=glossary.run(m);if(r.changed){doc=null;state={};neural=null}return r;
  }
  if(m.type==='clear'){doc=null;neural=null;state={};return {type:'document',doc:null}}
  if(m.type==='read'){
   doc=null;state={};neural=null;
   if(!m.text?.trim())throw Error('Enter a passage first.');
   const next=Reader20.read(m.text,{id:m.docId,revision:m.revision});
   Discourse25.apply(Semantic22.apply(next),{...options,lessons:glossary.active()});
   neural={rows:[],spans:[],admitted:Reading21.index(next).map(f=>f.id)};
   next.neural=neural;doc=next;
   return {type:'document',doc};
  }
  if(!doc)throw Error('Read a passage first.');
  if(m.type==='ask'){
   if((m.reader&&m.reader!=='graph')||m.mode==='decoder')throw Error('Choose the graph reader.');
   const answer=Discourse25.answer(doc,state,m.question,model,neural,m);
   state.reader='graph';
   answer.version='reading-2.5';
   answer.draft=answer.raw;
   return {type:'answer',answer,state};
  }
  if(m.type==='approve'){
   if(!Array.isArray(m.selected)||m.selected.some(id=>!doc.reviewable.includes(id)))throw Error('Select only verified, asserted facts.');
   return {type:'saved',...await Saved20.apply(doc,m)};
  }
  throw Error('Unknown request');
 }
 return dispatch;
}
if(typeof module!=='undefined'&&module.exports)module.exports={createDispatch};
else{
 const dispatch=createDispatch();let chain=Promise.resolve();
 self.onmessage=({data:m})=>{
  chain=chain.then(async()=>{
   try{postMessage({id:m.id,...await dispatch(m)})}
   catch(e){postMessage({id:m.id,type:'error',message:(m.type==='init'?'Model load failed. Check available memory. ':'')+e.message})}
  });
 };
}
