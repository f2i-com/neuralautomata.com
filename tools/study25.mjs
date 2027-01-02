// Serve the exact packed reader workers from same-origin files under production CSP.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const dir=new URL('../experiments/language-nca-2.5/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir));
const text=name=>read(name).toString('utf8').replaceAll('\r\n','\n');
const digest=data=>createHash('sha256').update(data).digest('hex').slice(0,16);
const slug='language-nca-two-five';
const path='experiments/'+slug+'/';
const github='https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-2.5';
const canonical=name=>'<link rel="canonical" href="https://neuralautomata.com/'+path+name+'">\n  <title>';
const editions=[
  {name:'Conversation',page:'index.html',file:'Language NCA 2.5.html',suffix:''},
  {name:'Book Mode',page:'book.html',file:'book/Language NCA 2.5 Book Mode.html',suffix:'-book',study:'book-study.html',studyName:'Book study',record:'book/study.html'},
  {name:'Original',page:'original.html',file:'viewer/Language NCA 2.5.html',suffix:'-original',study:'study.html',studyName:'First study',record:'study.html'},
  {name:'Paths',page:'paths.html',file:'paths/Language NCA 2.5 Paths.html',suffix:'-paths',study:'paths-study.html',studyName:'Nested reports',record:'paths/study.html'}
];
const studies=editions.filter(e=>e.study);
const resources=e=>[
  '<a href="../../downloads/'+slug+e.suffix+'.html" download="'+e.file.split('/').at(-1)+'">Save offline reader ↓</a>',
  '<a href="../../downloads/'+slug+'.zip" download="Language-NCA-2.5.zip">Code and results ↓</a>',
  '<a href="'+github+'">GitHub ↗</a>',
  '<a href="../language-nca-two-four/index.html">Language NCA 2.4 →</a>'
].join('\n    ');
const link=(page,label,active)=>'<a href="./'+page+'"'+(active?' aria-current="page"':'')+'>'+label+'</a>';
const nav=selected=>'<nav class="editions wrap" aria-label="Language NCA 2.5">'+editions.map(e=>link(e.page,e.name,e===selected)).join('')+
  studies.map(e=>link(e.study,e.studyName+' ↗')).join('')+'</nav>';

function reader(write,edition){
  const {name,page,file,suffix}=edition;
  const book=suffix==='-book';
  const offline=read(file);
  write('downloads/'+slug+suffix+'.html',offline);
  const match=offline.toString('utf8').match(/new Blob\(\[(.+?)\],\{type:"text\/javascript"\}\)\);[^\n]*\n([\s\S]*?)<\/script>/);
  assert.ok(match,'Unknown offline worker format '+file);
  const worker=JSON.parse(match[1]);
  const workerName='worker'+suffix+'.js';
  write(path+workerName,worker);
  const start=book?"new Worker('worker.js')":"new Worker('./worker.js')";
  assert.ok(match[2].includes(start));
  const script=match[2].replace(start,"new Worker('./"+workerName+"?v="+digest(worker)+"')");
  write(slug+suffix+'.js',script);
  const note=book?'Books and notes stay in this browser and are separate from personal XDB. Keep the original text file.':
    'Review the highlighted source before saving any facts. Saved records stay in this browser in plain text. Each reader has its own storage.';
  return [path+page,text(book?'book/index.html':'viewer/index.html')
    .replace('<title>',canonical(suffix?page:''))
    .replaceAll('Language NCA 2.5','Language NCA 2.5'+(book?'':' '+name))
    .replaceAll(/(?:\.\.\/viewer\/)?assets\/mark.svg/g,'../../mark.svg')
    .replace('href="style.css"','href="../../'+slug+(book?'-book':'')+'.css"')
    .replace(/<div class="brand">(.+?)<\/div>/,'<a class="brand" href="../../index.html">$1</a>')
    .replace('</header>','</header>\n'+nav(edition))
    .replace('<script src="app.js">','<script defer src="../../'+slug+suffix+'.js">')
    .replace('</main>','<nav class="resources" aria-label="Downloads and related work">'+resources(edition)+'</nav>\n'+
      '<p class="edition-note">'+note+'</p></main>')];
}

function study(write,edition){
  const {page,study,suffix,record}=edition;
  const key=slug+(suffix==='-original'?'':suffix)+'-study';
  let html=text(record);
  const data=html.match(/<script [^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(data);
  const init="JSON.parse("+(suffix==='-book'?'$':'byId')+"('data').textContent)";
  assert.ok(html.includes(init));
  html=html.replace(data[0],'').replace('<title>',canonical(study))
    .replace(/<style>([\s\S]*?)<\/style>/,(_,css)=>{
      css=css.replace(/url\(data:font\/woff2;base64,[^)]+\)/g,'url("fonts/geist.woff2")');
      write(key+'.css',css+'\na.brand,a.logo{color:var(--ink);text-decoration:none}.related{display:flex;flex-wrap:wrap;gap:10px 20px;margin-top:20px}.related a{color:var(--blue)}\n');
      return '<link rel="stylesheet" href="../../'+key+'.css">';
    })
    .replace(/<script>([\s\S]*?)<\/script>/,(_,js)=>{
      // Inline style attributes are blocked. Apply metric widths on the DOM.
      if(suffix==='-book')js=js.replace('style="width:\'+100*value/total+\'%"','data-width="\'+100*value/total+\'"')
        .replace("$('stats').hidden=!story;","$('stats').hidden=!story;for(const bar of $('stats').querySelectorAll('[data-width]'))bar.style.width=bar.dataset.width+'%';");
      write(key+'.js',js.replace(init,()=> 'JSON.parse('+JSON.stringify(data[1])+')'));
      return '<script defer src="../../'+key+'.js"></script>';
    })
    .replace(/<div class="(brand|logo)">(.+?)<\/div>/,'<a class="$1" href="../../index.html">$2</a>')
    .replace(/href="(?:viewer\/)?Language%20NCA%202\.5(?:%20Paths|%20Book%20Mode)?\.html"/g,'href="./'+page+'"')
    .replace('</footer>','<nav class="related" aria-label="Related experiments">'+
      editions.filter(e=>e!==edition).map(e=>link(e.page,e.name)).join('')+
      studies.filter(e=>e!==edition).map(e=>link(e.study,e.studyName)).join('')+resources(edition)+
      '<a href="../../research/index.html">All research →</a></nav></footer>');
  return [path+study,html];
}

const navigation=[
  'a.brand{color:var(--ink);text-decoration:none}',
  '.editions,.resources{display:flex;flex-wrap:wrap;align-items:center;margin-top:17px;gap:8px 18px;font-size:14px;font-weight:550}',
  '.editions a,.resources a{color:var(--link,var(--blue));text-decoration:none}',
  '.editions a{padding:6px 0;border-bottom:2px solid transparent}',
  '.editions a[aria-current]{color:var(--ink);border-bottom-color:var(--blue)}',
  '.editions a:nth-child(5){margin-left:auto}',
  '.editions a:hover,.editions a:focus-visible{border-bottom-color:currentColor}',
  '.resources a:hover,.resources a:focus-visible{text-decoration:underline;text-underline-offset:3px}',
  '.edition-note{margin:12px 0 22px;color:var(--muted);font-size:14px;line-height:1.5;max-width:94ch}',
  '@media(max-width:820px){.editions{margin-top:7px;font-size:13px;gap:5px 12px}.editions a:nth-child(5){margin-left:0}.resources{gap:10px 15px}}',
  '@media(max-width:620px){.editions{gap:0 14px}.editions a{justify-self:start}}'
].join('\n');

export function language25(write){
  const pack=fileURLToPath(new URL('./language-two-five-zip.py',import.meta.url));
  const archive=execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack],{maxBuffer:8*1024*1024});
  write('downloads/'+slug+'.zip',archive);
  for(const [key,folder] of [['','viewer'],['-book','book']]){
    const css=text(folder+'/style.css').replaceAll(/url\("(?:\.\.\/viewer\/)?assets\//g,'url("fonts/');
    write(slug+key+'.css',css+'\n'+navigation+'\n');
  }
  return [...editions.map(e=>reader(write,e)),...studies.map(e=>study(write,e))];
}
