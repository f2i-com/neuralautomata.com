// Post-study corrections. Reproduce the initial benchmark via chat.mjs.
import {prepare as original,finish as checked} from './chat.mjs';
import {clauses,refuse} from '../v65/entities.mjs';
import {prompt} from '../released.mjs';
import {fingerprint} from '../memory.mjs';
export {workspace,generate,sentence,TURN_LIMIT,acknowledgeFact} from './chat.mjs';

const normalize=s=>s.normalize('NFC').toLowerCase().replace(/[’‘]/g,"'").replace(/[.!;]+$/,'').trim();
const withdrawal=/^(?:actually[, ]+|correction[, ]+|no[, ]+)?i (?:hate|dislike|stopped|gave up|(?:no longer|don't|do not|didn't|did not|never) (?:like|prefer|enjoy|love|start|take up|try|mention|practice|practise|do)) (.+)$/;
function withdrawn(t,h){
  if(t.status!=='verified'||!t.value||t.evidence.length!==1)return false;
  const e=t.evidence[0];
  if(e.source!=='visible'||e.subject!=='You'||!['topic','hobby'].includes(e.relation))return false;
  const value=normalize(e.value);
  if(/\b(?:over|rather than|instead of)\b/.test(value))return true;
  for(let i=e.sourceTurn;i<h.length;i++){
    for(const c of clauses(h[i][0],i)){
      if(i===e.sourceTurn&&c.start<=e.start)continue;
      if(c.span.includes('?'))continue;
      const line=normalize(c.span);
      if(refuse.test(line))return true;
      const target=line.match(withdrawal)?.[1]?.replace(/(?: (?:anymore|any more|at all|now|these days|either))+$/,'');
      if(target&&(target===value||['it','that','this','any of those'].includes(target)))return true;
    }
  }
  return false;
}

export async function prepare(input,mode,opt={}){
  const t=await original(input,mode,opt);
  // A previous mention can contain a fact the reader did not understand.
  // Keep the original unknown response rather than imply the user omitted it.
  if(!opt.reviewOff&&t.missingHint&&t.plan.relations.length===1&&!t.evidence.length){
    const words=s=>' '+normalize(s).replace(/[^\p{L}\p{M}]+/gu,' ').trim()+' ';
    const name=words(t.missingHint.subject);
    if((input.history||[]).some(([user])=>words(user).includes(name)))
      return original(input,mode,{...opt,missingHintOff:true});
  }
  if(opt.reviewOff||!['C','D'].includes(mode)||!withdrawn(t,input.history||[]))return t;
  // A withdrawn interest supplies no positive evidence. Keep the same
  // history and original question, but remove the stale writer cue.
  const {tokens:ids,omitted}=prompt(t.question,t.history);
  if(omitted)throw Error('Unexpected history truncation.');
  const text=t.history.map(([q,a])=>'User: '+q+'\nAssistant: '+a+'\n').join('')+'User: '+t.question+'\nAssistant:';
  const reason='I don’t have a clear preference to use. What would you like to talk about?';
  return {...t,status:'clarify',action:'clarify',intent:{source:'reader',action:'clarify',reason,confidence:1},
    topic:{kind:t.topic?.kind||'preference',when:t.topic?.when||'current',ask:false,sourceTurn:null,cue:''},
    evidence:[],value:null,reason,cost:0,wanted:0,overflow:false,ids,formatted:t.question,prompt:text,cue:'',
    reviewed:'withdrawn',fingerprint:fingerprint([t.state,ids,'clarify',[],'clarify'])};
}

const preference=/^(?:actually[, ]+|correction[, ]+)?i prefer ([\p{L}\p{M}'-]+(?: [\p{L}\p{M}'-]+){0,4}?)(?: now)?$/iu;
const ending=/\b(?:bye|goodbye|later|take care|see you|thanks for chatting|goodnight|got to go|have to go|i'm off|leaving|head(?:ing)? out|talk soon)\b/i;
export async function finish(t,raw,live){
  const result=await checked(t,raw,live);
  if(t.mode==='A'||t.status!=='creative'||t.action!=='close'||raw.status!=='ok'||result.stale||
    result.verified||result.origin!=='Instruction repair'||!ending.test(result.checked))return result;
  const line=normalize(t.question),match=line.match(preference);
  if(!match||ending.test(line)||line.includes('?')||refuse.test(line)||/\b(?:no|not|instead|never|than|over)\b/.test(line))return result;
  const requested=normalize(raw.text);
  const preserve=!ending.test(requested)&&requested.includes(match[1])&&/^[^.!?;\n]{1,120}\?$/.test(raw.text);
  return {...result,checked:preserve?raw.text:'Thanks for sharing your preference.',
    origin:'Preference response',failure:preserve?'The closing cue was incorrect.':'The user shared a preference and did not say goodbye.'};
}
