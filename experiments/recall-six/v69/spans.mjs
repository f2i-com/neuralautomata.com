// An optional constrained output alongside the unedited writer draft.
// Pointers are taken from original user messages before generation. Only
// release them after the ordinary checker has confirmed the same evidence.
import {refuse} from '../v65/entities.mjs';

const forms={
  city:'{person} lives in {city}.',
  missingCity:'Where does {person} live?',
  missingFriend:'Who is {person}’s friend?'
};
const normal=s=>s.normalize('NFC').trim().replaceAll('’',"'").toLowerCase();
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&normal(a)===normal(b);
const identical=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const uncertain=/[?"“”«»\n]|\b(?:no|not|never|no longer|didn['’]t|doesn['’]t|would|might|could|may|if|unless|perhaps|probably|apparently|says|said|heard|suppose|rumou?r|reportedly|formerly|used to|wishes|hopes|visiting|plans to|will|either|or)\b/i;
const integer=Number.isSafeInteger;

function slot(edge,part,expected,role){
  if(!part||!integer(part.start)||!integer(part.end)||part.start<edge.start||part.end>edge.end||
    part.end<=part.start||part.end-part.start>64)return;
  const text=edge.span.slice(part.start-edge.start,part.end-edge.start);
  if(text!==part.text||!same(text,expected)||!/^\p{L}[\p{L}\p{M}'’-]*(?: \p{L}[\p{L}\p{M}'’-]*){0,4}$/u.test(text))return;
  return {role,text,source:'visible',sourceTurn:edge.sourceTurn,start:part.start,end:part.end,edgeId:edge.id};
}

function planFor(t){
  const p=t.plan,edges=t.evidence,steps=p?.relations;
  if(!['C','D'].includes(t.mode)||t.action!=='answer'||p?.type!=='fact'||p.time!=='current'||
    p.polarity!=='positive'||p.target||!p.anchor||!steps?.length||steps.length>4||
    !['city','friend'].includes(steps.at(-1))||steps.slice(0,-1).some(r=>r!=='friend')||
    !edges?.length||edges.length>steps.length||refuse.test(t.question))return;
  const missing=t.status==='unknown'&&t.missingHint;
  if(missing){
    if(t.value!=null||edges.length===steps.length||steps[edges.length]!==missing.relation||
       !['city','friend'].includes(missing.relation))return;
  }else if(t.status!=='verified'||edges.length!==steps.length||steps.at(-1)!=='city')return;
  const proof=[];
  let subject=p.anchor,person,city;
  for(const [i,e] of edges.entries()){
    if(e.source!=='visible'||!e.id||e.polarity!=='positive'||e.time!=='current'||e.relation!==steps[i]||
      !same(subject,e.subject)||!integer(e.sourceTurn)||e.sourceTurn<0||!integer(e.start)||e.start<0||
      !integer(e.end)||typeof e.span!=='string'||e.end!==e.start+e.span.length||
      uncertain.test(e.span)||refuse.test(e.span))return;
    const a=slot(e,e.personSpan,e.subject,'person');
    const b=slot(e,e.valueSpan,e.value,e.relation==='city'?'city':'person');
    if(!a||!b||a.end>=b.start)return;
    proof.push({id:e.id,relation:e.relation,subject:a,value:b});
    subject=e.value;
    if(e.relation==='city'){person=a;city=b}
    else person=b;
  }
  const kind=missing?(missing.relation==='city'?'missingCity':'missingFriend'):'city';
  if(missing?!same(person.text,missing.subject):!city||!same(city.text,t.value))return;
  const template=forms[kind],slots=city?[person,city]:[person];
  return {kind,template,slots,proof};
}

// This constrained candidate is independent of the decoder's spelling.
// Each placeholder consumes one previously bound source range.
export function renderSpans(plan){
  const byRole=new Map(plan.slots.map(s=>[s.role,s.text]));
  return plan.template.replace(/\{(person|city)\}/g,(_,role)=>byRole.get(role));
}
export function bindSpans(turn,input,opt={}){
  if(opt.spansOff||opt.historyOff||opt.rulesOff||opt.missing)return turn;
  const copyPlan=planFor(turn);
  if(!copyPlan)return turn;
  const history=input.history||[];
  for(const edge of turn.evidence){
    const u=history[edge.sourceTurn]?.[0];
    if(typeof u!=='string'||edge.sourceTurn<history.length-turn.readTurns||
      edge.end>u.length||u.slice(edge.start,edge.end)!==edge.span||refuse.test(u))return turn;
  }
  return {...turn,copyPlan};
}

export function applySpans(t,raw,result){
  if(!t.copyPlan||raw.status!=='ok'||result.stale||!identical(raw,result.raw)||
    !identical(result.evidence,t.evidence)||result.status!==t.status||result.value!==t.value)return result;
  const plan=planFor(t);
  if(!plan||!identical(plan,t.copyPlan))return result;
  const text=renderSpans(plan),question=plan.kind!=='city';
  if(question){
    if(result.verified||result.origin!=='Missing detail'||!same(text,result.checked)||
      !same(t.missingHint.question,text))return result;
  }else{
    if(!result.verified||!['Verified writer','Checked from evidence'].includes(result.origin))return result;
    const plain=s=>normal(s).replace(/[.!]$/,'');
    if(![plain(text),plain(t.value)].includes(plain(result.checked)))return result;
  }
  const bound={...plan,text,priorOrigin:result.origin,priorChecked:result.checked};
  return {...result,bound,checked:text,origin:question?'Missing detail':'Evidence copy',
    failure:text===raw.text?'':question?'The question copies the name from the last supported link.':
      'The name and city come directly from the cited user message.'};
}
