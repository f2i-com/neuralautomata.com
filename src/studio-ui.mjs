// Shared playback for the three series. No page or network APIs are
// needed in a SoftN container. Links describe only the chosen controls.
export async function mount(study,runtime){
  const $=id=>document.getElementById(id);
  const write=(key,value)=>{$(key).textContent=String(value)};
  const model=await study.create(runtime);
  const canvas=$('plot'),ctx=canvas.getContext('2d');
  const field=name=>$('set-'+name);
  const limit=study.jumps.at(-1);
  const params=runtime?new URLSearchParams(location.search):null;
  function readSettings(){
    const opts={};
    for(const [key] of study.controls)opts[key]=field(key).value;
    return opts;
  }
  const share=runtime&&$('share-run');
  let playing=false,busy=false,target=study.initial,timer,revision=0,applied=-1,frame,example;
  if(params){
    for(const [key,,list] of study.controls){
      const v=params.get(key);
      if(v!==null&&list.some(([x])=>String(x)===v))field(key).value=v;
    }
    if(params.has('step')&&/^\d{1,5}$/.test(params.get('step')))target=Math.min(limit,Number(params.get('step')));
    write('processor',runtime.backend==='wasm'?'· WebAssembly':'· JavaScript');
  }
  const replay=()=>model.tick===limit||(!playing&&model.tick===study.initial&&study.initial>0);
  function draw(){
    const {pixels:[width,height,pixels],left,right,legend,values,finding}=study.view(model);
    if(!frame||width!==canvas.width||height!==canvas.height){
      canvas.width=width;canvas.height=height;
      frame=ctx.createImageData(width,height);
    }
    frame.data.set(pixels);
    ctx.putImageData(frame,0,0);
    write('left',left);write('right',right);write('legend',legend);
    for(let i=0;i<3;i++){
      write('value'+i,values[i][0]);write('note'+i,values[i][1]);
    }
    write('finding',finding);
    write('counter','Step '+model.tick);
    example=study.example(readSettings(),model.tick);
    write('example',example[0]);
    for(const n of study.jumps)$('t'+n).setAttribute('aria-pressed',String(n===model.tick));
    write('play',playing?'Pause':replay()?'Replay':'Run');
    $('step').disabled=model.tick>=limit;
    $('startup').hidden=true;
    $('trial').setAttribute('data-ready','yes');
    $('trial').setAttribute('aria-busy','false');
    if(share){
      share.disabled=false;
      share.textContent='Share this run';
      $('share-url').hidden=true;
    }
  }
  async function seek(n,play=false){
    clearTimeout(timer);
    playing=play;
    target=Math.max(0,Math.min(n,limit));
    if(busy)return;
    busy=true;
    $('trial').setAttribute('aria-busy','true');
    if(share)share.disabled=true;
    try{
      // If the input changes during a graph call, finish that call and
      // restart at the latest requested settings without racing two runs.
      while(true){
        if(applied!==revision||model.tick>target){
          applied=revision;
          await model.reset(readSettings());
          if(applied!==revision)continue;
        }
        if(model.tick===target)break;
        const before=model.tick;
        await model.step();
        if(before>=model.tick)throw Error('Study did not advance');
        if(model.tick%12===0&&model.tick<target)await new Promise(resolve=>setTimeout(resolve,0));
      }
      if(model.tick>=limit)playing=false;
      draw();
      if(playing)timer=setTimeout(()=>seek(target+1,true),study.interval||Math.max(90,Math.min(350,5000/limit)));
    }catch(error){
      playing=false;applied=-1;
      $('startup').hidden=false;
      write('startup','Unable to display this run. Try Reset.');
      $('trial').setAttribute('aria-busy','false');
      console.error(error);
    }finally{busy=false}
  }
  for(const [name] of study.controls)field(name).onchange=()=>{revision++;seek(target)};
  for(const n of study.jumps)$('t'+n).onclick=()=>seek(n);
  $('example').onclick=()=>{
    if(!example)return;
    for(const [name,v] of Object.entries(example[1]))field(name).value=String(v);
    revision++;seek(example[2]);
  };
  $('step').onclick=()=>seek(target+1);
  $('play').onclick=()=>seek(!playing&&replay()?0:target,!playing);
  $('reset').onclick=()=>seek(0);
  if(share)share.onclick=async()=>{
    await seek(model.tick);
    const query=new URLSearchParams(readSettings());
    query.set('step',String(model.tick));
    const link=new URL(location.pathname,location.href);
    link.search=query.toString();
    const box=$('share-url');
    box.value=link.href;box.hidden=false;box.select();
    try{
      await navigator.clipboard.writeText(link.href);
      share.textContent='Link copied';
    }catch{
      share.textContent='Select link';box.focus();box.select();
    }
  };
  await seek(target);
}
