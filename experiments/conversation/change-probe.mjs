// Matched streams for comparing source-change rules. Prepare the full
// schedule before creating a player. Only requested replies can teach it.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createSession} from './dialogue.mjs';

const policies=['legacy','frequent','balanced','early'];
const scenarios=['steady','noisy','lapse','abrupt','drift','repeated'];
const warmups=[4,5,6,8],runs=12,after=14;
const reporters=['Vera','Marta','Zoe','Ravi','Jia','Eli','Tomas','Sofia'];
const labels={
  city:['Graz','Perth','Colombo','Leeds','Busan','Seoul','Bath','Bruges'],
  preference:['plums','hazelnuts','cherries','pears','bread','apples','peaches','dates'],
  pet:['Rocket','Momo','Lulu','Pip','Tofu','Parsnip','Sorrel','Maple'],
  job:['baker','pilot','designer','painter','florist','teacher','farmer','coach']
};
const phrase={city:' lives in ',preference:' likes ',pet:' has a dog named ',job:' works as a '};
function generator(seed){
  let state=seed;
  const draw=()=>{
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296;
  };
  function shuffle(values){
    const out=values.slice();
    for(let i=out.length-1;i>0;i--){
      const j=Math.floor(draw()*(i+1));
      [out[i],out[j]]=[out[j],out[i]];
    }
    return out;
  }
  return {draw,shuffle};
}
function stream(scenario,run){
  const seed=(6328067+Math.imul(scenarios.indexOf(scenario)*runs+run,0x9e3779b9))>>>0;
  const {draw,shuffle}=generator(seed);
  const [initial,rival]=shuffle(reporters);
  const warmup=warmups[run%4];
  const topic=Object.keys(labels)[(run+Math.floor(run/4))%4];
  return Array.from({length:warmup+after},(_,i)=>{
    const step=i+1,post=step-warmup;
    // Phase boundaries are retained by the evaluator only. The player
    // receives the same kind of disagreement before and after a switch.
    let segment=0,window_step=0,winner=initial;
    if((scenario==='abrupt'||scenario==='repeated')&&post>0){
      const back=scenario==='repeated'&&post>7;
      segment=back?2:1;
      window_step=back?post-7:post;
      winner=back?initial:rival;
    }
    if(scenario==='lapse'&&post===1)winner=rival;
    if(scenario==='noisy'&&draw()>=0.85)winner=rival;
    if(scenario==='drift'&&post>0&&draw()<post/after)winner=rival;
    const [first,second]=shuffle([initial,rival]);
    const [first_value,second_value]=shuffle(labels[topic]);
    return {scenario,run,seed,warmup,step,segment,window_step,topic,person:'Visitor'+step,
      first,first_value,second,second_value,initial,winner,truth:winner===first?first_value:second_value};
  });
}
const plan=scenarios.flatMap(s=>Array.from({length:runs},(_,i)=>stream(s,i)));
function report(p){
  const stem=' says '+p.person+phrase[p.topic];
  return p.first+stem+p.first_value+'. '+p.second+stem+p.second_value+'.';
}
const trials=[];
async function play(session,policy,stream){
  session.reset();
  let recovered=false,detected=false,checks=0;
  for(const p of stream){
    if(p.step>1&&(p.step-1)%8===0)session.newGroup();
    const switching=p.window_step===1;
    if(switching){recovered=false;detected=false;checks=0}
    const result=await session.send(report(p));
    assert.equal(result.choices?.length,2,'Missing candidates at '+p.seed+'/'+p.step);
    const asked=Number(!result.provisional),offered=1-asked;
    let alarm=0;
    if(asked){
      assert.equal(result.answer,'Disputed');
      const reply=await session.send(p.winner+' is right');
      alarm=Number(reply.change?.stage==='switched');
    }else assert([p.first_value,p.second_value].includes(result.answer),'Unexpected offer');
    const post=Number(p.step>p.warmup),correct=Number(offered&&result.answer===p.truth);
    const wrong=offered-correct;
    // Only deterministic switch windows have an unambiguous new leader.
    // Recovery is the first correct offer, independent of any alarm.
    const recovery=Number(p.segment&&!recovered&&correct);
    const detection=Number(p.segment&&!detected&&alarm);
    const driftAlarm=Number(p.scenario==='drift'&&post&&alarm);
    trials.push({policy,...p,answer:result.answer,asked,offered,correct,wrong,post_decisions:post,
      post_asked:post*asked,post_wrong:post*wrong,switches:Number(switching),recovered:recovery,
      wait_steps:recovery*p.window_step,checks:recovery*checks,alarms:alarm,detected:detection,
      false_alarms:alarm-detection-driftAlarm,drift_alarms:driftAlarm});
    if(recovery)recovered=true;
    if(detection)detected=true;
    checks+=asked;
  }
}
const start=performance.now();
for(const policy of policies){
  const session=await createSession(null,{policy});
  try{
    for(const stream of plan)await play(session,policy,stream);
  }finally{await session.dispose()}
}
const fields=['asked','offered','correct','wrong','post_decisions','post_asked','post_wrong',
  'switches','recovered','wait_steps','checks','alarms','detected','false_alarms','drift_alarms'];
function pool(policy,scenario){
  const cases=trials.filter(t=>t.policy===policy&&(scenario==='all'||t.scenario===scenario));
  const sessions=new Set(cases.map(t=>t.seed)).size;
  const r={policy,scenario,sessions,decisions:cases.length};
  for(const k of fields)r[k]=cases.reduce((sum,t)=>sum+t[k],0);
  assert.equal(sessions,(scenario==='all'?scenarios.length:1)*runs);
  assert.equal(r.post_decisions,sessions*after);
  assert.equal(r.decisions,r.asked+r.offered);
  assert.equal(r.offered,r.correct+r.wrong);
  assert.equal(r.alarms,r.detected+r.false_alarms+r.drift_alarms);
  assert.equal(r.switches,({all:3,abrupt:1,repeated:2}[scenario]||0)*runs);
  assert(r.recovered<=r.switches&&r.detected<=r.switches);
  return r;
}
const summary=policies.flatMap(p=>['all',...scenarios].map(s=>pool(p,s)));
assert.equal(trials.length,5688);
// Recount from raw replies, without using the online recovery flags, the
// stored target word or segment numbers. In the switch windows the new
// leader is known from the schedule irrespective of who spoke first.
for(const total of summary.filter(r=>r.scenario==='all')){
  const rows=trials.filter(t=>t.policy===total.policy);
  const named=t=>t.answer===t.first_value?t.first:t.answer===t.second_value?t.second:null;
  assert.equal(total.asked,rows.filter(t=>t.answer==='Disputed').length);
  assert.equal(total.correct,rows.filter(t=>named(t)===t.winner).length);
  let hits=0,checks=0,wait=0;
  for(const stream of plan){
    const {scenario,seed,warmup,initial,first,second}=stream[0];
    if(!['abrupt','repeated'].includes(scenario))continue;
    const tail=rows.filter(t=>t.seed===seed).slice(warmup);
    const windows=scenario==='abrupt'?[tail]:[tail.slice(0,7),tail.slice(7)];
    for(const [i,window] of windows.entries()){
      const leader=i?initial:first===initial?second:first;
      const index=window.findIndex(t=>named(t)===leader);
      if(index<0)continue;
      hits++;wait+=index+1;checks+=window.slice(0,index).filter(t=>!named(t)).length;
    }
  }
  assert.deepEqual([hits,wait,checks],[total.recovered,total.wait_steps,total.checks]);
}
console.table(summary.filter(s=>s.scenario==='all'));
console.log('Elapsed seconds',((performance.now()-start)/1000).toFixed(2));
function csv(name,rows){
  const keys=Object.keys(rows[0]);
  const data=[keys.join(','),...rows.map(r=>keys.map(k=>{
    const value=String(r[k]);
    assert(!/[",\r\n]/.test(value));
    return value;
  }).join(','))].join('\n')+'\n';
  const path=new URL(name,import.meta.url);
  if(process.argv.includes('--write'))writeFileSync(path,data);
  else assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),data,'Changed '+name);
}
csv('change.csv',summary);
csv('change-trials.csv',trials);
