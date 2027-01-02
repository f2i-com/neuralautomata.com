// Run from any directory with the two pinned TXT editions in kit/runs.
// node tests/novels.cjs [--verify]
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {isDeepStrictEqual: same} = require('node:util');
const {fixture} = require('../kit/books.cjs');
const {books, questions} = require('../kit/rubric.json');
const previous = require('../baseline/novels.json');
const {start} = require('../book/runtime.cjs');
const output = path.join(__dirname, 'novels.json');
const verify = process.argv.includes('--verify');
const key = ({bookId, revision}) => ({bookId, revision});
const interval = ({start, end}) => [start, end];
const span = ({chapter, paragraph, start, end}) => ({chapter, paragraph, start, end});
const total = (rows, predicate) => rows.filter(predicate).length;

async function load(dispatch, title, text) {
  const meta = await dispatch({type:'importBook', title, text});
  assert.ok(meta.complete, title + ' failed to import');
  async function ask(question, limit = meta.committed, session = 'novels', mode = 'combined') {
    const request = {...key(meta), limit};
    const r = await dispatch({...request, type:'askBook', question, session, mode});
    assert.deepEqual(key(r), key(meta));
    assert.equal(r.limit, limit);
    assert.ok(['ANSWER','UNKNOWN','CLARIFY'].includes(r.action), question);
    if (r.action === 'ANSWER') {
      assert.ok(r.values.length && r.evidence.length && r.claims.length, question);
    } else {
      assert.equal(r.values.length + r.evidence.length + r.claims.length, 0, question);
    }
    for (const c of r.claims) {
      assert.ok(c.evidence.length && c.evidence.every(p => r.evidence.some(e => same(span(e), span(p)))),
                'Unsupported claim for ' + question);
    }
    for (const p of [...r.evidence, ...r.top, ...(r.lead ? [r.lead] : [])]) {
      assert.ok(p.chapter >= 1 && p.chapter <= limit && p.end > p.start, question);
      const opened = await dispatch({...request, type:'openEvidence', start:p.start, end:p.end});
      assert.equal(opened.chapter, p.chapter);
      assert.ok(opened.quote === text.slice(p.start, p.end), 'Citation changed for ' + question);
    }
    return r;
  }
  return {meta, ask};
}

// Retention checks use recorded answers, separate from the rubric action and anchor checks.
// Keep the source text, quotations, machine timings and session identifiers out of the report.
function compare(old, current, limit) {
  return {
    question:old.question, limit, action:current.action, values:current.values,
    reason:current.reason, evidence:current.evidence.map(span), claimCount:current.claims.length,
    previous:{action:old.action, values:old.values},
    retained:old.action === current.action && same(old.values, current.values),
    sameEvidence:same(old.evidence.map(span), current.evidence.map(span)),
    sameText:current.text === old.text
  };
}

async function conversation(dispatch, {meta, ask}, prior, text) {
  const session = 'proposal';
  const turns = [];
  assert.deepEqual(prior.map(r => r.limit), [34, 61, 61]);
  for (const [i, old] of prior.entries()) {
    const r = await ask(old.question, old.limit, session);
    if (i === 0) assert.equal(r.action, 'UNKNOWN');
    if (i === 1) assert.deepEqual(r.values, ['Mr. Darcy']);
    if (i === 2) {
      assert.ok(r.text.includes('Wickham'));
      assert.equal(r.claims.length, 3);
      assert.ok(r.evidence.every(p => p.chapter === 34));
    }
    turns.push(compare(old, r, old.limit));
  }

  // The same pronouns lose their referents in another session or at an earlier cutoff.
  const question = prior[2].question;
  const other = await ask(question, 61, 'new-session');
  assert.notEqual(other.action, 'ANSWER', 'Referents carried across sessions');
  const earlier = await ask(question, 34, session);
  assert.notEqual(earlier.action, 'ANSWER', 'Referents carried across reading limits');
  const late = turns[1].evidence.find(p => p.chapter > 34);
  assert.ok(late);
  const open = {...key(meta), type:'openEvidence', start:late.start, end:late.end};
  await assert.rejects(dispatch({...open, limit:34}), {code:'INVALID_OFFSETS'});
  // Re-establish the referent, then rename the in-memory edition without changing its prose.
  assert.equal((await ask(prior[1].question, 61, session)).action, 'ANSWER');
  const revised = await dispatch({type:'reviseBook', ...key(meta), title:'Revised Austen', text});
  assert.equal(revised.revision, meta.revision + 1);
  const stale = {...key(meta), limit:61};
  await assert.rejects(dispatch({...open, ...stale}), {code:'STALE_REVISION'});
  await assert.rejects(dispatch({...stale, type:'askBook', session, question}), {code:'STALE_REVISION'});
  const changed = await dispatch({...key(revised), type:'askBook', session, question, limit:61});
  assert.notEqual(changed.action, 'ANSWER', 'Referents carried across revisions');
  assert.deepEqual([changed.values, changed.evidence], [[], []]);
  return {
    conversation:turns,
    guards:{freshSession:other.action, lowerLimit:earlier.action, afterRevision:changed.action,
            futureCitationBlocked:true,
            staleCitationBlocked:true, staleQuestionBlocked:true}
  };
}

async function examine(name, dispatch) {
  const old = previous[name];
  const {plain, text, probes, natural} = fixture(name);
  const marked = await load(dispatch, name + ' markers', text);
  const markers = [];
  assert.equal(probes.length, 5);
  for (const [i, probe] of probes.entries()) {
    const r = await marked.ask(probe.question);
    const spans = r.evidence.map(interval);
    assert.equal(r.action, probe.action, probe.question);
    assert.deepEqual(r.values, probe.values, probe.question);
    assert.deepEqual(spans, probe.spans, probe.question);
    assert.equal(probe.question, old.markers[i].question);
    assert.deepEqual(r.values, old.markers[i].values);
    assert.deepEqual(spans, old.markers[i].spans);
    const reset = await marked.ask(probe.question, marked.meta.committed, 'last-chapter', 'reset');
    markers.push({question:probe.question, values:r.values, spans, reset:reset.action,
                  resetValues:reset.values, resetExact:reset.action === probe.action &&
                    same(reset.values, probe.values) && same(reset.evidence.map(interval), probe.spans)});
  }
  const book = await load(dispatch, name, plain);
  const {meta, ask} = book;
  assert.equal(meta.committed, books[name].chapters);
  assert.equal(meta.hash, books[name].sha256);
  assert.equal(meta.hash, old.hash);
  assert.deepEqual(natural, old.natural.map(t => t.question));
  const result = {hash:meta.hash, chapters:meta.committed, markers, natural:[], review:[]};
  for (const t of old.natural) {
    const r = await ask(t.question);
    result.natural.push(compare(t, r, meta.committed));
  }
  const prompts = questions.filter(t => t.book === name);
  assert.deepEqual(prompts.map(t => t.id), old.review.map(t => t.id));
  for (const [i, t] of prompts.entries()) {
    const prior = old.review[i];
    assert.equal(prior.question, t.question);
    assert.equal(prior.limit, t.throughChapter);
    const r = await ask(t.question, t.throughChapter);
    const overlap = t.anchors.map(a => r.evidence.some(e => e.start === a.start && e.end === a.end));
    result.review.push({id:t.id, ...compare(prior, r, t.throughChapter), expectedAction:t.action, overlap});
  }
  if (name === 'austen') Object.assign(result, await conversation(dispatch, book, old.conversation, plain));
  return result;
}

async function main() {
  const {dispatch} = await start({indexedDB:null});
  const alice = await examine('alice', dispatch);
  const austen = await examine('austen', dispatch);
  const combined = field => [...alice[field], ...austen[field]];
  const markers = combined('markers'), review = combined('review'), natural = combined('natural');
  const retention = rows => ({n:rows.length, actionAndValues:total(rows, r => r.retained),
                             evidence:total(rows, r => r.sameEvidence), text:total(rows, r => r.sameText)});
  const summary = {
    markers:{exact:markers.length, resetExact:total(markers, r => r.resetExact)},
    review:{...retention(review), rubricActions:total(review, r => r.action === r.expectedAction)},
    natural:retention(natural), conversation:retention(austen.conversation)
  };
  console.log('Novel regressions vs 2.5', summary);
  for (const r of [...natural, ...review, ...austen.conversation]) {
    if (!r.retained) console.log(r.id || 'Prompt', r.question, r.previous, '=>', r.action, r.values);
  }
  assert.deepEqual(alice.review.find(t => t.id === 'A02').values, ['White Rabbit']);
  assert.deepEqual(alice.natural.find(t => t.question === 'Who does Alice follow?').values, ['White Rabbit']);
  assert.deepEqual(austen.natural.find(t => t.question === 'Where does Mr. Darcy live?').values, ['Pemberley']);
  assert.equal(austen.natural.find(t => t.question === 'Where does Darcy live?').action, 'CLARIFY');
  assert.deepEqual([markers.length, review.length, natural.length], [10, 16, 18]);
  for (const r of [...review, ...austen.conversation]) assert.ok(r.retained, 'Changed ' + r.question);
  assert.equal(summary.review.rubricActions, 16);
  const report = {summary, alice, austen};
  if (verify) {
    assert.deepEqual(report, JSON.parse(fs.readFileSync(output, 'utf8')), 'Novel report changed');
    console.log('Verified tests/novels.json');
  } else {
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    console.log('Wrote tests/novels.json');
  }
}

main().catch(e => { console.error(e); process.exitCode = 1; });
