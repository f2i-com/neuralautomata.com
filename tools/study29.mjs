// Extract the packaged 2.9 workers and study traces for the same-origin website.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {navStyles,reader} from './chat-host.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const dir=new URL('../experiments/language-nca-2.9/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir));
const text=name=>read(name).toString('utf8').replaceAll('\r\n','\n');
const slug='language-nca-two-nine';
const path='experiments/'+slug+'/';
const canonical=name=>'<link rel="canonical" href="https://neuralautomata.com/'+path+(name==='index.html'?'':name)+'">\n  <title>';
const editions=[
  {name:'Chat',page:'index.html',file:'chat/Language NCA 2.9 Chat.html',suffix:'',folder:'chat'},
];
const studies=[{name:'Meaning study',page:'study.html',record:'study.html',suffix:'-study'}];
const item=(file,label,selected)=>'<a href="./'+file+'"'+(file===selected?' aria-current="page"':'')+'>'+label+'</a>';
const links=selected=>'<nav class="lab-links" aria-label="Language NCA 2.9">'+
  '<a href="../../index.html" class="lab-home">Home</a>'+
  editions.map(e=>item(e.page,e.name,selected)).join('')+
  '<a href="https://neuralautomata.com/experiments/language-nca-two-seven/book.html">Book Mode</a>'+
  '<details><summary>Research &amp; files</summary><div>'+
  studies.map(e=>item(e.page,e.name,selected)).join('')+
  editions.map(e=>'<a href="../../downloads/'+slug+e.suffix+'.html" download="'+e.file.split('/').at(-1)+'">Save '+e.name+' offline ↓</a>').join('')+
  '<a href="../../downloads/'+slug+'.zip" download="Language-NCA-2.9.zip">Code and results ↓</a>'+
  '<a href="./licenses.txt">Model and font licences</a>'+
  '<a href="../language-nca-two-eight/index.html">Language NCA 2.8</a>'+
  '</div></details></nav>';

function study(write,{page,record,suffix}){
  const key=slug+suffix;
  let html=text(record);
  const data=html.match(/<script [^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(data);
  html=html.replace(data[0],'');
  html=html.replace('<title>',canonical(page))
    .replace('<body>','<body>\n'+links(page))
    .replace(/<style>([\s\S]*?)<\/style>/,(_,css)=>{
      for(const face of ['geist','plex']){
        const src='data:font/woff2;base64,'+read('viewer/assets/'+face+'.woff2').toString('base64');
        css=css.replaceAll(src,'fonts/'+face+'.woff2');
      }
      write(key+'.css',css+'\n'+navStyles+'\n');
      return '<link rel="stylesheet" href="../../'+key+'.css">';
    })
    .replace(/<script>([\s\S]*?)<\/script>/,(_,js)=>{
      const init='JSON.parse($("data").textContent)';
      assert.ok(js.includes(init)&&js.includes('style="width:')&&js.includes('$("chart").append(btn)'));
      // Set widths through the CSSOM so the page needs no inline style allowance.
      js=js.replace(init,()=> 'JSON.parse('+JSON.stringify(data[1])+')')
        .replace('style="width:', 'data-width="')
        .replace('$("chart").append(btn)', 'for(const el of btn.querySelectorAll("[data-width]"))el.style.width=el.dataset.width; $("chart").append(btn)');
      write(key+'.js',js);
      return '<script defer src="../../'+key+'.js"></script>';
    })
    .replaceAll('href="book/Language%20NCA%202.7.html"','href="https://neuralautomata.com/experiments/language-nca-two-seven/book.html"')
    .replace('href="chat/Language%20NCA%202.9%20Chat.html"','href="./index.html"')
    .replace('href="PROTOCOL.md"', 'href="./protocol.txt"');
  return [path+page,html];
}

export function language29(write){
  write(path+'protocol.txt',read('PROTOCOL.md'));
  write(path+'licenses.txt',['NOTICE-2.9','NOTICE','LICENSE'].map(text).join('\n')+'\n'+
    readdirSync(new URL('viewer/assets/',dir)).filter(n=>n.endsWith('.txt')).sort().map(n=>text('viewer/assets/'+n)).join('\n'));
  const pack=fileURLToPath(new URL('./language-two-nine-zip.py',import.meta.url));
  const archive=execFileSync(process.platform==='win32'?'python':'python3',['-B','-X','utf8',pack],{maxBuffer:96*1024*1024});
  write('downloads/'+slug+'.zip',archive);
  return [...editions.map(e=>reader(write,e,{read,text,slug,path,canonical,links})),...studies.map(e=>study(write,e))];
}
