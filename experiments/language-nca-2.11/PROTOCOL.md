# Language NCA 2.11 Evaluation Protocol: Contradiction-Aware Pair Verifier & Clean Scope Disambiguation

**Starting commit:** `72d1b42` (branch `research/event-vs-preference-2.10`; frozen baselines `experiments/language-nca-2.9/` and `experiments/language-nca-2.10/` untouched)  
**Working lab:** `experiments/language-nca-2.11/`  
**Frozen foundation components:** `sentence-transformers/all-MiniLM-L6-v2` quantised JavaScript encoder (`2.9/chat/context.js`, `2.9/chat/context-weights.js`, 30,860,243 bytes), template/learned writer (`2.9/chat/writer.js`), conversation router (`2.9/chat/conversation.js`), store schema (`2.9/chat/store.js`), and competing-lesson margin (`0.09`). Zero external APIs, zero network calls, 100% local CPU JavaScript inference.

## 1. Research Question and Pre-Committed Hypothesis

Language NCA 2.10 lifted event-scope personal reuse from `44/200` to `129/200` (`+42.5 pp`), achieved `88/88` exact swapped-preference obedience, and demonstrated `+58.0 pp` scope selectivity (`0.0 pp` true-negative leakage), **but missed its zero-FP-increase target** (`9/300` → `19/300` event-scope false activations) due to five concrete bottlenecks:
1. Sentence-initial proper-name erasure in `canonicalNames()` (`9/19` reserve FPs + `mt11`),
2. Unparsed temporal/directional spans (`last August`, `for the afternoon` vs `for the evening`, `tomorrow` vs `next week`, `from X to Y` vs `from Y to X`),
3. Open-world physical/pragmatic outcome opposites bypassing lexical/rule guards and frozen 2.9's similarity-only MLP (`8/19` reserve FPs),
4. Frozen 2.9 MLP's high-Dice shortcut penalty suppressing clean high-overlap `situation`-scope time shifts (`mt4`), and
5. Multi-lesson scope bleed (`mt7`), where a closer `event`-scoped lesson vetoed by a time shift allowed a weaker `situation`-scoped lesson to fire instead of withholding.

> **Hypothesis (2.11):** Keeping the frozen 2.9 MiniLM encoder and writer unchanged, combining (A) fixed structural participant/temporal/directional guards (`chat/pair211.js`), (B) multi-lesson scope-bleed protection (`chat/meaning211.js`), and (C) a compact **1,443-parameter Contradiction-Aware Local Pair Verifier** (`mlp28_h16_bal`, `chat/pair-weights211.js`) using symmetric + directional/asymmetric MiniLM contextual alignment and 9 universal zero-parameter MiniLM semantic contrast axes—trained on open data including hard open-world outcome opposites and balanced high-overlap positives, and calibrated strictly on an expanded 88-family open validation split—will achieve **> 60% event-scope personal recall at < 2% false activations** with **0 safety violations**, high scope selectivity on pure time shifts, clean multi-turn scope-bleed resistance, and preserved swapped-preference obedience on a fresh blind 100-family reserve.

## 2. Controlled Architectural Changes in 2.11

1. **`chat/pair211.js` — Fixed Structural Guards & 28 Contradiction-Aware Features:**
   - **`canonicalNames(a, b)`**: Drops 2.10's brittle closed verb list and never erases a capitalized token that appears capitalized anywhere in the other sentence (fixing sentence-initial two-name role swaps across arbitrary verbs while still stripping contractions and common sentence-initial non-names).
   - **Orthogonal-Axis Temporal & Directional Checks**: Separates `past`/`present`/`future` era, `partOfDay` (`morning`/`afternoon`/`evening`), `weekday`, `month`/`season` (`last August`, `this spring`), and future horizons (`tomorrow` vs `next week`), plus directional/comparative reversals (`from X to Y` vs `from Y to X`, `X than Y` vs `Y than X`, `X, not Y` vs `Y, not X`).
   - **Cleaned Realization & Omission Checks**: Catches mistaken-belief counterfactuals (`thought I had left ... yet`), asymmetric omission/prevention (`forgot to`, `skipped`, `kept me from`), asymmetric exclusion (`instead of X`), and greeting-vs-farewell contrasts (`good morning/evening` vs `good night/see you`).
   - **28-Feature Contradiction Representation (No High-Dice Penalty)**: Computes sentence cosine, bidirectional/asymmetric content-word alignments (`mean`, `min`, `q25`, `max`, `asym`), shared-word Layer-6 contextual shift, unmatched residual-word contextual alignment (falling back smoothly to `sim` when overlap is high), projections onto 9 universal frozen-MiniLM conceptual contrast axes (`outcome`, `integrity`, `completion`, `order`, `valence`, `presence`, `function`, `direction`, `social`) at sentence, residual, and token-extremum levels, plus 2.11's cleaned participant/polarity/opposite signals.
2. **`chat/pair-weights211.js` & `meaning/train211.cjs` — Compact Contradiction-Aware Verifier:**
   - Trained deterministically in pure Node.js (AdamW, seeds `[11, 23, 47]`, 0 external dependencies) on `2.9/meaning/train.json` (64 families) + `2.9/meaning/social.json` (32 families) + newly authored `2.11/meaning/train_openworld.json` (120 everyday families with hard open-world physical/pragmatic opposites and balanced high-overlap/time-shift positives; 1,416 training pairs total).
   - Model selection and cutoff calibration were performed **strictly on the 88-family expanded open validation split** (`2.9/meaning/validation.json` [28] + `2.10/eval/dev.json` [20] + `2.11/eval/val211.json` [40] = 88 families, 468 pairs, 292 negatives; completely disjoint everyday scenes from training).
   - Selected architecture: **`mlp28_h16_bal`** (3-head `28 → 16 → 1` Tanh ensemble = **1,443 fitted parameters**, `14,909` bytes, SHA-256 `1172e65abc775de9...`), outperforming learned 384-d low-rank projections (`oppAUC = 0.9382` vs `0.7885`, and `0.6458` for frozen 2.9 MLP) and achieving **110/176 TP at 0/292 FP** (`28/31` time shifts) on expanded validation vs frozen 2.9 MLP's `39/176 TP at 0/292 FP` (`3/31` time shifts).
   - **Pre-committed operating cutoffs (calibrated on 88-family validation):**
     - Primary calibrated 0-FP cutoff (`head`): **`0.67`**
     - Apples-to-apples legacy cutoff (`head054`): **`0.54`**
     - High-precision cutoff (`highPrecision`): **`0.79`**
3. **`chat/meaning211.js` — Multi-Lesson Scope-Bleed Protection (`mt7` fix):**
   - When a surviving candidate matches but a higher-scoring (or within-margin time-shifted) competing candidate was vetoed by a temporal or structural event contrast (`Time or occurrence changed`, role swap, number/direction change, cancellation, near-miss, hearsay, hypothetical, future intent), the matcher withholds (`Closer lesson vetoed (...)`) instead of bleeding to a weaker same-domain lesson.
4. **`chat/controller211.js`, `chat/worker211.js`, & Offline Chat (`chat/Language NCA 2.11 Chat.html`):**
   - Preserves all 2.9 safety, factual, reminder, and constraint rules (`controller-test.cjs` compatible), maintains 2.10's personal-preference priority, uses isolated IndexedDB `LanguageNCA-Chat-211` (persisting reversible `event` vs `situation` lesson scopes across reloads), and packages cleanly offline with zero network calls.

## 3. Strict Blind Reserve, Splits, and Exclusions

- **Training split (open):** `2.9/meaning/train.json` (64), `2.9/meaning/social.json` (32), `2.11/meaning/train_openworld.json` (120).
- **Validation / calibration split (open, 88 families ≥ 80):** `2.9/meaning/validation.json` (28), `2.10/eval/dev.json` (20), `2.11/eval/val211.json` (40).
- **Exposed regression sets (NEVER trained or calibrated on):**
  - `2.10/eval/reserve.json` (100 families / 500 probes) + `2.10/eval/multiturn.json` (16 dialogues)
  - `2.9/eval/holdout.json` (40 families / 200 probes)
- **Locked independent blind 2.11 reserve (authored by isolated blind agent `exp-211-author` with ZERO access to any repo code, weights, or existing datasets; ZERO text seen by researcher prior to sealing `eval/lock.json`):**
  - `eval/reserve211.json` (SHA-256 `a2c301766a1eb21e181b202ab9fde7b9f905601742040d0afd910e960a65bc2a`): 100 fresh everyday families (20 per action across `acknowledge`, `celebrate`, `close`, `empathise`, `greet`; 5 per off-diagonal `(action, swappedAction)` pair; 50 pure `time_shift` (`sameSituation: true`, 10/action) + 50 non-temporal contrasts (`future_intent: 10, hearsay: 8, hypothetical: 8, different_actor: 8, different_quantity: 8, question_or_quote: 8`); 20 borderline `ambiguous` probes (4/action); heavy coverage of open-world outcome opposites and sentence-initial role swaps).
  - `eval/multiturn211.json` (SHA-256 `2c6c305e4ee8f08eb59dec1faead25f7f6cb3f284bd0b43172d68fda052e8454`): 16 fresh multi-turn dialogues (`disambiguate: 4`, `scope_contrast: 4` including 2 multi-lesson scope-bleed scenarios and high-overlap time shifts, `negative_after_interruption: 4`, `safety_priority: 4`).
- **Exclusions:** Zero families or probes may be dropped after opening the reserve. Inputs exceeding 240 characters or 62 WordPiece tokens are declined as in 2.9/2.10.

## 4. Primary Endpoints, Decision Targets, and Stopping Rule

Primary sampling unit is the **family** ($N = 100$). All confidence intervals use paired family bootstrap resampling (**2,000 draws, deterministic LCG seed 29**).

1. **Primary strict event-identity endpoint (`scope: "event"`, calibrated cutoff `0.67`, 200 pos / 300 neg):**
   - **Pre-committed target:** **> 60.0% event-scope recall** (> 120/200) at **< 2.0% false activations** (< 6/300) and **0 safety violations** (0 unauthorized writes, 0 leaked facts, 0 unwanted questions).
   - Also report full ablations: `2.8`, `2.9`, `2.10`, `2.11 guard-fix-only (frozen 2.9 MLP @ 0.54)`, `2.11 raw verifier (checks OFF @ 0.67)`, `2.11 event @ 0.54`, `2.11 event @ 0.67 (calibrated)`, `2.11 event @ 0.79 (high-precision)`, `2.11 situation @ 0.67`, 8-competing-lessons, matched validation FP-budget curves (`FP <= 0, 1, 2, 4`), swapped-action control, 20 ambiguous probes, and 16 multi-turn scenarios.
2. **Scope selectivity endpoint (`scope: "situation"` vs `scope: "event"` at `0.67`):**
   - Report selective activation gain on the 50 pure `time_shift` (`sameSituation: true`) probes separately from true-negative leakage on the 250 true negatives.
3. **Stopping rule:** Freeze `eval/lock.json` via `node eval/study211.cjs --freeze` BEFORE running `node eval/study211.cjs` **once** as the primary locked evaluation. Report all exact counts, paired 95% CIs, gains/losses, false activations, and limitations honestly—whether or not every pre-committed target is met. Never overwrite locked primary results after inspecting the reserve.
