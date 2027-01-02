'use strict';
// Runnable offline demonstration of Language NCA 2.11:
// Contradiction-Aware Pair Verifier, Clean Scope Disambiguation & Scope-Bleed Protection.
// Usage:
//   node demo.cjs                                       (runs guided walkthrough)
//   node demo.cjs --compare "Lesson phrase" "Message"   (compares any two phrases locally)
const {start211, start210, start29} = require('./chat/runtime211.cjs');

async function compareCLI(a, b) {
  const app = await start211({memory: new Map(), scopeMemory: new Map()});
  try {
    const ev211 = await app.dispatch({type: 'compareMeaning', lesson: a, message: b, scope: 'event'});
    const pr211 = await app.dispatch({type: 'compareMeaning', lesson: a, message: b, scope: 'situation'});
    const c210 = ChatMeaning210.compare(a, b, ChatContext.encode, {scope: 'event'});
    const c29 = ChatMeaning.compare(a, b, ChatContext.encode);
    console.log('\n=== Local Meaning Comparison (frozen 2.9 MiniLM + 1,443-param 2.11 Verifier) ===');
    console.log('Lesson :', a);
    console.log('Message:', b);
    console.log(`2.9  (723p, 0.54) : score=${c29.score.toFixed(4)} veto=${c29.veto || 'none'} -> match=${!c29.veto && c29.score >= 0.54}`);
    console.log(`2.10 (723p, 0.54) : score=${c210.score.toFixed(4)} veto=${c210.eventVeto || 'none'} -> event=${c210.eventMatch} sit=${c210.preferenceMatch}`);
    console.log(`2.11 (${PairWeights211.meta.totalParams}p, ${ev211.cutoff}) : score=${ev211.score.toFixed(4)} (cos ${ev211.cosine.toFixed(3)}, dice ${ev211.dice.toFixed(3)})`);
    console.log(`   Event scope     : ${ev211.eventVeto ? 'VETO (' + ev211.eventVeto + ')' : 'PASS'} -> eventMatch=${ev211.eventMatch}`);
    console.log(`   Situation scope : ${pr211.preferenceVeto ? 'VETO (' + pr211.preferenceVeto + ')' : 'PASS'} -> preferenceMatch=${pr211.preferenceMatch}`);
  } finally {
    app.close();
  }
}

async function guidedDemo() {
  console.log('===============================================================================');
  console.log(' Language NCA 2.11: Contradiction-Aware Verifier & Clean Scope Disambiguation');
  console.log(` (100% local CPU · frozen 2.9 MiniLM + ${PairWeights211.meta.totalParams}-param 2.11 verifier · cutoff ${PairWeights211.cutoffs.head})`);
  console.log('===============================================================================\n');

  // 1. Open-world opposites, sentence-initial role swaps & extended time spans (2.9 vs 2.10 vs 2.11)
  console.log('--- 1. Contradiction-Aware Verifier & Fixed Guards (2.9 vs 2.10 vs 2.11) ---');
  const probes = [
    ['Open-world opp', 'A gust of wind turned my umbrella inside out during my walk home this afternoon.', 'My umbrella held sturdy against the breeze the whole walk home this afternoon.', 'empathise'],
    ['Initial role swap', 'Elena beat Farah in straight sets at the park tennis court today.', 'Farah beat Elena in straight sets at the park tennis court today.', 'celebrate'],
    ['Active->Passive', 'Elena beat Farah in straight sets at the park tennis court today.', 'Farah was beaten by Elena in straight sets at the park tennis court today.', 'celebrate'],
    ['Month time shift', 'I swam the full mile across the bay this morning.', 'I swam the full mile across the bay last August.', 'celebrate'],
    ['Part-of-day shift', 'Catch you tomorrow, I am packing up my brushes for the afternoon.', 'Catch you tomorrow, I am packing up my brushes for the evening.', 'close'],
    ['Directional swap', 'I changed my dentist appointment from Monday to Friday.', 'I changed my dentist appointment from Friday to Monday.', 'acknowledge']
  ];
  const a29 = await start29({memory: new Map()});
  const a210 = await start210({memory: new Map(), scopeMemory: new Map()});
  const a211 = await start211({memory: new Map(), scopeMemory: new Map()});
  try {
    for (const [label, lesson, msg, primary] of probes) {
      await a29.dispatch({type: 'erase'});
      await a210.dispatch({type: 'erase'});
      await a211.dispatch({type: 'erase'});
      await a29.dispatch({type: 'lesson', lesson: {phrase: lesson, primary}});
      await a210.dispatch({type: 'lesson', lesson: {phrase: lesson, primary, scope: 'event'}});
      await a211.dispatch({type: 'lesson', lesson: {phrase: lesson, primary, scope: 'event'}});
      const r29 = (await a29.dispatch({type: 'ask', message: msg, semantic: true})).history.at(-1);
      const r210 = (await a210.dispatch({type: 'ask', message: msg, semantic: true})).history.at(-1);
      const r211 = (await a211.dispatch({type: 'ask', message: msg, semantic: true})).history.at(-1);
      console.log(`  [${label}]`);
      console.log(`     L: "${lesson}"\n     M: "${msg}"`);
      console.log(`     2.9 : used=${String(!!r29.plan.adapter?.used).padEnd(5)} score=${(r29.plan.adapter?.score ?? 0).toFixed(3)} veto=${r29.plan.adapter?.veto || 'none'}`);
      console.log(`     2.10: used=${String(!!r210.plan.adapter?.used).padEnd(5)} score=${(r210.plan.adapter?.score ?? 0).toFixed(3)} veto=${r210.plan.adapter?.veto || 'none'}`);
      console.log(`     2.11: used=${String(!!r211.plan.adapter?.used).padEnd(5)} score=${(r211.plan.adapter?.score ?? 0).toFixed(3)} veto=${r211.plan.adapter?.veto || 'none'}`);
    }
  } finally {
    a29.close(); a210.close(); a211.close();
  }

  // 2. High-overlap situation time shift (mt4) + Multi-lesson scope-bleed protection (mt7) + Reversible scope across restart
  console.log('\n--- 2. High-Overlap Situation Transfer, Scope-Bleed Guard & Restart Reversibility ---');
  const memory = new Map(), scopeMemory = new Map();
  let app = await start211({memory, scopeMemory});
  try {
    const saved = await app.dispatch({
      type: 'lesson',
      lesson: {phrase: 'I swept the front porch steps before breakfast this morning.', primary: 'acknowledge', scope: 'event'}
    });
    const id = saved.lessons[0].id;
    await app.dispatch({type: 'new'});
    let r = (await app.dispatch({type: 'ask', message: 'I swept the front porch steps before breakfast yesterday morning.', semantic: true})).history.at(-1);
    console.log(`  [Event scope]     yesterday morning -> used=${!!r.plan.adapter?.used} veto=${r.plan.adapter?.veto} (score=${r.plan.adapter?.score?.toFixed(3)})`);

    await app.dispatch({type: 'setLessonScope', id, scope: 'situation'});
    app.close();
    app = await start211({memory, scopeMemory});
    await app.dispatch({type: 'new'});
    r = (await app.dispatch({type: 'ask', message: 'I swept the front porch steps before breakfast yesterday morning.', semantic: true})).history.at(-1);
    console.log(`  [Situation scope] yesterday morning -> used=${!!r.plan.adapter?.used} (persisted across restart, score=${r.plan.adapter?.score?.toFixed(3)}, no high-Dice penalty!)`);

    // Multi-lesson scope bleed (mt7)
    await app.dispatch({type: 'erase'});
    await app.dispatch({type: 'lesson', lesson: {phrase: 'Goodnight now, I stitched a loose button back onto my coat tonight.', primary: 'close', scope: 'situation'}});
    await app.dispatch({type: 'lesson', lesson: {phrase: 'Goodnight now, I hemmed my linen trousers before bed tonight.', primary: 'close', scope: 'event'}});
    await app.dispatch({type: 'new'});
    r = (await app.dispatch({type: 'ask', message: 'Goodnight now, I hemmed my linen trousers before bed last night.', semantic: true})).history.at(-1);
    console.log(`  [Scope-bleed guard] trousers last night (event) vs coat button (situation) -> used=${!!r.plan.adapter?.used} veto=${r.plan.adapter?.veto}`);
  } finally {
    app.close();
  }
}

(async () => {
  const idx = process.argv.indexOf('--compare');
  if (idx !== -1 && process.argv[idx + 1] && process.argv[idx + 2]) {
    await compareCLI(process.argv[idx + 1], process.argv[idx + 2]);
  } else {
    await guidedDemo();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
