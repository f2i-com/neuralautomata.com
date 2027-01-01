(() => {
'use strict';
const $ = id => document.getElementById(id);
const all = s => Array.from(document.querySelectorAll(s));
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const paths = {
  info:'M22 12a10 10 0 1 1-20 0a10 10 0 0 1 20 0 M12 11v6m0-10v.5',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
  path:'M2 5h6v6H2z M16 13h6v6h-6z M8 8h8a4 4 0 0 1 4 4v1 M3 15v4h9m-3-3 3 3-3 3',
  ledger:'M4 6h16v15H4z M2 3h20v3H2z M9 10h6 M7 15h10',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  language:'M3 4h18v14H9l-5 3v-3H3z M7 9h10 M7 13h6',
  bars:'M4 20V10h4v10 M10 20V4h4v16 M16 20v-7h4v7 M2 20h20',
  edit:'M4 16 17 3l4 4L8 20l-5 1z M14 6l4 4',
  swap:'M3 7h17l-4-4 M21 17H4l4 4',
  remove:'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  reset:'M4 4v6h6 M4 10a8.5 8.5 0 1 1 .5 6',
  history:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0 M12 7v5l4 2',
  right:'M4 12h16m-6-6 6 6-6 6',
  ask:'M12 20V4 M5 11l7-7 7 7',
  person:'M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0',
  city:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0 M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  unknown:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2l-2 2v1 M12 17v.5',
  close:'M5 5l14 14 M19 5 5 19',
  play:'M6 3l14 9-14 9z',pause:'M8 4v16 M16 4v16',
  save:'M4 15v5h16v-5 M12 3v12 M7 10l5 5 5-5',
  value:'M3 4h10l9 9-9 9-10-10z M8 9h.5'
};
function draw(node,name){
  node.dataset.icon=name;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',paths[name]);
  svg.append(path);
  node.replaceChildren(svg);
  return node;
}
const icon = name => draw(el('span'),name);
all('[data-icon]').forEach(n=>draw(n,n.dataset.icon));
const start={city:'Perth',ticks:7,disputed:false,subject:'Lance',target:'Alice'};
let state={...start}, result=null, previous=null, viewName='experiment', mode='exact', cell=15, frames=[], timer, drawing, swatch=0;
const label = {exact:'Exact store',grid:'Cell grid'};
const model=window.LNCA;
const ready=typeof model?.run==='function';
const text=(id,s)=>$(id).textContent=s;
const count=(n,s)=>n+' '+s+(n===1?'':'s');
const val = x => x==null || x==='' ? '—' : String(x);
const list = x => Array.isArray(x) ? x.join(', ') : val(x);
const rel = field => ({city:'lives in',job:'works as',colour:'likes'})[field] || field;
const address = step => val(step.person)+' · '+val(step.field);
function questionHeight(){
  const q=$('question');
  if (!q.clientWidth) return;
  q.style.height='auto';
  q.style.height=q.scrollHeight+'px';
}
function show(name,focus=false){
  stop();
  viewName=name;
  for (const button of all('[data-view]')){
    const active=button.dataset.view===name;
    button.setAttribute('aria-pressed',String(active));
    $(button.dataset.view).hidden=!active;
    if (active && focus) button.focus({preventScroll:true});
  }
  $('compare').hidden=name!=='experiment';
  if (name==='experiment') questionHeight();
  if (name==='grid' && result) drawFrame();
  if (focus) document.querySelector('nav').scrollIntoView({block:'nearest'});
}
function issue(message){
  $('notice').hidden=!message;
  text('notice',message);
}
function refresh(){
  stop();
  issue('');
  text('status','Running');
  $('status').classList.remove('ready');
  $('lab').setAttribute('aria-busy','true');
  cancelAnimationFrame(drawing);
  drawing=requestAnimationFrame(()=>{
    try{
      const r=model.run({...state});
      previous=result?.digest;
      result=r;
      const parts=val(r.model).split('-');
      text('model',parts.length>=4?[parts[1],parts[2],'seed '+parts[3]].join(' · '):val(r.model));
      text('weights','Frozen weights');
      $('lab').hidden=false;
      $('lab').removeAttribute('aria-busy');
      $('question').value=r.question;
      $('ticks').value=String(state.ticks);
      $('dispute').checked=state.disputed;
      $('remove').disabled=!state.city;
      $('dispute').disabled=!state.city;
      $('restore').disabled=state.city==='Perth' && !state.disputed;
      questionHeight();
      renderNotes();
      renderAnswer();
      renderEvidence();
      configureGrid();
      text('status','Live · local');
      $('status').classList.add('ready');
    } catch(e){
      $('lab').removeAttribute('aria-busy');
      $('lab').hidden=!result;
      text('status','Unsupported');
      issue('The model could not run this input. '+String(e.message||e)+(result?' The last completed result remains below.':''));
      if(result){
        state={...last};
        $('dispute').checked=state.disputed;
        $('ticks').value=String(state.ticks);
        $('question').value=result.question;
        questionHeight();
      }
      return;
    }
    last={...state};
  });
}
let last={...start};

function renderNotes(){
  const notes=$('notes');
  notes.replaceChildren();
  function claim(source,body,highlight,removed=false){
    const item=el('div',null,'claim'+(removed?' removed':''));
    const box=el('div');
    box.append(el('span',source,'source'));
    if(highlight && body.includes(highlight)){
      const i=body.lastIndexOf(highlight);
      box.append(body.slice(0,i),el('mark',highlight),body.slice(i+highlight.length));
    }else box.append(body);
    item.append(el('span',removed?'−':source.slice(0,1),'avatar'+(source==='Jin'?' second':'')),box);
    notes.append(item);
  }
  const {subject,target,city,disputed}=state;
  claim('Mia',subject+' trusts '+target+'.');
  claim(city?'Mia':'Removed',city?target+' lives in '+city+'.':target+'’s city',city,!city);
  if(disputed){
    const other=result.claims.find(c=>c.source==='Jin');
    if(other) claim(other.source,other.text,other.value);
  }
  text('whatChanged',!city?'The city is absent. The trust claim is unchanged.':
    disputed?'Two reports disagree. Check whether either answer still names a city.':
    city==='Hobart'?'The city changed from Perth to Hobart. The model weights stayed fixed.':
    'Change one fact and ask the same question again. The model weights stay fixed.');
}
function renderAnswer(){
  for(const b of all('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  const response=result[mode];
  const diagram=$('diagram');
  diagram.replaceChildren();
  const steps=response.trace||[];
  diagram.classList.toggle('long',steps.length>2);
  if (!steps.length) diagram.append(el('p','Unsupported question. The model proposed '+val(result.query[0])+' instead of a read. No write was executed.'));
  function node(name,kind,final=false){
    const unknown=['unknown','conflict','missing'].includes(String(name).toLowerCase());
    const box=el('div',null,'node'+(final?' final':'')+(unknown?' invalid':''));
    box.append(icon(unknown?'unknown':kind),el('strong',val(name)));
    diagram.append(box);
  }
  for(let i=0;i<steps.length;i++){
    const step=steps[i];
    if(i===0 || steps[i-1].value!==step.person) node(step.person,'person');
    const edge=el('div',null,'edge');
    edge.append(el('b',rel(step.field)),el('i'),el('small','Read '+(i+1)));
    diagram.append(edge);
    node(step.value,step.field==='city'?'city':['trusts','helps','follows'].includes(step.field)?'person':'value',i===steps.length-1);
  }
  text('readCount',label[mode]+' · '+count(steps.length,'read'));
  text('reply',val(response.reply));
  for (const key of Object.keys(label)){
    const card=$(key+'Card');
    const title=el('h3',label[key]);
    title.prepend(icon(key==='grid'?'grid':'ledger'));
    const pairs=el('dl');
    const r=result[key];
    pairs.append(el('dt','Model draft'),el('dd',r.draft||'No draft'),el('dt','Checked'),el('dd',val(r.reply)));
    card.replaceChildren(title,pairs);
  }
}
function renderEvidence(){
  const log=$('claims');
  log.replaceChildren();
  for(const row of result.claims){
    const item=el('div',null,'record');
    const sub=el('div');
    sub.append(el('b',val(row.source)),val(row.text));
    item.append(sub,el('code',[row.action,row.person,row.field,row.value].map(val).join('  ·  ')));
    log.append(item);
  }
  text('querySummary',result.question);
  text('plan',result.plan?.fields?.length ? [result.plan.person,...result.plan.fields].join(' → ') : 'No address selected');
  text('operations',[...result.commands,result.query].map(tokens=>tokens.join(' ')).join('\n'));
  for(const key of Object.keys(label)){
    const box=$(key+'Steps'), steps=el('ol');
    for(const r of result[key].trace||[]){
      const line=el('li');
      line.append(address(r)+' → ',el('strong',val(r.value)),el('span',
        key==='grid'?'Cell readout · no source ledger':r.sources?.length?'Source · '+list(r.sources):'No matching report'));
      steps.append(line);
    }
    box.replaceChildren(el('h3',label[key]),steps.children.length?steps:el('p','No reads.'));
  }
  const dl=$('digests');
  dl.replaceChildren();
  for(const [k,v] of [['Model',result.model],['Weights',result.frozen],['Memory',result.digest]]){
    dl.append(el('dt',k),el('dd',val(v)));
  }
  if(previous) dl.append(el('dt','Previous'),el('dd',previous+(previous===result.digest?' · edits unchanged':' · edits changed')));
}

function colour(x){
  const to=x<0?[213,104,24]:[22,75,235];
  const k=Math.min(1,Math.abs(x)/Number($('range').value));
  return 'rgb('+[250,251,255].map((a,i)=>Math.round(a*(1-k)+to[i]*k)).join(',')+')';
}
function configureGrid(){
  const g=result.grid;
  text('gridReply',val(g.reply));
  text('updates',count(g.ticks,'tick')+' · '+(g.ticks*16).toLocaleString('en-AU')+' cell updates');
  frames=g.frames?.length?g.frames:g.cells?.length?[g.cells]:[];
  $('frame').max=String(Math.max(0,frames.length-1));
  $('frame').value=$('frame').max;
  $('timeline').hidden=frames.length<2;
  text('tickNote',state.ticks<7?'A new signal needs seven ticks to influence the output corner. Earlier signals can still remain in memory.':'At seven ticks a new signal can reach the opposite corner. Extra ticks can also change what the grid remembers.');
  if(viewName==='grid') drawFrame();
}
function drawFrame(){
  const f=Number($('frame').value);
  const data=frames[f];
  $('cells').hidden=!data;
  $('channels').hidden=!data;
  if (!data){
    text('frameNo','Unsupported');
    text('cellName','No cells returned');
    text('cellMean','');
    return;
  }
  text('frameNo','Frame '+(f+1)+' of '+frames.length);
  const actions=result.claims.filter(c=>['WRITE','RETRACT'].includes(c.action)).map(c=>c.action+' '+address(c));
  actions.push(...result.grid.trace.map(t=>'READ '+address(t)));
  text('command',actions[Math.floor(f/state.ticks)]+' · tick '+(f%state.ticks+1)+' of '+state.ticks);
  if(!$('cells').children.length){
    for(let i=0;i<16;i++){
      const button=el('button',null,'tile');
      button.type='button';
      button.onclick=()=>{cell=i;drawFrame();};
      for(let j=0;j<32;j++)button.append(el('i'));
      $('cells').append(button);
    }
  }
  const location=i=>'Row '+(Math.floor(i/4)+1)+', column '+(i%4+1);
  for(let i=0;i<16;i++){
    const button=$('cells').children[i];
    const mean=data[i].reduce((total,x)=>total+Math.abs(x),0)/32;
    button.setAttribute('aria-pressed',String(cell===i));
    button.setAttribute('aria-label',location(i)+', mean absolute value '+mean.toFixed(4));
    for(let j=0;j<32;j++) button.children[j].style.backgroundColor=colour(data[i][j]);
    if(i===cell) text('cellMean','Mean |x| '+mean.toFixed(3));
  }
  text('cellName',location(cell));
  $('channels').replaceChildren();
  data[cell].forEach((x,i)=>{
    const entry=el('li',(x<0?'−':'+')+Math.abs(x).toFixed(3));
    entry.prepend(el('span',String(i+1).padStart(2,'0')));
    entry.style.backgroundColor=colour(x*.25);
    entry.setAttribute('aria-label','Channel '+(i+1)+', '+x.toFixed(5));
    $('channels').append(entry);
  });
}
function stop(){
  if(timer)clearInterval(timer);
  timer=null;
  $('play').replaceChildren(icon('play'),'Replay');
}
function play(){
  if(timer){stop();return;}
  let f=Number($('frame').value);
  if(f===frames.length-1)f=0;
  $('frame').value=String(f);
  drawFrame();
  $('play').replaceChildren(icon('pause'),'Pause');
  timer=setInterval(()=>{
    $('frame').value=String(++f);
    drawFrame();
    if(f===frames.length-1)stop();
  },340);
}
function example(){
  const worlds=[['Mei','Ballarat','Hobart'],['Sana','Canberra','Darwin'],['Zoe','Melbourne','Sydney']];
  const [who,first,second]=worlds[swatch%worlds.length];
  $('changedText').replaceChildren(el('mark',who),' worked in ',el('mark',first),' before she moved to ',el('mark',second),'.');
  swatch++;
}
function scaling(){
  const data=Array.isArray(model?.summary)?model.summary:[];
  text('count',count(data.length,'reported run'));
  $('runs').replaceChildren();
  const pretty=x=>Number.isFinite(x)?x.toLocaleString('en-AU'):'—';
  const percent=x=>Number.isFinite(x)?(x*100).toFixed(1)+'%':'—';
  for (const size of ['1M','5M','10M','25M','50M','100M','250M']){
    const runs=data.filter(d=>d.size===size);
    if(!runs.length){
      const item=el('div',null,'run');
      item.append(el('strong',size),el('small','Pending','pending'));
      $('runs').append(item);
    }
    for(const r of runs){
      const item=el('div',null,'run');
      const desc=el('div'), bars=el('div');
      const parts=(r.name||'').split('-');
      const variant=parts.slice(4).join('-');
      desc.append(el('strong',[size,r.arm,'seed '+r.seed,parts[0],variant==='base'?'':variant,r.split].filter(Boolean).join(' · ')),
        el('div',pretty(r.parameters)+' parameters · '+pretty(r.tokens)+' tokens · PPL '+pretty(r.perplexity),'runStats'));
      for(const k of Object.keys(label)){
        const v=r[k];
        const bar=el('div',null,'scaleLine');
        const line=el('span');
        const value=el('i');
        const score=percent(v);
        bar.setAttribute('aria-label',label[k]+' '+score);
        if(Number.isFinite(v)) value.style.width=v*100+'%';
        else value.hidden=true;
        line.append(value);
        bar.append(line,el('small',score));
        bars.append(bar);
      }
      item.append(desc,bars);
      const detail=el('details');
      const rows=el('dl');
      for(const [metric,key] of [['Grammar pairs after phase 1','grammar'],['Exact store · complete path','trace'],
        ['Exact store · unknown after removal','unknown'],['Exact store · grounded replies','grounded']]){
        rows.append(el('dt',metric),el('dd',percent(r[key])));
      }
      detail.append(el('summary','More measurements'),rows);
      item.append(detail);
      $('runs').append(item);
    }
  }
}
all('[data-view]').forEach(b=>b.onclick=()=>show(b.dataset.view));
all('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;renderAnswer();});
all('.back').forEach(b=>b.onclick=()=>show('experiment',true));
all('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('guide').onclick=()=>$('help').showModal();
$('showEvidence').onclick=()=>show('evidence',true);
$('seeGrid').onclick=()=>show('grid',true);
$('seeScaling').onclick=()=>show('scaling',true);
$('change').onclick=()=>{state.city=state.city==='Hobart'?'Perth':'Hobart';refresh();};
$('remove').onclick=()=>{state.city=null;state.disputed=false;refresh();};
$('restore').onclick=()=>{state.city='Perth';state.disputed=false;refresh();};
$('dispute').onchange=e=>{state.disputed=e.target.checked;refresh();};
$('default').onclick=()=>{delete state.question;refresh();};
$('ask').onsubmit=e=>{e.preventDefault();state.question=$('question').value.trim();refresh();};
$('question').onkeydown=e=>{
  if (e.key==='Enter'&&!e.isComposing){e.preventDefault();$('ask').requestSubmit();}
};
$('question').oninput=questionHeight;
window.addEventListener('resize',questionHeight);
document.fonts.ready.then(questionHeight);
$('names').onclick=()=>{
  $('subject').value=state.subject;
  $('target').value=state.target;
  for(const id of ['subject','target'])$(id).setCustomValidity('');
  $('editor').showModal();
};
for(const id of ['subject','target'])$(id).oninput=()=>{
  $('subject').setCustomValidity('');$('target').setCustomValidity('');
};
$('rename').onsubmit=e=>{
  e.preventDefault();
  const names=['subject','target'].map(k=>$(k).value.trim().normalize('NFC'));
  for(const [i,key] of ['subject','target'].entries()){
    if(!/^\p{L}[\p{L}\p{N}]*$/u.test(names[i])){
      $(key).setCustomValidity('Use a single name starting with a letter.');
      $(key).reportValidity();return;
    }
  }
  if(names[0].toLowerCase()===names[1].toLowerCase()){
    $('target').setCustomValidity('Choose two different names.');
    $('target').reportValidity();return;
  }
  [state.subject,state.target]=names;
  delete state.question;
  $('editor').close();refresh();
};
$('ticks').onchange=e=>{state.ticks=Number(e.target.value);refresh();};
$('range').onchange=e=>{
  text('low','−'+e.target.value);
  text('high','+'+e.target.value);
  drawFrame();
};
$('play').onclick=play;
$('frame').oninput=()=>{stop();drawFrame();};
$('swapWords').onclick=example;
$('save').onclick=()=>{
  const file=new Blob([JSON.stringify({input:last,previousDigest:previous,result},null,2)+'\n'],{type:'application/json'});
  const a=el('a');
  a.href=URL.createObjectURL(file);
  a.download='language-nca-trace.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
example();
scaling();
if(ready)refresh();
else{
  all('[data-view]').forEach(b=>b.disabled=true);
  text('status','Pending');text('weights','Export pending');
  issue('The local checkpoint has not been packaged yet. Export the small model and rebuild the lab to run this experiment.');
}
})();
