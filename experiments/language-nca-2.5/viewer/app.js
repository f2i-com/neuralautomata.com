/* Local passage, transient dialogue and user-reviewed XDB history have distinct lifetimes. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const paths={
 teach:'M3 7l9-4 9 4-9 4-9-4Z M6 9v7q6 5 12 0V9 M21 7v9',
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
  {name:'Who heard the story?',text:'Mira told Leo that Finn helped Iris. Leo believes Finn helped Iris. Ada told Sam that Bea said Theo helped Iris. In fact, Noor helped Iris.',
   welcome:'Three names come up as possible helpers. Ask what Leo heard, what he believes and who the passage confirms helped Iris.',
   asks:['Who spoke first?','Who heard that Finn helped Iris?','Who does Leo believe helped Iris?','Who did Ada say Bea said helped Iris?','Who actually helped Iris?']},
  {name:'A change of mind',text:'Leo believes Finn helped Iris. Later, Leo doubts Finn helped Iris. Nora believes Finn helped Iris.',
   welcome:'Leo changes his mind. Check who still believes the claim and whether anyone confirms it.',
   asks:['Who believes Finn helped Iris?','Who doubts Finn helped Iris?','Who actually helped Iris?']},
  {name:'Who helped Iris?',text:'Bea said Theo helped Iris. Ada and Finn helped Iris. Noor offered to help Iris.',
   welcome:'Bea says Theo helped Iris. Does the narrator confirm that? Compare the answers with their evidence.',
   asks:['Who actually helped Iris?','Who did Bea say helped Iris?','Who said Theo helped Iris?','Who offered to help Iris?']},
  {name:'A single word changes the evidence',text:'Orla trusts Vera. Vera lives in Sydney. Vera wants to visit Hobart. Noor offered to help Vera. Otis helped Vera.',
   welcome:'Ask all four questions, then edit “offered” to “managed” and select Read & replay.',
   asks:['Who helped Vera?','Who offered to help Vera?','Where does the person Orla trusts live?','Which city does that person want to visit?']},
  {name:'Who helped Vera?',text:'Vera was helped by Noor and Otis. Bea said Theo helped Vera.',
   welcome:'Compare the two helpers with the person mentioned in the report.',
   asks:['Who helped Vera?','Who said Theo helped Vera?','Who did Bea say helped Vera?']},
  {name:'A bounded residence',text:'Vera lived in Perth from 2018 to 2023. Vera now lives in Sydney.',
   welcome:'Compare 2019 and 2024 with the present. Remove the second sentence to test missing evidence.',
   asks:['Where did Vera live in 2019?','Where did Vera live in 2024?','Where does Vera live now?']},
  {name:'Two moves in reverse order',text:'In 2024, Vera moved to Sydney. In 2018, Vera moved to Perth.',
   welcome:'Vera’s later move appears first. Ask about her home in two different years.',
   asks:['Where did Vera live in 2019?','Where does Vera live now?']},
  {name:'Teach a new verb',text:'Noor daxed Vera. Iris offered to dax Ben. Vera lives in York.',
   welcome:'Ask who helped Vera. Then select Teach and use the example definition. Try undoing the lesson.',
   asks:['Who helped Vera?','Who helped Ben?','Where does Vera live?']},
  {name:'Who helped Anya?',text:'Dev offered to help Anya. Mira planned to help Anya. Theo helped Anya. Anya lives in Perth. Anya moved to York years ago.',
   welcome:'Who offered to help Anya, and who followed through? Compare the replies with the timeline.',
   asks:['Who offered to help Anya?','Who planned to help Anya?','Who actually helped Anya?','Where does Anya live now?','Where did Anya move to?']},
  {name:'Sarah and Midnight',text:'Sarah works at a bakery in Newcastle. She owns a black cat named Midnight. Last Tuesday, Sarah moved from Maitland to Gosford because she wanted to be closer to her parents. Midnight moved with her.',
   welcome:'I’ve read Sarah’s story. Ask where she lives, then follow up about Midnight.',
   asks:['Where does Sarah live now?','What about her cat?','Why did Sarah move?','How old is Midnight?','Where did Sarah live before?']},
  {name:'Finn’s circle',text:'Finn trusts Luca. Mina trusts Luca. Luca trusts Nell. Nell lives in Lyon.',
   welcome:'I’ve read Finn’s story. Try asking who Luca trusts, then turn the question around.',
   followup:{name:'Nell',question:'And where does she live?'},
   asks:['Who does Luca trust?','Who trusts Luca?','Who is trusted by the person Finn trusts?','Where does the person Luca trusts live?','Who is trusted by Luca?']},
  {name:'Midnight takes another route',text:"Sarah works at a bakery in Newcastle. She owns a black cat named Midnight. Last Tuesday, Sarah moved from Maitland to Gosford because she wanted to be closer to her parents. Midnight moved with Sarah's brother to Sydney.",
   welcome:'Sarah and Midnight took different routes. Ask about each destination, then inspect the travel roles.',
   asks:['Where does Sarah live now?','What about her cat?','Where does Midnight live now?','Who did Midnight move with?']},
  {name:'Sarah takes Midnight along',text:'Sarah works at a bakery in Newcastle. She owns a black cat named Midnight. Sarah moved from Maitland to Gosford. Sarah took Midnight with her.',
   asks:['Where does Sarah live now?','What about her cat?','Who did Midnight move with?']},
  {name:'Orla and Vera',text:'Orla trusts Vera. Vera lives in Sydney.',
   asks:['Who does Orla trust?','And where does she live?','Where does Orla live?','Which city does the person Orla trusts want to visit?']},
  {name:'Home and travel',text:'Orla trusts Vera. Vera lives in Sydney. Vera wants to visit Hobart.',
   asks:['Where does the person Orla trusts live?','Which city does the person Orla trusts want to visit?','Where does Orla live?']}
];
const storageKey='neuralautomata.reading25.approved.v1';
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
const settings=()=>({reader:'graph',mode:$('mode').value});
const verifier=f=>doc?.verification?.find(v=>v.id===f.id);
const eventFor=f=>doc?.timeline?.find(e=>e.id===f.id);
const activeFact=f=>{
  if(Array.isArray(doc.reviewable))return doc.reviewable.includes(f.id);
  const e=eventFor(f);
  if(f.status!=='asserted'||f.negation||f.supersededBy||verifier(f)?.decision!=='keep')return false;
  if(!doc.neural?.admitted?.includes(f.id))return false;
  return !e||e.eligible===true&&['historical','completed','current'].includes(e.status);
};
const friendly=k=>String(k||'').replaceAll('_',' ');
const count=(n,thing)=>n+' '+thing+(n===1?'':'s');
const canAsk=()=>ready&&!active&&doc&&!dirty;
function refresh(){
  $('busy').hidden=!active;
  $('teach').disabled=!ready||active||lessonBusy;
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
  for(const b of document.querySelectorAll('#suggestions button,#turns button,#timeline button,#speech button,#traceViews button,#path button'))b.disabled=!canAsk();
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
  lessons=[];history=[];clearProposal();renderGlossary();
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
    mode();
    $('runtime').textContent='Local graph reader';
    $('engine').textContent=$('mobileEngine').textContent=[info.precision,info.backend].filter(Boolean).join(' · ');
    $('modelInfo').textContent=[info.model,info.precision,info.backend,info.bytes?Number(info.bytes).toLocaleString()+' bytes':''].filter(Boolean).join(' · ');
    if(first)await index(false);
    else{
      changed();redact();editing();
      $('welcome').textContent='Read the passage to start again.';
      $('suggestions').replaceChildren();
      showPane(true);
      notify('The reader restarted and cleared session definitions. Read the passage again to rebuild its index.');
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
  $('speech').replaceChildren();$('speech').hidden=true;
  $('timeline').replaceChildren();$('timeline').hidden=$('traceViews').hidden=true;$('proofTitle').hidden=$('path').hidden=false;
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
function factLabel(subject,relation,value,status){
  const neutral={helps:'help',visited:'visit',lives_in:'home',works_in:'workplace',moved_to:'destination'};
  const role=status&&status!=='current'&&status!=='actual'?neutral[relation]:null;
  return [subject,role||friendly(relation),value].filter(Boolean).join(' · ');
}
function label(f){
  if(f.method==='discourse'){
    const v=voices(doc).find(r=>r.id===f.id||f.id.startsWith(r.id+'-'));
    if(v){
      const detail=f.relation==='speech'?'':v.holder?v.actor+' helped '+v.target:(v.claims||[]).map(reportedClaim).filter(Boolean).join(' · ');
      return [voiceHeading(v),detail].filter(Boolean).join(' · ');
    }
  }
  const e=doc.entities.find(x=>x.id===f.subject);
  return factLabel(f.subjectName||e?.name||f.subject,f.relation,f.value,eventFor(f)?.status);
}
function factsFor(a){
  const ids=new Set([a.event?.id,...(a.evidence||[]),...(a.path||[]).map(x=>x.id)].map(x=>typeof x==='string'?x:x?.id));
  return [...ids].map(id=>doc.facts.find(f=>f.id===id)).filter(Boolean);
}
const inverseLabels={trusts:'is trusted by',knows:'is known by',helps:'is helped by',follows:'is followed by',
 owns:'is owned by',lives_in:'is home to',works_in:'is a workplace for',visited:'was visited by'};
const forwardLabels={lives_in:'lives in',works_in:'works in',worked_at:'works at',wants_to_visit:'wants to visit',
  possible_move:'might move to',origin:'used to live in',location:'location',moved_with:'moved with',colour:'colour',age:'age',move_time:'moved',move_reason:'reason for moving'};
function pathRow(f,hop){
  const attributed=f.method==='discourse';
  const inverse=!!hop?.inverse&&!attributed;
  const row=make('li'),b=button('',()=>{
    sourceText([f.source.span]);
    for(const el of $('path').querySelectorAll('button'))el.setAttribute('aria-pressed',String(el===b));
  });
  const rel=inverse?(inverseLabels[f.relation]||'← '+friendly(f.relation)):(forwardLabels[f.relation]||friendly(f.relation));
  const body=make('span',null,'fact');
  body.append(make('strong',inverse?f.value:f.subjectName),make('span',' '+rel+' ','relation'),make('strong',inverse?f.subjectName:f.value));
  const e=eventFor(f);
  if(attributed)body.replaceChildren(slice(doc,f.source.span));
  if(e){
    if(!inverse&&e.status!=='current')body.replaceChildren(slice(doc,e.source.span));
    body.prepend(eventTag(displayStatus(e)),' ');
  }
  b.append(make('span','S'+f.source.sentence,'citation'),body);
  if(inverse)b.append(make('span','Reverse','backward'));
  b.title=slice(doc,f.source.span);
  b.setAttribute('aria-pressed','false');
  row.append(b);
  $('path').append(row);
}
const statusNames={attempt:'Attempt',promise:'Promise',replaced:'Replaced',offer:'Offer',intention:'Intention',completed:'Completed',current:'Current',
  historical:'Historical',negated:'Negated',conditional:'Conditional',reported:'Reported',
  belief:'Belief',doubt:'Doubt',believe:'Belief',reject:'Rejects',suspend:'Unsure',earlier:'Earlier',
  order:'Speaking order',listener:'Listener',speaker:'Speaker',heard:'Heard',nested:'Nested report',content:'Report',actual:'Confirmed'};
function displayStatus(e){
  // Preserve the original interpretation in the inspector after a correction.
  const f=doc.facts.find(f=>f.id===e.id);
  return f?.supersededBy||f?.status==='superseded'?'replaced':e.status;
}
function eventExplanation(e){
  return displayStatus(e)==='replaced'?'A later statement replaced this record. The classifier score refers to the original wording.':e.reason;
}
function eventTag(status){
  const tag=make('span',statusNames[status]||friendly(status),'eventType');
  tag.dataset.status=status;
  return tag;
}
function classifierScore(e){
  return 'Classifier score '+e.score.toFixed(4)+(e.predicted?' · '+friendly(e.predicted):'');
}
function eventSpan(e){
  const f=doc.facts.find(f=>f.id===e.id);
  return f?.clauseSpan||e.source.span;
}
function eventDetails(e){
  const f=doc.facts.find(f=>f.id===e.id);
  const root=openDrawer('Event details');
  const span=eventSpan(e);
  const card=make('div',null,'eventDetails');
  const heading=make('h3');
  heading.append(eventTag(displayStatus(e)),f?label(f):factLabel(e.subject,e.relation,e.value,e.status));
  const sentence='Sentence '+e.source.sentence;
  card.append(heading,make('small',e.time?sentence+' · '+friendly(e.time):sentence),make('blockquote',slice(doc,span)));
  if(e.speaker&&e.speaker!=='narrator')card.append(make('p','Attributed to '+e.speaker+'. The claim alone does not establish that the action happened.'));
  if(e.lessonId)card.append(make('p','Session definition · '+(localDefinition(e.lessonId)?.definition||e.lessonId),'lessonSource'));
  if(e.reason)card.append(make('p',eventExplanation(e)));
  if(Number.isFinite(e.score)){
    card.append(make('small',classifierScore(e)));
    card.append(make('p','This score measures how the model classified the wording. The passage is the source of the claim.'));
  }
  card.append(make('p',f&&activeFact(f)?'Eligible for local XDB after review.':'Passage only. This record cannot be saved to XDB.'));
  const actions=make('div',null,'bar');
  actions.append(button('Show evidence',()=>{$('drawer').close();showPane(true);sourceText([span]);},'link'),
    button('Correct text',()=>{$('drawer').close();editing(span);},'link'));
  card.append(actions);root.append(card);
  section(root,'Event record',e);
  if(f&&verifier(f))section(root,'Evidence check',verifier(f));
}
function timeline(turn){
  const list=$('timeline');
  list.replaceChildren();
  const selected=turn?.answer?.event;
  const ids=new Set(turn?[selected?.id,...factsFor(turn.answer).map(f=>f.id)]:[]);
  sourceText(doc.timeline.filter(e=>ids.has(e.id)).map(eventSpan));
  $('why').textContent='Events appear in passage order. Select one for details.';
  for(const e of doc.timeline){
    const row=make('li'),span=eventSpan(e);
    row.dataset.status=displayStatus(e);
    const b=button('',()=>{
      for(const el of list.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el===b));
      sourceText([span]);
      eventDetails(e);
    });
    b.setAttribute('aria-pressed',String(ids.has(e.id)));
    b.setAttribute('aria-haspopup','dialog');
    const arrow=make('span');arrow.dataset.icon='arrow';icon(arrow);
    const quote=slice(doc,span);
    b.title=Number.isFinite(e.score)?classifierScore(e):'Inspect this event';
    const summary=make('span',quote,'summary');
    const roles=[];
    if(e.speaker&&e.speaker!=='narrator')roles.push((['belief','doubt'].includes(e.status)?'View of ':'Speaker · ')+e.speaker);
    if(doc.timeline.some(other=>other.id!==e.id&&other.source.sentence===e.source.sentence)||roles.length)roles.push([e.subject,e.value].filter(Boolean).join(' → '));
    if(e.lessonId)roles.push('Taught term');
    if(roles.length)summary.append(make('small',roles.join(' · ')));
    b.append(eventTag(displayStatus(e)),summary,make('span','S'+e.source.sentence,'citation'),arrow);
    row.append(b);list.append(row);
  }
  const activeRow=list.querySelector('button[aria-pressed=true]');
  list.scrollTop=activeRow?list.scrollTop+activeRow.getBoundingClientRect().top-list.getBoundingClientRect().top-10:0;
}
// The reader resolves the turns. Nested sources stay inside their original turn.
const voices=d=>[...(d.discourse?.turns||[]),...(d.discourse?.stances||[])];
const selectedVoices=(a,d)=>{
  const report=a?.discourse;
  return voices(d).filter(v=>(v.holder?report?.stanceIds:report?.turnIds)?.includes(v.id));
};
const names=people=>people?.join(' & ')||'';
const stanceWords={believe:'believes',doubt:'doubts',reject:'rejects',suspend:'is unsure about'};
function voiceHeading(v){
  if(!v.holder&&!v.speakers?.length)return names(v.listeners)+' · listener';
  if(v.holder)return v.holder+' '+(stanceWords[v.stance]||friendly(v.stance));
  return names(v.speakers)+(v.listeners?.length?' → '+names(v.listeners):' · '+(v.verb||'spoke'));
}
function reportedClaim(c){
  const prefix=(c.layers||[]).map(l=>names(l.speakers)+' '+(l.verb||'said')+(l.listeners?.length?' '+names(l.listeners):'')).join(' · ');
  const action=c.polarity==='negative'?'didn’t help':({offer:'offered to help',intention:'planned to help',completed:'helped',reported:'helped'})[c.status];
  const detail=action&&c.actors?.length&&c.targets?.length?[names(c.actors),action,names(c.targets)].join(' '):'';
  return detail?(prefix||'Reported')+' · '+detail:'';
}
// Answering “who spoke first?” excludes an isolated listener with no attributed speaker.
const speakerNumber=v=>doc.discourse.turns.filter(t=>t.speakers.length).indexOf(v)+1;
function voiceDetails(v){
  const root=openDrawer(v.holder?'Belief history':v.speakers.length?'Speaking turn '+speakerNumber(v):'Listener details');
  const card=make('div',null,'eventDetails');
  card.append(make('h3',voiceHeading(v)),make('small','Sentence '+v.source.sentence),make('blockquote',slice(doc,v.source.span)));
  if(v.holder){
    card.append(make('p',v.active?'This is the latest stated view on this claim.':'A later statement supersedes this view.'));
    card.append(make('p','A belief or doubt alone cannot establish what happened.'));
  }else{
    card.append(make('p',v.listeners?.length?'Named listeners · '+names(v.listeners):'No listener is named for this turn.'));
    for(const c of v.claims||[]){
      for(const [index,l] of (c.layers||[]).entries()){
        card.append(make('p','Nested report '+(index+1)+' · '+voiceHeading(l),'nested'));
      }
    }
    card.append(make('p','A quoted speaker stays within this report. Hearing a claim does not imply agreement.'));
  }
  if(v.reason)card.append(make('p',v.reason));
  const actions=make('div',null,'bar');
  actions.append(button('Show evidence',()=>{$('drawer').close();showPane(true);sourceText([v.source.span]);},'link'),
    button('Correct text',()=>{$('drawer').close();editing(v.source.span);},'link'));
  card.append(actions);root.append(card);
  section(root,v.holder?'Belief record':'Turn and nested reports',v);
}
function speech(turn){
  const list=$('speech'),a=turn?.answer,selected=selectedVoices(a,doc);
  list.replaceChildren();
  sourceText([...selected,...(a?factsFor(a):[])].map(v=>v.source.span));
  const speakers=doc.discourse.turns.filter(t=>t.speakers.length);
  const listeners=doc.discourse.turns.filter(t=>!t.speakers.length);
  const tip=speakers.length?'Arrows link speakers to named listeners. Select a row for details.':'Select a record to inspect its source.';
  $('why').textContent=a?.discourse?.note||tip;
  for(const [heading,items] of [['Speaking order',speakers],['Listeners without a named speaker',listeners],['Beliefs and doubts',doc.discourse.stances]]){
    if(!items?.length)continue;
    list.append(make('h4',heading));
    for(const v of items){
      const b=button('',()=>{
        for(const el of list.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el===b));
        sourceText([v.source.span]);
        voiceDetails(v);
      });
      b.setAttribute('aria-pressed',String(selected.includes(v)));
      b.setAttribute('aria-haspopup','dialog');
      b.title=slice(doc,v.source.span);
      const order=v.holder?null:speakerNumber(v);
      const type=v.holder?(v.active?'Current view':'Earlier view'):order?'Speaking turn '+order:'Listener';
      b.setAttribute('aria-label',type+'. Sentence '+v.source.sentence+'. '+b.title);
      b.dataset.kind=v.holder?'stance':'speech';
      if(v.holder)b.dataset.active=String(v.active);
      const row=make('span',voiceHeading(v),'summary');
      const claim=v.holder?v.actor+' helped '+v.target:(v.claims||[]).map(reportedClaim).filter(Boolean).join(' · ');
      row.append(make('span',claim||b.title,'quote'));
      const badge=v.holder?eventTag(v.active?v.stance:'earlier'):order?make('span',String(order).padStart(2,'0'),'turnNumber'):eventTag('heard');
      const arrow=make('span');arrow.dataset.icon='arrow';icon(arrow);
      b.append(badge,row,make('span','S'+v.source.sentence,'citation'),arrow);
      list.append(b);
    }
  }
  const activeRow=list.querySelector('button[aria-pressed=true]');
  list.scrollTop=activeRow?list.scrollTop+activeRow.getBoundingClientRect().top-list.getBoundingClientRect().top-32:0;
}
function proof(turn,view){
  const hasEvents=!!doc.timeline?.length,hasVoices=voices(doc).length>0;
  const a=turn?.answer;
  if(!view){
    if(hasVoices&&(!a||a.discourse&&a.discourse.kind!=='actual'))view='speech';
    else view=hasEvents&&(!a||a.event||a.discourse?.kind==='actual')?'timeline':'path';
  }
  $('proofTitle').hidden=hasEvents||hasVoices;
  $('traceViews').hidden=!hasEvents&&!hasVoices;
  $('showTimeline').hidden=!hasEvents;
  $('showSpeech').hidden=!hasVoices;
  for(const [id,toggle] of [['speech','showSpeech'],['timeline','showTimeline'],['path','showPath']]){
    $(toggle).setAttribute('aria-pressed',String(view===id));
    $(id).hidden=view!==id;
    if(view!==id)$(id).replaceChildren();
  }
  if(view==='speech')speech(turn);
  else if(view==='timeline')timeline(turn);
  else pathProof(turn);
}
function pathProof(turn){
  const path=$('path');
  path.replaceChildren();
  const a=turn?.answer;
  const facts=a?factsFor(a):[];
  sourceText(facts.map(f=>f.source?.span));
  const why=$('why');
  if(!a){
    why.textContent=count(doc.facts.length,'fact')+' from '+count(doc.sentences.length,'sentence')+'. Select a fact to find its source.';
    const available=doc.facts.filter(activeFact);
    for(const f of available.slice(0,6))pathRow(f);
    if(available.length>6)why.textContent='Showing 6 of '+count(available.length,'eligible fact')+'. Inspect to see all records.';
    if(!available.length)why.textContent='No eligible facts to preview. Inspect to see the full passage record.';
    return;
  }
  const groups=a.paths?.length?a.paths:a.path?.length?[a.path]:[];
  const used=new Set();
  why.textContent=({
    UNKNOWN:'The reader couldn’t verify an answer from this passage.',
    UNSUPPORTED:'The reader can’t trace this kind of question yet.',
    CLARIFY:'Choose a name or give more detail to narrow the question.'
  })[a.action]||(facts.length?(groups.length>1?count(groups.length,'path')+' · ':'')+'Select a step to highlight its sentence.':'No supporting sentence was returned.');
  for(const [i,group] of groups.entries()){
    if(groups.length>1)$('path').append(make('li','Path '+(i+1),'pathLabel'));
    for(const hop of group){
      const f=facts.find(x=>x.id===hop.id);
      if(f){pathRow(f,hop);used.add(f.id);}
    }
  }
  const others=facts.filter(f=>!used.has(f.id));
  if(others.length&&groups.length)$('path').append(make('li','Supporting context','pathLabel'));
  for(const f of others)pathRow(f);
  $('path').scrollTop=0;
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
  const next=sample.followup;
  if(next&&doc.text===sample.text&&turns.at(-1)?.answer?.values?.length===1&&turns.at(-1).answer.values[0]===next.name&&!asked.has(next.question))prompts.unshift(next.question);
  for(const q of prompts.slice(0,turns.length?3:5)){
    const btn=button(q,()=>ask(q));
    const arrow=make('span');arrow.dataset.icon='arrow';icon(arrow);btn.append(arrow);
    root.append(btn);
  }
  if(!turns.length&&sample.text===doc.text&&prompts.length>1){
    root.append(button('Ask all '+prompts.length+' questions',()=>run('Reading the questions…',async()=>{
      for(const [i,q] of prompts.entries()){
        $('activity').textContent='Question '+(i+1)+' of '+prompts.length+'…';
        await query(q,settings());
      }
      redraw();
    }),'link askAll'));
  }
}
function describe(answer){
  if(answer.action==='CLARIFY')return 'Clarification';
  if(answer.action==='UNSUPPORTED')return 'Outside scope';
  if(answer.action==='UNKNOWN')return 'Missing evidence';
  const nums=[...new Set(factsFor(answer).map(f=>f.source.sentence))].sort((a,b)=>a-b);
  return nums.length?(nums.length===1?'Sentence ':'Sentences ')+nums.join(', '):'Inspect answer';
}
function differences(turn,i){
  const old=previous?.turns[i];
  if(!old||old.question!==turn.question)return [];
  const citations=(a,d)=>[...new Set((a.evidence||[]).map(id=>{
    const f=d.facts.find(f=>f.id===id);
    return f?f.source.sentence+' · '+slice(d,f.source.span):'unavailable';
  }))].sort();
  const answer=a=>[a.action,[...(a.values||[])].sort(),a.candidates||[]];
  const internal=(a,d,t)=>[a.subject,a.relation,a.time,a.inverse,a.reason,
    (a.evidence||[]).map(id=>d.timeline?.find(e=>e.id===id)).filter(Boolean)
      .map(e=>[e.status,e.time,e.speaker,e.lessonId,e.predicted,e.guard]),
    a.discourse,selectedVoices(a,d),a.lessonIds,t.state?.relation,t.state?.place,t.state?.lastAnswer?.value];
  const keys=(a,d,t)=>[answer(a),citations(a,d),internal(a,d,t)];
  const before=keys(old.answer,previous.doc,old),after=keys(turn.answer,doc,turn);
  return ['Answer','Evidence','State'].filter((_,j)=>JSON.stringify(before[j])!==JSON.stringify(after[j]));
}
function compareState(turn,i){
  return differences(turn,i).length?'Changed':'Unchanged';
}
function changes(node,turn,i){
  if(turn.question!==previous?.turns[i]?.question)return;
  const kinds=differences(turn,i);
  if(!kinds.length){node.append(make('span','Unchanged','badge same'));return;}
  for(const key of kinds){
    const badge=make('span',key+' changed','badge changed');badge.dataset.change=key;node.append(badge);
  }
}

function renderTurn(turn,i){
  const node=make('div',null,'turn');
  node.append(make('p',turn.question,'userText'));
  const reply=button('',()=>select(i,true),'reply');
  const text=make('span',turn.answer.text,'answerText');
  const meta=make('span',describe(turn.answer),'meta');
  if(turn.answer.discourse?.kind&&turn.answer.values?.length){
    const kind=turn.answer.discourse.kind;
    const stance=kind==='doubt'&&selectedVoices(turn.answer,doc).find(v=>turn.answer.discourse.stanceIds.includes(v.id));
    meta.prepend(eventTag(stance?.stance||kind));
  }
  else if(turn.answer.event)meta.prepend(eventTag(displayStatus(turn.answer.event)));
  const lessonIds=new Set([...(turn.answer.lessonIds||[]),...(turn.answer.event?.lessonId?[turn.answer.event.lessonId]:[])]);
  for(const id of lessonIds)meta.append(make('span','Taught · '+(localDefinition(id)?.term||id),'lessonSource'));
  changes(meta,turn,i);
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
  if(i===turns.length-1)select(i);
}
function redraw(){
  $('turns').replaceChildren();
  $('welcome').textContent=turns.length?'':sample?.welcome&&doc.text===sample.text?sample.welcome:'I’ve read the passage. What would you like to know?';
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
  previous=reset&&!replay?null:was;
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
      time:answer.time,values:answer.values||[answer.value],reason:answer.reason,candidates:answer.candidates,
      confidence:answer.confidence,source:answer.source,referenceSource:answer.referenceSource,settings:turn.settings},true);
    if(answer.discourse)section(root,'Conversation evidence',answer.discourse,true);
    if(answer.route)section(root,'Relationship directions',answer.route,true);
    if(answer.event)section(root,'Selected event',answer.event,true);
    section(root,'Evidence paths',answer.paths?.length?answer.paths:answer.path||[]);
    section(root,'Wording and validation',{draft:answer.draft??answer.raw??null,fallback:answer.fallback??null,validated:answer.validated??null,template:answer.template??null,final:answer.text});
    section(root,'Dialogue state',turn.state);
    section(root,'Complete answer record',answer);
  }
  if(voices(doc).length)section(root,'Speaking order and beliefs',doc.discourse);
  if(doc.claims?.length)section(root,'Actions, speakers and attribution',doc.claims);
  if(doc.rejections?.length)section(root,'Blocked proposals',doc.rejections);
  if(doc.lessons?.length)section(root,'Session definitions in scope',doc.lessons);
  if(doc.timeline?.length)section(root,'Event timeline · passage order',doc.timeline);
  root.append(make('h3','Proposed facts'));
  const checked=doc.verification||[];
  const rejected=checked.filter(v=>v.decision==='reject');
  const accepted=checked.filter(v=>v.decision==='keep');
  if(checked.length){
    root.append(make('p',accepted.length+' kept · '+rejected.length+' rejected. The event classifier scores the wording. The argument verifier checks the relation with its participants marked. Review also checks timing and corrections.'));
    section(root,'Argument verifier · all scores',checked);
  }
  if(!doc.facts.length)root.append(make('p','No facts are available for review.'));
  for(const f of doc.facts){
    const card=make('article');
    card.append(make('strong',label(f)),make('p',f.id+' · '+f.status+' · sentence '+f.source.sentence+
      ' · ['+f.source.span.join(', ')+')'),make('blockquote',slice(doc,f.source.span)));
    const event=eventFor(f);
    if(event){
      card.firstChild.prepend(eventTag(displayStatus(event)));
      if(event.reason)card.append(make('p',eventExplanation(event)));
      if(Number.isFinite(event.score))card.append(make('small',classifierScore(event)));
    }
    const check=event?verifier(f)?.beforeStatus:verifier(f);
    if(event)card.append(make('p',activeFact(f)?'Eligible after review':'Passage only'));
    if(check){
      const line=make('div',null,'verdict');
      if(event)line.append(make('span','Before event classification'));
      line.append(make('span',check.decision==='keep'?'Kept':'Rejected','badge '+(check.decision==='keep'?'same':'changed')));
      if(Number.isFinite(check.score))line.append(make('small','Verifier '+check.score.toFixed(4)));
      else line.append(make('small','No learned score'));
      if(check.predicted)line.append(make('span','Prediction · '+friendly(check.predicted)));
      if(check.reason)line.append(make('span','Check · '+friendly(check.reason)));
      card.append(line);
    }
    const actions=make('div',null,'bar');
    actions.append(button('Show evidence',()=>{$('drawer').close();showPane(true);sourceText([f.source.span]);},'link'),
      button('Correct text',()=>{$('drawer').close();editing(f.source.span);},'link'));
    card.append(actions);root.append(card);
  }
  section(root,'Entities and mentions',{entities:doc.entities,mentions:doc.mentions});
  section(root,'Unresolved and rejected',{unresolved:doc.unresolved,rejected:doc.rejected});
  section(root,'Graph edges and events',{facts:doc.facts,events:doc.events});
  section(root,'Sentence and clause spans',{sentences:doc.sentences,clauses:doc.clauses,stats:doc.stats});
  if(doc.motion?.length)section(root,'Travel roles and destination checks',doc.motion,true);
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
      const badges=make('div',null,'changes');changes(badges,current,i);
      card.append(make('p','Now · '+current.answer.text),badges);
      for(const [label,t,d] of [['Previous',old,previous.doc],['Current',current,doc]]){
        const cited=new Set((t.answer.evidence||[]).map(id=>d.facts.find(f=>f.id===id)?.source.sentence).filter(Boolean));
        if(cited.size)card.append(make('small',label+' evidence'));
        for(const n of cited)card.append(make('blockquote','S'+n+' · '+d.sentences[n-1].text));
      }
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
  const facts=[],past=[],passageOnly=[];
  for(const f of doc.facts){
    const labelEl=make('label'),box=make('input'),body=make('div');
    box.type='checkbox';box.value=f.id;
    box.disabled=!activeFact(f);
    box.onchange=()=>{$('approve').disabled=!root.querySelector('input:checked');};
    body.append(make('strong',label(f)),make('p',f.status+' · sentence '+f.source.sentence),make('blockquote',slice(doc,f.source.span)));
    const e=eventFor(f);
    if(e){
      body.firstChild.prepend(eventTag(displayStatus(e)));
      body.querySelector('p').textContent=['Sentence '+e.source.sentence,e.time?friendly(e.time):null].filter(Boolean).join(' · ');
    }
    if(box.disabled){
      const reason=f.supersededBy?'A later statement replaced this record.':
        e&&!e.eligible?e.reason:verifier(f)?.decision==='reject'?'Rejected during evidence review.':'This record cannot be saved to XDB.';
      body.append(make('small',reason));
    }
    const group=box.disabled?passageOnly:e&&e.status!=='current'?past:facts;
    labelEl.append(box,body);group.push(labelEl);
  }
  for(const [title,group] of [['Current facts',facts],['Completed events and history',past],['Passage only',passageOnly]]){
    if(group.length)root.append(make('h3',title+' · '+group.length),...group);
  }
  $('saveReview').showModal();$('saveReview').scrollTop=0;
}
function save(){
  const approval=savedReview;
  const selectedIds=Array.from($('checks').querySelectorAll('input:enabled:checked'),el=>el.value);
  if(!canAsk()||!approval||!$('saveReview').open||!selectedIds.length||selectedIds.some(id=>!doc.facts.some(f=>f.id===id&&activeFact(f))))return;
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
    a.append(make('strong',factLabel(e.subject,e.relation,e.value,e.modality)),
      make('p','Event '+e.seq+' · revision '+e.revision+' · '+e.docId));
    if(e.modality)a.firstChild.prepend(eventTag(e.modality==='actual'?'current':e.modality));
    if(e.time)a.append(make('p',friendly(e.time)));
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
  $('speech').replaceChildren();$('speech').hidden=true;
  $('timeline').replaceChildren();$('timeline').hidden=$('traceViews').hidden=true;$('proofTitle').hidden=$('path').hidden=false;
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
// Glossary mutations use a separate worker action. No passage or answer can open a lesson.
let lessons=[],history=[],lessonBusy=false;
function lessonCount(){
  $('lessonCount').textContent=lessons.length;
  $('lessonCount').hidden=!lessons.length;
}
function clearProposal(){
  $('proposal').replaceChildren();$('proposal').hidden=true;
  $('lessonError').hidden=true;
}
function lessonError(text){
  $('lessonError').textContent=text;$('lessonError').hidden=false;
  $('lessonError').scrollIntoView({block:'nearest'});
}
function localDefinition(id,source=lessons){
  return source?.find?.(e=>e.id===id);
}
function exportLesson(record){
  const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)+'\n'],{type:'application/json'}));
  const a=make('a');a.href=url;a.download='definition-'+record.term.replace(/[^A-Za-z0-9_-]/g,'-')+'.json';
  $('glossary').append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function describeLesson(record){
  return [record.inverse?'B acts on A':'A acts on B',friendly(record.relation),'Session only'].join(' · ');
}
function renderGlossary(){
  const list=$('lessonList');list.replaceChildren();
  lessonCount();
  if(!lessons.length)list.append(make('p','No terms taught yet. Use A and B for the people in the sentence.'));
  for(const record of lessons){
    const card=make('article'),buttons=make('div',null,'row');
    card.append(make('strong',record.definition),make('p',describeLesson(record)));
    buttons.append(button('Edit',()=>{
      clearProposal();$('definition').value=record.definition;$('definition').focus();
    }),button('Export JSON',()=>exportLesson(record),'exportLesson'),
      button('Delete',()=>reviewChange('drop',record),'dropLesson'));
    card.append(buttons);list.append(card);
  }
  const audit=$('lessonHistory');audit.replaceChildren();
  if(history.length)section(audit,'Session history',history);
  $('undoLesson').disabled=history.reduce((n,r)=>n+(r.op==='undo'?-1:1),0)<=0;
}
function reviewChange(op,record,conflict){
  clearProposal();
  const root=$('proposal');root.hidden=false;
  if(op==='confirm'){
    root.append(make('h3',conflict?'Choose a definition':'Check the meaning'),
      make('strong',record.definition),make('p',describeLesson(record)),
      make('small','Source · '+(typeof record.source==='string'?friendly(record.source):'User definition')),
      make('p','A direct assertion can establish an action. An offer or report alone cannot. Answers that use a definition stay in this passage.'));
    if(conflict)root.append(make('p','Existing definition · '+conflict.definition,'caution'));
  }else if(op==='drop'){
    root.append(make('h3','Delete this definition?'),make('p',record.definition));
  }else{
    root.append(make('h3','Start a new session?'),make('p','This clears the passage, questions and session definitions. Reviewed XDB records stay saved on this device.'));
  }
  const actions=make('div',null,'bar');
  const label=op==='drop'?'Delete definition':op==='reset'?'Start new session':conflict?'Replace definition':'Confirm definition';
  const commit=button(label,()=>changeLesson(op,{lessonId:record?.id,confirmed:true,replace:!!conflict}),'primary');
  commit.id='confirmLesson';
  actions.append(button('Cancel',clearProposal),commit);
  root.append(actions);
  root.scrollIntoView({block:'nearest'});
}
async function changeLesson(op,args={}){
  if(lessonBusy||active||pending||!ready||!$('glossary').open)return;
  lessonBusy=true;
  const n=epoch;
  const locked=[...$('glossary').querySelectorAll('button:enabled,input:enabled')];
  for(const el of locked)el.disabled=true;
  if(op==='preview')clearProposal();
  try{
    const response=await request('lesson',{op,...args});
    if(n!==epoch)return;
    if(response.type!=='lessons')throw Error('The reader could not verify the definition.');
    lessons=response.lessons||[];history=response.history||[];
    if(response.proposal){
      if(args.record)$('definition').value=response.proposal.definition;
      reviewChange('confirm',response.proposal,response.conflict);
    }else if(response.changed||op==='reset'){
      $('glossary').close();
      savedReview=null;
      if(op==='reset'){
        start(null);return;
      }
      if(doc&&!dirty){
        run('Checking the passage with your definitions…',async()=>{
          await index(true);
          notify('Session definitions updated. '+(turns.length?$('message').textContent:'The passage has been read again.'));
        });
      }else notify('Session definitions updated. Read a passage to apply them.');
    }else if(op==='undo')lessonError('There are no more changes to undo.');
  }catch(e){
    if(n===epoch)lessonError(e.message||'Could not read the definition.');
  }finally{
    for(const el of locked)el.disabled=false;
    lessonBusy=false;
    renderGlossary();refresh();
  }
}
$('teach').onclick=()=>{
  $('definition').value='';clearProposal();renderGlossary();
  $('glossary').showModal();$('glossary').scrollTop=0;

};
$('glossary').oncancel=e=>{if(lessonBusy)e.preventDefault();};
$('glossary').onclose=()=>{clearProposal();$('definition').value='';$('lessonFile').value='';};
$('insertExample').onclick=()=>{clearProposal();$('definition').value='A daxed B means A helped B.';$('definition').focus();};
$('definition').oninput=clearProposal;
$('teachForm').onsubmit=e=>{e.preventDefault();changeLesson('preview',{definition:$('definition').value.trim()});};
$('undoLesson').onclick=()=>changeLesson('undo',{confirmed:true});
$('newSession').onclick=()=>reviewChange('reset');
$('importLesson').onclick=()=>$('lessonFile').click();
$('lessonFile').onchange=async()=>{
  const file=$('lessonFile').files[0];$('lessonFile').value='';
  if(!file)return;
  clearProposal();
  try{
    if(file.size>65536)throw Error('Choose a single definition under 64 KB.');
    const record=JSON.parse(await file.text());
    if(!record||typeof record!=='object'||Array.isArray(record))throw Error('Import one exported definition at a time.');
    await changeLesson('preview',{record});
  }catch(e){lessonError(e instanceof SyntaxError?'This file is not valid JSON.':e.message);}
};

let initial=null;
function mode(){
  $('modeLabel').textContent='Graph · '+$('mode').selectedOptions[0].text;
  $('replyNote').textContent={
    conversation:'Conversation explains connected facts using fixed phrases and the selected evidence.',
    template:'Short answer gives a brief response from a fixed template.',
    quote:'Source quote copies the supporting sentences when available.',
  }[$('mode').value];
}
function doneSettings(replay=false,apply=true){
  if(initial&&!apply)$('mode').value=initial.mode;
  initial=null;
  mode();$('config').close();
  if(replay&&canAsk()&&turns.length)run('Replaying the conversation…',()=>index(true,true));
}
for(const story of [...stories,null]){
  const b=button('',()=>{$('samples').close();start(story);});
  b.append(make('strong',story?.name||'Blank passage'),make('span',story?.text||'Write your own passage.'));
  $('stories').append(b);
}
document.querySelectorAll('.exit').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('showChat').onclick=()=>showPane(false);
$('showSource').onclick=()=>showPane(true);
$('settings').onclick=$('options').onclick=()=>{initial=settings();mode();$('config').showModal();};
$('config').oncancel=e=>{e.preventDefault();doneSettings(false,false);};
$('config').querySelector('.exit').onclick=()=>doneSettings(false,false);
$('applyConfig').onclick=()=>doneSettings();
$('mode').onchange=mode;
$('showSpeech').onclick=()=>{if(canAsk())proof(turns[selected],'speech');};
$('showTimeline').onclick=()=>{if(canAsk())proof(turns[selected],'timeline');};
$('showPath').onclick=()=>{if(canAsk())proof(turns[selected],'path');};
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
$('replayConfig').onclick=()=>doneSettings(true);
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
