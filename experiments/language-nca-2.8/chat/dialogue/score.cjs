// Separate scorer for the supplied development fixtures. No controller imports.
// node score.cjs --self-test | node score.cjs predictions.json
'use strict';
const fs = require('node:fs'), assert = require('node:assert/strict');
const inputs = new Map(require('./inputs.json').map(x=>[x.id,x]));
const labels = require('./labels.json');
assert.equal(inputs.size,24);
assert.equal(labels.length,24);
assert.equal(new Set(labels.map(x=>x.id)).size,24);
const pairs = Map.groupBy(labels, g=>g.pair);
assert.equal(pairs.size,12);
for (const pair of pairs.values()) {
  assert.equal(pair.length,2);
  const [a,b] = pair.map(g=>inputs.get(g.id));
  assert.equal(a.message,b.message);
  assert.notDeepEqual(a.history,b.history);
  for (const g of pair) assert.ok(g.evidence.every(n=>Number.isInteger(n) && n>0 && n<=inputs.get(g.id).history.length));
}
function exact(got,expected) {
  return Array.isArray(got) && got.length===expected.length &&
    new Set(got).size===got.length && got.every(x=>expected.includes(x));
}
// These surface checks supplement the supplied structured rubric. They catch, for
// example, a fabricated question count, reversed speaker or unsolicited advice.
// They cannot establish naturalness, factual entailment or tone.
function wording(g,row) {
  const text = row?.text;
  if (typeof text !== 'string' || !text.trim()) return false;
  if ((text.match(/[?？]+/g)||[]).length !== g.questionCount) return false;
  if (g.values.length) {
    const tokens = text.toLowerCase().replace(/\bthe\s+/g,'');
    if (!g.values.every(v=>tokens.includes(v==='user'?'you':v.toLowerCase()))) return false;
  }
  if (g.family==='progress') return g.questionCount ? /test/i.test(text) && /fail|slip/i.test(text) :
    /nine|9/i.test(text) && !/error|debug|fail/i.test(text);
  if (g.family==='loss') return g.allowedPrimary.includes('advise') ?
    /check|look/i.test(text) && /backup|checkpoint/i.test(text) && !/i (?:found|opened|checked)/i.test(text) :
    /hard|frustrat|sorry|rough/i.test(text) && !/try|check|backup|should/i.test(text);
  if (g.family==='completion') return g.questionCount ?
    /import/i.test(text) && /answer/i.test(text) : /file/i.test(text) && /open/i.test(text);
  if (g.family==='speaker') return new RegExp('^' + (g.values[0]==='user'?'you':g.values[0]) + ' chose amber','i').test(text);
  if (g.family==='closing') return g.questionCount ? /book/i.test(text) : !/would you|which book/i.test(text);
  if (g.family==='topic' && g.questionCount) return /which/i.test(text) && /demo/i.test(text);
  if (g.allowedPrimary.includes('abstain')) return /\b(?:can.t|don.t|haven.t|unknown|unsure|unconfirmed)\b/i.test(text);
  return true;
}
function score(rows) {
  assert.ok(Array.isArray(rows));
  const byId=new Map();
  for(const row of rows) {
    assert.ok(inputs.has(row.id) && !byId.has(row.id),'Duplicate or unrecognised prediction');
    byId.set(row.id,row);
  }
  const passing = new Set(), failures=[], wordingFailures=[];
  let questions=0, primary=0;
  for(const g of labels) {
    const p = byId.get(g.id);
    const checks = p ? {
      primary:g.allowedPrimary.includes(p.primary),
      questions:p.questionCount===g.questionCount,
      values:exact(p.values,g.values),
      evidence:exact(p.evidence,g.evidence),
      text:typeof p.text==='string' && !!p.text.trim()
    } : {missing:false};
    const errors = Object.keys(checks).filter(k=>!checks[k]);
    if (!errors.length) passing.add(g.id);
    else failures.push({id:g.id,errors});
    if (!wording(g,p)) wordingFailures.push(g.id);
    if (!g.questionCount && /[?？]/.test(p?.text)) questions++;
    if (checks.primary) primary++;
  }
  const pairsPassed = [...pairs.values()].filter(pair=>pair.every(g=>passing.has(g.id))).length;
  return {turnsPassed:passing.size,turns:labels.length,pairsPassed,pairs:pairs.size,primary,
          unwantedQuestions:questions,failures,wordingPassed:labels.length-wordingFailures.length,wordingFailures,
          scope:'Visible development cases. Wording checks are automated and separate from structured decisions.'};
}
if (require.main===module) {
  if (process.argv[2]==='--self-test') {
    const examples = labels.map(g=>({id:g.id,primary:g.allowedPrimary[0],values:g.values,
      evidence:g.evidence,questionCount:g.questionCount,text:'Scoring harness only.'}));
    assert.equal(score(examples).pairsPassed,12);
    assert.equal(score(examples.slice(1)).pairsPassed,11);
    assert.throws(()=>score([...examples,examples[0]]));
    assert.throws(()=>score([{id:'unknown'}]));
    for (const field of ['primary','values','evidence','questionCount','text']) {
      const modified = structuredClone(examples);
      modified[0][field]=null;
      assert.equal(score(modified).turnsPassed,23);
      assert.equal(score(modified).pairsPassed,11);
    }
    assert.ok(score(examples).wordingFailures.length);
    console.log('Scorer self-test passed. No model ran.');
  } else {
    const result = score(JSON.parse(fs.readFileSync(process.argv[2],'utf8')));
    console.log(JSON.stringify(result,null,2));
    if (result.pairsPassed !== result.pairs || result.wordingFailures.length) process.exitCode=1;
  }
}
module.exports={score};
