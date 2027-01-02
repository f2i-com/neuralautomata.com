/* Check portable inference and real XDB replay for every independent example. */
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
global.window=global;
for(const name of ['weights','expanded','cells','browser','syntax','reason','learned','policy',
 'heads15','reader15','heads16','reader16','heads17','reader17','heads18','writer18','heads19','writer19',
 'review/heads','review/detail','heads110','writer110','heads111','writer111','automatic/heads112','writer112',
 'heads113','writer113'])require('../viewer/'+name+'.js');
require('../viewer/safety/review113.js');
const xdb=require('../viewer/xdb18.js');
const file=__dirname+'/../results/traces113.jsonl.gz';
const traces=zlib.gunzipSync(fs.readFileSync(file)).toString().trim().split('\n').map(x=>JSON.parse(x));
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
  const inputs=traces.filter((_,i)=>i%5===0).flatMap(r=>r.events.map(({seq,...fields})=>fields));
  const first=await xdb.apply(null,inputs);
  const old=await xdb.apply(first.image,[]);
  assert.equal(old.events.length,384);
  for(const [i,r] of traces.entries()){
    const n=2*Math.floor(i/5),events=old.events.slice(n,n+2);
    assert.deepEqual(events,r.events);
    const d=Writer113.decode([r.text],r.reg,r.source,r.year,events);
    check(d,r.decision,r.id+' '+r.text);
    assert.deepEqual(checked113(d,r.reg),d);
    questions+=d.claims.filter(c=>c.status==='ASK').length;
    if(d.claims.some(c=>c.status==='ASK'))assert.throws(()=>Writer113.resolve(d,[]));
    for(const [j,reply] of ['no','unsure','yes'].entries()){
      const trial=192+3*i+j;
      const out=Writer113.resolve(d,d.claims.map(c=>c.status==='ASK'?reply:null));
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
  assert.deepEqual(replay.events.slice(0,384),old.events);
  assert.deepEqual(replay.events.slice(384).map(e=>[e.trial,e.year,...e.action]),wanted);
  assert.deepEqual(replay.events.slice(384).map(e=>e.text),batch.map(d=>d.text));
  console.log(JSON.stringify({reports:traces.length,questions,appended:wanted.length,maxScoreDelta:delta}));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
