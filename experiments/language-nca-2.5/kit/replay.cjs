'use strict';
/* Local replay for the user-supplied development sets. No archive script is loaded. */
const {Worker,isMainThread,parentPort,workerData} = require('node:worker_threads');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const digest = data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const unique = xs=>[...new Set(xs)].sort();
const same = (a,b)=>JSON.stringify(a)===JSON.stringify(b);
const readers = {
  routed23:'../../language-nca-2.3/routed/runtime.cjs',
  main24:'../../language-nca-2.4/runtime.cjs',
  paths25:'../paths/runtime.cjs',
  main25:'../runtime.cjs'
};
const versions = Object.keys(readers);

function suites(markers) {
  if (markers) {
    const {fixture} = require('./books.cjs');
    return ['alice','austen'].map(book=>{
      const {text,probes} = fixture(book);
      return {name:book,cases:[{id:book,area:'planted',text,turns:probes}]};
    });
  }
  return Object.entries({dev23:38,dev24:29,trust:26}).map(([name,size])=>{
    const {cases} = require('./'+name+'.json');
    assert.equal(cases.reduce((n,c)=>n+c.turns.length,0),size);
    return {name,cases};
  });
}

async function infer({key,inputs,markers}) {
  const dispatch = await require(readers[key]).start(markers?{}:{mini:true});
  const answers = [];
  for (const {text,questions} of inputs) {
    const {doc} = await dispatch({type:'read',text});
    assert.equal(doc.text,text,'Reader changed the passage');
    if (markers) assert.equal(doc.sentences.at(-1)?.span[1],text.length,'Incomplete read');
    const index = new Map(doc.facts.map(f=>[f.id,f.source.sentence]));
    for (const question of questions) {
      const {answer:a} = await dispatch({type:'ask',question});
      const values = unique(a.values?.length ? a.values : a.value ? [a.value] : []);
      const sentences = [...new Set(a.evidence.map(id=>{
        const n = index.get(id);
        assert(Number.isInteger(n) && n>0 && doc.sentences[n-1],'Invalid evidence ID '+id);
        return n;
      }))].sort((a,b)=>a-b);
      const spans = sentences.map(n=>doc.sentences[n-1].span);
      answers.push({action:a.action,values,sentences,spans});
    }
  }
  parentPort.postMessage(answers);
}

function replay(key,inputs,markers) {
  return new Promise((resolve,reject)=>{
    const w = new Worker(__filename,{workerData:{key,inputs,markers}});
    w.once('message',resolve);
    w.once('error',reject);
    w.once('exit',code=>reject(Error(key+' stopped before returning predictions, exit '+code)));
  });
}

function score(g,p) {
  const correct = g.action===p.action && same(unique(g.values),p.values);
  const citations = g.spans ? same(g.spans,p.spans) :
    g.mustCite.every(n=>p.sentences.includes(n)) &&
    p.sentences.every(n=>g.mustCite.includes(n)||g.mayCite.includes(n));
  return {...p,correct,citations,proof:correct&&citations};
}

function summarize(rows) {
  const counts={}, vs={};
  for (const key of versions) {
    const n = test=>rows.filter(r=>test(r[key],r.main25,r.gold)).length;
    const complete = [...new Set(rows.map(r=>r.id))].filter(id=>rows.every(r=>r.id!==id||r[key].proof)).length;
    counts[key] = {
      actionAndValues:n(p=>p.correct),withEvidence:n(p=>p.proof),complete,
      wrongAnswers:n(p=>p.action==='ANSWER'&&!p.correct),
      falseAssertions:n((p,m,g)=>p.action==='ANSWER'&&g.action==='UNKNOWN'),
      misses:n((p,m,g)=>p.action!=='ANSWER'&&g.action==='ANSWER'),
      evidenceOnly:n(p=>p.correct&&!p.proof)
    };
    if (key==='main25') continue;
    const gained = n((p,m)=>!p.proof && m.proof);
    const lost = n((p,m)=>p.proof && !m.proof);
    vs[key] = {gained,lost,net:gained-lost,changed:n((p,m)=>!same(p,m))};
  }
  for (const [key,delta] of Object.entries(vs))
    assert.equal(counts[key].withEvidence+delta.net,counts.main25.withEvidence);
  return {passages:new Set(rows.map(r=>r.id)).size,turns:rows.length,counts,vs};
}

async function main() {
  const args = process.argv.slice(2);
  assert(args.every(x=>['--markers','--verify'].includes(x)),'node kit/replay.cjs [--markers] [--verify]');
  const markers = args.includes('--markers'), verify = args.includes('--verify');
  const out = path.join(__dirname,markers?'markers.json':'replay.json');
  const archived = verify?JSON.parse(fs.readFileSync(out)):null;
  const groups = suites(markers);
  const inputs = groups.flatMap(s=>s.cases.map(c=>({text:c.text,questions:c.turns.map(t=>t.question)})));
  const rows = groups.flatMap(s=>s.cases.flatMap(c=>c.turns.map(({question,...gold},i)=>({
    suite:s.name,id:c.id,area:c.area,turn:i+1,question,gold
  }))));
  const report = {fixtureSha256:digest(groups),readers:versions,summary:{},rows};
  const predictions = await Promise.all(versions.map(async key=>{
    if (fs.existsSync(path.resolve(__dirname,readers[key]))) return replay(key,inputs,markers);
    assert(verify && ['routed23','main24'].includes(key),'Missing runtime '+readers[key]);
    console.log('Using archived control for',key);
    return archived.rows.map(r=>r[key]);
  }));
  versions.forEach((key,j)=>{
    assert.equal(predictions[j].length,rows.length);
    rows.forEach((r,i)=>{r[key]=score(r.gold,predictions[j][i]);});
    console.log(key,rows.filter(r=>r[key].proof).length,'/',rows.length);
  });
  for (const {name} of groups) {
    const items = rows.filter(r=>r.suite===name);
    const result = summarize(items);
    result.areas = {};
    for (const area of new Set(items.map(r=>r.area))) result.areas[area]=summarize(items.filter(r=>r.area===area));
    report.summary[name] = result;
    console.log(name,versions.map(key=>result.counts[key].withEvidence).join(' / '),'of',result.turns);
  }
  if (verify) {
    assert.equal(digest(report),digest(archived),'Replay changed');
    console.log('Verified answers, evidence, paired changes and fixture identity.');
  } else fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
}

if (isMainThread) main().catch(e=>{console.error(e);process.exitCode=1;});
else infer(workerData).catch(e=>{throw e;});
