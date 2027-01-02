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
  growth:'M3 18l7-8 4 4 7-9m-6 0h6v6M3 21h18',
  arrow:'M4 12h15m-6-6 6 6-6 6',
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
const ownerKey='nca211.chat.localUser';
function initialOwner(){try{return localStorage.getItem(ownerKey)||'Me';}catch{return 'Me';}}
let me=initialOwner(),temp=false,s=null,active=null,serial=0,blocked=false,policy='rules',writer='template',semantic=false;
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
  if(s&&(me!==snapshot.owner||temp!==nextTemp))semantic=false;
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
  if(!s.attachment)content.append(button('Learning',learning,'','growth'));
  content.append(el('hr'),button('User · '+me,account,'','person'),button('Experiment settings',settings,'','tools'),button('Import & export',transfer,'','transfer'));
}
function account(){
  const id=field(me,48);id.id='userName';
  open('Local user',el('p','Use a separate name for each person. Anyone with access to this browser can switch users. Data is stored separately in LanguageNCA-Chat-211.'),
    label('User name',id),button('Switch user',()=>{
      if(!id.value.trim())return message('Enter a user name.');
      load(id.value.trim(),false);
    },'primary'),
    button('Erase this user’s data',()=>confirmAction('Erase '+me+'?',s.sessions.length+' chats, '+s.memories.length+' memory records and '+s.lessons.length+' lessons and '+patterns().length+' wording examples, along with all chat books in this space, will be removed. Your own exported files stay on your device.','Erase user',()=>change('erase'),true),'danger'));
}
function chatOptions(){
  open('Chat options',el('p',s.persistent?'This chat is kept in this browser (IndexedDB LanguageNCA-Chat-211). Clearing site data can remove it.':'This chat will be lost on reload.'),
    button('Reload current user',()=>load(),'','chat'),
    button('Import & export',transfer,'','transfer'),
    button('Delete chat',()=>{
      const linked=s.memories.filter(m=>m.sessionId===s.sessionId);
      confirmAction('Delete this chat?','This removes the session, hidden book messages, '+linked.length+' linked memory records, lessons taught from this chat, pending proposals and dependent replies. Other chats stay in this browser.','Delete chat',()=>change('delete'),true);
    },'danger'));
}
function settings(){
  const matching=matchSetting();
  const policyBox=select({rules:'Rules',context:'Context',last:'Last message',grid:'Cellular grid',local:'Independent cells'},policy);
  const writerBox=select({template:'Template',retrieval:'Retrieval',learned:'Learned',decoder:'Project decoder'},writer);
  open('Experiment settings',el('p','Compare how the next message is interpreted and written. Open a reply’s diagnostics to inspect the plan.'),
    label('Policy',policyBox),label('Writer',writerBox),matching,
    el('small','Language NCA 2.11 uses the frozen 2.9 MiniLM encoder with a contradiction-aware pair verifier, multi-lesson scope-bleed protection, and reversible event vs. situation scope per lesson. Approved social responses only.'),
    button('Apply settings',()=>{policy=policyBox.value;writer=writerBox.value;semantic=$('semanticMode').checked;modal.close();render();},'primary'));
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
      const a=el('a');a.download='Language-NCA-211-'+kind.value+'.json';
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
    if(m.patternId)card.append(el('small','From a learned wording example'));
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
const patterns=()=>s.patterns||[];
const suggestions=()=>s.suggestions||[];
const actions={celebrate:'Celebrate',greet:'Greet',empathise:'Empathise',acknowledge:'Acknowledge',close:'Close'};
const scopeLabels={event:'Event only (strict time)',situation:'Reusable situation (time-shift OK)'};
const scopeShort={event:'Event scope',situation:'Situation scope'};
const relations={'lives in':'lives in',trusts:'trusts',helps:'helps',follows:'follows'};
const precision=n=>Number.isFinite(n)?Number(n.toFixed(4)).toLocaleString('en',{maximumFractionDigits:4}):'—';
const sourceName=origin=>({chat:'Chat',note:'Note',manual:'Direct lesson'}[origin]||'Direct lesson');
function matchSetting(){
  const tick=el('input');tick.type='checkbox';tick.checked=semantic;tick.id='semanticMode';
  const tile=el('label',null,'toggleMeaning');
  tile.append(tick,el('strong','Use meaning matches in this tab'));
  return tile;
}
function meaning(lesson=null,other='',note=''){
  if(s.attachment)return;
  const phrase=field(lesson?.phrase||'I missed the express ferry home tonight.',240);
  const comparison=el('textarea');comparison.rows=2;comparison.maxLength=240;
  comparison.value=other||(lesson?'':'The fast boat home pulled out before I reached the dock this evening.');
  comparison.placeholder='Another way someone might put it';
  comparison.id='alternative';phrase.id='original';phrase.readOnly=!!lesson;
  const reaction=select(actions,lesson?.primary||'empathise');
  reaction.id='matchAction';reaction.disabled=!!lesson;
  const scopeBox=select(scopeLabels,lesson?.scope||'event');
  scopeBox.id='matchScope';
  const output=el('div',null,'pairOutput');output.setAttribute('aria-live','polite');
  const compare=button('Compare',()=>run('compareMeaning',async()=>{
    const body={phrase:phrase.value.trim(),primary:reaction.value,scope:scopeBox.value};
    const text=comparison.value.trim();
    const result=await rpc('compareMeaning',{id:lesson?.id,preview:body,text,scope:scopeBox.value});
    const summary=el('section',null,'matchBox '+(result.match?'matched':''));
    summary.append(el('strong',result.match?'Meaning match ('+scopeShort[scopeBox.value]+')':'No automatic match ('+scopeShort[scopeBox.value]+')'),
      el('p',result.match?'Eligible for “'+actions[body.primary]+'” if no safety or factual request takes priority.':result.reason||'No match'));
    const scores=el('div',null,'matchScores');
    for(const [k,n] of [['Shared wording',result.dice],['Context similarity',result.cosine],['2.11 Verifier',result.score]]){
      const x=el('div');x.append(el('strong',n.toFixed(2)),el('small',k));scores.append(x);
    }
    const scopeInfo=el('div',null,'scopeStrip');
    scopeInfo.append(
      el('span','Event scope: '+(result.eventMatch?'Match':(result.eventVeto||'Below cutoff'))),
      el('span','·'),
      el('span','Situation scope: '+(result.preferenceMatch?'Match':(result.preferenceVeto||'Below cutoff')))
    );
    summary.append(scores,scopeInfo,el('small','Cutoff '+result.cutoff.toFixed(2)+' · Local frozen MiniLM + 2.11 contradiction-aware verifier. Safety and factual checks always override.'));
    output.replaceChildren(summary);
    if(!lesson){
      const previous=s.lessons.find(l=>l.active&&l.phrase.trim().toLowerCase()===body.phrase.toLowerCase());
      if(previous)output.append(button('Open saved lesson',()=>meaning(previous,text)));
      else output.append(button('Save first phrase as a lesson',()=>change('lesson',{lesson:body},()=>{
        meaning(s.lessons.at(-1),text,'First phrase saved ('+scopeShort[body.scope]+'). Compare again or toggle scope anytime.');
      }),'primary'));
    }else{
      const row=group();
      if(scopeBox.value!==(lesson.scope||'event')){
        row.append(button('Save scope ('+scopeShort[scopeBox.value]+')',()=>change('setLessonScope',{id:lesson.id,scope:scopeBox.value},()=>{
          const updated=s.lessons.find(l=>l.id===lesson.id);
          meaning(updated,text,'Updated lesson scope to '+scopeShort[scopeBox.value]+'. Reversible anytime.');
        })));
      }
      const save=same=>change('teachMeaning',{id:lesson.id,text,same},()=>{
        const updated=s.lessons.find(l=>l.id===lesson.id);
        meaning(updated,text,same?'Added a matching example.':'Excluded that wording for this lesson.');
      });
      if(!result.veto)row.append(button('Teach same meaning',()=>save(true),'primary'));
      row.append(button('Teach different meaning',()=>save(false)));
      output.append(el('small','Your choice changes only this lesson and stays reversible in this browser.'),row);
    }
  }),'primary');
  compare.id='comparePair';
  const clear=()=>output.replaceChildren();
  comparison.oninput=phrase.oninput=reaction.onchange=scopeBox.onchange=clear;
  const g=group(compare);
  if(!lesson){
    for(const [caption,value] of [
      ['Reworded','The fast boat home pulled out before I reached the dock this evening.'],
      ['Time shift','I missed the express ferry home last night.'],
      ['Near miss','I nearly missed the express ferry tonight, but I made it aboard.'],
      ['Uncertain','My sister thinks I might miss the express ferry tonight.']
    ]){
      g.append(button(caption,()=>{comparison.value=value;clear();compare.click()},'tiny ref'));
    }
  }
  const controlsGrid=el('div',null,'scopeGrid');
  controlsGrid.append(label('Response',reaction),label('Lesson scope',scopeBox));
  open('Compare meaning',el('p','Try two messages. Event scope pins a lesson to its occurrence time; Situation scope transfers across pure time shifts while still blocking opposites, role swaps, near misses, and hearsay.'),
    label(lesson?'Saved lesson':'Original phrase',phrase),controlsGrid,label('Other wording',comparison),g,output);
  if(note)output.append(el('p',note,'why'));
  if(lesson){
    const start=button('Try in chat',()=>{
      if(!comparison.value.trim())return message('Enter a message first.');
      semantic=true;modal.close();render();draft(comparison.value);
    },'primary');
    content.append(group(start,button('Other lessons',learning)),el('small','Try in chat enables experimental matching in this tab. Turn it off anytime in Experiment settings.'));
    if(lesson.meanings?.length){
      content.append(el('h3','Your examples · '+lesson.meanings.length+' / 6','overline'));
      for(const r of lesson.meanings.slice().reverse()){
        const line=el('div',null,'meaningExample');
        line.append(el('strong',r.same?'Same':'Different'),el('span',r.text),button('Remove',()=>change('removeMeaning',{id:lesson.id,exampleId:r.id},
          ()=>meaning(s.lessons.find(l=>l.id===lesson.id),comparison.value,'Example removed.')),'tiny'));
        content.append(line);
      }
    }
  }else content.append(el('small','Nothing is saved until you approve a lesson. Comparisons run locally, using up to 62 word pieces per message.'));
}
function lessonCard(l,waiting=false){
  const card=el('div',null,'section lesson'+(waiting?' green':''));
  const status=l.active===false?' · Replaced':'';
  const curScope=l.scope==='situation'?'situation':'event';
  const badges=el('div',null,'actionRow');
  badges.append(el('span',actions[l.primary]||pretty(l.primary),'actionLabel'));
  if(!waiting){
    badges.append(el('span',scopeShort[curScope],'scopeBadge'+(curScope==='situation'?' situation':'')));
  }
  card.append(el('small',waiting?'Suggested response':sourceName(l.origin)+status),
    el('strong','“'+l.phrase+'”'),badges);
  if(waiting){
    if(l.sourceText)card.append(el('small',l.sourceText));
    card.append(group(button('Accept lesson',()=>change('acceptLesson',{id:l.id}),'primary action'),
      button('Dismiss',()=>change('rejectLesson',{id:l.id}),'plain action')));
  }else{
    const g=group();
    if(l.active!==false){
      const nextScope=curScope==='event'?'situation':'event';
      g.append(
        button('Test',()=>{modal.close();draft(l.phrase);},'tiny ref'),
        button('Switch to '+(nextScope==='situation'?'Situation':'Event'),()=>change('setLessonScope',{id:l.id,scope:nextScope},modal.open?learning:null),'tiny ref'),
        button('Change',()=>teach('phrase',{lesson:l}),'tiny')
      );
    }
    g.append(button('Undo lesson',()=>change('undo',{id:l.id},modal.open?learning:null),'tiny'));
    card.append(g);
  }
  if(!waiting&&l.active)card.append(button('Compare meaning',()=>meaning(l),'tiny ref','growth'),button('Forget phrase',()=>confirmAction('Forget phrase?', 'Remove all versions of this lesson and rebuild the personal weights. Original chat messages stay in their chats.', 'Forget',()=>change('forgetLesson',{id:l.id}),true),'tiny'));
  return card;
}
function meter(value,total,caption){
  const row=el('div',null,'score'),line=el('div',null,'spread');
  line.append(el('span',caption),el('strong',total?value+' / '+total:'—'));
  const track=el('progress');track.max=total||1;track.value=value||0;
  track.setAttribute('aria-label',caption);row.append(line,track);
  return row;
}
function progressCard(detailed=false){
  const report=s.learning||{},n=report.active||0;
  const box=el('div',null,'section progressCard'),heading=el('div',null,'spread');
  const title=el('strong','Learning','row');title.prepend(icon('growth'));
  heading.append(title,el('small',(report.updates||0)+' '+(report.updates===1?'update':'updates'),'updates'));
  box.append(heading);
  if(n){
    if(report.tested||detailed)box.append(meter(report.retained,report.tested,'Earlier examples retained'));
    if(detailed||!report.tested)box.append(meter(report.correct,n,'Correct examples'));
    if(detailed&&!report.tested)box.append(el('small','Add another example to test retention.'));
  }else box.append(el('small','Teach a response or wording to start tracking recall.'));
  if(detailed){
    const table=el('dl',null,'detailsGrid');
    for(const [name,value] of [
      ['Weight norm',precision(report.norm)],
      ['Last weight change',precision(report.change)],
      ['Active phrases',n-(report.skills||0)],
      ['Wording examples',report.skills??patterns().filter(p=>p.active!==false).length]
    ])table.append(el('dt',name),el('dd',value));
    box.append(table);
  }else{
    const recent=s.lessons.findLast(l=>l.active!==false);
    if(recent)box.append(el('small','“'+recent.phrase+'” → '+pretty(recent.primary)+' ('+(recent.scope==='situation'?'situation':'event')+')','recent'));
    const openButton=button('View learning',learning,'tiny ref detailsOpen');
    openButton.append(icon('arrow'));box.append(openButton);
  }
  return box;
}
function learning(){
  if(s.attachment)return;
  open('Learning · '+me,progressCard(true),
    el('small','Each lesson defaults to Event scope (strict occurrence time). Switch any lesson to Situation scope for reusable response preferences across time shifts—and toggle it back anytime.'),
    group(button('Compare meaning',()=>meaning(),'','growth'),button('Teach a phrase',()=>teach(),'primary','teach'),button('Read a note',()=>teach('note'),'','source'),button('Teach wording',()=>teach('pattern'),'','book')));
  if(suggestions().length)content.append(button('Review suggestions',inspector));
  content.append(el('h3','Response lessons · '+s.lessons.length,'overline'));
  if(!s.lessons.length)content.append(el('p','Try a phrase you use often. Choose how you’d like me to respond and whether it applies to one event or a reusable situation.'));
  const list=s.lessons.slice().reverse(),history=el('div',null,'lessonHistory');
  content.append(history);
  const more=button('Show earlier lessons',add);
  function add(){
    more.remove();
    for(const l of list.splice(0,20))history.append(lessonCard(l));
    if(list.length)history.append(more);
  }
  add();
  const divider=el('div',null,'lessonHistory');
  content.append(el('h3','Wording examples · '+patterns().length,'overline'),divider);
  if(!patterns().length)divider.append(el('p','Show me another way to express a relationship. I’ll suggest matching facts when you use that wording again.'));
  for(const p of patterns().slice().reverse()){
    const card=el('div',null,'section pattern');
    const acts=group();
    if(p.active!==false)acts.append(button('Change wording',()=>teach('pattern',{example:p}),'tiny'));
    acts.append(button('Undo wording',()=>change('undoPattern',{id:p.id},learning),'tiny'));
    card.append(el('small',p.active===false?'Replaced':'Example sentence'),el('strong',p.text),
      el('p',p.subject+' '+p.relation+' '+p.value),acts);
    divider.append(card);
  }
  content.append(el('small',s.persistent?'Learning stays with this user in this browser (LanguageNCA-Chat-211).':'Temporary learning clears when you reload.'));
}
function requests(target){
  const p=s.behaviorProposal,b=s.behavior;
  if(p){
    const box=el('div',null,'section rule');
    box.append(el('small','Proposed project response'),el('strong',p.phrase),
      el('p','Apply only to project completions. A request for no questions takes priority.'),
      group(button('Approve response',()=>change('reviewBehavior',{id:p.id,approve:true}),'primary'),button('Dismiss',()=>change('reviewBehavior',{id:p.id}))));
    target.append(box);
  }
  if(b){
    const box=el('div',null,'section rule');
    box.append(el('small','Reviewed response · '+b.feedback.length+' wording examples'),el('strong',b.phrase),
      button('Remove response',()=>change('removeBehavior',{id:b.id}),'tiny'));
    if(b.feedback.length)box.append(button('Undo wording',()=>change('undoWording',{id:b.id}),'tiny'));
    target.append(box);
  }
  const rules=(s.gate?.rules||[]).slice().reverse();
  if(!rules.length)return;
  target.append(el('h3','Follow-ups · this chat','overline'));
  const archive=el('details');archive.append(el('summary','Past requests'));
  for(const r of rules){
    const box=el('div',null,'section rule'),act=(operation,value)=>change('reminder',{id:r.id,operation,value});
    const waiting=r.status==='pending';
    box.append(el('small',waiting?(r.paused?'Paused':'Waiting for')+' '+r.description:pretty(r.status)+' · '+r.description),el('strong',r.follow));
    if(r.latest)box.append(el('p','Latest observation · '+r.latestLabel));
    const links=[r.source,r.reference,r.latest?.id,r.trigger,r.answer].filter(Boolean);
    const g=group(button('Evidence',()=>sources({evidence:Array.from(new Set(links),turnId=>({turnId}))}),'tiny ref','source'));
    if(waiting){
      g.append(button(r.paused?'Resume':'Pause',()=>act(r.paused?'resume':'pause'),'tiny'));
      if(!['project','next','booking'].includes(r.metric))g.append(button('Edit',()=>{
        const v=field('',60);v.placeholder='8/10';
        open('Edit comparison',el('p','Current condition · '+r.description),label('New baseline or threshold',v),button('Save comparison',()=>act('edit',v.value),'primary'));
      },'tiny'));
      g.append(button('Cancel reminder',()=>act('cancel'),'tiny'));
    }
    if(r.previous&&!r.replacedBy&&['pending','cancelled'].includes(r.status))g.append(button('Undo change',()=>act('undo'),'tiny'));
    box.append(g);
    (waiting?target:archive).append(box);
  }
  if(archive.children.length>1)target.append(archive);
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
  const waiting=s.pending.length+suggestions().length;
  requests(target);
  if(waiting){
    target.append(el('h3','Review · '+waiting,'overline'));
    for(const l of suggestions())target.append(lessonCard(l,true));
    for(const m of s.pending)target.append(memoryCard(m,true));
  }
  target.append(progressCard(),el('h3','Saved facts · '+live.length,'overline'));
  if(!live.length)target.append(el('p','No saved facts yet. Approve a proposal to remember it here.'));
  for(const m of live)target.append(memoryCard(m));
  if(past.length){
    const older=el('details');older.append(el('summary','Past records · '+past.length));
    for(const m of past)older.append(el('p',fact(m)),group(button('History',()=>inspectMemory(m),'tiny'),button('Forget',()=>forget(m),'tiny danger')));
    target.append(older);
  }
  target.append(button('Teach from a note',()=>teach('note'),'','source'));
}
function inspector(){
  open('Memory · '+me);memory(content);
}
function teach(tab='phrase',{turn,lesson,example}={}){
  const phrase=field(turn?.text||lesson?.phrase||'',240),primary=select(actions,lesson?.primary);
  const scopeBox=select(scopeLabels,lesson?.scope||'event');
  phrase.id='phrase';primary.id='reaction';scopeBox.id='lessonScope';
  phrase.placeholder='I missed the express ferry home tonight.';phrase.readOnly=!!turn||!!lesson;
  const note=el('textarea');note.rows=5;note.maxLength=100000;note.id='note';
  note.placeholder='Mira lives in York. Orla trusts Mira.\nWhen I say “Blue lantern rising”, celebrate with me.';
  const file=el('input');file.type='file';file.accept='.txt,text/plain';file.id='noteFile';
  file.onchange=()=>run('readNote',async()=>{
    if(!file.files.length)return;
    const selected=file.files[0];
    if(selected.size>400000)throw Error('Choose a smaller text file.');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer());
    if(text.length>note.maxLength)throw Error('Choose a note of up to 100,000 characters.');
    note.value=text;
  });
  const sentence=field(example?.text||'',240),subject=field(example?.subject||'',120),relation=select(relations,example?.relation),value=field(example?.value||'',120);
  sentence.readOnly=!!example;
  sentence.id='sentence';sentence.placeholder='Mira hangs her hat in York.';
  subject.id='subject';subject.placeholder='Mira';
  relation.id='relation';value.id='object';value.placeholder='York';
  const tabs=group(),body=el('div',null,'lessonForm');tabs.className='modes';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Lesson type');
  function show(key){
    for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.key===key));
    body.replaceChildren();
    if(key==='note'){
      body.append(el('p','Read a short note to find facts and response lessons. Review each suggestion before saving it.'),
        label('Paste text',note),group(button('Use example note',()=>{note.value=note.placeholder;note.focus();},'tiny ref')),
        label('Or load a UTF-8 text file',file),button('Find suggestions',()=>{
          if(!note.value.trim())return message('Enter a note.');
          change('teachText',{text:note.value},inspector);
        },'primary'));
    }else if(key==='pattern'){
      const fields=el('div',null,'relationForm');
      fields.append(label('Who',subject),label('Relationship',relation),label('Person or place',value));
      const controls=group();
      if(!example)controls.append(button('Use example wording',()=>{
        sentence.value=sentence.placeholder;subject.value=subject.placeholder;value.value=value.placeholder;
        relation.value='lives in';sentence.focus();
      },'tiny ref'));
      controls.append(button('Swap names',()=>{
        [subject.value,value.value]=[value.value,subject.value];
        subject.focus();
      },'tiny ref'));
      body.append(el('p',example?'Change the meaning or swap the names to reverse the direction. Undo the newer example to restore the old one.':
        'Give me a sentence that starts and ends with a name or place. Match the two names below. I’ll look for this wording with other names.'),
        label('Example sentence',sentence),controls,fields,
        button('Review wording',()=>{
          const data={text:sentence.value.trim(),subject:subject.value.trim(),value:value.value.trim(),relation:relation.value};
          if(!data.text||!data.subject||!data.value)return message('Fill in your example and both names.');
          open('Review wording',el('blockquote',data.text),el('strong',data.subject+' '+data.relation+' '+data.value),
            el('p','This teaches the wording. You can save individual facts separately.'),
            group(button('Back',start),button('Teach wording',()=>change('teachPattern',data,learning),'primary')));
        },'primary'));
    }else{
      body.append(el('p',lesson?'Choose a new response for this phrase. Undo the newer lesson to restore the old one.':
        turn?'Teach a response to this message. Deleting the source chat removes the lesson.':
        'Choose a response and scope for a phrase. You can toggle scope or undo lessons anytime in Learning.'),
        label('When I say',phrase));
      if(!phrase.readOnly)body.append(group(button('Use example phrase',()=>{phrase.value=phrase.placeholder;phrase.focus();},'tiny ref')));
      body.append(label('How to respond',primary));
      if(!lesson)body.append(label('Scope',scopeBox));
      body.append(button('Review lesson',()=>{
        const ex={phrase:phrase.value.trim(),primary:primary.value,scope:scopeBox.value};
        const turnId=turn?.id;
        if(turnId)ex.turnId=turnId;
        if(!ex.phrase)return message('Enter a phrase.');
        open('Review lesson',el('blockquote',ex.phrase),el('strong',actions[ex.primary]+' · '+scopeShort[ex.scope]+' · '+me),
          el('p','This updates your personal response weights locally. You can switch scope or undo it later.'),
          group(button('Back',start),button('Teach',()=>lesson?change('changeLesson',{id:lesson.id,primary:ex.primary}):change('lesson',{lesson:ex}),'primary')));
      },'primary'));
    }
    tab=key;message();
  }
  function start(){
    open(lesson?'Change response':example?'Change wording':turn?'Teach from this message':'Teach the bot',tabs,body);
    tabs.hidden=!!turn||!!lesson||!!example;
    show(tab);
  }
  for(const [key,title] of [['phrase','Phrase'],['note','Read a note'],['pattern','Wording']]){
    const b=button(title,()=>show(key));b.dataset.key=key;tabs.append(b);
  }
  start();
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
    const reader=el('a','Open the separate Book Mode reader');reader.href='../book/Language%20NCA%202.7.html';reader.target='_blank';reader.rel='noopener';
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
  if(user){
    if(!s.attachment&&!turn.forgotten&&!turn.imported&&!turn.suppressed&&turn.text?.trim()&&turn.text.length<=240){
      const trigger=button('',()=>teach('phrase',{turn}),'tiny turnTeach','teach');
      trigger.setAttribute('aria-label','Teach from this message');trigger.title='Teach from this message';
      x.append(trigger);
    }
    x.append(text);return x;
  }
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
    if(plan.adapter?.used&&!s.attachment){
      const scopeTag=plan.adapter.scope==='situation'?' · situation':' · event';
      row.append(button((plan.adapter.recovered?'Approved phrase':plan.adapter.meaning?'Meaning match':'Learned response')+scopeTag,learning,'tiny applied','growth'));
    }
    row.append(button('Diagnostics',()=>open('Reply diagnostics',
      el('strong',pretty(plan.primary)),el('p',[plan.policy,plan.writer].filter(Boolean).map(pretty).join(' · ')),
      el('p','Decision by '+(plan.selectedBy||'—')+' · Suggested action '+(plan.suggestion?.primary||'—')),
      el('p','Lesson adapter '+(plan.adapter?.used?'used':'unused')+(plan.adapter?.scope?' · Scope '+plan.adapter.scope:'')+' · Weight norm '+(Number.isFinite(plan.adapter?.norm)?plan.adapter.norm.toFixed(4):'—')),
      el('pre',JSON.stringify(plan,null,2))),'tiny','tools'));
    if(plan.composer?.feedbackKey&&s.behavior?.id===plan.composer.behaviorId&&!s.behavior.examples.some(e=>e.replyId===turn.id))
      row.append(button('Use this wording',()=>change('wording',{id:s.behavior.id,replyId:turn.id}),'tiny ref'));
    if(plan.guard?.waiting)body.append(el('small','Waiting for '+plan.guard.waiting,'why'));
    if(plan.adapter?.veto&&!plan.adapter.used)body.append(el('small','Personal response withheld · '+pretty(plan.adapter.veto),'why'));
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
  const waiting=s.pending.length+suggestions().length;
  $('review').hidden=(!waiting&&!s.behaviorProposal)||!!s.attachment;
  $('review').textContent=s.behaviorProposal?'Review project response':'Review '+waiting+' suggested '+(waiting===1?'update':'updates');
  const a=s.attachment;
  $('reader').replaceChildren();$('reader').hidden=!a;
  $('books').classList.toggle('attached',!!a);
  $('input').placeholder=a?'Ask about the book…':'Write a message…';
  $('input').setAttribute('aria-label',a?'Ask about the book':'Message');
  $('meaning').hidden=$('condition').hidden=$('project').hidden=!!a;
  $('teach').hidden=$('learning').hidden=!!a;
  $('foot').textContent=a?'Personal memory is separate. Detach the book to return to your chat.':
    (semantic?'Meaning matching on (2.11) · ':'Offline experiment · ')+pretty(policy)+' / '+pretty(writer)+' · Replies can be wrong.';
  $('start').querySelector('h1').replaceChildren(a?'What would you like to know':'Same meaning',el('span','?'));
  $('start').querySelector('p').textContent=a?'Ask about events or characters through chapter '+a.limit+'.':'Compare wording, choose event or situation scope, and teach personal preferences locally in this browser.';
  $('notes').hidden=$('preference').hidden=!!a;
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
  if(await change('ask',{message:text,policy,writer,turnId,semantic})){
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
$('profile').onclick=profile;$('teach').onclick=()=>teach();$('learning').onclick=learning;
$('books').onclick=$('read').onclick=books;
$('review').onclick=$('inspector').onclick=inspector;
$('meaning').onclick=()=>meaning();
$('condition').onclick=()=>draft('The old build got 8 out of 10. If the score drops, ask which test slipped.');
$('project').onclick=()=>draft('When I finish a project, congratulate me and ask what I enjoyed most about it.');
$('notes').onclick=()=>teach('note');
$('preference').onclick=()=>draft('Remember that I prefer short answers.');
load();
})();
