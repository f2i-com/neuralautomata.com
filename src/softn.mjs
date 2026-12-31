import {recallApps,isLab,conversation} from './recall-lab-index.mjs';
import {catalogue} from './catalogue.mjs';
import {selected,selectedApps} from './playground.mjs';
import {series,collectionFor} from './series.mjs';
import {labNav} from './lab-nav.mjs';
import {rules} from './local-rules.mjs';
import {neighbours} from './neighbours.mjs';
import {experiments} from './emergence.mjs';
import {followups} from './followups.mjs';
import {entry} from './recall.mjs';
import {hasSixOne,hasSixTwo,hasSixThree} from './recall-writers.mjs';
export const apps=[
  ...selectedApps,
  entry,
  ['recall-chat','Recall Chat','Chat with a 49.75M-parameter model trained from scratch. Change the plan, hide the history and see how its answer changes. Runs on ZIPP in SoftN. The download includes the model.'],
  ...(hasSixThree?[['recall-six-three','Recall 6.3','Take a detour in a longer chat, then ask about an earlier detail in your own words. See which message supplied the answer. Runs on your device with ZIPP in SoftN.']]:[]),
  ...(hasSixTwo?[['recall-six-two','Recall 6.2','Introduce yourself, change the subject and ask a follow-up about someone else. Choose which facts Recall remembers between chats. Runs on your device with ZIPP in SoftN.']]:[]),
  ...(hasSixOne?[['recall-six-one','Recall 6.1','Say “hey”, chat about your day or teach Recall a fact. See how the updated writer turns saved facts into replies. Runs offline on ZIPP in SoftN.']]:[]),
  ['recall-six','Recall 6','Ask one writer the same question four ways. Compare the words it generates with the facts it finds using cellular memory, a graph or both. Includes the 50 MB writer for offline use.'],
  conversation,
  ...recallApps,
  ...series,
  ...rules,
  ...neighbours,
  ...experiments,
  ...followups,
  ['reach','Signal reach','How much of a sequence can one output see? Compare two local inputs per step with communication across the whole prefix.'],
  ['relay','Relay brain','Send a signal through three stacked circuits. Cut a bridge or change the update clock and measure arrival at the motor.'],
  ['swap','Memory swap','Four rings store four bytes. Change the read addresses or add noise to the relays.'],
  ['freeze','Freeze frame','Replay measured ZIPP trials for seed 1. Silence frozen cells or leave their messages available.'],
  ['maze','Wave maze','Compare an exact wave with a learned local rule and a shortest-path search.'],
  ['pulse','Pulse Garden','Draw barriers, trigger waves and test the minimum opening for a pulse.']
];
const detail={
  reach:`<h3>What counts as reaching an output?</h3><p>Select output 64. With two left neighbours, each local step extends its possible inputs by two. Ten steps therefore reach 21 positions including the output itself. Turn on prefix communication and a direct route from every earlier position opens at step 3. Future inputs stay excluded. We checked every input and output pair for seven radii and eleven depths under both settings.</p><p>A path tells us that a position could matter. In <a href="#influence">Cue trace</a> you can change one input and measure how a trained model responds. Luo and colleagues discuss this distinction in <a href="https://arxiv.org/abs/1701.04128">Understanding the Effective Receptive Field</a>.</p>`,
  relay:`<h3>What does the clock cost?</h3><p>A sensor launches a pulse into 102 wired cells across three layers. A cell can fire once per pulse. Updates read the preceding step, so a signal cannot travel an entire wire in a single tick. Alternating phases let only one colour of a checkerboard accept a signal at each step.</p><p>With both bridges available the first arrival takes 34 steps. Turn off the direct bridge and the alternative takes 56. Disabling the alternating clock saves two steps in both cases. Removing both bridges disconnects the motor. We also cut each of the 100 intermediate relays in turn. With both bridges available, 19 cuts broke the connection. With only the direct bridge, 29 cuts broke it. These are fixed routes. No learning or intelligence is implied.</p><p>For an example of trained local updates with asynchronous timing, see <a href="https://arxiv.org/abs/2609.36126">Reasoning with Neural Cellular Automata</a>.</p>`
};
function links(key,icon){
  if(key==='recall-six-three')return `<a class="more" href="@/softn/index.html#${hasSixTwo?'recall-six-two':'recall-six'}">Try Recall ${hasSixTwo?'6.2':'6'} ${icon('right',15)}</a>
    <a class="more" href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/recall-six/v63">Training and results ${icon('external',15)}</a>`;
  if(key==='recall-six-two')return `<a class="more" href="@/softn/index.html#${hasSixOne?'recall-six-one':'recall-six'}">Try Recall ${hasSixOne?'6.1':'6'} ${icon('right',15)}</a>
    <a class="more" href="@/research/recall-chat/index.html">Read about the original writer ${icon('right',15)}</a>`;
  if(key==='recall-six-one')return `<a class="more" href="@/softn/index.html#recall-six">Try Recall 6 ${icon('right',15)}</a>
    <a class="more" href="@/research/recall-chat/index.html">Read about the original writer ${icon('right',15)}</a>`;
  if(key==='recall-six')return `<a class="more" href="@/softn/index.html#recall-chat">Try Recall Chat ${icon('right',15)}</a>
    <a class="more" href="@/experiments/recall-conversation/index.html">Explore cellular memory ${icon('right',15)}</a>`;
  if(key==='recall-chat')return `<a class="more" href="@/research/recall-chat/index.html">Read the technical paper ${icon('right',15)}</a>
    <a class="more" href="@/softn/index.html#recall-conversation">Try the earlier memory lab ${icon('right',15)}</a>`;
  if(key===conversation[0])return `<a class="more" href="@/experiments/recall-conversation/index.html">Open ZIPP demo ${icon('right',15)}</a>
    <a class="more" href="@/experiments/recall-conversation/study.html">Explore the results ${icon('right',15)}</a>
    <a class="more" download href="@/downloads/recall-conversation.zip">Models, data and tests ${icon('download',15)}</a>`;
  const research=selected.find(s=>s.slug===key);
  if(research)return `<a class="more" href="@/playground/index.html#${research.id}">Open ZIPP playground ${icon('right',15)}</a>
    <a class="more" href="@/research/${key}/index.html">Read the study ${icon('right',15)}</a>`;
  const pack=isLab(key)?'recall-labs':key==='recall'?'recall':collectionFor(key)||Object.entries({rules,neighbours,emergence:experiments})
    .find(([,rows])=>rows.some(([id])=>id===key))?.[0];
  const source=pack?`<a class="more" download href="@/downloads/${pack}.zip">${key==='recall'?'Models, data and tests':'Projects, rules and tests'} ${icon('download',15)}</a>`
    :`<a class="more" href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/${key}">View source ${icon('external',15)}</a>`;
  const article=['reach','relay'].includes(key)?'':`<a class="more" href="@/experiments/${key==='pulse'?'index.html#pulse':key+'/index.html'}">Read the experiment ${icon('right',15)}</a>`;
  return `${source}<a class="more" download href="@/data/${key==='recall'?'conversation-measurements':key}.csv">Measurements · CSV ${icon('download',15)}</a>${article}`;
}
export function softn(icon){
  return `<div class="wrap player">
    <div class="sectionhead"><h1>SoftN projects</h1><a class="more" href="@/experiments/index.html">Pattern lab ${icon('right')}</a></div>
    ${catalogue(icon,apps,true)}
    <div id="active-project" hidden>
    <a class="more back-apps" href="@/softn/index.html">← All SoftN apps</a>
    ${labNav(apps.map(([k,t])=>[k,t,'#'+k]),apps[0][0],true)}
    <div class="app-area"><div id="guest"></div><div id="loading" role="status">Opening the local SoftN container…</div></div>
    ${apps.map(([key,title,description])=>`<section data-app="${key}" hidden>
      <div class="app-details"><div><h2>${title}</h2><p>${description}</p></div>
        <a class="button primary" download href="@/downloads/${key==='pulse'?'pulse-garden':key}.softn">Download .softn ${icon('download',17)}</a>
      </div>
      <div class="app-links">${links(key,icon)}</div>
      ${detail[key]?'<div class="app-study">'+detail[key]+'</div>':''}
    </section>`).join('')}
    </div>
    <p class="app-about">These apps run in a <a href="https://softn.com/">SoftN</a> container on this device. The Pattern lab runs ZIPP graphs. These portable projects use local JavaScript or recorded results as described in each study. Download a project to open it again in a SoftN player. <a href="@/softn/NOTICE.txt">Runtime notice</a> · <a href="@/softn/LICENSE.txt">Licence</a></p>
  </div>`;
}
