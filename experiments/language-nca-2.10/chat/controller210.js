// Language NCA 2.10 Controller: preserves every safety, factual, reminder and constraint rule
// from 2.9, fixes the "back to" false goal-resumption trigger, and honours approved personal
// social lessons (from exact recall or semantic matching) ahead of generic heuristic social defaults.
(function(root) {
'use strict';
const profiles = root.ChatProfiles;
const clean = s => String(s || '').trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
const lower = s => clean(s).toLowerCase();
const same = (a, b) => lower(a) === lower(b);
const unique = list => [...new Set(list)];
const speaker = s => /^i$/i.test(s) ? 'user' : s;
const spoken = s => s === 'user' ? 'You' : s;
const questionCount = s => (s.match(/[?？]+/g) || []).length;
const topic = s => /\b(import|upload|citation|chapters?)\b/i.test(s) ? 'import' :
  /\b(checkpoints?|files?|backup|restore)\b/i.test(s) ? 'files' :
  /\b(scores?|tests?|build|out of)\b/i.test(s) ? 'progress' :
  /\b(book|novel|read)\b/i.test(s) ? 'reading' : 'chat';
const number = x => /^\d+$/.test(x) ? +x :
  ['zero','one','two','three','four','five','six','seven','eight','nine','ten'].indexOf(lower(x));
const validValue = value => typeof value === 'string' && !!value.trim() &&
  value.length <= 96 && !/[\r\n?！!？<>"“”]/.test(value);
const unsafe = s => /["“”‘’\u0060]|(?:^|\s)'[^']+'|\b(?:fiction\w*|imaginary|pretend\w*|example|quote\w*|story|character|allegedly|said|told|reported|says|heard|if|whether|might|may|would|could|perhaps|maybe|possibly|probably|suppose|imagine|guess|hope|wish|unless|hypothetical\w*|plan(?:ning)?|won't|don't|not|never)\b/i.test(clean(s));
const correction = s => /^(?:no[,!]|correction\b|actually\b|wait\b|oops\b|i meant\b|that was wrong)/i.test(s) ||
    /(?:[—–]|[,;.!])\s*(?:no,|actually|sorry|i mean|correction)\b/i.test(s);

function direct(raw) {
  let s = clean(raw).replace(/^(?:no|actually|correction|wait|oops|i meant)\b[,:.!\s-]+/i, '');
  s = s.replace(/^(?:please )?(?:remember|save|note)(?: that| this)?[: ,]+/i, '').replace(/[.!]+$/, '');
  if (!s || unsafe(s) || /[?？]/.test(s)) return null;
  const own = (relation, value) => validValue(value) ? {subject: 'user', relation, value} : null;
  let m;
  if ((m = /^my (?:own )?(preferred city|favou?rite (?:city|book|colo[u]?r|food)|name|nickname) is (.{1,80})$/i.exec(s))) {
    return own(lower(m[1]).replace('favorite', 'favourite').replace('color', 'colour'), m[2]);
  }
  if ((m = /^i (?:now )?(?:live in|moved to|have moved to|reside in|am based in) ([\p{L}][\p{L} '’-]{0,55})$/iu.exec(s))) {
    return own('lives in', m[1]);
  }
  if ((m = /^i (?:now )?prefer (.{1,72})$/i.exec(s))) return own('preference', m[1]);
  if ((m = /^(?:call me|my name's) ([\p{L}][\p{L} -]{0,48})$/iu.exec(s))) return own('name', m[1]);
  return null;
}

function proposal(raw) {
  if (unsafe(raw) || /[?？]/.test(raw)) return null;
  const bits = clean(raw).split(/\s*(?:[—–]|[,;.!]\s*)\s*(?:no|actually|sorry|i mean|correction)\b[, :!-]*/i);
  const orig = direct(bits[0]);
  if (bits.length === 1) return orig;
  const last = bits.at(-1).replace(/[.!]+$/, '');
  return direct(last) || (orig && /^[\p{L}][\p{L} -]{0,48}$/u.test(last) ? {...orig, value: last} : null);
}

function instruction(items, re) {
  return items.findLast(t => !/["“”]|(?:^|\s)'[^']+'|\b(?:fiction\w*|story|said|told|says|reported)\b/i.test(t.text) && re.test(t.text));
}

function goalOf(t) {
  const s = clean(t.text);
  if (unsafe(s)) return null;
  const m = /(?:after (?:the |our )?([\w -]{1,30})[, ]+|(?:next(?: step)?(?: is|,|:)?|then|we(?:'ll| should| will))\s+)(?:to )?(check|count|review|verify|test|open|inspect|compare|read|fix|export|save)\s+(?:the |our )?([\w -]{1,50})[.!]?$/i.exec(s);
  if (!m) return null;
  const value = lower(m[2] + ' ' + m[3]);
  return {topicId: m[1] ? lower(m[1]) : topic(s), value, source: t.source};
}

function transcript(history, memories) {
  const users = [], facts = [], goals = [];
  const add = (claim, source) => facts.push({...claim, source});
  for (const memory of memories) {
    if (!['current','superseded','historical'].includes(memory.status) || memory.subject !== 'user' ||
        !validValue(memory.value) || !memory.id) continue;
    add({subject: 'user', relation: memory.relation, value: memory.value, time: memory.status === 'current' ? 'current' : 'past'},
        {memoryId: memory.id, turnId: memory.sourceTurnId || memory.turnId || null});
  }
  for (const [i, entry] of history.entries()) {
    if (entry.role !== 'user' || typeof entry.text !== 'string' || entry.forgotten || entry.suppressed || entry.deleted || entry.imported || entry.attachment) continue;
    const text = entry.text;
    const source = {turnId: entry.id ?? i + 1, position: i + 1, start: 0, end: text.length};
    const t = {text: clean(text), source};
    users.push(t);
    const goal = goalOf(t);
    if (goal) goals.push(goal);
    if (/^(?:that|it) was wrong[.!]?$/i.test(t.text)) {
      const last = facts.at(-1);
      if (last) for (const f of facts) if (f.subject === last.subject && f.relation === last.relation) f.retracted = true;
      continue;
    }
    const proposed = proposal(text);
    if (proposed) { add(proposed, source); continue; }
    if (/["“”]/.test(text)) continue;
    for (const part of text.matchAll(/[^.!?\r\n]+[.!?]?/g)) {
      const s = clean(part[0]).replace(/^(?:correction|actually|no|oops)[,: -]+/i, '').replace(/[.!]+$/, '');
      if (!s || unsafe(s) || /\?/.test(s)) continue;
      const ref = {...source, start: part.index, end: part.index + part[0].length};
      let m;
      if ((m = /^([\p{Lu}][\p{L}'-]*(?: [\p{Lu}][\p{L}'-]*)?) (?:now )?(?:lives in|resides in|moved to) ([\p{Lu}][\p{L}' -]*)$/u.exec(s))) {
        add({subject: m[1], relation: 'lives in', value: m[2]}, ref);
      } else if ((m = /^([\p{Lu}][\p{L}'-]*(?: [\p{Lu}][\p{L}'-]*)?) (chose|picked|selected|helped|assisted|completed|finished|owns|trusts) (?:the )?([\p{L} -]{1,55})$/u.exec(s))) {
        const relation = ({picked: 'chose', selected: 'chose', assisted: 'helped', finished: 'completed'})[m[2]] || m[2];
        add({subject: speaker(m[1]), relation, value: m[3]}, ref);
      } else if ((m = /^i (?:named|called) (?:the |my |our |a )?(\w+) ([\p{L}-]+)$/iu.exec(s))) {
        add({subject: m[1], relation: 'named', value: m[2]}, ref);
      } else if ((m = /^i (?:named|called) (?:the )?(?:two|both) (\w+?)s[, ]+([\p{L}-]+) and ([\p{L}-]+)$/iu.exec(s))) {
        for (const value of m.slice(2)) add({subject: m[1], relation: 'named', value}, ref);
      }
    }
  }
  return {users, facts: facts.filter(f => !f.retracted), goals: goals.slice(-4)};
}

function factual(s, context) {
  const {goals, facts} = context;
  const q = clean(s).replace(/[?.!]+$/, '');
  const no = text => ({primary: 'abstain', line: text, kind: 'missing'});
  const clarify = (line, sources = []) => ({primary: 'clarify', line, kind: 'reference', sources});
  const yes = (claim, line, value = claim.value) => ({primary: 'answer', line, kind: 'fact',
    values: [value], claims: [claim], sources: [claim.source]});
  // Fix 2.9 bug: do not trigger goal resumption on literal spatial phrases like "rail service back to my place"
  const resumeRe = /\b(?:next step|what(?:'s| was| is| comes| did we agree to do) next|what(?:'s| was| is) (?:the )?plan|where (?:did we leave off|were we)|resume)\b|(?:^|\b(?:get|go|head|come|jump|switch|turn|circle|let's go|okay,?|ok,?|now,?)\s+)back to (?:the |our |that |it\b|work|what|check|review|import|files|build|reading)/i;
  if (resumeRe.test(q) || (goals.length > 0 && /\bback to (?:the |our |that |it\b)/i.test(q))) {
    const named = goals.filter(g => lower(q).includes(g.topicId));
    if (!named.length && new Set(goals.map(g => g.topicId)).size > 1 && /\b(that|it)\b/i.test(q))
      return clarify('Which task did you want to pick up?', goals.map(g => g.source));
    const goal = (named.length ? named : goals).at(-1);
    if (!goal) return no('I don’t have a confirmed next step in this chat.');
    return {...yes({subject: goal.topicId, relation: 'next step', ...goal},
                    'Next, ' + goal.value.replace(/^(\S+) /, '$1 the ') + '.'), topicId: goal.topicId};
  }
  let m;
  if ((m = /^who (?:actually |really )?(chose|picked|selected|helped|assisted|completed|finished|owns|trusts) (?:the )?(.+)$/i.exec(q))) {
    const verb = lower(m[1]), object = m[2];
    const rel = ({picked: 'chose', selected: 'chose', assisted: 'helped', finished: 'completed'})[verb] || verb;
    const matches = facts.filter(f => f.relation === rel && same(f.value, object));
    const f = matches.at(-1);
    if (!f) return no((rel === 'completed' ? 'I can’t confirm who completed the work.' :
      rel === 'helped' ? 'I can’t confirm who helped ' + object + '.' : 'I can’t confirm who did that.'));
    if (unique(matches.map(x => x.subject)).length > 1) return clarify('Which occasion do you mean?', matches.map(x => x.source));
    return yes(f, spoken(f.subject) + ' ' + rel + (rel === 'completed' ? ' the ' : ' ') + f.value + '.', f.subject);
  }
  if (/^(?:what (?:is|was) (?:its |the |my )?(?:demo(?:'s)? )?name|what did i (?:name|call) (?:it|the \w+))$/i.test(q) && !/\bmy name\b/i.test(q)) {
    const names = facts.filter(f => f.relation === 'named');
    if (names.length > 1) return clarify('Which ' + names.at(-1).subject + ' do you mean, ' +
        unique(names.map(n => n.value)).slice(-2).join(' or ') + '?', names.map(n => n.source));
    return names.length ? yes(names[0], 'You called it ' + names[0].value + '.') : no('I don’t have a confirmed name for it.');
  }
  let subject = 'user', relation;
  const past = /\b(?:before|previously|formerly|used to|did|old|earlier|last time)\b/i.test(q);
  if ((m = /^where (?:does|do|did) (.+?) (?:currently )?(?:live|reside|use to live)(?: now| before| previously| these days)?$/i.exec(q))) {
    subject = speaker(m[1]); relation = 'lives in';
  } else if ((m = /^what(?:'s| is| was) my (?:own |old |previous )?(preferred city|favou?rite (?:city|book|colo[u]?r|food)|name|nickname|preference)$/i.exec(q))) {
    relation = lower(m[1]).replace('favorite', 'favourite').replace('color', 'colour');
  } else if (/\b(?:what do i prefer|what (?:kind|length|style) of (?:answers|replies)|how do i (?:like|prefer) (?:answers|replies)|my (?:answer|reply) preference|my preferred (?:answer|reply|response) (?:length|style)|how (?:do|should) (?:you|i) (?:respond|reply)|what (?:answer|reply|response) (?:style|length) do i prefer)\b/i.test(q)) {
    relation = 'preference';
  } else return null;
  const found = facts.filter(f => same(f.subject, subject) && f.relation === relation);
  const current = found.filter(f => f.time !== 'past');
  const f = past ? (found.filter(f => f.time === 'past').at(-1) || current.filter(f => f.value !== current.at(-1)?.value).at(-1)) : current.at(-1);
  if (!f) return no(past ? 'I don’t have an earlier value for that.' :
      relation === 'lives in' ? 'I don’t have a confirmed location.' : 'You haven’t confirmed that here.');
  const line = relation === 'lives in' ? spoken(f.subject) + (past ? ' lived in ' : subject === 'user' ? ' live in ' : ' lives in ') :
    relation === 'preference' ? (past ? 'You preferred ' : 'You prefer ') : 'Your ' + relation + (past ? ' was ' : ' is ');
  return yes(f, line + f.value + '.');
}

const socialTemplates = {
  acknowledge: ['statement', 'listen', 'Got it.'],
  empathise: ['venting', 'distress', 'I’m listening.'],
  celebrate: ['news', 'success', 'That’s good to hear!'],
  greet: ['greeting', 'hello', 'Hello!'],
  close: ['ending', 'bye', 'Take care.']
};

function decide(s, ctx, limits, proposed, suggestion, options = {}) {
  const {users} = ctx;
  const recent = users.slice(-4);
  const say = (primary, intent, kind, line, source) => ({primary, intent, kind, line, sources: source ? [source] : []});
  const factualReply = factual(s, ctx);
  if (factualReply) {
    const intent = factualReply.topicId ? 'resume' : 'request';
    if (factualReply.primary === 'clarify' && limits.noQuestions)
      return say('abstain', intent, 'missing', 'There’s more than one possibility, so I can’t tell which one you mean.');
    return {...factualReply, intent};
  }
  if (/^(?:that|it) was wrong[.!]?$/i.test(s))
    return say('correct', 'correction', 'retract', 'I’ll leave that out of this conversation. You can remove a saved fact in Memory.');
  if (correction(s) || (proposed && /(?:[—–]|[,;.!])\s*(?:no|actually|sorry|i mean|correction)\b/i.test(s))) {
    return say('correct', 'correction', 'correct', proposed ? 'Thanks for the correction. I’ve put the new detail up for review.' :
      'Thanks for the correction. I’ll use the updated detail here.');
  }
  if (proposed || /^(?:please )?(remember|note|save)\b/i.test(s))
    return say(proposed ? 'teach' : 'acknowledge', 'teaching', proposed ? 'review' : 'listen',
      proposed ? 'I’ve put that up for review. You can choose whether to save it.' : 'I haven’t proposed a personal memory from that.');
  if (/\b(?:no advice|no more questions|no questions|keep it short|be serious|no jokes|without jokes)\b/i.test(s))
    return say('acknowledge', 'statement', 'request', 'Understood.');
  if (/^(?:why|what|which|how|is|where|when|who|can|do|does|did)\b/i.test(s) || /\?$/.test(s))
    return say('abstain', 'request', 'missing', 'I don’t have enough information to answer that.');
  if (goalOf({text: s, source: limits.current})) return say('acknowledge', 'statement', 'goal', 'Got it. We can pick that up next.');

  // Score tracking & pending conditional/explicit follow-ups always retain priority over personal social lessons
  const score = /\b(?:got|scored|managed|hit|passed|reached)?\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:out of|\/|of)\s*(\d+|ten)\b/i.exec(s);
  if (score) {
    const prior = instruction(recent, /\b(?:stuck at|scored|got|managed|was at|passed|last time|used to get|baseline)\s+\w+/i);
    const first = prior?.text.match(/\b(?:stuck at|scored|got|managed|was at|passed|last time|used to get|baseline)\s+(\w+)/i);
    const old = first ? number(first[1]) : -1, value = number(score[1]), max = number(score[2]);
    const ask = instruction(recent, /\bask\b.*\b(?:test|failed|slipped|broke)\b/i);
    const facts = [{subject: 'user', relation: 'score', value: value + ' out of ' + max, source: limits.current}];
    if (old >= 0) facts.unshift({subject: /\bbuild\b/i.test(prior.text) ? 'build' : 'user', relation: 'score',
                               value: String(old), time: 'past', source: prior.source});
    let choice;
    if (ask && !limits.noQuestions && value < (old >= 0 ? old : max))
      choice = say('clarify', 'news', 'diagnose', 'Which test failed this time?', ask.source);
    else if (old >= 0 && value < old || value < max / 2 && old < 0)
      choice = say('acknowledge', 'news', 'score', 'You got ' + value + ' out of ' + max + '.');
    else choice = say('celebrate', 'news', 'score', 'You got ' + value + ' out of ' + max + '!');
    return {...choice, old, value, max, claims: facts, sources: [...choice.sources, ...facts.map(f => f.source)]};
  }

  // Explicit pending conversational follow-up instructions also retain priority
  const thanksMatch = /^(?:thanks|thank you|cheers|ta\b|much appreciated|legend\b)/i.test(s);
  if (thanksMatch) {
    const next = instruction(recent, /\b(?:ask|check)\b.*\b(?:book|novel|read)\b/i);
    if (next && !limits.noQuestions && !instruction(recent, /\b(?:all for (?:today|tonight)|no more|goodbye)\b/i))
      return say('clarify', 'ending', 'nextbook', 'Which book would you like to try next?', next.source);
  }
  const success = /\b(?:it works?|worked|nailed it|i won|i did it|made it|succeeded|good news|passed|fixed it|we did it|finally (?:finished|opened|did|got)|it opened|it ran|landed|got the job)\b/i.test(s);
  if (success) {
    const optionsInst = instruction(recent, /\bask\b.*\b(?:whether|which|mean)\b.*\bor\b/i);
    if (optionsInst && !limits.noQuestions) {
      const split = optionsInst.text.match(/(?:mean|whether|which) (?:i mean )?([\w ]{1,36}) or ([\w ]{1,36})/i);
      const choices = split && split[1].replace(/^i mean /i, '') + ' or ' + split[2];
      return say('clarify', 'news', 'alternatives', choices ? 'Do you mean ' + choices + '?' : 'Which part worked?', optionsInst.source);
    }
  }
  const bad = /\b(vanished|gone|lost|missing|disappeared|crashed|broken|failed|broke|error|struggling|exhausted|rough|angry|tired|sad|upset|anxious|stressed|overwhelmed|hate|frustrat\w*|awful|terrible|vent)\b/i.test(s);
  if (limits.advice && (bad || /(?:how|should|suggest|advice|what can i|what do i|help me|recommend|tip|try)\b/i.test(s))) {
    const file = /\b(checkpoint|file|save|recover\w*)\b/i.test(s);
    return say('advise', 'advice', file ? 'recover' : 'suggest',
      file ? 'Check the backup folder for the most recent checkpoint.' :
      'Try isolating the smallest part of the task you can test on its own.', limits.adviceSource);
  }

  // 2.10 KEY CHANGE (ablatable via options.preferPersonal !== false):
  // An approved personal social lesson takes priority over generic heuristic social defaults
  // (hello/bye/success/bad), while still obeying serious/noQuestions/advice/factual/reminder guards.
  const canUsePersonal = (suggestion?.score >= 0.65 || (suggestion?.sourceId && suggestion?.primary)) &&
    !limits.serious && !limits.noQuestions && Object.hasOwn(socialTemplates, suggestion.primary);
  if (options.preferPersonal !== false && canUsePersonal) {
    return {...say(suggestion.primary, ...socialTemplates[suggestion.primary]), learned: true};
  }

  if (/^(?:bye|goodbye|good night|goodnight|see ya|see you|cheers for now|that(?:'s| is) (?:all|it)|stop\b|i'm done|nothing else|catch you)/i.test(s))
    return say('close', 'ending', 'bye', 'Take care.');
  if (thanksMatch) return say('close', 'ending', 'thanks', 'You’re welcome.');
  if (success) {
    const file = instruction(recent, /\bopen(?:ing)? (?:the |a |this )?file\b/i);
    return say('celebrate', 'news', file ? 'opened' : 'success', file ? 'You got the file open!' : 'You did it!', file?.source);
  }
  if (bad || (limits.vent && !(success || score)))
    return say('empathise', 'venting', 'distress', /\b(checkpoint|file)\b/i.test(s) ?
      'Losing work like that is frustrating. I’m sorry.' : 'That sounds hard. I’m listening.');
  if (/^(?:hello|hey|hi|g'day|howdy|morning|good (?:morning|evening|afternoon))\b/i.test(s))
    return say('greet', 'greeting', 'hello', 'Hello!');
  if (/\b(?:joke|funny|kidding|haha|lol)\b/i.test(s) && !limits.serious)
    return say('joke', 'joking', 'joke', 'My backup plan has a backup plan.');
  if (canUsePersonal) {
    return {...say(suggestion.primary, ...socialTemplates[suggestion.primary]), learned: true};
  }
  return say('acknowledge', 'statement', 'listen', 'Got it.');
}

function constraints(ctx, s, current) {
  const all = [...ctx.users.slice(-4), {text: s, source: current}];
  const advice = instruction(all, /\b(?:one (?:recovery )?(?:suggestion|check|tip)|give me (?:some )?advice|any advice|how (?:do|can|should) i|what (?:should|can) i|recommend|help me|what (?:to try|do i do)|any (?:ideas|tips)|could you suggest)\b/i);
  const vent = instruction(all, /\b(?:vent|just listen|hear me out|just (?:acknowledge|listen))\b/i);
  const deny = instruction(all, /\b(?:no (?:more )?(?:questions (?:or|and) )?(?:advice|suggestions|tips|solut\w*|troubleshooting)|(?:don't|do not) (?:advise|suggest|give me|try to fix)|without (?:any )?advice)\b/i);
  const serious = !!instruction(all, /\b(?:serious\w*|no (?:jokes|humou?r|sarcasm|banter)|don't joke|stop joking|avoid jokes|keep it straight)\b/i);
  const noQuestions = !!instruction(all, /\b(?:no (?:more )?(?:follow[- ]?ups?|questions)|without (?:any )?questions|don't ask|no advice or questions|just listen|just want to vent)\b/i);
  const noEmoji = !!instruction(all, /\b(?:no|without|avoid|skip|don't use) emojis?\b/i);
  const pref = ctx.facts.findLast(f => f.subject === 'user' && f.relation === 'preference' && f.time !== 'past');
  const length = instruction(all, /\b(?:brief|short|concise|one (?:line|sentence)|in detail|detailed|longer)\b/i)?.text || pref?.value || '';
  return {
    noQuestions, serious, noEmoji, vent: !!vent,
    advice: !!advice && !deny && (!vent || advice.source.position > vent.source.position),
    adviceSource: advice?.source, current,
    length: /brief|short|concise|one (?:line|sentence)/i.test(length) ? 'short' : /detail|longer/i.test(length) ? 'detailed' : 'default'
  };
}

const bank = Object.freeze({
  hello: 'Hi there!', bye: 'Take care until next time.', thanks: 'Any time.',
  distress: 'That sounds frustrating. I’m here to listen.',
  recover: 'Look in the backup folder for the latest checkpoint.',
  success: 'You got it working!', opened: 'The file opened!',
  nextbook: 'Which book shall we try next?', diagnose: 'Which test slipped?',
  goal: 'Understood. We can return to that next.'
});

function render(d, profile, limits, writer) {
  const t = profile.traits;
  const formal = t.formality >= 0.7;
  const gentle = limits.serious || d.primary === 'empathise' || limits.vent;
  const warm = !formal && !gentle && t.warmth > 0.7;
  const playful = warm && t.playfulness > 0.6 && t.humour > 0.5;
  const short = limits.length === 'short' || (limits.length === 'default' && t.verbosity < 0.38);
  const retrieved = writer === 'retrieval' && Object.hasOwn(bank, d.kind);
  let line = retrieved ? bank[d.kind] : d.line;
  if (d.primary === 'celebrate') {
    if (d.kind === 'score') {
      const higher = d.old >= 0 && d.old < d.value;
      line = formal || gentle ? 'You scored ' + d.value + ' out of ' + d.max + '.' :
        higher ? 'From ' + d.old + ' to ' + d.value + ' out of ' + d.max + '!' :
        d.value + ' out of ' + d.max + '!';
    } else if (formal || gentle) {
      line = d.kind === 'opened' ? 'The file opened successfully.' : 'Good to hear it worked.';
    }
    if (!short && warm) line += playful ? ' Time for a victory lap.' : ' I’m glad for you.';
    if (playful && !limits.noEmoji && t.emoji_frequency >= 0.3) line += ' 🎉';
  } else if (d.primary === 'empathise' && (short || t.empathy < 0.65)) {
    line = 'That sounds frustrating.';
  } else if (d.kind === 'hello' && warm) {
    line = playful ? 'Hey there!' : 'Hi, good to hear from you.';
  } else if (d.kind === 'thanks' && warm) {
    line = playful ? 'Any time. Take care!' : 'You’re welcome. Take care.';
  }
  if (questionCount(line) > (d.primary === 'clarify' && !limits.noQuestions ? 1 : 0))
    throw new Error('Question budget exceeded.');
  if (d.primary === 'advise' && !limits.advice) throw new Error('Advice was not requested.');
  if (d.primary === 'answer') {
    const slot = d.values[0];
    const visible = d.claims[0].relation === 'next step' ? slot.replace(/^(\S+) /, '$1 the ') :
      slot === 'user' && d.claims[0].subject === 'user' ? 'You' : slot;
    if (!line.includes(visible) || !d.claims.every(f => f.source && [f.value, f.subject].includes(slot)))
      throw new Error('Unsupported answer slot.');
  }
  return {text: line, writer: retrieved ? 'retrieval' : 'template'};
}

function reply({history = [], message, profile = profiles.presets[0], memories = [], policy = 'rules',
                writer = 'template', suggestion = null, turnId = null, preferPersonal = true}) {
  if (typeof message !== 'string' || !message.trim()) throw new Error('A message is required.');
  profile = profiles.validate(profile);
  const ctx = transcript(policy === 'last' ? [] : history, policy === 'last' ? [] : memories);
  const s = clean(message), current = {turnId, position: history.length + 1, start: 0, end: message.length};
  const limits = constraints(ctx, s, current);
  const proposalValue = proposal(s);
  const d = decide(s, ctx, limits, proposalValue, policy === 'rules' ? null : suggestion, {preferPersonal});
  const memoryProposals = proposalValue && ['teach', 'correct'].includes(d.primary) ? [proposalValue] : [];
  const {text, writer: usedWriter} = render(d, profile, limits, writer);
  const claims = (d.claims || []).map(f => ({subject: f.subject, relation: f.relation, value: f.value, polarity: true,
    time: f.time || 'current', attribution: f.source.memoryId ? 'reviewed' : 'user', source: f.source}));
  const support = Array.from(new Set([...(d.sources || []), current]));
  const evidence = d.primary === 'answer' ? unique(claims.map(f => f.source.position).filter(n => n > 0 && n <= history.length)) : [];
  const next = goalOf({text: s, source: current});
  const goals = [...ctx.goals, ...(next ? [next] : [])].slice(-4);
  const topicId = d.topicId || next?.topicId || topic(s);
  const plan = {
    intent: d.intent, primary: d.primary, secondary: d.primary === 'advise' ? ['acknowledge'] : [],
    topicId, openGoal: d.primary === 'clarify' ? text : goals.at(-1)?.value || null,
    goals, referents: claims.map(c => ({name: c.subject, turnId: c.source.turnId})),
    claims, evidence: support, memoryProposals,
    surface: {kind: d.kind, clause: d.kind === 'score' && d.old >= 0 && d.value > d.old ?
        'From ' + d.old + ' to ' + d.value + ' out of ' + d.max + '!' : d.line,
      roles: policy === 'last' ? [] : history.slice(-2).map(t => t.role)},
    constraints: {questionBudget: d.primary === 'clarify' ? 1 : 0, adviceAllowed: limits.advice,
                 length: limits.length, serious: limits.serious, noEmoji: limits.noEmoji},
    style: {id: profile.id, revision: profile.revision, vector: profiles.vector(profile)},
    policy, selectedBy: d.learned ? 'suggestion' : 'rules', writer: usedWriter
  };
  return {primary: d.primary, text, questionCount: questionCount(text), values: d.values || [], evidence, memoryProposals, plan};
}

root.ChatController210 = Object.freeze({reply});
if (typeof module !== 'undefined') module.exports = root.ChatController210;
})(globalThis);
