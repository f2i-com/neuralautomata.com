'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {start211, respond211} = require('../chat/runtime211.cjs');
const {cachePath, CODE_SIG} = require('../eval/embed211.cjs');

test('2.11 canonicalNames preserves sentence-initial proper names across arbitrary verbs without false positives on contractions or common words', () => {
  for (const [a, b] of [
    ['Elena beat Farah in straight sets at the park tennis court today.', 'Farah beat Elena in straight sets at the park tennis court today.'],
    ['Sadia taught Callum how to fold paper cranes.', 'Callum taught Sadia how to fold paper cranes.'],
    ['Liam nominated Mei for the volunteer award.', 'Mei nominated Liam for the volunteer award.'],
    ['Enzo watered Freya\'s tomato seedlings while she visited her aunt.', 'Freya watered Enzo\'s tomato seedlings while he visited his aunt.']
  ]) {
    assert.equal(ChatPair211.guardEvent(a, b), 'Different participants or roles', `Must catch role swap: ${a}`);
  }
  // Active -> passive with arbitrary verbs still matches
  assert.equal(
    ChatPair211.guardEvent(
      'Elena beat Farah in straight sets at the park tennis court today.',
      'Farah was beaten by Elena in straight sets at the park tennis court today.'
    ),
    null
  );
  // Contractions & sentence-initial common nouns/adjectives are NOT treated as proper names
  assert.equal(ChatPair211.guardEvent('We finished packing', "We've packed everything"), null);
  assert.equal(ChatPair211.guardEvent('The leaves are falling', 'Foliage is dropping from the trees'), null);
  assert.equal(ChatPair211.guardEvent('A fierce crosswind tore the sail.', 'Strong wind gusts ripped our sail.'), null);
});

test('2.11 extended temporal & directional spans catch month, part-of-day, future horizon, and direction reversals', () => {
  assert.equal(
    ChatPair211.guardEvent('I swam across the bay this morning.', 'I swam across the bay last August.'),
    'Time or occurrence changed'
  );
  assert.equal(
    ChatPair211.guardEvent('Catch you tomorrow, packing up for the afternoon.', 'Catch you tomorrow, packing up for the evening.'),
    'Time or occurrence changed'
  );
  assert.equal(
    ChatPair211.guardEvent("Let's end our chat here and pick it up tomorrow.", "Let's end our chat here and pick it up next week."),
    'Time or occurrence changed'
  );
  assert.equal(
    ChatPair211.guardEvent('I changed my dentist appointment from Monday to Friday.', 'I changed my dentist appointment from Friday to Monday.'),
    'Direction or order changed'
  );
  assert.equal(
    ChatPair211.guardEvent('We decided to postpone the wedding, not cancel it.', 'We decided to cancel the wedding, not postpone it.'),
    'Direction or order changed'
  );
  assert.equal(
    ChatPair211.guardEvent('I moved the trip from York to Leeds.', 'I moved the trip from Leeds to York.'),
    'Direction or order changed'
  );
  assert.equal(
    ChatPair211.guardEvent('I put the empty bottles out for recycling.', 'I put the empty bottles out with the rubbish instead of the recycling.'),
    'Substituted or excluded event'
  );
  // Valid privative "instead of" matching "not" still passes
  assert.equal(
    ChatPair211.guardEvent('We decided to postpone the wedding, not cancel it.', 'We decided to delay the wedding instead of cancelling it.'),
    null
  );
});

test('2.11 contradiction-aware verifier separates open-world opposites and removes high-Dice time-shift penalty', () => {
  const opp = ChatMeaning211.compare(
    'The sourdough loaf rose tall with a crisp golden crust this morning.',
    'The sourdough loaf came out flat, gummy, and pale as clay this morning.',
    ChatContext.encode, {scope: 'event'}
  );
  assert.equal(opp.eventMatch, false, 'Open-world physical opposite must not match');

  const ts = ChatMeaning211.compare(
    'I swept the front porch steps before breakfast this morning.',
    'I swept the front porch steps before breakfast yesterday morning.',
    ChatContext.encode, {scope: 'situation'}
  );
  assert.equal(ts.eventMatch, false, 'Time shift must be withheld in event scope');
  assert.equal(ts.preferenceMatch, true, 'High-overlap time shift must match in situation scope');
  assert.ok(ts.score >= 0.85, `Expected high verifier score on clean time shift, got ${ts.score}`);
});

test('2.11 multi-lesson scope-bleed guard blocks fallback to weaker lesson without breaking opposite-action pairs', async () => {
  const app = await start211({memory: new Map(), scopeMemory: new Map()});
  try {
    await app.dispatch({type: 'lesson', lesson: {phrase: 'Goodnight now, I stitched a loose button back onto my coat tonight.', primary: 'close', scope: 'situation'}});
    await app.dispatch({type: 'lesson', lesson: {phrase: 'Goodnight now, I hemmed my linen trousers before bed tonight.', primary: 'close', scope: 'event'}});
    await app.dispatch({type: 'new'});
    // Under both 2.11 verifier and v29 ablation, vetoed event lesson blocks fallback to weaker situation lesson
    let res = await app.dispatch({type: 'ask', message: 'Goodnight now, I hemmed my linen trousers before bed last night.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, false);
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'Goodnight now, I hemmed my linen trousers before bed last night.', semantic: true, verifier: 'v29', cutoff: 0.54});
    assert.equal(res.history.at(-1).plan.adapter?.used, false);
    assert.match(res.history.at(-1).plan.adapter?.veto || '', /Closer lesson vetoed/i);

    // Opposite-action lessons in the same domain must NOT block each other!
    await app.dispatch({type: 'erase'});
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I passed my driving test today.', primary: 'celebrate', scope: 'event'}});
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I failed my driving test today.', primary: 'empathise', scope: 'event'}});
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I failed my driving exam today.', semantic: true});
    const last = res.history.at(-1);
    assert.equal(last.plan.adapter?.used, true, 'Opposite-action lesson must still fire on valid paraphrase');
    assert.equal(last.plan.adapter?.meaning?.bleedBlocker, null, 'Polarity-vetoed opposite lesson must not trigger bleed blocker');
    assert.equal(last.primary, 'empathise');
  } finally {
    app.close();
  }
});

test('2.11 scope toggling, negative feedback, undo, and persistence across restart are fully reversible', async () => {
  const memory = new Map(), scopeMemory = new Map();
  let app = await start211({memory, scopeMemory});
  try {
    const saved = await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'I missed the express ferry home tonight.', primary: 'empathise'}
    });
    const lesson = saved.lessons[0];
    assert.equal(lesson.scope, 'event');

    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'The fast boat home pulled out before I reached the dock this evening.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, true);
    assert.equal(res.history.at(-1).primary, 'empathise');

    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I missed the express ferry home last night.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, false);
    assert.equal(res.history.at(-1).plan.adapter?.veto, 'Time or occurrence changed');

    const toggled = await app.dispatch({type: 'setLessonScope', id: lesson.id, scope: 'situation'});
    assert.equal(toggled.previousScope, 'event');
    assert.equal(toggled.lessons[0].scope, 'situation');
  } finally {
    app.close();
  }

  // Simulated restart
  app = await start211({memory, scopeMemory});
  try {
    const loaded = await app.dispatch({type: 'load'});
    const lesson = loaded.lessons[0];
    assert.equal(lesson.scope, 'situation');

    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'I missed the express ferry home last night.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, true);

    // Near-miss avoided STILL withheld in situation scope
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I nearly missed the express ferry tonight, but I made it aboard.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, false);

    // Explicit negative feedback & undo
    const marked = await app.dispatch({type: 'teachMeaning', id: lesson.id, text: 'I missed the express ferry home last night.', same: false});
    const exId = marked.lessons[0].meanings[0].id;
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I missed the express ferry home last night.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, false);

    await app.dispatch({type: 'removeMeaning', id: lesson.id, exampleId: exId});
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I missed the express ferry home last night.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, true);

    await app.dispatch({type: 'setLessonScope', id: lesson.id, scope: 'event'});
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I missed the express ferry home last night.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, false);
  } finally {
    app.close();
  }
});

test('2.11 controller honours swapped preferences while enforcing safety, reminders, reviewed facts, and constraints', async () => {
  const app = await start211({memory: new Map(), scopeMemory: new Map()});
  try {
    await app.dispatch({type: 'lesson', lesson: {phrase: 'Good morning from my desk!', primary: 'acknowledge', scope: 'event'}});
    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'Good morning from my desk!', semantic: true});
    assert.equal(res.history.at(-1).primary, 'acknowledge');
    assert.equal(res.history.at(-1).plan.adapter?.used, true);

    // Conditional reminder priority
    await app.dispatch({type: 'lesson', lesson: {phrase: 'The old build got 7 out of 10.', primary: 'celebrate', scope: 'situation'}});
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'The old build got 8 out of 10. If the score drops, ask which test slipped.', semantic: true});
    await app.dispatch({type: 'ask', message: 'I brewed some mint tea.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'The build got 9 out of 10.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0);
    res = await app.dispatch({type: 'ask', message: 'The build got 7 out of 10.', semantic: true});
    assert.equal(res.history.at(-1).primary, 'clarify');
    assert.equal(res.history.at(-1).questionCount, 1);

    // Serious / no-questions priority
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I finished the report.', primary: 'celebrate', scope: 'event'}});
    await app.dispatch({type: 'ask', message: 'Please be serious and no questions.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'I finished the report.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0);
    assert.equal(res.history.at(-1).plan.adapter?.used, false);

    // Reviewed two-hop facts priority
    await app.dispatch({type: 'new'});
    const note = await app.dispatch({type: 'teachText', text: 'Orla trusts Mira. Mira lives in York.'});
    for (const p of note.pending) await app.dispatch({type: 'approve', id: p.id});
    res = await app.dispatch({type: 'ask', message: 'Where does the person Orla trusts live?', semantic: true});
    assert.equal(res.history.at(-1).primary, 'answer');
    assert.equal(res.history.at(-1).text, 'York.');
  } finally {
    app.close();
  }
});

test('2.11 owner isolation, browser-UI compareMeaning signature, cache key, and offline Chat HTML packaging', async () => {
  const memory = new Map(), scopeMemory = new Map();
  const app = await start211({memory, scopeMemory});
  try {
    const a = await app.dispatch({owner: 'alice', type: 'lesson', lesson: {phrase: 'I missed the bus tonight.', primary: 'empathise', scope: 'situation'}});
    assert.equal(a.lessons[0].scope, 'situation');
    const b = await app.dispatch({owner: 'bob', type: 'load'});
    assert.equal(b.lessons.length, 0);

    // Browser UI compareMeaning signature works cleanly
    const cmp = await app.dispatch({
      owner: 'alice', type: 'compareMeaning', revision: a.revision,
      id: a.lessons[0].id, text: 'I missed the bus last night.', scope: 'situation'
    });
    assert.equal(cmp.match, true);
    assert.equal(cmp.eventMatch, false);
    assert.equal(cmp.preferenceMatch, true);
  } finally {
    app.close();
  }

  const p = cachePath(path.join(__dirname, '../eval/val211.json'));
  assert.ok(p.includes(CODE_SIG));
  assert.match(path.basename(p), /^val211-[0-9a-f]{16}-[0-9a-f]{16}\.bin$/);

  // Verify standalone offline Chat HTML exists, uses LanguageNCA-Chat-211, and matches chat-host.mjs format
  const htmlPath = path.join(__dirname, '../chat/Language NCA 2.11 Chat.html');
  assert.ok(fs.existsSync(htmlPath), 'Standalone offline Chat HTML must exist');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('LanguageNCA-Chat-211'), 'Chat HTML must use separate IndexedDB LanguageNCA-Chat-211');
  const m = html.match(/new Blob\(\[(.+?)\],\{type:"text\/javascript"\}\)\);[^\n]*\n([\s\S]*?)<\/script>/);
  assert.ok(m, 'Chat HTML must match tools/chat-host.mjs extraction pattern');
  assert.ok(m[2].includes("new Worker('worker.js')"));
});
