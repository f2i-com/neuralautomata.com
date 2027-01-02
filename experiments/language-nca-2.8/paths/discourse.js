/* Speech reports, listening and private commitments. Every answer cites this revision. */
(function(root){
'use strict';
const uniq=xs=>[...new Set(xs)],lower=s=>(s||'').normalize('NFC').toLowerCase();
const eq=(a,b)=>lower(a)===lower(b),has=(xs,n)=>xs.some(x=>eq(x,n));
const names=ts=>ts.filter(t=>t.name).map(t=>t.raw),words=ts=>ts.map(t=>t.w).join(' ');
const list=xs=>xs.length>1?xs.slice(0,-1).join(', ')+' and '+xs.at(-1):xs[0]||'';
const aid=/^(?:help|helped|helps|helping|assisted|assist|assists|aided|aid|aids|supported|support|gave|lent)$/;
const utter=/^(?:said|says?|saying|spoke|speak|speaks|spoken|claimed?|claims|proclaimed|declared|declares|announced|announces|observed|reported|report|reports|stated|states|mentioned|mentions|added|replied|replies|explained|wrote|writes|insisted|whispered|whispers|shouted|answered|maintained|recounted|remarked|argued|according|agreed|repeated|confirmed|asserted|alleged|suggested|noted|testified|recalled|responded|commented|chimed|broke|began|opened|interjected|insists|contended|passed|relayed|confided|shared|talked|announcing|reporting|witnessed|described|told|tell|tells|telling|informed|informs|assured|notified|briefed|reminded|warned|advised)$/;
const tell=/^(?:told|tells?|telling|informed|informs|assured|notified|briefed|reminded|warned|advised)$/;
const hear=/^(?:heard|overheard|hears?|overhears?|learned|learnt|listened)$/;
const stance=/^(?:believ(?:es?|ing|ed)|accept(?:s|ed)?|convinced|agrees|agreed|thinks?|thought|sure|certain|confident|persuaded|doubts?|doubted|doubtful|unsure|uncertain|skeptical|sceptical|unconvinced|questions?|questioned|suspects|dubious|reject(?:s|ed)?|disbelieves|refutes|denies|denied|dismissed|dismisses|retracted|recanted|withdrew|undecided|withholds|suspended|reservations|changed|disagrees|disagreed|disputes|disputed)$/;
const cue=t=>utter.test(t.w)||hear.test(t.w)||stance.test(t.w);
const principal=/^(?:believe|doubt|reject|suspend)$/;
function tokens(text,offset=0){
 return Attribution24.tokenize(text,offset).map(t=>({...t,name:t.name&&!cue(t)&&!aid.test(t.w)&&
  !/^(?:fact|reality|true|second|third|fourth|fifth|sixth|afterward|afterwards|previously|subsequently|initially|later|new|another|final|finally|still|again|earliest|latest|most|directly|speaker|listener|speaking|now|subsequently|originally|conversation|earlier|separately|personally|next|unlike|both|everyone|nevertheless|only|story|rumour|news|meanwhile|yet|so|ever|as|just|no|really|indeed|privately|despite|there|here|nobody|narrator|apparently|imagine|suppose|rumor|message|turn|during|talk|also|however|event|firstly|secondly|lastly|independently|in|confirm|is|did|has|name|give|tell)$/i.test(t.w)}));
}
function predict(text,model=SpeechWeights){
 const w=model.weights,x=Scope24.features(text,model.width),ix=[];
 x.forEach((v,i)=>{if(v)ix.push(i)});
 const h=Array.from(w['0.bias'],(v,j)=>{
  for(const i of ix)v+=x[i]*w['0.weight'][j*x.length+i];
  return Math.tanh(v);
 });
 const logits=Array.from(w['2.bias'],(v,j)=>{
  for(let i=0;i<h.length;i++)v+=h[i]*w['2.weight'][j*h.length+i];return v;
 });
 const m=Math.max(...logits);
 return {input:text,label:model.labels[logits.indexOf(m)],score:1/logits.reduce((s,v)=>s+Math.exp(v-m),0),logits};
}
function lexical(w,s){
 if(/\b(no longer believes?|stopped believing|changed .+ mind|changed$|no opinion|undecided|withholds|suspended|withdrew|retracted|recanted|took it back)\b/.test(s))return 'suspend';
 if(/\b(no longer doubts?|does not doubt)\b/.test(s))return 'believe';
 if(/\b(not|n t|never) (believe|accept|think|trust)\b|\b(reject\w*|disbelieves|refutes|denies|denied|dismiss\w*|disagree\w*|dispute\w*)\b/.test(s))return 'reject';
 if(/\b(not convinced|not sure|doubt\w*|s[ck]eptical|uncertain|unsure|unconvinced|question\w*|suspects|dubious|reservations)\b/.test(s))return 'doubt';
 if(/\b(if|unless|not|never|n t|would|could|might|may|suppose|planned|about to|wanted|going to|tried to)\b/.test(s))return 'blocked';
 if(hear.test(w)||/\b(was|were|been) (told|informed)\b/.test(s))return 'hear';
 if(stance.test(w)||/takes .* true/.test(s))return 'believe';
 if(tell.test(w)||w!=='according'&&/\b(to|with|in)$/.test(s))return 'tell';
 return utter.test(w)||w===':'?'utter':'other';
}
function decide(w,s,opt){
 const weights=opt.speechWeights||SpeechWeights,lex=lexical(w,s);
 const p=predict(s,weights);
 const chosen=opt.speechPolicy==='learned'?p.label:opt.speechPolicy==='rules'?lex:p.score>=weights.threshold?p.label:lex;
 // Structural vetoes are shared by every arm. Neither a denied nor a possible turn becomes evidence.
 const label=lex==='blocked' || /\b(if|unless|suppose)\b/.test(s)?'blocked':
  opt.speechPolicy!=='learned'&&/^(reject|suspend)$/.test(lex)?lex:chosen;
 return {input:s,lexical:lex,learned:p.label,score:p.score,label};
}
function readFrame(ts,opt,parent=[],level=0){
 if(level>=8||!ts.length)return null;
 let k=ts.findIndex(cue),a=ts.findIndex(t=>aid.test(t.w));
 const colon=ts.findIndex(t=>t.w===':');
 if(colon>0&&(k<0||k>colon)&&names(ts.slice(0,colon)).length===1)k=colon;
 if(k>=0&&ts[k].w==='broke'&&!ts.some(t=>t.w==='silence'))return null;
 // Resolve attribution outside a quotation before traversing the quoted operators.
 if(/^["“]$/.test(ts[0]?.w)){
  const close=ts.findIndex((t,i)=>i>0&&/^["”]$/.test(t.w));
  if(close>0&&ts.slice(close+1).some(cue)){
   const outer=ts.slice(close+1).filter(t=>t.w!==',');
   if(cue(outer[0])&&outer[1]?.name)outer.push(outer.shift());
   return readFrame([...outer,{w:'that'},...ts.slice(1,close)],opt,parent,level+1);
  }
 }
 if(k<0||ts[k].w==='changed'&&!ts.some(t=>t.w==='mind'))return null;
 if(a>=0&&a<k){
  // Postposed attribution, e.g. "I helped Ada," said Mia.
  const comma=ts.slice(0,k).map(t=>t.w).lastIndexOf(',');
  if(comma<0||comma<=a)return null;
  const tail=ts.slice(comma+1).filter(t=>!/[”“"]/.test(t.w)),op=tail.findIndex(cue);
  if(op===0&&tail[1]?.name)tail.unshift(tail.splice(1,1)[0]);
  return readFrame([...tail,{w:'that'},...ts.slice(0,comma)],opt,parent,level+1);
 }
 let head=ts.slice(0,k),holders=names(head),w=ts[k].w;
 const exclusion=head.findIndex(t=>t.w==='not');
 if(exclusion>0&&head[exclusion+1]?.name)holders=names(head.slice(0,exclusion));
 let after=k+1;
 const pre=head.slice(head.map(t=>t.name).lastIndexOf(true)+1).filter(t=>!/^["“”,:]$/.test(t.w));
 if(w==='according'&&ts[after]?.w==='to')after++;
 else if(['to','with','in','from','by'].includes(ts[after]?.w))after++;
 else if(w==='heard'&&ts[after]?.w==='it'&&ts[after+1]?.w==='from')after+=2;
 else if(w==='was'&&ts[after]?.w==='told')after++;
 let phrase=words([...pre,...ts.slice(k,after)]).replace(/'/g,' ').trim();
 if(w===':')phrase='said';
 if(!holders.length&&head.some(t=>t.w==='i'))holders=parent;
 let tail=ts.slice(after);
 if(stance.test(w)&&/^(?:the|this|that|a)$/.test(tail[0]?.w)&&/^(?:claim|report|account|story|statement)$/.test(tail[1]?.w))tail=tail.slice(2);
 const decision=decide(w,phrase,opt),op=decision.label;
 let speakers=holders,listeners=[];
 const group=()=>{
  while(tail.length&&/^(?:both|to|by|from|with|also|directly|only|just|quietly|privately|first|personally|then|last)$/.test(tail[0].w))tail.shift();
  const g=[];
  if(tail[0]?.name)g.push(tail.shift().raw);
  while(g.length&&tail[0]?.w==='and'&&tail[1]?.name){tail.shift();g.push(tail.shift().raw)}
  return g;
 };
 if(w==='according')speakers=group();
 else if(op==='hear'){
  listeners=holders;speakers=[];
  if(/\b(from|by|to)$/.test(phrase)||tail[0]?.name&&/^(?:say|saying|tell|telling|announce|claim|report|whisper|said|told)$/.test(tail[1]?.w)){
   speakers=group();
   if(utter.test(tail[0]?.w)){const v=tail.shift();if(tell.test(v.w))listeners=uniq([...listeners,...group()])}
  }
 }else if(op==='tell')listeners=group();
 else if(utter.test(w)&&tail[0]?.w==='to'){tail.shift();listeners=group()}
 if(!holders.length&&w!=='according')return null;
 while(tail.length&&/^(?:that|whether|[,:“”"])$/.test(tail[0].w))tail.shift();
 let claims=[],nested=readFrame(tail,opt,speakers,level+1);
 if(nested){
  if(!['blocked','other'].includes(nested.op))claims=nested.claims.map(c=>({...c,layers:[{
   speakers:nested.speakers,listeners:nested.listeners,verb:nested.verb,op:nested.op},...c.layers]}));
 }else{
  const i=tail.findIndex(t=>aid.test(t.w));
  if(i>=0){
   const left=tail.slice(0,i),right=tail.slice(i+1),s=words(tail.filter(t=>!t.name));
   let actors=names(left),targets=names(right);
   if(!actors.length&&left.some(t=>t.w==='i'||t.w==='we'||t.w==='she'||t.w==='he'||t.w==='they'))actors=speakers;
   if(!targets.length&&right.some(t=>t.w==='me'))targets=speakers;
   if(/\bby\b/.test(words(right)))[actors,targets]=[targets,actors];
   const polarity=/\b(never|not|didn't|didnt|no|hadn't|wasn't|neither)\b/.test(s)?'negative':'positive';
   const status=/\b(offer\w*|volunteer\w*)\b/.test(s)?'offer':/\b(planned|intended|wanted|might|would|promised|tried|could|will|going to)\b/.test(s)?'intention':'completed';
   if(actors.length&&targets.length)claims.push({actors,targets,polarity,status,layers:[]});
  }
 }
 return {op,speakers,listeners,verb:w===':'?'said':w,decision,claims,reference:!nested&&!claims.length&&
  /\b(it|this|that|same|story|report|claim|account|so|too|agreed|agrees|disagreed|recanted|retracted|mind)\b/.test(words(ts.slice(k)))};
}

function apply(doc,opt={}){
 Attribution24.apply(doc,opt);
 const turns=[],stances=[],operators=[];
 doc.discourse={turns,stances,operators};
 let anchor=null,serial=0;
 const addPerson=(name,ts)=>{
  let e=Reader20.findEntity(doc,name);
  if(!e){e={id:'e'+(doc.entities.length+1),name,type:'person',aliases:[],span:ts.find(t=>eq(t.raw,name))?.span||null};doc.entities.push(e)}
  return e;
 };
 for(const sent of doc.sentences){
  const source={sentence:sent.sentence,span:sent.span},all=tokens(sent.text,sent.span[0]);
  // A fronted time clause can contain the word "spoke" without naming the speaker.
  const priorOrder=/^(?:earlier|before that|before (?:both|either|all)|previously)\b|\bhad already\b/.test(words(all));
  if(priorOrder&&all.some(t=>t.w===',')&&!all.slice(0,all.findIndex(t=>t.w===',')).some(t=>t.name))
   all.splice(0,all.findIndex(t=>t.w===',')+1);
  const cuts=[0],inherit=new Map();
  for(let j=1;j<all.length-2;j++){
   if(/^(?:;|then|but|and|before|after)$/.test(all[j].w)&&all.slice(cuts.at(-1),j).some(cue)){
    let i=j+1;
    while(/^(?:then|later|next|finally|,|now)$/.test(all[i]?.w))i++;
    if(all[i]&&stance.test(all[i].w)&&all.slice(cuts.at(-1),j).some(t=>stance.test(t.w))){
     const h=all.slice(cuts.at(-1),j).find(t=>t.name);
     if(h){cuts.push(i);inherit.set(i,h)}
    }else if(all[i]?.name){
     const next=all.slice(i+1,i+4).find(t=>t.name||cue(t)||aid.test(t.w));
     if(next&&cue(next))cuts.push(j+1);
    }
   }
  }
  cuts.push(all.length);
  let protectedSentence=false;
  for(let b=0;b+1<cuts.length;b++){
   const ts=all.slice(cuts[b],cuts[b+1]);
   if(inherit.has(cuts[b]))ts.unshift(inherit.get(cuts[b]));
   const s=words(ts);
   const frame=readFrame(ts,opt);
   if(!frame)continue;
   const {op,speakers,listeners,decision,verb}=frame;
   operators.push({source,...decision});
   if(!protectedSentence){
    // Suppress inherited guesses in this sentence, including any purported direct fact.
    const remove=new Set(doc.facts.filter(f=>f.source.sentence===sent.sentence).map(f=>f.id));
    for(const f of doc.facts.filter(f=>remove.has(f.id)))doc.rejections.push({reason:'scoped_by_speech',fact:{...f}});
    for(const key of ['facts','timeline','verification','intervals'])doc[key]=doc[key].filter(f=>!remove.has(f.id));
    doc.claims=doc.claims.filter(c=>c.source?.sentence!==sent.sentence);
    doc.reviewable=doc.reviewable.filter(id=>!remove.has(id));
    protectedSentence=true;
   }
   if(op==='blocked'||op==='other')continue;
   const prior=frame.reference&&anchor?anchor:null;
   const claims=prior?prior.claims:frame.claims,via=prior?prior.ids:[];
   const ids=[];
   function record(id,actor,target,rel,status,claim,reason){
    const x=addPerson(actor,ts),y=target?addPerson(target,ts):null;
    const span=name=>ts.find(t=>eq(t.raw,name))?.span||null;
    const fact={id,subject:x.id,subjectName:x.name,object:y?.id||null,value:target||'',relation:rel,
     revision:doc.revision,documentId:doc.id,source,clauseSpan:sent.span,subjectSpan:span(actor),objectSpan:span(target),
     status:'passage',negation:claim?.polarity==='negative',modality:status,wording:sent.text,speaker:speakers[0]||null,
     time:null,interval:{from:null,to:null},supersedes:null,supersededBy:null,method:'discourse',lessonId:null};
    doc.facts.push(fact);ids.push(id);
    doc.verification.push({id,decision:'reject',reason,score:decision.score,predicted:rel});
    if(!claim)return;
    doc.timeline.push({id,kind:'help',subject:actor,value:target,relation:rel,speaker:fact.speaker,speakers,
     source,status,embedded:claim.status,polarity:claim.polarity,eligible:false,time:null,score:decision.score,
     predicted:decision.learned,guard:'discourse',tokens:ts.map(t=>t.name?'@':t.w),reason,lessonId:null});
   }
   for(const n of [...speakers,...listeners])addPerson(n,ts);
   if(principal.test(op)){
    for(const holder of speakers)for(const c of claims){
     // A belief that another person made a report is not assent to its contents.
     if(c.layers.length||c.status!=='completed')continue;
     for(const actor of c.actors)for(const target of c.targets){
      const id='stance-'+(++serial),reason='This is '+holder+'’s stated position. It is not independent evidence of the action.';
      const stance=op;
      for(const prev of stances){
       if(prev.active&&eq(prev.holder,holder)&&eq(prev.target,target)&&(eq(prev.actor,actor)||/\b(instead|correction)\b/.test(s))){
        prev.active=false;prev.replacedBy=id;
       }
      }
      stances.push({id,holder,actor,target,stance,polarity:c.polarity,active:true,via,reason,source,decision});
      record(id,actor,target,'stance_'+stance,stance==='believe'?'belief':'doubt',c,reason);
     }
    }
   }else{
    const id='turn-'+(++serial),reason=op==='hear'?'The passage identifies a listener. Hearing does not imply agreement.':
     'Only the outer speaker is on record here. A report does not confirm its contents.';
    const rank=priorOrder||/\b(first|earliest|originally|initially)\b/.test(s)?-1:/\b(finally|last)\b/.test(s)?1:0;
    const overheard=/\boverhear|\boverheard/.test(s);
    const turn={id,speakers,listeners,verb,claims,via,source,reason,decision,rank,overheard};
    if(priorOrder&&turns.length===1&&turns[0].rank===0)turns[0].ordering=[id];
    if(b&&all[cuts[b]-1].w==='after'&&turns.length)turns.splice(turns.length-1,0,turn);
    else turns.push(turn);
    for(const c of claims)for(const actor of c.actors)for(const target of c.targets){
     record(ids.length?id+'-'+ids.length:id,actor,target,'reported_help','reported',c,reason);
    }
    if(!ids.length)record(id,speakers[0]||listeners[0],listeners[0]||null,'speech','reported',null,reason);
   }
   if(ids.length&&claims.length)anchor={ids:uniq([...via,ids[0]]),claims};
  }
  if(!protectedSentence){
   const facts=doc.timeline.filter(e=>e.source.sentence===sent.sentence&&e.kind==='help'&&e.status==='completed');
   if(facts.length)anchor={ids:facts.map(f=>f.id),claims:facts.map(e=>({actors:[e.subject],targets:[e.value],polarity:'positive',status:'completed',layers:[]}))};
  }
 }
 let order=0;
 turns.sort((a,b)=>a.rank-b.rank).forEach(t=>t.order=t.speakers.length?++order:null);
 doc.timeline.sort((a,b)=>a.source.sentence-b.source.sentence);
 return doc;
}
function reply(doc,state,q,opt,kind,rows,subject,note,render){
 const values=[],selected=[];
 for(const [v,r] of rows)if(v&&!has(values,v)){values.push(v);selected.push(r)}
 const found=!!values.length;
 const evidence=uniq(selected.flatMap(r=>[...(r.via||[]),r.id]));
 const path=evidence.map(id=>doc.facts.find(f=>f.id===id)).filter(Boolean).map(f=>({
  id:f.id,subject:f.subjectName,relation:f.relation,value:f.value,source:f.source,inverse:true}));
 const quote=uniq(path.map(p=>doc.sentences[p.source.sentence-1].text)).join(' ');
 const subjectId=subject?Reader20.findEntity(doc,subject)?.id||null:null;
 const answerEntity=values.length===1?Reader20.findEntity(doc,values[0])?.id||null:null;
 const text=found?render(list(values)):'The passage doesn’t establish that.';
 const discourse={kind,note:found?note:'There is no matching statement in this passage. '+note,
  turnIds:doc.discourse.turns.filter(r=>evidence.includes(r.id)).map(r=>r.id),
  stanceIds:doc.discourse.stances.filter(r=>evidence.includes(r.id)).map(r=>r.id)};
 Object.assign(state,{key:doc.key,topic:subjectId,answerEntity,lastQuestion:q,relation:kind,set:values,provenance:evidence});
 delete state.link;delete state.bridge;
 return {documentId:doc.id,revision:doc.revision,subject,subjectId,answerEntity,relation:kind,action:found?'ANSWER':'UNKNOWN',
  values,value:values.join(', '),candidates:[],event:doc.timeline.find(e=>evidence.includes(e.id))||null,lessonIds:[],discourse,
  inverse:true,route:{type:kind,subject},time:null,reason:found?'direct_discourse_evidence':'missing_evidence',evidence,path,
  paths:path.map(p=>[p]),template:text,validated:text,quote,raw:text,text:found&&opt.mode==='quote'?quote:text,neural:{evidence:[]},
  confidence:{reference:subjectId?1:0,evidence:found?1:0,relation:0},preserved:[]};
}
function content(c){
 const verb=c.polarity==='negative'?'did not help':c.status==='offer'?'offered to help':c.status==='intention'?'intended to help':'helped';
 return [...c.layers.map(l=>list(l.speakers)+' '+l.verb+(l.listeners.length?' '+list(l.listeners):'')+' that'),list(c.actors),verb,list(c.targets)].join(' ');
}


// Query a report as a directed path. A layer can bind a source, recipient or
// embedded action. The returned proof is always the enclosing utterance.
function withinReport(doc,state,q,opt,ts){
 const s=words(ts),ask=ts.findIndex(t=>/^(?:who|whom|which|what)$/.test(t.w));
 if(ask<0)return null;
 const prefix=ts.slice(0,ask),head=words(prefix);
 let outer=null,recipient=null,body=ts.slice(ask+1),specific=false;
 if(/\b(according|account|version|story|report|message|words|telling|conversation|statement)\b/.test(head)&&names(prefix).length){
  if(/\b(report|message|story|statement) (?:given |sent |told )?to\b/.test(head))recipient=names(prefix).at(-1);
  else outer=names(prefix)[0];
 }else{
  const first=body.findIndex(t=>utter.test(t.w)&&t.w!=='according');
  if(first<0||!names(body.slice(0,first)).length)return null;
  outer=names(body.slice(0,first)).at(-1);
  const tail=body.slice(first+1);
  if(!tail.some(t=>cue(t)||t.w==='received'))return null;
  body=tail;specific=true;
 }
 const marker=t=>cue(t)||t.w==='received'||t.w==='addressed';
 let k=body.findIndex(marker);
 if(k<0||!outer&&!recipient)return null;
 const listOps=[];
 let start=0;
 // Cue positions are grammatical boundaries, not independent assertions.
 for(let i=0;i<body.length;i++){
  if(!marker(body[i]))continue;
  const subjects=names(body.slice(start,i));
  let end=i+1;
  const w=body[i].w;
  let directed=tell.test(w)||w==='addressed'||body[end]?.w==='to';
  if(directed&&body[end]?.w==='to')end++;
  const heard=hear.test(w)||w==='received';
  if(heard)while(/^(?:the|news|claim|message|report|story|it|this|that)$/.test(body[end]?.w))end++;
  const origin=heard&&body[end]?.w==='from';
  if(origin)end++;
  let other=null;
  if((directed||origin)&&body[end]?.name)other=body[end++].raw;
  const slot=subjects.at(-1);
  listOps.push({speaker:heard?other:slot,listener:heard?slot:other,kind:stance.test(w)?lexical(w,w):'utter',directed,heard,origin,w});
  start=end;i=end-1;
 }
 const endOp=listOps.at(-1),tail=body.slice(start);
 const aidAt=tail.findIndex((t,i)=>aid.test(t.w)&&!(t.w==='help'&&tail[i-1]?.w==='the'));
 let actors=aidAt>=0?names(tail.slice(0,aidAt)):[],targets=aidAt>=0?names(tail.slice(aidAt+1)):[];
 if(aidAt>=0&&tail[aidAt+1]?.w==='by')[actors,targets]=[targets,actors];
 const want=!endOp.speaker&&(!endOp.heard||endOp.origin)?'speakers':
  !endOp.listener&&(endOp.heard||endOp.directed)?'listeners':
  aidAt>=0?(targets.length?'actors':'targets'):'speakers';
 const out=[];
 for(const t of doc.discourse.turns){
  if(outer&&!has(t.speakers,outer)||recipient&&!has(t.listeners,recipient))continue;
  for(const c of t.claims){
   if(aidAt>=0&&c.status!==(/\boffer\w*/.test(s)?'offer':/\b(plan\w*|intend\w*|want\w*)/.test(s)?'intention':'completed'))continue;
   if(!actors.every(x=>has(c.actors,x))||!targets.every(x=>has(c.targets,x)))continue;
   if(aidAt>=0&&(c.polarity==='negative')!==/\b(?:never|not)\b|n't/.test(words(tail)))continue;
   const layers=c.layers;
   for(let j=0;j+listOps.length<=layers.length;j++){
    if(specific&&j!==0)break;
    const matches=listOps.every((o,i)=>{
     const l=layers[j+i];
     if((principal.test(l.op)?l.op:'utter')!==o.kind)return false;
     if(o.speaker&&!has(l.speakers,o.speaker)||o.listener&&!has(l.listeners,o.listener))return false;
     return !o.directed||l.listeners.length>0;
    });
    if(!matches)continue;
    const layer=layers[j+listOps.length-1];
    for(const v of layer[want]||c[want]||[])out.push([v,t]);
   }
  }
 }
 const account=outer?outer+'’s account':'the report to '+recipient;
 const action=/\b(?:never|not)\b|n't/.test(words(tail))?' did not help ':/\boffer\w*/.test(s)?' offered to help ':/\b(plan\w*|intend\w*|want\w*)/.test(s)?' intended to help ':' helped ';
 return reply(doc,state,q,opt,'nested',out,outer||recipient,'Match the source and listener at each level. The enclosing report is the evidence.',
  v=>'In '+account+', '+(want==='actors'?v+action+list(targets):want==='targets'?list(actors)+action+v:
   want==='listeners'?v+' received the message':principal.test(endOp.kind)?v+' held that position':v+' spoke'+(endOp.listener?' to '+endOp.listener:''))+'.');
}

function answer(doc,state,q,model,n,opt={}){
 const fallback=()=>Attribution24.answer(doc,state,q,model,n,opt);
 const ts=tokens(q),s=words(ts),ns=names(ts),first=ns[0],last=ns.at(-1);
 if(!/\b(who|whom|which|what|whose|name)\b/.test(s))return fallback();
 const nested=withinReport(doc,state,q,opt,ts);
 if(nested)return nested;
 const {turns,stances}=doc.discourse,rows=[];
 const finish=(kind,note,render=v=>v+'.')=>reply(doc,state,q,opt,kind,rows,first||'',note,render);
 const aidAt=ts.findIndex(t=>aid.test(t.w));
 const post=ts.findIndex((t,i)=>i>aidAt&&aidAt>=0&&(t.w==='according'||t.w==='said'));
 const back=ts.slice(aidAt+1,post<0?ts.length:post);
 const passive=aidAt>=0&&back.some(t=>t.w==='by');
 let target=aidAt>=0?names(back).at(-1):null;
 const before=aidAt<0?ns:names(ts.slice(0,aidAt));
 if(passive){const actors=names(back);target=before.pop()||null;before.push(...actors)}
 const when=/\b(first|earliest|second|third|fourth|fifth|sixth|last|latest|next|immediately after|immediately before|after|before|originally|initially|final)\b/.exec(s)?.[0];
 const speaking=/\b(spoke|speak|speaker|speakers|talked|talk|(?<!in )turn|conversation|speaking|silence|voice)\b/.test(s);
 const reporting=!(/\b(?:the|that|this) (?:claim|story|report|account|statement)\b/.test(s)&&ts.some(t=>stance.test(t.w))&&!ts.some(t=>/^(?:say|says|said|told|tell|speak|spoke|heard)$/.test(t.w)))&&(ts.some(t=>utter.test(t.w))||/\b(report|reporter|statement|claim|source|message|quoted|teller|speaker|account|story|quote)\b/.test(s));
 const listening=ts.some(t=>hear.test(t.w))||/\b(hearer|listener|listeners|recipient|audience|addressed|informed by|was told|were told|was informed|was given)\b/.test(s);
 const believing=ts.some(t=>stance.test(t.w)&&t.w!=='changed')||/\b(belief|opinion|view|believer)\b/.test(s);
 const yesNo=/\bnot\b|\bnever\b|n't\b/.test(s);
 const asContent=/\bwhat\b/.test(s)&&aidAt<0;
 const speakerRef=/\b(?:did|does|has|had) the (?:(first|earliest|second|third|fourth|fifth|sixth|last|latest|final) )?speaker\b/.exec(s);
 const ranked=turns.filter(t=>t.speakers.length);
 const position=word=>/last|final|latest/.test(word)?ranked.length-1:Math.max(0,['first','second','third','fourth','fifth','sixth'].indexOf(word));
 const selected=speakerRef&&(speakerRef[1]||ranked.length===1)?ranked[position(speakerRef[1])]:null;
 const positive=c=>c.polarity===(yesNo?'negative':'positive')&&c.status===(/\boffer\w*/.test(s)?'offer':/\b(plan\w*|intend\w*|promis\w*|want\w*)/.test(s)?'intention':'completed');
 if(when&&!speakerRef&&(speaking||reporting)&&!believing&&!listening){
  let choices=turns.filter(t=>t.speakers.length);
  if(target)choices=choices.filter(t=>t.claims.some(c=>has(c.targets,target)&&(!before.length||has(c.actors,before.at(-1)))&&positive(c)));
  let idx=['first','second','third','fourth','fifth','sixth'].indexOf(when);
  if(/last|final|latest/.test(when))idx=choices.length-1;
  else if(/before|after|next/.test(when)){
   const base=first?choices.findIndex(t=>has(t.speakers,first)):choices.findIndex(t=>state.provenance?.includes(t.id));
   idx=base<0?-1:base+(when.includes('before')?-1:1);
  }else if(idx<0)idx=0;
  const r=choices[idx];
  if(r)for(const v of r.speakers)rows.push([v,r.ordering&&choices.length===2&&idx===1?{...r,via:uniq([...r.via,...r.ordering])}:r]);
  return finish('order','Only named speakers in the outer conversation count. Order follows the passage unless it gives an explicit cue.',
   v=>v+' spoke '+when+(/before|after/.test(when)&&first?' '+first:'')+'.');
 }
 const op=ts.some(cue)?ts.findIndex(cue):ts.findIndex(t=>/^(?:report|statement|listener|recipient|speaker|source|claim|belief|view|opinion|account|story|message)$/.test(t.w));
 const lead=op>=0?names(ts.slice(0,op)):[];
 const left=lead[0];
 if(believing&&!reporting&&!listening){
  const key=/\b(reject\w*|disbeliev\w*|denie\w*|not believe|disagree\w*)\b|n't believe/.test(s)?'reject':
   /\b(no longer|withdrew|recanted|retracted|undecided)\b/.test(s)?'suspend':
   /\b(doubt\w*|unsure|uncertain|s[ck]eptical|unconvinced|question\w*|not sure|not convinced|suspects)\b/.test(s)?'doubt':'believe';
  const past=/\b(previously|originally|initially|at first|used to|before|earlier|once)\b/.test(s);
  const holder=left||(/\b(according to|in the view of)\b/.test(s)?first:null);
  const actor=before.find(x=>!holder||!eq(x,holder));
  const negative=aidAt>op&&/\b(?:not|never)\b|n't\b/.test(words(ts.slice(op+1,aidAt)));
  const verb=negative?' did not help ':' helped ';
  for(const r of stances){
   if(!asContent&&(r.polarity==='negative')!==negative||!past&&!r.active||r.stance!==key||holder&&!eq(r.holder,holder)||actor&&!eq(actor,r.actor)||target&&!eq(target,r.target))continue;
   if(past&&stances.some(p=>p!==r&&eq(p.holder,r.holder)&&eq(p.target,r.target)&&p.source.sentence<r.source.sentence))continue;
   rows.push([!holder?r.holder:asContent?r.actor+(r.polarity==='negative'?' did not help ':' helped ')+r.target:target?r.actor:r.target,r]);
  }
  return finish(key==='believe'?'belief':'doubt','A position belongs to one holder and one claim. Only explicit positions count.',
   v=>holder?holder+' '+({believe:'believes',doubt:'doubts',reject:'rejects',suspend:'has set aside'})[key]+' the claim that '+(asContent?v:target?v+verb+target:actor+verb+v)+'.':v+'.');
 }
 if(!reporting&&!listening&&!speaking||/\bperson you (?:just )?mentioned\b/.test(s)){
  const a=fallback();
  // A proper name may be a modal word in lower case. Ask only for confirmed direct events.
  if(a.action==='UNKNOWN'&&/^who (?:actually |really )?(?:helped|assisted) [^ ]+$/.test(s)&&target){
   for(const e of doc.timeline)if(e.kind==='help'&&eq(e.value,target)&&e.status==='completed'&&e.polarity==='positive')rows.push([e.subject,e]);
   if(rows.length)return finish('actual','Only completed, independently narrated help counts.',v=>v+' helped '+target+'.');
  }
  if(aidAt>=0&&!a.lessonIds?.length&&/^helps?$/.test(a.relation)&&turns.length+stances.length)a.discourse={kind:'actual',turnIds:[],stanceIds:[],note:'This requires independent narration of a completed action.'};
  return a;
 }
 const via=/\baccording to\b/.test(s);
 const passiveHear=/\b(was|were) (told|informed)\b/.test(s);
 const askOrigin=/\b(from whom|from who|from$|hear from about|hear from regarding|hear from that|who (told|informed|notified|warned|assured|spoke to|said to|whispered to))\b/.test(s);
 const asksListener=/\b(to whom|who did .+ (tell|inform|address|notify|warn|assure|speak to|say .* to|say to|whisper to|report .* to|report to|relay .* to|share .* with))\b/.test(s);
 const ops=ts.filter(t=>(utter.test(t.w)||stance.test(t.w))&&t.w!=='according');
 const talking=ts.findIndex(t=>utter.test(t.w)&&t.w!=='according');
 const namedSpeaker=via?names(ts.slice(ts.findIndex(t=>t.w==='according')+1))[0]:post>=0?last:left;
 const speakerReference=!!speakerRef;
 const askedBy=ts.findIndex(t=>t.w==='by'||t.w==='from');
 let role='speaker',speaker=null,listener=null,inner=[];
 if(listening){
  if(passiveHear||!left){
   role='listener';
   if(askedBy>=0)speaker=names(ts.slice(askedBy+1))[0];
   else if(talking>op)speaker=names(ts.slice(op+1,talking)).at(-1);
  }else{
   listener=left;role=askOrigin?'speaker':'heard';
   if(askedBy>=0&&!askOrigin)speaker=names(ts.slice(askedBy+1))[0];
   else if(talking>op)speaker=names(ts.slice(op+1,talking)).at(-1);
  }
 }else if(asksListener&&left&&!asContent&&ops.length===1){
  role='listener';speaker=left;
 }else if(namedSpeaker||speakerReference){
  speaker=namedSpeaker;role='nested';
  if(talking>=0&&tell.test(ts[talking].w)&&ts[talking+1]?.name)listener=ts[talking+1].raw;
 }else if(askOrigin||talking>=0&&tell.test(ts[talking].w)){
  listener=names(ts.slice(talking+1))[0];
 }
 let innerRecipient=null;
 if(ops.length>=2){
  let prev=talking;
  for(const v of ops.slice(1)){
   const idx=ts.indexOf(v);
   const speakers=names(ts.slice(prev+1,idx)).filter(x=>!eq(x,listener));
   if(speakers.length)inner.push(speakers.at(-1));
   if(tell.test(v.w)||ts[idx+1]?.w==='to'){
    if(ts[idx+1]?.w==='to'&&ts[idx+2]?.name)innerRecipient=ts[idx+2].raw;
    else if(ts[idx+1]?.name)innerRecipient=ts[idx+1].raw;
    else if(speaker&&inner.length)role='innerListener';
   }
   prev=idx;
  }
  if(speaker&&!inner.length)role='inner';
 }
 const used=[speaker,listener,innerRecipient,...inner].filter(Boolean);
 const actors=before.filter(v=>!has(used,v));
 const actor=actors.at(-1);
 const simple=aidAt<0&&!asContent;
 for(const t of turns){
  if(speakerRef&&t!==selected)continue;
  if(t.overheard&&(!listening&&(asksListener||role==='speaker'&&listener)||passiveHear))continue;
  if(speaker&&!has(t.speakers,speaker)||listener&&!has(t.listeners,listener))continue;
  if(simple&&!role.startsWith('inner')&&ops.length<2){
   const xs=role==='speaker'?t.speakers:role==='listener'?t.listeners:[];
   for(const x of xs)rows.push([x,t]);
   continue;
  }
  for(const c of t.claims){
   if(ops.slice(1).some((v,i)=>stance.test(v.w)?c.layers[i]?.op!==lexical(v.w,v.w):principal.test(c.layers[i]?.op)))continue;
   if(inner.length&&!inner.every((v,i)=>has(c.layers[i]?.speakers||[],v)))continue;
   if(ops.length>1&&c.layers.length<ops.length-1||innerRecipient&&!has(c.layers.at(-1)?.listeners||[],innerRecipient))continue;
   if(!asContent&&(!positive(c)||actors.some(x=>!has(c.actors,x))||target&&!has(c.targets,target)))continue;
   const xs=role==='speaker'?t.speakers:role==='listener'?t.listeners:role==='inner'?c.layers[0]?.speakers||[]:role==='innerListener'?c.layers.at(-1)?.listeners||[]:
    asContent?[content(c)]:target?c.actors:c.targets;
   for(const x of xs)rows.push([x,t]);
  }
 }
 const verb=yesNo?' did not help ':/\boffer\w*/.test(s)?' offered to help ':/\b(plan\w*|intend\w*|promis\w*|want\w*)/.test(s)?' intended to help ':' helped ';
 const label=role.startsWith('inner')?'nested':asContent?'content':role;
 return finish(label,'Reports stay within the named speaker’s account. Only explicit listeners count.',
  v=>role==='speaker'?v+' made the report.':role==='listener'?v+' heard the report.':role==='inner'?v+' was quoted.':role==='innerListener'?v+' was named as a listener in the report.':
   (role==='heard'?listener+' heard that ':(speaker||'The speaker')+' reported that ')+inner.map((x,i)=>x+' '+(ops[i+1]&&stance.test(ops[i+1].w)?ops[i+1].w:'said')+' ').join('')+
   (asContent?v:target?v+verb+target:actor+verb+v)+'.');
}
root.Discourse25={apply,answer,predict,readFrame,tokens,lexical};
})(globalThis);
