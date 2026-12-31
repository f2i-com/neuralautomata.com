// Five disposable forks of a fictional Recall 4 conversation. Network weights
// are shared. Every persistent vector, mask and revision belongs to one fork.
import {recall} from '../conversation/model.mjs';
import {newLexicon,applyTurn} from '../conversation/turns.mjs';
import {damage} from '../conversation/repair.mjs';
import {createLedger,copyLedger,protectedTurn,repairCurrent,quietStep,invalidate} from '../discourse/protect.mjs';

const N=64, names=['Mira','Niko','Lena','Jude'], labels=['lime','tea','plums','rice','pears'];
const lex=newLexicon({names,values:labels,topics:['preference']});
const truth=['pears','tea','plums','rice']; // Scoring only.
const branches=['none','sleep','exact','mix','shuffle'];
const titles=['No replay','Sleep only','Exact','Recombined','Shuffled'];
const fork=s=>({cells:s.cells.slice(),mask:s.mask.slice(),guard:copyLedger(s.guard)});
const clock=()=>typeof performance!=='undefined'&&performance.now?performance.now():Date.now();
const bytes=s=>s.cells.byteLength+s.mask.byteLength+s.guard.current.byteLength+
  s.guard.revision.byteLength+s.guard.valid.byteLength;
function injure(s,opts){
  s.mask=damage(s.cells,opts.percent,opts.seed,opts.pattern);
  invalidate(s.guard,s.mask);
}
function load(m,s){
  m.reset();
  m.cells.set(s.cells);
}
function activeHeads(s){
  let n=0;
  for(let i=0;i<N;i++)if(!s.mask[i]&&s.guard.valid[i]&&s.guard.current[i]===s.guard.revision[i])n++;
  return n;
}

async function write(m,s,person,value,revision,protect=true){
  // Same named, single-topic statement and protected write as in the player.
  // Keep the last correction pending in the common starting state only.
  load(m,s);
  const turn={kind:'teach',ids:[12+person,80,20+value,2]};
  const r=await protectedTurn(applyTurn,m,turn,lex,revision===1,s.mask,false,s.guard,revision,protect);
  s.cells.set(m.cells);
  return r.tokens;
}
async function read(m,s,person){
  load(m,s);
  for(const id of [1,4,5,12+person,80,3])await m.step(id);
  const bank=m.reads.indexOf(Math.max(...m.reads)),token=m.logits.indexOf(Math.max(...m.logits));
  const score=1/m.logits.reduce((v,x)=>v+Math.exp(x-m.logits[token]),0);
  const valid=!s.mask[bank]&&s.guard.valid[bank]&&s.guard.current[bank]>0&&
    s.guard.current[bank]===s.guard.revision[bank];
  const value=token-20;
  const word=!valid?'Unavailable':labels[value]??'Unknown';
  return {person,bank,value,score,word,power:m.reads[bank],valid:!!valid};
}
async function observe(m,s,opts){
  const copy=fork(s);
  if(opts?.when==='after')injure(copy,opts);
  repairCurrent(copy.cells,copy.mask,copy.guard);
  const readings=[];
  for(let i=0;i<names.length;i++)readings.push(await read(m,copy,i));
  return readings;
}

// Omit undecodable, disputed, weak or colliding traces. No event generated
// during replay can supply a new source. A singleton can be copied but cannot
// form a novel association.
export function tracePool(readings){
  const clean=readings.filter(r=>r.valid&&!r.disputed&&r.score>.5&&r.power>.5&&
    Number.isInteger(r.value)&&r.value>=0&&r.value<labels.length&&
    readings.filter(other=>other.bank===r.bank||other.person===r.person).length===1);
  return Object.freeze(clean.map(({person,value})=>Object.freeze({person,value})));
}
function permutation(n,seed){
  const ids=Array.from({length:n},(_,i)=>i);
  // Disperse adjacent seeds before the first short permutation.
  let x=Math.imul(seed,0x9e3779b9)>>>0;
  for(let i=n-1;i>0;i--){
    x=(Math.imul(1664525,x)+1013904223)>>>0;
    const j=Math.floor((i+1)*x/4294967296);
    [ids[i],ids[j]]=[ids[j],ids[i]];
  }
  return ids;
}
function plans(pool,seed){
  const result=[];
  if(!pool.length)return result;
  for(let k=0;result.length<64;k++){
    // Each epoch uses every eligible cue exactly once. Exact preserves the
    // pairing, mix rotates by a nonzero offset, shuffle allows fixed points.
    const order=permutation(pool.length,seed+Math.imul(k,0x9e3779b9));
    const shuffled=permutation(pool.length,(seed^0x97be4311)+Math.imul(k,0x7f4a7c15));
    const shift=pool.length>1?1+((seed+k)%(pool.length-1)):0;
    for(const i of order)result.push({cue:pool[i],exact:pool[i],
      mix:pool[(i+shift)%pool.length],shuffle:pool[shuffled[i]]});
  }
  return result;
}
function score(row,readings){
  const answers=readings.map(r=>r.word),scores=readings.map(r=>r.valid?r.score:0);
  const matches=answers.map((s,i)=>+(s===truth[i]));
  const correct=matches.reduce((a,b)=>a+b,0);
  const unavailable=answers.filter(x=>x==='Unavailable').length;
  const intrusions=readings.filter((r,i)=>r.valid&&!matches[i]&&!(i===0&&r.word==='lime')&&
    row.generated.has(i*labels.length+r.value)).length;
  const highErrors=matches.filter((ok,i)=>!ok&&scores[i]>=.9).length;
  return {answers,scores,correct,edited:matches[0],untouched:correct-matches[0],
    unavailable,intrusions,highErrors,stale:+(answers[0]==='lime')};
}

function options({seed=3,percent=50,when='after',pattern='scatter'}={}){
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||!Number.isFinite(percent)||percent<0||percent>100||
    !['before','after'].includes(when)||!['scatter','banks'].includes(pattern))throw Error('Invalid replay settings');
  return {seed,percent,when,pattern};
}

export async function create(runtime=null){
  const model=await recall(runtime);
  let generation=0,closed=false,session,queue=Promise.resolve();
  function schedule(task){
    const ticket=generation;
    const active=()=>!closed&&ticket===generation;
    const job=queue.then(async()=>{
      if(!active())return;
      try{return await task(active)}
      finally{model.reset()}
    });
    queue=job.catch(()=>{});
    return job;
  }
  async function reset(settings){
    const opts=options(settings);
    generation++;
    session=null;
    await schedule(async active=>{
      const source={cells:new Float32Array(320*48),mask:new Uint8Array(320),guard:createLedger(N)};
      for(let i=0;i<4;i++){
        await write(model,source,i,i,1+i);
        if(!active())return;
      }
      await write(model,source,0,4,5,false);
      const common=fork(source);
      if(opts.when==='before')injure(common,opts);
      const pool=tracePool(await observe(model,common));
      if(!active())return;
      const rows=branches.map((id,i)=>({id,label:titles[i],state:fork(common),generated:new Set(),
        event:'No event yet',synthetic:false,tokens:0,copies:0,ms:0,writes:0}));
      session={source,opts,rows,pool,plans:plans(pool,opts.seed),step:0};
    });
  }
  async function step(){
    await schedule(async active=>{
      const s=session;
      if(!s||s.step>=64)return;
      const plan=s.plans[s.step];
      for(const row of s.rows){
        if(!active())return;
        if(row.id==='none'||row.id==='sleep'&&s.step>0)continue;
        const start=clock(),state=row.state;
        if(state.mask.some(Boolean))row.copies+=repairCurrent(state.cells,state.mask,state.guard).restored;
        if(row.id==='sleep'){
          row.copies+=16*activeHeads(state);
          for(let i=0;i<4;i++)quietStep(state.cells,state.mask,state.guard);
          row.event='Four quiet steps';
        }else if(plan){
          const cue=plan.cue,donor=plan[row.id];
          const p=cue.person,v=donor.value;
          row.tokens+=await write(model,state,p,v,6+s.step);
          if(!active())return;
          row.copies+=16*activeHeads(state);
          row.writes++;
          row.synthetic=cue.value!==v;
          if(row.synthetic)row.generated.add(p*labels.length+v);
          row.event=names[p]+' ← '+labels[v]+(row.synthetic?' from '+names[donor.person]:'');
        }else row.event='No eligible traces';
        row.cache=null;
        row.ms+=clock()-start;
      }
      if(active())s.step++;
    });
  }
  async function view(){
    return schedule(async active=>{
      const s=session;
      if(!s)return;
      const rows=[];
      for(const row of s.rows){
        if(!row.cache)row.cache=score(row,await observe(model,row.state,s.opts));
        if(!active())return;
        const {id,label,event,synthetic,tokens,copies,writes,ms}=row;
        rows.push({id,label,event,synthetic,tokens,copies,writes,ms,bytes:bytes(row.state),
          ...row.cache,answers:row.cache.answers.slice(),scores:row.cache.scores.slice()});
      }
      return {...s.opts,step:s.step,pool:s.pool.length,names:names.slice(),truth:truth.slice(),rows};
    });
  }
  function dispose(){
    if(closed)return queue;
    closed=true;generation++;session=null;
    return queue=queue.then(()=>model.dispose());
  }
  // Copy for isolation tests. No API accepts an external memory or writes
  // to an on-device save.
  return {reset,step,view,dispose,source:()=>session?fork(session.source):null};
}
