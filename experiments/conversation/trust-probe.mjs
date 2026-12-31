// Replay disagreement policies against pre-generated streams of labelled
// reports. The dialogue receives ground truth only if it asks for help.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createSession} from './dialogue.mjs';

const regimes=['stable','noisy','coinflip','reversal','topic','both_wrong'];
const runs=16;
const names=['Ana','Gino','Jasper','Asha','Linh','Elio','Kira','Marta'];
const reporters=['Vera','Eli','Jonas','Faye','Dario','Sofia','Tomas','Jia'];
const fields={
  city:['Graz','La Paz','Colombo','Leeds','Bruges','Perth','Seoul','Fremantle'],
  job:['teacher','florist','farmer','baker','coach','pilot','carpenter','chef'],
  preference:['peaches','pears','milk','apples','plums','walnuts','tea','bread'],
  pet:['Momo','Maple','Nimbus','Pip','Parsnip','Biscuit','Sorrel','Rocket']
};
const topics=Object.keys(fields);
function fact({topic,person:n},w){
  return {city:n+' lives in '+w+'.',job:n+' works as a '+w+'.',
    preference:n+' likes '+w+'.',pet:n+' has a dog named '+w+'.'}[topic];
}
function ask({topic,person:n}){
  return {city:'Where does '+n+' live?',job:'What is '+n+'’s job?',
    preference:'What does '+n+' like?',pet:'What is '+n+'’s pet called?'}[topic];
}
function generator(seed){
  let state=seed>>>0;
  function draw(){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  }
  function shuffle(values){
    const out=values.slice();
    for(let j=out.length-1;j>0;j--){
      const k=Math.floor(draw()*(j+1));
      [out[j],out[k]]=[out[k],out[j]];
    }
    return out;
  }
  return {draw,shuffle};
}
function schedule(regime,run,expert){
  const seed=(971043+Math.imul(regimes.indexOf(regime)*runs+run,0x9e3779b9))>>>0;
  const {draw,shuffle}=generator(seed);
  const sources=shuffle(reporters).slice(0,2);
  const swap=shuffle(topics).slice(0,2);
  const assignments=topics.map(topic=>shuffle(names).map(person=>({topic,person})));
  const stream=[];
  for(let half=0;half<2;half++){
    const pairs=shuffle(assignments.flatMap(a=>a.slice(4*half,4*half+4)));
    const omissions=shuffle(pairs).slice(0,4);
    for(const p of pairs){
      const [a,b,third]=shuffle(fields[p.topic]);
      const [first,second]=shuffle(sources);
      let winner=sources[expert];
      if(regime==='noisy'&&draw()>=0.85)winner=sources[1-expert];
      if(regime==='coinflip')winner=sources[Number(draw()<0.5)];
      if(regime==='reversal'&&half===1)winner=sources[1-expert];
      if(regime==='topic'&&swap.includes(p.topic))winner=sources[1-expert];
      if(regime==='both_wrong'&&omissions.includes(p))winner='';
      const truth=winner===first?a:winner===second?b:third;
      stream.push({regime,run,seed,phase:half?'late':'early',step:stream.length+1,...p,
        first,first_value:a,second,second_value:b,fixed:sources[0],winner,truth});
    }
  }
  assert.equal(new Set(stream.map(p=>p.person+' '+p.topic)).size,32);
  return stream;
}
// The fixed-source control gets one randomly selected identity, held for
// the session. In each regime exactly half of runs assign it the initial
// reliable role. The assignment is shuffled before play, independently
// of report order. Coinflip ignores both roles.
const plan=regimes.flatMap((regime,i)=>{
  const roles=generator(51961+i).shuffle(Array.from({length:runs},(_,j)=>j%2));
  return roles.map((expert,j)=>schedule(regime,j,expert));
});
function report(p){
  return p.first+' says '+fact(p,p.first_value)+' '+p.second+' says '+fact(p,p.second_value);
}
async function decide(session,p){
  const reply=await session.send(report(p));
  assert.equal(reply.choices?.length,2,'Missing alternatives at '+p.seed+'/'+p.step);
  if(!reply.provisional)assert.equal(reply.answer,'Disputed');
  return {mode:reply.provisional?'offer':'ask',answer:reply.answer,
    choices:reply.choices.map(c=>[c.source,c.word])};
}
const trials=[];
const early=process.argv.includes('--early'),policy=early?'early':'legacy';
const session=await createSession(null,{policy});
const reloaded=await createSession(null,{policy});
async function play(stream){
  session.reset();
  let live=session;
  for(const p of stream){
    let reference;
    if(p.step===17){
      // Compare the first decision on the same input with and without a
      // JSON reload. The uninterrupted branch receives no oracle reply.
      reloaded.load(JSON.parse(JSON.stringify(session.save())));
      reference=await decide(session,p);
      live=reloaded;
    }
    const result=await decide(live,p);
    const asked=Number(result.mode==='ask'),offered=1-asked;
    const correct=Number(offered&&result.answer===p.truth);
    let after='';
    if(asked){
      await live.send(p.winner?p.winner+' is right':'Actually, '+fact(p,p.truth));
      after=(await live.send(ask(p))).answer;
    }
    trials.push({...p,answer:result.answer,after,asked,offered,correct,errors:offered-correct,
      feedback_correct:Number(asked&&after===p.truth),
      arrival_correct:Number(p.second_value===p.truth),fixed_correct:Number(p.winner===p.fixed),
      neither:Number(!p.winner),reload_checks:Number(!!reference),
      reload_matches:Number(!!reference&&JSON.stringify(result)===JSON.stringify(reference))});
  }
}
const start=performance.now();
try{
  for(const stream of plan){
    try{await play(stream)}
    catch(error){console.error('Failed seed',stream[0].seed);throw error}
  }
}finally{await session.dispose();await reloaded.dispose()}
const columns=['asked','offered','correct','errors','feedback_correct','arrival_correct',
  'fixed_correct','neither','reload_checks','reload_matches'];
function pool(regime='all',phase='all'){
  const group=trials.filter(t=>(regime==='all'||t.regime===regime)&&(phase==='all'||t.phase===phase));
  const sessions=new Set(group.map(t=>t.seed)).size;
  const row={regime,phase,sessions,disputes:group.length};
  for(const k of columns)row[k]=group.reduce((s,t)=>s+t[k],0);
  assert.equal(sessions,regime==='all'?runs*regimes.length:runs);
  assert.equal(row.disputes,sessions*(phase==='all'?32:16));
  assert.equal(row.asked+row.offered,row.disputes);
  assert.equal(row.correct+row.errors,row.offered);
  assert.equal(row.reload_checks,phase==='early'?0:sessions);
  return row;
}
const summary=[pool(),...regimes.flatMap(r=>['all','early','late'].map(p=>pool(r,p)))];
console.table(summary);
console.log('Elapsed seconds',((performance.now()-start)/1000).toFixed(2));
function check(filename,rows){
  const header=Object.keys(rows[0]);
  const text=[header.join(','),...rows.map(r=>header.map(k=>{
    const value=String(r[k]);
    assert(!/[\r\n",]/.test(value));return value;
  }).join(','))].join('\n')+'\n';
  const url=new URL(early?'early-'+filename:filename,import.meta.url);
  if(process.argv.includes('--write'))writeFileSync(url,text);
  else assert.equal(readFileSync(url,'utf8').replaceAll('\r\n','\n'),text,'Changed '+filename);
}
check('trust.csv',summary);
check('trust-trials.csv',trials);
