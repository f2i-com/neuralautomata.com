import {claimStatus} from '../recall-labs/contradiction-policy.mjs';
import {protectedTurn,copyLedger,repairCurrent,quietStep} from '../discourse/protect.mjs';
import {applyTurn} from './turns.mjs';
import {adjudicate} from './trust.mjs';

const banks=64,dim=48,rows=5;
const equal=(a,b)=>a.toLowerCase()===b.toLowerCase();
const number=x=>Number.isFinite(x)&&Number.isFinite(Math.fround(x));
export function dumpClaims(book){
  return {schema:1,entries:Array.from(book,([bank,c])=>({bank,...c,alternate:c.alternate?Array.from(c.alternate):null}))};
}
export function restoreClaims(raw,lex,g,mask){
  const book=new Map();
  // Existing protected Recall 4 saves predate attributed speech.
  if(raw===undefined)return book;
  if(raw?.schema!==1||!Array.isArray(raw.entries)||raw.entries.length>banks)throw Error('Invalid report history');
  const label=s=>typeof s==='string'&&s.trim()&&s.length<=64&&!/[\u0000-\u001f]/.test(s);
  for(const item of raw.entries){
    const {bank,person,topic,source,locked,alternate,other}=item;
    if(!Number.isInteger(bank)||bank<0||bank>=banks||!g.current[bank]||book.has(bank)||
      !Number.isInteger(person)||!lex.names[person]||!Number.isInteger(topic)||!lex.topics[topic]||
      bank!==topic*8+person||!label(source)||typeof locked!=='boolean'||
      (alternate===null?other!==null:locked||!label(other)||!Array.isArray(alternate)||alternate.length!==rows*dim||
        alternate.some((x,i)=>!number(x)||mask[bank+banks*Math.floor(i/dim)]&&x!==0)))
      throw Error('Invalid report state');
    const review=item.review??null;
    if(review!==null&&(!alternate||!['offer','ask','audit','defer'].includes(review)))throw Error('Invalid review');
    const original=item.original??null;
    if(original!==null&&(review!=='offer'||![source,other].includes(original)))throw Error('Invalid original reporter');
    book.set(bank,{person,topic,source,locked,alternate:alternate&&Float32Array.from(alternate),other,review,original});
  }
  return book;
}
export const disputes=(book,lex)=>Array.from(book.values()).filter(c=>c.alternate)
  .map(c=>({name:lex.names[c.person],topic:lex.topics[c.topic]}));

// Both claims live at the same address and experience the same erasures.
// Only contested banks allocate another 5 x 48 floats. No answer labels
// or value indices are kept in the report history.
export function applyMask(book,mask){
  for(const [b,c] of book)if(c.alternate){
    for(let i=0;i<rows;i++)if(mask[b+i*banks])c.alternate.fill(0,i*dim,(i+1)*dim);
  }
}
export function repairPairs(s,model){
  const before=s.mask.slice(),result=repairCurrent(model.cells,s.mask,s.guard);
  if(result.restored)for(const [b,c] of s.book)if(c.alternate){
    // All valid rows of a committed alternative have the same generation.
    const copies=c.alternate.slice(),holes=Array.from({length:rows},(_,i)=>before[b+i*banks]);
    for(let pass=0;pass<4;pass++){
      const donors=holes.slice();
      for(let i=0;i<rows;i++)if(holes[i]&&!s.mask[b+i*banks]){
        const src=donors[i-1]===0?i-1:donors[i+1]===0?i+1:-1;
        if(src<0)continue;
        copies.copyWithin(i*dim,src*dim,(src+1)*dim);holes[i]=0;
      }
    }
    s.book.set(b,{...c,alternate:copies});
  }
  return result;
}
export function question(name,topic,lex){
  return {name,topic,kind:'ask',ids:[4,5,12+lex.names.indexOf(name),80+lex.topics.indexOf(topic),3]};
}
function readable(r){return !r.unavailable&&!r.needsRepair&&r.word!=='Unknown'&&
  ((r.token>=20&&r.token<32)||(r.token>=88&&r.token<140))}

// A second candidate is always decoded through a temporary neural read.
async function inspect(model,s,q,bank,cells=null){
  const snapshot=model.snapshot();
  try{
    if(cells)for(let i=0;i<rows;i++)
      model.cells.set(cells.subarray(i*dim,(i+1)*dim),(bank+i*banks)*dim);
    const r=await protectedTurn(applyTurn,model,q,s.lex,false,s.mask,true,s.guard);
    s.tokens+=r.tokens;
    return r.bank===bank&&readable(r)?r:null;
  }finally{model.restore(snapshot)}
}
function item(word,source){return {word,source,status:word?'active':'erased'}}
export async function readClaim(model,s,turn,adaptive){
  const r=await protectedTurn(applyTurn,model,turn,s.lex,!s.turns,s.mask,adaptive,s.guard);
  s.tokens+=r.tokens;
  const c=s.book.get(r.bank);
  if(!c||c.person!==s.lex.names.indexOf(turn.name)||c.topic!==s.lex.topics.indexOf(turn.topic))return r;
  if(!c.alternate)return {...r,locked:c.locked,source:c.source};
  if(!readable(r))return {...r,unavailable:!r.needsRepair,word:r.needsRepair?'Needs repair':'Unavailable'};
  const alt=await inspect(model,s,question(turn.name,turn.topic,s.lex),r.bank,c.alternate);
  const choices=[item(r.word,c.source),item(alt?.word,c.other)];
  const state=claimStatus(choices);
  if(state==='unavailable')return {...r,word:'Unavailable',unavailable:true};
  if(state==='disputed')return {...r,word:'Disputed',choices};
  return r;
}

export async function writeClaim(model,s,turn,final){
  if(s.mask.some(Boolean))repairPairs(s,model);
  const before=model.snapshot(),holes=s.mask.slice(),guard=copyLedger(s.guard);
  const r=await protectedTurn(applyTurn,model,turn,s.lex,!s.turns,holes,false,guard,s.turns+1,false);
  s.tokens+=r.tokens;
  const {bank}=r,person=s.lex.names.indexOf(turn.name),topic=s.lex.topics.indexOf(turn.topic);
  const source=turn.source||'You',report=turn.intent==='report',correction=turn.intent==='correct';
  const old=s.book.get(bank);
  if(bank!==topic*8+person)throw Error('I could not identify that memory. Try using a full name.');
  let take=true,record={person,topic,source,locked:correction,alternate:null,other:null};
  const q=question(turn.name,turn.topic,s.lex);
  if(old?.alternate&&correction&&!turn.source){
    // Check the two old values before committing the human correction.
    // A self-report attributed to a speaker cannot grade that speaker.
    const after=model.snapshot();
    model.restore(before);
    const first=await inspect(model,s,q,bank);
    const second=await inspect(model,s,q,bank,old.alternate);
    model.restore(after);
    if(first&&second)r.change=adjudicate(s.trust,turn.topic,
      [item(first.word,old.source),item(second.word,old.other)],turn.value);
  }
  if(s.guard.current[bank]&&!correction){
    const after=model.snapshot();
    // Rejected writes may update short-term focus but cannot nudge even
    // one unrelated memory cell through a weak gate.
    model.restore(before);
    const current=await inspect(model,s,q,bank);
    if(!current){
      if(report){take=false;r.lost=true}
    }else if(old?.locked&&report){
      take=false;r.blocked=true;
    }else if(equal(current.word,turn.value)){
      take=false;r.agreed=true;
    }else if(old?.alternate){
      take=false;
      const other=await inspect(model,s,q,bank,old.alternate);
      if(!other||!equal(other.word,turn.value))r.full=true;
    }else{
      take=false;
      const cells=new Float32Array(dim*rows);
      for(let i=0;i<rows;i++)cells.set(after.cells.slice(bank*dim,(bank+1)*dim),i*dim);
      const candidate=await inspect(model,s,q,bank,cells);
      if(!candidate||!equal(candidate.word,turn.value))throw Error('I could not read that report reliably. Please rephrase it.');
      const prior=old?.source||'You';
      s.book.set(bank,{...record,source:prior,other:source,alternate:cells});
    }
    model.restore(take?after:{...before,focus:after.focus});
  }
  if(take){s.guard=guard;s.mask=holes;s.book.set(bank,record)}
  r.stored=take;
  s.turns++;
  if(final)for(let i=0;i<4;i++)quietStep(model.cells,s.mask,s.guard);
  if(s.book.get(bank)?.alternate){
    const focus=model.focus.slice();
    const pending=await readClaim(model,s,q,true);
    model.focus.set(focus);
    if(!pending.choices)throw Error('Please restate the correct fact with “Actually”.');
    r.choices=pending.choices;
  }
  return r;
}
