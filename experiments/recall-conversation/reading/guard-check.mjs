// The guard was introduced after reading the first results. This is a
// regression and subset check. It is not a second blind evaluation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {read} from './model.mjs';
import {review} from './guard.mjs';

const {rows}=JSON.parse(readFileSync(new URL('./results.json',import.meta.url),'utf8'));
const report={};
for(const {text,expected,group} of rows){
  const raw=read(text),guarded=review(text);
  const summary=report[group]??={n:0,correct:0,withheld:0,incorrect:0};
  summary.n++;
  if(guarded.proposals.length){
    assert.deepEqual(guarded,raw);
    const p=guarded.proposals[0];
    if(expected&&JSON.stringify([p.subject,p.relation,p.value])===JSON.stringify(expected))summary.correct++;
    else summary.incorrect++;
  }else{
    assert.deepEqual(guarded.skipped,[text]);
    if(expected)summary.withheld++;
    else summary.correct++;
  }
}
const test=['Bo owns a violin.','Where is Lea?','Bo owns a violin.','Rhea likes the city of Paris.'];
assert.deepEqual(review(test.join(' ')),{proposals:[],skipped:test});
const sample='Mira is friends with Leo. Leo calls Hobart home. Leo earns a living as a baker.';
assert.deepEqual(review(sample),read(sample));
assert.equal(review(sample).proposals.length,3);
for(const summary of Object.values(report))assert.equal(summary.incorrect,0);
console.table(report);
