
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {read,lines,json,dataHash} from '../../eval/io.mjs';
import {generate} from '../../core.mjs';
import {hashes,native} from '../native.mjs';

const at=(...p)=>resolve(process.argv[2],...p);
const study=read(at('study.json'));
assert.equal(study.models.candidate.sha256,hashes.model);
const decoder=await native(),queue=[];
const model={reset(){queue.length=0;decoder.reset()},step(id,pos,predict,greedy){
 if(!predict||queue.length){
   queue.push(id);
   if(!predict&&queue.length<32)return null;
   return decoder.prefill(queue.splice(0),predict,greedy);
 }
 return decoder.step(id,pos,predict,greedy);
}};
const report={model:hashes.model,wasm:hashes.wasm,trials:[],matches:0};
// Take the first example in each category, irrespective of its grade.
for(const [suite,groups] of [['legacy',['D']],['fresh',['intent','wording','narrative']],['reserved',['binding','social']],
                           ['held',['farewell','request','rephrase','path','compressed']],
                           ['contrast',['pivot','callback','interrupt','ending']],['diversity',['mood','change','space','echo']],['social69',['reaction','choice','boundary','direction']],['live',['novel','social']],['sustained',['detail','return','resume']],['thread',['follow','detail','switch','return','resume','close']],
                           ['fixed71',['visible','immediate','switch','back','delayed','helper','withhold']],
                           ['live71',['quiet','back','delayed','unknown','forget','withhold','bye']]]){
 const rows=lines(at(suite,suite==='legacy'?'candidate.jsonl':'app.jsonl'));
 for(const family of groups){
   const row=rows.find(r=>family==='compressed'?!!r.compression:r.family===family);
   assert(row,suite+'/'+family);
   const trial=await generate({...row,seed:0},model);
   const match=trial.status===row.raw.status&&trial.text===row.raw.text&&dataHash(trial.tokens)===dataHash(row.raw.tokens);
   report.trials.push({suite,key:row.key,input:row.ids,status:trial.status,text:trial.text,tokens:trial.tokens,expected:row.raw.tokens,match});
   report.matches+=Number(match);
   console.log(suite,row.key,match,Math.round(trial.ms));
 }
}
json(at('parity.json'),report);
assert.equal(report.matches,report.trials.length);
