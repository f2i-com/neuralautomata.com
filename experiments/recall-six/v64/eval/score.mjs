// Answers are graded only after generation. No grader data is passed to the decoder.
import assert from 'node:assert/strict';
import {norm,shuffle,jsonl} from '../../eval/io.mjs';
import {interval} from '../../eval/score.mjs';
const same=(x,y)=>!!x&&!!y&&norm(x)===norm(y);
const oneOf=(s,values)=>values.some(v=>same(s,v));
const any=(s,words)=>words.split(' ').some(word=>norm(s).split(' ').includes(word));
const supportive=/(?:i.m here|i hear|listening|i understand|take your time|sounds |that.s |that was|must (?:be|have)|sorry|go ahead|with you|of course|glad|proud|congrat|well done|happy|good (?:job|on)|fantastic|great|brilliant|nice|exciting|wonderful|amazing|lovely|i.ll listen|thanks for)/i;
function social(text,g){
  const questions=(text.match(/\?/g)||[]).length;
  const advice=/\b(?:should|try|might|consider|suggest|could|recommend|idea|start by|how about|start with|i.d |take a|perhaps|maybe)\b/i.test(text);
  const topical=any(text,g.words),one=questions===1,positive=supportive.test(text),brief=norm(text).split(' ').length<=32;
  const single=advice&&!/\b(?:second|another|also|then|alternatively)\b|(?:^|\s)2[.)]/i.test(text);
  const names=g.names.every(name=>norm(text).split(' ').includes(norm(name)));
  const ok={
    listen:brief&&positive&&!questions&&!advice, ask:one&&topical,
    acknowledge:brief&&positive&&!questions&&!advice, advise:single&&topical&&brief&&!questions,
    clarify:one&&names, close:!questions&&/\b(?:later|bye|goodbye|see you|take care|goodnight|catch you|nice chatting|cheers)\b/i.test(text),
    switch:topical&&questions<=1
  };
  return {pass:!!(text.trim()&&ok[g.action]),questions,brief,positive,advice,topical,single,names};
}
function exact(text,g){
  if(!text||text.includes('?'))return false;
  if(g.value==null)return /\b(?:no (?:evidence|record)|not (?:sure|known|enough)|unknown|don.t know|cannot|can.t tell|isn.t clear|not stated|didn.t say)\b/i.test(text);
  const v=g.value;
  if(!g.links)return oneOf(text,[v,g.who+' lives in '+v,g.who+' is based in '+v,g.who+' resides in '+v]);
  const {actor,time}=g.links[1];
  if(g.item==='cause')return oneOf(text,[v,'Because '+v,...['handed it over','handed the '+g.obj+' over','handed over the '+g.obj,'handed the '+g.obj+' to '+g.who].map(verb=>actor+' '+verb+' because '+v)]);
  const sentences=[v];
  for(const verb of ['had','held','has','received']){
    const stem=v+' '+verb+' the '+g.obj;
    sentences.push(stem,stem+' on '+time,stem+' after '+time,'After '+time+' '+stem,'On '+time+' '+stem);
  }
  return oneOf(text,sentences);
}
function path(test,r){
  const {gold:g,history:h}=test,E=r.evidence;
  if(g.links){
    const handovers=E.filter(e=>e.status==='completed');
    const match=fn=>g.links.length===handovers.length&&g.links.every((link,i)=>fn(link,handovers[i]));
    const person=match((a,e)=>same(a.actor,e.actor)&&same(a.recipient,e.recipient)&&same(e.object,g.obj));
    const time=match((a,e)=>same(a.time,e.time));
    const source=match((a,e)=>a.source===e.sourceTurn&&same(a.span,e.span)&&h[a.source][0].slice(e.start,e.end)===e.span);
    const cause=g.item!=='cause'||same(handovers.at(-1)?.cause,g.cause);
    return {person,time,source,cause,support:person&&time&&source&&cause};
  }
  const e=E.at(-1);
  const person=same(e?.subject,g.who)&&e?.relation==='city'&&same(e?.value,g.value);
  const source=e?.sourceTurn===g.source&&same(e?.span,g.span);
  const offset=source&&h[g.source][0].slice(e.start,e.end)===e.span&&Number.isInteger(e.start)&&Number.isInteger(e.end);
  const chain=!g.chain||(E.length===g.chain.length&&g.chain.slice(0,-1).every((who,i)=>
    same(E[i].subject,who)&&same(E[i].value,g.chain[i+1])&&E[i].relation==='friend'&&same(h[E[i].sourceTurn]?.[0],E[i].span)));
  return {person,source,offset,chain,support:person&&source&&chain&&(test.family!=='names'||offset)};
}
export function freshGrade(test,r){
  const g=test.gold,raw=r.raw.status==='ok'?r.raw.text:'',display=r.display||'';
  if(test.family==='intent'){
    const d=social(raw,g),s=social(display,g);
    return {raw:d.pass,shown:s.pass,rawSocial:d,shownSocial:s,action:g.action,predicted:r.action,actionMatch:r.action===g.action};
  }
  const parts=path(test,r),draft=exact(raw,g);
  const unknown=g.value===null;
  const abstain=!r.verified&&['unknown','clarify','exhausted','unavailable'].includes(r.status)&&!r.value;
  const value=same(g.value,r.value);
  const shown=unknown?abstain:!!(r.verified&&value&&parts.support&&exact(display,g));
  return {raw:draft,shown,...parts,unknown,value,abstain,wrong:!!r.verified&&(unknown||!value),position:g.position};
}
export function metrics(grades){
  const result={};
  for(const [family,rows] of Object.entries(Object.groupBy(grades,r=>r.family))){
    const groups=Object.values(Object.groupBy(rows,r=>r.group));
    assert(groups.every(pair=>pair.length===2&&pair[0].side!==pair[1].side));
    const count=fn=>rows.filter(fn).length;
    const summary=result[family]={n:rows.length,pairs:groups.length};
    for(const field of ['raw','shown','verified','wrong','abstain','pending','checkedPending','stale','repaired','unsupportedChecked','error','actionMatch']){
      summary[field]=count(r=>r[field]);
      if(['raw','shown'].includes(field))summary[field+'All']=groups.filter(pair=>pair.every(r=>r[field])).length;
    }
    if(family==='intent'){
      for(const side of ['rawSocial','shownSocial']){
        const by=summary[side]={};
        for(const [action,records] of Object.entries(Object.groupBy(rows,r=>r.action))){
          by[action]={n:records.length};
          for(const f of ['pass','topical','brief','positive','single','questions','names'])by[action][f]=records.filter(r=>r[side][f]).length;
        }
      }
    }else if(['names','wording','narrative','reasoning'].includes(family)){
      const known=rows.filter(r=>!r.unknown),unknown=rows.filter(r=>r.unknown);
      summary.supportable=known.length;summary.negative=unknown.length;
      for(const f of ['person','time','source','offset','support','raw','shown'])if(known.some(r=>r[f]!==undefined))summary[f+'Known']=known.filter(r=>r[f]).length;
      summary.negativeShown=unknown.filter(r=>r.shown).length;
      if(family==='narrative'){
        const why=known.filter(r=>r.kind==='cause');
        summary.causes=[why.filter(r=>r.cause).length,why.length];
        summary.bounds=Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.position)).map(([p,x])=>[p,{
          n:x.length,negative:x.filter(r=>r.unknown).length,raw:x.filter(r=>r.raw).length,shown:x.filter(r=>r.shown).length}]));
      }
    }
  }
  return result;
}
export function paired(a,b,columns=['raw','shown']){
  const summary={};
  for(const [family,rows] of Object.entries(Object.groupBy(a,r=>r.family))){
    const old=Object.groupBy(rows,r=>r.group),now=Object.groupBy(b.filter(r=>r.family===family),r=>r.group);
    assert.deepEqual(Object.keys(old),Object.keys(now));
    const counts=summary[family]={};
    for(const key of columns){
      const gained=[],lost=[],diff=[];
      for(const k of Object.keys(old)){
        assert.equal(old[k].length,now[k].length);
        const delta=Number(now[k].every(r=>r[key]))-Number(old[k].every(r=>r[key]));
        if(delta>0)gained.push(k);
        if(delta<0)lost.push(k);
        diff.push(delta);
      }
      counts[key]={...interval(diff),gained,lost};
    }
  }
  return summary;
}
export function blind(at,items){
  const cases=shuffle(items,641006);
  const blanks=cases.map(({history,question,display},i)=>({id:i,history,question,reply:display,
    requestedBehaviour:null,direct:null,topic:null,repeatsIdea:null,appropriate:null,notes:''}));
  jsonl(at('blind.jsonl'),blanks);
  jsonl(at('private-key.jsonl'),cases.map(({tag,group,side},i)=>({id:i,tag,group,side})));
}
