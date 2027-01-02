/* Paired replay against 2.3 Routed. Only passage and question strings enter the reader. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const {createHash} = require('node:crypto');
const {Worker,isMainThread,workerData,parentPort} = require('node:worker_threads');

// Hash the decompressed 2.3 Routed transcripts. Verification can recover all six
// verbatim by dropping the single new field in each archived row.
const sources = {
  blind: '1410a5c9a9033f2c508d25ced2d63a72765f125ee6e096f320f411c8df1084fc',
  stress: '3564b51907af50ddaa6ea8ea5a8139c18b4a373e06b755217fa603efcdd23424',
  conversation: 'f9c660ae32205ae575d26776771c9ef05c76a0a8e92e8864c1d2260d941d8f1e',
  travel: '0d1834cb7b22a8b8829d01d77ab3ebd2340d7d7cdfe295e06203722cbfd84bd9',
  archive: 'ba3407669797069fd26d668c63c4c652d6098902d2b289adc416b4e15aedae2b',
  events: '04b3b3cc5651d90a5337db5d5c56661c72f34ba549db6a12ca52eda1d191da9b'
};
const labels = {blind:'2.2 independent',stress:'2.2 stress',conversation:'2.1 independent',
  travel:'2.1 movement',archive:'2.0 independent',panel:'2.3 panel',eventStress:'2.3 stress',
  reserve:'2.3 reserve'};
const local = file => path.resolve(__dirname,file);
const read = file => fs.readFileSync(local(file));
const write = (file,bytes) => fs.writeFileSync(local(file),bytes);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const trace = name => 'results/regression-'+name+'.jsonl.gz';
const previous = name => '../language-nca-2.3/routed/results/'+(name==='events'?'comparison.jsonl.gz':path.basename(trace(name)));
const encode = rows => rows.map(r=>JSON.stringify(r)).join('\n')+'\n';
const decode = bytes => zlib.gunzipSync(bytes).toString('utf8').trimEnd().split('\n').map(JSON.parse);
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);
const unique = xs => [...new Set(xs)].sort();
const values = a => unique(a.values?.length?a.values:a.value?[a.value]:[]);
const normalized = xs => unique(xs.map(x=>String(x).normalize('NFC').toLowerCase()));
const sentences = evidence => [...new Set(evidence.map(e=>e.sentence))].sort((a,b)=>a-b);
const by = (rows,key) => Object.values(Object.groupBy(rows,key));

function runtimeHashes() {
  const names = ['runtime.cjs','worker.js','reader.js','saved.js','weights.js','order.js',
    'motion-weights.js','motion.js','semantic-weights.js','semantic.js','walk.js','replies.js',
    'event-weights.js','events.js','lessons.js','scope-weights.js','scope.js','attribution.js'];
  return Object.fromEntries(names.map(f=>[f,sha(read('viewer/'+f))]));
}

async function infer(docs) {
  const dispatch = await require('./viewer/runtime.cjs').start();
  const predictions=[];
  for (const {text,questions} of docs) {
    const {doc} = await dispatch({type:'read',text});
    for (const question of questions) {
      const {answer:a} = await dispatch({type:'ask',question,reader:'graph',mode:'conversation'});
      const evidence = a.evidence.map(id=>{
        const f=doc.facts.find(f=>f.id===id);
        assert(f && Number.isInteger(f.source.sentence) && doc.sentences[f.source.sentence-1]);
        return {id,sentence:f.source.sentence,span:f.source.span,method:f.method};
      });
      const pred={action:a.action,values:values(a),sentences:sentences(evidence),
        subject:a.subject,relation:a.relation,candidates:a.candidates||[],
        reason:a.reason,text:a.text,evidence};
      predictions.push(JSON.parse(JSON.stringify(pred)));
    }
  }
  return predictions;
}

function predict(rows) {
  const docs=[];
  for (const r of rows) {
    if (r.turn===1) docs.push({text:r.passage,questions:[]});
    const doc=docs.at(-1);
    assert.equal(doc.text,r.passage);
    assert.equal(doc.questions.push(r.gold.question),r.turn);
  }
  return new Promise((resolve,reject)=>{
    const w = new Worker(__filename,{workerData:docs});
    w.once('message',resolve);
    w.once('error',reject);
    w.once('exit',code=>reject(Error('Reader exited before returning predictions, code '+code)));
  });
}

// Preserve the separate historical contracts in 2.3 regression.cjs and evaluate.cjs.
function score(g,a,event) {
  const match = event ? (x,y)=>same(normalized(x),normalized(y)) : same;
  const content = g.action===a.action && (event
    ? match(g.values,a.values)
    : same(values(g),a.values) && (!g.subject||g.subject===a.subject) &&
      (!g.relation||g.relation===a.relation) && (g.candidates||[]).every(c=>a.candidates.includes(c)));
  return {...a,content,exact:content && match(g.sentences,a.sentences)};
}

function prepare(name,source) {
  const event = name==='events';
  const docs = new Set();
  let prior, turn=0;
  return source.map(r=>{
    const panel = event ? (r.set==='stress'?'eventStress':r.set) : name;
    const story = event?r.id:r.story, family=r.family;
    const id=panel+'/'+story;
    assert(labels[panel]);
    if (id!==prior) {
      assert(!docs.has(id));
      docs.add(id);
      prior=id;
      turn=0;
    }
    turn++;
    if (!event) assert.equal(r.turn,turn);
    const gold = event ? {...r.gold,question:r.question,category:r.category} : r.gold;
    const checked = a => {
      const pred=score(gold,a,event);
      assert.equal(pred.content,a.content);
      assert.equal(pred.exact,event?a.correct:a.exact);
      return pred;
    };
    return {panel,story,family,turn,gold,passage:event?r.text:r.passage,
      preview:checked(r.preview),routed:checked(event?r.routed:r.candidate)};
  });
}

const wrong = a => a.action==='ANSWER'&&!a.content;
function counts(rows,version) {
  const n = test => rows.filter(r=>test(r[version],r.gold)).length;
  const result = {
    turns:rows.length,exact:n(a=>a.exact),content:n(a=>a.content),
    answered:n(a=>a.action==='ANSWER'),wrong:n(wrong),
    unsupported:n((a,g)=>a.action==='ANSWER'&&g.action==='UNKNOWN'),
    missed:n((a,g)=>a.action!=='ANSWER'&&g.action==='ANSWER'),
    evidenceOnly:n(a=>a.content&&!a.exact),
    otherActionErrors:n((a,g)=>g.action!=='ANSWER'&&a.action!=='ANSWER'&&!a.content),
    complete:by(rows,r=>r.panel+'/'+r.story).filter(g=>g.every(r=>r[version].exact)).length
  };
  assert.equal(result.turns,result.exact+result.wrong+result.missed+result.evidenceOnly+result.otherActionErrors);
  return result;
}

function summarize(rows) {
  const runs = Object.fromEntries(['preview','routed','candidate'].map(k=>[k,counts(rows,k)]));
  const gained=rows.filter(r=>!r.routed.exact&&r.candidate.exact).length;
  const lost=rows.filter(r=>r.routed.exact&&!r.candidate.exact).length;
  const newWrong=rows.filter(r=>!wrong(r.routed)&&wrong(r.candidate)).length;
  const resolvedWrong=rows.filter(r=>wrong(r.routed)&&!wrong(r.candidate)).length;
  assert.equal(gained-lost,runs.candidate.exact-runs.routed.exact);
  assert.equal(newWrong-resolvedWrong,runs.candidate.wrong-runs.routed.wrong);
  const deltas=by(rows,r=>r.panel+'/'+r.family).map(g=>g.reduce((s,r)=>s+r.candidate.exact-r.routed.exact,0));
  return {stories:by(rows,r=>r.panel+'/'+r.story).length,turns:rows.length,runs,
    gained,lost,net:gained-lost,newWrong,resolvedWrong,bothExact:runs.routed.exact-lost,
    neitherExact:rows.length-runs.routed.exact-gained,
    families:deltas.length,familiesUp:deltas.filter(n=>n>0).length,familiesDown:deltas.filter(n=>n<0).length};
}
const category = r => r.gold.category||r.gold.relation||'other';
function breakdown(rows) {
  return Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.panel)).map(([k,g])=>[k,{
    ...summarize(g),
    categories:Object.fromEntries(Object.entries(Object.groupBy(g,category)).map(([c,subset])=>[c,summarize(subset)]))
  }]));
}

function markdown(report,legacy,events) {
  const lines=['# Regression against 2.3 Routed','',
    'These are exposed questions. Each passage starts a new conversation, and the questions retain their original order. The comparison uses archived 2.3 Routed and 2.2 Preview predictions. Gains and losses compare 2.4 with Routed on the same turns.',''];
  const issue = (a,g) => a.content?'evidence':wrong(a)?'incorrect answer':g.action==='ANSWER'?'miss':'other action';
  for (const [title,section,rows] of [['Five legacy panels',report,legacy],['Exposed 2.3 event questions',report.events,events]]) {
    const t=section.total, p=t.runs.routed, c=t.runs.candidate;
    const items=[...Object.entries(section.panels),['total',t]];
    lines.push('## '+title,'',
      '| Panel | Turns | Preview | Routed | 2.4 | Gained | Lost | Net | Complete passages, Routed → 2.4 |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const [key,s] of items) {
      const {preview,routed,candidate}=s.runs;
      lines.push('| '+[labels[key]||'Total',s.turns,preview.exact,routed.exact,candidate.exact,s.gained,s.lost,
        (s.net>0?'+':'')+s.net,routed.complete+' → '+candidate.complete+' of '+s.stories].join(' | ')+' |');
    }
    lines.push('', 'Routed scored '+(100*p.exact/t.turns).toFixed(1)+'% exact and 2.4 scored '+(100*c.exact/t.turns).toFixed(1)+'%. Both were exact on '+t.bothExact+' turns and both missed '+t.neitherExact+'. Of '+t.families+' families, '+t.familiesUp+' gained more turns than they lost and '+t.familiesDown+' lost more than they gained.','',
      '| Panel | Incorrect answers | Missed answers | Evidence only | Other actions |',
      '| --- | ---: | ---: | ---: | ---: |');
    for (const [key,s] of items) {
      lines.push('| '+(labels[key]||'Total')+' | '+['wrong','missed','evidenceOnly','otherActionErrors']
        .map(k=>s.runs.routed[k]+' → '+s.runs.candidate[k]).join(' | ')+' |');
    }
    lines.push('', 'The error counts show Routed → 2.4. On '+t.newWrong+' turns, 2.4 gave a new incorrect answer. On '+t.resolvedWrong+' turns it avoided an incorrect answer made by Routed. Avoiding a wrong answer can still mean missing an answerable question.','');
    const changed=rows.filter(r=>r.candidate.exact!==r.routed.exact);
    if (changed.length) {
      lines.push('### Turns that changed exactness','',
        '| Panel | Passage | Turn | Category | Change | Error in the losing version |','| --- | --- | ---: | --- | --- | --- |');
      for (const r of changed) {
        lines.push('| '+[labels[r.panel],r.story,r.turn,category(r),r.candidate.exact?'gain':'loss',
          issue(r.candidate.exact?r.routed:r.candidate,r.gold)].join(' | ')+' |');
      }
      lines.push('');
    }
  }
  lines.push('## Scoring and replay','',
    'Every exact turn requires the specified action, values and supporting sentences. Evidence comes from the sentence numbers of the cited facts. Legacy scoring also checks any required subject, relation and clarification candidates, with case-sensitive value sets. The event scoring uses lowercased NFC-normalized sets as in 2.3. The two sections have separate totals.','',
    'Incorrect answers are returned answers with incorrect content. A miss means an answer was required but none was given. Evidence-only errors have correct content and different citations. Other action errors are mismatches between non-answer responses.','',
    'The worker receives only text and questions. The six compressed traces retain the historical fields and add `reader24`. In the five legacy files, the historical field `candidate` means 2.3 Routed. In the event file the historical field is `routed`. In [the summary](results/regression.json) the keys are `preview`, `routed` and `candidate`, where `candidate` means 2.4.','',
    'Run `node regression.cjs --verify` to check scores, historical transcript hashes, local runtime hashes and this report. Use `node regression.cjs --replay` to also reproduce all 2.4 predictions from the archived inputs. Both commands work without prior releases. In the full source tree, `node regression.cjs` rebuilds the archive from the 2.3 Routed traces.','');
  return lines.join('\n');
}

async function main() {
  const flag=process.argv[2];
  assert(process.argv.length<=3 && [undefined,'--verify','--replay','--preflight'].includes(flag),
    'Usage: node regression.cjs [--verify|--replay|--preflight]');
  const archived=flag==='--verify'||flag==='--replay';
  const preflight=flag==='--preflight';
  const legacy=[],events=[],files={};
  const report={sources,script:sha(read(__filename)),runtime:preflight?{}:runtimeHashes(),traces:{}};
  for (const [name,hash] of Object.entries(sources)) {
    const data=read(archived?trace(name):previous(name));
    const raw=decode(data);
    const source=raw.map(({reader24,...prior})=>prior);
    assert.equal(sha(encode(source)),hash,'Changed historical transcript '+name);
    const rows=prepare(name,source);
    if (preflight) {
      console.log(name,rows.length,'historical predictions checked');
      continue;
    }
    const predictions=flag==='--verify'?null:await predict(rows);
    if (predictions) assert.equal(predictions.length,rows.length);
    for (const [i,r] of rows.entries()) {
      const candidate=score(r.gold,predictions?predictions[i]:raw[i].reader24,name==='events');
      assert.deepEqual(candidate.sentences,sentences(candidate.evidence));
      if (archived) assert.deepEqual(candidate,raw[i].reader24,name+' '+r.story+' turn '+r.turn);
      else raw[i].reader24=candidate;
      r.candidate=candidate;
    }
    const bytes=archived?data:zlib.gzipSync(encode(raw),{level:9});
    files[trace(name)]=bytes;
    report.traces[name]=sha(bytes);
    (name==='events'?events:legacy).push(...rows);
    const s=summarize(rows);
    console.log(name,s.runs.routed.exact,'->',s.runs.candidate.exact,'/',s.turns,'gains',s.gained,'losses',s.lost);
  }
  if (preflight) return;
  assert.equal(legacy.length,1370);
  assert.equal(events.length,704);
  report.panels=breakdown(legacy);
  report.total=summarize(legacy);
  report.events={panels:breakdown(events),total:summarize(events)};
  assert.equal(report.total.runs.routed.exact,1003);
  assert.equal(report.total.runs.preview.exact,1000);
  assert.deepEqual(runtimeHashes(),report.runtime,'Runtime changed during replay');
  const text=markdown(report,legacy,events);
  if (archived) {
    assert.deepEqual(report,JSON.parse(read('results/regression.json')));
    assert.equal(text,read('REGRESSION.md').toString('utf8').replace(/\r\n/g,'\n'));
    console.log('Verified historical transcripts, scores, source hashes and report.');
  } else {
    fs.mkdirSync(local('results'),{recursive:true});
    for (const [file,data] of Object.entries(files)) write(file,data);
    write('results/regression.json',JSON.stringify(report,null,2)+'\n');
    write('REGRESSION.md',text);
  }
}
if (isMainThread) main().catch(e=>{console.error(e);process.exitCode=1;});
else infer(workerData).then(rows=>parentPort.postMessage(rows));
