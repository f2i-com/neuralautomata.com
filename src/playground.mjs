export function playground(icon,studies,zipp){
  const reset=(id)=>`<button class="revert" id="${id}" type="button">${icon('restart',15)} Reset</button>`;
  const label=(name,id,field)=>`<div class="field"><label for="${id}">${name}</label>${field}</div>`;
  const panel=(i,controls,output,note)=>{
    const s=studies[i];
    return `<section class="demo" data-demo="${s.id}" aria-label="${s.name}" hidden>
      <div class="labbox">
        <div class="controlpanel">
          <div class="pair"><h2>${s.name}</h2>${reset(s.id+'-reset')}</div>
          ${controls}
        </div>
        <div class="readout">${output}</div>
      </div>
      <div class="labnote"><p>${note}</p><div class="run-links"><a href="@/research/${s.slug}/index.html" class="more">Read the study ${icon('right')}</a><button class="revert" id="${s.id}-save" type="button" disabled>${icon('download',15)} Save run as JSON</button></div></div>
    </section>`;
  };
  const options=(list)=>list.map((x,i)=>`<option value="${i}">${x}</option>`).join('');
  const legend='<span class="legend">Negative <i></i> Positive</span>';
  const memory=panel(0,`
    <p>Choose a key and flip any of the eight bits. Write the byte, then erase its cell to see what the model recalls.</p>
    ${label('Record','key','<select id="key"></select>')}
    <fieldset><legend>Byte to write</legend><div id="bits">${Array.from({length:8},(_,i)=>`<button type="button" aria-label="Bit ${i+1}" aria-pressed="false">0</button>`).join('')}</div></fieldset>
    <div class="actions"><button class="button primary" id="write">Write byte</button><button class="button" id="erase">Erase writer</button></div>
    <label class="check"><input type="checkbox" id="relay" checked> Relay between cells</label>
    <span class="hint" id="mstatus" role="status"></span>`,`
    <div class="pair"><h3>Cell state</h3>${legend}</div>
    <div class="matrices">${Array.from({length:8},(_,i)=>`<div class="matrix"><div><span>Cell ${i}</span><small></small></div><canvas width="320" height="160" aria-label="Cell ${i} memory matrix"></canvas></div>`).join('')}</div>
    <div class="recall" aria-live="polite" aria-atomic="true"><div><span>Last written</span><strong id="target"></strong></div>
      <div><span>Recalled</span><strong id="answer"></strong></div><span id="match"></span>
    </div>
    <p id="path" class="hint"></p>`,
    'Each grid shows the 128 numbers stored in one cell. The query starts opposite the writer. It receives the key and collects values as it travels. The model’s 385 shared parameters stay fixed.');
  const language=panel(1,`
    <p>Generate starts a fresh 112-byte sample from your prompt. One byte continues the text on screen.</p>
    ${label('Prompt','prompt','<input id="prompt" type="text" maxlength="64" value="The " autocomplete="off" spellcheck="false">')}
    ${label('Temperature <output id="temp-value" for="temp">0.3</output>','temp','<input id="temp" type="range" value="0.3" step="0.1" min="0.1" max="1.5">')}
    ${label('Sampling seed','seed','<input id="seed" type="number" min="1" max="999999" value="1">')}
    <div class="actions"><button class="button primary" id="generate">Generate</button><button class="button" id="byte-step">One byte</button></div>
    <span class="hint" role="status" id="lstatus"></span>`,`
    <div class="pair"><h3>Generated text</h3><span class="hint" id="bytes"></span></div>
    <div id="completion" role="region" tabindex="0" aria-label="Generated text"><span></span><strong></strong></div>
    <div class="language-detail">
      <div><h4>Next byte</h4><div id="probabilities"></div></div>
      <div><h4>Latest byte · 8 updates</h4><canvas id="stages" width="640" height="160" aria-label="32 state channels for each of 8 updates on the latest byte"></canvas>${legend}</div>
    </div>`,
    'The model sees at most 17 bytes. Its training sentences use a small set of colours, characters, actions and objects. Higher temperatures give unlikely bytes a better chance. Try 1.0 and look for broken words.');
  const texture=panel(2,`
    <p>Pick a point on the original to replace a 16 × 16 patch of starting noise. The model redraws the entire tile.</p>
    ${label('Style','style','<select id="style">'+options(['Coral','Pearls','Silk'])+'</select>')}
    ${label('Noise seed','noise','<input id="noise" type="number" min="1" max="999999" value="49196">')}
    ${label('Margin around patch','margin','<select id="margin"><option value="0">0 cells</option><option value="4">4 cells</option><option value="8" selected>8 cells</option></select>')}
    <label class="check"><input id="full" type="checkbox"> Replace all noise</label>
    <button id="corner" class="button">Try the Silk corner case ${icon('right',16)}</button>`,`
    <div class="pair"><h3>Texture comparison</h3><span class="hint" id="tstatus" role="status"></span></div>
    <div class="tiles">${['Original','Edited','Difference'].map((t,i)=>`<div><canvas width="480" height="480" id="tile${i}" aria-label="${i===0?'Select patch using the pointer or arrow keys':t}" ${i===0?'tabindex="0"':''}></canvas><h4>${t}</h4></div>`).join('')}</div>
    <div class="recall stats"><div><span>Change inside margin</span><strong id="fraction">…</strong></div><div><span>Largest shift outside</span><strong id="peak">…</strong></div></div>
    <p class="hint" id="brush"></p>`,
    'Each tile has 96 × 96 cells and wraps at the edges. The red outline marks the original patch. Darker blue on the difference map means a larger change. The percentage measures squared change within the patch and its margin.');
  return `<div class="wrap lab">
    <div class="labintro"><div><h1>Playground</h1><p>Run a trained model in your browser. Your inputs stay on this device.</p></div>
      <a href="${zipp}" class="runtime">Powered by ZIPP ${icon('external',15)}<span class="mono" id="backend">Starting</span></a>
    </div>
    <div class="tabs" aria-label="Choose an experiment">${studies.slice(0,3).map((s,i)=>`<a href="#${s.id}" data-tab="${s.id}"><span class="mono">0${i+1}</span>${['Memory','Language','Texture'][i]}</a>`).join('')}</div>
    <div id="lab-error" role="alert" hidden></div>
    <noscript>Enable JavaScript to run ZIPP in your browser. The research pages include the recorded measurements.</noscript>
    ${memory}${language}${texture}
    <a class="more pattern-next" href="@/experiments/index.html">Explore growth, memory and waves in the Pattern lab ${icon('right')}</a>
    </div>`;
}
