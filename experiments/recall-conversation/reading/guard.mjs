// Optional, deliberately conservative UI pass. It can only withhold a draft.
// The original read() measurements are independent of this review policy.
import {read} from './model.mjs';
import {values} from './values.mjs';

const vocabulary=new Map(Object.entries(values).map(([f,list])=>[f,new Set(list)]));
const opinion=/\b(?:likes?|loves?|enjoys?|prefers?|wants?|wishes?|hopes?|admires?|fans?)\b/i;
function acceptable({source,relation,value}){
  if(relation!=='hobby'&&opinion.test(source))return false;
  const valid=vocabulary.get(relation);
  return !valid||valid.has(value.toLowerCase());
}
export function review(text){
  const raw=read(text),proposals=[],held=[];
  for(const p of raw.proposals){
    if(acceptable(p))proposals.push(p);
    else held.push(p.source);
  }
  if(!held.length)return raw;
  // Merge two source-ordered lists, preserving repeated sentences.
  const skipped=[];
  let i=0,j=0,start=0;
  while(i<raw.skipped.length||j<held.length){
    const a=i<raw.skipped.length?text.indexOf(raw.skipped[i],start):Infinity;
    const b=j<held.length?text.indexOf(held[j],start):Infinity;
    const source=a<=b?raw.skipped[i++]:held[j++];
    skipped.push(source);start=Math.min(a,b)+source.length;
  }
  return {proposals,skipped};
}
