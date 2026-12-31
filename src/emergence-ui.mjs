import {inkPixels,jamPixels,pilePixels} from './emergence-pixels.mjs';

const $=id=>document.getElementById(id);
const value=id=>$(id).value;
const write=(id,v)=>{$(id).textContent=String(v)};
const mark=(id,isOn)=>$(id).setAttribute('aria-pressed',isOn?'true':'false');
const signed=n=>(n>0?'+':'')+n;
const percent=x=>(100*x).toFixed(1)+'%';
function metric(i,main,note){
  write('value'+i,main);
  write('note'+i,note);
}
function showInk(m,baseline,ref){
  const title=ref==='noise'?'Initial noise':ref==='fixed'?'Fixed 50%':'Neutral bias';
  write('example',ref==='fixed'?'Grow spots from the same noise':'Compare stripes with a fixed threshold');
  write('left',title);
  write('right','Ring · '+signed(m.bias)+' pp');
  write('legend','Seed '+m.seed+'   /   Bright cells hold ink   /   Edges wrap');
  metric(0,percent(baseline.coverage),baseline.edges+' boundaries');
  metric(1,percent(m.coverage),m.edges+' boundaries');
  metric(2,m.islands,m.tick?'Right grid · '+m.changed+' cells changed':'Right grid · before growth');
  write('finding',ref==='fixed'
    ?'Both grids have the same bias. The left uses a fixed threshold. The right uses the ring around each cell. More boundaries mean more places where ink touches empty space.'
    :ref==='noise'?'The left holds the original noise. On the right each cell compares its immediate neighbourhood with the ring around it.'
      :m.bias===0?'The rules and starting cells match. Change the bias on the right to separate the two patterns.'
        :'The left keeps zero bias. The right '+(m.bias>0?'raises':'lowers')+' its inner reading by '+Math.abs(m.bias)+' percentage '+(Math.abs(m.bias)===1?'point':'points')+'. A boundary separates an ink cell from an empty neighbour.');
  for(const [k,b] of [['spots',-15],['stripes',0],['holes',15]])mark(k,m.bias===b);
  return inkPixels(baseline.cells,m.cells);
}

function showJam(m){
  write('example',m.cars>50?'Try a lighter road with 35 cars':'Put 65 cars on the same road');
  const gaps=value('view')==='gaps';
  write('left','Position →');
  write('right','Time ↓');
  write('legend',gaps?'Mint · gap     Blue · car     Gold · tracked car':'Mint · ready     Pink · waiting     Gold · tracked car');
  let travel=0;
  for(let i=1;i<m.trail.length;i++)if(m.trail[i]!==m.trail[i-1])travel++;
  metric(0,m.moving+' / '+m.cars,'Limit · '+Math.round(100*m.peak)+' moves');
  metric(1,m.stopped,'Next step');
  metric(2,travel+(travel===1?' site':' sites'),'Since the start');
  let note='The top strip is the road now. Follow the gold car down the rows. At the right edge it reappears on the left. ';
  if(m.settled===null)note+='The queue is still dispersing. The number of moves cannot exceed either the car count or the number of gaps.';
  else if(m.cars>50)note+='From step '+m.settled+', every gap moves one site left per step. The gold car can only wait or move right.';
  else note+='From step '+m.settled+', every car has a free space ahead. '+(m.cars===50?'An alternating row gives the highest possible flow.':'Add cars to approach the peak of 50 moves per step.');
  write('finding',note);
  for(const [k,c] of [['light',35],['peak',50],['heavy',65]])mark(k,m.cars===c);
  return jamPixels(m,value('view'));
}

function showPile(m){
  write('example',m.done?'Go back to round 32':'Settle both piles and compare');
  const view=value('view');
  const status=a=>a.settled===null?a.active+' active':'Done at '+a.settled;
  write('left','All · '+status(m.parallel));
  write('right','Checker · '+status(m.checker));
  write('legend',view==='diff'?'Dark · equal     Gold · higher     Lilac · lower'
    :view==='work'?'Brighter cells have toppled more often'
    :'0 dark · 1 blue · 2 mint · 3 gold · 4+ pink');
  for(const [i,a] of [m.parallel,m.checker].entries())metric(i,a.topples,a.lost+' grains lost');
  metric(2,m.diff,'Different heights out of 1,089');
  write('finding',m.done?'Both piles are stable. Each kept '+(m.mass-m.parallel.lost)+' grains. Their final heights and total topplings agree even if their schedules took different paths.'
    :m.layout==='point'?'A single source starts on the first checkerboard colour. Each wave lands on the next colour, so the two schedules stay together.'
      :'The left updates every unstable cell. The right updates one checkerboard colour per round. Choose Settle to compare the final heights.');
  mark('finish',m.done);
  return pilePixels(m,view);
}

export async function mount(id,create,unused,runtime){
  const m=await create(runtime);
  const ink=id==='ink',pile=id==='pile';
  const baseline=ink?await create(runtime):null;
  const limit=ink?16:pile?Infinity:100;
  const jumps=ink?[1,4,8,16]:pile?[1,32,226]:[1,20,50,100];
  const canvas=$('plot'),ctx=canvas.getContext('2d');
  let seed=1,ref,buffer,timer,playing=false,busy=false,next=null;
  let target=pile?32:limit;
  const finished=()=>pile?m.done:m.tick>=limit;
  function draw(){
    const [w,h,rgba]=ink?showInk(m,baseline,ref):pile?showPile(m):showJam(m);
    if(!buffer){
      canvas.width=w;canvas.height=h;
      buffer=ctx.createImageData(w,h);
    }
    buffer.data.set(rgba);
    ctx.putImageData(buffer,0,0);
    for(const n of jumps)mark('at'+n,m.tick===n);
    write('counter',(pile?'Round ':'Step ')+m.tick);
    write('play',playing?'Pause':finished()?'Replay':'Run');
    $('step').disabled=finished();
    $('startup').hidden=true;
    $('trial').setAttribute('aria-busy','false');
    $('trial').setAttribute('data-ready','yes');
  }
  function slider(){
    if(ink)write('bias-value',signed(Number(value('bias')))+' pp');
    else if(!pile)write('cars-value',value('cars'));
  }
  function restart(){
    slider();
    if(ink){
      const bias=Number(value('bias'));
      ref=value('reference');
      baseline.reset({seed,bias:ref==='fixed'?bias:0,inhibit:ref!=='fixed'});
      m.reset({seed,bias,inhibit:true});
    }else if(pile)m.reset({layout:value('layout'),grains:Number(value('grains')),base:Number(value('base'))});
    else m.reset({cars:Number(value('cars')),start:value('start'),seed:1});
  }
  function pause(){
    playing=false;
    clearTimeout(timer);
  }

  // Queue at most one action. Superseded long seeks stop at the next round.
  async function action(kind,to){
    if(kind!=='tick')pause();
    if(busy){next=[kind,to];return}
    busy=true;
    try{
      const seek=kind==='seek';
      if(seek||(kind==='play'&&finished()))restart();
      if(kind==='play')playing=true;
      const count=seek?to:kind==='tick'?(pile?6:1):kind==='step'?1:0;
      if(seek)$('trial').setAttribute('aria-busy','true');
      for(let i=0;i<count&&!finished()&&!next;i++){
        await m.step();
        if(ink&&ref!=='noise')await baseline.step();
        if(seek&&((i+1)%(pile?48:ink?4:50)===0))await new Promise(r=>setTimeout(r,0));
      }
      if(finished())pause();
      if(!next)draw();
    }catch(error){
      pause();
      $('startup').hidden=false;
      write('startup','Unable to run. Try Reset.');
      $('trial').setAttribute('aria-busy','false');
      console.error(error);
    }finally{
      busy=false;
      if(next){
        const work=next;next=null;
        action(...work);
      }else if(playing)timer=setTimeout(()=>action('tick'),ink?260:pile?68:85);
    }
  }
  const click=(id,fn)=>{$(id).onclick=fn};
  function seek(t){
    target=t;
    return action('seek',t);
  }
  function update(){
    seek(busy?target:pile&&m.done?Infinity:m.tick);
  }
  for(const n of jumps)click('at'+n,()=>seek(n));
  click('example',()=>{
    if(ink){
      const pair=value('reference')==='fixed';
      $('reference').value=pair?'zero':'fixed';
      $('bias').value=pair?'-15':'0';
      seek(16);
    }else if(pile){
      $('view').value='height';
      seek(m.done?32:Infinity);
    }else{
      $('cars').value=m.cars>50?'35':'65';
      seek(100);
    }
  });
  click('play',()=>action(playing?'pause':'play'));
  click('step',()=>action('step'));
  click('reset',()=>seek(0));
  if(ink){
    $('reference').onchange=update;
    click('first',()=>{seed=1;update()});
    click('newseed',()=>{seed++;update()});
  }else{
    $('view').onchange=()=>{if(!busy)draw()};
  }
  if(pile){
    for(const name of ['layout','grains','base'])$(name).onchange=update;
    click('finish',()=>seek(Infinity));
    function example(high){
      $('layout').value='patch';
      $('grains').value=high?'4096':'2048';
      $('base').value=high?'2':'0';
      $('view').value=high?'diff':'height';
      seek(high?226:32);
    }
    click('split',()=>example(true));
    click('original',()=>example(false));
  }else{
    const range=$(ink?'bias':'cars');
    range.oninput=slider;
    range.onchange=update;
    if(!ink)$('start').onchange=update;
    const presets=ink?{spots:-15,stripes:0,holes:15}:{light:35,peak:50,heavy:65};
    for(const [name,n] of Object.entries(presets))click(name,()=>{range.value=String(n);update()});
  }
  if(runtime)write('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  await seek(target);
}
