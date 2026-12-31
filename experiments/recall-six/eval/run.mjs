import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {cli,lines} from './io.mjs';
import {fixtures} from './fixtures.mjs';
import {freeze,schedule,runPhase,conversations} from './runner.mjs';
import {report} from './report.mjs';

const config=cli();
const {manifest:split,cases,labels,probes}=fixtures(config);
const manifest=freeze(config,split);
const labelMap=new Map(labels.map(l=>[l.id,l]));
const phases=schedule(cases,split,probes);
const outputs={};
const onlyReport=config.args.includes('--report');
for(const [phase,plan] of Object.entries(phases)){
  const file=phase==='stress'?'stress-results':phase;
  const path=resolve(config.out,file+'.jsonl');
  outputs[phase]=onlyReport?(existsSync(path)?lines(path):[]):await runPhase(config,file,plan,labelMap,manifest);
}
if(config.split==='full'){
  const path=resolve(config.out,'open.jsonl');
  outputs.open=onlyReport?(existsSync(path)?lines(path):[]):await conversations(config,manifest);
}
const result=report(config,outputs,phases,labelMap);
console.log('Results',config.out,JSON.stringify({completed:result.completed,scheduled:result.scheduled,
  isolation:result.isolation.errors,stale:result.stale.length,primary:result.primary,decision:result.conclusion}));
if(result.isolation.errors||result.stale.length||!result.limits.ok||result.completed!==result.scheduled)process.exitCode=1;
