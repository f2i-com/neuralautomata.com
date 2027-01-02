'use strict';
// Deterministic pure-Node.js local pair verifier trainer for Language NCA 2.11.
// Zero external dependencies (no PyTorch/NumPy/network). Uses frozen 2.9 MiniLM embeddings.
// Trains ONLY on open training splits (2.9 train + social + source + 2.11 train_openworld).
// Selects architecture, hyperparameters, and operating thresholds strictly on the expanded
// 88-family open validation split (2.9 validation [28] + 2.10 dev [20] + 2.11 val211 [40]).
// NEVER opens 2.9 holdout, 2.10 reserve, or 2.11 blind reserve!
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');

const LAB211 = path.resolve(__dirname, '..');
const LAB29 = path.resolve(LAB211, '../language-nca-2.9');
const LAB210 = path.resolve(LAB211, '../language-nca-2.10');

// Load frozen 2.9 foundation + 2.11 pair extractor
for (const mod of [
  'vectors.js', 'continual.js', 'contrast-weights.js', 'contrast.js',
  'context-weights.js', 'context.js', 'pair-weights.js', 'pair.js'
]) {
  require(path.join(LAB29, 'chat', mod));
}
require(path.join(LAB211, 'chat/pair211.js'));
const {load} = require(path.join(LAB211, 'eval/embed211.cjs'));

const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randn(rng) {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// Build pairs from datasets (NO reserve/holdout files ever touched!)
function buildStandardPairs(filePath, {sliceSource = false, includeHighOverlap = false, isVal = false} = {}) {
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const enc = load(filePath);
  const out = [];
  let idx = 0;
  for (const r of data) {
    if (sliceSource && idx++ % 10 >= 2) continue;
    const lesson = r.lesson || r.lessons[0];
    const x = enc.get(lesson);
    if (!x) continue;
    const probes = [];
    if (sliceSource) {
      for (const [k, txt] of [
        ['near', r.probes.near], ['far', r.probes.distant],
        ['opposite', r.probes.contrast], ['related', r.probes.reversal],
        ['unrelated', r.probes.unrelated]
      ]) if (txt) probes.push([k, txt, k === 'near' || k === 'far' ? 1 : 0, false]);
    } else if (r.context !== undefined) {
      // Dev/Val schema (2.10 dev.json, 2.11 val211.json)
      probes.push(['near', r.near, 1, false]);
      probes.push(['far', r.far, 1, false]);
      probes.push(['opposite', r.opposite, 0, false]);
      probes.push(['context', r.context, 0, !!r.sameSituation]);
      probes.push(['unrelated', r.unrelated, 0, false]);
    } else {
      // 2.9 train/social/validation or 2.11 train_openworld schema
      probes.push(['near', r.near, 1, false]);
      probes.push(['far', r.far, 1, false]);
      if (includeHighOverlap && r.highOverlap) probes.push(['highOverlap', r.highOverlap, 1, true]);
      probes.push(['opposite', r.opposite, 0, false]);
      if (r.related) probes.push(['related', r.related, 0, false]);
      const j = data.indexOf(r);
      for (const k of [3, 7]) {
        const oth = data[(j + k) % data.length].lesson;
        if (oth && oth !== lesson) probes.push(['other' + k, oth, 0, false]);
      }
    }
    for (const [kind, text, y, sameSit] of probes) {
      const yEnc = enc.get(text);
      if (!yEnc) continue;
      const f211 = ChatPair211.features211(lesson, text, x, yEnc);
      assert.ok(f211.every(Number.isFinite), `Non-finite feature in ${filePath} ${kind}`);
      const f29 = ChatPair211.features29(lesson, text, x, yEnc);
      const score29 = ChatPair211.predict29(f29, PairWeights);
      const insp = ChatPair211.inspect(lesson, text);
      const ctx = ChatPair211.extractPairContext(lesson, text, x, yEnc);
      out.push({
        source: path.basename(filePath),
        kind, y, sameSit,
        eventVeto: insp.eventVeto,
        prefVeto: insp.preferenceVeto,
        timeChanged: insp.timeChanged,
        f: f211,
        score29,
        cosine: f211[0],
        dice: ChatPair211.lex(lesson, text),
        u: x.vector, v: yEnc.vector,
        uDiff: ctx.uDiff, vDiff: ctx.vDiff,
        bothDiff: ctx.lDiff.length > 0 && ctx.rDiff.length > 0
      });
    }
  }
  return out;
}

// Compute low-rank semantic contrast directions from training pairs (positive vs opposite diff vectors)
// using strongly regularized contrastive logistic/difference projections on 384-d MiniLM vectors.
function learnLowRankProj(trainRows, rank, seed, epochs = 120, lr = 0.04, wd = 0.25) {
  if (rank <= 0) return [];
  const D = 384;
  // Focus on hard pairs (positives + opposites + related, skipping trivial unrelateds)
  const hard = trainRows.filter(r => r.y === 1 || r.kind === 'opposite' || r.kind === 'related');
  const rng = makeRng(seed);
  const W = Array.from({length: rank}, () => {
    const row = new Float64Array(D);
    for (let j = 0; j < D; j++) row[j] = randn(rng) * 0.04;
    return row;
  });
  // Contrastive loss: for positive pairs, minimize sum_k (w_k.(u-v))^2 + (w_k.(uD-vD))^2;
  // for opposite/related pairs, push margin on L2 norm ||W(u-v)|| + ||W(uD-vD)||!
  // Plus soft orthogonality penalty across rows of W.
  const m = Array.from({length: rank}, () => new Float64Array(D));
  const v = Array.from({length: rank}, () => new Float64Array(D));
  const b1 = 0.9, b2 = 0.999, eps = 1e-8;
  const N = hard.length;

  for (let ep = 1; ep <= epochs; ep++) {
    const g = Array.from({length: rank}, () => new Float64Array(D));
    for (const r of hard) {
      const weight = r.kind === 'opposite' ? 2.0 : 1.0;
      // Compute squared distance in projected space for sentence and residual
      const ds = new Float64Array(rank), dd = new Float64Array(rank);
      let distSq = 0;
      for (let k = 0; k < rank; k++) {
        const wk = W[k];
        let s1 = 0, s2 = 0;
        for (let j = 0; j < D; j++) {
          s1 += wk[j] * (r.u[j] - r.v[j]);
          if (r.bothDiff) s2 += wk[j] * (r.uDiff[j] - r.vDiff[j]);
        }
        ds[k] = s1; dd[k] = s2;
        distSq += s1 * s1 + 0.7 * s2 * s2;
      }
      // Logistic loss on distSq vs threshold margin = 0.6:
      // y=1 wants small distSq; y=0 wants large distSq
      const logit = 2.5 * (0.5 - distSq);
      const prob = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, logit))));
      // dLoss/d(distSq) = -2.5 * (prob - y) * weight / N
      const dDist = -2.5 * (prob - r.y) * weight / N;
      for (let k = 0; k < rank; k++) {
        const gk = g[k];
        const c1 = dDist * 2 * ds[k];
        const c2 = r.bothDiff ? dDist * 1.4 * dd[k] : 0;
        for (let j = 0; j < D; j++) {
          gk[j] += c1 * (r.u[j] - r.v[j]) + c2 * (r.uDiff[j] - r.vDiff[j]);
        }
      }
    }
    // Orthogonality regularization across rows
    for (let k = 0; k < rank; k++) {
      for (let l = 0; l < rank; l++) {
        if (k === l) continue;
        let dp = 0;
        for (let j = 0; j < D; j++) dp += W[k][j] * W[l][j];
        for (let j = 0; j < D; j++) g[k][j] += 0.08 * dp * W[l][j];
      }
    }
    const bc1 = 1 - Math.pow(b1, ep), bc2 = 1 - Math.pow(b2, ep);
    for (let k = 0; k < rank; k++) {
      for (let j = 0; j < D; j++) {
        const grad = g[k][j];
        m[k][j] = b1 * m[k][j] + (1 - b1) * grad;
        v[k][j] = b2 * v[k][j] + (1 - b2) * grad * grad;
        const mh = m[k][j] / bc1, vh = v[k][j] / bc2;
        W[k][j] = W[k][j] * (1 - lr * wd) - lr * mh / (Math.sqrt(vh) + eps);
      }
    }
  }
  // Unit-normalize each projection vector cleanly
  return W.map(row => {
    let n = 0;
    for (let j = 0; j < D; j++) n += row[j] * row[j];
    const sc = 1 / (Math.sqrt(n) || 1);
    return Array.from(row, x => +((x * sc).toFixed(6)));
  });
}

function projectRow(r, proj) {
  if (!proj || !proj.length) return r.f;
  const extra = [];
  for (const w of proj) {
    let pa = 0, pb = 0, da = 0, db = 0;
    for (let j = 0; j < 384; j++) {
      pa += r.u[j] * w[j]; pb += r.v[j] * w[j];
      if (r.bothDiff) { da += r.uDiff[j] * w[j]; db += r.vDiff[j] * w[j]; }
    }
    extra.push(Math.abs(pa - pb), pa * pb);
    if (r.bothDiff) extra.push(Math.abs(da - db), da * db);
    else extra.push(0, pa * pb);
  }
  return r.f.concat(extra);
}

function computeNorm(X) {
  const N = X.length, F = X[0].length;
  const mean = new Array(F).fill(0), sd = new Array(F).fill(0);
  for (let i = 0; i < N; i++) for (let j = 0; j < F; j++) mean[j] += X[i][j];
  for (let j = 0; j < F; j++) mean[j] /= N;
  for (let i = 0; i < N; i++) for (let j = 0; j < F; j++) { const d = X[i][j] - mean[j]; sd[j] += d * d; }
  for (let j = 0; j < F; j++) sd[j] = Math.max(0.08, Math.sqrt(sd[j] / Math.max(1, N - 1)));
  return {mean, sd};
}

function applyNorm(X, mean, sd) {
  return X.map(row => row.map((v, j) => Math.max(-4, Math.min(4, (v - mean[j]) / sd[j]))));
}

// Train a single deterministic MLP head (F -> H -> 1) with AdamW
function trainHead(Xn, y, weights, H, seed, epochs, lr, wd) {
  const N = Xn.length, F = Xn[0].length;
  const rng = makeRng(seed);
  const scale1 = 1 / Math.sqrt(F), scale2 = 1 / Math.sqrt(H);
  const W1 = Array.from({length: H}, () => Float64Array.from({length: F}, () => randn(rng) * scale1));
  const b1 = new Float64Array(H);
  const W2 = Float64Array.from({length: H}, () => randn(rng) * scale2);
  let b2 = 0;

  // AdamW states
  const mW1 = Array.from({length: H}, () => new Float64Array(F));
  const vW1 = Array.from({length: H}, () => new Float64Array(F));
  const mb1 = new Float64Array(H), vb1 = new Float64Array(H);
  const mW2 = new Float64Array(H), vW2 = new Float64Array(H);
  let mb2 = 0, vb2 = 0;

  const beta1 = 0.9, beta2 = 0.999, eps = 1e-8;
  const wSum = weights.reduce((s, x) => s + x, 0);
  const hidden = new Float64Array(H);

  for (let ep = 1; ep <= epochs; ep++) {
    const gW1 = Array.from({length: H}, () => new Float64Array(F));
    const gb1 = new Float64Array(H);
    const gW2 = new Float64Array(H);
    let gb2 = 0;

    for (let i = 0; i < N; i++) {
      const xi = Xn[i];
      let logit = b2;
      for (let h = 0; h < H; h++) {
        let s = b1[h];
        const row = W1[h];
        for (let j = 0; j < F; j++) s += row[j] * xi[j];
        const a = Math.tanh(s);
        hidden[h] = a;
        logit += a * W2[h];
      }
      const prob = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, logit))));
      const dLogit = (prob - y[i]) * weights[i] / wSum;
      gb2 += dLogit;
      for (let h = 0; h < H; h++) {
        gW2[h] += dLogit * hidden[h];
        const dH = dLogit * W2[h] * (1 - hidden[h] * hidden[h]);
        gb1[h] += dH;
        const gRow = gW1[h];
        for (let j = 0; j < F; j++) gRow[j] += dH * xi[j];
      }
    }

    const bc1 = 1 - Math.pow(beta1, ep), bc2 = 1 - Math.pow(beta2, ep);
    for (let h = 0; h < H; h++) {
      for (let j = 0; j < F; j++) {
        const g = gW1[h][j];
        mW1[h][j] = beta1 * mW1[h][j] + (1 - beta1) * g;
        vW1[h][j] = beta2 * vW1[h][j] + (1 - beta2) * g * g;
        W1[h][j] = W1[h][j] * (1 - lr * wd) - lr * (mW1[h][j] / bc1) / (Math.sqrt(vW1[h][j] / bc2) + eps);
      }
      {
        const g = gb1[h];
        mb1[h] = beta1 * mb1[h] + (1 - beta1) * g;
        vb1[h] = beta2 * vb1[h] + (1 - beta2) * g * g;
        b1[h] -= lr * (mb1[h] / bc1) / (Math.sqrt(vb1[h] / bc2) + eps);
      }
      {
        const g = gW2[h];
        mW2[h] = beta1 * mW2[h] + (1 - beta1) * g;
        vW2[h] = beta2 * vW2[h] + (1 - beta2) * g * g;
        W2[h] = W2[h] * (1 - lr * wd) - lr * (mW2[h] / bc1) / (Math.sqrt(vW2[h] / bc2) + eps);
      }
    }
    mb2 = beta1 * mb2 + (1 - beta1) * gb2;
    vb2 = beta2 * vb2 + (1 - beta2) * gb2 * gb2;
    b2 -= lr * (mb2 / bc1) / (Math.sqrt(vb2 / bc2) + eps);
  }

  return {
    w: W1.map(r => Array.from(r, x => +x.toFixed(6))),
    b: Array.from(b1, x => +x.toFixed(6)),
    out: Array.from(W2, x => +x.toFixed(6)),
    bias: +b2.toFixed(6)
  };
}

function evalEnsemble(Xn, heads) {
  return Xn.map(xi => {
    let sum = 0;
    for (const h of heads) {
      let logit = h.bias;
      for (let i = 0; i < h.w.length; i++) {
        let s = h.b[i];
        const row = h.w[i];
        for (let j = 0; j < row.length; j++) s += row[j] * xi[j];
        logit += Math.tanh(s) * h.out[i];
      }
      sum += 1 / (1 + Math.exp(-logit));
    }
    return sum / heads.length;
  });
}

function evalValidation(scores, valRows) {
  const curve = (maskFn) => {
    const out = [];
    for (let t = 20; t <= 99; t++) {
      const thr = t / 100;
      let tp = 0, fp = 0, far = 0, tsPos = 0, unvetoedOppFP = 0;
      for (let i = 0; i < valRows.length; i++) {
        const r = valRows[i];
        const ok = maskFn(r) && scores[i] >= thr;
        if (ok) {
          if (r.y === 1) { tp++; if (r.kind === 'far') far++; }
          else { fp++; if (r.kind === 'opposite' && !r.eventVeto) unvetoedOppFP++; }
        }
        if (r.sameSit && !r.prefVeto && scores[i] >= thr) tsPos++;
      }
      out.push({threshold: thr, tp, fp, far, tsPos, unvetoedOppFP});
    }
    return out;
  };
  const cHead = curve(r => !r.eventVeto);
  const cRaw = curve(() => true);

  const pickZeroFP = rows => {
    const z = rows.filter(r => r.fp === 0);
    if (!z.length) return {threshold: 0.99, tp: 0, fp: 0, far: 0, tsPos: 0};
    // Pick threshold maximizing TP (tiebreak far, then tsPos, then HIGHER threshold for safety margin!)
    return z.reduce((best, cur) => {
      if (cur.tp > best.tp) return cur;
      if (cur.tp < best.tp) return best;
      if (cur.far > best.far) return cur;
      if (cur.far < best.far) return best;
      if (cur.tsPos > best.tsPos) return cur;
      if (cur.tsPos < best.tsPos) return best;
      // Same validation TP/far/tsPos -> prefer moderate midpoint/higher margin threshold!
      return cur.threshold > best.threshold ? cur : best;
    });
  };
  const bestHead = pickZeroFP(cHead);
  const bestRaw = pickZeroFP(cRaw);
  const at054 = cHead.find(r => Math.abs(r.threshold - 0.54) < 1e-6);

  // Calibrated cutoff: add small safety margin (+0.04 above lowest 0-FP threshold if still 0 FP and high TP)
  // Actually, pickZeroFP already picked the HIGHEST threshold achieving max TP at 0 FP!
  // Let's also compute highPrecision cutoff = highest threshold retaining >= 80% of bestHead.tp (or min 0.78).
  const targetHP = Math.floor(bestHead.tp * 0.80);
  const hpCandidates = cHead.filter(r => r.fp === 0 && r.threshold >= Math.max(0.75, bestHead.threshold + 0.08) && r.tp >= targetHP);
  const bestHP = hpCandidates.length
    ? hpCandidates[Math.floor(hpCandidates.length / 2)]
    : cHead.find(r => Math.abs(r.threshold - Math.min(0.92, Math.max(0.80, +(bestHead.threshold + 0.12).toFixed(2)))) < 1e-6) || bestHead;

  // Compute unvetoed open-world opposite separation (AUC between y=1 unvetoed vs y=0 unvetoed opposite)
  const posScores = [], oppScores = [];
  for (let i = 0; i < valRows.length; i++) {
    const r = valRows[i];
    if (r.y === 1 && !r.eventVeto) posScores.push(scores[i]);
    if (r.kind === 'opposite' && !r.eventVeto) oppScores.push(scores[i]);
  }
  let wins = 0;
  for (const p of posScores) for (const o of oppScores) wins += p > o ? 1 : p === o ? 0.5 : 0;
  const oppAuc = posScores.length && oppScores.length ? +(wins / (posScores.length * oppScores.length)).toFixed(4) : 1;

  return {bestHead, bestHP, at054, bestRaw, oppAuc, posUnvetoedN: posScores.length, oppUnvetoedN: oppScores.length, curves: {head: cHead, raw: cRaw}};
}

function main() {
  const t0 = performance.now();
  const train29 = buildStandardPairs(path.join(LAB29, 'meaning/train.json'));
  const social29 = buildStandardPairs(path.join(LAB29, 'meaning/social.json'));
  const source29 = buildStandardPairs(path.join(LAB29, 'meaning/source.json'), {sliceSource: true});
  const open211 = buildStandardPairs(path.join(LAB211, 'meaning/train_openworld.json'), {includeHighOverlap: true});

  const val29 = buildStandardPairs(path.join(LAB29, 'meaning/validation.json'), {isVal: true});
  const dev210 = buildStandardPairs(path.join(LAB210, 'eval/dev.json'), {isVal: true});
  const val211 = buildStandardPairs(path.join(LAB211, 'eval/val211.json'), {isVal: true});

  const valRows = [...val29, ...dev210, ...val211];
  const valPosN = valRows.filter(r => r.y === 1).length;
  const valNegN = valRows.filter(r => r.y === 0).length;
  const valTsN = valRows.filter(r => r.sameSit).length;
  console.log(`Loaded open splits: train29=${train29.length}, social29=${social29.length}, source29=${source29.length}, open211=${open211.length}`);
  console.log(`Expanded validation (88 families): total=${valRows.length} (pos=${valPosN}, neg=${valNegN}, timeShift=${valTsN})`);

  // Baseline: Frozen 2.9 MLP on expanded 88-family validation split
  const base29Eval = evalValidation(valRows.map(r => r.score29), valRows);
  console.log('Frozen 2.9 MLP on 88-family val:', {
    at054: base29Eval.at054,
    bestZeroFP: base29Eval.bestHead,
    oppAuc: base29Eval.oppAuc,
    unvetoedOppN: base29Eval.oppUnvetoedN
  });

  // Candidate grid — strictly evaluated on 88-family validation split (with class-balanced positive/negative loss!)
  const seeds = [11, 23, 47];
  const trainAll = [...train29, ...social29, ...open211];
  const trainWithSource = [...trainAll, ...source29];
  const configs = [
    {name: 'mlp28_h12_bal', rows: trainAll, rank: 0, H: 12, epochs: 120, lr: 0.024, wd: 0.06, oppW: 2.2, bal: true},
    {name: 'mlp28_h16_bal', rows: trainAll, rank: 0, H: 16, epochs: 140, lr: 0.022, wd: 0.08, oppW: 2.5, bal: true},
    {name: 'mlp28_h12_wd10_bal', rows: trainAll, rank: 0, H: 12, epochs: 150, lr: 0.020, wd: 0.10, oppW: 2.5, bal: true},
    {name: 'mlp28_h16_src_bal', rows: trainWithSource, rank: 0, H: 16, epochs: 140, lr: 0.022, wd: 0.08, oppW: 2.4, bal: true},
    {name: 'mlp28_h12_unbal', rows: trainAll, rank: 0, H: 12, epochs: 120, lr: 0.025, wd: 0.06, oppW: 2.0, bal: false},
    {name: 'mlp28_proj4_bal', rows: trainAll, rank: 4, H: 16, epochs: 140, lr: 0.020, wd: 0.10, oppW: 2.4, bal: true}
  ];

  const candidates = [];
  for (const cfg of configs) {
    const proj = cfg.rank > 0 ? learnLowRankProj(cfg.rows, cfg.rank, 101) : [];
    const XtrRaw = cfg.rows.map(r => projectRow(r, proj));
    const XvaRaw = valRows.map(r => projectRow(r, proj));
    const yTr = cfg.rows.map(r => r.y);
    let wTr = cfg.rows.map(r => {
      if (r.y === 1) return r.kind === 'highOverlap' ? 1.2 : 1.0;
      if (r.kind === 'opposite') return cfg.oppW;
      if (r.kind === 'related') return 1.2;
      return 0.5;
    });
    if (cfg.bal) {
      let posW = 0, negW = 0;
      for (let i = 0; i < yTr.length; i++) { if (yTr[i] === 1) posW += wTr[i]; else negW += wTr[i]; }
      const scale = negW / (posW || 1);
      wTr = wTr.map((w, i) => yTr[i] === 1 ? w * scale : w);
    }
    const {mean, sd} = computeNorm(XtrRaw);
    const Xtr = applyNorm(XtrRaw, mean, sd);
    const Xva = applyNorm(XvaRaw, mean, sd);

    const heads = seeds.map(seed => trainHead(Xtr, yTr, wTr, cfg.H, seed, cfg.epochs, cfg.lr, cfg.wd));
    const valScores = evalEnsemble(Xva, heads);
    const ev = evalValidation(valScores, valRows);
    const F = XtrRaw[0].length;
    const mlpParams = seeds.length * (F * cfg.H + cfg.H + cfg.H + 1);
    const projParams = proj.length * 384;
    const totalParams = mlpParams + projParams;

    console.log(
      cfg.name.padEnd(22),
      `params=${String(totalParams).padStart(4)}`,
      `0-FP: TP=${ev.bestHead.tp}/${valPosN} far=${ev.bestHead.far} ts=${ev.bestHead.tsPos}/${valTsN} thr=${ev.bestHead.threshold.toFixed(2)}`,
      `| @0.54: ${ev.at054.tp}/${ev.at054.fp}`,
      `| raw0FP=${ev.bestRaw.tp}`,
      `| oppAUC=${ev.oppAuc}`
    );

    const model = {
      version: '2.11',
      name: cfg.name,
      featureNames: ChatPair211.FEATURE_NAMES,
      mean: mean.map(x => +x.toFixed(6)),
      sd: sd.map(x => +x.toFixed(6)),
      ...(proj.length ? {proj} : {}),
      heads,
      cutoffs: {
        head: ev.bestHead.threshold,
        highPrecision: ev.bestHP.threshold,
        head054: 0.54,
        raw: ev.bestRaw.threshold
      },
      meta: {
        seeds, epochs: cfg.epochs, hidden: cfg.H, rank: cfg.rank,
        mlpParams, projParams, totalParams,
        trainPairs: cfg.rows.length, valFamilies: 88, valPairs: valRows.length
      }
    };
    candidates.push({cfg, model, ev});
  }

  // Model selection strictly on expanded 88-family validation split:
  // Maximize (0-FP TP + 0.5 * 0-FP timeShift TP + 10 * oppAuc), preferring simpler models on ties!
  const scoreCand = c => c.ev.bestHead.tp + 0.5 * c.ev.bestHead.tsPos + 12 * c.ev.oppAuc + 0.15 * c.ev.bestRaw.tp - 0.0002 * c.model.meta.totalParams;
  candidates.sort((a, b) => scoreCand(b) - scoreCand(a));
  const best = candidates[0];
  console.log('\nSelected 2.11 Verifier:', best.cfg.name, 'params=', best.model.meta.totalParams, 'cutoffs=', best.model.cutoffs);
  console.log('Selected val 0-FP:', best.ev.bestHead, 'highPrecision:', best.ev.bestHP, 'raw0FP:', best.ev.bestRaw, 'oppAUC:', best.ev.oppAuc);

  const weightsText = 'globalThis.PairWeights211=' + JSON.stringify(best.model) + ';\n';
  const weightsPath = path.join(LAB211, 'chat/pair-weights211.js');
  const fitReport = {
    selected: best.cfg.name,
    weightsSha256: sha(weightsText),
    weightsBytes: Buffer.byteLength(weightsText),
    seconds: +((performance.now() - t0) / 1000).toFixed(2),
    valFamilies: 88, valPairs: valRows.length, valPosN, valNegN, valTsN,
    frozen29OnVal: {
      at054: base29Eval.at054,
      bestZeroFP: base29Eval.bestHead,
      bestRawZeroFP: base29Eval.bestRaw,
      oppAuc: base29Eval.oppAuc
    },
    candidates: candidates.map(c => ({
      name: c.cfg.name,
      params: c.model.meta.totalParams,
      cutoffs: c.model.cutoffs,
      bestHead: c.ev.bestHead,
      bestHP: c.ev.bestHP,
      at054: c.ev.at054,
      bestRaw: c.ev.bestRaw,
      oppAuc: c.ev.oppAuc,
      selectionScore: +scoreCand(c).toFixed(4)
    })),
    selectedCurves: best.ev.curves
  };

  if (process.argv.includes('--verify')) {
    const existing = fs.readFileSync(weightsPath, 'utf8');
    assert.equal(sha(weightsText), sha(existing), 'Trained pair-weights211.js SHA-256 mismatch on --verify!');
    console.log('train211.cjs --verify PASSED (exact bit-for-bit reproducible weights, SHA-256:', sha(weightsText).slice(0, 16) + ')');
  } else {
    fs.writeFileSync(weightsPath, weightsText);
    fs.writeFileSync(path.join(LAB211, 'meaning/fit211.json'), JSON.stringify(fitReport, null, 2) + '\n');
    console.log('Wrote chat/pair-weights211.js (' + weightsText.length + ' bytes, SHA-256 ' + sha(weightsText).slice(0, 16) + ')');
  }
}

main();
