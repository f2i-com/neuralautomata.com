// Optional GPU warm-up. Only the previous release is used.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
import {read,lines,locked,dataHash,digest,json} from '../../eval/io.mjs';
import {packed,route,lab} from '../../v64/eval/engine.mjs';
import {inference} from '../../v66/eval/inference.mjs';
import {freeze,probes} from './protocol.mjs';
import * as reader from '../../v69/review.mjs';
const [base,out,device='cpu']=process.argv.slice(2);
if(!base||!out)throw Error('Supply the archived 6.9 eval root, new output folder and device.');
const to=k=>resolve(out,k),batch=device==='cpu'?8:12,prior=packed(resolve(lab,'v69'));
const inputs=new Map(),refs=[];
assert.equal(read(resolve(base,'release/study.json')).models.candidate.sha256,prior.sha256);
for(const name of ['legacy','routed','fresh','reserved','held','contrast','diversity','social69','matched','live']){
 const file=name==='legacy'?resolve(base,'release',name,'candidate.jsonl'):resolve(base,'review',name+'.jsonl');
 for(const r of lines(file)){
   const key=dataHash(r.ids);
   inputs.set(key,{ids:r.ids});
   refs.push([r.key,key,r.raw]);
 }
}
for(const t of probes()){
 const {ids}=(await route(reader,t.question,t.history)).turn;
 inputs.set(dataHash(ids),{ids});
}
mkdirSync(out,{recursive:true});
const frozen=freeze(out);
locked(to('params.json'),{model:prior.sha256,challenge:frozen.sha256,device,batch,ids:dataHash([...inputs.keys()])});
const engine=await inference({device,batch,to,models:{prior}});
try{
 const outputs=await engine.decode('prior',[...inputs.values()]);
 const table=new Map([...inputs.keys()].map((k,i)=>[k,outputs[i]]));
 const misses=refs.filter(([,k,x])=>dataHash(table.get(k).tokens)!==dataHash(x.tokens)||table.get(k).text!==x.text);
 const report={keys:inputs.size,archive:refs.length,misses:misses.map(x=>x[0]),output:digest(to('greedy-prior.jsonl'))};
 console.log(report);
 json(to('cache.json'),report);
 assert(!report.misses.length);
}finally{engine.close()}
