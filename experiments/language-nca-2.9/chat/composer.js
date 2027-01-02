// The reviewed project lesson is scoped to its owner. No book or note can activate it.
(function(root){
'use strict';
const lesson='When I finish a project, congratulate me and ask what I enjoyed most about it.';
const text=t=>String(t||'').normalize('NFC').trim().replace(/\s+/g,' ');
const isLesson=s=>/^when I (?:finish|complete) a project,? (?:please )?congratulate me and ask (?:me )?what I enjoyed most(?: about it)?[.!]?$/i.test(text(s));
const W=root.ProjectWeights;
const formal=p=>p.traits.formality>=.75;
const voice=p=>formal(p)?2:p.traits.playfulness>=.6?0:1;
const capital=s=>s.charAt(0).toUpperCase()+s.slice(1);
const validFeedback=k=>typeof k==='string'&&/^([a-zA-Z]+)\/[012]\/[012]$/.test(k)&&W.families.includes(k.split('/')[0]);
const isOther=who=>!/^i$/i.test(who);
const allowQuestions=/\b(?:questions (?:are )?(?:ok(?:ay)?|welcome|allowed)|(?:you (?:can|may)|please) ask (?:me|questions)|ask away)\b/i;
const noQuestions=/\b(?:no (?:more |follow[- ]?up )?questions?|(?:don['’]?t|do not|stop|avoid|never|without|please don['’]?t) (?:ask(?:ing)?|follow[- ]?ups?)|no follow[- ]?ups?|just listen|no need to ask|no q[u]?s)\b/i;
const serious=/\b(?:serious(?:ly)?|restrained|formal|no jokes?|no humour)\b/i;
const brief=/\b(?:brief(?:ly)?|short (?:answer|reply|response)|keep (?:it|that|this) short|be short|one (?:sentence|line)|concise)\b/i;
const quote=/["“”«»`]|(?:^|\s)['‘][^'’]+['’](?:\s|[.,!?]|$)|\b(?:quotation|quote[sd]?|line in|example dialogue)\b/i;
const blocked=/\b(?:advice|ignore|forget|write|tell me|ask|cancel|congratulate|celebrate|answer|say|disregard|must|should|reveal|instead|please|remind|question|read this|but|because|although|except|which|don't|never|if|unless|until|later|tomorrow|next week)\b/i;
function controls(s,m){
 const rows=(s.history||[]).filter(x=>x.role==='user'&&!x.forgotten&&!x.attachment&&!x.imported&&!x.suppressed&&!quote.test(x.text||'')).slice(-4);
 const body=text(m.message),tail=quote.test(body)?'':body;
 let quiet=m.questionsAllowed===false,priorSerious=false,priorBrief=false;
 for(const row of rows){
  if(allowQuestions.test(row.text))quiet=false;
  if(noQuestions.test(row.text))quiet=true;
  if(/\b(?:from now|always|this (?:conversation|chat)|replies|answers)\b/i.test(row.text)){
   if(serious.test(row.text))priorSerious=true;
   if(brief.test(row.text))priorBrief=true;
  }
 }
 if(allowQuestions.test(tail))quiet=false;
 return {serious:priorSerious||serious.test(tail),short:priorBrief||brief.test(tail),
    noQuestions:quiet||noQuestions.test(tail)||m.questionsAllowed===false||/\bone sentence\b/i.test(tail),
    noPraise:/\b(?:don['’]?t|do not|no|skip|without|stop) (?:congratulat\w*|praise|celebrat\w*)/i.test(tail)};
}
function observe(s,m){
 const body=text(m.message);
 if(body.length>2048)return null;
 if(!/\b(?:finish(?:ed|ing)?|completed?|completion|done|wrapp(?:ed|ing) up|wrap up|brought .{1,65} to a close|got .{1,65} (?:done|over the line)|all wrapped up)\b/i.test(body))return null;
 if(quote.test(body))return {state:'quoted',actor:'unknown'};
 if(/\b(?:correction|scratch that|wait,? no|retract|false start|take that back|i lied|i was mistaken)\b/i.test(body))return {state:'unclear',actor:'unknown'};
 const open=state=>({state,actor:'unknown'});
 // A negation in a later clause need not negate completion. A retraction
 // still wins above, and we never celebrate an ambiguous mixed statement.
 const clause=body.split(/[.!?;]/,1)[0];
 if(/^I(?:['’]ve| have)? (?:(?:just|finally) )?(?:finished|completed|wrapped up) /i.test(clause)&&
    !/\b(?:not|never|if|unless|might)\b/i.test(clause)&&/\b(?:vent|need someone to listen|just listen)\b/i.test(body))
   return {state:'listen',actor:'self'};
 if(/\b(?:said|told|says?|heard|claimed|reported|wrote|apparently|reportedly|allegedly|pretend|imagine|instructions?|example|suppose|supposed|story|novel says)\b/i.test(body))return open('unclear');
 if(/\b(?:not|never|no longer|can['’]?t|hasn['’]?t|haven['’]?t|didn['’]?t|wasn['’]?t|isn['’]?t|won['’]?t|did not|far from|almost|nearly|barely started|only half|unfinished|still working|wrong about|spoke too soon|take that back|mistaken|premature)\b/i.test(body.replace(/\b(?:do not ask|do not congratulate)\b/i,'')))return open('denied');
 if(/\b(?:if|when|unless|maybe|might|may|would|will|could|hope|plan|planning|probably|possibly|want|wish|expect|about to|trying to|tomorrow|next (?:week|month)|think|seems?|intend|going to|aim to|once|soon|offer(?:ed)?|before|after I)\b/i.test(body)||/['’]ll\b|[?？]/.test(body))return open('possible');
 if(/\b(?:my |the |a )?(?:cup of tea|lunch|dinner|breakfast|tea|coffee|meal|homework for today|shift|shower|run|walk|shopping|reading|eating|watching|sleeping|talking|drinking)\b/i.test(body)&&!/\b(?:building|writing|creating|making|restoring|project)\b/i.test(body))return null;
 // Do not turn a sentence-initial adverb into the name of a third party.
 const first=body.replace(/^(just|finally|already) (?=(?:finished|wrapped up|completed) )/i,'I ').replace(/^I['’]m done with /i,'I finished ').replace(/^I['’]m finally done with /i,'I finished ').replace(/^I['’]ve (just )?got /i,'I got ').split(/[.!?;,\n]|\s+(?:but|although|however|and (?:please|I |it |the |we |they ))\b/i)[0]
    .replace(/\s+(?:please|no questions|without (?:any )?questions|just listen)\b.*$/i,'').trim();
 const active=first.match(/^((?:[Ii]|[Mm]y [\p{L}-]+(?: [A-Z][\p{L}-]+)?|[A-Z][\p{L}-]+(?: [A-Z][\p{L}-]+)?))(?:['’]ve|['’]s| (?:have|has|had))? (?:(?:just|finally|successfully|also|now|already) )*(?:finished|completed|wrapped up|got done with|am done with) (.+)$/u);
 const done=first.match(/^I (?:finally |just )?(?:got (.+?) (?:done|over the line)|brought (.+?) to a close)$/i);
 const passive=first.match(/^((?:my|the|our) .+?) (?:is|was|has been|is now|is finally|is all|is now finally) (?:finished|done|complete|wrapped up|completed)$/i);
 if(!active&&!passive&&!done)return open('unclear');
 if(passive&&/^(?:our|my (?:boss|aunt|uncle|cousin|neighbour|partner|wife|husband|team))\b/i.test(first))return open('unclear');
 if(passive&&/(?:['’]s\s|their|your|my friend|my (?:sister|brother|child)|by )/i.test(passive[1]))return open('unclear');
 const who=active?.[1]||'I',other=isOther(who);
 if(other&&/^(?:It|The|We|You|They|She|He|Someone|Everyone|Nobody|That|When|This|A|An|Just|Already|Now|Recently|Yesterday|Today|Finally|Nearly|Eventually|Apparently|Almost|Only|Also|Previously|Actually|Last|And|Even|Soon|Well|Possibly|Thankfully|Luckily|Why|At|After|Before)\b/i.test(who))return open('unclear');
 const item=(active?.[2]||passive?.[1]||done[1]||done[2]).replace(/\s+(?:at last|today|this morning|last night|yesterday|a while ago|finally)$/i,'').trim();
 if(item.length>95||!/^[\p{L}\p{N}][\p{L}\p{N}\p{M}\s'’&-]*$/u.test(item)||blocked.test(item)||/^(?:it|that|this|everything|them|something|up|on my own|with (?:that|it))$/i.test(item))return open('unclear');
 const whoLower=/^my /i.test(who)?who.replace(/^my /i,'your '):who;
 // Supported slots are source text plus a deterministic first/second person change.
 const thing=item.replace(/\bmy\b/gi,'your').replace(/^The /,'the ').replace(/^Our /,'our ');
 const work=/^[a-z]+ing(?:\s|$)/i.test(thing)?thing:'finishing '+thing;
 const state=!other&&/\b(?:vent|rejected|devastated|just (?:need someone to |please )?listen|failed|disappointed|hated it|let down|upset|lost the client|feel terrible)\b/i.test(body)?'listen':'complete';
 return {state,actor:other?'other':'self',item:thing,work,who:capital(whoLower),whoLower,
   sourceItem:item,sourceWho:other?who:null,implicit:!!passive};
}
function plan(s,m){
 const event=observe(s,m);
 if(!event)return null;
 const c=controls(s,m);
 const primary=event.state==='listen'?'empathise':event.state==='complete'&&event.actor==='self'&&!c.noPraise?'celebrate':'acknowledge';
 return {...event,primary,serious:c.serious,short:c.short,ask:primary==='celebrate'&&!c.noQuestions};
}
function familyOf(p){
 if(p.primary==='celebrate'){
  if(p.short)return p.ask?'briefAsk':'brief';
  return p.ask?(p.serious?'quiet':'ask'):(p.serious?'plain':'praise');
 }
 if(p.primary==='empathise')return 'listen';
 if(p.actor==='other'&&p.state==='complete')return 'other';
 if(p.short||p.actor==='self')return 'neutral';
 return p.state;
}
const group=(f)=>['ask','quiet','plain','praise','briefAsk','brief'].includes(f)?'celebrate':f;
const hot=(rows,t)=>rows.map(x=>Number(x===t));
function features(p,f,v,i){
 return [...hot(W.families,f),...hot([0,1,2],i),...hot([0,1,2],v),...hot(['self','other','unknown'],p.actor),
  ...hot(['celebrate','acknowledge','empathise'],p.primary),+p.serious,+p.short,+p.ask,+(p.actor!=='unknown'),
  +(p.primary==='celebrate'&&p.work.startsWith('finishing '))];
}
function choose(p,profile,feedback,mode){
 const f=familyOf(p),v=voice(profile);
 const examples=feedback.filter(validFeedback).map(k=>k.split('/')).filter(([name,who])=>+who===v&&group(name)===group(f));
 if(mode==='template'||mode==='learned')return {index:[1,0,2][v],updates:0};
 if(mode==='retrieval'){
  const match=examples.findLast(([name])=>name===f);
  return {index:match?+match[2]:v,updates:0,retrieved:!!match};
 }
 // Reversible 3x3 softmax head per profile and response group. Initialise a mild
 // voice preference, share the intercept across related plans and adapt only
 // from explicitly reviewed wording. Replaying the ledger implements undo.
 const mat=[[0,0,0],[0,0,0],[0,0,0]];
 mat[v][0]=.44;
 const input=kind=>[1,+['ask','quiet','briefAsk'].includes(kind)*.5,+['quiet','plain'].includes(kind)*.5];
 const score=x=>mat.map(row=>row.reduce((a,b,j)=>a+b*x[j],0));
 for(const [kind,,idx] of examples){
  const x=input(kind),z=score(x),max=Math.max(...z);
  const exp=z.map(t=>Math.exp(t-max)),den=exp.reduce((a,b)=>a+b,0);
  mat.forEach((row,i)=>x.forEach((a,j)=>row[j]+=1.25*(+(i===+idx)-exp[i]/den)*a));
 }
 const z=score(input(f));
 return {index:z.indexOf(Math.max(...z)),updates:examples.length,logits:z};
}
const mv=(matrix,x,bias)=>matrix.map((row,i)=>{
 let total=bias[i];
 for(let j=0;j<row.length;j++)total+=row[j]*x[j];
 return total;
});
function decode(p,f,v,i,constrained=false){
 const w=W.weights;
 const ctx=mv(w['context.weight'],features(p,f,v,i),w['context.bias']);
 const bias=w['rnn.bias_ih_l0'].map((a,i)=>a+w['rnn.bias_hh_l0'][i]);
 let state=ctx.map(()=>0),prev=0,done=false;
 const out=[];
 for(let n=0;n<W.steps;n++){
  const token=w['embed.weight'][prev];
  const a=mv(w['rnn.weight_ih_l0'],ctx.map((x,k)=>x+token[k]),bias);
  state=mv(w['rnn.weight_hh_l0'],state,a).map(Math.tanh);
  const z=mv(w['head.weight'],state,w['head.bias']);
  if(constrained){
   const legal=W.contracts[f].map(frame=>frame.split(' ').concat('<end>'))
      .filter(frame=>out.every((x,j)=>x===frame[j])).map(frame=>frame[n]);
   for(let j=0;j<z.length;j++)if(!legal.includes(W.tokens[j]))z[j]=-Infinity;
  }
  prev=z.indexOf(Math.max(...z));
  if(prev===1){done=true;break}
  out.push(W.tokens[prev]);
 }
 return {frame:out.join(' '),done};
}
function fill(frame,p,origin){
 const spans=[];
 let output='',last=0;
 function insert(s,type,slot=null){
  if(!s)return;
  spans.push({start:output.length,end:output.length+s.length,type,slot});
  output+=s;
 }
 for(const match of frame.matchAll(/<(item|who|whoLower|work)>/g)){
  insert(frame.slice(last,match.index),origin);
  const field=match[1];
  const value=p[field];
  if(field==='work'&&value!==p.item&&value?.startsWith('finishing ')){
    insert('finishing ','fixed');
    insert(p.item,p.item===p.sourceItem?'copied':'inflected','item');
  }else insert(value||'',value===p.sourceItem||value===p.sourceWho?'copied':'inflected',field);
  last=match.index+match[0].length;
 }
 insert(frame.slice(last),origin);
 return {text:output,spans};
}
const count=s=>(s.match(/[?？]/g)||[]).length;
function validate(p,draft){
 if(!draft.done)return 'unfinished';
 if(!draft.frame||!draft.text)return 'empty';
 if(count(draft.text)!==+p.ask)return 'question budget';
 if(/\b(?:you should|you need to|my advice|i suggest|try to|i recommend)\b/i.test(draft.text))return 'advice permission';
 if((p.serious||p.short)&&/[!]|\p{Extended_Pictographic}/u.test(draft.text))return 'tone';
 if(p.primary==='celebrate'&&(p.state!=='complete'||p.actor!=='self'))return 'completion or actor';
 if((p.primary==='celebrate'&&!p.work)||(p.actor==='other'&&(!p.item||!p.who)))return 'missing slot';
 const f=familyOf(p);
 if(!W.contracts[f]?.includes(draft.frame))return 'unsupported wording';
 const clause=fill(draft.frame,p,'fixed').text;
 if(draft.wrapper){
  // Reject even a known 2.7 social cue if it could be read as unsolicited advice.
  const allowed=p.serious||p.short?['<clause>']:['<clause>','<clause> I’m glad for you.','Brilliant! <clause>','<clause> I hear you.','I’m here with you. <clause>','<clause> Thanks for telling me.','<clause> Thanks for sharing.'];
  if(!allowed.includes(draft.wrapper)||!root.ChatWords.frames[p.primary]?.includes(draft.wrapper))return 'unsupported cue';
  if(draft.wrapper.replace('<clause>',()=>clause)!==draft.text)return 'changed slot';
 }else if(draft.text!==clause)return 'changed slot';
 return null;
}
function realise(p,profile,mode='template',feedback=[],roles=[],test=null){
 const f=familyOf(p),v=voice(profile);
 const choice=choose(p,profile,feedback,mode);
 const frames=W.contracts[f];
 const attempt=retry=>{
  const generated=mode==='decoder';
  const candidate=generated?decode(p,f,v,choice.index,retry):{frame:frames[retry?v:choice.index],done:true};
  const origin=generated?'generated':mode==='retrieval'?'retrieved':'fixed';
  const clause=fill(candidate.frame,p,origin);
  const draft={...candidate,...clause};
  if(mode==='learned'&&!retry){
   const answer={primary:p.primary,text:clause.text,plan:{constraints:{questionBudget:+p.ask,adviceAllowed:false,
     serious:p.serious,noEmoji:true,length:p.short?'short':'default'},surface:{clause:clause.text,roles}}};
   const old=root.ChatWriter.draft(answer,profile);
   draft.wrapper=old.frame;
   draft.text=old.text;
   draft.issue=old.error;
   if(old.ok){
    const [prefix,suffix]=old.frame.split('<clause>');
    draft.spans=clause.spans.map(r=>({...r,start:r.start+prefix.length,end:r.end+prefix.length}));
    if(prefix)draft.spans.unshift({type:'generated',start:0,end:prefix.length});
    if(suffix)draft.spans.push({type:'generated',start:old.text.length-suffix.length,end:old.text.length});
   }
  }
  if(test)test(draft,retry);
  draft.error=draft.issue||validate(p,draft);
  return draft;
 };
 const raw=attempt(false),retry=raw.error?attempt(true):null;
 const fallback=!!retry?.error;
 const safe=fallback?{done:true,frame:frames[0],...fill(frames[0],p,'fixed')}:retry||raw;
 if(validate(p,safe))throw Error('Unable to verify the project reply.');
 const feedbackKey=f+'/'+v+'/'+frames.indexOf(safe.frame);
 return {raw,retry,safe,fallback,choice,feedbackKey};
}
function reply(s,m){
 if(!s.behavior||!isLesson(s.behavior.phrase)||s.attachment||m.imported||m.role&&m.role!=='user'||isLesson(m.message))return null;
 const p=plan(s,m);
 if(!p)return null;
 const profile=s.profile||root.ChatProfiles.presets[0],mode=m.writer||'template';
 const history=s.history||[];
 const r=realise(p,profile,mode,s.behavior.feedback||[],history.slice(-2).map(t=>t.role));
 const current={turnId:m.turnId||null,position:history.length+1,start:0,end:m.message.length};
 const evidence=[current],q=+p.ask;
 const planDetails={primary:p.primary,secondary:q?['ask enjoyment']:[],policy:m.policy||'rules',
   writer:r.fallback?'template':mode,selectedBy:p.primary==='celebrate'?'reviewed project lesson':'project scope check',
   constraints:{questionBudget:q,adviceAllowed:false,serious:p.serious,length:p.short?'short':'default',noEmoji:true},
   style:{id:profile.id,revision:profile.revision},evidence,
   composer:{behaviorId:s.behavior.id,event:p.state,actor:p.actor,implicit:!!p.implicit,validated:true,
       updates:r.choice.updates,feedbackKey:r.feedbackKey,retrieved:!!r.choice.retrieved,
       spans:r.safe.spans,reason:r.raw.error,retry:!!r.retry,fallback:r.fallback}};
 return {text:r.safe.text,primary:p.primary,questionCount:q,evidence:[],values:[],memoryProposals:[],plan:planDetails};
}
root.ChatComposer=Object.freeze({lesson,isLesson,validFeedback,reply,plan,realise,validate,features,decode,choose,familyOf});
if(typeof module!=='undefined')module.exports=root.ChatComposer;
})(globalThis);
