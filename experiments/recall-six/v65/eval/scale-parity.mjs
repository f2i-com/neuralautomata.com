import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {read,lines,json,dataHash} from '../../eval/io.mjs';
import {generate} from '../../core.mjs';

const [study,variant,folder,output]=process.argv.slice(2);
assert(study&&variant&&['large','ternary'].includes(folder)&&output);
const {hashes,native}=await import('../'+folder+'/native.mjs');
assert.equal(read(resolve(study,'study.json')).models[variant].sha256,hashes.model);
const decoder=await native(),queue=[];
const model={reset(){queue.length=0;decoder.reset()},step(id,pos,predict,greedy){
 if(!predict||queue.length){
   queue.push(id);
   if(!predict&&queue.length<32)return null;
   return decoder.prefill(queue.splice(0),predict,greedy);
 }
 return decoder.step(id,pos,predict,greedy);
}};
const report={variant,model:hashes.model,wasm:hashes.wasm,trials:[]};
for(const [suite,groups] of [['fresh',['intent','narrative','wording']],['reserved',['social','binding','retention']]]){
 const rows=lines(resolve(study,suite,'v65-'+variant+'.jsonl'));
 for(const family of groups){
   const row=rows.find(r=>r.family===family);
   const trial=await generate({...row,seed:0},model);
   const match=trial.status===row.raw.status&&trial.text===row.raw.text&&dataHash(trial.tokens)===dataHash(row.raw.tokens);
   report.trials.push({suite,key:row.key,input:row.ids,status:trial.status,text:trial.text,tokens:trial.tokens,expected:row.raw.tokens,match});
   console.log(variant,row.key,match,Math.round(trial.ms));
 }
}
json(resolve(output),report);
assert(report.trials.every(r=>r.match));
