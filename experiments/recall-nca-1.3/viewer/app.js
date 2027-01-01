(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const model = window.Recall13;
  if (!model || !model.infer) {
    $('loading').textContent = 'The model could not load. Open the standalone Recall NCA 1.3 file.';
    return;
  }
  const {names, colours} = model;
  const paint = ['#db3f45','#205cff','#008b68','#c18700'];
  const icon = path => '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="'+path+'"/></svg>';
  const close = icon('M4 4l12 12M16 4 4 16');
  const html = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (text!==undefined) el.textContent=text;
    return el;
  };
  function choice(select,values,key){
    select.replaceChildren(...values.map(i=>new Option(key[i],String(i))));
  }
  function showColour(container,j,check){
    const dot=html('i','dot');
    dot.style.backgroundColor=paint[j];
    container.replaceChildren(dot,document.createTextNode(colours[j]));
    if (typeof check==='boolean'){
      const mark=html('span',check?'right':'wrong',check?'✓':'×');
      mark.setAttribute('aria-label', check?'correct':'incorrect');
      container.append(mark);
    }
  }
  const top = p => p.indexOf(Math.max(...p));
  const latest = (seq,q) => seq.findLastIndex(row=>row[0]===q);
  const expected = (seq,q) => seq[latest(seq,q)][1];
  const enumerated = a=>Array.from(a.keys());
  const people=()=>Array.from(new Set(facts.map(row=>row[0])));
  const cases = {
    first:[[0,0],[1,1],[2,3],[0,2]],
    three:[[2,1],[3,3],[4,0]],
    repeat:[[0,3],[1,2],[2,1],[0,2],[3,2],[0,1],[1,3],[0,0]],
    new:Array.from({length:10},(_,i)=>[i+6,(i*3+1)%4]),
    full:Array.from({length:16},(_,i)=>[i,(i*3+2)%4]),
    long:Array.from({length:48},(_,i)=>[(i*5)%16,(i+Math.floor(i/16))%4])
  };
  let facts=[],query=0,gap=0,mode='normal',frames=[],tick=0,watch=null,timer=0,active=-1;
  const grid={fast:[],slow:[]}, bars=[];
  const cache = new Map();
  function run(seq,q){
    const key=seq.length+'-'+q;
    if (!cache.has(key)) cache.set(key,model.infer(seq,q,gap,mode,$('model').value).frames);
    return cache.get(key);
  }
  function before(q){
    const end=latest(facts,q);
    const prior=facts.slice(0,end);
    if (latest(prior,q)<0) return null;
    return {prediction:top(run(prior,q).at(-1).prob),value:expected(prior,q),end};
  }
  function buildFacts(position){
    const list=$('facts');
    const start=list.scrollTop;
    list.replaceChildren();
    active=-1;
    facts.forEach(([name,colour],i)=>{
      const row=document.createElement('li');
      const step=html('button','num',String(i+1).padStart(2,'0'));
      step.title='Jump to fact '+(i+1);
      step.setAttribute('aria-label',step.title);
      step.onclick=()=>{stop();seek(3*i+2);};
      row.append(step);
      function addSelect(values,val,field){
        const box=html('label',field?'choice colour':'choice');
        const select=document.createElement('select');
        select.setAttribute('aria-label',(field?'Colour':'Person')+' in fact '+(i+1));
        choice(select,enumerated(values),values);
        select.value=String(val);
        if (field){
          const dot=html('i','dot');
          dot.style.backgroundColor=paint[val];
          box.append(dot);
        }
        select.onchange=()=>{
          facts[i][field]=+select.value;
          if (field) box.firstChild.style.backgroundColor=paint[+select.value];
          $('preset').value='custom';
          if (!people().includes(query)) query=facts[i][0];
          update();
        };
        box.append(select);
        row.append(box);
      }
      addSelect(names,name,0);
      row.append(html('span','likes','likes'));
      addSelect(colours,colour,1);
      const remove=html('button','link remove');
      remove.innerHTML=close;
      remove.setAttribute('aria-label','Remove fact '+(i+1));
      remove.title='Remove fact';
      remove.disabled=facts.length===1;
      remove.onclick=()=>{
        facts.splice(i,1);
        $('preset').value='custom';
        if (!people().includes(query)) query=facts[0][0];
        buildFacts('keep');
        update();
        list.children[Math.min(i,facts.length-1)].querySelector('select').focus({preventScroll:true});
      };
      row.append(remove);
      list.append(row);
    });
    $('add').disabled=facts.length>=48;
    list.scrollTop=position==='end'?list.scrollHeight:position==='keep'?start:0;
  }
  function loadExample(){
    facts=cases[$('preset').value].map(row=>row.slice());
    query=facts[0][0];
    $('mode').value='normal';
    $('gap').min=0;
    $('gap').value=0;
    buildFacts('start');
    update();
  }
  $('preset').onchange=loadExample;
  $('add').onclick=()=>{
    if (facts.length>=48) return;
    facts.push([query,(expected(facts,query)+1)%4]);
    $('preset').value='custom';
    buildFacts('end');
    update();
    $('facts').lastChild.querySelector('select').focus({preventScroll:true});
  };
  $('query').onchange=()=>{query=+$('query').value; update(false,true);};
  $('mode').onchange=()=>update();
  $('model').onchange=()=>update(true,true);
  $('gap').oninput=()=>update();

  function update(invalidate=true,preserve=false){
    stop();
    if (invalidate) cache.clear();
    const persons=people();
    choice($('query'),persons,names);
    $('query').value=String(query);
    mode=$('mode').value;
    const reset=mode==='clear'||mode==='erase';
    $('gap').min=reset?6:0;
    gap=+$('gap').value;
    $('delay').textContent=gap+(gap===1?' tick':' ticks');
    $('stats').textContent=persons.length+(persons.length===1?' person':' people')+' · '+facts.length+'/48';
    frames=run(facts,query);
    const value=expected(facts,query);
    const prior=before(query);
    const changed=prior&&prior.value!==value;
    const last=latest(facts,query)+1;
    $('changeTitle').textContent=changed?'Correction for '+names[query]:prior?'Repeated fact for '+names[query]:'One fact for '+names[query];
    $('changeNote').textContent=changed?'Fact '+last+' replaced '+colours[prior.value]+' with '+colours[value]+'.':
      prior?'Fact '+last+' confirmed '+colours[value]+'.':'Add another fact for '+names[query]+' to try a correction.';
    const answers=$('comparison');
    answers.replaceChildren();
    function pair(label,j,correct){
      const block=html('div','pair');
      const v=html('strong','pill');
      if (j===null) v.textContent='—';
      else showColour(v,j,correct);
      block.append(html('span','',label),v);
      return block;
    }
    const final=top(frames.at(-1).prob);
    if (prior){
      answers.append(pair('Before',prior.prediction,prior.prediction===prior.value));
      const arrow=html('span','arrow','→');
      arrow.setAttribute('aria-hidden','true');
      answers.append(arrow);
    }
    answers.append(pair('Now',final,final===value));
    $('changeTitle').title='Model answers on the earlier and current sequences';
    showColour($('expected'),value);
    $('tip').textContent=({
      normal:'Select a fact number to trace it through the grid. The model answers at the final tick.',
      cut:'The reader receives no words. All four colours tie at 25%. Red wins ties because it comes first.',
      clear:'Processing and travelling signals are cleared before the question. Memory remains. The minimum wait is six ticks.',
      erase:'Every state is erased before the question, including memory. The minimum wait is six ticks.'
    })[mode];
    const segments=$('segments');
    segments.replaceChildren();
    function segment(n,colour){
      const item=html('i','');
      item.style.flexGrow=n;
      item.style.backgroundColor=colour;
      segments.append(item);
    }
    for (const row of facts) segment(3,paint[row[1]]);
    if (gap) segment(gap,'#cbd4e3');
    segment(2,'#101523');
    segment(7,'#aebff8');
    $('tick').max=frames.length;
    seek(preserve?tick:frames.length-1);
  }

  for (const key of ['fast','slow']){
    for (let i=0;i<16;i++){
      const cell=html('button','cell');
      cell.onclick=()=>{watch=watch===i?null:i;inspect();};
      grid[key].push(cell);
      $(key).append(cell);
    }
  }
  colours.forEach((name,j)=>{
    const bar=html('div','prob');
    const dot=html('i','dot');
    const track=html('span','meter');
    const fill=html('span','fill');
    fill.style.backgroundColor=dot.style.backgroundColor=paint[j];
    const p=document.createElement('output');
    track.append(fill);
    bar.append(dot,html('b','',name),track,p);
    $('bars').append(bar);
    bars.push({fill,p});
  });
  function inspect(){
    for (const key of ['fast','slow']) grid[key].forEach((cell,i)=>cell.setAttribute('aria-pressed',String(i===watch)));
    if (watch===null){
      $('inspection').textContent='Select a cell to inspect processing and memory.';
      return;
    }
    const id=watch===0?'Input':watch===15?'Reader':'Cell '+(Math.floor(watch/4)+1)+', '+(watch%4+1);
    const f=frames[tick];
    $('inspection').textContent=id+'  ·  Processing '+f.fast[watch].toFixed(4)+'  ·  Memory '+f.slow[watch].toFixed(4);
  }
  function seek(t){
    tick=Math.max(0,Math.min(t,frames.length-1));
    const final=tick===frames.length-1;
    const f=frames[tick];
    const count=3*facts.length;
    let label='';
    let idx=-1;
    if (tick<count){
      idx=Math.floor(tick/3);
      const [a,c]=facts[idx];
      label='Fact '+(idx+1)+' · '+[names[a],'likes',colours[c]][tick%3];
    }else if (tick<count+gap){
      label='Waiting · '+(tick-count+1)+' of '+gap;
    }else if (tick<count+gap+2){
      label='Question · '+[names[query],'likes'][tick-count-gap];
    }else label=final?'Final answer':'Reading · '+(tick-count-gap-1)+' of 7';
    $('word').textContent=label;
    $('clock').textContent='Tick '+(tick+1)+'/'+frames.length;
    $('tick').value=tick+1;
    $('tick').setAttribute('aria-valuetext',label+' · '+$('clock').textContent);
    if (active!==idx){
      if (active>=0) $('facts').children[active].classList.remove('current');
      active=idx;
      if (idx>=0){
        const list=$('facts'),row=list.children[idx];
        row.classList.add('current');
        const a=row.getBoundingClientRect(),b=list.getBoundingClientRect();
        if (a.bottom>b.bottom) list.scrollTop+=a.bottom-b.bottom;
        if (a.top<b.top) list.scrollTop-=b.top-a.top;
      }
    }
    for (const key of ['fast','slow']){
      const dark=key==='fast'?[17,67,222]:[0,120,105];
      const light=key==='fast'?[237,242,255]:[232,247,243];
      grid[key].forEach((cell,i)=>{
        const v=f[key][i];
        const rgb=dark.map((k,j)=>Math.round(light[j]+(k-light[j])*Math.min(1,Math.max(0,v))));
        cell.style.backgroundColor='rgb('+rgb.join(',')+')';
        cell.style.color=v>.58?'white':key==='fast'?'#163370':'#006354';
        cell.title=(key==='fast'?'Processing':'Memory')+' · row '+(Math.floor(i/4)+1)+', column '+(i%4+1)+' · '+v.toFixed(5);
        cell.setAttribute('aria-label',cell.title);
      });
    }
    const pred=top(f.prob);
    $('predTitle').textContent=final?'Model answer':'Estimate';
    showColour($('answer'),pred,final?pred===expected(facts,query):undefined);
    bars.forEach(({fill,p},j)=>{
      const u=100*f.prob[j];
      fill.style.width=u+'%';
      p.textContent=(u>0&&u<.05?'<0.1':u<100&&u>99.95?'>99.9':u.toFixed(1))+'%';
      p.title=u.toFixed(6)+'%';
    });
    $('prev').disabled=tick===0;
    $('next').disabled=$('last').disabled=final;
    if (final) stop();
    else playLabel();
    inspect();
  }

  function playLabel(){
    $('play').innerHTML=timer?icon('M4 3h4v14H4zm8 0h4v14h-4z')+'Pause':
      icon('M5 3.5l11 6.5-11 6.5Z')+(tick===frames.length-1?'Replay':'Play');
  }
  function stop(){clearInterval(timer);timer=0;playLabel();}
  function start(){
    if (tick===frames.length-1) seek(0);
    timer=setInterval(()=>seek(tick+1),+$('speed').value);playLabel();
  }
  $('play').onclick=()=>timer?stop():start();
  $('speed').onchange=()=>{if(timer){stop();start();}};
  $('tick').oninput=e=>{stop();seek(+e.target.value-1);};
  $('prev').onclick=()=>{stop();seek(tick-1);};
  $('next').onclick=()=>{stop();seek(tick+1);};
  $('last').onclick=()=>{stop();seek(frames.length-1);};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});

  for (const el of document.querySelectorAll('button.close')){
    el.innerHTML=close; el.onclick=()=>el.closest('dialog').close();
  }
  $('help').onclick=()=>{stop();$('guide').showModal();};
  $('cancel').onclick=()=>$('editor').close();
  $('vocab').textContent=names.join(', ')+'. Colours are '+colours.join(', ')+'.';
  $('edit').onclick=()=>{
    stop();
    $('text').value=facts.map(([n,c])=>names[n]+' likes '+colours[c]+'.').join('\n');
    $('error').textContent='';
    $('editor').showModal();
    $('text').focus();
  };
  $('compose').onsubmit=e=>{
    e.preventDefault();
    const raw=$('text').value.split(/[.\n]+/).map(x=>x.trim()).filter(Boolean);
    if (!raw.length||raw.length>48){$('error').textContent='Enter between 1 and 48 facts.';return;}
    const rows=[];
    for (const s of raw){
      const words=s.toLowerCase().split(/\s+/);
      const n=names.findIndex(name=>name.toLowerCase()===words[0]);
      const c=colours.indexOf(words[2]);
      if (words.length!==3||words[1]!=='likes'||n<0||c<0){
        $('error').textContent='Check fact '+(rows.length+1)+'. Use a supported name and colour, as in “Will likes red.”';
        return;
      }
      rows.push([n,c]);
    }
    facts=rows;
    if (!people().includes(query)) query=facts[0][0];
    $('preset').value='custom';
    $('editor').close();
    buildFacts('start');update();
  };
  $('everyone').onclick=()=>{
    stop();
    const list=people();
    $('results').replaceChildren();
    let right=0;
    for (const q of list){
      const row=document.createElement('tr');
      const who=html('button','link',names[q]);
      who.onclick=()=>{
        $('review').close();
        query=q;update(false);$('query').focus();
      };
      const person=document.createElement('td');
      person.append(who); row.append(person);
      const prior=before(q);
      const now=top(run(facts,q).at(-1).prob);
      const truth=expected(facts,q);
      if (now===truth) right++;
      for (const [j,ok] of [[prior?.prediction,prior?.prediction===prior?.value],[now,now===truth],[truth,undefined]]){
        const cell=document.createElement('td'),pill=html('span','pill');
        if (j===undefined) pill.textContent='—';
        else showColour(pill,j,ok);
        cell.append(pill);row.append(cell);
      }
      $('results').append(row);
    }
    $('score').textContent=right+' of '+list.length+' final '+(list.length===1?'answer was':'answers were')+' correct.';
    $('tieNotice').hidden=mode!=='cut';
    $('review').showModal();
  };
  $('lab').hidden=false;
  $('loading').hidden=true;
  loadExample();
})();
