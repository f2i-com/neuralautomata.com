// Player review after the benchmark was locked. Preserve every draft.
import {finish as study} from './chat.mjs';
export {workspace,prepare,generate,sentence,TURN_LIMIT,acknowledgeFact} from './chat.mjs';

export function perspective(t,raw,r){
  if(!['C','D'].includes(t.mode)||t.status!=='creative'||t.action!=='ask'||t.topic||t.evidence?.length||
      r.stale||r.verified||r.bound||raw.status!=='ok'||r.checked!==raw.text)return r;
  const q=t.question.trim(),a=raw.text;
  // A direct invitation about the speaker's own noun phrase. Do not edit
  // reported speech, another person's phrase or a different generated noun.
  const request=/^(?:(?:can|could|would|will) you |please )?ask me (?:something |a question |one question )?about my ([\p{L}\p{M}-]+(?: [\p{L}\p{M}-]+){0,3})[.!?]*$/iu.exec(q);
  if(!request||!/^(?:what|why|how|when|which|where|who|do you|did you|have you|is there|tell me)[^.!?;"“”\n]{1,135}\?$/i.test(a))return r;
  const reply=/\bmy ([\p{L}\p{M}-]+(?: [\p{L}\p{M}-]+){0,3})\?$/iu.exec(a);
  const lower=s=>s.toLowerCase().normalize('NFC');
  if(!reply||lower(request[1])!==lower(reply[1])||(a.match(/\bmy\b/ig)||[]).length!==1)return r;
  return {...r,checked:a.slice(0,reply.index)+'your '+reply[1]+'?',origin:'Perspective correction',
     failure:'The draft referred to your topic as mine. Only the possessive changed.'};
}
// Distinguish pausing questions from declining advice. Do not infer a
// permanent preference or override a later request, a proof or a refusal.
export function boundary(t,raw,r){
  if(!['C','D'].includes(t.mode)||t.status!=='creative'||t.topic||t.evidence?.length||
      !t.choice||t.action==='close'||r.verified||r.stale||r.bound||raw.status!=='ok')return r;
  const q=t.question.trim().replaceAll('’',"'");
  const pause=/\b(?:leave|save|skip|hold(?: off on)?|drop|pause|stop|forget|enough of|take a break from) (?:all |any |the |your |these |asking |more )*(?:follow[- ]?up )?questions?\b|\b(?:no (?:more |further )?questions|(?:please )?(?:don't|do not|stop) ask(?:ing)?(?: me)?)\b/i;
  const request=/\b(?:ask me|you can ask|how about a question|give me|suggest|tell me|go ahead|actually|instead|but)\b/i;
  const m=pause.exec(q);
  if(m&&!/["“”]/.test(q)&&!/\b(?:don't|never|not|why|did you|do you|should i|should we)\b/i.test(q.slice(0,m.index))&&
     !request.test(q.slice(m.index+m[0].length))&&!q.slice(m.index).includes('?')&&
     (r.checked||'').includes('?')){
    const used=(t.history||[]).slice(-4).map(([,s])=>s);
    const options=['Take your time.','Of course. I’ll give you some space.','I hear you.','Go ahead, I’m listening.','We can pause here.'];
    return {...r,checked:options.find(s=>!used.includes(s)),origin:'Question pause',
      failure:'The draft asked a question after you requested a pause.'};
  }
  const ask=/^(?:actually[, ]+|please |could you |can you |would you )?ask me (?:something |a question |one question )?about ([\p{L}\p{M}-]+(?: [\p{L}\p{M}-]+){0,4})\s*[,.;!?-]+\s*(?:but )?(?:no|without|hold the) (?:any )?(?:tips|advice|suggestions|ideas)(?: please)?[.!?]*$/iu.exec(q);
  if(!ask||t.action!=='listen'||!['ask','listen'].includes(t.choice.action)||
     /\b(?:no|never|not|ignore|instead|stop|don't|without|forget)\b/i.test(ask[1]))return r;
  const topic=ask[1].replace(/^my /i,'your ');
  const draft=raw.text.trim();
  const preserve=draft.toLowerCase().includes(topic.toLowerCase())&&
    /^(?:what|how|which|when|where|why|who|did you|do you)[^.!?;]{1,135}\?$/i.test(draft)&&
    !/\b(?:try|should|suggest|consider|recommend|advice|tip)\b/i.test(draft);
  return {...r,checked:preserve?draft:'What interests you most about '+topic+'?',origin:'Question without advice',
    failure:'You asked for a question and declined suggestions.'};
}
export async function finish(t,raw,live){
  return perspective(t,raw,boundary(t,raw,await study(t,raw,live)));
}
