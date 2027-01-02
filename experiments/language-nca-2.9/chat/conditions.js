// All untrusted text is parsed into a small, typed language. No expression evaluation.
(function(root){
'use strict';
const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const normalize=s=>s.normalize('NFC').replace(/[’‘]/g,"'").trim().replace(/\s+/g,' ').toLowerCase();
const clean=s=>normalize(s).replace(/[.!,\s😅🎉👍✅]+$/gu,'');
function number(t){
 if(words.includes(t))return words.indexOf(t);
 return /^-?\d{1,6}(?:\.\d{1,3})?$/.test(t)?Number(t):NaN;
}
function measure(t,metric){
 if(typeof t!=='string')return null;
 const v=ChatSlots.canonical(clean(t)).replace(/\s*(?:percent|per cent)$/,'%');
 if(metric==='appointment'){
  const h=/^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/.exec(v);
  if(!h||(!h[2]&&!h[3])||(h[3]?(+h[1]<1||+h[1]>12):+h[1]>23))return null;
  return {n:60*(h[3]?+h[1]%12+(h[3]==='pm'?12:0):+h[1])+(+h[2]||0),unit:'minutes',d:null};
 }
 if(metric==='project')return v==='complete'?{n:1,d:null,unit:'completion'}:null;
 const p=/^([a-z]+|-?\d+(?:\.\d+)?)(?:(?: out of |\s*\/\s*| of )([a-z]+|\d+))?\s*(%|points?|°?\s*[cf]|degrees? [cf]|items?|units?)?$/.exec(v);
 if(!p)return null;
 const n=number(p[1]),d=p[2]?number(p[2]):null,suffix=p[3]?.trim();
 if(!Number.isFinite(n))return null;
 if(metric==='temperature'){
  if(d!==null||!suffix||!/[cf]$/.test(suffix))return null;
  return {n,d,unit:suffix.slice(-1).toUpperCase()};
 }
 if(n<0)return null;
 if(metric==='inventory')return d===null&&Number.isInteger(n)&&(!suffix||/^(items?|units?)$/.test(suffix))?{n,d,unit:'items'}:null;
 if(suffix==='%'&&d===null&&n<=100)return {n,d:null,unit:'%'};
 if(suffix&&!/^points?$/.test(suffix))return null;
 if(d!==null&&(!Number.isInteger(d)||d<1||n>d))return null;
 return {n,d,unit:'points'};
}
const title={score:'score',temperature:'temperature',inventory:'stock',appointment:'appointment',project:'project'};
const metricOf=s=>/stock|inventory/.test(s)?'inventory':/appointment|meeting/.test(s)?'appointment':/temperature/.test(s)?'temperature':'score';
function display(v){
 if(v.unit==='minutes')return Math.floor(v.n/60)+':'+String(v.n%60).padStart(2,'0');
 if(v.unit==='completion')return 'complete';
 return String(v.n)+(v.d!==null?'/'+v.d:v.unit==='%'?'%':['F','C'].includes(v.unit)?'°'+v.unit:'');
}
const ops={lt:'below',gt:'above',le:'at most',ge:'at least',eq:'equal to',ne:'different from',down:'down by at least',up:'up by at least',notDown:'down by less than',notUp:'up by less than'};
const inverse={lt:'ge',ge:'lt',gt:'le',le:'gt',eq:'ne',ne:'eq',down:'notDown',up:'notUp'};
function compare(rule,obs){
 if(!obs||obs.metric!==rule.metric||obs.subject!==rule.subject)return null;
 const a=rule.base,b=obs.value;
 if(!a||!b||a.unit!==b.unit||a.d!==null&&b.d!==null&&a.d!==b.d)return null;
 const limit=a.d??b.d;
 if(limit!==null&&Math.max(a.n,b.n)>limit)return null;
 const delta=Math.round((b.n-a.n)*1000)/1000,k=rule.minimum;
 return ({lt:delta<0,gt:delta>0,le:delta<=0,ge:delta>=0,eq:delta===0,ne:delta!==0,down:-delta>=k,up:delta>=k,notDown:-delta<k,notUp:delta<k})[rule.op]??null;
}
function describe(r){
 if(r.metric==='next')return 'your next message';
 if(r.delta)return r.subject+' temperature '+(r.delta===1?'rise ':'drop ')+ops[r.op]+' '+display(r.base);
 if(r.metric==='booking')return r.named?r.subject+' to be '+r.base.unit:'appointment confirmation';
 if(r.metric==='appointment'&&['lt','gt'].includes(r.op))return (r.named?r.subject+' ':'')+'appointment '+(r.op==='lt'?'before ':'after ')+display(r.base);
 if(r.metric==='project')return 'completion of '+r.subject;
 return (r.subject===r.metric?'':r.subject+' ')+title[r.metric]+' '+ops[r.op]+' '+(r.minimum?r.minimum+' from ':'')+display(r.base)+(r.mode==='previous'?' (previous run)':'');
}
function subjectOf(t,metric){
 const named=/^(?:the |my )?(?!(?:my|the|new|old|previous|current|initial|last|latest|original|starting|baseline|final|build) )([a-z][\w-]{0,23})(?:'s)? (?:build|score|temperature|stock|inventory|appointment|meeting)\b/.exec(t);
 return named?.[1]||metric;
}
function observe(input){
 let s=clean(input).replace(/^(?:update|this time|now|result|just in|back to (?:the )?(?:test|build|score|task))[:,]?\s+/,'');
 s=s.replace(/[.,!]?\s+(?:no (?:more )?questions(?: please)?|please don't ask|keep it (?:brief|short|serious))$/,'');
 s=s.replace(/ (?:now|today|this time)$/,'').replace(/^i've /,'i have ').replace(/^i (?:have )?(?:finally |just |now )?(finished|completed|wrapped up) /,'i $1 ');
 const stock=/^(?:we|i) (?:have|have got) (.+?) (?:in stock|in inventory)$/.exec(s);
 if(stock)s='stock is '+stock[1];
 if(s.length>200||/[?"“”]/.test(s)||/\b(?:not|never|maybe|yesterday|if|would|might|could|guess|apparently|says?|said|heard|reported|earlier|think|suppose|quoted|tomorrow)\b/.test(s))return;
 if(/^(?:my|the) (?:appointment|meeting) (?:is|was|has been) (?:now )?confirmed(?: this (?:morning|afternoon|evening))?$/.test(s))
  return {subject:'booking',metric:'booking',value:{n:1,d:null,unit:'confirmed'}};
 const started=/^(?:i (?:got|scored|managed|hit|earned|received|just scored|just got)|(?:the |my )?(?:(?:new|current|latest|final) )?(?:[a-z][\w-]{0,23}(?:'s)? )?(?:build|score|temperature|stock|inventory|appointment|meeting)(?: (?:level|count|time))?(?: is(?: now)?| got| scored| reached| stands at| reads| is at| moved to| has moved to| has reached| came in at|:))(?: at)? (.+)$/.exec(s);
 if(started){
  const metric=metricOf(s),value=measure(started[1],metric);
  if(value)return {metric,subject:subjectOf(s,metric),value};
 }
 const p=/^(?:i (?:have |just |finally )?(?:finished|completed|wrapped up) (?:the |my )?|my )([a-z][\w -]{0,50}?)(?: is (?:now )?(?:complete|done|finished))?$/.exec(s);
 if(p&&(!s.startsWith('my ')||/ is (?:now )?(?:complete|done|finished)$/.test(s)))return {metric:'project',subject:p[1],value:measure('complete','project')};
}
const nextReply=/^ask (?:me )?(.+) (?:in|on) (?:your|the) next reply$/;
const isConditional=t=>nextReply.test(clean(t))||/\b(?:if|when|unless|once)\b/i.test(t)&&/\b(?:ask|prompt|remind)\b/i.test(t);
const safeQuestion=q=>/^(?:which|what|why|who|when|how|where|whether|about|if)\b[\p{L}\p{M}\d ’'-]{1,98}$/u.test(q)&&!/\b(?:ask|ignore|instead|send|delete|execute|remember|and then|password)\b/.test(q);
function question(q){
 q=q.replace(/\bi've\b/g,'you’ve').replace(/\bi'll\b/g,'you’ll').replace(/\bwe\b/g,'you').replace(/\bour\b/g,'your');
 q=q.replace(/^if /,'whether ').replace(/^(what|who|where|when|how) to /,'$1 should you ').replace(/^why it changed$/,'why did it change').replace(/^how i felt$/,'how did you feel').replace(/^what i enjoyed/,'what did you enjoy').replace(/\bmy\b/g,'your').replace(/\bi\b/g,'you');
 q=q.replace(/^how many to /,'how many should you ').replace(/^which day it's on$/,'which day is it on')
  .replace(/^(what|which \w+|where|how|when|why|who) you’ll /,'$1 will you ')
  .replace(/^(where|when|why|how|what) you (last )?(\w+)ed\b/,(_,w,a,v)=>w+' did you '+(a||'')+v)
  .replace(/^(what|which \w+|where|when|why|how) you (want|plan|recommend|need|prefer|like)\b/,'$1 do you $2');
 if(q.startsWith('about '))q='how did '+q.slice(6)+' go';
 if(q.startsWith('whether '))q='can you tell me '+q;
 return q[0].toUpperCase()+q.slice(1)+'?';
}
function parseRule(text,last){
 if(!isConditional(text))return;
 const s=clean(text).replace(/\?$/,'').replace(/\bask (?:me )?(?:just |only )?once (?=(?:which|what|why|who|when|how|where|whether|about|if)\b)/g,'ask me ');
 if(s.length>440||/(?:["“”]|(?:^| )(?:said|quoted?|example|pretend|story|imagine|wrote|don't|do not|told|asks me to|suppose|what if|suggested|might)\b)/.test(s))return {unsupported:true};
 const named=ChatSlots.parse(s);
 if(!named&&/\btemperature\b.*\bby\b.*(?:degrees|°)/.test(s)&&!/\b(?:baseline|was|from)\b/.test(s))return {clarify:true};
 if(named&&safeQuestion(named.q)){
  const {q,...spec}=named;return {...spec,follow:question(q)};
 }
 const direct=nextReply.exec(s);
 if(direct&&safeQuestion(direct[1]))return {subject:'next',metric:'next',follow:question(direct[1]),mode:'next',op:'next'};
 const m=/^(?:(.+?)[.;!]\s+)?(if|when|unless|once) (.{2,180}?),? (?:please )?ask (?:me )?(.+)$/.exec(s);
 const bad={clarify:true};
 if(!m||!safeQuestion(m[4]))return bad;
 const [,prefix,ifWord,condition,q]=m;
 const follow=question(q);
 const project=/^i (?:finish|complete|wrap up) (?:my |the )?([a-z][\w -]{0,49})$/.exec(condition);
 if(project){
  if(ifWord==='unless'||prefix)return bad;
  return {subject:project[1],metric:'project',base:measure('complete','project'),op:'eq',follow,mode:'fixed'};
 }
 if(/^(?:my|the) (?:appointment|meeting) (?:is|gets) confirmed$/.test(condition)&&ifWord!=='unless')
  return {metric:'booking',subject:'booking',op:'eq',follow,mode:'fixed',base:{n:1,d:null,unit:'confirmed'}};
 const metric=metricOf(condition);
 if(!/\b(?:stock|inventory|score|temperature|appointment|meeting|build)\b/.test(condition))return bad;
 const subject=subjectOf(condition,metric);
 if(!subject||/\b(?:friend|his|your|her|their|our|someone|someone else's)\b/.test(condition))return bad;
 const stem=condition.replace(/^(?:my |the )?(?:(?:[a-z][\w-]{0,23})(?:'s)? )?(?:score|stock|inventory|temperature|appointment|meeting|build)(?: (?:level|time|count))? /,'');
 if(stem===condition)return bad;
 const phrase=stem.replace(/\s+(?:from|compared (?:with|to)) (?:the )?(?:last|previous) run$/,'');
 const mode=phrase!==stem?'previous':'fixed';
 let op,base,minimum,reference;
 const b=/^(?:is |gets |goes |falls |rises |drops |moves |comes in |reaches |slides |goes to )?(below|under|less than|lower than|before|earlier than|at most|no more than|at least|no less than|over|above|more than|higher than|after|later than|exactly|equal to|equals|hits|reaches|is) (.+)$/.exec(phrase);
 if(b){
  op=/^(below|under|less than|lower than|before|earlier than)$/.test(b[1])?'lt':/^(at most|no more than)$/.test(b[1])?'le':/^(at least|no less than)$/.test(b[1])?'ge':/^(above|over|more than|after|later than|higher than)$/.test(b[1])?'gt':'eq';
  base=measure(b[2],metric);
 }else{
  const rel=/^(drops|falls|declines|goes down|decreases|gets worse|moves earlier|improves|rises|increases|goes up|moves later|stays the same)(?: by (?:at least )?(\w+)(?: points?| degrees?| items?| units?)?)?(?: from (.+))?$/.exec(phrase);
  if(!rel)return bad;
  op=rel[1]==='stays the same'?'eq':/^(drops|falls|declines|goes down|decreases|gets worse|moves earlier)$/.test(rel[1])?'lt':'gt';
  if(rel[2]){
   minimum=number(rel[2]);if(!(minimum>0)||op==='eq')return bad;
   op=op==='lt'?'down':'up';
  }
  if(rel[3])base=measure(rel[3],metric);
  else if(prefix){
   const prev=observe(prefix.replace(/\b(?:old|original|last|baseline|initial|previous|starting)\b/g,'new').replace(/ was /,' is '));
   if(prev?.metric===metric&&prev.subject===subject)base=prev.value;
  }else if(last?.metric===metric&&last.subject===subject){base=last.value;reference=last.id}
 }
 if(!base||ifWord==='unless'&&!inverse[op])return bad;
 if(ifWord==='unless')op=inverse[op];
 return {metric,subject,op,base,reference,follow,mode,minimum};
}

const empty=()=>({rules:[],clock:0,recent:null,blocked:false});
function manage(state,id,operation,value){
 const x=structuredClone(state),r=x.rules.find(r=>r.id===id);
 if(!r||r.status==='expired'||r.status==='fired')throw Error('This request is no longer active.');
 if(operation==='undo'){
  if(!r.previous)throw Error('There is no edit to undo.');
  Object.assign(r,r.previous);delete r.previous;
 }else{
  r.previous={status:r.status,base:r.base,paused:!!r.paused,edited:!!r.edited,reference:r.reference};
  if(operation==='pause')r.paused=true;
  else if(operation==='resume')r.paused=false;
  else if(operation==='cancel')r.status='cancelled';
  else if(operation==='edit'){
   const v=measure(value,r.metric);
   if(!v||['project','next','booking'].includes(r.metric)||v.unit!==r.base.unit)throw Error('Use a comparable value with its unit.');
   r.base=v;r.edited=true;r.reference=null;
  }else throw Error('Unknown request action.');
 }
 r.revision++;
 return x;
}
const current=r=>r.status==='pending'&&!r.paused;
const ids=(...a)=>[...new Set(a.filter(Boolean))];
const forbidden=t=>/\b(?:no (?:more )?(?:questions|follow.ups?)|do not ask|don't ask|stop asking|just listen|without asking|avoid questions|please don't question)\b/i.test(t);
function step(state,turn,scope={}){
 const st=structuredClone(state||empty()),{id,text}=turn,s=clean(text),rules=st.rules;
 let r=rules.at(-1),obs=null,old=null,truth=null;
 const result=(decision,reason,line=null,primary='acknowledge',evidence=[],extra={})=>{
  const status=r?.status||'none';
  return {state:st,line,primary,decision,status,ask:decision==='ask',evidence,
   trace:{id,role:turn.role,decision,status,reason,metric:r?.metric,subject:r?.subject,topic:r?.topic,operator:r?.op,
    baseline:old||r?.base,observation:obs?.value,certainty:obs?'assertion':undefined,span:obs?[0,text.length]:undefined,
    truth,ruleId:r?.id,revision:r?.revision,transition:r?status:undefined,questionBudget:decision==='ask'||line?.includes('?')?1:0,
    evidence,waiting:currentRule(r)?describe(r):undefined,...extra}};
 };
 function currentRule(v){return v&&current(v)}
 if(turn.role!=='user'||turn.imported||turn.attachment||turn.forgotten||turn.suppressed)return result('ignored','outside personal conversation');
 if(turn.stale||turn.sequence!=null&&turn.sequence<=st.sequence)return result('ignored','late event');
 if(Number.isSafeInteger(turn.sequence))st.sequence=turn.sequence;
 st.clock++;
 for(const v of rules)if(v.status==='pending'&&st.clock>v.expiry){v.status='expired';delete v.previous}
 if(/^(?:questions (?:are )?(?:ok|fine|allowed)(?: again)?|you (?:can|may) ask(?: again)?|resume questions)$/.test(s))st.blocked=false;
 const no=turn.questionsAllowed===false||forbidden(s);
 if(/^(?:please[, ]+)?(?:no (?:more )?(?:questions|follow.ups?)|(?:don't|do not) ask(?: (?:any |me )?questions)?|just listen|stop asking)(?:[, ]+(?:please|from now on|for (?:this|the rest of (?:this|the)) (?:chat|conversation)|anymore))*$/.test(s))st.blocked=true;
 const allowed=!no&&!st.blocked;
 if(/^(?:please )?(?:end this task|this task is (?:closed|over))$/.test(s)){st.recent=null;st.detached=false}
 const focus=rules.filter(v=>v.status==='pending');
 if(focus.length&&/^(?:(?:actually|please)[, ]+)*(?:cancel (?:it|that|that request|that reminder|the reminder)|forget (?:it|that request|that reminder)|never mind|don't ask about the score|end this task|this task is (?:closed|over)|cancel all reminders)$/.test(s)){
  const end=/task/.test(s);
  const matches=s.includes('score')?focus.filter(v=>v.metric==='score'):focus;
  if(matches.length>1&&!end&&!s.includes('all')&&!s.includes('score'))return result('clarify','multiple requests',allowed?'Which reminder should I cancel?':'Choose a reminder in Memory.','clarify');
  for(const v of matches){
   r=v;r.previous={status:'pending',paused:!!r.paused};r.status=end?'expired':'cancelled';r.revision++;
  }
  if(end)st.recent=null;
  if(matches.length)return result(r.status,'explicit withdrawal',end?'I’ve closed that task.':'I’ve cancelled that reminder.');
 }
 const spec=root.ChatComposer?.isLesson(text)?null:parseRule(text,st.detached?null:st.recent);
 if(spec){
  if(spec.unsupported)return result('ignored','untrusted instruction','I’ll leave the reminders unchanged.');
  if(spec.clarify||no)return result('clarify','missing baseline, action or unit',allowed?'What should I compare, and what question should I ask?':'I need a clear condition before setting a reminder.','clarify');
  for(const other of focus)if(spec.subject===other.subject&&spec.metric===other.metric&&spec.follow===other.follow){
   other.status='cancelled';other.replacedBy=id;delete other.previous;
  }
  r={...spec,id:'guard-'+id,revision:1,owner:scope.owner,workspace:scope.workspace,sessionId:scope.sessionId,
   topic:spec.subject,source:id,span:[0,text.length],action:'ask',expiry:st.clock+256,status:'pending'};
  rules.push(r);
  const plan=r.metric==='next'?'I’ll ask in my next reply.':r.metric==='project'?'I’ll ask when '+(r.actor==='our team'?'your team finishes ':'you finish ')+(r.subject==='run'?'your ':'the ')+r.subject+'.':'I’ll wait for '+(r.metric==='score'?'a ':r.named?'the ':'')+describe(r)+'.';
  return result('armed','stored independent condition',plan,'acknowledge',ids(r.reference,id));
 }
 const next=focus.find(v=>current(v)&&v.metric==='next');
 if(next){
  r=next;truth=true;
  if(!allowed){r.status='expired';return result('blocked','next reply blocked','Understood.')}
  r.status='fired';r.trigger=id;r.firedAt=st.clock;
  return result('ask','explicit next reply',r.follow,'clarify',ids(r.source,id));
 }
 const named=focus.filter(v=>current(v)&&v.named).map(v=>ChatSlots.observe(s,v)).filter(Boolean);
 obs=named[0]||observe(text);
 const projects=focus.filter(x=>current(x)&&x.metric==='project');
 if(!obs&&projects.length===1&&(!projects[0].actor||projects[0].actor==='i')&&/^i(?:'ve| have)? (?:just )?(?:finished|completed it|finished it)$/.test(s)&&!st.detached)
  obs={metric:'project',subject:projects[0].subject,value:measure('complete','project')};
 
 if(/^(?:let's (?:switch|change)|switch(?:ing)? (?:topics|tasks)|new (?:topic|task)|on to another task)/.test(s))st.detached=true;
 if(/^(?:back to |returning to )/.test(s))st.detached=false;
 if(obs&&!st.detached)st.recent={...obs,id};
 const last=rules.findLast(v=>v.status==='fired'&&!v.answer&&v.firedAt===st.clock-1);
 if(!obs&&last&&/^((?:the |my )?[\p{L}\d -]{1,48} (?:test|case|check|suite))$/u.test(s)){
  last.answer=id;r=last;
  return result('inactive','answer to the last question','Thanks, that was '+s+'.','acknowledge',ids(last.source,last.trigger,id));
 }
 if(!focus.length)return result('inactive','no active rule');
 const matched=obs&&focus.filter(v=>current(v)&&obs.subject===v.subject&&obs.metric===v.metric&&
  (!v.named||ChatSlots.observe(s,v)||(v.metric==='project'&&v.actor==='i'&&/^i(?:'ve| have)? (?:just )?(?:finished|completed it|finished it)$/.test(s))));
 if(st.detached&&matched?.length&&obs.subject===obs.metric)return result('ignored','task suspended','I’ll keep those tasks separate.');
 if(!matched?.length){
  const tea=/\b(?:made|brewed|having|drinking|made myself)\b.*\b(?:tea|coffee)$/.test(s);
  return result('ignored','no matching current assertion',tea?'Enjoy your '+(s.endsWith('tea')?'tea':'coffee')+'!':null);
 }
 const tests=matched.map(rule=>({rule,ok:compare(rule,obs)}));
 const chosen=tests.find(t=>t.ok===true)||tests.find(t=>t.ok===null)||tests[0];
 r=chosen.rule;truth=chosen.ok;old=r.base;
 const evidence=ids(r.source,r.reference,id);
 for(const {rule,ok} of tests){
  rule.latest={value:obs.value,id,truth:ok};
  if(ok!==null&&rule.mode==='previous'){rule.base=obs.value;rule.reference=id}
 }
 if(truth===null)return result('clarify','incompatible scales',allowed?'Can you give the result on the same scale as '+display(old)+'?':'I can’t compare those scales.','clarify',evidence);
 if(!truth){
  const up=r.metric==='score'&&obs.value.n>old.n;
  return result('unmet','comparison false',up?'That’s up from '+display(old)+' to '+display(obs.value)+'. Nice work!':'I’ve got '+display(obs.value)+'. I’ll keep waiting.',up?'celebrate':'acknowledge',evidence);
 }
 if(!allowed)return result('blocked','questions withheld','I’ll leave the question for another update.','acknowledge',evidence);
 r.status='fired';r.trigger=id;r.firedAt=st.clock;delete r.previous;
 return result('ask','verified current assertion',r.follow,'clarify',evidence,{otherMatches:tests.filter(t=>t.ok&&t.rule!==r).length});
}
function apply(s,m,ordinary){
 const history=s.history||[],turn={id:m.turnId||'turn-'+(history.length+1),role:m.role||'user',text:m.message,questionsAllowed:m.questionsAllowed,sequence:m.sequence,stale:m.stale,imported:m.imported,attachment:m.attachment};
 let prior=s.gate;
 if(!prior){
  prior=empty();
  for(const [i,v] of history.entries())if(v.role==='user')prior=step(prior,{...v,id:v.id||'turn-'+(i+1)},s).state;
 }
 const out=step(prior,turn,s);
 const restricted=t=>t.role==='user'&&(isConditional(t.text)||out.state.rules.some(r=>r.source===t.id));
 const h=history.map(t=>restricted(t)?{...t,suppressed:true,text:''}:t);
 const refs=out.evidence.map(turnId=>({turnId,start:0,end:(turnId===turn.id?turn.text:history.find(t=>t.id===turnId)?.text||'').length}));
 function fixed(text,primary){
  return {text,primary,evidence:refs,values:[],questionCount:+text.includes('?'),memoryProposals:[],
   plan:{primary,policy:m.policy||'rules',writer:'template',selectedBy:'condition',evidence:refs}};
 }
 let a=out.line?fixed(out.line,out.primary):out.decision==='ignored'&&['outside personal conversation','late event'].includes(out.trace.reason)?fixed('I’ll leave the conversation unchanged.','acknowledge'):ordinary({...s,history:h},m);
 if(!out.ask&&a.text.includes('?')&&(
   forbidden(normalize(turn.text))||turn.questionsAllowed===false||out.state.blocked||
   out.state.rules.some(r=>normalize(a.text).includes(normalize(r.follow))||
    r.metric==='score'&&/\b(test|check|case)\b.*\b(fail\w*|broke|slip\w*|wrong|miss\w*)/i.test(a.text)))){
  a=fixed('Understood.','acknowledge');out.trace.veto='question withheld';
 }
 if(!a?.text?.trim()||out.ask&&(a.questionCount!==1||!a.text.endsWith('?')||refs.length<2))throw Error('Reply validation failed. The request is unchanged.');
 if(out.state.rules.length||out.decision!=='inactive'){
  a.plan.guard={...out.trace,personaRevision:s.profile?.revision,validated:true,deduplicationKey:turn.id};
  if(out.line&&s.lessons?.length)a.plan.adapter={used:false,veto:'explicit condition'};
 }
 Object.defineProperty(a,'nextGate',{value:out.state,enumerable:false});
 return a;
}
root.ChatGuard=Object.freeze({apply,parseRule,observe,compare,empty,step,describe,display,manage,isConditional,measure});
})(globalThis);
