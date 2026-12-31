// Continuity is reconstructed strictly from the budgeted user turns. Generated
// replies remain in the writer context but are never re-read as facts or names.
import {prepare as visibleTurn,finish as display} from '../v61/chat.mjs';
import {prompt,encode} from '../released.mjs';
import {interpret,render} from '../language.mjs';
import {fingerprint,key,readProposals} from '../memory.mjs';
import {same} from '../../recall-conversation/story/board.mjs';
import {claims,durable,PERSONAL,clean,reader,personName} from './memory.mjs';
export {workspace} from './memory.mjs';

const now=()=>globalThis.performance?.now?.()??Date.now();
const stored=mode=>mode==='B'||mode==='D';
const hash=s=>fingerprint([s.check,s.pendingKeys||[]]);
const fact=(anchor,...relations)=>({anchor,relations,type:'fact',expected:relations.at(-1),time:'current',polarity:'positive'});
const needs=(reason,relation)=>({...fact('',relation),type:'clarify',reason});
const blocked=(status,reason,evidence=[])=>({status,reason,value:null,evidence});
const missing=(subject,r,trail=[])=>blocked('unknown',subject===PERSONAL?'You haven’t told me your '+r+' yet.':'Missing '+r+' for '+subject+'.',trail);
const spans=s=>(s.match(/[^.!?\n]+[.!?]*/g)||[]).map(x=>x.trim()).filter(Boolean);
const tidy=q=>clean(q).replace(/^(?:(?:so|now|by the way|remind me|okay|ok|hey|hi|hello|hang on|please|could you tell me|can you tell me|just checking|one more thing)[, ]+\s*)+/i,'').replace(/(?:,? please| again)$/i,'');
const selfPatterns=[
  ['name',/^(?:what(?: is|'s| was) my (?:first )?name|who am i|what did i (?:say|tell you) my name (?:is|was)|what do you call me|what am i called|what(?:'s| is) the name i gave you)$/i],
  ['city',/^(?:where (?:do i (?:currently )?live|am i (?:based|living)|i live)|what(?: is|'s) my (?:home )?city|(?:what|which) city (?:do i live|am i based) in)(?: now)?$/i],
  ['hobby',/^(?:what do i (?:enjoy|like|love)(?: doing| to do| for fun| most)?|what do i do for fun|what am i into|what(?: is|'s) my (?:(?:favorite|favourite) )?(?:hobby|interest))$/i],
  ['job',/^(?:what (?:do i do(?: for work| for a living)?|job do i have)|what(?: is|'s) my (?:job|occupation|profession))$/i],
  ['pet',/^(?:(?:what|which) (?:(?:kind|type) of )?(?:animal|pet) do i (?:have|own)|what(?:'s| is) my pet)$/i],
  ['instrument',/^(?:(?:what|which)(?: (?:musical )?instrument)? do i play|what(?:'s| is) my instrument)$/i],
  ['friend',/^who (?:(?:is|'s) my (?:best )?friend|am i (?:best )?friends with)$/i]
];
function explicit(q){
  const stripped=q.replace(/^(?:do you (?:still )?(?:remember|know)|can you recall) /i,'');
  for(const [field,re] of selfPatterns){
    if(re.test(stripped)||stripped!==q&&stripped.toLowerCase()==='my '+field)return fact(PERSONAL,field);
  }
  if(/^who's my (?:best )?friend$/i.test(q))return fact(PERSONAL,'friend');
  if(/\bmy (?:best )?friend\b/i.test(q)){
    const plan=interpret([],q.replace(/\bmy (?:best )?friend\b/i,"Person's friend")).plan;
    if(plan.anchor==='Person'&&plan.relations.length>1)return {...plan,anchor:PERSONAL};
  }
  const city=q.match(/^do i (?:still )?live in (.+)$/i);
  if(city&&personName(city[1]))return {...fact(PERSONAL,'city'),type:'boolean',expected:'boolean',target:personName(city[1])};
  const named=interpret([],q.replace(/\blike(?: doing)?$/i,'enjoy')).plan;
  return named.relations?.length&&named.relations.every(durable)?named:null;
}
function reference(q){
  if(!/\b(?:they|he|she|their|his|her)\b/i.test(q))return;
  const test=q.replace(/\bdo they\b/i,'does Person').replace(/\b(?:he|she|they)\b/i,'Person')
    .replace(/\b(?:their|his|her)\b/i,"Person's").replace(/^and /i,'');
  const p=explicit(test);
  if(p?.anchor==='Person')return p;
  const bare=test.match(/^Person's (city|job|pet|friend|instrument|hobby)$/i);
  return bare&&fact('Person',bare[1].toLowerCase());
}
function continuity(history,question,fallback){
  const {visible}=interpret(history,question);
  let focus=[],prior=null;
  function remember(p,sourceTurn,span,negative=false){
    const id=key(p.subject,p.relation);
    if(!visible.has(id))visible.set(id,{current:null,rejected:[],old:[],disputes:[]});
    const group=visible.get(id);
    const row={id:'t'+sourceTurn+'/'+id,subject:p.subject,relation:p.relation,value:p.value,sourceTurn,span,
      time:'current',source:'visible',polarity:negative?'negative':'positive'};
    if(negative){
      group.rejected.push(row);
      if(same(group.current?.value,row.value))group.current=null;
    }else if(p.reporter||group.current&&!p.correction&&!same(group.current.value,p.value))group.disputes.push(row);
    else{
      if(p.correction)group.disputes=[];
      group.current=row;
      group.rejected=group.rejected.filter(r=>!same(r.value,p.value));
    }
  }
  function query(text){
    const q=tidy(text);
    const follow=q.match(/^(?:and |what about |how about |and what about |and how about )(.+)$/i);
    if(follow&&prior&&!prior.target&&prior.relations?.every(durable)){
      const value=follow[1];
      if(/^me$/i.test(value)&&prior.relations.length===1)return fact(PERSONAL,prior.relations[0]);
      const person=personName(value);
      if(person&&prior.relations[0]!=='name'&&!/^(?:she|he|they|them|him|her|you|yourself|myself)$/i.test(value))
        return fact(person,...prior.relations);
    }
    const ref=reference(q);
    if(ref){
      if(focus.length!==1)return needs(focus.length===2?'Do you mean '+focus.join(' or ')+'?':'Who do you mean?',ref.relations.at(-1));
      return {...ref,anchor:focus[0]};
    }
    if(prior?.type==='clarify'&&focus.some(x=>same(x,q)))return fact(focus.find(x=>same(x,q)),...prior.relations);
    return explicit(q);
  }
  const parts=spans(question),ask=parts.pop()||question;
  const turns=[...history.map(([u])=>spans(u)),parts];
  for(const [i,parts] of turns.entries()){
    const mentions=new Set(),direct=[];
    for(const span of parts){
      const line=clean(span);
      const plan=query(span);
      if(plan){direct.push(plan);continue}
      if(span.includes('?'))continue;
      const topic=line.match(/^(?:now about|back to|let's talk about|switch to|let's go back to|as for) (.+)$/i);
      if(topic&&personName(topic[1])&&/^\p{Lu}/u.test(topic[1])){direct.push(fact(personName(topic[1])));continue}
      const negative=line.match(/^i (?:do not|don't|no longer|never) (?:live in|like|enjoy|play) (.+)$/i);
      let source=negative?line.replace(/^(?:i (?:do not|don't|no longer|never)) /i,'I '):line;
      const candidates=mentions.size?[...mentions]:focus;
      if(/^(?:he|she|they) /i.test(source)&&candidates.length===1)source=source.replace(/^(?:he|she|they) /i,candidates[0]+' ');
      const facts=claims(source);
      const legacy=source===line&&readProposals(source).proposals.length>0;
      for(const p of facts){
        if(!p.reporter&&p.subject!==PERSONAL)mentions.add(p.relation==='friend'?p.value:p.subject);
        // Original reader already captured ordinary named statements, including
        // corrections and competing reports. Only extend missing interpretations.
        if(p.subject===PERSONAL||!visible.has(key(p.subject,p.relation))||!legacy)
          remember(p,i,span,!!negative);
      }
    }
    if(direct.length){
      prior=direct.length===1&&direct[0].relations.length?direct[0]:null;
      const names=direct.map(p=>p.anchor).filter(x=>x&&x!==PERSONAL);
      if(names.length)focus=[...new Set(names)];
      if(prior?.relations.at(-1)==='friend'){
        const group=visible.get(key(prior.anchor,'friend'));
        focus=group?.current&&!group.disputes.length?[group.current.value]:[];
      }
    }else if(mentions.size){
      // Two different introductions without an intervening question leave
      // pronouns ambiguous, whether in one sentence or several turns.
      focus=prior||mentions.size!==1?[...mentions]:[...new Set([...focus,...mentions])];
      prior=null;
    }
  }
  const plan=query(ask)||fallback;
  return {plan,visible};
}

function resolve({plan,visible},mode,snapshot,opts){
  if(plan.type==='clarify')return blocked('clarify',plan.reason);
  const steps=plan.relations;
  if(!steps?.length||steps.length>4||steps.slice(0,-1).some(r=>r!=='friend'))
    return blocked('clarify','Please ask about one person and a path of up to four facts.');
  if(mode==='B'&&(steps.length!==1||plan.time==='past'))return blocked('unavailable','Direct memory cannot follow links or infer temporary details.');
  const read=stored(mode)?reader(snapshot,opts):null;
  const evidence=[];
  let subject=plan.anchor;
  for(const [i,relation] of steps.entries()){
    const group=visible.get(key(subject,relation));
    const past=plan.time==='past'&&i===steps.length-1;
    if(past&&group?.old.length>1)return blocked('clarify','Which previous time do you mean?');
    const rejection=i===steps.length-1&&group?.rejected.find(r=>same(r.value,plan.target));
    const here=past?group?.old.at(-1):rejection||group?.current;
    const disputes=group?.disputes||[];
    if(!past&&disputes.some(r=>!same(r.value,group.current?.value))){
      const choices=[...new Set([group.current?.value,...disputes.map(x=>x.value)].filter(Boolean))];
      return blocked('clarify','Which '+relation+' for '+subject+' should I use, '+choices.join(' or ')+'?');
    }
    const cell=!past&&read?read(subject,relation):null;
    if(cell?.blocked)return blocked('clarify',cell.reason);
    if(cell&&(here&&((here.polarity==='negative')===same(here.value,cell.value))||group?.rejected.some(r=>same(r.value,cell.value))))
      return blocked('clarify','Please review the conflicting '+relation+' for '+subject+'.');
    const row=mode==='B'?cell:here||cell;
    if(!row)return missing(subject,relation,evidence);
    evidence.push(row);
    subject=row.value;
  }
  const row=evidence.at(-1);
  let value=row.value;
  if(plan.target){
    if(row.polarity==='negative'&&!same(value,plan.target))return blocked('unknown','I cannot confirm that value.');
    const yes=row.polarity!=='negative'&&same(value,plan.target);
    value=(plan.polarity==='negative'?!yes:yes)?'yes':'no';
  }
  return {status:'verified',value,evidence,reason:'Complete evidence'};
}

export function sentence(r){
  if(r.subject!==PERSONAL)return render(r);
  const v=r.value;
  if(r.polarity==='negative')return r.relation==='city'?'You do not live in '+v+'.':'Your '+r.relation+' is not '+v+'.';
  const text={name:'Your name is '+v,city:'You live in '+v,hobby:'You like '+v,pet:'You have a '+v,
    instrument:'You play the '+v,friend:'You are friends with '+v,job:'You work as '+(/^[aeiou]/i.test(v)?'an ':'a ')+v};
  return text[r.relation]+'.';
}
function format(t,opts){
  const rows=t.status==='verified'?t.evidence.slice():[];
  if(opts.shuffle)rows.reverse();
  const prefix=rows.map(sentence).join(' ');
  const full=prefix?prefix+'\n'+t.question:t.question;
  t.wanted=encode(full).length-encode(t.question).length;
  t.overflow=t.wanted>t.reserve;
  t.cost=t.overflow?0:t.wanted;
  t.formatted=t.overflow?t.question:full;
  const input=prompt(t.formatted,t.history);
  if(input.omitted)throw Error('History exceeded controlled budget.');
  t.ids=input.tokens;
  t.prompt=t.history.map(([u,a])=>'User: '+u+'\nAssistant: '+a+'\n').join('')+'User: '+t.formatted+'\nAssistant:';
}

export async function prepare(input,mode,opt={}){
  if(mode==='A')return visibleTurn(input,mode,opt);
  if(!['B','C','D'].includes(mode)||opt.full)throw Error('Invalid comparison mode');
  // The previous reader supplies the common history and temporary event
  // interpretation. It receives only visible text. Cell access is added below.
  const t=await visibleTurn({question:input.question,history:input.history,seed:input.seed},'C',opt);
  const start=now(),s=stored(mode)?input.snapshot:null;
  const parsed=continuity(t.history,t.question,t.plan);
  const plan=parsed.plan;
  const isFact=plan.relations?.length&&plan.relations.every(durable);
  if(!t.question.includes('?')&&claims(spans(t.question).at(-1)||'').length){
    Object.assign(t,blocked('creative','Generated conversation'));
    t.plan={...t.plan,type:'creative',relations:[],anchor:'',expected:'conversation'};
    format(t,opt);
  }else if(isFact){
    Object.assign(t,resolve(parsed,mode,s,opt));
    t.plan={...t.plan,...plan};
    format(t,opt);
  }else if(mode==='B'&&t.status==='verified'){
    Object.assign(t,blocked('unavailable','Direct memory cannot infer temporary details.'));
    format(t,opt);
  }
  t.mode=mode;
  t.revision=s?.revision??null;
  t.state=s?hash(s):null;
  t.control={missing:!!opt.missing};
  t.fingerprint=fingerprint([t.state,t.ids,t.status,t.evidence]);
  t.ms+=now()-start;
  return t;
}
export async function finish(t,raw,liveSnapshot){
  if(!stored(t.mode)&&t.mode!=='C')return display(t,raw);
  if(stored(t.mode)){
    const s=liveSnapshot;
    let stale=!s||s.revision!==t.revision||hash(s)!==t.state;
    if(!stale&&t.evidence.some(r=>r.source==='cell')){
      const get=reader(s,t.control);
      stale=t.evidence.filter(r=>r.source==='cell').some(r=>{
        const now=get(r.subject,r.relation);
        return !now||r.id!==now.id||r.value!==now.value||r.revision!==now.revision||r.generation!==now.generation;
      });
    }
    if(stale)return display(t,raw,null);
  }
  // The shared verifier handles ordinary facts, refusals, events and errors
  // after the 6.2 revision and every cell dependency have been revalidated.
  const answer=await display({...t,mode:'C'},raw);
  answer.mode=t.mode;
  if(t.status==='verified'&&t.evidence.at(-1)?.subject===PERSONAL&&!t.plan.target&&['ok','empty'].includes(raw.status)){
    const exact=sentence(t.evidence.at(-1));
    const matches=raw.status==='ok'&&!raw.text.includes('?')&&[exact,t.value].some(s=>same(clean(s),clean(raw.text)));
    Object.assign(answer,{verified:true,checked:matches?raw.text:exact,origin:matches?'Verified writer':'Checked from evidence',
      failure:matches?'':'The draft is not an exact supported assertion.'});
  }
  return answer;
}
