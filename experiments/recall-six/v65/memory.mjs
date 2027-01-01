// Proposal parsing is separate from the workspace. Only explicit, complete
// statements reach the review, and their original wording stays attached.
import {createGrid} from '../../recall-conversation/memory/grid.mjs';
import {same} from '../../recall-conversation/story/board.mjs';
import {key,clone,fingerprint} from '../memory.mjs';
import {clean,PERSONAL,durable} from '../v62/memory.mjs';
import {refuse,personName,clauses,identify,resolveClaims} from './entities.mjs';
import {parse} from './parser/runtime.mjs';
export {clean,personName,PERSONAL,durable};

export function claims(span,options={},frame){
  return resolveClaims(span,options.parserOff?null:frame||parse(span)[0],options);
}

const seal=(revision,grid,meta)=>{
  const body={schema:'recall-six-five/1',revision,grid,meta};
  return {...body,check:fingerprint(body)};
};
const valid=ok=>{if(!ok)throw Error('Invalid Recall 6.5 snapshot. Restore a checked copy or clear this workspace.')};
const validTurn=t=>Number.isSafeInteger(t)||typeof t==='string'&&/^[A-Za-z0-9_.:-]{1,72}$/.test(t);
function load(s){
  valid(s?.schema==='recall-six-five/1'&&Number.isSafeInteger(s.revision)&&s.revision>=0&&Array.isArray(s.meta)&&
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
  function preview(text,turn='user',options={}){
    if(busy)throw Error('Save in progress.');
    if(turn==='assistant'||options.role==='assistant'||turn?.role==='assistant')throw Error('Only user statements can be reviewed.');
    if(typeof text!=='string'||!text.trim()||text.length>4096)throw Error('Enter a passage of up to 4,096 characters.');
    const skipped=[],items=[];
    for(const {span,start,end} of clauses(text)){
      const facts=refuse.test(text)?[]:claims(span,options).filter(r=>!r.reporter);
      if(!facts.length)skipped.push(span);
      for(const p of facts){
        const id=key(p.subject,p.relation);
        if(items.some(x=>x.id===id&&same(x.value,p.value)))continue;
        const current=grid.read(p.subject,p.relation);
        items.push({...p,...identify(p,{span,start}),id,current,span,start,end,approved:false,scope:'pending',revision:state.revision,duplicate:same(current,p.value)});
      }
    }
    for(const r of items){
      r.conflict=items.some(x=>x!==r&&x.id===r.id)||!!r.current&&!r.duplicate;
      r.kind=r.duplicate?'duplicate':r.reporter||items.some(x=>x!==r&&x.id===r.id)?'conflict':
        r.current?r.correction?'correction':'conflict':'add';
    }
    pending=items.length?{revision:state.revision+'.'+(++sequence),items,skipped,sourceTurn:validTurn(turn)?turn:'user'}:null;
    last=null;
    return pending?clone(pending):{revision:null,items:[],skipped,sourceTurn:turn};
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
    if(!pending&&last?.tag===tag)throw Error('Stale review. Already committed.');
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
