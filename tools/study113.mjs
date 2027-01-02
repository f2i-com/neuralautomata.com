import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {page,icon} from '../src/pages.mjs';

export function study113(write){
  const version='1.13';
  const dir=new URL('../experiments/language-nca-1.13/',import.meta.url);
  const archive=new URL('Language-NCA-1.13.zip',dir);
  if(!existsSync(archive)){
    execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8','bundle.py'],{cwd:dir});
  }
  write('downloads/language-nca-one-thirteen.zip',readFileSync(archive));
  const load=name=>JSON.parse(readFileSync(new URL('results/'+name+'.json',dir),'utf8'));
  const {groups,paired,storage}=load('score113');
  const continuity=load('continuity113');
  const former=continuity['1.12'],current=continuity[version];
  const reversed=continuity.unchanged['Replace {new} with {old}.'];
  const count=n=>n.toLocaleString('en-AU');
  const ratio=(a,b)=>count(a)+'/'+count(b);
  const exact=x=>ratio(x.exact,x.n);
  const decisions=key=>exact(groups[key][version]);
  const saved=key=>exact(storage.by_reply.yes[key]);
  const branches=Object.values(storage.by_reply).reduce((sum,reply)=>sum+reply.all.n,0);
  const followups=x=>ratio(x.turns.FOLLOWUP.route,x.turns.FOLLOWUP.n);
  const chat=x=>ratio(x.turns.CHAT.undisturbed,x.turns.CHAT.n);
  const rows=[
    ['doubt','Doubt about one fact','Check the right record'],
    ['other','Unrelated uncertainty','Leave both facts alone'],
    ['correction','Explicit correction','Offer the change for review'],
    ['tentative','Tentative correction','Ask before review'],
    ['short','Correction without a name','Offer the change for review']
  ];
  return page('experiments/language-nca-one-thirteen/study.html','Language NCA 1.13 · Does Alice still live in Perth?',
    'Can a model recognise doubt about a saved fact, ignore unrelated uncertainty and correct the right XDB record?',`
    <article class="wrap">
      <a href="@/research/index.html" class="back">${icon('left',17)}All research</a>
      <div class="paper">
        <div class="articleintro">
          <div class="eyebrow">Language NCA 1.13 &nbsp; / &nbsp; Memory</div>
          <h1>Does Alice still live in Perth?</h1>
          <p>Mia told us that Alice lives in Perth. Later she says, “I can’t remember where I parked.” Should the model ask her to check Alice’s address?</p>
        </div>
        <div class="prose">
          <h2>What changed in the conversation?</h2>
          <p>The model lets the parking remark pass. Change the last words to “where Alice lives” and it asks Mia whether the Perth report is still correct. Even a “No” leaves the saved record intact. We still need to know where Alice lives now.</p>
          <p>When Mia says, “Correction, Alice lives in Sydney, not Perth,” the lab shows the old and new cities together. Approve the change and XDB adds a dated report. The model can still answer questions about the earlier year.</p>
          <p>The previous writer could revisit a draft. This one also compares each message with the speaker’s saved facts. A trained network scores each possible link and identifies words that could supply a new value. Code checks the value, the speaker and the date. You decide which changes reach memory.</p>
          <h2>Which fact needs checking?</h2>
          <p>An independent AI agent wrote 48 sets of messages without seeing the training examples or implementation. Each started with two saved facts about the same person. We tried five different continuations separately, with four assignments of speakers, names and values. Each wording therefore appears four times.</p>
          <div class="scrolltable" tabindex="0" role="region" aria-label="Correct responses by message type">
            <table><thead><tr><th scope="col">Message</th><th scope="col">Expected response</th><th scope="col">Correct</th></tr></thead>
            <tbody>${rows.map(([key,label,target])=>`<tr><th scope="row">${label}</th><td>${target}</td><td><strong>${decisions(key)}</strong></td></tr>`).join('')}
            </tbody></table>
          </div>
          <p>In <strong>${ratio(paired[version],groups.doubt[version].n)} pairs</strong>, the model asked about the right record when Mia expressed doubt and stayed quiet in the unrelated case. Sometimes one shared word was enough to mislead it. Doubt about which city hosted a final prompted a question about someone’s home city.</p>
          <p>A correct response needed the right action, the right record and the right decision about asking for confirmation. The total was ${decisions('all')}. After removing all sets with a whole message matching training text once names, values and punctuation were normalised, the result was ${decisions('clean')}.</p>
          <h2>How many corrections reached memory?</h2>
          <p>The model often proposed the right city or person but asked an unnecessary question. We simulated saying yes to every question and approving every eligible update. Under those conditions, ${saved('correction')} explicit corrections, ${saved('tentative')} tentative corrections and ${saved('short')} corrections without a name reached the right record.</p>
          <p>We repeated the test with “No” and “Not sure”. Across ${count(branches)} outcomes we reopened XDB and read the cellular grid at known addresses. Earlier answers and the second fact stayed intact every time. Missed corrections still left old answers in place. This test measures storage and replay separately from understanding a question.</p>
          <h2>The danger of a backwards correction</h2>
          <p>Suppose Perth is already on file. “Replace Sydney with Perth” should leave it there. On a separate test of this wording, the model proposed the reverse change in ${ratio(reversed.eligible,reversed.n)} cases. We added a rule to check the order of the two values before review. It blocked all ${count(reversed.eligible-reversed.eligible_after)} backwards proposals on that test. It still needs testing on fresh wording.</p>
          <p>On the earlier conversation tests, the new writer left pending facts untouched during ${chat(current)} unrelated remarks, up from ${chat(former)}. But it recognised fewer genuine follow-ups, falling from ${followups(former)} to ${followups(current)}. Exact decisions on the five-message conversations fell from ${exact(former.prior)} to ${exact(current.prior)}.</p>
          <p>Try the lab with fictional data. Its vocabulary is limited to registered names, three relationships, cities, colours and occupations. Approved records include the conversation in plain text. Export the XDB log before reloading if you want to keep it.</p>
          <div class="downloads">
            <a href="index.html">Run the experiment ${icon('right',16)}</a>
            <a href="@/downloads/language-nca-one-thirteen.zip" download="Language-NCA-1.13.zip">Study, code and traces · ZIP ${icon('down',16)}</a>
            <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-1.13">Browse on GitHub ${icon('external',16)}</a>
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
            <p>Choose <strong>Correct a fact</strong>, then <strong>Review changes</strong>. Tick the change and write it to XDB. Compare <strong>2017</strong> and <strong>2019</strong> under Ask memory. Where does the person Lance trusts live?</p>
            <a class="button primary" href="index.html">Open Language NCA 1.13 ${icon('right')}</a>
          </div>
        </aside>
      </div>
      <div class="next"><span class="mono">Previous lab</span><a href="../language-nca-one-twelve/index.html">Language NCA 1.12 ${icon('right',25)}</a></div>
    </article>`);
}
