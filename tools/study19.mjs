import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {page,icon} from '../src/pages.mjs';

function table(label,rows){
  return `<div class="scrolltable" tabindex="0" role="region" aria-label="${label}"><table>
    <thead><tr><th scope="col">Writer</th><th scope="col">Correct writes</th><th scope="col">Unwanted writes</th></tr></thead>
    <tbody>${rows.map(([name,correct,unwanted,total,withholdTotal=total])=>`<tr><th scope="row">${name}</th><td>${correct}/${total.toLocaleString('en-AU')}</td><td>${unwanted}/${withholdTotal.toLocaleString('en-AU')}</td></tr>`).join('')}</tbody>
  </table></div>`;
}

export function study19(write){
  const dir=new URL('../experiments/language-nca-1.9/',import.meta.url);
  const archive=new URL('Language-NCA-1.9.zip',dir);
  if(!existsSync(archive)){
    execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8','bundle.py'],{cwd:dir});
  }
  write('downloads/language-nca-one-nine.zip',readFileSync(archive));
  const load=name=>JSON.parse(readFileSync(new URL('results/'+name+'.json',dir),'utf8'));
  const main=load('score19').groups.clean;
  const detail=load('detail19');
  const audit=detail.independent.clean;
  const first=[['1.8',main['1.8']],['1.9',main['1.9']],['1.9 + check¹',detail.replay.clean.review]];
  const second=[['1.8',audit['1.8']],['1.9',audit['1.9']],['1.9 + check',audit.review]];
  return page('experiments/language-nca-one-nine/study.html','Language NCA 1.9 · Writing under uncertainty',
    'Can a small language model distinguish doubt about a fact from doubt about a detail? Test which reports reach cellular memory.',`
    <article class="wrap">
      <a href="@/research/index.html" class="back">${icon('left',17)}All research</a>
      <div class="paper">
        <div class="articleintro">
          <div class="eyebrow">Language NCA 1.9 &nbsp; / &nbsp; Memory</div>
          <h1>Which part is uncertain?</h1>
          <p>“I forget the street, but Alice lives in Sydney.” Can a model remember the city even when the speaker doubts another detail?</p>
        </div>
        <div class="prose">
          <h2>One city, two decisions</h2>
          <p>Start with a record saying Alice lives in Perth. Now someone says, “Alice lives in Sydney, as far as I know.” In the lab, the writer hears doubt about Sydney and leaves Perth alone.</p>
          <p>When the speaker forgets only the street, the writer proposes Sydney. If you approve the change, a question about Alice’s current city returns Sydney. A question about 2017 still returns Perth.</p>
          <h2>What reaches memory</h2>
          <p>The writer scores four readings of a report. The speaker might state a fact, doubt a side detail, question the main claim or rely on an unverified source. The model judges the wording. It cannot check a source or establish what is true.</p>
          <p>For a proposed change, the model must identify the person and value in the sentence. The lab shows the proposed record and its previous value. Once you approve, XDB stores the event with its source and year. To answer a question, the reader replays the relevant records into cellular memory.</p>
          <h2>Unfamiliar wording</h2>
          <p>A separate AI agent wrote the test sentences. We excluded wording that matched earlier examples, leaving 71 sets. Each set had four reports, two to accept and two to withhold. We varied the names, sources and values eight times per set. These substitutions reuse the same phrasing.</p>
          <p>We scored the proposals before human review. The new writer captured more facts, but it also proposed more changes that should have been withheld. Every one of those ${main['1.9'].unwanted} errors came from treating uncertainty as a side detail.</p>
          ${table('Unfamiliar reports and subsequent replay',first.map(([name,r])=>[name,r.correct,r.unwanted,r.trials*2]))}
          <p><small>¹ We added the check after seeing these errors. The last row replays the original test with that change.</small></p>
          <h2>Can the writer point to the detail?</h2>
          <p>We trained a second model to locate the words naming the uncertain detail. In the opening example it highlights “street”. When the writer attributes doubt to a side detail and the second model cannot find one, the lab blocks the change.</p>
          <p>The check still let some mistakes through. In one example about helping someone, it highlighted the word “When” at the start of the sentence. A highlighted word alone cannot explain what the speaker doubts.</p>
          <h2>A fresh test with simpler facts</h2>
          <p>Another AI agent wrote a new set of reports using straightforward statements and varied qualifications. After checking for overlap, 44 sets remained. Four substitutions per set gave 176 reports to accept and 352 to withhold.</p>
          ${table('Fresh reports with simpler facts',second.map(([name,r])=>[name,r.aside,r.unwanted,r.n,r.n*2]))}
          <p>The check stopped all ${audit['1.9'].unwanted} unwanted changes on this test, but it also blocked ${audit['1.9'].aside-audit.review.aside} correct writes. The four mistakes shared one phrasing. A different sentence can still fool the model, so the lab asks you to review each change.</p>
          <h2>Try it yourself</h2>
          <div class="downloads">
            <a href="index.html">Run the experiment ${icon('right',16)}</a>
            <a href="@/downloads/language-nca-one-nine.zip" download="Language-NCA-1.9.zip">Study, code and traces · ZIP ${icon('down',16)}</a>
            <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-1.9">Browse on GitHub ${icon('external',16)}</a>
          </div>
        </div>
        <aside>
          <div class="art"><svg viewBox="0 0 320 170" role="img" aria-label="Doubt about the city keeps Perth. Doubt about the street allows Sydney after review.">
            ${[['City in doubt','Keep Perth','#a44900'],['Street in doubt','Review Sydney','#174eff']].map(([subject,result,colour],i)=>`
              <g transform="translate(0 ${53+i*64})" font-size="15">
                <rect x="18" y="-24" width="284" height="48" fill="white" stroke="#d9e3fa" rx="10"/>
                <text x="32" y="5" fill="#1b2940">${subject}</text>
                <path d="M146 0h17m-6-6 6 6-6 6" fill="none" stroke="${colour}" stroke-width="1.8"/>
                <text x="177" y="5" fill="${colour}">${result}</text>
              </g>`).join('')}
          </svg></div>
          <div class="asidetext"><h3>Try the same report twice</h3>
            <p>Switch between <strong>City in doubt</strong> and <strong>Street in doubt</strong>. Check the highlighted words before changing memory.</p>
            <a class="button primary" href="index.html">Open Language NCA 1.9 ${icon('right')}</a>
          </div>
        </aside>
      </div>
      <div class="next"><span class="mono">Previous lab</span><a href="../language-nca-one-seven/index.html">Language NCA 1.7 ${icon('right',25)}</a></div>
    </article>`);
}
