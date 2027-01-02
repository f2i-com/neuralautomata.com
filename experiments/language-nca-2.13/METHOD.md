# Language NCA 2.13 — Method, Locked Results & Error Audit

**Experiment:** Scalable Continual Retention & Indexed Shortlist Retrieval (1 → 1,000 Lessons)  
**Starting commit:** `72d1b42287b6b2106d6eaa384e273562d21523fa` (`research/event-vs-preference-2.10`)  
**Frozen baselines untouched:** `experiments/language-nca-2.9/` (143/143 release checksums verified) and `experiments/language-nca-2.10/` (locked digests verified).  
**Runtime environment:** Node.js `v24.21.0`, Python `3.9.6`, macOS `arm64` (`Apple M5 Pro`), 100% offline CPU execution, zero external APIs, zero new trained neural weights.

---

## 1. Architectural Design

Language NCA 2.9 and 2.10 suffer from three scaling bottlenecks as approved lessons accumulate from 1 toward 1,000:

1. **The `12 → 13` Recency Cliff (`chat/meaning.js`, `chat/meaning210.js`):** `select()` scans only `active.slice(-12)`. The instant lesson #13 is approved, lesson #1 drops completely out of semantic paraphrase retrieval (0% candidate recall), even though its exact text can still be rescued by `protect()`.
2. **Online Ridge Capacity Wall (`chat/continual.js`):** The 512-dimensional regularized online ridge readout ($\lambda = 0.025$) holds $D = 512$ features (`2,117,632 bytes` for $P$ and $W$). Once arbitrary personal lesson-to-action assignments exceed $D$, linear superposition causes raw and gated accuracy to degrade sharply (requiring exact-text rescue on 37.6% of lessons at $N = 1,000$, while providing poor paraphrase transfer and high foil false activations).
3. **Extreme-Value Scale Collapse & Latency Blowup of Naive Exhaustive Scan:** Naively running 2.9's frozen 723-parameter pair MLP (`PairWeights`, uncalibrated by design) over all $N = 1,000$ lessons is both slow (`160.9 ms` warm median / `~76.9 s` projected cold 80-slot LRU) and suffers severe interference: at $N = 1,000$, low-cosine distractors (`cosine ∈ [0.33, 0.56]`, low lexical overlap) receive spuriously high MLP scores (`0.68–0.95`) via `sim * (1 - dice)`, both triggering false activations on unrelated messages and vetoing/outranking true high-cosine paraphrases (`Multiple lessons fit`).

### Two-Stage Indexed Shortlist + Contrastive Negative-Memory Index (`chat/index213.js`, `chat/meaning213.js`, `chat/worker213.js`)

Using the frozen 2.9 `sentence-transformers/all-MiniLM-L6-v2` encoder (`384`-d normalized sentence vectors) and frozen 723-parameter pair MLP (`cutoff = 0.54`, `margin = 0.09`):

- **Stage 1 — Compact Reversible Index (`Index213`):**
  - **Flat Int8 Positive Vector Slab:** Each active lesson anchor (and each reviewed positive wording example, up to 6 per lesson) stores an L2-normalized 384-d MiniLM vector quantised symmetrically to `Int8Array(384)` plus one `Float32` scale (**388 bytes/vector**; max cosine error $< 0.015$). Scanning 1,000 vectors uses an 8×-unrolled integer dot loop over contiguous typed arrays with zero inner-loop allocations (`< 0.5 ms`).
  - **Lexical Inverted Bucket Index:** Content-word lemmas (`ChatContrast.words`) map `lemma → Set<lessonId>` for sparse Dice scoring over lexically overlapping lessons.
  - **O(1) Exact-Key Lookup:** `Map<Continual.key(phrase), lessonId>` provides O(1) exact-match lookup.
  - **Hybrid Top-$K$ Shortlist ($K = 16$):** Takes top `12` unique lessons by dense Int8 cosine plus up to `4` extra unique lessons ranked by `0.70 * denseSim + 0.30 * lexDice` (backfilled from dense to size $K$).
  - **O(1) Mutations & Zero-Ghost Deletion:** `upsertLesson` and `removeLesson` operate in O(1) via swap-with-last slab compaction, immediately removing exact-key entries and inverted-index postings (pruning empty buckets) and **explicitly zero-filling vacated Int8 bytes** so no residual vector bytes survive `forgetLesson` or `undo`.
- **Stage 2 — Scale-Calibrated Guard, Pair MLP & Lesson-Scoped Contrastive Negative Memory (`ChatMeaning213`):**
  - Runs 2.10's comparative guard (`ChatPair210.inspect`) and frozen 2.9 pair MLP (`cutoff = 0.54`) ONLY on the $K = 16$ shortlisted candidates (reducing Stage-2 work by 62.5× at $N = 1,000$).
  - **Semantic Cosine Floor (`minCosine = 0.58`):** Calibrated strictly on open `2.9/meaning/validation.json` (positive p10 = `0.588`, 0 validation FP), filtering out low-cosine distractor collisions at scale.
  - **Cosine-Anchored Ranking (`rankScore = 0.5 * mlpScore + 0.5 * posCosine`):** Ranks matched candidates without letting low-cosine/low-overlap MLP inflation outrank true high-cosine paraphrases; flags `Multiple lessons fit` when `next.match && rankGap < 0.09 && cosGap < 0.08`.
  - **Lesson-Scoped Contrastive Negative-Memory Index:** Each lesson may store up to 6 reviewed positive and 6 reviewed negative examples (`12` total) in a dedicated per-lesson negative Int8 slab and reversible sidecar (`LanguageNCA-Chat-213`). Negative examples are scored **strictly against their owning lesson** (never leaking to sibling lessons), skip opposite-realization structural vetoes so an opposite-outcome foil cannot suppress a valid positive, and withhold whenever a query matches a rejected example, fails the contrastive cosine margin (`negCosine >= 0.50 && posCosine - negCosine < 0.09`), or fails the rank margin (`negative >= 0.54 && posRank - negRank < 0.09 && posCosine - negCosine < 0.12`).

---

## 2. Pre-Registered Blind Lock & Data Integrity

Before running any evaluation on blind data, `eval/lock.json` sealed **21 SHA-256 digests** (`codeSig = 4ab268215d5ede82`), including `PROTOCOL.md`, all 2.13 runtime/eval modules, frozen 2.9/2.10 dependencies, `eval/distractors.json` (960 diverse everyday distractors, 192 per action, verified 0 overlap with blind sets), and two strictly blind datasets authored by isolated helper `exp-213-author` (killed immediately upon delivery):

- `eval/blind_retention.json` (`4c371a83...`): 40 everyday target families (8 per action × 5 foil types; 200 unique strings).
- `eval/blind_feedback.json` (`69b2154d...`): 25 everyday semantic-boundary families (5 per action; 325 unique strings; 4 pos + 4 paired neg teaching examples, 2 unseen `testPos`, 2 unseen novel-detail `testFoil` per family; 4 distinct-action adjacent-domain pairs + 1 distinct-action trio).

All locked code, protocol, and data remained unmodified after opening the blind sets once.

---

## 3. Locked Blind Results

### 3.1 Study 1A: 1 → 1,000 Continual Retention & Latency (3 Insertion Orders × 7 Checkpoints)

At **$N = 1,000$ active lessons** (40 blind target families buried at earliest slots `1..40` beneath 960 realistic distractors across 3 permuted orders = `120` exact probes, `240` unseen paraphrases, `240` unseen negatives; paired family bootstrap 95% CIs over 40 families, 2,000 draws, seed 213):

| Strategy | Cand Recall /240 | Cond Rank Acc | Exact /120 | Para Recall /240 (95% CI) | Wrong Src | Unseen FP /240 (Foil / Unrel) | Para Forgot | Median / p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `raw_ridge` (2.9) | 0 (0.0%) | 0.0% | 120 (100%) | 39 (16.25% [8.75, 23.75]) | 0 | 42 (42 / 0) [10.00, 23.75] | 24/63 (38.10%) | 0.74 / 0.78 |
| `exact_recovery` | 0 (0.0%) | 0.0% | 120 (100%) | 0 (0.00% [0.00, 0.00]) | 0 | 0 (0 / 0) [0.00, 0.00] | 0/0 (0.00%) | 1.65 / 1.84 |
| `recent_12` (2.9/2.10) | 0 (0.0%) | 0.0% | 120 (100%) | 0 (0.00% [0.00, 0.00]) | 0 | 0 (0 / 0) [0.00, 0.00] | 141/141 (100.00%) | 3.64 / 4.65 |
| `full_scan_uncalibrated` (ablation) | 240 (100.0%) | 35.0% | 120 (100%) | 84 (35.00% [25.00, 45.00]) | 6 | 42 (18 / 24) [10.00, 26.25] | 77/161 (47.83%) | 160.88 / 233.99 |
| `full_scan` (calibrated upper bound) | 240 (100.0%) | 56.25% | 120 (100%) | 135 (56.25% [46.25, 65.00]) | 0 | 18 (12 / 6) [2.50, 12.50] | 6/141 (4.26%) | 160.68 / 234.56 |
| **`shortlist_213` (K=16, ours)** | **240 (100.0%)** | **56.25%** | **120 (100%)** | **135 (56.25% [46.25, 65.00])** | **0** | **18 (12 / 6) [2.50, 12.50]** | **6/141 (4.26%)** | **4.64 / 5.90** |

**Paired 40-family bootstrap differences at $N = 1,000$:**
- `shortlist_213 − recent_12` paraphrase recall: **`+56.25 pp [+46.25, +65.00]`**
- `shortlist_213 − full_scan` paraphrase recall: **`0.00 pp [0.00, 0.00]`** (exact 100.0% decision parity across all 600 queries while **34.7× faster** median, **39.8× faster** p95!)
- `shortlist_213 − full_scan_uncalibrated` paraphrase recall: **`+21.25 pp [+11.25, +31.25]`**
- `shortlist_213 − full_scan_uncalibrated` negative FP rate: **`-10.00 pp [-20.00, -1.25]`** (cutting unrelated FPs by 75%, from `24/120` to `6/120`, and cutting paraphrase forgetting from `47.83%` to `4.26%`!)

**Full 7-checkpoint trajectory (pooled across 3 orders):**

| Active $N$ | Active Targets | `recent_12` Cand / Para | `shortlist_213` Cand / Para / FP | `full_scan` Para / FP | `full_scan_uncal` Para / FP | `shortlist_213` vs `full_scan` Med ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 3 | 100.0% / 50.0% | 100.0% / 50.0% / 1 | 50.0% / 1 | 66.7% / 1 | 0.23 vs 0.22 |
| 8 | 24 | 100.0% / 47.9% | 100.0% / 47.9% / 3 | 47.9% / 3 | 58.3% / 3 | 1.15 vs 1.17 |
| 12 | 36 | 100.0% / 52.8% | 100.0% / 52.8% / 4 | 52.8% / 4 | 62.5% / 5 | 1.65 vs 1.66 |
| **13** | **39** | **92.3% / 48.7%** *(3 lost!)* | **100.0% / 52.6% / 4** *(0 lost)* | **52.6% / 4** | **62.8% / 5** | **1.78 vs 1.81** |
| 50 | 120 | 5.0% / 2.9% *(95.0% lost)* | 100.0% / 57.9% / 13 | 57.9% / 13 | 61.7% / 35 | 2.68 vs 7.95 |
| 300 | 120 | 0.0% / 0.0% *(100% lost)* | 100.0% / 57.9% / 14 | 57.9% / 14 | 41.7% / 50 | 3.34 vs 48.42 |
| 1,000 | 120 | 0.0% / 0.0% *(100% lost)* | 100.0% / 56.3% / 18 | 56.3% / 18 | 35.0% / 42 | 4.64 vs 160.68 |

### 3.2 Study 1B: Dedicated Earliest-Lesson (`#1`) `12 → 13` Cliff Probe

Placing every one of the 40 blind target families at slot `#1` across 3 distractor orders (`120` trajectories / `240` paraphrases at each $N \in \{1, 8, 12, 13\}$):

- At **$N = 12$**: `recent_12`, `shortlist_213`, and `full_scan` all match identically: **`240/240 (100.0%)` candidate recall**, **`139/240 (57.92% [48.33, 66.67])` paraphrase recall**, `13/240 (5.42%)` FP.
- At **$N = 13$**:
  - `recent_12` drops instantaneously to **`0/240 (0.0%)` candidate recall** (`-100.00 pp [-100.0, -100.0]`) and **`0/240 (0.0%)` paraphrase recall** (`-57.92 pp [-66.67, -48.33]`), while still producing `2/240` distractor FPs!
  - `shortlist_213` stays completely unaffected: **`240/240 (100.0%)` candidate recall**, **`139/240 (57.92% [48.33, 66.67])` paraphrase recall** (**`+57.92 pp [+48.33, +66.67]`** over `recent_12`), exact parity with `full_scan`.

### 3.3 Study 1C: All-1,000 Online Ridge Capacity & Arbitrary Personal-Label Retention

Extending 2.8 `retention/REPORT.md` across all 1,000 lessons × 3 orders (`3,000` exact probes):

| Label Regime | Raw Ridge Argmax | Gated Ridge | Exact-Text Rescued (`protect`) | Final Exact | Earliest 200 Raw / Gated | `shortlist_213` Target Para | `recent_12` Target Para |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Natural everyday labels | 3,000/3,000 (100.0%) | 2,994/3,000 (99.80%) | 6 (0.20%) | 3,000/3,000 (100%) | 100.0% / 99.5% | 135/240 (56.25%) | 0/240 (0.0%) |
| **Arbitrary personal labels** | **2,515/3,000 (83.83%)** | **1,871/3,000 (62.37%)** | **1,129 (37.63%)** | **3,000/3,000 (100%)** | **84.17% / 61.67%** | **135/240 (56.25%)** | **0/240 (0.0%)** |

When personal preferences diverge from surface lexical tone ($N = 1,000 > D = 512$), gated ridge drops to `62.37%` (forcing `1,129` exact-text rescues), while `shortlist_213` preserves both `100%` exact recall and identical `56.25%` unseen paraphrase transfer because retrieval operates on fixed semantic vectors rather than superposed linear weights.

### 3.4 Study 1D: Memory Footprint, Shortlist-$K$ & Cold-LRU Ablations at $N = 1,000$

- **Exact `Index213` memory footprint at $N = 1,000$:**
  - `posVecBytes`: `388,000 B` (1,000 × 384 Int8 + 4-byte scale)
  - `lexicalIndexBytes`: `61,738 B` (2,516 unique lemmas, 11,929 postings)
  - `exactMapBytes`: `84,101 B`
  - **Pure index total: `533,839 B` (`521.3 KiB`, `533.8 B/lesson`)** (`637,560 B` including approved ledger metadata)
  - Compare: 2.9 online ridge `P + W` matrices = **`2,117,632 B` (`2.02 MiB`, 4.0× larger)**; `full_scan` cached Float32 per-token MiniLM embeddings = **`23,089,152 B` (`22.02 MiB`, 43.3× larger)**.
- **Shortlist-$K$ & Hybrid sweep at $N = 1,000$ (Order A, 80 paraphrases, 80 negatives):**
  - `K = 4 hybrid`: `79/80 (98.75%)` cand, `45/80 (56.25%)` para, `6/80` FP, `2.74 ms` med.
  - `K = 8, 12, 16 (dense-only & hybrid), 24, 32`: ALL achieve **`80/80 (100.0%)` cand**, `45/80 (56.25%)` para, `6/80` FP (`4.90 ms` med at default `K = 16 hybrid` vs `7.71 ms` at `K = 32`).
- **Interactive Cold-LRU (80-slot memo matching 2.9's live memory budget) at $N = 1,000$:**
  - `shortlist_213`: **`16.2` cache misses/query**, **`1,299 ms` median** (`1,357 ms` p95) with live MiniLM encoding.
  - `full_scan`: measured `101` misses = `7,759 ms` (`76.83 ms/encode`) at $N = 100$; because $N = 1,000 > 80$ thrashes the LRU completely on every turn, `full_scan` incurs **`1,001` misses/query** (`~76.9 seconds/query` projected, **~59× slower**).

### 3.5 Study 2A & 2B: Positive-Only vs. Paired Positive + Negative Teaching & Correction Locality

Evaluated on **25 blind everyday boundary families** (`50` unseen `testPos`, `50` unseen novel-detail `testFoil`, paired 25-family bootstrap 95% CIs):

| Regime | Condition | Step | Pos Acc/Off | Neg Acc/Off | Unseen `testPos` /50 (95% CI) | Unseen `testFoil` FP /50 (95% CI) |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Isolated ($N=1$) | `pos_only` | `n=1` | 25/25 | 0/0 | 30 (60.0% [46.0, 74.0]) | 10 (20.0% [8.0, 32.0]) |
| Isolated ($N=1$) | `pos_only` | `n=3` | 73/75 | 0/0 | 41 (82.0% [70.0, 92.0]) | 18 (36.0% [18.0, 54.0]) |
| Isolated ($N=1$) | `pos_only` | `n=5` | 120/125 | 0/0 | 42 (84.0% [74.0, 92.0]) | **19 (38.0% [22.0, 56.0])** |
| Isolated ($N=1$) | **`paired_pos_neg`** | `n=3` | 73/75 | 50/50 | 37 (74.0% [60.0, 88.0]) | **3 (6.0% [0.0, 14.0])** |
| Isolated ($N=1$) | **`paired_pos_neg`** | `n=5` | 120/125 | 100/100 | **36 (72.0% [58.0, 86.0])** | **0 (0.0% [0.0, 0.0])** |
| Active Pool ($N=300$) | `pos_only` | `n=5` | 120/125 | 0/0 | 42 (84.0% [74.0, 92.0]) | **20 (40.0% [24.0, 58.0])** |
| Active Pool ($N=300$) | **`paired_pos_neg`** | `n=5` | 120/125 | 100/100 | **36 (72.0% [58.0, 86.0])** | **1 (2.0% [0.0, 6.0])** |

- **Paired 25-family bootstrap at `n = 5` (`paired_pos_neg − pos_only`):**
  - Unseen foil FP reduction: **`-38.00 pp [-56.00, -22.00]`** in both isolated (`19/50 → 0/50`) and 300-lesson active pool (`20/50 → 1/50`).
  - Unseen positive transfer difference vs over-broadened `pos_only` (`n=5`): **`-12.00 pp [-22.00, -2.00]`** (`42/50 → 36/50`), while still delivering **`+6/50 (+12.0 pp)` net transfer gain** over the `n=1` anchor (`30/50 → 36/50`) and cutting foil FP from `20% → 0%`.
- **Exposed 2.9 `eval/transfer.json` reference (`16` families, `pos_only`):** reproduces positive-only broadening (`n=1`: `12/16` test, `2/16` foil FP → `n=3`: `14/16`, `6/16` → `n=5`: `15/16`, `8/16`).
- **Correction Locality Audit (Live 300-Lesson `Index213` Pool, 25 Sequential Family Corrections):**
  - `2.13 Lesson-Scoped Contrastive Negative Index`: fixed **`19/20 (95.0%)`** baseline broadening foil FPs on Lesson $A$, retained `36/42 (85.71%)` of Lesson $A$'s unseen positive transfers, and caused **`0 / 1,608 (0.0%)` collateral damage** across the 24 sibling lessons $B \dots Z$ (`0/600` sibling exact lost, `0/1,008` sibling paraphrase lost) and **`0 / 1,200` new sibling FPs**.
  - On this blind set, the `globalPoolAblation` also incurred `0/1,608` collateral damage (fixing `20/20` because the 1 residual pool FP was suppressed globally); however, `tests/test213.cjs` explicitly verifies that when Lesson $B$ celebrates a detail that Lesson $A$ rejected (`"peppermint tea"`), per-lesson scoping is structurally required to guarantee zero cross-lesson collateral damage.

### 3.6 Study 3: Undo, Restart Rebuild & Complete `forgetLesson` Zero-Ghost Verification

- **$N = 1,000$ direct index lifecycle:** Full 1,000-lesson index build took **`8.03 ms`**; deleting earliest (`#1`), middle (`#500`), and latest (`#1,000`) took **`0.103 ms`**. The resulting 997-lesson index matched a clean never-seen control's canonical audit digest (`f91b439fe0520f04`) with **`0` non-zero vacated Int8 slab bytes** and **`0` ghost shortlist hits**.
- **Stateful `start213` `ChatStore` + Sidecar lifecycle ($N = 25$):** Verified `changeLesson` + `undo` exact restoration, pre/post restart canonical audit SHA-256 identity, `teachMeaning` + `removeMeaning` persistence across restart, owner/workspace/temporary isolation, and complete `forgetLesson` on positions `#1, #13, #25` leaving `22` lessons with **`0` non-zero vacated slab bytes**, **`0` ghost citations**, exact `Continual` ridge weight-norm agreement (`diff < 1e-11`), and exact canonical audit match with a clean never-seen control.

---

## 4. Honest Error Audit & Limitations

Inspecting locked traces in `results/traces213.json` highlights four concrete limitations:

1. **Genuine Topical Collisions at $N = 1,000$ (`6/240` unrelated FPs = 2 per order):** At 1,000 diverse everyday lessons, two "unrelated" blind probes genuinely overlapped a background distractor's topic (`"The corner clockmaker put a restored pendulum wall clock..."` matched `dist-0290` `"the vintage pendulum clock..."` at `score = 0.64, cos = 0.58`; `"Fresh snow dusted the highest granite peaks..."` matched `dist-0059` `"Fresh powder snow fell overnight..."` at `score = 0.58, cos = 0.60`). Scaling to 1,000+ everyday memories inevitably raises the chance that an unguarded everyday statement collides with some stored lesson unless user negative feedback or tighter specificity checks are applied.
2. **Frozen 2.10 Open-World Antonym Gaps (`12/240` foil FPs = 4 families × 3 orders):** All 4 blind retention foils that falsely fired (`"curled up purring"` vs `"hissed and bolted"`, `"dry/sunrise"` vs `"drenched/sleet"`, `"fog burned off/clear"` vs `"fog thickened/socked in"`, `"renewed both"` vs `"forgot to renew either"`) bypassed frozen 2.10's closed-world `oppositeGroups` / `"forgot to"` checks—an upstream linguistic guard limitation, not a retrieval error.
3. **Tight-Frame Contrastive Precision–Recall Trade-Off (`6/42` `testPos` lost at `n = 5` in Study 2):** When positive and negative examples share almost every sentence token except one detail (`"toasted sesame oil"` vs other oils over `"steamed bok choy"`), frozen MiniLM sentence cosine clusters both tightly (`posCos = 0.888`, `negCos = 0.833`, gap `0.055 < 0.09`). Enforcing the frozen `0.09` cosine margin eliminates 100% (`19/19`) of isolated unseen foils at the cost of withholding 6/42 tightly framed valid positives. Future work could score token-level span contrast between the differing noun phrases instead of sentence-level cosine alone.
4. **Residual Scale-Induced Margin Vetoes (`6/141 = 4.26%` paraphrase forgetting from $N=1 \to 1,000$):** Two blind families per order lost paraphrase activation at $N = 1,000$ because a near-topic background distractor also passed `minCosine = 0.58` and triggered `Multiple lessons fit` (0 wrong-source activations, so failures are conservative abstentions rather than silent misattributions).

---

## 5. Next Recommended Investigation

Pair 2.13's `Index213` shortlist and lesson-scoped contrastive negative memory with **token-level contrastive span scoring** (so single-detail swaps like `"sesame oil"` vs `"peanut oil"` over shared frames achieve sharp separation without sacrificing tight-frame positive recall) and test scale up to **$N = 10,000$** with hierarchical centroid clustering (IVF-Flat over the same Int8 slab) if Stage-1 linear Int8 scan ever exceeds ~3 ms.
