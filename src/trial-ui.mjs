import {tiles,flowers,routes} from './trial-pixels.mjs';

export async function mount(id,create,glyph,runtime){
  const el=name=>document.getElementById(name);
  const set=(name,value)=>{el(name).textContent=value};
  const click=(name,action)=>{el(name).onclick=action};
  const option=(name,state)=>el(name).setAttribute('aria-pressed',state?'true':'false');
  const pct=x=>(100*x).toFixed(1)+'%';
  const limit=id==='swap'?128:id==='freeze'?60:180;
  const portable=runtime===null;
  const reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas=el('plot');
  const ctx=canvas.getContext('2d');
  const m=await create(runtime);
  let frame=null, timer=null, playing=false, busy=false, queued=null;
  let seed=18, exchanged=false, layer='wave';
  const delays=[1,8,32,128], cuts=[0,10,30,60], maps=['wave','bfs','lag','neural'];
  function draw(pixels){
    if(!frame){
      canvas.width=pixels[0];
      canvas.height=pixels[1];
      frame=ctx.createImageData(canvas.width,canvas.height);
    }
    frame.data.set(pixels[2]);
    ctx.putImageData(frame,0,0);
  }
  function metric(i,v,note){
    set('value'+i,v);
    set('note'+i,note);
  }
  function showSwap(){
    draw(tiles(m,glyph));
    set('legend','Underlines · Mint = match   /   Pink = mismatch');
    set('right',exchanged?'Addresses swapped':'Normal read');
    for(const d of delays)option('d'+d,d===m.tick);
    set('exchange',exchanged?'Restore pair':'Swap pair');
    const asHex=list=>list.map(x=>x.toString(16).toUpperCase().padStart(2,'0')).join(' ');
    metric(0,asHex(m.cues),'Original bytes');
    metric(1,asHex(m.answers),'Retrieved bytes');
    metric(2,m.matches+' / 4','Cue set '+seed);
    const notes={
      local:exchanged?'The two requests trade places. The stored bytes stay in the same rings.':'Each tile reads its own ring. Swap two requests to test where the cues are stored.',
      shared:'Each cue uses three rings. Its identity selects the readout, so swapping spatial addresses has no effect.',
      fixed:'All four cues were written to the same ring. Only the last writer can survive.',
      none:'The ring contents were cleared after writing. The left grid remains as a reference.'
    };
    set('example',m.mode!=='local'||m.noise?'Try separate rings without noise':exchanged?'Restore the original addresses':'Swap the top two addresses');
    set('finding',m.matches+' of 4 symbols came back in the right place. '+(m.noise?'Noise can change stored bits. ':'')+notes[m.mode]);
  }
  function showFreeze(){
    draw(flowers(m,el('showmask').checked));
    set('legend',!m.count?'No cells frozen · both grids run freely':m.holding ? m.count+' frozen per grid   /   '+(m.block?'Messages blocked':'Messages still readable') : 'All cells released   /   Freeze ended at step 30');
    set('left','Outside · '+pct(m.outside.overlap));
    set('right','Random · '+pct(m.random.overlap));
    for(const d of cuts)option('f'+d,m.tick===d);
    const branches=[m.outside,m.random,m.baseline];
    for(let i=0;i<3;i++){
      const a=branches[i];
      metric(i,pct(a.overlap),'RGB error '+a.rgb.toFixed(2)+' · '+(a.first95==null?'Below 95%':'95% at '+a.first95));
    }
    set('example',m.tick===30?'See both flowers after release':'Compare repair at step 30');
    const difference=100*(m.outside.overlap-m.random.overlap);
    const summary=Math.abs(difference)<.05?'The two flowers have nearly equal overlap with the original. ':
      'The '+(difference>0?'left':'right')+' flower is closer to the original by '+Math.abs(difference).toFixed(1)+' percentage points. ';
    set('finding',!m.count?'The radius covers the whole grid. Both flowers grow like the unfrozen comparison. Choose a smaller radius to pause some cells.':
      m.tick===0?'The centre is missing on both sides. Until step 30, '+(3516-m.count)+' of 3,516 surviving cells can update.':
      summary+(m.holding?'Blue marks paused cells when the overlay is on. '+(m.block?'Those cells cannot send messages.':'Those cells still send messages.'):
        'All cells can update again after step 30. Compare when each flower first reached 95% overlap.'));
  }
  function showMaze(){
    draw(routes(m,layer,el('path').checked));
    for(const name of maps)option(name,layer===name);
    set('left',({wave:'Wave arrival',bfs:'Shortest path',lag:'Wave delay',neural:'Model arrival'})[layer]);
    set('legend',layer==='lag'?'Blue · on time    /    Gold · 50+ steps late    /    Plum · no wave yet':'White · start    /    Blue to mint · early to late');
    const result=m.metrics();
    const arrivals=[m.bfs[m.goal],m.wave[m.goal],m.neural[m.goal]];
    for(let i=0;i<3;i++){
      const at=arrivals[i];
      metric(i,at>=0?'Step '+at:m.tick<limit?'Waiting':'No hit',
        i===0?'8 directions':i===1?result.reachable+' cells reached':pct(result.accuracy)+' agree on reach');
    }
    const diff=arrivals[1]-arrivals[0];
    const status=arrivals[1]<0?'Watch for the first wave at the amber goal. '+(el('path').checked?'White dots show the shortest path.':'Turn on the route overlay to see the shortest path.'):
      'The wave arrived '+diff+' steps after the shortest path. The model’s mean timing error over '+result.hit+' common cells is '+result.mae.toFixed(2)+' steps.';
    set('example',el('gap').value==='1'?'Widen the opening to two cells':'Try a one-cell opening');
    set('finding',arrivals[1]<0&&m.tick===limit?'The wave missed the goal in 180 steps. Try a wider opening.':status);
  }
  function display(){
    if(id==='swap')showSwap();
    if(id==='freeze')showFreeze();
    if(id==='maze')showMaze();
    set('counter','Step '+m.tick);
    set('play',playing?'Pause':m.tick===limit?'Replay':'Run');
    el('step').disabled=m.tick===limit;
    el('startup').hidden=true;
    el('trial').setAttribute('data-ready','yes');
  }
  async function pair(){
    const choice=el('addresses').value;
    await m.read(exchanged?[Number(choice[0]),Number(choice[1])]:null);
  }
  async function reset(){
    if(id==='swap'){
      await m.reset({seed,mode:el('bank').value,noise:el('noise').checked});
      await pair();
    }else if(id==='freeze'){
      await m.reset({radius:Number(el('radius').value),seed:Number(el('schedule').value),block:el('block').checked});
    }else await m.reset({gap:Number(el('gap').value),direction:el('source').value,layout:Number(el('layout').value)});
  }
  function stop(){
    playing=false;
    if(timer!==null)clearTimeout(timer);
    timer=null;
  }
  function schedule(){
    if(playing&&m.tick<limit){
      timer=setTimeout(()=>run('advance'),id==='maze'?36:id==='swap'?145:90);
    }
  }
  async function run(action,target){
    if(action==='refresh'&&!busy){
      display();
      return;
    }
    if(action!=='advance')stop();
    if(busy){
      if(action!=='advance')queued=[action,target];
      return;
    }
    busy=true;
    try{
      if(action==='advance'||action==='step'){
        if(m.tick<limit)await m.step();
      }else if(action==='play'){
        if(m.tick>=limit)await reset();
        playing=true;
      }else if(action==='read'){
        await pair();
      }else if(action==='load'||action==='seek'||action==='reset'||action==='settings'){
        await reset();
        if(action==='load'){
          target=id==='swap'?8:id==='maze'&&(!portable||reduced)?120:0;
          playing=id==='maze'&&portable&&!reduced;
        }
        if(action==='settings'&&id==='maze')playing=!reduced;
        if(target>0&&id==='freeze'&&m.seek)await m.seek(target);
        else for(let i=0;i<(target||0);i++)await m.step();
      }
      if(m.tick>=limit)stop();
      display();
    }catch(error){
      stop();
      el('startup').hidden=false;
      set('startup','Unable to run. Reset the experiment.');
      console.error(error);
    }finally{
      busy=false;
      if(queued){
        const todo=queued;
        queued=null;
        run(todo[0],todo[1]);
      }else schedule();
    }
  }
  click('example',()=>{
    if(id==='swap'){
      if(m.mode!=='local'||m.noise){
        el('bank').value='local';el('noise').checked=false;
        exchanged=false;
        run('settings',m.tick);
      }else{
        if(!exchanged)el('addresses').value='01';
        exchanged=!exchanged;
        run('read');
      }
    }else if(id==='freeze'){
      run('seek',m.tick===30?60:30);
    }else{
      el('gap').value=el('gap').value==='1'?'2':'1';
      run('seek',120);
    }
  });
  click('play',()=>run(playing?'pause':'play'));
  click('step',()=>run('step'));
  click('reset',()=>run('reset'));
  if(id==='swap'){
    for(const name of ['bank','noise'])el(name).onchange=()=>run('settings',m.tick);
    el('addresses').onchange=()=>{exchanged=true;run('read')};
    click('exchange',()=>{exchanged=!exchanged;run('read')});
    click('fresh',()=>{seed++;run('settings',m.tick)});
    for(const d of delays)click('d'+d,()=>run('seek',d));
  }else if(id==='freeze'){
    for(const name of ['radius','schedule','block'])el(name).onchange=()=>run('settings');
    el('showmask').onchange=()=>run('refresh');
    for(const d of cuts)click('f'+d,()=>run('seek',d));
  }else{
    for(const name of ['gap','source','layout'])el(name).onchange=()=>run('settings');
    el('path').onchange=()=>run('refresh');
    for(const name of maps)click(name,()=>{layer=name;run('refresh')});
  }
  if(!portable)set('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  await run('load');
}
