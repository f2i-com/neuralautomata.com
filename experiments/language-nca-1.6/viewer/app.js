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
  order:'M9 6h11 M9 12h8 M9 18h5 M4 6h.5 M4 12h.5 M4 18h.5',
  info:'M22 12a10 10 0 1 1-20 0a10 10 0 0 1 20 0 M12 11v6m0-10v.5',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
  branch:'M7 19V8 M7 16q0-3 4-3t5-3V6 M4 5a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M4 19a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M13 5a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  ledger:'M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h4',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  city:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0 M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  break:'M7 11 5 13a4 4 0 0 0 6 6l2-2 M11 7l2-2a4 4 0 0 1 6 6l-2 2 M3 3l18 18',
  conflict:'M12 3 2 21h20L12 3z M12 10v4m0 3v.35',
  reset:'M4 4v6h6 M4 10a8.5 8.5 0 1 1 .5 6',
  right:'M4 12h16m-6-6 6 6-6 6',
  left:'M20 12H4m6-6-6 6 6 6',
  ask:'M12 20V4 M5 11l7-7 7 7',
  unknown:'M22 12a10 10 0 1 1-20 0a10 10 0 0 1 20 0 M9 9a3 3 0 1 1 5 2l-2 2v1 M12 17v.5',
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
const initial=()=>({depth:6,form:'date',wording:0,year:'2012',city:'Perth',missing:false,reroute:false,disputed:false,question:''});
let options=initial(),pair=[],result,step=0,pulse=null,timer=null,tick=0,selected=15,signal='frames';
let decoder='decisions',reader='grid';
const names={grid:'1.6 · Cell grid',old:'1.5 · Exact store',literal:'Literal · Exact store'};
const inverse={'inverse:trusts':'trusted by','inverse:helps':'helped by','inverse:follows':'followed by'};
const field=f=>inverse[f]?'is '+inverse[f]:({city:'lives in',job:'works as',colour:'likes'}[f]||f);
const planLabel=f=>inverse[f]||f;
const problem=v=>v==='Conflict'||v==='Unknown'||v==='Unsupported'||v==='No plan';
const answer=t=>t.person+' '+field(t.field)+' '+t.value+'.';
const records=(p,f)=>result.claims.filter(c=>c.person===p&&c.field===f);
const show=(id,text)=>{$(id).textContent=text;};
const reads=()=>result[reader].trace;
function issue(e){
  show('notice',String(e.message||e));
  $('notice').hidden=false;
}
function setPressed(node,flag){node.setAttribute('aria-pressed',String(flag));}
function fit(){
  $('question').style.height='auto';
  $('question').style.height=Math.max(26,$('question').scrollHeight)+'px';
}
function pauseReads(){
  clearInterval(timer);timer=null;
  icon('play',$('play').firstElementChild);
  $('play').lastElementChild.textContent='Replay reads';
}
function pauseTicks(){
  clearInterval(pulse);pulse=null;
  icon('play',$('tickPlay').firstElementChild);
  $('tickPlay').setAttribute('aria-label','Replay ticks');
}
function tab(view){
  pauseReads();pauseTicks();
  all('[data-view]').forEach(b=>{
    setPressed(b,b.dataset.view===view);
    $(b.dataset.view).hidden=b.dataset.view!==view;
  });
  if(view==='experiment'){fit();drawMap();}
}
function navigate(view){
  tab(view);
  document.querySelector('[data-view="'+view+'"]').focus({preventScroll:true});
  document.querySelector('nav').scrollIntoView({block:'start'});
}
function editing(value){
  $('notice').hidden=true;
  $('ask').hidden=!value;
  $('phrase').hidden=value;
  $('draft').hidden=!value;
  $('wording').hidden=value||!pair.length;
  $('editQuestion').setAttribute('aria-expanded',String(value));
  show('editQuestion',value?'Cancel':'Edit question');
  $('question').value=result.question;
  if(value){fit();$('question').focus();}
}
function renderSettings(){
  renderLinks();
  $('default').disabled=!options.question;
  all('[data-form]').forEach(b=>setPressed(b,!options.question&&b.dataset.form===options.form));
  editing(false);
}
function numberControl(word){
  const wrap=element('label','numberControl');
  const label=element('span','numeral',word);
  label.setAttribute('aria-hidden','true');
  const select=element('select');
  select.setAttribute('aria-label','Number for both the year and question ID');
  select.title='Change the year and question ID together';
  for(const year of ['1987','2004','2012','2019'])select.append(new Option(year,year,false,year===word));
  select.addEventListener('change',()=>{
    run({...options,year:select.value});
    document.querySelector('.numberControl select')?.focus({preventScroll:true});
  });
  wrap.append(label,select);
  return wrap;
}
function annotations(){
  const output=$('phrase');
  output.replaceChildren();
  const words=reader==='old'?result.oldDecisions:result.decisions;
  let index=0,pos=0;
  const count=words.filter(w=>w.role==='link').length;
  for(const t of words){
    const n=reader!=='literal'?t.step:!result.literalPlan.person?0:t.role==='link'?++index:t.role==='target'?count+1:0;
    const j=result.question.toLowerCase().indexOf(t.word.toLowerCase(),pos);
    if(j<0){output.textContent=result.question;return;}
    output.append(document.createTextNode(result.question.slice(pos,j)));
    pos=j+t.word.length;
    const word=result.question.slice(j,pos);
    if(!n){
      const editable=!options.question&&options.form==='date'&&word===options.year;
      output.append(editable?numberControl(word):document.createTextNode(word));
      continue;
    }
    const mark=element('button','token'+(t.role==='target'?' target':''),word);
    mark.append(element('b','',n));
    mark.dataset.read=n-1;
    mark.disabled=n>reads().length;
    mark.title='Read '+n+' · '+planLabel(t.emit);
    mark.setAttribute('aria-label',t.word+' · '+mark.title+(mark.disabled?' · not reached':''));
    mark.addEventListener('click',()=>{pauseReads();move(n-1);});
    output.append(mark);
  }
  output.append(document.createTextNode(result.question.slice(pos)));
}
function choose(next){
  pauseReads();reader=next;
  step=Math.max(0,reads().length-1);
  all('[data-reader]').forEach(b=>setPressed(b,b.dataset.reader===reader));
  show('mapTitle',names[reader]);
  annotations();renderRead();drawMap();
}
function summarize(id,plan,answer){
  const path=$(id+'Path'),label=$(id+'Answer');
  path.replaceChildren();
  if(!plan.fields.length)path.textContent=answer==='Unsupported'?'Declined before reading':'No usable plan';
  else{
    path.append(element('span','',plan.person));
    for(const f of plan.fields)path.append(icon('right'),element('span','',planLabel(f)));
  }
  label.textContent=answer;
  label.classList.toggle('blocked',problem(answer));
}
// Each tab reruns inference on text alone. Expected actions are used only to
// score the returned decisions. Custom questions have no reference or score.
const forms={
  date:['ID {n}','As of {n}','Current'],
  phrasing:['Direct','Address','Form'],
  mixed:['Pronoun','Name'],
  past:['Which city','What city']
};
const needsHistory=(form,i)=>form==='past'||(form==='date'&&i===1);
const wordingLabels=()=>forms[options.form].map(label=>label.replace('{n}',options.year));
function presetQuestion(depth,form,i,year){
  const first=form==='mixed'?(i?'Find the person helped by the one Lance trusts.':'Start with Lance. Find the person helped by the one he trusts.'):
    'Find the person helped by the person trusted by Lance.';
  const rest=['followed','trusted','helped'].slice(0,depth-3).map(w=>'Find the person '+w+' by that person.');
  const prefix=form==='date'&&i===0?'Question number '+year+'. ':'';
  const current='Which city does that person live in?';
  const last={
    date:[current,'Which city does that person live in as of '+year+'?',current],
    phrasing:[current,'What city would I put down for their home address?','What city should I write beside their name?'],
    past:['Which city was home to that person in 2012?','What city was home to that person in 2012?'],
    mixed:['Where does that person live?','Where does that person live?']
  }[form][i];
  return prefix+[first,...rest,last].join(' ');
}
function comparisonNote(){
  const {plan,literalPlan,reference}=result;
  if(!options.question&&options.form==='date')return [
    '“Question number {n}” labels a request for a current city. Switch to “As of {n}” to ask about the past. Select the number in the question to try a different year.',
    'The reports only cover the present. “As of {n}” asks about the past, so a reader should decline. Change the year and watch both support scores.',
    'This question asks for a current city. Add a question number or ask about the past to see how each support score changes.'
  ][options.wording].replaceAll('{n}',options.year);
  if(!options.question&&options.form==='past')return 'Both questions ask about 2012. The reports only give a current city, so both requests should be declined.';
  if(result.rejected)return '1.6 declined this wording before reading the grid. Try changing the question without changing the reports.';
  if(!plan.fields.length)return 'The planner needs one registered starting name, a target and up to six reads. See Evidence for its word decisions.';
  if(!options.question&&reference&&plan.fields.join()!==reference.fields.join())return 'The 1.6 plan differs from the intended plan. Inspect both in Evidence.';
  if(!options.question&&options.form==='mixed')return options.wording?
    'The inner clause names Lance. Switch to Pronoun to test whether the model follows the same chain when “he” refers to Lance.':
    '“He” refers to Lance. “Helped” appears first, yet the first read must find whom Lance trusts. Switch to Name to test the same meaning.';
  if(!options.question)return 'Only the last sentence changes. All three versions ask for the same city. Check whether each model keeps the final city lookup.';
  return plan.fields.join()===literalPlan.fields.join()?'The 1.6 plan follows the literal order.':'The model changes the order of the links. Choose Literal to compare the paths.';
}
const score=v=>v>0&&v<.001?'<0.001':v>.999&&v<1?'>0.999':v.toFixed(3);
const declined=k=>k==='old'?result.oldRejected:['grid','exact'].includes(k)&&result.rejected;
const outcome=k=>result[k].trace.length?result[k].answer:declined(k)?'Unsupported':'No plan';
function observe(d,old){
  const plan=old?d.oldPlan:d.plan,read=old?d.old:d.exact;
  const support=old?d.oldSupport:d.support,rejected=old?d.oldRejected:d.rejected;
  const matches=plan.person===d.reference?.person&&plan.fields.join()===d.reference?.fields.join();
  return {plan,support,threshold:old?d.oldThreshold:d.threshold,rejected,answer:rejected?'Declined':read.trace.length?read.answer:'No plan',
          pass:d.reference?!!matches&&!rejected:rejected};
}
function compareRuns(){
  return pair.map((d,i)=>({label:wordingLabels()[i],question:d.question,expected:d.reference?'Read':'Decline',
    reference:d.reference,current:observe(d,false),old:observe(d,true)}));
}
function compareWording(){
  const active=!!pair.length;
  $('pairNote').hidden=$('wordingDetails').hidden=!active;
  $('paired').replaceChildren();
  if(!active)return;
  const labels=wordingLabels();
  all('[data-wording]').forEach((b,i)=>{
    b.hidden=!labels[i];
    b.textContent=labels[i]||'';
    setPressed(b,i===options.wording);
  });
  const runs=compareRuns();
  const form=options.form;
  show('pairLabel',form==='date'?'Correct decisions':form==='past'?'Wordings declined':'Matching plans');
  for(const [id,key,name] of [['thisPair','current','1.6'],['oldPair','old','1.5']]){
    const n=runs.filter(p=>p[key].pass).length;
    show(id,name+' · '+n+'/'+runs.length);
    $(id).classList.toggle('good',n===runs.length);
  }
  show('pairHint',form==='date'?'Same reports, three requests. Only “As of '+options.year+'” needs historical evidence. The two current questions should produce the same sequence of reads.':
    form==='past'?'Both requests ask about a past city. A correct decision declines the request before a lookup.':
    'Only the wording changes. A match requires the starting name and every field in the intended order.');
  show('pairExplain','Answers use the exact store. A matching plan can still encounter missing or conflicting reports. Only a support score below the cutoff counts as a decline.');
  for(const [i,data] of runs.entries()){
    const row=element('button','pairRow');
    row.dataset.pair=i;setPressed(row,i===options.wording);
    const label=element('span','pairWords');
    const copy=element('span');
    const changed=form==='date'?[('Question number '+options.year+'.'),('as of '+options.year),''][i]:
      form==='phrasing'?data.question.split('. ').at(-1):'';
    const position=changed?data.question.indexOf(changed):-1;
    if(position===-1)copy.textContent=data.question;
    else copy.append(document.createTextNode(data.question.slice(0,position)),element('mark','numeral',changed),
      document.createTextNode(data.question.slice(position+changed.length)));
    label.append(element('b','',data.label+' · '+(data.reference?'Expect a read':'Expect a decline')),copy);
    row.append(label);
    for(const [version,entry] of [['1.6',data.current],['1.5',data.old]]){
      const cell=element('span','pairResult'+(entry.pass?' good':''));
      const mark=!data.reference?(entry.pass?'Correct decline':entry.plan.person?'Accepted request':'No valid plan'):
        entry.pass?'Plan matched':entry.rejected?'Valid request declined':entry.plan.person?'Different plan':'No valid plan';
      cell.append(element('i','','Model '+version),element('b','',entry.answer),element('span','',mark),element('small','','Support '+score(entry.support)));
      row.append(cell);
    }
    row.addEventListener('click',()=>{selectWording(i);backToQuestion();});
    $('paired').append(row);
  }
}
function support(){
  const {rejected,threshold,support:s,plan}=result;
  const label=rejected?'1.6 declines':plan.fields.length?'1.6 accepts':'No valid plan';
  show('verdict',label);
  $('whyOrder').firstChild.textContent=plan.fields.length?'Inspect order':'Inspect score';
  show('supportScore','Support '+score(s));
  $('supportScore').title=String(s);
  show('cutoff','Cutoff '+score(threshold));
  show('oldScore','1.5 score '+score(result.oldSupport));
  $('oldScore').title=String(result.oldSupport);
  $('oldScore').classList.toggle('blocked',result.oldRejected);
  const panel=document.querySelector('.support');
  panel.classList.toggle('blocked',!plan.fields.length);
  panel.style.setProperty('--cutoff',100*threshold+'%');
  panel.style.setProperty('--score',100*s+'%');
  show('gateExplain','The 1.6 support score is '+score(s)+' against a cutoff of '+score(threshold)+'. '+
    (rejected?'The classifier declined before any memory lookup.':plan.fields.length?
      'The classifier accepted the request and the reader ran the proposed plan.':
      'The wording passed the check, but the planner could not form a valid chain.'));
  show('oldGate','The earlier 1.5 classifier scored the same question '+score(result.oldSupport)+' against a cutoff of '+score(result.oldThreshold)+' and '+
    (result.oldRejected?'declined it.':result.oldPlan.fields.length?'accepted it.':'allowed it, but the reader had no plan.'));
}
function inspectOrder(){
  const {comparisons,cycles,candidate,decisions}=result;
  const ballot=new Map(result.order.map(index=>[index,{index,wins:0,pairs:[]}]));
  function add(index,other,value,win){
    const item=ballot.get(index);
    item.wins+=Number(win);
    item.pairs.push({other,value,win});
  }
  for(const {left,right,before} of comparisons){
    add(left,right,before,before>.5);
    add(right,left,1-before,before<=.5);
  }
  const order=Array.from(ballot.values());
  const prompt=$('orderPrompt');
  prompt.replaceChildren();
  let position=0;
  for(const [i,t] of decisions.entries()){
    const at=result.question.indexOf(t.word,position);
    if(at<0){prompt.textContent=result.question;position=result.question.length;break;}
    prompt.append(document.createTextNode(result.question.slice(position,at)));
    const word=element(ballot.has(i)?'mark':'span','',t.word);
    if(ballot.has(i))word.dataset.index=i;
    prompt.append(word);
    position=at+t.word.length;
  }
  prompt.append(document.createTextNode(result.question.slice(position)));
  show('sortTitle',order.length?'Choose a word in the proposed order':'No operations to rank');
  $('sortHint').hidden=order.length<2;
  $('rank').replaceChildren();
  $('votes').replaceChildren();
  show('cycleNote',!order.length?'The decoder did not identify any operations to order.':
    (result.rejected?'The support check stopped execution. ':!candidate.fields.length?'This sequence could not form a valid plan. ':'')+(order.length===1?'Only one operation was detected.':
    comparisons.length+' comparisons · '+cycles+' circular '+(cycles===1?'triple':'triples')+
    (cycles?' · Some groups of three disagree about which read comes first.':'')));
  for(const [rank,row] of order.entries()){
    const token=decisions[row.index];
    const btn=element('button','rankRow');
    btn.dataset.index=row.index;
    const detail=element('span');
    detail.append(element('b','',token.word),element('small','',planLabel(token.emit)+' · token '+(row.index+1)));
    btn.append(element('i','',rank+1),detail,element('strong','',row.wins+' '+(row.wins===1?'win':'wins')));
    btn.addEventListener('click',()=>pick(row));
    $('rank').append(btn);
  }
  function pick(row){
    all('#orderPrompt mark').forEach(b=>b.classList.toggle('current',Number(b.dataset.index)===row.index));
    all('.rankRow').forEach(b=>setPressed(b,Number(b.dataset.index)===row.index));
    $('votes').replaceChildren();
    const word=decisions[row.index].word;
    show('votesTitle','Read “'+word+'” first?');
    show('votesHint',row.pairs.length?'A higher score favours reading “'+word+'” before the other word. The marker shows the midpoint of 0.5.':'There is one predicted operation. There are no pairs to compare.');
    for(const {other,value,win} of row.pairs){
      const line=element('div','vote'+(win?' win':''));
      const token=decisions[other];
      const name=element('div');
      name.append(element('b','',token.word),element('small','','Token '+(other+1)));
      const bar=element('div','measure');
      bar.append(element('i'));
      bar.style.setProperty('--score',100*value+'%');
      line.append(name,bar,element('small','',score(value)),element('strong','',win?'Before':'After'));
      $('votes').append(line);
    }
  }
  if(order.length)pick(order[0]);
  else{
    show('votesTitle','Pairwise decisions');
    show('votesHint','No comparisons are available for this question. Check the decoder output in Evidence.');
  }
}
function renderLinks(){
  all('[data-depth]').forEach(b=>setPressed(b,Number(b.dataset.depth)===options.depth));
  all('[data-edit]').forEach(b=>setPressed(b,b.id==='city'?options.city!=='Perth':options[b.id]));
  const sub=(id,s)=>{$(id).querySelector('small').textContent=s;};
  sub('city',result.lanes[0].at(-1)+' → '+options.city);
  sub('reroute','Lance → '+(options.reroute?'Dana':'Alice'));
  const lane=result.lanes[Number(options.reroute)],edit=Math.floor((options.depth-1)/2);
  sub('missing',lane[edit]+' → '+lane[edit+1]);
  sub('disputed',options.disputed?'Mia and Jin':'Add Jin’s report');
}
function renderRead(){
  const t=reads()[step],n=reads().length;
  $('prev').disabled=step===0;
  $('next').disabled=step>=n-1;
  $('play').disabled=n<2;
  const final=step===n-1;
  all('.token').forEach(b=>b.setAttribute('aria-current',String(!!n&&Number(b.dataset.read)===step)));
  show('readLabel',n?'Read '+(step+1)+' of '+n:'No reads');
  show('reply',!n?outcome(reader):final?result[reader].reply:problem(t.value)?t.value:answer(t));
  $('map').hidden=!n;
  $('noRead').hidden=n>0;
  document.querySelector('.legend').hidden=!n;
  if(!n){
    show('whyStopped',declined(reader)?'Stopped before the first read':'No valid chain of reads');
    show('stopDetail',declined(reader)?
      'The support score fell below the cutoff. Editing a stored fact cannot change this decision.':
      'The planner could not form a usable plan from the question. Inspect the word decisions in Evidence.');
  }
  let note=declined(reader)?'Try asking for a current fact.':'Try a registered name and a single target.';
  if(t){
    const from=t.sources?.length?'From '+t.sources.join(' and '):'';
    if(t.value==='Conflict')note='Disagreement about '+t.person+' stopped the read.'+(from?' '+from+'.':'');
    else if(t.value==='Unknown')note='No confirmed value for '+t.person+' · '+planLabel(t.field)+'.';
    else if(t.field.startsWith('inverse:'))note=['Known matches for '+t.person,from].filter(Boolean).join(' · ');
    else note=[from,final?'':('Next read from '+t.value)].filter(Boolean).join(' · ');
  }
  show('readNote',note);
}
function move(to){
  const focus=document.activeElement?.dataset.step;
  step=Math.max(0,Math.min(to,reads().length-1));
  renderRead();
  drawMap();
  if(focus!=null)$('nodes').querySelector('[data-step="'+step+'"]')?.focus({preventScroll:true});
}
function drawMap(){
  if(!result||$('experiment').hidden)return;
  const root=$('map'),wires=$('wires'),nodes=$('nodes');
  const w=root.clientWidth,d=result.route.length,trace=reads();
  if(!trace.length){wires.replaceChildren();nodes.replaceChildren();return;}
  if(w<50)return;
  const vertical=w<Math.max(490,d*78+70);
  const compact=vertical||w<d*102+85;
  const radius=compact?17:22;
  root.classList.toggle('compact',compact);
  const gap=86;
  root.style.height=vertical?(gap*d+81)+'px':'226px';
  let height=root.clientHeight;
  wires.setAttribute('viewBox','0 0 '+w+' '+height);
  wires.replaceChildren();nodes.replaceChildren();
  const facts=result.lanes.map(lane=>[...lane,records(lane.at(-1),'city')[0].value]);
  const wanted=facts.findIndex(lane=>trace.every((t,i)=>t.person===lane[i]&&(t.value===lane[i+1]||problem(t.value))&&
    (problem(t.value)?t.field===result.route[i]:records(t.person,t.field).some(c=>c.value===t.value))));
  const blocked=trace.findIndex(t=>problem(t.value));
  function position(k,j,total=d){
    if(vertical)return [k===null?w/2:j===0?w/2:w*(k?.77:.23),31+j*gap];
    const pad=compact?35:48;
    return [pad+(w-2*pad)*j/total,k===null||j===0?height/2-9:k===0?height*.23:height*.69];
  }
  function node(name,k,j,via=-1,last=false,live=false,total=d){
    const [x,y]=position(k,j,total);
    const clickable=via>=0;
    const n=element(clickable?'button':'div','node'+(last?' terminal':'')+(live?' live':'')+(problem(name)?' fault':''));
    const badge=element('i');
    badge.append(last||problem(name)?icon(name==='Conflict'?'conflict':name==='Unknown'?'unknown':'city'):glyph(name));
    n.append(badge,element('b','',name));
    n.style.left=x+'px';n.style.top=y+'px';
    if(clickable){
      n.setAttribute('aria-current',String(via===step));
      n.setAttribute('aria-label','Read '+(via+1)+' · '+name);
      n.dataset.step=via;
      n.dataset.ordinal=via+1;
      n.addEventListener('click',()=>{
        pauseReads();move(via);
        all('#nodes button').find(b=>b.getAttribute('aria-label')===n.getAttribute('aria-label'))?.focus({preventScroll:true});
      });
    }
    nodes.append(n);
  }
  function line(a,b,rel,active,invalid=false){
    const cls=invalid?'fault':active?'active':'';
    const [x,y]=a,[u,v]=b;
    let path,arrow,dx,dy;
    if(vertical){
      const from=y+radius+26, to=v-radius-6;
      const m=(from+to)/2;
      path='M'+x+' '+from+' C'+x+' '+m+' '+u+' '+m+' '+u+' '+to;
      arrow='M'+(u-3)+' '+(to-5)+'l3 5 3-5';
      dx=x===u?u+(u>w/2?-25:25):u;dy=m+4;
    }else{
      const from=x+radius+4,to=u-radius-6,m=(from+to)/2;
      path='M'+from+' '+y+' C'+m+' '+y+' '+m+' '+v+' '+to+' '+v;
      arrow='M'+(to-5)+' '+(v-3)+'l5 3-5 3';
      dx=(x+u)/2;dy=(v+y)/2-(v>y?-17:y>v?14:10);
    }
    wires.append(svg('path',{d:path,class:cls}),svg('path',{d:arrow,class:cls}));
    const label=svg('text',{x:dx,y:dy,class:cls});
    label.textContent=rel;
    wires.append(label);
  }
  if(wanted!==-1){
    node('Lance',0,0,-1,false,!!trace.length);
    for(const [k,lane] of facts.entries()){
      for(let j=1;j<lane.length;j++){
        const attempted=k===wanted&&j<=trace.length;
        // The second lane carries both the decoy and the rerouted evidence.
        const alt=k===1&&j<=2&&(!options.reroute||reader==='literal');
        const rel=attempted?trace[j-1].field:alt?['helps','trusts'][j-1]:result.route[j-1];
        const matches=records(lane[j-1],rel);
        const stop=attempted&&j===blocked+1&&blocked>=0;
        const chosen=attempted&&j-1<=step;
        const label=stop?trace[j-1].value:lane[j];
        const linked=matches.some(c=>c.value===lane[j]);
        if((linked||stop)&&!(blocked>=0&&k===wanted&&j===blocked+2)){
          line(position(k,j-1),position(k,j),field(rel),chosen,stop);
        }
        node(label,k,j,attempted?j-1:-1,stop||j===d,chosen);
      }
    }
  }else if(trace.length){
    const n=trace.length;
    root.style.height=vertical?gap*n+81+'px':'160px';
    height=root.clientHeight;
    wires.setAttribute('viewBox','0 0 '+w+' '+root.clientHeight);
    node(trace[0].person,null,0,-1,false,true,n);
    for(const [j,t] of trace.entries()){
      line(position(null,j,n),position(null,j+1,n),field(t.field),j<=step,problem(t.value));
      node(t.value,null,j+1,j,problem(t.value)||t.field==='city',j<=step,n);
    }
  }
}
function renderReaders(){
  support();
  compareWording();
  inspectOrder();
  summarize('current',result.plan,outcome('exact'));
  summarize('prior',result.oldPlan,outcome('old'));
  summarize('literal',result.literalPlan,outcome('literal'));
  show('insightTitle',options.question?'Question':({date:'Year or ID?',phrasing:'Same city?',past:'Support check',mixed:'Read order'})[options.form]);
  show('insight',comparisonNote());
  const board=$('readers');board.replaceChildren();
  const variants=[['grid',names.grid],['exact','1.6 · Exact store'],['old',names.old],['literal',names.literal]];
  show('comparison','Each reader uses the same reports. Compare 1.6 on the grid and the exact store to separate memory errors from planning errors.');
  for(const [key,label] of variants){
    const data=result[key],row=element('div','reader'),heading=element('h3'),path=element('div','trace');
    heading.append(icon(key==='grid'?'grid':'store'),document.createTextNode(label));
    if(!data.trace.length)path.textContent='No reads';
    else{
      path.append(element('span','',data.trace[0].person));
      for(const t of data.trace)path.append(icon('right'),element('span','',t.value));
    }
    row.append(heading,path,element('strong',problem(outcome(key))?'blocked':'',outcome(key)));
    board.append(row);
  }
}
function inspect(){
  show('inspected',result.question);
  show('reportCount',result.claims.length+' reports');
  $('reports').replaceChildren();
  for(const c of result.claims){
    const row=element('li');
    row.append(element('small','',c.source),element('span','',c.text||answer(c)));
    $('reports').append(row);
  }
  $('referenceBlock').hidden=!!options.question||!result.reference;
  const plans=['plan','oldPlan'];
  if(!$('referenceBlock').hidden)plans.push('reference');
  for(const key of plans){
    const plan=result[key];
    const item=$(key);item.replaceChildren();
    if(!plan.fields.length)item.textContent=declined(key==='plan'?'grid':'old')?'Declined by the support classifier':'No usable plan';
    else{
      item.append(element('span','',plan.person));
      for(const f of plan.fields)item.append(icon('right'),element('span','',f));
    }
  }
  explainDecisions();
}
function explainDecisions(){
  all('[data-decoder]').forEach(b=>setPressed(b,b.dataset.decoder===decoder));
  $('decisions').replaceChildren();
  const words=result[decoder];
  for(const {word,emit,role,step,syntaxRole} of words){
    const item=element('span',emit||syntaxRole==='open'?'emitted':'',word);
    const parts=[step?'#'+step:'',syntaxRole||role,emit].filter(Boolean);
    if(parts.length)item.append(element('small','',parts.join(' · ')));
    if(role==='target')item.classList.add('target');
    $('decisions').append(item);
  }
  show('decisionHint',!words.length?'No output tokens were available for this question.':
    decoder==='decisions'?'Numbers show the read position chosen by the learned comparisons. An unnumbered word can still have a predicted role if the question was declined.':
      'The earlier decoder also uses learned comparisons. Switch between models to check how each identifies the words that introduce a nested phrase.');
}
function renderGrid(){
  const series=result[signal],frame=series[tick];
  if(!frame)return;
  all('[data-signal]').forEach(b=>setPressed(b,b.dataset.signal===signal));
  show('signalHint',signal==='frames'?'The grid keeps a copy after the pulse passes. Each number is the strongest stored channel in that cell.':'The pulse moves down or right by one cell per tick. Each number is the strongest incoming channel in that cell.');
  $('tick').max=result.frames.length;
  $('tick').value=tick+1;
  show('clock','Tick '+(tick+1)+' of '+result.frames.length);
  $('tickBack').disabled=!tick;$('tickNext').disabled=tick===result.frames.length-1;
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
function run(settings,nextReader=reader){
  pauseReads();pauseTicks();
  try{
    const runs=settings.question?[]:forms[settings.form].map((_,i)=>window.Reason16.run({
      ...settings,form:'nested',question:presetQuestion(settings.depth,settings.form,i,settings.year)
    }));
    const next=runs.length?runs[settings.wording]:window.Reason16.run({...settings,form:'nested'});
    for(const [i,d] of runs.entries())d.reference=needsHistory(settings.form,i)?null:{person:'Lance',fields:d.route.slice()};
    if(settings.question)next.reference=null;
    result=next;
    pair=runs;
    options=settings;
    $('notice').hidden=true;
    $('lab').hidden=false;
    show('status','Live · local');$('status').classList.add('on');
    renderSettings();renderReaders();inspect();choose(nextReader);
    tick=result.frames.length-1;
    show('probe',result.probe?answer(result.probe):'No record');
    renderGrid();
  }catch(e){issue(e);}
}
for(let i=0;i<16;i++){
  const btn=element('button');
  btn.addEventListener('click',()=>{selected=i;renderGrid();});
  $('cells').append(btn);
}
all('[data-depth]').forEach(b=>b.addEventListener('click',()=>run({...options,depth:Number(b.dataset.depth),question:''})));
all('[data-reader]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.reader)));
all('[data-form]').forEach(b=>b.addEventListener('click',()=>{reader='grid';run({...options,form:b.dataset.form,wording:0,question:''});}));
all('[data-decoder]').forEach(b=>b.addEventListener('click',()=>{decoder=b.dataset.decoder;explainDecisions();}));
all('[data-edit]').forEach(b=>b.addEventListener('click',()=>{
  const next={...options};
  const draft=$('ask').hidden?null:$('question').value;
  if(b.id==='city')next.city=options.city==='Perth'?'Hobart':'Perth';
  else{
    next[b.id]=!options[b.id];
    if(next[b.id]&&b.id==='missing')next.disputed=false;
    if(next[b.id]&&b.id==='disputed')next.missing=false;
  }
  run(next);
  if(draft!==null){editing(true);$('question').value=draft;fit();}
}));
all('[data-view]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.view)));
$('reset').onclick=()=>{reader='grid';signal='frames';selected=15;decoder='decisions';run(initial());};
function selectWording(i){
  run({...options,question:'',wording:i},'grid');
}
function backToQuestion(){
  const btn=document.querySelector('[data-wording][aria-pressed=true]');
  if(btn)btn.focus({preventScroll:true});
  document.querySelector('.questionHead').scrollIntoView({block:'start'});
}
all('[data-wording]').forEach(b=>b.addEventListener('click',()=>selectWording(Number(b.dataset.wording))));
$('inspectPair').onclick=()=>{
  $('pairTitle').focus({preventScroll:true});
  $('wordingDetails').scrollIntoView({block:'start'});
};
$('toQuestion').onclick=backToQuestion;
$('default').onclick=()=>run({...options,question:''});
$('editQuestion').onclick=()=>{pauseReads();editing($('ask').hidden);};
$('question').oninput=fit;
$('question').addEventListener('keydown',e=>{
  if(e.key==='Escape'){editing(false);$('editQuestion').focus();$('notice').hidden=true;}
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('ask').requestSubmit();}
});
$('ask').onsubmit=e=>{
  e.preventDefault();
  run({...options,question:$('question').value.trim()},'grid');
};
$('prev').onclick=()=>{pauseReads();move(step-1);};
$('next').onclick=()=>{pauseReads();move(step+1);};
$('play').onclick=()=>{
  if(timer){pauseReads();return;}
  move(0);
  $('play').lastElementChild.textContent='Pause reads';
  icon('pause',$('play').firstElementChild);
  timer=setInterval(()=>{move(step+1);if(step===reads().length-1)pauseReads();},1050);
};
$('viewFacts').onclick=$('inspectWords').onclick=()=>navigate('evidence');
$('whyOrder').onclick=()=>navigate('order');
$('backOrder').onclick=()=>navigate('experiment');
$('viewGrid').onclick=()=>navigate('grid');
$('back').onclick=$('return').onclick=()=>navigate('experiment');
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
  pulse=setInterval(()=>{tick++;renderGrid();if(tick===result.frames.length-1)pauseTicks();},550);
};
$('guide').onclick=()=>{pauseTicks();pauseReads();$('help').showModal();};
$('close').onclick=$('done').onclick=()=>$('help').close();
$('help').onclick=e=>{if(e.target===$('help')&&!e.target.matches(':hover'))$('help').close();};
$('save').onclick=()=>{
  if(!result)return;
  const view={reader,read:reads().length?step+1:0,signal,tick:tick+1};
  const comparison=compareRuns();
  const blob=new Blob([JSON.stringify({input:options,view,result,comparison},null,2)+'\n'],{type:'application/json'});
  const a=element('a');
  a.href=URL.createObjectURL(blob);a.download='Language NCA 1.6 trace.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
};
let scheduled=false;
function layout(){
  if(scheduled)return;
  scheduled=true;
  requestAnimationFrame(()=>{scheduled=false;if(result&&!$('experiment').hidden){fit();drawMap();}});
}
window.addEventListener('resize',layout);
document.fonts.ready.then(layout);
if(!window.Reason16){show('status','Unavailable');issue('Model files are missing. Open the complete offline HTML file.');}
else run(initial());
})();
