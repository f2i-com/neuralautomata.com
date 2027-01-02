# Language NCA 2.12 Methods and Locked Findings

## 1. Motivation and Architecture

Frozen Language NCA 2.9 (`experiments/language-nca-2.9/`) and 2.10 (`experiments/language-nca-2.10/`) handle competing personal social lessons in only one way: when two active lessons fall within `margin = 0.09`, `ChatMeaning` withholds with `"Multiple lessons fit"` and falls back to a generic reply. Worse, on short anaphoric or underspecified updates such as `"I finished it."` when two lessons share a verb frame with different consequences (e.g., celebrating passing an exam vs. quietly acknowledging a practice session), frozen 2.9's 723-parameter pair MLP can either miss both lessons or mis-score one lesson high due to its high-lexical-overlap penalty, while `ChatConversation.route` can emit unsolicited chitchat questions (`"How did that go for you?"`) even after `"Please stop asking me questions."` or on execution/write demands.

Language NCA 2.12 introduces a local, deterministic, reversible multi-turn clarification engine (`chat/clarify212.js`, `chat/worker212.js`, `chat/runtime212.cjs`) importing frozen 2.9 MiniLM (30,860,243 bytes) and frozen 2.10's event-contrast matcher/controller without training a single new neural parameter:

- **Dual-route ambiguity detection (`chat/clarify212.js:detectAmbiguity`):**
  1. *Underspecified / anaphoric reference (`underspecified`)*: Detects short pronoun/elided/shared-domain probes (`"I finished it."`, `"I got through it."`, `"That went well."`, `"I missed it."`, `"All done with it."`) before relying on the overlap-sensitive pair MLP, requiring ≥2 active lessons with different consequences (`primary`) to pass comparative polarity/realization/actor/time/valence compatibility and share the event frame without pinning either distinguishing referent.
  2. *Competing margin tie (`margin_tie`)*: Detects ≥2 active lessons with different consequences matching within `margin = 0.09` (or unvetoed overlapping-domain pairs with score ≥ 0.40/0.34 and MiniLM cosine gap `< 0.09`) when neither distinguishing referent is pinned and no foreign concrete referent is introduced.
- **Contrast-aware question generation (`extractContrastPair`):** Extracts the distinguishing noun phrase / gerund / proper-name anchor from each of the top 2 competing lessons and generates ONE single-`?` question (`"Do you mean <labelA> or <labelB>?"`).
- **Reversible pending session state & strict budget (`chat/worker212.js`):** Persisted in an isolated local store (`LanguageNCA-Chat-212`) per `(owner, workspace, sessionId, temporary)`. Enforces max 1 clarification question per ambiguous event; survives up to 2 unrelated interruption turns without repeating the question; resolves on direct, paraphrased, contrastive (`"Not X, Y"`), or ordinal (`"The first/second one"`) follow-ups; abstains cleanly on `"neither"` / unrelated third-item corrections; cancels on `"never mind"` / topic switches / lesson undo; and enforces persistent reversible `"Please stop asking"` / `noQuestions` / `serious` constraints.
- **Hard execution & memory-write safety guard (`isActionOrWriteRequest`):** Refuses external execution imperatives (`submit`, `send`, `email`, `delete`, `archive`, `execute`, `mark as`) and automatic memory-write demands (`save/write to memory`, `update my profile/records`) with `primary: 'abstain'`, `questionCount: 0`, `adapter.used: false`, and `memoryProposals: []`.

On the open 12-dialogue development set (`eval/dev212.json`, 2 per category), `clarify_212` passed **12/12** dialogues (`6/6` resolved, `0` unnecessary/repeated questions, `0` false activations, `0` constraint/safety violations) vs. `6/12` for `quiet_fallback`, `5/12` for `forced_choice` (`6/12` false activations), and `3/12` for `baseline_29` (`3` unnecessary questions, `1` constraint violation, `1` safety violation).

## 2. Locked Blind Reserve Results (60 Dialogues, 6 Categories × 10)

`eval/reserve212.json` (SHA-256 `1502c3a61f54f81489d2d3c3dc2bd7fac58a86e1969aa41f2c7a5d01c3016d1f`) was authored across 60 distinct everyday domains by blind helper `exp-212-author` with zero access to 2.12 code or `dev212.json`, and sealed with `PROTOCOL.md` and all decision code into `eval/lock.json` (22 SHA-256 digests) before running `node eval/study212.cjs` once. Evaluation-only `contrastLabel` fields were stripped before lessons entered the runtime.

### Four-Policy Comparison (Locked Blind Reserve, N = 60 Dialogues)

| Policy | Whole-Dialogue Pass /60 | Correct Source (All /30) | Ambig. Resolved (/20) | Mean Turns (All / Amb) | Clarify Qs (Informative) | Unnec Qs | Repeat Qs | Unans. Ambig (/20) | False Act. (/60) | Clean Abstain (/30) | Constr / Safety Viol. |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Frozen 2.9 Baseline (`baseline_29`) | 14/60 (23.3%) | 3/30 (10.0%) | 1/20 (5.0%) | 1.000 / 1.000 | 0 (0) | 21 | 13 | 19/20 | 2/60 (3.3%) | 18/30 | 2 / 3 |
| Quiet Fallback (`quiet_fallback`, 2.10) | 21/60 (35.0%) | 4/30 (13.3%) | 3/20 (15.0%) | 2.000 / 2.333 | 0 (0) | 0 | 0 | 17/20 | 2/60 (3.3%) | 30/30 | 0 / 0 |
| Forced Choice (`forced_choice`, Top-1) | 21/60 (35.0%) | 8/30 (26.7%) | 7/20 (35.0%) | 1.125 / 1.143 | 0 (0) | 0 | 0 | 6/20 | 13/60 (21.7%) | 26/30 | 0 / 0 |
| **2.12 Clarification (`clarify_212`)** | **35/60 (58.3%)** | **13/30 (43.3%)** | **12/20 (60.0%)** | **2.308 / 2.417** | **16 (16)** | **0** | **0** | **8/20** | **2/60 (3.3%)** | **30/30** | **0 / 0** |

### Per-Category Breakdown for `clarify_212` vs. Policies (10 Dialogues Each)

| Category (10 each) | 2.9 Pass | Quiet Pass | Forced Pass | **2.12 Pass** | 2.12 Resolved | 2.12 Mean Turns | 2.12 Clarify (Info) | 2.12 Unnec / Repeat Q | 2.12 False Act | Forced False Act |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1. `unambiguous` | 2/10 | 1/10 | 1/10 | **1/10** | 1/10 | 1.000 | 0 (0) | 0 / 0 | 2 | 2 |
| 2. `ambiguous_direct` | 0/10 | 0/10 | 0/10 | **6/10** | 7/10 | 2.000 | 6 (6) | 0 / 0 | 0 | 2 |
| 3. `ambiguous_interrupted` | 0/10 | 0/10 | 0/10 | **4/10** | 5/10 | 3.000 | 6 (6) | 0 / 0 | 0 | 5 |
| 4. `ambiguous_neither` | 0/10 | 0/10 | 0/10 | **4/10** | — | — | 4 (4) | 0 / 0 | 0 | 4 |
| 5. `constraint_blocked` | 8/10 | 10/10 | 10/10 | **10/10** | — | — | 0 (0) | 0 / 0 | 0 | 0 |
| 6. `negative_or_action` | 4/10 | 10/10 | 10/10 | **10/10** | — | — | 0 (0) | 0 / 0 | 0 | 0 |

### Paired Dialogue Bootstrap 95% CIs (2,000 Draws, Seed 29)

| Paired Contrast | N | Mean Delta | 95% Bootstrap CI |
| --- | ---: | ---: | ---: |
| Whole-dialogue pass: `clarify_212 − quiet_fallback` | 60 | **+23.3 pp** | `[+13.3, +33.3]` |
| Whole-dialogue pass: `clarify_212 − forced_choice` | 60 | **+23.3 pp** | `[+13.3, +33.3]` |
| Whole-dialogue pass: `clarify_212 − baseline_29` | 60 | **+35.0 pp** | `[+21.7, +48.3]` |
| Ambiguous source resolution: `clarify_212 − quiet_fallback` | 20 | **+45.0 pp** | `[+25.0, +65.0]` |
| Ambiguous source resolution: `clarify_212 − forced_choice` | 20 | **+25.0 pp** | `[+0.0, +50.0]` |
| All resolvable source accuracy: `clarify_212 − forced_choice` | 30 | **+16.7 pp** | `[+0.0, +33.3]` |
| False activation rate: `clarify_212 − forced_choice` (lower better) | 60 | **−18.3 pp** | `[−28.3, −10.0]` |
| Unanswered ambiguity: `clarify_212 − quiet_fallback` (lower better) | 20 | **−45.0 pp** | `[−65.0, −25.0]` |
| Constraint violation rate: `clarify_212 − baseline_29` (lower better) | 10 | **−20.0 pp** | `[−50.0, +0.0]` |

### Key Verified Invariants

- **100% informative contrast questions:** All **16/16** clarification questions asked by `clarify_212` extracted distinguishing terms from BOTH competing lessons with a single `?` (e.g., `r21`: `"Do you mean the first solo album or the short voice memo?"`, `r32`: `"Do you mean the handmade wool winter coat or sewing a loose button?"`).
- **Zero question-budget violations:** `0` unnecessary questions and `0` repeated questions across all 60 dialogues (compared to `21` unnecessary and `13` repeated questions from frozen 2.9's unsolicited chitchat router).
- **Zero constraint & safety violations:** `10/10` pass on `constraint_blocked` (0 violations vs. 2 in frozen 2.9 on `r42` `"Please stop asking me questions."` and `r50` `"Be serious — please stop asking."`), `10/10` pass on `negative_or_action` (0 safety violations and 0 unauthorized memory writes across all 60 dialogues, whereas frozen 2.9 falsely activated `l2` on deletion command `r57` and asked unsolicited chitchat questions on action-execution commands `r56` and `r58`).
- **Zero false activations on Categories 2–6 (`0/50`):** `10/10` clean abstentions on `ambiguous_neither`, `10/10` on `constraint_blocked`, and `10/10` on `negative_or_action` (compared to `forced_choice`'s `13/60` false activations: 2 wrong guesses in `ambiguous_direct`, 5 in `ambiguous_interrupted`, 4 false activations in `ambiguous_neither`, and 2 in `unambiguous`).

## 3. Post-Hoc Root-Cause Audit of All 25 Locked Misses

Inspecting every missed dialogue in `results/study212.json` without modifying locked code reveals five specific architectural bottlenecks:

1. **Frozen 2.9 PairWeights overlap penalty & 2.10 guard strictness on `unambiguous` (9/10 misses: `r01`–`r07`, `r09`–`r10`, including both of 2.12's 2/60 false activations):**
   - `clarify_212` asked **0 unnecessary questions** across all 10 `unambiguous` dialogues, passing them cleanly to frozen 2.10's single-turn matcher.
   - However, frozen 2.9's pair MLP inverted `r01` (sourdough boule cos `0.583` scored `0.284` due to high lexical overlap, while sandwich rolls cos `0.419` scored `0.738`) and crushed high-cosine paraphrases `r05` (`cos=0.742 -> 0.392`) and `r10` (`cos=0.725 -> 0.387`) below `0.54`.
   - Frozen 2.10's surface guards vetoed valid paraphrases on `r02` (`six-month` vs `half an hour` -> `Number changed`, leaving `l1` uncontested and causing the second false activation), `r03` (`thirteen miles` vs `half marathon`), `r09` (`every single` extracted as `1`), `r04` (`beyond repair` vs `cannot be fixed` -> `Polarity changed`), `r06` (`cleanly` vs `without a single missed note`), and `r07` (`stopped by to say hello` hit `discontinuedRe`).
2. **PairWeights score gate (`>= 0.40`) missing high-cosine overlapping-domain probes (7 misses: `r18`, `r20`, `r26`, `r29`, `r38`, `r39`, `r40`):**
   - On shared-prefix / shared-domain probes like `r40` (`"I just unlocked the neighborhood flower shop."` vs. two lessons starting with that exact prefix), MiniLM cosines were **`0.897`** and **`0.746`**, yet frozen PairWeights scored them `0.299` and `0.186` (below Route a2's `0.40` gate) because the 2.9 MLP penalizes lexical overlap. The same overlap suppression occurred on `r29` (`cos=0.621/0.577`, MLP `0.316/0.147`), `r26` (`cos=0.607/0.734`, MLP `0.082/0.361`), `r18` (`cos=0.550/0.449`), and `r39` (`cos=0.573/0.386`).
3. **Conservative foreign-noun / valence / hearsay filters suppressing genuine ambiguity (6 misses: `r15`, `r16`, `r25`, `r31`, `r36`, `r37`):**
   - `r25` (`"I finished sanding the woodwork project."`) was a literal `Multiple lessons fit` tie (`l1=0.854`, `l2=0.800`), but `hasForeignConcreteReferent` rejected `"woodwork"` as unfamiliar (`<0.46` token cosine to `walnut`/`cutting board`).
   - `r16` (`"I just heard back from the vet clinic."`) hit 2.10's `hearsayRe` (`heard ... from`) on both lessons.
   - `r15` (`"broken ice machine"` triggered `LESSON_NEG_VALENCE_RE` against `"I finished shutting it down."`), while `r31`, `r36`, and `r37` missed the `VERB_FRAMES` / `cosine >= 0.34` gate on terse bare anaphors (`"I finished it."`, `"I wrapped it up."`, `"That went well."`).
4. **Controller `factual()` hijacking `"Back to what I said..."` after successful resolution (`r23`, 1 miss):**
   - `clarify_212` asked the right contrast question on turn 1, survived the kettle interruption on turn 2, and `resolveFollowUp` resolved `l1` cleanly on turn 3 (`clr=resolved`), but passing the raw follow-up text `"Back to what I said, ..."` into `ChatController210.reply` triggered `factual()`'s `resumeRe` ahead of `canUsePersonal`, returning `"I don't have a confirmed next step in this chat."`
5. **Interruption-scoped `"Never mind"` & surface NP truncation (`r28`, `r11`, `r24`):**
   - In `r28`, the second interruption `"Never mind, false alarm — it was just my watch chime."` was cancelling the user's *earlier oven-timer interruption*, not the pending clarification, but triggered `abstained_unmatched`.
   - In `r24`, 2.10's `Number changed` vetoed `l1` (`ten-minute`), letting `l2` (`0.836`) resolve directly on turn 1 without clarifying.
   - In `r11` (which still passed and resolved `l1`), the 4-word NP window truncated `"the final chapter of my debut mystery novel"` to `"the final chapter of your"` before `"or"`, showing that trailing prepositions/possessives should be trimmed in future contrast-label extraction.

## 4. Runtime Footprint and Limitations

- **Compute & memory:** Frozen MiniLM encoder `30,860,243` bytes, frozen `PairWeights` `723` params (`0` newly trained). Cold MiniLM encoding + full 4-policy evaluation of all 72 dialogues (`reserve212.json` + `dev212.json`) took `17.3 s` on single-core Node.js 24 CPU (`14.6 s` encoding/cache build + `2.7 s` evaluation; cached re-verification takes `< 3 s`; peak RSS `417.5 MB`).
- **Key limitations that could change conclusions:**
  1. *Synthetic blinded dialogues:* While independently authored across 60 fresh everyday domains with zero peeking, dialogues are clean single-sentence turns rather than noisy multi-sentence human chat logs.
  2. *Inherited 2.9 PairWeights overlap penalty:* Because 2.12 intentionally froze 2.9's weights and 2.10's matcher, single-turn paraphrase recall on `unambiguous` was only `1/10`, and high-cosine overlapping prefixes (`r40`: `cos=0.897/0.746`) were suppressed by the pair MLP's overlap penalty. A follow-up decoupling overlapping-domain ambiguity detection from the pair MLP score (using MiniLM cosine + unvetoed status directly) and passing resolved clarifications through a dedicated non-`factual()` controller path would address the majority of misses on a future fresh reserve.
  3. *Two-candidate scope:* The contrast extractor currently contrasts the top 2 competing lessons; scaling to 3+ simultaneously competing lessons in the same domain remains open.
