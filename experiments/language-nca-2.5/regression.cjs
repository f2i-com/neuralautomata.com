/* Exposed regression questions. Rebuild with sibling 2.4 or replay the local archive with --verify. */
'use strict';
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const path = require('node:path');
const {gunzipSync} = require('node:zlib');
const assert = require('node:assert/strict');
const {Worker, isMainThread, workerData, parentPort} = require('node:worker_threads');

const previous = '../language-nca-2.4/';
const output = path.join(__dirname, 'results/regression.json');
const sizes = {events24:704, examples:73, events23:704, legacy:1370};
const unique = xs => [...new Set(xs)].sort();
const nums = xs => [...new Set(xs)].sort((a,b) => a-b);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const read = file => fs.readFileSync(path.resolve(__dirname, previous, file));
const lines = name => gunzipSync(read('results/'+name+'.jsonl.gz')).toString('utf8').trimEnd().split('\n').map(JSON.parse);

function oldPanels() {
  const docs = [];
  for (const set of ['panel','stress','reserve','examples']) {
    const dir = {reserve:'reserve', examples:'tests'}[set] || 'independent';
    const rows = JSON.parse(read(dir+'/'+set+'.json'));
    rows.forEach(({id,text,turns}, i) => docs.push({
      group:set==='examples'?'examples':'events24', set, id:id||String(i+1), text, turns
    }));
  }
  for (const name of ['events','blind','stress','conversation','travel','archive']) {
    const events = name==='events';
    let doc;
    for (const r of lines('regression-'+name)) {
      const set = events ? r.set : name;
      const id = events ? r.id : r.story;
      const text = events ? r.text : r.passage;
      if (!doc || doc.id!==id || doc.set!==set) {
        doc = {group:events?'events23':'legacy', set, id, text, turns:[]};
        docs.push(doc);
      }
      assert.equal(doc.text,text);
      if (!events) assert.equal(r.turn,doc.turns.length+1);
      doc.turns.push(events ? {question:r.question, category:r.category, ...r.gold} : r.gold);
    }
  }
  return docs;
}

// Each runtime installs globals. Use separate workers and send only passage and question strings.
async function infer({runtime, inputs}) {
  const dispatch = await require(runtime).start();
  const answers = [];
  for (const {text,questions} of inputs) {
    const {doc} = await dispatch({type:'read', text});
    const facts = new Map(doc.facts.map(f => [f.id,f]));
    for (const question of questions) {
      const {answer:a} = await dispatch({type:'ask', question, reader:'graph', mode:'conversation'});
      const sentences = nums(a.evidence.map(id => {
        const n = facts.get(id)?.source?.sentence;
        assert(Number.isInteger(n) && n>0 && n<=doc.sentences.length, 'Invalid citation '+id);
        return n;
      }));
      answers.push({action:a.action, values:unique(a.values), sentences,
        subject:a.subject, relation:a.relation, candidates:a.candidates || []});
    }
  }
  parentPort.postMessage(answers);
}

async function run(docs, runtime) {
  const inputs = docs.map(d => ({text:d.text,questions:d.turns.map(t=>t.question)}));
  const rows = await new Promise((resolve,reject) => {
    const w = new Worker(__filename, {workerData:{runtime,inputs}});
    w.once('message',resolve);
    w.once('error',reject);
    w.once('exit',code => reject(Error('Reader exited early with code '+code)));
  });
  assert.equal(rows.length, inputs.reduce((n,d) => n+d.questions.length,0));
  return rows;
}

// Preserve each historical contract. Only the 2.3 events normalized case and Unicode.
// Older conversation panels can also specify the subject, relation or clarification choices.
function score(group,g,p) {
  const canonical = xs => unique(group==='events23' ? xs.map(x=>x.normalize('NFC').toLowerCase()) : xs);
  const expected = g.values || (g.value ? [g.value] : []);
  const action = g.action===p.action;
  const values = same(canonical(expected),canonical(p.values));
  const evidence = same(nums(g.sentences),p.sentences);
  const context = (!g.subject || p.subject===g.subject) && (!g.relation || p.relation===g.relation)
    && (g.candidates || []).every(x=>p.candidates.includes(x));
  const content = action && values && context;
  return {action,values,evidence,content,exact:content && evidence};
}

function record(group,g,p) {
  const {action,values,sentences} = p;
  const a = {action,values,sentences};
  if (g.subject) a.subject = p.subject;
  if (g.relation) a.relation = p.relation;
  if (g.candidates) a.candidates = p.candidates;
  a.exact = score(group,g,a).exact;
  return a;
}

function compare(docs) {
  const turns = docs.flatMap(d=>d.turns);
  function counts(key) {
    const total = {action:0,values:0,evidence:0,content:0,exact:0,
      complete:docs.filter(d=>d.turns.every(t=>t[key].exact)).length,
      wrongAnswers:0,falseAssertions:0,misses:0,evidenceOnly:0};
    for (const {gold,[key]:p} of turns) {
      const s = score(docs[0].group,gold,p);
      assert.equal(s.exact,p.exact);
      for (const metric in s) total[metric] += Number(s[metric]);
      total.wrongAnswers += Number(p.action==='ANSWER' && !s.content);
      total.falseAssertions += Number(p.action==='ANSWER' && gold.action==='UNKNOWN');
      total.misses += Number(p.action!=='ANSWER' && gold.action==='ANSWER');
      total.evidenceOnly += Number(s.content && !s.exact);
    }
    return total;
  }
  const main24 = counts('main24'), reader25 = counts('reader25');
  const n = test => turns.filter(t=>test(t.main24,t.reader25)).length;
  const gained = n((a,b)=>!a.exact && b.exact), lost = n((a,b)=>a.exact && !b.exact);
  assert.equal(main24.exact+gained-lost,reader25.exact);
  return {passages:docs.length, turns:turns.length, main24, reader25, gained, lost,
    changed:{action:n((a,b)=>a.action!==b.action),values:n((a,b)=>!same(a.values,b.values)),
      evidence:n((a,b)=>!same(a.sentences,b.sentences)),any:n((a,b)=>!same(a,b))}};
}

function checkMain(docs,predictions) {
  const reference = lines('main');
  let i = 0;
  for (const d of docs.filter(d=>d.group==='events24'||d.group==='examples')) {
    for (const g of d.turns) {
      const p = record(d.group,g,predictions[i]);
      if (d.group==='events24') {
        const r = reference[i];
        assert.deepEqual([d.set,d.id,g.question,p.action,p.values,p.sentences,p.exact],
          [r.set,r.id,r.question,r.action,unique(r.values),nums(r.sentences),r.correct]);
      } else assert(p.exact, '2.4 main must pass the local examples');
      i++;
    }
  }
  assert.equal(i,sizes.events24+sizes.examples);
  console.log('Validated 2.4 main against its 704 archived results and 73 local examples.');
}

async function main() {
  const flag = process.argv[2];
  assert(process.argv.length<=3 && [undefined,'--verify','--preflight'].includes(flag),
    'Usage: node regression.cjs [--verify|--preflight]');
  const stored = flag==='--verify' ? JSON.parse(fs.readFileSync(output)) : null;
  const docs = stored ? stored.documents.map(d=>({...d,
    turns:d.turns.map(({question,category,gold})=>({question,category,...gold}))})) : oldPanels();
  for (const [group,size] of Object.entries(sizes)) {
    const rows = docs.filter(d=>d.group===group);
    assert.equal(rows.reduce((sum,d)=>sum+d.turns.length,0),size);
    assert.equal(new Set(rows.map(d=>d.set+'/'+d.id)).size,rows.length);
  }
  const baseline = stored ? stored.documents.flatMap(d=>d.turns.map(t=>t.main24))
    : await run(docs,previous+'runtime.cjs');
  if (!stored) checkMain(docs,baseline);
  let i = 0;
  const documents = docs.map(d=>({...d, turns:d.turns.map(({question,category,...gold})=>({
    question,category,gold,main24:record(d.group,gold,baseline[i++])
  }))}));
  // Pin inputs, labels and outputs together so offline verification also checks the archived baseline.
  const digest = createHash('sha256').update(JSON.stringify(documents)).digest('hex');
  assert.equal(digest,'ab0b5b278b8e141b9f04e2ba94e9db10aa6c5f24195f8c26f9e20d563a8172ab',
    'Regression inputs, labels or 2.4 main predictions changed');
  if (flag==='--preflight') {
    for (const group of Object.keys(sizes)) {
      const rows = documents.filter(d=>d.group===group).flatMap(d=>d.turns);
      console.log(group,rows.filter(t=>t.main24.exact).length, '/', rows.length);
    }
    return;
  }
  const candidate = await run(docs,'./viewer/runtime.cjs');
  i = 0;
  for (const d of documents) for (const t of d.turns)
    t.reader25 = record(d.group,t.gold,candidate[i++]);
  const summary = {};
  for (const group of Object.keys(sizes)) {
    const rows = documents.filter(d=>d.group===group);
    const sets = {};
    for (const set of new Set(rows.map(d=>d.set))) sets[set] = compare(rows.filter(d=>d.set===set));
    const total = compare(rows);
    summary[group] = {total,sets};
    console.log(group,total.main24.exact,'->',total.reader25.exact,'/',total.turns,
      'gains',total.gained,'losses',total.lost,'changed outputs',total.changed.any);
  }
  // One document per line keeps the complete paired record readable and compact.
  const header = {baseline:'2.4 main',candidate:'2.5 viewer',summary};
  if (stored) {
    const {documents:archived,...metadata} = stored;
    documents.forEach((d,index)=>d.turns.forEach((t,j)=>assert.deepEqual(
      JSON.parse(JSON.stringify(t)), archived[index].turns[j],
      'Changed prediction for '+d.group+'/'+d.set+'/'+d.id+' turn '+(j+1))));
    assert.deepEqual(header,metadata,'Regression summary changed');
    console.log('Verified all 2.5 predictions and paired scores against the archived 2.4 main baseline.');
  } else {
    const prefix = JSON.stringify(header,null,2).slice(0,-2);
    fs.mkdirSync(path.dirname(output),{recursive:true});
    fs.writeFileSync(output,prefix+',\n  "documents": [\n'+
      documents.map(d=>'    '+JSON.stringify(d)).join(',\n')+'\n  ]\n}\n');
  }
}

if (isMainThread) main().catch(e=>{console.error(e);process.exitCode=1;});
else infer(workerData).catch(e=>{throw e;});
