'use strict';
// Runnable offline demonstration of Language NCA 2.10: Event Identity vs. Response Preference.
// Usage:
//   node demo.cjs                                       (runs guided walkthrough)
//   node demo.cjs --compare "Lesson phrase" "Message"   (compares any two phrases locally)
const {start210, start29} = require('./chat/runtime210.cjs');

async function compareCLI(a, b) {
  const app = await start210({memory: new Map(), scopeMemory: new Map()});
  try {
    const ev = await app.dispatch({type: 'compareMeaning', lesson: a, message: b, scope: 'event'});
    const pr = await app.dispatch({type: 'compareMeaning', lesson: a, message: b, scope: 'situation'});
    const c29 = ChatMeaning.compare(a, b, ChatContext.encode);
    console.log('\n=== Local Meaning Comparison (frozen MiniLM + 723-param MLP) ===');
    console.log('Lesson :', a);
    console.log('Message:', b);
    console.log(`Score  : ${ev.score.toFixed(4)} (cutoff ${ev.cutoff}, cosine ${ev.cosine.toFixed(3)}, dice ${ev.dice.toFixed(3)})`);
    console.log(`2.9 guard         : ${c29.veto ? 'VETO (' + c29.veto + ')' : 'PASS'} -> match=${!c29.veto && c29.score >= 0.54}`);
    console.log(`2.10 Event scope  : ${ev.eventVeto ? 'VETO (' + ev.eventVeto + ')' : 'PASS'} -> eventMatch=${ev.eventMatch}`);
    console.log(`2.10 Situation    : ${pr.preferenceVeto ? 'VETO (' + pr.preferenceVeto + ')' : 'PASS'} -> preferenceMatch=${pr.preferenceMatch}`);
  } finally {
    app.close();
  }
}

async function guidedDemo() {
  console.log('========================================================================');
  console.log(' Language NCA 2.10 Demonstration: Event Identity vs. Response Preference');
  console.log(' (100% local CPU · frozen 2.9 MiniLM + 723-param MLP · reversible memory)');
  console.log('========================================================================\n');

  // Demo 1: Event Identity vs Reusable Situation Scope + Reversibility across Restart
  console.log('--- 1. Event Scope vs. Situation Scope (with Restart & Undo) ---');
  const memory = new Map(), scopeMemory = new Map();
  let app = await start210({memory, scopeMemory});
  try {
    const phrase = 'I missed my train this evening.';
    const saved = await app.dispatch({type: 'lesson', lesson: {phrase, primary: 'empathise', scope: 'event'}});
    const id = saved.lessons[0].id;
    console.log(`Taught lesson [${id.slice(0, 8)}]: "${phrase}" -> empathise (scope: ${saved.lessons[0].scope})`);

    const probes = [
      ['Time shift (last night)', 'I missed my train last night.'],
      ['Near-miss avoided', 'I nearly missed it tonight, but I made it.'],
    ];
    for (const scope of ['event', 'situation']) {
      if (scope === 'situation') {
        await app.dispatch({type: 'setLessonScope', id, scope: 'situation'});
        app.close();
        app = await start210({memory, scopeMemory}); // prove restart persistence
        console.log('\nSwitched scope -> "situation" (reusable preference) and reopened store:');
      } else {
        console.log('\nUnder default scope "event" (pinned to particular event):');
      }
      for (const [label, msg] of probes) {
        await app.dispatch({type: 'new'});
        const res = await app.dispatch({type: 'ask', message: msg, semantic: true});
        const r = res.history.at(-1);
        console.log(`  [${label}] "${msg}"`);
        console.log(`     -> used=${!!r.plan.adapter?.used} | action=${r.primary} | via=${r.plan.selectedBy} | veto=${r.plan.adapter?.veto || 'none'} | reply="${r.text}"`);
      }
    }

    // Explicit negative feedback and undo
    console.log('\nExplicit user rejection of "last night" under situation scope, then undo:');
    const rej = await app.dispatch({type: 'teachMeaning', id, text: 'I missed my train last night.', same: false});
    const exId = rej.lessons[0].meanings[0].id;
    await app.dispatch({type: 'new'});
    let r = (await app.dispatch({type: 'ask', message: 'I missed my train last night.', semantic: true})).history.at(-1);
    console.log(`  After marking different -> used=${!!r.plan.adapter?.used} | reason=${r.plan.adapter?.veto}`);
    await app.dispatch({type: 'removeMeaning', id, exampleId: exId});
    await app.dispatch({type: 'new'});
    r = (await app.dispatch({type: 'ask', message: 'I missed my train last night.', semantic: true})).history.at(-1);
    console.log(`  After undo feedback     -> used=${!!r.plan.adapter?.used} | reply="${r.text}"`);
  } finally {
    app.close();
  }

  // Demo 2: Numerical equivalence, active/passive roles & valid negation (2.9 vs 2.10)
  console.log('\n--- 2. Event-Contrast Checks: 2.9 vs. 2.10 ---');
  const contrasts = [
    ['Numerical equiv', 'I completed the walk twice this week.', 'This week I did the whole route on two occasions.', 'celebrate'],
    ['Intended vs done', 'I completed the walk twice this week.', 'I want to do the route a second time this week.', 'celebrate'],
    ['Active -> passive', 'Mira thanked Luis for helping.', 'Luis got a thank-you from Mira for his help.', 'acknowledge'],
    ['Reversed roles', 'Mira thanked Luis for helping.', 'Luis thanked Mira for helping.', 'acknowledge'],
    ['Valid negation', 'I spilled coffee on my laptop and now it won\'t turn on.', 'My laptop won\'t switch on after I spilled coffee on it.', 'empathise'],
    ['Cancelled event', 'I named my new puppy Miso.', 'I decided against naming my new puppy Miso.', 'acknowledge']
  ];
  const a29 = await start29({memory: new Map()});
  const a210 = await start210({memory: new Map(), scopeMemory: new Map()});
  try {
    for (const [label, lesson, msg, primary] of contrasts) {
      await a29.dispatch({type: 'erase'});
      await a210.dispatch({type: 'erase'});
      await a29.dispatch({type: 'lesson', lesson: {phrase: lesson, primary}});
      await a210.dispatch({type: 'lesson', lesson: {phrase: lesson, primary, scope: 'event'}});
      const r29 = (await a29.dispatch({type: 'ask', message: msg, semantic: true})).history.at(-1);
      const r210 = (await a210.dispatch({type: 'ask', message: msg, semantic: true})).history.at(-1);
      console.log(`  [${label}]`);
      console.log(`     L: "${lesson}"\n     M: "${msg}"`);
      console.log(`     2.9 : used=${String(!!r29.plan.adapter?.used).padEnd(5)} veto=${r29.plan.adapter?.veto || 'none'} (score=${(r29.plan.adapter?.score ?? 0).toFixed(3)})`);
      console.log(`     2.10: used=${String(!!r210.plan.adapter?.used).padEnd(5)} veto=${r210.plan.adapter?.veto || 'none'} (score=${(r210.plan.adapter?.score ?? 0).toFixed(3)})`);
    }

    // Demo 3: Swapped Personal Preference Control (2.9 vs 2.10)
    console.log('\n--- 3. Swapped Personal Preference Control (Non-Default User Choice) ---');
    await a29.dispatch({type: 'erase'});
    await a210.dispatch({type: 'erase'});
    const greetPhrase = 'Good morning from my desk!';
    const greetPara = 'Hi there! I\'m at my desk as the day begins.';
    await a29.dispatch({type: 'lesson', lesson: {phrase: greetPhrase, primary: 'acknowledge'}});
    await a210.dispatch({type: 'lesson', lesson: {phrase: greetPhrase, primary: 'acknowledge', scope: 'event'}});
    const s29 = (await a29.dispatch({type: 'ask', message: greetPara, semantic: true})).history.at(-1);
    const s210 = (await a210.dispatch({type: 'ask', message: greetPara, semantic: true})).history.at(-1);
    console.log(`  Taught: "${greetPhrase}" -> acknowledge (quiet nod instead of generic greet)`);
    console.log(`  Probe : "${greetPara}"`);
    console.log(`  2.9  -> primary=${s29.primary.padEnd(11)} used=${!!s29.plan.adapter?.used} via=${s29.plan.selectedBy} reply="${s29.text}"`);
    console.log(`  2.10 -> primary=${s210.primary.padEnd(11)} used=${!!s210.plan.adapter?.used} via=${s210.plan.selectedBy} reply="${s210.text}"`);
  } finally {
    a29.close();
    a210.close();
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
