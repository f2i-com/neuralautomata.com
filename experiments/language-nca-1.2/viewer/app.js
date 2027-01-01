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
const initial=()=>({depth:6,city:'Perth',missing:false,reroute:false,disputed:false,form:'home',question:''});
const direction=()=>({example:'inverse',plural:false,form:options.form,question:''});
let options=initial(),result,step=0,pulse=null,timer=null,tick=0,selected=15,signal='frames';
let decoder='decisions';
// All four controlled prompts differ only in the wording of the city request.
function preset({form,depth,middle,example}){
  if(example)return document.querySelector('[data-example="'+example+'"]').textContent;
  const links=middle?['trusts',middle,'follows']:['trusts','follows','helps','trusts','follows'].slice(0,depth-1);
  const subject=links.reduce((text,edge)=>'the person '+text+' '+edge,'Lance');
  switch(form){
    case 'home':return 'Which city does '+subject+' call home?';
    case 'city':return 'Tell me the home city of '+subject+'.';
    case 'living':return 'Where is '+subject+' currently living?';
    default:return 'Where does '+subject+' live?';
  }
}
const inverse={'inverse:trusts':'trusted by','inverse:helps':'helped by','inverse:follows':'followed by'};
const field=f=>inverse[f]?'is '+inverse[f]:({city:'lives in',job:'works as',colour:'likes'}[f]||f);
const planLabel=f=>inverse[f]||f;
const problem=v=>v==='Conflict'||v==='Unknown';
const answer=t=>t.person+' '+field(t.field)+' '+t.value+'.';
const records=(p,f)=>result.claims.filter(c=>c.person===p&&c.field===f);
const show=(id,text)=>{$(id).textContent=text;};
const reads=()=>result.grid.trace;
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
function renderSettings(){
  const mid=!!options.middle,dir=!!options.example;
  setPressed($('middle'),mid);setPressed($('linked'),!mid&&!dir);setPressed($('direction'),dir);
  $('middleOptions').hidden=!mid;$('linkOptions').hidden=mid||dir;
  $('directionOptions').hidden=!dir;$('wording').hidden=dir;
  $('scope').hidden=!dir&&!result.plan.fields.some(f=>f.startsWith('inverse:'));
  const scan='An inverse read scans all registered records and returns the known matches. Other people may also match.';
  show('scope',dir?('Arrows show the reported facts. '+scan):scan);
  if(dir){
    all('[data-example]').forEach(b=>setPressed(b,!options.question&&b.dataset.example===options.example));
    setPressed($('plural'),!!options.plural);
  }else if(mid){
    all('[data-verb]').forEach(b=>setPressed(b,b.dataset.verb===options.middle));
    show('shortResult',result.shortcut.answer);
  }else renderLinks();
  $('question').value=result.question;
  $('default').disabled=!options.question;
  $('draft').hidden=true;
  all('[data-form]').forEach(b=>setPressed(b,!options.question&&b.dataset.form===options.form));
  fit();
}
function summarize(id,plan,answer){
  const path=$(id+'Path'),label=$(id+'Answer');
  path.replaceChildren();
  if(!plan.fields.length)path.textContent='No usable plan';
  else{
    path.append(element('span','',plan.person));
    for(const f of plan.fields)path.append(icon('right'),element('span','',planLabel(f)));
  }
  label.textContent=answer;
  label.classList.toggle('blocked',problem(answer));
}
function comparisonNote(){
  const {plan,oldPlan,old}=result;
  const a=plan.fields,b=oldPlan.fields;
  const count=n=>n+' '+(n===1?'read':'reads');
  if(!a.length&&!b.length)return 'Neither decoder found a usable plan. Inspect their word outputs in Evidence.';
  if(!a.length)return '1.2 found no usable plan. The 1.1 plan asks for '+count(b.length)+'.';
  if(!b.length)return '1.1 found no usable plan. The 1.2 plan asks for '+count(a.length)+'.';
  if(plan.person!==oldPlan.person)return '1.2 starts with '+plan.person+'. The 1.1 plan starts with '+oldPlan.person+'.';
  const i=a.findIndex((f,j)=>f!==b[j]);
  if(i<0&&a.length===b.length)return 'Both decoders chose the same plan with '+count(a.length)+' from '+plan.person+'.';
  if(i===b.length&&a.length===b.length+1&&a[i]==='city'&&!problem(old.answer)){
    return '1.1 stops at '+old.answer+'. 1.2 makes one more read to find the city.';
  }
  if(i>=0&&i<b.length)return 'At read '+(i+1)+', 1.2 asks for “'+planLabel(a[i])+'” and 1.1 asks for “'+planLabel(b[i])+'”.';
  return '1.2 asks for '+count(a.length)+'. The 1.1 plan asks for '+count(b.length)+'.';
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
  show('readLabel',n?'Cell grid · Read '+(step+1)+' of '+n:'Cell grid · No reads');
  show('reply',final||!n?result.grid.reply:problem(t.value)?t.value:answer(t));
  let note='The decoder produced no usable plan. Try the preset question.';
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
  const dir=!!options.example,mid=!!options.middle;
  const w=root.clientWidth,d=dir?3:result.route.length,trace=reads();
  if(w<50)return;
  const vertical=w<Math.max(490,d*78+70);
  const compact=vertical||w<d*102+85;
  const radius=compact?17:22;
  root.classList.toggle('compact',compact);
  const gap=mid||dir?107:82;
  root.style.height=vertical?(gap*d+81)+'px':mid?'398px':dir?'284px':'226px';
  let height=root.clientHeight;
  wires.setAttribute('viewBox','0 0 '+w+' '+height);
  wires.replaceChildren();nodes.replaceChildren();
  const verbs=['helps','trusts','follows'];
  const wanted=mid?verbs.indexOf(options.middle):options.reroute?1:0;
  const facts=dir?[]:result.lanes.map(lane=>[...lane,records(lane.at(-1),'city')[0].value]);
  const matches=(t,c)=>t.field.startsWith('inverse:')?
    c.value===t.person&&c.field===t.field.slice(8)&&t.value.split(', ').includes(c.person):
    c.person===t.person&&c.field===t.field&&c.value===t.value;
  const standard=dir?trace.every(t=>result.claims.some(c=>matches(t,c))):
    trace.every((t,j)=>t.person===result.lanes[wanted][j]&&t.field===result.route[j]&&(t.value===facts[wanted][j+1]||problem(t.value)));
  const blocked=trace.findIndex(t=>problem(t.value));
  function position(k,j,total=d){
    if(dir&&standard){
      const positions=vertical?{
        Lance:[options.plural?.24:.5,0],Orla:[.76,0],Alice:[.5,1],Dana:[.24,2],Mara:[.76,2],Darwin:[.76,3]
      }:{
        Lance:[.10,options.plural?.22:.46],Orla:[.10,.7],Alice:[.36,.46],Dana:[.63,.22],Mara:[.63,.7],Darwin:[.90,.7]
      };
      const [x,y]=positions[k];
      return [x*w,vertical?31+y*gap:height*y];
    }
    if(mid&&standard){
      if(vertical){
        const ratio=j<=1?.5:j===2?[.13,.45,.76][k]:[.13,.38,.63,.87][k];
        return [w*ratio,31+j*gap];
      }
      const pad=compact?37:48;
      const x=pad+(w-2*pad)*j/d;
      return [x,j<=1?137:[44,137,230,323][k]];
    }
    if(vertical)return [k===null?w/2:j===0?w/2:w*(k?.77:.23),31+j*gap];
    const pad=compact?35:48;
    return [pad+(w-2*pad)*j/total,k===null||j===0?height/2-9:k===0?height*.23:height*.69];
  }
  function node(name,k,j,via=-1,last=false,live=false,total=d){
    const [x,y]=position(k,j,total);
    const clickable=via>=0;
    const n=element(clickable?'button':'div','node'+(last?' terminal':'')+(live?' live':'')+(problem(name)?' fault':''));
    if(mid&&k===3)n.classList.add('shortcut');
    const badge=element('i');
    badge.append(last||problem(name)?icon(name==='Conflict'?'conflict':name==='Unknown'?'unknown':'city'):glyph(name));
    n.append(badge,element('b','',name));
    n.style.left=x+'px';n.style.top=y+'px';
    if(clickable){
      n.setAttribute('aria-current',String(via===step));
      n.setAttribute('aria-label','Read '+(via+1)+' · '+name);
      n.dataset.step=via;
      n.addEventListener('click',()=>{
        pauseReads();move(via);
        all('#nodes button').find(b=>b.getAttribute('aria-label')===n.getAttribute('aria-label'))?.focus({preventScroll:true});
      });
    }
    nodes.append(n);
  }
  function line(a,b,rel,active,invalid=false,shortcut=false){
    const cls=shortcut?'shortcut':invalid?'fault':active?'active':'';
    const [x,y]=a,[u,v]=b;
    let path,arrow,dx,dy;
    if(vertical){
      const from=y+radius+26, to=v-radius-6;
      const m=(from+to)/2;
      path='M'+x+' '+from+' C'+x+' '+m+' '+u+' '+m+' '+u+' '+to;
      arrow='M'+(u-3)+' '+(to-5)+'l3 5 3-5';
      dx=(x+u)/2+(u>w/2?-25:25);dy=m+4;
      if(mid&&standard){dx=u;dy=to-16;}
      if(dir&&standard){dx=x===w/2?u:x;dy=m+4;}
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
  if(dir&&standard){
    // Arrows always point from the subject to the object in the stored fact.
    // An inverse read can highlight more than one incoming edge in one step.
    const live=new Set(trace.length?[trace[0].person]:[]),names=new Set();
    for(const c of result.claims){
      const via=trace.findIndex(t=>matches(t,c)),active=via!==-1&&via<=step;
      names.add(c.person);names.add(c.value);
      if(active){live.add(c.person);live.add(c.value);}
      line(position(c.person),position(c.value),field(c.field),active);
    }
    for(const name of names){
      const via=trace.findIndex(t=>t.value.split(', ').includes(name));
      node(name,name,0,via,name==='Darwin',live.has(name));
    }
  }else if(mid&&standard){
    node('Lance',0,0,-1,false,!!trace.length);
    line(position(0,0),position(0,1),'trusts',!!trace.length);
    node('Alice',0,1,trace.length?0:-1,false,!!trace.length);
    for(const [k,lane] of facts.entries()){
      for(let j=2;j<=d;j++){
        const attempted=k===wanted&&j<=trace.length,chosen=attempted&&j-1<=step;
        line(position(k,j-1),position(k,j),j===2?verbs[k]:field(result.route[j-1]),chosen);
        node(lane[j],k,j,attempted?j-1:-1,j===d,chosen);
      }
    }
    line(position(2,2),position(3,3),'lives in',false,false,true);
    node(result.shortcut.answer,3,3,-1,true);
  }else if(standard){
    node('Lance',0,0,-1,false,!!trace.length);
    for(const [k,lane] of facts.entries()){
      for(let j=1;j<lane.length;j++){
        const from=lane[j-1],rel=result.route[j-1],matches=records(from,rel);
        const attempted=k===wanted&&j<=trace.length;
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
  summarize('current',result.plan,result.exact.answer);
  summarize('prior',result.oldPlan,result.old.answer);
  show('insight',comparisonNote());
  const board=$('readers');board.replaceChildren();
  const variants=[['grid','1.2 · Cell grid'],['exact','1.2 · Exact store'],['old','1.1 · Exact store']];
  if(result.shortcut)variants.push(['shortcut','Skip read 2 · Grid']);
  show('comparison',result.shortcut?
    'The first three readers use your question. The control skips the second read of the preset and always runs trusts → follows → city.':
    'Each reader gets the same reports and question. Only the 1.2 grid reads from cells.');
  for(const [key,label] of variants){
    const data=result[key],row=element('div','reader'),heading=element('h3'),path=element('div','trace');
    heading.append(icon(key==='grid'||key==='shortcut'?'grid':'store'),document.createTextNode(label));
    if(!data.trace.length)path.textContent='No reads';
    else{
      path.append(element('span','',data.trace[0].person));
      for(const t of data.trace)path.append(icon('right'),element('span','',t.value));
    }
    row.append(heading,path,element('strong',problem(data.answer)?'blocked':'',data.answer));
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
  $('shortPlanBlock').hidden=!result.shortcut;
  const plans=['plan','oldPlan'];
  if(result.shortcut)plans.push('shortPlan');
  for(const key of plans){
    const plan=result[key]||{person:result.shortcut.trace[0].person,fields:result.shortcut.trace.map(t=>t.field)};
    const item=$(key);item.replaceChildren();
    if(!plan.fields.length)item.textContent='No usable plan';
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
  for(const {word,emit,role} of words){
    const item=element('span',emit?'emitted':'',word);
    if(emit)item.append(element('small','',role?role+' · '+emit:emit));
    if(role==='target')item.classList.add('target');
    $('decisions').append(item);
  }
  show('decisionHint',!words.length?'No output tokens were available for this question.':
    decoder==='decisions'?'The registry supplies the starting name. The decoder identifies links and a target field. The plan puts the target last even when the question mentions it first.':
      'The earlier decoder reads one word at a time. The labels show the proposed name, field or stop signal in word order.');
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
function run(settings){
  pauseReads();pauseTicks();
  try{
    const {form,example,...input}=settings;
    if(!input.question)input.question=preset(settings);
    const next=(example?window.Direction12:settings.middle?window.Middle12:window.Lab12).run(input);
    result=next;
    options=settings;
    $('notice').hidden=true;
    $('lab').hidden=false;
    show('status','Live · local');$('status').classList.add('on');
    step=Math.max(0,reads().length-1);
    renderSettings();renderRead();drawMap();renderReaders();inspect();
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
$('linked').onclick=()=>run({...initial(),form:options.form});
$('middle').onclick=()=>run({middle:'helps',form:options.form,question:''});
$('direction').onclick=()=>run(direction());
all('[data-example]').forEach(b=>b.addEventListener('click',()=>run({...options,example:b.dataset.example,question:''})));
$('plural').onclick=()=>{
  const draft=$('draft').hidden?null:$('question').value;
  run({...options,plural:!options.plural});
  if(draft!==null){$('question').value=draft;$('question').oninput();}
};
all('[data-verb]').forEach(b=>b.addEventListener('click',()=>run({...options,middle:b.dataset.verb,question:''})));
all('[data-form]').forEach(b=>b.addEventListener('click',()=>run({...options,form:b.dataset.form,question:''})));
all('[data-decoder]').forEach(b=>b.addEventListener('click',()=>{decoder=b.dataset.decoder;explainDecisions();}));
all('[data-edit]').forEach(b=>b.addEventListener('click',()=>{
  const next={...options};
  const draft=$('draft').hidden?null:$('question').value;
  if(b.id==='city')next.city=options.city==='Perth'?'Hobart':'Perth';
  else{
    next[b.id]=!options[b.id];
    if(next[b.id]&&b.id==='missing')next.disputed=false;
    if(next[b.id]&&b.id==='disputed')next.missing=false;
  }
  run(next);
  if(draft!==null){$('question').value=draft;$('question').oninput();}
}));
all('[data-view]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.view)));
$('reset').onclick=()=>{signal='frames';selected=15;decoder='decisions';run(initial());};
$('default').onclick=()=>run({...options,question:''});
$('question').oninput=()=>{
  fit();$('default').disabled=false;
  $('draft').hidden=$('question').value.trim()===result.question;
};
$('question').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('ask').requestSubmit();}
});
$('ask').onsubmit=e=>{
  e.preventDefault();
  run({...options,question:$('question').value.trim()});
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
$('viewFacts').onclick=()=>navigate('evidence');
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
  const {form,example,...input}=options;
  input.question=result.question;
  const experiment=example?'direction':options.middle?'middle':'paths';
  const blob=new Blob([JSON.stringify({input,experiment,wording:options.question?'custom':example||form,result},null,2)+'\n'],{type:'application/json'});
  const a=element('a');
  a.href=URL.createObjectURL(blob);a.download='Language NCA 1.2 trace.json';a.click();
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
if(!window.Lab12){show('status','Unavailable');issue('Model files are missing. Open the complete offline HTML file.');}
else run(location.hash==='#direction'?direction():initial());
})();
