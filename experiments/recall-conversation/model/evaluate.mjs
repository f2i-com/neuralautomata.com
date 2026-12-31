// Check actual inference in JavaScript against the exported PyTorch decoder.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decode} from './planner.mjs';
import {config,weights} from './weights.mjs';

const data=JSON.parse(readFileSync(new URL('development.json',import.meta.url),'utf8'));
assert.equal(Object.values(weights).reduce((n,v)=>n+v.length,0),config.parameters);
const byFamily={};
let delta=0;
for(const {prompt,expected,predicted,confidence,family} of data){
  const r=decode(prompt);
  assert.deepEqual(r.tokens,predicted,prompt);
  const group=byFamily[family]??={exact:0,total:0};
  group.total++;
  group.exact+=Number(expected.join()===r.tokens.join());
  delta=Math.max(delta,Math.abs(r.confidence-confidence));
}
console.table(byFamily);
console.log('PyTorch / JS greedy output matches',data.length,'max token-score difference',delta);
assert.ok(delta<1e-4);
for(const group of Object.values(byFamily))assert.equal(group.exact,group.total);
