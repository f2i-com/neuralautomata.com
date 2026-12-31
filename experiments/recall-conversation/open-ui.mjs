import {talkUI} from './talk-ui.mjs';
import {storyUI} from './story-ui.mjs';
import {discovery} from './discover-ui.mjs';
import {writer} from './write-ui.mjs';
import {createOpen,firstQuestion,stories} from './open.mjs';
import {createGrid} from './memory/grid.mjs';

const colors=['#80f1cd','#ffbf73','#8dbaff','#c2abff','#fb8d9c','#6ccdff','#76dba8','#edf18f','#8b9bff','#eeb2f2','#4ddbdc','#f49166'];
const color=v=>colors[(v-1)%colors.length];
const storage='na-open-v1';
const controls=['lab-clear','lab-example','open-yes','open-no','lab-send','lab-auto','lab-sleep','lab-test','lab-repair','lab-return',
  'example-field','example-assoc','example-chain','example-both','match-a','match-b','older','newer',
  ...[25,40,60,80,100].map(n=>'lose'+n),...Array.from({length:8},(_,i)=>'fact'+i)];
export async function install(root,runtime,tick,classic,initialView){
  const $=id=>root.getElementById(id);
  const put=(id,t)=>{$(id).textContent=t};
  const hide=(id,v)=>{$(id).hidden=!!v};
  const attr=(id,k,v)=>$(id).setAttribute(k,String(v));
  const active=(id,v)=>attr(id,'aria-pressed',v);
  const model=await createOpen(runtime),g=model.grid;
  let open=true,busy=false,auto=false,timer=null,example=true,testing=null,stage=null;
  let rows=[],offset=0,last=[],choiceText='',loss=60,confirmed=null;
  const canvas=$('cell-map'),ctx=canvas.getContext('2d');
  function persist(){
    try{localStorage.setItem(storage,JSON.stringify({data:model.save(),example}));put('lab-save','Saved locally')}
    catch{put('lab-save','This visit only')}
  }
  function paint(grid=g){
    const cells=grid.cells(),stats=grid.stats();
    const marks=new Set(last.flatMap(s=>grid.locate(s.name,s.field)));
    ctx.fillStyle='#0a1b41';ctx.fillRect(0,0,320,320);
    for(let i=0;i<256;i++){
      const x=(i%16)*20,y=Math.floor(i/16)*20,v=cells[i];
      if(marks.has(i)){ctx.fillStyle='#ffffff';ctx.fillRect(x,y,20,20)}
      const inset=marks.has(i)?4:2;
      ctx.fillStyle=v===-1?'#853c5a':v===0?'#223962':color(v);
      ctx.fillRect(x+inset,y+inset,20-inset*2,20-inset*2);
    }
    put('open-total',stats.readable);put('open-copies',stats.copies);put('open-queue',stats.traces);
    put('map-stat',testing?'Test copy':'16 × 16');
    put('map-guide',testing?'Pink cells were erased in this simulation. Your saved facts are unchanged.':
      'Coloured cells hold a fact. White outlines mark the facts just used.');
    attr('cell-map','aria-label',stats.readable+' readable facts in '+stats.copies+' cells. '+stats.damaged+' erased.');
  }
  const match=(s,r)=>s.name.toLowerCase()===r.subject.toLowerCase()&&s.field.toLowerCase()===r.relation.toLowerCase();
  function list(){
    rows=g.entries();
    if(offset>=rows.length)offset=0;
    for(let i=0;i<8;i++){
      const f=rows[i+offset];hide('fact'+i,!f);
      if(!f)continue;
      put('key'+i,f.subject+'’s '+f.relation);put('val'+i,f.value);
      attr('fact'+i,'data-active',last.some(s=>match(s,f))?'yes':'no');
      $('swatch'+i).style.backgroundColor=color(i+offset+1);
    }
    hide('open-pages',rows.length<=8);
    $('older').disabled=!offset;$('newer').disabled=offset+8>=rows.length;
    put('open-page',(1+offset/8)+' / '+Math.ceil(rows.length/8));
    const has=(name,field)=>rows.some(r=>r.subject===name&&r.relation===field);
    hide('open-samples',!example);
    put('field-label',has('Mira','constellation')?'What is Mira’s constellation?':'Mira’s constellation is Lyra.');
    put('both-label',has('Leo','sport')?'Ask again with two possible fields':'Add a sport for Leo and ask what he plays');
  }
  function display(q,r){
    last=r.steps||[];choiceText=q;
    put('lab-question',q);put('lab-answer',r.answer);put('lab-note',r.note);
    put('lab-tag',({stored:'Self-organising memory',answer:'Associative recall',clarify:'Check the meaning',missing:'Missing fact',reject:'Try again'})[r.kind]||'Open memory');
    put('lab-state',r.kind==='stored'?'Write':r.kind==='answer'?'Read':'');
    hide('lab-path',!last.length);
    put('lab-count',last.length+(last.length===1?' step':' steps'));
    for(let i=0;i<5;i++){
      const s=last[i];hide('hop'+i,!s);
      put('origin'+i,s?.name||'');put('relation'+i,s?.field||'');put('target'+i,s?.value||'');
    }
    hide('lab-choices',!r.choices);
    put('match-a',r.choices?.[0]||'');put('match-b',r.choices?.[1]||'');
    hide('lab-reply',true);
    if(last.length){
      const n=g.keys().findIndex(f=>match(last[last.length-1],f));
      if(n>=0)offset=Math.floor(n/8)*8;
    }
  }
  function resetTrial(){
    testing=null;
    hide('test-hint',false);hide('loss-report',true);
  }
  function idle(){
    clearTimeout(timer);
    if(open&&auto&&!testing&&g.stats().traces>0&&!confirmed){
      timer=setTimeout(()=>run('lab-sleep'),10000);
      put('sleep-info','After 10 seconds without input, the map will replay its pending writes.');
    }
  }
  async function seed(){
    model.reset(false);example=true;offset=0;
    for(const [i,item] of stories.entries()){
      if(i%3===0)await tick();
      g.teach(...item);
    }
    await tick();
    display(firstQuestion,await model.send(firstQuestion));
  }
  async function simulate(){
    const state=g.save();
    if(!g.stats().known){put('test-hint','Teach a fact first.');return}
    const wake=createGrid();wake.load(state);
    const first=wake.damage(loss,113);
    await tick();
    const extra=createGrid();extra.load(state);await tick();
    extra.sleep();await tick();
    const second=extra.damage(loss,113);
    testing=extra;
    const total=g.stats().known;
    put('wake-score',first.readable+' / '+total);put('sleep-score',second.readable+' / '+total);
    hide('loss-report',false);hide('test-hint',true);hide('lab-repair',false);
    const more=second.readable-first.readable;
    put('loss-explain',loss+'% of the same cells erased. '+(more?'Sleep preserved '+more+' more '+(more===1?'fact.':'facts.'):'Both kept the same number of facts.')+' The map shows the second copy.');
    paint(extra);
  }
  async function submit(id){
    let q,r;
    if(id==='lab-send')q=$('lab-input').value.trim();
    else if(id==='example-field')q=$('field-label').textContent;
    else if(id==='example-chain')q='What is Mira’s friend’s mentor’s occupation?';
    else if(id==='example-assoc')q=firstQuestion;
    else if(id==='example-both'){
      if(!g.read('Leo','sport')){g.teach('Leo','sport','tennis');await tick()}
      q=firstQuestion;
    }else if(id.startsWith('fact')){
      const f=rows[offset+Number(id.slice(4))];
      q='What is '+f.subject+'’s '+f.relation+'?';
      r=await model.read(f.subject,[f.relation]);
    }else{
      q=choiceText;r=await model.choose(id==='match-a'?0:1);
    }
    if(!r)r=await model.send(q);
    if(id==='lab-send'&&r.kind!=='reject')$('lab-input').value='';
    display(q,r);
    if(id!=='match-a'&&id!=='match-b'){
      put('lab-reply','↑ '+r.answer+' · '+r.note);
      hide('lab-reply',false);
    }
    if(r.kind==='stored'||id==='example-both'){
      put('sleep-info','New writes are ready to replay. Sleep to strengthen surviving copies.');
      persist();
    }
    $('open-board').scrollIntoView?.({block:'nearest'});
  }
  async function run(id){
    if(busy||!open)return;
    busy=true;clearTimeout(timer);
    attr('open-lab','aria-busy',true);
    try{
      if(id==='init'){
        let s;
        try{s=localStorage.getItem(storage)}catch{}
        if(s){
          try{
            const data=JSON.parse(s);model.load(data.data);example=data.example===true;put('lab-save','Saved locally');
            display('Start with a name',{answer:'Memory restored',note:'Select a stored fact or ask a new question.'});
          }catch{model.reset(false);example=false;put('lab-save','Save unreadable');display('Saved map unreadable',{answer:'Check memory',note:'Restore the example or clear this board to start over.'})}
        }else{await seed();persist()}
      }else if(id==='lab-example'||id==='lab-clear'){
        confirmed=id;hide('open-confirm',false);
        put('open-warning',id==='lab-clear'?'Remove all open memory facts from this device?':'Replace open memory facts with the example?');
        $('open-confirm').scrollIntoView?.({block:'nearest'});return;
      }else {
        const previous=confirmed;confirmed=null;hide('open-confirm',true);
        if(id==='open-no')return;
        if(id==='lab-test'){await simulate();return}
        if(id==='lab-repair'&&testing){
          const r=testing.sleep();
          put('loss-explain','Repaired '+r.repaired+' erased copies. '+r.lost+' facts lost all copies and cannot be recovered.');
          hide('lab-repair',true);paint(testing);return;
        }
        if(id==='lab-auto'){
          auto=!auto;active(id,auto);put(id,auto?'Idle sleep on':'Idle sleep off');
          put('sleep-info',auto?'Sleep runs after 10 idle seconds when there are new writes.':'Automatic sleep is off. Choose Sleep now to replay pending writes.');return;
        }
        resetTrial();
        if(id==='open-yes'&&previous){
          if(previous==='lab-clear'){
            model.reset(false);offset=0;example=false;
            display('Ready to learn',{answer:'Empty memory',note:'Add a new field to get started. Try “Mira’s instrument is harp.”'});
          }else await seed();
          $('lab-input').value='';persist();put('sleep-info','Sleep spreads surviving facts to nearby cells.');
        }else if(id==='lab-sleep'){
          const r=g.sleep();persist();
          put('sleep-info','Sleep '+g.stats().sleeps+' · '+r.before+' → '+r.after+' copies. Replayed '+r.replayed+' facts and merged '+r.merged+' repeated writes.');
        }else if(id.startsWith('lose')){
          loss=Number(id.slice(4));
          for(const n of [25,40,60,80,100])active('lose'+n,n===loss);
          await simulate();return;
        }else if(id==='older'||id==='newer')offset+=id==='older'?-8:8;
        else if(id!=='lab-return')await submit(id);
      }
      await tick();paint();list();
    }catch(e){put('sleep-info','Please try again. '+e.message);console.error(e)}
    finally{busy=false;attr('open-lab','aria-busy',false);idle()}
  }
  const hints={
    talk:'Train, chat and follow the evidence.',
    story:'Read, review and ask.',
    discover:'Predict a visit, then check the evidence.',
    write:'Write from facts or train on sentences.',
    lab:'Teach facts and follow connections.',
    classic:'Ask questions or resolve disagreements.'
  };
  async function switchBoard(next,first=false){
    if(!first&&(busy||$('talk-lab').getAttribute('aria-busy')==='true'||$('story-lab').getAttribute('aria-busy')==='true'||$('app').getAttribute('aria-busy')==='true'||$('discover-lab').getAttribute('aria-busy')==='true'))return;
    open=next==='lab';idle();
    for(const id of Object.keys(hints)){
      active(id+'-open',id===next);
      hide((id==='lab'?'open':id)+'-lab',id!==next);
    }
    put('mode-hint',hints[next]);
    hide('lab-save',!open);hide('classic-status',next!=='classic');hide('scene-state',open||next==='classic');
    if(next==='story')story.status();
    if(next==='talk')showTalk();
    if(next==='classic')await classic();
    if(next==='discover')showDiscovery();
    if(next==='write')showWriter();
  }
  for(const id of controls)$(id).onclick=()=>run(id);
  $('lab-input').oninput=idle;
  $('lab-input').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault?.();run('lab-send')}};
  await run('init');
  await tick();
  const story=await storyUI(root,runtime,tick);
  const showTalk=talkUI(root,story,tick,()=>switchBoard('story'));
  const showDiscovery=await discovery(root,runtime);
  const showWriter=writer(root,g,tick,()=>switchBoard('lab'));
  for(const id of Object.keys(hints))$(id+'-open').onclick=()=>switchBoard(id);
  await switchBoard(initialView,true);
  attr('app','data-ready','yes');attr('app','aria-busy','false');
}
