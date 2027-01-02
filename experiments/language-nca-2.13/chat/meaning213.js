// Language NCA 2.13: Two-Stage Indexed Shortlist Matcher + Contrastive Negative-Memory Guard.
// Keeps frozen 2.9 MiniLM (384-d), frozen 723-parameter pair MLP, operating cutoff (0.54),
// competing-lesson margin (0.09), and 2.10 comparative event/preference guards unchanged.
// Adds:
//  1) Stage-1 Index213 top-K shortlist retrieval (eliminating the 12 -> 13 recency cliff),
//  2) Stage-2 semantic cosine floor (0.58, calibrated on open 2.9 validation p10 = 0.588) +
//     cosine-anchored ranking (0.5 * mlp + 0.5 * cosine) to prevent scale-induced extreme-value
//     distractor collisions at N = 1,000,
//  3) Strictly lesson-scoped contrastive negative-memory margin (0.09 in both cosine & rank space)
//     to prevent positive-only lesson broadening with zero collateral damage on sibling lessons.
(function(root) {
'use strict';

const {simple, features, inspect, predict} = ChatPair210;
const limit12 = 12;
const margin = 0.09;
const defaultCutoff = PairWeights.cutoffs.head; // 0.54 (frozen from 2.9/2.10)
const defaultMinCosine = 0.58; // calibrated on open 2.9 validation.json (p10 = 0.588)
const defaultCosGapBypass = 0.08; // clear cosine separation when competing candidate also fires
const blank = () => ({score: 0, cosine: 0, dice: 0});
const tooLong = 'Use a shorter phrase (at most 62 word pieces).';

// Structural vetoes that indicate two statements describe OPPOSITE realization/polarity
// (so a rejected negative foil cannot falsely veto a valid opposite-polarity positive!).
const OPPOSITE_VETOES = new Set([
  'Negated event contradiction',
  'Polarity changed',
  'Conflicting event',
  'Cancelled or retracted event',
  'Event avoided or counterfactual',
  'Event discontinued or changed',
  'Changed state'
]);

function compare(lessonPhrase, text, encode = ChatContext.encode, options = {}) {
  const scope = options.scope === 'situation' ? 'situation' : 'event';
  const cutoff = options.cutoff ?? defaultCutoff;
  const a = encode(lessonPhrase), b = encode(text);
  if (!a || !b) {
    return {
      ...blank(), scope, cutoff,
      veto: tooLong, eventVeto: tooLong, preferenceVeto: tooLong,
      timeChanged: false, eventMatch: false, preferenceMatch: false
    };
  }
  const f = features(lessonPhrase, text, a, b);
  const score = predict(f, PairWeights);
  const check = options.checks === false
    ? {eventVeto: null, preferenceVeto: null, timeChanged: false, sharedVeto: null}
    : inspect(lessonPhrase, text);
  const veto = scope === 'situation' ? check.preferenceVeto : check.eventVeto;
  return {
    score, cosine: f[0], dice: f[1], scope, cutoff,
    veto,
    eventVeto: check.eventVeto,
    preferenceVeto: check.preferenceVeto,
    timeChanged: check.timeChanged,
    eventMatch: !check.eventVeto && score >= cutoff,
    preferenceMatch: !check.preferenceVeto && score >= cutoff
  };
}

function memo(maxSize = 80) {
  const cache = new Map();
  return {
    clear: () => cache.clear(),
    size: () => cache.size,
    encode(s) {
      if (cache.has(s)) {
        const val = cache.get(s);
        cache.delete(s);
        cache.set(s, val);
        return val;
      }
      if (cache.size >= maxSize) cache.delete(cache.keys().next().value);
      const x = ChatContext.encode(s);
      cache.set(s, x);
      return x;
    }
  };
}

// Stage-2 per-lesson decision with strictly lesson-scoped contrastive negative memory.
// If options.globalNegatives is provided (ablation control ONLY), compares against an unscoped pool.
function decide(lesson, text, encode, options = {}) {
  const scope = options.scope || (lesson.scope === 'situation' ? 'situation' : 'event');
  const cutoff = options.cutoff ?? defaultCutoff;
  const minCosine = options.minCosine ?? defaultMinCosine;
  const cosineAnchored = options.cosineAnchored !== false;
  const original = compare(lesson.phrase, text, encode, {...options, scope, cutoff});
  const examples = lesson.meanings || [];
  const result = {
    id: lesson.id, scope, ...original,
    match: false, reason: original.veto, mode: 'semantic',
    negative: 0, posCosine: original.cosine, negCosine: 0, negCount: 0,
    rankScore: cosineAnchored ? (0.5 * original.score + 0.5 * original.cosine) : original.score
  };
  if (original.veto) return result;

  let positive = original.score;
  let posCosine = original.cosine;
  let negative = 0;
  let negCosine = 0;
  let negCount = 0;
  let anchor = null;

  for (const row of examples) {
    if (simple(row.text) === simple(text)) {
      return {
        ...result, match: row.same, mode: 'reviewed meaning',
        reason: row.same ? null : 'Previously marked different',
        score: row.same ? 1 : 0, rankScore: row.same ? 1 : 0,
        posCosine: row.same ? 1 : posCosine, review: row.id
      };
    }
    const s = compare(row.text, text, encode, {...options, scope, cutoff});
    if (row.same) {
      if (!s.veto) {
        if (s.cosine > posCosine) posCosine = s.cosine;
        if (s.score > positive) { positive = s.score; anchor = row.id; }
      }
    } else {
      negCount++;
      if (!OPPOSITE_VETOES.has(s.veto)) {
        if (s.score > negative) negative = s.score;
        if (s.cosine > negCosine) negCosine = s.cosine;
      }
    }
  }

  // Optional ablation control: unscoped global negative pool (demonstrates why per-lesson scoping matters!)
  if (Array.isArray(options.globalNegatives) && options.globalNegatives.length) {
    for (const negText of options.globalNegatives) {
      if (simple(negText) === simple(text)) {
        return {
          ...result, match: false, mode: 'global negative',
          reason: 'Matched unscoped global negative', score: 0, rankScore: 0
        };
      }
      const s = compare(negText, text, encode, {...options, scope, cutoff});
      if (!OPPOSITE_VETOES.has(s.veto)) {
        negCount++;
        if (s.score > negative) negative = s.score;
        if (s.cosine > negCosine) negCosine = s.cosine;
      }
    }
  }

  const posRank = cosineAnchored ? (0.5 * positive + 0.5 * posCosine) : positive;
  const negRank = cosineAnchored ? (0.5 * negative + 0.5 * negCosine) : negative;
  const passCosine = posCosine >= minCosine;

  let conflict = false;
  let conflictReason = null;
  if (negCount > 0) {
    if (cosineAnchored) {
      // Unified cosine-anchored contrastive boundary (reusing frozen margin = 0.09):
      // Protects valid high-cosine positives from uncalibrated MLP noise while blocking
      // unseen foils that sit near or past the negative boundary in 384-d MiniLM space.
      const cosMarginFail = negCosine >= 0.50 && (posCosine - negCosine) < margin;
      const rankMarginFail = negative >= cutoff && (posRank - negRank) < margin && (posCosine - negCosine) < 0.12;
      if (cosMarginFail || rankMarginFail) {
        conflict = true;
        conflictReason = cosMarginFail ? 'Similar to a rejected example (contrastive cosine margin)' : 'Similar to a rejected example';
      }
    } else {
      // Legacy 2.9/2.10 uncalibrated negative conflict rule
      if (negative >= cutoff && (positive - negative) < margin) {
        conflict = true;
        conflictReason = 'Similar to a rejected example';
      }
    }
  }

  const match = positive >= cutoff && passCosine && !conflict;
  return {
    ...result,
    score: positive,
    rankScore: posRank,
    negative,
    posCosine,
    negCosine,
    negCount,
    match,
    review: anchor,
    mode: anchor ? 'taught paraphrase' : 'semantic',
    reason: conflict ? conflictReason
      : !passCosine ? 'Below semantic cosine floor'
      : match ? null : 'Insufficient support'
  };
}

// Unified selector supporting semantic strategies cleanly:
//  - strategy: 'recent_12'     (2.9/2.10 active.slice(-12) window)
//  - strategy: 'full_scan'     (exhaustive scan over all N active lessons)
//  - strategy: 'shortlist_213' (Stage-1 Index213 top-K -> Stage-2 decide)
function select(lessons, message, base, encode = ChatContext.encode, options = {}) {
  const strategy = options.strategy || 'shortlist_213';
  const k = options.k || Index213.DEFAULT_K;
  const cosineAnchored = options.cosineAnchored !== false;
  const minCosine = options.minCosine ?? defaultMinCosine;
  if (!lessons.length || message.length > 240) return base;

  const index = options.index || null;
  const active = options.activeLessons || (index ? index.lessons : Continual.active(lessons));
  const msgKey = Continual.key(message);

  // Check exact normalized phrase match
  const exactLesson = index
    ? (index.exactMap.has(msgKey) ? index.getLesson(index.exactMap.get(msgKey)) : null)
    : active.find(l => Continual.key(l.phrase) === msgKey);

  if (exactLesson) {
    return {
      ...base,
      meaning: {
        strategy, exactBypass: true, exactId: exactLesson.id,
        candidateIds: [exactLesson.id], checked: 1, active: active.length,
        cutoff: options.cutoff ?? defaultCutoff, margin, minCosine
      }
    };
  }

  const byId = base.sourceId ? (index ? index.getLesson(base.sourceId) : active.find(l => l.id === base.sourceId)) : null;
  const byIdScope = byId?.scope === 'situation' ? 'situation' : 'event';
  if (base.primary && byId && !byId.meanings?.length && !ChatPair210.guard(byId.phrase, message, {scope: byIdScope})) {
    return {
      ...base,
      meaning: {
        strategy, wordingBypass: true, candidateIds: [byId.id], checked: 1,
        active: active.length, cutoff: options.cutoff ?? defaultCutoff, margin, minCosine
      }
    };
  }

  const local = new Map();
  const once = t => {
    if (!local.has(t)) local.set(t, encode(t));
    return local.get(t);
  };

  let candidateList;
  let stage1Meta = null;

  if (strategy === 'recent_12') {
    candidateList = active.slice(-limit12);
    if (byId && !candidateList.some(l => l.id === byId.id)) candidateList = [byId, ...candidateList];
  } else if (strategy === 'full_scan') {
    candidateList = active.slice();
  } else {
    const activeIndex = index || new Index213({k}).rebuild(active, once);
    const sl = activeIndex.shortlist(message, once, {k, lexSlots: options.lexSlots});
    if (sl.queryEnc) local.set(message, sl.queryEnc);
    candidateList = sl.candidates.map(c => c.lesson);
    if (byId && !candidateList.some(l => l.id === byId.id)) candidateList.unshift(byId);
    stage1Meta = {
      scannedVectors: sl.scannedVectors,
      shortlistSize: candidateList.length,
      topStage1: sl.candidates.slice(0, 3).map(c => ({
        id: c.lesson.id, denseSim: +c.denseSim.toFixed(4), lexSim: +c.lexSim.toFixed(4), via: c.via
      }))
    };
  }

  const candidateIds = candidateList.map(l => l.id);
  const ranked = candidateList.map(l => {
    const r = decide(l, message, once, options);
    if (byId && l.id === byId.id && base.primary && !r.veto && !r.negative && r.mode !== 'reviewed meaning') {
      return {...r, score: 1, rankScore: 1, match: true, reason: null, mode: base.method || 'wording'};
    }
    return r;
  }).sort((x, y) => Number(y.match) - Number(x.match) || y.rankScore - x.rankScore);

  const [top, next] = ranked;
  if (!top) return base;
  const gap = top.rankScore - (next?.rankScore || 0);
  const cosGap = top.posCosine - (next?.posCosine || 0);
  const ambiguous = !!(next?.match && gap < margin && (!cosineAnchored || cosGap < defaultCosGapBypass));
  const veto = ambiguous ? 'Multiple lessons fit' : top.reason;
  const chosen = !veto && top.match ? candidateList.find(l => l.id === top.id) : null;
  const cutoff = options.cutoff ?? defaultCutoff;

  return {
    ...base,
    primary: chosen?.primary || null,
    sourceId: chosen?.id || null,
    scope: chosen ? (chosen.scope || 'event') : top.scope,
    score: top.score,
    rankScore: top.rankScore,
    margin: gap,
    beforeMeaning: base.primary,
    method: chosen ? top.mode : 'none',
    veto,
    reason: veto || top.mode,
    meaning: {
      strategy,
      alternatives: ranked.slice(0, 2),
      candidateIds,
      margin,
      cutoff,
      minCosine,
      cosineAnchored,
      checked: ranked.length,
      active: active.length,
      stage1: stage1Meta,
      eventMatch: top.eventMatch,
      preferenceMatch: top.preferenceMatch,
      eventVeto: top.eventVeto,
      preferenceVeto: top.preferenceVeto,
      timeChanged: top.timeChanged
    }
  };
}

root.ChatMeaning213 = {
  compare, decide, memo, select,
  limit12, margin, defaultCutoff, defaultMinCosine, defaultCosGapBypass, OPPOSITE_VETOES
};
if (typeof module !== 'undefined') module.exports = root.ChatMeaning213;
})(globalThis);
