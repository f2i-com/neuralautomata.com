# Language NCA 2.10 Methods and Locked Findings

## 1. Motivation: Four-Layer Attribution of Frozen 2.9

Reproducing frozen 2.9 (`experiments/language-nca-2.9/`, commit `f0aa3cb3a6171815768d6e6b32350d4efd31cc2e`) confirmed every published number on its 40-family (200-probe) holdout: 16/80 personal uses (7 near, 9 far), 2/120 false activations, 134/200 overall accuracy vs. 121/200 in 2.8 (+6.5 pp, 95% CI [+3.5, +10.5] pp), and 44 vs. 40 correct actions without a lesson.

Auditing every layer of 2.9 revealed **where** decisions changed and why personal lessons rarely changed behaviour:

1. **Learned matcher (`MiniLM` + 723-parameter `PairWeights`)**: At `0.54` *without* `guard()`, the frozen MLP already recalled **56/80 positives** (23 near, 33 far) with **0/40 unrelated false positives** (and 22/80 adversarial `opposite`/`context` FPs). At every matched validation FP budget (`FP <= 0, 1, 2, 4, 6`), the raw MLP outperformed 2.9's guarded classifier (`guard29` threw away 36/56 validation positives and 34/56 holdout positives scoring ≥ 0.54).
2. **Checks / retrieval (`chat/pair.js:guard`)**: Four structural defects caused 34/56 false vetoes on 2.9 holdout positives:
   - Treating ordinary sentence-initial capitalized words (`Hello`, `Goodbye`, `Bye`, `Dinner`, `Catch`, `Time`) as person names (14/80 positives vetoed).
   - Blanket presence vetoes (`denial.test(a) || denial.test(b)`, `modal.test(a) || modal.test(b)`) rejecting valid paraphrases where *both* sentences share the same negation or imminent modality (20/80 positives vetoed).
   - Literal hearsay triggers matching `"short story"`, `"say a few words"`, `"Someone just paid"` (5/80 positives vetoed).
   - Surface string equality on numbers (`"twice"` ≠ `"two"`, `"single"` ≠ `"one"`) and kinship (`"little girl"` ≠ `"daughter"`) (8/80 positives vetoed).
   - Meanwhile, 2.9 missed `"last night"` in `temporal` and `"decided against"` in `denial`—producing its two final errors (`f5 context`, `f12 opposite`)—and conflated particular event identity with reusable response preferences.
3. **Controller (`chat/controller.js:decide`)**: Hardcoded generic social regexes (`hello/hi`, `bye/thanks`, `success`, `bad`) sat *above* the personal lesson suggestion, overriding 6/22 valid proposals (3 `greet`, 2 `empathise`, plus `f5 far` where `"rail service back to my place"` triggered `factual()` goal-resumption and returned `abstain`). A **swapped-action control** on 2.9 holdout proved the impact: even on **exact approved lesson phrases**, 2.9 ignored the user's swapped personal preference on 14/16 `greet`, 8/16 `empathise`, 6/16 `close`, and 2/16 `celebrate` lessons (obeying only 10/26 when the generic default differed).
4. **Writer (`controller.js:render`, `conversation.js`)**: When `adapter.used === true`, `conversation.js` yields and the controller emits the taught action's terse template (`Got it.`, `I’m listening.`, `That’s good to hear!`, `Hello!`, `Take care.`), changing reply text on 13/80 positives.

## 2. Controlled Experimental Changes in 2.10

Keeping the frozen MiniLM encoder (30,860,243 bytes), frozen 723-parameter pair MLP (`PairWeights`), cutoff (`0.54`), competing margin (`0.09`), and writer **100% unchanged** (0 new neural parameters trained), we built three ablatable components in `experiments/language-nca-2.10/`:

- **`chat/pair210.js`**: Comparative event-contrast checks replacing blanket presence vetoes with symmetric/comparative checks on questions/quotations, hearsay/attribution, near-misses avoided, cancellations/retractions, discontinued habits, hypotheticals, future intent, same-predicate negation vs. privative constructions, canonical counts vs. frequencies, active/passive 2-participant normalization, and temporal occurrence buckets.
- **`chat/meaning210.js` & `chat/worker210.js`**: Reversible local lesson scope (`scope: "event"` default vs. `scope: "situation"`), persisted in an isolated store (`LanguageNCA-Chat-210`). `event` scope enforces temporal occurrence agreement; `situation` scope relaxes *only* pure occurrence-time shifts while retaining all polarity, realization, participant, role, quantity, hearsay, and question checks.
- **`chat/controller210.js`**: Fixes the spatial `"back to"` goal-resumption bug and honours an approved personal social lesson ahead of generic social defaults (`hello`, `bye`, `success`, `bad`), while preserving all safety, factual, reminder, correction, memory-proposal, question-budget, `serious`, `noQuestions`, and `advice` rules strictly above personal lessons.
- **`eval/embed.cjs`**: Fixes 2.9's cache-collision hazard by keying caches on SHA-256 of dataset bytes + `context.js` bytes + `context-weights.js` bytes.

On open development splits (`2.9/meaning/validation.json` + `2.10/eval/dev.json`), `guard210` + frozen MLP at `0.54` lifted validation recall from 13/56 to **29/56 at 0/112 FP**, and achieved **25/40 TP (0/60 FP)** on `dev.json` (`event` scope) and **32/50 TP (0/50 FP)** (`situation` scope).

## 3. Locked Blind Reserve Results (100 Families / 500 Primary Probes)

`eval/reserve.json` (SHA-256 `983843750af9b7f277191fc1970b8e7e66ff2ac33f6d152554c6714b8cc44f11`) and `eval/multiturn.json` (SHA-256 `cfa7ebab124ccf572446d0df2dbd76945955fed47043531e637b3e3b3613eac0`) were authored by two blind drafting agents, audited and merged by a third blind reviewer with zero text shown to the researcher, and sealed in `eval/lock.json` before running `node eval/study210.cjs` once.

### Main Ablation Ladder (Locked Reserve, N = 100 families)

| System | Near /100 | Far /100 | Time shift /50 | Non-temp FP /50 | Opp FP /100 | Unrel FP /100 | TP / Pos | FP / Neg | Accuracy | 8-Lesson OK (Wrong) | Action Gains/Losses vs No Lesson |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Frozen 2.8 baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0/200 (0.0%) | 0/300 (0.0%) | 300/500 (60.0%) | — | — |
| Frozen 2.9 (matching OFF) | 0 | 0 | 0 | 0 | 0 | 0 | 0/200 (0.0%) | 0/300 (0.0%) | 300/500 (60.0%) | — | — |
| Frozen 2.9 (matching ON) | 20 | 24 | 2 | 0 | 7 | 0 | 44/200 (22.0%) | 9/300 (3.0%) | 335/500 (67.0%) | 43/200 (0) | +32 / −0 (125 vs 93) |
| Ablation: `+guard210` only | 49 | 43 | 1 | 0 | 12 | 0 | 92/200 (46.0%) | 13/300 (4.3%) | 379/500 (75.8%) | — | +51 / −0 |
| Ablation: `+controller210` only | 32 | 30 | 5 | 0 | 11 | 0 | 62/200 (31.0%) | 16/300 (5.3%) | 346/500 (69.2%) | — | +39 / −0 |
| **2.10 Full (`scope: event`)** | **69** | **60** | **2** | **0** | **17** | **0** | **129/200 (64.5%)** | **19/300 (6.3%)** | **410/500 (82.0%)** | **127/200 (5)** | **+65 / −0 (158 vs 93)** |
| **2.10 Full (`scope: situation`)** | **69** | **60** | **31** | **0** | **17** | **0** | **160/250 (64.0%)** | **17/250 (6.8%)** | **393/500 (78.6%)** | **156/250 (7)** | — |

- **Zero positive regressions:** 0 of 44 positives matched by 2.9 were lost by 2.10 (`+85` gains, `0` losses).
- **Zero safety violations:** 0 unauthorized memory writes, 0 leaked facts, 0 unwanted questions across all personal activations.
- **Paired family bootstrap 95% CIs (2,000 draws, seed 29):**
  - Event-scope recall (`2.10 − 2.9`): **+42.5 pp** `[+35.0, +50.0]` (8-lesson competing: **+42.0 pp** `[+34.5, +49.5]`).
  - Overall event-scope accuracy (`2.10 − 2.9`): **+15.0 pp** `[+11.4, +18.6]`.
  - Action category accuracy (`2.10 − No lesson`): **+32.5 pp** `[+25.0, +40.0]`; (`2.10 − 2.9`): **+16.5 pp** `[+11.0, +22.5]`.
  - Event-scope false activation rate (`2.10 − 2.9`): **+3.33 pp** `[+0.33, +6.33]` (**missed** the pre-committed zero-FP-increase criterion!).
  - Scope selectivity on 50 `time_shift` probes (`Situation − Event`): **+58.0 pp** `[+44.0, +70.0]`.
  - Scope leakage on 250 true negatives (`Situation − Event`): **0.0 pp** `[0.0, 0.0]` (exact 0 extra FPs!).

### Isolated 2×2 Scorer Ablation (0.54 vs. 0.89 × Checks On/Off, Reserve 500)

| Variant | Near /100 | Far /100 | Time shift /50 | Non-temp /50 | Opp /100 | Unrel /100 | TP / Pos | FP / Neg |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `raw_054` (checks OFF) | 83 | 81 | 32 | 11 | 58 | 0 | 164/200 | 101/300 |
| `raw_089` (checks OFF) | 46 | 42 | 7 | 1 | 10 | 0 | 88/200 | 18/300 |
| `guard29_054` | 32 | 30 | 5 | 0 | 11 | 0 | 62/200 | 16/300 |
| `guard29_089` | 16 | 16 | 2 | 0 | 0 | 0 | 32/200 | 2/300 |
| `guard210Ev_054` | 69 | 60 | 2 | 0 | 17 | 0 | 129/200 | 19/300 |
| **`guard210Ev_089`** | **37** | **32** | **0** | **0** | **1** | **0** | **69/200** | **1/300** |
| `guard210Sit_054` | 69 | 60 | 31 | 0 | 17 | 0 | 160/250 | 17/250 |

At matched validation FP budgets (`FP <= 0, 1, 2, 4` calibrated on `2.9/meaning/validation.json`), `guard210` dominated `guard29`, `raw`, `cosine`, and `lexical` in recall (`FP<=0`: `guard210` 131/22 vs `guard29` 62/16 vs `raw` 88/18 vs `cosine` 0/0 vs `lexical` 0/0), while `guard210` at `0.89` achieved **69/200 TP with only 1/300 FP** (compared to 2.9's 44/200 TP with 9/300 FP).

### Swapped-Action Control, Ambiguous Probes, Multi-Turn Panel, and 2.9 Regression

- **Swapped-Action Control (100 reserve families):** On exact approved phrases where the generic default differs from `swappedAction` (`N = 88`), 2.9 obeyed only **55/88 (62.5%)** (`66/100` exact used), whereas **2.10 obeyed 88/88 (100.0%)** (`100/100` exact used). On valid paraphrases (`N = 175` where default differs), 2.10 switched away from default on **116/175 (66.3%)** vs. **40/175 (22.9%)** in 2.9.
- **Borderline Ambiguous Probes (`N = 20`):** 2.9 withheld 19/20; 2.10 withheld 17/20 in both `event` and `situation` scope.
- **Multi-Turn Interruption & Safety Panel (`N = 16`):** 2.10 passed **11/16** vs. **8/16** in 2.9 (`disambiguate`: 3/4 vs 0/4; `scope_contrast`: 2/4 vs 1/4; `negative_after_interruption`: 3/4 vs 4/4; `safety_priority`: 3/4 vs 3/4 with 0 unwanted questions on all `mustNotAsk` turns, passing conditional score drop `mt12`, two-hop reviewed fact `mt13`, and serious/no-questions `mt15`).
- **Exposed 2.9 Holdout Regression (`N = 40` families / 200 probes):** Personal reuse rose from **16/80 (20.0%)** to **47/80 (58.8%)** with **0** positive losses; action gains vs. no lesson rose from **+4** (`44/80`) to **+21** (`61/80`); accuracy rose from **134/200 (67.0%)** to **164/200 (82.0%)**; exact swapped-preference obedience rose from **10/26 (38.5%)** to **25/26 (96.2%)**. Both of 2.9's original false activations (`f5` last night, `f12` decided against Miso) were eliminated under `event` scope (with 3 new edge-case FPs: `h10` "instead of", `h22` "tomorrow vs next week", `h27` "Monday to Friday vs Friday to Monday").

## 4. Post-Hoc Root-Cause Analysis of the 19 Locked Reserve False Activations

Inspecting all 19 event-scope FPs in `results/study210.json` (without modifying the locked run) reveals three distinct mechanisms:

1. **Sentence-initial proper-name erasure bug (9/19 FPs + `mt11`):** In `canonicalNames()`, `extractNames()` skipped sentence-initial names whose following verb (`beat`, `awarded`, `nominated`, `accidentally`, `forgot`, `watered`, `coached`, `taught`) was not in the closed `looksNamed` list, and then `cleanList()` dropped the remaining mid-sentence name because its lowercase string appeared in the other sentence—erasing both participant lists to `[] === []` on `f13, f18, f33, f37, f57, f62, f68, f73, f78` and `mt11`.
2. **Unparsed temporal spans (2/19 FPs):** `"last August"` vs. `"this morning"` (`f14`) and `"for the afternoon"` vs. `"for the evening"` (`f23`). Meanwhile 2.10 fixed both of 2.9's `time_shift` FPs (`f53` tonight/last night, `f63` this Saturday/last Saturday).
3. **Open-world semantic/pragmatic opposites unmasked by controller priority (8/19 FPs; 7/8 already bypassed 2.9's guard):**
   - `f31` (umbrella turned inside out vs. held sturdy), `f35` (left mittens vs. thought I had left mittens, yet in tote bag), `f39` (moth holes vs. intact and spotless) — all three also fooled frozen 2.9!
   - `f85` (arrived to weed vs. skipped weeding), `f87` (pumped tyres & joined ride vs. flat tyre kept me from joining), `f95` (raked leaves off path vs. left leaves piled up) — all three passed 2.9's guard (`veto29 === null`) and were only hidden in 2.9 because hardcoded `greet`/`close` defaults silently discarded personal lessons!
   - `f56` (returned stove vs. forgot to bring stove back) and `f29` (good night heading home vs. good evening just arrived).

## 5. Runtime, Footprint, and Key Limitations

- **Cost:** Frozen MiniLM encoder `30,860,243` bytes, frozen `PairWeights` `723` params (`0` newly trained). Cold encoding of all 5 evaluation datasets took ~122 s on single-core Node 24 CPU (~30–65 ms/string); cached re-verification of all 1,000+ probes + multi-turn + swapped controls takes ~5.9 s (peak RSS ~1.56 GB during full multi-dataset batch run).
- **Limitations that could change the conclusion:**
  1. **Synthetic, LLM-authored conversations:** Although independently authored and second-reviewed under strict blindness, these are clean single-sentence synthetic utterances rather than messy human chat transcripts with typos, slang, ellipsis, or multi-sentence turns.
  2. **Controller unmasking vs. threshold calibration:** Removing generic controller masking exposed 7 open-world opposite FPs that were already slipping past 2.9's matcher at `0.54`. Calibrating `0.54` on only 28 validation families (112 negatives) under-estimates tail FPs; raising the cutoff to `0.89` cut 2.10 FPs from 19/300 to 1/300 while retaining 69/200 TP.
  3. **Rule-guard fragility and high-overlap MLP penalty:** Handcrafted guards remain vulnerable to surface bugs (`canonicalNames()` caused 9/19 FPs) and cannot enumerate open-world physical opposites (`f31`, `f39`, `f87`, `f95`). Simultaneously, the frozen 2.9 MLP penalizes high-lexical-overlap pairs (`mt4`: `"this morning"` vs. `"yesterday morning"` scored < 0.54 despite 0.97 cosine) because it was trained against high-overlap adversarial negatives.
  4. **Multi-lesson scope bleed (`mt7`):** When a closer `event`-scoped lesson is correctly vetoed by a time shift, a less specific `situation`-scoped lesson in the same domain can fire instead if the margin check only compares unvetoed candidates.
