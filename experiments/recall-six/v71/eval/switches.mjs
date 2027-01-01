// Independent check that turning off the 7.1 context stage restores 7.0.
// Recreate prompts and displays using the exact drafts in the fixed study.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {lab,route} from '../../v64/eval/engine.mjs';
import {read,digest,dataHash,lines,json} from '../../eval/io.mjs';
import * as app from '../chat.mjs';

const at=(...p)=>resolve(process.argv[2],...p);
const study=read(at('study.json'));
assert.equal(read(at('complete.json')).split,'full');
const check=()=>{for(const [f,d] of Object.entries(study.source))assert.equal(digest(resolve(lab,f)),d,f)};
check();
const opts={contextOff:true},approvals=new Map(lines(at('legacy/cases.jsonl')).map(t=>[t.id,t.approvals]));
const report={opts,cases:0,comparisons:0,suites:{},code:digest(resolve(lab,'v71/eval/switches.mjs'))};
for(const folder of ['fixed71','live71','sustained','thread','social69','diversity','matched','live','contrast','reserved','held','fresh','routed']){
 const prior=lines(at(folder,'prior.jsonl')),current=lines(at(folder,'candidate.jsonl'));
 const counters=report.suites[folder]={identical:0};
 for(const [i,row] of prior.entries()){
   const auth=folder==='routed'?approvals.get(row.key.split('/')[1]):[];
   const grouped=new Map();
   for(const r of [row,current[i]]){
     const h=dataHash(r.supplied);
     if(!grouped.has(h)){
       grouped.set(h,await route(app,r.question,r.supplied,r.mode,auth,opts));
       report.cases++;
     }
     const prepared=grouped.get(h);
     assert.deepEqual(prepared.turn.ids,r.ids,r.key);
     const test=await prepared.finish(r.raw);
     for(const col of ['display','checked','value','status','evidence','action','verified','origin','stale']){
       assert.deepEqual(test[col]??null,r[col]??null,folder+' '+r.key+' '+col);
     }
     report.comparisons++;counters.identical++;
   }
 }
 console.log(folder,counters.identical);
}
assert.equal(report.comparisons,12016);
check();
json(at('switches.json'),report);
