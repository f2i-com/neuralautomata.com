/* Event interpretation for the 2.3 reader. Entity spans and question scope are explicit.
   A GRU predicts status from a delexicalised clause. No question reaches that head. */
(function(root){
'use strict';
const R=Reader20, norm=s=>s.toLowerCase().normalize('NFC'), words=s=>norm(s).replace(/[’']/g,"'").replace(/n’t|n't/g,' not').replace(/'s\b/g,' is').replace(/'ll\b/g,' will').match(/[\p{L}\p{M}\d-]+/gu)||[];
const place=new Set(['move','live','work','visit']);
const forms={help:'help helps helped helping assist assists assisted assisting aid aids aided aiding assistance hand support supported supports supporting',move:'move moves moved moving relocate relocated relocating relocates',visit:'visit visited visiting visits travel travelled traveled went',live:'live lives lived living reside resides resided residing based home',work:'work worked works working employed',trust:'trust trusts trusted trusting',follow:'follow follows followed following'};
const kinds=Object.fromEntries(Object.entries(forms).flatMap(([k,s])=>s.split(' ').map(w=>[w,k])));
const verb=/^(?:present|act|didact|doing)$/;
const relation={help:'helps',trust:'trusts',follow:'follows',move:'lives_in',live:'lives_in',work:'works_in',visit:'visited'};
const old=/\b(?:ago|formerly|previously|once|used to|back then|in the past|last year|years earlier|as a child|(?:19|20)\d\d)\b/i;
const nameskip=/^(?:but|and|or|later|last|at|now|after|before|once|recently|today|currently|formerly|meanwhile|earlier|then|since|still|previously|according|perhaps|if|years?|long|when|many|several|by|only|next|for|finally|eventually|actually|despite|during|until|back|as|it|the|a|an|on|at|in|from|that|this|these|there|what|who|where|which|whose|whom|has|what|did|does|how|why|to|with|is|was|will|do|of|would|could|can|yesterday|tomorrow|one|no|not|although|reportedly|apparently|he|she|they|them|his|her|him|their|instead|every|both|(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december)$/i;
const cache=new WeakMap();
function predict(tokens,weights=EventWeights){
 if(!cache.has(weights))cache.set(weights,Tagger21(weights,weights.limit));
 const logits=cache.get(weights)(tokens)[0], max=Math.max(...logits);
 return {status:weights.labels[logits.indexOf(max)],score:1/logits.reduce((s,v)=>s+Math.exp(v-max),0),logits};
}
function tokensFor(t,mentions){
 t=t.replace(/\b(plans?|planned|planning|intends?|intended|wants?|wanted) a (move|visit)\b/gi,'$1 to $2')
    .replace(/\bwould like to\b/gi,'wants to').replace(/\bsince (?:19|20)\d\d\b/gi,'')
    .replace(/\b(is|was) (?:moving|relocating) to\b/gi,'$1 going to move to');
 const w=words(t.replace(/\b(works?|worked|working|lives?|lived|living) at (?:a |an |the )?[^,.]+? in /gi,'$1 in ').replace(/\bnext (?:year|week|month)\b/gi,'x')), names=new Set(mentions.flatMap(m=>words(m.name)));
 const seq=w.map((s,i)=>{
  if(names.has(s)||/^(he|she|him|her|they|them)$/.test(s))return 'N';
  if(/^(19|20)\d\d$/.test(s))return 'year';
  if(/day$/.test(s)&&s!=='today'&&s!=='yesterday')return 'day';
  if(/^(help|aid|support|assistance|hand)$/.test(s)&&(/\b(gave|got|received|offers?|offered|lent|giving|provided)\b/i.test(t)&&!['to','not','actually'].includes(w[i-1])))return 'aid';
  if(kinds[s]&&!place.has(kinds[s]))return /ed$/.test(s)?'didact':/ing$/.test(s)?'doing':/s$/.test(s)?'present':'act';
  if(/^relocat/.test(s))return s.endsWith('ed')?'moved':'move';
  if(/^travel+ed$/.test(s))return 'went';
  return EventWeights.vocab.includes(s)?s:'x';
 });
 return ['cls',...seq.slice(0,EventWeights.limit-1)];
}
// Independent lexical status baseline, with identical mentions, evidence and question handling.
function ruleStatus(t){
 if(/\b(never|not|refused|declined|failed|no longer)\b|n't\b/i.test(t))return 'negated';
 if(/\b(said|says|reportedly|claimed|allegedly|heard)\b/i.test(t))return 'reported';
 if(/\b(if|unless|could|would|might|may|considering|perhaps)\b/i.test(t))return 'conditional';
 if(/\b(offered|offers?|volunteered|willing)\b/i.test(t))return 'offer';
 if(/\b(plans?|planned|planning|intends?|intended|wants?|wanted|hopes?|hoped|will|promised|going to)\b/i.test(t))return 'intention';
 if(old.test(t)||/\b(lived|worked|was based|resided)\b/i.test(t))return 'historical';
 if(/\b(lives|works|resides|helps|trusts|follows|is based|calls)\b/i.test(t))return 'current';
 return 'completed';
}
function findNames(text,offset,doc){
 const entities=new Map(doc.entities.filter(e=>e.name).map(e=>[norm(e.name),e.name]));
 const out=[];
 for(const m of text.matchAll(/\p{L}[\p{L}\p{M}’'-]*/gu)){
  const name=m[0].replace(/[’']s$/i,'');
  if(nameskip.test(name)||(!/^\p{Lu}/u.test(name)&&!entities.has(norm(name))))continue;
  const start=offset+[...text.slice(0,m.index)].length;
  if(out.length&&out.at(-1).span[1]===start-1&&text[m.index-1]===' '){
   const p=out.at(-1);p.name+=' '+name;p.span[1]=start+[...name].length;
  }else out.push({name:entities.get(norm(name))||name,span:[start,start+[...name].length]});
 }
 return out;
}
function parse(doc,c,previous,opt){
 let t=c.text.split(/\s+because\s+/i)[0];
 const w=words(t),key=w.find(s=>kinds[s]),kind=kinds[key];
 if(!kind||/\?\s*$/.test(c.text)||/\bmove[ds]? with\b/i.test(t))return;
 // Keep ordinary relationship edges and their argument verifier intact.
 if(kind==='move'&&/\b(?:took|brought|along|joined|accompanied|stayed|remained|behind|travelled with|came with|went with|go with|didn't go)\b/i.test(t))return;
 if(kind==='work'&&!/\b(?:worked|working|formerly|once|previously|used to|ago|was|until|will|would|planned|intended|hoped|might|not|never|employed|works)\b/i.test(t))return;
 if(['trust','follow'].includes(kind)&&!/\b(?:offer\w*|plan\w*|intend\w*|might|once|used to|ago|would|will)\b/i.test(t))return;
 const links=doc.facts.filter(f=>f.source.sentence===c.sentence&&f.objectSpan?.[0]>=c.span[0]&&f.objectSpan[1]<=c.span[1]);
 const f=links.find(f=>f.relation===relation[kind]||kind==='live'&&f.relation==='origin'||kind==='move'&&f.relation==='possible_move'||kind==='visit'&&f.relation==='wants_to_visit');
 const mentions=findNames(t,c.span[0],doc);
 let actor=mentions[0], target=mentions.at(-1);
 const pronoun=t.match(/\b(he|she|they)\b/i);
 const subjPronoun=pronoun&&(!actor||[...t.slice(0,pronoun.index)].length+c.span[0]<actor.span[0])&&
  !/\b(?:by|from)\s*$/i.test(t.slice(0,pronoun.index));
 if(subjPronoun&&previous){
  const a=c.span[0]+[...t.slice(0,pronoun.index)].length;
  actor={name:previous.actor.name,span:[a,a+pronoun[0].length]};
 }else if(mentions.length===1&&previous&&previous.sentence===c.sentence){
  actor=previous.actor;t=actor.name+' '+t;
 }
 const reverse=/\b(?:helped|assisted|supported|visited|aided|trusted|followed|offered help) by\s+\p{Lu}/u.test(t)||/\b(received|got|gets)\b.*\bfrom\b|\b(?:is|was) (?:where|home to)\b/i.test(t);
 if(reverse)[actor,target]=[target,actor];
 if(mentions.length===0&&previous?.sentence===c.sentence&&/\b(?:her|him|them)\b/i.test(t)&&!subjPronoun){
  actor=previous.actor;target=previous.target;t=actor.name+' '+t;
 }
 if(f&&(!actor||!target||actor===target||mentions.length>2||subjPronoun)){
  actor={name:f.subjectName,span:f.subjectSpan};target={name:f.value,span:f.objectSpan};
 }
 if(f&&f.subjectName&&f.value&&!reverse&&kind!=='help'&&mentions.length>=2&&kind!=='visit'){
  actor={name:f.subjectName,span:f.subjectSpan};target={name:f.value,span:f.objectSpan};
 }
 if(!actor||!target||actor===target||norm(actor.name)===norm(target.name))return;
 const tokens=tokensFor(t,[...mentions,actor,target]);
 if(!place.has(kind)&&!tokens.some(s=>verb.test(s)||s==='aid'))return;
 const pred=opt.rules?{status:ruleStatus(t),score:null}:predict(tokens,opt.weights);
 const predicted=pred.status;
 let status=pred.status, guard='';
 // A possibly quoted, qualified or truncated clause cannot be promoted on a score alone.
 const positive=['completed','current','historical'];
 const scope=[...mentions,actor,target].reduce((s,m)=>s.split(m.name).join(' N '),t);
 if(positive.includes(status)){
  if(/\b(?:never|not|no longer|denied|declined|refused|failed|without)\b|n['’]t\b/i.test(scope))guard='negated';
  else if(/\b(?:reportedly|allegedly|claimed|rumoured|says?|said|heard|thinks?|believed|according to)\b/i.test(scope))guard='reported';
  else if(/\b(?:might|could|if|unless|may|would|possibly|perhaps|supposed|considering|considered|offered?|plans?|planning|planned|intends?|intended|hopes?|hoped|wants?|wanted|will|promised|going to|volunteered)\b/i.test(scope)||w.length>=EventWeights.limit||pred.score!==null&&pred.score<.58)guard='conditional';
  else if(status!=='historical'&&old.test(t)&&!/\bsince (?:19|20)\d\d\b/i.test(t))guard='historical';
 }
 if(!opt.rules&&pred.score<.58&&['intention','offer'].includes(status))guard='conditional';
 if(/\b(?:is|was) (?:moving|relocating) to\b/i.test(t)&&positive.includes(status))guard='conditional';
 if(opt.raw)guard='';
 if(guard)status=guard;
 if(!opt.raw&&['live','work','move'].includes(kind)&&/\b(?:back (?:then|in)|decades? ago|in the \w+ties|long before|in those days)\b/i.test(t)&&positive.includes(status)){
  status=guard='historical';
 }
 const time=t.match(/\b(?:(?:in |until |since |back in |during )?(?:19|20)\d\d|(?:(?:\d+|one|two|three|four|five|ten|many|several|a) )?years? ago|last (?:year|week|\w+day)|formerly|previously|used to|once|today|yesterday|now|currently|recently|these days)\b/i)?.[0]||null;
 return {kind,actor,target,status,predicted,guard,score:pred.score,time,tokens,sentence:c.sentence,links,f};
}
function eligible(doc,f){
 const e=doc.timeline.find(e=>e.id===f.id);
 return (!e||e.eligible)&&f.status==='asserted'&&!f.supersededBy&&
  doc.verification.some(v=>v.id===f.id&&v.decision==='keep')&&Reading21.index(doc).includes(f);
}
function apply(doc,opt={}){
 if(doc.timeline)return doc;
 doc.timeline=[];
 let previous;
 const get=(m,type)=>{
  let e=R.findEntity(doc,m.name);
  if(!e){e={name:m.name,aliases:[],id:'e'+(doc.entities.length+1),span:m.span,type};doc.entities.push(e)}
  return e;
 };
 const positive=s=>['current','historical','completed'].includes(s);
 const touched=new Set();
 for(const c of doc.clauses){
  const p=parse(doc,c,previous,opt);
  if(!p)continue;
  previous=p;
  const {kind,actor,target,status,time,guard,score,tokens,predicted}=p;
  const sent=doc.sentences[c.sentence-1];
  const subject=get(actor,'person'),object=get(target,place.has(kind)?'place':'person');
  if(kind==='move'&&[subject.type,object.type].includes('pet'))continue;
  const historical=status==='historical',asserted=positive(status);
  let rel=relation[kind];
  if(historical)rel=({live:'past_home',work:'past_work',move:'past_move',visit:'visited'})[kind]||'past_'+kind;
  if(!asserted)rel=({offer:'offered_',intention:'intended_' }[status]||status+'_')+kind;
  if(status==='intention'&&kind==='visit')rel='wants_to_visit';
  if(status==='conditional'&&kind==='move'&&/\b(might|could|may|possibly)\b/i.test(c.text))rel='possible_move';
  const fact=p.f||{id:'f'+(1+doc.facts.length),documentId:doc.id,revision:doc.revision,source:{sentence:c.sentence,span:sent.span},clauseSpan:c.span,
   interval:{from:null,to:null},wording:sent.text,speaker:'narrator',method:'events23'};
  if(touched.has(fact.id))continue;
  const prior={...fact};
  // A span or polarity change must never leave a duplicate affirmative edge behind.
  for(const other of p.links){
   if(other===fact||touched.has(other.id))continue;
   if(other.relation===relation[kind]||kind==='move'&&!asserted&&['move_time','move_reason','origin','moved_with'].includes(other.relation)||
     kind==='move'&&historical&&['move_time','move_reason'].includes(other.relation)){
    other.status='blocked';
    const v=doc.verification.find(v=>v.id===other.id);if(v){v.decision='reject';v.reason='event_scope'}
   }
  }
  const possible=rel==='possible_move';
  Object.assign(fact,{subject:subject.id,subjectName:subject.name,subjectSpan:actor.span,object:object.id,objectSpan:target.span,
   value:object.name,relation:rel,status:asserted?'asserted':possible?'possible':'passage',modality:asserted?(historical?'historical':status==='completed'?'completed':'actual'):possible?'possible':status,
   time:time||fact.time||null,negation:status==='negated',supersededBy:null,supersedes:null});
  const valid=R.supported(doc,{...fact,status:'asserted',negation:false,modality:'actual'});
  if(!valid){
   if(prior.id&&p.f){Object.assign(fact,prior);if(!asserted||historical)fact.status='blocked'}
   continue;
  }
  if(!p.f)doc.facts.push(fact);
  touched.add(fact.id);
  const check=doc.verification.find(v=>v.id===fact.id)||{id:fact.id};
  if(!doc.verification.includes(check))doc.verification.push(check);
  if(check.decision)check.beforeStatus={decision:check.decision,predicted:check.predicted,score:check.score};
  Object.assign(check,{decision:asserted?'keep':'reject',score,predicted:rel,reason:'event_'+status});
  const e={id:fact.id,kind,subject:subject.name,relation:rel,value:object.name,source:fact.source,status,time,
   predicted,score,guard,tokens,eligible:asserted,reason:guard?'A scope check changed the initial classification from '+predicted+' to '+guard+'.':
   asserted?'This clause supplies evidence for the recorded event and time.':'An unconfirmed event stays in this passage. It cannot establish a completed action.'};
  doc.timeline.push(e);
  if(kind==='move'&&(!asserted||historical))doc.events=doc.events.filter(v=>!v.facts.includes(fact.id));
 }
 // Replay present-day supersession only for supported moves and explicit corrections.
 const active=new Map();
 const chronological=[...doc.timeline];
 // Within a paired relative-day group, yesterday precedes today, without assigning a calendar date.
 for(const subject of new Set(chronological.map(e=>e.subject))){
  const positions=chronological.flatMap((e,i)=>e.subject===subject&&e.kind==='move'&&e.status==='completed'&&/^(today|yesterday)$/i.test(e.time)?[i]:[]);
  const ordered=positions.map(i=>chronological[i]).sort((a,b)=>Number(a.time.toLowerCase()==='today')-Number(b.time.toLowerCase()==='today'));
  positions.forEach((p,i)=>chronological[p]=ordered[i]);
 }
 for(const e of chronological){
  const f=doc.facts.find(f=>f.id===e.id);
  if(!e.eligible||!['lives_in','works_in'].includes(f.relation))continue;
  const key=f.subject+':'+f.relation;
  const prev=active.get(key)||[];
  if(e.kind==='move'||/\b(now|currently|correction|actually|instead|these days)\b/i.test(f.wording)){
   for(const other of prev)if(other.value!==f.value){
    other.status='superseded';other.supersededBy=f.id;f.supersedes=other.id;
    doc.timeline.find(v=>v.id===other.id).eligible=false;
   }
   active.set(key,[f]);
  }else active.set(key,[...prev,f]);
 }
 return doc;
}
function query(doc,state,q){
 if(/\b(?:owner|pet|after the move|colour|color|why|when|whereabouts|person|cat|dog|how|whose)\b/i.test(q))return;
 const t=words(q).join(' '),w=t.split(' '), k=w.find(s=>kinds[s]), kind=kinds[k];
 if(!kind||/\b(why|when|how|whose|whether|person|one who|someone|whoever|from where|from which|from$|not|never|didn|who else|before moving)\b/.test(t))return;
 const mentions=R.entitiesIn(doc,q);
 if(!mentions.length)mentions.push(...findNames(q,0,doc));
 if(mentions.length!==1||!w.some(t=>['where','who','whom','what','which'].includes(t)))return;
 const x=mentions[0].name, isPlace=place.has(kind);
 const cue=words(q.split(x).join(' @ ')).join(' ');
 const hasOffer=/\b(offers?|offered|offering|volunteered|volunteers|volunteer|willing|proposed)\b/.test(cue);
 const plans=/\b(would like to|plans?|planning|planned|intend(?:ed|s|ing)?|intention|wants?|wanted|hopes?|hoped|promised?|aims?|aimed|going to|meant|expected|decide[ds]?|will|wishes|wished)\b/.test(cue);
 const hist=old.test(t)||/\b(earlier|before|originally|formerly|previous|previously|past|back then|used? to)\b/.test(t);
 const passive=/\bby\b/.test(t);
 const isQuestionPast=/\b(did|was|were|actually|really|completed|eventually|finally|in fact|ended up)\b/.test(t)||/(ed|went)$/.test(k);
 const pastState=(kind==='live'||kind==='work')&&!/\b(now|currently|today)\b/.test(t)&&(hist||isQuestionPast);
 const possible=/\b(might|could|possibly|may)\b/.test(t);
 const desired=hasOffer?'offer':plans?'intention':possible?'conditional':pastState||hist?'historical':
  ['move','visit'].includes(kind)||!isPlace&&isQuestionPast?'completed':'current';
 if(w.filter(s=>kinds[s]&&kinds[s]!==kind).length)return;
 let inverse=isPlace?/^(who|whom|which person)\b/.test(t):
  !passive&&!/^(?:whom|who|which)\s+(?:did|does|do|will|would|has|had|might|could|is)\b/.test(t);
 if(!isPlace&&/\b(?:received?|got|get|gets)\b.*\bfrom\b/.test(t))inverse=!inverse;
 if(!isPlace&&/\b(?:was|is|were) (?:actually |really )?(?:helped|assisted|supported|followed|trusted)\b/.test(t))inverse=!passive;
 if(!isPlace&&/\b(?:was|is) .+ (?:helped|assisted|supported|trusted|followed) by$/.test(t))inverse=true;
 if(!isPlace&&/\b(?:did|does|do)\b/.test(t)&&w.indexOf(k)<w.indexOf(words(x)[0]))inverse=true;
 const existing=doc.timeline.filter(e=>e.kind===kind||kind==='live'&&e.kind==='move'&&e.status==='completed');
 if(kind==='visit'&&/\b(?:want|wants|would like|like)\b/.test(t)&&!hasOffer&&!hist&&existing.every(e=>e.status!=='offer')&&existing.some(e=>e.status==='intention'))return;
 if(!hasOffer&&!plans&&!possible&&!hist&&kind==='live'&&desired==='current'&&
     existing.every(e=>['current','completed'].includes(e.status)))return;
 if(kind==='work'&&desired==='current'&&existing.every(e=>e.status==='current'))return;
 if(kind==='help'&&/\b(?:is|are|does|helps)\b/.test(t)&&!plans&&!hasOffer&&!hist&&!possible&&
    existing.every(e=>['current','completed'].includes(e.status)))return;
 if(!existing.length&&!hasOffer&&!plans&&!possible)return;
 if(kind==='live'&&pastState&&!existing.some(e=>e.kind==='live'&&e.status==='historical')&&doc.facts.some(f=>f.relation==='origin'&&f.status==='asserted'))return;
 if(!isPlace&&['current','completed'].includes(desired)&&kind!=='help'&&!existing.some(e=>!['current','completed'].includes(e.status)))return;
 if(kind==='live'&&desired==='current'&&existing.every(e=>e.kind==='move')&&doc.events.length&&!existing.some(e=>e.status!=='completed'))return;
 const year=t.match(/\b(?:19|20)\d\d\b/)?.[0];
 if(kind==='visit'){
  inverse=/^(?:who|whom)\b/.test(t)&&!/\b(?:did|does|do|will|would|could)\b/.test(t);
  if(passive)inverse=/\bby\s*$/.test(t);
 }
 if(kind==='help'&&!passive&&/^who (has|had|is|will|would|could)\b/.test(t))inverse=t.indexOf(norm(x))>t.indexOf(k);
 return {kind,x,inverse,desired,year,existing};
}
function answer(doc,state,q,model,n,opt={}){
 if(state.answerEntity&&/\b(?:he|she|they)\b/i.test(q)&&!R.entitiesIn(doc,q).length)return Reading21.answer(doc,state,q,model,n,opt);
 const focus=R.findEntity(doc,state.topic);
 const resolved=focus&&focus.type!=='place'&&!R.entitiesIn(doc,q).length&&/\b(?:he|she|they)\b/i.test(q)?
    q.replace(/\b(?:he|she|they)\b/i,()=>focus.name):q;
 const route=query(doc,state,resolved);
 if(!route)return Reading21.answer(doc,state,q,model,n,opt);
 const {kind,x,inverse,desired,year,existing}=route;
 const selected=existing.filter(e=>{
  if(norm(inverse?e.value:e.subject)!==norm(x))return false;
  if(year&&!e.time?.includes(year))return false;
  if(/\bpromise[ds]?\b/i.test(q)&&!e.tokens.includes('promised'))return false;
  if(desired==='historical'&&kind==='live'&&!year&&e.status==='current'&&!e.eligible)return true;
  if(desired==='current')return e.eligible&&(e.status==='current'||e.kind==='move'&&e.status==='completed'||!place.has(kind)&&e.status==='completed');
  if(desired==='completed')return e.status==='completed'||e.status==='historical'&&!/\bused to\b/i.test(e.time||'');
  return e.status===desired&&(desired!=='conditional'||e.relation==='possible_move');
 });
 // Simple present trust facts live in the graph. A possible trust event cannot
 // override them. Keep the timeline in charge of dated and nonconditional records.
 if(kind==='trust' && desired==='current' && !year && selected.length===0){
  const participant=norm(x);
  const controls=existing.some(e=>e.status!=='conditional' && norm(inverse?e.value:e.subject)===participant);
  if(!controls)return Reading21.answer(doc,state,q,model,n,opt);
 }
 const values=[...new Set(selected.map(e=>inverse?e.subject:e.value))];
 const unique=values.map(v=>selected.find(e=>(inverse?e.subject:e.value)===v));
 const conflict=values.length>1&&!inverse&&['live','work','move'].includes(kind);
 const found=!!values.length&&!conflict, event=found?unique[0]:null;
 const path=found?unique.map(e=>({id:e.id,subject:e.subject,relation:e.relation,value:e.value,inverse,source:e.source})):[];
 const evidence=path.map(p=>p.id);
 for(const hop of path){
  const f=doc.facts.find(f=>f.id===hop.id);
  if(!/^(?:she|he|they)$/i.test([...doc.text].slice(...f.subjectSpan).join('')))continue;
  const proof=doc.facts.find(g=>g.source.sentence<f.source.sentence&&g.subject===f.subject&&
    norm([...doc.text].slice(...g.subjectSpan).join(''))===norm(f.subjectName));
  if(proof&&!evidence.includes(proof.id))evidence.push(proof.id);
 }
 const quote=Array.from(new Set(evidence.map(id=>doc.facts.find(f=>f.id===id).source.sentence))).sort((a,b)=>a-b).map(n=>doc.sentences[n-1].text).join(' ');
 const value=found?values.join(', '):'';
 const relationName=event?.relation||relation[kind];
 const verb={live:'live in',work:'work in',move:'move to',visit:'visit',help:'help',trust:'trust',follow:'follow'}[kind];
 const past={live:'lived in',work:'worked in',move:'moved to',visit:'visited',help:'helped',trust:'trusted',follow:'followed'}[kind];
 const present={live:'lives in',work:'works in',help:'helps',trust:'trusts',follow:'follows'}[kind];
 const template=found?unique.map(e=>{
  const phrase=e.status==='offer'?'offered to '+verb:e.status==='intention'?'intended to '+verb:e.status==='conditional'?'might '+verb:
   e.status==='current'?present||verb:past;
  if(desired==='historical'&&e.status==='current')return e.subject+' previously lived in '+e.value+'.';
  if(e.kind!==kind)return e.subject+' moved to '+e.value+'.';
  return e.subject+' '+phrase+' '+e.value+(e.status==='historical'&&e.time&&/^(?:in |last |until |back in |during |(?:(?:\d+|one|two|three|four|five|ten|many|several|a) )?years? ago)/i.test(e.time)?' '+e.time.toLowerCase():'')+'.';
 }).join(' '):conflict?'The passage gives more than one place. Which event do you mean?':
  'I can’t establish that from the passage.';
 const text=opt.mode==='quote'&&found?quote:template;
 const subjectId=R.findEntity(doc,x)?.id||null,answerEntity=values.length===1&&(!place.has(kind)||inverse)?R.findEntity(doc,value)?.id||null:null;
 for(const k of Object.keys(state))delete state[k];
 Object.assign(state,{key:doc.key,topic:subjectId,answerEntity,set:found&&(!place.has(kind)||inverse)?values:[],provenance:evidence,relation:relationName,lastQuestion:q});
 if(found&&place.has(kind)&&!inverse){state.place=value;state.placeEvidence=evidence}
 return {documentId:doc.id,revision:doc.revision,action:found?'ANSWER':conflict?'CLARIFY':'UNKNOWN',
  reason:found?'matched_event':conflict?'conflicting_evidence':'no_matching_event',value,values:found?values:[],event,
  subject:x,subjectId,inverse,time:event?.time||desired,relation:relationName,answerEntity,
  candidates:conflict?values:[],evidence,path,paths:path.map(p=>[p]),template,quote,text,raw:template,validated:text,
  route:{kind,desired,inverse,year,start:x},confidence:{reference:subjectId?1:0,relation:event?.score??0,evidence:found?1:0},
  neural:{decision:'Status score is conditional on the extracted event and roles.',evidence:[]},preserved:[]};
}
root.Events23={apply,answer,predict,eligible,query,tokensFor};
})(globalThis);
