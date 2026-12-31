// Compare two frames locally. Leave the original lab controls and canvases intact.
(()=>{
  const $=s=>document.querySelector(s);
  const trial=$('#trial'),lab=trial||$('.bench');
  if(!lab)return;
  const text=selector=>$(selector)?.textContent.trim().replace(/\s+/g,' ')||'';
  const section=document.createElement('section');
  section.className='compare';
  section.setAttribute('aria-label','Compare results');
  const panel=name=>'<figure><figcaption><strong>'+name+'</strong><span></span></figcaption><canvas aria-hidden="true"></canvas><p></p><small></small></figure>';
  section.innerHTML='<div class="compare-tools"><button id="keep" disabled aria-expanded="false" aria-controls="frames">Keep result</button>'+
    '<span id="hint">Keep this frame to compare it with your next change.</span>'+
    '<button id="save-frames" hidden>Save PNG</button><button id="discard" hidden>Clear</button></div>'+
    '<div id="frames" hidden>'+panel('Kept')+panel('Current')+'</div>';
  lab.after(section);
  const keep=$('#keep'),hint=$('#hint'),clear=$('#discard'),save=$('#save-frames'),frames=$('#frames');
  const [a,b]=frames.children;
  const inputs=lab.querySelectorAll('.config select,.config input,.instruments select,.instruments input');
  function choices(){
    if(lab.classList.contains('trial-recall'))return [text('#model-name'),text('#question'),text('#right'),text('#note0')].join(' · ');
    const options=[];
    for(const e of inputs){
      if(e.disabled||e.closest('[hidden]')||(!trial&&e.id==='radius'))continue;
      const label=e.labels?.[0];
      const title=Array.from(label?.childNodes||[]).filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join('');
      const value=e.tagName==='SELECT'?e.selectedOptions[0]?.text:e.type==='checkbox'?(e.checked?'on':'off'):
        label?.querySelector('output')?.textContent||e.value;
      options.push((title?title+' ':'')+value);
    }
    for(const c of lab.querySelectorAll('.choice [aria-pressed=true],.pick [aria-pressed=true]')){
      if(c.closest('[hidden]')||/^\d+$/.test(c.textContent)&&!c.id.startsWith('need'))continue;
      options.push(c.id.startsWith('need')?c.textContent+' neighbours':c.textContent);
    }
    if(lab.classList.contains('trial-ink'))options.unshift(text('#legend').split('/')[0].trim());
    if(lab.classList.contains('trial-swap'))options.unshift(text('#right'));
    if(lab.classList.contains('trial-influence'))options.unshift(text('#left'));
    if(lab.classList.contains('trial-vote')&&text('#note0').startsWith('Set '))options.push(text('#note0'));
    return options.join(' · ');
  }
  function snapshot(panel){
    const plots=trial?[$('#plot')]:$('#twin').hidden?[$('#board')]:[$('#board'),$('#twin')];
    const canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d');
    const gap=plots.length>1?2:0;
    const width=plots[0].width,height=plots[0].height;
    canvas.width=width*plots.length+gap;
    canvas.height=height;
    plots.forEach((plot,i)=>ctx.drawImage(plot,i*(width+gap),0));
    panel.querySelector('span').textContent=text(trial?'#counter':'#ticks');
    panel.querySelector('p').textContent=trial?[0,1,2].map((n)=>text('.results>div:nth-child('+(n+1)+') span')+' '+text('#value'+n)).join(' · '):
      text('#left-meter')+' · '+text('#right-meter');
    panel.querySelector('small').textContent=choices();
  }
  function discard(){
    frames.hidden=clear.hidden=save.hidden=true;
    keep.textContent='Keep result';
    keep.setAttribute('aria-expanded','false');
    hint.textContent='Keep this frame to compare it with your next change.';
    for(const frame of frames.querySelectorAll('canvas'))frame.width=0;
  }
  keep.onclick=()=>{
    snapshot(a);snapshot(b);
    frames.hidden=clear.hidden=save.hidden=false;
    keep.textContent='Replace kept result';
    keep.setAttribute('aria-expanded','true');
    hint.textContent='Change a setting or advance a step to see the difference.';
  };
  clear.onclick=()=>{discard();keep.focus()};
  window.addEventListener('hashchange',discard);
  // Each experiment writes its measurements at the end of a draw. Observe
  // those changes so even an animated board can be compared without polling.
  function sync(){
    keep.disabled=trial?trial.dataset.ready!=='yes'||trial.getAttribute('aria-busy')==='true':
      lab.classList.contains('loading')||!text('#ticks');
    if(!frames.hidden&&!keep.disabled)snapshot(b);
  }
  const observer=new MutationObserver(sync);
  observer.observe(lab,{childList:true,subtree:true,attributes:true,attributeFilter:['data-ready','aria-busy','class']});
  sync();

  save.onclick=()=>{
    const output=document.createElement('canvas'),ctx=output.getContext('2d');
    const title=text('.current-name');
    const columns=[a,b].map(panel=>{
      const lines=[];
      ctx.font='24px Arial';
      for(const node of panel.querySelectorAll('p,small')){
        let line='';
        for(const word of node.textContent.split(' ')){
          if(ctx.measureText(line+' '+word).width>742){lines.push(line);line=''}
          line=(line+' '+word).trim();
        }
        if(line)lines.push(line);
      }
      return {lines,image:panel.querySelector('canvas'),label:panel.querySelector('strong').textContent+' · '+panel.querySelector('span').textContent};
    });
    output.width=1600;output.height=620+34*Math.max(...columns.map(c=>c.lines.length));
    ctx.fillStyle='#050c24';ctx.fillRect(0,0,output.width,output.height);
    ctx.imageSmoothingEnabled=false;
    ctx.font='bold 36px Arial';ctx.fillStyle='white';ctx.fillText(title,38,56);
    ctx.font='24px Arial';ctx.fillStyle='#b8c7ee';ctx.fillText('neuralautomata.com',1335,53);
    columns.forEach(({image,lines,label},i)=>{
      const x=38+792*i,scale=Math.min(734/image.width,416/image.height);
      const w=Math.round(image.width*scale),h=Math.round(image.height*scale);
      ctx.font='bold 27px Arial';ctx.fillStyle='#70efdb';ctx.fillText(label,x,116);
      ctx.drawImage(image,Math.round(x+367-w/2),Math.round(348-h/2),w,h);
      ctx.font='24px Arial';ctx.fillStyle='#e1edff';
      lines.forEach((line,j)=>ctx.fillText(line,x,600+34*j));
    });
    output.toBlob(blob=>{
      if(!blob)return;
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download=title.toLowerCase().replaceAll(' ','-')+'-comparison.png';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    });
  };
})();
