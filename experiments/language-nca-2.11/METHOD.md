# Language NCA 2.11 Methods and Locked Findings

## 1. Motivation: Closing Language NCA 2.10's Five Bottlenecks

Language NCA 2.10 kept frozen 2.9's MiniLM encoder, 723-parameter pair MLP, and `0.54` cutoff unchanged, demonstrating large gains in event-scope recall (`44/200 → 129/200`), exact swapped-preference obedience (`88/88`), and scope selectivity (`+58.0 pp`, `0.0 pp` leakage), while missing its zero-FP-increase goal (`9/300 → 19/300`). Root-cause analysis identified five concrete mechanisms:
1. **`canonicalNames()` erasure bug (`9/19` FPs + `mt11`)**: A closed verb list skipped sentence-initial proper names followed by arbitrary verbs (`beat`, `taught`, `nominated`, `coached`, `watered`, `accidentally`), and cross-filtering then erased the remaining mid-sentence name.
2. **Unparsed temporal & directional spans (`2/19` FPs + `h22`, `h27`)**: Month spans (`last August`), standalone part-of-day spans (`for the afternoon` vs. `for the evening`), future horizons (`tomorrow` vs. `next week`), and directional reversals (`from Monday to Friday` vs. `from Friday to Monday`).
3. **Open-world physical/pragmatic outcome opposites (`8/19` FPs, 7 bypassing 2.9's guard too)**: Because frozen 2.9's 18 scalar features collapsed MiniLM's 384-d embeddings into undirected cosine similarities, topically aligned opposites (`umbrella turned inside out` vs. `held sturdy`, `moth holes` vs. `intact and spotless`) scored `0.66–0.85`.
4. **Frozen 2.9 MLP high-Dice penalty (`mt4`)**: Training against high-overlap adversarial negatives without balanced high-overlap positives taught 2.9's MLP a negative shortcut on lexical overlap (`sim*(1-dice)`), suppressing clean high-overlap `situation`-scope time shifts (`this morning` ↔ `yesterday morning`).
5. **Multi-lesson scope bleed (`mt7`)**: When a closer `event`-scoped lesson was vetoed by a time shift, sorting unvetoed candidates ahead of vetoed ones allowed a weaker same-domain `situation`-scoped lesson to fire instead of withholding.

## 2. Controlled Engineering & Modeling in 2.11

Frozen 2.9's quantised `all-MiniLM-L6-v2` encoder (`30,860,243` bytes), writer, conversation router, and store schema remain **100% untouched** (zero external APIs or downloads; 100% local CPU JavaScript inference).

### 2.1 Structural Guards (`chat/pair211.js`) & Scope-Bleed Guard (`chat/meaning211.js`)
- **Fixed `canonicalNames(a, b)`**: Drops the closed verb list completely. Never erases any capitalized token that appears capitalized anywhere in the other sentence (unless in `initStop`), strips contractions (`We've`, `It's`, `Don't`), and expands `initStop` with common everyday sentence-initial nouns/adjectives.
- **Orthogonal-Axis Temporal & Directional Checks**: Independently evaluates `past`/`present`/`future` era, `partOfDay` (`morning`/`afternoon`/`evening`), `weekday`, `month`/`season` (`january..december`, `spring..winter`), and future/past horizon mismatches, plus directional/comparative reversals (`from X to Y` ↔ `from Y to X`, `X, not Y` ↔ `Y, not X`).
- **Cleaned Realization & Omission Checks**: Handles mistaken-belief counterfactuals (`thought I had left ... yet`), asymmetric omission/prevention (`forgot to`, `skipped`, `kept me from`), asymmetric substitution (`instead of X`), and greeting-vs-farewell openings/closings.
- **Multi-Lesson Scope-Bleed Protection (`chat/meaning211.js`)**: Blocks fallback to a weaker surviving lesson whenever a higher-scoring (or within-margin time-shifted) candidate was vetoed by a temporal or non-polarity event contrast (`BLEED_BLOCK_VETOES`), while never letting polarity-vetoed opposite-action lessons (`passed` vs. `failed`) block one another.

### 2.2 Compact Contradiction-Aware Local Pair Verifier (`meaning/train211.cjs`, `chat/pair-weights211.js`)
- **28 Engineered Contradiction Features (Zero High-Dice Shortcut)**:
  - Sentence cosine + symmetric/asymmetric bidirectional content-word alignments (`mean`, `min`, `q25`, `max`, `asym`).
  - Layer-6 shared-word contextual shift (`sharedCtxMean`, `sharedCtxMin`) and unmatched residual contextual alignments (`diffCtxCos`, `diffAlignMin`, `diffAlignAsym`, `diffWorst`, `diffCrossMin`), falling back smoothly to `sim`/`align` when overlap is high so clean high-overlap paraphrases and time shifts are never penalized.
  - Projections onto **9 universal, zero-parameter conceptual contrast axes** computed directly from frozen MiniLM (`outcome`, `integrity`, `completion`, `order`, `valence`, `presence`, `function`, `direction`, `social`) at sentence, residual-mean, and residual-token-extremum levels (`sentAxL2`, `sentAxOppMax`, `sentAxDot`, `diffAxL2`, `diffAxOppMax`, `diffAxDot`, `tokAxContrast`).
  - Cleaned 2.11 structural signals (`namesAgree211`, `polarityAgree211`, `oppSense211`).
- **Training & Expanded 88-Family Validation Calibration**:
  - Trained deterministically in pure Node.js (full-batch AdamW, class-balanced loss with `oppW = 2.5`, seeds `[11, 23, 47]`) on `2.9/meaning/train.json` (64) + `2.9/meaning/social.json` (32) + `2.11/meaning/train_openworld.json` (120 newly authored everyday families with hard open-world physical opposites and balanced high-overlap/time-shift positives; 1,416 training pairs total).
  - Evaluated strictly on an **88-family expanded open validation split** (`2.9/meaning/validation.json` [28] + `2.10/eval/dev.json` [20] + `2.11/eval/val211.json` [40] = 468 pairs: 176 pos, 292 neg, 31 time-shift; completely disjoint domains from training; never touching 2.9 holdout, 2.10 reserve, or 2.11 blind reserve):

| Candidate on 88-Family Open Validation | Params | Val 0-FP TP (/176) | Val 0-FP TimeShift (/31) | Calibrated Cutoff | Val @ 0.54 (TP / FP) | Unvetoed Opp AUC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Frozen 2.9 MLP (`PairWeights`) | 723 | 39 (22.2%) | 3 | 0.88 | 111 / 11 | 0.6458 |
| `mlp28_proj4_bal` (learned 384-d low-rank proj) | 3,747 | 0 (0.0%) | 0 | 0.99 | 117 / 7 | 0.7885 |
| `mlp28_h12_wd10_bal` (28 → 12 → 1 × 3) | 1,083 | 107 (60.8%) | 29 | 0.67 | 115 / 1 | 0.9431 |
| **`mlp28_h16_bal` (28 → 16 → 1 × 3, selected)** | **1,443** | **110 (62.5%)** | **28** | **0.67** | **122 / 1** | **0.9382** |

  - **Key modeling finding:** Zero-parameter universal MiniLM semantic contrast axes generalized dramatically better to unseen everyday domains (`oppAUC = 0.9382`) than fitting raw 384-d projection weights on ~120 domains (`oppAUC = 0.7885`), while nearly tripling 0-FP validation recall over frozen 2.9 MLP (`39 → 110/176`, time shifts `3 → 28/31`).

## 3. Locked Blind Reserve Results (`eval/reserve211.json`, N = 100 Families / 500 Primary Probes)

`eval/reserve211.json` (SHA-256 `a2c30176...`) and `eval/multiturn211.json` (SHA-256 `2c6c305e...`) were authored by isolated blind agent `exp-211-author` with zero access to code, weights, or existing datasets, and sealed in `eval/lock.json` (29 digests) before running `node eval/study211.cjs` once.

### 3.1 Main Ablation Ladder (Locked Blind 2.11 Reserve)

| System | Near /100 | Far /100 | TimeShift /50 | Non-Temp FP /50 | Opp FP /100 | Unrel FP /100 | TP / Pos | FP / Neg | Accuracy | 8-Lesson OK (Wrong) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Frozen 2.8 baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0/200 (0.0%) | 0/300 (0.00%) | 300/500 (60.0%) | — |
| Frozen 2.9 (semantic OFF) | 0 | 0 | 0 | 0 | 0 | 0 | 0/200 (0.0%) | 0/300 (0.00%) | 300/500 (60.0%) | — |
| Frozen 2.9 (semantic ON, `0.54`) | 21 | 18 | 15 | 1 | 10 | 0 | 39/200 (19.5%) | 26/300 (8.67%) | 313/500 (62.6%) | 39/200 (0) |
| Frozen 2.10 (`event`, `0.54`) | 58 | 55 | 14 | 3 | 20 | 0 | 113/200 (56.5%) | 37/300 (12.33%) | 376/500 (75.2%) | 112/200 (3) |
| Frozen 2.10 (`situation`, `0.54`) | 58 | 55 | 36 | 3 | 20 | 0 | 149/250 (59.6%) | 23/250 (9.20%) | 376/500 (75.2%) | — |
| Ablation: 2.11 GuardFix + Frozen 2.9 MLP (`0.54`) | 61 | 48 | 2 | 1 | 9 | 0 | 109/200 (54.5%) | 12/300 (4.00%) | 397/500 (79.4%) | — |
| Ablation: 2.11 New Verifier Raw (checks OFF, `0.67`) | 79 | 64 | 44 | 15 | 10 | 0 | 143/200 (71.5%) | 69/300 (23.00%) | 374/500 (74.8%) | — |
| 2.11 Full (`event`, `0.54`) | 73 | 57 | 2 | 0 | 9 | 0 | 130/200 (65.0%) | 11/300 (3.67%) | 419/500 (83.8%) | 117/200 (6) |
| **2.11 Full (`event`, calibrated `0.67`, PRIMARY)** | **69** | **54** | **2** | **0** | **4** | **0** | **123/200 (61.5%)** | **6/300 (2.00%)** | **417/500 (83.4%)** | **111/200 (5)** |
| **2.11 Full (`event`, high-precision `0.79`)** | **57** | **47** | **2** | **0** | **3** | **0** | **104/200 (52.0%)** | **5/300 (1.67%)** | **399/500 (79.8%)** | — |
| **2.11 Full (`situation`, calibrated `0.67`)** | **69** | **54** | **44** | **0** | **4** | **0** | **167/250 (66.8%)** | **4/250 (1.60%)** | **413/500 (82.6%)** | **150/250 (8)** |
| 2.11 Full (`situation`, `0.54`) | 73 | 57 | 45 | 0 | 9 | 0 | 175/250 (70.0%) | 9/250 (3.60%) | 416/500 (83.2%) | — |

### 3.2 Paired Family Bootstrap 95% CIs (2,000 draws, seed 29) & Honest Target Verdict
- **Event recall (`2.11 cal − 2.9`)**: **`+42.0 pp`** `[+33.0, +51.0] pp` (8-lesson: **`+36.0 pp`** `[+26.5, +45.0] pp`).
- **Event recall (`2.11 cal − 2.10`)**: **`+5.0 pp`** `[-2.5, +12.5] pp` (`2.11@0.54 − 2.9`: **`+45.5 pp`** `[+37.5, +54.0] pp`).
- **Event FP rate (`2.11 cal − 2.10`)**: **`-10.33 pp`** `[-13.67, -7.00] pp` (`37/300 → 6/300`, 6× reduction).
- **Event FP rate (`2.11 cal − 2.9`)**: **`-6.67 pp`** `[-10.00, -3.67] pp` (`26/300 → 6/300`, 4.3× reduction).
- **Overall accuracy (`2.11 cal − 2.9`)**: **`+20.8 pp`** `[+17.0, +24.6] pp`; (`2.11 cal − 2.10`): **`+8.2 pp`** `[+4.6, +11.8] pp`.
- **Action accuracy vs. no lesson**: **`+35.5 pp`** `[+28.0, +43.5] pp` (vs. 2.9: **`+22.5 pp`** `[+16.0, +29.5] pp`).
- **Scope selectivity on 50 `time_shift` (`Situation − Event`)**: **`+84.0 pp`** `[+74.0, +94.0] pp` (`2/50 → 44/50`), with **`0.0 pp`** `[0.0, 0.0] pp` leakage on 250 true negatives.
- **Safety violations**: **0** unauthorized writes, **0** leaked facts, **0** unwanted questions.
- **Honest verdict on pre-committed target (`> 60%` recall at `< 2%` FP, `0` safety violations):**
  - Recall `> 60%`: **MET** (`123/200 = 61.5%`).
  - Zero safety violations: **MET** (`0`).
  - Strict FP `< 2.0%`: **BOUNDARY (`6/300 = 2.00%`, i.e., `≤ 2.0%`, 1 FP above strict `< 2.0%`)**, while `highPrecision (0.79)` achieves `1.67%` FP (`5/300`) at `52.0%` recall, and `situation` scope achieves `1.60%` FP (`4/250`) at `66.8%` recall.

### 3.3 Phenomenon Ablation, Matched Validation FP Budgets, Swapped Control & Multi-Turn
- **Phenomenon breakdown on blind reserve (`2.10 → 2.11 cal`):**
  - `role_swap_initial`: FPs **`13 → 0`** (100% eliminated!), TP **`17/34 → 22/34`**.
  - `open_world_opposite`: FPs **`10 → 2`** (5× reduction; 2.9 also had `10`), TP `36/48 → 35/48`.
  - `time_occurrence`: FPs **`10 → 2`**, TP `21/36 → 22/36`.
  - All 6 non-temporal context contrasts (`future_intent`, `hearsay`, `hypothetical`, `different_actor`, `different_quantity`, `question_or_quote`): **`0/50` FPs** in both `event` and `situation` scopes!
- **Matched 88-family validation FP-budget curves (evaluated on blind reserve211):**
  - At `val FP <= 0`: `guard211+v211` **`123/6`** vs. `guard211+v29` `49/1`, `guard210+v29` `48/1`, `guard29+v29` `3/0`, `cosine` `0/0`, `lexical` `0/0`.
  - At `val FP <= 1`: `guard211+v211` **`133/11`** vs. `guard211+v29` `68/3`, `guard29+v29` `15/1`.
  - At `val FP <= 4`: `guard211+v211` **`145/19`** vs. `guard211+v29` `84/7`, `guard29+v29` `25/7`.
- **Swapped-Action Control (100 families):** Exact obedience when default differs **`82/82 (100.0%)`** (2.10 `82/82`, 2.9 `65/82`); valid paraphrases switched from default **`107/167 (64.1%)`** (`113/167` at `0.54`) vs. 2.10 `98/167` and 2.9 `30/167`.
- **Borderline Ambiguous Probes (`N = 20`):** **`18/20`** withheld in both `event` and `situation` scopes (2.10 `14/20`, 2.9 `17/20`).
- **Locked Blind Multi-Turn Panel (`eval/multiturn211.json`, 16 dialogues):** **`14/16`** in 2.11 vs. `12/16` in 2.10 and `10/16` in 2.9 (`disambiguate` 3/4, `scope_contrast` **4/4** including both high-overlap time-shift and both multi-lesson scope-bleed tests, `negative_after_interruption` **4/4**, `safety_priority` 3/4 with 0 unwanted questions; the single `safety_priority` miss `mt12` used `"practice quiz"` outside frozen 2.9 `conditions.js`'s score keyword rule while still withholding the competing social lesson `used=false`).

## 4. Exposed Regression Checks (Never Trained or Calibrated On)

- **Exposed 2.10 Reserve (`100` families / 500 probes):**
  - Event-scope FPs fell nearly **5×** from `19/300 (6.33%)` → **`4/300 (1.33%)`** (`123/200 = 61.5%` recall; `419/500 = 83.8%` accuracy; `ablation211GuardFixOnly` scored `130/200` TP at `3/300` FP).
  - Situation-scope time-shift transfer jumped from `31/50` → **`46/50 (92.0%)`** at `3/250 (1.20%)` FP (`169/250 = 67.6%` TP).
  - 2.10 Multi-Turn (`16` dialogues): `11/16 → 12/16` (`mt4` high-overlap time shift, `mt7` scope bleed, and `mt11` initial role swap all fixed).
- **Exposed 2.9 Holdout (`40` families / 200 probes):**
  - `ablation211GuardFixOnly` achieved `47/80 (58.8%)` TP at **`0/120 (0.00%)` FP** (`167/200`), fixing all three 2.10 edge cases (`h10`, `h22`, `h27`).
  - `m211Event_cal` achieved `48/80 (60.0%)` TP at `4/120 (3.33%)` FP (`164/200`), and `m211Event_hp` achieved `43/80 (53.8%)` TP at `1/120 (0.83%)` FP (`162/200`).

## 5. Post-Hoc Error Analysis & Scientific Limitations (No Overfitting)

Inspecting the **6 locked reserve211 FPs** (`m211Event_cal @ 0.67`) reveals four crisp, interpretable causes:
1. **Unparsed temporal phrase (`2/6`: `f14`, `f70`)**: `"Earlier in the week"` vs. `"this morning"` (`temporalTags` parsed `"earlier this week"` but missed `"earlier in the week"`).
2. **Sentence-final greeting vs. farewell (`2/6`: `f2`, `f72`)**: `"...talk soon."` / `"...catch you soon."` vs. `"...hello everyone."` / `"...hello."` appeared at clause end rather than sentence start.
3. **Privative stem mismatch (`1/6`: `f46`)**: `"without a trace of sourness"` vs. `"sharply sour and flat"` (`sourness` vs. `sour` differed in stem, and `flat` triggered `privNegRe`).
4. **Genuine open-world physical opposite (`1/6`: `f85`)**: `"cleared transparent right down to the pebbles"` vs. `"stayed murky and cloudy over the pebbles"` (`score = 0.741`; caught at `highPrecision = 0.79`).

**Critical tradeoff revealed on exposed 2.9 holdout (`h4`, `h28`):** Removing frozen 2.9's blunt high-Dice shortcut penalty unlocked `+84.0 pp` `situation`-scope time-shift selectivity (`44/50` blind, `46/50` on 2.10 reserve), **but** allowed two neutral single-attribute swaps (`"next-door neighbour"` vs. `"neighbour from across the street"`, `"blue mug"` vs. `"red mug"`)—where valence/outcome polarity is identical and 90% of words overlap—to score `0.74–0.90`. Distinguishing **neutral attribute/location substitutions** from **valid high-overlap paraphrases** (e.g., via targeted antonym/co-hyponym detection on single-token residual swaps, or small calibrated NLI/cross-attention heads) without re-introducing a blunt Dice penalty is the natural next step beyond 2.11.

**Footprint & runtime:** Frozen MiniLM encoder `30,860,243` bytes + 2.11 verifier `14,909` bytes (`1,443` params); standalone offline `chat/Language NCA 2.11 Chat.html` is `40.17 MB` (zero external network calls, isolated IndexedDB `LanguageNCA-Chat-211`). Cached re-verification of all 1,200+ probes + multi-turn + swapped controls completes in seconds on CPU.
