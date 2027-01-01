import {selected} from './playground.mjs';
import {collections} from './series.mjs';
import {followups} from './followups.mjs';
import {recallApps,conversation,isRecallStudy} from './recall-lab-index.mjs';
import {nca} from './recall-nca.mjs';
import {writerIds} from './recall-writers.mjs';

export function topics(app){
  const groups=collections.map(([,title,items])=>[title,items.map(s=>s.id)]);
  groups[0][1].push('recall');
  return [...groups,
    ['Recall labs',[...(app?[nca[0],...writerIds]:[]),...[conversation,...recallApps].map(([id])=>id)]],
    ['Growth & patterns',app?['copy','snow','ink','pile','freeze','pulse']:['copy','snow','ink','bloom','pile','freeze']],
    ['Memory & order',app?['sort','vote','swap','clock','reach','influence']:['sort','vote','swap','afterimage','clock','influence']],
    ['Signals & motion',app?['chase','sync','jam','maze','traffic','relay']:['chase','sync','jam','maze','traffic','pulse']],
    ...(app?[['Selected research',selected.map(s=>s.slug)]]:[])
  ];
}

function image(id){
  if(id===nca[0]||writerIds.includes(id))return `<div class="art"><img loading="lazy" src="@/figures/${id}.svg" alt=""></div>`;
  const study=selected.find(s=>s.slug===id);
  if(study||id==='relay'||id==='reach')return '<div class="art"><img loading="lazy" src="@/figures/'+(study?.id||(id==='relay'?'relay':'stories'))+'.svg" alt=""></div>';
  const type=isRecallStudy(id)||followups.some(([key])=>key===id)?'svg':'png';
  return `<div class="pattern-image"><img loading="lazy" src="@/figures/${id}.${type}" alt=""></div>`;
}

export function catalogue(icon,items,app=false,omit=[]){
  // The homepage links to the current Recall app. Recall 4 remains in the archive.
  const include=id=>!omit.includes(id);
  const groups=topics(app).map(([title,ids])=>[title,ids.filter(include)]);
  items=items.filter(([id])=>include(id));
  const slug=name=>name.toLowerCase().replace(/[^a-z]+/g,'-');
  const categories=new Map(groups.flatMap(([title,ids])=>ids.map(id=>[id,title])));
  if(categories.size!==items.length||new Set(items.map(row=>row[0])).size!==items.length)
    throw Error('Every app must appear in the directory exactly once');
  const title=app?'SoftN apps':'experiments';
  return `<div data-catalogue id="catalogue">
    <div class="catalogue-tools" hidden>
      <label class="lookup"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input type="search" aria-label="Search ${title}" placeholder="Search ${items.length} ${title}" autocomplete="off" maxlength="100">
      </label>
      <select aria-label="Filter by category"><option value="">All categories</option>${[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([name,ids])=>`<option value="${slug(name)}">${name}</option>`).join('')}</select>
      <button type="button" data-clear>Clear</button>
    </div>
    <p class="catalogue-count" role="status"></p>
    <div class="cards">${items.map(([id,title,description,href])=>{
      if(!categories.has(id))throw Error('Missing category for '+id);
      const aliases=id===conversation[0]?' data-keywords="sleep repair transformer custom fields guided chat relationship hypothesis concepts GRU write training text discovery patterns predictions recurrent persistent cellular memory prose correction train chit chat dialogue reasoning extraction multi-step continual learning"':
        id===nca[0]?' data-keywords="neural cellular automata dual grid learning persistent memory colour color binding damage sleep PyTorch ZIPP"':
        id==='recall-chat'?' data-keywords="50M language model transformer dialogue fineweb corrections context offline local AI"':
        id==='recall-seven-one'?' data-keywords="7.1 seven 249M 250M 1.58 bit trit direct decoder ternary weights longer conversations reminders interrupted projects saved chats thread topic tracking ZIPP"':
        id==='recall-seven'?' data-keywords="7.0 seven 249M 250M 1.58 bit trit direct decoder ternary weights sustained chat context cue earlier detail suggestions baking bread photography turns approved memory ZIPP"':
        id==='recall-six-nine'?' data-keywords="6.9 249M 250M 1.58 bit trit direct decoder ternary weights casual chat response choice listening advice questions direct copy accents spelling names places memory ZIPP"':
        id==='recall-six-eight'?' data-keywords="6.8 249M 250M 1.58 bit trit direct decoder ternary weights natural chat friendly replies topic recall earlier hobbies name clarification memory ZIPP"':
        id==='recall-six-seven'?' data-keywords="6.7 249M 250M 1.58 bit trit direct decoder ternary weights natural chat interruptions topic changes correction graph four clues local memory short evidence ZIPP"':
        id==='recall-six-six'?' data-keywords="6.6 ternary weights 250M 249M trit 1.58 bit direct decoder farewell goodbye reasoning listening correction approved facts local ZIPP"':
        id.startsWith('recall-six-five')?' data-keywords="6.5 accented names Noël Zoë gardening listening reasoning checked cellular memory local ZIPP '+(id.endsWith('large')?'large 250M Q4 4-bit':id.endsWith('ternary')?'large 250M ternary trit':'compact 49.75M')+'"':
        id==='recall-six-four'?' data-keywords="semantic parser will bill listening narrative intent 6.4 cellular memory local 49.75M"':
        id==='recall-six-three'?' data-keywords="different wording paraphrase conversation thread 6.3 evidence offline cellular memory local 49.75M"':
        id==='recall-six-two'?' data-keywords="personal details city hobby continuity topics follow up chat 6.2 evidence offline cellular memory local 49.75M"':
        id==='recall-six-one'?' data-keywords="casual greetings evidence corrections chat dialogue 6.1 local 49.75M"':
        id==='recall-six'?' data-keywords="recall six transformer evidence reasoning corrections local comparison"':'';
      return `<a class="pattern-card"${aliases} data-category="${slug(categories.get(id))}" data-id="${id}" href="${app?'#'+id:href}">
        ${image(id)}
        <div class="cardtext"><span>${categories.get(id)}</span><h3>${title} ${icon('right',18)}</h3><p>${description}</p></div></a>`;
    }).join('')}</div>
    <div class="catalogue-pages" hidden role="group" aria-label="Result pages">
      <button type="button" data-prev aria-label="Previous page">←</button>
      <span></span>
      <button type="button" data-next aria-label="Next page">→</button>
    </div>
  </div>`;
}
