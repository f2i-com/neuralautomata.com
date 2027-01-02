// One worker owns the store, controller, personal policy and scoped reader.
(function(root){
'use strict';
// The approved ledger is a separate exact-text safeguard. It never changes
// the neural score, and cannot supply a claim, question or memory write.
function protect(lessons,message,adapter){
 if(!lessons.length||/[?？“”"]/.test(message))return adapter;
 const normalize=t=>t.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ').replace(/[!.]+$/,'');
 const request=normalize(message),id=Continual.key(message);
 const hit=lessons.findLast(l=>Continual.key(l.phrase)===id);
 if(!hit||normalize(hit.phrase)!==request||hit.primary===adapter.primary)return adapter;
 return {...adapter,weightChoice:adapter.primary,recovered:true,primary:hit.primary,sourceId:hit.id};
}
function respond(s,m){
 if(typeof m.message!=='string'||!m.message.trim()||m.message.length>16000)throw Error('Use a message of 1 to 16,000 characters.');
 return ChatGuard.apply(s,m,(visible,input)=>{
  if(ChatComposer.isLesson(input.message)&&!input.imported&&(!input.role||input.role==='user'))
   return {primary:'teach',text:'Review the project response in Memory before I use it.',questionCount:0,evidence:[],suggestBehavior:true,
    plan:{primary:'teach',policy:'rules',writer:'template',selectedBy:'review',evidence:[]}};
  const project=ChatComposer.reply(visible,input);
  if(project)return project;
  const args=input.writer==='decoder'?{...input,writer:'template'}:input;
  const initial=initialReply(visible,args),answer=ChatConversation.route(visible,args,initial);
  if(initial.plan.adapter&&!answer.plan.adapter)answer.plan.adapter={...initial.plan.adapter,used:false};
  return answer;
 });
}
function initialReply(s,m){
 const {message,policy='rules',writer='template'}=m;
 if(typeof message!=='string'||!message.trim()||message.length>16000)throw Error('Use a message of 1 to 16,000 characters.');
 if(!['rules','context','last','grid','local'].includes(policy))throw Error('Unknown policy.');
 const read=policy==='last'?null:ChatLearning.read(message,s.memories);
 if(read)return read;
 const raw=ChatLearning.learn(s.lessons,message,s.adaptive);
 const wording=ChatContrast.filter(s.lessons,message,raw);
 const match=m.semantic===true?ChatMeaning.select(s.lessons,message,wording,s.encode):wording;
 const adapter=protect(s.lessons,message,match);
 if(policy!=='last'){
  const {proposals,suggestions}=ChatLearning.parse(message,s.adaptive,s.patterns);
  const facts=proposals.filter(f=>f.subject!=='user');
  if(suggestions.length||facts.length){
   const text=suggestions.length?'I’ve put a possible lesson in Memory for you to review.':'I found a possible fact. Review it in Memory before I save it.';
   return {primary:'teach',text,questionCount:0,values:[],evidence:[],memoryProposals:proposals,lessonSuggestions:suggestions,
    plan:{primary:'teach',policy,selectedBy:facts.some(f=>f.patternId)?'taught relationship':'review',writer:'template',evidence:[]}};
  }
 }
 const base=policy==='rules'?null:ChatPolicy.predict(policy,s.history,message);
 if(base)delete base.logits;
 const suggestion=adapter.primary?adapter:base;
 const answer=ChatController.reply({history:s.history,message,profile:s.profile,memories:s.memories,
  policy:adapter.primary?'personal':policy,writer:writer==='learned'?'template':writer,suggestion,turnId:m.turnId});
 const used=!!adapter.primary&&answer.plan.selectedBy==='suggestion';
 Object.assign(answer.plan,{policy,adapter:{...adapter,used},suggestion:base});
 if(used)answer.plan.selectedBy=adapter.recovered?'approved phrase':adapter.meaning?adapter.method:adapter.method==='wording'?'matched wording':'personal lesson';
 return writer==='learned'?ChatWriter.render(answer,s.profile):answer;
}
async function create(options={}){
 const store=await ChatStore.create(options),libraries=new Map(),pending=new Map();
 function books(m){
  const key=JSON.stringify([m.owner??'local',m.workspace??'default',!!m.temporary]);
  if(!libraries.has(key)){
   const opts={name:'LanguageNCA-ChatBooks-29-'+key};
   if(m.temporary||options.indexedDB===null)opts.indexedDB=null;
   libraries.set(key,options.bookFactory?options.bookFactory(opts):
    BookSession.create(async()=>{const d=createDispatch();await d({type:'init'});return d},opts));
  }
  return libraries.get(key);
 }
 async function check(m,a){
  const app=await books(m),b=await app.store.get(a.bookId,a.revision);
  if(!b||b.revision!==a.revision||!Number.isInteger(a.limit)||a.limit<1||a.limit>b.committed)
   throw Error('Choose a saved book and a valid chapter.');
  return app;
 }
 const vectors=ChatMeaning.memo();let priorScope='';
 async function dispatch(m){
  const scope=JSON.stringify([m.owner||'local',m.workspace||'default',!!m.temporary]);
  if(scope!==priorScope||!['ask','compareMeaning','load','cancel'].includes(m.type))vectors.clear();
  priorScope=scope;
  if(m.type==='compareMeaning'){
   const data=await store.dispatch({...m,type:'load'});
   if(data.attachment||data.revision!==m.revision)throw Error('Reload this chat before comparing.');
   const l=m.id?data.lessons.find(x=>x.id===m.id&&x.active):ChatLearning.validate(m.preview);
   if(!l||typeof m.text!=='string'||!m.text.trim()||m.text.length>240)throw Error('Choose an active lesson and a short message.');
   return ChatMeaning.decide(l,m.text,vectors.encode);
  }
  if(m.type==='cancel'){
   pending.get(m.cancelId)?.abort();return {cancelled:true};
  }
  if(m.type==='lesson')return store.dispatch({...m,lesson:ChatLearning.validate(m.lesson)});

  if(m.type==='importBook'||m.type==='previewBook'||m.type==='listBooks')return (await books(m)).dispatch({type:m.type,text:m.text,title:m.title,chapters:m.chapters});
  if(m.type==='attach'&&m.attachment)await check(m,m.attachment);
  if(m.type==='openEvidence'){
   const {attachment:a}=await store.dispatch({...m,type:'load'});
   if(!a||a.bookId!==m.bookId||a.revision!==m.revision)throw Error('Select the same book edition.');
   const app=await check(m,a),part=await app.dispatch({...m,...a});
   if(part.chapter>a.limit)throw Error('That excerpt is outside the selected chapters.');
   return part;
  }
  if(m.type==='erase'){
   const result=await store.dispatch(m),app=await books(m);
   for(const b of (await app.dispatch({type:'listBooks'})).books)
    await app.dispatch({type:'deleteBook',bookId:b.bookId,revision:b.revision});
   return result;
  }
  if(m.type==='append'||m.type==='propose')throw Error('Use a reviewed input path.');
  if(m.type!=='ask')return store.dispatch(m);
  if((m.role!==undefined&&m.role!=='user')||m.stale||m.imported||m.forgotten||m.attachment||m.suppressed||
    (m.sequence!==undefined&&!Number.isSafeInteger(m.sequence)))throw Error('Only new user messages can enter this chat.');
  const job=new AbortController(),signal=job.signal;
  pending.set(m.requestId,job);
  let book;
  try{
   const s=await store.dispatch({...m,type:'load',signal},true),a=s.attachment;
   if(m.sequence!==undefined&&s.gate?.sequence>=m.sequence){
    if(m.turnId&&s.history.some(t=>t.id===m.turnId&&t.role==='user'&&t.text===m.message&&!t.forgotten&&!t.imported))
     return store.dispatch({...m,type:'append',sessionId:s.sessionId,signal});
    throw Error('This message arrived out of order.');
   }
   let answer;
   if(a){
    book=await check(m,a);
    const result=await book.dispatch({type:'askBook',...a,question:m.message,session:s.sessionId});
    const {text,action,evidence,claims,values,reason}=result;
    const primary=action==='ANSWER'?'answer':action==='CLARIFY'?'clarify':'abstain';
    answer={primary,text,values,questionCount:+(primary==='clarify'),evidence:[],memoryProposals:[],
     plan:{primary,policy:'book',selectedBy:reason,writer:'template',book:{...a,evidence,claims,action}}};
   }else{
    if(!m.turnId)m={...m,turnId:crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')};
    if(m.semantic===true)s.encode=vectors.encode;
    answer=respond(s,m);
   }
   // Give cancellation a turn even after a synchronous neural or reader pass.
   await new Promise(resolve=>setTimeout(resolve,0));
   return await store.dispatch({...m,type:'append',revision:m.revision??s.revision,sessionId:s.sessionId,answer,signal});
  }catch(e){book?.query.clear();throw e}
  finally{pending.delete(m.requestId)}
 }
 return {dispatch,close(){vectors.clear();store.close();for(const lib of libraries.values())lib.then(a=>a.store.close());libraries.clear()}};
}
root.ChatApp={create,respond,protect,initialReply};
if(typeof module==='undefined'){
 const app=create();
 root.onmessage=async({data:m})=>{
  try{const result=await (await app).dispatch(m);root.postMessage({requestId:m.requestId,result})}
  catch(e){root.postMessage({requestId:m.requestId,error:e.message})}
 };
}
})(globalThis);
