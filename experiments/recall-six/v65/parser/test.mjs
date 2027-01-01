import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {loadParser} from './runtime.mjs';
const folder=resolve(process.argv[2]||dirname(fileURLToPath(import.meta.url)));
const read=file=>readFileSync(resolve(folder,file));
const model=JSON.parse(read('reader.json')),ref=JSON.parse(read('reference.json'));
assert.equal(createHash('sha256').update(read('reader.json')).digest('hex'),ref.sha256);
assert.equal(loadParser({...model,version:'invalid'}).available,false);
assert.equal(loadParser({...model,weights:{}}).available,false);
const parser=loadParser(model);
assert(parser.available,parser.reason);
let max=0,decisions=0,entries=0;
for(const row of ref.cases){
  const r=parser.infer(row.text);
  assert.deepEqual(r.tokens.map(t=>t.ids),row.ids,row.text);
  assert.deepEqual(r.tokens.map(t=>[t.start,t.end]),row.offsets,row.text);
  const a=r.scores.flat(2),b=row.scores.flat(2);
  assert.equal(a.length,b.length);
  a.forEach((v,i)=>{max=Math.max(max,Math.abs(v-b[i]));entries++});
  assert.equal(r.frame.accepted,row.accepted,row.text);
  decisions++;
}
assert(max<.0001,max);
console.log(JSON.stringify({version:model.version,parameters:model.parameters,decisions,entries,maxScoreDrift:max}));
