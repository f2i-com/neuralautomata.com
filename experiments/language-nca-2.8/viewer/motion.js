/* Bind a traveller to a destination or to a specific earlier move.
   A possessor of a noun is never itself the companion. */
(function(root){
'use strict';
const tag=root.Tagger21(root.MotionWeights,20);
const lc=t=>t.normalize('NFC').toLowerCase();
const classes={
 pro:'her him them me us you she he they it',poss:"his their my its our your ’s 's",
 kin:'brother sister father mother uncle aunt cousin parent parents son daughter friend neighbour neighbor family partner sibling owner husband wife dad mum grandmother grandfather',
 go:'moved move moves went goes go going relocated relocate relocates travelled traveled travel journeyed came come left departed arrived settled',
 take:'took takes take taking brought bring brings carried carries carry transported transport drove drive drives',
 taken:'taken carried transported driven',with:'with alongside beside',to:'to into for toward towards',from:'from',
 in:'in at',by:'by',join:'joined join joins accompanied accompany accompanies followed follows',
 stay:'stayed remained stays remains stay remain',and:'and',aux:'was were is has had did',
 not:"not never no didn’t didn’t didn't wasn’t wasn't",may:'might may could would if unless perhaps possibly planned hopes intends wanted',
 when:'when as during while'
};
const vocab=new Map(Object.entries(classes).flatMap(([k,v])=>v.split(' ').map(t=>[t,k])));
function tokens(sentence){
 const src=sentence.text,items=[];
 const matches=Array.from(src.matchAll(/(?:['’]s\b)|(?:[\p{L}\p{M}]+(?:[-’'][\p{L}\p{M}]+)*)/gu));
 for(const m of matches){
  let raw=m[0],word=lc(raw),suffix=/\p{L}['’]s$/u.test(raw)&&/^\p{Lu}/u.test(raw);
  if(suffix){raw=raw.slice(0,-2);word=lc(raw)}
  if(/^(?:along|together|also|too|just|on|the|same|trip|journey|as well|behind|instead|later|then|actually|even|still|only|finally|there|too|back|all|way)$/.test(word))continue;
  const k=vocab.get(word)||(/^\p{Lu}/u.test(raw)?'N':'extra');
  const start=sentence.span[0]+Array.from(src.slice(0,m.index)).length,end=start+Array.from(raw).length;
  const prev=items.at(-1);
  if(k==='N'&&prev?.k==='N'&&start===prev.span[1]+1){
   prev.word+=' '+raw;prev.span[1]=end;
  }else items.push({word:raw,k,span:[start,end]});
  if(suffix)items.push({word:m[0].slice(-2),k:'poss',span:[end,end+2]});
 }
 return items;
}
function infer(items){
 const z=tag(items.map(t=>t.k));
 return items.map((t,j)=>{
  const row=z[j],i=row.indexOf(Math.max(...row));
  return {...t,role:MotionWeights.roles[i],score:1/row.reduce((s,v)=>s+Math.exp(v-row[i]),0)};
 });
}
function bind(doc){
 const pets=doc.entities.filter(e=>e.type==='pet');
 if(!pets.length)return;
 doc.motion=[];
 for(const s of doc.sentences){
  const i=s.sentence;
  const items=tokens(s);
  const pet=pets.find(e=>items.some(t=>t.k==='N'&&lc(t.word)===lc(e.name)));
  if(!pet||!items.some(t=>['go','join','take','taken','stay'].includes(t.k)))continue;
  // A move verb in a subordinate clause of an ownership statement is out of scope.
  if(doc.facts.some(f=>f.source.sentence===i&&f.relation==='owns'))continue;
  const old=doc.facts.filter(f=>f.source.sentence===i&&f.subject===pet.id&&['lives_in','location','moved_with','follows'].includes(f.relation));
  const active=/\b(?:with|along|alongside|joined|accompanied|followed|took|taken|brought|carried|transported|drove|came|went|travelled|traveled)\b/iu.test(s.text);
  if(!active)continue;
  if(/\bfollowed\b/iu.test(s.text)&&!/\b(?:trip|travel|journey|move|relocation|to)\b/iu.test(s.text))continue;
  const record={sentence:i,roles:[],rejected:[],added:[]};doc.motion.push(record);
  function block(f,reason){
   if(f.status!=='asserted')return;
   f.status='unverified';f.reviewReason=reason;
   record.rejected.push(f.id);doc.rejected.push({id:f.id,reason,source:f.source});
   if(f.event){
    const m=doc.events.find(e=>e.id===f.event);
    if(m&&m.subject!==pet.id){
      m.facts=m.facts.filter(x=>x!==f.id);
      m.participants=m.participants.filter(x=>x!==pet.id);
    }
   }
  }
  const reject=why=>{record.decision=why;for(const f of old)block(f,why)};
  if(items.length>20){reject('role_window_exceeded');continue}
  const roles=infer(items);record.roles=roles;
  if(items.some(t=>['not','may'].includes(t.k))||/\b(?:neither|nor|nobody|no one|suppose|imagined|imagine|rumou?red|reported|says?|thinks?|said|suggested|planned|plans?|wants?|hoped|if|unless|without|denied|whether|wouldn['’]t)\b|[“”"?]/iu.test(s.text)){
   reject('unconfirmed_motion');continue;
  }
  const at=(role)=>roles.filter(t=>t.role===role&&t.score>=.65);
  const traveller=at('traveller');
  if(traveller.length!==1||lc(traveller[0].word)!==lc(pet.name)){
   // Other clauses get no new facts. Clear a spurious companion parse of a possessive.
   if(items.some(t=>t.k==='kin'||t.k==='poss'))reject('unresolved_traveller');
   else record.decision='original_reading';
   continue;
  }
  const actor=traveller[0];
  const add=(key,v,span,obj=null,event=null)=>{
   const fact={id:'f'+(doc.facts.length+1),documentId:doc.id,revision:doc.revision,subject:pet.id,subjectName:pet.name,
      value:v,relation:key,object:obj,status:'asserted',speaker:'narrator',negation:false,modality:'actual',
      source:{sentence:i,span:s.span},subjectSpan:actor.span,objectSpan:span,clauseSpan:s.span,wording:s.text,
      time:null,interval:{from:null,to:null},supersedes:null,method:'motion roles',event};
   doc.facts.push(fact);record.added.push(fact.id);
   return fact;
  };
  const dest=at('destination').filter(t=>t.k==='N'&&['to','in'].includes(roles[roles.indexOf(t)-1]?.k));
  const names=at('companion').filter(t=>['pro','N'].includes(t.k)&&!['kin','poss'].includes(roles[roles.indexOf(t)+1]?.k));
  const explicit=/\b(?:to|into|towards?|for|in|at)\s+\p{Lu}/u.test(s.text);
  const relative=items.some(t=>t.k==='kin'||t.k==='poss');
  const kin=items.findIndex(t=>t.k==='kin');
  function saveKin(){
   if(kin<1||!items.slice(0,kin).some(t=>t.k==='with'))return;
   const start=items.findLastIndex((t,j)=>j<kin&&t.k==='with')+1;
   if(start===0||kin-start>2||items.slice(start,kin).some(t=>!['N','poss','pro'].includes(t.k)))return;
   const span=[items[start].span[0],items[kin].span[1]];
   const wording=Array.from(doc.text).slice(...span).join('');
   // Retain the full mention as text only. A possessor is not a resolved participant.
   record.companionMention=wording;
   add('moved_with',wording,span);
  }
  const hasMove=items.some(t=>t.k==='go'&&/^(?:mov|relocat|settle)/.test(lc(t.word)));
  if(dest.length===1&&explicit){
   const place=dest[0];
   for(const f of old)if(f.relation==='moved_with'||f.relation==='follows'||lc(f.value)!==lc(place.word))block(f,'separate_destination');
   let loc=old.find(f=>['lives_in','location'].includes(f.relation)&&f.value===place.word&&f.status==='asserted');
   if(!loc)loc=add(hasMove?'lives_in':'location',place.word,place.span);
   // Do not use the owner’s previous destination for an explicitly separate trip.
   if(relative)saveKin();
   else if(names.length===1&&names[0].k==='N'){
    const partner=doc.entities.find(e=>lc(e.name)===lc(names[0].word));
    if(partner&&partner.id!==pet.id)add('moved_with',partner.name,names[0].span,partner.id);
   }
   record.decision='explicit_destination';record.destination=loc.id;
   continue;
  }
  if(explicit||dest.length){reject('unresolved_destination');continue}
  if(relative||names.length!==1){reject(relative?'possessive_is_not_a_companion':'unresolved_companion');if(relative)saveKin();continue}
  const mate=names[0];
  const movers=doc.events.filter(m=>m.subject!==pet.id&&m.source.sentence<i&&m.destination);
  const prev=movers.at(-1);
  const other=mate.k==='N'?doc.entities.find(e=>lc(e.name)===lc(mate.word)):doc.entities.find(e=>e.id===prev?.subject);
  const event=movers.filter(m=>m.subject===other?.id).at(-1);
  if(!event||!other||other.id===pet.id){reject('no_matching_move');continue}
  const marks=doc.facts.filter(f=>f.subject===other.id&&f.event===event.id&&f.relation==='lives_in'&&f.status==='asserted');
  if(marks.length!==1){reject('no_active_destination');continue}
  let edge=old.find(f=>f.relation==='moved_with'&&f.object===other.id&&f.status==='asserted'&&f.event===event.id);
  for(const f of old)if(f!==edge)block(f,'incompatible_move');
  if(!edge)edge=add('moved_with',other.name,mate.span,other.id,event.id);
  if(!event.participants.includes(pet.id))event.participants.push(pet.id);
  if(!event.facts.includes(edge.id))event.facts.push(edge.id);
  record.decision='linked_move';record.link=edge.id;record.destination=marks[0].id;
 }
 return doc;
}
root.Movement21={bind,tokens,infer,tag};
})(globalThis);
