import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {page,icon} from '../src/pages.mjs';

export function study116(write){
  const dir=new URL('../experiments/language-nca-1.16/',import.meta.url);
  const archive=new URL('Language-NCA-1.16.zip',dir);
  if(!existsSync(archive)){
    execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8','bundle.py'],{cwd:dir});
  }
  write('downloads/language-nca-one-sixteen.zip',readFileSync(archive));
  const load=name=>JSON.parse(readFileSync(new URL(name+'.json',dir),'utf8'));
  const {groups,paired}=load('refinement/score');
  const {blind,punctuation}=load('review_study/results');
  const ratio=(a,b)=>a+'/'+b;
  const exact=x=>ratio(x.exact,x.n);
  const rows=[
    ['hypothetical','Imagine a change'],
    ['suggestion','Leave a suggestion open'],
    ['accept','Accept the suggestion'],
    ['reject','Reject the suggestion'],
    ['cancel','Cancel a request'],
    ['reverse','Reverse a refusal'],
    ['all','All decisions']
  ];
  const checks=[['1.15','Language NCA 1.15'],['final','Language NCA 1.16'],['both','1.16 with a second check']];
  return page('experiments/language-nca-one-sixteen/study.html','Language NCA 1.16 · When does a suggestion become a decision?',
    'Change one reply to see when a language model offers to update memory. Compare two studies of decisions, suggestions and withdrawals.',`
    <article class="wrap">
      <a href="@/research/index.html" class="back">${icon('left',17)}All research</a>
      <div class="paper">
        <div class="articleintro">
          <div class="eyebrow">Language NCA 1.16 &nbsp; / &nbsp; Memory</div>
          <h1>When does a suggestion become a decision?</h1>
          <p>Mia told us Alice lives in Perth. Now she says, “A friend suggested changing Perth to Sydney.” What would Mia have to say next for us to change the record?</p>
        </div>
        <div class="prose">
          <h2>Change just the reply</h2>
          <p>Choose <strong>Suggestion</strong> in the lab. Mia replies, “I agree. Go ahead with that change.” The model offers Sydney for review. Choose <strong>Try refusal</strong> and Mia says, “No, keep the original.” The proposal disappears. Alice’s city stays Perth in both conversations until you approve a change.</p>
          <p>The model reads the opening message and the reply separately. The application links the proposed value to a saved fact, checks who is speaking and looks for signs of hesitation or withdrawal. A speaker can change their mind more than once. Try <strong>Changed mind</strong>, then <strong>Try reversal</strong>.</p>
          <h2>What did the reply change?</h2>
          <p>On a first set of conversations, 1.16 missed many genuine requests. People often referred to a friend’s choice or the field to edit without repeating the proposed value. We trained the reply model on more varied wording and changed how the application links a reply to an earlier request.</p>
          <p>For a fresh test, an independent AI agent wrote 36 groups of six two-message conversations. In each group, the speaker can accept, reject or leave open the same suggestion. We repeated each of the 216 conversations with four assignments of names and speakers. Each trial starts with two saved facts. To score, the model must send exactly the right correction to review or leave the draft empty when no change is due.</p>
          <div class="scrolltable" tabindex="0" role="region" aria-label="Correct decisions by type of conversation">
            <table><thead><tr><th scope="col">Conversation</th><th scope="col">1.15</th><th scope="col">First 1.16</th><th scope="col">Revised 1.16</th></tr></thead>
            <tbody>${rows.map(([key,label])=>`<tr><th scope="row">${label}</th><td>${exact(groups[key]['1.15'])}</td><td>${exact(groups[key]['1.16'])}</td><td><strong>${exact(groups[key].refined)}</strong></td></tr>`).join('')}
            </tbody></table>
          </div>
          <p>Revised 1.16 picked up <strong>${exact(groups.positive.refined)} genuine changes</strong>. It left all ${groups.negative.refined.n} other cases alone. An empty draft can earn credit even if the explanation is wrong. The model got all six decisions right together in ${exact(paired.refined.all)} groups across the four assignments.</p>
          <h2>What did Mia withdraw?</h2>
          <p>“Actually, I withdraw my objection. Use the proposed job title.” The model missed this reversal. Withdrawing an objection can clear the way for a change. Withdrawing a request cancels it. The application treated the word “withdraw” as a reason to stop in both cases.</p>
          <p>Even a comma had mattered in 1.15. The model understood “Replace Perth with Sydney, please.” A later check rejected it because of the wording after Sydney. The lab now handles ${exact(punctuation.final)} variations of this short instruction, including the reverse direction. The saved evidence keeps the speaker’s punctuation.</p>
          <h2>Would a second check help?</h2>
          <p>We tried 210 new conversations about changing Perth to Sydney. Only 30 called for a change. The others included personal beliefs, future plans and changes that depended on permission. This time we counted every unwanted proposal that could lead to a write, including requests for clarification.</p>
          <div class="scrolltable" tabindex="0" role="region" aria-label="Genuine and unwanted proposals in a separate review study">
            <table><thead><tr><th scope="col">Review method</th><th scope="col">Genuine changes caught</th><th scope="col">Unwanted proposals</th></tr></thead>
            <tbody>${checks.map(([key,label])=>{
              const r=blind[key];
              return `<tr><th scope="row">${label}</th><td>${ratio(r.wanted-r.missed,r.wanted)}</td><td>${ratio(r.false_accept,r.n-r.wanted)}</td></tr>`;
            }).join('')}</tbody></table>
          </div>
          <p>The current lab scored ${exact(blind.final)} on this test. Withholding every proposal would score ${ratio(blind.final.n-blind.final.wanted,blind.final.n)}. A second trained model could block most unwanted edits, but requiring both models to agree also halved the genuine changes caught. We kept that second model in the research code. In the lab, you make the final decision.</p>
          <p>The lab uses registered names and six fields. Use fictional data because saved records include the conversation. Export XDB before reloading to keep your changes.</p>
          <div class="downloads">
            <a href="index.html">Run the experiment ${icon('right',16)}</a>
            <a href="@/downloads/language-nca-one-sixteen.zip" download="Language-NCA-1.16.zip">Study, code and traces · ZIP ${icon('down',16)}</a>
            <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-1.16">Browse on GitHub ${icon('external',16)}</a>
          </div>
        </div>
        <aside>
          <div class="art"><svg viewBox="0 0 320 172" role="img" aria-label="Agreeing sends Sydney to review. Declining keeps Perth.">
            <text x="22" y="33" font-size="15" fill="#1b2940">A friend suggests Sydney</text>
            ${[['I agree','Review Sydney','#1246db'],['No, thanks','Keep Perth','#007564']].map(([reply,result,colour],i)=>`
              <g transform="translate(0 ${73+i*56})">
                <rect x="18" y="-21" width="284" height="42" fill="white" stroke="#d9e3fa" rx="10"/>
                <text x="32" y="5" fill="#1b2940" font-size="14">${reply}</text>
                <path d="M118 0h28m-6-6 6 6-6 6" stroke="${colour}" fill="none" stroke-width="1.5"/>
                <text x="162" y="5" fill="${colour}" font-size="14">${result}</text>
              </g>`).join('')}
          </svg></div>
          <div class="asidetext"><h3>Where did Alice live?</h3>
            <p>Choose <strong>Suggestion</strong> and <strong>Review changes</strong>. Check Mia’s proposed correction, tick the box and choose <strong>Write to XDB</strong>. Compare the answer for <strong>2017</strong> with <strong>2019</strong>.</p>
            <a class="button primary" href="index.html">Open Language NCA 1.16 ${icon('right')}</a>
          </div>
        </aside>
      </div>
      <div class="next"><span class="mono">Previous lab</span><a href="../language-nca-one-fifteen/index.html">Language NCA 1.15 ${icon('right',25)}</a></div>
    </article>`);
}
