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
    <section id="beyond"><div class="eyebrow">Live benchmark</div>
      <h2>A cellular language model with persistent memory</h2>
      <p>Teach Mira a favourite colour, leave and come back. Does the model still know it? <a href="@/experiments/recall/index.html">Recall</a> builds on our <a href="@/research/cellular-memory/index.html">memory study</a> and <a href="@/experiments/influence/index.html">Cue trace</a>. A shared local rule learns when to read and write memory cells while predicting the next word.</p>
      <p>Recall 4 tracks multiple facts for each person. Give Mira a job and a city, move her to a new city and ask about her job. Compare the results with a GRU, a Transformer and a control that groups all topics together.</p>
      <p>In <a href="@/experiments/recall-conversation/index.html">Recall Conversation</a>, a small Transformer can follow a chain of five facts. Try a correction and ask the same question again. <a href="@/experiments/recall-conversation/study.html">Explore the recorded trials</a> to separate language errors from forgotten facts.</p>
      <p>Explore five Recall experiments. Start with <a href="@/experiments/recall-sleep/index.html">Sleep</a> and <a href="@/experiments/recall-contradiction/index.html">Contradiction</a>. Then test <a href="@/experiments/recall-forgetting/index.html">Forgetting</a>, <a href="@/experiments/recall-association/index.html">Association</a> and <a href="@/experiments/recall-dreaming/index.html">Dreaming</a> in separate copies of the model.</p>
      <div class="map-jumps"><a href="@/experiments/recall/index.html">Try Recall</a><a href="@/experiments/recall/index.html#benchmark">Read the results</a><a href="@/softn/index.html#recall">Open in SoftN</a></div>
    </section></div>`;
}
