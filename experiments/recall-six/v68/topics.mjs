// Temporary, per-turn index of volunteered interests. Assistant text never
// contributes a topic. A request about a preference needs a preference frame.
import {clauses,refuse} from '../v65/entities.mjs';
import {PERSONAL} from '../v65/memory.mjs';
import {TURN_LIMIT} from '../v67/chat.mjs';

const clean=s=>s.normalize('NFC').replace(/[’‘]/g,"'").replace(/[.?!;]+$/,'').trim();
const key=s=>clean(s).toLowerCase();
const privacy=/\b(?:forget|erase|delete|withdraw|keep private|(?:do not|don't|never) (?:repeat|use|mention|discuss|share|bring up))\b/i;
const pause=/\b(?:no (?:more )?questions|just listen|only listen|(?:do not|don't|never) ask)\b/i;
function request(text){
  const q=key(text).replace(/^(?:(?:could|can|would) you |please |(?:remind|tell) me[, ]+|do you remember )+/,'')
    .replace(/,? please$/,'');
  if(/[.?!;\n]/.test(q)||pause.test(q)||privacy.test(q))return;
  const ask=/^ask me (?:something |(?:one |a )?(?:follow-up )?question )?about /.test(q);
  const body=ask?q.slice(q.indexOf('about ')+6):q;
  const want=(kind,when,extra={})=>({kind,when,ask,...extra});
  if(!ask){
    if(/^(?:(?:what|which) (?:topic|subject|activity) did (?:we|i) (?:switch|move on|change) to|what did (?:i|we) (?:change the subject|switch) to)$/.test(body))
      return want('switch','current');
    if(/^(?:where did we start|what (?:did i bring up (?:earlier|first)|was i interested in at the start)|what did we (?:start|begin) (?:with|talking about))$/.test(body))
      return want('topic','first');
    if(/^(?:before the second (?:activity|hobby),? )?(?:what|which activity) did i say i was (?:practising|practicing|learning)(?: first)?$/.test(body))
      return want('activity',body.startsWith('before')||body.endsWith('first')?'first':'current',
        {practice:true,needsSecond:body.startsWith('before')});
    if(/^what did i (?:like|enjoy|prefer) first$/.test(body))return want('preference','first');
    if(/^what used to be my favou?rite(?: hobby)?$/.test(body))return want('preference','previous',{favourite:true});
    if(/^(?:what|which (?:activity|hobby|one)) did i (?:(?:like|enjoy|prefer) (?:before(?: that(?: change)?)?|previously|earlier)|use to (?:like|enjoy|prefer))$/.test(body))
      return want('preference','previous');
    if(/^(?:(?:what|which (?:activity|hobby|one)) do i (?:like|prefer|enjoy)(?: (?:now|these days|most|currently))?|(?:what|which one) is my (?:current |favou?rite )hobby|what is my (?:current )?preference)$/.test(body))
      return want('preference','current',{favourite:/favou?rite|most/.test(body)});
    if(/^(?:what (?:are|were) we (?:talking|chatting) about|what are we discussing)(?: (?:now|earlier|before|first|originally))?$/.test(body))
      return want('topic',/first|originally/.test(body)?'first':/before|earlier/.test(body)?'previous':'current');
    if(/^(?:what|which) (?:was |is )?(?:the )?(?:activity|topic|hobby) (?:just )?before (?:the (?:last|latest|current|second) one|that)$/.test(body))
      return want(body.includes('topic')?'topic':'activity','previous');
  }
  const object=body.replace(/^(?:what|which)(?: (?:was|is))? /,'');
  const m=object.match(/^(?:(?:my|our|the) )?(?:(first|initial|original|previous|earlier|current|last|latest|recent) )?(topic|hobby|activity|subject)(?: (?:did i mention|i (?:mentioned|tried|brought up)|we discussed|we talked about))?(?: (first|initially|last|most recently|before|earlier))?$/);
  if(!m||(!ask&&object===body)||(!m[1]&&!m[3]&&m[2]==='hobby'))return;
  const time=m[1]||m[3]||'current';
  return want(/topic|subject/.test(m[2])?'topic':'activity',
    /first|initial|original/.test(time)?'first':/previous|earlier|before/.test(time)?'previous':'current');
}

const switchTo=/^(?:(?:could we|can we|let's|i want to) (?:talk about|chat about|switch (?:the topic )?to|move on to|go back to)|switch to|back to|now about) (.+)$/i;
const intro=/^(?:(?:lately )?i(?:'m| am) (?:into|getting into)|i(?:'ve| have) been (?:spending more time on|busy with|thinking about)|my (?:new )?hobby is|the thing on my mind is|i just started with|i finally got around to) (.+)$/i;
const favourite=/^my favou?rite (?:hobby|activity) is (.+)$/i;
const preference=/^i (?:really )?(like|prefer|enjoy|love) (.+)$/i;
const practice=/^i(?:(?:'ve| have) been|'m| am| started)? (?:practi[cs]ing|learning) (.+)$/i;
const activity=/^(?:yesterday )?i (?:also |recently |just )?(?:tried|took up|started|got into|spent \w+ trying) (.+)$/i;
const negative=/^i (?:no longer|do not|don't|never) (?:like|prefer|enjoy|love|practise|practice|do) (.+)$/i;
const past=/^i used to (?:like|love|enjoy|prefer) (.+)$/i;
const correction=/^(?:actually|instead|correction|scratch that|update|no)[,:]? +/i;
const forbidden=/\b(?:not|no|never|neither|either|nor|maybe|if|would|could|should|might|may|said|told|or|and|but|rather|than|because|instead|that|this|we|something|it|will|his|her|their|to|you|i|my|me|about|your|them|for|before|after|with|only|except|when|without|challenge)\b/i;
function extract(row){
  const s=clean(row.span),q=s.replace(correction,'');
  const move=q.match(switchTo);
  if(!move&&row.span.includes('?'))return;
  const like=q.match(preference),fav=q.match(favourite),denied=q.match(negative),old=q.match(past),train=q.match(practice);
  const more=q.match(/^i(?:'m| am) more into (.+)$/i);
  const match=move||denied||old||fav||like||more||train||q.match(intro)||q.match(activity);
  if(!match)return;
  const raw=match.at(-1);
  const value=raw.replace(/(?: (?:instead|now|these days|recently|yesterday|lately|today|for a bit|last week|this week|please))+$/i,'')
    .replace(/ with \p{Lu}[\p{L}\p{M}'-]*(?: \p{Lu}[\p{L}\p{M}'-]*)?$/u,'');
  const choice=!!(like||fav||old||more),status=move?'switch':choice?'preference':'activity';
  if(!value||value.length>48||!/^\p{L}[\p{L}\p{M}'-]*(?: \p{L}[\p{L}\p{M}'-]*){0,4}$/u.test(value)||
     forbidden.test(value)||/['’]s\b/i.test(value)){
    return {invalid:true,status,denied:!!denied};
  }
  const at=row.span.lastIndexOf(value);
  if(at<0)return;
  const start=row.start+at;
  const edge={...row,subject:PERSONAL,relation:'topic',source:'visible',time:old?'past':'current',
    id:'topic/'+row.sourceTurn+'/'+row.start,value,polarity:'positive',
    valueSpan:{text:value,start,end:start+value.length}};
  const strong=!!(fav||more||like&&like[1].toLowerCase()==='prefer');
  return {edge,status,strong,train:!!train,old:!!old,denied:!!denied,
    replace:strong||correction.test(s)||/\bnow$/i.test(s)};
}

function lookup(h,query){
  const skip=Math.max(h.length-TURN_LIMIT,0);
  let mentions=[],choices=[],previous=null,blocked=false,ambiguous=false;
  for(let i=skip;i<h.length;i++){
    const user=h[i][0];
    if(refuse.test(user)||privacy.test(user)){
      mentions=[];choices=[];previous=null;blocked=true;ambiguous=false;
      continue;
    }
    // Ignore attributed speech, quotations and hypothetical utterances.
    if(/["“”«»]|\b(?:if|suppose|imagine|claimed|says|said|pretend)\b/i.test(user))continue;
    for(const part of clauses(user,i)){
      const entry=extract(part);
      if(!entry)continue;
      if(entry.invalid){
        if(entry.status==='preference'||entry.denied)ambiguous=true;
        if(entry.denied){choices=[];mentions=[];previous=null}
        continue;
      }
      const matches=e=>key(e.edge.value)===key(entry.edge.value);
      if(entry.denied){
        choices=choices.filter(e=>!matches(e));
        mentions=mentions.filter(e=>!matches(e));
        if(previous&&matches(previous))previous=null;
        continue;
      }
      if(entry.old){previous=entry;continue}
      if(entry.status==='preference'){
        if(entry.replace){
          if(choices.length===1&&!ambiguous&&!matches(choices[0]))previous=choices[0];
          if(choices.length>1||ambiguous)previous=null;
          choices=[];ambiguous=false;
        }
        choices=choices.filter(e=>!matches(e));
        choices.push(entry);
      }
      mentions.push(entry);
    }
  }
  const {kind,when}=query;
  if(when==='first'&&(skip||blocked))return {blocked};
  if(kind==='preference'){
    if(ambiguous||choices.length>1)return {ambiguous:true,blocked};
    const found=when==='previous'?previous:when==='first'?mentions.find(e=>e.status==='preference'):choices[0];
    if(query.favourite&&!found?.strong)return {ambiguous:true,blocked};
    return {edge:found?.edge,blocked};
  }
  const items=mentions.filter(x=>kind==='topic'||(kind==='switch'?x.status==='switch':x.status!=='switch'));
  const distinct=items.filter((x,i)=>!i||!sameValue(x,items[i-1]));
  const source=when==='first'?distinct[0]:distinct.at(when==='previous'?-2:-1);
  if(query.needsSecond&&distinct.length<2||query.practice&&!source?.train)return {blocked};
  return {edge:source?.edge,blocked,ambiguous:!source&&ambiguous};
}
function sameValue(a,b){return key(a.edge.value)===key(b.edge.value)}

export function topicTurn(t,h){
  const q=request(t.question);
  if(!q||t.evidence.some(e=>e.source==='cell')||t.plan.type==='event')return;
  const {edge,ambiguous,blocked}=lookup(h,q);
  const value=edge?.value??null;
  const preference=q.kind==='preference';
  if(preference&&t.plan.expected==='hobby'&&t.status==='verified'&&!blocked&&(!edge||key(t.value)===key(edge.value)))return;
  if(preference&&t.status==='clarify'&&/pending|review/i.test(t.reason))return;
  const cue=!edge?'':(preference?q.when==='previous'?'You used to like ':'You like ':'You mentioned ')+value+'.';
  const topic={...q,sourceTurn:edge?.sourceTurn??null,cue};
  const status=edge?'verified':ambiguous?'clarify':'unknown';
  const action=edge&&q.ask?'ask':ambiguous?'clarify':'answer';
  const reason=edge?'Earlier user message':ambiguous?'Which activity did you mean?':
    blocked?'I won’t use details you asked me to set aside.':'I don’t have a clear earlier message about that.';
  const plan={...t.plan,anchor:PERSONAL,type:'fact',expected:'topic',relations:['topic'],time:q.when==='previous'?'past':'current'};
  const intent={action,source:'reader',reason,confidence:1,noQuestions:false,condition:false};
  // A privacy barrier must not be defeated by sending the earlier chat as
  // ordinary context while withholding the extracted clue.
  const withheld=blocked?{history:[],dropped:h.length}:{};
  return {...t,...withheld,topic,action,intent,plan,status,value,evidence:edge?[edge]:[],reason};
}

export function topicDisplay(t,raw,result){
  const {topic,value}=t;
  if(t.status!=='verified'||!value)return {...result,checked:t.reason,origin:t.status==='clarify'?'Clarification':'Unknown',
    verified:false,failure:t.reason};
  const answer=topic.ask?'What got you interested in '+value+'?':topic.cue;
  const candidates=topic.ask?[answer,'How did you get started with '+value+'?','What do you enjoy about '+value+'?',
      'How is '+value+' going?','What made you try '+value+'?']:[answer,value];
  const valid=candidates.some(s=>key(s)===key(raw.text))&&
    (topic.ask?/^[^?!;\n]+\?$/.test(raw.text):!raw.text.includes('?'));
  return {...result,checked:valid?raw.text:answer,verified:true,
    origin:valid?'Verified writer':'Checked from evidence',
    failure:valid?'':'The draft did not match the requested topic or response type.'};
}
