// Reproduce the reminder policy from independent synthetic scenarios.
// Usage: node experiments/recall-six/v71/train-gate.mjs ../recall71-work/reader
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {scan} from './state.mjs';
import {prompt} from '../released.mjs';
import {features,featureNames,predict,heuristic} from './gate.mjs';
import {jsonl,json,digest,dataHash,write} from '../eval/io.mjs';

const [dir,option]=process.argv.slice(2);
if(!dir||option&&!['--install','--check-inputs'].includes(option))throw Error('Expected output directory and optional --install or --check-inputs.');
const src=k=>fileURLToPath(new URL(k,import.meta.url)),to=k=>resolve(dir,k);
if(existsSync(to('train.jsonl')))throw Error('Choose a fresh output directory.');
const recipe={seed:715069,train:4000,held:1000,width:8,epochs:24,rate:.03,threshold:.5,features:featureNames};
function random(seed){
  return n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/4294967296)};
}
// Different vocabulary, issue descriptions, questions, and filler turns on
// each split. The teacher knows the requested object and what the retained
// messages already contain. It does not evaluate a writer's response.
const sets={
  train:{
    topics:['lacquer painting','fern collecting','high diving','snow trekking','pot repair','kite design','reed carving','cycling','cave diving','pulse drumming','rag weaving','flower arranging','zine printing','mural restoration','string music','sugar sculpture','ornament making','card tricks','rally driving','lake fishing','sprint training','stage lighting','toy collecting','beadwork','doll making','wood turning','landscape drawing','bird sketching','stitching','bouldering'],
    titles:['Sunrise','Monsoon','Scenery','Wings','Charcoal','Ember','Briar','Quest','Slate','Ocean','Lily','Rush','Lighthouse','Willow','Fennel','Horizon','Clay','Pool'],
    issues:['The edges turn dark before I finish.','My fingers keep sliding forwards.','The leaves curl up underneath.','I keep falling behind the pace.','The handle slips out of place.','The middle gets too warm.','I keep losing my balance.','The surface is too rough.'],
    fillers:['I usually do that on my own.','Sometimes on a Tuesday morning.','That’s how it began anyway.','Someone showed me a photo.','Once at a local fair.','Yes, just for fun.','Usually somewhere quiet.','I can hardly believe it.','There was a short session on it.','A cousin mentioned it to me.','Not quite sure yet.'],
    answers:['When did you start?','Nice to hear.','Oh, I see.','Any plans for next week?','Thanks for letting me know.','I appreciate the update.','Where did you do that?'],
    intro:['I took up $.','I’m interested in $.','Lately I’ve been getting into $.','My latest interest is $.'],
    change:['Let’s talk about $.','I’ve started $.'],
    themed:['Ask a question on $.','Tell me what you wonder about $.','Can you ask about $ for me?'],
    vague:['I’m happy to take a question on that.','Ask another thing, please.','One question about this would be nice.'],
    old:['I want a question about the previous activity.','Can we get back to my original subject?','Ask about the earlier subject, please.'],
    answer:['Can you recall our topic?','Which interest was I talking about?'],
    name:['Have you got the name of my project?','What’s my project’s title these days?','Do you know what I called that?'],
    advice:['One idea on that would help.','I’m looking for advice here.','Any ideas on how to address that?']
  },
  held:{
    topics:['road skating','quilling','miniature gardening','chamber music','driftwood carving','precision sailing','street photography','fence weaving','musical theatre','pole vaulting','choral singing','night hiking','copper embossing','terrarium building','clay modelling'],
    titles:['Walnut','Magnolia','Ghost','Badger','Quarry','Daybreak','Vinyl','Boulder','Hickory','Copper','Foxglove','Buckthorn'],
    issues:['The grooves keep filling with dust.','I keep putting too much pressure on the edges.','My shoulders get tight after a minute.','I can’t find the right spacing.','The material fades whenever I wash it.'],
    fillers:['It happened a while ago.','On most Fridays, yes.','Someone put up a notice about it.','I found out through a local group.','Occasionally, though it depends.','At the far end of town.','A few months back.','I went along with a neighbour.'],
    answers:['What was that like?','Thank you for explaining.','Anything else you want to share?','Cool!','What drew you there?'],
    intro:['I just picked up $.','I’ve been spending time on $.','I’ve taken up $.'],
    change:['Could we chat about $?','Now let’s move on to $.'],
    themed:['You’re welcome to ask me about $.','I’d love a question on $.'],
    vague:['What else do you want to know?','Ask something else on the same theme.','I’d like you to ask about that.'],
    old:['Thinking back, what about a question on the first interest?','What else could you ask me on that earlier topic?'],
    answer:['What subject were we on just then?','Which pastime have I brought up?'],
    name:['What’s the latest title for my project?','Can you recall the project name?'],
    advice:['What would you try in that situation?','Any tips for solving that?','What’s a step that could help?']
  }
};
function scenarios(split,seed){
  const take=random(seed),s=sets[split],pick=xs=>xs[take(xs.length)];
  const topic=(xs,t)=>pick(xs).replace('$',t);
  const seen=new Set(),cases=[];
  while(cases.length<recipe[split]){
    const history=[];
    const add=u=>history.push([u,pick(s.answers)])-1;
    const wait=n=>{for(let i=0;i<n;i++)add(pick(s.fillers))};
    const project=pick(s.titles)+' '+pick(s.titles);
    const a=pick(s.topics),b=pick(s.topics);
    if(a===b)continue;
    const first=add(topic(s.intro,a));
    const kind=pick(['subject','subject','subject','subject','detail','project']);
    let target=first,action='ask',question,other=null,already=false;
    const gap=()=>take(2)?take(3):3+take(13);
    if(kind==='subject'){
      if(take(3)===0){
        wait(take(3));
        const switchTurn=add(topic(s.change,b));
        if(take(2))other=switchTurn;
        else{other=first;target=switchTurn}
      }
      wait(gap());
      if(take(4)===0&&(target!==first||other===null)){action='answer';question=pick(s.answer)}
      else if(take(3)===0){
        question=topic(s.themed,target===first?a:b);already=true;
      }else question=pick(target===first&&other!==null?s.old:s.vague);
    }else if(kind==='project'){
      wait(take(3));
      if(take(2))add('I named my project '+pick(s.titles)+'.');
      target=add(split==='train'?'I renamed my project '+project+'.':'My project is now called '+project+'.');
      wait(gap());
      question=pick(s.name);action='answer';
    }else{
      const issue=pick(s.issues);
      target=add(issue);
      wait(gap());
      already=take(4)===0;
      action='advise';question=(already?issue+' ':'')+pick(s.advice);
    }
    if(take(6)===0)add(split==='train'?'By the way, I have a meeting later.':'Quick aside. The bus was late.');
    const key=dataHash([history,question]);
    if(seen.has(key))continue;
    seen.add(key);
    // Reproduce the writer's bounded suffix with its full evidence reserve.
    const kept=history.slice(-12);
    while(kept.length){
      const {tokens,omitted}=prompt(question,kept);
      if(tokens.length+omitted<=112)break;
      kept.shift();
    }
    const dropped=history.length-kept.length;
    const {state,mentions}=scan(history);
    const ref=kind==='subject'?mentions.find(v=>v.sourceTurn===target):state[kind];
    assert(ref&&ref.sourceTurn===target,JSON.stringify([history,kind,ref,target]));
    const x=features({kind,action,question,ref,mentions,state,dropped,length:history.length});
    // Reassert corrected names, direct answers and practical details. Spare
    // visible subject hints unless two different activities compete for focus.
    const needed=!already&&(kind!=='subject'||action==='answer'||target<dropped||other!==null&&other>=dropped);
    cases.push({key,question,history,action,kind,dropped,ref,x,y:Number(needed)});
  }
  return cases;
}
const train=scenarios('train',recipe.seed),held=scenarios('held',recipe.seed+1);
assert.equal(new Set([...train,...held].map(t=>t.key)).size,train.length+held.length);
for(const [name,cases] of Object.entries({train,held})){
  jsonl(to(name+'.jsonl'),cases);
  assert(cases.some(r=>r.y)&&cases.some(r=>!r.y));
}
if(option==='--check-inputs'){console.log('Validated both splits.');process.exit(0)}

function shuffle(items,r){
 const a=items.slice();
 for(let i=a.length-1;i>0;i--){
   const j=r(i+1);[a[i],a[j]]=[a[j],a[i]];
 }
 return a;
}
function fit(rows){
 const r=random(recipe.seed+2);
 const init=n=>Array.from({length:n},()=>r(10001)/20000-.25);
 const h=Array.from({length:recipe.width},()=>init(recipe.features.length+1));
 const o=init(recipe.width+1);
 const hidden=new Float64Array(recipe.width);
 for(let epoch=0;epoch<recipe.epochs;epoch++){
   const rate=recipe.rate/(1+epoch*.08);
   for(const {x,y} of shuffle(rows,r)){
     let logit=o[hidden.length];
     for(let j=0;j<h.length;j++){
       let s=h[j][x.length];
       for(let k=0;k<x.length;k++)s+=h[j][k]*x[k];
       hidden[j]=Math.tanh(s);logit+=o[j]*hidden[j];
     }
     const error=(y-1/(1+Math.exp(-logit)))*rate;
     for(let j=0;j<h.length;j++){
       const step=error*o[j]*(1-hidden[j]*hidden[j]);
       for(let k=0;k<x.length;k++)h[j][k]+=step*x[k];
       h[j][x.length]+=step;
       o[j]+=error*hidden[j];
     }
     o[hidden.length]+=error;
   }
 }
 const rounded=xs=>xs.map(x=>Number(x.toFixed(8)));
 return {hidden:h.map(rounded),output:rounded(o)};
}
const candidate=fit(train);
const permuted=shuffle(train.map(t=>t.y),random(recipe.seed+3));
const placebo=fit(train.map((t,i)=>({...t,y:permuted[i]})));
const models={learned:x=>predict(candidate,x)>=recipe.threshold,heuristic,always:()=>true,never:()=>false,
  shuffled:x=>predict(placebo,x)>=recipe.threshold};
function grade(rows,run){
 let tp=0,fp=0,tn=0,fn=0;
 for(const {x,y} of rows){
   if(run(x)){if(y)tp++;else fp++}
   else if(y)fn++;else tn++;
 }
 return {n:rows.length,correct:tp+tn,tp,fp,tn,fn};
}
const scores=rows=>Object.fromEntries(Object.entries(models).map(([name,run])=>[name,grade(rows,run)]));
const report={recipe,controls:'Synthetic cue choices, not generated answers. Shuffled permutes only training labels.',
  source:Object.fromEntries(['train-gate.mjs','state.mjs','gate.mjs','../released.mjs'].map(f=>[f,digest(src(f))])),
  inputs:Object.fromEntries(['train','held'].map(k=>[k,digest(to(k+'.jsonl'))])),
  training:scores(train),held:scores(held),
  slices:Object.fromEntries(Object.entries(Object.groupBy(held,t=>t.kind)).map(([k,g])=>[k,scores(g)]))};
const text='// Generated by train-gate.mjs. See READER.md for supervision and controls.\nexport const weights = '+JSON.stringify(candidate)+';\n';
write(to('gate-weights.mjs'),text);
report.weights=digest(to('gate-weights.mjs'));
json(to('receipt.json'),report);
console.log(report.held);
const installed=src('gate-weights.mjs');
if(existsSync(installed))assert.equal(readFileSync(installed,'utf8'),text);
else if(option==='--install')write(installed,text);
