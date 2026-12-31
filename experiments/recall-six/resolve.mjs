import {same,fields} from '../recall-conversation/story/board.mjs';
import {key,provider} from './memory.mjs';
import {durable,render} from './language.mjs';

const blocked=(status,reason,evidence=[])=>({status,reason,evidence,value:null});
const unavailable=()=>blocked('unavailable','Unavailable in this mode.');
const ask=(reason,trail)=>blocked('clarify',reason,trail);
const unknown=(reason,trail)=>blocked('unknown',reason,trail);

function select(group,plan,subject,relation){
  if(!group)return {};
  if(plan.time==='past'){
    if(group.old.length>1)return {error:'Which previous time do you mean?'};
    return {row:group.old.at(-1)};
  }
  if(group.disputes.length&&(!group.current||group.disputes.some(r=>!same(r.value,group.current.value)))){
    const candidates=[...new Set([group.current?.value,...group.disputes.map(x=>x.value)].filter(Boolean))];
    return {error:'Which '+relation+' for '+subject+' should I use, '+candidates.join(' or ')+'?'};
  }
  const negative=group.rejected.find(r=>same(r.value,plan.target));
  if(negative)return {row:negative};
  return {row:group.current,denied:group.rejected};
}

async function edge(ctx,s,r,last){
  const {visible,plan,lookup}=ctx;
  const v=visible?select(visible.get(key(s,r)),last?plan:{time:'current'},s,r):{};
  if(v.error)return v;
  const m=lookup&&fields.includes(r)&&(!last||plan.time!=='past')?await lookup(s,r):null;
  if(m?.blocked)return {error:m.reason};
  if(m&&v.row&&((v.row.polarity==='negative')===same(m.value,v.row.value)))
    return {error:'Please review the conflicting '+r+' for '+s+'.'};
  if(m&&v.denied?.some(t=>same(t.value,m.value)))return {error:'What is the new '+r+' for '+s+'?'};
  return {row:v.row||m,denied:v.denied};
}
function answer(plan,trail){
  const last=trail.at(-1);
  let value=last.value;
  if(plan.target){
    if(last.polarity==='negative'&&!same(last.value,plan.target))return unknown('I cannot confirm that value.',trail);
    const holds=last.polarity!=='negative'&&same(last.value,plan.target);
    value=(plan.polarity==='negative'?!holds:holds)?'yes':'no';
  }
  return {status:'verified',evidence:trail,value,reason:'Complete evidence'};
}
async function graph(ctx){
  const {plan}=ctx,steps=plan.relations;
  if(!steps.length||steps.length>4||steps.slice(0,-1).some(x=>x!=='friend'))return ask('Please give a path of one to four reads through people.');
  let subject=plan.anchor;
  const visited=new Set(),trail=[];
  for(const [i,r] of steps.entries()){
    const id=key(subject,String(steps.length-i));
    if(visited.has(id))return ask('Which path do you mean?',trail);
    visited.add(id);
    const {row,error,denied}=await edge(ctx,subject,r,i===steps.length-1);
    if(error)return ask(error,trail);
    if(!row)return unknown(denied?.length?'The old '+r+' was ruled out. What replaces it?':'Missing '+r+' for '+subject+'.',trail);
    if(row.polarity==='negative'&&(!plan.target||i!==steps.length-1))return unknown('Missing positive '+r+' for '+subject+'.',trail);
    if(plan.counterparty&&!same(row.event?.[r==='borrower'?'lender':'borrower'],plan.counterparty))
      return unknown('No matching loan involving '+plan.counterparty+'.',trail);
    trail.push(row);subject=row.value;
  }
  return answer(plan,trail);
}
// No capability for B can accept a key derived from a previous lookup.
export async function directCapability(snapshot,grounded,options={}){
  const allow=new Set(durable(grounded)?[key(grounded.anchor,grounded.relations[0])]:[]);
  const read=await provider(snapshot,{...options,allow});
  let used=false;
  return async (subject,relation)=>{
    if(used)throw Error('Single-read capability already spent.');
    used=true;return read(subject,relation);
  };
}
export async function resolve(mode,parsed,snapshot,options){
  if(mode==='A')return unavailable();
  const plan=options.goldPlan||parsed.plan;
  if(plan.type==='creative')return blocked('creative','Creative answer, not checked.');
  if(plan.type==='clarify')return ask(plan.reason);
  if(plan.type==='unsupported'||!plan.relations?.length)return unknown('That request is outside the supported facts.');
  if(options.goldEvidence?.length)return answer(plan,options.goldEvidence);
  if(mode==='B'){
    if(!durable(parsed.plan)||!durable(plan))return blocked('unavailable','Direct memory cannot follow links or infer temporary details.');
    const lookup=await directCapability(snapshot,parsed.plan,options);
    const row=await lookup(plan.anchor,plan.relations[0]);
    if(row?.blocked)return ask(row.reason);
    if(!row)return unknown('Missing '+plan.relations[0]+' for '+plan.anchor+'.');
    // A visible objection can veto the one licensed read. It cannot supply
    // another key or provide a replacement value in memory-only mode.
    const group=parsed.visible.get(key(plan.anchor,plan.relations[0]));
    if(group&&(group.disputes.length||group.rejected.some(r=>same(r.value,row.value))||
      group.current&&!same(group.current.value,row.value)))
      return ask('The saved '+row.relation+' is disputed. Which value should I use?');
    return answer(plan,[row]);
  }
  const lookup=mode==='D'?await provider(snapshot,options):null;
  return graph({visible:parsed.visible,lookup,plan});
}

const canonical=s=>s.normalize('NFC').toLowerCase().replace(/[.!]$/,'').replace(/\s+/g,' ').trim();
// Accept only an exact, complete assertion of the final edge (or a single
// literal answer). An extra clause, different tense, or negation fails closed.
export function check(t,raw){
  const plain=raw.status==='ok'?raw.text.trim():'';
  const fallback=(checked,origin,reason)=>({checked,origin,verified:false,failure:reason});
  if(t.status==='creative'||t.plan.type==='creative')return fallback(plain||'No reply.','Unverified writing','No factual verification');
  if(t.status==='clarify')return fallback(t.reason,'Clarification',t.reason);
  if(t.status!=='verified')return fallback(t.status==='unavailable'?'Unavailable':'I don’t know. '+t.reason,
    t.status==='unavailable'?'Unavailable':'Unknown',t.reason);
  const row=t.evidence.at(-1);
  if(row.relation==='intent'){
    const listen=t.value==='listen',suggest=t.value==='suggest';
    const checked=listen?'I’m listening. Take your time.':suggest?'Try writing down one small step you can take today.':
      t.value==='summarise'?'What should I summarise?':'What should I draft?';
    const can=listen||suggest;
    return {checked,origin:'Action from evidence',verified:can,failure:can?'':'Missing material to act on'};
  }
  const exact=t.plan.target?(t.value==='yes'?'Yes.':'No.'):t.plan.time==='past'?
    row.subject+' used to live in '+row.value+'.':render(row);
  const matches=!!plain&&[t.value,exact].some(s=>canonical(s)===canonical(plain));
  return {checked:matches?plain:exact,origin:matches?'Verified writer':'Checked from evidence',
    verified:true,failure:matches?'':plain?'The draft is not an exact supported assertion.':'No usable draft.'};
}
