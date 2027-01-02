'use strict';
if(!self.Reading21 && typeof importScripts==='function')
 importScripts('net.js','reader.js','logic.js','saved.js','weights.js','order.js','motion-weights.js','motion.js','semantic-weights.js','semantic.js','walk.js','replies.js');

function validatedDraft(doc,a,net){
 // A learned action/relation frame can only copy from the answer record.
 const frame=net.caption(a.action,a.relation||'');
 const draft=Logic20.draft(a,frame);
 const failure=!draft?'empty_draft':frame.action!==a.action?'action_changed':
   frame.relation!==(a.relation||'')?'relation_changed':
   a.action==='CLARIFY'&&a.reason==='conflicting_evidence'?'conflict_needs_explanation':
   a.action==='ANSWER'&&(a.inverse||a.plan?.place)?'inverse_role':
   a.action==='ANSWER'&&(a.values?.length>1||a.path?.length>1)?'incomplete_path':
   a.action==='ANSWER'&&(!a.subject||!draft.includes(a.subject)||!draft.includes(a.value))?'copy_failed':
   a.action==='ANSWER'&&a.path?.at(-1)?.relation!==a.relation?'different_relation':
   a.action==='ANSWER'&&a.relation==='location'&&a.template.includes('stayed')?'tense_changed':
   a.action==='ANSWER'&&a.relation==='owns'&&/^[a-z]/u.test(a.value)?'article_required':'';
 a.frame=frame;a.draft=draft;a.raw=draft;a.fallback=failure;
 a.validated=failure?a.template:draft;a.text=a.validated;
}
function createDispatch({mini=!!self.mini22,noVerifier=false,verifier=null}={}){
 let model,doc,neural,state={},ready;
 async function asset(name,resources){
  if(resources){
   const s=resources[name];
   if(!s)throw Error('Missing offline file '+name);
   delete resources[name];
   if(ArrayBuffer.isView(s))return s.buffer.slice(s.byteOffset,s.byteOffset+s.byteLength);
   const raw=atob(s),arr=new Uint8Array(raw.length);
   for(let i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);
   return arr.buffer;
  }
  const r=await fetch(name);if(!r.ok)throw Error('Unable to load '+name);return r.arrayBuffer();
 }
 async function dispatch(m){
  if(m.type==='init'){
   if(!ready){
    postMessage({id:m.id,type:'progress',message:'Loading local weights…'});
    if(mini){
     model={query:()=>({})};
     const bytes=[RouteWeights,MotionWeights,MeaningWeights].reduce((n,g)=>n+Object.values(g.weights).reduce((s,w)=>s+w.length*4,0),0);
     ready={type:'ready',model:'Language NCA 2.2 Mini',precision:'FP32',backend:'JavaScript CPU',bytes};
    }else{
     const source=self.resources20||m.resources;
     const [bytes,code]=await Promise.all([asset('model.bin',source),asset('kernels.wasm',source)]);
     model=await ReadingNet.load(bytes,code);
     ready={type:'ready',model:'Language NCA 2.2 · '+model.cfg.size.toUpperCase(),precision:model.cfg.precision.toUpperCase(),backend:'WebAssembly CPU',bytes:model.bytes};
    }
   }
   return ready;
  }
  if(!ready)throw Error('Initialise the reader first.');
  if(m.type==='clear'){doc=null;neural=null;state={};return {type:'document',doc:null}}
  if(m.type==='read'){
   doc=null;state={};neural=null;
   if(!m.text?.trim())throw Error('Enter a passage first.');
   const next=Reader20.read(m.text,{id:m.docId,revision:m.revision});
   (verifier||Semantic22).apply(next,{noVerifier});
   neural=mini?{rows:[],spans:[],admitted:Reading21.index(next).map(f=>f.id)}:Logic20.encodeDoc(model,next);
   next.neural=neural;doc=next;
   return {type:'document',doc};
  }
  if(!doc)throw Error('Read a passage first.');
  if(m.type==='ask'){
   const reader=m.reader||'graph',mode=m.mode||'conversation';
   if(!['graph','plain','grid','hybrid','passage'].includes(reader)||![0,1,2,4,8].includes(m.ticks??4))throw Error('Unknown reader or tick count');
   if(mini&&(reader!=='graph'||mode==='decoder'))throw Error('This comparison needs the full reader.');
   if(state.reader&&state.reader!==reader)state={};
   let answer;
   if(reader==='graph'){
    answer=Reading21.answer(doc,state,m.question,model,neural,m);
   }else{
    // Shared active index. The legacy baselines have their own one-step and query policies.
    const opts={reader,ticks:m.ticks??4,mode:'template'};
    const eligible=Reading21.index(doc).map(f=>f.id);
    answer=Logic20.decide(doc,state,m.question,model,{...neural,admitted:eligible},opts);
    answer.values=answer.action==='ANSWER'?[answer.value]:[];
    answer.paths=answer.path.length?[answer.path]:[];
    answer.preserved=answer.evidence.filter(id=>!neural.admitted.includes(id));
    Replies21.render(doc,answer,mode);
   }
   state.reader=reader;
   answer.version='reading-2.2';
   if(mode==='decoder')validatedDraft(doc,answer,model);
   else answer.draft=answer.raw;
   return {type:'answer',answer,state};
  }
  if(m.type==='approve'){
   if(!Array.isArray(m.selected)||m.selected.some(id=>!doc.verification.some(r=>r.id===id&&r.decision==='keep')||
       !Reading21.index(doc).some(f=>f.id===id&&f.status==='asserted')))throw Error('Select only supported, current facts.');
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
