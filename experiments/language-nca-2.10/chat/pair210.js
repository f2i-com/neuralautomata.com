// Language NCA 2.10: Comparative Event-Identity vs. Reusable-Preference guards.
// Keeps the frozen 2.9 MiniLM encoder and 723-parameter pair MLP unchanged.
// Separates event-level invariants (including occurrence time) from reusable
// response-preference invariants (realization, polarity, participants, roles, quantities).
(function(root){
'use strict';

const {dot} = ChatContext;
const simple = t => t.normalize('NFC').trim().toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').replace(/[!.]+$/, '');
const lower = t => t.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'");
const wordsOf = t => lower(t).match(/[\p{L}\d']+/gu) || [];

// Common sentence-initial non-name words (closed-class, greetings, discourse, everyday nouns/verbs)
const initStop = new Set((
  'the a an this that these those my our your his her its their i we you he she it they me us him them ' +
  'hi hello hey hiya howdy morning afternoon evening night good great nice happy wishing welcome cheers ' +
  'bye goodbye farewell see catch talk speak take care thanks thank ta ' +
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
  'notwithstanding despite without with for from into onto over under by at on in of to as about around ' +
  'here there back away down up out off ' +
  'such what how who why which whose can could will would shall should may might must do does did have has had ' +
  'am is are was were be been being let lets make made keep kept put got get go going come coming ' +
  'need needed want wanted try tried trying look looks looking seem seems feel feels feeling sound sounds ' +
  'turn turns turning check checks checking start starting end ending open opening close closing ' +
  'almost nearly barely hardly'
).split(/\s+/));

const midNameIgnore = new Set((
  'i im ive ill id monday tuesday wednesday thursday friday saturday sunday ' +
  'january february march april may june july august september october november december ' +
  'new year christmas easter thanksgiving halloween street road avenue lane park plaza square bridge station'
).split(/\s+/));

function extractNames(t) {
  const norm = t.normalize('NFC').replace(/[’‘]/g, "'");
  const found = [];
  const sentences = norm.split(/(?<=[.!?:;])\s+|^\s*/u).filter(Boolean);
  for (const sent of sentences) {
    const tokens = [...sent.matchAll(/(\p{Lu}[\p{L}\d'-]*)/gu)];
    for (const m of tokens) {
      const raw = m[1].replace(/'s$/i, '');
      const low = raw.toLowerCase();
      if (low === 'i' || /^i'(?:m|ve|ll|d)$/i.test(raw)) continue;
      if (midNameIgnore.has(low)) continue;
      const atStart = m.index === 0;
      if (atStart) {
        if (initStop.has(low)) continue;
        if (/(?:ing|tion|ment|ness|less|ful|ous|ive|able|ible|ly)$/i.test(low)) continue;
        const after = sent.slice(m.index + m[0].length);
        const looksNamed = /^(?:'s\b|\s+(?:and\s+\p{Lu}|here\b|is\b|was\b|were\b|has\b|had\b|did\b|does\b|will\b|would\b|can\b|could\b|got\b|gave\b|lent\b|borrowed\b|handed\b|sent\b|told\b|asked\b|helped\b|assisted\b|thanked\b|praised\b|trusted\b|followed\b|coached\b|drove\b|invited\b|called\b|texted\b|wrote\b|visited\b|moved\b|lives\b|lived\b|works\b|worked\b|won\b|lost\b|passed\b|failed\b|arrived\b|left\b|came\b|went\b|made\b|took\b|brought\b|received\b|offered\b|accepted\b|declined\b|refused\b|cancelled\b|canceled\b|postponed\b|promised\b|agreed\b|said\b|says\b|thinks\b|believes\b|claims\b|knows\b|found\b|missed\b|broke\b|fixed\b|built\b|finished\b|completed\b|started\b|opened\b|closed\b|joined\b|met\b|hired\b|promoted\b|fired\b|paid\b|baked\b|cooked\b|painted\b|played\b|read\b|kept\b|put\b|set\b|picked\b|chose\b|let\b|allowed\b|permitted\b))/u.test(after);
        if (!looksNamed) continue;
      }
      found.push(raw);
    }
  }
  return found;
}

function canonicalNames(a, b) {
  const lowA = new Set(wordsOf(a)), lowB = new Set(wordsOf(b));
  const rawA = extractNames(a), rawB = extractNames(b);
  const cleanList = (text, raw, otherRaw, otherWords) => {
    const filtered = raw.filter(n => !otherWords.has(n.toLowerCase()) || otherRaw.includes(n));
    if (filtered.length === 2) {
      const passive = /\b(?:(?:is|was|were|got|been|are)\b[^.!?]*\bby|(?:received|borrowed|took|got|heard|accepted|collected|inherited)\b[^.!?]*\bfrom)\b/i.test(text);
      if (passive) filtered.reverse();
    }
    return filtered;
  };
  return [cleanList(a, rawA, rawB, lowB), cleanList(b, rawB, rawA, lowA)];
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
  rode: 'ride', ridden: 'ride', hid: 'hide', hidden: 'hide', bit: 'bite', bitten: 'bite'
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

// 2. Epistemic / Hearsay / Attribution (excluding "short story", "say a few words", "said no")
const hearsayRe = /\b(?:according to|apparently|allegedly|rumou?r(?:ed)?|supposedly|reportedly|quoted?|read that|wrote that|texted (?:me )?that|heard (?:that|about|from)|claimed (?:that|to)|claims? (?:that|to)|unsure|uncertain|not sure|i doubt|i wonder|maybe|perhaps|probably|possibly|potentially|presumably|might (?:know|be|have|turn|rain|drop|miss|fail|win|pass|cancel|leave|arrive|come|go|need|want|run|get)|could be|may be|seems? like|looks? like|when i said i'd|said (?:i|we|he|she|they)'d)\b|\b(?:someone|somebody|they|he|she|my (?:sister|brother|friend|colleague|neighbou?r|mother|father|mum|mom|dad|aunt|uncle|cousin|partner|wife|husband|boss|teammate)|[\p{Lu}][\p{L}'-]+) (?:thinks?|believes?|reckons?|suspects?|guesses?|heard|said that|says that|told me|mentions?|mentioned)\b/iu;

// 3. Realization & Modality states
const nearMissRe = /\b(?:nearly|almost|barely|came close to|almost didn't|thought (?:i|we) (?:missed|lost|failed|broke|forgot|dropped|burnt|burned|ruined|sprained|left|overslept|spilled))\b[^.!?]*\b(?:but|yet|though|and still|still|managed|made it|caught it|in time|stayed|turned out|was actually|were actually|held off|recovered|saved)\b|\b(?:narrowly (?:avoided|escaped|missed)|dodged a bullet|pulled it out in time|made it (?:just )?in time|just in time)\b/i;
const cancelledRe = /\b(?:decided against|decided to stop|chose not to|decided not to|opted not to|called off|broke off|backed out|scrapped|cancelled|canceled|abandoned|gave up (?:on|halfway)|changed (?:my|our|his|her|their) mind|never ended up|didn't end up|did not end up|pulled out of|dropped out of|withdrew from|postponed|put off|turned down the offer|declined the)\b/i;
const discontinuedRe = /\b(?:stopped|no longer|quit (?!my job)|gave up|used to|decided to stop)\b/i;
const hypotheticalRe = /\b(?:if |unless |in case |if only |imagine |suppose |i wish|we wish|would have|could have|should have|might have|would've|could've|might've|pretend|hypothetical)\b/i;
const desireIntentRe = /\b(?:want(?:s|ed)? to|hope(?:s|d)? to|hoping to|plan(?:s|ning|ned)? to|intend(?:s|ed)? to|aim(?:s|ing)? to|would like to|would love to|wish to|trying to|eager to|thinking of|considering|supposed to|looking forward to)\b/i;
const farewellWillRe = /\b(?:i'll|i will|we'll|we will) (?:say goodbye|sign off|head off|head out|go now|leave now|catch you|talk|speak|see you|chat)\b/i;
const futureRe = /\b(?:tomorrow|next (?:week|month|year|term|monday|tuesday|wednesday|thursday|friday|saturday|sunday|recital|weekend|session|season|class|match|race|visit)|(?<!see you |until |till )next time|will (?:not )?(?!say goodbye|sign off|head off|head out|go now|leave now|catch|talk|speak|see|chat)|shall (?!say goodbye)|going to (?!say goodbye|sign off)|gonna)\b|\b(?:i'll|we'll)\b(?! (?:say goodbye|sign off|head off|head out|go now|leave now|catch|talk|speak|see|chat))/i;
// Only future-arrangement progressive verbs (NOT "is starting" which means right now)
const scheduledProgRe = /\b(?:is|are|am|'m|'re|'s) (?:moving abroad|moving to|relocating|getting married|flying to|travelling to|traveling to|retiring|graduating)\b/i;

function isFuture(t) {
  if (farewellWillRe.test(t) && !/\b(?:tomorrow|next (?:week|month|year|term|weekend|recital))\b/i.test(t)) return false;
  return futureRe.test(t) || scheduledProgRe.test(t);
}

// 4. Polarity & Opposite-sense checks
const synNegRe = /\b(?:not|never|no|nothing|nobody|none|neither|nowhere|without|cannot|can't|won't|wouldn't|couldn't|shouldn't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't|failed to|unable to|refused to)\b/i;
// Explicit privative/exclusion constructions where a noun/verb inside the clause is ABSENT/EXCLUDED
const privConstructionRe = /\b(?:ran out of|out of|about to run out|nearly out of|left .{1,24} behind|leave .{1,24} out|left .{1,24} out|instead of|since (?:i|we) last|hate|dislike|despise|can't stand|paid off|debt-free|free of|clear of|skip(?:ped|ping)?|omit(?:ted|ting)?|forgot|forgotten)\b/i;
const privNegRe = /\b(?:missing|lost|vanished|empty|blank|bare|broken|broke|snapped|cracked|crashed|dead|out of|ran out|about to run out|nearly out|low on|down to|last bit|failed|rejected|turned down|declined|refused|denied|missed|late|too late|unable|stuck|jammed|offline|outage|unplugged|paid off|debt-free|clear of|free of|skip(?:ped|ping)?|omit(?:ted|ting)?|leave .{1,24} out|left .{1,24} out|left .{1,24} behind|instead of|since (?:i|we) last|forgot|forgotten|first time|ages|so long|long time|long stretch|rarely|seldom|hardly|barely|zero|alone|quiet|silent|dry|dried up|spoiled|ruined|burnt|burned|overcooked|undercooked|cold|freezing|soaked|drenched|exhausted|drained|worn out|gutted|heartbroken|devastated|disappointed|upset|stressed|anxious|nervous|butterflies|sick|ill|sore|aching|hurt|injured|sprained|bruised|bleeding|insomnia|sleepless|flat|puncture|leaking|flooded|blocked|clogged|delayed|stranded|cancelled|canceled|closed|shut|locked|hate|hated|dislike|despise)\b/i;

function negatedStems(t) {
  const toks = lower(t).match(/[\p{L}\d']+/gu) || [];
  const out = new Set();
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i];
    const isNeg = /^(?:not|never|no|nothing|nobody|none|neither|nowhere|without|cannot|can't|won't|wouldn't|couldn't|shouldn't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't|unable|failed)$/.test(w);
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
  // Multi-word opposites
  const multiPairs = [
    [/\bfirst time\b|\bnever\b.+\bbefore\b/i, /\bmany times|several times|lots of times|plenty of times|regular|often|hundredth|again and again|used to coming\b/i],
    [/\bin ages|so long|long time|long stretch\b/i, /\bjust here|just saw|minutes ago|a moment ago|earlier today\b/i],
    [/\bthrilled|delighted|ecstatic|overjoyed|elated|chuffed|proud|celebrating|wonderful|amazing|fantastic\b/i, /\bheartbroken|gutted|devastated|miserable|crushed|terrible|awful|furious|dreading\b/i],
    [/\bat home\b/i, /\baway from home\b/i],
    [/\bafter class|once the lesson is over\b/i, /\bduring class\b/i],
    [/\brun out|out of (?:battery|charge|power)|nearly dead|about to die|no charge\b/i, /\bfully charged|full battery|full charge|sticking around\b/i],
    [/\bsticking around|stay and talk\b/i, /\bsay goodbye|sign off|head off|head out|catch you later|see you\b/i],
    [/\bturned down|rejected|declined\b/i, /\baccepted|approved|published\b/i]
  ];
  for (const [r1, r2] of multiPairs) {
    if ((r1.test(a) && r2.test(b)) || (r2.test(a) && r1.test(b))) return true;
  }

  // Handle converse transfer verbs across 2 named participants ("A handed B X" <-> "B received X from A")
  const [nA, nB] = canonicalNames(a, b);
  const converseTransfer = nA.length === 2 && nA.join('/') === nB.join('/') &&
    /\b(?:received|borrowed|took|got|accepted|collected|inherited)\b[^.!?]*\bfrom\b/i.test(a) !==
    /\b(?:received|borrowed|took|got|accepted|collected|inherited)\b[^.!?]*\bfrom\b/i.test(b);

  // Exclude phrasal idioms whose literal word collides with an antonym group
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
    if (idx === 5 && converseTransfer) return false; // gave/handed <-> received from with aligned [agent, patient]
    return sign(ca, negA, p, n) * sign(cb, negB, p, n) < 0;
  });
}

// 5. Canonical Number / Cardinality Extraction (separating counts vs frequencies!)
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
  s = s.replace(/\bonce (?:the|i|we|you|he|she|they|it|my|our|a)\b/g, ' ');
  s = s.replace(/\bat once\b/g, ' ');
  s = s.replace(/\bone of (?:my|our|the|his|her|their)\b/g, ' ');
  s = s.replace(/\bnot one\b/g, ' ');
  s = s.replace(/\bwithout a single\b/g, ' without ');
  s = s.replace(/\bwith no\b/g, ' without ');
  // Normalize frequency phrases ("twice", "two times", "on two occasions", "two days each week") to freq:N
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
  s = s.replace(/\blast (?:night|week|month|year|evening|weekend|term|season|bit|train|bus|ferry|flight|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g, ' ');
  s = s.replace(/\b(?:at last|since (?:i|we) last)\b/g, ' ');
  s = s.replace(/\b(?:one spot below the winner|runner[- ]up)\b/g, ' second ');
  return [...s.matchAll(/\b(first|second|third|fourth|fifth|last)\b/g)].map(m => m[1]);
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
  // Only mark sentence-initial "they" as third-party if the utterance does NOT also belong to the speaker ("They turned up... keys of mine")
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

// 7. Temporal Occurrence Bucketing (THE Event Identity vs Reusable Preference boundary!)
function temporalTags(t) {
  const s = lower(t);
  const tags = new Set();
  if (/\byesterday\s+morning\b/.test(s)) tags.add('yesterday_morning');
  else if (/\byesterday\s+(?:evening|night)\b/.test(s)) tags.add('last_night');
  else if (/\byesterday\b/.test(s)) tags.add('yesterday');
  if (/\blast\s+(?:night|evening)\b/.test(s)) tags.add('last_night');
  if (/\blast\s+week\b/.test(s)) tags.add('last_week');
  if (/\blast\s+weekend\b/.test(s)) tags.add('last_weekend');
  if (/\blast\s+month\b/.test(s)) tags.add('last_month');
  if (/\blast\s+year\b/.test(s)) tags.add('last_year');
  if (/\blast\s+(?:term|season)\b/.test(s)) tags.add('last_term');
  if (/\b(?:the other day|a few days ago|days ago|weeks ago|months ago|years ago|previously|back then|in the past|last time|earlier this week)\b/.test(s)) tags.add('past_other');

  if (/\bthis\s+morning\b/.test(s)) tags.add('this_morning');
  if (/\bthis\s+afternoon\b/.test(s)) tags.add('this_afternoon');
  if (/\b(?:tonight|this\s+evening)\b/.test(s)) tags.add('tonight');
  if (/\btoday\b/.test(s)) tags.add('today');
  if (/\bthis\s+week\b/.test(s)) tags.add('this_week');
  if (/\bthis\s+weekend\b/.test(s)) tags.add('this_weekend');
  if (/\bthis\s+month\b/.test(s)) tags.add('this_month');
  if (/\bthis\s+year\b/.test(s)) tags.add('this_year');
  if (/\bthis\s+(?:term|season)\b/.test(s)) tags.add('this_term');

  for (const m of s.matchAll(/\b(?:(this|last|next)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g)) {
    tags.add((m[1] ? m[1] + '_' : 'day_') + m[2]);
  }
  return tags;
}

const pastBuckets = new Set(['yesterday', 'yesterday_morning', 'last_night', 'last_week', 'last_weekend', 'last_month', 'last_year', 'last_term', 'past_other']);
const presentBuckets = new Set(['today', 'this_morning', 'this_afternoon', 'tonight', 'this_week', 'this_weekend', 'this_month', 'this_year', 'this_term']);

function temporalConflict(a, b) {
  const ta = temporalTags(a), tb = temporalTags(b);
  if (!ta.size && !tb.size) return false;
  const hasPastA = [...ta].some(x => pastBuckets.has(x) || x.startsWith('last_'));
  const hasPastB = [...tb].some(x => pastBuckets.has(x) || x.startsWith('last_'));
  if (hasPastA !== hasPastB) return true;
  if (ta.size && tb.size) {
    const expand = set => {
      const e = new Set(set);
      if (e.has('today')) { e.add('this_morning'); e.add('this_afternoon'); e.add('tonight'); }
      if (e.has('yesterday')) { e.add('yesterday_morning'); e.add('last_night'); }
      return e;
    };
    const ea = expand(ta), eb = expand(tb);
    const overlap = [...ea].some(x => eb.has(x));
    if (!overlap) {
      const conflictPairs = [
        ['this_morning', 'tonight'], ['this_morning', 'this_afternoon'], ['this_afternoon', 'tonight'],
        ['yesterday_morning', 'last_night'], ['last_week', 'last_month'], ['last_week', 'last_year'],
        ['this_week', 'this_year'], ['this_month', 'this_year']
      ];
      for (const [x, y] of conflictPairs) {
        if ((ta.has(x) && tb.has(y)) || (ta.has(y) && tb.has(x))) return true;
      }
      const daysA = [...ta].filter(x => /(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.test(x));
      const daysB = [...tb].filter(x => /(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.test(x));
      if (daysA.length && daysB.length && daysA.join() !== daysB.join()) return true;
      if (hasPastA && hasPastB && [...ta].join() !== [...tb].join()) return true;
    }
  }
  return false;
}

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

  if (!sharedVeto) {
    // Polarity / Negation comparison
    const negA = synNegRe.test(a), negB = synNegRe.test(b);
    if (negA !== negB) {
      const negSide = negA ? a : b;
      const posSide = negA ? b : a;
      const hasPrivConstruction = privConstructionRe.test(posSide);
      if (!hasPrivConstruction) {
        const negScope = negatedStems(negSide);
        const posStems = new Set(wordsOf(posSide).filter(w => !negAuxStop.has(w) && w.length >= 3).map(stem));
        const directContradiction = [...negScope].some(st => posStems.has(st));
        if (directContradiction) sharedVeto = 'Negated event contradiction';
        else if (!privNegRe.test(posSide)) sharedVeto = 'Polarity changed';
      }
    }
  }

  if (!sharedVeto) {
    const na = extractNumbers(a), nb = extractNumbers(b);
    if (na.join('/') !== nb.join('/')) sharedVeto = 'Number changed';
    else {
      const oa = extractOrdinals(a), ob = extractOrdinals(b);
      if (oa.length && ob.length && oa.join('/') !== ob.join('/')) sharedVeto = 'Ordinal changed';
    }
  }

  const [nA, nB] = canonicalNames(a, b);
  if (!sharedVeto && nA.join('/') !== nB.join('/')) sharedVeto = 'Different participants or roles';

  if (!sharedVeto) {
    const ka = kinshipRoles(a), kb = kinshipRoles(b);
    if (ka.join('/') !== kb.join('/')) sharedVeto = 'Speaker or participant changed';
    else {
      const sa = subjectPerspective(a), sb = subjectPerspective(b);
      // Only veto speaker vs third/kin if BOTH don't already share the same kinship/first-person context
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
        // Only flag third-party mismatch when one side introduces an explicit third-person human agent
        // (he/she/they as actor) absent on the other side, without blocking impersonal passive rewrites!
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

const {features, predict, lex} = ChatPair;

root.ChatPair210 = {
  inspect, guard,
  guardEvent: (a, b) => inspect(a, b).eventVeto,
  guardPreference: (a, b) => inspect(a, b).preferenceVeto,
  features, predict, lex, simple,
  extractNames, extractNumbers, temporalTags, temporalConflict
};
if (typeof module !== 'undefined') module.exports = root.ChatPair210;
})(globalThis);
