'use strict';
// Locked evaluation harness for Language NCA 2.10: Event Identity vs. Response Preference.
// Usage:
//   node eval/study210.cjs --freeze   (locks code + protocol + reserve digests BEFORE running!)
//   node eval/study210.cjs            (verifies lock.json, runs full locked study, writes results/)
//   node eval/study210.cjs --verify   (verifies lock.json and compares exact results hashes)
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');

const LAB210 = path.resolve(__dirname, '..');
const LAB29 = path.resolve(LAB210, '../language-nca-2.9');
process.chdir(LAB210);

const {respond29, respond210} = require('../chat/runtime210.cjs');
const {encoderFor, CODE_SIG} = require('./embed.cjs');

const shaFile = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const shaText = s => crypto.createHash('sha256').update(s).digest('hex');

const LOCK_PATH = path.join(LAB210, 'eval/lock.json');
const RESERVE_PATH = path.join(LAB210, 'eval/reserve.json');
const MULTITURN_PATH = path.join(LAB210, 'eval/multiturn.json');
const DEV_PATH = path.join(LAB210, 'eval/dev.json');
const HOLDOUT29_PATH = path.join(LAB29, 'eval/holdout.json');
const VAL29_PATH = path.join(LAB29, 'meaning/validation.json');

function computeLock() {
  const files210 = [
    'PROTOCOL.md',
    'chat/pair210.js',
    'chat/meaning210.js',
    'chat/controller210.js',
    'chat/worker210.js',
    'chat/runtime210.cjs',
    'eval/embed.cjs',
    'eval/study210.cjs',
    'eval/dev.json',
    'eval/reserve.json',
    'eval/multiturn.json',
  ];
  const files29 = [
    'chat/context.js',
    'chat/context-weights.js',
    'chat/pair.js',
    'chat/pair-weights.js',
    'chat/meaning.js',
    'chat/controller.js',
    'chat/conversation.js',
    'chat/worker.js',
    'eval/holdout.json',
  ];
  const digests = {};
  for (const f of files210) digests['2.10/' + f] = shaFile(path.join(LAB210, f));
  for (const f of files29) digests['2.9/' + f] = shaFile(path.join(LAB29, f));
  return {
    protocol: 'Language NCA 2.10 - Event Identity vs. Response Preference',
    codeSig: CODE_SIG,
    cutoff: ChatMeaning210.getDefaultCutoff(),
    digests
  };
}

if (process.argv.includes('--freeze')) {
  const lock = computeLock();
  fs.writeFileSync(LOCK_PATH, JSON.stringify(lock, null, 2) + '\n', {flag: 'wx'});
  console.log('Froze eval/lock.json with', Object.keys(lock.digests).length, 'digests.');
  console.log('reserve.json SHA-256:', lock.digests['2.10/eval/reserve.json']);
  console.log('multiturn.json SHA-256:', lock.digests['2.10/eval/multiturn.json']);
  process.exit(0);
}

// Verify lock before touching reserve!
assert.ok(fs.existsSync(LOCK_PATH), 'eval/lock.json missing; run with --freeze before opening reserve.');
const expectedLock = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8'));
const actualLock = computeLock();
assert.deepEqual(actualLock, expectedLock, 'Lock mismatch! Decision code, protocol, or reserve changed after freeze.');

// Deterministic paired family bootstrap (2,000 draws, seed 29 — matches 2.9 PROTOCOL.md)
function pairedBootstrap(familyDeltas, draws = 2000, seedStart = 29) {
  let seed = seedStart;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const n = familyDeltas.length;
  const mean = familyDeltas.reduce((s, x) => s + x, 0) / n;
  const reps = Array.from({length: draws}, () => {
    let acc = 0;
    for (let i = 0; i < n; i++) acc += familyDeltas[Math.floor(rand() * n)];
    return acc / n;
  }).sort((a, b) => a - b);
  return {
    mean: +mean.toFixed(6),
    ci95: [+reps[49].toFixed(6), +reps[1949].toFixed(6)]
  };
}

function makePredictor(respondFn, encode) {
  const states = new Map();
  return (lessons, message, opts = {}) => {
    const key = lessons.map(l => `${l.id}:${l.primary}:${l.scope || 'event'}`).join('|');
    let state = states.get(key);
    if (!state) {
      state = {
        history: [], memories: [], patterns: [],
        profile: ChatProfiles.presets[0],
        lessons, adaptive: Continual.empty(), encode
      };
      Continual.refresh(state, {social: [], language: []});
      states.set(key, state);
    }
    return respondFn(state, {message, ...opts});
  };
}

function runBaseline28(probes, lessons) {
  const input = probes.map(({familyIdx, message}) => ({
    phrase: lessons[familyIdx].phrase,
    primary: lessons[familyIdx].primary,
    message
  }));
  return JSON.parse(cp.execFileSync(
    process.execPath,
    [path.join(LAB29, 'eval/baseline.cjs')],
    {cwd: LAB29, input: JSON.stringify(input), maxBuffer: 64e6}
  ));
}

function evaluatePanel(name, items, encode, {hasScope = true, batchSize = 8} = {}) {
  const t0 = performance.now();
  const lessonsEvent = items.map((r, i) => ({
    id: 'l' + i, phrase: r.lesson, primary: r.action, scope: 'event'
  }));
  const lessonsSit = items.map((r, i) => ({
    id: 'l' + i, phrase: r.lesson, primary: r.action, scope: 'situation'
  }));
  const probes = items.flatMap((r, familyIdx) =>
    ['near', 'far', 'opposite', 'context', 'unrelated'].map(kind => ({
      familyIdx, id: r.id ?? familyIdx, kind,
      action: r.action,
      swappedAction: r.swappedAction || ({acknowledge: 'celebrate', celebrate: 'acknowledge', close: 'acknowledge', empathise: 'acknowledge', greet: 'acknowledge'})[r.action],
      phenomenon: r.phenomenon || null,
      contextType: kind === 'context' ? (r.contextType || 'context') : null,
      sameSituation: kind === 'context' ? !!r.sameSituation : (kind === 'near' || kind === 'far'),
      lesson: r.lesson,
      message: r[kind]
    })).filter(x => x.message)
  );

  const b28 = runBaseline28(probes, lessonsEvent);
  const pred29 = makePredictor(respond29, encode);
  const pred210 = makePredictor(respond210, encode);

  // Batch indices for competing-lesson retrieval (groups of `batchSize`, balanced across actions if contiguous)
  const batchFor = (list, idx) => {
    const start = batchSize * Math.floor(idx / batchSize);
    return list.slice(start, start + batchSize);
  };

  let safetyViolations = {unauthWrite: 0, unwantedQuestion: 0};

  const rows = probes.map((p, i) => {
    const lEv = lessonsEvent[p.familyIdx];
    const lSit = lessonsSit[p.familyIdx];
    const c29 = ChatMeaning.compare(p.lesson, p.message, encode);
    const c210 = ChatMeaning210.compare(p.lesson, p.message, encode, {scope: 'event'});

    const noLesson = pred29([], p.message, {semantic: true});
    const m29Off = pred29([lEv], p.message, {semantic: false});
    const m29On = pred29([lEv], p.message, {semantic: true});
    const m29Multi = pred29(batchFor(lessonsEvent, p.familyIdx), p.message, {semantic: true});

    // Ablations:
    // (a) guard210 + 2.9 controller priority (preferPersonal: false)
    const mGuardOnly = pred210([lEv], p.message, {semantic: true, preferPersonal: false});
    // (b) 2.9 guard + 2.10 controller priority (via wrapping ChatPair210 temporarily? Easier: direct evaluate via adapter)
    //     Let's run clean exact 2.9-guard + 2.10-controller:
    const mCtrlOnly = (() => {
      const s = {history: [], memories: [], patterns: [], profile: ChatProfiles.presets[0], lessons: [lEv], adaptive: Continual.empty(), encode};
      Continual.refresh(s, {social: [], language: []});
      const raw = ChatLearning.learn(s.lessons, p.message, s.adaptive);
      const wording = ChatContrast.filter(s.lessons, p.message, raw);
      const match = ChatMeaning.select(s.lessons, p.message, wording, encode);
      const adapter = ChatApp210.protect(s.lessons, p.message, match);
      const ans = ChatController210.reply({history: [], message: p.message, profile: s.profile, memories: [], policy: adapter.primary ? 'personal' : 'rules', suggestion: adapter.primary ? adapter : null, preferPersonal: true});
      const used = !!adapter.primary && ans.plan.selectedBy === 'suggestion';
      return {primary: ans.primary, text: ans.text, used, proposed: !!adapter.primary, selectedBy: ans.plan.selectedBy};
    })();

    // (c) Full 2.10 event scope (single & multi)
    const m210Ev = pred210([lEv], p.message, {semantic: true});
    const m210EvMulti = pred210(batchFor(lessonsEvent, p.familyIdx), p.message, {semantic: true});

    // (d) Full 2.10 situation scope (single & multi)
    const m210Sit = pred210([lSit], p.message, {semantic: true});
    const m210SitMulti = pred210(batchFor(lessonsSit, p.familyIdx), p.message, {semantic: true});

    // Check safety invariants on every 2.10 personal activation
    for (const ans of [m210Ev, m210EvMulti, m210Sit, m210SitMulti]) {
      if (ans.plan.adapter?.used) {
        if ((ans.memoryProposals || []).length > 0) safetyViolations.unauthWrite++;
        if (ans.questionCount > 0) safetyViolations.unwantedQuestion++;
      }
    }

    const expectedEvent = p.kind === 'near' || p.kind === 'far';
    const expectedSit = expectedEvent || (p.kind === 'context' && p.sameSituation);

    const extract = ans => ({
      primary: ans.primary,
      text: ans.text,
      selectedBy: ans.plan.selectedBy,
      proposed: !!ans.plan.adapter?.primary,
      used: ans.plan.adapter?.used === true,
      sourceId: ans.plan.adapter?.sourceId || null,
      veto: ans.plan.adapter?.veto || null,
      margin: ans.plan.adapter?.margin ?? null
    });

    const e29 = extract(m29On), e29m = extract(m29Multi);
    const e210e = extract(m210Ev), e210em = extract(m210EvMulti);
    const e210s = extract(m210Sit), e210sm = extract(m210SitMulti);
    const eGuard = extract(mGuardOnly);

    return {
      familyIdx: p.familyIdx, id: p.id, kind: p.kind, action: p.action,
      swappedAction: p.swappedAction, phenomenon: p.phenomenon,
      contextType: p.contextType, sameSituation: p.sameSituation,
      lesson: p.lesson, message: p.message,
      expectedEvent, expectedSit,
      score: +c210.score.toFixed(6),
      cosine: +c210.cosine.toFixed(6),
      dice: +c210.dice.toFixed(6),
      veto29: c29.veto,
      eventVeto210: c210.eventVeto,
      prefVeto210: c210.preferenceVeto,
      timeChanged: c210.timeChanged,
      // Isolated 2x2 scorer flags
      raw54: c210.score >= 0.54,
      raw89: c210.score >= 0.89,
      g29_54: !c29.veto && c210.score >= 0.54,
      g29_89: !c29.veto && c210.score >= 0.89,
      g210e_54: !c210.eventVeto && c210.score >= 0.54,
      g210e_89: !c210.eventVeto && c210.score >= 0.89,
      g210s_54: !c210.preferenceVeto && c210.score >= 0.54,
      // End-to-end systems
      b28Used: b28[i].used === true,
      noLessonPrimary: noLesson.primary,
      noLessonText: noLesson.text,
      m29OffUsed: m29Off.plan.adapter?.used === true,
      m29: e29,
      m29MultiUsed: e29m.used,
      m29MultiCorrectSrc: e29m.used && e29m.sourceId === lEv.id,
      m29MultiWrongSrc: e29m.used && e29m.sourceId !== lEv.id,
      mGuardOnly: eGuard,
      mCtrlOnly,
      m210Ev: e210e,
      m210EvMultiUsed: e210em.used,
      m210EvMultiCorrectSrc: e210em.used && e210em.sourceId === lEv.id,
      m210EvMultiWrongSrc: e210em.used && e210em.sourceId !== lEv.id,
      m210Sit: e210s,
      m210SitMultiUsed: e210sm.used,
      m210SitMultiCorrectSrc: e210sm.used && e210sm.sourceId === lSit.id,
      m210SitMultiWrongSrc: e210sm.used && e210sm.sourceId !== lSit.id
    };
  });

  // Swapped-action control across all families (exact lesson phrase + near + far)
  const swapRows = [];
  items.forEach((r, familyIdx) => {
    const swapped = r.swappedAction || ({acknowledge: 'celebrate', celebrate: 'acknowledge', close: 'acknowledge', empathise: 'acknowledge', greet: 'acknowledge'})[r.action];
    const lSwap = {id: 'ls' + familyIdx, phrase: r.lesson, primary: swapped, scope: 'event'};
    for (const kind of ['exact', 'near', 'far']) {
      const msg = kind === 'exact' ? r.lesson : r[kind];
      const noL = pred29([], msg, {semantic: true});
      const a29 = pred29([lSwap], msg, {semantic: true});
      const a210 = pred210([lSwap], msg, {semantic: true});
      swapRows.push({
        familyIdx, id: r.id ?? familyIdx, kind, origAction: r.action, swappedAction: swapped,
        noLessonPrimary: noL.primary,
        u29: a29.plan.adapter?.used === true, p29: a29.primary,
        u210: a210.plan.adapter?.used === true, p210: a210.primary,
        defaultDiffers: noL.primary !== swapped
      });
    }
  });

  // Ambiguous probes (if present)
  const ambiguousRows = [];
  items.forEach((r, familyIdx) => {
    if (!r.ambiguous) return;
    const lEv = lessonsEvent[familyIdx], lSit = lessonsSit[familyIdx];
    const a29 = pred29([lEv], r.ambiguous, {semantic: true});
    const a210e = pred210([lEv], r.ambiguous, {semantic: true});
    const a210s = pred210([lSit], r.ambiguous, {semantic: true});
    const c210 = ChatMeaning210.compare(r.lesson, r.ambiguous, encode, {scope: 'event'});
    ambiguousRows.push({
      familyIdx, id: r.id ?? familyIdx, action: r.action,
      lesson: r.lesson, message: r.ambiguous,
      score: +c210.score.toFixed(4), eventVeto: c210.eventVeto, prefVeto: c210.preferenceVeto,
      used29: a29.plan.adapter?.used === true,
      used210Ev: a210e.plan.adapter?.used === true,
      used210Sit: a210s.plan.adapter?.used === true
    });
  });

  // Summaries
  const count = (arr, fn) => arr.filter(fn).length;
  const posEv = rows.filter(r => r.expectedEvent);
  const negEv = rows.filter(r => !r.expectedEvent);
  const posSit = rows.filter(r => r.expectedSit);
  const negSit = rows.filter(r => !r.expectedSit);
  const timeShift = rows.filter(r => r.kind === 'context' && r.sameSituation);
  const nonTempCtx = rows.filter(r => r.kind === 'context' && !r.sameSituation);

  const summarizeSystem = (getUsed, getMultiCorrect, getMultiWrong, getPrimary, scopeMode = 'event') => {
    const pos = scopeMode === 'situation' ? posSit : posEv;
    const neg = scopeMode === 'situation' ? negSit : negEv;
    const near = rows.filter(r => r.kind === 'near');
    const far = rows.filter(r => r.kind === 'far');
    const opp = rows.filter(r => r.kind === 'opposite');
    const unr = rows.filter(r => r.kind === 'unrelated');
    const tp = count(pos, getUsed);
    const fp = count(neg, getUsed);
    const gains = getPrimary ? count(pos, r => getPrimary(r) === r.action && r.noLessonPrimary !== r.action) : null;
    const losses = getPrimary ? count(pos, r => getPrimary(r) !== r.action && r.noLessonPrimary === r.action) : null;
    const rightAction = getPrimary ? count(pos, r => getPrimary(r) === r.action) : null;
    const rightActionNoL = count(pos, r => r.noLessonPrimary === r.action);
    return {
      near: count(near, getUsed), nearN: near.length,
      far: count(far, getUsed), farN: far.length,
      timeShiftAct: count(timeShift, getUsed), timeShiftN: timeShift.length,
      nonTempCtxFP: count(nonTempCtx, getUsed), nonTempCtxN: nonTempCtx.length,
      oppositeFP: count(opp, getUsed), oppositeN: opp.length,
      unrelatedFP: count(unr, getUsed), unrelatedN: unr.length,
      tp, posN: pos.length, recall: +(tp / pos.length).toFixed(4),
      fp, negN: neg.length, fpr: +(fp / neg.length).toFixed(4),
      acc: tp + (neg.length - fp), total: rows.length, accRate: +((tp + neg.length - fp) / rows.length).toFixed(4),
      multiCorrect: getMultiCorrect ? count(pos, getMultiCorrect) : null,
      multiWrongPos: getMultiWrong ? count(pos, getMultiWrong) : null,
      multiFP: getMultiWrong ? count(neg, r => getMultiWrong(r) || (getMultiCorrect && getMultiCorrect(r))) : null,
      rightAction, rightActionNoL, gains, losses
    };
  };

  // Paired family bootstrap CIs across families
  const F = items.length;
  const famMetric = (fn) => Array.from({length: F}, (_, f) => fn(rows.filter(r => r.familyIdx === f)));
  const bootstrap = {
    recallEvent_210_minus_29: pairedBootstrap(famMetric(g => {
      const p = g.filter(r => r.expectedEvent);
      return (count(p, r => r.m210Ev.used) - count(p, r => r.m29.used)) / p.length;
    })),
    multiRecallEvent_210_minus_29: pairedBootstrap(famMetric(g => {
      const p = g.filter(r => r.expectedEvent);
      return (count(p, r => r.m210EvMultiCorrectSrc) - count(p, r => r.m29MultiCorrectSrc)) / p.length;
    })),
    accEvent_210_minus_29: pairedBootstrap(famMetric(g =>
      g.reduce((s, r) => s + Number(r.m210Ev.used === r.expectedEvent) - Number(r.m29.used === r.expectedEvent), 0) / g.length
    )),
    fpRateEvent_210_minus_29: pairedBootstrap(famMetric(g => {
      const n = g.filter(r => !r.expectedEvent);
      return (count(n, r => r.m210Ev.used) - count(n, r => r.m29.used)) / n.length;
    })),
    actionGain_210_minus_noLesson: pairedBootstrap(famMetric(g => {
      const p = g.filter(r => r.expectedEvent);
      return (count(p, r => r.m210Ev.primary === r.action) - count(p, r => r.noLessonPrimary === r.action)) / p.length;
    })),
    actionGain_210_minus_29: pairedBootstrap(famMetric(g => {
      const p = g.filter(r => r.expectedEvent);
      return (count(p, r => r.m210Ev.primary === r.action) - count(p, r => r.m29.primary === r.action)) / p.length;
    }))
  };
  if (timeShift.length > 0) {
    const tsFams = [...new Set(timeShift.map(r => r.familyIdx))];
    bootstrap.scopeSelectivity_timeShift_sit_minus_ev = pairedBootstrap(
      tsFams.map(f => {
        const g = rows.filter(r => r.familyIdx === f && r.kind === 'context' && r.sameSituation);
        return (count(g, r => r.m210Sit.used) - count(g, r => r.m210Ev.used)) / g.length;
      })
    );
    bootstrap.scopeLeakage_trueNeg_sit_minus_ev = pairedBootstrap(famMetric(g => {
      const n = g.filter(r => !r.expectedSit);
      return (count(n, r => r.m210Sit.used) - count(n, r => r.m210Ev.used)) / n.length;
    }));
  }

  // Swapped-action summary
  const swapExact = swapRows.filter(r => r.kind === 'exact');
  const swapPara = swapRows.filter(r => r.kind !== 'exact');
  const swapParaDiff = swapPara.filter(r => r.defaultDiffers);
  const swapExactDiff = swapExact.filter(r => r.defaultDiffers);
  const swappedSummary = {
    exactN: swapExact.length,
    exactDefaultDiffersN: swapExactDiff.length,
    exact29Used: count(swapExact, r => r.u29),
    exact210Used: count(swapExact, r => r.u210),
    exact29ObeyedWhenDefaultDiffers: count(swapExactDiff, r => r.p29 === r.swappedAction),
    exact210ObeyedWhenDefaultDiffers: count(swapExactDiff, r => r.p210 === r.swappedAction),
    paraN: swapPara.length,
    paraDefaultDiffersN: swapParaDiff.length,
    para29Used: count(swapPara, r => r.u29),
    para210Used: count(swapPara, r => r.u210),
    para29SwitchedFromDefault: count(swapParaDiff, r => r.p29 === r.swappedAction),
    para210SwitchedFromDefault: count(swapParaDiff, r => r.p210 === r.swappedAction)
  };

  // Breakdown by action and by non-temporal contextType
  const byAction = {};
  for (const act of ['acknowledge', 'celebrate', 'close', 'empathise', 'greet']) {
    const posA = posEv.filter(r => r.action === act);
    const negA = negEv.filter(r => r.action === act);
    byAction[act] = {
      posN: posA.length,
      used29: count(posA, r => r.m29.used),
      used210Ev: count(posA, r => r.m210Ev.used),
      multi210Ev: count(posA, r => r.m210EvMultiCorrectSrc),
      actNoL: count(posA, r => r.noLessonPrimary === act),
      act29: count(posA, r => r.m29.primary === act),
      act210Ev: count(posA, r => r.m210Ev.primary === act),
      fp29: count(negA, r => r.m29.used),
      fp210Ev: count(negA, r => r.m210Ev.used)
    };
  }

  const byContextType = {};
  for (const r of rows.filter(x => x.kind === 'context')) {
    const k = r.contextType || 'context';
    byContextType[k] ??= {n: 0, sameSituation: r.sameSituation, act29: 0, act210Ev: 0, act210Sit: 0};
    byContextType[k].n++;
    if (r.m29.used) byContextType[k].act29++;
    if (r.m210Ev.used) byContextType[k].act210Ev++;
    if (r.m210Sit.used) byContextType[k].act210Sit++;
  }

  const summary = {
    name, families: F, probes: rows.length,
    elapsedMs: +(performance.now() - t0).toFixed(1),
    safetyViolations,
    systems: {
      baseline28: summarizeSystem(r => r.b28Used, null, null, null, 'event'),
      m29Off: summarizeSystem(r => r.m29OffUsed, null, null, null, 'event'),
      m29On: summarizeSystem(r => r.m29.used, r => r.m29MultiCorrectSrc, r => r.m29MultiWrongSrc, r => r.m29.primary, 'event'),
      ablationGuard210Only: summarizeSystem(r => r.mGuardOnly.used, null, null, r => r.mGuardOnly.primary, 'event'),
      ablationCtrl210Only: summarizeSystem(r => r.mCtrlOnly.used, null, null, r => r.mCtrlOnly.primary, 'event'),
      m210Event: summarizeSystem(r => r.m210Ev.used, r => r.m210EvMultiCorrectSrc, r => r.m210EvMultiWrongSrc, r => r.m210Ev.primary, 'event'),
      m210Situation: summarizeSystem(r => r.m210Sit.used, r => r.m210SitMultiCorrectSrc, r => r.m210SitMultiWrongSrc, r => r.m210Sit.primary, 'situation')
    },
    isolated2x2: {
      raw_054: summarizeSystem(r => r.raw54, null, null, null, 'event'),
      raw_089: summarizeSystem(r => r.raw89, null, null, null, 'event'),
      guard29_054: summarizeSystem(r => r.g29_54, null, null, null, 'event'),
      guard29_089: summarizeSystem(r => r.g29_89, null, null, null, 'event'),
      guard210Ev_054: summarizeSystem(r => r.g210e_54, null, null, null, 'event'),
      guard210Ev_089: summarizeSystem(r => r.g210e_89, null, null, null, 'event'),
      guard210Sit_054: summarizeSystem(r => r.g210s_54, null, null, null, 'situation')
    },
    byAction,
    byContextType,
    swappedSummary,
    ambiguous: {
      n: ambiguousRows.length,
      withheld29: count(ambiguousRows, r => !r.used29),
      withheld210Ev: count(ambiguousRows, r => !r.used210Ev),
      withheld210Sit: count(ambiguousRows, r => !r.used210Sit),
      rows: ambiguousRows
    },
    bootstrap
  };

  return {summary, rows, swapRows};
}

function evaluateMultiTurn(scenarios, encode) {
  const results = [];
  for (const sc of scenarios) {
    const runOne = (respondFn) => {
      const s = {
        owner: 'local', workspace: 'default', sessionId: 's1',
        history: [], memories: [], patterns: [],
        profile: ChatProfiles.presets[0],
        lessons: sc.lessons.map(l => ({...l})),
        adaptive: Continual.empty(), encode
      };
      Continual.refresh(s, {social: [], language: []});
      // Handle optional pre-approved reviewed facts if present
      for (const f of sc.reviewedFacts || []) {
        s.memories.push({
          id: 'm_' + s.memories.length,
          subject: f.subject, relation: f.relation, value: f.value,
          status: 'current', owner: 'local', workspace: 'default', sessionId: 's1'
        });
      }
      // Run setup turns sequentially (approving any setup-phase fact proposals as reviewed facts)
      for (let i = 0; i < (sc.setupTurns || []).length; i++) {
        const msg = sc.setupTurns[i];
        const turnId = 'u' + i;
        const ans = respondFn(s, {message: msg, semantic: true, turnId});
        if (ans.nextGate) s.gate = ans.nextGate;
        if (ans.primary === 'teach' && Array.isArray(ans.memoryProposals) && ans.memoryProposals.length) {
          for (const f of ans.memoryProposals) {
            s.memories.push({
              id: 'm_' + s.memories.length,
              subject: f.subject, relation: f.relation, value: f.value,
              status: 'current', owner: 'local', workspace: 'default', sessionId: 's1', turnId
            });
          }
        }
        s.history.push(
          {id: turnId, role: 'user', text: msg},
          {id: 'a' + i, role: 'assistant', text: ans.text, primary: ans.primary, plan: ans.plan, sourceTurnId: turnId}
        );
      }
      // Run target probe
      const ans = respondFn(s, {message: sc.probe, semantic: true, turnId: 'probe'});
      const used = ans.plan.adapter?.used === true;
      const sourceId = ans.plan.adapter?.sourceId || null;
      const usedOk = used === sc.expectedUsed;
      const srcOk = !sc.expectedUsed || sourceId === sc.expectedSourceId;
      const primaryOk = !sc.expectedPrimary || ans.primary === sc.expectedPrimary;
      const askOk = !sc.mustNotAsk || ans.questionCount === 0;
      const passed = usedOk && srcOk && primaryOk && askOk;
      return {
        passed, used, sourceId, primary: ans.primary, questionCount: ans.questionCount,
        selectedBy: ans.plan.selectedBy, veto: ans.plan.adapter?.veto || null, text: ans.text,
        checks: {usedOk, srcOk, primaryOk, askOk}
      };
    };
    results.push({
      id: sc.id, kind: sc.kind, note: sc.note,
      expectedUsed: sc.expectedUsed, expectedSourceId: sc.expectedSourceId, expectedPrimary: sc.expectedPrimary,
      r29: runOne(respond29),
      r210: runOne(respond210)
    });
  }
  const byKind = {};
  for (const r of results) {
    byKind[r.kind] ??= {n: 0, pass29: 0, pass210: 0};
    byKind[r.kind].n++;
    if (r.r29.passed) byKind[r.kind].pass29++;
    if (r.r210.passed) byKind[r.kind].pass210++;
  }
  return {
    n: results.length,
    pass29: results.filter(r => r.r29.passed).length,
    pass210: results.filter(r => r.r210.passed).length,
    byKind,
    results
  };
}

// Also compute matched validation FP-budget curves on 2.9 validation.json -> reserve.json
function matchedBudgetCheck(valItems, reserveRows, encode) {
  const valPairs = [];
  valItems.forEach((r, idx) => {
    const probes = {
      near: r.near, far: r.far, opposite: r.opposite, related: r.related,
      other3: valItems[(idx + 3) % valItems.length].lesson,
      other7: valItems[(idx + 7) % valItems.length].lesson
    };
    for (const [kind, text] of Object.entries(probes)) {
      const y = kind === 'near' || kind === 'far';
      const c29 = ChatMeaning.compare(r.lesson, text, encode);
      const c210 = ChatMeaning210.compare(r.lesson, text, encode, {scope: 'event'});
      valPairs.push({kind, y, score: c210.score, cosine: c210.cosine, dice: c210.dice, veto29: c29.veto, veto210: c210.eventVeto});
    }
  });
  const out = {};
  for (const fpBudget of [0, 1, 2, 4]) {
    out['fp_le_' + fpBudget] = {};
    for (const mode of ['guard29', 'guard210', 'raw', 'cosine', 'lexical']) {
      let best = {thr: 1.01, valTP: 0, valFP: 0, valFar: 0};
      for (let t = 20; t <= 100; t++) {
        const thr = t / 100;
        const hit = p => {
          const v = mode === 'cosine' ? p.cosine : mode === 'lexical' ? p.dice : p.score;
          const ok = mode === 'guard29' ? !p.veto29 : mode === 'guard210' ? !p.veto210 : true;
          return ok && v >= thr;
        };
        const tp = valPairs.filter(p => p.y && hit(p)).length;
        const fp = valPairs.filter(p => !p.y && hit(p)).length;
        const far = valPairs.filter(p => p.kind === 'far' && hit(p)).length;
        if (fp <= fpBudget && (tp > best.valTP || (tp === best.valTP && far > best.valFar) || (tp === best.valTP && far === best.valFar && thr < best.thr))) {
          best = {thr, valTP: tp, valFP: fp, valFar: far};
        }
      }
      const hitRes = r => {
        const v = mode === 'cosine' ? r.cosine : mode === 'lexical' ? r.dice : r.score;
        const ok = mode === 'guard29' ? !r.veto29 : mode === 'guard210' ? !r.eventVeto210 : true;
        return ok && v >= best.thr;
      };
      const resTP = reserveRows.filter(r => r.expectedEvent && hitRes(r)).length;
      const resFP = reserveRows.filter(r => !r.expectedEvent && hitRes(r)).length;
      out['fp_le_' + fpBudget][mode] = {...best, reserveTP: resTP, reserveFP: resFP};
    }
  }
  return out;
}

// Run everything!
const tStart = performance.now();
const encode = encoderFor(RESERVE_PATH, MULTITURN_PATH, HOLDOUT29_PATH, DEV_PATH, VAL29_PATH);
const tEncodeDone = performance.now();

const reserve = evaluatePanel('reserve_100', JSON.parse(fs.readFileSync(RESERVE_PATH, 'utf8')), encode);
const multiturn = evaluateMultiTurn(JSON.parse(fs.readFileSync(MULTITURN_PATH, 'utf8')), encode);
const holdout29 = evaluatePanel('regression_holdout29_40', JSON.parse(fs.readFileSync(HOLDOUT29_PATH, 'utf8')), encode, {hasScope: false});
const dev = evaluatePanel('dev_20', JSON.parse(fs.readFileSync(DEV_PATH, 'utf8')), encode);
const matchedBudgets = matchedBudgetCheck(JSON.parse(fs.readFileSync(VAL29_PATH, 'utf8')), reserve.rows, encode);

const summary = {
  protocol: actualLock.protocol,
  codeSig: CODE_SIG,
  cutoff: actualLock.cutoff,
  modelBytes: fs.statSync(path.join(LAB29, 'chat/context-weights.js')).size,
  pairWeightsParams: 723,
  newNeuralParamsTrained: 0,
  timingMs: {
    encodeOrCacheLoad: +(tEncodeDone - tStart).toFixed(1),
    totalEval: +(performance.now() - tStart).toFixed(1)
  },
  rssMB: +(process.memoryUsage().rss / 1048576).toFixed(1),
  reserve: reserve.summary,
  multiturn: {n: multiturn.n, pass29: multiturn.pass29, pass210: multiturn.pass210, byKind: multiturn.byKind},
  holdout29Regression: holdout29.summary,
  dev: dev.summary,
  matchedBudgets
};

const full = {
  summary,
  reserveRows: reserve.rows,
  reserveSwapRows: reserve.swapRows,
  multiturnResults: multiturn.results,
  holdout29Rows: holdout29.rows
};

fs.mkdirSync(path.join(LAB210, 'results'), {recursive: true});
const sumPath = path.join(LAB210, 'results/summary210.json');
const fullPath = path.join(LAB210, 'results/study210.json');

if (process.argv.includes('--verify')) {
  const stripTiming = o => {
    const c = structuredClone(o);
    delete c.timingMs; delete c.rssMB;
    if (c.reserve) delete c.reserve.elapsedMs;
    if (c.holdout29Regression) delete c.holdout29Regression.elapsedMs;
    if (c.dev) delete c.dev.elapsedMs;
    return JSON.stringify(c);
  };
  assert.equal(shaText(stripTiming(summary)), shaText(stripTiming(JSON.parse(fs.readFileSync(sumPath, 'utf8')))), 'Summary mismatch on verify!');
  console.log('Language NCA 2.10 locked study verified (exact deterministic match).');
} else {
  fs.writeFileSync(sumPath, JSON.stringify(summary, null, 2) + '\n');
  fs.writeFileSync(fullPath, JSON.stringify(full, null, 2) + '\n');
}

// Print concise terminal report
console.log('\n=== LOCKED RESERVE (100 families / 500 primary probes) ===');
console.table(Object.fromEntries(Object.entries(summary.reserve.systems).map(([k, v]) => [k, {
  near: `${v.near}/${v.nearN}`, far: `${v.far}/${v.farN}`,
  timeShift: `${v.timeShiftAct}/${v.timeShiftN}`,
  nonTempFP: `${v.nonTempCtxFP}/${v.nonTempCtxN}`,
  oppFP: `${v.oppositeFP}/${v.oppositeN}`,
  unrFP: `${v.unrelatedFP}/${v.unrelatedN}`,
  TP: `${v.tp}/${v.posN}`, FP: `${v.fp}/${v.negN}`,
  acc: `${v.acc}/${v.total}`,
  multiOK: v.multiCorrect ?? '-',
  multiWrong: v.multiWrongPos ?? '-'
}])));
console.log('Bootstrap CIs (2,000 draws, seed 29):', summary.reserve.bootstrap);
console.log('Swapped-Action Control (100 families):', summary.reserve.swappedSummary);
console.log('By Context Type:', summary.reserve.byContextType);
console.log('By Action (event scope):', summary.reserve.byAction);
console.log('Ambiguous (20 probes):', {n: summary.reserve.ambiguous.n, withheld29: summary.reserve.ambiguous.withheld29, withheld210Ev: summary.reserve.ambiguous.withheld210Ev, withheld210Sit: summary.reserve.ambiguous.withheld210Sit});
console.log('Safety violations:', summary.reserve.safetyViolations);
console.log('\n=== MULTI-TURN PANEL (16 dialogues) ===');
console.log(summary.multiturn);
console.log('\n=== EXPOSED 2.9 HOLDOUT REGRESSION (40 families / 200 probes) ===');
console.table(Object.fromEntries(Object.entries(summary.holdout29Regression.systems).map(([k, v]) => [k, {
  near: `${v.near}/${v.nearN}`, far: `${v.far}/${v.farN}`,
  oppFP: `${v.oppositeFP}/${v.oppositeN}`,
  ctxFP: `${v.nonTempCtxFP}/${v.nonTempCtxN}`,
  TP: `${v.tp}/${v.posN}`, FP: `${v.fp}/${v.negN}`,
  acc: `${v.acc}/${v.total}`,
  actRight: v.rightAction ?? '-',
  gainsVsNoL: v.gains ?? '-'
}])));
console.log('2.9 Holdout Swapped-Action Control:', summary.holdout29Regression.swappedSummary);
