/* Typed, sentence-local event frames with separate report and embedded claims. */
(function(root){
'use strict';
const R=Reader20, lower=s=>s.normalize('NFC').toLowerCase(), unique=xs=>[...new Set(xs)];
const speech=/^(?:said|say|says|reported|reports|report|claimed|claim|claims|tells|told|tell|stated|states|state|announced|confirmed|explained|wrote|writes|written|mentioned|mentions|mention|insists|insisted|recalled|witnessed|testified|noted|heard|hear|thinks?|thought|believed|believes|alleged|according|asserted|argued|described|declared|replied|added|recounted|remarked|saw|maintained|suggested|insist|wrote|write|saying|reporting|tells|assured)$/;
const aid=/^(?:help|helped|helps|helping|assisted|assist|assists|assisting|assistance|aid|aided|aids|aiding|supported|support|supports|hand)$/;
const ignored=/^(?:a|an|the|one|some|every|on|among|outside|inside|near|beside|when|but|both|before|until|later|next|after|now|yesterday|today|tonight|this|last|then|actually|eventually|finally|on|in|at|from|and|only|according|if|unless|reportedly|apparently|perhaps|in|once|earlier|meanwhile|afterwards|first|also|during|instead|that|neither|not|although|as|despite|while|for|by|back|together|two|all|again|then|alone|jointly|so|despite|no|having|did|does|has|have|had|who|whom|whose|which|what|where|is|are|was|were|could|would|should|how|can|someone|anyone|everyone|please|of|to|her|him|he|she|himself|herself|they|them|their|i|we|our|you|it|my|correction|actually|thanks|according|report|reports|say|says|help|helped|offered|yes|however|eventually|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/;
function tokenize(text,offset=0){
 const a=[];
 for(const m of text.matchAll(/[\p{L}\p{M}\d]+(?:['’-][\p{L}\p{M}]+)*|[,:;“”"]/gu)){
  const raw=m[0].replace(/['’]s$/i,''),w=lower(raw).replace(/’/g,"'");
  const at=offset+[...text.slice(0,m.index)].length;
  a.push({raw,w,span:[at,at+[...raw].length],name:/^\p{Lu}/u.test(raw)&&!ignored.test(w)});
 }
 return a;
}
function rules(t){
 if(/\b(?:did not|didn't|didn’t|has not|had not|never|no|not|failed|unable|refused|declined|denied|rejected|couldn't|without|neither|wasn't|wouldn't|haven't|hadn't)\b/.test(t))return 'negated';
 if(/\b(if|unless|might|may|could|would|supposed to|expected to|was asked|considered|perhaps|possibly|imagine|suppose|allegedly)\b/.test(t))return 'conditional';
 if(/\b(offered|offer|offers|offering|volunteered|volunteers|willing)\b/.test(t))return 'offer';
 if(/\b(promised|promises|vowed|pledged|promise|swore)\b/.test(t))return 'promise';
 if(/\b(tried|attempted|trying|attempt|sought)\b/.test(t))return 'attempt';
 if(/\b(intends?|intended|planning|plans?|planned|wanted|wants?|wish|wished|hoped|hopes|aimed|going to|will|agreed|decided|meant|desire|intention)\b/.test(t))return 'intention';
 if(/\b(helps|assists|aids|supports|is helped|are helped|is helping|gets help|gives help)\b/.test(t))return 'current';
 if(/\b(helped|assisted|aided|supported|did help|gave|given|got|received|lent|provided|managed to|was able to|succeeded in|went on to|ended up|went ahead|came to the aid|stepped in to|followed through|delivered)\b/.test(t))return 'completed';
 return 'unresolved';
}
function names(xs){return xs.filter(x=>x.name)}
function extract(sent,opt,lessons,prior=null){
 const seq=tokenize(sent.text,sent.span[0]);
 const frames=[],reject=[];
 if(seq.length>260||/\?\s*$/.test(sent.text))return {frames,reject};
 const isAct=x=>aid.test(x.w)||lessons.some(l=>x.w===l.term||x.w===l.base);
 const has=xs=>xs.some(isAct);
 const parts=[];let cur=[];
 for(let i=0;i<seq.length;i++){
  const v=seq[i],following=seq.slice(i+1);
  if((/^(and|but|yet|then|while|;|,|whereas)$/.test(v.w))&&has(cur)&&has(following)&&
    (v.w!=='and'||names(cur).length>1||names(following).length>0)&&
    !(v.w===','&&cur.some(x=>x.w==='if'))){
    parts.push(cur);cur=[];cur.joined=v.w==='and';continue;
  }
  cur.push(v);
 }
 if(cur.length)parts.push(cur);
 let last=null;
 for(const input of parts){
  let part=input.filter(x=>!/^([,;:“”"])$/.test(x.w));
  // Keep restrictors out of the participant list. A negative verb still blocks the action.
  const except=part.findIndex((x,i)=>x.w==='except'||x.w==='excluding'||(x.w==='but'&&part[i-1]?.w==='all'));
  if(except>=0&&part[except+1]?.name){
   const omit=part[except+1].w;
   part=part.filter((x,i)=>x.w!==omit&&i!==except&&!(x.w==='all'&&i===except-1));
  }
  part=part.filter((x,i)=>!(x.w==='not'&&part[i+1]?.name&&part[i-1]?.name)&&!(x.name&&part[i-1]?.w==='not'&&part[i-2]?.name));
  let op=part.findIndex(x=>speech.test(x.w)&&!x.name);
  const act=part.findIndex(isAct);
  if(act<0)continue;
  let speakers=[],body=part;
  if(op>=0){
   if(part[op].w==='according'&&op<act){
    speakers=names(part.slice(op+1,act)).slice(0,1);
    if(speakers.length)body=part.slice(part.indexOf(speakers[0])+1);
   }else if(op<act){
    speakers=names(part.slice(0,op));
    body=part.slice(op+1);
    if(/^(told|tells|tell|assured)$/.test(part[op].w)&&names(body.slice(0,body.findIndex(isAct))).length>1)body=body.slice(body.indexOf(names(body)[0])+1);
    if(!speakers.length&&last)speakers=last.speakers;
   }else{
    speakers=names(part.slice(op+1));
    body=part.slice(0,op);
    if(!speakers.length&&names(body).length>=3){
     speakers=names(body).slice(-1);body=body.slice(0,body.indexOf(speakers[0]));
    }
   }
  }
  if(op<0&&input.joined&&last?.speakers.length)speakers=last.speakers;
  const layers=[];
  // Postposed quotation sources wrap the entire quoted clause.
  const second=part.findLastIndex(x=>speech.test(x.w)&&!x.name);
  if(second>act&&op>=0&&op<act&&names(part.slice(second+1)).length){
   layers.push(speakers);speakers=names(part.slice(second+1));body=body.slice(0,body.indexOf(part[second]));
  }
  for(let depth=0;depth<3;depth++){
   const nested=body.findIndex(x=>speech.test(x.w)&&!x.name);
   if(nested<0||nested>body.findIndex(isAct))break;
   const source=names(body.slice(0,nested));
   if(!source.length)break;
   layers.push(source);body=body.slice(nested+1);
  }
  const ix=body.findIndex(isAct);if(ix<0)continue;
  const pred=body[ix], lesson=lessons.find(l=>[l.term,l.base].includes(pred.w));
  const abstract=xs=>xs.map(x=>x.name?'@':x.w).join(' ');
  let phrase=abstract(body);const full=abstract(part);
  const tail=body.findIndex((x,j)=>j>ix&&['because','when','while','before','after','although','unless','during','without','instead','despite','but'].includes(x.w));
  let left=names(body.slice(0,ix)),right=names(body.slice(ix+1,tail<0?undefined:tail));
  if(body[0]?.w==='if'&&right.length>1)right=right.slice(0,1);
  let antecedent=null;
  if(!left.length&&!speakers.length&&prior){
   const pair=names(tokenize(prior.text,prior.span[0]));
   const ref=body.find(x=>['they','former','latter'].includes(x.w));
   if(ref&&pair.length===2&&/\b(?:and|both)\b/i.test(prior.text)&&!/\b(?:said|claimed|reported|told)\b/i.test(prior.text)){
    left=(ref.w==='they'?pair:[pair[ref.w==='former'?0:1]]).map(x=>({...x,origin:x.span,span:ref.span}));
    antecedent=prior;
   }
  }
  if(!left.length&&right.length===2&&/\b(?:offer|help|assistance|aid)\b.*\bfrom\b/.test(phrase)){
   left=[right.pop()];if(!phrase.includes('offer'))phrase='received help';
  }
  if(/\b(?:came to|went to|ran to)\b.*\b(?:aid|assistance)\b/.test(phrase)&&left.length>=2){
   right=left.slice(1);left=left.slice(0,1);phrase='helped';
  }
  const double=/\b(?:gave|given|offered|lent|promised|provides|offers|gives)\b.*@.*(?:help|aid|assistance|hand)\b/.test(phrase);
  if(!right.length&&left.length>1&&double){right=left.slice(1);left=left.slice(0,1)}
  if(!left.length&&speakers.length===1&&/\b(she|he|they|i|we)\b/.test(phrase))left=speakers;
  if(!left.length&&last)left=last.left;
  if(!right.length&&last&&/\b(?:him|her|them|too|also|as well)\b/.test(phrase))right=last.right;
  if(!left.length&&speakers.length&&/\b(?:i|we)\b/.test(phrase))left=speakers;
  if(!right.length||!left.length||left.length*right.length>32){reject.push({reason:'unresolved_roles',input:full,source:sent.sentence});continue}
  const learned=Scope24.predict(full,opt.weights);
  let reverse=/\b(?:was|is|were|are|been|got|being)\b.*\b(?:helped|assisted|supported|aided|help|assistance)\b.*\bby @|\b(?:got|received|gets|accepted|had|obtained|getting)\b.*\bfrom @|\bhelp(?:ed)? (?:came )?from @/.test(phrase);
  let status=rules(phrase);
  if(lesson){reverse=lesson.inverse;if(status==='unresolved'&&pred.w===lesson.term)status='completed'}
  const denied=op>=0&&/\b(?:never|not|didn't|hasn't)\b/.test(abstract(part.slice(0,op)));
  let report=op>=0||speakers.length>0||/\b(?:reportedly|allegedly|rumou?red)\b/.test(phrase)||/^["“]/.test(sent.text.trim());
  if(denied)status='negated';
  const rule=report?'reported':status;
  const analysis=opt.policy||'combined';
  if(analysis==='learned'&&!lesson){
   status=learned.status;report=status==='reported';reverse=learned.direction==='reverse';
  }else if(analysis==='combined'&&!lesson&&learned.score>=(opt.weights||ScopeWeights).threshold){
   if(status==='unresolved'&&!report&&!['completed','current','reported'].includes(learned.status))status=learned.status;
   if(!report&&['completed','current'].includes(status)&&['negated','conditional','reported','attempt'].includes(learned.status))status='unresolved';
  }
  const effective=report?'reported':status;
  const head=body.slice(0,ix).find(x=>!x.name&&!/^(and|both|also|then|later|was|were|that)$/.test(x.w));
  const roles={left,right,speakers};last=roles;
  for(const actor of reverse?right:left)for(const target of reverse?left:right){
   if(actor.w===target.w)continue;
   frames.push({actor,target,antecedent,layers,reported:report,speakers,lessonId:lesson?.id||null,status:effective,inner:status,rule,learned,
    polarity:denied||status==='negated'?'negative':'positive',direction:reverse?'reverse':'forward',governor:op>=0?part[op]:head||pred,action:pred,raw:input});
  }
 }
 return {frames,reject};
}
function apply(doc,opt={}){
 const lessons=opt.lessons||[];
 const events=Events23.apply(doc,opt);
 doc.claims=[];doc.rejections=[];doc.lessons=lessons;
 const addEntity=m=>{
  let e=R.findEntity(doc,m.raw);
  if(!e){e={id:'e'+(1+doc.entities.length),name:m.raw,span:m.span,type:'person',aliases:[]};doc.entities.push(e)}
  return e;
 };
 for(const sent of doc.sentences){
  const words=tokenize(sent.text);
  if(!words.some(x=>aid.test(x.w)||lessons.some(l=>[l.base,l.term].includes(x.w))))continue;
  const {frames,reject}=extract(sent,opt,lessons,doc.sentences[sent.sentence-2]);
  doc.rejections.push(...reject);
  const removed=doc.facts.filter(f=>f.source.sentence===sent.sentence&&(/help|assist/.test(f.relation)||doc.timeline.some(e=>e.id===f.id&&e.kind==='help')));
  for(const f of removed){
   doc.rejections.push({reason:'replaced_by_scoped_event',fact:{...f},verification:doc.verification.find(v=>v.id===f.id)});
   doc.facts.splice(doc.facts.indexOf(f),1);doc.timeline=doc.timeline.filter(e=>e.id!==f.id);
   doc.verification=doc.verification.filter(v=>v.id!==f.id);
  }
  for(const g of frames){
   const actor=addEntity(g.actor),target=addEntity(g.target),speakers=g.speakers.map(addEntity);
   const direct=['completed','current'].includes(g.status);
   const layers=g.layers.map(group=>group.map(m=>addEntity(m).name));
   const antecedentId=g.antecedent?'antecedent-'+g.antecedent.sentence+'-'+actor.id:null;
   if(antecedentId&&!doc.facts.some(f=>f.id===antecedentId)){
    const source={sentence:g.antecedent.sentence,span:g.antecedent.span};
    doc.facts.push({id:antecedentId,subject:actor.id,subjectName:actor.name,relation:'reference',value:actor.name,
     subjectSpan:g.actor.origin,objectSpan:g.actor.origin,revision:doc.revision,documentId:doc.id,source,status:'passage',modality:'context',wording:g.antecedent.text});
    doc.verification.push({id:antecedentId,decision:'reject',reason:'reference_only'});
   }
   const id='joint-'+sent.sentence+'-'+g.action.span[0]+'-'+actor.id+'-'+g.actor.span[0]+'-'+g.target.span[0],rel=direct?'helps':g.status+'_help';
   const source={sentence:sent.sentence,span:sent.span};
   const outer=direct?null:id+'-scope';
   const info={source,layers,antecedentId,revision:doc.revision,documentId:doc.id,polarity:g.polarity,
    actor:actor.id,target:target.id,speakers:speakers.map(x=>x.id),speakerSpans:g.speakers.map(x=>x.span),direction:g.direction,
    subjectSpan:g.actor.span,objectSpan:g.target.span,operatorSpan:g.governor.span,actionSpan:g.action.span,lessonId:g.lessonId};
   if(outer)doc.claims.push({...info,id:outer,kind:g.status,complement:id,operator:g.governor.raw,actor:g.reported?speakers[0]?.id||null:actor.id,
    status:['offer','promise','attempt','intention','reported'].includes(g.status)&&g.polarity==='positive'?'asserted':'unconfirmed'});
   doc.claims.push({...info,id,scope:outer,kind:'help',completion:direct?'confirmed':'unknown',status:g.status,
    embedded:g.inner,predicted:g.learned,raw:g.raw,rule:g.rule});
   const fact={id,subject:actor.id,subjectName:actor.name,object:target.id,value:target.name,relation:rel,
    revision:doc.revision,documentId:doc.id,source,clauseSpan:sent.span,subjectSpan:g.actor.span,objectSpan:g.target.span,
    status:direct?'asserted':'passage',negation:g.polarity==='negative',modality:g.status,wording:sent.text,speaker:speakers.map(s=>s.name).join(' and ')||'narrator',
    time:null,interval:{from:null,to:null},supersedes:null,supersededBy:null,method:'scoped roles',lessonId:g.lessonId};
   doc.facts.push(fact);
   const eligible=direct&&!antecedentId&&!g.lessonId&&R.supported(doc,fact);
   const event={id,layers,antecedentId,kind:'help',subject:actor.name,value:target.name,relation:rel,speaker:speakers.map(s=>s.name).join(' and '),speakers:speakers.map(s=>s.name),
    lessonId:g.lessonId,source,status:g.status,embedded:g.inner,polarity:g.polarity,eligible,time:null,score:g.learned.score,predicted:g.learned.status,
    guard:g.status!==g.learned.status?g.status:'',tokens:g.learned.input.split(' '),
    reason:g.reported?'This is an attributed statement. The narrator has not independently confirmed this action.':g.lessonId?'Uses a session definition. Passage only.':direct?'The narrator supports the action.':'This clause does not prove completed help.'};
   doc.timeline.push(event);
   doc.verification.push({id,decision:eligible?'keep':'reject',reason:event.reason,score:event.score,predicted:rel});
  }
 }
 doc.timeline.sort((x,y)=>x.source.sentence-y.source.sentence);
 doc.intervals=[];
 for(const e of doc.timeline){
  if(!['live','move'].includes(e.kind)||!['historical','completed','current'].includes(e.status))continue;
  const t=doc.sentences[e.source.sentence-1].text;
  const yr=t.match(/\b(?:19|20)\d\d\b/);
  if(!yr||/\b(plan\w*|might|would|never|cancel\w*|said|heard|reported|could|if)\b/i.test(t))continue;
  doc.intervals.push({subject:e.subject,from:+yr[0],until:null,precision:'year',mention:e.source.sentence,revision:doc.revision,
   time:yr[0],id:e.id,value:e.value,source:e.source});
 }
 for(const v of doc.intervals)v.until=doc.intervals.filter(b=>lower(b.subject)===lower(v.subject)&&b.from>v.from).sort((x,y)=>x.from-y.from)[0]?.from||null;
 doc.reviewable=doc.facts.filter(f=>Events23.eligible(doc,f)&&!f.lessonId).map(f=>f.id);
 return events;
}
function reply(doc,state,q,events,field,subject,rel,empty,mode,reason='',extra=[]){
 const many=field==='speakers',pick=e=>many?e.speakers:[e[field]];
 const values=unique(events.flatMap(pick)),conflict=reason==='conflict'||reason==='boundary';
 const found=values.length>0&&!conflict;
 const chosen=[],seen=new Set();
 if(found)for(const e of events){if(pick(e).some(v=>!seen.has(v))){chosen.push(e);for(const v of pick(e))seen.add(v)}}
 const evidence=found?unique([...chosen.flatMap(e=>[e.antecedentId,e.id].filter(Boolean)),...extra]):[];
 const path=evidence.map(id=>doc.facts.find(f=>f.id===id)).filter(Boolean).map(f=>({id:f.id,subject:f.subjectName,relation:f.relation,value:f.value,source:f.source,inverse:field!=='value'}));
 const quote=unique(path.map(f=>doc.sentences[f.source.sentence-1].text)).join(' ');
 const list=xs=>xs.length<2?xs[0]:xs.slice(0,-1).join(', ')+' and '+xs.at(-1);
 const event=chosen[0],name=list(values),subjectId=R.findEntity(doc,subject)?.id||null;
 let text=empty;
 if(found){
  const verb=({offer:'offered to help',promise:'promised to help',attempt:'tried to help',intention:'intended to help',current:values.length>1?'help':'helps'})[event.status]||'helped';
  const attribution=(event.layers||[]).map(s=>list(s)+' said that ').join('');
  const phrase=field==='value'?event.subject+' '+verb+' '+name:name+' '+verb+' '+event.value;
  text=many?name+' reported that '+attribution+(event.group||event.subject)+' helped '+event.value+'.':
   rel==='reported_help'?'According to '+event.speaker+', '+phrase+'.':
   rel==='residence'?subject+' lived in '+name+' during the supported period.':
   rel==='current_home'?subject+' lives in '+name+'.':phrase+'.';
 }
 const answerEntity=found&&values.length===1&&!['residence','current_home'].includes(rel)?R.findEntity(doc,values[0])?.id||null:null;
 Object.assign(state,{key:doc.key,topic:subjectId,answerEntity,lastQuestion:q,relation:rel,set:answerEntity?[name]:[],provenance:evidence});
 delete state.link;
 return {documentId:doc.id,revision:doc.revision,subject,subjectId,answerEntity,relation:rel,action:conflict?'CLARIFY':found?'ANSWER':'UNKNOWN',
  value:found?values.join(', '):'',values:found?values:[],candidates:conflict?values:[],event:event||null,lessonIds:unique(chosen.map(e=>e.lessonId).filter(Boolean)),
  inverse:field!=='value',route:{type:rel,subject,field},time:event?.time||null,reason:reason||(found?'scoped_evidence':'missing_evidence'),evidence,path,
  paths:path.map(p=>[p]),template:text,validated:text,quote,raw:text,text:found&&mode==='quote'?quote:text,neural:{evidence:[]},confidence:{reference:subjectId?1:0,evidence:found?1:0,relation:event?.score||0},preserved:[]};
}
function answer(doc,state,q,model,n,opt){
 const scoped=q.replace(/\b(?:in|from) ([\p{Lu}][\p{L}-]*)['’]s (?:account|report|version|story|statement|words)\b/iu,'according to $1');
 const tokens=tokenize(scoped),words=tokens.map(x=>x.w),t=words.join(' '),ns=names(tokens),has=w=>w.test(t);
 const same=(a,b)=>lower(a||'')===lower(b||'');
 if(has(/\b(?:live|lived|home|reside|based)\b/)&&ns.length===1&&!has(/\b(?:person|owner|before|previously|used to)\b/)){
  const x=ns[0].raw,rows=doc.intervals.filter(v=>same(v.subject,x));
  const yr=+(t.match(/\b(?:19|20)\d\d\b/)||[0])[0];
  if(rows.length&&(yr||has(/\b(?:now|currently|does|today|present)\b/))){
   const current=doc.timeline.some(e=>same(e.subject,x)&&e.status==='current'&&e.kind==='live'&&!rows.some(v=>v.id===e.id));
   if(yr||!current){
    let choices=rows.filter(v=>yr?yr>=v.from&&(!v.until||yr<v.until):!v.until);
    const correction=choices.filter(v=>/\b(?:correction|actually|corrected)\b/i.test(doc.sentences[v.mention-1].text)).at(-1);
    if(correction)choices=[correction];
    const selected=choices.map(v=>doc.timeline.find(e=>e.id===v.id));
    const issue=unique(selected.map(v=>v.value)).length>1?'conflict':choices.some(v=>v.from===yr&&doc.timeline.find(e=>e.id===v.id)?.kind==='move')?'boundary':'';
    return reply(doc,state,q,selected,'value',x,yr?'residence':'current_home',issue==='conflict'?'There are conflicting homes for '+x+'. Which account should I use?':issue?'That was a transition year. Do you mean before or after the move?':'The passage does not establish a home for that time.',opt.mode,issue);
   }
  }
 }
 if(has(/\bthat person\b/)&&state.bridge){
  const bridge=state.bridge;
  const a=Events23.answer(doc,state,q.replace(/\bthat person\b/i,()=>bridge.name),model,n,opt);
  if(a.action==='ANSWER')a.evidence=unique([...bridge.ids,...a.evidence]);
  return a;
 }
 const op=tokens.findIndex(v=>speech.test(v.w)&&!v.name);
 const act=tokens.findIndex(v=>aid.test(v.w)&&!v.name);
 if(act>=0&&ns.length&&has(/\b(who|whom|which|what)\b/)&&!has(/\b(?:person|owner|whose|city|where|never|not|didn't|didn’t)\b/)){
  const events=doc.timeline.filter(e=>e.kind==='help');
  const cue=pattern=>pattern.test(tokens.map(x=>x.name?'@':x.w).join(' '));
  let status=cue(/\boffer\w*|volunteer\w*\b/)?'offer':cue(/\bpromis\w*|pledge\w*\b/)?'promise':
   cue(/\b(?:try|tried|attempt\w*)\b/)?'attempt':cue(/\b(?:intend\w*|plan\w*|want\w*|going to|hop\w*)\b/)?'intention':'completed';
  const passive=has(/\bby\b/),first=ns[0].raw,end=ns.at(-1).raw;
  const roleReport=op>=0||has(/\baccording to\b/);
  const matchStatus=s=>s===status||(status==='completed'&&s==='current'&&has(/\b(?:does|helps|is|are)\b/));
  const direct=events.filter(e=>matchStatus(e.status));
  const depth=Math.max(0,tokens.filter(v=>speech.test(v.w)&&!v.name).length-1);
  const reported=events.filter(e=>(e.layers?.length||0)===depth).filter(e=>e.status==='reported'&&e.polarity==='positive'&&matchStatus(e.embedded));
  let field='subject',subject=end,rel=status==='completed'?'helps':status+'_help',selected=direct;
  if(roleReport){
   const askSpeaker=op>=0&&op<tokens.indexOf(ns[0])&&!has(/\baccording to\b/)&&op<act;
   if(askSpeaker){
    const group=ns.slice(depth,passive?1+depth:-1).map(x=>x.raw);
    selected=reported.filter(e=>{
     if(!e.layers.every((layer,i)=>layer.some(x=>same(x,ns[i]?.raw))))return false;
     if(ns.length===1)return same(e.value,end)||same(e.subject,end);
     if(!same(e.value,passive?ns[depth]?.raw:end))return false;
     const actors=passive?[end]:group;
     return actors.some(x=>same(x,e.subject))&&actors.every(x=>reported.some(y=>y.source.sentence===e.source.sentence&&
       same(y.speaker,e.speaker)&&same(y.value,e.value)&&same(y.subject,x)));
    }).map(e=>({...e,group:!passive&&group.length>1?group.join(' and '):null}));
    const groupIds=group.length>1?selected.filter(e=>!same(e.subject,group[0])).map(e=>e.id):[];
    return reply(doc,state,q,selected,'speakers',end,'speaker','The passage doesn’t identify who reported that.',opt.mode,'',groupIds);
   }
   const reporter=op>act&&tokens.indexOf(ns.at(-1))>op?end:first;
   selected=reported.filter(e=>e.speakers.some(x=>same(x,reporter)));
   rel='reported_help';subject=reporter===first?end:first;
   const actors=ns.filter(m=>!same(m.raw,reporter));
   if(actors.length)field=tokens.indexOf(actors.at(-1))<act?'value':'subject';
   if(passive)field=field==='value'?'subject':'value';
  }else{
   if(tokens.indexOf(ns[0])<act)field='value';
   if(passive||has(/\b(?:receive|received|got|get|gets)\b.*\bfrom\b/))field=field==='subject'?'value':'subject';
   if(has(/\b(?:offered|gave|gives)\b/)&&tokens.some((v,i)=>i<tokens.indexOf(ns[0])&&['gave','gives'].includes(v.w)))field='subject';
   if(has(/\b(?:offered|gave)\b/)&&words.indexOf('offered')>=0&&words.indexOf('offered')<tokens.indexOf(ns[0]))field='subject';
  }
  selected=selected.filter(e=>same(field==='subject'?e.value:e.subject,subject));
  const phrase=({offer:'offered to help',attempt:'tried to help',promise:'promised to help',intention:'planned to help'})[status]||'helped';
  return reply(doc,state,q,selected,field,subject,rel,roleReport?'The passage doesn’t establish that report.':
    'The passage doesn’t say who '+(field==='subject'?phrase+' '+subject:subject+' '+phrase)+'.',opt.mode);
 }
 const a=Events23.answer(doc,state,q,model,n,opt);
 delete state.bridge;
 if(a.action==='ANSWER'&&a.path.length>1&&has(/\bperson\b/)){
  const last=a.path.at(-1);state.bridge={name:last.subject,ids:a.path.slice(0,-1).map(p=>p.id)};
 }
 return a;
}
root.Attribution24={apply,answer,extract,tokenize,rules};
})(globalThis);
