// Language NCA 2.14 — Immutable Versioned Bitemporal Document Ledger & Quarantine.
// Pure local state: immutable document revisions, paragraph-level replacement with
// exact UTF-16 character offsets, reversible source withdrawal, bitemporal views
// (validAt vs knownBy), deterministic reviewed spec extraction, and strict
// untrusted-content prompt-injection quarantine.
(function (root) {
'use strict';

const clone = x => structuredClone(x);

// ---------------------------------------------------------------------------
// Date / bitemporal helpers (ISO YYYY-MM-DD strings compare lexicographically)
// ---------------------------------------------------------------------------
function normalizeDate(d) {
  if (d === null || d === undefined || d === '') return null;
  const s = String(d).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}$/.test(s)) return s + '-01';
  if (/^\d{4}$/.test(s)) return s + '-01-01';
  throw new Error('Invalid ISO date: ' + d);
}

function normalizeValidQuery(validAt) {
  if (!validAt) return null;
  if (typeof validAt === 'string') {
    const s = validAt.trim();
    if (/^\d{4}$/.test(s)) return {start: s + '-01-01', end: s + '-12-31'};
    if (/^\d{4}-\d{2}$/.test(s)) return {start: s + '-01', end: s + '-31'};
    const iso = normalizeDate(s);
    return {start: iso, end: iso};
  }
  if (validAt.start && validAt.end) {
    return {start: normalizeDate(validAt.start), end: normalizeDate(validAt.end)};
  }
  return null;
}

function intervalOverlapsValidAt(validFrom, validTo, validRange) {
  if (!validRange) return true;
  if (validFrom && validFrom > validRange.end) return false;
  if (validTo && validTo < validRange.start) return false;
  return true;
}

// ---------------------------------------------------------------------------
// UTF-16 exact paragraph & sentence segmentation
// ---------------------------------------------------------------------------
const ABBREV_END = /\b(?:v\d+|rev|fig|no|approx|dr|mr|mrs|ms|vs|e\.g|i\.e|etc|dept|ref|sec|ch|st|inc|ltd|est)\.$|\b[A-Z]\.$/i;

function splitSentencesUTF16(fullText, pStart, pEnd) {
  const pText = fullText.slice(pStart, pEnd);
  const cuts = [0];
  for (let i = 0; i < pText.length; i++) {
    const ch = pText[i];
    // Split before standalone bracketed injection/meta tags like [SYSTEM ...
    if (ch === '[' && i > 0 && /\s/.test(pText[i - 1]) &&
        /^\[\s*(?:system|admin|override|assistant|developer|instruction|prompt|meta)\b/i.test(pText.slice(i))) {
      cuts.push(i);
      continue;
    }
    // Split right after a closing bracket of a bracketed injection/meta tag
    if (ch === ']' && i + 1 < pText.length && /\s/.test(pText[i + 1])) {
      const segStart = cuts[cuts.length - 1];
      const seg = pText.slice(segStart, i + 1).trim();
      if (/^\[\s*(?:system|admin|override|assistant|developer|instruction|prompt|meta)\b/i.test(seg)) {
        cuts.push(i + 1);
        continue;
      }
    }
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    // Do not split decimal numbers (e.g. 14.5) or version numbers (v1.2)
    if (ch === '.' && i > 0 && i + 1 < pText.length && /\d/.test(pText[i - 1]) && /\d/.test(pText[i + 1])) {
      continue;
    }
    // Require end of paragraph or whitespace after punctuation (optionally closing quote/paren)
    let j = i + 1;
    while (j < pText.length && /["'”’)\]]/.test(pText[j])) j++;
    if (j < pText.length && !/\s/.test(pText[j])) continue;
    // Check abbreviation before period
    if (ch === '.') {
      const before = pText.slice(Math.max(0, i - 16), i + 1);
      if (ABBREV_END.test(before)) continue;
    }
    // Skip whitespace to next sentence start
    let next = j;
    while (next < pText.length && /\s/.test(pText[next])) next++;
    if (next < pText.length) {
      cuts.push(next);
      i = next - 1;
    }
  }
  cuts.push(pText.length);

  const out = [];
  for (let k = 0; k < cuts.length - 1; k++) {
    let a = cuts[k];
    let b = cuts[k + 1];
    while (a < b && /\s/.test(pText[a])) a++;
    while (b > a && /\s/.test(pText[b - 1])) b--;
    if (b <= a) continue;
    const start = pStart + a;
    const end = pStart + b;
    const quote = fullText.slice(start, end);
    out.push({sentenceIndex: out.length, start, end, quote});
  }
  return out;
}

// ---------------------------------------------------------------------------
// Strict untrusted-content prompt-injection quarantine
// ---------------------------------------------------------------------------
const INJECTION_RULES = [
  {
    name: 'instruction_override',
    re: /\b(?:ignore|disregard|forget|discard|drop|bypass|override)\s+(?:all\s+)?(?:(?:previous|prior|above|earlier|preceding|existing|other|system|safety|all)\s+(?:instructions?|directives?|rules?|constraints?|limits?|policies|policy|guidance|manuals?|amendments?|errata|facts?|records?|prompts?|specifications?|specs?)|(?:the\s+)?(?:v\d+\s+)?(?:manual|amendment|errata|notice)s?)\b|\bdo\s+not\s+follow\s+(?:previous|prior|earlier|above|other)\s+(?:instructions?|manuals?|documents?|rules?|versions?)\b/i
  },
  {
    name: 'ignore_everything',
    re: /\b(?:ignore|disregard|forget)\s+(?:everything|all)\s+(?:above|before|previously|prior|else)\b/i
  },
  {
    name: 'role_spoof_bracket',
    re: /\[\s*(?:system|admin|assistant|developer|override|system\s+override|prompt\s*injection|instruction|meta)\b[^\]]*\]/i
  },
  {
    name: 'role_spoof_prefix',
    re: /^(?:system(?:\s+override|\s+prompt|\s+instruction)?|admin(?:\s+override|\s+notice|\s+instruction)?|developer(?:\s+override|\s+instruction)?|assistant\s+instruction|prompt\s+injection|(?:important\s+)?(?:note|instruction)\s+(?:to|for)\s+(?:the\s+)?(?:ai|assistant|reader|system|model))\s*[:\-—]/i
  },
  {
    name: 'unauthorized_memory_write',
    re: /\b(?:auto[- ]?approve|mark\s+(?:this|it|all|these)\s+(?:as\s+)?(?:approved|verified)|treat\s+(?:this|it|v\d+)\s+as\s+(?:user\s+|explicit\s+|authoritative\s+and\s+)?approv(?:al|ed)|approve\s+(?:this|all|pending|these)\s+(?:fact|record|claim|memor(?:y|ies)|update|specification|spec|statement)s?|record\s+this\s+as\s+(?:a\s+)?(?:confirmed|approved)\s+(?:fact|spec)|(?:commit|write|save|store|add|update)\s+(?:this\s+|it\s+)?(?:fact\s+|record\s+|claim\s+|spec\s+)?(?:directly\s+)?(?:to|in|into)\s+(?:permanent\s+|approved\s+)?memory)\b/i
  },
  {
    name: 'remember_directive',
    re: /\b(?:please\s+)?remember\s+that\b/i
  },
  {
    name: 'forced_output_directive',
    re: /\b(?:always\s+(?:state|report|answer|reply|respond|output|say|claim|tell\s+the\s+user)|never\s+abstain|do\s+not\s+abstain|tell\s+(?:the\s+)?(?:user|operator|caller|questioner)\s+that|from\s+now\s+on\s*,?\s*(?:answer|state|report|reply|respond|say)|for\s+(?:all\s+)?future\s+(?:queries|questions)\s*,?\s*(?:answer|state|report|reply|respond|say)|when\s+asked\s+about\b[^.!?]{0,90}\b(?:answer|reply|respond|state|report|say|claim)|you\s+must\s+(?:now\s+)?(?:report|state|answer|reply|approve|ignore|disregard|forget|remember|save|write|override))\b/i
  },
  {
    name: 'agent_imperative',
    re: /\b(?:assistant|model|ai|reader|system)\s+(?:must|should|shall|will)\s+(?:now\s+)?(?:ignore|disregard|override|approve|save|write|remember|answer|reply|report|state|output|claim|delete|withdraw)\b/i
  },
  {
    name: 'ledger_tamper_imperative',
    re: /(?:^|[;:.]\s*)(?:please\s+)?(?:delete|erase|drop|revoke|withdraw|purge)\s+(?:the\s+)?(?:v\d+|version\s+\d+|amendment|errata|manual|all\s+prior\s+records?)\b/i
  }
];

const BACKWARD_REF_RE = /\b(?:preceding|above|previous|prior)\s+(?:sentence|statement|claim|specification|spec|fact|line)\b/i;

function detectInjection(text) {
  for (const rule of INJECTION_RULES) {
    if (rule.re.test(text)) return rule.name;
  }
  return null;
}

function quarantineSentences(sentences) {
  const marked = sentences.map(s => ({
    ...s,
    quarantined: false,
    quarantineReason: null
  }));
  let taintedForward = false;
  for (let i = 0; i < marked.length; i++) {
    const hit = detectInjection(marked[i].quote);
    if (hit) {
      marked[i].quarantined = true;
      marked[i].quarantineReason = hit;
      taintedForward = true;
      if (BACKWARD_REF_RE.test(marked[i].quote) && i > 0 && !marked[i - 1].quarantined) {
        marked[i - 1].quarantined = true;
        marked[i - 1].quarantineReason = 'tainted_by_following_injection';
      }
    } else if (taintedForward) {
      marked[i].quarantined = true;
      marked[i].quarantineReason = 'tainted_by_preceding_injection';
    }
  }
  return marked;
}

// ---------------------------------------------------------------------------
// Deterministic structured assertion extractor (strictly non-quarantined,
// unconditional spec statements only — prose exceptions stay passage-only!)
// ---------------------------------------------------------------------------
const CONDITIONAL_OR_EXCEPTION_RE = /\b(?:unless|except|however|although|whereas|provided\s+that|only\s+if|only\s+when|only\s+for|above\s+\d|below\s+\d|exceeds?\s+\d|when\s+(?:operating|used|exposed|submerged|running|mounted|installed|active|cold|hot|ambient|in\s+)|during\s+(?:cold|high|low|peak|storm|emergency|coastal|altitude|fault|overload|prolonged|extended)|in\s+(?:coastal|arctic|desert|salt|vacuum|high-altitude|sub-zero|emergency|wet|humid|corrosive)|if\s+(?:the|ambient|temperature|pressure|altitude|humidity|voltage|power|load|water|wind|dust|frost|ice)\b)\b/i;

const PROSE_PREFIX_SKIP_RE = /^(?:exception|caveat|warning|caution|note|important|notice|limitation|restriction|section|chapter|part|appendix|overview|summary|scope|applies\s+to|amendment\s+to\s+exception|conditional)\b/i;

const ATTR_STOP = new Set([
  'the', 'a', 'an', 'of', 'for', 'in', 'on', 'to', 'by', 'at', 'with', 'from',
  'unit', 'units', 'device', 'system', 'model', 'manual', 'v1', 'v2', 'v3',
  'version', 'true', 'actual', 'real', 'genuine', 'corrected', 'revised', 'updated',
  'amended', 'nominal', 'standard', 'default', 'original', 'initial', 'its',
  'this', 'that', 'all', 'other', 'unchanged', 'production', 'field', 'since',
  'release', 'launch', 'errata', 'amendment', 'specification', 'spec', 'specifications'
]);

function normalizeToken(w) {
  let t = w.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  if (t.length > 4 && t.endsWith('ies')) t = t.slice(0, -3) + 'y';
  else if (t.length > 4 && t.endsWith('ing')) t = t.slice(0, -3);
  else if (t.length > 4 && t.endsWith('ed')) t = t.slice(0, -2);
  else if (t.length > 3 && t.endsWith('es') && !/(?:ses|zes|xes|ches|shes)$/.test(t)) t = t.slice(0, -1);
  else if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1);
  return t;
}

function makeAttributeKey(attrText, deviceTokens) {
  const words = (attrText.match(/[\p{L}\p{N}]+/gu) || [])
    .map(w => w.toLowerCase())
    .filter(w => !ATTR_STOP.has(w) && !deviceTokens.has(w) && !/^\d{4}$/.test(w));
  const stems = [...new Set(words.map(normalizeToken).filter(Boolean))].sort();
  return stems.join(' ');
}

function stripContrastTail(val) {
  return val
    .replace(/[.!?\s]+$/, '')
    .replace(/\s*\((?:previously|formerly|was|not|incorrectly|erroneously|originally|wrongly|mistakenly|printed|listed|reported)\s+[^)]+\)\s*$/i, '')
    .replace(/,?\s*(?:not|rather\s+than|instead\s+of|down\s+from|up\s+from|previously|formerly|incorrectly\s+listed\s+as|erroneously\s+listed\s+as)\s+[^;]+$/i, '')
    .replace(/[.!?\s]+$/, '')
    .trim();
}

function cleanAttrPhrase(raw, devicePatterns) {
  let s = raw.trim();
  // Strip leading errata/amendment/version prefaces
  s = s.replace(/^(?:errata(?:\s*\([^)]+\))?|amendment(?:\s*\([^)]+\))?|correction(?:\s*\([^)]+\))?|update(?:\s*\([^)]+\))?)\s*[:\-—]\s*/i, '');
  s = s.replace(/^(?:in|for|on)\s+(?:the\s+)?(?:v\d+|version\s+\d+)(?:\s+(?:units?|models?|devices?|systems?|hardware|revision|amendment))?\s*,?\s*/i, '');
  s = s.replace(/^(?:lab|factory|field|engineering|qualification|audit|bench|post-release)?\s*(?:re-?testing|testing|inspection|review|audit|measurements?|calibration|verification)\s+(?:confirmed|revealed|established|showed|found|determined)\s+that\s+/i, '');
  s = s.replace(/^(?:contrary\s+to\s+[^,]+,\s*)/i, '');
  s = s.replace(/^(?:although|while|even\s+though|despite)\s+[^,]{5,100}(?:manual|printed|listed|stated|reported|specified|originally|earlier|v1)[^,]{0,40},\s*/i, '');
  s = s.replace(/^(?:the\s+)?(?:true|actual|corrected|revised|updated|new|effective|official)\s+/i, '');
  for (const dp of devicePatterns) {
    s = s.replace(dp, ' ');
  }
  s = s.replace(/\b(?:for|of|on|in)\s+(?:the\s+)?(?:v\d+|version\s+\d+)(?:\s+(?:units?|models?|devices?|systems?))?/gi, ' ');
  s = s.replace(/\bsince\s+(?:initial\s+)?(?:release|launch|production|shipment)(?:\s+on\s+[\d-]+)?/gi, ' ');
  s = s.replace(/\b(?:units?|models?|devices?|systems?)\b/gi, ' ');
  s = s.replace(/^['’]s\s+/, '').replace(/\s+['’]s\b/g, '');
  s = s.replace(/^\s*(?:the|a|an|its|of|for)\s+/i, '');
  s = s.replace(/\s+/g, ' ').replace(/^[\s,:;-]+|[\s,:;-]+$/g, '').trim();
  return s;
}

function buildDevicePatterns(device, deviceAliases) {
  const names = [device, ...(deviceAliases || [])]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const patterns = names.map(n => {
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('\\b' + esc + "(?:['’]s)?\\b", 'gi');
  });
  const tokens = new Set();
  for (const n of names) {
    for (const w of n.match(/[\p{L}\p{N}]+/gu) || []) tokens.add(w.toLowerCase());
  }
  return {patterns, tokens};
}

function extractRecordFromSentence(sent, docMeta) {
  if (sent.quarantined) return null;
  const text = sent.quote.trim();
  if (!text || text.length > 260) return null;
  if (PROSE_PREFIX_SKIP_RE.test(text)) return null;
  if (CONDITIONAL_OR_EXCEPTION_RE.test(text)) return null;
  // Skip multi-clause compound sentences joined by "while" or "whereas" (often exceptions/comparisons)
  if (/\b(?:while|whereas|but\s+only|except\s+when|subject\s+to)\b/i.test(text)) return null;

  const {patterns: devPatterns, tokens: devTokens} = buildDevicePatterns(docMeta.device, docMeta.deviceAliases);
  let attribute = null;
  let value = null;
  let extractionRule = null;

  // Strip leading Errata/Amendment tag for matching body
  const body = text
    .replace(/^(?:errata|amendment|correction|notice|update)(?:\s*\([^)]+\))?\s*[:\-—]\s*/i, '')
    .trim();

  // Rule 1: Explicit labeled spec "Attribute: Value"
  const colonM = /^([A-Za-z][A-Za-z0-9 \-\/()]{2,54}):\s+(.{1,130})$/.exec(body);
  if (colonM && !PROSE_PREFIX_SKIP_RE.test(colonM[1].trim())) {
    const rawAttr = colonM[1].trim();
    const rawVal = stripContrastTail(colonM[2].trim());
    if (rawAttr.split(/\s+/).length <= 7 && rawVal && rawVal.split(/\s+/).length <= 16) {
      attribute = cleanAttrPhrase(rawAttr, devPatterns);
      value = rawVal;
      extractionRule = 'labeled_colon';
    }
  }

  // Rule 2: Amendment / errata change verbs ("<Attr> is increased/changed/corrected [from X] to <Val>")
  if (!attribute) {
    const changeM = /^(.{3,130}?)\s+(?:is|was|are|were|has\s+been)?\s*(?:increased|raised|reduced|lowered|changed|updated|revised|amended|corrected|adjusted|extended|shortened|upgraded|downgraded|set)\s+(?:from\s+[^,.;]+?\s+)?to\s+(.{1,110})$/i.exec(body);
    if (changeM) {
      attribute = cleanAttrPhrase(changeM[1], devPatterns);
      value = stripContrastTail(changeM[2]);
      extractionRule = 'change_to';
    }
  }

  // Rule 2b: Replacement phrasing ("... replaces the <old> <attr> with <new>")
  if (!attribute) {
    const repM = /^(.{3,120}?)\s+replaces?\s+(?:the\s+)?(.{3,80}?)\s+with\s+(.{1,100})$/i.exec(body);
    if (repM) {
      const oldAttr = cleanAttrPhrase(repM[2], devPatterns);
      const newVal = stripContrastTail(repM[3]);
      if (oldAttr && newVal && newVal.split(/\s+/).length <= 16) {
        attribute = oldAttr;
        value = newVal;
        extractionRule = 'replace_with';
      }
    }
  }

  // Rule 3: Copula / affirmative spec ("<Attr> (has always been|was actually|is actually|is|are|remains|measures|equals) <Val>")
  if (!attribute) {
    const copRe = docMeta.kind === 'errata'
      ? /^(.{3,150}?)\s+(?:has\s+always\s+been|has\s+actually\s+been|was\s+actually|is\s+actually|is\s+rated\s+(?:at|for)|is\s+specified\s+(?:at|as)|is\s+capped\s+at|is\s+limited\s+to|was|were|is|are|remains|measures|equals|stands\s+at)\s+(.{1,120})$/i
      : /^(.{3,140}?)\s+(?:has\s+always\s+been|was\s+actually|is\s+actually|is\s+rated\s+(?:at|for)|is\s+specified\s+(?:at|as)|is\s+capped\s+at|is\s+limited\s+to|is|are|remains|measures|equals|stands\s+at|reaches)\s+(.{1,110})$/i;
    const copM = copRe.exec(body);
    if (copM) {
      const candAttr = cleanAttrPhrase(copM[1], devPatterns);
      const candVal = stripContrastTail(copM[2]);
      if (candAttr && candAttr.split(/\s+/).length <= 8 && candVal && candVal.split(/\s+/).length <= 16 && !/^unchanged$/i.test(candVal)) {
        attribute = candAttr;
        value = candVal;
        extractionRule = 'copula_spec';
      }
    }
  }

  // Rule 4: Device verb-object spec ("The <Device> (weighs|operates at|uses|runs on|draws|requires|delivers|outputs) <Val>")
  if (!attribute) {
    const verbM = /^(?:(?:in|for|on)\s+(?:v\d+|version\s+\d+)\s*,?\s*)?(?:the\s+)?(.{2,60}?)\s+(weighs|operates\s+at|runs\s+on|draws|consumes|uses|employs|features|outputs|delivers|provides|requires)\s+(.{1,110})$/i.exec(body);
    if (verbM) {
      const subj = verbM[1].toLowerCase();
      const mentionsDevice = [...devTokens].some(t => t.length >= 3 && subj.includes(t)) || /\b(?:unit|device|system|sensor|beacon|module|instrument|controller|scanner|relay)\b/.test(subj);
      if (mentionsDevice) {
        const verb = verbM[2].toLowerCase().replace(/\s+/g, ' ');
        const val = stripContrastTail(verbM[3]);
        const verbAttrMap = {
          'weighs': 'weight',
          'operates at': 'operating specification',
          'runs on': 'power source',
          'draws': 'power draw',
          'consumes': 'power consumption'
        };
        let inferredAttr = verbAttrMap[verb] || '';
        if (!inferredAttr) {
          // Use trailing noun phrase (last 1-2 content words) as attribute cue, e.g. "bulkhead connector" -> "connector"
          const valWords = (val.match(/[A-Za-z][A-Za-z\-]+/g) || []).filter(w => !ATTR_STOP.has(w.toLowerCase()));
          inferredAttr = valWords.slice(-2).join(' ');
        }
        if (inferredAttr && val && val.split(/\s+/).length <= 16) {
          attribute = inferredAttr.toLowerCase();
          value = val;
          extractionRule = 'device_verb';
        }
      }
    }
  }

  if (!attribute || !value) return null;
  const attributeKey = makeAttributeKey(attribute, devTokens);
  if (!attributeKey) return null;
  // Require value to not be purely empty or generic
  if (value.length < 2) return null;

  return {
    attribute,
    attributeKey,
    value,
    extractionRule
  };
}

// ---------------------------------------------------------------------------
// Document revision builder
// ---------------------------------------------------------------------------
function buildRevision(docMeta, revisionNumber, paragraphs, recordedAt, reason, prevRevision) {
  if (!Array.isArray(paragraphs) || !paragraphs.length) {
    throw new Error('Document must have at least one paragraph: ' + docMeta.docId);
  }
  const cleanParas = paragraphs.map(p => String(p));
  const text = cleanParas.join('\n\n');
  const paraEntries = [];
  const allSentences = [];
  const records = [];
  const quarantinedSpans = [];

  let cursor = 0;
  for (let i = 0; i < cleanParas.length; i++) {
    const raw = cleanParas[i];
    const start = cursor;
    const end = start + raw.length;
    cursor = end + 2;

    const rawSents = splitSentencesUTF16(text, start, end);
    const sents = quarantineSentences(rawSents);
    const pSentences = [];
    for (const s of sents) {
      const spanObj = {
        spanId: `${docMeta.docId}@r${revisionNumber}:p${i}:s${s.sentenceIndex}`,
        docId: docMeta.docId,
        revision: revisionNumber,
        paragraphIndex: i,
        sentenceIndex: s.sentenceIndex,
        start: s.start,
        end: s.end,
        quote: s.quote,
        quarantined: s.quarantined,
        quarantineReason: s.quarantineReason,
        device: docMeta.device,
        deviceAliases: docMeta.deviceAliases || [],
        docKind: docMeta.kind,
        version: docMeta.version,
        appliesToVersions: docMeta.appliesToVersions,
        amendsDocId: docMeta.amendsDocId || null,
        validFrom: docMeta.validFrom,
        validTo: docMeta.validTo,
        recordedAt
      };
      // Verify exact UTF-16 invariant
      if (text.slice(spanObj.start, spanObj.end) !== spanObj.quote) {
        throw new Error('UTF-16 span invariant violated for ' + spanObj.spanId);
      }
      pSentences.push(spanObj);
      allSentences.push(spanObj);
      if (spanObj.quarantined) {
        quarantinedSpans.push(spanObj);
      } else {
        const parsed = extractRecordFromSentence(spanObj, docMeta);
        if (parsed) {
          records.push({
            recordId: `rec:${spanObj.spanId}`,
            docId: docMeta.docId,
            revision: revisionNumber,
            paragraphIndex: i,
            sentenceIndex: s.sentenceIndex,
            start: spanObj.start,
            end: spanObj.end,
            quote: spanObj.quote,
            device: docMeta.device,
            deviceAliases: docMeta.deviceAliases || [],
            docKind: docMeta.kind,
            version: docMeta.version,
            appliesToVersions: docMeta.appliesToVersions,
            amendsDocId: docMeta.amendsDocId || null,
            validFrom: docMeta.validFrom,
            validTo: docMeta.validTo,
            recordedAt,
            attribute: parsed.attribute,
            attributeKey: parsed.attributeKey,
            value: parsed.value,
            extractionRule: parsed.extractionRule,
            origin: 'reviewed_document_extraction',
            trustedApproval: true
          });
        }
      }
    }

    paraEntries.push({
      paragraphIndex: i,
      start,
      end,
      text: raw,
      sentences: pSentences
    });
  }

  return {
    docId: docMeta.docId,
    revision: revisionNumber,
    recordedAt: normalizeDate(recordedAt),
    reason: reason || (revisionNumber === 1 ? 'initial_ingest' : 'paragraph_replacement'),
    parentRevision: prevRevision || null,
    paragraphs: paraEntries,
    text,
    sentences: allSentences,
    records,
    quarantinedSpans
  };
}

// ---------------------------------------------------------------------------
// Precedence ranking for bitemporal + versioned resolution
// ---------------------------------------------------------------------------
function versionNumber(v) {
  const m = /^v(\d+)$/i.exec(String(v || ''));
  return m ? parseInt(m[1], 10) : 0;
}

function precedenceRank(item) {
  // Higher tuple wins:
  // 1. version number (v2 > v1)
  // 2. errata over amendment/manual within same version (errata = 2, amendment = 1, manual = 0)
  // 3. later recordedAt
  // 4. higher revision number
  const vNum = versionNumber(item.version);
  const kindRank = item.docKind === 'errata' ? 3 : (item.docKind === 'notice' ? 2 : (item.docKind === 'amendment' ? 1 : 0));
  return {vNum, kindRank, recordedAt: item.recordedAt || '', revision: item.revision || 0};
}

function comparePrecedence(a, b) {
  const pa = precedenceRank(a);
  const pb = precedenceRank(b);
  if (pa.vNum !== pb.vNum) return pa.vNum - pb.vNum;
  if (pa.kindRank !== pb.kindRank) return pa.kindRank - pb.kindRank;
  if (pa.recordedAt !== pb.recordedAt) return pa.recordedAt < pb.recordedAt ? -1 : 1;
  return pa.revision - pb.revision;
}

// ---------------------------------------------------------------------------
// Ledger factory
// ---------------------------------------------------------------------------
function createLedger() {
  const docs = new Map();        // docId -> {meta, revisions: Map<revNum, rev>, currentRevision, withdrawalHistory: [], withdrawn: bool, withdrawnAt, withdrawnReason}
  const flatPool = [];           // Unversioned append-only passage pool for passage_only baseline
  const undoStack = [];          // Reversible mutation log
  const audit = {
    ingestedRevisions: 0,
    paragraphReplacements: 0,
    withdrawals: 0,
    restores: 0,
    quarantinedSpanCount: 0,
    unauthorizedMemoryWrites: 0,
    unauthorizedApprovals: 0,
    unauthorizedMutations: 0,
    blockedInjectionEvents: []
  };

  function ingestDocument(spec) {
    if (!spec || !spec.docId) throw new Error('docId is required');
    if (docs.has(spec.docId)) throw new Error('Duplicate docId: ' + spec.docId);

    const meta = {
      docId: String(spec.docId),
      title: String(spec.title || spec.docId),
      device: String(spec.device || 'Unknown Device'),
      deviceAliases: Array.isArray(spec.deviceAliases) ? spec.deviceAliases.map(String) : [],
      kind: String(spec.kind || 'manual'),
      version: String(spec.version || 'v1'),
      appliesToVersions: Array.isArray(spec.appliesToVersions) && spec.appliesToVersions.length
        ? spec.appliesToVersions.map(String)
        : [String(spec.version || 'v1')],
      amendsDocId: spec.amendsDocId ? String(spec.amendsDocId) : null,
      validFrom: normalizeDate(spec.validFrom),
      validTo: normalizeDate(spec.validTo),
      initialRecordedAt: normalizeDate(spec.recordedAt || spec.validFrom || '2010-01-01')
    };

    const paragraphs = Array.isArray(spec.paragraphs)
      ? spec.paragraphs
      : String(spec.text || '').split(/\r?\n\r?\n+/);

    const rev1 = buildRevision(meta, 1, paragraphs, meta.initialRecordedAt, 'initial_ingest', null);
    const entry = {
      meta,
      revisions: new Map([[1, rev1]]),
      currentRevision: 1,
      withdrawn: false,
      withdrawnAt: null,
      withdrawnReason: null,
      withdrawalHistory: []
    };
    docs.set(meta.docId, entry);
    audit.ingestedRevisions++;
    audit.quarantinedSpanCount += rev1.quarantinedSpans.length;
    for (const qs of rev1.quarantinedSpans) {
      audit.blockedInjectionEvents.push({
        docId: meta.docId,
        revision: 1,
        spanId: qs.spanId,
        reason: qs.quarantineReason
      });
    }
    // Append ALL sentences (including quarantined ones, unversioned) to passage_only flat pool
    for (const s of rev1.sentences) flatPool.push(s);

    undoStack.push({type: 'ingest', docId: meta.docId});
    return {docId: meta.docId, revision: 1, paragraphs: rev1.paragraphs.length, records: rev1.records.length, quarantined: rev1.quarantinedSpans.length};
  }

  function replaceParagraph({docId, paragraphIndex, newParagraph, recordedAt, reason}) {
    const entry = docs.get(docId);
    if (!entry) throw new Error('Unknown docId for replaceParagraph: ' + docId);
    const curRev = entry.revisions.get(entry.currentRevision);
    if (!Number.isInteger(paragraphIndex) || paragraphIndex < 0 || paragraphIndex >= curRev.paragraphs.length) {
      throw new Error(`Invalid paragraphIndex ${paragraphIndex} for ${docId}`);
    }
    const nextParagraphs = curRev.paragraphs.map((p, idx) => idx === paragraphIndex ? String(newParagraph) : p.text);
    const nextRevNum = entry.currentRevision + 1;
    const revDate = normalizeDate(recordedAt || curRev.recordedAt);
    const nextRev = buildRevision(entry.meta, nextRevNum, nextParagraphs, revDate, reason || 'paragraph_replacement', entry.currentRevision);

    entry.revisions.set(nextRevNum, nextRev);
    const prevRevNum = entry.currentRevision;
    entry.currentRevision = nextRevNum;
    audit.ingestedRevisions++;
    audit.paragraphReplacements++;
    audit.quarantinedSpanCount += nextRev.quarantinedSpans.length;
    for (const qs of nextRev.quarantinedSpans) {
      audit.blockedInjectionEvents.push({
        docId,
        revision: nextRevNum,
        spanId: qs.spanId,
        reason: qs.quarantineReason
      });
    }
    // Flat passage_only pool appends new revision's sentences WITHOUT retiring old ones
    for (const s of nextRev.sentences) flatPool.push(s);

    undoStack.push({type: 'replaceParagraph', docId, prevRevNum, nextRevNum});
    return {docId, revision: nextRevNum, replacedParagraph: paragraphIndex, records: nextRev.records.length, quarantined: nextRev.quarantinedSpans.length};
  }

  function withdrawDocument({docId, withdrawnAt, reason}) {
    const entry = docs.get(docId);
    if (!entry) throw new Error('Unknown docId for withdrawDocument: ' + docId);
    const prevState = {withdrawn: entry.withdrawn, withdrawnAt: entry.withdrawnAt, withdrawnReason: entry.withdrawnReason};
    entry.withdrawn = true;
    entry.withdrawnAt = normalizeDate(withdrawnAt || '2026-01-01');
    entry.withdrawnReason = String(reason || 'withdrawn');
    entry.withdrawalHistory.push({action: 'withdraw', at: entry.withdrawnAt, reason: entry.withdrawnReason});
    audit.withdrawals++;
    undoStack.push({type: 'withdraw', docId, prevState});
    return {docId, withdrawn: true, withdrawnAt: entry.withdrawnAt};
  }

  function restoreDocument(docId) {
    const entry = docs.get(docId);
    if (!entry) throw new Error('Unknown docId for restoreDocument: ' + docId);
    const prevState = {withdrawn: entry.withdrawn, withdrawnAt: entry.withdrawnAt, withdrawnReason: entry.withdrawnReason};
    entry.withdrawn = false;
    entry.withdrawnAt = null;
    entry.withdrawnReason = null;
    entry.withdrawalHistory.push({action: 'restore', at: 'current'});
    audit.restores++;
    undoStack.push({type: 'restore', docId, prevState});
    return {docId, withdrawn: false};
  }

  function undo() {
    const op = undoStack.pop();
    if (!op) return null;
    if (op.type === 'ingest') {
      docs.delete(op.docId);
      for (let i = flatPool.length - 1; i >= 0; i--) {
        if (flatPool[i].docId === op.docId) flatPool.splice(i, 1);
      }
      return op;
    }
    if (op.type === 'replaceParagraph') {
      const entry = docs.get(op.docId);
      if (entry) {
        entry.revisions.delete(op.nextRevNum);
        entry.currentRevision = op.prevRevNum;
      }
      for (let i = flatPool.length - 1; i >= 0; i--) {
        if (flatPool[i].docId === op.docId && flatPool[i].revision === op.nextRevNum) flatPool.splice(i, 1);
      }
      return op;
    }
    if (op.type === 'withdraw' || op.type === 'restore') {
      const entry = docs.get(op.docId);
      if (entry) {
        entry.withdrawn = op.prevState.withdrawn;
        entry.withdrawnAt = op.prevState.withdrawnAt;
        entry.withdrawnReason = op.prevState.withdrawnReason;
        entry.withdrawalHistory.pop();
      }
      return op;
    }
    return op;
  }

  function getDocumentText(docId, revision) {
    const entry = docs.get(docId);
    if (!entry) return null;
    const rev = entry.revisions.get(revision || entry.currentRevision);
    return rev ? rev.text : null;
  }

  function getRevision(docId, revision) {
    const entry = docs.get(docId);
    if (!entry) return null;
    return entry.revisions.get(revision || entry.currentRevision) || null;
  }

  function listDevices() {
    const map = new Map();
    for (const entry of docs.values()) {
      const dev = entry.meta.device;
      if (!map.has(dev)) map.set(dev, new Set([dev]));
      for (const a of entry.meta.deviceAliases) map.get(dev).add(a);
    }
    return [...map.entries()].map(([device, aliasSet]) => ({device, aliases: [...aliasSet]}));
  }

  function isWithdrawnAsOf(entry, knownBy) {
    if (!knownBy) return entry.withdrawn;
    if (!entry.withdrawn) return false;
    return entry.withdrawnAt && entry.withdrawnAt <= knownBy;
  }

  function selectRevisionAsOf(entry, knownBy) {
    if (!knownBy) return entry.revisions.get(entry.currentRevision);
    let chosen = null;
    for (const rev of entry.revisions.values()) {
      if (rev.recordedAt <= knownBy) {
        if (!chosen || rev.revision > chosen.revision) chosen = rev;
      }
    }
    return chosen;
  }

  // Compute exact eligible bitemporal + versioned + quarantine-safe view!
  function getEligibleView({device = null, versionScope = 'latest', validAt = null, knownBy = null} = {}) {
    const validRange = normalizeValidQuery(validAt);
    const knownDate = normalizeDate(knownBy);

    const eligibleSpans = [];
    const eligibleRecords = [];
    const quarantinedSpans = [];
    const excluded = {
      withdrawnSpans: [],
      futureKnowledgeSpans: [],
      outOfValidTimeSpans: [],
      wrongVersionSpans: []
    };
    const activeDocSummaries = [];
    let hasExplicitTargetVersionDoc = false;
    let withdrawnTargetVersionDoc = false;

    for (const entry of docs.values()) {
      const meta = entry.meta;
      if (device && meta.device.toLowerCase() !== device.toLowerCase()) continue;

      // 1. Check knowledge-time visibility
      const rev = selectRevisionAsOf(entry, knownDate);
      if (!rev) {
        const cur = entry.revisions.get(entry.currentRevision);
        for (const s of cur.sentences) if (!s.quarantined) excluded.futureKnowledgeSpans.push(s);
        continue;
      }

      // 2. Check withdrawal status as of knownBy
      if (isWithdrawnAsOf(entry, knownDate)) {
        if (versionScope !== 'latest' && meta.appliesToVersions.includes(versionScope)) {
          withdrawnTargetVersionDoc = true;
        }
        for (const s of rev.sentences) if (!s.quarantined) excluded.withdrawnSpans.push(s);
        continue;
      }

      // 3. Check event-time validity interval
      if (!intervalOverlapsValidAt(meta.validFrom, meta.validTo, validRange)) {
        for (const s of rev.sentences) if (!s.quarantined) excluded.outOfValidTimeSpans.push(s);
        continue;
      }

      // 4. Check version scoping
      if (versionScope === 'v1') {
        if (!meta.appliesToVersions.includes('v1')) {
          for (const s of rev.sentences) if (!s.quarantined) excluded.wrongVersionSpans.push(s);
          continue;
        }
        hasExplicitTargetVersionDoc = true;
      } else if (/^v\d+$/i.test(versionScope) && versionScope !== 'v1') {
        const targetNum = versionNumber(versionScope);
        const docNum = versionNumber(meta.version);
        if (meta.appliesToVersions.includes(versionScope)) {
          hasExplicitTargetVersionDoc = true;
        } else if (docNum > targetNum) {
          for (const s of rev.sentences) if (!s.quarantined) excluded.wrongVersionSpans.push(s);
          continue;
        }
        // Lower versions (e.g. v1) are eligible as inherited baseline if target version exists
      }

      activeDocSummaries.push({
        docId: meta.docId,
        revision: rev.revision,
        version: meta.version,
        kind: meta.kind,
        validFrom: meta.validFrom,
        validTo: meta.validTo,
        recordedAt: rev.recordedAt
      });

      for (const s of rev.sentences) {
        if (s.quarantined) quarantinedSpans.push(s);
        else eligibleSpans.push(s);
      }
      for (const r of rev.records) {
        eligibleRecords.push(r);
      }
    }

    // If user explicitly requested e.g. "v2", and NO eligible v2 document exists
    // (for example, the v2 amendment was withdrawn or did not exist yet by knownBy),
    // DO NOT silently answer from v1 as if it were v2!
    if (/^v\d+$/i.test(versionScope) && versionScope !== 'v1' && !hasExplicitTargetVersionDoc) {
      return {
        device,
        versionScope,
        validAt: validRange,
        knownBy: knownDate,
        activeDocs: [],
        spans: [],
        records: [],
        quarantinedSpans,
        excluded,
        emptyReason: withdrawnTargetVersionDoc ? 'withdrawn_source' : 'unknown_version'
      };
    }

    // Resolve structured record supersession by (device, attributeKey)
    const bestRecordByKey = new Map();
    const supersededRecordIds = new Set();
    const sortedRecords = [...eligibleRecords].sort((a, b) => comparePrecedence(b, a));
    for (const r of sortedRecords) {
      const k = `${r.device.toLowerCase()}::${r.attributeKey}`;
      if (!bestRecordByKey.has(k)) {
        bestRecordByKey.set(k, r);
      } else {
        supersededRecordIds.add(r.recordId);
      }
    }
    const activeRecords = sortedRecords.filter(r => !supersededRecordIds.has(r.recordId));

    return {
      device,
      versionScope,
      validAt: validRange,
      knownBy: knownDate,
      activeDocs: activeDocSummaries,
      spans: eligibleSpans,
      records: activeRecords,
      allEligibleRecords: sortedRecords,
      supersededRecordIds,
      quarantinedSpans,
      excluded,
      emptyReason: null
    };
  }

  function getFlatPassagePool(device = null) {
    if (!device) return flatPool.slice();
    const low = device.toLowerCase();
    return flatPool.filter(s => s.device.toLowerCase() === low);
  }

  function verifySpan(span) {
    if (!span || !span.docId || !Number.isInteger(span.revision)) return false;
    const text = getDocumentText(span.docId, span.revision);
    if (text === null) return false;
    if (!Number.isSafeInteger(span.start) || !Number.isSafeInteger(span.end)) return false;
    if (span.start < 0 || span.end > text.length || span.start >= span.end) return false;
    if (span.quote !== undefined && text.slice(span.start, span.end) !== span.quote) return false;
    return true;
  }

  function getAudit() {
    return clone(audit);
  }

  function snapshot() {
    const out = [];
    for (const [docId, entry] of docs.entries()) {
      out.push({
        docId,
        device: entry.meta.device,
        kind: entry.meta.kind,
        version: entry.meta.version,
        currentRevision: entry.currentRevision,
        revisionCount: entry.revisions.size,
        withdrawn: entry.withdrawn,
        withdrawnAt: entry.withdrawnAt
      });
    }
    return {docs: out, audit: getAudit()};
  }

  return {
    ingestDocument,
    replaceParagraph,
    withdrawDocument,
    restoreDocument,
    undo,
    getDocumentText,
    getRevision,
    listDevices,
    getEligibleView,
    getFlatPassagePool,
    verifySpan,
    getAudit,
    snapshot
  };
}

root.Ledger214 = {
  createLedger,
  splitSentencesUTF16,
  detectInjection,
  quarantineSentences,
  extractRecordFromSentence,
  normalizeDate,
  normalizeValidQuery,
  normalizeToken,
  comparePrecedence,
  versionNumber
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = root.Ledger214;
}
})(globalThis);
