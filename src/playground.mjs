import {studies as allStudies} from './content.mjs';

// Every interactive research page also needs a standalone container.
export const selected=allStudies.filter(s=>s.experiment);
export const selectedApps=selected.map(s=>[s.slug,s.name,s.summary]);
export function guestPanel(study){
  return playground(()=>'','',study);
}
export function playground(icon,zipp,guest=null){
  const reset=(id)=>`<button class="revert" id="${id}" type="button">${icon('restart',15)} Reset</button>`;
  const label=(name,id,field)=>`<div class="field"><label for="${id}">${name}</label>${field}</div>`;
  const panel=(id,controls,output,note)=>{
    const s=selected.find(study=>study.id===id);
    if(!s)throw Error('Register the interactive study '+id+' in content.mjs');
    if(guest){
      if(guest.id!==id)return '';
      return `<main class="selected-guest"><div id="lab-error" role="alert" hidden></div>
        <div class="labbox"><div class="controlpanel"><div class="pair"><h2>${s.name}</h2>${reset(s.id+'-reset')}</div>${controls}</div>
        <div class="readout">${output}</div></div><div class="labnote"><p>${note}</p></div></main>`;
    }
    return `<section class="demo" data-demo="${s.id}" aria-label="${s.name}" hidden>
      <div class="labbox">
        <div class="controlpanel">
          <div class="pair"><h2>${s.name}</h2>${reset(s.id+'-reset')}</div>
          ${controls}
        </div>
        <div class="readout">${output}</div>
      </div>
      <div class="labnote"><p>${note}</p><div class="run-links"><a href="@/research/${s.slug}/index.html" class="more">Read the study ${icon('right')}</a><a class="more" href="@/softn/index.html#${s.slug}">Open in SoftN ${icon('right',15)}</a><a class="more" download href="@/downloads/${s.slug}.softn">Download .softn ${icon('download',15)}</a><button class="revert" id="${s.id}-save" type="button" disabled>${icon('download',15)} Save run as JSON</button></div></div>
    </section>`;
  };
  const options=(list)=>list.map((x,i)=>`<option value="${i}">${x}</option>`).join('');
  const legend='<span class="legend">Negative <i></i> Positive</span>';
  const memory=panel('memory',`
    <p><strong>Where does a memory live?</strong> Try <strong>Erase writer</strong> to clear the cell that saved the number. Then press <strong>Write byte</strong> to put it back.</p>
    ${label('Record','key','<select id="key">'+(guest?options(Array.from({length:8},(_,i)=>'Key '+(i*5+5)%16+' · Cell '+(i*3+2)%8)):'')+'</select>')}
    <fieldset><legend>Tap a digit to change the number</legend><div id="bits">${Array.from({length:8},(_,i)=>`<button type="button" id="bit${i}" aria-label="Bit ${i+1}" aria-pressed="false">0</button>`).join('')}</div></fieldset>
    <div class="actions"><button class="button primary" id="write">Write byte</button><button class="button" id="erase">Erase writer</button></div>
    <label class="check"><input type="checkbox" id="relay" checked> Relay between cells</label>
    <span class="hint" id="mstatus" role="status"></span>`,`
    <div class="recall" aria-live="polite" aria-atomic="true"><div><span>Last written</span><strong id="target"></strong></div>
      <div><span>Recalled</span><strong id="answer">${guest?Array.from({length:8},(_,i)=>'<span id="digit'+i+'"></span>').join(''):''}</strong></div><span id="match"></span>
    </div>
    <p class="outcome" id="memory-result"></p>
    <div class="pair"><h3>Inside the eight cells</h3>${legend}</div>
    <div class="matrices">${Array.from({length:8},(_,i)=>`<div id="cell${i}" class="matrix"><div><span>Cell ${i}</span><small id="caption${i}"></small></div><canvas id="matrix${i}" width="320" height="160" aria-label="Cell ${i} memory matrix"></canvas></div>`).join('')}</div>
    <p id="path" class="hint"></p>`,
    'The eight digits form one byte, a number from 0 to 255. The key tells the model which record to find. Each grid shows 128 numbers stored in a cell. With the relay on, the request visits all eight cells. Switch it off to see what the starting cell can recall alone.');
  const language=panel('language',`
    <p><strong>Can you predict the next letter?</strong> Look at the choices, then try <strong>One byte</strong>. Press <strong>Generate</strong> for a longer passage from the same prompt.</p>
    ${label('Prompt','prompt','<input id="prompt" type="text" maxlength="64" value="The " autocomplete="off" spellcheck="false">')}
    ${label('Temperature <output id="temp-value" for="temp">0.3</output>','temp','<input id="temp" type="range" value="0.3" step="0.1" min="0.1" max="1.5">')}
    <div class="ends"><span>Predictable</span><span>Surprising</span></div>
    ${label('Random seed · reuse to repeat a run','seed','<input id="seed" type="number" min="1" max="999999" value="1">')}
    <div class="actions"><button class="button primary" id="generate">Generate</button><button class="button" id="byte-step">One byte</button></div>
    <button class="button" id="contrast" type="button">Try a wilder run</button>
    <span class="hint" role="status" id="lstatus"></span>`,`
    <div class="pair"><h3>Generated text</h3><span class="hint" id="bytes"></span></div>
    <div id="completion" role="region" tabindex="0" aria-label="Generated text"><span id="initial-text"></span><strong id="extra-text"></strong></div>
    <div id="previous-run" hidden><span class="hint" id="previous-title"></span><p id="previous-sample"></p></div>
    <p class="outcome" id="language-result"></p>
    <div class="language-detail">
      <div><h4>Likely next choices</h4><div id="probabilities">${guest?Array.from({length:4},(_,i)=>'<div><span id="label'+i+'"></span><i><b id="bar'+i+'"></b></i><span id="chance'+i+'"></span></div>').join(''):''}</div></div>
      <div><h4>Eight updates for the last byte</h4><canvas id="stages" width="640" height="160" aria-label="32 state channels for each of 8 updates on the latest byte"></canvas>${legend}</div>
    </div>`,
    'One byte is enough for a basic English letter or space. Some characters need more. The model learned a small set of sentence patterns and sees up to 17 bytes at a time. Each row of the coloured grid shows its internal numbers after another update. Higher temperatures give unusual choices a better chance.');
  const texture=panel('texture',`
    <p><strong>How far does one edit spread?</strong> ${guest?'Explore recorded runs of the trained model. Move the patch with the X and Y controls.':'Tap the original picture to change a small square.'} Look for dark blue on the difference map. Turn on <strong>Replace all noise</strong> to compare a full redraw.</p>
    ${label('Style','style','<select id="style">'+options(['Coral','Pearls','Silk'])+'</select>')}
    ${label('Noise seed','noise',guest?'<select id="noise"><option value="49196">49196</option><option value="49226">49226</option></select>':'<input id="noise" type="number" min="1" max="999999" value="49196">')}
    ${label('Margin around patch','margin','<select id="margin"><option value="0">0 cells</option><option value="4">4 cells</option><option value="8" selected>8 cells</option></select>')}
    ${guest?'<div class="patch-centre">'+['x','y'].map(axis=>label('Patch '+axis.toUpperCase(),'patch-'+axis,'<select id="patch-'+axis+'">'+[0,24,48,72].map(v=>'<option value="'+v+'"'+(v===48?' selected':'')+'>'+v+'</option>').join('')+'</select>')).join('')+'</div>':''}
    <label class="check"><input id="full" type="checkbox"> Replace all noise</label>
    <button id="corner" class="button">Try the Silk corner case ${icon('right',16)}</button>`,`
    <div class="pair"><h3>Texture comparison</h3><span class="hint" id="tstatus" role="status"></span></div>
    <div class="tiles">${['Original','Edited','Difference'].map((t,i)=>`<div><canvas width="480" height="480" id="tile${i}" aria-label="${i===0?'Select patch using the pointer or arrow keys':t}" ${i===0?'tabindex="0"':''}></canvas><h4>${t}</h4></div>`).join('')}</div>
    <p class="outcome" id="texture-result" role="status"></p>
    <div class="recall stats"><div><span>Change inside dark outline</span><strong id="fraction">…</strong></div><div><span>Largest shift outside</span><strong id="peak">…</strong></div></div>
    <p class="hint" id="brush"></p>`,
    'The starting noise is a field of random numbers. A local edit replaces a 16 × 16 patch marked in red. The dark outline adds the selected margin. Opposite edges touch, so one patch can appear in all four corners. The percentage counts squared change inside the outline. The largest shift measures one outside cell on a scale from −1 to 1.');
  const panels={memory,language,texture};
  if(guest){
    if(!panels[guest.id])throw Error('Add a playground panel for '+guest.id);
    return panels[guest.id];
  }
  return `<div class="wrap lab">
    <div class="labintro"><div><h1>Playground</h1><p>Run a trained model in your browser. Your inputs stay on this device.</p></div>
      <a href="${zipp}" class="runtime">Powered by ZIPP ${icon('external',15)}<span class="mono" id="backend">Starting</span></a>
    </div>
    <div class="tabs" aria-label="Choose an experiment">${selected.map((s,i)=>`<a href="#${s.id}" data-tab="${s.id}"><span class="mono">0${i+1}</span>${s.tab||s.name}</a>`).join('')}</div>
    <div id="lab-error" role="alert" hidden></div>
    <noscript>Enable JavaScript to run ZIPP in your browser. The research pages include the recorded measurements.</noscript>
    ${selected.map(s=>panels[s.id]).join('')}
    <a class="more pattern-next" href="@/experiments/index.html">Explore growth, memory and waves in the Pattern lab ${icon('right')}</a>
    </div>`;
}
