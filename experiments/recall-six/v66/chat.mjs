// Post-study display correction. Never write a cell or modify the draft.
import {finish as check} from '../v65/chat.mjs';
import {claims} from '../v65/memory.mjs';
import {clauses,refuse} from '../v65/entities.mjs';
export {prepare,workspace,generate,sentence,TURN_LIMIT} from '../v65/chat.mjs';

const farewell=/\b(?:bye|goodbye|goodnight|see you(?: later| soon| next time)?|take care|talk soon|catch you later)\b|^thanks for chatting[.! ]*$/i;
const leaving=/\b(?:bye|goodbye|goodnight|see you|take care|catch you|talk soon|later|i.m off|got to go|gotta go|need to go|going now|leav(?:e|ing)|head(?:ing)? out|done for today|thanks for chatting)\b/i;
export function acknowledgeFact(t,raw,result){
  if(t.mode==='A'||t.status!=='creative'||t.action!=='acknowledge'||result.verified||
     result.stale||raw.status!=='ok'||result.checked!==raw.text||!farewell.test(raw.text)||
     /[?]/.test(t.question)||refuse.test(t.question)||leaving.test(t.question))return result;
  const parts=clauses(t.question).map(({span})=>claims(span));
  if(!parts.length||!parts.every(items=>items.length))return result;
  const correction=parts.some(items=>items.some(item=>item.correction));
  return {...result,checked:correction?'Thanks for the correction.':'Thanks for telling me.',
    origin:'Conversation repair',verified:false,
    failure:'The draft said goodbye after a fact. This acknowledgement does not save anything.'};
}

export async function finish(t,raw,live){
  return acknowledgeFact(t,raw,await check(t,raw,live));
}
