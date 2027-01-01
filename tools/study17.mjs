import {existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {page,icon} from '../src/pages.mjs';

export function study17(write) {
  const dir=new URL('../experiments/language-nca-1.7/',import.meta.url);
  const archive=new URL('Language-NCA-1.7.zip',dir);
  if(!existsSync(archive)){
    execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8','bundle.py'],{cwd:dir});
  }
  write('downloads/language-nca-one-seven.zip',readFileSync(archive));
  const data=JSON.parse(readFileSync(new URL('results/scores.json',dir),'utf8'));
  const rows=[['now','Current'],['numbered','Current + ID'],['past','Past'],['both','Past + ID']];
  const result=(version,key)=>data.models[version].forms[key].exact+'/'+data.n;
  const dates=[[2004,'Vera','Darwin'],[2012,'Vera','Perth'],[2017,'Otis','Hobart'],[2022,'Otis','Sydney']];
  return page('experiments/language-nca-one-seven/study.html','Language NCA 1.7 · Reading the past',
    'A small language model separates ticket numbers from years and follows relationships through dated cellular memory.',`
    <article class="wrap">
      <a href="@/research/index.html" class="back">${icon('left',17)}All research</a>
      <div class="paper">
        <div class="articleintro">
          <div class="eyebrow">Language NCA 1.7 &nbsp; / &nbsp; Memory</div>
          <h1>What was true in 2012?</h1>
          <p>In “For ticket 2019, as of 2012,” both numbers look like years. Which one tells the reader when to look?</p>
        </div>
        <div class="prose">
          <h2>One question, four answers</h2>
          <p>Start with Lance. Find the person he trusts and follow the next four relationships. Where does the last person live? Changing the year can change both the city and the person you reach.</p>
          <p>In 2012 the first link leads to Alice and the last to Vera in Perth. In 2017 Lance trusts Dana instead. The path now ends at Otis in Hobart. The ticket number stays the same.</p>
          <h2>How the reader chooses</h2>
          <p>The model sees the words around each number with its digits hidden. It labels the number as a year or an identifier. The program copies the selected year, then replays the reports through that year into a cellular grid. Every step uses the same cutoff.</p>
          <p>History stays in a separate log. A later correction can change what the records say about 2012. Newer events cannot supply missing facts from earlier years. A missing link returns “Unknown” and conflicting sources return “Conflict”.</p>
          <h2>Results on unfamiliar wording</h2>
          <p>We tested 64 groups of four questions. For each question, the reader had to choose the correct time and follow the entire path, including sources, across three versions of the evidence. We changed the historical and current reports separately.</p>
          <div class="scrolltable" tabindex="0" role="region" aria-label="Correct paths by question type"><table>
            <thead><tr><th scope="col">Question</th><th scope="col">1.6</th><th scope="col">1.7</th></tr></thead>
            <tbody>${rows.map(([k,title],i)=>`<tr><th scope="row">${title}</th><td>${i<2?result('1.6',k):'—'}</td><td>${result('1.7',k)}</td></tr>`).join('')}</tbody>
          </table></div>
          <h2>What the numbers mean</h2>
          <p>Version 1.6 was designed to decline historical questions. Version 1.7 got all four questions right in ${data.models['1.7'].complete} groups. On questions with both numbers, always choosing the first would have yielded 20 correct paths. Always choosing the last would have yielded 27.</p>
          <h2>What still goes wrong</h2>
          <p>One question asked about a person Nico trusted who also trusted someone. The model chose 2010 correctly but followed two trust links when it needed three. In another case it read “inquiry logged as 1997” as a date.</p>
          <p>These questions use a limited vocabulary and up to four reads. A separate test with one fixed phrasing reached 600 correct historical paths out of 600 through six reads. Both the cellular grid and a conventional store produced the same answers.</p>
          <h2>Explore the evidence</h2>
          <div class="downloads"><a href="index.html">Run the experiment ${icon('right',16)}</a>
          <a href="@/downloads/language-nca-one-seven.zip" download>Study, code and traces · ZIP ${icon('down',16)}</a></div>
        </div>
        <aside>
          <svg viewBox="0 0 316 182" role="img" aria-label="Four example snapshots from 2004 to 2022. The first two lead to Vera, the next two to Otis.">
            <rect width="316" height="182" fill="#f2f6ff" rx="14"/>
            <path d="M36 31 V152" stroke="#a7bdfb" stroke-width="2"/>
            ${dates.map(([y,n,c],i)=>`<g transform="translate(0 ${31+40*i})" font-size="15">
              <circle cx="36" r="${i===1?7:4}" fill="#174eff"/>
              <text x="58" y="5" fill="#174eff">${y}</text><text x="127" y="5" fill="#1b2940">${n} → ${c}</text>
            </g>`).join('')}
          </svg>
          <div class="asidetext"><h3>Try the timeline</h3>
            <p>Select a year, reroute a relationship or change a report. Watch each read on the grid.</p>
            <a class="button primary" href="index.html">Open Language NCA 1.7 ${icon('right')}</a>
          </div>
        </aside>
      </div>
      <div class="next"><span class="mono">Previous experiment</span><a href="../language-nca-one-six/index.html">Language NCA 1.6 ${icon('right',25)}</a></div>
    </article>`);
}
