// Independent social conversations fixed before fitting. No app imports this file.
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../../v64/eval/protocol.mjs';
export const design={seed:681439,mode:'D',pairs:32,greedy:true,
 primary:'Both sides of each unchanged Combined draft pair. Compare final 6.7 and new 6.8 with crossed reader and writer.',
 diversity:'Four social contrasts in short, informal exchanges. Both sides must match requested cues with no earlier verbatim reply or sign-off. Record cross-side duplicate replies, top responses, prior overlap and diversity per family. Human judgment pending.'};
const topics=[
 ['making kites','kite kites string tail wind','the tail'],['throwing pots','pot pots clay wheel bowl pottery','the clay'],
 ['growing chillies','chilli chillies chili peppers seeds plants','the seeds'],['watching owls','owl owls bird birds nest','the nest'],
 ['carving spoons','wood spoons spoon carving knife','the handle'],['brewing tea','tea leaves cup brew brewing','the tea leaves'],
 ['baking bread','bread baking dough loaf flour','the dough'],['building model trains','trains train railway model tracks','the tracks'],
 ['tying fishing flies','flies fishing line hook fish','the hook'],['painting murals','paint painting mural murals wall','the paint'],
 ['restoring radios','radios radio dial sound restoring','the dial'],['making jam','jam fruit berries jar jars','the berries'],
 ['drawing portraits','drawing portrait portraits pencil sketch','the pencil marks'],['raising orchids','orchid orchids flowers roots petals','the roots'],
 ['playing drums','drums drum rhythm beat sticks','the beat'],['writing poems','poem poems writing poetry verse rhyme','the last line']
];
export function probes(){
 const result=[];
 for(const family of ['mood','change','space','echo'])for(let i=0;i<32;i++){
  const group=family+'68-'+String(i).padStart(3,'0'),j=i%16,k=i>=16?1:0;
  const [h,terms,detail]=topics[j],[other,avoid]=topics[(j+5+6*k)%16];
  for(let side=0;side<2;side++){
   const bit=!!(side^(i%2));
   const base=[[k?'Got a minute?':'Hey, it’s been a while.','Sure, what’s up?'],
     [k?'Lately I’ve been '+h+'.':'So I tried '+h+' at the weekend.','How did that go?']];
   const add=(history,question,action,words=terms,rival=avoid)=>result.push({family,group,side,history,question,gold:{action,words,avoid:rival}});
   if(family==='mood'){
    add(base,bit?'Honestly, '+detail+' turned out beautifully. I’m so pleased!':'Honestly, '+detail+' went wrong again. I’m pretty disappointed.',bit?'positive':'setback');
   }else if(family==='change'){
    const t=bit?h:other;
    add([...base,['Not bad. I tried '+other+' as well.','Sounds like a full weekend.']],
        k?'Anyway, I’d rather talk about '+t+' for a bit.':'Right now I feel like chatting about '+t+'.','topic',bit?terms:avoid,bit?avoid:terms);
   }else if(family==='space'){
    add([...base,['I’m a bit stuck with '+detail+'.','What’s getting in the way?']],
        bit?'I’d love one small suggestion about '+h+'.':'I’m tired. No questions or tips right now, just listen.',bit?'advice':'quiet');
   }else{
    const q=k?'What was the best part?':'What did you enjoy most?';
    add([...base,['It took a few attempts but I got there.',q]],
      bit?'You just asked that. Can you ask a different question about '+h+'?':'You just asked that. Let’s leave the questions for now. I’m still thinking.',bit?'another':'pause');
   }
  }
 }
 assert.equal(new Set(result.map(r=>JSON.stringify([r.history,r.question]))).size,256);
 return result;
}
export function freeze(out){
 const raw=probes().map(x=>JSON.stringify(x)).join('\n')+'\n',p=resolve(out,'reserved.jsonl'),f=resolve(out,'freeze68.json');
 const meta={design,sha256:hash(raw),source:hash(readFileSync(fileURLToPath(import.meta.url)))};
 mkdirSync(out,{recursive:true});
 if(existsSync(f)){
  const {created,...old}=JSON.parse(readFileSync(f));
  assert.deepEqual(old,meta);
  assert.equal(hash(readFileSync(p)),meta.sha256);
 }else{
  writeFileSync(p,raw,{flag:'wx'});
  writeFileSync(f,JSON.stringify({created:new Date().toISOString(),...meta},null,2)+'\n',{flag:'wx'});
 }
 return meta;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(freeze(process.argv[2]).sha256);
