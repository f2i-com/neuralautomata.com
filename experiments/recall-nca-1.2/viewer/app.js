(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const people = ["Will","Bill","Maya","Tess","Luca","Noor"];
  const colours = ["red","blue","green","gold"];
  const words = [...people,...colours,"likes"];
  const dots = ["#e04749","#2562ee","#069371","#e9a920"];
  const panels = ["baseline","shared"];
  const models = () => ["baseline",$("code").value];
  const labels = ["1.1 · Baseline",'1.2 · <label class="choice"><select id="code" aria-label="1.2 name codes"><option value="shared">Shared bits</option><option value="unique">Unequal codes</option></select></label>'];
  const fields = {fast:"Processing",slow:"Memory"};
  const n = [0,1], c = [0,1];
  let ask = 0, tick = 14, watch = null, runs = [], timer = null, expanded = false;
  const pct = p => (100*p).toFixed(1)+"%";
  const best = p => p.indexOf(Math.max(...p));
  const flag = ok => '<span class="flag'+(ok?'':' wrong')+'" aria-label="'+(ok?'Correct':'Incorrect')+'">'+(ok?'✓':'×')+'</span>';
  const tokens = (a,b,q) => [a[0],10,b[0]+6,a[1],10,b[1]+6,a[q],10];
  const button = (group,label,action) => {
    const el = document.createElement("button");
    el.setAttribute("aria-label",label);
    el.onclick = action;
    group.append(el);
    return el;
  };
  // Fixed, shared RMS scale. 0 and 1 always have the same meaning in both grids.
  const stops = [[237,242,252],[214,230,255],[156,195,255],[47,101,254],[12,24,103]];
  function heat(v) {
    const x = Math.max(0,Math.min(1,v))*4;
    const a = Math.min(3,Math.floor(x));
    const rgb = stops[a].map((p,i)=>Math.round(p+(stops[a+1][i]-p)*(x-a)));
    return 'rgb('+rgb.join(',')+')';
  }
  function position(i) {
    if (i===0) return 'Input';
    if (i===15) return 'Reader';
    return 'Row '+(1+Math.floor(i/4))+' · Col '+(1+i%4);
  }
  function buildPanel(m,index) {
    const panel = $(m);
    panel.innerHTML = '<div class="line"><h2>'+labels[index]+'</h2><div class="answer"></div></div><div class="body"></div>';
    const body = panel.querySelector('.body');
    for (const key of Object.keys(fields)) {
      const id = m+'-'+key;
      body.insertAdjacentHTML('beforeend','<div class="field"><h3>'+fields[key]+'</h3><div class="grid" role="group" aria-label="'+fields[key]+'" id="'+id+'"></div></div>');
      for (let i=0;i<16;i++) button($(id),position(i),()=>{
        watch = (watch?.key===key && watch?.i===i) ? null : {key,i};
        render();
      });
    }
    body.insertAdjacentHTML('beforeend','<div class="field readout"><h3>Probabilities</h3><div class="bars" role="group" aria-label="Colour probabilities"></div></div>');
    colours.forEach((s,i)=>{
      panel.querySelector('.bars').insertAdjacentHTML('beforeend','<div class="prob" style="--dot:'+dots[i]+'"><i></i><b>'+s+'</b><span></span><output></output></div>');
    });
  }
  function draw(m,index) {
    const frame = runs[index].frames[tick];
    const p = Array.from(frame.prob);
    const result = best(p);
    const answer = $(m).querySelector('.answer');
    answer.style.setProperty('--dot',dots[result]);
    answer.innerHTML = '<i></i>'+colours[result]+(tick===14 ? flag(result===c[ask]) : '');
    $(m).querySelectorAll('.prob').forEach((el,i)=>{
      el.style.setProperty('--fill',(100*p[i])+'%');
      const number = el.querySelector('output');
      number.value = pct(p[i]);
      number.title = (100*p[i]).toFixed(6)+'%';
    });
    for (const key of Object.keys(fields)) {
      Array.from($(m+'-'+key).children).forEach((el,i)=>{
        const v = frame[key][i];
        el.style.setProperty('--heat',heat(v));
        el.style.setProperty('--fg',v>=.64 ? '#fff' : '#122b69');
        el.title = position(i)+' · '+v.toFixed(5);
        el.setAttribute('aria-label',el.title);
        el.setAttribute('aria-pressed',String(watch?.key===key && watch?.i===i));
      });
    }
  }
  function render() {
    panels.forEach(draw);
    $('inspection').textContent = watch ? position(watch.i)+' · '+fields[watch.key]+'  /  '+
      runs.map((r,i)=>['1.1','1.2'][i]+'  '+r.frames[tick][watch.key][watch.i].toFixed(4)).join('  /  ')
      : 'Select a cell to compare its activity in both models.';
    const stream = tokens(n,c,ask);
    Array.from($('ticks').children).forEach((el,i)=>{
      const word = words[stream[i]];
      el.textContent = word || '·';
      el.title = 'Tick '+(i+1)+' · '+(word || 'Quiet update');
      el.setAttribute('aria-label',el.title);
      el.setAttribute('aria-pressed',String(i===tick));
    });
    $('clock').textContent = (matchMedia('(max-width:735px)').matches?'':'Tick ')+(tick+1)+'/15';
    $('prev').disabled = tick===0;
    $('next').disabled = tick===14;
    $('play').querySelector('span').textContent = timer!==null?'Pause':tick===14?'Replay':'Play';
    $('play').querySelector('path').setAttribute('d',timer!==null?'M4 4h4v12H4zM12 4h4v12h-4z':'M5 3.5l11 6.5-11 6.5Z');
    $('tip').textContent = $('cut').checked ?
      'All messages are blocked from tick 1. The reader can only rely on its initial state and learned biases.' :
      tick<6 ? 'Each word enters the top-left cell. Only the lower-right cell predicts a colour.' :
      tick<12 ? 'The question needs six hops. Changing the name cannot affect these probabilities until tick 13.' :
      tick<14 ? 'The question can now reach the reader. Only the final tick counts.' :
      c[0]===c[1] ? 'Both names have the same colour. Choose different colours to test whether the question matters.' :
      'Try asking about '+people[n[1-ask]]+' instead. Does each model change its answer?';
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  function go(t) {
    stop();
    tick = t;
    render();
  }
  function play() {
    stop();
    if (tick===14) tick=0;
    timer = setInterval(()=>{
      if (++tick===14) stop();
      render();
    }, Number($('speed').value));
    render();
  }
  function challenge() {
    $('tests').hidden = !expanded;
    $('challenge').setAttribute('aria-expanded',String(expanded));
    $('challenge').firstChild.textContent = expanded ? 'Hide swaps' : 'Check all swaps';
    if (!expanded) return;
    const rows = [], score = [0,0];
    for (const order of [n,[n[1],n[0]]]) {
      const assignments = c[0]===c[1] ? [c] : [c,[c[1],c[0]]];
      for (const assignment of assignments) for (const q of [0,1]) {
        const ids = tokens(order,assignment,q);
        const facts = order.map((id,i)=>'<td>'+people[id]+' <span>'+colours[assignment[i]]+'</span></td>');
        const answers = models().map((m,i)=>{
          const p = window.Binding.infer(m,ids,$('cut').checked).frames[14].prob;
          const winner = best(Array.from(p));
          const ok = winner===assignment[q];
          score[i]+=Number(ok);
          return '<td>'+colours[winner]+flag(ok)+'</td>';
        });
        rows.push('<tr>'+facts.join('')+'<td>'+people[order[q]]+'</td>'+answers.join('')+'</tr>');
      }
    }
    $('score').textContent = 'At tick 15'+($('cut').checked?' with messages cut':'')+', 1.1 got '+score[0]+' of '+rows.length+' right and 1.2 ('+$('code').selectedOptions[0].text+') got '+score[1]+' of '+rows.length+' right.'+
      (rows.length===4?' There are four distinct questions because both colours match.':'');
    $('results').innerHTML = rows.join('');
  }
  function update() {
    stop();
    const stream = tokens(n,c,ask);
    runs = models().map(m=>window.Binding.infer(m,stream,$('cut').checked));
    if (runs[0].fold!==runs[1].fold) throw Error('Model folds differ');
    for (const i of [0,1]) {
      const person = $('person'+i);
      person.value = String(n[i]);
      for (const opt of person.options) opt.disabled = Number(opt.value)===n[1-i];
      $('colour'+i).value = String(c[i]);
      $('colour'+i).parentElement.style.setProperty('--dot',dots[c[i]]);
      $('ask'+i).textContent = people[n[i]];
      $('ask'+i).setAttribute('aria-pressed',String(i===ask));
    }
    $('swap').disabled = c[0]===c[1];
    $('meta').textContent = 'Unseen pair · Fold '+runs[0].fold+' · Seed 1';
    $('question').innerHTML = '<strong>'+people[n[ask]]+' likes…</strong><span>Expected '+colours[c[ask]]+'</span>';
    // Read the selected model's alphabet. The diagram never feeds back into inference.
    const code = $('code').value;
    const book = window.Binding.codes(code);
    const rows = n.map(id=>book[id]);
    const counts = [0,0,0,0];
    rows[0].forEach((bit,j)=>counts[2*bit+rows[1][j]]++);
    $('codeTitle').textContent = '1.2 · '+$('code').selectedOptions[0].text;
    $('codeNote').textContent = code==='shared'
      ? 'The Walsh codes make every pair structurally identical. Reading each column from top to bottom, 00, 01, 10 and 11 each occur twice.'
      : 'The harder test gives every pair a different mix of 00, 01, 10 and 11 columns. Even if you reverse the names, no other pair has this mix.';
    $('counts').textContent = ['00','01','10','11'].map((pair,i)=>pair+' × '+counts[i]).join('  ·  ');
    $('bits').innerHTML = rows.map((row,i)=>'<b>'+people[n[i]]+'</b>'+
      row.map((v,j)=>'<span class="'+(v!==rows[1-i][j]?'different':'')+'">'+v+'</span>').join('')).join('');
    render();
    challenge();
  }
  function init() {
    for (const i of [0,1]) {
      people.forEach((name,j)=>$('person'+i).add(new Option(name,String(j))));
      colours.forEach((name,j)=>$('colour'+i).add(new Option(name,String(j))));
      $('person'+i).onchange = e=>{n[i]=Number(e.target.value);update();};
      $('colour'+i).onchange = e=>{c[i]=Number(e.target.value);update();};
      $('ask'+i).onclick = ()=>{ask=i;update();};
    }
    panels.forEach(buildPanel);
    $('code').onchange = update;
    for (let i=0;i<15;i++) button($('ticks'),String(i+1),()=>go(i));
    $('swap').onclick = ()=>{c.reverse();update();};
    $('reverse').onclick = ()=>{n.reverse();c.reverse();ask=1-ask;update();};
    $('cut').onchange = update;
    $('play').onclick = ()=>timer===null?play():go(tick);
    $('prev').onclick = ()=>go(Math.max(0,tick-1));
    $('next').onclick = ()=>go(Math.min(14,tick+1));
    $('speed').onchange = ()=>{if(timer!==null) play();};
    $('help').onclick = ()=>{go(tick);$('guide').showModal();};
    $('challenge').onclick = ()=>{
      expanded = !expanded;
      challenge();
      if (expanded) $('tests').scrollIntoView({block:'nearest'});
    };
    update();
    $('loading').hidden = true;
    $('lab').hidden = false;
    matchMedia('(max-width:735px)').addEventListener('change',render);
  }
  try { init(); }
  catch (e) {
    $('loading').textContent='Unable to load the local models. Open the complete standalone HTML file.';
    throw e;
  }
})();
