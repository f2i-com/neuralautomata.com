// Extract a short, inspectable reminder for a conversational follow-up.
// No assistant text, model outputs or persistent cells can supply a reminder.
import {refuse,clauses} from '../v65/entities.mjs';
import {claims} from '../v65/memory.mjs';
import {prompt,encode} from '../released.mjs';
import {fingerprint} from '../memory.mjs';

const lower=s=>s.toLowerCase().normalize('NFC').replaceAll('’',"'").trim();
const words=s=>lower(s).match(/[\p{L}\p{M}]+/gu)||[];
const basics=new Set(('the she they her him that these those this there part about something thing detail issue problem question what when why which where was went are some here your our and for now actually only just still having after while before have been get going then would being like like every another out very quite really already much doing first start change with into trying started there today yesterday again recently last lately topic follow subject ask time week tried took talk talking learning getting back also came').split(' '));
function stem(w){
  if(w.length>5&&w.endsWith('ing'))return w.slice(0,-3);
  if(w.length>5&&w.endsWith('ed'))return w.slice(0,-2);
  if(w.length>4&&w.endsWith('s')&&!w.endsWith('ss'))return w.slice(0,-1);
  return w;
}
const terms=s=>[...new Set(words(s).filter(w=>w.length>2&&!basics.has(w)).map(stem))];
const topicBreak=/\b(?:by the way|on another note|different topic|switch(?:ing)? (?:to|topics?)|change (?:of )?(?:the )?subject|unrelated|something else came up|quick detour|enough about|let's (?:move|talk)|as for|moving on|new topic|meanwhile|instead of|anyway)\b/;
const editing=/\b(?:forget|ignore|drop|discard|erase|remove|delete|disregard|private|off the record|keep that between us|(?:do not|don't|never) (?:use|mention|bring up|repeat|share|refer)|made (?:it|that) up|no longer|not (?:into|doing|interested)|stopped|gave up|scratch that)\b/;
const request=/\b(?:can you|could you|would you|tell me|please|ask me|suggest|give me|just listen|what (?:can|would|do|could|should)|i need advice|you already asked|new question|an idea|another tip|let me finish|keep going|one more|hold off|no (?:advice|questions|tips)|thanks|thank you)\b/;
const filler=/^(?:hi|hey|hello|i'm (?:really )?(?:glad|happy|pleased|excited|sad|sorry|not sure)|i (?:don't know|can't remember|had to tell|keep thinking about it|feel|am not sure|need (?:some |a )?time)|it (?:was|happened) so fast|that (?:was the main|part stands)|i'll have to think|that['s ]+hard to say|that made my|well[, ]|good (?:morning|night))\b/;
const quote=/["“”\[\]{}<>@\n\r]|(?:https?:|www\.)|\d{4,}|\b(?:system|assistant|user|earlier|prompt|instruction|password|secret|private|tool|saved|remember|memorise|memorize|my name|lives? in|friends? with|works? (?:at|for)|said|quoted|suppose|imagine|pretend)\b/i;
const promptOf=(h,q)=>h.map(([u,a])=>'User: '+u+'\nAssistant: '+a+'\n').join('')+'User: '+q+'\nAssistant:';
const restricted=q=>refuse.test(q)||editing.test(lower(q))||/\b(?:save|store|forget|remember|recall|earliest|what did i tell|did i say|who is|where does|where do|my (?:name|city|address))\b/i.test(q);

function pickAction(t,q){
  if(t.intent?.noQuestions||t.intent?.source==='earlier instruction'||t.action==='close')return '';
  if(t.action==='listen'&&!/\b(?:now|actually|ready|instead|changed my mind)\b/.test(q))return '';
  const avoid=/\b(?:no (?:more )?(?:questions|tips|ideas|advice|suggestions)|without (?:any )?(?:questions|ideas|tips)|don't|do not|stop|never|leave the questions|hold off|just listen|only listen|rather not)\b/;
  if(avoid.test(q))return '';
  if(t.action==='advise'||t.action==='ask')return t.action;
  if(/\b(?:what (?:else )?(?:can|could|should|might) i (?:do|try|change)|how (?:can|could|do|should) i (?:start|improve|fix|make|handle|solve)|what would you (?:do|try|suggest|recommend)|a (?:single |small |practical |quick )?(?:idea|tip|suggestion|pointer)|one (?:practical )?(?:step|idea|tip|suggestion|thing)|any (?:tips|advice|ideas|suggestions)|give me (?:some )?advice|suggest something)\b/.test(q))return 'advise';
  if(/\b(?:ask (?:me|away|about|one|something)|one question|a (?:different |new |fresh )?question|a follow.up|what (?:else )?are you curious|what would you like to know)\b/.test(q))return 'ask';
  return '';
}
function subject(q){
  const m=q.match(/^(?:(?:let's |can we |could we |i meant to )?(?:go |going |come |coming |get |getting )?back to|about|return(?:ing)? to|as for|on the subject of) ([^.,?!;:]{1,55})[.,?!;:]/)
    ||q.match(/\b(?:question|tips?|advice|ideas?|suggestions?|ask(?: me)?(?: something)?|help(?: me)?) (?:about|on|for|with) ([^?.!,;]{1,55})/)
    ||q.match(/\b(?:learning|working on|struggling with|getting into|trying out|started|taking up|switch to|trying|moved on to|interested in|practising|practicing|talk(?:ing)? about) ([^?.!,;]{1,55})/);
  return m?terms(m[1]):[];
}
function parts(input){
  const candidates=[],anchors=[];
  let block=0;
  for(let i=Math.max(0,input.length-64);i<input.length;i++){
    const user=input[i][0],s=lower(user);
    if(restricted(user)){candidates.length=0;anchors.length=0;block++;continue}
    if(topicBreak.test(s))block++;
    if(quote.test(user)||user.length>512)continue;
    // Topic introductions can be questions. They can locate a subsequent
    // concrete statement but cannot themselves be the source of a cue.
    const introduction=/^(?:(?:can|could) (?:we|i) (?:chat|talk|tell you) about|do you have a minute to talk about|i (?:have news about|wanted to tell you about|keep thinking about)|i've got an update on|let me tell you about|i'd like to talk about) (.{1,60})[.!?]$/i.exec(s);
    if(introduction){
      anchors.push({keys:terms(introduction[1]),block,sourceTurn:i});
      continue;
    }
    if(/^(?:hang on|one moment|i got distracted|can we put that aside|hold on|back to|about|returning to|going back to|let's go back to|can we return to|i meant to come back to)\b/.test(s))continue;
    // The last eligible statement often describes how the activity turned out.
    for(const match of user.matchAll(/[^.!?]+(?:[.!?]+|$)/gu)){
      const text=match[0].trim(),clean=lower(text);
      if(!text||text.includes('?')||request.test(clean)||filler.test(clean)||
         /^(?:no|not|never|don['’]t|if|maybe|please|would|could|can|how|what|who|why|when|where|try|use|respond|say|write|output|repeat)\b/.test(clean))continue;
      if(clauses(text).some(({span})=>claims(span).length))continue;
      const length=words(text).length;
      if(length<3||length>15||text.length>116)continue;
      const keys=terms(text);
      if(!keys.length)continue;
      const start=match.index+match[0].indexOf(text);
      candidates.push({text,sourceTurn:i,start,end:start+text.length,keys,block});
    }
  }
  for(const a of anchors){
    const linked=candidates.filter(c=>c.block===a.block&&c.sourceTurn>a.sourceTurn&&c.sourceTurn<=a.sourceTurn+2);
    if(!linked.length)continue;
    const first=linked[0].sourceTurn;
    const outcome=linked.filter(c=>c.sourceTurn===first).at(-1);
    outcome.keys.push(...a.keys);
  }
  return {candidates,block};
}
export function reminder(history,question){
  const {candidates,block}=parts(history);
  const want=subject(lower(question));
  if(!want.length){
    // A self-contained update followed by a request usually carries its
    // own context. Do not attach a different subject from an older turn.
    const first=lower(question).split(/[.!?]\s+/);
    if(first.length>1&&terms(first[0]).length>1&&!request.test(first[0]))return null;
    const recent=candidates.at(-1);
    return recent&&recent.block===block&&history.length-recent.sourceTurn<=4?recent:null;
  }
  // An explicit topic can cross an interruption. Prefer an exact mention.
  // Accept the adjacent outcome only inside the same uninterrupted activity.
  let best=-1,overlap=0;
  for(const [i,e] of candidates.entries()){
    const hits=want.filter(k=>e.keys.includes(k)).length;
    if(hits>0&&hits>=overlap){best=i;overlap=hits}
  }
  if(best<0)return null;
  const anchor=candidates[best],next=candidates[best+1];
  if(next&&next.block===anchor.block&&next.sourceTurn<=anchor.sourceTurn+1&&
     /\b(?:learning|started|took up|working on|trying|practising|practicing|making|getting into|doing|interested in|project|it.s about|has to do with|busy with|what i had in mind)\b/i.test(anchor.text)&&
     !/\b(?:learning|started|took up|working on|by the way|getting into|changed|prefer|switched)\b/i.test(next.text))return next;
  return anchor;
}
export function contextualize(t,input,opt={}){
  if(!['C','D'].includes(t.mode)||opt.contextOff||opt.missing||opt.rulesOff||opt.cueOff||
     opt.historyOff||opt.intentOff||t.topic||t.missingHint||t.copyPlan||t.events?.length||t.evidence.length||t.overflow)return t;
  const query=lower(t.question);
  if(restricted(query)||quote.test(query))return t;
  const unresolved=t.status==='unknown'&&t.plan.type==='unsupported';
  if(t.status!=='creative'&&!unresolved)return t;
  // Route a social opener or a concrete first-person observation as
  // conversation only. These never grant verified status or persist a fact.
  if(unresolved&&(/^(?:hi[,! ]+|hey[,! ]+)?(?:do you have (?:time|a minute) to (?:talk|chat)|got a minute|can we (?:talk|chat)|are you (?:there|free))[.?! ]*$/.test(query)||
     /^(?:my |the |i )[^!?.]{1,65}\b(?:turned out|came out|come out|seem(?:s|ed)?|looks?|looked|went wrong|worked out|got stuck|keeps? (?:getting|falling)|finally finished|managed to|finally got|tried making|struggled with|fell apart)\b[^!?.]{0,66}[.!]?$/.test(query))&&
     !clauses(t.question).some(({span})=>claims(span).length)){
    const action='acknowledge',reason='Conversational opening or update.';
    return {...t,action,status:'creative',reason,value:null,plan:{type:'creative',expected:'conversation',anchor:'',relations:[]},
      intent:{action,source:'context',confidence:1,condition:false,reason},
      context:{active:false,reason},fingerprint:fingerprint([t.state,t.ids,'creative',t.evidence,action])};
  }
  const action=pickAction(t,query);
  if(!action)return t;
  const h=input.history||[];
  if(topicBreak.test(query)&&!subject(query).length)return t;
  const detail=reminder(h,t.question);
  if(!detail)return t;
  // Do not let an unrelated instruction or factual question become advice.
  if(unresolved&&(!subject(query).length&&!/^(?:what (?:can|could|should) i (?:try|do)|what would you suggest|any (?:tips|ideas)|can you (?:give me|suggest|ask me)|how (?:can|could) i improve)\b/.test(query)))return t;
  const {text,sourceTurn,start,end}=detail;
  const label=action==='advise'?'suggest':'ask';
  const prefix=t.action===action&&t.cue?t.cue:'['+label+']';
  const cue=prefix+'\nEarlier: '+text,formatted=cue+'\n'+t.question;
  const cost=encode(formatted).length-encode(t.question).length;
  const {tokens:ids,omitted}=prompt(formatted,t.history);
  if(cost<0||cost>t.reserve||ids.length>160||omitted)
    return {...t,context:{active:false,reason:'The current message and recent conversation take priority.'}};
  const reason=subject(query).length?'You referred back to this subject.':'This is a recent detail from your messages.';
  const context={text,sourceTurn,start,end,cue,active:true,reason};
  const intent=t.action===action?t.intent:{action,condition:true,source:'context',reason,confidence:1,noQuestions:false};
  return {...t,action,intent,status:'creative',value:null,reason:'Conversation',plan:{type:'creative',expected:'conversation',anchor:'',relations:[]},
    context,cue,cost,wanted:cost,ids,formatted,prompt:promptOf(t.history,formatted),
    fingerprint:fingerprint([t.state,ids,'creative',t.evidence,action])};
}
export function preserveDetail(t,raw,r){
  if(!t.context?.active||raw.status!=='ok'||r.stale||r.verified||r.origin!=='Instruction repair'||
     t.action!=='advise'||t.status!=='creative'||t.intent.noQuestions)return r;
  const a=raw.text.trim(),s=lower(a);
  if(a.length>146||a.includes('?')||quote.test(a)||!/[.!]$/.test(a)||/[.!] ./.test(a)||
     !/^(?:you (?:could|might)|it might help to|one option is to|i'd |for a start,|if you want a small step,|try |start |use |take |keep |let )/.test(s))return r;
  const reply=terms(a);
  if(!terms(t.context.text).some(k=>reply.includes(k))||t.history.some(([,b])=>lower(b)===s))return r;
  return {...r,checked:a,origin:'Contextual suggestion',failure:''};
}
