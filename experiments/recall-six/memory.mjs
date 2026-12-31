// A persisted value lives only on the original 16 x 16 learned grid. No shadow dictionary.
import {createBoard,fields,same} from '../recall-conversation/story/board.mjs';
import {createGrid} from '../recall-conversation/memory/grid.mjs';
import {extract} from '../recall-conversation/prose/read.mjs';
export const clone=x=>JSON.parse(JSON.stringify(x));
const norm=x=>x.trim().replace(/\s+/g,' ').normalize('NFC').toLowerCase();
export const key=(subject,relation)=>encodeURIComponent(norm(subject))+'/'+relation;
export function fingerprint(x){
  // Accidental corruption / repeatability check only. Never used to recover a value.
  let h=2166136261;
  const text=JSON.stringify(x);
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  return (h>>>0).toString(16).padStart(8,'0');
}
const valid=v=>{if(!v)throw Error('Invalid Recall 6 snapshot. Restore a validated copy or clear this workspace.')};
function seal(revision,grid,meta){
  const state={schema:'recall-six/1',revision,grid,meta};
  return {...state,check:fingerprint(state)};
}
function validate(s){
  valid(s?.schema==='recall-six/1'&&Number.isSafeInteger(s.revision)&&s.revision>=0&&Array.isArray(s.meta)&&s.meta.length<=64);
  valid(Array.isArray(s.grid?.labels)&&s.meta.length===s.grid.labels.length);
  for(const [i,m] of s.meta.entries()){
    const [subject,relation,generation]=s.grid.labels[i];
    valid(fields.includes(relation)&&m?.id===key(subject,relation)&&m.generation===generation&&
      m.approved===true&&m.scope==='durable'&&Number.isSafeInteger(m.revision)&&m.revision>0&&m.revision<=s.revision&&
      (Number.isSafeInteger(m.sourceTurn)||/^[A-Za-z0-9_.:-]{1,72}$/.test(m.sourceTurn))&&
      Object.keys(m).sort().join()==='approved,generation,id,revision,scope,sourceTurn');
  }
  valid(s.check===seal(s.revision,s.grid,s.meta).check);
  if(s.pendingKeys!==undefined)valid(Array.isArray(s.pendingKeys)&&s.pendingKeys.every(x=>typeof x==='string'));
}
function sourceId(turn){
  return Number.isSafeInteger(turn)||typeof turn==='string'&&/^[A-Za-z0-9_.:-]{1,72}$/.test(turn)?turn:'user';
}
const withdrawn=s=>/\b(?:do not|don't|don’t|never|stop)\s+(?:save|remember|store|saving|storing)\b|\bwithdraw (?:my )?consent\b/i.test(s);
export function readProposals(text){
  if(withdrawn(text))return {proposals:[],skipped:[text]};
  const proposals=[],skipped=[];
  for(const chunk of text.match(/[^.!?\n]+[.!?]*/g)||[]){
    const span=chunk.trim();
    if(!span)continue;
    if(/["“”«»]|^['‘]|[?]|^(?:what if|suppose|imagine|if|might)\b/i.test(span)){skipped.push(span);continue}
    // An indirect report is a reason to review a conflict, never an implicit correction.
    const reported=span.match(/^(\p{L}[\p{L}'-]*) (?:said|says|claims|reports|reckons|heard|has heard|was told|told me|was informed) (?:that )?(.+)$/iu)
      ||span.match(/^according to (\p{L}[\p{L}'-]*),\s*(.+)$/iu);
    const source=reported?.[2]||span;
    const parts=source.replace(/^(?:actually|correction|in fact)[:,]?\s+/i,'').replace(/[.!]$/,'').match(/^(\p{Lu}[\p{L}'-]*) visited (\p{Lu}[\p{L}'-]*) but lives in (\p{Lu}[\p{L}'-]*)$/u);
    const result=extract(parts?parts[1]+' lives in '+parts[3]+'.':source);
    if(!result.proposals.length)skipped.push(span);
    for(const p of result.proposals)proposals.push({...p,source:span,reporter:reported?.[1]||null});
  }
  return {proposals,skipped};
}
async function opened(s){
  validate(s);
  const b=await createBoard();
  b.load(s.grid);
  return b;
}
function entriesOf(b,meta){
  return b.entries().map(r=>({...r,...meta.find(m=>m.id===key(r.subject,r.relation))}));
}
export async function workspace({initial,save=()=>{},clear=()=>{}}={}){
  let state=initial?clone(initial):seal(0,createGrid().save(),[]);
  let board=await opened(state),review=null,busy=false,last=null,sequence=0;
  state=seal(state.revision,board.save(),state.meta);
  const entries=()=>entriesOf(board,state.meta);
  const snapshot=()=>({...clone(state),pendingKeys:review?.items.filter(r=>r.kind!=='duplicate').map(r=>r.id)||[]});
  function preview(text,turn='user'){
    if(busy)throw Error('Save in progress.');
    const facts=readProposals(text);
    const {items,skipped}=board.inspect(text,()=>facts);
    // A second preview invalidates the first even if no write has occurred.
    review={revision:state.revision+'.'+(++sequence),base:state.revision,sourceTurn:sourceId(turn),skipped,items:items.map(row=>{
      const p=facts.proposals.find(p=>key(p.subject,p.relation)===key(row.subject,row.relation)&&same(p.value,row.value));
      const kind=row.duplicate?'duplicate':p.reporter||items.some(r=>r!==row&&key(r.subject,r.relation)===key(row.subject,row.relation))?'conflict':
        row.current?p.correction?'correction':'conflict':'add';
      return {...row,id:key(row.subject,row.relation),kind,revision:state.revision,span:row.source,reporter:p.reporter,approved:false,scope:'pending'};
    })};
    last=null;
    return clone(review);
  }
  async function stage(fn,erase=false){
    if(busy)throw Error('Save in progress. Please wait.');
    busy=true;
    try{
      const next=state.revision+1;
      const {grid,meta}=await fn(next);
      const candidate=seal(next,grid,meta);
      const checked=await opened(candidate);
      // The adapter must acknowledge a complete save before any live state changes.
      if(erase)await clear();else await save(clone(candidate));
      board=checked;state=candidate;review=null;last=null;
      return next;
    }finally{busy=false}
  }
  async function commit(indices,revision){
    const tag=JSON.stringify([indices,revision]);
    if(!review&&last?.tag===tag)return last.revision;
    if(!review||review.base!==state.revision||revision!==review.revision)throw Error('Stale review. Read the facts again.');
    const rows=indices.map(i=>Number.isInteger(i)&&review.items[i]);
    if(!rows.length||rows.some(x=>!x||x.duplicate)||new Set(rows.map(r=>r.id)).size!==rows.length)
      throw Error('Choose one new value per fact.');
    const sourceTurn=review.sourceTurn;
    const version=await stage(async next=>{
      const b=await opened(state);
      b.preview('Selected facts',()=>({proposals:rows,skipped:[]}));
      b.commit(rows.map((_,i)=>i));
      const grid=b.save();
      const meta=grid.labels.map(([s,r,generation])=>{
        const id=key(s,r);
        const selected=rows.find(x=>x.id===id);
        if(!selected)return state.meta.find(m=>m.id===id);
        return {id,revision:next,generation,approved:true,sourceTurn,scope:'durable'};
      });
      for(const row of rows){
        const probe=await b.lookup(row);
        valid(probe.current&&same(probe.current.value,row.value)&&probe.copies>0);
      }
      return {grid,meta};
    });
    last={tag,revision:version};return version;
  }
  async function forget(id){
    if(!state.meta.some(m=>m.id===id))return;
    return stage(()=>{
      const grid=createGrid(),meta=[];
      for(const row of entries().filter(r=>r.id!==id)){
        const gen=grid.teach(row.subject,row.relation,row.value).revision;
        meta.push({...state.meta.find(m=>m.id===row.id),generation:gen});
      }
      if(meta.length!==state.meta.length-1)throw Error('Another key is damaged. Restore a copy before forgetting.');
      return {grid:grid.save(),meta};
    });
  }
  const sleep=()=>stage(()=>{
    const g=createGrid();g.load(state.grid);g.sleep();
    return {grid:g.save(),meta:clone(state.meta)};
  });
  return {snapshot,entries,preview,commit,forget,sleep,reject:()=>{review=null;last=null},
    clear:()=>stage(()=>({grid:createGrid().save(),meta:[]}),true)};
}
// Test perturbation preserves the directory, metadata and activation prototypes.
export function erased(snapshot,id=null){
  validate(snapshot);
  const s=clone(snapshot),g=s.grid;
  g.records=g.records.filter(([index,n])=>{
    if(id!==null&&s.meta[n].id!==id)return true;
    g.holes.push(index);return false;
  });
  return {...seal(s.revision,g,s.meta),pendingKeys:s.pendingKeys||[]};
}
export async function provider(s,{kv=false,missing=false,allow=null}={}){
  if(missing)s=erased(s);
  if(kv&&!Array.isArray(s.kvEntries))throw Error('The KV control requires independent approved records.');
  const b=kv?null:await opened(s);
  const map=kv?new Map(s.kvEntries.map(r=>[r.id,r])):null;
  return async(subject,relation)=>{
    const id=key(subject,relation);
    if(allow&&!allow.has(id))throw Error('Unlicensed read beyond the visible request.');
    if(s.pendingKeys?.includes(id))return {blocked:true,reason:'Please review the proposed '+relation+' for '+subject+'.'};
    if(kv)return map.has(id)?{...map.get(id),source:'kv'}:null;
    const meta=s.meta.find(m=>m.id===id);
    if(!meta)return null;
    const p=await b.lookup({subject,relation});
    if(!p.current)return null;
    const n=s.meta.indexOf(meta);
    const record=s.grid.records.find(row=>row[0]===p.index);
    valid(record&&record[1]===n&&record[2]===meta.generation&&record[3]===p.current.value&&s.grid.labels[n][2]===meta.generation);
    return {...p.current,...meta,source:'cell',index:p.index,rank:p.rank,copies:p.copies};
  };
}
