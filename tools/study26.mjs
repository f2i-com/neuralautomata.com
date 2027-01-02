// Extract the packaged 2.6 workers and study traces for the same-origin website.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const dir=new URL('../experiments/language-nca-2.6/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir));
const text=name=>read(name).toString('utf8').replaceAll('\r\n','\n');
const digest=data=>createHash('sha256').update(data).digest('hex').slice(0,16);
const slug='language-nca-two-six';
const path='experiments/'+slug+'/';
const github='https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-2.6';
const canonical=name=>'<link rel="canonical" href="https://neuralautomata.com/'+path+(name==='index.html'?'':name)+'">\n  <title>';
const editions=[
  {name:'Chat',page:'index.html',file:'chat/Language NCA 2.6 Chat.html',suffix:'',folder:'chat',study:'study.html',studyName:'Chat study',record:'chat/study.html'},
  {name:'Book Mode',page:'book.html',file:'book/Language NCA 2.6.html',suffix:'-book',folder:'book',study:'book-study.html',studyName:'Book study',record:'study.html'}
];
const item=(file,label,selected)=>'<a href="./'+file+'"'+(file===selected?' aria-current="page"':'')+'>'+label+'</a>';
const links=selected=>'<nav class="lab-links" aria-label="Language NCA 2.6">'+
  '<a href="../../index.html" class="lab-home">Home</a>'+
  editions.map(e=>item(e.page,e.name,selected)).join('')+
  '<details><summary>Research &amp; files</summary><div>'+
  editions.map(e=>item(e.study,e.studyName,selected)).join('')+
  editions.map(e=>'<a href="../../downloads/'+slug+e.suffix+'.html" download="'+e.file.split('/').at(-1)+'">Save '+e.name+' offline ↓</a>').join('')+
  '<a href="../../downloads/'+slug+'.zip" download="Language-NCA-2.6.zip">Code and results ↓</a>'+
  '<a href="'+github+'">GitHub ↗</a>'+
  '<a href="../language-nca-two-five/index.html">Language NCA 2.5</a>'+
  '</div></details></nav>';

const navStyles=[
  '.lab-links{position:relative;z-index:3;margin:0;display:flex;align-items:stretch;gap:19px;box-sizing:border-box;height:44px;padding:0 22px;background:#fff;border-bottom:1px solid #dae3f1;color:#254272;font:550 14px/1.3 Geist,Arial,sans-serif;letter-spacing:-.01em}',
  '.lab-links a,.lab-links summary{font:inherit;color:inherit;text-decoration:none;cursor:pointer}',
  '.lab-links>a{display:flex;align-items:center;border-bottom:2px solid transparent;padding-top:2px}',
  '.lab-links .lab-home{color:#536381}',
  '.lab-links a[aria-current],.lab-links a:hover,.lab-links summary:hover{color:#164ef1;border-bottom-color:currentColor}',
  '.lab-links details{position:relative;display:block;margin:0 0 0 auto;padding:0;background:none;border:0;box-shadow:none}',
  '.lab-links summary{margin:0;padding:0;font:inherit;line-height:43px}',
  '.lab-links details>div{display:grid;position:absolute;top:calc(100% - 1px);right:-4px;min-width:210px;max-height:75dvh;overflow:auto;padding:8px;background:white;border:1px solid #dae3f1;border-radius:12px;box-shadow:0 12px 28px #162e5f20}',
  '.lab-links details a{padding:11px;border-radius:8px}',
  '.lab-links details a:hover{background:#eff4ff}',
  'a.brand,a.logo{color:inherit;text-decoration:none}',
  '@media(max-width:490px){.lab-links{padding:0 10px;font-size:13px;gap:13px}}',
  '@media(max-width:350px){.lab-links{gap:9px;font-size:12px;padding:0 7px}}'
].join('\n');

function reader(write,edition){
  const {page,file,suffix,folder}=edition;
  const offline=read(file);
  write('downloads/'+slug+suffix+'.html',offline);
  const match=offline.toString('utf8').match(/new Blob\(\[(.+?)\],\{type:"text\/javascript"\}\)\);[^\n]*\n([\s\S]*?)<\/script>/);
  assert.ok(match,'Unknown offline worker format '+file);
  const worker=JSON.parse(match[1]);
  const workerName='worker'+suffix+'.js';
  write(path+workerName,worker);
  const start="new Worker('worker.js')";
  assert.ok(match[2].includes(start));
  const script=match[2].replace(start,"new Worker('./"+workerName+"?v="+digest(worker)+"')")
    .replace('../book/Language%20NCA%202.6.html','./book.html')
    .replaceAll('Offline experiment','Local experiment');
  write(slug+suffix+'.js',script);
  const css=text(folder+'/style.css').replaceAll('../viewer/assets/','fonts/');
  write(slug+suffix+'.css',css+'\n'+navStyles+'\n'+(folder==='chat'?'#app{height:calc(100vh - 44px);height:calc(100dvh - 44px)}\n':''));
  return [path+page,text(folder+'/index.html')
    .replace('<title>',canonical(page))
    .replace('<body>','<body>\n'+links(page))
    .replaceAll('../viewer/assets/mark.svg','../../mark.svg')
    .replace('href="style.css"','href="../../'+slug+suffix+'.css"')
    .replaceAll('Offline experiment','Local experiment')
    .replace('<script src="app.js">','<script defer src="../../'+slug+suffix+'.js">')];
}

function study(write,edition){
  const {page,study,suffix,record}=edition;
  const key=slug+suffix+'-study';
  let html=text(record);
  const data=html.match(/<script [^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(data);
  const init='JSON.parse('+(suffix?'byId':'$')+"('data').textContent)";
  assert.ok(html.includes(init));
  html=html.replace(data[0],'').replace('<title>',canonical(study))
    .replace('<body>','<body>\n'+links(study))
    .replace(/<style>([\s\S]*?)<\/style>/,(_,css)=>{
      css=css.replace(/url\(data:font\/woff2;base64,[^)]+\)/g,'url("fonts/geist.woff2")');
      write(key+'.css',css+'\n'+navStyles+'\n');
      return '<link rel="stylesheet" href="../../'+key+'.css">';
    })
    .replace(/<script>([\s\S]*?)<\/script>/,(_,js)=>{
      // CSP excludes inline styles. Set widths on inserted metric bars in the DOM.
      if(!suffix)js=js.replace('style="width:\'+100*n/d+\'%"','data-width="\'+100*n/d+\'"')
        .replaceAll("$('body').innerHTML=html;","$('body').innerHTML=html;for(const bar of document.querySelectorAll('[data-width]'))bar.style.width=bar.dataset.width+'%';");
      write(key+'.js',js.replace(init,()=> 'JSON.parse('+JSON.stringify(data[1])+')'));
      return '<script defer src="../../'+key+'.js"></script>';
    })
    .replace(/<div class="(brand|logo)">(.+?)<\/div>/,'<a class="$1" href="../../index.html">$2</a>')
    .replace(/src="data:image\/svg\+xml;base64,[^"]+"/g,'src="../../mark.svg"')
    .replace(/href="(?:\.\/|book\/)Language%20NCA%202\.6(?:%20Chat)?\.html"/g,'href="./'+page+'"')
    .replace('href="results/revised.json"','href="./results/revised.json"');
  return [path+study,html];
}

export function language26(write){
  const pack=fileURLToPath(new URL('./language-two-six-zip.py',import.meta.url));
  const archive=execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack],{maxBuffer:8*1024*1024});
  write('downloads/'+slug+'.zip',archive);
  for(const name of ['benchmark','adaptation','revised']){
    const file='results/'+name+'.json';
    write(path+file,read(name==='revised'?file:'chat/'+file));
  }
  return [...editions.map(e=>reader(write,e)),...editions.map(e=>study(write,e))];
}
