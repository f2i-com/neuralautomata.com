import {apps} from './softn.mjs';
import {writerIds} from './recall-writers.mjs';
import {nca,ncaReplay,ncaBinding,ncaCorrections,ncaRelationships,ncaLanguage,ncaContext,ncaDirection,ncaLinked,ncaShared,ncaComparison,ncaSymmetry} from './recall-nca.mjs';

const experiments='https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/';
const lab=([id,name])=>[name,'@/experiments/'+id+'/index.html'];
const language=[
  ['language-nca-two-eleven','Language NCA 2.11'],
  ['language-nca-two-fourteen','Language NCA 2.14'],
  ['language-nca-two-thirteen','Language NCA 2.13'],
  ['language-nca-two-twelve','Language NCA 2.12'],
  ['language-nca-two-ten','Language NCA 2.10'],
  ['language-nca-two-nine','Language NCA 2.9'],
  ['language-nca-two-eight','Language NCA 2.8'],
  ['language-nca-two-seven','Language NCA 2.7'],
  ['language-nca-two-six','Language NCA 2.6'],
  ['language-nca-two-five','Language NCA 2.5'],
  ['language-nca-two-four','Language NCA 2.4'],
  ['language-nca-two-three','Language NCA 2.3'],
  ['language-nca-two-two','Language NCA 2.2'],
  ['language-nca-two','Language NCA 2.0'],
  ['language-nca-one-seventeen','Language NCA 1.17'],
  ['language-nca-one-sixteen','Language NCA 1.16'],
  ['language-nca-one-fifteen','Language NCA 1.15'],
  ['language-nca-one-thirteen','Language NCA 1.13'],
  ['language-nca-one-twelve','Language NCA 1.12'],
  ['language-nca-one-eleven','Language NCA 1.11'],
  ['language-nca-one-ten','Language NCA 1.10'],
  ['language-nca-one-nine','Language NCA 1.9'],
  ['language-nca-one-seven','Language NCA 1.7'],
  ['language-nca-one-six','Language NCA 1.6'],
  ['language-nca-one-five','Language NCA 1.5'],
  ['language-nca-one-four','Language NCA 1.4'],
  ['language-nca-one-three','Language NCA 1.3'],
  ['language-nca-one-two','Language NCA 1.2'],
  ['language-nca-one-one','Language NCA 1.1'],
  ['language-nca-one','Language NCA 1.0']
].map(([id,name])=>id==='language-nca-two-seven'
  ? [name,'https://neuralautomata.com/experiments/'+id+'/index.html']
  : lab([id,name]));
const memory=[ncaSymmetry,ncaComparison,ncaShared,ncaLinked,ncaDirection,ncaContext,ncaLanguage,ncaRelationships,ncaCorrections,ncaBinding,ncaReplay,nca].map(lab);
// SoftN shows recommended models first. Use numeric release order here instead.
const writers=apps.filter(([id])=>writerIds.includes(id))
  .sort((a,b)=>a[0]==='recall-chat'?1:b[0]==='recall-chat'?-1:b[1].localeCompare(a[1],'en-AU',{numeric:true}))
  .map(([id,name])=>[name,'@/softn/index.html#'+id]);
const chat=[...writers,['Recall 4','@/experiments/recall/index.html']];

const families=[
  {id:'language-nca',tag:'Language',versions:language,
   description:'Teach a reply, choose event or situation scope, and test which changes in wording matter.',
   resources:[['2.11 study','@/experiments/language-nca-two-eleven/study.html'],['2.14 evidence reader','@/experiments/language-nca-two-fourteen/index.html'],['2.13 retention','@/experiments/language-nca-two-thirteen/index.html'],['2.12 clarification','@/experiments/language-nca-two-twelve/index.html'],['2.10 scope study','@/experiments/language-nca-two-ten/index.html'],['Book Mode','https://neuralautomata.com/experiments/language-nca-two-seven/book.html']]},
  {id:'recall-nca',tag:'Memory',versions:memory,
   description:'Follow relationships through a grid. Change a clue and trace the new answer.',
   resources:[['Read the study',experiments.replace('/tree/','/blob/')+'recall-nca-1.11/MULTIHOP.md']]},
  {id:'recall',tag:'Chat in SoftN',versions:chat,
   description:chat[0][0]==='Recall 7.1'
     ?'Rename a project and change the subject. Does Recall remember the new name?'
     :'Try a conversation with Recall in SoftN. Check what it remembers after a change of subject.',
   resources:[['Training',experiments+(chat[0][0]==='Recall 7.1'?'recall-six/v71':'recall-six')],['First paper','@/research/recall-chat/index.html']]}
];

export function appGroups(icon,home=false){
  return `<section class="app-groups" id="app-versions" aria-labelledby="app-group-title">
    <div class="sectionhead"><h2 id="app-group-title">${home?'Latest apps':'App versions'}</h2>
      <a class="more" href="${home?'@/experiments/index.html#app-versions':'@/softn/index.html#catalogue'}">${home?'All app versions':'SoftN catalogue'} ${icon('right',18)}</a>
    </div>
    <div class="app-families">${families.map(({id,tag,versions,description,resources})=>{
      const [[title,href],...earlier]=versions;
      return `<article class="app-family" data-family="${id}">
        <a class="app-launch" href="${href}">
          <span class="mono">${tag}</span>
          <h3>${title} ${icon('right',22)}</h3>
          <p>${description}</p>
        </a>
        <div class="app-reading">${resources.map(([label,url])=>`<a href="${url}">${label} ${icon(url.startsWith('https:')?'external':'right',14)}</a>`).join('')}</div>
        ${home?'':`<details>
          <summary>Earlier versions (${earlier.length})</summary>
          <div class="app-history">${earlier.map(([label,url])=>`<a href="${url}">${label} ${icon('right',14)}</a>`).join('')}</div>
        </details>`}
      </article>`;
    }).join('')}</div>
  </section>`;
}
