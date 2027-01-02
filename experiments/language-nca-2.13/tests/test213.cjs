'use strict';
// Comprehensive unit, indexing, shortlist recall, contrastive negative-memory,
// correction-locality, undo, restart-rebuild, complete forgetLesson zero-ghost,
// and owner/workspace isolation tests for Language NCA 2.13.
const test = require('node:test');
const assert = require('node:assert/strict');
const {start213, respond213, Index213, ChatMeaning213} = require('../chat/runtime213.cjs');

test('Index213 quantisation fidelity and O(1) add/update/remove/zero-scrub', () => {
  const idx = new Index213({k: 8});
  const p1 = 'The sourdough starter doubled cleanly on the kitchen counter.';
  const p2 = 'A sudden hailstorm cracked two panes on the greenhouse roof.';
  const p3 = 'Good morning, just back from swimming lengths at the lido!';

  const e1 = ChatContext.encode(p1);
  const e2 = ChatContext.encode(p2);
  const q1 = Index213.quantise(e1.vector);
  const q2 = Index213.quantise(e2.vector);
  const floatCos = ChatContext.dot(e1.vector, e2.vector);
  const int8Cos = Index213.dotInt8(q1.q, q2.q, 0) * q1.scale * q2.scale;
  assert.ok(Math.abs(floatCos - int8Cos) < 0.015, `Expected int8 cosine close to float (${floatCos} vs ${int8Cos})`);

  idx.upsertLesson({id: 'l1', phrase: p1, primary: 'celebrate', scope: 'event', meanings: []});
  idx.upsertLesson({id: 'l2', phrase: p2, primary: 'empathise', scope: 'event', meanings: []});
  idx.upsertLesson({id: 'l3', phrase: p3, primary: 'greet', scope: 'event', meanings: []});
  assert.equal(idx.activeCount, 3);
  assert.equal(idx.posSlab.count, 3);

  // Shortlist finds paraphrase of l1 at rank 1
  const sl = idx.shortlist('My sourdough culture doubled nicely on the counter.');
  assert.equal(sl.candidates[0].lesson.id, 'l1');

  // Remove earliest lesson l1 -> swap-with-last compacts & zero-fills vacated slot!
  assert.equal(idx.removeLesson('l1'), true);
  assert.equal(idx.activeCount, 2);
  assert.equal(idx.has('l1'), false);
  assert.equal(idx.exactMap.has(Continual.key(p1)), false);
  for (const [, set] of idx.inverted.entries()) {
    assert.equal(set.has('l1'), false, 'No inverted bucket may retain forgotten lesson ID');
  }
  const audit = idx.canonicalAudit();
  assert.equal(audit.tailNonZero, 0, 'Vacated Int8 slab bytes must be strictly zero-filled');

  // Clean rebuild without l1 matches canonical audit exactly
  const clean = new Index213({k: 8}).rebuild([
    {id: 'l2', phrase: p2, primary: 'empathise', scope: 'event', meanings: []},
    {id: 'l3', phrase: p3, primary: 'greet', scope: 'event', meanings: []}
  ]);
  assert.deepEqual(audit, clean.canonicalAudit());
});

test('12 -> 13 cliff: shortlist_213 retains lesson #1 while recent_12 drops it', async () => {
  const lessons = [
    {id: 'target-1', phrase: 'My honey rye bread came out crisp and golden today!', primary: 'celebrate', scope: 'event', meanings: []}
  ];
  const fillerPhrases = [
    'The corner hardware shop closes early on Wednesdays.',
    'My handmade stoneware mug survived the bisque kiln.',
    'Good morning from the harbour stone jetty!',
    'Time to dash because my ferry boards in five minutes, bye!',
    'Late frost nipped my tender balcony herbs overnight.',
    'I keep spare linen napkins in the oak sideboard.',
    'Our border collie mastered the recall whistle today!',
    'A punctured rear tyre left me walking three miles home.',
    'Hey there, just back from the Saturday farmers market!',
    'I am shutting my sketchbook for the night, goodnight!',
    'The climbing jasmine arch perfumed the whole courtyard!',
    'The municipal swimming pool reserves two slow lanes at noon.'
  ];
  for (let i = 0; i < 12; i++) {
    lessons.push({id: `fill-${i + 1}`, phrase: fillerPhrases[i], primary: 'acknowledge', scope: 'event', meanings: []});
  }
  assert.equal(lessons.length, 13);

  const probe = 'Today my honey rye loaf baked crisp and golden!';
  const idx = new Index213({k: 16}).rebuild(lessons);
  const adaptive = Continual.empty();
  Continual.refresh({adaptive, lessons, patterns: []}, {social: [], language: []});
  const baseState = {
    history: [], memories: [], patterns: [],
    profile: ChatProfiles.presets[0],
    lessons, adaptive, index: idx
  };

  const r12 = respond213(baseState, {message: probe, strategy: 'recent_12'});
  const s213 = respond213(baseState, {message: probe, strategy: 'shortlist_213'});
  const full = respond213(baseState, {message: probe, strategy: 'full_scan'});

  // Lesson #1 is completely invisible to recent_12 at N=13!
  assert.equal(r12.plan.adapter.meaning.candidateIds.includes('target-1'), false);
  assert.equal(r12.plan.adapter.used, false);

  // shortlist_213 and full_scan both find and activate target-1!
  assert.equal(s213.plan.adapter.meaning.candidateIds.includes('target-1'), true);
  assert.equal(s213.plan.adapter.used, true);
  assert.equal(s213.plan.adapter.sourceId, 'target-1');
  assert.equal(full.plan.adapter.used, true);
  assert.equal(full.plan.adapter.sourceId, 'target-1');
});

test('Contrastive negative memory prevents broadening while keeping sibling lessons local', async () => {
  const memory = new Map();
  const sidecar = new Map();
  const app = await start213({memory, sidecar});
  const d = app.dispatch;
  try {
    // Two thematically adjacent lessons (tea preference vs coffee celebration)
    const sA = await d({type: 'lesson', lesson: {phrase: 'I prefer drinking jasmine tea in the afternoon.', primary: 'acknowledge'}});
    const idA = sA.lessons[0].id;
    const sB = await d({type: 'lesson', lesson: {phrase: 'I found a wonderful loose-leaf peppermint tea tin!', primary: 'celebrate'}});
    const idB = sB.lessons[1].id;

    // Add positive + negative paired examples ONLY to Lesson A
    await d({type: 'teachMeaning', id: idA, text: 'Jasmine tea is my favourite afternoon brew.', same: true});
    await d({type: 'teachMeaning', id: idA, text: 'I prefer drinking peppermint tea in the afternoon.', same: false});
    await d({type: 'teachMeaning', id: idA, text: 'I prefer drinking chamomile tea in the afternoon.', same: false});
    await d({type: 'teachMeaning', id: idA, text: 'I prefer drinking oolong tea in the afternoon.', same: false});

    // Unseen positive paraphrase of Lesson A still fires Lesson A
    await d({type: 'new'});
    let res = await d({type: 'ask', message: 'A warm cup of jasmine tea is my afternoon preference.', semantic: true});
    let ans = res.history.at(-1);
    assert.equal(ans.plan.adapter.used, true);
    assert.equal(ans.plan.adapter.sourceId, idA);

    // Unseen negative foil for Lesson A (hibiscus tea!) is withheld by contrastive negative memory!
    await d({type: 'new'});
    res = await d({type: 'ask', message: 'I prefer drinking hibiscus tea in the afternoon.', semantic: true});
    ans = res.history.at(-1);
    assert.equal(ans.plan.adapter.used, false);

    // Sibling Lesson B (peppermint tea!) is COMPLETELY unaffected by Lesson A's negative foil!
    await d({type: 'new'});
    res = await d({type: 'ask', message: 'I discovered a fantastic tin of loose-leaf peppermint tea!', semantic: true});
    ans = res.history.at(-1);
    assert.equal(ans.plan.adapter.used, true);
    assert.equal(ans.plan.adapter.sourceId, idB);
    assert.equal(ans.primary, 'celebrate');
  } finally {
    app.close();
  }
});

test('Stateful undo, changeLesson, removeMeaning, restart rebuild, isolation, and complete forgetLesson', async () => {
  const memory = new Map();
  const sidecar = new Map();
  let app = await start213({memory, sidecar});
  let d = app.dispatch;

  const p1 = 'My honey rye bread came out crisp and golden today!';
  const p2 = 'Hello! I just arrived at the harbour bookshop cafe.';
  const para1 = 'Today my honey rye loaf baked crisp and golden!';

  const s1 = await d({type: 'lesson', lesson: {phrase: p1, primary: 'celebrate'}});
  const id1 = s1.lessons[0].id;
  const s2 = await d({type: 'lesson', lesson: {phrase: p2, primary: 'greet'}});
  const id2 = s2.lessons[1].id;

  // Add paired positive + negative example to lesson 1
  await d({type: 'teachMeaning', id: id1, text: 'The honey rye bread turned out wonderfully crusty today!', same: true});
  const withNeg = await d({type: 'teachMeaning', id: id1, text: 'My sourdough white bread came out crisp and golden today!', same: false});
  const negId = withNeg.lessons.find(l => l.id === id1).meanings.find(m => !m.same).id;

  // Verify owner/workspace/temporary isolation
  for (const other of [{owner: 'guest'}, {workspace: 'other'}, {temporary: true}]) {
    assert.equal((await d({type: 'load', ...other})).lessons.length, 0);
    await assert.rejects(d({type: 'removeMeaning', id: id1, exampleId: negId, ...other}));
  }

  // Verify changeLesson + undo restores prior action & index state
  const changed = await d({type: 'changeLesson', id: id1, primary: 'acknowledge'});
  const id1v2 = changed.lessons.at(-1).id;
  await d({type: 'new'});
  let ask = await d({type: 'ask', message: para1, semantic: true});
  assert.equal(ask.history.at(-1).primary, 'acknowledge');
  assert.equal(ask.history.at(-1).plan.adapter.sourceId, id1v2);

  // Undo changeLesson -> reverts to celebrate and re-indexes id1 cleanly
  await d({type: 'undo', id: id1v2});
  await d({type: 'new'});
  ask = await d({type: 'ask', message: para1, semantic: true});
  assert.equal(ask.history.at(-1).primary, 'celebrate');
  assert.equal(ask.history.at(-1).plan.adapter.sourceId, id1);

  // Audit before restart
  const preRestartAudit = await d({type: 'indexAudit'});
  app.close();

  // Restart with same memory + sidecar -> Index213 rebuilds deterministically!
  app = await start213({memory, sidecar});
  d = app.dispatch;
  const postRestartAudit = await d({type: 'indexAudit'});
  assert.deepEqual(postRestartAudit, preRestartAudit);

  // Verify negative example still active after restart, then removeMeaning restores match
  await d({type: 'new'});
  let negCheck = await d({type: 'ask', message: 'My sourdough white bread came out crisp and golden today!', semantic: true});
  assert.equal(negCheck.history.at(-1).plan.adapter.used, false);
  await d({type: 'removeMeaning', id: id1, exampleId: negId});

  // Complete forgetLesson on id1 -> zero leftover ghosts anywhere!
  await d({type: 'forgetLesson', id: id1});
  const afterForgetAudit = await d({type: 'indexAudit'});
  assert.equal(afterForgetAudit.activeLessons, 1);
  assert.equal(afterForgetAudit.posVectors, 1);
  assert.equal(afterForgetAudit.negVectors, 0);
  assert.equal(afterForgetAudit.tailNonZero, 0);
  assert.equal(afterForgetAudit.entries[0].id, id2);

  // Neither exact phrase nor paraphrase of forgotten lesson may fire
  await d({type: 'new'});
  let ghostExact = await d({type: 'ask', message: p1, semantic: true});
  assert.equal(ghostExact.history.at(-1).plan.adapter.used, false);
  await d({type: 'new'});
  let ghostPara = await d({type: 'ask', message: para1, semantic: true});
  assert.equal(ghostPara.history.at(-1).plan.adapter.used, false);

  // Restart after forgetLesson -> compare against clean instance that never saw id1
  app.close();
  app = await start213({memory, sidecar});
  const postForgetRestartAudit = await app.dispatch({type: 'indexAudit'});
  assert.equal(postForgetRestartAudit.activeLessons, 1);
  assert.equal(postForgetRestartAudit.entries[0].phrase, p2);
  app.close();

  const cleanApp = await start213({memory: new Map(), sidecar: new Map()});
  await cleanApp.dispatch({type: 'lesson', lesson: {phrase: p2, primary: 'greet'}});
  const cleanAudit = await cleanApp.dispatch({type: 'indexAudit'});
  // Compare everything except random UUIDs
  const stripIds = a => ({
    ...a,
    entries: a.entries.map(e => ({
      ...e, id: '<id>',
      posVecs: e.posVecs.map(v => ({...v, k: '<k>'})),
      negVecs: e.negVecs.map(v => ({...v, k: '<k>'}))
    }))
  });
  assert.deepEqual(stripIds(postForgetRestartAudit), stripIds(cleanAudit));
  cleanApp.close();
});

test('Supports up to 6 positive and 6 negative examples per lesson (12 total) cleanly', async () => {
  const app = await start213({memory: new Map(), sidecar: new Map()});
  const d = app.dispatch;
  try {
    const s = await d({type: 'lesson', lesson: {phrase: 'I prefer drinking jasmine tea in the afternoon.', primary: 'acknowledge'}});
    const id = s.lessons[0].id;
    const pos = [
      'Jasmine tea is my favourite afternoon brew.',
      'In the afternoons I like having a cup of jasmine tea.',
      'My afternoon choice is always jasmine tea.',
      'I enjoy sipping jasmine tea during the afternoon.',
      'A warm cup of jasmine tea is my afternoon preference.',
      'When afternoon comes around, jasmine tea is what I reach for.'
    ];
    const neg = [
      'I prefer drinking peppermint tea in the afternoon.',
      'I prefer drinking chamomile tea in the afternoon.',
      'I prefer drinking oolong tea in the afternoon.',
      'I prefer drinking rooibos tea in the afternoon.',
      'I prefer drinking hibiscus tea in the afternoon.',
      'I prefer drinking nettle tea in the afternoon.'
    ];
    for (const p of pos) await d({type: 'teachMeaning', id, text: p, same: true});
    for (const n of neg) await d({type: 'teachMeaning', id, text: n, same: false});
    const stats = await d({type: 'indexStats'});
    assert.equal(stats.activeLessons, 1);
    assert.equal(stats.posVectors, 7); // 1 anchor + 6 positive
    assert.equal(stats.negVectors, 6); // 6 negative
    await assert.rejects(d({type: 'teachMeaning', id, text: 'I prefer drinking fennel tea in the afternoon.', same: false}), /max 6/);
  } finally {
    app.close();
  }
});
