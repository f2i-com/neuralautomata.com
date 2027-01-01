import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {page,icon} from '../src/pages.mjs';

export function study111(write){
  const dir=new URL('../experiments/language-nca-1.11/',import.meta.url);
  const archive=new URL('Language-NCA-1.11.zip',dir);
  if(!existsSync(archive)){
    execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8','bundle.py'],{cwd:dir});
  }
  write('downloads/language-nca-one-eleven.zip',readFileSync(archive));
  const load=name=>JSON.parse(readFileSync(new URL('results/'+name+'.json',dir),'utf8'));
  const {groups,swaps,storage}=load('score111');
  const {both_parsed:common,perfect_sets:perfect}=load('errors111');
  const {longer}=load('probes111');
  const {clean}=load('overlap111');
  const model=groups.all['1.11'];
  const count=n=>n.toLocaleString('en-AU');
  const ratio=(a,b)=>count(a)+'/'+count(b);
  const rows=[
    ['Both facts handled correctly', (x)=>ratio(x.exact,x.n)],
    ['Uncertain facts correctly questioned', (x)=>ratio(x.targeted,x.needed)],
    ['Unnecessary questions', (x)=>count(x.unneeded)],
    ['Uncertain facts sent straight to review', (x)=>count(x.missed_review)],
    ['Both versions correct after switching the doubt', (_,v)=>ratio(swaps.all[v],groups.first[v].n)]
  ];
  return page('experiments/language-nca-one-eleven/study.html','Language NCA 1.11 · When doubt comes later',
    'Can a model connect a later expression of doubt to the right fact in an earlier message?',`
    <article class="wrap">
      <a href="@/research/index.html" class="back">${icon('left',17)}All research</a>
      <div class="paper">
        <div class="articleintro">
          <div class="eyebrow">Language NCA 1.11 &nbsp; / &nbsp; Memory</div>
          <h1>When doubt comes later</h1>
          <p>“Alice lives in Sydney.” A moment later, “Dana works as an artist.” Then the speaker adds, “The city is right, but I’m not sure about the job.” Which fact should the model check?</p>
        </div>
        <div class="prose">
          <h2>Follow the doubt</h2>
          <p>The writer asks, “Can you confirm that Dana works as an artist?” Alice’s city stays ready for review. Switch “city” and “job” in the last message and the question moves to Alice.</p>
          <p>In the lab you enter two to six facts from one speaker and mark one later message as a follow-up. The 1.10 writer identifies the earlier facts. A new network reads the later message once for each proposed fact. It marks the words that refer to that fact and the words that express certainty or doubt.</p>
          <h2>Learning to ask about the right fact</h2>
          <p>An independent AI agent wrote 48 sets of follow-ups. We varied the wording to cast doubt on the first fact, the second, both or neither. Each set ran with four combinations of names, sources and values. These conversations reuse language. None of the ${clean.length} sets contained a complete follow-up that matched the training data after we removed punctuation and replaced names and values with a common label.</p>
          <div class="scrolltable" tabindex="0" role="region" aria-label="Conversation results by model">
            <table><thead><tr><th scope="col">Test</th><th scope="col">1.10</th><th scope="col">1.11</th></tr></thead>
            <tbody>${rows.map(([name,metric])=>`<tr><th scope="row">${name}</th>
              <td>${metric(groups.all['1.10'],'1.10')}</td><td><strong>${metric(model,'1.11')}</strong></td></tr>`).join('')}
            </tbody></table>
          </div>
          <p>Each decision had to identify the exact fact and handle it correctly. For the final test, we moved doubt from one fact to the other and required both versions to work. Version 1.11 got every variation and assignment right in ${perfect} of the 48 sets.</p>
          <p>The input changed too. We joined the earlier facts and follow-up into one report for 1.10, omitting small talk. Repeated names and values can exceed its input limits. In a separate check on the ${common.n} conversations where both models identified both operations, 1.10 got both decisions right ${common['1.10']} times and 1.11 did so ${common['1.11']} times.</p>
          <h2>What happens if the order changes?</h2>
          <p>Reverse the earlier messages. “The first fact” now points to a different claim, but “Alice” should still identify the same person. We tested this with references to a name, position, field or value.</p>
          <p>Training used two or three facts. With fixed wording the writer handled ${ratio(longer[4].all.exact,longer[4].all.n)} four-fact conversations and ${ratio(longer[6].all.exact,longer[6].all.n)} six-fact conversations correctly. Every person and field was distinct. The system supplies position information and filters out small talk without registered names or values.</p>
          <p>Shared references still cause trouble. After “Ada lives in Perth” and “Ada likes red”, the speaker says, “I am unsure about Ada’s colour.” The writer asks about both facts. Only the colour needs checking.</p>
          <h2>Check before saving</h2>
          <p>Answer <strong>Not sure</strong> for Dana’s job, then approve Alice’s move. The answer to “Where does the person Lance trusts live?” changes from Perth to Sydney. Select <strong>2017</strong> to see the earlier answer.</p>
          <p>We simulated answering all questions with the same reply and approving every eligible change. XDB preserved all ${count(storage.stored)} events across the three reply choices. Even with “Not sure” throughout, ${storage.by_reply.unsure.extra} unwanted changes got through because the writer had missed the doubt. The lab requires separate approval for each change.</p>
          <p>Use fictional data. Every saved action includes the speaker’s entire draft in plain text, even the details you skipped.</p>
          <div class="downloads">
            <a href="index.html">Run the experiment ${icon('right',16)}</a>
            <a href="@/downloads/language-nca-one-eleven.zip" download="Language-NCA-1.11.zip">Study, code and traces · ZIP ${icon('down',16)}</a>
            <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-1.11">Browse on GitHub ${icon('external',16)}</a>
          </div>
        </div>
        <aside>
          <div class="art"><svg viewBox="0 0 320 187" role="img" aria-label="The later message about the job points to the earlier statement about Dana.">
            ${[['Alice lives in Sydney.','#007564'],['Dana works as an artist.','#a44900']].map(([fact,colour],i)=>`
              <g transform="translate(0 ${38+i*52})" font-size="14">
                <rect x="18" y="-21" width="272" height="42" fill="white" stroke="#d9e3fa" rx="9"/>
                <text x="31" y="5" fill="${colour}">0${i+1}</text>
                <text x="62" y="5" fill="#1b2940">${fact}</text>
              </g>`).join('')}
            <rect x="18" y="130" width="254" height="40" fill="#fff3df" stroke="#ffddaa" rx="9"/>
            <text x="31" y="155" font-size="14" fill="#884000">“I’m not sure about the job.”</text>
            <path d="M272 150h18q11 0 11-11v-18q0-11-11-11h-20v-9m-5 5 5-5 5 5" stroke="#a44900" stroke-width="1.8" fill="none"/>
          </svg></div>
          <div class="asidetext"><h3>Which fact changes?</h3>
            <p>Compare <strong>By name</strong> and <strong>By order</strong>. Choose <strong>Reverse order</strong> and check which question the model asks.</p>
            <a class="button primary" href="index.html">Open Language NCA 1.11 ${icon('right')}</a>
          </div>
        </aside>
      </div>
      <div class="next"><span class="mono">Previous lab</span><a href="../language-nca-one-ten/index.html">Language NCA 1.10 ${icon('right',25)}</a></div>
    </article>`);
}
