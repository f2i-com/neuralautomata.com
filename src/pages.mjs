import {roadmap} from './roadmap.mjs';
import {paper} from './chat-paper.mjs';
import {hasSixTwo,hasSixThree} from './recall-writers.mjs';
import {studies, repo, nativeLab, f2i} from './content.mjs';
import {trials,trialPage} from './trials.mjs';
import {softn,apps} from './softn.mjs';
import {lab,gallery,patternHeader} from './patterns.mjs';
import {playground,selected} from './playground.mjs';

export const zipp='https://github.com/f2i-com/zipp.org';
const web='https://neuralautomata.com/';
const iconPaths={
  down:'M12 4v16M5 13l7 7 7-7',right:'M4 12h16m-7-7 7 7-7 7',
  left:'M20 12H4m7 7-7-7 7-7',external:'M5 19 19 5M6 5h13v13',
  play:'M7 4 20 12 7 20Z', pause:'M7 5h2v14H7zm8 0h2v14h-2z',
  step:'M5 5l10 7-10 7zM19 5v14',info:'M12 11v5m0-9v.3M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  restart:'M3 11a9 9 0 1 1 2 7 M3 4v7h7',
  shuffle:'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-4m4-5c1-2 2-3 4-3h3m-3-3 3 3-3 3',
  flask:'M9 3h6m-5 0v7L4 19q-.6 2 2 2h12q2.6 0 2-2L14 10V3M7 15h10',
  menu:'M3 7h18M3 17h18',close:'M5 5l14 14M5 19 19 5',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5'
};
export const icon=(name,sz=18)=>`<svg aria-hidden="true" class="i-${name}" width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="${['pause','play','step'].includes(name)?'currentColor':'none'}" stroke="currentColor" stroke-width="${name==='pause'?1.3:1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPaths[name]}"/></svg>`;
const gitIcon=`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5A11.8 11.8 0 0 0 8.27 23.48c.59.11.81-.25.81-.57v-2.22c-3.3.71-4-1.4-4-1.4-.54-1.37-1.32-1.74-1.32-1.74-1.08-.74.08-.72.08-.72 1.2.08 1.83 1.23 1.83 1.23 1.05 1.81 2.77 1.29 3.45.99.11-.77.41-1.29.75-1.59-2.63-.3-5.4-1.32-5.4-5.85 0-1.29.46-2.35 1.23-3.18-.12-.3-.53-1.51.12-3.14 0 0 1-.32 3.25 1.21a11.4 11.4 0 0 1 5.92 0c2.26-1.53 3.25-1.21 3.25-1.21.66 1.63.25 2.84.13 3.14a4.58 4.58 0 0 1 1.22 3.18c0 4.54-2.77 5.55-5.42 5.84.43.37.81 1.1.81 2.22v3.24c0 .32.22.69.82.57A11.8 11.8 0 0 0 12 .5Z"/></svg>`;
export const mark=`<svg width="34" height="34" viewBox="0 0 34 34" xmlns="http://www.w3.org/2000/svg" fill="#174eff" aria-hidden="true">${['00100','01010','10101','01110','00100'].map((row,y)=>[...row].map((s,x)=>s==='1'?`<rect x="${x*7}" y="${y*7}" width="6.1" height="6.1" rx=".7"/>`:'').join('')).join('')}</svg>`;
const homeDescription='We study how simple local rules let neural networks store memories, generate language and grow patterns.';
const brand=`<a href="@/index.html" class="brand">${mark}Neural Automata</a>`;
function header(page){
  return `<a class="skip" href="#main">Skip to content</a>
  <header><div class="wrap mast">${brand}
    <button id="navtoggle" type="button" aria-expanded="false" aria-controls="nav" aria-label="Menu">${icon('menu',24)}${icon('close',24)}</button>
    <nav id="nav" aria-label="Main">${[['research','Research'],['playground','Playground'],['experiments','Pattern lab'],['softn','SoftN apps'],['about','About']].map(([slug,title])=>`<a href="@/${slug}/index.html" ${page.startsWith(slug+'/')?'aria-current="page"':''}>${title}</a>`).join('')}
      <a href="${repo}" class="github">${gitIcon}GitHub ${icon('external',15)}</a>
    </nav></div></header>`;
}
function footer(){
  return `<footer><div class="wrap foot">${brand}<div class="footlinks"><a href="@/research/index.html">Research</a><a href="@/playground/index.html">Playground</a><a href="@/experiments/index.html">Pattern lab</a><a href="@/softn/index.html">SoftN</a><a href="@/about/index.html">About</a></div><a href="${f2i}">A research project by F2i ${icon('external',14)}</a></div></footer>`;
}
export const page=(path,title,description,main,script='')=>{
  const base='../'.repeat(path.split('/').length-1);
  const url=web+path.replace('index.html','');
  const name=title?title+' · Neural Automata':'Neural Automata · Research by F2i';
  return [path,`<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name}</title><meta name="description" content="${description}">
<meta name="theme-color" content="#fcfcfd"><link rel="canonical" href="${url}">
<meta property="og:title" content="${name}"><meta property="og:type" content="website"><meta property="og:description" content="${description}"><meta property="og:url" content="${url}"><meta property="og:image" content="${web}share.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="@/mark.svg" type="image/svg+xml"><link rel="stylesheet" href="@/style.css">${script==="playground"?'<link rel="stylesheet" href="@/lab.css">':''}
${script==='recall'?'<link rel="stylesheet" href="@/recall.css">':''}
${script?.startsWith('recall')?'<link rel="stylesheet" href="@/recall-labs.css">':''}
${script==="patterns"||trials.some(([key])=>key===script)?'<link rel="stylesheet" href="@/patterns.css"><link rel="stylesheet" href="@/trials.css">':''}
${script==="player"?'<link rel="stylesheet" href="@/player.css">':path==='research/recall-chat/index.html'?'<link rel="stylesheet" href="@/chat-paper.css">':''}
${['patterns','player'].includes(script)||trials.some(([key])=>key===script)?'<link rel="stylesheet" href="@/lab-nav.css">':''}
${main.includes('data-catalogue')?'<link rel="stylesheet" href="@/catalogue.css"><script defer src="@/catalogue.js"></script>':''}
<script defer src="@/site.js"></script>${script!=='recall-conversation'&&(script==='patterns'||trials.some(([key])=>key===script))?'<script defer src="@/compare.js"></script>':''}${script?`<script defer src="@/${script}.js"></script>`:''}
</head><body>${header(path)}<main id="main">${main}</main>${footer()}</body></html>`.replaceAll('@/',base)];
};
function cards(list){
  return `<div class="cards">${list.map(s=>`<a class="card" href="@/research/${s.slug}/index.html">
  <div class="art"><img src="@/figures/${s.id}.svg" alt="" width="400" height="190"></div>
  <div class="cardtext"><h3>${s.name} ${icon('right',21)}</h3><p>${s.summary}</p></div></a>`).join('')}</div>`;
}
function control(id,title,icons){
  return `<button id="${id}" type="button" title="${title}" aria-label="${title}">${icons.map(i=>icon(i,17)).join('')}</button>`;
}
function home(){
  return page('index.html','',homeDescription,`
  <div class="wrap">
    <section class="hero">
      <div class="herocopy">
        <a class="eyebrow" href="${f2i}">Research by F2i</a>
        <h1>Neural<br>Automata<span class="period"></span></h1>
        <p>${homeDescription}</p>
        <div class="actions"><a class="button primary" href="#research">Explore research ${icon('down',19)}</a><a class="button" href="@/playground/index.html">${icon('flask',19)} Playground</a></div>
      </div>
      <figure class="stage">
        <div class="gridbg"></div><b></b><b></b><b></b><b></b>
        <canvas id="lattice" tabindex="0" aria-label="Illustrative three-dimensional cellular automaton. Drag or use the arrow keys to rotate."></canvas>
        <figcaption>
          <span class="counter">Gen <span id="generation">0000</span></span>
          <div class="tools">${control('playback','Pause simulation',['pause','play'])}${control('step','Step forward',['step'])}${control('restart','Restart simulation',['restart'])}${control('shuffle','New starting pattern',['shuffle'])}</div>
          ${control('explain','About the simulation',['info'])}
        </figcaption>
      </figure>
    </section>
    <dialog id="explanation" aria-labelledby="figure-title"><form method="dialog"><button aria-label="Close">${icon('close',22)}</button></form><span class="eyebrow">Interactive figure</span><h2 id="figure-title">A cellular automaton</h2>
    <p>Drag the cube or use the arrow keys to rotate it. Pause, step by one generation, reset the view or shuffle the starting pattern.</p>
    <p>On this 27 × 27 × 27 grid, a fixed core stays alive. Each other cell counts its 26 neighbours. A live cell survives with 10 to 21 neighbours. An empty cell turns on with 12, 14 or 16. The small cubes floating outside the grid are decorative.</p>
    <p><a href="${zipp}">ZIPP</a> runs this hand-written rule. The <a href="@/playground/index.html">playground</a> lets you try the trained models.</p></dialog>
    ${chatFeature()}
    <section id="research" class="selected">
      <div class="sectionhead"><h2>Selected research</h2><div class="study-links"><a class="more" href="@/softn/index.html?category=selected-research">Try in SoftN ${icon('right')}</a><a class="more" href="@/research/index.html">View all research ${icon('right')}</a></div></div>
      ${cards(selected)}
    </section>
    ${gallery(icon)}
    <section class="strip"><div><span class="eyebrow">Browser playground</span><h2>Change one thing.<br>See what follows.</h2></div>
      <div><p>Erase a memory, turn up the sampling temperature or move a patch of noise. Run the trained models locally in your browser with <a href="${zipp}">ZIPP</a>.</p><a href="@/playground/index.html" class="more">Open playground ${icon('right')}</a></div>
    </section>
  </div>`,'automaton');
}
function chatFeature(){
  if(hasSixThree)return `<section class="strip"><div><span class="eyebrow">Recall 6.3 · 50M</span><h2>Can it follow the conversation?</h2></div>
      <div><p>Tell Recall “I’m based in Perth. Nora calls Cairns home.” Ask “Which city is Nora in?” and then “And me?” Try your own wording, change the subject and come back to Nora. The model runs on your device with ZIPP in SoftN.</p>
      <div class="study-links"><a class="more" href="@/softn/index.html#recall-six-three">Try Recall 6.3 ${icon('right')}</a>${hasSixTwo?`<a class="more" href="@/softn/index.html#recall-six-two">Try Recall 6.2 ${icon('right')}</a>`:''}<a class="more" href="https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/recall-six/v63">Training and results ${icon('external')}</a><a class="more" href="@/research/recall-chat/index.html">Original paper ${icon('right')}</a></div></div>
    </section>`;
  if(hasSixTwo)return `<section class="strip"><div><span class="eyebrow">Recall 6.2 · 50M</span><h2>Who lives where?</h2></div>
      <div><p>Tell Recall “I live in Perth. Nora lives in Cairns.” Ask where Nora lives, then “What about me?” See which facts it uses and choose what to keep. The model runs on your device with ZIPP in SoftN.</p>
      <div class="study-links"><a class="more" href="@/softn/index.html#recall-six-two">Try Recall 6.2 ${icon('right')}</a><a class="more" href="@/softn/index.html#recall-chat">Original chat ${icon('right')}</a><a class="more" href="@/research/recall-chat/index.html">Technical paper ${icon('right')}</a></div></div>
    </section>`;
  return `<section class="strip"><div><span class="eyebrow">Recall Chat · 50M</span><h2>Can it follow a<br>change of plan?</h2></div>
      <div><p>Chat with our language model trained from scratch. Hide the earlier messages and ask again. The whole model runs on your device in SoftN.</p>
      <div class="study-links"><a class="more" href="@/softn/index.html#recall-chat">Open chat ${icon('right')}</a><a class="more" href="@/research/recall-chat/index.html">Technical paper ${icon('right')}</a></div></div>
    </section>`;
}
function research(){
  return page('research/index.html','Research','Studies of memory, language and patterns in small neural systems. Inspect the controls, measurements and limits of each experiment.',`
  <div class="wrap indexpage">
    <div class="intro"><div class="eyebrow">Neural Automata</div><h1>Research</h1><p>Change one rule or input at a time and see how it affects a whole system of cells.</p></div>
    ${chatFeature()}
    <section><div class="sectionhead"><h2>Interactive studies</h2><a class="more" href="@/playground/index.html">Open playground ${icon('right')}</a></div>${cards(selected)}</section>
    ${gallery(icon)}
    <section><div class="sectionhead"><h2>Research notes</h2></div>${cards(studies.filter(s=>!s.experiment))}</section>
  </div>`);
}
function study(s,i){
  const next=studies[(i+1)%studies.length];
  return page('research/'+s.slug+'/index.html',s.name,s.summary,`
    <article class="wrap">
      <a href="@/research/index.html" class="back">${icon('left',17)}All research</a>
      <div class="paper">
      <div class="articleintro">
        <div class="eyebrow">${s.type} &nbsp; / &nbsp; Study 0${i+1}</div>
        <h1>${s.name}</h1><p>${s.intro}</p>
      </div>
      <div class="prose">
        <h2>What we found</h2><p>${s.result}</p>
        <h2>How we tested it</h2><p>${s.method}</p><p>${s.detail}</p>
        <div class="scrolltable" tabindex="0" role="region" aria-label="Recorded measurements"><table><thead><tr>${s.columns.map(c=>`<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${s.rows.map(row=>'<tr>'+row.map((c,k)=>k===0?`<th scope="row">${c}</th>`:`<td>${c}</td>`).join('')+'</tr>').join('')}</tbody></table></div>
        <h2>Where it falls short</h2><p>${s.limit}</p>
        <h2>Evidence</h2><div class="downloads">${s.files.map(([title,url])=>url.startsWith('https:')?`<a href="${url}">${title} ${icon('external',16)}</a>`:`<a href="@/data/${url}" download>${title} · ${url.split('.').pop().toUpperCase()} ${icon('download',16)}</a>`).join('')}</div>
      </div>
      <aside><div class="art"><img src="@/figures/${s.id}.svg" width="400" height="190" alt=""></div>
        ${s.experiment?`<div class="asidetext"><h3>Try the model</h3><p>${s.experiment}</p><a class="button primary" href="@/playground/index.html#${s.id}">Open playground ${icon('right')}</a><a class="more study-softn" href="@/softn/index.html#${s.slug}">Open in SoftN ${icon('right',16)}</a></div>`:''}</aside>
      </div>
      <div class="next"><span class="mono">Next study</span><a href="@/research/${next.slug}/index.html">${next.name} ${icon('right',25)}</a></div>
    </article>`);
}
function about(){
  return page('about/index.html','About','About F2i’s Neural Automata research and the ZIPP-powered experiments.',`
    <div class="wrap indexpage"><div class="intro"><span class="eyebrow">About the project</span><h1>Neural Automata</h1><p>Neural Automata is a research project by <a href="${f2i}">F2i</a>. We build small neural models so we can watch where information goes.</p></div>
    <div class="prose about">
      <h2>What is a neural cellular automaton?</h2><p>Imagine a row of cells. Each cell holds a few numbers and can see its neighbours. At each step, every cell runs the same small neural network to update those numbers. Repeat the step and information can travel further than a single cell can see.</p>
      <p>We change the layout to suit the question. In the memory experiment the cells form a ring. In the language model they line up with the bytes of a sentence. In the texture model they sit on a grid with edges that wrap around.</p>
      <h2>What the results mean</h2><p>Our <a href="@/research/index.html">studies</a> use small, controlled tasks. We test which changes break a model, compare simpler approaches and publish measurements alongside the results. Each study uses its own model. None of them is a general assistant.</p>
      <h2>How the playground works</h2><p>The <a href="@/experiments/index.html">Pattern lab</a> explores how local rules give rise to patterns, waves, jams and repair. The <a href="@/softn/index.html">SoftN player</a> runs ${apps.length} downloadable projects, including a layered circuit and a map of how far a signal can travel through a sequence. The <a href="@/playground/index.html">playground</a> uses the graph runtime from <a href="${zipp}">ZIPP GPU Lab</a> to run saved model weights on your device. The page uses WebAssembly when available and ZIPP’s JavaScript backend otherwise. Prompts and edits stay in your browser.</p>
      <p>The <a href="${nativeLab}">native lab on GitHub</a> includes the PyTorch training code, checkpoints and test commands for cellular memory and byte-level language. The texture study has its own <a href="@/research/texture-editing/index.html">measurements</a>.</p>
      <h2>Source and licences</h2><p><a href="${zipp}/tree/f229409374e4beab961f139ebf79d2262b1ae05c/crates/zipp-wasm/gpu-lab">ZIPP GPU Lab source</a> · <a href="@/zipp-NOTICE.txt">Notice</a> · <a href="@/zipp-LICENSE.txt">ZIPP licence</a> · <a href="@/data/baseline-LICENSE.txt">Baseline licence</a> · <a href="@/fonts/geist-LICENSE.txt">Geist</a> · <a href="@/fonts/plex-LICENSE.txt">IBM Plex Mono</a></p>
    </div></div>`);
}
export function pages(){
  return [home(),research(),page('research/roadmap/index.html','Research programme','Fifteen experiments in memory, artificial life and visual computing.',roadmap(icon)),...studies.map(study),about(),page('playground/index.html','Playground','Run the cellular memory, byte language and texture experiments in your browser with ZIPP.',playground(icon,"https://www.zipp.org/"),'playground'),
    page('experiments/index.html','Pattern lab',`Run ${trials.length+3} cellular automata. Experiment with memory, growth, communication and self-repair.`,lab(icon),'patterns'),
    ...trials.map(([key,title,description])=>page('experiments/'+key+'/index.html',title,description,trialPage(key,icon,patternHeader(key)) ,key)),
    page('softn/index.html','SoftN projects',`Run ${apps.length} portable experiments on emergent patterns, local memory, signal propagation and repair.`,softn(icon),'player'),
    page('research/recall-chat/index.html','How Recall Chat uses conversational context','A technical paper on training a 49.75M-parameter language model from scratch, measuring conversational context and running it locally on ZIPP in SoftN.',paper),
    page('404.html','Page not found','The page you requested could not be found.',`<div class="wrap intro"><span class="eyebrow">404</span><h1>Page not found</h1><a class="button primary" href="@/index.html">Back home ${icon('right')}</a></div>`)];
}
