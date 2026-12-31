import {runtime} from './runtime.mjs';
import {bloom} from '../experiments/bloom/index.mjs';
import {afterimage,randomMask,disc,all,stamp} from '../experiments/afterimage/index.mjs';
import {pulse} from '../experiments/pulse/zipp.mjs';
import {WIDTH,HEIGHT,seed,paint,stimulate} from '../experiments/pulse/shared.mjs';
import {mothPixels,wavePixels} from './pixels.mjs';

const $=id=>document.getElementById(id);
const set=(id,text)=>{$(id).textContent=text};
const say=text=>set('message',text);
const percent=value=>(100*value).toFixed(1)+'%';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const factories={bloom,afterimage,pulse};
let engine,mode,model,tick,running=false,ready=false,loading=0,busy=false;
let cursor,width,height,drag,choice,waitUntil=0,maskSeed,field,next,arrived,firstEdge,edited;
function play(on){
  running=on;
  $('run').classList.toggle('running',on);
  $('run').title=on?'Pause':'Play';
  $('run').setAttribute('aria-label',$('run').title);
}
function select(option){
  choice=option;
  document.querySelectorAll('[data-choice]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.choice===choice));
}
let damageAt=null, recovering=false;
function draw(id,pixels){
  const canvas=$(id);
  // Draw the cursor without altering simulation state.
  const ctx=canvas.getContext('2d');
  const img=new ImageData(pixels,width,height);
  ctx.putImageData(img,0,0);
  if(cursor&&!(mode==='bloom'&&choice==='target')){
    const {x,y}=cursor;
    const r=mode==='bloom'?+$('radius').value:mode==='afterimage'?6:2;
    for(const [radius,colour] of [[r+.8,'#070e28'],[r,'white']]){
      ctx.strokeStyle=colour;
      ctx.lineWidth=.75;
      ctx.beginPath();
      ctx.arc(x+.5,y+.5,radius,0,2*Math.PI);
      ctx.stroke();
    }
  }
}
function render(){
  if(!ready)return;
  set('ticks','Step '+tick);
  if(mode==='bloom'){
    draw('board',choice==='target'?model.target():choice==='signal'?model.signalFrame():model.frame());
    set('left-meter','Overlap  '+percent(model.score()));
    set('right-meter','Signal  '+percent(model.coverage()));
  }else if(mode==='afterimage'){
    for(const [i,id] of ['board','twin'].entries()){
      draw(id,mothPixels(model.visible,i*width*height));
      set(i?'right-meter':'left-meter',(i?'Replay  ':'Input cut  ')+percent(model.score(i)));
    }
  }else{
    const firing=field.cells.reduce((n,v)=>n+Number(v===1||v===2),0);
    draw('board',wavePixels(field,$('paced').checked));
    set('left-meter',firing.toLocaleString('en-AU')+' firing');
    const gate=$('preset').value==='gates'&&!edited;
    set('right-meter',gate ? arrived==null ? 'Gate · waiting':'Passed · '+arrived
      :field.sources.length&&$('paced').checked?'Sources on':'No sources');
    if(gate&&firstEdge!=null)say('First crossing at step '+arrived+'. Right edge reached at step '+firstEdge+'.');
  }
}
function initialise(){
  tick=0;
  damageAt=null;
  recovering=false;
  maskSeed=1;
  cursor=drag=null;
  waitUntil=performance.now()+300;
  if(mode==='bloom'){
    model.reset();
    if(choice==='target')select('live');
    say('The signal can spread beyond the visible petals.');
  }else if(mode==='afterimage'){
    model.reset(stamp($('motif').value),$('copies').checked);
    say('Try clearing the visible layer, then clear all state.');
  }else{
    const preset=$('preset').value;
    field=seed(preset);
    next=new Uint8Array(WIDTH*HEIGHT);
    arrived=firstEdge=null;
    edited=false;
    $('gap-box').hidden=preset!=='gates';
    $('paced').disabled=preset==='blank';
    if(preset==='gates'){
      const gap=+$('gap').value, start=40-Math.floor(gap/2);
      for(let y=0;y<height;y++)for(let x=38;x<=40;x++)field.walls[y*width+x]=Number(y<start||y>=start+gap);
      set('gap-value',gap+(gap===1?' cell':' cells'));
      say('Changing the opening restarts the wave.');
    }else say(preset==='blank'?'Select Pulse and tap the grid to begin.':'Amber marks the sources. Mint cells are firing.');
  }
}
async function reset(){
  if(!model)return;
  const revision=++loading;
  ready=false;
  document.querySelector('.bench').classList.add('loading');
  initialise();
  if(mode==='bloom'){
    for(let i=0;i<90;i++){
      await model.step();
      if(revision!==loading)return;
      tick++;
    }
  }
  document.querySelector('.bench').classList.remove('loading');
  ready=true;
  render();
}
function fail(error){
  ready=false;
  play(false);
  console.error(error);
  $('pattern-error').hidden=false;
  set('pattern-error','The simulation could not start. Reload the page or try a different experiment. The recorded results are available below.');
}
async function open(){
  const key=location.hash.slice(1);
  mode=Object.hasOwn(factories,key)?key:'bloom';
  const revision=++loading;
  ready=false;
  $('pattern-error').hidden=true;
  const container=document.querySelector('.bench');
  container.className='bench loading '+mode;
  document.querySelectorAll('[data-demo]').forEach(a=>{
    if(a.dataset.demo===mode)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  for(const prop of ['controls','notes'])document.querySelectorAll('[data-'+prop+']').forEach(el=>el.hidden=el.dataset[prop]!==mode);
  [width,height]=mode==='pulse'?[WIDTH,HEIGHT]:mode==='bloom'?[65,65]:[64,64];
  for(const id of ['board','twin']){
    $(id).width=width;
    $(id).height=height;
  }
  $('twin').hidden=mode!=='afterimage';
  play(!reduce);
  select(mode==='pulse'?'pulse':'live');
  say('Preparing the grid…');
  model?.dispose();
  model=null;
  engine??=await runtime();
  if(revision!==loading)return;
  set('processor',engine.backend==='wasm'?'· WebAssembly':'· JavaScript');
  const fresh=await factories[mode](engine);
  if(revision!==loading){fresh.dispose();return}
  model=fresh;
  await reset();
}
async function advance(){
  if(busy||!ready)return;
  const revision=loading;
  busy=true;
  try{
    if(mode==='pulse'){
      const {cells,walls,sources}=field;
      if($('paced').checked)stimulate(cells,walls,sources,tick);
      await model.step(cells,walls,next);
      if(revision!==loading)return;
      field.cells=next;
      next=cells;
      if($('preset').value==='gates'&&!edited){
        for(let y=0;y<height;y++){
          const isActive=x=>[1,2].includes(field.cells[y*width+x]);
          if(isActive(41))arrived??=tick+1;
          if(isActive(width-1))firstEdge??=tick+1;
        }
        if(tick===30&&arrived==null)say('The wave stalled inside the first wall. Try a wider opening.');
      }
    }else await model.step();
    if(revision!==loading)return;
    tick++;
    if(damageAt!==null){
      const elapsed=tick-damageAt;
      if(mode==='bloom'&&recovering&&model.score()>=.95){
        say('Back to 95% overlap in '+elapsed+(elapsed===1?' step.':' steps.'));
        damageAt=null;
      }else if(mode==='afterimage'&&elapsed===8){
        say('After eight steps, input cut scored '+percent(model.score(0))+' and replay scored '+percent(model.score(1))+'.');
        damageAt=null;
      }
    }
    render();
  }catch(error){if(revision===loading)fail(error)}
  finally{busy=false}
}
function animate(now){
  if(ready&&running&&!busy&&!drag&&now>=waitUntil){
    waitUntil=now+({bloom:50,pulse:68,afterimage:190}[mode]/Number($('speed').value));
    advance();
  }
  requestAnimationFrame(animate);
}
function changed(note){
  damageAt=tick;
  recovering=mode==='bloom'&&model.score()<.95&&model.coverage()>0;
  waitUntil=performance.now()+550;
  say(note+(running?'':' Press Play or Step to advance.'));
  render();
}
function cut(x,y,r){
  if(choice==='target')select('live');
  model.erase(x,y,r);
}
function move(x,y){
  if(mode==='bloom')cut(x,y,+$('radius').value);
  else if(mode==='afterimage')model.erase(disc(x,y,6));
  else{
    edited=true;
    paint(field.cells,field.walls,x,y,choice);
  }
}
function indicate(){
  const note=mode==='bloom'?'Erased colour and signal.':mode==='afterimage'?'Both grids received the same damage.':'Applied the '+choice+' brush.';
  changed(note);
}
for(const id of ['board','twin']){
  const canvas=$(id);
  function pointer(event){
    if(!ready)return;
    const rect=canvas.getBoundingClientRect();
    const x=Math.max(0,Math.min(width-1,Math.floor((event.clientX-rect.left)*width/rect.width)));
    const y=Math.max(0,Math.min(height-1,Math.floor((event.clientY-rect.top)*height/rect.height)));
    cursor={x,y};
    if(drag&&event.pointerId===drag.id){
      const n=Math.max(1,Math.abs(x-drag.x),Math.abs(y-drag.y));
      for(let i=1;i<=n;i++)move(Math.round(drag.x+(x-drag.x)*i/n),Math.round(drag.y+(y-drag.y)*i/n));
      drag={x,y,id:drag.id};
    }
    render();
  }
  canvas.onpointerdown=e=>{
    if(!ready||drag||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    pointer(e);
    drag={...cursor,id:e.pointerId};
    move(cursor.x,cursor.y);
    render();
  };
  canvas.onpointermove=pointer;
  canvas.onlostpointercapture=e=>{
    if(drag?.id===e.pointerId){cursor=drag=null;indicate()}
  };
  canvas.onpointerleave=canvas.onblur=()=>{if(!drag){cursor=null;render()}};
  canvas.onkeydown=e=>{
    if(!ready)return;
    cursor??={x:width>>1,y:height>>1};
    const d=e.shiftKey?5:1;
    switch(e.key){
      case ' ':move(cursor.x,cursor.y);indicate();break;
      case 'ArrowLeft':cursor.x=Math.max(0,cursor.x-d);break;
      case 'ArrowRight':cursor.x=Math.min(width-1,cursor.x+d);break;
      case 'ArrowUp':cursor.y=Math.max(0,cursor.y-d);break;
      case 'ArrowDown':cursor.y=Math.min(height-1,cursor.y+d);break;
      default:return;
    }
    e.preventDefault();
    render();
  };
}
$('run').onclick=()=>{
  play(!running);
  if(running)say($('message').textContent.replace(' Press Play or Step to advance.',''));
  waitUntil=0;
};
$('forward').onclick=()=>{play(false);advance()};
$('reset-pattern').onclick=()=>reset().catch(fail);
$('radius').oninput=()=>set('radius-value',$('radius').value+' cells');
for(const id of ['motif','copies','preset','gap'])$(id).oninput=()=>reset().catch(fail);
$('paced').onchange=()=>{say('Reset to use this setting from step zero.');render()};
document.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{
  select(b.dataset.choice);
  say(({live:'The visible grid shows predicted colour and opacity.',target:'Reference only. The live grid continues underneath.',signal:'False colour shows the signal each cell carries.',pulse:'Tap to start a wave.',wall:'Drag to block waves.',erase:'Drag to remove walls and activity.'})[choice]);
  render();
});
$('grow').onclick=()=>{
  if(!ready)return;
  initialise();
  play(true);
  changed('Starting again from one cell.');
};
for(const [id,args,note] of [
  ['corners',[32,32,44.9],'Only the corners remain if the signal has reached them.'],
  ['centre',[32,32,15],'Erased the centre and its signal.'],
  ['empty',[32,32,46],'No signal survives. Choose Grow from seed to restart.']
])$(id).onclick=()=>{
  if(!ready)return;
  cut(...args);
  changed(note);
};
for(const [id,mask,deep,note] of [
  ['scatter',()=>randomMask(maskSeed++),true,'Scattered damage across both grids.'],
  ['hole',()=>disc(42,32,14),true,'Removed a disc of radius 14.'],
  ['surface',()=>all,false,'The visible signs are gone. Hidden copies were untouched.'],
  ['wipe',()=>all,true,'All visible and hidden state is gone.']
])$(id).onclick=()=>{
  if(!ready)return;
  model.erase(mask(),deep);
  changed(note);
};
window.addEventListener('hashchange',()=>open().catch(fail));
open().catch(fail);
requestAnimationFrame(animate);
