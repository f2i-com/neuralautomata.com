import {painter,tracePlot,trafficPlot,clockPlot} from './followup-plots.mjs';

const $=key=>document.getElementById(key);
const text=(key,value)=>{$(key).textContent=String(value)};
const value=key=>$(key).value;
const number=key=>Number(value(key));
const picked=(key,on)=>$(key).setAttribute('aria-pressed',on?'true':'false');
const pct=x=>(x*100).toFixed(2)+'%';
function result(i,v,note){
  text('value'+i,v);
  text('note'+i,note);
}
const letters='ABCD';

function trace(m,p){
  tracePlot(p,m);
  text('left','Pair '+m.seed+' · position '+(64-m.distance));
  text('right',m.hits+' of 2 correct');
  text('legend','Dark · unchanged      Mint · large change');
  for(const i of [2,3,6,10])picked('i'+i,m.tick===i);
  for(let n=0;n<2;n++){
    const s=n?m.b:m.a;
    result(n,letters[s.prediction]+' · '+pct(s.probs[s.prediction]),'Marked cue '+letters[s.cue]+(s.hit?' · correct':' · missed'));
  }
  result(2,pct(m.tv),'0% means no change');
  const k=3*Math.floor(m.tick/3);
  let insight='At this step, the last position can only see '+(1+2*m.tick)+' inputs through local updates. The changed cue is outside that range.';
  if(m.mode!=='off'&&k){
    const weight=m.history[k].weight;
    insight='At step '+k+', the final position gave the cue '+pct(weight)+' of its direct attention. ';
    if(weight===0)insight+=m.tv>0?'A change can still arrive by way of other positions.':'The cue was outside the four selected positions.';
    else insight+='The bars show how the two predictions differ across A, B, C and D.';
  }
  text('example',m.mode==='off'?'Let every earlier letter send a message':'Switch off long links');
  text('finding',['Both guesses missed. ','One guess was right. ','Both guesses were right. '][m.hits]+(m.tv===0?'The changed letter made no difference to the final prediction. ':'')+insight);
}

function traffic(m,p,opts){
  trafficPlot(p,m,opts);
  function status(i){
    if(m.arrival[i]>=0)return 'Step '+m.arrival[i];
    return ({waiting:'Waiting',moving:'In transit',lost:'Lost'})[m.status[i]]||'Waiting';
  }
  text('left','A · '+status(0));
  text('right','B · '+status(1));
  text('legend','Amber · recovering      Pink × · blocked');
  result(0,status(0),'Sent at step 0');
  result(1,status(1),'Sent at step '+opts.delay);
  result(2,m.delivered+' per 44 steps',m.delivered+' delivered · '+(m.done?m.failed+' failed':'in progress'));
  let note='Relay firings '+m.fires+'  ·  Collisions '+m.collisions+'  ·  Recovery losses '+m.rejections+'. ';
  if(m.done)note+=m.failed?'Try a separate route or increase the delay.':'A second copy never counts as a second delivery.';
  else note+='Throughput counts unique deliveries per 44-step window.';
  text('example',opts.a==='direct'&&opts.b==='direct'?'Send B around the outside':'Try both on the shortcut');
  const why=m.done&&m.failed?(m.collisions?'Two signals met at the same cell. ':'A cell was still recovering when the next signal arrived. '):m.delivered===2?'Both signals arrived. ':'';
  text('finding',why+note);
}

function memory(m,p,opts){
  clockPlot(p,m,opts);
  text('left','Fast · '+m.fast.transfers+' moves');
  text('right','Slow · '+m.slow.transfers+' moves');
  text('legend','Each dot is a byte. Dark dots are wrong.');
  text('axis',opts.match==='time'?'Jump to elapsed tick':'Jump to transfer');
  for(const t of [8,32,64,128])picked('c'+t,m.tick===t);
  for(let i=0;i<2;i++){
    const a=i?m.slow:m.fast;
    result(i,pct(a.rate),a.correct+' correct · '+a.elapsed+' ticks');
  }
  const gap=100*(m.slow.rate-m.fast.rate);
  result(2,(gap>0?'+':'')+gap.toFixed(2),'Percentage points');
  let note='Each fast bit had '+m.fast.exposures+' chances to flip. Each slow bit had '+m.slow.exposures+'. ';
  if(opts.denominator===0)note='Noise is off. Both clocks can recover the starting bytes by undoing the ring rotation.';
  else if(m.fast.exposures===m.slow.exposures)note+='Equal exposure gives the same errors here because the fault sequence is paired.';
  else note+=opts.match==='time'?'The slow ring made fewer moves in the same time.':'The slow ring took longer to make the same number of moves.';
  text('example',opts.match==='time'?'Compare the same number of moves':'Compare the same amount of time');
  const difference=m.slow.correct-m.fast.correct;
  text('finding',(difference===0?'Both rings read back the same number correctly. ':'The '+(difference>0?'slow':'fast')+' ring recovered '+Math.abs(difference)+' more of the 1,024 numbers. ')+note);
}

// A queued seek always starts from the same initial state. If a control is
// changed while a long seek yields to the browser, only the newest one wins.
export async function mount(id,create,unused,runtime){
  const m=await create(runtime);
  const p=painter($('plot'));
  const portable=!runtime;
  const reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const max=id==='influence'?10:id==='traffic'?44:128;
  const interval=id==='influence'?420:id==='traffic'?105:68;
  let playing=false, locked=false, pending=null, timer=null;
  let seed=1, selected=1, comparison='',opts;
  const atEnd=()=>m.tick>=max||(id==='traffic'&&m.done);

  function settings(){
    if(id==='influence')return {seed,distance:number('distance'),mode:value('links')};
    if(id==='traffic')return {a:m.routes[Math.floor(selected/3)],b:m.routes[selected%3],delay:number('delay'),recovery:number('recovery')};
    return {period:number('period'),noise:value('noise'),match:value('match'),denominator:number('denominator')};
  }
  function routeTable(){
    const key=opts.delay+'/'+opts.recovery;
    if(key!==comparison){
      const matrix=m.comparison(opts);
      for(let i=0;i<9;i++){
        const entry=matrix[i];
        const button=$('route'+i);
        button.textContent=String(entry.delivered);
        button.setAttribute('data-hits',String(entry.delivered));
        button.setAttribute('aria-label','A '+entry.a+', B '+entry.b+', '+entry.delivered+' of 2 delivered');
      }
      comparison=key;
    }
    for(let i=0;i<9;i++)picked('route'+i,i===selected);
  }
  function draw(){
    if(id==='influence')trace(m,p);
    if(id==='traffic')traffic(m,p,opts);
    if(id==='clock')memory(m,p,opts);
    text('counter',(id==='clock'?(opts.match==='time'?'Tick ':'Move '):'Step ')+m.tick);
    text('play',playing?'Pause':atEnd()?'Replay':'Run');
    $('step').disabled=atEnd();
    $('startup').hidden=true;
    $('trial').setAttribute('data-ready','yes');
    $('trial').setAttribute('aria-busy','false');
  }
  function stop(){
    playing=false;
    if(timer!==null)clearTimeout(timer);
    timer=null;
  }
  async function run(type,target=0){
    if(type!=='tick')stop();
    if(locked){pending=[type,target];return}
    locked=true;
    try{
      const seek=type==='seek'||type==='config'||type==='initial';
      if(seek||(type==='play'&&atEnd())){
        opts=settings();
        $('trial').setAttribute('aria-busy','true');
        if(id==='traffic')routeTable();
        if(id==='influence')text('distance-value',opts.distance+' positions');
        if(id==='traffic'){
          text('delay-value',opts.delay+' steps');
          text('recovery-value',opts.recovery+' steps');
        }
        await m.reset(opts);
        if(type==='config'&&id==='traffic'&&!reduce){
          playing=true;
        }else{
          for(let i=0;i<target&&!pending&&!atEnd();i++){
            await m.step();
            if(portable&&id==='clock'&&(i+1)%8===0)await new Promise(resolve=>setTimeout(resolve,0));
          }
        }
      }
      if(type==='play')playing=true;
      if(type==='tick'||type==='step'){
        if(!atEnd())await m.step();
      }
      if(atEnd())stop();
      if(!pending)draw();
    }catch(error){
      stop();
      $('startup').hidden=false;
      text('startup','Unable to run. Try Reset.');
      console.error(error);
    }finally{
      locked=false;
      if(pending){
        const job=pending;
        pending=null;
        run(job[0],job[1]);
      }else if(playing)timer=setTimeout(()=>run('tick'),interval);
    }
  }
  const on=(key,fn)=>{$(key).onclick=fn};
  on('example',()=>{
    if(id==='traffic'){
      selected=selected===0?1:0;
      $('delay').value='0';$('recovery').value='3';
    }else if(id==='influence'){
      $('links').value=value('links')==='off'?'full':'off';
      $('distance').value='63';seed=1;
    }else{
      $('match').value=value('match')==='time'?'transfer':'time';
      $('period').value='4';$('denominator').value='512';$('noise').value='transfer';
    }
    jump(max);
  });
  on('play',()=>run(playing?'pause':'play'));
  on('step',()=>run('step'));
  on('reset',()=>run('seek',0));
  let target=id==='clock'?128:max;
  function update(){
    if(id!=='traffic'&&!locked)target=m.tick;
    run('config',target);
  }
  function jump(t){
    target=t;
    run('seek',t);
  }
  if(id==='influence'){
    $('links').onchange=update;
    $('distance').oninput=()=>text('distance-value',value('distance')+' positions');
    $('distance').onchange=update;
    for(const t of [2,3,6,10])on('i'+t,()=>jump(t));
    on('pair',()=>{seed++;update()});
    on('original',()=>{seed=1;update()});
  }
  if(id==='traffic'){
    for(let i=0;i<9;i++)on('route'+i,()=>{selected=i;update()});
    for(const name of ['delay','recovery']){
      $(name).oninput=()=>text(name+'-value',value(name)+' steps');
      $(name).onchange=update;
    }
  }
  if(id==='clock'){
    for(const key of ['noise','period','match','denominator'])$(key).onchange=update;
    for(const t of [8,32,64,128])on('c'+t,()=>jump(t));
  }
  if(runtime)text('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  await run('initial',target);
}
