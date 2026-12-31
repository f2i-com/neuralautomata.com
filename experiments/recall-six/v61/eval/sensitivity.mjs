// Sensitivity only. No exclusions alter the full-sample benchmark.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {read,lines,digest,json} from '../../eval/io.mjs';
import {pairs,interval} from '../../eval/score.mjs';

const [baseline,trained,audit]=process.argv.slice(2);
if(!audit)throw Error('Specify the baseline, trained and overlap directories.');
const overlap=read(resolve(audit,'overlap.json'));
for(const dir of [baseline,trained]){
  assert.equal(overlap.split,read(resolve(dir,'manifest.json')).split);
  assert.equal(overlap.inputs,digest(resolve(dir,'main-requests.jsonl')));
}
assert.equal(overlap.sha256,read(resolve(trained,'manifest.json')).hashes.model);
const main=dir=>lines(resolve(dir,'grades.jsonl')).filter(g=>g.condition==='main'&&g.factual);
const before=main(baseline),after=main(trained);
assert.deepEqual(before.map(x=>x.key),after.map(x=>x.key));
const scopes={
  train:x=>x.exact.includes('train'),
  trainOrDev:x=>x.exact.length,
  trainOrDevFolded:x=>x.exact.length||x.normalized.length
};
const groups={factual:()=>true,multi:x=>x.family==='reset'&&x.depth>1};
for(const family of new Set(before.map(x=>x.family)))groups[family]=x=>x.family===family;
const result={policy:'Remove the whole world across modes if either side matches in any main mode, then repeat strict paired scoring. Does not replace the primary outcome.'};
for(const [scope,predicate] of Object.entries(scopes)){
  const omit=new Set(overlap.hits.filter(x=>x.phase==='main'&&predicate(x)).map(x=>x.world));
  const item=result[scope]={dropped:[...omit],groups:{}};
  for(const [name,include] of Object.entries(groups)){
    const block=item.groups[name]={};
    for(const mode of 'ABCD'){
      const get=rows=>pairs(rows.filter(x=>x.mode===mode&&!omit.has(x.world)&&include(x)));
      const a=get(before),b=get(after);
      assert.deepEqual(a.map(x=>x.world),b.map(x=>x.world));
      const passes=ys=>ys.filter(y=>y.raw).length;
      block[mode]={original:passes(a),trained:passes(b),kept:a.length,...interval(a.map((r,i)=>b[i].raw-r.raw))};
    }
  }
}
json(resolve(audit,'sensitivity.json'),result);
console.log('Factual paired D', result.trainOrDevFolded.groups.factual.D);
console.log('Multi-step paired D',result.trainOrDevFolded.groups.multi.D);
