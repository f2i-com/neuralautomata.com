// Secondary grammar for scoped assertions. Named quantities are never pooled.
// The normalized records go through the same comparison and permission checks.
(function(root){
'use strict';
const canonical=s=>s.replace(/\bnoon\b/g,'12 pm').replace(/\bmidnight\b/g,'12 am')
 .replace(/\bfall short of\b/g,'below').replace(/\b(?:is at|at) (?=\d{1,2}(?::\d\d)? (?:am|pm) or )/g,'exactly ')
 .replace(/\b(?:or fewer|or earlier)\b/g,'or less').replace(/\b(?:or later)\b/g,'or more')
 .replace(/\b(?:degrees? )?(?:celsius|centigrade)\b/g,'c').replace(/\b(?:degrees? )?fahrenheit\b/g,'f')
 .replace(/\b(?:minus|negative) (\d+)/g,'-$1').replace(/\b(?:per cent|percent)\b/g,'%')
 .replace(/\b(?:less|fewer|lower|colder|cooler) than\b/g,'below').replace(/\b(?:more|higher|greater|warmer|hotter) than\b/g,'above')
 .replace(/\bno above\b/g,'at most').replace(/\bno below\b/g,'at least')
 .replace(/\b(?:a time |right )?(earlier than|before)\b/g,'below').replace(/\b(?:a time |right )?(later than|after)\b/g,'above')
 .replace(/\b(?:under|beneath)\b/g,'below').replace(/\b(?:over|exceeds?)\b/g,'above')
 .replace(/\b(?:falls? to|drops? to|down to|gets? to|reaches?|hits?|equals?)\b/g,'exactly')
 .replace(/\b(i|we)'ve\b/g,'$1 have').replace(/\s+/g,' ').trim();
const trim=s=>s.replace(/^(?:(?:the|my|a|an|our|this|whole|entire|final|making|building|writing|creating|doing|painting|assembling|editing) )+/,'').replace(/ (?:appointment|project|meeting)$/,'').trim();
function project(s){
 const p=/^(i|we|our team) (?:(?:have|has|finally|just|now|already|successfully) ){0,3}(?:finish(?:ed)?|complet(?:e|ed)|wrap(?:s|ped)? up|get to the end of|got to the end of) (.+)$/.exec(s);
 if(p){
  const object=trim(p[2].replace(/, (?:including|with) .+$/,''));
  if(!object||/\b(?:not|except|almost|but|if|unless|when|and|whether|before|until)\b/.test(object))return;
  return {actor:p[1],object};
 }
}
const exclusions=/[?"“”]|\b(?:sample|reportedly|fictional|allegedly|rumour|story|copied|pretending|reported|according to|uncertain)\b|(?:^| )'(?:i|we|the)\b|\b(?:not|no longer|didn't|never|might|will|won't|probably|would|wasn't|did not|if|unless|could|maybe|imagine|yesterday|tomorrow|apparently|heard|said|says?|quoted?|claims?|told|guess|dream|hypothetical|almost|suppose|thought|according|example|pretend|unsure|think|wish|might've|failed to|planning)\b/;
const number='(-?\\d{1,6}(?:\\.\\d{1,3})?(?::\\d\\d)?(?:\\s*(?:°?[cf]\\b|(?:am|pm)\\b|%|(?:out of |/\\s*)\\d+))?|zero|one|two|three|four|five|six|seven|eight|nine|ten)';
function bind(condition){
 const s=canonical(condition.replace(/^i tell you (?:that )?/,'').replace(/^it turns out /,'').replace(/ (?:today|tonight)$/,'')
  .replace(/^i (?:end up with|book|snag|get) (?:an? |my )?(.+ (?:test|appointment|meeting|haircut)) /,'my $1 ')
  .replace(/^i'm down to /,'i have exactly ').replace(/^i've got /,'i have '));
 if(exclusions.test(s))return;
 const p=project(s);
 if(p)return {metric:'project',actor:p.actor,subject:p.object,op:'eq',base:{n:1,d:null,unit:'completion'}};
 let booked=/^(i|we) (?:have )?book(?:ed)? (?:my |the |a |our )?(.+?)(?: appointment| meeting)$/.exec(s);
 let cancelled=/^(?:the )?([a-z -]+) cancels? (?:my |the |our )?(.+)$/.exec(s);
 if(booked||cancelled){
  const [,actor,subject]=booked||cancelled;
  return {actor,subject:trim(subject),metric:'booking',base:{n:1,d:null,unit:booked?'booked':'cancelled'},op:'eq'};
 }
 // A change in temperature is a measurement in its own right. Never compare
 // the latest absolute temperature against the size of a requested rise or fall.
 const delta=/^(?:my |our |the )?([a-z -]{1,40}?)(?:'s)?(?: temperature)? (warms up|warmed up|rises|falls|drops|cools down|cools) by (at least|above|at most|below|exactly) (\d+(?:\.\d+)?) ?°?([cf])$/.exec(s);
 const at=/^it gets (at least|above|at most|below|exactly) (\d+(?:\.\d+)?) ?°?([cf]) (cooler|warmer) (?:in|at|on) (?:my |the |our )?([a-z -]+)$/.exec(s);
 if(delta||at){
  const [,subject,action,word,n,unit]=delta||['',at[5],at[4],at[1],at[2],at[3]];
  return {metric:'temperature',subject,actor:'user',delta:/^(cool|drops|falls)/.test(action)?-1:1,
   base:{n:+n,unit:unit.toUpperCase(),d:null},op:({above:'gt',below:'lt','at least':'ge','at most':'le',exactly:'eq'})[word]};
 }
 if(/\b(?:by|warmer|cooler)\b/.test(s))return;
 const match=new RegExp('^(.{1,100}?) (above|below|at least|at most|exactly) '+number+'(.*)$').exec(s);
 if(!match)return;
 const [,head,word,n,extra]=match;
 let op=({above:'gt',below:'lt','at least':'ge','at most':'le',exactly:'eq'})[word];
 const suffix=extra.trim().replace(/\bor (?:more|higher|above|later)\b/,()=>{op='ge';return ''})
 .replace(/\bor (?:less|lower|fewer|below|earlier)\b/,()=>{op='le';return ''}).trim();
 const metric=/\b(?:temperature|thermometer|temp)\b/.test(head)||/[cf]$/.test(n)?'temperature':
 /(?:pm|am|:\d\d)$/.test(n)||/\b(?:meeting|appointment)\b/.test(head)?'appointment':
 /\b(?:stock|supplies|inventory|spares|left|units|we have|i have|we've got|we get down|down to)\b/.test(head+' '+suffix)||/ (?:packs|boxes|bottles|bags) of /.test(' '+suffix)?'inventory':'score';
 let subject,actor='user';
 if(metric==='temperature'){
  const loc=head.match(/\b(?:in|on|at|of|for) (?:the |my |our )?(.+?)(?: (?:gets|goes|reads|falls|drops|is|rises|hits))?$/);
  subject=loc?.[1]||head.replace(/^(?:the|my|our) /,'').replace(/(?:^| )(?:temperature|temp|thermometer|reading|falls|is|drops|goes|reads|gets|rises)\b/g,'').trim();
 }else if(metric==='appointment'){
  subject=head.replace(/^(?:i |we )?(?:(?:move|change|reschedule) )?(?:the |my |our )?/,'').replace(/\b(?:appointment|meeting|is|to|moves|gets|starts|time|falls)\b/g,'').replace(/\s+/g,' ').trim();
 }else if(metric==='inventory'){
  subject=(head.match(/stock of (.+?)(?: falls| is| goes| drops)?$/)?.[1]||suffix)
    .replace(/(?: left)?(?: in (?:stock|inventory))?$/,'').replace(/^units?$/,'');
  if(!subject&&!/\b(?:stock|inventory)\b/.test(head))return;
 }else{
  if(!/^(?:i (?:score|get|manage|bowl|earn|receive)|my (?:score|result)|the score)\b/.test(head))return;
  subject=suffix.replace(/^(?:points?|marks?)\b/,'').trim().replace(/^(?:in|on|for|at) /,'');
  if(/\bbowl\b/.test(head))subject='bowling';
 }
 const base=ChatGuard.measure(n,metric);
 if(!base||!subject||!/^[a-z0-9][a-z0-9 -]{0,55}$/.test(trim(subject)))return;
 return {actor,subject:trim(subject),base,metric,op};
}
function parse(s){
 if(s.length>380||/["“”]|\b(?:said|says|told|pretend|example|quote|suppose|what if|never|don't|instead|might|suggested|do not)\b/.test(s))return;
 let m=/^(?:if|when|once) (.+?),? (?:please )?ask (?:me )?(.+)$/.exec(s);
 let post=/^(?:when i tell you [^,]+, )?(?:please )?ask (?:me )?(.+?) if (.+)$/.exec(s);
 if(post)m=[s,post[2],post[1]];
 if(!m||!m[1]||/\b(?:ask|remind|say)\b/.test(m[1]))return;
 const anchor=/^when i tell you (?:my|the) ([a-z0-9 -]{1,45}) score, /.exec(s);
 const spec=anchor&&post?bind(m[1].replace(/^i (?:scored|get|got) /,'i score ')+' in '+anchor[1]):bind(m[1]);
 if(!spec)return;
 return {...spec,q:m[2],mode:'fixed',named:true};
}
function observe(text,r){
 if(text.length>300||exclusions.test(text))return;
 const sentences=text.split(/[.!]\s+(?=[a-z])/);
 const hits=[];
 if(r.delta){
  if(!new RegExp('(?:^| )'+r.subject+'(?:[., ]|$)').test(text))return;
  const samples=[...canonical(text).matchAll(/(-?\d+(?:\.\d+)?)\s*°?([cf])\b/g)];
  if(samples.length!==2||samples[0][2]!==samples[1][2]||!/\b(?:from|was)\b.*\b(?:to|now)\b/.test(text))return;
  const [from,to]=samples.map(x=>+x[1]);
  return {subject:r.subject,metric:r.metric,value:{n:r.delta*(to-from),unit:samples[0][2].toUpperCase(),d:null,from,to}};
 }
 for(let phrase of sentences){
  const s=canonical(phrase.replace(/^well, /,'').replace(/^the results are in and /,'').replace(/^i came away from (.+) with (\d+ points?)$/,'i got $2 at $1')
   .replace(/^i've got /,'i have ').replace(/^my (.+) score was (.+)$/,'i got $2 at $1')
   .replace(/^my (.+) is booked for /,'my $1 is at ').replace(/^i'm (?:all )?done (?:building|making|writing|editing) /,'i finished ')
   .replace(/^(?:(?:update|this time|now|after the delivery|today)[,:]? )/,'')
   .replace(/ (?:now|today|tonight|this morning|this afternoon|this evening)$/,'').replace(/^(?:i|we) managed to book /,'i booked '));
  const {metric,subject,actor}=r;
  if(!s||!subject)continue;
  let value;
  if(metric==='project'){
   const p=project(s);
   const passive=/^(?:my|the) (.+?) (?:is|has been) (?:now )?(?:finished|completed|done|complete)$/.exec(s);
   if((p?.actor===actor&&p.object===subject)||(passive&&actor==='i'&&trim(passive[1])===subject))value={n:1,d:null,unit:'completion'};
  }else if(metric==='booking'){
   const a=/^(?:the )?([a-z -]+?)(?: just called and)? (?:has )?(cancelled|canceled|booked) (?:my |the |our |a )?(.+)$/.exec(s);
   if(a&&a[1]===actor&&trim(a[3])===subject)value={n:1,d:null,unit:a[2]==='booked'?'booked':'cancelled'};
  }else if(metric==='inventory'){
   const item=new RegExp('(?:^| )'+number+' '+subject+'(?= |$)','g');
   if(!/^(?:(?:i|we) (?:have|counted|found|have got)|(?:the |our )?[a-z -]{1,32} (?:has|holds|contains)|there (?:are|is)|stock of)\b/.test(s))continue;
   const match=[...s.matchAll(item)];
   if(match.length===1)value=ChatGuard.measure(match[0][1],metric);
  }else if(metric==='temperature'){
   if(!s.includes(subject)||/^(?:he|she|they|[a-z]+ said)\b/.test(s))continue;
   const hit=/(?: is| reads| at| down to| up to| exactly| to| hit| reached| now| showing) (-?\d+(?:\.\d+)? ?°?[cf])(?: |$)/.exec(s);
   if(hit&&s.match(/-?\d+(?:\.\d+)? ?°?[cf]\b/g)?.length===1&&new RegExp('(?:^| )'+subject+"(?:'s| |$)").test(s))value=ChatGuard.measure(hit[1],metric);
  }else if(metric==='appointment'){
   const t=/^(?:i (?:rescheduled|moved|changed)|(?:my|the|our)) (?:my |the )?(.+?) (?:for|to|is at|is now at|is|has moved to|at) (.+)$/.exec(s);
   if(t&&trim(t[1])===subject)value=ChatGuard.measure(t[2],metric);
  }else if(metric==='score'){
   if(subject==='bowling'&&s.startsWith('i bowled ')){
    const n=/^i bowled (?:a )?(\d+)$/.exec(s);if(n)value=ChatGuard.measure(n[1],metric);
   }else{
    if(sentences.some(t=>/^(my|the) /.test(t)&&trim(t.replace(/ (?:came back|was graded|results arrived|results are in)$/,''))===subject)){
     const scoped=/^i (?:got|earned|scored|received) (.+)$/.exec(s);
     if(scoped)value=ChatGuard.measure(scoped[1],metric);
    }
    const m=new RegExp('^i (?:got|earned|scored|received) '+number+'(?: points?| marks?)? (?:in|on|for|at) (.+)$').exec(s);
    if(m&&trim(m[2])===subject)value=ChatGuard.measure(m[1],metric);
   }
  }
  if(value)hits.push({subject,metric,value});
 }
 return hits.length===1?hits[0]:null;
}
root.ChatSlots={parse,observe,canonical};
})(globalThis);
