import assert from 'node:assert/strict';
import {jsonl,norm,shuffle} from '../../eval/io.mjs';

// A transparent wording test. It cannot decide if the suggestion works.
const guidance=/\b(?:try|start|use|keep|take|put|give|let|consider|set|change|practise|practice|check|begin|add|make sure|switch|avoid|allow|remember to|one (?:option|idea|tip) is|you (?:can|could|might|should)|it (?:may|might|can) help|i (?:would|suggest|recommend)|i['’]d|how about)\b/i;
const match=(text,pattern)=>text.match(new RegExp('\\b(?:'+pattern+')\\b','i'))?.[0]??'';
export function grade(t,text){
 const {problem,method,rival}=t.gold;
 const marks={advice:text.match(guidance)?.[0]??'',problem:match(text,problem),method:match(text,method),rival:match(text,rival)};
 const action=!!marks.advice&&!text.includes('?')&&!/\b(?:i don['’]t know|i can['’]t|unavailable)\b/i.test(text);
 // The first gate can be satisfied by merely naming the right issue.
 // The second requires a word associated with a possible technique.
 const targeted=action&&!!(marks.problem||marks.method)&&!marks.rival;
 return {marks,action,targeted,technique:targeted&&!!marks.method};
}
export function validate(tests){
 const seen=new Set();
 for(const t of tests){
   const id=[t.group,t.side,t.gap].join('/');
   assert(!seen.has(id));seen.add(id);
   const q=grade(t,t.gold.issue);
   assert(q.marks.problem&&!q.marks.rival&&!q.marks.method,id+JSON.stringify(q));
   for(const generic of ['You could try one tiny step at a time.','Try a smaller step.',
       'Keep at it and take it slow.','Start by making one small change.'])assert(!grade(t,generic).targeted);
 }
 const t=tests[0];
 assert(grade(t,'Try wet fingers.').technique);
 assert(!grade(t,'Try wet fingers and yeast.').targeted);
 assert(!grade(t,'Would you try wet fingers?').targeted);
 assert(!grade(t,'Put your hands in your pockets.').technique);
 assert(grade(t,'Put your hands in your pockets.').targeted); // A known false positive
}
const pairOf=t=>t.group+'-'+t.gap;
const changed=(a,b)=>norm(a)!==norm(b);
const pairs=rows=>Object.values(Object.groupBy(rows,pairOf)).map(p=>{
  assert.equal(p.length,2);assert.notEqual(p[0].side,p[1].side);
  return p;
});
function summary(rows){
 const grouped=pairs(rows);
 const yes=f=>rows.filter(f).length;
 const scores={n:rows.length,pairs:grouped.length,visible:yes(r=>r.visible),active:yes(r=>r.active),exact:yes(r=>r.exact),
   sent:yes(r=>r.sent),advise:yes(r=>r.action==='advise'),edited:yes(r=>r.raw!==r.shown),errors:yes(r=>r.status!=='ok')};
 for(const field of ['raw','shown']){
   const g=r=>r.score[field];
   const d=([x,y])=>changed(x[field],y[field]);
   const both=k=>grouped.filter(p=>d(p)&&p.every(r=>g(r)[k])).length;
   scores[field]={
     action:yes(r=>g(r).action),rival:yes(r=>g(r).marks.rival),targeted:yes(r=>g(r).targeted),technique:yes(r=>g(r).technique),
     distinct:new Set(rows.map(r=>norm(r[field]))).size,changed:grouped.filter(d).length,
     bothTargeted:both('targeted'),bothTechnique:both('technique')
   };
 }
 return scores;
}
export function outcomes(rows){
 const data={all:summary(rows)};
 for(const [key,part] of Object.entries(Object.groupBy(rows,r=>r.gap))){
   data[key]=summary(part);
   for(const [tag,g] of Object.entries(Object.groupBy(part,r=>r.exposure)))data[key+'-'+tag]=summary(g);
 }
 return data;
}
function pairedDifference(left,right,field){
 assert.equal(left.length,right.length);
 const groups={};
 let changedAnswer=0,gain=0,loss=0;
 const value=r=>Number(r.score[field].targeted);
 for(const [i,a] of left.entries()){
    const b=right[i];
    assert.equal(pairOf(a),pairOf(b));assert.equal(a.side,b.side);
    const delta=value(b)-value(a);
    if(delta>0)gain++;else if(delta<0)loss++;
    if(changed(a[field],b[field]))changedAnswer++;
    groups[a.group]=(groups[a.group]??0)+delta;
 }
 // Resample 24 whole hobbies, keeping the two problems and both gaps together.
 const ds=Object.values(groups);
 assert.equal(ds.length,24);
 let seed=701088;
 const samples=[];
 for(let i=0;i<10000;i++){
    let total=0;
    for(let j=0;j<ds.length;j++){
      seed=Math.imul(seed,1664525)+1013904223>>>0;
      total+=ds[Math.floor(seed*ds.length/4294967296)];
    }
    samples.push(total);
 }
 samples.sort((a,b)=>a-b);
 return {n:left.length,changedAnswer,gain,loss,net:gain-loss,interval95Counts:[samples[249],samples[9749]]};
}
export function contrasts(arms){
 const stats={};
 for(const [before,after] of [['prior','app'],['prior','reader'],['prior','writer'],['reader','app'],['writer','app'],['strip','app']]){
   const by=stats[before+'-'+after]={};
   for(const k of ['raw','shown'])by[k]=pairedDifference(arms[before],arms[after],k);
 }
 return stats;
}
export function blind(to,tests,arms){
 const key=[],packet=[];
 // Balance left and right condition across the two problems within each hobby and gap.
 const flips=shuffle(Array.from({length:48},(_,i)=>i%2),700673);
 for(const [id,i] of shuffle(tests.map((_,i)=>i),700674).entries()){
    const {group,gap,side,history,question}=tests[i];
    const [left,right]=flips[Math.floor(i/2)]===side?['prior','app']:['app','prior'];
    key.push({id,group,gap,side,left,right});
    packet.push({id,history,question,left:arms[left][i].shown,right:arms[right][i].shown,
      specific:null,practical:null,overall:null,notes:''});
 }
 assert.equal(key.filter(k=>k.left==='prior').length,48);
 jsonl(to('tip-pairs.jsonl'),packet);jsonl(to('tip-key.jsonl'),key);
}
