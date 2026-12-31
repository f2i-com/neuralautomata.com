// Cross-version contrasts. All three arms share the same Recall 6 planner
// and fixed factual inputs. The v62 app route is examined separately.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {compare} from '../../v61/eval/compare.mjs';
import {read,lines,json,digest} from '../../eval/io.mjs';
import {pairs,interval} from '../../eval/score.mjs';

const [original,prior,folder,writer]=process.argv.slice(2);
if(!folder)throw Error('Supply output folders for 6, 6.1 and 6.2.');
const path=folder=>name=>resolve(folder,name);
const p=path(prior),q=path(folder),r=path(original);
const expected=digest(writer?resolve(writer,'recall.bin'):new URL('../recall.bin',import.meta.url));
assert.equal(read(q('manifest.json')).hashes.model,expected);
assert.equal(read(p('manifest.json')).hashes.model,digest(new URL('../../v61/recall.bin',import.meta.url)));
for(const at of [p,q,r]){
  assert.equal(read(at('audit.json')).verified,true);
  const s=read(at('results.json'));
  assert.equal(s.completed,s.scheduled);
  assert.equal(s.isolation.errors,0);
  assert.equal(s.limits.stale,0);
  assert.equal(s.split,'full');
  for(const phase of ['main','reverse','controls','stress-results']){
    assert.equal(digest(at(phase+'.jsonl')),read(at(phase+'.jsonl.lock.json')).hash);
    assert.equal(digest(at(phase+'-requests.jsonl')),read(at(phase+'-requests.jsonl.lock.json')).hash);
  }
}
function subset(at,condition){
  const rows=lines(at('grades.jsonl'));
  const sample=rows.filter(x=>x.mode==='D'&&x.condition===condition&&['visible','reset'].includes(x.family));
  const grouped=pairs(sample);
  assert.equal(grouped.length,200);
  return grouped;
}
function contrast(a,b){
  assert.deepEqual(a.map(x=>x.world),b.map(x=>x.world));
  const count=xs=>xs.filter(x=>x.raw).length;
  return {prior:count(a),current:count(b),...interval(b.map((x,i)=>x.raw-a[i].raw))};
}
for(const [label,at] of [['v6',r],['v61',p]]){
  // Keep generic wrapper output unmodified. It uses the earlier export names.
  const name='against-'+label+'.json';
  const report=compare(at,k=>q(k==='writer-comparison.json'?name:k),'full');
  report.armLabels={original:label,trained:'v62'};
  report.criterion='Exploratory Recall 6.2 minus '+label+' on the same paired worlds, strict raw pass on both sides.';
  report.order={
    ordered:contrast(subset(at,'main'),subset(q,'main')),
    reversed:contrast(subset(at,'shuffle'),subset(q,'shuffle'))
  };
  json(q(name),report);
  console.log(label,report.groups.overall.D.raw,report.groups.multi.D.raw,report.order);
}
