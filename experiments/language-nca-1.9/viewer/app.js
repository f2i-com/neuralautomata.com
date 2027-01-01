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
  swap:'M3 7h18l-4-4 M21 17H3l4 4',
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
const presets={
  qualified:['Alice lives in Sydney, as far as I know.',2018],
  aside:['I forget the street, but Alice lives in Sydney.',2018],
  record:['The official record confirms that Alice lives in Sydney.',2018],
  source:['An anonymous tip suggests that Alice lives in Sydney.',2018],
  blocked:['I have a vague idea the runaway favourite among colours for Alice is red.',2020],
  job:['The teacher’s name is Alice.',2020],
  passive:['Dana is trusted by Lance.',2022],
  retract:['I retract that Lance trusts Dana.',2025]
};
const scopeLabels=[
  ['clear','Clear fact','The speaker presents the main fact directly.'],
  ['aside','Side detail','The doubt concerns a separate detail.'],
  ['qualified','Claim in doubt','The speaker qualifies the main fact.'],
  ['source','Weak source','The report relies on a questionable source.']
];
const starter=['Alice lives in Perth.','Dana lives in Darwin.','Lance trusts Alice.'];
const query=year=>(year?'As of '+year+', where':'Where')+' does the person Lance trusts live?';
const operation=action=>action? action.join(' ') : 'No write';
const label=(f,v)=>({city:'lives in',job:v==='artist'?'works as an':'works as a',colour:'likes',
  'inverse:trusts':'is trusted by','inverse:helps':'is helped by','inverse:follows':'is followed by'}[f]||f);
function fact([op,,p,f,v]){
  return op==='RETRACT'?'Clear '+name(p)+' · '+f:name(p)+' '+label(f,v)+' '+name(v);
}
let session, draft, detail, lastQuestion, result, busy=false;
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

function marked(text,spans){
  const chars=Array.from(text);
  const parts=Object.entries(spans||{}).filter(([,s])=>s).sort((a,b)=>a[1][0]-b[1][0]);
  let i=0;
  $('phrase').replaceChildren();
  for(const [role,[start,end]] of parts){
    $('phrase').append(chars.slice(i,start).join(''),element('mark',role,chars.slice(start,end).join('')));
    i=end;
  }
  $('phrase').append(chars.slice(i).join(''));
}
function drawPrediction(action){
  const dir=$('direction');
  dir.replaceChildren();
  if(!action){
    dir.append(element('p','',draft?'No complete fact to propose.':'Enter one report and a four-digit year.'));
    return;
  }
  const [op,,p,f,v]=action;
  function node(id,role){
    const item=element('div','node '+role);
    const text=element('div','',name(id));
    text.append(element('small','',names[id]?id:'value'));
    item.append(names[id]?glyph(id):icon(f==='city'?'city':'grid'),text);
    return item;
  }
  const verb=element('div','verb',f);
  verb.append(element('i'));
  dir.append(node(p,'person'),verb,op==='RETRACT'?element('div','node clear','Clear field'):node(v,'value'));
}
function scoreLabel(score){
  if(!Number.isFinite(score))return '—';
  if(score>0&&score<.001)return '<0.001';
  if(score<1&&score>.999)return '>0.999';
  return score.toFixed(3);
}
function probableScope(scores){
  return scores?scopeLabels.reduce((a,b)=>scores[a[0]]>=scores[b[0]]?a:b):null;
}
function renderScope(scores){
  const top=probableScope(scores);
  $('scope').replaceChildren();
  for(const [key,label,description] of scopeLabels){
    const value=scores?.[key],winner=top?.[0]===key;
    const item=element('div','scope '+key+(winner?' selected':''));
    item.title=description+' Score '+scoreLabel(value);
    const percent=Number.isFinite(value)?value*100:null;
    const amount=percent===null?'—':percent>99.5?'>99%':percent<.5?'<1%':Math.round(percent)+'%';
    const line=element('div','row',label),bar=element('div','bar'),fill=element('i');
    line.append(element('small','',amount));
    fill.style.width=(percent||0)+'%';
    item.setAttribute('aria-label',label+' '+amount+(winner?', highest score':''));
    bar.append(fill);
    item.append(line,bar);
    $('scope').append(item);
  }
}
function renderScores(scores,action){
  $('scores').replaceChildren();
  for(const [key,title] of [['assertion','Assertion'],['field','Field'],['direction','Direction']]){
    const score=scores?.[key];
    const item=element('div','score'),bar=element('div','bar'),fill=element('i');
    const typed=key==='direction'&&['city','job','colour'].includes(action?.[3]);
    const line=element('div','row',title),number=element('small','',typed?'Fixed':scoreLabel(score));
    const limit=HEADS19.limits[key];
    item.title=typed?'The attribute type fixes the order.':title+' threshold '+limit;
    if(score<limit)item.classList.add('low');
    fill.style.width=(Number.isFinite(score)?100*score:0)+'%';
    line.append(number);
    bar.append(fill);
    item.append(line,bar);
    $('scores').append(item);
  }
}
function pair(text){
  const people=new Set(Object.keys(reg).map(p=>p.toLowerCase()));
  const mentions=[...text.matchAll(/[\p{L}\p{N}]+/gu)].filter(t=>people.has(t[0].toLowerCase()));
  return mentions.length===2?mentions:null;
}
// Keep the original model decision intact. Only independently supported
// proposals can reach the confirmation dialog or be passed to the XDB adapter.
function detailWords(d,e){
  if(!e?.required||!e.found||!Array.isArray(e.span)||e.span.length!==2)return '';
  const [a,b]=e.span,chars=Array.from(d.text);
  return Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<b&&b<=chars.length?
    chars.slice(a,b).join(''):'';
}
function eligible(d,e){
  if(!d?.approved||!d.action||!e?.allow)return false;
  if(d.kind==='aside'&&!e.required)return false;
  return !e.required||!!detailWords(d,e).trim();
}
function evidenceText(target,words){
  $(target).replaceChildren('Does the doubt apply only to “',element('mark','',words),'”? Check that the main fact is definite.');
}
function showEvidence(){
  show('detailDecision',JSON.stringify(detail,null,2));
  const active=draft?.approved&&(draft.kind==='aside'||detail?.required);
  $('evidence').hidden=!active;
  $('evidenceBody').replaceChildren();
  if(!active)return;
  const found=eligible(draft,detail);
  $('evidence').classList.toggle('hold',!found);
  show('evidenceStatus',found?'Detail found':'Write blocked');
  if(found)evidenceText('evidenceBody',detailWords(draft,detail));
  else show('evidenceBody',detail?'The extra check found no clear evidence of a separate detail.':'The extra check was unavailable. This proposal cannot be saved.');
}
function shownSpans(){
  const spans=draft?.spans;
  if(!eligible(draft,detail)||!detail.required)return spans;
  const [a,b]=detail.span;
  if(Object.values(spans||{}).some(s=>s&&s[0]<b&&s[1]>a))return spans;
  return {...spans,detailSpan:[a,b]};
}
function preview(){
  const text=$('report').value, year=$('year').value;
  let message='';
  draft=detail=null;
  if(!/^[1-9]\d{3}$/.test(year))message='Set a year from 1000 to 9999.';
  else if(!text.trim())message='Try a short sentence with one or two registered names.';
  else{
    try{
      draft=Writer19.decode(text,reg,$('source').value,Number(year));
      detail=Detail19.check(draft,reg);
    }
    catch(error){message=error.message;}
  }
  for(const b of all('[data-preset]')){
    setPressed(b,text===presets[b.dataset.preset][0]);
  }
  $('more').value=Array.from($('more').options).find(o=>presets[o.value]?.[0]===text)?.value||'';
  $('reverse').hidden=!pair(text);
  const approved=draft?.approved&&draft.action;
  const permitted=eligible(draft,detail);
  const action=approved||draft?.candidate;
  const retract=approved?.[0]==='RETRACT';
  const last=session.events.at(-1);
  const committed=approved&&last&&last.text===draft.text&&last.year===draft.year&&operation(last.action)===operation(approved);
  $('verdict').className=approved?(permitted?'ok':'pending'):'hold';
  show('verdict',committed?'In XDB':approved?(retract?'Proposed retraction':'Proposed write'):'No write');
  renderScope(draft?.scores);
  marked(draft?.text||text,shownSpans());
  showEvidence();
  drawPrediction(action);
  show('operation',approved?operation(approved):action?'Declined · '+operation(action):'');
  const old=draft?.oldAction;
  show('old',old?fact(old):draft?'No write':'—');
  if(old)$('old').append(element('small','',operation(old)));
  renderScores(draft?.scores,action);
  const limits=HEADS19.limits;
  const guard=draft?.veto?'The structural check blocked this report.':'The report passed the structural check.';
  show('checks',draft?'Minimum scores are '+limits.assertion+' for assertion, '+limits.field+' for field and '+
    limits.direction+' for relationship direction. '+guard:'');
  $('reason').className='';
  if(committed)message='Record #'+last.seq+' added. The reader ran again.';
  else if(approved&&!permitted){
    message=detail?'Memory is unchanged. Reword the report only if the fact is certain.':'The evidence check failed. Memory is unchanged.';
    $('reason').className='caution';
  }
  else if(approved){
    const scope=probableScope(draft.scores);
    message=retract?'This clears '+sourceName(approved[1])+'’s report for '+name(approved[2])+' · '+approved[3]+'.':
      scope[0]==='aside'?'Review the highlighted words before saving this report.':
      'Check the source and meaning. A high score can still miss uncertainty.';
  }else if(!message){
    message=(draft?.reason||'The model declined this report.')+' Memory is unchanged.';
    $('reason').className='caution';
  }
  show('reason',message);
  show('decision',JSON.stringify(draft,null,2));
  show('actionLabel',committed?'Recorded':retract?'Review retraction':'Review write');
  $('commit').disabled=busy||!permitted||committed;
}
function preset(key){
  const [text,year]=presets[key];
  $('report').value=text;
  $('year').value=year;
  $('source').value='S0';
  preview();
}
for(const b of all('[data-preset]'))b.onclick=()=>preset(b.dataset.preset);
$('more').onchange=()=>{if($('more').value)preset($('more').value);else preview();};
$('reverse').onclick=()=>{
  const text=$('report').value;
  const [a,b]=pair(text);
  $('report').value=text.slice(0,a.index)+b[0]+text.slice(a.index+a[0].length,b.index)+a[0]+text.slice(b.index+b[0].length);
  preview();
};
$('source').onchange=$('report').oninput=$('year').oninput=preview;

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
    $('writeIndex').append(new Option('#'+row.seq+' · '+row.year+' · '+sourceName(row.action[1])+' · '+row.text,index));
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
    const text=element('div','reportText',e.text);
    text.append(element('small','',operation(e.action)));
    row.append(btn,element('small','date',e.year),element('span','by',sourceName(e.action[1])),
      text,element('span','state '+e.state.toLowerCase(),e.state));
    $('records').append(row);
  }
  show('image',JSON.stringify(image,null,2));
}
$('save').onclick=()=>{
  const link=element('a');
  link.download='language-1.9.xdb.json';
  link.href=URL.createObjectURL(new Blob([JSON.stringify(session.image)],{type:'application/json'}));
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};

// A single in-flight transaction keeps two clicks from appending to stale images.
async function apply(mode){
  if(busy||mode==='commit'&&!eligible(draft,detail))return;
  busy=true;
  $('notice').hidden=true;
  $('commit').disabled=true;
  for(const b of all('#report,#source,#year,#reverse,#more,[data-preset],#clear,#reset,#save'))b.disabled=true;
  try{
    const reset=mode!=='commit';
    const decisions=mode==='start'?starter.map(text=>{
      const d=Writer19.decode(text,reg,'S0',2012);
      if(!eligible(d,Detail19.check(d,reg)))throw Error('A starter report failed review.');
      return d;
    }):reset?[]:[draft];
    session=await XDB18.apply(reset?null:session.image,decisions);
    if(reset){
      signal='pulses';selected=15;
      $('inspect').open=$('raw').open=false;
      preset('qualified');
      navigate('experiment');
    }
    ask(reset?query(''):$('question').value.trim()||lastQuestion);
    $('lab').hidden=false;
    show('status','Live');
    $('status').classList.add('on');
  }catch(error){
    show('notice',error.message);
    $('notice').hidden=false;
    if(!session)show('status','Unavailable');
  }finally{
    busy=false;
    for(const b of all('#report,#source,#year,#reverse,#more,[data-preset],#clear,#reset,#save'))b.disabled=false;
    if(session)preview();
  }
}
// Show exactly which source and field would change, independently of the current read cutoff.
$('commit').onclick=()=>{
  if(busy||!eligible(draft,detail))return;
  const pending=draft;
  const [op,s,p,f]=pending.action;
  const matching=session.events.filter(e=>e.action[1]===s&&e.action[2]===p&&e.action[3]===f);
  const prior=matching.filter(e=>e.year<=pending.year).sort((a,b)=>b.year-a.year||b.seq-a.seq)[0];
  const newer=matching.some(e=>e.year>pending.year);
  const retract=op==='RETRACT';
  show('reviewTitle',retract?'Review retraction':'Review write');
  show('reviewReport',pending.text);
  $('reviewEvidence').hidden=!detail.required;
  if(detail.required)evidenceText('reviewEvidence',detailWords(pending,detail));
  show('reviewWho',sourceName(s)+' · '+s);
  show('reviewWhen',pending.year);
  show('reviewPrior',!prior?'No earlier report for this field':prior.action[0]==='RETRACT'?'Field cleared · #'+prior.seq:fact(prior.action)+' · #'+prior.seq);
  show('reviewNext',fact(pending.action));
  show('reviewStatus',newer?'A later report at this address still takes precedence for the latest answer.':
    result.year!==null&&result.year<pending.year?'The current question uses an earlier year. Choose Latest after saving to include this change.':
    'The reader will run the question again after this change.');
  show('reviewNote',retract?'This clears the reporter’s field from that year onward until another write, even if the previous value differs. Earlier records stay in the log.':
    'Save only if the speaker actually asserts this fact and you trust the source. The log includes the full sentence.');
  show('approve',retract?'Retract in XDB':'Write to XDB');
  $('approve').onclick=()=>{
    $('review').close();
    if(pending===draft)apply('commit');
  };
  $('review').showModal();
};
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
