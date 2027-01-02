(() => {
'use strict';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
};
function button(label,click,cls){
  const b=el('button',label,cls);b.type='button';b.onclick=click;return b;
}
const demo='Chapter 1\n\nDr. Mira Vale owns the lighthouse. Her friends call her Pip.\n\nChapter 2\n\nPip trusts Leo Park. Leo Park lives in Hobart.\n\nChapter 3\n\nSam Vale arrived. He lives in Perth.';
const demoName='The lighthouse keeper';
const key='neuralautomata.book26.position';
const worker=window.createBookWorker?window.createBookWorker():new Worker('worker.js');
let next=0,session=0,pending=null,operation='',books=[],book=null,limit=0,citation=null;
let raw='',boundaries=[],editing=null,returnFocus=null;
const edition=()=>({bookId:book.bookId,revision:book.revision});
const scope=()=>({...edition(),limit});
const number=n=>Number(n||0).toLocaleString('en');
const size=n=>n>1048576?(n/1048576).toFixed(1)+' MB':number(Math.ceil(n/1024))+' KB';
function message(text=''){
  const id=$('importer').open?'importError':'error';
  $(id).textContent=text;$(id).hidden=!text;
}
function request(type,data={}){
  if(pending)throw Error('A request is still running.');
  return new Promise((resolve,reject)=>{
    const id=++next;pending={id,resolve,reject};
    worker.postMessage({id,session,type,...data});
  });
}
worker.onmessage=({data:m})=>{
  if(m.id!==pending?.id||m.session!==session)return;
  if(m.type==='progress'){
    const {committed,total}=m.progress;
    $('task').textContent='Indexed '+committed+' of '+total+' chapters';
    $('progress').max=total||1;$('progress').value=committed;
    return;
  }
  const r=pending;pending=null;
  if(m.type==='error')r.reject(Object.assign(Error(m.message),{code:m.code}));
  else r.resolve(m.result);
};
worker.onerror=()=>{
  const err=Error('The reader failed to start. Reopen the standalone book file.');
  if(pending){pending.reject(err);pending=null;}else message(err.message);
};
function controls(){
  const locked=!!operation,loading=operation==='index';
  $('busy').hidden=!locked;
  $('cancel').hidden=!['index','ask','preview'].includes(operation);
  for(const id of ['import','sample','paste','demo','resume','revise','remove','notes','view','saveNote','clearNote','preview','addBook','file','text','bookTitle','split'])$(id).disabled=locked;
  $('characters').disabled=locked||!limit;
  for(const btn of document.querySelectorAll('#characterShelf button, #thread button, #scope button'))btn.disabled=locked;
  $('addBook').disabled=locked||!boundaries.length;
  $('preview').disabled=locked||!raw.trim();
  $('limit').disabled=locked&&operation!=='ask'||!book?.committed;
  for(const b of document.querySelectorAll('#shelf button'))b.disabled=locked&&operation!=='ask';
  $('question').disabled=locked||!limit;
  $('send').disabled=$('question').disabled||!$('question').value.trim();
  $('cancel').textContent=loading?'Stop indexing':'Cancel';
}
function cancel(){
  if(!operation)return;
  worker.postMessage({type:'cancel',id:++next,session});
  if(operation==='index'){$('task').textContent='Stopping at a checkpoint…';return;}
  session++;pending?.reject(new Error('Cancelled'));pending=null;operation='';controls();
}
$('cancel').onclick=cancel;
async function run(type,task,fn){
  if(operation==='ask'&&['open','limit'].includes(type))cancel();
  if(operation)return;
  // Keep pronoun context across questions and evidence jumps in this reading scope.
  const current=['ask','source','note'].includes(type)?session:++session;
  operation=type;message();$('task').textContent=task;$('progress').removeAttribute('value');controls();
  try{await fn();}
  catch(e){if(current===session)message(e.message);}
  finally{if(current===session){operation='';controls();}}
}
function remember(){
  try{localStorage.setItem(key,JSON.stringify(book?scope():null));}catch{}
}
function position(){
  try{return JSON.parse(localStorage.getItem(key));}catch{return null;}
}
function details(title){
  $('detailsTitle').textContent=title;
  $('contents').replaceChildren();$('details').showModal();return $('contents');
}
for(const x of document.querySelectorAll('.close'))x.onclick=()=>x.closest('dialog').close();
$('help').onclick=()=>{
  const root=details('Storage & privacy');
  root.append(el('p','Books, notes and indexes stay on this device. Book Mode treats imported content as text and never adds it to personal XDB.'),
    el('p','This reader uses local browser storage when available. Private browsing, file permissions or clearing site data can make a library temporary. Keep the original file.'),
    el('p','The reading limit hides later chapters from answers and excerpts. Changing books or limits clears the conversation. To revise an edition, supply the complete updated text.'));
};
async function library(){
  books=(await request('listBooks')).books;
  renderShelf();
}
function renderShelf(){
  $('shelf').replaceChildren();
  $('count').textContent=books.length+(books.length===1?' book':' books');
  $('storage').textContent=books.some(b=>!b.persistent)?'Temporary library':'On this device';
  $('bytes').textContent=books.length?size(books.reduce((s,b)=>s+(b.bytes||0),0))+' of source text':'';
  if(!books.length)$('shelf').append(el('p','Import a text file or paste a passage to begin.'));
  for(const meta of books){
    const b=button(meta.title,()=>run('open','Opening book…',()=>open(meta)));
    b.append(el('small',meta.committed+' / '+meta.chapters.length+' indexed'+(meta.complete?'':' · paused')));
    b.setAttribute('aria-pressed',String(book?.bookId===meta.bookId));$('shelf').append(b);
  }
}
// The worker supplies only people and references visible in this reading scope.
let cast={people:[],unresolved:[]},personMap=new Map(),lastPerson=null;
const fold=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').replaceAll('.','').toLowerCase();
const countOf=(n,one,many=one+'s')=>number(n)+' '+(n===1?one:many);
function aliasList(p){
  const family=p.name.split(/\s+/).at(-1);
  const titles=(p.titles||[]).map(title=>{
    if(!family||/\s/.test(title))return title;
    const prefix=/^(Dr|Mr|Mrs|Ms|Prof)$/i.test(title)?title+'.':title;
    return prefix+' '+family;
  });
  return [...new Set([...titles,...(p.aliases||[])])].filter(s=>s&&fold(s)!==fold(p.name));
}
const traceClasses=['iris','teal','clay','plum','gold'];
function personMark(p){
  const mark=el('span',p?p.name.split(/\s+/).map(n=>Array.from(n)[0]).slice(0,2).join('').toUpperCase():'?','portrait');
  mark.setAttribute('aria-hidden','true');
  mark.classList.add(p?traceClasses[cast.people.indexOf(p)%traceClasses.length]:'neutral');
  return mark;
}
function profileLink(p,inline=false){
  const b=button('',()=>showProfile(p),inline?'miniPerson':'person');
  const info=el('span',null,'personInfo');
  info.append(el('strong',p?.name||'Unresolved references'));
  if(!inline){
    const labels=p?aliasList(p).join(' · '):'';
    const n=(p?.mentions||cast.unresolved).length;
    info.append(el('span',labels||countOf(n,'mention'),'forms'));
  }
  b.append(personMark(p),info);
  if(!inline){const arrow=el('span','→','forward');arrow.setAttribute('aria-hidden','true');b.append(arrow);}
  b.setAttribute('aria-haspopup','dialog');
  if(p&&p.id===lastPerson?.id)b.setAttribute('aria-current','true');
  return b;
}
function setCast(data={people:[],unresolved:[]}){
  cast=data;personMap=new Map(cast.people.map(p=>[p.id,p]));lastPerson=null;
  $('cast').close();$('characterShelf').hidden=!book||!limit;
  $('castTitle').textContent='Characters';
  $('traceBack').hidden=true;$('traceBack').textContent='';$('traceBack').onclick=null;
  $('castList').replaceChildren();$('profile').replaceChildren();$('findPerson').value='';
  $('people').replaceChildren();$('castCount').textContent=countOf(cast.people.length,'person','people');
  $('characters').textContent='Characters · '+cast.people.length;
  $('castLimit').textContent='Through chapter '+limit;
  if(!book||!limit)return;
  const fragment=document.createDocumentFragment();
  for(const p of cast.people.slice(0,6))fragment.append(profileLink(p));
  if(cast.unresolved.length)fragment.append(profileLink(null));
  if(!fragment.childNodes.length)fragment.append(el('p','No characters identified yet.'));
  $('people').append(fragment);
  $('allPeople').textContent=cast.people.length>6?'View all '+number(cast.people.length)+' →':'Character index →';
}
function renderPeople(){
  const box=$('castList'),search=fold($('findPerson').value.trim());
  const found=cast.people.filter(p=>!search||[p.name,...aliasList(p),...(p.mentions||[]).filter(m=>m.kind!=='pronoun').map(m=>m.form)].some(n=>fold(n).includes(search)));
  const fragment=document.createDocumentFragment();
  if(cast.unresolved.length&&!search)fragment.append(profileLink(null));
  for(const p of found)fragment.append(profileLink(p));
  if(!fragment.childNodes.length)fragment.append(el('p',search?'No matches. Check the spelling or try another name.':'No characters identified through this chapter.'));
  box.replaceChildren(fragment);
}
function castView(profile){
  for(const id of ['profiles','profile'])$(id).hidden=!profile;
  for(const id of ['findPerson','castList'])$(id).hidden=profile;
  if(!$('cast').open)$('cast').showModal();
  $('cast').scrollTop=0;
}
function characterIndex(){
  if(operation||!limit)return;
  $('castTitle').textContent='Characters';$('findPerson').value='';
  renderPeople();castView(false);$('findPerson').focus();
}
function showProfile(p){
  if(operation||!limit||p&&personMap.get(p.id)!==p)return;
  lastPerson=p;
  $('castTitle').textContent=p?.name||'Unresolved references';
  const panel=$('profile'),mentions=p?.mentions||cast.unresolved;
  panel.replaceChildren();
  if(p){
    const labels=aliasList(p),group=el('div',null,'labels');
    for(const label of labels)group.append(el('span',label));
    group.append(el('small',countOf(mentions.length,'mention')));
    panel.append(group);
  }else panel.append(el('p','There isn’t enough evidence to assign these references to one person.'));
  const sorted=[...mentions].filter(m=>m.source&&m.source.chapter>=1&&m.source.chapter<=limit&&m.source.start>=0&&m.source.end<=book.chapters[limit-1].end)
    .sort((a,b)=>a.source.start-b.source.start||a.source.end-b.source.end);
  let chapter=0,shown=0;
  const next=button('Show more references',()=>renderNext());
  function renderNext(){
    const rows=document.createDocumentFragment();
    for(const m of sorted.slice(shown,shown+40)){
      if(chapter!==m.source.chapter){
        chapter=m.source.chapter;
        rows.append(el('h3','Chapter '+chapter));
      }
      const cite=button('',()=>{
        $('cast').close();
        openRef(m.source,$('characters'),{person:p,form:m.form});
      },'mention');
      const line=el('span',null,'mentionTitle');
      line.append(el('strong',m.form),el('small',m.kind||'name'),el('span','¶ '+m.source.paragraph+' ↗','forward'));
      cite.append(line);
      if(m.reason)cite.append(el('span',m.reason,'explanation'));
      if(m.candidates?.length)cite.append(el('span','Possible matches · '+m.candidates.join(', '),'explanation'));
      cite.title='Show exact passage · ['+m.source.start+', '+m.source.end+')';
      rows.append(cite);
    }
    shown+=40;next.remove();panel.append(rows);
    if(shown<sorted.length)panel.append(next);
  }
  renderNext();
  if(!sorted.length)panel.append(el('p','No references available in this reading range.'));
  castView(true);$('profiles').focus({preventScroll:true});
}
$('characters').onclick=$('allPeople').onclick=$('profiles').onclick=characterIndex;
$('findPerson').oninput=renderPeople;
const demos=[
  ['Who is Pip?','Who owns the lighthouse?','Who does Dr. Vale trust?'],
  ['Who does Dr. Vale trust?','Where does the person Pip trusts live?','Who is Pip?'],
  ['Who does Dr. Vale trust?','Who lives in Perth?','Where does Vale live?','Where does the person Pip trusts live?']
];
function prompts(questions){
  const group=el('div',null,'prompts');
  for(const q of questions)group.append(button(q,()=>ask(q),'prompt'));
  return group;
}
function reading(on){
  $('workspace').classList.toggle('reading',on);
  if(on&&matchMedia('(max-width:760px)').matches)$('passage').focus();
}
$('back').onclick=()=>{reading(false);(returnFocus?.isConnected?returnFocus:$('question')).focus();};
$('view').onclick=()=>reading(true);
async function open(meta,through=1){
  book=meta||null;citation=null;returnFocus=null;
  limit=book?Math.min(Math.max(through,1),book.committed):0;
  setCast();
  $('workspace').hidden=!book;$('empty').hidden=!!book;
  $('thread').replaceChildren();$('passage').replaceChildren();$('location').textContent='';
  $('annotation').hidden=true;$('note').value='';$('question').value='';$('limit').replaceChildren();
  $('contents').replaceChildren();reading(false);renderShelf();remember();
  if(!book)return;
  $('bookName').textContent=book.title;
  $('meta').textContent=book.committed+' / '+book.chapters.length+' chapters indexed · '+number(book.words)+' words · '+size(book.bytes)+' · Rev '+book.revision;
  $('warnings').textContent=(book.warnings||[]).join(' ');$('warnings').hidden=!$('warnings').textContent;
  $('resume').hidden=book.complete;
  for(let n=1;n<=book.committed;n++)$('limit').add(new Option('Chapter '+n,n));
  $('limit').value=String(limit);
  $('scope').textContent=limit===1?'Answers use chapter 1 only.':limit?'Answers use chapters 1–'+limit+' only.':'Resume indexing to ask a question.';
  if(limit&&book.title===demoName&&book.revision===1&&limit<book.committed){
    $('scope').append(button('Read through chapter '+(limit+1)+' →',()=>{
      if(operation)return;
      $('limit').value=String(limit+1);$('limit').onchange();
    },'advance'));
  }
  const thread=$('thread');
  if(!limit){thread.append(el('p','This book is paused. Resume to finish the first chapter.'));return;}
  thread.append(el('p','Ask a question about the text through chapter '+limit+'. Select a citation to see the original words.'));
  if(book.title===demoName&&book.revision===1){
    thread.append(prompts(demos[limit-1]||[]));
  }
  const ch=book.chapters[limit-1],start=ch.start;
  let excerpt;
  try{excerpt=await request('openEvidence',{...scope(),start,end:Math.min(ch.end,start+135)});}
  catch(e){
    if(e.code!=='INVALID_OFFSETS')throw e;
    excerpt=await request('openEvidence',{...scope(),start,end:Math.min(ch.end,start+136)});
  }
  $('location').textContent='Chapter '+limit+' · Opening excerpt';
  $('passage').textContent=excerpt.quote+excerpt.after;$('passage').scrollTop=0;
  setCast(await request('characters',scope()));
}
$('limit').onchange=()=>{const n=+$('limit').value;run('limit','Updating reading limit…',()=>open(book,n));};
function index(type,data){
  run('index','Indexing chapters…',async()=>{
    const before=book;
    try{
      const result=await request(type,data);
      await library();
      if(result?.bookId)await open(result,type==='resumeBook'?limit:1);
      if(result?.cancelled)message('Indexing stopped. Resume from the last saved chapter.');
    }catch(e){
      await library();
      await open(books.find(b=>b.bookId===before?.bookId),limit);
      throw e;
    }
  });
}
$('resume').onclick=()=>index('resumeBook',edition());
$('demo').onclick=$('sample').onclick=()=>index('importBook',{title:demoName,text:demo});
$('remove').onclick=()=>{
  const root=details('Remove book?');
  root.append(el('p','Remove “'+book.title+'” and its local index and notes from this library?'),
    button('Keep book',()=>$('details').close()),button('Remove book',()=>{
      $('details').close();
      run('delete','Removing book…',async()=>{
        await request('deleteBook',edition());await library();await open(books[0]);
      });
    },'primary'));
};
function resetPreview(){
  boundaries=[];$('boundaries').hidden=true;$('chapters').replaceChildren();
  $('detection').replaceChildren();$('detection').hidden=true;
  $('length').textContent=number(raw.length)+' UTF-16 units';controls();
}
function importer(revision=false){
  editing=revision?edition():null;raw='';$('text').value='';$('file').value='';
  $('bookTitle').value=editing?book.title:'';$('importError').textContent='';
  $('importLabel').textContent=editing?'Replace the full text':'Import book';
  $('addBook').textContent=editing?'Save new revision':'Import book';
  resetPreview();$('importer').showModal();
}
$('import').onclick=$('paste').onclick=()=>importer();
$('revise').onclick=()=>importer(true);
$('text').oninput=()=>{raw=$('text').value;resetPreview();};
$('text').onpaste=e=>{
  const t=$('text');
  if(!e.clipboardData||t.selectionStart!==0||t.selectionEnd!==t.value.length)return;
  const data=e.clipboardData.getData('text/plain');
  if(!data)return;e.preventDefault();raw=data;t.value=data;resetPreview();
};
$('file').onchange=async()=>{
  const file=$('file').files[0];if(!file)return;
  run('file','Reading file…',async()=>{
    raw='';$('text').value='';resetPreview();
    try{raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer());}
    catch{throw Error('Use a readable UTF-8 text file.');}
    $('text').value=raw;
    if(!$('bookTitle').value.trim())$('bookTitle').value=file.name.replace(/\.txt$/i,'');
    resetPreview();
  });
};
function chapterRows(){
  const box=$('chapters');box.replaceChildren();$('boundaries').hidden=false;
  for(const [i,ch] of boundaries.entries()){
    const row=el('div',null,'chapter'),title=el('input'),offset=el('input'),sample=el('small');
    title.value=ch.title;title.setAttribute('aria-label','Chapter '+(i+1)+' title');title.oninput=()=>ch.title=title.value;
    offset.type='number';offset.min=0;offset.max=raw.length-1;offset.value=ch.start;offset.disabled=i===0;
    offset.setAttribute('aria-label','Chapter '+(i+1)+' start');
    const refresh=()=>sample.textContent=raw.slice(ch.start,ch.start+68).replace(/\s+/g,' ');
    offset.oninput=()=>{ch.start=offset.valueAsNumber;refresh();};refresh();
    const join=button('Join',()=>{boundaries.splice(i,1);chapterRows();});
    join.title='Merge with previous chapter';join.disabled=i===0;
    row.append(title,offset,join,sample);box.append(row);
  }
  controls();
}
function chapterOrdinal(title){
  const token=/^chapter\s+(\d+|[ivxlcdm]+)(?=$|[\s.:)—–-])/i.exec(title)?.[1].toUpperCase();
  if(!token)return null;
  if(/^\d+$/.test(token))return Number(token);
  if(!/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(token))return null;
  const values={I:1,V:5,X:10,L:50,C:100,D:500,M:1000};
  return Array.from(token,(x,i)=>values[x]<values[token[i+1]]?-values[x]:values[x]).reduce((a,b)=>a+b,0);
}
function numberedChapters(suggestions){
  // A run of explicit chapter headings outweighs a page number or a licence section.
  // Change only the suggested cuts. The full source, including front and back matter, stays intact.
  let previous=null,runLength=0;
  for(const {title} of suggestions){
    const n=chapterOrdinal(title);
    if(n==null)continue;
    runLength=previous!==null&&n===previous+1?runLength+1:1;
    previous=n;
    if(runLength>=3){
      const keep=suggestions.filter(c=>/^(chapter|prologue|epilogue)\b/i.test(c.title));
      return keep.map((c,i)=>({...c,number:i+1,start:i?c.start:0,end:keep[i+1]?.start??raw.length}));
    }
  }
  return suggestions;
}
$('preview').onclick=()=>run('preview','Detecting chapters…',async()=>{
  const {chapters}=await request('previewBook',{text:raw});
  boundaries=numberedChapters(chapters);
  const info=$('detection');
  info.replaceChildren();info.hidden=boundaries.length===chapters.length;
  if(!info.hidden){
    info.append('Found '+boundaries.length+' sections using chapter headings. All original text is included. ',
      button('Restore all '+chapters.length+' suggestions',()=>{
        boundaries=chapters;info.hidden=true;chapterRows();
      }));
  }
  chapterRows();
});
$('split').onclick=()=>{
  const caret=$('text').selectionStart;
  // The DOM normalises CRLF in textareas. Convert the caret back to the original file.
  let start=0;for(let i=0;i<caret;i++,start++)if(raw.slice(start,start+2)==='\r\n')start++;
  if(!start||start>=raw.length||boundaries.some(c=>c.start===start)){message('Select a new boundary inside the text.');return;}
  boundaries.push({title:'New chapter',start});boundaries.sort((a,b)=>a.start-b.start);chapterRows();
};
$('addBook').onclick=()=>{
  if(operation)return;
  const chapters=boundaries.map(({start,title})=>({start,title}));
  if(chapters.some((c,i)=>!Number.isInteger(c.start)||c.start>=raw.length||i&&chapters[i-1].start>=c.start||/[\uDC00-\uDFFF]/.test(raw[c.start]))){
    message('Chapter starts must increase and fall inside the text at a character boundary.');return;
  }
  const title=$('bookTitle').value.trim()||'Untitled book';
  $('importer').close();
  index(editing?'reviseBook':'importBook',{...editing,text:raw,title,chapters});
};
$('importer').onclose=()=>{if(operation==='preview')cancel();};
const refName=ref=>'Ch. '+ref.chapter+' · ¶ '+ref.paragraph;
function openRef({start,end},trigger,trace=null){
  run('source','Locating evidence…',async()=>{
    const part=await request('openEvidence',{...scope(),start,end});
    citation={start,end};
    $('traceBack').hidden=!trace;
    $('traceBack').textContent='';$('traceBack').onclick=null;
    if(trace){
      $('traceBack').textContent=(trace.person?.name||'Unresolved')+' · “'+trace.form+'” ↗';
      $('traceBack').onclick=()=>showProfile(trace.person);
    }
    for(const btn of document.querySelectorAll('.ref'))btn.setAttribute('aria-pressed',String(btn===trigger));
    const mark=el('mark',part.quote),node=$('passage');
    node.replaceChildren(part.before,mark,part.after);
    $('location').textContent=refName(part)+' · ['+start+', '+end+')';
    const note=book.annotations?.find(a=>a.start===start&&a.end===end)?.note||'';
    $('saved').textContent='';$('note').value=note;$('annotation').hidden=false;$('clearNote').hidden=!note;
    returnFocus=trigger;reading(true);
    node.scrollTop+=mark.getBoundingClientRect().top-node.getBoundingClientRect().top-50;
  });
}
function annotate(note){
  run('note','Saving note…',async()=>{
    if(!citation)return;
    const updated=await request('annotate',{...edition(),...citation,note});
    books=books.map(b=>b.bookId===updated.bookId?updated:b);book=updated;
    $('saved').textContent=note?'Saved':'Removed';$('note').value=note;$('clearNote').hidden=!note;
  });
}
$('saveNote').onclick=()=>annotate($('note').value.trim());
$('clearNote').onclick=()=>annotate('');
$('notes').onclick=()=>{
  const root=details('Notes through chapter '+limit);
  const list=(book.annotations||[]).filter(n=>n.chapter<=limit);
  if(!list.length)root.append(el('p','Open a citation to attach a private note to that excerpt.'));
  for(const ref of list)root.append(button(refName(ref)+' · '+ref.note,()=>{
    $('details').close();openRef(ref,$('notes'));
  }));
};
async function copy(text,trigger){
  try{
    await navigator.clipboard.writeText(text);
    trigger.textContent='Copied';
  }catch{
    const box=el('textarea');box.readOnly=true;box.rows=8;box.value=text;
    details('Copy answer').append(box);box.focus();box.select();
  }
}
function showAnswer(q,a){
  const thread=$('thread');
  if(!thread.querySelector('article'))thread.replaceChildren();
  const refs=[],seen=new Set();
  for(const r of [...(a.evidence||[]),...(a.claims||[]).flatMap(c=>c.evidence||[])]){
    if(!r||!Number.isInteger(r.start)||!Number.isInteger(r.end)||r.chapter>limit||r.end>book.chapters[limit-1].end)continue;
    const id=r.start+'-'+r.end;if(seen.has(id))continue;
    seen.add(id);refs.push(r);
  }
  const reply=el('article');
  reply.append(el('p',q,'question'),el('small',String(a.action||'Reply').replaceAll('_',' ').toLowerCase()+' · through chapter '+limit),
    el('p',a.text||'The available text does not establish an answer.','answer'));
  if(refs.length){
    const links=el('div',null,'links');
    for(const r of refs){
      const siblings=refs.filter(e=>e.chapter===r.chapter&&e.paragraph===r.paragraph).sort((a,b)=>a.start-b.start);
      const suffix=siblings.length>1?' ('+(siblings.indexOf(r)+1)+'/'+siblings.length+')':'';
      const link=button(refName(r)+suffix,()=>openRef(r,link),'ref');
      link.setAttribute('aria-pressed','false');link.title='Show passage · ['+r.start+', '+r.end+')';
      links.append(link);
    }
    reply.append(links);
  }
  const matches=[...new Set((a.identity?.ids||[]).map(id=>personMap.get(id)).filter(Boolean))];
  if(matches.length||a.identity?.note){
    const identity=el('div',null,'identity');
    // A path label can repeat the name already available as a profile button.
    const note=(a.identity?.note||'').split(' · ').filter(part=>!matches.some(p=>p.name===part)).join(' · ');
    if(note)identity.append(el('p',note));
    for(const p of matches)identity.append(profileLink(p,true));
    reply.append(identity);
  }
  const tools=el('div',null,'links');
  const text=[a.text,...refs.map(r=>book.title+' · '+refName(r)+' ['+r.start+', '+r.end+')')].join('\n');
  const copyButton=button('Copy answer',()=>copy(text,copyButton));
  tools.append(copyButton,button('Diagnostics',()=>{
    const root=details('Answer diagnostics');
    root.append(el('p',q),el('p','Offsets count UTF-16 units. Each range includes its start and excludes its end.'));
    for(const c of a.claims||[])if(c.text)root.append(el('p',c.text));
    root.append(el('pre',JSON.stringify(a,null,2)));
  },'diagnostics'));
  thread.querySelector('.prompts')?.remove();
  reply.append(tools);thread.append(reply);
  if(book.title===demoName&&book.revision===1&&limit>=2&&a.action==='ANSWER'&&a.values?.includes('Leo Park'))
    thread.append(prompts(['Where does he live?']));
  thread.scrollTop=thread.scrollHeight;
}
function ask(q){
  q=q.trim();if(!q||!limit)return;
  run('ask','Looking for evidence…',async()=>{
    const a=await request('askBook',{...scope(),question:q});
    if(a.bookId!==book.bookId||a.revision!==book.revision||a.limit!==limit)return;
    $('question').value='';showAnswer(q,a);
  }).then(()=>{if(!operation)$('question').focus();});
}
$('ask').onsubmit=e=>{e.preventDefault();ask($('question').value);};
$('question').oninput=controls;
$('question').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask($('question').value);}
};
run('load','Opening local bookshelf…',async()=>{
  const last=position();
  await library();
  const saved=books.find(b=>b.bookId===last?.bookId&&b.revision===last.revision);
  await open(saved||books[0],saved?last.limit:1);
});
})();
