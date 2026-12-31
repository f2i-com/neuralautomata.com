import {infer} from './network.mjs';
import {config} from './weights.mjs';

export const params=config.params;
const reject=/\b(?:and|but|or|if|perhaps|reportedly|allegedly|apparently|probably|possibly|maybe|supposedly|likely|imagine|suppose|guess|think|believes?|heard|rumou?r|says?|said|reported|might|could|would|should|may|must|will|won't|not|no|neither|never|cannot|without|used to|former|once|previously|before|tomorrow|yesterday|last|next|was|were|did|does|when|how|why|which|what|who|i|we|you|she|he|they|this|that|someone|somebody|nobody|unknown|lost|unavailable|disputed)\b|n't\b/i;
const start=/^(?:the|a|an|at|by|actually|as|during|today|these|currently|now|in|outside|for|working|one)$/i;
const title=/^\p{Lu}[\p{L}\p{M}'-]*$/u;
function sentence(source){
  const text=source.normalize('NFC').replace(/[‘’]/g,"'").replace(/[.!]$/,'');
  if(!text||reject.test(text)||!/^[\p{L}\p{M}', -]+$/u.test(text))return null;
  const words=text.replace(/'s\b/g," 's").replace(/,/g,' ').trim().split(/\s+/);
  const tokens=words.map((word,i)=>title.test(word)&&(i||!start.test(word))?'<name>':word.toLowerCase());
  const r=infer(tokens);
  if(!r||!r.label.id||!(r.confidence>=.92))return null;
  const relation=config.fields[r.label.id];
  // Reject broken spans, extra names and unexpected capitalisation.
  // No predicate lookup or field-specific sentence template runs here.
  const spans=[[],[],[]];
  for(const [i,t] of r.roles.entries()){
    const named=t.id===1||t.id===2&&(relation==='friend'||relation==='city');
    if(named!==(tokens[i]==='<name>'))return null;
    if(t.id){
      const span=spans[t.id];
      if(span.length&&span.at(-1)!==i-1||span.length>=3)return null;
      span.push(i);
    }
  }
  const copy=indices=>indices.map(i=>words[i]).join(' ');
  const subject=copy(spans[1]),value=copy(spans[2]);
  if(!subject||!value||subject.length>48||value.length>64||subject.toLowerCase()===value.toLowerCase())return null;
  return {subject,relation,value,source,confidence:r.confidence};
}

export function read(text){
  const proposals=[],skipped=[];
  if(typeof text!=='string'||!text.trim())return {proposals,skipped};
  if(text.length>4096)return {proposals,skipped:[text]};
  for(const line of text.split(/[\r\n]+/)){
    const parts=line.split(/([.!?]+)(?=\s|$)/);
    for(let i=0;i<parts.length;i+=2){
      const source=(parts[i]+(parts[i+1]||'')).trim();
      if(!source)continue;
      const proposal=sentence(source);
      if(proposal)proposals.push(proposal);
      else skipped.push(source);
    }
  }
  return {proposals,skipped};
}
