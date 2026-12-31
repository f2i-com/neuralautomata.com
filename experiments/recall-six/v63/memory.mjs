// Proposal parsing is separate from the workspace. Only explicit, complete
// statements reach the review, and their original wording stays attached.
import {createGrid} from '../../recall-conversation/memory/grid.mjs';
import {same} from '../../recall-conversation/story/board.mjs';
import {key,clone,fingerprint} from '../memory.mjs';
import {claims as parse,clean,personName,PERSONAL,durable} from '../v62/memory.mjs';
export {clean,personName,PERSONAL,durable};

const refuse=/\b(?:don['’]?t|do not|never|stop|no)\s+(?:save|store|remember|saving|storing|remembering|keep|keeping|record|recording)\b|\b(?:withdraw (?:my )?consent|forget that|without saving|keep (?:it|this) private)\b/i;

const inadmissible=/\b(?:if|but|or|maybe|might|would|could|should|suspect|think|wish|guess|possibly|suppose|perhaps|unlikely|apparently|probably|rumou?r|reportedly|hoping|planning|visiting|used to|never|not|no longer|formerly|previously|will|instead of|next year|soon|yesterday|tomorrow|years? ago)\b|n't\b/i;

// Normalise roles first. "From" and "visiting" are not addresses, and
// "like to be a pilot" cannot justify an occupation.
function canonical(s){
  return s.replace(/^(?:hi|hey|hello)(?: there)?[, ]+/i,'')
    .replace(/^(?:for (?:the record|context)|by the way|just so you know|as it happens|a bit about me|these days|right now|currently|at the moment|nowadays)[,:]?\s+/i,'')
    .replace(/,? (?:these days|at (?:the )?moment|right now|nowadays|currently|for now)$/i,'')
    .replace(/^(?:in my (?:free|spare) time|for fun|outside (?:of )?work|on weekends)[, ]+(?=i )/i,'')
    .replace(/^i'm\b/i,'I am').replace(/^i've\b/i,'I have')
    .replace(/^(?:my (?:friends|family|mates)|(?:most )?(?:people|folks)|everyone) (?:usually )?(?:call|calls|know) me (?:as )?/i,'My name is ')
    .replace(/^(?:i (?:usually )?(?:go by|answer to|am known as)|(?:my )?(?:given name|nickname) is|(?:you can )?just call me|please call me) /i,'My name is ')
    .replace(/^(.+?) (?:have |has )?(?:just |recently )?(?:moved|relocated) to (.+)$/i,'$1 moved to $2')
    .replace(/^(.+?) (?:have |has )?(?:settled|set up home) in /i,'$1 now lives in ')
    .replace(/^(.+?) (?:usually |currently )?(?:calls?|considers?) (.+?) (?:my |their |his |her )?home$/i,'$1 lives in $2')
    .replace(/^(?:my )?(?:home|home base|current city)(?:'s| is) (?:now )?(?:in )?/i,'I live in ')
    .replace(/^(.+?)'s (?:home|home base|current city)(?:'s| is) (?:in )?/i,'$1 lives in ')
    .replace(/^(.+?) is (?:where (.+?) lives?|home (?:for|to) (.+?))$/i,(_,city,a,b)=>(a||b)+' lives in '+city)
    .replace(/^(.+?) (?:is|are|am) (?:currently |now )?(?:based out of|settled in|living over in) /i,'$1 lives in ')
    .replace(/^(.+?) (?:is|am|are) (?:currently |now )?(?:based|living) in /i,'$1 lives in ')
    .replace(/^(.+?)'s (?:based|living) in /i,'$1 lives in ')
    .replace(/^(.+?) (?:resides?|lives? (?:over|down|up)) in /i,'$1 lives in ')
    .replace(/^(.+?) (?:earns?|makes?) (?:my |his |her |their |a )?living as /i,'$1 works as ')
    .replace(/^(.+?) (?:is|am|are) (?:currently )?employed as /i,'$1 works as ')
    .replace(/^(.+?) (?:is|am|are) (?:a |the )?(?:best )?friend of /i,'$1 is friends with ')
    .replace(/^(.+?) (?:has|have) a (?:best )?friend (?:called|named) /i,'$1 is friends with ')
    .replace(/^(.+?) practi[cs]es? (?:the )?/i,'$1 plays the ')
    .replace(/^(.+?) (?:work|works) (?:full[- ]time |part[- ]time )?as (.+?)(?: for a living| by trade)$/i,'$1 works as $2')
    .replace(/^(.+?) (?:is|am) (an? .+?) (?:for a living|by trade)$/i,'$1 works as $2')
    .replace(/^(.+?) (?:keeps?|has got|have got) (an? )(?:pet )?/i,'$1 has $2')
    .replace(/^(.+?) (?:is|am|are) (?:really |very )?(?:into|keen on|fond of|passionate about|a fan of) /i,'$1 enjoys ')
    .replace(/^(.+?) (?:really |absolutely )?(?:likes?|loves?|enjoys?) (.+?)(?: for fun| in (?:my|his|her|their) (?:free|spare) time)$/i,'$1 enjoys $2')
    .replace(/^(.+?) (?:really |absolutely )?(?:likes?|loves?) /i,'$1 enjoys ')
    .replace(/^my (?:favou?rite )?(?:pastime|thing to do|way to relax) is /i,'I enjoy ')
    .replace(/^i spend my (?:free|spare) time /i,'I enjoy ')
    .replace(/^(.+?) is my (?:favou?rite )?(?:hobby|pastime)$/i,'I enjoy $1')
    .replace(/^me lives in /i,'I live in ')
    .replace(/^i (?:now )?(lives|works|enjoys|has|plays|is) /i,(_,verb)=>'I '+({lives:'live',works:'work',enjoys:'enjoy',has:'have',plays:'play',is:'am'})[verb.toLowerCase()]+' ');
}

export function claims(span){
  if(/[?"“”«»]|^['‘]/.test(span.trim())||refuse.test(span))return [];
  const text=clean(span);
  // Retain the earlier reader's guarded treatment of conflicts and reports.
  if(inadmissible.test(text)||/\b(?:said|heard|says|claims|reports|according to)\b/i.test(text))
    return parse(span).filter(p=>p.reporter);
  const content=text.replace(/^(?:actually|correction|in fact|i meant|sorry|scratch that|on second thought|update|quick update|small correction|change of plans|make that)[,:]?\s+/i,'');
  const correction=content!==text||/\b(?:now|relocated|moved|settled)\b/i.test(content);
  const line=canonical(content);
  const normalized=line.split(/(,\s*(?:and )?| and )/i).map((part,i)=>i%2?part:canonical(part)).join('');
  const candidates=parse(normalized);
  return candidates.map(p=>({...p,source:span,correction:correction||p.correction}));
}

const seal=(revision,grid,meta)=>{
  const body={schema:'recall-six-three/1',revision,grid,meta};
  return {...body,check:fingerprint(body)};
};
const valid=ok=>{if(!ok)throw Error('Invalid Recall 6.3 snapshot. Restore a checked copy or clear this workspace.')};
const validTurn=t=>Number.isSafeInteger(t)||typeof t==='string'&&/^[A-Za-z0-9_.:-]{1,72}$/.test(t);
function load(s){
  valid(s?.schema==='recall-six-three/1'&&Number.isSafeInteger(s.revision)&&s.revision>=0&&Array.isArray(s.meta)&&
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
