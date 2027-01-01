// Verify the independent post-study replay and the exact prompts changed by
// the privacy boundary. This never writes in the frozen study directory.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {lab} from '../../v64/eval/engine.mjs';
import {digest,read,lines,json,dataHash} from '../../eval/io.mjs';
import {generate} from '../../core.mjs';
import {hashes,native} from '../native.mjs';

const [root,out]=process.argv.slice(2),src=f=>resolve(root,f),dest=f=>resolve(out,f);
const study=read(dest('study.json')),complete=read(dest('complete.json'));
assert.equal(study.candidate.sha256,hashes.model);
const modules=new Set([...Object.keys(read(src('study.json')).source),'v71/privacy.mjs','v71/review.mjs','v71/eval/privacy.mjs']);
for(const [f,h] of Object.entries(study.before)){
  assert.equal(digest(modules.has(f)?resolve(lab,f):src(f)),h,f);
}
const folders=['fixed71','live71','sustained','thread'];
const files=['study.json','complete.json','changes.jsonl','hardware.json','greedy-candidate.jsonl',
 ...folders.flatMap(f=>[f+'/app.jsonl',f+'/summary.json'])];
if(complete.screen.topics)files.push('topics.jsonl');
const results={};
const ids=new Map();
for(const folder of folders){
 const prev=lines(src(folder+'/app.jsonl')),rows=lines(dest(folder+'/app.jsonl'));
 const stats=results[folder]={rows:rows.length,changedInputs:0,changedReplies:0,verified:0,incorrectVerified:0};
 assert.equal(rows.length,prev.length);
 for(const [i,r] of rows.entries()){
   const old=prev[i];
   assert.equal(r.key,old.key);
   assert.equal(r.question,old.question);
   assert.equal(r.raw.status,'ok');
   assert(!r.stale);
   if(dataHash(r.ids)!==dataHash(old.ids)){
     ids.set(dataHash(r.ids),r);
     stats.changedInputs++;
   }
   stats.changedReplies+=Number(r.display!==old.display);
   stats.verified+=Number(!!r.verified);
   stats.incorrectVerified+=Number(!!r.grade.wrong);
 }
 assert.equal(stats.changedInputs,complete.sets[folder].inputs);
 assert.equal(stats.changedReplies,complete.sets[folder].display);
 assert.equal(stats.incorrectVerified,complete.sets[folder].wrongAfter);
 const s=read(dest(folder+'/summary.json')).arms.app;
 if(s.long){
   for(const k of ['focus','limits'])stats[k]={pairs:s.long[k].raw.pairs,draft:s.long[k].raw.both,shown:s.long[k].shown.both};
   stats.disclosed=s.long.scripts.shown.disclosed;
   stats.exactRepeats=s.long.all.shown.repeat;
 }else stats.core={pairs:80,draft:s.threads.sessions.raw.corePairs,shown:s.threads.sessions.shown.corePairs};
}
const decoder=await native(),queue=[];
const model={reset(){queue.length=0;decoder.reset()},step(id,pos,predict,greedy){
 if(!predict||queue.length){
   queue.push(id);
   if(!predict&&queue.length<32)return null;
   return decoder.prefill(queue.splice(0),predict,greedy);
 }
 return decoder.step(id,pos,predict,greedy);
}};
const checked=[];
for(const [input,r] of ids){
 const trial=await generate({...r,seed:0},model);
 for(const k of ['text','tokens','status'])assert.deepEqual(trial[k],r.raw[k],input+' '+k);
 checked.push(input);
}
const hash=paths=>Object.fromEntries(paths.map(p=>[p,digest(resolve(lab,p))]));
const source=hash(['v71/privacy.mjs','v71/review.mjs','v71/eval/privacy.mjs','v71/eval/privacy-check.mjs','v71/native.mjs']);
json(dest('manifest.json'),{postStudy:true,model:hashes.model,wasm:hashes.wasm,source,
 files:Object.fromEntries(files.map(f=>[f,digest(dest(f))])),results,wasmChangedInputs:checked});
console.log(JSON.stringify({checked:checked.length,results,manifest:digest(dest('manifest.json'))}));
