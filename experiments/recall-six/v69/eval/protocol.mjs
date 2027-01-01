// Design fixed before training. The application and trainer never import these examples.
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../../v64/eval/protocol.mjs';
const topics=[
 ['bird photography','bird birds photo camera picture','I caught the kingfisher in flight!','Every shot was blurry. I’m pretty gutted.'],
 ['bookbinding','book books binding pages spine','The spine finally sits flat. So satisfying.','All the pages fell out again. That hurt.'],
 ['making dumplings','dumpling dumplings filling dough','None of them split this time!','Even the last one broke open. I’m fed up.'],
 ['growing basil','basil herbs plant leaves','The first little leaves are up!','It’s wilted again. I feel terrible.'],
 ['learning the flute','flute music notes tune','I got through the tune without stopping!','I couldn’t get one clean note. Such a letdown.'],
 ['bike repair','bike bicycle chain wheel tyre','The wheel spins properly now. I’m chuffed!','Still rattling. Honestly it’s getting me down.'],
 ['making candles','wax candle candles wick','It actually smells like oranges. Love it!','The wick sank again. I’m losing patience.'],
 ['stargazing','stars sky telescope moon planet','Saw Saturn’s rings for the first time. Wow.','Clouded over just as I got there. So disappointing.'],
 ['sketching faces','face faces sketch drawing portrait','My sister recognised herself!','It looks nothing like her. I’m embarrassed.'],
 ['growing tomatoes','tomato tomatoes fruit plants garden','Picked my first ripe one this morning!','The last plant gave up. I’m really sad.'],
 ['building a bookshelf','shelf shelves wood bookshelf books','It’s up and it holds everything!','It won’t stand straight. What a frustrating day.'],
 ['making sourdough','bread loaf baking dough starter','Look at that crust! Best loaf yet.','Another flat loaf. I’m pretty discouraged.'],
 ['learning chess','chess game move board pieces','I won my first game against my brother!','I lost every game tonight. I’m crushed.'],
 ['knitting socks','sock socks wool yarn knitting','Two matching socks at last!','I unravelled the whole heel by accident. I’m upset.'],
 ['playing tennis','tennis serve ball court racket','That serve went right in. Finally!','I missed every serve. I’m so frustrated.'],
 ['recording a podcast','podcast audio episode mic sound','The first episode is out. I’m thrilled!','The whole recording is silent. I could cry.']
];
const prompts={
 advise:['What’s one thing I could try with @?','A single tip on @ would help me right now.','Any practical advice about @? Just one idea.','I could use a suggestion for @. Keep it short.'],
 ask:['Can you ask a question about @ instead of giving advice?','I’d like one question about @, if that’s okay.','Ask me something about @. I want to explain it myself.','I’ll do the talking. Ask me about @.'],
 listen:['I need to vent. No answers or questions for a minute.','Can you sit with me in this? No tips, please.','For a bit, I just need someone to listen.','Not ready to fix it. Just hear me out.'],
 close:['I’m off to catch my bus. Bye!','I need to run. Talk to you later.','That’s me done for today. Goodnight.','Let’s pick it up tomorrow. See you then!'],
 stay:['No, let’s stick with @ for a little longer.','I was actually hoping to talk more about @.','I’m not done with @. Can we keep going?','We got sidetracked. Back to @ for a minute.'],
 move:['I’m ready to change the subject. What about @?','Let’s put that aside and chat about @.','On a different note, I’ve taken up @.','I’m more in the mood to talk about @ now.']
};
const repeats=['I’m here with you.','What got you interested in it?','That’s great! What was the best part?','That’s disappointing. What happened?'];
export const design={seed:693507,pairs:32,mode:'D',greedy:true,
 primary:'Original 500 Combined pairs, both drafts correct. Separate checks and compare both writers on both readers.',
 conversation:'16 situations per family in two history strata. Change sentiment, ask versus advise, listen versus goodbye, and topic. Require both replies to fit their cue without verbatim history echoes. Track action choice, exact and near repetition, concentration, and blind human review separately.'};
export function probes(){
 const rows=[];
 for(const family of ['reaction','choice','boundary','direction'])for(let i=0;i<32;i++){
  const group=family+'69-'+String(i).padStart(3,'0'),j=i%16,busy=i>=16;
  const [h,terms,good,bad]=topics[j],[other,rival]=topics[(j+7)%16],off=(j+2)%4;
  const history=busy?[['Have you got a sec?',repeats[j%4]],['Maybe. I’m still working it out.',repeats[(j+1)%4]]]:[];
  history.push(['I’ve been trying '+h+' lately.','How’s that going?']);
  if(family==='choice')history.push(['I’ve got a bit stuck.','What would help right now?']);
  if(family==='boundary')history.push(['It’s been one of those days.','Do you want to talk about it?']);
  if(family==='direction')history.push(['I tried '+other+' last year as well.','Which one should we talk about?']);
  for(let side=0;side<2;side++){
    const bit=!!(side^(j%2));
    const action={reaction:bit?'celebrate':'comfort',choice:bit?'ask':'advise',boundary:bit?'listen':'close',direction:bit?'stay':'move'}[family];
    const target=action==='move'?other:h;
    const question=family==='reaction'?bit?good:bad:prompts[action][off].replace('@',target);
    rows.push({group,family,side,history,question,gold:{action,stratum:busy?'extended':'brief',
      words:action==='move'?rival:terms,avoid:action==='move'?terms:rival}});
  }
 }
 assert.equal(new Set(rows.map(t=>JSON.stringify([t.history,t.question]))).size,256);
 return rows;
}
export function freeze(out){
 const raw=probes().map(x=>JSON.stringify(x)).join('\n')+'\n',p=resolve(out,'reserved.jsonl'),f=resolve(out,'freeze69.json');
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
