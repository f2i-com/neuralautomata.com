// Final player review. Keep the frozen comparison in chat.mjs reproducible.
// A matching word in the reminder is insufficient to override an instruction
// repair. Use the ordinary checker, leaving all plans and writer drafts intact.
import {finish as ordinary} from '../v69/review.mjs';
export {workspace,prepare,generate,sentence,TURN_LIMIT,acknowledgeFact} from './chat.mjs';

function loops(s){
  const words=s.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}]+/gu)||[];
  const seen=new Set();
  for(let i=2;i<words.length;i++){
    const key=words.slice(i-2,i+1).join(' ');
    if(seen.has(key))return true;
    seen.add(key);
  }
  return false;
}
export function reviewAdvice(t,raw,r){
  if(!['C','D'].includes(t.mode)||!t.context?.active||t.status!=='creative'||t.action!=='advise'||
     t.evidence?.length||r.stale||r.verified||r.bound||raw.status!=='ok'||r.checked!==raw.text||
     !loops(raw.text))return r;
  return {...r,checked:'I’m not sure what would help with that.',origin:'Repetition check',
    failure:'The suggestion repeated a phrase. You can inspect the original draft.'};
}
export async function finish(t,raw,live){
  return reviewAdvice(t,raw,await ordinary(t,raw,live));
}
