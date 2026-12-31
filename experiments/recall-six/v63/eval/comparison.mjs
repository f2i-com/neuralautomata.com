// Same 500 paired worlds, fixed planner and labels. Compare just the two writers.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {compare} from '../../v61/eval/compare.mjs';
import {read,lines,json,digest} from '../../eval/io.mjs';
import {pairs,interval} from '../../eval/score.mjs';

const [prior,current]=process.argv.slice(2);
if(!current)throw Error('Supply result directories for 6.2 and 6.3.');
const path=folder=>name=>resolve(folder,name);
const a=path(prior),b=path(current);
const split=read(b('split.json')).split;
const phases=['main','reverse',...(split==='full'?['controls','stress-results']:[])];
for(const [arm,at] of [['v62',a],['v63',b]]){
  const model=digest(new URL('../../'+arm+'/recall.bin',import.meta.url));
  assert.equal(read(at('manifest.json')).hashes.model,model);
  assert.equal(read(at('audit.json')).verified,true);
  const result=read(at('results.json'));
  assert.equal(result.completed,result.scheduled);
  assert.equal(result.isolation.errors,0);
  assert.equal(result.limits.stale,0);
  assert.equal(result.split,split);
  for(const phase of phases)for(const tag of ['','-requests']){
    const file=at(phase+tag+'.jsonl');
    assert.equal(digest(file),read(file+'.lock.json').hash);
  }
}
const name='against-v62.json';
const report=compare(a,k=>b(k==='writer-comparison.json'?name:k),split);
report.armLabels={original:'v62',trained:'v63'};
report.criterion='6.3 minus 6.2. Identical main requests. Strict raw pass on both sides of each paired world.';
if(split==='full'){
  const subset=(path,order)=>pairs(lines(path('grades.jsonl')).filter(
    r=>r.mode==='D'&&r.condition===order&&['visible','reset'].includes(r.family)));
  report.order={};
  for(const condition of ['main','shuffle']){
    const x=subset(a,condition),y=subset(b,condition);
    assert.equal(x.length,200);
    assert.deepEqual(x.map(r=>r.world),y.map(r=>r.world));
    const count=rows=>rows.filter(r=>r.raw).length;
    report.order[condition]={before:count(x),current:count(y),...interval(y.map((r,i)=>r.raw-x[i].raw))};
  }
}
json(b(name),report);
console.log('6.3 vs 6.2',report.groups.overall.D.raw,report.groups.multi.D.raw);
if(report.order)console.log('Proof order',report.order);
