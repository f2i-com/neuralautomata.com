'use strict';
// Offline analysis uses only this directory, even if the checkpoint is unavailable.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const {cases,N,SEED} = require('./cases.cjs');
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8');
const sha = data => createHash('sha256').update(data).digest('hex');
const ticks = [0,1,2,4,8];
const modes = ['graph','plain',...['grid','hybrid','self_grid','self_hybrid']
  .flatMap(m=>ticks.filter(t=>t||!m.startsWith('self_')).map(t=>m+t))];

function auditVariation(example,base) {
  const {plan,facts,expected,kind,step} = example;
  const n = plan.relations.length;
  assert.deepEqual(plan,base.plan);
  assert.equal(facts.length,kind==='mask'?31:32);
  assert.equal(new Set(facts.map(f=>f.id)).size,facts.length);
  assert.equal(new Set(facts.map(f=>f.subjectName+'/'+f.relation)).size,facts.length);
  const sorted = arr => arr.slice().sort((a,b)=>a.id-b.id);
  const changed = facts.filter((f,i)=>JSON.stringify(f)!==JSON.stringify(base.facts[i]));
  if (kind==='mask') {
    assert(step>=1 && step<=n);
    assert.deepEqual(facts,base.facts.filter(f=>f.id!==base.expected.ids[step-1]));
    assert.deepEqual(expected,{answer:null,ids:[]});
  } else {
    assert.equal(expected.ids.length,n);
    if (kind==='shuffle') {
      assert.deepEqual(sorted(facts),sorted(base.facts));
      assert(changed.length);
    } else if (kind==='distractor') {
      assert.equal(changed.length,1);
      const f=changed[0];
      assert(!expected.ids.includes(f.id));
      assert.deepEqual(f,{...base.facts.find(x=>x.id===f.id),value:f.value});
    } else if (kind==='swap') {
      assert.equal(changed.length,2);
      assert(step>=1 && step<=n);
      assert.notEqual(expected.answer,base.expected.answer);
      assert.deepEqual(expected.ids.slice(0,step-1),base.expected.ids.slice(0,step-1));
      assert.notEqual(expected.ids[step-1],base.expected.ids[step-1]);
      for (const f of changed) {
        const original = base.facts.find(x=>x.id===f.id);
        const other = changed.find(x=>x.id!==f.id);
        assert.equal(original.subjectName,other.subjectName);
        assert.deepEqual(f,{...original,subjectName:f.subjectName});
      }
    }
    if (kind!=='swap') assert.deepEqual(expected,base.expected);
  }
}

// Each logged nonempty proof is also the representation of its answer. Decode
// the final value from that exact sequence and verify every intervening edge.
function decode(example,ids) {
  const {plan,facts} = example;
  assert(Array.isArray(ids));
  if (!ids.length) return null;
  assert.equal(ids.length,plan.relations.length);
  let subject = plan.subject;
  for (const [i,id] of ids.entries()) {
    const f = facts.find(x=>x.id===id);
    assert(f && f.status==='asserted');
    assert.equal(f.subjectName,subject);
    assert.equal(f.relation,plan.relations[i]);
    subject = f.value;
  }
  return subject;
}

const raw = read('trials.jsonl');
const trials = raw.trimEnd().split('\n').map(JSON.parse);
const generated = [...cases()];
assert.equal(trials.length,generated.length);
let base;
const evaluated = trials.map(({group,kind,step,reads},i)=>{
  const x = generated[i];
  if (kind==='base') base=x;
  assert.deepEqual([group,kind,step],[x.group,x.kind,x.step]);
  auditVariation(x,base);
  assert.equal(decode(x,x.expected.ids),x.expected.answer);
  assert.deepEqual(Object.keys(reads).sort(),[...modes].sort());
  const ok = {};
  for (const m of modes) {
    const ids = reads[m];
    const answer = decode(x,ids);
    ok[m] = answer===x.expected.answer && JSON.stringify(ids)===JSON.stringify(x.expected.ids);
  }
  assert(ok.graph);
  assert.equal(ok.plain,kind==='mask'||x.plan.relations.length===1);
  return {group,kind,step,ok,reads,hops:x.plan.relations.length};
});
const byKind = k => evaluated.filter(x=>x.kind===k);
const originals = byKind('base');
const origin = new Map(originals.map(x=>[x.group,x]));
const positive = evaluated.filter(x=>x.kind!=='mask');
const metrics = {};
for (const m of modes) {
  const score = rows => ({correct:rows.filter(x=>x.ok[m]).length,total:rows.length});
  const byHop = rows => [1,2,3,4].map(h=>score(rows.filter(x=>x.hops===h)));
  const paired = kind => {
    const rows=byKind(kind);
    const ifBase=rows.filter(x=>origin.get(x.group).ok[m]);
    const changed=rows.filter(x=>JSON.stringify(origin.get(x.group).reads[m])!==JSON.stringify(x.reads[m])).length;
    return {...score(rows),changed,ifBaseCorrect:score(ifBase)};
  };
  const contrast = other => ({
    gain:originals.filter(x=>x.ok[m]&&!x.ok[other]).length,
    loss:originals.filter(x=>!x.ok[m]&&x.ok[other]).length
  });
  metrics[m] = {
    base:score(originals),baseByHop:byHop(originals),
    answerable:score(positive),answerableByHop:byHop(positive),
    all:score(evaluated),
    shuffle:paired('shuffle'),distractor:paired('distractor'),swap:paired('swap'),
    mask:paired('mask'),maskByStep:[1,2,3,4].map(i=>score(byKind('mask').filter(x=>x.step===i))),
    ...(m.endsWith('0')||!/\d$/.test(m)?{}:{
      vsZero:contrast(m.replace(/^self_/,'').replace(/\d$/,'0')),
      ...(!m.startsWith('self_')?{vsSelfOnly:contrast('self_'+m)}:{})
    })
  };
}

const results = {
  seed: SEED, repetitionsPerHop:N, families:originals.length, cases:trials.length,
  answerable:positive.length, masked:byKind('mask').length,
  sha256:{trials:sha(raw.replace(/\r\n/g,'\n')),generated:sha(generated.map(x=>JSON.stringify(x)+'\n').join('')),
    checkpoint:JSON.parse(read('checkpoint.json'))},
  metrics
};
if (process.argv[2]==='--save') {
  fs.writeFileSync(path.join(__dirname,'metrics.json'),JSON.stringify(results,null,2)+'\n');
}
assert.deepEqual(results,JSON.parse(read('metrics.json')));
console.log('Verified',trials.length,'matched cases and',modes.length*trials.length,'reads.');
console.table(Object.fromEntries(modes.map(m=>{
  const r=metrics[m];
  return [m,{base:r.base.correct,hops:r.baseByHop.map(x=>x.correct).join('/'),shuffle:r.shuffle.correct,
    edit:r.distractor.correct,swap:r.swap.correct,mask:r.mask.correct,positive:r.answerable.correct,
    all:r.all.correct}];
})));
