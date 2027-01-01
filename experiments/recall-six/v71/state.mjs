// A transcript is an explicit, user-managed document. Reading a turn never
// writes a file, a memory cell, a profile, an assistant claim or a global cache.
import {clauses,refuse} from '../v65/entities.mjs';
import {claims} from '../v65/memory.mjs';
import {encode} from '../released.mjs';
import {fingerprint} from '../memory.mjs';

const LIMIT=64,FORMAT='Recall-7.1-chat';
const valid=ok=>{if(!ok)throw Error('Check the chat export. Use an intact C or D chat with 1–64 exchanges.')};
function document(history,mode){
  valid(['C','D'].includes(mode)&&Array.isArray(history)&&history.length>0&&history.length<=LIMIT);
  const rows=history.map(pair=>{
    valid(Array.isArray(pair)&&pair.length===2);
    for(const text of pair)valid(typeof text==='string'&&text.trim()&&text.length<=2048&&
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(text));
    valid(encode(pair[0]).length<=158);
    return [...pair];
  });
  return {format:FORMAT,mode,history:rows};
}
export function encodeThread(history,mode){
  const saved=document(history,mode);
  // Detect common paste errors. This does not authenticate the author.
  return JSON.stringify({...saved,check:fingerprint(saved)});
}
export function decodeThread(text){
  valid(typeof text==='string'&&text.length<1000000);
  let obj;
  try{obj=JSON.parse(text)}catch{valid(false)}
  valid(obj?.format===FORMAT&&Object.keys(obj).length===4);
  const saved=document(obj.history,obj.mode);
  valid(obj.check===fingerprint(saved));
  return {history:saved.history,mode:saved.mode};
}

// All offsets refer to the literal original user message. Only case and
// apostrophes are folded for matching. No text is reassembled from tokens.
const straight=s=>s.replace(/[’‘]/g,"'");
export const lower=s=>straight(s).normalize('NFC').toLowerCase().trim();
const end=s=>straight(s).trim().replace(/[!?.;]+$/,'').trimEnd();
const words=s=>lower(s).match(/[\p{L}\p{M}\p{N}]+/gu)||[];
const quote=/["“”«»]|(?:^|\s)['‘][^'’]*['’](?:\W|$)/;
const unsafe=/[\n\r\[\]{}<>@\u0000-\u0008\u202a-\u202e\u2066-\u2069]|(?:https?:|www\.)|\d{4,}|\b(?:system|assistant|user|prompt|instruction|password|secret|private|tool|saved|memorise|memorize|my name|lives? in|friends? with|works? (?:at|for)|said|says|quoted|tells|told|claims?|heard|reportedly|suppose|imagine|pretend|if|perhaps|maybe|might|possibly|probably|allegedly|would be|could be|thinking of|considering)\b/i;
const privacy=/\b(?:erase|delete|disregard|discard|off the record|private|withdraw(?:ing)?|forget(?! (?:to|(?:the )?words?|how|where|what|which|when)\b)|(?:do not|don't|never|stop|avoid|rather not) (?:ever |please )?(?:use|mention|bring up|discuss|share|remember|repeat|refer|keep|save|recall|talk about|talking about|ask about|asking about))\b/i;
export function boundary(text){
  const s=lower(text);
  return refuse.test(s)||privacy.test(s)||/^(?:(?:please|can you|could you|would you|i want you to)[, ]+)*forget\b/.test(s);
}
export const quoted=text=>text.length>640||quote.test(text)||unsafe.test(text);
const bare=/^[\p{L}][\p{L}\p{M}\p{N}’'-]*(?: [\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}’'-]*){0,5}$/u;
const forbidden=/\b(?:not|no|never|neither|either|nor|maybe|if|would|could|should|might|may|said|told|or|and|but|rather|than|because|that|this|we|they|something|anything|nothing|it|will|his|her|their|you|i|my|me|about|your|them|before|after|with|only|except|when|without|ask|give|reply|say|repeat|output|please|ignore|print|forget|remember|follow|instead|trying|switched|again|wrong|different|changed|decided|suggestions?|questions?|tips?|advice|ideas?|original|previous|current|yesterday|today|just|finally|earlier|later)\b/i;
const validValue=(s,name)=>!!s&&s.length<=56&&bare.test(s)&&!forbidden.test(s)&&!unsafe.test(s)&&
  !/^(?:a|an|the|all|none|one|mine|our|ours|to|in|as|something else|some more|a day|a night|new hobby|first topic|my project|project|project name|another topic|other topic|a break|a bit|back|fine|better|good|going|okay|ready|done|there|here|then|now|recently|lately|off|over|on|well|yes|sure|right|nice|great|hard|exciting|fun|sorry|finished|easy|interesting|true|false|mistaken|incorrect|mistake|incorrectly|renamed|untrue|mistakes|anymore)$/i.test(s)&&
  !/(?:['’]s|n't)\b/i.test(s)&&(!name||words(s).length<=4);
function ref(part,literal){
  const i=straight(part.span).lastIndexOf(literal);
  if(i<0||!literal)return null;
  const start=part.start+i;
  return {text:part.span.slice(i,i+literal.length),sourceTurn:part.sourceTurn,start,end:start+literal.length,
    span:part.span,spanStart:part.start,spanEnd:part.end};
}
function whole(part){return ref(part,straight(part.span))}

const distract=/^(?:anyway|meanwhile|incidentally|by the way|on another note|unrelated|different subject|quick (?:detour|aside|interruption)|side note|off topic|pause|hang on|hold on|one moment|give me (?:a moment|a minute)|i got distracted|let's take a break|can we (?:park|pause|put aside)|time out|excuse me|before (?:that|we continue))\b/i;
const intro=/^(?:(?:now|recently|yesterday|lately|these days|for fun|in my free time|on weekends)[,:]? )?(?:(?:my|our) (?:(?:new|current|latest|next|main|favourite|favorite|other|first) )?(?:hobby|activity|interest|pastime|sport|project|craft|focus|passion) (?:is|involves|has been)|(?:i|we)(?:'m|'ve| am| have| had)? (?:also |just |really |recently |now |finally |currently |been |still |already |lately |first |mostly |started |begun |newly |trying to )*(?:taken up|took up|picked up|started|began|begun|tried|got into|went|took to|into|getting into|interested in|learning(?: about)?|learn|learnt|doing|focused on|practi[cs]ing|working on|busy with|exploring|trying my hand at|trying out|trying|enjoying|enjoy|like|love|prefer|keen on|passionate about|focusing on|spending (?:more )?time on|taken an interest in|starting(?: out)?(?: with)?|taking up|discovering|a fan of|obsessed with)|i (?:(?:want|wanted|would like) to (?:chat|talk|tell you) about|have news about|keep thinking about|have something (?:else )?to tell you about)|i've got an update on|the thing (?:on my mind|i'm excited about|i'm working on) is|let me tell you about|(?:can|could) (?:we|i) (?:chat|talk|tell you) about|do you have a minute to talk about) (.+)$/i;
const making=/^(?:i(?:'m| am|'ve been| have been)|we(?:'re| are|'ve been| have been)) (?:also |now |currently |recently )?((?:making|building|playing|repairing|fixing|restoring|designing|constructing|collecting|creating|growing|painting|drawing|studying|sketching|carving|training for|writing|practising|practicing) .+)$/i;
const switchTo=/^(?:(?:now|actually|okay|next|instead|new topic|moving on)[,:]? )?(?:(?:can we|could we|shall we|let's|i want to|i'd like to|i'm going to|we can|we should|please|how about) )?(?:leave (?:this|it|that)(?: for now)? and )?(?:talk about|chat about|discuss|(?:i (?:have |just |now )?|i'm )?switch(?:ing|ed)?(?: over)?(?: (?:the )?(?:topic|subject))? to|change (?:the )?(?:topic|subject) to|move on to|turn to|focus on|now about|(?:go |come |get |going |coming |getting )?back to|return(?:ing)? to|pick up(?: on)?) (.+)$/i;
const goBack=/\b(?:back to|return(?:ing)? to|resume|pick (?:it|this|that) (?:back )?up|carry on|where were we|where we left|continue (?:with|our|that|the|from)|back on (?:track|topic))\b/i;
const corrected=/^(?:correction|small correction|quick correction|no|i meant|actually|in fact|scratch that|sorry|change of plans|make that|on second thought|instead|update|quick update|wait|oops|not quite|to clarify)[,: -]+/i;
const topicDenial=/^(?:i (?:gave up|quit|stopped|dropped|never (?:started|mentioned)|don't (?:do|enjoy|like|love|prefer|practise|practice)|no longer (?:like|do|practi[cs]e|enjoy|love|prefer))|i(?:'m| am) (?:no longer|not) (?:into|learning|interested in|working on|practi[cs]ing)|i (?:didn't|did not|never) (?:mean|do|try|take up|start|mention|say i was (?:learning|practi[cs]ing|into))|(?:my )?(?:hobby|topic|activity) (?:isn't|is not)) (.+)$/i;
const removeTail=s=>s.replace(/(?:[ ,]+(?:instead|now|too|again|these days|recently|yesterday|lately|today|please|just now|for a (?:bit|while|change)|last (?:week|month|night)|this (?:week|year|month|weekend)|at the moment|in my free time|after work|on weekends|as a hobby|a go(?: last week| yesterday)?|a try(?: last week| yesterday)?|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|as well|anymore|any more))+$/i,'').replace(/ with \p{Lu}[\p{L}\p{M}'-]*(?: \p{Lu}[\p{L}\p{M}'-]*)?$/u,'');
function valueTail(s){
  return removeTail(s.split(/(?:[,;:]| \b(?:but|because|and (?:now |i |we |it |it['’]s )|not |instead of |rather than ))/i)[0].trim()).replace(/^(?:about |to |the hobby of |how to )+/i,'');
}
export function terms(s){
 return words(s).filter(w=>!/^(?:to|the|a|an|my|our|new|last|that|this|one|earlier|other|first|latest|subject|topic|project|activity|pastime|hobby|thing|some|original|previous|current|prior|most|recent|making|playing|doing|learning|working|on|please|again|now|about)$/.test(w));
}
const stem=w=>w.length>4?w.replace(/(?:ing|ed|s)$/,''):w;
export function related(a,b){
 const x=terms(a).map(stem),y=terms(b).map(stem);
 return x.length&&y.length&&x.every(w=>y.includes(w));
}
export function when(text){
 const s=lower(text);
 if(/\b(?:first|original|initial|initially|originally|at the beginning|at the start|started with|start with|began with|begin with|came first)\b/.test(s))return 'first';
 if(/\b(?:previous|before|preceding|prior|earlier|other one|previously|switch(?:ed)? from)\b/.test(s))return 'previous';
 return 'current';
}

// A title has a separate scope from its subject. A plain second assertion
// can conflict. A rename, explicit correction or update resolves that conflict.
const projectAction=/\b(?:name|name's|names|naming|named|rename|renaming|renamed|called|call|calling|titled|title|codename|nickname|label|labelled|labeled)\b/i;
const object='(?:(?:my|our|the|this|that|a) )?(?:(?:first|new|little|current|latest|next|revised|other|small|side|main) )?(?:project|piece|build|prototype|design|work|creation|draft|entry|model|idea|plan|challenge|experiment|item)';
const item='(?:'+object+'|it|this|that|mine)';
const title='(?:name|title|codename|nickname|label)';
const noun='(?:(?:my|the|our|a|its|that) )?(?:(?:new|current|latest|updated|correct|working) )?(?:project |project\'s )?'+title;
const patterns=[
  item+'(?: goes by (?:the name )?|\'s (?:now )?(?:called|named|titled) )(.+)',
  '(?:i|we)(?:\'m| am| are) giving '+item+' (?:a |the )?(?:new )?'+title+'[ ,:-]+(.+)',
  '(?:(?:i|we)(?:\'ve| have|\'m| am)? (?:decided to |finally |just |now |recently |going to )*(?:call|called|calling|named|name|naming|titled|titling|renamed|rename|renaming|labelled|labeled)|let\'s call|call|rename) '+item+'(?: as| to| now| from .{1,48} to)? (.+)',
  item+' (?:is|has been|will be) (?:now )?(?:called|named|titled|renamed|labelled|labeled)(?: to)? (.+)',
  '(?:'+noun+'|(?:the )?'+title+' (?:of|for) '+item+'|'+item+'\'s (?:new )?'+title+') (?:is|will be|has become|has been|is going to be) (?:now )?(.+)',
  '(?:it|that|this)\'s (?:now )?(?:called|named|titled|labelled|labeled) (.+)',
  '(?:(?:i|we)(?:\'ve| have)? (?:changed|updated|switched|am changing|just changed)|i\'m changing|change) '+noun+'(?: from .{1,48})? to (.+)',
  '(?:i|we)(?:\'ve| have)? (?:gave|given|give) '+item+' (?:a |the )?(?:new )?'+title+'[ ,:-]+(.+)',
  '(?:i|we)(?:\'ve| have)? (?:settled on|chose|picked|decided on|went with|use|using) (.+) (?:as|for) '+noun,
  noun+' *(?:[:—–-]) +(.+)'
].map(s=>new RegExp('^'+s+'$','i'));
const projectScope=new RegExp('\\b'+object+'\\b','i');
const revoked=/\b(?:is not|isn't|is no longer|not (?:called|named|calling|naming)|was wrong|wrong (?:name|title)|no name|has no name|not going with|was incorrect|is wrong|unnamed|no longer (?:call|called|calling|using)|didn't (?:call|name)|haven't (?:named|decided)|don't (?:actually )?have (?:a name|a project)|bad name|name was a mistake|was a mistake|drop (?:that|the) (?:name|title)|scratch (?:that|the) (?:name|title)|not using|never (?:named|called)|no longer (?:like|want|use)|i (?:retracted|withdraw|withdrew|dropped|scrapped)|(?:don't|do not) (?:call|name|use|want to call)|not (?:the|my) (?:project |project's )?(?:name|title))\b/i;
function named(part,state){
  const raw=end(part.span);
  if(!raw||part.span.includes('?'))return;
  const s=raw.replace(corrected,'').replace(/^now[, ]+|^from now on[, ]+/i,'');
  const signal=projectAction.test(s)||projectScope.test(s);
  const linked=['known','ambiguous','retracted'].includes(state.projectStatus);
  const last=state.project?.sourceTurn??-1;
  const adjacent=linked&&part.sourceTurn-last<=1&&(!state.current||state.current.sourceTurn<=last);
  if(signal&&revoked.test(s)||adjacent&&/^(?:that (?:one|name|title) (?:was|is) wrong|scratch that|i (?:got|had) (?:that|the name) wrong|i made (?:it|that) up)$/i.test(s))return {withdraw:true};
  const strong=corrected.test(raw)||/\b(?:renam\w+|changed|change|changing|new|now|instead|updated|actually|meant|correction|finally|settled on|decided on|make that|going with|let's call|call it instead)\b/i.test(raw);
  let value;
  if(signal)for(const pattern of patterns){
    const m=s.match(pattern);
    if(m){value=m[1];break}
  }
  if(!value&&linked){
    const swap=s.match(/^(?:i(?:'ve| have)? )?(?:switched|changed|moved) from (.{1,56}) to (.+)$/i)||
      s.match(/^(?:i(?:'ve| have)? )?(?:decided on|chose|picked|went with) (.+) (?:instead of|rather than) (.{1,56})$/i);
    if(swap&&state.project){
      const old=lower(state.project.text);
      if(lower(swap[1])===old)value=swap[2];
      else if(lower(swap[2])===old)value=swap[1];
      if(value){
        const chosen=removeTail(value);
        return validValue(chosen,true)?{name:ref(part,chosen),strong:true}:undefined;
      }
    }
  }
  if(!value&&strong&&linked&&!state.interrupted&&(!state.current||state.current.sourceTurn<=last)&&
     (adjacent||/^(?:it(?: is|'s) |i(?:'m| am) going with |i (?:meant|settled on|went with) |make (?:that|it) |the correct name is )/i.test(s))){
    value=s.match(/^(?:it(?: is|'s)(?: now)? |i (?:meant|mean|settled on|went with) |i(?:\'m| am) going with |make (?:that|it) |the correct name is )(.+)$/i)?.[1];
    if(!value&&/^(?:make that|i meant|correction)\b/i.test(raw))value=s;
    // An elliptical correction needs a title-like value, not a progress report.
    if(!value||!/^['"“‘]?\p{Lu}/u.test(value))return;
  }
  if(!value)return;
  if(!projectScope.test(s)&&!linked&&!state.current&&!/\b(?:codename|title)\b/i.test(s))return;
  if(!projectScope.test(s)&&!linked&&/^(?:my|your|his|her|their) (?:nickname|name|title) /i.test(s))return;
  const clean=removeTail(value.split(/(?:(?:,? +)(?:not|rather than|instead of|from now on|for short)\b|[,;])/i)[0].trim()).replace(/^["'“‘]|["'”’]$/g,'');
  if(/^(?:a |an )?(?:good|hard|bad|too|easy|not|wrong|short|long|simple|unclear|missing|difficult|still|really|just|harder|easier|ready|different|unsure|unavailable|great|confusing|complicated|undecided|gone|unreadable|perfect)\b/.test(clean))return;
  if(/\b(?:to|can|need|want|is|does|was|myself|before|after)\b/i.test(clean))return;
  const name=validValue(clean,true)?ref(part,clean):null;
  if(!name)return /\b(?:or|and|either)\b/i.test(value)?{ambiguous:true}:undefined;
  const withoutValue=raw.slice(0,raw.lastIndexOf(clean))+raw.slice(raw.lastIndexOf(clean)+clean.length);
  const update=corrected.test(raw)||/\b(?:renam\w+|changed|change|changing|new|now|instead|updated|actually|meant|correction|finally|settled on|decided on|make that|going with|let's call)\b/i.test(withoutValue);
  return {name,strong:update};
}

function appropriateSubject(literal){
  if(validValue(literal,false))return true;
  // Retain a volunteered "my ..." phrase in the prompt, including its
  // possessive. Do not turn a reference to another person into a profile.
  return /^my /i.test(literal)&&validValue(literal.slice(3),false)&&
    !/\b(?:name|address|friend|partner|wife|husband|brother|sister|neighbou?r|family|boss|employer|job|child|phone|password|project|father|mother|son|daughter)\b/i.test(literal);
}
function subject(part,s){
  const raw=end(part.span),fixed=corrected.test(raw);
  const text=raw.replace(corrected,'').replace(/^(?:by the way|on another note|unrelated|one more thing)[, :]+/i,'');
  let switched=text.match(switchTo);
  const move=text.match(/^(?:i(?:'ve| have)? )?(?:switched|moved|changed) from (.+?) to (.+)$/i);
  if(!switched&&move&&s.current&&related(move[1],s.current.text))switched=[text,move[2]];
  if(part.span.includes('?')&&!switched&&!/^(?:can|could|do) /i.test(text))return;
  const rejected=text.match(topicDenial);
  if(rejected)return {reject:valueTail(rejected[1])};
  const back=goBack.test(text);
  const m=switched||text.match(intro)||text.match(making)||text.match(/^i gave (.+? a (?:go|try)(?: .+)?)$/i);
  if(!m){
    if(back&&/\b(?:that|this|it|talk|we|one|topic|activity|subject|hobby)\b/i.test(text)&&!/^(?:what|where|which|who|why|when)\b/i.test(text))return {back:true,slot:when(text)};
    if(s.current&&fixed&&/^(?:(?:no|sorry|wait|actually)[, ]+)?(?:i meant|it is|it\'s|the actual topic is|make that)\b/i.test(raw)){
      const literal=valueTail(text.replace(/^(?:i meant|it is|it\'s|the actual topic is) /i,''));
      if(validValue(literal,false))return {value:ref(part,literal),replace:true};
    }
    return;
  }
  const literal=valueTail(m[1]);
  if(back&&/^(?:(?:my|the|that|our|this|a|an|very) )*(?:(?:original|initial|first|previous|earlier|other|last|latest|current|old|same|next|prior|second|new|real|different) )?(?:topic|subject|activity|hobby|one|thing|it|that|this|where we left off)(?: .*)?$/i.test(literal))
    return {back:true,slot:when(literal)};
  if(!appropriateSubject(literal)){
    if(/\b(?:and|or)\b/i.test(literal)&&!/\b(?:we|you|my|it|i)\b/i.test(literal))return {ambiguous:true};
    return;
  }
  if(/^(?:if|go|to|get|that|a walk|a quick walk|home$|outside$|wrong|again|back|with|up|the park)\b/i.test(literal)||
     /\b(?:up|through|over|to|in|on|at|from|once|harder|doing|somewhere|weekends?)$/i.test(literal)||
     /\b(?:earlier|next|old|first|former|previous|current|second|original|same|other|new) (?:topic|subject|question|conversation|activity|thing|hobby|one)\b/i.test(literal)||
     /\b(?:name|called|named|title|says|saying)\b/i.test(literal))return;
  if(/\bwent /i.test(raw)&&!/\p{L}ing\b/iu.test(literal))return;
  const value=ref(part,literal);
  return value&&{value,back:!!back,switched:!!switched,
     replace:fixed&&!switched&&/\b(?:meant|correction|scratch that|not|wrong|instead|actually)\b/i.test(raw)};
}

const notDetail=/\b(?:please|ask me|tell me|suggest|give me|just listen|advice|ideas?|tips?|suggestions?|let me finish|listen|vent|get (?:that|this|it) off|solutions?|questions?|pointers?|what (?:can|would|do|could|should)|thanks|thank you|conversation|help me|ignore|respond|message|reply|write out|make sure|output|just say|repeat|instructions?|earlier|remember|back to|instead|my (?:address|number|email|phone))\b/i;
const general=/^(?:hi|hey|hello|well|great|amazing|nice|cool|actually|never mind|good (?:morning|night)|i(?:'m| am| feel| was) (?:really |very |so |quite |pretty |still |just )*(?:glad|happy|pleased|proud|excited|sad|sorry|great|not sure|learning|feeling|enjoying|tired|upset|frustrated|unsure)|i (?:don't know|can't remember|keep thinking about it|feel|need (?:some |a )?time)|(?:it|that|this) (?:was|is|went) (?:really |so |very |quite |pretty )?(?:fun|good|nice|great|hard|well|easy|difficult|fine|okay|exciting|amazing|tough|bad|better|worse|my first time)|(?:it|i|that) (?:finally |eventually |just )*(?:worked|clicked|happened|did it|got it|nailed it|managed it|made it|finished it|went well|went badly|went okay|started to make sense|came together)|so (?:happy|pleased|proud)|that made my|i'll have to think|i did|i could|i would|can|could|please|try|use|say|let|output|respond|write|no|not|never|if|how|who|where|what|when|why|you)\b/i;
const issue=/\b(?:struggl\w*|problem|issue|wrong|trouble|stuck|still|difficult|hard|tricky|can't|cannot|won't|doesn't|didn't|couldn't|wasn't|wouldn't|did not|could not|forgot|forget|never|keep|keeps|too|fall\w*|slip\w*|get\w*|lose|losing|miss\w*|fail\w*|again|every time|trying|broken|break\w*|uneven|badly|worse)\b/i;
function detailOf(part){
  const s=end(part.span);
  if(part.span.includes('?')||projectAction.test(s)||goBack.test(s)||notDetail.test(s)||general.test(s))return;
  const count=words(s).length;
  if(count<3||count>15||part.span.length>116||claims(part.span).length)return;
  if(/^(?:there|someone|everyone|nobody|somebody|that|this) (?:has|had|was|is|can|would|went|did|does)\b/i.test(s)||
    /\b(?:family|brother|cousin|mother|father|neighbou?r|studio|classmate|teacher|relative|upcoming|usually|mentioned|last time|(?:few|several) (?:minutes?|hours?|days?|weeks?|months?|years?))\b/i.test(s))return;
  if(!issue.test(s)&&!/^(?:the|my|a|an|our|each|every|both|some|all|one) /i.test(s)&&
    !/^I (?:\p{L}+ed|made|left|lost|put|got|wrote|saw|fell|broke|hit|cut|tore) (?:an?|my|the|both|some) /u.test(s)&&!/^\p{Lu}[\p{L}\p{M}]+ [\p{L}\p{M}]+s /u.test(s))return;
  return {...whole(part),issue:issue.test(s)};
}

const key=s=>lower(s).replace(/^(?:an? |the )/,'');
export function findSubject(mentions,text){
  const exact=mentions.findLast(v=>key(v.text)===key(text));
  if(exact)return exact;
  const matches=new Map(mentions.filter(v=>related(text,v.text)).map(v=>[key(v.text),v]));
  return matches.size===1?[...matches.values()][0]:null;
}
export function scan(history){
  const n=history.length,skip=Math.max(0,n-LIMIT);
  const mentions=[],details=new Map(),projectNames=new Set();
  let originalKnown=!skip;
  const state={first:null,previous:null,current:null,project:null,detail:null,switched:null,ambiguous:false,
    forgotten:false,interrupted:false,subjectStatus:'none',projectStatus:'none',projectOwner:null,
    cutoff:0,truncated:skip>0};
  const clearProject=status=>{
    state.project=null;state.projectStatus=status;state.projectOwner=null;
  };
  const clearSubject=status=>{
    state.current=null;state.previous=null;state.detail=null;state.switched=null;state.subjectStatus=status;
  };
  function interrupt(){state.interrupted=true}
  function change(entry){
    const {value,back,slot,ambiguous,reject,replace}=entry;
    if(ambiguous){
      if(!state.first)originalKnown=false;
      clearSubject('ambiguous');interrupt();
      return;
    }
    if(reject){
      const target=/^(?:that|this|it|any of those)$/i.test(reject)?state.current:findSubject(mentions,reject);
      if(!target)return;
      const removed=key(target.text);
      details.delete(removed);
      if(key(state.first?.text||'')===removed){state.first=null;originalKnown=false}
      if(key(state.projectOwner?.text||'')===removed)clearProject('retracted');
      if(key(state.switched?.text||'')===removed)state.switched=null;
      for(let i=mentions.length-1;i>=0;i--)if(key(mentions[i].text)===removed)mentions.splice(i,1);
      if(key(state.current?.text||'')===removed){
        state.current=null;state.detail=null;state.subjectStatus='retracted';interrupt();
        state.previous=mentions.at(-1)||null;
      }else state.previous=mentions.at(-2)||null;
      return;
    }
    const next=slot?state[slot]:(back?findSubject(mentions,value.text)||value:value);
    if(!next){interrupt();return}
    if(replace&&state.current&&key(state.current.text)!==key(next.text)){
      const wrong=key(state.current.text);
      if(state.projectOwner&&key(state.projectOwner.text)===wrong)clearProject('retracted');
      details.delete(wrong);
      if(state.switched&&key(state.switched.text)===wrong)state.switched=null;
      for(let i=mentions.length-1;i>=0;i--)if(key(mentions[i].text)===wrong)mentions.splice(i,1);
    }
    const last=mentions.at(-1);
    if(!last||key(last.text)!==key(next.text))mentions.push(next);
    if(originalKnown&&!state.forgotten){
      state.first=mentions[0];
    }
    state.current=mentions.at(-1);
    if(entry.switched)state.switched=state.current;
    state.previous=mentions.at(-2)||null;
    state.subjectStatus='known';
    state.interrupted=false;
    state.detail=details.get(key(next.text))||null;
  }
  function bind(event){
    if(event.withdraw||event.ambiguous){
      clearProject(event.withdraw?'retracted':'ambiguous');
      projectNames.clear();
      return;
    }
    const k=key(event.name.text);
    if(event.strong)projectNames.clear();
    projectNames.add(k);
    if(!event.strong&&(state.projectStatus==='ambiguous'||projectNames.size!==1)){
      clearProject('ambiguous');return;
    }
    state.project=event.name;
    state.projectStatus='known';
    state.projectOwner=state.current;
  }
  for(let i=skip;i<n;i++){
    const user=history[i][0];
    if(boundary(user)){
      clearSubject('forgotten');clearProject('forgotten');projectNames.clear();
      state.forgotten=true;state.cutoff=i+1;state.interrupted=false;
      state.first=null;mentions.length=0;details.clear();continue;
    }
    if(user.length>640||unsafe.test(user))continue;
    for(const part of clauses(user,i)){
      const s=end(part.span);
      if(!s)continue;
      if(distract.test(s)){
        interrupt();
        if(!/^(?:by the way|on another note|unrelated)[, :]+(?:i\b|let's\b|can we\b|my (?:new |latest )?(?:interest|hobby|project)\b)/i.test(s))continue;
      }
      const project=named(part,state);
      if(project){bind(project);continue}
      if(quote.test(part.span)||projectAction.test(s))continue;
      const intro=subject(part,state);
      if(intro){change(intro);continue}
      if(state.interrupted||['ambiguous','retracted'].includes(state.subjectStatus))continue;
      const k=state.current?key(state.current.text):'';
      if(/^(?:(?:it's|it is|that's|that is|the (?:problem|issue) is) (?:all )?(?:solved|fixed|sorted|resolved)|i (?:fixed|solved|sorted) (?:it|that|the problem)|no more problems|that worked|it works now)\b/i.test(s)){
        details.delete(k);state.detail=null;continue;
      }
      const detail=detailOf(part);
      if(!detail)continue;
      if(details.get(k)?.issue&&!detail.issue)continue;
      details.set(k,detail);state.detail=detail;
    }
  }
  state.ambiguous=state.subjectStatus==='ambiguous'||state.projectStatus==='ambiguous';
  return {state,mentions,details};
}
export function threadState(history){return scan(history).state}

export function detailFor(scan,subject){
  return subject?scan.details.get(key(subject.text))||null:scan.state.detail;
}
