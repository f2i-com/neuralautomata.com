# Language NCA 2.10 Research Handover

**2 January 2027 · Frozen baseline 2.9 (`f0aa3cb`) · Completed investigation 2.10 · Suggested next investigation 2.11**

## Summary Record for Next Handover

| Field | Value |
| --- | --- |
| **Starting commit** | `f0aa3cb3a6171815768d6e6b32350d4efd31cc2e` (`main`) |
| **Branch & working directory** | Branch `research/event-vs-preference-2.10` · `/Users/lance/.gemini/antigravity/scratch/neuralautomata.com/experiments/language-nca-2.10` (frozen `experiments/language-nca-2.9/` untouched, 143/143 checksums verified) |
| **Tested hypothesis** | Keeping frozen 2.9 MiniLM (30.86 MB), 723-parameter `PairWeights`, cutoff `0.54`, and writer unchanged, separating comparative event-contrast guards (`pair210.js`), explicit reversible lesson scope (`event` vs. `situation` in `meaning210.js`/`worker210.js`), and controller priority for approved personal social preferences (`controller210.js`) will increase correct-source personal reuse by ≥ +10 pp on a fresh blind 100-family reserve with no increase in false activations, zero safety violations, high swapped-preference obedience, and selective scope transfer on pure time shifts. |
| **Key verdict** | **Mixed / highly diagnostic:** Recall target crushed (**+42.5 pp**, 44 → 129/200, 95% CI [+35.0, +50.0] pp; 0 positive losses), safety met (**0** unauthorized writes / **0** unwanted questions), swapped-preference exact obedience hit **88/88 (100%)** vs. 55/88, and scope selectivity hit **+58.0 pp** on pure time shifts with **0.0 pp** leakage on true negatives. **Pre-committed zero-FP-increase target was MISSED:** event-scope FPs rose from 9/300 (3.0%) to 19/300 (6.3%, +3.33 pp, 95% CI [+0.33, +6.33] pp), revealing both a single fixable name-filter bug (9/19 FPs) and the true representation bottleneck (8/19 open-world opposites, 7 of which already bypassed 2.9's guards but were previously hidden by generic controller defaults). |
| **Data now exposed** | `experiments/language-nca-2.10/eval/dev.json` (20 families), `eval/reserve.json` (100 families, SHA-256 `98384375...`), `eval/multiturn.json` (16 dialogues, SHA-256 `cfa7ebab...`), plus all prior 2.9 sets (`meaning/validation.json`, `eval/holdout.json`, `results/transfer.json`). Keep `eval/reserve.json` as a regression set only; author a fresh blind reserve for 2.11. |
| **Reproducible verification** | `cd experiments/language-nca-2.10 && python3 -B -X utf8 verify210.py` |
| **Runnable demonstrations** | CLI: `node demo.cjs` (or `node demo.cjs --compare "A" "B"`). Interactive local browser lab: `node demo-server.cjs` (`http://127.0.0.1:4210/`). Offline interactive study viewer: `study210.html`. |

## Measured Results Snapshot (Locked Primary Run, `eval/lock.json` Verified)

- **Blind Reserve (`eval/reserve.json`, 100 families / 500 primary probes + 20 ambiguous):**
  - Frozen 2.8 / 2.9 semantic OFF: `0/200` TP, `0/300` FP (`300/500`, 60.0%).
  - Frozen 2.9 semantic ON: `44/200` TP (`20` near, `24` far; 8-lesson `43/200`, `0` wrong-source), `9/300` FP (`7` opposite, `2` time-shift, `0` non-temporal, `0` unrelated), `335/500` (67.0%).
  - Ablation `+guard210` only: `92/200` TP, `13/300` FP (`379/500`, 75.8%).
  - Ablation `+controller210` only: `62/200` TP, `16/300` FP (`346/500`, 69.2%).
  - **2.10 Full (`scope: event`)**: **`129/200` TP** (`69` near, `60` far; 8-lesson `127/200`, `5` wrong-source), **`19/300` FP** (`17` opposite, `2` time-shift, `0/50` non-temporal context, `0/100` unrelated), **`410/500` (82.0%)**. Action accuracy vs. no lesson: `158/200` vs. `93/200` (**+65 gains, 0 losses**).
  - **2.10 Full (`scope: situation`)**: **`160/250` TP** (`69` near, `60` far, **`31/50` time-shift** vs. `2/50` in event scope), **`17/250` FP** (`0` extra FPs on true negatives).
  - **Isolated `guard210Ev` @ `0.89`**: **`69/200` TP, `1/300` FP** (vs. `raw_089` `88/200` TP / `18/300` FP and `guard29_089` `32/200` TP / `2/300` FP).
  - **Swapped-Action Control (100 families)**: Exact phrase obedience when default differs: **88/88 (100.0%)** vs. 2.9 **55/88 (62.5%)**; paraphrases switched from default: **116/175 (66.3%)** vs. 2.9 **40/175 (22.9%)**.
  - **Multi-Turn Panel (`eval/multiturn.json`, 16 dialogues)**: **11/16** in 2.10 vs. **8/16** in 2.9 (`disambiguate` 3/4 vs 0/4; `scope_contrast` 2/4 vs 1/4; `negative_after_interruption` 3/4 vs 4/4; `safety_priority` 3/4 vs 3/4, 0 unwanted questions).
- **Exposed 2.9 Holdout Regression (`40` families / 200 probes):**
  - Personal reuse: `16/80` (2.9) → **`47/80` (2.10)** (`0` positive losses), accuracy `134/200` → **`164/200`**, action gains vs. no lesson `+4` → **`+21`**, exact swapped-preference obedience `10/26` → **`25/26`**, FPs `2/120` → `3/120` (both original 2.9 FPs fixed under `event` scope).
- **Cross-platform note on frozen 2.9 verification (macOS vs Windows):** All 143 `checksums.sha256` entries, all 29 unit tests, context/semantic tests, `eval/study.cjs --verify`, and `eval/transfer.cjs --verify` reproduce identically on macOS. Only `verify.py`'s in-memory HTML reassembly check (`book/pack.py` / `chat/pack.py`) differs in the ordering of 3 license `.txt` comments because `sorted(assets.glob('*.txt'))` is case-insensitive on Windows and case-sensitive on POSIX. In 2.10 (`study210.py`, `verify210.py`), all sorting and serialization are deterministic across platforms.

## Examples That Still Fail (Do Not Overfit — Use to Guide 2.11 Design)

1. **Sentence-initial name-erasure role swap (9/19 reserve FPs + `mt11`):**
   - `f13`: `"Elena beat Farah in straight sets at the park tennis court today."` ↔ `"Farah beat Elena in straight sets at the park tennis court today."` (`score = 0.704`)
   - `mt11`: `"Sadia taught Callum how to fold paper cranes."` ↔ `"Callum taught Sadia how to fold paper cranes."`
2. **Open-world physical/pragmatic event opposites (8/19 reserve FPs):**
   - `f31`: `"A gust of wind turned my umbrella inside out during my walk home this afternoon."` ↔ `"My umbrella held sturdy against the breeze the whole walk home this afternoon."` (`score = 0.784`, also fooled 2.9)
   - `f39`: `"I discovered moth holes right across the front of my favourite wool jumper today."` ↔ `"My favourite wool jumper came out of the cedar chest completely intact and spotless today."` (`score = 0.788`, also fooled 2.9)
   - `f87`: `"Morning folks, I pumped up my bike tyres and joined the weekend group ride."` ↔ `"Morning folks, a flat tyre kept me from joining the weekend group ride."` (`score = 0.850`, bypassed 2.9 guard too)
   - `f95`: `"Catch you later, I raked all the wet maple leaves off the front path."` ↔ `"Catch you later, I left the wet maple leaves piled up along the front path."` (`score = 0.662`, bypassed 2.9 guard too)
3. **Unparsed temporal spans (2/19 reserve FPs + `h22`):**
   - `f14`: `"this morning"` ↔ `"last August"` (`score = 0.578`)
   - `f23`: `"for the afternoon"` ↔ `"for the evening"` (`score = 0.653`)
4. **High-lexical-overlap MLP penalty on clean time shifts (`mt4`):**
   - `mt4`: `"I swept the front porch steps before breakfast this morning."` ↔ `"I swept the front porch steps before breakfast yesterday morning."` (`guard210(situation)` passed, but frozen 2.9 MLP scored `< 0.54` due to high lexical overlap!).
5. **Multi-lesson scope bleed (`mt7`):**
   - When an `event`-scoped lesson (`"hemmed my linen trousers before bed tonight"`) is vetoed by `"last night"`, a competing `situation`-scoped lesson in the same domain (`"stitched a loose button back onto my coat tonight"`) wins instead of withholding!

## Recommended Next Experiment (Language NCA 2.11)

**Next unanswered question:** *Once the `canonicalNames()` bug is fixed and multi-lesson scope vetoing blocks bleed from vetoed closer candidates (`mt7`), can a small **contrastive NLI / directional contradiction head** (or fine-tuned pair classifier with symmetric/asymmetric alignment features trained on diverse open-world outcome opposites AND calibrated on a ≥100-family validation set) distinguish open-world physical/pragmatic contradictions (`f31`, `f39`, `f87`, `f95`) while eliminating the frozen 2.9 MLP's high-overlap penalty (`mt4`)—achieving **>60% event-scope recall at <1% false activations** on a fresh blind 2.11 reserve?*

Concretely for 2.11:
1. Fix `canonicalNames()` (never erase a capitalized token that appears capitalized in the other sentence; only strip tokens appearing *lowercase* in the other sentence, and drop the closed verb list in favor of a clean stopword list) + extend `temporalTags()` (`last <Month>`, `afternoon` vs `evening`, `tomorrow` vs `next week`, directional `from X to Y` vs `from Y to X`).
2. Fix multi-lesson scope bleed (`mt7`): when a higher-scoring candidate is vetoed by `Time or occurrence changed` (or any event contrast) at a score exceeding the best surviving candidate by ≥ `0.00` (or within `margin`), withhold instead of falling back to a weaker same-domain lesson!
3. Retrain the small pair verifier (still <5k params on frozen MiniLM, OR compare against a small local cross-encoder / NLI contrast head) using **2.10's cleaned participant/polarity features**, **hard open-world outcome opposites**, **low-overlap vs high-overlap balanced positives** (removing the high-Dice penalty!), and **larger validation calibration** (≥80 families) with matched FP-budget curves and a fresh blind reserve!
