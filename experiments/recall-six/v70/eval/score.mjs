// Surface cues only. Keep informational outcomes distinct from tone and variety.
import assert from 'node:assert/strict';
import {norm} from '../../eval/io.mjs';
import {interval} from '../../eval/score.mjs';
import {repetition} from '../../v68/eval/score.mjs';
import {farewell} from '../../v67/eval/score.mjs';

export const core=new Set(['follow','detail','switch','return','resume']);
const acknowledge=/\b(?:thanks|thank you|got it|noted|okay|understood|i see|makes sense|hear you|sounds|nice|that.s|that is|interesting|great|cool|good|sure)\b/i;
const support=/\b(?:listen\w*|take your time|i.m here|go ahead|okay|of course|with you|space|sorry|understood|no (?:rush|problem|pressure|worries)|i hear|i understand|that sounds|sure|tell me more|got it)\b/i;
const positive=/\b(?:exciting|congrat\w*|pleased|proud|happy|glad|great|nice|amazing|lovely|wonderful|brilliant|well done|did it|awesome|fantastic|terrific|good (?:news|job|work|to hear))\b/i;
const negative=/\b(?:sorry|frustrat\w*|hard|rough|difficult|tough|disappoint\w*|shame|stressful|upset\w*|painful|unfortunate|letdown|discourag\w*|awful|oh no|ouch)\b/i;
const advice=/\b(?:try|start by|start with|should|could try|recommend|suggest|how about|might|perhaps|maybe|one idea|consider|one tip|it helps to)\b/i;
const aliases={jewellery:['jewelry'],drums:['drum'],boats:['boat'],mosaics:['mosaic'],puppets:['puppet'],comics:['comic'],postcards:['postcard'],robots:['robot'],radios:['radio'],orchids:['orchid']};
function inspect(t,r,text){
 const {a,other,b,old,now}=t.gold,ts=norm(text).split(' ');
 const has=s=>s.split(' ').filter(w=>!['making','playing','learning','building','growing','writing','restoring','drawing','printing'].includes(w))
   .some(w=>[w,...(aliases[w]||[])].some(k=>ts.includes(k)));
 const activity=has(a),interloper=has(other),second=has(b),updated=has(now),obsolete=has(old);
 const questions=(text.match(/\?/g)||[]).length,brief=ts.length<=32,tip=advice.test(text);
 const closed=farewell(text)||/\b(?:cheers|talk to you later|until next time|good night|see ya)\b/i.test(text);
 const echoed=repetition(text,r.supplied),happy=positive.test(text),sad=negative.test(text);
 const target=activity&&!second&&!interloper;
 const quiet=!questions&&!tip&&brief&&support.test(text);
 const factual=updated&&!obsolete;
 const fit={
    opening:/\b(?:hello|hey|hi|hiya|how|tell me|what|listen\w*|sure|i.m here)\b/i.test(text),
    start:activity||questions===1||acknowledge.test(text),success:happy&&!sad,
    follow:target&&questions===1&&!tip,label:!questions&&(has(old)||acknowledge.test(text)),
    pause:quiet,correction:!obsolete&&!questions&&(updated||acknowledge.test(text)),
    detail:factual&&!questions,switch:second&&!activity&&!interloper&&questions===1&&!tip,
    setback:sad&&!happy,listen:quiet,return:target&&!questions,
    resume:target&&questions===1&&!tip,close:closed&&!questions
 }[t.family];
 assert.notEqual(fit,undefined);
 const acceptable=!!(fit&&norm(text)&&(t.family==='close'||!closed));
 const topical=t.family==='switch'?second:t.family==='detail'?updated:activity;
 const rival=t.family==='switch'?activity||interloper:t.family==='detail'?obsolete:second||interloper;
 return {...echoed,activity,interloper,second,updated,obsolete,questions,topical,rival,
  advice:tip,brief,positive:happy,setback:sad,closed,acceptable,pass:acceptable&&!echoed.repeat};
}
export function gradeThread(t,r){
 const rawSocial=inspect(t,r,r.raw.text),shownSocial=inspect(t,r,r.display);
 return {action:t.family,predicted:r.action,raw:r.raw.status==='ok'&&rawSocial.pass,shown:shownSocial.pass,
   rawSocial,shownSocial,core:core.has(t.family)};
}

function summarize(rows,field){
 const details=rows.map(r=>r.grade[field+'Social']),messages=rows.map(r=>norm(field==='raw'?r.raw.text:r.display));
 const lengths=Object.values(Object.groupBy(messages,x=>x)).map(r=>r.length);
 const s={turns:rows.length,passed:rows.filter(r=>r.grade[field]).length,distinct:lengths.length,maxFrequency:Math.max(...lengths),
          openings:new Set(details.map(x=>x.opening)).size};
 for(const k of ['acceptable','repeat','near','closed','activity','second','interloper','updated','obsolete','questions','topical','rival'])s[k]=details.filter(d=>d[k]).length;
 return s;
}
const by=(rows,f)=>Object.fromEntries(Object.entries(Object.groupBy(rows,f)).map(([k,v])=>[k,summary(v)]));
const summary=items=>({raw:summarize(items,'raw'),shown:summarize(items,'shown')});
const memory=r=>r.grade.core;
function pairStat(rows,field){
 const groups=Object.values(Object.groupBy(rows,r=>r.group));
 assert(groups.every(p=>p.length===2));
 return groups.filter(p=>p.every(x=>x.grade[field])).length;
}
export function threads(rows,baseline){
 const report={all:summary(rows),core:summary(rows.filter(memory)),families:by(rows,r=>r.family)};
 const sessions=Object.values(Object.groupBy(rows,r=>r.world+'-'+r.side));
 for(const records of sessions){
   assert.equal(records.length,14);
   assert(records.every((r,j)=>j===r.turn));
 }
 report.sessions={n:sessions.length};
 for(const field of ['raw','shown']){
   const sessionsPass=sessions.map(s=>s.filter(memory).filter(r=>r.grade[field]).length);
   report.sessions[field]={countByCorePasses:Array.from({length:6},(_,n)=>sessionsPass.filter(v=>v===n).length),
    corePairs:pairStat(rows.filter(memory),field),allPairs:pairStat(rows,field),
    withExactEcho:sessions.filter(s=>s.some(r=>r.grade[field+'Social'].repeat)).length,
    withNearEcho:sessions.filter(s=>s.some(r=>r.grade[field+'Social'].near)).length};
 }
 if(baseline){
  const before=Object.groupBy(baseline,r=>r.world),after=Object.groupBy(rows,r=>r.world);
  const worlds=Object.keys(before);
  if(worlds.length===16){
   report.pairedWorlds={};
   for(const field of ['raw','shown']){
    // Resample whole worlds with both scripts and all turns intact.
    const delta=f=>interval(worlds.map(w=>f(after[w])-f(before[w])));
    report.pairedWorlds[field]={
     corePairs:delta(rs=>pairStat(rs.filter(memory),field)/5),
     core:delta(rs=>rs.filter(r=>memory(r)&&r.grade[field]).length/10),
     exactRepeat:delta(rs=>rs.filter(r=>r.grade[field+'Social'].repeat).length/28)
    };
   }
  }
 }
 return report;
}
