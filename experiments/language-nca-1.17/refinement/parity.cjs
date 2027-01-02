/* Check portable inference and real XDB replay for every second-panel example. */
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
global.window=global;
for(const name of ['weights','expanded','cells','browser','syntax','reason','learned','policy',
 'heads15','reader15','heads16','reader16','heads17','reader17','heads18','writer18','heads19','writer19',
 'review/heads','review/detail','heads110','writer110','heads111','writer111','automatic/heads112','writer112',
 'heads113','writer113','heads114','writer114'])require('../viewer/'+name+'.js');
require('../viewer/safety/review113.js');
require('../viewer/checks/review114.js');
require('../viewer/context/heads115.js');
require('../viewer/context/writer115.js');
require('../viewer/approval/rules.js');
require('../viewer/approval/review.js');
require('../viewer/heads116.js');
require('../viewer/writer116.js');
require('../viewer/decision/weights.js');
require('../viewer/decision/refine.js');
const xdb=require('../viewer/xdb18.js');
const file=__dirname+'/traces.jsonl.gz';
const traces=zlib.gunzipSync(fs.readFileSync(file)).toString().trim().split('\n').map(x=>JSON.parse(x));
assert.equal(traces.length,864);
let delta=0,questions=0;
const batch=[],wanted=[];
function check(a,b,label){
  if(typeof a==='number'&&typeof b==='number'){delta=Math.max(delta,Math.abs(a-b));return;}
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
    assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),label);
    for(const k of Object.keys(a))check(a[k],b[k],label+' '+k);
  }else assert.deepEqual(a,b,label);
}
async function run(){
  const inputs=traces.filter((_,i)=>i%6===0).flatMap(r=>r.events.map(({seq,...fields})=>fields));
  const first=await xdb.apply(null,inputs);
  const old=await xdb.apply(first.image,[]);
  assert.equal(old.events.length,288);
  let blocked=0;
  for(const [i,r] of traces.entries()){
    const n=2*Math.floor(i/6),events=old.events.slice(n,n+2);
    assert.deepEqual(events,r.events);
    const raw=Editor116.decode(r.text,r.reg,r.source,r.year,events);
    check(raw,r.decision,r.id+' '+r.text);
    const d=reviewed116(raw,r.reg);
    if(raw.claims.length!==d.claims.length)blocked++;
    assert.deepEqual(d.claims.map(c=>({status:c.status,op:c.candidate,mode:c.mode,seq:c.previous?.seq??null})),r.proposals.refined);
    questions+=d.claims.filter(c=>c.status==='ASK').length;
    if(d.claims.some(c=>c.status==='ASK'))assert.throws(()=>Editor116.resolve(d,[]));
    for(const [j,reply] of ['no','unsure','yes'].entries()){
      const trial=144+3*i+j;
      const out=Editor116.resolve(d,d.claims.map(c=>c.status==='ASK'?reply:null));
      for(const [k,x] of out.entries()){
        if(d.claims[k].mode==='check')assert.equal(x.action,null);
        if(x.action)batch.push({...x,trial});
      }
      for(const op of r.responses[reply].added)wanted.push([trial,r.year,...op]);
    }
  }
  assert.ok(delta<.0001,delta);
  const result=await xdb.apply(old.image,batch);
  const replay=await xdb.apply(result.image,[]);
  assert.deepEqual(replay.events.slice(0,288),old.events);
  assert.deepEqual(replay.events.slice(288).map(e=>[e.trial,e.year,...e.action]),wanted);
  assert.deepEqual(replay.events.slice(288).map(e=>e.text),batch.map(d=>d.text));
  console.log(JSON.stringify({reports:traces.length,questions,blocked,appended:wanted.length,maxScoreDelta:delta}));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
