// Final app boundary, applied before every reader including comparisons.
// This resets conversation context only. Saved files and approved facts
// have their own explicit controls and are never modified by inference.
import {boundary,threadState as inspect} from './state.mjs';
import {prepare as read,finish as check} from './review.mjs';
export {workspace,generate,sentence,TURN_LIMIT,acknowledgeFact} from './review.mjs';

const erase=/\b(?:drop|scrub|wipe|leave out|omit|remove|purge|clear|set aside|exclude|take out|redact)\b/;
const scope=/\b(?:that|it|this|those|everything|details?|info(?:rmation)?|titles?|names?|project|subjects?|topics?|chat|messages?|notes?|records?|conversation|memory|history|facts?|location|address|city|where i live|about me|i told you)\b/;
const direct=/^(?:please |can you |could you |would you |will you |i want you to |let s |we should )*(?:drop|scratch|erase|scrub|wipe|remove|forget|clear|redact|omit) (?:it|this|that|those|everything)(?: please)?$/;
export function privateBoundary(text){
  if(boundary(text))return true;
  const s=text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
  if(/^(?:what|why|when|where|which|who|how) (?:was|were|did|is|are|do|have|had) /.test(s)&&
    !/\b(?:please|now|can you|could you|would you)\b/.test(s))return false;
  const instruction=/^(?:(?:could|can|will|would) (?:you|we) |please |we should |let s |just |i (?:want|need|d like) (?:you )?to )*(?:drop|wipe|leave|remove|purge|clear|set aside|take out|keep|cut|redact|exclude|scrub|omit)\b/.test(s);
  const record=/\b(?:chat|history|record|conversation|memory|messages?|notes?)\b/.test(s);
  return direct.test(s)||(record||instruction)&&scope.test(s)&&
    (erase.test(s)||/\b(?:leave|keep|take|cut) (?:\S+ ){1,10}out\b/.test(s))||
    /\b(?:between us|off the record|don t (?:ever )?(?:bring (?:it|that|this) up|use that|repeat that)|stop (?:using|mentioning|bringing up|sharing|repeating)|no (?:more )?(?:talk|talking|questions) about (?:my|that|the))\b/.test(s);
}
export function protectedHistory(history){
  const i=history.findLastIndex(([q])=>privateBoundary(q));
  if(i<0)return history;
  // Preserve absolute turn offsets for citations from *later* exchanges.
  return history.map((pair,n)=>n>i?pair:n===i?['Please forget that.','Okay.']:['','']);
}
export function threadState(history){return inspect(protectedHistory(history))}

export async function prepare(input,mode,opt={}){
  const h=input.history||[],reset=privateBoundary(input.question);
  const history=reset?[]:protectedHistory(h);
  if(!reset&&history===h)return read(input,mode,opt);
  const t=await read({...input,history,question:reset?'Please forget that.':input.question},mode,opt);
  if(!reset)return t;
  return {...t,question:input.question,withdrawal:true,history:[],dropped:h.length,
    status:'creative',action:'listen',reason:'Privacy request.',value:null,evidence:[],focus:null,
    copyPlan:null,topic:undefined,revisionWarning:undefined};
}
export async function finish(t,raw,live){
  const r=await check(t,raw,live);
  if(!t.withdrawal||r.stale||raw.status!=='ok')return r;
  return {...r,checked:'I’ll leave earlier messages out of my replies. Saved chats and approved facts are separate.',
    verified:false,origin:'Privacy request',failure:'The writer received a neutral request without the earlier conversation.',
    status:'creative',evidence:[],bound:null,value:null};
}
