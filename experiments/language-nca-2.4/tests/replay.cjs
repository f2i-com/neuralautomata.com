/* Local examples from the shared conversation and document. No external kit is included. */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const target=path.resolve(process.argv[2]||'runtime.cjs'),{start}=require(target);
const file=path.join(__dirname,'examples.json');
const cases=[];
const q=(question,values=[],sentences=[],action=values.length?'ANSWER':'UNKNOWN')=>({question,values,sentences,action});
const add=(text,...turns)=>cases.push({text,turns});
const helpers=(xs,ss=[])=>q('Who helped Vera?',xs,ss);
const offer=(xs,ss=[])=>q('Who offered to help Vera?',xs,ss);
const both=['Noor','Otis'];
for(const [text,ss] of [['Noor and Otis helped Vera.',[1]],['Vera was helped by Noor and Otis.',[1]],['Noor helped Vera. Otis helped Vera.',[1,2]]]){
 add(text,helpers(both,ss),q('Who was Vera helped by?',both,ss),q('Who did Noor help?',['Vera'],[1]));
}
add('Vera said Noor and Otis helped Kim.',q('Who helped Kim?'),q('Who did Vera say helped Kim?',both,[1]),q('Who said Otis helped Kim?',['Vera'],[1]));
add('Noor offered to help Vera. Later, Noor helped Vera.',helpers(['Noor'],[2]),offer(['Noor'],[1]));
add('If Noor helped Vera, Otis would be happy.',helpers([]),offer([]));
add('Noor and Otis said Vera helped Iris. Theo helped Iris.',q('Who said Vera helped Iris?',both,[1]),q('Who actually helped Iris?',['Theo'],[2]));
for(const phrase of ['offered to help','managed to help','did not manage to help','failed to help','promised to help','tried to help','declined to help']){
 add('Noor '+phrase+' Vera.',helpers(phrase==='managed to help'?['Noor']:[],phrase==='managed to help'?[1]:[]),
     offer(phrase==='offered to help'?['Noor']:[],phrase==='offered to help'?[1]:[]));
}
const home=(year,v,source)=>q('Where did Vera live in '+year+'?',v?[v]:[],v?[source||1]:[]);
for(const period of ['Vera lived in Perth from 2018 to 2023.','From 2018 until 2023, Vera lived in Perth.','Vera lived in Perth between 2018 and 2023.','Vera lived in Perth (2018–2023).']){
 add(period,home(2017),home(2018,'Perth'),home(2019,'Perth'),home(2022,'Perth'),home(2023),home(2024),q('Where does Vera live now?'));
}
add('Vera lived in Perth from 2018 through 2023.',home(2023,'Perth'),home(2024));
add('Vera lived in Perth from 2018 to 2023. Vera now lives in Sydney.',home(2019,'Perth'),q('Where did she live in 2024?'),q('Where does Vera live now?',['Sydney'],[2]));
add('Vera lived in Madrid from 2023 to 2025. Vera lived in Perth from 2018 to 2023.',home(2019,'Perth',2),home(2023,'Madrid'),home(2024,'Madrid'),home(2026));
add('Vera lived in Madrid from 2019 to 2021. Vera lived in Perth from 2018 to 2023.',q('Where did Vera live in 2020?',[],[],'CLARIFY'),home(2022,'Perth',2));
add('In 2018, Will moved to Perth. In 2024, Will moved to Sydney.',q('Where did Will live in 2019?',['Perth'],[1]),q('Where does Will live now?',['Sydney'],[2]));
(async()=>{
 if(process.argv.includes('--write'))fs.writeFileSync(file,JSON.stringify(cases,null,2)+'\n');
 else assert.deepEqual(JSON.parse(fs.readFileSync(file)),cases);
 const d=await start({mini:true});
 let n=0,correct=0,full=0;const failures=[];
 for(const entry of cases){
  const {doc}=await d({type:'read',text:entry.text});
  const before=failures.length;
  for(const gold of entry.turns){
   const {answer:a}=await d({type:'ask',question:gold.question});n++;
   const sentences=[...new Set(a.evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence))].sort();
   const same=(a,b)=>JSON.stringify([...new Set(a)].sort())===JSON.stringify([...new Set(b)].sort());
   if(a.action===gold.action&&same(a.values,gold.values)&&same(sentences,gold.sentences))correct++;
   else failures.push({text:entry.text,q:gold.question,got:a.text,expected:gold.values});
  }
  if(failures.length===before)full++;
 }
 console.log(target,n,correct,full,cases.length);if(failures.length)console.log(failures.slice(0,3));
 if(process.argv.includes('--strict'))assert.equal(correct,n);
})().catch(e=>{console.error(e);process.exitCode=1});
