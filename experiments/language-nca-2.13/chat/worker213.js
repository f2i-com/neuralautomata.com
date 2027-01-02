// Language NCA 2.13: Local reversible worker + Index213 continual-memory store wrapper.
// Uses a separate local database ('LanguageNCA-Chat-213') and never mutates 2.9 or 2.10.
// Supports instant O(1) index add/edit/undo/forgetLesson, reversible restart rebuild,
// paired positive + negative reviewed examples (up to 6 positive + 6 negative per lesson),
// and explicit strategy selection ('raw_ridge' | 'exact_recovery' | 'recent_12' | 'full_scan' | 'shortlist_213').
(function(root) {
'use strict';

const SCOPES = ['event', 'situation'];
const MAX_POS_EXAMPLES = 6;
const MAX_NEG_EXAMPLES = 6;
const normalizeScope = s => SCOPES.includes(s) ? s : 'event';
const uid = () => root.crypto?.randomUUID
  ? root.crypto.randomUUID()
  : Array.from(root.crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');

function protect(lessons, message, adapter, index = null) {
  if (!lessons.length || /[?？“”"]/.test(message)) return adapter;
  const normalize = t => t.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[!.]+$/, '');
  const request = normalize(message), id = Continual.key(message);
  let hit = null;
  if (index) {
    const lid = index.exactMap.get(id);
    if (lid) hit = index.getLesson(lid);
  }
  if (!hit) hit = lessons.findLast(l => Continual.key(l.phrase) === id);
  if (!hit || normalize(hit.phrase) !== request) return adapter;
  // Preserve exact source attribution even when raw weights happened to guess the right label!
  if (hit.primary === adapter.primary && adapter.sourceId === hit.id) return adapter;
  const rescued = hit.primary !== adapter.primary;
  return {
    ...adapter,
    weightChoice: adapter.primary,
    recovered: rescued || !adapter.sourceId,
    primary: hit.primary,
    sourceId: hit.id,
    scope: normalizeScope(hit.scope)
  };
}

function initialReply(s, m) {
  const {
    message, policy = 'rules', writer = 'template',
    strategy = (m.semantic === true ? 'shortlist_213' : 'exact_recovery'),
    cutoff, checks, k, lexSlots, preferPersonal = true,
    globalNegatives, minCosine, cosineAnchored
  } = m;
  if (typeof message !== 'string' || !message.trim() || message.length > 16000) {
    throw Error('Use a message of 1 to 16,000 characters.');
  }
  if (!['rules', 'context', 'last', 'grid', 'local'].includes(policy)) throw Error('Unknown policy.');
  const read = policy === 'last' ? null : ChatLearning.read(message, s.memories);
  if (read) return read;

  // Fast pre-encoded ridge samples if provided by benchmark harness, else standard ChatLearning.learn
  let raw;
  if (s.ridgeSamples && s.adaptive?.social) {
    const x = Continual.encode(message);
    const res = Continual.gated(s.adaptive.social, x, message, s.ridgeSamples);
    raw = {...res, norm: s.adaptive.stats.norm, active: s.ridgeSamples.length, updates: s.adaptive.stats.updates};
  } else {
    raw = ChatLearning.learn(s.lessons, message, s.adaptive);
  }

  let adapter;
  if (strategy === 'raw_ridge') {
    // Raw online ridge readout ONLY (no wording contrast filter, no semantic matcher, no exact-text protect!)
    adapter = {...raw, method: raw.primary ? 'weights' : 'none', strategy};
  } else if (strategy === 'exact_recovery') {
    // Online ridge + ChatContrast + exact-text protect safeguard
    const wording = ChatContrast.filter(s.lessons, message, raw);
    adapter = {...protect(s.lessons, message, wording, s.index), strategy};
  } else {
    // Semantic strategies: 'recent_12', 'full_scan', 'shortlist_213'
    const wording = ChatContrast.filter(s.lessons, message, raw);
    const match = ChatMeaning213.select(s.lessons, message, wording, s.encode, {
      strategy, cutoff, checks, k, lexSlots,
      index: s.index || null,
      activeLessons: s.activeLessons || null,
      globalNegatives,
      minCosine,
      cosineAnchored
    });
    adapter = {...protect(s.lessons, message, match, s.index), strategy};
  }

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

// Local stateful 2.13 app with separate store DB, reversible sidecar (scope + up to 6 pos / 6 neg
// examples per lesson), and live O(1)-updated Index213 rebuilt cleanly on restart.
async function create(options = {}) {
  const storeOpts = {name: 'LanguageNCA-Chat-213', ...options};
  const store = await ChatStore.create(storeOpts);
  const sidecarBacking = options.sidecar || new Map();
  const vectors = ChatMeaning213.memo(options.memoSize || 80);
  const encodeFn = options.encode || vectors.encode;
  const indices = new Map(); // scopeKey -> Index213
  let priorScope = '';

  const keyFor = m => JSON.stringify([m.owner || 'local', m.workspace || 'default', !!m.temporary]);

  function getSidecar(m) {
    const k = keyFor(m);
    if (!sidecarBacking.has(k)) {
      sidecarBacking.set(k, {scopes: new Map(), meanings: new Map()});
    }
    return sidecarBacking.get(k);
  }

  function hydrateLessons(lessons, m) {
    const sc = getSidecar(m);
    return (lessons || []).map(l => ({
      ...l,
      scope: normalizeScope(sc.scopes.get(l.id)),
      meanings: (sc.meanings.get(l.id) || l.meanings || []).map(ex => ({...ex}))
    }));
  }

  function attachState(state, m) {
    return {...state, lessons: hydrateLessons(state.lessons, m)};
  }

  function getOrBuildIndex(state, m) {
    const k = keyFor(m);
    let idx = indices.get(k);
    if (!idx) {
      idx = new Index213({k: options.k || Index213.DEFAULT_K});
      idx.rebuild(state.lessons, encodeFn);
      indices.set(k, idx);
    }
    return idx;
  }

  function pruneSidecar(lessons, m) {
    const sc = getSidecar(m);
    const keep = new Set(lessons.map(l => l.id));
    for (const id of [...sc.scopes.keys()]) if (!keep.has(id)) sc.scopes.delete(id);
    for (const id of [...sc.meanings.keys()]) if (!keep.has(id)) sc.meanings.delete(id);
  }

  async function dispatch(m) {
    const scopeKey = keyFor(m);
    if (scopeKey !== priorScope) { vectors.clear(); priorScope = scopeKey; }

    if (m.type === 'indexStats') {
      const cur = attachState(await store.dispatch({...m, type: 'load'}), m);
      const idx = getOrBuildIndex(cur, m);
      return idx.stats();
    }

    if (m.type === 'indexAudit') {
      const cur = attachState(await store.dispatch({...m, type: 'load'}), m);
      const idx = getOrBuildIndex(cur, m);
      return idx.canonicalAudit();
    }

    if (m.type === 'compareMeaning') {
      const a = String(m.lesson || '').trim(), b = String(m.message || '').trim();
      if (!a || !b || a.length > 240 || b.length > 240) throw Error('Enter two short phrases.');
      return ChatMeaning213.compare(a, b, encodeFn, {scope: normalizeScope(m.scope), cutoff: m.cutoff});
    }

    if (m.type === 'lesson') {
      const reqScope = normalizeScope(m.lesson?.scope);
      const cleanLesson = {
        phrase: m.lesson?.phrase,
        primary: m.lesson?.primary,
        ...(m.lesson?.turnId ? {turnId: m.lesson.turnId} : {})
      };
      const out = await store.dispatch({...m, lesson: cleanLesson});
      const added = out.lessons.at(-1);
      if (added) {
        const sc = getSidecar(m);
        sc.scopes.set(added.id, reqScope);
        sc.meanings.set(added.id, []);
      }
      const hydrated = attachState(out, m);
      const idx = indices.get(scopeKey);
      if (idx && added) {
        const hAdded = hydrated.lessons.find(l => l.id === added.id);
        if (hAdded) idx.upsertLesson(hAdded, encodeFn);
      }
      return hydrated;
    }

    if (m.type === 'setLessonScope') {
      if (!SCOPES.includes(m.scope)) throw Error('Choose scope "event" or "situation".');
      const cur = await store.dispatch({...m, type: 'load'});
      const hit = cur.lessons.find(l => l.id === m.id);
      if (!hit) throw Error('That lesson is unavailable.');
      const sc = getSidecar(m);
      const prevScope = normalizeScope(sc.scopes.get(hit.id));
      sc.scopes.set(hit.id, m.scope);
      const hydrated = attachState(cur, m);
      const idx = indices.get(scopeKey);
      if (idx && idx.has(hit.id)) {
        idx.upsertLesson(hydrated.lessons.find(l => l.id === hit.id), encodeFn);
      }
      return {...hydrated, previousScope: prevScope};
    }

    if (m.type === 'changeLesson') {
      const sc = getSidecar(m);
      const prevScope = normalizeScope(sc.scopes.get(m.id));
      const prevMeanings = (sc.meanings.get(m.id) || []).map(ex => ({...ex}));
      const out = await store.dispatch(m);
      const added = out.lessons.at(-1);
      if (added) {
        sc.scopes.set(added.id, prevScope);
        sc.meanings.set(added.id, prevMeanings);
      }
      const hydrated = attachState(out, m);
      const idx = indices.get(scopeKey);
      if (idx && added) {
        // Supersede previous ID with same phrase in O(1)
        const hAdded = hydrated.lessons.find(l => l.id === added.id);
        if (hAdded) idx.upsertLesson(hAdded, encodeFn);
      }
      return hydrated;
    }

    if (m.type === 'teachMeaning' || m.type === 'removeMeaning') {
      const cur = attachState(await store.dispatch({...m, type: 'load'}), m);
      const active = Continual.active(cur.lessons);
      const lesson = active.find(l => l.id === m.id);
      if (!lesson) throw Error('Choose an active response lesson.');
      const sc = getSidecar(m);
      const list = (sc.meanings.get(lesson.id) || []).map(ex => ({...ex}));

      if (m.type === 'removeMeaning') {
        if (!list.some(x => x.id === m.exampleId)) throw Error('This comparison is no longer available.');
        sc.meanings.set(lesson.id, list.filter(x => x.id !== m.exampleId));
      } else {
        const text = String(m.text || '').trim();
        if (!text || text.length > 240 || !Continual.key(text) || typeof m.same !== 'boolean' ||
            Continual.key(lesson.phrase) === Continual.key(text)) {
          throw Error('Choose different wording for the same lesson.');
        }
        if (active.some(l => Continual.key(l.phrase) === Continual.key(text))) {
          throw Error('This wording is already its own active lesson.');
        }
        const lScope = normalizeScope(sc.scopes.get(lesson.id));
        const veto = ChatPair210.guard(lesson.phrase, text, {scope: lScope});
        if (veto && m.same) throw Error('This wording is outside the supported scope. ' + veto);
        if (!ChatContext.tokenize(text) || !ChatContext.tokenize(lesson.phrase)) {
          throw Error('Shorten the phrase.');
        }
        const others = list.filter(x => ChatPair210.simple(x.text) !== ChatPair210.simple(text));
        const sameCount = others.filter(x => x.same === m.same).length;
        const cap = m.same ? MAX_POS_EXAMPLES : MAX_NEG_EXAMPLES;
        if (sameCount >= cap) {
          throw Error(`Remove a ${m.same ? 'positive' : 'negative'} example before adding another (max ${cap}).`);
        }
        sc.meanings.set(lesson.id, [...others, {id: uid(), text, same: m.same}]);
      }

      const hydrated = attachState(cur, m);
      const idx = indices.get(scopeKey);
      if (idx) {
        const updated = hydrated.lessons.find(l => l.id === lesson.id);
        if (updated) idx.upsertLesson(updated, encodeFn);
      }
      return hydrated;
    }

    if (m.type === 'forgetLesson' || m.type === 'undo' || m.type === 'erase' || m.type === 'delete') {
      const before = await store.dispatch({...m, type: 'load'});
      const out = await store.dispatch(m);
      pruneSidecar(out.lessons, m);
      const hydrated = attachState(out, m);
      const idx = indices.get(scopeKey);
      if (idx) {
        if (m.type === 'erase') {
          idx.clear();
        } else {
          // Scrub every removed lesson ID immediately, then restore any re-activated prior version (e.g. after undo!)
          const beforeActive = Continual.active(before.lessons);
          const afterActive = Continual.active(hydrated.lessons);
          const afterIds = new Set(afterActive.map(l => l.id));
          for (const old of beforeActive) {
            if (!afterIds.has(old.id)) idx.removeLesson(old.id);
          }
          for (const curL of afterActive) {
            if (!idx.has(curL.id)) idx.upsertLesson(curL, encodeFn);
          }
        }
      }
      return hydrated;
    }

    if (m.type === 'acceptLesson') {
      const out = await store.dispatch(m);
      const added = out.lessons.at(-1);
      if (added) {
        const sc = getSidecar(m);
        sc.scopes.set(added.id, 'event');
        sc.meanings.set(added.id, []);
      }
      const hydrated = attachState(out, m);
      const idx = indices.get(scopeKey);
      if (idx && added) {
        const hAdded = hydrated.lessons.find(l => l.id === added.id);
        if (hAdded) idx.upsertLesson(hAdded, encodeFn);
      }
      return hydrated;
    }

    if (m.type === 'ask') {
      const current = attachState(await store.dispatch({...m, type: 'load'}, true), m);
      const idx = getOrBuildIndex(current, m);
      const turnId = m.turnId || uid();
      const answer = respond({...current, encode: encodeFn, index: idx}, {...m, turnId});
      const out = await store.dispatch({...m, turnId, type: 'append', answer});
      return attachState(out, m);
    }

    return attachState(await store.dispatch(m), m);
  }

  return {
    dispatch,
    getIndex(m = {}) { return indices.get(keyFor(m)) || null; },
    close() {
      vectors.clear();
      for (const idx of indices.values()) idx.clear();
      indices.clear();
      store.close();
    }
  };
}

root.ChatApp213 = {create, respond, protect, initialReply, SCOPES, normalizeScope, MAX_POS_EXAMPLES, MAX_NEG_EXAMPLES};
if (typeof module !== 'undefined') module.exports = root.ChatApp213;
})(globalThis);
