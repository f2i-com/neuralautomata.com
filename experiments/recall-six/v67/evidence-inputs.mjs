// Build and lock both prompt sets before the decoder starts.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {jsonl,lines,sha} from '../eval/io.mjs';
import {route} from '../v64/eval/engine.mjs';
import {probes} from '../v66/eval/protocol.mjs';
import * as off from '../v66/chat.mjs';
import * as on from './chat.mjs';
import {freeze} from './graph-challenge.mjs';

export async function prepareRequests(dir){
  const frozen=freeze(dir),held=probes(),long=lines(resolve(dir,'challenge.jsonl'));
  const heldHash=sha(held.map(x=>JSON.stringify(x)+'\n').join(''));
  assert.equal(heldHash,'01bc832f0079913e909ce5eee25fdc1bd10e0c07ef6241f37f78d0d8fdb1e275');
  const tests=[...held,...long],requests={off:[],on:[]};
  for(const test of tests){
    for(const [name,module] of Object.entries({off,on})){
      const req=await route(module,test.question,test.history,'D');
      requests[name].push(req);
    }
    const base=requests.off.at(-1).turn,t=requests.on.at(-1).turn;
    for(const k of ['evidence','history','status','readTurns','dropped','value','action','plan','reserve'])
      assert.deepEqual(t[k],base[k]);
    if(!t.compression)assert.deepEqual(t.ids,base.ids);
    else{
      assert(test.gold&&base.overflow&&!t.overflow);
      assert.equal(t.compression.originalCost,base.wanted);
      assert.equal(t.compression.cue,on.sentence(t.evidence.at(-1)));
      assert.equal(t.ids.length,base.ids.length+t.cost);
    }
  }
  const file=resolve(dir,'inputs.jsonl'),rows=Object.entries(requests).flatMap(([setting,jobs])=>
    jobs.map(({turn},i)=>{
      const {group,side,family,kind}=tests[i];
      return {group,side,family:family||kind,setting,ids:turn.ids};
    }));
  if(existsSync(file))assert.deepEqual(lines(file),rows);
  else jsonl(file,rows);
  return {requests,tests,heldHash,frozen};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {requests}=await prepareRequests(process.argv[2]);
  console.log({off:requests.off.length,on:requests.on.length,compressed:requests.on.filter(r=>r.turn.compression).length});
}
