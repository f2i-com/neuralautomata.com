import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync,appendFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {dataHash,digest,read,lines,locked} from '../../eval/io.mjs';

export const lab=fileURLToPath(new URL('../../',import.meta.url));
export function packed(folder){
  const path=resolve(folder,'recall.bin'),sha256=digest(path);
  assert.equal(sha256,read(resolve(folder,'writer.json')).sha256);
  return {path,sha256};
}

// A deterministic result for identical token IDs may be reused across reader
// conditions. The on-disk cache is bound to its model, device and decoder.
export async function decoder(device,out){
  const script=fileURLToPath(new URL('./decode.py',import.meta.url));
  const child=spawn('python',['-u','-B',script,device],{stdio:['pipe','pipe','inherit']});
  const replies=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  child.stdin.on('error',()=>{});
  const receive=async()=>{
    const {done,value}=await replies.next();
    if(done)throw Error('Writer process stopped before returning a result');
    return JSON.parse(value);
  };
  const close=()=>child.stdin.end();
  try{
    const hardware=await receive();
    locked(resolve(out,'backend.json'),{...hardware,decoder:digest(script),
      backend:digest(resolve(lab,'v61/eval/backend.py')),kernels:digest(resolve(lab,'batch.py')),seed:0});
    const cache=new Map();
    return {close,hardware,async decode(model,turns){
      const file=resolve(out,'greedy-'+model.sha256+'.jsonl');
      if(!cache.has(file)){
        if(existsSync(file)&&!readFileSync(file,'utf8').endsWith('\n'))throw Error('Incomplete cache. Pick a fresh output folder.');
        cache.set(file,new Map(existsSync(file)?lines(file).map(x=>[x.key,x]):[]));
      }
      const seen=cache.get(file),pending=new Map();
      for(const {ids} of turns){
        assert(ids.length>0&&ids.length<=160);
        const key=dataHash(ids);
        if(!seen.has(key))pending.set(key,ids);
      }
      const unique=[...pending],size=device==='cpu'?16:64;
      for(let i=0;i<unique.length;i+=size){
        const batch=unique.slice(i,i+size);
        child.stdin.write(JSON.stringify({...model,ids:batch.map(([,ids])=>ids)})+'\n');
        const outputs=await receive();
        assert.equal(outputs.length,batch.length);
        const rows=outputs.map(({id,text,tokens,status},j)=>{
          assert.equal(id,j);
          assert.ok(tokens.length<=96);
          const row={key:batch[j][0],text,tokens,status};
          seen.set(row.key,row);
          return row;
        });
        appendFileSync(file,rows.map(r=>JSON.stringify(r)+'\n').join(''));
      }
      return turns.map(t=>({...seen.get(dataHash(t.ids))}));
    }};
  }catch(e){close();throw e}
}

export async function route(module,question,history,mode='D',approvals=[],opts={}){
  const preparedRequest={question,history:structuredClone(history),seed:0},decisions=[];
  let snapshot;
  if(mode==='D'||mode==='B'){
    const w=await module.workspace();
    for(const [i,approval] of approvals.entries()){
      const {items,revision}=w.preview(approval.text,i);
      if(items.length===1&&!items[0].duplicate){
        await w.commit([0],revision);decisions.push(items[0]);
      }else{w.reject();decisions.push(null)}
    }
    w.reject();
    snapshot=preparedRequest.snapshot=w.snapshot();
  }
  const state=snapshot?dataHash(snapshot):null;
  const turn=await module.prepare(preparedRequest,mode,opts);
  assert.deepEqual(preparedRequest.history,history);
  assert.ok(turn.ids.length<=160&&turn.history.length<=12&&turn.cost<=48);
  if(mode==='A')assert.ok(!turn.cost&&turn.formatted===question);
  if(!snapshot)assert.ok(!turn.evidence.some(r=>r.source==='cell'));
  if(mode==='B')assert(turn.evidence.filter(r=>r.source==='cell').length<=1);
  // Storing the small snapshot here enables revalidation across writer swaps.
  return {turn,async finish(raw){
    const result=await module.finish(structuredClone(turn),structuredClone(raw),snapshot);
    if(snapshot)assert.equal(dataHash(snapshot),state,'Read changed memory state');
    const display=result.checked&&result.checked!=='Unavailable'?result.checked:raw.text;
    return {...result,decisions,display,supplied:history};
  }};
}

export function trace(result){
  const row={};
  for(const k of ['ids','prompt','question','formatted','supplied','history','mode','plan','evidence','value','raw','checked','display',
    'verified','revision','stale','origin','reason','failure','status','dropped','overflow','cost','action','intent','parser','decisions',
    'checkerOnly','actionCue','cue','withheld','repair','events','readTurns','omitted','parserMs']){
    if(result[k]!==undefined)row[k]=result[k];
  }
  return row;
}
