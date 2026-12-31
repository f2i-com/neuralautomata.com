import {labLinks} from './recall-lab-index.mjs';
import {vocab} from '../experiments/phrasing/weights.mjs';
import {benchmark as second} from './phrasing-results.mjs';
import {benchmark as third} from './discourse-results.mjs';
import {benchmark} from './conversation-results.mjs';
import {benchmark as original} from './recall-results.mjs';

export const entry=['recall','Recall 4','Change the wording, resolve conflicting reports and teach Recall when to rethink which sources to trust.'];
const select=(id,label,choices)=>`<label class="trial-select">${label}<select id="${id}">${choices.map(value=>{
  const [v,title]=Array.isArray(value)?value:[value,value];
  return `<option value="${v}">${title}</option>`;
}).join('')}</select></label>`;
const button=(id,title)=>`<button id="${id}" type="button" disabled>${title}</button>`;

export function recallLab(portable=false){
  return `<div id="trial" class="trial trial-recall" aria-busy="true">
    <div class="display">
      <div class="hud"><span id="left">Memory cells</span><span id="right">64 routes × 5 cells</span></div>
      <div class="readings"><canvas id="plot" width="576" height="288" aria-label="A memory grid. The selected route and prediction appear in text."></canvas><span id="startup" role="status">Loading the model…</span></div>
      <div class="key"><span id="grid-key">Eight topic rows · Eight person columns · Five cells per tile</span><br>Gold frame for the selected route · Pink × for missing<br><span id="protection"><b id="maintenance">0 quiet steps</b> · Four copies after each message that teaches a fact</span></div>
      <div id="previous-line" hidden></div>
      <div class="recall-line" aria-live="polite"><span id="question">What do you remember about Mira?</span><b id="prediction">…</b></div>
      <div id="reply" hidden></div>
      <div id="focus-words">Word weights appear after each turn.</div>
      <div class="scrub"><span id="saved">Empty memory</span><span id="counter">Step 0</span></div>
    </div>
    <div class="config">
      <div class="experiment-tag">Cellular language model</div>
      <div class="model-choice"><h2 id="model-name">Recall 4</h2>${button('version','Try Recall 3')}</div>
      <div id="typing">
        <label for="turn">Tell me something or ask a question</label>
        <div class="send-line"><textarea id="turn" rows="2" maxlength="480" autocomplete="off" placeholder="Mira lives in Hobart and works as a nurse." aria-describedby="input-help"></textarea>${button('send','Send')}</div>
        <p id="input-help" role="status">Try “I live in Sydney and work as a chef.” Then ask “What do you remember about me?”</p>
        <div id="clarify" hidden role="group" aria-labelledby="clarify-title">
          <strong id="clarify-title">Which answer should I keep?</strong>
          <div class="answer-options">${button('choice-a','First')}${button('choice-b','Second')}</div>
          ${button('later','I’m not sure · Ask me later')}
        </div>
        <div class="question-actions">${button('disagree','Try a disagreement')}${button('review','Review open questions')}</div>
        <section id="trust-panel" aria-label="Source history">
          <div class="trust-head"><strong id="trust-title">Learning from you</strong>${button('forget-trust','Reset scores')}</div>
          <div id="trust-status" aria-live="polite">
            ${[0,1].map(i=>`<div id="trust-card-${i}"><strong id="trust-name-${i}"></strong><b id="trust-score-${i}"></b><span id="trust-count-${i}"></span></div>`).join('')}
          </div>
          <div id="change-watch" hidden>
            <div id="change-status" role="status"></div>
            <div class="change-track" aria-hidden="true"><i></i><i></i><i></i></div>
          </div>
          <p id="trust-detail"></p>
          <div class="check-controls">
            <button type="button" id="check-pace" disabled aria-describedby="check-help" title="Switch how often Recall asks you to check a suggestion">Early checks</button>
            <span id="check-help">Check after one suggestion</span>
          </div>
          ${button('more-sources','More sources')}
          ${button('new-group','Next group · keep scores')}
        </section>
        <div id="open-tools">
          <div class="usage"><span id="limits">0/8 people · 0/12 values</span>${button('example-next','Fill example')}</div>
          <p>Names and facts stay on this device. Use fictional details.</p>
          <button type="button" id="adopt" hidden>Reuse spellings from Recall 3 · Re-teach facts to verify them</button>
        </div>
      </div>
      <p id="guide">Use the lists below or type a new name and preference.</p>
      <button class="example" id="sample" type="button" disabled>Load a two-person example</button>
      <div class="paired">${select('person','Person',vocab.slice(12,20))}${select('colour','<span id="teach-label">Teach value</span>',['teal',...vocab.slice(20,32).filter(c=>c!=='teal')])}</div>
      <div id="topic-tools">${select('topic','Topic',['preference','city','job','colour','pet','hobby','food'])}</div>
      <div id="wording-tools">${select('wording','Ask with', [['plain','Usual wording'],['before','“Now” at start'],['after','“Now” at end'],['favourite','Favourite colour'],['polite','Could you remind me…']])}</div>
      <div class="trial-actions">${button('teach','Teach')}${button('ask','Ask')}${button('profile','Profile')}</div>
      <div class="visit-actions">${button('visit','New visit')}${button('erase','Clear memory')}</div>
    </div>
    <div class="damage-lab">
      <div class="paired break-test">${select('loss','Erase cells',['50','25','75','100'].map(n=>[n,n+'%']))}${select('pattern','Where',[['scatter','Scattered'],['banks','Columns']])}</div>
      <div class="trial-actions fault">${button('damage','Damage')}${button('repair','Repair')}</div>
      ${button('think','Ask with repair')}
    </div>
    <div class="results">
      <div><span>Next word</span><strong id="value0"><b id="answer">—</b></strong><small id="note0">Ask a question</small></div>
      <div><span>Received</span><strong id="value1">0</strong><small id="note1">statements</small></div>
      <div><span>Missing</span><strong id="value2"><b id="missing">0</b></strong><small id="cell-count">of 320 cells</small></div>
    </div>
    <p class="finding" id="finding" role="status"></p>
  </div>
  ${portable?'<p class="portable-note">SoftN · The memory stays in this player. Clear memory removes it. Ask uses a temporary copy.</p>':''}`;
}

const sources=[
  ['https://proceedings.mlr.press/v89/cao19a.html','Nearly Optimal Adaptive Procedure with Change Detection for Piecewise-Stationary Bandit','Cao and colleagues combine monitoring and restarting an estimate after a detected change. Recall tests a simpler rule based on three explicit checks.'],
  ['https://proceedings.mlr.press/v17/zliobaite11a.html','MOA Concept Drift Active Learning Strategies for Streaming Data','Žliobaitė and colleagues study when to request labels in a changing stream. Recall compares two schedules for checking a source.'],
  ['https://www.mn.uio.no/ifi/english/people/aca/josang/publications/ji2002-bled.pdf','The Beta Reputation System','Jøsang and Ismail describe how positive and negative feedback can update a reputation estimate. Recall uses a discounted count for each source and topic.'],
  ['https://proceedings.mlr.press/v80/cortes18a.html','Online Learning with Abstention','Cortes and colleagues study the cost of declining a prediction. In Recall we count how often you have to settle a disagreement and how many tentative answers are wrong.'],
  ['https://arxiv.org/abs/1612.03969','Tracking the World State with Recurrent Entity Networks','Henaff and colleagues investigated how recurrent memory updates can track entities as a story changes. Recall adds a second address for each topic.'],
  ['https://arxiv.org/abs/2410.10813','LongMemEval','Wu and colleagues include updates and abstention in their assessment of long-term chat memory. We test those abilities on a smaller synthetic task.'],
  ['https://arxiv.org/abs/2402.17753','Evaluating Very Long-Term Conversational Memory of LLM Agents','Maharana and colleagues studied long conversations over multiple sessions. Our controlled stories leave real-world conversation length and complexity open.'],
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
    ${labLinks()}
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
        <div class="recall-tip"><strong>Talk about yourself</strong><p>Try “I live in Sydney and work as a chef. My hobby is chess.” Then ask “What do you remember about me?” The player labels this person You. Use fictional details.</p></div>
        <div class="recall-tip"><strong>Add a topic</strong><p>Send “Mira’s favourite book is Dune.” Ask “What’s her favourite book?” You can name a short custom topic with this pattern. General likes, favourite colour and favourite food are separate topics.</p></div>
        <div class="recall-tip"><strong>Keep a conversation going</strong><p>Ask a question by name before using a pronoun if several people are in focus. Try “What about Niko?” to change person or “And her job?” to change topic. A greeting or “help” shows a fixed suggestion without changing the cells.</p></div>
        <div class="recall-tip"><strong>Change who leads</strong><p>Choose Try a disagreement. Pick Sam for three people. When Recall suggests apple pie, type “Zoe is right”. Keep choosing Zoe in the next two disagreements. Watch the three marks fill up, then see what Recall suggests next.</p></div>
        <div class="recall-tip"><strong>Try both check schedules</strong><p>Use the button under the source scores to switch. With Early checks, move on after a suggestion and Recall asks on the next disagreement for that pair and topic. Fewer checks allows two suggestions. An explicit correction counts immediately in either mode.</p></div>
        <div class="recall-tip"><strong>Leave a question open</strong><p>Say “I’m not sure” or try the next example without confirming a suggestion. Review open questions brings the choices back. To supply a different answer, try “Actually, Ivy likes pears.” Reset scores clears source history across all topics and leaves your facts intact.</p></div>
        <div class="recall-tip"><strong>Try damaging a correction</strong><p>Change Mira’s city. Press Damage, then ask where she lives. Recall 3 and 4 copy each edit through the five cells before you can erase any. Ask with repair works on a temporary copy. Repair saves the changes. If every current copy is gone, you’ll see “Unavailable” until you teach that fact again.</p></div>
        <div class="recall-tip"><strong>Know the limits</strong><p>Use positive statements. Each person and topic can hold one settled answer or two competing claims. Join facts with “and” and finish with one question. The player supports up to eight people, eight shared topics including preference and 64 distinct values including old ones. Names and topics can use four words, values six. Dates, past states, multiple questions and unrestricted conversation are outside this test.</p></div>
        <div class="recall-tip"><strong>Leave and come back</strong><p>New visit and reload clear short context and recent replies. This device keeps readable spelling lists, cells, damage and counters when storage works. Clear memory removes the active version’s data. Zipp and SoftN keep separate memories.</p></div>
        <div class="recall-tip"><strong>Read the grid</strong><p>One tile contains five cells. A new signal enters on the left and moves right. Taller bars show stronger signals. The gold outline marks the strongest route for a single read or write. The model score is the probability of the predicted token. Damage can make an answer wrong even when that score is high.</p></div>
        <div class="recall-tip"><strong>Compare the earlier models</strong><p>Try Recall 3 for a single preference with pronouns, Recall 2 for varied wording or Recall 1 for the original short memory window. Select Use Recall 4 to return. Your data stays separate across versions.</p></div>
        <div class="eyebrow">Related research</div>
        ${sources.map(([url,t,d])=>`<a href="${url}"><strong>${t} ${icon('external',15)}</strong><p>${d}</p></a>`).join('')}
        <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/conversation"><strong>Source and replication guide ${icon('external',15)}</strong></a>
      </div>
    </section>
    <details id="third" class="archive"><summary>Recall 3 results and methods</summary>
      ${third.replace('id="benchmark"','id="benchmark-third"')}
    </details>
    <details id="second" class="archive"><summary>Recall 2 results and methods</summary>
      ${second.replace('id="benchmark"','id="benchmark-second"')}
    </details>
    <details id="original" class="archive"><summary>Original Recall 1 results and methods</summary>
      ${original.replace('id="benchmark"','id="benchmark-original"')}
    </details>
  </div>`;
}
