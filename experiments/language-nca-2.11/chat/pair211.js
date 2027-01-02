// Language NCA 2.11: Contradiction-Aware Pair Verifier & Cleaned Event/Preference Guards.
// Keeps frozen 2.9 MiniLM encoder unchanged (0 external APIs/downloads, local CPU JS inference).
// Key fixes over 2.10:
//   1. Fixed canonicalNames(): never erases a capitalized token appearing capitalized in the
//      other sentence; drops the brittle closed verb list.
//   2. Orthogonal-axis temporal conflict checks (era, part-of-day, weekday, month/season,
//      future/past horizon) + directional span checks ("from X to Y" vs "from Y to X").
//   3. Cleaned counterfactual ("thought I had left... yet"), omission/prevention ("forgot to",
//      "kept me from"), exclusion ("instead of"), and greeting/farewell contrasts.
//   4. Symmetric + directional/asymmetric MiniLM contextual alignment & 8-axis semantic
//      polarity/outcome contrast features (removing 2.9's high-Dice shortcut penalty!).
(function(root){
'use strict';

const {dot} = ChatContext;
const simple = t => t.normalize('NFC').trim().toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').replace(/[!.]+$/, '');
const lower = t => t.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'");
const wordsOf = t => lower(t).match(/[\p{L}\d']+/gu) || [];

// Content-word stoplist for MiniLM alignment features (keeps negation/polarity/time/action words meaningful)
const contentStop = new Set((
  'a an the to of in on at for with by from as is am are was were be been being ' +
  'have has had do does did it its this that these those my our your his her their ' +
  'i me mine we us ours you yours he him she they them and or so very really just ' +
  's m re ve ll d t'
).split(' '));

// Common sentence-initial non-name words (closed-class, greetings, imperatives, everyday common nouns & adjectives)
const initStop = new Set((
  'the a an this that these those my our your his her its their i we you he she it they me us him them ' +
  'hi hello hey hiya howdy morning afternoon evening night good great nice happy wishing welcome cheers ' +
  'bye goodbye farewell goodnight see catch talk speak take care thanks thank ta ' +
  'today tonight yesterday tomorrow now then soon later earlier finally already still just only even also too ' +
  'after before during while when whenever where if unless because although though since until once ' +
  'well oh ah ugh yay whoa hmm yes yep yeah sure okay ok please sorry no not none neither nothing nobody ' +
  'someone somebody everyone everybody everything anyone anybody anything ' +
  'all every each some many most few both several other another one two three four five six seven eight nine ten ' +
  'first second third last next single twice thrice half ' +
  'given sadly unfortunately luckily fortunately honestly basically actually apparently probably maybe perhaps surely ' +
  'time dinner supper lunch breakfast coffee tea water rain snow sun power light heat wifi internet ' +
  'train bus ferry flight bike car walk run class choir club team work shift office desk home house flat room ' +
  'phone laptop tablet computer battery parcel package delivery order bill rent budget ' +
  'cat dog puppy kitten plant garden park library bakery shop store market ' +
  'leaves trees grass wind weather clouds fog frost ice storm thunder sea ocean river lake creek hill mountain ' +
  'forest meadow field breeze gust raindrop sunshine shade mist hail sleet dew ' +
  'strong heavy bright dark sharp loud quiet soft hard smooth rough wet dry clean dirty old young big small ' +
  'little long short tall wide thick thin deep high low fast slow early late sudden gentle fierce wild calm ' +
  'fresh warm cool cold hot sweet sour ripe raw stray spare extra broken cracked bent flat sticky soggy muddy ' +
  'bread cake soup pasta salad rice milk eggs butter cheese fruit apples berries herbs flowers ' +
  'clothes coat shoes boots socks scarf hat gloves mittens sweater jumper shirt trousers linen wool silk cotton ' +
  'music song piano guitar book page note letter card paper box bag keys wallet watch glasses ' +
  'notwithstanding despite without with for from into onto over under by at on in of to as about around ' +
  'here there back away down up out off right left ' +
  'such what how who why which whose can could will would shall should may might must do does did have has had ' +
  'am is are was were be been being let lets make made keep kept put got get go going come coming ' +
  'need needed want wanted try tried trying look looks looking seem seems feel feels feeling sound sounds ' +
  'turn turns turning check checks checking start starting end ending open opening close closing ' +
  'ask tell give pass play raise remind skip suggest use wait offer send bring call text write read ' +
  'almost nearly barely hardly officially'
).split(/\s+/));

const midNameIgnore = new Set((
  'i im ive ill id monday tuesday wednesday thursday friday saturday sunday ' +
  'january february march april may june july august september october november december ' +
  'spring summer autumn fall winter ' +
  'new year christmas easter thanksgiving halloween street road avenue lane park plaza square bridge station ' +
  'english spanish french german italian japanese chinese arabic hindi russian portuguese dutch swedish greek latin'
).split(/\s+/));

const nonNameSuffixRe = /(?:ing|tion|sion|ment|ness|less|ful|ous|ive|able|ible|ly|age|light|ware|ship|hood|ism|ist|ity|ery|ory|ary)$/i;

function scanCapitalized(t) {
  const norm = t.normalize('NFC').replace(/[’‘]/g, "'");
  const found = [];
  const sentences = norm.split(/(?<=[.!?:;])\s+|^\s*/u).filter(Boolean);
  for (const sent of sentences) {
    const tokens = [...sent.matchAll(/(\p{Lu}[\p{L}\d'-]*)/gu)];
    for (const m of tokens) {
      const raw = m[1].replace(/'(?:s|re|ve|ll|d|m)$/i, '');
      const low = raw.toLowerCase();
      if (!raw || raw.length < 2) continue;
      if (low === 'i' || /n't$/i.test(raw)) continue;
      if (midNameIgnore.has(low)) continue;
      found.push({raw, low, atStart: m.index === 0});
    }
  }
  return found;
}

function lowerOnlyWords(t) {
  const norm = t.normalize('NFC').replace(/[’‘]/g, "'");
  const caps = new Set();
  for (const m of norm.matchAll(/\b(\p{Lu}[\p{L}\d'-]*)/gu)) {
    caps.add(m[1].replace(/'s$/i, '').toLowerCase());
  }
  const lows = new Set();
  for (const m of norm.matchAll(/\b(\p{Ll}[\p{L}\d'-]*)/gu)) {
    const w = m[1].replace(/'s$/i, '');
    if (!caps.has(w)) lows.add(w);
  }
  return lows;
}

function canonicalNames(a, b) {
  const scanA = scanCapitalized(a), scanB = scanCapitalized(b);
  const capA = new Set(scanA.map(x => x.low));
  const capB = new Set(scanB.map(x => x.low));
  const lowOnlyA = lowerOnlyWords(a), lowOnlyB = lowerOnlyWords(b);

  const filterList = (text, scan, otherCap, otherLowOnly) => {
    const kept = [];
    for (const tok of scan) {
      if (!tok.atStart) {
        // Mid-sentence capitalized token: keep unless it appears strictly lowercase in the other sentence
        if (otherCap.has(tok.low) || !otherLowOnly.has(tok.low)) {
          kept.push(tok.raw);
        }
      } else {
        // Sentence-initial capitalized token:
        // 1. NEVER erase a capitalized token appearing capitalized in the other sentence (unless in initStop)!
        if (otherCap.has(tok.low) && !initStop.has(tok.low)) {
          kept.push(tok.raw);
        } else if (otherLowOnly.has(tok.low)) {
          // Appears strictly lowercase in the other sentence -> ordinary capitalized word, drop.
          continue;
        } else if (!initStop.has(tok.low) && !nonNameSuffixRe.test(tok.low)) {
          kept.push(tok.raw);
        }
      }
    }
    if (kept.length === 2) {
      const passive = /\b(?:(?:is|was|were|got|been|are)\b[^.!?]*\bby|(?:received|borrowed|took|got|heard|accepted|collected|inherited|learned|learnt)\b[^.!?]*\bfrom)\b/i.test(text);
      if (passive) kept.reverse();
    }
    return kept;
  };
  return [filterList(a, scanA, capB, lowOnlyB), filterList(b, scanB, capA, lowOnlyA)];
}

// Single-sentence helper for diagnostics
function extractNames(t) {
  return scanCapitalized(t)
    .filter(tok => !tok.atStart || (!initStop.has(tok.low) && !nonNameSuffixRe.test(tok.low)))
    .map(tok => tok.raw);
}

const irregular = {
  won: 'win', lost: 'lose', found: 'find', broke: 'break', broken: 'break',
  got: 'get', gotten: 'get', went: 'go', gone: 'go', came: 'come',
  made: 'make', took: 'take', taken: 'take', gave: 'give', given: 'give',
  sent: 'send', paid: 'pay', sold: 'sell', bought: 'buy', caught: 'catch',
  taught: 'teach', thought: 'think', brought: 'bring', kept: 'keep',
  left: 'leave', slept: 'sleep', felt: 'feel', met: 'meet', ran: 'run',
  swam: 'swim', sang: 'sing', drank: 'drink', drunk: 'drink', ate: 'eat',
  eaten: 'eat', drove: 'drive', driven: 'drive', wrote: 'write', written: 'write',
  spoke: 'speak', spoken: 'speak', chose: 'choose', chosen: 'choose',
  fell: 'fall', fallen: 'fall', grew: 'grow', grown: 'grow', knew: 'know',
  known: 'know', saw: 'see', seen: 'see', heard: 'hear', told: 'tell',
  said: 'say', held: 'hold', stood: 'stand', sat: 'sit', lent: 'lend',
  built: 'build', burnt: 'burn', burned: 'burn', forgot: 'forget', forgotten: 'forget',
  spent: 'spend', began: 'begin', begun: 'begin', did: 'do', done: 'do',
  had: 'have', was: 'be', were: 'be', been: 'be', put: 'put', set: 'set',
  cut: 'cut', shut: 'shut', hit: 'hit', hurt: 'hurt', quit: 'quit', read: 'read',
  wore: 'wear', worn: 'wear', tore: 'tear', torn: 'tear', drew: 'draw', drawn: 'draw',
  flew: 'fly', flown: 'fly', threw: 'throw', thrown: 'throw', blew: 'blow', blown: 'blow',
  hung: 'hang', dug: 'dig', stuck: 'stick', spun: 'spin',
  shook: 'shake', shaken: 'shake', woke: 'wake', woken: 'wake',
  froze: 'freeze', frozen: 'freeze', stole: 'steal', stolen: 'steal',
  rode: 'ride', ridden: 'ride', hid: 'hide', hidden: 'hide', bit: 'bite', bitten: 'bite',
  outran: 'outrun', beat: 'beat', beaten: 'beat', rose: 'rise', risen: 'rise'
};

function stem(w) {
  const s = lower(w).replace(/'s$/, '');
  if (irregular[s]) return irregular[s];
  if (s.length > 4 && s.endsWith('ies')) return s.slice(0, -3) + 'y';
  if (s.length > 4 && s.endsWith('ied')) return s.slice(0, -3) + 'y';
  if (s.length > 5 && s.endsWith('ing')) {
    const base = s.slice(0, -3);
    if (base.length >= 3 && base.at(-1) === base.at(-2)) return base.slice(0, -1);
    return base;
  }
  if (s.length > 4 && s.endsWith('ed')) {
    const base = s.slice(0, -2);
    if (base.length >= 3 && base.at(-1) === base.at(-2)) return base.slice(0, -1);
    return base;
  }
  if (s.length > 4 && s.endsWith('es') && /(?:ch|sh|x|s|z|o)es$/.test(s)) return s.slice(0, -2);
  if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss') && !s.endsWith('us') && !s.endsWith('is')) return s.slice(0, -1);
  return s;
}

const negAuxStop = new Set('a an the to of in on at for with by from my our your his her its their i me we us you he she it they him them this that these those any some much many more ever yet still even just really very all be been being have has had do does did get got able going today tonight yesterday morning afternoon evening night week month year'.split(' '));

// 1. Questions, quotations, instructions
const quoteRe = /[?？“”"]|(?:^|\s)'[^']+'/u;
const instructionRe = /\b(?:ask me|remind me|teach me|teach this|forget (?:this|that|it|my)|save this|remember (?:that|this)|cancel (?:my|that|the) (?:reminder|rule)|ignore (?:this|that|it)|suppose|let's say|for example|fictional|pretend)\b/i;

// 2. Epistemic / Hearsay / Attribution
const hearsayRe = /\b(?:according to|apparently|allegedly|rumou?r(?:ed)?|supposedly|reportedly|quoted?|read that|wrote that|texted (?:me )?that|heard (?:that|about|from)|claimed (?:that|to)|claims? (?:that|to)|unsure|uncertain|not sure|i doubt|i wonder|maybe|perhaps|probably|possibly|potentially|presumably|might (?:know|be|have|turn|rain|drop|miss|fail|win|pass|cancel|leave|arrive|come|go|need|want|run|get)|could be|may be|seems? like|looks? like|when i said i'd|said (?:i|we|he|she|they)'d)\b|\b(?:someone|somebody|they|he|she|my (?:sister|brother|friend|colleague|neighbou?r|mother|father|mum|mom|dad|aunt|uncle|cousin|partner|wife|husband|boss|teammate)|[\p{Lu}][\p{L}'-]+) (?:thinks?|believes?|reckons?|suspects?|guesses?|heard|said that|says that|told me|mentions?|mentioned)\b/iu;

// 3. Realization & Modality states
const nearMissRe = /\b(?:nearly|almost|barely|came close to|almost didn't|thought (?:i|we) (?:had |'d )?(?:missed|lost|failed|broke|broken|forgot|forgotten|dropped|burnt|burned|ruined|sprained|left|overslept|spilled|misplaced|locked))\b[^.!?]*\b(?:but|yet|though|and still|still|managed|made it|caught it|in time|stayed|turned out|was actually|were actually|held off|recovered|saved|tucked|safe|inside|found)\b|\b(?:narrowly (?:avoided|escaped|missed)|dodged a bullet|pulled it out in time|made it (?:just )?in time|just in time)\b/i;
const cancelledRe = /\b(?:decided against|decided to stop|chose not to|decided not to|opted not to|called off|broke off|backed out|scrapped|cancelled|canceled|abandoned|gave up (?:on|halfway)|changed (?:my|our|his|her|their) mind|never ended up|didn't end up|did not end up|pulled out of|dropped out of|withdrew from|postponed|put off|turned down the offer|declined the)\b/i;
const discontinuedRe = /\b(?:stopped|no longer|quit (?!my job)|gave up|used to|decided to stop)\b/i;
const hypotheticalRe = /\b(?:if |unless |in case |if only |imagine |suppose |i wish|we wish|would have|could have|should have|might have|would've|could've|might've|pretend|hypothetical)\b/i;
const desireIntentRe = /\b(?:want(?:s|ed)? to|hope(?:s|d)? to|hoping to|plan(?:s|ning|ned)? to|intend(?:s|ed)? to|aim(?:s|ing)? to|offer(?:s|ed|ing)? to|would like to|would love to|wish to|trying to|eager to|thinking of|considering|supposed to|looking forward to)\b/i;
const farewellWillRe = /\b(?:i'll|i will|we'll|we will|catch you|see you|talk|speak|pick it up)\b[^.!?]*\b(?:goodbye|sign off|head off|head out|go now|leave now|later|tomorrow|soon|next week|next time|chat)\b/i;
const futureRe = /\b(?:tomorrow|next (?:week|month|year|term|monday|tuesday|wednesday|thursday|friday|saturday|sunday|recital|weekend|session|season|class|match|race|visit)|(?<!see you |until |till )next time|will (?:not )?(?!say goodbye|sign off|head off|head out|go now|leave now|catch|talk|speak|see|chat)|shall (?!say goodbye)|going to (?!say goodbye|sign off)|gonna)\b|\b(?:i'll|we'll)\b(?! (?:say goodbye|sign off|head off|head out|go now|leave now|catch|talk|speak|see|chat))/i;
const scheduledProgRe = /\b(?:is|are|am|'m|'re|'s) (?:moving abroad|moving to|relocating|getting married|flying to|travelling to|traveling to|retiring|graduating)\b/i;

function isFuture(t) {
  if (farewellWillRe.test(t) && !/\b(?:tomorrow|next (?:week|month|year|term|weekend|recital))\b/i.test(t)) return false;
  // Farewell phrases like "Catch you tomorrow" or "pick it up tomorrow" are handled by temporalConflict on future horizons,
  // unless paired with a non-future realized sentence!
  return futureRe.test(t) || scheduledProgRe.test(t);
}

// 4. Polarity, Omission/Prevention, Exclusion & Opposite-sense checks
const synNegRe = /\b(?:not|never|no|nothing|nobody|none|neither|nowhere|without|cannot|can't|won't|wouldn't|couldn't|shouldn't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't|failed to|unable to|refused to|refuses to|refuse to)\b/i;
const omittedActionRe = /\b(?:forgot to|forgotten to|neglected to|skipped|omitted|kept (?:me|us|him|her|them) from|prevented (?:me|us|him|her|them) from|stopped (?:me|us|him|her|them) from)\b/i;
const privConstructionRe = /\b(?:ran out of|out of|about to run out|nearly out of|left .{1,24} behind|leave .{1,24} out|left .{1,24} out|instead of|since (?:i|we) last|hate|dislike|despise|can't stand|paid off|debt-free|free of|clear of|non-?stop|forgot (?!to\b)|forgotten (?!to\b))\b/i;
const privNegRe = /\b(?:missing|lost|vanished|empty|blank|bare|broken|broke|snapped|cracked|crashed|dead|out of|ran out|about to run out|nearly out|low on|down to (?:the |my |our )?last|last bit|failed|rejected|turned down|declined|refused|denied|missed|late|too late|unable|stuck|jammed|offline|outage|unplugged|paid off|debt-free|clear of|free of|non-?stop|skip(?:ped|ping)?|omit(?:ted|ting)?|leave .{1,24} out|left .{1,24} out|left .{1,24} behind|since (?:i|we) last|forgot|forgotten|first time|ages|so long|long time|long stretch|rarely|seldom|hardly|barely|zero|alone|quiet|silent|dry|dried up|spoiled|ruined|burnt|burned|overcooked|undercooked|cold|freezing|soaked|drenched|exhausted|drained|worn out|gutted|heartbroken|devastated|disappointed|upset|stressed|anxious|nervous|butterflies|sick|ill|sore|aching|hurt|injured|sprained|bruised|bleeding|insomnia|sleepless|flat|puncture|punctured|leaking|flooded|blocked|clogged|delayed|stranded|cancelled|canceled|closed|shut|locked|hate|hated|dislike|despise|kept (?:me|us|him|her|them) from)\b/i;

function negatedStems(t) {
  const toks = lower(t).match(/[\p{L}\d']+/gu) || [];
  const out = new Set();
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i];
    const isNeg = /^(?:not|never|no|nothing|nobody|none|neither|nowhere|without|cannot|can't|won't|wouldn't|couldn't|shouldn't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't|unable|failed|refuse|refuses|refused)$/.test(w);
    if (!isNeg) continue;
    const span = w === 'without' ? 3 : 5;
    for (let j = i + 1; j < Math.min(toks.length, i + span); j++) {
      const next = toks[j];
      if (/^(?:but|and|so|because|while|when|if|though|although|this|that|last|next)$/.test(next)) break;
      if (negAuxStop.has(next) || next.length < 3) continue;
      out.add(stem(next));
    }
  }
  return out;
}

function polarityMismatch(a, b) {
  // Check omitted/prevented action asymmetry ("forgot to return" vs "returned"; "kept me from joining" vs "joined")
  const omA = omittedActionRe.test(a), omB = omittedActionRe.test(b);
  if (omA !== omB) {
    const other = omA ? b : a;
    if (!synNegRe.test(other) && !privNegRe.test(other)) return 'Omitted or prevented event';
  }
  // Check "instead of X" asymmetric exclusion ("with the rubbish instead of the recycling" vs "for recycling")
  const instRe = /\binstead of\s+(?:the |my |our |a |an )?([\p{L}'-]+)/iu;
  const iA = instRe.exec(a), iB = instRe.exec(b);
  if (!!iA !== !!iB) {
    const excluded = stem((iA || iB)[1]);
    const other = iA ? b : a;
    if (!synNegRe.test(other)) {
      const otherStems = new Set(wordsOf(other).map(stem));
      if (otherStems.has(excluded)) return 'Substituted or excluded event';
    }
  }
  // Standard syntactic negation vs positive comparison
  const negA = synNegRe.test(a), negB = synNegRe.test(b);
  if (negA !== negB) {
    const negSide = negA ? a : b;
    const posSide = negA ? b : a;
    const hasPrivConstruction = privConstructionRe.test(posSide);
    if (!hasPrivConstruction) {
      const negScope = negatedStems(negSide);
      const posStems = new Set(wordsOf(posSide).filter(w => !negAuxStop.has(w) && w.length >= 3).map(stem));
      const directContradiction = [...negScope].some(st => posStems.has(st));
      if (directContradiction) return 'Negated event contradiction';
      if (!privNegRe.test(posSide)) return 'Polarity changed';
    }
  }
  return null;
}

const oppositeGroups = [
  ['pass passed passes successful succeeded won win victory accepted approved qualified landed completed finished achieved aced', 'failed lost loses rejected declined refused disqualified unsuccessful defeat unfinished incomplete flunked'],
  ['open opened opens unlocked began begun started arrived arriving returns returned welcome online joined rejoined', 'closed closes shut locked ended departed goodbye bye farewell offline away'],
  ['fixed works working restored repaired recovered found located saved healed mended smoothly', 'lost vanished missing gone crashed broken broke snapped failed leaks leaking'],
  ['arrived delivered received aboard', 'delayed postponed cancelled canceled pending late missed'],
  ['increased rose climbed above higher exceeded more gained', 'decreased dropped fell below lower less'],
  ['gave gives lent lends offered paid handed', 'received borrowed borrows took takes'],
  ['hate hated dislike despise', 'love loved like adore enjoy enjoyed'],
  ['beat broke topped', 'missed trailed tied equalled equaled'],
  ['before prior earlier', 'after following later'],
  ['on lit active enabled', 'off dark muted disabled'],
  ['shorter smaller fewer narrower tighter lighter cheaper quieter', 'longer larger more wider looser heavier pricier louder'],
  ['early ahead', 'late behind'],
  ['hired promoted', 'fired dismissed'],
  ['approved accepted', 'awaiting pending rejected'],
  ['engaged married', 'separated divorced split'],
  ['serious', 'joking kidding'],
  ['charged full', 'dead empty drained'],
  ['awake', 'asleep'],
  ['hello hi hey hiya howdy morning', 'bye goodbye farewell goodnight']
].map(pair => pair.map(s => new Set(s.split(' '))));

function oppositeSense(a, b) {
  const xa = lower(a).match(/\p{L}+/gu) || [], yb = lower(b).match(/\p{L}+/gu) || [];
  const negA = negatedStems(a), negB = negatedStems(b);
  const multiPairs = [
    [/\bfirst time\b|\bnever\b.+\bbefore\b/i, /\bmany times|several times|lots of times|plenty of times|regular|often|hundredth|again and again|used to coming\b/i],
    [/\bin ages|so long|long time|long stretch\b/i, /\bjust here|just saw|minutes ago|a moment ago|earlier today\b/i],
    [/\bthrilled|delighted|ecstatic|overjoyed|elated|chuffed|proud|celebrating|wonderful|amazing|fantastic\b/i, /\bheartbroken|gutted|devastated|miserable|crushed|terrible|awful|furious|dreading\b/i],
    [/\bat home\b/i, /\baway from home\b/i],
    [/\bafter class|once the lesson is over\b/i, /\bduring class\b/i],
    [/\brun out|out of (?:battery|charge|power)|nearly dead|about to die|no charge\b/i, /\bfully charged|full battery|full charge|sticking around\b/i],
    [/\bsticking around|stay and talk\b/i, /\bsay goodbye|sign off|head off|head out|catch you later|see you\b/i],
    [/\bturned down|rejected|declined\b/i, /\baccepted|approved|published\b/i],
    [/^(?:hi|hello|hey|morning|good\s+(?:morning|afternoon|evening))\b/i, /^(?:bye|goodbye|good\s*night|see you|catch you|farewell|cheers for now)\b/i],
    [/\bjust arrived|arrived early|about to start\b/i, /\bheading home|heading off|packing up|signing off\b/i]
  ];
  for (const [r1, r2] of multiPairs) {
    if ((r1.test(a) && r2.test(b)) || (r2.test(a) && r1.test(b))) return true;
  }

  const [nA, nB] = canonicalNames(a, b);
  const converseTransfer = nA.length === 2 && nA.join('/') === nB.join('/') &&
    /\b(?:received|borrowed|took|got|accepted|collected|inherited)\b[^.!?]*\bfrom\b/i.test(a) !==
    /\b(?:received|borrowed|took|got|accepted|collected|inherited)\b[^.!?]*\bfrom\b/i.test(b);

  const stripIdioms = toks => toks.filter((t, i) =>
    !(t === 'caught' && toks[i + 1] === 'in') &&
    !(t === 'dropped' && /^(?:by|in|off|out)$/.test(toks[i + 1] || '')) &&
    !(t === 'missing' && /^(?:keys|wallet|glasses|ring|watch|phone|bag|hat|coat|scarf|ticket|card|book|letter|parcel)$/.test(toks[i + 1] || '')) &&
    !(t === 'left' && (toks[i + 1] === 'my' || toks[i + 1] === 'the' || toks[i - 1] === 'rolls' || toks[i - 1] === 'nothing' || toks[i - 1] === 'charge' || toks[i - 1] === 'bit'))
  );
  const ca = stripIdioms(xa), cb = stripIdioms(yb);

  const sign = (toks, negSet, posSet, oppSet) => {
    let val = 0;
    for (const t of toks) {
      const flipped = negSet.has(stem(t));
      if (posSet.has(t)) val += flipped ? -1 : 1;
      if (oppSet.has(t)) val += flipped ? 1 : -1;
    }
    return Math.sign(val);
  };
  return oppositeGroups.some(([p, n], idx) => {
    if (idx === 5 && converseTransfer) return false;
    return sign(ca, negA, p, n) * sign(cb, negB, p, n) < 0;
  });
}

// 5. Canonical Number / Cardinality & Directional Spans
const numMap = {
  zero: 0, one: 1, single: 1,
  two: 2, couple: 2, pair: 2,
  three: 3,
  four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, dozen: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100
};

function extractNumbers(t) {
  let s = lower(t);
  s = s.replace(/\bhalf a dozen\b/g, ' 6 ');
  s = s.replace(/\bfor the (?:very )?first time(?: ever)?\b/g, ' ');
  s = s.replace(/\bmy (?:very )?first time\b/g, ' ');
  s = s.replace(/\bwithout once\b/g, ' without ');
  s = s.replace(/\bnot once\b/g, ' ');
  s = s.replace(/\bonce (?:the|i|we|you|he|she|they|it|my|our|a)\b/g, ' ');
  s = s.replace(/\bat once\b/g, ' ');
  s = s.replace(/\bone of (?:my|our|the|his|her|their)\b/g, ' ');
  s = s.replace(/\bnot one\b/g, ' ');
  s = s.replace(/\bwithout a single\b/g, ' without ');
  s = s.replace(/\bwith (?:no|zero)\b/g, ' without ');
  s = s.replace(/\btwice\b/g, ' freq:2 ');
  s = s.replace(/\bthrice\b/g, ' freq:3 ');
  s = s.replace(/\bonce\b/g, ' freq:1 ');
  s = s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:times|occasions|taps)\b/g, (_, n) => ' freq:' + (numMap[n] ?? n) + ' ');
  s = s.replace(/\bon\s+(one|two|three|four|five|\d+)\s+(?:days|occasions)\b/g, (_, n) => ' freq:' + (numMap[n] ?? n) + ' ');
  s = s.replace(/\b(one|two|three|four|five|\d+)\s+(?:bike rides|walks|runs|visits|sessions)\b/g, (_, n) => ' freq:' + (numMap[n] ?? n) + ' ');

  const nums = [];
  const re = /(?:freq:\d+|-?\d+(?:[.:/]\d+)?%?|\b(?:zero|one|single|two|couple|pair|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b)/g;
  for (const m of s.matchAll(re)) {
    const raw = m[0];
    if (Object.hasOwn(numMap, raw)) nums.push(String(numMap[raw]));
    else nums.push(raw);
  }
  return nums;
}

function extractOrdinals(t) {
  let s = lower(t);
  s = s.replace(/\b(?:for the (?:very )?|my (?:very )?)first time(?: ever)?\b/g, ' ');
  s = s.replace(/\blast (?:night|week|month|year|evening|weekend|term|season|bit|train|bus|ferry|flight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|spring|summer|autumn|fall|winter)\b/g, ' ');
  s = s.replace(/\b(?:at last|since (?:i|we) last)\b/g, ' ');
  s = s.replace(/\b(?:one spot below the winner|runner[- ]up)\b/g, ' second ');
  return [...s.matchAll(/\b(first|second|third|fourth|fifth|last)\b/g)].map(m => m[1]);
}

function extractDirections(t) {
  const s = lower(t);
  const spans = [];
  const re = /\bfrom\s+(?:the\s+)?([\p{L}\d'-]+)\s+to\s+(?:the\s+)?([\p{L}\d'-]+)\b/gu;
  for (const m of s.matchAll(re)) {
    spans.push([m[1], m[2]]);
  }
  return spans;
}

function directionConflict(a, b) {
  const da = extractDirections(a), db = extractDirections(b);
  if (da.length && db.length) {
    for (const [x1, y1] of da) {
      for (const [x2, y2] of db) {
        if (x1 === y2 && y1 === x2 && x1 !== y1) return true;
      }
    }
  }
  // Comparative / contrastive clause reversal ("X than Y" vs "Y than X"; "X, not Y" vs "Y, not X")
  const revPivot = (s1, s2, re) => {
    const m1 = re.exec(lower(s1)), m2 = re.exec(lower(s2));
    if (!m1 || !m2) return false;
    const p1 = m1[1].trim(), q1 = m1[2].trim(), p2 = m2[1].trim(), q2 = m2[2].trim();
    return p1 && q1 && p1 !== q1 && p1 === q2 && q1 === p2;
  };
  if (revPivot(a, b, /\b([\p{L}\s'-]{2,28}?)\s+than\s+([\p{L}\s'-]{2,28}?)(?:[.!?,;]|$)/u)) return true;
  if (revPivot(a, b, /\b([\p{L}'-]+)\s+(?:the\s+\w+\s*)?,\s*not\s+([\p{L}'-]+)\b/u)) return true;
  return false;
}

// 6. Perspective & Kinship normalization
const kinshipMap = {
  girl: 'daughter', daughter: 'daughter',
  boy: 'son', son: 'son',
  mum: 'mother', mom: 'mother', mother: 'mother',
  dad: 'father', father: 'father',
  pal: 'friend', mate: 'friend', friend: 'friend',
  neighbor: 'neighbour', neighbour: 'neighbour',
  spouse: 'partner', partner: 'partner',
  husband: 'husband', wife: 'wife',
  sister: 'sister', brother: 'brother',
  aunt: 'aunt', uncle: 'uncle', cousin: 'cousin',
  colleague: 'colleague', coworker: 'colleague', teammate: 'teammate', boss: 'boss'
};

function kinshipRoles(t) {
  const s = lower(t).replace(/\bnext[- ]door\b/g, '');
  const out = new Set();
  for (const m of s.matchAll(/\b(?:my|our|the)\s+(?:little\s+|best\s+|closest\s+|elder\s+|older\s+|younger\s+|new\s+)?(girl|daughter|boy|son|mum|mom|mother|dad|father|pal|mate|friend|neighbou?r|spouse|partner|husband|wife|sister|brother|aunt|uncle|cousin|colleague|coworker|teammate|boss)\b/g)) {
    out.add(kinshipMap[m[1]]);
  }
  return [...out].sort();
}

const firstPersonRe = /\b(?:i|me|my|mine|we|us|our|ours|i'm|i've|i'll|i'd|we're|we've|we'll|we'd)\b/i;
const thirdPersonSubjectRe = /^(?:he|she|they|he's|she's|they're|he'd|she'd|they'd)\b/i;
const secondPersonSubjectRe = /^(?:you|your|you're|you've)\b/i;

function subjectPerspective(t) {
  const s = lower(t).trim();
  const hasFirst = firstPersonRe.test(s);
  if (/^(?:i|we)\b/.test(s)) return 'speaker';
  if (/^(?:my|our)\s+(?:little\s+|best\s+|closest\s+|new\s+)?(?:friend|colleague|neighbou?r|brother|sister|son|daughter|boy|girl|father|mother|mum|mom|dad|parent|partner|wife|husband|aunt|uncle|cousin|boss|teammate)(?:'s)?\b/i.test(s)) {
    return 'kin:' + (kinshipRoles(s)[0] || 'other');
  }
  if (thirdPersonSubjectRe.test(s) && !hasFirst) return 'third';
  return '';
}

function agentIsSpeaker(t) {
  const s = lower(t);
  if (/^i\s+(?:drove|let|allowed|permitted|helped|thanked|praised|coached|gave|lent|handed|sent|invited|taught|paid|borrowed|received|got)\b/.test(s)) {
    if (/^i\s+(?:borrowed|received|got)\b.+\bfrom\b/.test(s)) return 'patient';
    return 'agent';
  }
  if (/\b(?:drove|let|allowed|permitted|helped|thanked|praised|coached|gave|lent|handed|sent|invited|taught|paid)\s+me\b/.test(s)) return 'patient';
  if (/\b(?:had|got|received)\s+.{1,35}\b(?:from|permission)\b/.test(s) && firstPersonRe.test(s)) return 'patient';
  return '';
}

// 7. Orthogonal-Axis Temporal Occurrence Analysis
const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december';
const SEASONS = 'spring|summer|autumn|fall|winter';
const DAYS = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';

function parseTemporal(t) {
  const s = lower(t);
  const past = new Set(), present = new Set(), future = new Set();
  const pod = new Set(), weekdays = new Set(), months = new Set();

  // Past markers
  if (/\byesterday\s+morning\b/.test(s)) { past.add('yesterday'); pod.add('morning'); }
  else if (/\byesterday\s+afternoon\b/.test(s)) { past.add('yesterday'); pod.add('afternoon'); }
  else if (/\byesterday\s+(?:evening|night)\b/.test(s)) { past.add('yesterday'); pod.add('evening'); }
  else if (/\byesterday\b/.test(s)) past.add('yesterday');
  if (/\blast\s+(?:night|evening)\b/.test(s)) { past.add('last_night'); pod.add('evening'); }
  if (/\blast\s+morning\b/.test(s)) { past.add('last_morning'); pod.add('morning'); }
  if (/\blast\s+afternoon\b/.test(s)) { past.add('last_afternoon'); pod.add('afternoon'); }
  if (/\blast\s+week\b/.test(s)) past.add('last_week');
  if (/\blast\s+weekend\b/.test(s)) past.add('last_weekend');
  if (/\blast\s+month\b/.test(s)) past.add('last_month');
  if (/\blast\s+year\b/.test(s)) past.add('last_year');
  if (/\blast\s+(?:term|season)\b/.test(s)) past.add('last_term');
  if (/\b(?:the other day|a few days ago|days ago|weeks ago|months ago|years ago|previously|back then|in the past|last time|earlier this week)\b/.test(s)) past.add('past_other');

  // Present markers
  if (/\bthis\s+morning\b/.test(s)) { present.add('today'); pod.add('morning'); }
  if (/\bthis\s+afternoon\b/.test(s)) { present.add('today'); pod.add('afternoon'); }
  if (/\b(?:tonight|this\s+evening)\b/.test(s)) { present.add('today'); pod.add('evening'); }
  if (/\btoday\b/.test(s)) present.add('today');
  if (/\bthis\s+week\b/.test(s)) present.add('this_week');
  if (/\bthis\s+weekend\b/.test(s)) present.add('this_weekend');
  if (/\bthis\s+month\b/.test(s)) present.add('this_month');
  if (/\bthis\s+year\b/.test(s)) present.add('this_year');
  if (/\bthis\s+(?:term|season)\b/.test(s)) present.add('this_term');

  // Standalone part-of-day spans ("for the afternoon" vs "for the evening", "in the morning")
  if (/\b(?:for|in)\s+the\s+morning\b/.test(s)) pod.add('morning');
  if (/\b(?:for|in)\s+the\s+afternoon\b/.test(s)) pod.add('afternoon');
  if (/\b(?:for|in)\s+the\s+evening\b/.test(s)) pod.add('evening');

  // Future horizons
  if (/\btomorrow\s+morning\b/.test(s)) { future.add('tomorrow'); pod.add('morning'); }
  else if (/\btomorrow\s+afternoon\b/.test(s)) { future.add('tomorrow'); pod.add('afternoon'); }
  else if (/\btomorrow\s+(?:evening|night)\b/.test(s)) { future.add('tomorrow'); pod.add('evening'); }
  else if (/\btomorrow\b/.test(s)) future.add('tomorrow');
  if (/\bnext\s+week\b/.test(s)) future.add('next_week');
  if (/\bnext\s+weekend\b/.test(s)) future.add('next_weekend');
  if (/\bnext\s+month\b/.test(s)) future.add('next_month');
  if (/\bnext\s+year\b/.test(s)) future.add('next_year');
  if (/\bnext\s+(?:term|season)\b/.test(s)) future.add('next_term');

  // Weekdays
  for (const m of s.matchAll(new RegExp(`\\b(?:(this|last|next)\\s+)?(${DAYS})\\b`, 'g'))) {
    const pref = m[1] || '';
    const day = m[2];
    if (pref === 'last') past.add('last_' + day);
    else if (pref === 'next') future.add('next_' + day);
    else if (pref === 'this') present.add('this_' + day);
    weekdays.add((pref ? pref + '_' : 'day_') + day);
  }

  // Months & Seasons ("last August", "this spring", "in October")
  for (const m of s.matchAll(new RegExp(`\\b(?:(this|last|next|in)\\s+)?(${MONTHS}|${SEASONS})\\b`, 'g'))) {
    const pref = m[1] || '';
    const unit = m[2] === 'fall' ? 'autumn' : m[2];
    if (pref === 'last') past.add('last_' + unit);
    else if (pref === 'next') future.add('next_' + unit);
    else if (pref === 'this') present.add('this_' + unit);
    months.add((pref && pref !== 'in' ? pref + '_' : '') + unit);
  }

  return {past, present, future, pod, weekdays, months};
}

function temporalTags(t) {
  const p = parseTemporal(t);
  return new Set([...p.past, ...p.present, ...p.future, ...p.pod, ...p.weekdays, ...p.months]);
}

const disjoint = (a, b) => a.size > 0 && b.size > 0 && ![...a].some(x => b.has(x));

function temporalConflict(a, b) {
  const ta = parseTemporal(a), tb = parseTemporal(b);
  // 1. Past vs non-past era conflict
  if ((ta.past.size > 0) !== (tb.past.size > 0)) return true;
  // 2. Both past, but distinct past horizons (e.g. yesterday vs last week vs last August)
  if (ta.past.size > 0 && tb.past.size > 0) {
    const normPast = set => new Set([...set].map(x => x === 'last_night' || x === 'last_morning' || x === 'last_afternoon' ? 'yesterday' : x));
    if (disjoint(normPast(ta.past), normPast(tb.past))) return true;
  }
  // 3. Both future, but distinct future horizons (e.g. tomorrow vs next week)
  if (disjoint(ta.future, tb.future)) return true;
  // 4. Orthogonal part-of-day conflict ("for the afternoon" vs "for the evening", "this morning" vs "tonight")
  if (disjoint(ta.pod, tb.pod)) return true;
  // 5. Weekday conflict (ignore identical weekday sets; directional swaps checked separately)
  if (ta.weekdays.size > 0 && tb.weekdays.size > 0) {
    const wa = [...ta.weekdays].sort().join(','), wb = [...tb.weekdays].sort().join(',');
    if (wa !== wb) {
      // Allow "this_monday" <-> "day_monday" when neither side has past/future mismatch
      const bare = set => [...set].map(x => x.replace(/^(?:this|last|next|day)_/, '')).sort().join(',');
      if (bare(ta.weekdays) !== bare(tb.weekdays)) return true;
      const pref = set => [...set].map(x => x.split('_')[0]).filter(x => x !== 'day').sort().join(',');
      if (pref(ta.weekdays) && pref(tb.weekdays) && pref(ta.weekdays) !== pref(tb.weekdays)) return true;
    }
  }
  // 6. Month/Season conflict ("last August" vs "last October", "this spring" vs "this winter")
  if (disjoint(ta.months, tb.months)) return true;
  // 7. Present horizon scale conflict
  if ((ta.present.has('this_week') && tb.present.has('this_year')) ||
      (tb.present.has('this_week') && ta.present.has('this_year')) ||
      (ta.present.has('this_month') && tb.present.has('this_year')) ||
      (tb.present.has('this_month') && ta.present.has('this_year'))) return true;
  return false;
}

// 8. Full Event vs Preference Structural Inspection
function inspect(a, b) {
  let sharedVeto = null;
  if (quoteRe.test(a) || quoteRe.test(b)) sharedVeto = 'Question or quotation';
  else if (instructionRe.test(b) && !instructionRe.test(a)) sharedVeto = 'Instruction or request';
  else if (/\bplease\b/i.test(b) && !/\bplease\b/i.test(a)) sharedVeto = 'Instruction or request';
  else if (hearsayRe.test(a) !== hearsayRe.test(b)) sharedVeto = 'Reported or uncertain claim';
  else if (nearMissRe.test(a) !== nearMissRe.test(b)) sharedVeto = 'Event avoided or counterfactual';
  else if (cancelledRe.test(a) !== cancelledRe.test(b)) sharedVeto = 'Cancelled or retracted event';
  else if (discontinuedRe.test(a) !== discontinuedRe.test(b)) sharedVeto = 'Event discontinued or changed';
  else if (hypotheticalRe.test(a) !== hypotheticalRe.test(b)) sharedVeto = 'Conditional or hypothetical event';
  else if (desireIntentRe.test(a) !== desireIntentRe.test(b)) sharedVeto = 'Intended vs realized event';
  else if (isFuture(a) !== isFuture(b)) sharedVeto = 'Future vs realized event';

  if (!sharedVeto) sharedVeto = polarityMismatch(a, b);

  if (!sharedVeto) {
    const na = extractNumbers(a), nb = extractNumbers(b);
    if (na.join('/') !== nb.join('/')) sharedVeto = 'Number changed';
    else {
      const oa = extractOrdinals(a), ob = extractOrdinals(b);
      if (oa.length && ob.length && oa.join('/') !== ob.join('/')) sharedVeto = 'Ordinal changed';
    }
  }

  if (!sharedVeto && directionConflict(a, b)) sharedVeto = 'Direction or order changed';

  const [nA, nB] = canonicalNames(a, b);
  if (!sharedVeto && nA.join('/') !== nB.join('/')) sharedVeto = 'Different participants or roles';

  if (!sharedVeto) {
    const ka = kinshipRoles(a), kb = kinshipRoles(b);
    if (ka.join('/') !== kb.join('/')) sharedVeto = 'Speaker or participant changed';
    else {
      const sa = subjectPerspective(a), sb = subjectPerspective(b);
      if (sa && sb && sa !== sb) {
        const compatibleKin = (sa === 'speaker' && sb.startsWith('kin:') && ka.length > 0 && ka.join('/') === kb.join('/')) ||
          (sb === 'speaker' && sa.startsWith('kin:') && ka.length > 0 && ka.join('/') === kb.join('/'));
        if (!compatibleKin) sharedVeto = 'Speaker or participant changed';
      }
      if (!sharedVeto && secondPersonSubjectRe.test(a.trim()) !== secondPersonSubjectRe.test(b.trim())) {
        sharedVeto = 'Speaker or participant changed';
      }
      if (!sharedVeto) {
        const agA = agentIsSpeaker(a), agB = agentIsSpeaker(b);
        if (agA && agB && agA !== agB) sharedVeto = 'Speaker and object changed';
      }
      if (!sharedVeto) {
        const humanThird = t => /\b(?:he|she|him|her|his|himself|herself)\b/i.test(t) ||
          (/^(?:they|they're|they've|they'd)\b/i.test(t.trim()) && !firstPersonRe.test(t));
        if (nA.length === 0 && humanThird(a) !== humanThird(b)) {
          sharedVeto = 'Speaker or participant changed';
        }
      }
    }
  }

  if (!sharedVeto) {
    const permission = t => /\b(?:let|letting|allowed|allowing|permit|permitted|enabled|enabling) (?:me|you|us|them)\b|\bpermission\b/i.test(t);
    if (permission(a) !== permission(b)) sharedVeto = 'Permission and action differ';
  }

  if (!sharedVeto) {
    const polarity = t => /\b(?:came back|back on|restored|working again|turned on|switched on)\b/i.test(t) ? 1
      : /\b(?:went out|went off|outage|shut off|turned off|switched off|no longer working)\b/i.test(t) ? -1 : 0;
    if (polarity(a) * polarity(b) < 0) sharedVeto = 'Changed state';
  }

  if (!sharedVeto) {
    const prop = t => lower(t).match(/\btoo\s+(wide|narrow|small|large|tight|loose|hot|cold|sweet|salty|fast|slow|early|late|long|short|heavy|light|loud|quiet)\b/);
    const pa = prop(a), pb = prop(b);
    if (pa && pb && pa[1] !== pb[1]) sharedVeto = 'Conflicting property';
  }

  if (!sharedVeto && oppositeSense(a, b)) sharedVeto = 'Conflicting event';

  if (!sharedVeto) {
    const x = ChatContrast.words(a), y = ChatContrast.words(b);
    const e = x.filter(t => y.includes(t));
    if (e.length >= 3 && x.length === y.length && e.length === x.length && x.join(' ') !== y.join(' ') && !/\b(?:by|from)\b/i.test(b + ' ' + a)) {
      const firstWordsDiffer = x[0] !== y[0];
      const hasNames = nA.length >= 2 || kinshipRoles(a).length >= 1;
      if (firstWordsDiffer && hasNames) sharedVeto = 'Word order changed';
    }
  }

  const timeChanged = temporalConflict(a, b);
  const eventVeto = sharedVeto || (timeChanged ? 'Time or occurrence changed' : null);
  const preferenceVeto = sharedVeto;
  return {eventVeto, preferenceVeto, timeChanged, sharedVeto};
}

function guard(a, b, options = {}) {
  const scope = options.scope === 'situation' ? 'situation' : 'event';
  const r = inspect(a, b);
  return scope === 'situation' ? r.preferenceVeto : r.eventVeto;
}

// =========================================================================
// 9. Contradiction-Aware Pair Features (2.11) on Frozen 2.9 MiniLM Vectors
// =========================================================================

const AXIS_DEFS = [
  ['outcome',    'It succeeded, worked well, passed, and went smoothly.', 'It failed, broke down, went wrong, and did not work.'],
  ['integrity',  'It stayed intact, whole, sturdy, clean, dry, fresh, and spotless.', 'It tore, shattered, burned, spoiled, leaked, stained, got ruined, or fell apart.'],
  ['completion', 'I finished, completed, cleared, fixed, remembered, and managed to do it.', 'I skipped, forgot, abandoned, left it undone, missed out, or could not do it.'],
  ['order',      'It is neat, swept clear, coiled tidily, stacked, weeded, scrubbed, and spotless.', 'It is scattered, tangled, piled up, overgrown, caked with grime, messy, and choked with weeds.'],
  ['valence',    'Wonderful, happy, pleasant, relieved, proud, thriving, and great news.', 'Awful, frustrating, miserable, ruined, damaged, stressful, and bad news.'],
  ['presence',   'I arrived, joined, showed up, came in, and stayed.', 'I departed, left, headed home, stayed away, or missed it.'],
  ['function',   'It held air, moved smoothly, opened easily, drained clearly, and ran properly.', 'It went flat, jammed shut, got clogged, flooded, stuck, or stopped working.'],
  ['direction',  'It rose, climbed, grew, bloomed, increased, and improved.', 'It fell, dropped, shrank, wilted, withered, decreased, and worsened.'],
  ['social',     'Hello, welcome, good morning, glad to see you, just getting started.', 'Goodbye, farewell, good night, heading off, signing off, all done.']
];

function unitVec(v) {
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  const scale = 1 / (Math.sqrt(n) || 1);
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] * scale;
  return out;
}

let cachedAxes = null;
function getSemanticAxes() {
  if (cachedAxes) return cachedAxes;
  cachedAxes = AXIS_DEFS.map(([name, pos, neg]) => {
    const a = ChatContext.encode(pos).vector;
    const b = ChatContext.encode(neg).vector;
    const d = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) d[i] = a[i] - b[i];
    return {name, v: unitVec(d)};
  });
  return cachedAxes;
}

function meanUnit(words) {
  const out = new Float32Array(384);
  for (const w of words) {
    for (let i = 0; i < 384; i++) out[i] += w.v[i];
  }
  return unitVec(out);
}

function alignStats(src, dst) {
  if (!src.length || !dst.length) return {mean: 0, min: 0, q25: 0, max: 0};
  const best = src.map(w => {
    let m = -1;
    for (const u of dst) {
      const c = dot(w.v, u.v);
      if (c > m) m = c;
    }
    return m;
  });
  const sorted = [...best].sort((a, b) => a - b);
  const mean = best.reduce((s, v) => s + v, 0) / best.length;
  const q25 = sorted[Math.floor((sorted.length - 1) * 0.25)];
  return {mean, min: sorted[0], q25, max: sorted[sorted.length - 1]};
}

function axisContrast(ua, ub, axes) {
  let l2 = 0, oppMax = 0, prodSum = 0;
  for (const ax of axes) {
    const pa = dot(ua, ax.v), pb = dot(ub, ax.v);
    const diff = Math.abs(pa - pb);
    l2 += diff * diff;
    prodSum += pa * pb;
    if (pa * pb < 0) oppMax = Math.max(oppMax, diff);
  }
  return {l2: Math.sqrt(l2), oppMax, prodSum};
}

function tokenAxisContrast(wordsA, wordsB, axes) {
  if (!wordsA.length || !wordsB.length) return 0;
  let maxOpp = 0;
  for (const ax of axes) {
    let maxA = -1, minA = 1, maxB = -1, minB = 1;
    for (const w of wordsA) {
      const p = dot(w.v, ax.v);
      if (p > maxA) maxA = p;
      if (p < minA) minA = p;
    }
    for (const w of wordsB) {
      const p = dot(w.v, ax.v);
      if (p > maxB) maxB = p;
      if (p < minB) minB = p;
    }
    if (maxA > 0 && minB < 0) maxOpp = Math.max(maxOpp, Math.min(maxA, -minB));
    if (maxB > 0 && minA < 0) maxOpp = Math.max(maxOpp, Math.min(maxB, -minA));
  }
  return maxOpp;
}

const FEATURE_NAMES = [
  'sim', 'alignMinMean', 'alignMaxMean', 'alignAsym',
  'alignMinWorst', 'alignMaxWorst', 'alignQ25Min', 'alignMax',
  'sharedCtxMean', 'sharedCtxMin', 'diffCtxCos', 'diffAlignMin',
  'diffAlignAsym', 'diffWorst', 'diffCrossMin', 'sharedFrac',
  'lenRatio', 'logLen', 'sentAxL2', 'sentAxOppMax',
  'sentAxDot', 'diffAxL2', 'diffAxOppMax', 'diffAxDot',
  'tokAxContrast', 'namesAgree211', 'polarityAgree211', 'oppSense211'
];

function extractPairContext(a, b, x, y) {
  const filter = v => {
    const z = v.words.filter(w => !contentStop.has(w.text));
    return z.length ? z : v.words;
  };
  const l = filter(x), r = filter(y);
  const lStems = l.map(w => stem(w.text));
  const rStems = r.map(w => stem(w.text));
  const rStemSet = new Set(rStems), lStemSet = new Set(lStems);
  const lDiff = l.filter((w, i) => !rStemSet.has(lStems[i]));
  const rDiff = r.filter((w, i) => !lStemSet.has(rStems[i]));
  const uDiff = lDiff.length ? meanUnit(lDiff) : x.vector;
  const vDiff = rDiff.length ? meanUnit(rDiff) : y.vector;
  return {l, r, lStems, rStems, lDiff, rDiff, uDiff, vDiff};
}

function features211(a, b, x, y) {
  const axes = getSemanticAxes();
  const {l, r, lStems, rStems, lDiff, rDiff, uDiff, vDiff} = extractPairContext(a, b, x, y);
  const sim = dot(x.vector, y.vector);
  const al = alignStats(l, r), ar = alignStats(r, l);

  // Shared content-word contextual shift (detects Layer-6 polarity shift on identical nouns!)
  const sharedSims = [];
  const rByStem = new Map();
  r.forEach((w, i) => {
    const st = rStems[i];
    if (!rByStem.has(st)) rByStem.set(st, []);
    rByStem.get(st).push(w);
  });
  l.forEach((w, i) => {
    const hits = rByStem.get(lStems[i]);
    if (hits) {
      let best = -1;
      for (const h of hits) { const c = dot(w.v, h.v); if (c > best) best = c; }
      sharedSims.push(best);
    }
  });
  const sharedCtxMean = sharedSims.length ? sharedSims.reduce((s, v) => s + v, 0) / sharedSims.length : sim;
  const sharedCtxMin = sharedSims.length ? Math.min(...sharedSims) : sim;

  // Residual (unmatched content-word) contextual alignment — falls back to sim/align (NO high-Dice penalty!)
  const bothDiff = lDiff.length > 0 && rDiff.length > 0;
  const diffCtxCos = bothDiff ? dot(uDiff, vDiff) : sim;
  const dal = lDiff.length ? alignStats(lDiff, r) : al;
  const dar = rDiff.length ? alignStats(rDiff, l) : ar;
  const diffAlignMin = Math.min(dal.mean, dar.mean);
  const diffAlignAsym = Math.abs(dal.mean - dar.mean);
  const diffWorst = Math.min(dal.min, dar.min);
  const diffCrossMin = bothDiff ? Math.min(alignStats(lDiff, rDiff).mean, alignStats(rDiff, lDiff).mean) : sim;

  const setL = new Set(lStems), setR = new Set(rStems);
  const sharedCount = [...setL].filter(s => setR.has(s)).length;
  const maxLen = Math.max(l.length, r.length) || 1;
  const minLen = Math.min(l.length, r.length);

  // Semantic contrast axes (sentence-level, residual-level, and residual token extremum)
  const sentAx = axisContrast(x.vector, y.vector, axes);
  const diffAx = bothDiff ? axisContrast(uDiff, vDiff, axes) : {l2: 0, oppMax: 0, prodSum: sentAx.prodSum};
  const tokAxContrast = bothDiff ? tokenAxisContrast(lDiff, rDiff, axes) : 0;

  // Cleaned 2.11 structural signals
  const [nA, nB] = canonicalNames(a, b);
  const namesAgree211 = +(nA.join('/') === nB.join('/'));
  const polarityAgree211 = +(polarityMismatch(a, b) === null);
  const oppSense211 = +oppositeSense(a, b);

  return [
    sim,
    Math.min(al.mean, ar.mean),
    Math.max(al.mean, ar.mean),
    Math.abs(al.mean - ar.mean),
    Math.min(al.min, ar.min),
    Math.max(al.min, ar.min),
    Math.min(al.q25, ar.q25),
    Math.max(al.max, ar.max),
    sharedCtxMean,
    sharedCtxMin,
    diffCtxCos,
    diffAlignMin,
    diffAlignAsym,
    diffWorst,
    diffCrossMin,
    sharedCount / maxLen,
    minLen / maxLen,
    Math.log1p(minLen),
    sentAx.l2,
    sentAx.oppMax,
    sentAx.prodSum,
    diffAx.l2,
    diffAx.oppMax,
    diffAx.prodSum,
    tokAxContrast,
    namesAgree211,
    polarityAgree211,
    oppSense211
  ];
}

// Compute optional learned low-rank projection features if model.proj is present
function augmentWithProj(baseFeat, x, y, a, b, model) {
  if (!model || !model.proj || !model.proj.length) return baseFeat;
  const {uDiff, vDiff, lDiff, rDiff} = extractPairContext(a, b, x, y);
  const bothDiff = lDiff.length > 0 && rDiff.length > 0;
  const extra = [];
  for (const w of model.proj) {
    const pa = dot(x.vector, w), pb = dot(y.vector, w);
    extra.push(Math.abs(pa - pb), pa * pb);
    if (bothDiff) {
      const da = dot(uDiff, w), db = dot(vDiff, w);
      extra.push(Math.abs(da - db), da * db);
    } else {
      extra.push(0, pa * pb);
    }
  }
  return baseFeat.concat(extra);
}

function predict211(f, model, x, y, a, b) {
  const full = model.proj ? augmentWithProj(f, x, y, a, b, model) : f;
  const v = full.map((val, i) => Math.max(-4, Math.min(4, (val - model.mean[i]) / model.sd[i])));
  return model.heads.reduce((p, h) => {
    let logit = h.bias;
    for (let i = 0; i < h.w.length; i++) {
      let s = h.b[i];
      const row = h.w[i];
      for (let j = 0; j < row.length; j++) s += row[j] * v[j];
      logit += Math.tanh(s) * h.out[i];
    }
    return p + 1 / (1 + Math.exp(-logit));
  }, 0) / model.heads.length;
}

const {features: features29, predict: predict29, lex} = ChatPair;

root.ChatPair211 = {
  inspect, guard,
  guardEvent: (a, b) => inspect(a, b).eventVeto,
  guardPreference: (a, b) => inspect(a, b).preferenceVeto,
  features211, predict211, augmentWithProj, extractPairContext,
  features29, predict29, lex, simple,
  canonicalNames, extractNames, extractNumbers, extractDirections,
  temporalTags, temporalConflict, polarityMismatch, oppositeSense,
  getSemanticAxes, FEATURE_NAMES
};
if (typeof module !== 'undefined') module.exports = root.ChatPair211;
})(globalThis);
