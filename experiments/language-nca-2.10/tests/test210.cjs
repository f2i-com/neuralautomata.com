'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {start210, respond210} = require('../chat/runtime210.cjs');
const {cachePath, CODE_SIG} = require('../eval/embed.cjs');

test('2.10 scope toggling (event vs situation) is local, selective, and reversible across restarts', async () => {
  const memory = new Map(), scopeMemory = new Map();
  let app = await start210({memory, scopeMemory});
  try {
    const saved = await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'I missed the express ferry home tonight.', primary: 'empathise'}
    });
    const lesson = saved.lessons[0];
    assert.equal(lesson.scope, 'event', 'default lesson scope must be strict event identity');

    // Same event paraphrase works in event scope
    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'The fast boat home pulled out before I reached the dock this evening.', semantic: true});
    let reply = res.history.at(-1);
    assert.equal(reply.plan.adapter?.used, true);
    assert.equal(reply.primary, 'empathise');

    // Time shift MUST be withheld in event scope
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I missed the express ferry home last night.', semantic: true});
    reply = res.history.at(-1);
    assert.equal(reply.plan.adapter?.used, false);
    assert.equal(reply.plan.adapter?.veto, 'Time or occurrence changed');

    // Switch scope to 'situation' (reusable preference)
    const toggled = await app.dispatch({type: 'setLessonScope', id: lesson.id, scope: 'situation'});
    assert.equal(toggled.previousScope, 'event');
    assert.equal(toggled.lessons[0].scope, 'situation');
  } finally {
    app.close();
  }

  // Reopen app (simulated restart with same local backing maps)
  app = await start210({memory, scopeMemory});
  try {
    const loaded = await app.dispatch({type: 'load'});
    const lesson = loaded.lessons[0];
    assert.equal(lesson.scope, 'situation', 'scope persists across restart');

    // Time shift now transfers in situation scope
    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'I missed the express ferry home last night.', semantic: true});
    let reply = res.history.at(-1);
    assert.equal(reply.plan.adapter?.used, true);
    assert.equal(reply.primary, 'empathise');

    // Near-miss avoided STILL MUST be withheld even in situation scope!
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I nearly missed the express ferry tonight, but I made it aboard.', semantic: true});
    reply = res.history.at(-1);
    assert.equal(reply.plan.adapter?.used, false);
    assert.match(reply.plan.adapter?.veto || '', /avoided|counterfactual/i);

    // Explicit negative feedback overrides even a matching situation-scope phrase and is reversible
    const marked = await app.dispatch({type: 'teachMeaning', id: lesson.id, text: 'I missed the express ferry home last night.', same: false});
    const exId = marked.lessons[0].meanings[0].id;
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I missed the express ferry home last night.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, false);

    // Undo negative feedback restores match
    await app.dispatch({type: 'removeMeaning', id: lesson.id, exampleId: exId});
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I missed the express ferry home last night.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, true);

    // Revert scope back to 'event' restores strict withholding
    await app.dispatch({type: 'setLessonScope', id: lesson.id, scope: 'event'});
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I missed the express ferry home last night.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter?.used, false);
  } finally {
    app.close();
  }
});

test('2.10 controller honours swapped personal social preferences without violating safety/reminders/facts', async () => {
  const app = await start210({memory: new Map(), scopeMemory: new Map()});
  try {
    // Teach a non-default personal preference: acknowledge quietly on a greeting
    await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'Good morning from my desk!', primary: 'acknowledge', scope: 'event'}
    });
    // Exact phrase must honour acknowledge (not override with generic greet)
    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'Good morning from my desk!', semantic: true});
    assert.equal(res.history.at(-1).primary, 'acknowledge');
    assert.equal(res.history.at(-1).plan.adapter?.used, true);

    // Paraphrase must also honour acknowledge
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: "Hi there! I'm at my desk as the day begins.", semantic: true});
    assert.equal(res.history.at(-1).primary, 'acknowledge');
    assert.equal(res.history.at(-1).plan.adapter?.used, true);

    // Teach a celebrate lesson and verify it does NOT hijack conditional reminders or reviewed facts
    await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'The old build got 7 out of 10.', primary: 'celebrate', scope: 'situation'}
    });
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'The old build got 8 out of 10. If the score drops, ask which test slipped.', semantic: true});
    await app.dispatch({type: 'ask', message: 'I made some herbal tea.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'The build got 9 out of 10.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0, 'must not ask on score increase');
    res = await app.dispatch({type: 'ask', message: 'The build got 7 out of 10.', semantic: true});
    assert.equal(res.history.at(-1).primary, 'clarify', 'conditional reminder must still fire on score drop');
    assert.equal(res.history.at(-1).questionCount, 1);

    // Serious / no-questions constraints still suppress playful celebration
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I finished the report.', primary: 'celebrate', scope: 'event'}});
    await app.dispatch({type: 'ask', message: 'Please be serious and no questions.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'I finished the report.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0);
    assert.equal(res.history.at(-1).plan.adapter?.used, false, 'serious/noQuestions constraint must take priority');

    // Reviewed facts still take priority over social matching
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

test('2.10 goal resumption still works on real task resumption while ignoring literal "back to my place"', () => {
  const s = {
    history: [{role: 'user', text: 'After the import, check the citations.'}],
    memories: [], patterns: [], lessons: [], profile: ChatProfiles.presets[0],
    adaptive: Continual.empty(), encode: ChatContext.encode
  };
  const resume = respond210(s, {message: 'Okay, back to the import.', semantic: false});
  assert.equal(resume.primary, 'answer');
  assert.match(resume.text, /check the citations/i);

  const spatial = respond210({...s, history: []}, {
    message: 'This evening I was too late for the final rail service back to my place.',
    semantic: false
  });
  assert.notEqual(spatial.primary, 'abstain', 'spatial "back to my place" must not falsely trigger goal resumption');
});

test('2.10 owner/workspace isolation and collision-safe embedding cache key', async () => {
  const memory = new Map(), scopeMemory = new Map();
  const app = await start210({memory, scopeMemory});
  try {
    const a = await app.dispatch({owner: 'alice', type: 'lesson', lesson: {phrase: 'I missed the bus tonight.', primary: 'empathise', scope: 'situation'}});
    assert.equal(a.lessons[0].scope, 'situation');
    const b = await app.dispatch({owner: 'bob', type: 'load'});
    assert.equal(b.lessons.length, 0, 'bob must not see alice lessons or scopes');
  } finally {
    app.close();
  }
  const p = cachePath(path.join(__dirname, '../eval/dev.json'));
  assert.ok(p.includes(CODE_SIG), 'embedding cache filename must include context code+weights signature');
  assert.match(path.basename(p), /^dev-[0-9a-f]{16}-[0-9a-f]{16}\.bin$/);
});
