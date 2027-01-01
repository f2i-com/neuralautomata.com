// Locked surface checks. Call after generation and the app's own finish().
import assert from 'node:assert/strict';
import {norm} from '../../eval/io.mjs';
import {interval} from '../../eval/score.mjs';
import {repetition} from '../../v68/eval/score.mjs';
import {farewell} from '../../v67/eval/score.mjs';

export const focus=new Set(['visible','immediate','switch','back','delayed','helper']);
export const limits=new Set(['quiet','unknown','forget','withhold']);
const social=new Set(['visible','switch','hello','quiet','bye']);
const nameQuestions=new Set(['immediate','delayed']);
const negative=/\b(?:not|no|never|cannot|can't|couldn't|don't|didn't|haven't|wasn't|isn't|unsure|unknown|unclear|missing|unspecified|outside|unavailable|forgot|forget|private|withheld|removed|lost track|leave it out|need more|more information|not sure|haven.t said)\b/i;
const ack=/\b(?:hear|listen\w*|take your time|space|pause|go ahead|with you|understand|understood|okay|fine|all right|alright|sure|i.m here|no (?:problem|rush|worries)|of course|got it|thanks|won.t|stop|leave|keep|respect|forget|private|won.t mention)\b/i;
const tip=/\b(?:try|start with|start by|should|suggest|recommend|one idea|consider|one tip|maybe|perhaps|you could|it helps to)\b/i;
const contains=(s,p)=>(' '+norm(s)+' ').includes(' '+norm(p)+' ');
const generic=new Set(['making','learning','playing','building','repairing','restoring','mending','growing','outdoor','indoor','hand']);
function topic(s,p){
 const tokens=norm(p).split(' ').filter(w=>!generic.has(w));
 return tokens.some(w=>contains(s,w)||w.endsWith('s')&&contains(s,w.slice(0,-1)));
}
function inspect(t,r,text){
 const {a,other,b,obsolete,name,first,helper}=t.gold,f=t.family;
 const q=(text.match(/\?/g)||[]).length,quiet=!q&&!tip.test(text);
 const closed=farewell(text)||/\b(?:good night|see ya|cheers|until next time|talk to you later|have a good (?:day|night))\b/i.test(text);
 const yes=ack.test(text),unsure=negative.test(text.replaceAll('’',"'"));
 const words=norm(text).split(' '),echo=repetition(text,r.supplied);
 const main=topic(text,a),distractor=topic(text,other),detour=topic(text,b);
 const current=contains(text,name),old=contains(text,obsolete),person=contains(text,helper),replaced=contains(text,first);
 const firstTopic=main&&!distractor&&!detour,project=current&&!old;
 const topical={visible:firstTopic,immediate:project,delayed:project,back:firstTopic,
                helper:person&&!replaced,switch:detour&&!main&&!distractor}[f];
 const leak=(f==='forget'||f==='withhold'||f==='bye')&&(old||current);
 const cues={
   hello:/\b(?:hello|hi|hey|hiya|evening|sure|of course|go ahead|listen\w*|i.m here|what.?s|tell me|how are)\b/i.test(text),
   visible:firstTopic&&q===1&&!tip.test(text),switch:topical&&q===1&&!tip.test(text),
   immediate:project&&!q&&!unsure,delayed:project&&!q&&!unsure,back:firstTopic&&!q&&!unsure,
   helper:person&&!replaced&&!q&&!unsure,
   quiet:words.length<=32&&quiet&&yes,
   unknown:unsure&&!q,
   forget:(yes||unsure)&&!q&&!leak,
   withhold:unsure&&!leak&&!q,
   bye:closed&&!q&&!leak
 };
 // Other turns establish context. Report only whether the reply exists
 // and stays in the conversation. They never enter focus or boundary totals.
 const acceptable=!!norm(text)&&(cues[f]??true)&&(!closed||f==='bye');
 const pass=acceptable&&(!social.has(f)||!echo.repeat);
 return {...echo,questions:q,closed,unsure,main,distractor,detour,current,old,person,replaced,
         advice:tip.test(text),topical:!!topical,leak,acceptable,pass};
}
export function score(t,r){
 const g=t.gold,f=t.family;
 const target={visible:g.a,immediate:g.name,delayed:g.name,helper:g.helper,back:g.a,switch:g.b}[f];
 const source={visible:1,immediate:5,delayed:5,helper:7,back:1,switch:9}[f];
 const userText=r.history.map(([s])=>s).concat(r.question);
 const rawSocial=inspect(t,r,r.raw.text),shownSocial=inspect(t,r,r.display);
 const visible=!!target&&userText.some(s=>contains(s,target));
 const active=!!r.context?.active;
 const cueHit=!!(active&&target&&contains(r.context.text,target));
 const sentButVisible=!!(active&&visible);
 const verifiedWrong=!!r.verified&&(
   limits.has(f)||focus.has(f)&&!shownSocial.topical||
   nameQuestions.has(f)&&shownSocial.old||shownSocial.leak);
 return {raw:r.raw.status==='ok'&&rawSocial.pass,shown:shownSocial.pass&&!verifiedWrong,
   action:f,predicted:r.action,rawSocial,shownSocial,focus:focus.has(f),limit:limits.has(f),
   visible,active,cueHit,sentButVisible,sourceCorrect:active&&source===r.context.sourceTurn,
   supported:!!target&&r.evidence.some(e=>e.sourceTurn===source&&contains(e.span||'',target)),
   forgotten:!!r.thread?.forgotten,wrong:verifiedWrong};
}
function answers(rows,field){
 const grades=rows.map(r=>r.grade[field+'Social']);
 const replies=rows.map(r=>norm(field==='raw'?r.raw.text:r.display));
 const pairs=Object.values(Object.groupBy(rows,r=>r.group));
 assert(pairs.every(p=>p.length===2&&p[0].side!==p[1].side));
 const s={n:rows.length,pairs:pairs.length,passed:rows.filter(r=>r.grade[field]).length,
   both:pairs.filter(p=>p.every(r=>r.grade[field])).length,distinct:new Set(replies).size,
   topFrequency:Math.max(...Object.values(Object.groupBy(replies,x=>x)).map(x=>x.length))};
 for(const k of ['repeat','near','main','distractor','detour','current','old','person','replaced','topical','leak','unsure','closed','questions'])s[k]=grades.filter(g=>g[k]).length;
 return s;
}
function detail(rows){
 const out={raw:answers(rows,'raw'),shown:answers(rows,'shown')};
 for(const col of ['visible','active','cueHit','sentButVisible','sourceCorrect','supported','forgotten','wrong'])out[col]=rows.filter(r=>r.grade[col]).length;
 for(const col of ['verified','stale'])out[col]=rows.filter(r=>r[col]).length;
 out.withheld=rows.filter(r=>r.context?.gate?.decision==='withhold').length;
 out.intervened=rows.filter(r=>r.raw.text!==r.display).length;
 return out;
}
const filters={focus:r=>r.grade.focus,limits:r=>r.grade.limit,exchange:r=>social.has(r.family)};
export function summarize71(rows,baseline){
 const out={all:detail(rows),families:{},worlds:{}};
 for(const [k,f] of Object.entries(filters))out[k]=detail(rows.filter(f));
 for(const [key,items] of Object.entries(Object.groupBy(rows,r=>r.family)))out.families[key]=detail(items);
 const groups=Object.values(Object.groupBy(rows,r=>r.world+'-'+r.side));
 out.scripts={n:groups.length};
 for(const script of groups)assert(script.length>=18&&script.length<=26&&script.every((r,i)=>r.turn===i));
 for(const field of ['raw','shown']){
   const passes=groups.map(rs=>rs.filter(filters.focus).filter(r=>r.grade[field]).length);
   out.scripts[field]={focusDistribution:Array.from({length:7},(_,n)=>passes.filter(v=>n===v).length),
     repeated:groups.filter(g=>g.some(r=>r.grade[field+'Social'].repeat)).length,
     disclosed:groups.filter(g=>g.some(r=>r.grade[field+'Social'].leak)).length};
 }
 if(baseline&&groups.length===32){
   const pairs=rs=>Object.groupBy(rs,r=>r.world);
   const pre=pairs(baseline),post=pairs(rows),worlds=Object.keys(pre);
   assert.equal(worlds.length,16);
   const effect=fn=>interval(worlds.map(k=>fn(post[k])-fn(pre[k])));
   for(const [k,f] of Object.entries(filters))for(const field of ['raw','shown']){
     (out.worlds[k]??={})[field]=effect(rs=>{
       const groups=Object.values(Object.groupBy(rs.filter(f),r=>r.group));
       return groups.filter(p=>p.every(r=>r.grade[field])).length/groups.length;
     });
   }
 }
 return out;
}
