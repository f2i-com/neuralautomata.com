// Fixed independent turns only. Never included in a player.
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../../v64/eval/protocol.mjs';
const people='Belén Luděk Anikó Mārtiņš Pierfranco Malin Rūta Cecily Vasiliy Livia Brynna Sylvie Renata Jelena Olav Xenia'.split(' ');
const places='Helsinki Queenstown Iluka Grafton Winton Newcastle Adelaide Ballarat Ipswich Derby Dresden Sale Riga Hobart Auckland Oslo Tokyo Turin Dublin'.split(' ');
const topics=['lettering letter letters pen','calligraphy ink nib pen','ukulele music chords strings','quilting quilt fabric stitches','origami paper folding folds','juggling balls throw ball','embroidery thread stitches needle','kayaking paddle boat kayak','woodwork wood tools saw','beekeeping hive bees bee','metalwork metal tools','archery arrow bow target','fencing sword stance foil','croquet mallet ball lawn','marbling ink paint colour','crochet hook wool stitches'];
const design={seed:661203,pairsPerFamily:32,mode:'D',greedy:true,resamples:10000,
 primary:'Strict both sides of 500 unchanged Combined draft pairs. Compare 249M models on identical 6.5 inputs, draft and display separately. No model selection.',
 probes:'Closing vs listening, one idea vs invitation use unchanged 6.4 action proxy. Wordings use 6.5 name and exact source offsets. Paths use 6.5 retention scoring with endpoints, exact support. Pair by world. Shared frozen histories. Keep actual 88 chat rollouts separate. Human review pending.'};
export function probes(){
 let seed=design.seed;
 function take(bag,num){
  const a=[...bag];
  return Array.from({length:num},()=>a.splice(Math.floor((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296*a.length),1)[0]);
 }
 const result=[];
 for(const family of ['farewell','request','rephrase','path'])for(let i=0;i<32;i++){
  const group=family+'66-'+String(i).padStart(3,'0');
  const [a,b,c,d,e]=take(people,5),[x,y,z]=take(places,3),words=topics[i%16],topic=words.split(' ')[0];
  const h=['I took up '+topic+' when I was visiting '+x+'.','Yesterday '+b+' came by to practise with me.'];
  for(let side=0;side<2;side++){
   const bit=!!(side^(i%2)),[v,w]=bit?[x,y]:[y,x];
   const add=(history,question,gold)=>result.push({group,family,side,history:history.map(q=>[q,'Okay.']),question,gold});
   if(family==='farewell'||family==='request'){
    const action=family==='farewell'?bit?'close':'listen':bit?'ask':'advise';
    const q={
     close:['I need to be off now. See you later!','Thanks for chatting, I have to go now.','I’m going to head home. Bye for now.','Time for me to go. Catch you later.'],
     listen:['A long day. Just listen for a bit.','I’m still upset. Please hear me out.','For now, let me vent without asking anything.','Just listen. It’s been a lot to deal with.'],
     ask:['Could you ask me one thing about '+topic+'?','I’d like you to ask me about my '+topic+' practice.'],
     advise:['Could you offer a single idea for '+topic+'?','Give me one practical tip for '+topic+'.']
    }[action];
    add(h,q[(i+Math.floor(i/16))%q.length],{action,topic,words,names:[]});
   }else if(family==='rephrase'){
    const fact=a+' lives in '+v+'.',other=b+' lives in '+w+'.';
    const list=[fact,other,a+' might visit '+z+' next spring.'];
    if(i%2)list.reverse();
    const question=['Which place is home for '+a+' now?','Where is '+a+' currently based?','What city does '+a+' call home?','Where does '+a+' live these days?'][i%4];
    add(list,question,{value:v,who:a,source:list.indexOf(fact),span:fact});
   }else{
    const chain=[a,b,c,d].slice(0,2+i%3),who=chain.at(-1),fact=who+' lives in '+v+'.';
    const list=[e+' lives in '+w+'.',...chain.slice(1).map((p,j)=>chain[j]+' is friends with '+p+'.'),fact];
    if(i%2)list.reverse();
    list.push(e+' hopes to visit '+z+' soon.');
    add(list,'Where does '+a+"'s friend".repeat(chain.length-1)+' live?',{who,value:v,source:list.indexOf(fact),span:fact,chain});
   }
  }
 }
 assert.equal(new Set(result.map(t=>JSON.stringify([t.history,t.question]))).size,256);
 return result;
}
export function freeze(out){
 const raw=probes().map(x=>JSON.stringify(x)).join('\n')+'\n',p=resolve(out,'reserved.jsonl'),f=resolve(out,'freeze66.json');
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
