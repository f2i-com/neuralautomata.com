// Development walkthrough on two guided chats with the same reader and decoder.
// These examples illustrate changes across checkpoints and never select weights.
import {readFileSync,writeFileSync,existsSync,mkdirSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {workspace,prepare,generate,finish} from './chat.mjs';
import {sha} from '../native.mjs';
const root=resolve(process.argv[2]),out=resolve(root,'walkthrough');
const chats=[
 ['Hey, got a minute?', 'I’m learning to bake bread.', 'The dough stuck to my hands.',
  'Can you give me one tip?', 'By the way, I went for a walk yesterday.',
  'There were pelicans on the river.', 'Back to the bread. What could I try?',
  'Thanks for chatting. See you later!'],
 ['I’ve been learning photography.', 'My photos come out blurry when the light fades.',
  'What should I try first?']
];
const wasm=readFileSync(new URL('../v66/recall.wasm',import.meta.url));
assert.equal(sha(wasm),'0318610ec9220d995face16ab7de18bd3c8fdb4d33d91399fc2f8cf5e8858097');
async function load(folder,digest){
 const bytes=readFileSync(resolve(folder,'recall.bin'));
 assert.equal(sha(bytes),digest);
 const {instance:{exports:k}}=await WebAssembly.instantiate(wasm,{});
 assert.equal(k.weights_len(),bytes.length);
 new Uint8Array(k.memory.buffer,k.weights_ptr(),bytes.length).set(bytes);
 assert.equal(k.init(),1);
 function val(ptr,predict,greedy){
    assert(ptr>=0);
    return !predict?null:greedy?k.greedy():new Float32Array(k.memory.buffer,ptr,4096).slice();
 }
 return {reset:()=>k.reset(),step(id,pos,p=true,g=false){return val(k.step(id,pos,+p),p,g)},
   prefill(ids,p=true,g=false){
     assert(ids.length>0&&ids.length<=160);
     new Uint32Array(k.memory.buffer,k.tokens_ptr(),ids.length).set(ids);
     return val(k.prefill(ids.length,+p),p,g)
   }};
}
async function run(step){
 const target=resolve(out,'sample-'+step+'.json'),file=resolve(root,'trajectory/measure-'+step+'.json');
 if(existsSync(target))return true;
 if(!existsSync(file))return false;
 const {tokens,model}=JSON.parse(readFileSync(file,'utf8'));
 const folder=step===0?fileURLToPath(new URL('../v69/',import.meta.url)):step===16368?resolve(root,'train/learned'):resolve(root,'trajectory/step-'+step);
 const decoder=await load(folder,model),runs=[];
 for(const qs of chats){
   const w=await workspace(),history=[],rows=[];
   for(const question of qs){
     const t=await prepare({question,history,snapshot:w.snapshot()},'D');
     const raw=await generate(t,decoder),r=await finish(t,raw,w.snapshot());
     assert(!r.stale&&raw.status==='ok');
     const shown=r.checked&&r.checked!=='Unavailable'?r.checked:raw.text;
     rows.push({question,detail:t.context?.text||null,origin:r.origin,raw:raw.text,shown});
     history.push([question,shown]);
   }
   runs.push(rows);
 }
 writeFileSync(target+'.tmp',JSON.stringify({step,tokens,model,runs},null,2)+'\n');
 renameSync(target+'.tmp',target);
 console.log(step,tokens,runs[0][6].shown,runs[1][2].shown);
 return true;
}
mkdirSync(out,{recursive:true});
const watch=process.argv.includes('--watch'),deadline=Date.now()+3*3600000;
for(const step of [0,253,1200,4800,8400,12000,14400,15333,16368]){
 while(!await run(step)){
   if(!watch)throw Error('No score for checkpoint '+step);
   if(Date.now()>deadline)throw Error('Training did not finish');
   await sleep(15000);
 }
}
