import {readFileSync} from 'node:fs';
import {table} from './followup-notes.mjs';

const read=path=>readFileSync(new URL('../experiments/'+path,import.meta.url),'utf8');
const {seeds,models,cpu,vocabulary}=JSON.parse(read('phrasing/protocol.json'));
const forms=JSON.parse(read('phrasing/phrases.json'));
const labels={cellular:'Recall 2',transformer:'Transformer',gru:'GRU',uniform:'Equal weights',window:'Old rule retrained'};

// Generated CSV files have one record per line. The three phrase columns
// in probes.csv are JSON-quoted strings and only the counts are displayed.
function csv(name){
  const [head,...rows]=read(name+'.csv').trim().split(/\r?\n/);
  const fields=head.split(',');
  return rows.map(line=>{
    const values=line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    if(values.length!==fields.length)throw Error('Invalid row in '+name);
    return Object.fromEntries(fields.map((key,i)=>[key,values[i]]));
  });
}
const results=csv('phrasing/measurements'),costs=csv('phrasing/costs');
const stress=csv('recall/stress'),damage=csv('phrasing/robustness'),original=csv('recall/lesions');
const probes=csv('phrasing/probes');
const sum=(rows,field)=>rows.reduce((a,r)=>a+Number(r[field]),0);
function mean(rows,field){
  const n=sum(rows,field);
  if(!Number.isFinite(n)||rows.length!==seeds.length||seeds.some(seed=>!rows.some(r=>+r.seed===seed)))
    throw Error('Incomplete Recall results for '+field);
  return n/rows.length;
}
const count=n=>n.toLocaleString('en-US');
const pct=x=>x===0||x===1?x*100+'%':(x*100).toFixed(2)+'%';
const score=(key,test,field='accuracy')=>mean(results.filter(r=>r.key===key&&r.case===test),field);
const recall=(test,field)=>score('cellular',test,field);
const rate=(key,test)=>pct(score(key,test));
const old=test=>pct(mean(stress.filter(r=>r.key==='cellular'&&r.case===test),'accuracy'));
const cost=(key,field)=>mean(costs.filter(r=>r.key===key&&r.case==='both_64'),field);
const half=rows=>rows.filter(r=>r.pattern==='scatter'&&+r.percent===50);
const repaired=(mode,policy,field='accuracy')=>pct(mean(half(damage).filter(r=>r.mode===mode&&r.policy===policy),field));
const previous=limit=>pct(mean(half(original).filter(r=>+r.repair_limit===limit),'accuracy'));
const total=count(sum(probes,'cases'));

export const benchmark=`<div id="benchmark" class="experiment-text">
  <h3>What does Mira like now?</h3>
  <p>One extra word used to break Recall. Adding “now” just before the question mark dropped its score to ${old('now_before_question_mark')}. On the same questions, <strong>Recall 2 scored ${rate('cellular','now_before_question_mark')}</strong>. We also tried “Mira now likes blue” in place of “Now Mira likes blue”. When both updates used this word order, accuracy rose from ${old('updates_after_name')} to ${rate('cellular','updates_after_name')}.</p>
  <p>The original model looked two words back for the name. Recall 2 learns two ways to weight words across a whole sentence. One mixture controls which memory columns to use and the other supplies the value to store. A full stop triggers a write and a question mark triggers a read. We built in these punctuation rules and gave each name a distinct starting memory route.</p>
  <h3>Can it answer unfamiliar questions?</h3>
  <p>We trained on ${forms.TRAIN_FACTS.length} ways to state a preference and ${forms.TRAIN_QUESTIONS.length} ways to ask about it. We reserved ${forms.TEST_FACTS.length} more statements and ${forms.TEST_QUESTIONS.length} more questions for testing. “New” means a different arrangement of familiar words. The eight names and twelve colours stayed the same.</p>
  ${table(['Accuracy','Parameters','New question','New facts','Both new'],models.map(key=>[
    labels[key],count(score(key,'both_0','params')),...['new_questions_0','new_facts_0','both_0'].map(test=>rate(key,test))
  ]))}
  <p>Each score averages ${recall('both_0','n')} generated stories across training seeds ${seeds.join(', ')}. Two people changed their minds. Half the questions concerned a change. Every model chose its next word from all ${vocabulary} tokens before seeing the answer. With its memory cleared before the question, Recall 2 scored ${pct(recall('both_0','cold_accuracy'))} on “Both new”.</p>
  <p>We retrained the old local rule on the same varied sentences and larger vocabulary. It reached ${rate('window','both_0')} on “Both new”. Giving every word equal weight in both mixtures reached ${rate('uniform','both_0')}. The simple average worked well here. Word order cannot change either mixture, which limits what the memory can distinguish. This test covers one positive preference per sentence and leaves out negation and open conversation.</p>
  <h3>How long does a fact last?</h3>
  <p>We kept both kinds of wording unfamiliar and inserted up to 64 statements about other people before asking. The longest set ranged from ${recall('both_64','min_tokens')} to ${recall('both_64','max_tokens')} tokens. Perplexity measures surprise across the whole story. Lower is better.</p>
  ${table(['Extra facts','0','16','64','Perplexity at 64'],models.map(key=>[
    labels[key],...['both_0','both_16','both_64'].map(test=>rate(key,test)),score(key,'both_64','perplexity').toFixed(2)
  ]))}
  <p>The GRU had the lowest perplexity on the longest stories despite missing most colour questions. The three main models have similar parameter counts and different memory budgets. We used the same generated training batches per seed, 2,000 steps and extra weight on the answer.</p>
  ${table(['CPU cost','ms/token','State (B)','Peak (B)'],models.map(key=>[
    labels[key],cost(key,'median_ms_per_token').toFixed(4),count(cost(key,'state_bytes')),count(cost(key,'peak_bytes'))
  ]))}
  <p>For timing we used the first example from the longest set (${cost('cellular','tokens')} tokens) on one CPU thread (${cpu}). Times average each seed’s median of five warm runs in PyTorch. State counts retained tensor bytes. Peak counts live tensors between operations. Both exclude weights, input, fixed buffers, allocator overhead and hidden workspaces.</p>
  <h3>What happens if we erase half the cells?</h3>
  <p>In a separate test we erased half the cells at random just before the question. Repair copies from surviving neighbours in the same column for up to four rounds.</p>
  ${table(['50% erased','Before repair','After repair'],[
    ['Recall 1 · original wording',previous(0),previous(4)],
    ['Recall 2 · original wording',repaired('original','none'),repaired('original','full')],
    ['Recall 2 · both new',repaired('both','none'),repaired('both','full')]
  ])}
  <p>With the original stories and identical damage, Recall 2 recovered fewer answers. It writes at the full stop, one token later than Recall 1 in these stories. That leaves the newest change in just one cell per column. After repair, Recall 2 gave the old colour on ${repaired('original','full','stale_rate')} of questions about a change.</p>
  <p>We also checked the demo’s portable JavaScript using ${total} single-person trials. It got ${count(sum(probes,'initial_correct'))} initial answers and ${count(sum(probes,'rewrite_correct'))} replacements right. These tests paired each reserved statement with one reserved question and tried every name and colour.</p>
  <p><a download href="@/downloads/recall.zip">Download the research kit</a> or read the <a href="#original">original benchmark</a>. Individual CSV files cover <a download href="@/data/phrasing-measurements.csv">wording</a>, <a download href="@/data/phrasing-costs.csv">CPU costs</a>, <a download href="@/data/phrasing-robustness.csv">repair</a> and <a download href="@/data/phrasing-probes.csv">demo trials</a>.</p>
</div>`;
