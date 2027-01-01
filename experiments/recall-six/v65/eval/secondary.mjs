import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {statSync} from 'node:fs';
import assert from 'node:assert/strict';
import {dataHash,locked,lines} from '../../eval/io.mjs';
import {referenceRows} from './suites.mjs';

// Never expose a label or text to inference. Only a list of complete token sequences.
export function secondary({to,ref,device,models,batch}){
 const inputs=new Map();
 for(const folder of ['legacy','routed','live','fresh','reserved']){
   for(const {ids} of referenceRows(folder,ref)){
     const key=dataHash(ids);
     if(!inputs.has(key))inputs.set(key,ids);
   }
 }
 const queries=to('inputs.json');
 locked(queries,[...inputs.values()]);
 const keys=[...inputs.keys()],byModel=new Map();
 for(const [name,model] of Object.entries(models)){
   const large=statSync(model.path).size!==50050848;
   assert.equal(large,name!=='ablation','Expected 50M ablation or explicit large writer');
   const outputs=to(name+'-replies.jsonl');
   const args=['-u','-B',fileURLToPath(new URL('./decode_scale.py',import.meta.url)),model.path,model.sha256,device,queries,outputs,'--batch',String(batch)];
   const run=spawnSync('python',args,{stdio:'inherit'});
   if(run.error||run.status!==0)throw run.error||Error(name+' decoder failed');
   const decoded=lines(outputs);
   assert.equal(decoded.length,inputs.size);
   const byId=new Map();
   for(const [i,{id,...reply}] of decoded.entries()){
     assert.equal(id,i);
     byId.set(keys[i],{...reply,key:keys[i]});
   }
   byModel.set(model.sha256,byId);
 }
 return {close(){},decode(model,turns){
   return turns.map(t=>{
     const key=dataHash(t.ids),r=byModel.get(model.sha256).get(key);
     if(!r)throw Error('A reference input changed, check reader hashes');
     return {...r};
   });
 }};
}
