import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {page,icon} from '../src/pages.mjs';

export function study117(write){
  const dir=new URL('../experiments/language-nca-1.17/',import.meta.url);
  const archive=new URL('Language-NCA-1.17.zip',dir);
  if(!existsSync(archive)){
    execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8','bundle.py'],{cwd:dir});
  }
  write('downloads/language-nca-one-seventeen.zip',readFileSync(archive));
  const load=name=>JSON.parse(readFileSync(new URL(name+'.json',dir),'utf8'));
  const {groups,paired,heads}=load('stance/score');
  const second=load('contrast117/report');
  const ratio=(a,b)=>a.toLocaleString('en-US')+'/'+b.toLocaleString('en-US');
  const exact=x=>ratio(x.exact,x.n);
  const rows=[
    ['refuse','Withdraw an objection'],
    ['bare_cancel','Withdraw a request'],
    ['adopt','Lift the objection and approve'],
    ['cancel','Cancel and keep the original'],
    ['reverse','Change course and approve'],
    ['retract','Change course and cancel'],
    ['report','Report someone else’s decision'],
    ['negated','Deny withdrawing an objection'],
    ['all','All decisions'],
    ['clean','Groups without training matches']
  ];
  return page('experiments/language-nca-one-seventeen/study.html','Language NCA 1.17 · What did Mia withdraw?',
    'Change one word in a reply and see when the model asks for clarification. Compare its decisions on familiar and unfamiliar wording.',`
    <article class="wrap">
      <a href="@/research/index.html" class="back">${icon('left',17)}All research</a>
      <div class="paper">
        <div class="articleintro">
          <div class="eyebrow">Language NCA 1.17 &nbsp; / &nbsp; Memory</div>
          <h1>What did Mia withdraw?</h1>
          <p>Mia says Alice lives in Perth. A friend suggests changing the record to Sydney. Mia replies, “I withdraw my objection.” Has she given us permission to change Alice’s city?</p>
        </div>
        <div class="prose">
          <h2>Change one word</h2>
          <p>Choose <strong>One word</strong> in the lab. The model asks Mia whether to go ahead. Choose <strong>Try request</strong> and the reply becomes “I withdraw my request.” Now the model cancels the proposal. In both cases the saved city stays Perth.</p>
          <p>We taught a small neural network to make two predictions from the reply alone. What did Mia withdraw? What does she want to happen next? The application checks the speaker and the earlier proposal. Our rule is to ask for clarification when Mia lifts her objection and leaves the decision open. Saying yes lets you review the change. Saving it takes a separate approval.</p>
          <h2>Did the model use the word that changed?</h2>
          <p>The model identified the object of the withdrawal in <strong>${ratio(heads.minimal.object,heads.minimal.n)}</strong> matched replies. When we kept only the words shared by both replies in each pair, the score fell to ${ratio(heads.minimal.shared_object,heads.minimal.n)}. The model can also answer “other”, so the score can fall below half.</p>
          <p>The full application has a harder job. It must ask, offer a specific correction for review or leave the draft empty. A proposal has to match the right record, speaker and new value. We tested 36 independently written groups of eight conversations about six kinds of facts. Each group ran with four assignments of names and speakers, repeating the same wording.</p>
          <div class="scrolltable" tabindex="0" role="region" aria-label="Correct application decisions by conversation">
            <table><thead><tr><th scope="col">Mia’s reply</th><th scope="col">1.16</th><th scope="col">1.17</th></tr></thead>
            <tbody>${rows.map(([key,label])=>`<tr><th scope="row">${label}</th><td>${exact(groups[key]['1.16'])}</td><td><strong>${exact(groups[key]['1.17'])}</strong></td></tr>`).join('')}
            </tbody></table>
          </div>
          <p>We counted a pair as correct only when the application handled both withdrawals correctly. The score rose from ${exact(paired['1.16'].minimal)} to <strong>${exact(paired['1.17'].minimal)}</strong>. The new version also asked ${groups.negated['1.17'].unwanted} unnecessary questions when speakers denied withdrawing an objection.</p>
          <p>The two short replies in the lab appeared in training. We found 26 exact matches after standardising the wording of whole messages. The last row keeps only the 22 groups with no such matches. Familiar sentence patterns can still occur in those groups.</p>
          <h2>Does the distinction hold up in new wording?</h2>
          <p>We kept the model fixed and tried 192 new replies to the same suggestion about Perth and Sydney. None matched a whole message in the new training data. The application got ${exact(second.groups.all['1.17'])} decisions right, up from ${exact(second.groups.all['1.16'])}. On the paired replies the model identified what the speaker withdrew in ${exact(second.groups.minimal.head)} cases. The application handled both sides of just <strong>${exact(second.pairs['1.17'])} pairs</strong>.</p>
          <p>“I want to undo one thing from earlier, namely my veto of that switch.” This reply went straight to review. Mia wanted to lift her veto. She still hadn’t said to change Alice’s city. The application also asked nine unnecessary questions, seven after denials and two after reports of another person’s words.</p>
          <p>Check the original words before you approve a change. The lab handles one proposed change at a time with registered names and six fields. The cellular reader is still version 1.7. These tests measure writing decisions and leave the relative merits of cellular storage open.</p>
          <div class="downloads">
            <a href="index.html">Run the experiment ${icon('right',16)}</a>
            <a href="@/downloads/language-nca-one-seventeen.zip" download="Language-NCA-1.17.zip">Study, code and traces · ZIP ${icon('down',16)}</a>
            <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-1.17">Browse on GitHub ${icon('external',16)}</a>
          </div>
        </div>
        <aside>
          <div class="art"><svg viewBox="0 0 320 172" role="img" aria-label="Withdrawing an objection prompts a question. Withdrawing a request cancels the change.">
            <text x="22" y="33" font-size="15" fill="#1b2940">“I withdraw my…”</text>
            ${[['objection','Ask Mia','#1246db'],['request','Cancel change','#007564']].map(([reply,result,colour],i)=>`
              <g transform="translate(0 ${73+i*56})">
                <rect x="18" y="-21" width="284" height="42" fill="white" stroke="#d9e3fa" rx="10"/>
                <text x="32" y="5" fill="#1b2940" font-size="14">${reply}</text>
                <path d="M118 0h28m-6-6 6 6-6 6" stroke="${colour}" fill="none" stroke-width="1.5"/>
                <text x="162" y="5" fill="${colour}" font-size="14">${result}</text>
              </g>`).join('')}
          </svg></div>
          <div class="asidetext"><h3>Where did Alice live?</h3>
            <p>Choose <strong>Go ahead</strong> and <strong>Review changes</strong>. Check Mia’s correction, tick the box and choose <strong>Write to XDB</strong>. Compare <strong>2017</strong> with <strong>2019</strong>.</p>
            <a class="button primary" href="index.html">Open Language NCA 1.17 ${icon('right')}</a>
          </div>
        </aside>
      </div>
      <div class="next"><span class="mono">Previous lab</span><a href="../language-nca-one-sixteen/index.html">Language NCA 1.16 ${icon('right',25)}</a></div>
    </article>`);
}
