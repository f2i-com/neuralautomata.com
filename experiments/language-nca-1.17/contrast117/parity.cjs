/* Check portable inference and real XDB replay for every independent example. */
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
require('../viewer/stance/weights.js');
require('../viewer/stance/decision.js');
const traces=require('./traces.json');
const events=[{seq:1,year:2012,action:['WRITE','S0','P0','city','Perth']}];
const reg={Alice:'P0',Lance:'P1',Dana:'P2',Jin:'P3'};
const input='A friend suggested changing Perth to Sydney.';
let delta=0;
for(const r of traces){
  const raw=Writer117.decode([input,r.text],reg,'S0',2018,events);
  const d=reviewed117(raw,reg);
  const h=Writer117.classify(r.text);
  for(const k of ['intent','object'])assert.equal(h[k],r.head[k]);
  for(const k of ['score','intentScore'])delta=Math.max(delta,Math.abs(h[k]-r.head[k]));
  assert.equal(raw.routes[1].withdrawal?.effect,r.withdrawal?.effect);
  const c=d.claims[0];
  const result=!c?null:d.claims.length===1&&c.mode==='correction'&&c.previous.seq===1&&c.candidate.join('/')==='WRITE/S0/P0/city/Sydney'?c.status:'other';
  assert.equal(result,r.pred['1.17'],r.id+' '+r.variant);
}
assert.equal(traces.length,192);
assert.ok(delta<.0001);
console.log(JSON.stringify({extra:traces.length,maxDelta:delta}));
