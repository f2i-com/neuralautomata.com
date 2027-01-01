import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {nca,ncaReplay,ncaBinding,ncaCorrections,ncaRelationships,ncaLanguage,ncaContext,ncaDirection,ncaLinked,ncaShared,ncaComparison,ncaSymmetry} from '../src/recall-nca.mjs';
import {loadLab} from '../experiments/recall-nca-1.0/web/inference.mjs';

const [slug,title,description]=nca;
const source='experiments/recall-nca-1.0';
const web=source+'/web';
const dir='experiments/'+slug;
const repo='https://github.com/f2i-com/neuralautomata.com';
const url='https://neuralautomata.com/'+dir+'/';

// Use the same final state as the opening example. Each tile shows one channel.
async function preview(){
  const {models:[dual],tokenize}=await loadLab({portable:true});
  for(const token of tokenize('Will likes red. Bill likes gold. Will likes'))dual.step(token);
  const {fast,slow}=dual.snapshot();
  const grid=(cells,left,hue)=>cells.map(({state},i)=>state.map((v,j)=>{
    const x=left+(i%4)*42+j%4*10;
    const y=13+Math.floor(i/4)*42+Math.floor(j/4)*13;
    const light=Math.round(69-33*Math.sign(v)*Math.sqrt(Math.abs(v)));
    return `<rect x="${x}" y="${y}" width="9" height="12" fill="hsl(${hue},80%,${light}%)"/>`;
  }).join('')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 190">${grid(fast,20,224)}${grid(slow,215,171)}</svg>`;
}

// Only ship the UI, inference weights, prepared results and the portable bundle.
export async function buildRecallNca(write){
  const asset=name=>readFileSync(web+'/'+name);
  const text=name=>asset(name).toString('utf8');
  const bundled=await build({
    entryPoints:[web+'/ui.mjs'],bundle:true,minify:true,write:false,target:'es2022',format:'iife',
    define:{NCA_PORTABLE:'false','import.meta.url':'document.baseURI'},
    banner:{js:'/*! ZIPP GPU Lab WASM (Apache-2.0). See zipp-NOTICE.txt and zipp-LICENSE.txt. */'}
  });
  write(slug+'.js',bundled.outputFiles[0].contents);
  write(slug+'.css',text('lab.css').replaceAll('url("assets/','url("fonts/')+
    '\n.brand{color:inherit;text-decoration:none}.brand:hover{color:var(--blue)}\n');
  write(dir+'/zipp/kernels.wasm',asset('zipp/kernels.wasm'));
  write('downloads/'+slug+'.softn',asset('recall-nca-1.0.softn'));
  write('data/'+slug+'.csv',readFileSync(source+'/benchmarks.csv'));
  write('figures/'+slug+'.svg',await preview());

  const html=text('index.html')
    .replace('<title>',`<meta name="description" content="${description}">
  <link rel="canonical" href="${url}">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${title} · Neural Automata">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="https://neuralautomata.com/share.jpg">
  <title>`)
    .replaceAll('assets/mark.svg','../../mark.svg')
    .replace('href="lab.css"',`href="../../${slug}.css"`)
    .replace(/<div class="brand">(.+?)<\/div>/,'<a class="brand" href="../../index.html">$1</a>')
    .replace('href="player.html"',`href="../../softn/index.html#${slug}"`)
    .replace('href="recall-nca-1.0.softn"',`href="../../downloads/${slug}.softn"`)
    .replace('</footer>',`<a href="../../data/${slug}.csv" download>Benchmarks · CSV ↓</a>
    <a href="${repo}/blob/main/${source}/STUDY.md">Study ↗</a>
    <a href="${repo}/tree/main/${source}">GitHub ↗</a>
  </footer>`)
    .replace('type="module" src="ui.mjs"',`defer src="../../${slug}.js"`);
  return [dir+'/index.html',html];
}

// Production serves only external scripts and styles. Keep the standalone
// offline download byte-identical to the licensed bundle from viewer/pack.py.
export function buildRecallReplay(write){
  return buildViewer(write,ncaReplay,'1.1','traces.js','summary.csv','replay',nca);
}

export function buildRecallBinding(write){
  return buildViewer(write,ncaBinding,'1.2','engine.js','verified.csv','lab',ncaReplay);
}

export function buildRecallCorrections(write){
  return buildViewer(write,ncaCorrections,'1.3','engine.js','challenge.csv','lab',ncaBinding);
}

export function buildRecallRelationships(write){
  return buildViewer(write,ncaRelationships,'1.4','engine.js','challenge.csv','lab',ncaCorrections);
}

export function buildRecallLanguage(write){
  return buildViewer(write,ncaLanguage,'1.5','engine.js','fresh/summary.csv','lab',ncaRelationships);
}

export function buildRecallContext(write){
  return buildViewer(write,ncaContext,'1.6',['engine.js','../transition/engine.js'],'results/final.csv','lab',ncaLanguage);
}

export function buildRecallDirection(write){
  const engines=['../base/viewer/engine.js','engine.js','../readers/engine.js'];
  return buildViewer(write,ncaDirection,'1.7',engines,'results/questions.csv','lab',ncaContext,['pool.js']);
}

export function buildRecallLinked(write){
  const engines=['../baseline/viewer/engine.js','engine.js','flow.js'];
  return buildViewer(write,ncaLinked,'1.8',engines,'results/answers.csv','lab',ncaDirection);
}

export function buildRecallShared(write){
  const engines=['../previous/viewer/engine.js','engine.js','flow.js','sharing.js'];
  return buildViewer(write,ncaShared,'1.9',engines,'results/answers.csv','lab',ncaLinked);
}

export function buildRecallComparison(write){
  const engines=['../previous/viewer/engine.js','engine.js','flow.js','sharing.js','comparison.js'];
  return buildViewer(write,ncaComparison,'1.10',engines,'results/answers.csv','lab',ncaShared);
}

export function buildRecallSymmetry(write){
  const engines=['../previous/viewer/engine.js','engine.js','flow.js','sharing.js','comparison.js','symmetric.js','hops.js'];
  write('data/'+ncaSymmetry[0]+'-hops.csv',readFileSync('experiments/recall-nca-1.11/results/replication.csv'));
  return buildViewer(write,ncaSymmetry,'1.11',engines,'results/answers.csv','lab',ncaComparison);
}

function buildViewer(write,study,version,script,results,download,previous,extras=[]){
  const [slug,title,description]=study;
  const source='experiments/recall-nca-'+version;
  const dir='experiments/'+slug;
  const url='https://neuralautomata.com/'+dir+'/';
  const asset=name=>readFileSync(source+'/viewer/'+name);
  const text=name=>asset(name).toString('utf8');
  let app=text('app.js');
  if(study===ncaBinding){
    // Production blocks inline style attributes. Assign the bar colour using
    // the same CSS property API the viewer uses for the probability width.
    app=app.replace(` style="--dot:'+dots[i]+'"`,'')
      .replace("el.style.setProperty('--fill',","el.style.setProperty('--dot',dots[i]);\n      el.style.setProperty('--fill',");
  }
  const engines=[script].flat().map(file=>{
    const code=text(file);
    // The hosted graph reflows on selection, tab changes and font readiness.
    // Track viewport changes separately. Observing the graph's own height can
    // cause a WebKit resize loop while external fonts load.
    return [ncaLinked,ncaShared,ncaComparison,ncaSymmetry].includes(study)&&file==='flow.js'
      ?code.replace('new ResizeObserver(()=>layout()).observe(container)','window.addEventListener("resize",()=>requestAnimationFrame(()=>layout()))')
      :code;
  });
  write(slug+'.js',engines.concat(app,extras.map(text)).join('\n;\n'));
  write(slug+'.css',text('style.css').replaceAll('url("assets/','url("fonts/')+`
.brand{color:inherit;text-decoration:none}
.brand:hover,footer a,.resources a{color:var(--blue)}
footer,.resources{flex-wrap:wrap}
.resources{display:flex;gap:12px 24px;${[ncaCorrections,ncaRelationships,ncaLanguage,ncaContext,ncaDirection,ncaLinked,ncaShared,ncaComparison,ncaSymmetry].includes(study)?'margin-top:24px':'padding-bottom:22px'};font-size:14px;font-weight:530}
footer a,.resources a{text-decoration:none}
footer a:hover,.resources a:hover{text-decoration:underline}
`);
  write('downloads/'+slug+'.html',asset(title+'.html'));
  write('data/'+slug+'.csv',readFileSync(source+'/'+results));
  const html=text('index.html')
    .replace('<title>',`<meta name="description" content="${description}">
  <link rel="canonical" href="${url}">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${title} · Neural Automata">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="https://neuralautomata.com/share.jpg">
  <title>`)
    .replaceAll('assets/mark.svg','../../mark.svg')
    .replace('href="style.css"',`href="../../${slug}.css"`)
    .replace(/<div class="brand">(.+?)<\/div>/,'<a class="brand" href="../../index.html">$1</a>')
    .replace(/<footer[^>]*>/,footer=>`<div class="resources">
      <a href="../../downloads/${slug}.html" download="${title}.html">Save offline ${download} · HTML ↓</a>
      <a href="../../data/${slug}.csv" download>${study===ncaSymmetry?'Comparisons':'Results'} · CSV ↓</a>${study===ncaSymmetry?`
      <a href="../../data/${slug}-hops.csv" download>Multi-hop · CSV ↓</a>
      <a href="${repo}/blob/main/${source}/MULTIHOP.md">Multi-hop study ↗</a>`:''}
      <a href="${repo}/blob/main/${source}/README.md">Study ↗</a>
      <a href="${repo}/tree/main/${source}">Code and checkpoints ↗</a>
      <a href="../${previous[0]}/index.html">${previous===ncaReplay?'Replay':'Try'} ${previous[1]} →</a>
    </div>
    ${footer}`)
    .replace(/(?:<script src="[^"]+\.js"><\/script>\s*)*<script src="[^"]+\.js"><\/script>/,
      `<script defer src="../../${slug}.js"></script>`);
  return [dir+'/index.html',html];
}
