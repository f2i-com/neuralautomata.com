/* Independent JavaScript inference including reply handling and SoftN readback. */
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
global.window=global;
for(const name of ['weights','expanded','cells','browser','syntax','reason','learned','policy',
 'heads15','reader15','heads16','reader16','heads17','reader17','heads18','writer18','heads19','writer19',
 'review/heads','review/detail','heads110','writer110'])require('../viewer/'+name+'.js');
const xdb=require('../viewer/xdb18.js');
const file=__dirname+'/../results/traces110.jsonl.gz';
const traces=zlib.gunzipSync(fs.readFileSync(file)).toString().trim().split('\n').map(x=>JSON.parse(x));
let delta=0,questions=0;
const batch=[],wanted=[];
async function run(){
  for(const [i,r] of traces.entries()){
    const d=Writer110.decode(r.text,r.reg,r.source,r.year);
    assert.deepEqual(d.oldAction,r.oldAction,r.text);
    assert.equal(d.reason,r.decision.reason);
    assert.equal(d.claims.length,r.decision.claims.length);
    for(const [j,c] of d.claims.entries()){
      const y=r.decision.claims[j];
      for(const k of ['index','raw','status','candidate','spans','claim','cue','cue_tokens','claim_tokens','reason','question'])
        assert.deepEqual(c[k],y[k],r.id+' '+k+' '+r.text);
      for(const k of Object.keys(c.scores))delta=Math.max(delta,Math.abs(c.scores[k]-y.scores[k]));
      if(c.status==='ASK')questions++;
    }
    if(d.claims.some(c=>c.status==='ASK'))assert.throws(()=>Writer110.resolve(d,[]));
    for(const [j,reply] of ['no','unsure','yes'].entries()){
      const trial=3*i+j;
      const out=Writer110.resolve(d,d.claims.map(c=>c.status==='ASK'?reply:null));
      for(const x of out)batch.push({...x,trial});
      for(const event of r.responses[reply].events)wanted.push([trial,...event]);
    }
  }
  assert.ok(delta<.0001,delta);
  const original=await xdb.apply(null,batch);
  const replay=await xdb.apply(original.image,[]);
  assert.deepEqual(replay.events.map(e=>[e.trial,e.year,...e.action]),wanted);
  assert.deepEqual(replay.events.map(e=>e.text),batch.filter(d=>d.approved).map(e=>e.text));
  console.log(JSON.stringify({reports:traces.length,questions,stored:wanted.length,maxScoreDelta:delta}));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
