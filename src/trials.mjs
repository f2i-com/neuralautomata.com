import {recallApps,isLab,conversation} from './recall-lab-index.mjs';
import {conversationPage} from './conversation-page.mjs';
import {labPanel,labPage} from './recall-labs.mjs';
import * as studio from './series.mjs';
import * as fresh from './local-rules.mjs';
import * as local from './neighbours.mjs';
import * as emergent from './emergence.mjs';
import * as next from './followups.mjs';
import {notes} from './trial-notes.mjs';

import {entry,recallLab,recallPage} from './recall.mjs';

export const trials=[
  entry,
  conversation,
  ...recallApps,
  ...studio.series,
  ...fresh.rules,
  ...local.neighbours,
  ...emergent.experiments,
  ...next.followups,
  ['swap','Memory swap','Exchange two addresses. Do the memories move with them?'],
  ['freeze','Freeze frame','Stop cells outside a wound and measure how quickly a flower repairs.'],
  ['maze','Wave maze','A path fits through the shortcut. Will a wave take the same route?']
];
const labels={
  ...studio.labels,
  ...fresh.labels,
  ...local.labels,
  ...emergent.labels,
  ...next.labels,
  swap:['01','Four memory tiles','The left holds four symbols. Swap where two tiles look for their symbols. How many on the right still match?'],
  freeze:['02','Neural repair','Both flowers lose their centres. Pause the outer cells on the left and the same number of scattered cells on the right. Which flower heals first?'],
  maze:['03','Neural prediction','White marks the start and gold marks the goal. The wave needs two neighbours to move on. Can it fit through the shortest route?']
};
const dropdown=(id,label,values)=>`<label class="trial-select">${label}<select id="${id}">${values.map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>`;
const toggle=(id,label,checked=false)=>`<label class="trial-toggle"><input type="checkbox" id="${id}"${checked?' checked':''}>${label}</label>`;
const buttons=(id,items)=>`<div class="pick" aria-label="${id}" role="group">${items.map(([name,title])=>`<button type="button" id="${name}">${title}</button>`).join('')}</div>`;
const group={
  ...studio.controls(dropdown,buttons,toggle),
  ...fresh.controls(dropdown,buttons,toggle),
  ...local.controls(dropdown,buttons,toggle),
  ...emergent.controls(dropdown,buttons),
  ...next.instruments(dropdown,buttons),
  swap:`${dropdown('bank','Memory',[['local','One per tile'],['shared','Shared code'],['fixed','Single address'],['none','No memory']])}
    ${dropdown('addresses','Pair to swap',[['01','Top two'],['23','Bottom two'],['02','Left two'],['13','Right two'],['03','Diagonal ↘'],['12','Diagonal ↗']])}
    ${toggle('noise','Noisy relays')}
    <span class="trial-label">Read after</span>${buttons('Delay in steps',[1,8,32,128].map(t=>['d'+t,t]))}
    <div class="trial-actions"><button type="button" id="exchange">Swap pair</button><button type="button" id="fresh">New cues</button></div>`,
  freeze:`${dropdown('radius','Freeze outside',[16,15,22,28,36,46].map(n=>[n,n===15?'15 · freeze all':n===46?'46 · freeze none':n+' cells']))}
    ${dropdown('schedule','Update order',[1,7,13,29,43].map(n=>[n,n]))}
    ${toggle('showmask','Tint frozen cells blue',true)}
    ${toggle('block','Silence frozen cells',true)}
    <span class="trial-label">Jump to step</span>${buttons('Repair step',[0,10,30,60].map(t=>['f'+t,t]))}`,
  maze:`${dropdown('gap','Opening',[1,2,3,4,5,6,0].map(n=>[n,n===0?'Closed':n===1?'1 cell':n+' cells']))}
    ${dropdown('source','Start from',[['left','Left'],['right','Right']])}
    ${dropdown('layout','Maze',Array.from({length:12},(_,i)=>[i+1,'Layout '+(i+1)]))}
    <span class="trial-label">Arrival map</span>${buttons('Layer',[['wave','Wave'],['bfs','Path'],['lag','Delay'],['neural','Model']])}
    ${toggle('path','Trace shortest route',true)}`
};
const headlines={
  ...studio.headlines,
  ...fresh.headlines,
  ...local.headlines,
  ...emergent.headlines,
  ...next.headlines,
  swap:['Written cues','Readout'],
  freeze:['Outside','Random'],
  maze:['Wave arrival','Goal · amber']
};
const metrics={
  ...studio.metrics,
  ...fresh.metrics,
  ...local.metrics,
  ...emergent.metrics,
  ...next.metrics,
  swap:['Cues','Readout','Correct tiles'],
  freeze:['Outside','Scattered','No freeze'],
  maze:['Shortest path','Wave arrival','Model arrival']
};
export function instrument(id,portable=false){
  if(isLab(id))return labPanel(id,portable);
  if(id==='recall')return recallLab(portable);
  const title=trials.find(t=>t[0]===id)[1];
  const [,type,intro]=labels[id];
  return `<div class="trial trial-${id}" id="trial">
    <div class="display">
      <div class="hud"><span id="left">${headlines[id][0]}</span><span id="right">${headlines[id][1]}</span></div>
      <div class="readings"><canvas id="plot" width="172" height="78" aria-label="${title} experiment. Measurements appear below."></canvas><span id="startup" role="status">Preparing grid…</span></div>
      <div id="legend" class="key"></div>
      <div class="scrub">
        <button type="button" id="play">Run</button><button type="button" id="step">Step</button><button type="button" id="reset">Reset</button>
        <span id="counter">Step 0</span>
      </div>
    </div>
    <div class="config">
      <div class="experiment-tag">${type}</div>
      <h2>${title}</h2><p>${intro}</p>
      <button type="button" id="example" class="example">Try an example</button>
      ${portable?group[id].replace('id="schedule"','id="schedule" disabled'):group[id]}
    </div>
    <div class="results">${metrics[id].map((title,i)=>`<div><span>${title}</span><strong id="value${i}">–</strong><small id="note${i}"></small></div>`).join('')}</div>
    <p class="finding" id="finding" role="status"></p>
  </div>
  ${portable?`<p class="portable-note">${id==='freeze'?'Recorded ZIPP trials · Seed 1 · Replay paired simulations with the original masks and measurements.':'Local simulation · SoftN'} </p>`:''}`;
}
export function trialPage(key,icon,header){
  if(key===conversation[0])return conversationPage(icon,header);
  if(isLab(key))return labPage(key,icon,header);
  if(key==='recall')return recallPage(icon,header);
  const title=trials.find(t=>t[0]===key)[1];
  const series=studio.collectionFor(key);
  const kit=series||(fresh.rules.some(([id])=>id===key)?'rules':emergent.experiments.some(([id])=>id===key)?'emergence':local.neighbours.some(([id])=>id===key)?'neighbours':'');
  return `<div class="wrap patterns">${header}
    ${instrument(key)}
    ${series?'<div class="share-settings"><button id="share-run" type="button" disabled>Share this run</button><span>Link includes the settings and step.</span><input type="url" readonly aria-label="Link to these settings" id="share-url" hidden></div>':''}
    <div class="lab-credit"><a href="@/softn/index.html#${key}">Run in SoftN ${icon('right',15)}</a><a download href="@/downloads/${key}.softn">Download for SoftN ${icon('download',15)}</a><a href="https://www.zipp.org/">Powered by ZIPP <span id="processor"></span> ${icon('external',14)}</a></div>
    <section class="observations" aria-label="${title} research">
      <div class="experiment-text">${notes[key].body}
        <a class="more" href="@/data/${key}.csv" download>Download measurements · CSV ${icon('download',16)}</a>
        ${kit?`<a class="more" href="@/downloads/${kit}.zip" download>Download all ${series?'five':'three'} projects, rules and tests ${icon('download',16)}</a>`
          :`<a class="more" href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/${key}">See source and tests ${icon('external',16)}</a>`}
      </div>
      <div class="sources"><div class="eyebrow">Related research</div>
        ${notes[key].refs.map(([url,t,d])=>`<a href="${url}"><strong>${t} ${icon('external',15)}</strong><p>${d}</p></a>`).join('')}
      </div>
    </section>
  </div>`;
}
