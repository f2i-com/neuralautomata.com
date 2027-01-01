// Replay the frozen 6.8 writer against the final, reviewed app reader.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {lines,digest,json} from '../eval/io.mjs';
import {workspace,prepare,finish} from './review.mjs';
import {fileURLToPath} from 'node:url';
const path=k=>resolve(process.argv[2],k);
const source=k=>fileURLToPath(new URL(k,import.meta.url));
const tests=lines(path('challenge.jsonl'));
const inputs=lines(path('inputs.jsonl')).filter(r=>r.version==='new');
const replies=lines(path('v68.jsonl')).filter(r=>r.version==='new');
assert.equal(tests.length,256);
assert.equal(inputs.length,256);
assert.equal(replies.length,256);
const w=await workspace();
for(const [i,{question,history,group,side}] of tests.entries()){
  const row=replies[i];
  assert.equal(row.key,group+'-'+side+'-new');
  assert.equal(inputs[i].key,row.key);
  const t=await prepare({question,history,snapshot:w.snapshot()},'D');
  assert.deepEqual(Array.from(t.ids),inputs[i].ids);
  assert.equal(t.status,row.status);
  const r=await finish(t,{text:row.raw,status:'ok'},w.snapshot());
  assert(!r.stale);
  assert.equal(r.checked&&r.checked!=='Unavailable'?r.checked:r.raw.text,row.shown);
  assert.equal(r.origin,row.origin);
  assert.equal(!!r.verified,!!row.verified);
}
json(path('review.json'),{review:digest(source('./review.mjs')),replayed:tests.length,
  inputs:digest(path('inputs.jsonl')),records:digest(path('v68.jsonl'))});
console.log('All 256 copy inputs, displays, origins and verification decisions agree.');
