// Run from the site root. No checkpoint selection or training in this command.
import {resolve} from 'node:path';
import {existsSync,mkdirSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {digest,locked,json} from '../eval/io.mjs';
import {lab,packed} from '../v64/eval/engine.mjs';
import {freeze as old} from '../v64/eval/protocol.mjs';
import {freeze as prior} from '../v65/eval/protocol.mjs';
import {blind} from '../v64/eval/score.mjs';
import {freeze} from './eval/protocol.mjs';
import {inference,dependencies} from './eval/inference.mjs';
import {legacy,challenge,live} from './eval/suites.mjs';

const arg=process.argv.slice(2),has=k=>arg.includes('--'+k),opt=(k,d)=>has(k)?arg[arg.indexOf('--'+k)+1]:d;
if(has('smoke')===has('full'))throw Error('Specify exactly one of --smoke or --full');
const full=has('full'),split=full?'full':'smoke',start=performance.now();
const out=resolve(opt('out','checks/66/'+split)),to=k=>resolve(out,k),cache=has('cache')?resolve(opt('cache')):null;
if(existsSync(to('complete.json'))||(existsSync(out)&&readdirSync(out).length&&!has('resume')))throw Error('Use a new --out or --resume an incomplete study.');
mkdirSync(out,{recursive:true});
const device=opt('device','cpu'),batch=Number(opt('batch',device==='cpu'?8:48));
assert(Number.isSafeInteger(batch)&&batch>0&&batch<=64);
const manifests={v64:old(out),v65:prior(to('v65')),v66:freeze(out)};
const locations={compact:resolve(lab,'v65'),ternary:resolve(lab,'v65/ternary'),q4:resolve(lab,'v65/large')};
if(!has('controls')){
 locations.candidate=resolve(opt('writer',resolve(lab,'v66')));
 for(const arm of ['static','ptq'])if(has(arm))locations[arm]=resolve(opt(arm));
}
const names=Object.keys(locations),models=Object.fromEntries(names.map(k=>[k,packed(locations[k])]));
const dependenciesToLock=[...dependencies,'v66/benchmark.mjs','v66/eval/protocol.mjs','v66/eval/suites.mjs','v66/eval/inference.mjs',
 'v65/chat.mjs','v65/reader.mjs','v65/events.mjs','v65/entities.mjs','v65/memory.mjs','v65/intent.mjs',
 'v65/parser/reader.json','v65/parser/runtime.mjs','v65/eval/score.mjs','v65/eval/protocol.mjs',
 'v64/eval/engine.mjs','v64/eval/score.mjs','v64/eval/protocol.mjs','v63/eval/protocol.mjs',
 'eval/io.mjs','eval/fixtures.mjs','eval/score.mjs','core.mjs','released.mjs','../recall-chat/tokenizer.json'];
const source=Object.fromEntries(dependenciesToLock.map(k=>[k,digest(resolve(lab,k))]));
const writers=Object.fromEntries(names.map(k=>[k,digest(resolve(locations[k],'writer.json'))]));
locked(to('study.json'),{manifests,source,writers,models,split,device,batch,node:process.version,seed:0,cache});
const sheets=[],cfg={to,cache,device,batch,names,models,full,sheets};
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
 console.log('Scored',folder,JSON.stringify(values.candidate??values.ternary));
}
try{
 record('legacy',await legacy(cfg));
 record('routed',await legacy(cfg,true));
 for(const k of ['fresh','reserved','held'])record(k,await challenge(cfg,k));
 for(const [k,v] of Object.entries(await live(cfg)))record(k,v);
 blind(to,sheets);
 const label=full?'Full comparison':'Smoke test only, no quality conclusions';
 json(to('complete.json'),{split,label,experimental:true,seconds:(performance.now()-start)/1000,
    scores,tuples:'draft / shown / denominator. Live and matched are per turn. Other scores require both sides.',
    totals,cache:engine.stats,blindRows:sheets.length,humanReview:'pending'});
 console.log('Complete',split,totals);
}finally{engine.close()}
