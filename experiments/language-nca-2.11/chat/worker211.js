// Language NCA 2.11: Local reversible worker + scope-aware store wrapper.
// Uses a separate local IndexedDB database ('LanguageNCA-Chat-211') and never mutates 2.9 or 2.10.
// Supports reversible lesson scope ('event' vs 'situation') persisted in IndexedDB / scopeMemory,
// 2.11 Contradiction-Aware Verifier, scope-bleed protection, positive/negative meaning examples,
// book discussions, undo, deletion, and clean per-layer decision attribution.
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
  const {
    message, policy = 'rules', writer = 'template',
    cutoff, checks, verifier = 'v211', scopeBleedGuard = true, preferPersonal = true
  } = m;
  if (typeof message !== 'string' || !message.trim() || message.length > 16000) {
    throw Error('Use a message of 1 to 16,000 characters.');
  }
  if (!['rules', 'context', 'last', 'grid', 'local'].includes(policy)) throw Error('Unknown policy.');
  const read = policy === 'last' ? null : ChatLearning.read(message, s.memories);
  if (read) return read;
  const raw = ChatLearning.learn(s.lessons, message, s.adaptive);
  const wording = ChatContrast.filter(s.lessons, message, raw);
  const match = m.semantic === true
    ? ChatMeaning211.select(s.lessons, message, wording, s.encode, {cutoff, checks, verifier, scopeBleedGuard})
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
  const answer = ChatController211.reply({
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

// Persistent IndexedDB scope sidecar stored inside the SAME 'LanguageNCA-Chat-211' database
// under a dedicated '__scopes211__:' key so 2.9's ChatStore schema remains untouched while
// scope toggles survive browser reloads!
async function openScopePersistence(dbName, options) {
  const mem = options.scopeMemory || new Map();
  let db = null;
  try {
    const factory = 'indexedDB' in options ? options.indexedDB : root.indexedDB;
    if (factory && !options.temporary && !options.memory) {
      db = await new Promise((resolve, reject) => {
        const req = factory.open(dbName, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('accounts')) {
            req.result.createObjectStore('accounts');
          }
        };
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve(req.result);
      });
      db.onversionchange = () => db.close();
    }
  } catch {
    db?.close();
    db = null;
  }
  const keyFor = m => JSON.stringify([m.owner || 'local', m.workspace || 'default', !!m.temporary]);
  const idbKey = k => '__scopes211__:' + k;

  async function readMap(m) {
    const k = keyFor(m);
    if (mem.has(k)) return mem.get(k);
    const map = new Map();
    if (db && !m.temporary) {
      try {
        const saved = await new Promise((resolve, reject) => {
          const tx = db.transaction('accounts', 'readonly');
          const req = tx.objectStore('accounts').get(idbKey(k));
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        if (saved && typeof saved === 'object') {
          for (const [id, sc] of Object.entries(saved)) map.set(id, normalizeScope(sc));
        }
      } catch { /* fall back to empty map */ }
    }
    mem.set(k, map);
    return map;
  }

  async function writeMap(m, map) {
    const k = keyFor(m);
    mem.set(k, map);
    if (db && !m.temporary) {
      try {
        const obj = Object.fromEntries(map.entries());
        await new Promise((resolve, reject) => {
          const tx = db.transaction('accounts', 'readwrite');
          tx.objectStore('accounts').put(obj, idbKey(k));
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } catch { /* non-fatal in private browsing */ }
    }
  }

  return {
    keyFor,
    readMap,
    writeMap,
    close() { db?.close(); }
  };
}

async function create(options = {}) {
  const dbName = options.name || 'LanguageNCA-Chat-211';
  const storeOpts = {...options, name: dbName};
  const store = await ChatStore.create(storeOpts);
  const scopes = await openScopePersistence(dbName, options);
  const libraries = new Map();
  const pending = new Map();
  const vectors = ChatMeaning211.memo();
  let priorScope = '';

  function books(m) {
    const key = JSON.stringify([m.owner ?? 'local', m.workspace ?? 'default', !!m.temporary]);
    if (!libraries.has(key)) {
      const opts = {name: 'LanguageNCA-ChatBooks-211-' + key};
      if (m.temporary || options.indexedDB === null) opts.indexedDB = null;
      libraries.set(key, options.bookFactory ? options.bookFactory(opts) :
        BookSession.create(async () => { const d = createDispatch(); await d({type: 'init'}); return d; }, opts));
    }
    return libraries.get(key);
  }

  async function checkBook(m, a) {
    const app = await books(m), b = await app.store.get(a.bookId, a.revision);
    if (!b || b.revision !== a.revision || !Number.isInteger(a.limit) || a.limit < 1 || a.limit > b.committed) {
      throw Error('Choose a saved book and a valid chapter.');
    }
    return app;
  }

  async function attachScopes(state, m) {
    if (!state || !Array.isArray(state.lessons)) return state;
    const map = await scopes.readMap(m);
    return {
      ...state,
      lessons: state.lessons.map(l => ({...l, scope: normalizeScope(map.get(l.id))}))
    };
  }

  async function dispatch(m) {
    const scopeKey = scopes.keyFor(m);
    if (scopeKey !== priorScope || !['ask', 'compareMeaning', 'load', 'cancel'].includes(m.type)) {
      if (scopeKey !== priorScope) { vectors.clear(); priorScope = scopeKey; }
    }

    if (m.type === 'cancel') {
      pending.get(m.cancelId)?.abort();
      return {cancelled: true};
    }

    if (m.type === 'compareMeaning') {
      // Support both browser UI call signature ({id, preview, text, scope, revision})
      // and direct CLI/test signature ({lesson, message, scope, cutoff, verifier})
      if (typeof m.lesson === 'string' && typeof m.message === 'string') {
        const a = m.lesson.trim(), b = m.message.trim();
        if (!a || !b || a.length > 240 || b.length > 240) throw Error('Enter two short phrases.');
        return ChatMeaning211.compare(a, b, vectors.encode, {
          scope: normalizeScope(m.scope), cutoff: m.cutoff, verifier: m.verifier
        });
      }
      const data = await attachScopes(await store.dispatch({...m, type: 'load'}), m);
      if (data.attachment || (m.revision !== undefined && data.revision !== m.revision)) {
        throw Error('Reload this chat before comparing.');
      }
      const l = m.id
        ? data.lessons.find(x => x.id === m.id && x.active)
        : {...ChatLearning.validate(m.preview), scope: normalizeScope(m.scope || m.preview?.scope)};
      if (!l || typeof m.text !== 'string' || !m.text.trim() || m.text.length > 240) {
        throw Error('Choose an active lesson and a short message.');
      }
      const effScope = m.scope ? normalizeScope(m.scope) : normalizeScope(l.scope);
      return ChatMeaning211.decide({...l, scope: effScope}, m.text, vectors.encode, {
        scope: effScope, cutoff: m.cutoff, verifier: m.verifier
      });
    }

    if (m.type === 'lesson') {
      const reqScope = normalizeScope(m.lesson?.scope);
      const cleanLesson = ChatLearning.validate({
        phrase: m.lesson?.phrase, primary: m.lesson?.primary,
        ...(m.lesson?.turnId ? {turnId: m.lesson.turnId} : {})
      });
      const out = await store.dispatch({...m, lesson: cleanLesson});
      const added = out.lessons.at(-1);
      if (added) {
        const map = await scopes.readMap(m);
        map.set(added.id, reqScope);
        await scopes.writeMap(m, map);
      }
      return attachScopes(out, m);
    }

    if (m.type === 'setLessonScope') {
      if (!SCOPES.includes(m.scope)) throw Error('Choose scope "event" or "situation".');
      const nextScope = normalizeScope(m.scope);
      const cur = await store.dispatch({...m, type: 'load'});
      const hit = cur.lessons.find(l => l.id === m.id);
      if (!hit) throw Error('That lesson is unavailable.');
      const map = await scopes.readMap(m);
      const prevScope = normalizeScope(map.get(hit.id));
      map.set(hit.id, nextScope);
      await scopes.writeMap(m, map);
      const attached = await attachScopes(cur, m);
      return {...attached, previousScope: prevScope};
    }

    if (m.type === 'changeLesson') {
      const map = await scopes.readMap(m);
      const prevScope = normalizeScope(map.get(m.id));
      const out = await store.dispatch(m);
      const added = out.lessons.at(-1);
      if (added) {
        map.set(added.id, prevScope);
        await scopes.writeMap(m, map);
      }
      return attachScopes(out, m);
    }

    if (m.type === 'teachMeaning') {
      const cur = await store.dispatch({...m, type: 'load'});
      const lesson = Continual.active(cur.lessons).find(l => l.id === m.id);
      if (!lesson) throw Error('Choose an active response lesson.');
      const map = await scopes.readMap(m);
      const lScope = normalizeScope(map.get(lesson.id));
      const text = String(m.text || '').trim();
      if (!text || text.length > 240) throw Error('Use a short phrase.');
      const veto = ChatPair211.guard(lesson.phrase, text, {scope: lScope});
      if (veto && m.same) throw Error('This wording is outside the supported scope. ' + veto);
      const origGuard = ChatPair.guard;
      ChatPair.guard = (a, b) => ChatPair211.guard(a, b, {scope: lScope});
      try {
        const out = await store.dispatch(m);
        return attachScopes(out, m);
      } finally {
        ChatPair.guard = origGuard;
      }
    }

    if (m.type === 'importBook' || m.type === 'previewBook' || m.type === 'listBooks') {
      return (await books(m)).dispatch({type: m.type, text: m.text, title: m.title, chapters: m.chapters});
    }
    if (m.type === 'attach' && m.attachment) await checkBook(m, m.attachment);
    if (m.type === 'openEvidence') {
      const {attachment: a} = await store.dispatch({...m, type: 'load'});
      if (!a || a.bookId !== m.bookId || a.revision !== m.revision) throw Error('Select the same book edition.');
      const app = await checkBook(m, a), part = await app.dispatch({...m, ...a});
      if (part.chapter > a.limit) throw Error('That excerpt is outside the selected chapters.');
      return part;
    }

    if (m.type === 'forgetLesson' || m.type === 'undo' || m.type === 'erase') {
      const out = await store.dispatch(m);
      const map = await scopes.readMap(m);
      const keep = new Set((out.lessons || []).map(l => l.id));
      for (const id of [...map.keys()]) if (!keep.has(id)) map.delete(id);
      await scopes.writeMap(m, map);
      if (m.type === 'erase' && (options.bookFactory || typeof BookSession !== 'undefined')) {
        const app = await books(m);
        for (const b of (await app.dispatch({type: 'listBooks'})).books) {
          await app.dispatch({type: 'deleteBook', bookId: b.bookId, revision: b.revision});
        }
      }
      return attachScopes(out, m);
    }

    if (m.type === 'append' || m.type === 'propose') throw Error('Use a reviewed input path.');
    if (m.type !== 'ask') return attachScopes(await store.dispatch(m), m);

    if ((m.role !== undefined && m.role !== 'user') || m.stale || m.imported || m.forgotten || m.attachment || m.suppressed ||
        (m.sequence !== undefined && !Number.isSafeInteger(m.sequence))) {
      throw Error('Only new user messages can enter this chat.');
    }
    const job = new AbortController(), signal = job.signal;
    if (m.requestId != null) pending.set(m.requestId, job);
    let book;
    try {
      const s = await attachScopes(await store.dispatch({...m, type: 'load', signal}, true), m);
      const a = s.attachment;
      if (m.sequence !== undefined && s.gate?.sequence >= m.sequence) {
        if (m.turnId && s.history.some(t => t.id === m.turnId && t.role === 'user' && t.text === m.message && !t.forgotten && !t.imported)) {
          return attachScopes(await store.dispatch({...m, type: 'append', sessionId: s.sessionId, signal}), m);
        }
        throw Error('This message arrived out of order.');
      }
      let answer;
      if (a) {
        book = await checkBook(m, a);
        const result = await book.dispatch({type: 'askBook', ...a, question: m.message, session: s.sessionId});
        const {text, action, evidence, claims, values, reason} = result;
        const primary = action === 'ANSWER' ? 'answer' : action === 'CLARIFY' ? 'clarify' : 'abstain';
        answer = {
          primary, text, values, questionCount: +(primary === 'clarify'), evidence: [], memoryProposals: [],
          plan: {primary, policy: 'book', selectedBy: reason, writer: 'template', book: {...a, evidence, claims, action}}
        };
      } else {
        const turnId = m.turnId || (root.crypto?.randomUUID
          ? root.crypto.randomUUID()
          : String(Date.now()) + '-' + Math.random().toString(16).slice(2));
        answer = respond({...s, encode: vectors.encode}, {...m, turnId});
        m = {...m, turnId};
      }
      await new Promise(resolve => setTimeout(resolve, 0));
      const out = await store.dispatch({...m, type: 'append', revision: m.revision ?? s.revision, sessionId: s.sessionId, answer, signal});
      return attachScopes(out, m);
    } catch (e) {
      book?.query?.clear();
      throw e;
    } finally {
      if (m.requestId != null) pending.delete(m.requestId);
    }
  }

  return {
    dispatch,
    close() {
      vectors.clear();
      scopes.close();
      store.close();
      for (const lib of libraries.values()) lib.then(a => a.store.close());
      libraries.clear();
    }
  };
}

root.ChatApp211 = {create, respond, protect, initialReply, SCOPES, normalizeScope};
if (typeof module !== 'undefined') {
  module.exports = root.ChatApp211;
} else {
  const app = create();
  root.onmessage = async ({data: m}) => {
    try {
      const result = await (await app).dispatch(m);
      root.postMessage({requestId: m.requestId, result});
    } catch (e) {
      root.postMessage({requestId: m.requestId, error: e.message});
    }
  };
}
})(globalThis);
