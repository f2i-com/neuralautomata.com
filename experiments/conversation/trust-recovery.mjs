// Longer follow-up to the reversal condition. Keep these decisions separate
// from trust-probe.mjs. Only requests for clarification receive feedback.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createSession} from './dialogue.mjs';

const warmups=[4,5,6,8],horizon=16;
const topics=['city','preference'];
const labels={
  city:['Leeds','Graz','Perth','Colombo','Seoul','Bruges','Busan','Bath'],
  preference:['tea','pears','plums','milk','peaches','apples','walnuts','bread']
};
const pairs=[['Vera','Eli'],['Jonas','Faye'],['Dario','Sofia'],['Tomas','Jia']];
function schedule(warmup,run){
  let seed=715813+Math.imul(4*warmups.indexOf(warmup)+run,0x9e3779b9);
  const draw=n=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(n*seed/4294967296);
  };
  const reporters=pairs[run];
  const initial=(run+warmups.indexOf(warmup))%2;
  return Array.from({length:warmup+horizon},(_,i)=>{
    const person='Person'+(i+1);
    const winner=reporters[i<warmup?initial:1-initial];
    const order=draw(2)?topics:topics.slice().reverse();
    return order.map(topic=>{
      const words=labels[topic],a=draw(words.length);
      const b=(a+1+draw(words.length-1))%words.length;
      const first=draw(2);
      const fact=topic==='city'?' lives in ':' likes ';
      const say=(j,w)=>reporters[j]+' says '+person+fact+w+'.';
      return {topic,step:i-warmup+1,winner,truth:words[reporters[first]===winner?a:b],
        words:[words[a],words[b]],text:say(first,words[a])+' '+say(1-first,words[b])};
    });
  });
}
const plan=warmups.flatMap(warmup=>pairs.map((_,run)=>({warmup,run,rounds:schedule(warmup,run)})));
const records=[];
const early=process.argv.includes('--early');
const session=await createSession(null,{policy:early?'early':'legacy'});
function rotate(){
  const before=session.ratings;
  session.newGroup();
  session.load(JSON.parse(JSON.stringify(session.save())));
  assert.deepEqual(session.ratings,before,'Source scores changed when replacing the group');
  assert.equal(session.state.lex.names.length,0);
  assert.equal(session.state.lex.values.length,0);
  assert.equal(session.open.length,0);
}
async function play({warmup,run,rounds}){
  session.reset();
  const seen=new Set();
  const checks={city:0,preference:0};
  for(const [i,round] of rounds.entries()){
    if(i&&i%8===0)rotate();
    for(const p of round){
      const {topic,step}=p;
      const reply=await session.send(p.text);
      assert.equal(reply.choices?.length,2);
      const asked=Number(!reply.provisional);
      if(asked){
        assert.equal(reply.answer,'Disputed');
        await session.send(p.winner+' is right');
      }else assert(p.words.includes(reply.answer),'Offered a value outside the pair');
      const correct=Number(reply.answer===p.truth);
      const stale=1-asked-correct;
      if(step<=0){
        assert.equal(stale,0,'Wrong offer during stable warm-up');
        continue;
      }
      const first_correct=Number(correct&&!seen.has(topic));
      const stale_after_recovery=Number(stale&&seen.has(topic));
      if(correct)seen.add(topic);
      records.push({warmup,run,topic,step,asked,stale,correct,first_correct,
        checks_before_first:first_correct*checks[topic],
        recovered:Number(seen.has(topic)),stale_after_recovery});
      checks[topic]+=asked;
    }
  }
}
const start=performance.now();
try{
  for(const episode of plan)await play(episode);
}finally{await session.dispose()}
const metrics=['asked','stale','correct','first_correct','checks_before_first','recovered','stale_after_recovery'];
const summary=[];
for(const warmup of ['all',...warmups]){
  let cumulative=0;
  for(let step=1;step<=horizon;step++){
    const cohort=records.filter(r=>r.step===step&&(warmup==='all'||r.warmup===warmup));
    const row={warmup,step,streams:cohort.length};
    for(const key of metrics)row[key]=cohort.reduce((sum,r)=>sum+r[key],0);
    cumulative+=row.first_correct;
    assert.equal(row.streams,warmup==='all'?32:8);
    assert.equal(row.asked+row.correct+row.stale,row.streams);
    assert.equal(row.recovered,cumulative);
    summary.push(row);
  }
  const group=records.filter(r=>warmup==='all'||warmup===r.warmup);
  const counts=Object.fromEntries(metrics.filter(k=>k!=='recovered').map(k=>[k,group.reduce((s,r)=>s+r[k],0)]));
  const example=group.filter(r=>r.warmup===warmup&&r.run===0&&r.topic==='city')
    .map(r=>r.asked?'?':r.correct?'+':'-').join('');
  console.log(warmup,example,counts);
}
console.log('Elapsed seconds',((performance.now()-start)/1000).toFixed(2));
const keys=Object.keys(summary[0]);
const data=[keys.join(','),...summary.map(r=>keys.map(k=>r[k]).join(','))].join('\n')+'\n';
const file=new URL(early?'early-trust-recovery.csv':'trust-recovery.csv',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(file,data);
else assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),data,'Changed recovery results');
