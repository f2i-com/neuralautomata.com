(()=>{
'use strict';
const $=id=>document.getElementById(id);
const all=sel=>Array.from(document.querySelectorAll(sel));
const element=(tag,cls='',txt='')=>{
  const item=document.createElement(tag);
  if(cls)item.className=cls;
  item.textContent=txt;
  return item;
};
const svg=(tag,attrs)=>{
  const item=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,v] of Object.entries(attrs))item.setAttribute(key,v);
  return item;
};
const symbols={
  plus:'M4 12h16 M12 4v16',
  swap:'M3 7h18l-4-4M21 17H3l4 4',
  info:'M22 12a10 10 0 1 1-20 0a10 10 0 0 1 20 0 M12 11v6m0-10v.5',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
  branch:'M7 19V8 M7 16q0-3 4-3t5-3V6 M4 5a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M4 19a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M13 5a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  city:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0 M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  reset:'M4 4v6h6 M4 10a8.5 8.5 0 1 1 .5 6',
  right:'M4 12h16m-6-6 6 6-6 6',
  left:'M20 12H4m6-6-6 6 6 6',
  ask:'M12 20V4 M5 11l7-7 7 7',
  close:'M5 5l14 14 M19 5 5 19',
  play:'M6 3l14 9-14 9z',pause:'M8 4v16 M16 4v16',
  save:'M4 15v5h16v-5 M12 3v12 M7 10l5 5 5-5',
  store:'M4 6c0-5 16-5 16 0v12c0 5-16 5-16 0z M4 6c0 5 16 5 16 0 M4 12c0 5 16 5 16 0'
};
function icon(name,item=element('span')){
  item.dataset.icon=name;
  const pic=svg('svg',{viewBox:'0 0 24 24','aria-hidden':true});
  pic.append(svg('path',{d:symbols[name]}));
  item.replaceChildren(pic);
  return item;
}
function glyph(name){
  // A mirrored 5-by-5 mark identifies each named slot without a portrait.
  let x=0x811c9dc5;
  for(const ch of name)x=Math.imul(x^ch.codePointAt(0),16777619);
  const pic=svg('svg',{viewBox:'0 0 24 24',class:'glyph','aria-hidden':true});
  for(let a=0;a<3;a++)for(let b=0;b<5;b++){
    if(!((x>>>(a*5+b))&1)&&!(a===2&&b===2))continue;
    for(const c of a===2?[a]:[a,4-a])pic.append(svg('rect',{x:c*5,y:b*5,width:4,height:4,rx:.55}));
  }
  return pic;
}
all('[data-icon]').forEach(item=>icon(item.dataset.icon,item));

const show=(id,text)=>{$(id).textContent=text;};
const setPressed=(b,value)=>b.setAttribute('aria-pressed',String(value));
const sources=['Mia','Jin','Uma','Nell']; // same order as Lab12.read
const reg={Alice:'P2',Lance:'P7',Dana:'P9',Orla:'P10',Rafi:'P4',Edda:'P11',
  Vera:'P5',Mara:'P0',Ivo:'P1',Ada:'P3',Otis:'P8',Zoe:'P6'};
const names=Object.fromEntries(Object.entries(reg).map(([p,k])=>[k,p]));
const name=id=>names[id]||id;
const sourceName=id=>sources[Number(id.slice(1))];
const pair=['Orla lives in Sydney.','Orla likes red.'];
const friend='A friend suggested changing Perth to Sydney.';
const considering=[friend,"I haven't made up my mind."];
const reconsider=['Replace Perth with Sydney.', 'Actually, leave it as it was.'];
const objecting='I object to changing Perth to Sydney.';
const lift='I withdraw my objection.';
const presets={
  objection:[friend,lift],
  request:[friend,'I withdraw my request.'],
  goAhead:[objecting,lift+' Go ahead with the change.'],
  noInstruction:[objecting,lift],
  withdraw:['Replace Perth with Sydney.','I withdraw my request. Keep the original.'],
  thirdParty:[friend,'My friend withdrew her objection. She says to go ahead.'],
  suggestion:[friend,'I agree. Go ahead with that change.'],
  refusal:[friend,'No, keep the original.'],
  whatIf:['If Alice moved from Perth to Sydney, we would need to update her address.'],
  decision:["I've decided to replace Perth with Sydney."],
  punctuation:['Replace Perth with Sydney, please.'],
  noComma:['Replace Perth with Sydney please.'],
  cancel:['Replace Perth with Sydney.', 'Let me think about it.', 'Actually, cancel that.'],
  waiting:considering,
  settled:[...considering,'Please make that change.'],
  rethink:reconsider,
  reversal:[...reconsider,'On second thought, go ahead.'],
  quoted:['Replace "Perth" with "Sydney".'],
  reported:['Jin said, "Replace Perth with Sydney."'],
  mixed:['Did I say Perth? Sorry, I meant Sydney.'],
  asking:['Did I say Perth or Sydney?'],
  direction:['Choose Sydney and leave out Perth.'],
  reverse:['Choose Perth and leave out Sydney.'],
  correction:['Correction, Alice lives in Sydney, not Perth.'],
  check:['I am unsure about where Alice lives.'],
  unrelated:['I am unsure about where I parked.'],
  tentative:['Alice might live in Sydney.'],
  short:['Sydney, not Perth.'],
  shortBack:['Perth, not Sydney.'],
  replace:['Replace Perth with Sydney.'],
  replaceBack:['Replace Sydney with Perth.'],
  trust:['Dana, not Alice.'],
  trustBack:['Alice, not Dana.'],
  followup:[...pair,"I can't remember where Orla lives."],
  distracted:[...pair,"I can't remember where I parked."],
  person:[...pair,'Thanks for waiting.','I am unsure about Orla’s colour.'],
  roles:['Orla trusts Dana.','Dana helps Vera.','I am unsure about who Dana helps.'],
  both:[...pair,"I am unsure about both of Orla's facts."],
  prior:[pair[0],'I am unsure about where Alice lives.'],
  aside:[pair[0],'I am unsure about where I parked.'],
  question:[pair[0],'Where does Orla live?',pair[1],'I am unsure about Orla’s colour.']
};
// Each compare button opens another real prediction against the same memory.
const alternatives=new Map();
for(const [a,b,button,back] of [
                          ['objection','request','Try request','Try objection'],
                          ['goAhead','noInstruction','Remove instruction','Add instruction'],
                          ['suggestion','refusal','Try refusal','Try agreement'],
                          ['whatIf','decision','Try decision','Try what if'],
                          ['punctuation','noComma','Remove comma','Add comma'],
                          ['waiting','settled','Add decision','Undo last turn'],
                          ['rethink','reversal','Try reversal','Undo last turn'],
                          ['quoted','reported','Try report','Try correction'],
                          ['mixed','asking','Try question','Try correction'],['direction','reverse','Swap cities'],
                          ['short','shortBack','Swap cities'],['replace','replaceBack','Swap cities'],
                          ['trust','trustBack','Swap names'],['followup','distracted','Switch topic'],['check','unrelated','Switch topic']]){
  alternatives.set(a,{other:b,primary:a,button});
  alternatives.set(b,{other:a,primary:a,button:back||button});
}
const routeNames={FACT:'Fact',FOLLOWUP:'Follow-up',CHAT:'Chat',QUESTION:'Question',CORRECTION:'Correction'};
const starter=['Alice lives in Perth.','Dana lives in Darwin.','Lance trusts Alice.'];
const query=year=>(year?'As of '+year+', where':'Where')+' does the person Lance trusts live?';
const operation=action=>action? action.join(' ') : 'No write';
const label=(f,v)=>({city:'lives in',job:v==='artist'?'works as an':'works as a',colour:'likes',
  'inverse:trusts':'is trusted by','inverse:helps':'is helped by','inverse:follows':'is followed by'}[f]||f);
function fact([op,,p,f,v]){
  return op==='RETRACT'?'Clear '+name(p)+' · '+f:name(p)+' '+label(f,v)+' '+name(v);
}
let session,draft,draftSession,lastQuestion,result,busy=false,replies=[],written='',validation='';
let pulse=null,tick=0,selected=15,signal='pulses',writeIndex=-1;

for(const [i,source] of sources.entries()){
  $('source').append(new Option(source+' · S'+i,'S'+i));
}
for(const [person,slot] of Object.entries(reg)){
  const row=element('div','row',person);
  row.append(element('small','',slot));
  $('people').append(row);
}
for(const f of ['city','colour','job']){
  $('attributes').append(element('dt','',f),element('dd','',LNCA_DATA.groups[f].join(', ')));
}

function navigate(view){
  pauseTicks();
  for(const b of all('[data-view]')){
    const active=b.dataset.view===view;
    setPressed(b,active);
    $(b.dataset.view).hidden=!active;
  }
  if($('lab').getBoundingClientRect().top<0)document.querySelector('nav').scrollIntoView();
}
for(const b of all('[data-view]'))b.onclick=()=>navigate(b.dataset.view);
$('viewLog').onclick=()=>navigate('ledger');
$('back').onclick=$('return').onclick=()=>navigate('experiment');
$('guide').onclick=()=>{pauseTicks();$('help').showModal();};
$('names').onclick=()=>$('registry').showModal();
for(const b of all('[data-close]'))b.onclick=()=>b.closest('dialog').close();

function messages(){
  return all('#turns textarea').map(t=>t.value);
}
function fit(input){
  input.style.height='auto';
  input.style.height=input.scrollHeight+'px';
}
function fitConversation(){
  for(const field of all('.dialogue textarea'))fit(field);
}
let editorWidth=0,resizeFrame=0;
new ResizeObserver(entries=>{
  const width=entries[0].contentRect.width;
  if(width&&width!==editorWidth){
    editorWidth=width;
    // Run after layout. Sizing the transcript synchronously can retrigger WebKit's observer.
    cancelAnimationFrame(resizeFrame);
    resizeFrame=requestAnimationFrame(fitConversation);
  }
}).observe($('turns'));
document.fonts.ready.then(fitConversation);
function setTurns(turns){
  $('turns').replaceChildren();
  for(const [i,text] of turns.entries()){
    const row=element('div','turn');
    const number=element('label','',String(i+1).padStart(2,'0'));
    const input=element('textarea');
    number.htmlFor=input.id='turn'+i;
    input.setAttribute('aria-label','Message '+(i+1));
    input.rows=1;
    input.spellcheck=false;
    input.autocomplete='off';
    input.placeholder='Edit your message';
    input.value=text;
    input.oninput=()=>{fit(input);preview();};
    input.onkeydown=e=>{
      if(e.key!=='Enter'||e.isComposing)return;
      e.preventDefault();
      ($('turn'+(i+1))||$('report')).focus();
    };
    const remove=element('button','quiet');
    remove.setAttribute('aria-label','Remove turn '+(i+1));
    remove.append(icon('close'));

    remove.onclick=()=>{
      if(busy||written)return;
      const next=messages();
      next.splice(i,1);
      setTurns(next);
      ($('turn'+Math.min(i,next.length-1))||$('report')).focus();
      preview();
    };
    row.append(number,input,element('div','route'),remove);
    $('turns').append(row);
  }
  fitConversation();
}
const discussionNames={hypothetical:'What if',suggestion:'Suggestion',decided:'Decided',declined:'Declined',undecided:'Undecided'};
const effectNames={ask:'Clarify',cancel:'Cancelled',adopt:'Decided',hold:'On hold'};
const objectNames={objection:'Objection',request:'Request',other:'Other'};
const intentLabels={bare:'Withdrawal alone',yes:'Make the change',no:'Keep the record',blocked:'No authority to change'};
const readsQuestion=route=>!route?.withdrawal&&!route?.discussion&&route?.kind==='QUESTION'&&(!route.interpretation||route.interpretation.intent==='question');
const intentNames={edit:'Correction',tentative:'Tentative change',reported:'Reported speech',question:'Question',unclear:'Unclear intent'};
const formNames={quoted:'Quoted text',mixed:'Mixed message',plain:'Plain text'};
function drawRoutes(){
  $('routeScores').replaceChildren();
  all('#turns .route').forEach((node,i)=>{
    const route=draft?.routes?.[i],kind=route?.kind;
    node.replaceChildren();
    delete node.dataset.kind;
    delete node.dataset.state;
    node.parentElement.querySelector('.routeNote')?.remove();
    if(!kind)return;
    const interpretation=route.interpretation;
    const reported=interpretation?.intent==='reported';
    const topic=route.discussion;
    if(topic)node.dataset.state=topic.state;
    const opposing=route.reason===STANCE117.why.opposed&&topic?.state==='declined';
    const label=opposing?'Opposes change':effectNames[route.withdrawal?.effect]||discussionNames[topic?.state]||(reported?'Reported':routeNames[kind]||kind);
    const badge=element(readsQuestion(route)?'button':'span','type',label);
    node.dataset.kind=reported?'REPORT':kind;
    if(readsQuestion(route)){
      badge.append(icon('right'));
      badge.title='Ask memory again';
      badge.setAttribute('aria-label','Ask memory about message '+(i+1));
      badge.onclick=()=>{if(!busy&&draft?.routes[i]===route)ask(draft.turns[i]);};
    }
    node.append(badge);
    if(route.reason&&!topic)node.parentElement.append(element('small','routeNote',route.reason));
    const block=element('section','scoreBox');
    block.append(element('h3','','Message '+(i+1)+' · '+label),element('p','',draft.turns[i]));
    const dl=element('dl','scores');
    for(const [key,title] of Object.entries(routeNames)){
      if(!Number.isFinite(route.scores?.[key.toLowerCase()]))continue;
      const cell=element('div');
      cell.append(element('dt','',title),element('dd','mono',scored(route.scores?.[key.toLowerCase()])));
      dl.append(cell);
    }
    if(dl.childElementCount)block.append(dl);
    if(!topic&&route.raw&&route.raw!==route.kind)block.append(element('small','','Initial label · '+(routeNames[route.raw]||route.raw)));
    if(route.withdrawal){
      const w=route.withdrawal;
      block.append(element('h3','','Withdrawal · '+label),
        element('p','','Object · '+(objectNames[w.object]||w.object)+' · '+scored(w.score)),
        element('p','','Intent · '+(intentLabels[w.intent]||w.intent||'Unknown')+' · '+scored(w.intentScore)));
      if(topic)block.append(element('small','','Proposed on turn '+(topic.origin+1)+' · '+name(topic.from)+' → '+name(topic.to)));
    }else if(topic){
      const rawLabel=discussionNames[topic.raw]||(topic.raw==='other'?'Other':topic.raw);
      const prediction=opposing?'Opposes change':topic.raw==='withdrawal'?'Explicit withdrawal':
        (rawLabel?'Model prediction · '+rawLabel:'Model score')+' · '+scored(topic.score);
      block.append(element('h3','','Decision · '+label),
        element('p','','Proposed on turn '+(topic.origin+1)+' · '+name(topic.from)+' → '+name(topic.to)),
        element('small','',prediction));
    }
    if(interpretation){
      const {intent,form,score}=interpretation;
      block.append(element('h3','','Speaker intent · '+(intentNames[intent]||intent)),
        element('p','',(formNames[form]||form)+(score===1?' · No probability estimate':' · Highest class score '+scored(score))));
    }
    if(route.direction){
      const d=route.direction;
      block.append(element('h3','','Replacement direction · '+d.decision),
        element('p','',d.from+' → '+d.to+' · Saved value '+d.saved),
        element('small','','Destination preference · '+scored(d.score)),
        element('p','','This score compares two possible destinations. It is not a probability of a correct answer.'));
    }
    if(route.reason)block.append(element('p','',route.reason));
    $('routeScores').append(block);
  });
}
function words(range){
  return range?Array.from(draft.text).slice(...range).join(''):'';
}
function scored(x){
  if(!Number.isFinite(x))return '—';
  return x>.999?'>0.999':x<.001?'<0.001':x.toFixed(3);
}
function existing(action,year){
  const [,s,p,f]=action;
  const matches=session.events.filter(e=>e.action[1]===s&&e.action[2]===p&&e.action[3]===f);
  const prior=matches.filter(e=>e.year<=year).sort((a,b)=>b.year-a.year||b.seq-a.seq)[0];
  return {prior,newer:matches.some(e=>e.year>year)};
}
function comparison(c){
  const [,,p,f,v]=c.candidate,prior=c.previous;
  const fields={city:'City',job:'Job',colour:'Colour',trusts:'Trusts',helps:'Helps',follows:'Follows'};
  const region=element('div','comparison');
  region.setAttribute('role','group');
  region.setAttribute('aria-label','Proposed correction for '+name(p));
  const grid=element('div','changeValues');
  const before=element('div','beforeValue');
  before.append(element('small','','In XDB · '+prior.year),element('strong','',name(prior.action[4])));
  const after=element('div','afterValue');
  after.append(element('small','','Proposed · '+draft.year),element('strong','',name(v)));
  const arrow=element('span','changeArrow');
  arrow.append(icon('right'));
  grid.append(before,arrow,after);
  region.append(element('p','changeMeta',name(p)+' · '+(fields[f]||f)+' · '+sourceName(draft.source)),grid);
  return region;
}
// The evidence can be on the first turn even when a later reply settles the change.
function discussionAt(routes,turn){
  const origin=routes[turn]?.discussion?.origin??turn;
  const i=routes.findLastIndex(r=>r.discussion?.origin===origin);
  if(i>=0)return {...routes[i].discussion,turn:i,withdrawal:routes[i].withdrawal};
}
function drawDiscussion(d){
  const item=element('section','claim unchanged');
  const title=element('div','claimTop');
  const speaker=sourceName(draft.source);
  const outcome=effectNames[d.withdrawal?.effect]||discussionNames[d.state];
  title.append(icon('lock'),element('span','','Turn '+(d.turn+1)+' · '+outcome));
  const detail=({
    cancel:speaker+' withdrew the request. The record stays unchanged.',
    hold:'The speaker has given no clear instruction to change this record.'
  })[d.withdrawal?.effect]||{
    suggestion:speaker+' is passing on someone else’s suggestion.',
    hypothetical:speaker+' is describing a possibility.',
    declined:speaker+' declined the change.',
    undecided:speaker+' has left the decision open.'
  }[d.state];
  item.append(title,element('strong','',detail),element('p','quote',
    'Proposed on turn '+(d.origin+1)+' · '+name(d.from)+' → '+name(d.to)));
  $('claims').append(item);
}
function drawClaim(c,j){
  const item=element('section','claim '+c.status.toLowerCase());
  item.dataset.claim=j;
  const state=element('div','claimTop'),title={REVIEW:'Ready to review',ASK:'Please clarify',HOLD:'Withheld'}[c.status];
  const correction=c.mode==='correction'&&c.previous&&c.candidate;
  const check=c.mode==='check';
  const style=draft.routes[c.turn]?.interpretation?.form;
  const changeLabel=style==='quoted'?'Correction with quoted values':style==='mixed'?'Correction after a question':'Proposed correction';
  const statusLabel=check?'Check saved fact':correction&&c.status==='REVIEW'?changeLabel:title;
  const topic=correction&&discussionAt(draft.routes,c.turn);
  const clarify=c.status==='ASK'&&topic?.withdrawal?.effect==='ask';
  const decision=c.status==='REVIEW'&&topic;
  if(clarify){
    state.append(element('small','index','Turn '+(topic.turn+1)),
      element('span','',sourceName(draft.source)+' withdrew an objection. The decision is still open.'));
  }else if(decision?.state==='decided'&&decision.origin!==decision.turn){
    state.append(element('small','index','Turn '+(decision.turn+1)),
      element('span','',sourceName(draft.source)+' accepted the change from turn '+(decision.origin+1)));
  }else state.append(element('small','index','Turn '+(c.turn+1)),element('span','',statusLabel));
  if(c.candidate)state.append(glyph(name(c.candidate[2])));
  const caption=element('strong','',c.candidate?fact(c.candidate):'No supported change');
  item.dataset.mode=c.mode;
  item.append(state,correction?comparison(c):caption);
  const cue=words(c.cue),reference=words(c.reference),phrase=words(c.claim);
  const quote=element('p','quote');
  if(c.status==='HOLD')quote.textContent=c.reason;
  else if(c.status==='REVIEW'&&c.candidate){
    const {prior}=existing(c.candidate,draft.year);
    quote.textContent=prior&&prior.action[0]==='WRITE'?'Previous value · '+name(prior.action[4])+' ('+prior.year+')':
      'New field for '+sourceName(draft.source);
  }else quote.textContent=c.reason;
  if(reference&&c.status!=='HOLD'){
    // Keep the exact wording when both spans are neighbours.
    const start=Math.min(c.reference[0],c.cue?.[0]??Infinity);
    const end=Math.max(c.reference[1],c.cue?.[1]??0);
    const linked=end-start<=[...reference,...cue].length+5;
    const before=linked?words([start,c.reference[0]]):'';
    const after=linked?words([c.reference[1],end]):'';
    quote.replaceChildren('“'+before,element('mark','',reference),after+'”');
    if(c.raw==='AMBIGUOUS')quote.append(' · Unclear target');
  }else if(cue&&c.status==='ASK'){
    quote.replaceChildren('Cue ',element('mark','','“'+cue+'”'));
  }
  if(check&&c.previous)quote.textContent=sourceName(draft.source)+' · XDB #'+c.previous.seq+' · '+c.previous.year+' · Replies leave this record intact.';
  if(correction){
    const {newer}=existing(c.candidate,draft.year);
    quote.textContent='XDB #'+c.previous.seq+' stays in history.'+(newer?' A later report will still take precedence.':'');
  }
  if(!quote.textContent)quote.textContent=c.reason||'No cue identified';
  item.append(quote);
  $('claims').append(item);
  const group=element('section','scoreBox');
  group.append(element('h3','','Turn '+(c.turn+1)),element('p','',c.reason||title));
  if(c.previous)group.append(element('p','','XDB #'+c.previous.seq+' · '+c.previous.year+' · '+fact(c.previous.action)));
  if(phrase)group.append(element('p','','Statement · “'+phrase+'”'));
  if(c.later>=0)group.append(element('p','','Follow-up · Turn '+(c.later+1)));
  if(reference)group.append(element('p','','Reference · “'+reference+'”'));
  if(cue)group.append(element('p','','Cue · “'+cue+'”'));
  group.append(element('small','',operation(c.candidate)));
  const dl=element('dl','scores');
  for(const [k,x] of Object.entries(c.scores||{})){
    const label=k[0].toUpperCase()+k.slice(1);
    const cell=element('div');
    cell.append(element('dt','',label),element('dd','mono',scored(x)));
    dl.append(cell);
  }
  if(c.scores)group.append(dl);
  $('scores').append(group);
}
const repliesAllowed={yes:'Yes',no:'No',unsure:'Not sure'};
function drawQuestion(c,j){
  const question=element('section','question');
  const text=element('div','prompt');
  const title=element('strong','',c.question||'Can you confirm this claim?');
  title.id='question'+j;
  const topic=discussionAt(draft.routes,c.turn);
  const asking=topic?.withdrawal?.effect==='ask';
  text.append(element('small','',asking?'Clarify turn '+(topic.turn+1)+' with '+sourceName(draft.source):'Turn '+(c.turn+1)),title);
  const buttons=element('div','responses');
  buttons.setAttribute('role','group');
  buttons.setAttribute('aria-labelledby',title.id);
  for(const [id,label] of Object.entries(repliesAllowed)){
    const btn=element('button','',label);
    btn.dataset.answer=id;
    btn.dataset.index=j;
    setPressed(btn,false);
    btn.onclick=()=>{
      if(busy||written||!sameInput()||draft.claims[j]!==c||$('review').open)return;
      replies[j]=id;
      for(const b of buttons.children)setPressed(b,b===btn);
      updateDecision();
    };
    buttons.append(btn);
  }
  question.append(text,buttons);
  $('clarify').append(question);
}
function sameInput(){
  return draft&&draftSession===session&&!$('report').value.trim()&&JSON.stringify(draft.turns)===JSON.stringify(messages())&&
    draft.source===$('source').value&&
    String(draft.year)===$('year').value;
}
function eligibleRows(){
  if(!sameInput()||busy||written||draft.reason||!draft.claims.length)return [];
  if(draft.claims.some((c,j)=>c.status==='ASK'&&!Object.hasOwn(repliesAllowed,replies[j])))return [];
  const decoded=Writer117.resolve(draft,replies.slice());
  if(decoded.length!==draft.claims.length)throw Error('Incomplete resolution. Check the wording.');
  return decoded.flatMap((d,j)=>{
    const c=draft.claims[j];
    if(!d.approved||!d.action)return [];
    if(c.mode==='check')throw Error('Checking a saved fact cannot create a change.');
    if(c.mode==='correction'){
      const topic=discussionAt(draft.routes,c.turn);
      // A withdrawn objection leaves a separate, explicit question for the speaker.
      const confirmed=c.status==='ASK'&&replies[j]==='yes'&&topic?.state==='undecided'&&
        topic.withdrawal?.effect==='ask'&&topic.withdrawal.object==='objection'&&topic.origin===c.turn;
      if(topic&&topic.state!=='decided'&&!confirmed)throw Error('This change still needs a decision from the speaker.');
      const {prior}=existing(d.action,d.year);
      if(!c.previous||!prior||prior.seq!==c.previous.seq||operation(prior.action)!==operation(c.previous.action))
        throw Error('The saved value has changed. Check the conversation again.');
    }
    if(!c.candidate||!(c.status==='REVIEW'||(c.status==='ASK'&&replies[j]==='yes'))||
      operation(d.action)!==operation(c.candidate)||d.action[1]!==draft.source||d.year!==draft.year)
      throw Error('The proposal changed. Check the wording.');
    return [{d,j}];
  });
}
function updateDecision(message=validation){
  const unanswered=draft?.claims.filter((c,j)=>c.status==='ASK'&&!replies[j]).length||0;
  let rows=[];
  try{rows=eligibleRows();}catch(error){message=error.message;}
  const total=rows.length;
  const checks=draft?.claims.filter(c=>c.mode==='check')||[];
  const corrections=rows.some(r=>draft.claims[r.j].mode==='correction');
  updateComposer();
  const need=unanswered===1?'1 question':unanswered+' questions';
  const state=written?'Recorded':unanswered?need:total===1?'1 change':total?total+' changes':'No write';
  $('verdict').className=unanswered?'hold':written||total?'ok':'pending';
  show('verdict',state);
  if(written)message=written;
  else if($('report').value.trim())message='Send or clear the new message before review.';
  else if(draft?.reason)message=draft.reason;
  else if(unanswered===1&&draft?.routes.at(-1)?.withdrawal?.effect==='ask')
    message='Answer for '+sourceName(draft.source)+'. Yes enables review. No and Not sure keep the saved value.';
  else if(unanswered&&checks.length)message='This checks a saved fact. Answering will keep the original record.';
  else if(unanswered)message='Answer '+(unanswered===1?'the question':'all questions')+' before review. Only Yes confirms a claim.';
  else if(corrections)message='Check the speaker and both values before saving a new record.';
  else if(total&&checks.length)message='Only new changes can be saved. Give an explicit correction to change a checked fact.';
  else if(total)message='Choose which changes to save. Review the wording even when the model seems certain.';
  else if(checks.length)message=checks.some(c=>replies[c.index]==='no')?
    'The record is unchanged. Start a new chat and state the correction if you know it.':
    'No change to XDB. The earlier record is still available.';
  else if(!message)message=draft?.routes?.at(-1)?.kind==='QUESTION'?'The reader used saved records. No changes.':'No eligible changes. Memory is unchanged.';
  show('reason',message);
  if(!written)show('resolved',unanswered?'Awaiting clarification.':JSON.stringify(rows.map(({d})=>d),null,2));
  show('actionLabel',written?'Recorded':'Review changes');
  $('commit').disabled=!total;
}
// Custom comparisons require two distinct values with one whole-word match each.
// Keep the literal case and punctuation, and never edit an ambiguous reference.
function swappedValues(){
  const route=draft.routes[0];
  const d=route?.direction||(route?.discussion?.state==='decided'&&route.discussion);
  if(draft.turns.length!==1||!d?.from||!d?.to)return null;
  const text=draft.turns[0];
  const values=new Set([d.from.toLowerCase(),d.to.toLowerCase()]);
  if(values.size!==2)return null;
  const found=Array.from(text.matchAll(/[\p{L}\p{M}\p{N}_]+/gu)).filter(m=>values.has(m[0].toLowerCase()));
  if(found.length!==2||found[0][0].toLowerCase()===found[1][0].toLowerCase())return null;
  const [a,b]=found;
  return [text.slice(0,a.index)+b[0]+text.slice(a.index+a[0].length,b.index)+a[0]+text.slice(b.index+b[0].length)];
}
function compare(key,returnTurns){
  const pair=alternatives.get(key);
  $('alternative').hidden=true;
  $('swap').onclick=null;
  if(!draft)return;
  const other=pair?presets[pair.other]:Array.isArray(returnTurns)?returnTurns:swappedValues();
  if(!other)return;
  try{
    const alt=reviewed117(Writer117.decode(other,reg,draft.source,draft.year,session.events),reg);
    const ask=alt.claims.filter(c=>c.status==='ASK').length;
    const proposals=alt.claims.filter(c=>c.status==='REVIEW').length;
    const final=alt.routes.at(-1);
    const keep=final?.direction?.decision==='keep';
    const reported=final?.interpretation?.intent==='reported';
    const topic=alt.routes.findLast(r=>r.discussion)?.discussion;
    const outcome=ask?ask+' question'+(ask===1?'':'s'):proposals?proposals+' to review':
      final?.withdrawal?effectNames[final.withdrawal.effect]:topic&&topic.state!=='decided'?discussionNames[topic.state]:reported?'Reported speech':readsQuestion(final)?'Question':keep?'Keep saved value':'No write';
    const wording=other.at(-1);
    show('otherText',wording);
    if(pair?.primary==='objection'){
      const contrast=/\b(objection|request)\b/i.exec(wording);
      if(contrast)$('otherText').replaceChildren(wording.slice(0,contrast.index),
        element('mark','',contrast[0]),wording.slice(contrast.index+contrast[0].length));
    }
    const prefix=draft.turns.length!==other.length;
    const compareLabel=prefix&&draft.turns.length>other.length?'Stop at turn '+other.length:
      prefix?'Add turn '+other.length:other.length>1?'Swap turn '+other.length:'Compare';
    document.querySelector('.compareLabel').textContent=compareLabel;
    show('otherResult',outcome);
    show('swapText',pair?.button||'Swap values');
    $('swap').onclick=()=>{
      if(busy||written||!sameInput()||$('review').open)return;
      const previous=messages();
      setTurns(other);
      preview(previous);
    };
    $('alternative').hidden=false;
  }catch(error){
    // A failed optional comparison must never change the active draft.
    console.warn('Comparison unavailable',error.message);
  }
}
function preview(returnTurns){
  if($('review').open)$('review').close();
  const turns=messages(),year=$('year').value;
  let message='';
  draft=null;
  $('guard').hidden=true;
  show('original','');
  written='';
  replies=[];
  if(!/^[1-9]\d{3}$/.test(year))message='Set a year from 1000 to 9999.';
  else if(!turns.length)message='Send a message to start. Your saved facts stay in memory.';
  else if(turns.some(t=>!t.trim()))message='Fill in or remove empty messages.';
  else if(turns.some(t=>/[\r\n]/.test(t)))message='Use one line per message. Press Send to add another.';
  else if(turns.some(t=>[...t].length>180))message='Keep each message to 180 characters or fewer.';
  else{
    try{
      draftSession=session;
      const raw=Writer117.decode(turns,reg,$('source').value,Number(year),session.events);
      draft=reviewed117(raw,reg);
      // Politeness normalisation can copy a draft without blocking a proposal.
      if(draft.claims.length<raw.claims.length){
        $('guard').hidden=false;
        show('original',JSON.stringify(raw,null,2));
      }
    }
    catch(error){message=error.message;}
  }
  const key=Object.keys(presets).find(k=>JSON.stringify(presets[k])===JSON.stringify(turns));
  const primary=alternatives.get(key)?.primary||key;
  for(const b of all('[data-preset]'))setPressed(b,b.dataset.preset===primary);
  $('more').value=Array.from($('more').options).some(o=>o.value===primary)?primary:'';
  compare(key,returnTurns);
  $('claims').replaceChildren();
  $('clarify').replaceChildren();
  $('scores').replaceChildren();
  drawRoutes();
  fitConversation();
  if(draft){
    const last=draft.routes.at(-1),direction=last?.direction,intent=last?.interpretation?.intent;
    const readOnly=intent==='reported'||intent==='question';
    // A later direction check can veto a candidate from an earlier turn.
    const topic=last?.discussion&&discussionAt(draft.routes,draft.routes.length-1);
    if(!draft.claims.length&&topic&&topic.state!=='decided'){
      drawDiscussion(topic);
    }else if(!draft.claims.length&&readOnly&&$('guard').hidden){
      const item=element('section','claim unchanged readOnly');
      const title=element('div','claimTop');
      title.append(icon('lock'),element('span','','Read only'));
      item.append(title,element('strong','',intent==='reported'?'Reported speech':'Question without an edit'),
        element('p','quote',intent==='reported'?'The model treats these words as a quotation. No change goes to review.':
          'The model found a question and left memory unchanged. Select the Question label to ask the reader.'));
      $('claims').append(item);
    }else if(!draft.claims.length&&direction?.decision==='keep'&&$('guard').hidden){
      const item=element('section','claim unchanged');
      const title=element('div','claimTop');
      title.append(icon('lock'),element('span','','Keep the saved value'));
      item.append(title,element('strong','',direction.saved+' is already in XDB'),
        element('p','quote','The model read “'+direction.to+'” as the intended value. There is no change to approve.'));
      $('claims').append(item);
    }
    replies=draft.claims.map(()=>null);
    draft.claims.forEach((c,j)=>{
      drawClaim(c,j);
      if(c.status==='ASK')drawQuestion(c,j);
    });
  }
  const old=draft?.claims.map(c=>'Turn '+(c.turn+1)+' · '+(c.initial||'No pending claim')).join(' / ');
  show('old',old||'—');
  show('decision',JSON.stringify(draft,null,2));
  validation=message;
  updateDecision();
}
function updateComposer(){
  const entry=$('report');
  const full=messages().length>=12;
  const lock=busy||!!written;
  for(const b of all('#turns textarea,#turns .quiet,#source,#year'))b.disabled=lock;
  for(const b of all('.responses button'))b.disabled=lock||!!entry.value.trim();
  $('swap').disabled=lock||!!entry.value.trim();
  if(written)$('alternative').hidden=true;
  entry.disabled=lock||full;
  entry.placeholder=written?'Choose New chat to continue.':full?'12 messages. Review or remove a turn.':'Add a message or ask a question…';
  const warning=/[\r\n]/.test(entry.value)?'Send one line at a time.':
    [...entry.value].length>180?'Use up to 180 characters per message.':'';
  $('send').disabled=entry.disabled||!entry.value.trim()||!!warning;
  $('composeHint').hidden=!warning;
  show('composeHint',warning);
}
function preset(key){
  $('report').value='';
  setTurns(presets[key]);
  $('year').value='2018';
  $('source').value='S0';
  preview();
  const i=draft?.routes?.findLastIndex(readsQuestion)??-1;
  if(i>=0)ask(draft.turns[i]);
}
for(const b of all('[data-preset]'))b.onclick=()=>preset(b.dataset.preset);
$('more').onchange=()=>{if($('more').value)preset($('more').value);else preview();};
$('newChat').onclick=()=>{
  if(busy)return;
  $('report').value='';
  if($('more').value)$('more').value='';
  setTurns([]);
  preview();
  $('report').focus();
};
$('source').onchange=$('year').oninput=preview;
$('report').oninput=()=>{
  fit($('report'));
  if($('review').open)$('review').close();
  updateDecision();
};
$('report').onkeydown=e=>{
  if(e.key!=='Enter'||e.isComposing)return;
  e.preventDefault();
  $('compose').requestSubmit();
};
// A single lookup after a withdrawal should leave the pending clarification
// and its answer untouched. Send mixed edits and decisions to the writer.
function lookupAside(t){
  if(!draft?.routes.at(-1)?.withdrawal||!/^[^?!;]+\?$/.test(t))return false;
  if(!/^(?:who|whom|whose|what|where|when|why|how|are|is|does|do|did|has|have|was|were|as of)\b/i.test(t))return false;
  if(/\b(?:no|not|never|don.t|can.t|won.t|shouldn.t|didn.t|actually|sorry|instead|withdraw\w*|retract\w*|cancel\w*|stop|declin\w*|reject\w*|refus\w*|keep|leave|hold|undo|reverse|replace\w*|chang\w*|update\w*|make|go ahead|agree\w*|approv\w*)\b/i.test(t))return false;
  try{
    const single=Writer117.decode([t],reg,draft.source,draft.year,session.events);
    return !single.claims.length&&readsQuestion(single.routes[0]);
  }catch(error){return false;}
}
$('compose').onsubmit=e=>{
  e.preventDefault();
  if(busy||written||$('send').disabled||$('review').open)return;
  const t=$('report').value.trim(),turns=messages();
  if(!t||turns.length>=12)return;
  if(lookupAside(t)){
    $('report').value='';
    fit($('report'));
    ask(t);
    updateDecision();
    show('composeHint','Sent to Ask memory. Your draft is unchanged.');
    $('composeHint').hidden=false;
    $('report').focus();
    return;
  }
  setTurns([...turns,t]);
  $('report').value='';
  preview();
  if(readsQuestion(draft?.routes?.at(-1)))ask(t);
  if(!$('report').disabled)$('report').focus();
};

// Replay only validated records read back from XDB. The draft never participates.
// Date order is distinct from insertion order. Sequence breaks ties within a year.
function replay(events,year){
  const grid=new CellGrid(7),writes=[],active=new Map();
  const rows=events.map(e=>({...e})).sort((a,b)=>a.year-b.year||a.seq-b.seq);
  for(const row of rows){
    if(year!==null&&row.year>year){row.state='Later';continue;}
    const [op,source,person,field,value]=row.action;
    const address=[source,person,field].join('/');
    const previous=active.get(address);
    if(previous)previous.state='Replaced';
    const retract=op==='RETRACT';
    row.state=retract?'Retracted':'Active';
    active.set(address,row);
    if(retract)grid.retract(source,person,field);
    else grid.write(source,person,field,value);
    writes.push({row,previous,frames:grid.frames,pulses:grid.pulses});
  }
  return {grid,writes,rows,year};
}
function ask(question){
  lastQuestion=question;
  $('question').value=question;
  for(const b of all('[data-date]'))setPressed(b,question===query(b.dataset.date));
  let reader,error;
  try{reader=Reason17.decodeQuestion(question,reg);}
  catch(e){error=e.message;}
  const valid=reader&&!reader.rejected&&reader.plan.person;
  result=replay(session.events,valid?reader.year:null);
  const {grid,year}=result;
  const {answer,reply,trace}=valid?Lab12.read(reader.plan,true,reg,grid,[]):{
    answer:'Unsupported',trace:[],
    reply:error||'Try a short question about one registered person.'
  };
  show('when',valid?'Cell grid · '+(year===null?'Latest':'As of '+year):'Reader declined');
  show('answer',answer);
  const last=trace.at(-1);
  show('reply',last?.field==='job'&&answer==='artist'?last.person+' '+label(last.field,answer)+' '+answer+'.':reply);
  $('answer').className=['Unsupported','Unknown','Conflict'].includes(answer)?'hold':'';
  $('trace').replaceChildren();
  for(const [i,t] of trace.entries()){
    const item=element('li');
    const relation=['Unknown','Conflict'].includes(t.value)?'· '+t.field+' →':label(t.field,t.value);
    item.append(element('small','ordinal',i+1),element('span','',t.person+' '+relation+' '));
    item.lastChild.append(element('b','',t.value));
    item.append(element('small','',t.sources.join(', ')));
    $('trace').append(item);
  }
  $('result').hidden=false;
  renderRecords();
  $('writeIndex').replaceChildren();
  for(const [index,{row}] of result.writes.entries()){
    $('writeIndex').append(new Option('#'+row.seq+' · '+row.year+' · '+sourceName(row.action[1])+' · '+fact(row.action),index));
  }
  chooseWrite(result.writes.length-1);
}
$('ask').onsubmit=e=>{e.preventDefault();ask($('question').value.trim());};
$('question').onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('ask').requestSubmit();}
};
$('question').oninput=()=>{
  for(const b of all('[data-date]'))setPressed(b,false);
  $('result').hidden=true;
};
for(const b of all('[data-date]'))b.onclick=()=>ask(query(b.dataset.date));

function renderRecords(){
  const {events,image}=session;
  const {rows,writes,year}=result;
  const total=events.length;
  show('count',total);
  show('summary',(year===null?'Latest':'As of '+year)+' · '+writes.length+' of '+total+' records replayed.');
  show('rollup',total?writes.length+' of '+total+' replayed · '+(year===null?'Latest':'Through '+year):'No reports yet. Write a fact to start.');
  $('recent').replaceChildren();
  for(const e of events.slice(-3).reverse()){
    const row=element('li');
    row.append(element('small','',e.year),element('span','',fact(e.action)),element('small','',sourceName(e.action[1])));
    $('recent').append(row);
  }
  $('records').replaceChildren();
  const header=element('div','record header');
  for(const label of ['Record','Year','Source','Report and operation','Replay state'])header.append(element('span','',label));
  if(total)$('records').append(header);
  else $('records').append(element('p','','The session is empty.'));
  const indices=new Map(writes.map(({row},i)=>[row.seq,i]));
  for(const e of rows){
    const row=element('div','record'),btn=element('button','','#'+e.seq);
    btn.append(icon('play'));
    btn.setAttribute('aria-label','Replay record '+e.seq);
    btn.disabled=!indices.has(e.seq);
    btn.onclick=()=>{chooseWrite(indices.get(e.seq));navigate('grid');};
    const text=element('div','reportText');
    text.append(element('b','',fact(e.action)),element('div','sourceText',e.text));
    text.append(element('small','',operation(e.action)));
    row.append(btn,element('small','date',e.year),element('span','by',sourceName(e.action[1])),
      text,element('span','state '+e.state.toLowerCase(),e.state));
    $('records').append(row);
  }
  show('image',JSON.stringify(image,null,2));
}
$('save').onclick=()=>{
  const link=element('a');
  link.download='language-1.17.xdb.json';
  link.href=URL.createObjectURL(new Blob([JSON.stringify(session.image)],{type:'application/json'}));
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};

// The current read cutoff is independent of the new report's effective year.
function reviewRow({d,j}){
  const [op]=d.action,c=draft.claims[j];
  const {prior,newer}=existing(d.action,d.year);
  const text=element('span','reviewText');
  const before=prior?(prior.action[0]==='RETRACT'?'Field cleared':fact(prior.action))+' · XDB #'+prior.seq+' · '+prior.year:'No earlier value for this source';
  const topic=discussionAt(draft.routes,c.turn);
  const timeline=topic?.withdrawal?.effect==='ask'?' · Objection withdrawn on turn ':' · Decided on turn ';
  const turn=topic&&topic.turn!==topic.origin?'Proposed on turn '+(topic.origin+1)+timeline+(topic.turn+1):
    'Turn '+(c.turn+1);
  text.append(element('small','',turn+(replies[j]==='yes'?' · You answered Yes':'')),
    element('strong','',fact(d.action)),element('span','before','Before · '+before));
  if(c.mode==='correction')text.append(element('span','historyNote','The earlier XDB record stays in history.'));
  if(newer)text.append(element('span','caution','A later report takes precedence in the latest answer.'));
  if(op==='RETRACT')text.append(element('span','caution','This clears that field for this source.'));
  const row=element('label','proposed');
  const check=element('input');
  check.type='checkbox';
  check.dataset.choose=j;
  row.append(check,text);
  $('reviewList').append(row);
  return check;
}
$('commit').onclick=()=>{
  if($('review').open||$('commit').disabled||busy||written||!sameInput())return;
  const rows=eligibleRows();
  if(!rows.length)return;
  const pending=draft;
  const choices=JSON.stringify(replies);
  show('reviewTitle','Review changes');
  show('reviewReport',draft.text);
  show('reviewWho',sourceName(draft.source)+' · '+draft.source);
  show('reviewWhen',draft.year);
  const next=result.year!==null&&result.year<draft.year?' This question will still use an earlier year.':'';
  show('reviewStatus','Tick the facts you want to save.'+next);
  $('reviewList').replaceChildren();
  const checks=rows.map(reviewRow);
  function selection(){
    const selected=rows.filter((r,i)=>checks[i].checked);
    $('approve').disabled=!selected.length;
    show('approve',selected.length>1?'Write '+selected.length+' to XDB':'Write to XDB');
    return selected;
  }
  for(const cb of checks)cb.onchange=selection;
  selection();
  $('approve').onclick=()=>{
    if(!$('review').open||busy||written||pending!==draft||!sameInput()||JSON.stringify(replies)!==choices)return;
    const selected=selection();
    if(!selected.length)return;
    const data=eligibleRows().filter(r=>selected.some(row=>row.j===r.j));
    if(data.length!==selected.length)return;
    $('review').close();
    apply('commit',data.map(r=>r.d));
  };
  $('review').showModal();
};

async function apply(mode,changes=[]){
  if(busy||mode==='commit'&&(!changes.length||written||!sameInput()))return;
  busy=true;
  $('notice').hidden=true;
  $('commit').disabled=true;
  const controls=all('.dialogue textarea,.dialogue button,#source,#year,#more,[data-preset],#clear,#reset,#save,.responses button');
  for(const b of controls)b.disabled=true;
  try{
    const reset=mode!=='commit';
    if(typeof Writer117==='undefined'||typeof reviewed117!=='function')throw Error('The 1.17 model failed to load. Reopen the standalone HTML.');
    const decisions=mode==='start'?starter.map(text=>{
      const proposal=Writer110.decode(text,reg,'S0',2012);
      if(proposal.claims.length!==1||proposal.claims[0].status!=='REVIEW')throw Error('A starter report failed review.');
      const [d]=Writer110.resolve(proposal,[null]);
      if(!d.approved||!d.action)throw Error('A starter report failed review.');
      return d;
    }):reset?[]:changes;
    session=await XDB18.apply(reset?null:session.image,decisions);
    if(reset){
      signal='pulses';selected=15;
      $('inspect').open=$('raw').open=false;
      if(mode==='start')preset('objection');
      else{
        $('report').value='';
        setTurns([]);
        preview();
      }
      navigate('experiment');
    }else{
      const count=changes.length;
      written=(count===1?'1 record':count+' records')+' added. The reader ran again.';
      draft.claims.forEach((c,j)=>{
        const accepted=changes.some(d=>operation(d.action)===operation(c.candidate));
        const node=$('claims').children[j];
        node.querySelector('.claimTop span').textContent=accepted?'Written to XDB':'Skipped';
        node.className='claim '+(accepted?'review':'hold');
        const after=node.querySelector('.afterValue small');
        if(accepted&&after)after.textContent='Recorded · '+draft.year;
      });
    }
    ask(reset?query(''):$('question').value.trim()||lastQuestion);
    $('lab').hidden=false;
    fitConversation();
    show('status','Live');
    $('status').classList.add('on');
  }catch(error){
    show('notice',error.message);
    $('notice').hidden=false;
    if(!session)show('status','Unavailable');
  }finally{
    busy=false;
    for(const b of controls)b.disabled=false;
    if(session){
      for(const b of all('.responses button'))b.disabled=!!written;
      updateDecision();
    }
  }
}
function confirmReset(mode){
  pauseTicks();
  const clear=mode==='clear';
  show('confirmTitle',clear?'Clear memory?':'Reset the lab?');
  show('confirmMessage',clear?'All records in this tab will be removed.':'Replace this tab’s records with the three starter reports?');
  show('proceed',clear?'Clear memory':'Reset lab');
  $('proceed').onclick=()=>{$('confirm').close();apply(mode);};
  $('confirm').showModal();
}
$('clear').onclick=()=>confirmReset('clear');
$('reset').onclick=()=>confirmReset('start');

function chooseWrite(index){
  pauseTicks();
  writeIndex=index;
  const write=result.writes[index];
  $('writeInfo').hidden=$('cellControls').hidden=!write;
  if(!write){
    show('clock','No writes');
    show('cellPrompt',session.events.length?'No records through '+result.year+'. Try the latest question.':'Write a fact to see its signal cross the grid.');
    return;
  }
  $('writeIndex').value=String(index);
  const {row,previous}=write;
  show('probe',fact(row.action));
  show('revision',operation(row.action)+' · '+(previous?'Replaces #'+previous.seq:'First record at this address'));
  show('cellPrompt','Select a cell to inspect its signal across seven ticks.');
  tick=write.frames.length-1;
  renderGrid();
}
$('writeIndex').onchange=()=>chooseWrite(Number($('writeIndex').value));
function pauseTicks(){
  clearInterval(pulse);pulse=null;
  icon('play',$('tickPlay').firstElementChild);
  $('tickPlay').setAttribute('aria-label','Replay ticks');
}
function renderGrid(){
  const series=result.writes[writeIndex]?.[signal];
  const frame=series?.[tick];
  if(!frame)return;
  all('[data-signal]').forEach(b=>setPressed(b,b.dataset.signal===signal));
  show('signalHint',signal==='frames'?'The grid keeps a copy after the pulse passes. Each number is the strongest stored channel in that cell.':'The pulse moves down or right by one cell per tick. Each number is the strongest incoming channel in that cell.');
  $('tick').max=result.grid.ticks;
  $('tick').value=tick+1;
  show('clock','Tick '+(tick+1)+' of '+result.grid.ticks);
  $('tickBack').disabled=!tick;$('tickNext').disabled=tick===result.grid.ticks-1;
  for(const [i,cell] of all('#cells button').entries()){
    const v=Math.max(0,Math.min(1,frame[i]));
    const rgb=[241,246,255].map((x,j)=>Math.round(x+([18,75,239][j]-x)*v));
    cell.style.backgroundColor='rgb('+rgb.join(',')+')';
    cell.style.color=v>.59?'white':'#0b1732';
    cell.textContent=frame[i].toFixed(3);
    if(i===0||i===15)cell.append(element('span','',i?'Output':'Input'));
    cell.setAttribute('aria-label','Row '+(Math.floor(i/4)+1)+', column '+(i%4+1)+', signal '+frame[i].toFixed(5));
    setPressed(cell,i===selected);
  }
  show('nw',frame[0].toFixed(5));show('se',frame[15].toFixed(5));
  show('where','Row '+(Math.floor(selected/4)+1)+' · Column '+(selected%4+1));
  show('channel',frame[selected].toFixed(7));
  $('history').replaceChildren();
  series.forEach((t,i)=>{
    const bar=element('span',i===tick?'active':'');
    bar.dataset.tick=i+1;
    bar.style.height=Math.max(2,t[selected]*78)+'px';
    bar.title='Tick '+(i+1)+' · '+t[selected].toFixed(7);
    bar.setAttribute('aria-label',bar.title);
    $('history').append(bar);
  });
}
for(let i=0;i<16;i++){
  const btn=element('button');
  btn.addEventListener('click',()=>{selected=i;renderGrid();});
  $('cells').append(btn);
}
all('[data-signal]').forEach(b=>b.addEventListener('click',()=>{
  signal=b.dataset.signal;
  renderGrid();
}));
$('tick').oninput=()=>{pauseTicks();tick=Number($('tick').value)-1;renderGrid();};
$('tickBack').onclick=()=>{pauseTicks();tick--;renderGrid();};
$('tickNext').onclick=()=>{pauseTicks();tick++;renderGrid();};
$('tickPlay').onclick=()=>{
  if(pulse){pauseTicks();return;}
  tick=0;renderGrid();
  $('tickPlay').setAttribute('aria-label','Pause ticks');
  icon('pause',$('tickPlay').firstElementChild);
  pulse=setInterval(()=>{tick++;renderGrid();if(tick===result.grid.ticks-1)pauseTicks();},550);
};

apply('start');
})();
