// Resolve a target first. The learned gate can only withhold or send a
// literal, already eligible user span. It cannot select a person or save facts.
import {prompt,encode} from '../released.mjs';
import {fingerprint} from '../memory.mjs';
import {scan,lower,quoted,boundary,when,findSubject,detailFor} from './state.mjs';
import {decideGate} from './gate.mjs';
import {weights} from './gate-weights.mjs';

const pause=/\b(?:no (?:more |further )?(?:questions|tips|advice|suggestions|ideas|pointers)|without (?:any )?(?:questions|ideas|advice|tips)|don't (?:ask|offer|suggest|give)|do not (?:ask|offer|suggest|give)|stop|never|leave the questions|hold off|just listen|only listen|rather not|not (?:ready|yet)|let me finish|pause the questions)\b/;
const invitation=/\b(?:ask (?:me|a|one|about|another|something|away)|ask$|a question|one question|question (?:about|on|for me)|follow[ -]?up|(?:what|anything) (?:else )?(?:would|do|are) you (?:ask|wonder|curious|like to know|want to know)|what(?:'s| is) (?:something|one thing) you(?:'d| would| are)|your (?:turn to ask|question))\b/;
const advice=/\b(?:(?:one|a|an|some|another|any|different|second|new) (?:single |practical |fresh |quick |small |useful |different |other )*(?:tips?|ideas?|suggestions?|pointers?|steps?|advice|recommendations?|options?)|what (?:else )?(?:can|could|should|might) i (?:do|try|change)|what (?:else )?would you (?:do|try|suggest|recommend)|how (?:can|could|do|should) i (?:start|improve|fix|make|handle|solve)|(?:your|some|for) advice|(?:else|another) way to (?:approach|solve)|(?:any|your) (?:other |more )?thoughts (?:on|about) (?:how|what|trying)|one thing (?:i|we) (?:could|can|should)|suggest (?:one|a|something))\b/;
const returns=/\b(?:back to|return(?:ing)? to|resume|pick (?:it|this|that|up)|where we left|back on (?:track|topic)|circle back|go back|carry on|continue (?:with|our|that|the|from)|before (?:we|i) switched)\b/;
const topicWord=/\b(?:subjects?|topic|hobb(?:y|ies)|interest|activity|activities|sport|pastime|craft|first thing|other one|original one|earlier one|previous one|talk(?:ed|ing)? about|discuss(?:ed|ing)?|chat(?:ted|ting)? about|bring up|brought up|start(?:ed)? (?:out |off )?(?:with|talking)|beg(?:i|a)n with|moved? on to|switch(?:ed)? to)\b/;
const project=/\b(?:project|piece|prototype|creation|build|design|work|draft|experiment|item|entry|model)\b/;
const naming=/\b(?:names?|named|rename|renamed|renaming|titled?|call|called|calling|codename|label|labelled|labeled|nickname)\b/;
const possessive=/\b(?:he|his|she|her|him|them|they|their|your|friend|brother|sister|neighbou?r|boss|parent|daughter|son|cousin|pet|dog|cat|city|town|school|occupation|job|address|password|my own name)\b/;
const startsQuestion=/^(?:(?:hey|ok|okay|now|so|please|then|also|first|and|before (?:that|we [^,!.?]{1,48})|after [^,!.?]{1,48}|back to [^,.?!]{1,48})[,!. ]+)?(?:(?:do|did|can|could|would|will) you (?:please )?)?(?:what|which|how|where|remind me|tell me|give me|recall|remember|know|repeat|say)\b/;
const recall=/\b(?:was|is|were|did|do|am|are|have|my|we|i|our|first|before|last|original|initial|earlier|name|title|current|called|topic|subject|bring up)\b/;
const explicitSocial=/\b(?:could|can|would|will) you |\b(?:ask me|go ahead|now|ready|actually|instead|please|changed my mind|what (?:could|would|can|do|should|are))\b/;
const normalize=s=>lower(s).replace(/[.!?;]+$/,'').trim();
const queryBody=s=>s.replace(/^(?:(?:so|please|also|oh|hey|and|hi|okay|well|ok|actually|now|quick question|just checking|one more thing|i've lost track|i forgot|thinking back|before we (?:move on|go back))[,! ]+)+/,'');
function namedSubject(s){
  const m=s.match(/\b(?:back to|return(?:ing)? to|on the subject of|resume|about|a (?:question|tip) (?:on|for)|ideas? (?:for|on)|suggestions? (?:for|on)|help with|advice (?:for|on)) ([^.!?,;:]{1,65})/);
  if(!m)return '';
  const literal=m[1].replace(/ (?:again|now|please|instead|this time|then|for a bit|if you can|for me|next)$/,'')
    .replace(/^(?:my|the|our|a|an) /,'').split(/ (?:and|but|could|can|would|should|what|how|with a question) /)[0];
  if(!literal||/^(?:(?:my|the|our|that|this|your|same|old|new|former|other|earlier|latest|first|next|last|previous|initial|original|prior|current|main|second|very) )*(?:it|that|us|me|this|what|which|myself|one|activity|hobby|project|topic|interest|subject|thing|issue|problem|difficulty|situation|last time|where we left off|where we started|recent work)(?: .*)?$/.test(literal))return '';
  return literal;
}
function kindOf(t,s,state){
  if(!startsQuestion.test(s)||possessive.test(s)||!recall.test(s)||invitation.test(s)||advice.test(s))return;
  if(/\b(?:how (?:much|long|many|did|do|does|is|are|was|often)|what (?:day|week|time|date|color|colour|size|age|cost|price|kind|sort|type|breed)|where (?!did (?:we|our conversation) (?:begin|start))|when did|costs?|location|weather|any good|best|better|good name|new name for|who|possible|suggest|recommend|about [a-z]+['’]s|what do you think|what would|what could|what should|can i)\b/.test(s)||
      /\b(?:with|about|for|of) (?!my |this |our |the |that |it(?:\s|$))\p{L}+'s\b/u.test(s)||
      /\b(?:talking|chatting|discussing) about with\b/.test(s))return;
  if(naming.test(s)){
    if(/\b(?:my (?:first |last |full |given |preferred )?name|call me|name (?:of|for) (?:the |my )?(?:friend|place|city|animal|pet|person)|who|new name (?:would|should)|should (?:i|we)|would you call|can i (?:call|name)|suggest|recommend)\b/.test(s))return;
    if(/\b(?:a|an|another) (?:good |better |new |possible )?(?:title|name) for\b|\b(?:did|does|was) (?!i |we |my |the |our |this |it |its |that |you )\p{L}+ (?:call|name|rename|title|pick|choose|give|select)\b/u.test(s))return;
    if(!/\b(?:project|piece|creation|design|prototype|item|build|work|entry|it|this|that|its|(?:that|the|which|what|my|new|current|updated) (?:name|label|title|codename))\b/.test(s))return;
    if(project.test(s)||state.projectStatus!=='none')return 'project';
    return;
  }
  if(/\b(?:favou?rite|prefer(?:ence)?|rather|like(?:d)?|love(?:d)?|enjoy(?:ed)?|why|where did (?:i|we) go|who|when did|which day|what (?:date|time|colour|color)|should|suggest|recommend)\b/.test(s))return;
  if(/^(?:what|which)(?: is|'s| was)? (?:a|an|the best|your) (?:topic|hobby|interest|sport|activity|pastime)\b/.test(s)||
     /\b(?:mention|mentioned|bring up|brought up) (?:about|regarding|on|with)\b/.test(s))return;
  if(t.topic&&t.topic.kind!=='preference'||topicWord.test(s)||/\b(?:where did (?:we|our conversation) (?:start|begin)|what did i mention (?:first|before|originally|at the start))\b/.test(s)||/\bwhat (?:was i (?:into|learning|practi[cs]ing|doing)|(?:did|have) (?:we|i) (?:start|begin|switch)|were we on)\b/.test(s))return 'subject';
}
function eligible(t){
  if(t.missingHint||t.copyPlan||t.events?.length||t.plan.type==='event'||t.topic?.kind==='preference'||
    t.evidence.some(e=>e.source!=='visible'||e.relation!=='topic')||t.reviewed==='withdrawn')return false;
  return t.status==='creative'||t.plan.expected==='topic'||t.plan.type==='unsupported'||t.plan.type==='clarify'&&!t.plan.relations?.length;
}
const claim=(x,kind)=>({id:'conversation/'+kind+'/'+x.sourceTurn+'/'+x.start,
  source:'visible',sourceTurn:x.sourceTurn,start:x.spanStart,end:x.spanEnd,span:x.span,
  valueSpan:{start:x.start,end:x.end,text:x.text},relation:kind==='project'?'project':'topic',
  subject:'You',value:x.text,polarity:'positive',time:'current'});
const ready=(x,h)=>Number.isInteger(x?.sourceTurn)&&x.sourceTurn>=Math.max(0,h.length-64)&&x.sourceTurn<h.length&&
  x.start>=x.spanStart&&x.end<=x.spanEnd&&x.start<x.end&&x.spanEnd<=h[x.sourceTurn][0].length&&
  h[x.sourceTurn][0].slice(x.start,x.end)===x.text&&h[x.sourceTurn][0].slice(x.spanStart,x.spanEnd)===x.span;
const veto=Object.freeze({source:'policy',score:null,decision:'withhold'});
function frame(t,prefix,context){
  const make=cue=>{
    const formatted=(cue?cue+'\n':'')+t.question;
    const cost=encode(formatted).length-encode(t.question).length;
    if(cost<0||cost>t.reserve)return {cost};
    const {tokens:ids,omitted}=prompt(formatted,t.history);
    if(omitted||ids.length>160)return {cost};
    const dialogue=t.history.map(([q,a])=>'User: '+q+'\nAssistant: '+a+'\n').join('');
    return {ids,cue,formatted,cost,prompt:dialogue+'User: '+formatted+'\nAssistant:'};
  };
  let result=make(prefix);
  const wanted=result.cost,overflow=!result.ids;
  if(overflow){
    const label=prefix.match(/^\[(?:ask|suggest)\]/)?.[0];
    result=make(label||'');
    if(!result.ids)result=make('');
    context={kind:context.kind,active:false,gate:veto,reason:'That reminder would not fit alongside the recent messages.'};
  }
  const fingerprintValue=fingerprint([t.state,result.ids,t.status,t.evidence,t.action]);
  const turn={...t,...result,wanted,overflow,context,fingerprint:fingerprintValue};
  if(turn.focus)turn.focus.check=proofHash(turn);
  return turn;
}
export function proofHash(t){
  return fingerprint([t.state,t.ids,t.question,t.status,t.evidence,t.action,t.value,t.plan,
    t.focus.kind,t.focus.slot,t.focus.type,t.focus.ref,t.thread]);
}
function strip(t,reason){
  const prefix=t.cue?.split('\nEarlier: ')[0]||'';
  const label=/^\[[a-z]+\]$/i.test(prefix)?prefix:'';
  return frame(t,label,{active:false,kind:'none',gate:veto,reason});
}
function blocked(t,kind,why){
  const reason=why==='ambiguous'?(kind==='project'?'Which project name should I use?':'Which subject did you mean?'):
    why==='forgotten'?'I won’t use details you asked me to set aside.':
    why==='older'?'I don’t have a reliable earlier name to use.':
    kind==='project'?'I don’t have a clear project name to use. What should I call it?':
    'I don’t have a clear subject to use. What would you like to discuss?';
  if(['ambiguous','older','retracted','forgotten'].includes(why)){
    t={...t,dropped:t.dropped+t.history.length,history:[]};
  }
  const action='clarify',plan={type:'clarify',expected:kind,anchor:'',relations:[],reason};
  const intent={action,source:'reader',condition:false,confidence:1,reason};
  return frame({...t,topic:t.topic?{...t.topic,sourceTurn:null,cue:''}:undefined,status:'clarify',value:null,reason,action,plan,evidence:[],intent,
    focus:{kind,type:'clarify',slot:null,ref:null}},'',{kind,active:false,gate:veto,reason});
}
function cueFor(kind,action,ref){
  const label=action==='ask'?'[ask]':action==='advise'?'[suggest]':'';
  const line=kind==='detail'?'Earlier: ':kind==='project'?'Project: ':'Topic: ';
  return {label,cue:label?label+'\n'+line+ref.text:line+ref.text};
}
function send(t,h,scan,opt,kind,ref,action,slot,verify){
  if(!ready(ref,h))throw Error('Missing transcript source.');
  const evidence=verify?[claim(ref,kind)]:[];
  const value=verify?ref.text:null;
  const {cue,label}=cueFor(kind,action,ref);
  const gate=decideGate(weights,opt,{kind,action,ref,question:t.question,state:scan.state,
    mentions:scan.mentions,dropped:t.dropped,length:h.length});
  const active=gate.decision==='send';
  const reason=active?kind==='detail'?'An earlier user message describes the problem.':
      kind==='project'?'This is the latest supported project name.':'The reader found the requested subject.':
    gate.explicit?'The current request already mentions the detail.':
    gate.visible?'The source is in the writer’s recent text.':'The reminder was withheld.';
  const context={kind,gate,active,reason,...(active?{...ref,cue}:{})};
  let plan,status,intent,focus;
  if(verify){
    status='verified';plan={type:'fact',expected:evidence[0].relation,anchor:'You',relations:[evidence[0].relation],time:'current'};
    intent={action,source:'reader',reason,confidence:1,condition:!!label,noQuestions:false};
    focus={kind,slot,type:action==='ask'?'question':'answer',ref};
  }else{
    status='creative';plan={type:'creative',expected:'conversation',anchor:'',relations:[]};
    intent=t.action===action?t.intent:{action,source:'context',condition:true,confidence:1,noQuestions:false,reason};
  }
  const topic=t.topic&&kind==='subject'?{...t.topic,sourceTurn:ref.sourceTurn,cue:active?cue:''}:undefined;
  const routed={...t,plan,status,evidence,value,intent,action,topic,focus,reason:verify?'Earlier user message':'Conversation'};
  return frame(routed,active?cue:label,context);
}

function narrowed(turn,h,cutoff){
  if(!cutoff||turn.dropped>=cutoff)return turn;
  return frame({...turn,history:turn.history.slice(cutoff-turn.dropped),dropped:cutoff},
    turn.cue||'',turn.context||{active:false,kind:'none',gate:veto,reason:'Earlier requests limit retrieval.'});
}
export function contextualize(turn,input,opt={}){
  const h=input.history||[],index=scan(h),state=index.state;
  const s=queryBody(normalize(turn.question));
  const prior={...turn,thread:state};
  if(!eligible(prior)||opt.topicsOff)return prior;
  const t=narrowed(prior,h,state.cutoff);
  const off=why=>t.context?.active||t!==prior?strip(t,why):t;
  if(boundary(t.question)){
    const empty=scan([]).state;
    return strip({...t,topic:undefined,thread:{...empty,forgotten:true,cutoff:h.length},history:[],
      dropped:h.length,action:'listen',status:'creative',value:null,evidence:[],
      plan:{type:'creative',expected:'conversation',anchor:'',relations:[]},
      intent:{source:'reader',action:'listen',noQuestions:true,condition:false,reason:'Privacy request.'},
      cue:'',reason:'Privacy request.'},'No earlier detail was used.');
  }
  if(quoted(advice.test(s)?t.question.replace(/would be (?:helpful|great|nice|good|welcome)/ig,''):t.question)||pause.test(s)||t.intent?.noQuestions||t.action==='close')
    return off('No reminder for this request.');
  const direct=kindOf(t,s,state);
  if(direct==='project'){
    if(/\b(?:original|first|old|previous|before|initial|prior|initially|originally|used to)\b/.test(s)&&
       !/\b(?:now|current|updated|latest|these days|changed? to|end up|in the end)\b/.test(s))return blocked(t,'project','older');
    if(!state.project||!project.test(s)&&state.projectOwner&&state.current&&
       lower(state.projectOwner.text)!==lower(state.current.text)&&/\b(?:it|its|that)\b/.test(s))
      return blocked(t,'project',state.projectStatus==='known'?'ambiguous':state.projectStatus);
    return send(t,h,index,opt,'project',state.project,'answer','project',true);
  }
  const adviceRequest=advice.test(s)||t.action==='advise';
  const resume=returns.test(s)&&!/\b(?:later|tomorrow|another time|next week|hold off|pause)\b/.test(s);
  const questionRequest=invitation.test(s)||t.action==='ask'||t.topic?.ask||resume&&!adviceRequest&&!direct;
  const routed=t.topic?.kind&&t.topic.kind!=='preference';
  const callback=topicWord.test(s)||returns.test(s)||routed;
  const position=/\b(?:before (?:the |that |our )?(?:interruption|break|detour)|before we (?:stopped|paused))\b/.test(s)?'current':
    /\b(?:where (?:we started|did (?:we|our conversation) (?:begin|start))|(?:start|started) out|opened with|right at the start)\b/.test(s)?'first':when(s);
  const slot=/\b(?:other|next|second|most recent|current) (?:activity|hobby|subject|topic|interest)\b/.test(s)?'current':
    position!=='current'?position:t.topic?.when||'current';
  const priorSlot=slot!=='current';
  // Preserve the older reader's stricter practice/switch requirements, and
  // its clarifications when a question would need evidence of two activities.
  if(t.topic?.practice||t.topic?.needsSecond||t.topic?.kind==='switch'){
    if(state.subjectStatus==='retracted'||state.subjectStatus==='ambiguous'||state.forgotten&&t.value&&
        t.evidence[0]?.sourceTurn<state.cutoff)return blocked(t,'subject',state.subjectStatus);
    if(t.topic?.kind==='switch'&&state.switched&&(!t.value||lower(t.value)!==lower(state.switched.text)))
      return send(t,h,index,opt,'subject',state.switched,'answer','switched',true);
    return t;
  }
  if(direct==='subject'||routed){
    const ref=state[slot];
    // A compatible legacy lookup keeps its exact proof, prompt and checker.
    // It can also impose stricter limits on what counts as an activity.
    if(routed){
      const edge=t.evidence[0];
      const trusted=edge&&edge.source==='visible'&&edge.sourceTurn>=state.cutoff&&
        h[edge.sourceTurn]?.[0].slice(edge.start,edge.end)===edge.span;
      if(!ref&&!edge)return t;
      if(trusted&&ref&&lower(ref.text)===lower(t.value))return t;
      if(trusted&&!ref&&state.subjectStatus==='none'&&!state.forgotten&&!state.truncated)return t;
      if(!ref&&edge)return blocked(t,'subject',state.forgotten?'forgotten':state.subjectStatus==='ambiguous'?'ambiguous':'retracted');
    }
    if(ref&&/\b(?:i was|i am|i'm) (?:learning|practi[cs]ing|doing)\b/.test(s)&&
       !/\b(?:learning|practi[cs]ing|doing)\b/i.test(ref.span))return blocked(t,'subject','unknown');
    if(!ref){
      if(state.forgotten||state.subjectStatus==='retracted'||state.subjectStatus==='ambiguous'||state.truncated&&slot==='first')
        return blocked(t,'subject',state.forgotten?'forgotten':state.subjectStatus);
      if(routed)return t;
      return blocked(t,'subject',state.subjectStatus);
    }
    return send(t,h,index,opt,'subject',ref,questionRequest?'ask':'answer',slot,true);
  }
  if(!questionRequest&&!adviceRequest)return off('No request for a contextual question or suggestion.');
  if(t.action==='listen'&&!explicitSocial.test(s))return off('Preserve the listening request.');
  if(unsupportedTarget(s))return off('No matching target.');
  const named=namedSubject(s),back=resume;
  if(!named&&s.split(/[.!?]\s+/).length>1&&!back&&!callback&&
     /^(?:my |the |i (?:just |am |have |like |tried |started )|i'm |i've )/.test(s))
    return off('Use the request’s own wording.');
  if(state.interrupted&&!named&&!callback)return off('No subject was specified after an interruption.');
  const ref=named?findSubject(index.mentions,named):state[slot];
  if(!ref&&named)return off('The named subject was not matched to an earlier message.');
  if(!ref&&(state.ambiguous||state.forgotten||state.subjectStatus==='retracted'||priorSlot&&callback))
    return blocked(t,'subject',state.forgotten?'forgotten':state.subjectStatus);
  if(adviceRequest&&!invitation.test(s)){
    const detail=detailFor(index,ref);
    if(!detail||!named&&!back&&!priorSlot&&h.length-detail.sourceTurn>6)
      return off('No recent problem found for this subject.');
    return send(t,h,index,opt,'detail',detail,'advise',slot,false);
  }
  if(!ref)return off('No clear earlier subject.');
  if(!named&&!callback&&h.length-ref.sourceTurn>12)return off('The invitation has no clear recent subject.');
  return send(t,h,index,opt,'subject',ref,'ask',slot,false);
}
function unsupportedTarget(s){
  return /\b(?:him|her|his|they|their|friend|person|city|dog|cat|pet|job|phone|password|address|secret|calendar|date|birthday|yourself|someone|somebody|anything else|unrelated|different topic|something else|change the subject)\b/.test(s);
}
