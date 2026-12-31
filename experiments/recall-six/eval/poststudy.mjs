// A regression probe, outside the locked study. No original row is replaced.
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {workspace,prepare,finish} from '../core.mjs';
import {cli,read,json,jsonl,lines,here,digest,dataHash} from './io.mjs';
const {out,device,python}=cli();
const folder=resolve(out,'../post-study');
const recheck=read(resolve(out,'runtime-recheck.json'));
const original=read(resolve(out,'manifest.json'));
assert.equal(dataHash(original),recheck.original);
for(const [path,hash] of Object.entries(recheck.now))assert.equal(digest(resolve(here,path)),hash,path);
assert.ok(recheck.changes>0);
assert.ok(recheck.differences.every(d=>d.phase==='stress-results'),'The change reaches beyond stress probes. Inspect differences first.');
const inputs=lines(resolve(out,'stress.jsonl')),before=lines(resolve(out,'stress-results.jsonl'));
const jobs=[];
for(const {key,changed} of recheck.differences){
  const old=before.find(r=>r.key===key);
  const x=inputs.find(t=>t.id===old.id);
  assert.equal(x.approvals.length,0);
  const input={question:x.question,history:x.history.map(t=>[t.user,t.assistant]),seed:0};
  if(['B','D'].includes(old.mode))input.snapshot=(await workspace()).snapshot();
  const t=await prepare(input,old.mode);
  jobs.push({key,old,changed,t,snapshot:input.snapshot});
}
const source=resolve(folder,'requests.jsonl'),target=resolve(folder,'responses.jsonl');
jsonl(source,jobs.map(({key,t})=>({id:key,ids:t.ids,seed:0})));
const proc=spawnSync(python,['-B',resolve(here,'../batch.py'),'--input',source,'--output',target,
  '--device',device,'--batch',String(original.batch)],{stdio:'inherit'});
if(proc.status!==0)throw Error('Could not run the post-study regression');
const outputs=lines(target);
assert.equal(outputs.length,jobs.length);
const records=[];
for(const [i,job] of jobs.entries()){
  const {key,old,t,snapshot,changed}=job;
  const raw=outputs[i];
  assert.equal(raw.id,key);
  const final=await finish(t,raw,snapshot);
  records.push({key,changed,original:{ids:old.ids,formatted:old.formatted,status:old.status,
    raw:old.raw,checked:old.checked,evidence:old.evidence},current:final});
  console.log(key,old.status,'to',final.status,final.checked);
}
jsonl(resolve(folder,'regression.jsonl'),records);
json(resolve(folder,'audit.json'),{note:'Post-study regression. Excluded from every original measure.',
  original:recheck.original,current:recheck.now,device,checked:records.length,
  isolated:recheck.checked-recheck.changes,questions:records.map(r=>r.key)});
for(const {current} of records){
  assert.equal(current.raw.status,'ok');
  assert.equal(current.verified,false);
  assert.equal(current.status,'clarify');
}
