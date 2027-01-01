/* Exercise the portable JS decoder on the frozen conversation traces, including XDB. */
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
global.window=global;
for(const name of ['weights','expanded','cells','browser','syntax','reason','learned','policy',
 'heads15','reader15','heads16','reader16','heads17','reader17','heads18','writer18','heads19','writer19',
 'review/heads','review/detail','heads110','writer110','heads111','writer111'])require('../viewer/'+name+'.js');
const xdb=require('../viewer/xdb18.js');
const file=__dirname+'/../results/traces111.jsonl.gz';
const traces=zlib.gunzipSync(fs.readFileSync(file)).toString().trim().split('\n').map(x=>JSON.parse(x));
let delta=0,questions=0;
const batch=[],wanted=[];
async function run(){
  for(const [i,r] of traces.entries()){
    const d=Writer111.decode(r.turns,r.followup,r.reg,r.source,r.year);
    for(const k of ['text','turns','source','year','followup','reason'])assert.deepEqual(d[k],r.decision[k]);
    assert.equal(d.claims.length,r.decision.claims.length);
    for(const [j,c] of d.claims.entries()){
      const y=r.decision.claims[j];
      for(const k of ['index','turn','initial','raw','status','candidate','spans','claim','cue','reference','reason','question'])
        assert.deepEqual(c[k],y[k],r.id+' '+k+' '+r.followup);
      for(const k of Object.keys(c.scores))delta=Math.max(delta,Math.abs(c.scores[k]-y.scores[k]));
      if(c.status==='ASK')questions++;
    }
    if(d.claims.some(c=>c.status==='ASK'))assert.throws(()=>Writer111.resolve(d,[]));
    for(const [j,reply] of ['no','unsure','yes'].entries()){
      const trial=3*i+j;
      const out=Writer111.resolve(d,d.claims.map(c=>c.status==='ASK'?reply:null));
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
