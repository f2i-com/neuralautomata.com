// Use a previously frozen directory, then save each run in a new subdirectory.
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {json,jsonl,digest} from '../../eval/io.mjs';
import {lab,packed} from '../../v64/eval/engine.mjs';
import {inference} from '../../v66/eval/inference.mjs';
import {prepare} from './inputs.mjs';
import {grade,outcomes,contrasts,blind} from '../../v70/tips/score.mjs';

const [dir,mode,device='cpu']=process.argv.slice(2);
if(!dir||!['control','release'].includes(mode))throw Error('Usage: node run.mjs <tips> control|release [device]');
const root=resolve(dir),to=k=>resolve(root,mode,k);
assert(existsSync(resolve(root,'freeze.json')),'Freeze cases with inputs.mjs first.');
assert(!existsSync(to('study.json')),'Use an empty run directory.');
const start=performance.now();
const {tests,jobs,inputs,freeze}=await prepare(root);
const full=mode==='release';
const models={v70:packed(resolve(lab,'v70'))};
if(full){
  models.v71=packed(resolve(lab,'v71'));
  assert.notEqual(models.v70.sha256,models.v71.sha256);
}
const arms={prior:['v70','off'],reader:['v70','on']};
if(full)Object.assign(arms,{writer:['v71','off'],strip:['v71','strip'],app:['v71','on']});
const batch=device==='cpu'?8:16;
const study={mode,device,batch,freeze,arms,writers:Object.fromEntries(Object.entries(models).map(([k,m])=>[k,m.sha256]))};
json(to('study.json'),study);
const engine=await inference({device,batch,to,models});
const results={},stats={};
try{
 for(const [arm,[writer,label]] of Object.entries(arms)){
   const outputs=await engine.decode(writer,inputs[label]);
   const rows=results[arm]=[];
   for(const [i,t] of tests.entries()){
     const job=jobs[label][i],input=inputs[label][i],draft=outputs[i];
     // Keep the real application checker even for the stripped-input control.
     const r=await job.finish(draft);
     assert(!r.stale&&!r.verified);
     assert.deepEqual(r.raw,draft);
     if(label==='off'){
       const old=await job.control.finish(draft);
       assert.equal(r.display,old.display);
       assert.equal(r.origin,old.origin);
     }
     const {group,side,gap,exposure,topic}=t;
     const {visible,active,exact,sent,action}=input;
     const raw=draft.text,shown=r.display;
     const row={group,side,gap,exposure,topic,visible,active,exact,sent,action,
       status:draft.status,tokens:draft.tokens,raw,shown,origin:r.origin,
       score:{raw:grade(t,raw),shown:grade(t,shown)}};
     if(draft.status!=='ok')assert(!row.score.raw.targeted);
     if(t.gap==='far'&&t.side===1&&label==='strip')assert.equal(row.raw,rows.at(-1).raw);
     rows.push(row);
   }
   jsonl(to(arm+'.jsonl'),rows);
   const m=stats[arm]=outcomes(rows);
   console.log(arm,'n',m.all.n,'exact',m.all.exact,'sent',m.all.sent,'draft',m.all.raw.targeted,'shown',m.all.shown.targeted,'technique',m.all.shown.technique,'errors',m.all.errors);
 }
}finally{engine.close()}
if(full)blind(to,tests,results);
const contrastsAll=full?contrasts(results):null;
const summary={mode,labels:'Counts of targeted wording. Technique is a stricter subset. No human ratings.',
 stats,contrasts:contrastsAll,decoder:engine.stats,seconds:(performance.now()-start)/1000,
 study:digest(to('study.json')),responseHashes:Object.fromEntries(Object.keys(results).map(k=>[k,digest(to(k+'.jsonl'))]))};
json(to('scores.json'),summary);
console.log(mode,'done',Object.keys(arms).length*tests.length,'scored rows with',summary.seconds.toFixed(1),'seconds elapsed');
