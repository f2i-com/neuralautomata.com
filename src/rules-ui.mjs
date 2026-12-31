import {stamps,bars,waves} from './rules-pixels.mjs';
import {jumps} from './local-rules.mjs';
import {stampFor} from '../experiments/copy/index.mjs';
const $=id=>document.getElementById(id);
const write=(id,v)=>{$(id).textContent=String(v)};
const value=id=>$(id).value;
const select=(id,on)=>$(id).setAttribute('aria-pressed',String(on));
function result(i,value,note){
  write('value'+i,value);
  write('note'+i,note);
}
function showStamp(m){
  write('left','Stamp · 7 × 7');
  write('right',m.count+' pixels lit');
  write('legend',m.ready?'Mint corners · exact match     Gold corners · different':'Left · enlarged stamp     Right · whole grid');
  write('example',m.tick===15?'Take one step to 16':m.tick===31?'Take one step to 32':m.tick===32?'Go back to step 31':'See the pattern at step 15');
  result(0,m.ink,'In your drawing');
  result(1,m.ready?m.copies+' / '+m.neighbours:'—',m.ready?'At marked sites':'From step 7');
  result(2,m.difference??'—',m.ready?'Across the grid':'From step 7');
  const finding=!m.ink?'Tap a few blank squares or choose a stamp to get started.':
    !m.ready?'The boxes appear at step 7, when even the largest stamps fit without overlapping. Try step 8.':
    m.exact?'All '+m.neighbours+' copies match your drawing, with no extra dots. Try changing one square. The same change appears in every copy.':
    m.difference+' pixels would have to flip to leave just the copies. '+([15,31].includes(m.tick)?'Press Step once. Can all of them flip together?':'Look at steps 8, 16 or 32, when overlapping paths cancel in pairs.');
  write('finding',finding);
  return stamps(m);
}
function showSort(m){
  write('left',m.correct+' of '+m.size+' in place');
  write('right','Steps 0–'+m.tick+' ↓');
  write('legend','Short → tall · mint to gold     Each stripe follows one bar'+(m.mode==='cut'?'     White · wall':''));
  write('example',m.mode==='cut'?'Remove the wall':'Put a wall in the middle');
  result(0,m.inversions,'Started at '+m.initial);
  result(1,m.swaps,m.moved+' this step');
  result(2,m.sorted===null?'—':'Step '+m.sorted,m.sorted===null?'Still out of order':'Shortest first');
  const reason=m.mode==='cut'?'The wall keeps bars in their own half. Remove it to let them travel the full length.':
    m.mode==='fixed'?'The same two bars always meet. Choose Take turns to give each bar a new partner.':
    m.input==='raw'?'The raw rule can miss swaps on larger numbers. It leaves 11 before 10. Try Relative heights.':
    m.start==='near'?'The shortest bar starts at the far right. It can move only one place per step.':
    'Each swap fixes one pair. Several pairs can swap in the same step. Follow a colour down the chart to see its journey.';
  write('finding',(m.sorted===null?'Count every taller bar that comes before a shorter one. ':'The row is in order. ')+reason);
  return bars(m);
}
function showChase(m){
  write('left',m.start==='pinwheel'?'Three slices':(m.start==='pair'?'Two colours':'Random')+' · '+m.seed);
  write('right',!m.tick?'Start':!m.changed?'Still':m.moved?'Moving edges':'Fixed edges');
  write('legend','Mint → gold → violet → mint     Each cell sees 8 neighbours');
  write('example',m.start!=='random'||m.threshold===3?'Try 2 on a random grid':m.threshold===2?'Raise the threshold to 4':'Try 3 on the same grid');
  const colours=m.counts.filter(n=>n>0).length;
  result(0,m.changed,'Out of 4096');
  result(1,m.moved,'Gained or lost');
  result(2,colours,m.stopped===null?m.edges+' edges':'Still at step '+m.stopped);
  const finding=!m.tick?'Press Run to watch the colours spread. The left grid keeps the starting picture.':
    m.stopped!==null?(colours===1?'One colour has taken over. ':'The shapes have stopped. ')+'No cell has enough neighbours of the next colour.':
    m.changed===4096?'All 4096 cells change colour together. The shapes stay put because every border stays in the same place.':
    'In one step, '+m.changed+' cells changed colour and '+m.moved+' borders appeared or disappeared. '+(m.start==='pair'?'With violet missing, gold can spread but cannot be replaced.':'A border separates two different colours. Look for curves growing where all three meet.');
  write('finding',finding);
  return waves(m);
}

export async function mount(id,create,unused,runtime){
  const copy=id==='copy',sort=id==='sort',m=await create(runtime);
  const canvas=$('plot'),ctx=canvas.getContext('2d');
  const steps=jumps[id],limit=steps.at(-1),initial=copy?16:sort?32:96;
  let stamp=copy?m.stamp.slice():null,threshold=3,buffer,timer,playing=false,busy=false;
  let target=initial,revision=0,loaded=-1;
  function reset(){
    if(copy)m.reset({neighbours:Number(value('sides')),stamp});
    else if(sort){
      $('seed').disabled=value('order')!=='shuffle';
      m.reset({size:Number(value('size')),start:value('order'),mode:value('mode'),input:value('values'),seed:Number(value('seed'))});
    }else{
      $('seed').disabled=value('start')==='pinwheel';
      m.reset({start:value('start'),seed:Number(value('seed')),threshold});
      for(const n of [2,3,4])select('need'+n,n===threshold);
    }
    loaded=revision;
  }
  const finished=()=>m.tick===limit||(sort&&m.sorted!==null)||(id==='chase'&&m.stopped!==null);
  function draw(){
    const [w,h,data]=copy?showStamp(m):sort?showSort(m):showChase(m);
    if(!buffer){
      canvas.width=w;canvas.height=h;
      buffer=ctx.createImageData(w,h);
    }
    buffer.data.set(data);
    ctx.putImageData(buffer,0,0);
    write('counter','Step '+m.tick);
    for(const n of steps)select('t'+n,m.tick===n);
    write('play',playing?'Pause':finished()?'Replay':'Run');
    $('step').disabled=m.tick===limit;
    $('startup').hidden=true;
    $('trial').setAttribute('data-ready','yes');
    $('trial').setAttribute('aria-busy','false');
  }
  // Only one graph call can be in flight. Later edits replace the destination
  // while retaining every pixel the visitor has drawn.
  async function seek(n,play=false){
    clearTimeout(timer);
    playing=play;
    target=Math.min(limit,n);
    if(busy)return;
    busy=true;
    try{
      $('trial').setAttribute('aria-busy','true');
      while(true){
        if(loaded!==revision||m.tick>target)reset();
        if(m.tick===target)break;
        await m.step();
        if(m.tick%16===0&&m.tick<target)await new Promise(r=>setTimeout(r,0));
      }
      if(finished())playing=false;
      draw();
      if(playing)timer=setTimeout(()=>seek(target+1,true),sort?145:copy?240:300);
    }catch(error){
      playing=false;loaded=-1;
      $('startup').hidden=false;
      write('startup','Unable to run. Try Reset.');
      $('trial').setAttribute('aria-busy','false');
      console.error(error);
    }finally{busy=false}
  }
  function update(n=target){revision++;return seek(n)}
  for(const n of steps)$('t'+n).onclick=()=>seek(n);
  $('step').onclick=()=>seek(target+1);
  $('play').onclick=()=>seek(!playing&&finished()?0:target,!playing);
  $('reset').onclick=()=>seek(0);
  if(copy){
    const refresh=()=>{for(let i=0;i<49;i++)select('pixel'+i,!!stamp[i])};
    refresh();
    for(let i=0;i<49;i++)$('pixel'+i).onclick=()=>{
      stamp[i]^=1;
      select('pixel'+i,!!stamp[i]);
      update();
    };
    for(const key of ['heart','boat','rocket','clearstamp'])$(key).onclick=()=>{
      stamp=key==='clearstamp'?new Uint8Array(49):stampFor(key);
      refresh();update();
    };
    $('sides').onchange=()=>update();
    $('example').onclick=()=>seek(target===15||target===31?target+1:target===32?31:15);
  }else if(sort){
    for(const key of ['size','order','seed','mode','values'])$(key).onchange=()=>update();
    $('example').onclick=()=>{
      $('mode').value=value('mode')==='cut'?'alternate':'cut';
      update(target||Number(value('size')));
    };
  }else{
    $('seed').onchange=$('start').onchange=()=>update();
    for(const n of [2,3,4])$('need'+n).onclick=()=>{threshold=n;update()};
    $('example').onclick=()=>{
      threshold=value('start')!=='random'||threshold===3?2:threshold===2?4:3;
      $('start').value='random';update(96);
    };
  }
  if(runtime)write('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  await seek(initial);
}
