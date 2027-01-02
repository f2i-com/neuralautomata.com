# Language NCA 2.13 Evaluation Protocol: Scalable Continual Retention & Indexed Shortlist Retrieval (1 → 1,000 Lessons)

**Starting commit:** `72d1b42287b6b2106d6eaa384e273562d21523fa` (frozen `experiments/language-nca-2.9/` and `experiments/language-nca-2.10/` untouched)  
**Working lab:** `experiments/language-nca-2.13/`  
**Frozen components:** `sentence-transformers/all-MiniLM-L6-v2` quantised JavaScript encoder (`2.9/chat/context.js`, `2.9/chat/context-weights.js`, 30,860,243 bytes), 723-parameter 3-head pair MLP (`2.9/chat/pair-weights.js`), operating cutoff `0.54`, competing-lesson margin `0.09`, 2.9 online ridge learner (`2.9/chat/continual.js`, 512 features, $\lambda = 0.025$), 2.10 comparative event/preference guard (`2.10/chat/pair210.js`), 2.10 personal-preference controller (`2.10/chat/controller210.js`), template writer (`2.9/chat/writer.js`), and conversation router (`2.9/chat/conversation.js`). **Zero new neural weights are trained and zero external APIs are used.**

## 1. Research Questions and Hypotheses

1. **Scalable Retention across the 12 → 13 Cliff up to 1,000 Lessons (`chat/index213.js`, `chat/meaning213.js`):**
   > *In 2.9 and 2.10, `ChatMeaning.select` scans only `active.slice(-12)` (so lesson #1 vanishes from semantic retrieval at lesson #13), while the 512-d online ridge readout degrades as arbitrary personal lessons accumulate toward 1,000, and naively running 2.9's uncalibrated pair MLP over 1,000 lessons causes extreme-value distractor collisions and false activations. Can a compact, local, reversible **two-stage indexed shortlist** (quantised Int8 normalized 384-d MiniLM sentence-vector slab + lexical inverted bucket → top-$K$ shortlist → 2.10 comparative guard + frozen pair MLP + cosine floor & cosine-anchored margin) retain the earliest lessons and transfer to unseen paraphrases from 1 to 1,000 lessons without forgetting, without latency blowup, and without accumulating false activations?*
2. **Contrastive Negative-Memory Boundary & Correction Locality (`chat/meaning213.js`, `chat/worker213.js`):**
   > *Extending 2.9's `transfer.json` finding (where adding 1 → 3 → 5 positive wording examples pushed false uses from 2 → 3 → 5), does pairing each positive wording example with a reviewed negative foil in a strictly **lesson-scoped contrastive negative-memory index** preserve unseen paraphrase transfer while suppressing unseen negative foils—and keep corrections strictly local so fixing lesson A causes zero collateral damage on sibling lessons B..Z?*
3. **Local Reversibility & Complete Forgetting (`chat/index213.js`, `chat/worker213.js`):**
   > *Do O(1) add, edit (`changeLesson`), `undo`, `removeMeaning`, restart rebuild, and `forgetLesson` (with swap-with-last compaction and explicit zero-fill scrubbing) leave strictly zero leftover ghosts and match a clean control that never saw the deleted lessons?*

## 2. Splits, Strict Blindness, and Exclusions

- **Open development & calibration sets (used exclusively before locking; never reported as blind):**
  - `experiments/language-nca-2.9/meaning/validation.json` (28 families; used to calibrate the semantic cosine floor `minCosine = 0.58`, matching the open validation positive 10th percentile `0.588` at 0 validation FP).
  - `experiments/language-nca-2.13/eval/dev_retention.json` (15 everyday families, 75 strings; used to diagnose scale-induced uncalibrated MLP distractor collisions at N = 975 and verify cosine-anchored ranking).
  - `experiments/language-nca-2.13/eval/dev_feedback.json` (10 everyday families, 130 strings; used to verify paired positive+negative contrastive cosine margin).
  - `experiments/language-nca-2.9/eval/transfer.json` (16 families; exposed regression reference only).
- **Deterministic realistic background distractor pool (`eval/distractors.json`):**
  - 960 diverse, unique everyday conversational lessons balanced across all 5 actions (192 each across `acknowledge`, `celebrate`, `close`, `empathise`, `greet`), generated deterministically by `eval/build_distractors.cjs` across 12 natural syntactic frames per action and 24+ everyday life domains, verified to have **zero** normalized string overlap with either blind dataset.
  - SHA-256: `a743888176bcb8795107fbd2d24ad7650bd36bf54976ba4becc2e7cf48d53282`
- **Locked independent blind probe benchmarks (authored by an isolated blind agent `exp-213-author` with zero access to any repository files or code; text withheld from the researcher and sealed in `eval/lock.json` prior to evaluation):**
  - `eval/blind_retention.json` (SHA-256 `4c371a837e91fffb3ce28669855fe68d5705c2ea902e41c864c73636c80d600d`): **40** fresh everyday target lesson families (8 per action × 5 foil types: `opposite_outcome`, `negation_or_cancelled`, `different_participant`, `different_quantity_or_detail`, `time_or_hypothetical_or_hearsay`; 200 unique strings). Combined with the 960 background distractors, total active pool reaches **1,000 lessons** (200 per action).
  - `eval/blind_feedback.json` (SHA-256 `69b2154d5a2decfc1ff39b97a038cde64348e7c6b347322201207ac93095987a`): **25** fresh everyday boundary families (5 per action across `detail_swap`, `status_shift`, `location_or_context`, `reason_or_trigger`; 325 unique strings), each supplying 1 anchor `lesson`, 4 `posExamples`, 4 paired `negExamples`, 2 unseen `testPos`, and 2 unseen `testFoil` using novel swapped details absent from `negExamples`, plus 4 distinct-action adjacent-domain pairs and 1 distinct-action trio to stress-test correction locality.
- **Exclusions:** No blind families or probes may be dropped after opening. Inputs over 240 characters or 62 WordPiece tokens are declined as in 2.9.

## 3. Fixed Pre-Committed Hyperparameters

All hyperparameters were fixed exclusively from frozen 2.9/2.10 and open validation/dev prior to sealing `eval/lock.json`:
- Pair MLP operating cutoff: `cutoff = 0.54` (frozen 2.9/2.10)
- Competing-lesson & contrastive negative margin: `margin = 0.09` (frozen 2.9/2.10)
- Stage-1 shortlist size: `K = 16` (`kDense = 12` primary dense Int8 slots + `lexSlots = 4` lexical-hybrid inverted-bucket slots, backfilled from dense)
- Stage-2 semantic cosine floor: `minCosine = 0.58` (open 2.9 validation p10 = `0.588`)
- Stage-2 cosine-anchored ranking score: `rankScore = 0.5 * mlpScore + 0.5 * posCosine`, with competing-lesson ambiguity flag `next.match && rankGap < 0.09 && cosGap < 0.08`
- Stage-2 per-lesson contrastive negative-memory rule (when `negCount > 0`): withhold if exact match to rejected example, OR `negCosine >= 0.50 && (posCosine - negCosine) < 0.09`, OR `negative >= 0.54 && (posRank - negRank) < 0.09 && (posCosine - negCosine) < 0.12` (skipping opposite-realization structural vetoes so an opposite-outcome negative foil cannot suppress a valid positive).
- Per-lesson reviewed example caps: up to 6 positive + 6 negative examples (`12` total, bounded and reversible).

## 4. Controlled Strategies, Studies, and Ablations

1. **Study 1A — Main 1 → 1,000 Continual Retention Benchmark (3 insertion orders × 7 checkpoints `1, 8, 12, 13, 50, 300, 1,000`):**
   - Compare 5 strategies on identical active lesson streams (`order_a`, `order_b`, `order_c`; 40 blind targets placed at earliest slots `1..40` in 3 distinct permutations followed by 960 distractors in 3 distinct permutations):
     1. `raw_ridge`: 2.9 online ridge (`Continual.gated`) alone
     2. `exact_recovery`: online ridge + `ChatContrast` + exact-text `protect`
     3. `recent_12`: 2.9/2.10 semantic window (`active.slice(-12)`) + `protect`
     4. `full_scan`: exhaustive semantic scan over all $N$ active lessons using the identical Stage-2 scorer (`minCosine = 0.58`, cosine-anchored) + `protect`
     5. `shortlist_213`: two-stage `Index213` Int8 + lexical shortlist ($K = 16$) → identical Stage-2 scorer + `protect`
   - Plus explicit ablation `full_scan_uncalibrated` (exhaustive scan using raw uncalibrated 2.9/2.10 Stage-2 with `minCosine = 0, cosineAnchored = false`) to quantify scale-induced distractor interference at $N = 1,000$.
2. **Study 1B — Dedicated 40-Family × 3-Order Earliest-Lesson (`#1`) 12 → 13 Cliff Probe:**
   - Place each of the 40 blind target families at slot `#1` across 3 distractor orders (120 trajectories per checkpoint) at $N = 1, 8, 12, 13$ to obtain full 40-family paired bootstrap CIs right across the `12 → 13` cliff.
3. **Study 1C — All-1,000 Online Ridge Capacity & Arbitrary Personal-Label Retention Stress Test:**
   - Measure raw ridge argmax, gated ridge, exact-text rescued, and `shortlist_213` paraphrase retention across all 1,000 lessons × 3 orders (3,000 probes, split into Earliest 200 / Middle 600 / Latest 200) under both natural everyday labels and deterministic arbitrary personal-preference labels (extending 2.8 `retention/REPORT.md`).
4. **Study 1D — Shortlist Size $K$ (`4, 8, 12, 16, 24, 32`), Dense-Only vs. Hybrid, and Cold-LRU Latency Ablations at $N = 1,000$.**
5. **Study 2A & 2B — Positive-Only (`1 → 3 → 5`) vs. Paired Positive + Negative (`1+0 → 3+2 → 5+4`) Teaching & Correction Locality:**
   - Evaluated on all 25 blind feedback families (50 unseen `testPos`, 50 unseen `testFoil`) both in isolation and inside a live 300-lesson `Index213` active pool, plus 25-family sequential correction-locality sweep measuring collateral damage on the 24 sibling lessons $B \dots Z$ (comparing 2.13 lesson-scoped negative index vs. an unscoped global negative-pool ablation).
6. **Study 3 — Undo, Restart Rebuild & Complete `forgetLesson` Zero-Ghost Audit:**
   - Verified both via stateful `start213` `ChatStore` dispatch and at $N = 1,000$ (deleting lessons #1, #500, #1,000), checking exact canonical audit digest & `Continual` weight matrix equality against a clean never-seen control, zero non-zero vacated Int8 slab bytes, and zero post-deletion ghost citations.

## 5. Primary Endpoints, Uncertainty, and Stopping Rule

- Primary sampling units are the independent blind **families** ($N = 40$ for Retention; $N = 25$ for Feedback & Locality).
- All confidence intervals use paired family bootstrap resampling (**2,000 draws, deterministic LCG seed 213**).
- Report exact counts, candidate recall, conditional ranking accuracy when present, end-to-end correct-source recall (exact & paraphrase), wrong-source activations, unseen negative false activations, raw vs. rescued actions, forgetting rates (prior successes lost), correction-locality collateral damage, exact index byte footprint at $N = 1,000$, and median / p95 query latency at every checkpoint.
- **Stopping rule:** Seal `eval/lock.json` via `node eval/study213.cjs --lock` before running the blind evaluation; run `node eval/study213.cjs` **once** as the primary locked evaluation and report all exact numbers transparently regardless of outcome. Any post-inspection change must be clearly labelled as a separate retest and must never overwrite locked primary results.
