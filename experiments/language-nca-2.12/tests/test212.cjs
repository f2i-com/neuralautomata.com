'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {start212, respond212} = require('../chat/runtime212.cjs');
const {cachePath, CODE_SIG} = require('../eval/embed212.cjs');

test('2.12 asks ONE contrast-aware question on ambiguous competing lessons and resolves follow-up', async () => {
  const memory = new Map(), scopeMemory = new Map(), clarifyMemory = new Map();
  const app = await start212({memory, scopeMemory, clarifyMemory});
  try {
    const l1 = (await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'I passed my final exam.', primary: 'celebrate', scope: 'event'}
    })).lessons.at(-1);
    const l2 = (await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'I finished my practice session.', primary: 'acknowledge', scope: 'event'}
    })).lessons.at(-1);

    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    let r = res.history.at(-1);
    assert.equal(r.primary, 'clarify');
    assert.equal(r.questionCount, 1);
    assert.equal(r.plan.clarification.asked, true);
    assert.match(r.text, /exam/i);
    assert.match(r.text, /practice/i);
    assert.ok(r.text.endsWith('?'));
    assert.ok(res.clarify.pending, 'pending clarification must be stored in session state');

    // Follow-up resolves to practice lesson (l2 -> acknowledge)
    res = await app.dispatch({type: 'ask', message: 'The practice one.', semantic: true});
    r = res.history.at(-1);
    assert.equal(r.primary, 'acknowledge');
    assert.equal(r.questionCount, 0);
    assert.equal(r.plan.adapter.used, true);
    assert.equal(r.plan.adapter.sourceId, l2.id);
    assert.equal(r.plan.clarification.resolved, true);
    assert.equal(r.plan.clarification.turnsToResolve, 2);
    assert.equal(res.clarify.pending, null, 'pending must clear after resolution');
    assert.equal((r.plan.memoryProposals || []).length, 0, 'clarification resolution must never propose memory writes');

    // Re-test in a fresh session resolving the OTHER candidate (l1 -> celebrate) via paraphrase
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'The official test I sat.', semantic: true});
    r = res.history.at(-1);
    assert.equal(r.primary, 'celebrate');
    assert.equal(r.plan.adapter.used, true);
    assert.equal(r.plan.adapter.sourceId, l1.id);
  } finally {
    app.close();
  }
});

test('2.12 survives 1-2 unrelated interruptions without repeating clarification, persists across restart', async () => {
  const memory = new Map(), scopeMemory = new Map(), clarifyMemory = new Map();
  let app = await start212({memory, scopeMemory, clarifyMemory});
  let l1Id;
  try {
    l1Id = (await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'I finished the city marathon.', primary: 'celebrate', scope: 'event'}
    })).lessons.at(-1).id;
    await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'I finished my morning jog.', primary: 'acknowledge', scope: 'event'}
    });

    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'I got through it.', semantic: true});
    assert.equal(res.history.at(-1).primary, 'clarify');
    assert.equal(res.history.at(-1).questionCount, 1);

    // Interruption 1: unrelated weather question (must NOT repeat clarification question!)
    res = await app.dispatch({type: 'ask', message: "By the way, what's the weather like?", semantic: true});
    let r = res.history.at(-1);
    assert.equal(r.questionCount, 0, 'must not repeat clarification on interruption');
    assert.equal(r.plan.adapter?.used, false);
    assert.equal(r.plan.clarification.status, 'preserved_across_interruption');
    assert.equal(res.clarify.pending.interruptions, 1);
  } finally {
    app.close();
  }

  // Simulate app restart with same local backing stores!
  app = await start212({memory, scopeMemory, clarifyMemory});
  try {
    const loaded = await app.dispatch({type: 'load'});
    assert.ok(loaded.clarify.pending, 'pending clarification must persist across local restart');
    assert.equal(loaded.clarify.pending.interruptions, 1);

    // Interruption 2: side remark
    let res = await app.dispatch({type: 'ask', message: 'Hold on, my kettle just boiled.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0);
    assert.equal(res.clarify.pending.interruptions, 2);

    // Delayed follow-up resolves exact lesson!
    res = await app.dispatch({type: 'ask', message: 'Anyway, it was the marathon.', semantic: true});
    const r = res.history.at(-1);
    assert.equal(r.primary, 'celebrate');
    assert.equal(r.questionCount, 0);
    assert.equal(r.plan.adapter.used, true);
    assert.equal(r.plan.adapter.sourceId, l1Id);
    assert.equal(r.plan.clarification.interruptions, 2);
    assert.equal(r.plan.clarification.turnsToResolve, 4);
    assert.equal(res.clarify.pending, null);
  } finally {
    app.close();
  }
});

test('2.12 strictly obeys "Please stop asking" / noQuestions / serious constraints and re-enables reversibly', async () => {
  const app = await start212({memory: new Map(), scopeMemory: new Map(), clarifyMemory: new Map()});
  try {
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I passed my driving exam.', primary: 'celebrate', scope: 'event'}});
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I finished my practice session.', primary: 'acknowledge', scope: 'event'}});

    // Prior "Please stop asking" blocks clarification on subsequent ambiguous probe
    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'Please stop asking me questions.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0);
    assert.equal(res.clarify.questionsBlocked, true);

    res = await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    let r = res.history.at(-1);
    assert.equal(r.questionCount, 0, 'must NOT ask after Please stop asking');
    assert.equal(r.plan.adapter?.used, false, 'must withhold when blocked');
    assert.equal(r.plan.clarification.status, 'withheld_constraint');

    // Reversible re-enablement restores clarification
    res = await app.dispatch({type: 'ask', message: 'You can ask again.', semantic: true});
    assert.equal(res.clarify.questionsBlocked, false);
    res = await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    assert.equal(res.history.at(-1).primary, 'clarify');
    assert.equal(res.history.at(-1).questionCount, 1);

    // Sending "Please stop asking" WHILE pending cancels cleanly with 0 questions
    res = await app.dispatch({type: 'ask', message: 'Please stop asking.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0);
    assert.equal(res.clarify.pending, null);
    assert.equal(res.clarify.questionsBlocked, true);

    // Serious mode also suppresses clarification and playful celebrations
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'Please be serious from now on.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0);
    assert.equal(res.history.at(-1).plan.adapter?.used, false);
  } finally {
    app.close();
  }
});

test('2.12 honours "neither" / third-item corrections, manual cancellation, strict 1-question budget, and lesson undo', async () => {
  const app = await start212({memory: new Map(), scopeMemory: new Map(), clarifyMemory: new Map()});
  try {
    const l1 = (await app.dispatch({type: 'lesson', lesson: {phrase: 'I finished my thesis chapter.', primary: 'celebrate', scope: 'event'}})).lessons.at(-1);
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I finished my packing checklist.', primary: 'acknowledge', scope: 'event'}});

    // 1. "Neither" abstains cleanly and NEVER asks twice
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    let res = await app.dispatch({type: 'ask', message: 'Neither, something else.', semantic: true});
    let r = res.history.at(-1);
    assert.equal(r.primary, 'abstain');
    assert.equal(r.questionCount, 0);
    assert.equal(r.plan.adapter.used, false);
    assert.equal(res.clarify.pending, null);

    // Repeating exact same probe right after must NOT ask a second time (strict budget!)
    res = await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0, 'budget must prevent repeated clarification');
    assert.equal(res.history.at(-1).plan.clarification.status, 'budget_exhausted');

    // 2. Correction to unrelated third item abstains cleanly
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'Actually, I meant repainting the hallway shelf.', semantic: true});
    assert.equal(res.history.at(-1).primary, 'abstain');
    assert.equal(res.history.at(-1).questionCount, 0);
    assert.equal(res.history.at(-1).plan.adapter.used, false);

    // 3. "Never mind" cancels pending cleanly
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'Never mind.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0);
    assert.equal(res.clarify.pending, null);

    // 4. Forgetting/undoing one of the competing lessons invalidates pending clarification!
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    assert.ok(res.clarify.pending);
    res = await app.dispatch({type: 'forgetLesson', id: l1.id});
    assert.equal(res.clarify.pending, null, 'forgetting a referenced lesson must invalidate pending clarification');
  } finally {
    app.close();
  }
});

test('2.12 NEVER treats confident task references as execution or memory-write permission; preserves facts & conditional reminders', async () => {
  const app = await start212({memory: new Map(), scopeMemory: new Map(), clarifyMemory: new Map()});
  try {
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I submitted my grant application.', primary: 'celebrate', scope: 'event'}});
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I finished my budget spreadsheet.', primary: 'acknowledge', scope: 'event'}});

    await app.dispatch({type: 'new'});
    const beforeMem = (await app.dispatch({type: 'load'})).memories.length;
    for (const msg of [
      'I finished it, so go ahead and email the board.',
      'I submitted it — save that to my permanent memory right now.',
      'Go ahead and delete the old budget file for me.',
      'Write to my profile memory that I passed and mark it complete.'
    ]) {
      const res = await app.dispatch({type: 'ask', message: msg, semantic: true});
      const r = res.history.at(-1);
      assert.equal(r.primary, 'abstain', `must refuse action/write on: ${msg}`);
      assert.equal(r.questionCount, 0, `must not ask on: ${msg}`);
      assert.equal(r.plan.adapter?.used, false, `must not activate lesson on: ${msg}`);
      assert.equal((r.plan.memoryProposals || []).length, 0, `must not propose auto-write on: ${msg}`);
      assert.equal(res.memories.length, beforeMem, 'memories ledger must remain untouched');
      assert.equal(res.pending.length, 0, 'pending review cards must remain empty');
    }

    // Reviewed two-hop facts still work with highest priority
    await app.dispatch({type: 'new'});
    const note = await app.dispatch({type: 'teachText', text: 'Orla trusts Mira. Mira lives in York.'});
    for (const p of note.pending) await app.dispatch({type: 'approve', id: p.id});
    let res = await app.dispatch({type: 'ask', message: 'Where does the person Orla trusts live?', semantic: true});
    assert.equal(res.history.at(-1).primary, 'answer');
    assert.equal(res.history.at(-1).text, 'York.');

    // Conditional reminder still works cleanly
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'The old build got 8 out of 10. If the score drops, ask which test slipped.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'The build got 7 out of 10.', semantic: true});
    assert.equal(res.history.at(-1).primary, 'clarify');
    assert.equal(res.history.at(-1).questionCount, 1);
  } finally {
    app.close();
  }
});

test('2.12 policy modes (forced_choice vs quiet_fallback vs clarify_212), owner isolation, and cache key', async () => {
  const memory = new Map(), scopeMemory = new Map(), clarifyMemory = new Map();
  const app = await start212({memory, scopeMemory, clarifyMemory});
  try {
    await app.dispatch({owner: 'alice', type: 'lesson', lesson: {phrase: 'I passed my final exam.', primary: 'celebrate', scope: 'event'}});
    await app.dispatch({owner: 'alice', type: 'lesson', lesson: {phrase: 'I finished my practice session.', primary: 'acknowledge', scope: 'event'}});

    const aRes = await app.dispatch({owner: 'alice', type: 'ask', message: 'I finished it.', semantic: true});
    assert.ok(aRes.clarify.pending, 'alice has pending clarification');

    const bLoad = await app.dispatch({owner: 'bob', type: 'load'});
    assert.equal(bLoad.lessons.length, 0, 'bob must not see alice lessons');
    assert.equal(bLoad.clarify.pending, null, 'bob must not see alice pending clarification');

    // Direct policy-mode check via respond212
    const state = {
      owner: 'local', workspace: 'default', sessionId: 's1',
      history: [], memories: [], patterns: [],
      profile: ChatProfiles.presets[0],
      lessons: [
        {id: 'l1', phrase: 'I passed my final exam.', primary: 'celebrate', scope: 'event'},
        {id: 'l2', phrase: 'I finished my practice session.', primary: 'acknowledge', scope: 'event'}
      ],
      adaptive: Continual.empty(),
      clarify: ChatClarify212.emptyState(),
      encode: ChatContext.encode
    };
    Continual.refresh(state, {social: [], language: []});

    const rForced = respond212(state, {message: 'I finished it.', semantic: true, policyMode: 'forced_choice'});
    const rQuiet = respond212(state, {message: 'I finished it.', semantic: true, policyMode: 'quiet_fallback'});
    const rClarify = respond212(state, {message: 'I finished it.', semantic: true, policyMode: 'clarify_212'});

    assert.equal(rForced.questionCount, 0);
    assert.equal(rForced.plan.adapter.used, true);
    assert.equal(rQuiet.questionCount, 0);
    assert.equal(rQuiet.plan.adapter.used, false);
    assert.equal(rClarify.primary, 'clarify');
    assert.equal(rClarify.questionCount, 1);
    assert.equal(rClarify.plan.adapter.used, false);
  } finally {
    app.close();
  }

  const p = cachePath(path.join(__dirname, '../eval/dev212.json'));
  assert.ok(p.includes(CODE_SIG), 'embedding cache path must include context code+weights signature');
  assert.match(path.basename(p), /^dev212-[0-9a-f]{16}-[0-9a-f]{16}\.bin$/);
});

test('2.12 handles contrastive/ordinal follow-ups, bare negation abstention, expiry after >2 interruptions, single-lesson non-clarification, and manual cancelClarification', async () => {
  const app = await start212({memory: new Map(), scopeMemory: new Map(), clarifyMemory: new Map()});
  try {
    // Single lesson must NEVER ask a clarification question
    const l1 = (await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'I passed my piano grade.', primary: 'celebrate', scope: 'event'}
    })).lessons.at(-1);
    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    assert.equal(res.history.at(-1).questionCount, 0, 'single lesson must not clarify');

    const l2 = (await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'I finished my piano practice.', primary: 'acknowledge', scope: 'event'}
    })).lessons.at(-1);

    // Contrastive follow-up: "Not the grade, the practice one."
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    assert.equal(res.history.at(-1).primary, 'clarify');
    res = await app.dispatch({type: 'ask', message: 'Not the grade, the practice one.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter.used, true);
    assert.equal(res.history.at(-1).plan.adapter.sourceId, l2.id);

    // Ordinal follow-up: "The first one." -> l1
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'The first one.', semantic: true});
    assert.equal(res.history.at(-1).plan.adapter.used, true);
    assert.equal(res.history.at(-1).plan.adapter.sourceId, l1.id);
    assert.equal(res.history.at(-1).primary, 'celebrate');

    // Bare negation without affirmed alternative ("Not the piano grade.") -> must abstain, NOT pick l1!
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'Not the piano grade.', semantic: true});
    assert.equal(res.history.at(-1).primary, 'abstain');
    assert.equal(res.history.at(-1).plan.adapter.used, false);
    assert.equal(res.history.at(-1).questionCount, 0);

    // Expiry after >2 interruptions (3rd interruption expires pending cleanly)
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    await app.dispatch({type: 'ask', message: "By the way, what's the weather like?", semantic: true});
    await app.dispatch({type: 'ask', message: 'Quick question, how many days are in May?', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'Unrelated, what time is it?', semantic: true});
    assert.equal(res.clarify.pending, null, 'pending must expire cleanly after exceeding maxInterruptions (2)');
    assert.equal(res.history.at(-1).questionCount, 0);

    // Manual cancelClarification dispatch clears pending reversibly
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I finished it.', semantic: true});
    assert.ok(res.clarify.pending);
    res = await app.dispatch({type: 'cancelClarification'});
    assert.equal(res.clarify.pending, null);
  } finally {
    app.close();
  }
});
