// Refit the optional defer policy. All inputs use a synthetic past record
// and model outputs. Delayed resolutions are only training targets or scores.
import {writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {recall} from '../conversation/model.mjs';
import {newLexicon,applyTurn} from '../conversation/turns.mjs';
import {createLedger,protectedTurn} from '../discourse/protect.mjs';
import {accept,empty,features,probability,decide} from './contradiction-policy.mjs';

const write=process.argv.includes('--write');
function exportFile(name,text){
  const url=new URL(name,import.meta.url);
  if(write)writeFileSync(url,text);
  else assert.equal(readFileSync(url,'utf8').replaceAll('\r\n','\n'),text,'Reproduction failed for '+name);
}
function random(seed){
  let state=seed;
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}
// Materialise the 8 × 16 protected single-claim neural decodes just once.
// The same person and topic use the same network across every source.
// Reusing independent decodes avoids a new forward pass per training epoch.
async function observations(){
  const model=await recall(),pairs=[];
  const names=Array.from({length:8},(_,i)=>'Person '+i),values=Array.from({length:16},(_,i)=>'Item '+i);
  const lex=newLexicon({names,values,topics:['preference']});
  try{
    for(let i=0;i<8;i++){
      const options=[];
      for(let j=0;j<16;j++){
        model.reset();
        const mask=new Uint8Array(320),guard=createLedger(64);
        const event={kind:'teach',ids:[12+i,80,j<12?20+j:76+j,2]};
        const {bank}=await protectedTurn(applyTurn,model,event,lex,true,mask,false,guard,1,true);
        // The live candidate stores only this bank. Remove all weak
        // off-route values before decoding on the comparison run too.
        for(let k=0;k<mask.length;k++)if(k%64!==bank)model.cells.fill(0,k*48,(k+1)*48);
        model.clearContext();
        const question={kind:'ask',ids:[4,5,12+i,80,3]};
        const r=await protectedTurn(applyTurn,model,question,lex,false,mask,false,guard);
        assert.equal(r.word,values[j]);
        options.push({word:r.word,score:r.prob});
      }
      pairs.push(options);
    }
  }finally{model.dispose()}
  return pairs;
}
const decoded=await observations();

function histories(seed,n,reversed=false){
  const rng=random(seed),pick=n=>Math.floor(n*rng());
  const rates=[.95,.75,.75,.5];
  return Array.from({length:n},(_,episode)=>{
    const slots=decoded[pick(8)],left=pick(16),right=(left+1+pick(15))%16;
    const options=[left,right],truth=pick(2),correction=pick(4)===0;
    const source=pick(4),other=(source+1+pick(3))%4;
    // Sources are renamed for each episode. The earlier 20 resolved
    // observations are summarised as a rate. A reversal swaps the best
    // and weakest rates now, leaving those earlier observations untouched.
    const label=i=>'Witness '+(episode*17+seed)+' '+(i^((episode+seed)%4));
    function report(s,t,author=false){
      const reliability=author?1:rates[s];
      const effective=author?1:rates[reversed?3-s:s];
      const quality=.5+(effective-.5)*(1-(12-t)/16);
      const correct=rng()<(author?1:quality);
      const reported=author?truth:correction?1-truth:correct?truth:1-truth;
      return {...slots[options[reported]],source:author?'Owner':label(s),kind:author?'correct':'report',
        reliability,time:t};
    }
    const a=report(source,pick(7)),b=report(other,7+pick(6),correction);
    const state=empty();
    for(const event of correction?[a,b,a]:[a,b])accept(state,{...event});
    const candidates=state.slots.map(c=>({...c,status:c.superseded?'superseded':'active'}));
    const resolved='Item '+options[truth];
    return {candidates,resolved,baseline:correction?a.word:b.word,conflict:!correction&&a.word!==b.word};
  });
}
const train=histories(8721,4096),validation=histories(9711,1024);
const rows=[];
for(const story of train){
  const live=story.candidates.filter(c=>c.status==='active');
  for(const c of live)rows.push([features(c,live.find(o=>o!==c),12),+(c.word===story.resolved)]);
}
const weights=Array(rows[0][0].length).fill(0);
for(let epoch=0;epoch<500;epoch++){
  const grad=weights.map(()=>0);
  for(const [x,y] of rows){
    const error=y-probability(weights,x);
    for(let i=0;i<x.length;i++)grad[i]+=error*x[i];
  }
  for(let i=0;i<weights.length;i++)weights[i]+=2*grad[i]/rows.length;
}
for(let i=0;i<weights.length;i++)weights[i]=+weights[i].toFixed(8);

function measure(stories,policy,threshold){
  let tp=0,fp=0,fn=0,answered=0,correct=0;
  const estimates=[];
  for(const {candidates,baseline,resolved,conflict} of stories){
    const rule=decide(candidates,12,{weights,threshold});
    const disputed=policy!=='arrival'&&rule.status==='disputed';
    if(disputed)conflict?tp++:fp++;
    else if(conflict)fn++;
    const guess=policy==='arrival'?baseline:policy==='rule'?(disputed?'Defer':rule.answer):rule.suggestion;
    if(guess!=='Defer'){answered++;correct+=+(guess===resolved)}
    if(policy==='fitted'){
      // Score the top choice even if the policy deferred.
      const live=candidates.filter(c=>c.status==='active');
      for(const c of live){
        c.prob=probability(weights,features(c,live.find(o=>o!==c),12));
      }
      const top=live.sort((a,b)=>b.prob-a.prob)[0];
      estimates.push([top.prob,+(top.word===resolved)]);
    }
  }
  const n=stories.length;
  return {n,answered,correct,coverage:answered/n,accuracy:correct/n,answered_accuracy:correct/answered,
    disputes:tp+fp,precision:tp+fp?tp/(tp+fp):'',recall:tp/(tp+fn),estimates};
}

// Select the smallest threshold with at least 90% validation precision.
let threshold;
for(let k=50;k<=100;k++){
  const v=measure(validation,'fitted',k/100);
  if(v.answered_accuracy>=.90){threshold=k/100;break}
}
assert.ok(threshold);
exportFile('contradiction-weights.mjs','// Generated by contradiction-fit.mjs --write\nexport const fit='+JSON.stringify({weights,threshold})+';\n');

const csv=['split,policy,bin,n,answered,correct,coverage,accuracy,answered_accuracy,disputes,precision,recall,brier,mean_confidence,observed,threshold'];
const format=x=>typeof x==='number'&&!Number.isInteger(x)?x.toFixed(6):x;
for(const [split,stories] of [['validation',validation],['held_out',histories(410523,1024)],['reversal',histories(410523,1024,true)]]){
  for(const policy of ['arrival','rule','fitted']){
    const {estimates,...r}=measure(stories,policy,threshold);
    const emit=(bin,fields,items)=>{
      const mean=fn=>items.length?items.reduce((sum,[p,y])=>sum+fn(p,y),0)/items.length:'';
      const line=[split,policy,bin,...fields,mean((p,y)=>(p-y)**2),mean(p=>p),mean((p,y)=>y),items.length?threshold:''].map(format);
      csv.push(line.join(','));
      if(bin==='all')console.log(csv.at(-1));
    };
    emit('all',Object.values(r),estimates);
    for(let i=0;i<10;i++){
      const bin=estimates.filter(([p])=>Math.min(9,Math.floor(p*10))===i);
      if(bin.length)emit(i+'/10',[bin.length,...Array(8).fill('')],bin);
    }
  }
}
exportFile('contradiction.csv',csv.join('\n')+'\n');
