// Language NCA 2.11: Scope-Aware & Scope-Bleed-Protected Semantic Matcher.
// Supports both the new 2.11 Contradiction-Aware Verifier (PairWeights211) and
// frozen 2.9 MLP (PairWeights) for clean controlled ablations.
// Fixes 2.10's multi-lesson scope bleed (mt7): when a closer higher-scoring event-scoped
// candidate is vetoed by a time shift or structural event contrast, blocks fallback to a
// weaker competing lesson!
(function(root){
'use strict';

const {simple, features211, predict211, features29, predict29, inspect} = ChatPair211;
const limit = 12, margin = 0.09;
const tooLong = 'Use a shorter phrase (at most 62 word pieces).';
const blank = () => ({score: 0, cosine: 0, dice: 0});

// Dynamic default cutoff reads PairWeights211.cutoffs.head once loaded (fallback 0.54)
let overrideCutoff = null;
function setDefaultCutoff(c) { overrideCutoff = c; }
function getDefaultCutoff(verifier = 'v211') {
  if (overrideCutoff != null) return overrideCutoff;
  if (verifier === 'v29') return PairWeights.cutoffs.head;
  return root.PairWeights211?.cutoffs?.head ?? 0.54;
}

function compare(lessonPhrase, text, encode = ChatContext.encode, options = {}) {
  const scope = options.scope === 'situation' ? 'situation' : 'event';
  const verifier = options.verifier === 'v29' ? 'v29' : 'v211';
  const cutoff = options.cutoff ?? getDefaultCutoff(verifier);
  const a = encode(lessonPhrase), b = encode(text);
  if (!a || !b) {
    return {
      ...blank(), scope, verifier, cutoff,
      veto: tooLong, eventVeto: tooLong, preferenceVeto: tooLong,
      timeChanged: false, eventMatch: false, preferenceMatch: false
    };
  }
  let score, cosine, dice;
  if (verifier === 'v29') {
    const f29 = features29(lessonPhrase, text, a, b);
    score = predict29(f29, PairWeights);
    cosine = f29[0];
    dice = f29[1];
  } else {
    const f211 = features211(lessonPhrase, text, a, b);
    score = predict211(f211, root.PairWeights211, a, b, lessonPhrase, text);
    cosine = f211[0];
    dice = ChatPair211.lex(lessonPhrase, text);
  }
  const check = options.checks === false
    ? {eventVeto: null, preferenceVeto: null, timeChanged: false, sharedVeto: null}
    : inspect(lessonPhrase, text);
  const veto = scope === 'situation' ? check.preferenceVeto : check.eventVeto;
  return {
    score, cosine, dice, scope, verifier, cutoff,
    veto,
    eventVeto: check.eventVeto,
    preferenceVeto: check.preferenceVeto,
    timeChanged: check.timeChanged,
    eventMatch: !check.eventVeto && score >= cutoff,
    preferenceMatch: !check.preferenceVeto && score >= cutoff
  };
}

function memo() {
  const cache = new Map();
  return {
    clear: () => cache.clear(),
    encode(s) {
      if (cache.has(s)) return cache.get(s);
      if (cache.size >= 80) cache.delete(cache.keys().next().value);
      const x = ChatContext.encode(s);
      cache.set(s, x);
      return x;
    }
  };
}

function decide(lesson, text, encode, options = {}) {
  const scope = options.scope || (lesson.scope === 'situation' ? 'situation' : 'event');
  const verifier = options.verifier === 'v29' ? 'v29' : 'v211';
  const cutoff = options.cutoff ?? getDefaultCutoff(verifier);
  const original = compare(lesson.phrase, text, encode, {...options, scope, verifier, cutoff});
  const examples = lesson.meanings || [];
  const result = {
    id: lesson.id, scope, ...original,
    match: false, reason: original.veto, mode: 'semantic'
  };
  if (original.veto) return result;
  let positive = original.score, negative = 0, anchor = null;
  for (const row of examples) {
    if (simple(row.text) === simple(text)) {
      return {
        ...result, match: row.same, mode: 'reviewed meaning',
        reason: row.same ? null : 'Previously marked different',
        score: row.same ? 1 : 0, review: row.id
      };
    }
    const s = compare(row.text, text, encode, {...options, scope, verifier, cutoff});
    if (row.same) {
      if (!s.veto && s.score > positive) { positive = s.score; anchor = row.id; }
    } else {
      negative = Math.max(negative, s.score);
    }
  }
  const conflict = negative >= cutoff && positive - negative < margin;
  const match = positive >= cutoff && !conflict;
  return {
    ...result, score: positive, negative, match, review: anchor,
    mode: anchor ? 'taught paraphrase' : 'semantic',
    reason: conflict ? 'Similar to a rejected example' : match ? null : 'Insufficient support'
  };
}

// Event-contrast vetoes where a closer vetoed lesson should block fallback to a weaker competing lesson
// (excluding polarity/opposite vetoes so paired opposite lessons like "passed" vs "failed" don't block each other!)
const BLEED_BLOCK_VETOES = new Set([
  'Time or occurrence changed',
  'Different participants or roles',
  'Speaker or participant changed',
  'Speaker and object changed',
  'Number changed',
  'Ordinal changed',
  'Direction or order changed',
  'Cancelled or retracted event',
  'Event avoided or counterfactual',
  'Reported or uncertain claim',
  'Conditional or hypothetical event',
  'Intended vs realized event',
  'Future vs realized event',
  'Previously marked different'
]);

function select(lessons, message, base, encode = ChatContext.encode, options = {}) {
  if (!lessons.length || message.length > 240) return base;
  const active = Continual.active(lessons);
  const exact = active.some(l => Continual.key(l.phrase) === Continual.key(message));
  if (exact) return base;
  const byId = active.find(l => l.id === base.sourceId);
  const byIdScope = byId?.scope === 'situation' ? 'situation' : 'event';
  const verifier = options.verifier === 'v29' ? 'v29' : 'v211';
  const cutoff = options.cutoff ?? getDefaultCutoff(verifier);

  // Only allow wording bypass when there is NO single-lesson guard veto AND no closer vetoed lesson!
  if (active.length === 1 && base.primary && byId && !byId.meanings?.length && !ChatPair211.guard(byId.phrase, message, {scope: byIdScope})) {
    return base;
  }

  const activeList = active.slice(-limit);
  if (byId && !activeList.includes(byId)) activeList.unshift(byId);
  const local = new Map();
  const once = t => { if (!local.has(t)) local.set(t, encode(t)); return local.get(t); };
  const ranked = activeList.map(l => {
    const r = decide(l, message, once, {...options, verifier, cutoff});
    if (l === byId && base.primary && !r.veto && !r.negative && r.mode !== 'reviewed meaning') {
      return {...r, score: Math.max(r.score, 0.99), match: true, reason: null, mode: base.method || 'wording'};
    }
    return r;
  }).sort((x, y) => Number(y.match) - Number(x.match) || y.score - x.score);

  const [top, next] = ranked;
  const gap = top.score - (next?.score || 0);
  const ambiguous = !!(next?.match && gap < margin);

  // Multi-lesson scope-bleed guard (mt7 fix):
  // If a closer higher-scoring (or within-margin) candidate was vetoed by a time shift or
  // non-polarity event contrast, withhold instead of bleeding to a weaker competing lesson!
  let bleedBlocker = null;
  if (options.scopeBleedGuard !== false && top.match && !ambiguous) {
    const blockers = ranked.filter(r =>
      r.id !== top.id &&
      !r.match &&
      r.veto &&
      BLEED_BLOCK_VETOES.has(r.veto) &&
      (
        (r.timeChanged && !r.preferenceVeto && (r.score >= top.score - margin || (r.cosine >= top.cosine + 0.04 && r.score >= cutoff * 0.85))) ||
        (r.score >= top.score && r.score >= cutoff)
      )
    ).sort((x, y) => y.score - x.score || y.cosine - x.cosine);
    if (blockers.length) bleedBlocker = blockers[0];
  }

  const veto = ambiguous
    ? 'Multiple lessons fit'
    : bleedBlocker
      ? `Closer lesson vetoed (${bleedBlocker.veto})`
      : top.reason;
  const chosen = !veto && top.match ? activeList.find(l => l.id === top.id) : null;
  return {
    ...base,
    primary: chosen?.primary || null,
    sourceId: chosen?.id || null,
    scope: chosen ? (chosen.scope || 'event') : top.scope,
    score: top.score,
    margin: gap,
    beforeMeaning: base.primary,
    method: chosen ? top.mode : 'none',
    veto,
    reason: veto || top.mode,
    meaning: {
      alternatives: ranked.slice(0, 3),
      bleedBlocker: bleedBlocker ? {id: bleedBlocker.id, score: bleedBlocker.score, cosine: bleedBlocker.cosine, veto: bleedBlocker.veto, scope: bleedBlocker.scope} : null,
      margin, cutoff, verifier, checked: ranked.length, active: active.length,
      eventMatch: top.eventMatch,
      preferenceMatch: top.preferenceMatch,
      eventVeto: top.eventVeto,
      preferenceVeto: top.preferenceVeto,
      timeChanged: top.timeChanged
    }
  };
}

root.ChatMeaning211 = {compare, decide, memo, select, limit, margin, setDefaultCutoff, getDefaultCutoff, BLEED_BLOCK_VETOES};
if (typeof module !== 'undefined') module.exports = root.ChatMeaning211;
})(globalThis);
