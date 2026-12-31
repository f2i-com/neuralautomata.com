// One private, reviewable workspace. 6.2 adds a real You/name cell key and
// keeps all personal attributes under "You", independently of the name value.
import {createGrid} from '../../recall-conversation/memory/grid.mjs';
import {fields,same} from '../../recall-conversation/story/board.mjs';
import {extract} from '../../recall-conversation/prose/read.mjs';
import {key,clone,fingerprint,readProposals} from '../memory.mjs';

export const PERSONAL='You';
export const durable=relation=>relation==='name'||fields.includes(relation);
const proper=/^\p{Lu}[\p{L}\p{M}'-]*(?: \p{Lu}[\p{L}\p{M}'-]*){0,3}$/u;
const guarded=/\b(?:would|might|if|or|could|think|maybe|unless|supposedly|apparently|heard|not|no longer|used to|was|would|wish|never|don't|formerly|will|perhaps|probably|instead of|said|says|claims|suppose|imagine|I guess|someone|anyone|nowhere)\b/i;
const refuse=/\b(?:don['’]?t|do not|never|stop|no)\s+(?:save|store|remember|saving|storing|remembering|keep|keeping|record|recording)\b|\b(?:withdraw (?:my )?consent|forget that|without saving|keep (?:it|this) private)\b/i;
export const clean=s=>s.normalize('NFC').replace(/[’‘]/g,"'").trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
const title=s=>s.split(' ').map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' ');
export function personName(value){
  if(!value||value.length>48||guarded.test(value)||/\b(?:you|me|it|that|someone|anyone|my|your|unknown|the|this|am|an|and|please|instead|from|is|there|here|in|likes?|name|we|our|they|her|him|them|he|she|what|when|who|why|how|i|yes|no|now|not|with|but|too|as|on|a|really|called|because|currently)\b/i.test(value))return null;
  const pretty=title(value);
  return proper.test(pretty)?pretty:null;
}

function personal(line,correction){
  let text=line.replace(/^i'm /i,'I am ').replace(/^i've /i,'I have ').replace(/^my name's /i,'My name is ');
  const intro=text.match(/^(?:my (?:first )?name is|call me|i am (?:called|named)|you can call me) (.+)$/i);
  if(intro){
    const value=personName(intro[1]);
    if(value)return {subject:PERSONAL,relation:'name',value,correction};
    return;
  }
  const city=text.match(/^(?:i (?:(?:now|currently) )?(?:live in|(?:have )?moved to|am (?:now )?(?:living|based) in)|my (?:home )?city is) (?:now )?(.+?)( now)?$/i);
  if(city){
    const value=personName(city[1]);
    if(value)return {subject:PERSONAL,relation:'city',value,correction:correction||/\b(?:moved|now)\b/i.test(text)};
    return;
  }
  const friendship=text.match(/^(?:my (?:best )?friend is|i am (?:best )?friends with) (.+)$/i);
  if(friendship){
    const value=personName(friendship[1]);
    if(value)return {subject:PERSONAL,relation:'friend',value,correction};
    return;
  }
  // A short first-person interest can be more specific than the named
  // Story hobby vocabulary. Do not accept joined claims or instructions.
  const interest=text.match(/^(?:i (?:really )?(?:like|love|enjoy|am into)|my (?:favourite |favorite )?hobby is) (.+)$/i);
  if(interest&&/^[\p{L}'-]+(?: [\p{L}'-]+){0,3}$/u.test(interest[1])&&
     !/\b(?:and|because|then|but|that|you|me|my|it|they|them|this|remember|save|he|she|him|her|they|us|is|are|at|to|now|instead|nothing|no|so|very|too)\b/i.test(interest[1]))
    return {subject:PERSONAL,relation:'hobby',value:interest[1],correction};
  // Use the Story reader's exact vocabulary for durable jobs, pets and instruments.
  text=text.replace(/^i (?:really )?(?:like|love|enjoy|am into) /i,'I enjoy ')
    .replace(/^i am an? /i,'I work as a ').replace(/^i am working as /i,'I work as ');
  const canonical=text.replace(/^i /i,'Person ').replace(/^my /i,"Person's ");
  if(canonical!==text){
    const {proposals}=extract(canonical);
    if(proposals.length===1&&proposals[0].subject==='Person'){
      const {relation,value}=proposals[0];
      return {subject:PERSONAL,relation,value,correction};
    }
  }
  // Bare introductions require an explicit capitalised name to avoid
  // storing an emotion, nationality, workplace or other description.
  const short=text.match(/^I am (\p{Lu}[\p{L}'-]*)$/u);
  if(short&&!/^(?:Happy|Good|Okay|Fine|Tired|Busy|Sorry|Here|Sad|Great|Bored|Excited|Ready|Listening|Back|Feeling|Home|New|Australian|English|Well|Hungry|Sick|Confused|Grateful|Scared|Lost|Working)$/.test(short[1])){
    const value=personName(short[1]);
    if(value)return {subject:PERSONAL,relation:'name',value,correction};
  }
}

export function claims(span){
  if(/[?"“”«»]|^['‘]/.test(span.trim()))return [];
  const text=clean(span);
  const base=readProposals(span).proposals;
  if(base.length)return base;
  if(guarded.test(text))return [];
  const start=text.replace(/^(?:hey|hi|hello|g'day)(?: there)?[,! ]+/i,'').trim();
  let line=start.replace(/^(?:actually|correction|in fact|i meant|sorry|scratch that|on second thought|remember(?: that)?|please remember(?: that)?)[,:]?\s+/i,'');
  const correction=line!==start&&!/^(?:please )?remember\b/i.test(start);
  const split=line.split(/,\s*(?:and )?| and /i);
  const staged=[];
  for(let part of split){
    part=part.trim();
    if(staged.length&&staged.at(-1).subject===PERSONAL&&/^(?:live|like|love|enjoy|play|work|have) /i.test(part))part='I '+part;
    const p=personal(part,correction);
    if(p)staged.push({...p,source:span,reporter:null});
    else {
      const r=readProposals(part.replace(/^(.+?) (?:likes|loves) /i,'$1 enjoys ')).proposals;
      if(!r.length||r.some(f=>f.reporter))return [];
      for(const f of r)staged.push({...f,source:span,correction:correction||f.correction});
    }
  }
  return staged;
}

const seal=(revision,grid,meta)=>{
  const body={schema:'recall-six-two/1',revision,grid,meta};
  return {...body,check:fingerprint(body)};
};
const valid=ok=>{if(!ok)throw Error('Invalid Recall 6.2 snapshot. Restore a checked copy or clear this workspace.')};
const validTurn=t=>Number.isSafeInteger(t)||typeof t==='string'&&/^[A-Za-z0-9_.:-]{1,72}$/.test(t);
function load(s){
  valid(s?.schema==='recall-six-two/1'&&Number.isSafeInteger(s.revision)&&s.revision>=0&&Array.isArray(s.meta)&&
    s.meta.length<=64&&s.grid?.labels?.length===s.meta.length&&s.check===seal(s.revision,s.grid,s.meta).check);
  const board=createGrid();
  board.load(s.grid);
  s.meta.forEach((m,i)=>{
    const [subject,relation,gen]=s.grid.labels[i];
    valid(durable(relation)&&(relation!=='name'||subject===PERSONAL)&&
      m?.approved===true&&m.scope==='durable'&&m.id===key(subject,relation)&&gen===m.generation&&
      validTurn(m.sourceTurn)&&Number.isSafeInteger(m.revision)&&m.revision>0&&m.revision<=s.revision&&
      Object.keys(m).sort().join()==='approved,generation,id,revision,scope,sourceTurn');
  });
  valid(s.pendingKeys===undefined||Array.isArray(s.pendingKeys)&&s.pendingKeys.every(k=>typeof k==='string'));
  return board;
}

export function reader(s,{missing=false}={}){
  const board=load(s);
  return (subject,relation)=>{
    const id=key(subject,relation);
    if(s.pendingKeys?.includes(id))return {blocked:true,reason:'Please review the pending '+relation+' first.'};
    const n=s.meta.findIndex(m=>m.id===id);
    if(missing||n<0)return null;
    const {value,index,rank}=board.probe(subject,relation);
    if(!value)return null;
    const cell=s.grid.records.find(r=>r[0]===index);
    valid(cell&&cell[1]===n&&cell[2]===s.meta[n].generation&&cell[3]===value);
    return {...s.meta[n],subject:s.grid.labels[n][0],relation,value,source:'cell',index,rank,copies:board.locate(subject,relation).length};
  };
}

export async function workspace({initial,save=()=>{},clear=()=>{}}={}){
  let state=initial?clone(initial):seal(0,createGrid().save(),[]);
  let grid=load(state),pending=null,busy=false,sequence=0,last=null;
  state=seal(state.revision,grid.save(),state.meta);
  const entries=()=>grid.entries().map(r=>({...r,...state.meta.find(m=>m.id===key(r.subject,r.relation))}));
  const snapshot=()=>({...clone(state),pendingKeys:pending?.items.filter(i=>!i.duplicate).map(i=>i.id)||[]});
  function preview(text,turn='user'){
    if(busy)throw Error('Save in progress.');
    if(typeof text!=='string'||!text.trim()||text.length>4096)throw Error('Enter a passage of up to 4,096 characters.');
    const skipped=[],items=[];
    for(const piece of text.match(/[^.!?\n]+[.!?]*/g)||[]){
      const span=piece.trim();
      if(!span)continue;
      const facts=refuse.test(text)?[]:claims(span);
      if(!facts.length)skipped.push(span);
      for(const p of facts){
        const id=key(p.subject,p.relation);
        if(items.some(x=>x.id===id&&same(x.value,p.value)))continue;
        const current=grid.read(p.subject,p.relation);
        items.push({...p,id,current,span,approved:false,scope:'pending',revision:state.revision,duplicate:same(current,p.value)});
      }
    }
    for(const r of items){
      r.conflict=items.some(x=>x!==r&&x.id===r.id)||!!r.current&&!r.duplicate;
      r.kind=r.duplicate?'duplicate':r.reporter||items.some(x=>x!==r&&x.id===r.id)?'conflict':
        r.current?r.correction?'correction':'conflict':'add';
    }
    pending={revision:state.revision+'.'+(++sequence),items,skipped,sourceTurn:validTurn(turn)?turn:'user'};
    last=null;
    return clone(pending);
  }
  async function stage(update,erase=false){
    if(busy)throw Error('Save in progress.');
    busy=true;
    try{
      const copy=load(state),next=state.revision+1,meta=update(copy,next);
      const candidate=seal(next,copy.save(),meta),checked=load(candidate);
      if(erase)await clear();else await save(clone(candidate));
      grid=checked;state=candidate;pending=last=null;
      return next;
    }finally{busy=false}
  }
  async function commit(indices,revision){
    const tag=JSON.stringify([indices,revision]);
    if(!pending&&last?.tag===tag)return last.revision;
    if(!pending||pending.revision!==revision)throw Error('Stale review. Read the facts again.');
    const rows=indices.map(i=>Number.isInteger(i)&&pending.items[i]);
    if(!rows.length||rows.some(r=>!r||r.duplicate)||new Set(rows.map(r=>r.id)).size!==rows.length)
      throw Error('Choose one new value per fact.');
    const sourceTurn=pending.sourceTurn;
    const version=await stage((b,next)=>{
      for(const r of rows)b.teach(r.subject,r.relation,r.value);
      for(const r of rows)valid(same(b.read(r.subject,r.relation),r.value)&&b.locate(r.subject,r.relation).length>0);
      return b.save().labels.map(([subject,relation,generation])=>{
        const id=key(subject,relation);
        return rows.some(r=>r.id===id)?{id,revision:next,generation,approved:true,sourceTurn,scope:'durable'}:state.meta.find(m=>m.id===id);
      });
    });
    last={tag,revision:version};
    return version;
  }
  async function forget(id){
    if(!state.meta.some(m=>m.id===id))return;
    return stage(b=>{
      b.reset();
      const meta=[];
      for(const r of entries().filter(r=>r.id!==id)){
        const generation=b.teach(r.subject,r.relation,r.value).revision;
        meta.push({...state.meta.find(m=>m.id===r.id),generation});
      }
      if(meta.length!==state.meta.length-1)throw Error('Another key is damaged. Restore a copy before forgetting.');
      return meta;
    });
  }
  return {entries,snapshot,preview,commit,forget,reject(){pending=last=null},
    sleep:()=>stage(b=>{b.sleep();return state.meta}),
    clear:()=>stage(b=>{b.reset();return []},true)};
}
