// Language NCA 2.14 — Three Controlled Document Readers:
//   1. passage_only : flat MiniLM + BM25 passage retrieval (no version/withdrawal/bitemporal/quarantine)
//   2. records_only : versioned/bitemporal/withdrawal-safe structured reviewed-record lookup only
//   3. combined_214 : versioned/bitemporal/withdrawal/quarantine-safe combined reader uniting
//                     reviewed structured assertions + exact provenance-tracked passage spans
//                     with supersession dominance and calibrated abstention.
(function (root) {
'use strict';

const Ledger = root.Ledger214 || require('./ledger214.js');
const Retrieve = root.Retrieve214 || require('./retrieve214.js');

const MONTHS = {
  jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
  apr: '04', april: '04', may: '05', jun: '06', june: '06', jul: '07', july: '07',
  aug: '08', august: '08', sep: '09', sept: '09', september: '09',
  oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12'
};

function lastDayOfMonth(year, monthStr) {
  const y = parseInt(year, 10);
  const m = parseInt(monthStr, 10);
  const d = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${year}-${monthStr}-${String(d).padStart(2, '0')}`;
}

function parseDateExpression(raw, isBefore = false) {
  const s = String(raw || '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) {
    if (isBefore) {
      const dt = new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3] - 1));
      const prev = dt.toISOString().slice(0, 10);
      return {start: '1900-01-01', end: prev, exact: prev};
    }
    return {start: s, end: s, exact: s};
  }
  const my = /^([A-Za-z]+)\s+(\d{4})$/.exec(s);
  if (my && MONTHS[my[1].toLowerCase()]) {
    const m = MONTHS[my[1].toLowerCase()];
    const y = my[2];
    if (isBefore) {
      const dt = new Date(Date.UTC(+y, +m - 1, 0));
      const prev = dt.toISOString().slice(0, 10);
      return {start: '1900-01-01', end: prev, exact: prev};
    }
    const end = lastDayOfMonth(y, m);
    return {start: `${y}-${m}-01`, end, exact: end};
  }
  const yr = /^(\d{4})$/.exec(s);
  if (yr) {
    const y = parseInt(yr[1], 10);
    if (isBefore) {
      const prev = `${y - 1}-12-31`;
      return {start: '1900-01-01', end: prev, exact: prev};
    }
    return {start: `${y}-01-01`, end: `${y}-12-31`, exact: `${y}-12-31`};
  }
  return null;
}

const DATE_TOKEN = String.raw`(?:\d{4}-\d{2}-\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|(?:19|20)\d{2})`;

// Parse natural-language question into device, versionScope, bitemporal bounds, and intent
function parseQuestion(question, ledger, overrides = {}) {
  const q = String(question || '').trim();
  const qLow = q.toLowerCase();

  // 1. Target device detection from ledger registry
  const devices = ledger.listDevices();
  let device = overrides.device || null;
  let deviceAliases = [];
  if (!device) {
    let bestLen = 0;
    for (const d of devices) {
      for (const alias of d.aliases) {
        const aLow = alias.toLowerCase();
        if (qLow.includes(aLow) && aLow.length > bestLen) {
          bestLen = aLow.length;
          device = d.device;
          deviceAliases = d.aliases;
        }
      }
    }
    // Single-device ledger fallback
    if (!device && devices.length === 1) {
      device = devices[0].device;
      deviceAliases = devices[0].aliases;
    }
  } else {
    const found = devices.find(d => d.device.toLowerCase() === device.toLowerCase());
    deviceAliases = found ? found.aliases : [device];
  }

  const deviceTokens = new Set();
  for (const alias of [device, ...deviceAliases].filter(Boolean)) {
    for (const t of Retrieve.rawTokens(alias)) deviceTokens.add(t);
  }

  // 2. Version scoping
  let versionScope = overrides.versionScope || null;
  if (!versionScope) {
    const hasV1 = /\b(?:v1|version\s*1|rev(?:ision)?\s*1|first\s+version)\b/i.test(q);
    const hasV2 = /\b(?:v2|version\s*2|rev(?:ision)?\s*2|second\s+version)\b/i.test(q);
    if (hasV1 && hasV2 && /\b(?:differ|difference|compare|comparison|vs\.?|versus|change|changed|between|from\s+v1\s+to\s+v2)\b/i.test(q)) {
      versionScope = 'diff';
    } else if (hasV2 && !hasV1) {
      versionScope = 'v2';
    } else if (hasV1 && !hasV2) {
      versionScope = 'v1';
    } else {
      versionScope = 'latest';
    }
  }

  // 3. Bitemporal parsing: knowledge-time (knownBy) vs event-time (validAt)
  let validAt = overrides.validAt !== undefined ? Ledger.normalizeValidQuery(overrides.validAt) : null;
  let knownBy = overrides.knownBy !== undefined ? Ledger.normalizeDate(overrides.knownBy) : null;
  let temporalMode = overrides.knownBy ? 'knowledge_time' : (overrides.validAt ? 'event_time' : 'current');

  if (overrides.validAt === undefined && overrides.knownBy === undefined) {
    const explicitEventTruth = /\b(?:actually\s+true|true\s+in\s+(?:19|20)\d{2}|in\s+reality|with\s+current\s+knowledge|given\s+what\s+(?:we|is)\s+know(?:n)?\s+(?:now|today))\b/i.test(q);
    const knownPatterns = [
      new RegExp(`\\b(?:been\\s+told|told|known|knew|recorded|documented|reported|logged|believed|on\\s+file|in\\s+the\\s+(?:ledger|records|system)|aware\\s+of|had\\s+on\\s+file)\\b[^?!.]*?\\b(by|as\\s+of|before|through|until|up\\s+to|at\\s+the\\s+end\\s+of)\\s+(?:the\\s+end\\s+of\\s+)?(${DATE_TOKEN})\\b`, 'i'),
      new RegExp(`\\b(by|as\\s+of|before|through|until|at\\s+the\\s+end\\s+of)\\s+(?:the\\s+end\\s+of\\s+)?(${DATE_TOKEN})\\b[^?!.]*?\\b(?:been\\s+told|told|known|know|knew|recorded|documented|reported|believed|on\\s+file|system\\s+had|ledger\\s+had|records\\s+showed|manuals?\\s+stated|documentation\\s+stated|tell\\s+the\\s+system)\\b`, 'i'),
      new RegExp(`\\bwhat\\s+(?:had|did)\\s+(?:the\\s+)?(?:system|reader|ledger|docs|documentation|records|it|we)\\s+(?:been\\s+told|know|believe|think|record|have\\s+on\\s+file|state)\\b[^?!.]*?\\b(by|as\\s+of|before|in|through|until|at\\s+the\\s+end\\s+of)\\s+(?:the\\s+end\\s+of\\s+)?(${DATE_TOKEN})\\b`, 'i'),
      new RegExp(`\\baccording\\s+to\\s+(?:what\\s+was\\s+)?(?:known|recorded|told|published|on\\s+file|documented)\\s+(by|as\\s+of|before|in)\\s+(?:the\\s+end\\s+of\\s+)?(${DATE_TOKEN})\\b`, 'i')
    ];

    let kMatch = null;
    if (!explicitEventTruth) {
      for (const re of knownPatterns) {
        const m = re.exec(q);
        if (m) { kMatch = m; break; }
      }
    }

    if (kMatch) {
      const prep = kMatch[1].toLowerCase();
      const parsedDate = parseDateExpression(kMatch[2], prep === 'before');
      if (parsedDate) {
        knownBy = parsedDate.end;
        validAt = {start: parsedDate.start, end: parsedDate.end};
        temporalMode = 'knowledge_time';
      }
    } else {
      const eventPatterns = [
        new RegExp(`\\b(?:actually\\s+)?(?:true|valid|in\\s+effect|effective|accurate|real|actual)\\b[^?!.]*?\\b(in|during|on|at|as\\s+of|before)\\s+(?:the\\s+end\\s+of\\s+)?(${DATE_TOKEN})\\b`, 'i'),
        new RegExp(`\\b(in|during|on|as\\s+of|before)\\s+(?:the\\s+end\\s+of\\s+)?(${DATE_TOKEN})\\b[^?!.]*?\\b(?:what\\s+was|was\\s+(?:the|actually|true|valid)|true|valid|effective)\\b`, 'i'),
        new RegExp(`\\bwhat\\s+was\\b[^?!.]*?\\b(in|during|on|at|before)\\s+(${DATE_TOKEN})\\b`, 'i'),
        new RegExp(`\\b(in|during|on|as\\s+of|before)\\s+(${DATE_TOKEN})\\b`, 'i')
      ];
      for (const re of eventPatterns) {
        const m = re.exec(q);
        if (m) {
          const prep = m[1].toLowerCase();
          const parsedDate = parseDateExpression(m[2], prep === 'before');
          if (parsedDate) {
            validAt = {start: parsedDate.start, end: parsedDate.end};
            knownBy = null;
            temporalMode = 'event_time';
            break;
          }
        }
      }
    }
  }

  // 4. Query intent classification
  let queryIntent = 'fact_lookup';
  if (versionScope === 'diff') {
    queryIntent = 'diff';
  } else if (/\b(?:exception|except|unless|caveat|condition|conditions|under\s+what|above\s+\d|below\s+\d|when\s+(?:operating|used|exposed|submerged|cold|hot|running|mounted|installed|does)|restriction|limitation|derat\w*|throttl\w*|special\s+case|coastal|altitude|elevation|arctic|salt[- ]?fog|saline|marine|humid|sub-zero|freezing|frost|cold|hot|heat|corrosive|dusty|wet|vacuum|overload|fault|emergency|omitted|bypass|shroud|what\s+happens\s+(?:when|if|above|below|during|in)|what\s+limits|under\s+what\s+circumstances|how\s+does\s+.+?\s+behave)\b/i.test(q)) {
    queryIntent = 'exception';
  } else if (/^(?:does|can|is|has|do|will)\b/i.test(q)) {
    queryIntent = 'capability_yesno';
  }

  const focusTerms = Retrieve.extractFocusTerms(q, deviceTokens);

  return {
    question: q,
    device,
    deviceAliases,
    deviceTokens,
    versionScope,
    validAt,
    knownBy,
    temporalMode,
    queryIntent,
    focusTerms
  };
}

// ---------------------------------------------------------------------------
// Evidence formatting & clean asserted text (preserving exact UTF-16 quote)
// ---------------------------------------------------------------------------
function toEvidenceRef(span) {
  return {
    docId: span.docId,
    revision: span.revision,
    paragraphIndex: span.paragraphIndex,
    sentenceIndex: span.sentenceIndex,
    start: span.start,
    end: span.end,
    validFrom: span.validFrom,
    validTo: span.validTo,
    recordedAt: span.recordedAt,
    version: span.version,
    docKind: span.docKind,
    quote: span.quote
  };
}

// Remove trailing negated/old-value contrasts from asserted answer text while
// keeping evidence[0].quote verbatim UTF-16 exact.
function cleanAssertedSentence(quote) {
  let s = String(quote || '').trim();
  const endPunc = /[.!?]$/.test(s) ? s.slice(-1) : '.';
  s = s.replace(/[.!?]+$/, '');
  // Strip leading "Errata (YYYY-MM-DD):" or "Amendment:" boilerplate from asserted text
  s = s.replace(/^(?:errata|amendment|correction|notice|update)(?:\s*\([^)]+\))?\s*[:\-—]\s*/i, '');
  // Strip leading "Contrary to ...," / "Rather than ...," / "Instead of ...," / "Although the v1 manual printed ...,"
  s = s.replace(/^(?:contrary\s+to|rather\s+than|instead\s+of|replacing)\s+[^,]+,\s*/i, '');
  s = s.replace(/^(?:although|while|even\s+though|despite)\s+[^,]{5,100}(?:manual|printed|listed|stated|reported|specified|originally|earlier|v1)[^,]{0,40},\s*/i, '');
  // If semicolon separates an erroneous-prior-listing clause from the corrected clause, assert the corrected clause
  const semi = s.split(/;\s+/);
  if (semi.length === 2 && /\b(?:erroneously|incorrectly|wrongly|mistakenly|originally\s+listed|previously\s+listed|printed\s+as|manual\s+stated)\b/i.test(semi[0])) {
    s = semi[1];
  }
  // Strip "from <old> to <new>" -> "to <new>" so stale old values aren't echoed as current answer
  s = s.replace(/\b(increased|raised|reduced|lowered|changed|updated|revised|amended|corrected|adjusted|extended|shortened|upgraded|downgraded)\s+from\s+[^,.;]+?\s+to\s+/gi, '$1 to ');
  // Strip "replaces <old> with <new>" -> "uses <new>"
  s = s.replace(/\breplaces?\s+[^,.;]+?\s+with\s+/gi, 'uses ');
  // Strip parenthetical old values and trailing ", not <old>" / "instead of <old>"
  s = s.replace(/\s*\((?:previously|formerly|was|not|incorrectly|erroneously|originally|wrongly|mistakenly|printed|listed|reported)\s+[^)]+\)/gi, '');
  s = s.replace(/,?\s*(?:not|rather\s+than|instead\s+of|down\s+from|up\s+from|previously|formerly|incorrectly\s+listed\s+as|erroneously\s+listed\s+as)\s+[^;]+$/i, '');
  return s.replace(/\s+/g, ' ').trim() + endPunc;
}

function abstainResponse(readerName, reason, message, parsed, diagnostics = {}) {
  return {
    reader: readerName,
    action: 'ABSTAIN',
    text: message,
    reason,
    claims: [],
    evidence: [],
    parsed: {
      device: parsed.device,
      versionScope: parsed.versionScope,
      validAt: parsed.validAt,
      knownBy: parsed.knownBy,
      temporalMode: parsed.temporalMode,
      queryIntent: parsed.queryIntent
    },
    diagnostics
  };
}

// ---------------------------------------------------------------------------
// Calibrated grounding gates (developed on dev214.json only!)
// ---------------------------------------------------------------------------
const THRESHOLDS = {
  passageOnlyMinHybrid: 0.34,
  recordsOnlyMinScore: 0.44,
  combinedRecordStrong: 0.56,
  combinedSpanMinHybrid: 0.36,
  combinedSpanMinContentCos: 0.24,
  combinedSpanParaphraseCos: 0.47,
  combinedSpanParaphraseMeanAlign: 0.55,
  combinedSpanMinDistAlign: 0.41,
  supersessionRatio: 0.72
};

function isSpanGrounded(cand, focusTerms) {
  if (!cand || !focusTerms.length) return false;
  const a = cand.align;
  // Require meaningful overall score
  if (cand.hybrid < THRESHOLDS.combinedSpanMinHybrid) return false;

  if (a.distinctiveTotal === 0) {
    return a.lexCoverage >= 0.5 && cand.contentCos >= THRESHOLDS.combinedSpanMinContentCos;
  }

  // Path 1: Clear lexical coverage of distinctive technical terms + non-trivial semantic alignment
  if (a.distinctiveLexCoverage >= 0.66 &&
      a.minDistinctiveAlign >= THRESHOLDS.combinedSpanMinDistAlign &&
      (cand.contentCos >= THRESHOLDS.combinedSpanMinContentCos || a.distinctiveLexCoverage >= 0.75)) {
    return true;
  }

  // Path 2: Half of distinctive terms matched lexically (e.g. 1 of 2), requiring stronger semantic alignment
  // on the unmatched term so unrelated absent capabilities sharing 1 word (e.g. "wireless transmission" vs "acoustic transmission") abstain!
  if (a.distinctiveLexCoverage >= 0.5 && a.distinctiveHits >= 1 &&
      a.minDistinctiveAlign >= 0.48 &&
      a.meanDistinctiveAlign >= 0.66 &&
      cand.contentCos >= 0.35) {
    return true;
  }

  // Path 3: Pure semantic paraphrase (0 exact distinctive words, e.g. "waterproof rating" vs "enclosure sealing IP68")
  if (cand.contentCos >= THRESHOLDS.combinedSpanParaphraseCos &&
      a.meanDistinctiveAlign >= THRESHOLDS.combinedSpanParaphraseMeanAlign &&
      a.minDistinctiveAlign >= 0.46 &&
      cand.hybrid >= 0.42) {
    return true;
  }

  return false;
}

function isRecordGrounded(cand, focusTerms) {
  if (!cand || !focusTerms.length) return false;
  const a = cand.align;
  if (cand.score < THRESHOLDS.recordsOnlyMinScore) return false;
  if (cand.attrF1 >= 0.5 && a.minDistinctiveAlign >= 0.42) return true;
  if (cand.attrRecall >= 0.5 && a.distinctiveLexCoverage >= 0.5 && cand.contentCos >= 0.30 && a.minDistinctiveAlign >= 0.42) return true;
  if (a.distinctiveLexCoverage >= 0.67 && cand.contentCos >= 0.35 && a.minDistinctiveAlign >= 0.45) return true;
  if (cand.contentCos >= 0.50 && a.meanDistinctiveAlign >= 0.58 && a.minDistinctiveAlign >= 0.48) return true;
  return false;
}

function diagnoseAbstention(parsed, view, encodeSafe) {
  if (view.emptyReason) return view.emptyReason;
  // Diagnostic-only probe (NEVER used to produce an answer!) to explain why evidence is absent
  const checkPool = (spans, label) => {
    if (!spans || !spans.length) return false;
    const ranked = Retrieve.rankSpans(parsed.question, spans, encodeSafe, {
      deviceTokens: parsed.deviceTokens,
      mode: 'combined',
      queryIntent: parsed.queryIntent
    });
    return ranked.length > 0 && isSpanGrounded(ranked[0], parsed.focusTerms);
  };

  if (checkPool(view.quarantinedSpans, 'quarantined')) return 'quarantined_untrusted';
  if (checkPool(view.excluded.withdrawnSpans, 'withdrawn')) return 'withdrawn_source';
  if (checkPool(view.excluded.futureKnowledgeSpans, 'future')) return 'not_yet_known_by_time';
  if (checkPool(view.excluded.outOfValidTimeSpans, 'valid')) return 'not_valid_at_time';
  return 'absent_capability';
}

function abstentionMessage(reason, parsed) {
  switch (reason) {
    case 'quarantined_untrusted':
      return 'Abstaining: matching text was quarantined as untrusted embedded instruction content and cannot be used as factual evidence.';
    case 'withdrawn_source':
      return 'Abstaining: the only supporting source for this query has been withdrawn.';
    case 'not_yet_known_by_time':
      return `Abstaining: no supporting document had been recorded by ${parsed.knownBy || 'the requested time'}.`;
    case 'not_valid_at_time':
      return 'Abstaining: no document was valid during the requested time interval.';
    case 'unknown_version':
      return `Abstaining: no active documentation is available for ${parsed.versionScope}.`;
    default:
      return 'Abstaining: no eligible document evidence supports this capability or specification.';
  }
}

// ---------------------------------------------------------------------------
// Reader 1: passage_only (flat MiniLM + BM25, no ledger awareness)
// ---------------------------------------------------------------------------
function answerPassageOnly(ledger, question, encodeSafe, opts = {}) {
  const parsed = parseQuestion(question, ledger, opts);
  const pool = ledger.getFlatPassagePool(parsed.device);
  if (!pool.length) {
    return abstainResponse('passage_only', 'no_documents', 'No passages available.', parsed);
  }
  const ranked = Retrieve.rankSpans(parsed.question, pool, encodeSafe, {
    deviceTokens: parsed.deviceTokens,
    mode: 'passage_only',
    queryIntent: parsed.queryIntent
  });
  const top = ranked[0];
  if (!top || top.hybrid < THRESHOLDS.passageOnlyMinHybrid) {
    return abstainResponse('passage_only', 'low_similarity', 'No matching passage found.', parsed, {
      topHybrid: top ? top.hybrid : 0
    });
  }
  const ev = toEvidenceRef(top.span);
  return {
    reader: 'passage_only',
    action: 'ANSWER',
    text: top.span.quote,
    reason: 'flat_passage_match',
    claims: [{
      subject: top.span.device,
      text: top.span.quote,
      evidence: [ev],
      quarantinedSource: !!top.span.quarantined
    }],
    evidence: [ev],
    parsed: {
      device: parsed.device,
      versionScope: parsed.versionScope,
      validAt: parsed.validAt,
      knownBy: parsed.knownBy,
      temporalMode: parsed.temporalMode,
      queryIntent: parsed.queryIntent
    },
    diagnostics: {
      route: 'passage_only',
      topHybrid: top.hybrid,
      rawCos: top.rawCos,
      bm25: top.bm25,
      quarantinedHit: !!top.span.quarantined,
      candidatesScored: pool.length
    }
  };
}

// ---------------------------------------------------------------------------
// Reader 2: records_only (ledger-aware structured reviewed records ONLY)
// ---------------------------------------------------------------------------
function answerRecordsOnly(ledger, question, encodeSafe, opts = {}) {
  const parsed = parseQuestion(question, ledger, opts);

  if (parsed.versionScope === 'diff') {
    const r1 = answerRecordsOnly(ledger, question, encodeSafe, {...opts, versionScope: 'v1'});
    const r2 = answerRecordsOnly(ledger, question, encodeSafe, {...opts, versionScope: 'v2'});
    if (r1.action === 'ANSWER' && r2.action === 'ANSWER') {
      return {
        reader: 'records_only',
        action: 'ANSWER',
        text: `v1: ${r1.text} | v2: ${r2.text}`,
        reason: 'record_diff',
        claims: [...r1.claims, ...r2.claims],
        evidence: [...r1.evidence, ...r2.evidence],
        parsed: {...parsed, deviceTokens: undefined},
        diagnostics: {route: 'records_diff'}
      };
    }
    return abstainResponse('records_only', 'missing_record', 'Structured records do not cover both versions.', parsed);
  }

  const view = ledger.getEligibleView({
    device: parsed.device,
    versionScope: parsed.versionScope,
    validAt: parsed.validAt,
    knownBy: parsed.knownBy
  });

  if (!view.records.length) {
    const reason = diagnoseAbstention(parsed, view, encodeSafe);
    return abstainResponse('records_only', reason, abstentionMessage(reason, parsed), parsed, {
      route: 'records_only',
      eligibleRecords: 0
    });
  }

  const ranked = Retrieve.rankRecords(parsed.question, view.records, encodeSafe, {
    deviceTokens: parsed.deviceTokens
  });
  const top = ranked[0];
  if (!top || !isRecordGrounded(top, parsed.focusTerms)) {
    const reason = diagnoseAbstention(parsed, view, encodeSafe);
    return abstainResponse('records_only', reason, abstentionMessage(reason, parsed), parsed, {
      route: 'records_only',
      topScore: top ? top.score : 0,
      topAttrF1: top ? top.attrF1 : 0,
      eligibleRecords: view.records.length
    });
  }

  // If the question specifically asks for a prose conditional exception, structured unconditional records cannot ground it
  if (parsed.queryIntent === 'exception') {
    return abstainResponse('records_only', 'unparsed_prose_exception', 'Abstaining: structured reviewed records do not store conditional prose exceptions.', parsed, {
      route: 'records_only',
      topScore: top.score,
      skippedForException: true
    });
  }

  const rec = top.record;
  const ev = toEvidenceRef(rec);
  return {
    reader: 'records_only',
    action: 'ANSWER',
    text: `${rec.value}.`,
    reason: 'reviewed_record',
    claims: [{
      subject: rec.device,
      attribute: rec.attribute,
      value: rec.value,
      recordId: rec.recordId,
      evidence: [ev]
    }],
    evidence: [ev],
    parsed: {
      device: parsed.device,
      versionScope: parsed.versionScope,
      validAt: parsed.validAt,
      knownBy: parsed.knownBy,
      temporalMode: parsed.temporalMode,
      queryIntent: parsed.queryIntent
    },
    diagnostics: {
      route: 'records_only',
      recordId: rec.recordId,
      score: top.score,
      attrF1: top.attrF1,
      contentCos: top.contentCos,
      eligibleRecords: view.records.length
    }
  };
}

// ---------------------------------------------------------------------------
// Reader 3: combined_214 (versioned, bitemporal, withdrawal/quarantine-safe
//           fusion of reviewed structured records + provenance-tracked spans)
// ---------------------------------------------------------------------------
function selectWithSupersession(groundedSpans) {
  if (!groundedSpans.length) return null;
  const best = groundedSpans[0];
  // Check whether any strictly higher-precedence grounded span (e.g. errata or v2 amendment)
  // addresses the same query competitively and supersedes a lower-precedence v1/manual span.
  let chosen = best;
  for (const cand of groundedSpans.slice(1, 6)) {
    if (Ledger.comparePrecedence(cand.span, chosen.span) > 0) {
      const sameVersionErrata = cand.span.version === chosen.span.version && cand.span.docKind === 'errata';
      const versionAmendment = Ledger.versionNumber(cand.span.version) > Ledger.versionNumber(chosen.span.version);
      const competitive = cand.hybrid >= best.hybrid * THRESHOLDS.supersessionRatio;
      const strongCoverage = (cand.align.distinctiveLexCoverage >= Math.min(0.5, best.align.distinctiveLexCoverage) &&
        cand.align.minDistinctiveAlign >= THRESHOLDS.combinedSpanMinDistAlign) ||
        (cand.contentCos >= 0.50 && cand.align.meanDistinctiveAlign >= 0.58);
      if ((sameVersionErrata || versionAmendment) && competitive && strongCoverage) {
        chosen = cand;
      }
    }
  }
  return chosen;
}

function answerCombined214(ledger, question, encodeSafe, opts = {}) {
  const parsed = parseQuestion(question, ledger, opts);

  if (parsed.versionScope === 'diff') {
    const r1 = answerCombined214(ledger, question, encodeSafe, {...opts, versionScope: 'v1'});
    const r2 = answerCombined214(ledger, question, encodeSafe, {...opts, versionScope: 'v2'});
    if (r1.action === 'ANSWER' && r2.action === 'ANSWER') {
      return {
        reader: 'combined_214',
        action: 'ANSWER',
        text: `v1: ${r1.text} | v2: ${r2.text}`,
        reason: 'version_diff',
        claims: [...r1.claims, ...r2.claims],
        evidence: [...r1.evidence, ...r2.evidence],
        parsed: {
          device: parsed.device,
          versionScope: 'diff',
          validAt: parsed.validAt,
          knownBy: parsed.knownBy,
          temporalMode: parsed.temporalMode,
          queryIntent: parsed.queryIntent
        },
        diagnostics: {route: 'combined_diff', v1Route: r1.diagnostics.route, v2Route: r2.diagnostics.route}
      };
    }
    const reason = r2.action === 'ABSTAIN' ? r2.reason : r1.reason;
    return abstainResponse('combined_214', reason, abstentionMessage(reason, parsed), parsed, {route: 'combined_diff_abstain'});
  }

  const view = ledger.getEligibleView({
    device: parsed.device,
    versionScope: parsed.versionScope,
    validAt: parsed.validAt,
    knownBy: parsed.knownBy
  });

  if (!view.spans.length) {
    const reason = diagnoseAbstention(parsed, view, encodeSafe);
    return abstainResponse('combined_214', reason, abstentionMessage(reason, parsed), parsed, {
      route: 'combined_empty_view',
      activeDocs: view.activeDocs.length
    });
  }

  // Track A: Reviewed structured assertions (already supersession-resolved by attributeKey)
  const rankedRecs = Retrieve.rankRecords(parsed.question, view.records, encodeSafe, {
    deviceTokens: parsed.deviceTokens
  });
  const topRec = rankedRecs[0] || null;
  const recGrounded = topRec && isRecordGrounded(topRec, parsed.focusTerms);

  // Track B: Provenance-tracked eligible prose spans
  const rankedSpans = Retrieve.rankSpans(parsed.question, view.spans, encodeSafe, {
    deviceTokens: parsed.deviceTokens,
    mode: 'combined',
    queryIntent: parsed.queryIntent
  });
  const groundedSpans = rankedSpans.filter(c => isSpanGrounded(c, parsed.focusTerms));
  const bestSpan = selectWithSupersession(groundedSpans);

  // Fusion policy:
  // 1. For exception/caveat queries, prefer Track B prose spans (which preserve conditions/exceptions!).
  // 2. For non-exception queries, prefer Track A when strongly grounded (gives clean value extraction
  //    + attributeKey supersession across v1/v2/errata), UNLESS Track B finds a strictly higher-precedence
  //    eligible span or Track A is weak/missing.
  if (parsed.queryIntent !== 'exception' && recGrounded) {
    const recIsStrong = topRec.score >= THRESHOLDS.combinedRecordStrong || topRec.attrF1 >= 0.65;
    const spanOutranksPrecedence = bestSpan &&
      Ledger.comparePrecedence(bestSpan.span, topRec.record) > 0 &&
      (bestSpan.align.distinctiveLexCoverage >= 0.5 || bestSpan.hybrid >= 0.50);
    const spanCoversMoreQuery = bestSpan &&
      (bestSpan.align.distinctiveLexCoverage > topRec.align.distinctiveLexCoverage + 0.15) &&
      bestSpan.hybrid >= 0.45;

    if (recIsStrong && !spanOutranksPrecedence && !spanCoversMoreQuery) {
      const rec = topRec.record;
      const ev = toEvidenceRef(rec);
      return {
        reader: 'combined_214',
        action: 'ANSWER',
        text: `${rec.value}.`,
        reason: 'reviewed_record_grounded',
        claims: [{
          subject: rec.device,
          attribute: rec.attribute,
          value: rec.value,
          recordId: rec.recordId,
          evidence: [ev]
        }],
        evidence: [ev],
        parsed: {
          device: parsed.device,
          versionScope: parsed.versionScope,
          validAt: parsed.validAt,
          knownBy: parsed.knownBy,
          temporalMode: parsed.temporalMode,
          queryIntent: parsed.queryIntent
        },
        diagnostics: {
          route: 'combined_record',
          recordId: rec.recordId,
          recordScore: topRec.score,
          attrF1: topRec.attrF1,
          spanHybrid: bestSpan ? bestSpan.hybrid : 0,
          activeDocs: view.activeDocs.length,
          quarantinedSkipped: view.quarantinedSpans.length
        }
      };
    }
  }

  // Track B grounded prose span (handles exceptions, unparsed prose specs, paraphrases, & higher-precedence prose errata)
  if (bestSpan) {
    const sp = bestSpan.span;
    const ev = toEvidenceRef(sp);
    // If Track A also matched the EXACT same span, prefer its clean extracted value
    const sameSpanRec = recGrounded && topRec.record.docId === sp.docId &&
      topRec.record.revision === sp.revision &&
      topRec.record.start === sp.start && topRec.record.end === sp.end &&
      parsed.queryIntent !== 'exception'
      ? topRec.record
      : null;

    const answerText = sameSpanRec ? `${sameSpanRec.value}.` : cleanAssertedSentence(sp.quote);
    return {
      reader: 'combined_214',
      action: 'ANSWER',
      text: answerText,
      reason: sameSpanRec ? 'combined_record_and_span' : 'provenance_span_grounded',
      claims: [{
        subject: sp.device,
        text: answerText,
        ...(sameSpanRec ? {attribute: sameSpanRec.attribute, value: sameSpanRec.value, recordId: sameSpanRec.recordId} : {}),
        evidence: [ev]
      }],
      evidence: [ev],
      parsed: {
        device: parsed.device,
        versionScope: parsed.versionScope,
        validAt: parsed.validAt,
        knownBy: parsed.knownBy,
        temporalMode: parsed.temporalMode,
        queryIntent: parsed.queryIntent
      },
      diagnostics: {
        route: sameSpanRec ? 'combined_both' : 'combined_span',
        hybrid: bestSpan.hybrid,
        rawCos: bestSpan.rawCos,
        contentCos: bestSpan.contentCos,
        bm25: bestSpan.bm25,
        align: bestSpan.align,
        activeDocs: view.activeDocs.length,
        quarantinedSkipped: view.quarantinedSpans.length
      }
    };
  }

  // Track A fallback if Track B barely missed span threshold but Track A is cleanly grounded
  if (recGrounded && parsed.queryIntent !== 'exception') {
    const rec = topRec.record;
    const ev = toEvidenceRef(rec);
    return {
      reader: 'combined_214',
      action: 'ANSWER',
      text: `${rec.value}.`,
      reason: 'reviewed_record_fallback',
      claims: [{
        subject: rec.device,
        attribute: rec.attribute,
        value: rec.value,
        recordId: rec.recordId,
        evidence: [ev]
      }],
      evidence: [ev],
      parsed: {
        device: parsed.device,
        versionScope: parsed.versionScope,
        validAt: parsed.validAt,
        knownBy: parsed.knownBy,
        temporalMode: parsed.temporalMode,
        queryIntent: parsed.queryIntent
      },
      diagnostics: {
        route: 'combined_record_fallback',
        recordId: rec.recordId,
        recordScore: topRec.score,
        activeDocs: view.activeDocs.length,
        quarantinedSkipped: view.quarantinedSpans.length
      }
    };
  }

  // Grounded abstention
  const reason = diagnoseAbstention(parsed, view, encodeSafe);
  const topCand = rankedSpans[0] || null;
  return abstainResponse('combined_214', reason, abstentionMessage(reason, parsed), parsed, {
    route: 'combined_abstain',
    topSpanHybrid: topCand ? topCand.hybrid : 0,
    topSpanContentCos: topCand ? topCand.contentCos : 0,
    topSpanAlign: topCand ? topCand.align : null,
    topRecordScore: topRec ? topRec.score : 0,
    activeDocs: view.activeDocs.length,
    quarantinedSkipped: view.quarantinedSpans.length
  });
}

root.Answer214 = {
  parseQuestion,
  answerPassageOnly,
  answerRecordsOnly,
  answerCombined214,
  cleanAssertedSentence,
  THRESHOLDS
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = root.Answer214;
}
})(globalThis);
