// CPU-only verification of the released 7.0 trace archive. The original
// decoder settings stay attached to its greedy outputs. New inputs are
// decoded by the current study, never inferred from prompt similarity.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {mkdirSync,copyFileSync} from 'node:fs';
import {read,lines,locked,dataHash,digest,json} from '../../eval/io.mjs';
import {packed,lab} from '../../v64/eval/engine.mjs';
import {dependencies} from '../../v66/eval/inference.mjs';
import {freeze} from './protocol.mjs';
const [base,out]=process.argv.slice(2);
if(!base||!out)throw Error('Supply the 7.0 eval root and a fresh output folder.');
const to=k=>resolve(out,k),src=k=>resolve(base,'release',k);
const prior=packed(resolve(lab,'v70')),study=read(src('study.json')),review=read(resolve(base,'review/study.json'));
assert.equal(study.models.candidate.sha256,prior.sha256);
assert.equal(review.candidate.sha256,prior.sha256);
// Installer metadata adds a WASM hash. Compare the recipe fields affecting
// inference and bind the archive to the original pre-install manifest.
const original=resolve(base,'../train/learned/writer.json');
assert.equal(study.writers.candidate,digest(original));
const before=read(original),installed=read(resolve(lab,'v70/writer.json'));
for(const k of ['sha256','parameters','format'])assert.equal(before[k],installed[k]);
assert.equal(before.recipe.tokenizer,installed.recipe.tokenizer);
assert.equal(read(src('complete.json')).split,'full');
assert.equal(read(resolve(base,'review/complete.json')).diverged,0);
for(const [k,sha] of Object.entries(study.source))assert.equal(digest(resolve(lab,k)),sha,k);
for(const [k,sha] of Object.entries(review.signatures))assert.equal(digest(k.startsWith('v70/')?resolve(lab,k):src(k)),sha,k);
const hardware=read(src('hardware.json'));
for(const k of dependencies)assert.equal(hardware.decoder[k],digest(resolve(lab,k)));
const table=new Map(lines(src('greedy-candidate.jsonl')).map(({key,...v})=>[key,v]));
const refs=[];
for(const name of ['legacy','routed','fresh','reserved','held','contrast','diversity','social69','matched','live','sustained','thread']){
 const file=name==='legacy'?src('legacy/candidate.jsonl'):resolve(base,'review',name+'.jsonl');
 for(const r of lines(file)){
   const key=dataHash(r.ids);
   assert.deepEqual(table.get(key),r.raw,r.key);
   refs.push(key);
 }
}
assert.equal(refs.length,8616);
mkdirSync(out,{recursive:true});
const frozen=freeze(out);
locked(to('params.json'),{model:prior.sha256,challenge:frozen.sha256,device:study.device,batch:study.batch,ids:dataHash(refs)});
copyFileSync(src('hardware.json'),to('hardware.json'));
copyFileSync(src('greedy-candidate.jsonl'),to('greedy-prior.jsonl'));
const report={keys:table.size,archive:refs.length,distinct:new Set(refs).size,misses:[],output:digest(to('greedy-prior.jsonl'))};
console.log(report);
json(to('cache.json'),report);
