// Capture exactly the same two prepared prompt sets for both writers.
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {lines,jsonl} from '../eval/io.mjs';
import {route} from '../v64/eval/engine.mjs';
import {probes} from '../v67/eval/protocol.mjs';
import {freeze} from '../v68/topic-challenge.mjs';
import * as original from '../v68/review.mjs';
import {finish} from '../v68/review.mjs';
import * as on from './chat.mjs';

export async function prepareRequests(out){
  const frozen=freeze(out);
  const old=probes().filter(t=>t.family==='callback'),fresh=lines(resolve(out,'challenge.jsonl'));
  const tests=old.concat(fresh),requests={},inputs=[];
  for(const [setting,reader] of Object.entries({off:{...original,finish},on})){
    const rows=requests[setting]=[];
    for(const t of tests){
      const job=await route(reader,t.question,t.history);
      const {turn}=job;
      if(setting==='on'){
        assert(turn.topic);
        assert.equal(turn.value,t.gold.topic||t.gold.value);
        if(t.family!=='refusal')assert.deepEqual(turn.history,requests.off[rows.length].turn.history);
        else assert.equal(turn.history.length,0);
        assert(!turn.overflow);
      }
      const {group,family,side}=t;
      inputs.push({group,family,side,setting,ids:turn.ids});
      rows.push(job);
    }
  }
  const file=resolve(out,'inputs.jsonl');
  if(existsSync(file))assert.deepEqual(lines(file),inputs);
  else jsonl(file,inputs);
  return {frozen,tests,requests};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {requests}=await prepareRequests(process.argv[2]);
  console.log({off:requests.off.length,on:requests.on.length});
}
