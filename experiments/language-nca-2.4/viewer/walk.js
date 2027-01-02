/* Questions are decoded before any graph search. The planner never sees facts or destinations. */
(function(root){
'use strict';
const R=root.Reader20,unique=xs=>[...new Set(xs)],norm=s=>String(s||'').normalize('NFC').toLowerCase().trim();
const triples={
 trusts:['trust trusts trusted','rely relies relied','count counts counted','depend depends depended','confide confides confided'],
 helps:['help helps helped','assist assists assisted','aid aids aided'],
 follows:['follow follows followed'],knows:['know knows known'],owns:['own owns owned']
};
const forms=new Map();
for(const [relation,list] of Object.entries(triples))for(const set of list)set.split(' ').forEach((w,j)=>forms.set(w,{form:['B','V','P'][j],relation}));
const attrs=new Set(['lives_in','works_in','worked_at','location','wants_to_visit','visited','origin','move_time','move_reason','age','colour','possible_move']);
const replacements=[
 [/\b(?:can|could|would) you (?:please )?(?:tell me|name|show me|say)\b/g,''],[/\b(?:please|and|again|exactly|else|really|actually|also|directly|currently|today)\b/g,''],
 [/\b(?:which|what) (?:person|individual|people|friend|colleague|name|resident|character|one|names)\b/g,'who'],
 [/\b(?:puts?|places?) (?:her |his |their )?(?:trust|confidence) in\b/g,x=>x.split(' ')[0].endsWith('s')?'trusts':'trust'],
 [/\b(?:has|have) (?:confidence|faith) in\b/g,x=>x.startsWith('has')?'trusts':'trust'],
 [/\b(?:relies|relied|rely|counts?|depends?) on\b/g,x=>x.split(' ')[0]],
 [/\b(?:confide|confides) in\b/g,x=>x.split(' ')[0]],
 [/\b(?:gives?|offers?) (?:a hand|help|assistance) to\b/g,x=>x.split(' ')[0].endsWith('s')?'helps':'help'],
 [/\b(?:one|individual|somebody|someone|anyone|friend|colleague|neighbou?r|character|resident|people)\b/g,'person'],
 [/\b(?:by whom|by who)\b/g,'by whom'],[/\b(?:which|that) person\b/g,'person'],
 [/\bknown to\b/g,'known by'],[/\b(?:gets?|was|were|are|has been)\b/g,'is'],[/\b(?:does|did)\b/g,'do'],
 [/\b(?:the|a|an|to|now|just|please)\b/g,' ']
];
const blocked=/\b(?:not|never|doesn['’]t|isn['’]t|wouldn['’]t|without|neither|nobody|if|unless|might|could be|probably|will|say|says|said|claim|claimed|think|believe|report|reported|dream|salary|favourite|favorite|height|predict|how many|which year|married|hate|dislike|why.*(?:trust|help|follow))\b/u;
const pronoun=/\b(?:she|he|her|him|they|them|it|that person|this person|that individual|that one)\b/u;
function shape(s,hasAttribute){
 let x=s.replace(/^(?:who|whom) (?:has|holds|enjoys) §['’]s trust/,'who does § trust')
  .replace(/^(?:who|whom) (?:is|are) (?:the )?(?:one|person) (?:that |whom |who )?§ (trusts|helps|knows|follows)$/,'who is person § $1')
  .replace(/^what\b/,'who').replace(/^who (?:is|are) (?:the )?people\b/,'who is person');
 for(const [re,r] of replacements)x=x.replace(re,r);
 const tokens=[],verbs=[];
 for(let t of x.match(/[a-z]+|§/gu)||[]){
  if(t==='§')t='N';
  if(forms.has(t)){
   const {form,relation}=forms.get(t);
   verbs.push({at:tokens.length,relation,phrase:t});tokens.push(form);
  }else if(['is','who','whom','that','person','by','N','do'].includes(t))tokens.push(t);
 }
 if(hasAttribute){
  while(tokens.length&&['is','who','do','whom'].includes(tokens[0]))tokens.shift();
  tokens.unshift('attr');
  let i=0;tokens.forEach((t,k)=>{if(['V','B','P'].includes(t))verbs[i++].at=k});
 }
 return {tokens,verbs};
}
// Expand a relational noun around a document entity before ranking the verbs.
// This preserves the inner step in e.g. an inverse query about someone's follower.
function expand(doc,q){
 const named=R.entitiesIn(doc,q);
 if(named.length!==1)return q;
 const s=named[0];
 const escaped=[s.name,...s.aliases].sort((a,b)=>b.length-a.length)
   .map(x=>x.replace(/[.*+?^{}()|[\]\\]/g,'\\$&')).join('|');
 const nouns={follower:'follows',helper:'helps',assistant:'helps',owner:'owns',supporter:'helps'};
 const np=new RegExp('(?<![\\p{L}\\p{N}])(?:'+escaped+')(?![\\p{L}\\p{N}])','iu');
 const item=np.exec(q);
 if(!item)return q;
 const left=q.slice(0,item.index),right=q.slice(item.index+item[0].length);
 const before=left.match(/(?:the\s+)?(follower|helper|assistant|owner|supporter)\s+of\s+$/iu);
 const after=right.match(/^(['’]s\s+(?:follower|helper|assistant|owner|supporter)\b)+/iu);
 if(!before&&!after)return q;
 let x=item[0];
 const verbs=after?Array.from(after[0].matchAll(/['’]s\s+(\w+)/gu),m=>nouns[m[1].toLowerCase()]):[];
 if(before)verbs.push(nouns[before[1].toLowerCase()]);
 const prefix=before?left.slice(0,-before[0].length):left,suffix=right.slice(after?.[0].length||0);
 const direct=/^(?:who|which person|what person) (?:is|was) $/iu.test(prefix)&&/^[?.! ]*$/.test(suffix);
 for(let i=0;i<verbs.length;i++)
   x=(direct&&i===verbs.length-1?'Who ':'the person who ')+verbs[i]+' '+x;
 return (direct?'':prefix)+x+suffix;
}
function plan(doc,state,q){
 q=expand(doc,q.trim());
 const there=/^(?:and )?who (lives?|works?) there[?!. ]*$/iu.exec(q);
 if(there&&state.place){
  const relation=/^live/iu.test(there[1])?'lives_in':'works_in';
  return {id:'literal:'+norm(state.place),start:state.place,reference:'place',steps:[{relation,inverse:true,source:'earlier location'}]};
 }
 q=q.replace(/^(who|whom) (helped|trusted|followed|knew|assisted|aided) /iu,(_,who,v)=>who+' '+({helped:'helps',trusted:'trusts',followed:'follows',knew:'knows',assisted:'assists',aided:'aids'})[v.toLowerCase()]+' ');
 const lower=norm(q),base=R.plan(doc,state,q);
 if(base.resumed||base.pet||base.candidates?.length>1&&state.pending)return null;
 const named=R.entitiesIn(doc,q);
 const place=lower.match(/^(?:and )?(?:who|which (?:people|person|residents?)) (lives? in|works? in|visited|owns?) (.+?)[.!?]*$/u);
 if(place&&!named.length&&!pronoun.test(place[2])&&!blocked.test(lower)){
  const relation=/^live/.test(place[1])?'lives_in':/^work/.test(place[1])?'works_in':/^own/.test(place[1])?'owns':'visited';
  const target=place[2].replace(/^(?:the|an?) /,'');
  const anchor=doc.facts.find(f=>norm(f.value)===target)?.value||target;
  return {id:'literal:'+target,start:anchor,reference:'explicit',steps:[{relation,inverse:true,source:'place or possession'}]};
 }
 if(/^(?:where is|where['’]s) (?:the |it\b)/u.test(lower)&&!named.length&&!/\b(?:person|home|cat|dog|pet|she|he|they|their|her|his)\b/.test(lower))
  return {invalid:'unresolved_item'};
 if(!/\b(?:trust\w*|confidence|faith|rel(?:y|ies)|count\w* on|depend\w*|confide\w*|help\w*|assist\w*|aid\w*|follow\w*|know\w*|owner|own(?:s|ed)?|give\w* (?:a hand|help))\b/u.test(lower))return null;
 if(blocked.test(named.length===1?lower.replace(norm(named[0].name),'§'):lower)||named.length>1)return {invalid:'unsupported_structure'};
 if(!/\b(?:who|whom|what|where|which|when|whose|how|why|name)\b/u.test(lower))return {invalid:'outside_scope'};
 const ref=!named.length&&pronoun.test(lower);
 const start=named[0]||(ref&&R.findEntity(doc,state.answerEntity||state.topic));
 if(!start)return ref&&base.candidates?.length?null:{invalid:ref?'ambiguous_reference':'missing_subject',missing:base.subject,relation:base.relation};
 let formed=lower;
 if(ref)formed=formed.replace(pronoun,'§');
 else{
  const key=[start.name,...start.aliases].map(norm).sort((a,b)=>b.length-a.length).find(x=>formed.includes(x));
  formed=formed.replace(key,'§');
 }
 // Prevent dropping a relational noun, a second clause or a broken expression.
 if(/\b(?:follower|supporter|assistant|helper|owner|friend|mentor|manager|partner)\b/u.test(formed)&&!/\b(?:the )?owner of\b/u.test(formed))
  return {invalid:'unsupported_structure'};
 const att=R.questionRelation(lower,lower,state.relation);
 const extra=attrs.has(att)&&!/^who (?:is |does )?(?:trust|help|follow|know)/u.test(lower)?att:null;
 const {tokens,verbs}=shape(formed,!!extra);
 if(!verbs.length)return null;
 if(tokens.length>32||verbs.length+(extra?1:0)>4)return {invalid:'path_limit'};
 if(tokens.filter(t=>t==='N').length!==1||verbs.length>1&&!tokens.includes('person')&&!tokens.slice(1).includes('who'))return {invalid:'unsupported_structure'};
 if(verbs.length>1&&/\b(?:and|or|but)\b/.test(lower.replace(/^and /,'')))return {invalid:'unsupported_structure'};
 const fitted=Order21.decode(tokens,verbs);
 if(!fitted)return {invalid:'outside_scope'};
 if(fitted.steps.some(s=>s.score<.25))return {invalid:'uncertain_order',...fitted};
 if(extra)fitted.steps.push({relation:extra,inverse:false,source:'attribute'});
 return {start:start.name,id:start.id,plural:/\b(?:people|everyone|all those)\b/.test(lower),reference:ref?'previous':'explicit',...fitted};
}
function index(doc){
 const positives=doc.facts.filter(f=>R.supported(doc,f));
 const negatives=doc.facts.filter(f=>f.status==='negated');
 return positives.filter(f=>!negatives.some(g=>g.relation===f.relation&&g.subject===f.subject&&norm(g.value)===norm(f.value)));
}
function connects(f,s,at){
 return !!at&&(String(at).startsWith('literal:')?s.inverse&&norm(f.value)===at.slice(8):(s.inverse?f.object:f.subject)===at);
}
function traverse(doc,route,facts){
 let branches=[{at:route.id,edges:[]}];
 for(const [j,s] of route.steps.entries()){
  const next=[];
  for(const b of branches){
   const rows=facts.filter(f=>f.relation===s.relation&&connects(f,s,b.at)&&(route.chosenAt!==j||(s.inverse?f.subjectName:f.value)===route.chosen));
   const distinct=new Map(rows.map(f=>[norm(s.inverse?f.subjectName:f.value),f]));
   if(!s.inverse&&['lives_in','origin','colour','age','move_reason','move_time'].includes(s.relation)&&distinct.size>1)
      return {action:'CLARIFY',reason:'conflicting_evidence',candidates:[...distinct.values()].map(f=>f.value)};
   if(j<route.steps.length-1&&distinct.size>1&&!route.plural)
      return {action:'CLARIFY',reason:'ambiguous_link',candidates:[...distinct.values()].map(f=>s.inverse?f.subjectName:f.value),unresolved:j,prefix:b.edges.map(e=>e.id)};
   for(const f of distinct.values()){
    const at=s.inverse?f.subject:f.object;
    const edge={id:f.id,subject:f.subjectName,relation:f.relation,value:f.value,source:f.source,inverse:s.inverse};
    next.push({at,value:s.inverse?f.subjectName:f.value,edges:[...b.edges,edge]});
    if(next.length>64)return {action:'UNSUPPORTED',reason:'too_many_paths'};
   }
  }
  if(!next.length)return {action:'UNKNOWN',reason:route.steps.length>1?'missing_link':'missing_evidence',missing:j};
  branches=next;
 }
 return {action:'ANSWER',reason:'supported',values:unique(branches.map(b=>b.value)),paths:branches.map(b=>b.edges)};
}
// Re-check the continuity and type of each traversal against the document before rendering.
function validate(doc,a){
 if(a.action!=='ANSWER')return !a.value&&!a.evidence.length;
 if(doc.id!==a.documentId||doc.revision!==a.revision||!a.paths?.length)return false;
 const safe=index(doc);
 const end=[];
 for(const path of a.paths){
  if(path.length!==a.route.steps.length)return false;
  let at=a.route.id;
  for(const [i,hop] of path.entries()){
   const step=a.route.steps[i],f=safe.find(f=>f.id===hop.id);
   if(!f||!a.evidence.includes(f.id)||f.relation!==step.relation||step.inverse!==hop.inverse||
      f.relation!==hop.relation||f.subjectName!==hop.subject||f.value!==hop.value||
      !connects(f,step,at)||String(hop.source.span)!==String(f.source.span))return false;
   at=hop.inverse?f.subject:f.object;
  }
  end.push(path.at(-1).inverse?path.at(-1).subject:path.at(-1).value);
 }
 return unique(end).length===a.values.length&&a.values.every(v=>end.includes(v))&&a.evidence.every(id=>safe.some(f=>f.id===id));
}
function references(doc,ids){
 // A pronoun in a stored statement needs the preceding named mention as evidence.
 const all=[...ids],chars=Array.from(doc.text);
 for(const id of ids){
  const f=doc.facts.find(f=>f.id===id);
  for(const [key,span] of [[f.subject,f.subjectSpan],[f.object,f.objectSpan]]){
   if(!key||!pronoun.test(norm(chars.slice(...span).join(''))))continue;
   const antecedent=doc.facts.filter(g=>g.source.sentence<f.source.sentence&&(g.subject===key||g.object===key)&&R.supported(doc,g))
    .reverse().find(g=>!pronoun.test(norm(chars.slice(...(g.subject===key?g.subjectSpan:g.objectSpan)).join(''))));
   if(antecedent&&!all.some(x=>doc.facts.find(g=>g.id===x)?.source.sentence===antecedent.source.sentence))all.push(antecedent.id);
  }
 }
 return unique(all);
}
function answer(doc,state,question,net,n,options={}){
 if(state.key!==doc.key){for(const k of Object.keys(state))delete state[k];state.key=doc.key}
 const prior=state.provenance||[],focus=state.answerEntity,prev=state.lastQuestion||'';
 const scores=net.query(question,prev);
 const link=state.link;
 const choice=R.findEntity(doc,question.trim().replace(/^(?:I mean |I meant )|[.!?]+$/gi,''));
 let route=plan(doc,state,question),a;
 const follow=pronoun.test(norm(question))&&!R.entitiesIn(doc,question).length;
 if(link&&choice&&link.candidates.includes(choice.name)){
  route=link.unresolved<0?{start:choice.name,id:choice.id,steps:link.route.steps,reference:'clarification'}:
   {...link.route,reference:'clarification',chosenAt:link.unresolved,chosen:choice.name};
  delete state.link;
 }
 if(link&&(!choice||!link.candidates.includes(choice.name))&&/^(?:i mean |i meant )?[\p{Lu}][\p{L}’'-]*(?: [\p{Lu}][\p{L}’'-]*)*[.!]?$/u.test(question.trim())&&!/^(?:Thanks|Okay|Hello|Great)\b/u.test(question)){
  a={action:'CLARIFY',reason:'pending_choice',candidates:link.candidates,value:'',evidence:[],path:[],text:''};
 }else if(state.set?.length>1&&follow&&!choice){
  state.link={route:route?.steps?route:{steps:[{relation:R.plan(doc,state,question).relation,inverse:false}]},unresolved:-1,candidates:state.set};
  a={action:'CLARIFY',reason:'ambiguous_reference',value:'',candidates:state.set,evidence:[],path:[],text:''};
 }else if(!route){
  a=R.ask(doc,state,question,{reader:'graph',evidence:options.hardGate?n.admitted:index(doc).map(f=>f.id)});
  if(a.action==='ANSWER'&&!R.validate(doc,a))throw Error('Invalid document proof');
  a.values=a.action==='ANSWER'?[a.value]:[];
  a.evidence=references(doc,[...a.evidence,...(follow&&focus&&a.action==='ANSWER'?prior:[])]);
  state.set=[];
 }else{
  const s=route.steps?.at(-1);
  const result=route.invalid?{action:route.invalid==='missing_subject'?'UNKNOWN':'UNSUPPORTED',reason:route.invalid}:
   traverse(doc,route,index(doc).filter(f=>!options.hardGate||n.admitted.includes(f.id)));
  a={documentId:doc.id,revision:doc.revision,subject:route.start||route.missing||'',subjectId:route.id,
     relation:s?.relation||route.relation||'',time:'current',inverse:s?.inverse||false,candidates:[],value:'',values:[],paths:[],evidence:[],path:[],route,text:'',...result};
  if(a.action==='ANSWER'){
   a.path=a.paths.flat();a.value=a.values.join(', ');
   a.evidence=references(doc,unique([...a.path.map(x=>x.id),...(route.reference==='place'?state.placeEvidence||[]:route.reference==='previous'&&focus?prior:[])]));
   if(!validate(doc,a))throw Error('Unverified path');
   const out=R.findEntity(doc,a.values[0]);
   a.answerEntity=a.values.length===1&&out?out.id:null;
   const last=a.path.at(-1);
   const subjects=unique(a.paths.map(p=>p.at(-1).inverse?p.at(-1).value:p.at(-1).subject));
   if(subjects.length===1){a.subject=subjects[0];a.subjectId=R.findEntity(doc,a.subject)?.id||null}
   state.answerEntity=a.answerEntity;state.topic=R.findEntity(doc,last.inverse?last.value:last.subject)?.id||route.id;
   state.relation=s.relation;state.jointFocus=[];state.set=a.values.filter(v=>R.findEntity(doc,v));
   if(attrs.has(s.relation))state.place=a.value;
   state.lastAnswer={subject:a.subject,value:a.value,entity:a.answerEntity,relation:a.relation};
   if(choice||!link)delete state.link;
  }else if(a.reason==='ambiguous_link')state.link={route,candidates:a.candidates,unresolved:a.unresolved};
  else if(a.action==='UNKNOWN'&&route.id){state.topic=route.id;state.answerEntity=null;state.set=[];}
 }
 if(a.action==='ANSWER'){
  state.provenance=a.evidence;
  if(!a.inverse&&!a.plan?.place&&['lives_in','origin','works_in','location','visited','wants_to_visit','possible_move'].includes(a.relation)&&a.values.length===1){
   state.place=a.value;state.placeEvidence=a.evidence;
  }
 }
 if(!a.values)a.values=[];
 if(!a.confidence)a.confidence={reference:a.route?.id?1:0,relation:a.route?.steps?.length?Math.min(...a.route.steps.map(x=>x.score??1)):0,evidence:a.action==='ANSWER'?1:0};
 if(!a.paths)a.paths=[];
 state.lastQuestion=question;
 a.preserved=a.evidence.filter(id=>!n.admitted.includes(id));
 a.neural={...scores,decision:'Scores are advisory. Only supported, active claims can supply an answer.',evidence:n.rows.filter(x=>a.evidence.includes(x.fact))};
 return Replies21.render(doc,a,options.mode);
}
root.Reading21={answer,plan,index,validate,traverse,shape};
})(globalThis);
