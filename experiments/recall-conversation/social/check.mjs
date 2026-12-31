import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {training,prompts} from './dataset.mjs';
import {config as c,approved,context} from './weights.mjs';
import {words} from './features.mjs';
import {chat,project,classify,decode,params,encode} from './model.mjs';

const read=s=>JSON.parse(readFileSync(new URL(s,import.meta.url),'utf8'));
const ref=read('native.json');
const probes=read('probes.json');
const digest=createHash('sha256').update(JSON.stringify(probes)).digest('hex');
assert.equal(digest,'ce9b01eb747f25c7701cc4804f96655d2387bd83e4cdf63280de931cf9a510a7');
assert.deepEqual(approved,training.replies);
assert.deepEqual(context,read('context.json'));
let maxDelta=0;
function parity(a,b){
  assert.equal(a.length,b.length);
  for(const [i,v] of a.entries())maxDelta=Math.max(maxDelta,Math.abs(v-b[i]));
}
for(const row of ref.encoder){
  const z=project(training.rows[row.row][1]);
  parity(z,row.vector);
  parity(classify(z).probs,row.probabilities);
}
for(const row of ref.decoder){
  const raw=decode(row.kind,row.seed);
  assert.deepEqual(raw.tokens,row.ids.map(i=>c.vocab[i]));
  parity(raw.scores,row.scores);
}
console.log('Parity',ref.encoder.length,ref.decoder.length,maxDelta);
assert(maxDelta<.00002);
const benchmark={},details={};
for(const [name,rows] of Object.entries(probes)){
  for(const r of rows){
    const [text,expected]=r.slice(-2);
    const history=r.length===3?[{user:'',intent:r[0],reply:''}]:[];
    const result=chat(text,history);
    const overlap=prompts.has(words(text).join(' '));
    const key=name!=='context'&&overlap?'repeats':name;
    const rec=benchmark[key]??={n:0,correct:0,wrong:0,declined:0};
    const ok=result.intent===expected;
    rec.n++;
    if(ok)rec.correct++;
    else if(result.intent==='fallback')rec.declined++;
    else rec.wrong++;
    assert(approved[result.intent].includes(result.text));
    const log=details[key]??=[];
    log.push({text,...(history[0]?{previous:history[0].intent}:{}),expected,got:result.intent,confidence:+result.confidence.toFixed(5),ok});
  }
}
console.table(benchmark);
for(const r of Object.values(details).flat())if(!r.ok)console.log(r.text,r.expected,'->',r.got);
const generation={attempts:0,rawMatches:0,guardedMatches:0};
for(const kind of c.kinds){
  for(let seed=1;seed<=16;seed++){
    const {tokens}=decode(kind,seed);
    generation.attempts++;
    if(tokens.at(-1)==='<end>'&&approved[kind].includes(tokens.slice(0,-1).join(' ')))generation.rawMatches++;
  }
}
for(const text of prompts){
  const r=chat(text);
  assert(approved[r.intent].includes(r.text));
  generation.guardedMatches++;
}
generation.guardedAttempts=prompts.size;
console.log(generation);
assert.equal(chat('Hello',[],1).intent,'hello');
assert.equal(chat('What about you?',[{intent:'music'}]).intent,'shareMusic');
assert.equal(chat('I don’t know',[{intent:'riddle'}]).intent,'riddleAnswer');
assert.equal(chat('').intent,'fallback');
assert.equal(chat('😀'.repeat(1000)).intent,'fallback');
assert.equal(encode('conversation').length,64);
const report={params,basePrompts:c.prompts,trainingExamples:c.samples,responses:c.responses,
  native:{encoder:ref.encoder.length,decoder:ref.decoder.length,maxDelta:+maxDelta.toPrecision(4)},
  digest,benchmark,generation,details};
if(process.argv.includes('--write'))writeFileSync(new URL('results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
else assert.deepEqual(read('results.json'),report);
