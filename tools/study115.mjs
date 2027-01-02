import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {page,icon} from '../src/pages.mjs';

export function study115(write){
  const version='1.15';
  const dir=new URL('../experiments/language-nca-1.15/',import.meta.url);
  const archive=new URL('Language-NCA-1.15.zip',dir);
  if(!existsSync(archive)){
    execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8','bundle.py'],{cwd:dir});
  }
  write('downloads/language-nca-one-fifteen.zip',readFileSync(archive));
  const load=name=>JSON.parse(readFileSync(new URL(name+'.json',dir),'utf8'));
  const first=load('results/score115');
  const {groups,paired,storage}=load('revision/score');
  const updated=load('revision/continuity');
  const review=load('results/review115');
  const extra=load('results/transfer115').stats.application;
  const count=n=>n.toLocaleString('en-AU');
  const ratio=(a,b)=>count(a)+'/'+count(b);
  const exact=x=>ratio(x.exact,x.n);
  const decisions=key=>groups[key][version];
  const branches=Object.values(storage.by_reply).reduce((sum,reply)=>sum+reply.all.n,0);
  const rows=[
    ['quote','Quoted words or reported speech?'],
    ['mixed','A correction or just a question?'],
    ['short','Change the value or keep it?'],
    ['all','All pairs']
  ];
  return page('experiments/language-nca-one-fifteen/study.html','Language NCA 1.15 · Is this a correction?',
    'Can a model tell when someone wants to change a saved fact and when they are quoting another person?',`
    <article class="wrap">
      <a href="@/research/index.html" class="back">${icon('left',17)}All research</a>
      <div class="paper">
        <div class="articleintro">
          <div class="eyebrow">Language NCA 1.15 &nbsp; / &nbsp; Memory</div>
          <h1>Is this a correction?</h1>
          <p>Mia saved Perth as Alice’s home city. She writes, “Replace ‘Perth’ with ‘Sydney’.” Should the model offer to change the record? What if Mia is telling us what Jin said?</p>
        </div>
        <div class="prose">
          <h2>Who wants the change?</h2>
          <p>Try both messages in the lab. Quotation marks around two city names let Mia specify the exact words to change. When she writes “Jin said, ‘Replace Perth with Sydney’,” the instruction belongs to Jin. The model leaves Mia’s report alone.</p>
          <p>A question can also hide a decision. “Did I say Perth or Sydney?” asks about the past. Add “Sorry, I meant Sydney” and we have a correction. The model compares the message with the speaker’s saved facts and proposes an edit, asks for confirmation or leaves the records alone. You decide what gets written.</p>
          <h2>Why train twice?</h2>
          <p>The first model often mistook extra details in an instruction for signs of reported speech. It sent only ${exact(first.groups.quote[version])} genuine quoted corrections straight to review. We varied the field names, who spoke and the word order across the training examples. We also changed how the application routes each message. Together these changes brought the score to ${exact(updated.totals['results/traces115'].quote)} on the same test. We used these results during development, so we tested again on fresh wording.</p>
          <h2>Can it get both messages right?</h2>
          <p>An independent AI agent wrote 36 new sets of six messages. Each set contained three pairs. Each message started from the same two saved facts about one person. We tried four combinations of speakers, names and values per set, so each wording appears four times. A pair only scores if the model proposes the right change directly and leaves the saved facts alone in the alternative conversation.</p>
          <div class="scrolltable" tabindex="0" role="region" aria-label="Pairs with both decisions correct">
            <table><thead><tr><th scope="col">Comparison</th><th scope="col">1.14</th><th scope="col">First 1.15</th><th scope="col">Revised 1.15</th></tr></thead>
            <tbody>${rows.map(([key,label])=>`<tr><th scope="row">${label}</th><td>${exact(paired['1.14'][key])}</td><td>${exact(paired.first[key])}</td><td><strong>${exact(paired[version][key])}</strong></td></tr>`).join('')}
            </tbody></table>
          </div>
          <p>The revised model got ${exact(decisions('all'))} individual decisions right. It proposed the correct edit directly on ${exact(decisions('quote'))} quoted corrections, ${exact(decisions('mixed'))} corrections following a question and ${exact(decisions('short'))} short edits. Allowing an extra confirmation brought correct changes to ${ratio(decisions('positive').right,decisions('positive').n)}.</p>
          <p>Silence can earn credit on a message that needs no edit. When we also required the model to identify why the other message needed no change, the revised score fell to ${ratio(paired[version].all.explicit,paired[version].all.n)} pairs. Two messages from one set matched training examples after we removed punctuation and replaced specific names and values. Excluding that set gave ${exact(paired[version].clean)} pairs under the original scoring rule.</p>
          <h2>What if we approve everything?</h2>
          <p>All ${decisions('question').n} genuine questions left the records alone. But ${decisions('report').wrong} retellings prompted confirmation and ${decisions('keep').wrong} instructions to keep the saved value led to a proposed change. Saying yes and approving every proposal would have let those changes through.</p>
          <p>We simulated “Yes”, “No” and “Not sure”, then reopened XDB and checked the cellular memory at known addresses. Earlier answers and unrelated facts stayed intact across ${count(branches)} outcomes. This tests storage and replay. Understanding a question is a separate task.</p>
          <p>After scoring, we added a rule to check who requested a change and which value to keep. It blocked all ${review.all.blocked} unwanted proposals on the same test. It can also block real requests such as “Keep Perth? I meant Sydney.” The scores above exclude this rule.</p>
          <h2>When a move is only a possibility</h2>
          <p>On a final set of new messages, the application with the rule got <strong>${exact(extra)} pairs</strong> right. It still asked for confirmation on ${extra.wrong_if_approved} hypothetical moves, including “If Alice moved from Perth to Sydney, we’d need to update her address.” Writing either change would take a yes and a separate approval. Check the speaker and intended value before approving.</p>
          <p>The lab uses registered names and six fields. Use fictional data because the records include conversation text. Export the XDB log before reloading to keep approved changes.</p>
          <div class="downloads">
            <a href="index.html">Run the experiment ${icon('right',16)}</a>
            <a href="@/downloads/language-nca-one-fifteen.zip" download="Language-NCA-1.15.zip">Study, code and traces · ZIP ${icon('down',16)}</a>
            <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-1.15">Browse on GitHub ${icon('external',16)}</a>
          </div>
        </div>
        <aside>
          <div class="art"><svg viewBox="0 0 320 172" role="img" aria-label="Mia’s two reports put Alice in Perth in 2012 and Sydney in 2018.">
            <path d="M35 39v92" stroke="#c2d2fa" stroke-width="2"/>
            ${[['2012','Perth','#1246db'],['2018','Sydney','#007564']].map(([year,city,colour],i)=>`
              <g transform="translate(0 ${49+i*74})">
                <circle cx="35" r="7" fill="${colour}"/>
                <rect x="57" y="-28" width="235" height="56" fill="white" stroke="#d9e3fa" rx="10"/>
                <text x="74" y="5" fill="${colour}" font-size="14">${year}</text>
                <text x="134" y="5" fill="#1b2940" font-size="15">Alice · ${city}</text>
              </g>`).join('')}
          </svg></div>
          <div class="asidetext"><h3>Look back in time</h3>
            <p>Choose <strong>Quotes</strong>, then <strong>Review changes</strong>. Tick the change and write it to XDB. Compare <strong>2017</strong> and <strong>2019</strong> under Ask memory. Where does the person Lance trusts live?</p>
            <a class="button primary" href="index.html">Open Language NCA 1.15 ${icon('right')}</a>
          </div>
        </aside>
      </div>
      <div class="next"><span class="mono">Previous lab</span><a href="../language-nca-one-thirteen/index.html">Language NCA 1.13 ${icon('right',25)}</a></div>
    </article>`);
}
