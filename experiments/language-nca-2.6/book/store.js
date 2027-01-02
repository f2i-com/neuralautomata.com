// Local book sessions. All offsets are half-open UTF-16 offsets in the original string.
(function () {
'use strict';
const parser='lnca-book-v1';
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
const fail=(code,message)=>{throw Object.assign(new Error(message),{code})};
const clone=value=>structuredClone(value);
const boundary=(text,n)=>Number.isSafeInteger(n)&&n>=0&&n<=text.length&&
 !(n>0&&n<text.length&&/[\uD800-\uDBFF]/.test(text[n-1])&&/[\uDC00-\uDFFF]/.test(text[n]));
function requireText(text){
 if(typeof text!=='string'||!text.trim())fail('INVALID_TEXT','Choose a nonempty UTF-8 text.');
}
function chaptersFor(text,manual){
 requireText(text);
 if(manual!==undefined){
  if(!Array.isArray(manual)||!manual.length||manual[0]?.start!==0)
   fail('INVALID_CHAPTERS','The first chapter must start at offset 0.');
  return manual.map((ch,i)=>{
   const start=ch?.start,end=i+1<manual.length?manual[i+1]?.start:text.length;
   if(!boundary(text,start)||!(start<end))fail('INVALID_CHAPTERS','Use increasing chapter offsets within the text.');
   return {number:i+1,title:String(ch.title||'').trim()||'Section '+(i+1),start,end};
  });
 }
 const headings=[],named=[];
 const explicit=/^(?:chapter|section|book|part)\s+(?:([0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)(?=$|[\s.:)—–-])|(?=[:—–]))/i;
 const blank=/(?:\r?\n|\r(?!\n))[ \t]*(?:\r?\n|\r(?!\n))/;
 for(const line of text.matchAll(/[^\r\n]+/g)){
  const title=line[0].trim(),start=line.index;
  if(!title||title.length>120||/[“”"‘]/.test(title)||/\.{2,}\s*\d+$/.test(title))continue;
  const match=title.match(explicit)||title.match(/^([ivxlcdm]+|\d+)(?:[.):—–-](?=\s+\p{Lu})|[.)]?$)/iu);
  const rest=match?title.slice(match[0].length).trim():'';
  if(match&&(!rest||/^[.:)—–\-\p{Lu}]/u.test(rest))||/^(prologue|epilogue)$/i.test(title)){
   headings.push({title,start,ordinal:match?.[1]?.toLowerCase()});
  }else if(/^(?:chapter|Chapter|CHAPTER)(?:\s+|-)[\p{Lu}][\p{L}’' -]+$/u.test(title)){
   headings.push({title,start});
  }else if(/^[\p{Lu}][\p{L}’' -]{1,65}$/u.test(title)&&
   (start===0||blank.test(text.slice(Math.max(0,start-8),start)))&&
   blank.test(text.slice(start+line[0].length,start+line[0].length+8))&&
   title.split(/\s+/).every(w=>/^\p{Lu}/u.test(w)||/^(of|at|the|and|a|an|for|to|in|on|with|or)$/.test(w))){
   named.push({title,start});
  }
 }
 let found=headings.length?headings:named.length>1?named:[];
 // A table of contents often repeats the first chapter sequence before the actual book.
 const first=found.findIndex(h=>['1','i','one'].includes(h.ordinal));
 if(first>=0){
  const repeat=found.findIndex((h,i)=>i>first&&h.ordinal===found[first].ordinal);
  if(repeat>=0&&(found[repeat].start<text.length*.25||/contents/i.test(text.slice(0,found[first].start))))
   found=found.slice(repeat);
 }
 if(!found.length){
  found=[{start:0}];
  for(const gap of text.matchAll(/(?:\r?\n|\r(?!\n))[ \t]*(?:\r?\n|\r(?!\n))/g)){
   const start=gap.index+gap[0].length;
   if(start-found.at(-1).start>=64000&&start<text.length)found.push({start});
  }
 }
 found[0].start=0;
 return chaptersFor(text,found);
}
const words=/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu;
const normalize=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
function check(task){if(task.cancelled)fail('CANCELLED','Import cancelled.')}
async function indexChapter(text,ch,task){
 const paragraphs=[],postings=new Map();
 const chunk=text.slice(ch.start,ch.end);
 let offset=0,total=0,batch=0;
 async function paragraph(stop){
  const source=chunk.slice(offset,stop),trimmed=source.trim();
  if(!trimmed)return;
  const start=ch.start+offset+source.indexOf(trimmed),index=paragraphs.length;
  const p={chapter:ch.number,paragraph:index+1,start,end:start+trimmed.length,words:0};
  paragraphs.push(p);
  // A normalized token points directly to its original spelling, including combining marks.
  for(const token of trimmed.matchAll(words)){
   const key=normalize(token[0]);
   if(!postings.has(key))postings.set(key,[]);
   const entries=postings.get(key);
   if(entries.at(-1)?.[0]!==index)entries.push([index]);
   entries.at(-1).push(start+token.index,start+token.index+token[0].length);
   p.words++;total++;
   if(++batch===4096){batch=0;await pause();check(task)}
  }
 }
 for(const gap of chunk.matchAll(/(?:\r?\n|\r(?!\n))(?:[ \t]*(?:\r?\n|\r(?!\n)))+/g)){
  await paragraph(gap.index);
  offset=gap.index+gap[0].length;
 }
 await paragraph(chunk.length);
 return {chapter:ch.number,words:total,paragraphs,postings};
}
function visible(book,limit=book.committed){
 if(!Number.isInteger(limit)||limit<1||limit>book.committed)
  fail('INVALID_LIMIT','Select a committed chapter.');
 return book.chapters[limit-1].end;
}
function search(book,query,limit=book.committed,k=5){
 visible(book,limit);
 const parts=book.index.slice(0,limit);
 const n=parts.reduce((a,b)=>a+b.paragraphs.length,0);
 const avg=parts.reduce((a,b)=>a+b.words,0)/n||1;
 const ranked=new Map();
 const keys=new Set(Array.from(String(query).matchAll(words),t=>normalize(t[0])));
 for(const key of keys){
  const df=parts.reduce((sum,c)=>sum+(c.postings.get(key)?.length||0),0);
  const weight=Math.log(1+(n-df+.5)/(df+.5));
  for(const c of parts)for(const entry of c.postings.get(key)||[]){
   const p=c.paragraphs[entry[0]],tf=(entry.length-1)/2;
   if(!ranked.has(p))ranked.set(p,{...p,score:0,matches:[]});
   const hit=ranked.get(p);
   hit.score+=weight*tf*2.2/(tf+1.2*(.25+.75*p.words/avg));
   for(let i=1;i<entry.length;i+=2)hit.matches.push({start:entry[i],end:entry[i+1]});
  }
 }
 const selected=[...ranked.values()].sort((a,b)=>b.score-a.score||a.start-b.start).slice(0,Math.max(0,k));
 for(const hit of selected)hit.matches.sort((a,b)=>a.start-b.start);
 return selected;
}
function evidence(book,{start,end,limit}){
 const bound=visible(book,limit);
 if(!boundary(book.text,start)||!boundary(book.text,end)||start>=end||end>bound)
  fail('INVALID_OFFSETS','Use a nonempty source span within the reading limit.');
 const chapter=book.chapters.find(c=>c.end>start).number;
 const part=book.index[chapter-1],p=part.paragraphs.find(p=>p.end>start)||part.paragraphs.at(-1);
 const text=book.text;
 let left=Math.max(0,start-240),right=Math.min(bound,end+240);
 if(!boundary(text,left))left--;
 if(!boundary(text,right))right++;
 return {bookId:book.bookId,revision:book.revision,chapter,paragraph:p?.paragraph||1,start,end,
  quote:text.slice(start,end),before:text.slice(left,start),after:text.slice(end,right)};
}
function conflict(){
 fail('STALE_REVISION','The book changed in another session. Reopen the latest revision.');
}
function temporary(memory){
 return {
  persistent:false,
  async list(){return [...memory.values()].map(v=>v.meta)},
  async read(id){return memory.get(id)},
  async save(old,next,text,part,task){
   const id=next?.bookId||old.bookId,previous=memory.get(id);
   if(previous?.meta.generation!==old?.generation)conflict();
   check(task);
   if(!next){memory.delete(id);return}
   const parts=(previous?.parts||[]).slice(0,next.committed);
   if(part)parts[part.chapter-1]=part;
   memory.set(id,{meta:next,text:text??previous.text,parts});
  }
 };
}
function connect(factory,name){
 return new Promise((resolve,reject)=>{
  const request=factory.open(name,1);
  request.onupgradeneeded=()=>{
   for(const key of ['books','texts','chapters'])request.result.createObjectStore(key);
  };
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(new Error('Book storage is busy.'));
  request.onsuccess=()=>resolve(request.result);
 });
}
function durable(db){
 db.onversionchange=()=>db.close();
 const range=(id,from=0)=>IDBKeyRange.bound([id,from],[id,Number.MAX_SAFE_INTEGER]);
 function transaction(write,handler,task){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(['books','texts','chapters'],write?'readwrite':'readonly');
   let result,error;
   if(task)task.abort=()=>{try{tx.abort()}catch{}};
   tx.oncomplete=()=>{if(task)task.abort=null;resolve(result?.())};
   tx.onabort=()=>{if(task)task.abort=null;reject(error||tx.error||new Error('Book storage unavailable.'))};
   const abort=e=>{error=e;try{tx.abort()}catch{/* Already aborted by cancellation. */}};
   try{result=handler(tx.objectStore('books'),tx.objectStore('texts'),tx.objectStore('chapters'),abort)}
   catch(e){abort(e)}
  });
 }
 return {
  persistent:true,
  list:()=>transaction(false,books=>{const all=books.getAll();return ()=>all.result}),
  read:id=>transaction(false,(books,texts,chapters)=>{
   const m=books.get(id),t=texts.get(id),p=chapters.getAll(range(id));
   return ()=>m.result&&{meta:m.result,text:t.result,parts:p.result};
  }),
  save:(old,next,text,part,task)=>transaction(true,(books,texts,chapters,abort)=>{
   const id=next?.bookId||old.bookId;
   const current=books.get(id);
   current.onsuccess=()=>{
    try{
     check(task);
     if(current.result?.generation!==old?.generation)conflict();
     if(!next){
      books.delete(id);texts.delete(id);chapters.delete(range(id));return;
     }
     if(text!==undefined){
      texts.put(text,id);
      chapters.delete(range(id,next.committed+1));
     }
     if(part)chapters.put(part,[id,part.chapter]);
     books.put(next,id);
    }catch(e){abort(e)}
   };
  },task),
  close:()=>db.close()
 };
}
async function fingerprint(text){
 const bytes=new TextEncoder().encode(text);
 const api=globalThis.crypto?.subtle||(typeof require==='function'&&require('node:crypto').webcrypto?.subtle);
 if(!api)fail('NO_DIGEST','Please open a local file or secure page to identify this edition.');
 const result=await api.digest('SHA-256',bytes);
 return {hash:Array.from(new Uint8Array(result),b=>b.toString(16).padStart(2,'0')).join(''),bytes:bytes.length};
}
async function create(options={}){
 let backend;
 try{
  const factory='indexedDB' in options?options.indexedDB:globalThis.indexedDB;
  if(factory){
   backend=durable(await connect(factory,options.name||'LanguageNCA-Books-26'));
   await backend.list();
  }
 }catch{backend?.close();backend=null}
 backend??=temporary(options.memory||new Map());
 let cache=null,active=null;
 function cancel(){
  if(active){active.cancelled=true;active.abort?.()}
 }
 const meta=m=>clone({...m,persistent:backend.persistent});
 async function load(id,revision){
  if(typeof id!=='string'||!id)fail('UNKNOWN_BOOK','Select a book.');
  if(cache?.meta.bookId===id){
   const latest=(await backend.list()).find(m=>m.bookId===id);
   if(latest?.generation!==cache.meta.generation)cache=null;
  }
  const book=cache?.meta.bookId===id?cache:await backend.read(id);
  if(!book)fail('UNKNOWN_BOOK','This book does not exist.');
  if(revision!==undefined&&revision!==book.meta.revision)conflict();
  if(book.meta.parser!==parser)fail('STALE_PARSER','Reimport the book with this reader version.');
  cache=book;
  return book;
 }
 async function get(id,revision){
  const {meta:m,text,parts}=await load(id,revision);
  return {...meta(m),text,paragraphs:parts.flatMap(p=>p.paragraphs),index:parts};
 }
 async function commit(old,next,text,part,task={}){
  check(task);
  if(next)next.generation=(old?.generation||0)+1;
  // Test seam for a storage failure at the exact chapter boundary.
  try{
   if(part&&options.beforeCommit)await options.beforeCommit(part.chapter);
   check(task);
   await backend.save(old,next,text,part,task);
  }
  catch(e){
   check(task);
   if(e.name==='QuotaExceededError')fail('QUOTA_EXCEEDED','Book storage is full. Resume from the last saved chapter.');
   throw e;
  }
  cache=null;
 }
 async function ingest(m,progress){
  cancel();
  const task=active={cancelled:false};
  let saved=null;
  try{
   let text=m.text;
   if(m.type==='resumeBook'){
    const prior=await load(m.bookId,m.revision);
    saved=prior.meta;text=prior.text;
    if((await fingerprint(text)).hash!==saved.hash||prior.parts.length!==saved.committed)
     fail('INVALID_CHECKPOINT','This edition no longer matches its saved checkpoint.');
   }else{
    const chapters=chaptersFor(text,m.chapters);
    const {hash,bytes}=await fingerprint(text);
    const all=await backend.list();
    const duplicate=all.find(b=>b.hash===hash);
    let prior;
    if(m.bookId!==undefined||m.type==='reviseBook'){
     if(m.bookId===undefined)fail('UNKNOWN_BOOK','Select the book to revise.');
     if(m.revision===undefined)conflict();
     prior=await load(m.bookId,m.revision);
     if(duplicate&&duplicate.bookId!==m.bookId)fail('DUPLICATE_EDITION','This edition is already on the shelf.');
    }else if(duplicate){
     prior=await backend.read(duplicate.bookId);
    }
    const old=prior?.meta;
    const title=String(m.title||old?.title||'Untitled book').trim()||'Untitled book';
    if(old?.parser===parser&&old.hash===hash&&prior.text===text&&
       (m.chapters===undefined||JSON.stringify(chapters)===JSON.stringify(old.chapters))&&
       (m.type!=='reviseBook'||old.title===title)){
     saved=old;
    }else{
     let committed=0,words=0,paragraphCount=0;
     if(old?.parser===parser){
      // Only carry over chapters whose boundaries and entire original sources are unchanged.
      while(committed<old.committed&&committed<chapters.length){
       const c=chapters[committed],prev=old.chapters[committed];
       if(c.start!==prev.start||c.end!==prev.end||text.slice(c.start,c.end)!==prior.text.slice(c.start,c.end))break;
       const p=prior.parts[committed++];
       words+=p.words;paragraphCount+=p.paragraphs.length;
      }
     }
     const revision=(old?.revision||0)+1;
     const bookId=old?.bookId||'book-'+hash+(all.some(b=>b.bookId==='book-'+hash)?'-'+Date.now():'');
     const retainedEnd=chapters[committed-1]?.end||0;
     const annotations=(old?.annotations||[]).filter(a=>a.end<=retainedEnd).map(a=>({...a,revision}));
     const warnings=backend.persistent?[]:['Temporary session. This book will be lost when the reader closes.'];
     if((old?.annotations.length||0)>annotations.length)warnings.push('Notes in changed or later chapters were cleared.');
     const initial={bookId,revision,title,hash,parser,bytes,chapters,committed,words,paragraphCount,
      annotations,complete:committed===chapters.length,persistent:backend.persistent,warnings};
     await commit(old,initial,text,undefined,task);
     saved=initial;
    }
   }
   const report=()=>progress({bookId:saved.bookId,revision:saved.revision,committed:saved.committed,total:saved.chapters.length});
   await report();
   while(saved.committed<saved.chapters.length){
    await pause();
    check(task);
    const part=await indexChapter(text,saved.chapters[saved.committed],task);
    const next={...saved,committed:part.chapter,complete:part.chapter===saved.chapters.length,
     words:saved.words+part.words,paragraphCount:saved.paragraphCount+part.paragraphs.length};
    await commit(saved,next,undefined,part,task);
    saved=next;
    await report();
   }
   return meta(saved);
  }catch(e){
   if(task.cancelled)return {...(saved?meta(saved):{complete:false,committed:0}),cancelled:true};
   throw e;
  }finally{if(active===task)active=null}
 }
 async function dispatch(m,progress=()=>{}){
  if(['resumeBook','openEvidence','annotate','reviseBook'].includes(m.type)&&m.revision===undefined)conflict();
  switch(m.type){
   case 'previewBook':return {chapters:chaptersFor(m.text,m.chapters)};
   case 'importBook':case 'reviseBook':case 'resumeBook':return ingest(m,progress);
   case 'listBooks':return {books:(await backend.list()).map(meta)};
   case 'openEvidence':return evidence(await get(m.bookId,m.revision),m);
   case 'annotate':{
    const book=await get(m.bookId,m.revision);
    const {bookId,revision,start,end,chapter,paragraph}=evidence(book,m);
    const old=(await load(bookId,revision)).meta;
    const annotations=old.annotations.filter(a=>a.start!==start||a.end!==end);
    const note=String(m.note??'').trim();
    if(note)annotations.push({bookId,revision,start,end,chapter,paragraph,note});
    const next={...old,annotations};
    await commit(old,next);
    return meta(next);
   }
   case 'deleteBook':{
    const old=(await load(m.bookId,m.revision)).meta;
    await commit(old,null);
    return {bookId:old.bookId,deleted:true};
   }
   default:fail('UNKNOWN_OPERATION','Unknown book operation.');
  }
 }
 return {dispatch,get,cancel,close(){cancel();cache=null;backend.close?.()}};
}
globalThis.BookStore={create,search};
})();
