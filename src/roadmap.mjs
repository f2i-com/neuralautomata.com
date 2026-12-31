import {collections} from './series.mjs';
const plan=[
  ['Memory & learning','Can a memory survive losing its cells?',[
    ['Selective communication','Decide how often to pay for distant information.'],
    ['Memory transplantation','Copy the same amount of state in groups or scattered across a second memory.'],
    ['Distributed memory','Erase up to 90% of the cells. Does the location of the damage matter?'],
    ['Sleep and consolidation','Give a damaged memory time without input. Do mistakes fade or spread?'],
    ['Adaptive thinking','Stop early when a cell has a complete answer and count how often it stops too soon.']
  ]],
  ['Artificial life','What can a group do that one agent cannot?',[
    ['Digital evolution','Let better foragers leave more descendants. Compare the result with random parents.'],
    ['Emergent language','Reward correct guesses without telling either population which signal to use.'],
    ['Artificial ecosystem','Open a passage between two habitats. Track movement and survival as food regrows.'],
    ['Collective intelligence','Let scouts exchange what they know when they meet in a maze.'],
    ['Artificial civilisation','Change how far offers can travel between neighbours with different resources.']
  ]],
  ['Visual computing','What can tiny repeated computations build?',[
    ['Living compression','Count every stored sample and learned weight when rebuilding a picture.'],
    ['Infinite worlds','Join independently generated sections of terrain and check their edges.'],
    ['Neural circuits','Give trained cells logic, addition and a clocked register to implement.'],
    ['Morphing matter','Ask a single network to grow different shapes by changing the starting signal.'],
    ['Self-repairing computers','Interrupt a calculation and see how many correct answers survive broken routes.']
  ]]
];
export function roadmap(icon){
  return `<div class="wrap indexpage roadmap"><div class="intro">
    <div class="eyebrow">Research programme</div><h1>Fifteen experiments</h1>
    <p>Start with a single memory. Then change the rules for a crowd, a landscape or a circuit. Each study changes one part of a system and lets you inspect the result.</p>
    <div class="map-jumps">${plan.map(([title],i)=>'<a href="#stage-'+(i+1)+'">'+title+'</a>').join('')}<a href="#beyond">Persistent memory</a></div>
    </div>
    ${plan.map(([name,question,items],i)=>{
      const collection=collections[i];
      return `<section id="stage-${i+1}"><div class="eyebrow">Stage ${i+1} · ${name}</div>
        <div class="sectionhead"><h2>${question}</h2>${collection?'<a class="more" download href="@/downloads/'+collection[0]+'.zip">Download five projects '+icon('download',16)+'</a>':'<span>In development</span>'}</div>
        ${items.map(([title,idea],j)=>{
          const study=collection?.[2][j];
          return `<div class="map-row"><span>${String(i*5+j+1).padStart(2,'0')}</span>
            ${study?`<img src="@/figures/${study.id}.png" loading="lazy" alt="">`:'<div></div>'}
            <div><h3>${title}</h3><p>${idea}</p></div>
            ${study?`<div><a class="more" href="@/experiments/${study.id}/index.html">${study.title} ${icon('right',16)}</a><a href="@/softn/index.html#${study.id}">Open in SoftN</a></div>`:''}</div>`;
        }).join('')}</section>`;
    }).join('')}
    <section id="beyond"><div class="eyebrow">Proposed benchmark</div>
      <h2>A cellular language model with persistent memory</h2>
      <p>Can a model remember a new association across sessions with its learned weights held fixed? Our <a href="@/research/cellular-memory/index.html">memory study</a> tested addressed values. <a href="@/experiments/influence/index.html">Cue trace</a> measured how one letter affects a prediction. The next question is whether a model can choose when to consult a persistent memory and when to revise it.</p>
      <p>One possible test would give the same local network to every position. It would process tokens, request occasional distant messages and update a working memory until a stop signal triggers a prediction. A separate memory would carry selected associations between sessions. During gaps, local votes could repair damaged entries. Quiet repair shows why correlated errors deserve a separate test.</p>
      <p>Compare against a GRU and a Transformer with similar parameter counts. Report storage for persistent state separately, give each model the same examples and test both familiar and longer sequences. Measure correct recall after changes, response time and peak memory. Repeat with the memory cleared, damaged or left idle. This combined model and benchmark are future work.</p>
    </section></div>`;
}
