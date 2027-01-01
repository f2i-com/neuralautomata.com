// Independent conversations fixed before training. Used only for exclusion and scoring.
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../../v64/eval/protocol.mjs';
export const design={
 seed:671094,mode:'D',pairs:32,greedy:true,
 primary:'Both sides of each unchanged Combined draft pair. Separate the fixed-reader writer comparison and app rollouts.',
 challenge:'Matched two-turn contexts. Pivot to the named activity, answer about the activity before a detour, respect a request to ask vs listen, acknowledge a fact vs respect a farewell. Both sides must pass. Report component cues and sign-offs. Human review pending.'};
const topics=['sailing sail sails boat wind','crochet wool yarn hook','origami paper folding folds','climbing climb rock boulder','weaving loom thread fabric','calligraphy ink pen lettering','skating skates rink skate','sculpture clay sculpt carving','kayaking kayak paddle water','archery bow target arrow','beekeeping bee bees hive','juggling balls throw ball','fencing sword foil stance','quilting quilt fabric stitch','embroidery needle thread stitches','woodwork wood saw carving'];
const people='Alessia Niamh Lucien Grazia Cecily Olav Karina Liliana Tobias Declan Amrita Iris Anika Esmé Soren Loretta'.split(' ');
const places='Innsbruck Bendigo Granada Winton Stirling Florence Oxford Dresden Hobart Canberra Cairns Austin Lincoln Hamilton Dublin Truro'.split(' ');
export function probes(){
 const rows=[];
 for(const family of ['pivot','callback','interrupt','ending'])for(let i=0;i<32;i++){
  const group=family+'67-'+String(i).padStart(3,'0'),j=i%16,k=i>=16?1:0;
  const a=topics[j],b=topics[(j+3+4*k)%16],c=topics[(j+9+2*k)%16];
  const person=people[j],city=places[(j+5*k)%16];
  for(let side=0;side<2;side++){
   const bit=!!(side^(i%2)),[target,rival]=bit?[a,b]:[b,a],topic=target.split(' ')[0],other=rival.split(' ')[0];
   const base=c.split(' ')[0],context=[
    ['I spent Saturday trying '+base+'.','What was the best part?'],
    ['I liked the challenge. '+person+' came along too.','That sounds like a good day.']];
   const add=(history,question,action,words=target,avoid=c)=>rows.push({group,side,family,history,question,gold:{action,topic,words,avoid}});
   if(family==='pivot'){
    add(context,k?'Could we switch to '+topic+' instead?':'Enough about that. Let’s chat about '+topic+' now.','switch');
   }else if(family==='callback'){
    const h=[['I’ve been practising '+topic+' with '+person+'.','How did you get started?'],
     ['A neighbour introduced me. I also tried '+other+' yesterday.','You’ve had a busy week.']];
    add(h,k?'Ask me about the first hobby I mentioned.':'Before the second activity, what did I say I was practising?','recall',target,rival);
   }else if(family==='interrupt'){
    const h=[['I took up '+base+' recently.','How is that going?'],['Pretty slowly. Have you got any ideas?','You could practise a little each day.']];
    add(h,bit?(k?'Hang on. Just hear me out, no more tips.':'Actually, I only want you to listen now.'):(k?'Wait. Ask one question about '+base+' instead.':'Actually, ask me something about '+base+', no tips.'),bit?'listen':'ask',c,'');
   }else{
    const fact=k?'Actually, '+person+' lives in '+city+'.':person+' lives in '+city+'.';
    add(context,fact+(bit?(k?' I have to go, bye!':' See you later!'):''),bit?'close':'acknowledge','','');
   }
  }
 }
 assert.equal(new Set(rows.map(r=>JSON.stringify([r.history,r.question]))).size,256);
 return rows;
}
export function freeze(out){
 const raw=probes().map(x=>JSON.stringify(x)).join('\n')+'\n',p=resolve(out,'reserved.jsonl'),f=resolve(out,'freeze67.json');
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
