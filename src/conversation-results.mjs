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
const trust=csv('conversation/trust',19);
const timeline=csv('conversation/trust-recovery',80).filter(r=>r.warmup==='all');
const earlySteps=csv('conversation/early-trust-recovery',80).filter(r=>r.warmup==='all');
const [earlyStudy]=csv('conversation/early-trust',19);
const policies=csv('conversation/change',28).filter(r=>r.scenario==='all');
const modeNames={legacy:'Recall 4.2',frequent:'Check sooner only',balanced:'Fewer checks',early:'Early checks'};
const early=policies.find(r=>r.policy==='early'),frequent=policies.find(r=>r.policy==='frequent');
const risk=csv('conversation/change-noise',10).find(r=>r.policy==='early'&&+r.preferred_chance===.85);
if(!risk||policies.length!==4||policies.some(r=>!modeNames[r.policy]||+r.decisions!==+early.decisions||
  +r.asked+ +r.offered!==+r.decisions||+r.correct+ +r.wrong!==+r.offered||+r.recovered>+r.switches)||
  earlySteps.length!==16||earlySteps.some((r,i)=>+r.step!==i+1||+r.streams!==+timeline[i].streams||
  +r.asked+ +r.correct+ +r.stale!==+r.streams))throw Error('Invalid source change results');
const labels={stable:'One dependable source',noisy:'One right 85% of the time',coinflip:'Random winner',
  reversal:'Roles switch halfway',topic:'Different experts by topic',both_wrong:'Both sometimes wrong'};
const score=trust[0];
const conditions=trust.filter(r=>r.phase==='all'&&r.regime!=='all');
const after=trust.find(r=>r.regime==='reversal'&&r.phase==='late');
if(score.regime!=='all'||conditions.length!==6||trust.some(r=>+r.offered+ +r.asked!==+r.disputes||
  +r.correct+ +r.errors!==+r.offered)||timeline.length!==16||timeline.some((r,i)=>+r.step!==i+1||
  +r.asked+ +r.stale+ +r.correct!==+r.streams))throw Error('Inconsistent trust results');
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
const recovered=timeline.find(r=>r.streams===r.recovered);
const averageChecks=sum(timeline,'checks_before_first')/sum(timeline,'first_correct');
function stepsChart(data){
  return data.map((row,i)=>{
    let top=0;
    const bars=['asked','stale','correct'].map(k=>{
      const height=128*row[k]/row.streams;
      const bar='<rect class="'+k+'" x="0" y="'+top+'" width="23" height="'+height+'"/>';
      top+=height;
      return bar;
    }).join('');
    return '<g transform="translate('+(i*30+3)+',2)"><title>Step '+row.step+' · '+row.asked+' asked, '+
      row.stale+' wrong, '+row.correct+' right</title>'+bars+'<text text-anchor="middle" x="11.5" y="152">'+row.step+'</text></g>';
  }).join('');
}
export const benchmark=`<div id="benchmark" class="experiment-text">
  <h3 id="change">What if a trusted source stops being right?</h3>
  <p>Choose <strong>Try a disagreement</strong>. Pick Sam for the first three people. On the fourth, correct Recall’s suggestion by choosing Zoe. Pick Zoe twice more. Watch the marks fill up, then try another disagreement. Earlier confirmed facts stay put.</p>
  <p>When you challenge an established lead, Recall 4.3 pauses new suggestions for that pair and topic. Three consecutive checks favouring the other speaker restart both scores using those three outcomes. Backing the original source or rejecting both breaks the streak. A guess never counts as a check.</p>
  <p><strong>Early checks</strong> asks after one unconfirmed suggestion. <strong>Fewer checks</strong> allows two. We ran the same ${count(early.decisions)} scripted disagreements four ways to isolate the effect of checking sooner from that of restarting scores. Only a request for clarification revealed the correct answer.</p>
  ${table(['Approach','Asked','Wrong / suggested','Recovered'],policies.map(r=>[modeNames[r.policy],count(r.asked),
    count(r.wrong)+' / '+count(r.offered),r.recovered+' / '+r.switches]))}
  <p>Recovery means giving a correct suggestion before the next switch or the end of the test. Early checks recovered after ${(+early.checks/+early.recovered).toFixed(0)} human replies in all ${early.recovered} switches. Checking sooner alone made the fewest mistakes. Adding the restart saved ${frequent.asked-early.asked} questions and made ${early.wrong-frequent.wrong} more wrong suggestions.</p>
  <h3>How soon did correct suggestions return?</h3>
  <p>We replayed the earlier switch experiment with ${timeline[0].streams} topic histories. The timing of the switch varied. The new leader then stayed reliable. Early checks reduced stale suggestions from ${sum(timeline,'stale')} to ${sum(earlySteps,'stale')}, with ${sum(earlySteps,'asked')-sum(timeline,'asked')} extra questions.</p>
  <figure class="switch-chart">
    <figcaption>Each column shows all ${timeline[0].streams} histories at one step</figcaption>
    <div><span>Asked you</span><span>Wrong suggestion</span><span>Correct suggestion</span></div>
    <strong>Recall 4.2</strong>
    <svg viewBox="0 0 480 162" role="img" aria-label="Wrong suggestions in steps one and two. Correct suggestions began at step five.">${stepsChart(timeline)}</svg>
    <strong>Recall 4.3 · Early checks</strong>
    <svg viewBox="0 0 480 162" role="img" aria-label="Wrong suggestions only in step one. Correct suggestions began at step four.">${stepsChart(earlySteps)}</svg>
    <small>Disagreements since the switch</small>
  </figure>
  <p>With Early checks, every history had a correct suggestion by step ${earlySteps.find(r=>r.recovered===r.streams).step}. Recall 4.2 needed up to ${recovered.step} steps and an average of ${averageChecks.toFixed(1)} replies. Recall can still be wrong immediately after a switch because it has yet to receive feedback.</p>
  <p><strong>Can chance fool it?</strong> Yes. In a separate test of the scoring rule, one source had an 85% chance of being right throughout. Early checks flagged a change in ${risk.alarm_sessions} of ${risk.sessions} sessions of ${risk.decisions/risk.sessions} disagreements. A streak can signal a change even when the odds stay the same.</p>
  <p>On the original ${count(score.disputes)} disagreements, wrong suggestions fell from ${count(score.errors)} to ${count(earlyStudy.errors)}. Questions rose from ${count(score.asked)} to ${count(earlyStudy.asked)}. The network weights stayed fixed in all four comparisons.</p>
  <p>Download the <a download href="@/data/conversation-change.csv">comparison</a>, <a download href="@/data/conversation-change-trials.csv">decision log</a>, <a download href="@/data/conversation-change-noise.csv">false alarms</a>, <a download href="@/data/conversation-early-trust-recovery.csv">recovery data</a>, <a download href="@/data/conversation-early-trust.csv">original test rerun</a> or <a download href="@/data/conversation-early-trust-trials.csv">rerun decisions</a>.</p>
  <h3 id="trust">Recall 4.2 · When should Recall ask you?</h3>
  <p>In ${count(score.sessions)} scripted sessions, Recall asked for help with <strong>${count(score.asked)} of ${count(score.disputes)} disagreements</strong>. It volunteered ${count(score.offered)} tentative answers and got ${count(score.correct)} right (${pct(score.correct/score.offered)}). The test only supplied the correct answer when Recall asked. It read back ${count(score.feedback_correct)} of those corrections correctly.</p>
  ${table(['Who was right?','Asked you','Correct suggestions','Wrong'],conditions.map(r=>[
    labels[r.regime],count(r.asked),count(r.correct)+' / '+count(r.offered),count(r.errors)]))}
  <p>Always asking would take ${count(score.disputes)} replies. Always choosing the latest report would make ${count(score.disputes-score.arrival_correct)} errors without asking. Recall saved ${count(score.offered)} questions at the cost of ${count(score.errors)} wrong suggestions. On random reports, a lucky streak could mislead it.</p>
  <h3>What if the reliable speaker changes?</h3>
  <p>In the short reversal test, all ${count(after.errors)} suggestions after the switch were wrong. Recall kept trusting the previous leader once per topic. Then it asked for help on the remaining disagreements.</p>
  <h3>How source scores worked in 4.2</h3>
  <p>Only your resolution of a disagreement between two named sources counts. Both can be wrong. Older checks keep 65% of their previous weight at each update. A source starts at 50 out of 100. The score measures agreement with you. Recall cannot verify who is telling the truth.</p>
  <p>Recall needs three checks on this topic for each speaker, a lead of 30 points and a score of at least 68. The cutoff rises after a leading source fails a check. After two unverified suggestions from the same pair on that topic, Recall asks again. A suggestion leaves both reports open. You can correct either one later.</p>
  <p>Recall 4.2 keeps the neural network fixed. Its cells supply the competing answers. A separate learning rule updates the scores and the decision to ask. The scripted tests use short statements with two reports and one correct value per topic. They do not establish reliability in open conversation.</p>
  <p>Download the <a download href="@/data/conversation-trust.csv">source results</a>, <a download href="@/data/conversation-trust-trials.csv">individual decisions</a> or <a download href="@/data/conversation-trust-recovery.csv">switch and recovery data</a>.</p>
  <h3 id="clarification">What happens when two people disagree?</h3>
  <p>Start a fresh conversation. Send “Zoe says Mira lives in Hobart.” Then send “Sam says Mira lives in Perth.” Try <strong>“I’m not sure”</strong> and ask “Where does Mira live?” Both options should return. Reply “the second one” or give a new answer such as “Actually, Mira lives in Darwin.” Repeat Zoe’s report and ask again.</p>
  <p>Recall keeps up to two competing answers for the same person and topic. The network reads each answer from cells. A rule from the <a href="@/experiments/recall-contradiction/index.html">Contradiction lab</a> flags the disagreement. You decide which answer to keep. Later reports cannot overwrite your choice, but you can correct it again.</p>
  <p>In the earlier test of ${count(clarification.dialogs)} short conversations with fresh source histories, Recall asked about <strong>${count(clarification.asked)} of ${count(clarification.disputes)} disagreements</strong>. Across ${count(clarification.controls)} first reports and agreements, it asked ${+clarification.false_prompts===0?'no':count(clarification.false_prompts)} unnecessary questions. Each conversation had two open questions, either about one person or about two different people.</p>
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
