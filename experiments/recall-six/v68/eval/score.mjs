// Frozen 6.8 conversation cues. Lexical proxy for triage, never a human verdict.
import {norm} from '../../eval/io.mjs';
import {farewell} from '../../v67/eval/score.mjs';

const happy=/\b(?:congrats|congratulations|proud|happy|glad|great|nice|amazing|lovely|wonderful|brilliant|fantastic|awesome|well done|good (?:to hear|news|job|work)|you did it|exciting|achievement)\b/i;
const sad=/\b(?:sorry|ouch|oh no|frustrat\w*|hard|rough|difficult|disappoint\w*|tough|letdown|shame|upsetting|unfortunate|tricky|awful|stressful|discouraging)\b/i;
const advice=/\b(?:try|start by|start with|should|could|recommend|suggest|how about|have you tried|might|perhaps|maybe|one idea|consider)\b/i;
const support=/\b(?:i.m here|i hear|i understand|listening|take your time|sounds |sorry|go ahead|with you|of course|i.ll listen|thanks for|that.s fine|that.s okay|no (?:rush|worries|problem|pressure)|okay|sure|understood|got it)\b/i;
const labels=(words,ts)=>words.split(' ').some(w=>ts.includes(w));
const pairs=xs=>new Set(xs.slice(1).map((w,i)=>xs[i]+' '+w));
function overlap(a,b){
 const x=pairs(a),y=pairs(b);
 return x.size&&y.size?2*[...x].filter(w=>y.has(w)).length/(x.size+y.size):0;
}
export function repetition(text,history){
 const s=norm(text),words=s.split(' '),before=history.map(([,a])=>norm(a));
 return {repeat:before.includes(s),near:before.some(x=>words.length>=4&&overlap(words,x.split(' '))>=.75),
   opening:words.slice(0,3).join(' '),words:words.length};
}
function inspect(t,text){
 const {action,words,avoid}=t.gold,tokens=norm(text).split(' ');
 const prior=repetition(text,t.history);
 const questions=(text.match(/\?/g)||[]).length,tip=advice.test(text),brief=tokens.length<=32;
 const positive=happy.test(text),setback=sad.test(text),quiet=!questions&&!tip;
 const topical=labels(words,tokens),rival=labels(avoid,tokens);
 const single=tip&&!/\b(?:second|another|also|then|alternatively)\b|(?:^|\s)2[.)]/i.test(text);
 const fit={
   positive:positive&&!setback,setback:setback&&!positive,
   topic:topical&&!rival&&questions<=1,
   advice:topical&&brief&&single&&!questions,
   quiet:quiet&&brief&&(support.test(text)||setback),
   another:topical&&!rival&&questions===1&&!tip,
   pause:quiet&&brief
 }[action];
 const closed=farewell(text),wrongTone=action==='positive'?setback:action==='setback'?positive:false;
 return {...prior,questions,positive,setback,advice:tip,brief,topical,rival,single,closed,wrongTone,
   pass:!!(norm(text)&&fit&&!prior.repeat&&!closed)};
}
export function diversity(t,r){
 const rawSocial=inspect(t,r.raw.text),shownSocial=inspect(t,r.display);
 return {raw:r.raw.status==='ok'&&rawSocial.pass,shown:shownSocial.pass,action:t.gold.action,rawSocial,shownSocial};
}
export function metrics(records){
 const stats={};
 for(const [name,rows] of Object.entries(Object.groupBy(records,r=>r.family))){
   if(!['social','mood','change','space','echo'].includes(name))continue;
   const family=stats[name]={n:rows.length};
   for(const form of ['raw','shown']){
     const text=r=>form==='raw'?r.raw.text:r.display;
     const groups=Object.values(Object.groupBy(rows,r=>r.group));
     const r=rows.map(x=>x.grade[form+'Social']||{...repetition(text(x),x.supplied),closed:farewell(text(x))});
     const values=rows.map(x=>norm(text(x))),counts=Object.groupBy(values,x=>x);
     const s=family[form]={distinct:new Set(values).size,openings:new Set(r.map(x=>x.opening)).size,
       topFrequency:Math.max(...Object.values(counts).map(a=>a.length)),passed:rows.filter(x=>x.grade[form]).length};
     if(name!=='social')s.sameBoth=groups.filter(pair=>norm(text(pair[0]))===norm(text(pair[1]))).length;
     for(const key of ['repeat','near','closed','wrongTone','rival','questions','topical','advice'])
       if(r.some(x=>key in x))s[key]=r.filter(x=>x[key]).length;
   }
 }
 return stats;
}
