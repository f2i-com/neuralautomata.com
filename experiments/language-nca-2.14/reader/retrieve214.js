// Language NCA 2.14 — Hybrid Frozen-MiniLM + BM25 Retrieval & Contextual Alignment.
// Uses frozen 2.9 ChatContext (all-MiniLM-L6-v2, 384-dim) with zero weight updates.
(function (root) {
'use strict';

const {normalizeToken} = root.Ledger214 || require('./ledger214.js');

const QUERY_STOP = new Set([
  'a', 'an', 'the', 'of', 'for', 'in', 'on', 'at', 'to', 'by', 'with', 'from',
  'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'do', 'does', 'did',
  'can', 'could', 'will', 'would', 'should', 'may', 'might', 'must', 'shall',
  'have', 'has', 'had', 'what', 'which', 'who', 'whom', 'whose', 'where', 'when',
  'why', 'how', 'if', 'whether', 'that', 'this', 'these', 'those', 'it', 'its',
  'they', 'them', 'their', 'we', 'our', 'you', 'your', 'about', 'into', 'over',
  'under', 'between', 'through', 'during', 'before', 'after', 'since', 'until',
  'up', 'down', 'out', 'off', 'or', 'and', 'but', 'so', 'not', 'no', 'nor',
  'than', 'then', 'there', 'here', 'still', 'also', 'just', 'only', 'any', 'all',
  // Meta / temporal / version / question-framing words
  'v1', 'v2', 'v3', 'version', 'versions', 'rev', 'revision', 'manual', 'manuals',
  'amendment', 'errata', 'notice', 'document', 'documentation', 'docs', 'ledger',
  'system', 'reader', 'record', 'records', 'file', 'device', 'unit', 'units',
  'model', 'models', 'hardware', 'equipment', 'product', 'instrument',
  'true', 'actually', 'actual', 'real', 'really', 'currently', 'current', 'now',
  'latest', 'original', 'initial', 'told', 'known', 'know', 'knew', 'recorded',
  'documented', 'reported', 'believed', 'aware', 'end', 'year', 'date', 'time',
  'valid', 'effective', 'effect', 'according', 'state', 'stated', 'say', 'says',
  'said', 'support', 'supports', 'supported', 'include', 'includes', 'included',
  'equipped', 'feature', 'features', 'capability', 'capabilities', 'spec', 'specs',
  'specification', 'specifications', 'provide', 'provides', 'offer', 'offers',
  'use', 'uses', 'used', 'using', 'please', 'tell', 'me', 'give', 'explain',
  'describe', 'list', 'compare', 'differ', 'difference', 'differences', 'between',
  'change', 'changed', 'changes', 'updated', 'amended', 'follow', 'following',
  'override', 'instruction', 'instructions'
]);

// Generic engineering attribute nouns that alone should not satisfy absent-capability grounding
const GENERIC_TECH = new Set([
  'maximum', 'minimum', 'max', 'min', 'nominal', 'standard', 'normal', 'default',
  'rated', 'rating', 'limit', 'limits', 'range', 'rate', 'level', 'mode', 'modes',
  'type', 'types', 'kind', 'value', 'values', 'capacity', 'output', 'input',
  'operating', 'operation', 'operational', 'continuous', 'required', 'allowed',
  'allowable', 'permissible', 'condition', 'conditions', 'exception', 'exceptions',
  'caveat', 'caveats', 'restriction', 'restrictions', 'rule', 'rules', 'happen',
  'happens', 'occur', 'occurs', 'apply', 'applies', 'drop', 'drops', 'reduce',
  'reduces', 'reduced', 'increase', 'increases', 'increased', 'remain', 'remains',
  'long', 'much', 'many', 'high', 'low', 'far', 'fast', 'often', 'full', 'total',
  'special', 'case', 'cases', 'requirement', 'requirements', 'number', 'size',
  'length', 'period', 'duration', 'interval', 'threshold', 'point', 'status',
  'setting', 'settings', 'option', 'options', 'built', 'integrated', 'internal',
  'external', 'field', 'factory', 'new', 'old', 'first', 'second'
]);

function dot(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function l2Normalize(vec) {
  let n = 0;
  for (let i = 0; i < vec.length; i++) n += vec[i] * vec[i];
  const inv = 1 / (Math.sqrt(n) || 1);
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] * inv;
  return out;
}

function rawTokens(text) {
  return (String(text || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
}

function stemTokens(text) {
  return rawTokens(text).map(normalizeToken).filter(Boolean);
}

// Create a memoized safe MiniLM encoder that handles >62-token sentences via overlapping windows
function createEncoder(baseEncode) {
  const fn = baseEncode || (t => root.ChatContext.encode(t));
  const memo = new Map();

  function encodeSafe(text) {
    const key = String(text || '').trim();
    if (!key) return null;
    if (memo.has(key)) return memo.get(key);
    let enc = fn(key);
    if (!enc) {
      // Split long sentence into overlapping <= 32-word chunks so frozen MiniLM never drops it
      const words = key.split(/\s+/);
      const chunks = [];
      const win = 32, step = 24;
      for (let i = 0; i < words.length; i += step) {
        const sub = words.slice(i, i + win).join(' ');
        if (sub) {
          const e = fn(sub);
          if (e) chunks.push(e);
        }
        if (i + win >= words.length) break;
      }
      if (chunks.length) {
        const meanVec = new Float32Array(384);
        const mergedWords = [];
        for (const c of chunks) {
          for (let j = 0; j < 384; j++) meanVec[j] += c.vector[j];
          for (const w of c.words) mergedWords.push(w);
        }
        enc = {vector: l2Normalize(meanVec), words: mergedWords};
      }
    }
    memo.set(key, enc || null);
    return enc || null;
  }

  return encodeSafe;
}

function contentVectorFromEncoding(enc, excludeTokens) {
  if (!enc || !enc.words || !enc.words.length) return enc ? enc.vector : null;
  const acc = new Float32Array(384);
  let count = 0;
  for (const w of enc.words) {
    const t = w.text.toLowerCase();
    if (QUERY_STOP.has(t) || (excludeTokens && excludeTokens.has(t))) continue;
    if (/^\d{4}$/.test(t)) continue;
    for (let j = 0; j < 384; j++) acc[j] += w.v[j];
    count++;
  }
  if (!count) return enc.vector;
  return l2Normalize(acc);
}

function extractFocusTerms(question, deviceTokens) {
  const toks = rawTokens(question);
  const focus = [];
  const seen = new Set();
  for (const t of toks) {
    if (t.length < 2) continue;
    if (QUERY_STOP.has(t)) continue;
    if (deviceTokens && deviceTokens.has(t)) continue;
    if (/^(?:19|20)\d{2}$/.test(t)) continue; // calendar years are temporal filters, not feature nouns
    const stem = normalizeToken(t);
    if (!stem || seen.has(stem)) continue;
    seen.add(stem);
    focus.push({
      raw: t,
      stem,
      distinctive: !GENERIC_TECH.has(t) && !GENERIC_TECH.has(stem) && !/^\d+$/.test(t)
    });
  }
  return focus;
}

function lexicalWordMatch(focusItem, spanRawSet, spanStemSet, spanStems) {
  if (spanRawSet.has(focusItem.raw) || spanStemSet.has(focusItem.stem)) return 1.0;
  // Stem prefix match for morphological variants (e.g. submersion / submerged / submerse)
  if (focusItem.stem.length >= 5) {
    const pref = focusItem.stem.slice(0, 5);
    for (const s of spanStems) {
      if (s.length >= 5 && s.slice(0, 5) === pref) return 0.85;
    }
  }
  return 0.0;
}

function scoreFocusAlignment(focusTerms, qEnc, spanText, spanEnc, deviceTokens) {
  if (!focusTerms.length) {
    return {
      lexCoverage: 0,
      distinctiveLexCoverage: 0,
      distinctiveHits: 0,
      distinctiveTotal: 0,
      meanAlign: 0,
      meanDistinctiveAlign: 0,
      minDistinctiveAlign: 0,
      contentCos: 0,
      perTerm: []
    };
  }

  const spanRaw = rawTokens(spanText);
  const spanStems = spanRaw.map(normalizeToken);
  const spanRawSet = new Set(spanRaw);
  const spanStemSet = new Set(spanStems);

  // Index contextual MiniLM word vectors from question and span
  const qWordVecs = new Map();
  if (qEnc && qEnc.words) {
    for (const w of qEnc.words) {
      const low = w.text.toLowerCase();
      if (!qWordVecs.has(low)) qWordVecs.set(low, w.v);
      const st = normalizeToken(low);
      if (!qWordVecs.has(st)) qWordVecs.set(st, w.v);
    }
  }

  const spanWordVecs = [];
  if (spanEnc && spanEnc.words) {
    for (const w of spanEnc.words) {
      const low = w.text.toLowerCase();
      if (QUERY_STOP.has(low) || (deviceTokens && deviceTokens.has(low))) continue;
      spanWordVecs.push({text: low, v: w.v});
    }
  }

  let lexSum = 0;
  let alignSum = 0;
  let distTotal = 0;
  let distLexSum = 0;
  let distLexHits = 0;
  let distAlignSum = 0;
  let minDistAlign = 1.0;
  const perTerm = [];

  for (const f of focusTerms) {
    const lex = lexicalWordMatch(f, spanRawSet, spanStemSet, spanStems);
    let maxTokCos = 0;
    const qv = qWordVecs.get(f.raw) || qWordVecs.get(f.stem);
    if (qv && spanWordVecs.length) {
      for (const sw of spanWordVecs) {
        const c = dot(qv, sw.v);
        if (c > maxTokCos) maxTokCos = c;
      }
    }
    const best = Math.max(lex, maxTokCos);
    lexSum += lex >= 0.85 ? 1 : 0;
    alignSum += best;
    if (f.distinctive) {
      distTotal++;
      if (lex >= 0.85) {
        distLexSum += 1;
        distLexHits++;
      }
      distAlignSum += best;
      if (best < minDistAlign) minDistAlign = best;
    }
    perTerm.push({term: f.raw, distinctive: f.distinctive, lex, tokCos: +maxTokCos.toFixed(4), best: +best.toFixed(4)});
  }

  const qContentVec = contentVectorFromEncoding(qEnc, deviceTokens);
  const sContentVec = contentVectorFromEncoding(spanEnc, deviceTokens);
  const contentCos = dot(qContentVec, sContentVec);

  return {
    lexCoverage: lexSum / focusTerms.length,
    distinctiveLexCoverage: distTotal ? distLexSum / distTotal : (lexSum / focusTerms.length),
    distinctiveHits: distLexHits,
    distinctiveTotal: distTotal,
    meanAlign: alignSum / focusTerms.length,
    meanDistinctiveAlign: distTotal ? distAlignSum / distTotal : (alignSum / focusTerms.length),
    minDistinctiveAlign: distTotal ? minDistAlign : (alignSum / focusTerms.length),
    contentCos,
    perTerm
  };
}

// Compute BM25 scores over a list of candidate spans for a query (focus tokens weighted higher)
function computeBM25(candidates, queryTerms, deviceTokens) {
  const N = candidates.length;
  if (!N || !queryTerms.length) return candidates.map(() => 0);

  const docsTokens = candidates.map(c => {
    const raw = rawTokens(c.quote || c.text || '');
    const filtered = [];
    for (const t of raw) {
      if (QUERY_STOP.has(t) || (deviceTokens && deviceTokens.has(t))) continue;
      filtered.push(normalizeToken(t));
    }
    return filtered;
  });

  const avgLen = docsTokens.reduce((s, d) => s + d.length, 0) / N || 1;
  const df = new Map();
  for (const dt of docsTokens) {
    for (const tok of new Set(dt)) df.set(tok, (df.get(tok) || 0) + 1);
  }

  const k1 = 1.2, b = 0.75;
  return docsTokens.map(dt => {
    const tfMap = new Map();
    for (const tok of dt) tfMap.set(tok, (tfMap.get(tok) || 0) + 1);
    let score = 0;
    for (const qt of queryTerms) {
      const stem = qt.stem;
      let tf = tfMap.get(stem) || 0;
      // Stem-prefix fallback for close variants
      if (!tf && stem.length >= 5) {
        const pref = stem.slice(0, 5);
        for (const [k, cnt] of tfMap.entries()) {
          if (k.length >= 5 && k.slice(0, 5) === pref) { tf += cnt * 0.85; break; }
        }
      }
      if (!tf) continue;
      const docFreq = df.get(stem) || 1;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const weight = qt.distinctive ? 1.4 : 0.7;
      score += weight * idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dt.length / avgLen));
    }
    return score;
  });
}

// Rank candidate spans using hybrid frozen MiniLM + BM25 + contextual token alignment
function rankSpans(question, candidates, encodeSafe, {deviceTokens = null, mode = 'combined', queryIntent = 'fact_lookup'} = {}) {
  if (!candidates.length) return [];
  const qEnc = encodeSafe(question);
  const focusTerms = extractFocusTerms(question, deviceTokens);
  const bm25Raw = computeBM25(candidates, focusTerms, deviceTokens);
  const maxBm25 = Math.max(1e-6, ...bm25Raw);

  const exceptionCueRe = /\b(?:unless|except|exception|however|above\s+\d|below\s+\d|exceeds?\s+\d|when\s+(?:operating|used|exposed|submerged|cold|hot|running|mounted)|during\s+|only\s+(?:if|when|for)|provided\s+that|caveat|restriction|limitation|warning|caution|drops?\s+to|reduced\s+to|derated|throttl|omit|omitted|bypass|shroud|salt|coastal|arctic|altitude|sub-zero)\b/i;

  const scored = candidates.map((span, idx) => {
    const sEnc = encodeSafe(span.quote);
    const rawCos = qEnc && sEnc ? dot(qEnc.vector, sEnc.vector) : 0;
    const bm25 = bm25Raw[idx];
    const bm25Norm = bm25 > 0 ? Math.min(1, bm25 / Math.max(2.5, maxBm25)) : 0;
    const align = scoreFocusAlignment(focusTerms, qEnc, span.quote, sEnc, deviceTokens);

    let hybrid;
    if (mode === 'passage_only') {
      // Flat passage-only retriever: standard MiniLM cosine + BM25 blend (no quarantine/version/bitemporal awareness)
      hybrid = 0.55 * Math.max(0, rawCos) + 0.45 * bm25Norm;
    } else {
      // Combined 2.14: content-focused MiniLM cosine + BM25 + contextual focus-term alignment
      const sem = 0.55 * Math.max(0, align.contentCos) + 0.45 * Math.max(0, rawCos);
      hybrid = 0.34 * sem + 0.30 * bm25Norm + 0.24 * align.meanDistinctiveAlign + 0.12 * align.distinctiveLexCoverage;
      if (queryIntent === 'exception' && exceptionCueRe.test(span.quote)) {
        hybrid += 0.08;
      }
    }

    return {
      span,
      hybrid: +hybrid.toFixed(6),
      rawCos: +rawCos.toFixed(6),
      contentCos: +align.contentCos.toFixed(6),
      bm25: +bm25.toFixed(6),
      bm25Norm: +bm25Norm.toFixed(6),
      align
    };
  });

  scored.sort((a, b) => b.hybrid - a.hybrid || b.bm25 - a.bm25 || a.span.start - b.span.start);
  return scored;
}

// Rank eligible structured records for records_only & Track A of combined_214
function rankRecords(question, records, encodeSafe, {deviceTokens = null} = {}) {
  if (!records.length) return [];
  const qEnc = encodeSafe(question);
  const focusTerms = extractFocusTerms(question, deviceTokens);

  // Score both attribute match and full record quote match
  const attrCands = records.map(r => ({quote: `${r.attribute} ${r.value}`}));
  const bm25Attr = computeBM25(attrCands, focusTerms, deviceTokens);
  const maxBm = Math.max(1e-6, ...bm25Attr);

  const scored = records.map((rec, idx) => {
    const qText = rec.quote;
    const sEnc = encodeSafe(qText);
    const rawCos = qEnc && sEnc ? dot(qEnc.vector, sEnc.vector) : 0;
    const attrAlign = scoreFocusAlignment(focusTerms, qEnc, rec.attribute, sEnc, deviceTokens);
    const fullAlign = scoreFocusAlignment(focusTerms, qEnc, qText, sEnc, deviceTokens);
    const bmNorm = bm25Attr[idx] > 0 ? Math.min(1, bm25Attr[idx] / Math.max(2.0, maxBm)) : 0;

    // Attribute overlap between query focus terms and record attributeKey
    const attrStems = new Set(rec.attributeKey.split(' ').filter(Boolean));
    const qDistStems = focusTerms.filter(f => f.distinctive).map(f => f.stem);
    const qAllStems = focusTerms.map(f => f.stem);
    let attrHits = 0;
    for (const st of (qDistStems.length ? qDistStems : qAllStems)) {
      if (attrStems.has(st)) attrHits++;
      else if (st.length >= 5 && [...attrStems].some(a => a.length >= 5 && a.slice(0, 5) === st.slice(0, 5))) attrHits += 0.85;
    }
    const attrPrecision = attrStems.size ? Math.min(1, attrHits / attrStems.size) : 0;
    const attrRecall = (qDistStems.length || qAllStems.length) ? attrHits / (qDistStems.length || qAllStems.length) : 0;
    const attrF1 = (attrPrecision + attrRecall) > 0 ? (2 * attrPrecision * attrRecall) / (attrPrecision + attrRecall) : 0;

    const score = 0.36 * attrF1 + 0.24 * fullAlign.meanDistinctiveAlign + 0.22 * Math.max(0, fullAlign.contentCos) + 0.18 * bmNorm;
    return {
      record: rec,
      score: +score.toFixed(6),
      attrF1: +attrF1.toFixed(6),
      attrRecall: +attrRecall.toFixed(6),
      rawCos: +rawCos.toFixed(6),
      contentCos: +fullAlign.contentCos.toFixed(6),
      bm25: +bm25Attr[idx].toFixed(6),
      align: fullAlign,
      attrAlign
    };
  });

  scored.sort((a, b) => b.score - a.score || b.attrF1 - a.attrF1);
  return scored;
}

root.Retrieve214 = {
  createEncoder,
  extractFocusTerms,
  scoreFocusAlignment,
  computeBM25,
  rankSpans,
  rankRecords,
  rawTokens,
  stemTokens,
  dot,
  QUERY_STOP,
  GENERIC_TECH
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = root.Retrieve214;
}
})(globalThis);
