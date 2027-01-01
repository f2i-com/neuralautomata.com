(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const model=window.Recall14;
  if(!model||!model.infer){
    $('loading').textContent='The model could not load. Open the standalone Recall NCA 1.4 file.';
    return;
  }
  const {names,relations,values}=model;
  const max=96;
  const icon=path=>'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="'+path+'"/></svg>';
  const edit=icon('M4 11l9-9 4 4-9 9-5 1zM11 4l4 4M2 19h16');
  const close=icon('M4 4l12 12M16 4 4 16');
  const el=(tag,cls,text)=>{
    const a=document.createElement(tag);
    a.className=cls;
    if(text!==undefined)a.textContent=text;
    return a;
  };
  const putOptions=(id,list,offset=0)=>$(id).replaceChildren(...list.map((text,i)=>new Option(text,String(i+offset))));
  for(const id of ['person','subject'])putOptions(id,names);
  for(const id of ['relation','verb'])putOptions(id,relations);
  const acts=Array.from($('act').options,x=>x.textContent);
  const category=['a','b','a','b','noise','noise','noise','noise'];
  const shades=['#2755ce','#008174','#2755ce','#008174','#adbbd2','#adbbd2','#adbbd2','#adbbd2'];
  const top=p=>p.indexOf(Math.max(...p));
  const validValue=act=>![2,3,5].includes(act);
  const qText=(s,r)=>(r?'Who':'Which colour')+' does '+names[s]+' '+relations[r].slice(0,-1)+'?';
  function line([a,s,r,v]){
    const phrase=names[s]+' '+relations[r]+' '+values[v];
    if(a===2||a===3)return (r?'Who ':'The colour ')+names[s]+' '+relations[r];
    if(a===5)return qText(s,r);
    if(a===7)return names[s]+' mentioned '+['liking','trusting','helping','following'][r]+' '+values[v];
    return phrase;
  }
  function evidence(s,r){
    const records=[null,null];
    turns.forEach(([a,p,k,o],i)=>{
      if(a<4&&p===s&&k===r)records[a%2]={turn:i,value:a<2?o:null};
    });
    const claims=records.filter(x=>x&&x.value!==null).map(x=>x.value);
    const expected=!claims.length?20:claims[0]===claims.at(-1)?claims[0]:21;
    const explanation=expected===21?'Two active reports disagree. Retract one or make them agree.':
      expected===20?'Neither source has an active report for this question.':
      claims.length===2?'Both sources agree on this answer.':'Only one source has an active report for this question.';
    return {records,expected,explanation};
  }

  const conflict=[[0,0,1,2],[0,0,0,17],[1,1,1,5],[4,0,1,3],[0,0,2,4],[1,0,1,1]];
  const cases={
    conflict:[0,1,conflict],
    resolve:[0,1,[...conflict,[1,0,1,2]]],
    relations:[2,2,[[0,2,3,0],[1,2,1,5],[0,2,0,19],[1,2,2,3],[0,2,2,3],[0,0,2,5]]],
    withdraw:[5,3,[[1,5,3,10],[0,5,3,6],[5,5,3,20],[0,5,1,1],[3,5,3,20]]],
    unknown:[1,0,[[4,1,0,16],[6,1,0,18],[0,1,1,2],[5,1,0,20],[7,1,0,17]]],
    single:[0,0,[[0,0,0,17]]],
    long:[12,1,[[0,12,1,9],[1,12,1,9],...noise(94,12,1,0)]]
  };
  function noise(n,p,r,start){
    const turns=[];
    for(let j=0;j<n;j++){
      const i=j+start;
      const a=[4,0,5,7,1,6,0,1][i%8];
      const same=a===4||a===5||a===6;
      const sender=same||a===0?p:(p+1+(i*7)%15)%16;
      const rel=same?r:a===0?(r+1+i%3)%4:i%4;
      const value=a===5?20:rel===0?16+(i*3+1)%4:(sender+1+(i*11+2)%15)%16;
      turns.push([a,sender,rel,value]);
    }
    return turns;
  }
  let turns=[],person=0,relation=1,mode='normal',frames=[],tick=0,watch=null,active=-1,editor=-1,timer=0;
  const grids={fast:[],slow:[]};
  const cache=new Map();
  function run(s,r){
    const k=s*4+r;
    if(!cache.has(k))cache.set(k,model.infer(turns,s,r,mode).frames);
    return cache.get(k);
  }
  function stop(){clearInterval(timer);timer=0;playLabel();}
  function go(t){stop();seek(t);}
  function list(position='keep'){
    const root=$('turns');
    const scroll=root.scrollTop;
    root.replaceChildren();
    active=-1;
    turns.forEach((row,i)=>{
      const li=el('li','');
      const num=el('button','num',String(i+1).padStart(2,'0'));
      num.setAttribute('aria-label','Go to turn '+(i+1));
      num.title='Jump to tick '+(i+1);
      num.onclick=()=>go(i);
      const item=el('button','utter');
      const description=line(row);
      item.title='Edit turn '+(i+1);
      item.setAttribute('aria-label',item.title+'. '+acts[row[0]]+'. '+description);
      const lead=el('span','badge '+category[row[0]],acts[row[0]]);
      const tail=el('span','statement',description);
      item.append(lead,tail);
      item.insertAdjacentHTML('beforeend',edit);
      item.onclick=()=>openTurn(i);
      li.append(num,item);
      root.append(li);
    });
    root.scrollTop=position==='end'?root.scrollHeight:position==='start'?0:scroll;
    $('stats').textContent=turns.length+' / '+max+' turns';
    $('add').disabled=$('noise').disabled=turns.length===max;
    $('noise').title='Add '+Math.min(8,max-turns.length)+' distracting turns';
    $('hint').textContent=turns.length===max?
      'All 96 turns are in use. Select a line to change or delete it.':
      'Select a line to edit it, or its number to jump to that tick.';
  }
  function sourceRecords(){
    const {records,expected,explanation}=evidence(person,relation);
    $('prompt').textContent=qText(person,relation);
    $('expected').textContent=values[expected];
    $('explain').textContent=explanation;
    $('sources').replaceChildren();
    records.forEach((record,i)=>{
      const container=el('div','source');
      const label=el('span','badge '+(i?'b':'a'),i?'B':'A');
      label.setAttribute('aria-label',i?'Source B':'Source A');
      const answer=el('strong','',!record?'No report':record.value===null?'Retracted':values[record.value]);
      if(record?.value==null)answer.className='quiet';
      container.append(label,answer);
      if(record){
        const link=el('button','link','Turn '+(record.turn+1));
        link.title='Inspect this turn';
        link.onclick=()=>go(record.turn);
        container.append(link);
      }
      $('sources').append(container);
    });
  }
  function update({position=null,keepTick=false}={}){
    stop();
    if(position!==null){
      cache.clear();
      list(position);
      const track=$('segments');
      track.replaceChildren();
      for(const colour of [...turns.map(([a])=>shades[a]),'#10141e',...Array(6).fill('#aec1ee')]){
        const seg=el('i','');
        seg.style.backgroundColor=colour;
        track.append(seg);
      }
    }
    person=+$('person').value;
    relation=+$('relation').value;
    if(mode!==$('mode').value)cache.clear();
    mode=$('mode').value;
    frames=run(person,relation);
    sourceRecords();
    $('tick').max=frames.length;
    $('tip').textContent=mode==='cut'?'All neighbour messages are blocked. The reader cannot receive any reports or the question.':
      mode==='erase'?'The test clears all memory and messages immediately before asking. The source records still show the original conversation.':
      $('preset').value==='conflict'?'Try changing the last report from Bill to Maya. Then select Check all four to see what else the grid remembers.':
      'Compare the model with the latest report from each source. Only the final tick is scored.';
    seek(keepTick?tick:frames.length-1);
  }
  function load(){
    const [s,r,seq]=cases[$('preset').value];
    turns=seq.map(row=>row.slice());
    $('person').value=String(s);
    $('relation').value=String(r);
    $('mode').value='normal';
    update({position:'start'});
  }
  $('preset').onchange=load;
  for(const id of ['person','relation'])$(id).onchange=()=>update({keepTick:true});
  $('mode').onchange=()=>update();
  $('add').onclick=()=>openTurn(turns.length);
  $('noise').onclick=()=>{
    const n=Math.min(8,max-turns.length);
    if(n<1)return;
    turns.push(...noise(n,person,relation,8*Math.floor(turns.length/8)));
    $('preset').value='custom';
    update({position:'end'});
    $('hint').textContent='Added '+n+(n===1?' turn':' turns')+'. The expected answer to the selected question is unchanged.';
  };

  function draft(){
    const [a,s,r,v]=['act','subject','verb','target'].map(id=>+$(id).value);
    return [a,s,r,validValue(a)?v:20];
  }
  function options(preferred){
    const personValue=+$('verb').value!==0;
    putOptions('target',personValue?names:values.slice(16,20),personValue?0:16);
    const fallback=personValue?(+$('subject').value+1)%16:16;
    const acceptable=personValue?preferred>=0&&preferred<16:preferred>=16&&preferred<20;
    $('target').value=String(acceptable?preferred:fallback);
  }
  function describe(){
    const row=draft(),act=row[0];
    $('targetLabel').hidden=!validValue(act);
    $('draft').textContent=acts[act]+' · '+line(row);
    $('rule').textContent=act<2?'This replaces the same source’s earlier answer for this person and relationship.':
      act<4?'This withdraws only the selected source’s answer to “'+qText(row[1],row[2])+'”':
      'This turn is a distraction. It should leave both sources’ reports unchanged.';
  }
  function openTurn(i){
    stop();
    editor=i;
    const add=i===turns.length;
    const [a,s,r,v]=add?[0,person,relation,20]:turns[i];
    $('act').value=String(a);
    $('subject').value=String(s);
    $('verb').value=String(r);
    options(v);
    describe();
    $('editTitle').textContent=add?'Add a turn':'Edit turn '+(i+1);
    $('apply').textContent=add?'Add turn':'Save turn';
    $('remove').hidden=add;
    $('remove').disabled=turns.length===1;
    $('editor').showModal();
  }
  $('verb').onchange=()=>{options(+$('target').value);describe();};
  for(const id of ['act','subject','target'])$(id).onchange=describe;
  function finishEdit(remove=false){
    const append=editor===turns.length;
    if(remove){
      if(append||turns.length===1)return;
      turns.splice(editor,1);
    }else turns[editor]=draft();
    $('editor').close();
    $('preset').value='custom';
    update({position:append?'end':'keep'});
    $('turns').children[Math.min(editor,turns.length-1)].querySelector('.utter').focus({preventScroll:true});
  }
  $('compose').onsubmit=e=>{e.preventDefault();finishEdit();};
  $('remove').onclick=()=>finishEdit(true);
  $('cancel').onclick=()=>$('editor').close();
  for(const btn of document.querySelectorAll('.close')){
    btn.innerHTML=close;
    btn.onclick=()=>btn.closest('dialog').close();
  }
  $('help').onclick=()=>{stop();$('guide').showModal();};
  $('check').onclick=()=>{
    stop();
    let right=0;
    $('results').replaceChildren();
    $('reviewTitle').textContent=names[person]+' · Four relationships';
    for(let r=0;r<4;r++){
      const row=el('tr',''),cell=el('td',''),link=el('button','link',relations[r]);
      link.onclick=()=>{
        $('review').close();
        $('relation').value=String(r);
        update();$('relation').focus();
      };
      cell.append(link);
      const answer=top(run(person,r).at(-1).prob);
      const truth=evidence(person,r).expected;
      const ok=answer===truth;
      if(ok)right++;
      const pred=el('td','',values[answer]);
      pred.append(mark(ok));
      row.append(cell,pred,el('td','',values[truth]));
      $('results').append(row);
    }
    $('score').textContent=right+' of 4 final answers correct.';
    $('review').showModal();
  };
  function mark(ok){
    const symbol=el('span',ok?'right':'wrong',ok?'✓':'×');
    symbol.setAttribute('aria-label',ok?'correct':'incorrect');
    return symbol;
  }
  function probabilityBar(parent,id,p){
    const bar=el('div','prob');
    const value=100*p;
    const label=el('b','',id===22?'Others':values[id]);
    const meter=el('span','meter');
    const fill=el('span','fill');
    const output=el('output','',(value>0&&value<.05?'<0.1':value<100&&value>99.95?'>99.9':value.toFixed(1))+'%');
    bar.dataset.index=String(id);
    fill.style.backgroundColor=id===21?'#bc5615':id===20?'#69758d':id===22?'#a0aabe':'#2453de';
    fill.style.width=value+'%';
    output.title=value.toFixed(6)+'%';
    meter.append(fill);bar.append(label,meter,output);parent.append(bar);
  }
  $('showAll').onclick=()=>{
    stop();
    const prob=frames[tick].prob;
    $('allBars').replaceChildren();
    for(const i of Array.from(prob.keys()).sort((a,b)=>prob[b]-prob[a]))probabilityBar($('allBars'),i,prob[i]);
    $('distribution').textContent=$('clock').textContent+' · '+(tick===frames.length-1?'Final answer':'Intermediate estimate');
    $('all').showModal();
  };
  for(const key of ['fast','slow']){
    for(let i=0;i<16;i++){
      const cell=el('button','cell');
      cell.onclick=()=>{watch=watch===i?null:i;inspect();};
      grids[key].push(cell);$(key).append(cell);
    }
  }
  function inspect(){
    for(const key of ['fast','slow'])grids[key].forEach((cell,i)=>cell.setAttribute('aria-pressed',String(i===watch)));
    if(watch===null){
      $('inspection').textContent='Select a cell to inspect its message and memory.';
      return;
    }
    const id=watch===0?'Input':watch===15?'Reader':'Cell '+(Math.floor(watch/4)+1)+', '+(watch%4+1);
    const f=frames[tick];
    $('inspection').textContent=id+' · Message '+f.fast[watch].toFixed(4)+' · Memory '+f.slow[watch].toFixed(4);
  }
  function seek(t){
    tick=Math.min(frames.length-1,Math.max(0,t));
    const final=tick===frames.length-1;
    const frame=frames[tick];
    const i=tick<turns.length?tick:-1;
    const text=i>=0?'Turn '+(i+1)+' · '+acts[turns[i][0]]+' · '+line(turns[i]):
      tick===turns.length?(mode==='erase'?'State erased · ':'Question · ')+qText(person,relation):
      final?'Final answer':mode==='cut'?'Reader isolated · Quiet tick '+(tick-turns.length)+' of 6':
      'Question travelling · Hop '+(tick-turns.length)+' of 6';
    $('word').textContent=text;
    $('clock').textContent='Tick '+(tick+1)+'/'+frames.length;
    $('tick').value=tick+1;
    $('tick').setAttribute('aria-valuetext',text+' · '+$('clock').textContent);
    if(active!==i){
      const root=$('turns');
      if(active>=0)root.children[active].classList.remove('current');
      active=i;
      if(i>=0){
        const row=root.children[i];
        row.classList.add('current');
        const a=row.getBoundingClientRect(),b=root.getBoundingClientRect();
        if(a.bottom>b.bottom)root.scrollTop+=a.bottom-b.bottom;
        if(a.top<b.top)root.scrollTop-=b.top-a.top;
      }
    }
    for(const key of ['fast','slow']){
      const dark=key==='fast'?[17,67,222]:[0,120,105];
      const light=key==='fast'?[237,242,255]:[232,247,243];
      grids[key].forEach((cell,j)=>{
        const v=frame[key][j];
        const rgb=dark.map((k,t)=>Math.round(light[t]+(k-light[t])*Math.min(1,Math.max(0,v))));
        cell.style.backgroundColor='rgb('+rgb.join(',')+')';
        cell.style.color=v>.58?'white':key==='fast'?'#163370':'#006354';
        cell.title=(key==='fast'?'Message':'Memory')+' · row '+(Math.floor(j/4)+1)+', column '+(j%4+1)+' · '+v.toFixed(5);
        cell.setAttribute('aria-label',cell.title);
      });
    }
    const prob=frame.prob,id=top(prob);
    $('predTitle').textContent=final?'Model answer':'Estimate';
    $('answer').textContent=values[id];
    if(final)$('answer').append(mark(id===evidence(person,relation).expected));
    const best=Array.from(prob.keys()).slice(0,20).sort((a,b)=>prob[b]-prob[a]);
    const others=best.slice(2).reduce((a,b)=>a+prob[b],0);
    $('bars').replaceChildren();
    for(const idx of [best[0],best[1],20,21])probabilityBar($('bars'),idx,prob[idx]);
    probabilityBar($('bars'),22,others);
    $('prev').disabled=tick===0;
    $('next').disabled=$('last').disabled=final;
    if(final)stop();else playLabel();
    inspect();
  }
  function playLabel(){
    $('play').innerHTML=timer?icon('M4 3h4v14H4zm8 0h4v14h-4z')+'Pause':
      icon('M5 3.5l11 6.5-11 6.5Z')+(tick===frames.length-1?'Replay':'Play');
  }
  function start(){
    if(tick===frames.length-1)seek(0);
    timer=setInterval(()=>seek(tick+1),+$('speed').value);
    playLabel();
  }
  $('play').onclick=()=>timer?stop():start();
  $('speed').onchange=()=>{if(timer){stop();start();}};
  $('tick').oninput=e=>go(+e.target.value-1);
  $('prev').onclick=()=>go(tick-1);
  $('next').onclick=()=>go(tick+1);
  $('last').onclick=()=>go(frames.length-1);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  $('lab').hidden=false;$('loading').hidden=true;
  load();
})();
