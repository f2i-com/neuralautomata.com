/* A candidate pair is an ordered pair of spans. Its label comes from the clause, never a name lookup. */
(function(root){
'use strict';
const lex={
 is:'is was are were gets been',aux:'did has had have does do',
 by:'by',to:'to into',of:'of',with:'with alongside',from:'from',in:'in at',and:'and',nor:'nor',not:"not never no didn't doesn't wasn’t wasn\'t isn’t isn't didn’t doesn’t without",
 neither:'neither',if:'if unless assuming imagine suppose',said:'said says told claims claimed thinks believes reported told denied',
 might:'maybe might may could would possibly should will planned perhaps',
 who:'who whom that',one:'one person individual',kin:'brother sister uncle parent parents mother father mum mom dad cousin husband wife son daughter',
 friend:'friend colleague',home:'lives live resides reside resides living residence home based settled residing',
 work:'works work workplace job office employed working commutes',visit:'visited visit visiting toured tour trips',
 wish:'plans intends wants hopes dreams wishes hoping planning keen eager',
 move:'moved move relocated relocates went travelled traveled came accompanied joined',stay:'stayed remains remained located stays',
 carry:'took brought carry carried taking takes taken drove driven transported brings',
 trust:'trust trusts trusted confidence faith',rely:'relies rely depends depend counts count confides confide',
 help:'help helps helped assisted assists aids aid aided assistance hand',support:'supports supports supported support',
 follow:'follows followed follow',know:'knows know known',own:'owns own owned belongs belong',
 owner:'owner',follower:'follower',helper:'helper assistant',receive:'receives receive gets enjoys received has',give:'gives give offers offered lends'
};
const dict=new Map(Object.entries(lex).flatMap(([key,group])=>group.split(' ').map(v=>[v,key])));
const trig=new Set(['trust','rely','help','support','follow','know','own','owner','follower','helper','home','work','visit','stay']);
const verbs=new Set(['trusts','helps','follows','knows','owns']);
const normal=s=>s.toLowerCase().normalize('NFC');
const code=s=>Array.from(s).length;
function tokenize(c){
 const items=[];
 const add=(k,word,start)=>items.push({k,word,span:[start,start+code(word)]});
 for(const m of c.text.matchAll(/[\p{L}\p{M}\d]+(?:[-'’][\p{L}\p{M}\d]+)*/gu)){
  let word=m[0],lower=normal(word);
  const start=c.span[0]+code(c.text.slice(0,m.index));
  const pos=/['’]s$/u.test(lower)&&/^\p{Lu}/u.test(word);
  if(pos){word=word.slice(0,-2);lower=normal(word)}
  if(/^(?:the|an?|that|their|his|her|its|just|also|indeed|still|even|now|actually|really|currently|where|there|right|only|very|then|again|afterwards|along|together|both|instead|please|last|today|yesterday|before|later|quite|for|behind|whom|again|so|nowadays|this|city|town|does|he|she|it|they|him|them|we|you)$/u.test(lower))continue;
  let k=(word==='Will'&&items.length===0?'N':dict.get(lower))||(/^\p{Lu}/u.test(word)?'N':'other');
  if(k==='N'&&items.at(-1)?.k==='N'&&start===items.at(-1).span[1]+1){
   items.at(-1).word+=' '+word;items.at(-1).span[1]+=code(word)+1;
  }else add(k,word,start);
  if(pos)add('pos',m[0].slice(-2),start+code(word));
 }
 return items;
}
function create(weights){
 const logits=root.Tagger21(weights,20);
 const infer=tokens=>{
  const row=logits(tokens)[0],m=Math.max(...row),sum=row.reduce((a,b)=>a+Math.exp(b-m),0);
  const probs=Object.fromEntries(weights.labels.map((label,i)=>[label,Math.exp(row[i]-m)/sum]));
  return {relation:weights.labels[row.indexOf(m)],score:1/sum,probs};
 };
 function pairs(c){
  const items=tokenize(c),names=items.filter(t=>t.k==='N');
  if(names.length<2||names.length>4||items.length>19)return [];
  const out=[];
  for(const s of names)for(const o of names){
   if(s===o||normal(s.word)===normal(o.word))continue;
   const tokens=['cls',...items.map(t=>t===s?'S':t===o?'O':t.k)];
   out.push({s,o,tokens,...infer(tokens)});
  }
  return out;
 }
 function apply(doc,options={}){
  const R=root.Reader20;
  doc.verification=[];
  let checks=new Map();
  const reject=(f,reason)=>{
   if(f.status!=='asserted')return;
   f.status='unverified';f.reviewReason=reason;
   doc.rejected.push({id:f.id,source:f.source,reason});
   for(const e of doc.events)if(e.facts.includes(f.id)){
    e.facts=e.facts.filter(id=>id!==f.id);
    if(f.relation==='moved_with')e.participants=e.participants.filter(id=>id!==f.subject);
   }
  };
  function entity(t,role){
   let e=R.findEntity(doc,t.word);
   if(!e){e={id:'e'+(doc.entities.length+1),name:t.word,span:t.span,type:'person',aliases:[]};doc.entities.push(e)}
   if(!doc.mentions.some(m=>m.entity===e.id&&String(m.span)===String(t.span)))
    doc.mentions.push({entity:e.id,span:t.span,text:t.word,pronoun:false,candidates:[],role});
   return e;
  }
  for(const c of doc.clauses){
   const sent=doc.sentences[c.sentence-1],items=tokenize(c);
   const relevant=doc.facts.filter(f=>f.source.sentence===c.sentence&&f.objectSpan[0]>=c.span[0]&&f.objectSpan[1]<=c.span[1]);
   const denied=/\b(?:neither|nor|nobody|no one|without|denied|denies|did not bring|did not take)\b/iu.test(c.text);
   if(denied)for(const f of relevant){
    const exclusion=c.text.search(/\bwithout\b/iu);
    const mainEvent=exclusion>0&&!!f.event&&f.relation!=='moved_with'&&
       f.objectSpan[1]<=c.span[0]+code(c.text.slice(0,exclusion))&&
       !/\b(?:neither|nor|nobody|no one|denies|denied)\b/iu.test(c.text);
    if(!mainEvent)reject(f,'scope_denial');
   }
   if(options.noVerifier)continue;
   const tokens=new Set(items.map(t=>t.k));
   const motion=tokens.has('carry')||tokens.has('move');
   if(!motion&&!items.some(t=>trig.has(t.k)))continue;
   const proposals=pairs(c);
   const uncertain=items.some(t=>['neither','nor','not','if','said','might'].includes(t.k))||
     /[“”«»"?]|\b(?:rumou?r|supposed|probably|perhaps|deny|unlikely|pretends?|thinks?|maybe|considering|either|or|no longer)\b/iu.test(sent.text);
   for(const p of proposals){
    const match=relevant.find(f=>String(f.subjectSpan)===String(p.s.span)&&String(f.objectSpan)===String(p.o.span));
    if(match){
     checks.set(match.id,{score:p.probs[match.relation]??null,predicted:p.relation,reason:'marked_spans'});
     if(match.status==='asserted'&&verbs.has(match.relation)&&p.relation==='none'&&p.score>.995&&
         (uncertain||tokens.has('kin')||tokens.has('pos')||p.tokens.includes('N')&&!tokens.has('and')))reject(match,'role_or_scope_mismatch');
     continue;
    }
    // Do not overwrite event, historical, contrary, corrected, quoted or coordinated claims.
    if(motion||uncertain||denied||p.relation==='none'||p.score<.94||p.tokens.includes('N')||tokens.has('kin'))continue;
    if(relevant.length||tokens.has('friend')||/\b(?:former|previous|used to|was once|no longer|else|previously|once|proposed|might|before|planned|rumoured)\b/iu.test(c.text))continue;
    if(items.some(t=>t.k==='other'&&!/^(?:puts?|places?|on|hand|has|a|home|the|earns?|held|among|deep|much|great|absolute|complete|gets?|helps?|source|recipient|lending|new|main|always|regularly|often|permanent|helping|lives?|primary|firm|fully|completely|usually|normally|faith|relied|genuinely|strongly|local|particular|only|aid|direct|current|frequently)$/iu.test(t.word)))continue;
    const rel=p.relation;
    const signals={trusts:['trust','rely'],follows:['follow','follower'],helps:['help','helper','support'],knows:['know'],owns:['own','owner'],
     lives_in:['home'],works_in:['work'],visited:['visit'],wants_to_visit:['wish'],location:['stay']};
    if(!signals[rel]?.some(k=>tokens.has(k))||rel==='visited'&&tokens.has('wish')||rel==='wants_to_visit'&&!tokens.has('visit'))continue;
    if(proposals.some(q=>q!==p&&q.relation!=='none'&&q.score>.6))continue;
    const e=entity(p.s,'subject'),o=verbs.has(rel)?entity(p.o,'object'):null;
    const f={id:'f'+(doc.facts.length+1),documentId:doc.id,revision:doc.revision,subject:e.id,subjectName:e.name,object:o?.id||null,
      value:p.o.word,relation:rel,source:{sentence:c.sentence,span:sent.span},subjectSpan:p.s.span,objectSpan:p.o.span,clauseSpan:c.span,
      status:'asserted',speaker:'narrator',time:null,interval:{from:null,to:null},negation:false,modality:rel==='visited'?'past':rel==='wants_to_visit'?'intended':'actual',
      supersedes:null,method:'argument model',wording:sent.text};
    if(!R.supported(doc,f))continue;
    if(rel==='lives_in'){
     const later=doc.facts.find(g=>g.subject===e.id&&g.relation===rel&&g.status==='asserted'&&g.source.sentence>c.sentence&&(g.event||/\b(?:correction|instead|actually|currently|now)\b/iu.test(g.wording)));
     if(later){f.status='superseded';f.supersededBy=later.id;later.supersedes=f.id;f.interval.to=later.time||'subsequent correction'}
    }
    doc.facts.push(f);
    checks.set(f.id,{score:p.score,predicted:rel,reason:'learned_pair'});
   }
  }
  for(const f of doc.facts){
   const check=checks.get(f.id);
   const decision=R.supported(doc,f)?'keep':'reject';
   doc.verification.push({id:f.id,decision,score:check?.score??null,predicted:check?.predicted??null,
    reason:decision==='reject'?f.reviewReason||f.status:check?.reason||'parser_and_span_checks'});
  }
  return doc;
 }
 return {apply,pairs,infer,logits};
}
root.Semantic22={create,tokenize,...create(root.MeaningWeights)};
})(globalThis);
