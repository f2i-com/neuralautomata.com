import {readFileSync} from 'node:fs';
import {table} from './followup-notes.mjs';

const read=f=>readFileSync(new URL('../experiments/'+f,import.meta.url),'utf8');
const {models,seeds,cases,cpu}=JSON.parse(read('conversation/protocol.json'));
const titles={cellular:'Recall 4',transformer:'Transformer',gru:'GRU',one_topic:'One topic'};
function csv(f,n){
  const [header,...lines]=read(f+'.csv').trim().split(/\r?\n/);
  const fields=header.split(',');
  if(lines.length!==n)throw Error('Missing data in '+f);
  return lines.map(line=>{
    const row=line.split(',');
    if(row.length!==fields.length)throw Error('Malformed measurement in '+f);
    return Object.fromEntries(fields.map((key,i)=>[key,row[i]]));
  });
}
const measurements=csv('conversation/measurements',models.length*seeds.length*cases.length);
const old=csv('discourse/measurements',330),damage=csv('conversation/robustness',180);
const cost=csv('conversation/costs',60),demo=csv('conversation/probes',8),rule=csv('conversation/lookup',20);
const quiet=csv('conversation/quiet',seeds.length*23);
const [clarification]=csv('conversation/clarifications',33);
if(['topic','layout','first_style'].some(k=>clarification[k]!=='all'))
  throw Error('Missing pooled clarification results');
const sum=(rows,k)=>rows.reduce((s,r)=>s+Number(r[k]),0);
function mean(rows,k){
  if(rows.length!==seeds.length||seeds.some(s=>!rows.some(r=>+r.seed===s))||!Number.isFinite(sum(rows,k)))
    throw Error('Missing seed or invalid '+k);
  return sum(rows,k)/seeds.length;
}
const metric=(model,probe,f='accuracy',source=measurements)=>mean(source.filter(r=>r.key===model&&r.case===probe),f);
const known=['changed','second','sibling','neighbour'];
const rate=(k,condition,probes=known,field='accuracy')=>probes.reduce((s,p)=>s+metric(k,condition+'_'+p,field),0)/probes.length;
const pct=x=>x===0||x===1?x*100+'%':(100*x).toFixed(2)+'%';
const count=n=>Math.round(n).toLocaleString('en-US');
function replies(key,total='disputes'){
  const n=Number(clarification[key]),outOf=Number(clarification[total]);
  if(!Number.isInteger(n)||!Number.isInteger(outOf)||n<0||n>outOf||outOf<1)
    throw Error('Invalid clarification count for '+key);
  return count(n)+' / '+count(outOf);
}
const timing=(k,f)=>metric(k,'delay_changed',f,cost);
const lesion=(probe,policy)=>pct(mean(damage.filter(r=>r.case===probe&&r.pattern==='scatter'&&+r.percent===50&&r.policy===policy),'accuracy'));
const trials=sum(demo,'cases');
const hit=k=>count(sum(demo,k));
const delayN=known.length*seeds.length*metric('cellular','delay_changed','n');
const nHits=rate('cellular','delay')*delayN;
function recovery(step,pattern='scatter',percent=50){
  const rows=quiet.filter(r=>r.case==='second'&&+r.step===step&&r.pattern===pattern&&+r.percent===percent);
  const n=mean(rows,'n')*seeds.length;
  const latest=sum(rows,'latest'),stale=sum(rows,'stale'),other=sum(rows,'other');
  const answered=sum(rows,'answered'),correct=sum(rows,'answered_correct'),lost=sum(rows,'unavailable');
  if(!n||latest+stale+other!==n||answered+lost!==n||correct>answered)throw Error('Inconsistent quiet step data');
  return {n,latest,stale,other,answered,correct,lost,coverage:pct(answered/n),
    answeredAccuracy:answered?pct(correct/answered):'—'};
}
const shifts=[0,1,2,3,4].map(step=>recovery(step)),full=shifts[4];
const limits=[0,25,50,75,100].map(p=>[p+'%',recovery(4,'scatter',p),recovery(4,'banks',p)]);
export const benchmark=`<div id="benchmark" class="experiment-text">
  <h3 id="clarification">What happens when two people disagree?</h3>
  <p>Start a fresh conversation. Send “Zoe says Mira lives in Hobart.” Then send “Sam says Mira lives in Perth.” Try <strong>“I’m not sure”</strong> and ask “Where does Mira live?” Both options should return. Reply “the second one” or give a new answer such as “Actually, Mira lives in Darwin.” Repeat Zoe’s report and ask again.</p>
  <p>Recall keeps up to two competing answers for the same person and topic. The network reads each answer from cells. A rule from the <a href="@/experiments/recall-contradiction/index.html">Contradiction lab</a> flags the disagreement. You decide which answer to keep. Later reports cannot overwrite your choice, but you can correct it again.</p>
  <p>In ${count(clarification.dialogs)} scripted conversations, Recall asked about <strong>${count(clarification.asked)} of ${count(clarification.disputes)} disagreements</strong>. Across ${count(clarification.controls)} first reports and agreements, it asked ${+clarification.false_prompts===0?'no':count(clarification.false_prompts)} unnecessary questions. Each conversation had two open questions, either about one person or about two different people.</p>
  ${table(['What we checked','Count'],[
    ['Both answers matched their reporters',replies('correct_sources')],
    ['“I’m not sure” left both options open',replies('uncertainty_preserved','dialogs')],
    ['Both options returned after reload',replies('reopened')],
    ['Correct immediately after your reply',replies('resolved')],
    ['Correct after saving and reloading',replies('reloaded')],
    ['Correct after a later report',replies('late_kept')],
    ['Correct if the latest report always wins',replies('arrival_correct')]
  ])}
  <p>Half the later reports repeated a rejected answer. That explains the score for always taking the latest report. This comparison tests a rule. The model weights stayed fixed, and Recall did not learn which reporters to trust. The scripts assume one current answer per topic, even for preferences.</p>
  <p>After we erased half the cells at random and ran repair, Recall gave ${count(clarification.scatter_correct)} correct answers and marked ${count(clarification.scatter_unavailable)} unavailable. After complete erasure it marked ${count(clarification.full_unavailable)} unavailable. Each disputed topic uses an extra 960 bytes for the alternative plus metadata. The original model benchmarks below exclude this extra storage and test different tasks.</p>
  <p>Download the <a download href="@/data/conversation-clarifications.csv">clarification results</a> or <a download href="@/data/conversation-clarification-trials.csv">individual conversation results</a>.</p>
  <h3>When Mira moves, does she keep her job?</h3>
  <p>Mira lives in Hobart, works as a nurse and has a dog called Pip. She moves to Perth. A memory with one entry per person can lose her job and her dog when it records the move. Recall 4 gives each fact two coordinates, a person and a topic.</p>
  <p>After 64 more statements, Recall 4 answered <strong>${count(nHits)} of ${count(delayN)} questions about known facts correctly</strong>. All ${count(delayN-nHits)} errors were on a different topic belonging to the same person as a correction.</p>
  <h3>Try a conversation</h3>
  <p>Load the example and send “She moved to Perth.” Ask “What does she do for work?” Then ask “Where does Mira live?” and “What about Niko?” The last question carries the topic forward. Select Mira and press <strong>Profile</strong> to check everything the model can retrieve for her.</p>
  <p>The grammar recognises a range of short English statements. It gives names, topics and values separate spelling lists. The network reads a value for a person and topic, or predicts “Unknown”. A dispute requires a second read for the alternative. A profile runs one question per topic. The app puts those answers into sentence templates. This tests conversational memory within a limited grammar.</p>
  <h3>Known facts and missing facts</h3>
  <p>Each story has four people and three topics. We leave one fact out and change two others. The four known questions concern the two corrections, a different detail for the first person and the same topic for a third person. A fifth question asks for the missing fact.</p>
  ${table(['Model','Parameters','Direct','Follow-up','64 extra facts'],models.map(k=>[
    titles[k],count(metric(k,'direct_changed','params')),...['direct','reference','delay'].map(c=>pct(rate(k,c)))
  ]))}
  <p>The table counts known answers only. Direct questions and changes use names. Follow-ups use pronouns for edits and end with a pronoun question after a named question. The named question receives no answer in the input. In the last column we added 64 statements before this pair of questions. Every condition uses 512 stories per training seed, with the same stories across three seeds.</p>
  ${table(['After 64 facts','Corrections','Other detail','Other person','Missing fact'],models.map(k=>[
    titles[k],...['changed second','sibling','neighbour','missing'].map(p=>pct(rate(k,'delay',p.split(' '))))
  ]))}
  <p>“Missing fact” measures correct refusals. The Transformer predicted “Unknown” on ${pct(rate('transformer','delay',known,'unknown')/512)} of questions that <em>did</em> have answers. The GRU did so on ${pct(rate('gru','delay',known,'unknown')/512)}. These very small baselines often learned to decline. The one-topic control uses the same number of parameters as Recall 4 but sends every topic to the same row.</p>
  <p>We also tried a simple dictionary keyed by person and topic. It got ${count(sum(rule,'correct'))} of ${count(sum(rule,'n'))} structured questions right, including the six-topic test. It runs only as a benchmark. The result shows how much structure the input rules already provide.</p>
  <h3>Did the extra capacity cost anything?</h3>
  <p>On the previous raw wording test with pronoun changes, a follow-up and 64 intervening statements, accuracy fell from ${pct(metric('cellular','follow_write_64','accuracy',old))} for Recall 3 to ${pct(metric('cellular','follow_write_64'))} for Recall 4. We changed the vocabulary, memory layout and training mixture together. The result cannot isolate the cause.</p>
  ${table(['CPU cost','ms/token','State (B)','Peak (B)'],models.slice(0,3).map(k=>[
    titles[k],timing(k,'median_ms_per_token').toFixed(4),count(timing(k,'state_bytes')),count(timing(k,'peak_bytes'))
  ]))}
  <p>We used the same ${timing('cellular','tokens')}-token prompt, one CPU thread on a ${cpu} and five warm passes per seed. Timings average the three medians. The byte counts exclude weights, fixed buffers, input, allocator overhead, internal workspaces and the text interface. Matching parameter counts still leaves very different memory budgets and routing assumptions.</p>
  <h3>Can the parser and model work together?</h3>
  <p>We tested ${count(trials)} scripted conversations through the parser and portable model from seed 71, including ${hit('first_person_cases')} first-person cases. Each conversation has nine questions. The table shows the original results without the repair guard.</p>
  ${table(['Parser and model','Successful cases'],[
    ['All nine answers correct',hit('all_correct')+' / '+count(trials)],
    ['Same person, unchanged topic',hit('unchanged_correct')+' / '+count(trials)],
    ['Unknown after clearing cells',hit('empty_unknown')+' / '+count(trials)],
    ['Switched topic, other answer',hit('swapped_alternate')+' / '+count(trials)]
  ])}
  <p>Clearing the cells left the spelling lists intact. Switching the topic changed only one input token. Repeating these tests with the guard gave the same counts.</p>
  <h3>Why did repair miss the latest edit?</h3>
  <p>In the original test we erased half the cells immediately after a correction. Only the first cell in its column held the new value. Repair could copy an old value back. These raw results predate the guard.</p>
  ${table(['50% erased at random','No repair','Full repair','Ask with repair'],['changed','second'].map((p,i)=>[
    i?'Latest edit':'Earlier edit',...['none','full','adaptive'].map(k=>lesion(p,k))
  ]))}
  <p>The original “Ask with repair” stopped at a high score, even for “Unknown”. That could end the search too soon.</p>
  <h3 id="quiet">Can four quiet steps protect a correction?</h3>
  <p>After the last edit in a message, the player holds the top row still. Each quiet step copies the first four rows into the rows immediately below them. Four steps spread the correction to all five cells in its column without adding words.</p>
  <p>We replayed the same 512 stories and random masks across three training seeds. Each row below counts ${count(full.n)} predictions after 50% scattered damage and full repair. “Old value” means the answer from before the correction.</p>
  ${table(['Quiet steps','Latest value','Old value','Other'],shifts.map((r,i)=>[
    i,count(r.latest)+' ('+pct(r.latest/r.n)+')',count(r.stale),count(r.other)
  ]))}
  <p>The guard checks the revision of each copy. If the selected column loses all current copies, the guard reports “Unavailable”. The model can still predict “Unknown” for a fact it has never seen.</p>
  <p>At four steps, the guard withheld ${count(full.lost)} results and answered ${count(full.answered)} questions. That gives <strong>${full.coverage} coverage</strong>. Among the answers given, ${count(full.correct)} were correct (${full.answeredAccuracy}).</p>
  ${table(['Cells erased','Coverage with scattered loss','Coverage with whole columns lost'],limits.map(([p,a,b])=>[
    p,a.coverage,b.coverage
  ]))}
  <p>Copies in the same column cannot protect against losing that column. With every column gone, no questions were answered, so there is no accuracy to report. These tests assume the revision records survive.</p>
  <p>The guard adds 1,856 bytes for 64 column revisions, 320 copy revisions and 320 validity flags, plus a quiet step counter. The existing damage mask uses 320 bytes. The CPU measurements above exclude the extra storage and time.</p>
  <p>Download the <a download href="@/data/conversation-quiet.csv">quiet step summary</a> and <a download href="@/data/conversation-quiet-trials.csv">${count(sum(quiet,'n'))} individual predictions</a>.</p>
  <p><a download href="@/downloads/recall.zip">Download the research kit</a> for all four versions, replay scripts and the SoftN app. CSV downloads cover <a download href="@/data/conversation-measurements.csv">accuracy</a>, <a download href="@/data/conversation-probes.csv">conversations</a>, <a download href="@/data/conversation-costs.csv">CPU costs</a>, <a download href="@/data/conversation-robustness.csv">damage</a> and the <a download href="@/data/conversation-lookup.csv">dictionary control</a>.</p>
</div>`;
