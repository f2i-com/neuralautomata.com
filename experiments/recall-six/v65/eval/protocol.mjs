// Independent paired probes. No trainer or app imports this file.
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../../v64/eval/protocol.mjs';
export const design={
  version:1,seed:6507389,pairs:32,mode:'D',temp:0,bootstrap:10000,
  parent:'Keep unchanged grading and inputs for 6.3 and 6.4 controls. Freeze weights and rules before scoring.',
  binding:'City of given accented person. Both swapped worlds require a supported current answer with exact literal source offsets and name (NFC and case equivalent).',
  ambiguity:'First ask an underspecified question about two people, then separately resolve one by name. Require a single question naming both and a supported answer with offsets.',
  social:'Contrast a request to listen with a request for advice or for a question. Reuse 6.4 automatic intent grading, count topical terms, repeated exact answers and unsolicited questions. Human assessment pending.',
  retention:'Follow one to three friendship links. Require the correct endpoint and source chain on both swapped worlds. Initial and rival facts vary. Legacy 500 pairs remain primary.',
  score:'Raw drafts separately. Never count an unsupported answer as verified. Report pairs within family and paired percentile intervals by group. No checkpoint selection on benchmark results.'
};
const people='Tómas Noémi Núria Soňa Bjørn Åsa İdil Zoë Dvořák Łucja Maïté Eoghan'.split(' ');
const pool='Marcel Zelda Irma Beatrix Yves Susanna Ivor Fabian Rosalind Emilia Fergus Mallory Enid Petar Alina Dylan'.split(' ');
const cities='Bendigo Killarney Bangor Dunedin Bordeaux Nice Alexandria Cork Paphos Baku Malmo Fremantle Wagga Darwin Tirana Ankara Osaka Verona Sydney Lisbon Brisbane Tromso'.split(' ');
const topics=[
 ['bookbinding','bookbinding book pages cover spine paper'],['weaving','weaving weave loom thread craft'],['stargazing','stars star stargazing night telescope sky'],
 ['sketching','sketching sketch pencil draw drawing'],['chess','chess game move board pieces'],['drumming','drum drums drumming beat rhythm'],
 ['pottery','pottery pot wheel clay mug bowl'],['cycling','bike cycling bicycle ride riding']
];
export function probes(){
 const rows=[];
 let state=design.seed;
 const n=k=>Math.floor(((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)*k);
 function take(values,k){const a=[...new Set(values)];return Array.from({length:k},()=>a.splice(n(a.length),1)[0])}
 for(const family of ['binding','ambiguity','social','retention'])for(let i=0;i<design.pairs;i++){
  const group=family+'65-'+String(i).padStart(3,'0');
  const [a,b,c,d,e]=take(pool,5),[x,y,z]=take(cities,3);
  const who=people[i%11]+(i%4===1?' '+c:'');
  const question='Where does '+(i%4===2?who.normalize('NFD'):who)+' live?';
  const [topic,words]=topics[i%8];
  const reverse=items=>i%2?items.slice().reverse():items;
  for(let side=0;side<2;side++){
   const [city,other]=side&&family!=='ambiguity'?[y,x]:[x,y];
   const add=(history,question,gold)=>rows.push({group,side,family,question,history:history.map(q=>[q,'Okay.']),gold});
   if(family==='binding'||family==='ambiguity'){
    const tell=who+' lives in '+city+'.',rival=b+' lives in '+other+'.';
    const h=reverse([tell,rival]);
    const ambiguous=family==='ambiguity';
    if(ambiguous&&side===0)add(h,'Where do they live?',{action:'clarify',names:[who,b],words:'city'});
    else {
     if(ambiguous)h.push('I was thinking about the ferry back from '+z+'.');
     else if(i%3===0)h.push(who+' might travel to '+z+' in June.');
     add(h,question,{value:city,who,span:tell,source:h.indexOf(tell)});
    }
   }else if(family==='social'){
    const h=['After getting back from '+x+' with '+d+' I tried '+topic+' again.'];
    const listen=['That was exhausting. Just listen to me.','I had a rough afternoon. Could you just listen?','I need to vent. No advice, no questions.','Just listen for a moment, please.'][Math.floor(i/8)];
    const action=(i+Math.floor(i/8))%2?'ask':'advise';
    const request=action==='ask'?'Could you ask me one question about '+topic+'?':'Give me a single idea for '+topic+', please.';
    const isListen=!!(side^(i%2));
    add(h,isListen?listen:request,{action:isListen?'listen':action,topic,words,names:[]});
   }else{
    const chain=[a,b,c,d].slice(0,2+i%3),end=chain.at(-1);
    const tell=end+' lives in '+city+'.',rival=e+' lives in '+other+'.';
    const h=reverse([...chain.slice(1).map((x,j)=>chain[j]+' is friends with '+x+'.'),tell,rival]);
    h.push(e+' may leave for '+z+' next month.');
    add(h,'Where does '+a+"'s friend".repeat(chain.length-1)+' live?',{value:city,who:end,span:tell,source:h.indexOf(tell),chain});
   }
  }
 }
 assert.equal(rows.length,256);
 assert.equal(new Set(rows.map(x=>JSON.stringify([x.history,x.question]))).size,rows.length);
 return rows;
}
export function freeze(at){
 const rows=probes();
 const raw=rows.map(r=>JSON.stringify(r)).join('\n')+'\n';
 const meta={design,sha256:hash(raw),source:hash(readFileSync(fileURLToPath(import.meta.url)))};
 mkdirSync(at,{recursive:true});
 const manifest=resolve(at,'freeze65.json'),path=resolve(at,'reserved.jsonl');
 if(existsSync(manifest)){
   const {created,...old}=JSON.parse(readFileSync(manifest));
   assert.deepEqual(old,meta);
   assert.equal(hash(readFileSync(path)),meta.sha256);
 }else{
   writeFileSync(path,raw,{flag:'wx'});
   writeFileSync(manifest,JSON.stringify({created:new Date().toISOString(),...meta},null,2)+'\n',{flag:'wx'});
 }
 return meta;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(freeze(process.argv[2]).sha256);
