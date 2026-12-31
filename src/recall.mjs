import {vocab} from '../experiments/phrasing/weights.mjs';
import {benchmark as second} from './phrasing-results.mjs';
import {benchmark} from './discourse-results.mjs';
import {benchmark as original} from './recall-results.mjs';

export const entry=['recall','Recall 3','Teach new names and preferences, link two facts and ask a follow-up with a pronoun. Change the wording to test cellular memory.'];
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
      <div class="key">Newest at top · <span id="grid-key">Taller bars mean a stronger signal. Colours distinguish values.</span><br>Gold frame for the selected column · Pink × for missing</div>
      <div class="recall-line" aria-live="polite"><span id="question">What does Zuri like?</span><b id="prediction">…</b></div>
      <div id="focus-words">Word weights appear after each turn.</div>
      <div class="scrub"><span id="saved">Empty memory</span><span id="counter">Step 0</span></div>
    </div>
    <div class="config">
      <div class="experiment-tag">Cellular language model</div>
      <div class="model-choice"><h2 id="model-name">Recall 3</h2>${button('version','Try Recall 2')}</div>
      <div id="typing">
        <label for="turn">Teach facts or ask a question</label>
        <div class="send-line"><input id="turn" type="text" maxlength="480" autocomplete="off" placeholder="Mira likes teal." aria-describedby="input-help">${button('send','Send')}</div>
        <p id="input-help" role="status">Join facts with “and”. Ask by name, then try “What do they like?”</p>
        <div id="open-tools">
          <div class="usage"><span id="limits">0/8 people · 0/12 values</span>${button('example-next','Fill example')}</div>
          <p>Names and preferences are saved on this device. Use made-up examples.</p>
        </div>
      </div>
      <p id="guide">Use the lists below or type a new name and preference.</p>
      <button class="example" id="sample" type="button" disabled>Load a two-person example</button>
      <div class="paired">${select('person','Person',vocab.slice(12,20))}${select('colour','<span id="teach-label">Teach value</span>',['teal',...vocab.slice(20,32).filter(c=>c!=='teal')])}</div>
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
  ['https://arxiv.org/abs/1603.06393','Incorporating Copying Mechanism in Sequence-to-Sequence Learning','Gu and colleagues studied how neural networks can copy text. Recall 3 uses a simpler spelling table for unfamiliar labels.'],
  ['https://aclanthology.org/D17-1018/','End-to-end Neural Coreference Resolution','Lee and colleagues link mentions in a document. Here we restrict the problem to a single unambiguous person in focus.'],
  ['https://arxiv.org/abs/1502.05698','Towards AI-Complete Question Answering','Weston and colleagues used small generated tasks to study individual skills. Our tests isolate retrieval, updates and follow-up questions.'],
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
        <div class="recall-tip"><strong>Change one preference</strong><p>Load the two-person example. Zuri likes dragon fruit and Niko prefers sea glass. The example asks about Zuri. Now send “They prefer mango sorbet.” Ask “What does Niko like?” to see whether the other fact survived.</p></div>
        <div class="recall-tip"><strong>Try a new name</strong><p>Send “Zoë Chen loves jasmine tea.” Ask “What does she like?” One name in focus is enough for he, she or they. After a sentence about several people, ask by name first. The model makes no guesses about gender.</p></div>
        <div class="recall-tip"><strong>Know the limits</strong><p>Use short positive preferences, one current value per person. Join statements with “and” and finish with one question. The demo recognises a limited range of verbs and wording. Each saved list holds eight people and twelve distinct values, including earlier preferences. A name can use four words and a preference six. Clear memory to free the slots.</p></div>
        <div class="recall-tip"><strong>Leave and come back</strong><p>New visit and reload clear the pronoun context. Names, value spellings, cell numbers, damage and counters stay on this device when storage is available. The spelling lists contain readable text. Each player and version has its own memory. Clear memory removes the active version’s saved state.</p></div>
        <div class="recall-tip"><strong>Read the display</strong><p>A step consumes one token. The gold frame marks the strongest memory column. The score is the probability of the predicted token. Use Damage to erase cells, then Ask with repair to try a temporary fix. Repair changes the saved cells.</p></div>
        <div class="recall-tip"><strong>Compare three versions</strong><p>Use Try Recall 2 to see which words carry the most weight in a single sentence. Select Try Recall 1 and ask a question with “now” at the end to reproduce the original failure. Select Use Recall 3 to return here.</p></div>
        <div class="eyebrow">Related research</div>
        ${sources.map(([url,t,d])=>`<a href="${url}"><strong>${t} ${icon('external',15)}</strong><p>${d}</p></a>`).join('')}
        <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/discourse"><strong>Source and replication guide ${icon('external',15)}</strong></a>
      </div>
    </section>
    <details id="second" class="archive"><summary>Recall 2 results and methods</summary>
      ${second.replace('id="benchmark"','id="benchmark-second"')}
    </details>
    <details id="original" class="archive"><summary>Original Recall 1 results and methods</summary>
      ${original.replace('id="benchmark"','id="benchmark-original"')}
    </details>
  </div>`;
}
