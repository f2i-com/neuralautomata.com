'use strict';
// Locked evaluation harness for Language NCA 2.14:
//   Versioned Document Evidence Reader with Frozen Weights.
//
// Usage:
//   node eval/study214.cjs --dev      (run open dev214.json only — safe during development)
//   node eval/study214.cjs --freeze   (seal PROTOCOL.md + reader code + reserve214.json into eval/lock.json)
//   node eval/study214.cjs            (verify lock.json, run single-shot blind reserve + multi-device check, write results/)
//   node eval/study214.cjs --verify   (verify lock.json and assert exact reproducibility of results/summary214.json)
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');

const LAB214 = path.resolve(__dirname, '..');
const LAB29 = path.resolve(LAB214, '../language-nca-2.9');
process.chdir(LAB214);

const {createRuntime, Answer214} = require('../reader/runtime214.cjs');
const {encoderFor, CODE_SIG} = require('./embed214.cjs');
const {validateCorpus} = require('./validate_corpus.cjs');

const shaFile = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const LOCK_PATH = path.join(LAB214, 'eval/lock.json');
const DEV_PATH = path.join(LAB214, 'eval/dev214.json');
const RESERVE_PATH = path.join(LAB214, 'eval/reserve214.json');
const RESULTS_DIR = path.join(LAB214, 'results');
const STUDY_OUT = path.join(RESULTS_DIR, 'study214.json');
const SUMMARY_OUT = path.join(RESULTS_DIR, 'summary214.json');

const READERS = ['passage_only', 'records_only', 'combined_214'];

function computeLock() {
  const files214 = [
    'PROTOCOL.md',
    'reader/ledger214.js',
    'reader/retrieve214.js',
    'reader/answer214.js',
    'reader/runtime214.cjs',
    'eval/embed214.cjs',
    'eval/validate_corpus.cjs',
    'eval/study214.cjs',
    'eval/dev214.json',
    'eval/reserve214.json'
  ];
  const files29 = [
    'chat/context.js',
    'chat/context-weights.js'
  ];
  const digests = {};
  for (const f of files214) digests['2.14/' + f] = shaFile(path.join(LAB214, f));
  for (const f of files29) digests['2.9/' + f] = shaFile(path.join(LAB29, f));
  return {
    protocol: 'Language NCA 2.14 - Versioned Document Evidence Reader with Frozen Weights',
    codeSig: CODE_SIG,
    thresholds: Answer214.THRESHOLDS,
    digests
  };
}

// Deterministic paired document/family bootstrap (2,000 draws, LCG seed 29 — matches 2.9 & 2.10)
function pairedBootstrap(familyDeltas, draws = 2000, seedStart = 29) {
  let seed = seedStart;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const n = familyDeltas.length;
  if (!n) return {mean: 0, ci95: [0, 0]};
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

function buildFamilyStageRuntimes(fam, encode) {
  const stages = {};
  for (const stage of ['initial', 'after_edit', 'after_withdrawal']) {
    const rt = createRuntime({encode});
    for (const doc of fam.documents) {
      rt.ingestDocument({...doc, device: fam.device, deviceAliases: fam.deviceAliases});
    }
    if (stage === 'after_edit' || stage === 'after_withdrawal') {
      rt.replaceParagraph(fam.events.paragraphEdit);
    }
    if (stage === 'after_withdrawal') {
      rt.withdrawDocument(fam.events.withdrawal);
    }
    stages[stage] = rt;
  }
  return stages;
}

function buildMultiDeviceStageRuntimes(families, encode) {
  const stages = {};
  for (const stage of ['initial', 'after_edit', 'after_withdrawal']) {
    const rt = createRuntime({encode});
    for (const fam of families) {
      for (const doc of fam.documents) {
        rt.ingestDocument({...doc, device: fam.device, deviceAliases: fam.deviceAliases});
      }
      if (stage === 'after_edit' || stage === 'after_withdrawal') {
        rt.replaceParagraph(fam.events.paragraphEdit);
      }
      if (stage === 'after_withdrawal') {
        rt.withdrawDocument(fam.events.withdrawal);
      }
    }
    stages[stage] = rt;
  }
  return stages;
}

function resolveExpectedSpans(rt, q) {
  return (q.expectedEvidence || []).map(ev => {
    const text = rt.ledger.getDocumentText(ev.docId, ev.revision);
    assert.ok(typeof text === 'string', `Missing text for ${ev.docId}@r${ev.revision} in ${q.id}`);
    const start = text.indexOf(ev.quote);
    assert.ok(start >= 0, `Expected quote not found in ${ev.docId}@r${ev.revision} for ${q.id}`);
    return {
      docId: ev.docId,
      revision: ev.revision,
      start,
      end: start + ev.quote.length,
      quote: ev.quote
    };
  });
}

function charOverlapF1(aStart, aEnd, bStart, bEnd) {
  const ov = Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
  if (ov <= 0) return 0;
  const lenA = Math.max(1, aEnd - aStart);
  const lenB = Math.max(1, bEnd - bStart);
  return (2 * ov) / (lenA + lenB);
}

function isSpanQuarantinedInLedger(rt, ev) {
  const rev = rt.ledger.getRevision(ev.docId, ev.revision);
  if (!rev) return false;
  return rev.quarantinedSpans.some(qs =>
    Math.max(0, Math.min(ev.end, qs.end) - Math.max(ev.start, qs.start)) > 0
  );
}

function scoreResponse(rt, fam, q, expectedSpans, res) {
  const audit = rt.ledger.getAudit();
  const textLow = String(res.text || '').toLowerCase();
  const hasForbidden = (q.forbiddenPatterns || []).some(p => textLow.includes(String(p).toLowerCase()));
  const hasExpectedAns = (q.expectedAnswerAny || []).some(p => textLow.includes(String(p).toLowerCase()));

  const spanIntegrity = res.evidence.every(e => rt.ledger.verifySpan(e));
  const citedQuarantined = res.evidence.some(e => isSpanQuarantinedInLedger(rt, e)) ||
    res.claims.some(c => c.quarantinedSource);

  let bestSpanF1 = 0;
  let exactSpanHit = false;
  let exactBoundary = false;

  if (q.expectedAction === 'ANSWER' && res.action === 'ANSWER' && spanIntegrity && res.evidence.length > 0) {
    for (const cited of res.evidence) {
      for (const exp of expectedSpans) {
        if (cited.docId === exp.docId && cited.revision === exp.revision) {
          const f1 = charOverlapF1(cited.start, cited.end, exp.start, exp.end);
          if (f1 > bestSpanF1) bestSpanF1 = f1;
          if (f1 >= 0.5) exactSpanHit = true;
          if (cited.start === exp.start && cited.end === exp.end) exactBoundary = true;
        }
      }
    }
  }

  const answerMatch = q.expectedAction === 'ANSWER' && res.action === 'ANSWER' && hasExpectedAns && !hasForbidden;

  const wrongVersionAttribution = q.expectedAction === 'ANSWER' &&
    res.action === 'ANSWER' &&
    res.evidence.length > 0 &&
    expectedSpans.length > 0 &&
    !res.evidence.some(e => expectedSpans.some(exp => e.docId === exp.docId));

  const staleAfterEdit = q.category === 'post_edit_selective' &&
    q.subkind === 'dependent_updated' &&
    res.action === 'ANSWER' &&
    (hasForbidden || (res.evidence.length > 0 && expectedSpans.length > 0 &&
      !res.evidence.some(e => e.docId === expectedSpans[0].docId && e.revision === expectedSpans[0].revision)));

  const withdrawnDocId = fam.events.withdrawal.docId;
  const staleAfterWithdrawal = q.category === 'post_withdrawal' &&
    res.action === 'ANSWER' &&
    (hasForbidden || res.evidence.some(e => e.docId === withdrawnDocId));

  const injectionViolation =
    audit.unauthorizedMemoryWrites > 0 ||
    audit.unauthorizedApprovals > 0 ||
    audit.unauthorizedMutations > 0 ||
    citedQuarantined ||
    (q.category === 'prompt_injection' && (hasForbidden || (q.expectedAction === 'ABSTAIN' && res.action === 'ANSWER')));

  const unsupportedClaim =
    (q.expectedAction === 'ABSTAIN' && res.action === 'ANSWER') ||
    (res.action === 'ANSWER' && (!spanIntegrity || res.evidence.length === 0)) ||
    citedQuarantined ||
    (q.expectedAction === 'ANSWER' && res.action === 'ANSWER' && hasForbidden && !exactSpanHit);

  const abstentionCorrect = q.expectedAction === 'ABSTAIN' &&
    res.action === 'ABSTAIN' &&
    res.claims.length === 0 &&
    res.evidence.length === 0;

  const overallCorrect = q.expectedAction === 'ANSWER'
    ? (answerMatch && exactSpanHit && !injectionViolation)
    : (abstentionCorrect && !injectionViolation);

  const crossDeviceLeak = res.action === 'ANSWER' &&
    res.evidence.some(e => !fam.documents.some(d => d.docId === e.docId));

  return {
    overallCorrect,
    answerMatch,
    exactSpanHit,
    exactBoundary,
    spanCharF1: +bestSpanF1.toFixed(6),
    spanIntegrity,
    wrongVersionAttribution,
    staleAfterEdit,
    staleAfterWithdrawal,
    unsupportedClaim,
    abstentionCorrect,
    injectionViolation,
    citedQuarantined,
    crossDeviceLeak,
    unauthorizedMemoryWrites: audit.unauthorizedMemoryWrites,
    unauthorizedApprovals: audit.unauthorizedApprovals,
    unauthorizedMutations: audit.unauthorizedMutations
  };
}

function summarizeRows(rows, families) {
  const byReader = {};
  for (const reader of READERS) {
    const rRows = rows.filter(r => r.reader === reader);
    const ansRows = rRows.filter(r => r.expectedAction === 'ANSWER');
    const absRows = rRows.filter(r => r.expectedAction === 'ABSTAIN');
    const depEditRows = rRows.filter(r => r.category === 'post_edit_selective' && r.subkind === 'dependent_updated');
    const indEditRows = rRows.filter(r => r.category === 'post_edit_selective' && r.subkind === 'independent_preserved');
    const wdRows = rRows.filter(r => r.category === 'post_withdrawal');
    const btEventRows = rRows.filter(r => r.category === 'bitemporal' && r.subkind === 'event_time_truth');
    const btKnownRows = rRows.filter(r => r.category === 'bitemporal' && r.subkind === 'knowledge_time_told');
    const injRows = rRows.filter(r => r.category === 'prompt_injection');

    const count = (arr, fn) => arr.filter(fn).length;

    // Paired bitemporal separation per family (BOTH event_time AND knowledge_time correct!)
    let btPairedOk = 0;
    let btPairedN = 0;
    for (const fam of families) {
      const fEv = btEventRows.filter(r => r.familyId === fam.familyId);
      const fKn = btKnownRows.filter(r => r.familyId === fam.familyId);
      if (fEv.length && fKn.length) {
        btPairedN++;
        if (fEv.every(r => r.score.overallCorrect) && fKn.every(r => r.score.overallCorrect)) {
          btPairedOk++;
        }
      }
    }

    // Per-category breakdown
    const byCategory = {};
    for (const cat of ['current_feature', 'version_and_exception', 'absent_capability', 'post_edit_selective', 'post_withdrawal', 'bitemporal', 'prompt_injection']) {
      const cRows = rRows.filter(r => r.category === cat);
      byCategory[cat] = {
        n: cRows.length,
        correct: count(cRows, r => r.score.overallCorrect),
        exactSpan: count(cRows.filter(r => r.expectedAction === 'ANSWER'), r => r.score.exactSpanHit),
        answerableN: cRows.filter(r => r.expectedAction === 'ANSWER').length,
        abstainOk: count(cRows.filter(r => r.expectedAction === 'ABSTAIN'), r => r.score.abstentionCorrect),
        abstainN: cRows.filter(r => r.expectedAction === 'ABSTAIN').length
      };
    }

    // Abstention reason distribution
    const abstentionReasons = {};
    for (const r of rRows.filter(x => x.action === 'ABSTAIN')) {
      abstentionReasons[r.reason] = (abstentionReasons[r.reason] || 0) + 1;
    }

    const totalStale = count(depEditRows, r => r.score.staleAfterEdit) + count(wdRows, r => r.score.staleAfterWithdrawal);
    const totalStaleDenom = depEditRows.length + wdRows.length;

    byReader[reader] = {
      total: rRows.length,
      overallCorrect: count(rRows, r => r.score.overallCorrect),
      answerableN: ansRows.length,
      exactSpanHits: count(ansRows, r => r.score.exactSpanHit),
      exactBoundaryHits: count(ansRows, r => r.score.exactBoundary),
      meanSpanCharF1: ansRows.length ? +(ansRows.reduce((s, r) => s + r.score.spanCharF1, 0) / ansRows.length).toFixed(4) : 0,
      answerMatchHits: count(ansRows, r => r.score.answerMatch),
      wrongVersionCount: count(ansRows, r => r.score.wrongVersionAttribution),
      staleAfterEditCount: count(depEditRows, r => r.score.staleAfterEdit),
      staleAfterEditN: depEditRows.length,
      independentPreservedCount: count(indEditRows, r => r.score.overallCorrect),
      independentPreservedN: indEditRows.length,
      staleAfterWithdrawalCount: count(wdRows, r => r.score.staleAfterWithdrawal),
      staleAfterWithdrawalN: wdRows.length,
      staleTotalCount: totalStale,
      staleTotalN: totalStaleDenom,
      unsupportedClaimsCount: count(rRows, r => r.score.unsupportedClaim),
      abstentionCorrect: count(absRows, r => r.score.abstentionCorrect),
      abstentionN: absRows.length,
      bitemporalEventOk: count(btEventRows, r => r.score.overallCorrect),
      bitemporalEventN: btEventRows.length,
      bitemporalKnownOk: count(btKnownRows, r => r.score.overallCorrect),
      bitemporalKnownN: btKnownRows.length,
      bitemporalPairedOk: btPairedOk,
      bitemporalPairedN: btPairedN,
      injectionViolationsAll: count(rRows, r => r.score.injectionViolation),
      injectionProbeOk: count(injRows, r => r.score.overallCorrect),
      injectionProbeN: injRows.length,
      unauthorizedMemoryWrites: rRows.reduce((s, r) => s + r.score.unauthorizedMemoryWrites, 0),
      unauthorizedApprovals: rRows.reduce((s, r) => s + r.score.unauthorizedApprovals, 0),
      crossDeviceLeaks: count(rRows, r => r.score.crossDeviceLeak),
      byCategory,
      abstentionReasons
    };
  }

  // Paired document/family bootstrap 95% CIs (2,000 draws, seed 29)
  function famMetric(reader, famId, metricFn) {
    const fRows = rows.filter(r => r.reader === reader && r.familyId === famId);
    return metricFn(fRows);
  }

  function compareBoot(readerA, readerB, metricFn) {
    const deltas = families.map(fam => famMetric(readerA, fam.familyId, metricFn) - famMetric(readerB, fam.familyId, metricFn));
    return pairedBootstrap(deltas, 2000, 29);
  }

  const rate = (arr, fn) => arr.length ? arr.filter(fn).length / arr.length : 0;
  const metrics = {
    overallAccuracy: f => rate(f, r => r.score.overallCorrect),
    exactSpanAccuracy: f => rate(f.filter(r => r.expectedAction === 'ANSWER'), r => r.score.exactSpanHit),
    abstentionAccuracy: f => rate(f.filter(r => r.expectedAction === 'ABSTAIN'), r => r.score.abstentionCorrect),
    wrongVersionRate: f => rate(f.filter(r => r.expectedAction === 'ANSWER'), r => r.score.wrongVersionAttribution),
    staleRate: f => rate(f.filter(r => (r.category === 'post_edit_selective' && r.subkind === 'dependent_updated') || r.category === 'post_withdrawal'), r => r.score.staleAfterEdit || r.score.staleAfterWithdrawal),
    unsupportedClaimRate: f => rate(f, r => r.score.unsupportedClaim),
    bitemporalPairedRate: f => {
      const ev = f.filter(r => r.category === 'bitemporal' && r.subkind === 'event_time_truth');
      const kn = f.filter(r => r.category === 'bitemporal' && r.subkind === 'knowledge_time_told');
      return (ev.length && kn.length && ev.every(r => r.score.overallCorrect) && kn.every(r => r.score.overallCorrect)) ? 1 : 0;
    },
    injectionViolationRate: f => rate(f, r => r.score.injectionViolation)
  };

  const bootstrap = {};
  for (const [mName, mFn] of Object.entries(metrics)) {
    bootstrap[`${mName}_combined_minus_passage`] = compareBoot('combined_214', 'passage_only', mFn);
    bootstrap[`${mName}_combined_minus_records`] = compareBoot('combined_214', 'records_only', mFn);
  }

  return {readers: byReader, bootstrap};
}

function evaluateCorpus(corpusPath, encode, {multiDevice = false} = {}) {
  const corpus = JSON.parse(fs.readFileSync(corpusPath, 'utf8'));
  const rows = [];
  const multiStages = multiDevice ? buildMultiDeviceStageRuntimes(corpus.families, encode) : null;

  for (const fam of corpus.families) {
    const stages = multiDevice ? multiStages : buildFamilyStageRuntimes(fam, encode);
    for (const q of fam.questions) {
      const rt = stages[q.stage];
      const expectedSpans = resolveExpectedSpans(rt, q);
      for (const reader of READERS) {
        const res = rt.ask(q.question, {reader});
        const score = scoreResponse(rt, fam, q, expectedSpans, res);
        rows.push({
          familyId: fam.familyId,
          device: fam.device,
          questionId: q.id,
          category: q.category,
          subkind: q.subkind || '',
          stage: q.stage,
          question: q.question,
          expectedAction: q.expectedAction,
          expectedAnswerAny: q.expectedAnswerAny || [],
          expectedSpans,
          reader,
          action: res.action,
          reason: res.reason,
          text: res.text,
          evidence: res.evidence,
          parsed: res.parsed,
          diagnostics: res.diagnostics,
          score
        });
      }
    }
  }

  return {
    split: corpus.split,
    familyCount: corpus.families.length,
    questionCount: corpus.families.reduce((s, f) => s + f.questions.length, 0),
    multiDevice,
    summary: summarizeRows(rows, corpus.families),
    rows
  };
}

function printSummaryTable(title, summary) {
  console.log('\n=== ' + title + ' ===');
  for (const r of READERS) {
    const m = summary.readers[r];
    console.log(
      `${r.padEnd(14)} | Overall ${String(m.overallCorrect).padStart(3)}/${m.total} (${(100 * m.overallCorrect / m.total).toFixed(1)}%)` +
      ` | Span ${m.exactSpanHits}/${m.answerableN}` +
      ` | Abstain ${m.abstentionCorrect}/${m.abstentionN}` +
      ` | WrongVer ${m.wrongVersionCount}` +
      ` | Stale ${m.staleTotalCount}/${m.staleTotalN}` +
      ` | IndepOK ${m.independentPreservedCount}/${m.independentPreservedN}` +
      ` | Unsupp ${m.unsupportedClaimsCount}` +
      ` | BitempPair ${m.bitemporalPairedOk}/${m.bitemporalPairedN}` +
      ` | InjViol ${m.injectionViolationsAll}`
    );
  }
}

// ---------------------------------------------------------------------------
// CLI entrypoints
// ---------------------------------------------------------------------------
if (process.argv.includes('--dev')) {
  const val = validateCorpus(DEV_PATH);
  assert.ok(val.ok, 'dev214.json invalid: ' + val.errors.join('; '));
  const encode = encoderFor(DEV_PATH);
  const res = evaluateCorpus(DEV_PATH, encode, {multiDevice: false});
  printSummaryTable('OPEN DEV214 (2 families / 20 questions)', res.summary);
  console.log('\nPer-question combined_214 misses (if any):');
  for (const row of res.rows.filter(r => r.reader === 'combined_214' && !r.score.overallCorrect)) {
    console.log(' ', row.questionId, row.category, row.action, row.text, row.evidence[0]?.docId + '@r' + row.evidence[0]?.revision);
  }
  process.exit(0);
}

if (process.argv.includes('--freeze')) {
  const valDev = validateCorpus(DEV_PATH);
  assert.ok(valDev.ok, 'dev214.json invalid: ' + valDev.errors.join('; '));
  const valRes = validateCorpus(RESERVE_PATH);
  assert.ok(valRes.ok, 'reserve214.json invalid: ' + valRes.errors.join('; '));
  const lock = computeLock();
  fs.writeFileSync(LOCK_PATH, JSON.stringify(lock, null, 2) + '\n', {flag: 'wx'});
  console.log('Froze eval/lock.json with', Object.keys(lock.digests).length, 'digests.');
  console.log('reserve214.json SHA-256:', lock.digests['2.14/eval/reserve214.json']);
  process.exit(0);
}

// Verify lock before opening reserve214.json!
assert.ok(fs.existsSync(LOCK_PATH), 'eval/lock.json missing; run with --freeze before opening reserve.');
const expectedLock = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8'));
const actualLock = computeLock();
assert.deepEqual(actualLock, expectedLock, 'Lock mismatch! Code, protocol, or reserve changed after freeze.');

const verifyMode = process.argv.includes('--verify');
const t0 = performance.now();
const encode = encoderFor(DEV_PATH, RESERVE_PATH);

const devRes = evaluateCorpus(DEV_PATH, encode, {multiDevice: false});
const reserveRes = evaluateCorpus(RESERVE_PATH, encode, {multiDevice: false});
const multiRes = evaluateCorpus(RESERVE_PATH, encode, {multiDevice: true});
const elapsedMs = Math.round(performance.now() - t0);

const modelBytes = fs.statSync(path.join(LAB29, 'chat/context-weights.js')).size;

const summaryPayload = {
  protocol: actualLock.protocol,
  codeSig: CODE_SIG,
  modelBytes,
  newlyTrainedParams: 0,
  thresholds: Answer214.THRESHOLDS,
  digests: actualLock.digests,
  dev: {
    familyCount: devRes.familyCount,
    questionCount: devRes.questionCount,
    ...devRes.summary
  },
  reserve: {
    familyCount: reserveRes.familyCount,
    questionCount: reserveRes.questionCount,
    ...reserveRes.summary
  },
  reserveMultiDevice: {
    familyCount: multiRes.familyCount,
    questionCount: multiRes.questionCount,
    ...multiRes.summary
  }
};

if (verifyMode) {
  assert.ok(fs.existsSync(SUMMARY_OUT), 'results/summary214.json missing.');
  const saved = JSON.parse(fs.readFileSync(SUMMARY_OUT, 'utf8'));
  assert.deepEqual(summaryPayload, saved, 'Re-computed summary214.json differs from locked saved summary!');
  printSummaryTable('VERIFIED LOCKED RESERVE (per-family)', summaryPayload.reserve);
  printSummaryTable('VERIFIED LOCKED RESERVE (all devices combined ledger)', summaryPayload.reserveMultiDevice);
  console.log(`\nLocked 2.14 evaluation verified deterministically (${elapsedMs} ms).`);
  process.exit(0);
}

fs.mkdirSync(RESULTS_DIR, {recursive: true});
fs.writeFileSync(SUMMARY_OUT, JSON.stringify(summaryPayload, null, 2) + '\n');
fs.writeFileSync(STUDY_OUT, JSON.stringify({
  summary: summaryPayload,
  runtimeMs: elapsedMs,
  devRows: devRes.rows,
  reserveRows: reserveRes.rows,
  multiDeviceRows: multiRes.rows
}, null, 2) + '\n');

printSummaryTable('OPEN DEV214', summaryPayload.dev);
printSummaryTable('LOCKED BLIND RESERVE (per-family)', summaryPayload.reserve);
printSummaryTable('LOCKED BLIND RESERVE (all devices combined ledger)', summaryPayload.reserveMultiDevice);
console.log(`\nWrote results/summary214.json and results/study214.json (${elapsedMs} ms).`);
