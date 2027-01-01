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
  second:['Alice lives in Sydney, but Dana might live in Hobart.',2018],
  first:['Alice might live in Sydney, but Dana lives in Hobart.',2018],
  both:['Alice might live in Sydney, and Dana might live in Hobart.',2018],
  clear:['Alice lives in Sydney and Dana lives in Hobart.',2018],
  late:['Alice lives in Sydney and Dana lives in Hobart. I am unsure about the second fact.',2018],
  denied:['Alice lives in Sydney, but Dana does not live in Hobart.',2018],
  aside:['I forget the street, but Alice lives in Sydney.',2018],
  mixed:['Dana is trusted by Lance, but Alice might work as a teacher.',2022],
  passive:['Dana is trusted by Lance.',2022],
  retract:['I retract that Lance trusts Alice.',2024]
};
const starter=['Alice lives in Perth.','Dana lives in Darwin.','Lance trusts Alice.'];
const query=year=>(year?'As of '+year+', where':'Where')+' does the person Lance trusts live?';
const operation=action=>action? action.join(' ') : 'No write';
const label=(f,v)=>({city:'lives in',job:v==='artist'?'works as an':'works as a',colour:'likes',
  'inverse:trusts':'is trusted by','inverse:helps':'is helped by','inverse:follows':'is followed by'}[f]||f);
function fact([op,,p,f,v]){
  return op==='RETRACT'?'Clear '+name(p)+' · '+f:name(p)+' '+label(f,v)+' '+name(v);
}
let session,draft,lastQuestion,result,busy=false,replies=[],written='';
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

function pair(text){
  const people=new Set(Object.keys(reg).map(p=>p.toLowerCase()));
  const mentions=[...text.matchAll(/[\p{L}\p{N}]+/gu)].filter(t=>people.has(t[0].toLowerCase()));
  return mentions.length===2?mentions:null;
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
function drawClaim(c,j){
  const item=element('section','claim '+c.status.toLowerCase());
  item.dataset.claim=j;
  const state=element('div','claimTop'),title={REVIEW:'Ready to review',ASK:'Please clarify',HOLD:'Withheld'}[c.status];
  state.append(element('small','index',j+1),element('span','',title));
  if(c.candidate)state.append(glyph(name(c.candidate[2])));
  const caption=element('strong','',c.candidate?fact(c.candidate):'No supported change');
  item.append(state,caption);
  const cue=words(c.cue),phrase=words(c.claim);
  const quote=element('p','quote');
  if(c.status==='HOLD')quote.textContent=c.reason;
  else if(c.status==='REVIEW'&&c.candidate){
    const {prior}=existing(c.candidate,draft.year);
    quote.textContent=prior&&prior.action[0]==='WRITE'?'Previous value · '+name(prior.action[4])+' ('+prior.year+')':
      'New field for '+sourceName(draft.source);
  }else if(phrase)quote.textContent='“'+phrase+'”';
  if(cue){
    quote.replaceChildren('Cue ',element('mark','','“'+cue+'”'));
    if(c.status==='HOLD')quote.append(' · '+c.reason);
  }
  if(!quote.textContent)quote.textContent=c.reason||'No cue identified';
  item.append(quote);
  $('claims').append(item);
  const group=element('section','scoreBox');
  group.append(element('h3','','Claim '+(j+1)),element('p','',c.reason||title));
  if(phrase)group.append(element('p','','Model span · “'+phrase+'”'));
  if(cue)group.append(element('p','','Cue · “'+cue+'”'));
  group.append(element('small','',operation(c.candidate)));
  const dl=element('dl','scores');
  for(const [k,label] of [['review','Review'],['ask','Ask'],['hold','Hold'],['field','Field'],['direction','Order']]){
    const cell=element('div');
    cell.append(element('dt','',label),element('dd','mono',scored(c.scores?.[k])));
    dl.append(cell);
  }
  group.append(dl);
  $('scores').append(group);
}
const repliesAllowed={yes:'Yes',no:'No',unsure:'Not sure'};
function drawQuestion(c,j){
  const question=element('section','question');
  const text=element('div','prompt');
  const title=element('strong','',c.question||'Can you confirm this claim?');
  title.id='question'+j;
  text.append(element('small','','Claim '+(j+1)),title);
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
  return draft&&draft.text===$('report').value&&draft.source===$('source').value&&
    String(draft.year)===$('year').value;
}
function eligibleRows(){
  if(!sameInput()||busy||written||!draft.claims.length)return [];
  if(draft.claims.some((c,j)=>c.status==='ASK'&&!Object.hasOwn(repliesAllowed,replies[j])))return [];
  const decoded=Writer110.resolve(draft,replies.slice());
  if(decoded.length!==draft.claims.length)throw Error('Incomplete resolution. Check the wording.');
  return decoded.flatMap((d,j)=>{
    const c=draft.claims[j];
    if(!d.approved||!d.action)return [];
    if(!c.candidate||!(c.status==='REVIEW'||(c.status==='ASK'&&replies[j]==='yes'))||
      operation(d.action)!==operation(c.candidate)||d.action[1]!==draft.source||d.year!==draft.year)
      throw Error('The proposal changed. Check the wording.');
    return [{d,j}];
  });
}
function updateDecision(message=''){
  const unanswered=draft?.claims.filter((c,j)=>c.status==='ASK'&&!replies[j]).length||0;
  let rows=[];
  try{rows=eligibleRows();}catch(error){message=error.message;}
  const total=rows.length;
  const need=unanswered===1?'1 question':unanswered+' questions';
  const state=written?'Recorded':unanswered?need:total===1?'1 change':total?total+' changes':'No write';
  $('verdict').className=unanswered?'hold':written||total?'ok':'pending';
  show('verdict',state);
  if(written)message=written;
  else if(unanswered)message='Answer '+(unanswered===1?'the question':'both questions')+' before review. Only Yes confirms a claim.';
  else if(total)message='Choose which changes to save. Review the wording even when the model seems certain.';
  else if(!message)message=draft?.reason&&!draft.claims.length?draft.reason:'No eligible changes. Memory is unchanged.';
  show('reason',message);
  if(!written)show('resolved',unanswered?'Awaiting clarification.':JSON.stringify(rows.map(({d})=>d),null,2));
  show('actionLabel',written?'Recorded':'Review changes');
  $('commit').disabled=!total;
}
function preview(){
  if($('review').open)$('review').close();
  const text=$('report').value, year=$('year').value;
  let message='';
  draft=null;
  written='';
  replies=[];
  if(!/^[1-9]\d{3}$/.test(year))message='Set a year from 1000 to 9999.';
  else if(!text.trim())message='Enter one or two short claims with registered names.';
  else{
    try{draft=Writer110.decode(text,reg,$('source').value,Number(year));}
    catch(error){message=error.message;}
  }
  for(const b of all('[data-preset]'))setPressed(b,text===presets[b.dataset.preset][0]);
  $('more').value=Array.from($('more').options).find(o=>presets[o.value]?.[0]===text)?.value||'';
  $('reverse').hidden=!pair(text);
  $('claims').replaceChildren();
  $('clarify').replaceChildren();
  $('scores').replaceChildren();
  if(draft){
    replies=draft.claims.map(()=>null);
    draft.claims.forEach((c,j)=>{
      drawClaim(c,j);
      if(c.status==='ASK')drawQuestion(c,j);
    });
  }
  const old=draft?.oldAction;
  show('old',old?fact(old):draft?'No write':'—');
  if(old)$('old').append(element('small','',operation(old)));
  show('decision',JSON.stringify(draft,null,2));
  updateDecision(message);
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
  if(!pair(text))return;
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
  link.download='language-1.10.xdb.json';
  link.href=URL.createObjectURL(new Blob([JSON.stringify(session.image)],{type:'application/json'}));
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};

// The current read cutoff is independent of the new report's effective year.
function reviewRow({d,j}){
  const [op]=d.action;
  const {prior,newer}=existing(d.action,d.year);
  const text=element('span','reviewText');
  const before=prior?(prior.action[0]==='RETRACT'?'Field cleared':fact(prior.action))+' · #'+prior.seq:'No earlier value for this source';
  text.append(element('small','','Claim '+(j+1)+(replies[j]==='yes'?' · You answered Yes':'')),
    element('strong','',fact(d.action)),element('span','before','Before · '+before));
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
    show('approve',selected.length===2?'Write both to XDB':'Write to XDB');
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
  const controls=all('#report,#source,#year,#reverse,#more,[data-preset],#clear,#reset,#save,.responses button');
  for(const b of controls)b.disabled=true;
  try{
    const reset=mode!=='commit';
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
      preset('second');
      navigate('experiment');
    }else{
      const count=changes.length;
      written=(count===1?'1 record':count+' records')+' added. The reader ran again.';
      draft.claims.forEach((c,j)=>{
        const accepted=changes.some(d=>operation(d.action)===operation(c.candidate));
        const node=$('claims').children[j];
        node.querySelector('.claimTop span').textContent=accepted?'Written to XDB':'Skipped';
        node.className='claim '+(accepted?'review':'hold');
      });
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
