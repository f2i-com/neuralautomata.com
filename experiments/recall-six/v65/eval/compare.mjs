// Direct pairwise writer comparison on identical supplied transcripts.
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {read,lines,json,dataHash} from '../../eval/io.mjs';
import {compare} from './score.mjs';
const [before,bArm,after,aArm,output]=process.argv.slice(2);
assert(output,'Supply before folder and arm, after folder and arm, and output JSON');
const get=(base,arm,folder)=>lines(resolve(base,folder,(folder==='legacy'?arm:'v65-'+arm)+'.jsonl')).filter(r=>folder!=='legacy'||r.family==='D');
const metadata=(base,arm)=>{
 const record=read(resolve(base,'study.json'));
 assert.equal(record.split,'full');
 return {arm,sha256:record.models[arm].sha256,reference:record.prior?.writer??record.models.v65.sha256};
};
const results={before:metadata(before,bArm),after:metadata(after,aArm)};
assert.equal(results.before.reference,results.after.reference);
for(const folder of ['legacy','routed','live','fresh','reserved']){
 const older=get(before,bArm,folder),newer=get(after,aArm,folder);
 assert.equal(older.length,newer.length);
 for(const [j,src] of older.entries()){
   assert.equal(src.key,newer[j].key);
   for(const f of ['ids','supplied','evidence'])assert.equal(dataHash(src[f]),dataHash(newer[j][f]),f);
 }
 results[folder]=compare(folder,older,newer).paired;
}
json(resolve(output),results);
const {n,pp,lo,hi,gained,lost}=results.legacy.D.raw;
console.log('D',n,pp,lo,hi,gained.length,lost.length);
