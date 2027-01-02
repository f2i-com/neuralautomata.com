/* Local chat persistence. One compare-and-swap per owner and workspace.
   The memory adapter uses the same commit boundary as IndexedDB. */
(function(root){
'use strict';
const fail=(code,message)=>{throw Object.assign(new Error(message),{code})};
const stale=()=>fail('STALE_REVISION','This profile changed in another session. Reload before saving.');
const copy=x=>structuredClone(x);
const check=(ok,msg='Invalid chat data.')=>{if(!ok)fail('INVALID_DATA',msg)};
const byteLength=s=>new TextEncoder().encode(s).byteLength;
const safeString=(s,max=128)=>typeof s==='string'&&s.length<=max&&!!s.trim()&&!/[\x00-\x1f\x7f]/.test(s);
const identifier=x=>safeString(x)&&!/[/\\]|^(\.|\.\.|__proto__|prototype|constructor)$/.test(x);
function validateId(x){check(identifier(x),'Invalid record identifier.');return x}
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
function shape(obj,fields){
 check(record(obj)&&Object.keys(obj).every(k=>fields.includes(k)),'Unexpected fields in the imported data.');
}
const now=()=>new Date().toISOString();
const guard=signal=>{if(signal?.aborted)fail('CANCELLED','No changes were saved.')};
function memoryBackend(records){
 return {
  persistent:false,
  async read(key){return copy(records.get(key))},
  async put(key,generation,value,signal){
   guard(signal);
   if((records.get(key)?.generation??0)!==generation)stale();
   const next=copy(value);
   guard(signal);
   records.set(key,next);
  },
  close(){}
 };
}
function connect(factory,name){
 return new Promise((resolve,reject)=>{
  const request=factory.open(name,1);
  let blocked=false;
  request.onupgradeneeded=()=>request.result.createObjectStore('accounts');
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>{blocked=true;reject(Error('Chat storage is busy.'))};
  request.onsuccess=()=>{if(blocked)request.result.close();else resolve(request.result)};
 });
}
function idbBackend(db){
 db.onversionchange=()=>db.close();
 function run(key,write,generation,value,signal){
  guard(signal);
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('accounts',write?'readwrite':'readonly');
   const objectStore=tx.objectStore('accounts');
   let result,error;
   const abort=()=>{try{tx.abort()}catch{/* Transaction has settled. */}};
   signal?.addEventListener('abort',abort,{once:true});
   const done=()=>signal?.removeEventListener('abort',abort);
   tx.onabort=()=>{
    done();
    reject(error||tx.error||Object.assign(Error('No changes were saved.'),{code:'CANCELLED'}));
   };
   tx.oncomplete=()=>{done();resolve(result)};
   const req=objectStore.get(key);
   req.onsuccess=()=>{
    try{
     guard(signal);
     if(!write){result=req.result;return}
     if((req.result?.generation??0)!==generation)stale();
     objectStore.put(value,key);
    }catch(e){error=e;abort()}
   };
  });
 }
 return {
  persistent:true,read:key=>run(key,false),
  put:(key,generation,value,signal)=>run(key,true,generation,value,signal),
  close:()=>db.close()
 };
}
async function backendFor(options){
 let backend;
 try{
  const factory='indexedDB' in options?options.indexedDB:root.indexedDB;
  if(factory&&!options.temporary&&!options.memory){
   backend=idbBackend(await connect(factory,options.name||'LanguageNCA-Chat-29'));
   await backend.read('');
   return backend;
  }
 }catch{backend?.close()}
 return memoryBackend(options.memory||new Map());
}
const uid=()=>root.crypto.randomUUID?.()||Array.from(root.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
const maxBundle=8*1024*1024;
const clean=(s,max=256)=>{check(safeString(s,max),'Use plain text with no control characters.');return s.trim()};
const message=s=>{check(typeof s==='string'&&s.trim()&&s.length<=65536&&!s.includes('\0'),'Invalid turn text.');return s};
const same=(a,b)=>a.normalize('NFC').toLowerCase()===b.normalize('NFC').toLowerCase();
const relation=(a,b)=>same(a.subject,b.subject)&&same(a.relation,b.relation);
const Profiles=()=>root.ChatProfiles;
const makeSession=(id=uid())=>({id:validateId(id),title:'New chat',createdAt:now(),history:[],attachment:null,gate:null,proposal:null});
function initial(owner,workspace,generation=0){
 const session=makeSession();
 return {schemaVersion:4,owner,workspace,generation,profiles:copy(Profiles().presets),previousProfile:null,
  profileId:Profiles().presets[0].id,sessions:[session],sessionId:session.id,
  memories:[],pending:[],lessons:[],suggestions:[],patterns:[],adaptive:Continual.empty(),removed:[]};
}
function validateAccount(data,owner,workspace){
 try{
  check(record(data)&&data.schemaVersion===4&&data.owner===owner&&data.workspace===workspace);
  check(Number.isSafeInteger(data.generation)&&data.generation>=0);
  for(const k of ['profiles','sessions','lessons','pending','memories','removed'])check(Array.isArray(data[k]));
  const seen=rows=>{
   const ids=new Set(rows.map(r=>validateId(r.id)));
   check(ids.size===rows.length);
   return ids;
  };
  const sessions=seen(data.sessions);
  check(sessions.has(data.sessionId)&&seen(data.profiles).has(data.profileId));
  for(const profile of data.profiles)Profiles().validate(profile);
  const turns=new Set();
  for(const s of data.sessions){
   check(Array.isArray(s.history)&&safeString(s.title,128));
   attachment(s.attachment);
   if(s.gate){
    check(Array.isArray(s.gate.rules)&&Number.isSafeInteger(s.gate.clock));
    for(const r of s.gate.rules){
     check(r.owner===owner&&r.workspace===workspace&&r.sessionId===s.id&&identifier(r.source));
     check(s.history.some(t=>t.id===r.source&&t.role==='user'&&!t.imported&&!t.attachment));
     check(safeString(r.follow,180)&&r.follow.endsWith('?')&&Number.isSafeInteger(r.revision));
    }
   }
   for(const t of s.history){
    check(t.sessionId===s.id&&identifier(t.id)&&!turns.has(t.id)&&['assistant','user','tool'].includes(t.role));
    check(t.owner===owner&&t.workspace===workspace);
    message(t.text);turns.add(t.id);
    if(t.attachment)attachment(t.attachment);
   }
  }
  const records=[...data.pending,...data.memories];
  seen(records);
  for(const f of records){
   check(f.owner===owner&&f.workspace===workspace&&sessions.has(f.sessionId));
   claim(f);
  }
  for(const f of data.pending)check(f.status==='pending');
  for(const f of data.memories)check(['current','superseded','retracted'].includes(f.status));
  seen(data.lessons);seen(data.patterns);seen(data.suggestions);
  Continual.verify(data);
  for(const p of data.patterns)root.ChatLearning?.pattern(p);
  for(const p of data.suggestions){check(sessions.has(p.sessionId));root.ChatLearning?.validate(p)}
  for(const l of data.lessons){
   if(l.meanings){check(Array.isArray(l.meanings)&&l.meanings.length<=6);seen(l.meanings);for(const p of l.meanings){clean(p.text,240);check(typeof p.same==='boolean')}}
   clean(l.phrase,2048);clean(l.primary);root.ChatLearning?.validate(l)}
 }catch{
  fail('CORRUPT','The saved chat is incomplete or invalid. No changes were made.');
 }
}
function attachment(a){
 if(a===null)return null;
 validateId(a?.bookId);
 check(Number.isInteger(a.revision)&&a.revision>0&&Number.isInteger(a.limit)&&a.limit>0,'Check the book revision and chapter.');
 return {bookId:a.bookId,revision:a.revision,limit:a.limit,title:clean(a.title||'Book',512)};
}
function visible(t,s){
 if(!t.attachment)return !s.attachment;
 return s.attachment&&t.attachment.bookId===s.attachment.bookId&&t.attachment.revision===s.attachment.revision&&t.attachment.limit<=s.attachment.limit;
}
function selected(data,id=data.sessionId){
 const s=data.sessions.find(s=>s.id===id);
 if(!s)fail('SESSION_NOT_FOUND','That chat isn’t available for this user.');
 return s;
}
function snapshot(data,s,persistent,internal){
 const a=Continual.state(data);
 const result=copy({
  owner:data.owner,workspace:data.workspace,persistent,profile:data.profiles.find(p=>p.id===data.profileId),profiles:data.profiles,
  sessions:data.sessions.map(t=>({id:t.id,title:t.title})),sessionId:s.id,history:s.history.filter(t=>visible(t,s)),
  memories:data.memories,pending:data.pending.filter(f=>f.sessionId===s.id&&!s.attachment),lessons:data.lessons.map(l=>({...l,active:a.social.includes(l.id)})),
  suggestions:s.attachment?[]:data.suggestions.filter(p=>p.sessionId===s.id),
  patterns:data.patterns.map(p=>({...p,active:a.language.includes(p.id)})),learning:data.adaptive.stats,
  gate:s.attachment||!s.gate?null:{...s.gate,rules:s.gate.rules.map(r=>({...r,description:ChatGuard.describe(r),latestLabel:r.latest?ChatGuard.display(r.latest.value):null}))},behavior:s.attachment||!data.behavior?null:{...data.behavior,feedback:data.behavior.examples.map(e=>e.key)},behaviorProposal:s.attachment?null:s.proposal,
  attachment:s.attachment,revision:data.generation,canUndoProfile:!!data.previousProfile
 });
 if(internal)result.adaptive=data.adaptive;
 return result;
}
function claim(f){
 check(record(f),'Invalid fact.');
 return {subject:clean(f.subject||'user',120),relation:clean(f.relation,128),value:clean(f.value,2048)};
}
function pending(data,s,proposal,source){
 if(s.attachment)fail('BOOK_SCOPE','Personal memories cannot be proposed from a book conversation.');
 const fact=claim(proposal);
 const match=f=>relation(f,fact)&&same(f.value,fact.value);
 const reviewed=data.memories.find(f=>f.status==='current'&&match(f));
 if(reviewed)return reviewed;
 const draft=data.pending.find(f=>f.sessionId===s.id&&match(f));
 if(draft)return draft;
 const id=source.id||uid();
 if(data.removed.includes(id))fail('FORGOTTEN','A deleted record cannot be restored from this import.');
 data.pending.push({...fact,id,owner:data.owner,workspace:data.workspace,sessionId:s.id,turnId:source.turnId||null,
  sourceText:source.sourceText||'',origin:source.origin,patternId:proposal.patternId||null,createdAt:now(),status:'pending',revision:data.generation+1});
 return data.pending.at(-1);
}
function approve(data,f,value,correction=false){
 const when=now(),revision=data.generation+1;
 // Once reviewed, retrieve this claim via its versioned record only.
 // Otherwise an old source text could silently reverse a later correction.
 for(const t of selected(data,f.sessionId).history){
  if(t.id===f.turnId||t.proposed?.some(r=>r.id===f.id))t.suppressed=true;
 }
 const before=data.memories.find(r=>r.status==='current'&&relation(f,r));
 const next={...f,id:correction?uid():f.id,value:clean(value??f.value,2048),status:'current',
  approvedAt:when,createdAt:correction?when:f.createdAt,supersedes:before?.id||null,revision};
 if(before){
  before.status='superseded';before.closedAt=when;before.supersededBy=next.id;
 }
 data.memories.push(next);
}
function eraseFacts(data,records,removeSource,wholeFamily=false){
 if(!records.length)return;
 const ids=new Set(records.map(r=>r.id)),turns=new Set(records.map(r=>r.turnId).filter(Boolean));
 // A fact can have repeated source turns even when its review card was deduplicated.
 for(const s of data.sessions)for(const t of s.history){
  if(t.proposed?.some(p=>ids.has(p.id)||wholeFamily&&relation(records[0],p)))turns.add(t.id);
 }
 data.removed=[...new Set([...data.removed,...ids])];
 data.pending=data.pending.filter(r=>!ids.has(r.id)&&!turns.has(r.turnId));
 data.memories=data.memories.filter(r=>!ids.has(r.id));
 for(const s of data.sessions){
  for(const r of s.history){
   if(r.sourceTurnId&&turns.has(r.sourceTurnId)||[r.evidence,r.plan?.evidence,r.plan?.referents,r.plan?.claims?.map(c=>c.source)].some(group=>
      Array.isArray(group)&&group.some(e=>e&&(ids.has(e.memoryId)||turns.has(e.turnId)||ids.has(e)||turns.has(e)))))turns.add(r.id);
  }
  for(const r of s.history)if(turns.has(r.id)){
   r.forgotten=true;
   delete r.proposed;delete r.plan;delete r.evidence;delete r.values;delete r.memoryProposals;
  }
  if(removeSource)s.history=s.history.filter(r=>!turns.has(r.id));
  if(!s.history.length||s.history[0].forgotten||removeSource)s.title=titleFrom(s.history.find(t=>t.role==='user'&&!t.forgotten&&!t.attachment)?.text||'');
 }
}
function publicTurn(t){
 return {id:t.id,role:t.role,text:t.text,at:t.at};
}
function publicMemory(m){
 return {id:m.id,subject:m.subject,relation:m.relation,value:m.value};
}
function exportData(data,s,m){
 const kind=m.kind||'profile';
 if(kind==='profile')return {data:JSON.stringify(Profiles().validate(data.profiles.find(p=>p.id===(m.profileId||data.profileId))),null,2)};
 const {owner,workspace}=data;
 check(['history','memories'].includes(kind),'Choose a profile, memories or a chat.');
 const result={schemaVersion:2,kind,owner,workspace};
 if(kind==='history'){
  check(!s.attachment,'Detach the book to export a personal chat.');
  result.sessionId=s.id;result.title=s.title;
  result.records=s.history.filter(t=>visible(t,s)).map(publicTurn);
 }else{
  check(!m.ids||Array.isArray(m.ids),'Select memory IDs to export.');
  result.records=data.memories.filter(f=>f.status==='current'&&(!m.ids||m.ids.includes(f.id))).map(publicMemory);
 }
 const text=JSON.stringify(result,null,2);
 check(byteLength(text)<=maxBundle,'The export is too large. Select fewer records.');
 return {data:text};
}
function parseBundle(raw){
 check(typeof raw==='string'&&byteLength(raw)<=maxBundle,'Choose a JSON file up to 8 MiB.');
 let b=Profiles().strictJSON(raw);
 check(record(b),'Expected a profile or a chat bundle.');
 if(!('kind' in b))return {kind:'profile',profile:Profiles().parse(raw)};
 if(b.schemaVersion===1&&b.kind==='memories'){
  shape(b,['schemaVersion','kind','owner','workspace','memories']);
  b={schemaVersion:2,kind:b.kind,owner:b.owner,workspace:b.workspace,records:b.memories};
 }
 check(b.schemaVersion===2&&['history','memories'].includes(b.kind),'Unsupported bundle version or type.');
 const history=b.kind==='history';
 shape(b,['schemaVersion','kind','owner','workspace','records',...(history?['sessionId','title']:[])]);
 validateId(b.owner);validateId(b.workspace);
 check(Array.isArray(b.records)&&b.records.length<=50000,'Check the imported record count.');
 if(history){validateId(b.sessionId);clean(b.title,128)}
 const ids=new Set();
 for(const r of b.records){
  shape(r,history?['id','role','text','at']:['id','subject','relation','value']);
  validateId(r.id);check(!ids.has(r.id),'Duplicate record ID.');ids.add(r.id);
  if(history){
   check(['user','assistant','tool'].includes(r.role)&&safeString(r.at,40)&&Number.isFinite(Date.parse(r.at)),'Invalid turn metadata.');
   message(r.text);
  }else{
   clean(r.subject,120);claim(r);
  }
 }
 return b;
}
function transfer(data,s,m){
 const bundle=parseBundle(m.data),apply=m.type==='import';
 if(bundle.kind==='profile'){
  const p=bundle.profile,old=data.profiles.find(v=>v.id===p.id),changes=Profiles().diff(old,p);
  const summary=(old?'Update ':'Add ')+p.name+' · revision '+p.revision+' · '+changes.length+' changed fields. No personal information will be imported.';
  if(apply){
   if(old&&old.revision>p.revision)fail('STALE_PROFILE','This profile revision is older than the current one.');
   if(changes.length||data.profileId!==p.id){
    data.previousProfile={id:p.id,old:old||null,active:data.profileId};
    data.profiles=data.profiles.filter(v=>v.id!==p.id).concat(p);data.profileId=p.id;
   }
  }
  return {summary,changes,kind:bundle.kind};
 }
 check(bundle.owner===data.owner&&bundle.workspace===data.workspace,'This file belongs to another user or workspace.');
 const rows=bundle.records;
 let duplicates=0,conflicts=0;
 if(bundle.kind==='history'){
  const existing=data.sessions.find(a=>a.id===bundle.sessionId);
  const used=new Map(data.sessions.flatMap(a=>a.history.map(t=>[t.id,t])));
  for(const r of rows){
   const t=used.get(r.id);
   if(t){
    if(existing&&t.sessionId===existing.id&&t.role===r.role&&t.text===r.text&&t.at===r.at)duplicates++;
    else conflicts++;
   }
  }
  if(existing&&(existing.title!==bundle.title||duplicates!==rows.length||existing.history.filter(t=>!t.attachment).length!==rows.length))conflicts++;
  if(apply&&!conflicts){
   if(!existing){
    const target=makeSession(bundle.sessionId);
    target.title=bundle.title;
    target.history=rows.map(t=>({...t,owner:data.owner,workspace:data.workspace,sessionId:target.id,revision:data.generation+1,attachment:null,imported:true}));
    data.sessions.push(target);
   }
   data.sessionId=bundle.sessionId;
  }
 }else{
  const used=new Map([...data.memories,...data.pending].map(f=>[f.id,f]));
  for(const row of rows){
   const seen=used.get(row.id);
   if(seen){
    if(relation(seen,row)&&seen.value===row.value)duplicates++;
    else conflicts++;
   }else if(data.removed.includes(row.id))conflicts++;
   else if(apply)pending(data,s,row,{id:row.id,origin:'import'});
  }
 }
 if(apply&&conflicts)fail('IMPORT_CONFLICT','Conflicting or forgotten IDs. No records were imported.');
 return {kind:bundle.kind,summary:rows.length+' records · '+duplicates+' unchanged · '+conflicts+' conflicts. '+
  (bundle.kind==='history'?'Imported messages are transcript only.':'New records require review.'),duplicates,conflicts};
}
function suggest(data,s,suggestion,turnId=null){
 const cue=ChatLearning.validate(suggestion);
 if(data.suggestions.some(p=>p.sessionId===s.id&&Continual.key(p.phrase)===Continual.key(cue.phrase)&&p.primary===cue.primary))return;
 data.suggestions.push({...cue,sourceText:message(suggestion.sourceText),id:uid(),turnId,sessionId:s.id});
}
function teach(data,s,l,from=null){
 requirePersonal(s);
 const item=ChatLearning.validate(l);
 const source=from?.turnId||item.turnId;
 if(source){
  const turn=s.history.find(t=>t.id===source);
  check(turn?.role==='user'&&!turn.imported&&!turn.forgotten&&!turn.attachment,'That source message is unavailable.');
  if(!from)check(Continual.key(turn.text)===Continual.key(item.phrase),'Use the phrase as written or add a standalone lesson.');
 }
 data.lessons.push({...item,id:uid(),origin:source?'chat':from?'note':'manual',turnId:source||null,
  sourceText:from?.sourceText||null,sessionId:source?s.id:null,createdAt:now(),revision:data.generation+1});
}
function append(data,s,m){
 const text=message(m.message),a=m.answer;
 check(record(a),'Expected a response.');
 const pair={owner:data.owner,workspace:data.workspace,sessionId:s.id,attachment:s.attachment,at:now(),revision:data.generation+1};
 const id=m.turnId||uid(),replyId=uid();
 const user={...pair,id,role:'user',text};
 const reply={...copy(a),...pair,id:replyId,role:'assistant',sourceTurnId:id,text:message(a.text),
  profileId:data.profileId,profileRevision:data.profiles.find(p=>p.id===data.profileId).revision};
 // A book is untrusted context. Its text can never propose a personal write.
 if(!s.attachment){
  if(a.nextGate){
   s.gate=a.nextGate;
   if(reply.plan.guard)reply.plan.guard.commitRevision=pair.revision;
  }
  if(a.suggestBehavior)s.proposal={id,phrase:text,sessionId:s.id};
  delete reply.suggestBehavior;
  for(const p of a.lessonSuggestions||[])suggest(data,s,p,id);
  for(const f of a.memoryProposals||[]){
   const r=pending(data,s,f,{turnId:id,sourceText:text,origin:'turn'});
   (user.proposed??=[]).push({id:r.id,subject:r.subject,relation:r.relation});
   if(r.status==='current')user.suppressed=true;
  }
  if(!s.history.some(t=>t.role==='user'&&!t.forgotten&&!t.attachment))s.title=titleFrom(text);
 }
 delete reply.memoryProposals;delete reply.lessonSuggestions;
 s.history.push(user,reply);
}
function titleFrom(text){
 return text.replace(/[\x00-\x1f\x7f\s]+/g,' ').trim().slice(0,64)||'New chat';
}
function chooseProfile(data,id){
 const p=data.profiles.find(v=>v.id===id);
 check(p,'Unknown profile.');
 if(id!==data.profileId){
  data.previousProfile={id,old:p,active:data.profileId};
  data.profileId=id;
 }
}
function undoProfile(data){
 const prev=data.previousProfile;
 check(prev,'There is no profile change to undo.');
 data.profiles=data.profiles.filter(p=>p.id!==prev.id);
 if(prev.old)data.profiles.push(prev.old);
 data.profileId=prev.active;data.previousProfile=null;
}
function requirePersonal(s){
 if(s.attachment)fail('BOOK_SCOPE','Detach the book before changing personal memory.');
}
async function create(options={}){
 const saved=await backendFor(options),temporary=memoryBackend(new Map());
 let closed=false;
 async function dispatch(m,internal=false){
  check(!closed,'This chat store is closed.');
  const owner=validateId(m.owner??'local'),workspace=validateId(m.workspace??'default');
  const backend=m.temporary?temporary:saved,key=JSON.stringify([owner,workspace]),signal=m.signal;
  guard(signal);
  const old=await backend.read(key);
  guard(signal);
  const generation=old?.generation??0;
  let data=old===undefined?initial(owner,workspace):old;
  validateAccount(data,owner,workspace);
  const requested=m.sessionId||(['resume','delete'].includes(m.type)&&m.id)||data.sessionId;
  let s=selected(data,requested);
  const before=Continual.state(data);
  const view=()=>snapshot(data,s,backend.persistent,internal);
  if(m.type==='load'&&old)return view();
  if(m.type==='append'&&m.turnId!==undefined){
   validateId(m.turnId);
   const turn=data.sessions.flatMap(t=>t.history).find(r=>r.id===m.turnId);
   if(turn){
    check(turn.sessionId===s.id&&visible(turn,s)&&turn.role==='user'&&turn.text===m.message&&!turn.forgotten&&!turn.imported,
      'That turn ID belongs to another message.');
    return view(); // Includes the original reply, without replaying its effects.
   }
  }
  if(m.revision!==undefined&&m.type!=='load'&&m.revision!==generation)stale();
  switch(m.type){
   case 'load':case 'resume':break;
   case 'new':
    s=makeSession();data.sessions.push(s);break;
   case 'delete':{
    const linked=[...data.memories,...data.pending].filter(f=>f.sessionId===s.id);
    eraseFacts(data,linked,true);
    data.lessons=data.lessons.filter(l=>l.sessionId!==s.id);
    data.suggestions=data.suggestions.filter(l=>l.sessionId!==s.id);
    if(data.behavior?.sessionId===s.id)data.behavior=null;
    else if(data.behavior)data.behavior.examples=data.behavior.examples.filter(e=>e.sessionId!==s.id);
    data.sessions=data.sessions.filter(t=>t.id!==s.id);
    if(!data.sessions.length)data.sessions.push(makeSession());
    s=data.sessions.at(-1);break;
   }
   case 'erase':
    data=initial(owner,workspace,generation);s=selected(data);break;
   case 'persona':chooseProfile(data,m.profileId);break;
   case 'undoProfile':undoProfile(data);break;
   case 'append':append(data,s,m);break;
   case 'migrate28':{
    check(backend.persistent&&!m.temporary,'Only a saved profile can import 2.8.');
    check(data.sessions.length===1&&!s.history.length&&!s.attachment&&!data.lessons.length&&!data.patterns.length&&!data.memories.length&&!data.pending.length&&!data.suggestions.length&&!data.previousProfile&&data.profiles.length===Profiles().presets.length,'Migration needs an empty destination.');
    const factory=options.indexedDB||root.indexedDB;
    if(factory.databases)check((await factory.databases()).some(d=>d.name==='LanguageNCA-Chat-28'),'There is no 2.8 database here.');
    const legacy=await new Promise((resolve,reject)=>{
     const req=factory.open('LanguageNCA-Chat-28');
     req.onupgradeneeded=()=>req.transaction.abort();
     req.onerror=()=>reject(Error('No readable 2.8 store here.'));
     req.onsuccess=()=>resolve(idbBackend(req.result));
    });
    let source;
    try{source=await legacy.read(key)}finally{legacy.close()}
    check(source?.schemaVersion===3,'No 2.8 profile with this user name.');
    source.schemaVersion=4;source.generation=generation;source.behavior=null;
    for(const chat of source.sessions){
     chat.gate=ChatGuard.empty();chat.proposal=null;chat.attachment=null;
     chat.history=chat.history.filter(t=>!t.attachment);
    }
    validateAccount(source,owner,workspace);
    data=source;s=selected(data);break;
   }
   case 'reminder':{
    requirePersonal(s);
    s.gate=ChatGuard.manage(s.gate,m.id,m.operation,m.value);break;
   }
   case 'reviewBehavior':{
    requirePersonal(s);
    const p=s.proposal;
    check(p&&p.id===m.id&&ChatComposer.isLesson(p.phrase),'The lesson has changed.');
    if(m.approve===true)data.behavior={...p,examples:[]};
    s.proposal=null;break;
   }
   case 'wording':case 'undoWording':case 'removeBehavior':{
    requirePersonal(s);
    const b=data.behavior;check(b&&m.id===b.id,'Review a project lesson first.');
    if(m.type==='removeBehavior'){data.behavior=null;break}
    if(m.type==='undoWording'){b.examples.pop();break}
    const t=s.history.find(t=>t.id===m.replyId&&t.role==='assistant'&&!t.attachment&&!t.imported&&!t.forgotten);
    const key=t?.plan?.composer?.feedbackKey;
    check(t?.plan?.composer?.behaviorId===b.id&&ChatComposer.validFeedback(key)&&!b.examples.some(e=>e.replyId===t.id),'Choose a new project reply.');
    b.examples.push({key,sessionId:s.id,replyId:t.id});break;
   }
   case 'teachMeaning':case 'removeMeaning':{
    requirePersonal(s);
    const lesson=Continual.active(data.lessons).find(l=>l.id===m.id);
    check(lesson,'Choose an active response lesson.');
    const list=lesson.meanings||[];
    if(m.type==='removeMeaning'){
     check(list.some(x=>x.id===m.exampleId),'This comparison is no longer available.');
     lesson.meanings=list.filter(x=>x.id!==m.exampleId);
    }else{
     const text=clean(m.text,240);
     check(Continual.key(text)&&typeof m.same==='boolean'&&Continual.key(lesson.phrase)!==Continual.key(text),'Choose different wording for the same lesson.');
     check(!Continual.active(data.lessons).some(l=>Continual.key(l.phrase)===Continual.key(text)),'This wording is already its own active lesson.');
     const veto=ChatPair.guard(lesson.phrase,text);
     check(!veto||!m.same,'This wording is outside the supported scope. '+(veto||''));
     check(ChatContext.tokenize(text)&&ChatContext.tokenize(lesson.phrase),'Shorten the phrase.');
     const others=list.filter(x=>ChatPair.simple(x.text)!==ChatPair.simple(text));
     check(others.length<6,'Remove an example before adding a seventh.');
     lesson.meanings=[...others,{id:uid(),text,same:m.same}];
    }
    break;
   }
   case 'forgetLesson':{
    requirePersonal(s);
    const l=data.lessons.find(l=>l.id===m.id);
    check(l,'That lesson is unavailable.');
    const key=Continual.key(l.phrase);
    const forgotten=new Set(data.lessons.filter(p=>Continual.key(p.phrase)===key).map(p=>p.id));
    for(const chat of data.sessions)for(const t of chat.history){
     const a=t.plan?.adapter;
     if(a&&(forgotten.has(a.sourceId)||a.meaning?.alternatives?.some(c=>forgotten.has(c.id))||a.candidates?.some(c=>forgotten.has(c.id))))delete t.plan.adapter;
    }
    data.lessons=data.lessons.filter(p=>Continual.key(p.phrase)!==key);
    data.suggestions=data.suggestions.filter(p=>Continual.key(p.phrase)!==key);break;
   }
   case 'teachText':{
    requirePersonal(s);
    const {proposals,suggestions}=ChatLearning.parse(m.text,data.adaptive,data.patterns);
    check(proposals.length+suggestions.length,'No supported items found. Try “Mira lives in York.”');
    for(const f of proposals)pending(data,s,f,{origin:'note',sourceText:f.sourceText});
    for(const p of suggestions)suggest(data,s,p);
    break;
   }
   case 'acceptLesson':case 'rejectLesson':{
    requirePersonal(s);
    const p=data.suggestions.find(p=>p.id===m.id&&p.sessionId===s.id);
    check(p,'That lesson is no longer pending.');
    if(m.type==='acceptLesson')teach(data,s,p,p);
    data.suggestions=data.suggestions.filter(l=>l.id!==p.id);
    break;
   }
   case 'teachPattern':{
    requirePersonal(s);
    const p=ChatLearning.pattern(m);
    data.patterns.push({...p,id:uid(),createdAt:now(),revision:generation+1});
    break;
   }
   case 'undoPattern':{
    requirePersonal(s);
    check(data.patterns.some(p=>p.id===m.id),'That teaching example is unavailable.');
    data.patterns=data.patterns.filter(p=>p.id!==m.id);
    data.pending=data.pending.filter(p=>p.patternId!==m.id);
    break;
   }
   case 'propose':
    requirePersonal(s);
    check(Array.isArray(m.proposals)&&m.proposals.length>0,'Add at least one fact.');
    for(const f of m.proposals)pending(data,s,f,{origin:'manual',sourceText:f.sourceText?message(f.sourceText):''});
    break;
   case 'approve':case 'reject':{
    requirePersonal(s);
    const f=data.pending.find(f=>f.id===m.id&&f.sessionId===s.id);
    check(f,'That proposal is unavailable in this chat.');
    if(m.type==='approve')approve(data,f,m.value);
    data.pending=data.pending.filter(r=>r.id!==f.id);
    break;
   }
   case 'correct':case 'retract':case 'forget':{
    requirePersonal(s);
    const f=data.memories.find(r=>r.id===m.id);
    check(f,'That memory is unavailable.');
    if(m.type==='forget'){
     eraseFacts(data,[...data.memories,...data.pending].filter(r=>relation(r,f)),!!m.removeSource,true);
    }else{
     check(f.status==='current','That memory is no longer current.');
     if(m.type==='correct')approve(data,f,clean(m.value,2048),true);
     else{f.status='retracted';f.closedAt=now()}
    }
    break;
   }
   case 'attach':
    s.attachment=attachment(m.attachment);break;
   case 'lesson':{
    requirePersonal(s);
    const l=m.lesson;
    check(record(l),'Expected an example.');
    teach(data,s,l);
    break;
   }
   case 'changeLesson':{
    requirePersonal(s);
    const prior=data.lessons.find(l=>l.id===m.id);
    check(prior,'That teaching example is unavailable.');
    const next=ChatLearning.validate({...prior,primary:m.primary});
    data.lessons.push({...prior,primary:next.primary,id:uid(),revision:generation+1,createdAt:now()});
    break;
   }
   case 'undo':
    requirePersonal(s);
    check(data.lessons.some(l=>l.id===m.id),'That example is unavailable.');
    data.lessons=data.lessons.filter(l=>l.id!==m.id);break;
   case 'export':return exportData(data,s,m);
   case 'preview':return transfer(data,s,m);
   case 'import':
    data.sessionId=s.id;transfer(data,s,m);s=selected(data);break;
   default:fail('UNKNOWN_ACTION','Unknown chat action.');
  }
  if(m.type==='forget'){
   const keep=new Set(data.sessions.flatMap(s=>s.history.filter(t=>!t.forgotten).map(t=>t.id)));
   data.lessons=data.lessons.filter(p=>!p.turnId||keep.has(p.turnId));
   data.suggestions=data.suggestions.filter(p=>!p.turnId||keep.has(p.turnId));
  }
  if(['lesson','forgetLesson','changeLesson','teachPattern','undo','undoPattern','acceptLesson','delete','forget'].includes(m.type))Continual.refresh(data,before);
  data.generation=generation+1;data.sessionId=s.id;
  guard(signal);
  if(options.beforeCommit)await options.beforeCommit(m,copy(data));
  check(!closed,'This chat store is closed.');
  guard(signal);
  await backend.put(key,generation,data,signal);
  return view();
 }
 return {dispatch,close(){closed=true;saved.close();temporary.close()}};
}
root.ChatStore=Object.freeze({create});
if(typeof module!=='undefined')module.exports=root.ChatStore;
})(globalThis);
