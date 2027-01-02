/* Paired replay of the five exposed legacy panels. No new 2.3 evaluations here. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const {createHash} = require('node:crypto');
const {Worker, isMainThread, workerData, parentPort} = require('node:worker_threads');

const routed=process.argv.includes('--routed');
const out=routed?'routed/':'';
const old = '../language-nca-2.2';
const panels = {
  blind: ['2.2 independent', old + '/blind/panel.json'],
  stress: ['2.2 stress', old + '/stress/panel.json'],
  conversation: ['2.1 independent', '../language-nca-2.1/independent/panel.json'],
  travel: ['2.1 movement', '../language-nca-2.1/movement-heldout/panel.json'],
  archive: ['2.0 independent', '../language-nca-2.0/independent/panel.json']
};
const baselineHash = '672da9d7bd334827fdb77da699419f20fd6374495059213a988d674f7c8f5c72';
const previewHash = 'f0d298aa85f62f033eae098883d9054707a05631d56f401ebe8a987d22451da4';
const groupingHash = '95cd6f8aab2544d94cc4dddad32c2f74dbcb9a181c83d23e4abe802b24d09ecd';
const sha = data => createHash('sha256').update(data).digest('hex');
const local = file => path.resolve(__dirname, file);
const read = file => fs.readFileSync(local(file));
const write = (file, data) => fs.writeFileSync(local(file), data);
const json = obj => JSON.stringify(obj, null, 2) + '\n';
const plain = obj => JSON.parse(JSON.stringify(obj));
const unique = list => [...new Set(list)].sort();
const values = obj => unique(obj.values?.length ? obj.values : obj.value ? [obj.value] : []);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const parts = (rows, key) => Object.values(Object.groupBy(rows, key));
const digest = (file, expected) => {
  const bytes = read(file);
  assert.equal(sha(bytes), expected, 'Changed file ' + file);
  return bytes;
};
const decode = bytes => zlib.gunzipSync(bytes).toString('utf8').trim().split('\n').map(JSON.parse);
const filename = name => out+'results/regression-' + name + '.jsonl.gz';

async function infer({preview, docs}) {
  const {start} = require(preview ? '../language-nca-2.2/runs/preview/runtime.cjs' : routed?'./routed/runtime.cjs':'./viewer/runtime.cjs');
  const dispatch = await start({mini:true});
  const predictions = [];
  for (const {text, questions} of docs) {
    const {doc} = await dispatch({type:'read', text});
    for (const question of questions) {
      const {answer:a} = await dispatch({type:'ask', question});
      const evidence = a.evidence.map(id => {
        const f = doc.facts.find(f => f.id === id);
        assert.ok(f && Number.isInteger(f.source.sentence), 'Missing evidence ' + id);
        return {id, sentence:f.source.sentence, span:f.source.span, method:f.method};
      });
      const answer = {
        text:a.text, subject:a.subject, relation:a.relation, action:a.action,
        values:values(a), candidates:a.candidates || [],
        sentences:[...new Set(evidence.map(e => e.sentence))].sort((a,b) => a-b),
        learned:evidence.some(e => e.method === 'argument model')
      };
      if (!preview) Object.assign(answer, {reason:a.reason, evidence});
      predictions.push(plain(answer));
    }
  }
  return predictions;
}

function predict(panel, preview) {
  // Models see ordered turns and passages only. Scoring stays in the main thread.
  const docs = panel.map(d => ({text:d.text, questions:d.turns.map(t => t.question)}));
  return new Promise((resolve, reject) => {
    const w = new Worker(__filename, {argv:routed?['--routed']:[],workerData:{preview,docs}});
    w.once('message', resolve);
    w.once('error', reject);
    w.once('exit', code => reject(Error('Worker exited before returning results, code ' + code)));
  });
}

// Match 2.2 extension.cjs, including optional subject, relation and clarification targets.
function score(gold, x) {
  const content = gold.action === x.action && same(values(gold), x.values) &&
    (!gold.subject || gold.subject === x.subject) && (!gold.relation || gold.relation === x.relation) &&
    (gold.candidates || []).every(c => x.candidates.includes(c));
  return {...x, content, exact:content && same(gold.sentences, x.sentences)};
}

function counts(rows, version) {
  const n = f => rows.filter(r => f(r[version], r.gold)).length;
  return {
    turns:rows.length, exact:n(a => a.exact), content:n(a => a.content),
    answered:n(a => a.action === 'ANSWER'), wrong:n(a => a.action === 'ANSWER' && !a.content),
    wrongValueOrAction:n((a,g) => a.action === 'ANSWER' &&
      (g.action !== 'ANSWER' || !same(values(g),a.values))),
    missed:n((a,g) => g.action === 'ANSWER' && a.action !== 'ANSWER'),
    evidenceOnly:n(a => a.content && !a.exact),
    otherActionErrors:n((a,g) => g.action !== 'ANSWER' && a.action !== 'ANSWER' && !a.content),
    complete:parts(rows, r => r.story).filter(group => group.every(r => r[version].exact)).length
  };
}

function summarize(rows) {
  const gained = rows.filter(r => r.candidate.exact && !r.preview.exact).length;
  const lost = rows.filter(r => r.preview.exact && !r.candidate.exact).length;
  const wrong = a => a.action === 'ANSWER' && !a.content;
  const newWrong = rows.filter(r => wrong(r.candidate) && !wrong(r.preview)).length;
  const resolvedWrong = rows.filter(r => wrong(r.preview) && !wrong(r.candidate)).length;
  const runs = {preview:counts(rows,'preview'), candidate:counts(rows,'candidate')};
  const net = runs.candidate.exact - runs.preview.exact;
  assert.equal(net, gained-lost);
  assert.equal(runs.candidate.wrong-runs.preview.wrong, newWrong-resolvedWrong);
  for (const m of Object.values(runs)) {
    assert.equal(m.turns, m.exact + m.evidenceOnly + m.wrong + m.missed + m.otherActionErrors);
  }
  const family = parts(rows, r => r.family);
  const families = family.map(g => g.reduce((s,r) => s + r.candidate.exact - r.preview.exact, 0));
  return {stories:new Set(rows.map(r => r.story)).size, turns:rows.length, runs, gained, lost, net, newWrong, resolvedWrong,
    bothExact:runs.preview.exact-lost, neitherExact:rows.length-runs.preview.exact-gained,
    families:families.length, familiesUp:families.filter(n => n>0).length,
    familiesDown:families.filter(n => n<0).length};
}

function collect(name, baseline) {
  const source = panels[name][1];
  const panel = JSON.parse(digest(source, baseline.source));
  const saved = decode(digest(old + '/results/extra-' + name + '.jsonl.gz', baseline.trace));
  // 2.1 independent used a separate cluster assignment. 2.0 used one story per group.
  const groups = name === 'conversation'
    ? decode(digest(old + '/results/conversation.jsonl.gz', groupingHash)) : null;
  let i = 0;
  const rows = panel.flatMap(d => d.turns.map((gold,j) => {
    const prior = saved[i];
    assert.equal(prior.story, d.id);
    assert.equal(prior.turn, j+1);
    assert.deepEqual(prior.gold, gold);
    if (groups) {
      assert.equal(groups[i].story,d.id);
      assert.equal(groups[i].turn,j+1);
    }
    const family = groups ? groups[i].family : d.family || d.id;
    i++;
    return {story:d.id, family, turn:j+1, passage:d.text, gold, preview:prior.preview};
  }));
  assert.equal(rows.length, saved.length);
  assert.equal(rows.length, baseline.runs.preview.turns);
  return {rows,panel};
}

function runtimeFiles() {
  const files = fs.readdirSync(local('viewer')).filter(f => f === 'runtime.cjs' ||
    (f.endsWith('.js') && f !== 'app.js')).sort();
  assert.ok(files.includes('runtime.cjs') && files.includes('worker.js'));
  return Object.fromEntries(files.map(f => [f,sha(read((routed&&['runtime.cjs','events.js'].includes(f)?'routed/':'viewer/')+f))]));
}

// This canonical transcript also pins the legacy labels, texts and grouping for portable verification.
const transcriptHash = '0206937f25989e1c51499fbcafbe876432176d0d9750b93e065a528da58be1aa';
function checkRows(rows, transcript, preflight) {
  for (const r of rows) {
    const {story,family,turn,passage,gold,preview,candidate} = r;
    transcript.update(JSON.stringify({story,family,turn,passage,gold,preview})+'\n');
    assert.deepEqual(preview, score(gold,preview));
    if (preflight) continue;
    assert.deepEqual(candidate, score(gold,candidate));
    const evidence = [...new Set(candidate.evidence.map(e => e.sentence))].sort((a,b) => a-b);
    assert.deepEqual(candidate.sentences, evidence);
  }
}

function issue(r) {
  const a = r.candidate;
  if (a.exact) return 'exact';
  if (a.content) return 'evidence';
  if (a.action === 'ANSWER') return 'incorrect answer';
  if (r.gold.action === 'ANSWER') return 'missed answer';
  return 'other action';
}
function mismatch(gold,a) {
  if (gold.action !== a.action) return 'action';
  if (!same(values(gold),a.values)) return 'value';
  if (gold.subject && gold.subject !== a.subject) return 'subject ' + gold.subject + ' → ' + a.subject;
  if (gold.relation && gold.relation !== a.relation) return 'relation ' + gold.relation + ' → ' + a.relation;
  return 'candidates';
}
const category = r => r.gold.category || r.gold.relation || 'uncategorized';

function documentResults(report, rows) {
  const entries = Object.entries(report.panels);
  const all = [...entries,['total',report.total]];
  const title = key => panels[key]?.[0] || 'All turns';
  const pct = (n,d) => (100*n/d).toFixed(1) + '%';
  const lines = [
    '# Legacy regression results',
    '',
    'Language NCA 2.3 and 2.2 Preview answered the same questions in the original order. Each passage started a fresh conversation. The older panels are public regression checks. These results cannot estimate performance on unseen passages.',
    '',
    '## Exact turns',
    '',
    '| Panel | Turns | Preview | 2.3 | Gained | Lost | Net | Complete stories, Preview → 2.3 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'
  ];
  for (const [name,s] of all) {
    const {preview:p,candidate:c} = s.runs;
    lines.push(`| ${title(name)} | ${s.turns} | ${p.exact} (${pct(p.exact,s.turns)}) | ${c.exact} (${pct(c.exact,s.turns)}) | ${s.gained} | ${s.lost} | ${s.net>0?'+':''}${s.net} | ${p.complete} → ${c.complete} of ${s.stories} |`);
  }
  const t = report.total;
  lines.push('', `${t.bothExact} turns were exact for both versions. Both missed ${t.neitherExact} turns. Across ${t.families} groups, ${t.familiesUp} gained exact turns overall and ${t.familiesDown} lost ground. Totals weight each turn equally. Each 2.0 story counts as a group. The other panels use the original family or cluster assignments.`,
    '', '## Remaining errors', '',
    'Each pair shows the count for Preview followed by 2.3. Incorrect answers count returned answers with a content mismatch. Misses count answerable turns on which the reader gave no answer. Evidence errors have correct content but different supporting sentences. Other errors cover non-answer actions such as clarification.',
    '', '| Panel | Incorrect answers | Misses | Evidence only | Other errors |',
    '| --- | ---: | ---: | ---: | ---: |');
  for (const [name,s] of all) {
    const {preview:p,candidate:c} = s.runs;
    lines.push('| '+title(name)+' | '+['wrong','missed','evidenceOnly','otherActionErrors'].map(k => p[k]+' → '+c[k]).join(' | ')+' |');
  }
  lines.push('', `On ${t.newWrong} turns, 2.3 gave an incorrect answer where Preview had avoided one. On ${t.resolvedWrong} turns, Preview gave an incorrect answer and 2.3 avoided one. A switch from an incorrect answer to abstention can still miss the gold target.`);
  const bad = rows.filter(r => issue(r) === 'incorrect answer');
  if (bad.length) {
    const c=t.runs.candidate, p=t.runs.preview;
    lines.push('', '### Incorrect answers from 2.3', '',
      `Of the ${c.wrong} incorrect answers, ${c.wrongValueOrAction} returned the wrong value or answered when the target called for another action. Preview had ${p.wrongValueOrAction} such errors. The remaining ${c.wrong-c.wrongValueOrAction} in 2.3 returned the expected value but missed a required field. These still count against the original score. The final column identifies the first mismatch.`, '',
      '| Panel | Story | Turn | Category | Expected | Returned | Preview | Mismatch |', '| --- | --- | ---: | --- | --- | --- | --- | --- |');
    const outcome = a => a.action === 'ANSWER' ? values(a).join(', ') : a.action;
    for (const r of bad) {
      lines.push(`| ${title(r.panel)} | ${r.story} | ${r.turn} | ${category(r)} | ${outcome(r.gold)} | ${outcome(r.candidate)} | ${outcome(r.preview)} | ${mismatch(r.gold,r.candidate)} |`);
    }
  }
  lines.push('', '## Changes in exactness', '');
  const losses = rows.filter(r => r.preview.exact && !r.candidate.exact);
  const issueCounts = Object.entries(Object.groupBy(losses,issue)).map(([key,g]) => g.length+' ('+key+')');
  if (losses.length) lines.push(`The ${losses.length} regressions break down into ${issueCounts.join(', ')}.`, '');
  const changed = rows.filter(r => r.preview.exact !== r.candidate.exact);
  if (!changed.length) lines.push('No turn changed exactness.');
  else {
    lines.push('The last column names the error the losing version made.', '',
      '| Panel | Story | Turn | Category | Change | Error |', '| --- | --- | ---: | --- | --- | --- |');
    for (const r of changed) {
      const gain = r.candidate.exact;
      lines.push(`| ${title(r.panel)} | ${r.story} | ${r.turn} | ${category(r)} | ${gain?'gain':'loss'} | ${issue(gain?{gold:r.gold,candidate:r.preview}:r)} |`);
    }
  }
  lines.push('', '## Scoring and replay', '',
    'Exactness requires the gold action, the same set of values, any required subject and relation, all requested clarification candidates, and the same supporting sentence numbers. The comparison uses the archived Preview records from the five 2.2 extra traces. The 2.3 worker receives only passages and questions. The raw records preserve both predictions, the gold turn, the passage, and the evidence used to score 2.3.',
    '',
    'Run `node regression.cjs --verify` to check both scores, the pinned historical transcript, the source hashes and this report from the saved files. In a full checkout, `node regression.cjs --preflight` also replays the 2.2 Preview runtime. Run `node regression.cjs` to regenerate results from the five older panels and the local 2.3 runtime. The summary is in `results/regression.json` and the five compressed line-delimited traces are in `results/regression-*.jsonl.gz`.','','');
  return lines.join('\n').trimEnd() + '\n';
}

async function main() {
  const flag = process.argv.slice(2).find(f=>f!=='--routed');
  assert.ok(process.argv.length <= 4 && [undefined,'--preflight','--verify'].includes(flag),
    'Usage: node regression.cjs [--preflight|--verify]');
  const verify = flag === '--verify', preflight = flag === '--preflight';
  const manifest = verify ? null : JSON.parse(digest(old+'/results/extension.json',baselineHash));
  if (manifest) assert.equal(manifest.preview,previewHash);
  if (preflight) {
    const build = JSON.parse(read(old+'/results/preview-build.json'));
    assert.equal(build.sha,previewHash);
    for (const [file,hash] of Object.entries(build.sources)) digest(old+'/runs/preview/'+file,hash);
  }
  const report = {preview:previewHash, baseline:baselineHash, transcript:transcriptHash,
    script:sha(read(__filename)), runtime:preflight ? {} : runtimeFiles(), panels:{}};
  const transcript = createHash('sha256');
  const traces = {}, all = [];
  for (const name of Object.keys(panels)) {
    let rows;
    if (verify) {
      traces[name] = read(filename(name));
      rows = decode(traces[name]);
    } else {
      const source = collect(name, manifest.panels[name]);
      rows = source.rows;
      const answers = await predict(source.panel, preflight);
      assert.equal(answers.length,rows.length);
      for (const [i,r] of rows.entries()) {
        const prediction = score(r.gold,answers[i]);
        if (preflight) assert.deepEqual(prediction,r.preview, name+' '+r.story+' turn '+r.turn);
        else r.candidate = prediction;
      }
    }
    checkRows(rows,transcript,preflight);
    if (preflight) {
      console.log(name,rows.length,'Preview turns reproduced');
      continue;
    }
    if (!verify) traces[name] = zlib.gzipSync(rows.map(r => JSON.stringify(r)).join('\n')+'\n',{level:8});
    const summary = summarize(rows);
    report.panels[name] = {...summary, trace:sha(traces[name]),
      categories:Object.fromEntries(Object.entries(Object.groupBy(rows,category)).map(([k,g]) => [k,summarize(g)]))};
    all.push(...rows.map(r => ({...r,panel:name})));
    console.log(name,summary.runs.preview.exact,'->',summary.runs.candidate.exact,'/',summary.turns,
      'gains',summary.gained,'losses',summary.lost,'wrong answers',summary.runs.candidate.wrong);
  }
  assert.equal(transcript.digest('hex'),transcriptHash);
  if (preflight) return;
  assert.deepEqual(runtimeFiles(),report.runtime,'Runtime changed during replay');
  report.total = summarize(all.map(r => ({...r,story:r.panel+'/'+r.story,family:r.panel+'/'+r.family})));
  const markdown = routed?documentResults(report,all).replace(/\b2\.3\b(?!%)/g,'2.3 Routed').replaceAll('node regression.cjs','node regression.cjs --routed'):documentResults(report, all);
  if (verify) {
    assert.deepEqual(report,JSON.parse(read(out+'results/regression.json')));
    assert.equal(markdown,read(out+'REGRESSION.md').toString('utf8').replace(/\r\n/g,'\n'));
    console.log('Verified scores, hashes, and regression report.');
  } else {
    fs.mkdirSync(local('results'),{recursive:true});
    for (const [name,data] of Object.entries(traces)) write(filename(name),data);
    write(out+'results/regression.json',json(report));
    write(out+'REGRESSION.md',markdown);
  }
}
if (isMainThread) main().catch(e => {console.error(e); process.exitCode=1;});
else infer(workerData).then(rows => parentPort.postMessage(rows));
