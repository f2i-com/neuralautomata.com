import {painter} from './followup-plots.mjs';
import {chart} from './recall-lab-plots.mjs';
import {controls,custom,actions,limits} from './recall-lab-index.mjs';

const $=id=>document.getElementById(id);
const put=(id,s)=>{$(id).textContent=String(s)};
const field=name=>$('param-'+name);
const pct=n=>(n*100).toFixed(1)+'%';
const outOf=n=>n+' / 4';
function describe(id,v){
  if(id==='sleep'){
    const {awake:a,sleep:b}=v;
    put('setup',v.name+' switched from '+v.prior+' to '+v.latest+'. Sleep moves the correction one cell further at each step.');
    return ['Awake vs sleep','Mask '+v.seed,
      'New = '+v.latest+'    ·    Old = '+v.prior+'    ·    × = erased',
      'Current copies left    /    Awake '+a.copies+' of 5    /    Sleep '+b.copies+' of 5',
      [[a.raw,pct(a.score)+' · '+a.outcome],[b.raw,pct(b.score)+' · '+b.outcome],[b.answer,'Sleep · current copies only']],
      !v.hit?'Press Step to spread the correction or Damage both to test it now. Both memories receive identical damage.':
        (a.outcome==='stale'?'Awake copied the old answer back. ':'Awake returned '+a.raw+'. ')+
        (!b.copies?'Sleep lost every current copy. The guard withholds the answer.':
          b.outcome==='latest'?'Sleep returned the latest preference. Reset and try a different seed.':'Only the protected read checks the revision.')];
  }
  if(id==='contradiction'){
    const confidence=v.confidence==null?'No estimate':pct(v.confidence)+' estimated correctness';
    return ['Two claim slots','Clock '+v.time,
      'Percentages show word scores. The fitted decision uses separate evidence.',
      v.person+'  /  '+v.candidates.map(c=>c.source+' · '+c.word+' · '+c.copies+'/5 cells · '+c.status).join('\n'),
      [[v.baseline,'One slot'],[v.answer,v.discarded+' discarded · '+v.bytes+' B of cells'],[v.suggestion||'Defer',confidence]],
      v.note+' '+(v.status==='disputed'?'The claims disagree. Defer means wait for more evidence.':
        v.status==='unavailable'?'The current claim is unavailable. An older one cannot take its place.':
        v.baseline!==v.answer?'The last arrival differs from the protected answer.':'Compare another report with a direct correction.')];
  }
  if(id==='forgetting'){
    const {a,b}=v;
    return ['Memory strength','Tick '+v.tick+' / 128','Mint · '+a.name+'    /    Amber · '+b.name+'    /    Dashed · threshold',
      'Neural read before threshold    /    '+a.name+' → '+a.actual+'    /    '+b.name+' → '+b.actual,
      [[a.word,a.name+' · '+pct(a.strength)],[b.word,b.name+' · '+pct(b.strength)],[v.events.length,'Last tick · '+(v.events.at(-1)??'none')]],
      'Originally '+a.name+' liked '+(v.target?'tea':'lemons')+' and '+b.name+' liked '+b.value+'. '+
      (v.edits?a.name+' now likes '+a.value+'. ':'')+
      (v.mode==='fixed'?'With decay off, both traces stay at full strength.':b.hidden?'The rule now hides the unattended answer. Compare Cutoff only to see if it is still readable.':
        'Practice restores '+pct(v.rate)+' of the lost strength for '+a.name+'. Advancing time affects both people.')];
  }
  if(id==='association'){
    const list=v.suggestions.map(x=>x.name+' → '+x.word).join('    /    ');
    return ['Starting cue · '+v.direct.name,v.episodes+' meetings',
      'Gold · starting person    /    Mint · related    /    × · excluded',
      list?'Related    /    '+list:'No related memories at this distance.',
      [[v.direct.word,v.direct.name+' · '+v.direct.status],[v.suggestions.length,v.hops+' hops · '+v.bytes+' B graph'],
        [v.inspected?.word??'—',v.inspected?v.inspected.name+' · '+v.inspected.status:'Choose a person to inspect']],v.note];
  }
  const [none,sleep,exact,mix,shuffle]=v.rows;
  return ['Truth above each column','Pool '+v.pool+' / 4',
    'Mint · correct    /    Pink · wrong    /    Lost · no current copy',
    'Recombined · '+mix.event+'\nShuffled · '+shuffle.event,
    [[outOf(exact.correct),exact.tokens+' tokens · '+exact.copies+' copies'],[outOf(mix.correct),mix.highErrors+(mix.highErrors===1?' confident error':' confident errors')],[mix.intrusions,'Recombined branch']],
    'Without replay, '+none.correct+' of 4 answers were correct. Sleep got '+sleep.correct+', exact replay '+exact.correct+' and shuffled replay '+shuffle.correct+'. '+
    (mix.intrusions?'The recombined branch now answers with invented preferences.':'Step through the replay to compare the answers with the original story.')];
}

export async function mount(id,create,runtime){
  const model=await create(runtime),plot=painter($('plot'));
  const options=controls[id],extra=custom[id]||[];
  const auto=['play','reset','step','example',...actions[id].map(a=>a[0]),
    ...(id==='contradiction'?['personal','reportClaim','select']:[])];
  let lastAction='',scenario='start';
  let timer,generation=0,playing=false,busy=false,closed=false,step=0,data,pending;
  const query=runtime?new URLSearchParams(location.search):null;
  const controlsOf=list=>Object.fromEntries(list.map(([name,,items])=>{
    const raw=field(name).value;
    return [name,Array.isArray(items)?items.find(([v])=>String(v)===raw)?.[0]??items[0][0]:raw];
  }));
  const settings=()=>controlsOf(options);
  const cap=()=>id==='dreaming'?Number(field('budget').value):limits[id];
  for(const [name,,items] of options){
    const requested=query?.get(name);
    if(items.some(([v])=>String(v)===requested))field(name).value=requested;
    else field(name).value=String(items[0][0]);
  }
  function defaults(){
    for(const [name,,items] of extra)field(name).value=Array.isArray(items)?String(name==='b'?2:name==='status'?'active':1):items;
  }
  defaults();
  if(runtime)put('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  function pause(){
    playing=false;clearTimeout(timer);
    put('play',step>=cap()?'Replay':'Run');
  }
  function refresh(){
    const v=data;
    const [left,right,legend,evidence,values,note]=describe(id,v);
    if(id==='association'){
      put('setup',v.preset==='chain'?'Mira met Theo. Theo met Ari. Try removing the link between Theo and Ari.':
        'Change the number of hops, then remove a meeting. Watch which people remain connected.');
    }
    chart(plot,v,id);
    if(id==='forgetting'&&lastAction==='sleep')put('setup','Four quiet shifts completed. Neither the clock nor the strength changed.');
    if(id==='forgetting'&&lastAction!=='sleep')put('setup','Advance 16 ticks, practise once, then advance again. Every tick is simulated time.');
    for(const [key,text] of Object.entries({left,right,legend,evidence,finding:note,counter:'Step '+step}))put(key,text);
    values.forEach(([n,label],i)=>{put('value'+i,n);put('note'+i,label)});
    $('startup').hidden=true;
    $('output').hidden=true;
    $('trial').setAttribute('data-ready','yes');
    if(step>=cap()||v.hit)pause();
    put('play',playing?'Pause':step>=cap()?'Replay':'Run');
    $('step').disabled=step>=cap()||!!v.hit;
    if(id==='sleep'){
      $('damage').disabled=$('sleep').disabled=!!v.hit;
      $('restore').disabled=!v.hit;
      $('play').disabled=v.hit&&step<4;
    }
    if(id==='forgetting')$('example').disabled=step>=cap();
    if(id==='dreaming')$('example').disabled=step>=cap();
  }
  async function restart(){
    const o=settings();
    await model.reset({...o,percent:o.loss});
    step=0;scenario='start';
  }
  async function advance(){
    if(step>=cap())return;
    if(id==='contradiction'){
      await model.act(['correct','replay','damage'][step]);
      if(!step)scenario='correct';
    }
    else if(id==='association'){
      if(step<2){field('hops').value=String(step+1);await model.act('set',settings())}
      else await model.act('cut',{...settings(),a:1,b:2});
    }else await model.step();
    step++;
  }
  async function perform(action){
    if(action==='reset'){defaults();return restart()}
    if(action==='initial'){
      await restart();
      const example=query?.get('example');
      if(id==='contradiction'&&['conflict','correct'].includes(example)){
        await model.act(example);step=1;scenario=example;
      }
      if(id==='sleep'){
        const n=Number(query?.get('shifts'));
        if(Number.isInteger(n)&&n>0&&n<=4)for(let i=0;i<n;i++)await advance();
        if(query?.get('damage')==='yes')model.act('damage');
      }
      return;
    }
    if(action==='change')return restart();
    if(action==='play'){
      if(step>=cap())await restart();
      return advance();
    }
    if(action==='step')return advance();
    if(id==='sleep'){
      if(action==='example'){
        await restart();model.act('sleep');model.act('damage');step=4;
      }else{
        model.act(action);if(action==='sleep')step=4;
      }
    }else if(id==='contradiction'){
      if(action==='example')await model.act('conflict');
      else if(['reportClaim','personal','select'].includes(action)){
        await model.act(({reportClaim:'report',personal:'correct',select:'select'})[action],controlsOf(extra));
      }else await model.act(action);
      if(action==='example'||action==='correct')scenario=action==='example'?'conflict':'correct';
      if(action==='reportClaim'||action==='personal'||action==='select')scenario='start';
      step=action==='correct'||action==='example'?1:Math.min(step+1,3);
    }else if(id==='forgetting'){
      if(action==='example')for(let i=0;i<16&&step<cap();i++)await advance();
      else await model.act(action);
    }else if(id==='association'){
      if(action==='example')await model.act('cut',{...settings(),a:1,b:2});
      else await model.act(({inspectLink:'inspect',statusChange:'status'})[action]||action,{...settings(),...controlsOf(extra)});
    }else if(action==='example')await advance();
  }
  async function dispatch(action){
    if(closed)return;
    if(action==='play'&&playing){pause();return}
    if(action!=='auto')pause();
    if(action==='play')playing=true;
    if(action==='auto'&&!playing)return;
    const current=++generation;
    if(busy){pending=action;return}
    busy=true;
    $('trial').setAttribute('aria-busy','true');
    try{
      await perform(action==='auto'?'step':action);
      if(current!==generation)return;
      const next=await model.view();
      if(current!==generation||closed)return;
      data=next;lastAction=action;refresh();
      if(playing)timer=setTimeout(()=>{if(current===generation)dispatch('auto')},id==='forgetting'?140:950);
    }catch(e){
      pause();
      if(!closed&&current===generation){
        put('finding',e.message||'Try resetting this example.');
        if(!data){put('startup','Could not start this example. Try Reset.');console.error(e)}
      }
    }finally{
      busy=false;
      if(pending&&!closed){
        const next=pending;pending=null;
        if(next==='play')playing=false;
        await dispatch(next);
      }else if(!closed)$('trial').setAttribute('aria-busy','false');
    }
  }
  for(const name of auto)$(name).onclick=()=>dispatch(name);
  for(const [name] of options)field(name).onchange=()=>dispatch(id==='association'&&!['preset','seed'].includes(name)?'set':'change');
  for(const [name] of extra)field(name).oninput=pause;
  const display=value=>{$('output').value=value;$('output').hidden=false};
  $('report').onclick=()=>{
    pause();if(!data||busy)return;
    const body=JSON.stringify({schema:1,model:'recall-4-71',lab:'recall-'+id,settings:settings(),result:data},null,2);
    if(!runtime){display(body);return}
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([body],{type:'application/json'}));
    a.download='recall-'+id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  if(runtime){
    $('share').onclick=()=>{
      pause();
      const u=new URL(location.pathname,location.href);
      const safe=settings();
      if(id==='contradiction')safe.example=scenario;
      if(id==='sleep'){safe.shifts=step;safe.damage=data?.hit?'yes':'no'}
      u.search=new URLSearchParams(safe).toString();
      display(u.href);$('output').select();
    };
    window.addEventListener('pagehide',event=>{
      pause();
      if(!event.persisted){closed=true;generation++;model.dispose()}
    });
  }
  document.addEventListener?.('visibilitychange',()=>{if(document.hidden)pause()});
  await dispatch('initial');
}
