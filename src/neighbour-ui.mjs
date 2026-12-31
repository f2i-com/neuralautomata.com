import {crystals,lights,ballots} from './neighbour-pixels.mjs';
const $=id=>document.getElementById(id);
const write=(id,v)=>{$(id).textContent=String(v)};
const value=id=>$(id).value;
const pct=n=>(100*n).toFixed(1)+'%';
function result(i,value,note){
  write('value'+i,value);
  write('note'+i,note);
}
function showSnow(a,b){
  let count=0;
  for(let i=0;i<a.cells.length;i++)count+=a.cells[i]^b.cells[i];
  write('right',({lace:'Lace',star:'Star',solid:'Solid'})[b.rule]+' · '+(b.extra?'2 seeds':'1 seed'));
  write('legend',$('diff').checked?'Gold · ice on just one side':'Pale · earlier ice     Violet · later ice');
  write('example',b.extra?'Remove the second seed on the right':'Add a second seed on the right');
  result(0,a.count,'Frozen cells');
  result(1,b.count,pct(b.symmetry)+' match at 60°');
  result(2,count,'Ice on one side only');
  let note=count?'Ice differs at '+count+' locations. ':'Both shapes match exactly. ';
  if(b.tick===0)note='Press Run to grow both crystals. ';
  note+=b.mismatch?'Turn the right crystal by 60° around the first seed and '+b.mismatch+' ice cells land on empty space.':'Turn the right crystal by 60° around the first seed and every ice cell lines up.';
  write('finding',note);
  return crystals(a,b,$('diff').checked);
}
function showSync(m){
  write('left','Set '+m.seed+' · 144 lights');
  write('right','In sync · '+pct(m.agreement));
  write('legend','Same colour = same beat    /    Dashes = starting level');
  write('example',m.mode==='gate'?'Close the last opening':'Try one opening in the wall');
  result(0,m.largest+' / 144','Largest group');
  result(1,m.paused,m.tick?'Paused this step':'Before the first step');
  result(2,m.locked===null?'—':'Step '+m.locked,m.locked===null?'Still apart':'All 144 together');
  const first=m.locked!==null?'All lights have kept the same beat since step '+m.locked+'. ':
    m.mode==='off'?'Without neighbours the groups stay the same size. ':
    'The largest group has '+m.largest+' lights. The line reaches the top when all 144 agree. ';
  write('finding',first+({wall:'The wall separates the two halves. They may end up on different beats.',gate:'Just one pair can pass a timing signal across the wall.',grid:'Each light can see up to four neighbours.',off:'Choose All neighbours and watch the line.'})[m.mode]);
  return lights(m);
}
function showVote(m){
  write('left','5 votes · '+m.five.errors+' wrong');
  write('right','3 votes · '+m.three.errors+' wrong');
  write('legend','Pink · wrong     Mint · fixed     Dark · unchanged');
  write('example',m.shape==='band'?'Cut a gap in the band':m.shape==='cut'?'Compare with a square':'Stretch errors into a band');
  result(0,m.initial,m.shape==='scatter'?'Set '+m.seed:'On each grid');
  for(const [i,side] of [m.five,m.three].entries()){
    result(i+1,side.errors,side.cleared?'Clear at step '+side.cleared:'Errors left');
  }
  const a=m.five.errors,b=m.three.errors;
  const status=m.tick===0?'Both sides start with the same errors. ':a===b?(a===0?'Both rules fixed every error. ':'The two grids have the same number of errors. '):
    (a>b?'Three':'Five')+' votes leave '+Math.abs(a-b)+' fewer errors. ';
  write('finding',status+({square:'Even a corner keeps three of five votes. Counting just the cell itself and its neighbours above and to the right lets the top right corner change first.',
    band:'The band wraps around the grid, so it has no end for either rule to start peeling away.',
    cut:'A gap gives the three-vote rule a corner to work from. The total starting damage stays the same.',
    scatter:'Clumps left behind can support each other. Scatter again to change only the positions.'})[m.shape]);
  return ballots(m);
}

export async function mount(id,create,unused,runtime){
  const snow=id==='snow',sync=id==='sync',m=await create(runtime);
  const original=snow?await create(runtime):null;
  const canvas=$('plot'),ctx=canvas.getContext('2d');
  const jumps=snow?[1,10,20,40]:sync?[1,16,48,68,160]:[1,18,35,64];
  const limit=jumps.at(-1),initial=snow?40:sync?48:18;
  let seed=1,busy=false,timer,queued=null,playing=false,buffer,target=initial;
  function reset(){
    if(snow){
      original.reset();
      m.reset({rule:value('growth'),extra:$('extra').checked});
    }else if(sync)m.reset({mode:value('links'),seed:Number(value('seed'))});
    else m.reset({shape:value('shape'),side:Number(value('side')),seed});
  }
  function draw(){
    const [w,h,data]=snow?showSnow(original,m):sync?showSync(m):showVote(m);
    if(!buffer){
      canvas.width=w;canvas.height=h;
      buffer=ctx.createImageData(w,h);
    }
    buffer.data.set(data);
    ctx.putImageData(buffer,0,0);
    write('counter','Step '+m.tick);
    for(const n of jumps)$('t'+n).setAttribute('aria-pressed',String(m.tick===n));
    write('play',playing?'Pause':m.tick===limit?'Replay':'Run');
    $('step').disabled=m.tick===limit;
    $('startup').hidden=true;
    $('trial').setAttribute('data-ready','yes');
    $('trial').setAttribute('aria-busy','false');
  }
  function pause(){clearTimeout(timer);playing=false}
  async function run(action,n){
    if(action!=='tick')pause();
    if(busy){queued=[action,n];return}
    busy=true;
    try{
      if(action==='seek'){
        $('trial').setAttribute('aria-busy','true');
        reset();
        target=n;
      }
      if(action==='play'){
        if(m.tick>=limit)reset();
        playing=true;
      }
      const stop=action==='seek'?target:m.tick+(action==='step'||action==='tick'?1:0);
      while(m.tick<Math.min(limit,stop)&&!queued){
        await m.step();
        if(snow)await original.step();
        if(action==='seek'&&m.tick%16===0)await new Promise(r=>setTimeout(r,0));
      }
      if(m.tick===limit)pause();
      if(!queued)draw();
    }catch(error){
      pause();
      $('startup').hidden=false;
      write('startup','Unable to run. Try Reset.');
      $('trial').setAttribute('aria-busy','false');
      console.error(error);
    }finally{
      busy=false;
      if(queued){
        const job=queued;queued=null;
        run(...job);
      }else if(playing)timer=setTimeout(()=>run('tick'),sync?92:125);
    }
  }
  function jump(n){target=n;return run('seek',n)}
  const update=()=>jump(busy?target:m.tick);
  for(const n of jumps)$('t'+n).onclick=()=>jump(n);
  $('step').onclick=()=>run('step');
  $('play').onclick=()=>run(playing?'pause':'play');
  $('reset').onclick=()=>jump(0);
  if(snow){
    $('growth').onchange=$('extra').onchange=update;
    $('diff').onchange=()=>{if(!busy)draw()};
    $('example').onclick=()=>{
      $('extra').checked=!$('extra').checked;
      jump(m.tick||40);
    };
  }else if(sync){
    $('links').onchange=$('seed').onchange=update;
    $('example').onclick=()=>{
      $('links').value=value('links')==='gate'?'wall':'gate';
      jump(m.tick||48);
    };
  }else{
    $('shape').onchange=$('side').onchange=update;
    $('scatter').onclick=()=>{seed++;$('shape').value='scatter';jump(64)};
    $('example').onclick=()=>{
      $('shape').value=value('shape')==='band'?'cut':value('shape')==='cut'?'square':'band';
      jump(64);
    };
  }
  if(runtime)write('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  await jump(initial);
}
