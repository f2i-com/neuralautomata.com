import {prepare as original} from '../v67/chat.mjs';
import {finish as checked} from '../v67/display.mjs';
import {prompt,encode} from '../released.mjs';
import {fingerprint} from '../memory.mjs';
import {topicTurn,topicDisplay} from './topics.mjs';
import {missingHint} from './missing.mjs';
export {workspace,generate,sentence,TURN_LIMIT,acknowledgeFact} from '../v67/chat.mjs';

// Whole cues only. No leading token truncation or extra history eviction.
function format(t,cue){
  const formatted=cue?cue+'\n'+t.question:t.question;
  const cost=encode(formatted).length-encode(t.question).length;
  if(cost<0||cost>t.reserve)return;
  const {tokens:ids,omitted}=prompt(formatted,t.history);
  if(omitted||ids.length>160)return;
  const text=t.history.map(([q,a])=>'User: '+q+'\nAssistant: '+a+'\n').join('')+'User: '+formatted+'\nAssistant:';
  return {...t,ids,cue,cost,wanted:cost,overflow:false,formatted,prompt:text,
    fingerprint:fingerprint([t.state,ids,t.status,t.evidence,t.action])};
}
export async function prepare(input,mode,opt={}){
  const t=await original(input,mode,opt);
  if(!['C','D'].includes(mode)||opt.rulesOff||opt.missing||opt.historyOff)return t;
  const h=input.history||[];
  // A learned closing cue occasionally appeared on a short greeting.
  // Preserve explicit requests, ongoing listening constraints and sign-offs.
  if(!opt.greetingOff&&t.action==='close'&&t.status==='creative'&&t.intent?.source==='learned'&&
    !t.intent.noQuestions&&/^(?:(?:hey|hi|hello)(?: there)?[,! .]+)?how(?:['’]s| is) it going[?! .]*$/i.test(t.question.trim())){
    const intent={...t.intent,action:'acknowledge',source:'greeting',reason:'Opening greeting.',condition:false};
    return format({...t,action:intent.action,intent,greeting:true},'');
  }
  if(!opt.topicsOff){
    const change=topicTurn(t,h);
    if(change){
      const result=format(change,change.topic.cue);
      if(result)return result;
      const fallback=format(change,'');
      return {...fallback,topic:{...change.topic,cue:''},overflow:true,wanted:encode(change.topic.cue+'\n'+t.question).length-encode(t.question).length};
    }
  }
  if(!opt.missingHintOff){
    const hint=missingHint(t,h);
    if(hint)return format({...t,missingHint:hint},hint.cue)||t;
  }
  return t;
}
export async function finish(t,raw,live){
  const result=await checked(t,raw,live);
  if(result.stale||raw.status!=='ok')return result;
  if(t.missingHint&&t.status==='unknown'&&!result.verified){
    const question=t.missingHint.question;
    return {...result,checked:question,verified:false,origin:'Missing detail',
      failure:raw.text===question?'':'The draft did not ask for the missing '+t.missingHint.relation+'.'};
  }
  return t.topic?topicDisplay(t,raw,result):result;
}
