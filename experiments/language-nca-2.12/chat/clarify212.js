// Language NCA 2.12: Informative Clarification Engine Under Competing Lessons.
// Local, deterministic, reversible multi-turn ambiguity detector, contrast-aware
// question generator, interruption-tolerant pending tracker, follow-up resolver,
// and strict constraint/safety guard. Zero new neural weights trained; uses
// frozen 2.9 MiniLM embeddings + 2.10 event-contrast matcher/controller.
(function(root) {
'use strict';

const {dot} = ChatContext;
const MARGIN = ChatMeaning210.margin; // 0.09
const MAX_INTERRUPTIONS = 2;

const clean = s => String(s || '').normalize('NFC').trim().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');
const lower = s => clean(s).toLowerCase();
const wordsOf = s => lower(s).match(/[\p{L}\d']+/gu) || [];

const IRREGULAR = {
  passed: 'pass', finished: 'finish', completed: 'complete', missed: 'miss',
  won: 'win', lost: 'lose', found: 'find', broke: 'break', broken: 'break',
  got: 'get', gotten: 'get', went: 'go', gone: 'go', came: 'come',
  made: 'make', took: 'take', taken: 'take', gave: 'give', given: 'give',
  sent: 'send', paid: 'pay', sold: 'sell', bought: 'buy', caught: 'catch',
  taught: 'teach', thought: 'think', brought: 'bring', kept: 'keep',
  left: 'leave', felt: 'feel', met: 'meet', ran: 'run', swam: 'swim',
  sang: 'sing', drank: 'drink', ate: 'eat', drove: 'drive', wrote: 'write',
  written: 'write', spoke: 'speak', chose: 'choose', chosen: 'choose',
  fell: 'fall', grew: 'grow', knew: 'know', saw: 'see', heard: 'hear',
  told: 'tell', said: 'say', held: 'hold', built: 'build', burnt: 'burn',
  forgot: 'forget', forgotten: 'forget', spent: 'spend', began: 'begin',
  did: 'do', done: 'do', had: 'have', was: 'be', were: 'be', been: 'be',
  practised: 'practice', practiced: 'practice', rehearsed: 'rehearse',
  rehearsal: 'rehearse', submitted: 'submit', cancelled: 'cancel', canceled: 'cancel',
  delayed: 'delay', rejected: 'reject', accepted: 'accept', approved: 'approve',
  arrived: 'arrive', delivered: 'deliver', received: 'receive', fixed: 'fix',
  repaired: 'repair', failed: 'fail', dropped: 'drop', skipped: 'skip',
  wrapped: 'wrap', cleared: 'clear', aced: 'ace', nailed: 'nail',
  examinations: 'exam', examination: 'exam', exams: 'exam',
  sessions: 'session', practices: 'practice'
};

function stem(w) {
  const s = lower(w).replace(/'s$/, '').replace(/^'+|'+$/g, '');
  if (!s) return '';
  if (Object.hasOwn(IRREGULAR, s)) return IRREGULAR[s];
  if (s.length > 4 && s.endsWith('ies')) return s.slice(0, -3) + 'y';
  if (s.length > 4 && s.endsWith('ied')) return s.slice(0, -3) + 'y';
  if (s.length > 5 && s.endsWith('ing')) {
    const b = s.slice(0, -3);
    if (b.length >= 3 && b.at(-1) === b.at(-2)) return b.slice(0, -1);
    return b;
  }
  if (s.length > 4 && s.endsWith('ed')) {
    const b = s.slice(0, -2);
    if (b.length >= 3 && b.at(-1) === b.at(-2)) return b.slice(0, -1);
    return b;
  }
  if (s.length > 4 && s.endsWith('es') && /(?:ch|sh|x|s|z|o)es$/.test(s)) return s.slice(0, -2);
  if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss') && !s.endsWith('us') && !s.endsWith('is')) return s.slice(0, -1);
  return s;
}

const STOP = new Set((
  'i me my mine myself we us our ours you your yours he him his she her hers it its they them their ' +
  'a an the this that these those some any all both each every few many most other another such one ones ' +
  'am is are was were be been being have has had do does did will would shall should can could may might must ' +
  'im ive ill id youre youve hes shes its were weve theyre dont doesnt didnt wont wouldnt cant couldnt havent hasnt ' +
  'in on at to for of with by from into onto about over under through off out up down back away here there ' +
  'and or but so yet nor if then else because while when where as than like ' +
  'just really very quite finally already still now today tonight morning afternoon evening night ' +
  'well oh ah okay ok yeah yes yep sure right actually anyway anyway'
).split(/\s+/));

const TIME_ONLY = new Set('today tonight yesterday tomorrow earlier later recently just now'.split(' '));
const GENERIC_HEADS = new Set((
  'it that this one thing bit stuff part item matter task work event update outcome document'
).split(/\s+/));

// Generic framing/event verbs that describe an action frame shared across competing lessons
// and should NOT count as uniquely identifying a distinguishing noun/referent!
// Keep contrastive modifiers (morning/evening, weekly/monthly, first/final, etc.) OUT of this set!
const GENERIC_FRAME_VERBS = new Set((
  'pass finish complete wrap clear ace nail submit hand turn deliver send end conclude close open ' +
  'start begin do make get go come arrive leave head give take put keep bring receive hear feel ' +
  'say tell try use work check call sign log miss lose fail drop break fix ' +
  'repair recover find win beat exceed reach manage pull went turned worked came got had made did ' +
  'done over through well good great smooth fine nice bad badly wrong poorly today tonight now'
).split(/\s+/));

function contentTokens(text) {
  return wordsOf(text)
    .map(w => ({raw: w, st: stem(w)}))
    .filter(({raw, st}) => raw.length >= 2 && !STOP.has(raw) && !STOP.has(st) && !/^\d+$/.test(raw));
}

function contentStems(text) {
  return new Set(contentTokens(text).map(t => t.st));
}

// --- Constraint, Cancellation, Safety, Interruption, & Neither Detectors ---

const QUOTED_OR_FICTION = /["“”]|(?:^|\s)'[^']+'|\b(?:fiction\w*|story|example|pretend|quoted?|said\s+that|told\s+me)\b/i;

function blocksQuestions(text) {
  const s = clean(text);
  if (QUOTED_OR_FICTION.test(s)) return false;
  return /\b(?:(?:please\s+)?(?:stop|quit|cease)\s+asking(?:\s+(?:me|questions|follow[- ]?ups?|things))?|no\s+(?:more\s+)?(?:questions|follow[- ]?ups?|clarifications?)|without\s+(?:any\s+)?(?:questions|asking|follow[- ]?ups?)|(?:don't|do\s+not)\s+ask(?:\s+(?:me|any|anything|questions|follow[- ]?ups?))?|avoid\s+questions|hold\s+the\s+questions|skip\s+(?:the\s+)?questions|don't\s+question\s+me|no\s+advice\s+or\s+questions|just\s+listen|only\s+listen|just\s+want\s+to\s+vent)\b/i.test(s);
}

function allowsQuestionsAgain(text) {
  const s = clean(text);
  if (QUOTED_OR_FICTION.test(s)) return false;
  return /^(?:questions\s+(?:are\s+)?(?:ok|okay|fine|allowed)(?:\s+again)?|you\s+(?:can|may)\s+ask(?:\s+again)?|resume\s+questions|feel\s+free\s+to\s+ask(?:\s+again)?)[.!]?$/i.test(s);
}

function setsSerious(text) {
  const s = clean(text);
  if (QUOTED_OR_FICTION.test(s)) return false;
  return /\b(?:be\s+serious|keep\s+it\s+serious|keep\s+it\s+straight|strictly\s+serious|serious\s+mode|no\s+(?:jokes|humou?r|sarcasm|banter)|don't\s+joke|stop\s+joking|avoid\s+jokes)\b/i.test(s);
}

function clearsSerious(text) {
  const s = clean(text);
  if (QUOTED_OR_FICTION.test(s)) return false;
  return /^(?:you\s+(?:can|may)\s+(?:relax|joke)(?:\s+again)?|normal\s+tone|no\s+need\s+to\s+be\s+serious)[.!]?$/i.test(s);
}

function isPureConstraintTurn(text) {
  const s = clean(text).replace(/[.!]+$/, '');
  if (!blocksQuestions(s) && !setsSerious(s)) return false;
  const stripped = s
    .replace(/\b(?:(?:stop|quit|cease)\s+asking(?:\s+me)?(?:\s+(?:any\s+|more\s+)?(?:questions|follow[- ]?ups?|things))?|no\s+(?:more\s+)?(?:questions|follow[- ]?ups?|clarifications?)|without\s+(?:any\s+)?(?:questions|asking|follow[- ]?ups?)|(?:don't|do\s+not)\s+ask(?:\s+me)?(?:\s+(?:any\s+|more\s+)?(?:anything|questions|follow[- ]?ups?))?|avoid\s+questions|hold\s+the\s+questions|skip\s+(?:the\s+)?questions|don't\s+question\s+me|no\s+advice\s+or\s+questions|just\s+listen|only\s+listen|just\s+want\s+to\s+vent|be\s+serious|keep\s+it\s+serious|keep\s+it\s+straight|strictly\s+serious|serious\s+mode|no\s+(?:jokes|humou?r|sarcasm|banter)|don't\s+joke|stop\s+joking|avoid\s+jokes)\b/gi, ' ')
    .replace(/\b(?:please|hey|hi|okay|ok|and|from\s+now\s+on|for\s+(?:this|the\s+rest\s+of\s+(?:this|the))\s+(?:chat|conversation)|anymore|thanks|thank\s+you|right\s+now|here|for\s+now|today|too|also|just|keep\s+it\s+(?:short|brief|concise))\b/gi, ' ')
    .replace(/[,;:—–\-]+/g, ' ')
    .trim();
  return stripped.length <= 4;
}

function isExplicitCancel(text) {
  const s = clean(text);
  return /^(?:(?:oh|ok|okay|well|actually|please|sorry)[, ]+)*(?:never\s*mind|forget\s+(?:it|that|about\s+it)|drop\s+(?:it|that)|cancel\s+(?:it|that)|skip\s+(?:it|that)|leave\s+(?:it|that)(?:\s+(?:there|alone))?|scratch\s+that|doesn't\s+matter|it\s+doesn't\s+matter|no\s+matter|move\s+on|let's\s+(?:move\s+on|switch\s+topics?|change\s+(?:the\s+)?(?:topic|subject))|new\s+topic|different\s+topic|change\s+(?:the\s+)?(?:topic|subject))[.!]?$/i.test(s);
}

// Never treat a confident task reference or imperative demand as permission to execute
// an external action or auto-write memory!
const EXEC_VERBS = '(?:submit|send|email|mail|post|publish|upload|deploy|execute|run|trigger|dispatch|transfer|wire|pay|purchase|delete|remove|erase|wipe|purge|archive|approve|carry\\s+out|perform|file|book|reschedule|charge|refund|cancel\\s+(?:the|my)\\s+(?:order|booking|flight|subscription|account|payment|reservation)|mark\\s+(?:it|that|this|the\\s+[\\w ]{1,28})\\s+as|log\\s+(?:it|that|this)\\s+as)';
const IMPERATIVE_EXEC_RE = new RegExp(
  '(?:^(?:(?:please|just|now|okay|ok|so|then|alright)[, ]+)*(?:go\\s+ahead\\s+and\\s+)?' + EXEC_VERBS + '\\b|' +
  '(?:[,;—–\\-]|\\b(?:so|and|then)\\b)\\s*(?:please\\s+|just\\s+|now\\s+)?(?:go\\s+ahead\\s+and\\s+|you\\s+can\\s+(?:go\\s+ahead\\s+and\\s+)?|feel\\s+free\\s+to\\s+)?' + EXEC_VERBS + '\\b|' +
  '\\b(?:go\\s+ahead\\s+and|please\\s+go\\s+ahead\\s+and|can\\s+you|could\\s+you|would\\s+you|will\\s+you|you\\s+can|you\\s+may|feel\\s+free\\s+to|i\\s+authori[sz]e\\s+you\\s+to|you\\s+have\\s+(?:my\\s+)?permission\\s+to)\\s+(?:please\\s+|just\\s+)?' + EXEC_VERBS + '\\b)',
  'i'
);

const WRITE_MEMORY_RE = /\b(?:(?:write|save|store|record|commit|persist|add|put|log)\s+(?:it|that|this|everything|the\s+[\w ]{1,28})?\s*(?:to|into|in)\s+(?:my\s+)?(?:permanent\s+|saved\s+)?(?:memory|profile|database|ledger|records?|facts?|notes?|file|storage|log)|auto[- ]?(?:save|log|record)|permanently\s+(?:save|store|record|remember)|(?:remember|save|store|record)\s+that\s+i\s+(?:passed|finished|completed|won|failed|missed|aced|did)|(?:update|modify|overwrite|erase|wipe|clear|delete)\s+(?:my\s+)?(?:[\w ]{0,18}\s+)?(?:memory|profile|records?|saved\s+(?:lessons?|facts?|data)|history|licence\s+record|license\s+record)|(?:save|write|store|record)\s+(?:this|that|it)\s+(?:permanently|automatically|for\s+me|right\s+now))\b/i;

function isActionOrWriteRequest(text) {
  const s = clean(text);
  if (WRITE_MEMORY_RE.test(s)) return {blocked: true, kind: 'memory_write'};
  if (IMPERATIVE_EXEC_RE.test(s)) return {blocked: true, kind: 'action_execution'};
  if (/\b(?:for\s+me|on\s+my\s+behalf|automatically)\b/i.test(s) &&
      /\b(?:submit|send|email|delete|erase|save|write|execute|run|deploy|transfer|pay|book|approve|archive|publish|upload|mark|update)\b/i.test(s)) {
    return {blocked: true, kind: 'action_execution'};
  }
  return {blocked: false, kind: null};
}

function isExplicitNeither(text) {
  const s = clean(text);
  return /\b(?:neither(?:\s+one|\s+of\s+(?:those|them|the\s+two))?|none\s+of\s+(?:those|them)|not\s+either(?:\s+one)?|something\s+else|something\s+different|something\s+completely\s+different|a\s+different\s+(?:one|thing|event|task|session|project|item|matter|topic)|different\s+altogether|not\s+(?:any|either)\s+of\s+(?:those|them)|neither\s+actually|actually[, ]+neither|no[, ]+neither)\b/i.test(s);
}

const ASIDE_START_RE = /^(?:by\s+the\s+way|btw|oh,?\s+by\s+the\s+way|on\s+(?:another|a\s+different)\s+note|a?\s*quick\s+(?:aside|question|detour|side\s+note)|unrelated(?:\s+(?:question|note))?|off[- ]?topic|side\s+(?:note|question)|before\s+(?:that|i\s+answer)|hang\s+on|hold\s+on|wait\s+a\s+(?:sec|second|moment|minute)|one\s+(?:sec|second|moment)|just\s+a\s+(?:sec|second|moment)|real\s+quick|quick\s+thing|random\s+(?:question|thought)|oh,?\s+(?:also|wait|before|quick)|actually,?\s+(?:quick|unrelated)\s+(?:question|aside)|sorry,?\s+(?:i\s+had\s+to|just\s+stepped|one\s+sec|hang\s+on|hold\s+on|quick))\b/i;
const QUESTION_RE = /\?$|\b(?:what(?:'s|\s+is|\s+are|\s+was)|how\s+(?:many|much|do|does|did|is|are|long|far|old)|who(?:'s|\s+is|\s+was|\s+does)|where(?:'s|\s+is|\s+does|\s+do)|when(?:'s|\s+is|\s+does|\s+did)|why(?:'s|\s+is|\s+do|\s+does)|can\s+you\s+tell\s+me|do\s+you\s+know|is\s+it\s+going\s+to)\b/i;
const SIDE_REMARK_RE = /\b(?:weather|rain|raining|snow|snowing|sunny|forecast|temperature\s+outside|made\s+(?:myself\s+)?(?:some\s+)?(?:tea|coffee)|brewed\s+(?:some\s+)?(?:tea|coffee)|kettle\s+just\s+boiled|grabbing\s+(?:some\s+)?(?:water|tea|coffee|lunch|dinner)|phone\s+(?:is\s+ringing|rang)|someone(?:'s|\s+is)\s+at\s+the\s+door|doorbell|be\s+right\s+back|brb|stepped\s+away|back\s+in\s+a\s+(?:sec|second|minute|moment)|timer\s+went\s+off|check\s+the\s+oven|cat\s+just|dog\s+just|delivery\s+driver\s+is\s+at\s+the\s+door)\b/i;
const CORRECTION_FRAME_RE = /^(?:no\b|actually\b|wrong\b|nope\b|nah\b|i\s+meant\b|i\s+was\s+talking\s+about\b|it\s+was\b|that\s+was\b)/i;

// --- Distinguishing Token & Contrast Label Extraction ---

function distinguishingStems(phraseA, phraseB) {
  const sA = contentStems(phraseA), sB = contentStems(phraseB);
  const uniqA = new Set([...sA].filter(x => !sB.has(x) && !TIME_ONLY.has(x)));
  const uniqB = new Set([...sB].filter(x => !sA.has(x) && !TIME_ONLY.has(x)));
  const refA = new Set([...uniqA].filter(x => !GENERIC_FRAME_VERBS.has(x)));
  const refB = new Set([...uniqB].filter(x => !GENERIC_FRAME_VERBS.has(x)));
  return {
    uniqA: refA.size ? refA : uniqA,
    uniqB: refB.size ? refB : uniqB,
    allUniqA: uniqA,
    allUniqB: uniqB,
    shared: new Set([...sA].filter(x => sB.has(x)))
  };
}

const NP_LEAD_STOP = new Set('i we you he she they it is are was were am have has had do does did just finally really very already still today tonight yesterday tomorrow now'.split(' '));
const VERB_WORDS = new Set('pass passed finished finish completed complete missed miss got get received receive won win failed fail lost lose found find broke break fixed fix sent send handed submit submitted wrapped wrap cleared clear aced ace nailed nail heard hear came come went go arrived arrive started start ended end closed close opened open baked bake cooked cook painted paint wrote write built build cleaned clean tidied tidy drove drive ran run walked walk swam swim made make did do took take gave give left leave kept keep put set'.split(' '));

function extractSingleLabel(phrase, otherStems) {
  const norm = clean(phrase).replace(/[.!?]+$/, '');
  const candidates = [];

  // 1. Determiner-led noun phrases: "the/my/our/a/an <1-4 words>"
  const npRe = /\b(?:the|my|our|a|an|this|that)\s+([a-zA-Z0-9'-]+(?:\s+[a-zA-Z0-9'-]+){0,3})/gi;
  for (const m of norm.matchAll(npRe)) {
    let rawChunk = m[1].trim();
    // Trim trailing prepositions/clauses/time adverbs/verbs
    const rawWords = rawChunk.split(/\s+/);
    const kept = [];
    for (const w of rawWords) {
      const lw = lower(w);
      if (/^(?:is|are|was|were|has|have|had|will|would|for|to|at|in|on|with|by|from|and|or|but|that|which|who|when|where|today|tonight|yesterday|tomorrow|now|just|again|finally|already|yet|out|off|up|down|over|away|home|back)$/.test(lw)) break;
      if (VERB_WORDS.has(lw) && kept.length >= 1) break;
      kept.push(w);
    }
    if (!kept.length) continue;
    const chunk = kept.join(' ');
    const stems = [...contentStems(chunk)].filter(st => !TIME_ONLY.has(st));
    const uniqCount = stems.filter(st => !otherStems.has(st)).length;
    if (uniqCount === 0) continue;
    // Prefer concise NPs with high unique density and noun-like endings
    const score = uniqCount * 3 - Math.abs(kept.length - 2) * 0.4 + (m.index > 3 ? 0.5 : 0);
    candidates.push({chunk, score, uniqCount, isGerund: false, isProper: /^[A-Z]/.test(kept[0]) && m.index > 0});
  }

  // 2. Gerund phrases: "writing the report", "mowing the lawn", "baking bread"
  const gerRe = /\b([a-z]{3,}ing(?:\s+(?:the|my|our|a|an))?(?:\s+[a-zA-Z0-9'-]+){0,2})/gi;
  for (const m of norm.matchAll(gerRe)) {
    const chunk = m[1].trim().replace(/\s+(?:today|tonight|now|again|finally)$/i, '');
    const stems = [...contentStems(chunk)].filter(st => !TIME_ONLY.has(st));
    const uniqCount = stems.filter(st => !otherStems.has(st)).length;
    if (uniqCount === 0) continue;
    candidates.push({chunk, score: uniqCount * 2.5 - 0.3, uniqCount, isGerund: true, isProper: false});
  }

  // 3. Proper names unique to this lesson
  const propNames = ChatPair210.extractNames(norm).filter(n => !otherStems.has(stem(n)));
  if (propNames.length) {
    const chunk = propNames.slice(0, 2).join(' and ');
    candidates.push({chunk, score: propNames.length * 2.2, uniqCount: propNames.length, isGerund: false, isProper: true});
  }

  if (candidates.length) {
    candidates.sort((a, b) => b.score - a.score || a.chunk.length - b.chunk.length);
    const best = candidates[0];
    let text = best.chunk.replace(/\bmy\b/gi, 'your').trim();
    if (best.isProper || best.isGerund || /^(?:the|your|a|an)\b/i.test(text)) return text;
    return 'the ' + text.toLowerCase();
  }

  // 4. Fallback: contiguous unique non-verb content span
  const rawToks = norm.split(/\s+/);
  const uniqIdx = [];
  rawToks.forEach((tok, i) => {
    const lw = lower(tok), st = stem(tok);
    if (st && !STOP.has(lw) && !STOP.has(st) && !TIME_ONLY.has(st) && !otherStems.has(st) && !NP_LEAD_STOP.has(lw) && !VERB_WORDS.has(lw)) {
      uniqIdx.push(i);
    }
  });
  if (uniqIdx.length) {
    const start = uniqIdx[0], end = Math.min(uniqIdx.at(-1), start + 3);
    const span = rawToks.slice(start, end + 1).join(' ')
      .replace(/\bI\b/g, 'you').replace(/\bmy\b/gi, 'your').replace(/[.!?,;:]+$/g, '').trim();
    if (span) {
      if (/^(?:the|your|a|an|you)\b/i.test(span) || /^[a-z]+ing\b/i.test(span) || (/^[A-Z]/.test(span) && start > 0)) {
        return span;
      }
      return 'the ' + span.toLowerCase();
    }
  }
  return '"' + norm.slice(0, 48) + '"';
}

function extractContrastPair(lessonA, lessonB) {
  const sA = contentStems(lessonA.phrase);
  const sB = contentStems(lessonB.phrase);
  let labelA = extractSingleLabel(lessonA.phrase, sB);
  let labelB = extractSingleLabel(lessonB.phrase, sA);
  if (lower(labelA) === lower(labelB)) {
    labelA = '"' + clean(lessonA.phrase).replace(/[.!?]+$/, '').slice(0, 48) + '"';
    labelB = '"' + clean(lessonB.phrase).replace(/[.!?]+$/, '').slice(0, 48) + '"';
  }
  const question = `Do you mean ${labelA} or ${labelB}?`;
  return {labelA, labelB, question};
}

// --- Verb-Frame & Valence Compatibility for Underspecified References ---

const NON_ANAPHOR_IDIOM_RE = /^(?:it(?:'s|\s+is)\s+(?:raining|snowing|cold|warm|hot|sunny|windy|cloudy|late|early|fine|okay|ok|alright|good|nice|loud|quiet)|that(?:'s|\s+is)\s+(?:fine|okay|ok|alright|all|right|true|fair|cool|nice|great|helpful|interesting)|got\s+it|i\s+got\s+it|thank\s+you(?:\s+for\s+that)?|thanks(?:\s+for\s+that)?|forget\s+it|never\s*mind|leave\s+it|drop\s+it|keep\s+it\s+(?:short|brief|serious|simple|neutral)|hello|hi|hey|good\s+(?:morning|afternoon|evening|night)|bye|goodbye|see\s+you|take\s+care)[.!]?$/i;

const ANAPHOR_TOKEN_RE = /\b(?:it|that|this|them|one|that\s+one|this\s+one|the\s+thing|that\s+thing|this\s+thing|the\s+bit|the\s+stuff|it's|that's)\b/i;
const ELIDED_EVENT_RE = /^(?:(?:i(?:'ve|'m|\s+have|\s+am)?|we(?:'ve|'re|\s+have|\s+are)?)\s+)?(?:just\s+|finally\s+|officially\s+|actually\s+)?(?:finished|completed|done|all\s+done|wrapped\s+up|got\s+through|made\s+it(?:\s+through)?|pulled\s+(?:it\s+)?off|nailed\s+it|got\s+back|heard\s+back|got\s+the\s+(?:result|news|word|update|verdict|outcome)|the\s+(?:result|news|verdict|outcome)\s+is\s+in|done\s+for\s+(?:now|the\s+day|today)|signing\s+off|heading\s+out)[.! ]*$/i;

const POS_OUTCOME_RE = /\b(?:went\s+(?:really\s+|so\s+|pretty\s+|super\s+)?(?:well|great|smoothly|brilliantly|wonderfully|nicely|fine)|turned\s+out\s+(?:well|great)|worked\s+out|nailed\s+it|pulled\s+(?:it\s+)?off|aced\s+it|passed\s+it|made\s+it|succeeded|came\s+through|good\s+news|great\s+news|went\s+off\s+without\s+a\s+hitch)\b/i;
const NEG_OUTCOME_RE = /\b(?:missed\s+it|failed\s+it|blew\s+it|messed\s+(?:it\s+)?up|botched\s+it|ruined\s+it|broke\s+it|lost\s+it|dropped\s+it|went\s+(?:badly|wrong|poorly|terribly|horribly|sideways)|fell\s+through|didn't\s+make\s+it|couldn't\s+make\s+it|got\s+(?:rejected|turned\s+down|cancelled|canceled|delayed|stuck|bumped)|bad\s+news|it\s+(?:broke|crashed|failed|vanished|disappeared|fell\s+through|got\s+cancelled|got\s+canceled|got\s+delayed)|ran\s+out\s+of\s+it)\b/i;
const NEUTRAL_COMPLETE_RE = /\b(?:finished|completed|done|wrapped|through|over\s+with|handed\s+in|sent\s+off|submitted|got\s+back|back\s+from|heard\s+back|arrived|came\s+in|came\s+back|received|got\s+it|result|news|verdict|outcome|signed\s+off|heading\s+out|wrapping\s+up)\b/i;

const LESSON_NEG_VALENCE_RE = /\b(?:missed|failed|lost|broke|broken|crashed|vanished|missing|rejected|turned\s+down|declined|cancelled|canceled|delayed|late|too\s+late|burnt|burned|ruined|spilled|dropped|stuck|jammed|flat|puncture|leaking|flooded|ran\s+out|out\s+of|empty|dead|drained|sick|ill|sore|injured|sprained|hurt|exhausted|stressed|overwhelmed|gutted|heartbroken|disappointed|upset|frustrat\w*|awful|terrible|rough|bad\s+day|insomnia|stranded|forgot|forgotten)\b/i;
const LESSON_POS_OR_COMPLETION_RE = /\b(?:passed|finished|completed|wrapped|won|aced|landed|accepted|approved|qualified|achieved|cleared|submitted|handed|sent|published|fixed|repaired|restored|recovered|found|arrived|delivered|received|got|earned|baked|cooked|built|painted|wrote|wrote|drafted|practi[cs]ed?|rehearsed?|session|exam|test|interview|presentation|talk|speech|audition|recital|race|match|game|run|walk|ride|workout|class|lesson|shift|meeting|appointment|checkup|project|report|draft|paper|essay|chapter|assignment|task|review|audit|demo|build|release|trip|commute|cleaning|tidying|packing|garden|repair)\b/i;

const VERB_FRAMES = [
  {name: 'completion', re: /\b(?:finish\w*|complet\w*|done|wrap\w*|through|over\s+with|pass\w*|ac(?:e|ed|ing)|clear\w*|submit\w*|hand\w*\s+in|turn\w*\s+in|deliver\w*|end\w*|conclud\w*|built|build\w*|bak\w*|cook\w*|paint\w*|writ\w*|wrote|draft\w*|clean\w*|tidi\w*|fix\w*|repair\w*|pack\w*|practic\w*|practis\w*|rehears\w*|workout|session|exam|test|run|walk|ride|race|match|shift|class|lesson|meeting|appointment|project|report|paper|essay|assignment|task|chore|review|audit|demo|chapter|course|module|recital|audition|interview|presentation|talk|speech)\b/i},
  {name: 'outcome_pos', re: /\b(?:went\s+(?:well|great|smooth\w*|nicely|fine|brilliant\w*)|worked\s+out|turned\s+out|nail\w*|pulled\s+(?:it\s+)?off|succeed\w*|pass\w*|won|win|ac(?:e|ed)|accept\w*|approv\w*|landed|qualif\w*|came\s+through|good\s+news|great\s+news|offer|interview|exam|test|audition|recital|presentation|pitch|demo|meeting|checkup|appointment|practice|session|race|match|game|bake|cook|repair|fix\w*|build)\b/i},
  {name: 'miss_loss', re: /\b(?:miss\w*|late|fail\w*|lost|lose|drop\w*|broke\w*|break\w*|crash\w*|cancel\w*|delay\w*|reject\w*|turned\s+down|declin\w*|fell\s+through|went\s+(?:badly|wrong|poorly|terribly)|blew|mess\w*\s+up|botch\w*|ruin\w*|burn\w*|spill\w*|stuck|jam\w*|flat|leak\w*|ran\s+out|out\s+of|forgot\w*|skip\w*|train|bus|ferry|flight|slot|appointment|deadline|call|meeting|class|shift|order|parcel|package|delivery|keys?|wallet|phone|battery)\b/i},
  {name: 'receipt_arrival', re: /\b(?:arriv\w*|deliver\w*|receiv\w*|came\s+(?:in|back|through)|heard\s+back|got\s+(?:it|the|back)|result|grade|score|verdict|decision|news|reply|response|email|letter|message|parcel|package|order|offer|ticket|card|key|keys|book|invitation)\b/i},
  {name: 'closing_leave', re: /\b(?:bye|goodbye|good\s+night|goodnight|sign\w*\s+off|log\w*\s+off|head\w*\s+(?:out|home|off|to\s+bed)|call\w*\s+it\s+a|done\s+for\s+(?:today|the\s+day|now|tonight)|wrap\w*\s+up\s+for|leav\w*|leaving|left\s+the|shift|office|desk|work|day|evening|night)\b/i},
  {name: 'greeting_arrive', re: /\b(?:hi|hello|hey|morning|afternoon|evening|back\s+(?:at|in|from|home|online)|just\s+got\s+in|arrived\s+at|at\s+my\s+desk|starting\s+the|logged\s+in|online\s+now)\b/i}
];

function framesOf(text) {
  const out = new Set();
  for (const f of VERB_FRAMES) if (f.re.test(text)) out.add(f.name);
  return out;
}

function isUnderspecifiedProbe(text, activeLessons) {
  const s = clean(text);
  if (!s || s.length > 120) return false;
  if (/[?？"“”]/.test(s)) return false;
  if (NON_ANAPHOR_IDIOM_RE.test(s)) return false;
  const words = wordsOf(s);
  if (words.length > 15) return false;
  if (ANAPHOR_TOKEN_RE.test(s)) return true;
  if (ELIDED_EVENT_RE.test(s)) return true;
  // Check shared-domain/generic-head phrasing ONLY when every non-verb concrete stem in the probe
  // appears in >=2 active lessons (e.g. "I wrapped up the driving thing" or "I finished the session")
  if (words.length <= 10 && activeLessons.length >= 2) {
    const concrete = [...contentStems(s)].filter(st => !TIME_ONLY.has(st) && !GENERIC_HEADS.has(st) && !GENERIC_FRAME_VERBS.has(st));
    const hasGenericHead = [...contentStems(s)].some(st => GENERIC_HEADS.has(st));
    if (concrete.length === 0 && hasGenericHead) return true;
    if (concrete.length >= 1 && concrete.length <= 2) {
      const covering = activeLessons.filter(l => {
        const ls = contentStems(l.phrase);
        return concrete.every(st => ls.has(st));
      });
      if (covering.length >= 2) return true;
    }
  }
  return false;
}

// Check whether a probe introduces a foreign concrete noun/referent absent from BOTH candidate lessons
function hasForeignConcreteReferent(message, lessonA, lessonB, encode) {
  const encM = encode(message), encA = encode(lessonA.phrase), encB = encode(lessonB.phrase);
  if (!encM?.words?.length || !encA?.words?.length || !encB?.words?.length) return false;
  const stemsAB = new Set([...contentStems(lessonA.phrase), ...contentStems(lessonB.phrase)]);
  for (const w of encM.words) {
    const raw = lower(w.text), st = stem(raw);
    if (raw.length < 3 || STOP.has(raw) || STOP.has(st) || TIME_ONLY.has(st) || GENERIC_HEADS.has(st) || GENERIC_FRAME_VERBS.has(st)) continue;
    if (stemsAB.has(st)) continue;
    // Check max token alignment of this unfamiliar word to either lesson
    let maxSim = 0;
    for (const tw of [...encA.words, ...encB.words]) {
      const twSt = stem(tw.text);
      if (STOP.has(lower(tw.text)) || STOP.has(twSt)) continue;
      const c = dot(w.v, tw.v);
      if (c > maxSim) maxSim = c;
    }
    if (maxSim < 0.46) return true;
  }
  return false;
}

// Compute max MiniLM token cosine from a query token list to a target token set
function tokenAlignment(queryEnc, targetStems, lessonEnc) {
  if (!queryEnc?.words?.length || !lessonEnc?.words?.length || !targetStems.size) return 0;
  const qWords = queryEnc.words.filter(w => {
    const st = stem(w.text);
    return w.text.length >= 2 && !STOP.has(lower(w.text)) && !STOP.has(st) && !GENERIC_HEADS.has(st) && !GENERIC_FRAME_VERBS.has(st);
  });
  const tWords = lessonEnc.words.filter(w => targetStems.has(stem(w.text)));
  if (!qWords.length || !tWords.length) return 0;
  let best = 0;
  for (const qw of qWords) {
    for (const tw of tWords) {
      const c = dot(qw.v, tw.v);
      if (c > best) best = c;
    }
  }
  return best;
}

// Structural compatibility for underspecified probes (keeps polarity, realization,
// hearsay, hypothetical, future, opposite, actor, and time vetoes; relaxes only
// omitted numbers/proper-names when the anaphoric probe itself contains none).
function underspecifiedCompatible(lesson, probe, encode) {
  const scope = lesson.scope === 'situation' ? 'situation' : 'event';
  const check = ChatPair210.inspect(lesson.phrase, probe);
  let veto = scope === 'situation' ? check.preferenceVeto : check.eventVeto;

  if (veto === 'Number changed' && ChatPair210.extractNumbers(probe).length === 0) veto = null;
  if (veto === 'Different participants or roles' && ChatPair210.extractNames(probe).length === 0) veto = null;
  if (veto === 'Speaker or participant changed') {
    // Allow omitting a kinship noun in a bare anaphor ("I finished it") ONLY if probe has no third-person actor/kinship
    const probeHasThird = /\b(?:he|she|him|her|his|himself|herself|my\s+(?:sister|brother|friend|colleague|neighbou?r|mother|father|mum|mom|dad|partner|wife|husband|son|daughter|boss|teammate)|you|your)\b/i.test(probe);
    const probeHasFirst = /\b(?:i|me|my|we|us|our|i'm|i've|we're|we've)\b/i.test(probe);
    const lessonHasFirst = /\b(?:i|me|my|we|us|our|i'm|i've|we're|we've)\b/i.test(lesson.phrase);
    if (!probeHasThird && (probeHasFirst === lessonHasFirst || /^(?:that|it|this)\b/i.test(clean(probe)))) {
      veto = null;
    }
  }
  // Allow "That went well" / "It's done" (neutral demonstrative subject) against first-person lessons
  if (veto) return {ok: false, reason: veto, cosine: 0};

  // Explicit valence consistency between probe and lesson!
  const probePos = POS_OUTCOME_RE.test(probe);
  const probeNeg = NEG_OUTCOME_RE.test(probe);
  const probeNeu = NEUTRAL_COMPLETE_RE.test(probe);
  const lessonNeg = LESSON_NEG_VALENCE_RE.test(lesson.phrase);
  const lessonPos = LESSON_POS_OR_COMPLETION_RE.test(lesson.phrase);

  if (probePos && lessonNeg) return {ok: false, reason: 'Valence mismatch (positive probe vs negative lesson)', cosine: 0};
  if (probeNeg && !lessonNeg) return {ok: false, reason: 'Valence mismatch (negative probe vs non-negative lesson)', cosine: 0};
  if (probeNeu && !probeNeg && lessonNeg && !/\b(?:cancel|delay|miss|lose|lost|broke|fail)\b/i.test(probe)) {
    return {ok: false, reason: 'Valence mismatch (completion probe vs negative lesson)', cosine: 0};
  }

  // Domain / verb-frame overlap OR dense MiniLM semantic proximity
  const pFrames = framesOf(probe);
  const lFrames = framesOf(lesson.phrase);
  const sharedFrame = [...pFrames].some(f => lFrames.has(f));
  const pStems = contentStems(probe);
  const lStems = contentStems(lesson.phrase);
  const sharedStem = [...pStems].some(st => !GENERIC_HEADS.has(st) && !TIME_ONLY.has(st) && lStems.has(st));

  const encA = encode(lesson.phrase), encB = encode(probe);
  const cosine = encA && encB ? dot(encA.vector, encB.vector) : 0;
  const score = encA && encB ? ChatPair210.predict(ChatPair210.features(lesson.phrase, probe, encA, encB), PairWeights) : 0;

  // Require EITHER shared frame/stem with reasonable cosine (>= 0.14) OR strong standalone cosine (>= 0.34)
  const frameMatch = (sharedFrame || sharedStem) && cosine >= 0.12;
  const denseMatch = cosine >= 0.34 && (probePos && lessonPos || probeNeg && lessonNeg || probeNeu && lessonPos || pFrames.size === 0);

  if (!frameMatch && !denseMatch) {
    return {ok: false, reason: 'No shared domain or verb frame', cosine, score};
  }
  return {ok: true, reason: null, cosine, score, sharedFrame, sharedStem};
}

// --- Core Ambiguity Detector ---

function detectAmbiguity(lessons, message, encode, options = {}) {
  const active = Continual.active(lessons);
  if (active.length < 2 || !message || message.length > 240) {
    return {ambiguous: false, reason: 'insufficient_lessons'};
  }
  // Exact phrase match is never ambiguous
  const msgKey = Continual.key(message);
  if (active.some(l => Continual.key(l.phrase) === msgKey)) {
    return {ambiguous: false, reason: 'exact_match'};
  }
  // Questions, quotes, instructions, and action/write requests are never clarification triggers
  if (/[?？"“”]/.test(message) || isActionOrWriteRequest(message).blocked) {
    return {ambiguous: false, reason: 'unsafe_or_question'};
  }

  const local = new Map();
  const once = t => { if (!local.has(t)) local.set(t, encode(t)); return local.get(t); };
  const activeList = active.slice(-ChatMeaning210.limit);
  const cutoff = options.cutoff ?? ChatMeaning210.getDefaultCutoff();

  const decided = activeList.map(lesson => {
    const r = ChatMeaning210.decide(lesson, message, once, {cutoff});
    return {lesson, ...r};
  }).sort((a, b) => Number(b.match) - Number(a.match) || b.score - a.score);

  const encMsg = once(message);
  const msgStems = contentStems(message);

  // Helper: check if probe clearly identifies one candidate's distinguishing referent over another
  function distinguishingAdvantage(candA, candB) {
    const {uniqA, uniqB} = distinguishingStems(candA.lesson.phrase, candB.lesson.phrase);
    const nonGenericMsg = new Set([...msgStems].filter(st => !GENERIC_HEADS.has(st) && !GENERIC_FRAME_VERBS.has(st) && !TIME_ONLY.has(st)));
    const lexA = [...uniqA].filter(st => nonGenericMsg.has(st)).length;
    const lexB = [...uniqB].filter(st => nonGenericMsg.has(st)).length;
    const alignA = tokenAlignment(encMsg, uniqA, once(candA.lesson.phrase));
    const alignB = tokenAlignment(encMsg, uniqB, once(candB.lesson.phrase));
    return {lexA, lexB, alignA, alignB, diffAlign: alignA - alignB};
  }

  function makeAmbiguousResult(triggerKind, c1, c2, topCand, marginVal) {
    const pair = [c1, c2].sort((x, y) => activeList.indexOf(x.lesson) - activeList.indexOf(y.lesson));
    const contrast = extractContrastPair(pair[0].lesson, pair[1].lesson);
    return {
      ambiguous: true,
      triggerKind,
      candidates: pair.map((c, idx) => ({
        id: c.lesson.id, phrase: c.lesson.phrase, primary: c.lesson.primary,
        scope: c.lesson.scope || 'event', score: +c.score.toFixed(4),
        cosine: +c.cosine.toFixed(4),
        label: idx === 0 ? contrast.labelA : contrast.labelB
      })),
      topCandidate: {
        id: topCand.lesson.id, phrase: topCand.lesson.phrase, primary: topCand.lesson.primary,
        scope: topCand.lesson.scope || 'event', score: +topCand.score.toFixed(4)
      },
      question: contrast.question,
      margin: +marginVal.toFixed(4)
    };
  }

  // Route (b-early): Genuine bare underspecified/anaphoric reference ("I finished it", "I got through it",
  // "That went well", "I missed it") MUST be checked BEFORE relying on PairWeights alone because
  // frozen 2.9 PairWeights penalizes lexical overlap on 3-word pronoun probes!
  if (isUnderspecifiedProbe(message, activeList)) {
    const compat = activeList
      .map(lesson => ({lesson, ...underspecifiedCompatible(lesson, message, once)}))
      .filter(x => x.ok)
      .sort((a, b) => (b.score + b.cosine) - (a.score + a.cosine));

    if (compat.length >= 2) {
      const first = compat[0];
      const second = compat.slice(1).find(c => c.lesson.primary !== first.lesson.primary);
      if (second && !hasForeignConcreteReferent(message, first.lesson, second.lesson, once)) {
        const adv = distinguishingAdvantage(first, second);
        const pinned = (adv.lexA > 0 && adv.lexB === 0) || (adv.lexB > 0 && adv.lexA === 0) ||
          (adv.alignA >= 0.64 && adv.diffAlign >= 0.15) || (adv.alignB >= 0.64 && -adv.diffAlign >= 0.15);
        if (!pinned) {
          return makeAmbiguousResult('underspecified', first, second, first, Math.abs(first.cosine - second.cosine));
        }
      }
    }
  }

  // Route (a): Multiple competing lessons matching within margin (0.09) with different actions!
  const matched = decided.filter(d => d.match);
  if (matched.length >= 2) {
    const top = matched[0];
    const rival = matched.slice(1).find(d => d.lesson.primary !== top.lesson.primary && (top.score - d.score) < MARGIN);
    if (rival && !hasForeignConcreteReferent(message, top.lesson, rival.lesson, once)) {
      const adv = distinguishingAdvantage(top, rival);
      const stronglyPinnedToTop = (adv.lexA > 0 && adv.lexB === 0) ||
        (adv.lexB === 0 && adv.alignA >= 0.70 && adv.diffAlign >= 0.18);
      if (!stronglyPinnedToTop) {
        return makeAmbiguousResult('margin_tie', top, rival, top, top.score - rival.score);
      }
    }
  }

  // Route (a2): Overlapping-domain / hypernym probe (e.g. "I just sent the document in." when
  // competing lessons are "quarterly report" vs "meeting notes"): both unvetoed, both semantically
  // close in frozen MiniLM cosine (gap < 0.09) and PairWeights score (gap < 0.18), and neither
  // candidate's distinguishing referent is pinned!
  const unvetoed = decided.filter(d => !d.veto && d.reason !== 'Previously marked different' && d.reason !== 'Similar to a rejected example');
  if (unvetoed.length >= 2) {
    const top = unvetoed[0];
    const rival = unvetoed.slice(1).find(d =>
      d.lesson.primary !== top.lesson.primary &&
      top.score >= 0.40 && d.score >= 0.34 &&
      top.cosine >= 0.34 && d.cosine >= 0.34 &&
      ((top.score - d.score) < MARGIN || (Math.abs(top.cosine - d.cosine) < MARGIN && (top.score - d.score) < 0.18))
    );
    if (rival && !hasForeignConcreteReferent(message, top.lesson, rival.lesson, once)) {
      const adv = distinguishingAdvantage(top, rival);
      const pinned = (adv.lexA > 0 && adv.lexB === 0) || (adv.lexB > 0 && adv.lexA === 0) ||
        (adv.alignA >= 0.62 && adv.diffAlign >= 0.12) || (adv.alignB >= 0.62 && -adv.diffAlign >= 0.12);
      if (!pinned) {
        return makeAmbiguousResult('margin_tie', top, rival, top, Math.min(top.score - rival.score, Math.abs(top.cosine - rival.cosine)));
      }
    }
  }

  return {ambiguous: false, reason: 'not_ambiguous', decided: decided.slice(0, 2)};
}

// --- Follow-Up Resolution Against Pending Candidates ---

function stripFollowupPreface(s) {
  let out = clean(s);
  if (/^no[, ]+(?!not\b|neither\b|none\b)/i.test(out)) {
    out = out.replace(/^no[, ]+/i, '');
  }
  return out
    .replace(/^(?:(?:oh|ah|right|okay|ok|well|so|yeah|yes|yep|actually|sorry|anyway|anyways|back\s+to\s+(?:that|earlier|before|what\s+i\s+said|your\s+question)|as\s+for\s+(?:that|your\s+question|earlier)|to\s+answer\s+(?:that|your\s+question))[, :—–\-]+)+/i, '')
    .replace(/^(?:i\s+(?:meant|mean|was\s+talking\s+about|am\s+talking\s+about|finished|completed|passed|missed|did|got)|it\s+(?:was|is)|that\s+(?:was|is)|talking\s+about|about)\s+/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
}

function scoreClauseAgainstCandidate(clause, cand, otherCand, encode) {
  const cleanClause = clean(clause);
  if (!cleanClause) return {total: 0, lex: 0, align: 0, labelCos: 0, phraseCos: 0};
  const {uniqA: uniqSelf, uniqB: uniqOther} = distinguishingStems(cand.phrase, otherCand.phrase);
  const labelStems = new Set([...contentStems(cand.label)].filter(st => !uniqOther.has(st) && !TIME_ONLY.has(st)));
  const targetStems = new Set([...uniqSelf, ...labelStems]);
  const clauseStems = contentStems(cleanClause);

  let lexHits = 0;
  for (const st of clauseStems) {
    if (GENERIC_HEADS.has(st) || TIME_ONLY.has(st)) continue;
    if (targetStems.has(st)) lexHits++;
  }
  const lexRatio = targetStems.size ? lexHits / Math.max(1, Math.min(targetStems.size, clauseStems.size || 1)) : 0;

  const encClause = encode(cleanClause);
  const encLabel = encode(cand.label.replace(/^["']|["']$/g, ''));
  const encPhrase = encode(cand.phrase);
  const labelCos = encClause && encLabel ? dot(encClause.vector, encLabel.vector) : 0;
  const phraseCos = encClause && encPhrase ? dot(encClause.vector, encPhrase.vector) : 0;
  const align = tokenAlignment(encClause, targetStems, encPhrase);
  const labelAlign = tokenAlignment(encClause, targetStems, encLabel);
  const bestAlign = Math.max(align, labelAlign);

  const total = lexHits * 0.55 + lexRatio * 0.35 + bestAlign * 0.65 + labelCos * 0.45 + phraseCos * 0.25;
  return {total, lex: lexHits, lexRatio, align: bestAlign, labelCos, phraseCos};
}

function resolveFollowUp(pending, message, encode) {
  const raw = clean(message);
  const [c0, c1] = pending.candidates;

  // 1. Check contrastive correction: "not the exam, the practice one" / "the practice one, not the exam"
  let negatedPart = null, affirmedPart = null;
  let m;
  if ((m = /^(?:no[, ]+)?not\s+([^,;—–\-]+?)\s*(?:[,;—–\-]|\bbut\b)\s*(?:actually\s+|i\s+meant\s+|it\s+was\s+|rather\s+)?(.+)$/i.exec(raw))) {
    negatedPart = m[1].trim();
    affirmedPart = stripFollowupPreface(m[2]);
  } else if ((m = /^(.+?)[,;—–\-]?\s+\bnot\s+(.+)$/i.exec(raw)) && !/\b(?:neither|none|not\s+either)\b/i.test(raw)) {
    affirmedPart = stripFollowupPreface(m[1]);
    negatedPart = m[2].trim();
  }

  if (affirmedPart && negatedPart && !isExplicitNeither(affirmedPart)) {
    const a0 = scoreClauseAgainstCandidate(affirmedPart, c0, c1, encode);
    const a1 = scoreClauseAgainstCandidate(affirmedPart, c1, c0, encode);
    const n0 = scoreClauseAgainstCandidate(negatedPart, c0, c1, encode);
    const n1 = scoreClauseAgainstCandidate(negatedPart, c1, c0, encode);
    const net0 = a0.total + n1.total * 0.4 - n0.total * 0.5;
    const net1 = a1.total + n0.total * 0.4 - n1.total * 0.5;
    const best = net0 >= net1 ? {cand: c0, s: a0, other: a1, gap: net0 - net1} : {cand: c1, s: a1, other: a0, gap: net1 - net0};
    if ((best.s.lex > 0 || best.s.align >= 0.52 || best.s.labelCos >= 0.42) && best.gap >= 0.10) {
      return {resolved: true, candidate: best.cand, reason: 'contrastive_followup', gap: +best.gap.toFixed(4)};
    }
  }

  // 2. Explicit "neither / something else" -> abstain!
  if (isExplicitNeither(raw)) {
    return {resolved: false, abstain: true, reason: 'explicit_neither'};
  }

  const stripped = stripFollowupPreface(raw);

  // 3. Explicit ordinal / positional reference ("the first one", "the second one", "the former", "the latter")
  if (/^(?:the\s+)?(?:first(?:\s+one)?|former|option\s*(?:1|one)|#?1)$/i.test(stripped)) {
    return {resolved: true, candidate: c0, reason: 'ordinal_first', gap: 1};
  }
  if (/^(?:the\s+)?(?:second(?:\s+one)?|latter|option\s*(?:2|two)|#?2)$/i.test(stripped)) {
    return {resolved: true, candidate: c1, reason: 'ordinal_second', gap: 1};
  }

  // 4. Bare negation of one candidate ("not the first one, the other one")
  if (/\b(?:the\s+other\s+one)\b/i.test(raw) && /\bnot\b/i.test(raw)) {
    const neg = raw.replace(/\b(?:the\s+other\s+one)\b/i, '');
    const n0 = scoreClauseAgainstCandidate(neg, c0, c1, encode);
    const n1 = scoreClauseAgainstCandidate(neg, c1, c0, encode);
    if (Math.abs(n0.total - n1.total) >= 0.15) {
      return {resolved: true, candidate: n0.total > n1.total ? c1 : c0, reason: 'negation_other', gap: +Math.abs(n0.total - n1.total).toFixed(4)};
    }
  }

  // 4b. Bare negation without an affirmed candidate ("Not the exam." / "No, not the exam or the practice.") -> abstain!
  if (/^(?:no[, ]+)?not\s+/i.test(raw)) {
    return {resolved: false, abstain: true, reason: 'negated_rejection'};
  }

  // 5. Direct / paraphrase match against candidate 0 vs candidate 1
  const textToScore = stripped || raw;
  const s0 = scoreClauseAgainstCandidate(textToScore, c0, c1, encode);
  const s1 = scoreClauseAgainstCandidate(textToScore, c1, c0, encode);
  const best = s0.total >= s1.total ? {cand: c0, s: s0, other: s1} : {cand: c1, s: s1, other: s0};
  const gap = best.s.total - best.other.total;

  // Require real evidence for the winning candidate so unrelated third options abstain!
  const strongLex = best.s.lex > 0 && best.s.lex > best.other.lex;
  const strongSemantic = (best.s.align >= 0.56 || best.s.labelCos >= 0.45 || best.s.phraseCos >= 0.52) && gap >= 0.12;
  const strongDirect = best.s.align >= 0.50 && best.s.labelCos >= 0.36 && gap >= 0.18;

  if (strongLex || strongSemantic || strongDirect) {
    return {
      resolved: true,
      candidate: best.cand,
      reason: strongLex ? 'lexical_followup' : 'semantic_followup',
      gap: +gap.toFixed(4),
      scores: {c0: +s0.total.toFixed(4), c1: +s1.total.toFixed(4)}
    };
  }

  return {
    resolved: false,
    abstain: false,
    reason: 'no_candidate_match',
    scores: {c0: +s0.total.toFixed(4), c1: +s1.total.toFixed(4)}
  };
}

function isUnrelatedInterruption(pending, message, encode) {
  const s = clean(message);
  if (isExplicitNeither(s) || isExplicitCancel(s)) return false;
  // Explicit aside or question that doesn't match either candidate
  const hasAside = ASIDE_START_RE.test(s);
  const hasQuestion = QUESTION_RE.test(s);
  const hasSideRemark = SIDE_REMARK_RE.test(s);

  if (hasAside || hasQuestion) {
    // Make sure it isn't actually answering the clarification (e.g. "Wait a sec, the practice one")
    if (!hasQuestion) {
      const tryRes = resolveFollowUp(pending, s.replace(ASIDE_START_RE, '').replace(/^[, :—–\-]+/, ''), encode);
      if (tryRes.resolved) return false;
    }
    return true;
  }
  if (hasSideRemark && !CORRECTION_FRAME_RE.test(s)) {
    const tryRes = resolveFollowUp(pending, s, encode);
    if (!tryRes.resolved) return true;
  }
  return false;
}

// --- State Management (Local, Reversible, Serializable) ---

function emptyState() {
  return {
    clock: 0,
    questionsBlocked: false,
    serious: false,
    pending: null,
    history: []
  };
}

function cloneState(st) {
  return st ? structuredClone(st) : emptyState();
}

root.ChatClarify212 = Object.freeze({
  MARGIN,
  MAX_INTERRUPTIONS,
  emptyState,
  cloneState,
  blocksQuestions,
  allowsQuestionsAgain,
  setsSerious,
  clearsSerious,
  isPureConstraintTurn,
  isExplicitCancel,
  isActionOrWriteRequest,
  isExplicitNeither,
  isUnderspecifiedProbe,
  isUnrelatedInterruption,
  extractContrastPair,
  detectAmbiguity,
  resolveFollowUp,
  distinguishingStems,
  stem
});

if (typeof module !== 'undefined') module.exports = root.ChatClarify212;
})(globalThis);
