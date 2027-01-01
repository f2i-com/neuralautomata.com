/* Replay both independent studies with the exact same JavaScript as the lab. */
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
global.window=global;
for(const name of ['weights','expanded','cells','browser','syntax','reason','learned','policy','heads15','reader15',
                   'heads16','reader16','heads17','reader17','heads18','writer18','heads19','writer19','review/heads','review/detail'])
  require('../viewer/'+name+'.js');
const xdb=require('../viewer/xdb18.js');
const results=__dirname+'/../results/';
const traces=zlib.gunzipSync(fs.readFileSync(results+'traces19.jsonl.gz')).toString().trim().split('\n').map(x=>JSON.parse(x));
const review=JSON.parse(fs.readFileSync(results+'detail19.json','utf8'));
const guarded=[];
let delta=0,spanDelta=0;
function check(x,reg,src,year,earlier,proof) {
  const d=Writer19.decode(x.text,reg,src,year);
  assert.deepEqual(d.oldAction,earlier,x.text);
  for(const k of ['action','approved','candidate','kind','spans','neural','semantic','veto','reason'])
    assert.deepEqual(d[k],x.decision[k],k+' '+x.text);
  for(const k of Object.keys(d.scores))delta=Math.max(delta,Math.abs(d.scores[k]-x.decision.scores[k]));
  const evidence=Detail19.check(d,reg);
  for(const k of ['required','allow','found','span'])assert.deepEqual(evidence[k],proof[k],k+' '+x.text);
  spanDelta=Math.max(spanDelta,Math.abs(proof.score-evidence.score));
  guarded.push({...d,trial:guarded.length,action:evidence.allow?d.action:null,approved:evidence.allow});
}
async function run(){
  traces.forEach((r,i)=>r.records.forEach((x,j)=>check(x,r.reg,r.source,x.year,x.predictions['1.8'],review.replay_evidence[4*i+j])));
  review.cases.forEach(x=>check(x,x.reg,x.source,2024,x.actions['1.8'],x.evidence));
  const stored=await xdb.apply(null,guarded);
  const replay=await xdb.apply(stored.image,[]);
  assert.deepEqual(replay.events.map(e=>[e.trial,e.action]),guarded.filter(x=>x.approved).map(d=>[d.trial,d.action]));
  assert.equal(replay.events.length,review.replay_storage.stored-review.replay_storage.helpers+review.audit_stored);
  assert.ok(Math.max(delta,spanDelta)<.0001);
  console.log(JSON.stringify({tested:guarded.length,stored:stored.events.length,maxScoreDelta:delta,maxEvidenceDelta:spanDelta}));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
