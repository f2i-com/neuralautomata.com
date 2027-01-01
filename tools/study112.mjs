import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {page,icon} from '../src/pages.mjs';

export function study112(write){
  const dir=new URL('../experiments/language-nca-1.12/',import.meta.url);
  const archive=new URL('Language-NCA-1.12.zip',dir);
  if(!existsSync(archive)){
    execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8','bundle.py'],{cwd:dir});
  }
  write('downloads/language-nca-one-twelve.zip',readFileSync(archive));
  const load=name=>JSON.parse(readFileSync(new URL('results/'+name+'.json',dir),'utf8'));
  const original=load('score112');
  const {groups,switches,fresh,storage}=load('expanded112');
  const {previous}=load('continuity112');
  const model=groups.all['1.12'];
  const initial=fresh.original.counts;
  const revised=fresh.expanded.counts;
  const count=n=>n.toLocaleString('en-AU');
  const ratio=(a,b)=>count(a)+'/'+count(b);
  const exact=x=>ratio(x.exact,x.n);
  const right=x=>ratio(x.right,x.n);
  const rows=[['subject','Two facts about one person'],['field','Same field for different people'],
    ['object','Two people acting on the same person'],['role','One person in two roles'],['all','All conversations']];
  return page('experiments/language-nca-one-twelve/study.html','Language NCA 1.12 · Two facts about Alice',
    'Can a language model recognise a follow-up in a conversation and ask about the right fact?',`
    <article class="wrap">
      <a href="@/research/index.html" class="back">${icon('left',17)}All research</a>
      <div class="paper">
        <div class="articleintro">
          <div class="eyebrow">Language NCA 1.12 &nbsp; / &nbsp; Memory</div>
          <h1>Two facts about Alice</h1>
          <p>“Alice lives in Sydney.” Then, “Alice likes red.” After a pause, the speaker adds, “I am unsure about Alice’s colour.” Can the model tell which fact needs checking?</p>
        </div>
        <div class="prose">
          <h2>One name, two possible updates</h2>
          <p>The writer asks, “Can you confirm that Alice likes red?” Her move to Sydney stays ready for review. Change “colour” to “city” in the last message and the question switches to the move.</p>
          <p>Each incoming message goes through a classifier. It distinguishes a fact, a follow-up, ordinary chat and a question. When it detects a follow-up, a second network compares the wording with each earlier proposal. The lab highlights the words it linked to the fact.</p>
          <h2>Can the model separate overlapping facts?</h2>
          <p>An independent AI agent wrote 48 sets of follow-ups. In each set the speaker expressed doubt about the first fact, the second, both or neither. We ran each version with four combinations of names, values, speakers and message order. The resulting conversations reuse wording.</p>
          <div class="scrolltable" tabindex="0" role="region" aria-label="Conversations with both facts handled correctly">
            <table><thead><tr><th scope="col">Shared detail</th><th scope="col">1.11</th><th scope="col">1.12</th></tr></thead>
            <tbody>${rows.map(([key,label])=>`<tr><th scope="row">${label}</th>
              <td>${exact(original.groups[key]['1.11'])}</td><td><strong>${exact(groups[key]['1.12'])}</strong></td></tr>`).join('')}
            </tbody></table>
          </div>
          <p>Both decisions had to be right, including the source, person, field, direction and value. Version 1.11 received two facts and a designated follow-up. Version 1.12 identified those messages itself in a conversation that also included a question and a social remark.</p>
          <p>We then moved the doubt from one fact to the other. The new model got both versions right in ${ratio(switches.all['1.12'],groups.first['1.12'].n)} pairs. On an older test from 1.11 without the filler messages, performance slipped from ${exact(previous['1.11'])} to ${exact(previous.expanded)}.</p>
          <h2>When small talk sounds like doubt</h2>
          <p>The structured test used the same social remark throughout. A separate test revealed that the first classifier mistook ${original.turns.confusion.CHAT.FOLLOWUP} of ${original.turns.counts.CHAT.n} casual messages for follow-ups. We trained a new classifier on more varied conversation and tested both on a fresh set of messages.</p>
          <p>Correct classifications rose from ${right(initial.all)} to <strong>${right(revised.all)}</strong>. After we excluded messages matching training examples with punctuation removed and names and values masked, the revised classifier got ${right(revised.clean)} right.</p>
          <p>It recognised ${right(revised.FOLLOWUP)} genuine follow-ups. Two unrelated remarks still changed how it handled pending facts. One was “I can’t remember where I parked.” The classifier sees only the incoming message when it decides whether the speaker is referring back.</p>
          <h2>Check before saving</h2>
          <p>In the overlapping conversations the lab asked about ${ratio(model.targeted,model.needed)} uncertain facts. It also asked ${model.unneeded} unnecessary questions and sent ${model.missed_review} uncertain claims straight to review.</p>
          <p>We simulated approving every eligible proposal. XDB preserved all ${count(storage.stored)} events across the three reply choices. Even when we answered every question with “Not sure”, ${storage.by_reply.unsure.extra} unwanted changes got through. The lab requires your approval for each individual change.</p>
          <p>Use fictional data. Saved evidence includes the full draft in plain text, even the details you skipped.</p>
          <div class="downloads">
            <a href="index.html">Run the experiment ${icon('right',16)}</a>
            <a href="@/downloads/language-nca-one-twelve.zip" download="Language-NCA-1.12.zip">Study, code and traces · ZIP ${icon('down',16)}</a>
            <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-1.12">Browse on GitHub ${icon('external',16)}</a>
          </div>
        </div>
        <aside>
          <div class="art"><svg viewBox="0 0 320 187" role="img" aria-label="The follow-up about Alice’s colour points to the second message.">
            ${[['Alice lives in Sydney.','#007564'],['Alice likes red.','#a44900']].map(([fact,colour],i)=>`
              <g transform="translate(0 ${38+i*52})" font-size="14">
                <rect x="18" y="-21" width="272" height="42" fill="white" stroke="#d9e3fa" rx="9"/>
                <text x="31" y="5" fill="${colour}">0${i+1}</text>
                <text x="62" y="5" fill="#1b2940">${fact}</text>
              </g>`).join('')}
            <rect x="18" y="130" width="254" height="40" fill="#fff3df" stroke="#ffddaa" rx="9"/>
            <text x="31" y="155" font-size="14" fill="#884000">“I am unsure about Alice’s colour.”</text>
            <path d="M272 150h18q11 0 11-11v-18q0-11-11-11h-20v-9m-5 5 5-5 5 5" stroke="#a44900" stroke-width="1.8" fill="none"/>
          </svg></div>
          <div class="asidetext"><h3>Try a selective update</h3>
            <p>In <strong>Same person</strong>, answer <strong>Not sure</strong> about red. Approve only the city. The saved answer changes from Perth to Sydney. Select <strong>2017</strong> to see Perth again.</p>
            <a class="button primary" href="index.html">Open Language NCA 1.12 ${icon('right')}</a>
          </div>
        </aside>
      </div>
      <div class="next"><span class="mono">Previous lab</span><a href="../language-nca-one-eleven/index.html">Language NCA 1.11 ${icon('right',25)}</a></div>
    </article>`);
}
