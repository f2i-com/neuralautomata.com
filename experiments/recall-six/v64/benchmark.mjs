// Generate and score against a frozen protocol. Never overwrite a completed run.
import {resolve} from 'node:path';
import {existsSync,mkdirSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {digest,locked,json} from '../eval/io.mjs';
import {freeze} from './eval/protocol.mjs';
import {decoder,lab,packed} from './eval/engine.mjs';
import {legacy,live,fresh} from './eval/suites.mjs';
import {blind} from './eval/score.mjs';

const args=process.argv.slice(2),has=k=>args.includes(k);
const opt=(k,d)=>has(k)?args[args.indexOf(k)+1]:d;
if(has('--smoke')===has('--full'))throw Error('Specify exactly one of --smoke and --full');
const full=has('--full'),split=full?'full':'smoke';
const out=resolve(opt('--out','checks/64/'+split)),to=k=>resolve(out,k);
if(existsSync(to('complete.json')))throw Error('Choose a new output directory. The study is complete.');
if(existsSync(out)&&readdirSync(out).length&&!has('--resume'))throw Error('Choose a fresh --out or explicitly resume an incomplete study.');
mkdirSync(out,{recursive:true});
const experiment=resolve(lab,'v64');
const t0=performance.now(),device=opt('--device','cpu');
const manifest=freeze(out);
const models={v63:packed(resolve(lab,'v63')),v64:packed(resolve(opt('--writer',experiment)))};
if(full)models.v62=packed(resolve(lab,'v62'));
if(has('--train'))for(const arm of ['new','mixed'])models[arm]=packed(resolve(opt('--train'),arm));
const source={};
for(const name of ['benchmark.mjs','chat.mjs','intent.mjs','events.mjs','memory.mjs','reader.mjs','entities.mjs',
  'parser/runtime.mjs','parser/reader.json','eval/engine.mjs','eval/protocol.mjs','eval/score.mjs','eval/suites.mjs',
  'eval/decode.py','eval/overlap.py','adapt.py','lessons64.py'])source['v64/'+name]=digest(resolve(experiment,name));
for(const name of ['core.mjs','v63/chat.mjs','v63/memory.mjs','v63/eval/protocol.mjs','eval/score.mjs','eval/fixtures.mjs','released.mjs','../recall-chat/tokenizer.json','../recall-chat/native/recall.wasm'])source[name]=digest(resolve(lab,name));
const prime=has('--prime');
if(prime&&existsSync(to('study.json')))throw Error('Cannot prime a started study');
if(!prime)locked(to('study.json'),{manifest,split,models,source,device,node:process.version,seed:0});
const router=prime?{}:{v63:await import('../v63/chat.mjs'),v64:await import('./chat.mjs')};
const engine=await decoder(device,out);
if(prime){
  // Optional speedup, before an app reader is installed. Only the original
  // controlled, deterministic token requests are decoded. No scores are used.
  try{await legacy({engine,models,to,full,prime})}finally{engine.close()}
}else try{
  const cfg={engine,router,models,to,full};
  const fixed=await legacy(cfg);
  const dialogue=await live(cfg);
  const pairs=await fresh(cfg);
  blind(to,[...dialogue.sheets,...pairs.sheets]);
  console.log('6.4 paired Combined',fixed.arms.v64.scores.D.rawAll,'/',fixed.arms.v64.scores.D.pairs);
  console.log('6.4 live',dialogue.report['v64-v64'].scores.novel);
  if(full&&has('--train')){
    const py=spawnSync('python',['-B',resolve(experiment,'eval/overlap.py'),out,resolve(opt('--train'))],{stdio:'inherit'});
    if(py.error||py.status!==0)throw py.error||Error('Data overlap audit failed.');
  }
  const target=fixed.arms.v64.scores.D;
  const app=dialogue.report['v64-v64'].scores;
  const decision=full?{
    raw:target.rawAll>=477,checked:target.shownAll===500,delayed:app.long.shown>=17,
    wording:app.novel.shown>30&&app.novel.wrong<=dialogue.report['v63-v63'].scores.novel.wrong,
    checkedRouted:fixed.arms['route-v64-v64'].scores.D.shownAll===500}:null;
  json(to('complete.json'),{split,seconds:(performance.now()-t0)/1000,decision,model:models.v64.sha256,
    humanRatings:'pending',engineeringGates:'See the separate app, entity and archive tests.',experimental:true});
}finally{engine.close()}
