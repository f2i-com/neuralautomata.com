import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {LENGTH,STEPS,MAX_RADIUS,PERIOD,propagate,trace} from './engine.mjs';

assert.equal(LENGTH,64);
assert.equal(PERIOD,3);
assert.equal(STEPS,10);
const csv = ['radius,position,step,local_reach,with_prefix,additional_inputs,first_local_input,first_with_prefix'];
let checked = 0;
for (let r = 0; r <= MAX_RADIUS; r++) {
  const local = propagate(r,false);
  const network = propagate(r,true);
  for (let pos = 1; pos <= LENGTH; pos++) {
    const plain = trace(local,pos);
    const boosted = trace(network,pos);
    for (let t = 0; t <= STEPS; t++) {
      const left = Math.max(1,pos-r*t);
      const shared = t >= PERIOD ? 1 : left;
      for (let source = 1; source <= LENGTH; source++) {
        assert.equal(plain[t].inputs[source-1],Number(source >= left && source <= pos));
        assert.equal(boosted[t].inputs[source-1],Number(source >= shared && source <= pos));
        checked += 2;
      }
      assert.equal(plain[t].count, pos-left+1);
      assert.equal(boosted[t].count,pos-shared+1);
      if ([0,1,2,4,6].includes(r) && [1,16,32,48,64].includes(pos)) {
        csv.push([r,pos,t,plain[t].count,boosted[t].count,boosted[t].count-plain[t].count,left,shared].join(','));
      }
    }
  }
}
for (const bad of [0,65,1.5]) assert.throws(()=>trace([],bad),RangeError);
for (const bad of [-1,7,1.5]) assert.throws(()=>propagate(bad,false),RangeError);
const path = new URL('./measurements.csv',import.meta.url);
const text = csv.join('\n')+'\n';
if (process.argv.includes('--record')) writeFileSync(path,text);
assert.equal(text,readFileSync(path,'utf8').replaceAll('\r\n','\n'));
console.log('Signal reach verified',checked,'input-output dependencies and',csv.length-1,'paired counts.');
