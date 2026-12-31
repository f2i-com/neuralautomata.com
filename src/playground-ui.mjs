import '../engine/weights.js';
import { memory, language } from '../engine/zipp.mjs';
import { texture } from '../texture/zipp.mjs';
import { runtime } from './runtime.mjs';

const $=id=>document.getElementById(id);
const write=(id,text)=>{$(id).textContent=text};
function fail(error){
  if(error.name==='AbortError')return;
  console.error(error);
  $('lab-error').hidden=false;
  write('lab-error','Could not run the model. '+error.message);
}
function saveButton(id,engine,data){
  const button=$(id+'-save');
  button.onclick=()=>{
    const record={experiment:id,version:1,backend:'ZIPP '+engine.backend,...data()};
    const file=new Blob([JSON.stringify(record,null,2)],{type:'application/json'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(file);
    link.download='neural-automata-'+id+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
  button.disabled=false;
}
const models={};
let active;
async function choose(){
  const tabs=Array.from(document.querySelectorAll('[data-tab]'),a=>a.dataset.tab);
  active=tabs.includes(location.hash.slice(1))?location.hash.slice(1):tabs[0];
  const id=active;
  document.querySelectorAll('[data-tab]').forEach(a=>{
    if(a.dataset.tab===id)a.setAttribute('aria-current','true');
    else a.removeAttribute('aria-current');
  });
  if(stopLanguage&&id!=='language')stopLanguage();
  document.querySelectorAll('[data-demo]').forEach(section=>section.hidden=section.dataset.demo!==id);
  $('lab-error').hidden=true;
  write('backend','Starting');
  // Each experiment owns a runtime so changing tabs cannot interrupt a graph.
  if(!models[id]){
    models[id]=runtime().then(async engine=>{
      await {memory:memoryUI,language:languageUI,texture:textureUI}[id](engine);
      return engine;
    });
  }
  const engine=await models[id];
  if(id===active)write('backend',engine.backend==='wasm'?'WebAssembly':'CPU · JS');
}
function heatmap(canvas,data,columns){
  const context=canvas.getContext('2d');
  const w=canvas.width/columns, peak=Math.max(.001,...data.map(Math.abs));
  context.clearRect(0,0,canvas.width,canvas.height);
  data.forEach((v,i)=>{
    const t=Math.min(1,Math.pow(Math.abs(v)/peak,.68));
    const end=v<0?[20,30,63]:[30,95,255];
    context.fillStyle='rgb('+end.map((c,j)=>Math.round([229,235,248][j]*(1-t)+c*t)).join(',')+')';
    context.fillRect(i%columns*w,Math.floor(i/columns)*w,w-2,w-2);
  });
}
async function memoryUI(engine){
  const m=await memory(engine);
  const bits=[...$('bits').children], cells=[...document.querySelectorAll('.matrix')];
  const selected=()=>m.records[+$('key').value];
  m.records.forEach(({key,cell},i)=>$('key').add(new Option('Key '+key+'   ·   Cell '+cell,i)));
  function setBit(i,s){
    bits[i].textContent=s;
    bits[i].setAttribute('aria-pressed',String(s==='1'));
  }
  function restoreInput(){[...selected().bits].forEach((s,i)=>setBit(i,s))}
  bits.forEach((b,i)=>b.onclick=()=>{
    setBit(i,b.textContent==='0'?'1':'0');
    write('mstatus','Select Write byte to store this value.');
  });
  async function render(){
    const {cell,key,bits}=selected(), origin=(cell+4)%8;
    const q=await m.query(key,origin,$('relay').checked);
    cells.forEach((el,i)=>{
      heatmap(el.querySelector('canvas'),m.matrix[i],16);
      el.classList.toggle('writer',i===cell);
      el.querySelector('small').textContent=i===cell?'Writer':i===origin?'Query':'';
    });
    saveButton('memory',engine,()=>({key,origin,relay:$('relay').checked,writer:cell,
      written:bits,recalled:q.answer,path:q.path,logits:q.logits,matrices:m.matrix,records:m.records}));
    write('target',bits);
    $('answer').replaceChildren(...[...q.answer].map((v,i)=>{
      const digit=document.createElement(v===bits[i]?'span':'mark');
      digit.textContent=v;
      return digit;
    }));
    const matches=[...bits].filter((v,i)=>q.answer[i]===v).length;
    write('match',matches===8?'Exact match':matches+' of 8 bits match');
    $('match').classList.toggle('miss',matches!==8);
    const cleared=m.matrix[cell].every(n=>n===0);
    const outcome='You stored '+parseInt(bits,2)+'. The model recalled '+parseInt(q.answer,2)+'. ';
    const cause=!$('relay').checked?'The request stayed in cell '+origin+' and missed the writer in cell '+cell+'.'
      :cleared?'Cell '+cell+' is empty. Write the number again to restore it.'
      :matches===8?'All eight digits came back. Try erasing cell '+cell+' or turning the relay off.'
      :'The request visited every cell. The highlighted digits differ from the stored value.';
    write('memory-result',outcome+cause);
    write('path',$('relay').checked?'Query path   '+[origin,...q.path].join(' → '):'Relay off. The query stays at cell '+origin+' for all eight reads.');
  }
  let queue=Promise.resolve();
  const operation=task=>()=>{queue=queue.then(async()=>{await task();await render()}).catch(fail)};
  $('key').onchange=operation(()=>{restoreInput();write('mstatus','')});
  $('write').onclick=operation(async()=>{
    const {key,cell}=selected();
    await m.write(key,bits.map(b=>b.textContent).join(''));
    write('mstatus','Stored a byte in cell '+cell+'.');
  });
  $('erase').onclick=operation(async()=>{
    const {cell}=selected();
    await m.erase(cell);
    write('mstatus','Cleared cell '+cell+'. Write a byte to restore it.');
  });
  $('relay').onchange=operation(()=>write('mstatus',''));
  $('memory-reset').onclick=operation(async()=>{
    await m.reset();$('key').value=0;$('relay').checked=true;restoreInput();write('mstatus','Original records restored.');
  });
  restoreInput();
  await render();
}
let stopLanguage;
async function languageUI(engine){
  const l=await language(engine);
  const temp=()=>+$('temp').value;
  let run=0,playing=false,initial='The ',temperatures=[];
  saveButton('language',engine,()=>({
    prompt:initial,seed:+$('seed').value,sampledTemperatures:temperatures,text:l.text,
    bytes:l.bytes,stages:l.stages,logits:l.logits,temperature:temp(),next:l.top(temp(),4)
  }));
  const probs=Array.from({length:4},()=>{
    const row=document.createElement('div');
    row.innerHTML='<span></span><i><b></b></i><span></span>';
    $('probabilities').append(row);
    return row;
  });
  function render(){
    write('temp-value',temp().toFixed(1));
    $('completion').firstElementChild.textContent=initial;
    $('completion').lastElementChild.textContent=l.text.slice(initial.length);
    $('completion').scrollTop=$('completion').scrollHeight;
    write('bytes',l.bytes.length+' / 384 bytes');
    heatmap($('stages'),l.stages.flatMap(stage=>Array.from(stage)),32);
    const options=l.top(temp(),4);
    const best=options[0],p=best.probability*100;
    const odds=p>99.95?'over 99.9%':p.toFixed(1)+'%';
    const choice=best.label.length===1?'“'+best.label+'”':best.label;
    write('language-result','The most likely next choice is '+choice+' at '+odds+'. The model can use the last '+Math.min(17,l.bytes.length)+' of '+l.bytes.length+' bytes.');
    write('contrast',temp()<1?'Try a wilder run':'Try a calmer run');
    $('contrast').disabled=playing;
    options.forEach(({label,probability:p},i)=>{
      const row=probs[i];
      row.firstElementChild.textContent=label;
      row.lastElementChild.textContent=p<.001?'<0.1%':(p*100).toFixed(1)+'%';
      row.querySelector('b').style.width=p*100+'%';
    });
    $('byte-step').disabled=playing||l.bytes.length===384;
    if(l.bytes.length===384)write('lstatus','Byte limit reached. Generate again to restart.');
  }
  function stop(){
    run++;playing=false;
    write('generate','Generate');
    $('contrast').disabled=$('generate').disabled;
    $('byte-step').disabled=l.bytes.length===384;
  }
  stopLanguage=stop;
  function valid(){
    const n=new TextEncoder().encode($('prompt').value).length;
    const message=!n||n>64?'Use a prompt of 1–64 UTF-8 bytes.':!Number.isInteger(+$('seed').value)||!$('seed').value||!$('seed').validity.valid?'Enter a seed from 1 to 999999.':'';
    write('lstatus',message);
    $('language-save').disabled=!!message;
    $('generate').disabled=!!message;
    $('contrast').disabled=!!message||playing;
    $('byte-step').disabled=!!message;
    return !message;
  }
  async function reset(){
    stop();
    if(!valid())return;
    initial=$('prompt').value;temperatures=[];
    await l.reset(initial,+$('seed').value);
    render();
  }
  $('prompt').oninput=$('seed').oninput=()=>{
    $('previous-run').hidden=true;
    reset().catch(fail);
  };
  $('temp').oninput=()=>{stop();render();valid();$('byte-step').disabled=!!$('generate').disabled||l.bytes.length===384};
  $('language-reset').onclick=()=>{
    $('previous-run').hidden=true;
    $('prompt').value='The ';$('seed').value=1;$('temp').value=.3;
    reset().catch(fail);
  };
  $('byte-step').onclick=async()=>{
    if(!valid()||l.bytes.length===384)return;
    try {await l.generate(1,temp());temperatures.push(temp());render()}catch(e){fail(e)}
  };
  async function generate(compare){
    if(playing){stop();return}
    if(!valid())return;
    $('previous-run').hidden=!compare||!temperatures.length;
    if(compare){
      const constant=temperatures.every(t=>t===temperatures[0]);
      write('previous-title','Previous run · '+(constant?'temperature '+temperatures[0]?.toFixed(1):'mixed temperatures'));
      write('previous-sample',l.text);
      $('temp').value=temp()<1?1.3:.3;
    }
    try {
      await reset();
      playing=true;
      $('contrast').disabled=true;
      const job=++run;
      write('generate','Stop');
      for(let i=0;i<112 && run===job;i++){
        await l.generate(1,temp());temperatures.push(temp());
        render();
        await new Promise(done=>setTimeout(done,22));
      }
      if(run===job)stop();
    }catch(e){stop();fail(e)}
  }
  $('generate').onclick=()=>generate(false);
  $('contrast').onclick=()=>generate(true);
  render();
}
async function textureUI(engine){
  const model=await texture(engine);
  const tiles=Array.from({length:3},(_,i)=>$('tile'+i));
  let x=48,y=48,fields,job=0;
  const wrap=v=>(v+96)%96;
  function draw(){
    if(!fields)return;
    const {before,after}=fields,margin=+$('margin').value;
    const m=model.measure(before,after,x,y,margin);
    saveButton('texture',engine,()=>({style:$('style').selectedOptions[0].text,
      seed:+$('noise').value,donorSeed:+$('noise').value+100000,full:$('full').checked,
      size:96,steps:32,patch:{x,y,width:16,margin},...m,
      before:Array.from(before),after:Array.from(after)}));
    tiles.forEach((canvas,t)=>{
      const ctx=canvas.getContext('2d');
      for(let i=0;i<before.length;i++){
        const strength=t===2?Math.min(1,Math.sqrt(Math.abs(before[i]-after[i])/2)):((t?after:before)[i]+1)/2;
        ctx.fillStyle='rgb('+[23,73,228].map((value,j)=>Math.round([241,246,255][j]*(1-strength)+value*strength)).join(',')+')';
        ctx.fillRect(i%96*5,Math.floor(i/96)*5,5,5);
      }
      if(t===1)return;
      const r=8+(t===2?margin:0);
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
        const box=[5*(x-r+a*96),5*(y-r+b*96),10*r,10*r];
        ctx.lineWidth=7;ctx.strokeStyle='white';ctx.strokeRect(...box);
        ctx.lineWidth=4;ctx.strokeStyle=t===0?'#da3b18':'#172451';ctx.strokeRect(...box);
      }
    });
    write('fraction',m.fraction===null?'No change':(m.fraction*100).toFixed(5)+'%');
    write('peak',m.peak.toFixed(5));
    const share=m.fraction*100;
    const portion=share>99.95?'Over 99.9%':share<.05?'Under 0.1%':share.toFixed(1)+'%';
    const area=(16+2*margin)**2;
    const areaPct=(100*area/(96*96)).toFixed(1);
    const full=$('full').checked;
    const message=m.fraction===null?'The two pictures match exactly.':
      portion+' of the change falls inside the dark outline, which covers '+areaPct+'% of the picture. '+
      (full?'The whole starting pattern changed. Turn off Replace all noise to edit one patch.':
        m.peak===0?'Every cell outside stayed the same.':
        'The biggest change outside was '+(m.peak<.001?'under 0.001':m.peak.toFixed(3))+' out of a possible 2.');
    write('texture-result',message);
    write('brush','Patch centre ('+x+', '+y+')  ·  '+($('full').checked?'Full redraw':'Local edit')+'  ·  Seed '+$('noise').value);
  }
  async function update(){
    const id=++job;
    const seed=+$('noise').value;
    fields=null;
    write('texture-result','');
    $('texture-save').disabled=true;
    if(!Number.isInteger(seed)||seed<1||seed>999999){
      write('tstatus','Use a seed from 1 to 999999.');
      write('fraction','—');write('peak','—');write('brush','');
      for(const canvas of tiles)canvas.getContext('2d').clearRect(0,0,480,480);
      return;
    }
    write('fraction','…');write('peak','…');write('brush','Running 32 steps…');
    try{
      const result=await model.run({style:+$('style').value,seed,x,y,full:$('full').checked},
        p=>{if(id===job)write('tstatus',Math.round(100*p)+'%')});
      if(id!==job)return;
      fields=result;draw();write('tstatus','32 steps');
    }catch(e){fail(e)}
  }
  for(const id of ['style','full'])$(id).onchange=update;
  $('noise').oninput=update;
  $('margin').onchange=draw;
  $('corner').onclick=$('texture-reset').onclick=e=>{
    const corner=e.currentTarget.id==='corner';
    $('style').value=corner?2:0;
    $('noise').value=corner?49226:49196;
    $('margin').value=8;$('full').checked=false;
    x=y=corner?0:48;update();
  };
  tiles[0].onclick=e=>{
    const b=tiles[0].getBoundingClientRect();
    x=wrap(Math.round((e.clientX-b.left)/b.width*96));
    y=wrap(Math.round((e.clientY-b.top)/b.height*96));
    update();
  };
  tiles[0].onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();
    x=wrap(x+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0));
    y=wrap(y+(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0));
    update();
  };
  update();
}
addEventListener('hashchange',()=>choose().catch(fail));
choose().catch(fail);
