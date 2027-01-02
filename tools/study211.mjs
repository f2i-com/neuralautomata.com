// Host Language NCA 2.11 Chat (same-origin worker) and interactive study under strict CSP.
import {readFileSync,readdirSync} from 'node:fs';
import {reader} from './chat-host.mjs';
import {hostStudy,packLabZip} from './study-host.mjs';

const dir=new URL('../experiments/language-nca-2.11/',import.meta.url);
const dir29=new URL('../experiments/language-nca-2.9/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir));
const text=name=>read(name).toString('utf8').replaceAll('\r\n','\n');
const text29=name=>readFileSync(new URL(name,dir29),'utf8').replaceAll('\r\n','\n');
const slug='language-nca-two-eleven';
const path='experiments/'+slug+'/';
const github='https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-2.11';
const canonical=name=>'<link rel="canonical" href="https://neuralautomata.com/'+path+(name==='index.html'?'':name)+'">\n  <title>';
const editions=[
  {name:'Chat',page:'index.html',file:'chat/Language NCA 2.11 Chat.html',suffix:'',folder:'chat'}
];
const studies=[{name:'Verifier study',page:'study.html',record:'study211.html',suffix:'-study'}];
const item=(file,label,selected)=>'<a href="./'+file+'"'+(file===selected?' aria-current="page"':'')+'>'+label+'</a>';
const links=selected=>'<nav class="lab-links" aria-label="Language NCA 2.11">'+
  '<a href="../../index.html" class="lab-home">Home</a>'+
  editions.map(e=>item(e.page,e.name,selected)).join('')+
  studies.map(e=>item(e.page,e.name,selected)).join('')+
  '<a href="https://neuralautomata.com/experiments/language-nca-two-seven/book.html">Book Mode</a>'+
  '<details><summary>Research &amp; files</summary><div>'+
  editions.map(e=>'<a href="../../downloads/'+slug+e.suffix+'.html" download="'+e.file.split('/').at(-1)+'">Save '+e.name+' offline ↓</a>').join('')+
  '<a href="../../downloads/'+slug+'.zip" download="Language-NCA-2.11.zip">Code and results ↓</a>'+
  '<a href="./protocol.txt">Frozen protocol</a>'+
  '<a href="./licenses.txt">Model and font licences</a>'+
  '<a href="'+github+'">GitHub source ↗</a>'+
  '<a href="../language-nca-two-fourteen/index.html">Language NCA 2.14 evidence reader</a>'+
  '<a href="../language-nca-two-thirteen/index.html">Language NCA 2.13 retention</a>'+
  '<a href="../language-nca-two-twelve/index.html">Language NCA 2.12 clarification</a>'+
  '<a href="../language-nca-two-ten/index.html">Language NCA 2.10 scope study</a>'+
  '<a href="../language-nca-two-nine/index.html">Language NCA 2.9</a>'+
  '</div></details></nav>';

export function language211(write){
  write(path+'protocol.txt',read('PROTOCOL.md'));
  const assetLicences=readdirSync(new URL('viewer/assets/',dir29))
    .filter(n=>n.endsWith('.txt'))
    .sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase()))
    .map(n=>text29('viewer/assets/'+n))
    .join('\n');
  write(path+'licenses.txt',['NOTICE-2.9','NOTICE','LICENSE'].map(text29).join('\n')+'\n'+assetLicences);
  write('downloads/'+slug+'.zip',packLabZip('2.11'));
  return [
    ...editions.map(e=>reader(write,e,{read,text,slug,path,canonical,links})),
    ...studies.map(e=>hostStudy(write,{slug,path,page:e.page,record:e.record,suffix:e.suffix,text,canonical,links}))
  ];
}
