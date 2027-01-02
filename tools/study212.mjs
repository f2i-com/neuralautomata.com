// Host the Language NCA 2.12 controlled study (Informative Clarification Under Competing Lessons) under strict CSP.
import {readFileSync} from 'node:fs';
import {hostStudy,packLabZip} from './study-host.mjs';

const dir=new URL('../experiments/language-nca-2.12/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir));
const text=name=>read(name).toString('utf8').replaceAll('\r\n','\n');
const slug='language-nca-two-twelve';
const path='experiments/'+slug+'/';
const github='https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/language-nca-2.12';
const canonical=name=>'<link rel="canonical" href="https://neuralautomata.com/'+path+(name==='index.html'?'':name)+'">\n<title>';
const links=selected=>'<nav class="lab-links" aria-label="Language NCA 2.12">'+
  '<a href="../../index.html" class="lab-home">Home</a>'+
  '<a href="./index.html"'+(selected==='index.html'?' aria-current="page"':'')+'>2.12 Study</a>'+
  '<a href="../language-nca-two-eleven/index.html">2.11 Chat</a>'+
  '<details><summary>Research &amp; files</summary><div>'+
  '<a href="../../downloads/'+slug+'.zip" download="Language-NCA-2.12.zip">Code and results ↓</a>'+
  '<a href="./protocol.txt">Frozen protocol</a>'+
  '<a href="'+github+'">GitHub source ↗</a>'+
  '<a href="../language-nca-two-fourteen/index.html">Language NCA 2.14 evidence reader</a>'+
  '<a href="../language-nca-two-thirteen/index.html">Language NCA 2.13 retention</a>'+
  '<a href="../language-nca-two-eleven/study.html">Language NCA 2.11 study</a>'+
  '<a href="../language-nca-two-ten/index.html">Language NCA 2.10 scope study</a>'+
  '<a href="../language-nca-two-nine/index.html">Language NCA 2.9</a>'+
  '</div></details></nav>';

export function language212(write){
  write(path+'protocol.txt',read('PROTOCOL.md'));
  write('downloads/'+slug+'.zip',packLabZip('2.12'));
  return [hostStudy(write,{slug,path,page:'index.html',record:'study212.html',suffix:'',text,canonical,links})];
}
