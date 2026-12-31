// Run in this directory or from the kit root with Node. No --write means
// compare the two deterministic files. Wall-clock timings vary by machine.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {create} from './dreaming.mjs';

const groups=new Map(),trials=[],times=[];
const budgets=[0,4,16,64];
const conditions=[[0,'scatter','after'],[50,'scatter','before'],[50,'scatter','after'],
  [50,'banks','before'],[50,'banks','after']];
const lab=await create();
try{
  for(const [percent,pattern,when] of conditions){
    for(let seed=1;seed<=32;seed++){
      await lab.reset({seed,percent,pattern,when});
      const source=lab.source();
      for(let step=0;step<=64;step++){
        if(step)await lab.step();
        if(!budgets.includes(step))continue;
        const {rows,pool}=await lab.view();
        assert.deepEqual(lab.source(),source);
        assert.equal(new Set(rows.slice(2).map(r=>r.tokens)).size,1);
        for(const r of rows){
          const key={percent,pattern,when,step,id:r.id};
          const totals={questions:4,eligible:pool,writes:r.writes,correct:r.correct,
            edited:r.edited,untouched:r.untouched,unavailable:r.unavailable,
            intrusions:r.intrusions,stale:r.stale,high_errors:r.highErrors,tokens:r.tokens,copies:r.copies};
          const name=JSON.stringify(key);
          if(!groups.has(name))groups.set(name,{key,counts:{},ms:[],bytes:r.bytes});
          const group=groups.get(name);
          group.ms.push(r.ms);
          for(const [k,v] of Object.entries(totals))group.counts[k]=(group.counts[k]??0)+v;
          assert.equal(r.correct,r.edited+r.untouched);
          assert.ok(r.correct+r.unavailable+r.intrusions+r.stale<=4);
          trials.push({...key,seed,...totals,state_bytes:r.bytes,
            ...Object.fromEntries(r.answers.map((word,i)=>['read_'+i,word]))});
        }
      }
    }
    console.log(percent,pattern,when,'32 masks complete.');
  }
}finally{await lab.dispose()}

const results=[];
for(const {key,counts,ms,bytes} of groups.values()){
  assert.equal(ms.length,32);
  results.push({...key,n:ms.length,...counts,state_bytes:bytes});
  ms.sort((a,b)=>a-b);
  times.push({...key,n:ms.length,median_replay_ms:((ms[15]+ms[16])/2).toFixed(5)});
}
function csv(filename,records){
  const keys=Object.keys(records[0]);
  const text=[keys.join(','),...records.map(row=>keys.map(k=>row[k]).join(','))].join('\n')+'\n';
  const url=new URL(filename,import.meta.url);
  if(process.argv.includes('--write'))writeFileSync(url,text);
  else if(records!==times)assert.ok(text===readFileSync(url,'utf8').replaceAll('\r\n','\n'),filename+' differs');
}
csv('dreaming.csv',results);
csv('dreaming-trials.csv',trials);
csv('dreaming-times.csv',times);
console.log('Dreaming',results.length,'groups with',trials.length,'fork readings.');
