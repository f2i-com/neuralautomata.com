// Use the frozen offline workers unchanged. Only navigation and loading differ.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const dir=new URL('../experiments/language-nca-2.4/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir));
const text=name=>read(name).toString('utf8').replaceAll('\r\n','\n');
const digest=data=>createHash('sha256').update(data).digest('hex').slice(0,16);
const slug='language-nca-two-four';
const path='experiments/'+slug+'/';
const github='https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-2.4';
const canonical=name=>'<link rel="canonical" href="https://neuralautomata.com/'+path+name+'">\n  <title>';
const editions=[
  {name:'Main',page:'index.html',file:'Language NCA 2.4.html',suffix:''},
  {name:'Original',page:'original.html',file:'viewer/Language NCA 2.4.html',suffix:'-original',study:'study.html',turns:512},
  {name:'Precision',page:'precision.html',file:'precision/Language NCA 2.4 Precision.html',suffix:'-precision',study:'precision-study.html',turns:192}
];
const studies=editions.filter(e=>e.study);
const resources=e=>[
  '<a href="../../downloads/'+slug+e.suffix+'.html" download="'+e.file.split('/').at(-1)+'">Save offline reader ↓</a>',
  '<a href="../../downloads/'+slug+'.zip" download="Language-NCA-2.4.zip">Code and results ↓</a>',
  '<a href="'+github+'">GitHub ↗</a>',
  '<a href="../language-nca-two-three/index.html">Language NCA 2.3 →</a>'
].join('\n    ');
const link=(page,label,active)=>'<a href="./'+page+'"'+(active?' aria-current="page"':'')+'>'+label+'</a>';
const nav=selected=>'<nav class="editions wrap" aria-label="Language NCA 2.4">'+editions.map(e=>link(e.page,e.name,e===selected)).join('')+
  studies.map(e=>link(e.study,e.turns+' questions ↗')).join('')+'</nav>';

function reader(write,edition){
  const {name,page,file,suffix}=edition;
  const offline=read(file);
  write('downloads/'+slug+suffix+'.html',offline);
  const match=offline.toString('utf8').match(/new Blob\(\[(.+?)\],\{type:"text\/javascript"\}\)\);const worker=new Worker\(url\);URL.revokeObjectURL\(url\);return worker;\};\n([\s\S]*?)<\/script>/);
  assert.ok(match,'Unknown offline worker format '+file);
  const worker=JSON.parse(match[1]);
  const workerName='worker'+suffix+'.js';
  write(path+workerName,worker);
  assert.ok(match[2].includes("new Worker('./worker.js')"));
  const script=match[2].replace("new Worker('./worker.js')","new Worker('./"+workerName+"?v="+digest(worker)+"')");
  write(slug+suffix+'.js',script);
  return [path+page,text('viewer/index.html')
    .replace('<title>',canonical(suffix?page:''))
    .replaceAll('Language NCA 2.4','Language NCA 2.4 '+name)
    .replaceAll('assets/mark.svg','../../mark.svg')
    .replace('href="style.css"','href="../../'+slug+'.css"')
    .replace(/<div class="brand">(.+?)<\/div>/,'<a class="brand" href="../../index.html">$1</a>')
    .replace('</header>','</header>\n'+nav(edition))
    .replace('<script src="app.js">','<script defer src="../../'+slug+suffix+'.js">')
    .replace('</main>','<nav class="resources" aria-label="Downloads and related work">'+resources(edition)+'</nav>\n'+
      '<p class="limit">Check the highlighted passage before approving any facts. All three readers share records saved in this browser as plain text. Answers use only the open passage.</p></main>')];
}

function study(write,edition){
  const {page,study,suffix,turns}=edition;
  const key=slug+(suffix==='-precision'?suffix:'')+'-study';
  let html=text(suffix==='-precision'?'precision/study.html':'study.html');
  const data=html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(data);
  const {rows}=JSON.parse(data[1]);
  assert.equal(rows.length,turns);
  const init="JSON.parse(byId('data').textContent)";
  assert.ok(html.includes(init));
  html=html.replace(data[0],'').replace('<title>',canonical(study))
    .replace(/<style>([\s\S]*?)<\/style>/,(_,css)=>{
      write(key+'.css',css+'\na.brand{color:var(--ink);text-decoration:none}.related{display:flex;flex-wrap:wrap;gap:10px 20px;margin-top:20px}.related a{color:var(--blue)}\n');
      return '<link rel="stylesheet" href="../../'+key+'.css">';
    })
    .replace(/<script>([\s\S]*?)<\/script>/,(_,js)=>{
      // Bundle the recorded rows as inert data in the same-origin script under CSP.
      write(key+'.js',js.replace(init,()=> 'JSON.parse('+JSON.stringify(data[1])+')'));
      return '<script defer src="../../'+key+'.js"></script>';
    })
    .replace(/<div class="brand">(.+?)<\/div>/,'<a class="brand" href="../../index.html">$1</a>')
    .replace(/href="(?:viewer\/)?Language%20NCA%202\.4(?:%20Precision)?\.html"/g,'href="./'+page+'"')
    .replace('</footer>','<nav class="related" aria-label="Related experiments">'+
      editions.filter(e=>e!==edition).map(e=>link(e.page,e.name+' reader')).join('')+
      studies.filter(e=>e!==edition).map(e=>link(e.study,e.turns+' questions')).join('')+resources(edition)+
      '<a href="../../research/index.html">All research →</a></nav></footer>');
  return [path+study,html];
}

export function language24(write){
  const pack=fileURLToPath(new URL('./language-two-four-zip.py',import.meta.url));
  const archive=execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack],{maxBuffer:8*1024*1024});
  write('downloads/'+slug+'.zip',archive);
  write(slug+'.css',text('viewer/style.css').replaceAll('url("assets/','url("fonts/')+String.raw`
a.brand{color:var(--ink);text-decoration:none}
.editions,.resources{display:flex;flex-wrap:wrap;align-items:center;margin-top:17px;gap:8px 18px;font-size:14px;font-weight:550}
.editions a,.resources a{color:var(--link);text-decoration:none}
.editions a{padding:6px 0;border-bottom:2px solid transparent}
.editions a[aria-current]{color:var(--ink);border-bottom-color:var(--blue)}
.editions a:nth-child(4){margin-left:auto}
.editions a:hover,.editions a:focus-visible{border-bottom-color:currentColor}
.resources a:hover,.resources a:focus-visible{text-decoration:underline;text-underline-offset:3px}
.limit{margin-top:12px;color:var(--muted);font-size:14px;line-height:1.5;max-width:94ch}
@media(max-width:760px){.editions{margin-top:7px;font-size:13px;gap:5px 12px}.resources{gap:10px 15px}}
@media(max-width:470px){.editions{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}.editions a:nth-child(4){margin-left:0}.editions a{justify-self:start}}
`);
  return [...editions.map(e=>reader(write,e)),...studies.map(e=>study(write,e))];
}
