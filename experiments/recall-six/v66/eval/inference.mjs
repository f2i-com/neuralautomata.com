import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {resolve} from 'node:path';
import {existsSync,appendFileSync,readFileSync} from 'node:fs';
import {lab} from '../../v64/eval/engine.mjs';
import {dataHash,read,lines,locked,digest} from '../../eval/io.mjs';

const src=k=>resolve(lab,k);
export const dependencies=['v61/eval/backend.py','batch.py','v65/scale_decode.py','v65/large.py','v65/eval/decode_scale.py','v66/eval/decode.py'];
function verify(row){
 assert(row.tokens.length<=96&&row.tokens.every(n=>Number.isInteger(n)&&n>=3&&n!==4&&n<4096));
 assert(['ok','empty'].includes(row.status));
}
export async function inference({device,batch,to,cache,models}){
 const child=spawn('python',['-u','-B',src('v66/eval/decode.py'),device],{stdio:['pipe','pipe','inherit']});
 child.stdin.on('error',()=>{});
 const rl=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const receive=async()=>{
  const {value,done}=await rl.next();
  if(done)throw Error('Decoder stopped unexpectedly');
  return JSON.parse(value);
 };
 const close=()=>child.stdin.end();
 try{
  const hardware=await receive(),stats={};
  const decoder=Object.fromEntries(dependencies.map(f=>[f,digest(src(f))]));
  locked(to('hardware.json'),{hardware,decoder});
  const tables={},files={};
  for(const [name,model] of Object.entries(models)){
    const seen=new Map();
    if(cache&&['compact','q4','ternary'].includes(name)){
      const old=read(resolve(cache,name+'.manifest.json')),inputs=resolve(cache,'inputs.json');
      const large=name!=='compact';
      assert.deepEqual(old,{...hardware,large,batch,inputs:digest(inputs),model:model.sha256,
        code:decoder['v65/eval/decode_scale.py'],backend:decoder[large?'v65/scale_decode.py':'v61/eval/backend.py'],
        layout:large?decoder['v65/large.py']:null});
      const ids=read(inputs),outputs=lines(resolve(cache,name+'.jsonl'));
      assert.equal(outputs.length,ids.length);
      for(const [i,{id,...reply}] of outputs.entries()){
        verify(reply);assert.equal(id,i);
        seen.set(dataHash(ids[i]),reply);
      }
    }
    const file=files[name]=to('greedy-'+name+'.jsonl');
    if(existsSync(file)){
     if(!readFileSync(file,'utf8').endsWith('\n'))throw Error('Incomplete cache, start a fresh study.');
     for(const {key,...r} of lines(file)){
      verify(r);
      if(seen.has(key))assert.deepEqual(seen.get(key),r);
      seen.set(key,r);
     }
    }
    tables[name]=seen;
    stats[name]={cached:seen.size,requests:0,generated:0};
  }
  return {close,stats,async decode(name,turns){
   const seen=tables[name],s=stats[name],pending=new Map();
   s.requests+=turns.length;
   for(const {ids} of turns){
    assert(ids.length>0&&ids.length<=160);
    const key=dataHash(ids);
    if(!seen.has(key))pending.set(key,ids);
   }
   const jobs=[...pending];
   for(let j=0;j<jobs.length;j+=batch){
    const group=jobs.slice(j,j+batch);
    child.stdin.write(JSON.stringify({...models[name],ids:group.map(x=>x[1])})+'\n');
    const outputs=await receive();
    assert.equal(outputs.length,group.length);
    const records=outputs.map(({id,...reply},i)=>{
     verify(reply);assert.equal(id,i);
     const key=group[i][0];seen.set(key,reply);
     return {key,...reply};
    });
    s.generated+=records.length;
    appendFileSync(files[name],records.map(x=>JSON.stringify(x)+'\n').join(''));
   }
   return turns.map(t=>({...seen.get(dataHash(t.ids))}));
  }};
 }catch(e){close();throw e}
}
