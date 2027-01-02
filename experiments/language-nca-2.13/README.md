# Language NCA 2.13 — Scalable Continual Retention & Indexed Shortlist Retrieval (1 → 1,000 Lessons)

Controlled offline research experiment built as an isolated sibling of frozen [`experiments/language-nca-2.9/`](../language-nca-2.9/) and [`experiments/language-nca-2.10/`](../language-nca-2.10/) (both untouched and checksum-verified).

Eliminates the 2.9/2.10 `12 → 13` recency cliff (`active.slice(-12)`) and scale-induced uncalibrated MLP collisions up to **1,000 active lessons** using a compact, local, reversible **two-stage Int8 + lexical indexed shortlist (`Index213`)** and **lesson-scoped contrastive negative-memory index (`ChatMeaning213`)** over the frozen 2.9 MiniLM encoder (384-d vectors, zero external APIs, zero new neural weights).

## Headline Locked Blind Results

- **12 → 13 Earliest-Lesson Cliff (40 blind families × 3 orders = 120 trajectories):** `recent_12` drops from `100.0%` → **`0.0%`** candidate recall and `57.9%` → **`0.0%`** paraphrase recall (`-57.92 pp [-66.67, -48.33]`); `shortlist_213` holds **`100.0%` (`240/240`)** candidate recall and **`57.92%` (`139/240`)** paraphrase recall (**`+57.92 pp [+48.33, +66.67]`** over `recent_12`).
- **Scale Retention at $N = 1,000$ Active Lessons (40 blind families + 960 realistic distractors × 3 orders):**
  - `shortlist_213` (`K = 16`): **`240/240 (100.0%)` candidate recall**, **`120/120 (100.0%)` exact recall**, **`135/240 (56.25% [46.25, 65.00])` paraphrase recall** (`0` wrong-source), **`18/240 (7.50%)` unseen negative FPs**, **`4.26%` paraphrase forgetting** — exact 100.0% decision parity with calibrated `full_scan` (`0.00 pp [0.00, 0.00]`), **`+56.25 pp [+46.25, +65.00]`** over `recent_12`, and **`+21.25 pp [+11.25, +31.25]`** recall / **`-10.00 pp [-20.00, -1.25]`** FP over uncalibrated 2.9/2.10 `full_scan_uncalibrated` (`84/240` para, `42/240` FP).
  - **Latency & Memory at $N = 1,000$:** `shortlist_213` runs at **`4.64 ms` median / `5.90 ms` p95** (**34.7× faster** than warm `full_scan` at `160.68 ms` / `234.56 ms`; **~59× faster** on an interactive 80-slot cold LRU) in **`533,839 bytes` (`521.3 KiB`, `533.8 B/lesson`)** — **4.0× smaller** than 2.9's online ridge matrices (`2.02 MiB`) and **43.3× smaller** than full token-embedding caches (`22.02 MiB`).
- **Positive-Only vs. Paired Positive + Negative Teaching & Correction Locality (25 blind families, 50 unseen positives, 50 unseen novel-detail foils):**
  - Isolated ($N=1$, `n=5`): `pos_only` pushes unseen foil FPs from `10/50` → **`19/50 (38.0%)`** (`42/50` pos); `paired_pos_neg` drives unseen foil FPs down to **`0/50 (0.0%)`** (**`-38.00 pp [-56.00, -22.00]`**) while preserving `36/50 (72.0%)` transfer (`+12.0 pp` over `n=1` anchor). Active 300-lesson pool: `20/50 → 1/50 (2.0%)` foil FP.
  - Correction locality (25 sequential corrections in live 300-lesson pool): **`19/20 (95.0%)`** target broadening FPs fixed with **`0 / 1,608 (0.0%)` collateral damage** on sibling lessons $B \dots Z$ and **`0` new sibling FPs**.
- **Reversibility & Complete Forgetting:** O(1) add/edit/undo/delete (`8.03 ms` build for 1,000 lessons, `0.103 ms` for 3 deletions), exact restart rebuild digest match, **`0` non-zero vacated Int8 slab bytes**, and **`0` leftover ghosts** verified against a never-seen clean control.

## Reproducible Offline Commands

Run from `experiments/language-nca-2.13/` with Node.js 24 and Python 3.9+ (zero GPU or network required):

```sh
# 1. Full end-to-end verification (frozen 2.9 & 2.10 integrity, unit/reversibility tests,
#    locked study verification, deterministic offline study213.html check, CLI demo)
python3 -B -X utf8 verify213.py

# 2. Run the guided CLI demonstration (or test a custom query against 1,000 lessons)
node demo.cjs
node demo.cjs --query "Today my honey rye loaf baked crisp and golden!"

# 3. Run unit, indexing, contrastive negative, isolation & zero-ghost tests
node --test tests/test213.cjs

# 4. Re-verify locked blind evaluation & offline interactive HTML report independently
node eval/study213.cjs --verify
python3 -B -X utf8 study213.py --verify
open study213.html
```

## Key Files

| File | Purpose |
| --- | --- |
| [`PROTOCOL.md`](PROTOCOL.md) | Pre-registered research questions, blind splits, SHA-256 digests, fixed hyperparameters, endpoints, stopping rule |
| [`METHOD.md`](METHOD.md) | Architecture, exact locked results, bootstrap 95% CIs, memory/latency breakdown, honest error audit & limitations |
| [`eval/lock.json`](eval/lock.json) | 21 pre-run SHA-256 digests sealing protocol, code, distractors, and blind probe benchmarks |
| [`chat/index213.js`](chat/index213.js) | Compact Int8 normalized MiniLM vector slab + lexical inverted bucket + O(1) exact map + zero-fill deletion |
| [`chat/meaning213.js`](chat/meaning213.js) | Stage-2 cosine floor (`0.58`), cosine-anchored ranking, and strictly lesson-scoped contrastive negative memory |
| [`chat/worker213.js`](chat/worker213.js) · [`chat/runtime213.cjs`](chat/runtime213.cjs) | Local reversible store wrapper (`LanguageNCA-Chat-213`), sidecar persistence (up to 6 pos + 6 neg/lesson), unified 5-strategy entry point |
| [`eval/build_distractors.cjs`](eval/build_distractors.cjs) · [`eval/distractors.json`](eval/distractors.json) | Deterministic 960 diverse everyday background distractor lessons (192/action) |
| [`eval/blind_retention.json`](eval/blind_retention.json) · [`eval/blind_feedback.json`](eval/blind_feedback.json) | Blindly authored 40-family retention and 25-family feedback/locality benchmarks |
| [`eval/embed213.cjs`](eval/embed213.cjs) · [`eval/study213.cjs`](eval/study213.cjs) | Collision-safe SHA-256 MiniLM embedding cache and locked 1 → 1,000 + feedback + locality + reversibility harness |
| [`results/summary213.json`](results/summary213.json) · [`results/timing213.json`](results/timing213.json) · [`results/traces213.json`](results/traces213.json) | Locked deterministic metrics, timing telemetry, and per-message traces |
| [`study213.py`](study213.py) · [`study213.html`](study213.html) | Deterministic, CSP-clean offline HTML report generator and interactive viewer |
| [`tests/test213.cjs`](tests/test213.cjs) · [`demo.cjs`](demo.cjs) · [`verify213.py`](verify213.py) | Automated test suite, runnable CLI demo, and end-to-end offline verifier |
