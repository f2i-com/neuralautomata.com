// Controlled version comparisons and matched input replays. No training or selection.
import {resolve} from 'node:path';
import {existsSync,mkdirSync,readdirSync,copyFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {digest,read,locked,json} from '../eval/io.mjs';
import {freeze as oldFreeze} from '../v64/eval/protocol.mjs';
import {blind} from '../v64/eval/score.mjs';
import {decoder,lab,packed} from '../v64/eval/engine.mjs';
import {freeze} from './eval/protocol.mjs';
import {legacy,challenge,live} from './eval/suites.mjs';
import {secondary} from './eval/secondary.mjs';

const args=process.argv.slice(2),has=k=>args.includes(k),opt=(k,d)=>has(k)?args[args.indexOf(k)+1]:d;
if(has('--smoke')===has('--full'))throw Error('Specify either --smoke or --full');
const full=has('--full'),split=full?'full':'smoke';
const dir=resolve(lab,'v65'),device=opt('--device','cpu'),start=performance.now();
const out=resolve(opt('--out','checks/65/'+split)),to=k=>resolve(out,k);
const ref=has('--reference')?k=>resolve(opt('--reference'),k):null;
if(existsSync(to('complete.json'))||(existsSync(out)&&readdirSync(out).length&&!has('--resume')))throw Error('Choose a fresh directory, or --resume only an incomplete run.');
mkdirSync(out,{recursive:true});
const manifest={v64:oldFreeze(out),v65:freeze(out)};
const source={},models={},router={};
const files=['benchmark.mjs','chat.mjs','reader.mjs','intent.mjs','events.mjs','entities.mjs','memory.mjs',
 'eval/protocol.mjs','eval/score.mjs','eval/suites.mjs','eval/secondary.mjs','eval/decode_scale.py',
 '../v64/eval/protocol.mjs','../v64/eval/score.mjs','../v64/eval/engine.mjs','../v64/eval/decode.py',
 '../v63/chat.mjs','../v64/chat.mjs','../v63/eval/protocol.mjs','../eval/score.mjs','../eval/fixtures.mjs','../eval/io.mjs',
 '../core.mjs','../released.mjs','../../recall-chat/tokenizer.json','../../recall-chat/native/recall.wasm'];
for(const v of ['v64','v65']){
 for(const f of ['parser/reader.json','parser/runtime.mjs','entities.mjs','events.mjs','intent.mjs','memory.mjs','reader.mjs']){
   if(existsSync(resolve(lab,v,f)))files.push('../'+v+'/'+f);
 }
}
for(const k of files)source[k]=digest(resolve(dir,k));
const extra=['ablation','large','q4','ptq','qat'].filter(k=>has('--'+k));
if(Boolean(extra.length)!==!!ref)throw Error('Use --reference <primary output> with one or more of --ablation --large --q4 --ptq --qat <directory>');
let prior=null;
if(ref){
 if(has('--cache')||has('--writer'))throw Error('Reference replays use the specified additional models only.');
 assert.equal(read(ref('complete.json')).split,split);
 const earlier=read(ref('study.json'));
 assert.equal(earlier.prior,null);
 // Extra decoders and CLI orchestration can be added after the primary run.
 // Lock every common reader, task, scoring and generation dependency.
 const shared=files=>Object.fromEntries(Object.entries(files).filter(([k])=>!['benchmark.mjs','eval/decode_scale.py'].includes(k)));
 assert.deepEqual(shared(source),shared(earlier.source));
 assert.deepEqual(manifest,earlier.manifest);
 prior={study:digest(ref('study.json')),reader:'v65',writer:earlier.models.v65.sha256};
 for(const name of extra)models[name]=packed(resolve(opt('--'+name)));
 router.v65=await import('./chat.mjs');
 if(extra.some(k=>k!=='ablation'))for(const f of ['large.py','scale_decode.py'])source[f]=digest(resolve(dir,f));
}else{
 for(const v of ['v63','v64','v65']){
   models[v]=packed(v==='v65'?resolve(opt('--writer',dir)):resolve(lab,v));
   router[v]=await import('../'+v+'/chat.mjs');
 }
}
const batch=Number(opt('--batch',device==='cpu'?8:48));
locked(to('study.json'),{manifest,source,prior,models,split,device,batch,node:process.version,seed:0});
if(has('--cache')){
 const cache=resolve(opt('--cache'));
 assert.equal(read(resolve(cache,'complete.json')).split,'full');
 // v64's decoder also checks the environment, kernels and code before use.
 for(const file of ['backend.json',...[...new Set(Object.values(models).map(m=>'greedy-'+m.sha256+'.jsonl'))]]){
   const before=resolve(cache,file);
   if(existsSync(before)&&!existsSync(to(file)))copyFileSync(before,to(file));
 }
}
const cfg={to,ref,router,models,full,device,batch};
const engine=ref?secondary(cfg):await decoder(device,out);
cfg.engine=engine;
try{
 const sheets=[],scores={};
 for(const [name,run] of [['legacy',legacy],['routed',c=>legacy(c,true)],['live',live],['fresh',challenge],['reserved',c=>challenge(c,true)]]){
   const {report,sheets:reviews}=await run(cfg);
   scores[name]=Object.fromEntries(Object.entries(report.arms).map(([key,value])=>[key,Object.fromEntries(Object.entries(value.scores).map(([f,t])=>[f,t.pairs?[t.rawAll,t.shownAll,t.pairs]:[t.raw,t.shown,t.n]]))]));
   sheets.push(...reviews);
   console.log(name,JSON.stringify(scores[name][name==='legacy'?'v65':'v65-v65']));
 }
 if(!ref)blind(to,sheets);
 const label=full?'Full controlled benchmark':'Smoke only, no performance claims';
 json(to('complete.json'),{split,label,experimental:true,prior,seconds:(performance.now()-start)/1000,scores,
    tuples:'draft / shown / denominator. Live is per turn, other families per pair.',humanReview:'pending'});
}finally{engine.close()}
