import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {page,icon} from '../src/pages.mjs';

export function study110(write){
  const dir=new URL('../experiments/language-nca-1.10/',import.meta.url);
  const archive=new URL('Language-NCA-1.10.zip',dir);
  if(!existsSync(archive)){
    execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8','bundle.py'],{cwd:dir});
  }
  write('downloads/language-nca-one-ten.zip',readFileSync(archive));
  const load=name=>JSON.parse(readFileSync(new URL('results/'+name+'.json',dir),'utf8'));
  const {groups,confusion,swaps,storage}=load('score110');
  const model=groups.all['1.10'];
  const probes=load('attachment110').results;
  const count=n=>n.toLocaleString('en-AU');
  const ratio=(a,b)=>count(a)+'/'+count(b);
  return page('experiments/language-nca-one-ten/study.html','Language NCA 1.10 · Asking for clarification',
    'Two facts, one uncertain. Can a small model ask the right question before changing cellular memory?',`
    <article class="wrap">
      <a href="@/research/index.html" class="back">${icon('left',17)}All research</a>
      <div class="paper">
        <div class="articleintro">
          <div class="eyebrow">Language NCA 1.10 &nbsp; / &nbsp; Memory</div>
          <h1>Which fact needs a question?</h1>
          <p>“Alice lives in Sydney, but Dana might live in Hobart.” Can a model ask about Dana while leaving Alice’s move ready for review?</p>
        </div>
        <div class="prose">
          <h2>Move one word</h2>
          <p>Move “might” to the first half of the report. The writer now asks about Alice. Language NCA 1.9 could handle one fact at a time. In 1.10 the same network reads the whole report twice, focusing on a different pair of names or values each time.</p>
          <p>For each claim the network predicts what the speaker said and which words signal doubt. The lab uses those predictions to offer a change for review, ask for confirmation or hold the claim back. It builds the question from the proposed fact.</p>
          <h2>How often did it ask the right question?</h2>
          <p>On unfamiliar wording, the writer asked about ${ratio(model.targeted,model.needed)} uncertain claims. It also asked ${model.overask} unnecessary questions. The table shows how it treated each kind of claim before the user replied.</p>
          <div class="scrolltable" tabindex="0" role="region" aria-label="Decisions by claim type">
            <table><thead><tr><th scope="col">Claim</th><th scope="col">Asked</th><th scope="col">Sent to review</th><th scope="col">Held</th></tr></thead>
            <tbody>${[['Uncertain','ASK'],['Affirmed','REVIEW'],['Denied','HOLD']].map(([label,key])=>
              `<tr><th scope="row">${label}</th>${['ASK','REVIEW','HOLD'].map(action=>
                `<td>${action===key?'<strong>'+confusion[key][action]+'</strong>':confusion[key][action]}</td>`).join('')}</tr>`).join('')}
            </tbody></table>
          </div>
          <p>The writer got both claims right in ${ratio(model.exact,model.n)} reports. We required the right decision and the exact fact for every question or proposed change. We also paired reports that switched doubt from one fact to the other. It got both versions right in ${ratio(swaps['1.10'],groups.first['1.10'].n)} pairs.</p>
          <p>An independent AI agent wrote 48 sets of five reports. Each set used four combinations of names, sources and values. These substitutions reuse the same wording. All the underlying fact patterns occurred in training, but none of the complete reports matched after we removed names, values and punctuation.</p>
          <h2>When doubt comes later</h2>
          <p>“Miro likes red and Véla works as an artist. The colour is right, but I’m not sure about the job.” The model sent both claims to review. It should have asked about Véla’s job.</p>
          <p>After seeing this failure we tried a narrower test. We repeated each wording with different facts and switched which claim was uncertain. Each pair had to work in both directions.</p>
          <div class="scrolltable" tabindex="0" role="region" aria-label="Follow-up tests of qualification wording">
            <table><thead><tr><th scope="col">How the speaker qualified the report</th><th scope="col">Pairs correct</th></tr></thead>
            <tbody>${[['adjacent','“I think” beside one fact, “I know” beside the other'],
              ['local_modal','“Perhaps” after one fact'],
              ['ordinal','“I am unsure about the first fact”'],
              ['ordinal_contrast','“Unsure about the first fact but certain of the second fact”'],
              ['field_contrast','“Unsure about the colour claim but certain of the job claim”'],
              ['field_swapped','“The colour claim is uncertain, but the job claim is confirmed”']]
              .map(([key,label])=>`<tr><th scope="row">${label}</th><td>${ratio(probes[key].swapped,probes[key].pairs)}</td></tr>`).join('')}
            </tbody></table>
          </div>
          <p>In the longer first-versus-second example, the model asked about both claims every time. When the speaker named the fields, it sent both straight to review. These fixed examples show why the model needs to connect a later qualification with the earlier fact it describes.</p>
          <h2>Before anything changes</h2>
          <p>In the lab, <strong>Yes</strong> makes a claim eligible for review. <strong>No</strong> and <strong>Not sure</strong> leave that fact alone. You choose each change to save. Checking the proposal matters because ${model.uncertain_review} uncertain and ${model.denied_review} denied claims reached review without a question.</p>
          <p>To measure the consequences, we simulated answering every question the same way and accepting all eligible changes. We ran each report with all three replies. XDB preserved all ${count(storage.stored)} events on reopening. Even when every reply was “No”, ${storage.by_reply.no.extra} unwanted changes got through because the writer had skipped the question.</p>
          <p>Try fictional examples. XDB keeps the original report with each saved fact, including any neighbouring claim you skipped.</p>
          <div class="downloads">
            <a href="index.html">Run the experiment ${icon('right',16)}</a>
            <a href="@/downloads/language-nca-one-ten.zip" download="Language-NCA-1.10.zip">Study, code and traces · ZIP ${icon('down',16)}</a>
            <a href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-1.10">Browse on GitHub ${icon('external',16)}</a>
          </div>
        </div>
        <aside>
          <div class="art"><svg viewBox="0 0 320 170" role="img" aria-label="Review Alice’s city and ask about Dana’s city.">
            ${[['Alice','Sydney','Review','#007564'],['Dana','Hobart','Ask','#a44900']].map(([name,city,action,colour],i)=>`
              <g transform="translate(0 ${53+i*64})" font-size="15">
                <rect x="18" y="-24" width="284" height="48" fill="white" stroke="#d9e3fa" rx="10"/>
                <text x="34" y="5" fill="#1b2940">${name} · ${city}</text>
                <path d="M162 0h17m-6-6 6 6-6 6" fill="none" stroke="${colour}" stroke-width="1.8"/>
                <text x="205" y="5" fill="${colour}">${action}</text>
              </g>`).join('')}
          </svg></div>
          <div class="asidetext"><h3>Who needs to confirm?</h3>
            <p>Switch between <strong>Dana uncertain</strong> and <strong>Alice uncertain</strong>. Check which question the writer asks.</p>
            <a class="button primary" href="index.html">Open Language NCA 1.10 ${icon('right')}</a>
          </div>
        </aside>
      </div>
      <div class="next"><span class="mono">Previous lab</span><a href="../language-nca-one-nine/index.html">Language NCA 1.9 ${icon('right',25)}</a></div>
    </article>`);
}
