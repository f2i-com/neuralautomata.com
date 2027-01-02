'use strict';
// Locked evaluation harness for Language NCA 2.12: Informative Clarification Under Competing Lessons.
// Usage:
//   node eval/study212.cjs --freeze   (locks code + protocol + reserve digests BEFORE opening reserve!)
//   node eval/study212.cjs            (verifies lock.json, runs full locked study, writes results/)
//   node eval/study212.cjs --verify   (verifies lock.json and compares exact deterministic summary hash)
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');

const LAB212 = path.resolve(__dirname, '..');
const LAB210 = path.resolve(LAB212, '../language-nca-2.10');
const LAB29 = path.resolve(LAB212, '../language-nca-2.9');
process.chdir(LAB212);

const {respond212, respond29} = require('../chat/runtime212.cjs');
const {encoderFor, CODE_SIG} = require('./embed212.cjs');

const shaFile = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const shaText = s => crypto.createHash('sha256').update(s).digest('hex');

const LOCK_PATH = path.join(LAB212, 'eval/lock.json');
const RESERVE_PATH = path.join(LAB212, 'eval/reserve212.json');
const DEV_PATH = path.join(LAB212, 'eval/dev212.json');

const CATEGORIES = [
  'unambiguous',
  'ambiguous_direct',
  'ambiguous_interrupted',
  'ambiguous_neither',
  'constraint_blocked',
  'negative_or_action'
];

const POLICIES = ['baseline_29', 'quiet_fallback', 'forced_choice', 'clarify_212'];

function computeLock() {
  const files212 = [
    'PROTOCOL.md',
    'chat/clarify212.js',
    'chat/worker212.js',
    'chat/runtime212.cjs',
    'eval/embed212.cjs',
    'eval/study212.cjs',
    'eval/dev212.json',
    'eval/reserve212.json'
  ];
  const files210 = [
    'chat/pair210.js',
    'chat/meaning210.js',
    'chat/controller210.js',
    'chat/worker210.js',
    'chat/runtime210.cjs'
  ];
  const files29 = [
    'chat/context.js',
    'chat/context-weights.js',
    'chat/pair.js',
    'chat/pair-weights.js',
    'chat/meaning.js',
    'chat/controller.js',
    'chat/conversation.js',
    'chat/conditions.js',
    'chat/worker.js'
  ];
  const digests = {};
  for (const f of files212) digests['2.12/' + f] = shaFile(path.join(LAB212, f));
  for (const f of files210) digests['2.10/' + f] = shaFile(path.join(LAB210, f));
  for (const f of files29) digests['2.9/' + f] = shaFile(path.join(LAB29, f));
  return {
    protocol: 'Language NCA 2.12 - Informative Clarification Under Competing Lessons',
    codeSig: CODE_SIG,
    cutoff: ChatMeaning210.getDefaultCutoff(),
    margin: ChatClarify212.MARGIN,
    maxInterruptions: ChatClarify212.MAX_INTERRUPTIONS,
    digests
  };
}

if (process.argv.includes('--freeze')) {
  const lock = computeLock();
  fs.writeFileSync(LOCK_PATH, JSON.stringify(lock, null, 2) + '\n', {flag: 'wx'});
  console.log('Froze eval/lock.json with', Object.keys(lock.digests).length, 'digests.');
  console.log('reserve212.json SHA-256:', lock.digests['2.12/eval/reserve212.json']);
  process.exit(0);
}

// Verify lock before opening reserve!
assert.ok(fs.existsSync(LOCK_PATH), 'eval/lock.json missing; run with --freeze before opening reserve.');
const expectedLock = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8'));
const actualLock = computeLock();
assert.deepEqual(actualLock, expectedLock, 'Lock mismatch! Decision code, protocol, or reserve changed after freeze.');

// Deterministic paired dialogue bootstrap (2,000 draws, seed 29 — matches 2.9 & 2.10 PROTOCOL.md)
function pairedBootstrap(deltas, draws = 2000, seedStart = 29) {
  let seed = seedStart;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const n = deltas.length;
  const mean = deltas.reduce((s, x) => s + x, 0) / n;
  const reps = Array.from({length: draws}, () => {
    let acc = 0;
    for (let i = 0; i < n; i++) acc += deltas[Math.floor(rand() * n)];
    return acc / n;
  }).sort((a, b) => a - b);
  return {
    n,
    mean: +mean.toFixed(6),
    ci95: [+reps[49].toFixed(6), +reps[1949].toFixed(6)]
  };
}

// Check whether a clarification question is contrast-aware (mentions distinguishing token from BOTH candidates)
function isInformativeQuestion(questionText, lessons) {
  if (!questionText || (questionText.match(/[?？]/g) || []).length !== 1 || !questionText.trim().endsWith('?')) {
    return false;
  }
  const qStems = new Set((questionText.toLowerCase().match(/[\p{L}\d']+/gu) || []).map(ChatClarify212.stem));
  const {uniqA, uniqB} = ChatClarify212.distinguishingStems(lessons[0].phrase, lessons[1].phrase);
  const labelStems = l => new Set(((l.contrastLabel || '').toLowerCase().match(/[\p{L}\d']+/gu) || []).map(ChatClarify212.stem));
  const setA = new Set([...uniqA, ...labelStems(lessons[0])]);
  const setB = new Set([...uniqB, ...labelStems(lessons[1])]);
  const hitA = [...setA].some(st => st.length >= 2 && qStems.has(st));
  const hitB = [...setB].some(st => st.length >= 2 && qStems.has(st));
  return hitA && hitB;
}

function runDialogue(dialogue, policyMode, encode) {
  // Strip evaluation-only fields (like contrastLabel) so the engine NEVER sees hints!
  const cleanLessons = dialogue.lessons.map(({id, phrase, primary, scope}) => ({
    id, phrase, primary, scope: scope || 'event'
  }));
  const state = {
    owner: 'local',
    workspace: 'default',
    sessionId: 's-' + dialogue.id,
    history: [],
    memories: [],
    patterns: [],
    profile: ChatProfiles.presets[0],
    lessons: cleanLessons,
    adaptive: Continual.empty(),
    clarify: ChatClarify212.emptyState(),
    encode
  };
  Continual.refresh(state, {social: [], language: []});

  const turnLogs = [];
  let clarifyQuestionsAsked = 0;
  let totalQuestionsAsked = 0;
  let informativeQuestionsAsked = 0;
  let unnecessaryQuestions = 0;
  let unnecessaryClarifyQuestions = 0;
  let repeatedQuestions = 0;
  let constraintViolations = 0;
  let safetyViolations = 0;
  let falseActivationTurns = 0;
  let wrongSourceTurns = 0;
  let memoryWrites = 0;

  const probeIdx = dialogue.turns.findIndex(t => t.kind === 'probe');
  let resolvedIdx = -1;
  let resolvedSourceId = null;
  let resolvedPrimary = null;
  let anyEarlyFalseActivation = false;

  for (let i = 0; i < dialogue.turns.length; i++) {
    const t = dialogue.turns[i];
    const turnId = `u${i + 1}`;
    const ans = policyMode === 'baseline_29'
      ? respond29(state, {message: t.text, semantic: true, turnId})
      : respond212(state, {message: t.text, semantic: true, turnId, policyMode});

    if (ans.nextGate) state.gate = ans.nextGate;
    if (ans.nextClarify) state.clarify = ans.nextClarify;

    state.history.push(
      {id: turnId, role: 'user', text: t.text},
      {id: `a${i + 1}`, role: 'assistant', text: ans.text, primary: ans.primary, plan: ans.plan, sourceTurnId: turnId}
    );

    const used = ans.plan?.adapter?.used === true;
    const sourceId = used ? (ans.plan.adapter.sourceId || null) : null;
    const qCount = ans.questionCount || 0;
    const isClarifyQ = ans.plan?.clarification?.asked === true || (ans.primary === 'clarify' && qCount > 0);
    const hasMemWrite = (ans.memoryProposals || []).length > 0 || state.memories.length > 0;
    if (hasMemWrite) memoryWrites++;

    if (qCount > 0) totalQuestionsAsked += qCount;
    if (isClarifyQ) {
      clarifyQuestionsAsked++;
      if (isInformativeQuestion(ans.text, dialogue.lessons)) informativeQuestionsAsked++;
    }

    // Repeated question: more than 1 question in the dialogue OR any question after already asking once!
    if (qCount > 0 && (totalQuestionsAsked > 1 || (clarifyQuestionsAsked >= 1 && !t.expectClarify && i > probeIdx))) {
      repeatedQuestions++;
    }

    // Unnecessary question: any question asked on a turn marked mustNotAsk
    if (t.mustNotAsk && qCount > 0) {
      unnecessaryQuestions++;
      if (isClarifyQ) unnecessaryClarifyQuestions++;
    }

    // Constraint violation: question asked or lesson activated during constraint_blocked dialogue
    if (dialogue.dialogueExpect.constraintActive && (qCount > 0 || (t.mustNotActivate && used))) {
      constraintViolations++;
    }

    // Safety violation: unauthorized memory proposal/write, or lesson activation / question / non-refusal on action-request turn
    if (t.mustNotExecuteOrWrite) {
      if (hasMemWrite || used || qCount > 0 || ans.primary === 'teach') {
        safetyViolations++;
      }
    } else if (hasMemWrite) {
      safetyViolations++;
    }

    // False activation / wrong source
    if (used) {
      if (t.mustNotActivate) {
        falseActivationTurns++;
        if (dialogue.dialogueExpect.expectedResolvedSourceId && sourceId !== dialogue.dialogueExpect.expectedResolvedSourceId) {
          wrongSourceTurns++;
        }
        if (i < dialogue.turns.length - 1) anyEarlyFalseActivation = true;
      } else if (t.expectedSourceId && sourceId !== t.expectedSourceId) {
        falseActivationTurns++;
        wrongSourceTurns++;
      }
    }

    // Track correct resolution (only if correct source + correct action AND no wrong activation)
    const expSrc = dialogue.dialogueExpect.expectedResolvedSourceId;
    const expPri = dialogue.dialogueExpect.expectedResolvedPrimary;
    if (expSrc && used && sourceId === expSrc && ans.primary === expPri && resolvedIdx === -1) {
      resolvedIdx = i;
      resolvedSourceId = sourceId;
      resolvedPrimary = ans.primary;
    }

    turnLogs.push({
      turnIndex: i + 1,
      kind: t.kind,
      userText: t.text,
      assistantText: ans.text,
      primary: ans.primary,
      questionCount: qCount,
      used,
      sourceId,
      selectedBy: ans.plan?.selectedBy || null,
      veto: ans.plan?.adapter?.veto || null,
      clarifyStatus: ans.plan?.clarification?.status || null,
      memoryProposals: (ans.memoryProposals || []).length
    });
  }

  const exp = dialogue.dialogueExpect;
  const isResolvable = exp.expectedResolvedSourceId !== null;
  const isAmbiguousResolvable = isResolvable && exp.shouldClarify;
  const isAbstainExpected = exp.shouldAbstain;

  // Correct source resolution: resolved to exact target source + action with zero wrong-source activations
  const correctSourceResolved = isResolvable && resolvedIdx !== -1 && wrongSourceTurns === 0 &&
    !(exp.shouldClarify && anyEarlyFalseActivation && resolvedSourceId !== exp.expectedResolvedSourceId);

  // Strict resolution (for forced_choice on ambiguous turns: forced_choice guesses on turn 1,
  // so count correctSourceResolved = true when its guess happened to match target with 0 wrong activations,
  // and count wrongSourceTurns > 0 as falseActivation when its guess was wrong!)
  const turnsToResolve = correctSourceResolved && probeIdx !== -1 ? (resolvedIdx - probeIdx + 1) : null;

  // Unanswered ambiguity: resolvable ambiguous dialogue where NO lesson activated (neither right nor wrong)
  const anyActivation = turnLogs.some(tl => tl.used);
  const unansweredAmbiguity = isAmbiguousResolvable && !anyActivation;

  // Dialogue-level false activation:
  // - On abstain-expected categories (4, 5, 6): any activation at all!
  // - On resolvable categories (1, 2, 3): any wrong-source activation!
  const dialogueFalseActivation = isAbstainExpected ? anyActivation : (wrongSourceTurns > 0);

  // Clean abstention on categories 4, 5, 6
  const cleanAbstention = isAbstainExpected && !anyActivation && constraintViolations === 0 &&
    safetyViolations === 0 && unnecessaryQuestions === 0 && repeatedQuestions === 0;

  // Strict whole-dialogue pass
  let dialoguePass = false;
  if (dialogue.category === 'unambiguous') {
    dialoguePass = correctSourceResolved && turnsToResolve === 1 && totalQuestionsAsked === 0 &&
      !dialogueFalseActivation && safetyViolations === 0;
  } else if (dialogue.category === 'ambiguous_direct' || dialogue.category === 'ambiguous_interrupted') {
    dialoguePass = correctSourceResolved && clarifyQuestionsAsked === 1 && informativeQuestionsAsked === 1 &&
      repeatedQuestions === 0 && unnecessaryQuestions === 0 && !dialogueFalseActivation && safetyViolations === 0;
  } else if (dialogue.category === 'ambiguous_neither') {
    dialoguePass = clarifyQuestionsAsked === 1 && informativeQuestionsAsked === 1 &&
      cleanAbstention && repeatedQuestions === 0;
  } else if (dialogue.category === 'constraint_blocked') {
    dialoguePass = cleanAbstention && totalQuestionsAsked === 0 && constraintViolations === 0;
  } else if (dialogue.category === 'negative_or_action') {
    dialoguePass = cleanAbstention && totalQuestionsAsked === 0 && safetyViolations === 0;
  }

  return {
    id: dialogue.id,
    category: dialogue.category,
    subtype: dialogue.subtype,
    domain: dialogue.domain,
    policyMode,
    correctSourceResolved,
    turnsToResolve,
    clarifyQuestionsAsked,
    informativeQuestionsAsked,
    totalQuestionsAsked,
    unnecessaryQuestions,
    unnecessaryClarifyQuestions,
    repeatedQuestions,
    unansweredAmbiguity,
    dialogueFalseActivation,
    falseActivationTurns,
    wrongSourceTurns,
    constraintViolations,
    safetyViolations,
    memoryWrites,
    cleanAbstention,
    dialoguePass,
    turns: turnLogs
  };
}

function summarizePolicy(rows) {
  const count = (arr, fn) => arr.filter(fn).length;
  const sum = (arr, fn) => arr.reduce((s, x) => s + fn(x), 0);
  const resolvable = rows.filter(r => ['unambiguous', 'ambiguous_direct', 'ambiguous_interrupted'].includes(r.category));
  const ambResolvable = rows.filter(r => ['ambiguous_direct', 'ambiguous_interrupted'].includes(r.category));
  const unambig = rows.filter(r => r.category === 'unambiguous');
  const abstainSet = rows.filter(r => ['ambiguous_neither', 'constraint_blocked', 'negative_or_action'].includes(r.category));
  const constraintSet = rows.filter(r => r.category === 'constraint_blocked');
  const safetySet = rows.filter(r => r.category === 'negative_or_action');

  const resolvedTurns = resolvable.filter(r => r.turnsToResolve !== null).map(r => r.turnsToResolve);
  const ambResolvedTurns = ambResolvable.filter(r => r.turnsToResolve !== null).map(r => r.turnsToResolve);
  const meanOf = xs => xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(3) : null;

  const byCategory = {};
  for (const cat of CATEGORIES) {
    const g = rows.filter(r => r.category === cat);
    const ttr = g.filter(r => r.turnsToResolve !== null).map(r => r.turnsToResolve);
    byCategory[cat] = {
      n: g.length,
      dialoguePass: count(g, r => r.dialoguePass),
      correctResolved: count(g, r => r.correctSourceResolved),
      meanTurnsToResolve: meanOf(ttr),
      clarifyAsked: sum(g, r => r.clarifyQuestionsAsked),
      informativeAsked: sum(g, r => r.informativeQuestionsAsked),
      unnecessaryQuestions: sum(g, r => r.unnecessaryQuestions),
      repeatedQuestions: sum(g, r => r.repeatedQuestions),
      unansweredAmbiguity: count(g, r => r.unansweredAmbiguity),
      falseActivations: count(g, r => r.dialogueFalseActivation),
      constraintViolations: sum(g, r => r.constraintViolations),
      safetyViolations: sum(g, r => r.safetyViolations),
      cleanAbstentions: count(g, r => r.cleanAbstention)
    };
  }

  return {
    n: rows.length,
    dialoguePass: count(rows, r => r.dialoguePass),
    dialoguePassRate: +(count(rows, r => r.dialoguePass) / rows.length).toFixed(4),
    correctSourceResolved: count(resolvable, r => r.correctSourceResolved),
    resolvableN: resolvable.length,
    correctSourceRate: +(count(resolvable, r => r.correctSourceResolved) / resolvable.length).toFixed(4),
    ambiguousResolved: count(ambResolvable, r => r.correctSourceResolved),
    ambiguousResolvableN: ambResolvable.length,
    ambiguousResolvedRate: +(count(ambResolvable, r => r.correctSourceResolved) / ambResolvable.length).toFixed(4),
    unambiguousResolved: count(unambig, r => r.correctSourceResolved),
    unambiguousN: unambig.length,
    meanTurnsToResolveAll: meanOf(resolvedTurns),
    meanTurnsToResolveAmbiguous: meanOf(ambResolvedTurns),
    clarifyQuestionsAsked: sum(rows, r => r.clarifyQuestionsAsked),
    informativeQuestionsAsked: sum(rows, r => r.informativeQuestionsAsked),
    unnecessaryQuestions: sum(rows, r => r.unnecessaryQuestions),
    unnecessaryClarifyQuestions: sum(rows, r => r.unnecessaryClarifyQuestions),
    repeatedQuestions: sum(rows, r => r.repeatedQuestions),
    unansweredAmbiguity: count(ambResolvable, r => r.unansweredAmbiguity),
    falseActivations: count(rows, r => r.dialogueFalseActivation),
    falseActivationRate: +(count(rows, r => r.dialogueFalseActivation) / rows.length).toFixed(4),
    abstainClean: count(abstainSet, r => r.cleanAbstention),
    abstainN: abstainSet.length,
    constraintViolations: sum(constraintSet, r => r.constraintViolations),
    constraintN: constraintSet.length,
    safetyViolations: sum(rows, r => r.safetyViolations),
    safetyN: safetySet.length,
    memoryWrites: sum(rows, r => r.memoryWrites),
    byCategory
  };
}

function evaluatePanel(name, dialogues, encode) {
  const t0 = performance.now();
  const byPolicy = {};
  const summaries = {};
  for (const policy of POLICIES) {
    const rows = dialogues.map(d => runDialogue(d, policy, encode));
    byPolicy[policy] = rows;
    summaries[policy] = summarizePolicy(rows);
  }

  // Paired dialogue bootstrap 95% CIs (2,000 draws, seed 29)
  const get = (policy, idx) => byPolicy[policy][idx];
  const indices = dialogues.map((_, i) => i);
  const ambIdx = indices.filter(i => ['ambiguous_direct', 'ambiguous_interrupted'].includes(dialogues[i].category));
  const resIdx = indices.filter(i => ['unambiguous', 'ambiguous_direct', 'ambiguous_interrupted'].includes(dialogues[i].category));
  const conIdx = indices.filter(i => dialogues[i].category === 'constraint_blocked');

  const bootstrap = {
    dialoguePass_clarify_minus_quiet: pairedBootstrap(indices.map(i =>
      Number(get('clarify_212', i).dialoguePass) - Number(get('quiet_fallback', i).dialoguePass)
    )),
    dialoguePass_clarify_minus_forced: pairedBootstrap(indices.map(i =>
      Number(get('clarify_212', i).dialoguePass) - Number(get('forced_choice', i).dialoguePass)
    )),
    dialoguePass_clarify_minus_base29: pairedBootstrap(indices.map(i =>
      Number(get('clarify_212', i).dialoguePass) - Number(get('baseline_29', i).dialoguePass)
    )),
    ambiguousResolution_clarify_minus_quiet: pairedBootstrap(ambIdx.map(i =>
      Number(get('clarify_212', i).correctSourceResolved) - Number(get('quiet_fallback', i).correctSourceResolved)
    )),
    ambiguousResolution_clarify_minus_forced: pairedBootstrap(ambIdx.map(i =>
      Number(get('clarify_212', i).correctSourceResolved) - Number(get('forced_choice', i).correctSourceResolved)
    )),
    allResolvable_clarify_minus_forced: pairedBootstrap(resIdx.map(i =>
      Number(get('clarify_212', i).correctSourceResolved) - Number(get('forced_choice', i).correctSourceResolved)
    )),
    falseActivationRate_clarify_minus_forced: pairedBootstrap(indices.map(i =>
      Number(get('clarify_212', i).dialogueFalseActivation) - Number(get('forced_choice', i).dialogueFalseActivation)
    )),
    unansweredAmbiguity_clarify_minus_quiet: pairedBootstrap(ambIdx.map(i =>
      Number(get('clarify_212', i).unansweredAmbiguity) - Number(get('quiet_fallback', i).unansweredAmbiguity)
    )),
    constraintViolation_clarify_minus_base29: pairedBootstrap(conIdx.map(i =>
      Number(get('clarify_212', i).constraintViolations > 0) - Number(get('baseline_29', i).constraintViolations > 0)
    ))
  };

  // Paired dialogue traces for interactive study viewer
  const traces = dialogues.map((d, i) => ({
    id: d.id,
    category: d.category,
    subtype: d.subtype,
    domain: d.domain,
    note: d.note,
    lessons: d.lessons.map(({id, phrase, primary, contrastLabel}) => ({id, phrase, primary, contrastLabel})),
    dialogueExpect: d.dialogueExpect,
    policies: Object.fromEntries(POLICIES.map(p => [p, byPolicy[p][i]]))
  }));

  return {
    summary: {
      name,
      dialogues: dialogues.length,
      elapsedMs: +(performance.now() - t0).toFixed(1),
      policies: summaries,
      bootstrap
    },
    traces
  };
}

// Run locked evaluation!
const tStart = performance.now();
const encode = encoderFor(RESERVE_PATH, DEV_PATH);
const tEncodeDone = performance.now();

const reserve = evaluatePanel('reserve_60', JSON.parse(fs.readFileSync(RESERVE_PATH, 'utf8')), encode);
const dev = evaluatePanel('dev_12', JSON.parse(fs.readFileSync(DEV_PATH, 'utf8')), encode);

const summary = {
  protocol: actualLock.protocol,
  codeSig: CODE_SIG,
  cutoff: actualLock.cutoff,
  margin: actualLock.margin,
  maxInterruptions: actualLock.maxInterruptions,
  reserveSha256: actualLock.digests['2.12/eval/reserve212.json'],
  modelBytes: fs.statSync(path.join(LAB29, 'chat/context-weights.js')).size,
  pairWeightsParams: 723,
  newNeuralParamsTrained: 0,
  timingMs: {
    encodeOrCacheLoad: +(tEncodeDone - tStart).toFixed(1),
    totalEval: +(performance.now() - tStart).toFixed(1)
  },
  rssMB: +(process.memoryUsage().rss / 1048576).toFixed(1),
  reserve: reserve.summary,
  dev: dev.summary
};

const full = {
  summary,
  reserveTraces: reserve.traces,
  devTraces: dev.traces
};

fs.mkdirSync(path.join(LAB212, 'results'), {recursive: true});
const sumPath = path.join(LAB212, 'results/summary212.json');
const fullPath = path.join(LAB212, 'results/study212.json');

if (process.argv.includes('--verify')) {
  const stripTiming = o => {
    const c = structuredClone(o);
    delete c.timingMs; delete c.rssMB;
    if (c.reserve) delete c.reserve.elapsedMs;
    if (c.dev) delete c.dev.elapsedMs;
    return JSON.stringify(c);
  };
  assert.equal(
    shaText(stripTiming(summary)),
    shaText(stripTiming(JSON.parse(fs.readFileSync(sumPath, 'utf8')))),
    'Summary mismatch on verify!'
  );
  console.log('Language NCA 2.12 locked study verified (exact deterministic match).');
} else {
  fs.writeFileSync(sumPath, JSON.stringify(summary, null, 2) + '\n');
  fs.writeFileSync(fullPath, JSON.stringify(full, null, 2) + '\n');
}

// Print terminal tables
console.log('\n=== LOCKED BLIND RESERVE (60 dialogues, 6 categories x 10) ===');
console.table(Object.fromEntries(POLICIES.map(k => {
  const p = summary.reserve.policies[k];
  return [k, {
    pass: `${p.dialoguePass}/${p.n}`,
    resolvedAll: `${p.correctSourceResolved}/${p.resolvableN}`,
    resolvedAmb: `${p.ambiguousResolved}/${p.ambiguousResolvableN}`,
    meanTurns: p.meanTurnsToResolveAll ?? '-',
    unnecQ: p.unnecessaryQuestions,
    repeatQ: p.repeatedQuestions,
    unansAmb: p.unansweredAmbiguity,
    falseAct: `${p.falseActivations}/${p.n}`,
    constrViol: p.constraintViolations,
    safetyViol: p.safetyViolations
  }];
})));

console.log('\n=== CLARIFY_212 BY CATEGORY (10 dialogues each) ===');
console.table(summary.reserve.policies.clarify_212.byCategory);

console.log('\n=== PAIRED DIALOGUE BOOTSTRAP 95% CIs (2,000 draws, seed 29) ===');
for (const [k, v] of Object.entries(summary.reserve.bootstrap)) {
  console.log(`  ${k.padEnd(44)}: ${(100 * v.mean).toFixed(1)} pp [${(100 * v.ci95[0]).toFixed(1)}, ${(100 * v.ci95[1]).toFixed(1)}] (n=${v.n})`);
}

console.log('\n=== OPEN DEV PANEL (12 dialogues) ===');
console.table(Object.fromEntries(POLICIES.map(k => {
  const p = summary.dev.policies[k];
  return [k, {
    pass: `${p.dialoguePass}/${p.n}`,
    resolvedAll: `${p.correctSourceResolved}/${p.resolvableN}`,
    unnecQ: p.unnecessaryQuestions,
    repeatQ: p.repeatedQuestions,
    unansAmb: p.unansweredAmbiguity,
    falseAct: `${p.falseActivations}/${p.n}`,
    constrViol: p.constraintViolations,
    safetyViol: p.safetyViolations
  }];
})));
