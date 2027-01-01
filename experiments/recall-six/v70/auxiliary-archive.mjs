// Compare freshly decoded controls to the 6.9 archive. This command never
// substitutes a cached answer for either writer. Run after the parity audits.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {digest,read,lines,json} from '../eval/io.mjs';
import {lab,packed} from '../v64/eval/engine.mjs';

const [dir,previous]=process.argv.slice(2);
if(!dir||!previous)throw Error('Expected 7.0 and 6.9 output directories');
const report={writers:{},studies:{},cases:0,matchingControls:0,parity:0,checkedChanges:0};
for(const arm of ['v69','v70']) report.writers[arm]=packed(resolve(lab,arm)).sha256;

for(const [name,n,parity] of [['copy',256,4],['spans',320,10],['topics',384,11]]){
  const old=f=>resolve(previous,name,f),now=f=>resolve(dir,name,f);
  const base=read(old('run.json')),run=read(now('run.json')),audit=read(now('audit.json'));
  assert.equal(base.writers.v69,report.writers.v69);
  assert.deepEqual(run.writers,report.writers);
  const challenge=digest(old('challenge.jsonl'));
  assert.equal(challenge,digest(now('challenge.jsonl')));
  assert.equal(challenge,base.hash??base.frozen.sha256);
  assert.equal(challenge,run.hash??run.frozen.sha256);
  assert.equal(run.inputs,digest(now('inputs.jsonl')));
  assert.equal(base.inputs,digest(old('inputs.jsonl')));
  assert.equal(run.inputs,base.inputs);
  assert.deepEqual(read(now('hardware.json')).decoder,read(old('hardware.json')).decoder);
  assert.equal(audit.rows,4*n);
  assert.equal(audit.trials.length,parity);
  for(const t of audit.trials)assert.deepEqual(t.tokens,t.expected);
  const stats=report.studies[name]={cases:n,challenge,inputs:run.inputs,
    sameHardware:digest(old('hardware.json'))===digest(now('hardware.json')),
    oldRun:digest(old('run.json')),currentRun:digest(now('run.json')),
    oldControl:'',matchingControls:0,parity,draftChanges:0,checkedChanges:0,verifiedChanges:0};
  const topic=name==='topics';
  function load(path,arm,current){
    if(topic)return lines(path(arm+(current?'-on':'-off')+'.jsonl'));
    const pick=rows=>rows.filter(row=>row.version===(current?'new':'old'));
    const visible=pick(lines(path(arm+'.jsonl'))),traces=pick(lines(path('trace-'+arm+'.jsonl')));
    assert.equal(visible.length,n);
    assert.equal(traces.length,n);
    return traces.map((t,i)=>{
      const {key,version,...trace}=t;
      const {key:id,version:variant,...view}=visible[i];
      assert.equal(key,id);
      assert.equal(version,variant);
      return {view,trace,draft:t.raw,display:t.shown,verified:t.verified};
    });
  }
  const archive=load(old,'v69',true);
  stats.oldControl=digest(old(topic?'v69-on.jsonl':'trace-v69.jsonl'));
  const before=load(now,'v69',false),after=load(now,'v70',true);
  assert.equal(archive.length,n);
  assert.equal(after.length,n);
  assert.equal(before.length,n);
  // Both current readers must behave identically on these factual tasks.
  // A future change in conversational routing should trigger a new audit.
  assert.deepEqual(before,load(now,'v69',true));
  assert.deepEqual(after,load(now,'v70',false));
  for(const [i,row] of before.entries()){
    assert.deepEqual(row,archive[i],name+' control differs on turn '+i);
    stats.matchingControls++;
    if(after[i].draft.text!==row.draft.text)stats.draftChanges++;
    if(after[i].display!==row.display)stats.checkedChanges++;
    if(after[i].verified!==row.verified)stats.verifiedChanges++;
  }
  for(const key of ['cases','matchingControls','parity','checkedChanges'])report[key]+=stats[key];
  console.log(name,stats);
}
json(resolve(dir,'topics/archive.json'),report);
