import {vocab} from '../experiments/phrasing/weights.mjs';
import {benchmark} from './phrasing-results.mjs';
import {benchmark as original} from './recall-results.mjs';

export const entry=['recall','Recall 2','Teach a colour in your own words. Change the wording, ask again and compare two generations of cellular memory.'];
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
      <div id="focus-words">Word weights appear after each turn.</div>
      <div class="scrub"><span id="saved">Empty memory</span><span id="counter">Step 0</span></div>
    </div>
    <div class="config">
      <div class="experiment-tag">Cellular language model</div>
      <div class="model-choice"><h2 id="model-name">Recall 2</h2>${button('version','Try Recall 1')}</div>
      <div id="typing">
        <label for="turn">Write a fact or ask a question</label>
        <div class="send-line"><input id="turn" type="text" maxlength="240" autocomplete="off" placeholder="Teal is Mira’s favourite colour." aria-describedby="input-help">${button('send','Send')}</div>
        <p id="input-help" role="status">Try “Mira loves teal.” Then ask “What does Mira like now?”</p>
      </div>
      <p>Or choose a person and colour. Press <strong>Teach</strong>, then <strong>Ask</strong>.</p>
      <button class="example" id="sample" type="button" disabled>Load eight example facts</button>
      <div class="paired">${select('person','Person',vocab.slice(12,20))}${select('colour','Teach colour',['teal',...vocab.slice(20,32).filter(c=>c!=='teal')])}</div>
      ${select('wording','Ask with', [['plain','Usual wording'],['before','“Now” at start'],['after','“Now” at end'],['favourite','Favourite colour'],['polite','Could you remind me…']])}
      <div class="trial-actions">${button('teach','Teach')}${button('ask','Ask')}</div>
      <div class="visit-actions">${button('visit','New visit')}${button('erase','Clear memory')}</div>
    </div>
    <div class="damage-lab">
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
  ['https://arxiv.org/abs/1606.03126','Key-Value Memory Networks for Directly Reading Documents','Miller and colleagues separated the information used to look up a memory from the information it returns. Recall 2 learns two word weightings for these roles.'],
  ['https://arxiv.org/abs/1503.08895','End-To-End Memory Networks','Sukhbaatar and colleagues studied attention over memory in question answering and language modelling.'],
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
        <div class="recall-tip"><strong>Try a new sentence</strong><p>Send “Teal is Mira’s favourite colour.” Then send “Mira now likes orange.” Try asking “Could you remind me which colour Mira likes best?”</p><p>Use one person per sentence. The person and colour lists show all the supported names and colours. Both “favorite color” and “favourite colour” work.</p></div>
        <div class="recall-tip"><strong>See which words mattered</strong><p>For a statement, Key shows the word with the strongest influence on the memory address. Value shows the word with the strongest influence on what gets stored. Each percentage is that word’s share of the corresponding weighted average.</p></div>
        <div class="recall-tip"><strong>Leave and come back</strong><p>New visit clears the short context. You can also reload. This page saves numbers for the cells, damage and counters in this browser. Each version has separate saved cells, as does SoftN. Select Recall 1 to revisit your original data. Clear memory removes only the active version’s saved state.</p></div>
        <div class="recall-tip"><strong>Read the display</strong><p>Each step is one token. A blue dash indicates a word other than a colour. The percentages above the grid show the strongest write gate or read weight. The score beneath the prediction is the probability the model gave that word. It can be confidently wrong.</p></div>
        <div class="recall-tip"><strong>Recreate the old failure</strong><p>Use the same Teach settings in each version. Ask with “Now” at the end. A question runs on a copy so you can change the wording without writing back to memory.</p></div>
        <div class="recall-tip"><strong>Decide when to stop</strong><p>Clear memory, load the examples and pick Jude. Damage 50% of the cells at random. Compare <b>Ask</b> with <b>Ask with repair</b>. The second option tries copying neighbours on a temporary grid before it answers again. <b>Repair</b> changes the saved cells directly.</p></div>
        <div class="eyebrow">Related research</div>
        ${sources.map(([url,t,d])=>`<a href="${url}"><strong>${t} ${icon('external',15)}</strong><p>${d}</p></a>`).join('')}
        <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/phrasing"><strong>Source and replication guide ${icon('external',15)}</strong></a>
      </div>
    </section>
    <details id="original" class="archive"><summary>Original Recall 1 results and methods</summary>
      ${original.replace('id="benchmark"','id="benchmark-original"')}
    </details>
  </div>`;
}
