import {vocab} from '../experiments/recall/weights.mjs';
import {benchmark} from './recall-results.mjs';

export const entry=['recall','Recall','Teach a cellular language model a new fact. Ask again after a visit, a rewrite or a memory wipe.'];
const select=(id,label,choices)=>`<label class="trial-select">${label}<select id="${id}">${choices.map(value=>{
  const [v,title]=Array.isArray(value)?value:[value,value];
  return `<option value="${v}">${title}</option>`;
}).join('')}</select></label>`;
const button=(id,title)=>`<button id="${id}" type="button" disabled>${title}</button>`;

export function recallLab(portable=false){
  return `<div id="trial" class="trial trial-recall" aria-busy="true">
    <div class="display">
      <div class="hud"><span id="left">Memory cells</span><span id="right">16 banks × 5 cells</span></div>
      <div class="readings"><canvas id="plot" width="576" height="288" aria-label="Columns of memory with the latest signals at the top. The reading and prediction appear in text."></canvas><span id="startup" role="status">Loading the model…</span></div>
      <div class="key">Newest at top · More bars mean a stronger colour signal<br>Gold frame for the selected column · Pink × for missing</div>
      <div class="recall-line" aria-live="polite"><span id="question">What does Mira like?</span><b id="prediction">…</b></div>
      <div class="scrub"><span id="saved">Empty memory</span><span id="counter">Step 0</span></div>
    </div>
    <div class="config">
      <div class="experiment-tag">Cellular language model</div>
      <h2>Recall</h2>
      <p>Choose a colour and press <strong>Teach</strong>. Start a new visit, then <strong>Ask</strong> what the person likes. Can you change their mind?</p>
      <button class="example" id="sample" type="button" disabled>Load eight example facts</button>
      <div class="paired">${select('person','Person',vocab.slice(12,20))}${select('colour','Teach colour',['teal',...vocab.slice(20).filter(c=>c!=='teal')])}</div>
      <div class="trial-actions">${button('teach','Teach')}${button('ask','Ask')}</div>
      <div class="visit-actions">${button('visit','New visit')}${button('erase','Clear memory')}</div>
      ${select('wording','Ask with', [['plain','Usual wording'],['before','“Now” at start'],['after','“Now” at end']])}
      <div class="paired break-test">${select('loss','Erase cells',['50','25','75','100'].map(n=>[n,n+'%']))}${select('pattern','Where',[['scatter','Scattered'],['banks','Columns']])}</div>
      <div class="trial-actions fault">${button('damage','Damage')}${button('repair','Repair')}</div>
      ${button('think','Ask with repair')}
    </div>
    <div class="results">
      <div><span>Next word</span><strong id="value0"><b id="answer">—</b></strong><small id="note0">Ask a question</small></div>
      <div><span>Taught</span><strong id="value1">0</strong><small id="note1">statements</small></div>
      <div><span>Missing</span><strong id="value2"><b id="missing">0</b></strong><small>of 80 cells</small></div>
    </div>
    <p class="finding" id="finding" role="status"></p>
  </div>
  ${portable?'<p class="portable-note">SoftN · The memory stays in this player. Clear memory removes it. Ask uses a temporary copy.</p>':''}`;
}

const sources=[
  ['https://distill.pub/2020/growing-ca/','Growing Neural Cellular Automata','Mordvintsev and colleagues explored how a local rule can grow and repair a pattern. Here the cells carry word vectors.'],
  ['https://arxiv.org/abs/1610.06258','Using Fast Weights to Attend to the Recent Past','Ba and colleagues studied a memory that can change on a different timescale from the trained weights.'],
  ['https://arxiv.org/abs/1706.03762','Attention Is All You Need','Vaswani and colleagues introduced the Transformer. Our small decoder sees only the current token and its past.'],
  ['https://arxiv.org/abs/1406.1078','Learning Phrase Representations using RNN Encoder–Decoder','Cho and colleagues introduced a gated recurrent unit. Its hidden vector serves as the GRU’s memory here.']
];

export function recallPage(icon,header){
  return `<div class="wrap patterns">${header}
    ${recallLab()}
    <div class="lab-credit">
      <a href="#benchmark">See the benchmark ${icon('down',15)}</a>
      <a href="@/softn/index.html#recall">Run in SoftN ${icon('right',15)}</a>
      <a download href="@/downloads/recall.softn">Download for SoftN ${icon('download',15)}</a>
      <a href="https://www.zipp.org/">Powered by ZIPP <span id="processor"></span> ${icon('external',14)}</a>
    </div>
    <section class="observations" aria-label="Recall research">${benchmark}
      <div class="sources">
        <div class="eyebrow">Try it yourself</div>
        <div class="recall-tip"><strong>Leave and come back</strong><p>New visit clears the short context. You can also reload. This page saves numbers for the cells, damage and counters in this browser. SoftN keeps a separate copy. Use Clear memory in each to remove its saved state.</p></div>
        <div class="recall-tip"><strong>Read the display</strong><p>Each step is one token. A blue dash indicates a word other than a colour. The percentages above the grid show the strongest write gate or read weight. The score beneath the prediction is the probability the model gave that word. It can be confidently wrong.</p></div>
        <div class="recall-tip"><strong>Move one word</strong><p>Load the examples. Ask about Mira with “Now” at the start, then again with it at the end. The stored cells stay the same. Does the answer change?</p></div>
        <div class="recall-tip"><strong>Decide when to stop</strong><p>Clear memory, load the examples and pick Jude. Damage 50% of the cells at random. Compare <b>Ask</b> with <b>Ask with repair</b>. The second option tries copying neighbours on a temporary grid before it answers again. <b>Repair</b> changes the saved cells directly.</p></div>
        <div class="eyebrow">Related research</div>
        ${sources.map(([url,t,d])=>`<a href="${url}"><strong>${t} ${icon('external',15)}</strong><p>${d}</p></a>`).join('')}
        <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/recall"><strong>Source and replication guide ${icon('external',15)}</strong></a>
      </div>
    </section>
  </div>`;
}
