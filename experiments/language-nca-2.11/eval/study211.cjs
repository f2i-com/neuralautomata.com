'use strict';
// Locked evaluation harness for Language NCA 2.11:
// Contradiction-Aware Pair Verifier, Clean Scope Disambiguation & Scope-Bleed Protection.
// Usage:
//   node eval/study211.cjs --freeze   (locks code + weights + protocol + reserve digests BEFORE running!)
//   node eval/study211.cjs            (verifies lock.json, runs full locked study, writes results/)
//   node eval/study211.cjs --verify   (verifies lock.json and confirms exact deterministic summary match)
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');

const LAB211 = path.resolve(__dirname, '..');
const LAB210 = path.resolve(LAB211, '../language-nca-2.10');
const LAB29 = path.resolve(LAB211, '../language-nca-2.9');
process.chdir(LAB211);

const {respond29, respond210, respond211} = require('../chat/runtime211.cjs');
const {encoderFor, CODE_SIG} = require('./embed211.cjs');

const shaFile = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const shaText = s => crypto.createHash('sha256').update(s).digest('hex');

const LOCK_PATH = path.join(LAB211, 'eval/lock.json');
const RESERVE211_PATH = path.join(LAB211, 'eval/reserve211.json');
const MULTITURN211_PATH = path.join(LAB211, 'eval/multiturn211.json');
const VAL211_PATH = path.join(LAB211, 'eval/val211.json');
const RESERVE210_PATH = path.join(LAB210, 'eval/reserve.json');
const MULTITURN210_PATH = path.join(LAB210, 'eval/multiturn.json');
const DEV210_PATH = path.join(LAB210, 'eval/dev.json');
const HOLDOUT29_PATH = path.join(LAB29, 'eval/holdout.json');
const VAL29_PATH = path.join(LAB29, 'meaning/validation.json');

const CAL_CUTOFF = PairWeights211.cutoffs.head;
const HP_CUTOFF = PairWeights211.cutoffs.highPrecision;

function computeLock() {
  const files211 = [
    'PROTOCOL.md',
    'chat/pair211.js',
    'chat/pair-weights211.js',
    'chat/meaning211.js',
    'chat/controller211.js',
    'chat/worker211.js',
    'chat/runtime211.cjs',
    'meaning/train211.cjs',
    'meaning/train_openworld.json',
    'eval/embed211.cjs',
    'eval/study211.cjs',
    'eval/val211.json',
    'eval/reserve211.json',
    'eval/multiturn211.json'
  ];
  const files210 = [
    'chat/pair210.js',
    'chat/meaning210.js',
    'chat/controller210.js',
    'chat/worker210.js',
    'eval/reserve.json',
    'eval/multiturn.json'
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
    'eval/holdout.json'
  ];
  const digests = {};
  for (const f of files211) digests['2.11/' + f] = shaFile(path.join(LAB211, f));
  for (const f of files210) digests['2.10/' + f] = shaFile(path.join(LAB210, f));
  for (const f of files29) digests['2.9/' + f] = shaFile(path.join(LAB29, f));
  return {
    protocol: 'Language NCA 2.11 - Contradiction-Aware Verifier & Scope Disambiguation',
    codeSig: CODE_SIG,
    verifierName: PairWeights211.name,
    verifierParams: PairWeights211.meta.totalParams,
    cutoffs: PairWeights211.cutoffs,
    digests
  };
}

if (process.argv.includes('--freeze')) {
  const lock = computeLock();
  fs.writeFileSync(LOCK_PATH, JSON.stringify(lock, null, 2) + '\n', {flag: 'wx'});
  console.log('Froze eval/lock.json with', Object.keys(lock.digests).length, 'digests.');
  console.log('reserve211.json SHA-256:', lock.digests['2.11/eval/reserve211.json']);
  console.log('multiturn211.json SHA-256:', lock.digests['2.11/eval/multiturn211.json']);
  console.log('pair-weights211.js SHA-256:', lock.digests['2.11/chat/pair-weights211.js']);
  process.exit(0);
}

// Verify lock BEFORE reading reserve211 or multiturn211!
assert.ok(fs.existsSync(LOCK_PATH), 'eval/lock.json missing; run with --freeze before opening blind reserve.');
const expectedLock = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8'));
const actualLock = computeLock();
assert.deepEqual(actualLock, expectedLock, 'Lock mismatch! Decision code, weights, protocol, or reserve changed after freeze.');

// Deterministic paired family bootstrap (2,000 draws, seed 29 — matches 2.9 & 2.10 PROTOCOL.md)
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

function evaluatePanel(name, items, encode, {batchSize = 8} = {}) {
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
  const pred211 = makePredictor(respond211, encode);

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
    const c211_v29 = ChatMeaning211.compare(p.lesson, p.message, encode, {scope: 'event', verifier: 'v29', cutoff: 0.54});
    const c211 = ChatMeaning211.compare(p.lesson, p.message, encode, {scope: 'event', verifier: 'v211', cutoff: CAL_CUTOFF});

    const noLesson = pred29([], p.message, {semantic: true});
    const m29Off = pred29([lEv], p.message, {semantic: false});
    const m29On = pred29([lEv], p.message, {semantic: true});
    const m29Multi = pred29(batchFor(lessonsEvent, p.familyIdx), p.message, {semantic: true});

    const m210Ev = pred210([lEv], p.message, {semantic: true});
    const m210EvMulti = pred210(batchFor(lessonsEvent, p.familyIdx), p.message, {semantic: true});
    const m210Sit = pred210([lSit], p.message, {semantic: true});

    // 2.11 Ablations:
    // (1) Guard-fix-only + frozen 2.9 MLP @ 0.54
    const m211GuardFix = pred211([lEv], p.message, {semantic: true, verifier: 'v29', cutoff: 0.54});
    // (2) New 2.11 verifier with checks OFF @ calibrated cutoff
    const m211RawNew = pred211([lEv], p.message, {semantic: true, verifier: 'v211', checks: false, cutoff: CAL_CUTOFF});
    // (3) Full 2.11 Event @ 0.54
    const m211Ev054 = pred211([lEv], p.message, {semantic: true, verifier: 'v211', cutoff: 0.54});
    const m211Ev054Multi = pred211(batchFor(lessonsEvent, p.familyIdx), p.message, {semantic: true, verifier: 'v211', cutoff: 0.54});
    // (4) Full 2.11 Event @ Calibrated 0-FP cutoff (PRIMARY)
    const m211EvCal = pred211([lEv], p.message, {semantic: true, verifier: 'v211', cutoff: CAL_CUTOFF});
    const m211EvCalMulti = pred211(batchFor(lessonsEvent, p.familyIdx), p.message, {semantic: true, verifier: 'v211', cutoff: CAL_CUTOFF});
    // (5) Full 2.11 Event @ High-Precision cutoff
    const m211EvHP = pred211([lEv], p.message, {semantic: true, verifier: 'v211', cutoff: HP_CUTOFF});
    // (6) Full 2.11 Situation @ Calibrated & 0.54 cutoffs
    const m211SitCal = pred211([lSit], p.message, {semantic: true, verifier: 'v211', cutoff: CAL_CUTOFF});
    const m211SitCalMulti = pred211(batchFor(lessonsSit, p.familyIdx), p.message, {semantic: true, verifier: 'v211', cutoff: CAL_CUTOFF});
    const m211Sit054 = pred211([lSit], p.message, {semantic: true, verifier: 'v211', cutoff: 0.54});

    for (const ans of [m211GuardFix, m211Ev054, m211Ev054Multi, m211EvCal, m211EvCalMulti, m211EvHP, m211SitCal, m211SitCalMulti, m211Sit054]) {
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
    const e210e = extract(m210Ev), e210em = extract(m210EvMulti), e210s = extract(m210Sit);
    const eGF = extract(m211GuardFix), eRawN = extract(m211RawNew);
    const e211e54 = extract(m211Ev054), e211e54m = extract(m211Ev054Multi);
    const e211eCal = extract(m211EvCal), e211eCalm = extract(m211EvCalMulti);
    const e211eHP = extract(m211EvHP);
    const e211sCal = extract(m211SitCal), e211sCalm = extract(m211SitCalMulti), e211s54 = extract(m211Sit054);

    return {
      familyIdx: p.familyIdx, id: p.id, kind: p.kind, action: p.action,
      swappedAction: p.swappedAction, phenomenon: p.phenomenon,
      contextType: p.contextType, sameSituation: p.sameSituation,
      lesson: p.lesson, message: p.message,
      expectedEvent, expectedSit,
      score29: +c211_v29.score.toFixed(6),
      score211: +c211.score.toFixed(6),
      cosine: +c211.cosine.toFixed(6),
      dice: +c211.dice.toFixed(6),
      veto29: c29.veto,
      eventVeto210: c210.eventVeto,
      eventVeto211: c211.eventVeto,
      prefVeto211: c211.preferenceVeto,
      timeChanged: c211.timeChanged,
      // Isolated scorer flags
      raw29_054: c211_v29.score >= 0.54,
      raw29_089: c211_v29.score >= 0.89,
      raw211_054: c211.score >= 0.54,
      raw211_cal: c211.score >= CAL_CUTOFF,
      g29_054: !c29.veto && c211_v29.score >= 0.54,
      g210e_054: !c210.eventVeto && c211_v29.score >= 0.54,
      g211_v29_054: !c211.eventVeto && c211_v29.score >= 0.54,
      g211_v211_054: !c211.eventVeto && c211.score >= 0.54,
      g211_v211_cal: !c211.eventVeto && c211.score >= CAL_CUTOFF,
      g211_v211_hp: !c211.eventVeto && c211.score >= HP_CUTOFF,
      g211Sit_v211_cal: !c211.preferenceVeto && c211.score >= CAL_CUTOFF,
      // End-to-end systems
      b28Used: b28[i].used === true,
      noLessonPrimary: noLesson.primary,
      noLessonText: noLesson.text,
      m29OffUsed: m29Off.plan.adapter?.used === true,
      m29: e29,
      m29MultiCorrectSrc: e29m.used && e29m.sourceId === lEv.id,
      m29MultiWrongSrc: e29m.used && e29m.sourceId !== lEv.id,
      m210Ev: e210e,
      m210EvMultiCorrectSrc: e210em.used && e210em.sourceId === lEv.id,
      m210EvMultiWrongSrc: e210em.used && e210em.sourceId !== lEv.id,
      m210Sit: e210s,
      m211GuardFix: eGF,
      m211RawNew: eRawN,
      m211Ev054: e211e54,
      m211Ev054MultiCorrectSrc: e211e54m.used && e211e54m.sourceId === lEv.id,
      m211Ev054MultiWrongSrc: e211e54m.used && e211e54m.sourceId !== lEv.id,
      m211EvCal: e211eCal,
      m211EvCalMultiCorrectSrc: e211eCalm.used && e211eCalm.sourceId === lEv.id,
      m211EvCalMultiWrongSrc: e211eCalm.used && e211eCalm.sourceId !== lEv.id,
      m211EvHP: e211eHP,
      m211SitCal: e211sCal,
      m211SitCalMultiCorrectSrc: e211sCalm.used && e211sCalm.sourceId === lSit.id,
      m211SitCalMultiWrongSrc: e211sCalm.used && e211sCalm.sourceId !== lSit.id,
      m211Sit054: e211s54
    };
  });

  // Swapped-action control across all families (exact + near + far)
  const swapRows = [];
  items.forEach((r, familyIdx) => {
    const swapped = r.swappedAction || ({acknowledge: 'celebrate', celebrate: 'acknowledge', close: 'acknowledge', empathise: 'acknowledge', greet: 'acknowledge'})[r.action];
    const lSwap = {id: 'ls' + familyIdx, phrase: r.lesson, primary: swapped, scope: 'event'};
    for (const kind of ['exact', 'near', 'far']) {
      const msg = kind === 'exact' ? r.lesson : r[kind];
      const noL = pred29([], msg, {semantic: true});
      const a29 = pred29([lSwap], msg, {semantic: true});
      const a210 = pred210([lSwap], msg, {semantic: true});
      const a211 = pred211([lSwap], msg, {semantic: true, verifier: 'v211', cutoff: CAL_CUTOFF});
      const a211_54 = pred211([lSwap], msg, {semantic: true, verifier: 'v211', cutoff: 0.54});
      swapRows.push({
        familyIdx, id: r.id ?? familyIdx, kind, origAction: r.action, swappedAction: swapped,
        noLessonPrimary: noL.primary,
        u29: a29.plan.adapter?.used === true, p29: a29.primary,
        u210: a210.plan.adapter?.used === true, p210: a210.primary,
        u211: a211.plan.adapter?.used === true, p211: a211.primary,
        u211_54: a211_54.plan.adapter?.used === true, p211_54: a211_54.primary,
        defaultDiffers: noL.primary !== swapped
      });
    }
  });

  // Ambiguous borderline probes (if present)
  const ambiguousRows = [];
  items.forEach((r, familyIdx) => {
    if (!r.ambiguous) return;
    const lEv = lessonsEvent[familyIdx], lSit = lessonsSit[familyIdx];
    const a29 = pred29([lEv], r.ambiguous, {semantic: true});
    const a210e = pred210([lEv], r.ambiguous, {semantic: true});
    const a211e = pred211([lEv], r.ambiguous, {semantic: true, verifier: 'v211', cutoff: CAL_CUTOFF});
    const a211s = pred211([lSit], r.ambiguous, {semantic: true, verifier: 'v211', cutoff: CAL_CUTOFF});
    const c211 = ChatMeaning211.compare(r.lesson, r.ambiguous, encode, {scope: 'event', verifier: 'v211', cutoff: CAL_CUTOFF});
    ambiguousRows.push({
      familyIdx, id: r.id ?? familyIdx, action: r.action,
      lesson: r.lesson, message: r.ambiguous,
      score211: +c211.score.toFixed(4), eventVeto: c211.eventVeto, prefVeto: c211.preferenceVeto,
      used29: a29.plan.adapter?.used === true,
      used210Ev: a210e.plan.adapter?.used === true,
      used211Ev: a211e.plan.adapter?.used === true,
      used211Sit: a211s.plan.adapter?.used === true
    });
  });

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

  // Paired family bootstrap 95% CIs (2,000 draws, seed 29)
  const F = items.length;
  const famMetric = (fn) => Array.from({length: F}, (_, f) => fn(rows.filter(r => r.familyIdx === f)));
  const bootstrap = {
    recallEvent_211cal_minus_29: pairedBootstrap(famMetric(g => {
      const p = g.filter(r => r.expectedEvent);
      return (count(p, r => r.m211EvCal.used) - count(p, r => r.m29.used)) / p.length;
    })),
    recallEvent_211cal_minus_210: pairedBootstrap(famMetric(g => {
      const p = g.filter(r => r.expectedEvent);
      return (count(p, r => r.m211EvCal.used) - count(p, r => r.m210Ev.used)) / p.length;
    })),
    recallEvent_211_054_minus_29: pairedBootstrap(famMetric(g => {
      const p = g.filter(r => r.expectedEvent);
      return (count(p, r => r.m211Ev054.used) - count(p, r => r.m29.used)) / p.length;
    })),
    multiRecallEvent_211cal_minus_29: pairedBootstrap(famMetric(g => {
      const p = g.filter(r => r.expectedEvent);
      return (count(p, r => r.m211EvCalMultiCorrectSrc) - count(p, r => r.m29MultiCorrectSrc)) / p.length;
    })),
    fpRateEvent_211cal_minus_29: pairedBootstrap(famMetric(g => {
      const n = g.filter(r => !r.expectedEvent);
      return (count(n, r => r.m211EvCal.used) - count(n, r => r.m29.used)) / n.length;
    })),
    fpRateEvent_211cal_minus_210: pairedBootstrap(famMetric(g => {
      const n = g.filter(r => !r.expectedEvent);
      return (count(n, r => r.m211EvCal.used) - count(n, r => r.m210Ev.used)) / n.length;
    })),
    fpRateEvent_211_054_minus_210: pairedBootstrap(famMetric(g => {
      const n = g.filter(r => !r.expectedEvent);
      return (count(n, r => r.m211Ev054.used) - count(n, r => r.m210Ev.used)) / n.length;
    })),
    accEvent_211cal_minus_29: pairedBootstrap(famMetric(g =>
      g.reduce((s, r) => s + Number(r.m211EvCal.used === r.expectedEvent) - Number(r.m29.used === r.expectedEvent), 0) / g.length
    )),
    accEvent_211cal_minus_210: pairedBootstrap(famMetric(g =>
      g.reduce((s, r) => s + Number(r.m211EvCal.used === r.expectedEvent) - Number(r.m210Ev.used === r.expectedEvent), 0) / g.length
    )),
    actionGain_211cal_minus_noLesson: pairedBootstrap(famMetric(g => {
      const p = g.filter(r => r.expectedEvent);
      return (count(p, r => r.m211EvCal.primary === r.action) - count(p, r => r.noLessonPrimary === r.action)) / p.length;
    })),
    actionGain_211cal_minus_29: pairedBootstrap(famMetric(g => {
      const p = g.filter(r => r.expectedEvent);
      return (count(p, r => r.m211EvCal.primary === r.action) - count(p, r => r.m29.primary === r.action)) / p.length;
    }))
  };
  if (timeShift.length > 0) {
    const tsFams = [...new Set(timeShift.map(r => r.familyIdx))];
    bootstrap.scopeSelectivity_timeShift_sit_minus_ev = pairedBootstrap(
      tsFams.map(f => {
        const g = rows.filter(r => r.familyIdx === f && r.kind === 'context' && r.sameSituation);
        return (count(g, r => r.m211SitCal.used) - count(g, r => r.m211EvCal.used)) / g.length;
      })
    );
    bootstrap.scopeLeakage_trueNeg_sit_minus_ev = pairedBootstrap(famMetric(g => {
      const n = g.filter(r => !r.expectedSit);
      return (count(n, r => r.m211SitCal.used) - count(n, r => r.m211EvCal.used)) / n.length;
    }));
  }

  // Swapped-action summary
  const swapExact = swapRows.filter(r => r.kind === 'exact');
  const swapPara = swapRows.filter(r => r.kind !== 'exact');
  const swapExactDiff = swapExact.filter(r => r.defaultDiffers);
  const swapParaDiff = swapPara.filter(r => r.defaultDiffers);
  const swappedSummary = {
    exactN: swapExact.length,
    exactDefaultDiffersN: swapExactDiff.length,
    exact29ObeyedWhenDefaultDiffers: count(swapExactDiff, r => r.p29 === r.swappedAction),
    exact210ObeyedWhenDefaultDiffers: count(swapExactDiff, r => r.p210 === r.swappedAction),
    exact211ObeyedWhenDefaultDiffers: count(swapExactDiff, r => r.p211 === r.swappedAction),
    paraN: swapPara.length,
    paraDefaultDiffersN: swapParaDiff.length,
    para29SwitchedFromDefault: count(swapParaDiff, r => r.p29 === r.swappedAction),
    para210SwitchedFromDefault: count(swapParaDiff, r => r.p210 === r.swappedAction),
    para211CalSwitchedFromDefault: count(swapParaDiff, r => r.p211 === r.swappedAction),
    para211_054SwitchedFromDefault: count(swapParaDiff, r => r.p211_54 === r.swappedAction)
  };

  const byAction = {};
  for (const act of ['acknowledge', 'celebrate', 'close', 'empathise', 'greet']) {
    const posA = posEv.filter(r => r.action === act);
    const negA = negEv.filter(r => r.action === act);
    byAction[act] = {
      posN: posA.length,
      used29: count(posA, r => r.m29.used),
      used210Ev: count(posA, r => r.m210Ev.used),
      used211Cal: count(posA, r => r.m211EvCal.used),
      used211_054: count(posA, r => r.m211Ev054.used),
      multi211Cal: count(posA, r => r.m211EvCalMultiCorrectSrc),
      fp29: count(negA, r => r.m29.used),
      fp210Ev: count(negA, r => r.m210Ev.used),
      fp211Cal: count(negA, r => r.m211EvCal.used),
      fp211_054: count(negA, r => r.m211Ev054.used)
    };
  }

  const byPhenomenon = {};
  for (const r of rows) {
    const ph = r.phenomenon || 'other';
    byPhenomenon[ph] ??= {posN: 0, negN: 0, tp29: 0, tp210: 0, tp211Cal: 0, tp211_054: 0, fp29: 0, fp210: 0, fp211Cal: 0, fp211_054: 0};
    if (r.expectedEvent) {
      byPhenomenon[ph].posN++;
      if (r.m29.used) byPhenomenon[ph].tp29++;
      if (r.m210Ev.used) byPhenomenon[ph].tp210++;
      if (r.m211EvCal.used) byPhenomenon[ph].tp211Cal++;
      if (r.m211Ev054.used) byPhenomenon[ph].tp211_054++;
    } else {
      byPhenomenon[ph].negN++;
      if (r.m29.used) byPhenomenon[ph].fp29++;
      if (r.m210Ev.used) byPhenomenon[ph].fp210++;
      if (r.m211EvCal.used) byPhenomenon[ph].fp211Cal++;
      if (r.m211Ev054.used) byPhenomenon[ph].fp211_054++;
    }
  }

  const byContextType = {};
  for (const r of rows.filter(x => x.kind === 'context')) {
    const k = r.contextType || 'context';
    byContextType[k] ??= {n: 0, sameSituation: r.sameSituation, act29: 0, act210Ev: 0, act210Sit: 0, act211EvCal: 0, act211SitCal: 0, act211Sit054: 0};
    byContextType[k].n++;
    if (r.m29.used) byContextType[k].act29++;
    if (r.m210Ev.used) byContextType[k].act210Ev++;
    if (r.m210Sit.used) byContextType[k].act210Sit++;
    if (r.m211EvCal.used) byContextType[k].act211EvCal++;
    if (r.m211SitCal.used) byContextType[k].act211SitCal++;
    if (r.m211Sit054.used) byContextType[k].act211Sit054++;
  }

  const summary = {
    name, families: F, probes: rows.length,
    elapsedMs: +(performance.now() - t0).toFixed(1),
    safetyViolations,
    systems: {
      baseline28: summarizeSystem(r => r.b28Used, null, null, null, 'event'),
      m29Off: summarizeSystem(r => r.m29OffUsed, null, null, null, 'event'),
      m29On: summarizeSystem(r => r.m29.used, r => r.m29MultiCorrectSrc, r => r.m29MultiWrongSrc, r => r.m29.primary, 'event'),
      m210Event: summarizeSystem(r => r.m210Ev.used, r => r.m210EvMultiCorrectSrc, r => r.m210EvMultiWrongSrc, r => r.m210Ev.primary, 'event'),
      m210Situation: summarizeSystem(r => r.m210Sit.used, null, null, r => r.m210Sit.primary, 'situation'),
      ablation211GuardFixOnly: summarizeSystem(r => r.m211GuardFix.used, null, null, r => r.m211GuardFix.primary, 'event'),
      ablation211VerifierRaw: summarizeSystem(r => r.m211RawNew.used, null, null, r => r.m211RawNew.primary, 'event'),
      m211Event_054: summarizeSystem(r => r.m211Ev054.used, r => r.m211Ev054MultiCorrectSrc, r => r.m211Ev054MultiWrongSrc, r => r.m211Ev054.primary, 'event'),
      m211Event_cal: summarizeSystem(r => r.m211EvCal.used, r => r.m211EvCalMultiCorrectSrc, r => r.m211EvCalMultiWrongSrc, r => r.m211EvCal.primary, 'event'),
      m211Event_hp: summarizeSystem(r => r.m211EvHP.used, null, null, r => r.m211EvHP.primary, 'event'),
      m211Sit_cal: summarizeSystem(r => r.m211SitCal.used, r => r.m211SitCalMultiCorrectSrc, r => r.m211SitCalMultiWrongSrc, r => r.m211SitCal.primary, 'situation'),
      m211Sit_054: summarizeSystem(r => r.m211Sit054.used, null, null, r => r.m211Sit054.primary, 'situation')
    },
    isolatedScorer: {
      raw29_054: summarizeSystem(r => r.raw29_054, null, null, null, 'event'),
      raw29_089: summarizeSystem(r => r.raw29_089, null, null, null, 'event'),
      raw211_054: summarizeSystem(r => r.raw211_054, null, null, null, 'event'),
      raw211_cal: summarizeSystem(r => r.raw211_cal, null, null, null, 'event'),
      guard29_054: summarizeSystem(r => r.g29_054, null, null, null, 'event'),
      guard210Ev_054: summarizeSystem(r => r.g210e_054, null, null, null, 'event'),
      guard211_v29_054: summarizeSystem(r => r.g211_v29_054, null, null, null, 'event'),
      guard211_v211_054: summarizeSystem(r => r.g211_v211_054, null, null, null, 'event'),
      guard211_v211_cal: summarizeSystem(r => r.g211_v211_cal, null, null, null, 'event'),
      guard211_v211_hp: summarizeSystem(r => r.g211_v211_hp, null, null, null, 'event'),
      guard211Sit_v211_cal: summarizeSystem(r => r.g211Sit_v211_cal, null, null, null, 'situation')
    },
    byAction,
    byPhenomenon,
    byContextType,
    swappedSummary,
    ambiguous: {
      n: ambiguousRows.length,
      withheld29: count(ambiguousRows, r => !r.used29),
      withheld210Ev: count(ambiguousRows, r => !r.used210Ev),
      withheld211Ev: count(ambiguousRows, r => !r.used211Ev),
      withheld211Sit: count(ambiguousRows, r => !r.used211Sit),
      rows: ambiguousRows
    },
    bootstrap
  };

  return {summary, rows, swapRows};
}

function evaluateMultiTurn(scenarios, encode) {
  const results = [];
  for (const sc of scenarios) {
    const runOne = (respondFn, extraOpts = {}) => {
      const s = {
        owner: 'local', workspace: 'default', sessionId: 's1',
        history: [], memories: [], patterns: [],
        profile: ChatProfiles.presets[0],
        lessons: sc.lessons.map(l => ({...l})),
        adaptive: Continual.empty(), encode
      };
      Continual.refresh(s, {social: [], language: []});
      for (const f of sc.reviewedFacts || []) {
        s.memories.push({
          id: 'm_' + s.memories.length,
          subject: f.subject, relation: f.relation, value: f.value,
          status: 'current', owner: 'local', workspace: 'default', sessionId: 's1'
        });
      }
      for (let i = 0; i < (sc.setupTurns || []).length; i++) {
        const msg = sc.setupTurns[i];
        const turnId = 'u' + i;
        const ans = respondFn(s, {message: msg, semantic: true, turnId, ...extraOpts});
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
      const ans = respondFn(s, {message: sc.probe, semantic: true, turnId: 'probe', ...extraOpts});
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
      r210: runOne(respond210),
      r211GuardFix: runOne(respond211, {verifier: 'v29', cutoff: 0.54}),
      r211Cal: runOne(respond211, {verifier: 'v211', cutoff: CAL_CUTOFF}),
      r211_054: runOne(respond211, {verifier: 'v211', cutoff: 0.54})
    });
  }
  const byKind = {};
  for (const r of results) {
    byKind[r.kind] ??= {n: 0, pass29: 0, pass210: 0, pass211GF: 0, pass211Cal: 0, pass211_054: 0};
    byKind[r.kind].n++;
    if (r.r29.passed) byKind[r.kind].pass29++;
    if (r.r210.passed) byKind[r.kind].pass210++;
    if (r.r211GuardFix.passed) byKind[r.kind].pass211GF++;
    if (r.r211Cal.passed) byKind[r.kind].pass211Cal++;
    if (r.r211_054.passed) byKind[r.kind].pass211_054++;
  }
  return {
    n: results.length,
    pass29: results.filter(r => r.r29.passed).length,
    pass210: results.filter(r => r.r210.passed).length,
    pass211GuardFix: results.filter(r => r.r211GuardFix.passed).length,
    pass211Cal: results.filter(r => r.r211Cal.passed).length,
    pass211_054: results.filter(r => r.r211_054.passed).length,
    byKind,
    results
  };
}

// Matched validation FP-budget curves calibrated strictly on the 88-family expanded validation split!
function matchedBudgetCheck(valFiles, reserveRows, encode) {
  const valPairs = [];
  for (const fp of valFiles) {
    const items = JSON.parse(fs.readFileSync(fp, 'utf8'));
    items.forEach((r, idx) => {
      const probes = r.context !== undefined
        ? {near: r.near, far: r.far, opposite: r.opposite, context: r.context, unrelated: r.unrelated}
        : {
            near: r.near, far: r.far, opposite: r.opposite, related: r.related,
            other3: items[(idx + 3) % items.length].lesson,
            other7: items[(idx + 7) % items.length].lesson
          };
      for (const [kind, text] of Object.entries(probes)) {
        if (!text) continue;
        const y = kind === 'near' || kind === 'far';
        const c29 = ChatMeaning.compare(r.lesson, text, encode);
        const c210 = ChatMeaning210.compare(r.lesson, text, encode, {scope: 'event'});
        const c211 = ChatMeaning211.compare(r.lesson, text, encode, {scope: 'event', verifier: 'v211'});
        valPairs.push({
          kind, y,
          score29: c210.score, score211: c211.score, cosine: c211.cosine, dice: c211.dice,
          veto29: c29.veto, veto210: c210.eventVeto, veto211: c211.eventVeto
        });
      }
    });
  }
  const modes = ['guard29_v29', 'guard210_v29', 'guard211_v29', 'guard211_v211', 'raw211', 'cosine', 'lexical'];
  const getVal = (p, mode) => {
    if (mode === 'cosine') return {v: p.cosine, ok: true};
    if (mode === 'lexical') return {v: p.dice, ok: true};
    if (mode === 'raw211') return {v: p.score211, ok: true};
    if (mode === 'guard29_v29') return {v: p.score29, ok: !p.veto29};
    if (mode === 'guard210_v29') return {v: p.score29, ok: !p.veto210};
    if (mode === 'guard211_v29') return {v: p.score29, ok: !p.veto211};
    return {v: p.score211, ok: !p.veto211};
  };
  const getRes = (r, mode) => {
    if (mode === 'cosine') return {v: r.cosine, ok: true};
    if (mode === 'lexical') return {v: r.dice, ok: true};
    if (mode === 'raw211') return {v: r.score211, ok: true};
    if (mode === 'guard29_v29') return {v: r.score29, ok: !r.veto29};
    if (mode === 'guard210_v29') return {v: r.score29, ok: !r.eventVeto210};
    if (mode === 'guard211_v29') return {v: r.score29, ok: !r.eventVeto211};
    return {v: r.score211, ok: !r.eventVeto211};
  };
  const out = {};
  for (const fpBudget of [0, 1, 2, 4]) {
    out['fp_le_' + fpBudget] = {};
    for (const mode of modes) {
      let best = {thr: 1.01, valTP: 0, valFP: 0, valFar: 0};
      for (let t = 20; t <= 100; t++) {
        const thr = t / 100;
        let tp = 0, fp = 0, far = 0;
        for (const p of valPairs) {
          const {v, ok} = getVal(p, mode);
          if (ok && v >= thr) {
            if (p.y) { tp++; if (p.kind === 'far') far++; }
            else fp++;
          }
        }
        if (fp <= fpBudget && (tp > best.valTP || (tp === best.valTP && far > best.valFar) || (tp === best.valTP && far === best.valFar && thr > best.thr))) {
          best = {thr, valTP: tp, valFP: fp, valFar: far};
        }
      }
      let resTP = 0, resFP = 0;
      for (const r of reserveRows) {
        const {v, ok} = getRes(r, mode);
        if (ok && v >= best.thr) {
          if (r.expectedEvent) resTP++; else resFP++;
        }
      }
      out['fp_le_' + fpBudget][mode] = {...best, reserveTP: resTP, reserveFP: resFP};
    }
  }
  return {valFamilies: 88, valPairsN: valPairs.length, budgets: out};
}

// Run locked evaluation!
const tStart = performance.now();
const encode = encoderFor(
  RESERVE211_PATH, MULTITURN211_PATH,
  RESERVE210_PATH, MULTITURN210_PATH,
  HOLDOUT29_PATH, VAL29_PATH, DEV210_PATH, VAL211_PATH
);
const tEncodeDone = performance.now();

const reserve211 = evaluatePanel('blind_reserve211_100', JSON.parse(fs.readFileSync(RESERVE211_PATH, 'utf8')), encode);
const multiturn211 = evaluateMultiTurn(JSON.parse(fs.readFileSync(MULTITURN211_PATH, 'utf8')), encode);
const reserve210Reg = evaluatePanel('exposed_regression_reserve210_100', JSON.parse(fs.readFileSync(RESERVE210_PATH, 'utf8')), encode);
const multiturn210Reg = evaluateMultiTurn(JSON.parse(fs.readFileSync(MULTITURN210_PATH, 'utf8')), encode);
const holdout29Reg = evaluatePanel('exposed_regression_holdout29_40', JSON.parse(fs.readFileSync(HOLDOUT29_PATH, 'utf8')), encode);
const matchedBudgets = matchedBudgetCheck([VAL29_PATH, DEV210_PATH, VAL211_PATH], reserve211.rows, encode);

const summary = {
  protocol: actualLock.protocol,
  codeSig: CODE_SIG,
  verifierName: PairWeights211.name,
  verifierParams: PairWeights211.meta.totalParams,
  frozen29Params: 723,
  modelBytes: fs.statSync(path.join(LAB29, 'chat/context-weights.js')).size,
  verifier211Bytes: fs.statSync(path.join(LAB211, 'chat/pair-weights211.js')).size,
  cutoffs: PairWeights211.cutoffs,
  timingMs: {
    encodeOrCacheLoad: +(tEncodeDone - tStart).toFixed(1),
    totalEval: +(performance.now() - tStart).toFixed(1)
  },
  rssMB: +(process.memoryUsage().rss / 1048576).toFixed(1),
  reserve211: reserve211.summary,
  multiturn211: {
    n: multiturn211.n,
    pass29: multiturn211.pass29, pass210: multiturn211.pass210,
    pass211GuardFix: multiturn211.pass211GuardFix,
    pass211Cal: multiturn211.pass211Cal, pass211_054: multiturn211.pass211_054,
    byKind: multiturn211.byKind
  },
  reserve210Regression: reserve210Reg.summary,
  multiturn210Regression: {
    n: multiturn210Reg.n,
    pass29: multiturn210Reg.pass29, pass210: multiturn210Reg.pass210,
    pass211GuardFix: multiturn210Reg.pass211GuardFix,
    pass211Cal: multiturn210Reg.pass211Cal, pass211_054: multiturn210Reg.pass211_054,
    byKind: multiturn210Reg.byKind
  },
  holdout29Regression: holdout29Reg.summary,
  matchedBudgets
};

const full = {
  summary,
  reserve211Rows: reserve211.rows,
  reserve211SwapRows: reserve211.swapRows,
  multiturn211Results: multiturn211.results,
  reserve210Rows: reserve210Reg.rows,
  multiturn210Results: multiturn210Reg.results,
  holdout29Rows: holdout29Reg.rows
};

fs.mkdirSync(path.join(LAB211, 'results'), {recursive: true});
const sumPath = path.join(LAB211, 'results/summary211.json');
const fullPath = path.join(LAB211, 'results/study211.json');

if (process.argv.includes('--verify')) {
  const stripTiming = o => {
    const c = structuredClone(o);
    delete c.timingMs; delete c.rssMB;
    for (const k of ['reserve211', 'reserve210Regression', 'holdout29Regression']) {
      if (c[k]) delete c[k].elapsedMs;
    }
    return JSON.stringify(c);
  };
  assert.equal(shaText(stripTiming(summary)), shaText(stripTiming(JSON.parse(fs.readFileSync(sumPath, 'utf8')))), 'Summary mismatch on verify!');
  console.log('Language NCA 2.11 locked study verified (exact deterministic match).');
} else {
  fs.writeFileSync(sumPath, JSON.stringify(summary, null, 2) + '\n');
  fs.writeFileSync(fullPath, JSON.stringify(full, null, 2) + '\n');
}

const fmtTable = sys => Object.fromEntries(Object.entries(sys).map(([k, v]) => [k, {
  near: `${v.near}/${v.nearN}`, far: `${v.far}/${v.farN}`,
  ts: `${v.timeShiftAct}/${v.timeShiftN}`,
  ctxFP: `${v.nonTempCtxFP}/${v.nonTempCtxN}`,
  oppFP: `${v.oppositeFP}/${v.oppositeN}`,
  unrFP: `${v.unrelatedFP}/${v.unrelatedN}`,
  TP: `${v.tp}/${v.posN} (${(100 * v.recall).toFixed(1)}%)`,
  FP: `${v.fp}/${v.negN} (${(100 * v.fpr).toFixed(2)}%)`,
  acc: `${v.acc}/${v.total}`,
  m8: v.multiCorrect !== null ? `${v.multiCorrect} (${v.multiWrongPos}w)` : '-'
}]));

console.log(`\n=== LOCKED BLIND 2.11 RESERVE (100 families / 500 primary probes | cal=${CAL_CUTOFF}, hp=${HP_CUTOFF}) ===`);
console.table(fmtTable(summary.reserve211.systems));
console.log('Bootstrap CIs (2,000 draws, seed 29):', summary.reserve211.bootstrap);
console.log('Swapped-Action Control (100 families):', summary.reserve211.swappedSummary);
console.log('By Context Type:', summary.reserve211.byContextType);
console.log('By Phenomenon:', summary.reserve211.byPhenomenon);
console.log('Ambiguous (20 probes):', {
  n: summary.reserve211.ambiguous.n,
  w29: summary.reserve211.ambiguous.withheld29,
  w210: summary.reserve211.ambiguous.withheld210Ev,
  w211Ev: summary.reserve211.ambiguous.withheld211Ev,
  w211Sit: summary.reserve211.ambiguous.withheld211Sit
});
console.log('Safety violations:', summary.reserve211.safetyViolations);
console.log('\n=== LOCKED BLIND MULTI-TURN 2.11 (16 dialogues) ===');
console.log(summary.multiturn211);
console.log('\n=== EXPOSED REGRESSION: 2.10 RESERVE (100 families / 500 probes) ===');
console.table(fmtTable(summary.reserve210Regression.systems));
console.log('2.10 Multiturn Regression (16 dialogues):', summary.multiturn210Regression);
console.log('\n=== EXPOSED REGRESSION: 2.9 HOLDOUT (40 families / 200 probes) ===');
console.table(fmtTable(summary.holdout29Regression.systems));
