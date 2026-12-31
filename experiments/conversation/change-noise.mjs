// Stationary two-source stress test of the player policy alone. The hidden
// outcome is only supplied to adjudicate when recommend asks for a check.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {emptyTrust,recommend,adjudicate} from './trust.mjs';

const sessions=256,length=48,topic='preference';
const chances=[1,.95,.85,.70,.50],policies=['early','balanced'];

// Precompute a common random tape for both policies and all five rates.
// Alternate which name has the preferred role across the replicates.
function stream(run){
  let seed=(7312049+Math.imul(run,0x9e3779b9))>>>0;
  const draw=()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  };
  const sources=['Sam','Zoe'],preferred=sources[run%2];
  const steps=Array.from({length},()=>{
    const order=draw()<.5?sources:[...sources].reverse();
    const words=draw()<.5?['pears','apples']:['apples','pears'];
    const choices=order.map((source,i)=>({source,word:words[i]}));
    return {choices,draw:draw()};
  });
  return {preferred,steps};
}
const plan=Array.from({length:sessions},(_,run)=>stream(run));

function measure(policy,chance){
  const row={policy,preferred_chance:chance,sessions,decisions:length*sessions,
    asked:0,offered:0,wrong:0,alarm_sessions:0,alarms:0,to_weaker:chance===.5?'':0};
  for(const {preferred,steps} of plan){
    const trust=emptyTrust(policy);
    let alarms=0;
    for(const {choices,draw} of steps){
      const decision=recommend(trust,topic,choices);
      const winner=choices.find(c=>(c.source===preferred)===(draw<chance));
      if(decision.reason==='offer'){
        row.offered++;
        row.wrong+=Number(choices[decision.leader].source!==winner.source);
        continue;
      }
      row.asked++;
      const change=adjudicate(trust,topic,choices,winner.word);
      if(change.stage==='switched'){
        assert.equal(change.to,winner.source);
        assert.notEqual(change.from,change.to);
        alarms++;
        if(chance>.5&&change.to!==preferred)row.to_weaker++;
      }
    }
    row.alarm_sessions+=Number(alarms>0);
    row.alarms+=alarms;
  }
  assert.equal(row.decisions,row.asked+row.offered);
  assert(row.wrong<=row.offered&&row.alarm_sessions<=row.alarms);
  if(chance>.5)assert(row.to_weaker<=row.alarms);
  if(chance===1)assert.equal(row.alarms+row.wrong,0);
  return row;
}

const start=performance.now();
const rows=chances.flatMap(chance=>policies.map(policy=>measure(policy,chance)));
const header=Object.keys(rows[0]);
const csv=[header,...rows.map(row=>header.map(k=>row[k]))].map(row=>row.join(',')).join('\n')+'\n';
const path=new URL('change-noise.csv',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(path,csv);
else assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),csv,'Changed stationary noise results');
console.table(rows);
console.log('Elapsed seconds',((performance.now()-start)/1000).toFixed(2));
