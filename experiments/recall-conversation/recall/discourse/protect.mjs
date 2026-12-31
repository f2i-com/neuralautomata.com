// Bookkeeping for Recall 3 and 4. The ledger contains no words, value IDs
// or copies of the vectors. Zero is a clean empty bank, not an erased one.
const UNKNOWN=0xffffffff, D=48, rows=5;
export function createLedger(banks,legacy=false){
  return {
    current:new Uint32Array(banks).fill(legacy?UNKNOWN:0),
    revision:new Uint32Array(banks*rows).fill(legacy?UNKNOWN:0),
    valid:new Uint8Array(banks*rows).fill(1),quiet:0
  };
}
export function copyLedger(g){
  return {current:g.current.slice(),revision:g.revision.slice(),valid:g.valid.slice(),quiet:g.quiet};
}
export function dumpLedger(g,version){
  return {schema:1,model:'recall-71-v'+version,current:Array.from(g.current),revision:Array.from(g.revision),
    valid:Array.from(g.valid),quiet:g.quiet};
}
export function restoreLedger(s,version,turns,mask){
  const n=version===4?64:16;
  const rev=x=>Number.isInteger(x)&&x>=0&&(x<=turns||version===3&&x===UNKNOWN);
  const list=(a,count,isValid)=>Array.isArray(a)&&a.length===count&&a.every(isValid);
  if(![3,4].includes(version)||!Number.isSafeInteger(turns)||turns<0||turns>=UNKNOWN||
     s?.schema!==1||s.model!=='recall-71-v'+version||!Number.isSafeInteger(s.quiet)||
     s.quiet<0||s.quiet%4||s.quiet>4*turns||!list(s.current,n,rev)||!list(s.revision,n*rows,rev)||
     mask.length!==n*rows||!list(s.valid,n*rows,(x,i)=>(x===0||x===1)&&x+mask[i]===1&&
       (!x||s.revision[i]===s.current[i%n])))throw Error('Invalid memory history');
  return {current:Uint32Array.from(s.current),revision:Uint32Array.from(s.revision),
    valid:Uint8Array.from(s.valid),quiet:s.quiet};
}
export function invalidate(g,mask){
  for(let i=0;i<mask.length;i++)if(mask[i])g.valid[i]=0;
}
function current(g,mask,i){
  return !mask[i]&&g.valid[i]&&g.revision[i]!==UNKNOWN&&g.revision[i]===g.current[i%g.current.length];
}
function surviving(g,mask,bank){
  for(let i=bank;i<mask.length;i+=g.current.length)if(current(g,mask,i))return true;
  return false;
}
export function repairCurrent(cells,mask,g,limit=4){
  const n=g.current.length;
  let restored=0,steps=0;
  for(;steps<limit;steps++){
    const donors=mask.map((_,i)=>+!!current(g,mask,i));
    let count=0;
    for(let i=0;i<mask.length;i++){
      if(donors[i])continue;
      const src=donors[i-n]?i-n:donors[i+n]?i+n:-1;
      if(src<0)continue;
      cells.copyWithin(i*D,src*D,(src+1)*D);
      g.revision[i]=g.revision[src];g.valid[i]=1;mask[i]=0;
      count++;
    }
    if(!count)break;
    restored+=count;
  }
  return {restored,steps,remaining:mask.reduce((a,b)=>a+b,0)};
}
export function quietStep(cells,mask,g){
  // Oldest first makes this a simultaneous shift. Only a confirmed head
  // may be replicated. An unrelated edit cannot resurrect a missing bank.
  const n=g.current.length;
  for(let i=mask.length-1;i>=n;i--){
    if(!current(g,mask,i%n))continue;
    cells.copyWithin(i*D,(i-n)*D,(i-n+1)*D);
    mask[i]=mask[i-n];g.valid[i]=g.valid[i-n];g.revision[i]=g.revision[i-n];
  }
  g.quiet++;
}

// The caller holds an exclusive draft until all clauses succeed. The raw
// applyTurn entry points remain usable independently for the controls.
export async function protectedTurn(applyTurn,model,turn,lex,first,mask,adaptive,g,revision,lastWrite){
  const n=g.current.length;
  if(turn.kind==='teach'){
    if(!Number.isInteger(revision)||revision<1||revision>=UNKNOWN)throw Error('Invalid revision');
    if(mask.some(Boolean))repairCurrent(model.cells,mask,g);
    const r=await applyTurn(model,turn,lex,first,mask,false);
    const bank=r.bank;
    if(!(r.power>=.5)||!Number.isFinite(r.power)||model.writes.some((v,i)=>
      !Number.isFinite(v)||i!==bank&&v>=r.power))throw Error('Uncertain write route');
    // Each statement includes at least four shifts before the final full
    // stop. All lower rows originate at the previous head of this bank.
    for(let b=0;b<n;b++){
      for(let i=b+n;i<mask.length;i+=n){
        g.revision[i]=g.revision[b];g.valid[i]=g.valid[b];mask[i]=mask[b];
      }
      if(b===bank){
        g.current[b]=g.revision[b]=revision;g.valid[b]=1;mask[b]=0;
      }else if(!current(g,mask,b)){
        // Discard weak writes into lost or unverified routes.
        for(let i=b;i<mask.length;i+=n)model.cells.fill(0,i*D,(i+1)*D);
      }
    }
    if(lastWrite)for(let k=0;k<4;k++)quietStep(model.cells,mask,g);
    return r;
  }
  const before=model.snapshot(),holes=mask.slice(),draft=copyLedger(g);
  let initial,focus,spent=0;
  try{
    for(let rounds=0;;rounds++){
      const r=await applyTurn(model,turn,lex,first,holes,false);
      spent+=r.tokens;
      focus=Array.from(model.focus);
      if(!surviving(draft,holes,r.bank)){
        return {unavailable:true,unverified:draft.current[r.bank]===UNKNOWN,bank:r.bank,
          word:'Unavailable',power:r.power,rounds,tokens:spent};
      }
      if(!adaptive&&!current(draft,holes,r.bank)){
        return {needsRepair:true,word:'Needs repair',bank:r.bank,power:r.power,rounds,tokens:spent};
      }
      initial??=r.word;
      if(!adaptive||rounds===4||(current(draft,holes,r.bank)&&r.prob>=.9)||
          !repairCurrent(model.cells,holes,draft,1).restored)
        return {...r,rounds,initial,tokens:spent};
      model.restore({...before,cells:Array.from(model.cells)});
    }
  }finally{
    if(focus)before.focus=focus;
    model.restore(before);
  }
}
