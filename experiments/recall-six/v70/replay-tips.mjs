// Post-study display replay only. No model inference or changes to the study.
// From the site root: node experiments/recall-six/v70/replay-tips.mjs ../recall70-work
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {digest,dataHash,read,lines,locked} from '../eval/io.mjs';
import {route,lab,packed} from '../v64/eval/engine.mjs';
import {probes} from '../v67/eval/protocol.mjs';
import {grade,outcomes} from './tips/score.mjs';
import * as study from './chat.mjs';
import * as app from './review.mjs';

const [dir]=process.argv.slice(2);
assert(dir,'Provide the 7.0 evidence root');
const at=f=>resolve(dir,f);
const report={
  method:'Fixed histories and saved 7.0 drafts. Only display handling may change. Scores test wording, not usefulness.',
  writer:packed(resolve(lab,'v70')).sha256,
  code:Object.fromEntries(['chat.mjs','context.mjs','review.mjs','replay-tips.mjs','tips/score.mjs'].map(f=>[f,digest(resolve(lab,'v70',f))])),
  files:{},total:0,identicalPlans:0,identicalDrafts:0,unchanged:0,changed:0,studies:{},changes:[]
};
function load(file,parse=read){
  report.files[file]=digest(at(file));
  return parse(at(file));
}
function begin(name){
  return report.studies[name]={rows:0,unchanged:0,changed:0,verified:0};
}
function timeless(turn){
  const result=structuredClone(turn);
  delete result.ms;
  if(result.parser)delete result.parser.ms;
  return result;
}
async function replay(name,t,ids,raw,shown){
  const before=await route(study,t.question,t.history),after=await route(app,t.question,t.history);
  assert.deepEqual(before.turn.ids,ids);
  assert.deepEqual(timeless(after.turn),timeless(before.turn));
  report.identicalPlans++;
  const a=await before.finish(raw),b=await after.finish(raw);
  assert(!a.stale&&!b.stale);
  assert.deepEqual(a.raw,raw);assert.deepEqual(b.raw,raw);
  report.identicalDrafts++;
  assert.equal(a.display,shown);
  assert.equal(a.verified,b.verified);
  assert.deepEqual(a.evidence,b.evidence);
  assert.deepEqual(a.bound,b.bound);
  const stats=report.studies[name];
  stats.rows++;report.total++;
  if(b.verified)stats.verified++;
  const key=a.display===b.display?'unchanged':'changed';
  report[key]++;stats[key]++;
  if(name!=='tips')assert.deepEqual(timeless(a),timeless(b),name+' record '+t.group+' / '+t.side);
  return {a,b,turn:before.turn};
}

const meta=load('tips/release/study.json'),scores=load('tips/release/scores.json');
assert.equal(meta.mode,'release');
assert.deepEqual(meta.arms.app,['v70','on']);
assert.equal(meta.writers.v70,report.writer);
assert.equal(scores.study,report.files['tips/release/study.json']);
const frozen=load('tips/freeze.json');
assert.deepEqual(meta.freeze,frozen);
for(const [file,hash] of Object.entries(frozen.source))assert.equal(digest(resolve(lab,'v70',file)),hash);
const tests=load('tips/cases.jsonl',lines),prompts=load('tips/inputs.jsonl',lines).filter(r=>r.label==='on');
const rows=load('tips/release/app.jsonl',lines),revised=[];
assert.equal(frozen.challenge,report.files['tips/cases.jsonl']);
assert.equal(frozen.prompts,report.files['tips/inputs.jsonl']);
assert.equal(scores.responseHashes.app,report.files['tips/release/app.jsonl']);
for(const group of [tests,prompts,rows])assert.equal(group.length,96);
const tips=begin('tips');
for(const [i,t] of tests.entries()){
  const p=prompts[i],r=rows[i];
  for(const k of ['group','side','gap']){
    assert.equal(p[k],t[k]);assert.equal(r[k],t[k]);
  }
  for(const k of ['visible','active','exact','sent','action'])assert.equal(p[k],r[k]);
  const {a,b,turn}=await replay('tips',t,p.ids,{text:r.raw,tokens:r.tokens,status:r.status},r.shown);
  assert.equal(p.formatted,turn.formatted);
  assert.deepEqual(p.history,turn.history);
  assert.equal(p.action,turn.action);
  assert.equal(p.readerStatus,turn.status);
  assert.equal(r.origin,a.origin);
  assert(!a.verified);
  assert.deepEqual(r.score.raw,grade(t,r.raw));
  assert.deepEqual(r.score.shown,grade(t,r.shown));
  const score={raw:r.score.raw,shown:grade(t,b.display)};
  revised.push({...r,shown:b.display,origin:b.origin,score});
  if(a.display!==b.display){
    report.changes.push({group:t.group,side:t.side,gap:t.gap,topic:t.topic,issue:t.gold.issue,question:t.question,
      draft:r.raw,before:a.display,after:b.display,from:a.origin,to:b.origin,
      beforeScore:r.score.shown,afterScore:score.shown});
  }
}
tips.before=outcomes(rows);
tips.after=outcomes(revised);
assert.deepEqual(tips.before,scores.stats.app);
assert.deepEqual(tips.before.all.raw,tips.after.all.raw);
assert.equal(report.changes.length,tips.changed);
console.log('tips',tips.unchanged,'unchanged,',tips.changed,'changed',tips.before.all.shown,tips.after.all.shown);

for(const [name,n] of [['topics',384],['copy',256],['spans',320]]){
  const topic=name==='topics',stats=begin(name);
  const file=f=>name+'/'+f;
  const run=load(file('run.json'));
  assert.equal(run.writers.v70,report.writer);
  for(const [f,h] of Object.entries(run.code??run.source))assert.equal(digest(resolve(lab,f)),h);
  const tests=load(file('challenge.jsonl'),lines);
  if(topic)tests.unshift(...probes().filter(t=>t.family==='callback'));
  const current=r=>topic?r.setting==='on':r.version==='new';
  const prompts=load(file('inputs.jsonl'),lines).filter(current);
  const rows=topic?load(file('v70-on.jsonl'),lines):load(file('v70.jsonl'),lines).filter(current);
  const trace=topic?rows:load(file('trace-v70.jsonl'),lines).filter(current);
  assert.equal(run.inputs,report.files[file('inputs.jsonl')]);
  assert.equal(run.hash??run.frozen.sha256,report.files[file('challenge.jsonl')]);
  for(const group of [tests,prompts,rows,trace])assert.equal(group.length,n);
  for(const [i,t] of tests.entries()){
    const p=prompts[i],r=rows[i],d=trace[i];
    for(const item of [p,r,d])for(const k of ['group','family','side'])assert.equal(item[k],t[k]);
    const raw=topic?r.draft:d.raw;
    if(topic)assert.deepEqual(p.ids,r.ids);
    else{
      assert.equal(p.key,r.key);assert.equal(p.key,d.key);
      assert.equal(p.question,t.question);assert.deepEqual(p.supplied,t.history);
      assert.equal(dataHash(p.ids),r.input);
      assert.equal(d.shown,r.shown);assert.equal(r.raw,raw.text);
    }
    const {a,turn}=await replay(name,t,p.ids,raw,topic?r.display:r.shown);
    assert.equal(a.origin,r.origin);
    assert.equal(a.verified,r.verified);
    assert.equal(turn.status,r.status);
    assert.deepEqual(a.evidence,topic?r.proof:d.evidence);
    if(topic)assert.equal(turn.prompt,r.prompt);
    else{
      assert.equal(turn.formatted,p.formatted);
      assert.deepEqual(a.bound??null,d.bound);
    }
  }
  assert.equal(stats.unchanged,n);
  console.log(name,stats);
}
assert.equal(report.total,1056);
assert.equal(report.identicalPlans,report.total);
assert.equal(report.identicalDrafts,report.total);
assert.equal(report.changed,tips.changed);
for(const [file,hash] of Object.entries(report.code))assert.equal(digest(resolve(lab,'v70',file)),hash);
for(const [file,hash] of Object.entries(report.files))assert.equal(digest(at(file)),hash);
locked(at('replay/auxiliary.json'),report);
console.log('Verified',report.total,'plans and drafts,',report.unchanged,'unchanged displays.');
