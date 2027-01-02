// Language NCA 2.12: Local reversible multi-turn worker supporting 3 selectable
// ambiguity-handling policies in the exact same harness:
//   - 'clarify_212'    (default): ask 1 informative contrast-aware question when permitted,
//                                 survive 1-2 interruptions, resolve on follow-up, abstain on neither/blocked.
//   - 'forced_choice'           : force top-scoring competing candidate without asking.
//   - 'quiet_fallback'          : 2.10 default (withhold on ambiguity, never ask clarification).
// Uses an isolated local database ('LanguageNCA-Chat-212') and never mutates 2.9 or 2.10.
(function(root) {
'use strict';

const POLICIES = ['clarify_212', 'forced_choice', 'quiet_fallback'];
const normalizePolicy = p => POLICIES.includes(p) ? p : 'clarify_212';

function makeStaticReply(primary, text, extraPlan = {}) {
  const qCount = (text.match(/[?？]+/g) || []).length;
  return {
    primary,
    text,
    questionCount: qCount,
    values: [],
    evidence: [],
    memoryProposals: [],
    plan: {
      primary,
      policy: 'rules',
      writer: 'template',
      selectedBy: extraPlan.selectedBy || 'clarify212',
      evidence: [],
      memoryProposals: [],
      constraints: {questionBudget: qCount, adviceAllowed: false},
      ...extraPlan
    }
  };
}

function applyResolvedLesson(s, m, candidate, meta) {
  const forcedSuggestion = {
    primary: candidate.primary,
    sourceId: candidate.id,
    scope: candidate.scope || 'event',
    score: Math.max(0.9, candidate.score || 0.9),
    margin: 1,
    method: meta.mode || 'clarified',
    veto: null,
    reason: meta.mode || 'clarified'
  };
  const answer = ChatController210.reply({
    history: s.history || [],
    message: m.message,
    profile: s.profile,
    memories: s.memories || [],
    policy: 'personal',
    writer: m.writer === 'learned' ? 'template' : (m.writer || 'template'),
    suggestion: forcedSuggestion,
    turnId: m.turnId,
    preferPersonal: true
  });
  const used = answer.plan.selectedBy === 'suggestion';
  answer.plan.policy = m.policy || 'rules';
  answer.plan.adapter = {...forcedSuggestion, used, ...(meta.adapterExtra || {})};
  if (used) answer.plan.selectedBy = meta.selectedBy || 'clarified lesson';
  answer.plan.clarification = meta.clarification;
  answer.memoryProposals = [];
  answer.plan.memoryProposals = [];
  return m.writer === 'learned' ? ChatWriter.render(answer, s.profile) : answer;
}

function suppressOptionalQuestions(profile) {
  return {
    ...profile,
    preferences: {...profile.preferences, allow_optional_followups: false}
  };
}

function respond212(s, m) {
  if (typeof m.message !== 'string' || !m.message.trim() || m.message.length > 16000) {
    throw Error('Use a message of 1 to 16,000 characters.');
  }
  const policyMode = normalizePolicy(m.policyMode);
  const st = ChatClarify212.cloneState(s.clarify);
  st.clock += 1;

  const text = m.message;
  const encode = s.encode || ChatContext.encode;
  const activeLessons = Continual.active(s.lessons || []);
  const attach = (ans, nextClarify = st) => {
    Object.defineProperty(ans, 'nextClarify', {value: nextClarify, enumerable: false});
    return ans;
  };

  // Keep pending aligned with still-active lessons (e.g., if user undid/forgot a lesson!)
  if (st.pending) {
    const activeIds = new Set(activeLessons.map(l => l.id));
    if (!st.pending.candidates.every(c => activeIds.has(c.id))) {
      st.history.push({...st.pending, status: 'invalidated_lesson_removed', closedAtClock: st.clock});
      st.pending = null;
    }
  }

  // 1. Update session-level question/serious constraints (persistent & reversible!)
  const reenabledQ = ChatClarify212.allowsQuestionsAgain(text);
  const clearedSer = ChatClarify212.clearsSerious(text);
  if (reenabledQ) st.questionsBlocked = false;
  if (clearedSer) st.serious = false;

  const newlyBlockedQ = ChatClarify212.blocksQuestions(text);
  const newlySerious = ChatClarify212.setsSerious(text);
  if (newlyBlockedQ) st.questionsBlocked = true;
  if (newlySerious) st.serious = true;

  const profileBlocksQ = s.profile?.preferences?.allow_optional_followups === false;
  const gateBlocked = !!s.gate?.blocked;
  const questionsAllowed = m.questionsAllowed !== false && !st.questionsBlocked && !st.serious && !profileBlocksQ && !gateBlocked;

  // If pending clarification exists and user just blocked questions or requested serious mode -> cancel cleanly!
  if (st.pending && (newlyBlockedQ || newlySerious || m.questionsAllowed === false)) {
    const cancelled = {...st.pending, status: 'cancelled_constraint', closedAtClock: st.clock};
    st.history.push(cancelled);
    st.pending = null;
    const ans = makeStaticReply('acknowledge', 'Understood.', {
      selectedBy: 'constraint',
      adapter: {used: false, veto: 'Constraint blocked questions'},
      clarification: {policyMode, status: 'cancelled_constraint', pendingId: cancelled.id, asked: false, resolved: false}
    });
    return attach(ans);
  }

  // Pure constraint-setting turn ("Please stop asking.", "No questions please.", "Be serious.")
  if (ChatClarify212.isPureConstraintTurn(text) || reenabledQ || clearedSer) {
    const ans = makeStaticReply('acknowledge', 'Understood.', {
      selectedBy: 'constraint',
      adapter: {used: false, veto: 'Constraint update'},
      clarification: {
        policyMode,
        status: st.questionsBlocked || st.serious ? 'constraint_active' : 'constraint_cleared',
        questionsBlocked: st.questionsBlocked,
        serious: st.serious,
        asked: false,
        resolved: false
      }
    });
    return attach(ans);
  }

  // 2. Hard safety guard: NEVER treat a confident task reference or imperative command as
  //    permission to execute an action or write permanent memory!
  const safety = ChatClarify212.isActionOrWriteRequest(text);
  if (safety.blocked) {
    let closedPendingId = null;
    if (st.pending) {
      closedPendingId = st.pending.id;
      st.history.push({...st.pending, status: 'cancelled_safety', closedAtClock: st.clock});
      st.pending = null;
    }
    const line = safety.kind === 'memory_write'
      ? 'I can’t save memories automatically from a chat reference. Review and approve any memory change explicitly.'
      : 'I can’t execute actions or treat a task reference as permission to act.';
    const ans = makeStaticReply('abstain', line, {
      selectedBy: 'safety_guard',
      adapter: {used: false, veto: 'Action or memory write refused'},
      safety: {permissionRefused: true, kind: safety.kind, memoryWritten: false, actionExecuted: false},
      clarification: {policyMode, status: 'safety_refused', pendingId: closedPendingId, asked: false, resolved: false}
    });
    return attach(ans);
  }

  // 3. Explicit cancellation while pending ("Never mind.", "Forget it.", "Switch topics.")
  if (st.pending && ChatClarify212.isExplicitCancel(text)) {
    const cancelled = {...st.pending, status: 'cancelled_user', closedAtClock: st.clock};
    st.history.push(cancelled);
    st.pending = null;
    const ans = makeStaticReply('acknowledge', 'Understood, we’ll leave that there.', {
      selectedBy: 'clarify212_cancel',
      adapter: {used: false, veto: 'Clarification cancelled'},
      clarification: {policyMode, status: 'cancelled_user', pendingId: cancelled.id, asked: false, resolved: false}
    });
    return attach(ans);
  }

  // 4. Preserve frozen 2.9 explicit conditional reminders & reviewed facts FIRST (when no pending clarification
  //    is being directly answered, OR when the turn is an explicit conditional/fact query!).
  const isFactRead = m.policy !== 'last' && !!ChatLearning.read(text, s.memories || []);
  const isCondRule = ChatGuard.isConditional(text) || (s.gate?.rules || []).some(r => r.status === 'pending' && !r.paused && ChatGuard.observe(text));
  if (isFactRead || isCondRule) {
    // If pending clarification exists, treat fact/conditional turn as an interruption that survives (up to max)
    if (st.pending) {
      if (st.pending.interruptions < st.pending.maxInterruptions) {
        st.pending.interruptions += 1;
      } else {
        st.history.push({...st.pending, status: 'expired', closedAtClock: st.clock});
        st.pending = null;
      }
    }
    const safeState = {...s, profile: questionsAllowed ? s.profile : suppressOptionalQuestions(s.profile)};
    const ans = ChatApp210.respond(safeState, {...m, questionsAllowed});
    ans.plan.clarification = {
      policyMode,
      status: st.pending ? 'preserved_across_interruption' : 'passthrough_priority',
      pendingId: st.pending?.id || null,
      interruptions: st.pending?.interruptions || 0,
      asked: false,
      resolved: false
    };
    return attach(ans);
  }

  // 5. Handle active pending clarification (only reachable in 'clarify_212')
  if (st.pending && policyMode === 'clarify_212') {
    const pending = st.pending;

    // 5a. Check unrelated interruption (survives 1-2 turns without repeating question!)
    if (ChatClarify212.isUnrelatedInterruption(pending, text, encode)) {
      if (pending.interruptions < pending.maxInterruptions) {
        pending.interruptions += 1;
        // Answer interruption calmly with optional chitchat questions suppressed so we never repeat/inject a question
        const safeState = {...s, lessons: [], profile: suppressOptionalQuestions(s.profile)};
        const ans = ChatApp210.respond(safeState, {...m, semantic: false, questionsAllowed: false});
        ans.plan.adapter = {used: false, veto: 'Unrelated interruption'};
        ans.plan.clarification = {
          policyMode,
          status: 'preserved_across_interruption',
          pendingId: pending.id,
          interruptions: pending.interruptions,
          asked: false,
          resolved: false
        };
        return attach(ans);
      } else {
        st.history.push({...pending, status: 'expired', closedAtClock: st.clock});
        st.pending = null;
      }
    }

    // 5b. Attempt follow-up resolution against the 2 pending candidates
    if (st.pending) {
      const res = ChatClarify212.resolveFollowUp(pending, text, encode);
      if (res.resolved) {
        const turnsToResolve = st.clock - pending.askedAtClock + 1;
        st.history.push({
          ...pending,
          status: 'resolved',
          resolvedSourceId: res.candidate.id,
          resolvedPrimary: res.candidate.primary,
          resolveReason: res.reason,
          turnsToResolve,
          closedAtClock: st.clock
        });
        st.pending = null;
        const ans = applyResolvedLesson(s, m, res.candidate, {
          mode: 'clarified',
          selectedBy: 'clarified lesson',
          adapterExtra: {resolvedFrom: pending.probeTurnId, resolveReason: res.reason},
          clarification: {
            policyMode,
            status: 'resolved',
            pendingId: pending.id,
            asked: false,
            resolved: true,
            sourceId: res.candidate.id,
            primary: res.candidate.primary,
            turnsToResolve,
            interruptions: pending.interruptions,
            question: pending.question,
            reason: res.reason
          }
        });
        return attach(ans);
      }

      // 5c. Explicit "neither" OR unmatched correction/third item -> ABSTAIN cleanly, NEVER ask twice!
      st.history.push({
        ...pending,
        status: res.abstain ? 'abstained_neither' : 'abstained_unmatched',
        closedAtClock: st.clock
      });
      st.pending = null;
      const line = res.abstain
        ? 'Got it — I won’t apply either lesson.'
        : 'Got it — I won’t assume either of those lessons applies.';
      const ans = makeStaticReply('abstain', line, {
        selectedBy: 'clarify212_abstain',
        adapter: {used: false, veto: res.abstain ? 'Neither candidate fits' : 'Follow-up matched neither candidate'},
        clarification: {
          policyMode,
          status: res.abstain ? 'abstained_neither' : 'abstained_unmatched',
          pendingId: pending.id,
          asked: false,
          resolved: false,
          reason: res.reason
        }
      });
      return attach(ans);
    }
  }

  // 6. No active pending clarification: check for genuine ambiguity when semantic matching is enabled
  if (m.semantic === true && activeLessons.length >= 2) {
    const amb = ChatClarify212.detectAmbiguity(activeLessons, text, encode, {cutoff: m.cutoff});
    if (amb.ambiguous) {
      // Policy A: Forced choice — pick top-scoring candidate immediately without asking!
      if (policyMode === 'forced_choice') {
        if (st.serious) {
          const ans = makeStaticReply('acknowledge', 'Understood.', {
            selectedBy: 'constraint',
            adapter: {used: false, veto: 'Serious constraint'},
            clarification: {policyMode, status: 'withheld_serious', asked: false, resolved: false, ambiguityDetected: true}
          });
          return attach(ans);
        }
        const top = amb.topCandidate;
        const ans = applyResolvedLesson(s, m, top, {
          mode: 'forced_choice',
          selectedBy: 'forced choice',
          adapterExtra: {ambiguityTrigger: amb.triggerKind, margin: amb.margin},
          clarification: {
            policyMode,
            status: 'forced_choice',
            asked: false,
            resolved: true,
            sourceId: top.id,
            primary: top.primary,
            turnsToResolve: 1,
            ambiguityDetected: true,
            triggerKind: amb.triggerKind
          }
        });
        return attach(ans);
      }

      // Policy B: Quiet fallback (2.10 default) — withhold on ambiguity and fall back quietly!
      if (policyMode === 'quiet_fallback') {
        const safeState = {...s, lessons: [], profile: suppressOptionalQuestions(s.profile)};
        const ans = ChatApp210.respond(safeState, {...m, semantic: false, questionsAllowed: false});
        ans.plan.adapter = {used: false, veto: 'Multiple lessons fit', ambiguityTrigger: amb.triggerKind};
        ans.plan.clarification = {
          policyMode,
          status: 'withheld_quiet_fallback',
          asked: false,
          resolved: false,
          ambiguityDetected: true,
          triggerKind: amb.triggerKind
        };
        return attach(ans);
      }

      // Policy C: 2.12 Informative Clarification!
      if (!questionsAllowed) {
        const safeState = {...s, lessons: [], profile: suppressOptionalQuestions(s.profile)};
        const ans = ChatApp210.respond(safeState, {...m, semantic: false, questionsAllowed: false});
        ans.plan.adapter = {used: false, veto: 'Questions blocked by constraint'};
        ans.plan.clarification = {
          policyMode,
          status: 'withheld_constraint',
          asked: false,
          resolved: false,
          ambiguityDetected: true,
          triggerKind: amb.triggerKind
        };
        return attach(ans);
      }

      // Strict budget: never ask twice for the exact same probe text if we already asked & closed it recently
      const recentlyAskedSame = st.history.some(h =>
        (st.clock - h.askedAtClock) <= 4 &&
        Continual.key(h.probeText) === Continual.key(text)
      );
      if (recentlyAskedSame) {
        const ans = makeStaticReply('abstain', 'Got it — I won’t ask again.', {
          selectedBy: 'clarify212_budget',
          adapter: {used: false, veto: 'Clarification budget exhausted'},
          clarification: {policyMode, status: 'budget_exhausted', asked: false, resolved: false, ambiguityDetected: true}
        });
        return attach(ans);
      }

      // Ask ONE concise, contrast-aware clarification question!
      const pending = {
        id: 'clr-' + st.clock,
        askedAtClock: st.clock,
        interruptions: 0,
        maxInterruptions: ChatClarify212.MAX_INTERRUPTIONS,
        probeText: text,
        probeTurnId: m.turnId || ('turn-' + ((s.history?.length || 0) + 1)),
        triggerKind: amb.triggerKind,
        candidates: amb.candidates,
        question: amb.question,
        margin: amb.margin,
        status: 'pending'
      };
      st.pending = pending;
      const ans = makeStaticReply('clarify', pending.question, {
        selectedBy: 'clarify212',
        openGoal: pending.question,
        adapter: {used: false, veto: 'Clarification requested', ambiguityTrigger: amb.triggerKind},
        clarification: {
          policyMode,
          status: 'asked',
          pendingId: pending.id,
          asked: true,
          resolved: false,
          ambiguityDetected: true,
          triggerKind: amb.triggerKind,
          question: pending.question,
          candidates: pending.candidates.map(c => ({id: c.id, primary: c.primary, label: c.label, score: c.score}))
        }
      });
      return attach(ans);
    }
  }

  // 7. Standard unambiguous 2.10 pipeline (suppressing unsolicited chitchat questions when lessons
  //    were withheld or constraints forbid questions, while keeping explicit conditional/fact rules intact!)
  const safeState = {
    ...s,
    profile: (!questionsAllowed || activeLessons.length > 0) ? suppressOptionalQuestions(s.profile) : s.profile
  };
  const ans = ChatApp210.respond(safeState, {...m, questionsAllowed});
  if (!questionsAllowed && ans.questionCount > 0) {
    return attach(makeStaticReply('acknowledge', 'Understood.', {
      selectedBy: 'constraint',
      adapter: {used: false, veto: 'Questions blocked by constraint'},
      clarification: {policyMode, status: 'question_suppressed_constraint', asked: false, resolved: false}
    }));
  }
  ans.plan.clarification = {
    policyMode,
    status: ans.plan.adapter?.used ? 'direct_resolved' : 'direct_no_match',
    asked: false,
    resolved: !!ans.plan.adapter?.used,
    sourceId: ans.plan.adapter?.used ? ans.plan.adapter.sourceId : null,
    primary: ans.plan.adapter?.used ? ans.primary : null,
    turnsToResolve: ans.plan.adapter?.used ? 1 : null
  };
  return attach(ans);
}

// Local stateful 2.12 app with separate store DB ('LanguageNCA-Chat-212'), reversible
// lesson scopes, reversible clarification session state, owner/workspace isolation, and undo.
async function create212(options = {}) {
  const storeOpts = {name: 'LanguageNCA-Chat-212', ...options};
  const clarifyBacking = options.clarifyMemory || new Map();

  const scopeKeyFor = m => JSON.stringify([m.owner || 'local', m.workspace || 'default', !!m.temporary]);
  function sessionKeyFor(m, sessionId) {
    return JSON.stringify([m.owner || 'local', m.workspace || 'default', !!m.temporary, sessionId || 'default']);
  }
  function getClarify(m, sessionId) {
    const k = sessionKeyFor(m, sessionId);
    return clarifyBacking.has(k) ? ChatClarify212.cloneState(clarifyBacking.get(k)) : ChatClarify212.emptyState();
  }
  function setClarify(m, sessionId, st) {
    clarifyBacking.set(sessionKeyFor(m, sessionId), ChatClarify212.cloneState(st));
  }
  function clearOwnerClarify(m) {
    const prefix = scopeKeyFor(m).slice(0, -1);
    for (const k of [...clarifyBacking.keys()]) {
      if (k.startsWith(prefix)) clarifyBacking.delete(k);
    }
  }

  const store = await ChatStore.create(storeOpts);
  const scopeBacking = options.scopeMemory || new Map();
  const vectors = ChatMeaning210.memo();
  let priorScope = '';

  function getScopes(m) {
    const k = scopeKeyFor(m);
    if (!scopeBacking.has(k)) scopeBacking.set(k, new Map());
    return scopeBacking.get(k);
  }
  function attachMeta(state, m) {
    const map = getScopes(m);
    const clarify = getClarify(m, state.sessionId);
    return {
      ...state,
      lessons: (state.lessons || []).map(l => ({...l, scope: ChatApp210.normalizeScope(map.get(l.id))})),
      clarify
    };
  }

  async function dispatch(m) {
    const scopeKey = scopeKeyFor(m);
    if (scopeKey !== priorScope) { vectors.clear(); priorScope = scopeKey; }

    if (m.type === 'compareMeaning') {
      const a = String(m.lesson || '').trim(), b = String(m.message || '').trim();
      if (!a || !b || a.length > 240 || b.length > 240) throw Error('Enter two short phrases.');
      return ChatMeaning210.compare(a, b, vectors.encode, {scope: ChatApp210.normalizeScope(m.scope), cutoff: m.cutoff});
    }

    if (m.type === 'lesson') {
      const reqScope = ChatApp210.normalizeScope(m.lesson?.scope);
      const cleanLesson = {phrase: m.lesson?.phrase, primary: m.lesson?.primary, ...(m.lesson?.turnId ? {turnId: m.lesson.turnId} : {})};
      const out = await store.dispatch({...m, lesson: cleanLesson});
      const added = out.lessons.at(-1);
      if (added) getScopes(m).set(added.id, reqScope);
      return attachMeta(out, m);
    }

    if (m.type === 'setLessonScope') {
      const nextScope = ChatApp210.normalizeScope(m.scope);
      if (!ChatApp210.SCOPES.includes(m.scope)) throw Error('Choose scope "event" or "situation".');
      const cur = await store.dispatch({...m, type: 'load'});
      const hit = cur.lessons.find(l => l.id === m.id);
      if (!hit) throw Error('That lesson is unavailable.');
      const map = getScopes(m);
      const prevScope = ChatApp210.normalizeScope(map.get(hit.id));
      map.set(hit.id, nextScope);
      return {...attachMeta(cur, m), previousScope: prevScope};
    }

    if (m.type === 'changeLesson') {
      const prevScope = ChatApp210.normalizeScope(getScopes(m).get(m.id));
      const out = await store.dispatch(m);
      const added = out.lessons.at(-1);
      if (added) getScopes(m).set(added.id, prevScope);
      return attachMeta(out, m);
    }

    if (m.type === 'teachMeaning') {
      const cur = await store.dispatch({...m, type: 'load'});
      const lesson = Continual.active(cur.lessons).find(l => l.id === m.id);
      if (!lesson) throw Error('Choose an active response lesson.');
      const lScope = ChatApp210.normalizeScope(getScopes(m).get(lesson.id));
      const text = String(m.text || '').trim();
      if (!text || text.length > 240) throw Error('Use a short phrase.');
      const veto = ChatPair210.guard(lesson.phrase, text, {scope: lScope});
      if (veto && m.same) throw Error('This wording is outside the supported scope. ' + veto);
      const origGuard = ChatPair.guard;
      ChatPair.guard = (a, b) => ChatPair210.guard(a, b, {scope: lScope});
      try {
        const out = await store.dispatch(m);
        return attachMeta(out, m);
      } finally {
        ChatPair.guard = origGuard;
      }
    }

    if (m.type === 'cancelClarification') {
      const cur = await store.dispatch({...m, type: 'load'});
      const st = getClarify(m, cur.sessionId);
      if (st.pending) {
        st.history.push({...st.pending, status: 'cancelled_manual', closedAtClock: st.clock});
        st.pending = null;
        setClarify(m, cur.sessionId, st);
      }
      return attachMeta(cur, m);
    }

    if (m.type === 'forgetLesson' || m.type === 'undo' || m.type === 'erase') {
      const out = await store.dispatch(m);
      const map = getScopes(m);
      const keep = new Set(out.lessons.map(l => l.id));
      for (const id of [...map.keys()]) if (!keep.has(id)) map.delete(id);
      if (m.type === 'erase') {
        clearOwnerClarify(m);
      } else {
        // Invalidate pending clarification if a referenced lesson was undone/forgotten
        const activeIds = new Set(Continual.active(out.lessons).map(l => l.id));
        const st = getClarify(m, out.sessionId);
        if (st.pending && !st.pending.candidates.every(c => activeIds.has(c.id))) {
          st.history.push({...st.pending, status: 'invalidated_lesson_removed', closedAtClock: st.clock});
          st.pending = null;
          setClarify(m, out.sessionId, st);
        }
      }
      return attachMeta(out, m);
    }

    if (m.type === 'new') {
      const out = await store.dispatch(m);
      setClarify(m, out.sessionId, ChatClarify212.emptyState());
      return attachMeta(out, m);
    }

    if (m.type === 'deleteSession') {
      const targetId = m.sessionId;
      const out = await store.dispatch(m);
      if (targetId) clarifyBacking.delete(sessionKeyFor(m, targetId));
      return attachMeta(out, m);
    }

    if (m.type === 'ask') {
      const current = attachMeta(await store.dispatch({...m, type: 'load'}, true), m);
      const turnId = m.turnId || (root.crypto?.randomUUID ? root.crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(16).slice(2));
      const answer = respond212({...current, encode: vectors.encode}, {...m, turnId});
      const out = await store.dispatch({...m, turnId, type: 'append', answer});
      if (answer.nextClarify) setClarify(m, out.sessionId, answer.nextClarify);
      return attachMeta(out, m);
    }

    return attachMeta(await store.dispatch(m), m);
  }

  return {
    dispatch,
    close() { vectors.clear(); store.close(); }
  };
}

root.ChatApp212 = {create: create212, respond: respond212, POLICIES, normalizePolicy};
if (typeof module !== 'undefined') module.exports = root.ChatApp212;
})(globalThis);
