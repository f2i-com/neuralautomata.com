// Run from the site root. Frozen full study and separate small CPU smoke.
import {resolve} from 'node:path';
import {existsSync,mkdirSync,readdirSync,copyFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {digest,locked,json,read} from '../eval/io.mjs';
import {lab,packed} from '../v64/eval/engine.mjs';
import {freeze as v64} from '../v64/eval/protocol.mjs';
import {freeze as v65} from '../v65/eval/protocol.mjs';
import {freeze as v66} from '../v66/eval/protocol.mjs';
import {freeze as v67} from '../v67/eval/protocol.mjs';
import {freeze as v68} from '../v68/eval/protocol.mjs';
import {freeze as v69} from '../v69/eval/protocol.mjs';
import {freeze as v70} from '../v70/eval/protocol.mjs';
import {freeze as v71} from './eval/protocol.mjs';
import {blind} from '../v64/eval/score.mjs';
import {inference,dependencies} from '../v66/eval/inference.mjs';
import {legacy,challenge,live,threadsRun,longRun} from './eval/suites.mjs';

const arg=process.argv.slice(2),has=k=>arg.includes('--'+k),opt=(k,d)=>has(k)?arg[arg.indexOf('--'+k)+1]:d;
if(has('smoke')===has('full'))throw Error('Specify exactly one of --smoke or --full');
const full=has('full'),split=full?'full':'smoke',start=performance.now();
const out=resolve(opt('out','checks/71/'+split)),to=k=>resolve(out,k),cache=has('cache')?resolve(opt('cache')):null;
if(existsSync(to('complete.json'))||(existsSync(out)&&readdirSync(out).length&&!has('resume')))throw Error('Use a new --out or --resume an incomplete study.');
mkdirSync(out,{recursive:true});
const device=opt('device','cpu'),batch=Number(opt('batch',device==='cpu'?8:12));
assert(Number.isSafeInteger(batch)&&batch>0&&batch<=64);
const manifests={v64:v64(out),v65:v65(to('v65')),v66:v66(to('v66')),v67:v67(to('v67')),v68:v68(to('v68')),v69:v69(to('v69')),v70:v70(to('v70')),v71:v71(out)};
const locations={compact:resolve(lab,'v65'),prior:resolve(lab,'v70'),candidate:resolve(opt('writer',resolve(lab,'v71')))};
const names=Object.keys(locations),models=Object.fromEntries(names.map(k=>[k,packed(locations[k])]));
const files=[...dependencies,
 'v71/benchmark.mjs','v71/eval/protocol.mjs','v71/eval/score.mjs','v71/eval/suites.mjs',
 'v71/chat.mjs','v71/state.mjs','v71/context.mjs','v71/gate.mjs','v71/gate-weights.mjs',
 'v70/review.mjs','v70/eval/protocol.mjs','v70/eval/score.mjs',
 'v70/chat.mjs','v70/context.mjs',
 'v69/review.mjs','v69/eval/protocol.mjs','v69/eval/score.mjs','v69/eval/measures.mjs',
 'v69/chat.mjs','v69/choice.mjs','v69/policy.mjs','v69/spans.mjs',
 'v68/review.mjs','v68/eval/protocol.mjs','v68/eval/score.mjs','v68/chat.mjs','v68/topics.mjs','v68/missing.mjs',
 'v67/display.mjs','v67/eval/protocol.mjs','v67/eval/score.mjs','v67/chat.mjs','v67/evidence.mjs',
 'v66/eval/protocol.mjs','v66/eval/inference.mjs','v66/chat.mjs',
 'v65/chat.mjs','v65/reader.mjs','v65/events.mjs','v65/entities.mjs','v65/memory.mjs','v65/intent.mjs',
 'v65/parser/reader.json','v65/parser/runtime.mjs','v65/eval/score.mjs','v65/eval/protocol.mjs',
 'v64/eval/engine.mjs','v64/eval/score.mjs','v64/eval/protocol.mjs','v63/eval/protocol.mjs',
 'eval/io.mjs','eval/fixtures.mjs','eval/score.mjs','core.mjs','memory.mjs','released.mjs','../recall-chat/tokenizer.json',
 '../recall-conversation/story/board.mjs'];
const source=()=>Object.fromEntries(files.map(k=>[k,digest(resolve(lab,k))]));
const writers=()=>Object.fromEntries(names.map(k=>[k,digest(resolve(locations[k],'writer.json'))]));
const lock=()=>locked(to('study.json'),{manifests,source:source(),writers:writers(),models,split,device,batch,node:process.version,seed:0,cache});
lock();
if(cache){
 const args=read(resolve(cache,'params.json')),info=read(resolve(cache,'cache.json')),file='greedy-prior.jsonl';
 assert.equal(args.device,device);
 assert(Number.isSafeInteger(args.batch)&&args.batch>=batch); // Cached 7.0 controls may have used a larger batch.
 assert.equal(args.model,models.prior.sha256);
 assert.equal(args.challenge,manifests.v71.sha256);
 assert.equal(info.output,digest(resolve(cache,file)));
 assert(!info.misses.length);
 if(!existsSync(to(file)))copyFileSync(resolve(cache,file),to(file));
}
const sheets=[],cfg={to,device,batch,models,full,sheets};
const engine=cfg.engine=await inference(cfg);
const scores={},totals={records:0,stale:0,overflow:0,errors:0,incorrectVerified:0};
function record(folder,arms){
 const values=scores[folder]={};
 for(const [tag,a] of Object.entries(arms)){
   values[tag]=Object.fromEntries(Object.entries(a.scores).map(([name,g])=>[name,g.pairs?[g.rawAll,g.shownAll,g.pairs]:[g.raw,g.shown,g.n]]));
   totals.records+=a.outputs;
   totals.stale+=a.stale;
   totals.overflow+=a.overflow;
   totals.errors+=a.outputs-(a.errors.ok||0);
   for(const s of Object.values(a.scores))totals.incorrectVerified+=s.wrong||0;
 }
 console.log('Scored',folder,JSON.stringify(values.app??values.candidate));
}
try{
 if(cache)assert.deepEqual(read(resolve(cache,'hardware.json')),read(to('hardware.json')));
 record('legacy',await legacy(cfg));
 record('routed',await legacy(cfg,true));
 for(const k of ['fresh','reserved','held','contrast','diversity','social69'])record(k,await challenge(cfg,k));
 for(const [k,v] of Object.entries(await live(cfg)))record(k,v);
 for(const [k,v] of Object.entries(await threadsRun(cfg)))record(k,v);
 for(const [k,v] of Object.entries(await longRun(cfg)))record(k,v);
 blind(to,sheets);
 lock();
 if(full){
   assert.equal(totals.records,36648);
   assert.equal(sheets.length,4688);
 }
 const label=full?'Full comparison':'Smoke test only, no quality conclusions';
 json(to('complete.json'),{split,label,experimental:true,seconds:(performance.now()-start)/1000,
    scores,tuples:'draft / shown / denominator. Live and matched are per turn. Other scores require both sides.',
    totals,cache:engine.stats,blindRows:sheets.length,humanReview:'pending'});
 console.log('Complete',split,totals);
}finally{engine.close()}
