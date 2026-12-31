import '../engine/weights.js';
import '../engine/inference.js';

// SoftN runs the portable CPU inference code. All controls and output rows
// already exist in the guest page. Only text, button state and pixels change.
export function mount(){
  const byId=id=>document.getElementById(id);
  const prompt=byId('prompt'),seed=byId('seed'),temperature=byId('temp');
  const generate=byId('generate'),step=byId('byte-step'),contrast=byId('contrast');
  const previous=byId('previous-run'),completion=byId('completion'),error=byId('lab-error');
  const rows=Array.from({length:4},(_,i)=>[byId('label'+i),byId('bar'+i),byId('chance'+i)]);
  const ctx=byId('stages').getContext('2d');
  const text=(id,value)=>{byId(id).textContent=value};
  const temp=()=>Number(temperature.value);
  const encoder=new TextEncoder();
  const model=globalThis.NAEngine.language();
  let initial='',sampled=[],timer,remaining=0;

  function heatmap(){
    const values=model.stages.flat();
    const peak=Math.max(.001,...values.map(Math.abs));
    ctx.clearRect(0,0,640,160);
    values.forEach((v,i)=>{
      const t=Math.pow(Math.abs(v)/peak,.68);
      const end=v<0?[20,30,63]:[30,95,255];
      ctx.fillStyle='rgb('+end.map((c,j)=>Math.round([229,235,248][j]*(1-t)+c*t)).join(',')+')';
      ctx.fillRect(i%32*20,Math.floor(i/32)*20,18,18);
    });
  }
  function controls(){
    const size=encoder.encode(prompt.value).length,n=Number(seed.value);
    const message=!size||size>64?'Use a prompt of 1–64 UTF-8 bytes.':
      !Number.isInteger(n)||n<1||n>999999?'Enter a seed from 1 to 999999.':'';
    const limit=model.bytes.length===384;
    generate.disabled=!!message;
    contrast.disabled=!!message||!!remaining;
    step.disabled=contrast.disabled||limit;
    generate.textContent=remaining?'Stop':'Generate';
    contrast.textContent=temp()<1?'Try a wilder run':'Try a calmer run';
    text('lstatus',message||(limit?'Byte limit reached. Generate again to restart.':''));
    return !message;
  }
  function probabilities(){
    const options=model.top(temp(),4);
    const best=options[0],p=best.probability*100,n=model.bytes.length;
    const odds=p>99.95?'over 99.9%':p.toFixed(1)+'%';
    const choice=best.label.length===1?'“'+best.label+'”':best.label;
    text('temp-value',temp().toFixed(1));
    text('language-result','The most likely next choice is '+choice+' at '+odds+
      '. The model can use the last '+Math.min(17,n)+' of '+n+' bytes.');
    options.forEach(({label,probability},i)=>{
      const [name,bar,chance]=rows[i];
      name.textContent=label;
      if(bar.style)bar.style.width=probability*100+'%';
      chance.textContent=probability<.001?'<0.1%':(probability*100).toFixed(1)+'%';
    });
  }
  function draw(){
    text('extra-text',model.text.slice(initial.length));
    if('scrollTop' in completion)completion.scrollTop=1e9;
    text('bytes',model.bytes.length+' / 384 bytes');
    heatmap();
    probabilities();
  }
  function stop(){
    clearTimeout(timer);
    remaining=0;
    controls();
  }
  function safe(fn){
    return ()=>{
      try{fn()}catch(e){
        stop();
        error.hidden=false;
        error.textContent='Could not run the model. '+e.message;
      }
    };
  }
  function reset(){
    error.hidden=true;
    initial=prompt.value;
    model.reset(initial,Number(seed.value));
    sampled=[];
    text('initial-text',initial);
  }
  const restart=safe(()=>{
    previous.hidden=true;
    stop();
    if(generate.disabled)return;
    reset();
    controls();
    draw();
  });
  function advance(count){
    const t=temp();
    model.generate(count,t);
    sampled.push(t);
    draw();
  }
  // Send the guest one heatmap per four bytes while generating a passage.
  // A manual step always advances and displays exactly one byte.
  const tick=safe(()=>{
    if(!remaining)return;
    const count=Math.min(4,remaining);
    advance(count);
    remaining-=count;
    if(remaining)timer=setTimeout(tick,75);
    else controls();
  });
  function start(compare){
    if(remaining){stop();return}
    if(!controls())return;
    previous.hidden=!compare||!sampled.length;
    if(compare){
      if(sampled.length){
        const same=sampled.every(t=>t===sampled[0]);
        text('previous-title','Previous run · '+(same?'temperature '+sampled[0].toFixed(1):'mixed temperatures'));
        text('previous-sample',model.text);
      }
      temperature.value=temp()<1?'1.3':'0.3';
    }
    reset();
    remaining=112;
    controls();
    tick();
  }
  prompt.oninput=seed.oninput=restart;
  temperature.oninput=safe(()=>{stop();probabilities()});
  byId('language-reset').onclick=()=>{
    prompt.value='The ';seed.value='1';temperature.value='0.3';
    restart();
  };
  step.onclick=safe(()=>{
    if(remaining||!controls()||step.disabled)return;
    advance(1);
    if(model.bytes.length===384)controls();
  });
  generate.onclick=safe(()=>start(false));
  contrast.onclick=safe(()=>start(true));
  restart();
}
