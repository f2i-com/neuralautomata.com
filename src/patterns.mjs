import {isRecallStudy} from './recall-lab-index.mjs';
import {catalogue} from './catalogue.mjs';
import {labNav} from './lab-nav.mjs';
import {trials} from './trials.mjs';
import {followups} from './followups.mjs';
import {nca,ncaReplay,ncaBinding,ncaCorrections,ncaRelationships,ncaLanguage,ncaContext,ncaDirection,ncaLinked,ncaShared,ncaComparison,ncaSymmetry} from './recall-nca.mjs';
const previewType=id=>isRecallStudy(id)||followups.some(([name])=>name===id)?'svg':'png';
const experiments=[
  ['bloom','Bloom','Cut a petal away and watch a flower rebuild from the surviving cells.'],
  ['afterimage','Afterimage','Erase two copies of a picture at once. Can the one that loses its input still recover?'],
  ['pulse','Pulse Garden','Draw walls, send a wave through a gate and find the smallest opening that lets it pass.']
];
export function patternHeader(current=''){
  const choices=[...trials,...experiments];
  const links=choices.map(([key,title],i)=>[
    key,title,i<trials.length?'@/experiments/'+key+'/index.html':(current?'@/experiments/index.html':'')+'#'+key,
    '@/figures/'+key+'.'+previewType(key)
  ]);
  return `<div class="pattern-head"><h1>Pattern lab</h1>
    <a class="more" href="@/softn/index.html">SoftN projects →</a></div>
    ${labNav(links,current||'bloom')}`;
}
function recallLinks(icon,compact=false){
  const latest=['language-nca-one-seven','Language NCA 1.7'];
  const phrasing=['language-nca-one-six','Language NCA 1.6'];
  const mixed=['language-nca-one-five','Language NCA 1.5'];
  const learned=['language-nca-one-four','Language NCA 1.4'];
  const nested=['language-nca-one-three','Language NCA 1.3'];
  const direction=['language-nca-one-two','Language NCA 1.2'];
  const linked=['language-nca-one-one','Language NCA 1.1'];
  const language=['language-nca-one','Language NCA 1.0'];
  return [latest,phrasing,mixed,learned,nested,direction,linked,language,ncaSymmetry,ncaComparison,ncaShared,ncaLinked,ncaDirection,ncaContext,ncaLanguage,ncaRelationships,ncaCorrections,ncaBinding,ncaReplay,nca].map(([slug,title])=>{
    const action=slug===ncaReplay[0]?'Replay':'Try';
    const label=compact&&slug!==ncaSymmetry[0]?title.replace('Recall NCA ',''):title;
    return `<a href="@/experiments/${slug}/index.html"${compact?` aria-label="${title}"`:' class="more"'}>${compact?'':action+' '}${label} ${icon('right',compact?14:18)}</a>`;
  }).join('');
}
export function gallery(icon){
  return `<section class="pattern-gallery"><div class="sectionhead"><h2>Pattern&nbsp;lab</h2><div class="study-links">${recallLinks(icon)}<a href="@/research/roadmap/index.html" class="more">Research programme ${icon('right')}</a></div></div>
    ${catalogue(icon,[...trials,...experiments].map(([key,name,description],i)=>[key,name,description,'@/experiments/'+(i<trials.length?key+'/index.html':'index.html#'+key)]))}
    <div class="extra-studies"><a href="@/softn/index.html">Browse all SoftN apps ${icon('right',17)}</a><a href="@/softn/index.html#reach">Signal reach · SoftN ${icon('right',17)}</a><a href="@/softn/index.html#relay">Relay brain · SoftN ${icon('right',17)}</a></div></section>`;
}
const notes={
  bloom:`<h3>What survives a cut?</h3>
    <p>Choose <strong>Reset</strong> to start with a flower that has grown for 90 steps. Try <strong>Keep corners</strong>. The flower disappears, but four dark cells still carry clues about their position. Watch those clues spread in <strong>Signal</strong>, then switch back to <strong>Live</strong>. Try <strong>Erase all</strong> to see what happens when those last four clues disappear too.</p>
    <p>One seed starts the signal. Each new cell shifts the signal slightly according to the direction it travelled. This hand-written rule gives cells a sense of position. A trained network uses the signal, the cell’s colour and opacity, and averages from its four neighbours to predict the next colour and opacity. At each step, about half the cells get a chance to update.</p>
    <h3>Measuring repair</h3>
    <p>We trained on one flower. The target stays outside the update rule. At each location we take the smaller of predicted and target opacity, sum over the board and divide by the sum of the larger values. This measures shape and opacity. Colour error is reported separately in the data.</p>
    <p>We grew a flower for 90 steps with each of five update schedules. A centre cut of radius 15 reduced mean overlap to 64.75%. It passed 95% after 16–17 steps. Leaving only four dark corners reduced visible overlap to zero, yet those four surviving signals restored 95% overlap in 68–71 steps. Erasing all cells left the grid empty for the full 90-step follow-up.</p>`,
  afterimage:`<h3>Can a picture remember itself?</h3>
    <p>Try <strong>Clear picture</strong> with hidden copies on, then press <strong>Step</strong> if paused. The left picture can return in one step. Turn off hidden copies to reset both grids and try the same cut again. What changed on the left?</p>
    <p>Each cell knows whether it is part of the drawing, part of the background or still undecided. Its four neighbours can each keep a copy of that answer. A small trained network keeps known answers, then uses returning copies to fill gaps. If those give no answer, it tries a local majority. A tie leaves the cell undecided.</p>
    <p>An early camera experiment kept showing the model its last frame after capture stopped. Here only the right grid gets that help. Every step, replay writes the original values back into a different eighth of the grid. After eight steps it has covered every cell, even after a complete wipe.</p>
    <h3>Where the copies help</h3>
    <p>The score counts cells in both drawings divided by cells in either drawing. Missing lines and extra marks both lower it. Each trial starts fresh and runs for eight steps. Compare <strong>Scatter 35%</strong> and <strong>Cut a hole</strong> on Lace, pressing Reset between trials. A hole wipes out whole clusters of nearby copies.</p>
    <div class="scrolltable" role="region" tabindex="0" aria-label="Mean foreground overlap">
    <table><thead><tr><th>Damage</th><th>Hold</th><th>No copies</th><th>Copies</th><th>Replay</th></tr></thead>
    <tbody><tr><th>Scattered</th><td>64.72%</td><td>88.13%</td><td>99.86%</td><td>100%</td></tr>
    <tr><th>One hole</th><td>69.71%</td><td>80.07%</td><td>82.91%</td><td>100%</td></tr>
    <tr><th>Visible layer</th><td>0%</td><td>0%</td><td>100%</td><td>100%</td></tr>
    <tr><th>All state</th><td>0%</td><td>0%</td><td>0%</td><td>100%</td></tr></tbody></table></div>
    <p>Hold leaves the damaged frame untouched. The two middle columns show the left grid with copies off or on. Replay shows the right grid. We averaged three drawings, with ten random masks per drawing for scattered damage. The other cuts are fixed. The network matches the hand-written rule on all 243 possible inputs, so the gains here show the value of keeping spare copies.</p>`,
  pulse:`<h3>How wide must the gate be?</h3>
    <p>Choose <strong>Try 1 cell</strong>, then <strong>Try 2 cells</strong>. Each run sends the same single wave and pauses at step 32. Look just to the right of the first wall. Can you see a mint wave on the other side?</p>
    <p>A resting cell fires when at least two of its eight neighbours are firing. It stays bright for two steps, then spends fourteen steps recovering before it can respond again. A wave tip can curl back into cells that have just recovered. These rules are hand-written.</p>
    <p>In <strong>Gates</strong>, a single pulse enters a one-cell opening at step 25 and stalls. A two-cell opening provides enough neighbouring activity to carry it through the three-cell wall. It emerges on step 28 and reaches the right edge on step 132. We tested the closed wall and widths one through nine. Every wider opening gave the same arrival time for this approach angle and starting pulse.</p>
    <h3>Which waves need a source?</h3>
    <p>Untick <strong>Send a new pulse every 34 steps</strong> and press Reset. In Gates, the last cells finish recovering on step 169 with the original nine-cell opening. In Spirals, the entire board at step 37 matches step 20. The same 17 steps will repeat indefinitely if the board stays undisturbed.</p>
    <p>Download the portable version and open it in the <a href="https://softn.com/web/">SoftN player</a>. It uses the same cell rule and starting patterns, with drawing tools and pacing. Both versions let you adjust the first opening and check when the wave reaches the other side.</p>`
};
const readings={
  bloom:[
    ['https://distill.pub/2020/growing-ca/','Growing Neural Cellular Automata','Mordvintsev and colleagues separate initial growth, persistence and recovery after damage. Try the centre cut after the flower has grown.'],
    ['https://arxiv.org/abs/2604.12720','Stability and geometry of attractors','Kvalsund and Stovold find oscillations beneath a stable-looking gecko. A high overlap score alone cannot tell us if every hidden value has settled.'],
    ['https://arxiv.org/abs/2607.12403','Fluctuations during self-maintenance','Masumori and colleagues report impaired repair when they suppress small updates away from a wound. A next test for Bloom would freeze cells at different distances from a cut.']
  ],
  afterimage:[
    ['https://arxiv.org/abs/2609.29281','Online task adaptation through learned local plasticity','Proroković studies cells with associative memory alongside recurrent state. Here we can isolate a simpler mechanism by removing just the hidden copies.'],
    ['https://arxiv.org/abs/2604.12720','Stability and geometry of attractors','A pattern that looks stable may conceal changing internal dynamics. Clearing only the visible layer tests what the hidden state still carries.']
  ],
  pulse:[
    ['https://arxiv.org/abs/patt-sol/9304001','Threshold-range scaling of excitable cellular automata','Fisch, Gravner and Griffeath study threshold rules with automatic recovery cycles. Our variation lets two consecutive states excite resting neighbours.'],
    ['https://arxiv.org/abs/2301.06820','Pathfinding neural cellular automata','Earle and colleagues compare learned and hand-coded approaches to pathfinding. An open gate can admit a path even when our wave fails to propagate.']
  ]
};
export function lab(icon){
  const button=(id,name)=>`<button id="${id}" type="button">${name}</button>`;
  const select=(id,label,options)=>`<label class="selector">${label}<select id="${id}">${options.map(([value,title])=>`<option value="${value}">${title}</option>`).join('')}</select></label>`;
  const check=(id,label)=>`<label class="switch"><input type="checkbox" id="${id}" checked>${label}</label>`;
  const tools=(id,choices)=>`<div class="choice" role="group" aria-label="${id}">${choices.map(([key,title],i)=>`<button type="button" data-choice="${key}" aria-pressed="${i===0}">${title}</button>`).join('')}</div>`;
  const instructions={
    bloom:`<span class="mono">Repair · 65 × 65 cells</span><h2>Bloom</h2><p>How fast can the flower grow back? The guided cut pauses when the shape reaches 95% overlap with the original.</p>
      <div class="guided">${button('try-bloom','Cut the centre and watch it heal')}</div>
      ${tools('Display',[['live','Live'],['signal','Signal'],['target','Target']])}
      <label class="selector" for="radius">Brush radius <output id="radius-value">9 cells</output></label>
      <input id="radius" aria-label="Cut radius in cells" type="range" min="2" max="24" value="9">
      <div class="choices">${button('corners','Keep corners')}${button('centre','Cut centre')}${button('empty','Erase all')}${button('grow','Grow from seed')}</div>`,
    afterimage:`<span class="mono">Picture memory · Two grids</span><h2>Afterimage</h2><p>The left grid must remember the picture on its own. The right gets the original back in eight pieces. What survives a wipe?</p>
      <div class="guided">${button('try-afterimage','Wipe both and compare')}</div>
      ${select('motif','Picture',[['moth','Moon moth'],['orbit','Orbit'],['lace','Lace']])}
      ${check('copies','Keep hidden copies next door')}
      <div class="choices">${button('scatter','Scatter 35%')}${button('hole','Cut a hole')}${button('surface','Clear picture')}${button('wipe','Clear all')}</div>`,
    pulse:`<span class="mono">Travelling waves · 128 × 80</span><h2>Pulse Garden</h2><p>A resting cell needs two firing neighbours to join a wave. Can one extra space let the wave through the first wall?</p>
      <div class="guided">${button('try-narrow','Try 1 cell')}${button('try-wide','Try 2 cells')}</div>
      ${select('preset','Starting pattern',[['spirals','Spirals'],['gates','Gates'],['blank','Blank']])}
      <div id="gap-box" hidden><label class="selector" for="gap">First opening <output id="gap-value">9 cells</output></label><input type="range" min="0" max="9" id="gap" value="9"></div>
      ${tools('Brush',[['pulse','Pulse'],['wall','Wall'],['erase','Erase']])}
      ${check('paced','Send a new pulse every 34 steps')}
      <a class="softn" href="@/softn/index.html#pulse">Run in SoftN ${icon('right',16)}</a><a class="softn" href="@/downloads/pulse-garden.softn" download>Download for SoftN ${icon('download',16)}</a>`
  };
  return `<div class="wrap patterns">
    ${patternHeader()}
    <noscript>Enable JavaScript for the live experiments. The measurements are available below.</noscript>
    <div id="pattern-error" role="alert" hidden></div>
    <div class="bench">
      <div class="scope">
        <div class="meters"><span id="left-meter"></span><span id="right-meter"></span></div>
        <div class="surface">
          <canvas id="board" tabindex="0" aria-label="Cell grid. Arrow keys move the brush, Space applies it." aria-describedby="pattern-key message"></canvas>
          <canvas id="twin" hidden aria-label="Comparison with the original image replayed"></canvas>
        </div>
        <p id="pattern-key"></p>
        <div class="transport">
          <button id="run" aria-label="Pause">${icon('pause')}${icon('play')}<span id="play-label">Play</span></button>
          <button id="forward" aria-label="Step forward" title="Step forward">${icon('step')}Step</button>
          <button id="reset-pattern" aria-label="Reset pattern" title="Reset pattern">${icon('restart')}Reset</button>
          <span id="ticks"></span>
          <select id="speed" aria-label="Simulation speed"><option value=".25">¼×</option><option selected value="1">1×</option><option value="2">2×</option></select>
        </div>
      </div>
      <div class="instruments">${experiments.map(([key])=>`<div data-controls="${key}" hidden>${instructions[key]}</div>`).join('')}</div>
      <p id="message" role="status"></p>
    </div>
    <div class="lab-credit"><span>Arrows move (Shift ×5). Space paints.</span><div class="study-links">${recallLinks(icon,true)}</div><a href="https://www.zipp.org/"><span>Powered&nbsp;by&nbsp;ZIPP <span id="processor"></span></span> ${icon('external',14)}</a></div>
    ${experiments.map(([key,title])=>`<section class="observations" data-notes="${key}" aria-label="${title} research">
      <div class="experiment-text">${notes[key]}<a class="more" href="@/data/${key}.csv" download>Download measurements · CSV ${icon('download',16)}</a><a class="more" href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/${key}">Explore the source ${icon('external',16)}</a></div>
      <div class="sources"><div class="eyebrow">Related research</div>${readings[key].map(([url,t,d])=>`<a href="${url}"><strong>${t} ${icon('external',15)}</strong><p>${d}</p>${url.includes('/abs/26')?'<small>2026 preprint</small>':''}</a>`).join('')}</div>
    </section>`).join('')}
  </div>`;
}
