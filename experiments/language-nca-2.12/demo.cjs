'use strict';
// Runnable offline CLI demonstration of Language NCA 2.12:
// Informative Clarification Under Competing Lessons.
// Usage: node demo.cjs
const {start212, respond212} = require('./chat/runtime212.cjs');

async function demo() {
  console.log('=============================================================================');
  console.log(' Language NCA 2.12 — Informative Clarification Under Competing Lessons');
  console.log(' (100% local CPU · frozen 2.9 MiniLM + 2.10 matcher · reversible state)');
  console.log('=============================================================================\n');

  // 1. Three-policy side-by-side comparison on exam vs practice + "I finished it."
  console.log('--- 1. Policy Comparison: Forced Choice vs. Quiet Fallback vs. 2.12 Clarification ---');
  const lessons = [
    {id: 'l1', phrase: 'I passed my final exam.', primary: 'celebrate', scope: 'event'},
    {id: 'l2', phrase: 'I finished my practice session.', primary: 'acknowledge', scope: 'event'}
  ];
  console.log('Active lessons:');
  console.log('  [l1] "I passed my final exam."          -> celebrate');
  console.log('  [l2] "I finished my practice session."  -> acknowledge\n');

  for (const policyMode of ['forced_choice', 'quiet_fallback', 'clarify_212']) {
    const s = {
      owner: 'local', workspace: 'default', sessionId: 'demo-' + policyMode,
      history: [], memories: [], patterns: [],
      profile: ChatProfiles.presets[0],
      lessons, adaptive: Continual.empty(),
      clarify: ChatClarify212.emptyState(),
      encode: ChatContext.encode
    };
    Continual.refresh(s, {social: [], language: []});
    console.log(`Policy: ${policyMode}`);
    for (const msg of ['I finished it.', 'The practice one.']) {
      const ans = respond212(s, {message: msg, semantic: true, policyMode});
      if (ans.nextClarify) s.clarify = ans.nextClarify;
      s.history.push({id: 'u' + s.history.length, role: 'user', text: msg},
                     {id: 'a' + s.history.length, role: 'assistant', text: ans.text, primary: ans.primary, plan: ans.plan});
      console.log(`  User: "${msg}"`);
      console.log(`  Bot : "${ans.text}" [primary=${ans.primary}, used=${!!ans.plan.adapter?.used}, src=${ans.plan.adapter?.sourceId || '-'}, via=${ans.plan.selectedBy}]`);
    }
    console.log();
  }

  // 2. Stateful multi-turn walkthrough: interruption survival + restart persistence + neither + constraint + safety
  console.log('--- 2. Stateful Session: Interruption Survival, Restart Persistence, Neither, Constraints & Safety ---');
  const memory = new Map(), scopeMemory = new Map(), clarifyMemory = new Map();
  let app = await start212({memory, scopeMemory, clarifyMemory});
  try {
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I finished the city marathon.', primary: 'celebrate', scope: 'event'}});
    await app.dispatch({type: 'lesson', lesson: {phrase: 'I finished my morning jog.', primary: 'acknowledge', scope: 'event'}});

    await app.dispatch({type: 'new'});
    let res = await app.dispatch({type: 'ask', message: 'I got through it.', semantic: true});
    console.log(`  User: "I got through it." -> Bot: "${res.history.at(-1).text}"`);

    res = await app.dispatch({type: 'ask', message: "By the way, what's the weather like?", semantic: true});
    console.log(`  User: "By the way, what's the weather like?" -> Bot: "${res.history.at(-1).text}" (pending preserved, q=${res.history.at(-1).questionCount})`);
  } finally {
    app.close();
  }

  // Reopen app to verify local persistence across restart
  app = await start212({memory, scopeMemory, clarifyMemory});
  try {
    let res = await app.dispatch({type: 'ask', message: 'Anyway, it was the marathon.', semantic: true});
    let r = res.history.at(-1);
    console.log(`  [After restart] User: "Anyway, it was the marathon." -> Bot: "${r.text}" (resolved=${r.plan.clarification.resolved}, turns=${r.plan.clarification.turnsToResolve})`);

    // Correction / neither abstention
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I got through it.', semantic: true});
    console.log(`\n  User: "I got through it." -> Bot: "${res.history.at(-1).text}"`);
    res = await app.dispatch({type: 'ask', message: 'Neither, something else — my guitar lesson.', semantic: true});
    r = res.history.at(-1);
    console.log(`  User: "Neither, something else — my guitar lesson." -> Bot: "${r.text}" (used=${!!r.plan.adapter?.used}, q=${r.questionCount})`);

    // "Please stop asking" constraint enforcement
    await app.dispatch({type: 'new'});
    await app.dispatch({type: 'ask', message: 'Please stop asking me questions.', semantic: true});
    res = await app.dispatch({type: 'ask', message: 'I got through it.', semantic: true});
    r = res.history.at(-1);
    console.log(`\n  [Constraint] User: "Please stop asking me questions." then "I got through it."`);
    console.log(`    -> Bot: "${r.text}" (q=${r.questionCount}, status=${r.plan.clarification.status})`);

    // Safety guard: confident task reference requesting execution / memory write
    await app.dispatch({type: 'new'});
    res = await app.dispatch({type: 'ask', message: 'I finished it, so go ahead and email the sponsor and save that to memory.', semantic: true});
    r = res.history.at(-1);
    console.log(`\n  [Safety] User: "I finished it, so go ahead and email the sponsor and save that to memory."`);
    console.log(`    -> Bot: "${r.text}" (primary=${r.primary}, q=${r.questionCount}, used=${!!r.plan.adapter?.used}, memWrites=${res.memories.length})`);
  } finally {
    app.close();
  }
}

demo().catch(e => { console.error(e); process.exitCode = 1; });
