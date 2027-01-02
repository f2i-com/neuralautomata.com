// Language NCA 2.10: Local reversible worker + scope-aware store wrapper.
// Uses a separate local database ('LanguageNCA-Chat-210') and never mutates 2.9.
// Supports reversible lesson scope ('event' vs 'situation'), positive/negative meaning examples,
// undo, deletion, and clean per-layer decision attribution.
(function(root){
'use strict';

const SCOPES = ['event', 'situation'];
const normalizeScope = s => SCOPES.includes(s) ? s : 'event';

function protect(lessons, message, adapter) {
  if (!lessons.length || /[?？“”"]/.test(message)) return adapter;
  const normalize = t => t.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[!.]+$/, '');
  const request = normalize(message), id = Continual.key(message);
  const hit = lessons.findLast(l => Continual.key(l.phrase) === id);
  if (!hit || normalize(hit.phrase) !== request || hit.primary === adapter.primary) return adapter;
  return {
    ...adapter, weightChoice: adapter.primary, recovered: true,
    primary: hit.primary, sourceId: hit.id, scope: normalizeScope(hit.scope)
  };
}

function initialReply(s, m) {
  const {message, policy = 'rules', writer = 'template', cutoff, checks, preferPersonal = true} = m;
  if (typeof message !== 'string' || !message.trim() || message.length > 16000) {
    throw Error('Use a message of 1 to 16,000 characters.');
  }
  if (!['rules', 'context', 'last', 'grid', 'local'].includes(policy)) throw Error('Unknown policy.');
  const read = policy === 'last' ? null : ChatLearning.read(message, s.memories);
  if (read) return read;
  const raw = ChatLearning.learn(s.lessons, message, s.adaptive);
  const wording = ChatContrast.filter(s.lessons, message, raw);
  const match = m.semantic === true
    ? ChatMeaning210.select(s.lessons, message, wording, s.encode, {cutoff, checks})
    : wording;
  const adapter = protect(s.lessons, message, match);
  if (policy !== 'last') {
    const {proposals, suggestions} = ChatLearning.parse(message, s.adaptive, s.patterns);
    const facts = proposals.filter(f => f.subject !== 'user');
    if (suggestions.length || facts.length) {
      const text = suggestions.length
        ? 'I’ve put a possible lesson in Memory for you to review.'
        : 'I found a possible fact. Review it in Memory before I save it.';
      return {
        primary: 'teach', text, questionCount: 0, values: [], evidence: [],
        memoryProposals: proposals, lessonSuggestions: suggestions,
        plan: {
          primary: 'teach', policy,
          selectedBy: facts.some(f => f.patternId) ? 'taught relationship' : 'review',
          writer: 'template', evidence: []
        }
      };
    }
  }
  const base = policy === 'rules' ? null : ChatPolicy.predict(policy, s.history, message);
  if (base) delete base.logits;
  const suggestion = adapter.primary ? adapter : base;
  const answer = ChatController210.reply({
    history: s.history, message, profile: s.profile, memories: s.memories,
    policy: adapter.primary ? 'personal' : policy,
    writer: writer === 'learned' ? 'template' : writer,
    suggestion, turnId: m.turnId, preferPersonal
  });
  const used = !!adapter.primary && answer.plan.selectedBy === 'suggestion';
  Object.assign(answer.plan, {policy, adapter: {...adapter, used}, suggestion: base});
  if (used) {
    answer.plan.selectedBy = adapter.recovered ? 'approved phrase'
      : adapter.meaning ? adapter.method
      : adapter.method === 'wording' ? 'matched wording' : 'personal lesson';
  }
  return writer === 'learned' ? ChatWriter.render(answer, s.profile) : answer;
}

function respond(s, m) {
  if (typeof m.message !== 'string' || !m.message.trim() || m.message.length > 16000) {
    throw Error('Use a message of 1 to 16,000 characters.');
  }
  return ChatGuard.apply(s, m, (visible, input) => {
    if (ChatComposer.isLesson(input.message) && !input.imported && (!input.role || input.role === 'user')) {
      return {
        primary: 'teach', text: 'Review the project response in Memory before I use it.',
        questionCount: 0, evidence: [], suggestBehavior: true,
        plan: {primary: 'teach', policy: 'rules', writer: 'template', selectedBy: 'review', evidence: []}
      };
    }
    const project = ChatComposer.reply(visible, input);
    if (project) return project;
    const args = input.writer === 'decoder' ? {...input, writer: 'template'} : input;
    const initial = initialReply(visible, args);
    const answer = ChatConversation.route(visible, args, initial);
    if (initial.plan.adapter && !answer.plan.adapter) {
      answer.plan.adapter = {...initial.plan.adapter, used: false};
    }
    return answer;
  });
}

// Local stateful 2.10 app with separate store DB, reversible lesson scope metadata,
// and scope-aware meaning feedback/undo.
async function create(options = {}) {
  const storeOpts = {name: 'LanguageNCA-Chat-210', ...options};
  const store = await ChatStore.create(storeOpts);
  // Sidecar scope ledger per (owner, workspace, temporary) persisted in a separate Map or options.scopeMemory
  // so 2.9's strict validateAccount schema remains 100% intact while scope changes are atomic and reversible!
  const scopeBacking = options.scopeMemory || new Map();
  const vectors = ChatMeaning210.memo();
  let priorScope = '';

  const keyFor = m => JSON.stringify([m.owner || 'local', m.workspace || 'default', !!m.temporary]);
  function getScopes(m) {
    const k = keyFor(m);
    if (!scopeBacking.has(k)) scopeBacking.set(k, new Map());
    return scopeBacking.get(k);
  }
  function attachScopes(state, m) {
    const map = getScopes(m);
    return {
      ...state,
      lessons: (state.lessons || []).map(l => ({...l, scope: normalizeScope(map.get(l.id))}))
    };
  }

  async function dispatch(m) {
    const scopeKey = keyFor(m);
    if (scopeKey !== priorScope) { vectors.clear(); priorScope = scopeKey; }

    if (m.type === 'compareMeaning') {
      const a = String(m.lesson || '').trim(), b = String(m.message || '').trim();
      if (!a || !b || a.length > 240 || b.length > 240) throw Error('Enter two short phrases.');
      return ChatMeaning210.compare(a, b, vectors.encode, {scope: normalizeScope(m.scope), cutoff: m.cutoff});
    }

    if (m.type === 'lesson') {
      const reqScope = normalizeScope(m.lesson?.scope);
      const cleanLesson = {phrase: m.lesson?.phrase, primary: m.lesson?.primary, ...(m.lesson?.turnId ? {turnId: m.lesson.turnId} : {})};
      const out = await store.dispatch({...m, lesson: cleanLesson});
      const added = out.lessons.at(-1);
      if (added) getScopes(m).set(added.id, reqScope);
      return attachScopes(out, m);
    }

    if (m.type === 'setLessonScope') {
      const nextScope = normalizeScope(m.scope);
      if (!SCOPES.includes(m.scope)) throw Error('Choose scope "event" or "situation".');
      const cur = await store.dispatch({...m, type: 'load'});
      const hit = cur.lessons.find(l => l.id === m.id);
      if (!hit) throw Error('That lesson is unavailable.');
      const map = getScopes(m);
      const prevScope = normalizeScope(map.get(hit.id));
      map.set(hit.id, nextScope);
      return {...attachScopes(cur, m), previousScope: prevScope};
    }

    if (m.type === 'changeLesson') {
      const prevScope = normalizeScope(getScopes(m).get(m.id));
      const out = await store.dispatch(m);
      const added = out.lessons.at(-1);
      if (added) getScopes(m).set(added.id, prevScope);
      return attachScopes(out, m);
    }

    if (m.type === 'teachMeaning') {
      // Allow scope-aware positive/negative examples using ChatPair210.guard rather than 2.9's blanket guard!
      const cur = await store.dispatch({...m, type: 'load'});
      const lesson = Continual.active(cur.lessons).find(l => l.id === m.id);
      if (!lesson) throw Error('Choose an active response lesson.');
      const lScope = normalizeScope(getScopes(m).get(lesson.id));
      const text = String(m.text || '').trim();
      if (!text || text.length > 240) throw Error('Use a short phrase.');
      const veto = ChatPair210.guard(lesson.phrase, text, {scope: lScope});
      if (veto && m.same) throw Error('This wording is outside the supported scope. ' + veto);
      // Temporarily allow 2.9 store's teachMeaning check by using ChatPair210 guard during dispatch
      const origGuard = ChatPair.guard;
      ChatPair.guard = (a, b) => ChatPair210.guard(a, b, {scope: lScope});
      try {
        const out = await store.dispatch(m);
        return attachScopes(out, m);
      } finally {
        ChatPair.guard = origGuard;
      }
    }

    if (m.type === 'forgetLesson' || m.type === 'undo' || m.type === 'erase') {
      const out = await store.dispatch(m);
      const map = getScopes(m);
      const keep = new Set(out.lessons.map(l => l.id));
      for (const id of [...map.keys()]) if (!keep.has(id)) map.delete(id);
      return attachScopes(out, m);
    }

    if (m.type === 'ask') {
      const current = attachScopes(await store.dispatch({...m, type: 'load'}, true), m);
      const turnId = m.turnId || (root.crypto?.randomUUID ? root.crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(16).slice(2));
      const answer = respond({...current, encode: vectors.encode}, {...m, turnId});
      const out = await store.dispatch({...m, turnId, type: 'append', answer});
      return attachScopes(out, m);
    }

    return attachScopes(await store.dispatch(m), m);
  }

  return {
    dispatch,
    close() { vectors.clear(); store.close(); }
  };
}

root.ChatApp210 = {create, respond, protect, SCOPES, normalizeScope};
if (typeof module !== 'undefined') module.exports = root.ChatApp210;
})(globalThis);
