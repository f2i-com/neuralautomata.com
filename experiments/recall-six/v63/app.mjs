import {start} from '../../recall-chat/engine.mjs';
import {generate,encode} from '../core.mjs';
import {workspace,prepare,finish} from './chat.mjs';
import {openStore} from '../storage.mjs';

const el=id=>document.getElementById(id);
const entry=el('entry'),feed=el('feed'),welcome=el('welcome'),box=el('snapshot');
const modes={
  A:['Transformer','Recent text only. Memory and graph unavailable.'],
  B:['Memory','Read approved facts directly. Graph unavailable.'],
  C:['Graph','Search up to 64 earlier messages. No saved facts.'],
  D:['Combined','Use up to 64 earlier messages and your approved facts.']
};
const keys=Object.keys(modes),usesMemory=key=>key==='B'||key==='D';
const labels={add:'Addition',correction:'Correction',conflict:'Disputed',duplicate:'Already approved'};
const intro='I’m based in Perth. Nora calls Cairns home.';
const topics=['I’ve been getting into photography.','I’m still learning.','Let’s talk about music instead.'];
const examples={
  hello:['hey'],
  profile:['My name is Mia. I live in Perth. I like painting.'],
  people:['Nora lives in Cairns. Owen lives in Darwin.','Where does Nora live?','What about Owen?'],
  wording:[intro,'Which city is Nora in?','And me?'],
  topics:[...topics,'What did we talk about first?'],
  thread:[intro,...topics,
    'Classical music helps me unwind after a busy day. I sometimes put it on during the long bus ride home.',
    'On the weekend I sometimes get off a stop early to take a few photos by the river.',
    'Back to Nora, where’s home for her?'],
  plan:['It is not Friday but Monday. What is the day now?'],
  friend:['Mira is friends with Leo. Leo lives in Perth.','Actually, Leo lives in Hobart.','Where does Mira’s friend live?'],
  dispute:['Leo lives in Perth.','Jo says Leo lives in Sydney.','Where does Leo live?']
};
const sequences={
  wording:'Try another way to ask about a city. You can edit any message.',
  thread:'Take a detour, then come back to Nora. Send each message to continue.',
  topics:'Share an interest, change the subject and ask about the first topic.',
  people:'Send each message to see whether Recall follows the change of person.'
};
let model,w,store,damaged=false,mode='D',running=false,saving=false,stop=false;
let last=null,review=null,scenario=null,turn=0;
const chats={A:[],B:[],C:[],D:[]};
const status=text=>{el('state').textContent=text};
const notice=text=>{el('notice').textContent=text};

function append(parent,tag,content,cls=''){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  node.textContent=content;
  parent.appendChild(node);
  return node;
}
function action(parent,label,fn,cls=''){
  const button=append(parent,'button',label,cls);
  button.addEventListener('click',()=>{if(!running&&!saving)fn()});
  return button;
}
function controls(){
  const busy=running||saving,empty=!entry.value.trim();
  const blocked=busy||!model||!w;
  for(const button of document.querySelectorAll('[data-mode]')){
    const key=button.getAttribute('data-mode');
    button.disabled=blocked||damaged&&usesMemory(key);
    button.setAttribute('aria-pressed',String(key===mode));
  }
  for(const button of document.querySelectorAll('[data-example]'))button.disabled=blocked||!!review;
  el('mode').textContent=modes[mode][1];
  const n=chats[mode].length;
  el('turns').textContent=n?(n===1?'1 exchange':n+' exchanges'):'';
  const length=empty?0:encode(entry.value.trim()).length+2;
  el('limit').textContent=length+' / 160 tokens';
  entry.disabled=busy||!w;
  el('send').disabled=blocked||damaged&&usesMemory(mode)||empty||length>160;
  el('compare').disabled=el('send').disabled||damaged;
  el('review').disabled=busy||!w||empty&&!chats[mode].length||damaged||!!review;
  el('review').textContent=empty&&chats[mode].length?'Review last message':'Review facts';
  el('retry').disabled=blocked||!last;
  el('progress').hidden=!running;
  el('stop').disabled=stop;
  el('reset').disabled=busy||!w;
  for(const button of document.querySelectorAll('aside button,aside input'))button.disabled=busy||!w;
  box.disabled=busy||!w;
  el('sleep').disabled=busy||!w||!w.entries().length||damaged||!!review;
  el('import').disabled=busy||!w||!box.value.trim()||!!review;
  el('export').disabled=busy||!w||damaged;
  el('hint').textContent=length>160?'Shorten the message to send it. You can still review facts.':
    review?'Review in Memory. Resolve pending facts before another review.':
    !model?'Sending requires the on-device writer.':
    damaged&&usesMemory(mode)?'Restore memory, clear this workspace or choose A or C.':
    'Enter to send · Shift + Enter for a new line';
}
function approvedState(instance=w){
  const {pendingKeys,...state}=instance.snapshot();
  return state;
}
function clearReplay(){
  last=null;
  hideSuggestions();
  feed.textContent='';
  feed.className='';
  for(const key of keys)chats[key]=[];
  feed.appendChild(welcome);
}
function discard(){
  review=null;
  w.reject();
  el('pending').textContent='';
}
function clearDrafts(){
  discard();
  scenario=null;
  entry.value='';
  box.value='';
  el('guide').hidden=true;
  el('guide').textContent='';
  el('restore').textContent='';
  el('confirm').textContent='';
  clearReplay();
}
async function clearCache(){
  try{await model?.reset()}
  catch(error){model=null;el('online').textContent='Writer unavailable';status(error.message+' Reload before sending.')}
}
async function newChat(){
  if(saving||running||!w)return;
  saving=true;
  clearDrafts();
  notice('');
  controls();
  status('All chats cleared. Approved facts kept.');
  await clearCache();
  saving=false;
  controls();
  entry.focus();
}
function example(key,step=0){
  hideSuggestions();
  scenario={key,step};
  const question=step===examples[key].length-1;
  entry.value=examples[key][step];
  const guide=el('guide');
  guide.hidden=question&&examples[key].length===1&&!['plan','profile'].includes(key);
  guide.textContent=sequences[key]?(step+1)+' / '+examples[key].length+' · '+sequences[key]:
    key==='profile'?'Try this fictional profile. Send it for this chat or choose Review facts to keep details for later.':
    question?'Send your question or choose Compare all 4.':
    'Edit the statement or choose Review facts. Nothing is saved until you approve.';
  status('');
  controls();
  entry.focus();
}
function hideSuggestions(){
  el('suggestions').textContent='';
  el('suggestions').hidden=true;
}
function suggest(texts){
  hideSuggestions();
  const panel=el('suggestions');
  for(const text of texts)action(panel,text,()=>{
    entry.value=text;
    scenario=null;
    hideSuggestions();
    el('guide').hidden=true;
    controls();
    entry.focus();
  });
  panel.hidden=!texts.length;
}
function profilePrompts(approved){
  const prompts={name:'What’s my name?',city:'Where do I live?',hobby:'What do I like?'};
  if(approved){
    if(!usesMemory(mode))return;
    const fields=new Set(w.entries().filter(row=>row.subject==='You').map(row=>row.relation));
    suggest(Object.entries(prompts).filter(([field])=>fields.has(field)).map(([,prompt])=>prompt));
  }else suggest(Object.values(prompts));
}
function afterReview(){
  if(scenario?.key==='profile'){
    scenario=null;
    profilePrompts(true);
    return;
  }
  if(sequences[scenario?.key]){
    const {key}=scenario;
    scenario=null;
    if(usesMemory(mode)&&(key==='people'||key==='wording'||key==='thread'))suggest([examples[key].at(key==='thread'?-1:1)]);
    return;
  }
  if(!scenario||examples[scenario.key].length===1)return;
  const {key,step}=scenario;
  if(step===0&&key!=='plan')example(key,1);
  else if(step===1){
    const guide=el('guide');
    guide.hidden=false;
    guide.textContent='Try the question without earlier messages. ';
    action(guide,'New chat with question',async()=>{await newChat();example(key,2)});
  }
}
function memory(){
  const list=el('facts'),rows=w.entries();
  list.textContent='';
  el('count').textContent=rows.length+' / 64 facts';
  el('scope').textContent=damaged?'Damaged snapshot · B and D unavailable':
    store?'Local to this SoftN player':'Temporary session · Export before closing';
  if(damaged)append(list,'p','Clear this workspace or restore a valid snapshot to use memory.');
  else if(!rows.length)append(list,'p','Nothing saved yet. Review a message to choose what stays.');
  for(const row of rows){
    const item=append(list,'div','','fact');
    append(item,'div',row.subject+' · '+row.relation+' → '+row.value);
    const line=append(item,'div','','row');
    append(line,'small','Approved · r'+row.revision+' · '+row.sourceTurn);
    const owner=row.subject==='You'?'your':row.subject+'’s';
    const button=action(line,'Forget',()=>confirm('Forget '+owner+' '+row.relation+' and clear all chats?',()=>w.forget(row.id),'Fact forgotten.'));
    button.setAttribute('aria-label','Forget '+row.subject+' '+row.relation);
  }
}
function confirm(text,fn,message){
  const panel=el('confirm');
  panel.textContent='';
  append(panel,'p',text);
  const row=append(panel,'div','','row');
  action(row,'Confirm',()=>change(fn,message),'danger').focus();
  action(row,'Cancel',()=>{panel.textContent=''});
}
async function change(fn,message,advance=false){
  if(saving||running)return;
  saving=true;
  controls();
  try{
    await fn();
    const demo=advance?scenario:null;
    damaged=false;
    clearDrafts();
    memory();
    notice(message);
    status('Memory updated. Chats and earlier results cleared.');
    await clearCache();
    if(demo){scenario=demo;afterReview()}
  }catch(error){
    notice(error.message);
  }finally{
    saving=false;
    controls();
  }
}
function inspect(){
  if(!w||review||saving||running||damaged)return;
  try{
    const panel=el('pending');
    const source=entry.value.trim()||chats[mode].at(-1)?.[0];
    if(!source)return;
    const proposal=w.preview(source,'user-'+(++turn));
    notice('');
    el('confirm').textContent='';
    el('restore').textContent='';
    if(!proposal.items.length){
      w.reject();
      status('No supported facts to save. Try “I live in Perth.”');
      return;
    }
    review=proposal;
    hideSuggestions();
    last=null;
    // Do not reuse an old checked answer as text input while a replacement
    // or disagreement is under review, including after a mode switch.
    if(proposal.items.some(item=>item.kind==='conflict'||item.kind==='correction'))clearReplay();
    else renderHistory();
    const choices=[];
    panel.textContent='';
    append(panel,'h3',proposal.items.length===1?'Review one fact':'Review '+proposal.items.length+' facts');
    append(panel,'p','Saving starts a new chat. Unchecked details stay unsaved.');
    proposal.items.forEach((item,i)=>{
      const row=append(panel,'div','','fact');
      append(row,'strong',labels[item.kind]+' · '+item.subject+' · '+item.relation);
      append(row,'p','“'+item.span+'”','source');
      append(row,'div',(item.current||'No previous value')+' → '+item.value);
      if(item.duplicate)return;
      const label=append(row,'label','', 'select');
      const check=append(label,'input','');
      check.setAttribute('type','checkbox');
      check.checked=item.kind!=='conflict';
      append(label,'span',item.kind==='conflict'?'Use '+item.value+'?':'Approve '+item.value);
      choices.push({i,check});
    });
    if(proposal.skipped.length)append(panel,'p',proposal.skipped.length+' unsupported statements skipped.');
    if(proposal.items.some(item=>item.kind==='conflict'))append(panel,'p','Which value should be used? Select one per field or reject to keep the approved value.');
    const actions=append(panel,'div','','row approval');
    if(choices.length)action(actions,'Approve selected',()=>{
      const indices=choices.filter(c=>c.check.checked).map(c=>c.i);
      if(!indices.length){notice('Select a proposed value or reject the review.');return}
      change(()=>w.commit(indices,proposal.revision),'Approved '+indices.length+(indices.length===1?' fact.':' facts.'),true);
    },'primary');
    action(actions,choices.length?'Reject':'Close',()=>{
      discard();
      notice('Memory unchanged.');
      last=null;
      renderHistory();
      if(scenario?.key==='profile'||scenario?.step===1||!choices.length)afterReview();
      else {scenario=null;el('guide').hidden=true}
      controls();
    });
    status('Pending review in Memory. Nothing saved yet.');
    controls();
    panel.querySelector('input,button')?.focus();
  }catch(error){notice(error.message)}
}
async function checkImport(){
  try{
    const text=box.value;
    const value=JSON.parse(text);
    if(!value||typeof value!=='object')throw Error();
    const restored=await workspace({initial:value,save:store?.save,clear:store?.clear});
    if(text!==box.value||running||saving)return;
    const panel=el('restore');
    panel.textContent='';
    append(panel,'p','Replace approved memory and clear chats?');
    for(const row of restored.entries())append(panel,'p',row.subject+' · '+row.relation+' → '+row.value);
    action(panel,'Restore snapshot',()=>change(async()=>{
      if(text!==box.value)throw Error('Check this snapshot again.');
      await store?.save(approvedState(restored));
      w=restored;
    },'Snapshot restored.'));
    notice('Snapshot validated.');
  }catch{
    el('restore').textContent='';
    notice('Invalid snapshot. No changes applied. Paste an intact export.');
  }
}
function renderHistory(showWelcome=true){
  feed.textContent='';
  feed.className='';
  if(showWelcome&&!chats[mode].length)feed.appendChild(welcome);
  for(const [index,[question,reply,source]] of chats[mode].entries()){
    append(feed,'div',question,'question');
    append(feed,'small','Message '+(index+1)+' · '+source,'byline');
    append(feed,'div',reply,'raw');
  }
  feed.scrollTop=feed.scrollHeight;
}
const ms=n=>Number.isFinite(n)?n.toFixed(1)+' ms':'Unavailable';
// The ordinary chat shows a single answer. Always keep the original writer
// text and token trace inspectable when a checker or clarification intervenes.
function display(card,result,input,draft,label){
  const {raw,mode:key,status:state}=result;
  const casual=state==='creative',ok=raw.status==='ok';
  const checked=ok&&!casual&&result.checked&&result.checked!=='Unavailable';
  const corrected=checked&&result.checked!==raw.text;
  const source=corrected?result.origin:checked&&result.verified?'Generated · checked':'Generated';
  const reply=corrected?result.checked:raw.text;
  if(!input.compare&&ok){
    label.textContent=source;
    draft.textContent=reply;
    draft.className=corrected?'checked':'raw';
  }
  // Tell readers when an older statement returned as evidence even after
  // the writer could no longer fit the whole exchange in its prompt.
  if(!input.compare&&checked&&result.verified&&result.evidence.length){
    const refs=new Set();
    for(const e of result.evidence){
      if(e.source==='cell')refs.add('Approved memory');
      else if(e.source==='visible'&&Number.isInteger(e.sourceTurn)&&e.sourceTurn>=0){
        // The event planner numbers visible facts within the writer's
        // excerpt. The longer reader already supplies absolute indices.
        const index=e.sourceTurn+(/^v\d+-/.test(e.id)?result.dropped:0);
        const old=index<result.dropped;
        refs.add('Message '+(index+1)+(old?' · outside recent text':''));
      }
    }
    if(refs.size)append(card,'p',[...refs].join(' + '),'trace');
  }
  const details=append(card,'details','');
  append(details,'summary','Inspect '+key+' · '+result.ids.length+' tokens');
  const turns=result.readTurns||0;
  append(details,'p','The writer kept '+result.history.length+' of '+input.history.length+
    ' earlier exchanges in its prompt. The reader looked back through '+turns+
    (turns===1?' message.':' messages.'));
  const detail=append(input.compare&&!casual?card:details,'div','','outcome');
  const text=(label,value,cls)=>{
    append(detail,'strong',label);
    append(detail,'div',value,cls);
  };
  if(!input.compare&&corrected)text('Generated draft',raw.text,'raw');
  if(casual)append(detail,'p','Generated conversation · No factual check.');
  else text('Evidence · '+state,result.reason||result.value||'Unavailable','evidence');
  if(result.evidence.length){
    const path=result.evidence.flatMap((row,i,rows)=>
      i&&row.subject===rows[i-1].value?[row.relation,row.value]:[row.subject,row.relation,row.value]).join(' → ');
    append(detail,'div',path,'path');
  }
  if(!casual&&input.compare)text(result.origin==='Unavailable'?'Checked reply':result.origin||'Checked reply',result.checked||'Unavailable','checked');
  if(!casual&&result.failure&&result.failure!==result.reason)append(detail,'p',result.failure);
  if(raw.error)append(card,'p',raw.error);
  const line=(label,value)=>{
    append(details,'strong',label);
    append(details,'pre',value);
  };
  line('Writer input'+(result.clipped?' · '+result.clipped+' leading tokens clipped, see IDs':''),result.prompt);
  line('Input IDs',result.ids.join(' '));
  line('Generated IDs',raw.tokens.join(' '));
  const skipped=input.history.slice(0,result.dropped);
  line('Exchanges omitted from the writer’s recent text',skipped.length?JSON.stringify(skipped):'None');
  line('Budget',result.cost+' evidence tokens · '+(result.overflow?'overflow':'within limit')+' · '+result.reserve+' reserved');
  line('Active facts',usesMemory(key)?input.facts.map(r=>r.subject+' / '+r.relation+' / '+r.value+' · r'+r.revision).join('\n')||'None':'Unavailable');
  line('Plan',key==='A'?'Unavailable':JSON.stringify(result.plan));
  line('Ordered links',key==='A'||key==='B'?'Unavailable':result.evidence.map(r=>r.id+' · '+r.source+' · '+(r.span||r.sourceTurn)).join('\n')||'None');
  line('Cell reads',usesMemory(key)?result.evidence.filter(r=>r.source==='cell').map(r=>
    r.id+' · cell '+r.index+' · rank '+r.rank+' · r'+r.revision+' · '+r.sourceTurn).join('\n')||'None':'Unavailable');
  const count=raw.tokens.length-(raw.tokens.at(-1)===3?1:0);
  line('Greedy · Seed '+result.seed,raw.status+' · '+count+' reply tokens'+(count===96?' · length limit':''));
  line('Timing','Lookup '+ms(result.ms)+' · First token '+ms(raw.firstMs)+' · Generation '+ms(raw.ms));
  return [input.question,reply,source];
}
function capture(compare){
  const dialogue=chats[mode].slice();
  const history=dialogue.map(([q,a])=>[q,compare?'Okay.':a]);
  const prepared=scenario&&examples[scenario.key][scenario.step]===entry.value.trim();
  const members=compare?keys:[mode],memory=members.some(usesMemory);
  return {question:entry.value.trim(),members,dialogue,history,compare,seed:0,prepared:prepared?scenario:null,
    snapshot:memory?w.snapshot():null,facts:memory?w.entries():[]};
}
async function run(compare=false,replay=false){
  if(running||saving||!w||!model||replay&&!last)return;
  const input=replay?last:capture(compare);
  if(!input.question||encode(input.question).length>158)return;
  if(damaged&&input.members.some(usesMemory))return;
  running=true;
  stop=false;
  last=input;
  controls();
  status('');
  el('stop').focus();
  hideSuggestions();
  el('guide').hidden=true;
  scenario=null;
  let completed=0;
  try{
    if(input.compare){
      feed.textContent='';
      feed.className='compare';
      append(feed,'small','Read only · Same visible turns and question. '+(input.history.length?'Prepared “Okay.” replaces earlier generated replies.':''),'note');
    }else{
      chats[mode]=input.dialogue.slice();
      renderHistory(false);
    }
    if(input.prepared)append(feed,'small','Suggested message','suggested');
    append(feed,'div',input.question,'question');
    const grid=append(feed,'div','','results');
    for(const key of input.members){
      if(stop)break;
      const step=key+' · '+modes[key][0];
      el('step').textContent='Running '+(completed+1)+' of '+input.members.length+' · '+step;
      const at=performance.now();
      const card=append(grid,'article','','answer');
      card.setAttribute('data-result',key);
      if(input.compare)append(card,'h3',step);
      const label=append(card,'small','Generating…','byline');
      const draft=append(card,'div','Reading…','raw');
      draft.setAttribute('aria-live','polite');
      if(!input.compare)feed.scrollTop=feed.scrollHeight;
      const request={history:input.history,question:input.question,seed:input.seed};
      if(usesMemory(key))request.snapshot=input.snapshot;
      const t=await prepare(request,key,{full:key==='A'&&!input.compare});
      const raw=await generate(t,model,{stopped:()=>stop});
      if(stop)raw.status='cancelled';
      if(usesMemory(key))await store?.check();
      const result=await finish(t,raw,usesMemory(key)?w.snapshot():undefined);
      if(result.stale)throw Error('Memory changed during the reply. Ask again.');
      card.setAttribute('data-status',raw.status);
      label.textContent=raw.status==='ok'?'Generated':raw.status;
      draft.textContent=raw.text||'No reply';
      if(raw.status==='cancelled'){draft.textContent='Stopped.';break}
      const exchange=display(card,result,input,draft,label);
      card.setAttribute('data-ms',String(performance.now()-at));
      if(!input.compare&&raw.status==='ok'){
        chats[mode].push(exchange);
        if(!replay||entry.value.trim()===input.question)entry.value='';
      }
      completed++;
    }
    status(stop?'Stopped. Replay to replace this run.':
      input.compare?'Compared all four modes. No changes to chat or memory.':'');
    if(!input.compare)feed.scrollTop=feed.scrollHeight;
    else feed.scrollTop=0;
    if(!input.compare&&completed&&!replay&&!stop&&input.prepared&&chats[mode].length>input.dialogue.length){
      const {key,step}=input.prepared;
      if(key==='profile')profilePrompts(false);
      if(sequences[key]&&step+1<examples[key].length){
        const panel=el('suggestions');
        panel.hidden=false;
        const next=examples[key][step+1];
        if(key==='thread')append(panel,'span','Next · '+(step+2)+' / '+examples[key].length);
        action(panel,next,()=>example(key,step+1));
      }else if(key==='thread'){
        status('Open Inspect to compare the writer’s recent text with the evidence it received.');
      }
    }
  }catch(error){
    status(error.message);
    if(input.snapshot){
      feed.textContent='';
      last=null;
    }
  }finally{
    running=false;
    controls();
    if(!input.compare)entry.focus();
  }
}
for(const button of document.querySelectorAll('[data-mode]')){
  button.addEventListener('click',()=>{
    if(running||saving)return;
    mode=button.getAttribute('data-mode');
    last=null;
    hideSuggestions();
    renderHistory();
    status('Each mode keeps its own chat.');
    controls();
  });
}
for(const button of document.querySelectorAll('[data-example]')){
  button.addEventListener('click',()=>example(button.getAttribute('data-example')));
}
el('reset').addEventListener('click',newChat);
el('send').addEventListener('click',()=>run());
el('compare').addEventListener('click',()=>run(true));
el('retry').addEventListener('click',()=>run(false,true));
el('stop').addEventListener('click',()=>{stop=true;el('step').textContent='Stopping…';controls()});
el('review').addEventListener('click',inspect);
el('clear').addEventListener('click',()=>confirm('Erase all Recall 6.3 facts, local snapshots, drafts and chats?',()=>w.clear(),'Workspace cleared.'));
el('sleep').addEventListener('click',()=>change(()=>w.sleep(),'Sleep finished.'));
el('export').addEventListener('click',()=>{
  box.value=JSON.stringify(approvedState());
  el('restore').textContent='';
  controls();
  box.focus();
  box.select?.();
});
el('import').addEventListener('click',checkImport);
box.addEventListener('input',()=>{el('restore').textContent='';controls()});
entry.addEventListener('input',()=>{
  if(entry.value.trim())hideSuggestions();
  if(scenario&&entry.value.trim()!==examples[scenario.key][scenario.step]){
    scenario=null;
    el('guide').hidden=true;
  }
  controls();
});
entry.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){
    event.preventDefault();
    if(!el('send').disabled)run();
  }
});
async function boot(){
  controls();
  // The host assigns an isolated storage origin per SoftN app ID. Imported
  // files receive an archive-specific origin, separate from either web app.
  try{store=await openStore()}catch{store=null}
  const persistence={save:store?.save,clear:store?.clear};
  try{
    const initial=store?.initial===undefined?undefined:JSON.parse(store.initial);
    if(initial!==undefined&&!initial)throw Error();
    w=await workspace({...persistence,initial});
  }catch{
    w=await workspace(persistence);
    damaged=true;
  }
  memory();
  controls();
  try{
    model=await start();
    el('online').textContent='On device · ZIPP';
  }catch(error){
    el('online').textContent='Writer unavailable';
    status('Open with a SoftN player that supports WebAssembly SIMD. '+error.message);
  }
  controls();
}
boot().catch(error=>{el('online').textContent='Unavailable';status(error.message)});
