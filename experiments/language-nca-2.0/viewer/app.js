/* Local passage, transient dialogue and user-reviewed XDB history have distinct lifetimes. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const paths={
 book:'M3 5q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1Z M12 6v15',
 chat:'M6 4h12q3 0 3 3v8q0 3-3 3h-8l-6 4v-4q-1 0-1-3V7q0-3 3-3Z M7 9h10 M7 13h6',
 store:'M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0 M3 6v12a9 3 0 0 0 18 0V6 M3 12a9 3 0 0 0 18 0',
 tune:'M3 6h5m4 0h9M8 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 17h10m4 0h4M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 device:'M6 6h12v12H6z M9 9h6v6H9z M9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3',
 down:'M6 9l6 6 6-6',arrow:'M4 12h16m-6-6 6 6-6 6',close:'M5 5l14 14M19 5 5 19',
 new:'M5 12h14m-7-7v14',reset:'M4 4v6h6 M4 10a8.4 8.4 0 1 1 .5 6',
 send:'M12 20V4m-7 7 7-7 7 7',edit:'m4 15 12-12 5 5-12 12-6 1Z M14 5l5 5',
 read:'M4 3h16v18H4z M8 8h8M8 12h8M8 16h4',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3'
};
function icon(el){
  el.setAttribute('aria-hidden','true');
  el.innerHTML='<svg viewBox="0 0 24 24"><path d="'+paths[el.dataset.icon]+'"/></svg>';
}
document.querySelectorAll('[data-icon]').forEach(icon);
const make=(tag,text,cls)=>{
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;
  return el;
};
function button(text,callback,cls){
  const b=make('button',text,cls);b.type='button';b.onclick=callback;return b;
}
const stories=[
  {name:'Sarah and Midnight',text:'Sarah works at a bakery in Newcastle. She owns a black cat named Midnight. Last Tuesday, Sarah moved from Maitland to Gosford because she wanted to be closer to her parents. Midnight moved with her.',
   asks:['Where does Sarah live now?','What about her cat?','Why did Sarah move?','How old is Midnight?','Where did Sarah live before?']},
  {name:'Orla and Vera',text:'Orla trusts Vera. Vera lives in Sydney.',
   asks:['Who does Orla trust?','And where does she live?','Where does Orla live?','Which city does the person Orla trusts want to visit?']},
  {name:'Home and travel',text:'Orla trusts Vera. Vera lives in Sydney. Vera wants to visit Hobart.',
   asks:['Where does the person Orla trusts live?','Which city does the person Orla trusts want to visit?','Where does Orla live?']}
];
const storageKey='neuralautomata.reading20.approved.v1';
let store={image:null,events:[]},storageOK=true;
function loadStore(){
  if(!storageOK)return;
  try{
    const raw=localStorage.getItem(storageKey);
    if(raw==null)store={image:null,events:[]};
    if(raw){
      const parsed=JSON.parse(raw);
      if(!Array.isArray(parsed.events)||!parsed.image)throw new Error('invalid history');
      store=parsed;
    }
  }catch{storageOK=false;}
  $('savedCount').textContent=store.events.length;
}
loadStore();
const uid=()=>globalThis.crypto?.randomUUID?.()||'passage-'+Date.now()+'-'+Math.random().toString(36).slice(2);
let worker,pending=null,seq=0,epoch=0,ready=false,active=false,doc=null,docId=uid(),revision=0;
let turns=[],selected=-1,previous=null,dirty=true,sample=stories[0],savedReview=null;
const settings=()=>({reader:$('reader').value,mode:$('mode').value,ticks:Number($('ticks').value)});
const friendly=k=>String(k||'').replaceAll('_',' ');
const count=(n,thing)=>n+' '+thing+(n===1?'':'s');
const canAsk=()=>ready&&!active&&doc&&!dirty;
function refresh(){
  $('busy').hidden=!active;
  $('cancel').disabled=!!pending&&pending.type==='approve';
  $('read').disabled=active||!ready||!$('passage').value.trim();
  $('edit').disabled=$('passage').disabled=active;
  $('replay').hidden=!turns.length||!dirty;
  $('replay').disabled=$('read').disabled;
  $('replayConfig').disabled=!canAsk()||!turns.length;
  $('review').disabled=!canAsk()||!doc.facts.length;
  $('inspect').disabled=!canAsk();
  $('question').disabled=!canAsk();
  $('send').disabled=!canAsk()||!$('question').value.trim();
  $('reset').disabled=!canAsk()||!turns.length;
  $('compare').hidden=!previous||!previous.turns.length||dirty;
  for(const key of ['examples','clear','settings','options'])$(key).disabled=active;
  for(const b of document.querySelectorAll('#suggestions button,#turns button'))b.disabled=!canAsk();
  $('status').textContent=active?'Working':ready?'Ready':'Stopped';
  $('status').className=active?'':ready?'ready':'failed';
  $('revision').textContent=dirty?(doc?'Edited':'New passage'):doc?'Revision '+revision:'';
}
function notify(s){
  $('message').textContent=s;
  $('notification').hidden=!s;
}
function showPane(source){
  $('workspace').classList.toggle('sourceMode',source);
  $('showSource').setAttribute('aria-pressed',String(source));
  $('showChat').setAttribute('aria-pressed',String(!source));
}
function request(type,data={}){
  if(pending)return Promise.reject(new Error('A request is still in progress.'));
  const id=++seq;
  return new Promise((resolve,reject)=>{
    pending={type,id,resolve,reject};
    refresh();
    try{worker.postMessage({id,type,...data});}catch(err){pending=null;reject(err);}
  });
}
function stop(){
  epoch++;
  ready=false;active=false;
  if(worker)worker.terminate();
  worker=null;
  if(pending){pending.reject(new Error('Cancelled.'));pending=null;}
}
async function run(message,fn){
  if(active)return;
  const n=epoch;
  active=true;
  $('activity').textContent=message;
  $('error').hidden=true;
  notify('');
  refresh();
  try{await fn();}
  catch(err){
    if(n!==epoch)return;
    stop();
    $('problem').textContent='The local reader stopped. '+(err?.message||'The model might not fit in memory.');
    $('error').hidden=false;
    refresh();
  }finally{
    if(n===epoch){active=false;refresh();}
  }
}
function boot(first=false){
  stop();
  run('Loading the local model…',async()=>{
    worker=typeof window.createReadingWorker==='function'?window.createReadingWorker():new Worker('./worker.js');
    const session=epoch;
    worker.onmessage=({data})=>{
      if(session!==epoch||!pending||data.id!==pending.id)return;
      if(data.type==='progress'){$('activity').textContent=data.message||'Reading…';return;}
      const task=pending;pending=null;
      if(data.type==='error')task.reject(new Error(data.message||'The model did not load.'));
      else task.resolve(data);
    };
    worker.onerror=e=>{
      if(session!==epoch)return;
      const msg=e.message||'Could not load the worker. Open the offline HTML package or run the source over HTTP.';
      if(pending){pending.reject(new Error(msg));pending=null;}
      else{stop();$('problem').textContent=msg;$('error').hidden=false;refresh();}
    };
    const info=await request('init');
    if(info.type!=='ready')throw new Error('Worker failed to initialise.');
    ready=true;
    $('runtime').textContent=String(info.model||'Local model');
    $('engine').textContent=[info.precision,info.backend].filter(Boolean).join(' · ');
    $('modelInfo').textContent=[info.model,info.precision,info.backend,info.bytes?Number(info.bytes).toLocaleString()+' bytes':''].filter(Boolean).join(' · ');
    if(first)await index(false);
    else{
      changed();redact();editing();
      $('welcome').textContent='Read the passage to start again.';
      $('suggestions').replaceChildren();
      showPane(true);
      notify('The worker restarted. Read the passage again to rebuild its temporary index.');
    }
  });
}
function slice(doc,span){
  return span?Array.from(doc.text).slice(span[0],span[1]).join(''):'';
}
function sourceText(spans=[]){
  const target=$('evidence');
  const cp=Array.from(doc.text);
  target.replaceChildren();
  let end=0;
  for(const [lo,hi] of spans.filter(Boolean).sort((a,b)=>a[0]-b[0])){
    if(lo<0||hi>cp.length||hi<=end||hi<=lo)continue;
    if(lo>end)target.append(cp.slice(end,lo).join(''));
    target.append(make('mark',cp.slice(Math.max(lo,end),hi).join('')));
    end=hi;
  }
  target.append(cp.slice(end).join(''));
  target.hidden=false;$('passage').hidden=true;$('edit').hidden=false;
  const mark=target.querySelector('mark');
  target.scrollTop=mark?target.scrollTop+mark.getBoundingClientRect().top-target.getBoundingClientRect().top-30:0;
}
function editing(span){
  const field=$('passage');
  field.hidden=false;$('evidence').hidden=$('edit').hidden=true;
  showPane(true);
  field.focus();
  if(Array.isArray(span)&&doc){
    // DOM selection ranges are UTF-16 code units. Records count Unicode code points.
    const offset=i=>Array.from(doc.text).slice(0,i).join('').length;
    field.setSelectionRange(offset(span[0]),offset(span[1]));
  }
}
function redact(){
  $('evidence').replaceChildren();
  $('turns').replaceChildren();$('path').replaceChildren();$('suggestions').replaceChildren();
  $('question').value='';
}
function changed(){
  if(!dirty){
    dirty=true;selected=-1;savedReview=null;
    redact();
    $('welcome').textContent='Read the edited passage to continue.';
    $('why').textContent=turns.length?'Read & replay asks the same questions about your new text.':'Read the passage to update its evidence.';
  }
  refresh();
}
function label(f){
  const e=doc.entities.find(x=>x.id===f.subject);
  return [f.subjectName||e?.name||f.subject,friendly(f.relation),f.value].filter(Boolean).join(' · ');
}
function factsFor(a){
  const ids=new Set([...(a.evidence||[]),...(a.path||[]).map(x=>x.id)].map(x=>typeof x==='string'?x:x?.id));
  return [...ids].map(id=>doc.facts.find(f=>f.id===id)).filter(Boolean);
}
function proof(turn){
  const path=$('path');
  path.replaceChildren();
  const a=turn?.answer;
  const facts=a?factsFor(a):[];
  sourceText(facts.map(f=>f.source?.span));
  const why=$('why');
  if(!a){
    why.textContent=count(doc.facts.length,'fact')+' extracted from '+count(doc.sentences.length,'sentence')+'. Ask a question to trace an answer.';
    return;
  }
  why.textContent=({
    UNKNOWN:'The passage gives no supported answer to this question.',
    UNSUPPORTED:'This question goes beyond the relations the reader can represent.',
    CLARIFY:'The reader needs a name or another detail before it can answer.'
  })[a.action]||(facts.length?'Select a step to highlight its sentence.':'No supporting sentence was returned.');
  for(const f of facts){
    const li=make('li'),b=button('',()=>{sourceText([f.source?.span]);});
    b.append(make('span','S'+f.source.sentence,'citation'),make('span',label(f)));
    b.title=slice(doc,f.source.span);li.append(b);path.append(li);
  }
}
function select(i,reveal=false){
  if(i<0||i>=turns.length||dirty)return;
  selected=i;
  document.querySelectorAll('#turns .reply').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  if(reveal)showPane(true);
  proof(turns[i]);
}
function suggestions(){
  const root=$('suggestions');
  root.replaceChildren();
  if(!sample||!doc||dirty)return;
  const asked=new Set(turns.map(t=>t.question));
  const available=sample.asks.filter(t=>!asked.has(t)&&doc.entities.some(e=>t.includes(e.name)));
  const prompts=doc.text===sample.text?sample.asks.filter(t=>!asked.has(t)):available;
  for(const q of prompts.slice(0,turns.length?2:5)){
    const btn=button(q,()=>ask(q));
    const arrow=make('span');arrow.dataset.icon='arrow';icon(arrow);btn.append(arrow);
    root.append(btn);
  }
}
function describe(answer){
  if(answer.action==='CLARIFY')return 'Clarification';
  if(answer.action==='UNSUPPORTED')return 'Outside scope';
  if(answer.action==='UNKNOWN')return 'Missing evidence';
  const nums=[...new Set(factsFor(answer).map(f=>f.source.sentence))];
  return nums.length?(nums.length===1?'Sentence ':'Sentences ')+nums.join(', '):'Inspect answer';
}
function compareState(turn,i){
  const old=previous?.turns[i];
  if(!old||old.question!==turn.question)return null;
  const key=a=>JSON.stringify([a.action,a.subject,a.relation,a.value,a.time,a.candidates,a.text]);
  return key(old.answer)===key(turn.answer)?'Unchanged':'Changed';
}
function renderTurn(turn,i){
  const node=make('div',null,'turn');
  node.append(make('p',turn.question,'userText'));
  const reply=button('',()=>select(i,true),'reply');
  const text=make('span',turn.answer.text,'answerText');
  const meta=make('span',describe(turn.answer),'meta');
  const diff=compareState(turn,i);
  if(diff)meta.append(make('span',diff,diff==='Changed'?'badge changed':'badge same'));
  const arrow=make('span');arrow.dataset.icon='arrow';icon(arrow);meta.append(arrow);
  reply.append(text,meta);
  node.append(reply);
  if(turn.answer.action==='CLARIFY'&&i===turns.length-1){
    const choices=make('div',null,'choices');
    for(const c of turn.answer.candidates||[]){
      const name=typeof c==='string'?c:c.name;
      if(name)choices.append(button(name,()=>ask(name),'candidate'));
    }
    node.append(choices);
  }
  $('turns').append(node);
  select(i);
}
function redraw(){
  $('turns').replaceChildren();
  $('welcome').textContent=turns.length?'':'I’ve read the passage. What would you like to know?';
  turns.forEach(renderTurn);
  if(!turns.length)proof(null);
  suggestions();
  $('scroll').scrollTop=$('scroll').scrollHeight;
}
async function query(question,options){
  const r=await request('ask',{question,...options});
  if(!r.answer?.text)throw new Error('The model returned no reply.');
  turns.push({question,answer:r.answer,state:r.state,settings:options});
}
async function index(replay=false,reset=false){
  const text=$('passage').value;
  if(!text.trim())return;
  const was=doc&&turns.length?{doc,turns}:null;
  const result=await request('read',{text,revision:revision+(reset?0:1),docId});
  if(!result.doc)throw new Error('The reader returned no passage.');
  doc=result.doc;
  revision=doc.revision;
  previous=reset?null:was;
  dirty=false;savedReview=null;
  turns=[];selected=-1;
  $('question').value='';resize();
  if(replay&&previous){
    let i=0;
    for(const t of previous.turns){
      $('activity').textContent='Replaying question '+(++i)+' of '+previous.turns.length+'…';
      await query(t.question,settings());
    }
  }
  redraw();showPane(false);
  if(previous&&replay){
    const n=turns.filter((t,j)=>compareState(t,j)==='Changed').length;
    notify(n+' changed · '+(turns.length-n)+' unchanged. Select Compare to see both versions.');
  }
}
function ask(q){
  q=q.trim();
  if(!q||!canAsk())return;
  run('Finding evidence…',async()=>{
    await query(q,settings());
    $('question').value='';resize();
    $('welcome').textContent='';
    $('turns').querySelectorAll('.choices').forEach(el=>el.remove());
    renderTurn(turns.at(-1),turns.length-1);
    suggestions();showPane(false);
    $('scroll').scrollTop=$('scroll').scrollHeight;
    if(!matchMedia('(max-width:760px)').matches)requestAnimationFrame(()=>$('question').focus());
  });
}
function resize(){
  const box=$('question');
  box.style.height='auto';box.style.height=Math.max(42,Math.min(115,box.scrollHeight))+'px';
}

function openDrawer(title){
  $('drawerTitle').textContent=title;
  const el=$('details');el.replaceChildren();$('drawer').showModal();$('drawer').scrollTop=0;return el;
}
function section(root,title,data,open=false){
  const details=make('details');
  details.append(make('summary',title),make('pre',typeof data==='string'?data:JSON.stringify(data??null,null,2)));
  details.open=open;root.append(details);
}
function inspect(){
  if(!canAsk())return;
  const root=openDrawer('Reader inspection');
  const turn=turns[selected],answer=turn?.answer;
  root.append(make('p','Revision '+revision+' · '+count(doc.entities.length,'entity').replace('entitys','entities')+' · '+count(doc.facts.length,'fact')+'. Offsets count Unicode code points from zero. The end is exclusive.'));
  if(previous){
    root.append(make('h3','User corrections'));
    if(previous.doc.text!==doc.text){
      section(root,'Passage before the edit · revision '+previous.doc.revision,previous.doc.text);
      section(root,'Current passage · revision '+doc.revision,doc.text);
    }else root.append(make('p','The passage is unchanged in this replay.'));
  }
  if(answer){
    root.append(make('h3','Selected reply'),make('p',turn.question),make('blockquote',answer.text));
    root.append(make('p','Application rules resolve references and check the chosen facts against the passage. Scores refer to individual steps.'));
    section(root,'Answer plan and checks · application rules',{action:answer.action,subject:answer.subject,relation:answer.relation,
      time:answer.time,value:answer.value,reason:answer.reason,candidates:answer.candidates,
      confidence:answer.confidence,source:answer.source,referenceSource:answer.referenceSource,settings:turn.settings},true);
    if(answer.neural)section(root,'Learned predictions',answer.neural);
    section(root,'Evidence path',answer.path||[]);
    section(root,'Wording and validation',{learnedFrame:answer.frame??null,raw:answer.raw??null,fallback:answer.fallback??null,validated:answer.validated??null,template:answer.template??null,final:answer.text});
    if(answer.grid){
      root.append(make('h3','Grid · '+count(answer.grid.ticks,'update')));
      const grid=make('div',null,'grid');grid.setAttribute('aria-hidden','true');
      for(let i=0;i<256;i++){
        const f=doc.facts[i],selected=f&&answer.grid.selected?.includes(f.id);
        const cell=make('span',null,selected?'selected':f?'used':'');
        cell.title=f?f.id+' · '+label(f):'Empty';
        grid.append(cell);
      }
      root.append(grid,make('p','Facts in document order. Dark blue marks the selected evidence.'));
      section(root,'Grid scores and choices',answer.grid);
    }
    section(root,'Dialogue state',turn.state);
    section(root,'Complete answer record',answer);
  }
  root.append(make('h3','Proposed facts'));
  if(!doc.facts.length)root.append(make('p','No facts are available for review.'));
  for(const f of doc.facts){
    const card=make('article');
    card.append(make('strong',label(f)),make('p',f.id+' · '+f.status+' · sentence '+f.source.sentence+
      ' · ['+f.source.span.join(', ')+')'),make('blockquote',slice(doc,f.source.span)));
    const actions=make('div',null,'bar');
    actions.append(button('Show evidence',()=>{$('drawer').close();showPane(true);sourceText([f.source.span]);},'link'),
      button('Correct text',()=>{$('drawer').close();editing(f.source.span);},'link'));
    card.append(actions);root.append(card);
  }
  section(root,'Entities and mentions',{entities:doc.entities,mentions:doc.mentions});
  section(root,'Unresolved and rejected',{unresolved:doc.unresolved,rejected:doc.rejected});
  section(root,'Graph edges and events',{facts:doc.facts,events:doc.events});
  section(root,'Sentence and clause spans',{sentences:doc.sentences,clauses:doc.clauses,stats:doc.stats});
  if(doc.neural)section(root,'Learned extraction scores and evidence checks',doc.neural);
}
function comparison(){
  if(!previous||dirty)return;
  const root=openDrawer('Compare conversations');
  root.append(make('p','Previous revision '+previous.doc.revision+' and current revision '+revision+'. The previous trace stays separate from the current conversation.'));
  section(root,'Previous passage',previous.doc.text);
  section(root,'Current passage',doc.text);
  previous.turns.forEach((old,i)=>{
    const current=turns[i]?.question===old.question?turns[i]:null;
    const card=make('article');
    card.append(make('strong',old.question),make('p','Previous · '+old.answer.text));
    if(current){
      const diff=compareState(current,i);
      card.append(make('p','Now · '+current.answer.text),make('span',diff,diff==='Changed'?'badge changed':'badge same'));
      section(card,'Current trace',current);
    }else card.append(make('p','No matching question at this turn.'));
    section(card,'Previous trace',old);
    root.append(card);
  });
}
function review(){
  if(!canAsk())return;
  const root=$('checks');root.replaceChildren();
  loadStore();
  savedReview={docId,revision,image:store.image};
  $('approve').disabled=true;
  for(const f of doc.facts){
    const labelEl=make('label'),box=make('input'),body=make('div');
    box.type='checkbox';box.value=f.id;
    box.disabled=f.status!=='asserted'||!!f.negation||!!f.supersededBy;
    box.onchange=()=>{$('approve').disabled=!root.querySelector('input:checked');};
    body.append(make('strong',label(f)),make('p',f.status+' · sentence '+f.source.sentence),make('blockquote',slice(doc,f.source.span)));
    if(box.disabled)body.append(make('small','Only current, affirmative statements can be saved.'));
    labelEl.append(box,body);root.append(labelEl);
  }
  $('saveReview').showModal();$('saveReview').scrollTop=0;
}
function save(){
  const approval=savedReview;
  const selectedIds=Array.from($('checks').querySelectorAll('input:checked'),el=>el.value);
  if(!canAsk()||!approval||!$('saveReview').open||!selectedIds.length)return;
  $('saveReview').close();
  loadStore();
  if(approval.docId!==docId||approval.revision!==revision||approval.image!==store.image){
    notify('The passage or saved records changed. Review the facts again.');return;
  }
  run('Saving the selected facts…',async()=>{
    const r=await request('approve',{selected:selectedIds,docId,revision,image:store.image,confirmed:true});
    if(r.type!=='saved'||!r.image||!Array.isArray(r.events))throw new Error('The worker did not confirm the save.');
    loadStore();
    if(store.image!==approval.image){notify('Saved records changed in another tab. Review the facts again.');return;}
    store={image:r.image,events:r.events};
    if(storageOK)try{localStorage.setItem(storageKey,JSON.stringify(store));}catch{storageOK=false;}
    $('savedCount').textContent=store.events.length;
    notify(storageOK?'Selected facts saved to local XDB.':'Local storage is unavailable. This tab holds a temporary copy until you reload.');
  });
}
function showSaved(){
  if(storageOK)loadStore();
  const root=openDrawer('Saved records');
  root.append(make('p',storageOK?'Local XDB history. Current answers use only the open passage.':'This tab is using temporary storage. Reloading can discard new records.'));
  if(!store.events.length)root.append(make('p','No saved records. Select Review facts in the passage to choose what to save.'));
  for(const e of [...store.events].reverse()){
    const a=make('article');
    a.append(make('strong',[e.subject,friendly(e.relation),e.value].join(' · ')),
      make('p','Event '+e.seq+' · revision '+e.revision+' · '+e.docId));
    if(e.quote)a.append(make('blockquote',e.quote));
    section(a,'Event and source',e);
    root.append(a);
  }
}
function start(story){
  if(active)return;
  sample=story;
  docId=uid();revision=0;selected=-1;previous=null;turns=[];doc=null;
  dirty=true;savedReview=null;
  $('turns').replaceChildren();$('path').replaceChildren();$('suggestions').replaceChildren();
  $('question').value='';$('passage').value=story?.text||'';
  $('evidence').replaceChildren();$('evidence').hidden=$('edit').hidden=true;$('passage').hidden=false;
  $('welcome').textContent='Read a passage to start a conversation.';$('why').textContent='No passage loaded.';
  showPane(!story);
  if(!ready){refresh();return;}
  run(story?'Reading the passage…':'Clearing the passage…',async()=>{
    await request('clear');
    if(story)await index();
    else requestAnimationFrame(()=>$('passage').focus());
  });
}
function mode(){
  $('ticksLabel').hidden=!['grid','hybrid'].includes($('reader').value);
  $('modeLabel').textContent=$('reader').selectedOptions[0].text+' · '+$('mode').selectedOptions[0].text;
}
for(const story of [...stories,null]){
  const b=button('',()=>{$('samples').close();start(story);});
  b.append(make('strong',story?.name||'Blank passage'),make('span',story?.text||'Write your own passage.'));
  $('stories').append(b);
}
document.querySelectorAll('.exit').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('showChat').onclick=()=>showPane(false);
$('showSource').onclick=()=>showPane(true);
$('settings').onclick=$('options').onclick=()=>$('config').showModal();
$('mode').onchange=$('reader').onchange=mode;
$('examples').onclick=()=>$('samples').showModal();
$('clear').onclick=()=>start(null);
$('saved').onclick=showSaved;
$('review').onclick=review;
$('approve').onclick=save;
$('saveReview').onclose=()=>{savedReview=null;$('checks').replaceChildren();};
$('inspect').onclick=inspect;
$('compare').onclick=comparison;
$('passage').oninput=changed;
$('edit').onclick=()=>editing();
$('read').onclick=()=>run('Reading the passage…',()=>index(false,!dirty));
$('replay').onclick=()=>run('Reading the edited passage…',()=>index(true));
$('replayConfig').onclick=()=>{$('config').close();run('Replaying the conversation…',()=>index(true));};
$('reset').onclick=()=>run('Resetting the conversation…',()=>index(false,true));
$('question').oninput=()=>{resize();$('send').disabled=!canAsk()||!$('question').value.trim();};
$('question').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask($('question').value);}
};
$('composer').onsubmit=e=>{e.preventDefault();ask($('question').value);};
$('cancel').onclick=()=>{if(active&&pending?.type!=='approve')boot();};
$('dismiss').onclick=()=>notify('');
$('retry').onclick=()=>boot();
$('passage').value=sample.text;
mode();boot(true);
})();
