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
require('../viewer/commitment/review.js');
const file=__dirname+'/traces.jsonl.gz';
const traces=zlib.gunzipSync(fs.readFileSync(file)).toString().trim().split('\n').map(x=>JSON.parse(x));
assert.equal(traces.length,257);
let delta=0,questions=0;
const batch=[],wanted=[];
function check(a,b,label){
  if(typeof a==='number'&&typeof b==='number'){delta=Math.max(delta,Math.abs(a-b));return;}
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
    assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),label);
    for(const k of Object.keys(a))check(a[k],b[k],label+' '+k);
  }else assert.deepEqual(a,b,label);
}
const reg={Alice:'P0',Dana:'P1',Jin:'P2',Lance:'P3'};
const events=[{seq:1,year:2012,action:['WRITE','S0','P0','city','Perth']}];
for(const r of traces){
  const raw=Final116.decode(r.turns,reg,'S0',2018,events);
  check(raw,r.decision,r.id+' '+r.turns.join(' / '));
  const d=finalReview116(raw,reg);
  assert.deepEqual(d.claims.map(c=>({status:c.status,op:c.candidate,mode:c.mode,seq:c.previous?.seq??null})),r.proposals.final);
  assert.deepEqual(d.turns,r.turns);
  if(r.panel==='reported'||r.panel==='punctuation'||r.panel==='extra'){
    assert.equal(d.claims.length,+r.gold,r.turns.join(' / '));
    if(r.gold){
      assert.equal(d.claims[0].status,'REVIEW');
      const action=Final116.resolve(d)[0];
      assert.equal(action.text.slice(...action.spans.value),'Sydney');
      assert.ok(action.text.startsWith(r.turns.join('\n')));
    }
  }
}
assert.ok(delta<.0001,delta);
console.log(JSON.stringify({reviewReports:traces.length,maxDelta:delta}));
