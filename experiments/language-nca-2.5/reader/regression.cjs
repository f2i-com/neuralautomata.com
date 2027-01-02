/* Replay Main on the frozen 2.5 transcript. This never rebuilds or updates either control. */
'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {start} = require('../runtime.cjs');

const archive = require('../results/regression.json');
const output = path.join(__dirname,'regression.json');
const digest = data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const unique = xs=>[...new Set(xs)].sort();
const nums = xs=>[...new Set(xs)].sort((a,b)=>a-b);
const same = (a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Match ../regression.cjs. Only 2.3 events fold case. Some older panels require
// a specific subject, relation, or list of clarification candidates.
function score(group,g,a) {
  const canonical = xs=>unique(group==='events23'?xs.map(x=>x.normalize('NFC').toLowerCase()):xs);
  const action = g.action===a.action;
  const values = same(canonical(g.values || (g.value?[g.value]:[])),canonical(a.values));
  const evidence = same(nums(g.sentences),a.sentences);
  const content = action && values && (!g.subject || g.subject===a.subject)
    && (!g.relation || g.relation===a.relation) && (g.candidates||[]).every(x=>a.candidates.includes(x));
  return {action,values,evidence,content,exact:content&&evidence};
}

function prediction(group,g,a,doc) {
  const sentences = nums(a.evidence.map(id=>{
    const n = doc.facts.find(f=>f.id===id)?.source?.sentence;
    assert(Number.isInteger(n) && n>0 && n<=doc.sentences.length,'Invalid citation '+id);
    return n;
  }));
  const p = {action:a.action,values:unique(a.values),sentences};
  if (g.subject) p.subject=a.subject;
  if (g.relation) p.relation=a.relation;
  if (g.candidates) p.candidates=a.candidates||[];
  p.exact = score(group,g,p).exact;
  return p;
}

function summarize(docs,control) {
  const rows = docs.flatMap(d=>d.turns);
  const counts = key=>{
    const totals = {action:0,values:0,evidence:0,content:0,exact:0,
      complete:docs.filter(d=>d.turns.every(t=>t[key].exact)).length,
      wrongAnswers:0,falseAssertions:0,misses:0,evidenceOnly:0};
    for (const {gold,[key]:p} of rows) {
      const s = score(docs[0].group,gold,p);
      assert.equal(s.exact,p.exact);
      for (const k of Object.keys(s)) totals[k]+=Number(s[k]);
      totals.wrongAnswers+=Number(p.action==='ANSWER' && !s.content);
      totals.falseAssertions+=Number(p.action==='ANSWER' && gold.action==='UNKNOWN');
      totals.misses+=Number(p.action!=='ANSWER' && gold.action==='ANSWER');
      totals.evidenceOnly+=Number(s.content && !s.exact);
    }
    return totals;
  };
  const main25 = counts('main25');
  function compare(key) {
    assert.deepEqual(counts(key),control[key],key+' control scores differ');
    const n = test=>rows.filter(t=>test(t[key],t.main25)).length;
    const gained = n((a,b)=>!a.exact&&b.exact), lost = n((a,b)=>a.exact&&!b.exact);
    assert.equal(control[key].exact+gained-lost,main25.exact);
    return {gained,lost,net:gained-lost,changed:{
      action:n((a,b)=>a.action!==b.action),values:n((a,b)=>!same(a.values,b.values)),
      evidence:n((a,b)=>!same(a.sentences,b.sentences)),any:n((a,b)=>!same(a,b))}};
  }
  assert.equal(rows.length,control.turns);
  assert.equal(docs.length,control.passages);
  return {passages:docs.length,turns:rows.length,main24:control.main24,reader25:control.reader25,
    main25,vs25:compare('reader25'),vs24:compare('main24')};
}

async function main() {
  const flag = process.argv[2];
  assert(process.argv.length<=3 && (!flag||flag==='--verify'),'Usage: node main25/regression.cjs [--verify]');
  const archiveSha256 = digest(archive);
  assert.equal(archiveSha256,'56916650c17adcc010715f4619e2fb8c9b6f83a819389974950aa95f37865fb8',
    'Frozen regression archive changed');
  const dispatch = await start();
  const docs = [], changes = [];
  for (const {group,set,id,text,turns} of archive.documents) {
    // Reset conversation on each passage. Only text and questions go to the reader.
    const {doc} = await dispatch({type:'read',text});
    const rows = [];
    for (const t of turns) {
      const {answer} = await dispatch({type:'ask',question:t.question,reader:'graph',mode:'conversation'});
      const main25 = prediction(group,t.gold,answer,doc);
      const row = {...t,main25};
      rows.push(row);
      const delta = p=>same(p,main25)?'same':p.exact===main25.exact?'changed':main25.exact?'gain':'loss';
      const vs25 = delta(t.reader25), vs24 = delta(t.main24);
      if (vs25!=='same'||vs24!=='same')
        changes.push({group,set,id,turn:rows.length,vs25,vs24,...row});
    }
    docs.push({group,set,id,turns:rows});
  }
  const summary = {};
  for (const [group,control] of Object.entries(archive.summary)) {
    const groupDocs = docs.filter(d=>d.group===group);
    const total = summarize(groupDocs,control.total);
    const sets = {};
    for (const [set,prior] of Object.entries(control.sets))
      sets[set] = summarize(groupDocs.filter(d=>d.set===set),prior);
    for (const key of ['vs25','vs24']) {
      const n = changes.filter(t=>t.group===group && t[key]!=='same').length;
      assert.equal(total[key].changed.any,n);
    }
    summary[group] = {total,sets};
    console.log(group,'2.4',total.main24.exact,'2.5',total.reader25.exact,'Main',total.main25.exact,'/',total.turns,
      'vs 2.5 gains',total.vs25.gained,'losses',total.vs25.lost,'changed',total.vs25.changed.any);
  }
  const result = {source:'../results/regression.json',archiveSha256,
    candidate:'2.5 Main',controls:{reader25:archive.candidate,main24:archive.baseline},
    predictionsSha256:digest(docs.map(d=>d.turns.map(t=>t.main25))),
    summary,changes};
  assert.equal(digest(archive),archiveSha256);
  const data = JSON.stringify(result,null,2)+'\n';
  if (flag==='--verify') {
    assert.equal(digest(JSON.parse(data)),digest(JSON.parse(fs.readFileSync(output))),'Main regression changed');
    console.log('Verified all predictions, paired scores and changes for both controls.');
  } else fs.writeFileSync(output,data);
}

main().catch(error=>{console.error(error);process.exitCode=1;});
