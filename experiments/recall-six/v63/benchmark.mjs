// Run from the site root. Keep clean inputs for the older comparison harnesses.
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {digest,read} from '../eval/io.mjs';
import assert from 'node:assert/strict';

const args=process.argv.slice(2);
if(args.includes('--smoke')===args.includes('--full'))throw Error('Specify exactly one of --smoke and --full');
const option=(flag,fallback)=>args.includes(flag)?args[args.indexOf(flag)+1]:fallback;
const split=args.includes('--smoke')?'smoke':'full';
const root=resolve(option('--out','checks/recall-six-three/'+split));
const device=option('--device','cpu');
const threads=option('--workers','4');
const path=f=>resolve(root,f);
const lab='experiments/recall-six/';
const before=resolve(option('--original',path('original')));
const prior=resolve(option('--prior',path('v62')));
const both=['--'+split,'--device',device];
function run(executable,...argv){
  const call=spawnSync(executable,argv,{stdio:'inherit'});
  if(call.error||call.status!==0)throw call.error||Error('Failed '+argv.join(' '));
}
const node=(file,...argv)=>run(process.execPath,lab+file,...argv);
const py=(file,...argv)=>run('python','-B',lab+file,...argv);
const chats=(op)=>node('v63/eval/chats.mjs',op,path('chats'),threads);
if(split==='full'&&!existsSync(path('chats/freeze.json')))chats('freeze');
if(args.includes('--original')){
  assert.equal(read(resolve(before,'manifest.json')).hashes.model,digest(lab+'../recall-chat/recall.bin'));
}else{
  node('v61/eval/run.mjs',...both,'--out',path('v61'),'--baseline',before);
}
function matched(arm,out){
  node('v61/eval/candidate.mjs',...both,'--writer',lab+arm,'--out',out,'--baseline',before);
}
if(!args.includes('--prior'))matched('v62',prior);
matched('v63',path('v63'));
node('v63/eval/comparison.mjs',prior,path('v63'));
if(split==='full'){
  node('v63/eval/routes.mjs',path('v63'));
  const pilot='v61/challenge/fresh/';
  for(const arm of ['v62','v63']){
    if(!existsSync(path('chats/'+arm+'.jsonl')))chats(arm);
    const out=path('fresh/'+arm);
    if(!existsSync(resolve(out,'results.json')))py(pilot+'pilot.py','--device',device,'--writer',lab+arm,'--out',out);
    assert.equal(read(resolve(out,'results.json')).model,digest(lab+arm+'/recall.bin'));
  }
  chats('report');
  py(pilot+'compare.py',path('fresh/v62'),path('fresh/v63'));
  py('v63/eval/overlap.py',root);
}else if(device==='cpu'){
  run(process.execPath,path('v63-runtime/'+lab+'v61/eval/parity.mjs'),path('v63'),threads);
}
