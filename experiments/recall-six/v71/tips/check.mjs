// Independently replay all saved drafts through the checker, then sample
// generation on the exact WebAssembly backend used in the bundled app.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {read,json,lines,digest,write} from '../../eval/io.mjs';
import {generate} from '../../core.mjs';
import {prepare} from './inputs.mjs';
import {grade,outcomes,contrasts} from '../../v70/tips/score.mjs';

const [root,mode='release']=process.argv.slice(2);
assert(root&&['control','release'].includes(mode));
const to=k=>resolve(root,mode,k);
const meta=read(to('study.json')),scores=read(to('scores.json'));
const {jobs,inputs,tests,freeze}=await prepare(root);
assert.deepEqual(meta.freeze,freeze);
assert.equal(scores.study,digest(to('study.json')));
assert.equal(meta.mode,mode);
const full=mode==='release';
const results={};
for(const [arm,[,label]] of Object.entries(meta.arms)){
  const file=to(arm+'.jsonl');
  assert.equal(digest(file),scores.responseHashes[arm]);
  const rows=results[arm]=lines(file);
  assert.equal(rows.length,96);
  for(const [i,r] of rows.entries()){
    const t=tests[i],input=inputs[label][i];
    for(const k of ['group','side','gap','exposure','topic'])assert.equal(r[k],t[k]);
    for(const k of ['action','visible','active','exact','sent'])assert.equal(r[k],input[k]);
    assert.deepEqual(r.score.raw,grade(t,r.raw));
    assert.deepEqual(r.score.shown,grade(t,r.shown));
    const check=await jobs[label][i].finish({text:r.raw,tokens:r.tokens,status:r.status});
    assert.equal(r.shown,check.display);
    assert.equal(r.origin,check.origin);
    assert(!check.stale&&!check.verified);
    if(t.gap==='far'&&t.side===1&&label==='strip'){
      assert.deepEqual(r.tokens,rows[i-1].tokens);
      assert.equal(r.raw,rows[i-1].raw);
    }
    if(arm==='strip'&&!input.active)assert(!input.sent);
  }
  assert.deepEqual(scores.stats[arm],outcomes(rows));
}
assert.equal(Object.keys(results).length,full?5:2);
if(full){
  assert.deepEqual(scores.contrasts,contrasts(results));
  const pairs=lines(to('tip-pairs.jsonl')),keys=lines(to('tip-key.jsonl')),used=new Set();
  assert.equal(pairs.length,96);assert.equal(keys.length,96);
  for(const [id,p] of pairs.entries()){
    const {group,gap,side,left,right}=keys[id];
    assert.equal(p.id,id);assert.equal(keys[id].id,id);
    assert.deepEqual(Object.keys(p),['id','history','question','left','right','specific','practical','overall','notes']);
    for(const k of ['specific','practical','overall'])assert.equal(p[k],null);
    assert.deepEqual([left,right].sort(),['app','prior']);
    const ix=tests.findIndex(t=>t.group===group&&t.gap===gap&&t.side===side);
    assert(ix>=0&&!used.has(ix));used.add(ix);
    assert.equal(p.left,results[left][ix].shown);
    assert.equal(p.right,results[right][ix].shown);
    assert.deepEqual(p.history,tests[ix].history);
    assert.equal(p.question,tests[ix].question);
  }
}
const {native,hashes}=full?await import('../native.mjs'):await import('../../v70/native.mjs');
assert.equal(hashes.model,meta.writers[full?'v71':'v70']);
const decoder=await native(),queue=[];
const model={reset(){queue.length=0;decoder.reset()},step(id,pos,predict,greedy){
 if(!predict||queue.length){
   queue.push(id);
   if(!predict&&queue.length<32)return null;
   return decoder.prefill(queue.splice(0),predict,greedy);
 }
 return decoder.step(id,pos,predict,greedy);
}};
const rows=full?results.app:results.reader;
const checks=[];
for(const [i,test] of tests.entries()){
  if(!['tip-01','tip-13'].includes(test.group))continue;
  const r=rows[i],input=inputs.on[i];
  const reply=await generate({...input,seed:0},model);
  const match=reply.status===r.status&&reply.text===r.raw&&String(reply.tokens)===String(r.tokens);
  checks.push({group:r.group,side:r.side,gap:r.gap,status:reply.status,text:reply.text,tokens:reply.tokens,match});
}
const report={mode,writer:hashes.model,wasm:hashes.wasm,script:digest(new URL(import.meta.url)),
  replayed:tests.length*Object.keys(results).length,blind:full?96:0,checks,matches:checks.filter(k=>k.match).length};
// An exploratory sensitivity check added after 7.0 control inspection.
// The wording test can accept a generic response mentioning the hobby itself.
// Remove the exact topic name, then retry without changing the original score.
report.exploratory={};
for(const [arm,replies] of Object.entries(results)){
 const counter=report.exploratory[arm]={};
 for(const form of ['raw','shown']){
   const affected=[];
   for(const [i,r] of replies.entries()){
     const text=r[form].toLowerCase().replaceAll(r.topic,' ');
     if(r.score[form].targeted&&!grade(tests[i],text).targeted)
       affected.push([r.group,r.side,r.gap]);
   }
   const original=scores.stats[arm].all[form].targeted;
   counter[form]={original,remaining:original-affected.length,affected};
 }
}
json(to('check.json'),report);
console.log('Replay',report.replayed,'blind pairs',report.blind,'WASM',report.matches,'of',checks.length);
assert.equal(report.matches,8);

if(full){
 const table=['# Does a different problem get a different tip?',
  '',
  'Each row covers 96 requests across 24 hobbies. A target hit needs advice wording and a cue for the stated problem or a possible technique, without cues for the competing problem. The stricter technique count requires wording from a short list of possible approaches. These are lexical checks. A hit can be useless and a useful answer can miss.',
  '',
  '| Condition | Exact reminders sent | Draft hits | Display hits | Display technique | Different displays in each pair, out of 48 | Both displays targeted and different, out of 48 |',
  '|---|---:|---:|---:|---:|---:|---:|'];
 const names={prior:'7.0',reader:'7.0 with new reader',writer:'7.1 with old reader',strip:'7.1 with reminder line removed',app:'7.1'};
 for(const [arm,name] of Object.entries(names)){
   const a=scores.stats[arm].all;
   table.push('| '+[name,a.sent,a.raw.targeted,a.shown.targeted,a.shown.technique,a.shown.changed,a.shown.bothTargeted].join(' | ')+' |');
 }
 const sensitivity=report.exploratory;
 table.push('','A generic response mentioning balloon twisting can pass a wording check for a balloon that bursts during twisting. As a sensitivity check carried forward from the previous release, we removed the literal activity name from each passing display and tested it again. This retained '+sensitivity.prior.shown.remaining+' of '+sensitivity.prior.shown.original+' passes for 7.0 and '+sensitivity.app.shown.remaining+' of '+sensitivity.app.shown.original+' passes for 7.1.',
   '','## How much history matters','',
   'The user mentions a problem and asks for a tip, either immediately or after 13 unrelated exchanges. The recent chat always contains the problem in the first condition and never contains it in the second. A separate reader can recover the earlier statement. Each row here covers 24 requests. Named topics have a matching activity heading in the original 7.0 conversation lessons. Activities in either group may recur in the new lessons.','',
   '| Timing and activity | Exact reminders in 7.1 | 7.0 displays | 7.1 drafts | 7.1 displays | 7.1 displays with technique |',
   '|---|---:|---:|---:|---:|---:|');
 for(const key of ['near-named','far-named','near-other','far-other']){
   const a=scores.stats.app[key],b=scores.stats.prior[key];
   table.push('| '+[key.replace('near-','Immediate, ').replace('far-','After a detour, '),a.exact,b.shown.targeted,a.raw.targeted,a.shown.targeted,a.shown.technique].join(' | ')+' |');
 }
 table.push('','## Examples chosen before scoring','',
  'These are both problems for the first activity from each group. The wording is exactly what each app displayed after the detour.','');
 const quote=s=>s.replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\n',' ');
 for(const [i,t] of tests.entries()){
   if(t.gap!=='far'||!['tip-01','tip-13'].includes(t.group))continue;
   table.push('**'+t.topic+'**','',t.gold.issue+' … '+t.question,'',
     '7.0','', '> '+quote(results.prior[i].shown),'','7.1','', '> '+quote(results.app[i].shown),'');
 }
 table.push('This is a regression test on the same scripted histories used for 7.0. Some situations also occur in the new 7.1 practice dialogues. No human judgments have been collected.');
 write(to('RESULTS.md'),table.join('\n')+'\n');
 const a=scores.stats.app,b=scores.stats.prior;
 for(const k of ['near','far'])console.log(k,'7.0 displays',b[k].shown.targeted,'7.1 drafts',a[k].raw.targeted,'7.1 displays',a[k].shown.targeted,'of',a[k].n,'techniques',a[k].shown.technique);
}
