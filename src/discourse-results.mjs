import {readFileSync} from 'node:fs';
import {table} from './followup-notes.mjs';

const read=file=>readFileSync(new URL('../experiments/discourse/'+file,import.meta.url),'utf8');
const {seeds,models,cpu,cases}=JSON.parse(read('protocol.json'));
const labels={cellular:'Recall 3',transformer:'Transformer',gru:'GRU',no_focus:'No focus',pilot:'First attempt'};

// The four generated files contain only numeric fields and simple labels.
function csv(name,expected){
  const [head,...lines]=read(name+'.csv').trim().split(/\r?\n/);
  const fields=head.split(',');
  if(lines.length!==expected)throw Error('Missing rows in '+name);
  return lines.map(line=>{
    const values=line.split(',');
    if(values.length!==fields.length)throw Error('Bad row in '+name);
    return Object.fromEntries(fields.map((key,i)=>[key,values[i]]));
  });
}
const results=csv('measurements',cases.length*seeds.length*models.length);
const costs=csv('costs',90),probes=csv('probes',16),damage=csv('robustness',180);
const sum=(rows,field)=>rows.reduce((n,r)=>n+Number(r[field]),0);
function mean(rows,field){
  const n=sum(rows,field);
  if(!Number.isFinite(n)||rows.length!==seeds.length||seeds.some(s=>!rows.some(r=>+r.seed===s)))
    throw Error('Incomplete measurements for '+field);
  return n/rows.length;
}
const long='follow_write_64';
const metric=(key,test,field='accuracy')=>mean(results.filter(r=>r.key===key&&r.case===test),field);
const latency=(key,field)=>mean(costs.filter(r=>r.key===key&&r.case===long),field);
const restored=policy=>mean(damage.filter(r=>r.pattern==='scatter'&&+r.percent===50&&r.mode==='both'&&r.policy===policy),'accuracy');
const pct=x=>x===1||x===0?x*100+'%':(100*x).toFixed(2)+'%';
const rate=(key,test)=>pct(metric(key,test));
const count=n=>n.toLocaleString('en-US');
const n=sum(probes,'cases');
const total=prefix=>['named','pronoun_read','pronoun_write','neighbour'].reduce((a,k)=>a+sum(probes,prefix+k+'_correct'),0);
export const benchmark=`<div id="benchmark" class="experiment-text">
  <h3>Who does “they” mean?</h3>
  <p>Zuri likes dragon fruit and Niko prefers sea glass. Ask about Zuri, then say “They now like mango sorbet.” Which person should change? Our first model often chose the last preference it saw. We added examples where a question brings an earlier person back into focus.</p>
  <p>On follow-up questions after 64 extra facts, accuracy rose from ${rate('pilot','follow_64')} to <strong>${rate('cellular','follow_64')}</strong>. When the changes themselves also used pronouns, Recall 3 scored <strong>${rate('cellular',long)}</strong>.</p>
  <h3>How we tested the models</h3>
  <p>Eight people start with a preference each. Two change their minds. We restate each old preference immediately before changing it. In the last test, 64 facts about other people intervene before the questions. A question names a person, then a second question uses a pronoun. The model receives no answer to the first question.</p>
  ${table(['Model','Parameters','Names only','Pronoun edit','Follow-up'],models.map(k=>[
    labels[k],count(metric(k,long,'params')),...['named_0','write_0','follow_0'].map(t=>rate(k,t))
  ]))}
  <p>These three tests have no extra facts. “Pronoun edit” uses pronouns for the changes and asks by name. “Follow-up” uses names for the changes and ends with a pronoun question. On the earlier Recall 2 test with unfamiliar wording and 64 extra facts, Recall 3 scored ${rate('cellular','both_64')}. The next table combines pronoun edits with follow-up questions.</p>
  ${table(['Edit + follow-up','No delay','64 extra facts','Perplexity at 64'],models.map(k=>[
    labels[k],rate(k,'follow_write_0'),rate(k,long),metric(k,long,'perplexity').toFixed(2)
  ]))}
  <p>Each score averages 512 generated stories across three training seeds. The question concerns a changed preference in half the stories. We held out the wording of the main statements and final questions. All models see the same encoded prompts. The first attempt trained without follow-up questions. “No focus” retrained the cellular model without its short-term vector. Clearing the entire history before the final question reduced Recall 3 to ${pct(metric('cellular',long,'cold_accuracy'))}.</p>
  <p>Perplexity measures how surprising the whole story was, with lower scores indicating better predictions. The GRU did best on that measure. These small models have different state sizes and built-in hints. This is a test of preference recall within a limited grammar.</p>
  <h3>Can it remember words it never trained on?</h3>
  <p>The demo recognises short preference clauses and splits joined facts. It gives names and values separate numbered slots, so “Māia Rangi” and “hibiscus tea” can each occupy one token. The two lists keep the spellings. The neural cells learn which slots belong together, and the app copies out the predicted phrase. This supports new labels without learning their meanings.</p>
  <p>We ran ${count(n)} conversations through the portable model and text parser. Three people received different preferences. We changed the order, joined or separated facts and used familiar or new labels. The person in the middle was the one we asked about. We checked their answer by name, repeated it with a pronoun, made a pronoun edit and checked a neighbour.</p>
  ${table(['Demo test','Correct','Accuracy'],[
    ['All four questions',total(''),4*n],
    ['Cells cleared',total('zero_'),4*n],
    ['Pronoun question',sum(probes,'pronoun_read_correct'),n],
    ['Focus cleared',sum(probes,'no_focus_read_correct'),n],
    ['Ambiguity flagged',sum(probes,'ambiguous_rejected'),sum(probes,'ambiguous_cases')]
  ].map(([k,a,b])=>[k,count(a)+' / '+count(b),pct(a/b)]))}
  <p>The demo uses seed 71. An explicit name refreshes a short neural memory. Pronoun-only turns reuse that focus to prevent drift. The grammar blocks ambiguous references and marks a pronoun with one token. The neural model has to recover the person. The earlier tables measure the underlying model on longer token streams without these interface safeguards.</p>
  <h3>Time, memory and damage</h3>
  ${table(['CPU cost','ms/token','State (B)','Peak (B)'],models.slice(0,3).map(k=>[
    labels[k],latency(k,'median_ms_per_token').toFixed(4),count(latency(k,'state_bytes')),count(latency(k,'peak_bytes'))
  ]))}
  <p>For the same ${latency('cellular','tokens')}-token example, we averaged three medians of five warm, single-threaded runs on a ${cpu}. Bytes count retained tensors and peak live tensor storage, excluding weights, inputs, fixed buffers, internal workspaces and text processing.</p>
  <p>On the earlier wording test with half the cells randomly erased, full repair improved accuracy from ${pct(restored('none'))} to ${pct(restored('full'))}. A surviving cell can carry an older preference. A high score can still accompany a wrong answer.</p>
  <p><a download href="@/downloads/recall.zip">Download the research kit</a> with all 15 new checkpoints, earlier models, the SoftN app and replay scripts. Separate CSV files cover <a download href="@/data/discourse-measurements.csv">accuracy</a>, <a download href="@/data/discourse-costs.csv">CPU costs</a>, <a download href="@/data/discourse-probes.csv">demo tests</a> and <a download href="@/data/discourse-robustness.csv">damage</a>.</p>
</div>`;
