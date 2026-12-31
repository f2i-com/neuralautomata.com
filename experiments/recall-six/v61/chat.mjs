// Route casual conversation around factual verification. The writer generates
// every social response. No prompt prefix, assistant reply or fact is invented.
import {prepare as base,finish as complete} from '../core.mjs';
import {prompt} from '../released.mjs';
import {fingerprint} from '../memory.mjs';

function social(text){
  const s=text.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ')
    .replace(/[?!.,:\s]+(?:\)|d)?$/i,'').replace(/^(?:hey+|hi+|hello)[,! ]+/,'');
  if(/[?!.]\s+\w/.test(s))return false;
  if(/^(?:g'?day(?:[ ,]+(?:there|mate|recall|everyone|buddy|champ|how are (?:you|ya)|how(?:'s| is) it going))?|(?:thanks(?: heaps)?|thank you|cheers) for (?:listening|hearing me out|your help|helping)|(?:how (?:is|was)|how's) your day (?:going|been)|(?:what are you (?:up to|doing)|how are you) (?:today|tonight|now)|do you have a name|(?:i'm|i am|we're|we are) having a (?:rough|hard|bad|good|great|nice|busy|lovely) day (?:at school|at work|today)|i have a (?:pet|cat|dog|kitten|puppy) (?:named|called) \p{L}+)$/u.test(s))return true;
  // Avoid treating a named personal question as a greeting or chitchat.
  if(/\b(?:does|did|whose|friend|borrowed|lent|previous|ruled out|instead|correction|lives|has moved|what day|which day|what colour)\b/.test(s))return false;
  return /^(?:and you|you|how about you|what about you|what about yourself|how are (?:things|you|ya)\b.*|how(?:'s|s| is| was| has) (?:everything|it going|things|your day|your morning|your evening|life)\b.*|(?:good|fine|not bad|great|pretty good|alright)\b.{0,28}\byou|what(?:'s|s| is) (?:up|new|happening|going on|your name)|what (?:are you (?:doing|up to|called)|have you been (?:doing|up to)|can you do|do you do)|who are you|where are you from|where do you live|can you (?:remember (?:me|things)|chat|help me|tell me a joke)|how do (?:you|i) (?:remember|store|save|learn|teach)\b.*|what do you (?:enjoy|like)\b.*|do you (?:like|enjoy)\b.*|what (?:is|should) (?:your favou?rite|we talk about)\b.*)$/.test(s)
    || /^(?:(?:i(?:'ve| have)? had|it's been|it has been|i'm having|i am having|having|what) (?:such |quite |a |an |really |very |pretty )*(?:good|hard|lovely|rough|long|bad|awful|great|fantastic|fun|difficult|busy|nice|amazing|tough|terrible|slow|weird|stressful) day(?: at work| today| so far)?|my day (?:was|has been|is)\b.*|(?:rough|hard|good|bad|long|great|busy) day|i (?:have|just got) (?:a |an |some )?(?:cat|dog|puppy|kitten|question|new pet|good news|something to tell you)|have a (?:good|nice|great) day)$/.test(s);
}
export async function prepare(input,mode,opt={}){
  const t=await base(input,mode,opt);
  if(t.plan.type==='creative'||social(t.question)){
    // A word like "day" can otherwise attach an unrelated earlier schedule.
    // Re-encode just the real dialogue if any such prefix was inserted.
    if(t.formatted!==t.question){
      t.formatted=t.question;
      t.ids=prompt(t.question,t.history).tokens;
      t.prompt=t.history.map(([q,a])=>'User: '+q+'\nAssistant: '+a+'\n').join('')+'User: '+t.question+'\nAssistant:';
      t.cost=t.wanted=0;t.overflow=false;
    }
    t.plan={...t.plan,anchor:'',relations:[],type:'creative',expected:'conversation'};
    t.status='creative';t.reason='Generated conversation';t.evidence=[];t.value=null;
    t.fingerprint=fingerprint([t.state,t.ids,t.status]);
  }
  return t;
}
export async function finish(t,raw,liveSnapshot){
  const result=await complete(t,raw,liveSnapshot);
  if(result.status==='creative'&&raw.status==='ok'){
    return {...result,origin:'Generated conversation',verified:false,checked:raw.text,failure:''};
  }
  return result;
}
