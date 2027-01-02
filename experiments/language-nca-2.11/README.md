# Language NCA 2.11 — Contradiction-Aware Pair Verifier, Clean Scope Disambiguation & Offline Chat

**Frozen baselines untouched:** `experiments/language-nca-2.9/` (143/143 checksums verified) and `experiments/language-nca-2.10/` (locked digests verified).  
**100% local CPU execution:** Frozen 2.9 quantised `all-MiniLM-L6-v2` encoder (`30.86 MB`) + compact **1,443-parameter** 2.11 contradiction-aware pair verifier (`14.9 KB`) + deterministic pure-Node trainer + offline browser Chat (`IndexedDB: LanguageNCA-Chat-211`) with zero external APIs or network calls.

## Key Locked Findings (`eval/reserve211.json`, 100 Blind Families / 500 Primary Probes)

| System | Event Recall (200 pos) | Event FP (300 neg) | Accuracy (500) | 8-Lesson OK (Wrong) | Time-Shift Transfer (50) | Multi-Turn (16) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Frozen 2.8 / 2.9 (semantic OFF) | 0/200 (0.0%) | 0/300 (0.00%) | 300/500 (60.0%) | — | 0/50 | — |
| Frozen 2.9 (semantic ON, `0.54`) | 39/200 (19.5%) | 26/300 (8.67%) | 313/500 (62.6%) | 39/200 (0) | 15/50 (FP) | 10/16 |
| Frozen 2.10 (`event`, `0.54`) | 113/200 (56.5%) | 37/300 (12.33%) | 376/500 (75.2%) | 112/200 (3) | 14/50 (FP) | 12/16 |
| Ablation: 2.11 GuardFix + Frozen 2.9 MLP (`0.54`) | 109/200 (54.5%) | 12/300 (4.00%) | 397/500 (79.4%) | — | 2/50 | 13/16 |
| **2.11 Full (`event`, calibrated `0.67`)** | **123/200 (61.5%)** | **6/300 (2.00%)** | **417/500 (83.4%)** | **111/200 (5)** | **2/50** | **14/16** |
| **2.11 Full (`event`, high-precision `0.79`)** | **104/200 (52.0%)** | **5/300 (1.67%)** | **399/500 (79.8%)** | — | **2/50** | — |
| **2.11 Full (`situation`, calibrated `0.67`)** | **167/250 (66.8%)** | **4/250 (1.60%)** | **413/500 (82.6%)** | **150/250 (8)** | **44/50 (+84.0 pp)** | — |

- **Target audit (honest report):** Pre-committed recall (`> 60%`) **MET (`61.5%`)**, safety (`0` violations) **MET (`0` writes, `0` leaked facts, `0` unwanted questions)**, and strict FP rate (`< 2.0%`) landed **exactly on the 2.00% boundary (`6/300`, 1 error above `< 2.0%`)**—a **6× reduction** vs. 2.10 (`37/300`, `-10.33 pp`, 95% CI `[-13.67, -7.00] pp`) and **4.3× reduction** vs. 2.9 (`26/300`, `-6.67 pp`, 95% CI `[-10.00, -3.67] pp`), with `0/50` non-temporal context FPs, `0/51` sentence-initial role-swap FPs (down from `13` in 2.10), and `2/72` open-world opposite FPs (down from `10` in both 2.9 and 2.10).
- **Scope selectivity (`situation − event`):** **`+84.0 pp`** (`2/50 → 44/50`, 95% CI `[+74.0, +94.0] pp`) with **`0.0 pp`** true-negative leakage (`[0.0, 0.0] pp`).
- **Swapped-action control:** Exact obedience **`82/82 (100.0%)`** vs. 2.9 `65/82`; paraphrase switching **`107/167 (64.1%)`** vs. 2.10 `98/167` and 2.9 `30/167`.
- **Exposed 2.10 reserve regression (`100` families):** Event FPs dropped from `19/300 (6.33%)` → **`4/300 (1.33%)`** at `123/200 (61.5%)` recall (`419/500`, `83.8%`); `situation` time-shift transfer jumped `31/50 → 46/50`.

## Quick Start & Reproducible Verification

```sh
cd experiments/language-nca-2.11

# Full offline verification (frozen 2.9 & 2.10 integrity, deterministic retrain --verify,
# offline Chat HTML --verify, unit/safety/scope-bleed tests, 2.9 controller tests,
# locked eval --verify, deterministic study211.html --verify, CLI demo)
python3 -B -X utf8 verify211.py

# Run the interactive CLI demo or compare any two phrases locally
node demo.cjs
node demo.cjs --compare "Elena beat Farah today." "Farah beat Elena today."

# Open the standalone offline Chat app (IndexedDB: LanguageNCA-Chat-211, zero network calls)
open "chat/Language NCA 2.11 Chat.html"

# Open the deterministic offline interactive study report
open study211.html
```

## Directory Contents

- [PROTOCOL.md](PROTOCOL.md) — Pre-registered 2.11 protocol sealed in `eval/lock.json` before opening the blind reserve.
- [METHOD.md](METHOD.md) — Full methodology, 88-family validation ablations, locked blind results, regressions, post-hoc error analysis, and next-step recommendations.
- `chat/pair211.js`, `chat/pair-weights211.js` — Fixed `canonicalNames()`, orthogonal temporal/directional guards, 28 contradiction-aware MiniLM features, and 1,443-parameter `mlp28_h16_bal` verifier.
- `chat/meaning211.js`, `chat/controller211.js`, `chat/worker211.js`, `chat/runtime211.cjs` — Scope-bleed-protected matcher, controller, isolated `LanguageNCA-Chat-211` worker, and Node runtime.
- `chat/pack211.py` → `chat/Language NCA 2.11 Chat.html` — Offline standalone browser Chat app with reversible `event` vs. `situation` scope UI (compatible with `tools/chat-host.mjs`).
- `meaning/train211.cjs`, `meaning/train_openworld.json`, `meaning/fit211.json` — Deterministic pure-Node trainer and 120 open-world training families.
- `eval/val211.json`, `eval/reserve211.json`, `eval/multiturn211.json`, `eval/lock.json`, `eval/embed211.cjs`, `eval/study211.cjs` — Expanded validation set, blind reserve, multi-turn panel, lock digests, and evaluation harness.
- `study211.py` → `study211.html`, `tests/test211.cjs`, `demo.cjs`, `verify211.py` — Offline study viewer, tests, demonstration, and end-to-end verifier.
