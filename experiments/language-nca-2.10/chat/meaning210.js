// Language NCA 2.10: Scope-aware semantic matching.
// Separates Event Identity (default scope: 'event') from Reusable Response Preference (scope: 'situation').
(function(root){
'use strict';

const {simple, features, inspect, predict} = ChatPair210;
const limit = 12, margin = 0.09;
// Operating cutoff calibrated on validation + dev (overridable via options.cutoff for ablations)
let defaultCutoff = PairWeights.cutoffs.head; // 0.54 default until calibrated on dev/val
const blank = () => ({score: 0, cosine: 0, dice: 0});
const tooLong = 'Use a shorter phrase (at most 62 word pieces).';

function setDefaultCutoff(c) { defaultCutoff = c; }
function getDefaultCutoff() { return defaultCutoff; }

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
  const cutoff = options.cutoff ?? defaultCutoff;
  const original = compare(lesson.phrase, text, encode, {...options, scope, cutoff});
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
    const s = compare(row.text, text, encode, {...options, scope, cutoff});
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

function select(lessons, message, base, encode = ChatContext.encode, options = {}) {
  if (!lessons.length || message.length > 240) return base;
  const active = Continual.active(lessons);
  const exact = active.some(l => Continual.key(l.phrase) === Continual.key(message));
  if (exact) return base;
  const byId = active.find(l => l.id === base.sourceId);
  const byIdScope = byId?.scope === 'situation' ? 'situation' : 'event';
  if (base.primary && byId && !byId.meanings?.length && !ChatPair210.guard(byId.phrase, message, {scope: byIdScope})) {
    return base;
  }
  const activeList = active.slice(-limit);
  if (byId && !activeList.includes(byId)) activeList.unshift(byId);
  const local = new Map();
  const once = t => { if (!local.has(t)) local.set(t, encode(t)); return local.get(t); };
  const ranked = activeList.map(l => {
    const r = decide(l, message, once, options);
    if (l === byId && base.primary && !r.veto && !r.negative && r.mode !== 'reviewed meaning') {
      return {...r, score: 1, match: true, reason: null, mode: base.method || 'wording'};
    }
    return r;
  }).sort((x, y) => Number(y.match) - Number(x.match) || y.score - x.score);
  const [top, next] = ranked;
  const gap = top.score - (next?.score || 0);
  const ambiguous = next?.match && gap < margin;
  const veto = ambiguous ? 'Multiple lessons fit' : top.reason;
  const chosen = !veto && top.match ? activeList.find(l => l.id === top.id) : null;
  const cutoff = options.cutoff ?? defaultCutoff;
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
      alternatives: ranked.slice(0, 2),
      margin, cutoff, checked: ranked.length, active: active.length,
      eventMatch: top.eventMatch,
      preferenceMatch: top.preferenceMatch,
      eventVeto: top.eventVeto,
      preferenceVeto: top.preferenceVeto,
      timeChanged: top.timeChanged
    }
  };
}

root.ChatMeaning210 = {compare, decide, memo, select, limit, margin, setDefaultCutoff, getDefaultCutoff};
if (typeof module !== 'undefined') module.exports = root.ChatMeaning210;
})(globalThis);
