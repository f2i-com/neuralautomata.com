(() => {
'use strict';
const $=id=>document.getElementById(id);
const el=(type,text,cls)=>{
  const node=document.createElement(type);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
};
const paths={
  chat:'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3H3V6a2 2 0 0 1 2-2Z M8 9h8 M8 13h5',
  ghost:'M4 20V11a8 8 0 0 1 16 0v9l-4-3-4 3-4-3-4 3Zm5-10v1m6-1v1',
  plus:'M5 12h14m-7-7v14',send:'M12 20V4m-7 7 7-7 7 7',close:'M6 6l12 12m0-12L6 18',
  menu:'M3 6h18M3 12h18M3 18h18',dots:'M5 11a1 1 0 1 0 .1 0M12 11a1 1 0 1 0 .1 0M19 11a1 1 0 1 0 .1 0',
  person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  memory:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  tune:'M3 7h4m4 0h10M7 5v4h4V5zM3 17h10m4 0h4m-8-2v4h4v-4z',
  transfer:'M7 3v16m-4-4 4 4 4-4m6 6V5m-4 4 4-4 4 4',
  tools:'M8 3h8m-6 0v7l-6 9a1.5 1.5 0 0 0 1.5 2h13a1.5 1.5 0 0 0 1.5-2l-6-9V3M8 14h8',
  book:'M12 6C9 4 5 4 2 4v15c3 0 7 0 10 2 3-2 7-2 10-2V4c-3 0-7 0-10 2v15',
  teach:'M3 18v3h4L21 7l-4-4L3 17zm11-12 4 4',
  source:'M9 15l6-6M6 13l-2 2a4 4 0 0 0 6 6l3-3M11 6l3-3a4 4 0 0 1 6 6l-2 2'
};
function icon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round',class:'ico','aria-hidden':true}))svg.setAttribute(k,v);
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',paths[name]);svg.append(path);return svg;
}
function button(text,onClick,cls='',glyph){
  const b=el('button',text,cls);b.type='button';b.onclick=onClick;
  if(glyph)b.prepend(icon(glyph));return b;
}
const group=(...nodes)=>{const x=el('div',null,'group');x.append(...nodes);return x;};
const label=(title,control)=>{const l=el('label',title);l.append(control);return l;};
const field=(value='',max=120)=>{const x=el('input');x.type='text';x.value=value;x.maxLength=max;x.autocomplete='off';return x;};
const select=(items,current)=>{
  const sel=el('select');
  for(const [k,v] of Object.entries(items))sel.add(new Option(v,k));
  if(current!=null)sel.value=current;return sel;
};
const pretty=s=>String(s??'').replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
for(const b of document.querySelectorAll('[data-icon]'))b.prepend(icon(b.dataset.icon));
const modal=$('panel'),main=$('app'),content=$('content');
modal.addEventListener('cancel',e=>{if(blocked)e.preventDefault();});
const worker=window.createChatWorker?window.createChatWorker():new Worker('worker.js');
const ownerKey='nca26.chat.localUser';
function initialOwner(){try{return localStorage.getItem(ownerKey)||'Me';}catch{return 'Me';}}
let me=initialOwner(),temp=false,s=null,active=null,serial=0,blocked=false,policy='rules',writer='template';
function message(text=''){
  for(const id of ['problem','alert']){
    const target=$(id),show=(id==='problem')===modal.open&&!!text;
    target.hidden=!show;target.textContent=show?text:'';
  }
}
function open(title,...children){
  message();$('heading').textContent=title;content.replaceChildren(...children);
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;$('close').focus();
}
$('close').onclick=()=>modal.close();
modal.onclose=()=>{if(!modal.open){content.replaceChildren();$('heading').textContent='';}};
function confirmAction(title,text,action,fn,danger=false){
  open(title,el('p',text),group(button('Cancel',()=>modal.close()),button(action,fn,danger?'danger':'primary')));
}
function rpc(type,args={}){
  if(active)throw Error('Still waiting for a reply.');
  return new Promise((resolve,reject)=>{
    const requestId=++serial;
    active={requestId,type,resolve,reject};
    worker.postMessage({requestId,type,owner:me,workspace:'local',temporary:temp,sessionId:s?.sessionId,revision:s?.revision,...args});
  });
}
worker.onmessage=({data:m})=>{
  if(!active||m.requestId!==active.requestId||m.progress)return;
  const request=active;active=null;
  if(m.error)request.reject(Error(m.error));else request.resolve(m.result);
};
worker.onerror=()=>{
  const reason='The local engine stopped. Reopen the offline file to retry.';
  active?.reject(Error(reason));active=null;message(reason);
};
function controls(){
  $('send').disabled=!s||blocked||!$('input').value.trim();
  $('input').readOnly=blocked||!s;
}
function lock(mode){
  blocked=!!mode;controls();
  $('close').disabled=blocked;
  $('working').hidden=!blocked||!modal.open;
  $('working').textContent=mode==='importBook'?'Indexing chapters…':mode==='import'?'Saving locally…':blocked?'Working locally…':'';
  $('send').hidden=mode==='ask';$('stop').hidden=mode!=='ask';
  for(const node of [main,content]){
    node.setAttribute('aria-busy',String(blocked));
    for(const control of node.querySelectorAll('button,select,input,textarea')){
      if(control===$('stop')||control===$('send')||control===$('input'))continue;
      if(blocked&&!control.disabled){control.disabled=true;control.dataset.lock='';}
      else if(!blocked&&'lock' in control.dataset){control.disabled=false;delete control.dataset.lock;}
    }
  }
}
async function run(mode,fn){
  if(blocked)return false;
  lock(mode);message();
  try{await fn();return true;}
  catch(e){
    if(s)$('voice').value=s.profile.id;
    if(!s)open('Local storage unavailable',el('p','You can use a temporary chat until you reload this page.'),button('Start temporary chat',()=>load('Me',true),'primary'));
    message(e.message);return false;
  }finally{lock(null);}
}
$('stop').onclick=()=>{
  if(active?.type==='ask')worker.postMessage({type:'cancel',requestId:++serial,cancelId:active.requestId,owner:me,temporary:temp,workspace:'local',sessionId:s?.sessionId});
};
function apply(snapshot,nextTemp=temp){
  const different=s?.sessionId!==snapshot.sessionId||me!==snapshot.owner||nextTemp!==temp||JSON.stringify(s?.attachment)!==JSON.stringify(snapshot.attachment);
  s=snapshot;me=s.owner;temp=nextTemp;
  if(!temp&&s.persistent)try{localStorage.setItem(ownerKey,me);}catch{}
  if(different){$('input').value='';$('input').style.height='';}
  modal.close();content.replaceChildren();$('heading').textContent='';render();
}
function change(type,args={},after){
  return run(type,async()=>{
    const snapshot=await rpc(type,args);
    apply(snapshot,args.temporary??temp);
    if(after)after();
  });
}
function load(owner=me,temporary=temp,type='load'){
  return change(type,{owner,temporary,sessionId:undefined,revision:undefined});
}
function startTemp(){
  return load(me,true);
}
function sessionButtons(node){
  for(const chat of s.sessions){
    const b=button(null,()=>change('resume',{sessionId:chat.id}),'session','chat');
    b.append(el('span',chat.title||'New chat'));b.title=chat.title||'New chat';
    b.setAttribute('aria-current',String(chat.id===s.sessionId));node.append(b);
  }
  if(!s.sessions.length)node.append(el('small','No chats yet.'));
}
function menu(){
  open('Chats',group(button('New chat',()=>change('new'),'primary','plus'),
    button(temp?'Leave temporary chat':'Temporary chat',()=>temp?load(me,false):startTemp(),'','ghost')),
    el('h3','Resume'));
  sessionButtons(content);
  content.append(el('hr'),button('User · '+me,account,'','person'),button('Experiment settings',settings,'','tools'),button('Import & export',transfer,'','transfer'));
}
function account(){
  const id=field(me,48);id.id='userName';
  open('Local user',el('p','Use a separate name for each person. Anyone with access to this browser can switch users.'),
    label('User name',id),button('Switch user',()=>{
      if(!id.value.trim())return message('Enter a user name.');
      load(id.value.trim(),false);
    },'primary'),
    button('Erase this user’s data',()=>confirmAction('Erase '+me+'?',s.sessions.length+' chats, '+s.memories.length+' memory records and '+s.lessons.length+' lessons, along with all chat books in this space, will be removed. Your own exported files stay on your device.','Erase user',()=>change('erase'),true),'danger'));
}
function chatOptions(){
  open('Chat options',el('p',s.persistent?'This chat is kept in this browser. Clearing site data can remove it.':'This chat will be lost on reload.'),
    button('Reload current user',()=>load(),'','chat'),
    button('Import & export',transfer,'','transfer'),
    button('Delete chat',()=>{
      const linked=s.memories.filter(m=>m.sessionId===s.sessionId);
      confirmAction('Delete this chat?','This removes the whole session, including hidden book messages, '+linked.length+' linked memory records, pending proposals and dependent replies. Your other sessions and lessons stay in this browser.','Delete chat',()=>change('delete'),true);
    },'danger'));
}
function settings(){
  const policyBox=select({rules:'Rules',context:'Context',last:'Last message',grid:'Cellular grid',local:'Independent cells'},policy);
  const writerBox=select({template:'Template',retrieval:'Retrieval',learned:'Learned'},writer);
  open('Experiment settings',el('p','Compare how the next message is interpreted and written. Open a reply’s diagnostics to inspect the plan.'),
    label('Policy',policyBox),label('Writer',writerBox),
    button('Apply settings',()=>{policy=policyBox.value;writer=writerBox.value;modal.close();render();},'primary'));
}
function profile(){
  const p=s.profile;
  open(p.name,el('p','Personality · Revision '+p.revision+' · Changing voice keeps your reviewed facts.'));
  for(const [name,value] of Object.entries(p.traits)){
    const row=el('div',null,'meter'),bar=el('progress');bar.value=value;bar.max=1;bar.setAttribute('aria-label',pretty(name));
    row.append(el('span',pretty(name)),bar,el('small',Math.round(value*100)+'%'));content.append(row);
  }
  for(const [name,value] of Object.entries(p.preferences))content.append(el('small',pretty(name)+' · '+(value?'Yes':'No')));
  content.append(button('Import & export',transfer,'','transfer'));
  if(s.canUndoProfile)content.append(button('Undo personality change',()=>change('undoProfile')));
}
function transfer(){
  const kind=select({profile:'Personality only',memories:'Selected memories',history:'Chat history'});
  const choices=el('div',null,'section');choices.hidden=true;
  const checks=[];
  for(const m of s.memories.filter(m=>m.status==='current')){
    const check=el('input');check.type='checkbox';check.value=m.id;
    const l=label('',check);l.append(fact(m));l.className='check';choices.append(l);checks.push(check);
  }
  if(!checks.length)choices.append(el('p','No current memories to export.'));
  kind.onchange=()=>{choices.hidden=kind.value!=='memories';};
  const file=el('input');file.type='file';file.id='bundle';file.accept='.json,application/json';
  open('Import & export',el('p','Personality files contain style settings. They exclude your chats and memories.'),
    label('Export',kind),choices,button('Download JSON',()=>run('export',async()=>{
      const ids=checks.filter(c=>c.checked).map(c=>c.value);
      if(kind.value==='memories'&&!ids.length)throw Error('Choose at least one saved fact.');
      const {data}=await rpc('export',{kind:kind.value,ids});
      const a=el('a');a.download='Language-NCA-'+kind.value+'.json';
      a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }),'primary','transfer'),
    label('Import a JSON file',file),
    button('Preview import',()=>run('preview',async()=>{
      if(!file.files.length)throw Error('Choose a JSON file.');
      if(file.files[0].size>8*1024*1024)throw Error('Choose a JSON file up to 8 MiB.');
      const data=new TextDecoder('utf-8',{fatal:true}).decode(await file.files[0].arrayBuffer());
      const {summary,changes}=await rpc('preview',{data});
      if(!modal.open||!file.isConnected)return;
      open('Review import',el('pre',typeof summary==='string'?summary:JSON.stringify(summary,null,2)),
        ...(changes||[]).map(c=>el('small',pretty(c.field)+' · '+(c.before??'New')+' → '+c.after)),
        group(button('Cancel',transfer),button('Import',()=>change('import',{data}),'primary')));
    })));
}
const titleOf=m=>m.subject==='user'?(m.relation==='lives in'?'You live in':'Your '+m.relation):m.subject+' '+m.relation;
const fact=m=>titleOf(m)+' · '+m.value;
const folded=t=>t.normalize('NFC').toLowerCase();
const linked=m=>s.memories.filter(other=>folded(other.subject)===folded(m.subject)&&folded(other.relation)===folded(m.relation));
const current=m=>linked(m).find(other=>other.status==='current');
function sourceTurn(entry){
  const id=entry.turnId||entry.sourceTurnId||entry.source?.turnId||entry.sourceId;
  return s.history.find(t=>t.id===id);
}
function inspectMemory(m){
  open('Memory history',el('p',titleOf(m)));
  for(const row of linked(m)){
    const x=el('div',null,'section');
    x.append(el('small',pretty(row.status)),el('strong',row.value));
    const original=sourceTurn(row);
    if(original||row.sourceText)x.append(el('p',original?.text||row.sourceText));
    const detail=el('details');detail.append(el('summary','Record details'),el('pre',JSON.stringify(row,null,2)));
    x.append(detail);content.append(x);
  }
}
function edit(m,approval=false){
  const value=field(m.value,2048);value.id='value';
  const previous=current(m);
  open(approval?'Review proposal':'Correct fact',
    el('p',previous?'This replaces “'+previous.value+'”. You can inspect earlier versions in memory history.':'Confirm this value for '+me+'.'),
    label(titleOf(m),value),button(approval?'Approve':'Save correction',()=>{
      if(!value.value.trim())return message('Enter a value.');
      change(approval?'approve':'correct',{id:m.id,value:value.value.trim()});
    },'primary'));value.focus();value.select();
}
function forget(m){
  const c=el('input');c.type='checkbox';
  const l=label('',c);l.className='check';l.append('Also remove linked messages and replies');
  open('Forget this fact?',el('strong',fact(m)),
    el('p','This removes every version of this fact and any matching proposals. Existing downloads stay unchanged. Messages stay visible unless you remove them below.'),
    l,group(button('Cancel',()=>modal.close()),button('Forget',()=>change('forget',{id:m.id,removeSource:c.checked}),'danger')));
}
function memoryCard(m,pending=false){
  const card=el('div',null,'section'+(pending?' green':''));
  card.append(el('small',titleOf(m)),el('strong',m.value));
  if(pending){
    const prior=current(m),turn=sourceTurn(m);
    if(prior)card.append(el('p','Replaces “'+prior.value+'”'));
    if(turn||m.sourceText)card.append(el('small','“'+(turn?.text||m.sourceText)+'”'));
    card.append(group(button('Approve',()=>change('approve',{id:m.id}),'primary action'),
      button('Edit',()=>edit(m,true),'action'),button('Dismiss',()=>change('reject',{id:m.id}),'plain action')));
  }else{
    card.append(group(button('History',()=>inspectMemory(m),'tiny'),
      button('Correct',()=>edit(m),'tiny'),
      button('Retract',()=>confirmAction('Retract this fact?',fact(m)+' will be marked as retracted. Its history stays available.','Retract',()=>change('retract',{id:m.id})),'tiny'),
      button('Forget',()=>forget(m),'tiny danger')));
  }
  return card;
}
function memory(target){
  const live=s.memories.filter(m=>m.status==='current');
  const past=s.memories.filter(m=>m.status!=='current'&&!current(m));
  if(target===$('desk')){
    const h=el('h2','Memory','row');h.prepend(icon('memory'));
    target.replaceChildren(h);
  }
  if(s.attachment){
    target.append(el('h3','Book discussion','overline'),el('strong',s.attachment.title),el('small','Through chapter '+s.attachment.limit),
      el('p','Personal facts and lessons are separate from this discussion.'),button('Manage book',books,'','book'),button('Detach book',()=>change('attach',{attachment:null})));
    return;
  }
  if(s.pending.length){
    target.append(el('h3','Review · '+s.pending.length,'overline'));
    for(const m of s.pending)target.append(memoryCard(m,true));
  }
  target.append(el('h3','Saved facts · '+live.length,'overline'));
  if(!live.length)target.append(el('p','No saved facts yet. Approve a proposal to remember it here.'));
  for(const m of live)target.append(memoryCard(m));
  if(past.length){
    const older=el('details');older.append(el('summary','Past records · '+past.length));
    for(const m of past)older.append(el('p',fact(m)),group(button('History',()=>inspectMemory(m),'tiny'),button('Forget',()=>forget(m),'tiny danger')));
    target.append(older);
  }
  target.append(el('h3','Lessons · '+s.lessons.length,'overline'));
  if(!s.lessons.length)target.append(el('p','Teach a phrase and choose how the bot should respond.'));
  for(const l of s.lessons){
    const lesson=el('div',null,'section');
    lesson.append(el('small',pretty(l.primary)),el('strong','“'+l.phrase+'”'),button('Undo lesson',()=>change('undo',{id:l.id})));
    target.append(lesson);
  }
  target.append(button('Teach a phrase',teach,'','teach'));
}
function inspector(){
  open('Memory · '+me);memory(content);
}
function teach(){
  const phrase=field('',240),primary=select({celebrate:'Celebrate',greet:'Greet',empathise:'Empathise',acknowledge:'Acknowledge',close:'Close'});
  phrase.placeholder='e.g. Blue lantern rising';
  const note=el('textarea');note.rows=4;note.placeholder='Mira lives in York. Orla trusts Mira.';
  open('Teach the bot',el('p','Choose a social response for a phrase. A lesson cannot enable advice or follow-up questions. You can undo it in Memory.'),
    label('When I say',phrase),button('Use example phrase',()=>{phrase.value='Blue lantern rising';phrase.focus();},'tiny'),label('How to respond',primary),
    button('Review lesson',()=>{
      const lesson={phrase:phrase.value.trim(),primary:primary.value};
      if(!lesson.phrase)return message('Enter a phrase.');
      confirmAction('Review lesson','“'+lesson.phrase+'” → '+pretty(lesson.primary)+' for '+me+'.','Teach',()=>change('lesson',{lesson}),false);
    },'primary'),el('h3','Teach from text'),
    label('Paste a note to propose facts for review.',note),button('Use example note',()=>{note.value=note.placeholder;note.focus();},'tiny'),el('small','After approving the example facts, ask “Where does the person Orla trusts live?”'),
    button('Find facts',()=>{
      if(!note.value.trim())return message('Enter a note.');
      change('teachText',{text:note.value},inspector);
    }));
}
const demo='Chapter 1\n\nDr. Mira Vale owns the lighthouse. Her friends call her Pip.\n\nChapter 2\n\nPip trusts Leo Park. Leo Park lives in Hobart.\n\nChapter 3\n\nSam Vale arrived. He lives in Perth.';
function chapterOrdinal(title){
  const token=/^chapter\s+(\d+|[ivxlcdm]+)(?=$|[\s.:)—–-])/i.exec(title)?.[1].toUpperCase();
  if(!token)return null;
  if(/^\d+$/.test(token))return Number(token);
  if(!/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(token))return null;
  const values={I:1,V:5,X:10,L:50,C:100,D:500,M:1000};
  return Array.from(token,(x,i)=>values[x]<values[token[i+1]]?-values[x]:values[x]).reduce((a,b)=>a+b,0);
}
function numberedChapters(suggestions,raw){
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

function bookLimit(book){
  const count=book.committed??book.chapters.length;
  const same=s.attachment?.bookId===book.bookId&&s.attachment?.revision===book.revision;
  const limit=select(Object.fromEntries(Array.from({length:count},(_,i)=>[i+1,'Chapter '+(i+1)])),same?s.attachment.limit:1);
  limit.id='limit';
  open(book.title,el('p','Edition '+book.revision+' · '+count+' chapters. Replies that use later chapters will be hidden.'),
    label('Read through',limit),group(button('Back',books),button(same?'Update limit':'Attach book',()=>{
      const {bookId,title,revision}=book;
      change('attach',{attachment:{bookId,title,revision,limit:+limit.value}});
    },'primary')));
}
function books(){
  run('listBooks',async()=>{
    const {books}=await rpc('listBooks');
    const file=el('input');file.type='file';file.accept='.txt,text/plain';file.id='bookFile';
    const text=el('textarea');text.rows=4;text.placeholder='Or paste chapters here';
    const title=field('',160);title.placeholder='Untitled book';
    const reader=el('a','Open the separate Book Mode reader');reader.href='../book/Language%20NCA%202.6.html';reader.target='_blank';reader.rel='noopener';
    open('Books',el('p','This shelf is separate from Book Mode. Questions use only chapters you choose. Book text stays separate from personal facts.'));
    if(s.attachment)content.append(button('Detach book',()=>change('attach',{attachment:null})));
    for(const b of books)if(b.committed)content.append(button(b.title+' · '+b.committed+' chapters',()=>bookLimit(b),'','book'));
    const add=(sample=false)=>run('importBook',async()=>{
      const source=file.files[0];
      const raw=sample?demo:source?new TextDecoder('utf-8',{fatal:true}).decode(await source.arrayBuffer()):text.value;
      if(!raw.trim())throw Error('Choose a UTF-8 text file or paste a book.');
      const name=sample?'The lighthouse keeper':title.value.trim()||source?.name||'Untitled book';
      if(!modal.open)return;
      const preview=await rpc('previewBook',{text:raw});
      if(!modal.open)return;
      const chapters=numberedChapters(preview.chapters,raw);
      const b=await rpc('importBook',{text:raw,title:name,chapters});
      if(modal.open)bookLimit(b);
    });
    content.append(button('Try The lighthouse keeper',()=>add(true),'','book'),
      label('Book title',title),label('Import a UTF-8 text file',file),text,
      button('Import book',()=>add(),'primary'),reader);
  });
}
function bookRefs(plan){
  if(!s.attachment||!plan.book)return [];
  const seen=new Set();
  return [...(plan.book.evidence||[]),...(plan.book.claims||[]).flatMap(c=>c.evidence||[])].filter(r=>{
    if(!r||!Number.isInteger(r.start)||!Number.isInteger(r.end)||r.chapter>s.attachment.limit)return false;
    const id=r.start+'-'+r.end;
    if(seen.has(id))return false;
    seen.add(id);return true;
  });
}
function excerpt(ref){
  run('openEvidence',async()=>{
    const part=await rpc('openEvidence',{...s.attachment,start:ref.start,end:ref.end});
    const quote=el('blockquote');
    quote.append(part.before,el('mark',part.quote),part.after);
    open(s.attachment.title,el('small','Chapter '+part.chapter+' · Paragraph '+part.paragraph),quote,
      el('small','Through chapter '+s.attachment.limit+' · Edition '+s.attachment.revision));
  });
}
function sources(plan){
  open('Sources');
  for(const e of plan.evidence||[]){
    const m=s.memories.find(f=>f.id===e.memoryId);
    const t=sourceTurn(e);
    if(m)content.append(el('small','Reviewed fact · '+pretty(m.status)),el('strong',fact(m)));
    if(t&&!t.forgotten)content.append(el('small','Message '+(s.history.indexOf(t)+1)),el('blockquote',t.text));
    else if(m?.sourceText)content.append(el('blockquote',m.sourceText));
    else if(!m)content.append(el('small','Original message unavailable in the current chat.'));
  }
}
function reply(turn){
  const user=turn.role==='user',x=el('article',null,user?'user':'assistant');
  const text=el('div',turn.text,'message');
  if(user){x.append(text);return x;}
  const avatar=el('div',null,'avatar'),body=el('div');
  const voice=s.profiles.find(p=>p.id===turn.profileId);
  avatar.append(icon('chat'));
  body.append(el('strong',turn.imported?'Imported reply':turn.plan?.book?'Book reader':voice?.name||'Assistant'),text);
  const plan=turn.plan;
  if(plan){
    const row=group();
    if(plan.book){
      for(const ref of bookRefs(plan))row.append(button('Ch. '+ref.chapter+' · ¶ '+ref.paragraph,()=>excerpt(ref),'tiny ref','book'));
    }else if(plan.evidence?.length)row.append(button(plan.evidence.length===1?'Source':plan.evidence.length+' sources',()=>sources(plan),'tiny ref','source'));
    row.append(button('Diagnostics',()=>open('Reply diagnostics',
      el('strong',pretty(plan.primary)),el('p',[plan.policy,plan.writer].filter(Boolean).map(pretty).join(' · ')),
      el('p','Decision by '+(plan.selectedBy||'—')+' · Suggested action '+(plan.suggestion?.primary||'—')),
      el('p','Lesson adapter '+(plan.adapter?.used?'used':'unused')+' · Weight norm '+(Number.isFinite(plan.adapter?.norm)?plan.adapter.norm.toFixed(4):'—')),
      el('pre',JSON.stringify(plan,null,2))),'tiny','tools'));
    body.append(row);
  }
  x.append(avatar,body);return x;
}
function history(n=80){
  const log=$('history'),stream=$('stream');
  log.replaceChildren();
  if(n<s.history.length)log.append(button('Earlier messages',()=>history(n+80)));
  for(const t of s.history.slice(-n))log.append(reply(t));
  $('start').hidden=!!s.history.length;
  if(n===80)stream.scrollTop=stream.scrollHeight;
  else stream.scrollTop=0;
}
function render(){
  $('sessions').replaceChildren();sessionButtons($('sessions'));
  $('voice').replaceChildren(...s.profiles.map(p=>new Option(p.name,p.id)));
  $('voice').value=s.profile.id;
  $('who').textContent='· '+me;
  $('account').replaceChildren(icon('person'),el('span',me,'truncate'));
  $('temporary').replaceChildren(icon('ghost'),temp?'Leave temporary chat':'Temporary chat');
  $('storage').textContent=s.persistent?'Saved in this browser':temp?'Temporary · Clears on reload':'Storage unavailable · Clears on reload';
  $('storage').classList.toggle('temp',!s.persistent);
  $('review').hidden=!s.pending.length;
  $('review').textContent='Review '+s.pending.length+' suggested '+(s.pending.length===1?'memory':'memories');
  const a=s.attachment;
  $('reader').replaceChildren();$('reader').hidden=!a;
  $('books').classList.toggle('attached',!!a);
  $('input').placeholder=a?'Ask about the book…':'Write a message…';
  $('input').setAttribute('aria-label',a?'Ask about the book':'Message');
  $('teach').hidden=!!a;
  $('foot').textContent=a?'Personal memory is separate. Detach the book to return to your chat.':
    'Offline experiment · '+pretty(policy)+' / '+pretty(writer)+' · Replies can be wrong.';
  $('start').querySelector('h1').replaceChildren(a?'What would you like to know':'What’s on your mind',el('span','?'));
  $('start').querySelector('p').textContent=a?'Ask about events or characters through chapter '+a.limit+'.':'Try a short conversation. You choose which facts to remember.';
  $('news').hidden=$('preference').hidden=!!a;
  $('read').replaceChildren(icon('book'),a?'Manage book':'Discuss a book');
  $('sample')?.remove();
  if(a){
    const badge=button(null,books,'','book');
    badge.append(el('span',a.title+' · Through chapter '+a.limit,'truncate'));$('reader').append(badge);
    if(a.title==='The lighthouse keeper'){
      const q=a.limit===1?'Who is Pip?':'Who does Dr. Vale trust?';
      const sample=button(q,()=>draft(q));sample.id='sample';$('examples').prepend(sample);
    }
  }
  memory($('desk'));history();
}
function resize(){
  const box=$('input');box.style.height='';box.style.height=(box.scrollHeight+2)+'px';controls();
}
function draft(text){$('input').value=text;resize();$('input').focus();}
$('ask').onsubmit=async e=>{
  e.preventDefault();
  const text=$('input').value.trim();if(blocked||!s||!text)return;
  const turnId=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  if(await change('ask',{message:text,policy,writer,turnId})){
    draft('');$('stream').scrollTop=$('stream').scrollHeight;
  }
};
$('input').oninput=resize;
$('input').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('ask').requestSubmit();}
};
$('new').onclick=()=>change('new');
$('temporary').onclick=()=>temp?load(me,false):startTemp();
$('menu').onclick=menu;$('more').onclick=chatOptions;
$('transfer').onclick=transfer;$('settings').onclick=settings;$('account').onclick=account;
$('voice').onchange=()=>change('persona',{profileId:$('voice').value});
$('profile').onclick=profile;$('teach').onclick=teach;
$('books').onclick=$('read').onclick=books;
$('review').onclick=$('inspector').onclick=inspector;
$('news').onclick=()=>draft('I scored nine out of ten!');
$('preference').onclick=()=>draft('Remember that I prefer short answers.');
load();
})();
