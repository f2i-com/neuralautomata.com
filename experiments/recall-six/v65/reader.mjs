// Only user messages in this chat can supply temporary evidence.
// Assistant replies can condition the writer but never populate the graph.
import {prepare as visibleTurn,finish as display} from '../v61/chat.mjs';
import {parse,parserStatus} from './parser/runtime.mjs';
import {clauses,identify,learnedRequest} from './entities.mjs';
import {prompt,encode} from '../released.mjs';
import {interpret,render} from '../language.mjs';
import {fingerprint,key} from '../memory.mjs';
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
const spans=s=>clauses(s).map(row=>row.span);
// The reader scans a bounded suffix of displayed user turns. The
// actual writer input, including any retrieved evidence, stays at 160 IDs.
export const TURN_LIMIT=64;
const tidy=q=>clean(q)
  .replace(/^(?:do you happen to (?:know|remember|recall)|could you let me know|i was hoping you could (?:remind me|tell me)|any idea (?:about|as to)|remind me of|can you bring me up to speed on|have i (?:ever )?(?:told you|mentioned))[,: ]+/i,'')
  .replace(/^(?:can|could|would) you (?:please )?help me (?:remember|recall) /i,'')
  .replace(/^(?:just to check|hmm|wait|going back a bit|let me think|one more time)[, ]+/i,'')
  .replace(/^(?:(?:so|now|by the way|btw|remind me(?: again)?|okay|ok|hey|hi|hello|hang on|please|just checking|one more thing|after all that|by any chance|out of curiosity|quick question|sorry|earlier|just wondering|i forgot|i forget|if you remember|going back to our chat|thinking back|i was wondering|any idea|(?:can|could|would) you (?:please )?(?:tell me|remind me|recall|remember|repeat|say)|do you (?:still )?(?:recall|remember|know))[,: ]+\s*)+/i,'')
  .replace(/(?:,? (?:please|again|nowadays|these days|right now|at the moment|at present|if you remember|out of curiosity|by any chance))+$/i,'')
  .replace(/\bdid i (?:tell you|say|mention)(?: that)? (?!before that$)(.+)$/i,(_,tail)=>tail
    .replace(/^i was (?=based|living|into|keen on)/i,'I am ')
    .replace(/^i (?:lived|resided)\b/i,'I live')
    .replace(/^i (?:liked|enjoyed|loved)\b/i,'I enjoy'))
  .replace(/\b(?:said|told you|mentioned) (?:that )?(?=i )/i,'')
  .replace(/^(what|where|who)'s\b/i,'$1 is')
  .replace(/\bi'm\b/i,'I am')
  .replace(/\b(\p{L}+)'s (?=based\b|living\b|into\b)/iu,'$1 is ')
  .replace(/\bthey're\b/i,'they are')
  .replace(/^whereabouts\b/i,'where')
  .replace(/^(which|what) town\b/i,'$1 city')
  .replace(/^(?:of|about) (my|his|her|their) /i,'$1 ');

const roleFields=[
  ['name',/^(?:first |given |preferred |nick)?name$/i],
  ['city',/^(?:(?:current |home )?city|home(?: base)?|place of residence|base|location|town)$/i],
  ['job',/^(?:job|day job|job title|profession|occupation|line of work|career|trade|work)$/i],
  ['hobby',/^(?:favou?rite |main )?(?:hobby|pastime|interest|thing to do|way to relax)$/i],
  ['friend',/^(?:best |closest )?(?:friend|mate|pal)$/i],
  ['pet',/^(?:(?:type|kind) of )?(?:pet|animal)$/i],
  ['instrument',/^(?:musical )?instrument$/i]
];
// Each full match has one subject slot. Resolve it separately to keep
// pronoun ambiguity, speaker identity and named-person lookup identical.
const frames=[
  ['city',/^where (?:has|have) (.+?) settled$/i],
  ['city',/^(?:what|which) (?:city|town|place) (?:is|am|are) (.+?) (?:based out of|a resident of|a local in)$/i],
  ['city',/^(?:what|which) (?:city|town|place) (?:is|does) (?:home|home base) (?:to|for) (.+)$/i],
  ['city',/^what part of the world (?:does|do|is|am|are) (.+?) (?:live|reside|based|living) in$/i],
  ['name',/^(?:what (?:name )?(?:do|should|can) you call (me)|what name (?:do )?(i) (?:go by|use|give you)|what (i) (?:am|was) called|who (i) (?:am|was)|what (?:is|was) (my) (?:first )?name|what (my) name (?:is|was))$/i],
  ['city',/^where (?:(?:do|does|am|is|are) )?(.+?) (?:(?:am|is|are) )?(?:currently |still |now )?(?:live|lives|living|reside|resides|based|based out of|call home|calls home|settled)(?: now)?$/i],
  ['city',/^(?:what|which) (?:city|place) (?:(?:do|does|am|is|are) )?(.+?) (?:(?:am|is|are) )?(?:currently |still |now )?(?:in|lives? in|living in|resides? in|based in|calls? home|settled in)$/i],
  ['city',/^where (?:is )?(?:the )?home (?:for|to|of) (.+)$/i],
  ['city',/^in (?:which|what) (?:city|town) (?:do|does|is|am|are) (.+?) (?:live|reside|based|living)$/i],
  ['job',/^what (?:do|does) (.+?) (?:do for (?:work|a living|a job)|work as|do professionally|do for money)$/i],
  ['job',/^(?:what|which) (?:job|occupation|profession|career) (?:do|does) (.+?) (?:hold|have|do)$/i],
  ['job',/^(?:what|which) (?:line of work|field|profession) (?:is|am|are) (.+?) in$/i],
  ['job',/^how (?:do|does) (.+?) (?:earn|make) a living$/i],
  ['hobby',/^what (?:do|does) (.+?) (?:like|enjoy|love) (?:doing|to do) (?:for fun|in (?:my|their|his|her) (?:spare|free) time)$/i],
  ['hobby',/^what (?:(?:do|does|am|is|are) )?(.+?) (?:(?:am|is|are) )?(?:(?:really |most )?(?:likes?|loves?|enjoys?)(?: doing| to do| for fun| most)?|(?:do|does|get up to)(?: for fun| to relax| in (?:my|his|her|their) (?:free|spare) time)|into|keen on|fond of|passionate about)$/i],
  ['pet',/^what (?:do|does) (.+?) (?:keep|own|have) as a pet$/i],
  ['pet',/^(?:what|which) (?:sort of |kind of |type of )?(?:pet|animal) (?:has|have) (.+?) got$/i],
  ['pet',/^(?:what|which) (?:pet|animal) belongs to (.+)$/i],
  ['pet',/^(?:what|which) (?:(?:kind|type) of )?(?:animal|pet) (?:do|does) (.+?) (?:keep|have|own)$/i],
  ['instrument',/^(?:what|which) (?:(?:musical )?instrument )?(?:do|does|can) (.+?) play$/i],
  ['instrument',/^(?:what|which) (?:musical )?instrument (?:do|does) (.+?) practi[cs]e$/i],
  ['friend',/^who is a friend of (.+)$/i],
  ['friend',/^who (?:am|is|are) (.+?) (?:best )?friends with$/i]
];
function slot(q){
  const friendship=q.match(/^what is the name of (.+?)(?:'s)? (?:best )?friend$/i);
  if(friendship)return [friendship[1],'friend'];
  const own=q.match(/^(?:(?:what|which|who)(?: is)? )?(my|his|her|their|.+?'s) (.+?)(?: is)?$/i);
  if(own){
    const relation=roleFields.find(([,re])=>re.test(own[2]))?.[0];
    if(relation)return [own[1].replace(/'s$/i,''),relation];
  }
  for(const [relation,re] of frames){
    const m=q.match(re);
    if(m)return [m.slice(1).find(Boolean),relation];
  }
}
// A subject slot follows the grammatical frame. The same person guard is
// used in direct requests, follow-ups, profile introductions and review.
const namedSubject=personName;
function topicText(span){
  const q=clean(span);
  if(/[“"”«»]|^(?:if|maybe|suppose)\b/i.test(q))return;
  if(span.includes('?')&&!/^(?:can|could|shall) we /i.test(q))return;
  const m=q.match(/^(?:(?:can|could|shall) we (?:talk about|chat about|switch to)|let's (?:talk about|chat about|move on to|change the subject to)|(?:switch|change)(?: the topic)? to|i(?:'ve| have) (?:been (?:getting into|enjoying|trying|learning about)|started|taken up)|i (?:really )?(?:love|like|enjoy|got into|just discovered)|i(?:'m| am) (?:really |a big )?(?:into|getting into|interested in|fan of|fascinated by|curious about|keen on|fond of)) (.+?)(?: instead| lately| recently| for a bit)?$/i);
  if(!m||!/^[\p{L}'-]+(?: [\p{L}'-]+){0,4}$/u.test(m[1])||/\b(?:you|me|my|he|her|him|they|that|this|it|not|no)\b/i.test(m[1]))return;
  return m[1];
}
const recap=/^(?:what (?:was|is) (?:that |our |the )?(?:very )?(?:first |last |previous |original |earlier )?(?:topic|subject)(?: of conversation| we discussed)?|what (?:did (?:we|i)|were we|was i) (?:just |first |originally )?(?:talk|talking|chat|chatting|speak|speaking|discuss|discussing)(?: about)?(?: earlier| before| first| at the start| at the beginning| originally)?|what (?:did (?:we|i) (?:start|begin) (?:with|talking about)|did i bring up first))$/i;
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
// Fold diacritics only to suggest a question. Every lookup still requires
// exact NFC identity and an unambiguous scope, including links in a path.
const hint=s=>clean(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
function nameChoices(plan,visible,labels){
  if(!plan?.anchor||plan.anchor===PERSONAL||plan.type!=='fact'||!plan.relations?.length)return [];
  const names=new Map();
  for(const n of [...Array.from(visible.values(),v=>v.current?.subject),...labels]){
    if(n&&n!==PERSONAL)names.set(key(n,''),n);
  }
  const exact=names.has(key(plan.anchor,''));
  const prefix=Array.from(names.values()).filter(n=>same(n.split(' ')[0],plan.anchor));
  if(prefix.length>1)return prefix;
  if(exact)return [];
  return Array.from(names.values()).filter(n=>hint(n)===hint(plan.anchor)||
    (!plan.anchor.includes(' ')&&hint(n.split(' ')[0])===hint(plan.anchor)));
}
const nameQuestion=choices=>choices.length>3?'Which full name do you mean?':'Do you mean '+choices.join(' or ')+'?';
function continuity(history,question,fallback,offset,options,parser,labels){
  const messages=[...history.map(([s])=>s),question];
  const original=messages.map((s,i)=>clauses(s,i+offset));
  const frames=messages.map((s,i)=>{
    if(parser.mode!=='learned')return [];
    const start=now();
    const result=parse(s,i+offset);
    parser.ms+=now()-start;
    return result;
  });
  parser.frames=frames.at(-1);
  function source(turn,span){
    const row=original[turn-offset]?.findLast(r=>r.span===span);
    return row||{span,sourceTurn:turn};
  }
  const visible=new Map(),topics=[];
  const legacy=interpret(history,question).facts;
  let focus=[],prior=null;
  function remember(p,sourceTurn,span,negative=false){
    const id=key(p.subject,p.relation);
    if(!visible.has(id))visible.set(id,{current:null,rejected:[],old:[],disputes:[]});
    const group=visible.get(id);
    const row={id:'t'+sourceTurn+'/'+id,subject:p.subject,relation:p.relation,value:p.value,...source(sourceTurn,span),via:p.via,
      time:'current',source:'visible',polarity:negative?'negative':'positive'};
    Object.assign(row,identify(row,row));
    if(p.time==='past'){group.old.push({...row,time:'past'});return}
    if(negative){
      group.rejected.push(row);
      if(same(group.current?.value,row.value))group.current=null;
    }else if(p.reporter||group.current&&!p.correction&&!same(group.current.value,p.value))group.disputes.push(row);
    else{
      if(p.correction){
        if(group.current&&!same(group.current.value,p.value))group.old.push({...group.current,time:'past'});
        group.disputes=[];
      }
      group.current=row;
      group.rejected=group.rejected.filter(r=>!same(r.value,p.value));
    }
  }
  function query(text,semantic){
    let q=tidy(text),subjects=focus;
    const back=q.match(/^(?:back to|as for|about|returning to|going back to|speaking of|regarding|what about) (.+?)[,:]\s*(.+)$/i);
    if(back&&personName(back[1])){subjects=[personName(back[1])];q=tidy(back[2])}
    if(recap.test(q)||/^what (?:was my (?:first topic|earlier interest)|did i (?:just )?(?:bring up|mention)(?: before that)?)$/i.test(q))
      return {...fact('', 'topic'),first:/\b(?:first|original(?:ly)?|start|begin(?:ning)?)\b/i.test(q),
        previous:/\b(?:before that|earlier interest|previous topic)\b/i.test(q)};
    const referenceTo=relations=>subjects.length!==1?
      needs(subjects.length===2?'Do you mean '+subjects.join(' or ')+'?':'Who do you mean?',relations.at(-1)):
      fact(subjects[0],...relations);
    const neural=learnedRequest(semantic);
    function fromModel(){
      if(!neural)return;
      const inferred=neural.pronoun?referenceTo([neural.relation]):fact(neural.subject,neural.relation);
      return {...inferred,via:'learned'};
    }
    if(options.rulesOff)return fromModel();
    const frame=slot(q);
    if(frame){
      const [name,r]=frame;
      if(/^(?:me|i|my|mine)$/i.test(name))return fact(PERSONAL,r);
      if(r!=='name'){
        if(/^(?:he|she|they|her|his|their|him|them)$/i.test(name))return referenceTo([r]);
        if(/^my (?:best )?friend$/i.test(name))return fact(PERSONAL,'friend',r);
        const person=namedSubject(name);
        if(person)return fact(person,r);
      }
    }
    const follow=q.match(/^(?:and |what about |how about |and what about |and how about |same question for |and for |what of )(.+)$/i);
    if(follow&&prior&&prior.type==='fact'&&!prior.target&&prior.relations?.every(durable)){
      const value=follow[1];
      if(/^me$/i.test(value)&&prior.relations.length===1)return fact(PERSONAL,prior.relations[0]);
      if(/^(?:them|him|her)$/i.test(value))return referenceTo(prior.relations);
      const person=namedSubject(value);
      if(person&&prior.relations[0]!=='name'&&!/^(?:she|he|they|them|him|her|you|yourself|myself)$/i.test(value))
        return fact(person,...prior.relations);
    }
    const ref=reference(q);
    if(ref){
      return referenceTo(ref.relations);
    }
    if(prior?.type==='clarify'){
      const answer=q.replace(/^(?:i mean|i meant|i was asking about|it is|it's|yes,?|the one named)\s+/i,'').replace(/,? please$/i,'');
      const explicit=focus.find(x=>same(x,answer));
      if(explicit)return fact(explicit,...prior.relations);
    }
    return explicit(q)||fromModel();
  }
  const parts=spans(question),ask=parts.pop()||question;
  const turns=[...history.map(([u])=>spans(u)),parts];
  for(const [i,parts] of turns.entries()){
    const mentions=new Set(),direct=[];
    for(const span of parts){
      const line=clean(span);
      const topicValue=topicText(span.replace(/^(?:actually|correction|scratch that|update)[, :]+/i,''));
      if(topicValue)topics.push({subject:PERSONAL,relation:'topic',sourceTurn:offset+i,span,source:'visible',value:topicValue,
        id:'topic/'+(offset+i),time:'current',polarity:'positive'});
      const frame=frames[i].find(f=>f.text===span);
      let plan=query(span,frame);
      const matches=nameChoices(plan,visible,labels);
      if(matches.length){
        plan={...needs(nameQuestion(matches),plan.relations.at(-1)),relations:plan.relations};
        focus=matches;
      }
      if(plan){direct.push(plan);continue}
      if(span.includes('?'))continue;
      const topic=line.match(/^(?:now about|back to|let's talk about|switch to|let's go back to|as for) (.+)$/i);
      if(topic&&personName(topic[1])&&/^\p{Lu}/u.test(topic[1])){direct.push(fact(personName(topic[1])));continue}
      const denied=line.match(/^(.+?) (?:do not|does not|don't|doesn't|no longer|never) (live in|like|enjoy|play|own|have) (.+)$/i);
      const negative=!!denied;
      let source=negative?denied[1]+' '+denied[2]+' '+denied[3]:line;
      const candidates=mentions.size?[...mentions]:focus;
      if(/^(?:he|she|they) /i.test(source)&&candidates.length===1)source=source.replace(/^(?:he|she|they) /i,candidates[0]+' ');
      const facts=claims(source===line?span:source,options,source===line?frame:null);
      // Retain the old parser's past and negative evidence, but combine
      // all positive and corrected forms in their original message order.
      if(!options.rulesOff&&!facts.length)for(const r of legacy){
        if(r.sourceTurn===i&&r.span===span&&durable(r.relation)&&
          (r.time==='past'||r.polarity==='negative'))remember(r,offset+i,span,r.polarity==='negative');
      }
      for(const p of facts){
        if(!topicValue&&!negative&&!p.reporter&&p.subject===PERSONAL&&p.relation==='hobby'){
          topics.push({subject:PERSONAL,relation:'topic',sourceTurn:offset+i,span,source:'visible',value:p.value,
            id:'topic/'+(offset+i),time:'current',polarity:'positive'});
        }
        if(!p.reporter&&p.subject!==PERSONAL)mentions.add(p.relation==='friend'?p.value:p.subject);
        remember(p,offset+i,span,negative);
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
  const plan=query(ask,parser.frames.at(-1))||(options.rulesOff?
    {type:'clarify',relations:[],anchor:'',reason:'No confident learned request.'}:fallback);
  for(const topic of topics)Object.assign(topic,source(topic.sourceTurn,topic.span));
  return {plan,visible,topics};
}

function resolve({plan,visible,topics},mode,snapshot,opts){
  if(plan.expected==='topic'){
    if(mode==='B')return blocked('unavailable','Chat topics are temporary.');
    const row=plan.first?topics[0]:topics.at(plan.previous?-2:-1);
    if(!row)return blocked('unknown','Which topic did you have in mind?');
    return {status:'verified',value:row.value,evidence:[row],reason:'Earlier user message'};
  }
  if(plan.type==='clarify')return blocked('clarify',plan.reason);
  const steps=plan.relations;
  if(!steps?.length||steps.length>4||steps.slice(0,-1).some(r=>r!=='friend'))
    return blocked('clarify','Please ask about one person and a path of up to four facts.');
  if(mode==='B'&&(steps.length!==1||plan.time==='past'))return blocked('unavailable','Direct memory cannot follow links or infer temporary details.');
  const read=stored(mode)?reader(snapshot,opts):null;
  const matches=nameChoices(plan,visible,read&&!opts.missing?snapshot.grid.labels.map(row=>row[0]):[]);
  if(matches.length)return blocked('clarify',nameQuestion(matches));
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
  if(r.relation==='topic')return r.span;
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
  if(mode==='A')return {...await visibleTurn(input,mode,opt),readTurns:0};
  if(!['B','C','D'].includes(mode)||opt.full)throw Error('Invalid comparison mode');
  // The previous reader supplies the common history and temporary event
  // interpretation. It receives only visible text. Cell access is added below.
  const t=await visibleTurn({question:input.question,history:input.history,seed:input.seed},'C',opt);
  const start=now(),s=stored(mode)?input.snapshot:null;
  const turns=opt.historyOff?[]:input.history||[];
  const context=turns.slice(-TURN_LIMIT);
  t.readTurns=context.length;
  t.parser={mode:opt.parserOff?'disabled':parserStatus.available?'learned':'fallback',ms:0,frames:[],
    reason:opt.parserOff?'Parser disabled':parserStatus.reason};
  const labels=s&&!opt.missing?s.grid?.labels?.map(row=>row[0])||[]:[];
  const parsed=continuity(context,t.question,t.plan,turns.length-context.length,opt,t.parser,labels);
  const plan=parsed.plan;
  const isFact=plan.expected==='topic'||(opt.rulesOff&&plan.type==='clarify')||plan.relations?.length&&plan.relations.every(durable);
  const latest=spans(t.question).at(-1)||'';
  const social=topicText(latest)||/^i (?:often |usually )?listen to\b/i.test(latest)||
    /^i (?:have|had) (?:a |an )?(?:rough|hard|bad|tough|great|good|long) day\b/i.test(latest);
  if((!t.question.includes('?')&&claims(latest,opt,t.parser.frames.at(-1)).length)||social){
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
  t.parser.via=plan.via||(opt.rulesOff?'abstained':'grammar');
  for(const r of t.evidence){
    if(r.source!=='visible'||!r.span||r.start!=null)continue;
    // Older weekday and object proofs use an index relative to the excerpt.
    const source=t.history[r.sourceTurn]?.[0]??t.question;
    const at=source.indexOf(r.span);
    if(at>=0)Object.assign(r,{start:at,end:at+r.span.length});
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
  // after the 6.5 revision and every cell dependency have been revalidated.
  const answer=await display({...t,mode:'C'},raw);
  answer.mode=t.mode;
  if(t.status==='verified'&&t.evidence.at(-1)?.subject===PERSONAL&&!t.plan.target&&['ok','empty'].includes(raw.status)){
    const topic=t.plan.expected==='topic';
    const exact=topic?'You mentioned '+t.value+'.':sentence(t.evidence.at(-1));
    const valid=topic?[exact,t.value,'We were talking about '+t.value+'.']:[exact,t.value];
    const matches=raw.status==='ok'&&!raw.text.includes('?')&&valid.some(s=>same(clean(s),clean(raw.text)));
    Object.assign(answer,{verified:true,checked:matches?raw.text:exact,origin:matches?'Verified writer':'Checked from evidence',
      failure:matches?'':'The draft is not an exact supported assertion.'});
  }
  return answer;
}
