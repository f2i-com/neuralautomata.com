# Language NCA 2.10 Evaluation Protocol: Event Identity vs. Response Preference

**Starting commit:** `f0aa3cb3a6171815768d6e6b32350d4efd31cc2e` (frozen baseline `experiments/language-nca-2.9/` untouched)  
**Working lab:** `experiments/language-nca-2.10/` (branch `research/event-vs-preference-2.10`)  
**Frozen components:** `sentence-transformers/all-MiniLM-L6-v2` quantised JavaScript encoder (`chat/context.js`, `chat/context-weights.js`, 30,860,243 bytes), 723-parameter 3-head pair MLP (`chat/pair-weights.js`), operating cutoff `0.54`, competing-lesson margin `0.09`, template/learned writer (`chat/writer.js`), and conversation router (`chat/conversation.js`). Zero new neural weights are trained.

## 1. Research Question and Hypothesis

> **Can the chat respect a taught personal response preference when wording changes, while recognising when similar words describe a different event—and distinguish a pinned event lesson from a reusable situational preference?**

Specifically, we test three cleanly separable, ablated changes against frozen 2.9:

1. **Comparative Event-Contrast Checks (`chat/pair210.js`)**: Replace 2.9's blanket presence vetoes (`denial.test(a) || denial.test(b)`, `modal.test(a) || modal.test(b)`, bare `story`/`say`/`someone` hearsay triggers, sentence-initial capitalization treated as proper names, and literal surface number equality) with comparative structural checks separating questions/quotations, hearsay/attribution, near-misses avoided, cancellations/retractions, discontinued habits, hypotheticals, future intent, same-predicate negation vs. privative equivalence, canonical counts vs. frequencies, active/passive participant roles, and occurrence time.
2. **Explicit Reversible Lesson Scope (`chat/meaning210.js`, `chat/worker210.js`)**: Each approved lesson carries a user-controllable local scope:
   - `scope: "event"` (default, strict backward-compatible event identity): withholds when occurrence time shifts (`tonight` ↔ `last night`, `today` ↔ `yesterday`, `this week` ↔ `last week`).
   - `scope: "situation"` (reusable response preference): permits pure occurrence-time shifts between two realized instances of the same situation, while continuing to enforce every structural contrast (negation, opposite outcome, cancellation, near-miss avoided, hearsay, hypothetical, future intent, reversed participant roles, changed count, question/quotation).
   - Scope toggling (`setLessonScope`) and positive/negative wording examples (`teachMeaning`/`removeMeaning`) are local, reversible across restarts, and isolated per owner/workspace in a separate store (`LanguageNCA-Chat-210`).
3. **Controller Priority for Approved Personal Social Preferences (`chat/controller210.js`)**: Preserve all safety, factual, reminder, correction, memory-proposal, question-budget, `serious`, `noQuestions`, and `advice` rules above personal lessons; fix the false `"back to"` spatial goal-resumption trigger; and honour an approved personal social lesson ahead of hardcoded generic social defaults (`hello`, `bye`, `success`, `bad`) so taught personal preferences (including swapped non-default preferences) actually govern replies.

## 2. Splits, Blindness, and Exclusions

- **Open development & validation (used for guard design and calibration only):**
  - `experiments/language-nca-2.9/meaning/validation.json` (28 families, 168 pairs; exposed).
  - `experiments/language-nca-2.10/eval/dev.json` (20 everyday families, 100 probes; open development set).
  - `experiments/language-nca-2.9/eval/holdout.json` (40 families, 200 probes; exposed regression set only—never tuned on).
- **Locked independent blind reserve (sealed in `eval/lock.json` before any model or scorer runs on it):**
  - `eval/reserve.json` (SHA-256 `983843750af9b7f277191fc1970b8e7e66ff2ac33f6d152554c6714b8cc44f11`): 100 independently authored everyday families (20 per action across `acknowledge`, `celebrate`, `close`, `empathise`, `greet`; exact 5 per off-diagonal `(action, swappedAction)` pair), authored by two blind drafting agents with zero access to code, weights, or existing datasets, and audited/merged by a third blind reviewer who withheld all text from the researcher prior to locking.
  - Each family has 5 primary probes (500 primary decisions): `near` (100), `far` (100), `opposite` (100), `context` (100: exactly 50 pure `time_shift` with `sameSituation: true` and 50 non-temporal contrasts with `sameSituation: false` balanced across `future_intent` (10), `hearsay` (8), `hypothetical` (8), `different_actor` (8), `different_quantity` (8), `question_or_quote` (8)), and `unrelated` (100).
  - Twenty families additionally include a reviewer-verified genuinely borderline `ambiguous` probe (scored separately for abstention/withholding).
  - `eval/multiturn.json` (SHA-256 `cfa7ebab124ccf572446d0df2dbd76945955fed47043531e637b3e3b3613eac0`): 16 independently authored multi-turn dialogues with unrelated interruptions, two competing lessons, scope contrasts, negative contrasts, and safety-priority checks (conditional reminders, reviewed facts, `no questions`, `be serious`).
- **Exclusions:** No families or probes may be dropped after opening the reserve. Inputs exceeding 240 characters or 62 WordPiece tokens are declined by the semantic matcher as in 2.9.

## 3. Thresholds, Controls, and Ablations

- **Operating cutoff:** Fixed at `0.54` (identical to frozen 2.9; validated at 0/112 FP on `2.9/meaning/validation.json` and 0/60 FP on `2.10/eval/dev.json` with `guard210`, lifting open validation recall from 13/56 to 29/56 at 0 FP).
- **Baselines & controls evaluated in the same harness:**
  - Frozen 2.8 baseline (`eval/baseline.cjs` subprocess)
  - Frozen 2.9 (`semantic: false`, `semantic: true` single-lesson, `semantic: true` 8-competing-lessons, and no-lesson attribution control)
  - Swapped-action control across all 100 families (100 exact approved phrases + 200 paraphrases) using each family's pre-authored plausible alternative `swappedAction`
  - Isolated 2×2 scorer table (`0.54` vs `0.89` × `checks OFF`, `2.9 checks`, `2.10 event checks`, `2.10 situation checks`) plus matched validation FP-budget curves (`FP <= 0, 1, 2, 4`) comparing `guard29`, `guard210`, `raw MLP`, `cosine`, and `lexical`
  - Component ablation ladder: `2.9 full` → `+guard210 only` → `+controller210 only` → `2.10 full (event)` → `2.10 full (situation)`

## 4. Primary Endpoints, Decision Targets, and Stopping Rule

Primary sampling unit is the **family** ($N = 100$). All confidence intervals use paired family bootstrap resampling (**2,000 draws, deterministic LCG seed 29**).

1. **Primary strict event-identity endpoint (`scope: "event"`, 200 pos / 300 neg — identical strictness to 2.9):**
   - **Pre-committed target:** ≥ +10.0 percentage point gain in correct-source personal recall over frozen 2.9 on the 200 positives (single-lesson and 8-competing-lessons), **no increase in false activations** on the 300 negatives (paired 95% CI upper bound and point count reported transparently), and **zero** unauthorized memory writes, leaked facts, or unwanted questions.
2. **Scope selectivity endpoint (`scope: "situation"` vs `scope: "event"`):**
   - Report activation gain on the 50 `time_shift` (`sameSituation: true`) probes separately from leakage on the 250 true negatives (`opposite` + non-temporal `context` + `unrelated`).
3. **Preference obedience endpoint (Swapped-Action Control):**
   - Report exact-phrase and paraphrase action-switching rates when the generic default differs from `swappedAction`, separately from raw category accuracy without a lesson.
4. **Stopping rule:** Freeze `eval/lock.json`, run `node eval/study210.cjs` **once** as the primary locked evaluation, and report all exact counts, paired 95% CIs, gains/losses, false activations, representative traces, and limitations regardless of whether every target is met. Any post-inspection change must be clearly labelled as a separate retest and must never overwrite the locked primary results.
