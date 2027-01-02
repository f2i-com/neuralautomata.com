'use strict';
// Language NCA 2.13: Locked Offline Evaluation Harness.
// Usage:
//   node eval/study213.cjs --lock     (seals eval/lock.json BEFORE opening blind datasets)
//   node eval/study213.cjs            (verifies eval/lock.json, runs full locked benchmark, writes results/)
//   node eval/study213.cjs --verify   (verifies eval/lock.json, reruns, asserts exact match with results/summary213.json)
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const os = require('node:os');

const LAB213 = path.resolve(__dirname, '..');
const LAB29 = path.resolve(LAB213, '../language-nca-2.9');
const LAB210 = path.resolve(LAB213, '../language-nca-2.10');
const LOCK_PATH = path.join(LAB213, 'eval/lock.json');
const RESULTS_DIR = path.join(LAB213, 'results');

const {start213, respond213, Index213, ChatMeaning213} = require(path.join(LAB213, 'chat/runtime213.cjs'));
const embed = require(path.join(LAB213, 'eval/embed213.cjs'));

const CHECKPOINTS = [1, 8, 12, 13, 50, 300, 1000];
const CLIFF_CHECKPOINTS = [1, 8, 12, 13];
const STRATEGIES = ['raw_ridge', 'exact_recovery', 'recent_12', 'full_scan', 'shortlist_213'];
const ORDER_SEEDS = [
  {name: 'order_a', targetSeed: 213101, distSeed: 213111},
  {name: 'order_b', targetSeed: 213202, distSeed: 213222},
  {name: 'order_c', targetSeed: 213303, distSeed: 213333}
];

const shaFile = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const shaText = s => crypto.createHash('sha256').update(String(s)).digest('hex');

const LOCK_FILES = [
  ['2.13/PROTOCOL.md', path.join(LAB213, 'PROTOCOL.md')],
  ['2.13/chat/index213.js', path.join(LAB213, 'chat/index213.js')],
  ['2.13/chat/meaning213.js', path.join(LAB213, 'chat/meaning213.js')],
  ['2.13/chat/worker213.js', path.join(LAB213, 'chat/worker213.js')],
  ['2.13/chat/runtime213.cjs', path.join(LAB213, 'chat/runtime213.cjs')],
  ['2.13/eval/embed213.cjs', path.join(LAB213, 'eval/embed213.cjs')],
  ['2.13/eval/study213.cjs', path.join(LAB213, 'eval/study213.cjs')],
  ['2.13/eval/distractors.json', path.join(LAB213, 'eval/distractors.json')],
  ['2.13/eval/dev_retention.json', path.join(LAB213, 'eval/dev_retention.json')],
  ['2.13/eval/dev_feedback.json', path.join(LAB213, 'eval/dev_feedback.json')],
  ['2.13/eval/blind_retention.json', path.join(LAB213, 'eval/blind_retention.json')],
  ['2.13/eval/blind_feedback.json', path.join(LAB213, 'eval/blind_feedback.json')],
  ['2.10/chat/pair210.js', path.join(LAB210, 'chat/pair210.js')],
  ['2.10/chat/controller210.js', path.join(LAB210, 'chat/controller210.js')],
  ['2.9/chat/continual.js', path.join(LAB29, 'chat/continual.js')],
  ['2.9/chat/context.js', path.join(LAB29, 'chat/context.js')],
  ['2.9/chat/context-weights.js', path.join(LAB29, 'chat/context-weights.js')],
  ['2.9/chat/pair.js', path.join(LAB29, 'chat/pair.js')],
  ['2.9/chat/pair-weights.js', path.join(LAB29, 'chat/pair-weights.js')],
  ['2.9/chat/meaning.js', path.join(LAB29, 'chat/meaning.js')],
  ['2.9/eval/transfer.json', path.join(LAB29, 'eval/transfer.json')]
];

function computeLock() {
  const digests = {};
  for (const [label, full] of LOCK_FILES) digests[label] = shaFile(full);
  return {
    protocol: 'Language NCA 2.13 - Scalable Continual Retention & Indexed Shortlist Retrieval (1 -> 1,000)',
    codeSig: embed.CODE_SIG,
    params: {
      cutoff: ChatMeaning213.defaultCutoff,
      margin: ChatMeaning213.margin,
      minCosine: ChatMeaning213.defaultMinCosine,
      cosGapBypass: ChatMeaning213.defaultCosGapBypass,
      k: Index213.DEFAULT_K,
      lexSlots: Index213.DEFAULT_LEX_SLOTS
    },
    digests
  };
}

function verifyLock() {
  assert.ok(fs.existsSync(LOCK_PATH), 'Missing eval/lock.json — run --lock before opening blind datasets.');
  const saved = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8'));
  const current = computeLock();
  assert.deepEqual(current, saved, 'eval/lock.json digest mismatch! Locked code, protocol, or dataset changed.');
  return saved;
}

// Deterministic PRNG (Mulberry32)
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, seed) {
  const next = rng(seed);
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Deterministic paired family bootstrap (2,000 draws, LCG seed 213)
function bootstrapRateCI(familyUnits, numFn, denFn, draws = 2000, seed = 213) {
  const n = familyUnits.length;
  let totalNum = 0, totalDen = 0;
  for (const u of familyUnits) { totalNum += numFn(u); totalDen += denFn(u); }
  const point = totalDen > 0 ? totalNum / totalDen : 0;
  if (!n || !totalDen) return {num: totalNum, den: totalDen, rate: 0, ciLow: 0, ciHigh: 0};
  let s = seed >>> 0;
  const randInt = max => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s % max; };
  const samples = new Float64Array(draws);
  for (let d = 0; d < draws; d++) {
    let sn = 0, sd = 0;
    for (let i = 0; i < n; i++) {
      const u = familyUnits[randInt(n)];
      sn += numFn(u);
      sd += denFn(u);
    }
    samples[d] = sd > 0 ? sn / sd : 0;
  }
  samples.sort();
  return {
    num: totalNum,
    den: totalDen,
    rate: +(point * 100).toFixed(2),
    ciLow: +(samples[Math.floor(draws * 0.025)] * 100).toFixed(2),
    ciHigh: +(samples[Math.floor(draws * 0.975)] * 100).toFixed(2)
  };
}

function bootstrapDiffCI(familyUnits, numA, denA, numB, denB, draws = 2000, seed = 213) {
  const n = familyUnits.length;
  let aN = 0, aD = 0, bN = 0, bD = 0;
  for (const u of familyUnits) { aN += numA(u); aD += denA(u); bN += numB(u); bD += denB(u); }
  const diff = (aD > 0 ? aN / aD : 0) - (bD > 0 ? bN / bD : 0);
  if (!n) return {diffPp: 0, ciLow: 0, ciHigh: 0};
  let s = seed >>> 0;
  const randInt = max => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s % max; };
  const samples = new Float64Array(draws);
  for (let d = 0; d < draws; d++) {
    let saN = 0, saD = 0, sbN = 0, sbD = 0;
    for (let i = 0; i < n; i++) {
      const u = familyUnits[randInt(n)];
      saN += numA(u); saD += denA(u);
      sbN += numB(u); sbD += denB(u);
    }
    samples[d] = (saD > 0 ? saN / saD : 0) - (sbD > 0 ? sbN / sbD : 0);
  }
  samples.sort();
  return {
    diffPp: +(diff * 100).toFixed(2),
    ciLow: +(samples[Math.floor(draws * 0.025)] * 100).toFixed(2),
    ciHigh: +(samples[Math.floor(draws * 0.975)] * 100).toFixed(2)
  };
}

function summarizeLatency(timesMs) {
  if (!timesMs.length) return {count: 0, medianMs: 0, p95Ms: 0, meanMs: 0};
  const sorted = timesMs.slice().sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    count: sorted.length,
    medianMs: +sorted[Math.floor(sorted.length * 0.5)].toFixed(3),
    p95Ms: +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))].toFixed(3),
    meanMs: +(sum / sorted.length).toFixed(3)
  };
}

function fullScanCacheBytes(lessons, enc) {
  let bytes = 0;
  for (const l of lessons) {
    const e = enc(l.phrase);
    if (e) bytes += (1 + e.words.length) * 384 * 4;
    for (const m of l.meanings || []) {
      const em = enc(m.text);
      if (em) bytes += (1 + em.words.length) * 384 * 4;
    }
  }
  return bytes;
}

const RIDGE_MATRIX_BYTES = (Continual.D * Continual.D + Continual.D * Continual.labels.length) * 8; // 2,117,632 bytes

// Helper to create an incremental ridge state matching Continual.refresh bit-for-bit
function makeStreamState(encode) {
  const adaptive = Continual.empty();
  adaptive.social = Continual.make(Continual.labels.length);
  const lessons = [];
  const ridgeSamples = [];
  const index = new Index213({k: Index213.DEFAULT_K});
  return {
    adaptive, lessons, ridgeSamples, index,
    pushLesson(lesson) {
      lessons.push(lesson);
      const x = Continual.encode(lesson.phrase);
      const y = Continual.labels.indexOf(lesson.primary);
      Continual.update(adaptive.social, x, y);
      adaptive.stats.active = lessons.length;
      adaptive.stats.updates++;
      ridgeSamples.push({id: lesson.id, phrase: lesson.phrase, x, y});
      index.upsertLesson(lesson, encode);
    },
    chatState() {
      return {
        history: [], memories: [], patterns: [],
        profile: ChatProfiles.presets[0],
        lessons, activeLessons: lessons, adaptive, ridgeSamples, index, encode
      };
    }
  };
}

function evalProbe(state, targetId, expectedAction, msg, strategy, extraOpts = {}) {
  const t0 = performance.now();
  const ans = respond213(state, {message: msg, strategy, ...extraOpts});
  const ms = performance.now() - t0;
  const a = ans.plan.adapter || {};
  const used = !!a.used;
  const rightSource = used && a.sourceId === targetId && ans.primary === expectedAction;
  const wrongSource = used && a.sourceId !== targetId;
  const candIds = a.meaning?.candidateIds || [];
  const inCand = candIds.includes(targetId);
  const rawArgmaxOk = a.raw === expectedAction;
  const rescued = !!a.recovered;
  return {
    ms, used, rightSource, wrongSource, inCand, rawArgmaxOk, rescued,
    sourceId: a.sourceId || null,
    primary: ans.primary,
    score: +(a.score || 0).toFixed(4),
    rankScore: +(a.rankScore || 0).toFixed(4),
    veto: a.veto || null,
    reason: a.reason || null,
    checked: a.meaning?.checked || 0
  };
}

// =====================================================================
// STUDY 1A: Main 1 -> 1,000 Continual Retention Benchmark (3 orders x 7 checkpoints)
// =====================================================================
function runStudy1A(blindRet, distractors, enc) {
  console.log('\n[Study 1A] Main 1 -> 1,000 Continual Retention Benchmark (3 orders x 7 checkpoints)...');
  const allStrategies = [...STRATEGIES, 'full_scan_uncalibrated'];

  // Accumulators per checkpoint -> strategy
  const byCp = {};
  const timingByCp = {};
  const memoryByCp = {};
  for (const cp of CHECKPOINTS) {
    byCp[cp] = {};
    timingByCp[cp] = {};
    for (const st of allStrategies) {
      byCp[cp][st] = {
        targets: 0,
        exactRawArgmax: 0, exactRescued: 0, exactCorrect: 0, exactCand: 0,
        nearCand: 0, farCand: 0,
        nearCorrect: 0, farCorrect: 0,
        paraWrongSource: 0,
        paraCondPresent: 0, paraCondCorrect: 0,
        foilFP: 0, unrelatedFP: 0,
        // Forgetting tracking relative to best prior success on each (order, family, kind)
        priorExactBest: 0, exactLost: 0,
        priorParaBest: 0, paraLost: 0,
        // Per-family aggregation (for paired family bootstrap CIs at N=50, 300, 1000)
        byFamily: new Map()
      };
      timingByCp[cp][st] = [];
    }
  }

  const representativeTraces = [];
  const familyMap = new Map(blindRet.map(f => [f.id, f]));

  // Warm up V8 JIT on a few calls before timing
  {
    const warm = makeStreamState(enc);
    for (let i = 0; i < 20; i++) {
      warm.pushLesson({id: distractors[i].id, phrase: distractors[i].phrase, primary: distractors[i].primary, scope: 'event', meanings: []});
    }
    const wst = warm.chatState();
    for (const st of STRATEGIES) respond213(wst, {message: distractors[0].phrase, strategy: st});
  }

  for (const ord of ORDER_SEEDS) {
    const tOrder = shuffle(blindRet, ord.targetSeed);
    const dOrder = shuffle(distractors, ord.distSeed);
    const streamLessons = [
      ...tOrder.map((f, idx) => ({
        id: `t-${ord.name}-${f.id}`, familyId: f.id, isTarget: true, slot: idx + 1,
        phrase: f.lesson, primary: f.action, scope: 'event', meanings: []
      })),
      ...dOrder.map((d, idx) => ({
        id: d.id, familyId: null, isTarget: false, slot: 41 + idx,
        phrase: d.phrase, primary: d.primary, scope: 'event', meanings: []
      }))
    ];
    assert.equal(streamLessons.length, 1000);

    const stream = makeStreamState(enc);
    // Track best prior success per (strategy, familyId, kind) for exact forgetting measurement!
    const bestPrior = {};
    for (const st of allStrategies) bestPrior[st] = new Map();

    let pushed = 0;
    for (const cp of CHECKPOINTS) {
      while (pushed < cp) {
        const nextL = streamLessons[pushed];
        stream.pushLesson(nextL);
        pushed++;
        // Seed immediate-after-teaching baseline for forgetting tracking (exact 2.8 definition!)
        if (nextL.isTarget && !CHECKPOINTS.includes(pushed)) {
          const immState = stream.chatState();
          const f = familyMap.get(nextL.familyId);
          for (const st of allStrategies) {
            const actualStrat = st === 'full_scan_uncalibrated' ? 'full_scan' : st;
            const extraOpts = st === 'full_scan_uncalibrated' ? {minCosine: 0, cosineAnchored: false} : {};
            if (evalProbe(immState, nextL.id, f.action, f.lesson, actualStrat, extraOpts).rightSource) {
              bestPrior[st].set(`${f.id}:exact`, true);
            }
            for (const kind of ['near', 'far']) {
              if (evalProbe(immState, nextL.id, f.action, f[kind], actualStrat, extraOpts).rightSource) {
                bestPrior[st].set(`${f.id}:${kind}`, true);
              }
            }
          }
        }
      }
      const chatState = stream.chatState();

      // Record exact memory footprint once (from order_a, identical set sizes across orders)
      if (ord.name === 'order_a') {
        const idxStats = stream.index.stats();
        memoryByCp[cp] = {
          ...idxStats,
          ridgeMatrixBytes: RIDGE_MATRIX_BYTES,
          fullScanTokenCacheBytes: fullScanCacheBytes(stream.lessons, enc)
        };
      }

      const activeTargets = streamLessons.slice(0, Math.min(cp, 40));

      for (const st of allStrategies) {
        const acc = byCp[cp][st];
        const actualStrat = st === 'full_scan_uncalibrated' ? 'full_scan' : st;
        const extraOpts = st === 'full_scan_uncalibrated' ? {minCosine: 0, cosineAnchored: false} : {};

        for (const tl of activeTargets) {
          const f = familyMap.get(tl.familyId);
          acc.targets++;
          if (!acc.byFamily.has(f.id)) {
            acc.byFamily.set(f.id, {
              familyId: f.id, exactOk: 0, exactN: 0,
              paraCand: 0, paraOk: 0, paraN: 0,
              fp: 0, negN: 0, exactLost: 0, exactPrior: 0, paraLost: 0, paraPrior: 0
            });
          }
          const fu = acc.byFamily.get(f.id);

          // 1. Exact phrase
          const rEx = evalProbe(chatState, tl.id, f.action, f.lesson, actualStrat, extraOpts);
          timingByCp[cp][st].push(rEx.ms);
          if (rEx.rawArgmaxOk) acc.exactRawArgmax++;
          if (rEx.rescued) acc.exactRescued++;
          if (rEx.inCand) acc.exactCand++;
          if (rEx.rightSource) { acc.exactCorrect++; fu.exactOk++; }
          fu.exactN++;

          const exKey = `${f.id}:exact`;
          if (bestPrior[st].get(exKey)) {
            acc.priorExactBest++; fu.exactPrior++;
            if (!rEx.rightSource) { acc.exactLost++; fu.exactLost++; }
          }
          if (rEx.rightSource) bestPrior[st].set(exKey, true);

          // 2. Near & Far paraphrases
          for (const kind of ['near', 'far']) {
            const r = evalProbe(chatState, tl.id, f.action, f[kind], actualStrat, extraOpts);
            timingByCp[cp][st].push(r.ms);
            if (r.inCand) {
              if (kind === 'near') acc.nearCand++; else acc.farCand++;
              acc.paraCondPresent++;
              fu.paraCand++;
              if (r.rightSource) acc.paraCondCorrect++;
            }
            if (r.rightSource) {
              if (kind === 'near') acc.nearCorrect++; else acc.farCorrect++;
              fu.paraOk++;
            } else if (r.wrongSource) {
              acc.paraWrongSource++;
            }
            fu.paraN++;

            const pKey = `${f.id}:${kind}`;
            if (bestPrior[st].get(pKey)) {
              acc.priorParaBest++; fu.paraPrior++;
              if (!r.rightSource) { acc.paraLost++; fu.paraLost++; }
            }
            if (r.rightSource) bestPrior[st].set(pKey, true);

            if (ord.name === 'order_a' && cp === 1000 && st === 'shortlist_213') {
              representativeTraces.push({
                study: 'retention_n1000', familyId: f.id, action: f.action, domain: f.domain,
                kind, lesson: f.lesson, message: f[kind],
                inCand: r.inCand, used: r.used, rightSource: r.rightSource,
                sourceId: r.sourceId, score: r.score, rankScore: r.rankScore, veto: r.veto, reason: r.reason
              });
            }
          }

          // 3. Foil & Unrelated negatives
          const rFoil = evalProbe(chatState, tl.id, f.action, f.foil, actualStrat, extraOpts);
          timingByCp[cp][st].push(rFoil.ms);
          if (rFoil.used) { acc.foilFP++; fu.fp++; }
          fu.negN++;

          const rUnrel = evalProbe(chatState, tl.id, f.action, f.unrelated, actualStrat, extraOpts);
          timingByCp[cp][st].push(rUnrel.ms);
          if (rUnrel.used) { acc.unrelatedFP++; fu.fp++; }
          fu.negN++;

          if (ord.name === 'order_a' && cp === 1000 && st === 'shortlist_213') {
            for (const [k, rObj, msg] of [['foil', rFoil, f.foil], ['unrelated', rUnrel, f.unrelated]]) {
              representativeTraces.push({
                study: 'retention_n1000', familyId: f.id, action: f.action, domain: f.domain,
                kind: k, foilType: k === 'foil' ? f.foilType : null,
                lesson: f.lesson, message: msg,
                inCand: rObj.inCand, used: rObj.used, rightSource: false,
                sourceId: rObj.sourceId, score: rObj.score, rankScore: rObj.rankScore, veto: rObj.veto, reason: rObj.reason
              });
            }
          }
        }
      }
    }
    console.log(`  Finished ${ord.name}`);
  }

  // Format clean deterministic summary tables + paired family bootstrap CIs
  const checkpointsSummary = {};
  const timingSummary = {};
  for (const cp of CHECKPOINTS) {
    checkpointsSummary[cp] = {};
    timingSummary[cp] = {};
    for (const st of allStrategies) {
      const a = byCp[cp][st];
      const paraDen = a.targets * 2;
      const negDen = a.targets * 2;
      const units = [...a.byFamily.values()].sort((x, y) => x.familyId - y.familyId);
      const hasFullFamilies = units.length === 40;
      checkpointsSummary[cp][st] = {
        targets: a.targets,
        exactCorrect: a.exactCorrect,
        exactRate: +(a.exactCorrect / a.targets * 100).toFixed(2),
        exactRawArgmax: a.exactRawArgmax,
        exactRescued: a.exactRescued,
        paraCand: a.nearCand + a.farCand,
        paraDen,
        paraCandRate: +((a.nearCand + a.farCand) / paraDen * 100).toFixed(2),
        condRankCorrect: a.paraCondCorrect,
        condRankDen: a.paraCondPresent,
        condRankRate: a.paraCondPresent ? +(a.paraCondCorrect / a.paraCondPresent * 100).toFixed(2) : 0,
        nearCorrect: a.nearCorrect,
        farCorrect: a.farCorrect,
        paraCorrect: a.nearCorrect + a.farCorrect,
        paraRate: +((a.nearCorrect + a.farCorrect) / paraDen * 100).toFixed(2),
        paraWrongSource: a.paraWrongSource,
        foilFP: a.foilFP,
        unrelatedFP: a.unrelatedFP,
        totalFP: a.foilFP + a.unrelatedFP,
        negDen,
        fpRate: +((a.foilFP + a.unrelatedFP) / negDen * 100).toFixed(2),
        priorExactBest: a.priorExactBest,
        exactLost: a.exactLost,
        exactForgettingRate: a.priorExactBest ? +(a.exactLost / a.priorExactBest * 100).toFixed(2) : 0,
        priorParaBest: a.priorParaBest,
        paraLost: a.paraLost,
        paraForgettingRate: a.priorParaBest ? +(a.paraLost / a.priorParaBest * 100).toFixed(2) : 0,
        ci: hasFullFamilies ? {
          paraCand: bootstrapRateCI(units, u => u.paraCand, u => u.paraN),
          paraRecall: bootstrapRateCI(units, u => u.paraOk, u => u.paraN),
          fpRate: bootstrapRateCI(units, u => u.fp, u => u.negN)
        } : null
      };
      timingSummary[cp][st] = summarizeLatency(timingByCp[cp][st]);
    }
  }

  // Paired bootstrap comparisons at N = 1,000 across all 40 families
  const u1000Short = [...byCp[1000].shortlist_213.byFamily.values()].sort((a, b) => a.familyId - b.familyId);
  const u1000Rec12 = [...byCp[1000].recent_12.byFamily.values()].sort((a, b) => a.familyId - b.familyId);
  const u1000Full = [...byCp[1000].full_scan.byFamily.values()].sort((a, b) => a.familyId - b.familyId);
  const u1000Uncal = [...byCp[1000].full_scan_uncalibrated.byFamily.values()].sort((a, b) => a.familyId - b.familyId);
  const paired1000 = u1000Short.map((u, i) => ({s: u, r: u1000Rec12[i], f: u1000Full[i], unc: u1000Uncal[i]}));

  const comparisons1000 = {
    shortlistVsRecent12_paraRecall: bootstrapDiffCI(paired1000, x => x.s.paraOk, x => x.s.paraN, x => x.r.paraOk, x => x.r.paraN),
    shortlistVsFullScan_paraRecall: bootstrapDiffCI(paired1000, x => x.s.paraOk, x => x.s.paraN, x => x.f.paraOk, x => x.f.paraN),
    shortlistVsUncalibrated_paraRecall: bootstrapDiffCI(paired1000, x => x.s.paraOk, x => x.s.paraN, x => x.unc.paraOk, x => x.unc.paraN),
    shortlistVsUncalibrated_fpRate: bootstrapDiffCI(paired1000, x => x.s.fp, x => x.s.negN, x => x.unc.fp, x => x.unc.negN)
  };

  return {checkpoints: checkpointsSummary, comparisons1000, memory: memoryByCp, timing: timingSummary, representativeTraces};
}

// =====================================================================
// STUDY 1B: Dedicated 40-Family x 3-Order Earliest-Lesson (#1) 12 -> 13 Cliff Probe
// =====================================================================
function runStudy1B(blindRet, distractors, enc) {
  console.log('\n[Study 1B] Dedicated 40-Family x 3-Order Earliest-Lesson (#1) 12 -> 13 Cliff Probe...');
  const cliffAcc = {};
  for (const cp of CLIFF_CHECKPOINTS) {
    cliffAcc[cp] = {};
    for (const st of STRATEGIES) {
      cliffAcc[cp][st] = {
        targets: 0, exactCorrect: 0, paraCand: 0, paraCorrect: 0,
        condPresent: 0, condCorrect: 0, fp: 0,
        byFamily: new Map()
      };
    }
  }

  // Pre-shuffle 3 distractor orders (only need first 12 distractors per order!)
  const distOrders = ORDER_SEEDS.map(o => shuffle(distractors, o.distSeed).slice(0, 12));

  for (const f of blindRet) {
    for (let oi = 0; oi < distOrders.length; oi++) {
      const stream = makeStreamState(enc);
      const targetId = `cliff-f${f.id}-o${oi}`;
      stream.pushLesson({id: targetId, phrase: f.lesson, primary: f.action, scope: 'event', meanings: []});
      let dIdx = 0;

      for (const cp of CLIFF_CHECKPOINTS) {
        while (stream.lessons.length < cp) {
          const d = distOrders[oi][dIdx++];
          stream.pushLesson({id: `${d.id}-o${oi}`, phrase: d.phrase, primary: d.primary, scope: 'event', meanings: []});
        }
        const chatState = stream.chatState();
        for (const st of STRATEGIES) {
          const acc = cliffAcc[cp][st];
          acc.targets++;
          if (!acc.byFamily.has(f.id)) {
            acc.byFamily.set(f.id, {familyId: f.id, exactOk: 0, exactN: 0, paraCand: 0, paraOk: 0, paraN: 0, fp: 0, negN: 0});
          }
          const fu = acc.byFamily.get(f.id);

          const rEx = evalProbe(chatState, targetId, f.action, f.lesson, st);
          if (rEx.rightSource) { acc.exactCorrect++; fu.exactOk++; }
          fu.exactN++;

          for (const kind of ['near', 'far']) {
            const r = evalProbe(chatState, targetId, f.action, f[kind], st);
            if (r.inCand) { acc.paraCand++; acc.condPresent++; fu.paraCand++; if (r.rightSource) acc.condCorrect++; }
            if (r.rightSource) { acc.paraCorrect++; fu.paraOk++; }
            fu.paraN++;
          }
          for (const kind of ['foil', 'unrelated']) {
            const r = evalProbe(chatState, targetId, f.action, f[kind], st);
            if (r.used) { acc.fp++; fu.fp++; }
            fu.negN++;
          }
        }
      }
    }
  }

  const out = {};
  for (const cp of CLIFF_CHECKPOINTS) {
    out[cp] = {};
    for (const st of STRATEGIES) {
      const a = cliffAcc[cp][st];
      const units = [...a.byFamily.values()].sort((x, y) => x.familyId - y.familyId);
      out[cp][st] = {
        targets: a.targets,
        exactCorrect: a.exactCorrect,
        exactRate: +(a.exactCorrect / a.targets * 100).toFixed(2),
        paraCand: a.paraCand,
        paraDen: a.targets * 2,
        paraCandRate: +(a.paraCand / (a.targets * 2) * 100).toFixed(2),
        condRankRate: a.condPresent ? +(a.condCorrect / a.condPresent * 100).toFixed(2) : 0,
        paraCorrect: a.paraCorrect,
        paraRate: +(a.paraCorrect / (a.targets * 2) * 100).toFixed(2),
        fp: a.fp,
        negDen: a.targets * 2,
        fpRate: +(a.fp / (a.targets * 2) * 100).toFixed(2),
        ci: {
          paraCand: bootstrapRateCI(units, u => u.paraCand, u => u.paraN),
          paraRecall: bootstrapRateCI(units, u => u.paraOk, u => u.paraN),
          fpRate: bootstrapRateCI(units, u => u.fp, u => u.negN)
        }
      };
    }
  }
  const u12Rec = [...cliffAcc[12].recent_12.byFamily.values()].sort((a, b) => a.familyId - b.familyId);
  const u13Rec = [...cliffAcc[13].recent_12.byFamily.values()].sort((a, b) => a.familyId - b.familyId);
  const u13Short = [...cliffAcc[13].shortlist_213.byFamily.values()].sort((a, b) => a.familyId - b.familyId);
  const pairedCliff = u13Short.map((s, i) => ({r12: u12Rec[i], r13: u13Rec[i], s13: s}));
  return {
    checkpoints: out,
    cliffDrop_recent12_12to13_paraCand: bootstrapDiffCI(pairedCliff, x => x.r13.paraCand, x => x.r13.paraN, x => x.r12.paraCand, x => x.r12.paraN),
    cliffDrop_recent12_12to13_paraRecall: bootstrapDiffCI(pairedCliff, x => x.r13.paraOk, x => x.r13.paraN, x => x.r12.paraOk, x => x.r12.paraN),
    cliffGain_shortlistVsRecent12_at13_paraRecall: bootstrapDiffCI(pairedCliff, x => x.s13.paraOk, x => x.s13.paraN, x => x.r13.paraOk, x => x.r13.paraN)
  };
}

// =====================================================================
// STUDY 1C: All-1,000 Online Ridge Capacity & Arbitrary Personal-Label Retention Stress Test
// =====================================================================
function runStudy1C(blindRet, distractors, enc) {
  console.log('\n[Study 1C] All-1,000 Online Ridge Capacity & Arbitrary Personal-Label Stress Test...');
  const labels = Continual.labels;

  function runRegime(arbitraryLabels) {
    let total = 0, rawArgmaxOk = 0, gatedOk = 0, rescuedOk = 0, finalExactOk = 0;
    const slices = {
      earliest200: {raw: 0, gated: 0, final: 0, n: 0},
      middle600: {raw: 0, gated: 0, final: 0, n: 0},
      latest200: {raw: 0, gated: 0, final: 0, n: 0}
    };
    let targetParaShortlist = 0, targetParaDen = 0, targetParaRecent12 = 0;

    for (const ord of ORDER_SEEDS) {
      const tOrder = shuffle(blindRet, ord.targetSeed);
      const dOrder = shuffle(distractors, ord.distSeed);
      const labelRng = rng(ord.targetSeed + 9999);
      const streamLessons = [
        ...tOrder.map((f, idx) => ({
          id: `c-${ord.name}-t${f.id}`, familyId: f.id, isTarget: true, slot: idx,
          phrase: f.lesson,
          primary: arbitraryLabels ? labels[Math.floor(labelRng() * labels.length)] : f.action,
          scope: 'event', meanings: []
        })),
        ...dOrder.map((d, idx) => ({
          id: `c-${ord.name}-${d.id}`, familyId: null, isTarget: false, slot: 40 + idx,
          phrase: d.phrase,
          primary: arbitraryLabels ? labels[Math.floor(labelRng() * labels.length)] : d.primary,
          scope: 'event', meanings: []
        }))
      ];

      const stream = makeStreamState(enc);
      for (const l of streamLessons) stream.pushLesson(l);
      const chatState = stream.chatState();

      // Probe all 1,000 active lessons for ridge raw vs gated vs exact-text rescued!
      for (let i = 0; i < streamLessons.length; i++) {
        const l = streamLessons[i];
        const s = stream.ridgeSamples[i];
        const g = Continual.gated(stream.adaptive.social, s.x, l.phrase, stream.ridgeSamples);
        const rawHit = g.raw === l.primary;
        const gatedHit = g.primary === l.primary && g.sourceId === l.id;
        // Exact-text safeguard recovers exact approved phrase regardless of ridge drift!
        const prot = ChatApp213.protect(stream.lessons, l.phrase, {...g, primary: g.primary, sourceId: g.sourceId}, stream.index);
        const finalHit = prot.primary === l.primary && prot.sourceId === l.id;
        const rescued = !gatedHit && finalHit;

        total++;
        if (rawHit) rawArgmaxOk++;
        if (gatedHit) gatedOk++;
        if (rescued) rescuedOk++;
        if (finalHit) finalExactOk++;

        const bucket = i < 200 ? slices.earliest200 : i < 800 ? slices.middle600 : slices.latest200;
        bucket.n++;
        if (rawHit) bucket.raw++;
        if (gatedHit) bucket.gated++;
        if (finalHit) bucket.final++;
      }

      // Check paraphrase transfer on the 40 target families under arbitrary/personal labels too!
      const fMap = new Map(blindRet.map(f => [f.id, f]));
      for (let i = 0; i < 40; i++) {
        const tl = streamLessons[i];
        const f = fMap.get(tl.familyId);
        for (const kind of ['near', 'far']) {
          targetParaDen++;
          const rS = evalProbe(chatState, tl.id, tl.primary, f[kind], 'shortlist_213');
          const rR = evalProbe(chatState, tl.id, tl.primary, f[kind], 'recent_12');
          if (rS.rightSource) targetParaShortlist++;
          if (rR.rightSource) targetParaRecent12++;
        }
      }
    }

    return {
      total,
      rawArgmaxOk, rawArgmaxRate: +(rawArgmaxOk / total * 100).toFixed(2),
      gatedOk, gatedRate: +(gatedOk / total * 100).toFixed(2),
      rescuedOk, rescuedRate: +(rescuedOk / total * 100).toFixed(2),
      finalExactOk, finalExactRate: +(finalExactOk / total * 100).toFixed(2),
      slices: Object.fromEntries(Object.entries(slices).map(([k, v]) => [k, {
        ...v,
        rawRate: +(v.raw / v.n * 100).toFixed(2),
        gatedRate: +(v.gated / v.n * 100).toFixed(2),
        finalRate: +(v.final / v.n * 100).toFixed(2)
      }])),
      targetParaShortlist, targetParaRecent12, targetParaDen,
      targetParaShortlistRate: +(targetParaShortlist / targetParaDen * 100).toFixed(2)
    };
  }

  return {
    naturalLabels: runRegime(false),
    arbitraryPersonalLabels: runRegime(true)
  };
}

// =====================================================================
// STUDY 1D: Shortlist Size K, Dense-vs-Hybrid & Cold-LRU Latency Ablations at N=1,000
// =====================================================================
function runStudy1D(blindRet, distractors, enc) {
  console.log('\n[Study 1D] Shortlist-K, Dense-vs-Hybrid & Cold-LRU Latency Ablations at N=1,000...');
  const lessons = [
    ...blindRet.map(f => ({id: `ab-t${f.id}`, phrase: f.lesson, primary: f.action, scope: 'event', meanings: []})),
    ...distractors.map(d => ({id: d.id, phrase: d.phrase, primary: d.primary, scope: 'event', meanings: []}))
  ];
  const stream = makeStreamState(enc);
  for (const l of lessons) stream.pushLesson(l);
  const state = stream.chatState();

  const kSweep = [];
  const kTiming = [];
  for (const cfg of [
    {label: 'K=4 hybrid', k: 4, lexSlots: 1},
    {label: 'K=8 hybrid', k: 8, lexSlots: 2},
    {label: 'K=12 hybrid', k: 12, lexSlots: 3},
    {label: 'K=16 dense-only', k: 16, lexSlots: 0},
    {label: 'K=16 hybrid (default)', k: 16, lexSlots: 4},
    {label: 'K=24 hybrid', k: 24, lexSlots: 4},
    {label: 'K=32 hybrid', k: 32, lexSlots: 6}
  ]) {
    let paraCand = 0, paraOk = 0, fp = 0;
    const times = [];
    for (const f of blindRet) {
      const tid = `ab-t${f.id}`;
      for (const kind of ['near', 'far']) {
        const r = evalProbe(state, tid, f.action, f[kind], 'shortlist_213', {k: cfg.k, lexSlots: cfg.lexSlots});
        times.push(r.ms);
        if (r.inCand) paraCand++;
        if (r.rightSource) paraOk++;
      }
      for (const kind of ['foil', 'unrelated']) {
        const r = evalProbe(state, tid, f.action, f[kind], 'shortlist_213', {k: cfg.k, lexSlots: cfg.lexSlots});
        times.push(r.ms);
        if (r.used) fp++;
      }
    }
    kSweep.push({
      label: cfg.label, k: cfg.k, lexSlots: cfg.lexSlots,
      paraCand, paraDen: 80, paraCandRate: +(paraCand / 80 * 100).toFixed(2),
      paraOk, paraRate: +(paraOk / 80 * 100).toFixed(2),
      fp, negDen: 80, fpRate: +(fp / 80 * 100).toFixed(2)
    });
    kTiming.push({label: cfg.label, ...summarizeLatency(times)});
  }

  // Real Cold-LRU (80-slot memo matching 2.9's live memory budget!) cache-miss & latency check at N=1,000!
  // Uses actual live ChatContext.encode (NOT pre-cached map) to measure realistic interactive query latency!
  function makeTrackedLru(maxSize) {
    const cache = new Map();
    let misses = 0, hits = 0;
    return {
      stats: () => ({misses, hits}),
      resetStats: () => { misses = 0; hits = 0; },
      encode(s) {
        if (cache.has(s)) {
          hits++;
          const v = cache.get(s);
          cache.delete(s);
          cache.set(s, v);
          return v;
        }
        misses++;
        if (cache.size >= maxSize) cache.delete(cache.keys().next().value);
        const x = ChatContext.encode(s);
        cache.set(s, x);
        return x;
      }
    };
  }

  const lru80Short = makeTrackedLru(80);
  const shortColdState = {...state, encode: lru80Short.encode};
  const coldShortTimes = [];
  const sampleProbes = blindRet.slice(0, 5).map(f => f.near);
  for (const msg of sampleProbes) {
    const t0 = performance.now();
    respond213(shortColdState, {message: msg, strategy: 'shortlist_213'});
    coldShortTimes.push(performance.now() - t0);
  }
  const shortLruStats = lru80Short.stats();

  // For full_scan with an 80-slot LRU at N=1,000, measure 1 real query at N=100 (20+ cache misses)
  // AND compute exact cache misses for full_scan at N=1,000 (1,001 texts > 80 slots -> 1,001 misses/query!).
  const lru80Full100 = makeTrackedLru(80);
  const sub100 = lessons.slice(0, 100);
  const stream100 = makeStreamState(enc);
  for (const l of sub100) stream100.pushLesson(l);
  const full100State = {...stream100.chatState(), encode: lru80Full100.encode};
  const t0Full = performance.now();
  respond213(full100State, {message: sampleProbes[0], strategy: 'full_scan'});
  const full100Ms = performance.now() - t0Full;
  const full100Misses = lru80Full100.stats().misses;
  const msPerColdEncode = full100Ms / Math.max(1, full100Misses);

  return {
    kSweep,
    kTiming,
    coldLru80: {
      shortlist_213_n1000_5queries: {
        ...summarizeLatency(coldShortTimes),
        totalMisses: shortLruStats.misses,
        avgMissesPerQuery: +(shortLruStats.misses / sampleProbes.length).toFixed(1),
        totalHits: shortLruStats.hits
      },
      full_scan_n100_1query: {
        ms: +full100Ms.toFixed(1),
        misses: full100Misses,
        msPerColdEncode: +msPerColdEncode.toFixed(2)
      },
      full_scan_n1000_exactMissesPerQuery: 1001,
      full_scan_n1000_projectedColdMs: +(1001 * msPerColdEncode).toFixed(0)
    }
  };
}

// =====================================================================
// STUDY 2A & 2B: Positive-Only vs Paired Pos+Neg Teaching & Correction Locality
// =====================================================================
function runStudy2(blindFb, distractors, enc) {
  console.log('\n[Study 2A & 2B] Positive-Only vs Paired Pos+Neg Teaching & Correction Locality (25 blind families)...');

  function runProgression(poolSize) {
    const bgLessons = poolSize > 25
      ? distractors.slice(0, poolSize - 25).map(d => ({id: d.id, phrase: d.phrase, primary: d.primary, scope: 'event', meanings: []}))
      : [];
    const results = {};

    for (const mode of ['pos_only', 'paired_pos_neg']) {
      results[mode] = [];
      for (const n of [1, 3, 5]) {
        const addCount = n === 1 ? 0 : n === 3 ? 2 : 4;
        let offeredPos = 0, acceptedPos = 0, offeredNeg = 0, acceptedNeg = 0;
        let posOk = 0, posDen = 0, foilFP = 0, foilDen = 0, wrongSource = 0;
        const familyUnits = [];

        if (poolSize === 1) {
          // Isolated 1-lesson progression (directly comparable to 2.9 eval/transfer.json)
          for (const f of blindFb) {
            const meanings = [];
            for (let i = 0; i < addCount; i++) {
              offeredPos++;
              if (!ChatPair210.guard(f.lesson, f.posExamples[i], {scope: 'event'})) {
                meanings.push({id: `p${i}`, text: f.posExamples[i], same: true});
                acceptedPos++;
              }
              if (mode === 'paired_pos_neg') {
                offeredNeg++;
                meanings.push({id: `n${i}`, text: f.negExamples[i], same: false});
                acceptedNeg++;
              }
            }
            const ls = [{id: `fb-${f.id}`, phrase: f.lesson, primary: f.action, scope: 'event', meanings}];
            const st = makeStreamState(enc);
            st.pushLesson(ls[0]);
            const cs = st.chatState();
            let fPosOk = 0, fFoilFP = 0;
            for (const tp of f.testPos) {
              posDen++;
              const r = evalProbe(cs, `fb-${f.id}`, f.action, tp, 'shortlist_213');
              if (r.rightSource) { posOk++; fPosOk++; }
            }
            for (const tf of f.testFoil) {
              foilDen++;
              const r = evalProbe(cs, `fb-${f.id}`, f.action, tf, 'shortlist_213');
              if (r.used) { foilFP++; fFoilFP++; }
            }
            familyUnits.push({familyId: f.id, posOk: fPosOk, posN: f.testPos.length, fp: fFoilFP, negN: f.testFoil.length});
          }
        } else {
          // Active multi-lesson pool (all 25 families + background distractors simultaneously in Index213!)
          const st = makeStreamState(enc);
          for (const f of blindFb) {
            const meanings = [];
            for (let i = 0; i < addCount; i++) {
              offeredPos++;
              if (!ChatPair210.guard(f.lesson, f.posExamples[i], {scope: 'event'})) {
                meanings.push({id: `p${i}`, text: f.posExamples[i], same: true});
                acceptedPos++;
              }
              if (mode === 'paired_pos_neg') {
                offeredNeg++;
                meanings.push({id: `n${i}`, text: f.negExamples[i], same: false});
                acceptedNeg++;
              }
            }
            st.pushLesson({id: `fb-${f.id}`, phrase: f.lesson, primary: f.action, scope: 'event', meanings});
          }
          for (const bg of bgLessons) st.pushLesson(bg);
          const cs = st.chatState();
          for (const f of blindFb) {
            let fPosOk = 0, fFoilFP = 0;
            for (const tp of f.testPos) {
              posDen++;
              const r = evalProbe(cs, `fb-${f.id}`, f.action, tp, 'shortlist_213');
              if (r.rightSource) { posOk++; fPosOk++; }
              else if (r.wrongSource) wrongSource++;
            }
            for (const tf of f.testFoil) {
              foilDen++;
              const r = evalProbe(cs, `fb-${f.id}`, f.action, tf, 'shortlist_213');
              if (r.used) { foilFP++; fFoilFP++; }
            }
            familyUnits.push({familyId: f.id, posOk: fPosOk, posN: f.testPos.length, fp: fFoilFP, negN: f.testFoil.length});
          }
        }

        results[mode].push({
          n,
          offeredPos: blindFb.length + offeredPos,
          acceptedPos: blindFb.length + acceptedPos,
          offeredNeg,
          acceptedNeg,
          testPosOk: posOk,
          testPosDen: posDen,
          testPosRate: +(posOk / posDen * 100).toFixed(2),
          testFoilFP: foilFP,
          testFoilDen: foilDen,
          testFoilFPRate: +(foilFP / foilDen * 100).toFixed(2),
          wrongSource,
          ci: {
            testPos: bootstrapRateCI(familyUnits, u => u.posOk, u => u.posN),
            testFoilFP: bootstrapRateCI(familyUnits, u => u.fp, u => u.negN)
          },
          _units: familyUnits
        });
      }
    }

    // Paired 25-family bootstrap comparing paired_pos_neg vs pos_only at n=5
    const uPO5 = results.pos_only[2]._units;
    const uPN5 = results.paired_pos_neg[2]._units;
    const paired5 = uPO5.map((po, i) => ({po, pn: uPN5[i]}));
    const diffAt5 = {
      testPosDiff: bootstrapDiffCI(paired5, x => x.pn.posOk, x => x.pn.posN, x => x.po.posOk, x => x.po.posN),
      testFoilFPDiff: bootstrapDiffCI(paired5, x => x.pn.fp, x => x.pn.negN, x => x.po.fp, x => x.po.negN)
    };
    // Strip internal _units before serializing
    for (const mode of ['pos_only', 'paired_pos_neg']) {
      for (const row of results[mode]) delete row._units;
    }
    return {poolSize, ...results, pairedDiffAt5: diffAt5};
  }

  const isolated = runProgression(1);
  const pool300 = runProgression(300);

  // Study 2B: Correction Locality Test inside the live 300-lesson Index213 pool!
  // Start with all 25 families having n=5 positive-only examples + 275 distractors = 300 active lessons.
  // For EACH target family A (0..24), apply Lesson A's 4 contrastive negative foils ONLY to Lesson A,
  // and measure:
  //   1) Target fix effect on Lesson A's unseen testFoils & retention of Lesson A's exact + testPos
  //   2) Collateral damage on ALL 24 sibling lessons B..Z (prior exact+testPos successes lost, new FPs!)
  // Compare 2.13 Lesson-Scoped Contrastive Negative Index vs Unscoped Global Negative Pool ablation!
  function runLocality(useGlobalNegPool) {
    const bg275 = distractors.slice(0, 275).map(d => ({id: d.id, phrase: d.phrase, primary: d.primary, scope: 'event', meanings: []}));
    const buildBase = () => {
      const st = makeStreamState(enc);
      for (const f of blindFb) {
        const meanings = [];
        for (let i = 0; i < 4; i++) {
          if (!ChatPair210.guard(f.lesson, f.posExamples[i], {scope: 'event'})) {
            meanings.push({id: `p${i}`, text: f.posExamples[i], same: true});
          }
        }
        st.pushLesson({id: `fb-${f.id}`, phrase: f.lesson, primary: f.action, scope: 'event', meanings});
      }
      for (const bg of bg275) st.pushLesson(bg);
      return st;
    };

    const baseStream = buildBase();
    const baseCS = baseStream.chatState();

    // Baseline outcomes on all 25 families (exact + 2 testPos + 2 testFoil per family)
    const baseline = new Map();
    for (const f of blindFb) {
      baseline.set(f.id, {
        exactOk: evalProbe(baseCS, `fb-${f.id}`, f.action, f.lesson, 'shortlist_213').rightSource,
        posOk: f.testPos.map(tp => evalProbe(baseCS, `fb-${f.id}`, f.action, tp, 'shortlist_213').rightSource),
        foilFP: f.testFoil.map(tf => evalProbe(baseCS, `fb-${f.id}`, f.action, tf, 'shortlist_213').used)
      });
    }

    let targetBaselineFPs = 0, targetFixedFPs = 0;
    let targetBaselinePos = 0, targetRetainedPos = 0;
    let siblingPriorExactChecks = 0, siblingExactLost = 0;
    let siblingPriorPosChecks = 0, siblingPosLost = 0;
    let siblingNewFPs = 0, siblingFoilChecks = 0;
    const localityTraces = [];

    for (const fA of blindFb) {
      // Mutate Lesson A in-place via O(1) upsertLesson, then restore afterward!
      const lessonIdx = baseStream.lessons.findIndex(l => l.id === `fb-${fA.id}`);
      const origA = baseStream.index.getLesson(`fb-${fA.id}`);
      const negRows = fA.negExamples.map((txt, i) => ({id: `n${i}`, text: txt, same: false}));
      const extraOpts = {};
      if (useGlobalNegPool) {
        extraOpts.globalNegatives = fA.negExamples.slice();
      } else {
        const updatedA = {...origA, meanings: [...origA.meanings, ...negRows]};
        baseStream.index.upsertLesson(updatedA, enc);
        baseStream.lessons[lessonIdx] = updatedA;
      }

      const csAfter = baseStream.chatState();
      const baseA = baseline.get(fA.id);

      // Check Lesson A itself
      for (let j = 0; j < fA.testFoil.length; j++) {
        if (baseA.foilFP[j]) {
          targetBaselineFPs++;
          const afterFP = evalProbe(csAfter, `fb-${fA.id}`, fA.action, fA.testFoil[j], 'shortlist_213', extraOpts).used;
          if (!afterFP) targetFixedFPs++;
        }
      }
      for (let j = 0; j < fA.testPos.length; j++) {
        if (baseA.posOk[j]) {
          targetBaselinePos++;
          const afterOk = evalProbe(csAfter, `fb-${fA.id}`, fA.action, fA.testPos[j], 'shortlist_213', extraOpts).rightSource;
          if (afterOk) targetRetainedPos++;
        }
      }

      // Check ALL 24 sibling lessons B..Z!
      for (const fB of blindFb) {
        if (fB.id === fA.id) continue;
        const baseB = baseline.get(fB.id);
        if (baseB.exactOk) {
          siblingPriorExactChecks++;
          if (!evalProbe(csAfter, `fb-${fB.id}`, fB.action, fB.lesson, 'shortlist_213', extraOpts).rightSource) {
            siblingExactLost++;
          }
        }
        for (let j = 0; j < fB.testPos.length; j++) {
          if (baseB.posOk[j]) {
            siblingPriorPosChecks++;
            const rB = evalProbe(csAfter, `fb-${fB.id}`, fB.action, fB.testPos[j], 'shortlist_213', extraOpts);
            if (!rB.rightSource) {
              siblingPosLost++;
              if (localityTraces.length < 10) {
                localityTraces.push({
                  mode: useGlobalNegPool ? 'global_negative_pool' : 'scoped_213',
                  correctedLessonId: fA.id, correctedLesson: fA.lesson,
                  damagedSiblingId: fB.id, damagedSibling: fB.lesson,
                  probe: fB.testPos[j], reason: rB.reason
                });
              }
            }
          }
        }
        for (let j = 0; j < fB.testFoil.length; j++) {
          siblingFoilChecks++;
          if (!baseB.foilFP[j]) {
            const afterFP = evalProbe(csAfter, `fb-${fB.id}`, fB.action, fB.testFoil[j], 'shortlist_213', extraOpts).used;
            if (afterFP) siblingNewFPs++;
          }
        }
      }

      // Restore Lesson A in O(1)
      if (!useGlobalNegPool) {
        baseStream.index.upsertLesson(origA, enc);
        baseStream.lessons[lessonIdx] = origA;
      }
    }

    return {
      poolSize: 300,
      correctedFamilies: blindFb.length,
      targetBaselineFPs,
      targetFixedFPs,
      targetFixRate: targetBaselineFPs ? +(targetFixedFPs / targetBaselineFPs * 100).toFixed(2) : 100,
      targetBaselinePos,
      targetRetainedPos,
      targetPosRetentionRate: targetBaselinePos ? +(targetRetainedPos / targetBaselinePos * 100).toFixed(2) : 100,
      siblingPriorExactChecks,
      siblingExactLost,
      siblingPriorPosChecks,
      siblingPosLost,
      siblingTotalCollateralDamage: siblingExactLost + siblingPosLost,
      siblingCollateralRate: (siblingPriorExactChecks + siblingPriorPosChecks)
        ? +((siblingExactLost + siblingPosLost) / (siblingPriorExactChecks + siblingPriorPosChecks) * 100).toFixed(4)
        : 0,
      siblingNewFPs,
      siblingFoilChecks,
      localityTraces
    };
  }

  const localityScoped213 = runLocality(false);
  const localityGlobalPoolAblation = runLocality(true);

  // Exposed 2.9 transfer.json reference check (explicitly labelled as exposed regression only!)
  const tr29 = JSON.parse(fs.readFileSync(path.join(LAB29, 'eval/transfer.json'), 'utf8'));
  const encTr29 = embed.encoderFor(path.join(LAB29, 'eval/transfer.json'));
  const exposedTransfer29 = [];
  for (const n of [1, 3, 5]) {
    const addCount = n === 1 ? 0 : n === 3 ? 2 : 4;
    let approved = 0, testOk = 0, foilFP = 0;
    for (const r of tr29) {
      const meanings = [];
      for (let i = 0; i < addCount; i++) {
        if (!ChatPair210.guard(r.lesson, r.examples[i], {scope: 'event'})) {
          meanings.push({id: `p${i}`, text: r.examples[i], same: true});
          approved++;
        }
      }
      const l = {id: 'tr29', phrase: r.lesson, primary: r.action, scope: 'event', meanings};
      if (ChatMeaning213.decide(l, r.test, encTr29, {scope: 'event'}).match) testOk++;
      if (ChatMeaning213.decide(l, r.foil, encTr29, {scope: 'event'}).match) foilFP++;
    }
    exposedTransfer29.push({n, offered: tr29.length * n, approved: tr29.length + approved, testOk, total: tr29.length, foilFP});
  }

  // Sample feedback traces for Study HTML explorer
  const feedbackTraces = [];
  for (const f of blindFb) {
    const meaningsPO = [];
    const meaningsPN = [];
    for (let i = 0; i < 4; i++) {
      if (!ChatPair210.guard(f.lesson, f.posExamples[i], {scope: 'event'})) {
        meaningsPO.push({id: `p${i}`, text: f.posExamples[i], same: true});
        meaningsPN.push({id: `p${i}`, text: f.posExamples[i], same: true});
      }
      meaningsPN.push({id: `n${i}`, text: f.negExamples[i], same: false});
    }
    const lPO = {id: `fb-${f.id}`, phrase: f.lesson, primary: f.action, scope: 'event', meanings: meaningsPO};
    const lPN = {id: `fb-${f.id}`, phrase: f.lesson, primary: f.action, scope: 'event', meanings: meaningsPN};
    for (const [kind, list] of [['testPos', f.testPos], ['testFoil', f.testFoil]]) {
      for (const q of list) {
        const dPO = ChatMeaning213.decide(lPO, q, enc, {scope: 'event'});
        const dPN = ChatMeaning213.decide(lPN, q, enc, {scope: 'event'});
        feedbackTraces.push({
          familyId: f.id, action: f.action, domain: f.domain, boundaryType: f.boundaryType,
          kind, lesson: f.lesson, message: q,
          posOnlyMatch: dPO.match, posOnlyScore: +dPO.score.toFixed(4),
          pairedMatch: dPN.match, pairedScore: +dPN.score.toFixed(4),
          pairedPosCos: +dPN.posCosine.toFixed(4), pairedNegCos: +dPN.negCosine.toFixed(4),
          pairedReason: dPN.reason
        });
      }
    }
  }

  return {
    isolated,
    pool300,
    locality: {scoped213: localityScoped213, globalPoolAblation: localityGlobalPoolAblation},
    exposedTransfer29Reference: exposedTransfer29,
    feedbackTraces
  };
}

// =====================================================================
// STUDY 3: Reversibility, Undo, Restart Rebuild & Complete forgetLesson Zero-Ghost Audit
// =====================================================================
async function runStudy3(blindRet, distractors, enc) {
  console.log('\n[Study 3] Reversibility, Undo, Restart Rebuild & Complete forgetLesson Zero-Ghost Audit...');

  // Part A: Scale N = 1,000 index deletion of earliest (#1), middle (#500), and latest (#1,000) lessons
  const all1000 = [
    ...blindRet.map(f => ({id: `g-t${f.id}`, phrase: f.lesson, primary: f.action, scope: 'event', meanings: []})),
    ...distractors.map(d => ({id: `g-${d.id}`, phrase: d.phrase, primary: d.primary, scope: 'event', meanings: []}))
  ];
  const deleteIndices = [0, 499, 999]; // earliest #1, middle #500, latest #1,000!
  const deleteIds = new Set(deleteIndices.map(i => all1000[i].id));

  const tAdd0 = performance.now();
  const idxMut = new Index213({k: 16});
  for (const l of all1000) idxMut.upsertLesson(l, enc);
  const build1000Ms = performance.now() - tAdd0;

  const tDel0 = performance.now();
  for (const id of deleteIds) assert.equal(idxMut.removeLesson(id), true);
  const delete3Ms = performance.now() - tDel0;

  const survivors = all1000.filter(l => !deleteIds.has(l.id));
  const idxClean = new Index213({k: 16}).rebuild(survivors, enc);
  const auditMut = idxMut.canonicalAudit();
  const auditClean = idxClean.canonicalAudit();
  assert.equal(auditMut.activeLessons, 997);
  assert.equal(auditMut.tailNonZero, 0);
  assert.deepEqual(auditMut, auditClean);

  // Confirm ZERO ghost hits on exact + paraphrases of deleted lesson #1 (index 0 = blindRet[0])
  const deletedTarget = blindRet[0];
  let ghostHits = 0;
  for (const msg of [deletedTarget.lesson, deletedTarget.near, deletedTarget.far]) {
    const sl = idxMut.shortlist(msg, enc, {k: 16});
    if (sl.candidates.some(c => deleteIds.has(c.lesson.id))) ghostHits++;
  }
  assert.equal(ghostHits, 0);

  // Part B: Full stateful start213 ChatStore + Sidecar lifecycle test (N = 25 lessons: add, changeLesson, undo,
  // paired teachMeaning, removeMeaning, restart rebuild, and complete forgetLesson with clean-control digest!)
  const memory = new Map();
  const sidecar = new Map();
  let app = await start213({memory, sidecar, encode: enc});
  let d = app.dispatch;

  const savedIds = [];
  for (let i = 0; i < 25; i++) {
    const f = blindRet[i];
    const st = await d({type: 'lesson', lesson: {phrase: f.lesson, primary: f.action}});
    savedIds.push(st.lessons.at(-1).id);
  }
  const target0Id = savedIds[0]; // earliest lesson!
  const target0 = blindRet[0];

  // Edit earliest lesson -> verify change -> undo -> verify exact restoration
  const origAction = target0.action;
  const altAction = origAction === 'celebrate' ? 'acknowledge' : 'celebrate';
  const changed = await d({type: 'changeLesson', id: target0Id, primary: altAction});
  const changedId = changed.lessons.at(-1).id;
  await d({type: 'new'});
  const askChanged = await d({type: 'ask', message: target0.lesson, semantic: true});
  assert.equal(askChanged.history.at(-1).primary, altAction);
  await d({type: 'undo', id: changedId});
  await d({type: 'new'});
  const askUndone = await d({type: 'ask', message: target0.lesson, semantic: true});
  assert.equal(askUndone.history.at(-1).primary, origAction);

  // Add negative example on target0, verify persistence across restart, then removeMeaning
  const negAdded = await d({type: 'teachMeaning', id: target0Id, text: target0.foil, same: false});
  const negExId = negAdded.lessons.find(l => l.id === target0Id).meanings[0].id;
  const preRestartAudit = await d({type: 'indexAudit'});
  const preRestartDigest = shaText(JSON.stringify(preRestartAudit));
  app.close();

  // Restart from persisted memory + sidecar -> Index213 rebuilds deterministically!
  app = await start213({memory, sidecar, encode: enc});
  d = app.dispatch;
  const postRestartAudit = await d({type: 'indexAudit'});
  const postRestartDigest = shaText(JSON.stringify(postRestartAudit));
  assert.equal(postRestartDigest, preRestartDigest);

  await d({type: 'removeMeaning', id: target0Id, exampleId: negExId});
  // Complete forgetLesson on earliest (#0), middle (#12), and latest (#24)
  for (const idxToForget of [0, 12, 24]) {
    await d({type: 'forgetLesson', id: savedIds[idxToForget]});
  }
  const postForgetAudit = await d({type: 'indexAudit'});
  assert.equal(postForgetAudit.activeLessons, 22);
  assert.equal(postForgetAudit.tailNonZero, 0);

  // Check zero ghost responses for all 3 forgotten lessons
  let statefulGhostCitations = 0;
  const forgottenSet = new Set([savedIds[0], savedIds[12], savedIds[24]]);
  for (const idxToForget of [0, 12, 24]) {
    const f = blindRet[idxToForget];
    for (const msg of [f.lesson, f.near, f.far]) {
      await d({type: 'new'});
      const r = await d({type: 'ask', message: msg, semantic: true});
      const a = r.history.at(-1).plan.adapter;
      if (a && forgottenSet.has(a.sourceId)) statefulGhostCitations++;
    }
  }
  assert.equal(statefulGhostCitations, 0);
  const postForgetState = await d({type: 'load'});
  app.close();

  // Compare against a clean stateful instance that NEVER saw lessons 0, 12, 24!
  const cleanApp = await start213({memory: new Map(), sidecar: new Map(), encode: enc});
  for (let i = 0; i < 25; i++) {
    if (i === 0 || i === 12 || i === 24) continue;
    await cleanApp.dispatch({type: 'lesson', lesson: {phrase: blindRet[i].lesson, primary: blindRet[i].action}});
  }
  const cleanAudit = await cleanApp.dispatch({type: 'indexAudit'});
  const cleanState = await cleanApp.dispatch({type: 'load'});
  const ridgeNormDiff = Math.abs(postForgetState.learning.norm - cleanState.learning.norm);
  assert.ok(ridgeNormDiff < 1e-11, `Expected Continual ridge norm exact match after forgetLesson (diff=${ridgeNormDiff})`);
  assert.equal(postForgetState.learning.active, cleanState.learning.active);
  const stripIds = a => ({
    ...a,
    entries: a.entries.map(e => ({
      ...e, id: '<id>',
      posVecs: e.posVecs.map(v => ({...v, k: '<k>'})),
      negVecs: e.negVecs.map(v => ({...v, k: '<k>'}))
    }))
  });
  assert.deepEqual(stripIds(postForgetAudit), stripIds(cleanAudit));
  cleanApp.close();

  return {
    n1000DeleteCheck: {
      deletedPositions: [1, 500, 1000],
      remainingLessons: auditMut.activeLessons,
      tailNonZeroBytes: auditMut.tailNonZero,
      exactMatchWithNeverSeenControl: true,
      ghostShortlistHits: ghostHits,
      auditDigest: shaText(JSON.stringify(auditMut)).slice(0, 16)
    },
    statefulLifecycleCheck: {
      initialLessons: 25,
      changeAndUndoExactRestored: true,
      restartDigestMatch: postRestartDigest === preRestartDigest,
      forgottenPositions: [1, 13, 25],
      remainingLessons: postForgetState.lessons.length,
      tailNonZeroBytes: postForgetAudit.tailNonZero,
      statefulGhostCitations,
      ridgeWeightNormMatch: ridgeNormDiff < 1e-11,
      exactMatchWithCleanControl: true
    },
    timing: {
      build1000IndexMs: +build1000Ms.toFixed(2),
      delete3LessonsMs: +delete3Ms.toFixed(3)
    }
  };
}

// =====================================================================
// MAIN ENTRY POINT
// =====================================================================
async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has('--lock')) {
    const lock = computeLock();
    fs.writeFileSync(LOCK_PATH, JSON.stringify(lock, null, 2) + '\n');
    console.log(`Sealed eval/lock.json (${Object.keys(lock.digests).length} file digests, codeSig=${lock.codeSig}).`);
    return;
  }

  const verifyMode = args.has('--verify');
  const lock = verifyLock();
  console.log(`Verified eval/lock.json (${Object.keys(lock.digests).length} digests intact).`);

  // Cache/load embeddings cleanly (collision-safe SHA-256 cache under runs/)
  const blindRetPath = path.join(LAB213, 'eval/blind_retention.json');
  const blindFbPath = path.join(LAB213, 'eval/blind_feedback.json');
  const distPath = path.join(LAB213, 'eval/distractors.json');
  const enc = embed.encoderFor(blindRetPath, blindFbPath, distPath);

  const blindRet = JSON.parse(fs.readFileSync(blindRetPath, 'utf8'));
  const blindFb = JSON.parse(fs.readFileSync(blindFbPath, 'utf8'));
  const distractors = JSON.parse(fs.readFileSync(distPath, 'utf8'));

  const study1A = runStudy1A(blindRet, distractors, enc);
  const study1B = runStudy1B(blindRet, distractors, enc);
  const study1C = runStudy1C(blindRet, distractors, enc);
  const study1D = runStudy1D(blindRet, distractors, enc);
  const study2 = runStudy2(blindFb, distractors, enc);
  const study3 = await runStudy3(blindRet, distractors, enc);

  // Separate strictly deterministic results (verified via deepEqual) from wall-clock timing
  const deterministicSummary = {
    version: '2.13',
    protocol: lock.protocol,
    codeSig: lock.codeSig,
    params: lock.params,
    digests: {
      blind_retention: lock.digests['2.13/eval/blind_retention.json'],
      blind_feedback: lock.digests['2.13/eval/blind_feedback.json'],
      distractors: lock.digests['2.13/eval/distractors.json']
    },
    study1A: {
      checkpoints: study1A.checkpoints,
      comparisons1000: study1A.comparisons1000,
      memory: study1A.memory
    },
    study1B,
    study1C,
    study1D: {kSweep: study1D.kSweep},
    study2: {
      isolated: study2.isolated,
      pool300: study2.pool300,
      locality: study2.locality,
      exposedTransfer29Reference: study2.exposedTransfer29Reference
    },
    study3: {
      n1000DeleteCheck: study3.n1000DeleteCheck,
      statefulLifecycleCheck: study3.statefulLifecycleCheck
    }
  };

  const timingReport = {
    environment: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      cpu: os.cpus()[0]?.model || 'unknown'
    },
    study1A: study1A.timing,
    study1D_kTiming: study1D.kTiming,
    study1D_coldLru80: study1D.coldLru80,
    study3: study3.timing
  };

  const tracesReport = {
    retention_n1000_order_a: study1A.representativeTraces,
    feedback_25families: study2.feedbackTraces
  };

  const summaryPath = path.join(RESULTS_DIR, 'summary213.json');
  const timingPath = path.join(RESULTS_DIR, 'timing213.json');
  const tracesPath = path.join(RESULTS_DIR, 'traces213.json');

  if (verifyMode) {
    const savedSummary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
    assert.deepEqual(deterministicSummary, savedSummary, 'Deterministic summary213.json mismatch!');
    const savedTraces = JSON.parse(fs.readFileSync(tracesPath, 'utf8'));
    assert.deepEqual(tracesReport, savedTraces, 'Deterministic traces213.json mismatch!');
    // Sanity check latency advantage holds on rerun
    assert.ok(
      timingReport.study1A[1000].shortlist_213.medianMs < timingReport.study1A[1000].full_scan.medianMs / 5,
      `Expected shortlist_213 (${timingReport.study1A[1000].shortlist_213.medianMs}ms) to be >5x faster than full_scan (${timingReport.study1A[1000].full_scan.medianMs}ms)`
    );
    console.log('\n[VERIFY PASSED] Exact match on all deterministic metrics, CIs, memory bytes, traces & zero-ghost audits.');
  } else {
    fs.mkdirSync(RESULTS_DIR, {recursive: true});
    fs.writeFileSync(summaryPath, JSON.stringify(deterministicSummary, null, 2) + '\n');
    fs.writeFileSync(timingPath, JSON.stringify(timingReport, null, 2) + '\n');
    fs.writeFileSync(tracesPath, JSON.stringify(tracesReport, null, 2) + '\n');
    console.log('\nWrote results/summary213.json, results/timing213.json, results/traces213.json.');
  }

  // Concise console readout of key locked numbers
  console.log('\n=== KEY LOCKED METRICS (N = 1,000, 40 blind families x 3 orders = 120) ===');
  for (const st of [...STRATEGIES, 'full_scan_uncalibrated']) {
    const r = deterministicSummary.study1A.checkpoints[1000][st];
    const t = timingReport.study1A[1000][st];
    console.log(
      st.padEnd(23),
      `cand=${String(r.paraCand).padStart(3)}/${r.paraDen} (${r.paraCandRate.toFixed(1)}%)`,
      `cond=${r.condRankRate.toFixed(1)}%`,
      `exact=${r.exactCorrect}/${r.targets}`,
      `para=${r.paraCorrect}/${r.paraDen} (${r.paraRate.toFixed(1)}%)`,
      `FP=${r.totalFP}/${r.negDen} (foil:${r.foilFP},unrel:${r.unrelatedFP})`,
      `med=${t.medianMs.toFixed(2)}ms p95=${t.p95Ms.toFixed(2)}ms`
    );
  }
  console.log('\n=== 12 -> 13 EARLIEST-LESSON CLIFF (40 blind families x 3 orders = 120) ===');
  for (const cp of [12, 13]) {
    for (const st of ['recent_12', 'shortlist_213', 'full_scan']) {
      const r = deterministicSummary.study1B.checkpoints[cp][st];
      console.log(`N=${cp} ${st.padEnd(14)} cand=${r.paraCand}/${r.paraDen} (${r.paraCandRate.toFixed(1)}%) para=${r.paraCorrect}/${r.paraDen} (${r.paraRate.toFixed(1)}%) FP=${r.fp}/${r.negDen}`);
    }
  }
  console.log('\n=== STUDY 2: POSITIVE-ONLY vs PAIRED POS+NEG (25 blind families) ===');
  for (const label of ['isolated', 'pool300']) {
    console.log(`-- ${label} --`);
    for (const mode of ['pos_only', 'paired_pos_neg']) {
      console.log(' ', mode.padEnd(15), deterministicSummary.study2[label][mode].map(r => `n=${r.n}: pos=${r.testPosOk}/${r.testPosDen} foilFP=${r.testFoilFP}/${r.testFoilDen}`).join(' | '));
    }
  }
  console.log('Locality (scoped213):', {
    fixedFPs: `${study2.locality.scoped213.targetFixedFPs}/${study2.locality.scoped213.targetBaselineFPs}`,
    collateralLost: study2.locality.scoped213.siblingTotalCollateralDamage,
    newSiblingFPs: study2.locality.scoped213.siblingNewFPs
  });
  console.log('Locality (globalPoolAblation):', {
    fixedFPs: `${study2.locality.globalPoolAblation.targetFixedFPs}/${study2.locality.globalPoolAblation.targetBaselineFPs}`,
    collateralLost: study2.locality.globalPoolAblation.siblingTotalCollateralDamage,
    newSiblingFPs: study2.locality.globalPoolAblation.siblingNewFPs
  });
}

main().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
