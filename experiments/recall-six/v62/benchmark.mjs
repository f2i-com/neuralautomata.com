// Build all three controls from a clean checkout with only the published weights.
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';

const argv=process.argv.slice(2);
if(argv.includes('--smoke')===argv.includes('--full'))throw Error('Specify exactly one of --smoke or --full');
const option=(key,fallback)=>argv.includes(key)?argv[argv.indexOf(key)+1]:fallback;
const split=argv.includes('--full')?'full':'smoke';
const root=resolve(option('--out','checks/recall-six-two/'+split));
const common=['--'+split,'--device',option('--device','cpu')];
const file=name=>resolve(root,name);
const lab='experiments/recall-six/';
function run(script,...args){
  const r=spawnSync(process.execPath,[lab+script,...args],{stdio:'inherit'});
  if(r.error||r.status!==0)throw r.error||Error(script+' failed');
}
run('v61/eval/run.mjs',...common,'--out',file('v61'),'--baseline',file('original'));
run('v61/eval/candidate.mjs',...common,'--writer',lab+'v62','--out',file('v62'),'--baseline',file('original'));
if(split==='full'){
  run('v62/eval/comparison.mjs',file('original'),file('v61'),file('v62'));
  run('v62/eval/routes.mjs',file('v62'));
  const folder=file('continuity');
  if(!existsSync(file('continuity/freeze.json')))run('v62/eval/continuity.mjs','freeze',folder);
  for(const arm of ['v61','v62'])if(!existsSync(file('continuity/'+arm+'.jsonl')))run('v62/eval/continuity.mjs',arm,folder,'2');
  run('v62/eval/continuity.mjs','report',folder);
}
