// An oversized path used to drop the entire evidence prefix. Keep the same
// history, graph and checker. Only replace that failed prefix with a shorter
// rendering of its final fact, after validating the complete path.
import {sentence} from '../v66/chat.mjs';
import {encode,prompt} from '../released.mjs';
import {fingerprint} from '../memory.mjs';
import {same} from '../../recall-conversation/story/board.mjs';

function supported(edge,history,turn){
  if(edge.source==='cell'){
    // These records have just been read from a checked snapshot. The shared
    // finish() checks revision, generation, value and pending keys again.
    return edge.approved===true&&edge.scope==='durable'&&edge.revision>0&&
      edge.revision<=turn.revision&&Number.isSafeInteger(edge.generation);
  }
  if(edge.source!=='visible'||edge.time!=='current'||edge.polarity!=='positive')return false;
  const {sourceTurn:i,span,start,end}=edge;
  const user=i===history.length?turn.question:history[i]?.[0];
  if(typeof user!=='string'||!Number.isSafeInteger(i)||i<history.length-turn.readTurns||
    !Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end>user.length||
    !span||user.slice(start,end)!==span)return false;
  // A name or value inferred from a pronoun is insufficient for this shortcut.
  const matches=(part,text)=>part&&part.start>=start&&part.end<=end&&
    user.slice(part.start,part.end)===part.text&&same(part.text,text);
  return matches(edge.personSpan,edge.subject)&&matches(edge.valueSpan,edge.value);
}

export function shortenPath(t,history){
  if(!t.overflow||!['C','D'].includes(t.mode)||t.status!=='verified'||t.action!=='answer')return t;
  const {plan,evidence}=t,steps=plan.relations;
  if(plan.type!=='fact'||plan.time!=='current'||plan.polarity!=='positive'||plan.target||
    !steps||steps.length<2||steps.length>4||steps.length!==evidence.length||
    !steps.slice(0,-1).every(r=>r==='friend')||steps.at(-1)!=='city')return t;
  let subject=plan.anchor;
  for(const [i,edge] of evidence.entries()){
    if(!edge.id||!same(edge.subject,subject)||edge.relation!==steps[i]||
      !supported(edge,history,t))return t;
    subject=edge.value;
  }
  if(!same(subject,t.value))return t;
  const cue=sentence(evidence.at(-1)),formatted=cue+'\n'+t.question;
  const used=encode(formatted).length-encode(t.question).length;
  if(used<=0||used>t.reserve||used>=t.wanted)return t;
  const {tokens:ids,omitted}=prompt(formatted,t.history);
  if(omitted||ids.length>160)return t;
  const text=t.history.map(([q,a])=>'User: '+q+'\nAssistant: '+a+'\n').join('')+'User: '+formatted+'\nAssistant:';
  return {...t,formatted,ids,prompt:text,cost:used,wanted:used,overflow:false,
    compression:{kind:'endpoint',originalCost:t.wanted,used,cue,sourceIds:evidence.map(e=>e.id)},
    fingerprint:fingerprint([t.state,ids,t.status,evidence,t.action])};
}
